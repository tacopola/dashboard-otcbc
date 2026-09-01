import { PageHeader } from "@/components/PageHeader";
import { TableSkeleton } from "@/components/PageSkeletons";

export default function Loading() {
  return (
    <>
      <PageHeader title="Employees" description="People tracked for certification compliance." />
      <main className="flex-1 px-8 py-6">
        <TableSkeleton rows={8} cols={3} />
      </main>
    </>
  );
}
