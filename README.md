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
cp .env.example .env               # set JWT_SECRET; DATABASE_URL points at local Postgres
docker compose up -d postgres      # (from the repo root) or use any Postgres
npm install
npm run db:migrate
npm run db:seed                    # optional sample certification types
npm run create-admin -- "Full Name" you@company.com 'StrongPassword123!'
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
| `npm run db:migrate` | Apply pending migrations (also runs on container start) |
| `npm run create-admin` / `db:seed` | First admin account / sample certification types |
| `npm run check-expiry` | Run the daily status refresh + reminder scan once, now |

**Frontend** (`cd frontend`): `npm run dev`, `build` (writes `dist/`), `typecheck`, `lint`.

**Production:** copy `backend/.env.example` to `backend/.env` and fill it in. Optionally copy
`.env.example` to `.env` at the repo root to set the Postgres credentials. Then run
`docker compose up -d --build`.

**Tests:** unit tests always run. The API integration tests in `backend/tests/` run only
when `TEST_DATABASE_URL` points at a **disposable, migrated** database. They create and
remove their own rows, and the reminder test marks due reminders as sent for every
record in that database. Never point it at production.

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
│   │   ├── auth/                    login, logout, current user
│   │   ├── users/                   admin/HR login accounts (admin only)
│   │   ├── employees/               people tracked for compliance
│   │   ├── certification-types/     the catalog (table: certifications)
│   │   ├── employee-certificates/   certificate records per employee (+ file uploads)
│   │   ├── company-certificates/    certificates held by the company (+ file uploads)
│   │   └── notifications/           daily cron, reminder scan, email template (no routes)
│   ├── middleware/   auth (authenticate, requireRole), upload, error
│   ├── config/env.ts all environment variables, validated at startup
│   ├── db/           Drizzle client, schema/ (one file per table), migrations/
│   ├── lib/          errors, session (JWT), uploads, cert-expiry rules, validation helpers
│   ├── app.ts        Express app: middleware + route registration (API only)
│   └── server.ts     listen + start the cron
├── scripts/          migrate, seed, create-admin, check-expiry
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

### Auth

The session is a JWT in an httpOnly `token` cookie (SameSite=Lax, 7 days). The cookie
name, payload, and lifetime are the same as in the earlier Next.js version, so existing
sessions stay valid. `authenticate` guards every route except `/api/auth/*`. Each module
declares its role rules in its routes file with `requireRole(...)`:

| | admin | hr |
|---|---|---|
| View certificates, employees, types | ✓ | ✓ |
| Edit employees, certification types | ✓ | ✓ |
| Add/delete employee & company certificate records | ✓ | |
| Manage user accounts | ✓ | |

## API

All responses are JSON. Errors are always `{ "error": string, "details"?: [...] }`.

| Method | Path | Notes |
|---|---|---|
| POST | `/api/auth/login` | `{ email, password }` → user, sets cookie |
| POST | `/api/auth/logout` | 204 |
| GET | `/api/auth/me` | current user, 401 if signed out |
| GET/POST | `/api/users` | admin only |
| PATCH/DELETE | `/api/users/:id` | blank `password` on PATCH keeps the current one |
| GET/POST | `/api/employees` | `?type=office_staff\|worker` |
| PATCH/DELETE | `/api/employees/:id` | delete cascades to certificate records |
| GET/POST | `/api/certification-types` | |
| PATCH/DELETE | `/api/certification-types/:id` | delete cascades to certificate records |
| GET/POST | `/api/employee-certificates` | `?employeeType=`; POST is multipart (`file` optional) |
| DELETE | `/api/employee-certificates/:id` | |
| GET | `/api/employee-certificates/:id/file` | download the uploaded file |
| GET/POST | `/api/company-certificates` | POST is multipart (`file` optional) |
| DELETE | `/api/company-certificates/:id` | |
| GET | `/api/company-certificates/:id/file` | |
| GET | `/api/health` | liveness check |

Create returns 201, delete returns 204, and an unknown id returns 404. A certificate's
`expiryDate` and `status` are computed on the server and never accepted from the client.

## Database

Every schema change goes through Drizzle migrations in `backend/src/db/migrations`.
Edit `backend/src/db/schema/*`, run `npm run db:generate`, review the SQL, and commit it.
Containers apply pending migrations on start. Never change the production schema by hand.
