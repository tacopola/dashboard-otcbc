"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { certifications } from "@/db/schema";
import { insertCertificationSchema, updateCertificationSchema } from "@/lib/schemas";
import { assertRole } from "@/lib/auth";

export async function createCertType(formData: FormData) {
  const { error } = await assertRole("admin", "hr");
  if (error) return { error };

  const parsed = insertCertificationSchema.safeParse({
    name: formData.get("name"),
    issuingBody: formData.get("issuingBody") || undefined,
    validityMonths: Number(formData.get("validityMonths")),
  });
  if (!parsed.success) return { error: "Invalid input" };

  await db.insert(certifications).values(parsed.data);
  revalidatePath("/certification-types");
  return { error: null };
}

export async function updateCertType(id: number, formData: FormData) {
  const { error } = await assertRole("admin", "hr");
  if (error) return { error };

  const parsed = updateCertificationSchema.safeParse({
    name: formData.get("name"),
    issuingBody: formData.get("issuingBody") || undefined,
    validityMonths: Number(formData.get("validityMonths")),
  });
  if (!parsed.success) return { error: "Invalid input" };

  await db.update(certifications).set(parsed.data).where(eq(certifications.id, id));
  revalidatePath("/certification-types");
  return { error: null };
}

export async function deleteCertType(id: number) {
  const { error } = await assertRole("admin", "hr");
  if (error) return { error };

  await db.delete(certifications).where(eq(certifications.id, id));
  revalidatePath("/certification-types");
  return { error: null };
}
