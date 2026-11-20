# Release: reminders at 60, 30 and 7 days

Migration `0018_sixty_day_reminders` (adds `60_day` to the `notification_type` enum). No new
settings, nobody is signed out.

## What changes

- Reminders go out **60, 30 and 7 days** before a date, and on the day. The 14-day reminder is
  gone; 60 days leaves time for MOM work passes, passports and course bookings.
- Only the **most urgent** step that applies is sent. A missed day, or this new step, never
  sends "expires in 60 days" for something that expires sooner.
- Right after deploying, items 31 to 60 days away get their first (60-day) reminder at the
  next daily run. Items already inside 30 days get nothing new until their next step (7 days,
  then expiry).
- Old 14-day reminders stay in the Reminder log.

## Deploy

Same as every release with a migration (rehearse, then `./scripts/deploy.sh`).

## Rollback

```sh
docker compose stop backend
docker compose run --rm migrate npx tsx scripts/rollback/0018_sixty_day_reminders.ts
./scripts/deploy.sh <previous-sha>
```

It removes the 60-day entries from the Reminder log and rebuilds the enum without `60_day`.
