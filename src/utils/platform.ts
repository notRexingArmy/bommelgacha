export const GITHUB_RELEASES_URL = "https://github.com/notRexingArmy/bommelgacha/releases/latest";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function isAndroidRuntime(): boolean {
  if (typeof navigator === "undefined") return false;
  return /android/i.test(navigator.userAgent);
}

export function isMobilePlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  return /android|iphone|ipad|ipod/i.test(navigator.userAgent);
}

export function isTauriMobile(): boolean {
  return isTauriRuntime() && isMobilePlatform();
}

export function isTauriDesktop(): boolean {
  return isTauriRuntime() && !isMobilePlatform();
}

export function compareSemver(a: string, b: string): number {
  const cleanA = a.replace(/^[vV]/, "").split("-")[0].split(".").map((n) => Number(n) || 0);
  const cleanB = b.replace(/^[vV]/, "").split("-")[0].split(".").map((n) => Number(n) || 0);
  const len = Math.max(cleanA.length, cleanB.length);
  for (let i = 0; i < len; i++) {
    const diff = (cleanA[i] ?? 0) - (cleanB[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

export function lockPortraitOrientation(): void {
  if (!isMobilePlatform()) return;
  try {
    const orientation = (
      screen as Screen & { orientation?: { lock?: (mode: string) => Promise<void> } }
    ).orientation;
    if (orientation?.lock) {
      void orientation.lock("portrait").catch(() => {});
    }
  } catch {
  }
}
