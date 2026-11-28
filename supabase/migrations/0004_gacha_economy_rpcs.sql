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

CREATE OR REPLACE FUNCTION public.recalculate_user_stats(p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total_points NUMERIC(14, 2);
  v_unique_cards INTEGER;
  v_total_cards INTEGER;
  v_finish_counts JSONB;
  v_packs_opened INTEGER;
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
      COALESCE(ROUND(SUM(raw_points / copy_n), 2), 0)::NUMERIC(14, 2) AS total_points,
      COUNT(DISTINCT card_id)::INTEGER AS unique_cards,
      COUNT(*)::INTEGER AS total_cards
    FROM ranked_copies
  ),
  finishes AS (
    SELECT COALESCE(jsonb_object_agg(finish_slug, cnt), '{}'::jsonb) AS finish_counts
    FROM (
      SELECT finish_slug, COUNT(*)::INTEGER AS cnt
      FROM ranked_copies
      GROUP BY finish_slug
    ) s
  )
  SELECT a.total_points, a.unique_cards, a.total_cards, f.finish_counts
  INTO v_total_points, v_unique_cards, v_total_cards, v_finish_counts
  FROM agg a, finishes f;

  SELECT COALESCE(SUM(pack_count), 0)::INTEGER
  INTO v_packs_opened
  FROM public.pack_history
  WHERE user_id = p_user_id;

  INSERT INTO public.user_stats (
    user_id, total_points, unique_cards, total_cards, finish_counts, packs_opened, updated_at
  )
  VALUES (
    p_user_id, v_total_points, v_unique_cards, v_total_cards, v_finish_counts, v_packs_opened, now()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    total_points = EXCLUDED.total_points,
    unique_cards = EXCLUDED.unique_cards,
    total_cards = EXCLUDED.total_cards,
    finish_counts = EXCLUDED.finish_counts,
    packs_opened = EXCLUDED.packs_opened,
    updated_at = now();
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_pending_trades_for_cards(
  p_user_card_ids UUID[],
  p_reason TEXT DEFAULT 'card_unavailable'
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_trade RECORD;
  v_count INTEGER := 0;
BEGIN
  IF p_user_card_ids IS NULL OR array_length(p_user_card_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  FOR v_trade IN
    SELECT DISTINCT t.id, t.sender_id, t.receiver_id
    FROM public.trades t
    JOIN public.trade_items ti ON ti.trade_id = t.id
    WHERE t.status = 'pending'
      AND ti.user_card_id = ANY(p_user_card_ids)
    ORDER BY t.id ASC
    FOR UPDATE OF t
  LOOP
    UPDATE public.trades
    SET status = 'cancelled',
        cancel_reason = p_reason,
        updated_at = now()
    WHERE id = v_trade.id;

    INSERT INTO public.notifications (user_id, type, title_key, payload)
    VALUES
      (v_trade.sender_id, 'trade_cancelled', 'notifications.tradeAutoCancelled', jsonb_build_object('trade_id', v_trade.id, 'reason', p_reason)),
      (v_trade.receiver_id, 'trade_cancelled', 'notifications.tradeAutoCancelled', jsonb_build_object('trade_id', v_trade.id, 'reason', p_reason));

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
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
  v_total_cards INTEGER;
  v_i INTEGER;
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

  SELECT response INTO v_existing
  FROM public.idempotency_keys
  WHERE key = p_idempotency_key AND user_id = v_uid AND rpc_name = 'open_packs';

  IF FOUND THEN
    RETURN v_existing;
  END IF;

  SELECT * INTO v_cfg FROM public.system_config WHERE id = 1;

  IF p_pack_count < 1 OR p_pack_count > v_cfg.pack_cap THEN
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

  IF v_lazy.packs_stored < p_pack_count THEN
    RAISE EXCEPTION 'Not enough packs available';
  END IF;

  v_new_packs := v_lazy.packs_stored - p_pack_count;
  v_new_regen_at := v_lazy.last_pack_regen_at;

  UPDATE public.profiles
  SET packs_stored = v_new_packs, last_pack_regen_at = v_new_regen_at, updated_at = now()
  WHERE id = v_uid;

  SELECT COALESCE(SUM(r.drop_rate), 0) INTO v_total_rarity_weight
  FROM public.rarities r
  WHERE r.is_active = true
    AND r.drop_rate > 0
    AND EXISTS (SELECT 1 FROM public.cards c WHERE c.rarity_id = r.id AND c.status = 'active');

  IF v_total_rarity_weight <= 0 THEN
    RAISE EXCEPTION 'No active cards available in catalog';
  END IF;

  v_total_cards := p_pack_count * v_pack_type.cards_per_pack;

  FOR v_i IN 1..v_total_cards LOOP
    v_roll := random() * v_total_rarity_weight;
    v_acc := 0;

    FOR v_rarity IN
      SELECT r.*
      FROM public.rarities r
      WHERE r.is_active = true
        AND r.drop_rate > 0
        AND EXISTS (SELECT 1 FROM public.cards c WHERE c.rarity_id = r.id AND c.status = 'active')
      ORDER BY r.sort_order ASC
    LOOP
      v_acc := v_acc + v_rarity.drop_rate;
      IF v_roll <= v_acc THEN
        EXIT;
      END IF;
    END LOOP;

    IF v_rarity.use_individual_card_weights THEN
      SELECT COALESCE(SUM(COALESCE(c.custom_drop_weight, 1)), 0) INTO v_total_card_weight
      FROM public.cards c
      WHERE c.rarity_id = v_rarity.id AND c.status = 'active';

      v_roll := random() * v_total_card_weight;
      v_acc := 0;

      FOR v_card IN
        SELECT c.* FROM public.cards c
        WHERE c.rarity_id = v_rarity.id AND c.status = 'active'
        ORDER BY c.rank ASC
      LOOP
        v_acc := v_acc + COALESCE(v_card.custom_drop_weight, 1);
        IF v_roll <= v_acc THEN
          EXIT;
        END IF;
      END LOOP;
    ELSE
      SELECT c.* INTO v_card
      FROM public.cards c
      WHERE c.rarity_id = v_rarity.id AND c.status = 'active'
      ORDER BY random()
      LIMIT 1;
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

    IF v_rarity.triggers_announcement AND v_profile.announce_rare_pulls THEN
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

  INSERT INTO public.pack_history (user_id, pack_type_id, pack_count, pulled_cards)
  VALUES (v_uid, v_pack_type.id, p_pack_count, v_pulled);

  PERFORM public.recalculate_user_stats(v_uid);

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
  SET bommel_coins = bommel_coins + v_payout, updated_at = now()
  WHERE id = v_uid
  RETURNING bommel_coins INTO v_new_balance;

  PERFORM public.recalculate_user_stats(v_uid);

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
    SET bommel_coins = bommel_coins + v_total_coins, updated_at = now()
    WHERE id = v_uid
    RETURNING bommel_coins INTO v_new_balance;

    PERFORM public.recalculate_user_stats(v_uid);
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

CREATE OR REPLACE FUNCTION public.buy_pack(
  p_pack_type_id UUID,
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
  SELECT * INTO v_pack_type FROM public.pack_types WHERE id = p_pack_type_id AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid pack type';
  END IF;

  SELECT * INTO v_lazy
  FROM public.compute_lazy_packs(
    v_profile.packs_stored, v_profile.last_pack_regen_at, now(), v_cfg.pack_cap, v_cfg.pack_regen_seconds
  );

  IF v_lazy.packs_stored >= v_cfg.pack_cap THEN
    RAISE EXCEPTION 'Pack storage is already full';
  END IF;
  IF v_profile.bommel_coins < v_pack_type.coin_price THEN
    RAISE EXCEPTION 'Not enough BommelCoin';
  END IF;

  v_new_packs := v_lazy.packs_stored + 1;
  v_new_regen_at := CASE WHEN v_new_packs >= v_cfg.pack_cap THEN now() ELSE v_lazy.last_pack_regen_at END;

  UPDATE public.profiles
  SET bommel_coins = bommel_coins - v_pack_type.coin_price,
      packs_stored = v_new_packs,
      last_pack_regen_at = v_new_regen_at,
      updated_at = now()
  WHERE id = v_uid
  RETURNING bommel_coins INTO v_new_balance;

  SELECT * INTO v_after
  FROM public.compute_lazy_packs(
    v_new_packs, v_new_regen_at, now(), v_cfg.pack_cap, v_cfg.pack_regen_seconds
  );

  v_response := jsonb_build_object(
    'new_balance', v_new_balance,
    'packs_stored', v_after.packs_stored,
    'pack_cap', v_cfg.pack_cap,
    'last_pack_regen_at', v_after.last_pack_regen_at,
    'next_pack_in_seconds', v_after.next_pack_in_seconds
  );

  INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response)
  VALUES (p_idempotency_key, v_uid, 'buy_pack', v_response);

  RETURN v_response;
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

  v_new_packs := LEAST(v_cfg.pack_cap, v_lazy.packs_stored + v_code_row.reward_packs);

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