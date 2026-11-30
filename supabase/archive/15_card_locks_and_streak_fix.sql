ALTER TABLE public.user_cards
  ADD COLUMN IF NOT EXISTS is_locked BOOLEAN NOT NULL DEFAULT false;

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
      uc.is_locked,
      c.rarity_id,
      fv.tier_order,
      FLOOR(COALESCE(c.custom_dismantle_coins, r.base_dismantle_coins) * fv.dismantle_multiplier)::INTEGER AS payout,
      ROW_NUMBER() OVER (
        PARTITION BY uc.card_id
        ORDER BY uc.is_locked DESC, uc.is_favorite DESC, uc.is_traded DESC, fv.tier_order DESC, uc.mint_number ASC, uc.obtained_at ASC, uc.id ASC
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
      AND is_locked = false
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
  v_now TIMESTAMPTZ := now();
  v_today DATE := (v_now AT TIME ZONE 'Europe/Berlin')::DATE;
  v_next_reset TIMESTAMPTZ := ((v_today + 1)::TIMESTAMP AT TIME ZONE 'Europe/Berlin');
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

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND OR v_profile.status <> 'approved' OR v_profile.is_permanently_banned THEN
    RAISE EXCEPTION 'Account not permitted';
  END IF;
  IF v_profile.game_banned_until IS NOT NULL AND v_profile.game_banned_until > v_now THEN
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
      'next_reset_at', v_next_reset,
      'server_now', v_now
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
    v_profile.packs_stored, v_profile.last_pack_regen_at, v_now, v_cfg.pack_cap, v_cfg.pack_regen_seconds
  );

  UPDATE public.profiles
  SET login_streak = v_new_streak,
      longest_login_streak = v_longest,
      last_login_claim_date = v_today,
      bommel_coins = bommel_coins + v_reward_coins,
      packs_stored = v_lazy.packs_stored + v_reward_packs,
      last_pack_regen_at = CASE WHEN (v_lazy.packs_stored + v_reward_packs) >= v_cfg.pack_cap THEN v_now ELSE v_lazy.last_pack_regen_at END,
      updated_at = v_now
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
    'next_reset_at', v_next_reset,
    'server_now', v_now
  );
END;
$$;
