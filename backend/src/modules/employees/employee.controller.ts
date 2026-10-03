import type { Request, Response } from "express";
import { idParamsSchema } from "../../lib/validation";
import {
  createEmployeeSchema,
  listEmployeesQuerySchema,
  updateEmployeeSchema,
} from "./employee.schema";
import * as employeeService from "./employee.service";

export async function list(req: Request, res: Response) {
  const query = listEmployeesQuerySchema.parse(req.query);
  res.json(await employeeService.list(query));
}

export async function create(req: Request, res: Response) {
  const input = createEmployeeSchema.parse(req.body);
  res.status(201).json(await employeeService.create(input));
}

export async function update(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  const input = updateEmployeeSchema.parse(req.body);
  res.json(await employeeService.update(id, input));
}

export async function remove(req: Request, res: Response) {
  const { id } = idParamsSchema.parse(req.params);
  await employeeService.remove(id);
  res.status(204).end();
}
