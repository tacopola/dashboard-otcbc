import { useState } from "react";
import { PageHeader } from "@/components/shared/PageHeader";
import { LoadError, TableSkeleton } from "@/components/shared/PageSkeletons";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useSessionUser } from "@/features/auth/api";
import { canAccess } from "@/lib/departments";
import { KIND_DEPARTMENT } from "./labels";
import { useComplianceItems, type ComplianceKind } from "./api";
import { DownloadButton } from "@/components/shared/DownloadButton";
import { useRowSelection } from "@/lib/useRowSelection";
import { ComplianceItemsTable, itemKey } from "./components/ComplianceItemsTable";
import { downloadComplianceItems } from "./report";
import { applyItemFilters, emptyItemFilters, ItemFilters } from "./components/ItemFilters";

const WINDOWS = [30, 60, 90, 180];

export function RenewalsPage() {
  const user = useSessionUser();
  const [within, setWithin] = useState(60);
  const [filters, setFilters] = useState(emptyItemFilters);
  const items = useComplianceItems({ within });
  const kinds = (Object.keys(KIND_DEPARTMENT) as ComplianceKind[]).filter((k) =>
    canAccess(user.role, KIND_DEPARTMENT[k])
  );
  const multipleDepartments = new Set(kinds.map((k) => KIND_DEPARTMENT[k])).size > 1;

  const all = items.data ?? [];
  const visible = applyItemFilters(all, filters);
  const selection = useRowSelection(visible.map(itemKey));

  return (
    <>
      <PageHeader
        title="Renewals"
        description="Everything expired or coming up for renewal — certificates, work passes and inspections."
      />
      <main className="flex-1 px-8 py-6">
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
            <div>
              <CardTitle>Due within {within} days</CardTitle>
              <CardDescription>
                {items.data ? `${visible.length} item${visible.length === 1 ? "" : "s"}, ` : ""}
                expired items always included.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Select value={String(within)} onValueChange={(v) => setWithin(Number(v))}>
                <SelectTrigger className="w-[150px]" aria-label="Window">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {WINDOWS.map((w) => (
                    <SelectItem key={w} value={String(w)}>
                      Next {w} days
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <ItemFilters value={filters} onChange={setFilters} kinds={kinds} />
              <DownloadButton
                selectedCount={selection.selectedCount(all, itemKey)}
                totalCount={visible.length}
                onDownload={() =>
                  downloadComplianceItems(
                    `renewals next ${within} days`,
                    selection.rowsToExport(all, visible, itemKey)
                  )
                }
              />
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {items.isError ? (
              <LoadError error={items.error} />
            ) : !items.data ? (
              <div className="p-5">
                <TableSkeleton rows={6} cols={6} />
              </div>
            ) : (
              <ComplianceItemsTable
                items={visible}
                showDepartment={multipleDepartments}
                selection={selection}
                emptyMessage={`Nothing expires in the next ${within} days.`}
              />
            )}
          </CardContent>
        </Card>
      </main>
    </>
  );
}
