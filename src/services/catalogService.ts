import type { CatalogSnapshot } from "@/types/domain";
import { getSupabaseClient } from "./supabaseClient";

const CACHE_KEY = "bommel_catalog_cache_v2";

function readLocalCache(): CatalogSnapshot | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as CatalogSnapshot;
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

export const catalogService = {
  clearCache(): void {
    localStorage.removeItem(CACHE_KEY);
  },

  async fetchCatalog(): Promise<CatalogSnapshot> {
    const supabase = getSupabaseClient();
    const { data: cfg, error: cfgErr } = await supabase
      .from("system_config")
      .select("catalog_version")
      .eq("id", 1)
      .single();
    if (cfgErr) throw cfgErr;

    const remoteVersion = cfg.catalog_version;
    const cached = readLocalCache();
    if (
      cached &&
      cached.source === "supabase" &&
      cached.catalogVersion === remoteVersion &&
      typeof cached.hasUndiscoveredSecret === "boolean"
    ) {
      return cached;
    }

    const [raritiesRes, finishesRes, packTypesRes, cardsRes, undiscoveredRes] = await Promise.all([
      supabase.from("rarities").select("*").eq("is_active", true).order("sort_order", { ascending: true }),
      supabase.from("finish_variants").select("*").eq("is_active", true).order("tier_order", { ascending: true }),
      supabase.from("pack_types").select("*").eq("is_active", true),
      supabase.from("cards").select("*").eq("status", "active").order("rank", { ascending: true }),
      supabase.rpc("has_undiscovered_secret_rarity"),
    ]);

    if (raritiesRes.error) throw raritiesRes.error;
    if (finishesRes.error) throw finishesRes.error;
    if (packTypesRes.error) throw packTypesRes.error;
    if (cardsRes.error) throw cardsRes.error;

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
      rarities: raritiesRes.data,
      finishes: finishesRes.data,
      packTypes: packTypesRes.data,
      cards: hydratedCards,
      sourceUsers,
      hasUndiscoveredSecret: Boolean(undiscoveredRes.data),
      source: "supabase",
    };

    writeLocalCache(snapshot);
    return snapshot;
  },
};