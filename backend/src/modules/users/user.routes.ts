import { Router } from "express";
import { requireRole } from "../../middleware/auth.middleware";
import * as userController from "./user.controller";

// Account provisioning is done by IT, from the IT portal.
const router = Router();
router.use(requireRole("it"));

router.get("/", userController.list);
router.post("/", userController.create);
router.patch("/:id", userController.update);
router.post("/:id/activate", userController.activate);
router.post("/:id/deactivate", userController.deactivate);
router.post("/:id/reset-password", userController.resetPassword);
router.post("/:id/reset-2fa", userController.resetTwoFactor);
router.delete("/:id", userController.remove);

export default router;
