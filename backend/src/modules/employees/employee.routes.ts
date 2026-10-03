import { Router } from "express";
import { requireDepartment } from "../../middleware/auth.middleware";
import * as employeeController from "./employee.controller";

const router = Router();
router.use(requireDepartment("hr"));

router.get("/", employeeController.list);
router.post("/", employeeController.create);
router.patch("/:id", employeeController.update);
router.delete("/:id", employeeController.remove);

export default router;
