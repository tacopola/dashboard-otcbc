import { computeExpiryDate, computeStatus } from "../../lib/cert-expiry";
import { NotFoundError } from "../../lib/errors";
import { readUploadedFile, saveUploadedFile, type UploadedFile } from "../../lib/uploads";
import * as certificationTypeService from "../certification-types/certification-type.service";
import * as companyCertificateRepository from "./company-certificate.repository";
import type { CreateCompanyCertificateInput } from "./company-certificate.schema";

export async function list() {
  const records = await companyCertificateRepository.listWithCertification();
  // The stored status is only refreshed by the daily cron; recompute on read.
  return records.map((r) => ({ ...r, status: computeStatus(r.expiryDate) }));
}

export async function create(input: CreateCompanyCertificateInput, file?: UploadedFile) {
  const validityMonths = await certificationTypeService.resolveValidityMonths(
    input.certificationId,
    input.customValidityMonths
  );
  const expiryDate = computeExpiryDate(input.issueDate, validityMonths);
  const fileUrl = await saveUploadedFile(file);

  return companyCertificateRepository.create({
    ...input,
    expiryDate,
    fileUrl,
    status: computeStatus(expiryDate),
  });
}

export async function remove(id: number) {
  if (!(await companyCertificateRepository.remove(id))) {
    throw new NotFoundError("Company certificate not found");
  }
}

export async function getFile(id: number) {
  const record = await companyCertificateRepository.findById(id);
  const file = record?.fileUrl ? await readUploadedFile(record.fileUrl) : null;
  if (!file) throw new NotFoundError("File not found");
  return file;
}
