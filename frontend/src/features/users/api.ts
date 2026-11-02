import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { SYSTEM_ROLES } from "@/lib/permissions";
import type { Role } from "@/features/auth/api";

export interface UserAccount {
  id: number;
  name: string;
  email: string;
  role: Role;
  // Teams only decide who gets reminder emails
  teamIds: number[];
  // invited = hasn't chosen a password yet; suspended = deactivated
  status: "invited" | "active" | "suspended";
  lastLoginAt: string | null;
  // Two-factor sign-in is set up
  totpEnabled: boolean;
  createdAt: string;
}

interface NewUserInput {
  name: string;
  email: string;
  role: Role;
  teamIds: number[];
}

export const STATUS_LABELS: Record<UserAccount["status"], string> = {
  invited: "Invited",
  active: "Active",
  suspended: "Deactivated",
};

export const ROLE_LABELS = Object.fromEntries(
  Object.entries(SYSTEM_ROLES).map(([key, r]) => [key, r.name])
) as Record<Role, string>;

export const ROLE_HINTS: Record<Role, string> = {
  tenant_admin: "Everything, plus users, teams, settings and the audit log (IT)",
  user: "Works with employees, records, equipment and procurement",
  viewer: "Dashboard totals only, with export",
};

export const usersKey = ["users"] as const;

export function useUsers() {
  return useQuery({ queryKey: usersKey, queryFn: () => api<UserAccount[]>("/users") });
}

// Emails an invite link; inviteSent is false if the email failed (resend it)
export function createUser(input: NewUserInput) {
  return api<UserAccount & { inviteSent: boolean }>("/users", { method: "POST", body: input });
}

export function resendInvite(id: number) {
  return api<{ inviteSent: boolean }>(`/users/${id}/resend-invite`, { method: "POST" });
}

export function updateUser(id: number, input: Partial<NewUserInput>) {
  return api<UserAccount>(`/users/${id}`, { method: "PATCH", body: input });
}

export function setUserActive(id: number, active: boolean) {
  return api<UserAccount>(`/users/${id}/${active ? "activate" : "deactivate"}`, { method: "POST" });
}

// IT never sees or chooses passwords: the user gets a link to choose one
export function sendPasswordReset(id: number) {
  return api<{ sent: boolean }>(`/users/${id}/send-password-reset`, { method: "POST" });
}

// Lost phone: they set up 2FA again at their next login. Signs them out
export function resetUserTwoFactor(id: number) {
  return api(`/users/${id}/reset-2fa`, { method: "POST" });
}

export function deleteUser(id: number) {
  return api(`/users/${id}`, { method: "DELETE" });
}
