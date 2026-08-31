"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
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
import { createCertType, updateCertType, deleteCertType } from "./actions";

export interface CertType {
  id: number;
  name: string;
  issuingBody: string | null;
  validityMonths: number;
}

export function CertTypesTable({ certTypes }: { certTypes: CertType[] }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [form, setForm] = useState({ name: "", issuingBody: "", validityMonths: "" });
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState({ name: "", issuingBody: "", validityMonths: "" });
  const [error, setError] = useState<string | null>(null);

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const fd = new FormData();
    fd.set("name", form.name);
    fd.set("issuingBody", form.issuingBody);
    fd.set("validityMonths", form.validityMonths);
    startTransition(async () => {
      const res = await createCertType(fd);
      if (res.error) return setError(res.error);
      setForm({ name: "", issuingBody: "", validityMonths: "" });
      router.refresh();
    });
  }

  function startEdit(ct: CertType) {
    setEditingId(ct.id);
    setEditForm({
      name: ct.name,
      issuingBody: ct.issuingBody ?? "",
      validityMonths: String(ct.validityMonths),
    });
  }

  function handleSaveEdit(id: number) {
    setError(null);
    const fd = new FormData();
    fd.set("name", editForm.name);
    fd.set("issuingBody", editForm.issuingBody);
    fd.set("validityMonths", editForm.validityMonths);
    startTransition(async () => {
      const res = await updateCertType(id, fd);
      if (res.error) return setError(res.error);
      setEditingId(null);
      router.refresh();
    });
  }

  function handleDelete(id: number) {
    if (!window.confirm("Delete this certification type?")) return;
    setError(null);
    startTransition(async () => {
      const res = await deleteCertType(id);
      if (res.error) return setError(res.error);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <form onSubmit={handleAdd} className="flex flex-wrap items-end gap-3 border-b border-border pb-4">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ct-name">Name</Label>
          <Input
            id="ct-name"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ct-issuer">Issuing body</Label>
          <Input
            id="ct-issuer"
            value={form.issuingBody}
            onChange={(e) => setForm({ ...form, issuingBody: e.target.value })}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="ct-validity">Validity (months)</Label>
          <Input
            id="ct-validity"
            type="number"
            min={1}
            required
            value={form.validityMonths}
            onChange={(e) => setForm({ ...form, validityMonths: e.target.value })}
          />
        </div>
        <Button type="submit" disabled={isPending}>
          Add type
        </Button>
      </form>
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Issuing body</TableHead>
            <TableHead>Validity</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {certTypes.length === 0 && (
            <TableRow>
              <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                No certification types yet.
              </TableCell>
            </TableRow>
          )}
          {certTypes.map((ct) =>
            editingId === ct.id ? (
              <TableRow key={ct.id}>
                <TableCell>
                  <Input
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  />
                </TableCell>
                <TableCell>
                  <Input
                    value={editForm.issuingBody}
                    onChange={(e) => setEditForm({ ...editForm, issuingBody: e.target.value })}
                  />
                </TableCell>
                <TableCell>
                  <Input
                    type="number"
                    min={1}
                    value={editForm.validityMonths}
                    onChange={(e) => setEditForm({ ...editForm, validityMonths: e.target.value })}
                  />
                </TableCell>
                <TableCell className="space-x-2 text-right">
                  <Button size="sm" disabled={isPending} onClick={() => handleSaveEdit(ct.id)}>
                    Save
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                    Cancel
                  </Button>
                </TableCell>
              </TableRow>
            ) : (
              <TableRow key={ct.id}>
                <TableCell className="font-medium text-foreground">{ct.name}</TableCell>
                <TableCell className="text-muted-foreground">{ct.issuingBody ?? "—"}</TableCell>
                <TableCell className="text-muted-foreground">{ct.validityMonths} months</TableCell>
                <TableCell className="space-x-2 text-right">
                  <Button size="sm" variant="ghost" onClick={() => startEdit(ct)}>
                    Edit
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive"
                    disabled={isPending}
                    onClick={() => handleDelete(ct.id)}
                  >
                    Delete
                  </Button>
                </TableCell>
              </TableRow>
            )
          )}
        </TableBody>
      </Table>
    </div>
  );
}
