import "dotenv/config";
import { refreshAllStatuses } from "../src/lib/services/expiry-check.service";
import { runExpiryNotificationScan } from "../src/lib/services/notification.service";

async function main() {
  await refreshAllStatuses();
  const result = await runExpiryNotificationScan();
  console.log(`Scanned ${result.scanned} records, sent ${result.sent} notifications.`);
  process.exit(0);
}

main().catch((err) => {
  console.error("Scan failed:", err);
  process.exit(1);
});
