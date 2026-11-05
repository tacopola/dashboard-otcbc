# OTCBC Certification Tracker

Tracks certification compliance for Ong Teng Chong Building Contractor: employee
certificates (office staff and workers), company certificates, and the catalog of
certification types. Sends email reminders 30/14/7 days before and on expiry.

The repo holds two independent projects, each with its own `package.json`, lockfile and Dockerfile:

- **`backend/`:** Node.js, Express 5, TypeScript, Drizzle ORM, PostgreSQL, Zod. A REST API under `/api`.
- **`frontend/`:** React 19, TypeScript, Vite, React Router, TanStack Query, Tailwind. A single-page app.
- **Deploy:** `docker compose` runs three containers. `postgres` holds the data. `backend` serves the API. `frontend` is nginx: it serves the built app and proxies `/api` to the backend.

## Getting started

```bash
# Backend (terminal 1)
cd backend
cp .env.example .env               # set MFA_ENCRYPTION_KEY + PII_ENCRYPTION_KEY (openssl rand -base64 32)
docker compose up -d postgres      # (from the repo root) or use any Postgres
npm install
npm run db:migrate
npm run db:seed                    # optional sample certification types
npm run create-it -- "Full Name" it@company.com 'a-long-passphrase'   # first IT account (12+ chars)
npm run dev                        # API on http://localhost:3000

# Frontend (terminal 2)
cd frontend
npm install
npm run dev                        # app on http://localhost:5173 (proxies /api → :3000)
```

**Backend** (`cd backend`):

| Script | |
|---|---|
| `npm run dev` / `npm start` | API in watch mode / production |
| `npm run typecheck` / `lint` / `test` | Checks. API tests need `TEST_DATABASE_URL` (see below) |
| `npm run db:generate` | Generate a migration after editing `src/db/schema/*` |
| `npm run db:migrate` | Apply pending migrations, then the data steps that need keys (encrypt NRIC/FIN, re-encrypt 2FA secrets, the app's DB role). In Docker the `migrate` service runs it before the backend starts |
| `npm run create-it` | Bootstrap the first tenant admin (IT) from the CLI; it invites everyone else |
| `npm run reset-2fa -- email` | Lock-out recovery: clear an account's 2FA (and sign it out) so it re-enrols at next sign-in |
| `npm run db:seed` | Sample certification types |
| `npm run check-expiry` | Run the daily status refresh + reminder scan once, now |

**Frontend** (`cd frontend`): `npm run dev`, `build` (writes `dist/`), `typecheck`, `lint`.

**Production:**
- **CI** (`.github/workflows/ci-cd.yml`) runs every check on each pull request.
- **Images:** after a merge to `main`, CI builds the images and pushes them to GHCR
  (`ghcr.io/tacopola/dashboard-otcbc-{backend,frontend}`, tagged with the commit SHA and `latest`).
- **Deploy:** on the server, `./deploy.sh [sha]` updates the checkout, pulls the images CI built
  for that commit (so a commit whose checks failed can't be deployed), backs up, and restarts.
  Run it with an older SHA to roll back. With repository variable `AUTO_DEPLOY=true`, a
  self-hosted runner (label `dashboard`) runs it after you approve the `production` environment.
- **Backups:** `./backup.sh [label]` saves the database and the uploaded files to
  `backups/<label>/` (or `BACKUP_DIR/<label>/`): `manual` by default, `daily` from cron,
  `pre-deploy` from `deploy.sh`. The newest 30 in each folder are kept. Restore steps are in the script's header.
  Schedule it daily with cron and copy `backups/` off the server.
- **Migrations:** the `migrate` service runs them as the table owner, then exits; the
  backend connects as `dashboard_app` (`APP_DB_PASSWORD` in the root `.env`), which can't
  change the schema or edit the audit log. Before deploying a release with a migration,
  rehearse it on a copy of production: `./backup.sh`, then
  `./rehearse-migration.sh backups/manual/<file>.sql.gz <sha>` (on the server; it uses a
  throwaway container). Each migration with data steps has a rollback script in
  `backend/scripts/rollback/`.
- **Local build:** `docker compose up -d --build` still builds everything from source.
- **HTTPS:** point the domain's DNS at the server, get a Let's Encrypt certificate with
  certbot (standalone, with hooks that stop/start the `frontend` container so renewals work),
  then set `DOMAIN=<domain>` and `CERTS_DIR=/etc/letsencrypt` in the root `.env`, and
  `COOKIE_SECURE=true` + `APP_URL=https://<domain>` in `backend/.env`. nginx then serves
  HTTPS, redirects HTTP to it, and sends HSTS. Without `DOMAIN` it serves plain HTTP.
- **Several apps on one server:** run a reverse proxy (e.g. Caddy) on ports 80/443 that routes
  each subdomain to its app and handles HTTPS. Here: no `DOMAIN`, `HTTP_PORT=127.0.0.1:8081`
  (and `HTTPS_PORT=127.0.0.1:8444` so 443 stays free), and `REAL_IP_FROM=172.16.0.0/12` so
  nginx trusts the visitor IP the proxy forwards (the sign-in rate limit is per visitor IP).

**Tests:** unit tests always run. The API integration tests in `backend/tests/` run only
when `TEST_DATABASE_URL` points at a **disposable, migrated** database. They create and
remove their own rows, and the reminder test marks due reminders as sent for every
record in that database. Never point it at production. `TEST_OWNER_DATABASE_URL` (a role
that can create databases and roles) also runs the upgrade test, which builds a database
at the production schema, migrates it, checks the data steps, and rolls it back. Emails in
tests go to an outbox; any other network call fails the test.

## Architecture

A modular monolith: one backend, organized by business domain, with the same layers
in every module.

```
HTTP → middleware (auth, upload) → routes → controller → service → repository → Drizzle → PostgreSQL
```

```
backend/
├── src/
│   ├── modules/
│   │   ├── auth/                    sign-in, 2FA, emailed links, logout, current user
│   │   ├── users/                   accounts, roles and team memberships (tenant admins)
│   │   ├── teams/                   teams, which route reminder emails (tenant admins)
│   │   ├── settings/                2FA policy and reminder routing (tenant admins)
│   │   ├── audit/                   audit log of sign-ins and changes (tenant admins)
│   │   ├── employees/               people tracked, incl. work pass + passport (HR)
│   │   ├── employee-certificates/   certificate records per employee (HR)
│   │   ├── certification-types/     the catalog, table: certifications (Administrative)
│   │   ├── company-certificates/    certificates held by the company (Administrative)
│   │   ├── projects/                projects / sites + site stats (Administrative)
│   │   ├── equipment/               equipment / machines and their inspections (Administrative)
│   │   ├── procurement/             purchases by trade: architectural/structural/mechanical/electrical
│   │   ├── compliance/              read-only Overview / Renewals / All certificates
│   │   └── notifications/           daily cron, reminder emails, reminder log
│   ├── middleware/   auth (authenticate, requirePermission, requireRole), origin (CSRF), transaction, upload, error
│   ├── config/env.ts all environment variables, validated at startup
│   ├── db/           Drizzle client, schema/ (one file per table), migrations/
│   ├── lib/          errors, session, passwords (Argon2id), totp, lockout, crypto + nric (field encryption), permissions, uploads, cert-expiry, validation
│   ├── app.ts        Express app: middleware + route registration (API only)
│   └── server.ts     listen + start the cron
├── scripts/          migrate, seed, create-user (create-it / create-admin), check-expiry
└── tests/            API integration tests
frontend/src/
├── features/<domain>/  api.ts (fetch + query hooks), <Page>.tsx, components/
├── components/ui       shadcn primitives
├── components/shared   PageHeader, StatusBadge, ComplianceBar, skeletons
├── layouts/            AppLayout (session guard) + AppShell (sidebar)
├── lib/                api client, cn()
├── routes.tsx
└── main.tsx
```

Each module has `*.routes.ts`, `*.controller.ts`, `*.service.ts`, `*.repository.ts` and `*.schema.ts`:

- **Controllers** handle HTTP only: they parse params, query, and body with the module's Zod schema, call the service, and send the response.
- **Services** hold the business rules, such as computing expiry from validity months, rejecting duplicate emails, and returning 404 for missing records. They throw `AppError` subclasses (`lib/errors`) and never touch `req`/`res`.
- **Repositories** hold every Drizzle query and no business rules.
- **Cross-module calls:** a service may call another module's service, for example `certificationTypeService.resolveValidityMonths`. It may also read through another module's repository for simple lookups, such as checking that an employee exists.
- **Errors:** the error middleware turns any error into `{ "error": message }`.
  - Zod errors become 400 and also include `details`.
  - Unique-constraint violations become 409.
  - Anything unexpected becomes 500, and the message is hidden in production.

### Auth, roles and teams

Sessions are rows in `sessions`. The cookie (`__Host-dashboard_session`, httpOnly,
SameSite=Lax; `dashboard_session` on local http) holds a random token and the table stores
only its SHA-256. A session ends after 12 hours without a request or 7 days regardless, on
sign-out, and for all of a user's devices on a password reset, role change, deactivation
or 2FA reset. `authenticate` loads the account on each request.

**Permissions** are strings (`employees.read`, `records.write`, `users.manage`, ...) in
`backend/src/lib/permissions.ts`, with a copy in `frontend/src/lib/permissions.ts` that a
test keeps identical. Every API route declares one with `requirePermission(...)`, or is
marked `publicRoute(...)` (sign-in, emailed links, your own account, health);
`tests/routes.test.ts` fails on any route with neither, and `tests/roles.test.ts` calls
every route as every role. The web app hides what you can't do (`can()`,
`RequirePermission`), but that's cosmetic: the API decides.

**Roles** (one per user, `user_roles`). Their permissions live in code, so they can't be
edited:

| | Tenant admin | User | Viewer |
|---|---|---|---|
| Overview totals, Excel export of them | ✓ | ✓ | ✓ |
| HR, Administrative, Procurement, Calendar, Reminder log, the full NRIC/FIN | ✓ | ✓ | |
| Certification types (create, edit, delete) | ✓ | read only | |
| Users & settings: accounts, roles, teams, settings, audit log | ✓ | | |

- **Tenant admin** is IT. It always uses two-factor sign-in, and nobody can demote,
  deactivate or delete the last active one. Nobody can change their own role or
  deactivate themselves.
- **User** is everyone who works with the records (the old admin and HR accounts).
- **Viewer** sees the Overview totals only, never named people or records.

**Teams** (`teams`, `team_members`) only decide who gets reminder emails; they grant
nothing. Users & settings → Reminder emails picks the team for employee items (employee
certificates, work passes, passports; "HR" after the upgrade) and for company items
(company certificates, equipment inspections; "Administrative"). With no team, every
active tenant admin and user gets them. Viewers never do, even in a team.

There is one sign-in page (`/login`). The sidebar shows what the role allows:
- **HR** contains Employees, Office staff work passes, Worker work passes, Passports,
  Office staff certificates, Worker certificates, and Renewals (employee certificates,
  work passes, passports).
- **Administrative** contains All certificates, Company certificates, Certification types,
  Projects & sites, Equipment / Machine, and Renewals (company certificates, equipment
  inspections). An employee can be assigned to several projects at once.
- **Procurement** contains Architectural, Structural, Mechanical, and Electrical. Each is a
  purchase register (request → approved → ordered → delivered). Totals are in S$; an item
  is flagged late when it's still open after its required-by date.
- **Users & settings** (`/settings`, tenant admins; the old `/it/*` URLs redirect here):
  accounts (invite, role, teams, deactivate, reset link, reset 2FA, delete), roles,
  teams, two-factor policy, reminder routing, and the audit log.

Reminders are sent 60, 30 and 7 days before expiry and on expiry (only the most urgent
step that applies, so a missed day doesn't send an out-of-date one). Equipment, work
passes and passports are renewed by updating their date; the reminder log is keyed by
expiry date, so a renewal starts a fresh round of reminders. Employee and company
certificates are renewed with **Renew**: that adds a new record and marks the old one as
replaced (`replaced_by_id`). Replaced certificates stay as history (with their file) on the
employee profile and under the "Renewed" filter, but don't count anywhere: Overview,
Renewals, site non-compliance and reminders. Deleting a renewal makes the old one current
again.

### Security

- **Passwords:** Argon2id. Older bcrypt hashes still work and are replaced at the next
  sign-in. New passwords need 12+ characters. IT never sets passwords: new accounts get an
  emailed invite (72 hours, single use) and anyone can use **Forgot password** (a 30-minute,
  single-use link; the answer is the same whether or not the account exists). Links are
  stored only as hashes.
- **Two-factor sign-in (TOTP):** always on for tenant admins; for users and viewers it's
  optional unless a tenant admin sets it to required (Users & settings). Anyone can turn it on under Account security (the
  shield icon by the sign-out button). Each code works once, and setup gives 10 single-use
  recovery codes. Secrets are encrypted with `MFA_ENCRYPTION_KEY`. A half-finished sign-in
  lasts 5 minutes and allows 5 wrong codes. IT can **Reset 2FA**; if every IT account is
  locked out, run `npm run reset-2fa -- email`.
- **Lockout:** 5 wrong passwords or codes in a row lock that account for 15 minutes,
  doubling each time up to 24 hours. A locked account gets the same answer as a wrong
  password; the owner gets an email, and a password reset clears the lock.
- **CSRF:** requests that change data must come from the app's own origin.
- **NRIC/FIN:** encrypted with `PII_ENCRYPTION_KEY` (AES-GCM) and validated (format, plus
  the checksum for S/T/F/G). Every response and Excel export shows it masked
  (`*****567D`); the eye icon shows the full value, and each reveal is in the audit log.
- **Audit log:** every change and sign-in event is written in the same transaction as the
  change. The app's database role can't update or delete it.
- **Sign-in rate limit** (nginx): 10 attempts a minute per IP, with bursts of 5 allowed,
  on the sign-in, 2FA and emailed-link endpoints. Past that, the endpoints return 429.
- **Security headers** (nginx, `frontend/nginx-security-headers.conf`): `nosniff`,
  `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, plus a
  Content-Security-Policy on the app's pages. The CSP is left off `/api` file downloads
  so the browser's PDF viewer still works.

### Employee profile, passports and calendar

- **Profile** (`/hr/employees/:id`, opened by clicking a name): details, sites, work pass
  (NRIC/FIN, work permit), passport, and every certificate. **Print / Save as PDF** uses the browser's print, which
  hides the sidebar and buttons.
- **Passports** (HR → Passports): number, nationality, issue and expiry dates. Expiry goes
  through the same rules (Renewals, Overview, reminder emails) as work passes.
- **Calendar** (`/calendar`): a month view of every expiry, inspection, and open
  procurement required-by date, filterable by type. Click a day to list its items.

### Excel import

**Import** on HR → Employees, the certificate tabs, and Administrative → Equipment /
Machine:
1. **Download template** gives the correct columns, an example row, and a "How to fill"
   sheet.
2. Upload the filled `.xlsx` and preview it.
3. Import. If any row has a problem, **nothing** is imported and the errors list the
   spreadsheet row numbers.

How rows are matched:
- Dates can be `YYYY-MM-DD`, `DD/MM/YYYY`, or real Excel dates.
- Choice columns (type, pass type, category) accept the labels shown in the app.
- Certificates are matched to employees and certification types **by name**. That's why
  employee names must be unique on import.
- Equipment is matched to sites **by project code**.

### Reports

Every table has row checkboxes and a **Download** button. It produces an Excel (`.xlsx`)
file of the ticked rows, or of everything currently shown (after filters) when nothing is
ticked. Workbooks are built in the browser (`frontend/src/lib/report.ts`, using
`write-excel-file`, loaded only when someone downloads). On **Projects & sites**, the
download is a project report with one sheet each for the projects, their workers,
the workers' certificates, equipment / machines, and procurement.

## API

All responses are JSON. Errors are always `{ "error": string, "details"?: [...] }`.

| Method | Path | Needs | Notes |
|---|---|---|---|
| POST | `/api/auth/login` | anyone | `{ email, password }` → user, or `{ step: "verify" }` / `{ step: "setup", qr, secret }` when 2FA applies |
| POST | `/api/auth/mfa/verify`, `/api/auth/mfa/recover` | mid sign-in | `{ code }` (6 digits, or a recovery code) → user, sets cookie |
| POST | `/api/auth/password/forgot`, `/password/reset`, `/invite/accept` | anyone | forgot: `{ email }` → 204 always; reset/accept: `{ token, password }` |
| GET/POST | `/api/auth/mfa`, `/mfa/setup`, `/mfa/enable`, `/mfa/recovery-codes`, `/mfa/disable` | signed in | your own 2FA |
| GET/PATCH | `/api/settings` | `settings.manage` | `{ mfaPolicy, employeeTeamId, companyTeamId }` (team id or null = everyone) |
| GET/POST, PATCH/DELETE | `/api/teams[/:id]` | `users.manage` | `{ name }`; includes `memberCount` |
| POST | `/api/auth/logout` | anyone | 204 |
| GET | `/api/auth/me` | signed in | current user, 401 if signed out/deactivated |
| GET | `/api/users` | `users.manage` | includes `role`, `teamIds`, `status` (invited, active or suspended) |
| PATCH/DELETE | `/api/users/:id` | `users.manage` | PATCH: name, email, role (`tenant_admin`, `user`, `viewer`), teamIds; a role change signs them out |
| POST | `/api/users` | `users.manage` | `{ name, email, role, teamIds? }` → invited account, emails the invite |
| POST | `/api/users/:id/activate`, `/deactivate`, `/send-password-reset`, `/resend-invite`, `/reset-2fa` | `users.manage` | deactivate and reset-2fa end the user's sessions |
| GET | `/api/audit-logs` | `audit.read` | `?q=&action=<prefix>&limit=&offset=` → `{ entries, total }` |
| GET/POST | `/api/procurement` | `procurement.read` / `.write` | `?category=architectural\|structural\|mechanical\|electrical`; items include `total`, `late` |
| PATCH/DELETE | `/api/procurement/:id` | `procurement.write` | status → `delivered` records today's date if none given |
| GET | `/api/procurement/summary` | `dashboard.read` | `{ open, late, openValue }` for the Overview |
| GET | `/api/employees/:id` | `employees.read` | one employee (profile page) |
| GET | `/api/employees/:id/nric` | `employees.read_sensitive` | the full NRIC/FIN; audited |
| POST | `/api/employees/import`, `/api/employee-certificates/import`, `/api/equipment/import` | the module's write permission | `{ rows: [...] }`, max 2000; all-or-nothing |
| GET/POST | `/api/employees` | `employees.read` / `.write` | `?type=office_staff\|worker`; includes `projects`, work pass, passport |
| PATCH/DELETE | `/api/employees/:id` | `employees.write` | delete cascades to certificate records |
| GET/POST | `/api/employee-certificates` | `records.read` / `.write` | `?employeeType=`; POST is multipart (`file` optional) |
| DELETE | `/api/employee-certificates/:id` | `records.write` | |
| POST | `/api/employee-certificates/:id/renew`, `/api/company-certificates/:id/renew` | `records.write` | multipart `issueDate` (after the current one), optional `file`, `customValidityMonths` → the new record; the old one gets `replacedById` |
| GET | `/api/employee-certificates/:id/file` | `documents.read` | download the uploaded file |
| GET | `/api/certification-types` | `records.read` | |
| POST/PATCH/DELETE | `/api/certification-types[/:id]` | `compliance_types.manage` | delete cascades to certificate records |
| GET/POST, DELETE | `/api/company-certificates[/:id]` | `records.read` / `.write` | POST is multipart |
| GET | `/api/company-certificates/:id/file` | `documents.read` | |
| GET | `/api/projects` | `records.read` | with headcount, non-compliant workers, equipment counts |
| POST/PATCH/DELETE | `/api/projects[/:id]` | `units.manage` | delete unassigns employees/equipment |
| POST, DELETE | `/api/projects/:id/employees[/:employeeId]` | `units.manage` | assign / remove a worker; POST body `{ employeeId }` |
| GET/POST, PATCH/DELETE | `/api/equipment[/:id]` | `assets.read` / `.write` | POST/PATCH multipart (inspection certificate `file`) |
| GET | `/api/equipment/:id/file` | `documents.read` | |
| GET | `/api/compliance/summary` | `dashboard.read` | Overview totals; named items only for kinds you can see |
| GET | `/api/compliance/items` | `records.read` | `?within=<days>&kinds=a,b` |
| GET | `/api/notifications/log` | `records.read` | reminders sent |
| GET | `/api/health` | anyone | liveness check |

Create returns 201, delete returns 204, and an unknown id returns 404. A certificate's
`expiryDate` and `status` are computed on the server and never accepted from the client.

## Database

Every schema change goes through Drizzle migrations in `backend/src/db/migrations`.
Edit `backend/src/db/schema/*`, run `npm run db:generate`, review the SQL, and commit it.
Containers apply pending migrations on start. Never change the production schema by hand.
