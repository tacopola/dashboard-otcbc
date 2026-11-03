import express, { Router } from "express";
// Plain-English validation messages for every schema
import "./lib/validation-messages";
import cookieParser from "cookie-parser";
import { authenticate, publicRoute } from "./middleware/auth.middleware";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware";
import { sameOriginOnly } from "./middleware/origin.middleware";
import { requestTransaction } from "./middleware/transaction.middleware";
import authRoutes from "./modules/auth/auth.routes";
import userRoutes from "./modules/users/user.routes";
import employeeRoutes from "./modules/employees/employee.routes";
import certificationTypeRoutes from "./modules/certification-types/certification-type.routes";
import employeeCertificateRoutes from "./modules/employee-certificates/employee-certificate.routes";
import companyCertificateRoutes from "./modules/company-certificates/company-certificate.routes";
import projectRoutes from "./modules/projects/project.routes";
import equipmentRoutes from "./modules/equipment/equipment.routes";
import procurementRoutes from "./modules/procurement/procurement.routes";
import complianceRoutes from "./modules/compliance/compliance.routes";
import notificationRoutes from "./modules/notifications/notification.routes";
import auditRoutes from "./modules/audit/audit.routes";
import settingsRoutes from "./modules/settings/settings.routes";
import teamRoutes from "./modules/teams/team.routes";

const healthRoutes = Router();
healthRoutes.get("/", publicRoute("uptime check"), (_req, res) => {
  res.json({ ok: true });
});

// Before sign-in. Every route here is marked publicRoute(...)
export const PUBLIC_MODULES: [string, Router][] = [
  ["/health", healthRoutes],
  ["/auth", authRoutes],
];

// Signed in. Every route here declares requirePermission(...).
// tests/routes.test.ts fails on any route in either list without one
export const MODULES: [string, Router][] = [
  ["/users", userRoutes],
  ["/teams", teamRoutes],
  ["/employees", employeeRoutes],
  ["/certification-types", certificationTypeRoutes],
  ["/employee-certificates", employeeCertificateRoutes],
  ["/company-certificates", companyCertificateRoutes],
  ["/projects", projectRoutes],
  ["/equipment", equipmentRoutes],
  ["/procurement", procurementRoutes],
  ["/compliance", complianceRoutes],
  ["/notifications", notificationRoutes],
  ["/audit-logs", auditRoutes],
  ["/settings", settingsRoutes],
];

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1); // behind nginx
  app.use(express.json({ limit: "2mb" })); // spreadsheet imports
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser());
  app.use((_req, res, next) => {
    res.set("X-Content-Type-Options", "nosniff");
    next();
  });

  // API routes
  const api = express.Router();
  // CSRF check, then one transaction per request (a change and its audit entry together)
  api.use(sameOriginOnly, requestTransaction);
  for (const [path, router] of PUBLIC_MODULES) api.use(path, router);
  // Everything below needs a logged-in user
  api.use(authenticate);
  for (const [path, router] of MODULES) api.use(path, router);

  // The frontend is served by nginx, not here
  app.use("/api", api);
  app.use(notFoundHandler);

  app.use(errorHandler);
  return app;
}
