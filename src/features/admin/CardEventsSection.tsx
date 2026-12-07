import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Cake,
  Calendar,
  CheckSquare,
  Crown,
  EyeOff,
  Flame,
  Ghost,
  Heart,
  Moon,
  PartyPopper,
  Plus,
  Save,
  Search,
  Snowflake,
  Sparkles,
  Square,
  Star,
  Trash2,
} from "lucide-react";
import { useCardImage } from "@/hooks/useCardImage";
import { useInView } from "@/hooks/useInView";
import { cardEventService } from "@/services/cardEventService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { CardEventPullMode, CardEventRecord, CardRecord, CatalogSnapshot } from "@/types/domain";

const SEASON_PRESETS = [
  { tag: "halloween", label: "Halloween", color: "#f97316", icon: "ghost" },
  { tag: "christmas", label: "Christmas", color: "#38bdf8", icon: "snowflake" },
  { tag: "april-fools", label: "April Fools", color: "#a855f7", icon: "party" },
  { tag: "birthday", label: "Birthday", color: "#ec4899", icon: "cake" },
  { tag: "anniversary", label: "Anniversary", color: "#f59e0b", icon: "crown" },
  { tag: "summer", label: "Summer", color: "#eab308", icon: "flame" },
  { tag: "winter", label: "Winter", color: "#60a5fa", icon: "snowflake" },
  { tag: "seasonal", label: "Custom Seasonal", color: "#10b981", icon: "sparkles" },
];

const BADGE_ICON_OPTIONS = [
  { id: "sparkles", label: "Sparkles", Icon: Sparkles },
  { id: "ghost", label: "Ghost", Icon: Ghost },
  { id: "snowflake", label: "Snowflake", Icon: Snowflake },
  { id: "cake", label: "Cake", Icon: Cake },
  { id: "party", label: "Party", Icon: PartyPopper },
  { id: "flame", label: "Flame", Icon: Flame },
  { id: "crown", label: "Crown", Icon: Crown },
  { id: "star", label: "Star", Icon: Star },
  { id: "heart", label: "Heart", Icon: Heart },
  { id: "moon", label: "Moon", Icon: Moon },
];

function EventCardThumb({ card }: { card: CardRecord }) {
  const { ref, hasEnteredView } = useInView<HTMLDivElement>("180px");
  const { src } = useCardImage(card, "thumb", hasEnteredView);
  return (
    <div ref={ref} className="h-9 w-16 shrink-0 overflow-hidden rounded bg-surface-900 ring-1 ring-white/10">
      {src && <img src={src} alt={card.name} decoding="async" className="h-full w-full object-cover" />}
    </div>
  );
}

function toDatetimeLocal(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocal(val: string): string | null {
  if (!val.trim()) return null;
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function eventStatusBadge(ev: CardEventRecord, language: "de" | "en"): { label: string; cls: string } {
  const now = Date.now();
  const startsMs = ev.starts_at ? new Date(ev.starts_at).getTime() : null;
  const endsMs = ev.ends_at ? new Date(ev.ends_at).getTime() : null;
  if (!ev.is_active) {
    return {
      label: language === "de" ? "Entwurf / Versteckt" : "Draft / Hidden",
      cls: "border-slate-600/50 bg-slate-800/80 text-slate-300",
    };
  }
  if (endsMs !== null && endsMs <= now) {
    return {
      label: language === "de" ? "Beendet" : "Ended",
      cls: "border-rose-500/40 bg-rose-500/15 text-rose-200",
    };
  }
  if (startsMs !== null && startsMs > now) {
    return {
      label: language === "de" ? "Geplant" : "Scheduled",
      cls: "border-sky-400/50 bg-sky-500/15 text-sky-200",
    };
  }
  return {
    label: "Live",
    cls: "border-emerald-400/60 bg-emerald-500/20 text-emerald-200",
  };
}

export function CardEventsSection({ catalog }: { catalog: CatalogSnapshot }) {
  const language = useUiStore((s) => s.language);
  const pushToast = useToastStore((s) => s.push);
  const queryClient = useQueryClient();

  const eventsQuery = useQuery({
    queryKey: ["admin-card-events"],
    queryFn: () => cardEventService.listEvents(),
    staleTime: 1000 * 30,
  });

  const cardsQuery = useQuery({
    queryKey: ["admin-assignable-event-cards"],
    queryFn: () => cardEventService.listAssignableCards(),
    staleTime: 1000 * 30,
  });

  const events = eventsQuery.data ?? [];
  const allCards = cardsQuery.data ?? catalog.cards;
  const rarityMap = useMemo(() => new Map(catalog.rarities.map((r) => [r.id, r])), [catalog.rarities]);

  const [selectedEventId, setSelectedEventId] = useState<string | "new">("new");
  const [nameEn, setNameEn] = useState("");
  const [nameDe, setNameDe] = useState("");
  const [slug, setSlug] = useState("");
  const [descEn, setDescEn] = useState("");
  const [descDe, setDescDe] = useState("");
  const [seasonTag, setSeasonTag] = useState("seasonal");
  const [accentColor, setAccentColor] = useState("#f59e0b");
  const [badgeIcon, setBadgeIcon] = useState("sparkles");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [isActive, setIsActive] = useState(false);
  const [showInIndex, setShowInIndex] = useState(false);
  const [keepCardsHidden, setKeepCardsHidden] = useState(true);
  const [pullMode, setPullMode] = useState<CardEventPullMode>("event_pack_only");
  const [packPrice, setPackPrice] = useState(150);
  const [packLimit, setPackLimit] = useState(10);
  const [cooldownHours, setCooldownHours] = useState(0);
  const [guaranteedCards, setGuaranteedCards] = useState(1);
  const [dropMultiplier, setDropMultiplier] = useState(1);
  const [bannerUrl, setBannerUrl] = useState("");
  const [packSkinUrl, setPackSkinUrl] = useState("");
  const [selectedCardIds, setSelectedCardIds] = useState<string[]>([]);
  const [cardSearch, setCardSearch] = useState("");
  const [cardFilter, setCardFilter] = useState<"all" | "assigned" | "unassigned" | "hidden">("all");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const selectedEvent = useMemo(
    () => (selectedEventId === "new" ? null : events.find((e) => e.id === selectedEventId) ?? null),
    [events, selectedEventId],
  );

  const loadDraft = (ev: CardEventRecord | null) => {
    if (!ev) {
      setNameEn("");
      setNameDe("");
      setSlug("");
      setDescEn("");
      setDescDe("");
      setSeasonTag("seasonal");
      setAccentColor("#f59e0b");
      setBadgeIcon("sparkles");
      setStartsAt("");
      setEndsAt("");
      setIsActive(false);
      setShowInIndex(false);
      setKeepCardsHidden(true);
      setPullMode("event_pack_only");
      setPackPrice(150);
      setPackLimit(10);
      setCooldownHours(0);
      setGuaranteedCards(1);
      setDropMultiplier(1);
      setBannerUrl("");
      setPackSkinUrl("");
      setSelectedCardIds([]);
      return;
    }
    setNameEn(ev.name_en);
    setNameDe(ev.name_de);
    setSlug(ev.slug);
    setDescEn(ev.description_en);
    setDescDe(ev.description_de);
    setSeasonTag(ev.season_tag);
    setAccentColor(ev.accent_color || "#f59e0b");
    setBadgeIcon(ev.badge_icon || "sparkles");
    setStartsAt(toDatetimeLocal(ev.starts_at));
    setEndsAt(toDatetimeLocal(ev.ends_at));
    setIsActive(ev.is_active);
    setShowInIndex(ev.show_in_index);
    setKeepCardsHidden(true);
    setPullMode(ev.pull_mode);
    setPackPrice(ev.event_pack_price);
    setPackLimit(ev.event_pack_limit);
    setCooldownHours(ev.event_pack_cooldown_hours);
    setGuaranteedCards(ev.event_pack_guaranteed_event_cards);
    setDropMultiplier(Number(ev.drop_weight_multiplier) || 1);
    setBannerUrl(ev.banner_image_url ?? "");
    setPackSkinUrl(ev.pack_skin_image_url ?? "");
    setSelectedCardIds(ev.card_ids ?? []);
  };

  useEffect(() => {
    if (selectedEvent) {
      loadDraft(selectedEvent);
    }
  }, [selectedEvent?.id]);

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin-card-events"] });
    void queryClient.invalidateQueries({ queryKey: ["admin-assignable-event-cards"] });
    void queryClient.invalidateQueries({ queryKey: ["catalog"] });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const saved = await cardEventService.upsertEvent({
        id: selectedEvent?.id ?? null,
        slug,
        name_de: nameDe || nameEn,
        name_en: nameEn || nameDe,
        description_de: descDe,
        description_en: descEn,
        season_tag: seasonTag,
        accent_color: accentColor,
        badge_icon: badgeIcon,
        starts_at: fromDatetimeLocal(startsAt),
        ends_at: fromDatetimeLocal(endsAt),
        is_active: isActive,
        show_in_index: showInIndex,
        keep_cards_hidden: keepCardsHidden,
        pull_mode: pullMode,
        event_pack_price: packPrice,
        event_pack_limit: packLimit,
        event_pack_cooldown_hours: cooldownHours,
        event_pack_guaranteed_event_cards: guaranteedCards,
        drop_weight_multiplier: dropMultiplier,
        banner_image_url: bannerUrl || null,
        pack_skin_image_url: packSkinUrl || null,
        sync_cards: true,
      });
      await cardEventService.assignCards(saved.id, selectedCardIds, keepCardsHidden);
      return saved;
    },
    onSuccess: (saved) => {
      setSelectedEventId(saved.id);
      invalidateAll();
      pushToast(language === "de" ? "Karten-Event gespeichert!" : "Card Event saved!", "success");
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed", "error"),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => cardEventService.deleteEvent(id),
    onSuccess: () => {
      setConfirmDeleteId(null);
      setSelectedEventId("new");
      loadDraft(null);
      invalidateAll();
      pushToast(language === "de" ? "Event gelöscht" : "Card Event deleted", "success");
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed", "error"),
  });

  const filteredCards = useMemo(() => {
    const q = cardSearch.trim().toLowerCase();
    const assignedSet = new Set(selectedCardIds);
    return allCards.filter((card) => {
      if (cardFilter === "assigned" && !assignedSet.has(card.id)) return false;
      if (cardFilter === "unassigned" && card.event_id !== null) return false;
      if (cardFilter === "hidden" && !card.is_hidden) return false;
      if (!q) return true;
      return (
        card.name.toLowerCase().includes(q) ||
        String(card.rank).includes(q) ||
        (card.seasonal_tag ?? "").toLowerCase().includes(q)
      );
    });
  }, [allCards, cardFilter, cardSearch, selectedCardIds]);

  const toggleCardSelection = (cardId: string) => {
    setSelectedCardIds((prev) =>
      prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId],
    );
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-amber-500/25 bg-gradient-to-r from-amber-500/10 via-surface-900 to-fuchsia-500/10 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-amber-400" />
              <h2 className="text-base font-black text-white">
                {language === "de"
                  ? "Karten-Events & Saisonale Event-Packs"
                  : "Card Events & Seasonal Event Packs"}
              </h2>
            </div>
            <p className="max-w-3xl text-xs text-slate-300">
              {language === "de"
                ? "Erstelle zeitbegrenzte Saison-Events (Halloween, Weihnachten, Geburtstage usw.) und weise Karten zu. Inaktive Events und als versteckt markierte Event-Karten erscheinen nirgendwo öffentlich und können außerhalb des aktiven Fensters nicht gezogen werden."
                : "Configure limited-time seasonal events (Halloween, Christmas, birthdays, anniversaries) and assign cards. Inactive events and hidden event cards do not appear anywhere publicly and cannot be pulled outside their active window."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedEventId("new");
              loadDraft(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-black text-surface-950 hover:bg-amber-400"
          >
            <Plus className="h-3.5 w-3.5" />
            {language === "de" ? "Neues Karten-Event" : "New Card Event"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-2.5 lg:col-span-4">
          <div className="rounded-2xl border border-white/[0.07] bg-surface-900 p-3">
            <p className="mb-2.5 px-1 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              {language === "de" ? `Konfigurierte Events (${events.length})` : `Configured Events (${events.length})`}
            </p>
            {eventsQuery.isLoading ? (
              <p className="py-6 text-center text-xs text-slate-500">Loading…</p>
            ) : events.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 py-8 text-center text-xs text-slate-500">
                {language === "de" ? "Noch keine Karten-Events erstellt." : "No card events yet."}
              </p>
            ) : (
              <div className="space-y-2">
                {events.map((ev) => {
                  const status = eventStatusBadge(ev, language);
                  const active = selectedEventId === ev.id;
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setSelectedEventId(ev.id)}
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        active
                          ? "border-amber-400/60 bg-amber-500/10"
                          : "border-white/10 bg-surface-800/70 hover:border-white/25"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: ev.accent_color || "#f59e0b" }}
                            />
                            <p className="truncate text-sm font-bold text-white">
                              {language === "de" ? ev.name_de : ev.name_en}
                            </p>
                          </div>
                          <p className="mt-1 font-mono text-[10px] text-slate-400">
                            #{ev.season_tag} · {ev.card_count ?? ev.card_ids?.length ?? 0}{" "}
                            {language === "de" ? "Karten" : "cards"}
                          </p>
                        </div>
                        <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${status.cls}`}>
                          {status.label}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-4 lg:col-span-8">
          <div className="space-y-5 rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
              <div className="flex items-center gap-2">
                <span
                  className="h-4 w-4 rounded-md ring-1 ring-white/20"
                  style={{ backgroundColor: accentColor }}
                />
                <h3 className="text-sm font-black text-white">
                  {selectedEvent
                    ? language === "de"
                      ? `Event bearbeiten: ${selectedEvent.name_de}`
                      : `Edit Event: ${selectedEvent.name_en}`
                    : language === "de"
                      ? "Neues Karten-Event erstellen"
                      : "Create New Card Event"}
                </h3>
              </div>
              {selectedEvent && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(selectedEvent.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  {language === "de" ? "Löschen" : "Delete"}
                </button>
              )}
            </div>

            {confirmDeleteId === selectedEvent?.id && selectedEvent && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/45 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-100">
                <span>
                  {language === "de"
                    ? "Dieses Event löschen? Zugewiesene Karten werden vom Event gelöst."
                    : "Delete this event? Assigned cards will be detached from this event."}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(null)}
                    className="rounded-lg border border-white/15 px-2.5 py-1 font-bold text-slate-200"
                  >
                    {language === "de" ? "Abbrechen" : "Cancel"}
                  </button>
                  <button
                    type="button"
                    disabled={deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate(selectedEvent.id)}
                    className="rounded-lg bg-rose-500 px-3 py-1 font-bold text-white hover:bg-rose-400"
                  >
                    {language === "de" ? "Endgültig löschen" : "Confirm Delete"}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-3">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                {language === "de" ? "Identität & Saisonales Theme" : "Identity & Seasonal Theme"}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {SEASON_PRESETS.map((preset) => (
                  <button
                    key={preset.tag}
                    type="button"
                    onClick={() => {
                      setSeasonTag(preset.tag);
                      setAccentColor(preset.color);
                      setBadgeIcon(preset.icon);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                      seasonTag === preset.tag
                        ? "border-amber-400/65 bg-amber-500/15 text-amber-200"
                        : "border-white/10 bg-surface-800 text-slate-300 hover:border-white/25"
                    }`}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: preset.color }} />
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Name (EN)</span>
                  <input
                    value={nameEn}
                    onChange={(e) => setNameEn(e.target.value)}
                    placeholder="Halloween Spooktacular"
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-xs text-white focus:border-amber-400/60 focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Name (DE)</span>
                  <input
                    value={nameDe}
                    onChange={(e) => setNameDe(e.target.value)}
                    placeholder="Halloween Grusel-Event"
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-xs text-white focus:border-amber-400/60 focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Slug & Seasonal Tag</span>
                  <div className="flex gap-1.5">
                    <input
                      value={slug}
                      onChange={(e) => setSlug(e.target.value)}
                      placeholder="auto-slug"
                      className="w-1/2 rounded-xl border border-white/10 bg-surface-950 px-2.5 py-2 font-mono text-xs text-white focus:border-amber-400/60 focus:outline-none"
                    />
                    <input
                      value={seasonTag}
                      onChange={(e) => setSeasonTag(e.target.value)}
                      placeholder="tag"
                      className="w-1/2 rounded-xl border border-white/10 bg-surface-950 px-2.5 py-2 font-mono text-xs text-amber-200 focus:border-amber-400/60 focus:outline-none"
                    />
                  </div>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Description (EN)</span>
                  <input
                    value={descEn}
                    onChange={(e) => setDescEn(e.target.value)}
                    placeholder="Limited-time cards pullable only during this event window."
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-xs text-white focus:border-amber-400/60 focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Beschreibung (DE)</span>
                  <input
                    value={descDe}
                    onChange={(e) => setDescDe(e.target.value)}
                    placeholder="Zeitlich begrenzte Karten nur während des Events ziehbar."
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-xs text-white focus:border-amber-400/60 focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">
                    {language === "de" ? "Akzentfarbe" : "Accent Color"}
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={accentColor}
                      onChange={(e) => setAccentColor(e.target.value)}
                      className="h-9 w-11 cursor-pointer rounded-lg border border-white/10 bg-surface-950 p-1"
                    />
                    <input
                      value={accentColor}
                      onChange={(e) => setAccentColor(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 font-mono text-xs text-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <span className="text-[11px] font-semibold text-slate-400">Badge Icon</span>
                  <div className="flex flex-wrap gap-1.5">
                    {BADGE_ICON_OPTIONS.map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        title={label}
                        onClick={() => setBadgeIcon(id)}
                        className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                          badgeIcon === id
                            ? "border-amber-400 bg-amber-500/20 text-amber-200"
                            : "border-white/10 bg-surface-950 text-slate-400 hover:text-white"
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-3 border-t border-white/[0.06] pt-4">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                {language === "de" ? "Zeitfenster, Sichtbarkeit & Pull-Regeln" : "Schedule, Visibility & Pull Rules"}
              </p>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">
                    {language === "de" ? "Startzeit (optional)" : "Starts At (optional)"}
                  </span>
                  <input
                    type="datetime-local"
                    value={startsAt}
                    onChange={(e) => setStartsAt(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-xs text-white focus:border-amber-400/60 focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">
                    {language === "de" ? "Endzeit (optional)" : "Ends At (optional)"}
                  </span>
                  <input
                    type="datetime-local"
                    value={endsAt}
                    onChange={(e) => setEndsAt(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-xs text-white focus:border-amber-400/60 focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/10 bg-surface-950/70 px-3 py-2.5 text-xs">
                  <span className="font-semibold text-slate-200">
                    {language === "de" ? "Event Aktiv" : "Event Active"}
                  </span>
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-4 w-4 accent-amber-500"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/10 bg-surface-950/70 px-3 py-2.5 text-xs">
                  <span className="font-semibold text-slate-200">
                    {language === "de" ? "Im Index zeigen" : "Show in Index"}
                  </span>
                  <input
                    type="checkbox"
                    checked={showInIndex}
                    onChange={(e) => setShowInIndex(e.target.checked)}
                    className="h-4 w-4 accent-amber-500"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-white/10 bg-surface-950/70 px-3 py-2.5 text-xs">
                  <span className="font-semibold text-slate-200">
                    {language === "de" ? "Karten verstecken (Entwurf)" : "Keep Cards Hidden"}
                  </span>
                  <input
                    type="checkbox"
                    checked={keepCardsHidden}
                    onChange={(e) => setKeepCardsHidden(e.target.checked)}
                    className="h-4 w-4 accent-amber-500"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-[11px] font-semibold text-slate-400">
                    {language === "de" ? "Pull-Modus" : "Pull Mode"}
                  </span>
                  <select
                    value={pullMode}
                    onChange={(e) => setPullMode(e.target.value as CardEventPullMode)}
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-xs text-white focus:border-amber-400/60 focus:outline-none"
                  >
                    <option value="event_pack_only">Event Pack Only</option>
                    <option value="classic_and_event">Classic + Event Pack</option>
                    <option value="classic_only">Classic Packs Only (Timed)</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Pack Price</span>
                  <input
                    type="number"
                    min={0}
                    value={packPrice}
                    onChange={(e) => setPackPrice(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-xs text-white focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Pack Limit</span>
                  <input
                    type="number"
                    min={0}
                    value={packLimit}
                    onChange={(e) => setPackLimit(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-xs text-white focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Guaranteed</span>
                  <input
                    type="number"
                    min={0}
                    max={5}
                    value={guaranteedCards}
                    onChange={(e) => setGuaranteedCards(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-xs text-white focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Cooldown (h)</span>
                  <input
                    type="number"
                    min={0}
                    value={cooldownHours}
                    onChange={(e) => setCooldownHours(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-xs text-white focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Drop Mult (x)</span>
                  <input
                    type="number"
                    step={0.1}
                    min={0.1}
                    max={10}
                    value={dropMultiplier}
                    onChange={(e) => setDropMultiplier(Math.max(0.1, Number(e.target.value) || 1))}
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-xs text-white focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Banner URL (opt.)</span>
                  <input
                    value={bannerUrl}
                    onChange={(e) => setBannerUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-xs text-white focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Pack Art URL (opt.)</span>
                  <input
                    value={packSkinUrl}
                    onChange={(e) => setPackSkinUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-xs text-white focus:outline-none"
                  />
                </label>
              </div>
            </div>

            <div className="space-y-3 border-t border-white/[0.06] pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                    {language === "de"
                      ? `Zugewiesene Event-Karten (${selectedCardIds.length})`
                      : `Assigned Event Cards (${selectedCardIds.length})`}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {language === "de"
                      ? "Wähle die Karten aus, die zu diesem Saison-Event gehören."
                      : "Select the cards belonging to this seasonal event."}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(["all", "assigned", "unassigned", "hidden"] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setCardFilter(f)}
                      className={`rounded-lg border px-2.5 py-1 text-[10px] font-bold uppercase ${
                        cardFilter === f
                          ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                          : "border-white/10 bg-surface-950 text-slate-400 hover:text-white"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
                <input
                  value={cardSearch}
                  onChange={(e) => setCardSearch(e.target.value)}
                  placeholder={language === "de" ? "Karten suchen (Name oder Rang)…" : "Search cards by name or rank…"}
                  className="w-full rounded-xl border border-white/10 bg-surface-950 py-2 pl-9 pr-3 text-xs text-white focus:border-amber-400/60 focus:outline-none"
                />
              </div>

              <div className="bommel-scroll max-h-72 space-y-1.5 overflow-y-auto pr-1">
                {filteredCards.map((card) => {
                  const checked = selectedCardIds.includes(card.id);
                  const rarity = rarityMap.get(card.rarity_id);
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => toggleCardSelection(card.id)}
                      className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left text-xs transition ${
                        checked
                          ? "border-amber-400/55 bg-amber-500/10"
                          : "border-white/[0.06] bg-surface-950/60 hover:border-white/20"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {checked ? (
                          <CheckSquare className="h-4 w-4 shrink-0 text-amber-400" />
                        ) : (
                          <Square className="h-4 w-4 shrink-0 text-slate-500" />
                        )}
                        <EventCardThumb card={card} />
                        <div className="min-w-0">
                          <p className="truncate font-bold text-white">
                            #{card.rank} {card.name}
                          </p>
                          <p className="text-[10px] text-slate-400">
                            {rarity ? (language === "de" ? rarity.name_de : rarity.name_en) : ""}
                            {card.seasonal_tag ? ` · #${card.seasonal_tag}` : ""}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {card.is_hidden && (
                          <span className="inline-flex items-center gap-1 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">
                            <EyeOff className="h-3 w-3" /> Hidden
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 border-t border-white/[0.06] pt-4">
              <button
                type="button"
                disabled={saveMutation.isPending || (!nameEn.trim() && !nameDe.trim())}
                onClick={() => saveMutation.mutate()}
                className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-black text-surface-950 hover:bg-amber-400 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {saveMutation.isPending
                  ? language === "de"
                    ? "Speichert…"
                    : "Saving…"
                  : language === "de"
                    ? "Event & Karten speichern"
                    : "Save Event & Cards"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
