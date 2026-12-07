import { setCustomBadgeFamilies } from "@/config/badges";
import type {
  CardRecord,
  CatalogSnapshot,
  CustomBadgeRecord,
  CustomBadgeTier,
  FinishVariantRecord,
  PackTypeRecord,
  RarityRecord,
} from "@/types/domain";
import { getSupabaseClient } from "./supabaseClient";

const CACHE_KEY = "bommel_catalog_cache_v3";

function readLocalCache(): CatalogSnapshot | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CatalogSnapshot;
    if (
      parsed &&
      parsed.source === "supabase" &&
      typeof parsed.catalogVersion === "number" &&
      typeof parsed.hasUndiscoveredSecret === "boolean" &&
      Array.isArray(parsed.customBadges) &&
      Array.isArray(parsed.cards)
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function writeLocalCache(snapshot: CatalogSnapshot): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(snapshot));
  } catch {
  }
}

function mapCustomBadges(rows: Array<Record<string, unknown>>): CustomBadgeRecord[] {
  return rows.map((row) => ({
    id: String(row.id),
    label_de: String(row.label_de ?? ""),
    label_en: String(row.label_en ?? ""),
    shape: String(row.shape ?? "shield"),
    icon: String(row.icon ?? "sparkles"),
    metric_type: row.metric_type as CustomBadgeRecord["metric_type"],
    tiers: Array.isArray(row.tiers) ? (row.tiers as unknown as CustomBadgeTier[]) : [],
    is_active: Boolean(row.is_active),
    created_at: typeof row.created_at === "string" ? row.created_at : undefined,
    updated_at: typeof row.updated_at === "string" ? row.updated_at : undefined,
  }));
}

export const catalogService = {
  clearCache(): void {
    localStorage.removeItem(CACHE_KEY);
  },

  getCachedSnapshot(): CatalogSnapshot | null {
    const cached = readLocalCache();
    if (cached?.customBadges) {
      setCustomBadgeFamilies(cached.customBadges);
    }
    return cached;
  },

  async fetchCatalog(): Promise<CatalogSnapshot> {
    const supabase = getSupabaseClient();
    const cached = readLocalCache();

    const bundleRes = await supabase.rpc("get_catalog_bundle", {
      p_cached_version: cached ? cached.catalogVersion : null,
    });

    if (!bundleRes.error && bundleRes.data && typeof bundleRes.data === "object") {
      const b = bundleRes.data as Record<string, unknown>;
      const maxExtraPacks = Number(b.max_extra_packs ?? 20);
      const tradeMinValueRatio = Number(b.trade_min_value_ratio ?? 0.25);
      const announcedVersion = typeof b.latest_app_version === "string" ? b.latest_app_version : null;
      if (announcedVersion) {
        window.dispatchEvent(
          new CustomEvent("bommel-check-update", { detail: { version: announcedVersion } }),
        );
      }

      if (b.up_to_date === true && cached) {
        setCustomBadgeFamilies(cached.customBadges ?? []);
        return {
          ...cached,
          maxExtraPacks,
          tradeMinValueRatio,
        };
      }

      const customBadges = mapCustomBadges(
        Array.isArray(b.custom_badges) ? (b.custom_badges as Array<Record<string, unknown>>) : [],
      );
      setCustomBadgeFamilies(customBadges);

      const sourceUsers =
        b.source_users && typeof b.source_users === "object"
          ? (b.source_users as Record<string, string>)
          : {};

      const rawCards = Array.isArray(b.cards) ? (b.cards as CardRecord[]) : [];
      const hydratedCards = rawCards.map((card) => {
        if (!card.source_label && card.source_user_id && sourceUsers[card.source_user_id]) {
          return { ...card, source_label: sourceUsers[card.source_user_id] };
        }
        return card;
      });

      const snapshot: CatalogSnapshot = {
        catalogVersion: Number(b.catalog_version ?? 1),
        maxExtraPacks,
        tradeMinValueRatio,
        rarities: Array.isArray(b.rarities) ? (b.rarities as RarityRecord[]) : [],
        finishes: Array.isArray(b.finishes) ? (b.finishes as FinishVariantRecord[]) : [],
        packTypes: Array.isArray(b.packTypes ?? b.pack_types)
          ? ((b.packTypes ?? b.pack_types) as PackTypeRecord[])
          : [],
        cards: hydratedCards,
        customBadges,
        sourceUsers,
        hasUndiscoveredSecret: Boolean(b.has_undiscovered_secret),
        source: "supabase",
      };

      writeLocalCache(snapshot);
      return snapshot;
    }

    const { data: cfg, error: cfgErr } = await supabase
      .from("system_config")
      .select("catalog_version, latest_app_version, max_extra_packs, trade_min_value_ratio")
      .eq("id", 1)
      .single();
    if (cfgErr) throw cfgErr;

    const maxExtraPacks = Number((cfg as { max_extra_packs?: number }).max_extra_packs ?? 20);
    const tradeMinValueRatio = Number((cfg as { trade_min_value_ratio?: number }).trade_min_value_ratio ?? 0.25);

    const announcedVersion = (cfg as { latest_app_version?: string | null }).latest_app_version;
    if (announcedVersion) {
      window.dispatchEvent(
        new CustomEvent("bommel-check-update", { detail: { version: announcedVersion } }),
      );
    }

    const remoteVersion = cfg.catalog_version;
    if (cached && cached.catalogVersion === remoteVersion) {
      setCustomBadgeFamilies(cached.customBadges ?? []);
      return {
        ...cached,
        maxExtraPacks,
        tradeMinValueRatio,
      };
    }

    const [raritiesRes, finishesRes, packTypesRes, cardsRes, undiscoveredRes, customBadgesRes] =
      await Promise.all([
        supabase.from("rarities").select("*").eq("is_active", true).order("sort_order", { ascending: true }),
        supabase.from("finish_variants").select("*").eq("is_active", true).order("tier_order", { ascending: true }),
        supabase.from("pack_types").select("*").eq("is_active", true),
        supabase.from("cards").select("*").eq("status", "active").order("rank", { ascending: true }),
        supabase.rpc("has_undiscovered_secret_rarity"),
        supabase.from("custom_badges").select("*").eq("is_active", true).order("created_at", { ascending: true }),
      ]);

    if (raritiesRes.error) throw raritiesRes.error;
    if (finishesRes.error) throw finishesRes.error;
    if (packTypesRes.error) throw packTypesRes.error;
    if (cardsRes.error) throw cardsRes.error;

    const customBadges = mapCustomBadges((customBadgesRes.data ?? []) as Array<Record<string, unknown>>);
    setCustomBadgeFamilies(customBadges);

    const sourceUserIds = Array.from(
      new Set(
        cardsRes.data
          .flatMap((c) => [c.source_user_id, c.first_discovered_by])
          .filter((id): id is string => Boolean(id)),
      ),
    );
    const sourceUsers: Record<string, string> = {};
    if (sourceUserIds.length > 0) {
      const { data: sourceProfiles } = await supabase
        .from("profiles")
        .select("id, username")
        .in("id", sourceUserIds);
      for (const p of sourceProfiles ?? []) {
        sourceUsers[p.id] = p.username;
      }
    }

    const hydratedCards = cardsRes.data.map((card) => {
      if (!card.source_label && card.source_user_id && sourceUsers[card.source_user_id]) {
        return { ...card, source_label: sourceUsers[card.source_user_id] };
      }
      return card;
    });

    const snapshot: CatalogSnapshot = {
      catalogVersion: remoteVersion,
      maxExtraPacks,
      tradeMinValueRatio,
      rarities: raritiesRes.data,
      finishes: finishesRes.data,
      packTypes: packTypesRes.data,
      cards: hydratedCards,
      customBadges,
      sourceUsers,
      hasUndiscoveredSecret: Boolean(undiscoveredRes.data),
      source: "supabase",
    };

    writeLocalCache(snapshot);
    return snapshot;
  },
};
