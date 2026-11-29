import { useState } from "react";
import { createPortal } from "react-dom";
import { Check, Coins, Eye, RotateCw, Shield, Sparkles, Volume2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { getBannerGradientStyle, getUsernameStyle } from "@/features/profile/nameStyleUtils";
import type { EquippedCosmetics } from "@/hooks/useEquippedCosmetics";
import { soundService, type SoundThemeId } from "@/services/soundService";
import type { ProfileRecord, ShopItemRecord } from "@/types/domain";
import { getShopItemTier } from "./shopTiers";

interface ShopTryOnModalProps {
  item: ShopItemRecord | null;
  profile: ProfileRecord;
  equipped: EquippedCosmetics;
  owned: boolean;
  isEquipped: boolean;
  language: "de" | "en";
  canAfford: boolean;
  isBusy: boolean;
  onClose: () => void;
  onBuy: (item: ShopItemRecord) => void;
  onToggleEquip: (item: ShopItemRecord, equip: boolean) => void;
}

export function ShopTryOnModal({
  item,
  profile,
  equipped,
  owned,
  isEquipped,
  language,
  canAfford,
  isBusy,
  onClose,
  onBuy,
  onToggleEquip,
}: ShopTryOnModalProps) {
  const { t } = useTranslation();
  const [cardFlipped, setCardFlipped] = useState(false);

  if (!item) return null;

  const cfg = (item.asset_config ?? {}) as Record<string, string | undefined>;
  const tier = getShopItemTier(item.coin_price);
  const itemName = language === "de" ? item.name_de : item.name_en;

  const previewFrameClass =
    item.category === "profile_frame"
      ? (cfg.ringClass ?? "")
      : (equipped.profileFrame?.ringClass ?? "");

  const previewNameClass =
    item.category === "name_style"
      ? (cfg.className ?? "")
      : (equipped.nameStyle?.className ?? "");

  const previewTitle =
    item.category === "title"
      ? {
          title_de: cfg.title_de ?? item.name_de,
          title_en: cfg.title_en ?? item.name_en,
          color: cfg.color ?? "#fbbf24",
        }
      : equipped.title;

  const isProfileCosmetic =
    item.category === "profile_frame" ||
    item.category === "name_style" ||
    item.category === "title";

  return createPortal(
    <div
      className="fixed inset-0 z-[115] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-3xl border bg-surface-900 shadow-2xl"
        style={{ borderColor: tier.cardBorder, boxShadow: tier.glow }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/[0.08] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/[0.07] px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
              <Eye className="h-3.5 w-3.5" />
              {t("shop.tryOnTitle")}
            </span>
            <span
              className="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider"
              style={{ backgroundColor: tier.badgeBg, color: tier.badgeText }}
            >
              {t(`shop.tier.${tier.id}`)}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {isProfileCosmetic && (
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-surface-950">
              <div
                className="h-24 w-full"
                style={getBannerGradientStyle(
                  profile.banner_gradient_from,
                  profile.banner_gradient_to,
                  profile.theme_color,
                )}
              />
              <div className="relative -mt-9 flex items-end gap-4 px-5 pb-5">
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt=""
                    className={`h-20 w-20 rounded-2xl border-4 border-surface-950 object-cover ${previewFrameClass}`}
                  />
                ) : (
                  <div
                    className={`flex h-20 w-20 items-center justify-center rounded-2xl border-4 border-surface-950 bg-indigo-600 text-2xl font-black text-white ${previewFrameClass}`}
                  >
                    {profile.username.slice(0, 2).toUpperCase()}
                  </div>
                )}

                <div className="min-w-0 pb-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`truncate text-xl font-black ${previewNameClass}`}
                      style={previewNameClass ? undefined : getUsernameStyle(profile)}
                    >
                      {profile.username}
                    </span>
                    {previewTitle && (
                      <span
                        className="rounded-full border px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider"
                        style={{
                          borderColor: `${previewTitle.color}66`,
                          backgroundColor: `${previewTitle.color}1f`,
                          color: previewTitle.color,
                        }}
                      >
                        {language === "de" ? previewTitle.title_de : previewTitle.title_en}
                      </span>
                    )}
                    {profile.role === "admin" && (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                        <Shield className="h-3 w-3" /> ADMIN
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-xs text-slate-400">
                    {profile.bio || t("customize.noBioYet")}
                  </p>
                </div>
              </div>
            </div>
          )}

          {item.category === "pack_wrapper" && (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-white/[0.08] bg-surface-950 py-7">
              <div
                className="relative flex h-60 w-44 flex-col items-center justify-between overflow-hidden rounded-md border px-4 py-5 shadow-[0_18px_40px_rgba(0,0,0,0.7)]"
                style={{
                  background: cfg.gradient ?? "#262328",
                  borderColor: cfg.border ?? "rgba(255,255,255,0.2)",
                }}
              >
                <div
                  className="pointer-events-none absolute inset-x-0 top-0 h-3 opacity-45"
                  style={{
                    backgroundImage:
                      "repeating-linear-gradient(90deg, rgba(255,255,255,0.45) 0 2px, transparent 2px 6px)",
                  }}
                />
                <span className="mt-1 text-[9px] font-semibold uppercase tracking-[0.25em] text-slate-300">
                  {cfg.label ?? "CLASSIC SERIES"}
                </span>
                <div className="flex flex-col items-center text-center">
                  <div
                    className="flex h-12 w-12 items-center justify-center rounded-xl text-surface-950 shadow-lg"
                    style={{ background: cfg.accent ?? "#fbbf24" }}
                  >
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <span
                    className="mt-3 text-xs font-extrabold uppercase tracking-[0.22em]"
                    style={{ color: cfg.accent ?? "#fbbf24" }}
                  >
                    BOMMEL
                  </span>
                  <span className="text-lg font-black tracking-wider text-white">GACHA</span>
                </div>
                <span className="rounded border border-white/15 bg-black/40 px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-widest text-slate-300">
                  3 CARDS
                </span>
              </div>
            </div>
          )}

          {item.category === "card_back" && (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-white/[0.08] bg-surface-950 py-6">
              <div
                onClick={() => setCardFlipped((v) => !v)}
                className="cursor-pointer"
                style={{ perspective: "900px" }}
              >
                <div
                  className="relative h-60 w-44 transition-transform duration-500"
                  style={{
                    transformStyle: "preserve-3d",
                    transform: cardFlipped ? "rotateY(180deg)" : "rotateY(0deg)",
                  }}
                >
                  <div
                    className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl border-2 p-5 shadow-2xl"
                    style={{
                      background: cfg.gradient ?? "#15171f",
                      borderColor: cfg.border ?? "#f59e0b",
                      backfaceVisibility: "hidden",
                    }}
                  >
                    <div
                      className="flex h-14 w-14 items-center justify-center rounded-2xl border text-3xl font-black"
                      style={{ borderColor: cfg.border ?? "#f59e0b", color: cfg.accent ?? "#fde047" }}
                    >
                      {cfg.emblem ?? "✦"}
                    </div>
                    <span
                      className="mt-3 text-xs font-black uppercase tracking-[0.28em]"
                      style={{ color: cfg.accent ?? "#fde047" }}
                    >
                      BOMMEL
                    </span>
                    <span className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.22em] text-slate-400">
                      GACHA
                    </span>
                  </div>

                  <div
                    className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl border-2 border-white/15 bg-surface-900 p-5 text-center shadow-2xl"
                    style={{
                      backfaceVisibility: "hidden",
                      transform: "rotateY(180deg)",
                    }}
                  >
                    <Sparkles className="h-8 w-8 text-amber-300" />
                    <span className="mt-2 text-xs font-extrabold text-white">BOMMEL CARD</span>
                    <span className="mt-1 text-[10px] text-slate-400">{t("shop.tryOnFlipHint")}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCardFlipped((v) => !v)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-surface-800 px-3 py-1 text-[11px] font-bold text-slate-200 hover:bg-surface-700"
              >
                <RotateCw className="h-3 w-3" /> {t("card.flip")}
              </button>
            </div>
          )}

          {item.category === "sound_pack" && (
            <div className="rounded-2xl border border-white/[0.08] bg-surface-950 p-5">
              <p className="mb-3 text-center text-xs font-semibold text-slate-400">
                {t("shop.soundPreviewHint")}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(["tear", "flip", "mythical"] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() =>
                      soundService.previewSoundThemeEffect(
                        (cfg.soundTheme ?? "default") as SoundThemeId,
                        kind,
                      )
                    }
                    className="flex flex-col items-center gap-1.5 rounded-xl border border-white/10 bg-surface-800 px-3 py-3 text-xs font-bold text-white hover:bg-surface-700"
                  >
                    <Volume2 className="h-4 w-4" style={{ color: cfg.accent ?? "#38bdf8" }} />
                    <span>{t(`shop.soundKind.${kind}`)}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-lg font-black text-white">{itemName}</h3>
              <p className="text-xs text-slate-400">{t(`shop.cat.${item.category}`)}</p>
            </div>

            {owned ? (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => onToggleEquip(item, !isEquipped)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-5 py-2.5 text-xs font-extrabold transition disabled:opacity-50 ${
                  isEquipped
                    ? "border-white/15 bg-surface-800 text-slate-200 hover:bg-surface-700"
                    : "border-emerald-400/60 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30"
                }`}
              >
                {isEquipped && <Check className="h-3.5 w-3.5" />}
                {isEquipped ? t("shop.unequipBtn") : t("shop.equipBtn")}
              </button>
            ) : (
              <button
                type="button"
                disabled={isBusy || !canAfford}
                onClick={() => onBuy(item)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#f06449] via-[#f58a3c] to-[#f7b733] px-6 py-2.5 text-xs font-extrabold text-surface-950 shadow-lg hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Coins className="h-4 w-4" />
                {item.coin_price.toLocaleString()}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
