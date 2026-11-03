import { eq } from "drizzle-orm";
import { db } from "../../db";
import { appSettings } from "../../db/schema";

type Settings = {
  mfaPolicy: "optional" | "required";
  employeeTeamId: number | null;
  companyTeamId: number | null;
};

const DEFAULTS: Settings = { mfaPolicy: "optional", employeeTeamId: null, companyTeamId: null };

// The one settings row (the migration creates it). Missing = defaults
export async function get(): Promise<Settings> {
  const [row] = await db.select().from(appSettings).where(eq(appSettings.id, 1));
  return row
    ? {
        mfaPolicy: row.mfaPolicy,
        employeeTeamId: row.employeeTeamId,
        companyTeamId: row.companyTeamId,
      }
    : DEFAULTS;
}

export async function update(values: Partial<Settings>) {
  const now = new Date();
  await db
    .insert(appSettings)
    .values({ id: 1, ...values, updatedAt: now })
    .onConflictDoUpdate({ target: appSettings.id, set: { ...values, updatedAt: now } });
  return get();
}
