CREATE TABLE IF NOT EXISTS public.pack_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  pack_type_id UUID NOT NULL REFERENCES public.pack_types(id) ON DELETE RESTRICT,
  pack_count INTEGER NOT NULL DEFAULT 1 CHECK (pack_count > 0),
  pulled_cards JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pack_history_user_created ON public.pack_history(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.redeem_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  reward_coins INTEGER NOT NULL DEFAULT 0 CHECK (reward_coins >= 0),
  reward_packs INTEGER NOT NULL DEFAULT 0 CHECK (reward_packs >= 0),
  reward_card_id UUID REFERENCES public.cards(id) ON DELETE SET NULL,
  reward_finish_id UUID REFERENCES public.finish_variants(id) ON DELETE SET NULL,
  max_uses INTEGER,
  current_uses INTEGER NOT NULL DEFAULT 0 CHECK (current_uses >= 0),
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.code_redemptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code_id UUID NOT NULL REFERENCES public.redeem_codes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  redeemed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (code_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.shop_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name_de TEXT NOT NULL,
  name_en TEXT NOT NULL,
  category TEXT NOT NULL,
  coin_price INTEGER NOT NULL CHECK (coin_price >= 0),
  asset_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  rotation_start TIMESTAMPTZ,
  rotation_end TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.user_cosmetics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  shop_item_id UUID NOT NULL REFERENCES public.shop_items(id) ON DELETE CASCADE,
  is_equipped BOOLEAN NOT NULL DEFAULT false,
  acquired_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, shop_item_id)
);

ALTER TABLE public.pack_types
  ADD COLUMN IF NOT EXISTS daily_purchase_limit INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS purchase_cooldown_hours INTEGER NOT NULL DEFAULT 24 CHECK (purchase_cooldown_hours >= 1 AND purchase_cooldown_hours <= 168);

ALTER TABLE public.pack_types
  ALTER COLUMN daily_purchase_limit SET DEFAULT 5;

ALTER TABLE public.system_config
  ADD COLUMN IF NOT EXISTS max_extra_packs INTEGER NOT NULL DEFAULT 20;

UPDATE public.pack_types
SET daily_purchase_limit = 5
WHERE slug = 'classic' AND daily_purchase_limit = 10;

CREATE TABLE IF NOT EXISTS public.user_daily_pack_purchases (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  pack_type_id UUID NOT NULL REFERENCES public.pack_types(id) ON DELETE CASCADE,
  purchase_date DATE NOT NULL,
  quantity_bought INTEGER NOT NULL DEFAULT 0 CHECK (quantity_bought >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, pack_type_id, purchase_date)
);

CREATE TABLE IF NOT EXISTS public.user_pack_shop_windows (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  pack_type_id UUID NOT NULL REFERENCES public.pack_types(id) ON DELETE CASCADE,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  quantity_bought INTEGER NOT NULL DEFAULT 0 CHECK (quantity_bought >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, pack_type_id)
);

CREATE OR REPLACE FUNCTION public.compute_lazy_packs(
  p_packs_stored INTEGER,
  p_last_regen_at TIMESTAMPTZ,
  p_now TIMESTAMPTZ DEFAULT now(),
  p_pack_cap INTEGER DEFAULT 10,
  p_regen_seconds INTEGER DEFAULT 600
)
RETURNS TABLE (
  packs_stored INTEGER,
  last_pack_regen_at TIMESTAMPTZ,
  next_pack_in_seconds INTEGER
)
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  v_elapsed INTEGER;
  v_gained INTEGER;
  v_total INTEGER;
BEGIN
  IF p_packs_stored >= p_pack_cap THEN
    RETURN QUERY SELECT p_packs_stored, p_now, 0;
    RETURN;
  END IF;

  v_elapsed := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (p_now - p_last_regen_at)))::INTEGER);
  v_gained := v_elapsed / p_regen_seconds;
  v_total := p_packs_stored + v_gained;

  IF v_total >= p_pack_cap THEN
    RETURN QUERY SELECT p_pack_cap, p_now, 0;
    RETURN;
  END IF;

  RETURN QUERY SELECT
    v_total,
    p_last_regen_at + make_interval(secs => v_gained * p_regen_seconds),
    p_regen_seconds - (v_elapsed % p_regen_seconds);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_pack_status()
RETURNS TABLE (
  packs_stored INTEGER,
  pack_cap INTEGER,
  last_pack_regen_at TIMESTAMPTZ,
  next_pack_in_seconds INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_profile public.profiles%ROWTYPE;
  v_cfg public.system_config%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_cfg FROM public.system_config WHERE id = 1;
  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;

  IF v_profile.role = 'admin' AND COALESCE(v_profile.debug_mode_active, false) AND COALESCE(v_profile.debug_unlimited_packs, false) THEN
    RETURN QUERY
    SELECT
      GREATEST(v_cfg.pack_cap, v_profile.packs_stored)::INTEGER,
      v_cfg.pack_cap,
      now(),
      0::INTEGER;
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    c.packs_stored,
    v_cfg.pack_cap,
    c.last_pack_regen_at,
    c.next_pack_in_seconds
  FROM public.compute_lazy_packs(
    v_profile.packs_stored,
    v_profile.last_pack_regen_at,
    now(),
    v_cfg.pack_cap,
    v_cfg.pack_regen_seconds
  ) c;
END;
$$;

CREATE TABLE IF NOT EXISTS public.card_sets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name_de TEXT NOT NULL,
  name_en TEXT NOT NULL,
  description_de TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  rarity_id UUID REFERENCES public.rarities(id) ON DELETE SET NULL,
  accent_color TEXT NOT NULL DEFAULT '#f59e0b',
  card_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.card_sets
  ADD COLUMN IF NOT EXISTS rarity_id UUID REFERENCES public.rarities(id) ON DELETE SET NULL;

ALTER TABLE public.user_stats
  ADD COLUMN IF NOT EXISTS set_bonus_points NUMERIC(14, 2) NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.user_completed_sets (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  set_id UUID NOT NULL REFERENCES public.card_sets(id) ON DELETE CASCADE,
  bonus_points NUMERIC(14, 2) NOT NULL DEFAULT 0,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, set_id)
);

CREATE INDEX IF NOT EXISTS idx_user_completed_sets_set_time
  ON public.user_completed_sets(set_id, completed_at ASC);

ALTER TABLE public.card_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_completed_sets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS card_sets_read ON public.card_sets;
CREATE POLICY card_sets_read ON public.card_sets
  FOR SELECT TO authenticated
  USING ((public.is_approved_user() AND is_active = true) OR public.is_admin_user());

DROP POLICY IF EXISTS card_sets_admin_write ON public.card_sets;
CREATE POLICY card_sets_admin_write ON public.card_sets
  FOR ALL TO authenticated
  USING (public.is_admin_user())
  WITH CHECK (public.is_admin_user());

DROP POLICY IF EXISTS user_completed_sets_read ON public.user_completed_sets;
CREATE POLICY user_completed_sets_read ON public.user_completed_sets
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

CREATE OR REPLACE FUNCTION public.recalculate_user_stats(p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total_points NUMERIC(14, 2);
  v_set_bonus NUMERIC(14, 2) := 0;
  v_unique_cards INTEGER;
  v_total_cards INTEGER;
  v_finish_counts JSONB;
  v_packs_opened INTEGER;
  v_owned_card_ids UUID[] := ARRAY[]::UUID[];
BEGIN
  WITH ranked_copies AS (
    SELECT
      uc.card_id,
      fv.slug AS finish_slug,
      (COALESCE(c.custom_point_value, r.base_point_value)::NUMERIC * fv.point_multiplier) AS raw_points,
      ROW_NUMBER() OVER (
        PARTITION BY uc.card_id
        ORDER BY fv.tier_order DESC, uc.obtained_at ASC, uc.id ASC
      ) AS copy_n
    FROM public.user_cards uc
    JOIN public.cards c ON c.id = uc.card_id AND c.status = 'active'
    JOIN public.rarities r ON r.id = c.rarity_id
    JOIN public.finish_variants fv ON fv.id = uc.finish_id
    WHERE uc.user_id = p_user_id
  ),
  agg AS (
    SELECT
      COALESCE(ROUND(SUM(raw_points / copy_n)), 0)::NUMERIC(14, 2) AS total_points,
      COUNT(DISTINCT card_id)::INTEGER AS unique_cards,
      COUNT(*)::INTEGER AS total_cards,
      COALESCE(array_agg(DISTINCT card_id), ARRAY[]::UUID[]) AS owned_card_ids
    FROM ranked_copies
  ),
  finishes AS (
    SELECT COALESCE(jsonb_object_agg(finish_slug, cnt), '{}'::jsonb) AS finish_counts
    FROM (
      SELECT finish_slug, COUNT(DISTINCT card_id)::INTEGER AS cnt
      FROM ranked_copies
      GROUP BY finish_slug
    ) s
  )
  SELECT a.total_points, a.unique_cards, a.total_cards, f.finish_counts, a.owned_card_ids
  INTO v_total_points, v_unique_cards, v_total_cards, v_finish_counts, v_owned_card_ids
  FROM agg a, finishes f;

  IF EXISTS (
    SELECT 1
    FROM public.card_sets cs
    WHERE cs.is_active = true
      AND COALESCE(array_length(cs.card_ids, 1), 0) > 0
  ) THEN
    DELETE FROM public.user_completed_sets ucs
    WHERE ucs.user_id = p_user_id
      AND NOT EXISTS (
        SELECT 1
        FROM public.card_sets cs
        WHERE cs.id = ucs.set_id
          AND cs.is_active = true
          AND COALESCE(array_length(cs.card_ids, 1), 0) > 0
          AND cs.card_ids <@ v_owned_card_ids
      );

    INSERT INTO public.user_completed_sets (user_id, set_id, bonus_points, completed_at)
    SELECT
      p_user_id,
      cs.id,
      COALESCE((
        SELECT ROUND(SUM(COALESCE(c.custom_point_value, r.base_point_value)::NUMERIC) / 4.0, 2)
        FROM public.cards c
        JOIN public.rarities r ON r.id = c.rarity_id
        WHERE c.id = ANY(cs.card_ids)
      ), 0)::NUMERIC(14, 2),
      now()
    FROM public.card_sets cs
    WHERE cs.is_active = true
      AND COALESCE(array_length(cs.card_ids, 1), 0) > 0
      AND cs.card_ids <@ v_owned_card_ids
    ON CONFLICT (user_id, set_id) DO UPDATE SET
      bonus_points = EXCLUDED.bonus_points;

    SELECT COALESCE(SUM(ucs.bonus_points), 0)::NUMERIC(14, 2)
    INTO v_set_bonus
    FROM public.user_completed_sets ucs
    WHERE ucs.user_id = p_user_id;
  ELSE
    DELETE FROM public.user_completed_sets WHERE user_id = p_user_id;
    v_set_bonus := 0;
  END IF;

  v_total_points := COALESCE(v_total_points, 0) + COALESCE(v_set_bonus, 0);

  SELECT COALESCE(SUM(pack_count), 0)::INTEGER
  INTO v_packs_opened
  FROM public.pack_history
  WHERE user_id = p_user_id;

  INSERT INTO public.user_stats (
    user_id, total_points, set_bonus_points, unique_cards, total_cards, finish_counts, packs_opened, updated_at
  )
  VALUES (
    p_user_id, v_total_points, v_set_bonus, v_unique_cards, v_total_cards, v_finish_counts, v_packs_opened, now()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    total_points = EXCLUDED.total_points,
    set_bonus_points = EXCLUDED.set_bonus_points,
    unique_cards = EXCLUDED.unique_cards,
    total_cards = EXCLUDED.total_cards,
    finish_counts = EXCLUDED.finish_counts,
    packs_opened = EXCLUDED.packs_opened,
    updated_at = now();
END;
$$;

REVOKE ALL ON FUNCTION public.recalculate_user_stats(UUID) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.toggle_card_favorite(
  p_user_card_id UUID,
  p_is_favorite BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  UPDATE public.user_cards
  SET is_favorite = COALESCE(p_is_favorite, false)
  WHERE id = p_user_card_id AND user_id = v_uid;
END;
$$;

CREATE OR REPLACE FUNCTION public.open_packs(
  p_pack_type_id UUID,
  p_pack_count INTEGER,
  p_idempotency_key UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_profile public.profiles%ROWTYPE;
  v_cfg public.system_config%ROWTYPE;
  v_pack_type public.pack_types%ROWTYPE;
  v_existing JSONB;
  v_lazy RECORD;
  v_new_packs INTEGER;
  v_new_regen_at TIMESTAMPTZ;
  v_pack_idx INTEGER;
  v_slot_idx INTEGER;
  v_fixed_total NUMERIC;
  v_total_rarity_weight NUMERIC;
  v_roll NUMERIC;
  v_acc NUMERIC;
  v_rarity public.rarities%ROWTYPE;
  v_total_card_weight NUMERIC;
  v_card public.cards%ROWTYPE;
  v_finish public.finish_variants%ROWTYPE;
  v_step_finish public.finish_variants%ROWTYPE;
  v_first_finish BOOLEAN;
  v_mint_number INTEGER;
  v_user_card_id UUID;
  v_pulled JSONB := '[]'::jsonb;
  v_after RECORD;
  v_response JSONB;
  v_pack_had_epic BOOLEAN;
  v_pack_had_rare BOOLEAN;
  v_dry_no_epic INTEGER;
  v_dry_no_rare INTEGER;
  v_hit_fixed BOOLEAN;
  v_unlimited_debug BOOLEAN := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid FOR UPDATE;

  IF NOT FOUND OR v_profile.status <> 'approved' OR v_profile.is_permanently_banned THEN
    RAISE EXCEPTION 'Account not permitted to open packs';
  END IF;

  IF v_profile.game_banned_until IS NOT NULL AND v_profile.game_banned_until > now() THEN
    RAISE EXCEPTION 'Account is currently banned';
  END IF;

  v_unlimited_debug := (
    v_profile.role = 'admin'
    AND COALESCE(v_profile.debug_mode_active, false)
    AND COALESCE(v_profile.debug_unlimited_packs, false)
  );

  SELECT response INTO v_existing
  FROM public.idempotency_keys
  WHERE key = p_idempotency_key AND user_id = v_uid AND rpc_name = 'open_packs';

  IF FOUND THEN
    RETURN v_existing;
  END IF;

  SELECT * INTO v_cfg FROM public.system_config WHERE id = 1;

  IF p_pack_count < 1 OR p_pack_count > GREATEST(v_cfg.pack_cap, v_profile.packs_stored) THEN
    RAISE EXCEPTION 'Invalid pack count';
  END IF;

  SELECT * INTO v_pack_type FROM public.pack_types WHERE id = p_pack_type_id AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid pack type';
  END IF;

  SELECT * INTO v_lazy
  FROM public.compute_lazy_packs(
    v_profile.packs_stored, v_profile.last_pack_regen_at, now(), v_cfg.pack_cap, v_cfg.pack_regen_seconds
  );

  IF v_unlimited_debug THEN
    v_new_packs := GREATEST(v_cfg.pack_cap, v_lazy.packs_stored);
    v_new_regen_at := now();
  ELSE
    IF v_lazy.packs_stored < p_pack_count THEN
      RAISE EXCEPTION 'Not enough packs available';
    END IF;
    v_new_packs := v_lazy.packs_stored - p_pack_count;
    v_new_regen_at := v_lazy.last_pack_regen_at;
  END IF;

  UPDATE public.profiles
  SET packs_stored = v_new_packs, last_pack_regen_at = v_new_regen_at, updated_at = now()
  WHERE id = v_uid;

  SELECT COALESCE(SUM(c.custom_drop_rate), 0) INTO v_fixed_total
  FROM public.cards c
  JOIN public.rarities r ON r.id = c.rarity_id AND r.is_active = true
  WHERE c.status = 'active' AND c.custom_drop_rate IS NOT NULL AND c.custom_drop_rate > 0;

  SELECT COALESCE(SUM(r.drop_rate), 0) INTO v_total_rarity_weight
  FROM public.rarities r
  WHERE r.is_active = true
    AND r.drop_rate > 0
    AND EXISTS (
      SELECT 1 FROM public.cards c
      WHERE c.rarity_id = r.id
        AND c.status = 'active'
        AND c.custom_drop_rate IS NULL
        AND COALESCE(c.custom_drop_weight, 1) > 0
    );

  IF v_fixed_total <= 0 AND v_total_rarity_weight <= 0 THEN
    RAISE EXCEPTION 'No active cards available in catalog';
  END IF;

  v_dry_no_epic := COALESCE(v_profile.dry_streak_no_epic, 0);
  v_dry_no_rare := COALESCE(v_profile.dry_streak_no_rare, 0);

  FOR v_pack_idx IN 1..p_pack_count LOOP
    v_pack_had_epic := false;
    v_pack_had_rare := false;

    FOR v_slot_idx IN 1..v_pack_type.cards_per_pack LOOP
      v_hit_fixed := false;

      IF v_fixed_total > 0 AND (v_total_rarity_weight <= 0 OR random() * GREATEST(100.0, v_fixed_total) <= v_fixed_total) THEN
        v_roll := random() * v_fixed_total;
        v_acc := 0;
        FOR v_card IN
          SELECT c.*
          FROM public.cards c
          JOIN public.rarities r ON r.id = c.rarity_id AND r.is_active = true
          WHERE c.status = 'active' AND c.custom_drop_rate IS NOT NULL AND c.custom_drop_rate > 0
          ORDER BY c.rank ASC
        LOOP
          v_acc := v_acc + v_card.custom_drop_rate;
          IF v_roll <= v_acc THEN
            v_hit_fixed := true;
            EXIT;
          END IF;
        END LOOP;
        IF v_hit_fixed THEN
          SELECT * INTO v_rarity FROM public.rarities WHERE id = v_card.rarity_id;
        END IF;
      END IF;

      IF NOT v_hit_fixed THEN
        v_roll := random() * v_total_rarity_weight;
        v_acc := 0;

        FOR v_rarity IN
          SELECT r.*
          FROM public.rarities r
          WHERE r.is_active = true
            AND r.drop_rate > 0
            AND EXISTS (
              SELECT 1 FROM public.cards c
              WHERE c.rarity_id = r.id
                AND c.status = 'active'
                AND c.custom_drop_rate IS NULL
                AND COALESCE(c.custom_drop_weight, 1) > 0
            )
          ORDER BY r.sort_order ASC
        LOOP
          v_acc := v_acc + v_rarity.drop_rate;
          IF v_roll <= v_acc THEN
            EXIT;
          END IF;
        END LOOP;

        SELECT COALESCE(SUM(COALESCE(c.custom_drop_weight, 1)), 0) INTO v_total_card_weight
        FROM public.cards c
        WHERE c.rarity_id = v_rarity.id
          AND c.status = 'active'
          AND c.custom_drop_rate IS NULL
          AND COALESCE(c.custom_drop_weight, 1) > 0;

        v_roll := random() * v_total_card_weight;
        v_acc := 0;

        FOR v_card IN
          SELECT c.* FROM public.cards c
          WHERE c.rarity_id = v_rarity.id
            AND c.status = 'active'
            AND c.custom_drop_rate IS NULL
            AND COALESCE(c.custom_drop_weight, 1) > 0
          ORDER BY c.rank ASC
        LOOP
          v_acc := v_acc + COALESCE(v_card.custom_drop_weight, 1);
          IF v_roll <= v_acc THEN
            EXIT;
          END IF;
        END LOOP;
      END IF;

      IF v_rarity.sort_order <= 6 THEN
        v_pack_had_epic := true;
      END IF;
      IF v_rarity.sort_order <= 7 THEN
        v_pack_had_rare := true;
      END IF;

      v_first_finish := true;
      FOR v_step_finish IN
        SELECT fv.* FROM public.finish_variants fv WHERE fv.is_active = true ORDER BY fv.tier_order ASC
      LOOP
        IF v_first_finish THEN
          v_finish := v_step_finish;
          v_first_finish := false;
        ELSIF random() < v_step_finish.upgrade_chance THEN
          v_finish := v_step_finish;
        ELSE
          EXIT;
        END IF;
      END LOOP;

      UPDATE public.cards
      SET mint_counter = mint_counter + 1
      WHERE id = v_card.id
      RETURNING mint_counter INTO v_mint_number;

      INSERT INTO public.user_cards (user_id, card_id, finish_id, mint_number, rank_when_obtained, original_owner_id, origin)
      VALUES (v_uid, v_card.id, v_finish.id, v_mint_number, v_card.rank, v_uid, 'pack')
      RETURNING id INTO v_user_card_id;

      IF v_rarity.triggers_announcement
         AND v_profile.announce_rare_pulls
         AND NOT COALESCE(v_profile.is_invisible, false) THEN
        INSERT INTO public.rare_pulls_feed (user_id, card_id, finish_id, rarity_id, mint_number)
        VALUES (v_uid, v_card.id, v_finish.id, v_rarity.id, v_mint_number);
      END IF;

      v_pulled := v_pulled || jsonb_build_object(
        'user_card_id', v_user_card_id,
        'card_id', v_card.id,
        'rarity_id', v_rarity.id,
        'finish_id', v_finish.id,
        'mint_number', v_mint_number,
        'obtained_at', now()
      );
    END LOOP;

    IF v_pack_had_epic THEN
      v_dry_no_epic := 0;
    ELSE
      v_dry_no_epic := v_dry_no_epic + 1;
    END IF;

    IF v_pack_had_rare THEN
      v_dry_no_rare := 0;
    ELSE
      v_dry_no_rare := v_dry_no_rare + 1;
    END IF;
  END LOOP;

  UPDATE public.profiles
  SET dry_streak_no_epic = v_dry_no_epic,
      dry_streak_no_rare = v_dry_no_rare,
      updated_at = now()
  WHERE id = v_uid;

  INSERT INTO public.pack_history (user_id, pack_type_id, pack_count, pulled_cards)
  VALUES (v_uid, v_pack_type.id, p_pack_count, v_pulled);

  PERFORM public.recalculate_user_stats(v_uid);
  PERFORM public.evaluate_user_badges(v_uid);

  SELECT * INTO v_after
  FROM public.compute_lazy_packs(
    v_new_packs, v_new_regen_at, now(), v_cfg.pack_cap, v_cfg.pack_regen_seconds
  );

  v_response := jsonb_build_object(
    'packs_stored', v_after.packs_stored,
    'pack_cap', v_cfg.pack_cap,
    'last_pack_regen_at', v_after.last_pack_regen_at,
    'next_pack_in_seconds', v_after.next_pack_in_seconds,
    'pulls', v_pulled
  );

  INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response)
  VALUES (p_idempotency_key, v_uid, 'open_packs', v_response);

  RETURN v_response;
END;
$$;

CREATE OR REPLACE FUNCTION public.dismantle_card(
  p_user_card_id UUID,
  p_idempotency_key UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_profile public.profiles%ROWTYPE;
  v_existing JSONB;
  v_uc public.user_cards%ROWTYPE;
  v_payout INTEGER;
  v_cancelled INTEGER;
  v_new_balance INTEGER;
  v_response JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND OR v_profile.status <> 'approved' OR v_profile.is_permanently_banned THEN
    RAISE EXCEPTION 'Account not permitted';
  END IF;
  IF v_profile.game_banned_until IS NOT NULL AND v_profile.game_banned_until > now() THEN
    RAISE EXCEPTION 'Account is currently banned';
  END IF;

  SELECT response INTO v_existing
  FROM public.idempotency_keys
  WHERE key = p_idempotency_key AND user_id = v_uid AND rpc_name = 'dismantle_card';
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  SELECT * INTO v_uc FROM public.user_cards WHERE id = p_user_card_id AND user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Card copy not found';
  END IF;
  IF v_uc.is_traded THEN
    RAISE EXCEPTION 'Traded cards cannot be dismantled';
  END IF;

  SELECT FLOOR(COALESCE(c.custom_dismantle_coins, r.base_dismantle_coins) * fv.dismantle_multiplier)::INTEGER
  INTO v_payout
  FROM public.cards c
  JOIN public.rarities r ON r.id = c.rarity_id
  JOIN public.finish_variants fv ON fv.id = v_uc.finish_id
  WHERE c.id = v_uc.card_id AND c.status = 'active';

  IF v_payout IS NULL THEN
    RAISE EXCEPTION 'Card is no longer active';
  END IF;

  v_cancelled := public.cancel_pending_trades_for_cards(ARRAY[p_user_card_id], 'card_dismantled');
  DELETE FROM public.user_cards WHERE id = p_user_card_id;

  UPDATE public.profiles
  SET bommel_coins = bommel_coins + v_payout,
      dismantled_total = dismantled_total + 1,
      updated_at = now()
  WHERE id = v_uid
  RETURNING bommel_coins INTO v_new_balance;

  PERFORM public.recalculate_user_stats(v_uid);
  PERFORM public.evaluate_user_badges(v_uid);

  v_response := jsonb_build_object(
    'dismantled_count', 1,
    'coins_earned', v_payout,
    'new_balance', v_new_balance,
    'cancelled_trades', v_cancelled
  );

  INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response)
  VALUES (p_idempotency_key, v_uid, 'dismantle_card', v_response);

  RETURN v_response;
END;
$$;

CREATE OR REPLACE FUNCTION public.bulk_dismantle_cards(
  p_rarity_ids UUID[],
  p_keep_count INTEGER,
  p_exclude_favorites BOOLEAN,
  p_exclude_special_finishes BOOLEAN,
  p_idempotency_key UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_profile public.profiles%ROWTYPE;
  v_existing JSONB;
  v_target_ids UUID[];
  v_total_coins INTEGER := 0;
  v_deleted_count INTEGER := 0;
  v_cancelled INTEGER := 0;
  v_new_balance INTEGER;
  v_response JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  IF p_keep_count < 0 THEN
    RAISE EXCEPTION 'Invalid keep count';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND OR v_profile.status <> 'approved' OR v_profile.is_permanently_banned THEN
    RAISE EXCEPTION 'Account not permitted';
  END IF;
  IF v_profile.game_banned_until IS NOT NULL AND v_profile.game_banned_until > now() THEN
    RAISE EXCEPTION 'Account is currently banned';
  END IF;

  SELECT response INTO v_existing
  FROM public.idempotency_keys
  WHERE key = p_idempotency_key AND user_id = v_uid AND rpc_name = 'bulk_dismantle_cards';
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  PERFORM 1 FROM public.user_cards WHERE user_id = v_uid ORDER BY id ASC FOR UPDATE;

  WITH ranked AS (
    SELECT
      uc.id,
      uc.is_traded,
      uc.is_favorite,
      c.rarity_id,
      fv.tier_order,
      FLOOR(COALESCE(c.custom_dismantle_coins, r.base_dismantle_coins) * fv.dismantle_multiplier)::INTEGER AS payout,
      ROW_NUMBER() OVER (
        PARTITION BY uc.card_id
        ORDER BY uc.is_favorite DESC, uc.is_traded DESC, fv.tier_order DESC, uc.obtained_at ASC, uc.id ASC
      ) AS copy_rank
    FROM public.user_cards uc
    JOIN public.cards c ON c.id = uc.card_id AND c.status = 'active'
    JOIN public.rarities r ON r.id = c.rarity_id
    JOIN public.finish_variants fv ON fv.id = uc.finish_id
    WHERE uc.user_id = v_uid
  ),
  eligible AS (
    SELECT id, payout
    FROM ranked
    WHERE copy_rank > p_keep_count
      AND rarity_id = ANY(p_rarity_ids)
      AND is_traded = false
      AND (NOT p_exclude_favorites OR is_favorite = false)
      AND (NOT p_exclude_special_finishes OR tier_order = 0)
  )
  SELECT
    COALESCE(array_agg(id ORDER BY id ASC), ARRAY[]::UUID[]),
    COALESCE(SUM(payout), 0)::INTEGER,
    COUNT(*)::INTEGER
  INTO v_target_ids, v_total_coins, v_deleted_count
  FROM eligible;

  IF v_deleted_count > 0 THEN
    v_cancelled := public.cancel_pending_trades_for_cards(v_target_ids, 'card_dismantled');
    DELETE FROM public.user_cards WHERE id = ANY(v_target_ids);

    UPDATE public.profiles
    SET bommel_coins = bommel_coins + v_total_coins,
        dismantled_total = dismantled_total + v_deleted_count,
        updated_at = now()
    WHERE id = v_uid
    RETURNING bommel_coins INTO v_new_balance;

    PERFORM public.recalculate_user_stats(v_uid);
    PERFORM public.evaluate_user_badges(v_uid);
  ELSE
    v_new_balance := v_profile.bommel_coins;
  END IF;

  v_response := jsonb_build_object(
    'dismantled_count', v_deleted_count,
    'coins_earned', v_total_coins,
    'new_balance', v_new_balance,
    'cancelled_trades', v_cancelled
  );

  INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response)
  VALUES (p_idempotency_key, v_uid, 'bulk_dismantle_cards', v_response);

  RETURN v_response;
END;
$$;

DROP FUNCTION IF EXISTS public.buy_pack(UUID, UUID);

CREATE OR REPLACE FUNCTION public.buy_pack(
  p_pack_type_id UUID,
  p_idempotency_key UUID,
  p_quantity INTEGER DEFAULT 1
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_profile public.profiles%ROWTYPE;
  v_cfg public.system_config%ROWTYPE;
  v_pack_type public.pack_types%ROWTYPE;
  v_existing JSONB;
  v_lazy RECORD;
  v_qty INTEGER := GREATEST(1, COALESCE(p_quantity, 1));
  v_now TIMESTAMPTZ := now();
  v_daily_limit INTEGER;
  v_cooldown_hours INTEGER;
  v_window_row public.user_pack_shop_windows%ROWTYPE;
  v_window_start TIMESTAMPTZ;
  v_bought_today INTEGER := 0;
  v_unlimited_coins BOOLEAN := false;
  v_total_cost INTEGER;
  v_new_packs INTEGER;
  v_new_regen_at TIMESTAMPTZ;
  v_new_balance INTEGER;
  v_after RECORD;
  v_response JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND OR v_profile.status <> 'approved' OR v_profile.is_permanently_banned THEN
    RAISE EXCEPTION 'Account not permitted';
  END IF;
  IF v_profile.game_banned_until IS NOT NULL AND v_profile.game_banned_until > now() THEN
    RAISE EXCEPTION 'Account is currently banned';
  END IF;

  SELECT response INTO v_existing
  FROM public.idempotency_keys
  WHERE key = p_idempotency_key AND user_id = v_uid AND rpc_name = 'buy_pack';
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  SELECT * INTO v_cfg FROM public.system_config WHERE id = 1;
  IF NOT COALESCE(v_cfg.shop_enabled, false)
     AND NOT (v_profile.role = 'admin' AND COALESCE(v_profile.debug_mode_active, false)) THEN
    RAISE EXCEPTION 'Shop is not enabled yet';
  END IF;
  SELECT * INTO v_pack_type FROM public.pack_types WHERE id = p_pack_type_id AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid pack type';
  END IF;

  v_unlimited_coins := (
    v_profile.role = 'admin'
    AND COALESCE(v_profile.debug_mode_active, false)
    AND COALESCE(v_profile.debug_unlimited_coins, false)
  );
  v_daily_limit := GREATEST(1, COALESCE(v_pack_type.daily_purchase_limit, 5));
  v_cooldown_hours := GREATEST(1, LEAST(168, COALESCE(v_pack_type.purchase_cooldown_hours, 24)));

  IF v_qty > v_cfg.pack_cap THEN
    RAISE EXCEPTION 'Quantity exceeds pack storage cap';
  END IF;

  SELECT * INTO v_window_row
  FROM public.user_pack_shop_windows
  WHERE user_id = v_uid AND pack_type_id = p_pack_type_id
  FOR UPDATE;

  IF FOUND AND (v_window_row.window_started_at + make_interval(hours => v_cooldown_hours)) > v_now THEN
    v_bought_today := v_window_row.quantity_bought;
    v_window_start := v_window_row.window_started_at;
  ELSE
    v_bought_today := 0;
    v_window_start := v_now;
  END IF;

  IF v_bought_today + v_qty > v_daily_limit THEN
    RAISE EXCEPTION 'Pack purchase limit reached (% / % per %h)', v_bought_today, v_daily_limit, v_cooldown_hours;
  END IF;

  SELECT * INTO v_lazy
  FROM public.compute_lazy_packs(
    v_profile.packs_stored, v_profile.last_pack_regen_at, v_now, v_cfg.pack_cap, v_cfg.pack_regen_seconds
  );

  IF v_lazy.packs_stored + v_qty > (v_cfg.pack_cap + COALESCE(v_cfg.max_extra_packs, 20)) THEN
    RAISE EXCEPTION 'Not enough pack storage space';
  END IF;

  v_total_cost := v_pack_type.coin_price * v_qty;
  IF NOT v_unlimited_coins AND v_profile.bommel_coins < v_total_cost THEN
    RAISE EXCEPTION 'Not enough BommelCoin';
  END IF;

  v_new_packs := v_lazy.packs_stored + v_qty;
  v_new_regen_at := CASE WHEN v_new_packs >= v_cfg.pack_cap THEN v_now ELSE v_lazy.last_pack_regen_at END;

  UPDATE public.profiles
  SET bommel_coins = CASE WHEN v_unlimited_coins THEN bommel_coins ELSE bommel_coins - v_total_cost END,
      packs_stored = v_new_packs,
      last_pack_regen_at = v_new_regen_at,
      updated_at = v_now
  WHERE id = v_uid
  RETURNING bommel_coins INTO v_new_balance;

  INSERT INTO public.user_pack_shop_windows (user_id, pack_type_id, window_started_at, quantity_bought, updated_at)
  VALUES (v_uid, p_pack_type_id, v_window_start, v_bought_today + v_qty, v_now)
  ON CONFLICT (user_id, pack_type_id)
  DO UPDATE SET
    window_started_at = EXCLUDED.window_started_at,
    quantity_bought = EXCLUDED.quantity_bought,
    updated_at = v_now;

  SELECT * INTO v_after
  FROM public.compute_lazy_packs(
    v_new_packs, v_new_regen_at, v_now, v_cfg.pack_cap, v_cfg.pack_regen_seconds
  );

  v_response := jsonb_build_object(
    'new_balance', v_new_balance,
    'packs_stored', v_after.packs_stored,
    'pack_cap', v_cfg.pack_cap,
    'last_pack_regen_at', v_after.last_pack_regen_at,
    'next_pack_in_seconds', v_after.next_pack_in_seconds,
    'daily_bought', v_bought_today + v_qty,
    'daily_limit', v_daily_limit,
    'daily_remaining', GREATEST(0, v_daily_limit - (v_bought_today + v_qty)),
    'cooldown_hours', v_cooldown_hours,
    'resets_at', v_window_start + make_interval(hours => v_cooldown_hours)
  );

  INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response)
  VALUES (p_idempotency_key, v_uid, 'buy_pack', v_response);

  RETURN v_response;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_daily_pack_shop_status()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_now TIMESTAMPTZ := now();
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  RETURN COALESCE(
    (
      SELECT jsonb_agg(
        jsonb_build_object(
          'pack_type_id', pt.id,
          'bought_today', CASE
            WHEN w.window_started_at IS NOT NULL
                 AND (w.window_started_at + make_interval(hours => GREATEST(1, LEAST(168, COALESCE(pt.purchase_cooldown_hours, 24))))) > v_now
            THEN w.quantity_bought
            ELSE 0
          END,
          'daily_limit', GREATEST(1, COALESCE(pt.daily_purchase_limit, 5)),
          'remaining_today', GREATEST(
            0,
            GREATEST(1, COALESCE(pt.daily_purchase_limit, 5)) - CASE
              WHEN w.window_started_at IS NOT NULL
                   AND (w.window_started_at + make_interval(hours => GREATEST(1, LEAST(168, COALESCE(pt.purchase_cooldown_hours, 24))))) > v_now
              THEN w.quantity_bought
              ELSE 0
            END
          ),
          'cooldown_hours', GREATEST(1, LEAST(168, COALESCE(pt.purchase_cooldown_hours, 24))),
          'resets_at', CASE
            WHEN w.window_started_at IS NOT NULL
                 AND (w.window_started_at + make_interval(hours => GREATEST(1, LEAST(168, COALESCE(pt.purchase_cooldown_hours, 24))))) > v_now
                 AND w.quantity_bought > 0
            THEN w.window_started_at + make_interval(hours => GREATEST(1, LEAST(168, COALESCE(pt.purchase_cooldown_hours, 24))))
            ELSE NULL
          END
        )
        ORDER BY pt.created_at ASC
      )
      FROM public.pack_types pt
      LEFT JOIN public.user_pack_shop_windows w
        ON w.pack_type_id = pt.id
       AND w.user_id = v_uid
      WHERE pt.is_active = true
    ),
    '[]'::jsonb
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.buy_cosmetic_item(
  p_shop_item_id UUID,
  p_idempotency_key UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_profile public.profiles%ROWTYPE;
  v_cfg public.system_config%ROWTYPE;
  v_item public.shop_items%ROWTYPE;
  v_existing JSONB;
  v_unlimited_coins BOOLEAN := false;
  v_new_balance INTEGER;
  v_response JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND OR v_profile.status <> 'approved' OR v_profile.is_permanently_banned THEN
    RAISE EXCEPTION 'Account not permitted';
  END IF;
  IF v_profile.game_banned_until IS NOT NULL AND v_profile.game_banned_until > now() THEN
    RAISE EXCEPTION 'Account is currently banned';
  END IF;

  SELECT * INTO v_cfg FROM public.system_config WHERE id = 1;
  IF NOT COALESCE(v_cfg.shop_enabled, false)
     AND NOT (v_profile.role = 'admin' AND COALESCE(v_profile.debug_mode_active, false)) THEN
    RAISE EXCEPTION 'Shop is not enabled yet';
  END IF;

  SELECT response INTO v_existing
  FROM public.idempotency_keys
  WHERE key = p_idempotency_key AND user_id = v_uid AND rpc_name = 'buy_cosmetic_item';
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  SELECT * INTO v_item FROM public.shop_items WHERE id = p_shop_item_id AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Shop item not found';
  END IF;

  IF v_item.rotation_start IS NOT NULL AND v_item.rotation_start > now() THEN
    RAISE EXCEPTION 'Item is not yet available';
  END IF;
  IF v_item.rotation_end IS NOT NULL AND v_item.rotation_end <= now() THEN
    RAISE EXCEPTION 'Item rotation has ended';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.user_cosmetics WHERE user_id = v_uid AND shop_item_id = p_shop_item_id
  ) THEN
    RAISE EXCEPTION 'You already own this cosmetic';
  END IF;

  v_unlimited_coins := (
    v_profile.role = 'admin'
    AND COALESCE(v_profile.debug_mode_active, false)
    AND COALESCE(v_profile.debug_unlimited_coins, false)
  );

  IF NOT v_unlimited_coins AND v_profile.bommel_coins < v_item.coin_price THEN
    RAISE EXCEPTION 'Not enough BommelCoin';
  END IF;

  UPDATE public.profiles
  SET bommel_coins = CASE WHEN v_unlimited_coins THEN bommel_coins ELSE bommel_coins - v_item.coin_price END,
      updated_at = now()
  WHERE id = v_uid
  RETURNING bommel_coins INTO v_new_balance;

  INSERT INTO public.user_cosmetics (user_id, shop_item_id, is_equipped)
  VALUES (v_uid, p_shop_item_id, false);

  v_response := jsonb_build_object(
    'shop_item_id', p_shop_item_id,
    'new_balance', v_new_balance
  );

  INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response)
  VALUES (p_idempotency_key, v_uid, 'buy_cosmetic_item', v_response);

  RETURN v_response;
END;
$$;

CREATE OR REPLACE FUNCTION public.equip_cosmetic_item(
  p_shop_item_id UUID,
  p_equip BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_profile public.profiles%ROWTYPE;
  v_cfg public.system_config%ROWTYPE;
  v_category TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_profile.status <> 'approved' OR v_profile.is_permanently_banned THEN
    RAISE EXCEPTION 'Account not permitted';
  END IF;

  SELECT * INTO v_cfg FROM public.system_config WHERE id = 1;
  IF NOT COALESCE(v_cfg.shop_enabled, false)
     AND NOT (v_profile.role = 'admin' AND COALESCE(v_profile.debug_mode_active, false)) THEN
    RAISE EXCEPTION 'Shop is not enabled yet';
  END IF;

  IF v_profile.role = 'admin'
     AND COALESCE(v_profile.debug_mode_active, false)
     AND COALESCE(v_profile.debug_unlock_all_shop, false) THEN
    IF EXISTS (SELECT 1 FROM public.shop_items WHERE id = p_shop_item_id AND is_active = true AND category <> 'title') THEN
      INSERT INTO public.user_cosmetics (user_id, shop_item_id, is_equipped)
      VALUES (v_uid, p_shop_item_id, false)
      ON CONFLICT (user_id, shop_item_id) DO NOTHING;
    END IF;
  END IF;

  SELECT si.category INTO v_category
  FROM public.user_cosmetics uc
  JOIN public.shop_items si ON si.id = uc.shop_item_id
  WHERE uc.user_id = v_uid AND uc.shop_item_id = p_shop_item_id;

  IF v_category IS NULL THEN
    RAISE EXCEPTION 'You do not own this cosmetic';
  END IF;

  IF COALESCE(p_equip, false) THEN
    UPDATE public.user_cosmetics uc
    SET is_equipped = false
    FROM public.shop_items si
    WHERE uc.shop_item_id = si.id
      AND uc.user_id = v_uid
      AND si.category = v_category
      AND uc.is_equipped = true;

    UPDATE public.user_cosmetics
    SET is_equipped = true
    WHERE user_id = v_uid AND shop_item_id = p_shop_item_id;
  ELSE
    UPDATE public.user_cosmetics
    SET is_equipped = false
    WHERE user_id = v_uid AND shop_item_id = p_shop_item_id;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.redeem_promo_code(
  p_code TEXT,
  p_idempotency_key UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_profile public.profiles%ROWTYPE;
  v_cfg public.system_config%ROWTYPE;
  v_code_row public.redeem_codes%ROWTYPE;
  v_existing JSONB;
  v_lazy RECORD;
  v_finish_id UUID;
  v_mint INTEGER;
  v_card_rank INTEGER;
  v_new_balance INTEGER;
  v_new_packs INTEGER;
  v_response JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND OR v_profile.status <> 'approved' OR v_profile.is_permanently_banned THEN
    RAISE EXCEPTION 'Account not permitted';
  END IF;
  IF v_profile.game_banned_until IS NOT NULL AND v_profile.game_banned_until > now() THEN
    RAISE EXCEPTION 'Account is currently banned';
  END IF;

  SELECT response INTO v_existing
  FROM public.idempotency_keys
  WHERE key = p_idempotency_key AND user_id = v_uid AND rpc_name = 'redeem_promo_code';
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  PERFORM public.enforce_rpc_rate_limit('redeem_code', 5, v_uid);

  SELECT * INTO v_code_row FROM public.redeem_codes WHERE upper(code) = upper(trim(p_code)) FOR UPDATE;
  IF NOT FOUND OR NOT v_code_row.is_active THEN
    RAISE EXCEPTION 'Invalid or inactive code';
  END IF;
  IF v_code_row.expires_at IS NOT NULL AND v_code_row.expires_at <= now() THEN
    RAISE EXCEPTION 'Code has expired';
  END IF;
  IF v_code_row.max_uses IS NOT NULL AND v_code_row.current_uses >= v_code_row.max_uses THEN
    RAISE EXCEPTION 'Code usage limit reached';
  END IF;
  IF EXISTS (SELECT 1 FROM public.code_redemptions WHERE code_id = v_code_row.id AND user_id = v_uid) THEN
    RAISE EXCEPTION 'Code already redeemed';
  END IF;

  SELECT * INTO v_cfg FROM public.system_config WHERE id = 1;
  SELECT * INTO v_lazy
  FROM public.compute_lazy_packs(
    v_profile.packs_stored, v_profile.last_pack_regen_at, now(), v_cfg.pack_cap, v_cfg.pack_regen_seconds
  );

  v_new_packs := LEAST(v_cfg.pack_cap + COALESCE(v_cfg.max_extra_packs, 20), v_lazy.packs_stored + v_code_row.reward_packs);

  UPDATE public.profiles
  SET bommel_coins = bommel_coins + v_code_row.reward_coins,
      packs_stored = v_new_packs,
      last_pack_regen_at = CASE WHEN v_new_packs >= v_cfg.pack_cap THEN now() ELSE v_lazy.last_pack_regen_at END,
      updated_at = now()
  WHERE id = v_uid
  RETURNING bommel_coins INTO v_new_balance;

  IF v_code_row.reward_card_id IS NOT NULL THEN
    v_finish_id := COALESCE(
      v_code_row.reward_finish_id,
      (SELECT id FROM public.finish_variants WHERE is_active = true ORDER BY tier_order ASC LIMIT 1)
    );

    UPDATE public.cards
    SET mint_counter = mint_counter + 1
    WHERE id = v_code_row.reward_card_id
    RETURNING mint_counter, rank INTO v_mint, v_card_rank;

    INSERT INTO public.user_cards (user_id, card_id, finish_id, mint_number, rank_when_obtained, original_owner_id, origin)
    VALUES (v_uid, v_code_row.reward_card_id, v_finish_id, v_mint, v_card_rank, v_uid, 'admin');

    PERFORM public.recalculate_user_stats(v_uid);
  END IF;

  INSERT INTO public.code_redemptions (code_id, user_id) VALUES (v_code_row.id, v_uid);
  UPDATE public.redeem_codes SET current_uses = current_uses + 1 WHERE id = v_code_row.id;

  v_response := jsonb_build_object(
    'reward_coins', v_code_row.reward_coins,
    'reward_packs', v_code_row.reward_packs,
    'reward_card_id', v_code_row.reward_card_id,
    'new_balance', v_new_balance
  );

  INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response)
  VALUES (p_idempotency_key, v_uid, 'redeem_promo_code', v_response);

  RETURN v_response;
END;
$$;

CREATE OR REPLACE FUNCTION public.claim_daily_login_streak()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_profile public.profiles%ROWTYPE;
  v_cfg public.system_config%ROWTYPE;
  v_lazy RECORD;
  v_today DATE := (now() AT TIME ZONE 'Europe/Berlin')::DATE;
  v_next_reset TIMESTAMPTZ := (((now() AT TIME ZONE 'Europe/Berlin')::DATE + 1)::TIMESTAMP AT TIME ZONE 'Europe/Berlin');
  v_new_streak INTEGER;
  v_longest INTEGER;
  v_cycle_day INTEGER;
  v_reward_coins INTEGER := 0;
  v_reward_packs INTEGER := 0;
  v_coin_rewards INTEGER[] := ARRAY[15, 20, 25, 35, 45, 60, 100];
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;
  IF NOT FOUND OR v_profile.status <> 'approved' OR v_profile.is_permanently_banned THEN
    RAISE EXCEPTION 'Account not permitted';
  END IF;
  IF v_profile.game_banned_until IS NOT NULL AND v_profile.game_banned_until > now() THEN
    RAISE EXCEPTION 'Account is currently banned';
  END IF;

  IF v_profile.last_login_claim_date = v_today THEN
    v_cycle_day := ((GREATEST(1, v_profile.login_streak) - 1) % 7) + 1;
    RETURN jsonb_build_object(
      'claimed_now', false,
      'streak', v_profile.login_streak,
      'longest_streak', v_profile.longest_login_streak,
      'cycle_day', v_cycle_day,
      'reward_coins', 0,
      'reward_packs', 0,
      'last_claim_date', v_profile.last_login_claim_date,
      'next_reset_at', v_next_reset
    );
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF v_profile.last_login_claim_date = v_today THEN
    v_cycle_day := ((GREATEST(1, v_profile.login_streak) - 1) % 7) + 1;
    RETURN jsonb_build_object(
      'claimed_now', false,
      'streak', v_profile.login_streak,
      'longest_streak', v_profile.longest_login_streak,
      'cycle_day', v_cycle_day,
      'reward_coins', 0,
      'reward_packs', 0,
      'last_claim_date', v_profile.last_login_claim_date,
      'next_reset_at', v_next_reset
    );
  END IF;

  IF v_profile.last_login_claim_date = v_today - 1 THEN
    v_new_streak := v_profile.login_streak + 1;
  ELSE
    v_new_streak := 1;
  END IF;

  v_longest := GREATEST(v_profile.longest_login_streak, v_new_streak);
  v_cycle_day := ((v_new_streak - 1) % 7) + 1;
  v_reward_coins := v_coin_rewards[v_cycle_day];
  v_reward_packs := CASE WHEN v_cycle_day = 7 THEN 2 ELSE 0 END;

  SELECT * INTO v_cfg FROM public.system_config WHERE id = 1;
  SELECT * INTO v_lazy
  FROM public.compute_lazy_packs(
    v_profile.packs_stored, v_profile.last_pack_regen_at, now(), v_cfg.pack_cap, v_cfg.pack_regen_seconds
  );

  UPDATE public.profiles
  SET login_streak = v_new_streak,
      longest_login_streak = v_longest,
      last_login_claim_date = v_today,
      bommel_coins = bommel_coins + v_reward_coins,
      packs_stored = LEAST(v_cfg.pack_cap + COALESCE(v_cfg.max_extra_packs, 20), v_lazy.packs_stored + v_reward_packs),
      last_pack_regen_at = CASE WHEN (v_lazy.packs_stored + v_reward_packs) >= v_cfg.pack_cap THEN now() ELSE v_lazy.last_pack_regen_at END,
      updated_at = now()
  WHERE id = v_uid;

  PERFORM public.evaluate_user_badges(v_uid);

  RETURN jsonb_build_object(
    'claimed_now', true,
    'streak', v_new_streak,
    'longest_streak', v_longest,
    'cycle_day', v_cycle_day,
    'reward_coins', v_reward_coins,
    'reward_packs', v_reward_packs,
    'last_claim_date', v_today,
    'next_reset_at', v_next_reset
  );
END;
$$;

ALTER TABLE public.pack_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.redeem_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.code_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_cosmetics ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_daily_pack_purchases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_pack_shop_windows ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS pack_history_read_own_or_admin ON public.pack_history;
CREATE POLICY pack_history_read_own_or_admin ON public.pack_history
  FOR SELECT TO authenticated
  USING (
    (user_id = (SELECT auth.uid()) AND public.is_approved_user())
    OR public.is_admin_user()
  );

DROP POLICY IF EXISTS redeem_codes_admin_read ON public.redeem_codes;
CREATE POLICY redeem_codes_admin_read ON public.redeem_codes
  FOR SELECT TO authenticated
  USING (public.is_admin_user());

DROP POLICY IF EXISTS code_redemptions_read_own ON public.code_redemptions;
CREATE POLICY code_redemptions_read_own ON public.code_redemptions
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_admin_user());

DROP POLICY IF EXISTS shop_items_read ON public.shop_items;
CREATE POLICY shop_items_read ON public.shop_items
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS user_cosmetics_read_own ON public.user_cosmetics;
CREATE POLICY user_cosmetics_read_own ON public.user_cosmetics
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS user_daily_pack_purchases_read_own ON public.user_daily_pack_purchases;
CREATE POLICY user_daily_pack_purchases_read_own ON public.user_daily_pack_purchases
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_admin_user());

DROP POLICY IF EXISTS user_pack_shop_windows_read_own ON public.user_pack_shop_windows;
CREATE POLICY user_pack_shop_windows_read_own ON public.user_pack_shop_windows
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_admin_user());

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.redeem_codes; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.shop_items; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.user_cosmetics; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.user_daily_pack_purchases; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

UPDATE public.user_cosmetics uc
SET is_equipped = false
FROM public.shop_items si
WHERE uc.shop_item_id = si.id
  AND si.category = 'title';

UPDATE public.shop_items
SET is_active = false
WHERE category = 'title';

INSERT INTO public.shop_items (slug, name_de, name_en, category, coin_price, asset_config, is_active) VALUES
  ('pack_obsidian_gold', 'Obsidian Gold', 'Obsidian Gold', 'pack_wrapper', 350, '{"gradient":"linear-gradient(180deg, #272014 0%, #16130d 55%, #0d0b08 100%)","border":"#f59e0b","accent":"#fbbf24","label":"OBSIDIAN EDITION"}'::jsonb, true),
  ('pack_neon_cyber', 'Neon Cyber', 'Neon Cyber', 'pack_wrapper', 450, '{"gradient":"linear-gradient(180deg, #1b1035 0%, #0d1d33 55%, #080d1a 100%)","border":"#22d3ee","accent":"#e879f9","label":"CYBER SERIES"}'::jsonb, true),
  ('pack_crimson_royal', 'Königliches Karmin', 'Crimson Royal', 'pack_wrapper', 500, '{"gradient":"linear-gradient(180deg, #3b0d17 0%, #240910 55%, #120508 100%)","border":"#fb7185","accent":"#fda4af","label":"ROYAL SERIES"}'::jsonb, true),
  ('pack_emerald_vault', 'Smaragd-Tresor', 'Emerald Vault', 'pack_wrapper', 400, '{"gradient":"linear-gradient(180deg, #063b29 0%, #05261c 55%, #031510 100%)","border":"#10b981","accent":"#6ee7b7","label":"EMERALD VAULT"}'::jsonb, true),
  ('pack_frost_glacier', 'Gletscher-Frost', 'Frost Glacier', 'pack_wrapper', 420, '{"gradient":"linear-gradient(180deg, #0c2d48 0%, #0a1f36 55%, #061221 100%)","border":"#38bdf8","accent":"#bae6fd","label":"FROST GLACIER"}'::jsonb, true),
  ('pack_void_eclipse', 'Schatten-Finsternis', 'Void Eclipse', 'pack_wrapper', 550, '{"gradient":"linear-gradient(180deg, #24103a 0%, #130824 55%, #080312 100%)","border":"#a855f7","accent":"#d8b4fe","label":"VOID ECLIPSE"}'::jsonb, true),
  ('pack_solar_inferno', 'Solar-Inferno', 'Solar Inferno', 'pack_wrapper', 520, '{"gradient":"linear-gradient(180deg, #431407 0%, #2b0c05 55%, #160603 100%)","border":"#f97316","accent":"#fde047","label":"SOLAR INFERNO"}'::jsonb, true),
  ('pack_sakura_velvet', 'Sakura-Samt', 'Sakura Velvet', 'pack_wrapper', 450, '{"gradient":"linear-gradient(180deg, #3b102c 0%, #240a1d 55%, #140511 100%)","border":"#f472b6","accent":"#fbcfe8","label":"SAKURA VELVET"}'::jsonb, true),
  ('pack_holo_prism', 'Prisma-Folie', 'Prism Foil', 'pack_wrapper', 650, '{"gradient":"linear-gradient(180deg, #163042 0%, #2c1638 50%, #0d2b24 100%)","border":"#a5f3fc","accent":"#f0abfc","label":"PRISM FOIL"}'::jsonb, true),
  ('back_starlight', 'Sternenlicht-Samt', 'Starlight Velvet', 'card_back', 300, '{"gradient":"linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #0f172a 100%)","border":"#818cf8","accent":"#c7d2fe","emblem":"✦"}'::jsonb, true),
  ('back_golden_crest', 'Goldenes Wappen', 'Golden Crest', 'card_back', 400, '{"gradient":"linear-gradient(135deg, #422006 0%, #713f12 50%, #1c1917 100%)","border":"#facc15","accent":"#fef08a","emblem":"♛"}'::jsonb, true),
  ('back_glitch_matrix', 'Glitch-Matrix', 'Glitch Matrix', 'card_back', 550, '{"gradient":"linear-gradient(135deg, #1f0a24 0%, #0a1f2e 50%, #0b0c11 100%)","border":"#ff0055","accent":"#00f0ff","emblem":"◈"}'::jsonb, true),
  ('back_emerald_rune', 'Smaragd-Rune', 'Emerald Rune', 'card_back', 350, '{"gradient":"linear-gradient(135deg, #064e3b 0%, #065f46 50%, #052e16 100%)","border":"#10b981","accent":"#6ee7b7","emblem":"❖"}'::jsonb, true),
  ('back_crimson_sigil', 'Karmin-Siegel', 'Crimson Sigil', 'card_back', 420, '{"gradient":"linear-gradient(135deg, #450a0a 0%, #7f1d1d 50%, #1f0505 100%)","border":"#f43f5e","accent":"#fda4af","emblem":"♦"}'::jsonb, true),
  ('back_frost_shard', 'Eissplitter', 'Frost Shard', 'card_back', 380, '{"gradient":"linear-gradient(135deg, #0c4a6e 0%, #0369a1 50%, #082f49 100%)","border":"#38bdf8","accent":"#e0f2fe","emblem":"❄"}'::jsonb, true),
  ('back_void_eclipse', 'Finsternis-Siegel', 'Void Eclipse', 'card_back', 550, '{"gradient":"linear-gradient(135deg, #2e1065 0%, #1e1b4b 50%, #090517 100%)","border":"#a855f7","accent":"#e9d5ff","emblem":"☾"}'::jsonb, true),
  ('back_solar_flare', 'Sonnensturm', 'Solar Flare', 'card_back', 480, '{"gradient":"linear-gradient(135deg, #431407 0%, #9a3412 50%, #1c0a03 100%)","border":"#fb923c","accent":"#fef08a","emblem":"☀"}'::jsonb, true),
  ('back_sakura_crest', 'Sakura-Wappen', 'Sakura Crest', 'card_back', 400, '{"gradient":"linear-gradient(135deg, #500724 0%, #831843 50%, #1f0614 100%)","border":"#f472b6","accent":"#fbcfe8","emblem":"✿"}'::jsonb, true),
  ('frame_solar_ring', 'Sonnenring', 'Solar Ring', 'profile_frame', 400, '{"ringClass":"cosmetic-frame-solar","previewColor":"#f59e0b"}'::jsonb, true),
  ('frame_aurora_halo', 'Aurora-Halo', 'Aurora Halo', 'profile_frame', 650, '{"ringClass":"cosmetic-frame-aurora","previewColor":"#22d3ee"}'::jsonb, true),
  ('frame_glitch_pulse', 'Glitch-Rahmen', 'Glitch Frame', 'profile_frame', 750, '{"ringClass":"cosmetic-frame-glitch","previewColor":"#00f5ff"}'::jsonb, true),
  ('frame_inferno_ring', 'Inferno-Ring', 'Inferno Ring', 'profile_frame', 550, '{"ringClass":"cosmetic-frame-inferno","previewColor":"#f97316"}'::jsonb, true),
  ('frame_frost_crystal', 'Frost-Kristall', 'Frost Crystal', 'profile_frame', 500, '{"ringClass":"cosmetic-frame-frost","previewColor":"#38bdf8"}'::jsonb, true),
  ('frame_emerald_matrix', 'Smaragd-Impuls', 'Emerald Pulse', 'profile_frame', 450, '{"ringClass":"cosmetic-frame-emerald","previewColor":"#10b981"}'::jsonb, true),
  ('frame_void_eclipse', 'Finsternis-Ring', 'Void Eclipse', 'profile_frame', 800, '{"ringClass":"cosmetic-frame-eclipse","previewColor":"#a855f7"}'::jsonb, true),
  ('frame_prism_spectrum', 'Prisma-Spektrum', 'Prism Spectrum', 'profile_frame', 850, '{"ringClass":"cosmetic-frame-prism","previewColor":"#ec4899"}'::jsonb, true),
  ('frame_sakura_bloom', 'Sakura-Blüte', 'Sakura Bloom', 'profile_frame', 500, '{"ringClass":"cosmetic-frame-sakura","previewColor":"#f472b6"}'::jsonb, true),
  ('name_rainbow_flow', 'Prismatischer Fluss (Animiert)', 'Prismatic Flow (Animated)', 'name_style', 600, '{"className":"cosmetic-name-rainbow","previewGradient":"linear-gradient(90deg,#f43f5e,#f59e0b,#10b981,#38bdf8,#a855f7)"}'::jsonb, true),
  ('name_molten_gold', 'Flüssiges Gold (Animiert)', 'Molten Gold (Animated)', 'name_style', 500, '{"className":"cosmetic-name-gold","previewGradient":"linear-gradient(90deg,#fde047,#f59e0b,#fffbeb,#d97706)"}'::jsonb, true),
  ('name_electric_cyan', 'Cyber-Impuls (Animiert)', 'Cyber Pulse (Animated)', 'name_style', 500, '{"className":"cosmetic-name-cyber","previewGradient":"linear-gradient(90deg,#22d3ee,#818cf8,#f472b6,#22d3ee)"}'::jsonb, true),
  ('name_glitch_rgb', 'RGB-Glitch (Animiert)', 'RGB Glitch (Animated)', 'name_style', 750, '{"className":"cosmetic-name-glitch","previewGradient":"linear-gradient(90deg,#ff0055,#e2e8f0,#00f0ff)"}'::jsonb, true),
  ('name_inferno_ember', 'Inferno-Flamme (Animiert)', 'Inferno Flame (Animated)', 'name_style', 650, '{"className":"cosmetic-name-fire","previewGradient":"linear-gradient(90deg,#fef08a,#f97316,#dc2626,#fbbf24)"}'::jsonb, true),
  ('name_holo_prism', 'Holo-Prisma (Animiert)', 'Holo Prism (Animated)', 'name_style', 700, '{"className":"cosmetic-name-holo","previewGradient":"linear-gradient(90deg,#a5f3fc,#f0abfc,#fde68a,#6ee7b7)"}'::jsonb, true),
  ('sound_chiptune', 'Retro 8-Bit Soundpaket', 'Retro 8-Bit Sound Pack', 'sound_pack', 350, '{"soundTheme":"chiptune","accent":"#34d399"}'::jsonb, true),
  ('sound_crystal', 'Kristall-Harfe Soundpaket', 'Crystal Harp Sound Pack', 'sound_pack', 450, '{"soundTheme":"crystal","accent":"#38bdf8"}'::jsonb, true),
  ('sound_synthwave', 'Synthwave Soundpaket', 'Synthwave Sound Pack', 'sound_pack', 500, '{"soundTheme":"synthwave","accent":"#e879f9"}'::jsonb, true),
  ('sound_arcade', 'Arcade-Coin Soundpaket', 'Arcade Coin Sound Pack', 'sound_pack', 400, '{"soundTheme":"arcade","accent":"#facc15"}'::jsonb, true),
  ('sound_orchestral', 'Orchester-Fanfare Soundpaket', 'Orchestral Fanfare Sound Pack', 'sound_pack', 550, '{"soundTheme":"orchestral","accent":"#fb923c"}'::jsonb, true),
  ('sound_lofi', 'Lo-Fi Chill Soundpaket', 'Lo-Fi Chill Sound Pack', 'sound_pack', 450, '{"soundTheme":"lofi","accent":"#a78bfa"}'::jsonb, true),
  ('sound_cyberpunk', 'Cyberpunk-Neon Soundpaket', 'Cyberpunk Neon Sound Pack', 'sound_pack', 550, '{"soundTheme":"cyberpunk","accent":"#00f5ff"}'::jsonb, true),
  ('sound_zen', 'Zen-Glocken Soundpaket', 'Zen Chimes Sound Pack', 'sound_pack', 480, '{"soundTheme":"zen","accent":"#6ee7b7"}'::jsonb, true)
ON CONFLICT (slug) DO UPDATE SET
  name_de = EXCLUDED.name_de,
  name_en = EXCLUDED.name_en,
  category = EXCLUDED.category,
  coin_price = EXCLUDED.coin_price,
  asset_config = EXCLUDED.asset_config,
  is_active = true;

UPDATE public.system_config
SET shop_enabled = true
WHERE id = 1 AND COALESCE(shop_enabled, false) = false;
