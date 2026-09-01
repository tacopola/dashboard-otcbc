import { getCurrentUser } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { EmployeeCertsClient } from "@/components/employee-certs/EmployeeCertsClient";
import { loadEmployeeCertsData } from "@/components/employee-certs/data";

export default async function OfficeStaffCertificatesPage() {
  const user = await getCurrentUser();
  const { typeEmployees, certTypes, records } = await loadEmployeeCertsData("office_staff");

  return (
    <>
      <PageHeader title="Office staff certificates" description="Certification status for office staff." />
      <main className="flex-1 px-8 py-6">
        <EmployeeCertsClient
          title="Office staff certificates"
          isAdmin={user.role === "admin"}
          employees={typeEmployees}
          records={records}
          certTypes={certTypes}
        />
      </main>
    </>
  );
}
