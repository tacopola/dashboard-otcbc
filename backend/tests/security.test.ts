// Security controls: sessions, lockout, password reset, invites, MFA, CSRF, NRIC/FIN.
// Run: TEST_DATABASE_URL=postgres://... npm test (a throwaway, migrated database)
import crypto from "node:crypto";
import { Secret, TOTP } from "otpauth";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { RoleKey } from "../src/lib/permissions";

const enabled = Boolean(process.env.TEST_DATABASE_URL);

describe.skipIf(!enabled)("security", async () => {
  const { createApp } = await import("../src/app");
  const { db, pool } = await import("../src/db");
  const schema = await import("../src/db/schema");
  const { eq, ilike, inArray } = await import("drizzle-orm");
  const { lastEmailTo, outbox, settle, tokenIn } = await import("./outbox");
  const userRepository = await import("../src/modules/users/user.repository");
  const { hashPassword } = await import("../src/lib/passwords");
  const bcrypt = (await import("bcryptjs")).default;

  const app = createApp();
  const tag = crypto.randomUUID().slice(0, 8);
  const password = "a-long-test-password";
  const userIds: number[] = [];
  const employeeIds: number[] = [];

  async function makeUser(name: string, role: RoleKey, passwordHash?: string) {
    const email = `${name}-${tag}@test.local`;
    const user = await userRepository.create({
      name,
      email,
      role,
      passwordHash: passwordHash ?? (await hashPassword(password)),
    });
    userIds.push(user.id);
    return user;
  }

  const login = (email: string, pw = password, agent = request.agent(app)) =>
    agent.post("/api/auth/login").send({ email, password: pw });

  // A code for `steps` time steps from now (the server accepts ±1 step). Each user may
  // use a step once, so successive sign-ins use 0 then 1
  const code = (secret: string, steps = 0) =>
    new TOTP({ secret: Secret.fromBase32(secret) }).generate({
      timestamp: Date.now() + steps * 30_000,
    });

  const userRow = async (id: number) =>
    (await db.select().from(schema.users).where(eq(schema.users.id, id)))[0];

  let itAgent: ReturnType<typeof request.agent>;

  beforeAll(async () => {
    const it_ = await makeUser("it", "tenant_admin");
    itAgent = request.agent(app);
    const step = await login(it_.email, password, itAgent).expect(200);
    await itAgent
      .post("/api/auth/mfa/verify")
      .send({ code: code(step.body.secret) })
      .expect(200);
    await itAgent.patch("/api/settings").send({ mfaPolicy: "optional" }).expect(200);
  });

  afterAll(async () => {
    if (employeeIds.length) {
      await db.delete(schema.employees).where(inArray(schema.employees.id, employeeIds));
    }
    await db.delete(schema.users).where(inArray(schema.users.id, userIds));
    await pool.end();
  });

  describe("sessions", () => {
    it("live in an httpOnly, SameSite=Lax cookie, and signing out ends them on the server", async () => {
      const user = await makeUser("session", "user");
      const res = await login(user.email).expect(200);
      const setCookie = String(res.headers["set-cookie"]);
      expect(setCookie).toMatch(/HttpOnly/);
      expect(setCookie).toMatch(/SameSite=Lax/);
      const cookie = setCookie.split(";")[0];
      await request(app).get("/api/auth/me").set("Cookie", cookie).expect(200);
      await request(app).post("/api/auth/logout").set("Cookie", cookie).expect(204);
      // The same cookie, replayed after sign-out, is worthless
      await request(app).get("/api/auth/me").set("Cookie", cookie).expect(401);
    });

    it("expire after 12 idle hours and after 7 days regardless", async () => {
      const user = await makeUser("idle", "user");
      const agent = request.agent(app);
      await login(user.email, password, agent).expect(200);
      const age = (set: Partial<typeof schema.sessions.$inferInsert>) =>
        db.update(schema.sessions).set(set).where(eq(schema.sessions.userId, user.id));

      await age({ lastSeenAt: new Date(Date.now() - 13 * 3600_000) });
      await agent.get("/api/auth/me").expect(401);

      await login(user.email, password, agent).expect(200);
      await age({ expiresAt: new Date(Date.now() - 1000) });
      await agent.get("/api/auth/me").expect(401);
    });

    it("are revoked by a password reset, role change, deactivation and MFA reset", async () => {
      const user = await makeUser("revoke", "user");
      const sessionCount = async () =>
        (await db.select().from(schema.sessions).where(eq(schema.sessions.userId, user.id))).length;
      const signedIn = async () => {
        const agent = request.agent(app);
        await login(user.email, password, agent).expect(200);
        await agent.get("/api/auth/me").expect(200);
        expect(await sessionCount()).toBeGreaterThan(0);
        return agent;
      };
      // The session rows are gone, not just refused
      const revoked = async (agent: ReturnType<typeof request.agent>) => {
        expect(await sessionCount()).toBe(0);
        await agent.get("/api/auth/me").expect(401);
      };

      let agent = await signedIn();
      await itAgent.patch(`/api/users/${user.id}`).send({ role: "viewer" }).expect(200);
      await revoked(agent);

      agent = await signedIn();
      await itAgent.post(`/api/users/${user.id}/reset-2fa`).expect(204);
      await revoked(agent);

      agent = await signedIn();
      await itAgent.post(`/api/users/${user.id}/deactivate`).expect(200);
      await revoked(agent);
      await itAgent.post(`/api/users/${user.id}/activate`).expect(200);

      agent = await signedIn();
      await itAgent.post(`/api/users/${user.id}/send-password-reset`).expect(200);
      await request(app)
        .post("/api/auth/password/reset")
        .send({ token: tokenIn(lastEmailTo(user.email)), password })
        .expect(204);
      await revoked(agent);

      agent = await signedIn();
      await agent.post("/api/auth/logout").expect(204);
      await revoked(agent);
    });
  });

  describe("lockout", () => {
    it("locks the account after 5 failures, answering like a wrong password", async () => {
      const user = await makeUser("lock", "user");
      for (let i = 0; i < 5; i++) await login(user.email, "wrong-password").expect(401);
      const locked = await login(user.email);
      expect(locked.status).toBe(401);
      expect(locked.body.error).toBe("Invalid email or password");
      await settle();
      expect(lastEmailTo(user.email)?.subject).toMatch(/locked for 15 minutes/);

      // When the lock ends, the right password works and the count starts over
      await db
        .update(schema.users)
        .set({ lockedUntil: new Date(0) })
        .where(eq(schema.users.id, user.id));
      await login(user.email).expect(200);
      expect((await userRow(user.id)).failedLoginCount).toBe(0);
    });

    it("a password reset clears the lock", async () => {
      const user = await makeUser("unlock", "user");
      for (let i = 0; i < 5; i++) await login(user.email, "wrong-password").expect(401);
      await request(app).post("/api/auth/password/forgot").send({ email: user.email }).expect(204);
      await settle();
      await request(app)
        .post("/api/auth/password/reset")
        .send({ token: tokenIn(lastEmailTo(user.email)), password: "another-long-password" })
        .expect(204);
      await login(user.email, "another-long-password").expect(200);
    });
  });

  describe("passwords", () => {
    it("upgrades a bcrypt hash to Argon2id at sign-in", async () => {
      const user = await makeUser("legacy", "user", await bcrypt.hash(password, 4));
      await login(user.email).expect(200);
      expect((await userRow(user.id)).passwordHash).toMatch(/^\$argon2id\$/);
      await login(user.email).expect(200);
    });

    it("forgot password: same answer for any email, one email a minute", async () => {
      const before = outbox.length;
      await request(app)
        .post("/api/auth/password/forgot")
        .send({ email: `nobody-${tag}@test.local` })
        .expect(204);
      const user = await makeUser("forgot", "user");
      await request(app).post("/api/auth/password/forgot").send({ email: user.email }).expect(204);
      await settle();
      expect(outbox.length).toBe(before + 1);
      await request(app).post("/api/auth/password/forgot").send({ email: user.email }).expect(204);
      await settle();
      expect(outbox.length).toBe(before + 1);
    });

    it("a reset link works once, and not after it expires", async () => {
      const user = await makeUser("reset", "user");
      await itAgent.post(`/api/users/${user.id}/send-password-reset`).expect(200);
      const token = tokenIn(lastEmailTo(user.email));
      // New passwords need 12 characters
      await request(app)
        .post("/api/auth/password/reset")
        .send({ token, password: "short-pw" })
        .expect(400);
      await request(app)
        .post("/api/auth/password/reset")
        .send({ token, password: "a-brand-new-password" })
        .expect(204);
      await request(app)
        .post("/api/auth/password/reset")
        .send({ token, password: "yet-another-password" })
        .expect(400);
      await login(user.email, "a-brand-new-password").expect(200);

      await itAgent.post(`/api/users/${user.id}/send-password-reset`).expect(200);
      const expired = tokenIn(lastEmailTo(user.email));
      await db
        .update(schema.authTokens)
        .set({ expiresAt: new Date(0) })
        .where(eq(schema.authTokens.userId, user.id));
      await request(app)
        .post("/api/auth/password/reset")
        .send({ token: expired, password: "yet-another-password" })
        .expect(400);
    });
  });

  describe("invites", () => {
    it("invite → choose a password → set up MFA (required for IT)", async () => {
      const email = `invited-${tag}@test.local`;
      const res = await itAgent
        .post("/api/users")
        .send({ name: "Invited IT", email, role: "tenant_admin" })
        .expect(201);
      userIds.push(res.body.id);
      expect(res.body).toMatchObject({ status: "invited", inviteSent: true });
      // No password yet: signing in fails like a wrong password
      await login(email).expect(401);

      const token = tokenIn(lastEmailTo(email));
      await request(app)
        .post("/api/auth/invite/accept")
        .send({ token, password: "invited-long-password" })
        .expect(204);
      // The link works once
      await request(app)
        .post("/api/auth/invite/accept")
        .send({ token, password: "invited-long-password" })
        .expect(400);

      const agent = request.agent(app);
      const step = await login(email, "invited-long-password", agent).expect(200);
      expect(step.body.step).toBe("setup");
      await agent.get("/api/auth/me").expect(401);
      await agent
        .post("/api/auth/mfa/verify")
        .send({ code: code(step.body.secret) })
        .expect(200);
      expect((await agent.get("/api/auth/me").expect(200)).body.email).toBe(email);
    });
  });

  describe("MFA", () => {
    it("is always required for IT, and for everyone when the setting says so", async () => {
      const it2 = await makeUser("it-required", "tenant_admin");
      const itStep = await login(it2.email).expect(200);
      expect(itStep.body.step).toBe("setup");

      const user = await makeUser("required", "user");
      expect((await login(user.email).expect(200)).body.email).toBe(user.email);
      await itAgent.patch("/api/settings").send({ mfaPolicy: "required" }).expect(200);
      try {
        const agent = request.agent(app);
        const step = await login(user.email, password, agent).expect(200);
        expect(step.body).toMatchObject({ step: "setup" });
        expect(step.body.qr).toMatch(/^data:image\/png;base64,/);
        // Half-way through, the session reaches nothing else
        await agent.get("/api/auth/me").expect(401);
        await agent.get("/api/employees").expect(401);
        const done = await agent
          .post("/api/auth/mfa/verify")
          .send({ code: code(step.body.secret) })
          .expect(200);
        expect(done.body.recoveryCodes).toHaveLength(10);
        await agent.get("/api/auth/me").expect(200);

        // Required: can't be turned off
        await agent
          .post("/api/auth/mfa/disable")
          .send({ code: code(step.body.secret, 1) })
          .expect(403);
      } finally {
        await itAgent.patch("/api/settings").send({ mfaPolicy: "optional" }).expect(200);
      }
    });

    it("accepts each code once, and recovery codes once each", async () => {
      const user = await makeUser("replay", "tenant_admin");
      const first = request.agent(app);
      const step = await login(user.email, password, first).expect(200);
      const used = code(step.body.secret);
      const done = await first.post("/api/auth/mfa/verify").send({ code: used }).expect(200);
      const [recovery] = done.body.recoveryCodes as string[];

      // The same code again, on a new sign-in: rejected
      const second = request.agent(app);
      await login(user.email, password, second).expect(200);
      await second.post("/api/auth/mfa/verify").send({ code: used }).expect(401);

      // Lost phone: a recovery code works once
      const r1 = await second
        .post("/api/auth/mfa/recover")
        .send({ code: recovery.toUpperCase() })
        .expect(200);
      expect(r1.body.recoveryCodesLeft).toBe(9);
      const third = request.agent(app);
      await login(user.email, password, third).expect(200);
      await third.post("/api/auth/mfa/recover").send({ code: recovery }).expect(401);
    });

    it("ends a half-finished sign-in after 5 wrong codes", async () => {
      const user = await makeUser("guess", "tenant_admin");
      const agent = request.agent(app);
      const step = await login(user.email, password, agent).expect(200);
      for (let i = 0; i < 5; i++) {
        await agent.post("/api/auth/mfa/verify").send({ code: "000000" }).expect(401);
      }
      const res = await agent.post("/api/auth/mfa/verify").send({ code: code(step.body.secret) });
      expect(res.status).toBe(401);
    });

    it("can be turned on and off by users when the setting leaves it optional", async () => {
      const user = await makeUser("optional", "user");
      const agent = request.agent(app);
      await login(user.email, password, agent).expect(200);
      expect((await agent.get("/api/auth/mfa").expect(200)).body).toEqual({
        enabled: false,
        required: false,
        recoveryCodesLeft: 0,
      });
      const { secret } = (await agent.post("/api/auth/mfa/setup").expect(200)).body;
      await agent.post("/api/auth/mfa/enable").send({ code: "000000" }).expect(400);
      const enabled = await agent
        .post("/api/auth/mfa/enable")
        .send({ code: code(secret) })
        .expect(200);
      expect(enabled.body.recoveryCodes).toHaveLength(10);
      // Now sign-in asks for a code
      expect((await login(user.email).expect(200)).body).toEqual({ step: "verify" });
      await agent
        .post("/api/auth/mfa/disable")
        .send({ code: code(secret, 1) })
        .expect(204);
      expect((await login(user.email).expect(200)).body.email).toBe(user.email);
    });
  });

  describe("CSRF", () => {
    it("rejects state-changing requests from another origin", async () => {
      const user = await makeUser("csrf", "user");
      const agent = request.agent(app);
      await login(user.email, password, agent).expect(200);
      await agent
        .post("/api/employees")
        .set("Host", "app.test")
        .set("Origin", "http://evil.test")
        .send({ name: `CSRF ${tag}`, employeeType: "worker" })
        .expect(403);
      // A sign-in from another site is blocked too
      await request(app)
        .post("/api/auth/login")
        .set("Host", "app.test")
        .set("Origin", "http://evil.test")
        .send({ email: user.email, password })
        .expect(403);
      const ok = await agent
        .post("/api/employees")
        .set("Host", "app.test")
        .set("Origin", "http://app.test")
        .send({ name: `CSRF ${tag}`, employeeType: "worker" })
        .expect(201);
      employeeIds.push(ok.body.id);
    });
  });

  describe("NRIC/FIN", () => {
    it("is stored encrypted, shown masked, and revealed only through an audited endpoint", async () => {
      const logged: string[] = [];
      const capture = (...args: unknown[]) => logged.push(args.map(String).join(" "));
      const spies = (["log", "warn", "error", "info"] as const).map((m) =>
        vi.spyOn(console, m).mockImplementation(capture)
      );
      try {
        const user = await makeUser("nric", "user");
        const agent = request.agent(app);
        await login(user.email, password, agent).expect(200);
        const created = await agent
          .post("/api/employees")
          .send({ name: `NRIC ${tag}`, employeeType: "worker", nricFin: "s1234567d" })
          .expect(201);
        const id = created.body.id;
        employeeIds.push(id);
        expect(created.body.nricFin).toBe("*****567D");
        for (const body of [
          created.body,
          (await agent.get("/api/employees").expect(200)).body,
          (await agent.get(`/api/employees/${id}`).expect(200)).body,
        ]) {
          expect(JSON.stringify(body)).not.toContain("1234567");
          expect(JSON.stringify(body)).not.toMatch(/v1:/);
        }

        const [row] = await db.select().from(schema.employees).where(eq(schema.employees.id, id));
        expect(row.nricFinEnc).toMatch(/^v1:/);
        expect(row.nricFinPlaintext).toBeNull();

        // Format and checksum are checked
        await agent
          .post("/api/employees")
          .send({ name: `Bad ${tag}`, employeeType: "worker", nricFin: "S1234567A" })
          .expect(400);
        // An edit form sends the masked value back: unchanged
        await agent
          .patch(`/api/employees/${id}`)
          .send({ nricFin: "*****567D", department: "Ops" })
          .expect(200);
        await agent.patch(`/api/employees/${id}`).send({ nricFin: "*****999Z" }).expect(400);

        const revealed = await agent.get(`/api/employees/${id}/nric`).expect(200);
        expect(revealed.body).toEqual({ nricFin: "S1234567D" });
        const audit = await itAgent
          .get("/api/audit-logs")
          .query({ action: "employee.nric_revealed" })
          .expect(200);
        expect(audit.body.entries.some((e: { entityId: number }) => e.entityId === id)).toBe(true);

        // Never in the audit log or the server's logs
        const entries = await db
          .select()
          .from(schema.auditLog)
          .where(ilike(schema.auditLog.summary, `%NRIC ${tag}%`));
        expect(entries.length).toBeGreaterThan(0);
        expect(JSON.stringify(entries)).not.toContain("1234567");
        expect(logged.join("\n")).not.toContain("1234567");
      } finally {
        spies.forEach((s) => s.mockRestore());
      }
    });
  });

  describe("audit log", () => {
    it("is written in the same transaction as the change", async () => {
      // A failing audit insert must undo the change it describes
      const auditRepository = await import("../src/modules/audit/audit.repository");
      const user = await makeUser("atomic", "user");
      const agent = request.agent(app);
      await login(user.email, password, agent).expect(200);
      const failing = vi
        .spyOn(auditRepository, "insert")
        .mockRejectedValueOnce(new Error("audit down"));
      try {
        await agent
          .post("/api/employees")
          .send({ name: `Atomic ${tag}`, employeeType: "worker" })
          .expect(500);
      } finally {
        failing.mockRestore();
      }
      const rows = await db
        .select()
        .from(schema.employees)
        .where(eq(schema.employees.name, `Atomic ${tag}`));
      expect(rows).toEqual([]);
    });
  });
});
