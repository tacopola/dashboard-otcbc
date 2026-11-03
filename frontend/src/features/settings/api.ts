import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface AppSettings {
  // Two-factor sign-in for users and viewers. Tenant admins (IT) always need it
  mfaPolicy: "optional" | "required";
  // Who gets reminders (null = every active tenant admin and user)
  employeeTeamId: number | null;
  companyTeamId: number | null;
}

export const settingsKey = ["settings"] as const;

export function useSettings() {
  return useQuery({ queryKey: settingsKey, queryFn: () => api<AppSettings>("/settings") });
}

export function updateSettings(input: Partial<AppSettings>) {
  return api<AppSettings>("/settings", { method: "PATCH", body: input });
}
