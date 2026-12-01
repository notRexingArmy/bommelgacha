import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Ban, CheckCircle2, Clock, Crop, RotateCcw, Send, Sparkles, Trash2, Upload, X, XCircle } from "lucide-react";
import { Card3DViewer } from "@/components/card/Card3DViewer";
import { ImageCropModal } from "@/components/common/ImageCropModal";
import { findUploadDuplicates } from "@/features/admin/duplicateCheckUtils";
import {
  filenameToCardName,
  normalizeCardImage,
} from "@/features/admin/imagePipeline";
import { formatBanDuration, isCardRequestBanned } from "@/features/profile/banUtils";
import { useCatalog } from "@/hooks/useCatalog";
import { cardRequestService } from "@/services/cardRequestService";
import { storageService } from "@/services/storageService";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { CardRecord, ProfileRecord } from "@/types/domain";

function SignedRequestThumb({
  imagePath,
  alt,
  language = "en",
}: {
  imagePath: string;
  alt: string;
  language?: "en" | "de";
}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!imagePath) {
      setUrl(null);
      return;
    }
    let active = true;
    void storageService
      .createSignedCardUrl(imagePath, 600)
      .then((signed) => {
        if (active) setUrl(signed);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [imagePath]);

  return (
    <div className="aspect-video w-28 shrink-0 overflow-hidden rounded-lg bg-surface-900 ring-1 ring-white/10">
      {!imagePath ? (
        <div className="flex h-full w-full items-center justify-center bg-surface-950 px-1.5 text-center text-[10px] font-semibold text-slate-500">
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

export function CardRequestModal({ profile }: { profile: ProfileRecord }) {
  const open = useUiStore((s) => s.cardRequestModalOpen);
  const setOpen = useUiStore((s) => s.setCardRequestModalOpen);
  const language = useUiStore((s) => s.language);
  const pushToast = useToastStore((s) => s.push);
  const queryClient = useQueryClient();
  const catalogQuery = useCatalog();
  const catalog = catalogQuery.data;

  const [tab, setTab] = useState<"submit" | "mine">("submit");
  const backdropDownRef = useRef(false);
  const [name, setName] = useState("");
  const [suggestedRarityId, setSuggestedRarityId] = useState("");
  const [sourceLabel, setSourceLabel] = useState("");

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

  const activeRarities = useMemo(
    () =>
      (catalog?.rarities ?? [])
        .filter((r) => r.is_active && !r.is_secret)
        .sort((a, b) => a.sort_order - b.sort_order),
    [catalog?.rarities],
  );

  useEffect(() => {
    if (!suggestedRarityId && activeRarities.length > 0) {
      const common = activeRarities.find((r) => r.slug === "common") ?? activeRarities[activeRarities.length - 1];
      setSuggestedRarityId(common.id);
    }
  }, [activeRarities, suggestedRarityId]);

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

  const myRequestsQuery = useQuery({
    queryKey: ["my-card-requests", profile.id],
    queryFn: () => cardRequestService.listMyRequests(profile.id),
    enabled: open,
    staleTime: 1000 * 15,
  });

  const dismissMutation = useMutation({
    mutationFn: (requestId: string) => cardRequestService.dismissMyRequest(requestId),
    onMutate: async (requestId) => {
      await queryClient.cancelQueries({ queryKey: ["my-card-requests", profile.id] });
      const prev = queryClient.getQueryData<typeof myRequestsQuery.data>(["my-card-requests", profile.id]);
      queryClient.setQueryData(
        ["my-card-requests", profile.id],
        (old: typeof myRequestsQuery.data) => (old ?? []).filter((r) => r.id !== requestId),
      );
      return { prev };
    },
    onError: (_err, _id, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(["my-card-requests", profile.id], ctx.prev);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["my-card-requests", profile.id] });
    },
  });

  const dismissAllMutation = useMutation({
    mutationFn: () => cardRequestService.dismissAllMyReviewedRequests(),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ["my-card-requests", profile.id] });
      const prev = queryClient.getQueryData<typeof myRequestsQuery.data>(["my-card-requests", profile.id]);
      queryClient.setQueryData(
        ["my-card-requests", profile.id],
        (old: typeof myRequestsQuery.data) => (old ?? []).filter((r) => r.status === "pending"),
      );
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(["my-card-requests", profile.id], ctx.prev);
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ["my-card-requests", profile.id] });
    },
  });

  const submitMutation = useMutation({
    mutationFn: async () => {
      if (!name.trim()) throw new Error(language === "de" ? "Kartenname erforderlich" : "Card name is required");
      if (!suggestedRarityId) throw new Error(language === "de" ? "Seltenheit auswählen" : "Please choose a rarity");
      if (!normalized) throw new Error(language === "de" ? "Bitte ein Bild hochladen" : "Please upload an image");
      await cardRequestService.submitRequest({
        userId: profile.id,
        name: name.trim(),
        suggestedRarityId,
        sourceLabel: sourceLabel.trim() || null,
        description: null,
        blob: normalized.blob,
        imageHash: normalized.hash,
        imageDHash: normalized.dhash,
      });
    },
    onSuccess: () => {
      pushToast(
        language === "de"
          ? "Kartenvorschlag eingereicht! Ein Admin oder Helfer prüft ihn bald."
          : "Card request submitted! An admin or helper will review it soon.",
        "success",
      );
      setName("");
      setSourceLabel("");
      setBaseFile(null);
      setRawFile(null);
      setIsCropped(false);
      setNormalized(null);
      void queryClient.invalidateQueries({ queryKey: ["my-card-requests", profile.id] });
      void queryClient.invalidateQueries({ queryKey: ["admin-card-requests"] });
      void queryClient.invalidateQueries({ queryKey: ["pending-card-requests-count"] });
      setTab("mine");
    },
  });

  const duplicateMatches = useMemo(() => {
    if (!catalog || (!normalized && !name.trim())) return [];
    return findUploadDuplicates(
      {
        imageHash: normalized?.hash ?? null,
        imageDHash: normalized?.dhash ?? null,
        name: name.trim() || null,
      },
      catalog.cards,
    );
  }, [catalog, normalized, name]);

  if (!open || !catalog) return null;

  const rarityMap = new Map(catalog.rarities.map((r) => [r.id, r]));
  const selectedRarity = rarityMap.get(suggestedRarityId) ?? activeRarities[0];
  const baseFinish = [...catalog.finishes].sort((a, b) => a.tier_order - b.tier_order)[0];

  const handleFilePick = (file: File | undefined) => {
    if (!file) return;
    setBaseFile(file);
    setRawFile(file);
    setIsCropped(false);
    if (!name.trim()) setName(filenameToCardName(file.name));
  };

  const handleRevertToBase = () => {
    if (!baseFile) return;
    setRawFile(baseFile);
    setIsCropped(false);
  };

  const previewCard: CardRecord = {
    id: "request-preview",
    rank: catalog.cards.length + 1,
    name: name.trim() || (language === "de" ? "Dein Kartenname" : "Your Card Name"),
    rarity_id: selectedRarity?.id ?? "",
    source_user_id: profile.id,
    source_label: sourceLabel.trim() || profile.username,
    description: null,
    image_path: normalized?.previewUrl ?? "",
    image_hash: normalized?.hash ?? "preview",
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
    created_at: "",
    updated_at: "",
  };

  const pendingCount = (myRequestsQuery.data ?? []).filter((r) => r.status === "pending").length;
  const submissionBanned = isCardRequestBanned(profile);
  const banDurationText = submissionBanned
    ? formatBanDuration(
        profile.card_request_banned_until ?? null,
        Boolean(profile.is_card_request_permanently_banned),
      )
    : "";

  return createPortal(
    <div
      onPointerDown={(e) => {
        backdropDownRef.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (backdropDownRef.current && e.target === e.currentTarget) {
          setOpen(false);
        }
        backdropDownRef.current = false;
      }}
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#14151b] shadow-2xl"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-lg font-black text-white">
                {language === "de" ? "Karte vorschlagen" : "Request a Card"}
              </h2>
              <p className="text-[11px] text-slate-400">
                {language === "de"
                  ? "Schlage eine neue Karte vor – Admins oder Helfer können sie prüfen, anpassen und ins Spiel aufnehmen."
                  : "Suggest a new card — admins or helpers will review, adjust if needed, and add it to the game."}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-white/10 bg-surface-950 p-1 text-xs">
              <button
                type="button"
                onClick={() => setTab("submit")}
                className={`rounded-lg px-3 py-1 font-bold transition ${
                  tab === "submit" ? "bg-amber-500 text-surface-950" : "text-slate-400 hover:text-white"
                }`}
              >
                {language === "de" ? "Neu vorschlagen" : "New Request"}
              </button>
              <button
                type="button"
                onClick={() => setTab("mine")}
                className={`rounded-lg px-3 py-1 font-bold transition ${
                  tab === "mine" ? "bg-amber-500 text-surface-950" : "text-slate-400 hover:text-white"
                }`}
              >
                {language === "de" ? "Meine Vorschläge" : "My Requests"}
                {(myRequestsQuery.data?.length ?? 0) > 0 && (
                  <span className="ml-1.5 font-mono text-[10px] opacity-80">
                    ({myRequestsQuery.data?.length})
                  </span>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-surface-800 text-slate-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="bommel-scroll flex-1 overflow-y-auto p-6">
          {tab === "submit" ? (
            submissionBanned ? (
              <div className="flex flex-col items-center justify-center space-y-3 rounded-2xl border border-rose-500/35 bg-rose-950/25 p-10 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full border border-rose-500/40 bg-rose-500/15 text-rose-300">
                  <Ban className="h-6 w-6" />
                </div>
                <h3 className="text-base font-black text-rose-200">
                  {language === "de" ? "Für Kartenvorschläge gesperrt" : "Banned from Card Submissions"}
                </h3>
                <p className="max-w-md text-xs text-slate-300">
                  {language === "de"
                    ? "Dein Account ist derzeit für das Einreichen neuer Kartenvorschläge gesperrt."
                    : "Your account is currently banned from submitting new card requests."}
                </p>
                {banDurationText && (
                  <span className="rounded-full border border-rose-500/35 bg-surface-950 px-3 py-1 font-mono text-[11px] font-bold text-rose-200">
                    {banDurationText}
                  </span>
                )}
              </div>
            ) : (
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_290px]">
              <div className="space-y-4 text-xs">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="space-y-1 sm:col-span-2">
                    <span className="text-slate-400">{language === "de" ? "Kartenname *" : "Card Name *"}</span>
                    <input
                      value={name}
                      maxLength={80}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={language === "de" ? "z. B. Bommel im Urlaub" : "e.g. Bommel on Vacation"}
                      className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
                    />
                  </label>

                  <div className="space-y-1.5 sm:col-span-2">
                    <span className="block text-slate-400">
                      {language === "de" ? "Vorgeschlagene Seltenheit" : "Suggested Rarity"}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {activeRarities.map((r) => {
                        const selected = suggestedRarityId === r.id;
                        const cfg = (r.style_config ?? {}) as Record<string, string | undefined>;
                        const accent = cfg.color ?? cfg.badgeText ?? "#f59e0b";
                        return (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => setSuggestedRarityId(r.id)}
                            style={selected ? { borderColor: accent, color: accent } : undefined}
                            className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition ${
                              selected
                                ? "bg-white/10 shadow"
                                : "border-white/10 bg-surface-950 text-slate-300 hover:border-white/25 hover:text-white"
                            }`}
                          >
                            {language === "de" ? r.name_de : r.name_en}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <label className="space-y-1 sm:col-span-2">
                    <span className="text-slate-400">
                      {language === "de"
                        ? `Quelle (optional — Standard: dein Account „${profile.username}“)`
                        : `Source Name (optional — defaults to your account "${profile.username}")`}
                    </span>
                    <input
                      value={sourceLabel}
                      maxLength={60}
                      placeholder={profile.username}
                      onChange={(e) => setSourceLabel(e.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
                    />
                  </label>
                </div>

                <div className="space-y-3 rounded-xl border border-white/10 bg-surface-950 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-surface-800 px-3 py-2 font-semibold text-white hover:bg-surface-700">
                        <Upload className="h-3.5 w-3.5" />
                        <span>
                          {rawFile
                            ? language === "de"
                              ? "Bild ersetzen"
                              : "Replace Image"
                            : language === "de"
                              ? "Bild auswählen *"
                              : "Choose Image *"}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleFilePick(e.target.files?.[0])}
                        />
                      </label>

                      {baseFileUrl && (
                        <button
                          type="button"
                          onClick={() => setCropOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3 py-2 font-bold text-amber-200 hover:bg-amber-500/25"
                        >
                          <Crop className="h-3.5 w-3.5" />
                          {language === "de" ? "Zuschneiden" : "Crop / Snippet"}
                        </button>
                      )}

                      {isCropped && baseFile && (
                        <button
                          type="button"
                          onClick={handleRevertToBase}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-surface-900 px-3 py-2 font-semibold text-slate-200 hover:bg-surface-800"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          {language === "de" ? "Auf Original zurücksetzen" : "Revert to Base Image"}
                        </button>
                      )}
                    </div>

                    <span className="rounded-lg border border-white/10 bg-surface-900 px-2.5 py-1 text-[11px] font-semibold text-slate-400">
                      640×360 · blur-contain
                    </span>
                  </div>

                  {duplicateMatches.length > 0 && (
                    <div className="rounded-xl border border-amber-500/45 bg-amber-500/10 p-3 text-[11px] text-amber-100">
                      <div className="flex items-center gap-1.5 font-bold text-amber-300">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {language === "de"
                            ? "Hinweis: Eine sehr ähnliche Karte existiert möglicherweise schon:"
                            : "Heads up: A very similar card may already exist:"}
                        </span>
                      </div>
                      <ul className="mt-1 space-y-0.5 text-slate-200">
                        {duplicateMatches.slice(0, 3).map((m) => (
                          <li key={m.card.id}>
                            #{m.card.rank} {m.card.name}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>

                {pendingCount >= 10 && (
                  <p className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-amber-200">
                    {language === "de"
                      ? "Du hast bereits 10 offene Vorschläge. Bitte warte, bis sie geprüft wurden."
                      : "You already have 10 pending requests. Please wait for review before submitting more."}
                  </p>
                )}

                {submitMutation.error && (
                  <p className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-rose-200">
                    {submitMutation.error.message}
                  </p>
                )}

                <button
                  type="button"
                  disabled={submitMutation.isPending || !name.trim() || !normalized || pendingCount >= 10}
                  onClick={() => submitMutation.mutate()}
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-xs font-extrabold text-surface-950 hover:bg-amber-400 disabled:opacity-45"
                >
                  <Send className="h-3.5 w-3.5" />
                  {submitMutation.isPending
                    ? language === "de"
                      ? "Wird eingereicht..."
                      : "Submitting..."
                    : language === "de"
                      ? "Vorschlag einreichen"
                      : "Submit Card Request"}
                </button>
              </div>

              <div className="flex flex-col items-center space-y-2 rounded-2xl border border-white/[0.07] bg-surface-900 p-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  {language === "de" ? "Live-Vorschau" : "Live Preview"}
                </span>
                {selectedRarity && baseFinish && (
                  <Card3DViewer card={previewCard} rarity={selectedRarity} finish={baseFinish} />
                )}
              </div>
            </div>
            )
          ) : (
            <div className="space-y-3 text-xs">
              {(myRequestsQuery.data ?? []).some((r) => r.status !== "pending") && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-surface-900/70 px-3.5 py-2 text-[11px] text-slate-400">
                  <span>
                    {language === "de"
                      ? "Klicke auf einen angenommenen oder abgelehnten Vorschlag, um ihn zu entfernen."
                      : "Click an accepted or declined request to remove it from this list."}
                  </span>
                  <button
                    type="button"
                    disabled={dismissAllMutation.isPending}
                    onClick={() => dismissAllMutation.mutate()}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-surface-800 px-2.5 py-1 font-bold text-slate-200 hover:bg-surface-700 disabled:opacity-50"
                  >
                    <Trash2 className="h-3 w-3" />
                    {language === "de" ? "Alle geprüften entfernen" : "Clear Reviewed"}
                  </button>
                </div>
              )}
              {(myRequestsQuery.data ?? []).length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/10 bg-surface-900/50 p-10 text-center text-slate-400">
                  {language === "de"
                    ? "Du hast noch keine Karten vorgeschlagen."
                    : "You haven't requested any cards yet."}
                </div>
              ) : (
                (myRequestsQuery.data ?? []).map((req) => {
                  const rarity = rarityMap.get(req.accepted_rarity_id ?? req.suggested_rarity_id);
                  const canDismiss = req.status === "approved" || req.status === "rejected";
                  return (
                    <div
                      key={req.id}
                      onClick={canDismiss ? () => dismissMutation.mutate(req.id) : undefined}
                      title={
                        canDismiss
                          ? language === "de"
                            ? "Klicken zum Entfernen"
                            : "Click to dismiss"
                          : undefined
                      }
                      className={`flex flex-wrap items-center gap-4 rounded-xl border border-white/[0.08] bg-surface-900 p-3.5 transition ${
                        canDismiss ? "cursor-pointer hover:border-amber-400/35 hover:bg-surface-800/80" : ""
                      }`}
                    >
                      <SignedRequestThumb imagePath={req.image_path} alt={req.name} language={language} />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-white">
                            {req.accepted_card_rank ? `#${req.accepted_card_rank} ` : ""}
                            {req.accepted_card_name ?? req.name}
                          </span>
                          {rarity && (
                            <span className="rounded bg-surface-800 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-300">
                              {language === "de" ? rarity.name_de : rarity.name_en}
                            </span>
                          )}
                          {req.status === "pending" && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                              <Clock className="h-3 w-3" />
                              {language === "de" ? "Ausstehend" : "Pending"}
                            </span>
                          )}
                          {req.status === "approved" && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                              <CheckCircle2 className="h-3 w-3" />
                              {language === "de" ? "Angenommen" : "Accepted"}
                            </span>
                          )}
                          {req.status === "rejected" && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-bold text-rose-300">
                              <XCircle className="h-3 w-3" />
                              {language === "de" ? "Abgelehnt" : "Declined"}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400">
                          {new Date(req.created_at).toLocaleString()}
                          {req.reviewed_by_username && req.reviewed_at && (
                            <>
                              {" · "}
                              {req.status === "approved"
                                ? language === "de"
                                  ? `Angenommen von ${req.reviewed_by_username}`
                                  : `Accepted by ${req.reviewed_by_username}`
                                : language === "de"
                                  ? `Geprüft von ${req.reviewed_by_username}`
                                  : `Reviewed by ${req.reviewed_by_username}`}{" "}
                              ({new Date(req.reviewed_at).toLocaleString()})
                            </>
                          )}
                        </p>
                        {req.review_note && (
                          <p className="rounded-lg bg-surface-950/80 px-2.5 py-1 text-[11px] text-slate-300">
                            {req.review_note}
                          </p>
                        )}
                      </div>
                      {canDismiss && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            dismissMutation.mutate(req.id);
                          }}
                          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-surface-950 text-slate-400 hover:border-rose-400/40 hover:text-rose-300"
                          title={language === "de" ? "Entfernen" : "Dismiss"}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>

      {cropOpen && baseFileUrl && (
        <ImageCropModal
          imageUrl={baseFileUrl}
          language={language}
          onCancel={() => setCropOpen(false)}
          onApply={(croppedFile) => {
            setCropOpen(false);
            setRawFile(croppedFile);
            setIsCropped(true);
          }}
        />
      )}
    </div>,
    document.body,
  );
}
