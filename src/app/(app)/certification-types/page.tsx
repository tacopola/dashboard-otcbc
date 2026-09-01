import { db } from "@/db/client";
import { certifications } from "@/db/schema";
import { PageHeader } from "@/components/PageHeader";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { CertTypesTable } from "./CertTypesTable";

export default async function CertificationTypesPage() {
  const certTypes = await db.select().from(certifications);

  return (
    <>
      <PageHeader
        title="Certification types"
        description="The reusable catalog admins pick from when adding a record."
      />
      <main className="flex-1 px-8 py-6">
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
      </main>
    </>
  );
}
