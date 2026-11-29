import type { Database } from "./database";

export type AppLanguage = "de" | "en";
export type RarityRecord = Database["public"]["Tables"]["rarities"]["Row"];
export type FinishVariantRecord = Database["public"]["Tables"]["finish_variants"]["Row"];
export type PackTypeRecord = Database["public"]["Tables"]["pack_types"]["Row"];
export type CardRecord = Database["public"]["Tables"]["cards"]["Row"];
export type ProfileRecord = Database["public"]["Tables"]["profiles"]["Row"];
export type UserCardRecord = Database["public"]["Tables"]["user_cards"]["Row"];
export type UserStatsRecord = Database["public"]["Tables"]["user_stats"]["Row"];
export type ShopItemRecord = Database["public"]["Tables"]["shop_items"]["Row"];
export type BugReportRecord = Database["public"]["Tables"]["bug_reports"]["Row"];
export type CardRequestRecord = Database["public"]["Tables"]["card_requests"]["Row"];

export interface CardRequestWithRequester extends CardRequestRecord {
  requester_username: string;
  requester_avatar_url: string | null;
}

export interface CatalogSnapshot {
  catalogVersion: number;
  rarities: RarityRecord[];
  finishes: FinishVariantRecord[];
  packTypes: PackTypeRecord[];
  cards: CardRecord[];
  sourceUsers?: Record<string, string>;
  source: "supabase";
}

export interface PackStatus {
  packs_stored: number;
  pack_cap: number;
  last_pack_regen_at: string;
  next_pack_in_seconds: number;
}

export interface PulledCardResult {
  user_card_id: string;
  card_id: string;
  rarity_id: string;
  finish_id: string;
  mint_number: number;
  obtained_at: string;
}

export interface OpenPacksResult extends PackStatus {
  pulls: PulledCardResult[];
}

export interface RarePullEntry {
  id: string;
  user_id: string;
  username: string;
  name_color: string | null;
  card_id: string;
  finish_id: string;
  rarity_id: string;
  mint_number: number;
  created_at: string;
}

export interface RecentTradeEntry {
  id: string;
  status: "accepted" | "declined" | "cancelled" | "reverted";
  sender_username: string;
  receiver_username: string;
  sender_card_count: number;
  receiver_card_count: number;
  sender_total_value: number;
  receiver_total_value: number;
  completed_at: string;
}

export interface DismantleResult {
  dismantled_count: number;
  coins_earned: number;
  new_balance: number;
  cancelled_trades: number;
}

export interface BuyPackResult extends PackStatus {
  new_balance: number;
  daily_bought?: number;
  daily_limit?: number;
  daily_remaining?: number;
  resets_at?: string;
}

export interface DailyPackShopStatus {
  pack_type_id: string;
  bought_today: number;
  daily_limit: number;
  remaining_today: number;
  resets_at: string;
}

export interface RedeemCodeResult {
  reward_coins: number;
  reward_packs: number;
  reward_card_id: string | null;
  new_balance: number;
}

export interface LeaderboardEntry {
  rank: number;
  profile: ProfileRecord;
  stats: UserStatsRecord;
}

export interface CardOwnerEntry {
  profile: ProfileRecord;
  totalCopies: number;
  finishCounts: Record<string, number>;
}

export interface TradeItemDetail {
  id: string;
  user_card_id: string | null;
  card_id: string;
  finish_id: string;
  owner_side: "sender" | "receiver";
  was_traded_before: boolean;
  snapshot_point_value: number;
}

export interface TradeDetail {
  id: string;
  sender_id: string;
  receiver_id: string;
  sender_username: string;
  sender_name_color: string | null;
  receiver_username: string;
  receiver_name_color: string | null;
  status: "pending" | "accepted" | "declined" | "cancelled" | "countered" | "reverted";
  decline_reason: string | null;
  cancel_reason: string | null;
  parent_trade_id: string | null;
  sender_total_value: number;
  receiver_total_value: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  items: TradeItemDetail[];
}

export interface AcceptTradeResult {
  trade_id: string;
  status: "accepted" | "cancelled";
  aborted: boolean;
  reason?: string;
  cancelled_other_trades?: number;
}

export interface FriendEntry {
  friendship_id: string;
  status: "pending" | "accepted" | "declined";
  direction: "incoming" | "outgoing" | "accepted";
  other_profile: ProfileRecord;
  created_at: string;
}

export interface CardBatchRecord {
  id: string;
  label: string;
  created_by: string | null;
  status: "staged" | "published" | "reverted";
  card_count: number;
  published_at: string | null;
  reverted_at: string | null;
  created_at: string;
}

export interface AdminAuditLogRecord {
  id: string;
  admin_id: string | null;
  admin_username?: string;
  action: string;
  target_type: string;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface PackHistoryEntry {
  id: string;
  user_id: string;
  username: string;
  pack_type_id: string;
  pack_count: number;
  pulled_count: number;
  created_at: string;
}

export interface RedeemCodeRecord {
  id: string;
  code: string;
  reward_coins: number;
  reward_packs: number;
  max_uses: number | null;
  current_uses: number;
  expires_at: string | null;
  is_active: boolean;
  created_at: string;
}

export interface StagedImportCard {
  tempId: string;
  name: string;
  folderName: string;
  rarityId: string;
  sourceLabel: string;
  description: string;
  customBorderColor: string;
  fitMode: "cover" | "blur-contain" | "solid-contain";
  autoBlurApplied: boolean;
  needsReview: boolean;
  previewUrl: string;
  webpBlob: Blob;
  imageHash: string;
  imageDHash?: string;
  fileName: string;
}

export interface TradeRevertResult {
  requires_confirmation: boolean;
  reverted: boolean;
  cards_returned?: number;
  warnings: Array<{ item_id: string; card_id: string; issue: string }>;
}

export interface CardRankHistoryRecord {
  id: string;
  card_id: string;
  old_rank: number;
  new_rank: number;
  changed_at: string;
}

export interface BlockedUserEntry {
  block_id: string;
  blocked_profile: ProfileRecord;
  created_at: string;
}

export interface WishlistItemRecord {
  id: string;
  user_id: string;
  card_id: string;
  finish_id: string | null;
  created_at: string;
}

export interface UserBadgeRecord {
  user_id: string;
  badge_key: string;
  earned_at: string;
  granted_by: string | null;
}

export interface BadgePercentageEntry {
  badge_key: string;
  earned_count: number;
  total_players: number;
  pct: number;
}

export interface UserBadgeProgress {
  total_active_cards: number;
  unique_cards: number;
  min_rank: number | null;
  top50_unique: number;
  max_dupes: number;
  best_self_pull_sort: number | null;
  holo_unique: number;
  bommel_unique: number;
  best_holo_sort: number | null;
  best_bommel_sort: number | null;
  packs_opened: number;
  trades_done: number;
  dry_streak_no_epic: number;
  dry_streak_no_rare: number;
  login_streak: number;
  dismantled_total: number;
}

export interface RarePullReactionRecord {
  id: string;
  pull_id: string;
  user_id: string;
  emoji: string;
  created_at: string;
  username?: string;
  avatar_url?: string | null;
}

export interface LoginStreakClaimResult {
  claimed_now: boolean;
  streak: number;
  longest_streak: number;
  cycle_day: number;
  reward_coins: number;
  reward_packs: number;
  last_claim_date: string | null;
  next_reset_at: string;
}

export type CollectionLayout = "compact" | "large" | "list";

export interface UserSessionSnapshotCard {
  id: string;
  card_id: string;
  finish_id: string;
  mint_number: number;
  rank_when_obtained: number | null;
  original_owner_id: string | null;
  origin: string;
  is_traded: boolean;
  is_favorite: boolean;
  obtained_at: string;
}

export interface UserSessionSnapshot {
  bommel_coins: number;
  packs_stored: number;
  last_pack_regen_at?: string;
  login_streak: number;
  longest_login_streak: number;
  last_login_claim_date?: string | null;
  dismantled_total: number;
  stats: {
    total_points: number;
    unique_cards: number;
    total_cards: number;
    finish_counts: Record<string, number>;
    packs_opened: number;
  };
  cards: UserSessionSnapshotCard[];
  badges: Array<{ badge_key: string; earned_at: string; granted_by: string | null }>;
}

export interface UserSessionRecord {
  id: string;
  user_id: string;
  started_at: string;
  last_active_at: string;
  ended_at: string | null;
  snapshot: UserSessionSnapshot;
  snapshot_at: string;
}

export interface ProfileRevertRestoredStats {
  total_points: number;
  unique_cards: number;
  total_cards: number;
  packs_opened: number;
  bommel_coins: number;
  packs_stored: number;
  login_streak: number;
  previous?: {
    total_points: number;
    unique_cards: number;
    total_cards: number;
    packs_opened: number;
    bommel_coins: number;
    packs_stored: number;
    login_streak: number;
  };
}

export interface ProfileRevertNoticeRecord {
  id: string;
  user_id: string;
  admin_id: string | null;
  session_id: string | null;
  reverted_to_at: string;
  reason: string | null;
  restored_stats: ProfileRevertRestoredStats;
  created_at: string;
  acknowledged_at: string | null;
}

export interface UserCosmeticRecord {
  id: string;
  user_id: string;
  shop_item_id: string;
  is_equipped: boolean;
  acquired_at: string;
}

export interface EconomyDashboardData {
  total_coins_in_circulation: number;
  average_coins: number;
  total_packs_opened: number;
  total_cards_owned: number;
  total_accepted_trades: number;
  total_players?: number;
  online_players?: number;
  total_active_players: number;
  unpulled_card_count: number;
  top_coin_holders: Array<{
    user_id: string;
    username: string;
    bommel_coins: number;
    packs_stored: number;
  }>;
  rarest_unpulled_cards: Array<{
    card_id: string;
    rank: number;
    name: string;
    rarity_id: string;
    rarity_slug: string;
    rarity_name_de: string;
    rarity_name_en: string;
    sort_order: number;
    drop_rate: number;
    custom_drop_rate: number | null;
  }>;
  most_traded_cards: Array<{
    card_id: string;
    rank: number;
    name: string;
    rarity_id: string;
    rarity_name_de: string;
    rarity_name_en: string;
    trade_count: number;
  }>;
  luckiest_users: Array<{
    user_id: string;
    username: string;
    packs_opened: number;
    holo_pulls: number;
    bommel_pulls: number;
    leg_plus_pulls: number;
    dry_streak_no_epic: number;
    value_per_pack: number;
    luck_score: number;
  }>;
  unluckiest_users: Array<{
    user_id: string;
    username: string;
    packs_opened: number;
    holo_pulls: number;
    bommel_pulls: number;
    leg_plus_pulls: number;
    dry_streak_no_epic: number;
    value_per_pack: number;
    luck_score: number;
  }>;
}