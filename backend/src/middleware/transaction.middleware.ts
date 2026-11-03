import type { NextFunction, Request, Response } from "express";
import { inTransaction } from "../db";

class RolledBack extends Error {}

// Runs the rest of the request in one transaction, so a change and its audit entry
// are saved together or not at all. The response is held until the transaction
// commits, so the browser's next request always sees what this one wrote.
// 4xx responses commit (failed sign-ins and lockouts must be kept); 5xx roll back
export function requestTransaction(req: Request, res: Response, next: NextFunction) {
  const end = res.end.bind(res) as (...args: unknown[]) => Response;
  let endArgs: unknown[] = [];
  let responded!: () => void;
  const done = new Promise<void>((resolve) => (responded = resolve));
  res.end = ((...args: unknown[]) => {
    endArgs = args;
    responded();
    return res;
  }) as Response["end"];

  inTransaction(async () => {
    next();
    await done;
    if (res.statusCode >= 500) throw new RolledBack();
  })
    .then(() => end(...endArgs))
    .catch((err) => {
      if (err instanceof RolledBack) return end(...endArgs);
      // BEGIN or COMMIT failed: nothing was saved, so don't report success
      console.error(`[tx] ${req.method} ${req.originalUrl}`, err);
      res.end = end as Response["end"];
      if (res.headersSent) return end();
      res.removeHeader("Content-Length");
      res.removeHeader("ETag");
      res.status(500).json({ error: "Internal server error" });
    });
}
