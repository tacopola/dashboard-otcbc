// Roles, permissions and teams.
// Run: TEST_DATABASE_URL=postgres://... npm test (a throwaway, migrated database)
import crypto from "node:crypto";
import { Secret, TOTP } from "otpauth";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ROLE_KEYS, SYSTEM_ROLES, type Permission, type RoleKey } from "../src/lib/permissions";

const enabled = Boolean(process.env.TEST_DATABASE_URL);

describe.skipIf(!enabled)("roles and teams", async () => {
  const { createApp, MODULES } = await import("../src/app");
  const { db, inTransaction, pool } = await import("../src/db");
  const schema = await import("../src/db/schema");
  const { and, eq, inArray, ne } = await import("drizzle-orm");
  const { routeTable } = await import("./route-table");
  const { outbox } = await import("./outbox");
  const userRepository = await import("../src/modules/users/user.repository");
  const userService = await import("../src/modules/users/user.service");
  const settingsRepository = await import("../src/modules/settings/settings.repository");
  const { runExpiryNotificationScan } =
    await import("../src/modules/notifications/notification.service");
  const { hashPassword } = await import("../src/lib/passwords");

  const app = createApp();
  const tag = crypto.randomUUID().slice(0, 8);
  const password = "a-long-test-password";
  const userIds: number[] = [];
  const teamIds: number[] = [];
  const employeeIds: number[] = [];
  const equipmentIds: number[] = [];

  async function makeUser(name: string, role: RoleKey, teams: number[] = []) {
    const user = await userRepository.create({
      name,
      email: `${name}-${tag}@test.local`,
      role,
      teamIds: teams,
      passwordHash: await hashPassword(password),
    });
    userIds.push(user.id);
    return user;
  }

  async function signIn(email: string) {
    const agent = request.agent(app);
    const res = await agent.post("/api/auth/login").send({ email, password }).expect(200);
    if (res.body.step === "setup") {
      const code = new TOTP({ secret: Secret.fromBase32(res.body.secret) }).generate();
      await agent.post("/api/auth/mfa/verify").send({ code }).expect(200);
    }
    return agent;
  }

  type Agent = ReturnType<typeof request.agent>;
  const agents = {} as Record<RoleKey, Agent>;
  const admin = await makeUser("admin", "tenant_admin");
  const settingsBefore = await settingsRepository.get();

  beforeAll(async () => {
    for (const role of ROLE_KEYS) {
      agents[role] = await signIn(
        role === "tenant_admin" ? admin.email : (await makeUser(role, role)).email
      );
    }
  });

  afterAll(async () => {
    // Other test files rely on the migrated reminder routing
    await settingsRepository.update(settingsBefore);
    if (equipmentIds.length) {
      await db.delete(schema.equipment).where(inArray(schema.equipment.id, equipmentIds));
    }
    if (employeeIds.length) {
      await db.delete(schema.employees).where(inArray(schema.employees.id, employeeIds));
    }
    await db.delete(schema.users).where(inArray(schema.users.id, userIds));
    if (teamIds.length) await db.delete(schema.teams).where(inArray(schema.teams.id, teamIds));
    await pool.end();
  });

  it("every route answers 403 exactly when the role lacks its permission", async () => {
    const wrong: string[] = [];
    for (const route of routeTable(MODULES)) {
      // An id that doesn't exist: allowed requests end in 400/404, so nothing changes
      const path = route.path.replace(/:\w+/g, "999999");
      for (const role of ROLE_KEYS) {
        const req = agents[role][route.method as "get" | "post" | "patch" | "delete"](path);
        const res =
          route.method === "get" || route.method === "delete" ? await req : await req.send({});
        const allowed = SYSTEM_ROLES[role].permissions.includes(route.permission as Permission);
        if (res.status === 500 || (res.status === 403) === allowed) {
          wrong.push(`${role} ${route.method.toUpperCase()} ${path}: ${res.status}`);
        }
      }
    }
    expect(wrong).toEqual([]);
  });

  it("/me lists the role's permissions for the web app", async () => {
    const me = (await agents.viewer.get("/api/auth/me").expect(200)).body;
    expect(me.role).toBe("viewer");
    expect([...me.permissions].sort()).toEqual([...SYSTEM_ROLES.viewer.permissions].sort());
  });

  describe("viewers", () => {
    it("can't see the full NRIC/FIN, or any employee", async () => {
      const employee = await agents.user
        .post("/api/employees")
        .send({ name: `Viewed ${tag}`, employeeType: "worker", nricFin: "S1234567D" })
        .expect(201);
      employeeIds.push(employee.body.id);
      await agents.viewer.get(`/api/employees/${employee.body.id}/nric`).expect(403);
      await agents.viewer.get(`/api/employees/${employee.body.id}`).expect(403);
      await agents.viewer.get("/api/employees").expect(403);
      await agents.user.get(`/api/employees/${employee.body.id}/nric`).expect(200);
    });

    it("get the dashboard's totals but no named items", async () => {
      const worker = await agents.user
        .post("/api/employees")
        .send({
          name: `Expired ${tag}`,
          employeeType: "worker",
          workPassType: "work_permit",
          workPassExpiry: "2020-01-01",
        })
        .expect(201);
      employeeIds.push(worker.body.id);
      const viewer = (await agents.viewer.get("/api/compliance/summary").expect(200)).body;
      const user = (await agents.user.get("/api/compliance/summary").expect(200)).body;
      expect(viewer.byKind).toEqual(user.byKind);
      expect(viewer.counts).toEqual(user.counts);
      expect(user.attention.length).toBeGreaterThan(0);
      expect(viewer.attention).toEqual([]);
      expect(JSON.stringify(viewer)).not.toContain(`Expired ${tag}`);
      await agents.viewer.get("/api/procurement/summary").expect(200);
      await agents.viewer.get("/api/compliance/items").expect(403);
    });
  });

  describe("reminders", () => {
    // Who got emails about this item
    const sentTo = (since: number, text: string) =>
      [
        ...new Set(
          outbox
            .slice(since)
            .filter((e) => e.subject.includes(text) || e.text.includes(text))
            .map((e) => e.to)
        ),
      ].sort();

    it("go to the responsible team only, and to everyone who sees records when no team is set", async () => {
      const team = async (name: string) => {
        const res = await agents.tenant_admin
          .post("/api/teams")
          .send({ name: `${name} ${tag}` })
          .expect(201);
        teamIds.push(res.body.id);
        return res.body.id as number;
      };
      const employeeTeam = await team("People");
      const companyTeam = await team("Company");
      // Teams grant nothing: a viewer in the team still gets no record emails
      const empUser = await makeUser("emp", "user", [employeeTeam]);
      const coUser = await makeUser("co", "user", [companyTeam]);
      const empViewer = await makeUser("empviewer", "viewer", [employeeTeam]);
      await agents.tenant_admin
        .patch("/api/settings")
        .send({ employeeTeamId: employeeTeam, companyTeamId: companyTeam })
        .expect(200);

      const worker = await agents.user
        .post("/api/employees")
        .send({
          name: `Worker ${tag}`,
          employeeType: "worker",
          workPassType: "work_permit",
          workPassExpiry: "2020-01-01",
        })
        .expect(201);
      employeeIds.push(worker.body.id);
      const crane = await agents.user
        .post("/api/equipment")
        .field("name", `Crane ${tag}`)
        .field("category", "lifting")
        .field("nextInspectionDate", "2020-01-01")
        .expect(201);
      equipmentIds.push(crane.body.id);

      let since = outbox.length;
      await runExpiryNotificationScan();
      expect(sentTo(since, `Worker ${tag}`)).toEqual([empUser.email]);
      expect(sentTo(since, `Crane ${tag}`)).toEqual([coUser.email]);

      // No team: every active tenant admin and user, never viewers
      await agents.tenant_admin.patch("/api/settings").send({ employeeTeamId: null }).expect(200);
      const traveller = await agents.user
        .post("/api/employees")
        .send({
          name: `Traveller ${tag}`,
          employeeType: "office_staff",
          passportExpiry: "2020-01-01",
        })
        .expect(201);
      employeeIds.push(traveller.body.id);
      since = outbox.length;
      await runExpiryNotificationScan();
      const everyone = sentTo(since, `Traveller ${tag}`);
      expect(everyone).toEqual(expect.arrayContaining([empUser.email, coUser.email, admin.email]));
      expect(everyone).not.toContain(empViewer.email);
      expect(everyone.some((e) => e.startsWith("viewer-"))).toBe(false);
    });
  });

  describe("tenant admins", () => {
    it("can't change their own role or deactivate themselves", async () => {
      await agents.tenant_admin.patch(`/api/users/${admin.id}`).send({ role: "user" }).expect(400);
      await agents.tenant_admin.post(`/api/users/${admin.id}/deactivate`).expect(400);
      await agents.tenant_admin.delete(`/api/users/${admin.id}`).expect(400);
    });

    it("the last active tenant admin can't be demoted, deactivated or deleted", async () => {
      // Other test runs leave tenant admins behind, so suspend them inside a
      // transaction that is rolled back at the end
      const other = { id: 0, email: "someone-else@test.local" };
      const rolledBack = inTransaction(async () => {
        const admins = await db
          .select({ id: schema.userRoles.userId })
          .from(schema.userRoles)
          .innerJoin(schema.roles, eq(schema.roles.id, schema.userRoles.roleId))
          .where(eq(schema.roles.key, "tenant_admin"));
        await db
          .update(schema.users)
          .set({ status: "suspended" })
          .where(
            and(
              ne(schema.users.id, admin.id),
              inArray(
                schema.users.id,
                admins.map((a) => a.id)
              )
            )
          );
        await expect(userService.update(other, admin.id, { role: "user" })).rejects.toThrow(
          /last active tenant admin/
        );
        await expect(userService.setActive(other, admin.id, false)).rejects.toThrow(
          /last active tenant admin/
        );
        await expect(userService.remove(other, admin.id)).rejects.toThrow(
          /last active tenant admin/
        );
        throw new Error("roll back");
      });
      await expect(rolledBack).rejects.toThrow("roll back");

      // With a second admin, either can be demoted
      const second = await makeUser("second", "tenant_admin");
      await agents.tenant_admin.patch(`/api/users/${second.id}`).send({ role: "user" }).expect(200);
    });

    it("manage teams and memberships, audited", async () => {
      const res = await agents.tenant_admin
        .post("/api/teams")
        .send({ name: `Night shift ${tag}` })
        .expect(201);
      teamIds.push(res.body.id);
      await agents.tenant_admin
        .post("/api/teams")
        .send({ name: `NIGHT SHIFT ${tag}` })
        .expect(409);
      const member = await makeUser("member", "user");
      const updated = await agents.tenant_admin
        .patch(`/api/users/${member.id}`)
        .send({ teamIds: [res.body.id] })
        .expect(200);
      expect(updated.body.teamIds).toEqual([res.body.id]);
      // Changing teams doesn't sign anyone out: teams grant nothing
      const teams = (await agents.tenant_admin.get("/api/teams").expect(200)).body as {
        id: number;
        memberCount: number;
      }[];
      expect(teams.find((t) => t.id === res.body.id)?.memberCount).toBe(1);
      await agents.tenant_admin.delete(`/api/teams/${res.body.id}`).expect(204);
      const users = (await agents.tenant_admin.get("/api/users").expect(200)).body as {
        id: number;
        teamIds: number[];
      }[];
      expect(users.find((u) => u.id === member.id)?.teamIds).toEqual([]);

      const log = (
        await agents.tenant_admin
          .get("/api/audit-logs")
          .query({ q: `Night shift ${tag}` })
          .expect(200)
      ).body.entries;
      expect(log.map((e: { action: string }) => e.action)).toEqual(
        expect.arrayContaining(["team.create", "team.delete"])
      );
    });
  });
});
