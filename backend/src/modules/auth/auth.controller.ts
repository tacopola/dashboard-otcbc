import type { Request, Response } from "express";
import { BadRequestError } from "../../lib/errors";
import { SESSION_COOKIE, sessionCookieOptions, signSessionToken } from "../../lib/session";
import { currentUser } from "../../middleware/auth.middleware";
import { loginSchema, type Portal } from "./auth.schema";
import * as authService from "./auth.service";

function loginFor(portal: Portal) {
  return async (req: Request, res: Response) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      throw new BadRequestError("Enter a valid email and password (min 8 characters).");
    }
    const user = await authService.login(parsed.data, portal, req.ip);
    res.cookie(SESSION_COOKIE, signSessionToken(user), sessionCookieOptions);
    res.json(user);
  };
}

export const login = loginFor("staff");
export const itLogin = loginFor("it");

export function logout(_req: Request, res: Response) {
  const { maxAge: _maxAge, ...clearOptions } = sessionCookieOptions;
  res.clearCookie(SESSION_COOKIE, clearOptions);
  res.status(204).end();
}

export async function me(req: Request, res: Response) {
  res.json(await authService.getCurrentUser(currentUser(req).id));
}
