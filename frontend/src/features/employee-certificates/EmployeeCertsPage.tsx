import { PageHeader } from "@/components/shared/PageHeader";
import { EmployeeCertsSkeleton, LoadError } from "@/components/shared/PageSkeletons";
import { useSessionUser } from "@/features/auth/api";
import { useCertTypes } from "@/features/certification-types/api";
import { useEmployees, type EmployeeType } from "@/features/employees/api";
import { useEmployeeCertificates } from "./api";
import { EmployeeCertsTable } from "./components/EmployeeCertsTable";

/** Shared by the office-staff and worker certificate pages. */
export function EmployeeCertsPage({
  employeeType,
  title,
  description,
}: {
  employeeType: EmployeeType;
  title: string;
  description: string;
}) {
  const user = useSessionUser();
  const employees = useEmployees(employeeType);
  const records = useEmployeeCertificates(employeeType);
  const certTypes = useCertTypes();
  const error = employees.error ?? records.error ?? certTypes.error;

  return (
    <>
      <PageHeader title={title} description={description} />
      <main className="flex-1 px-8 py-6">
        {employees.data && records.data && certTypes.data ? (
          <EmployeeCertsTable
            title={title}
            isAdmin={user.role === "admin"}
            employees={employees.data}
            records={records.data}
            certTypes={certTypes.data}
          />
        ) : error ? (
          <LoadError error={error} />
        ) : (
          <EmployeeCertsSkeleton />
        )}
      </main>
    </>
  );
}
