import "dotenv/config";
import bcrypt from "bcryptjs";
import { db } from "../src/db/client";
import { users } from "../src/db/schema";

async function main() {
  const [name, email, password] = process.argv.slice(2);
  if (!name || !email || !password) {
    console.error("Usage: npm run create-admin -- \"Full Name\" email@example.com 'StrongPassword123!'");
    process.exit(1);
  }
  if (password.length < 8) {
    console.error("Password must be at least 8 characters.");
    process.exit(1);
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const [created] = await db
    .insert(users)
    .values({ name, email, role: "admin", passwordHash })
    .onConflictDoNothing()
    .returning({ id: users.id, email: users.email });

  if (!created) {
    console.error(`A user with email ${email} already exists — nothing created.`);
    process.exit(1);
  }

  console.log(`Created admin user ${created.email} (id ${created.id}).`);
  process.exit(0);
}

main().catch((err) => {
  console.error("create-admin failed:", err);
  process.exit(1);
});
