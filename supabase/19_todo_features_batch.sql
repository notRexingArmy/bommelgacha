ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS auto_dismantle_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS auto_dismantle_keep_count INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS auto_dismantle_max_rarity_sort INTEGER NOT NULL DEFAULT 7;

ALTER TABLE public.rarities
  ADD COLUMN IF NOT EXISTS is_secret BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.cards
  ADD COLUMN IF NOT EXISTS first_discovered_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS first_discovered_at TIMESTAMPTZ;

ALTER TABLE public.rare_pulls_feed
  ADD COLUMN IF NOT EXISTS is_first_discovery BOOLEAN NOT NULL DEFAULT false;

INSERT INTO public.rarities (
  slug, name_de, name_en, sort_order, drop_rate, use_individual_card_weights,
  base_dismantle_coins, base_point_value, triggers_announcement, triggers_custom_reveal,
  allow_per_card_border_color, border_effect_type, style_config, is_active, is_secret
)
VALUES (
  'secret', 'Geheim', 'Secret', 0, 0.01500, true,
  1500, 8000, true, true,
  true, 'rainbow_animated',
  '{"badgeBg":"#1c0f2e","badgeText":"#f0abfc","accent":"#e879f9"}'::jsonb,
  true, true
)
ON CONFLICT (slug) DO UPDATE
SET is_secret = true;

CREATE OR REPLACE FUNCTION public.secret_rarity_ids()
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(id), ARRAY[]::UUID[])
  FROM public.rarities
  WHERE COALESCE(is_secret, false) = true;
$$;

CREATE OR REPLACE FUNCTION public.discovered_secret_rarity_ids()
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(DISTINCT c.rarity_id), ARRAY[]::UUID[])
  FROM public.cards c
  JOIN public.rarities r ON r.id = c.rarity_id
  WHERE COALESCE(r.is_secret, false) = true
    AND c.status = 'active'
    AND c.first_discovered_at IS NOT NULL;
$$;

DROP POLICY IF EXISTS rarities_read ON public.rarities;
CREATE POLICY rarities_read ON public.rarities
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin_user())
    OR (
      (SELECT public.is_approved_user())
      AND (
        NOT COALESCE(is_secret, false)
        OR id = ANY(COALESCE((SELECT public.discovered_secret_rarity_ids()), ARRAY[]::UUID[]))
      )
    )
  );

DROP POLICY IF EXISTS cards_read_active ON public.cards;
CREATE POLICY cards_read_active ON public.cards
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin_user())
    OR (
      (SELECT public.is_approved_user())
      AND status = 'active'
      AND (
        NOT (rarity_id = ANY(COALESCE((SELECT public.secret_rarity_ids()), ARRAY[]::UUID[])))
        OR first_discovered_at IS NOT NULL
      )
    )
  );

CREATE OR REPLACE FUNCTION public.guard_secret_rarity_on_requests()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.rarities r
    WHERE r.id = NEW.suggested_rarity_id
      AND COALESCE(r.is_secret, false) = true
  ) AND NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Secret rarity is restricted to administrators';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_secret_card_requests ON public.card_requests;
CREATE TRIGGER trg_guard_secret_card_requests
  BEFORE INSERT OR UPDATE OF suggested_rarity_id ON public.card_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_secret_rarity_on_requests();

CREATE OR REPLACE FUNCTION public.guard_secret_rarity_on_cards()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF (TG_OP = 'INSERT' OR NEW.rarity_id IS DISTINCT FROM OLD.rarity_id)
     AND auth.uid() IS NOT NULL
     AND EXISTS (
       SELECT 1
       FROM public.rarities r
       WHERE r.id = NEW.rarity_id
         AND COALESCE(r.is_secret, false) = true
     )
     AND NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Only administrators can create or assign secret rarity cards';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_secret_cards ON public.cards;
CREATE TRIGGER trg_guard_secret_cards
  BEFORE INSERT OR UPDATE OF rarity_id ON public.cards
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_secret_rarity_on_cards();

DROP FUNCTION IF EXISTS public.admin_upsert_rarity(UUID, TEXT, TEXT, TEXT, INTEGER, NUMERIC, BOOLEAN, INTEGER, INTEGER, BOOLEAN, BOOLEAN, BOOLEAN, TEXT, JSONB, BOOLEAN);
DROP FUNCTION IF EXISTS public.admin_upsert_rarity(UUID, TEXT, TEXT, TEXT, INTEGER, NUMERIC, BOOLEAN, INTEGER, INTEGER, BOOLEAN, BOOLEAN, BOOLEAN, TEXT, JSONB, BOOLEAN, BOOLEAN);

CREATE OR REPLACE FUNCTION public.admin_upsert_rarity(
  p_id UUID,
  p_slug TEXT,
  p_name_de TEXT,
  p_name_en TEXT,
  p_sort_order INTEGER,
  p_drop_rate NUMERIC,
  p_use_individual_weights BOOLEAN,
  p_base_dismantle_coins INTEGER,
  p_base_point_value INTEGER,
  p_triggers_announcement BOOLEAN,
  p_triggers_custom_reveal BOOLEAN,
  p_allow_per_card_border_color BOOLEAN,
  p_border_effect_type TEXT,
  p_style_config JSONB,
  p_is_active BOOLEAN,
  p_is_secret BOOLEAN DEFAULT false
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_id UUID;
  v_user RECORD;
BEGIN
  IF p_id IS NULL THEN
    INSERT INTO public.rarities (
      slug, name_de, name_en, sort_order, drop_rate, use_individual_card_weights,
      base_dismantle_coins, base_point_value, triggers_announcement, triggers_custom_reveal,
      allow_per_card_border_color, border_effect_type, style_config, is_active, is_secret
    )
    VALUES (
      p_slug, p_name_de, p_name_en, p_sort_order, p_drop_rate, p_use_individual_weights,
      p_base_dismantle_coins, p_base_point_value, p_triggers_announcement, p_triggers_custom_reveal,
      p_allow_per_card_border_color, p_border_effect_type, COALESCE(p_style_config, '{}'::jsonb),
      p_is_active, COALESCE(p_is_secret, false)
    )
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.rarities
    SET slug = p_slug,
        name_de = p_name_de,
        name_en = p_name_en,
        sort_order = p_sort_order,
        drop_rate = p_drop_rate,
        use_individual_card_weights = p_use_individual_weights,
        base_dismantle_coins = p_base_dismantle_coins,
        base_point_value = p_base_point_value,
        triggers_announcement = p_triggers_announcement,
        triggers_custom_reveal = p_triggers_custom_reveal,
        allow_per_card_border_color = p_allow_per_card_border_color,
        border_effect_type = p_border_effect_type,
        style_config = COALESCE(p_style_config, '{}'::jsonb),
        is_active = p_is_active,
        is_secret = COALESCE(p_is_secret, false),
        updated_at = now()
    WHERE id = p_id
    RETURNING id INTO v_id;
  END IF;

  PERFORM public.bump_catalog_version();

  FOR v_user IN SELECT id FROM public.profiles WHERE status = 'approved' LOOP
    PERFORM public.recalculate_user_stats(v_user.id);
  END LOOP;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'rarity_upserted', 'rarity', v_id, jsonb_build_object('slug', p_slug, 'drop_rate', p_drop_rate, 'is_secret', COALESCE(p_is_secret, false)));

  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_upsert_rarity(UUID, TEXT, TEXT, TEXT, INTEGER, NUMERIC, BOOLEAN, INTEGER, INTEGER, BOOLEAN, BOOLEAN, BOOLEAN, TEXT, JSONB, BOOLEAN, BOOLEAN) TO authenticated;

CREATE TABLE IF NOT EXISTS public.coin_earnings_daily (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  coins_earned INTEGER NOT NULL DEFAULT 0 CHECK (coins_earned >= 0),
  PRIMARY KEY (user_id, day)
);

CREATE INDEX IF NOT EXISTS idx_coin_earnings_daily_day ON public.coin_earnings_daily(day);

ALTER TABLE public.coin_earnings_daily ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS coin_earnings_daily_read_own ON public.coin_earnings_daily;
CREATE POLICY coin_earnings_daily_read_own ON public.coin_earnings_daily
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_admin_user());

CREATE OR REPLACE FUNCTION public.track_daily_coin_earnings()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_delta INTEGER := NEW.bommel_coins - OLD.bommel_coins;
  v_day DATE := (now() AT TIME ZONE 'Europe/Berlin')::DATE;
BEGIN
  IF v_delta > 0 AND NOT COALESCE(NEW.is_invisible, false) THEN
    INSERT INTO public.coin_earnings_daily (user_id, day, coins_earned)
    VALUES (NEW.id, v_day, v_delta)
    ON CONFLICT (user_id, day)
    DO UPDATE SET coins_earned = public.coin_earnings_daily.coins_earned + EXCLUDED.coins_earned;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_track_daily_coin_earnings ON public.profiles;
CREATE TRIGGER trg_track_daily_coin_earnings
  AFTER UPDATE OF bommel_coins ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.track_daily_coin_earnings();

CREATE OR REPLACE FUNCTION public.update_auto_dismantle_settings(
  p_enabled BOOLEAN,
  p_keep_count INTEGER,
  p_max_rarity_sort INTEGER DEFAULT 7
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_updated public.profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  UPDATE public.profiles
  SET auto_dismantle_enabled = COALESCE(p_enabled, false),
      auto_dismantle_keep_count = GREATEST(1, LEAST(20, COALESCE(p_keep_count, 3))),
      auto_dismantle_max_rarity_sort = GREATEST(4, LEAST(9, COALESCE(p_max_rarity_sort, 7))),
      updated_at = now()
  WHERE id = v_uid
  RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_auto_dismantle_settings(BOOLEAN, INTEGER, INTEGER) TO authenticated;

CREATE OR REPLACE FUNCTION public.run_auto_dismantle_now(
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
  v_keep INTEGER;
  v_max_sort INTEGER;
  v_target_ids UUID[];
  v_total_coins INTEGER := 0;
  v_deleted_count INTEGER := 0;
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
  WHERE key = p_idempotency_key AND user_id = v_uid AND rpc_name = 'run_auto_dismantle_now';
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  v_keep := GREATEST(1, LEAST(20, COALESCE(v_profile.auto_dismantle_keep_count, 3)));
  v_max_sort := GREATEST(4, LEAST(9, COALESCE(v_profile.auto_dismantle_max_rarity_sort, 7)));

  PERFORM 1 FROM public.user_cards WHERE user_id = v_uid ORDER BY id ASC FOR UPDATE;

  WITH pending_cards AS (
    SELECT DISTINCT ti.user_card_id
    FROM public.trade_items ti
    JOIN public.trades tr ON tr.id = ti.trade_id
    WHERE tr.status = 'pending'
      AND ti.user_card_id IS NOT NULL
  ),
  ranked AS (
    SELECT
      uc.id,
      uc.is_traded,
      uc.is_favorite,
      uc.is_locked,
      (pc.user_card_id IS NOT NULL) AS in_pending_trade,
      FLOOR(COALESCE(c.custom_dismantle_coins, r.base_dismantle_coins) * fv.dismantle_multiplier)::INTEGER AS payout,
      ROW_NUMBER() OVER (
        PARTITION BY uc.card_id
        ORDER BY uc.is_locked DESC, uc.is_favorite DESC, uc.is_traded DESC, uc.mint_number ASC, uc.obtained_at ASC, uc.id ASC
      ) AS copy_rank
    FROM public.user_cards uc
    JOIN public.cards c ON c.id = uc.card_id AND c.status = 'active'
    JOIN public.rarities r ON r.id = c.rarity_id AND NOT COALESCE(r.is_secret, false) AND r.sort_order >= v_max_sort
    JOIN public.finish_variants fv ON fv.id = uc.finish_id AND fv.tier_order = 0
    LEFT JOIN pending_cards pc ON pc.user_card_id = uc.id
    WHERE uc.user_id = v_uid
  ),
  eligible AS (
    SELECT id, payout
    FROM ranked
    WHERE copy_rank > v_keep
      AND is_traded = false
      AND is_favorite = false
      AND is_locked = false
      AND in_pending_trade = false
  )
  SELECT
    COALESCE(array_agg(id ORDER BY id ASC), ARRAY[]::UUID[]),
    COALESCE(SUM(payout), 0)::INTEGER,
    COUNT(*)::INTEGER
  INTO v_target_ids, v_total_coins, v_deleted_count
  FROM eligible;

  IF v_deleted_count > 0 THEN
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
    'cancelled_trades', 0
  );

  INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response)
  VALUES (p_idempotency_key, v_uid, 'run_auto_dismantle_now', v_response);

  RETURN v_response;
END;
$$;

GRANT EXECUTE ON FUNCTION public.run_auto_dismantle_now(UUID) TO authenticated;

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
  v_is_invisible BOOLEAN := false;
  v_auto_enabled BOOLEAN := false;
  v_auto_keep INTEGER := 3;
  v_auto_max_sort INTEGER := 7;
  v_existing_normal_count INTEGER := 0;
  v_auto_dismantled BOOLEAN := false;
  v_auto_coins INTEGER := 0;
  v_auto_coins_total INTEGER := 0;
  v_auto_count_total INTEGER := 0;
  v_is_first_discovery BOOLEAN := false;
  v_any_first_discovery BOOLEAN := false;
  v_claimed_id UUID;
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

  v_is_invisible := COALESCE(v_profile.is_invisible, false);
  v_unlimited_debug := (
    v_profile.role = 'admin'
    AND COALESCE(v_profile.debug_mode_active, false)
    AND COALESCE(v_profile.debug_unlimited_packs, false)
  );
  v_auto_enabled := COALESCE(v_profile.auto_dismantle_enabled, false);
  v_auto_keep := GREATEST(1, LEAST(20, COALESCE(v_profile.auto_dismantle_keep_count, 3)));
  v_auto_max_sort := GREATEST(4, LEAST(9, COALESCE(v_profile.auto_dismantle_max_rarity_sort, 7)));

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
      v_auto_dismantled := false;
      v_auto_coins := 0;
      v_is_first_discovery := false;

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

      IF v_auto_enabled
         AND v_finish.tier_order = 0
         AND NOT COALESCE(v_rarity.is_secret, false)
         AND v_rarity.sort_order >= v_auto_max_sort THEN
        SELECT COUNT(*)::INTEGER INTO v_existing_normal_count
        FROM public.user_cards uc
        JOIN public.finish_variants fv ON fv.id = uc.finish_id AND fv.tier_order = 0
        WHERE uc.user_id = v_uid
          AND uc.card_id = v_card.id;

        IF v_existing_normal_count >= v_auto_keep THEN
          v_auto_dismantled := true;
          v_auto_coins := FLOOR(COALESCE(v_card.custom_dismantle_coins, v_rarity.base_dismantle_coins) * v_finish.dismantle_multiplier)::INTEGER;
          v_auto_coins_total := v_auto_coins_total + v_auto_coins;
          v_auto_count_total := v_auto_count_total + 1;
          v_mint_number := 0;
          v_user_card_id := gen_random_uuid();
        END IF;
      END IF;

      IF NOT v_auto_dismantled THEN
        IF v_is_invisible THEN
          SELECT GREATEST(1, COALESCE(mint_counter, 0) + 1)
          INTO v_mint_number
          FROM public.cards
          WHERE id = v_card.id;

          INSERT INTO public.user_cards (
            user_id, card_id, finish_id, mint_number, rank_when_obtained, original_owner_id, origin, is_mint_hidden
          )
          VALUES (v_uid, v_card.id, v_finish.id, v_mint_number, v_card.rank, v_uid, 'pack', true)
          RETURNING id INTO v_user_card_id;
        ELSE
          UPDATE public.cards
          SET mint_counter = mint_counter + 1
          WHERE id = v_card.id
          RETURNING mint_counter INTO v_mint_number;

          INSERT INTO public.user_cards (
            user_id, card_id, finish_id, mint_number, rank_when_obtained, original_owner_id, origin, is_mint_hidden
          )
          VALUES (v_uid, v_card.id, v_finish.id, v_mint_number, v_card.rank, v_uid, 'pack', false)
          RETURNING id INTO v_user_card_id;
        END IF;

        IF COALESCE(v_rarity.is_secret, false)
           AND NOT v_is_invisible
           AND NOT v_unlimited_debug THEN
          v_claimed_id := NULL;
          UPDATE public.cards
          SET first_discovered_by = v_uid,
              first_discovered_at = now(),
              updated_at = now()
          WHERE id = v_card.id
            AND first_discovered_at IS NULL
          RETURNING id INTO v_claimed_id;

          IF v_claimed_id IS NOT NULL THEN
            v_is_first_discovery := true;
            v_any_first_discovery := true;
          END IF;
        END IF;

        IF (v_is_first_discovery OR (v_rarity.triggers_announcement AND v_profile.announce_rare_pulls))
           AND NOT v_is_invisible THEN
          INSERT INTO public.rare_pulls_feed (user_id, card_id, finish_id, rarity_id, mint_number, is_first_discovery)
          VALUES (v_uid, v_card.id, v_finish.id, v_rarity.id, v_mint_number, v_is_first_discovery);
        END IF;
      END IF;

      v_pulled := v_pulled || jsonb_build_object(
        'user_card_id', v_user_card_id,
        'card_id', v_card.id,
        'rarity_id', v_rarity.id,
        'finish_id', v_finish.id,
        'mint_number', v_mint_number,
        'obtained_at', now(),
        'auto_dismantled', v_auto_dismantled,
        'auto_dismantle_coins', v_auto_coins,
        'is_first_discovery', v_is_first_discovery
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
      bommel_coins = bommel_coins + v_auto_coins_total,
      dismantled_total = dismantled_total + v_auto_count_total,
      updated_at = now()
  WHERE id = v_uid;

  IF v_any_first_discovery THEN
    PERFORM public.bump_catalog_version();
  END IF;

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
    'pulls', v_pulled,
    'auto_dismantled_count', v_auto_count_total,
    'auto_dismantled_coins', v_auto_coins_total
  );

  INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response)
  VALUES (p_idempotency_key, v_uid, 'open_packs', v_response);

  RETURN v_response;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_wishlist_trade_matches()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_result JSONB := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  WITH friends_set AS (
    SELECT CASE WHEN requester_id = v_uid THEN addressee_id ELSE requester_id END AS friend_id
    FROM public.friendships
    WHERE status = 'accepted'
      AND (requester_id = v_uid OR addressee_id = v_uid)
  ),
  eligible_players AS (
    SELECT
      p.id,
      p.username,
      p.avatar_url,
      p.name_color,
      p.last_seen_at,
      (fs.friend_id IS NOT NULL) AS is_friend
    FROM public.profiles p
    LEFT JOIN friends_set fs ON fs.friend_id = p.id
    WHERE p.id <> v_uid
      AND p.status = 'approved'
      AND p.accepting_trades = true
      AND p.is_permanently_banned = false
      AND (p.game_banned_until IS NULL OR p.game_banned_until <= now())
      AND (p.trade_banned_until IS NULL OR p.trade_banned_until <= now())
      AND NOT COALESCE(p.is_invisible, false)
      AND NOT public.is_blocked_between(v_uid, p.id)
  ),
  pending_uc AS (
    SELECT DISTINCT ti.user_card_id
    FROM public.trade_items ti
    JOIN public.trades tr ON tr.id = ti.trade_id
    WHERE tr.status = 'pending' AND ti.user_card_id IS NOT NULL
  ),
  my_dupes AS (
    SELECT
      uc.card_id,
      uc.finish_id,
      COUNT(*)::INTEGER AS total_count,
      COUNT(*) FILTER (
        WHERE NOT uc.is_favorite
          AND NOT COALESCE(uc.is_locked, false)
          AND puc.user_card_id IS NULL
      )::INTEGER AS tradable_count
    FROM public.user_cards uc
    LEFT JOIN pending_uc puc ON puc.user_card_id = uc.id
    WHERE uc.user_id = v_uid
    GROUP BY uc.card_id, uc.finish_id
    HAVING COUNT(*) > 1
      AND COUNT(*) FILTER (
        WHERE NOT uc.is_favorite
          AND NOT COALESCE(uc.is_locked, false)
          AND puc.user_card_id IS NULL
      ) >= 1
  ),
  they_have_raw AS (
    SELECT
      ep.id AS partner_id,
      mw.card_id,
      mw.finish_id AS wanted_finish_id,
      COUNT(uc.id)::INTEGER AS their_count,
      COUNT(uc.id) FILTER (
        WHERE NOT uc.is_favorite
          AND NOT COALESCE(uc.is_locked, false)
          AND puc.user_card_id IS NULL
      )::INTEGER AS their_tradable_count
    FROM eligible_players ep
    JOIN public.user_wishlists mw ON mw.user_id = v_uid
    JOIN public.user_cards uc
      ON uc.user_id = ep.id
      AND uc.card_id = mw.card_id
      AND (mw.finish_id IS NULL OR uc.finish_id = mw.finish_id)
    LEFT JOIN pending_uc puc ON puc.user_card_id = uc.id
    GROUP BY ep.id, mw.card_id, mw.finish_id
    HAVING COUNT(uc.id) FILTER (
      WHERE NOT uc.is_favorite
        AND NOT COALESCE(uc.is_locked, false)
        AND puc.user_card_id IS NULL
    ) >= 1
  ),
  they_have_agg AS (
    SELECT
      partner_id,
      jsonb_agg(
        jsonb_build_object(
          'card_id', card_id,
          'finish_id', wanted_finish_id,
          'count', their_count,
          'has_duplicate', their_count > 1
        )
        ORDER BY (their_count > 1) DESC, their_count DESC
      ) AS items,
      COUNT(*)::INTEGER AS cnt
    FROM they_have_raw
    GROUP BY partner_id
  ),
  i_have_raw AS (
    SELECT
      ep.id AS partner_id,
      tw.card_id,
      COALESCE(tw.finish_id, md.finish_id) AS finish_id,
      SUM(md.total_count)::INTEGER AS my_count
    FROM eligible_players ep
    JOIN public.user_wishlists tw ON tw.user_id = ep.id
    JOIN my_dupes md
      ON md.card_id = tw.card_id
      AND (tw.finish_id IS NULL OR md.finish_id = tw.finish_id)
    GROUP BY ep.id, tw.card_id, COALESCE(tw.finish_id, md.finish_id)
  ),
  i_have_agg AS (
    SELECT
      partner_id,
      jsonb_agg(
        jsonb_build_object(
          'card_id', card_id,
          'finish_id', finish_id,
          'my_count', my_count
        )
        ORDER BY my_count DESC
      ) AS items,
      COUNT(*)::INTEGER AS cnt
    FROM i_have_raw
    GROUP BY partner_id
  ),
  combined AS (
    SELECT
      ep.id AS user_id,
      ep.username,
      ep.avatar_url,
      ep.name_color,
      ep.last_seen_at,
      ep.is_friend,
      COALESCE(th.items, '[]'::jsonb) AS they_have_for_me,
      COALESCE(ih.items, '[]'::jsonb) AS i_have_dupes_for_them,
      COALESCE(th.cnt, 0) AS they_have_count,
      COALESCE(ih.cnt, 0) AS i_have_count,
      (COALESCE(th.cnt, 0) > 0 AND COALESCE(ih.cnt, 0) > 0) AS is_mutual
    FROM eligible_players ep
    LEFT JOIN they_have_agg th ON th.partner_id = ep.id
    LEFT JOIN i_have_agg ih ON ih.partner_id = ep.id
    WHERE COALESCE(th.cnt, 0) > 0 OR COALESCE(ih.cnt, 0) > 0
  )
  SELECT COALESCE(jsonb_agg(row_to_json(c)), '[]'::jsonb)
  INTO v_result
  FROM (
    SELECT *
    FROM combined
    ORDER BY is_mutual DESC, is_friend DESC, (they_have_count + i_have_count) DESC, username ASC
    LIMIT 30
  ) c;

  RETURN v_result;
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_wishlist_trade_matches() TO authenticated;

CREATE TABLE IF NOT EXISTS public.recap_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  period_type TEXT NOT NULL CHECK (period_type IN ('weekly', 'monthly', 'yearly')),
  period_key TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('user', 'global')),
  user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE,
  period_start TIMESTAMPTZ NOT NULL,
  period_end TIMESTAMPTZ NOT NULL,
  stats JSONB NOT NULL DEFAULT '{}'::jsonb,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_recap_snapshots_user_unique
  ON public.recap_snapshots(period_type, period_key, user_id)
  WHERE scope = 'user';

CREATE UNIQUE INDEX IF NOT EXISTS idx_recap_snapshots_global_unique
  ON public.recap_snapshots(period_type, period_key)
  WHERE scope = 'global';

CREATE INDEX IF NOT EXISTS idx_recap_snapshots_expires
  ON public.recap_snapshots(expires_at)
  WHERE expires_at IS NOT NULL;

ALTER TABLE public.recap_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS recap_snapshots_read ON public.recap_snapshots;
CREATE POLICY recap_snapshots_read ON public.recap_snapshots
  FOR SELECT TO authenticated
  USING (
    public.is_approved_user()
    AND (scope = 'global' OR user_id = (SELECT auth.uid()) OR public.is_admin_user())
  );

CREATE OR REPLACE FUNCTION public.compute_recap_period_bounds(
  p_period_type TEXT,
  p_period_key TEXT DEFAULT NULL,
  p_live_current BOOLEAN DEFAULT false
)
RETURNS TABLE (
  period_key TEXT,
  prev_period_key TEXT,
  period_start TIMESTAMPTZ,
  period_end TIMESTAMPTZ,
  is_completed BOOLEAN,
  expires_at TIMESTAMPTZ
)
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_now_berlin TIMESTAMP := (now() AT TIME ZONE 'Europe/Berlin');
  v_start_local TIMESTAMP;
  v_end_local TIMESTAMP;
  v_prev_local TIMESTAMP;
  v_year INTEGER;
  v_month INTEGER;
  v_week INTEGER;
  v_jan4 DATE;
  v_week1_mon DATE;
BEGIN
  IF p_period_type = 'weekly' THEN
    IF p_period_key IS NOT NULL AND p_period_key ~ '^\d{4}-W\d{2}$' THEN
      v_year := split_part(p_period_key, '-W', 1)::INTEGER;
      v_week := split_part(p_period_key, '-W', 2)::INTEGER;
      v_jan4 := make_date(v_year, 1, 4);
      v_week1_mon := v_jan4 - (EXTRACT(ISODOW FROM v_jan4)::INTEGER - 1);
      v_start_local := (v_week1_mon + ((v_week - 1) * 7))::TIMESTAMP;
    ELSIF p_live_current THEN
      v_start_local := date_trunc('week', v_now_berlin);
    ELSE
      v_start_local := date_trunc('week', v_now_berlin) - INTERVAL '7 days';
    END IF;
    v_end_local := v_start_local + INTERVAL '7 days';
    v_prev_local := v_start_local - INTERVAL '7 days';
    period_key := to_char(v_start_local, 'IYYY-"W"IW');
    prev_period_key := to_char(v_prev_local, 'IYYY-"W"IW');
    period_start := v_start_local AT TIME ZONE 'Europe/Berlin';
    period_end := v_end_local AT TIME ZONE 'Europe/Berlin';
    is_completed := period_end <= now();
    expires_at := period_end + INTERVAL '30 days';
    RETURN NEXT;

  ELSIF p_period_type = 'monthly' THEN
    IF p_period_key IS NOT NULL AND p_period_key ~ '^\d{4}-\d{2}$' THEN
      v_year := split_part(p_period_key, '-', 1)::INTEGER;
      v_month := split_part(p_period_key, '-', 2)::INTEGER;
      v_start_local := make_timestamp(v_year, v_month, 1, 0, 0, 0);
    ELSIF p_live_current THEN
      v_start_local := date_trunc('month', v_now_berlin);
    ELSE
      v_start_local := date_trunc('month', v_now_berlin) - INTERVAL '1 month';
    END IF;
    v_end_local := v_start_local + INTERVAL '1 month';
    v_prev_local := v_start_local - INTERVAL '1 month';
    period_key := to_char(v_start_local, 'YYYY-MM');
    prev_period_key := to_char(v_prev_local, 'YYYY-MM');
    period_start := v_start_local AT TIME ZONE 'Europe/Berlin';
    period_end := v_end_local AT TIME ZONE 'Europe/Berlin';
    is_completed := period_end <= now();
    expires_at := period_end + INTERVAL '180 days';
    RETURN NEXT;

  ELSIF p_period_type = 'yearly' THEN
    IF p_period_key IS NOT NULL AND p_period_key ~ '^\d{4}$' THEN
      v_year := p_period_key::INTEGER;
      v_start_local := make_timestamp(v_year, 1, 1, 0, 0, 0);
    ELSIF p_live_current THEN
      v_start_local := date_trunc('year', v_now_berlin);
    ELSE
      v_start_local := date_trunc('year', v_now_berlin) - INTERVAL '1 year';
    END IF;
    v_end_local := v_start_local + INTERVAL '1 year';
    v_prev_local := v_start_local - INTERVAL '1 year';
    period_key := to_char(v_start_local, 'YYYY');
    prev_period_key := to_char(v_prev_local, 'YYYY');
    period_start := v_start_local AT TIME ZONE 'Europe/Berlin';
    period_end := v_end_local AT TIME ZONE 'Europe/Berlin';
    is_completed := period_end <= now();
    expires_at := NULL;
    RETURN NEXT;

  ELSE
    RAISE EXCEPTION 'Invalid period type: %', p_period_type;
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_recap_wrapped(
  p_period_type TEXT,
  p_period_key TEXT DEFAULT NULL,
  p_scope TEXT DEFAULT 'user',
  p_live_current BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_bounds RECORD;
  v_cached public.recap_snapshots%ROWTYPE;
  v_prev_rank INTEGER := NULL;
  v_current_rank INTEGER := NULL;
  v_rank_change INTEGER := NULL;
  v_packs_opened BIGINT := 0;
  v_cards_pulled BIGINT := 0;
  v_holo_pulls BIGINT := 0;
  v_bommel_pulls BIGINT := 0;
  v_rare_plus_pulls BIGINT := 0;
  v_trades_completed INTEGER := 0;
  v_coins_earned BIGINT := 0;
  v_active_players INTEGER := 0;
  v_luckiest JSONB := NULL;
  v_most_traded JSONB := NULL;
  v_top_collector JSONB := NULL;
  v_stats JSONB;
  v_start_day DATE;
  v_end_day DATE;
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_scope NOT IN ('user', 'global') THEN
    RAISE EXCEPTION 'Invalid scope';
  END IF;

  SELECT * INTO v_bounds
  FROM public.compute_recap_period_bounds(p_period_type, p_period_key, p_live_current);

  DELETE FROM public.recap_snapshots
  WHERE expires_at IS NOT NULL AND expires_at < now();

  IF v_bounds.is_completed THEN
    IF p_scope = 'user' THEN
      SELECT * INTO v_cached
      FROM public.recap_snapshots
      WHERE period_type = p_period_type
        AND period_key = v_bounds.period_key
        AND scope = 'user'
        AND user_id = v_uid;
    ELSE
      SELECT * INTO v_cached
      FROM public.recap_snapshots
      WHERE period_type = p_period_type
        AND period_key = v_bounds.period_key
        AND scope = 'global';
    END IF;

    IF FOUND THEN
      RETURN jsonb_build_object(
        'period_type', v_cached.period_type,
        'period_key', v_cached.period_key,
        'scope', v_cached.scope,
        'period_start', v_cached.period_start,
        'period_end', v_cached.period_end,
        'expires_at', v_cached.expires_at,
        'is_completed', true,
        'cached', true,
        'stats', v_cached.stats
      );
    END IF;
  END IF;

  v_start_day := (v_bounds.period_start AT TIME ZONE 'Europe/Berlin')::DATE;
  v_end_day := ((v_bounds.period_end - INTERVAL '1 second') AT TIME ZONE 'Europe/Berlin')::DATE;

  IF p_scope = 'user' THEN
    SELECT COALESCE(SUM(ph.pack_count), 0)::BIGINT
    INTO v_packs_opened
    FROM public.pack_history ph
    WHERE ph.user_id = v_uid
      AND ph.created_at >= v_bounds.period_start
      AND ph.created_at < v_bounds.period_end;

    SELECT
      COUNT(*)::BIGINT,
      COUNT(*) FILTER (WHERE fv.slug = 'holo')::BIGINT,
      COUNT(*) FILTER (WHERE fv.slug = 'bommel')::BIGINT,
      COUNT(*) FILTER (WHERE r.sort_order <= 4)::BIGINT
    INTO v_cards_pulled, v_holo_pulls, v_bommel_pulls, v_rare_plus_pulls
    FROM public.pack_history ph
    CROSS JOIN LATERAL jsonb_array_elements(ph.pulled_cards) AS item
    JOIN public.cards c ON c.id = (item ->> 'card_id')::UUID
    JOIN public.rarities r ON r.id = (item ->> 'rarity_id')::UUID
    JOIN public.finish_variants fv ON fv.id = (item ->> 'finish_id')::UUID
    WHERE ph.user_id = v_uid
      AND ph.created_at >= v_bounds.period_start
      AND ph.created_at < v_bounds.period_end;

    SELECT jsonb_build_object(
      'card_id', c.id,
      'card_name', c.name,
      'rank', c.rank,
      'image_path', c.image_path,
      'rarity_id', r.id,
      'rarity_slug', r.slug,
      'rarity_name_de', r.name_de,
      'rarity_name_en', r.name_en,
      'finish_id', fv.id,
      'finish_slug', fv.slug,
      'finish_name_de', fv.name_de,
      'finish_name_en', fv.name_en,
      'mint_number', COALESCE((item ->> 'mint_number')::INTEGER, 0),
      'points', ROUND(COALESCE(c.custom_point_value, r.base_point_value) * fv.point_multiplier)::INTEGER
    )
    INTO v_luckiest
    FROM public.pack_history ph
    CROSS JOIN LATERAL jsonb_array_elements(ph.pulled_cards) AS item
    JOIN public.cards c ON c.id = (item ->> 'card_id')::UUID
    JOIN public.rarities r ON r.id = (item ->> 'rarity_id')::UUID
    JOIN public.finish_variants fv ON fv.id = (item ->> 'finish_id')::UUID
    WHERE ph.user_id = v_uid
      AND ph.created_at >= v_bounds.period_start
      AND ph.created_at < v_bounds.period_end
    ORDER BY
      (COALESCE(c.custom_point_value, r.base_point_value) * fv.point_multiplier) DESC,
      r.sort_order ASC,
      fv.tier_order DESC,
      c.rank ASC
    LIMIT 1;

    SELECT COUNT(*)::INTEGER
    INTO v_trades_completed
    FROM public.trades tr
    WHERE tr.status = 'accepted'
      AND (tr.sender_id = v_uid OR tr.receiver_id = v_uid)
      AND COALESCE(tr.completed_at, tr.updated_at) >= v_bounds.period_start
      AND COALESCE(tr.completed_at, tr.updated_at) < v_bounds.period_end;

    SELECT jsonb_build_object(
      'user_id', p.id,
      'username', p.username,
      'avatar_url', p.avatar_url,
      'name_color', p.name_color,
      'trade_count', t.cnt
    )
    INTO v_most_traded
    FROM (
      SELECT
        CASE WHEN tr.sender_id = v_uid THEN tr.receiver_id ELSE tr.sender_id END AS partner_id,
        COUNT(*)::INTEGER AS cnt
      FROM public.trades tr
      WHERE tr.status = 'accepted'
        AND (tr.sender_id = v_uid OR tr.receiver_id = v_uid)
        AND COALESCE(tr.completed_at, tr.updated_at) >= v_bounds.period_start
        AND COALESCE(tr.completed_at, tr.updated_at) < v_bounds.period_end
      GROUP BY partner_id
      ORDER BY cnt DESC
      LIMIT 1
    ) t
    JOIN public.profiles p ON p.id = t.partner_id;

    SELECT COALESCE(SUM(coins_earned), 0)::BIGINT
    INTO v_coins_earned
    FROM public.coin_earnings_daily
    WHERE user_id = v_uid
      AND day >= v_start_day
      AND day <= v_end_day;

    SELECT lb.rk INTO v_current_rank
    FROM (
      SELECT
        p.id,
        ROW_NUMBER() OVER (ORDER BY COALESCE(us.total_points, 0) DESC, p.username ASC)::INTEGER AS rk
      FROM public.profiles p
      LEFT JOIN public.user_stats us ON us.user_id = p.id
      WHERE p.status = 'approved'
        AND NOT COALESCE(p.is_invisible, false)
        AND p.is_leaderboard_permanently_banned = false
        AND (p.leaderboard_banned_until IS NULL OR p.leaderboard_banned_until <= now())
    ) lb
    WHERE lb.id = v_uid;

    SELECT (stats ->> 'current_rank')::INTEGER
    INTO v_prev_rank
    FROM public.recap_snapshots
    WHERE period_type = p_period_type
      AND period_key = v_bounds.prev_period_key
      AND scope = 'user'
      AND user_id = v_uid;

    IF v_prev_rank IS NOT NULL AND v_current_rank IS NOT NULL THEN
      v_rank_change := v_prev_rank - v_current_rank;
    END IF;

    v_stats := jsonb_build_object(
      'packs_opened', v_packs_opened,
      'cards_pulled', v_cards_pulled,
      'holo_pulls', v_holo_pulls,
      'bommel_pulls', v_bommel_pulls,
      'rare_plus_pulls', v_rare_plus_pulls,
      'trades_completed', v_trades_completed,
      'coins_earned', v_coins_earned,
      'current_rank', v_current_rank,
      'previous_rank', v_prev_rank,
      'rank_change', v_rank_change,
      'luckiest_pull', v_luckiest,
      'most_traded_friend', v_most_traded
    );

    IF v_bounds.is_completed THEN
      INSERT INTO public.recap_snapshots (
        period_type, period_key, scope, user_id, period_start, period_end, stats, expires_at
      )
      VALUES (
        p_period_type, v_bounds.period_key, 'user', v_uid,
        v_bounds.period_start, v_bounds.period_end, v_stats, v_bounds.expires_at
      )
      ON CONFLICT DO NOTHING;
    END IF;

  ELSE
    SELECT
      COALESCE(SUM(ph.pack_count), 0)::BIGINT,
      COUNT(DISTINCT ph.user_id)::INTEGER
    INTO v_packs_opened, v_active_players
    FROM public.pack_history ph
    JOIN public.profiles p ON p.id = ph.user_id AND NOT COALESCE(p.is_invisible, false)
    WHERE ph.created_at >= v_bounds.period_start
      AND ph.created_at < v_bounds.period_end;

    SELECT
      COUNT(*)::BIGINT,
      COUNT(*) FILTER (WHERE fv.slug = 'holo')::BIGINT,
      COUNT(*) FILTER (WHERE fv.slug = 'bommel')::BIGINT,
      COUNT(*) FILTER (WHERE r.sort_order <= 4)::BIGINT
    INTO v_cards_pulled, v_holo_pulls, v_bommel_pulls, v_rare_plus_pulls
    FROM public.pack_history ph
    JOIN public.profiles p ON p.id = ph.user_id AND NOT COALESCE(p.is_invisible, false)
    CROSS JOIN LATERAL jsonb_array_elements(ph.pulled_cards) AS item
    JOIN public.cards c ON c.id = (item ->> 'card_id')::UUID
    JOIN public.rarities r ON r.id = (item ->> 'rarity_id')::UUID
    JOIN public.finish_variants fv ON fv.id = (item ->> 'finish_id')::UUID
    WHERE ph.created_at >= v_bounds.period_start
      AND ph.created_at < v_bounds.period_end;

    SELECT jsonb_build_object(
      'card_id', c.id,
      'card_name', c.name,
      'rank', c.rank,
      'image_path', c.image_path,
      'rarity_id', r.id,
      'rarity_slug', r.slug,
      'rarity_name_de', r.name_de,
      'rarity_name_en', r.name_en,
      'finish_id', fv.id,
      'finish_slug', fv.slug,
      'finish_name_de', fv.name_de,
      'finish_name_en', fv.name_en,
      'mint_number', COALESCE((item ->> 'mint_number')::INTEGER, 0),
      'points', ROUND(COALESCE(c.custom_point_value, r.base_point_value) * fv.point_multiplier)::INTEGER,
      'puller_user_id', p.id,
      'puller_username', p.username
    )
    INTO v_luckiest
    FROM public.pack_history ph
    JOIN public.profiles p ON p.id = ph.user_id AND NOT COALESCE(p.is_invisible, false)
    CROSS JOIN LATERAL jsonb_array_elements(ph.pulled_cards) AS item
    JOIN public.cards c ON c.id = (item ->> 'card_id')::UUID
    JOIN public.rarities r ON r.id = (item ->> 'rarity_id')::UUID
    JOIN public.finish_variants fv ON fv.id = (item ->> 'finish_id')::UUID
    WHERE ph.created_at >= v_bounds.period_start
      AND ph.created_at < v_bounds.period_end
    ORDER BY
      (COALESCE(c.custom_point_value, r.base_point_value) * fv.point_multiplier) DESC,
      r.sort_order ASC,
      fv.tier_order DESC,
      c.rank ASC
    LIMIT 1;

    SELECT COUNT(*)::INTEGER
    INTO v_trades_completed
    FROM public.trades tr
    JOIN public.profiles ps ON ps.id = tr.sender_id AND NOT COALESCE(ps.is_invisible, false)
    JOIN public.profiles pr ON pr.id = tr.receiver_id AND NOT COALESCE(pr.is_invisible, false)
    WHERE tr.status = 'accepted'
      AND COALESCE(tr.completed_at, tr.updated_at) >= v_bounds.period_start
      AND COALESCE(tr.completed_at, tr.updated_at) < v_bounds.period_end;

    SELECT jsonb_build_object(
      'user_id', p.id,
      'username', p.username,
      'avatar_url', p.avatar_url,
      'name_color', p.name_color,
      'trade_count', t.cnt
    )
    INTO v_most_traded
    FROM (
      SELECT uid, COUNT(*)::INTEGER AS cnt
      FROM (
        SELECT tr.sender_id AS uid
        FROM public.trades tr
        JOIN public.profiles ps ON ps.id = tr.sender_id AND NOT COALESCE(ps.is_invisible, false)
        WHERE tr.status = 'accepted'
          AND COALESCE(tr.completed_at, tr.updated_at) >= v_bounds.period_start
          AND COALESCE(tr.completed_at, tr.updated_at) < v_bounds.period_end
        UNION ALL
        SELECT tr.receiver_id AS uid
        FROM public.trades tr
        JOIN public.profiles pr ON pr.id = tr.receiver_id AND NOT COALESCE(pr.is_invisible, false)
        WHERE tr.status = 'accepted'
          AND COALESCE(tr.completed_at, tr.updated_at) >= v_bounds.period_start
          AND COALESCE(tr.completed_at, tr.updated_at) < v_bounds.period_end
      ) all_sides
      GROUP BY uid
      ORDER BY cnt DESC
      LIMIT 1
    ) t
    JOIN public.profiles p ON p.id = t.uid;

    SELECT jsonb_build_object(
      'user_id', p.id,
      'username', p.username,
      'avatar_url', p.avatar_url,
      'name_color', p.name_color,
      'packs_opened', t.packs_sum
    )
    INTO v_top_collector
    FROM (
      SELECT ph.user_id, SUM(ph.pack_count)::INTEGER AS packs_sum
      FROM public.pack_history ph
      JOIN public.profiles p ON p.id = ph.user_id AND NOT COALESCE(p.is_invisible, false)
      WHERE ph.created_at >= v_bounds.period_start
        AND ph.created_at < v_bounds.period_end
      GROUP BY ph.user_id
      ORDER BY packs_sum DESC
      LIMIT 1
    ) t
    JOIN public.profiles p ON p.id = t.user_id;

    SELECT COALESCE(SUM(ced.coins_earned), 0)::BIGINT
    INTO v_coins_earned
    FROM public.coin_earnings_daily ced
    JOIN public.profiles p ON p.id = ced.user_id AND NOT COALESCE(p.is_invisible, false)
    WHERE ced.day >= v_start_day
      AND ced.day <= v_end_day;

    v_stats := jsonb_build_object(
      'packs_opened', v_packs_opened,
      'cards_pulled', v_cards_pulled,
      'holo_pulls', v_holo_pulls,
      'bommel_pulls', v_bommel_pulls,
      'rare_plus_pulls', v_rare_plus_pulls,
      'trades_completed', v_trades_completed,
      'coins_earned', v_coins_earned,
      'active_players', v_active_players,
      'luckiest_pull', v_luckiest,
      'most_traded_friend', v_most_traded,
      'top_collector', v_top_collector
    );

    IF v_bounds.is_completed THEN
      INSERT INTO public.recap_snapshots (
        period_type, period_key, scope, user_id, period_start, period_end, stats, expires_at
      )
      VALUES (
        p_period_type, v_bounds.period_key, 'global', NULL,
        v_bounds.period_start, v_bounds.period_end, v_stats, v_bounds.expires_at
      )
      ON CONFLICT DO NOTHING;
    END IF;
  END IF;

  RETURN jsonb_build_object(
    'period_type', p_period_type,
    'period_key', v_bounds.period_key,
    'scope', p_scope,
    'period_start', v_bounds.period_start,
    'period_end', v_bounds.period_end,
    'expires_at', v_bounds.expires_at,
    'is_completed', v_bounds.is_completed,
    'cached', false,
    'stats', v_stats
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_recap_wrapped(TEXT, TEXT, TEXT, BOOLEAN) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_available_recaps(
  p_period_type TEXT,
  p_scope TEXT DEFAULT 'user'
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_latest RECORD;
  v_saved JSONB := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_latest
  FROM public.compute_recap_period_bounds(p_period_type, NULL, false);

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_saved
  FROM (
    SELECT period_key, period_start, period_end, expires_at
    FROM public.recap_snapshots
    WHERE period_type = p_period_type
      AND scope = p_scope
      AND (p_scope = 'global' OR user_id = v_uid)
      AND (expires_at IS NULL OR expires_at >= now())
    ORDER BY period_start DESC
    LIMIT 24
  ) t;

  RETURN jsonb_build_object(
    'latest_completed_key', v_latest.period_key,
    'latest_completed_start', v_latest.period_start,
    'latest_completed_end', v_latest.period_end,
    'saved_periods', v_saved
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.list_available_recaps(TEXT, TEXT) TO authenticated;
