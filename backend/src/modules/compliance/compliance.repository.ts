import { count, eq, isNotNull } from "drizzle-orm";
import { db } from "../../db";
import {
  certifications,
  companyCertificates,
  employeeCertifications,
  employees,
  equipment,
  projects,
} from "../../db/schema";

// Read-only queries across modules for the compliance views. Small company,
// small tables: everything is loaded and filtered in the service.

export function employeeCertificates() {
  return db
    .select({
      id: employeeCertifications.id,
      expiryDate: employeeCertifications.expiryDate,
      title: certifications.name,
      holder: employees.name,
      employeeType: employees.employeeType,
      projectName: projects.name,
    })
    .from(employeeCertifications)
    .innerJoin(employees, eq(employeeCertifications.employeeId, employees.id))
    .innerJoin(certifications, eq(employeeCertifications.certificationId, certifications.id))
    .leftJoin(projects, eq(employees.projectId, projects.id));
}

export function companyCertificatesWithType() {
  return db
    .select({
      id: companyCertificates.id,
      expiryDate: companyCertificates.expiryDate,
      title: certifications.name,
    })
    .from(companyCertificates)
    .innerJoin(certifications, eq(companyCertificates.certificationId, certifications.id));
}

export function equipmentInspections() {
  return db
    .select({
      id: equipment.id,
      expiryDate: equipment.nextInspectionDate,
      name: equipment.name,
      identifier: equipment.identifier,
      projectName: projects.name,
    })
    .from(equipment)
    .leftJoin(projects, eq(equipment.projectId, projects.id));
}

export function workPasses() {
  return db
    .select({
      id: employees.id,
      expiryDate: employees.workPassExpiry,
      workPassType: employees.workPassType,
      holder: employees.name,
      employeeType: employees.employeeType,
      projectName: projects.name,
    })
    .from(employees)
    .leftJoin(projects, eq(employees.projectId, projects.id))
    .where(isNotNull(employees.workPassExpiry));
}

export function passports() {
  return db
    .select({
      id: employees.id,
      expiryDate: employees.passportExpiry,
      holder: employees.name,
      employeeType: employees.employeeType,
      projectName: projects.name,
    })
    .from(employees)
    .leftJoin(projects, eq(employees.projectId, projects.id))
    .where(isNotNull(employees.passportExpiry));
}

export async function headcounts() {
  const [[e], [p], [q]] = await Promise.all([
    db.select({ n: count() }).from(employees),
    db.select({ n: count() }).from(projects).where(eq(projects.status, "active")),
    db.select({ n: count() }).from(equipment),
  ]);
  return { employees: e.n, activeProjects: p.n, equipment: q.n };
}
