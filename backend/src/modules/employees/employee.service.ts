import { computeStatus } from "../../lib/cert-expiry";
import { BadRequestError, NotFoundError } from "../../lib/errors";
import type { Actor } from "../../lib/session";
import * as auditService from "../audit/audit.service";
import * as projectRepository from "../projects/project.repository";
import * as employeeRepository from "./employee.repository";
import type { CreateEmployeeInput, EmployeeType, UpdateEmployeeInput } from "./employee.schema";

export async function list(filter: { type?: EmployeeType }) {
  const rows = await employeeRepository.list(filter);
  return rows.map((e) => ({
    ...e,
    workPassStatus: e.workPassExpiry ? computeStatus(e.workPassExpiry) : null,
  }));
}

async function assertValid(values: {
  projectId?: number | null;
  workPassType?: string | null;
  workPassExpiry?: string | null;
}) {
  if (values.projectId && !(await projectRepository.findById(values.projectId))) {
    throw new BadRequestError("Invalid projectId");
  }
  if (values.workPassExpiry && !values.workPassType) {
    throw new BadRequestError("Choose the work pass type for this expiry date");
  }
}

export async function create(actor: Actor, input: CreateEmployeeInput) {
  await assertValid(input);
  const employee = await employeeRepository.create(input);
  await auditService.record(actor, {
    action: "employee.create",
    entityType: "employee",
    entityId: employee.id,
    summary: `Added employee ${employee.name}`,
  });
  return employee;
}

export async function update(actor: Actor, id: number, input: UpdateEmployeeInput) {
  const existing = await employeeRepository.findById(id);
  if (!existing) throw new NotFoundError("Employee not found");
  await assertValid({ ...existing, ...input });
  const employee = (await employeeRepository.update(id, input))!;
  await auditService.record(actor, {
    action: "employee.update",
    entityType: "employee",
    entityId: id,
    summary:
      input.workPassExpiry !== undefined && input.workPassExpiry !== existing.workPassExpiry
        ? `Updated ${employee.name}: work pass expiry ${existing.workPassExpiry ?? "—"} → ${employee.workPassExpiry ?? "—"}`
        : `Updated employee ${employee.name}`,
  });
  return employee;
}

/** Also removes the employee's certification records (ON DELETE CASCADE). */
export async function remove(actor: Actor, id: number) {
  const existing = await employeeRepository.findById(id);
  if (!existing || !(await employeeRepository.remove(id))) {
    throw new NotFoundError("Employee not found");
  }
  await auditService.record(actor, {
    action: "employee.delete",
    entityType: "employee",
    entityId: id,
    summary: `Deleted employee ${existing.name} and their certificate records`,
  });
}
