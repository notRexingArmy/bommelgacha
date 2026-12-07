import { useCallback, useEffect, useRef, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { openUrl } from "@tauri-apps/plugin-opener";
import type { Update } from "@tauri-apps/plugin-updater";
import { compareSemver, GITHUB_RELEASES_URL, isTauriDesktop, isTauriMobile } from "@/utils/platform";

export type UpdaterPhase = "checking" | "downloading" | "installing" | "error" | "ready";

export interface PendingUpdateInfo {
  version: string;
  currentVersion: string;
  isMobileDownload?: boolean;
  downloadUrl?: string;
}

const STARTUP_CHECK_TIMEOUT_MS = 3500;
const BACKGROUND_CHECK_INTERVAL_MS = 10 * 60 * 1000;
const MOBILE_CHECK_INTERVAL_MS = 15 * 60 * 1000;
const MIN_FOCUS_CHECK_GAP_MS = 60 * 1000;
const GITHUB_LATEST_RELEASE_API = "https://api.github.com/repos/notRexingArmy/bommelgacha/releases/latest";

function isTauriDesktopProd(): boolean {
  return !import.meta.env.DEV && isTauriDesktop();
}

function isTauriMobileProd(): boolean {
  return !import.meta.env.DEV && isTauriMobile();
}

export function useAppUpdater() {
  const tauriProd = isTauriDesktopProd();
  const mobileProd = isTauriMobileProd();
  const [phase, setPhase] = useState<UpdaterPhase>(tauriProd ? "checking" : "ready");
  const [activeVersion, setActiveVersion] = useState<string | null>(null);
  const [currentVersion, setCurrentVersion] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [totalBytes, setTotalBytes] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendingUpdate, setPendingUpdate] = useState<PendingUpdateInfo | null>(null);

  const mountedRef = useRef(true);
  const busyRef = useRef(false);
  const startupDoneRef = useRef(!tauriProd);
  const pendingUpdateObjRef = useRef<Update | null>(null);
  const lastBgCheckAtRef = useRef(0);

  const runInstall = useCallback(async (found: Update) => {
    busyRef.current = true;
    setPhase("downloading");
    setActiveVersion(found.version);
    setCurrentVersion(found.currentVersion);
    setError(null);
    setProgress(null);
    setDownloadedBytes(0);
    setTotalBytes(null);
    setPendingUpdate(null);

    let downloaded = 0;
    let contentLength: number | null = null;
    let lastEmitAt = 0;
    let lastPercent = -1;

    try {
      await found.download((event) => {
        if (!mountedRef.current) return;
        if (event.event === "Started") {
          contentLength =
            typeof event.data.contentLength === "number" && event.data.contentLength > 0
              ? event.data.contentLength
              : null;
          downloaded = 0;
          lastPercent = contentLength ? 0 : -1;
          lastEmitAt = performance.now();
          setTotalBytes(contentLength);
          setDownloadedBytes(0);
          setProgress(contentLength ? 0 : null);
        } else if (event.event === "Progress") {
          downloaded += event.data.chunkLength;
          const now = performance.now();
          const nextPercent =
            contentLength && contentLength > 0
              ? Math.min(100, Math.round((downloaded / contentLength) * 100))
              : null;
          if (
            now - lastEmitAt >= 60 ||
            (nextPercent !== null && nextPercent !== lastPercent)
          ) {
            lastEmitAt = now;
            if (nextPercent !== null) lastPercent = nextPercent;
            setDownloadedBytes(downloaded);
            if (nextPercent !== null) setProgress(nextPercent);
          }
        } else if (event.event === "Finished") {
          setDownloadedBytes(contentLength ?? downloaded);
          setProgress(100);
        }
      });

      if (!mountedRef.current) return;
      setPhase("installing");
      setProgress(100);

      try {
        localStorage.setItem("bommel_just_updated_version", found.version);
      } catch {
      }
      await found.install();
      const { relaunch } = await import("@tauri-apps/plugin-process");
      await relaunch();
    } catch (err) {
      await found.close().catch(() => {});
      if (!mountedRef.current) return;
      setError(err instanceof Error ? err.message : String(err));
      setPhase("error");
      busyRef.current = false;
    }
  }, []);

  const runStartupCheck = useCallback(async () => {
    if (!tauriProd || busyRef.current) return;
    if (!navigator.onLine) {
      setPhase("checking");
      return;
    }

    busyRef.current = true;
    setPhase("checking");
    setError(null);
    setProgress(null);
    setDownloadedBytes(0);
    setTotalBytes(null);

    try {
      const { check } = await import("@tauri-apps/plugin-updater");
      const found = await check({ timeout: STARTUP_CHECK_TIMEOUT_MS });
      if (!mountedRef.current) {
        await found?.close().catch(() => {});
        return;
      }
      if (found) {
        startupDoneRef.current = true;
        await runInstall(found);
        return;
      }
      startupDoneRef.current = true;
      busyRef.current = false;
      setPhase("ready");
    } catch {
      busyRef.current = false;
      if (!mountedRef.current) return;
      if (!navigator.onLine) {
        setPhase("checking");
        return;
      }
      startupDoneRef.current = true;
      setPhase("ready");
    }
  }, [tauriProd, runInstall]);

  const checkInBackground = useCallback(async (force = false): Promise<boolean> => {
    if (!tauriProd || !startupDoneRef.current || busyRef.current) return false;
    if (!navigator.onLine || pendingUpdateObjRef.current) return Boolean(pendingUpdateObjRef.current);
    const now = Date.now();
    if (!force && now - lastBgCheckAtRef.current < MIN_FOCUS_CHECK_GAP_MS) return false;
    lastBgCheckAtRef.current = now;

    try {
      const { check } = await import("@tauri-apps/plugin-updater");
      const found = await check({ timeout: STARTUP_CHECK_TIMEOUT_MS });
      if (!mountedRef.current) {
        await found?.close().catch(() => {});
        return false;
      }
      if (found) {
        pendingUpdateObjRef.current = found;
        setPendingUpdate({
          version: found.version,
          currentVersion: found.currentVersion,
        });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [tauriProd]);

  const checkMobileVersion = useCallback(async (force = false) => {
    if (!mobileProd || !navigator.onLine) return;
    const now = Date.now();
    if (!force && now - lastBgCheckAtRef.current < MIN_FOCUS_CHECK_GAP_MS) return;
    lastBgCheckAtRef.current = now;
    try {
      const running = await getVersion();
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), STARTUP_CHECK_TIMEOUT_MS);
      let latest: string | null = null;
      let apkUrl: string | undefined;
      try {
        const res = await fetch(GITHUB_LATEST_RELEASE_API, {
          headers: { Accept: "application/vnd.github+json" },
          cache: "no-store",
          signal: controller.signal,
        });
        if (res.ok) {
          const json = (await res.json()) as {
            tag_name?: string;
            assets?: Array<{ name?: string; browser_download_url?: string }>;
          };
          latest = json.tag_name?.replace(/^[vV]/, "").trim() ?? null;
          const apkAsset = (json.assets ?? []).find((a) =>
            (a.name ?? "").toLowerCase().endsWith(".apk"),
          );
          apkUrl = apkAsset?.browser_download_url;
        }
      } finally {
        window.clearTimeout(timeoutId);
      }
      if (!latest || !mountedRef.current) return;
      if (compareSemver(latest, running) > 0) {
        setPendingUpdate({
          version: latest,
          currentVersion: running,
          isMobileDownload: true,
          downloadUrl: apkUrl ?? GITHUB_RELEASES_URL,
        });
      }
    } catch {
    }
  }, [mobileProd]);

  const applyAnnouncedVersion = useCallback(
    async (announcedRaw?: string) => {
      const announced = announcedRaw?.replace(/^[vV]/, "").trim();
      if (!announced) return;
      try {
        const running = await getVersion();
        if (!mountedRef.current) return;
        if (compareSemver(announced, running) > 0) {
          setPendingUpdate((prev) => {
            if (prev && compareSemver(prev.version, announced) >= 0) return prev;
            return {
              version: announced,
              currentVersion: running,
              isMobileDownload: mobileProd,
              downloadUrl: mobileProd ? GITHUB_RELEASES_URL : undefined,
            };
          });
        }
      } catch {
      }
    },
    [mobileProd],
  );

  const installPendingUpdate = useCallback(async () => {
    if (mobileProd || pendingUpdate?.isMobileDownload) {
      const targetUrl = pendingUpdate?.downloadUrl ?? GITHUB_RELEASES_URL;
      await openUrl(targetUrl).catch(() => {
        window.open(targetUrl, "_blank", "noopener,noreferrer");
      });
      return;
    }
    if (!tauriProd || busyRef.current) return;
    const cached = pendingUpdateObjRef.current;
    pendingUpdateObjRef.current = null;
    if (cached) {
      await runInstall(cached);
      return;
    }
    try {
      const { check } = await import("@tauri-apps/plugin-updater");
      const found = await check({ timeout: STARTUP_CHECK_TIMEOUT_MS });
      if (found) {
        await runInstall(found);
        return;
      }
    } catch {
    }
    await openUrl(GITHUB_RELEASES_URL).catch(() => {
      window.open(GITHUB_RELEASES_URL, "_blank", "noopener,noreferrer");
    });
  }, [mobileProd, pendingUpdate?.isMobileDownload, pendingUpdate?.downloadUrl, tauriProd, runInstall]);

  const retryUpdate = useCallback(async () => {
    if (!tauriProd || busyRef.current) return;
    await runStartupCheck();
  }, [tauriProd, runStartupCheck]);

  useEffect(() => {
    mountedRef.current = true;
    if (tauriProd) {
      void runStartupCheck();
    } else if (mobileProd) {
      void checkMobileVersion();
    }
    return () => {
      mountedRef.current = false;
      const pending = pendingUpdateObjRef.current;
      pendingUpdateObjRef.current = null;
      void pending?.close().catch(() => {});
    };
  }, [tauriProd, mobileProd, runStartupCheck, checkMobileVersion]);

  useEffect(() => {
    if (!mobileProd) return;
    const onForceCheck = (event: Event) => {
      const announced = (event as CustomEvent<{ version?: string }>).detail?.version;
      void applyAnnouncedVersion(announced);
      void checkMobileVersion(true);
    };
    const onOnline = () => {
      void checkMobileVersion(true);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void checkMobileVersion(false);
      }
    };
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void checkMobileVersion(false);
      }
    }, MOBILE_CHECK_INTERVAL_MS);
    window.addEventListener("bommel-check-update", onForceCheck);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("bommel-check-update", onForceCheck);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [mobileProd, checkMobileVersion, applyAnnouncedVersion]);

  useEffect(() => {
    if (!tauriProd) return;
    const retryTimers: number[] = [];

    const onOnline = () => {
      if (!startupDoneRef.current) {
        void runStartupCheck();
      } else {
        void checkInBackground(true);
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible" && startupDoneRef.current) {
        void checkInBackground(false);
      }
    };

    const onInstantCheck = (event: Event) => {
      const announced = (event as CustomEvent<{ version?: string }>).detail?.version;
      void applyAnnouncedVersion(announced);
      if (!startupDoneRef.current) {
        void runStartupCheck();
        return;
      }
      void checkInBackground(true).then((found) => {
        if (found || !mountedRef.current) return;
        retryTimers.push(
          window.setTimeout(() => {
            void checkInBackground(true);
          }, 15_000),
          window.setTimeout(() => {
            void checkInBackground(true);
          }, 45_000),
        );
      });
    };

    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("bommel-check-update", onInstantCheck);
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("bommel-check-update", onInstantCheck);
      for (const id of retryTimers) window.clearTimeout(id);
    };
  }, [tauriProd, runStartupCheck, checkInBackground, applyAnnouncedVersion]);

  useEffect(() => {
    if (!tauriProd || phase !== "ready") return;
    const id = window.setInterval(() => {
      void checkInBackground(false);
    }, BACKGROUND_CHECK_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [tauriProd, phase, checkInBackground]);

  return {
    phase,
    activeVersion,
    currentVersion,
    progress,
    downloadedBytes,
    totalBytes,
    error,
    pendingUpdate,
    installPendingUpdate,
    retryUpdate,
  };
}
