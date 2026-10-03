import { Router } from "express";
import { requireRole } from "../../middleware/auth.middleware";
import * as certificationTypeController from "./certification-type.controller";

const router = Router();
router.use(requireRole("admin", "hr"));

router.get("/", certificationTypeController.list);
router.post("/", certificationTypeController.create);
router.patch("/:id", certificationTypeController.update);
router.delete("/:id", certificationTypeController.remove);

export default router;
