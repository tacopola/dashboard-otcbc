import bcrypt from "bcryptjs";
import { ConflictError, NotFoundError } from "../../lib/errors";
import * as userRepository from "./user.repository";
import type { CreateUserInput, UpdateUserInput } from "./user.schema";

const BCRYPT_ROUNDS = 12;

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export function list() {
  return userRepository.list();
}

export async function getById(id: number) {
  const user = await userRepository.findById(id);
  if (!user) throw new NotFoundError("User not found");
  return user;
}

export async function create(input: CreateUserInput) {
  const { password, ...rest } = input;
  if (await userRepository.emailTaken(rest.email)) {
    throw new ConflictError("A user with this email already exists");
  }
  return userRepository.create({ ...rest, passwordHash: await hashPassword(password) });
}

export async function update(id: number, input: UpdateUserInput) {
  const { password, ...rest } = input;
  if (rest.email && (await userRepository.emailTaken(rest.email, id))) {
    throw new ConflictError("A user with this email already exists");
  }
  const values = password ? { ...rest, passwordHash: await hashPassword(password) } : rest;
  const user = await userRepository.update(id, values);
  if (!user) throw new NotFoundError("User not found");
  return user;
}

export async function remove(id: number) {
  if (!(await userRepository.remove(id))) throw new NotFoundError("User not found");
}
