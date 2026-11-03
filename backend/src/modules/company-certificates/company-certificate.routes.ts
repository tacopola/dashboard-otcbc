import { Router } from "express";
import { requirePermission } from "../../middleware/auth.middleware";
import { singleFileUpload } from "../../middleware/upload.middleware";
import * as companyCertificateController from "./company-certificate.controller";

const router = Router();

router.get("/", requirePermission("records.read"), companyCertificateController.list);
router.get(
  "/:id/file",
  requirePermission("documents.read"),
  companyCertificateController.downloadFile
);
router.post(
  "/",
  requirePermission("records.write"),
  singleFileUpload,
  companyCertificateController.create
);
// A new record for the same type; the old one becomes history
router.post(
  "/:id/renew",
  requirePermission("records.write"),
  singleFileUpload,
  companyCertificateController.renew
);
router.delete("/:id", requirePermission("records.write"), companyCertificateController.remove);

export default router;
