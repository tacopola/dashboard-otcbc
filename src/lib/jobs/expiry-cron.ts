import cron from "node-cron";
import { refreshAllStatuses } from "@/lib/services/expiry-check.service";
import { runExpiryNotificationScan } from "@/lib/services/notification.service";

const schedule = process.env.EXPIRY_CHECK_CRON || "0 8 * * *"; // default 8:00 AM daily
const timezone = process.env.EXPIRY_CHECK_TZ || "Asia/Singapore";

export function startExpiryCron() {
  cron.schedule(
    schedule,
    async () => {
      console.log(`[expiry-cron] Running scan at ${new Date().toISOString()}`);
      try {
        await refreshAllStatuses();
        const result = await runExpiryNotificationScan();
        console.log(
          `[expiry-cron] Scanned ${result.scanned} records, sent ${result.sent} notifications.`
        );
      } catch (err) {
        console.error("[expiry-cron] Failed:", err);
      }
    },
    { timezone }
  );

  console.log(`[expiry-cron] Scheduled with cron expression "${schedule}" (${timezone})`);
}
