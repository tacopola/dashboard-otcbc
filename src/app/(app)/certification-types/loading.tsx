import { PageHeader } from "@/components/PageHeader";
import { TableSkeleton } from "@/components/PageSkeletons";

export default function Loading() {
  return (
    <>
      <PageHeader
        title="Certification types"
        description="The reusable catalog admins pick from when adding a record."
      />
      <main className="flex-1 px-8 py-6">
        <TableSkeleton rows={5} cols={3} />
      </main>
    </>
  );
}
