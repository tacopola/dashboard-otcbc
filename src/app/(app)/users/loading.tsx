import { PageHeader } from "@/components/PageHeader";
import { TableSkeleton } from "@/components/PageSkeletons";

export default function Loading() {
  return (
    <>
      <PageHeader title="User accounts" description="Admin and HR login accounts for this app." />
      <main className="flex-1 px-8 py-6">
        <TableSkeleton rows={5} cols={4} />
      </main>
    </>
  );
}
