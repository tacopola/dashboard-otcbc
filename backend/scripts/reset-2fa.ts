import { inTransaction, pool } from "../src/db";
import * as auditService from "../src/modules/audit/audit.service";
import * as authRepository from "../src/modules/auth/auth.repository";
import * as userRepository from "../src/modules/users/user.repository";

// For when no IT account can sign in to reset it from the Users page
async function main() {
  const [email] = process.argv.slice(2);
  if (!email) {
    console.error("Usage: npm run reset-2fa -- email@example.com");
    process.exit(1);
  }
  const found = await inTransaction(async () => {
    const user = await userRepository.findByEmail(email);
    if (!user) return false;
    await userRepository.update(user.id, {
      totpSecret: null,
      totpEnabled: false,
      mfaLastStep: null,
    });
    await authRepository.replaceRecoveryCodes(user.id, []);
    await authRepository.deleteUserSessions(user.id);
    await auditService.record(
      null,
      {
        action: "user.reset_2fa",
        entityType: "user",
        entityId: user.id,
        summary: `Reset two-factor sign-in for ${user.email} from the command line; their sessions ended`,
      },
      "system (reset-2fa)"
    );
    return true;
  });
  if (!found) {
    console.error(`No account with email ${email}.`);
    process.exit(1);
  }
  console.log(`Two-factor sign-in reset for ${email}. They set it up again at next sign-in.`);
  await pool.end();
}

main().catch((err) => {
  console.error("reset-2fa failed:", err);
  process.exit(1);
});
