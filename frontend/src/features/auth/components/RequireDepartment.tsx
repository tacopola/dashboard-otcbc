import { Navigate } from "react-router";
import { useSessionUser, type Role } from "../api";

/**
 * Hides a page from roles that can't use it. This is a UX guard only — the
 * API enforces the same rule on every request.
 */
export function RequireRole({ roles, children }: { roles: Role[]; children: React.ReactNode }) {
  const user = useSessionUser();
  if (!roles.includes(user.role)) return <Navigate to="/" replace />;
  return children;
}
