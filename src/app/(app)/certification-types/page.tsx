import { db } from "@/db/client";
import { certifications } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { CertTypesTable } from "./CertTypesTable";

export default async function CertificationTypesPage() {
  const user = await getCurrentUser();
  const certTypes = await db.select().from(certifications);

  return (
    <AppShell
      user={user}
      title="Certification types"
      description="The reusable catalog admins pick from when adding a record."
    >
      <Card>
        <CardHeader>
          <CardTitle>Certification types</CardTitle>
          <CardDescription>
            {certTypes.length} type{certTypes.length === 1 ? "" : "s"} in the catalog.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CertTypesTable certTypes={certTypes} />
        </CardContent>
      </Card>
    </AppShell>
  );
}
