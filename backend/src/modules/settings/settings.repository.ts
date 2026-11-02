import { eq } from "drizzle-orm";
import { db } from "../../db";
import { appSettings } from "../../db/schema";

type SettingsUpdate = Partial<Omit<typeof appSettings.$inferInsert, "id">>;

// The one settings row (the migration creates it)
export async function get() {
  const [row] = await db.select().from(appSettings).where(eq(appSettings.id, 1));
  return row ?? { id: 1, mfaPolicy: "optional" as const, updatedAt: new Date() };
}

export async function update(values: SettingsUpdate) {
  const [row] = await db
    .insert(appSettings)
    .values({ id: 1, ...values, updatedAt: new Date() })
    .onConflictDoUpdate({ target: appSettings.id, set: { ...values, updatedAt: new Date() } })
    .returning();
  return row;
}
