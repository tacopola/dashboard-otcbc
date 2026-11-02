import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";

export interface AppSettings {
  // Whether staff must use two-factor sign-in. IT always does
  mfaPolicy: "optional" | "required";
}

export const settingsKey = ["settings"] as const;

export function useSettings() {
  return useQuery({ queryKey: settingsKey, queryFn: () => api<AppSettings>("/settings") });
}

export function updateSettings(input: Partial<AppSettings>) {
  return api<AppSettings>("/settings", { method: "PATCH", body: input });
}
