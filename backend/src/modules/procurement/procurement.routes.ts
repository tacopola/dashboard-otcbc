import { Router } from "express";
import { requirePermission } from "../../middleware/auth.middleware";
import * as procurementController from "./procurement.controller";

const router = Router();

router.get("/", requirePermission("procurement.read"), procurementController.list);
// Totals for the Overview (viewers too)
router.get("/summary", requirePermission("dashboard.read"), procurementController.summary);
router.post("/", requirePermission("procurement.write"), procurementController.create);
router.patch("/:id", requirePermission("procurement.write"), procurementController.update);
router.delete("/:id", requirePermission("procurement.write"), procurementController.remove);

export default router;
