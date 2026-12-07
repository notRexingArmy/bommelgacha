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
export type FeatureRequestRecord = Database["public"]["Tables"]["feature_requests"]["Row"];
export type CardRequestRecord = Database["public"]["Tables"]["card_requests"]["Row"];

export type CardEventPullMode = "event_pack_only" | "classic_and_event" | "classic_only";

export interface CardEventRecord {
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
  pull_mode: CardEventPullMode;
  event_pack_price: number;
  event_pack_limit: number;
  event_pack_cooldown_hours: number;
  event_pack_guaranteed_event_cards: number;
  drop_weight_multiplier: number;
  banner_image_url: string | null;
  pack_skin_image_url: string | null;
  metadata: Record<string, unknown>;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
  card_ids?: string[];
  card_count?: number;
}

export interface CardSetRecord {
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
  bonus_points: number;
  achiever_count?: number;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CardSetAchieverRecord {
  user_id: string;
  username: string;
  avatar_url: string | null;
  name_color: string | null;
  completed_at: string;
}

export interface UserCompletedSetRecord {
  user_id: string;
  set_id: string;
  bonus_points: number;
  completed_at: string;
  slug: string;
  name_de: string;
  name_en: string;
  rarity_id: string | null;
  accent_color: string;
  card_ids: string[];
}

export interface CardRequestWithRequester extends CardRequestRecord {
  requester_username: string;
  requester_avatar_url: string | null;
}

export type CustomBadgeMetricType =
  | "manual"
  | "unique_cards"
  | "packs_opened"
  | "trades_done"
  | "holo_unique"
  | "bommel_unique"
  | "login_streak"
  | "dismantled_total"
  | "max_dupes"
  | "top50_unique"
  | "dry_streak_no_epic"
  | "dry_streak_no_rare"
  | "best_rank"
  | "best_self_pull_sort"
  | "best_holo_sort"
  | "best_bommel_sort";

export type BadgeMetal =
  | "iron"
  | "copper"
  | "bronze"
  | "brass"
  | "silver"
  | "steel"
  | "platinum"
  | "pearl"
  | "amber"
  | "gold"
  | "sunset"
  | "rose"
  | "crimson"
  | "ruby"
  | "magenta"
  | "amethyst"
  | "indigo"
  | "sapphire"
  | "cobalt"
  | "cyan"
  | "teal"
  | "jade"
  | "emerald"
  | "lime"
  | "obsidian"
  | "prismatic"
  | "aurora";

export interface CustomBadgeTier {
  tier: number;
  key?: string;
  name_de: string;
  name_en: string;
  description_de: string;
  description_en: string;
  metal: BadgeMetal;
  pill?: string | null;
  target?: number | null;
}

export interface CustomBadgeRecord {
  id: string;
  label_de: string;
  label_en: string;
  shape: string;
  icon: string;
  metric_type: CustomBadgeMetricType;
  tiers: CustomBadgeTier[];
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface CatalogSnapshot {
  catalogVersion: number;
  maxExtraPacks?: number;
  tradeMinValueRatio?: number;
  rarities: RarityRecord[];
  finishes: FinishVariantRecord[];
  packTypes: PackTypeRecord[];
  cards: CardRecord[];
  customBadges?: CustomBadgeRecord[];
  sourceUsers?: Record<string, string>;
  hasUndiscoveredSecret?: boolean;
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
  rank_when_obtained?: number | null;
  obtained_at: string;
  auto_dismantled?: boolean;
  auto_dismantle_coins?: number;
  is_first_discovery?: boolean;
}

export interface PendingPackChoice {
  choice_id: string;
  rarity_id: string;
  finish_id: string;
  option_card_ids: string[];
  is_local_preview?: boolean;
}

export interface ResolvePackChoiceResult {
  pull: PulledCardResult;
  stats?: UserStatsRecord;
}

export interface OpenPacksResult extends PackStatus {
  pulls: PulledCardResult[];
  auto_dismantled_count?: number;
  auto_dismantled_coins?: number;
  new_bommel_coins?: number;
  announced?: boolean;
  pending_announcement_id?: string | null;
  pending_choices?: PendingPackChoice[];
  stats?: UserStatsRecord;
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
  is_first_discovery?: boolean;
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
  cooldown_hours?: number;
  resets_at?: string;
}

export interface DailyPackShopStatus {
  pack_type_id: string;
  bought_today: number;
  daily_limit: number;
  remaining_today: number;
  cooldown_hours?: number;
  resets_at: string | null;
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
  topMints: Array<{ mint: number; finishSlug: string }>;
}

export interface CardCopyTradeEvent {
  tradeId: string;
  fromUserId: string;
  fromUsername: string;
  toUserId: string;
  toUsername: string;
  tradedAt: string;
}

export interface CardCopyHistory {
  userCardId: string;
  originalOwnerId: string | null;
  originalOwnerUsername: string | null;
  trades: CardCopyTradeEvent[];
}

export interface TradeItemDetail {
  id: string;
  user_card_id: string | null;
  card_id: string;
  finish_id: string;
  owner_side: "sender" | "receiver";
  was_traded_before: boolean;
  snapshot_point_value: number;
  mint_number?: number | null;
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
  sender_coins: number;
  receiver_coins: number;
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
  server_now?: string;
}

export interface FuseCardsResult {
  success: boolean;
  chance_pct: number;
  consumed_count: number;
  source_rarity_id: string;
  target_rarity_id: string;
  source_finish_id: string;
  salvage_coins: number;
  new_balance: number;
  result_card: {
    user_card_id: string;
    card_id: string;
    rarity_id: string;
    finish_id: string;
    mint_number: number;
    obtained_at: string;
    upgraded_finish: boolean;
  } | null;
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

export type ProfileSectionKey = "favorites" | "rarest" | "recent" | "wishlist";

export const DEFAULT_PROFILE_SECTION_ORDER: ProfileSectionKey[] = [
  "favorites",
  "rarest",
  "recent",
  "wishlist",
];

export interface EconomyOnlineUser {
  user_id: string;
  username: string;
  avatar_url: string | null;
  role: "admin" | "helper" | "user";
  name_color: string | null;
  last_seen_at: string | null;
}

export interface EconomyLuckUser {
  user_id: string;
  username: string;
  packs_opened: number;
  holo_pulls: number;
  bommel_pulls: number;
  leg_plus_pulls: number;
  mythical_plus_pulls?: number;
  legendary_pulls?: number;
  epic_pulls?: number;
  luck_points?: number;
  dry_streak_no_epic: number;
  value_per_pack: number;
  luck_score: number;
}

export interface EconomyDashboardData {
  total_coins_in_circulation: number;
  average_coins: number;
  total_packs_opened: number;
  total_cards_owned: number;
  total_accepted_trades: number;
  total_players?: number;
  online_players?: number;
  online_users_list?: EconomyOnlineUser[];
  total_active_players: number;
  unpulled_card_count: number;
  luck_avg_per_pack?: number;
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
  luckiest_users: EconomyLuckUser[];
  unluckiest_users: EconomyLuckUser[];
}

export interface WishlistTradeMatchItem {
  card_id: string;
  finish_id: string | null;
  count?: number;
  has_duplicate?: boolean;
  my_count?: number;
}

export interface WishlistTradeMatch {
  user_id: string;
  username: string;
  avatar_url: string | null;
  name_color: string | null;
  last_seen_at: string | null;
  is_friend: boolean;
  they_have_for_me: WishlistTradeMatchItem[];
  i_have_dupes_for_them: WishlistTradeMatchItem[];
  they_have_count: number;
  i_have_count: number;
  is_mutual: boolean;
}

export type RecapPeriodType = "weekly" | "monthly" | "yearly";
export type RecapScope = "user" | "global";

export interface RecapLuckiestPull {
  card_id: string;
  card_name: string;
  rank: number;
  image_path: string;
  rarity_id: string;
  rarity_slug: string;
  rarity_name_de: string;
  rarity_name_en: string;
  finish_id: string;
  finish_slug: string;
  finish_name_de: string;
  finish_name_en: string;
  mint_number: number;
  points: number;
  puller_user_id?: string;
  puller_username?: string;
}

export interface RecapMostTradedPerson {
  user_id: string;
  username: string;
  avatar_url: string | null;
  name_color: string | null;
  trade_count: number;
}

export interface RecapTopCollector {
  user_id: string;
  username: string;
  avatar_url: string | null;
  name_color: string | null;
  packs_opened: number;
}

export interface RecapStatsPayload {
  packs_opened: number;
  cards_pulled: number;
  holo_pulls: number;
  bommel_pulls: number;
  rare_plus_pulls: number;
  trades_completed: number;
  coins_earned: number;
  current_rank?: number | null;
  previous_rank?: number | null;
  rank_change?: number | null;
  active_players?: number;
  luckiest_pull: RecapLuckiestPull | null;
  most_traded_friend: RecapMostTradedPerson | null;
  top_collector?: RecapTopCollector | null;
}

export interface RecapWrappedResult {
  period_type: RecapPeriodType;
  period_key: string;
  scope: RecapScope;
  period_start: string;
  period_end: string;
  expires_at: string | null;
  is_completed: boolean;
  cached: boolean;
  stats: RecapStatsPayload;
}

export interface AvailableRecapsResult {
  latest_completed_key: string;
  latest_completed_start: string;
  latest_completed_end: string;
  saved_periods: Array<{
    period_key: string;
    period_start: string;
    period_end: string;
    expires_at: string | null;
  }>;
}

export interface QuestItem {
  key: string;
  period_type: "daily" | "weekly";
  title_de: string;
  title_en: string;
  progress: number;
  target: number;
  reward_coins: number;
  reward_packs: number;
  claimed: boolean;
}

export type QuestMetricKey =
  | "packs_opened"
  | "cards_pulled"
  | "rare_plus"
  | "epic_plus"
  | "leg_plus"
  | "myth_plus"
  | "holo_cards"
  | "special_cards"
  | "trades_completed"
  | "coins_earned"
  | "fusions_done"
  | "fuse_rare_plus"
  | "fuse_thumb_plus";

export interface AdminQuestRewardItem {
  key: string;
  period_type: "daily" | "weekly";
  title_de: string;
  title_en: string;
  metric?: QuestMetricKey;
  target?: number;
  default_coins: number;
  default_packs: number;
  reward_coins: number;
  reward_packs: number;
  is_custom?: boolean;
  is_disabled?: boolean;
  always_active?: boolean;
}

export interface UpsertCustomQuestInput {
  key?: string;
  period_type: "daily" | "weekly";
  metric: QuestMetricKey;
  target: number;
  title_de: string;
  title_en: string;
  reward_coins: number;
  reward_packs: number;
  always_active: boolean;
}

export interface MyQuestsResult {
  daily_key: string;
  weekly_key: string;
  daily_resets_at: string;
  weekly_resets_at: string;
  claimable_count: number;
  daily: QuestItem[];
  weekly: QuestItem[];
}

export interface ClaimQuestResult {
  quest_key: string;
  reward_coins: number;
  reward_packs: number;
  new_balance: number;
  packs_stored: number;
}

export type LiveEventAccent = "amber" | "fuchsia" | "cyan" | "emerald" | "rose";

export interface LiveEventRecord {
  id: string;
  title_de: string;
  title_en: string;
  description_de: string;
  description_en: string;
  accent_color: LiveEventAccent;
  holo_multiplier: number;
  bommel_multiplier: number;
  dismantle_multiplier: number;
  pack_regen_multiplier: number;
  boost_rarity_id?: string | null;
  boost_rarity_multiplier?: number;
  is_auto_triggered?: boolean;
  is_local_debug?: boolean;
  starts_at: string;
  ends_at: string;
  is_active?: boolean;
}

export interface DebugLocalEventConfig {
  title_de: string;
  title_en: string;
  description_de: string;
  description_en: string;
  accent_color: LiveEventAccent;
  holo_multiplier: number;
  bommel_multiplier: number;
  dismantle_multiplier: number;
  pack_regen_multiplier: number;
  boost_rarity_id?: string | null;
  boost_rarity_multiplier?: number;
  duration_minutes: number;
  starts_at: string;
  ends_at: string;
}

export interface DiscordWebhookConfig {
  id: number;
  webhook_url: string;
  enabled: boolean;
  min_rarity_sort: number;
  include_first_discovery: boolean;
  include_bommel_finish: boolean;
  include_live_events?: boolean;
  events_webhook_url?: string;
  updated_at: string;
}

export interface AutoEventConfig {
  enabled: boolean;
  interval_hours: number;
  duration_minutes: number;
  next_trigger_at: string | null;
  last_triggered_at: string | null;
  last_event_id: string | null;
  triggered?: boolean;
}

export interface BountyOfferedCardSnapshot {
  user_card_id: string;
  card_id: string;
  finish_id: string;
  mint_number: number;
}

export interface BountyRecord {
  id: string;
  poster_id: string;
  poster_username: string;
  poster_avatar_url: string | null;
  poster_name_color: string | null;
  wanted_card_id: string;
  wanted_finish_id: string | null;
  reward_coins: number;
  offered_user_card_ids: string[];
  offered_cards_snapshot: BountyOfferedCardSnapshot[];
  note: string | null;
  status: "open" | "fulfilled" | "cancelled" | "expired";
  fulfilled_by: string | null;
  fulfiller_username: string | null;
  fulfilled_at: string | null;
  expires_at: string;
  created_at: string;
}

export interface ClaimAllQuestsResult {
  claimed_count: number;
  reward_coins: number;
  reward_packs: number;
  new_balance: number;
  packs_stored: number;
}

export interface AdminMintCheckIssue {
  card_id: string;
  card_name: string;
  card_rank: number;
  current_counter: number;
  actual_copies: number;
  copies_to_shift: number;
}

export interface AdminMintCheckResult {
  applied: boolean;
  total_cards_checked: number;
  cards_with_issues: number;
  copies_needing_shift: number;
  counters_out_of_sync: number;
  cards_fixed: number;
  sample_issues: AdminMintCheckIssue[];
}

