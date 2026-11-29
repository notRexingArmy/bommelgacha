import { useCallback, useEffect, useRef, useState } from "react";
import type { Update } from "@tauri-apps/plugin-updater";

export type UpdaterPhase = "checking" | "downloading" | "installing" | "error" | "ready";

export interface PendingUpdateInfo {
  version: string;
  currentVersion: string;
}

const STARTUP_CHECK_TIMEOUT_MS = 6000;
const BACKGROUND_CHECK_INTERVAL_MS = 30 * 60 * 1000;

function isTauriProduction(): boolean {
  return !import.meta.env.DEV && typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function useAppUpdater() {
  const tauriProd = isTauriProduction();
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

  const checkInBackground = useCallback(async () => {
    if (!tauriProd || !startupDoneRef.current || busyRef.current) return;
    if (!navigator.onLine || pendingUpdateObjRef.current) return;

    try {
      const { check } = await import("@tauri-apps/plugin-updater");
      const found = await check({ timeout: STARTUP_CHECK_TIMEOUT_MS });
      if (!mountedRef.current) {
        await found?.close().catch(() => {});
        return;
      }
      if (found) {
        pendingUpdateObjRef.current = found;
        setPendingUpdate({
          version: found.version,
          currentVersion: found.currentVersion,
        });
      }
    } catch {
    }
  }, [tauriProd]);

  const installPendingUpdate = useCallback(async () => {
    if (!tauriProd || busyRef.current) return;
    const cached = pendingUpdateObjRef.current;
    pendingUpdateObjRef.current = null;
    if (cached) {
      await runInstall(cached);
      return;
    }
    await runStartupCheck();
  }, [tauriProd, runInstall, runStartupCheck]);

  const retryUpdate = useCallback(async () => {
    if (!tauriProd || busyRef.current) return;
    await runStartupCheck();
  }, [tauriProd, runStartupCheck]);

  useEffect(() => {
    mountedRef.current = true;
    if (tauriProd) {
      void runStartupCheck();
    }
    return () => {
      mountedRef.current = false;
      const pending = pendingUpdateObjRef.current;
      pendingUpdateObjRef.current = null;
      void pending?.close().catch(() => {});
    };
  }, [tauriProd, runStartupCheck]);

  useEffect(() => {
    if (!tauriProd) return;
    const onOnline = () => {
      if (!startupDoneRef.current) {
        void runStartupCheck();
      } else {
        void checkInBackground();
      }
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [tauriProd, runStartupCheck, checkInBackground]);

  useEffect(() => {
    if (!tauriProd || phase !== "ready") return;
    const id = window.setInterval(() => {
      void checkInBackground();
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
