import { PageHeader } from "@/components/shared/PageHeader";
import { LoadError, TableSkeleton } from "@/components/shared/PageSkeletons";
import { useSessionUser } from "@/features/auth/api";
import { useCertTypes } from "@/features/certification-types/api";
import { useCompanyCertificates } from "./api";
import { CompanyCertsTable } from "./components/CompanyCertsTable";

export function CompanyCertsPage() {
  const user = useSessionUser();
  const records = useCompanyCertificates();
  const certTypes = useCertTypes();
  const error = records.error ?? certTypes.error;

  return (
    <>
      <PageHeader
        title="Company certificates"
        description="Licenses, permits, and certifications held by the company itself."
      />
      <main className="flex-1 px-8 py-6">
        {records.data && certTypes.data ? (
          <CompanyCertsTable
            isAdmin={user.role === "admin"}
            records={records.data}
            certTypes={certTypes.data}
          />
        ) : error ? (
          <LoadError error={error} />
        ) : (
          <TableSkeleton rows={6} cols={5} />
        )}
      </main>
    </>
  );
}
