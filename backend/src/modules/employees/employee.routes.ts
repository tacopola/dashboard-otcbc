import { Router } from "express";
import { requireRole } from "../../middleware/auth.middleware";
import * as employeeController from "./employee.controller";

const router = Router();
router.use(requireRole("admin", "hr"));

router.get("/", employeeController.list);
router.post("/", employeeController.create);
router.patch("/:id", employeeController.update);
router.delete("/:id", employeeController.remove);

export default router;
