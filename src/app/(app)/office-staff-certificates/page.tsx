import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { EmployeeCertsClient } from "@/components/employee-certs/EmployeeCertsClient";
import { loadEmployeeCertsData } from "@/components/employee-certs/data";

export default async function OfficeStaffCertificatesPage() {
  const user = await getCurrentUser();
  const { typeEmployees, certTypes, records } = await loadEmployeeCertsData("office_staff");

  return (
    <AppShell
      user={user}
      title="Office staff certificates"
      description="Certification status for office staff."
    >
      <EmployeeCertsClient
        title="Office staff certificates"
        isAdmin={user.role === "admin"}
        employees={typeEmployees}
        records={records}
        certTypes={certTypes}
      />
    </AppShell>
  );
}
