import type { Request, Response } from "express";
import { idParamsSchema } from "../../lib/validation";
import { actorFrom } from "../../middleware/auth.middleware";
import { createProjectSchema, updateProjectSchema } from "./project.schema";
import * as projectService from "./project.service";

export async function list(_req: Request, res: Response) {
  res.json(await projectService.list());
}

export async function create(req: Request, res: Response) {
  const input = createProjectSchema.parse(req.body);
  res.status(201).json(await projectService.create(actorFrom(req), input));
}

export async function update(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  const input = updateProjectSchema.parse(req.body);
  res.json(await projectService.update(actorFrom(req), id, input));
}

export async function remove(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  await projectService.remove(actorFrom(req), id);
  res.status(204).end();
}
