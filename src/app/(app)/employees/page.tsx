import { db } from "@/db/client";
import { employees } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { EmployeesTable } from "./EmployeesTable";

export default async function EmployeesPage() {
  const user = await getCurrentUser();
  const rows = await db.select().from(employees);

  return (
    <AppShell
      user={user}
      title="Employees"
      description="People tracked for certification compliance."
    >
      <EmployeesTable employees={rows} />
    </AppShell>
  );
}
