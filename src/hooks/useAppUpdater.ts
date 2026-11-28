import { useEffect, useState } from "react";

interface PendingUpdate {
  version: string;
  install: () => Promise<void>;
}

export function useAppUpdater() {
  const [update, setUpdate] = useState<PendingUpdate | null>(null);
  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (import.meta.env.DEV || typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) {
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const { check } = await import("@tauri-apps/plugin-updater");
        const { relaunch } = await import("@tauri-apps/plugin-process");
        const found = await check();
        if (!cancelled && found) {
          setUpdate({
            version: found.version,
            install: async () => {
              setInstalling(true);
              setError(null);
              setProgress(0);
              let downloaded = 0;
              let contentLength = 0;
              try {
                await found.downloadAndInstall((event) => {
                  if (event.event === "Started") {
                    contentLength = event.data.contentLength ?? 0;
                    downloaded = 0;
                    setProgress(0);
                  } else if (event.event === "Progress") {
                    downloaded += event.data.chunkLength;
                    if (contentLength > 0) {
                      setProgress(Math.min(100, Math.round((downloaded / contentLength) * 100)));
                    }
                  } else if (event.event === "Finished") {
                    setProgress(100);
                  }
                });
                await relaunch();
              } catch (err) {
                setError(err instanceof Error ? err.message : String(err));
                setInstalling(false);
                setProgress(null);
              }
            },
          });
        }
      } catch {
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  return { update, installing, progress, error };
}