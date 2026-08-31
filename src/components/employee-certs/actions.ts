"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { certifications, employeeCertifications } from "@/db/schema";
import { insertEmployeeCertificationSchema } from "@/lib/schemas";
import { assertRole } from "@/lib/auth";
import { computeStatus, computeExpiryDate } from "@/lib/services/expiry-check.service";
import { saveUploadedFile } from "@/lib/uploads";

function revalidateBothTabs() {
  revalidatePath("/office-staff-certificates");
  revalidatePath("/worker-certificates");
}

export async function createCertRecord(formData: FormData) {
  const { error } = await assertRole("admin");
  if (error) return { error };

  const customValidityMonths = formData.get("customValidityMonths");
  const parsed = insertEmployeeCertificationSchema.safeParse({
    employeeId: Number(formData.get("employeeId")),
    certificationId: Number(formData.get("certificationId")),
    issueDate: formData.get("issueDate"),
    ...(customValidityMonths ? { customValidityMonths: Number(customValidityMonths) } : {}),
  });
  if (!parsed.success) return { error: "Invalid input" };

  const [certType] = await db
    .select()
    .from(certifications)
    .where(eq(certifications.id, parsed.data.certificationId));
  if (!certType) return { error: "Invalid certificationId" };

  const validityMonths = parsed.data.customValidityMonths ?? certType.validityMonths;
  const expiryDate = computeExpiryDate(parsed.data.issueDate, validityMonths);
  const fileUrl = await saveUploadedFile(formData.get("file"));

  await db.insert(employeeCertifications).values({
    ...parsed.data,
    expiryDate,
    fileUrl,
    status: computeStatus(expiryDate),
  });

  revalidateBothTabs();
  return { error: null };
}

export async function deleteCertRecord(id: number) {
  const { error } = await assertRole("admin");
  if (error) return { error };

  await db.delete(employeeCertifications).where(eq(employeeCertifications.id, id));
  revalidateBothTabs();
  return { error: null };
}
