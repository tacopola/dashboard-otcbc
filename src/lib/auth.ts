import "server-only";
import jwt from "jsonwebtoken";
import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "@/db/client";
import { users } from "@/db/schema";

export type Role = "admin" | "hr";

export interface SessionUser {
  id: number;
  email: string;
  role: Role;
}

const JWT_SECRET: string = (() => {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET environment variable must be set");
  return secret;
})();

const COOKIE_SECURE = process.env.COOKIE_SECURE !== "false";
const COOKIE_NAME = "token";
const MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export function signToken(user: SessionUser): string {
  return jwt.sign(user, JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  } as jwt.SignOptions);
}

/** Sets the session cookie — only callable from a Server Action or Route Handler. */
export async function setSessionCookie(user: SessionUser) {
  const store = await cookies();
  store.set(COOKIE_NAME, signToken(user), {
    httpOnly: true,
    secure: COOKIE_SECURE,
    sameSite: "lax",
    maxAge: MAX_AGE_SECONDS,
    path: "/",
  });
}

export async function clearSessionCookie() {
  const store = await cookies();
  store.delete(COOKIE_NAME);
}

/** Reads and verifies the session cookie. Returns null if absent/invalid — never throws. */
export async function getSession(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    return jwt.verify(token, JWT_SECRET) as SessionUser;
  } catch {
    return null;
  }
}

/** For Server Components/pages: redirects to /login if there's no session. */
export async function requireSession(): Promise<SessionUser> {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

/** For Server Components/pages: redirects if the session's role isn't allowed. */
export async function requireRole(...roles: Role[]): Promise<SessionUser> {
  const session = await requireSession();
  if (!roles.includes(session.role)) redirect("/");
  return session;
}

export interface CurrentUser extends SessionUser {
  name: string;
}

/**
 * The JWT only carries id/email/role — pages that need to display the
 * user's name (e.g. the sidebar) look it up fresh so a name change takes
 * effect without waiting for the session to expire.
 */
export async function getCurrentUser(): Promise<CurrentUser> {
  const session = await requireSession();
  const [row] = await db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role })
    .from(users)
    .where(eq(users.id, session.id));
  if (!row) redirect("/login");
  return row;
}

/**
 * For Server Actions: same role check, but returns an error object instead of
 * redirecting, since a mid-form redirect would be a confusing UX for "you're
 * not allowed to do that" — the caller decides how to surface it.
 */
export async function assertRole(
  ...roles: Role[]
): Promise<{ session: SessionUser; error?: undefined } | { session?: undefined; error: string }> {
  const session = await getSession();
  if (!session) return { error: "Not authenticated" };
  if (!roles.includes(session.role)) return { error: "Insufficient permissions" };
  return { session };
}
