export function parseGermanCetToIso(dateStr: string, timeStr: string): string | null {
  const dTrim = dateStr.trim();
  if (!dTrim) return null;

  let day = 0;
  let month = 0;
  let year = 0;

  const dmyMatch = dTrim.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  const ymdMatch = dTrim.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);

  if (dmyMatch) {
    day = Number(dmyMatch[1]);
    month = Number(dmyMatch[2]);
    year = Number(dmyMatch[3]);
  } else if (ymdMatch) {
    year = Number(ymdMatch[1]);
    month = Number(ymdMatch[2]);
    day = Number(ymdMatch[3]);
  } else {
    throw new Error("Date must use DD.MM.YYYY, DD/MM/YYYY, or YYYY-MM-DD format");
  }

  const tTrim = timeStr.trim() || "23:59";
  const tMatch = tTrim.match(/^(\d{1,2}):(\d{2})$/);
  if (!tMatch) {
    throw new Error("Time must use HH:mm format (e.g. 18:00)");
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

export function isoToGermanCetFields(iso: string): { date: string; time: string } {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(iso));

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const hour = get("hour") === "24" ? "00" : get("hour");
  return {
    date: `${get("day")}.${get("month")}.${get("year")}`,
    time: `${hour}:${get("minute")}`,
  };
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