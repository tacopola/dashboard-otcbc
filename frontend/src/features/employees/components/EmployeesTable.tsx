import { useMemo, useState, useTransition } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DownloadButton } from "@/components/shared/DownloadButton";
import { SelectAllHead, SelectRowCell } from "@/components/shared/SelectionCells";
import { statusLabel } from "@/components/shared/StatusBadge";
import { downloadReport, sheet } from "@/lib/report";
import { useRowSelection } from "@/lib/useRowSelection";
import { errorMessage } from "@/lib/api";
import { employeeCertificatesKey } from "@/features/employee-certificates/api";
import { complianceKey } from "@/features/compliance/api";
import { projectsKey, type Project } from "@/features/projects/api";
import { ProjectSelect } from "@/features/projects/components/ProjectSelect";
import {
  createEmployee,
  updateEmployee,
  deleteEmployee,
  employeesKey,
  WORK_PASS_LABELS,
  type Employee,
  type EmployeeType,
} from "../api";

const typeLabels: Record<EmployeeType, string> = {
  office_staff: "Office staff",
  worker: "Worker",
};

const emptyForm = {
  name: "",
  department: "",
  email: "",
  employeeType: "worker" as EmployeeType,
  projectId: "",
};

export function EmployeesTable({
  employees,
  projects,
}: {
  employees: Employee[];
  projects: Project[];
}) {
  const queryClient = useQueryClient();
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState(emptyForm);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter((emp) => emp.name.toLowerCase().includes(q));
  }, [employees, search]);

  const selection = useRowSelection(filtered.map((e) => e.id));
  const keyOf = (e: Employee) => e.id;

  function download() {
    const rows = selection.rowsToExport(employees, filtered, keyOf);
    return downloadReport("employees", [
      sheet("Employees", rows, [
        { header: "Name", value: (e) => e.name, width: 24 },
        { header: "Type", value: (e) => typeLabels[e.employeeType] },
        { header: "Department", value: (e) => e.department },
        { header: "Email", value: (e) => e.email, width: 26 },
        {
          header: "Site",
          value: (e) => (e.project ? `${e.project.code} — ${e.project.name}` : null),
          width: 28,
        },
        {
          header: "Work pass",
          value: (e) => (e.workPassType ? WORK_PASS_LABELS[e.workPassType] : "None"),
        },
        { header: "Pass no.", value: (e) => e.workPassNumber },
        { header: "Pass expiry", value: (e) => e.workPassExpiry },
        {
          header: "Pass status",
          value: (e) => (e.workPassStatus ? statusLabel(e.workPassStatus) : null),
        },
      ]),
    ]);
  }

  async function refresh() {
    // Deleting an employee also removes their certificate records, and site
    // headcounts/compliance depend on who is deployed where.
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: employeesKey }),
      queryClient.invalidateQueries({ queryKey: employeeCertificatesKey }),
      queryClient.invalidateQueries({ queryKey: projectsKey }),
      queryClient.invalidateQueries({ queryKey: complianceKey }),
    ]);
  }

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        await createEmployee(form);
        setForm(emptyForm);
        await refresh();
      } catch (err) {
        setError(errorMessage(err));
      }
    });
  }

  function startEdit(emp: Employee) {
    setEditingId(emp.id);
    setEditForm({
      name: emp.name,
      department: emp.department ?? "",
      email: emp.email ?? "",
      employeeType: emp.employeeType,
      projectId: emp.projectId ? String(emp.projectId) : "",
    });
  }

  function handleSaveEdit(id: number) {
    setError(null);
    startTransition(async () => {
      try {
        await updateEmployee(id, editForm);
        setEditingId(null);
        await refresh();
      } catch (err) {
        setError(errorMessage(err));
      }
    });
  }

  function handleDelete(id: number) {
    if (!window.confirm("Delete this employee? This also removes their certification records."))
      return;
    setError(null);
    startTransition(async () => {
      try {
        await deleteEmployee(id);
        await refresh();
      } catch (err) {
        setError(errorMessage(err));
      }
    });
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle>Employees</CardTitle>
          <CardDescription>{employees.length} tracked.</CardDescription>
        </div>
        <div className="flex items-center gap-3">
          <Input
            placeholder="Search by name…"
            className="w-[220px]"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <DownloadButton
            selectedCount={selection.selectedCount(employees, keyOf)}
            totalCount={filtered.length}
            onDownload={download}
          />
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <form
          onSubmit={handleAdd}
          className="flex flex-wrap items-end gap-3 border-b border-border pb-4"
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="emp-name">Name</Label>
            <Input
              id="emp-name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="emp-type">Type</Label>
            <Select
              value={form.employeeType}
              onValueChange={(v) => setForm({ ...form, employeeType: v as EmployeeType })}
            >
              <SelectTrigger id="emp-type" className="w-[150px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="office_staff">Office staff</SelectItem>
                <SelectItem value="worker">Worker</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="emp-dept">Department</Label>
            <Input
              id="emp-dept"
              value={form.department}
              onChange={(e) => setForm({ ...form, department: e.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="emp-email">Email</Label>
            <Input
              id="emp-email"
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="emp-site">Site</Label>
            <ProjectSelect
              id="emp-site"
              projects={projects}
              value={form.projectId}
              onChange={(projectId) => setForm({ ...form, projectId })}
            />
          </div>
          <Button type="submit" disabled={isPending}>
            Add employee
          </Button>
        </form>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Table>
          <TableHeader>
            <TableRow>
              <SelectAllHead selection={selection} />
              <TableHead>Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Department</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Site</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                  {employees.length === 0 ? "No employees yet." : "No employees match your search."}
                </TableCell>
              </TableRow>
            )}
            {filtered.map((emp) =>
              editingId === emp.id ? (
                <TableRow key={emp.id}>
                  <TableCell />
                  <TableCell>
                    <Input
                      value={editForm.name}
                      onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    />
                  </TableCell>
                  <TableCell>
                    <Select
                      value={editForm.employeeType}
                      onValueChange={(v) =>
                        setEditForm({ ...editForm, employeeType: v as EmployeeType })
                      }
                    >
                      <SelectTrigger className="w-[140px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="office_staff">Office staff</SelectItem>
                        <SelectItem value="worker">Worker</SelectItem>
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    <Input
                      value={editForm.department}
                      onChange={(e) => setEditForm({ ...editForm, department: e.target.value })}
                    />
                  </TableCell>
                  <TableCell>
                    <Input
                      type="email"
                      value={editForm.email}
                      onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    />
                  </TableCell>
                  <TableCell>
                    <ProjectSelect
                      projects={projects}
                      value={editForm.projectId}
                      onChange={(projectId) => setEditForm({ ...editForm, projectId })}
                      className="w-[160px]"
                    />
                  </TableCell>
                  <TableCell className="space-x-2 text-right">
                    <Button size="sm" disabled={isPending} onClick={() => handleSaveEdit(emp.id)}>
                      Save
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                      Cancel
                    </Button>
                  </TableCell>
                </TableRow>
              ) : (
                <TableRow key={emp.id}>
                  <SelectRowCell selection={selection} rowKey={emp.id} label={emp.name} />
                  <TableCell className="text-foreground">{emp.name}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {typeLabels[emp.employeeType]}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{emp.department ?? "—"}</TableCell>
                  <TableCell className="text-muted-foreground">{emp.email ?? "—"}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {emp.project ? emp.project.code : "—"}
                  </TableCell>
                  <TableCell className="space-x-2 text-right">
                    <Button size="sm" variant="ghost" onClick={() => startEdit(emp)}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      disabled={isPending}
                      onClick={() => handleDelete(emp.id)}
                    >
                      Delete
                    </Button>
                  </TableCell>
                </TableRow>
              )
            )}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
