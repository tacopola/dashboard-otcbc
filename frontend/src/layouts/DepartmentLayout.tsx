import { Outlet } from "react-router";
import { PageHeader, type PageTab } from "@/components/shared/PageHeader";

/** A department (HR, Administrative, ...): title + sub-tabs, then the selected tab's page. */
export function DepartmentLayout({
  title,
  description,
  tabs,
}: {
  title: string;
  description: string;
  tabs: PageTab[];
}) {
  return (
    <>
      <PageHeader title={title} description={description} tabs={tabs} />
      <main className="flex-1 px-8 py-6">
        <Outlet />
      </main>
    </>
  );
}
