import { Router } from "express";
import { requireRole } from "../../middleware/auth.middleware";
import { singleFileUpload } from "../../middleware/upload.middleware";
import * as employeeCertificateController from "./employee-certificate.controller";

// Admin and HR can view; only admins add or remove records.
const router = Router();

router.get("/", requireRole("admin", "hr"), employeeCertificateController.list);
router.get("/:id/file", requireRole("admin", "hr"), employeeCertificateController.downloadFile);
router.post("/", requireRole("admin"), singleFileUpload, employeeCertificateController.create);
router.delete("/:id", requireRole("admin"), employeeCertificateController.remove);

export default router;
