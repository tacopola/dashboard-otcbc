import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { EmployeeCertsClient } from "@/components/employee-certs/EmployeeCertsClient";
import { loadEmployeeCertsData } from "@/components/employee-certs/data";

export default async function WorkerCertificatesPage() {
  const user = await getCurrentUser();
  const { typeEmployees, certTypes, records } = await loadEmployeeCertsData("worker");

  return (
    <AppShell user={user} title="Worker certificates" description="Certification status for workers.">
      <EmployeeCertsClient
        title="Worker certificates"
        isAdmin={user.role === "admin"}
        employees={typeEmployees}
        records={records}
        certTypes={certTypes}
      />
    </AppShell>
  );
}
