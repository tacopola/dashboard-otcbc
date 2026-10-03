import jwt from "jsonwebtoken";
import type { CookieOptions } from "express";
import { env } from "../config/env";

export type Role = "admin" | "hr" | "it";

/** Roles that use the main app; `it` uses the separate IT portal. */
export const STAFF_ROLES: Role[] = ["admin", "hr"];

/** What the session JWT carries. Unchanged from the Next.js version so existing sessions stay valid. */
export interface SessionUser {
  id: number;
  email: string;
  role: Role;
}

/** Who performed an action — recorded in the audit log. */
export interface Actor extends SessionUser {
  ip?: string;
}

export const SESSION_COOKIE = "token";
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export const sessionCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: "lax",
  maxAge: MAX_AGE_MS,
  path: "/",
};

export function signSessionToken(user: SessionUser): string {
  return jwt.sign({ id: user.id, email: user.email, role: user.role }, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN,
  } as jwt.SignOptions);
}

/** Returns null for a missing, expired, or tampered token — never throws. */
export function verifySessionToken(token: string | undefined): SessionUser | null {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as Partial<SessionUser> & {
      purpose?: string;
    };
    // Only real session tokens — never the short-lived two-factor token below.
    if (typeof payload.id !== "number" || payload.purpose) return null;
    return { id: payload.id, email: payload.email!, role: payload.role! };
  } catch {
    return null;
  }
}

// Between the password and the 2FA code: proves the password step passed,
// for 5 minutes, without being a session.
export const TWO_FACTOR_COOKIE = "two_factor";

export const twoFactorCookieOptions: CookieOptions = {
  ...sessionCookieOptions,
  maxAge: 5 * 60 * 1000,
};

export function signTwoFactorToken(userId: number): string {
  return jwt.sign({ sub: String(userId), purpose: "two_factor" }, env.JWT_SECRET, {
    expiresIn: "5m",
  });
}

export function verifyTwoFactorToken(token: string | undefined): number | null {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as { sub?: string; purpose?: string };
    return payload.purpose === "two_factor" ? Number(payload.sub) : null;
  } catch {
    return null;
  }
}
