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
  v_total_dismantle INTEGER;
  v_max_target_sort INTEGER;
  v_source_rarity public.rarities%ROWTYPE;
  v_target_rarity public.rarities%ROWTYPE;
  v_source_finish public.finish_variants%ROWTYPE;
  v_output_finish public.finish_variants%ROWTYPE;
  v_tier1_finish public.finish_variants%ROWTYPE;
  v_tier2_finish public.finish_variants%ROWTYPE;
  v_next_finish public.finish_variants%ROWTYPE;
  v_chance_pct INTEGER;
  v_success BOOLEAN;
  v_total_weight NUMERIC;
  v_roll NUMERIC;
  v_acc NUMERIC;
  v_finish_roll NUMERIC;
  v_result_card public.cards%ROWTYPE;
  v_mint_number INTEGER;
  v_new_user_card_id UUID;
  v_salvage_coins INTEGER := 0;
  v_new_balance INTEGER;
  v_result_payload JSONB := NULL;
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
    MIN(uc.finish_id::TEXT)::UUID,
    COALESCE(SUM(FLOOR(COALESCE(c.custom_dismantle_coins, r.base_dismantle_coins) * fv.dismantle_multiplier)), 0)::INTEGER
  INTO
    v_owned_count,
    v_distinct_rarities,
    v_distinct_finishes,
    v_has_favorite,
    v_source_rarity_id,
    v_source_finish_id,
    v_total_dismantle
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
  v_new_balance := v_profile.bommel_coins;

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

    v_output_finish := v_source_finish;

    IF v_source_finish.tier_order = 0 THEN
      SELECT * INTO v_tier1_finish
      FROM public.finish_variants
      WHERE is_active = true AND tier_order = 1
      ORDER BY tier_order ASC
      LIMIT 1;

      SELECT * INTO v_tier2_finish
      FROM public.finish_variants
      WHERE is_active = true AND tier_order = 2
      ORDER BY tier_order ASC
      LIMIT 1;

      v_finish_roll := random() * 100.0;
      IF v_finish_roll < 0.5 AND v_tier2_finish.id IS NOT NULL THEN
        v_output_finish := v_tier2_finish;
      ELSIF v_finish_roll < 5.5 AND v_tier1_finish.id IS NOT NULL THEN
        v_output_finish := v_tier1_finish;
      END IF;
    ELSE
      SELECT * INTO v_next_finish
      FROM public.finish_variants
      WHERE is_active = true AND tier_order > v_source_finish.tier_order
      ORDER BY tier_order ASC
      LIMIT 1;

      IF v_next_finish.id IS NOT NULL AND (random() * 100.0) < 15.0 THEN
        v_output_finish := v_next_finish;
      END IF;
    END IF;

    UPDATE public.cards
    SET mint_counter = mint_counter + 1
    WHERE id = v_result_card.id
    RETURNING mint_counter INTO v_mint_number;

    INSERT INTO public.user_cards (
      user_id, card_id, finish_id, mint_number, rank_when_obtained, original_owner_id, origin
    )
    VALUES (
      v_uid, v_result_card.id, v_output_finish.id, v_mint_number, v_result_card.rank, v_uid, 'fusion'
    )
    RETURNING id INTO v_new_user_card_id;

    IF v_target_rarity.triggers_announcement
       AND v_profile.announce_rare_pulls
       AND NOT COALESCE(v_profile.is_invisible, false) THEN
      INSERT INTO public.rare_pulls_feed (user_id, card_id, finish_id, rarity_id, mint_number)
      VALUES (v_uid, v_result_card.id, v_output_finish.id, v_target_rarity.id, v_mint_number);
    END IF;

    v_result_payload := jsonb_build_object(
      'user_card_id', v_new_user_card_id,
      'card_id', v_result_card.id,
      'rarity_id', v_target_rarity.id,
      'finish_id', v_output_finish.id,
      'mint_number', v_mint_number,
      'obtained_at', now(),
      'upgraded_finish', (v_output_finish.tier_order > v_source_finish.tier_order)
    );
  ELSE
    v_salvage_coins := GREATEST(1, FLOOR(v_total_dismantle * 0.25))::INTEGER;
    UPDATE public.profiles
    SET bommel_coins = bommel_coins + v_salvage_coins,
        updated_at = now()
    WHERE id = v_uid
    RETURNING bommel_coins INTO v_new_balance;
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
    'salvage_coins', v_salvage_coins,
    'new_balance', v_new_balance,
    'result_card', v_result_payload
  );

  INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response)
  VALUES (p_idempotency_key, v_uid, 'fuse_cards', v_response);

  RETURN v_response;
END;
$$;

GRANT EXECUTE ON FUNCTION public.fuse_cards(UUID[], UUID) TO authenticated;
