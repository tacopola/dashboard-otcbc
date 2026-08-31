import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const uploadsDir = process.env.UPLOADS_DIR || "./uploads";

export async function saveUploadedFile(file: FormDataEntryValue | null): Promise<string | null> {
  if (!file || typeof file === "string" || file.size === 0) return null;
  await fs.mkdir(uploadsDir, { recursive: true });
  const ext = path.extname(file.name);
  const filename = `${crypto.randomUUID()}${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());
  await fs.writeFile(path.join(/* turbopackIgnore: true */ uploadsDir, filename), buffer);
  return filename;
}

export function resolveUploadPath(filename: string) {
  return path.join(/* turbopackIgnore: true */ uploadsDir, filename);
}
