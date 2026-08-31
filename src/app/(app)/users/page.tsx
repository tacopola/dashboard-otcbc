import { db } from "@/db/client";
import { users } from "@/db/schema";
import { requireRole, getCurrentUser } from "@/lib/auth";
import { AppShell } from "@/components/AppShell";
import { UsersTable } from "./UsersTable";

export default async function UsersPage() {
  await requireRole("admin");
  const currentUser = await getCurrentUser();
  const rows = await db
    .select({ id: users.id, name: users.name, email: users.email, role: users.role })
    .from(users);

  return (
    <AppShell
      user={currentUser}
      title="User accounts"
      description="Admin and HR login accounts for this app."
    >
      <UsersTable users={rows} />
    </AppShell>
  );
}
