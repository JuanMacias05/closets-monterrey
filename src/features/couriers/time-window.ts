import { formatPointTime } from "@/features/delivery/delivery-point";

// The courier's hours (couriers.time_window, text). Typed freely until 2026-11-29 ("5:00 a 9:00
// PM"); now picked with two time fields and saved in the same words the sellers' points use
// ("5:00 p. m. a 9:00 p. m."), so buyers read one format everywhere.

// "17:00", "21:00" → "5:00 p. m. a 9:00 p. m.".
export function composeTimeWindow(startsAt: string, endsAt: string) {
  return `${formatPointTime(startsAt)} a ${formatPointTime(endsAt)}`;
}

function to24h(hour: number, minute: string, suffix: string) {
  const pm = suffix.startsWith("p");
  const hour24 = (hour % 12) + (pm ? 12 : 0);
  return `${String(hour24).padStart(2, "0")}:${minute}`;
}

// Back to the two fields: only what composeTimeWindow wrote. A free-typed old value gives null,
// and the form shows it until she picks new hours.
export function parseTimeWindow(value: string): { startsAt: string; endsAt: string } | null {
  const match = value.match(/^(\d{1,2}):(\d{2}) ([ap])\. m\. a (\d{1,2}):(\d{2}) ([ap])\. m\.$/);
  if (!match) return null;
  const [, startHour, startMinute, startSuffix, endHour, endMinute, endSuffix] = match;
  return { startsAt: to24h(Number(startHour), startMinute!, startSuffix!), endsAt: to24h(Number(endHour), endMinute!, endSuffix!) };
}
