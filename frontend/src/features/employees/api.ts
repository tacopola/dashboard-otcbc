import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { CertStatus } from "@/components/shared/StatusBadge";

export type EmployeeType = "office_staff" | "worker";

export type WorkPassType = "work_permit" | "s_pass" | "employment_pass";

export const WORK_PASS_LABELS: Record<WorkPassType, string> = {
  work_permit: "Work Permit",
  s_pass: "S Pass",
  employment_pass: "Employment Pass",
};

export interface Employee {
  id: number;
  name: string;
  department: string | null;
  email: string | null;
  employeeType: EmployeeType;
  projectId: number | null;
  project: { id: number; code: string; name: string } | null;
  workPassType: WorkPassType | null;
  workPassNumber: string | null;
  workPassExpiry: string | null;
  workPassStatus: CertStatus | null;
}

export interface EmployeeInput {
  name: string;
  /** Blank clears the field. */
  department: string;
  /** Blank clears the field. */
  email: string;
  employeeType: EmployeeType;
  /** Site the employee is deployed to; "" = none. */
  projectId: string;
}

export interface WorkPassInput {
  /** "" = citizen/PR, no pass. */
  workPassType: WorkPassType | "";
  workPassNumber: string;
  workPassExpiry: string;
}

export const employeesKey = ["employees"] as const;

export function useEmployees(type?: EmployeeType) {
  return useQuery({
    queryKey: [...employeesKey, type ?? "all"],
    queryFn: () => api<Employee[]>(type ? `/employees?type=${type}` : "/employees"),
  });
}

export function createEmployee(input: EmployeeInput) {
  return api<Employee>("/employees", { method: "POST", body: input });
}

export function updateEmployee(id: number, input: EmployeeInput) {
  return api<Employee>(`/employees/${id}`, { method: "PATCH", body: input });
}

export function updateWorkPass(id: number, input: WorkPassInput) {
  return api<Employee>(`/employees/${id}`, { method: "PATCH", body: input });
}

export function deleteEmployee(id: number) {
  return api(`/employees/${id}`, { method: "DELETE" });
}

/** Deploy an employee to a project/site, or take them off site (null). */
export function assignToProject(employeeId: number, projectId: number | null) {
  return api<Employee>(`/employees/${employeeId}`, {
    method: "PATCH",
    body: { projectId: projectId ?? "" },
  });
}
