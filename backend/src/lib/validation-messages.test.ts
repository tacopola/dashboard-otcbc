import { describe, expect, it } from "vitest";
import { z } from "zod";
import { importBodySchema } from "./import";
import { nricInputSchema } from "./nric";
import { newPasswordSchema } from "./passwords";
import { isoDate, optionalPositiveInt } from "./validation";
import "./validation-messages";

const messages = (schema: z.ZodType, input: unknown) =>
  schema.safeParse(input).error!.issues.map((i) => i.message);

describe("validation messages", () => {
  const form = z.object({
    name: z.string().trim().min(1).max(10),
    email: z.email(),
    issueDate: isoDate,
    employeeId: z.coerce.number().int().positive(),
    customValidityMonths: optionalPositiveInt,
    employeeType: z.enum(["office_staff", "worker"]),
    quantity: z.coerce.number().positive(),
  });

  it("name the field and say what's wrong", () => {
    expect(
      messages(form, {
        name: "",
        email: "nope",
        issueDate: "2026-13-40",
        employeeId: "",
        customValidityMonths: "-3",
        employeeType: "boss",
        quantity: "abc",
      })
    ).toEqual([
      "Name is required",
      "Email must be a valid email address",
      "Issue date must be a date (YYYY-MM-DD)",
      "Choose the employee",
      "Custom validity (months) must be more than 0",
      "Employee type must be one of: office staff, worker",
      "Quantity must be a number",
    ]);
    expect(messages(form.pick({ name: true }), { name: "a very long name" })).toEqual([
      "Name must be at most 10 characters",
    ]);
    expect(messages(form.pick({ name: true }), {})).toEqual(["Name is required"]);
  });

  it("give spreadsheet row numbers for imports", () => {
    const body = importBodySchema(z.object({ issueDate: isoDate }));
    expect(messages(body, { rows: [{ issueDate: "2026-01-01" }, { issueDate: "x" }] })).toEqual([
      "Row 3: Issue date must be a date (YYYY-MM-DD)",
    ]);
  });

  it("keep messages written in the schema, and never echo what was typed", () => {
    const secrets = z.object({ password: newPasswordSchema, nricFin: nricInputSchema });
    const out = messages(secrets, { password: "hunter2", nricFin: "S1234567A" });
    expect(out).toEqual([
      "Password must be at least 12 characters",
      "Enter a valid NRIC/FIN, e.g. S1234567D",
    ]);
    expect(out.join(" ")).not.toMatch(/hunter2|S1234567A/);
  });
});
