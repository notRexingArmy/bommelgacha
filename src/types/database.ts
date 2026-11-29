import type { DatabaseCoreTables, Json } from "./databaseCoreTables";
import type { DatabaseSocialTables } from "./databaseSocialTables";

export type { Json } from "./databaseCoreTables";

type MergeTables<A, B> = {
  [K in keyof A | keyof B]: K extends keyof A ? A[K] : K extends keyof B ? B[K] : never;
};

type DatabaseFunctions = {
  get_my_pack_status: {
    Args: Record<string, never>;
    Returns: {
      packs_stored: number;
      pack_cap: number;
      last_pack_regen_at: string;
      next_pack_in_seconds: number;
    }[];
  };
  open_packs: {
    Args: { p_pack_type_id: string; p_pack_count: number; p_idempotency_key: string };
    Returns: Json;
  };
  admin_delete_redeem_code: {
    Args: { p_code_id: string };
    Returns: undefined;
  };
  admin_delete_card: {
    Args: { p_card_id: string; p_reason: string };
    Returns: Json;
  };
  dismantle_card: {
    Args: { p_user_card_id: string; p_idempotency_key: string };
    Returns: Json;
  };
  bulk_dismantle_cards: {
    Args: {
      p_rarity_ids: string[];
      p_keep_count: number;
      p_exclude_favorites: boolean;
      p_exclude_special_finishes: boolean;
      p_idempotency_key: string;
    };
    Returns: Json;
  };
  touch_presence: {
    Args: Record<string, never>;
    Returns: undefined;
  };
  buy_pack: {
    Args: { p_pack_type_id: string; p_idempotency_key: string; p_quantity?: number };
    Returns: Json;
  };
  get_daily_pack_shop_status: {
    Args: Record<string, never>;
    Returns: Json;
  };
  redeem_promo_code: {
    Args: { p_code: string; p_idempotency_key: string };
    Returns: Json;
  };
  create_trade: {
    Args: {
      p_receiver_id: string;
      p_sender_card_ids: string[];
      p_receiver_card_ids: string[];
      p_parent_trade_id: string | null;
      p_idempotency_key: string;
    };
    Returns: Json;
  };
  update_my_settings: {
    Args: {
      p_username: string;
      p_bio: string;
      p_announce_rare_pulls: boolean;
      p_accepting_trades: boolean;
      p_sound_enabled: boolean;
      p_sound_volume: number;
      p_default_collection_layout: string;
    };
    Returns: Json;
  };
  delete_my_account: {
    Args: { p_confirm_username: string };
    Returns: undefined;
  };
  update_my_profile_customization: {
    Args: {
      p_theme_color: string | null;
      p_name_color: string | null;
      p_name_gradient_to: string | null;
      p_name_glow: boolean;
      p_banner_mode: string;
      p_banner_card_id: string | null;
      p_banner_gradient_from: string | null;
      p_banner_gradient_to: string | null;
      p_banner_position_y: number;
      p_banner_zoom?: number;
    };
    Returns: Json;
  };
  accept_trade: {
    Args: { p_trade_id: string; p_idempotency_key: string };
    Returns: Json;
  };
  decline_trade: {
    Args: { p_trade_id: string; p_reason: string | null; p_idempotency_key: string };
    Returns: Json;
  };
  cancel_trade: {
    Args: { p_trade_id: string; p_idempotency_key: string };
    Returns: Json;
  };
  recalculate_user_stats: {
    Args: { p_user_id: string };
    Returns: undefined;
  };
  bump_catalog_version: {
    Args: Record<string, never>;
    Returns: number;
  };
  admin_approve_user: {
    Args: { p_target_user_id: string; p_status: string };
    Returns: undefined;
  };
  admin_upsert_rarity: {
    Args: {
      p_id: string | null;
      p_slug: string;
      p_name_de: string;
      p_name_en: string;
      p_sort_order: number;
      p_drop_rate: number;
      p_use_individual_weights: boolean;
      p_base_dismantle_coins: number;
      p_base_point_value: number;
      p_triggers_announcement: boolean;
      p_triggers_custom_reveal: boolean;
      p_allow_per_card_border_color: boolean;
      p_border_effect_type: string;
      p_style_config: Json;
      p_is_active: boolean;
    };
    Returns: string;
  };
  admin_upsert_finish: {
    Args: {
      p_id: string | null;
      p_slug: string;
      p_name_de: string;
      p_name_en: string;
      p_tier_order: number;
      p_upgrade_chance: number;
      p_point_multiplier: number;
      p_dismantle_multiplier: number;
      p_badge_label_de: string | null;
      p_badge_label_en: string | null;
      p_badge_icon_url: string | null;
      p_effect_type: string;
      p_style_config: Json;
      p_show_in_stats: boolean;
      p_is_active: boolean;
    };
    Returns: string;
  };
  admin_upsert_card: {
    Args: {
      p_id: string | null;
      p_name: string;
      p_rarity_id: string;
      p_rank: number | null;
      p_source_label: string | null;
      p_description: string | null;
      p_image_path: string;
      p_image_hash: string;
      p_custom_drop_weight: number | null;
      p_custom_drop_rate?: number | null;
      p_custom_dismantle_coins: number | null;
      p_custom_point_value: number | null;
      p_custom_border_color: string | null;
      p_is_hidden: boolean;
      p_image_dhash?: string | null;
      p_custom_style?: Json | null;
      p_source_user_id?: string | null;
    };
    Returns: string;
  };
  admin_publish_bulk_batch: {
    Args: { p_label: string; p_cards: Json };
    Returns: string;
  };
  admin_rollback_batch: {
    Args: { p_batch_id: string; p_reason: string };
    Returns: Json;
  };
  admin_moderate_user: {
    Args: { p_target_user_id: string; p_action: string; p_payload: Json };
    Returns: undefined;
  };
  admin_revert_trade: {
    Args: { p_trade_id: string; p_reason: string; p_force_partial: boolean };
    Returns: Json;
  };
  admin_upsert_redeem_code: {
    Args: {
      p_id: string | null;
      p_code: string;
      p_reward_coins: number;
      p_reward_packs: number;
      p_max_uses: number | null;
      p_expires_at: string | null;
      p_is_active: boolean;
    };
    Returns: string;
  };
  admin_update_bug_report: {
    Args: { p_report_id: string; p_status: string; p_admin_note: string | null };
    Returns: undefined;
  };
  toggle_wishlist_item: {
    Args: { p_card_id: string; p_finish_id?: string | null };
    Returns: Json;
  };
  toggle_rare_pull_reaction: {
    Args: { p_pull_id: string; p_emoji: string };
    Returns: Json;
  };
  evaluate_user_badges: {
    Args: { p_user_id: string };
    Returns: undefined;
  };
  get_badge_percentages: {
    Args: Record<string, never>;
    Returns: { badge_key: string; earned_count: number; total_players: number; pct: number }[];
  };
  get_user_badge_progress: {
    Args: { p_user_id: string };
    Returns: Json;
  };
  set_pinned_badge: {
    Args: { p_family: string | null };
    Returns: undefined;
  };
  admin_set_user_badge: {
    Args: { p_target_user_id: string; p_badge_key: string; p_grant: boolean };
    Returns: undefined;
  };
  claim_daily_login_streak: {
    Args: Record<string, never>;
    Returns: Json;
  };
  start_user_session: {
    Args: Record<string, never>;
    Returns: string | null;
  };
  heartbeat_user_session: {
    Args: { p_session_id?: string | null };
    Returns: undefined;
  };
  end_user_session: {
    Args: { p_session_id?: string | null };
    Returns: undefined;
  };
  acknowledge_profile_revert_notice: {
    Args: { p_notice_id: string };
    Returns: undefined;
  };
  admin_revert_user_to_session: {
    Args: { p_session_id: string; p_reason?: string | null };
    Returns: Json;
  };
  admin_enter_debug_mode: {
    Args: { p_unlimited_packs?: boolean };
    Returns: Json;
  };
  admin_exit_debug_mode: {
    Args: { p_keep_changes?: boolean };
    Returns: Json;
  };
  toggle_card_favorite: {
    Args: { p_user_card_id: string; p_is_favorite: boolean };
    Returns: undefined;
  };
  refresh_my_avatar: {
    Args: { p_avatar_url: string };
    Returns: undefined;
  };
  set_accepting_trades: {
    Args: { p_accepting: boolean };
    Returns: undefined;
  };
  mark_all_notifications_read: {
    Args: Record<string, never>;
    Returns: undefined;
  };
  buy_cosmetic_item: {
    Args: { p_shop_item_id: string; p_idempotency_key: string };
    Returns: Json;
  };
  equip_cosmetic_item: {
    Args: { p_shop_item_id: string; p_equip: boolean };
    Returns: undefined;
  };
  admin_get_economy_dashboard: {
    Args: Record<string, never>;
    Returns: Json;
  };
  admin_set_user_role: {
    Args: { p_target_user_id: string; p_role: "user" | "helper" };
    Returns: undefined;
  };
  admin_rebalance_card_ranks: {
    Args: Record<string, never>;
    Returns: number;
  };
  admin_bulk_update_card_sources: {
    Args: {
      p_card_ids: string[];
      p_source_user_id?: string | null;
      p_source_label?: string | null;
      p_update_publisher?: boolean;
      p_update_source_label?: boolean;
    };
    Returns: number;
  };
  submit_card_request: {
    Args: {
      p_name: string;
      p_suggested_rarity_id: string;
      p_source_label: string | null;
      p_description: string | null;
      p_image_path: string;
      p_image_hash: string;
      p_image_dhash?: string | null;
    };
    Returns: string;
  };
  review_accept_card_request: {
    Args: {
      p_request_id: string;
      p_name: string;
      p_rarity_id: string;
      p_rank?: number | null;
      p_source_label?: string | null;
      p_description?: string | null;
      p_image_path?: string | null;
      p_image_hash?: string | null;
      p_image_dhash?: string | null;
      p_custom_border_color?: string | null;
      p_custom_style?: Json | null;
      p_review_note?: string | null;
      p_source_user_id?: string | null;
    };
    Returns: string;
  };
  review_update_accepted_card_request: {
    Args: {
      p_request_id: string;
      p_name: string;
      p_rarity_id: string;
      p_rank?: number | null;
      p_source_label?: string | null;
      p_source_user_id?: string | null;
      p_description?: string | null;
      p_custom_border_color?: string | null;
      p_custom_style?: Json | null;
    };
    Returns: string;
  };
  review_reject_card_request: {
    Args: {
      p_request_id: string;
      p_review_note?: string | null;
    };
    Returns: string;
  };
  admin_revert_card_request: {
    Args: {
      p_request_id: string;
      p_reason?: string | null;
    };
    Returns: Json;
  };
  cleanup_expired_rejected_card_requests: {
    Args: Record<string, never>;
    Returns: string[];
  };
  announce_app_update: {
    Args: { p_version: string };
    Returns: number;
  };
};

export type Database = {
  public: {
    Tables: MergeTables<DatabaseCoreTables, DatabaseSocialTables>;
    Views: Record<string, never>;
    Functions: DatabaseFunctions;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};