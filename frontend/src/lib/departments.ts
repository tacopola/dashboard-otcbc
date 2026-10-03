import type { Role } from "@/features/auth/api";

export type Department = "hr" | "administrative" | "procurement";

/**
 * Which staff roles see each department in the sidebar — mirrors
 * backend/src/lib/departments.ts, which is what actually enforces access.
 *
 * TEMPORARY — combined view for the client demo: every staff role gets every
 * department. To go back to per-department access, set `administrative` to
 * ["admin"] (and `procurement` as agreed) here AND in the backend file.
 */
export const DEPARTMENT_ROLES: Record<Department, Role[]> = {
  hr: ["admin", "hr"],
  administrative: ["admin", "hr"],
  procurement: ["admin", "hr"],
};

export function canAccess(role: Role, department: Department): boolean {
  return DEPARTMENT_ROLES[department].includes(role);
}
