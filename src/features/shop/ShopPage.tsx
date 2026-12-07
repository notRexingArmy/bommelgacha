import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bug,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  Crown,
  Eye,
  Package,
  ShoppingBag,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { PageLoadState } from "@/components/common/PageLoadState";
import { canAccessShop, FEATURE_FLAGS } from "@/config/featureFlags";
import { useCatalog } from "@/hooks/useCatalog";
import { useEquippedCosmetics } from "@/hooks/useEquippedCosmetics";
import { gachaService } from "@/services/gachaService";
import { shopService } from "@/services/shopService";
import { soundService, type SoundThemeId } from "@/services/soundService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type {
  DailyPackShopStatus,
  PackTypeRecord,
  ProfileRecord,
  ShopItemRecord,
  UserCosmeticRecord,
} from "@/types/domain";
import { ShopConfirmBuyModal, type PendingPurchaseTarget } from "./ShopConfirmBuyModal";
import { getShopItemTier, SHOP_TIER_LIST, SHOP_TIERS, type ShopTierId } from "./shopTiers";
import { ShopTryOnModal } from "./ShopTryOnModal";

type ShopItemCategory = Exclude<ShopItemRecord["category"], "title">;

type ShopSidebarTab =
  | "packs"
  | "pack_wrapper"
  | "card_back"
  | "profile_frame"
  | "name_style"
  | "sound_pack"
  | "owned";

const SIDEBAR_STORE_TABS: Exclude<ShopSidebarTab, "owned">[] = [
  "packs",
  "pack_wrapper",
  "card_back",
  "profile_frame",
  "name_style",
  "sound_pack",
];

const COSMETIC_SLOTS: ShopItemCategory[] = [
  "pack_wrapper",
  "card_back",
  "profile_frame",
  "name_style",
  "sound_pack",
];

function formatRotationRemaining(rotationEnd: string | null, language: "de" | "en"): string | null {
  if (!rotationEnd) return null;
  const diffMs = new Date(rotationEnd).getTime() - Date.now();
  if (diffMs <= 0) return null;
  const totalHours = Math.floor(diffMs / 3_600_000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days > 0) {
    return language === "de" ? `Endet in: ${days}T ${hours}h` : `Ends in: ${days}d ${hours}h`;
  }
  const mins = Math.max(1, Math.floor((diffMs % 3_600_000) / 60_000));
  return language === "de" ? `Endet in: ${hours}h ${mins}m` : `Ends in: ${hours}h ${mins}m`;
}

function TilePreview({
  item,
  profile,
  language,
  tall = false,
}: {
  item: ShopItemRecord;
  profile: ProfileRecord;
  language: "de" | "en";
  tall?: boolean;
}) {
  const cfg = (item.asset_config ?? {}) as Record<string, string | undefined>;

  if (item.category === "pack_wrapper") {
    const flapGradient = cfg.gradient ?? "#262328";
    const flapBorder = cfg.border ?? "rgba(255,255,255,0.22)";
    const flapAccent = cfg.accent ?? "#fbbf24";
    const packBgSize = tall ? "100% 176px" : "100% 96px";
    const packBodyPos = tall ? "0 -16px" : "0 -10px";
    return (
      <div className={`mx-auto flex flex-col shadow-xl ${tall ? "h-44 w-32" : "h-24 w-[70px]"}`}>
        <div
          className={`flex items-center justify-between rounded-t-lg border border-b-0 ${tall ? "h-4 px-1.5" : "h-2.5 px-1"}`}
          style={{
            backgroundImage: flapGradient,
            backgroundSize: packBgSize,
            backgroundPosition: "0 0",
            backgroundRepeat: "no-repeat",
            borderColor: flapBorder,
          }}
        >
          <span className="block h-[1px] w-full border-t border-dashed opacity-70" style={{ borderColor: flapAccent }} />
        </div>
        <div
          className={`flex flex-1 flex-col items-center justify-between rounded-b-lg border border-t-0 ${
            tall ? "p-3 pt-2" : "p-1.5 pt-1"
          }`}
          style={{
            backgroundImage: flapGradient,
            backgroundSize: packBgSize,
            backgroundPosition: packBodyPos,
            backgroundRepeat: "no-repeat",
            borderColor: flapBorder,
          }}
        >
          <span className={`${tall ? "text-[9px]" : "text-[6px]"} font-bold uppercase tracking-widest text-slate-300`}>
            {cfg.label ?? "PACK"}
          </span>
          <div
            className={`flex items-center justify-center rounded-lg border p-0.5 ${
              tall ? "h-10 w-10" : "h-5 w-5"
            }`}
            style={{ background: `${flapAccent}22`, borderColor: `${flapAccent}88` }}
          >
            <img
              src="/app-icon.png"
              alt="Bommel Gacha"
              draggable={false}
              className="h-full w-full rounded-md object-contain drop-shadow"
            />
          </div>
          <span className={`font-mono ${tall ? "text-[10px]" : "text-[7px]"} font-bold text-slate-200`}>
            3 CARDS
          </span>
        </div>
      </div>
    );
  }

  if (item.category === "card_back") {
    return (
      <div
        className={`mx-auto flex flex-col items-center justify-center rounded-xl border-2 shadow-xl ${
          tall ? "h-44 w-32" : "h-24 w-[70px]"
        }`}
        style={{
          background: cfg.gradient ?? "#15171f",
          borderColor: cfg.border ?? "#f59e0b",
        }}
      >
        <span className={tall ? "text-4xl font-black" : "text-2xl font-black"} style={{ color: cfg.accent ?? "#fde047" }}>
          {cfg.emblem ?? "✦"}
        </span>
        <span className={`mt-1 ${tall ? "text-[10px]" : "text-[7px]"} font-black uppercase tracking-widest text-slate-300`}>
          BOMMEL
        </span>
      </div>
    );
  }

  if (item.category === "profile_frame") {
    const sizeClass = tall ? "h-24 w-24 text-2xl" : "h-16 w-16 text-sm";
    return (
      <div className="flex items-center justify-center">
        {profile.avatar_url ? (
          <img
            src={profile.avatar_url}
            alt=""
            className={`${sizeClass} rounded-2xl object-cover ${cfg.ringClass ?? ""}`}
          />
        ) : (
          <div
            className={`flex ${sizeClass} items-center justify-center rounded-2xl bg-indigo-600 font-black text-white ${cfg.ringClass ?? ""}`}
          >
            {profile.username.slice(0, 2).toUpperCase()}
          </div>
        )}
      </div>
    );
  }

  if (item.category === "name_style") {
    return (
      <div className="flex max-w-full items-center justify-center px-2">
        <span
          className={`truncate font-black tracking-tight ${tall ? "text-2xl" : "text-base"} ${
            cfg.className ?? "text-white"
          }`}
        >
          {profile.username}
        </span>
      </div>
    );
  }

  if (item.category === "title") {
    const label = language === "de" ? (cfg.title_de ?? item.name_de) : (cfg.title_en ?? item.name_en);
    return (
      <div className="flex items-center justify-center px-2">
        <span
          className={`rounded-full border font-extrabold uppercase tracking-wider ${
            tall ? "px-4 py-1.5 text-sm" : "px-3 py-1 text-[11px]"
          }`}
          style={{
            borderColor: `${cfg.color ?? "#fbbf24"}66`,
            backgroundColor: `${cfg.color ?? "#fbbf24"}1f`,
            color: cfg.color ?? "#fbbf24",
          }}
        >
          {label}
        </span>
      </div>
    );
  }

  if (item.category === "sound_pack") {
    const theme = (cfg.soundTheme ?? "default") as SoundThemeId;
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          soundService.previewSoundTheme(theme);
        }}
        className={`inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/40 font-bold text-white transition hover:bg-black/60 ${
          tall ? "px-5 py-3 text-sm" : "px-3.5 py-2 text-xs"
        }`}
      >
        <Volume2 className={tall ? "h-5 w-5" : "h-4 w-4"} style={{ color: cfg.accent ?? "#38bdf8" }} />
        Preview
      </button>
    );
  }

  return null;
}

function formatResetCountdown(resetsAt: string | null | undefined, nowMs: number, language: "de" | "en"): string | null {
  if (!resetsAt) return null;
  const diffMs = new Date(resetsAt).getTime() - nowMs;
  if (diffMs <= 0) return null;
  const totalMins = Math.ceil(diffMs / 60_000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return language === "de" ? `Reset in ${hours}h ${mins}m` : `Resets in ${hours}h ${mins}m`;
}

function ClassicPackTile({
  pack,
  language,
  packsStored,
  packCap,
  userCoins,
  quantity,
  dailyStatus,
  nowMs,
  onQuantityChange,
  isPending,
  tall = false,
  onBuy,
}: {
  pack: PackTypeRecord;
  language: "de" | "en";
  packsStored: number;
  packCap: number;
  userCoins: number;
  quantity: number;
  dailyStatus?: DailyPackShopStatus;
  nowMs: number;
  onQuantityChange: (nextQty: number) => void;
  isPending: boolean;
  tall?: boolean;
  onBuy: () => void;
}) {
  const { t } = useTranslation();
  const freeSlots = Math.max(0, packCap - packsStored);
  const isFull = freeSlots <= 0;
  const dailyLimit = dailyStatus?.daily_limit ?? pack.daily_purchase_limit ?? 5;
  const cooldownHours = dailyStatus?.cooldown_hours ?? pack.purchase_cooldown_hours ?? 24;
  const dailyRemaining = dailyStatus?.remaining_today ?? dailyLimit;
  const isSoldOut = dailyRemaining <= 0;
  const clampedQuantity = Math.max(1, Math.min(dailyLimit, quantity));
  const exceedsDaily = !isSoldOut && clampedQuantity > dailyRemaining;
  const exceedsSpace = !isFull && !isSoldOut && !exceedsDaily && clampedQuantity > freeSlots;
  const totalCost = pack.coin_price * clampedQuantity;
  const canAfford = userCoins >= totalCost;
  const packName = language === "de" ? pack.name_de : pack.name_en;
  const resetText = formatResetCountdown(dailyStatus?.resets_at, nowMs, language);

  return (
    <div
      className={`relative flex flex-col justify-between overflow-hidden rounded-2xl border-2 p-3.5 transition ${
        tall ? "row-span-2 h-full" : "h-[214px]"
      }`}
      style={{
        background: "linear-gradient(180deg, rgba(120,53,15,0.88) 0%, rgba(30,20,16,0.96) 100%)",
        borderColor: "rgba(251,191,36,0.65)",
        boxShadow: "0 12px 30px rgba(245,158,11,0.22)",
      }}
    >
      {tall ? (
        <div className="-mx-3.5 -mt-3.5">
          <div className="bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 px-3 py-1.5 text-center shadow">
            <span className="text-xs font-black uppercase tracking-wider text-surface-950">
              {packName}
            </span>
          </div>
          <div className="flex items-center justify-between bg-black/35 px-3 py-1 text-[10px] font-bold">
            <span className={isSoldOut ? "text-rose-300" : "text-amber-200"}>
              {dailyRemaining}/{dailyLimit} · {cooldownHours}h
            </span>
            {resetText && (
              <span className="inline-flex items-center gap-1 font-mono text-slate-300">
                <Clock className="h-3 w-3 text-amber-300" />
                {resetText}
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-1.5">
          <span className="truncate text-xs font-black uppercase tracking-wide text-amber-100">
            {packName}
          </span>
          <span className="shrink-0 rounded-md bg-amber-400/20 px-1.5 py-0.5 font-mono text-[9px] font-extrabold text-amber-200">
            {dailyRemaining}/{dailyLimit}
          </span>
        </div>
      )}

      <div className="flex flex-1 flex-col items-center justify-center gap-2 py-1">
        <div
          className={`flex flex-col items-center justify-between rounded-lg border border-amber-300/45 bg-gradient-to-b from-[#3b373b] via-[#262328] to-[#1a181c] shadow-xl ${
            tall ? "h-44 w-32 p-3" : "h-24 w-[70px] p-1.5"
          }`}
        >
          <span className={`${tall ? "text-[9px]" : "text-[6px]"} font-bold uppercase tracking-widest text-slate-300`}>
            CLASSIC
          </span>
          <div
            className={`flex items-center justify-center rounded-lg border border-amber-400/55 bg-amber-500/20 p-0.5 ${
              tall ? "h-11 w-11" : "h-6 w-6"
            }`}
          >
            <img
              src="/app-icon.png"
              alt="Bommel Gacha"
              draggable={false}
              className="h-full w-full rounded-md object-contain drop-shadow"
            />
          </div>
          <span className={`font-mono ${tall ? "text-[10px]" : "text-[7px]"} font-bold text-slate-200`}>
            {pack.cards_per_pack} CARDS
          </span>
        </div>
        {tall && (
          <p className="max-w-[230px] text-center text-[11px] leading-snug text-amber-100/80">
            {t("shop.classicPackDesc", { cards: pack.cards_per_pack })}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        {exceedsDaily && (
          <p className="text-center text-[10px] font-bold text-rose-300">
            {t("shop.exceedsDailyStock", { remaining: dailyRemaining })}
          </p>
        )}
        {exceedsSpace && (
          <p className="text-center text-[10px] font-bold text-rose-300">
            {t("shop.notEnoughPackSpace", { free: freeSlots })}
          </p>
        )}
        <div className="flex items-stretch gap-2">
          <button
            type="button"
            disabled={isPending || isSoldOut || exceedsDaily || isFull || exceedsSpace || !canAfford}
            onClick={onBuy}
            className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 px-3 py-2 text-xs font-black text-surface-950 shadow-[0_3px_0_rgba(146,64,14,0.9)] transition hover:brightness-110 active:translate-y-[1px] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Coins className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">
              {isSoldOut
                ? t("shop.soldOutToday")
                : isFull
                  ? t("shop.packStorageFull")
                  : totalCost.toLocaleString()}
            </span>
          </button>

          <div className="flex shrink-0 items-center overflow-hidden rounded-xl border border-amber-400/45 bg-surface-950/90">
            <button
              type="button"
              aria-label="Decrease quantity"
              disabled={quantity <= 1}
              onClick={() => onQuantityChange(quantity - 1)}
              className="px-2 py-1.5 font-mono text-xs font-black text-amber-200 hover:bg-white/10 disabled:opacity-30"
            >
              −
            </button>
            <input
              type="number"
              min={1}
              max={dailyLimit}
              value={clampedQuantity}
              onChange={(e) => {
                const parsed = Number.parseInt(e.target.value, 10);
                if (Number.isFinite(parsed)) onQuantityChange(Math.max(1, Math.min(dailyLimit, parsed)));
              }}
              className="w-10 bg-transparent text-center font-mono text-xs font-black text-white focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
            />
            <button
              type="button"
              aria-label="Increase quantity"
              disabled={clampedQuantity >= dailyLimit}
              onClick={() => onQuantityChange(Math.min(dailyLimit, clampedQuantity + 1))}
              className="px-2 py-1.5 font-mono text-xs font-black text-amber-200 hover:bg-white/10 disabled:opacity-30"
            >
              +
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function CosmeticShopTile({
  item,
  profile,
  owned,
  isEquipped,
  language,
  canAfford,
  isBusy,
  spotlight = false,
  onTryOn,
  onBuy,
  onToggleEquip,
}: {
  item: ShopItemRecord;
  profile: ProfileRecord;
  owned: boolean;
  isEquipped: boolean;
  language: "de" | "en";
  canAfford: boolean;
  isBusy: boolean;
  spotlight?: boolean;
  onTryOn: () => void;
  onBuy: () => void;
  onToggleEquip: (equip: boolean) => void;
}) {
  const { t } = useTranslation();
  const tier = getShopItemTier(item.coin_price);
  const itemName = language === "de" ? item.name_de : item.name_en;
  const countdown = formatRotationRemaining(item.rotation_end, language);

  return (
    <div
      className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl border-2 p-3.5 transition hover:brightness-105 ${
        spotlight ? "row-span-2 h-full" : "h-[214px]"
      }`}
      style={{
        background: spotlight
          ? "linear-gradient(180deg, rgba(109,40,217,0.92) 0%, rgba(46,16,101,0.97) 100%)"
          : tier.cardBg,
        borderColor: isEquipped
          ? "rgba(52,211,153,0.85)"
          : spotlight
            ? "rgba(196,132,252,0.8)"
            : tier.cardBorder,
        boxShadow: spotlight ? "0 14px 36px rgba(139,92,246,0.35)" : tier.glow,
      }}
    >
      {spotlight ? (
        <div className="-mx-3.5 -mt-3.5">
          <div className="bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 px-3 py-1.5 text-center shadow">
            <span className="block truncate text-xs font-black uppercase tracking-wider text-surface-950">
              {itemName}
            </span>
          </div>
          <div className="flex items-center justify-between bg-black/35 px-3 py-1 text-[10px] font-bold text-amber-200">
            <span className="inline-flex items-center gap-1 uppercase tracking-wider">
              <Crown className="h-3 w-3 text-amber-300" />
              {countdown ?? t("shop.spotlightBadge")}
            </span>
            <button
              type="button"
              onClick={onTryOn}
              className="inline-flex items-center gap-1 rounded bg-white/15 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-white/25"
            >
              <Eye className="h-3 w-3" /> {t("shop.tryOnShort")}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-start justify-between gap-1.5">
          <div className="min-w-0">
            <p className="truncate text-xs font-black uppercase tracking-wide text-white">{itemName}</p>
            <div className="mt-1 flex flex-wrap items-center gap-1">
              <span className="rounded bg-white/[0.08] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-slate-300">
                {t(`shop.cat.${item.category}`)}
              </span>
              <span
                className="rounded px-1.5 py-0.5 text-[9px] font-extrabold uppercase"
                style={{ backgroundColor: tier.badgeBg, color: tier.badgeText }}
              >
                {t(`shop.tier.${tier.id}`)}
              </span>
              {isEquipped && (
                <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/25 px-1.5 py-0.5 text-[9px] font-extrabold text-emerald-200">
                  <Check className="h-2.5 w-2.5" /> {t("shop.equippedBadge")}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            title={t("shop.tryOnTitle")}
            onClick={onTryOn}
            className="shrink-0 rounded-lg border border-white/10 bg-black/35 p-1.5 text-slate-300 transition hover:border-amber-300/60 hover:bg-black/60 hover:text-amber-200"
          >
            <Eye className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div
        role="button"
        tabIndex={0}
        onClick={onTryOn}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onTryOn();
          }
        }}
        className="flex flex-1 cursor-pointer flex-col items-center justify-center py-1"
      >
        <TilePreview item={item} profile={profile} language={language} tall={spotlight} />
        {spotlight && (
          <div className="mt-3 flex items-center gap-1.5 rounded-full border border-white/15 bg-black/35 px-3 py-1 text-[10px] font-bold text-slate-200">
            <span>{t(`shop.cat.${item.category}`)}</span>
            <span className="text-slate-500">·</span>
            <span style={{ color: tier.badgeText }}>{t(`shop.tier.${tier.id}`)}</span>
          </div>
        )}
      </div>

      {owned ? (
        <button
          type="button"
          disabled={isBusy}
          onClick={() => onToggleEquip(!isEquipped)}
          className={`inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-black transition disabled:opacity-50 ${
            isEquipped
              ? "border border-white/20 bg-black/45 text-slate-200 hover:bg-black/65"
              : "bg-gradient-to-b from-emerald-400 to-emerald-600 text-surface-950 shadow-[0_3px_0_rgba(6,95,70,0.9)] hover:brightness-110"
          }`}
        >
          {isEquipped && <Check className="h-3.5 w-3.5" />}
          {isEquipped ? t("shop.unequipBtn") : t("shop.equipBtn")}
        </button>
      ) : (
        <button
          type="button"
          disabled={isBusy || !canAfford}
          onClick={onBuy}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-amber-300 via-amber-400 to-orange-500 py-2 text-xs font-black text-surface-950 shadow-[0_3px_0_rgba(146,64,14,0.9)] transition hover:brightness-110 active:translate-y-[1px] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Coins className="h-3.5 w-3.5" />
          {item.coin_price.toLocaleString()}
        </button>
      )}
    </div>
  );
}

export function ShopPage({ profile }: { profile: ProfileRecord }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const pushToast = useToastStore((s) => s.push);
  const language = useUiStore((s) => s.language);
  const confirmShopPurchase = useUiStore((s) => s.confirmShopPurchase);
  const shopPackBuyQty = useUiStore((s) => s.shopPackBuyQty);
  const setShopPackBuyQty = useUiStore((s) => s.setShopPackBuyQty);

  const [tab, setTab] = useState<ShopSidebarTab>("packs");
  const [wardrobeFilter, setWardrobeFilter] = useState<ShopItemCategory | "all">("all");
  const [tierFilter, setTierFilter] = useState<ShopTierId | "all">("all");
  const [hideOwned, setHideOwned] = useState(false);
  const [canAffordOnly, setCanAffordOnly] = useState(false);
  const [tryOnItem, setTryOnItem] = useState<ShopItemRecord | null>(null);
  const [pendingPurchase, setPendingPurchase] = useState<PendingPurchaseTarget | null>(null);
  const [clockMs, setClockMs] = useState(() => Date.now());
  const shelfRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const id = window.setInterval(() => setClockMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const shopAccessible = canAccessShop(profile);

  const catalogQuery = useCatalog();
  const packStatusQuery = useQuery({
    queryKey: ["pack-status", profile.id],
    queryFn: () => gachaService.getPackStatus(),
    enabled: shopAccessible,
  });
  const dailyPackShopQuery = useQuery({
    queryKey: ["daily-pack-shop-status", profile.id],
    queryFn: () => shopService.fetchDailyPackShopStatus(),
    enabled: shopAccessible,
    refetchInterval: 60_000,
  });
  const { equipped, shopItems, userCosmetics } = useEquippedCosmetics(
    shopAccessible ? profile.id : undefined,
  );

  const ownedMap = useMemo(
    () => new Map<string, UserCosmeticRecord>(userCosmetics.map((uc) => [uc.shop_item_id, uc])),
    [userCosmetics],
  );

  const buyPackMutation = useMutation({
    mutationFn: (vars: { packTypeId: string; quantity: number }) =>
      shopService.buyPack(vars.packTypeId, crypto.randomUUID(), vars.quantity),
    onSuccess: (res, vars) => {
      pushToast(
        vars.quantity > 1
          ? t("shop.packsBoughtToast", { count: vars.quantity })
          : t("shop.packBoughtToast"),
        "success",
      );
      setPendingPurchase(null);
      queryClient.setQueryData(["pack-status", profile.id], {
        packs_stored: res.packs_stored,
        pack_cap: res.pack_cap,
        last_pack_regen_at: res.last_pack_regen_at,
        next_pack_in_seconds: res.next_pack_in_seconds,
      });
      void queryClient.invalidateQueries({ queryKey: ["daily-pack-shop-status", profile.id] });
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Purchase failed", "error"),
  });

  const buyCosmeticMutation = useMutation({
    mutationFn: (shopItemId: string) => shopService.buyCosmetic(shopItemId, crypto.randomUUID()),
    onSuccess: () => {
      pushToast(t("shop.cosmeticBoughtToast"), "success");
      setPendingPurchase(null);
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
      void queryClient.invalidateQueries({ queryKey: ["user-cosmetics", profile.id] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Purchase failed", "error"),
  });

  const equipMutation = useMutation({
    mutationFn: (vars: { shopItemId: string; equip: boolean }) =>
      shopService.equipCosmetic(vars.shopItemId, vars.equip),
    onSuccess: (_data, vars) => {
      pushToast(vars.equip ? t("shop.equippedToast") : t("shop.unequippedToast"), "info");
      void queryClient.invalidateQueries({ queryKey: ["user-cosmetics", profile.id] });
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Action failed", "error"),
  });

  if (!shopAccessible) {
    return (
      <div className="w-full space-y-6 px-6 py-5">
        <div className="flex items-center gap-2.5">
          <ShoppingBag className="h-5 w-5 text-indigo-400" />
          <h1 className="text-2xl font-black tracking-tight text-white">{t("shop.title")}</h1>
        </div>

        <section className="flex min-h-[380px] flex-col items-center justify-center rounded-3xl border border-white/[0.07] bg-surface-900 p-10 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/30 bg-amber-500/10 text-amber-300">
            <Clock className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-xl font-black tracking-tight text-white">
            {t("shop.futureUpdateTitle")}
          </h2>
          <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-400">
            {t("shop.futureUpdateDesc")}
          </p>
        </section>
      </div>
    );
  }

  if (shopAccessible && (catalogQuery.error || (catalogQuery.isLoading && !catalogQuery.data))) {
    return (
      <PageLoadState
        context="SHOP_LOAD"
        error={catalogQuery.error}
        onRetry={() => void catalogQuery.refetch()}
      />
    );
  }

  const classicPack =
    catalogQuery.data?.packTypes.find((p) => p.slug === "classic") ?? catalogQuery.data?.packTypes[0];
  const packsStored = packStatusQuery.data?.packs_stored ?? profile.packs_stored;
  const packCap = packStatusQuery.data?.pack_cap ?? 10;
  const maxExtraPacks = catalogQuery.data?.maxExtraPacks ?? 20;
  const maxTotalPacks = packCap + maxExtraPacks;
  const baseDisplayPacks = Math.min(packsStored, packCap);
  const extraDisplayPacks = Math.max(0, packsStored - packCap);
  const unlimitedCoins = Boolean(
    profile.role === "admin" && profile.debug_mode_active && profile.debug_unlimited_coins,
  );
  const allShopUnlocked = Boolean(
    profile.role === "admin" && profile.debug_mode_active && profile.debug_unlock_all_shop,
  );
  const effectiveCoins = unlimitedCoins ? Number.MAX_SAFE_INTEGER : profile.bommel_coins;
  const nowMs = Date.now();
  const isItemOwned = (itemId: string) => ownedMap.has(itemId) || allShopUnlocked;

  const activeRotationItems = shopItems.filter((item) => {
    if (item.category === "title") return false;
    const owned = isItemOwned(item.id);
    if (owned) return true;
    if (item.rotation_start && new Date(item.rotation_start).getTime() > nowMs) return false;
    if (item.rotation_end && new Date(item.rotation_end).getTime() <= nowMs) return false;
    return true;
  });

  const countsByCategory = new Map<ShopItemCategory, { owned: number; total: number }>();
  for (const cat of COSMETIC_SLOTS) {
    const items = activeRotationItems.filter((i) => i.category === cat);
    const ownedCount = items.filter((i) => isItemOwned(i.id)).length;
    countsByCategory.set(cat, { owned: ownedCount, total: items.length });
  }

  const equippedByCategory = new Map<ShopItemCategory, ShopItemRecord>();
  for (const uc of userCosmetics) {
    if (!uc.is_equipped) continue;
    const item = shopItems.find((i) => i.id === uc.shop_item_id);
    if (item && item.category !== "title") {
      equippedByCategory.set(item.category as ShopItemCategory, item);
    }
  }

  const totalOwnedWardrobeCount = activeRotationItems.filter((i) => isItemOwned(i.id)).length;

  const filteredCosmetics = activeRotationItems.filter((item) => {
    const owned = isItemOwned(item.id);
    if (tab === "owned") {
      if (!owned) return false;
      if (wardrobeFilter !== "all" && item.category !== wardrobeFilter) return false;
      return true;
    }
    if (tab !== "packs" && item.category !== tab) return false;
    if (hideOwned && owned) return false;
    if (canAffordOnly && !owned && effectiveCoins < item.coin_price) return false;
    if (tierFilter !== "all" && getShopItemTier(item.coin_price).id !== tierFilter) return false;
    return true;
  });

  const spotlightItem =
    tab === "owned" || tab === "packs" || filteredCosmetics.length < 3
      ? null
      : ([...filteredCosmetics].sort((a, b) => b.coin_price - a.coin_price)[0] ?? null);

  const regularCosmetics = spotlightItem
    ? filteredCosmetics.filter((i) => i.id !== spotlightItem.id)
    : filteredCosmetics;

  const requestBuyPack = (pack: PackTypeRecord, quantity: number) => {
    if (confirmShopPurchase) {
      setPendingPurchase({ kind: "pack", pack, quantity });
    } else {
      buyPackMutation.mutate({ packTypeId: pack.id, quantity });
    }
  };

  const requestBuyCosmetic = (item: ShopItemRecord) => {
    if (confirmShopPurchase) {
      setPendingPurchase({ kind: "cosmetic", item });
    } else {
      buyCosmeticMutation.mutate(item.id);
    }
  };

  const confirmPendingPurchase = () => {
    if (!pendingPurchase) return;
    if (pendingPurchase.kind === "pack") {
      buyPackMutation.mutate({
        packTypeId: pendingPurchase.pack.id,
        quantity: pendingPurchase.quantity,
      });
    } else {
      buyCosmeticMutation.mutate(pendingPurchase.item.id);
    }
  };

  const scrollShelf = (delta: number) => {
    shelfRef.current?.scrollBy({ left: delta, behavior: "smooth" });
  };

  const isBusy =
    buyPackMutation.isPending || buyCosmeticMutation.isPending || equipMutation.isPending;

  const totalShelfCols = Math.ceil(regularCosmetics.length / 2) + (spotlightItem ? 1 : 0);
  const showScrollArrows = totalShelfCols > 4;

  return (
    <div className="w-full space-y-4 px-6 py-5">
      {!FEATURE_FLAGS.SHOP_PUBLIC_ENABLED && (
        <div className="flex items-center gap-2 rounded-xl border border-fuchsia-400/40 bg-fuchsia-950/50 px-4 py-2 text-xs font-bold text-fuchsia-200">
          <Bug className="h-4 w-4 shrink-0 text-fuchsia-300" />
          <span>{t("shop.debugPreviewBanner")}</span>
        </div>
      )}

      <div className="relative flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/20 bg-gradient-to-b from-surface-900 to-surface-950 px-5 py-3 shadow-lg">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-400">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-surface-900 px-3 py-1 font-mono text-slate-200">
            <Package className="h-3.5 w-3.5 text-orange-400" />
            {baseDisplayPacks} / {packCap}
            {extraDisplayPacks > 0 && (
              <span className="text-emerald-300">+{extraDisplayPacks}</span>
            )}
          </span>
        </div>

        <div className="flex items-center gap-2.5 rounded-xl border border-amber-400/45 bg-gradient-to-b from-amber-500/20 to-amber-900/20 px-6 py-1.5 shadow-inner">
          <ShoppingBag className="h-5 w-5 text-amber-300" />
          <h1 className="text-xl font-black uppercase tracking-[0.18em] text-white">
            {t("shop.title")}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-4 py-1.5 font-mono text-sm font-black text-emerald-300 shadow">
            <Coins className="h-4 w-4 text-amber-300" />
            {unlimitedCoins ? "∞" : profile.bommel_coins.toLocaleString()}
          </span>
        </div>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <aside className="flex shrink-0 flex-col justify-center gap-3 lg:h-[540px] lg:w-56">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-1">
            {SIDEBAR_STORE_TABS.map((cat) => {
              const active = tab === cat;
              const counts =
                cat !== "packs"
                  ? countsByCategory.get(cat as ShopItemCategory)
                  : undefined;

              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setTab(cat)}
                  className={`flex items-center justify-between gap-2 rounded-xl border-2 px-3.5 py-2.5 text-left text-xs font-black uppercase tracking-wider transition ${
                    active
                      ? "border-amber-200 bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 text-surface-950 shadow-[0_4px_14px_rgba(245,158,11,0.35)]"
                      : "border-sky-400/25 bg-gradient-to-b from-sky-900/55 to-slate-900/90 text-slate-100 hover:border-sky-300/50 hover:brightness-110"
                  }`}
                >
                  <span className="truncate">{t(`shop.cat.${cat}`)}</span>
                  {counts && (
                    <span
                      className={`shrink-0 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-extrabold ${
                        active ? "bg-black/20 text-surface-950" : "bg-black/35 text-slate-300"
                      }`}
                    >
                      {counts.owned}/{counts.total}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="hidden border-t border-white/[0.08] lg:block" />

          <button
            type="button"
            onClick={() => setTab("owned")}
            className={`flex items-center justify-between gap-2 rounded-xl border-2 px-3.5 py-2.5 text-xs font-black uppercase tracking-wider transition ${
              tab === "owned"
                ? "border-fuchsia-200 bg-gradient-to-b from-fuchsia-400 to-purple-600 text-white shadow-[0_4px_16px_rgba(192,132,252,0.45)]"
                : "border-fuchsia-400/45 bg-gradient-to-b from-purple-800/75 to-purple-950/90 text-fuchsia-100 hover:border-fuchsia-300/75 hover:brightness-110"
            }`}
          >
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" />
              {t("shop.cat.owned")}
            </span>
            <span className="rounded-md bg-black/30 px-1.5 py-0.5 font-mono text-[10px] font-extrabold">
              {equippedByCategory.size}/{COSMETIC_SLOTS.length}
            </span>
          </button>
        </aside>

        <section className="relative flex min-h-[540px] min-w-0 flex-1 flex-col rounded-3xl border border-white/[0.09] bg-surface-900/90 p-5 shadow-2xl">
          {tab !== "owned" && tab !== "packs" && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-3">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setTierFilter("all")}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition ${
                    tierFilter === "all"
                      ? "border-amber-400/65 bg-amber-500/20 text-amber-200"
                      : "border-white/10 bg-surface-950 text-slate-400 hover:text-white"
                  }`}
                >
                  {t("shop.tier.all")}
                </button>
                {SHOP_TIER_LIST.map((tierId) => {
                  const style = SHOP_TIERS[tierId];
                  const active = tierFilter === tierId;
                  return (
                    <button
                      key={tierId}
                      type="button"
                      onClick={() => setTierFilter(active ? "all" : tierId)}
                      className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-extrabold transition"
                      style={{
                        borderColor: active ? style.chipBorder : "rgba(255,255,255,0.1)",
                        backgroundColor: active ? style.chipActiveBg : "rgba(10,12,18,0.6)",
                        color: active ? style.badgeText : "#94a3b8",
                      }}
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: style.dotColor }}
                      />
                      {t(`shop.tier.${tierId}`)}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-200 select-none">
                  <input
                    type="checkbox"
                    checked={hideOwned}
                    onChange={(e) => setHideOwned(e.target.checked)}
                    className="h-4 w-4 rounded accent-amber-400"
                  />
                  <span>{t("shop.filterHideOwned")}</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2 font-semibold text-slate-200 select-none">
                  <input
                    type="checkbox"
                    checked={canAffordOnly}
                    onChange={(e) => setCanAffordOnly(e.target.checked)}
                    className="h-4 w-4 rounded accent-emerald-400"
                  />
                  <span>{t("shop.filterCanAfford")}</span>
                </label>
              </div>
            </div>
          )}

          {tab === "packs" ? (
            <div className="flex flex-1 items-center">
              {classicPack ? (
                <div className="h-[442px] w-full max-w-[300px]">
                  <ClassicPackTile
                    pack={classicPack}
                    language={language}
                    packsStored={packsStored}
                    packCap={maxTotalPacks}
                    userCoins={effectiveCoins}
                    quantity={Math.min(
                      shopPackBuyQty,
                      dailyPackShopQuery.data?.find((s) => s.pack_type_id === classicPack.id)?.daily_limit ??
                        classicPack.daily_purchase_limit ??
                        5,
                    )}
                    dailyStatus={(dailyPackShopQuery.data ?? []).find(
                      (s) => s.pack_type_id === classicPack.id,
                    )}
                    nowMs={clockMs}
                    onQuantityChange={setShopPackBuyQty}
                    isPending={isBusy}
                    tall
                    onBuy={() =>
                      requestBuyPack(
                        classicPack,
                        Math.min(
                          shopPackBuyQty,
                          dailyPackShopQuery.data?.find((s) => s.pack_type_id === classicPack.id)
                            ?.daily_limit ??
                            classicPack.daily_purchase_limit ??
                            5,
                        ),
                      )
                    }
                  />
                </div>
              ) : (
                <p className="w-full py-12 text-center text-xs text-slate-500">{t("shop.emptyCategory")}</p>
              )}
            </div>
          ) : tab === "owned" ? (
            <div className="space-y-5">
              <div>
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                    {t("shop.equippedLoadoutTitle")}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] text-slate-500">
                      {language === "de" ? "Typ anklicken zum Filtern" : "Click a slot to filter"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setWardrobeFilter("all")}
                      className={`rounded-lg border px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider transition ${
                        wardrobeFilter === "all"
                          ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                          : "border-white/10 bg-surface-950 text-slate-400 hover:text-white"
                      }`}
                    >
                      {t("shop.cat.all")} ({totalOwnedWardrobeCount})
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
                  {COSMETIC_SLOTS.map((slot) => {
                    const activeItem = equippedByCategory.get(slot);
                    const isFilterActive = wardrobeFilter === slot;
                    const slotCount = countsByCategory.get(slot)?.owned ?? 0;
                    return (
                      <div
                        key={slot}
                        role="button"
                        tabIndex={0}
                        onClick={() => setWardrobeFilter((prev) => (prev === slot ? "all" : slot))}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setWardrobeFilter((prev) => (prev === slot ? "all" : slot));
                          }
                        }}
                        className={`flex cursor-pointer flex-col justify-between rounded-xl border p-2.5 text-left transition ${
                          isFilterActive
                            ? "border-amber-400/80 bg-amber-500/15 ring-1 ring-amber-400/40"
                            : activeItem
                              ? "border-emerald-400/45 bg-emerald-950/20 hover:border-emerald-300/70"
                              : "border-white/[0.07] bg-surface-950/70 hover:border-white/20"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="truncate text-[10px] font-bold uppercase tracking-wider text-slate-400">
                            {t(`shop.cat.${slot}`)} ({slotCount})
                          </span>
                          {activeItem && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={(e) => {
                                e.stopPropagation();
                                equipMutation.mutate({ shopItemId: activeItem.id, equip: false });
                              }}
                              title={t("shop.unequipBtn")}
                              className="rounded p-0.5 text-slate-400 hover:bg-white/10 hover:text-rose-300"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                        <p className="mt-1.5 truncate text-xs font-black text-white">
                          {activeItem
                            ? language === "de"
                              ? activeItem.name_de
                              : activeItem.name_en
                            : t("customize.defaultOption")}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {filteredCosmetics.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-white/10 bg-surface-950/50 py-12 text-center text-xs text-slate-500">
                  {t("shop.noOwnedYet")}
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
                  {filteredCosmetics.map((item) => {
                    const owned = isItemOwned(item.id);
                    const isEquipped = Boolean(ownedMap.get(item.id)?.is_equipped);
                    return (
                      <CosmeticShopTile
                        key={item.id}
                        item={item}
                        profile={profile}
                        owned={owned}
                        isEquipped={isEquipped}
                        language={language}
                        canAfford={effectiveCoins >= item.coin_price}
                        isBusy={isBusy}
                        onTryOn={() => setTryOnItem(item)}
                        onBuy={() => requestBuyCosmetic(item)}
                        onToggleEquip={(equip) =>
                          equipMutation.mutate({ shopItemId: item.id, equip })
                        }
                      />
                    );
                  })}
                </div>
              )}
            </div>
          ) : filteredCosmetics.length === 0 ? (
            <div className="flex flex-1 items-center justify-center">
              <p className="w-full rounded-2xl border border-dashed border-white/10 bg-surface-950/50 py-16 text-center text-xs text-slate-500">
                {t("shop.emptyCategory")}
              </p>
            </div>
          ) : (
            <div className="relative flex flex-1 items-center">
              {showScrollArrows && (
                <>
                  <button
                    type="button"
                    aria-label="Scroll left"
                    onClick={() => scrollShelf(-460)}
                    className="absolute -left-2 top-1/2 z-20 hidden -translate-y-1/2 rounded-full border border-white/15 bg-surface-950/90 p-2 text-slate-200 shadow-xl hover:border-amber-400/60 hover:text-amber-300 lg:flex"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Scroll right"
                    onClick={() => scrollShelf(460)}
                    className="absolute -right-2 top-1/2 z-20 hidden -translate-y-1/2 rounded-full border border-white/15 bg-surface-950/90 p-2 text-slate-200 shadow-xl hover:border-amber-400/60 hover:text-amber-300 lg:flex"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}

              <div
                ref={shelfRef}
                className="bommel-scroll grid w-full grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-none lg:auto-cols-[228px] lg:grid-flow-col lg:grid-rows-2 lg:overflow-x-auto lg:pb-2"
              >
                {(() => {
                  const firstColCards: React.ReactNode[] = [];
                  let restStartIdx = 0;

                  if (spotlightItem && regularCosmetics.length >= 2) {
                    for (let i = 0; i < 2; i += 1) {
                      const item = regularCosmetics[i];
                      const owned = isItemOwned(item.id);
                      const isEquipped = Boolean(ownedMap.get(item.id)?.is_equipped);
                      firstColCards.push(
                        <CosmeticShopTile
                          key={item.id}
                          item={item}
                          profile={profile}
                          owned={owned}
                          isEquipped={isEquipped}
                          language={language}
                          canAfford={effectiveCoins >= item.coin_price}
                          isBusy={isBusy}
                          onTryOn={() => setTryOnItem(item)}
                          onBuy={() => requestBuyCosmetic(item)}
                          onToggleEquip={(equip) =>
                            equipMutation.mutate({ shopItemId: item.id, equip })
                          }
                        />,
                      );
                    }
                    restStartIdx = 2;
                  }

                  const remainingItems = regularCosmetics.slice(restStartIdx);

                  return (
                    <>
                      {firstColCards}

                      {spotlightItem && (
                        <CosmeticShopTile
                          key={`spotlight-${spotlightItem.id}`}
                          item={spotlightItem}
                          profile={profile}
                          owned={isItemOwned(spotlightItem.id)}
                          isEquipped={Boolean(ownedMap.get(spotlightItem.id)?.is_equipped)}
                          language={language}
                          canAfford={effectiveCoins >= spotlightItem.coin_price}
                          isBusy={isBusy}
                          spotlight
                          onTryOn={() => setTryOnItem(spotlightItem)}
                          onBuy={() => requestBuyCosmetic(spotlightItem)}
                          onToggleEquip={(equip) =>
                            equipMutation.mutate({ shopItemId: spotlightItem.id, equip })
                          }
                        />
                      )}

                      {remainingItems.map((item) => {
                        const owned = isItemOwned(item.id);
                        const isEquipped = Boolean(ownedMap.get(item.id)?.is_equipped);
                        return (
                          <CosmeticShopTile
                            key={item.id}
                            item={item}
                            profile={profile}
                            owned={owned}
                            isEquipped={isEquipped}
                            language={language}
                            canAfford={effectiveCoins >= item.coin_price}
                            isBusy={isBusy}
                            onTryOn={() => setTryOnItem(item)}
                            onBuy={() => requestBuyCosmetic(item)}
                            onToggleEquip={(equip) =>
                              equipMutation.mutate({ shopItemId: item.id, equip })
                            }
                          />
                        );
                      })}
                    </>
                  );
                })()}
              </div>
            </div>
          )}
        </section>
      </div>

      <ShopTryOnModal
        item={tryOnItem}
        profile={profile}
        equipped={equipped}
        owned={tryOnItem ? isItemOwned(tryOnItem.id) : false}
        isEquipped={tryOnItem ? Boolean(ownedMap.get(tryOnItem.id)?.is_equipped) : false}
        language={language}
        canAfford={tryOnItem ? effectiveCoins >= tryOnItem.coin_price : false}
        isBusy={isBusy}
        onClose={() => setTryOnItem(null)}
        onBuy={(item) => requestBuyCosmetic(item)}
        onToggleEquip={(item, equip) => equipMutation.mutate({ shopItemId: item.id, equip })}
      />

      <ShopConfirmBuyModal
        target={pendingPurchase}
        currentCoins={effectiveCoins}
        language={language}
        isPending={buyPackMutation.isPending || buyCosmeticMutation.isPending}
        onCancel={() => setPendingPurchase(null)}
        onConfirm={confirmPendingPurchase}
      />
    </div>
  );
}
