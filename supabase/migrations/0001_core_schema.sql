CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE public.system_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  catalog_version INTEGER NOT NULL DEFAULT 1,
  pack_cap INTEGER NOT NULL DEFAULT 10,
  pack_regen_seconds INTEGER NOT NULL DEFAULT 600,
  maintenance_mode BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  discord_id TEXT UNIQUE,
  username TEXT NOT NULL,
  avatar_url TEXT,
  name_color TEXT,
  theme_color TEXT,
  name_gradient_to TEXT,
  name_glow BOOLEAN NOT NULL DEFAULT false,
  bio TEXT NOT NULL DEFAULT '' CHECK (char_length(bio) <= 250),
  banner_mode TEXT NOT NULL DEFAULT 'default' CHECK (banner_mode IN ('default', 'gradient', 'card')),
  banner_card_id UUID,
  banner_gradient_from TEXT,
  banner_gradient_to TEXT,
  banner_position_y INTEGER NOT NULL DEFAULT 50 CHECK (banner_position_y >= 0 AND banner_position_y <= 100),
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  bommel_coins INTEGER NOT NULL DEFAULT 0 CHECK (bommel_coins >= 0),
  packs_stored INTEGER NOT NULL DEFAULT 10 CHECK (packs_stored >= 0),
  last_pack_regen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  accepting_trades BOOLEAN NOT NULL DEFAULT true,
  trade_banned_until TIMESTAMPTZ,
  profile_edit_banned_until TIMESTAMPTZ,
  leaderboard_banned_until TIMESTAMPTZ,
  is_leaderboard_permanently_banned BOOLEAN NOT NULL DEFAULT false,
  game_banned_until TIMESTAMPTZ,
  is_permanently_banned BOOLEAN NOT NULL DEFAULT false,
  username_changed_at TIMESTAMPTZ,
  announce_rare_pulls BOOLEAN NOT NULL DEFAULT true,
  default_collection_layout TEXT NOT NULL DEFAULT 'compact' CHECK (default_collection_layout IN ('compact', 'large')),
  sound_enabled BOOLEAN NOT NULL DEFAULT true,
  sound_volume INTEGER NOT NULL DEFAULT 50 CHECK (sound_volume >= 0 AND sound_volume <= 100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.rarities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name_de TEXT NOT NULL,
  name_en TEXT NOT NULL,
  sort_order INTEGER NOT NULL,
  drop_rate NUMERIC(8, 5) NOT NULL CHECK (drop_rate >= 0),
  use_individual_card_weights BOOLEAN NOT NULL DEFAULT false,
  base_dismantle_coins INTEGER NOT NULL DEFAULT 1 CHECK (base_dismantle_coins >= 0),
  base_point_value INTEGER NOT NULL DEFAULT 5 CHECK (base_point_value >= 0),
  triggers_announcement BOOLEAN NOT NULL DEFAULT false,
  triggers_custom_reveal BOOLEAN NOT NULL DEFAULT false,
  allow_per_card_border_color BOOLEAN NOT NULL DEFAULT false,
  border_effect_type TEXT NOT NULL DEFAULT 'solid' CHECK (
    border_effect_type IN (
      'solid',
      'gradient_vertical',
      'metallic_shine',
      'lightning',
      'rainbow_animated'
    )
  ),
  style_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.finish_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name_de TEXT NOT NULL,
  name_en TEXT NOT NULL,
  tier_order INTEGER NOT NULL UNIQUE,
  upgrade_chance NUMERIC(6, 5) NOT NULL CHECK (upgrade_chance >= 0 AND upgrade_chance <= 1),
  point_multiplier NUMERIC(6, 2) NOT NULL DEFAULT 1 CHECK (point_multiplier > 0),
  dismantle_multiplier NUMERIC(6, 2) NOT NULL DEFAULT 1 CHECK (dismantle_multiplier > 0),
  badge_label_de TEXT,
  badge_label_en TEXT,
  badge_icon_url TEXT,
  effect_type TEXT NOT NULL DEFAULT 'none' CHECK (
    effect_type IN ('none', 'holo_rainbow', 'glitch', 'custom_gradient')
  ),
  style_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  show_in_stats BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.pack_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name_de TEXT NOT NULL,
  name_en TEXT NOT NULL,
  cards_per_pack INTEGER NOT NULL DEFAULT 3 CHECK (cards_per_pack > 0),
  coin_price INTEGER NOT NULL DEFAULT 100 CHECK (coin_price >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.card_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  label TEXT NOT NULL,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'staged' CHECK (status IN ('staged', 'published', 'reverted')),
  card_count INTEGER NOT NULL DEFAULT 0,
  published_at TIMESTAMPTZ,
  reverted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE public.cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  rank INTEGER NOT NULL CHECK (rank > 0),
  name TEXT NOT NULL,
  rarity_id UUID NOT NULL REFERENCES public.rarities(id) ON DELETE RESTRICT,
  source_user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  source_label TEXT,
  description TEXT,
  image_path TEXT NOT NULL,
  image_hash TEXT NOT NULL DEFAULT '',
  custom_drop_weight NUMERIC(10, 6),
  custom_dismantle_coins INTEGER CHECK (custom_dismantle_coins IS NULL OR custom_dismantle_coins >= 0),
  custom_point_value INTEGER CHECK (custom_point_value IS NULL OR custom_point_value >= 0),
  custom_border_color TEXT,
  is_hidden BOOLEAN NOT NULL DEFAULT false,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('staged', 'active', 'reverted')),
  batch_id UUID REFERENCES public.card_batches(id) ON DELETE SET NULL,
  set_id UUID,
  audio_path TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  mint_counter INTEGER NOT NULL DEFAULT 0 CHECK (mint_counter >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX idx_cards_active_rank ON public.cards(rank) WHERE status = 'active';
CREATE INDEX idx_cards_rarity_status ON public.cards(rarity_id, status);

ALTER TABLE public.profiles
  ADD CONSTRAINT fk_profiles_banner_card
  FOREIGN KEY (banner_card_id) REFERENCES public.cards(id) ON DELETE SET NULL;

CREATE TABLE public.card_rank_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  card_id UUID NOT NULL REFERENCES public.cards(id) ON DELETE CASCADE,
  old_rank INTEGER NOT NULL,
  new_rank INTEGER NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_card_rank_history_card_time ON public.card_rank_history(card_id, changed_at DESC);

CREATE TABLE public.user_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  card_id UUID NOT NULL REFERENCES public.cards(id) ON DELETE RESTRICT,
  finish_id UUID NOT NULL REFERENCES public.finish_variants(id) ON DELETE RESTRICT,
  mint_number INTEGER NOT NULL CHECK (mint_number > 0),
  rank_when_obtained INTEGER,
  original_owner_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  origin TEXT NOT NULL DEFAULT 'pack' CHECK (origin IN ('pack', 'admin', 'wonder_pick', 'fusion')),
  is_traded BOOLEAN NOT NULL DEFAULT false,
  is_favorite BOOLEAN NOT NULL DEFAULT false,
  obtained_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_user_cards_user_card ON public.user_cards(user_id, card_id);
CREATE INDEX idx_user_cards_card_finish ON public.user_cards(card_id, finish_id);
CREATE INDEX idx_user_cards_user_obtained_desc ON public.user_cards(user_id, obtained_at DESC);

CREATE TABLE public.user_stats (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  total_points NUMERIC(14, 2) NOT NULL DEFAULT 0,
  unique_cards INTEGER NOT NULL DEFAULT 0,
  total_cards INTEGER NOT NULL DEFAULT 0,
  finish_counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  packs_opened INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_user_stats_total_points_desc ON public.user_stats(total_points DESC);

CREATE TABLE public.idempotency_keys (
  key UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rpc_name TEXT NOT NULL,
  response JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (key, user_id, rpc_name)
);

CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title_key TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);

CREATE OR REPLACE FUNCTION public.log_card_rank_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.rank IS DISTINCT FROM NEW.rank
     AND OLD.rank < 900000
     AND NEW.rank < 900000
     AND NEW.status = 'active' THEN
    INSERT INTO public.card_rank_history (card_id, old_rank, new_rank)
    VALUES (NEW.id, OLD.rank, NEW.rank);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_card_rank_change
  AFTER UPDATE OF rank ON public.cards
  FOR EACH ROW
  EXECUTE FUNCTION public.log_card_rank_change();

CREATE OR REPLACE FUNCTION public.set_user_card_rank_on_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.rank_when_obtained IS NULL THEN
    SELECT rank INTO NEW.rank_when_obtained FROM public.cards WHERE id = NEW.card_id;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_user_card_rank_obtained
  BEFORE INSERT ON public.user_cards
  FOR EACH ROW
  EXECUTE FUNCTION public.set_user_card_rank_on_insert();