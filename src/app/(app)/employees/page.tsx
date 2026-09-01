import { db } from "@/db/client";
import { employees } from "@/db/schema";
import { PageHeader } from "@/components/PageHeader";
import { EmployeesTable } from "./EmployeesTable";

export default async function EmployeesPage() {
  const rows = await db.select().from(employees);

  return (
    <>
      <PageHeader title="Employees" description="People tracked for certification compliance." />
      <main className="flex-1 px-8 py-6">
        <EmployeesTable employees={rows} />
      </main>
    </>
  );
}
