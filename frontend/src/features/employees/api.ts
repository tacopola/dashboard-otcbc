import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { CertStatus } from "@/components/shared/StatusBadge";

export type EmployeeType = "office_staff" | "worker";

/** "local" = Singapore citizen / PR: no pass, so no number or expiry. */
export type WorkPassType = "work_permit" | "s_pass" | "employment_pass" | "local";

export const WORK_PASS_LABELS: Record<WorkPassType, string> = {
  work_permit: "Work Permit",
  s_pass: "S Pass",
  employment_pass: "E Pass",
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
  /** Projects / sites they're deployed to — can be several at once. */
  projects: { id: number; code: string; name: string }[];
  workPassType: WorkPassType | null;
  /** NRIC (citizen / PR) or FIN. */
  nricFin: string | null;
  finExpiry: string | null;
  /** Shown as "Work permit no." / "Work permit expiry". */
  workPassNumber: string | null;
  workPassExpiry: string | null;
  workPassStatus: CertStatus | null;
  passportNumber: string | null;
  passportNationality: string | null;
  passportIssueDate: string | null;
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
  nricFin: string;
  finExpiry: string;
  workPassNumber: string;
  workPassExpiry: string;
}

/** Locals (citizen/PR) keep only their NRIC; without a pass type only the NRIC/FIN is kept. */
export function cleanWorkPass(input: WorkPassInput): WorkPassInput {
  if (input.workPassType && input.workPassType !== "local") return input;
  return { ...input, finExpiry: "", workPassNumber: "", workPassExpiry: "" };
}

/** Blank clears a field. */
export interface PassportInput {
  passportNumber: string;
  passportNationality: string;
  passportIssueDate: string;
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

export function updatePassport(id: number, input: PassportInput) {
  return api<Employee>(`/employees/${id}`, { method: "PATCH", body: input });
}

export function deleteEmployee(id: number) {
  return api(`/employees/${id}`, { method: "DELETE" });
}
