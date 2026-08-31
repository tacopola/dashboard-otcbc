import { db } from "@/db/client";
import { certifications } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { computeStatus } from "@/lib/services/expiry-check.service";
import { CompanyCertsTable } from "./CompanyCertsTable";

export default async function CompanyCertificatesPage() {
  const user = await getCurrentUser();

  const [rows, certTypes] = await Promise.all([
    db.query.companyCertificates.findMany({ with: { certification: true } }),
    db.select().from(certifications),
  ]);
  const records = rows.map((r) => ({ ...r, status: computeStatus(r.expiryDate) }));

  return (
    <AppShell
      user={user}
      title="Company certificates"
      description="Licenses, permits, and certifications held by the company itself."
    >
      <CompanyCertsTable isAdmin={user.role === "admin"} records={records} certTypes={certTypes} />
    </AppShell>
  );
}
