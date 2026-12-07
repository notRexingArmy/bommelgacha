import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useQuery } from "@tanstack/react-query";
import { Shield, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { getMintBadgeClass } from "@/components/card/mintUtils";
import { isTradeBanned } from "@/features/profile/banUtils";
import { EquippedBadgeIcon } from "@/features/profile/EquippedBadgeIcon";
import { getUsernameStyle } from "@/features/profile/nameStyleUtils";
import { collectionService } from "@/services/collectionService";
import { settingsService } from "@/services/settingsService";
import { useUiStore } from "@/stores/uiStore";
import type { CardRecord, CatalogSnapshot, FinishVariantRecord } from "@/types/domain";

interface OwnersModalProps {
  card: CardRecord;
  catalog: CatalogSnapshot;
  currentUserId: string;
  onClose: () => void;
}

function finishPillStyle(finish: FinishVariantRecord): string {
  if (finish.effect_type === "holo_rainbow") {
    return "bg-gradient-to-r from-amber-200 via-emerald-200 to-cyan-200 text-surface-950 font-black";
  }
  if (finish.effect_type === "glitch") {
    return "border border-cyan-400/60 bg-rose-500/25 text-rose-100 font-black";
  }
  return "bg-indigo-500/25 text-indigo-200 font-bold";
}

export function OwnersModal({ card, catalog, currentUserId, onClose }: OwnersModalProps) {
  const { t } = useTranslation();
  const language = useUiStore((s) => s.language);
  const openProfile = useUiStore((s) => s.openProfile);
  const startTradeWith = useUiStore((s) => s.startTradeWith);

  const [onlyDuplicates, setOnlyDuplicates] = useState(false);
  const [requiredFinishes, setRequiredFinishes] = useState<Record<string, boolean>>({});

  const finishSlugById = useMemo(
    () => new Map(catalog.finishes.map((f) => [f.id, f.slug])),
    [catalog.finishes],
  );

  const specialFinishes = useMemo(
    () => [...catalog.finishes].filter((f) => f.tier_order >= 1).sort((a, b) => a.tier_order - b.tier_order),
    [catalog.finishes],
  );

  const ownersQuery = useQuery({
    queryKey: ["card-owners", card.id],
    queryFn: () => collectionService.fetchCardOwners(card.id, finishSlugById),
  });

  const blockedQuery = useQuery({
    queryKey: ["blocked-users", currentUserId],
    queryFn: () => settingsService.listBlocked(currentUserId),
  });

  const currentProfileQuery = useQuery({
    queryKey: ["profile-view", currentUserId],
    queryFn: () => collectionService.fetchProfileById(currentUserId),
  });

  const blockedIds = useMemo(
    () => new Set((blockedQuery.data ?? []).map((b) => b.blocked_profile.id)),
    [blockedQuery.data],
  );

  const allOwners = ownersQuery.data ?? [];
  const selfTradeBanned = isTradeBanned(currentProfileQuery.data);

  const activeFilterSlugs = useMemo(
    () =>
      Object.entries(requiredFinishes)
        .filter(([, checked]) => checked)
        .map(([slug]) => slug),
    [requiredFinishes],
  );

  const filtered = useMemo(() => {
    return allOwners
      .filter((entry) => {
        if (onlyDuplicates && entry.totalCopies < 2) return false;
        if (
          activeFilterSlugs.length > 0 &&
          !activeFilterSlugs.some((slug) => (entry.finishCounts[slug] ?? 0) > 0)
        ) {
          return false;
        }
        return true;
      })
      .slice(0, 500);
  }, [allOwners, onlyDuplicates, activeFilterSlugs]);

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-2xl border border-white/10 bg-[#14151b] p-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-black tracking-tight text-white">
              #{card.rank} {card.name}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {allOwners.length.toLocaleString()} {allOwners.length === 1 ? "player owns" : "players own"} this card
              {allOwners.length > 500 ? " (top 500 shown)" : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-surface-800 text-slate-300 hover:bg-surface-700 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-end gap-4 text-xs text-slate-200">
          <label className="inline-flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={onlyDuplicates}
              onChange={() => setOnlyDuplicates((v) => !v)}
              className="h-4 w-4 accent-amber-500"
            />
            <span>{t("owners.onlyDuplicates")}</span>
          </label>

          {specialFinishes.map((f) => {
            const label = (language === "de" ? f.name_de : f.name_en).toUpperCase();
            return (
              <label key={f.id} className="inline-flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={Boolean(requiredFinishes[f.slug])}
                  onChange={() =>
                    setRequiredFinishes((prev) => ({ ...prev, [f.slug]: !prev[f.slug] }))
                  }
                  className="h-4 w-4 accent-amber-500"
                />
                <span>{label} only</span>
              </label>
            );
          })}
        </div>

        <div className="bommel-scroll mt-4 max-h-[420px] space-y-2 overflow-y-auto pr-1">
          {filtered.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">{t("owners.empty")}</p>
          ) : (
            filtered.map((entry) => {
              const isSelf = entry.profile.id === currentUserId;
              const isBlocked = blockedIds.has(entry.profile.id);
              const targetTradeBanned = isTradeBanned(entry.profile);
              const canTrade =
                entry.profile.accepting_trades &&
                !isSelf &&
                !isBlocked &&
                !selfTradeBanned &&
                !targetTradeBanned;

              return (
                <div
                  key={entry.profile.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-surface-950/65 px-3.5 py-2.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {entry.profile.avatar_url ? (
                      <img
                        src={entry.profile.avatar_url}
                        alt=""
                        className="h-9 w-9 shrink-0 rounded-lg object-cover ring-1 ring-white/10"
                      />
                    ) : (
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-800 font-bold text-white ring-1 ring-white/10">
                        {entry.profile.username.slice(0, 2).toUpperCase()}
                      </span>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <EquippedBadgeIcon
                        badgeKey={entry.profile.pinned_badge_family}
                        userId={entry.profile.id}
                        size={20}
                        stopPropagation
                        onBeforeNavigate={onClose}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          openProfile(entry.profile.id);
                        }}
                        className="text-sm font-bold hover:underline"
                        style={getUsernameStyle(entry.profile)}
                      >
                        {entry.profile.username}
                      </button>

                      {entry.profile.role === "admin" && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                          <Shield className="h-2.5 w-2.5" />
                        </span>
                      )}
                      {entry.profile.role === "helper" && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">
                          <Shield className="h-2.5 w-2.5" />
                        </span>
                      )}

                      <span className="font-mono text-xs text-slate-400">{entry.totalCopies}×</span>

                      {Array.from(
                        new Set(
                          (entry.topMints ?? [])
                            .filter(
                              (m) =>
                                activeFilterSlugs.length === 0 || activeFilterSlugs.includes(m.finishSlug),
                            )
                            .map((m) => m.mint),
                        ),
                      )
                        .sort((a, b) => a - b)
                        .map((mintNum) => (
                          <span
                            key={mintNum}
                            className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-black ${getMintBadgeClass(mintNum)}`}
                          >
                            Mint #{mintNum}
                          </span>
                        ))}

                      {specialFinishes.map((f) => {
                        const cnt = entry.finishCounts[f.slug] ?? 0;
                        if (cnt === 0) return null;
                        const label = (language === "de" ? f.name_de : f.name_en).toUpperCase();
                        return (
                          <span
                            key={f.id}
                            className={`rounded px-2 py-0.5 font-mono text-[10px] tracking-wider ${finishPillStyle(f)}`}
                          >
                            {cnt} {label}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  {!isSelf &&
                    (canTrade ? (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          startTradeWith(entry.profile.id);
                        }}
                        className="rounded-lg bg-gradient-to-r from-[#f06449] via-[#f58a3c] to-[#f7b733] px-3.5 py-1.5 text-xs font-extrabold text-surface-950 shadow hover:brightness-110"
                      >
                        {t("owners.trade")}
                      </button>
                    ) : (
                      <span className="px-2 text-xs text-slate-500">
                        {selfTradeBanned || targetTradeBanned ? "Trade banned" : t("owners.notTrading")}
                      </span>
                    ))}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}