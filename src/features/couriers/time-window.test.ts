import { describe, expect, it } from "vitest";
import { composeTimeWindow, parseTimeWindow } from "@/features/couriers/time-window";

describe("courier time window", () => {
  it("writes the hours the way the sellers' points do", () => {
    expect(composeTimeWindow("17:00", "21:30")).toBe("5:00 p. m. a 9:30 p. m.");
    expect(composeTimeWindow("09:00", "12:00")).toBe("9:00 a. m. a 12:00 p. m.");
  });

  it("reads back what it wrote, midnight and noon included", () => {
    for (const [startsAt, endsAt] of [["17:00", "21:30"], ["00:15", "12:00"], ["09:05", "23:59"]] as const) {
      expect(parseTimeWindow(composeTimeWindow(startsAt, endsAt))).toEqual({ startsAt, endsAt });
    }
  });

  it("gives null for an old free-typed value", () => {
    expect(parseTimeWindow("5:00 a 9:00 PM")).toBeNull();
  });
});
