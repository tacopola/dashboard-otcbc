import { Router } from "express";
import { requireDepartment, requireRole } from "../../middleware/auth.middleware";
import { STAFF_ROLES } from "../../lib/session";
import * as certificationTypeController from "./certification-type.controller";

// The catalog is maintained by Administrative; every staff role reads it to add records.
const router = Router();

router.get("/", requireRole(...STAFF_ROLES), certificationTypeController.list);
router.post("/", requireDepartment("administrative"), certificationTypeController.create);
router.patch("/:id", requireDepartment("administrative"), certificationTypeController.update);
router.delete("/:id", requireDepartment("administrative"), certificationTypeController.remove);

export default router;
