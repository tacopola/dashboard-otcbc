/**
 * End-to-end API tests against a real Postgres database.
 *
 *   TEST_DATABASE_URL=postgres://... npm test
 *
 * Point it at a disposable database that has been migrated (npm run db:migrate).
 * Tests only create and delete their own uniquely-named rows; they never
 * truncate, but still never aim this at production.
 */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const enabled = Boolean(process.env.TEST_DATABASE_URL);

describe.skipIf(!enabled)("API", async () => {
  const { createApp } = await import("../src/app");
  const { pool } = await import("../src/db");
  const userRepository = await import("../src/modules/users/user.repository");
  const { hashPassword } = await import("../src/modules/users/user.service");

  const app = createApp();
  const tag = crypto.randomUUID().slice(0, 8);
  const password = "password123";
  const adminEmail = `admin-${tag}@test.local`;
  const hrEmail = `hr-${tag}@test.local`;
  const created = { users: [] as number[], employees: [] as number[], certTypes: [] as number[] };

  let admin: ReturnType<typeof request.agent>;
  let hr: ReturnType<typeof request.agent>;

  beforeAll(async () => {
    const passwordHash = await hashPassword(password);
    for (const [email, role] of [[adminEmail, "admin"], [hrEmail, "hr"]] as const) {
      const u = await userRepository.create({ name: `Test ${role}`, email, role, passwordHash });
      created.users.push(u.id);
    }
    admin = request.agent(app);
    hr = request.agent(app);
    await admin.post("/api/auth/login").send({ email: adminEmail, password }).expect(200);
    await hr.post("/api/auth/login").send({ email: hrEmail, password }).expect(200);
  });

  afterAll(async () => {
    // Employees/cert types cascade to their certificate records.
    const { db } = await import("../src/db");
    const { employees, certifications, users } = await import("../src/db/schema");
    const { inArray } = await import("drizzle-orm");
    if (created.employees.length) await db.delete(employees).where(inArray(employees.id, created.employees));
    if (created.certTypes.length) await db.delete(certifications).where(inArray(certifications.id, created.certTypes));
    await db.delete(users).where(inArray(users.id, created.users));
    await fs.rm("./uploads-test", { recursive: true, force: true });
    await pool.end();
  });

  describe("auth", () => {
    it("rejects malformed credentials with the login form's message", async () => {
      const res = await request(app).post("/api/auth/login").send({ email: "nope", password: "x" });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("Enter a valid email and password (min 8 characters).");
    });

    it("rejects a wrong password without revealing whether the account exists", async () => {
      const res = await request(app)
        .post("/api/auth/login")
        .send({ email: adminEmail, password: "wrong-password" });
      expect(res.status).toBe(401);
      expect(res.body.error).toBe("Invalid email or password");
    });

    it("sets an httpOnly session cookie and returns the user", async () => {
      const res = await request(app).post("/api/auth/login").send({ email: hrEmail, password });
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ email: hrEmail, role: "hr" });
      expect(res.body.passwordHash).toBeUndefined();
      expect(String(res.headers["set-cookie"])).toMatch(/token=.+HttpOnly/i);
    });

    it("/me returns the current user; logout clears the cookie", async () => {
      const agent = request.agent(app);
      await agent.post("/api/auth/login").send({ email: hrEmail, password }).expect(200);
      expect((await agent.get("/api/auth/me").expect(200)).body.email).toBe(hrEmail);
      await agent.post("/api/auth/logout").expect(204);
      await agent.get("/api/auth/me").expect(401);
    });

    it("requires a session for every module", async () => {
      for (const path of ["/api/employees", "/api/certification-types", "/api/users"]) {
        const res = await request(app).get(path);
        expect(res.status).toBe(401);
        expect(res.body.error).toBe("Not authenticated");
      }
    });

    it("returns JSON 404 for unknown API routes", async () => {
      const res = await admin.get("/api/does-not-exist");
      expect(res.status).toBe(404);
      expect(res.body.error).toBeDefined();
    });
  });

  describe("users", () => {
    it("is admin-only", async () => {
      const res = await hr.get("/api/users");
      expect(res.status).toBe(403);
      expect(res.body.error).toBe("Insufficient permissions");
    });

    it("creates, rejects duplicate email, updates without changing password, deletes", async () => {
      const email = `new-${tag}@test.local`;
      const res = await admin
        .post("/api/users")
        .send({ name: "New User", email, role: "hr", password: "password123" })
        .expect(201);
      created.users.push(res.body.id);
      expect(res.body.passwordHash).toBeUndefined();

      const dup = await admin
        .post("/api/users")
        .send({ name: "Dup", email, role: "hr", password: "password123" });
      expect(dup.status).toBe(409);

      await admin
        .patch(`/api/users/${res.body.id}`)
        .send({ name: "Renamed", email, role: "admin", password: "" })
        .expect(200);
      // Blank password left the old one in place.
      await request(app).post("/api/auth/login").send({ email, password: "password123" }).expect(200);

      await admin.post("/api/users").send({ name: "x", email: "bad", role: "hr", password: "short" }).expect(400);
      await admin.delete(`/api/users/${res.body.id}`).expect(204);
      await admin.delete(`/api/users/${res.body.id}`).expect(404);
    });
  });

  let workerId: number;
  let officeId: number;
  let certTypeId: number;

  describe("employees", () => {
    it("creates employees and filters by type", async () => {
      const worker = await hr
        .post("/api/employees")
        .send({ name: `Worker ${tag}`, department: "Site", email: "", employeeType: "worker" })
        .expect(201);
      expect(worker.body.email).toBeNull();
      const office = await hr
        .post("/api/employees")
        .send({ name: `Office ${tag}`, department: "", email: `o-${tag}@test.local`, employeeType: "office_staff" })
        .expect(201);
      workerId = worker.body.id;
      officeId = office.body.id;
      created.employees.push(workerId, officeId);

      const workers = (await hr.get("/api/employees?type=worker").expect(200)).body as { id: number }[];
      expect(workers.map((e) => e.id)).toContain(workerId);
      expect(workers.map((e) => e.id)).not.toContain(officeId);
      await hr.get("/api/employees?type=bogus").expect(400);
    });

    it("requires an explicit employee type and a valid email", async () => {
      await hr.post("/api/employees").send({ name: "No type" }).expect(400);
      await hr.post("/api/employees").send({ name: "Bad", email: "x", employeeType: "worker" }).expect(400);
    });

    it("updates, clears blank fields, and 404s for unknown ids", async () => {
      const res = await hr
        .patch(`/api/employees/${workerId}`)
        .send({ department: "" })
        .expect(200);
      expect(res.body.department).toBeNull();
      expect(res.body.name).toBe(`Worker ${tag}`);
      await hr.patch("/api/employees/999999999").send({ name: "x" }).expect(404);
      await hr.patch("/api/employees/abc").send({ name: "x" }).expect(400);
    });
  });

  describe("certification types", () => {
    it("supports CRUD for admin and hr", async () => {
      const res = await hr
        .post("/api/certification-types")
        .send({ name: `Type ${tag}`, issuingBody: "Body", validityMonths: 12 })
        .expect(201);
      certTypeId = res.body.id;
      created.certTypes.push(certTypeId);
      const updated = await admin
        .patch(`/api/certification-types/${certTypeId}`)
        .send({ issuingBody: "", validityMonths: 24 })
        .expect(200);
      expect(updated.body).toMatchObject({ issuingBody: null, validityMonths: 24 });
      await hr.post("/api/certification-types").send({ name: "x", validityMonths: 0 }).expect(400);
    });
  });

  describe("employee certificates", () => {
    let recordId: number;

    it("only admins can add records", async () => {
      await hr
        .post("/api/employee-certificates")
        .field("employeeId", workerId)
        .field("certificationId", certTypeId)
        .field("issueDate", "2026-01-01")
        .expect(403);
    });

    it("computes expiry from the type (or override) and stores the file", async () => {
      const res = await admin
        .post("/api/employee-certificates")
        .field("employeeId", String(workerId))
        .field("certificationId", String(certTypeId))
        .field("issueDate", "2026-01-15")
        .field("customValidityMonths", "")
        .attach("file", Buffer.from("%PDF-1.4 test"), "cert.pdf")
        .expect(201);
      expect(res.body.expiryDate).toBe("2028-01-15");
      expect(res.body.fileUrl).toMatch(/\.pdf$/);
      recordId = res.body.id;

      const override = await admin
        .post("/api/employee-certificates")
        .field("employeeId", String(workerId))
        .field("certificationId", String(certTypeId))
        .field("issueDate", "2020-01-01")
        .field("customValidityMonths", "6")
        .expect(201);
      expect(override.body).toMatchObject({ expiryDate: "2020-07-01", status: "expired", fileUrl: null });
    });

    it("validates references and dates", async () => {
      const base = { employeeId: String(workerId), certificationId: String(certTypeId), issueDate: "2026-01-01" };
      const post = (fields: Record<string, string>) => {
        const req = admin.post("/api/employee-certificates");
        for (const [k, v] of Object.entries(fields)) req.field(k, v);
        return req;
      };
      expect((await post({ ...base, certificationId: "999999999" })).body.error).toBe("Invalid certificationId");
      expect((await post({ ...base, employeeId: "999999999" })).body.error).toBe("Invalid employeeId");
      await post({ ...base, issueDate: "not-a-date" }).expect(400);
    });

    it("lists records with their type for one employee type, and serves the file", async () => {
      const workers = (await hr.get("/api/employee-certificates?employeeType=worker").expect(200)).body;
      const record = workers.find((r: { id: number }) => r.id === recordId);
      expect(record.certification.name).toBe(`Type ${tag}`);
      const office = (await hr.get("/api/employee-certificates?employeeType=office_staff").expect(200)).body;
      expect(office.some((r: { id: number }) => r.id === recordId)).toBe(false);

      const file = await hr.get(`/api/employee-certificates/${recordId}/file`).expect(200);
      expect(file.headers["content-type"]).toBe("application/pdf");
      await hr.get("/api/employee-certificates/999999999/file").expect(404);
    });

    it("only admins can delete", async () => {
      await hr.delete(`/api/employee-certificates/${recordId}`).expect(403);
      await admin.delete(`/api/employee-certificates/${recordId}`).expect(204);
      await admin.delete(`/api/employee-certificates/${recordId}`).expect(404);
    });
  });

  describe("company certificates", () => {
    it("creates, lists, and deletes (admin only for writes)", async () => {
      await hr.post("/api/company-certificates").field("certificationId", certTypeId).field("issueDate", "2026-01-01").expect(403);
      const res = await admin
        .post("/api/company-certificates")
        .field("certificationId", String(certTypeId))
        .field("issueDate", "2026-01-01")
        .expect(201);
      expect(res.body.expiryDate).toBe("2028-01-01");
      const list = (await hr.get("/api/company-certificates").expect(200)).body;
      expect(list.find((r: { id: number }) => r.id === res.body.id).certification.id).toBe(certTypeId);
      await hr.get(`/api/company-certificates/${res.body.id}/file`).expect(404);
      await admin.delete(`/api/company-certificates/${res.body.id}`).expect(204);
    });
  });

  describe("expiry notifications", () => {
    it("emails due tiers once per record", async () => {
      const { runExpiryNotificationScan } = await import("../src/modules/notifications/notification.service");
      const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
      vi.stubGlobal("fetch", fetchMock);
      try {
        // Expired yesterday → all four tiers are due for this record.
        const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
        await admin
          .post("/api/company-certificates")
          .field("certificationId", String(certTypeId))
          .field("issueDate", yesterday)
          .field("customValidityMonths", "1")
          .expect(201);
        const res = await admin
          .post("/api/employee-certificates")
          .field("employeeId", String(officeId))
          .field("certificationId", String(certTypeId))
          .field("issueDate", "2000-01-01")
          .field("customValidityMonths", "1")
          .expect(201);
        expect(res.body.status).toBe("expired");

        const first = await runExpiryNotificationScan();
        expect(first.sent).toBeGreaterThanOrEqual(4);
        expect(fetchMock).toHaveBeenCalled();
        const second = await runExpiryNotificationScan();
        expect(second.sent).toBe(0);
      } finally {
        vi.unstubAllGlobals();
      }
    });
  });
});
