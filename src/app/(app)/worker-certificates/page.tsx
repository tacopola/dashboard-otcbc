import { getCurrentUser } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { EmployeeCertsClient } from "@/components/employee-certs/EmployeeCertsClient";
import { loadEmployeeCertsData } from "@/components/employee-certs/data";

export default async function WorkerCertificatesPage() {
  const user = await getCurrentUser();
  const { typeEmployees, certTypes, records } = await loadEmployeeCertsData("worker");

  return (
    <>
      <PageHeader title="Worker certificates" description="Certification status for workers." />
      <main className="flex-1 px-8 py-6">
        <EmployeeCertsClient
          title="Worker certificates"
          isAdmin={user.role === "admin"}
          employees={typeEmployees}
          records={records}
          certTypes={certTypes}
        />
      </main>
    </>
  );
}
