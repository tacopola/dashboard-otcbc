import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { ComplianceKind } from "@/features/compliance/api";

// 14_day: old reminders, from before the 60-day step replaced it
export type ReminderTier = "60_day" | "30_day" | "14_day" | "7_day" | "expired";

export interface ReminderLogEntry {
  kind: ComplianceKind;
  recordId: number;
  name: string;
  holderName: string | null;
  tier: ReminderTier;
  expiryDate: string;
  notifiedAt: string;
}

export function useReminderLog() {
  return useQuery({
    queryKey: ["reminders", "log"],
    queryFn: () => api<ReminderLogEntry[]>("/notifications/log"),
  });
}
