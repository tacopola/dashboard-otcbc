import bcrypt from "bcryptjs";
import { ForbiddenError, UnauthorizedError } from "../../lib/errors";
import { STAFF_ROLES } from "../../lib/session";
import { decryptSecret, encryptSecret, enrolmentQr, newSecret, verifyCode } from "../../lib/totp";
import * as auditService from "../audit/audit.service";
import * as userRepository from "../users/user.repository";
import type { LoginInput, Portal } from "./auth.schema";

type UserRow = NonNullable<Awaited<ReturnType<typeof userRepository.findByEmailWithPassword>>>;

/** Step 1 for both portals: the password, account status, and the right sign-in page. */
export async function verifyPassword({ email, password }: LoginInput, portal: Portal, ip?: string) {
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

  if (!user.active) {
    await auditService.record(actorOf(user, ip), {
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
  return user;
}

const actorOf = (user: UserRow, ip?: string) => ({
  id: user.id,
  email: user.email,
  role: user.role,
  ip,
});

/** Final step: record the sign-in. The controller then issues the session cookie. */
export async function completeSignIn(user: UserRow, portal: Portal, ip?: string) {
  await userRepository.update(user.id, { lastLoginAt: new Date() });
  await auditService.record(actorOf(user, ip), {
    action: "auth.login",
    entityType: "user",
    entityId: user.id,
    summary: `${user.email} signed in to the ${portal === "it" ? "IT portal" : "app"}`,
  });
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

/**
 * IT step 2 setup. Already enrolled → ask for a code. Not yet → return the QR
 * code to scan (the same secret until enrolment completes, so a retry still
 * matches what was scanned).
 */
export async function startTwoFactor(user: UserRow) {
  if (user.totpEnabled) return { step: "verify" as const };
  let secret: string;
  if (user.totpSecret) {
    secret = decryptSecret(user.totpSecret);
  } else {
    secret = newSecret();
    await userRepository.update(user.id, { totpSecret: encryptSecret(secret) });
  }
  return { step: "setup" as const, secret, qr: await enrolmentQr(secret, user.email) };
}

export async function verifyTwoFactor(userId: number, code: string, ip?: string) {
  const user = await userRepository.findByIdWithSecret(userId);
  if (!user || !user.active || user.role !== "it" || !user.totpSecret) {
    throw new UnauthorizedError("Your sign-in expired. Enter your password again.");
  }
  if (!verifyCode(decryptSecret(user.totpSecret), code)) {
    await auditService.record(actorOf(user, ip), {
      action: "auth.2fa_failed",
      entityType: "user",
      entityId: user.id,
      summary: `Wrong 2FA code for ${user.email}`,
    });
    throw new UnauthorizedError("That code is not valid. Check your authenticator app.");
  }
  if (!user.totpEnabled) {
    await userRepository.update(user.id, { totpEnabled: true });
    await auditService.record(actorOf(user, ip), {
      action: "auth.2fa_enrolled",
      entityType: "user",
      entityId: user.id,
      summary: `${user.email} set up two-factor sign-in`,
    });
  }
  return completeSignIn(user, "it", ip);
}

/** The JWT carries no name; it's looked up fresh so renames show immediately. */
export async function getCurrentUser(id: number) {
  const user = await userRepository.findById(id);
  if (!user || !user.active) throw new UnauthorizedError();
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}
