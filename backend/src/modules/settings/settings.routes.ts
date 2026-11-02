import { Router } from "express";
import { requirePermission } from "../../middleware/auth.middleware";
import * as settingsController from "./settings.controller";

const router = Router();

router.get("/", requirePermission("settings.manage"), settingsController.get);
router.patch("/", requirePermission("settings.manage"), settingsController.update);

export default router;
