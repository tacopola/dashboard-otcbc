import type { NextFunction, Request, Response } from "express";
import { DEPARTMENT_ROLES, type Department } from "../lib/departments";
import { ForbiddenError, UnauthorizedError } from "../lib/errors";
import {
  SESSION_COOKIE,
  verifySessionToken,
  type Actor,
  type Role,
  type SessionUser,
} from "../lib/session";
import * as userRepository from "../modules/users/user.repository";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by `authenticate` — present on every route mounted behind it. */
      user?: SessionUser;
    }
  }
}

/**
 * Authentication: who is this? Requires a valid session cookie for an account
 * that still exists and is active. The role is read from the database, so
 * deactivating an account or changing its role takes effect immediately.
 */
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const session = verifySessionToken(req.cookies?.[SESSION_COOKIE]);
  if (!session) throw new UnauthorizedError();
  const user = await userRepository.findById(session.id);
  if (!user || !user.active) throw new UnauthorizedError();
  req.user = { id: user.id, email: user.email, role: user.role };
  next();
}

/** Authorization: may they do this? Use after `authenticate`. */
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw new UnauthorizedError();
    if (!roles.includes(req.user.role)) throw new ForbiddenError();
    next();
  };
}

/** Authorization by department; see lib/departments.ts for who has access. */
export function requireDepartment(department: Department) {
  return requireRole(...DEPARTMENT_ROLES[department]);
}

/** For controllers behind `authenticate`, where the user is guaranteed. */
export function currentUser(req: Request): SessionUser {
  if (!req.user) throw new UnauthorizedError();
  return req.user;
}

/** The signed-in user plus request details, for services that write the audit log. */
export function actorFrom(req: Request): Actor {
  return { ...currentUser(req), ip: req.ip };
}
