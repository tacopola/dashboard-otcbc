import type { Role } from "./session";

export type Department = "hr" | "administrative" | "procurement";

/**
 * Which staff roles may use (view and edit) each department — the single
 * place department access is decided.
 *
 * TEMPORARY — combined view for the client demo: every staff role gets every
 * department. To go back to per-department access, set `administrative` to
 * ["admin"] (and `procurement` as agreed) here AND in
 * frontend/src/lib/departments.ts. Nothing else needs to change.
 */
export const DEPARTMENT_ROLES: Record<Department, Role[]> = {
  hr: ["admin", "hr"],
  administrative: ["admin", "hr"],
  procurement: ["admin", "hr"],
};

export function canAccess(role: Role, department: Department): boolean {
  return DEPARTMENT_ROLES[department].includes(role);
}

/** Records with an expiry date, by the department that owns them. */
export type ComplianceKind =
  | "employee_certificate"
  | "company_certificate"
  | "equipment_inspection"
  | "work_pass"
  | "passport";

export const KIND_DEPARTMENT: Record<ComplianceKind, Department> = {
  employee_certificate: "hr",
  work_pass: "hr",
  passport: "hr",
  company_certificate: "administrative",
  equipment_inspection: "administrative",
};
