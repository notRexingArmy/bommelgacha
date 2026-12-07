import { useEffect, useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Check } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useCardImage } from "@/hooks/useCardImage";
import { useUiStore } from "@/stores/uiStore";
import type { CardRecord, FinishVariantRecord, RarityRecord } from "@/types/domain";

export interface IndexRowData {
  card: CardRecord;
  rarity: RarityRecord;
  totalOwned: number;
  ownedFinishes: Record<string, number>;
}

interface ColWidths {
  rank: number;
  rarity: number;
  owned: number;
  owners: number;
}

const STORAGE_KEY = "bommel_index_col_widths_v1";
const DEFAULT_WIDTHS: ColWidths = { rank: 95, rarity: 185, owned: 250, owners: 115 };

function loadWidths(): ColWidths {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_WIDTHS;
    const parsed = JSON.parse(raw) as Partial<ColWidths>;
    return {
      rank: Math.max(65, Math.min(220, Number(parsed.rank) || DEFAULT_WIDTHS.rank)),
      rarity: Math.max(110, Math.min(340, Number(parsed.rarity) || DEFAULT_WIDTHS.rarity)),
      owned: Math.max(120, Math.min(420, Number(parsed.owned) || DEFAULT_WIDTHS.owned)),
      owners: Math.max(85, Math.min(200, Number(parsed.owners) || DEFAULT_WIDTHS.owners)),
    };
  } catch {
    return DEFAULT_WIDTHS;
  }
}

function CardThumb({ card }: { card: CardRecord }) {
  const { src } = useCardImage(card, "thumb");
  return src ? (
    <img
      src={src}
      alt={card.name}
      decoding="async"
      className="h-11 w-20 shrink-0 rounded object-cover ring-1 ring-white/10"
    />
  ) : (
    <div className="h-11 w-20 shrink-0 rounded bg-surface-800" />
  );
}

function rarityTextColor(rarity: RarityRecord): string {
  const cfg = (rarity.style_config ?? {}) as Record<string, unknown>;
  if (rarity.border_effect_type === "rainbow_animated") return "#34d399";
  if (rarity.border_effect_type === "lightning") return String(cfg.defaultColor ?? "#38bdf8");
  if (rarity.border_effect_type === "gradient_vertical") return "#fb7185";
  if (rarity.border_effect_type === "metallic_shine") return "#facc15";
  return String(cfg.badgeText ?? cfg.color ?? "#cbd5e1");
}

function finishPillClass(finish: FinishVariantRecord): string {
  if (finish.effect_type === "holo_rainbow") {
    return "bg-gradient-to-r from-cyan-200 via-fuchsia-200 to-amber-200 text-surface-950 font-black shadow-sm";
  }
  if (finish.effect_type === "glitch") {
    return "border border-cyan-400/60 bg-rose-500/25 text-rose-100 font-black shadow-[0_0_8px_rgba(255,0,85,0.4)]";
  }
  return "bg-indigo-500/25 text-indigo-200 border border-indigo-400/40 font-bold";
}

export function VirtualizedIndexTable({
  rows,
  finishes,
  sourceUsers,
  onSelectCard,
  onOpenOwners,
}: {
  rows: IndexRowData[];
  finishes: FinishVariantRecord[];
  sourceUsers?: Record<string, string>;
  onSelectCard: (card: CardRecord) => void;
  onOpenOwners: (card: CardRecord) => void;
}) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const openProfile = useUiStore((s) => s.openProfile);
  const parentRef = useRef<HTMLDivElement | null>(null);
  const mobileParentRef = useRef<HTMLDivElement | null>(null);
  const [widths, setWidths] = useState<ColWidths>(loadWidths);
  const [isMobileView, setIsMobileView] = useState(
    () => typeof window !== "undefined" && window.innerWidth < 768,
  );

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(max-width: 767px)");
    const sync = () => setIsMobileView(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(widths));
    } catch {
    }
  }, [widths]);

  const startResize = (key: keyof ColWidths, invert: boolean, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startVal = widths[key];

    const onMove = (ev: MouseEvent) => {
      const delta = (ev.clientX - startX) * (invert ? -1 : 1);
      const min = key === "rank" ? 65 : key === "owners" ? 85 : 110;
      const max = key === "owned" ? 460 : 340;
      setWidths((prev) => ({
        ...prev,
        [key]: Math.max(min, Math.min(max, startVal + delta)),
      }));
    };

    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const specialFinishes = [...finishes].filter((f) => f.tier_order >= 1).sort((a, b) => a.tier_order - b.tier_order);
  const gridTemplate = `${widths.rank}px minmax(260px, 1fr) ${widths.rarity}px ${widths.owned}px ${widths.owners}px`;

  const virtualizer = useVirtualizer({
    count: isMobileView ? 0 : rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 74,
    overscan: 6,
  });

  const mobileVirtualizer = useVirtualizer({
    count: isMobileView ? rows.length : 0,
    getScrollElement: () => mobileParentRef.current,
    estimateSize: () => 108,
    overscan: 6,
  });

  return (
    <>
      <div className="overflow-hidden rounded-2xl border border-white/[0.07] bg-surface-900 md:hidden">
        <div ref={mobileParentRef} className="bommel-scroll h-[calc(100vh-310px)] min-h-[380px] overflow-y-auto">
          <div className="relative w-full" style={{ height: `${mobileVirtualizer.getTotalSize()}px` }}>
            {mobileVirtualizer.getVirtualItems().map((vRow) => {
              const row = rows[vRow.index];
              const rarityLabel = language === "de" ? row.rarity.name_de : row.rarity.name_en;
              return (
                <div
                  key={row.card.id}
                  onClick={() => onSelectCard(row.card)}
                  className="absolute left-0 top-0 flex w-full cursor-pointer items-center gap-3 border-b border-white/[0.06] px-3 py-2.5 text-xs transition active:bg-white/[0.05]"
                  style={{
                    height: `${vRow.size}px`,
                    transform: `translateY(${vRow.start}px)`,
                  }}
                >
                  <CardThumb card={row.card} />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0 truncate">
                        <span className="mr-1.5 font-mono text-[11px] font-bold text-slate-400">
                        <span className={row.card.rank === 69 ? "rank-69-number font-mono font-black" : undefined}>
                          #{row.card.rank}
                        </span>
                        </span>
                        <span className="text-sm font-bold text-white">{row.card.name}</span>
                      </div>
                      <span
                        className="shrink-0 font-mono text-[10px] font-black uppercase tracking-wider"
                        style={{ color: rarityTextColor(row.rarity) }}
                      >
                        {rarityLabel}
                      </span>
                    </div>

                    {row.rarity.is_secret && row.card.first_discovered_at && (
                      <div className="flex flex-wrap items-center gap-1 rounded-md border border-purple-400/35 bg-gradient-to-r from-purple-950/75 via-fuchsia-950/55 to-amber-950/45 px-2 py-0.5 text-[10px] font-bold text-purple-100">
                        <span>
                          ✨ {language === "de" ? "Erstentdeckt von" : "First Discovered by"}
                        </span>
                        {row.card.first_discovered_by ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openProfile(row.card.first_discovered_by!);
                            }}
                            className="font-black text-amber-300 hover:underline"
                          >
                            {sourceUsers?.[row.card.first_discovered_by] ?? "Player"}
                          </button>
                        ) : (
                          <span className="font-black text-amber-300">Player</span>
                        )}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-1">
                        {row.totalOwned > 0 ? (
                          <>
                            <span className="inline-flex items-center gap-0.5 font-mono text-[11px] font-bold text-slate-200">
                              <Check className="h-3 w-3 text-emerald-400" />
                              {row.totalOwned}
                            </span>
                            {specialFinishes.map((f) => {
                              const cnt = row.ownedFinishes[f.id] ?? 0;
                              if (cnt === 0) return null;
                              const label = (language === "de" ? f.name_de : f.name_en).toUpperCase();
                              return (
                                <span
                                  key={f.id}
                                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] tracking-wider ${finishPillClass(f)}`}
                                >
                                  {cnt} {label}
                                </span>
                              );
                            })}
                          </>
                        ) : (
                          <span className="text-[11px] text-slate-500">0 {t("index.owned")}</span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenOwners(row.card);
                        }}
                        className="shrink-0 rounded-lg border border-white/10 bg-surface-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200"
                      >
                        {t("index.owners")}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="hidden overflow-hidden rounded-2xl border border-white/[0.07] bg-surface-900 md:block">
      <div
        className="grid select-none items-center border-b border-white/[0.07] bg-surface-950/60 text-[11px] font-bold uppercase tracking-wider text-slate-400"
        style={{ gridTemplateColumns: gridTemplate }}
      >
        <div className="relative flex items-center justify-center py-3">
          <span>{t("index.rank")}</span>
          <span
            onMouseDown={(e) => startResize("rank", false, e)}
            onDoubleClick={() => setWidths(DEFAULT_WIDTHS)}
            className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-amber-400/50"
          />
        </div>

        <div className="relative flex items-center justify-center py-3">
          <span>{t("index.card")}</span>
          <span
            onMouseDown={(e) => startResize("rarity", true, e)}
            onDoubleClick={() => setWidths(DEFAULT_WIDTHS)}
            className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-amber-400/50"
          />
        </div>

        <div className="relative flex items-center justify-center py-3">
          <span>{t("index.rarity")}</span>
          <span
            onMouseDown={(e) => startResize("owned", true, e)}
            onDoubleClick={() => setWidths(DEFAULT_WIDTHS)}
            className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-amber-400/50"
          />
        </div>

        <div className="relative flex items-center justify-center py-3">
          <span>{t("index.owned")}</span>
          <span
            onMouseDown={(e) => startResize("owners", true, e)}
            onDoubleClick={() => setWidths(DEFAULT_WIDTHS)}
            className="absolute right-0 top-0 h-full w-2 cursor-col-resize hover:bg-amber-400/50"
          />
        </div>

        <div className="flex items-center justify-center py-3">
          <span>{t("index.owners")}</span>
        </div>
      </div>

      <div ref={parentRef} className="bommel-scroll h-[calc(100vh-300px)] min-h-[420px] overflow-y-auto">
        <div className="relative w-full" style={{ height: `${virtualizer.getTotalSize()}px` }}>
          {virtualizer.getVirtualItems().map((vRow) => {
            const row = rows[vRow.index];
            const rarityLabel = language === "de" ? row.rarity.name_de : row.rarity.name_en;
            return (
              <div
                key={row.card.id}
                onClick={() => onSelectCard(row.card)}
                className="absolute left-0 top-0 grid w-full cursor-pointer items-center border-b border-white/[0.06] text-xs transition hover:bg-white/[0.03]"
                style={{
                  height: `${vRow.size}px`,
                  transform: `translateY(${vRow.start}px)`,
                  gridTemplateColumns: gridTemplate,
                }}
              >
                <span
                  className={`text-center font-mono text-sm font-bold ${
                    row.card.rank === 69 ? "rank-69-number font-black" : "text-slate-200"
                  }`}
                >
                  #{row.card.rank}
                </span>

                <div className="flex min-w-0 items-center gap-3.5 px-4">
                  <CardThumb card={row.card} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-white">{row.card.name}</div>
                    {(() => {
                      const pub = row.card.source_user_id ? sourceUsers?.[row.card.source_user_id] ?? null : null;
                      const src = row.card.source_label?.trim() || pub;
                      if (!src) return null;
                      const showPub = Boolean(pub && src.toLowerCase() !== pub.toLowerCase());
                      const srcIsAccount = Boolean(row.card.source_user_id && !showPub);
                      return (
                        <div className="flex min-w-0 items-center gap-1 truncate text-[11px] text-slate-400">
                          {srcIsAccount && row.card.source_user_id ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openProfile(row.card.source_user_id!);
                              }}
                              className="truncate text-amber-300/90 hover:text-amber-200 hover:underline"
                            >
                              {src}
                            </button>
                          ) : (
                            <span className="truncate">{src}</span>
                          )}
                          {showPub && row.card.source_user_id && (
                            <>
                              <span className="shrink-0 text-slate-600">·</span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openProfile(row.card.source_user_id!);
                                }}
                                className="truncate text-amber-300/90 hover:text-amber-200 hover:underline"
                              >
                                {pub}
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })()}
                    {row.rarity.is_secret && row.card.first_discovered_at && (
                      <div className="mt-0.5 inline-flex max-w-full items-center gap-1 rounded-md border border-purple-400/40 bg-gradient-to-r from-purple-950/75 via-fuchsia-950/55 to-amber-950/45 px-2 py-0.5 text-[10px] font-bold text-purple-100 shadow-sm">
                        <span className="shrink-0">
                          ✨ {language === "de" ? "Erstentdeckt von" : "First Discovered by"}
                        </span>
                        {row.card.first_discovered_by ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openProfile(row.card.first_discovered_by!);
                            }}
                            className="truncate font-black text-amber-300 hover:underline"
                          >
                            {sourceUsers?.[row.card.first_discovered_by] ?? "Player"}
                          </button>
                        ) : (
                          <span className="font-black text-amber-300">Player</span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <span
                  className="truncate px-2 text-center font-mono text-[11px] font-black uppercase tracking-wider"
                  style={{ color: rarityTextColor(row.rarity) }}
                >
                  {rarityLabel}
                </span>

                <div className="flex flex-wrap items-center justify-center gap-1.5 px-2">
                  {row.totalOwned > 0 ? (
                    <>
                      <span className="inline-flex items-center gap-1 font-mono text-xs font-bold text-slate-200">
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        {row.totalOwned}
                      </span>
                      {specialFinishes.map((f) => {
                        const cnt = row.ownedFinishes[f.id] ?? 0;
                        if (cnt === 0) return null;
                        const label = (language === "de" ? f.name_de : f.name_en).toUpperCase();
                        return (
                          <span
                            key={f.id}
                            className={`rounded px-2 py-0.5 font-mono text-[10px] tracking-wider ${finishPillClass(f)}`}
                          >
                            {cnt} {label}
                          </span>
                        );
                      })}
                    </>
                  ) : (
                    <span className="font-mono text-slate-600">-</span>
                  )}
                </div>

                <div className="flex justify-center px-2">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenOwners(row.card);
                    }}
                    className="rounded-lg border border-white/10 bg-surface-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-surface-700"
                  >
                    {t("index.owners")}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
      </div>
    </>
  );
}