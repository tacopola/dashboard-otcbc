import type { NextFunction, Request, Response } from "express";
import { ForbiddenError, UnauthorizedError } from "../lib/errors";
import type { Permission } from "../lib/permissions";
import { SESSION_COOKIE, type Actor, type SessionUser } from "../lib/session";
import * as authService from "../modules/auth/auth.service";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      // Set by authenticate
      user?: SessionUser;
    }
  }
}

// Checks the session cookie against the sessions table. The account and role are
// read fresh, so deactivation and role changes apply right away
export async function authenticate(req: Request, _res: Response, next: NextFunction) {
  const user = await authService.sessionUser(req.cookies?.[SESSION_COOKIE]);
  if (!user) throw new UnauthorizedError();
  req.user = user;
  next();
}

// Every signed-in route declares one (tests/routes.test.ts checks). The UI only
// hides what you can't do; this is what enforces it
export function requirePermission(permission: Permission) {
  return Object.assign(
    (req: Request, _res: Response, next: NextFunction) => {
      if (!req.user) throw new UnauthorizedError();
      if (!req.user.permissions.includes(permission)) throw new ForbiddenError();
      next();
    },
    { permission }
  );
}

// Marks a route that needs no permission: signing in, emailed links, your own
// account, health. The route lint accepts these
export function publicRoute(reason: string) {
  return Object.assign((_req: Request, _res: Response, next: NextFunction) => next(), {
    publicRoute: reason,
  });
}

// The logged-in user (use after authenticate)
export function currentUser(req: Request): SessionUser {
  if (!req.user) throw new UnauthorizedError();
  return req.user;
}

// User + IP, for the audit log
export function actorFrom(req: Request): Actor {
  const { id, email } = currentUser(req);
  return { id, email, ip: req.ip };
}

// IP and browser, for services that record sessions or email links
export function requestContext(req: Request) {
  return { ip: req.ip, userAgent: req.get("user-agent") };
}
