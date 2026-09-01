import { PageHeader } from "@/components/PageHeader";
import { TableSkeleton } from "@/components/PageSkeletons";

export default function Loading() {
  return (
    <>
      <PageHeader
        title="Company certificates"
        description="Licenses, permits, and certifications held by the company itself."
      />
      <main className="flex-1 px-8 py-6">
        <TableSkeleton rows={6} cols={5} />
      </main>
    </>
  );
}
