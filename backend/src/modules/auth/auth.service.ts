import bcrypt from "bcryptjs";
import { ForbiddenError, UnauthorizedError } from "../../lib/errors";
import { STAFF_ROLES } from "../../lib/session";
import * as auditService from "../audit/audit.service";
import * as userRepository from "../users/user.repository";
import type { LoginInput, Portal } from "./auth.schema";

/** Verifies credentials for one portal; the controller turns the result into a session cookie. */
export async function login({ email, password }: LoginInput, portal: Portal, ip?: string) {
  const user = await userRepository.findByEmailWithPassword(email);
  // Same message for unknown email and wrong password, so the response
  // doesn't reveal which accounts exist.
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    await auditService.record(
      null,
      { action: "auth.login_failed", summary: `Failed ${portal} sign-in for ${email}` },
      email
    );
    throw new UnauthorizedError("Invalid email or password");
  }

  const actor = { id: user.id, email: user.email, role: user.role, ip };
  if (!user.active) {
    await auditService.record(actor, {
      action: "auth.login_blocked",
      entityType: "user",
      entityId: user.id,
      summary: `Blocked sign-in for deactivated account ${email}`,
    });
    throw new ForbiddenError("This account has been deactivated. Contact IT.");
  }
  if (portal === "it" && user.role !== "it") {
    throw new ForbiddenError("This sign-in page is for IT accounts only.");
  }
  if (portal === "staff" && !STAFF_ROLES.includes(user.role)) {
    throw new ForbiddenError("IT accounts sign in at /it/login.");
  }

  await userRepository.update(user.id, { lastLoginAt: new Date() });
  await auditService.record(actor, {
    action: "auth.login",
    entityType: "user",
    entityId: user.id,
    summary: `${user.email} signed in to the ${portal === "it" ? "IT portal" : "app"}`,
  });
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

/** The JWT carries no name; it's looked up fresh so renames show immediately. */
export async function getCurrentUser(id: number) {
  const user = await userRepository.findById(id);
  if (!user || !user.active) throw new UnauthorizedError();
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}
