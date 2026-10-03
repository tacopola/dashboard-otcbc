import { NotFoundError } from "../../lib/errors";
import * as employeeRepository from "./employee.repository";
import type { CreateEmployeeInput, EmployeeType, UpdateEmployeeInput } from "./employee.schema";

export function list(filter: { type?: EmployeeType }) {
  return employeeRepository.list(filter);
}

export function create(input: CreateEmployeeInput) {
  return employeeRepository.create(input);
}

export async function update(id: number, input: UpdateEmployeeInput) {
  const employee = await employeeRepository.update(id, input);
  if (!employee) throw new NotFoundError("Employee not found");
  return employee;
}

/** Also removes the employee's certification records (ON DELETE CASCADE). */
export async function remove(id: number) {
  if (!(await employeeRepository.remove(id))) throw new NotFoundError("Employee not found");
}
