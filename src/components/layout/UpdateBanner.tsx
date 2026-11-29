import { Download } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { PendingUpdateInfo } from "@/hooks/useAppUpdater";

interface UpdateBannerProps {
  update: PendingUpdateInfo | null;
  onInstall: () => void;
}

export function UpdateBanner({ update, onInstall }: UpdateBannerProps) {
  const { t } = useTranslation();

  if (!update) return null;

  return (
    <div className="flex flex-wrap items-center justify-center gap-3 border-b border-amber-400/30 bg-amber-500/15 px-4 py-2 text-xs text-amber-100">
      <span className="font-semibold">{t("admin.updateAvailable", { version: update.version })}</span>
      <button
        type="button"
        onClick={onInstall}
        className="inline-flex items-center gap-1 rounded-lg bg-amber-400 px-3 py-1 font-bold text-surface-950 hover:bg-amber-300"
      >
        <Download className="h-3.5 w-3.5" />
        {t("admin.installUpdate")}
      </button>
    </div>
  );
}
