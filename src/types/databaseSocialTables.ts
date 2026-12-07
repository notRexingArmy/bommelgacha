import type { Json, TableDef } from "./databaseCoreTables";

type IdempotencyKeysRow = {
  key: string;
  user_id: string;
  rpc_name: string;
  response: Json;
  created_at: string;
};

type NotificationsRow = {
  id: string;
  user_id: string;
  type: string;
  title_key: string;
  payload: Json;
  is_read: boolean;
  created_at: string;
};

type RarePullsFeedRow = {
  id: string;
  user_id: string;
  card_id: string;
  finish_id: string;
  rarity_id: string;
  mint_number: number;
  is_first_discovery?: boolean;
  created_at: string;
};

type TradesRow = {
  id: string;
  sender_id: string;
  receiver_id: string;
  status: "pending" | "accepted" | "declined" | "cancelled" | "countered" | "reverted";
  decline_reason: string | null;
  cancel_reason: string | null;
  parent_trade_id: string | null;
  sender_total_value: number;
  receiver_total_value: number;
  sender_coins: number;
  receiver_coins: number;
  completed_at: string | null;
  reverted_at: string | null;
  reverted_by: string | null;
  revert_reason: string | null;
  created_at: string;
  updated_at: string;
};

type TradeItemsRow = {
  id: string;
  trade_id: string;
  user_card_id: string | null;
  card_id: string;
  finish_id: string;
  owner_side: "sender" | "receiver";
  was_traded_before: boolean;
  snapshot_point_value: number;
  created_at: string;
};

type PackHistoryRow = {
  id: string;
  user_id: string;
  pack_type_id: string;
  pack_count: number;
  pulled_cards: Json;
  created_at: string;
};

type AdminAuditLogsRow = {
  id: string;
  admin_id: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  details: Json;
  created_at: string;
};

type RedeemCodesRow = {
  id: string;
  code: string;
  reward_coins: number;
  reward_packs: number;
  reward_card_id: string | null;
  reward_finish_id: string | null;
  max_uses: number | null;
  current_uses: number;
  expires_at: string | null;
  is_active: boolean;
  created_by: string | null;
  created_at: string;
};

type CodeRedemptionsRow = {
  id: string;
  code_id: string;
  user_id: string;
  redeemed_at: string;
};

type BugReportsRow = {
  id: string;
  user_id: string;
  title: string;
  description: string;
  status: "open" | "in_progress" | "resolved" | "closed" | "declined";
  admin_note: string | null;
  created_at: string;
  updated_at: string;
};

type FeatureRequestsRow = {
  id: string;
  user_id: string;
  category: string;
  title: string;
  description: string;
  status: "open" | "planned" | "in_progress" | "done" | "declined";
  admin_note: string | null;
  created_at: string;
  updated_at: string;
};

type FriendshipsRow = {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: "pending" | "accepted" | "declined";
  created_at: string;
  updated_at: string;
};

type ShopItemsRow = {
  id: string;
  slug: string;
  name_de: string;
  name_en: string;
  category: string;
  coin_price: number;
  asset_config: Json;
  rotation_start: string | null;
  rotation_end: string | null;
  is_active: boolean;
  created_at: string;
};

type UserCosmeticsRow = {
  id: string;
  user_id: string;
  shop_item_id: string;
  is_equipped: boolean;
  acquired_at: string;
};

type UserBlocksRow = {
  id: string;
  blocker_id: string;
  blocked_id: string;
  created_at: string;
};

type UserWishlistsRow = {
  id: string;
  user_id: string;
  card_id: string;
  finish_id: string | null;
  created_at: string;
};

type UserBadgesRow = {
  user_id: string;
  badge_key: string;
  earned_at: string;
  granted_by: string | null;
};

type CustomBadgesRow = {
  id: string;
  label_de: string;
  label_en: string;
  shape: string;
  icon: string;
  metric_type: string;
  tiers: Json;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

type RarePullReactionsRow = {
  id: string;
  pull_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
};

type UserSessionsRow = {
  id: string;
  user_id: string;
  started_at: string;
  last_active_at: string;
  ended_at: string | null;
  snapshot: Json;
  snapshot_at: string;
};

type ProfileRevertNoticesRow = {
  id: string;
  user_id: string;
  admin_id: string | null;
  session_id: string | null;
  reverted_to_at: string;
  reason: string | null;
  restored_stats: Json;
  created_at: string;
  acknowledged_at: string | null;
};

type AdminDebugStatesRow = {
  user_id: string;
  started_at: string;
  snapshot: Json;
};

export type DatabaseSocialTables = {
  idempotency_keys: TableDef<IdempotencyKeysRow, Partial<IdempotencyKeysRow> & { key: string; user_id: string; rpc_name: string; response: Json }>;
  notifications: TableDef<NotificationsRow, Partial<NotificationsRow> & { user_id: string; type: string; title_key: string }>;
  rare_pulls_feed: TableDef<RarePullsFeedRow, Partial<RarePullsFeedRow> & { user_id: string; card_id: string; finish_id: string; rarity_id: string; mint_number: number }>;
  trades: TableDef<TradesRow, Partial<TradesRow> & { sender_id: string; receiver_id: string }>;
  trade_items: TableDef<TradeItemsRow, Partial<TradeItemsRow> & { trade_id: string; card_id: string; finish_id: string; owner_side: "sender" | "receiver" }>;
  pack_history: TableDef<PackHistoryRow, Partial<PackHistoryRow> & { user_id: string; pack_type_id: string }>;
  admin_audit_logs: TableDef<AdminAuditLogsRow, Partial<AdminAuditLogsRow> & { action: string; target_type: string }>;
  redeem_codes: TableDef<RedeemCodesRow, Partial<RedeemCodesRow> & { code: string }>;
  code_redemptions: TableDef<CodeRedemptionsRow, Partial<CodeRedemptionsRow> & { code_id: string; user_id: string }>;
  bug_reports: TableDef<BugReportsRow, Partial<BugReportsRow> & { user_id: string; title: string; description: string }>;
  feature_requests: TableDef<FeatureRequestsRow, Partial<FeatureRequestsRow> & { user_id: string; title: string; description: string }>;
  friendships: TableDef<FriendshipsRow, Partial<FriendshipsRow> & { requester_id: string; addressee_id: string }>;
  shop_items: TableDef<ShopItemsRow, Partial<ShopItemsRow> & { slug: string; name_de: string; name_en: string; category: string; coin_price: number }>;
  user_cosmetics: TableDef<UserCosmeticsRow, Partial<UserCosmeticsRow> & { user_id: string; shop_item_id: string }>;
  user_blocks: TableDef<UserBlocksRow, Partial<UserBlocksRow> & { blocker_id: string; blocked_id: string }>;
  user_wishlists: TableDef<UserWishlistsRow, Partial<UserWishlistsRow> & { user_id: string; card_id: string }>;
  user_badges: TableDef<UserBadgesRow, Partial<UserBadgesRow> & { user_id: string; badge_key: string }>;
  custom_badges: TableDef<CustomBadgesRow, Partial<CustomBadgesRow> & { id: string; label_de: string; label_en: string }>;
  rare_pull_reactions: TableDef<RarePullReactionsRow, Partial<RarePullReactionsRow> & { pull_id: string; user_id: string; emoji: string }>;
  user_sessions: TableDef<UserSessionsRow, Partial<UserSessionsRow> & { user_id: string }>;
  profile_revert_notices: TableDef<ProfileRevertNoticesRow, Partial<ProfileRevertNoticesRow> & { user_id: string; reverted_to_at: string }>;
  admin_debug_states: TableDef<AdminDebugStatesRow, Partial<AdminDebugStatesRow> & { user_id: string }>;
};
