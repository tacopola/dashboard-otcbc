import { describe, expect, it } from "vitest";
import { tierDueForDays } from "./notification.service";

describe("tierDueForDays", () => {
  it("returns the most urgent reminder step reached", () => {
    expect(tierDueForDays(61)).toBeNull();
    expect(tierDueForDays(60)).toBe("60_day");
    expect(tierDueForDays(31)).toBe("60_day");
    expect(tierDueForDays(30)).toBe("30_day");
    expect(tierDueForDays(8)).toBe("30_day");
    expect(tierDueForDays(7)).toBe("7_day");
    expect(tierDueForDays(1)).toBe("7_day");
    expect(tierDueForDays(0)).toBe("expired");
    expect(tierDueForDays(-5)).toBe("expired");
  });
});
