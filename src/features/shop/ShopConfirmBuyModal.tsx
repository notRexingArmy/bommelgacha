import { createPortal } from "react-dom";
import { ArrowRight, Coins, Package, Sparkles, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { PackTypeRecord, ShopItemRecord } from "@/types/domain";

export type PendingPurchaseTarget =
  | { kind: "pack"; pack: PackTypeRecord; quantity: number }
  | { kind: "cosmetic"; item: ShopItemRecord };

interface ShopConfirmBuyModalProps {
  target: PendingPurchaseTarget | null;
  currentCoins: number;
  language: "de" | "en";
  isPending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ShopConfirmBuyModal({
  target,
  currentCoins,
  language,
  isPending,
  onCancel,
  onConfirm,
}: ShopConfirmBuyModalProps) {
  const { t } = useTranslation();

  if (!target) return null;

  const baseName =
    target.kind === "pack"
      ? language === "de"
        ? target.pack.name_de
        : target.pack.name_en
      : language === "de"
        ? target.item.name_de
        : target.item.name_en;

  const name =
    target.kind === "pack" && target.quantity > 1 ? `${target.quantity}× ${baseName}` : baseName;

  const price =
    target.kind === "pack" ? target.pack.coin_price * target.quantity : target.item.coin_price;
  const remaining = currentCoins - price;
  const categoryLabel =
    target.kind === "pack" ? t("shop.cat.packs") : t(`shop.cat.${target.item.category}`);

  return createPortal(
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-amber-400/35 bg-surface-900 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-amber-400/40 bg-amber-500/15 text-amber-300">
              {target.kind === "pack" ? <Package className="h-5 w-5" /> : <Sparkles className="h-5 w-5" />}
            </div>
            <div>
              <h2 className="text-base font-black text-white">{t("shop.confirmBuyTitle")}</h2>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {categoryLabel}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 rounded-xl border border-white/[0.08] bg-surface-950/90 p-4">
          <p className="text-sm font-black text-white">{name}</p>
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className="text-slate-400">{t("shop.confirmPrice")}</span>
            <span className="inline-flex items-center gap-1 font-mono font-extrabold text-amber-300">
              <Coins className="h-3.5 w-3.5" />
              {price.toLocaleString()}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-white/[0.06] pt-2 text-xs">
            <span className="text-slate-400">{t("shop.confirmBalance")}</span>
            <span className="inline-flex items-center gap-1.5 font-mono font-bold">
              <span className="text-slate-300">{currentCoins.toLocaleString()}</span>
              <ArrowRight className="h-3 w-3 text-slate-500" />
              <span className={remaining < 0 ? "text-rose-400" : "text-emerald-300"}>
                {remaining.toLocaleString()}
              </span>
            </span>
          </div>
        </div>

        <p className="mt-3 text-[11px] text-slate-500">{t("shop.confirmDisableHint")}</p>

        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={isPending}
            onClick={onCancel}
            className="rounded-xl border border-white/10 bg-surface-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-surface-700"
          >
            {t("bulk.cancel")}
          </button>
          <button
            type="button"
            disabled={isPending || remaining < 0}
            onClick={onConfirm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#f06449] via-[#f58a3c] to-[#f7b733] px-5 py-2 text-xs font-extrabold text-surface-950 shadow-lg hover:brightness-110 disabled:opacity-45"
          >
            <Coins className="h-3.5 w-3.5" />
            {t("shop.confirmBuyBtn")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
