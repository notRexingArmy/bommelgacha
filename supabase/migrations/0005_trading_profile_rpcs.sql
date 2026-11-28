CREATE OR REPLACE FUNCTION public.assert_discord_not_in_cooldown()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_until TIMESTAMPTZ;
BEGIN
  IF NEW.discord_id IS NOT NULL THEN
    SELECT blocked_until INTO v_until
    FROM public.deleted_discord_cooldowns
    WHERE discord_id = NEW.discord_id AND blocked_until > now();

    IF v_until IS NOT NULL THEN
      RAISE EXCEPTION 'This Discord account cannot create a new account until %',
        to_char(v_until AT TIME ZONE 'Europe/Berlin', 'DD.MM.YYYY HH24:MI CET');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_enforce_discord_cooldown
  BEFORE INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.assert_discord_not_in_cooldown();

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_username TEXT;
  v_avatar TEXT;
  v_discord_id TEXT;
BEGIN
  v_username := left(COALESCE(
    NULLIF(NEW.raw_user_meta_data -> 'custom_claims' ->> 'global_name', ''),
    NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''),
    NULLIF(NEW.raw_user_meta_data ->> 'name', ''),
    split_part(COALESCE(NEW.email, 'player'), '@', 1)
  ), 50);
  v_avatar := NEW.raw_user_meta_data ->> 'avatar_url';
  v_discord_id := NEW.raw_user_meta_data ->> 'provider_id';

  INSERT INTO public.profiles (id, discord_id, username, avatar_url, status)
  VALUES (NEW.id, v_discord_id, v_username, v_avatar, 'pending')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_stats (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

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

CREATE TRIGGER trg_enforce_trade_ban
  BEFORE INSERT OR UPDATE OF status ON public.trades
  FOR EACH ROW
  EXECUTE FUNCTION public.assert_not_trade_banned();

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

CREATE OR REPLACE FUNCTION public.create_trade(
  p_receiver_id UUID,
  p_sender_card_ids UUID[],
  p_receiver_card_ids UUID[],
  p_parent_trade_id UUID DEFAULT NULL,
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
  v_sender public.profiles%ROWTYPE;
  v_receiver public.profiles%ROWTYPE;
  v_first_uid UUID;
  v_second_uid UUID;
  v_all_card_ids UUID[];
  v_sender_count INTEGER;
  v_receiver_count INTEGER;
  v_sender_value NUMERIC(14, 2) := 0;
  v_receiver_value NUMERIC(14, 2) := 0;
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

  SELECT response INTO v_existing
  FROM public.idempotency_keys
  WHERE key = p_idempotency_key AND user_id = v_uid AND rpc_name = 'create_trade';
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  v_sender_count := COALESCE(array_length(p_sender_card_ids, 1), 0);
  v_receiver_count := COALESCE(array_length(p_receiver_card_ids, 1), 0);

  IF v_sender_count < 1 OR v_receiver_count < 1 THEN
    RAISE EXCEPTION 'Both sides must offer at least one card';
  END IF;
  IF (v_sender_count + v_receiver_count) > 20 THEN
    RAISE EXCEPTION 'Maximum 20 cards allowed per trade';
  END IF;

  SELECT ARRAY(SELECT DISTINCT x FROM unnest(p_sender_card_ids || p_receiver_card_ids) AS x ORDER BY x ASC)
  INTO v_all_card_ids;
  IF array_length(v_all_card_ids, 1) <> (v_sender_count + v_receiver_count) THEN
    RAISE EXCEPTION 'Duplicate card copy in trade request';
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

  PERFORM 1 FROM public.user_cards WHERE id = ANY(v_all_card_ids) ORDER BY id ASC FOR UPDATE;

  SELECT COALESCE(SUM(public.compute_trade_card_value(p_receiver_id, uc.card_id, uc.finish_id)), 0), COUNT(*)
  INTO v_sender_value, v_sender_count
  FROM public.user_cards uc
  JOIN public.cards c ON c.id = uc.card_id AND c.status = 'active'
  WHERE uc.id = ANY(p_sender_card_ids) AND uc.user_id = v_uid;

  IF v_sender_count <> array_length(p_sender_card_ids, 1) THEN
    RAISE EXCEPTION 'One or more offered cards are invalid or not owned by you';
  END IF;

  SELECT COALESCE(SUM(public.compute_trade_card_value(v_uid, uc.card_id, uc.finish_id)), 0), COUNT(*)
  INTO v_receiver_value, v_receiver_count
  FROM public.user_cards uc
  JOIN public.cards c ON c.id = uc.card_id AND c.status = 'active'
  WHERE uc.id = ANY(p_receiver_card_ids) AND uc.user_id = p_receiver_id;

  IF v_receiver_count <> array_length(p_receiver_card_ids, 1) THEN
    RAISE EXCEPTION 'One or more requested cards are invalid or not owned by partner';
  END IF;

  IF v_sender_value < (v_receiver_value * 0.25) OR v_receiver_value < (v_sender_value * 0.25) THEN
    RAISE EXCEPTION 'Trade violates the 25%% fair value rule';
  END IF;

  IF p_parent_trade_id IS NOT NULL THEN
    UPDATE public.trades
    SET status = 'countered', updated_at = now()
    WHERE id = p_parent_trade_id AND status = 'pending' AND receiver_id = v_uid AND sender_id = p_receiver_id;
  END IF;

  INSERT INTO public.trades (sender_id, receiver_id, status, parent_trade_id, sender_total_value, receiver_total_value)
  VALUES (v_uid, p_receiver_id, 'pending', p_parent_trade_id, v_sender_value, v_receiver_value)
  RETURNING id INTO v_trade_id;

  FOR v_rec IN
    SELECT uc.id, uc.card_id, uc.finish_id, uc.is_traded,
           public.compute_trade_card_value(p_receiver_id, uc.card_id, uc.finish_id) AS val
    FROM public.user_cards uc WHERE uc.id = ANY(p_sender_card_ids)
  LOOP
    INSERT INTO public.trade_items (trade_id, user_card_id, card_id, finish_id, owner_side, was_traded_before, snapshot_point_value)
    VALUES (v_trade_id, v_rec.id, v_rec.card_id, v_rec.finish_id, 'sender', v_rec.is_traded, v_rec.val);
  END LOOP;

  FOR v_rec IN
    SELECT uc.id, uc.card_id, uc.finish_id, uc.is_traded,
           public.compute_trade_card_value(v_uid, uc.card_id, uc.finish_id) AS val
    FROM public.user_cards uc WHERE uc.id = ANY(p_receiver_card_ids)
  LOOP
    INSERT INTO public.trade_items (trade_id, user_card_id, card_id, finish_id, owner_side, was_traded_before, snapshot_point_value)
    VALUES (v_trade_id, v_rec.id, v_rec.card_id, v_rec.finish_id, 'receiver', v_rec.is_traded, v_rec.val);
  END LOOP;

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
  SET user_id = v_trade.receiver_id, is_traded = true, is_favorite = false
  WHERE id = ANY(v_sender_ids);

  UPDATE public.user_cards
  SET user_id = v_trade.sender_id, is_traded = true, is_favorite = false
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
  RETURN v_response;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_my_settings(
  p_username TEXT,
  p_bio TEXT,
  p_announce_rare_pulls BOOLEAN,
  p_accepting_trades BOOLEAN,
  p_sound_enabled BOOLEAN,
  p_sound_volume INTEGER,
  p_default_collection_layout TEXT
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_cur public.profiles%ROWTYPE;
  v_clean_username TEXT := trim(COALESCE(p_username, ''));
  v_clean_bio TEXT := COALESCE(p_bio, '');
  v_username_changed BOOLEAN := false;
  v_updated public.profiles%ROWTYPE;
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
  IF char_length(v_clean_username) < 2 OR char_length(v_clean_username) > 50 THEN
    RAISE EXCEPTION 'Username must be between 2 and 50 characters';
  END IF;
  IF char_length(v_clean_bio) > 250 THEN
    RAISE EXCEPTION 'Bio cannot exceed 250 characters';
  END IF;
  IF p_default_collection_layout NOT IN ('compact', 'large') THEN
    RAISE EXCEPTION 'Invalid collection layout';
  END IF;

  IF v_clean_username <> v_cur.username THEN
    IF v_cur.username_changed_at IS NOT NULL AND v_cur.username_changed_at > (now() - interval '14 days') THEN
      RAISE EXCEPTION 'You can only change your username once every 14 days';
    END IF;
    v_username_changed := true;
  END IF;

  UPDATE public.profiles
  SET username = v_clean_username,
      username_changed_at = CASE WHEN v_username_changed THEN now() ELSE username_changed_at END,
      bio = v_clean_bio,
      announce_rare_pulls = COALESCE(p_announce_rare_pulls, true),
      accepting_trades = COALESCE(p_accepting_trades, true),
      sound_enabled = COALESCE(p_sound_enabled, true),
      sound_volume = GREATEST(0, LEAST(100, COALESCE(p_sound_volume, 50))),
      default_collection_layout = p_default_collection_layout,
      updated_at = now()
  WHERE id = v_uid
  RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_my_profile_customization(
  p_theme_color TEXT,
  p_name_color TEXT,
  p_name_gradient_to TEXT,
  p_name_glow BOOLEAN,
  p_banner_mode TEXT,
  p_banner_card_id UUID,
  p_banner_gradient_from TEXT,
  p_banner_gradient_to TEXT,
  p_banner_position_y INTEGER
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
      updated_at = now()
  WHERE id = v_uid
  RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_my_account(
  p_confirm_username TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;
  IF trim(COALESCE(p_confirm_username, '')) <> v_profile.username THEN
    RAISE EXCEPTION 'Confirmation username does not match';
  END IF;

  UPDATE public.trades
  SET status = 'cancelled', cancel_reason = 'account_deleted', updated_at = now()
  WHERE status = 'pending' AND (sender_id = v_uid OR receiver_id = v_uid);

  IF v_profile.discord_id IS NOT NULL THEN
    INSERT INTO public.deleted_discord_cooldowns (discord_id, blocked_until)
    VALUES (v_profile.discord_id, now() + interval '7 days')
    ON CONFLICT (discord_id) DO UPDATE SET blocked_until = EXCLUDED.blocked_until;
  END IF;

  DELETE FROM public.user_cards WHERE user_id = v_uid;
  DELETE FROM public.profiles WHERE id = v_uid;
  DELETE FROM auth.users WHERE id = v_uid;
END;
$$;