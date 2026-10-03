import express from "express";
import cookieParser from "cookie-parser";
import { authenticate } from "./middleware/auth.middleware";
import { errorHandler, notFoundHandler } from "./middleware/error.middleware";
import authRoutes from "./modules/auth/auth.routes";
import userRoutes from "./modules/users/user.routes";
import employeeRoutes from "./modules/employees/employee.routes";
import certificationTypeRoutes from "./modules/certification-types/certification-type.routes";
import employeeCertificateRoutes from "./modules/employee-certificates/employee-certificate.routes";
import companyCertificateRoutes from "./modules/company-certificates/company-certificate.routes";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1); // behind nginx
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));
  app.use(cookieParser());

  // --- API ---
  const api = express.Router();
  api.get("/health", (_req, res) => {
    res.json({ ok: true });
  });
  api.use("/auth", authRoutes);
  // Everything below requires a signed-in user; each module adds its own role checks.
  api.use(authenticate);
  api.use("/users", userRoutes);
  api.use("/employees", employeeRoutes);
  api.use("/certification-types", certificationTypeRoutes);
  api.use("/employee-certificates", employeeCertificateRoutes);
  api.use("/company-certificates", companyCertificateRoutes);

  // The API is the whole app — the frontend is served separately (nginx).
  app.use("/api", api);
  app.use(notFoundHandler);

  app.use(errorHandler);
  return app;
}
