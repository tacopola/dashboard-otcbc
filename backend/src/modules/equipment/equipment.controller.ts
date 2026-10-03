import type { Request, Response } from "express";
import { idParamsSchema } from "../../lib/validation";
import { actorFrom } from "../../middleware/auth.middleware";
import { createEquipmentSchema, updateEquipmentSchema } from "./equipment.schema";
import * as equipmentService from "./equipment.service";

function uploadedFile(req: Request) {
  return req.file && { originalName: req.file.originalname, buffer: req.file.buffer };
}

export async function list(_req: Request, res: Response) {
  res.json(await equipmentService.list());
}

export async function create(req: Request, res: Response) {
  const input = createEquipmentSchema.parse(req.body);
  res.status(201).json(await equipmentService.create(actorFrom(req), input, uploadedFile(req)));
}

export async function update(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  const input = updateEquipmentSchema.parse(req.body);
  res.json(await equipmentService.update(actorFrom(req), id, input, uploadedFile(req)));
}

export async function remove(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  await equipmentService.remove(actorFrom(req), id);
  res.status(204).end();
}

export async function downloadFile(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  const { data, contentType } = await equipmentService.getFile(id);
  res.type(contentType).send(data);
}
