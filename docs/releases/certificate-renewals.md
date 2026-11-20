# Release: certificate renewals

Migration `0017_certificate_renewals` (adds `replaced_by_id` to `employee_certifications`
and `company_certificates`). No data changes, no new settings, nobody is signed out.

## What changes for users

- Employee and company certificates get a **Renew** button. Enter the new issue date and,
  optionally, upload the new certificate. The expiry is worked out as before.
- The old certificate is kept as history:
  - On the employee profile and in the certificate list, it's greyed out as "Renewed".
  - On Company certificates, it's under the **Renewed (history)** filter.
  - It no longer counts on the Overview, in Renewals or in a site's non-compliant workers,
    and it gets no more reminders.
- The renewal gets its own reminders when its time comes.
- To undo a renewal, delete the new certificate. The old one becomes current again.

**Certificates renewed before this release:** if someone added a new certificate and kept
the old expired one, the old one still shows as expired. Delete it, or keep it and use
Renew next time.

## Deploy

Same as every release with a migration:

```sh
git pull
./scripts/backup.sh
./scripts/rehearse-migration.sh backups/manual/<newest>.sql.gz <sha>
./scripts/deploy.sh <sha>
```

If 0015 and 0016 aren't deployed yet, the same rehearsal covers all three.

## Rollback

```sh
docker compose stop backend
docker compose run --rm migrate npx tsx scripts/rollback/0017_certificate_renewals.ts
./scripts/deploy.sh <previous-sha>
```

Renewed certificates then count again (both the old and the new record), so the old one
shows as expired until someone deletes it.
