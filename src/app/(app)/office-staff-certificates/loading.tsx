import { PageHeader } from "@/components/PageHeader";
import { EmployeeCertsSkeleton } from "@/components/PageSkeletons";

export default function Loading() {
  return (
    <>
      <PageHeader title="Office staff certificates" description="Certification status for office staff." />
      <main className="flex-1 px-8 py-6">
        <EmployeeCertsSkeleton />
      </main>
    </>
  );
}
