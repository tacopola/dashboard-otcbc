// Route lint: every route declares a permission, or is explicitly marked public.
// A new route without either fails here
import { describe, expect, it } from "vitest";
import { MODULES, PUBLIC_MODULES } from "../src/app";
import { PERMISSIONS } from "../src/lib/permissions";
import { routeTable } from "./route-table";

describe("routes", () => {
  const signedIn = routeTable(MODULES);
  const publicRoutes = routeTable(PUBLIC_MODULES);

  it("finds the routes", () => {
    expect(signedIn.length).toBeGreaterThan(45);
    expect(publicRoutes.length).toBeGreaterThan(10);
  });

  it("every signed-in route declares a known permission", () => {
    const missing = signedIn.filter((r) => !r.permission).map((r) => `${r.method} ${r.path}`);
    expect(missing).toEqual([]);
    for (const r of signedIn) expect(PERMISSIONS).toContain(r.permission);
  });

  it("every route before sign-in is marked public", () => {
    const unmarked = publicRoutes.filter((r) => !r.publicRoute).map((r) => `${r.method} ${r.path}`);
    expect(unmarked).toEqual([]);
  });
});
