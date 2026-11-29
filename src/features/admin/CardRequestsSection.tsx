import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Edit3,
  Search,
  Shield,
  Sparkles,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { Card3DViewer } from "@/components/card/Card3DViewer";
import {
  CARD_BORDER_EFFECT_OPTIONS,
  type CardBorderEffectOption,
} from "@/config/effectRegistries";
import { cardRequestService } from "@/services/cardRequestService";
import { catalogService } from "@/services/catalogService";
import { storageService } from "@/services/storageService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { CardRecord, CardRequestWithRequester, CatalogSnapshot } from "@/types/domain";
import { findUploadDuplicates } from "./duplicateCheckUtils";
import { normalizeCardImage } from "./imagePipeline";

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

function RequestThumb({ path, alt }: { path: string; alt: string }) {
  const url = useSignedImage(path);
  return (
    <div className="aspect-video w-32 shrink-0 overflow-hidden rounded-lg bg-surface-900 ring-1 ring-white/10">
      {url ? (
        <img src={url} alt={alt} className="h-full w-full object-cover" />
      ) : (
        <div className="h-full w-full animate-pulse bg-surface-800" />
      )}
    </div>
  );
}

export function CardRequestsSection({ catalog, isAdmin }: { catalog: CatalogSnapshot; isAdmin: boolean }) {
  const language = useUiStore((s) => s.language);
  const pushToast = useToastStore((s) => s.push);
  const queryClient = useQueryClient();

  const [view, setView] = useState<"pending" | "approved" | "rejected">("pending");
  const [search, setSearch] = useState("");
  const [activeRequest, setActiveRequest] = useState<CardRequestWithRequester | null>(null);

  const [editName, setEditName] = useState("");
  const [editRarityId, setEditRarityId] = useState("");
  const [editRankInput, setEditRankInput] = useState("");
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

  const [rawFile, setRawFile] = useState<File | null>(null);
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

  const activeSignedUrl = useSignedImage(activeRequest?.image_path ?? null);

  const openReview = (req: CardRequestWithRequester) => {
    setActiveRequest(req);
    setEditName(req.name);
    setEditRarityId(req.suggested_rarity_id);
    setEditRankInput("");
    setEditSourceLabel(req.source_label ?? req.requester_username);
    setEditDescription(req.description ?? "");
    setEditReviewNote("");
    setEditEffectType("default");
    setEditPrimaryColor("#38bdf8");
    setEditSecondaryColor("#e0f2fe");
    setEditCustomBadge(false);
    setEditBadgeBg("#0c2538");
    setEditBadgeText("#7dd3fc");
    setRawFile(null);
    setNormalized(null);
  };

  const closeReview = () => {
    setActiveRequest(null);
    setRawFile(null);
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
      if (isAdmin && normalized) {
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
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      pushToast(
        language === "de" ? "Karte bestätigt & zum Spiel hinzugefügt!" : "Card accepted and added to the game!",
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
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      pushToast(
        language === "de" ? "Kartenvorschlag abgelehnt." : "Card request declined.",
        "info",
      );
      closeReview();
    },
  });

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

  const activeDupes = useMemo(() => {
    if (!activeRequest) return [];
    return findUploadDuplicates(
      {
        imageHash: normalized?.hash ?? activeRequest.image_hash,
        imageDHash: normalized?.dhash ?? activeRequest.image_dhash,
        name: editName.trim() || activeRequest.name,
      },
      catalog.cards,
    );
  }, [activeRequest, normalized, editName, catalog.cards]);

  const handleFilePick = (file: File | undefined) => {
    if (!file) return;
    setRawFile(file);
  };

  const previewCustomStyle: Record<string, string> = selectedRarity?.allow_per_card_border_color
    ? {
        ...(editEffectType !== "default" ? { effectType: editEffectType } : {}),
        primaryColor: editPrimaryColor,
        secondaryColor: editSecondaryColor,
        ...(editCustomBadge ? { badgeBg: editBadgeBg, badgeText: editBadgeText } : {}),
      }
    : {};

  const previewCard: CardRecord | null = activeRequest
    ? {
        id: "review-preview",
        rank: editRankInput ? Number(editRankInput) : catalog.cards.length + 1,
        name: editName.trim() || activeRequest.name,
        rarity_id: editRarityId || activeRequest.suggested_rarity_id,
        source_user_id: activeRequest.requester_id,
        source_label: editSourceLabel.trim() || activeRequest.requester_username,
        description: editDescription.trim() || null,
        image_path: normalized?.previewUrl ?? activeSignedUrl ?? "",
        image_hash: normalized?.hash ?? activeRequest.image_hash,
        custom_drop_weight: null,
        custom_drop_rate: null,
        custom_dismantle_coins: null,
        custom_point_value: null,
        custom_border_color: selectedRarity?.allow_per_card_border_color ? editPrimaryColor : null,
        is_hidden: false,
        status: "active",
        batch_id: null,
        set_id: null,
        audio_path: null,
        metadata: selectedRarity?.allow_per_card_border_color ? { custom_style: previewCustomStyle } : {},
        mint_counter: 0,
        created_at: "",
        updated_at: "",
      }
    : null;

  return (
    <div className="space-y-5 text-xs">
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
        <div className="grid grid-cols-1 gap-6 rounded-2xl border border-amber-500/35 bg-surface-900 p-5 lg:grid-cols-[1fr_320px]">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-3">
              <div>
                <h3 className="text-sm font-black text-white">
                  {language === "de" ? "Vorschlag prüfen & anpassen" : "Review & Edit Card Request"}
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

            {activeDupes.length > 0 && (
              <div className="rounded-xl border border-rose-500/45 bg-rose-950/35 p-3 text-rose-100">
                <div className="flex items-center gap-2 font-extrabold text-rose-200">
                  <AlertTriangle className="h-4 w-4 text-amber-400" />
                  <span>
                    {language === "de"
                      ? "Achtung: Mögliches Duplikat im Katalog gefunden!"
                      : "Warning: Possible duplicate found in catalog!"}
                  </span>
                </div>
                <ul className="mt-1.5 space-y-0.5 text-[11px]">
                  {activeDupes.slice(0, 4).map((m) => (
                    <li key={m.card.id}>
                      #{m.card.rank} {m.card.name} ({m.reason})
                    </li>
                  ))}
                </ul>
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
                  {catalog.rarities.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.sort_order}. {language === "de" ? r.name_de : r.name_en}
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
                  placeholder={`Auto (#${catalog.cards.length + 1})`}
                  className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 font-mono text-white"
                />
              </label>

              <label className="space-y-1">
                <span className="text-slate-400">{language === "de" ? "Quelle / Label" : "Source Label"}</span>
                <input
                  value={editSourceLabel}
                  onChange={(e) => setEditSourceLabel(e.target.value)}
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
                    <span>{language === "de" ? "Eigene Badge-Farben" : "Custom Badge Colors"}</span>
                  </label>
                  {editCustomBadge && (
                    <>
                      <input
                        type="color"
                        value={editBadgeBg}
                        onChange={(e) => setEditBadgeBg(e.target.value)}
                        className="h-7 w-10 cursor-pointer rounded border border-white/10 bg-surface-900"
                      />
                      <input
                        type="color"
                        value={editBadgeText}
                        onChange={(e) => setEditBadgeText(e.target.value)}
                        className="h-7 w-10 cursor-pointer rounded border border-white/10 bg-surface-900"
                      />
                    </>
                  )}
                </div>
              </div>
            )}

            {isAdmin && (
              <>
                <label className="block space-y-1">
                  <span className="text-slate-400">{language === "de" ? "Beschreibung (optional)" : "Description (optional)"}</span>
                  <textarea
                    rows={2}
                    value={editDescription}
                    onChange={(e) => setEditDescription(e.target.value)}
                    className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-surface-950 p-3.5">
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
                  <span className="rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1 text-[10px] font-semibold text-slate-400">
                    640×360 · blur-contain
                  </span>
                </div>
              </>
            )}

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

            {(acceptMutation.error || rejectMutation.error) && (
              <p className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-rose-200">
                {(acceptMutation.error ?? rejectMutation.error)?.message}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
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
                  : language === "de"
                    ? "Bestätigen & Karte hinzufügen"
                    : "Confirm & Add Card"}
              </button>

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
              <Card3DViewer card={previewCard} rarity={selectedRarity} finish={selectedFinish} />
            )}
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

            return (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-white/[0.07] bg-surface-950/75 p-3.5"
              >
                <div className="flex min-w-0 flex-1 items-center gap-3.5">
                  <RequestThumb path={req.image_path} alt={req.name} />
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
                      </div>
                    )}
                  </div>
                </div>

                {req.status === "pending" && (
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openReview(req)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3.5 py-2 font-extrabold text-surface-950 hover:bg-amber-400"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      {language === "de" ? "Prüfen & Bearbeiten" : "Review & Edit"}
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </section>
    </div>
  );
}
