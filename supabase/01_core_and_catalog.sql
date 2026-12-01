CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS public.system_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  catalog_version INTEGER NOT NULL DEFAULT 1,
  pack_cap INTEGER NOT NULL DEFAULT 10,
  pack_regen_seconds INTEGER NOT NULL DEFAULT 600,
  maintenance_mode BOOLEAN NOT NULL DEFAULT false,
  shop_enabled BOOLEAN NOT NULL DEFAULT false,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.profiles (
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
  banner_zoom INTEGER NOT NULL DEFAULT 100 CHECK (banner_zoom >= 100 AND banner_zoom <= 250),
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'helper', 'admin')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  bommel_coins INTEGER NOT NULL DEFAULT 0 CHECK (bommel_coins >= 0),
  packs_stored INTEGER NOT NULL DEFAULT 10 CHECK (packs_stored >= 0),
  last_pack_regen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  accepting_trades BOOLEAN NOT NULL DEFAULT true,
  trade_banned_until TIMESTAMPTZ,
  profile_edit_banned_until TIMESTAMPTZ,
  card_request_banned_until TIMESTAMPTZ,
  is_card_request_permanently_banned BOOLEAN NOT NULL DEFAULT false,
  bug_report_banned_until TIMESTAMPTZ,
  is_bug_report_permanently_banned BOOLEAN NOT NULL DEFAULT false,
  leaderboard_banned_until TIMESTAMPTZ,
  is_leaderboard_permanently_banned BOOLEAN NOT NULL DEFAULT false,
  game_banned_until TIMESTAMPTZ,
  is_permanently_banned BOOLEAN NOT NULL DEFAULT false,
  username_changed_at TIMESTAMPTZ,
  announce_rare_pulls BOOLEAN NOT NULL DEFAULT true,
  default_collection_layout TEXT NOT NULL DEFAULT 'compact' CHECK (default_collection_layout IN ('compact', 'large', 'list')),
  sound_enabled BOOLEAN NOT NULL DEFAULT true,
  sound_volume INTEGER NOT NULL DEFAULT 50 CHECK (sound_volume >= 0 AND sound_volume <= 100),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  pinned_badge_family TEXT,
  login_streak INTEGER NOT NULL DEFAULT 0,
  longest_login_streak INTEGER NOT NULL DEFAULT 0,
  last_login_claim_date DATE,
  dismantled_total INTEGER NOT NULL DEFAULT 0,
  dry_streak_no_epic INTEGER NOT NULL DEFAULT 0,
  dry_streak_no_rare INTEGER NOT NULL DEFAULT 0,
  debug_mode_active BOOLEAN NOT NULL DEFAULT false,
  debug_unlimited_packs BOOLEAN NOT NULL DEFAULT false,
  is_invisible BOOLEAN NOT NULL DEFAULT false,
  is_leaderboard_invisible BOOLEAN NOT NULL DEFAULT false,
  has_unlocked_secret BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS card_request_banned_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS is_card_request_permanently_banned BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS bug_report_banned_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS is_bug_report_permanently_banned BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS has_unlocked_secret BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS public.rarities (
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
      'rainbow_animated',
      'solar_eclipse'
    )
  ),
  style_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.rarities ADD COLUMN IF NOT EXISTS is_secret BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.rarities DROP CONSTRAINT IF EXISTS rarities_border_effect_type_check;
ALTER TABLE public.rarities ADD CONSTRAINT rarities_border_effect_type_check
  CHECK (
    border_effect_type IN (
      'solid',
      'gradient_vertical',
      'metallic_shine',
      'lightning',
      'rainbow_animated',
      'solar_eclipse'
    )
  );

UPDATE public.rarities
SET border_effect_type = 'solar_eclipse',
    style_config = '{"badgeBg":"#0b0714","badgeText":"#e9d5ff","accent":"#a855f7"}'::jsonb,
    drop_rate = CASE WHEN drop_rate = 0.01500 THEN 0.02500 ELSE drop_rate END
WHERE slug = 'secret' OR COALESCE(is_secret, false) = true;

CREATE TABLE IF NOT EXISTS public.finish_variants (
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

CREATE TABLE IF NOT EXISTS public.pack_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name_de TEXT NOT NULL,
  name_en TEXT NOT NULL,
  cards_per_pack INTEGER NOT NULL DEFAULT 3 CHECK (cards_per_pack > 0),
  coin_price INTEGER NOT NULL DEFAULT 100 CHECK (coin_price >= 0),
  daily_purchase_limit INTEGER NOT NULL DEFAULT 10 CHECK (daily_purchase_limit > 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.card_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  label TEXT NOT NULL,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'staged' CHECK (status IN ('staged', 'published', 'reverted')),
  card_count INTEGER NOT NULL DEFAULT 0,
  published_at TIMESTAMPTZ,
  reverted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.cards (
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
  custom_drop_rate NUMERIC(10, 6) CHECK (custom_drop_rate IS NULL OR (custom_drop_rate >= 0 AND custom_drop_rate <= 100)),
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

CREATE UNIQUE INDEX IF NOT EXISTS idx_cards_active_rank ON public.cards(rank) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_cards_rarity_status ON public.cards(rarity_id, status);

DO $$
BEGIN
  ALTER TABLE public.profiles
    ADD CONSTRAINT fk_profiles_banner_card
    FOREIGN KEY (banner_card_id) REFERENCES public.cards(id) ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.card_rank_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  card_id UUID NOT NULL REFERENCES public.cards(id) ON DELETE CASCADE,
  old_rank INTEGER NOT NULL,
  new_rank INTEGER NOT NULL,
  changed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_card_rank_history_card_time ON public.card_rank_history(card_id, changed_at DESC);

CREATE TABLE IF NOT EXISTS public.user_cards (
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

CREATE INDEX IF NOT EXISTS idx_user_cards_user_card ON public.user_cards(user_id, card_id);
CREATE INDEX IF NOT EXISTS idx_user_cards_card_finish ON public.user_cards(card_id, finish_id);
CREATE INDEX IF NOT EXISTS idx_user_cards_user_obtained_desc ON public.user_cards(user_id, obtained_at DESC);

CREATE OR REPLACE FUNCTION public.mark_secret_unlocked_on_card()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.cards c
    JOIN public.rarities r ON r.id = c.rarity_id
    WHERE c.id = NEW.card_id
      AND COALESCE(r.is_secret, false) = true
  ) THEN
    UPDATE public.profiles
    SET has_unlocked_secret = true
    WHERE id = NEW.user_id
      AND NOT has_unlocked_secret;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_mark_secret_unlocked_on_card ON public.user_cards;
CREATE TRIGGER trg_mark_secret_unlocked_on_card
  AFTER INSERT OR UPDATE OF user_id ON public.user_cards
  FOR EACH ROW
  EXECUTE FUNCTION public.mark_secret_unlocked_on_card();

UPDATE public.profiles p
SET has_unlocked_secret = true
WHERE NOT COALESCE(p.has_unlocked_secret, false)
  AND EXISTS (
    SELECT 1
    FROM public.user_cards uc
    JOIN public.cards c ON c.id = uc.card_id
    JOIN public.rarities r ON r.id = c.rarity_id
    WHERE uc.user_id = p.id
      AND COALESCE(r.is_secret, false) = true
  );

CREATE TABLE IF NOT EXISTS public.user_stats (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  total_points NUMERIC(14, 2) NOT NULL DEFAULT 0,
  unique_cards INTEGER NOT NULL DEFAULT 0,
  total_cards INTEGER NOT NULL DEFAULT 0,
  finish_counts JSONB NOT NULL DEFAULT '{}'::jsonb,
  packs_opened INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_stats_total_points_desc ON public.user_stats(total_points DESC);

CREATE TABLE IF NOT EXISTS public.idempotency_keys (
  key UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rpc_name TEXT NOT NULL,
  response JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (key, user_id, rpc_name)
);

CREATE TABLE IF NOT EXISTS public.deleted_discord_cooldowns (
  discord_id TEXT PRIMARY KEY,
  blocked_until TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.is_approved_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND status = 'approved'
      AND is_permanently_banned = false
      AND (game_banned_until IS NULL OR game_banned_until <= now())
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND status = 'approved'
      AND role = 'admin'
      AND is_permanently_banned = false
      AND (game_banned_until IS NULL OR game_banned_until <= now())
  );
$$;

CREATE OR REPLACE FUNCTION public.assert_admin()
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL OR NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Admin privileges required';
  END IF;
  RETURN v_uid;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_helper_or_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND status = 'approved'
      AND role IN ('admin', 'helper')
      AND is_permanently_banned = false
      AND (game_banned_until IS NULL OR game_banned_until <= now())
  );
$$;

CREATE OR REPLACE FUNCTION public.assert_helper_or_admin()
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL OR NOT public.is_helper_or_admin() THEN
    RAISE EXCEPTION 'Helper or admin privileges required';
  END IF;
  RETURN v_uid;
END;
$$;

CREATE OR REPLACE FUNCTION public.bump_catalog_version()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_version INTEGER;
BEGIN
  UPDATE public.system_config
  SET catalog_version = catalog_version + 1,
      updated_at = now()
  WHERE id = 1
  RETURNING catalog_version INTO v_version;

  RETURN v_version;
END;
$$;

REVOKE ALL ON FUNCTION public.bump_catalog_version() FROM PUBLIC, anon, authenticated;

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

DROP TRIGGER IF EXISTS trg_card_rank_change ON public.cards;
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

DROP TRIGGER IF EXISTS trg_user_card_rank_obtained ON public.user_cards;
CREATE TRIGGER trg_user_card_rank_obtained
  BEFORE INSERT ON public.user_cards
  FOR EACH ROW
  EXECUTE FUNCTION public.set_user_card_rank_on_insert();

ALTER TABLE public.system_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rarities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finish_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pack_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.card_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.card_rank_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deleted_discord_cooldowns ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS system_config_read ON public.system_config;
CREATE POLICY system_config_read ON public.system_config
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_invisible BOOLEAN NOT NULL DEFAULT false;

DROP POLICY IF EXISTS profiles_read_own_or_approved ON public.profiles;
CREATE POLICY profiles_read_own_or_approved ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR public.is_admin_user()
    OR (public.is_approved_user() AND NOT COALESCE(is_invisible, false))
  );

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;

DROP POLICY IF EXISTS rarities_read ON public.rarities;
CREATE POLICY rarities_read ON public.rarities
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS finish_variants_read ON public.finish_variants;
CREATE POLICY finish_variants_read ON public.finish_variants
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS pack_types_read ON public.pack_types;
CREATE POLICY pack_types_read ON public.pack_types
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS card_batches_admin_read ON public.card_batches;
CREATE POLICY card_batches_admin_read ON public.card_batches
  FOR SELECT TO authenticated
  USING (public.is_admin_user());

DROP POLICY IF EXISTS cards_read_active ON public.cards;
CREATE POLICY cards_read_active ON public.cards
  FOR SELECT TO authenticated
  USING (
    (public.is_approved_user() AND status = 'active')
    OR public.is_admin_user()
  );

DROP POLICY IF EXISTS card_rank_history_read ON public.card_rank_history;
CREATE POLICY card_rank_history_read ON public.card_rank_history
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS user_cards_read ON public.user_cards;
CREATE POLICY user_cards_read ON public.user_cards
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS user_cards_update_favorite ON public.user_cards;

DROP POLICY IF EXISTS user_stats_read ON public.user_stats;
CREATE POLICY user_stats_read ON public.user_stats
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS idempotency_keys_read_own ON public.idempotency_keys;
CREATE POLICY idempotency_keys_read_own ON public.idempotency_keys
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

INSERT INTO storage.buckets (id, name, public)
VALUES ('card-images', 'card-images', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS card_images_approved_read ON storage.objects;
CREATE POLICY card_images_approved_read ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'card-images' AND (SELECT public.is_approved_user()));

DROP POLICY IF EXISTS card_images_admin_insert ON storage.objects;
CREATE POLICY card_images_admin_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'card-images'
    AND (
      (SELECT public.is_helper_or_admin())
      OR (
        (SELECT public.is_approved_user())
        AND (storage.foldername(name))[1] = 'card-requests'
        AND (storage.foldername(name))[2] = (SELECT auth.uid())::TEXT
      )
    )
  );

DROP POLICY IF EXISTS card_images_admin_update ON storage.objects;
CREATE POLICY card_images_admin_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'card-images' AND (SELECT public.is_admin_user()))
  WITH CHECK (bucket_id = 'card-images' AND (SELECT public.is_admin_user()));

DROP POLICY IF EXISTS card_images_admin_delete ON storage.objects;
CREATE POLICY card_images_admin_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'card-images' AND (SELECT public.is_helper_or_admin()));

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.system_config; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.rarities; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.finish_variants; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.pack_types; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.cards; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.card_batches; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.user_cards; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.user_stats; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE OR REPLACE FUNCTION public.has_undiscovered_secret_rarity()
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_has_secret_cards BOOLEAN := false;
  v_has_discovered BOOLEAN := false;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RETURN false;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.cards c
    JOIN public.rarities r ON r.id = c.rarity_id
    WHERE c.status = 'active'
      AND NOT c.is_hidden
      AND r.is_active
      AND COALESCE(r.is_secret, false)
  )
  INTO v_has_secret_cards;

  IF NOT v_has_secret_cards THEN
    RETURN false;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM public.cards c
    JOIN public.rarities r ON r.id = c.rarity_id
    WHERE c.status = 'active'
      AND NOT c.is_hidden
      AND r.is_active
      AND COALESCE(r.is_secret, false)
      AND c.first_discovered_at IS NOT NULL
  )
  INTO v_has_discovered;

  RETURN NOT v_has_discovered;
END;
$$;

GRANT EXECUTE ON FUNCTION public.has_undiscovered_secret_rarity() TO authenticated;
