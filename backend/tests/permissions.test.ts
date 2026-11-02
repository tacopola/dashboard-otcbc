// frontend/src/lib/permissions.ts is a copy of src/lib/permissions.ts (the two
// projects don't share code). This fails if they drift apart
import { describe, expect, it } from "vitest";
import * as backend from "../src/lib/permissions";
import * as frontend from "../../frontend/src/lib/permissions";

describe("permissions", () => {
  it("are the same in the backend and the frontend", () => {
    expect(frontend.PERMISSIONS).toEqual(backend.PERMISSIONS);
    expect(frontend.ROLE_KEYS).toEqual(backend.ROLE_KEYS);
    expect(frontend.SYSTEM_ROLES).toEqual(backend.SYSTEM_ROLES);
  });
});
