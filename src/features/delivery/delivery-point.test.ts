import { describe, expect, it } from "vitest";
import { formatPointDays, formatPointLabel, formatPointSchedule, formatPointTime } from "@/features/delivery/delivery-point";

describe("formatPointTime", () => {
  it.each([["09:30:00", "9:30 a. m."], ["12:00:00", "12:00 p. m."], ["00:15:00", "12:15 a. m."], ["19:00:00", "7:00 p. m."]])(
    "%s → %s",
    (value, expected) => expect(formatPointTime(value)).toBe(expected),
  );
});

describe("formatPointDays", () => {
  it("lists Monday first and joins the last day with y", () => {
    expect(formatPointDays([0, 5, 1, 3])).toBe("Lun, Mié, Vie y Dom");
  });

  it("says a single day or every day plainly", () => {
    expect(formatPointDays([6])).toBe("Sáb");
    expect(formatPointDays([0, 1, 2, 3, 4, 5, 6])).toBe("Todos los días");
  });
});

describe("formatPointLabel", () => {
  const point = { name: "Galerías Monterrey", municipality: "Monterrey", days: [1, 3], starts_at: "16:00:00", ends_at: "19:00:00" };

  it("gives place, municipality, days and hours in one line", () => {
    expect(formatPointLabel(point)).toBe("Galerías Monterrey (Monterrey) · Lun y Mié, 4:00 p. m. a 7:00 p. m.");
  });

  it("keeps only the name for an old fixed point with no schedule", () => {
    expect(formatPointLabel({ name: "Estación Padre Mier", municipality: null, days: null, starts_at: null, ends_at: null })).toBe("Estación Padre Mier");
    expect(formatPointSchedule({ days: null, starts_at: null, ends_at: null })).toBe("");
  });
});
