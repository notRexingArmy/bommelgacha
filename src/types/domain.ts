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

export interface CatalogSnapshot {
  catalogVersion: number;
  rarities: RarityRecord[];
  finishes: FinishVariantRecord[];
  packTypes: PackTypeRecord[];
  cards: CardRecord[];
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