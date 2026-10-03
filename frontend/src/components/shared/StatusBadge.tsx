import { Badge } from "@/components/ui/badge";

export type CertStatus = "valid" | "expiring_soon" | "expired";

const variantByStatus = {
  valid: "success",
  expiring_soon: "warning",
  expired: "destructive",
} as const;

const labels: Record<string, string> = {
  valid: "Valid",
  expiring_soon: "Expiring soon",
  expired: "Expired",
};

export function statusLabel(status: string): string {
  return labels[status] ?? status;
}

export function StatusBadge({ status }: { status: string }) {
  const variant = variantByStatus[status as keyof typeof variantByStatus] ?? "secondary";
  return <Badge variant={variant}>{labels[status] ?? status}</Badge>;
}

const railByStatus: Record<string, string> = {
  valid: "border-l-success",
  expiring_soon: "border-l-warning",
  expired: "border-l-destructive",
};

/**
 * Border classes for a colored status "rail" — apply to a row's first
 * <TableCell>, not the <TableRow> itself. A ::before on <tr> is unreliable:
 * some browsers satisfy table box-generation rules by inserting an
 * anonymous extra cell for it, which silently shifts every real column
 * one slot to the right.
 */
export function statusRail(status: string) {
  return `border-l-4 ${railByStatus[status] ?? "border-l-muted"}`;
}
