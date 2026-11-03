import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { CertStatus } from "@/components/shared/StatusBadge";

export interface CompanyCertificate {
  id: number;
  issueDate: string;
  expiryDate: string;
  fileUrl: string | null;
  status: CertStatus;
  certification: { id: number; name: string } | null;
  // Set once renewed: the record that replaced this one (kept as history)
  replacedById: number | null;
}

export const companyCertificatesKey = ["company-certificates"] as const;

export function useCompanyCertificates() {
  return useQuery({
    queryKey: companyCertificatesKey,
    queryFn: () => api<CompanyCertificate[]>("/company-certificates"),
  });
}

// Multipart form, can include a file
export function createCompanyCertificate(data: FormData) {
  return api<CompanyCertificate>("/company-certificates", { method: "POST", body: data });
}

// A new record with the new issue date (and file); this one becomes history
export function renewCompanyCertificate(id: number, data: FormData) {
  return api<CompanyCertificate>(`/company-certificates/${id}/renew`, {
    method: "POST",
    body: data,
  });
}

export function deleteCompanyCertificate(id: number) {
  return api(`/company-certificates/${id}`, { method: "DELETE" });
}

export function companyCertificateFileUrl(id: number) {
  return `/api/company-certificates/${id}/file`;
}
