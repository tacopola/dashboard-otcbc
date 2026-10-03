import { useState, useTransition } from "react";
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
import { errorMessage } from "@/lib/api";
import { currentUserKey } from "@/features/auth/api";
import { createUser, updateUser, deleteUser, usersKey, type UserAccount } from "../api";

const emptyForm = { name: "", email: "", role: "hr" as "admin" | "hr", password: "" };

export function UsersTable({ users }: { users: UserAccount[] }) {
  const queryClient = useQueryClient();
  const [isPending, startTransition] = useTransition();
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState(emptyForm);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    // The current user's own name/role may have changed too (sidebar).
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: usersKey }),
      queryClient.invalidateQueries({ queryKey: currentUserKey }),
    ]);
  }

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      try {
        await createUser(form);
        setForm(emptyForm);
        await refresh();
      } catch (err) {
        setError(errorMessage(err));
      }
    });
  }

  function startEdit(u: UserAccount) {
    setEditingId(u.id);
    setEditForm({ name: u.name, email: u.email, role: u.role, password: "" });
  }

  function handleSaveEdit(id: number) {
    setError(null);
    startTransition(async () => {
      try {
        await updateUser(id, editForm);
        setEditingId(null);
        await refresh();
      } catch (err) {
        setError(errorMessage(err));
      }
    });
  }

  function handleDelete(id: number) {
    if (!window.confirm("Delete this login account?")) return;
    setError(null);
    startTransition(async () => {
      try {
        await deleteUser(id);
        await refresh();
      } catch (err) {
        setError(errorMessage(err));
      }
    });
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>User accounts</CardTitle>
        <CardDescription>
          {users.length} login account{users.length === 1 ? "" : "s"}.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form onSubmit={handleAdd} className="flex flex-wrap items-end gap-3 border-b border-border pb-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="user-name">Name</Label>
            <Input
              id="user-name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="user-email">Email</Label>
            <Input
              id="user-email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="user-role">Role</Label>
            <Select value={form.role} onValueChange={(v) => setForm({ ...form, role: v as "admin" | "hr" })}>
              <SelectTrigger id="user-role" className="w-[120px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="admin">Admin</SelectItem>
                <SelectItem value="hr">HR</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="user-password">Password</Label>
            <Input
              id="user-password"
              type="password"
              required
              minLength={8}
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </div>
          <Button type="submit" disabled={isPending}>
            Add user
          </Button>
        </form>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Role</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {users.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="py-8 text-center text-muted-foreground">
                  No user accounts yet.
                </TableCell>
              </TableRow>
            )}
            {users.map((u) =>
              editingId === u.id ? (
                <TableRow key={u.id}>
                  <TableCell>
                    <Input
                      value={editForm.name}
                      onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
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
                    <Select
                      value={editForm.role}
                      onValueChange={(v) => setEditForm({ ...editForm, role: v as "admin" | "hr" })}
                    >
                      <SelectTrigger className="w-[120px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="admin">Admin</SelectItem>
                        <SelectItem value="hr">HR</SelectItem>
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell className="space-y-2 text-right">
                    <Input
                      type="password"
                      placeholder="New password (optional)"
                      minLength={8}
                      value={editForm.password}
                      onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                    />
                    <div className="space-x-2">
                      <Button size="sm" disabled={isPending} onClick={() => handleSaveEdit(u.id)}>
                        Save
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>
                        Cancel
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                <TableRow key={u.id}>
                  <TableCell className="text-foreground">{u.name}</TableCell>
                  <TableCell className="text-muted-foreground">{u.email}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {u.role === "admin" ? "Admin" : "HR"}
                  </TableCell>
                  <TableCell className="space-x-2 text-right">
                    <Button size="sm" variant="ghost" onClick={() => startEdit(u)}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      disabled={isPending}
                      onClick={() => handleDelete(u.id)}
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
