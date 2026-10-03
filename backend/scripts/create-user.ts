import { pool } from "../src/db";
import { hashPassword } from "../src/modules/users/user.service";
import * as userRepository from "../src/modules/users/user.repository";

async function main() {
  const [name, email, password] = process.argv.slice(2);
  if (!name || !email || !password) {
    console.error('Usage: npm run create-admin -- "Full Name" email@example.com \'StrongPassword123!\'');
    process.exit(1);
  }
  if (password.length < 8) {
    console.error("Password must be at least 8 characters.");
    process.exit(1);
  }

  if (await userRepository.emailTaken(email)) {
    console.error(`A user with email ${email} already exists — nothing created.`);
    process.exit(1);
  }

  const created = await userRepository.create({
    name,
    email,
    role: "admin",
    passwordHash: await hashPassword(password),
  });

  console.log(`Created admin user ${created.email} (id ${created.id}).`);
  await pool.end();
}

main().catch((err) => {
  console.error("create-admin failed:", err);
  process.exit(1);
});
