import { db } from "@/db/client";
import { users } from "@/db/schema";
import { requireRole } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { UsersTable } from "./UsersTable";

export default async function UsersPage() {
  await requireRole("admin");
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role })
    .from(users);

  return (
    <>
      <PageHeader title="User accounts" description="Admin and HR login accounts for this app." />
      <main className="flex-1 px-8 py-6">
        <UsersTable users={rows} />
      </main>
    </>
  );
}
