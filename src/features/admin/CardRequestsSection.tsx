import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Crop,
  Edit3,
  Eye,
  RefreshCw,
  RotateCcw,
  ScanSearch,
  Search,
  Shield,
  Sparkles,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card3DViewer } from "@/components/card/Card3DViewer";
import { ImageCropModal } from "@/components/common/ImageCropModal";
import {
  CARD_BORDER_EFFECT_OPTIONS,
  extractCardCustomStyle,
  type CardBorderEffectOption,
} from "@/config/effectRegistries";
import {
  computeCardDropBreakdown,
  computeDismantleCoins,
  computeFinishProbabilities,
} from "@/features/collection/collectionUtils";
import { useCardImage } from "@/hooks/useCardImage";
import { cardRequestService } from "@/services/cardRequestService";
import { catalogService } from "@/services/catalogService";
import { storageService } from "@/services/storageService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type {
  CardRecord,
  CardRequestWithRequester,
  CatalogSnapshot,
  FinishVariantRecord,
  RarityRecord,
} from "@/types/domain";
import {
  DUPLICATE_DETECTOR_ENABLED,
  clearScannedVisualHashes,
  findUploadDuplicates,
  getCardDHash,
  setScannedVisualHash,
  VISUAL_DUPLICATE_MAX_DISTANCE,
} from "./duplicateCheckUtils";
import { HelperCatalogBrowser } from "./HelperCatalogBrowser";
import { computeDHashFromImageUrl, hammingDistanceHex64, normalizeCardImage } from "./imagePipeline";

function finishColorClass(finish: FinishVariantRecord): string {
  if (finish.effect_type === "holo_rainbow") return "text-fuchsia-300";
  if (finish.effect_type === "glitch") return "text-cyan-300";
  if (finish.effect_type === "custom_gradient") return "text-indigo-300";
  return "text-slate-100";
}

function formatChance(prob: number): { pct: string; oneIn: string } {
  const pctNum = prob * 100;
  const pct = pctNum < 0.01 ? pctNum.toFixed(5) : pctNum < 1 ? pctNum.toFixed(4) : pctNum.toFixed(2);
  const oneIn = prob > 0 ? Math.max(1, Math.round(1 / prob)).toLocaleString() : "—";
  return { pct: `${pct}%`, oneIn };
}

function getRemainingPreviewDays(reviewedAt: string | null): number {
  if (!reviewedAt) return 7;
  const expiresAt = new Date(reviewedAt).getTime() + 7 * 24 * 60 * 60 * 1000;
  return Math.max(0, Math.ceil((expiresAt - Date.now()) / (24 * 60 * 60 * 1000)));
}

function getRemainingHours(reviewedAt: string | null, windowHours: number): number {
  if (!reviewedAt) return 0;
  const expiresAt = new Date(reviewedAt).getTime() + windowHours * 60 * 60 * 1000;
  return Math.max(0, Math.ceil((expiresAt - Date.now()) / (60 * 60 * 1000)));
}

function CardStatsPreview({
  card,
  rarity,
  catalog,
  language,
  publishedByUsername,
}: {
  card: CardRecord;
  rarity: RarityRecord;
  catalog: CatalogSnapshot;
  language: "en" | "de";
  publishedByUsername?: string | null;
}) {
  const { t } = useTranslation();
  const sortedFinishes = useMemo(
    () => [...catalog.finishes].sort((a, b) => a.tier_order - b.tier_order),
    [catalog.finishes],
  );
  const simulatedCatalog = useMemo<CatalogSnapshot>(() => {
    const alreadyInCatalog = catalog.cards.some((c) => c.id === card.id);
    return alreadyInCatalog ? catalog : { ...catalog, cards: [...catalog.cards, card] };
  }, [catalog, card]);

  const basePts = card.custom_point_value ?? rarity.base_point_value;
  const dropBreakdown = computeCardDropBreakdown(card, simulatedCatalog);
  const cardProb = dropBreakdown.cardProb;
  const cardsPerPack = catalog.packTypes.find((p) => p.slug === "classic")?.cards_per_pack ?? 3;
  const packProb = 1 - Math.pow(1 - cardProb, cardsPerPack);
  const tierChance = formatChance(dropBreakdown.rarityTierProb);
  const cardChance = formatChance(cardProb);
  const packChance = formatChance(packProb);
  const finishProbs = computeFinishProbabilities(catalog.finishes);

  return (
    <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#14151b] p-3.5 text-[11px]">
      <div>
        <h4 className="truncate text-sm font-black tracking-tight text-white">
          #{card.rank} {card.name}
        </h4>
        <p className="font-mono text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
          {language === "de" ? rarity.name_de : rarity.name_en}
        </p>
      </div>

      <dl className="space-y-2 border-t border-white/[0.06] pt-2.5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <dt className="text-slate-400">{t("collection.scoreValue")}</dt>
          <dd className="font-mono font-bold">
            {sortedFinishes.map((f, idx) => (
              <span key={f.id}>
                {idx > 0 && <span className="mx-1 text-slate-600">/</span>}
                <span className={finishColorClass(f)} title={language === "de" ? f.name_de : f.name_en}>
                  {Math.round(basePts * f.point_multiplier).toLocaleString()}
                </span>
              </span>
            ))}
          </dd>
        </div>

        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <dt className="text-slate-400">{language === "de" ? "Zerlegen (Coins)" : "Dismantle Coins"}</dt>
          <dd className="font-mono font-bold">
            {sortedFinishes.map((f, idx) => (
              <span key={f.id}>
                {idx > 0 && <span className="mx-1 text-slate-600">/</span>}
                <span className={finishColorClass(f)} title={language === "de" ? f.name_de : f.name_en}>
                  {computeDismantleCoins(card, rarity, f).toLocaleString()}
                </span>
              </span>
            ))}
          </dd>
        </div>

        <div className="space-y-0.5">
          <dt className="text-slate-400">
            {language === "de" ? "Seltenheits-Chance" : "Rarity Tier Rate"}
          </dt>
          <dd className="font-mono text-slate-200">
            {dropBreakdown.isFixedOverride
              ? language === "de"
                ? "Eigene Fix-Rate"
                : "Custom fixed rate"
              : `${tierChance.pct} ${t("collection.perCard")} (${t("collection.oneIn", { n: tierChance.oneIn })})`}
          </dd>
        </div>

        <div className="space-y-0.5">
          <dt className="text-slate-400">
            {language === "de" ? "Diese Karte" : "This Card"}
          </dt>
          <dd className="font-mono text-slate-200">
            {cardChance.pct} {t("collection.perCard")} ({t("collection.oneIn", { n: cardChance.oneIn })}) ·{" "}
            {packChance.pct} {t("collection.perPack")}
            {!dropBreakdown.isFixedOverride && dropBreakdown.poolSize > 0
              ? ` · ${(dropBreakdown.withinRarityProb * 100).toFixed(1)}% (${dropBreakdown.poolSize})`
              : ""}
          </dd>
        </div>

        {sortedFinishes
          .filter((f) => f.tier_order >= 1)
          .map((f) => {
            const combined = formatChance(cardProb * (finishProbs.get(f.id) ?? 0));
            const label = language === "de" ? f.name_de : f.name_en;
            return (
              <div key={f.id} className="space-y-0.5">
                <dt className="text-slate-400">{t("collection.finishChance", { finish: label })}</dt>
                <dd className={`font-mono ${finishColorClass(f)}`}>
                  {combined.pct} {t("collection.perCard")} ({t("collection.oneIn", { n: combined.oneIn })})
                </dd>
              </div>
            );
          })}

        <div className="space-y-1.5 border-t border-white/[0.06] pt-2">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <dt className="text-slate-400">{language === "de" ? "Quelle" : "Source"}</dt>
            <dd className="font-semibold text-white">
              {card.source_label || publishedByUsername || "—"}
            </dd>
          </div>
          {publishedByUsername && (
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <dt className="text-slate-400">{language === "de" ? "Veröffentlicht von" : "Published by"}</dt>
              <dd className="font-semibold text-amber-300">{publishedByUsername}</dd>
            </div>
          )}
        </div>
      </dl>
    </div>
  );
}

function useSignedImage(path: string | null) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!path) {
      setUrl(null);
      return;
    }
    let active = true;
    void storageService
      .createSignedCardUrl(path, 900)
      .then((signed) => {
        if (active) setUrl(signed);
      })
      .catch(() => {
        if (active) setUrl(null);
      });
    return () => {
      active = false;
    };
  }, [path]);

  return url;
}

function RequestThumb({ path, alt, language = "en" }: { path: string; alt: string; language?: "en" | "de" }) {
  const url = useSignedImage(path || null);
  return (
    <div className="aspect-video w-32 shrink-0 overflow-hidden rounded-lg bg-surface-900 ring-1 ring-white/10">
      {!path ? (
        <div className="flex h-full w-full items-center justify-center bg-surface-950 px-2 text-center text-[10px] font-semibold text-slate-500">
          {language === "de" ? "Abgelaufen (>7T)" : "Expired (>7d)"}
        </div>
      ) : url ? (
        <img src={url} alt={alt} className="h-full w-full object-cover" />
      ) : (
        <div className="h-full w-full animate-pulse bg-surface-800" />
      )}
    </div>
  );
}

function DeclinedCardPreviewModal({
  request,
  catalog,
  language,
  onClose,
}: {
  request: CardRequestWithRequester;
  catalog: CatalogSnapshot;
  language: "en" | "de";
  onClose: () => void;
}) {
  const signedUrl = useSignedImage(request.image_path || null);
  const [finishId, setFinishId] = useState(catalog.finishes[0]?.id ?? "");
  const rarity =
    catalog.rarities.find((r) => r.id === request.suggested_rarity_id) ?? catalog.rarities[0];
  const finish = catalog.finishes.find((f) => f.id === finishId) ?? catalog.finishes[0];
  const remainingDays = getRemainingPreviewDays(request.reviewed_at);
  const backdropDownRef = useRef(false);

  const declinedCard: CardRecord = {
    id: `declined-${request.id}`,
    rank: catalog.cards.length + 1,
    name: request.name,
    rarity_id: rarity?.id ?? request.suggested_rarity_id,
    source_user_id: request.requester_id,
    source_label: request.source_label ?? request.requester_username,
    description: request.description ?? null,
    image_path: signedUrl ?? "",
    image_hash: request.image_hash,
    custom_drop_weight: null,
    custom_drop_rate: null,
    custom_dismantle_coins: null,
    custom_point_value: null,
    custom_border_color: null,
    is_hidden: false,
    status: "active",
    batch_id: null,
    set_id: null,
    audio_path: null,
    metadata: {},
    mint_counter: 0,
    created_at: request.created_at,
    updated_at: request.updated_at,
  };

  return createPortal(
    <div
      onPointerDown={(e) => {
        backdropDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropDownRef.current && e.target === e.currentTarget) {
          onClose();
        }
        backdropDownRef.current = false;
      }}
      className="fixed inset-0 z-[105] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bommel-scroll relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-rose-500/35 bg-[#14151b] p-6 shadow-2xl"
      >
        <button
          type="button"
          onClick={onClose}
          className="absolute right-5 top-5 flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-surface-800 text-slate-300 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="mb-4 flex flex-wrap items-center gap-2 pr-10">
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-300">
            <XCircle className="h-3.5 w-3.5" />
            {language === "de" ? "Abgelehnter Vorschlag" : "Declined Card Request"}
          </span>
          <span className="rounded-full border border-white/10 bg-surface-900 px-2.5 py-0.5 font-mono text-[10px] font-bold text-slate-300">
            {language === "de"
              ? `Vorschau noch ${remainingDays}T gespeichert`
              : `Preview kept for ${remainingDays}d`}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-[270px_1fr]">
          <div className="space-y-3">
            <div className="flex flex-wrap justify-center gap-1">
              {catalog.finishes.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFinishId(f.id)}
                  className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                    finish?.id === f.id ? "bg-amber-500 text-surface-950" : "bg-surface-800 text-slate-300"
                  }`}
                >
                  {language === "de" ? f.name_de : f.name_en}
                </button>
              ))}
            </div>
            {rarity && finish && <Card3DViewer card={declinedCard} rarity={rarity} finish={finish} />}
          </div>

          <div className="space-y-4">
            {rarity && (
              <CardStatsPreview
                card={declinedCard}
                rarity={rarity}
                catalog={catalog}
                language={language}
                publishedByUsername={request.requester_username}
              />
            )}

            <div className="space-y-1.5 rounded-xl border border-white/[0.07] bg-surface-900/75 p-3.5 text-xs text-slate-300">
              <p>
                <span className="text-slate-400">{language === "de" ? "Eingereicht von:" : "Requested by:"}</span>{" "}
                <strong className="text-white">{request.requester_username}</strong> ·{" "}
                <span className="font-mono text-[11px] text-slate-400">
                  {new Date(request.created_at).toLocaleString()}
                </span>
              </p>
              {request.reviewed_by_username && (
                <p>
                  <span className="text-slate-400">{language === "de" ? "Abgelehnt von:" : "Declined by:"}</span>{" "}
                  <strong className="text-rose-300">{request.reviewed_by_username}</strong>
                  {request.reviewed_at && (
                    <span className="font-mono text-[11px] text-slate-400">
                      {" "}
                      · {new Date(request.reviewed_at).toLocaleString()}
                    </span>
                  )}
                </p>
              )}
              {request.review_note && (
                <p className="rounded-lg bg-surface-950/80 px-2.5 py-1.5 text-slate-200">
                  “{request.review_note}”
                </p>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function ExistingCatalogThumb({ card }: { card: CardRecord }) {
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

export function CardRequestsSection({
  catalog,
  isAdmin,
  currentUserId,
}: {
  catalog: CatalogSnapshot;
  isAdmin: boolean;
  currentUserId: string;
}) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const pushToast = useToastStore((s) => s.push);
  const queryClient = useQueryClient();

  const [view, setView] = useState<"pending" | "approved" | "rejected">("pending");
  const [search, setSearch] = useState("");
  const [activeRequest, setActiveRequest] = useState<CardRequestWithRequester | null>(null);
  const [reviewMode, setReviewMode] = useState<"pending" | "edit-accepted" | "republish-declined">("pending");
  const [declinedPreview, setDeclinedPreview] = useState<CardRequestWithRequester | null>(null);
  const [visualHashesVersion, setVisualHashesVersion] = useState(0);
  const [scanProgress, setScanProgress] = useState<{ done: number; total: number } | null>(null);
  const [liveRequestDHash, setLiveRequestDHash] = useState<string | null>(null);
  const scanRunningRef = useRef(false);
  const [revertTargetId, setRevertTargetId] = useState<string | null>(null);
  const [revertReason, setRevertReason] = useState("");
  const [showCatalogLookup, setShowCatalogLookup] = useState(true);

  const [editName, setEditName] = useState("");
  const [editRarityId, setEditRarityId] = useState("");
  const [editRankInput, setEditRankInput] = useState("");
  const [editSourceUserId, setEditSourceUserId] = useState("");
  const [editSourceLabel, setEditSourceLabel] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editReviewNote, setEditReviewNote] = useState("");
  const [editEffectType, setEditEffectType] = useState<CardBorderEffectOption>("default");
  const [editPrimaryColor, setEditPrimaryColor] = useState("#38bdf8");
  const [editSecondaryColor, setEditSecondaryColor] = useState("#e0f2fe");
  const [editCustomBadge, setEditCustomBadge] = useState(false);
  const [editBadgeBg, setEditBadgeBg] = useState("#0c2538");
  const [editBadgeText, setEditBadgeText] = useState("#7dd3fc");
  const [previewFinishId, setPreviewFinishId] = useState(catalog.finishes[0]?.id ?? "");

  const [baseFile, setBaseFile] = useState<File | null>(null);
  const [baseFileUrl, setBaseFileUrl] = useState<string | null>(null);
  const [rawFile, setRawFile] = useState<File | null>(null);
  const [isCropped, setIsCropped] = useState(false);
  const [cropOpen, setCropOpen] = useState(false);
  const [normalized, setNormalized] = useState<{
    blob: Blob;
    previewUrl: string;
    hash: string;
    dhash: string;
  } | null>(null);

  const requestsQuery = useQuery({
    queryKey: ["admin-card-requests"],
    queryFn: () => cardRequestService.listAllRequests(),
    staleTime: 1000 * 10,
  });

  const profilesQuery = useQuery({
    queryKey: ["card-source-profile-options"],
    queryFn: () => cardRequestService.listProfileOptions(),
    staleTime: 1000 * 60 * 5,
  });

  const profileNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const [id, username] of Object.entries(catalog.sourceUsers ?? {})) {
      map.set(id, username);
    }
    for (const p of profilesQuery.data ?? []) {
      map.set(p.id, p.username);
    }
    return map;
  }, [catalog.sourceUsers, profilesQuery.data]);

  const cardByIdMap = useMemo(() => new Map(catalog.cards.map((c) => [c.id, c])), [catalog.cards]);

  useEffect(() => {
    if (!baseFile) {
      setBaseFileUrl(null);
      return;
    }
    const url = URL.createObjectURL(baseFile);
    setBaseFileUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [baseFile]);

  useEffect(() => {
    if (!rawFile) return;
    let active = true;
    void normalizeCardImage(rawFile, { fitMode: "blur-contain" }).then((res) => {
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
  }, [rawFile]);

  const editingAcceptedCard =
    reviewMode === "edit-accepted" && activeRequest?.accepted_card_id
      ? cardByIdMap.get(activeRequest.accepted_card_id) ?? null
      : null;

  const activeSignedUrl = useSignedImage(editingAcceptedCard?.image_path ?? activeRequest?.image_path ?? null);

  const openReview = (req: CardRequestWithRequester, mode: "pending" | "republish-declined" = "pending") => {
    setActiveRequest(req);
    setReviewMode(mode);
    setEditName(req.name);
    setEditRarityId(req.suggested_rarity_id);
    setEditRankInput("");
    setEditSourceUserId(req.requester_id);
    setEditSourceLabel(req.source_label ?? "");
    setEditDescription(req.description ?? "");
    setEditReviewNote("");
    setEditEffectType("default");
    setEditPrimaryColor("#38bdf8");
    setEditSecondaryColor("#e0f2fe");
    setEditCustomBadge(false);
    setEditBadgeBg("#0c2538");
    setEditBadgeText("#7dd3fc");
    setBaseFile(null);
    setRawFile(null);
    setIsCropped(false);
    setCropOpen(false);
    setNormalized(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const openEditAccepted = (req: CardRequestWithRequester, existingCard: CardRecord) => {
    setActiveRequest(req);
    setReviewMode("edit-accepted");
    setEditName(existingCard.name);
    setEditRarityId(existingCard.rarity_id);
    setEditRankInput(String(existingCard.rank));
    setEditSourceUserId(existingCard.source_user_id ?? req.requester_id);
    setEditSourceLabel(existingCard.source_label ?? "");
    setEditDescription(existingCard.description ?? "");
    setEditReviewNote("");
    const existingStyle = extractCardCustomStyle(existingCard);
    setEditEffectType(existingStyle?.effectType ?? "default");
    setEditPrimaryColor(existingStyle?.primaryColor ?? existingCard.custom_border_color ?? "#38bdf8");
    setEditSecondaryColor(existingStyle?.secondaryColor ?? "#e0f2fe");
    if (existingStyle?.badgeBg || existingStyle?.badgeText) {
      setEditCustomBadge(true);
      setEditBadgeBg(existingStyle.badgeBg ?? "#0c2538");
      setEditBadgeText(existingStyle.badgeText ?? "#7dd3fc");
    } else {
      setEditCustomBadge(false);
      setEditBadgeBg("#0c2538");
      setEditBadgeText("#7dd3fc");
    }
    setBaseFile(null);
    setRawFile(null);
    setIsCropped(false);
    setCropOpen(false);
    setNormalized(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const closeReview = () => {
    setActiveRequest(null);
    setReviewMode("pending");
    setBaseFile(null);
    setRawFile(null);
    setIsCropped(false);
    setCropOpen(false);
    setNormalized(null);
  };

  const rarityMap = useMemo(() => new Map(catalog.rarities.map((r) => [r.id, r])), [catalog.rarities]);
  const selectedRarity = rarityMap.get(editRarityId) ?? catalog.rarities[0];
  const selectedFinish = catalog.finishes.find((f) => f.id === previewFinishId) ?? catalog.finishes[0];
  const selectedEffectMeta =
    CARD_BORDER_EFFECT_OPTIONS.find((opt) => opt.value === editEffectType) ?? CARD_BORDER_EFFECT_OPTIONS[0];

  const acceptMutation = useMutation({
    mutationFn: async () => {
      if (!activeRequest) return;
      if (!editName.trim()) throw new Error("Card name required");

      let newImagePath: string | null = null;
      let newImageHash: string | null = null;
      let newImageDHash: string | null = null;
      if (normalized) {
        newImagePath = await storageService.uploadCardWebp(normalized.blob, normalized.hash);
        newImageHash = normalized.hash;
        newImageDHash = normalized.dhash;
      }

      const customStyle: Record<string, string> = {};
      if (selectedRarity?.allow_per_card_border_color) {
        if (editEffectType !== "default") customStyle.effectType = editEffectType;
        customStyle.primaryColor = editPrimaryColor;
        customStyle.secondaryColor = editSecondaryColor;
        if (editCustomBadge) {
          customStyle.badgeBg = editBadgeBg;
          customStyle.badgeText = editBadgeText;
        }
      }

      await cardRequestService.acceptRequest({
        requestId: activeRequest.id,
        name: editName.trim(),
        rarityId: editRarityId,
        rank: editRankInput ? Number(editRankInput) : null,
        sourceLabel: editSourceLabel.trim() || null,
        sourceUserId: editSourceUserId || activeRequest.requester_id,
        description: isAdmin ? editDescription.trim() || null : activeRequest.description ?? null,
        imagePath: newImagePath,
        imageHash: newImageHash,
        imageDHash: newImageDHash,
        customBorderColor: selectedRarity?.allow_per_card_border_color ? editPrimaryColor : null,
        customStyle: selectedRarity?.allow_per_card_border_color ? customStyle : null,
        reviewNote: editReviewNote.trim() || null,
      });

      if (newImagePath && activeRequest.image_path !== newImagePath) {
        await storageService.deleteCardImages([activeRequest.image_path]).catch(() => {});
      }
    },
    onSuccess: () => {
      catalogService.clearCache();
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-card-requests"] });
      void queryClient.invalidateQueries({ queryKey: ["pending-card-requests-count"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      pushToast(
        language === "de" ? "Karte bestätigt & zum Spiel hinzugefügt!" : "Card accepted and added to the game!",
        "success",
      );
      closeReview();
    },
  });

  const updateAcceptedMutation = useMutation({
    mutationFn: async () => {
      if (!activeRequest) return;
      if (!editName.trim()) throw new Error("Card name required");

      const customStyle: Record<string, string> = {};
      if (selectedRarity?.allow_per_card_border_color) {
        if (editEffectType !== "default") customStyle.effectType = editEffectType;
        customStyle.primaryColor = editPrimaryColor;
        customStyle.secondaryColor = editSecondaryColor;
        if (editCustomBadge) {
          customStyle.badgeBg = editBadgeBg;
          customStyle.badgeText = editBadgeText;
        }
      }

      await cardRequestService.updateAcceptedRequest({
        requestId: activeRequest.id,
        name: editName.trim(),
        rarityId: editRarityId,
        rank: editRankInput ? Number(editRankInput) : null,
        sourceLabel: editSourceLabel.trim() || null,
        sourceUserId: editSourceUserId || activeRequest.requester_id,
        description: isAdmin ? editDescription.trim() || null : editingAcceptedCard?.description ?? null,
        customBorderColor: selectedRarity?.allow_per_card_border_color ? editPrimaryColor : null,
        customStyle: selectedRarity?.allow_per_card_border_color ? customStyle : {},
      });
    },
    onSuccess: () => {
      catalogService.clearCache();
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-card-requests"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      pushToast(
        language === "de" ? "Akzeptierte Karte aktualisiert!" : "Accepted card updated!",
        "success",
      );
      closeReview();
    },
  });

  const rejectMutation = useMutation({
    mutationFn: async (vars: { requestId: string; note: string | null }) => {
      await cardRequestService.rejectRequest(vars.requestId, vars.note);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-card-requests"] });
      void queryClient.invalidateQueries({ queryKey: ["pending-card-requests-count"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      pushToast(
        language === "de" ? "Kartenvorschlag abgelehnt." : "Card request declined.",
        "info",
      );
      closeReview();
    },
  });

  const revertMutation = useMutation({
    mutationFn: async (vars: { requestId: string; reason: string | null }) => {
      await cardRequestService.revertAcceptedRequest(vars.requestId, vars.reason);
    },
    onSuccess: () => {
      setRevertTargetId(null);
      setRevertReason("");
      catalogService.clearCache();
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-card-requests"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      void queryClient.invalidateQueries({ queryKey: ["user-cards"] });
      void queryClient.invalidateQueries({ queryKey: ["user-stats"] });
      void queryClient.invalidateQueries({ queryKey: ["rare-pulls-feed"] });
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
      pushToast(
        language === "de"
          ? "Angenommene Karte zurückgesetzt & Besitzer erstattet."
          : "Accepted card addition reverted & owners refunded.",
        "info",
      );
    },
  });

  const missingVisualCount = useMemo(
    () => catalog.cards.filter((c) => c.status === "active" && !getCardDHash(c)).length,
    [catalog.cards, visualHashesVersion],
  );

  useEffect(() => {
    setLiveRequestDHash(null);
    if (!DUPLICATE_DETECTOR_ENABLED || !activeRequest || !activeSignedUrl || reviewMode === "edit-accepted") return;
    let active = true;
    void computeDHashFromImageUrl(activeSignedUrl).then((dhash) => {
      if (active && dhash) setLiveRequestDHash(dhash);
    });
    return () => {
      active = false;
    };
  }, [activeRequest?.id, activeSignedUrl, reviewMode]);

  const handleScanVisualCatalog = useCallback(
    async (forceRescan = false) => {
      if (scanRunningRef.current) return;
      if (forceRescan) {
        clearScannedVisualHashes();
        setVisualHashesVersion((v) => v + 1);
      }

      if (activeSignedUrl && reviewMode !== "edit-accepted") {
        const freshReqHash = await computeDHashFromImageUrl(activeSignedUrl);
        if (freshReqHash) setLiveRequestDHash(freshReqHash);
      }

      const targets = catalog.cards.filter(
        (c) => c.status === "active" && (forceRescan || !getCardDHash(c)),
      );
      if (targets.length === 0) {
        setVisualHashesVersion((v) => v + 1);
        return;
      }

      scanRunningRef.current = true;
      setScanProgress({ done: 0, total: targets.length });
      let done = 0;
      let cursor = 0;
      const concurrency = 2;
      const newlyComputed: Record<string, string> = {};

      const worker = async () => {
        while (cursor < targets.length) {
          const idx = cursor;
          cursor += 1;
          const card = targets[idx];
          try {
            let url = await storageService.getCardImageUrl(card, "thumb");
            let dhash = await computeDHashFromImageUrl(url);
            if (!dhash) {
              url = await storageService.createSignedCardUrl(card.image_path, 900);
              dhash = await computeDHashFromImageUrl(url);
            }
            if (dhash) {
              setScannedVisualHash(card.id, dhash);
              newlyComputed[card.id] = dhash;
            }
          } catch {
          }
          done += 1;
          if (done % 8 === 0 || done === targets.length) {
            setScanProgress({ done, total: targets.length });
            setVisualHashesVersion((v) => v + 1);
          }
        }
      };

      try {
        await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, () => worker()));
        if (Object.keys(newlyComputed).length > 0) {
          void cardRequestService.saveScannedCardDHashes(newlyComputed);
        }
      } finally {
        scanRunningRef.current = false;
        setScanProgress(null);
        setVisualHashesVersion((v) => v + 1);
      }
    },
    [catalog.cards, activeSignedUrl, reviewMode],
  );

  useEffect(() => {
    if (!DUPLICATE_DETECTOR_ENABLED || !activeRequest || reviewMode === "edit-accepted") return;
    if (missingVisualCount > 0 && !scanRunningRef.current) {
      void handleScanVisualCatalog(false);
    }
  }, [activeRequest?.id, reviewMode, missingVisualCount, handleScanVisualCatalog]);

  const allRequests = requestsQuery.data ?? [];
  const pendingList = useMemo(() => allRequests.filter((r) => r.status === "pending"), [allRequests]);
  const approvedList = useMemo(
    () =>
      allRequests
        .filter((r) => r.status === "approved")
        .sort((a, b) => new Date(b.reviewed_at ?? b.updated_at).getTime() - new Date(a.reviewed_at ?? a.updated_at).getTime()),
    [allRequests],
  );
  const rejectedList = useMemo(
    () =>
      allRequests
        .filter((r) => r.status === "rejected")
        .sort((a, b) => new Date(b.reviewed_at ?? b.updated_at).getTime() - new Date(a.reviewed_at ?? a.updated_at).getTime()),
    [allRequests],
  );

  const visibleList = useMemo(() => {
    const base = view === "pending" ? pendingList : view === "approved" ? approvedList : rejectedList;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        (r.accepted_card_name ?? "").toLowerCase().includes(q) ||
        r.requester_username.toLowerCase().includes(q) ||
        (r.reviewed_by_username ?? "").toLowerCase().includes(q) ||
        String(r.accepted_card_rank ?? "").includes(q),
    );
  }, [view, pendingList, approvedList, rejectedList, search]);

  const effectiveRequestDHash = normalized?.dhash ?? liveRequestDHash ?? activeRequest?.image_dhash ?? null;

  const activeDupes = useMemo(() => {
    if (!activeRequest) return [];
    const primary = findUploadDuplicates(
      {
        imageHash: normalized?.hash ?? activeRequest.image_hash,
        imageDHash: effectiveRequestDHash,
        name: editName.trim() || activeRequest.name,
      },
      catalog.cards,
    );
    if (
      activeRequest.image_dhash &&
      effectiveRequestDHash &&
      activeRequest.image_dhash !== effectiveRequestDHash
    ) {
      const secondary = findUploadDuplicates(
        {
          imageHash: null,
          imageDHash: activeRequest.image_dhash,
          name: null,
        },
        catalog.cards,
      );
      const seen = new Set(primary.map((m) => m.card.id));
      for (const m of secondary) {
        if (!seen.has(m.card.id)) {
          seen.add(m.card.id);
          primary.push(m);
        }
      }
    }
    return primary;
  }, [activeRequest, normalized, effectiveRequestDHash, editName, catalog.cards, visualHashesVersion]);

  const activePendingDupes = useMemo(() => {
    if (!DUPLICATE_DETECTOR_ENABLED || !activeRequest) return [];
    const curHash = normalized?.hash ?? activeRequest.image_hash;
    const curDHash = effectiveRequestDHash;
    const curName = (editName.trim() || activeRequest.name).toLowerCase();
    return pendingList.filter((other) => {
      if (other.id === activeRequest.id) return false;
      if (curHash && other.image_hash && curHash === other.image_hash) return true;
      if (
        curDHash &&
        other.image_dhash &&
        hammingDistanceHex64(curDHash, other.image_dhash) <= VISUAL_DUPLICATE_MAX_DISTANCE
      ) {
        return true;
      }
      return Boolean(curName && other.name.trim().toLowerCase() === curName);
    });
  }, [activeRequest, normalized, effectiveRequestDHash, editName, pendingList]);

  const pendingDupesById = useMemo(() => {
    const map = new Map<string, number>();
    if (!DUPLICATE_DETECTOR_ENABLED) return map;
    for (const req of pendingList) {
      const matches = findUploadDuplicates(
        {
          imageHash: req.image_hash,
          imageDHash: req.image_dhash,
          name: req.name,
        },
        catalog.cards,
      );
      let count = matches.length;
      for (const other of pendingList) {
        if (other.id === req.id) continue;
        const sameHash = Boolean(req.image_hash && other.image_hash && req.image_hash === other.image_hash);
        const similarVisual = Boolean(
          req.image_dhash &&
            other.image_dhash &&
            hammingDistanceHex64(req.image_dhash, other.image_dhash) <= VISUAL_DUPLICATE_MAX_DISTANCE,
        );
        if (sameHash || similarVisual) {
          count += 1;
          break;
        }
      }
      if (count > 0) map.set(req.id, count);
    }
    return map;
  }, [pendingList, catalog.cards, visualHashesVersion]);

  const handleFilePick = (file: File | undefined) => {
    if (!file) return;
    setBaseFile(file);
    setRawFile(file);
    setIsCropped(false);
  };

  const handleRevertImage = () => {
    if (baseFile) {
      setRawFile(baseFile);
      setIsCropped(false);
      return;
    }
    setRawFile(null);
    setNormalized(null);
    setIsCropped(false);
  };

  const previewCustomStyle: Record<string, string> = selectedRarity?.allow_per_card_border_color
    ? {
        ...(editEffectType !== "default" ? { effectType: editEffectType } : {}),
        primaryColor: editPrimaryColor,
        secondaryColor: editSecondaryColor,
        ...(editCustomBadge ? { badgeBg: editBadgeBg, badgeText: editBadgeText } : {}),
      }
    : {};

  const estimatedAutoRank = useMemo(() => {
    if (!selectedRarity) return catalog.cards.length + 1;
    let countHigherOrEqual = 0;
    for (const c of catalog.cards) {
      if (c.status !== "active") continue;
      const r = rarityMap.get(c.rarity_id);
      if (r && r.sort_order <= selectedRarity.sort_order) {
        countHigherOrEqual += 1;
      }
    }
    return countHigherOrEqual + 1;
  }, [catalog.cards, rarityMap, selectedRarity]);

  const selectedSourceUsername =
    profileNameMap.get(editSourceUserId || activeRequest?.requester_id || "") ??
    activeRequest?.requester_username ??
    null;

  const previewCard: CardRecord | null = activeRequest
    ? {
        id: editingAcceptedCard?.id ?? "review-preview",
        rank: editRankInput ? Number(editRankInput) : estimatedAutoRank,
        name: editName.trim() || activeRequest.name,
        rarity_id: editRarityId || activeRequest.suggested_rarity_id,
        source_user_id: editSourceUserId || activeRequest.requester_id,
        source_label: editSourceLabel.trim() || selectedSourceUsername || null,
        description: editDescription.trim() || null,
        image_path: normalized?.previewUrl ?? activeSignedUrl ?? "",
        image_hash: normalized?.hash ?? editingAcceptedCard?.image_hash ?? activeRequest.image_hash,
        custom_drop_weight: editingAcceptedCard?.custom_drop_weight ?? null,
        custom_drop_rate: editingAcceptedCard?.custom_drop_rate ?? null,
        custom_dismantle_coins: editingAcceptedCard?.custom_dismantle_coins ?? null,
        custom_point_value: editingAcceptedCard?.custom_point_value ?? null,
        custom_border_color: selectedRarity?.allow_per_card_border_color ? editPrimaryColor : null,
        is_hidden: false,
        status: "active",
        batch_id: null,
        set_id: null,
        audio_path: null,
        metadata: selectedRarity?.allow_per_card_border_color ? { custom_style: previewCustomStyle } : {},
        mint_counter: editingAcceptedCard?.mint_counter ?? 0,
        created_at: "",
        updated_at: "",
      }
    : null;

  const rarityDistribution = useMemo(() => {
    const secretIds = new Set(catalog.rarities.filter((r) => Boolean(r.is_secret)).map((r) => r.id));
    const activeCards = catalog.cards.filter(
      (c) => c.status === "active" && (isAdmin || !secretIds.has(c.rarity_id)),
    );
    const countByRarity = new Map<string, number>();
    for (const c of activeCards) {
      countByRarity.set(c.rarity_id, (countByRarity.get(c.rarity_id) ?? 0) + 1);
    }
    const sortedRarities = [...catalog.rarities]
      .filter((r) => r.is_active && (isAdmin || !r.is_secret))
      .sort((a, b) => a.sort_order - b.sort_order);

    const resolveColor = (r: RarityRecord): string => {
      const cfg = r.style_config as Record<string, unknown> | null;
      if (cfg && typeof cfg.color === "string" && cfg.color.trim()) return cfg.color;
      if (r.slug === "divine") return "#34d399";
      if (r.slug === "special_edition") return "#38bdf8";
      if (r.slug === "mythical") return "#f43f5e";
      if (r.slug === "legendary") return "#f59e0b";
      if (r.slug === "thumbnails") return "#ec4899";
      if (r.slug === "epic") return "#a855f7";
      if (r.slug === "rare") return "#3b82f6";
      if (r.slug === "uncommon") return "#22c55e";
      return "#94a3b8";
    };

    const total = activeCards.length;
    return {
      total,
      rows: sortedRarities.map((r) => {
        const count = countByRarity.get(r.id) ?? 0;
        const pct = total > 0 ? (count / total) * 100 : 0;
        return {
          rarity: r,
          count,
          pct,
          color: resolveColor(r),
        };
      }),
    };
  }, [catalog.cards, catalog.rarities]);

  return (
    <div className="space-y-5 text-xs">
      <div className="space-y-2.5 rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-extrabold uppercase tracking-wider text-slate-300">
            {language === "de" ? "Aktuelle Kartenverteilung nach Seltenheit" : "Current Cards by Rarity"}
          </span>
          <span className="font-mono text-[11px] font-bold text-amber-300">
            {rarityDistribution.total.toLocaleString()}{" "}
            {language === "de" ? "aktive Karten" : "active cards"}
          </span>
        </div>

        <div className="flex h-3 w-full overflow-hidden rounded-full bg-surface-950 ring-1 ring-white/10">
          {rarityDistribution.rows
            .filter((row) => row.count > 0)
            .map((row) => {
              const label = language === "de" ? row.rarity.name_de : row.rarity.name_en;
              return (
                <div
                  key={row.rarity.id}
                  title={`${label}: ${row.count} (${row.pct.toFixed(1)}%)`}
                  style={{
                    width: `${Math.max(row.pct, 0.8)}%`,
                    backgroundColor: row.color,
                  }}
                  className="h-full border-r border-black/35 last:border-r-0 transition-all"
                />
              );
            })}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {rarityDistribution.rows.map((row) => {
            const label = language === "de" ? row.rarity.name_de : row.rarity.name_en;
            const isSelected = Boolean(activeRequest && editRarityId === row.rarity.id);
            return (
              <div
                key={row.rarity.id}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] transition ${
                  isSelected
                    ? "border-amber-400/65 bg-amber-500/15 text-white ring-1 ring-amber-400/40"
                    : "border-white/[0.07] bg-surface-950/75 text-slate-300"
                }`}
              >
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: row.color }}
                />
                <span className="font-bold">{label}</span>
                <span className="font-mono font-black text-white">{row.count}</span>
                <span className="font-mono text-[10px] text-slate-500">({row.pct.toFixed(1)}%)</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setView("pending")}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 font-bold transition ${
              view === "pending"
                ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                : "border-white/10 bg-surface-950 text-slate-400 hover:text-white"
            }`}
          >
            <Clock className="h-3.5 w-3.5" />
            {language === "de" ? "Ausstehend" : "Pending"}
            <span className="rounded-full bg-amber-500/25 px-2 py-0.5 font-mono text-[10px] text-amber-200">
              {pendingList.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setView("approved")}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 font-bold transition ${
              view === "approved"
                ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-200"
                : "border-white/10 bg-surface-950 text-slate-400 hover:text-white"
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {language === "de" ? "Angenommene Karten (Log)" : "Accepted Cards Log"}
            <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 font-mono text-[10px] text-emerald-200">
              {approvedList.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setView("rejected")}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 font-bold transition ${
              view === "rejected"
                ? "border-rose-400/60 bg-rose-500/15 text-rose-200"
                : "border-white/10 bg-surface-950 text-slate-400 hover:text-white"
            }`}
          >
            <XCircle className="h-3.5 w-3.5" />
            {language === "de" ? "Abgelehnt" : "Declined"}
            <span className="rounded-full bg-rose-500/20 px-2 py-0.5 font-mono text-[10px] text-rose-200">
              {rejectedList.length}
            </span>
          </button>
        </div>

        <div className="relative min-w-[240px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              language === "de"
                ? "Nach Karte, Spieler oder Prüfer suchen..."
                : "Search card, requester, or reviewer..."
            }
            className="w-full rounded-lg border border-white/10 bg-surface-950 py-2 pl-8 pr-3 text-white"
          />
        </div>
      </div>

      {activeRequest && previewCard && (
        <div className="grid grid-cols-1 gap-6 rounded-2xl border border-amber-500/35 bg-surface-900 p-5 lg:grid-cols-[1fr_360px]">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
              <div>
                <h3 className="text-sm font-black text-white">
                  {reviewMode === "edit-accepted"
                    ? language === "de"
                      ? "Akzeptierte Karte bearbeiten"
                      : "Edit Accepted Card"
                    : reviewMode === "republish-declined"
                      ? language === "de"
                        ? "Abgelehnte Karte bearbeiten & veröffentlichen"
                        : "Edit & Publish Declined Card"
                      : language === "de"
                        ? "Vorschlag prüfen & anpassen"
                        : "Review & Edit Card Request"}
                </h3>
                <p className="text-[11px] text-slate-400">
                  {language === "de" ? "Eingereicht von" : "Requested by"}{" "}
                  <span className="font-bold text-amber-300">{activeRequest.requester_username}</span> ·{" "}
                  {new Date(activeRequest.created_at).toLocaleString()}
                </p>
              </div>
              <button
                type="button"
                onClick={closeReview}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-950 px-2.5 py-1.5 font-semibold text-slate-300 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
                {language === "de" ? "Schließen" : "Close"}
              </button>
            </div>

            {DUPLICATE_DETECTOR_ENABLED && reviewMode !== "edit-accepted" && (
              <div
                className={`space-y-2.5 rounded-xl border p-3 ${
                  activeDupes.length > 0 || activePendingDupes.length > 0
                    ? "border-rose-500/45 bg-rose-950/35 text-rose-100"
                    : "border-emerald-500/30 bg-emerald-950/20 text-emerald-100"
                }`}
              >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-extrabold">
                  {activeDupes.length > 0 || activePendingDupes.length > 0 ? (
                    <>
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                      <span className="text-rose-200">{t("admin.uploadDupeWarningTitle")}</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      <span className="text-emerald-200">
                        {language === "de"
                          ? "Kein Duplikat für diese Karte gefunden"
                          : "No duplicates found for this submitted card"}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {scanProgress ? (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-surface-900 px-2.5 py-1 font-mono text-[10px] font-bold text-amber-300">
                      <ScanSearch className="h-3.5 w-3.5 animate-pulse" />
                      {language === "de" ? "Scanne" : "Scanning"} {scanProgress.done} / {scanProgress.total}
                    </span>
                  ) : (
                    <>
                      {missingVisualCount > 0 && (
                        <button
                          type="button"
                          onClick={() => void handleScanVisualCatalog(false)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/35 bg-surface-900 px-2.5 py-1 text-[10px] font-bold text-amber-200 hover:bg-surface-800"
                        >
                          <ScanSearch className="h-3.5 w-3.5 text-amber-300" />
                          {language === "de"
                            ? `Fehlende scannen (${missingVisualCount})`
                            : `Scan remaining (${missingVisualCount})`}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleScanVisualCatalog(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-surface-900 px-2.5 py-1 text-[10px] font-bold text-slate-200 hover:bg-surface-800"
                      >
                        <RefreshCw className="h-3 w-3 text-sky-300" />
                        {language === "de" ? "Suche wiederholen" : "Retry Search"}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {(activeDupes.length > 0 || activePendingDupes.length > 0) && (
                <div className="space-y-2.5">
                  {activeDupes.slice(0, 4).map((m) => {
                    const r = rarityMap.get(m.card.rarity_id);
                    const reqPreviewSrc = normalized?.previewUrl ?? activeSignedUrl;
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
                          <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-extrabold text-amber-200">
                            {m.reason === "exact_image"
                              ? t("admin.dupeReasonExactImage")
                              : m.reason === "visual_image"
                                ? t("admin.dupeReasonVisualMatch", { pct: m.similarityPct ?? 95 })
                                : t("admin.dupeReasonSameName")}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="space-y-1">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              {language === "de" ? "Eingereichte Karte" : "Submitted Card"}
                            </p>
                            {reqPreviewSrc ? (
                              <img
                                src={reqPreviewSrc}
                                alt={editName}
                                className="aspect-video w-full rounded-lg object-cover ring-1 ring-white/10"
                              />
                            ) : (
                              <div className="aspect-video w-full animate-pulse rounded-lg bg-surface-800" />
                            )}
                          </div>
                          <div className="space-y-1">
                            <p className="truncate text-[10px] font-bold uppercase tracking-wider text-amber-300">
                              #{m.card.rank} {m.card.name}
                            </p>
                            <ExistingCatalogThumb card={m.card} />
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {activePendingDupes.slice(0, 3).map((other) => {
                    const reqPreviewSrc = normalized?.previewUrl ?? activeSignedUrl;
                    return (
                      <div
                        key={other.id}
                        className="space-y-2 rounded-xl border border-amber-400/30 bg-surface-950/85 p-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-amber-200">
                            {language === "de"
                              ? `Anderer offener Vorschlag: „${other.name}“`
                              : `Other pending request: "${other.name}"`}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {language === "de" ? "von" : "by"} {other.requester_username}
                          </span>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="space-y-1">
                            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              {language === "de" ? "Diese Einreichung" : "This Submission"}
                            </p>
                            {reqPreviewSrc ? (
                              <img
                                src={reqPreviewSrc}
                                alt={editName}
                                className="aspect-video w-full rounded-lg object-cover ring-1 ring-white/10"
                              />
                            ) : (
                              <div className="aspect-video w-full animate-pulse rounded-lg bg-surface-800" />
                            )}
                          </div>
                          <div className="space-y-1">
                            <p className="truncate text-[10px] font-bold uppercase tracking-wider text-amber-300">
                              {other.name}
                            </p>
                            <RequestThumb path={other.image_path} alt={other.name} />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="text-slate-400">{language === "de" ? "Kartenname" : "Card Name"}</span>
                <input
                  value={editName}
                  maxLength={80}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
                />
              </label>

              <label className="space-y-1">
                <span className="text-slate-400">{language === "de" ? "Seltenheit" : "Rarity"}</span>
                <select
                  value={editRarityId}
                  onChange={(e) => setEditRarityId(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
                >
                  {catalog.rarities
                    .filter((r) => isAdmin || !r.is_secret)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.sort_order}. {language === "de" ? r.name_de : r.name_en}
                        {r.is_secret ? " (Secret)" : ""}
                      </option>
                    ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-slate-400">
                  {language === "de" ? "Manueller Rang (optional)" : "Manual Rank Override (optional)"}
                </span>
                <input
                  type="number"
                  min={1}
                  value={editRankInput}
                  onChange={(e) => setEditRankInput(e.target.value)}
                  placeholder={`Auto (#${estimatedAutoRank})`}
                  className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 font-mono text-white"
                />
              </label>

              <label className="space-y-1">
                <span className="text-slate-400">
                  {language === "de" ? "Veröffentlicht von (Account)" : "Published by (Account)"}
                </span>
                <select
                  value={editSourceUserId}
                  onChange={(e) => setEditSourceUserId(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
                >
                  {(profilesQuery.data ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.username}
                    </option>
                  ))}
                  {editSourceUserId && !(profilesQuery.data ?? []).some((p) => p.id === editSourceUserId) && (
                    <option value={editSourceUserId}>
                      {selectedSourceUsername ?? activeRequest.requester_username}
                    </option>
                  )}
                </select>
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="text-slate-400">
                  {language === "de"
                    ? "Quelle (optional — Standard: Accountname)"
                    : "Source Name (optional — defaults to account)"}
                </span>
                <input
                  value={editSourceLabel}
                  onChange={(e) => setEditSourceLabel(e.target.value)}
                  placeholder={selectedSourceUsername ?? activeRequest.requester_username}
                  className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
                />
              </label>
            </div>

            {selectedRarity?.allow_per_card_border_color && (
              <div className="space-y-3 rounded-xl border border-cyan-500/25 bg-surface-950 p-3.5">
                <span className="font-bold text-white">
                  {language === "de" ? "Individuelle Farben & Effekte" : "Per-Card Colors & Effects"}
                </span>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="space-y-1">
                    <span className="text-slate-400">{language === "de" ? "Effekt" : "Effect"}</span>
                    <select
                      value={editEffectType}
                      onChange={(e) => setEditEffectType(e.target.value as CardBorderEffectOption)}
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
                      <span className="text-slate-400">{language === "de" ? "Primärfarbe" : "Primary"}</span>
                      <input
                        type="color"
                        value={editPrimaryColor}
                        onChange={(e) => setEditPrimaryColor(e.target.value)}
                        className="h-9 w-14 cursor-pointer rounded border border-white/10 bg-surface-900"
                      />
                    </label>
                  )}
                  {selectedEffectMeta.usesSecondary && (
                    <label className="space-y-1">
                      <span className="text-slate-400">{language === "de" ? "Sekundärfarbe" : "Secondary"}</span>
                      <input
                        type="color"
                        value={editSecondaryColor}
                        onChange={(e) => setEditSecondaryColor(e.target.value)}
                        className="h-9 w-14 cursor-pointer rounded border border-white/10 bg-surface-900"
                      />
                    </label>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-slate-300">
                    <input
                      type="checkbox"
                      checked={editCustomBadge}
                      onChange={(e) => setEditCustomBadge(e.target.checked)}
                      className="accent-amber-500"
                    />
                    <span>
                      {language === "de"
                        ? "Sonderausgabe-Tag-Farbe anpassen (oben rechts)"
                        : "Custom Special Edition Tag Color (Top Right)"}
                    </span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setEditCustomBadge(true);
                      setEditBadgeBg("#11131a");
                      setEditBadgeText(editPrimaryColor);
                    }}
                    className="rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/20"
                  >
                    {language === "de" ? "An Primärfarbe anpassen" : "Match Primary Color"}
                  </button>
                  {editCustomBadge && (
                    <>
                      <label className="flex items-center gap-1.5 text-slate-400">
                        <span>{language === "de" ? "Bg" : "Bg"}</span>
                        <input
                          type="color"
                          value={editBadgeBg}
                          onChange={(e) => setEditBadgeBg(e.target.value)}
                          className="h-7 w-10 cursor-pointer rounded border border-white/10 bg-surface-900"
                        />
                        <span className="font-mono text-[10px] uppercase text-slate-300">{editBadgeBg}</span>
                      </label>
                      <label className="flex items-center gap-1.5 text-slate-400">
                        <span>{language === "de" ? "Text" : "Text"}</span>
                        <input
                          type="color"
                          value={editBadgeText}
                          onChange={(e) => setEditBadgeText(e.target.value)}
                          className="h-7 w-10 cursor-pointer rounded border border-white/10 bg-surface-900"
                        />
                        <span className="font-mono text-[10px] uppercase text-slate-300">{editBadgeText}</span>
                      </label>
                    </>
                  )}
                </div>
              </div>
            )}

            {isAdmin && (
              <label className="block space-y-1">
                <span className="text-slate-400">{language === "de" ? "Beschreibung (optional)" : "Description (optional)"}</span>
                <textarea
                  rows={2}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
                />
              </label>
            )}

            {DUPLICATE_DETECTOR_ENABLED && reviewMode !== "edit-accepted" && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-surface-950 p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  {isAdmin && (
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-surface-800 px-3 py-1.5 font-semibold text-white hover:bg-surface-700">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{language === "de" ? "Bild ersetzen (optional)" : "Replace Image (optional)"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleFilePick(e.target.files?.[0])}
                      />
                    </label>
                  )}

                  {(baseFileUrl || activeSignedUrl) && (
                    <button
                      type="button"
                      onClick={() => setCropOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-1.5 font-bold text-amber-200 hover:bg-amber-500/25"
                    >
                      <Crop className="h-3.5 w-3.5" />
                      {language === "de" ? "Bild zuschneiden" : "Crop / Snippet"}
                    </button>
                  )}

                  {(isCropped || normalized) && (
                    <button
                      type="button"
                      onClick={handleRevertImage}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-surface-900 px-3 py-1.5 font-semibold text-slate-200 hover:bg-surface-800"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {language === "de" ? "Auf Original zurücksetzen" : "Revert to Base Image"}
                    </button>
                  )}
                </div>
                <span className="rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1 text-[10px] font-semibold text-slate-400">
                  640×360 · blur-contain
                </span>
              </div>
            )}

            {DUPLICATE_DETECTOR_ENABLED && reviewMode !== "edit-accepted" && (
              <label className="block space-y-1">
                <span className="text-slate-400">
                  {language === "de" ? "Notiz für Spieler / Log (optional)" : "Review Note / Reason (optional)"}
                </span>
                <input
                  value={editReviewNote}
                  onChange={(e) => setEditReviewNote(e.target.value)}
                  placeholder={
                    language === "de"
                      ? "z. B. Seltenheit auf Episch angepasst / Grund bei Ablehnung..."
                      : "e.g. Adjusted rarity to Epic / reason if declining..."
                  }
                  className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
                />
              </label>
            )}

            {(acceptMutation.error || rejectMutation.error || updateAcceptedMutation.error) && (
              <p className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-rose-200">
                {(acceptMutation.error ?? rejectMutation.error ?? updateAcceptedMutation.error)?.message}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {reviewMode === "edit-accepted" ? (
                <button
                  type="button"
                  disabled={updateAcceptedMutation.isPending || !editName.trim()}
                  onClick={() => updateAcceptedMutation.mutate()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-5 py-2.5 font-extrabold text-surface-950 hover:bg-amber-400 disabled:opacity-45"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {updateAcceptedMutation.isPending
                    ? language === "de"
                      ? "Wird gespeichert..."
                      : "Saving..."
                    : language === "de"
                      ? "Änderungen speichern"
                      : "Save Card Changes"}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={acceptMutation.isPending || rejectMutation.isPending || !editName.trim()}
                    onClick={() => acceptMutation.mutate()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2.5 font-extrabold text-surface-950 hover:bg-emerald-400 disabled:opacity-45"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {acceptMutation.isPending
                      ? language === "de"
                        ? "Wird hinzugefügt..."
                        : "Publishing..."
                      : reviewMode === "republish-declined"
                        ? language === "de"
                          ? "Abgelehnte Karte veröffentlichen"
                          : "Publish Declined Card"
                        : language === "de"
                          ? "Bestätigen & Karte hinzufügen"
                          : "Confirm & Add Card"}
                  </button>

                  {reviewMode === "pending" && (
                    <button
                      type="button"
                      disabled={acceptMutation.isPending || rejectMutation.isPending}
                      onClick={() =>
                        rejectMutation.mutate({
                          requestId: activeRequest.id,
                          note: editReviewNote.trim() || null,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-950/40 px-4 py-2.5 font-bold text-rose-200 hover:bg-rose-900/50 disabled:opacity-45"
                    >
                      <XCircle className="h-4 w-4" />
                      {language === "de" ? "Ablehnen" : "Decline Request"}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-950 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                {language === "de" ? "Live-Vorschau" : "Live Preview"}
              </span>
              <div className="flex flex-wrap gap-1">
                {catalog.finishes.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setPreviewFinishId(f.id)}
                    className={`rounded px-2 py-0.5 text-[10px] font-semibold ${
                      selectedFinish?.id === f.id ? "bg-amber-500 text-surface-950" : "bg-surface-800 text-slate-300"
                    }`}
                  >
                    {language === "de" ? f.name_de : f.name_en}
                  </button>
                ))}
              </div>
            </div>
            {selectedRarity && selectedFinish && (
              <div className="space-y-4">
                <Card3DViewer card={previewCard} rarity={selectedRarity} finish={selectedFinish} />
                <CardStatsPreview
                  card={previewCard}
                  rarity={selectedRarity}
                  catalog={catalog}
                  language={language}
                  publishedByUsername={selectedSourceUsername}
                />
              </div>
            )}
          </div>

          <div className="space-y-3 border-t border-white/[0.08] pt-4 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Search className="h-4 w-4 text-cyan-400" />
                <span className="text-xs font-extrabold uppercase tracking-wider text-cyan-200">
                  {language === "de" ? "Karten-Suche zum Vergleichen" : "Compare Against Existing Cards"}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowCatalogLookup((v) => !v)}
                className="rounded-lg border border-white/10 bg-surface-950 px-3 py-1.5 text-[11px] font-bold text-slate-300 hover:text-white"
              >
                {showCatalogLookup
                  ? language === "de"
                    ? "Ausblenden"
                    : "Hide Lookup"
                  : language === "de"
                    ? "Karten-Suche öffnen"
                    : "Show Lookup"}
              </button>
            </div>
            {showCatalogLookup && <HelperCatalogBrowser catalog={catalog} compact />}
          </div>
        </div>
      )}

      <section className="space-y-2.5 rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
        {requestsQuery.isLoading ? (
          <p className="py-8 text-center text-slate-400">Loading requests...</p>
        ) : visibleList.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 bg-surface-950/40 p-10 text-center text-slate-400">
            {view === "pending"
              ? language === "de"
                ? "Keine offenen Kartenvorschläge."
                : "No pending card requests."
              : view === "approved"
                ? language === "de"
                  ? "Noch keine angenommenen Kartenvorschläge."
                  : "No accepted card requests logged yet."
                : language === "de"
                  ? "Keine abgelehnten Kartenvorschläge."
                  : "No declined card requests."}
          </div>
        ) : (
          visibleList.map((req) => {
            const suggestedRarity = rarityMap.get(req.suggested_rarity_id);
            const acceptedRarity = req.accepted_rarity_id ? rarityMap.get(req.accepted_rarity_id) : undefined;
            const displayRarity = acceptedRarity ?? suggestedRarity;
            const existingAcceptedCard =
              req.status === "approved" && req.accepted_card_id ? cardByIdMap.get(req.accepted_card_id) : undefined;
            const editAcceptedDaysLeft = getRemainingPreviewDays(req.reviewed_at);
            const canEditAccepted =
              Boolean(existingAcceptedCard) && (isAdmin || editAcceptedDaysLeft > 0);
            const isRevertedReq = Boolean(
              req.was_reverted || (req.review_note && req.review_note.startsWith("Reverted:")),
            );
            const republishHoursLeft = getRemainingHours(req.reviewed_at, 24);
            const canRepublishDeclined =
              req.status === "rejected" &&
              Boolean(req.image_path) &&
              (isAdmin || (!isRevertedReq && req.reviewed_by === currentUserId && republishHoursLeft > 0));

            return (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-surface-950/75 p-3.5"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <RequestThumb path={req.image_path} alt={req.name} language={language} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {req.accepted_card_rank && (
                        <span className="font-mono font-black text-amber-300">#{req.accepted_card_rank}</span>
                      )}
                      <span className="truncate text-sm font-extrabold text-white">
                        {req.accepted_card_name ?? req.name}
                      </span>
                      {req.accepted_card_name && req.accepted_card_name !== req.name && (
                        <span className="text-[11px] text-slate-500 line-through">{req.name}</span>
                      )}
                      {displayRarity && (
                        <span className="rounded bg-surface-800 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-200">
                          {language === "de" ? displayRarity.name_de : displayRarity.name_en}
                        </span>
                      )}
                      {req.status === "pending" && (pendingDupesById.get(req.id) ?? 0) > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/45 bg-rose-500/15 px-2 py-0.5 text-[10px] font-extrabold text-rose-200">
                          <AlertTriangle className="h-3 w-3 text-amber-400" />
                          {language === "de" ? "Mögliches Duplikat" : "Possible Duplicate"}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-400">
                      <span>
                        {language === "de" ? "Vorgeschlagen von" : "Requested by"}{" "}
                        <strong className="text-slate-200">{req.requester_username}</strong> ·{" "}
                        {new Date(req.created_at).toLocaleString()}
                      </span>
                      {req.source_label && (
                        <span>
                          {language === "de" ? "Quelle" : "Source"}: <strong className="text-slate-300">{req.source_label}</strong>
                        </span>
                      )}
                    </div>

                    {req.description && (
                      <p className="line-clamp-1 text-[11px] text-slate-400">{req.description}</p>
                    )}

                    {req.status !== "pending" && req.reviewed_by_username && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-bold ${
                            req.status === "approved"
                              ? "bg-emerald-500/15 text-emerald-300"
                              : "bg-rose-500/15 text-rose-300"
                          }`}
                        >
                          {req.status === "approved"
                            ? language === "de"
                              ? "Angenommen von"
                              : "Accepted by"
                            : language === "de"
                              ? "Abgelehnt von"
                              : "Declined by"}{" "}
                          {req.reviewed_by_username}
                        </span>
                        {req.reviewed_by_role && (
                          <span
                            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-extrabold uppercase ${
                              req.reviewed_by_role === "admin"
                                ? "bg-amber-500/20 text-amber-300"
                                : "bg-cyan-500/20 text-cyan-300"
                            }`}
                          >
                            {req.reviewed_by_role === "admin" ? (
                              <Shield className="h-2.5 w-2.5" />
                            ) : (
                              <Sparkles className="h-2.5 w-2.5" />
                            )}
                            {req.reviewed_by_role}
                          </span>
                        )}
                        {req.reviewed_at && (
                          <span className="font-mono text-slate-400">
                            {new Date(req.reviewed_at).toLocaleString()}
                          </span>
                        )}
                        {req.review_note && (
                          <span className="text-slate-300">· “{req.review_note}”</span>
                        )}
                        {req.status === "rejected" && req.image_path && (
                          <span className="rounded bg-surface-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
                            {language === "de"
                              ? `Vorschau: noch ${getRemainingPreviewDays(req.reviewed_at)}T`
                              : `Preview: ${getRemainingPreviewDays(req.reviewed_at)}d left`}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {req.status === "rejected" && req.image_path && (
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setDeclinedPreview(req)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-surface-900 px-3 py-1.5 font-bold text-slate-200 hover:bg-surface-800 hover:text-white"
                    >
                      <Eye className="h-3.5 w-3.5 text-rose-300" />
                      {language === "de" ? "Vorschau" : "Preview"}
                    </button>
                    {canRepublishDeclined && (
                      <button
                        type="button"
                        onClick={() => openReview(req, "republish-declined")}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/45 bg-emerald-500/15 px-3 py-1.5 font-bold text-emerald-200 hover:bg-emerald-500/25"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>
                          {language === "de" ? "Bearbeiten & Veröffentlichen" : "Edit & Publish"}
                          {!isAdmin && ` (${republishHoursLeft}h)`}
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {req.status === "pending" && (
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openReview(req, "pending")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 font-extrabold text-surface-950 hover:bg-amber-400"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      {language === "de" ? "Prüfen & Bearbeiten" : "Review & Edit"}
                    </button>
                  </div>
                )}

                {req.status === "approved" && (canEditAccepted || isAdmin) && (
                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                    {canEditAccepted && existingAcceptedCard && (
                      <button
                        type="button"
                        onClick={() => openEditAccepted(req, existingAcceptedCard)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/45 bg-amber-500/15 px-3 py-1.5 font-bold text-amber-200 hover:bg-amber-500/25"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>
                          {language === "de" ? "Bearbeiten" : "Edit"}
                          {!isAdmin && ` (${editAcceptedDaysLeft}${language === "de" ? "T" : "d"})`}
                        </span>
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        disabled={revertMutation.isPending}
                        onClick={() => {
                          setRevertTargetId(revertTargetId === req.id ? null : req.id);
                          setRevertReason("");
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-950/35 px-3 py-1.5 font-bold text-rose-200 hover:bg-rose-900/50 disabled:opacity-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        {language === "de" ? "Hinzufügen rückgängig" : "Revert Addition"}
                      </button>
                    )}
                  </div>
                )}

                {isAdmin && revertTargetId === req.id && (
                  <div className="mt-1 flex w-full flex-wrap items-center gap-2 border-t border-white/[0.06] pt-2.5">
                    <input
                      value={revertReason}
                      onChange={(e) => setRevertReason(e.target.value)}
                      placeholder={
                        language === "de"
                          ? "Grund für Rückgängigmachung (Besitzer erhalten Coin-Erstattung)..."
                          : "Reason for reverting (owners will be refunded coins)..."
                      }
                      className="min-w-[220px] flex-1 rounded-lg border border-white/10 bg-surface-900 px-3 py-1.5 text-white"
                    />
                    <button
                      type="button"
                      disabled={revertMutation.isPending}
                      onClick={() =>
                        revertMutation.mutate({
                          requestId: req.id,
                          reason: revertReason.trim() || null,
                        })
                      }
                      className="rounded-lg bg-rose-600 px-3.5 py-1.5 font-bold text-white hover:bg-rose-500 disabled:opacity-50"
                    >
                      {revertMutation.isPending
                        ? language === "de"
                          ? "Wird zurückgesetzt..."
                          : "Reverting..."
                        : language === "de"
                          ? "Rückgängig bestätigen"
                          : "Confirm Revert"}
                    </button>
                    {revertMutation.error && (
                      <p className="w-full text-rose-300">{revertMutation.error.message}</p>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </section>

      {declinedPreview && (
        <DeclinedCardPreviewModal
          request={declinedPreview}
          catalog={catalog}
          language={language}
          onClose={() => setDeclinedPreview(null)}
        />
      )}

      {cropOpen && (baseFileUrl || activeSignedUrl) && (
        <ImageCropModal
          imageUrl={baseFileUrl ?? activeSignedUrl ?? ""}
          language={language}
          onCancel={() => setCropOpen(false)}
          onApply={(croppedFile) => {
            setCropOpen(false);
            setRawFile(croppedFile);
            setIsCropped(true);
          }}
        />
      )}
    </div>
  );
}
