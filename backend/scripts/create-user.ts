import { pool } from "../src/db";
import { roleSchema } from "../src/modules/users/user.schema";
import { hashPassword } from "../src/modules/users/user.service";
import * as userRepository from "../src/modules/users/user.repository";

// Bootstraps accounts from the command line — in particular the first IT
// account, since every other account is provisioned from the IT portal.
//   npm run create-it -- "Full Name" it@company.com 'StrongPassword123!'
//   npm run create-admin -- "Full Name" admin@company.com 'StrongPassword123!'
async function main() {
  const [roleArg, name, email, password] = process.argv.slice(2);
  const role = roleSchema.safeParse(roleArg);
  if (!role.success || !name || !email || !password) {
    console.error(
      "Usage: npm run create-it -- \"Full Name\" email@example.com 'StrongPassword123!'"
    );
    console.error(
      "   or: npm run create-admin -- \"Full Name\" email@example.com 'StrongPassword123!'"
    );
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
    role: role.data,
    passwordHash: await hashPassword(password),
  });

  console.log(`Created ${created.role} user ${created.email} (id ${created.id}).`);
  await pool.end();
}

main().catch((err) => {
  console.error("create-user failed:", err);
  process.exit(1);
});
