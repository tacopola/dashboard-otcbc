import { sql } from "drizzle-orm";
import { db, pool } from "../src/db";
import { certifications } from "../src/db/schema";

async function main() {
  const [{ count }] = await db.select({ count: sql<number>`count(*)` }).from(certifications);
  if (Number(count) === 0) {
    await db.insert(certifications).values([
      { name: "OSHA 30", issuingBody: "OSHA", validityMonths: 36 },
      { name: "First Aid / CPR", issuingBody: "Red Cross", validityMonths: 24 },
    ]);
  }

  console.log(
    "Seeded sample certification types. Create the first IT account with: npm run create-it"
  );
  await pool.end();
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
