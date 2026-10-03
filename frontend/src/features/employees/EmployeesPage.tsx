import { LoadError, TableSkeleton } from "@/components/shared/PageSkeletons";
import { useProjects } from "@/features/projects/api";
import { useEmployees } from "./api";
import { EmployeesTable } from "./components/EmployeesTable";

export function EmployeesPage() {
  const employees = useEmployees();
  const projects = useProjects();
  const error = employees.error ?? projects.error;

  if (employees.data && projects.data) {
    return <EmployeesTable employees={employees.data} projects={projects.data} />;
  }
  return error ? <LoadError error={error} /> : <TableSkeleton rows={8} cols={3} />;
}
