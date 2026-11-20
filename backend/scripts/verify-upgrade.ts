import "dotenv/config";
import pg from "pg";
import { fieldCipher, NRIC_CONTEXT, TOTP_CONTEXT } from "../src/lib/crypto";

// Used by ../../scripts/rehearse-migration.sh on a restored copy of production. Checks every
// NRIC/FIN decrypts to the value saved before the migration (table rehearsal_nric),
// no plaintext is left, and every enabled 2FA secret opens with MFA_ENCRYPTION_KEY.
// Prints counts only, never a value. Exits 1 on any problem
async function main() {
  const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  const problems: string[] = [];
  try {
    const pii = fieldCipher(process.env.PII_ENCRYPTION_KEY ?? "", "PII_ENCRYPTION_KEY");
    const mfa = fieldCipher(process.env.MFA_ENCRYPTION_KEY ?? "", "MFA_ENCRYPTION_KEY");

    const { rows: nric } = await client.query<{ id: number; before: string; enc: string | null }>(
      `select r.id, r.nric_fin as before, e.nric_fin_enc as enc
       from rehearsal_nric r left join employees e on e.id = r.id`
    );
    let same = 0;
    for (const row of nric) {
      try {
        if (row.enc && pii.decrypt(row.enc, NRIC_CONTEXT) === row.before) same++;
        else problems.push(`employee ${row.id}: NRIC/FIN missing or different`);
      } catch {
        problems.push(`employee ${row.id}: NRIC/FIN doesn't decrypt`);
      }
    }
    const { rows: plain } = await client.query(
      "select count(*)::int n from employees where nric_fin is not null"
    );
    if (plain[0].n) problems.push(`${plain[0].n} plaintext NRIC/FIN values left`);
    console.log(`NRIC/FIN: ${same} of ${nric.length} decrypt to their original value`);

    const { rows: totp } = await client.query<{ id: number; secret: string | null }>(
      "select id, totp_secret as secret from users where totp_enabled"
    );
    let readable = 0;
    for (const row of totp) {
      try {
        if (row.secret) mfa.decrypt(row.secret, TOTP_CONTEXT);
        readable++;
      } catch {
        problems.push(`user ${row.id}: 2FA secret doesn't decrypt`);
      }
    }
    console.log(`2FA: ${readable} of ${totp.length} enabled secrets readable`);

    const { rows: hasRoles } = await client.query("select to_regclass('user_roles') as t");
    if (hasRoles[0].t) {
      const { rows: users } = await client.query(`
        select u.role as old_role, r.key as role, coalesce(string_agg(t.name, ', '), '-') as teams,
               u.status, count(*)::int n
        from users u
        left join user_roles ur on ur.user_id = u.id
        left join roles r on r.id = ur.role_id
        left join team_members tm on tm.user_id = u.id
        left join teams t on t.id = tm.team_id
        group by u.id, 1, 2, 4
      `);
      const tally = new Map<string, number>();
      for (const u of users) {
        if (!u.role) problems.push(`an account has no role (was ${u.old_role})`);
        const key = `${u.old_role} -> ${u.role} [${u.teams}] ${u.status}`;
        tally.set(key, (tally.get(key) ?? 0) + u.n);
      }
      console.log("Accounts (old role -> role [teams] status: count):");
      for (const [k, n] of [...tally].sort()) console.log(`  ${k}: ${n}`);
    } else {
      const { rows: users } = await client.query(
        "select role, status, count(*)::int n from users group by 1, 2 order by 1, 2"
      );
      console.log("Accounts (role, status, count):");
      for (const u of users) console.log(`  ${u.role}\t${u.status}\t${u.n}`);
    }
  } finally {
    await client.end();
  }
  if (problems.length) {
    console.error(`FAILED:\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
  console.log("OK");
}

main().catch((err) => {
  console.error("verify-upgrade failed:", err);
  process.exit(1);
});
