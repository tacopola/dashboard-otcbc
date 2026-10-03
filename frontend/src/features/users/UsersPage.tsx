import { PageHeader } from "@/components/shared/PageHeader";
import { LoadError, TableSkeleton } from "@/components/shared/PageSkeletons";
import { useUsers } from "./api";
import { UsersTable } from "./components/UsersTable";

export function UsersPage() {
  const users = useUsers();

  return (
    <>
      <PageHeader title="User accounts" description="Admin and HR login accounts for this app." />
      <main className="flex-1 px-8 py-6">
        {users.data ? (
          <UsersTable users={users.data} />
        ) : users.isError ? (
          <LoadError error={users.error} />
        ) : (
          <TableSkeleton rows={5} cols={4} />
        )}
      </main>
    </>
  );
}
