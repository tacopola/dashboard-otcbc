export async function register() {
  // Only the Node.js server runtime has a persistent process to hang a timer
  // off of — this hook also fires for the Edge runtime, which doesn't.
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startExpiryCron } = await import("@/lib/jobs/expiry-cron");
    startExpiryCron();
  }
}
