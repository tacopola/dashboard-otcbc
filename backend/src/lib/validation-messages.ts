import { z } from "zod";
import { sheetRow } from "./import";

// Plain-English validation messages, e.g. "Issue date must be a date (YYYY-MM-DD)"
// instead of Zod's "Invalid ISO date". Messages written in a schema (like the NRIC/FIN
// one) are kept. Never include the submitted value: it may be a password or an NRIC

// Field names that don't read well when split from camelCase
const LABELS: Record<string, string> = {
  nricFin: "NRIC/FIN",
  finExpiry: "NRIC/FIN expiry",
  employeeId: "employee",
  certificationId: "certification type",
  certification: "Certification type",
  projectId: "site",
  customValidityMonths: "Custom validity (months)",
  validityMonths: "Validity (months)",
  workPassType: "Pass type",
  teamIds: "Teams",
  mfaPolicy: "Two-factor sign-in policy",
  employeeTeamId: "Team for employee reminders",
  companyTeamId: "Team for company reminders",
  poNumber: "PO number",
  q: "Search",
  id: "ID",
};

const humanize = (key: string) => {
  const words = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const TYPE_NAMES: Record<string, string> = {
  number: "a number",
  string: "text",
  boolean: "yes or no",
  array: "a list",
  object: "a set of fields",
  date: "a date",
};

const FORMATS: Record<string, string> = {
  email: "must be a valid email address",
  date: "must be a date (YYYY-MM-DD)",
  datetime: "must be a date and time",
};

type Issue = z.core.$ZodRawIssue;

function problem(iss: Issue, isReference: boolean): string {
  const missing = iss.input === undefined || iss.input === null || iss.input === "";
  switch (iss.code) {
    case "invalid_type":
      if (isReference) return "must be chosen";
      return missing ? "is required" : `must be ${TYPE_NAMES[iss.expected] ?? iss.expected}`;
    case "too_small": {
      const min = Number(iss.minimum);
      if (isReference) return "must be chosen";
      if (iss.origin === "string") {
        return min <= 1 ? "is required" : `must be at least ${min} characters`;
      }
      if (iss.origin === "array") {
        return min <= 1 ? "needs at least one" : `needs at least ${min}`;
      }
      return iss.inclusive ? `must be at least ${min}` : `must be more than ${min}`;
    }
    case "too_big": {
      const max = Number(iss.maximum);
      if (iss.origin === "string") return `must be at most ${max} characters`;
      if (iss.origin === "array") return `can have at most ${max}`;
      return iss.inclusive ? `must be at most ${max}` : `must be less than ${max}`;
    }
    case "invalid_format":
      return FORMATS[iss.format] ?? "has the wrong format";
    case "invalid_value":
      return `must be one of: ${iss.values.map((v: unknown) => String(v).replace(/_/g, " ")).join(", ")}`;
    case "unrecognized_keys":
      return `has fields that aren't allowed: ${iss.keys.join(", ")}`;
    default:
      return "is not valid";
  }
}

export function friendlyMessage(iss: Issue): string {
  const path = iss.path ?? [];
  const key = [...path].reverse().find((p): p is string => typeof p === "string");
  // Import rows: rows.3.issueDate -> "Row 5: ..." (the spreadsheet's row number)
  const rowIndex = path[0] === "rows" && typeof path[1] === "number" ? path[1] : undefined;
  const rowPrefix = rowIndex === undefined ? "" : `Row ${sheetRow(rowIndex)}: `;
  if (!key || (rowIndex !== undefined && path.length === 2)) {
    return rowPrefix + capitalize(problem(iss, false));
  }
  // An id from a dropdown: "Choose the employee" reads better than "must be more than 0"
  const isReference = key.endsWith("Id") && !key.endsWith("TeamId");
  const label = LABELS[key] ?? humanize(key);
  const text = problem(iss, isReference);
  if (isReference && text === "must be chosen") return `${rowPrefix}Choose the ${label}`;
  return `${rowPrefix}${capitalize(label)} ${text}`;
}

// Applied to every schema; a message given in the schema itself still wins
z.config({ customError: friendlyMessage });
