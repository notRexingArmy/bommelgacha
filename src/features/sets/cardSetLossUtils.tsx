import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { cardSetService } from "@/services/cardSetService";
import type { CardSetRecord, UserCardRecord } from "@/types/domain";

export function useActiveCardSets(enabled = true) {
  return useQuery({
    queryKey: ["card-sets"],
    queryFn: () => cardSetService.listSets(),
    enabled,
    staleTime: 1000 * 60 * 5,
    select: (data) => data.filter((s) => s.is_active && s.card_ids.length > 0),
  });
}

export function getBrokenSetsIfRemoved(
  removingUserCardIds: string[],
  allUserCards: UserCardRecord[],
  activeSets: CardSetRecord[],
): CardSetRecord[] {
  if (activeSets.length === 0 || removingUserCardIds.length === 0 || allUserCards.length === 0) {
    return [];
  }

  const removeIdSet = new Set(removingUserCardIds);
  const candidateRemovedCardIds = new Set<string>();
  for (const uc of allUserCards) {
    if (removeIdSet.has(uc.id)) {
      candidateRemovedCardIds.add(uc.card_id);
    }
  }
  if (candidateRemovedCardIds.size === 0) return [];

  const relevantSets = activeSets.filter((s) =>
    s.card_ids.some((cid) => candidateRemovedCardIds.has(cid)),
  );
  if (relevantSets.length === 0) return [];

  const totalCounts = new Map<string, number>();
  const remainingCounts = new Map<string, number>();
  for (const uc of allUserCards) {
    totalCounts.set(uc.card_id, (totalCounts.get(uc.card_id) ?? 0) + 1);
    if (!removeIdSet.has(uc.id)) {
      remainingCounts.set(uc.card_id, (remainingCounts.get(uc.card_id) ?? 0) + 1);
    }
  }

  return relevantSets.filter((s) => {
    const currentlyOwned = s.card_ids.every((cid) => (totalCounts.get(cid) ?? 0) > 0);
    if (!currentlyOwned) return false;
    const stillOwnedAfter = s.card_ids.every((cid) => (remainingCounts.get(cid) ?? 0) > 0);
    return !stillOwnedAfter;
  });
}

export function SetLossWarningBox({
  brokenSets,
  language,
}: {
  brokenSets: CardSetRecord[];
  language: "de" | "en";
}) {
  if (brokenSets.length === 0) return null;
  const totalLostBonus = brokenSets.reduce((acc, s) => acc + Number(s.bonus_points || 0), 0);

  return (
    <div className="space-y-1.5 rounded-xl border border-rose-500/45 bg-rose-500/15 px-3.5 py-2.5 text-xs text-rose-100">
      <div className="flex items-start gap-2">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
        <div className="space-y-1">
          <p className="font-black text-rose-200">
            {language === "de"
              ? `Warnung: Verlust von ${brokenSets.length} Karten-Set(s) (−${totalLostBonus} Bonus-Pts)`
              : `Warning: Losing ${brokenSets.length} active Card Set(s) (−${totalLostBonus} bonus pts)`}
          </p>
          <p className="text-[11px] text-rose-100/85">
            {language === "de"
              ? "Du gibst deine letzte Kopie ab. Solange eine benötigte Karte fehlt, verlierst du diese Sets:"
              : "This removes your last copy of a required card, so you will lose these sets until re-acquired:"}
          </p>
          <ul className="flex flex-wrap gap-1.5 pt-0.5">
            {brokenSets.map((s) => (
              <li
                key={s.id}
                className="rounded-md border border-rose-400/40 bg-black/35 px-2 py-0.5 text-[11px] font-bold text-rose-100"
              >
                {language === "de" ? s.name_de : s.name_en} (−{s.bonus_points} pts)
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
