import type { NextFunction, Request, Response } from "express";
import { ForbiddenError, UnauthorizedError } from "../lib/errors";
import { SESSION_COOKIE, verifySessionToken, type Role, type SessionUser } from "../lib/session";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by `authenticate` — present on every route mounted behind it. */
      user?: SessionUser;
    }
  }
}

/** Authentication: who is this? Rejects requests without a valid session cookie. */
export function authenticate(req: Request, _res: Response, next: NextFunction) {
  const user = verifySessionToken(req.cookies?.[SESSION_COOKIE]);
  if (!user) throw new UnauthorizedError();
  req.user = user;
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

/** For controllers behind `authenticate`, where the user is guaranteed. */
export function currentUser(req: Request): SessionUser {
  if (!req.user) throw new UnauthorizedError();
  return req.user;
}
