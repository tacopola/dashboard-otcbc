import { Router } from "express";
import { requireDepartment, requirePermission } from "../../middleware/auth.middleware";
import * as employeeController from "./employee.controller";

const router = Router();
router.use(requireDepartment("hr"));

router.get("/", employeeController.list);
router.get("/:id", employeeController.getById);
// The full NRIC/FIN (audited)
router.get(
  "/:id/nric",
  requirePermission("employees.read_sensitive"),
  employeeController.revealNric
);
router.post("/", employeeController.create);
router.post("/import", employeeController.importMany);
router.patch("/:id", employeeController.update);
router.delete("/:id", employeeController.remove);

export default router;
