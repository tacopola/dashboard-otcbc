import { Router } from "express";
import { requirePermission } from "../../middleware/auth.middleware";
import { singleFileUpload } from "../../middleware/upload.middleware";
import * as employeeCertificateController from "./employee-certificate.controller";

const router = Router();

router.get("/", requirePermission("records.read"), employeeCertificateController.list);
router.get(
  "/:id/file",
  requirePermission("documents.read"),
  employeeCertificateController.downloadFile
);
router.post(
  "/",
  requirePermission("records.write"),
  singleFileUpload,
  employeeCertificateController.create
);
router.post(
  "/import",
  requirePermission("records.write"),
  employeeCertificateController.importMany
);
// A new record for the same employee and type; the old one becomes history
router.post(
  "/:id/renew",
  requirePermission("records.write"),
  singleFileUpload,
  employeeCertificateController.renew
);
router.delete("/:id", requirePermission("records.write"), employeeCertificateController.remove);

export default router;
