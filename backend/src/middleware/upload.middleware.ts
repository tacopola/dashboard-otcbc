import multer from "multer";

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/**
 * Parses a multipart form with an optional single `file` field. Files are
 * held in memory and only written to disk by the service, after validation
 * passes — so a rejected request never leaves an orphaned upload behind.
 */
export const singleFileUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
}).single("file");
