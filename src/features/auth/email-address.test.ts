import { describe, expect, it } from "vitest";
import { normalizeEmail } from "@/features/auth/email-address";

describe("normalizeEmail", () => {
  it("trims and lowercases so one inbox is one account", () => {
    expect(normalizeEmail("  Ana.Lopez@Gmail.COM ")).toBe("ana.lopez@gmail.com");
  });

  it.each(["", "ana", "ana@", "ana@gmail", "@gmail.com", "ana lopez@gmail.com", "ana@gmail.c"])(
    "rejects a mistyped email: %s",
    (email) => expect(normalizeEmail(email)).toBeNull(),
  );
});
