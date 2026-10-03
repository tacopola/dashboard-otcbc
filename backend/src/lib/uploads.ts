import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { env } from "../config/env";

/** An uploaded file, independent of Express/multer so services can accept it. */
export interface UploadedFile {
  originalName: string;
  buffer: Buffer;
}

const MIME_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".gif": "image/gif",
  ".webp": "image/webp",
};

/** Stores the file under a random name and returns that name (what `file_url` holds). */
export async function saveUploadedFile(file: UploadedFile | undefined): Promise<string | null> {
  if (!file || file.buffer.length === 0) return null;
  await fs.mkdir(env.UPLOADS_DIR, { recursive: true });
  const filename = `${crypto.randomUUID()}${path.extname(file.originalName)}`;
  await fs.writeFile(path.join(env.UPLOADS_DIR, filename), file.buffer);
  return filename;
}

/** Reads a stored upload; returns null if it's missing from disk. */
export async function readUploadedFile(
  filename: string
): Promise<{ data: Buffer; contentType: string } | null> {
  try {
    const data = await fs.readFile(path.join(env.UPLOADS_DIR, path.basename(filename)));
    const ext = path.extname(filename).toLowerCase();
    return { data, contentType: MIME_TYPES[ext] ?? "application/octet-stream" };
  } catch {
    return null;
  }
}
