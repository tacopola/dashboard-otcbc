import { inTransaction, pool } from "../src/db";
import { hashPassword, newPasswordSchema } from "../src/lib/passwords";
import * as auditService from "../src/modules/audit/audit.service";
import { roleSchema } from "../src/modules/users/user.schema";
import * as userRepository from "../src/modules/users/user.repository";

// Bootstrap only (e.g. the first IT account). Everyone else is invited from the Users page
async function main() {
  const [roleArg, name, email, password] = process.argv.slice(2);
  const role = roleSchema.safeParse(roleArg);
  if (!role.success || !name || !email || !password) {
    console.error(
      "Usage: npm run create-it -- \"Full Name\" email@example.com 'a-long-passphrase'"
    );
    console.error(
      "   or: npm run create-admin -- \"Full Name\" email@example.com 'a-long-passphrase'"
    );
    process.exit(1);
  }
  const checked = newPasswordSchema.safeParse(password);
  if (!checked.success) {
    console.error(checked.error.issues[0].message);
    process.exit(1);
  }

  const created = await inTransaction(async () => {
    if (await userRepository.emailTaken(email)) return null;
    const user = await userRepository.create({
      name,
      email,
      role: role.data,
      passwordHash: await hashPassword(password),
    });
    await auditService.record(
      null,
      {
        action: "user.create",
        entityType: "user",
        entityId: user.id,
        summary: `Created ${user.role} account ${user.name} <${user.email}> from the command line`,
      },
      "system (create-user)"
    );
    return user;
  });
  if (!created) {
    console.error(`A user with email ${email} already exists — nothing created.`);
    process.exit(1);
  }

  console.log(`Created ${created.role} user ${created.email} (id ${created.id}).`);
  await pool.end();
}

main().catch((err) => {
  console.error("create-user failed:", err);
  process.exit(1);
});
