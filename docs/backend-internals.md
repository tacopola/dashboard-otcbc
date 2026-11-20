# Backend internals: lib, middleware, db, scripts

A file-by-file reference for the shared parts of `backend/`: what each file does, what it
exports, and **where it is used**. Feature code lives in `src/modules/<name>/`
(`routes → controller → service → repository`). Everything in this document sits under it.

Paths are relative to `backend/`.

```
src/
  app.ts                  wires the middleware and the modules
  lib/                    pure helpers: no HTTP, no routes
  middleware/             runs on every request
  db/index.ts             the connection pool and the per-request transaction
  db/data-steps.ts        data changes that need the app's keys (run by db:migrate)
scripts/                  commands run by hand or by the migrate container
  rollback/               undo one migration, data included
```

---

## 1. How a request flows

Every API call goes through the same chain, set up in `src/app.ts`:

```ts
app.use(express.json({ limit: "2mb" }));   // spreadsheet imports are big
app.use(cookieParser());

api.use(sameOriginOnly, requestTransaction);            // CSRF check, then one transaction
for (const [path, router] of PUBLIC_MODULES) api.use(path, router);   // /health, /auth
api.use(authenticate);                                  // everything below needs a session
for (const [path, router] of MODULES) api.use(path, router);          // /users, /employees, …

app.use("/api", api);
app.use(notFoundHandler);
app.use(errorHandler);
```

Example: `POST /api/employees` with a session cookie.

1. **`sameOriginOnly`** checks that the `Origin` header matches the `Host`.
2. **`requestTransaction`** opens a DB transaction. From here on, `db` means that transaction.
3. **`authenticate`** reads the cookie, looks up the session, and sets `req.user`.
4. The route runs **`requirePermission("employees.write")`**.
5. The controller parses the body with the Zod schema. A failure throws a `ZodError`, and
   `validation-messages.ts` has already given it plain-English messages.
6. The service calls `encryptNric()`, writes the row, and writes the audit entry.
7. The response is held until the transaction **commits**, then sent.
8. If anything threw, **`errorHandler`** turns the error into JSON. A 4xx response still
   commits; a 5xx response rolls back.

---

## 2. `src/lib/`

Plain functions with no Express. They can be imported by services, scripts and tests alike.

### 2.1 `errors/AppError.ts`, `errors/index.ts`

Named errors with an HTTP status. Services throw them; `errorHandler` turns them into
`{ "error": message }` with that status.

| Class | Status | Typical use |
|---|---|---|
| `BadRequestError` | 400 | A rule the schema can't check ("next inspection is before the last") |
| `UnauthorizedError` | 401 | No session, or the session expired |
| `ForbiddenError` | 403 | Signed in but missing the permission; cross-site request |
| `NotFoundError` | 404 | Unknown id, unknown route |
| `ConflictError` | 409 | Duplicate email, item still in use |

```ts
const certType = await certificationTypeRepository.findById(id);
if (!certType) throw new NotFoundError("Certification type not found");   // → 404
```

**Used by:** every `*.service.ts` (auth, users, teams, employees, certification types,
employee and company certificates, equipment, procurement, projects, settings),
`auth.controller.ts`, and `auth`, `origin` and `error` middleware.

### 2.2 `validation.ts`

Shared Zod pieces, so each module's schema stays short and consistent.

| Export | Accepts | Gives |
|---|---|---|
| `idParamsSchema` | `/:id` | a positive integer |
| `optionalText(max)` | text or blank | trimmed text, or `null` for blank |
| `isoDate` | `"2026-03-01"` | the same string, checked |
| `optionalIsoDate` | a date or blank | the date, or `null` |
| `optionalPositiveInt` | `"12"`, `12`, `""` | `12`, or `null` for blank |

```ts
// employee-certificate.schema.ts
export const createEmployeeCertificateSchema = z.object({
  employeeId: z.coerce.number().int().positive(),
  certificationId: z.coerce.number().int().positive(),
  issueDate: isoDate,
  customValidityMonths: optionalPositiveInt,
});
```

**Used by:** the `*.schema.ts` and `*.controller.ts` files of certification types, company and
employee certificates, employees, equipment, procurement, projects, teams and users.

### 2.3 `validation-messages.ts` (+ `validation-messages.test.ts`)

Sets one error-message function for **every** Zod schema in the app, with `z.config({ customError })`.
It turns Zod's defaults into messages that name the field:

| Zod default | Ours |
|---|---|
| `Invalid ISO date` | `Issue date must be a date (YYYY-MM-DD)` |
| `Expected number, received nan` on `employeeId` | `Choose the employee` |
| `Too small: expected string to have >=12 characters` on `password` | `Password must be at least 12 characters` |
| an issue in import row 3 | `Row 5: Issue date must be a date (YYYY-MM-DD)` |

- `LABELS` maps field names to the words people see (`nricFin` → `NRIC/FIN`). Unknown fields are
  split from camelCase (`nextInspectionDate` → `Next inspection date`).
- Fields ending in `Id` are dropdowns, so the message is "Choose the …".
- A message never repeats the value that was typed. A password or NRIC can't end up in an error
  or a log.
- A message written by hand in a schema (`.refine(…, "…")`) is kept as is.

**Used by:** `src/app.ts` line 3, as a side-effect import (`import "./lib/validation-messages"`).
It must load before any schema runs. `errorHandler` sends the messages it produced.

### 2.4 `session.ts`

Constants and helpers for sign-in sessions. Nothing here touches the database.

| Export | Value / job | Used in |
|---|---|---|
| `IDLE_TIMEOUT_MS` | 12 h without a request ends the session | `auth.service.ts` (`sessionUser`) |
| `ABSOLUTE_TIMEOUT_MS` | 7 days after sign-in, whatever happens | `auth.service.ts` (`createSession`) |
| `MFA_PENDING_MS` | 5 min to type the 2FA code after the password | `auth.service.ts` |
| `SESSION_COOKIE` | `__Host-dashboard_session` with `COOKIE_SECURE=true`, else `dashboard_session` | `auth.controller.ts`, `auth.middleware.ts` |
| `sessionCookieOptions` | `httpOnly`, `secure`, `sameSite: "lax"`, `path: "/"` | `auth.controller.ts` |
| `clearCookieOptions` | the same, to remove it | `auth.controller.ts` (sign-out) |
| `newToken()` | 32 random bytes, base64url | `auth.service.ts` (sessions, invite and reset links) |
| `hashToken(t)` | SHA-256 hex. Only this goes in the DB | `auth.service.ts` (sessions, links, recovery codes) |
| `permissionsOf(role)` | the role's permission list | `auth.service.ts` |
| `SessionUser`, `Actor` | types for `req.user` and the audit log | middleware, every service that audits |

Why hash the token: if someone reads the `sessions` table (a backup, DBeaver), they can't use
what they find. The browser has the token, and the DB has only its hash.

### 2.5 `passwords.ts`

| Export | Job |
|---|---|
| `newPasswordSchema` | 12–128 characters. Used for invites, resets and `create-it`. |
| `hashPassword(p)` | Argon2id: 19 MiB memory, 2 passes, 1 thread (the OWASP baseline). |
| `checkPassword(stored, p)` | Returns `{ ok, needsRehash }`. |

`checkPassword` details:

- A hash that starts with `$2` is a bcrypt hash from the old release. It's checked with bcrypt and
  returns `needsRehash: true`, so sign-in saves an Argon2id hash in its place.
- With no account (`stored` is `null`), it still checks against a dummy hash. The response takes
  the same time whether the email exists or not, so timing can't be used to find accounts.

**Used by:**
- `auth.service.ts`: `signIn` (`checkPassword`) and set or reset password (`hashPassword`).
- `auth.schema.ts`: `newPasswordSchema`.
- `scripts/create-user.ts`: both.

### 2.6 `lockout.ts`

```ts
LOCK_AFTER = 5
lockMinutesAfter(5)  === 15
lockMinutesAfter(10) === 30
lockMinutesAfter(15) === 60      // doubles every 5 failures, capped at 1440 (24 h)
lockMinutesAfter(3)  === 0       // not a multiple of 5: no lock
isLocked(user)                    // lockedUntil is in the future
```

**Used by:** `auth.service.ts` only, at line 80 (after a wrong password) and lines 100 and 201
(before checking a password or a 2FA code). A successful password reset clears the lock.

### 2.7 `crypto.ts`

Encrypts single database fields. AES-256-GCM, stored as text:

```
v1:<keyId>:<iv>:<tag>:<ciphertext>
```

- `fieldCipher(base64Key, name)` returns `{ encrypt(plain, context), decrypt(stored, context) }`.
  It refuses a key that isn't 32 bytes and names the env variable in the error.
- `keyId` is the first 8 hex characters of `sha256(key)`. With the wrong key, decryption fails
  with a clear error instead of random bytes.
- **Context** (`NRIC_CONTEXT = "nric:1"`, `TOTP_CONTEXT = "totp:1"`) is authenticated data. A 2FA
  secret pasted into the NRIC column won't decrypt.
- `isEncrypted(value)` checks for the `v1:` prefix.
- `decryptLegacyTotp` / `encryptLegacyTotp` handle the old release's format (`iv.tag.data`,
  key = `sha256(JWT_SECRET + ":totp")`). **Only** the 0015 migration and its rollback use them.

**Used by:**
- `lib/nric.ts` with `PII_ENCRYPTION_KEY`, and `lib/totp.ts` with `MFA_ENCRYPTION_KEY`.
- `db/data-steps.ts`, `scripts/verify-upgrade.ts` and `scripts/rollback/0015_auth_hardening.ts`.

### 2.8 `nric.ts`

| Export | Job |
|---|---|
| `nricInputSchema` | Accepts a real NRIC/FIN (format `^[STFGM]\d{7}[A-Z]$`, plus the checksum for S, T, F and G), the masked value `*****567D`, or blank (→ `null`). |
| `encryptNric(v)` / `decryptNric(v)` | Through `crypto.ts`, context `nric:1`. |
| `maskNric(v)` | `S1234567D` → `*****567D`. |
| `isMaskedNric(v)` | `true` for `*****567D`. |

The masked value is accepted because the edit form shows `*****567D`. When it's sent back
unchanged, the service sees `isMaskedNric(input)` and **keeps** the stored value instead of
overwriting it.

**Used by:**
- `employee.schema.ts` (`nricInputSchema`).
- `employee.service.ts`:
  - line 16: list and detail mask every value.
  - lines 27–32: create and update keep a masked value, and encrypt a new one.
  - line 127: reveal decrypts one value and audits it.
  - line 163: imports reject masked values.

### 2.9 `totp.ts`

Two-factor codes (RFC 6238, 30-second steps, 6 digits). Works with Google and Microsoft
Authenticator.

| Export | Job | Used in `auth.service.ts` |
|---|---|---|
| `newSecret()` | 20 random bytes, base32 | setup (lines 188, 449) |
| `enrolmentQr(secret, email)` | QR code as a `data:image/png` URL, issuer `OTCBC Tracker` | setup (lines 191, 451) |
| `encryptSecret(s)` / `decryptSecret(s)` | `MFA_ENCRYPTION_KEY`, context `totp:1`. Decrypt returns `null` if unreadable | lines 75, 189, 450 |
| `verifyCode(secret, code)` | Returns the **time step** if valid (±1 step for clock drift), else `null` | line 227 |

The time step is saved as `users.mfaLastStep`. A code whose step is not newer is refused, so a
code someone saw over your shoulder can't be used a second time.

### 2.10 `permissions.ts`

The single list of permissions and the three system roles.

```ts
PERMISSIONS = ["dashboard.read", "reports.read", "reports.export", "employees.read", …]
ROLE_KEYS   = ["tenant_admin", "user", "viewer"]
SYSTEM_ROLES = {
  viewer:       { name: "Viewer",       permissions: [dashboard, reports, export] },
  user:         { name: "User",         permissions: [...viewer, employees, records, documents, assets, procurement, units] },
  tenant_admin: { name: "Tenant admin", permissions: [every permission] },
}
```

- Roles are in code, not in a table. A role change is a code review, not a database edit.
- Teams don't grant permissions. They only decide who gets which reminder emails.
- `frontend/src/lib/permissions.ts` is a copy. `tests/permissions.test.ts` fails if they differ.

**Used by:**
- `session.ts` (`permissionsOf`) and `departments.ts`.
- `auth.middleware.ts` (the `Permission` type).
- `auth.service.ts` and `compliance.service.ts`.
- `notification.service.ts` (who may see which reminders).
- `user.schema.ts` (`roleSchema = z.enum(ROLE_KEYS)`).
- `user.repository.ts` (line 94: which roles have a permission).
- `user.service.ts` (role names in audit text) and `scripts/create-user.ts`.
- Tests: `roles.test.ts` checks every route against every role.

### 2.11 `departments.ts`

Groups the five kinds of expiring items:

| Kind | Department | Permission to see it by name |
|---|---|---|
| `employee_certificate` | hr | `records.read` |
| `work_pass` | hr | `employees.read` |
| `passport` | hr | `employees.read` |
| `company_certificate` | administrative | `records.read` |
| `equipment_inspection` | administrative | `assets.read` |

- `canSeeKind(permissions, kind)`: whether a user may see this kind's items by name. A viewer
  sees totals on the dashboard but no names.
- `ALL_KINDS`: the five kinds, in display order.

**Used by:**
- `compliance.service.ts` (line 26 filters the kinds a user may list; lines 128–135 build the
  summary).
- `notification.service.ts` (lines 61–88 tag each reminder with its department, and line 213
  filters "recently sent" by permission).

### 2.12 `cert-expiry.ts` (+ `cert-expiry.test.ts`)

```ts
daysUntil("2026-11-20")            // 9 when today is 2026-11-11; negative once past
computeStatus("2026-11-20")        // "expiring_soon"  (<= 30 days)
computeStatus("2026-10-01")        // "expired"
computeExpiryDate("2025-03-31", 12) // "2026-03-31"
```

All dates are compared in UTC. The server's timezone can't move a date by a day.

**Used by:**
- `computeStatus`: list and save in `employee-certificate.service.ts`, `company-certificate.service.ts`
  and `equipment.service.ts`. Status isn't stored; it's worked out on every read.
- `computeExpiryDate`: create, update and import in the employee and company certificate
  services (issue date + the type's validity months).
- `daysUntil`:
  - `notification.service.ts` line 163 picks the reminder tier (60/30/7/expired).
  - `compliance.service.ts` gives the "days left" column.
  - `procurement.service.ts` flags late items.

### 2.13 `import.ts`

Shared by the three Excel imports.

```ts
importBodySchema(rowSchema)  // z.object({ rows: z.array(rowSchema).min(1).max(2000) })
sheetRow(0) === 2            // array index → Excel row (row 1 is the header)
rowErrors(["Row 3: …", "Row 7: …"])
// → BadRequestError("Nothing was imported. Row 3: …; Row 7: …")
//   (the first 15, then "…and N more")
```

An import is all-or-nothing. Every row is checked first, and one bad row stops the whole
import, so the sheet can be fixed and uploaded again without making duplicates.

**Used by:**

| Import | Controller (`importBodySchema`) | Service (`sheetRow`, `rowErrors`) |
|---|---|---|
| Employees | `employee.controller.ts:28` | `employee.service.ts:167` |
| Employee certificates | `employee-certificate.controller.ts:25` | `employee-certificate.service.ts:140, 162` |
| Equipment | `equipment.controller.ts:26` | `equipment.service.ts:113–119` |

`validation-messages.ts` also uses `sheetRow` (line 91) for the `Row N:` prefix on schema errors.

### 2.14 `uploads.ts`

```ts
saveUploadedFile(file, ["Kumar Raj", "CSOC"])
// writes UPLOADS_DIR/kumar-raj_csoc_a3f9c2.pdf, returns "kumar-raj_csoc_a3f9c2.pdf"
// returns null when no file was sent

readUploadedFile("kumar-raj_csoc_a3f9c2.pdf")
// → { data: Buffer, contentType: "application/pdf", filename } or null
```

- `MIME_TYPES` maps `.pdf`, `.jpg`, `.png`, `.gif` and `.webp` to the content type sent on download.
  Anything else downloads as `application/octet-stream`.
- The 6 random hex characters stop two uploads from overwriting each other.
- `readUploadedFile` runs `path.basename()` on the name first. A stored value such as
  `../../etc/passwd` can only ever read a file inside `UPLOADS_DIR`.
- Files are served through the API (with a permission check), never as public static files.

**Used by:** create and update (`saveUploadedFile`) and download (`readUploadedFile`) in
`employee-certificate.service.ts`, `company-certificate.service.ts` and `equipment.service.ts`.

---

## 3. `src/middleware/`

### 3.1 `origin.middleware.ts`: `sameOriginOnly`

CSRF protection.

```ts
if (SAFE_METHODS.has(req.method)) return next();        // GET, HEAD, OPTIONS
const origin = req.headers.origin;
if (origin !== undefined && new URL(origin).host !== req.headers.host)
  throw new ForbiddenError("Cross-site request blocked");
```

- Browsers always send `Origin` on a POST, PUT, PATCH or DELETE. A form on another website
  posting to `/api/users` gets a 403 before anything runs.
- A request with no `Origin` passes. It comes from curl or a server, which doesn't carry the
  user's cookie.
- `SameSite=Lax` on the cookie is the second layer.
- nginx must pass the real `Host` (`proxy_set_header Host $http_host`), port included, or every
  POST fails this check.

**Used by:** `app.ts` line 69, on every `/api` route.

### 3.2 `transaction.middleware.ts`: `requestTransaction`

Runs each request in **one database transaction**. It holds the response until that
transaction commits.

```ts
res.end = (...args) => { endArgs = args; responded(); return res; };   // hold the response

inTransaction(async () => {
  next();                                        // the route runs, using `db` = this transaction
  await done;                                    // wait until it calls res.json()/res.end()
  if (res.statusCode >= 500) throw new RolledBack();
})
  .then(() => end(...endArgs))                   // committed: now send it
  .catch(...)                                    // rolled back: send the 5xx; BEGIN/COMMIT failed: send 500
```

| Outcome | Transaction | Why |
|---|---|---|
| 2xx | commit | Normal save. |
| 4xx | **commit** | Failed sign-ins, lockouts and "reset link used" must be kept, even though the answer is an error. |
| 5xx | roll back | A crash halfway leaves nothing half-saved. |
| COMMIT itself fails | client gets 500 | Never answers "saved" when nothing was. |

Results:

- A record and its audit entry are always saved together.
- The browser's next request always sees what this one wrote, because the response comes after
  the commit.

**Used by:** `app.ts` line 69. Built on `inTransaction` from `db/index.ts`.

### 3.3 `auth.middleware.ts`

| Export | Job | Used in |
|---|---|---|
| `authenticate` | Cookie → `authService.sessionUser()` → `req.user`, or 401. The user and role are read fresh each time, so a deactivation or role change applies on the next request. | `app.ts` (before every module in `MODULES`), and `auth.routes.ts` for `/me` and `/mfa/*` |
| `requirePermission(p)` | 403 unless `req.user.permissions` has `p`. Carries `{ permission }` so the route lint can read it. | every `*.routes.ts` in `MODULES` |
| `publicRoute(reason)` | Does nothing at runtime. Marks a route as public on purpose. | `auth.routes.ts` (`"signing in"`, `"emailed link"`, `"your own account"`), `app.ts` (`/health`) |
| `currentUser(req)` | `req.user`, or 401 | compliance, notification and auth controllers |
| `actorFrom(req)` | `{ id, email, ip }` for the audit log | every controller that changes data |
| `requestContext(req)` | `{ ip, userAgent }` | `auth.controller.ts` (sign-in, sign-out, links) |

**The route lint.** `tests/route-table.ts` lists every route with its handlers.
`tests/routes.test.ts` then fails on:

- a signed-in route with no `requirePermission`,
- a public route with no `publicRoute`,
- an unknown permission name.

So a route can't be added without deciding who may call it.

```ts
// employee.routes.ts
router.get("/", requirePermission("employees.read"), employeeController.list);
router.post("/", requirePermission("employees.write"), employeeController.create);
```

### 3.4 `upload.middleware.ts`: `singleFileUpload`

```ts
multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1 } })
  .single("file")
```

- The file stays in memory as `req.file`. The service writes it to disk (`saveUploadedFile`)
  only after validation passes, so a rejected form leaves no stray file.
- Over 10 MB → multer error → `errorHandler` → 413.

**Used by:** the create and update routes of `employee-certificate.routes.ts`,
`company-certificate.routes.ts` and `equipment.routes.ts`.

### 3.5 `error.middleware.ts`

`notFoundHandler` turns any unmatched route into `NotFoundError("Route not found")`.

`errorHandler` is the last handler (`app.ts` line 79). Every thrown error ends up here:

| Error | Status | Body |
|---|---|---|
| `AppError` subclass | its own | `{ error: message }` |
| `ZodError` | 400 | `{ error: "first 5 unique messages joined", details: [{ path, message }] }` |
| Multer, file too large | 413 | `{ error }` |
| Multer, other | 400 | `{ error }` |
| Bad JSON body | 400 | `{ error: "Malformed JSON body" }` |
| Postgres `23505` (unique) | 409 | `"A record with this value already exists"` |
| Postgres `23503` (foreign key) | 400 | `"Referenced record does not exist"` |
| Anything else | 500 | `"Internal server error"` in production; the real message in development. Always logged. |

The frontend reads this format in `frontend/src/lib/api.ts`: `ApiError(status, error, details)`.
`errorMessage()` shows the `details` messages under the form.

Unique violations are caught here because two requests can pass the "email already exists?"
check at the same moment. The database constraint is what really stops the duplicate.

---

## 4. `src/db/index.ts`

```ts
export const pool = new pg.Pool({ connectionString: env.DATABASE_URL });
const base = drizzle(pool, { schema });
const currentTx = new AsyncLocalStorage<Database>();

export const db = new Proxy(base, {
  get(target, prop) {
    const tx = currentTx.getStore() ?? target;     // the request's transaction, or the pool
    const value = Reflect.get(tx, prop, tx);
    return typeof value === "function" ? value.bind(tx) : value;
  },
});
```

| Export | Job |
|---|---|
| `pool` | Postgres connections. In production `DATABASE_URL` is the `dashboard_app` login, which can't change or delete audit rows. Scripts call `pool.end()` when done. |
| `db` | What every repository imports. Inside `inTransaction` it **is** that transaction; outside, it's the pool. |
| `inTransaction(fn)` | Takes one connection, starts a transaction, runs `fn` with `db` pointing at it, and commits (or rolls back if `fn` throws). |
| `Database` | The Drizzle type, used by `data-steps.ts`. |

Why a proxy instead of passing `tx` around: repositories write `db.insert(employees)…` and
don't need to know about transactions. `AsyncLocalStorage` follows the request through every
`await`. Two requests running at once each see their own transaction.

`oneQueryAtATime(client)`: a transaction uses one connection, and one Postgres connection runs
one query at a time. Services sometimes do `Promise.all([repoA.list(), repoB.count()])`, so the
queries are queued on that connection instead of failing.

On an error the connection is released with `client.release(err)`. That destroys it instead of
putting a possibly broken connection back in the pool.

**Used by:**
- `db`: every `*.repository.ts` (audit, auth, certification types, company and employee
  certificates, compliance, employees, equipment, notifications, procurement, projects,
  settings, teams, users).
- `inTransaction`: `transaction.middleware.ts`, `scripts/create-user.ts`,
  `scripts/reset-2fa.ts` and `tests/roles.test.ts`.
- Outside a request, `db` runs without a transaction. Example: the daily reminder job
  (`notifications/expiry.job.ts`).

---

## 5. `src/db/data-steps.ts`

Changes to the **data** that need the app's encryption keys, so they can't be plain SQL
migrations. `scripts/migrate.ts` runs them right after the SQL migrations:

```ts
export async function runDataSteps(db, keys) {
  return db.transaction(async (t) => {
    const result = {
      nricEncrypted: await encryptNric(t, keys),
      totpReencrypted: await reencryptTotp(t, keys),
    };
    await ensureAppRole(t, keys.APP_DB_PASSWORD);
    return result;
  });
}
```

Rules for every step:

- **One transaction** for all three. If one fails, none of them changed anything.
- **Safe to re-run.** A second run finds nothing left to do and returns 0.
- **No guessing.** `required(keys, "PII_ENCRYPTION_KEY", why)` throws with the reason if a key
  the step needs is missing.
- **Audited.** Each step writes an `audit_log` row as `system (db:migrate)`, with counts only.

### 5.1 `encryptNric`

1. Select employees whose old plaintext column `nric_fin` is not null.
2. Encrypt each value with `PII_ENCRYPTION_KEY`.
3. **Decrypt the result and compare it with the original.** If they differ, throw and roll back.
4. Set `nric_fin_enc`, and set `nric_fin = null`.
5. Audit `migration.nric_encrypted` with the count.

### 5.2 `reencryptTotp`

1. Select users whose `totp_secret` doesn't start with `v1:` (the old format).
2. Decrypt each one with `decryptLegacyTotp(secret, LEGACY_JWT_SECRET)`.
3. If it can't be read:
   - 2FA not enabled yet (an abandoned setup): clear it.
   - 2FA enabled: collect the email. At the end, throw with the list.
     That means `LEGACY_JWT_SECRET` is wrong, and nobody gets locked out silently.
4. Encrypt again with `MFA_ENCRYPTION_KEY`, check that it decrypts, and save.
5. Audit `migration.totp_reencrypted`.

The secret itself doesn't change, so people's authenticator apps keep working.

### 5.3 `ensureAppRole`

Sets up the restricted login the backend uses in production (`APP_DB_ROLE = "dashboard_app"`):

```sql
CREATE ROLE dashboard_app NOLOGIN;                       -- only if missing
ALTER ROLE dashboard_app LOGIN PASSWORD '<APP_DB_PASSWORD>';   -- only if set; pg.escapeLiteral
GRANT USAGE ON SCHEMA public TO dashboard_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO dashboard_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO dashboard_app;
REVOKE UPDATE, DELETE, TRUNCATE ON audit_log FROM dashboard_app;
```

- The last line makes the audit log **append-only** for the app. Even a bug or an SQL injection
  in the app can't edit or erase history.
- It runs on every migrate, not once, because new tables need the grants and restoring a backup
  with `--no-privileges` drops them.

**Used by:** `scripts/migrate.ts`, and `tests/upgrade.test.ts`, which runs the steps on an
old-format database and checks the results.

---

## 6. `scripts/`

Commands run by hand, by Docker Compose or by CI. They import the same `src/` code as the app,
so the validation and audit rules are the same.

### 6.1 `migrate.ts` (`npm run db:migrate`)

```ts
const url = process.env.MIGRATION_DATABASE_URL || process.env.DATABASE_URL;
await migrate(db, { migrationsFolder: "src/db/migrations" });   // SQL migrations 0000–0018
const result = await runDataSteps(db, process.env);              // section 5
console.log(`Encrypted ${result.nricEncrypted} NRIC/FIN values`);
console.log(`Re-encrypted ${result.totpReencrypted} TOTP secrets`);
```

- Connects as the **owner** (`MIGRATION_DATABASE_URL`), because creating tables and roles needs
  more rights than `dashboard_app` has. Locally it falls back to `DATABASE_URL`.
- **Run by:**
  - the `migrate` service in `docker-compose.yml`, on every deploy, before the backend starts
    (a failed migration means the backend doesn't start);
  - CI (`.github/workflows/ci-cd.yml`);
  - `scripts/test-db.sh` and `rehearse-migration.sh`.

### 6.2 `create-user.ts` (`npm run create-it -- "Name" email 'passphrase'`)

Creates the **first** tenant admin, when nobody can sign in yet to send invites. The
`create-it` script passes `tenant_admin` as the role.

- Checks the password with `newPasswordSchema` (12+ characters).
- In one `inTransaction`, inserts the user with `hashPassword()` and writes an audit entry as
  `system (create-user)`.
- Everyone after that is invited from the app.

### 6.3 `reset-2fa.ts` (`npm run reset-2fa -- email`)

For when the only admin loses their phone and recovery codes. In one transaction it:

- clears `totp_secret`, `totp_enabled` and `mfa_last_step`;
- deletes the recovery codes;
- deletes **all** that user's sessions, signing them out everywhere;
- writes an audit entry.

Next sign-in, they set up 2FA again.

### 6.4 `seed.ts` (`npm run db:seed`)

Adds two sample certification types (OSHA 30, First Aid / CPR) if the table is empty.
Development only. Then it points to `npm run create-it`.

### 6.5 `check-expiry.ts` (`npm run check-expiry`)

Runs `runDailyExpiryCheck()` once, now, and prints `Scanned N records, sent M notifications.` That is the same
function the daily job in `notifications/expiry.job.ts` runs. Use it to test reminders without
waiting for the schedule. Each reminder tier is sent once per item (logged in the
`*_notification_log` tables), so running it twice doesn't send duplicates.

### 6.6 `verify-upgrade.ts`

Run by `rehearse-migration.sh` after migrating a restored copy of production:

- every NRIC/FIN decrypts to the same value as the `rehearsal_nric` snapshot taken before the
  migration, and no plaintext is left;
- every enabled 2FA secret decrypts;
- prints the old role → new role [teams] mapping, so you can check nobody gained or lost access.

It prints **counts only, never values**, and exits 1 on any problem.

### 6.7 `test-db.sh` (`npm run test:db`)

1. Checks that Docker is running.
2. Starts a throwaway `postgres:16-alpine` on a random `127.0.0.1` port.
3. Waits for it (`pg_isready`), then runs `db:migrate` against it.
4. Runs Vitest with `TEST_DATABASE_URL` and `TEST_OWNER_DATABASE_URL`. Extra arguments pass
   through, e.g. `npm run test:db -- roles`.
5. A `trap` removes the container, even when the tests fail.

It never touches the real database.

### 6.8 `rollback/`

One script per migration that changes data. Each undoes that migration, data included, and
prints what it couldn't undo.

Run them **newest first**, then deploy the previous version:

```sh
docker compose stop backend
docker compose run --rm migrate npx tsx scripts/rollback/0018_sixty_day_reminders.ts
docker compose run --rm migrate npx tsx scripts/rollback/0017_certificate_renewals.ts
…
./scripts/deploy.sh <previous-sha>
```

| Script | Undoes |
|---|---|
| `0018_sixty_day_reminders.ts` | Deletes `60_day` rows from the five `*_notification_log` tables and rebuilds the `notification_type` enum without it (Postgres can't drop an enum value). |
| `0017_certificate_renewals.ts` | Drops the `replaced_by_id` columns and reports how many records were renewals. Renewed certificates keep both records; the old one shows as expired again until someone deletes it. |
| `0016_roles_and_teams.ts` | Rebuilds the old `users.role` from roles and teams: `tenant_admin` stays, `user` in the HR team → `hr`, other `user` → `admin`, `viewer` → `admin` and deactivated. Drops the teams and roles tables. |
| `0015_auth_hardening.ts` | Decrypts NRIC/FIN back into `nric_fin`. Re-encrypts 2FA secrets in the old format. Lists users with Argon2id passwords (the old release can't check them; IT sets new ones). Deactivates invited users who never set a password. Drops sessions, links, recovery codes and settings. Removes the migration's row so it can run again. |

`rehearse-migration.sh` runs all of them in order on the throwaway copy, then migrates again.
That proves the rollback works before production needs it.

---

## 7. Tests that cover these files

| Test | Covers |
|---|---|
| `src/lib/cert-expiry.test.ts` | dates, statuses, month arithmetic |
| `src/lib/validation-messages.test.ts` | every message type, `Row N:`, values never echoed |
| `tests/permissions.test.ts` | backend and frontend permission lists match |
| `tests/routes.test.ts` (+ `route-table.ts`) | every route has `requirePermission` or `publicRoute` |
| `tests/roles.test.ts` | each role against each route; transaction rollback |
| `tests/security.test.ts` | CSRF origin check, cookies, lockout, 2FA replay |
| `tests/api.test.ts` | the main flows end to end |
| `tests/upgrade.test.ts` | `runDataSteps` on old-format data, the `dashboard_app` grants |

Run them all with `npm run test:db` from `backend/`.
