# Release: auth hardening and NRIC/FIN encryption

Migration `0015_auth_hardening` and its data steps. Rehearse before deploying (step 3).

## What changes for users

- **Everyone is signed out once.** Sessions move from JWT cookies to the `sessions` table,
  so existing cookies stop working. Everyone signs in again.
- **One sign-in page** (`/login`) for every role. `/it/login` redirects there.
- **IT keeps using its authenticator app.** The 2FA secrets are re-encrypted, not replaced.
- **Passwords:** current passwords keep working. New passwords need 12+ characters.
  IT no longer types passwords for people. "Create account" becomes "Send invite", and
  "Reset password" becomes "Send reset link". Staff can use **Forgot password?** on the
  sign-in page.
- **Lockout:** 5 wrong passwords in a row lock that account for 15 minutes. The owner gets
  an email, and a password reset clears the lock.
- **NRIC/FIN** is shown masked (`*****567D`) everywhere, including Excel exports. The eye
  icon shows the full value, and each reveal is recorded in the audit log. Searching work
  passes by NRIC/FIN only matches the last 4 characters.
- **Two-factor sign-in** is available to everyone under Account security (the shield icon).
  IT can make it required for admin and HR on the IT overview.

## 1. New settings (before deploying)

Root `.env`:

```sh
APP_DB_PASSWORD=<openssl rand -hex 24>   # the app's own database login, URL-safe
```

`backend/.env` (no quotes around the values):

```sh
MFA_ENCRYPTION_KEY=<openssl rand -base64 32>
PII_ENCRYPTION_KEY=<openssl rand -base64 32>   # a different key
LEGACY_JWT_SECRET=<the current JWT_SECRET value, copied exactly>
```

- Keep `JWT_SECRET` and `JWT_EXPIRES_IN` until you're sure you won't roll back. The previous
  release needs them; this one ignores them.
- **Back up both keys outside the server**, for example in a password manager.
  - Without `PII_ENCRYPTION_KEY`, every NRIC/FIN is lost. Database backups alone can't be
    read without it.
  - Without `MFA_ENCRYPTION_KEY`, everyone sets up 2FA again.
- `COOKIE_SECURE` must be `true` behind HTTPS.

## 2. Merge and wait for CI

CI builds the images only for commits on `main`, so the rehearsal needs the merge first.
Merging changes nothing on the server: deploys are manual.

## 3. Rehearse on a copy of production (on the server)

```sh
git pull                 # brings rehearse-migration.sh; restarts nothing
./scripts/backup.sh
./scripts/rehearse-migration.sh backups/manual/<newest>.sql.gz <sha>
```

It restores the backup into a throwaway container and migrates it with the real keys.
Then it checks that every NRIC/FIN decrypts to its original value and that every 2FA secret
opens. It rolls the copy back and migrates it again. It prints counts only, never values.
Don't deploy unless it ends with `Rehearsal passed`.

If it says `LEGACY_JWT_SECRET can't read the 2FA setup of …`, the value doesn't match the old
`JWT_SECRET`. Fix it, or reset that account's 2FA on the current release first.

## 4. Deploy

```sh
./scripts/deploy.sh <sha>
```

The `migrate` service runs first, as the table owner. It applies `0015`, encrypts NRIC/FIN,
re-encrypts the 2FA secrets and creates the `dashboard_app` role. The backend then starts as
`dashboard_app`. If the migration fails, the backend doesn't start. The data steps run in one
transaction, so a failure changes nothing.

Check:

- `docker compose logs migrate` shows `Encrypted N NRIC/FIN values` and
  `Re-encrypted N TOTP secrets`.
- Sign in as IT with your existing authenticator code.

## Rollback

```sh
docker compose stop backend
docker compose run --rm migrate npx tsx scripts/rollback/0015_auth_hardening.ts
./scripts/deploy.sh <previous-sha>
```

The rollback decrypts NRIC/FIN back into the plaintext column and re-encrypts the 2FA
secrets the old way. It drops the new tables and columns. It needs all three keys plus the
original `JWT_SECRET`. It prints what it couldn't undo:

- Accounts that signed in after the upgrade have Argon2id passwords, which the old release
  can't check. IT sets them a new password there.
- Invited accounts that never chose a password are deactivated.

The `pre-deploy` backup from step 4 is the last resort. Restoring it loses changes made
since the deploy.

## Later release (contract)

After this has run in production for a while, a follow-up migration drops `employees.nric_fin`
(already empty), `users.active` and `JWT_SECRET`.
