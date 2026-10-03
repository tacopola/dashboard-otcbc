import { useMemo, useState, useTransition } from "react";
import { EmployeeLink } from "@/components/shared/EmployeeLink";
import { useQueryClient } from "@tanstack/react-query";
import { ComplianceBar } from "@/components/shared/ComplianceBar";
import { StatusBadge, statusLabel } from "@/components/shared/StatusBadge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DownloadButton } from "@/components/shared/DownloadButton";
import { SelectAllHead, SelectRowCell } from "@/components/shared/SelectionCells";
import { downloadReport, sheet } from "@/lib/report";
import { useRowSelection } from "@/lib/useRowSelection";
import { errorMessage } from "@/lib/api";
import { complianceKey } from "@/features/compliance/api";
import {
  employeesKey,
  updateWorkPass,
  WORK_PASS_LABELS,
  workPassLabel,
  type Employee,
  type WorkPassInput,
  type WorkPassType,
} from "../api";
import { RecordWorkPassForm } from "./RecordWorkPassForm";

const NO_PASS = "none";

/** Work Permit / S Pass / EP expiry for every employee; citizens/PRs have none. */
export function WorkPassesTable({ employees }: { employees: Employee[] }) {
  const queryClient = useQueryClient();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [editingId, setEditingId] = useState<number | null>(null);
  const [form, setForm] = useState<WorkPassInput>({
    workPassType: "",
    workPassNumber: "",
    workPassExpiry: "",
    passportExpiry: "",
  });
  const [error, setError] = useState<string | null>(null);

  const withPass = employees.filter((e) => e.workPassType && e.workPassType !== "local");
  const locals = employees.filter((e) => e.workPassType === "local").length;
  const counts = {
    valid: withPass.filter((e) => e.workPassStatus === "valid").length,
    expiringSoon: withPass.filter((e) => e.workPassStatus === "expiring_soon").length,
    expired: withPass.filter((e) => e.workPassStatus === "expired").length,
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees
      .filter(
        (e) =>
          !q ||
          e.name.toLowerCase().includes(q) ||
          (e.workPassNumber ?? "").toLowerCase().includes(q)
      )
      .filter((e) =>
        filter === "all"
          ? true
          : filter === "none"
            ? !e.workPassType
            : filter === "local"
              ? e.workPassType === "local"
              : e.workPassStatus === filter
      )
      .sort((a, b) => (a.workPassExpiry ?? "9999").localeCompare(b.workPassExpiry ?? "9999"));
  }, [employees, search, filter]);

  const selection = useRowSelection(filtered.map((e) => e.id));
  const keyOf = (e: Employee) => e.id;

  function download() {
    const rows = selection.rowsToExport(employees, filtered, keyOf);
    return downloadReport("work passes", [
      sheet("Work passes", rows, [
        { header: "Employee", value: (e) => e.name, width: 24 },
        { header: "Type", value: (e) => (e.employeeType === "worker" ? "Worker" : "Office staff") },
        {
          header: "Pass type",
          value: (e) => workPassLabel(e.workPassType),
          width: 18,
        },
        { header: "Pass no.", value: (e) => e.workPassNumber },
        { header: "Expires", value: (e) => e.workPassExpiry },
        {
          header: "Status",
          value: (e) => (e.workPassStatus ? statusLabel(e.workPassStatus) : null),
        },
        { header: "Passport expiry", value: (e) => e.passportExpiry, width: 16 },
        {
          header: "Passport status",
          value: (e) => (e.passportStatus ? statusLabel(e.passportStatus) : null),
          width: 16,
        },
      ]),
    ]);
  }

  function startEdit(e: Employee) {
    setEditingId(e.id);
    setForm({
      workPassType: e.workPassType ?? "",
      workPassNumber: e.workPassNumber ?? "",
      workPassExpiry: e.workPassExpiry ?? "",
      passportExpiry: e.passportExpiry ?? "",
    });
  }

  function handleSave(id: number) {
    setError(null);
    // Not recorded or local (citizen/PR): there's no number or expiry to keep.
    const input =
      form.workPassType && form.workPassType !== "local"
        ? form
        : { ...form, workPassNumber: "", workPassExpiry: "" };
    startTransition(async () => {
      try {
        await updateWorkPass(id, input);
        setEditingId(null);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: employeesKey }),
          queryClient.invalidateQueries({ queryKey: complianceKey }),
        ]);
      } catch (err) {
        setError(errorMessage(err));
      }
    });
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Work pass validity</CardTitle>
          <CardDescription>
            {withPass.length} of {employees.length} employees hold a work pass · {locals} local
            (citizen / PR).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ComplianceBar
            valid={counts.valid}
            expiringSoon={counts.expiringSoon}
            expired={counts.expired}
          />
        </CardContent>
      </Card>

      <RecordWorkPassForm employees={employees} />

      <Card className="mt-6">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 space-y-0">
          <div>
            <CardTitle>Work passes</CardTitle>
            <CardDescription>Use Edit on a row to change or remove a pass.</CardDescription>
          </div>
          <div className="flex items-center gap-3">
            <Input
              placeholder="Search name or pass no.…"
              className="w-[220px]"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger className="w-[180px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All employees</SelectItem>
                <SelectItem value="valid">Valid</SelectItem>
                <SelectItem value="expiring_soon">Expiring soon</SelectItem>
                <SelectItem value="expired">Expired</SelectItem>
                <SelectItem value="local">Local (citizen / PR)</SelectItem>
                <SelectItem value="none">Not recorded</SelectItem>
              </SelectContent>
            </Select>
            <DownloadButton
              selectedCount={selection.selectedCount(employees, keyOf)}
              totalCount={filtered.length}
              onDownload={download}
            />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {error && <p className="px-5 pb-4 text-sm text-destructive">{error}</p>}
          <Table>
            <TableHeader>
              <TableRow>
                <SelectAllHead selection={selection} />
                <TableHead>Employee</TableHead>
                <TableHead>Pass type</TableHead>
                <TableHead>Pass no.</TableHead>
                <TableHead>Expires</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Passport expiry</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="py-8 text-center text-muted-foreground">
                    No employees match this filter.
                  </TableCell>
                </TableRow>
              )}
              {filtered.map((e) =>
                editingId === e.id ? (
                  <TableRow key={e.id}>
                    <TableCell />
                    <TableCell className="font-medium text-foreground">{e.name}</TableCell>
                    <TableCell>
                      <Select
                        value={form.workPassType || NO_PASS}
                        onValueChange={(v) =>
                          setForm({
                            ...form,
                            workPassType: v === NO_PASS ? "" : (v as WorkPassType),
                          })
                        }
                      >
                        <SelectTrigger className="w-[170px]" aria-label="Pass type">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value={NO_PASS}>Not recorded</SelectItem>
                          {Object.entries(WORK_PASS_LABELS).map(([value, label]) => (
                            <SelectItem key={value} value={value}>
                              {label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <Input
                        aria-label="Pass number"
                        className="w-[130px]"
                        disabled={!form.workPassType || form.workPassType === "local"}
                        value={form.workPassNumber}
                        onChange={(ev) => setForm({ ...form, workPassNumber: ev.target.value })}
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        aria-label="Pass expiry"
                        type="date"
                        disabled={!form.workPassType || form.workPassType === "local"}
                        value={form.workPassExpiry}
                        onChange={(ev) => setForm({ ...form, workPassExpiry: ev.target.value })}
                      />
                    </TableCell>
                    <TableCell />
                    <TableCell>
                      <Input
                        aria-label="Passport expiry"
                        type="date"
                        value={form.passportExpiry}
                        onChange={(ev) => setForm({ ...form, passportExpiry: ev.target.value })}
                      />
                    </TableCell>
                    <TableCell className="space-x-2 text-right">
                      <Button size="sm" disabled={isPending} onClick={() => handleSave(e.id)}>
                        Save
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setEditingId(null)}>
                        Cancel
                      </Button>
                    </TableCell>
                  </TableRow>
                ) : (
                  <TableRow key={e.id}>
                    <SelectRowCell selection={selection} rowKey={e.id} label={e.name} />
                    <TableCell>
                      <EmployeeLink id={e.id} name={e.name} />
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {workPassLabel(e.workPassType)}
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {e.workPassNumber ?? "—"}
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {e.workPassExpiry ?? "—"}
                    </TableCell>
                    <TableCell>
                      {e.workPassStatus ? <StatusBadge status={e.workPassStatus} /> : "—"}
                    </TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums text-muted-foreground">
                      {e.passportExpiry ?? "—"}
                      {e.passportStatus && e.passportStatus !== "valid" && (
                        <span className="ml-2">
                          <StatusBadge status={e.passportStatus} />
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="soft" onClick={() => startEdit(e)}>
                        Edit
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
