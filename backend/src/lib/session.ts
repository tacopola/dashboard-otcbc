import crypto from "node:crypto";
import type { CookieOptions } from "express";
import { env } from "../config/env";
import { SYSTEM_ROLES, type Permission, type RoleKey } from "./permissions";

export type Role = "admin" | "hr" | "it";

export const STAFF_ROLES: Role[] = ["admin", "hr"];

// TEMPORARY until roles move to user_roles: it = Tenant admin, admin and hr = User
export const roleKeyOf = (role: Role): RoleKey => (role === "it" ? "tenant_admin" : "user");

export const permissionsOf = (role: Role): readonly Permission[] =>
  SYSTEM_ROLES[roleKeyOf(role)].permissions;

export interface SessionUser {
  id: number;
  email: string;
  role: Role;
  permissions: readonly Permission[];
}

// Who did an action (for the audit log)
export interface Actor {
  id: number;
  email: string;
  ip?: string;
}

// Signed out after 12 hours without a request, and after 7 days regardless
export const IDLE_TIMEOUT_MS = 12 * 60 * 60 * 1000;
export const ABSOLUTE_TIMEOUT_MS = 7 * 24 * 60 * 60 * 1000;
// Between the password and the MFA code
export const MFA_PENDING_MS = 5 * 60 * 1000;

// __Host- pins the cookie to this exact host (no Domain, Path=/, Secure).
// Browsers only accept it over HTTPS, so local http uses the plain name
export const SESSION_COOKIE = env.COOKIE_SECURE ? "__Host-dashboard_session" : "dashboard_session";

export const sessionCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: "lax",
  path: "/",
  maxAge: ABSOLUTE_TIMEOUT_MS,
};

export const { maxAge: _maxAge, ...clearCookieOptions } = sessionCookieOptions;

// Random token for a cookie or emailed link. Only its hash is stored
export function newToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}
