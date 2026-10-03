import { PageHeader } from "@/components/shared/PageHeader";
import { LoadError, TableSkeleton } from "@/components/shared/PageSkeletons";
import { useEmployees } from "./api";
import { EmployeesTable } from "./components/EmployeesTable";

export function EmployeesPage() {
  const employees = useEmployees();

  return (
    <>
      <PageHeader title="Employees" description="People tracked for certification compliance." />
      <main className="flex-1 px-8 py-6">
        {employees.data ? (
          <EmployeesTable employees={employees.data} />
        ) : employees.isError ? (
          <LoadError error={employees.error} />
        ) : (
          <TableSkeleton rows={8} cols={3} />
        )}
      </main>
    </>
  );
}
