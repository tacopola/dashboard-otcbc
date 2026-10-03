import { Router } from "express";
import { requireRole } from "../../middleware/auth.middleware";
import { STAFF_ROLES } from "../../lib/session";
import * as complianceController from "./compliance.controller";

// Read-only views across departments; the service scopes results by role.
const router = Router();
router.use(requireRole(...STAFF_ROLES));

router.get("/summary", complianceController.summary);
router.get("/items", complianceController.listItems);

export default router;
