import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import fs from "node:fs/promises";
import { db } from "@/db/client";
import { employeeCertifications } from "@/db/schema";
import { assertRole } from "@/lib/auth";
import { resolveUploadPath } from "@/lib/uploads";
import { mimeTypeFor } from "@/lib/mime";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { error } = await assertRole("admin", "hr");
  if (error) return NextResponse.json({ error }, { status: error === "Not authenticated" ? 401 : 403 });

  const id = Number((await params).id);
  const [record] = await db
    .select()
    .from(employeeCertifications)
    .where(eq(employeeCertifications.id, id));
  if (!record || !record.fileUrl) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const filePath = resolveUploadPath(record.fileUrl);
  try {
    const data = await fs.readFile(filePath);
    return new NextResponse(new Uint8Array(data), {
      headers: { "Content-Type": mimeTypeFor(record.fileUrl) },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}
