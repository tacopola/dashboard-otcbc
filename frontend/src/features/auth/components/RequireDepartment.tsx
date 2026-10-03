import { Navigate } from "react-router";
import { canAccess, type Department } from "@/lib/departments";
import { useSessionUser } from "../api";

/**
 * Hides a department from roles that can't use it. This is a UX guard only —
 * the API enforces the same rule on every request.
 */
export function RequireDepartment({
  department,
  children,
}: {
  department: Department;
  children: React.ReactNode;
}) {
  const user = useSessionUser();
  if (!canAccess(user.role, department)) return <Navigate to="/" replace />;
  return children;
}
