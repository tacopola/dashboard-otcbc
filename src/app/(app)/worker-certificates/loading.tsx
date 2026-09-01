import { PageHeader } from "@/components/PageHeader";
import { EmployeeCertsSkeleton } from "@/components/PageSkeletons";

export default function Loading() {
  return (
    <>
      <PageHeader title="Worker certificates" description="Certification status for workers." />
      <main className="flex-1 px-8 py-6">
        <EmployeeCertsSkeleton />
      </main>
    </>
  );
}
