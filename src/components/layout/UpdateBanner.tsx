import { Download, Sparkles } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { PendingUpdateInfo } from "@/hooks/useAppUpdater";
import { useUiStore } from "@/stores/uiStore";

interface UpdateBannerProps {
  update: PendingUpdateInfo | null;
  onInstall: () => void;
}

export function UpdateBanner({ update, onInstall }: UpdateBannerProps) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);

  if (!update) return null;

  return (
    <div className="mobile-update-banner relative z-50 flex flex-wrap items-center justify-center gap-2.5 border-b border-amber-400/40 bg-[#2a1f0b]/95 px-4 pb-2.5 pt-[calc(env(safe-area-inset-top)+0.65rem)] text-xs text-amber-100 shadow-lg backdrop-blur-md">
      <Sparkles className="h-3.5 w-3.5 animate-pulse text-amber-300" />
      <span className="font-bold">{t("admin.updateAvailable", { version: update.version })}</span>
      <button
        type="button"
        onClick={onInstall}
        className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1 font-extrabold text-surface-950 shadow hover:bg-amber-300"
      >
        <Download className="h-3.5 w-3.5" />
        {update.isMobileDownload
          ? language === "de"
            ? "APK herunterladen"
            : "Download APK"
          : t("admin.installUpdate")}
      </button>
    </div>
  );
}
