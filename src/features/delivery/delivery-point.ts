import { WEEKDAYS_SHORT } from "@/features/couriers/constants";

// A seller's own delivery point (20261129000200): where, in which municipality, which days and
// hours. Days follow the couriers' convention, 0 = domingo ... 6 = sábado.
export type DeliveryPointDetails = {
  name: string;
  municipality: string | null;
  days: number[] | null;
  starts_at: string | null;
  ends_at: string | null;
};

// "16:00:00" → "4:00 p. m.". Postgres returns `time` as HH:MM:SS.
export function formatPointTime(value: string) {
  const [hourText = "0", minuteText = "00"] = value.split(":");
  const hour = Number(hourText);
  const suffix = hour < 12 ? "a. m." : "p. m.";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${minuteText.padStart(2, "0")} ${suffix}`;
}

// Monday first, the way people say a week here: "Lun, Mié y Vie"; every day is "Todos los días".
export function formatPointDays(days: readonly number[]) {
  const ordered = [...new Set(days)].filter((day) => day >= 0 && day <= 6).toSorted((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  if (ordered.length === 7) return "Todos los días";
  const names = ordered.map((day) => WEEKDAYS_SHORT[day]!);
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} y ${names.at(-1)}`;
}

// "Lun, Mié y Vie, 4:00 p. m. a 7:00 p. m." or "" for the old fixed points, which had no schedule.
export function formatPointSchedule(point: Pick<DeliveryPointDetails, "days" | "starts_at" | "ends_at">) {
  if (!point.days?.length || !point.starts_at || !point.ends_at) return "";
  return `${formatPointDays(point.days)}, ${formatPointTime(point.starts_at)} a ${formatPointTime(point.ends_at)}`;
}

// One line for a buyer: "Galerías Monterrey (Monterrey) · Lun y Mié, 4:00 p. m. a 7:00 p. m.".
export function formatPointLabel(point: DeliveryPointDetails) {
  const place = point.municipality ? `${point.name} (${point.municipality})` : point.name;
  const schedule = formatPointSchedule(point);
  return schedule ? `${place} · ${schedule}` : place;
}
