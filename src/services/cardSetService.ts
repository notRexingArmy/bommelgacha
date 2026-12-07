import type { Json } from "@/types/database";
import type { CardSetAchieverRecord, CardSetRecord, UserCompletedSetRecord } from "@/types/domain";
import { getSupabaseClient } from "./supabaseClient";

export interface UpsertCardSetInput {
  id?: string | null;
  slug?: string;
  name_de: string;
  name_en: string;
  description_de?: string;
  description_en?: string;
  rarity_id?: string | null;
  accent_color: string;
  card_ids: string[];
  is_active: boolean;
}

export const cardSetService = {
  async listSets(): Promise<CardSetRecord[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc("list_card_sets");
    if (error) throw error;
    return Array.isArray(data) ? (data as unknown as CardSetRecord[]) : [];
  },

  async listAchievers(setId: string): Promise<CardSetAchieverRecord[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc("list_set_achievers", { p_set_id: setId });
    if (error) throw error;
    return Array.isArray(data) ? (data as unknown as CardSetAchieverRecord[]) : [];
  },

  async listCompletedSets(userId: string): Promise<UserCompletedSetRecord[]> {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.rpc("list_user_completed_sets", { p_user_id: userId });
    if (error) throw error;
    return Array.isArray(data) ? (data as unknown as UserCompletedSetRecord[]) : [];
  },

  async upsertSet(input: UpsertCardSetInput): Promise<CardSetRecord> {
    const supabase = getSupabaseClient();
    const payload = {
      id: input.id ?? null,
      slug: input.slug ?? "",
      name_de: input.name_de,
      name_en: input.name_en,
      description_de: input.description_de ?? "",
      description_en: input.description_en ?? "",
      rarity_id: input.rarity_id ?? null,
      accent_color: input.accent_color,
      card_ids: input.card_ids,
      is_active: input.is_active,
    };
    const { data, error } = await supabase.rpc("admin_upsert_card_set", { p_payload: payload as Json });
    if (error) throw error;
    return data as unknown as CardSetRecord;
  },

  async deleteSet(setId: string): Promise<void> {
    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc("admin_delete_card_set", { p_set_id: setId });
    if (error) throw error;
  },
};
