import { Router } from "express";
import { requireRole } from "../../middleware/auth.middleware";
import { singleFileUpload } from "../../middleware/upload.middleware";
import * as companyCertificateController from "./company-certificate.controller";

// Admin and HR can view; only admins add or remove records.
const router = Router();

router.get("/", requireRole("admin", "hr"), companyCertificateController.list);
router.get("/:id/file", requireRole("admin", "hr"), companyCertificateController.downloadFile);
router.post("/", requireRole("admin"), singleFileUpload, companyCertificateController.create);
router.delete("/:id", requireRole("admin"), companyCertificateController.remove);

export default router;
