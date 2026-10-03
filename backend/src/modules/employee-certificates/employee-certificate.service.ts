import { computeExpiryDate, computeStatus } from "../../lib/cert-expiry";
import { BadRequestError, NotFoundError } from "../../lib/errors";
import type { Actor } from "../../lib/session";
import { readUploadedFile, saveUploadedFile, type UploadedFile } from "../../lib/uploads";
import * as auditService from "../audit/audit.service";
import * as certificationTypeService from "../certification-types/certification-type.service";
import * as employeeRepository from "../employees/employee.repository";
import type { EmployeeType } from "../employees/employee.schema";
import * as employeeCertificateRepository from "./employee-certificate.repository";
import type { CreateEmployeeCertificateInput } from "./employee-certificate.schema";

export async function list(filter: { employeeType?: EmployeeType }) {
  const records = await employeeCertificateRepository.listWithCertification(filter);
  // The stored status is only refreshed by the daily cron; recompute on read
  // so the UI is always correct for today.
  return records.map((r) => ({ ...r, status: computeStatus(r.expiryDate) }));
}

export async function create(
  actor: Actor,
  input: CreateEmployeeCertificateInput,
  file?: UploadedFile
) {
  const employee = await employeeRepository.findById(input.employeeId);
  if (!employee) throw new BadRequestError("Invalid employeeId");
  const validityMonths = await certificationTypeService.resolveValidityMonths(
    input.certificationId,
    input.customValidityMonths
  );
  const expiryDate = computeExpiryDate(input.issueDate, validityMonths);
  const fileUrl = await saveUploadedFile(file);

  const record = await employeeCertificateRepository.create({
    ...input,
    expiryDate,
    fileUrl,
    status: computeStatus(expiryDate),
  });
  await auditService.record(actor, {
    action: "employee_certificate.create",
    entityType: "employee_certificate",
    entityId: record.id,
    summary: `Added certificate for ${employee.name} (expires ${expiryDate})`,
  });
  return record;
}

export async function remove(actor: Actor, id: number) {
  const existing = await employeeCertificateRepository.findById(id);
  if (!existing || !(await employeeCertificateRepository.remove(id))) {
    throw new NotFoundError("Certification record not found");
  }
  await auditService.record(actor, {
    action: "employee_certificate.delete",
    entityType: "employee_certificate",
    entityId: id,
    summary: `Deleted certificate record #${id} (employee #${existing.employeeId})`,
  });
}

export async function getFile(id: number) {
  const record = await employeeCertificateRepository.findById(id);
  const file = record?.fileUrl ? await readUploadedFile(record.fileUrl) : null;
  if (!file) throw new NotFoundError("File not found");
  return file;
}
