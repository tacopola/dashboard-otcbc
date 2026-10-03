import bcrypt from "bcryptjs";
import { UnauthorizedError } from "../../lib/errors";
import * as userRepository from "../users/user.repository";
import type { LoginInput } from "./auth.schema";

/** Verifies credentials; the controller turns the result into a session cookie. */
export async function login({ email, password }: LoginInput) {
  const user = await userRepository.findByEmailWithPassword(email);
  // Same message for unknown email and wrong password, so the response
  // doesn't reveal which accounts exist.
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    throw new UnauthorizedError("Invalid email or password");
  }
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

/**
 * The JWT only carries id/email/role — the name is looked up fresh so a name
 * change shows up without waiting for the session to expire. A session for a
 * since-deleted account is treated as signed out.
 */
export async function getCurrentUser(id: number) {
  const user = await userRepository.findById(id);
  if (!user) throw new UnauthorizedError();
  return user;
}
