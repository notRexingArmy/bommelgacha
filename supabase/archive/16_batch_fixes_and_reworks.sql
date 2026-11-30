ALTER TABLE public.user_cards
  ADD COLUMN IF NOT EXISTS is_locked BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS is_mint_hidden BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS profile_section_order TEXT[] NOT NULL DEFAULT ARRAY['favorites', 'rarest', 'recent', 'wishlist'];

CREATE OR REPLACE FUNCTION public.toggle_card_lock(
  p_user_card_id UUID,
  p_is_locked BOOLEAN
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
  SET is_locked = COALESCE(p_is_locked, false)
  WHERE id = p_user_card_id AND user_id = v_uid;
END;
$$;

GRANT EXECUTE ON FUNCTION public.toggle_card_lock(UUID, BOOLEAN) TO authenticated;

DO $$
DECLARE
  v_row RECORD;
BEGIN
  FOR v_row IN
    SELECT uc.id, uc.card_id, uc.mint_number
    FROM public.user_cards uc
    JOIN public.profiles p ON p.id = uc.user_id
    WHERE COALESCE(p.is_invisible, false) = true
      AND COALESCE(uc.is_mint_hidden, false) = false
    ORDER BY uc.card_id, uc.mint_number DESC, uc.id DESC
  LOOP
    UPDATE public.user_cards
    SET is_mint_hidden = true
    WHERE id = v_row.id;

    UPDATE public.user_cards
    SET mint_number = mint_number - 1
    WHERE card_id = v_row.card_id
      AND COALESCE(is_mint_hidden, false) = false
      AND mint_number > v_row.mint_number;

    UPDATE public.cards
    SET mint_counter = GREATEST(0, mint_counter - 1)
    WHERE id = v_row.card_id;
  END LOOP;
END $$;

DROP FUNCTION IF EXISTS public.update_my_profile_customization(TEXT, TEXT, TEXT, BOOLEAN, TEXT, UUID, TEXT, TEXT, INTEGER);
DROP FUNCTION IF EXISTS public.update_my_profile_customization(TEXT, TEXT, TEXT, BOOLEAN, TEXT, UUID, TEXT, TEXT, INTEGER, INTEGER);
DROP FUNCTION IF EXISTS public.update_my_profile_customization(TEXT, TEXT, TEXT, BOOLEAN, TEXT, UUID, TEXT, TEXT, INTEGER, INTEGER, TEXT[]);

CREATE OR REPLACE FUNCTION public.update_my_profile_customization(
  p_theme_color TEXT,
  p_name_color TEXT,
  p_name_gradient_to TEXT,
  p_name_glow BOOLEAN,
  p_banner_mode TEXT,
  p_banner_card_id UUID,
  p_banner_gradient_from TEXT,
  p_banner_gradient_to TEXT,
  p_banner_position_y INTEGER,
  p_banner_zoom INTEGER DEFAULT 100,
  p_section_order TEXT[] DEFAULT NULL
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_cur public.profiles%ROWTYPE;
  v_updated public.profiles%ROWTYPE;
  v_clean_order TEXT[];
  v_valid_keys TEXT[] := ARRAY['favorites', 'rarest', 'recent', 'wishlist'];
  v_k TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_cur FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;
  IF v_cur.profile_edit_banned_until IS NOT NULL AND v_cur.profile_edit_banned_until > now() THEN
    RAISE EXCEPTION 'Profile editing is temporarily restricted';
  END IF;
  IF p_banner_mode NOT IN ('default', 'gradient', 'card') THEN
    RAISE EXCEPTION 'Invalid banner mode';
  END IF;
  IF p_theme_color IS NOT NULL AND p_theme_color !~ '^#[0-9a-fA-F]{6}$' THEN
    RAISE EXCEPTION 'Invalid theme color';
  END IF;
  IF p_name_color IS NOT NULL AND p_name_color !~ '^#[0-9a-fA-F]{6}$' THEN
    RAISE EXCEPTION 'Invalid name color';
  END IF;
  IF p_name_gradient_to IS NOT NULL AND p_name_gradient_to !~ '^#[0-9a-fA-F]{6}$' THEN
    RAISE EXCEPTION 'Invalid gradient color';
  END IF;
  IF p_banner_gradient_from IS NOT NULL AND p_banner_gradient_from !~ '^#[0-9a-fA-F]{6}$' THEN
    RAISE EXCEPTION 'Invalid banner gradient color';
  END IF;
  IF p_banner_gradient_to IS NOT NULL AND p_banner_gradient_to !~ '^#[0-9a-fA-F]{6}$' THEN
    RAISE EXCEPTION 'Invalid banner gradient color';
  END IF;
  IF p_banner_mode = 'card' AND p_banner_card_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.user_cards WHERE user_id = v_uid AND card_id = p_banner_card_id
    ) THEN
      RAISE EXCEPTION 'You must own the selected banner card';
    END IF;
  END IF;

  IF p_section_order IS NOT NULL THEN
    v_clean_order := ARRAY[]::TEXT[];
    FOREACH v_k IN ARRAY p_section_order LOOP
      IF v_k = ANY(v_valid_keys) AND NOT (v_k = ANY(v_clean_order)) THEN
        v_clean_order := array_append(v_clean_order, v_k);
      END IF;
    END LOOP;
    FOREACH v_k IN ARRAY v_valid_keys LOOP
      IF NOT (v_k = ANY(v_clean_order)) THEN
        v_clean_order := array_append(v_clean_order, v_k);
      END IF;
    END LOOP;
  ELSE
    v_clean_order := COALESCE(v_cur.profile_section_order, v_valid_keys);
  END IF;

  UPDATE public.profiles
  SET theme_color = p_theme_color,
      name_color = p_name_color,
      name_gradient_to = p_name_gradient_to,
      name_glow = COALESCE(p_name_glow, false),
      banner_mode = p_banner_mode,
      banner_card_id = CASE WHEN p_banner_mode = 'card' THEN p_banner_card_id ELSE NULL END,
      banner_gradient_from = p_banner_gradient_from,
      banner_gradient_to = p_banner_gradient_to,
      banner_position_y = GREATEST(0, LEAST(100, COALESCE(p_banner_position_y, 50))),
      banner_zoom = GREATEST(100, LEAST(300, COALESCE(p_banner_zoom, 100))),
      profile_section_order = v_clean_order,
      updated_at = now()
  WHERE id = v_uid
  RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_my_profile_customization(TEXT, TEXT, TEXT, BOOLEAN, TEXT, UUID, TEXT, TEXT, INTEGER, INTEGER, TEXT[]) TO authenticated;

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

      IF v_rarity.triggers_announcement
         AND v_profile.announce_rare_pulls
         AND NOT v_is_invisible THEN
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

CREATE OR REPLACE FUNCTION public.fuse_cards(
  p_user_card_ids UUID[],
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
  v_card_ids UUID[];
  v_count INTEGER;
  v_owned_count INTEGER;
  v_distinct_rarities INTEGER;
  v_distinct_finishes INTEGER;
  v_has_favorite BOOLEAN;
  v_source_rarity_id UUID;
  v_source_finish_id UUID;
  v_max_target_sort INTEGER;
  v_source_rarity public.rarities%ROWTYPE;
  v_target_rarity public.rarities%ROWTYPE;
  v_source_finish public.finish_variants%ROWTYPE;
  v_chance_pct INTEGER;
  v_success BOOLEAN;
  v_total_weight NUMERIC;
  v_roll NUMERIC;
  v_acc NUMERIC;
  v_result_card public.cards%ROWTYPE;
  v_mint_number INTEGER;
  v_new_user_card_id UUID;
  v_result_payload JSONB := NULL;
  v_response JSONB;
  v_is_invisible BOOLEAN := false;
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

  v_is_invisible := COALESCE(v_profile.is_invisible, false);

  SELECT response INTO v_existing
  FROM public.idempotency_keys
  WHERE key = p_idempotency_key AND user_id = v_uid AND rpc_name = 'fuse_cards';
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  SELECT ARRAY(SELECT DISTINCT unnest(COALESCE(p_user_card_ids, ARRAY[]::UUID[]))) INTO v_card_ids;
  v_count := COALESCE(array_length(v_card_ids, 1), 0);

  IF v_count < 5 OR v_count > 9 THEN
    RAISE EXCEPTION 'Select between 5 and 9 cards to fuse';
  END IF;

  PERFORM 1 FROM public.user_cards WHERE id = ANY(v_card_ids) AND user_id = v_uid FOR UPDATE;

  SELECT
    COUNT(*)::INTEGER,
    COUNT(DISTINCT c.rarity_id)::INTEGER,
    COUNT(DISTINCT uc.finish_id)::INTEGER,
    COALESCE(BOOL_OR(uc.is_favorite), false),
    MIN(c.rarity_id::TEXT)::UUID,
    MIN(uc.finish_id::TEXT)::UUID
  INTO
    v_owned_count,
    v_distinct_rarities,
    v_distinct_finishes,
    v_has_favorite,
    v_source_rarity_id,
    v_source_finish_id
  FROM public.user_cards uc
  JOIN public.cards c ON c.id = uc.card_id AND c.status = 'active'
  JOIN public.rarities r ON r.id = c.rarity_id AND r.is_active = true
  JOIN public.finish_variants fv ON fv.id = uc.finish_id AND fv.is_active = true
  WHERE uc.id = ANY(v_card_ids)
    AND uc.user_id = v_uid;

  IF v_owned_count <> v_count THEN
    RAISE EXCEPTION 'Some selected cards are no longer available';
  END IF;

  IF v_has_favorite THEN
    RAISE EXCEPTION 'Favorited cards cannot be fused';
  END IF;

  IF v_distinct_rarities <> 1 THEN
    RAISE EXCEPTION 'All cards must be the same rarity';
  END IF;

  IF v_distinct_finishes <> 1 THEN
    RAISE EXCEPTION 'All cards must have the same finish';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.trade_items ti
    JOIN public.trades t ON t.id = ti.trade_id
    WHERE t.status = 'pending'
      AND ti.user_card_id = ANY(v_card_ids)
  ) THEN
    RAISE EXCEPTION 'Cards in a pending trade cannot be fused';
  END IF;

  SELECT sort_order INTO v_max_target_sort
  FROM public.rarities
  WHERE slug = 'legendary'
  ORDER BY sort_order ASC
  LIMIT 1;
  v_max_target_sort := COALESCE(v_max_target_sort, 4);

  SELECT * INTO v_source_rarity FROM public.rarities WHERE id = v_source_rarity_id;
  IF NOT FOUND OR v_source_rarity.sort_order <= v_max_target_sort THEN
    RAISE EXCEPTION 'Cards of this rarity cannot be fused further';
  END IF;

  SELECT r.* INTO v_target_rarity
  FROM public.rarities r
  WHERE r.is_active = true
    AND r.sort_order < v_source_rarity.sort_order
    AND r.sort_order >= v_max_target_sort
    AND EXISTS (
      SELECT 1 FROM public.cards c
      WHERE c.rarity_id = r.id
        AND c.status = 'active'
        AND NOT c.is_hidden
        AND (
          (c.custom_drop_rate IS NOT NULL AND c.custom_drop_rate > 0)
          OR COALESCE(c.custom_drop_weight, 1) > 0
        )
    )
  ORDER BY r.sort_order DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No eligible target rarity available for fusion';
  END IF;

  SELECT * INTO v_source_finish FROM public.finish_variants WHERE id = v_source_finish_id;

  DELETE FROM public.user_cards WHERE id = ANY(v_card_ids) AND user_id = v_uid;

  v_chance_pct := LEAST(90, v_count * 10);
  v_success := (random() * 100.0) < v_chance_pct;

  IF v_success THEN
    SELECT COALESCE(SUM(GREATEST(0.0001, COALESCE(c.custom_drop_weight, 1))), 0)
    INTO v_total_weight
    FROM public.cards c
    WHERE c.rarity_id = v_target_rarity.id
      AND c.status = 'active'
      AND NOT c.is_hidden
      AND (
        (c.custom_drop_rate IS NOT NULL AND c.custom_drop_rate > 0)
        OR COALESCE(c.custom_drop_weight, 1) > 0
      );

    v_roll := random() * v_total_weight;
    v_acc := 0;

    FOR v_result_card IN
      SELECT c.*
      FROM public.cards c
      WHERE c.rarity_id = v_target_rarity.id
        AND c.status = 'active'
        AND NOT c.is_hidden
        AND (
          (c.custom_drop_rate IS NOT NULL AND c.custom_drop_rate > 0)
          OR COALESCE(c.custom_drop_weight, 1) > 0
        )
      ORDER BY c.rank ASC
    LOOP
      v_acc := v_acc + GREATEST(0.0001, COALESCE(v_result_card.custom_drop_weight, 1));
      IF v_roll <= v_acc THEN
        EXIT;
      END IF;
    END LOOP;

    IF v_is_invisible THEN
      SELECT GREATEST(1, COALESCE(mint_counter, 0) + 1)
      INTO v_mint_number
      FROM public.cards
      WHERE id = v_result_card.id;

      INSERT INTO public.user_cards (
        user_id, card_id, finish_id, mint_number, rank_when_obtained, original_owner_id, origin, is_mint_hidden
      )
      VALUES (
        v_uid, v_result_card.id, v_source_finish.id, v_mint_number, v_result_card.rank, v_uid, 'fusion', true
      )
      RETURNING id INTO v_new_user_card_id;
    ELSE
      UPDATE public.cards
      SET mint_counter = mint_counter + 1
      WHERE id = v_result_card.id
      RETURNING mint_counter INTO v_mint_number;

      INSERT INTO public.user_cards (
        user_id, card_id, finish_id, mint_number, rank_when_obtained, original_owner_id, origin, is_mint_hidden
      )
      VALUES (
        v_uid, v_result_card.id, v_source_finish.id, v_mint_number, v_result_card.rank, v_uid, 'fusion', false
      )
      RETURNING id INTO v_new_user_card_id;
    END IF;

    IF v_target_rarity.triggers_announcement
       AND v_profile.announce_rare_pulls
       AND NOT v_is_invisible THEN
      INSERT INTO public.rare_pulls_feed (user_id, card_id, finish_id, rarity_id, mint_number)
      VALUES (v_uid, v_result_card.id, v_source_finish.id, v_target_rarity.id, v_mint_number);
    END IF;

    v_result_payload := jsonb_build_object(
      'user_card_id', v_new_user_card_id,
      'card_id', v_result_card.id,
      'rarity_id', v_target_rarity.id,
      'finish_id', v_source_finish.id,
      'mint_number', v_mint_number,
      'obtained_at', now(),
      'upgraded_finish', false
    );
  END IF;

  PERFORM public.recalculate_user_stats(v_uid);
  PERFORM public.evaluate_user_badges(v_uid);

  v_response := jsonb_build_object(
    'success', v_success,
    'chance_pct', v_chance_pct,
    'consumed_count', v_count,
    'source_rarity_id', v_source_rarity.id,
    'target_rarity_id', v_target_rarity.id,
    'source_finish_id', v_source_finish.id,
    'salvage_coins', 0,
    'new_balance', v_profile.bommel_coins,
    'result_card', v_result_payload
  );

  INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response)
  VALUES (p_idempotency_key, v_uid, 'fuse_cards', v_response);

  RETURN v_response;
END;
$$;

GRANT EXECUTE ON FUNCTION public.fuse_cards(UUID[], UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_moderate_user(
  p_target_user_id UUID,
  p_action TEXT,
  p_payload JSONB DEFAULT '{}'::jsonb
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_target public.profiles%ROWTYPE;
  v_card public.cards%ROWTYPE;
  v_mint INTEGER;
  v_requested_mint INTEGER;
  v_slot INTEGER;
  v_uc_id UUID;
  v_next_invisible BOOLEAN;
  v_row RECORD;
BEGIN
  SELECT * INTO v_target FROM public.profiles WHERE id = p_target_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target user not found';
  END IF;

  IF p_action = 'adjust_economy' THEN
    UPDATE public.profiles
    SET bommel_coins = GREATEST(0, bommel_coins + COALESCE((p_payload ->> 'coins_delta')::INTEGER, 0)),
        packs_stored = GREATEST(0, packs_stored + COALESCE((p_payload ->> 'packs_delta')::INTEGER, 0)),
        last_pack_regen_at = CASE
          WHEN COALESCE((p_payload ->> 'reset_timer')::BOOLEAN, false) THEN now()
          ELSE last_pack_regen_at
        END,
        updated_at = now()
    WHERE id = p_target_user_id;

  ELSIF p_action = 'grant_card' THEN
    SELECT * INTO v_card
    FROM public.cards
    WHERE id = (p_payload ->> 'card_id')::UUID
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Card not found';
    END IF;

    v_requested_mint := NULLIF(COALESCE((p_payload ->> 'mint_number')::INTEGER, 0), 0);

    IF COALESCE(v_target.is_invisible, false) THEN
      v_mint := COALESCE(GREATEST(1, v_requested_mint), GREATEST(1, COALESCE(v_card.mint_counter, 0) + 1));

      INSERT INTO public.user_cards (
        user_id, card_id, finish_id, mint_number, rank_when_obtained, original_owner_id, origin, is_mint_hidden
      )
      VALUES (
        p_target_user_id,
        v_card.id,
        (p_payload ->> 'finish_id')::UUID,
        v_mint,
        v_card.rank,
        p_target_user_id,
        'admin',
        true
      );
    ELSE
      IF v_requested_mint IS NOT NULL AND v_requested_mint >= 1 THEN
        v_slot := v_requested_mint;

        UPDATE public.user_cards
        SET mint_number = mint_number + 1
        WHERE card_id = v_card.id
          AND COALESCE(is_mint_hidden, false) = false
          AND mint_number >= v_slot;

        UPDATE public.cards
        SET mint_counter = GREATEST(COALESCE(mint_counter, 0) + 1, v_slot)
        WHERE id = v_card.id;

        v_mint := v_slot;
      ELSE
        UPDATE public.cards
        SET mint_counter = mint_counter + 1
        WHERE id = v_card.id
        RETURNING mint_counter INTO v_mint;
      END IF;

      INSERT INTO public.user_cards (
        user_id, card_id, finish_id, mint_number, rank_when_obtained, original_owner_id, origin, is_mint_hidden
      )
      VALUES (
        p_target_user_id,
        v_card.id,
        (p_payload ->> 'finish_id')::UUID,
        v_mint,
        v_card.rank,
        p_target_user_id,
        'admin',
        false
      );
    END IF;

    PERFORM public.recalculate_user_stats(p_target_user_id);

  ELSIF p_action = 'remove_card' THEN
    v_uc_id := (p_payload ->> 'user_card_id')::UUID;
    PERFORM public.cancel_pending_trades_for_cards(ARRAY[v_uc_id], 'removed_by_admin');
    DELETE FROM public.user_cards WHERE id = v_uc_id AND user_id = p_target_user_id;
    PERFORM public.recalculate_user_stats(p_target_user_id);

  ELSIF p_action = 'update_profile' THEN
    UPDATE public.profiles
    SET username = COALESCE(NULLIF(trim(p_payload ->> 'username'), ''), username),
        bio = COALESCE(p_payload ->> 'bio', bio),
        updated_at = now()
    WHERE id = p_target_user_id;

  ELSIF p_action = 'set_bans' THEN
    UPDATE public.profiles
    SET trade_banned_until = CASE
          WHEN p_payload ? 'trade_banned_until' THEN (p_payload ->> 'trade_banned_until')::TIMESTAMPTZ
          ELSE trade_banned_until
        END,
        profile_edit_banned_until = CASE
          WHEN p_payload ? 'profile_edit_banned_until' THEN (p_payload ->> 'profile_edit_banned_until')::TIMESTAMPTZ
          ELSE profile_edit_banned_until
        END,
        card_request_banned_until = CASE
          WHEN p_payload ? 'card_request_banned_until' THEN (p_payload ->> 'card_request_banned_until')::TIMESTAMPTZ
          ELSE card_request_banned_until
        END,
        is_card_request_permanently_banned = CASE
          WHEN p_payload ? 'is_card_request_permanently_banned' THEN COALESCE((p_payload ->> 'is_card_request_permanently_banned')::BOOLEAN, false)
          ELSE is_card_request_permanently_banned
        END,
        leaderboard_banned_until = CASE
          WHEN p_payload ? 'leaderboard_banned_until' THEN (p_payload ->> 'leaderboard_banned_until')::TIMESTAMPTZ
          ELSE leaderboard_banned_until
        END,
        is_leaderboard_permanently_banned = CASE
          WHEN p_payload ? 'is_leaderboard_permanently_banned' THEN COALESCE((p_payload ->> 'is_leaderboard_permanently_banned')::BOOLEAN, false)
          ELSE is_leaderboard_permanently_banned
        END,
        game_banned_until = CASE
          WHEN p_payload ? 'game_banned_until' THEN (p_payload ->> 'game_banned_until')::TIMESTAMPTZ
          ELSE game_banned_until
        END,
        is_permanently_banned = CASE
          WHEN p_payload ? 'is_permanently_banned' THEN COALESCE((p_payload ->> 'is_permanently_banned')::BOOLEAN, false)
          ELSE is_permanently_banned
        END,
        updated_at = now()
    WHERE id = p_target_user_id;

  ELSIF p_action = 'set_invisible' THEN
    v_next_invisible := COALESCE((p_payload ->> 'is_invisible')::BOOLEAN, false);

    IF v_next_invisible AND NOT COALESCE(v_target.is_invisible, false) THEN
      FOR v_row IN
        SELECT id, card_id, mint_number
        FROM public.user_cards
        WHERE user_id = p_target_user_id
          AND COALESCE(is_mint_hidden, false) = false
        ORDER BY card_id, mint_number DESC, id DESC
      LOOP
        UPDATE public.user_cards
        SET is_mint_hidden = true
        WHERE id = v_row.id;

        UPDATE public.user_cards
        SET mint_number = mint_number - 1
        WHERE card_id = v_row.card_id
          AND COALESCE(is_mint_hidden, false) = false
          AND mint_number > v_row.mint_number;

        UPDATE public.cards
        SET mint_counter = GREATEST(0, mint_counter - 1)
        WHERE id = v_row.card_id;
      END LOOP;

    ELSIF NOT v_next_invisible AND COALESCE(v_target.is_invisible, false) THEN
      FOR v_row IN
        SELECT id, card_id, mint_number
        FROM public.user_cards
        WHERE user_id = p_target_user_id
          AND COALESCE(is_mint_hidden, false) = true
        ORDER BY card_id, mint_number ASC, id ASC
      LOOP
        SELECT * INTO v_card FROM public.cards WHERE id = v_row.card_id FOR UPDATE;
        v_slot := GREATEST(1, LEAST(v_row.mint_number, COALESCE(v_card.mint_counter, 0) + 1));

        UPDATE public.user_cards
        SET mint_number = mint_number + 1
        WHERE card_id = v_row.card_id
          AND COALESCE(is_mint_hidden, false) = false
          AND mint_number >= v_slot;

        UPDATE public.user_cards
        SET mint_number = v_slot,
            is_mint_hidden = false
        WHERE id = v_row.id;

        UPDATE public.cards
        SET mint_counter = COALESCE(mint_counter, 0) + 1
        WHERE id = v_row.card_id;
      END LOOP;
    END IF;

    UPDATE public.profiles
    SET is_invisible = v_next_invisible,
        updated_at = now()
    WHERE id = p_target_user_id;

  ELSE
    RAISE EXCEPTION 'Unknown moderation action: %', p_action;
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'user_moderation_' || p_action, 'profile', p_target_user_id, p_payload);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_get_economy_dashboard()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin BOOLEAN;
  v_total_coins BIGINT := 0;
  v_total_players INTEGER := 0;
  v_online_players INTEGER := 0;
  v_total_packs BIGINT := 0;
  v_total_cards BIGINT := 0;
  v_total_trades INTEGER := 0;
  v_unpulled_count INTEGER := 0;
  v_online_users JSONB := '[]'::jsonb;
  v_top_holders JSONB;
  v_rarest_unpulled JSONB;
  v_most_traded JSONB;
  v_luckiest JSONB := '[]'::jsonb;
  v_unluckiest JSONB := '[]'::jsonb;
BEGIN
  PERFORM public.assert_helper_or_admin();
  v_is_admin := public.is_admin_user();

  SELECT
    COALESCE(SUM(p.bommel_coins), 0)::BIGINT,
    COUNT(*)::INTEGER,
    COUNT(*) FILTER (
      WHERE p.last_seen_at >= now() - INTERVAL '3 minutes'
        OR EXISTS (
          SELECT 1
          FROM public.user_sessions s
          WHERE s.user_id = p.id
            AND s.ended_at IS NULL
            AND s.last_active_at >= now() - INTERVAL '3 minutes'
        )
    )::INTEGER
  INTO v_total_coins, v_total_players, v_online_players
  FROM public.profiles p
  WHERE p.status = 'approved' AND NOT COALESCE(p.is_invisible, false);

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_online_users
  FROM (
    SELECT
      p.id AS user_id,
      p.username,
      p.avatar_url,
      p.role,
      p.name_color,
      p.last_seen_at
    FROM public.profiles p
    WHERE p.status = 'approved'
      AND NOT COALESCE(p.is_invisible, false)
      AND (
        p.last_seen_at >= now() - INTERVAL '3 minutes'
        OR EXISTS (
          SELECT 1
          FROM public.user_sessions s
          WHERE s.user_id = p.id
            AND s.ended_at IS NULL
            AND s.last_active_at >= now() - INTERVAL '3 minutes'
        )
      )
    ORDER BY p.last_seen_at DESC NULLS LAST, p.username ASC
  ) t;

  SELECT COALESCE(SUM(us.packs_opened), 0)::BIGINT
  INTO v_total_packs
  FROM public.user_stats us
  JOIN public.profiles p ON p.id = us.user_id AND NOT COALESCE(p.is_invisible, false);

  SELECT COUNT(*)::BIGINT
  INTO v_total_cards
  FROM public.user_cards uc
  JOIN public.profiles p ON p.id = uc.user_id AND NOT COALESCE(p.is_invisible, false);

  SELECT COUNT(*)::INTEGER
  INTO v_total_trades
  FROM public.trades tr
  JOIN public.profiles ps ON ps.id = tr.sender_id AND NOT COALESCE(ps.is_invisible, false)
  JOIN public.profiles pr ON pr.id = tr.receiver_id AND NOT COALESCE(pr.is_invisible, false)
  WHERE tr.status = 'accepted';

  SELECT COUNT(*)::INTEGER
  INTO v_unpulled_count
  FROM public.cards c
  WHERE c.status = 'active'
    AND NOT EXISTS (
      SELECT 1
      FROM public.user_cards uc
      JOIN public.profiles p ON p.id = uc.user_id
      WHERE uc.card_id = c.id
        AND NOT COALESCE(p.is_invisible, false)
    );

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_top_holders
  FROM (
    SELECT id AS user_id, username, bommel_coins, packs_stored
    FROM public.profiles
    WHERE status = 'approved' AND NOT COALESCE(is_invisible, false)
    ORDER BY bommel_coins DESC, username ASC
    LIMIT 8
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_rarest_unpulled
  FROM (
    SELECT
      c.id AS card_id,
      c.rank,
      c.name,
      r.id AS rarity_id,
      r.slug AS rarity_slug,
      r.name_de AS rarity_name_de,
      r.name_en AS rarity_name_en,
      r.sort_order,
      r.drop_rate,
      c.custom_drop_rate
    FROM public.cards c
    JOIN public.rarities r ON r.id = c.rarity_id
    WHERE c.status = 'active'
      AND NOT EXISTS (
        SELECT 1
        FROM public.user_cards uc
        JOIN public.profiles p ON p.id = uc.user_id
        WHERE uc.card_id = c.id
          AND NOT COALESCE(p.is_invisible, false)
      )
    ORDER BY r.sort_order ASC, c.rank ASC
    LIMIT 50
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_most_traded
  FROM (
    SELECT
      c.id AS card_id,
      c.rank,
      c.name,
      r.id AS rarity_id,
      r.name_de AS rarity_name_de,
      r.name_en AS rarity_name_en,
      COUNT(*)::INTEGER AS trade_count
    FROM public.trade_items ti
    JOIN public.trades tr ON tr.id = ti.trade_id AND tr.status = 'accepted'
    JOIN public.cards c ON c.id = ti.card_id
    JOIN public.rarities r ON r.id = c.rarity_id
    GROUP BY c.id, c.rank, c.name, r.id, r.name_de, r.name_en
    ORDER BY trade_count DESC, c.rank ASC
    LIMIT 15
  ) t;

  IF v_is_admin THEN
    WITH per_user AS (
      SELECT
        p.id AS user_id,
        p.username,
        COALESCE(us.packs_opened, 0)::INTEGER AS packs_opened,
        COALESCE(p.dry_streak_no_epic, 0)::INTEGER AS dry_streak_no_epic,
        COALESCE(COUNT(uc.id) FILTER (WHERE fv.slug = 'holo'), 0)::INTEGER AS holo_pulls,
        COALESCE(COUNT(uc.id) FILTER (WHERE fv.slug = 'bommel'), 0)::INTEGER AS bommel_pulls,
        COALESCE(COUNT(uc.id) FILTER (WHERE r.sort_order <= 4), 0)::INTEGER AS leg_plus_pulls,
        COALESCE(SUM(COALESCE(c.custom_point_value, r.base_point_value)::NUMERIC * fv.point_multiplier), 0)::NUMERIC AS raw_pull_value
      FROM public.profiles p
      LEFT JOIN public.user_stats us ON us.user_id = p.id
      LEFT JOIN public.user_cards uc
        ON uc.user_id = p.id
        AND uc.origin = 'pack'
        AND (uc.original_owner_id IS NULL OR uc.original_owner_id = p.id)
      LEFT JOIN public.cards c ON c.id = uc.card_id AND c.status = 'active'
      LEFT JOIN public.rarities r ON r.id = c.rarity_id
      LEFT JOIN public.finish_variants fv ON fv.id = uc.finish_id
      WHERE p.status = 'approved'
        AND NOT COALESCE(p.is_invisible, false)
        AND COALESCE(us.packs_opened, 0) >= 1
      GROUP BY p.id, p.username, us.packs_opened, p.dry_streak_no_epic
    ),
    scored AS (
      SELECT
        *,
        ROUND(raw_pull_value / GREATEST(1, packs_opened), 2) AS value_per_pack,
        AVG(raw_pull_value / GREATEST(1, packs_opened)) OVER () AS global_avg_vpp
      FROM per_user
    ),
    final_luck AS (
      SELECT
        user_id,
        username,
        packs_opened,
        holo_pulls,
        bommel_pulls,
        leg_plus_pulls,
        dry_streak_no_epic,
        value_per_pack,
        CASE
          WHEN global_avg_vpp > 0 THEN ROUND((value_per_pack / global_avg_vpp) * 100)::INTEGER
          ELSE 100
        END AS luck_score
      FROM scored
    )
    SELECT
      COALESCE((SELECT jsonb_agg(row_to_json(x)) FROM (SELECT * FROM final_luck ORDER BY luck_score DESC, value_per_pack DESC LIMIT 6) x), '[]'::jsonb),
      COALESCE((SELECT jsonb_agg(row_to_json(x)) FROM (SELECT * FROM final_luck ORDER BY luck_score ASC, dry_streak_no_epic DESC, value_per_pack ASC LIMIT 6) x), '[]'::jsonb)
    INTO v_luckiest, v_unluckiest;
  END IF;

  RETURN jsonb_build_object(
    'total_coins_in_circulation', v_total_coins,
    'average_coins', CASE WHEN v_total_players > 0 THEN ROUND(v_total_coins::NUMERIC / v_total_players)::INTEGER ELSE 0 END,
    'total_packs_opened', v_total_packs,
    'total_cards_owned', v_total_cards,
    'total_accepted_trades', v_total_trades,
    'total_players', v_total_players,
    'online_players', v_online_players,
    'online_users_list', v_online_users,
    'total_active_players', v_total_players,
    'unpulled_card_count', v_unpulled_count,
    'top_coin_holders', v_top_holders,
    'rarest_unpulled_cards', v_rarest_unpulled,
    'most_traded_cards', v_most_traded,
    'luckiest_users', v_luckiest,
    'unluckiest_users', v_unluckiest
  );
END;
$$;
