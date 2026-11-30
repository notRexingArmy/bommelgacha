import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, Clock, Heart, ListOrdered, Sparkles, Star, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useUiStore } from "@/stores/uiStore";
import {
  DEFAULT_PROFILE_SECTION_ORDER,
  type CardRecord,
  type ProfileRecord,
  type ProfileSectionKey,
} from "@/types/domain";
import { ColorSwatchPicker } from "./ColorSwatchPicker";
import { CustomizeBannerPicker } from "./CustomizeBannerPicker";
import { CustomizeProfilePreview } from "./CustomizeProfilePreview";
import { resolveBannerMode } from "./nameStyleUtils";

export function normalizeProfileSectionOrder(raw?: string[] | null): ProfileSectionKey[] {
  const valid = new Set<ProfileSectionKey>(DEFAULT_PROFILE_SECTION_ORDER);
  const out: ProfileSectionKey[] = [];
  if (Array.isArray(raw)) {
    for (const k of raw) {
      if (valid.has(k as ProfileSectionKey) && !out.includes(k as ProfileSectionKey)) {
        out.push(k as ProfileSectionKey);
      }
    }
  }
  for (const k of DEFAULT_PROFILE_SECTION_ORDER) {
    if (!out.includes(k)) out.push(k);
  }
  return out;
}

export interface ProfileCustomizationPayload {
  theme_color: string | null;
  name_color: string | null;
  name_gradient_to: string | null;
  name_glow: boolean;
  banner_mode: "default" | "gradient" | "card";
  banner_card_id: string | null;
  banner_gradient_from: string | null;
  banner_gradient_to: string | null;
  banner_position_y: number;
  banner_zoom: number;
  profile_section_order: ProfileSectionKey[];
}

interface CustomizeProfileModalProps {
  profile: ProfileRecord;
  ownedCards: CardRecord[];
  isSaving: boolean;
  onClose: () => void;
  onSave: (payload: ProfileCustomizationPayload) => void;
}

export function CustomizeProfileModal({
  profile,
  ownedCards,
  isSaving,
  onClose,
  onSave,
}: CustomizeProfileModalProps) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const [themeColor, setThemeColor] = useState<string | null>(profile.theme_color ?? null);
  const [nameColor, setNameColor] = useState<string | null>(profile.name_color ?? null);
  const [useGradient, setUseGradient] = useState(Boolean(profile.name_gradient_to));
  const [gradientTo, setGradientTo] = useState(profile.name_gradient_to ?? "#c084fc");
  const [nameGlow, setNameGlow] = useState(Boolean(profile.name_glow));
  const [bannerMode, setBannerMode] = useState<"default" | "gradient" | "card">(resolveBannerMode(profile));
  const [bannerCardId, setBannerCardId] = useState<string | null>(
    profile.banner_card_id ?? ownedCards[0]?.id ?? null,
  );
  const [bannerGradFrom, setBannerGradFrom] = useState(profile.banner_gradient_from ?? "#312e81");
  const [bannerGradTo, setBannerGradTo] = useState(profile.banner_gradient_to ?? "#701a75");
  const [bannerPositionY, setBannerPositionY] = useState(profile.banner_position_y ?? 50);
  const [bannerZoom, setBannerZoom] = useState(profile.banner_zoom ?? 100);
  const [sectionOrder, setSectionOrder] = useState<ProfileSectionKey[]>(() =>
    normalizeProfileSectionOrder(profile.profile_section_order),
  );

  const moveSection = (index: number, delta: -1 | 1) => {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= sectionOrder.length) return;
    setSectionOrder((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const selectedBannerCard = bannerCardId
    ? ownedCards.find((c) => c.id === bannerCardId) ?? null
    : null;

  const handleResetAll = () => {
    setThemeColor(null);
    setNameColor(null);
    setUseGradient(false);
    setGradientTo("#c084fc");
    setNameGlow(false);
    setBannerMode("default");
    setBannerCardId(null);
    setBannerGradFrom("#312e81");
    setBannerGradTo("#701a75");
    setBannerPositionY(50);
    setBannerZoom(100);
    setSectionOrder([...DEFAULT_PROFILE_SECTION_ORDER]);
  };

  const handleSave = () => {
    onSave({
      theme_color: themeColor,
      name_color: nameColor,
      name_gradient_to: useGradient ? gradientTo : null,
      name_glow: nameGlow,
      banner_mode: bannerMode,
      banner_card_id: bannerMode === "card" ? bannerCardId : null,
      banner_gradient_from: bannerMode === "gradient" ? bannerGradFrom : null,
      banner_gradient_to: bannerMode === "gradient" ? bannerGradTo : null,
      banner_position_y: bannerPositionY,
      banner_zoom: bannerZoom,
      profile_section_order: sectionOrder,
    });
  };

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#14151b] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/[0.07] px-6 py-4">
          <h2 className="text-lg font-black tracking-tight text-white">{t("customize.title")}</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-surface-800 text-slate-300 hover:bg-surface-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="bommel-scroll flex-1 space-y-6 overflow-y-auto px-6 py-5">
          <CustomizeProfilePreview
            profile={profile}
            themeColor={themeColor}
            nameColor={nameColor}
            nameGradientTo={useGradient ? gradientTo : null}
            nameGlow={nameGlow}
            bannerMode={bannerMode}
            bannerCard={selectedBannerCard}
            bannerGradientFrom={bannerGradFrom}
            bannerGradientTo={bannerGradTo}
            bannerPositionY={bannerPositionY}
            bannerZoom={bannerZoom}
            onChangePositionY={setBannerPositionY}
            onChangeZoom={setBannerZoom}
          />

          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <ColorSwatchPicker
              title={t("customize.themeColor")}
              subtitle={t("customize.themeColorSub")}
              value={themeColor}
              onChange={setThemeColor}
            />

            <div className="space-y-3">
              <ColorSwatchPicker
                title={t("customize.nameColor")}
                subtitle={t("customize.nameColorSub")}
                value={nameColor}
                onChange={setNameColor}
              />

              <div className="space-y-2.5 rounded-xl border border-fuchsia-500/25 bg-fuchsia-950/15 p-3.5 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-slate-100">
                  <Sparkles className="h-3.5 w-3.5 text-fuchsia-400" />
                  <span>{t("customize.nameEffects")}</span>
                </div>

                <label className="flex cursor-pointer items-center gap-2.5 text-slate-200">
                  <input
                    type="checkbox"
                    checked={useGradient}
                    onChange={() => setUseGradient((v) => !v)}
                    className="h-4 w-4 accent-fuchsia-500"
                  />
                  <span>{t("customize.gradientTo")}</span>
                  <input
                    type="color"
                    value={gradientTo}
                    onChange={(e) => {
                      setGradientTo(e.target.value);
                      if (!useGradient) setUseGradient(true);
                    }}
                    className="h-7 w-9 cursor-pointer rounded border border-white/15 bg-transparent"
                  />
                </label>

                <label className="flex cursor-pointer items-center gap-2.5 text-slate-200">
                  <input
                    type="checkbox"
                    checked={nameGlow}
                    onChange={() => setNameGlow((v) => !v)}
                    className="h-4 w-4 accent-fuchsia-500"
                  />
                  <span>{t("customize.glow")}</span>
                </label>
              </div>
            </div>
          </div>

          <CustomizeBannerPicker
            ownedCards={ownedCards}
            bannerMode={bannerMode}
            selectedCardId={bannerCardId}
            gradientFrom={bannerGradFrom}
            gradientTo={bannerGradTo}
            onChangeMode={(mode) => {
              setBannerMode(mode);
              if (mode === "card" && !bannerCardId && ownedCards[0]) {
                setBannerCardId(ownedCards[0].id);
              }
            }}
            onSelectCard={setBannerCardId}
            onChangeGradientFrom={setBannerGradFrom}
            onChangeGradientTo={setBannerGradTo}
          />

          <div className="space-y-3 rounded-xl border border-white/[0.08] bg-surface-900/70 p-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="inline-flex items-center gap-1.5 font-extrabold text-white">
                  <ListOrdered className="h-4 w-4 text-amber-400" />
                  {language === "de" ? "Reihenfolge der Profilbereiche" : "Profile Section Order"}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  {language === "de"
                    ? "Ordne Favoriten, Seltenste Karten, Zuletzt gezogen und Wunschliste von oben nach unten."
                    : "Arrange Favorites, Rarest Cards, Recently Pulled, and Wishlist from top to bottom."}
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              {sectionOrder.map((key, idx) => {
                const meta =
                  key === "favorites"
                    ? { label: t("profile.favorites"), icon: Star, color: "text-amber-400" }
                    : key === "rarest"
                      ? {
                          label: language === "de" ? "Seltenste Karten" : "Rarest Cards",
                          icon: Sparkles,
                          color: "text-amber-300",
                        }
                      : key === "recent"
                        ? {
                            label: language === "de" ? "Zuletzt gezogen" : "Recently Pulled",
                            icon: Clock,
                            color: "text-sky-400",
                          }
                        : { label: t("wishlist.title"), icon: Heart, color: "text-rose-400" };
                const Icon = meta.icon;
                return (
                  <div
                    key={key}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-surface-950/80 px-3.5 py-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-5 w-5 items-center justify-center rounded-md bg-white/10 font-mono text-[10px] font-black text-slate-300">
                        {idx + 1}
                      </span>
                      <Icon className={`h-3.5 w-3.5 ${meta.color}`} />
                      <span className="font-bold text-slate-100">{meta.label}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveSection(idx, -1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-surface-800 text-slate-200 transition hover:bg-surface-700 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === sectionOrder.length - 1}
                        onClick={() => moveSection(idx, 1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-surface-800 text-slate-200 transition hover:bg-surface-700 disabled:cursor-not-allowed disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-white/[0.07] bg-[#101116] px-6 py-4">
          <button
            type="button"
            onClick={handleResetAll}
            className="rounded-xl border border-white/10 bg-surface-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-surface-700"
          >
            {t("customize.resetAll")}
          </button>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/10 bg-surface-800 px-4 py-2 text-xs font-bold text-slate-200 hover:bg-surface-700"
            >
              {t("bulk.cancel")}
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={handleSave}
              className="rounded-xl bg-gradient-to-r from-[#f06449] via-[#f58a3c] to-[#f7b733] px-5 py-2 text-xs font-extrabold text-surface-950 shadow-lg hover:brightness-110 disabled:opacity-45"
            >
              {t("profile.save")}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
