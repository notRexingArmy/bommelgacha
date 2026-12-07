CREATE TABLE IF NOT EXISTS public.trades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sender_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  receiver_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'accepted', 'declined', 'cancelled', 'countered', 'reverted')
  ),
  decline_reason TEXT,
  cancel_reason TEXT,
  parent_trade_id UUID REFERENCES public.trades(id) ON DELETE SET NULL,
  sender_total_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  receiver_total_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  sender_coins INTEGER NOT NULL DEFAULT 0 CHECK (sender_coins >= 0),
  receiver_coins INTEGER NOT NULL DEFAULT 0 CHECK (receiver_coins >= 0),
  completed_at TIMESTAMPTZ,
  reverted_at TIMESTAMPTZ,
  reverted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  revert_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (sender_id <> receiver_id)
);

ALTER TABLE public.trades
  ADD COLUMN IF NOT EXISTS sender_coins INTEGER NOT NULL DEFAULT 0 CHECK (sender_coins >= 0),
  ADD COLUMN IF NOT EXISTS receiver_coins INTEGER NOT NULL DEFAULT 0 CHECK (receiver_coins >= 0);

CREATE INDEX IF NOT EXISTS idx_trades_receiver_status ON public.trades(receiver_id, status);
CREATE INDEX IF NOT EXISTS idx_trades_sender_status ON public.trades(sender_id, status);

CREATE TABLE IF NOT EXISTS public.trade_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trade_id UUID NOT NULL REFERENCES public.trades(id) ON DELETE CASCADE,
  user_card_id UUID REFERENCES public.user_cards(id) ON DELETE SET NULL,
  card_id UUID NOT NULL REFERENCES public.cards(id) ON DELETE RESTRICT,
  finish_id UUID NOT NULL REFERENCES public.finish_variants(id) ON DELETE RESTRICT,
  owner_side TEXT NOT NULL CHECK (owner_side IN ('sender', 'receiver')),
  was_traded_before BOOLEAN NOT NULL DEFAULT false,
  snapshot_point_value NUMERIC(14, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_trade_items_user_card ON public.trade_items(user_card_id);
CREATE INDEX IF NOT EXISTS idx_trade_items_trade_id ON public.trade_items(trade_id);

CREATE OR REPLACE FUNCTION public.assert_not_trade_banned()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sender public.profiles%ROWTYPE;
  v_receiver public.profiles%ROWTYPE;
BEGIN
  IF NEW.status IN ('pending', 'accepted') THEN
    SELECT * INTO v_sender FROM public.profiles WHERE id = NEW.sender_id;
    SELECT * INTO v_receiver FROM public.profiles WHERE id = NEW.receiver_id;

    IF v_sender.id IS NULL OR v_receiver.id IS NULL THEN
      RAISE EXCEPTION 'Trade participant not found';
    END IF;
    IF v_sender.is_permanently_banned OR (v_sender.game_banned_until IS NOT NULL AND v_sender.game_banned_until > now()) THEN
      RAISE EXCEPTION 'Sender account is suspended';
    END IF;
    IF v_receiver.is_permanently_banned OR (v_receiver.game_banned_until IS NOT NULL AND v_receiver.game_banned_until > now()) THEN
      RAISE EXCEPTION 'Receiver account is suspended';
    END IF;
    IF v_sender.trade_banned_until IS NOT NULL AND v_sender.trade_banned_until > now() THEN
      RAISE EXCEPTION 'Sender is currently trade-banned';
    END IF;
    IF v_receiver.trade_banned_until IS NOT NULL AND v_receiver.trade_banned_until > now() THEN
      RAISE EXCEPTION 'Receiver is currently trade-banned';
    END IF;
    IF public.is_blocked_between(NEW.sender_id, NEW.receiver_id) THEN
      RAISE EXCEPTION 'Trading is blocked between these players';
    END IF;
    IF TG_OP = 'INSERT' AND NOT v_receiver.accepting_trades THEN
      RAISE EXCEPTION 'Receiver is not accepting trades';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_trade_ban ON public.trades;
CREATE TRIGGER trg_enforce_trade_ban
  BEFORE INSERT OR UPDATE OF status ON public.trades
  FOR EACH ROW
  EXECUTE FUNCTION public.assert_not_trade_banned();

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
    SELECT t.id, t.sender_id, t.receiver_id
    FROM public.trades t
    WHERE t.status = 'pending'
      AND EXISTS (
        SELECT 1
        FROM public.trade_items ti
        WHERE ti.trade_id = t.id
          AND ti.user_card_id = ANY(p_user_card_ids)
      )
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

REVOKE ALL ON FUNCTION public.cancel_pending_trades_for_cards(UUID[], TEXT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.compute_trade_card_value(
  p_recipient_id UUID,
  p_card_id UUID,
  p_finish_id UUID
)
RETURNS NUMERIC(14, 2)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_base NUMERIC(14, 2);
  v_owns_card BOOLEAN;
  v_owns_finish BOOLEAN;
  v_bonus NUMERIC(4, 2) := 1.00;
BEGIN
  SELECT (COALESCE(c.custom_point_value, r.base_point_value)::NUMERIC * fv.point_multiplier)
  INTO v_base
  FROM public.cards c
  JOIN public.rarities r ON r.id = c.rarity_id
  JOIN public.finish_variants fv ON fv.id = p_finish_id
  WHERE c.id = p_card_id AND c.status = 'active';

  IF v_base IS NULL THEN
    RETURN 0;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_cards WHERE user_id = p_recipient_id AND card_id = p_card_id
  ) INTO v_owns_card;

  IF NOT v_owns_card THEN
    v_bonus := 1.50;
  ELSE
    SELECT EXISTS (
      SELECT 1 FROM public.user_cards
      WHERE user_id = p_recipient_id AND card_id = p_card_id AND finish_id = p_finish_id
    ) INTO v_owns_finish;

    IF NOT v_owns_finish THEN
      v_bonus := 1.25;
    END IF;
  END IF;

  RETURN ROUND(v_base * v_bonus, 2);
END;
$$;

DROP FUNCTION IF EXISTS public.create_trade(UUID, UUID[], UUID[], UUID, UUID);

CREATE OR REPLACE FUNCTION public.create_trade(
  p_receiver_id UUID,
  p_sender_card_ids UUID[],
  p_receiver_card_ids UUID[],
  p_parent_trade_id UUID DEFAULT NULL,
  p_idempotency_key UUID DEFAULT gen_random_uuid(),
  p_sender_coins INTEGER DEFAULT 0,
  p_receiver_coins INTEGER DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_existing JSONB;
  v_sender public.profiles%ROWTYPE;
  v_receiver public.profiles%ROWTYPE;
  v_first_uid UUID;
  v_second_uid UUID;
  v_all_card_ids UUID[];
  v_sender_count INTEGER;
  v_receiver_count INTEGER;
  v_sender_coins INTEGER := COALESCE(p_sender_coins, 0);
  v_receiver_coins INTEGER := COALESCE(p_receiver_coins, 0);
  v_sender_value NUMERIC(14, 2) := 0;
  v_receiver_value NUMERIC(14, 2) := 0;
  v_min_ratio NUMERIC(5, 4) := 0.25;
  v_trade_id UUID;
  v_rec RECORD;
  v_response JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  IF p_receiver_id IS NULL OR p_receiver_id = v_uid THEN
    RAISE EXCEPTION 'Invalid trade partner';
  END IF;
  IF v_sender_coins < 0 OR v_receiver_coins < 0 OR v_sender_coins > 10000000 OR v_receiver_coins > 10000000 THEN
    RAISE EXCEPTION 'Invalid BommelCoin amount';
  END IF;

  SELECT response INTO v_existing
  FROM public.idempotency_keys
  WHERE key = p_idempotency_key AND user_id = v_uid AND rpc_name = 'create_trade';
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  PERFORM public.enforce_rpc_rate_limit('create_trade', 5, v_uid);

  v_sender_count := COALESCE(array_length(p_sender_card_ids, 1), 0);
  v_receiver_count := COALESCE(array_length(p_receiver_card_ids, 1), 0);

  IF (v_sender_count < 1 AND v_sender_coins < 1) OR (v_receiver_count < 1 AND v_receiver_coins < 1) THEN
    RAISE EXCEPTION 'Both sides must offer at least one card or BommelCoins';
  END IF;
  IF (v_sender_count + v_receiver_count) > 25 THEN
    RAISE EXCEPTION 'Maximum 25 cards allowed per trade';
  END IF;

  IF (v_sender_count + v_receiver_count) > 0 THEN
    SELECT ARRAY(
      SELECT DISTINCT x
      FROM unnest(COALESCE(p_sender_card_ids, ARRAY[]::UUID[]) || COALESCE(p_receiver_card_ids, ARRAY[]::UUID[])) AS x
      ORDER BY x ASC
    )
    INTO v_all_card_ids;
    IF COALESCE(array_length(v_all_card_ids, 1), 0) <> (v_sender_count + v_receiver_count) THEN
      RAISE EXCEPTION 'Duplicate card copy in trade request';
    END IF;
  ELSE
    v_all_card_ids := ARRAY[]::UUID[];
  END IF;

  v_first_uid := LEAST(v_uid, p_receiver_id);
  v_second_uid := GREATEST(v_uid, p_receiver_id);

  PERFORM 1 FROM public.profiles WHERE id = v_first_uid FOR UPDATE;
  PERFORM 1 FROM public.profiles WHERE id = v_second_uid FOR UPDATE;

  SELECT * INTO v_sender FROM public.profiles WHERE id = v_uid;
  SELECT * INTO v_receiver FROM public.profiles WHERE id = p_receiver_id;

  IF NOT FOUND OR v_sender.status <> 'approved' OR v_receiver.status <> 'approved' THEN
    RAISE EXCEPTION 'Both users must be approved';
  END IF;
  IF public.is_blocked_between(v_uid, p_receiver_id) THEN
    RAISE EXCEPTION 'Trading is blocked between these players';
  END IF;
  IF v_sender.is_permanently_banned OR (v_sender.game_banned_until IS NOT NULL AND v_sender.game_banned_until > now())
     OR (v_sender.trade_banned_until IS NOT NULL AND v_sender.trade_banned_until > now()) THEN
    RAISE EXCEPTION 'Your account is not allowed to trade';
  END IF;
  IF v_receiver.is_permanently_banned OR (v_receiver.game_banned_until IS NOT NULL AND v_receiver.game_banned_until > now())
     OR (v_receiver.trade_banned_until IS NOT NULL AND v_receiver.trade_banned_until > now()) THEN
    RAISE EXCEPTION 'Partner is currently unable to trade';
  END IF;
  IF NOT v_receiver.accepting_trades THEN
    RAISE EXCEPTION 'Partner is not accepting trade offers';
  END IF;
  IF v_sender.bommel_coins < v_sender_coins THEN
    RAISE EXCEPTION 'Insufficient BommelCoins for your offer';
  END IF;
  IF v_receiver.bommel_coins < v_receiver_coins THEN
    RAISE EXCEPTION 'Partner does not have enough BommelCoins';
  END IF;

  IF array_length(v_all_card_ids, 1) IS NOT NULL THEN
    PERFORM 1 FROM public.user_cards WHERE id = ANY(v_all_card_ids) ORDER BY id ASC FOR UPDATE;
  END IF;

  IF v_sender_count > 0 THEN
    SELECT COALESCE(SUM(public.compute_trade_card_value(p_receiver_id, uc.card_id, uc.finish_id)), 0), COUNT(*)
    INTO v_sender_value, v_sender_count
    FROM public.user_cards uc
    JOIN public.cards c ON c.id = uc.card_id AND c.status = 'active'
    WHERE uc.id = ANY(p_sender_card_ids) AND uc.user_id = v_uid;

    IF v_sender_count <> COALESCE(array_length(p_sender_card_ids, 1), 0) THEN
      RAISE EXCEPTION 'One or more offered cards are invalid or not owned by you';
    END IF;
  END IF;

  IF v_receiver_count > 0 THEN
    SELECT COALESCE(SUM(public.compute_trade_card_value(v_uid, uc.card_id, uc.finish_id)), 0), COUNT(*)
    INTO v_receiver_value, v_receiver_count
    FROM public.user_cards uc
    JOIN public.cards c ON c.id = uc.card_id AND c.status = 'active'
    WHERE uc.id = ANY(p_receiver_card_ids) AND uc.user_id = p_receiver_id;

    IF v_receiver_count <> COALESCE(array_length(p_receiver_card_ids, 1), 0) THEN
      RAISE EXCEPTION 'One or more requested cards are invalid or not owned by partner';
    END IF;
  END IF;

  v_sender_value := v_sender_value + v_sender_coins;
  v_receiver_value := v_receiver_value + v_receiver_coins;

  SELECT COALESCE(trade_min_value_ratio, 0.25)
  INTO v_min_ratio
  FROM public.system_config
  WHERE id = 1;

  IF v_min_ratio > 0 AND (v_sender_value < (v_receiver_value * v_min_ratio) OR v_receiver_value < (v_sender_value * v_min_ratio)) THEN
    RAISE EXCEPTION 'Trade violates the % fair value rule', ROUND(v_min_ratio * 100)::TEXT || '%';
  END IF;

  IF p_parent_trade_id IS NOT NULL THEN
    UPDATE public.trades
    SET status = 'countered', updated_at = now()
    WHERE id = p_parent_trade_id AND status = 'pending' AND receiver_id = v_uid AND sender_id = p_receiver_id;
  END IF;

  INSERT INTO public.trades (
    sender_id, receiver_id, status, parent_trade_id,
    sender_total_value, receiver_total_value, sender_coins, receiver_coins
  )
  VALUES (
    v_uid, p_receiver_id, 'pending', p_parent_trade_id,
    v_sender_value, v_receiver_value, v_sender_coins, v_receiver_coins
  )
  RETURNING id INTO v_trade_id;

  IF v_sender_count > 0 THEN
    FOR v_rec IN
      SELECT uc.id, uc.card_id, uc.finish_id, uc.is_traded,
             public.compute_trade_card_value(p_receiver_id, uc.card_id, uc.finish_id) AS val
      FROM public.user_cards uc WHERE uc.id = ANY(p_sender_card_ids)
    LOOP
      INSERT INTO public.trade_items (trade_id, user_card_id, card_id, finish_id, owner_side, was_traded_before, snapshot_point_value)
      VALUES (v_trade_id, v_rec.id, v_rec.card_id, v_rec.finish_id, 'sender', v_rec.is_traded, v_rec.val);
    END LOOP;
  END IF;

  IF v_receiver_count > 0 THEN
    FOR v_rec IN
      SELECT uc.id, uc.card_id, uc.finish_id, uc.is_traded,
             public.compute_trade_card_value(v_uid, uc.card_id, uc.finish_id) AS val
      FROM public.user_cards uc WHERE uc.id = ANY(p_receiver_card_ids)
    LOOP
      INSERT INTO public.trade_items (trade_id, user_card_id, card_id, finish_id, owner_side, was_traded_before, snapshot_point_value)
      VALUES (v_trade_id, v_rec.id, v_rec.card_id, v_rec.finish_id, 'receiver', v_rec.is_traded, v_rec.val);
    END LOOP;
  END IF;

  INSERT INTO public.notifications (user_id, type, title_key, payload)
  VALUES (
    p_receiver_id,
    'trade_received',
    CASE WHEN p_parent_trade_id IS NOT NULL THEN 'notifications.tradeCountered' ELSE 'notifications.tradeReceived' END,
    jsonb_build_object('trade_id', v_trade_id, 'from', v_sender.username)
  );

  v_response := jsonb_build_object('trade_id', v_trade_id, 'status', 'pending');
  INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response)
  VALUES (p_idempotency_key, v_uid, 'create_trade', v_response);

  RETURN v_response;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_trade(UUID, UUID[], UUID[], UUID, UUID, INTEGER, INTEGER) TO authenticated;

CREATE OR REPLACE FUNCTION public.accept_trade(
  p_trade_id UUID,
  p_idempotency_key UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_existing JSONB;
  v_trade public.trades%ROWTYPE;
  v_sender public.profiles%ROWTYPE;
  v_receiver public.profiles%ROWTYPE;
  v_first_uid UUID;
  v_second_uid UUID;
  v_item_card_ids UUID[];
  v_item RECORD;
  v_uc RECORD;
  v_anomaly_reason TEXT := NULL;
  v_sender_value NUMERIC(14, 2) := 0;
  v_receiver_value NUMERIC(14, 2) := 0;
  v_min_ratio NUMERIC(5, 4) := 0.25;
  v_sender_ids UUID[] := ARRAY[]::UUID[];
  v_receiver_ids UUID[] := ARRAY[]::UUID[];
  v_cancelled_other INTEGER := 0;
  v_response JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT response INTO v_existing
  FROM public.idempotency_keys
  WHERE key = p_idempotency_key AND user_id = v_uid AND rpc_name = 'accept_trade';
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  SELECT * INTO v_trade FROM public.trades WHERE id = p_trade_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Trade not found';
  END IF;
  IF v_trade.receiver_id <> v_uid THEN
    RAISE EXCEPTION 'Only the trade receiver can accept this offer';
  END IF;
  IF v_trade.status <> 'pending' THEN
    RAISE EXCEPTION 'Trade is no longer pending';
  END IF;

  v_first_uid := LEAST(v_trade.sender_id, v_trade.receiver_id);
  v_second_uid := GREATEST(v_trade.sender_id, v_trade.receiver_id);

  PERFORM 1 FROM public.profiles WHERE id = v_first_uid FOR UPDATE;
  PERFORM 1 FROM public.profiles WHERE id = v_second_uid FOR UPDATE;

  SELECT * INTO v_sender FROM public.profiles WHERE id = v_trade.sender_id;
  SELECT * INTO v_receiver FROM public.profiles WHERE id = v_trade.receiver_id;

  SELECT COALESCE(array_agg(ti.user_card_id ORDER BY ti.user_card_id ASC) FILTER (WHERE ti.user_card_id IS NOT NULL), ARRAY[]::UUID[])
  INTO v_item_card_ids
  FROM public.trade_items ti
  WHERE ti.trade_id = p_trade_id;

  IF array_length(v_item_card_ids, 1) IS NOT NULL THEN
    PERFORM 1 FROM public.user_cards WHERE id = ANY(v_item_card_ids) ORDER BY id ASC FOR UPDATE;
  END IF;

  IF v_sender.status <> 'approved' OR v_receiver.status <> 'approved'
     OR v_sender.is_permanently_banned OR v_receiver.is_permanently_banned
     OR (v_sender.game_banned_until IS NOT NULL AND v_sender.game_banned_until > now())
     OR (v_receiver.game_banned_until IS NOT NULL AND v_receiver.game_banned_until > now())
     OR (v_sender.trade_banned_until IS NOT NULL AND v_sender.trade_banned_until > now())
     OR (v_receiver.trade_banned_until IS NOT NULL AND v_receiver.trade_banned_until > now())
     OR public.is_blocked_between(v_trade.sender_id, v_trade.receiver_id) THEN
    v_anomaly_reason := 'account_trade_restricted';
  ELSIF v_sender.bommel_coins < COALESCE(v_trade.sender_coins, 0)
     OR v_receiver.bommel_coins < COALESCE(v_trade.receiver_coins, 0) THEN
    v_anomaly_reason := 'insufficient_coins';
  END IF;

  IF v_anomaly_reason IS NULL THEN
    FOR v_item IN
      SELECT * FROM public.trade_items WHERE trade_id = p_trade_id ORDER BY id ASC
    LOOP
      IF v_item.user_card_id IS NULL THEN
        v_anomaly_reason := 'ghost_card_missing';
        EXIT;
      END IF;

      SELECT uc.id, uc.user_id, uc.card_id, uc.finish_id, c.status AS card_status
      INTO v_uc
      FROM public.user_cards uc
      JOIN public.cards c ON c.id = uc.card_id
      WHERE uc.id = v_item.user_card_id;

      IF NOT FOUND THEN
        v_anomaly_reason := 'ghost_card_missing';
        EXIT;
      END IF;
      IF v_uc.card_status <> 'active' THEN
        v_anomaly_reason := 'card_reverted_or_inactive';
        EXIT;
      END IF;
      IF v_uc.card_id <> v_item.card_id OR v_uc.finish_id <> v_item.finish_id THEN
        v_anomaly_reason := 'card_state_mismatch';
        EXIT;
      END IF;

      IF v_item.owner_side = 'sender' THEN
        IF v_uc.user_id <> v_trade.sender_id THEN
          v_anomaly_reason := 'ownership_mismatch';
          EXIT;
        END IF;
        v_sender_value := v_sender_value + public.compute_trade_card_value(v_trade.receiver_id, v_uc.card_id, v_uc.finish_id);
        v_sender_ids := array_append(v_sender_ids, v_uc.id);
      ELSE
        IF v_uc.user_id <> v_trade.receiver_id THEN
          v_anomaly_reason := 'ownership_mismatch';
          EXIT;
        END IF;
        v_receiver_value := v_receiver_value + public.compute_trade_card_value(v_trade.sender_id, v_uc.card_id, v_uc.finish_id);
        v_receiver_ids := array_append(v_receiver_ids, v_uc.id);
      END IF;
    END LOOP;
  END IF;

  v_sender_value := v_sender_value + COALESCE(v_trade.sender_coins, 0);
  v_receiver_value := v_receiver_value + COALESCE(v_trade.receiver_coins, 0);

  SELECT COALESCE(trade_min_value_ratio, 0.25)
  INTO v_min_ratio
  FROM public.system_config
  WHERE id = 1;

  IF v_anomaly_reason IS NULL THEN
    IF (array_length(v_sender_ids, 1) IS NULL AND COALESCE(v_trade.sender_coins, 0) <= 0)
       OR (array_length(v_receiver_ids, 1) IS NULL AND COALESCE(v_trade.receiver_coins, 0) <= 0) THEN
      v_anomaly_reason := 'empty_trade_side';
    ELSIF (COALESCE(array_length(v_sender_ids, 1), 0) + COALESCE(array_length(v_receiver_ids, 1), 0)) > 25 THEN
      v_anomaly_reason := 'exceeds_max_cards';
    ELSIF v_min_ratio > 0 AND (v_sender_value < (v_receiver_value * v_min_ratio) OR v_receiver_value < (v_sender_value * v_min_ratio)) THEN
      v_anomaly_reason := 'fair_value_violation';
    END IF;
  END IF;

  IF v_anomaly_reason IS NOT NULL THEN
    UPDATE public.trades
    SET status = 'cancelled', cancel_reason = v_anomaly_reason, updated_at = now()
    WHERE id = p_trade_id;

    INSERT INTO public.notifications (user_id, type, title_key, payload)
    VALUES
      (v_trade.sender_id, 'trade_aborted', 'notifications.tradeAbortedAnomaly', jsonb_build_object('trade_id', p_trade_id, 'reason', v_anomaly_reason)),
      (v_trade.receiver_id, 'trade_aborted', 'notifications.tradeAbortedAnomaly', jsonb_build_object('trade_id', p_trade_id, 'reason', v_anomaly_reason));

    INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
    VALUES (NULL, 'trade_anomaly_aborted', 'trade', p_trade_id, jsonb_build_object('reason', v_anomaly_reason, 'sender_id', v_trade.sender_id, 'receiver_id', v_trade.receiver_id));

    v_response := jsonb_build_object('trade_id', p_trade_id, 'status', 'cancelled', 'aborted', true, 'reason', v_anomaly_reason);
    INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response) VALUES (p_idempotency_key, v_uid, 'accept_trade', v_response);
    RETURN v_response;
  END IF;

  IF array_length(v_sender_ids, 1) IS NOT NULL THEN
    UPDATE public.user_cards
    SET user_id = v_trade.receiver_id, is_traded = true, is_favorite = false, is_locked = false, obtained_at = now()
    WHERE id = ANY(v_sender_ids);
  END IF;

  IF array_length(v_receiver_ids, 1) IS NOT NULL THEN
    UPDATE public.user_cards
    SET user_id = v_trade.sender_id, is_traded = true, is_favorite = false, is_locked = false, obtained_at = now()
    WHERE id = ANY(v_receiver_ids);
  END IF;

  IF COALESCE(v_trade.sender_coins, 0) > 0 OR COALESCE(v_trade.receiver_coins, 0) > 0 THEN
    UPDATE public.profiles
    SET bommel_coins = bommel_coins - COALESCE(v_trade.sender_coins, 0) + COALESCE(v_trade.receiver_coins, 0),
        updated_at = now()
    WHERE id = v_trade.sender_id;

    UPDATE public.profiles
    SET bommel_coins = bommel_coins - COALESCE(v_trade.receiver_coins, 0) + COALESCE(v_trade.sender_coins, 0),
        updated_at = now()
    WHERE id = v_trade.receiver_id;
  END IF;

  UPDATE public.trades
  SET status = 'accepted',
      sender_total_value = v_sender_value,
      receiver_total_value = v_receiver_value,
      completed_at = now(),
      updated_at = now()
  WHERE id = p_trade_id;

  v_cancelled_other := public.cancel_pending_trades_for_cards(v_sender_ids || v_receiver_ids, 'card_traded_elsewhere');
  PERFORM public.recalculate_user_stats(v_trade.sender_id);
  PERFORM public.recalculate_user_stats(v_trade.receiver_id);

  INSERT INTO public.notifications (user_id, type, title_key, payload)
  VALUES (v_trade.sender_id, 'trade_accepted', 'notifications.tradeAccepted', jsonb_build_object('trade_id', p_trade_id, 'by', v_receiver.username));

  v_response := jsonb_build_object('trade_id', p_trade_id, 'status', 'accepted', 'aborted', false, 'cancelled_other_trades', v_cancelled_other);
  INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response) VALUES (p_idempotency_key, v_uid, 'accept_trade', v_response);
  BEGIN
    PERFORM public.prune_old_trades();
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  RETURN v_response;
END;
$$;

CREATE OR REPLACE FUNCTION public.decline_trade(
  p_trade_id UUID,
  p_reason TEXT DEFAULT NULL,
  p_idempotency_key UUID DEFAULT gen_random_uuid()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_existing JSONB;
  v_trade public.trades%ROWTYPE;
  v_receiver_name TEXT;
  v_response JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT response INTO v_existing
  FROM public.idempotency_keys
  WHERE key = p_idempotency_key AND user_id = v_uid AND rpc_name = 'decline_trade';
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  SELECT * INTO v_trade FROM public.trades WHERE id = p_trade_id FOR UPDATE;
  IF NOT FOUND OR v_trade.receiver_id <> v_uid OR v_trade.status <> 'pending' THEN
    RAISE EXCEPTION 'Cannot decline this trade';
  END IF;

  SELECT username INTO v_receiver_name FROM public.profiles WHERE id = v_uid;

  UPDATE public.trades
  SET status = 'declined',
      decline_reason = NULLIF(trim(COALESCE(p_reason, '')), ''),
      updated_at = now()
  WHERE id = p_trade_id;

  INSERT INTO public.notifications (user_id, type, title_key, payload)
  VALUES (
    v_trade.sender_id,
    'trade_declined',
    'notifications.tradeDeclined',
    jsonb_build_object('trade_id', p_trade_id, 'by', v_receiver_name, 'reason', p_reason)
  );

  v_response := jsonb_build_object('trade_id', p_trade_id, 'status', 'declined');
  INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response) VALUES (p_idempotency_key, v_uid, 'decline_trade', v_response);
  BEGIN
    PERFORM public.prune_old_trades();
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  RETURN v_response;
END;
$$;

CREATE OR REPLACE FUNCTION public.cancel_trade(
  p_trade_id UUID,
  p_idempotency_key UUID DEFAULT gen_random_uuid()
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_existing JSONB;
  v_trade public.trades%ROWTYPE;
  v_response JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT response INTO v_existing
  FROM public.idempotency_keys
  WHERE key = p_idempotency_key AND user_id = v_uid AND rpc_name = 'cancel_trade';
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  SELECT * INTO v_trade FROM public.trades WHERE id = p_trade_id FOR UPDATE;
  IF NOT FOUND OR v_trade.sender_id <> v_uid OR v_trade.status <> 'pending' THEN
    RAISE EXCEPTION 'Cannot cancel this trade';
  END IF;

  UPDATE public.trades
  SET status = 'cancelled', cancel_reason = 'cancelled_by_sender', updated_at = now()
  WHERE id = p_trade_id;

  v_response := jsonb_build_object('trade_id', p_trade_id, 'status', 'cancelled');
  INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response) VALUES (p_idempotency_key, v_uid, 'cancel_trade', v_response);
  BEGIN
    PERFORM public.prune_old_trades();
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  RETURN v_response;
END;
$$;

CREATE OR REPLACE FUNCTION public.prune_old_trades()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_deleted INTEGER := 0;
  v_expired_declined INTEGER := 0;
BEGIN
  DELETE FROM public.trades
  WHERE status IN ('declined', 'cancelled')
    AND updated_at < now() - INTERVAL '3 days';

  GET DIAGNOSTICS v_expired_declined = ROW_COUNT;

  WITH global_keep AS (
    SELECT id
    FROM public.trades
    WHERE status <> 'pending'
    ORDER BY updated_at DESC, id DESC
    LIMIT 25
  ),
  per_user_keep AS (
    SELECT id
    FROM (
      SELECT
        u.id,
        ROW_NUMBER() OVER (PARTITION BY u.uid ORDER BY u.updated_at DESC, u.id DESC) AS rn
      FROM (
        SELECT id, sender_id AS uid, updated_at FROM public.trades WHERE status <> 'pending'
        UNION ALL
        SELECT id, receiver_id AS uid, updated_at FROM public.trades WHERE status <> 'pending'
      ) u
    ) ranked
    WHERE ranked.rn <= 10
  )
  DELETE FROM public.trades t
  WHERE t.status <> 'pending'
    AND t.id NOT IN (SELECT id FROM global_keep)
    AND t.id NOT IN (SELECT id FROM per_user_keep);

  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted + v_expired_declined;
END;
$$;

ALTER TABLE public.trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trade_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS trades_read_participant_or_accepted ON public.trades;
CREATE POLICY trades_read_participant_or_accepted ON public.trades
  FOR SELECT TO authenticated
  USING (
    public.is_admin_user()
    OR (
      public.is_approved_user()
      AND (
        sender_id = (SELECT auth.uid())
        OR receiver_id = (SELECT auth.uid())
        OR status = 'accepted'
      )
    )
  );

DROP POLICY IF EXISTS trade_items_read ON public.trade_items;
CREATE POLICY trade_items_read ON public.trade_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.trades t
      WHERE t.id = trade_items.trade_id
        AND (
          public.is_admin_user()
          OR (
            public.is_approved_user()
            AND (
              t.sender_id = (SELECT auth.uid())
              OR t.receiver_id = (SELECT auth.uid())
              OR t.status = 'accepted'
            )
          )
        )
    )
  );

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.trades; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

SELECT public.prune_old_trades();
