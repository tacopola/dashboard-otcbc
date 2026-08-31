"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { employees } from "@/db/schema";
import { insertEmployeeSchema, updateEmployeeSchema } from "@/lib/schemas";
import { assertRole } from "@/lib/auth";

function parseForm(formData: FormData) {
  return {
    name: formData.get("name"),
    department: formData.get("department") || undefined,
    email: formData.get("email") || undefined,
    employeeType: formData.get("employeeType"),
  };
}

export async function createEmployee(formData: FormData) {
  const { error } = await assertRole("admin", "hr");
  if (error) return { error };

  const parsed = insertEmployeeSchema.safeParse(parseForm(formData));
  if (!parsed.success) return { error: "Invalid input" };

  await db.insert(employees).values(parsed.data);
  revalidatePath("/employees");
  return { error: null };
}

export async function updateEmployee(id: number, formData: FormData) {
  const { error } = await assertRole("admin", "hr");
  if (error) return { error };

  const parsed = updateEmployeeSchema.safeParse(parseForm(formData));
  if (!parsed.success) return { error: "Invalid input" };

  await db.update(employees).set(parsed.data).where(eq(employees.id, id));
  revalidatePath("/employees");
  return { error: null };
}

export async function deleteEmployee(id: number) {
  const { error } = await assertRole("admin", "hr");
  if (error) return { error };

  await db.delete(employees).where(eq(employees.id, id));
  revalidatePath("/employees");
  return { error: null };
}
