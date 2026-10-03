import { BadRequestError, NotFoundError } from "../../lib/errors";
import * as certificationTypeRepository from "./certification-type.repository";
import type {
  CreateCertificationTypeInput,
  UpdateCertificationTypeInput,
} from "./certification-type.schema";

export function list() {
  return certificationTypeRepository.list();
}

export function create(input: CreateCertificationTypeInput) {
  return certificationTypeRepository.create(input);
}

export async function update(id: number, input: UpdateCertificationTypeInput) {
  const certType = await certificationTypeRepository.update(id, input);
  if (!certType) throw new NotFoundError("Certification type not found");
  return certType;
}

/** Also removes every employee/company record of this type (ON DELETE CASCADE). */
export async function remove(id: number) {
  if (!(await certificationTypeRepository.remove(id))) {
    throw new NotFoundError("Certification type not found");
  }
}

/**
 * The validity period a new certificate record gets: its own override if one
 * was given, otherwise the type's default. Used by both employee and company
 * certificates when computing an expiry date.
 */
export async function resolveValidityMonths(
  certificationId: number,
  customValidityMonths?: number | null
): Promise<number> {
  const certType = await certificationTypeRepository.findById(certificationId);
  if (!certType) throw new BadRequestError("Invalid certificationId");
  return customValidityMonths ?? certType.validityMonths;
}
