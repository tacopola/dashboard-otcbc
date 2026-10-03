import { EmployeeCertsSkeleton, LoadError } from "@/components/shared/PageSkeletons";
import { useEmployees } from "./api";
import { WorkPassesTable } from "./components/WorkPassesTable";

export function WorkPassesPage() {
  const employees = useEmployees();
  if (employees.data) return <WorkPassesTable employees={employees.data} />;
  return employees.isError ? <LoadError error={employees.error} /> : <EmployeeCertsSkeleton />;
}
