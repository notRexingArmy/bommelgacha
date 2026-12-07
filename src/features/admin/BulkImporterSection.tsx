import { useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useVirtualizer } from "@tanstack/react-virtual";
import { AlertTriangle, FolderOpen, RotateCcw, Sparkles, Trash2, Upload } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminService } from "@/services/adminService";
import { catalogService } from "@/services/catalogService";
import { storageService } from "@/services/storageService";
import { useUiStore } from "@/stores/uiStore";
import type { CatalogSnapshot, StagedImportCard } from "@/types/domain";
import { DuplicateCardsBanner } from "./DuplicateCardsBanner";
import { DUPLICATE_DETECTOR_ENABLED, findUploadDuplicates, VISUAL_DUPLICATE_MAX_DISTANCE } from "./duplicateCheckUtils";
import {
  detectRecommendedFitMode,
  filenameToCardName,
  hammingDistanceHex64,
  matchFolderToRarityId,
  normalizeCardImage,
  parseOptionalManifest,
  type FitMode,
} from "./imagePipeline";

interface ImportedDiskFile {
  name: string;
  folder_name: string;
  relative_path: string;
  mime_type: string;
  base64_data: string;
}

interface IncomingImportItem {
  file: File;
  folderName: string;
}

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function base64ToFile(entry: ImportedDiskFile): File {
  const binary = atob(entry.base64_data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], entry.name, { type: entry.mime_type });
}

export function BulkImporterSection({ catalog }: { catalog: CatalogSnapshot }) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const queryClient = useQueryClient();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);
  const sourceFilesRef = useRef(new Map<string, File>());

  const [batchLabel, setBatchLabel] = useState(`Import ${new Date().toLocaleDateString()}`);
  const [defaultSource, setDefaultSource] = useState("");
  const [staged, setStaged] = useState<StagedImportCard[]>([]);
  const [selectedLevelId, setSelectedLevelId] = useState<string>("all");
  const [processing, setProcessing] = useState<{ done: number; total: number } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmStep, setConfirmStep] = useState(false);
  const [rollbackId, setRollbackId] = useState<string | null>(null);
  const [rollbackReason, setRollbackReason] = useState("");
  const [visualHashesVersion, setVisualHashesVersion] = useState(0);

  const batchesQuery = useQuery({
    queryKey: ["admin-batches"],
    queryFn: () => adminService.listBatches(),
  });

  const processItems = async (items: IncomingImportItem[]) => {
    if (items.length === 0) return;
    setImportError(null);
    const allFiles = items.map((x) => x.file);
    const manifest = await parseOptionalManifest(allFiles);
    const imageItems = items.filter((x) => /\.(png|jpe?g|webp)$/i.test(x.file.name));
    if (!imageItems.length) {
      setImportError("No PNG, JPG, or WebP images found in the selected folder.");
      return;
    }

    setProcessing({ done: 0, total: imageItems.length });
    const added: StagedImportCard[] = [];
    const fallbackSource = defaultSource.trim();

    try {
      for (let i = 0; i < imageItems.length; i += 1) {
        const { file, folderName } = imageItems[i];
        const meta = manifest.get(file.name.toLowerCase());
        const rec = await detectRecommendedFitMode(file);
        const norm = await normalizeCardImage(file, { fitMode: rec.fitMode });
        const rarityId = matchFolderToRarityId(meta?.rarity ?? folderName, catalog.rarities);
        const tempId = crypto.randomUUID();
        sourceFilesRef.current.set(tempId, file);

        added.push({
          tempId,
          name: meta?.name || filenameToCardName(file.name),
          folderName,
          rarityId,
          sourceLabel: meta?.source || fallbackSource,
          description: meta?.description || "",
          customBorderColor: "#38bdf8",
          fitMode: rec.fitMode,
          autoBlurApplied: rec.deviates,
          needsReview: rec.deviates || !folderName,
          previewUrl: norm.previewUrl,
          webpBlob: norm.blob,
          imageHash: norm.imageHash,
          imageDHash: norm.imageDHash,
          fileName: file.name,
        });
        setProcessing({ done: i + 1, total: imageItems.length });
      }

      setStaged((prev) => [...prev, ...added]);
      setSelectedLevelId("all");
      setConfirmStep(false);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : String(err));
    } finally {
      setProcessing(null);
    }
  };

  const handleBrowserFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const items: IncomingImportItem[] = Array.from(fileList).map((file) => {
      const relPath = (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? "";
      const parts = relPath.split("/").filter(Boolean);
      const folderName = parts.length >= 2 ? parts[parts.length - 2] : "";
      return { file, folderName };
    });
    await processItems(items);
  };

  const handlePickFolder = async () => {
    setImportError(null);
    if (!isTauriRuntime()) {
      folderInputRef.current?.click();
      return;
    }
    try {
      const entries = await invoke<ImportedDiskFile[]>("pick_import_folder");
      if (!entries.length) return;
      const items: IncomingImportItem[] = entries.map((entry) => ({
        file: base64ToFile(entry),
        folderName: entry.folder_name,
      }));
      await processItems(items);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : String(err));
    }
  };

  const publishBatch = useMutation({
    mutationFn: async () => {
      const payload = [];
      for (const item of staged) {
        const path = await storageService.uploadCardWebp(item.webpBlob, item.imageHash);
        payload.push({
          name: item.name,
          rarity_id: item.rarityId,
          source_label: item.sourceLabel.trim(),
          description: item.description,
          image_path: path,
          image_hash: item.imageHash,
          image_dhash: item.imageDHash,
          custom_border_color: item.customBorderColor,
        });
      }
      await adminService.publishBulkBatch(batchLabel.trim() || "Bulk Batch", payload);
    },
    onSuccess: () => {
      staged.forEach((item) => URL.revokeObjectURL(item.previewUrl));
      sourceFilesRef.current.clear();
      setStaged([]);
      setConfirmStep(false);
      catalogService.clearCache();
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-batches"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
    },
  });

  const rollbackMutation = useMutation({
    mutationFn: (vars: { id: string; reason: string }) => adminService.rollbackBatch(vars.id, vars.reason),
    onSuccess: () => {
      setRollbackId(null);
      setRollbackReason("");
      catalogService.clearCache();
      void queryClient.invalidateQueries({ queryKey: ["catalog"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-batches"] });
      void queryClient.invalidateQueries({ queryKey: ["admin-audit-logs"] });
      void queryClient.invalidateQueries({ queryKey: ["user-cards"] });
      void queryClient.invalidateQueries({ queryKey: ["user-stats"] });
      void queryClient.invalidateQueries({ queryKey: ["rare-pulls-feed"] });
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
      void queryClient.invalidateQueries({ queryKey: ["auth-profile"] });
    },
  });

  const importedLevels = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of staged) {
      counts.set(item.rarityId, (counts.get(item.rarityId) ?? 0) + 1);
    }
    return [...catalog.rarities]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((rarity) => ({ rarity, count: counts.get(rarity.id) ?? 0 }))
      .filter((entry) => entry.count > 0);
  }, [staged, catalog.rarities]);

  const importedFolders = useMemo(() => {
    const map = new Map<string, { folderName: string; count: number; rarityIds: Set<string> }>();
    for (const item of staged) {
      const key = item.folderName || "";
      const existing = map.get(key) ?? { folderName: key, count: 0, rarityIds: new Set<string>() };
      existing.count += 1;
      existing.rarityIds.add(item.rarityId);
      map.set(key, existing);
    }
    return Array.from(map.values()).sort((a, b) => a.folderName.localeCompare(b.folderName));
  }, [staged]);

  const visibleStaged = useMemo(() => {
    if (selectedLevelId === "all") return staged;
    if (selectedLevelId.startsWith("folder:")) {
      const targetFolder = selectedLevelId.slice("folder:".length);
      return staged.filter((item) => (item.folderName || "") === targetFolder);
    }
    return staged.filter((item) => item.rarityId === selectedLevelId);
  }, [staged, selectedLevelId]);

  const reassignLevelRarity = (fromRarityId: string, toRarityId: string) => {
    if (!toRarityId || fromRarityId === toRarityId) return;
    setStaged((prev) =>
      prev.map((row) => (row.rarityId === fromRarityId ? { ...row, rarityId: toRarityId } : row)),
    );
    if (selectedLevelId === fromRarityId) {
      setSelectedLevelId(toRarityId);
    }
  };

  const reassignFolderRarity = (folderName: string, toRarityId: string) => {
    if (!toRarityId) return;
    setStaged((prev) =>
      prev.map((row) => ((row.folderName || "") === folderName ? { ...row, rarityId: toRarityId } : row)),
    );
  };

  const clearAllStaged = () => {
    staged.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    sourceFilesRef.current.clear();
    setStaged([]);
    setSelectedLevelId("all");
    setConfirmStep(false);
  };

  const virtualizer = useVirtualizer({
    count: visibleStaged.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 82,
    overscan: 6,
  });

  const updateRow = (tempId: string, patch: Partial<StagedImportCard>) => {
    setStaged((prev) => prev.map((row) => (row.tempId === tempId ? { ...row, ...patch } : row)));
  };

  const handleFitModeChange = async (item: StagedImportCard, nextFitMode: FitMode) => {
    const file = sourceFilesRef.current.get(item.tempId);
    if (!file) {
      updateRow(item.tempId, { fitMode: nextFitMode });
      return;
    }
    try {
      const norm = await normalizeCardImage(file, { fitMode: nextFitMode });
      URL.revokeObjectURL(item.previewUrl);
      updateRow(item.tempId, {
        fitMode: nextFitMode,
        autoBlurApplied: nextFitMode === "blur-contain",
        previewUrl: norm.previewUrl,
        webpBlob: norm.blob,
        imageHash: norm.imageHash,
        imageDHash: norm.imageDHash,
      });
    } catch (err) {
      setImportError(err instanceof Error ? err.message : String(err));
    }
  };

  const removeRow = (item: StagedImportCard) => {
    URL.revokeObjectURL(item.previewUrl);
    sourceFilesRef.current.delete(item.tempId);
    setStaged((prev) => prev.filter((x) => x.tempId !== item.tempId));
  };

  const applyDefaultSourceToAll = () => {
    const value = defaultSource.trim();
    setStaged((prev) => prev.map((row) => ({ ...row, sourceLabel: value })));
  };

  const stagedDuplicateMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!DUPLICATE_DETECTOR_ENABLED) return map;
    for (let i = 0; i < staged.length; i += 1) {
      const item = staged[i];
      const catalogMatches = findUploadDuplicates(
        {
          imageHash: item.imageHash,
          imageDHash: item.imageDHash ?? null,
          name: item.name,
        },
        catalog.cards,
      );
      if (catalogMatches.length > 0) {
        const m = catalogMatches[0];
        const tag =
          m.reason === "exact_image"
            ? t("admin.dupeTagExact", { rank: m.card.rank, name: m.card.name })
            : m.reason === "visual_image"
              ? t("admin.dupeTagVisual", { rank: m.card.rank, name: m.card.name })
              : t("admin.dupeTagName", { rank: m.card.rank, name: m.card.name });
        map.set(item.tempId, tag);
        continue;
      }

      for (let j = 0; j < i; j += 1) {
        const prev = staged[j];
        const sameHash = Boolean(item.imageHash && item.imageHash === prev.imageHash);
        const similarVisual = Boolean(
          item.imageDHash &&
            prev.imageDHash &&
            hammingDistanceHex64(item.imageDHash, prev.imageDHash) <= VISUAL_DUPLICATE_MAX_DISTANCE,
        );
        if (sameHash || similarVisual) {
          map.set(item.tempId, t("admin.dupeTagInBatch", { name: prev.name }));
          break;
        }
      }
    }
    return map;
  }, [staged, catalog.cards, visualHashesVersion, t]);

  const removeDuplicateStagedRows = () => {
    setStaged((prev) =>
      prev.filter((row) => {
        if (stagedDuplicateMap.has(row.tempId)) {
          URL.revokeObjectURL(row.previewUrl);
          sourceFilesRef.current.delete(row.tempId);
          return false;
        }
        return true;
      }),
    );
  };

  return (
    <div className="space-y-5 text-xs">
      <DuplicateCardsBanner catalog={catalog} onHashesUpdated={setVisualHashesVersion} />

      <section className="space-y-4 rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <label className="min-w-[200px] flex-1 space-y-1">
            <span className="text-slate-400">{t("admin.batchLabel")}</span>
            <input
              value={batchLabel}
              onChange={(e) => setBatchLabel(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
            />
          </label>

          <div className="flex min-w-[240px] flex-1 items-end gap-2">
            <label className="flex-1 space-y-1">
              <span className="text-slate-400">
                {language === "de" ? "Standard-Quelle (Source)" : "Default Source"}
              </span>
              <input
                value={defaultSource}
                onChange={(e) => setDefaultSource(e.target.value)}
                placeholder={language === "de" ? "z.B. Sommer 2026" : "e.g. Summer 2026"}
                className="w-full rounded-lg border border-white/10 bg-surface-950 px-3 py-2 text-white"
              />
            </label>
            {staged.length > 0 && (
              <button
                type="button"
                onClick={applyDefaultSourceToAll}
                className="shrink-0 rounded-lg border border-white/10 bg-surface-800 px-3 py-2 font-semibold text-slate-200 hover:bg-surface-700"
              >
                {language === "de" ? "Auf alle" : "Apply all"}
              </button>
            )}
          </div>

          <button
            type="button"
            disabled={Boolean(processing)}
            onClick={() => void handlePickFolder()}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 font-bold text-surface-950 hover:bg-amber-400 disabled:opacity-50"
          >
            <FolderOpen className="h-4 w-4" />
            <span>{t("admin.pickFolder")}</span>
          </button>

          <input
            ref={folderInputRef}
            type="file"
            multiple
            {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
            className="hidden"
            onChange={(e) => {
              void handleBrowserFiles(e.target.files);
              e.currentTarget.value = "";
            }}
          />

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-surface-800 px-4 py-2 font-semibold text-slate-100 hover:bg-surface-700">
            <Upload className="h-4 w-4" />
            <span>{t("admin.pickFiles")}</span>
            <input
              type="file"
              multiple
              accept="image/*,.csv,.json"
              className="hidden"
              onChange={(e) => {
                void handleBrowserFiles(e.target.files);
                e.currentTarget.value = "";
              }}
            />
          </label>
        </div>

        {importError && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-rose-200">
            {importError}
          </p>
        )}

        {processing && (
          <p className="font-mono text-amber-300">
            Normalizing to 640×360 WebP: {processing.done} / {processing.total}
          </p>
        )}

        {publishBatch.error && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-rose-200">
            {publishBatch.error.message}
          </p>
        )}

        {staged.length > 0 && (
          <>
            {stagedDuplicateMap.size > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-500/45 bg-rose-950/35 px-3.5 py-2.5 text-rose-100">
                <span className="inline-flex items-center gap-2 font-bold">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                  {t("admin.batchDupesDetected", { count: stagedDuplicateMap.size })}
                </span>
                <button
                  type="button"
                  onClick={removeDuplicateStagedRows}
                  className="rounded-lg border border-rose-400/50 bg-rose-500/20 px-3 py-1 font-extrabold text-rose-100 hover:bg-rose-500/35"
                >
                  {t("admin.removeDuplicateRowsBtn")}
                </button>
              </div>
            )}

            <div className="space-y-3 rounded-xl border border-white/10 bg-surface-950 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-extrabold text-white">
                    {language === "de" ? "Importierte Stufen / Seltenheiten" : "Imported Levels / Rarities"}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    {language === "de"
                      ? "Klicke auf eine Stufe, um die Karten anzuzeigen & zu bearbeiten, oder ändere die Seltenheit einer ganzen Stufe."
                      : "Click any level to filter & edit its cards, or reassign an entire level to another rarity."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedLevelId("all")}
                  className={`rounded-lg border px-3 py-1.5 font-bold transition ${
                    selectedLevelId === "all"
                      ? "border-amber-400/70 bg-amber-500/20 text-amber-200"
                      : "border-white/10 bg-surface-900 text-slate-300 hover:text-white"
                  }`}
                >
                  {language === "de" ? "Alle" : "All"} ({staged.length})
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {importedLevels.map(({ rarity, count }) => {
                  const isActive = selectedLevelId === rarity.id;
                  const cfg = (rarity.style_config ?? {}) as Record<string, string | undefined>;
                  const accent =
                    cfg.color ?? cfg.defaultColor ?? cfg.topColor ?? cfg.baseColor ?? cfg.badgeText ?? "#94a3b8";
                  return (
                    <div
                      key={rarity.id}
                      className={`flex items-center justify-between gap-2 rounded-xl border p-2.5 transition ${
                        isActive
                          ? "border-amber-400/70 bg-amber-500/15"
                          : "border-white/[0.08] bg-surface-900/80 hover:border-white/20"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedLevelId(isActive ? "all" : rarity.id);
                          scrollRef.current?.scrollTo({ top: 0 });
                        }}
                        className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      >
                        <span
                          className="h-3 w-3 shrink-0 rounded-full ring-1 ring-white/25"
                          style={{ backgroundColor: accent }}
                        />
                        <div className="min-w-0">
                          <p className="truncate font-extrabold text-white">
                            {rarity.sort_order}. {language === "de" ? rarity.name_de : rarity.name_en}
                          </p>
                          <p className="font-mono text-[10px] text-amber-300">
                            {count} {language === "de" ? (count === 1 ? "Karte" : "Karten") : count === 1 ? "card" : "cards"}
                          </p>
                        </div>
                      </button>

                      <select
                        value={rarity.id}
                        title={
                          language === "de"
                            ? "Alle Karten dieser Stufe verschieben nach..."
                            : "Move all cards in this level to..."
                        }
                        onChange={(e) => reassignLevelRarity(rarity.id, e.target.value)}
                        className="w-32 shrink-0 rounded-lg border border-white/10 bg-surface-950 px-2 py-1 text-[11px] text-slate-200"
                      >
                        {catalog.rarities.map((r) => (
                          <option key={r.id} value={r.id}>
                            → {language === "de" ? r.name_de : r.name_en}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>

              {importedFolders.length > 1 && (
                <div className="space-y-1.5 border-t border-white/[0.06] pt-2.5">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    {language === "de" ? "Importierte Ordner" : "Imported Folders"}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {importedFolders.map((folder) => {
                      const filterKey = `folder:${folder.folderName}`;
                      const isActive = selectedLevelId === filterKey;
                      const singleRarityId =
                        folder.rarityIds.size === 1 ? Array.from(folder.rarityIds)[0] : "";
                      return (
                        <div
                          key={folder.folderName || "__root__"}
                          className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 ${
                            isActive
                              ? "border-amber-400/70 bg-amber-500/15"
                              : "border-white/10 bg-surface-900"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedLevelId(isActive ? "all" : filterKey);
                              scrollRef.current?.scrollTo({ top: 0 });
                            }}
                            className="font-semibold text-slate-200 hover:text-white"
                          >
                            {folder.folderName || "Root"}{" "}
                            <span className="font-mono text-[10px] text-slate-400">({folder.count})</span>
                          </button>
                          <select
                            value={singleRarityId}
                            onChange={(e) => reassignFolderRarity(folder.folderName, e.target.value)}
                            className="rounded border border-white/10 bg-surface-950 px-1.5 py-0.5 text-[10px] text-slate-300"
                          >
                            {!singleRarityId && (
                              <option value="" disabled>
                                {language === "de" ? "Gemischt" : "Mixed"}
                              </option>
                            )}
                            {catalog.rarities.map((r) => (
                              <option key={r.id} value={r.id}>
                                {language === "de" ? r.name_de : r.name_en}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-white">
                {t("admin.stagedQueue", { count: staged.length })}
                {selectedLevelId !== "all" && (
                  <span className="ml-2 font-mono text-[11px] font-semibold text-amber-300">
                    ({language === "de" ? "Gefiltert" : "Showing"}: {visibleStaged.length})
                  </span>
                )}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={clearAllStaged}
                  className="rounded-xl border border-white/10 bg-surface-800 px-3 py-2 font-semibold text-slate-300 hover:bg-surface-700 hover:text-white"
                >
                  {language === "de" ? "Leeren" : "Clear"}
                </button>
                {!confirmStep ? (
                  <button
                    type="button"
                    onClick={() => setConfirmStep(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 font-bold text-white hover:bg-emerald-500"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> {t("admin.publishStep1")}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={publishBatch.isPending}
                    onClick={() => publishBatch.mutate()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 font-black text-surface-950 hover:bg-amber-400"
                  >
                    {t("admin.publishStep2", { count: staged.length })}
                  </button>
                )}
              </div>
            </div>

            <div ref={scrollRef} className="bommel-scroll h-[380px] overflow-y-auto rounded-xl border border-white/10 bg-surface-950">
              <div className="relative w-full" style={{ height: `${virtualizer.getTotalSize()}px` }}>
                {virtualizer.getVirtualItems().map((vRow) => {
                  const item = visibleStaged[vRow.index];
                  if (!item) return null;
                  const dupeWarn = stagedDuplicateMap.get(item.tempId);
                  return (
                    <div
                      key={item.tempId}
                      className={`absolute left-0 top-0 flex w-full items-center gap-2.5 border-b border-white/[0.06] px-3 py-2 ${
                        dupeWarn ? "bg-rose-950/30" : ""
                      }`}
                      style={{ height: `${vRow.size}px`, transform: `translateY(${vRow.start}px)` }}
                    >
                      <img src={item.previewUrl} alt="" className="h-14 w-24 shrink-0 rounded object-cover ring-1 ring-white/10" />
                      <div className="min-w-[140px] flex-[1.2] space-y-1">
                        <input
                          value={item.name}
                          onChange={(e) => updateRow(item.tempId, { name: e.target.value })}
                          placeholder="Card name"
                          className="w-full rounded border border-white/10 bg-surface-900 px-2.5 py-1.5 text-white"
                        />
                        {dupeWarn && (
                          <p className="truncate text-[10px] font-bold text-amber-300" title={dupeWarn}>
                            ⚠ {dupeWarn}
                          </p>
                        )}
                      </div>
                      <input
                        value={item.sourceLabel}
                        onChange={(e) => updateRow(item.tempId, { sourceLabel: e.target.value })}
                        placeholder="Source"
                        className="min-w-[120px] flex-1 rounded border border-white/10 bg-surface-900 px-2.5 py-1.5 text-slate-200 placeholder:text-slate-500"
                      />
                      <select
                        value={item.rarityId}
                        onChange={(e) => updateRow(item.tempId, { rarityId: e.target.value })}
                        className="w-40 shrink-0 rounded border border-white/10 bg-surface-900 px-2 py-1.5 text-slate-200"
                      >
                        {catalog.rarities.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.sort_order}. {language === "de" ? r.name_de : r.name_en}
                          </option>
                        ))}
                      </select>
                      <select
                        value={item.fitMode}
                        onChange={(e) => void handleFitModeChange(item, e.target.value as FitMode)}
                        className="w-28 shrink-0 rounded border border-white/10 bg-surface-900 px-2 py-1.5 text-slate-200"
                      >
                        <option value="blur-contain">Blur Fill</option>
                        <option value="solid-contain">Dark Bars</option>
                        <option value="cover">Crop Fill</option>
                      </select>
                      <span className="w-24 shrink-0 truncate text-[11px] text-slate-400" title={item.folderName}>
                        {item.folderName || "Root"}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeRow(item)}
                        className="shrink-0 rounded p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </section>

      <section className="space-y-3 rounded-2xl border border-white/[0.07] bg-surface-900 p-5">
        <h3 className="text-sm font-extrabold text-white">Published Batches & Rollbacks</h3>
        {rollbackMutation.error && (
          <p className="rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-rose-200">
            {rollbackMutation.error.message}
          </p>
        )}
        {(batchesQuery.data ?? []).length === 0 ? (
          <p className="text-slate-500">No bulk batches published yet.</p>
        ) : (
          <div className="space-y-2">
            {(batchesQuery.data ?? []).map((b) => (
              <div key={b.id} className="space-y-2 rounded-xl border border-white/[0.06] bg-surface-950/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-bold text-white">{b.label}</span>
                    <span className="ml-2 font-mono text-slate-400">({b.card_count} cards)</span>
                    <span className={`ml-2 rounded px-2 py-0.5 font-mono text-[10px] uppercase ${b.status === "published" ? "bg-emerald-500/15 text-emerald-300" : "bg-rose-500/15 text-rose-300"}`}>
                      {b.status}
                    </span>
                  </div>
                  {b.status === "published" && (
                    <button
                      type="button"
                      onClick={() => setRollbackId(rollbackId === b.id ? null : b.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-500/45 bg-rose-950/35 px-3 py-1.5 font-bold text-rose-200 hover:bg-rose-900/45"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> {t("admin.rollbackBtn")}
                    </button>
                  )}
                </div>
                {rollbackId === b.id && (
                  <div className="flex items-center gap-2">
                    <input
                      value={rollbackReason}
                      onChange={(e) => setRollbackReason(e.target.value)}
                      placeholder="Rollback reason..."
                      className="flex-1 rounded-lg border border-white/10 bg-surface-900 px-3 py-1.5 text-white"
                    />
                    <button
                      type="button"
                      disabled={rollbackMutation.isPending}
                      onClick={() => rollbackMutation.mutate({ id: b.id, reason: rollbackReason || "Admin rollback" })}
                      className="rounded-lg bg-rose-600 px-3.5 py-1.5 font-bold text-white hover:bg-rose-500"
                    >
                      {t("admin.rollbackConfirm")}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}