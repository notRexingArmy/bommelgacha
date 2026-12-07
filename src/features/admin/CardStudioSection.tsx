import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowUpDown, CheckSquare, ChevronLeft, ChevronRight, Edit3, LayoutGrid, Link2, List, Save, Search, Square, Trash2, Upload, Users, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card3DViewer } from "@/components/card/Card3DViewer";
import {
  CARD_BORDER_EFFECT_OPTIONS,
  extractCardCustomStyle,
  type CardBorderEffectOption,
} from "@/config/effectRegistries";
import { computeCardDropProbability } from "@/features/collection/collectionUtils";
import { useCardImage } from "@/hooks/useCardImage";
import { useInView } from "@/hooks/useInView";
import { adminService } from "@/services/adminService";
import { cardRequestService } from "@/services/cardRequestService";
import { catalogService } from "@/services/catalogService";
import { storageService } from "@/services/storageService";
import { useUiStore } from "@/stores/uiStore";
import type { CardRecord, CatalogSnapshot } from "@/types/domain";
import { DuplicateCardsBanner } from "./DuplicateCardsBanner";
import { MintIntegrityBanner } from "./MintIntegrityBanner";
import { findUploadDuplicates, ignoreDuplicatePair } from "./duplicateCheckUtils";
import { detectRecommendedFitMode, filenameToCardName, normalizeCardImage, type FitMode } from "./imagePipeline";

function ExistingMatchThumb({ card }: { card: CardRecord }) {
  const { src } = useCardImage(card, "thumb");
  return (
    <div className="aspect-video w-full overflow-hidden rounded-lg bg-surface-900 ring-1 ring-white/10">
      {src ? (
        <img src={src} alt={card.name} className="h-full w-full object-cover" />
      ) : (
        <div className="h-full w-full animate-pulse bg-surface-800" />
      )}
    </div>
  );
}

function StudioRowThumb({ card }: { card: CardRecord }) {
  const { ref, hasEnteredView } = useInView<HTMLDivElement>("240px");
  const { src } = useCardImage(card, "thumb", hasEnteredView);
  return (
    <div ref={ref} className="h-8 w-14 shrink-0 overflow-hidden rounded bg-surface-800 ring-1 ring-white/10">
      {src && <img src={src} alt={card.name} decoding="async" className="h-full w-full object-cover" />}
    </div>
  );
}

export function CardStudioSection({ catalog }: { catalog: CatalogSnapshot }) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const queryClient = useQueryClient();

  const [editingCard, setEditingCard] = useState<CardRecord | null>(null);
  const [name, setName] = useState("");
  const [rarityId, setRarityId] = useState(catalog.rarities[0]?.id ?? "");
  const [rankInput, setRankInput] = useState("");
  const [sourceUserId, setSourceUserId] = useState("");
  const [sourceLabel, setSourceLabel] = useState("");
  const [description, setDescription] = useState("");
  const [borderColor, setBorderColor] = useState("#38bdf8");
  const [secondaryBorderColor, setSecondaryBorderColor] = useState("#ffffff");
  const [customEffectType, setCustomEffectType] = useState<CardBorderEffectOption>("default");
  const [useCustomBadgeColors, setUseCustomBadgeColors] = useState(false);
  const [customBadgeBg, setCustomBadgeBg] = useState("#0c2538");
  const [customBadgeText, setCustomBadgeText] = useState("#7dd3fc");
  const [previewFinishId, setPreviewFinishId] = useState(catalog.finishes[0]?.id ?? "");
  const [chanceMode, setChanceMode] = useState<"default" | "weight" | "exact">("default");
  const [customWeightInput, setCustomWeightInput] = useState("1");
  const [exactPctInput, setExactPctInput] = useState("");
  const [exactOneInInput, setExactOneInInput] = useState("");

  const [rawFile, setRawFile] = useState<File | null>(null);
  const [fitMode, setFitMode] = useState<FitMode>("cover");
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [normalized, setNormalized] = useState<{
    blob: Blob;
    previewUrl: string;
    hash: string;
    dhash: string;
  } | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [visualHashesVersion, setVisualHashesVersion] = useState(0);

  const [searchQuery, setSearchQuery] = useState("");
  const [rarityFilter, setRarityFilter] = useState<string>("__all__");
  const [manageView, setManageView] = useState<"grid" | "list">("grid");
  const [sourceGroupFilter, setSourceGroupFilter] = useState<string>("__all__");
  const [selectedCardIds, setSelectedCardIds] = useState<Set<string>>(() => new Set());
  const [page, setPage] = useState(0);

  useEffect(() => {
    setPage(0);
  }, [searchQuery, rarityFilter, sourceGroupFilter]);
  const [bulkPublisherValue, setBulkPublisherValue] = useState<string>("__keep__");
  const [bulkSourceMode, setBulkSourceMode] = useState<"account" | "custom" | "keep">("account");
  const [bulkSourceLabel, setBulkSourceLabel] = useState("");
  const [bulkStatusMsg, setBulkStatusMsg] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [deleteReason, setDeleteReason] = useState("");

  useEffect(() => {
    if (!rawFile) return;
    let active = true;
    void normalizeCardImage(rawFile, { fitMode, zoom, offsetX, offsetY }).then((res) => {
      if (active) {
        setNormalized({
          blob: res.blob,
          previewUrl: res.previewUrl,
          hash: res.imageHash,
          dhash: res.imageDHash,
        });
      }
    });
    return () => {
      active = false;
    };
  }, [rawFile, fitMode, zoom, offsetX, offsetY]);

  const profilesQuery = useQuery({
    queryKey: ["card-source-profile-options"],
    queryFn: () => cardRequestService.listProfileOptions(),
    staleTime: 1000 * 60 * 5,
  });

  const resetForm = () => {
    setEditingCard(null);
    setName("");
    setRarityId(catalog.rarities[0]?.id ?? "");
    setRankInput("");
    setSourceUserId("");
    setSourceLabel("");
    setDescription("");
    setBorderColor("#38bdf8");
    setSecondaryBorderColor("#ffffff");
    setCustomEffectType("default");
    setUseCustomBadgeColors(false);
    setCustomBadgeBg("#0c2538");
    setCustomBadgeText("#7dd3fc");
    setChanceMode("default");
    setCustomWeightInput("1");
    setExactPctInput("");
    setExactOneInInput("");
    setRawFile(null);
    setNormalized(null);
    setFitMode("cover");
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
  };

  const loadCardForEdit = (card: CardRecord) => {
    setEditingCard(card);
    setName(card.name);
    setRarityId(card.rarity_id);
    setRankInput(String(card.rank));
    setSourceUserId(card.source_user_id ?? "");
    setSourceLabel(card.source_label ?? "");
    setDescription(card.description ?? "");
    const existingStyle = extractCardCustomStyle(card);
    setBorderColor(existingStyle?.primaryColor ?? card.custom_border_color ?? "#38bdf8");
    setSecondaryBorderColor(existingStyle?.secondaryColor ?? "#ffffff");
    setCustomEffectType(existingStyle?.effectType ?? "default");
    if (existingStyle?.badgeBg || existingStyle?.badgeText) {
      setUseCustomBadgeColors(true);
      setCustomBadgeBg(existingStyle.badgeBg ?? "#0c2538");
      setCustomBadgeText(existingStyle.badgeText ?? "#7dd3fc");
    } else {
      setUseCustomBadgeColors(false);
      setCustomBadgeBg("#0c2538");
      setCustomBadgeText("#7dd3fc");
    }
    if (card.custom_drop_rate !== null && card.custom_drop_rate !== undefined) {
      setChanceMode("exact");
      setExactPctInput(String(card.custom_drop_rate));
      setExactOneInInput(
        card.custom_drop_rate > 0 ? String(Math.round((100 / card.custom_drop_rate) * 100) / 100) : "",
      );
      setCustomWeightInput("1");
    } else if (card.custom_drop_weight !== null && card.custom_drop_weight !== undefined) {
      setChanceMode("weight");
      setCustomWeightInput(String(card.custom_drop_weight));
      setExactPctInput("");
      setExactOneInInput("");
    } else {
      setChanceMode("default");
      setCustomWeightInput("1");
      setExactPctInput("");
      setExactOneInInput("");
    }
    setRawFile(null);
    setNormalized(null);
    setSavedMsg(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleFilePick = async (file: File | undefined) => {
    if (!file) return;
    setRawFile(file);
    if (!name.trim()) setName(filenameToCardName(file.name));
    const rec = await detectRecommendedFitMode(file);
    setFitMode(rec.fitMode);
    setZoom(1);
    setOffsetX(0);
    setOffsetY(0);
  };

  const saveCard = useMutation({
    mutationFn: async () => {
      if (!name.trim()) throw new Error("Card name required");
      let imagePath = editingCard?.image_path ?? "";
      let imageHash = editingCard?.image_hash ?? `h-${Date.now()}`;
      if (normalized) {
        imagePath = await storageService.uploadCardWebp(normalized.blob, normalized.hash);
        imageHash = normalized.hash;
      }
      if (!imagePath) throw new Error("Card image required");
      const parsedWeight =
        chanceMode === "weight" && customWeightInput.trim() !== ""
          ? Math.max(0, Number(customWeightInput))
          : null;
      const parsedExactRate =
        chanceMode === "exact" && exactPctInput.trim() !== ""
          ? Math.max(0, Math.min(100, Number(exactPctInput)))
          : null;
      const customStylePayload: Record<string, string> = {};
      if (activeRarity?.allow_per_card_border_color) {
        if (customEffectType !== "default") {
          customStylePayload.effectType = customEffectType;
        }
        customStylePayload.primaryColor = borderColor;
        if (secondaryBorderColor) {
          customStylePayload.secondaryColor = secondaryBorderColor;
        }
        if (useCustomBadgeColors) {
          customStylePayload.badgeBg = customBadgeBg;
          customStylePayload.badgeText = customBadgeText;
        }
      }
      await adminService.upsertCard({
        id: editingCard?.id ?? null,
        name: name.trim(),
        rarity_id: rarityId,
        rank: rankInput ? Number(rankInput) : null,
        source_user_id: sourceUserId || null,
        source_label: sourceLabel.trim() || null,
        description: description.trim() || null,
        image_path: imagePath,
        image_hash: imageHash,
        custom_drop_weight: Number.isFinite(parsedWeight) ? parsedWeight : null,
        custom_drop_rate: Number.isFinite(parsedExactRate) ? parsedExactRate : null,
        custom_dismantle_coins: editingCard?.custom_dismantle_coins ?? null,
        custom_point_value: editingCard?.custom_point_value ?? null,
        custom_border_color: activeRarity?.allow_per_card_border_color ? borderColor : null,
        is_hidden: editingCard?.is_hidden ?? false,
        image_dhash: normalized?.dhash ?? null,
        custom_style: activeRarity?.allow_per_card_border_color ? customStylePayload : {},
      });
    },
    onSuccess: () => {
      catalogService.clearCache();
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      setSavedMsg(t("admin.cardSaved"));
      resetForm();
    },
  });

  const rebalanceRanksMutation = useMutation({
    mutationFn: () => adminService.rebalanceCardRanks(),
    onSuccess: (count) => {
      catalogService.clearCache();
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      setSavedMsg(
        language === "de"
          ? `${count} Kartenränge sauber nach Seltenheit neu sortiert.`
          : `Re-sorted ${count} card ranks cleanly by rarity.`,
      );
    },
  });

  const deleteCardMutation = useMutation({
    mutationFn: (vars: { id: string; reason: string }) => adminService.deleteCard(vars.id, vars.reason),
    onSuccess: (_data, vars) => {
      if (editingCard?.id === vars.id) resetForm();
      setDeleteTargetId(null);
      setDeleteReason("");
      catalogService.clearCache();
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      void queryClient.invalidateQueries({ queryKey: ["user-cards"] });
      void queryClient.invalidateQueries({ queryKey: ["user-stats"] });
      void queryClient.invalidateQueries({ queryKey: ["rare-pulls-feed"] });
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
    },
  });

  const bulkSourceMutation = useMutation({
    mutationFn: async () => {
      const ids = Array.from(selectedCardIds);
      if (ids.length === 0) return 0;
      const updatePublisher = bulkPublisherValue !== "__keep__";
      const sourceUserId =
        bulkPublisherValue === "__keep__" || bulkPublisherValue === "__clear__" ? null : bulkPublisherValue;
      const updateSourceLabel = bulkSourceMode !== "keep";
      const sourceLabel = bulkSourceMode === "custom" ? bulkSourceLabel.trim() || null : null;
      return adminService.bulkUpdateCardSources({
        cardIds: ids,
        sourceUserId,
        sourceLabel,
        updatePublisher,
        updateSourceLabel,
      });
    },
    onSuccess: (count) => {
      setSelectedCardIds(new Set());
      setBulkStatusMsg(
        language === "de"
          ? `Quelle & Veröffentlicher für ${count} Karten aktualisiert.`
          : `Updated source & publisher for ${count} cards.`,
      );
      catalogService.clearCache();
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    },
  });

  const rarityMap = useMemo(() => new Map(catalog.rarities.map((r) => [r.id, r])), [catalog.rarities]);
  const sortedRarities = useMemo(
    () => [...catalog.rarities].sort((a, b) => a.sort_order - b.sort_order),
    [catalog.rarities],
  );
  const rarityCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of catalog.cards) {
      map.set(c.rarity_id, (map.get(c.rarity_id) ?? 0) + 1);
    }
    return map;
  }, [catalog.cards]);

  const sourceGroups = useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number; unlinkedCount: number }>();
    let unlinkedTotal = 0;
    let noSourceTotal = 0;
    for (const c of catalog.cards) {
      if (!c.source_user_id) unlinkedTotal += 1;
      const pub = c.source_user_id ? catalog.sourceUsers?.[c.source_user_id] ?? "" : "";
      const rawLabel = (c.source_label ?? "").trim() || pub.trim();
      if (!rawLabel) {
        noSourceTotal += 1;
        continue;
      }
      const normKey = rawLabel.toLowerCase();
      const existing = map.get(normKey);
      if (existing) {
        existing.count += 1;
        if (!c.source_user_id) existing.unlinkedCount += 1;
      } else {
        map.set(normKey, {
          key: normKey,
          label: rawLabel,
          count: 1,
          unlinkedCount: c.source_user_id ? 0 : 1,
        });
      }
    }
    return {
      groups: Array.from(map.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
      unlinkedTotal,
      noSourceTotal,
    };
  }, [catalog.cards, catalog.sourceUsers]);

  const uploadDuplicateMatches = useMemo(() => {
    if (!normalized && !name.trim()) return [];
    return findUploadDuplicates(
      {
        imageHash: normalized?.hash ?? null,
        imageDHash: normalized?.dhash ?? null,
        name: name.trim() || null,
        excludeCardId: editingCard?.id ?? null,
      },
      catalog.cards,
    );
  }, [normalized, name, editingCard?.id, catalog.cards, visualHashesVersion]);

  const filteredCards = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return catalog.cards
      .filter((c) => {
        if (rarityFilter !== "__all__" && c.rarity_id !== rarityFilter) return false;
        const pub = c.source_user_id ? catalog.sourceUsers?.[c.source_user_id] ?? "" : "";
        const effSource = ((c.source_label ?? "").trim() || pub.trim()).toLowerCase();
        if (sourceGroupFilter === "__unlinked__" && c.source_user_id) return false;
        if (sourceGroupFilter === "__none__" && effSource !== "") return false;
        if (
          sourceGroupFilter !== "__all__" &&
          sourceGroupFilter !== "__unlinked__" &&
          sourceGroupFilter !== "__none__" &&
          effSource !== sourceGroupFilter
        ) {
          return false;
        }
        if (!q) return true;
        return (
          c.name.toLowerCase().includes(q) ||
          String(c.rank).includes(q) ||
          (c.source_label ?? "").toLowerCase().includes(q) ||
          pub.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.rank - b.rank);
  }, [catalog.cards, catalog.sourceUsers, rarityFilter, searchQuery, sourceGroupFilter]);

  const ADMIN_CARDS_PAGE_SIZE = 50;
  const totalPages = Math.max(1, Math.ceil(filteredCards.length / ADMIN_CARDS_PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pagedCards = filteredCards.slice(
    safePage * ADMIN_CARDS_PAGE_SIZE,
    (safePage + 1) * ADMIN_CARDS_PAGE_SIZE,
  );

  const toggleCardSelected = (id: string) => {
    setSelectedCardIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedCardIds(new Set(filteredCards.map((c) => c.id)));
  };

  const clearSelection = () => {
    setSelectedCardIds(new Set());
  };

  const selectSourceGroup = (groupKey: string) => {
    setSourceGroupFilter(groupKey);
    setBulkStatusMsg(null);
    if (groupKey === "__all__") return;
    const matchingIds = catalog.cards
      .filter((c) => {
        const pub = c.source_user_id ? catalog.sourceUsers?.[c.source_user_id] ?? "" : "";
        const effSource = ((c.source_label ?? "").trim() || pub.trim()).toLowerCase();
        if (groupKey === "__unlinked__") return !c.source_user_id;
        if (groupKey === "__none__") return effSource === "";
        return effSource === groupKey;
      })
      .map((c) => c.id);
    setSelectedCardIds(new Set(matchingIds));
  };

  const activeRarity = catalog.rarities.find((r) => r.id === rarityId) ?? catalog.rarities[0];
  const activeFinish = catalog.finishes.find((f) => f.id === previewFinishId) ?? catalog.finishes[0];

  const previewCustomStyle: Record<string, string> = activeRarity?.allow_per_card_border_color
    ? {
        ...(customEffectType !== "default" ? { effectType: customEffectType } : {}),
        primaryColor: borderColor,
        secondaryColor: secondaryBorderColor,
        ...(useCustomBadgeColors ? { badgeBg: customBadgeBg, badgeText: customBadgeText } : {}),
      }
    : {};

  const selectedEffectMeta =
    CARD_BORDER_EFFECT_OPTIONS.find((opt) => opt.value === customEffectType) ?? CARD_BORDER_EFFECT_OPTIONS[0];

  const previewCard: CardRecord = {
    id: editingCard?.id ?? "preview",
    rank: rankInput ? Number(rankInput) : catalog.cards.length + 1,
    name: name || "Card Preview",
    rarity_id: rarityId,
    source_user_id: sourceUserId || null,
    source_label:
      sourceLabel ||
      (sourceUserId ? (profilesQuery.data ?? []).find((p) => p.id === sourceUserId)?.username ?? "Admin" : "Admin"),
    description: description || null,
    image_path: editingCard?.image_path ?? "preview",
    image_hash: normalized?.hash ?? editingCard?.image_hash ?? "preview",
    custom_drop_weight:
      chanceMode === "weight" && Number.isFinite(Number(customWeightInput)) ? Number(customWeightInput) : null,
    custom_drop_rate:
      chanceMode === "exact" && exactPctInput.trim() !== "" && Number.isFinite(Number(exactPctInput))
        ? Number(exactPctInput)
        : null,
    custom_dismantle_coins: null,
    custom_point_value: null,
    custom_border_color: activeRarity?.allow_per_card_border_color ? borderColor : null,
    is_hidden: false,
    status: "active",
    batch_id: null,
    set_id: null,
    audio_path: null,
    metadata: activeRarity?.allow_per_card_border_color ? { custom_style: previewCustomStyle } : {},
    mint_counter: 0,
    created_at: "",
    updated_at: "",
  };

  const effectivePreviewProb = useMemo(() => {
    const simulatedCards = editingCard
      ? catalog.cards.map((c) => (c.id === editingCard.id ? previewCard : c))
      : [...catalog.cards, previewCard];
    return computeCardDropProbability(previewCard, { ...catalog, cards: simulatedCards });
  }, [catalog, editingCard, previewCard]);

  const currentStoredProb = useMemo(
    () => (editingCard ? computeCardDropProbability(editingCard, catalog) : null),
    [editingCard, catalog],
  );

  const formatProbSummary = (prob: number) => {
    if (prob <= 0) return "0% (unpullable)";
    const pct = prob * 100;
    const pctStr = pct < 0.01 ? pct.toFixed(6) : pct < 1 ? pct.toFixed(4) : pct.toFixed(2);
    const oneIn = Math.max(1, Math.round(1 / prob)).toLocaleString();
    return `${pctStr}% (1 in ${oneIn})`;
  };

  const handleExactPctChange = (val: string) => {
    setExactPctInput(val);
    const n = Number(val);
    if (val.trim() !== "" && Number.isFinite(n) && n > 0) {
      const denom = 100 / n;
      setExactOneInInput(denom >= 100 ? String(Math.round(denom)) : String(Math.round(denom * 100) / 100));
    } else {
      setExactOneInInput("");
    }
  };

  const handleExactOneInChange = (val: string) => {
    setExactOneInInput(val);
    const n = Number(val);
    if (val.trim() !== "" && Number.isFinite(n) && n > 0) {
      const pct = 100 / n;
      setExactPctInput(pct < 0.01 ? pct.toFixed(6) : pct < 1 ? pct.toFixed(5) : pct.toFixed(4));
    } else {
      setExactPctInput("");
    }
  };

  return (
    <div className="space-y-6">
      <DuplicateCardsBanner
        catalog={catalog}
        onEditCard={loadCardForEdit}
        onHashesUpdated={setVisualHashesVersion}
      />

      <MintIntegrityBanner />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
        <section className="space-y-4 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 text-xs">
          {editingCard && (
            <div className="flex items-center justify-between rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-amber-200">
              <span>
                Editing <span className="font-bold">#{editingCard.rank} {editingCard.name}</span>
              </span>
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 rounded-lg bg-surface-900 px-2.5 py-1 font-semibold text-slate-200 hover:bg-surface-800"
              >
                <X className="h-3.5 w-3.5" /> Cancel
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="text-slate-400">Card Name</span>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Rarity</span>
              <select
                value={rarityId}
                onChange={(e) => setRarityId(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
              >
                {catalog.rarities.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.sort_order}. {language === "de" ? r.name_de : r.name_en}
                    {r.is_secret ? " (Secret)" : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">Manual Rank Override (optional)</span>
              <input
                type="number"
                min={1}
                value={rankInput}
                onChange={(e) => setRankInput(e.target.value)}
                placeholder={`Auto (#${catalog.cards.length + 1})`}
                className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 font-mono text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-slate-400">
                {language === "de" ? "Veröffentlicht von (Account)" : "Published by (Account)"}
              </span>
              <select
                value={sourceUserId}
                onChange={(e) => setSourceUserId(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
              >
                <option value="">{language === "de" ? "— Kein Account —" : "— No Account —"}</option>
                {(profilesQuery.data ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.username}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1 sm:col-span-2">
              <span className="text-slate-400">
                {language === "de"
                  ? "Quelle (optional — Standard: Accountname)"
                  : "Source Name (optional — defaults to account)"}
              </span>
              <input
                value={sourceLabel}
                onChange={(e) => setSourceLabel(e.target.value)}
                placeholder={
                  sourceUserId
                    ? (profilesQuery.data ?? []).find((p) => p.id === sourceUserId)?.username ?? ""
                    : language === "de"
                      ? "z. B. Spielername oder Quelle"
                      : "e.g. username or custom source"
                }
                className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
              />
            </label>
          </div>

          {activeRarity?.allow_per_card_border_color && (
            <div className="space-y-3 rounded-xl border border-cyan-500/25 bg-surface-950 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-white">
                  {language === "de" ? "Individuelle Karten-Farben & Effekte" : "Per-Card Colors & Effects"}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const cfg = (activeRarity.style_config ?? {}) as Record<string, string | undefined>;
                    setCustomEffectType("default");
                    setBorderColor(cfg.defaultColor ?? "#38bdf8");
                    setSecondaryBorderColor("#ffffff");
                    setUseCustomBadgeColors(false);
                    setCustomBadgeBg(cfg.badgeBg ?? "#0c2538");
                    setCustomBadgeText(cfg.badgeText ?? "#7dd3fc");
                  }}
                  className="rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:text-white"
                >
                  {language === "de" ? "Zurücksetzen" : "Reset Default"}
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label className="space-y-1">
                  <span className="text-slate-400">{language === "de" ? "Rahmen-Effekt" : "Border Effect"}</span>
                  <select
                    value={customEffectType}
                    onChange={(e) => setCustomEffectType(e.target.value as CardBorderEffectOption)}
                    className="w-full rounded-lg border border-white/10 bg-surface-900 px-2.5 py-2 text-white"
                  >
                    {CARD_BORDER_EFFECT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {language === "de" ? opt.labelDe : opt.labelEn}
                      </option>
                    ))}
                  </select>
                </label>

                {selectedEffectMeta.usesPrimary && (
                  <label className="space-y-1">
                    <span className="text-slate-400">{language === "de" ? "Primärfarbe" : "Primary Color"}</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={borderColor}
                        onChange={(e) => setBorderColor(e.target.value)}
                        className="h-9 w-12 cursor-pointer rounded border border-white/10 bg-surface-900"
                      />
                      <span className="font-mono text-[11px] uppercase text-slate-300">{borderColor}</span>
                    </div>
                  </label>
                )}

                {selectedEffectMeta.usesSecondary && (
                  <label className="space-y-1">
                    <span className="text-slate-400">{language === "de" ? "Sekundärfarbe" : "Secondary Color"}</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={secondaryBorderColor}
                        onChange={(e) => setSecondaryBorderColor(e.target.value)}
                        className="h-9 w-12 cursor-pointer rounded border border-white/10 bg-surface-900"
                      />
                      <span className="font-mono text-[11px] uppercase text-slate-300">{secondaryBorderColor}</span>
                    </div>
                  </label>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-4 border-t border-white/[0.06] pt-2.5">
                <label className="inline-flex cursor-pointer items-center gap-2 text-slate-300">
                  <input
                    type="checkbox"
                    checked={useCustomBadgeColors}
                    onChange={(e) => setUseCustomBadgeColors(e.target.checked)}
                    className="accent-amber-500"
                  />
                  <span>
                    {language === "de"
                      ? "Sonderausgabe-Tag-Farbe anpassen (oben rechts)"
                      : "Custom Special Edition / Rarity Tag Color (Top Right)"}
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => {
                    setUseCustomBadgeColors(true);
                    setCustomBadgeBg("#11131a");
                    setCustomBadgeText(borderColor);
                  }}
                  className="rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/20"
                >
                  {language === "de" ? "An Primärfarbe anpassen" : "Match Primary Color"}
                </button>

                {useCustomBadgeColors && (
                  <>
                    <label className="flex items-center gap-2 text-slate-400">
                      <span>{language === "de" ? "Tag-Hintergrund" : "Tag Bg"}</span>
                      <input
                        type="color"
                        value={customBadgeBg}
                        onChange={(e) => setCustomBadgeBg(e.target.value)}
                        className="h-7 w-10 cursor-pointer rounded border border-white/10 bg-surface-900"
                      />
                      <span className="font-mono text-[10px] uppercase text-slate-300">{customBadgeBg}</span>
                    </label>
                    <label className="flex items-center gap-2 text-slate-400">
                      <span>{language === "de" ? "Tag-Text" : "Tag Text"}</span>
                      <input
                        type="color"
                        value={customBadgeText}
                        onChange={(e) => setCustomBadgeText(e.target.value)}
                        className="h-7 w-10 cursor-pointer rounded border border-white/10 bg-surface-900"
                      />
                      <span className="font-mono text-[10px] uppercase text-slate-300">{customBadgeText}</span>
                    </label>
                  </>
                )}
              </div>
            </div>
          )}

          <label className="block space-y-1">
            <span className="text-slate-400">Inside-Joke Description (optional)</span>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
            />
          </label>

          <div className="space-y-3 rounded-xl border border-white/10 bg-surface-950 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-white">{t("admin.dropChanceOverride")}</span>
              <div className="flex gap-1.5">
                {(["default", "weight", "exact"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setChanceMode(mode)}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${
                      chanceMode === mode
                        ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                        : "border-white/10 bg-surface-900 text-slate-400 hover:text-white"
                    }`}
                  >
                    {mode === "default"
                      ? t("admin.chanceDefault")
                      : mode === "weight"
                        ? t("admin.chanceWeight")
                        : t("admin.chanceExact")}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
              {currentStoredProb !== null && (
                <span className="text-slate-400">
                  {t("admin.currentChance")}:{" "}
                  <strong className="font-mono text-slate-200">{formatProbSummary(currentStoredProb)}</strong>
                </span>
              )}
              <span className="text-slate-400">
                {t("admin.newChance")}:{" "}
                <strong className="font-mono text-amber-300">{formatProbSummary(effectivePreviewProb)}</strong>
              </span>
            </div>

            {chanceMode === "weight" && (
              <label className="block space-y-1">
                <span className="text-slate-400">{t("admin.weightHint")}</span>
                <input
                  type="number"
                  min={0}
                  step="0.1"
                  value={customWeightInput}
                  onChange={(e) => setCustomWeightInput(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-surface-900 px-3 py-2 font-mono text-white"
                />
              </label>
            )}

            {chanceMode === "exact" && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-slate-400">{t("admin.exactPercentLabel")}</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.0001"
                    value={exactPctInput}
                    onChange={(e) => handleExactPctChange(e.target.value)}
                    placeholder="e.g. 0.006667"
                    className="w-full rounded-lg border border-white/10 bg-surface-900 px-3 py-2 font-mono text-white"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">{t("admin.exactOneInLabel")}</span>
                  <div className="flex items-center gap-2">
                    <span className="shrink-0 font-mono text-slate-400">1 in</span>
                    <input
                      type="number"
                      min={1}
                      step="1"
                      value={exactOneInInput}
                      onChange={(e) => handleExactOneInChange(e.target.value)}
                      placeholder="e.g. 15000"
                      className="w-full rounded-lg border border-white/10 bg-surface-900 px-3 py-2 font-mono text-white"
                    />
                  </div>
                </label>
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-xl border border-white/10 bg-surface-950 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-surface-800 px-3 py-2 font-semibold text-white hover:bg-surface-700">
                <Upload className="h-3.5 w-3.5" />
                <span>{editingCard ? "Replace Image (optional)" : "Upload Image (auto 640×360 WebP)"}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleFilePick(e.target.files?.[0])}
                />
              </label>

              <div className="flex gap-1.5">
                {(["cover", "blur-contain", "solid-contain"] as FitMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setFitMode(mode)}
                    className={`rounded-lg border px-2.5 py-1 font-semibold ${
                      fitMode === mode ? "border-amber-400/60 bg-amber-500/15 text-amber-200" : "border-white/10 bg-surface-900 text-slate-400"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            {fitMode === "cover" && rawFile && (
              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400">Zoom ({zoom.toFixed(2)}×)</span>
                  <input type="range" min={1} max={2.5} step={0.05} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-full accent-amber-500" />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400">Pan X</span>
                  <input type="range" min={-200} max={200} value={offsetX} onChange={(e) => setOffsetX(Number(e.target.value))} className="w-full accent-amber-500" />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400">Pan Y</span>
                  <input type="range" min={-150} max={150} value={offsetY} onChange={(e) => setOffsetY(Number(e.target.value))} className="w-full accent-amber-500" />
                </label>
              </div>
            )}

            {normalized && (
              <img src={normalized.previewUrl} alt="" className="aspect-video w-full max-w-md rounded-lg object-cover ring-1 ring-white/10" />
            )}

            {uploadDuplicateMatches.length > 0 && (
              <div className="space-y-2 rounded-xl border border-rose-500/45 bg-rose-950/35 p-3 text-xs text-rose-100">
                <div className="flex items-center gap-2 font-extrabold text-rose-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                  <span>{t("admin.uploadDupeWarningTitle")}</span>
                </div>
                <div className="space-y-2.5">
                  {uploadDuplicateMatches.map((m) => {
                    const r = rarityMap.get(m.card.rarity_id);
                    return (
                      <div
                        key={m.card.id}
                        className="space-y-2 rounded-xl border border-rose-400/25 bg-surface-950/85 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-amber-300">#{m.card.rank}</span>
                            <span className="font-bold text-white">{m.card.name}</span>
                            {r && (
                              <span className="text-[10px] text-slate-400">
                                ({language === "de" ? r.name_de : r.name_en})
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-200">
                              {m.reason === "exact_image"
                                ? t("admin.dupeReasonExactImage")
                                : m.reason === "visual_image"
                                  ? t("admin.dupeReasonVisualMatch", { pct: m.similarityPct ?? 95 })
                                  : t("admin.dupeReasonSameName")}
                            </span>
                            {editingCard && (
                              <button
                                type="button"
                                onClick={() => {
                                  ignoreDuplicatePair(editingCard.id, m.card.id);
                                  setVisualHashesVersion((v) => v + 1);
                                }}
                                className="rounded border border-white/15 bg-surface-800 px-2 py-0.5 text-[10px] font-bold text-slate-300 hover:text-white"
                              >
                                {t("admin.ignoreDupePairBtn")}
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="space-y-1">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              {language === "de" ? "Aktuelles Bild" : "Current Upload"}
                            </p>
                            {normalized ? (
                              <img
                                src={normalized.previewUrl}
                                alt=""
                                className="aspect-video w-full rounded-lg object-cover ring-1 ring-white/10"
                              />
                            ) : editingCard ? (
                              <ExistingMatchThumb card={editingCard} />
                            ) : (
                              <div className="flex aspect-video w-full items-center justify-center rounded-lg bg-surface-900 text-[10px] text-slate-500">
                                —
                              </div>
                            )}
                          </div>
                          <div className="space-y-1">
                            <p className="truncate text-[10px] font-bold uppercase tracking-wider text-amber-300">
                              #{m.card.rank} {m.card.name}
                            </p>
                            <ExistingMatchThumb card={m.card} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {savedMsg && <p className="text-emerald-300">{savedMsg}</p>}
          {saveCard.error && <p className="text-rose-300">{saveCard.error.message}</p>}

          <button
            type="button"
            disabled={saveCard.isPending || !name.trim()}
            onClick={() => saveCard.mutate()}
            className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 font-bold text-surface-950 hover:bg-amber-400 disabled:opacity-45"
          >
            <Save className="h-4 w-4" /> {editingCard ? "Update Card" : t("admin.save")}
          </button>
        </section>

        <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">{t("admin.livePreview")}</span>
            <div className="flex flex-wrap gap-1">
              {catalog.finishes.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setPreviewFinishId(f.id)}
                  className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                    activeFinish?.id === f.id ? "bg-amber-500 text-surface-950" : "bg-surface-800 text-slate-300"
                  }`}
                >
                  {language === "de" ? f.name_de : f.name_en}
                </button>
              ))}
            </div>
          </div>
          {activeRarity && activeFinish && <Card3DViewer card={previewCard} rarity={activeRarity} finish={activeFinish} />}
        </section>
      </div>

      <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-sm font-extrabold text-white">
              Manage Active Cards ({catalog.cards.length})
            </h3>
            <button
              type="button"
              disabled={rebalanceRanksMutation.isPending}
              onClick={() => rebalanceRanksMutation.mutate()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/20 disabled:opacity-50"
            >
              <ArrowUpDown className="h-3 w-3" />
              {rebalanceRanksMutation.isPending
                ? language === "de"
                  ? "Sortiere..."
                  : "Sorting..."
                : language === "de"
                  ? "Ränge nach Seltenheit fixen"
                  : "Fix Ranks by Rarity"}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, #rank, or source..."
                className="w-full rounded-lg border border-white/10 bg-surface-950 py-1.5 pl-8 pr-3 text-white"
              />
            </div>
            <div className="inline-flex rounded-lg border border-white/10 bg-surface-950 p-0.5">
              <button
                type="button"
                onClick={() => setManageView("grid")}
                title={language === "de" ? "Raster-Ansicht" : "Grid View"}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                  manageView === "grid" ? "bg-amber-500 text-surface-950" : "text-slate-400 hover:text-white"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                {language === "de" ? "Raster" : "Grid"}
              </button>
              <button
                type="button"
                onClick={() => setManageView("list")}
                title={language === "de" ? "Listen-Ansicht" : "List View"}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-bold transition ${
                  manageView === "list" ? "bg-amber-500 text-surface-950" : "text-slate-400 hover:text-white"
                }`}
              >
                <List className="h-3.5 w-3.5" />
                {language === "de" ? "Liste" : "List"}
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-white/[0.07] bg-surface-950/70 p-2.5">
          <span className="mr-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
            {language === "de" ? "Seltenheit:" : "Rarity:"}
          </span>
          <button
            type="button"
            onClick={() => setRarityFilter("__all__")}
            className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
              rarityFilter === "__all__"
                ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                : "border-white/10 bg-surface-900 text-slate-300 hover:text-white"
            }`}
          >
            {language === "de" ? "Alle" : "All"} ({catalog.cards.length})
          </button>
          {sortedRarities.map((r) => {
            const count = rarityCounts.get(r.id) ?? 0;
            const cfg = (r.style_config ?? {}) as Record<string, unknown>;
            const accentColor = String(cfg.color ?? cfg.badgeText ?? cfg.defaultColor ?? "#94a3b8");
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => setRarityFilter((prev) => (prev === r.id ? "__all__" : r.id))}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                  rarityFilter === r.id
                    ? "border-amber-400/60 bg-amber-500/15 text-white"
                    : "border-white/10 bg-surface-900 text-slate-300 hover:text-white"
                }`}
              >
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: accentColor }} />
                <span>{language === "de" ? r.name_de : r.name_en}</span>
                <span className="font-mono text-[10px] text-slate-400">({count})</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-2 rounded-xl border border-white/[0.07] bg-surface-950/70 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-300">
              <Users className="h-3.5 w-3.5 text-amber-400" />
              {language === "de"
                ? "Nach Quelle filtern & massenauswählen"
                : "Filter & Mass-Select by Source"}
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={selectAllVisible}
                disabled={filteredCards.length === 0}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-surface-800 disabled:opacity-40"
              >
                <CheckSquare className="h-3 w-3 text-amber-300" />
                {language === "de"
                  ? `Alle sichtbaren auswählen (${filteredCards.length})`
                  : `Select All Visible (${filteredCards.length})`}
              </button>
              {selectedCardIds.size > 0 && (
                <button
                  type="button"
                  onClick={clearSelection}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1 text-[11px] font-semibold text-slate-400 hover:text-white"
                >
                  <X className="h-3 w-3" />
                  {language === "de" ? "Auswahl aufheben" : "Clear"}
                </button>
              )}
            </div>
          </div>

          <div className="bommel-scroll flex max-h-24 flex-wrap gap-1.5 overflow-y-auto pr-1">
            <button
              type="button"
              onClick={() => {
                setSourceGroupFilter("__all__");
                setBulkStatusMsg(null);
              }}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                sourceGroupFilter === "__all__"
                  ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                  : "border-white/10 bg-surface-900 text-slate-300 hover:text-white"
              }`}
            >
              {language === "de" ? "Alle" : "All"} ({catalog.cards.length})
            </button>
            {sourceGroups.unlinkedTotal > 0 && (
              <button
                type="button"
                onClick={() => selectSourceGroup("__unlinked__")}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                  sourceGroupFilter === "__unlinked__"
                    ? "border-rose-400/60 bg-rose-500/20 text-rose-200"
                    : "border-rose-500/25 bg-surface-900 text-rose-300 hover:border-rose-400/50"
                }`}
              >
                {language === "de" ? "Ohne Account" : "Unlinked"} ({sourceGroups.unlinkedTotal})
              </button>
            )}
            {sourceGroups.noSourceTotal > 0 && (
              <button
                type="button"
                onClick={() => selectSourceGroup("__none__")}
                className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                  sourceGroupFilter === "__none__"
                    ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                    : "border-white/10 bg-surface-900 text-slate-400 hover:text-white"
                }`}
              >
                {language === "de" ? "(Keine Quelle)" : "(No Source)"} ({sourceGroups.noSourceTotal})
              </button>
            )}
            {sourceGroups.groups.map((g) => (
              <button
                key={g.key}
                type="button"
                onClick={() => selectSourceGroup(g.key)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  sourceGroupFilter === g.key
                    ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                    : "border-white/10 bg-surface-900 text-slate-300 hover:text-white"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    g.unlinkedCount === 0 ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
                <span>{g.label}</span>
                <span className="font-mono text-[10px] opacity-75">({g.count})</span>
              </button>
            ))}
          </div>

          {selectedCardIds.size > 0 && (
            <div className="space-y-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-extrabold text-amber-200">
                  {language === "de"
                    ? `${selectedCardIds.size} Karten ausgewählt — Quelle & Veröffentlicher ändern`
                    : `${selectedCardIds.size} cards selected — Bulk Edit Source & Publisher`}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-300">
                    {language === "de" ? "Veröffentlicht von (Account)" : "Published by (Account)"}
                  </span>
                  <select
                    value={bulkPublisherValue}
                    onChange={(e) => setBulkPublisherValue(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-surface-950 px-2.5 py-1.5 text-white"
                  >
                    <option value="__keep__">
                      {language === "de" ? "— Unverändert lassen —" : "— Keep unchanged —"}
                    </option>
                    <option value="__clear__">
                      {language === "de" ? "— Account entfernen —" : "— Clear Account —"}
                    </option>
                    {(profilesQuery.data ?? []).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.username}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-slate-300">
                    {language === "de" ? "Quellen-Modus" : "Source Mode"}
                  </span>
                  <select
                    value={bulkSourceMode}
                    onChange={(e) => setBulkSourceMode(e.target.value as "account" | "custom" | "keep")}
                    className="w-full rounded-lg border border-white/15 bg-surface-950 px-2.5 py-1.5 text-white"
                  >
                    <option value="account">
                      {language === "de"
                        ? "Account als Quelle nutzen (klickbar)"
                        : "Use Account as Source (clickable)"}
                    </option>
                    <option value="custom">
                      {language === "de" ? "Eigener Quellenname" : "Custom Source Name"}
                    </option>
                    <option value="keep">
                      {language === "de" ? "Quelle unverändert lassen" : "Keep Source unchanged"}
                    </option>
                  </select>
                </label>

                {bulkSourceMode === "custom" ? (
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-300">
                      {language === "de" ? "Eigener Quellenname" : "Custom Source Name"}
                    </span>
                    <input
                      value={bulkSourceLabel}
                      onChange={(e) => setBulkSourceLabel(e.target.value)}
                      placeholder={language === "de" ? "z. B. YouTube, Stream..." : "e.g. YouTube, Stream..."}
                      className="w-full rounded-lg border border-white/15 bg-surface-950 px-2.5 py-1.5 text-white"
                    />
                  </label>
                ) : (
                  <div className="flex items-end">
                    <button
                      type="button"
                      disabled={
                        bulkSourceMutation.isPending ||
                        (bulkPublisherValue === "__keep__" && bulkSourceMode === "keep")
                      }
                      onClick={() => bulkSourceMutation.mutate()}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 font-extrabold text-surface-950 hover:bg-amber-400 disabled:opacity-45"
                    >
                      <Link2 className="h-3.5 w-3.5" />
                      {bulkSourceMutation.isPending
                        ? language === "de"
                          ? "Wird gespeichert..."
                          : "Applying..."
                        : language === "de"
                          ? `Auf ${selectedCardIds.size} Karten anwenden`
                          : `Apply to ${selectedCardIds.size} Cards`}
                    </button>
                  </div>
                )}
              </div>

              {bulkSourceMode === "custom" && (
                <button
                  type="button"
                  disabled={bulkSourceMutation.isPending}
                  onClick={() => bulkSourceMutation.mutate()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 font-extrabold text-surface-950 hover:bg-amber-400 disabled:opacity-45"
                >
                  <Link2 className="h-3.5 w-3.5" />
                  {bulkSourceMutation.isPending
                    ? language === "de"
                      ? "Wird gespeichert..."
                      : "Applying..."
                    : language === "de"
                      ? `Auf ${selectedCardIds.size} Karten anwenden`
                      : `Apply to ${selectedCardIds.size} Cards`}
                </button>
              )}

              {bulkSourceMutation.error && (
                <p className="text-rose-300">{bulkSourceMutation.error.message}</p>
              )}
            </div>
          )}

          {bulkStatusMsg && <p className="text-emerald-300">{bulkStatusMsg}</p>}
        </div>

        {deleteCardMutation.error && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-rose-200">
            {deleteCardMutation.error.message}
          </p>
        )}

        <div
          className={
            manageView === "grid"
              ? "bommel-scroll grid max-h-[540px] grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2 lg:grid-cols-3"
              : "bommel-scroll max-h-[480px] space-y-1.5 overflow-y-auto pr-1"
          }
        >
          {pagedCards.map((card) => {
            const rarity = rarityMap.get(card.rarity_id);
            const isDeleting = deleteTargetId === card.id;
            const isSelected = selectedCardIds.has(card.id);
            const publisherName = card.source_user_id ? catalog.sourceUsers?.[card.source_user_id] ?? null : null;
            const rarityCfg = (rarity?.style_config ?? {}) as Record<string, unknown>;
            const rarityDot = String(rarityCfg.color ?? rarityCfg.badgeText ?? rarityCfg.defaultColor ?? "#94a3b8");

            if (manageView === "grid") {
              return (
                <div
                  key={card.id}
                  onClick={() => toggleCardSelected(card.id)}
                  className={`flex cursor-pointer flex-col justify-between gap-2 rounded-xl border p-2.5 transition ${
                    isSelected
                      ? "border-amber-400/70 bg-amber-500/10 ring-1 ring-amber-400/35"
                      : "border-white/[0.07] bg-surface-950/75 hover:border-white/20 hover:bg-surface-900/70"
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <span className="mt-1 shrink-0 text-slate-400">
                      {isSelected ? (
                        <CheckSquare className="h-4 w-4 text-amber-400" />
                      ) : (
                        <Square className="h-4 w-4" />
                      )}
                    </span>
                    <StudioRowThumb card={card} />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[11px] font-black text-amber-300">#{card.rank}</span>
                        <span className="truncate font-bold text-white">{card.name}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        {rarity && (
                          <span className="inline-flex items-center gap-1 rounded bg-surface-800 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-200">
                            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: rarityDot }} />
                            {language === "de" ? rarity.name_de : rarity.name_en}
                          </span>
                        )}
                        {publisherName ? (
                          <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                            <Link2 className="h-2.5 w-2.5" />
                            {publisherName}
                          </span>
                        ) : (
                          <span className="rounded bg-surface-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                            {card.source_label || (language === "de" ? "Kein Account" : "Unlinked")}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div
                    className="flex items-center justify-end gap-1.5 border-t border-white/[0.06] pt-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => loadCardForEdit(card)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-800 px-2.5 py-1 font-semibold text-slate-200 hover:bg-surface-700"
                    >
                      <Edit3 className="h-3 w-3" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTargetId(isDeleting ? null : card.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/35 px-2.5 py-1 font-semibold text-rose-200 hover:bg-rose-900/50"
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </button>
                  </div>

                  {isDeleting && (
                    <div className="flex items-center gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
                      <input
                        value={deleteReason}
                        onChange={(e) => setDeleteReason(e.target.value)}
                        placeholder="Delete reason..."
                        className="min-w-0 flex-1 rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1.5 text-white"
                      />
                      <button
                        type="button"
                        disabled={deleteCardMutation.isPending}
                        onClick={() =>
                          deleteCardMutation.mutate({
                            id: card.id,
                            reason: deleteReason.trim() || "Admin removed card",
                          })
                        }
                        className="shrink-0 rounded-lg bg-rose-600 px-2.5 py-1.5 font-bold text-white hover:bg-rose-500 disabled:opacity-50"
                      >
                        Confirm
                      </button>
                    </div>
                  )}
                </div>
              );
            }

            return (
              <div
                key={card.id}
                onClick={() => toggleCardSelected(card.id)}
                className={`cursor-pointer space-y-2 rounded-xl border px-3 py-2 transition ${
                  isSelected
                    ? "border-amber-400/55 bg-amber-500/10"
                    : "border-white/[0.06] bg-surface-950/70 hover:border-white/15"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="shrink-0 text-slate-400">
                      {isSelected ? (
                        <CheckSquare className="h-4 w-4 text-amber-400" />
                      ) : (
                        <Square className="h-4 w-4" />
                      )}
                    </span>
                    <StudioRowThumb card={card} />
                    <span className="font-mono font-bold text-slate-400">#{card.rank}</span>
                    <span className="truncate font-bold text-white">{card.name}</span>
                    {rarity && (
                      <span className="inline-flex items-center gap-1 rounded bg-surface-800 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-300">
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: rarityDot }} />
                        {language === "de" ? rarity.name_de : rarity.name_en}
                      </span>
                    )}
                    {(card.source_label || publisherName) && (
                      <span className="truncate text-[11px] text-slate-400">
                        · {card.source_label || publisherName}
                      </span>
                    )}
                    {publisherName ? (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                        <Link2 className="h-2.5 w-2.5" />
                        {publisherName}
                      </span>
                    ) : (
                      <span className="shrink-0 rounded bg-surface-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">
                        {language === "de" ? "Kein Account" : "Unlinked"}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => loadCardForEdit(card)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-800 px-2.5 py-1 font-semibold text-slate-200 hover:bg-surface-700"
                    >
                      <Edit3 className="h-3 w-3" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTargetId(isDeleting ? null : card.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/35 px-2.5 py-1 font-semibold text-rose-200 hover:bg-rose-900/50"
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </button>
                  </div>
                </div>

                {isDeleting && (
                  <div className="flex items-center gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
                    <input
                      value={deleteReason}
                      onChange={(e) => setDeleteReason(e.target.value)}
                      placeholder="Delete reason (owners will be refunded coins)..."
                      className="flex-1 rounded-lg border border-white/10 bg-surface-900 px-3 py-1.5 text-white"
                    />
                    <button
                      type="button"
                      disabled={deleteCardMutation.isPending}
                      onClick={() =>
                        deleteCardMutation.mutate({
                          id: card.id,
                          reason: deleteReason.trim() || "Admin removed card",
                        })
                      }
                      className="rounded-lg bg-rose-600 px-3.5 py-1.5 font-bold text-white hover:bg-rose-500 disabled:opacity-50"
                    >
                      Confirm Delete
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {totalPages > 1 && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.07] bg-surface-950/70 px-3 py-2 text-[11px]">
            <span className="text-slate-400">
              {language === "de"
                ? `Zeige ${safePage * ADMIN_CARDS_PAGE_SIZE + 1}–${Math.min(filteredCards.length, (safePage + 1) * ADMIN_CARDS_PAGE_SIZE)} von ${filteredCards.length}`
                : `Showing ${safePage * ADMIN_CARDS_PAGE_SIZE + 1}–${Math.min(filteredCards.length, (safePage + 1) * ADMIN_CARDS_PAGE_SIZE)} of ${filteredCards.length}`}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={safePage === 0}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1 font-semibold text-slate-200 hover:bg-surface-800 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                {language === "de" ? "Zurück" : "Prev"}
              </button>
              <span className="px-2 font-mono font-bold text-slate-300">
                {safePage + 1} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                disabled={safePage >= totalPages - 1}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1 font-semibold text-slate-200 hover:bg-surface-800 disabled:opacity-40"
              >
                {language === "de" ? "Weiter" : "Next"}
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}