# Release: roles, permissions and teams

Migration `0016_roles_and_teams`. It needs the auth hardening release (`0015`) first. If
both go out together, one rehearsal covers both, and only `auth-hardening.md`'s settings
are new.

## What changes for users

- **Roles replace admin / HR / IT:**

  | Before | After |
  |---|---|
  | IT | **Tenant admin** |
  | admin | **User** + team "Administrative" |
  | HR | **User** + team "HR" |

  There's also a new **Viewer** role (Overview totals and their Excel export only). No
  existing account becomes a viewer.
- **IT gains the main app.** The IT portal is now **Users & settings** in the sidebar.
  Old `/it/...` bookmarks redirect there.
- **Only IT (tenant admins) can create, edit or delete certification types.** Admin and
  HR accounts can still see and use them.
- **Reminder emails follow teams.**
  - HR gets employee certificates, work passes and passports.
  - Administrative gets company certificates and equipment inspections.
  - HR accounts no longer get company and equipment reminders, and admin accounts no
    longer get employee ones.
  - Change this under Users & settings → Reminder emails.
- **Admin and HR see the same pages** (the "temporary combined view" is now the rule).
  Who does what is decided by teams, for reminders only.
- **Nobody is signed out** by this migration. Changing someone's role later signs them out.

## Deploy

1. Merge and wait for CI.
2. On the server, rehearse:
   ```sh
   git pull
   ./scripts/backup.sh
   ./scripts/rehearse-migration.sh backups/manual/<newest>.sql.gz <sha>
   ```
   It prints each old role → new role [teams] with a count. Check every IT account became
   `tenant_admin`, and admin / HR became `user` with their team.
3. Deploy:
   ```sh
   ./scripts/deploy.sh <sha>
   ```
4. Sign in as IT and open Users & settings. Check the roles, the teams and the reminder
   routing.

## Rollback

```sh
docker compose stop backend
docker compose run --rm migrate npx tsx scripts/rollback/0016_roles_and_teams.ts
./scripts/deploy.sh <previous-sha>
```

Roles go back to `users.role`:

| Role | Becomes |
|---|---|
| Tenant admin | `it` |
| User in the HR team | `hr` |
| Any other User | `admin` |
| Viewer | deactivated (there was no viewer before) |

Teams and the reminder routing are dropped. To roll back the auth hardening too, run its
rollback next (see `auth-hardening.md`).

## Later release (contract)

Drop `users.role` and the `role` enum, once nothing needs to roll back past this release.
