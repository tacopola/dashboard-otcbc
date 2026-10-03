import { Navigate, Route, Routes } from "react-router";
import { AppLayout } from "@/layouts/AppLayout";
import { RequireRole } from "@/features/auth/components/RequireRole";
import { LoginPage } from "@/features/auth/LoginPage";
import { EmployeeCertsPage } from "@/features/employee-certificates/EmployeeCertsPage";
import { CompanyCertsPage } from "@/features/company-certificates/CompanyCertsPage";
import { CertTypesPage } from "@/features/certification-types/CertTypesPage";
import { EmployeesPage } from "@/features/employees/EmployeesPage";
import { UsersPage } from "@/features/users/UsersPage";

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<AppLayout />}>
        <Route index element={<Navigate to="/office-staff-certificates" replace />} />
        <Route
          path="/office-staff-certificates"
          element={
            <EmployeeCertsPage
              key="office_staff"
              employeeType="office_staff"
              title="Office staff certificates"
              description="Certification status for office staff."
            />
          }
        />
        <Route
          path="/worker-certificates"
          element={
            <EmployeeCertsPage
              key="worker"
              employeeType="worker"
              title="Worker certificates"
              description="Certification status for workers."
            />
          }
        />
        <Route path="/company-certificates" element={<CompanyCertsPage />} />
        <Route path="/certification-types" element={<CertTypesPage />} />
        <Route path="/employees" element={<EmployeesPage />} />
        <Route
          path="/users"
          element={
            <RequireRole roles={["admin"]}>
              <UsersPage />
            </RequireRole>
          }
        />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
