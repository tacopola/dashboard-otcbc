import { Router } from "express";
import { requireRole } from "../../middleware/auth.middleware";
import * as userController from "./user.controller";

// Login-account management is admin-only.
const router = Router();
router.use(requireRole("admin"));

router.get("/", userController.list);
router.post("/", userController.create);
router.patch("/:id", userController.update);
router.delete("/:id", userController.remove);

export default router;
