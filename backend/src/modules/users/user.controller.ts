import type { Request, Response } from "express";
import { idParamsSchema } from "../../lib/validation";
import { createUserSchema, updateUserSchema } from "./user.schema";
import * as userService from "./user.service";

export async function list(_req: Request, res: Response) {
  res.json(await userService.list());
}

export async function create(req: Request, res: Response) {
  const input = createUserSchema.parse(req.body);
  res.status(201).json(await userService.create(input));
}

export async function update(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  const input = updateUserSchema.parse(req.body);
  res.json(await userService.update(id, input));
}

export async function remove(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  await userService.remove(id);
  res.status(204).end();
}
