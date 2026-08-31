"use server";

import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { users } from "@/db/schema";
import { createUserSchema, updateUserSchema } from "@/lib/schemas";
import { assertRole } from "@/lib/auth";

export async function createUser(formData: FormData) {
  const { error } = await assertRole("admin");
  if (error) return { error };

  const parsed = createUserSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    role: formData.get("role"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: "Invalid input" };

  const { password, ...rest } = parsed.data;
  const passwordHash = await bcrypt.hash(password, 12);

  await db.insert(users).values({ ...rest, passwordHash });
  revalidatePath("/users");
  return { error: null };
}

export async function updateUser(id: number, formData: FormData) {
  const { error } = await assertRole("admin");
  if (error) return { error };

  const password = formData.get("password");
  const parsed = updateUserSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    role: formData.get("role"),
    password: password || undefined,
  });
  if (!parsed.success) return { error: "Invalid input" };

  const { password: newPassword, ...rest } = parsed.data;
  const updates = newPassword
    ? { ...rest, passwordHash: await bcrypt.hash(newPassword, 12) }
    : rest;

  await db.update(users).set(updates).where(eq(users.id, id));
  revalidatePath("/users");
  return { error: null };
}

export async function deleteUser(id: number) {
  const { error } = await assertRole("admin");
  if (error) return { error };

  await db.delete(users).where(eq(users.id, id));
  revalidatePath("/users");
  return { error: null };
}
