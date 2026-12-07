import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bug,
  Check,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Filter,
  Lock,
  Plus,
  Save,
  Search,
  Square,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import { PageLoadState } from "@/components/common/PageLoadState";
import { CardDetailModal } from "@/features/collection/CardDetailModal";
import { OwnersModal } from "@/features/index/OwnersModal";
import { useCardImage } from "@/hooks/useCardImage";
import { useCatalog } from "@/hooks/useCatalog";
import { useClickOutside } from "@/hooks/useClickOutside";
import { useCollectionData } from "@/hooks/useCollectionData";
import { useInView } from "@/hooks/useInView";
import { cardSetService } from "@/services/cardSetService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { CardRecord, CardSetRecord, CatalogSnapshot, ProfileRecord, RarityRecord } from "@/types/domain";
import { getRarityTierTheme } from "./cardSetTierStyles";

type SetSortMode = "name_asc" | "name_desc" | "points_desc" | "points_asc";

const SET_CARDS_PAGE_SIZE = 15;

function getCardRarityInlineStyle(rarity?: RarityRecord): {
  rankColor: string;
  pillBg: string;
  pillBorder: string;
  pillText: string;
} {
  if (!rarity) {
    return {
      rankColor: "#cbd5e1",
      pillBg: "rgba(30, 41, 59, 0.75)",
      pillBorder: "rgba(148, 163, 184, 0.35)",
      pillText: "#cbd5e1",
    };
  }
  const cfg = (rarity.style_config ?? {}) as Record<string, unknown>;
  const theme = getRarityTierTheme(rarity);
  if (rarity.border_effect_type === "rainbow_animated") {
    return {
      rankColor: "#f472b6",
      pillBg: String(cfg.badgeBg ?? theme.pillBg),
      pillBorder: theme.pillBorder,
      pillText: String(cfg.badgeText ?? "#f5d0fe"),
    };
  }
  if (rarity.border_effect_type === "lightning") {
    const col = String(cfg.defaultColor ?? "#38bdf8");
    return {
      rankColor: col,
      pillBg: String(cfg.badgeBg ?? theme.pillBg),
      pillBorder: theme.pillBorder,
      pillText: String(cfg.badgeText ?? "#7dd3fc"),
    };
  }
  if (rarity.border_effect_type === "gradient_vertical") {
    return {
      rankColor: "#fb7185",
      pillBg: String(cfg.badgeBg ?? theme.pillBg),
      pillBorder: theme.pillBorder,
      pillText: String(cfg.badgeText ?? "#fdba74"),
    };
  }
  if (rarity.border_effect_type === "metallic_shine") {
    return {
      rankColor: "#facc15",
      pillBg: String(cfg.badgeBg ?? theme.pillBg),
      pillBorder: theme.pillBorder,
      pillText: String(cfg.badgeText ?? "#fde047"),
    };
  }
  if (rarity.is_secret || rarity.slug === "secret") {
    return {
      rankColor: "#c084fc",
      pillBg: String(cfg.badgeBg ?? theme.pillBg),
      pillBorder: theme.pillBorder,
      pillText: String(cfg.badgeText ?? "#e9d5ff"),
    };
  }
  const textCol = String(cfg.badgeText ?? cfg.color ?? theme.accentHex);
  return {
    rankColor: textCol,
    pillBg: String(cfg.badgeBg ?? theme.pillBg),
    pillBorder: theme.pillBorder,
    pillText: textCol,
  };
}

function SetDetailCardBannerRow({
  card,
  rarity,
  owned,
  language,
  onClick,
}: {
  card: CardRecord;
  rarity?: RarityRecord;
  owned: boolean;
  language: "de" | "en";
  onClick: () => void;
}) {
  const { ref, hasEnteredView } = useInView<HTMLButtonElement>("160px");
  const { src } = useCardImage(card, "thumb", hasEnteredView);
  const pts = card.custom_point_value ?? rarity?.base_point_value ?? 0;
  const rarityStyle = getCardRarityInlineStyle(rarity);
  const rarityName = rarity ? (language === "de" ? rarity.name_de : rarity.name_en) : "";

  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      className={`group relative flex h-16 w-full items-center justify-between overflow-hidden rounded-xl border px-4 text-left transition ${
        owned
          ? "border-emerald-400/50 bg-surface-950 hover:border-emerald-300"
          : "border-white/10 bg-surface-950 hover:border-white/30"
      }`}
    >
      {src && (
        <img
          src={src}
          alt={card.name}
          decoding="async"
          className={`pointer-events-none absolute inset-y-0 right-0 h-full w-3/4 object-cover transition-transform duration-300 group-hover:scale-105 ${
            owned ? "opacity-65" : "opacity-35 grayscale"
          }`}
        />
      )}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background: owned
            ? "linear-gradient(90deg, rgba(11,12,15,0.97) 0%, rgba(11,12,15,0.88) 38%, rgba(11,12,15,0.28) 100%)"
            : "linear-gradient(90deg, rgba(11,12,15,0.98) 0%, rgba(11,12,15,0.9) 45%, rgba(11,12,15,0.5) 100%)",
        }}
      />

      <div className="relative z-10 flex min-w-0 items-center gap-3.5 pr-3">
        <span
          className={`w-14 shrink-0 font-mono text-base font-black drop-shadow ${
            card.rank === 69 ? "rank-69-number" : ""
          }`}
          style={card.rank === 69 ? undefined : { color: rarityStyle.rankColor }}
        >
          #{card.rank}
        </span>
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-2">
            <p className="truncate text-sm font-black text-white drop-shadow">{card.name}</p>
            {rarityName && (
              <span
                className="shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-black uppercase tracking-wider"
                style={{
                  backgroundColor: rarityStyle.pillBg,
                  borderColor: rarityStyle.pillBorder,
                  color: rarityStyle.pillText,
                }}
              >
                {rarityName}
              </span>
            )}
          </div>
          <p className="font-mono text-[11px] font-semibold text-slate-300">
            +{pts.toLocaleString()} {language === "de" ? "Punkte" : "points"}
          </p>
        </div>
      </div>

      <span
        className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${
          owned
            ? "border-emerald-300 bg-emerald-500 text-surface-950 shadow-[0_0_12px_rgba(16,185,129,0.55)]"
            : "border-white/15 bg-black/60 text-slate-500"
        }`}
      >
        {owned ? <Check className="h-4 w-4 stroke-[3]" /> : <Lock className="h-3.5 w-3.5" />}
      </span>
    </button>
  );
}

function BuilderCardThumb({ card }: { card: CardRecord }) {
  const { ref, hasEnteredView } = useInView<HTMLDivElement>("120px");
  const { src } = useCardImage(card, "thumb", hasEnteredView);
  return (
    <div ref={ref} className="h-8 w-14 shrink-0 overflow-hidden rounded bg-surface-900 ring-1 ring-white/10">
      {src && <img src={src} alt={card.name} decoding="async" className="h-full w-full object-cover" />}
    </div>
  );
}

export function SetsPage({ profile }: { profile: ProfileRecord }) {
  const language = useUiStore((s) => s.language);
  const openProfile = useUiStore((s) => s.openProfile);
  const pushToast = useToastStore((s) => s.push);
  const queryClient = useQueryClient();
  const catalogQuery = useCatalog();
  const { userCards: userCardsQuery, pendingTradeSet, toggleFavorite, dismantleCard } = useCollectionData(
    profile.id,
    { loadCards: true },
  );

  const setsQuery = useQuery({
    queryKey: ["card-sets"],
    queryFn: () => cardSetService.listSets(),
    staleTime: 1000 * 30,
  });

  const [search, setSearch] = useState("");
  const [sortMode, setSortMode] = useState<SetSortMode>("name_asc");
  const [onlyWithProgress, setOnlyWithProgress] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [selectedSetId, setSelectedSetId] = useState<string | null>(null);
  const [cardsPage, setCardsPage] = useState(0);
  const filterRef = useRef<HTMLDivElement | null>(null);
  useClickOutside(filterRef, filterOpen, () => setFilterOpen(false));

  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingSetId, setEditingSetId] = useState<string | null>(null);
  const [nameEn, setNameEn] = useState("");
  const [nameDe, setNameDe] = useState("");
  const [descEn, setDescEn] = useState("");
  const [descDe, setDescDe] = useState("");
  const [rarityId, setRarityId] = useState<string>("");
  const [isActive, setIsActive] = useState(true);
  const [pickedCardIds, setPickedCardIds] = useState<string[]>([]);
  const [cardSearch, setCardSearch] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [detailCardId, setDetailCardId] = useState<string | null>(null);
  const [ownersCard, setOwnersCard] = useState<CardRecord | null>(null);

  const catalog: CatalogSnapshot | undefined = catalogQuery.data;
  const userCards = userCardsQuery.data ?? [];
  const sets = setsQuery.data ?? [];

  const ownedCardIdSet = useMemo(() => {
    const s = new Set<string>();
    for (const uc of userCards) s.add(uc.card_id);
    return s;
  }, [userCards]);

  const cardMap = useMemo(
    () => new Map((catalog?.cards ?? []).map((c) => [c.id, c])),
    [catalog?.cards],
  );
  const rarityMap = useMemo(
    () => new Map((catalog?.rarities ?? []).map((r) => [r.id, r])),
    [catalog?.rarities],
  );

  const enrichedSets = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = sets
      .map((s) => {
        const cards = s.card_ids
          .map((id) => cardMap.get(id))
          .filter((c): c is CardRecord => Boolean(c))
          .sort((a, b) => a.rank - b.rank);
        const ownedCount = cards.filter((c) => ownedCardIdSet.has(c.id)).length;
        const totalCount = cards.length;
        const title = language === "de" ? s.name_de : s.name_en;
        return { set: s, cards, ownedCount, totalCount, title };
      })
      .filter(({ title, ownedCount }) => {
        if (onlyWithProgress && ownedCount <= 0) return false;
        if (q && !title.toLowerCase().includes(q)) return false;
        return true;
      });

    list.sort((a, b) => {
      if (sortMode === "name_asc") return a.title.localeCompare(b.title);
      if (sortMode === "name_desc") return b.title.localeCompare(a.title);
      if (sortMode === "points_desc") return Number(b.set.bonus_points) - Number(a.set.bonus_points);
      return Number(a.set.bonus_points) - Number(b.set.bonus_points);
    });
    return list;
  }, [sets, cardMap, ownedCardIdSet, language, onlyWithProgress, search, sortMode]);

  const groupedTiers = useMemo(() => {
    const byRarity = new Map<string, typeof enrichedSets>();
    for (const item of enrichedSets) {
      const key = item.set.rarity_id && rarityMap.has(item.set.rarity_id) ? item.set.rarity_id : "__other__";
      const arr = byRarity.get(key) ?? [];
      arr.push(item);
      byRarity.set(key, arr);
    }

    const orderedRarities = [...(catalog?.rarities ?? [])].sort((a, b) => b.sort_order - a.sort_order);
    const groups: Array<{ key: string; label: string; rarity: RarityRecord | null; items: typeof enrichedSets }> = [];

    for (const r of orderedRarities) {
      const items = byRarity.get(r.id);
      if (!items || items.length === 0) continue;
      groups.push({
        key: r.id,
        label: `${language === "de" ? r.name_de : r.name_en} Tier`,
        rarity: r,
        items,
      });
    }

    const otherItems = byRarity.get("__other__");
    if (otherItems && otherItems.length > 0) {
      groups.push({
        key: "__other__",
        label: language === "de" ? "Sonstige Sets" : "Special Tier",
        rarity: null,
        items: otherItems,
      });
    }
    return groups;
  }, [enrichedSets, rarityMap, catalog?.rarities, language]);

  useEffect(() => {
    if (enrichedSets.length === 0) {
      if (selectedSetId !== null) setSelectedSetId(null);
      return;
    }
    if (!selectedSetId || !enrichedSets.some((x) => x.set.id === selectedSetId)) {
      const firstGroupItem = groupedTiers[0]?.items[0] ?? enrichedSets[0];
      setSelectedSetId(firstGroupItem.set.id);
    }
  }, [enrichedSets, groupedTiers, selectedSetId]);

  const selectedEntry = useMemo(
    () => enrichedSets.find((x) => x.set.id === selectedSetId) ?? null,
    [enrichedSets, selectedSetId],
  );

  useEffect(() => {
    setCardsPage(0);
  }, [selectedEntry?.set.id]);

  const achieversQuery = useQuery({
    queryKey: ["card-set-achievers", selectedEntry?.set.id ?? ""],
    queryFn: () => cardSetService.listAchievers(selectedEntry!.set.id),
    enabled: Boolean(selectedEntry?.set.id),
    staleTime: 1000 * 30,
  });

  const draftPointStats = useMemo(() => {
    let sum = 0;
    for (const id of pickedCardIds) {
      const card = cardMap.get(id);
      if (!card) continue;
      const rarity = rarityMap.get(card.rarity_id);
      sum += card.custom_point_value ?? rarity?.base_point_value ?? 0;
    }
    const bonus = Math.round((sum / 4) * 100) / 100;
    return { sum, bonus };
  }, [pickedCardIds, cardMap, rarityMap]);

  const filteredBuilderCards = useMemo(() => {
    const q = cardSearch.trim().toLowerCase();
    const list = (catalog?.cards ?? []).filter((c) => c.status === "active" && !c.is_hidden);
    if (!q) return list;
    return list.filter((c) => c.name.toLowerCase().includes(q) || String(c.rank).includes(q));
  }, [catalog?.cards, cardSearch]);

  const openNewBuilder = () => {
    const defaultRarity = [...(catalog?.rarities ?? [])].sort((a, b) => b.sort_order - a.sort_order)[0]?.id ?? "";
    setEditingSetId(null);
    setNameEn("");
    setNameDe("");
    setDescEn("");
    setDescDe("");
    setRarityId(defaultRarity);
    setIsActive(true);
    setPickedCardIds([]);
    setBuilderOpen(true);
  };

  const openEditBuilder = (s: CardSetRecord) => {
    const fallbackRarity = [...(catalog?.rarities ?? [])].sort((a, b) => b.sort_order - a.sort_order)[0]?.id ?? "";
    setEditingSetId(s.id);
    setNameEn(s.name_en);
    setNameDe(s.name_de);
    setDescEn(s.description_en);
    setDescDe(s.description_de);
    setRarityId(s.rarity_id ?? fallbackRarity);
    setIsActive(s.is_active);
    setPickedCardIds(s.card_ids);
    setBuilderOpen(true);
  };

  const saveSetMutation = useMutation({
    mutationFn: () => {
      const selectedRarity = rarityId ? rarityMap.get(rarityId) : undefined;
      const theme = getRarityTierTheme(selectedRarity);
      return cardSetService.upsertSet({
        id: editingSetId,
        name_de: nameDe || nameEn,
        name_en: nameEn || nameDe,
        description_de: descDe,
        description_en: descEn,
        rarity_id: rarityId || null,
        accent_color: theme.accentHex,
        card_ids: pickedCardIds,
        is_active: isActive,
      });
    },
    onSuccess: (saved) => {
      setBuilderOpen(false);
      setSelectedSetId(saved.id);
      void queryClient.invalidateQueries({ queryKey: ["card-sets"] });
      void queryClient.invalidateQueries({ queryKey: ["completed-sets"] });
      void queryClient.invalidateQueries({ queryKey: ["card-set-achievers"] });
      void queryClient.invalidateQueries({ queryKey: ["user-stats"] });
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
      pushToast(language === "de" ? "Set gespeichert!" : "Set saved!", "success");
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed", "error"),
  });

  const deleteSetMutation = useMutation({
    mutationFn: (setId: string) => cardSetService.deleteSet(setId),
    onSuccess: () => {
      setConfirmDeleteId(null);
      setSelectedSetId(null);
      void queryClient.invalidateQueries({ queryKey: ["card-sets"] });
      void queryClient.invalidateQueries({ queryKey: ["completed-sets"] });
      void queryClient.invalidateQueries({ queryKey: ["user-stats"] });
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
      pushToast(language === "de" ? "Set gelöscht" : "Set deleted", "success");
    },
    onError: (err) => pushToast(err instanceof Error ? err.message : "Failed", "error"),
  });

  if (catalogQuery.error || !catalog) {
    return (
      <PageLoadState
        context="SETS_CATALOG"
        error={catalogQuery.error}
        onRetry={() => void catalogQuery.refetch()}
      />
    );
  }

  const detailCard = detailCardId ? cardMap.get(detailCardId) ?? null : null;
  const selectedRarity = selectedEntry?.set.rarity_id ? rarityMap.get(selectedEntry.set.rarity_id) : undefined;
  const selectedTheme = getRarityTierTheme(selectedRarity);
  const selectedPct =
    selectedEntry && selectedEntry.totalCount > 0
      ? Math.round((selectedEntry.ownedCount / selectedEntry.totalCount) * 100)
      : 0;
  const selectedIsComplete = Boolean(
    selectedEntry && selectedEntry.totalCount > 0 && selectedEntry.ownedCount === selectedEntry.totalCount,
  );
  const achievers = achieversQuery.data ?? [];

  return (
    <>
      <div className="w-full px-3 py-4 sm:px-6 sm:py-5">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="flex flex-col space-y-4 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-black tracking-tight text-white">
                  {language === "de" ? "Karten-Sets" : "Card Sets"}
                </h1>
                <span className="inline-flex items-center gap-1 rounded-full border border-fuchsia-400/50 bg-fuchsia-500/20 px-2 py-0.5 font-mono text-[10px] font-black uppercase tracking-wider text-fuchsia-200">
                  <Bug className="h-3 w-3" /> Debug
                </span>
              </div>

              {profile.role === "admin" && (
                <button
                  type="button"
                  onClick={openNewBuilder}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-black text-surface-950 hover:bg-amber-400"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {language === "de" ? "Neues Set" : "New Set"}
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={language === "de" ? "Set suchen…" : "Search"}
                  className="w-full rounded-xl border border-white/10 bg-[#121319] py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-amber-400/60 focus:outline-none"
                />
              </div>

              <div ref={filterRef} className="relative">
                <button
                  type="button"
                  onClick={() => setFilterOpen((v) => !v)}
                  title={language === "de" ? "Sortieren & Filtern" : "Sort & Filter"}
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                    filterOpen || onlyWithProgress || sortMode !== "name_asc"
                      ? "border-amber-400/60 bg-amber-500/15 text-amber-300"
                      : "border-white/10 bg-[#121319] text-slate-400 hover:text-white"
                  }`}
                >
                  <Filter className="h-4 w-4" />
                </button>

                {filterOpen && (
                  <div className="absolute right-0 z-50 mt-2 w-64 space-y-3 rounded-2xl border border-white/15 bg-[#16171f] p-3.5 shadow-2xl">
                    <div className="space-y-1.5">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                        {language === "de" ? "Sortieren nach" : "Sort by"}
                      </p>
                      <div className="grid grid-cols-1 gap-1">
                        {(
                          [
                            ["name_asc", language === "de" ? "Set-Name (A–Z)" : "Set Name (A–Z)"],
                            ["name_desc", language === "de" ? "Set-Name (Z–A)" : "Set Name (Z–A)"],
                            ["points_desc", language === "de" ? "Punkte (Hoch → Niedrig)" : "Points (High → Low)"],
                            ["points_asc", language === "de" ? "Punkte (Niedrig → Hoch)" : "Points (Low → High)"],
                          ] as Array<[SetSortMode, string]>
                        ).map(([mode, label]) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setSortMode(mode)}
                            className={`rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold transition ${
                              sortMode === mode
                                ? "bg-amber-500/20 text-amber-200"
                                : "text-slate-300 hover:bg-white/[0.06]"
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="border-t border-white/10 pt-2.5">
                      <label className="flex cursor-pointer items-center justify-between gap-2 text-xs text-slate-200">
                        <span className="font-semibold">
                          {language === "de" ? "Nur mit Fortschritt" : "Only sets with progress"}
                        </span>
                        <input
                          type="checkbox"
                          checked={onlyWithProgress}
                          onChange={(e) => setOnlyWithProgress(e.target.checked)}
                          className="h-4 w-4 accent-amber-500"
                        />
                      </label>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {setsQuery.isLoading ? (
              <div className="rounded-2xl border border-white/10 bg-[#121319] p-10 text-center text-xs text-slate-400">
                Loading…
              </div>
            ) : groupedTiers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 bg-[#121319] p-10 text-center text-xs text-slate-500">
                {sets.length === 0
                  ? language === "de"
                    ? "Noch keine Karten-Sets vorhanden."
                    : "No Card Sets configured yet."
                  : language === "de"
                    ? "Keine Sets entsprechen deiner Suche oder deinen Filtern."
                    : "No Card Sets match your search or filters."}
              </div>
            ) : (
              <div className="bommel-scroll grid max-h-[calc(100vh-215px)] grid-cols-1 gap-3.5 overflow-y-auto pr-1.5 sm:grid-cols-2">
                {groupedTiers.map((group) => {
                  const theme = getRarityTierTheme(group.rarity);
                  return (
                    <div
                      key={group.key}
                      className="flex flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#121319]"
                    >
                      <div
                        className="px-3 py-1.5 text-sm font-black text-white shadow-inner"
                        style={{ background: theme.headerBg, textShadow: "0 1px 3px rgba(0,0,0,0.65)" }}
                      >
                        {group.label}
                      </div>

                      <div className="divide-y divide-white/[0.04] p-1.5">
                        {group.items.map(({ set, ownedCount, totalCount, title }) => {
                          const isSelected = selectedEntry?.set.id === set.id;
                          const pct = totalCount > 0 ? Math.round((ownedCount / totalCount) * 100) : 0;
                          const isComplete = totalCount > 0 && ownedCount === totalCount;
                          return (
                            <button
                              key={set.id}
                              type="button"
                              onClick={() => setSelectedSetId(set.id)}
                              className={`w-full rounded-lg px-2 py-1.5 text-left transition ${
                                isSelected ? "bg-[#e8700a] text-white shadow" : "hover:bg-white/[0.05]"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                                <span className={`truncate ${isSelected ? "text-white" : "text-slate-200"}`}>
                                  {title}
                                  {!set.is_active && " (Off)"}
                                </span>
                                <span
                                  className={`shrink-0 font-mono text-[10px] ${
                                    isSelected
                                      ? "text-white"
                                      : isComplete
                                        ? "text-emerald-300"
                                        : "text-slate-400"
                                  }`}
                                >
                                  {ownedCount}/{totalCount}
                                </span>
                              </div>
                              <div
                                className={`mt-1 h-[2px] w-full overflow-hidden rounded-full ${
                                  isSelected ? "bg-black/35" : "bg-white/10"
                                }`}
                              >
                                <div
                                  className={`h-full transition-all ${
                                    isSelected
                                      ? "bg-white"
                                      : isComplete
                                        ? "bg-emerald-400"
                                        : "bg-[#f97316]"
                                  }`}
                                  style={{ width: `${pct}%` }}
                                />
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-6">
            {!selectedEntry ? (
              <div className="flex h-full min-h-[24rem] items-center justify-center rounded-2xl border border-dashed border-white/10 bg-[#121319] p-8 text-xs text-slate-500">
                {language === "de" ? "Wähle links ein Karten-Set aus." : "Select a Card Set on the left."}
              </div>
            ) : (
              <div className="space-y-5 rounded-2xl border border-white/[0.08] bg-[#121319] p-5">
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <h2 className="text-xl font-black tracking-tight text-white">{selectedEntry.title}</h2>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="rounded border px-2 py-0.5 text-[11px] font-black"
                          style={{
                            backgroundColor: selectedTheme.pillBg,
                            borderColor: selectedTheme.pillBorder,
                            color: selectedTheme.pillText,
                          }}
                        >
                          {selectedRarity
                            ? `${language === "de" ? selectedRarity.name_de : selectedRarity.name_en} Tier`
                            : language === "de"
                              ? "Special Tier"
                              : "Special Tier"}
                        </span>
                        <span className="font-mono text-xs font-bold text-slate-200">
                          +{selectedEntry.set.bonus_points} {language === "de" ? "Punkte" : "points"}
                        </span>
                        {selectedIsComplete && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/50 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-black text-emerald-200">
                            <Check className="h-3 w-3" />
                            {language === "de" ? "Aktiv (im Besitz)" : "Completed"}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-300">
                        {selectedEntry.ownedCount}/{selectedEntry.totalCount}{" "}
                        {language === "de" ? "Karten" : "cards owned"}
                      </span>
                      {profile.role === "admin" && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditBuilder(selectedEntry.set)}
                            title="Edit Set"
                            className="rounded-lg border border-white/10 bg-surface-800 p-1.5 text-slate-300 hover:text-white"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(selectedEntry.set.id)}
                            title="Delete Set"
                            className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-1.5 text-rose-300 hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {confirmDeleteId === selectedEntry.set.id && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/45 bg-rose-500/15 px-3 py-2 text-xs text-rose-100">
                      <span>{language === "de" ? "Dieses Set löschen?" : "Delete this Card Set?"}</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="rounded-lg border border-white/15 px-2.5 py-1 font-bold text-slate-200"
                        >
                          {language === "de" ? "Abbrechen" : "Cancel"}
                        </button>
                        <button
                          type="button"
                          disabled={deleteSetMutation.isPending}
                          onClick={() => deleteSetMutation.mutate(selectedEntry.set.id)}
                          className="rounded-lg bg-rose-500 px-3 py-1 font-bold text-white"
                        >
                          {language === "de" ? "Löschen" : "Delete"}
                        </button>
                      </div>
                    </div>
                  )}

                  {(language === "de"
                    ? selectedEntry.set.description_de
                    : selectedEntry.set.description_en) && (
                    <p className="text-xs text-slate-400">
                      {language === "de"
                        ? selectedEntry.set.description_de
                        : selectedEntry.set.description_en}
                    </p>
                  )}

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className={`h-full transition-all duration-300 ${
                        selectedIsComplete ? "bg-emerald-400" : "bg-[#f97316]"
                      }`}
                      style={{ width: `${selectedPct}%` }}
                    />
                  </div>
                </div>

                <div className="space-y-2.5">
                  {(() => {
                    const totalCards = selectedEntry.cards.length;
                    const totalCardPages = Math.max(1, Math.ceil(totalCards / SET_CARDS_PAGE_SIZE));
                    const safeCardPage = Math.min(cardsPage, totalCardPages - 1);
                    const pagedSetCards =
                      totalCards > SET_CARDS_PAGE_SIZE
                        ? selectedEntry.cards.slice(
                            safeCardPage * SET_CARDS_PAGE_SIZE,
                            (safeCardPage + 1) * SET_CARDS_PAGE_SIZE,
                          )
                        : selectedEntry.cards;

                    return (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-sm font-black text-white">
                            {language === "de" ? "Benötigte Karten" : "Cards"}
                            {totalCards > SET_CARDS_PAGE_SIZE && (
                              <span className="ml-2 font-mono text-xs font-semibold text-slate-400">
                                ({safeCardPage * SET_CARDS_PAGE_SIZE + 1}–
                                {Math.min(totalCards, (safeCardPage + 1) * SET_CARDS_PAGE_SIZE)} / {totalCards})
                              </span>
                            )}
                          </h3>

                          {totalCardPages > 1 && (
                            <div className="flex items-center gap-1.5 text-xs">
                              <button
                                type="button"
                                disabled={safeCardPage <= 0}
                                onClick={() => setCardsPage((p) => Math.max(0, p - 1))}
                                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-900 px-2 py-1 font-semibold text-slate-200 hover:bg-surface-800 disabled:opacity-40"
                              >
                                <ChevronLeft className="h-3.5 w-3.5" />
                                {language === "de" ? "Zurück" : "Prev"}
                              </button>
                              <span className="px-1.5 font-mono text-[11px] font-bold text-slate-300">
                                {safeCardPage + 1} / {totalCardPages}
                              </span>
                              <button
                                type="button"
                                disabled={safeCardPage >= totalCardPages - 1}
                                onClick={() => setCardsPage((p) => Math.min(totalCardPages - 1, p + 1))}
                                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-900 px-2 py-1 font-semibold text-slate-200 hover:bg-surface-800 disabled:opacity-40"
                              >
                                {language === "de" ? "Weiter" : "Next"}
                                <ChevronRight className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="space-y-2">
                          {pagedSetCards.map((card) => (
                            <SetDetailCardBannerRow
                              key={card.id}
                              card={card}
                              rarity={rarityMap.get(card.rarity_id)}
                              owned={ownedCardIdSet.has(card.id)}
                              language={language}
                              onClick={() => setDetailCardId(card.id)}
                            />
                          ))}
                        </div>
                      </>
                    );
                  })()}
                </div>

                <div className="space-y-2.5 border-t border-white/[0.06] pt-4">
                  <div className="flex items-center justify-between">
                    <h3 className="inline-flex items-center gap-2 text-sm font-black text-white">
                      <Trophy className="h-4 w-4 text-amber-400" />
                      {language === "de"
                        ? `Abgeschlossen von (${achievers.length})`
                        : `Completed By (${achievers.length})`}
                    </h3>
                  </div>

                  {achieversQuery.isLoading ? (
                    <p className="py-4 text-center text-xs text-slate-500">Loading…</p>
                  ) : achievers.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-white/10 py-5 text-center text-xs text-slate-500">
                      {language === "de"
                        ? "Noch kein Spieler besitzt alle Karten dieses Sets gleichzeitig."
                        : "No player currently holds all cards of this set yet."}
                    </p>
                  ) : (
                    <ul className="bommel-scroll max-h-64 space-y-1.5 overflow-y-auto pr-1">
                      {achievers.map((a) => (
                        <li
                          key={a.user_id}
                          className="flex items-center justify-between gap-3 rounded-xl px-2.5 py-1.5 transition hover:bg-white/[0.04]"
                        >
                          <button
                            type="button"
                            onClick={() => openProfile(a.user_id)}
                            className="flex min-w-0 items-center gap-3 text-left"
                          >
                            {a.avatar_url ? (
                              <img
                                src={a.avatar_url}
                                alt={a.username}
                                className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-white/15"
                              />
                            ) : (
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-800 text-xs font-black text-slate-300 ring-1 ring-white/15">
                                {a.username.slice(0, 2).toUpperCase()}
                              </span>
                            )}
                            <span
                              className="truncate text-xs font-bold hover:underline"
                              style={{ color: a.name_color ?? "#f1f5f9" }}
                            >
                              {a.username}
                            </span>
                          </button>

                          <span className="shrink-0 font-mono text-[11px] text-slate-400">
                            {new Date(a.completed_at).toLocaleString()}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {builderOpen &&
        profile.role === "admin" &&
        createPortal(
          <div
            onClick={() => setBuilderOpen(false)}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="bommel-scroll max-h-[90vh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-2xl border border-white/15 bg-[#15161d] p-5 shadow-2xl"
            >
              <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                <h2 className="text-sm font-black text-white">
                  {editingSetId
                    ? language === "de"
                      ? "Karten-Set bearbeiten"
                      : "Edit Card Set"
                    : language === "de"
                      ? "Neues Karten-Set erstellen"
                      : "Create Card Set"}
                </h2>
                <button
                  type="button"
                  onClick={() => setBuilderOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Name (EN)</span>
                  <input
                    value={nameEn}
                    onChange={(e) => setNameEn(e.target.value)}
                    placeholder="Starter Squad"
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-xs text-white focus:border-amber-400/60 focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">Name (DE)</span>
                  <input
                    value={nameDe}
                    onChange={(e) => setNameDe(e.target.value)}
                    placeholder="Starter-Trupp"
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-xs text-white focus:border-amber-400/60 focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-400">
                    {language === "de" ? "Tier (Seltenheit)" : "Rarity Tier"}
                  </span>
                  <select
                    value={rarityId}
                    onChange={(e) => setRarityId(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-xs text-white focus:border-amber-400/60 focus:outline-none"
                  >
                    {[...catalog.rarities]
                      .sort((a, b) => b.sort_order - a.sort_order)
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {(language === "de" ? r.name_de : r.name_en) + " Tier"}
                        </option>
                      ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-[11px] font-semibold text-slate-400">Description (EN / optional)</span>
                  <input
                    value={descEn}
                    onChange={(e) => setDescEn(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-xs text-white focus:outline-none"
                  />
                </label>
                <label className="flex cursor-pointer items-center justify-between gap-2 self-end rounded-xl border border-white/10 bg-surface-950 px-3 py-2 text-xs font-semibold text-slate-200">
                  <span>{language === "de" ? "Set Aktiv" : "Set Active"}</span>
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="h-4 w-4 accent-amber-500"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/25 bg-amber-500/10 px-3.5 py-2 text-xs">
                <span className="font-bold text-amber-100">
                  {pickedCardIds.length} {language === "de" ? "Karten gewählt" : "cards selected"}
                </span>
                <span className="font-mono text-amber-200">
                  Sum: {draftPointStats.sum} pts → Bonus (÷ 4): +{draftPointStats.bonus} pts
                </span>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
                <input
                  value={cardSearch}
                  onChange={(e) => setCardSearch(e.target.value)}
                  placeholder={language === "de" ? "Karten suchen…" : "Search cards to include…"}
                  className="w-full rounded-xl border border-white/10 bg-surface-950 py-2 pl-9 pr-3 text-xs text-white focus:border-amber-400/60 focus:outline-none"
                />
              </div>

              <div className="bommel-scroll grid max-h-60 grid-cols-1 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-2">
                {filteredBuilderCards.map((card) => {
                  const picked = pickedCardIds.includes(card.id);
                  const rarity = rarityMap.get(card.rarity_id);
                  const pts = card.custom_point_value ?? rarity?.base_point_value ?? 0;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() =>
                        setPickedCardIds((prev) =>
                          prev.includes(card.id) ? prev.filter((id) => id !== card.id) : [...prev, card.id],
                        )
                      }
                      className={`flex items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left text-xs transition ${
                        picked
                          ? "border-amber-400/60 bg-amber-500/15"
                          : "border-white/[0.07] bg-surface-950/70 hover:border-white/25"
                      }`}
                    >
                      {picked ? (
                        <CheckSquare className="h-4 w-4 shrink-0 text-amber-300" />
                      ) : (
                        <Square className="h-4 w-4 shrink-0 text-slate-500" />
                      )}
                      <BuilderCardThumb card={card} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-bold text-white">
                          #{card.rank} {card.name}
                        </p>
                        <p className="font-mono text-[10px] text-slate-400">{pts} pts</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex justify-end gap-2 border-t border-white/[0.06] pt-3">
                <button
                  type="button"
                  onClick={() => setBuilderOpen(false)}
                  className="rounded-xl border border-white/15 px-4 py-2 text-xs font-bold text-slate-300 hover:text-white"
                >
                  {language === "de" ? "Abbrechen" : "Cancel"}
                </button>
                <button
                  type="button"
                  disabled={saveSetMutation.isPending || pickedCardIds.length === 0 || (!nameEn.trim() && !nameDe.trim())}
                  onClick={() => saveSetMutation.mutate()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-black text-surface-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  <Save className="h-3.5 w-3.5" />
                  {language === "de" ? "Set speichern" : "Save Set"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {detailCard && (
        <CardDetailModal
          card={detailCard}
          catalog={catalog}
          copies={userCards.filter((uc) => uc.card_id === detailCard.id)}
          pendingTradeSet={pendingTradeSet}
          isOwnCollection
          currentUserId={profile.id}
          ownerUserId={profile.id}
          isMutating={toggleFavorite.isPending || dismantleCard.isPending}
          onClose={() => setDetailCardId(null)}
          onToggleFavorite={(copy) =>
            toggleFavorite.mutate({ userCardId: copy.id, nextValue: !copy.is_favorite })
          }
          onDismantle={(copy) => dismantleCard.mutate(copy.id)}
          onOpenOwners={setOwnersCard}
        />
      )}

      {ownersCard && (
        <OwnersModal
          card={ownersCard}
          catalog={catalog}
          currentUserId={profile.id}
          onClose={() => setOwnersCard(null)}
        />
      )}
    </>
  );
}
