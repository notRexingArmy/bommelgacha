export function parseGermanCetToIso(dateStr: string, timeStr: string): string | null {
  const dTrim = dateStr.trim();
  if (!dTrim) return null;
  const dMatch = dTrim.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!dMatch) {
    throw new Error("Date must use DD/MM/YYYY format");
  }
  const day = Number(dMatch[1]);
  const month = Number(dMatch[2]);
  const year = Number(dMatch[3]);

  const tTrim = timeStr.trim() || "23:59";
  const tMatch = tTrim.match(/^(\d{2}):(\d{2})$/);
  if (!tMatch) {
    throw new Error("Time must use HH:mm format (e.g. 23:59)");
  }
  const hour = Number(tMatch[1]);
  const minute = Number(tMatch[2]);

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) {
    throw new Error("Invalid calendar date or time");
  }

  const approxUtc = Date.UTC(year, month - 1, day, hour, minute);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(approxUtc));

  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const berlinAsUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"));
  const offsetMs = berlinAsUtc - approxUtc;

  return new Date(approxUtc - offsetMs).toISOString();
}

export function formatGermanCet(iso: string): string {
  return new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}