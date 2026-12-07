export interface FormattedAppError {
  code: string;
  titleDe: string;
  titleEn: string;
  detail: string;
}

function extractRawMessage(error: unknown): { message: string; pgCode?: string; status?: number } {
  if (!error) return { message: "" };
  if (typeof error === "string") return { message: error };
  if (typeof error === "object") {
    const rec = error as Record<string, unknown>;
    const msg = typeof rec.message === "string" ? rec.message : String(error);
    const pgCode = typeof rec.code === "string" ? rec.code : undefined;
    const status = typeof rec.status === "number" ? rec.status : undefined;
    return { message: msg, pgCode, status };
  }
  return { message: String(error) };
}

export function formatAppError(error: unknown, context = "LOAD_FAILED"): FormattedAppError {
  const { message, pgCode, status } = extractRawMessage(error);
  const lower = message.toLowerCase();

  if (
    pgCode === "57014" ||
    lower.includes("timeout") ||
    lower.includes("timed out") ||
    lower.includes("aborterror") ||
    lower.includes("statement timeout")
  ) {
    return {
      code: "ERR_DB_TIMEOUT",
      titleDe: "Datenbank-Zeitüberschreitung",
      titleEn: "Database Request Timed Out",
      detail: message || "The database took too long to respond.",
    };
  }

  if (
    (typeof navigator !== "undefined" && !navigator.onLine) ||
    lower.includes("failed to fetch") ||
    lower.includes("networkerror") ||
    lower.includes("network request failed") ||
    lower.includes("load failed")
  ) {
    return {
      code: "ERR_NETWORK_OFFLINE",
      titleDe: "Netzwerkverbindung fehlgeschlagen",
      titleEn: "Network Connection Failed",
      detail: message || "Could not reach the server. Check your internet connection.",
    };
  }

  if (
    pgCode === "PGRST301" ||
    status === 401 ||
    lower.includes("jwt") ||
    lower.includes("unauthorized")
  ) {
    return {
      code: "ERR_AUTH_SESSION",
      titleDe: "Sitzung abgelaufen oder ungültig",
      titleEn: "Session Expired or Unauthorized",
      detail: message || "Please sign in again or retry.",
    };
  }

  if (pgCode === "42501" || status === 403 || lower.includes("forbidden") || lower.includes("permission denied")) {
    return {
      code: "ERR_DB_PERMISSION",
      titleDe: "Zugriff verweigert",
      titleEn: "Permission Denied",
      detail: message || "Insufficient database permissions.",
    };
  }

  if (
    pgCode === "42703" ||
    pgCode === "42P01" ||
    pgCode === "PGRST204" ||
    pgCode === "PGRST202" ||
    lower.includes("does not exist") ||
    lower.includes("schema cache")
  ) {
    return {
      code: pgCode ? `ERR_DB_SCHEMA_${pgCode}` : "ERR_DB_SCHEMA",
      titleDe: "Datenbank-Schema-Fehler",
      titleEn: "Database Schema Mismatch",
      detail: message || "A required table or column is missing.",
    };
  }

  if (status === 429 || lower.includes("rate limit") || lower.includes("too many requests")) {
    return {
      code: "ERR_DB_RATE_LIMIT",
      titleDe: "Zu viele Anfragen",
      titleEn: "Too Many Requests",
      detail: message || "Please wait a moment and try again.",
    };
  }

  if (
    pgCode === "PGRST000" ||
    (typeof status === "number" && status >= 500) ||
    lower.includes("service unavailable") ||
    lower.includes("bad gateway")
  ) {
    return {
      code: status ? `ERR_DB_HTTP_${status}` : "ERR_DB_UNAVAILABLE",
      titleDe: "Datenbank vorübergehend nicht erreichbar",
      titleEn: "Database Temporarily Unavailable",
      detail: message || "The server is temporarily unavailable.",
    };
  }

  if (pgCode) {
    return {
      code: `ERR_PG_${pgCode.toUpperCase()}`,
      titleDe: "Datenbankfehler beim Laden",
      titleEn: "Database Load Error",
      detail: message || "Database returned an error.",
    };
  }

  return {
    code: `ERR_${context.replace(/[^A-Za-z0-9_]/g, "_").toUpperCase()}`,
    titleDe: "Daten konnten nicht geladen werden",
    titleEn: "Failed to Load Data",
    detail: message || "An unexpected error occurred.",
  };
}
