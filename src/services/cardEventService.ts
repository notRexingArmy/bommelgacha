import type { CardEventPullMode, CardEventRecord, CardRecord } from "@/types/domain";
import type { Json } from "@/types/database";
import { catalogService } from "./catalogService";
import { getSupabaseClient } from "./supabaseClient";

export interface UpsertCardEventInput {
  id?: string | null;
  slug?: string;
  name_de: string;
  name_en: string;
  description_de?: string;
  description_en?: string;
  season_tag: string;
  accent_color: string;
  badge_icon: string;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
  show_in_index: boolean;
  keep_cards_hidden?: boolean;
  pull_mode: CardEventPullMode;
  event_pack_price: number;
  event_pack_limit: number;
  event_pack_cooldown_hours: number;
  event_pack_guaranteed_event_cards: number;
  drop_weight_multiplier: number;
  banner_image_url?: string | null;
  pack_skin_image_url?: string | null;
  metadata?: Record<string, unknown>;
  sync_cards?: boolean;
}

export const cardEventService = {
  async listEvents(): Promise<CardEventRecord[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc("admin_list_card_events");
    if (error) throw error;
    return Array.isArray(data) ? (data as unknown as CardEventRecord[]) : [];
  },

  async listAssignableCards(): Promise<CardRecord[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from("cards")
      .select("*")
      .neq("status", "reverted")
      .order("rank", { ascending: true });
    if (error) throw error;
    return (data ?? []) as CardRecord[];
  },

  async upsertEvent(input: UpsertCardEventInput): Promise<CardEventRecord> {
    const supabase = getSupabaseClient();
    const payload = {
      id: input.id ?? null,
      slug: input.slug ?? "",
      name_de: input.name_de,
      name_en: input.name_en,
      description_de: input.description_de ?? "",
      description_en: input.description_en ?? "",
      season_tag: input.season_tag,
      accent_color: input.accent_color,
      badge_icon: input.badge_icon,
      starts_at: input.starts_at,
      ends_at: input.ends_at,
      is_active: input.is_active,
      show_in_index: input.show_in_index,
      keep_cards_hidden: input.keep_cards_hidden ?? true,
      pull_mode: input.pull_mode,
      event_pack_price: input.event_pack_price,
      event_pack_limit: input.event_pack_limit,
      event_pack_cooldown_hours: input.event_pack_cooldown_hours,
      event_pack_guaranteed_event_cards: input.event_pack_guaranteed_event_cards,
      drop_weight_multiplier: input.drop_weight_multiplier,
      banner_image_url: input.banner_image_url ?? null,
      pack_skin_image_url: input.pack_skin_image_url ?? null,
      metadata: (input.metadata ?? {}) as Json,
      sync_cards: input.sync_cards ?? true,
    };
    const { data, error } = await supabase.rpc("admin_upsert_card_event", { p_payload: payload as Json });
    if (error) throw error;
    catalogService.clearCache();
    return data as unknown as CardEventRecord;
  },

  async assignCards(eventId: string, cardIds: string[], hideWhileInactive: boolean): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc("admin_assign_cards_to_event", {
      p_event_id: eventId,
      p_card_ids: cardIds,
      p_hide_while_inactive: hideWhileInactive,
    });
    if (error) throw error;
    catalogService.clearCache();
  },

  async deleteEvent(eventId: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc("admin_delete_card_event", { p_event_id: eventId });
    if (error) throw error;
    catalogService.clearCache();
  },
};
