import { PageHeader } from "@/components/shared/PageHeader";
import { LoadError, TableSkeleton } from "@/components/shared/PageSkeletons";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useCertTypes } from "./api";
import { CertTypesTable } from "./components/CertTypesTable";

export function CertTypesPage() {
  const certTypes = useCertTypes();

  return (
    <>
      <PageHeader
        title="Certification types"
        description="The reusable catalog admins pick from when adding a record."
      />
      <main className="flex-1 px-8 py-6">
        {certTypes.data ? (
          <Card>
            <CardHeader>
              <CardTitle>Certification types</CardTitle>
              <CardDescription>
                {certTypes.data.length} type{certTypes.data.length === 1 ? "" : "s"} in the catalog.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <CertTypesTable certTypes={certTypes.data} />
            </CardContent>
          </Card>
        ) : certTypes.isError ? (
          <LoadError error={certTypes.error} />
        ) : (
          <TableSkeleton rows={5} cols={3} />
        )}
      </main>
    </>
  );
}
