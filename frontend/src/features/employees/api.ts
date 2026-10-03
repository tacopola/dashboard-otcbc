import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { CertStatus } from "@/components/shared/StatusBadge";

export type EmployeeType = "office_staff" | "worker";

/** "local" = Singapore citizen / PR: no pass, so no number or expiry. */
export type WorkPassType = "work_permit" | "s_pass" | "employment_pass" | "local";

export const WORK_PASS_LABELS: Record<WorkPassType, string> = {
  work_permit: "Work Permit",
  s_pass: "S Pass",
  employment_pass: "Employment Pass",
  local: "Local (SG citizen / PR)",
};

/** Label for an employee's pass type; blank means nobody has recorded it yet. */
export const workPassLabel = (type: WorkPassType | null) =>
  type ? WORK_PASS_LABELS[type] : "Not recorded";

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
  passportExpiry: string | null;
  passportStatus: CertStatus | null;
}

export interface EmployeeInput {
  name: string;
  /** Blank clears the field. */
  department: string;
  /** Blank clears the field. */
  email: string;
  employeeType: EmployeeType;
}

export interface WorkPassInput {
  /** "" = citizen/PR, no pass. */
  workPassType: WorkPassType | "";
  workPassNumber: string;
  workPassExpiry: string;
  /** Blank clears it. */
  passportExpiry: string;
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

export function useEmployee(id: number) {
  return useQuery({
    queryKey: [...employeesKey, "one", id],
    queryFn: () => api<Employee>(`/employees/${id}`),
  });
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
