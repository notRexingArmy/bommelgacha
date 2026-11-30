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

  IF v_anomaly_reason IS NULL THEN
    IF array_length(v_sender_ids, 1) IS NULL OR array_length(v_receiver_ids, 1) IS NULL THEN
      v_anomaly_reason := 'empty_trade_side';
    ELSIF (array_length(v_sender_ids, 1) + array_length(v_receiver_ids, 1)) > 20 THEN
      v_anomaly_reason := 'exceeds_max_cards';
    ELSIF v_sender_value < (v_receiver_value * 0.25) OR v_receiver_value < (v_sender_value * 0.25) THEN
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

  UPDATE public.user_cards
  SET user_id = v_trade.receiver_id,
      is_traded = true,
      is_favorite = false,
      is_locked = false,
      obtained_at = now()
  WHERE id = ANY(v_sender_ids);

  UPDATE public.user_cards
  SET user_id = v_trade.sender_id,
      is_traded = true,
      is_favorite = false,
      is_locked = false,
      obtained_at = now()
  WHERE id = ANY(v_receiver_ids);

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
  RETURN v_response;
END;
$$;
