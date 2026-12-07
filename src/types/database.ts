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
  flush_pack_announcements: {
    Args: { p_announcement_id?: string | null };
    Returns: number;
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
      p_sender_coins?: number;
      p_receiver_coins?: number;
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
      p_section_order?: string[];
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
      p_is_secret?: boolean;
      p_choice_enabled?: boolean;
      p_choice_chance?: number;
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
  admin_upsert_custom_badge: {
    Args: { p_badge: Json; p_evaluate_all?: boolean };
    Returns: Json;
  };
  admin_delete_custom_badge: {
    Args: { p_badge_id: string; p_remove_earned?: boolean };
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
    Args: { p_unlimited_packs?: boolean; p_unlimited_coins?: boolean; p_unlock_all_shop?: boolean };
    Returns: Json;
  };
  admin_set_debug_local_event: {
    Args: { p_event?: Json | null };
    Returns: Json;
  };
  admin_update_pack_shop_config: {
    Args: {
      p_pack_type_id: string;
      p_daily_purchase_limit: number;
      p_purchase_cooldown_hours: number;
      p_coin_price?: number | null;
    };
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
  toggle_card_lock: {
    Args: { p_user_card_id: string; p_is_locked: boolean };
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
  admin_update_feature_request: {
    Args: {
      p_request_id: string;
      p_status: string;
      p_admin_note?: string | null;
    };
    Returns: undefined;
  };
  dismiss_my_card_request: {
    Args: { p_request_id: string };
    Returns: undefined;
  };
  dismiss_all_my_reviewed_card_requests: {
    Args: Record<string, never>;
    Returns: number;
  };
  fuse_cards: {
    Args: {
      p_user_card_ids: string[];
      p_idempotency_key: string;
    };
    Returns: Json;
  };
  update_auto_dismantle_settings: {
    Args: {
      p_enabled: boolean;
      p_keep_count: number;
      p_max_rarity_sort?: number;
    };
    Returns: Json;
  };
  run_auto_dismantle_now: {
    Args: {
      p_idempotency_key: string;
    };
    Returns: Json;
  };
  get_wishlist_trade_matches: {
    Args: Record<string, never>;
    Returns: Json;
  };
  get_recap_wrapped: {
    Args: {
      p_period_type: string;
      p_period_key?: string | null;
      p_scope?: string;
      p_live_current?: boolean;
    };
    Returns: Json;
  };
  list_available_recaps: {
    Args: {
      p_period_type: string;
      p_scope?: string;
    };
    Returns: Json;
  };
  get_globally_collected_card_ids: {
    Args: { p_finish_id?: string | null };
    Returns: string[];
  };
  save_scanned_card_dhashes: {
    Args: {
      p_hashes: Json;
    };
    Returns: number;
  };
  list_active_live_events: {
    Args: Record<string, never>;
    Returns: Json;
  };
  admin_list_live_events: {
    Args: Record<string, never>;
    Returns: Json;
  };
  admin_upsert_live_event: {
    Args: {
      p_id: string | null;
      p_title_de: string;
      p_title_en: string;
      p_description_de: string;
      p_description_en: string;
      p_accent_color: string;
      p_holo_multiplier: number;
      p_bommel_multiplier: number;
      p_dismantle_multiplier: number;
      p_pack_regen_multiplier: number;
      p_starts_at: string;
      p_ends_at: string;
      p_is_active: boolean;
      p_boost_rarity_id?: string | null;
      p_boost_rarity_multiplier?: number;
      p_is_auto?: boolean;
    };
    Returns: string;
  };
  admin_delete_live_event: {
    Args: { p_id: string };
    Returns: undefined;
  };
  admin_get_discord_webhook_config: {
    Args: Record<string, never>;
    Returns: Json;
  };
  admin_save_discord_webhook_config: {
    Args: {
      p_webhook_url: string;
      p_enabled: boolean;
      p_min_rarity_sort: number;
      p_include_first_discovery: boolean;
      p_include_bommel_finish: boolean;
      p_include_live_events?: boolean;
      p_events_webhook_url?: string;
    };
    Returns: Json;
  };
  get_auto_event_status: {
    Args: Record<string, never>;
    Returns: Json;
  };
  admin_save_auto_event_config: {
    Args: {
      p_enabled: boolean;
      p_interval_hours: number;
      p_duration_minutes: number;
    };
    Returns: Json;
  };
  admin_trigger_auto_event_now: {
    Args: Record<string, never>;
    Returns: Json;
  };
  admin_test_discord_webhook: {
    Args: { p_kind?: string };
    Returns: undefined;
  };
  get_my_pending_pack_choices: {
    Args: Record<string, never>;
    Returns: Json;
  };
  resolve_pack_choice: {
    Args: { p_choice_id: string; p_chosen_card_id: string };
    Returns: Json;
  };
  admin_set_leaderboard_invisible: {
    Args: { p_target_user_id: string; p_hidden: boolean };
    Returns: undefined;
  };
  get_my_quests: {
    Args: Record<string, never>;
    Returns: Json;
  };
  admin_get_quest_rewards: {
    Args: Record<string, never>;
    Returns: Json;
  };
  admin_save_quest_rewards: {
    Args: { p_overrides: Json };
    Returns: Json;
  };
  admin_upsert_custom_quest: {
    Args: { p_quest: Json };
    Returns: Json;
  };
  admin_delete_quest: {
    Args: { p_quest_key: string; p_restore?: boolean };
    Returns: Json;
  };
  has_undiscovered_secret_rarity: {
    Args: Record<string, never>;
    Returns: boolean;
  };
  claim_quest_reward: {
    Args: {
      p_period_type: string;
      p_quest_key: string;
    };
    Returns: Json;
  };
  claim_all_quest_rewards: {
    Args: { p_period_type?: string };
    Returns: Json;
  };
  admin_check_and_recompact_mints: {
    Args: { p_apply?: boolean };
    Returns: Json;
  };
  admin_update_system_rules: {
    Args: { p_max_extra_packs?: number | null; p_trade_min_value_ratio?: number | null };
    Returns: Json;
  };
  list_bounties: {
    Args: Record<string, never>;
    Returns: Json;
  };
  create_bounty: {
    Args: {
      p_wanted_card_id: string;
      p_wanted_finish_id?: string | null;
      p_reward_coins?: number;
      p_offered_user_card_ids?: string[];
      p_note?: string | null;
      p_idempotency_key?: string | null;
    };
    Returns: Json;
  };
  cancel_bounty: {
    Args: { p_bounty_id: string };
    Returns: Json;
  };
  fulfill_bounty: {
    Args: {
      p_bounty_id: string;
      p_user_card_id: string;
      p_idempotency_key: string;
    };
    Returns: Json;
  };
  admin_list_card_events: {
    Args: Record<string, never>;
    Returns: Json;
  };
  admin_upsert_card_event: {
    Args: { p_payload: Json };
    Returns: Json;
  };
  admin_assign_cards_to_event: {
    Args: {
      p_event_id: string;
      p_card_ids: string[];
      p_hide_while_inactive?: boolean;
    };
    Returns: Json;
  };
  admin_delete_card_event: {
    Args: { p_event_id: string };
    Returns: undefined;
  };
  list_card_sets: {
    Args: Record<string, never>;
    Returns: Json;
  };
  list_set_achievers: {
    Args: { p_set_id: string };
    Returns: Json;
  };
  list_user_completed_sets: {
    Args: { p_user_id: string };
    Returns: Json;
  };
  admin_upsert_card_set: {
    Args: { p_payload: Json };
    Returns: Json;
  };
  admin_delete_card_set: {
    Args: { p_set_id: string };
    Returns: undefined;
  };
  get_catalog_bundle: {
    Args: { p_cached_version?: number | null };
    Returns: Json;
  };
  get_rare_pulls_feed: {
    Args: { p_limit?: number };
    Returns: Json;
  };
  get_my_recent_trades: {
    Args: { p_limit?: number };
    Returns: Json;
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