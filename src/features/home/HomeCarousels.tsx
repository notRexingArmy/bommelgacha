import { useMemo } from "react";
import { ArrowRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CardFace } from "@/components/card/CardFace";
import { useUiStore } from "@/stores/uiStore";
import type {
  CardRecord,
  CatalogSnapshot,
  FinishVariantRecord,
  RarityRecord,
  UserCardRecord,
} from "@/types/domain";

export interface InspectableCard {
  card: CardRecord;
  rarity: RarityRecord;
  finish: FinishVariantRecord;
  mintNumber?: number | null;
  copyCount?: number;
  isTraded?: boolean;
  isFavorite?: boolean;
}

interface HomeCarouselsProps {
  catalog: CatalogSnapshot;
  userCards: UserCardRecord[];
  onInspect: (item: InspectableCard) => void;
}

export function HomeCarousels({ catalog, userCards, onInspect }: HomeCarouselsProps) {
  const { t } = useTranslation();
  const homeSections = useUiStore((s) => s.homeSections);
  const language = useUiStore((s) => s.language);
  const setActiveTab = useUiStore((s) => s.setActiveTab);

  const cardMap = useMemo(() => new Map(catalog.cards.map((c) => [c.id, c])), [catalog.cards]);
  const rarityMap = useMemo(() => new Map(catalog.rarities.map((r) => [r.id, r])), [catalog.rarities]);
  const finishMap = useMemo(() => new Map(catalog.finishes.map((f) => [f.id, f])), [catalog.finishes]);
  const baseFinish = useMemo(
    () => [...catalog.finishes].sort((a, b) => a.tier_order - b.tier_order)[0],
    [catalog.finishes],
  );

  const countByCard = useMemo(() => {
    const map = new Map<string, number>();
    userCards.forEach((uc) => map.set(uc.card_id, (map.get(uc.card_id) ?? 0) + 1));
    return map;
  }, [userCards]);

  const recentItems = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<InspectableCard & { key: string }> = [];
    for (const uc of userCards) {
      if (seen.has(uc.card_id)) continue;
      seen.add(uc.card_id);
      const card = cardMap.get(uc.card_id);
      const rarity = card ? rarityMap.get(card.rarity_id) : undefined;
      const finish = finishMap.get(uc.finish_id);
      if (!card || !rarity || !finish) continue;
      list.push({
        key: uc.id,
        card,
        rarity,
        finish,
        mintNumber: uc.mint_number,
        copyCount: countByCard.get(uc.card_id) ?? 1,
        isTraded: uc.is_traded,
        isFavorite: uc.is_favorite,
      });
      if (list.length >= 12) break;
    }
    return list;
  }, [userCards, cardMap, rarityMap, finishMap, countByCard]);

  const rarestItems = useMemo(() => {
    const bestByCard = new Map<string, UserCardRecord>();
    for (const uc of userCards) {
      const existing = bestByCard.get(uc.card_id);
      const curTier = finishMap.get(uc.finish_id)?.tier_order ?? 0;
      const prevTier = existing ? (finishMap.get(existing.finish_id)?.tier_order ?? 0) : -1;
      if (!existing || curTier > prevTier) {
        bestByCard.set(uc.card_id, uc);
      }
    }

    return Array.from(bestByCard.values())
      .sort((a, b) => {
        const ca = cardMap.get(a.card_id);
        const cb = cardMap.get(b.card_id);
        const ra = ca ? (rarityMap.get(ca.rarity_id)?.sort_order ?? 99) : 99;
        const rb = cb ? (rarityMap.get(cb.rarity_id)?.sort_order ?? 99) : 99;
        if (ra !== rb) return ra - rb;
        return (ca?.rank ?? 9999) - (cb?.rank ?? 9999);
      })
      .slice(0, 12)
      .map((uc) => {
        const card = cardMap.get(uc.card_id);
        const rarity = card ? rarityMap.get(card.rarity_id) : undefined;
        const finish = finishMap.get(uc.finish_id);
        if (!card || !rarity || !finish) return null;
        return {
          key: `r-${uc.id}`,
          card,
          rarity,
          finish,
          mintNumber: uc.mint_number,
          copyCount: countByCard.get(uc.card_id) ?? 1,
          isTraded: uc.is_traded,
          isFavorite: uc.is_favorite,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [userCards, cardMap, rarityMap, finishMap, countByCard]);

  const featuredItems = useMemo(() => {
    if (!baseFinish) return [];
    return catalog.cards
      .filter((c) => !c.is_hidden)
      .slice(0, 25)
      .map((card) => {
        const rarity = rarityMap.get(card.rarity_id);
        if (!rarity) return null;
        return { key: `f-${card.id}`, card, rarity, finish: baseFinish };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [catalog.cards, rarityMap, baseFinish]);

  const renderRow = (
    title: string,
    items: Array<InspectableCard & { key: string }>,
    showIndexTail = false,
  ) => (
    <section className="space-y-3">
      <h2 className="text-base font-bold text-white">{title}</h2>
      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 bg-surface-900/50 p-6 text-center text-xs text-slate-400">
          {t("home.emptyCarousel")}
        </div>
      ) : (
        <div className="bommel-scroll -mx-4 flex gap-4 overflow-x-auto overflow-y-hidden px-4 py-4">
          {items.map((item) => (
            <div key={item.key} className="w-[215px] shrink-0">
              <CardFace
                card={item.card}
                rarity={item.rarity}
                finish={item.finish}
                mintNumber={item.mintNumber}
                copyCount={item.copyCount}
                isTraded={item.isTraded}
                isFavorite={item.isFavorite}
                onClick={() => onInspect(item)}
              />
            </div>
          ))}
          {showIndexTail && (
            <button
              type="button"
              onClick={() => setActiveTab("index")}
              className="group flex w-[140px] shrink-0 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-amber-400/35 bg-surface-900/75 px-4 text-center transition hover:border-amber-400/80 hover:bg-amber-500/10"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-full border border-amber-400/45 bg-amber-500/15 text-amber-300 transition group-hover:translate-x-1 group-hover:bg-amber-400 group-hover:text-surface-950">
                <ArrowRight className="h-5 w-5" />
              </span>
              <span className="text-xs font-extrabold text-amber-200">
                {language === "de" ? "Alle im Index" : "View Index"}
              </span>
            </button>
          )}
        </div>
      )}
    </section>
  );

  const showAny =
    homeSections.recentlyCollected || homeSections.yourRarest || homeSections.featuredTop;
  if (!showAny) return null;

  return (
    <div className="space-y-7">
      {homeSections.recentlyCollected && renderRow(t("home.recentlyCollected"), recentItems)}
      {homeSections.yourRarest && renderRow(t("home.yourRarest"), rarestItems)}
      {homeSections.featuredTop && renderRow(t("home.featuredTop"), featuredItems, true)}
    </div>
  );
}