import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Role } from "@/features/auth/api";

export interface UserAccount {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface UserInput {
  name: string;
  email: string;
  role: Role;
  /** Required on create; blank on update keeps the current password. */
  password: string;
}

export const usersKey = ["users"] as const;

export function useUsers() {
  return useQuery({ queryKey: usersKey, queryFn: () => api<UserAccount[]>("/users") });
}

export function createUser(input: UserInput) {
  return api<UserAccount>("/users", { method: "POST", body: input });
}

export function updateUser(id: number, input: UserInput) {
  return api<UserAccount>(`/users/${id}`, { method: "PATCH", body: input });
}

export function deleteUser(id: number) {
  return api(`/users/${id}`, { method: "DELETE" });
}
