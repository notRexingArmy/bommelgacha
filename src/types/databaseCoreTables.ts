export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type TableDef<
  TRow extends Record<string, unknown>,
  TInsert extends Record<string, unknown> = Partial<TRow>,
> = {
  Row: TRow;
  Insert: TInsert;
  Update: Partial<TRow>;
  Relationships: [];
};

type SystemConfigRow = {
  id: number;
  catalog_version: number;
  pack_cap: number;
  pack_regen_seconds: number;
  max_extra_packs?: number;
  trade_min_value_ratio?: number;
  maintenance_mode: boolean;
  shop_enabled: boolean;
  latest_app_version?: string | null;
  updated_at: string;
};

type ProfilesRow = {
  id: string;
  discord_id: string | null;
  username: string;
  avatar_url: string | null;
  name_color: string | null;
  theme_color: string | null;
  name_gradient_to: string | null;
  name_glow: boolean;
  bio: string;
  banner_mode: "default" | "gradient" | "card";
  banner_card_id: string | null;
  banner_gradient_from: string | null;
  banner_gradient_to: string | null;
  banner_position_y: number;
  banner_zoom: number;
  role: "user" | "helper" | "admin";
  status: "pending" | "approved" | "rejected";
  bommel_coins: number;
  packs_stored: number;
  last_pack_regen_at: string;
  accepting_trades: boolean;
  trade_banned_until: string | null;
  profile_edit_banned_until: string | null;
  card_request_banned_until?: string | null;
  is_card_request_permanently_banned?: boolean;
  bug_report_banned_until?: string | null;
  is_bug_report_permanently_banned?: boolean;
  leaderboard_banned_until: string | null;
  is_leaderboard_permanently_banned: boolean;
  game_banned_until: string | null;
  is_permanently_banned: boolean;
  username_changed_at: string | null;
  announce_rare_pulls: boolean;
  default_collection_layout: "compact" | "large" | "list";
  sound_enabled: boolean;
  sound_volume: number;
  last_seen_at: string;
  pinned_badge_family: string | null;
  login_streak: number;
  longest_login_streak: number;
  last_login_claim_date: string | null;
  dismantled_total: number;
  dry_streak_no_epic: number;
  dry_streak_no_rare: number;
  debug_mode_active: boolean;
  debug_unlimited_packs: boolean;
  debug_unlimited_coins?: boolean;
  debug_unlock_all_shop?: boolean;
  debug_local_event?: Json | null;
  is_invisible: boolean;
  is_leaderboard_invisible?: boolean;
  profile_section_order?: string[] | null;
  auto_dismantle_enabled?: boolean;
  auto_dismantle_keep_count?: number;
  auto_dismantle_max_rarity_sort?: number;
  has_unlocked_secret?: boolean;
  created_at: string;
  updated_at: string;
};

type RaritiesRow = {
  id: string;
  slug: string;
  name_de: string;
  name_en: string;
  sort_order: number;
  drop_rate: number;
  use_individual_card_weights: boolean;
  base_dismantle_coins: number;
  base_point_value: number;
  triggers_announcement: boolean;
  triggers_custom_reveal: boolean;
  allow_per_card_border_color: boolean;
  border_effect_type: "solid" | "gradient_vertical" | "metallic_shine" | "lightning" | "rainbow_animated" | "solar_eclipse";
  style_config: Json;
  is_active: boolean;
  is_secret?: boolean;
  choice_enabled?: boolean;
  choice_chance?: number;
  created_at: string;
  updated_at: string;
};

type FinishVariantsRow = {
  id: string;
  slug: string;
  name_de: string;
  name_en: string;
  tier_order: number;
  upgrade_chance: number;
  point_multiplier: number;
  dismantle_multiplier: number;
  badge_label_de: string | null;
  badge_label_en: string | null;
  badge_icon_url: string | null;
  effect_type: "none" | "holo_rainbow" | "glitch" | "custom_gradient";
  style_config: Json;
  show_in_stats: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type PackTypesRow = {
  id: string;
  slug: string;
  name_de: string;
  name_en: string;
  cards_per_pack: number;
  coin_price: number;
  daily_purchase_limit?: number;
  purchase_cooldown_hours?: number;
  is_active: boolean;
  metadata: Json;
  created_at: string;
};

type CardBatchesRow = {
  id: string;
  label: string;
  created_by: string | null;
  status: "staged" | "published" | "reverted";
  card_count: number;
  published_at: string | null;
  reverted_at: string | null;
  created_at: string;
};

type CardsRow = {
  id: string;
  rank: number;
  name: string;
  rarity_id: string;
  source_user_id: string | null;
  source_label: string | null;
  description: string | null;
  image_path: string;
  image_hash: string;
  custom_drop_weight: number | null;
  custom_drop_rate: number | null;
  custom_dismantle_coins: number | null;
  custom_point_value: number | null;
  custom_border_color: string | null;
  is_hidden: boolean;
  status: "staged" | "active" | "reverted";
  batch_id: string | null;
  set_id: string | null;
  event_id?: string | null;
  seasonal_tag?: string | null;
  available_from?: string | null;
  available_until?: string | null;
  audio_path: string | null;
  metadata: Json;
  mint_counter: number;
  first_discovered_by?: string | null;
  first_discovered_at?: string | null;
  created_at: string;
  updated_at: string;
};

type CardRankHistoryRow = {
  id: string;
  card_id: string;
  old_rank: number;
  new_rank: number;
  changed_at: string;
};

type UserCardsRow = {
  id: string;
  user_id: string;
  card_id: string;
  finish_id: string;
  mint_number: number;
  rank_when_obtained: number | null;
  original_owner_id: string | null;
  origin: "pack" | "admin" | "wonder_pick" | "fusion";
  is_traded: boolean;
  is_favorite: boolean;
  is_locked?: boolean;
  is_mint_hidden?: boolean;
  obtained_at: string;
};

type UserStatsRow = {
  user_id: string;
  total_points: number;
  set_bonus_points?: number;
  unique_cards: number;
  total_cards: number;
  finish_counts: Record<string, number>;
  packs_opened: number;
  updated_at: string;
};

type CardRequestsRow = {
  id: string;
  requester_id: string;
  name: string;
  suggested_rarity_id: string;
  source_label: string | null;
  description: string | null;
  image_path: string;
  image_hash: string;
  image_dhash: string | null;
  status: "pending" | "approved" | "rejected";
  was_reverted?: boolean;
  reviewed_by: string | null;
  reviewed_by_username: string | null;
  reviewed_by_role: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  accepted_card_id: string | null;
  accepted_card_name: string | null;
  accepted_card_rank: number | null;
  accepted_rarity_id: string | null;
  requester_dismissed_at?: string | null;
  created_at: string;
  updated_at: string;
};

type CardEventsRow = {
  id: string;
  slug: string;
  name_de: string;
  name_en: string;
  description_de: string;
  description_en: string;
  season_tag: string;
  accent_color: string;
  badge_icon: string;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
  show_in_index: boolean;
  pull_mode: "event_pack_only" | "classic_and_event" | "classic_only";
  event_pack_price: number;
  event_pack_limit: number;
  event_pack_cooldown_hours: number;
  event_pack_guaranteed_event_cards: number;
  drop_weight_multiplier: number;
  banner_image_url: string | null;
  pack_skin_image_url: string | null;
  metadata: Json;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

type CardSetsRow = {
  id: string;
  slug: string;
  name_de: string;
  name_en: string;
  description_de: string;
  description_en: string;
  rarity_id: string | null;
  accent_color: string;
  card_ids: string[];
  is_active: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

type UserCompletedSetsRow = {
  user_id: string;
  set_id: string;
  bonus_points: number;
  completed_at: string;
};

export type DatabaseCoreTables = {
  system_config: TableDef<SystemConfigRow, Partial<SystemConfigRow> & { id: number }>;
  profiles: TableDef<ProfilesRow, Partial<ProfilesRow> & { id: string; username: string }>;
  rarities: TableDef<RaritiesRow, Partial<RaritiesRow> & { slug: string; name_de: string; name_en: string; sort_order: number; drop_rate: number }>;
  finish_variants: TableDef<FinishVariantsRow, Partial<FinishVariantsRow> & { slug: string; name_de: string; name_en: string; tier_order: number; upgrade_chance: number }>;
  pack_types: TableDef<PackTypesRow, Partial<PackTypesRow> & { slug: string; name_de: string; name_en: string }>;
  card_batches: TableDef<CardBatchesRow, Partial<CardBatchesRow> & { label: string }>;
  card_events: TableDef<CardEventsRow, Partial<CardEventsRow> & { slug: string; name_de: string; name_en: string }>;
  card_sets: TableDef<CardSetsRow, Partial<CardSetsRow> & { slug: string; name_de: string; name_en: string }>;
  user_completed_sets: TableDef<UserCompletedSetsRow, Partial<UserCompletedSetsRow> & { user_id: string; set_id: string }>;
  cards: TableDef<CardsRow, Partial<CardsRow> & { rank: number; name: string; rarity_id: string; image_path: string }>;
  card_requests: TableDef<CardRequestsRow, Partial<CardRequestsRow> & { requester_id: string; name: string; suggested_rarity_id: string; image_path: string }>;
  card_rank_history: TableDef<CardRankHistoryRow, Partial<CardRankHistoryRow> & { card_id: string; old_rank: number; new_rank: number }>;
  user_cards: TableDef<UserCardsRow, Partial<UserCardsRow> & { user_id: string; card_id: string; finish_id: string; mint_number: number }>;
  user_stats: TableDef<UserStatsRow, Partial<UserStatsRow> & { user_id: string }>;
};