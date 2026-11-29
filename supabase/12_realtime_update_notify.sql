ALTER TABLE public.system_config
  ADD COLUMN IF NOT EXISTS latest_app_version TEXT;

CREATE OR REPLACE FUNCTION public.announce_app_update(p_version TEXT)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean TEXT := regexp_replace(trim(COALESCE(p_version, '')), '^[vV]', '');
  v_count INTEGER := 0;
  v_is_service BOOLEAN := COALESCE(current_setting('request.jwt.claim.role', true), '') = 'service_role';
BEGIN
  IF NOT v_is_service AND NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Admin privileges required';
  END IF;

  IF v_clean = '' THEN
    RAISE EXCEPTION 'Version is required';
  END IF;

  UPDATE public.system_config
  SET latest_app_version = v_clean,
      updated_at = now()
  WHERE id = 1;

  INSERT INTO public.notifications (user_id, type, title_key, payload)
  SELECT
    p.id,
    'app_update',
    'notifications.appUpdateAvailable',
    jsonb_build_object('version', v_clean)
  FROM public.profiles p
  WHERE p.status = 'approved';

  GET DIAGNOSTICS v_count = ROW_COUNT;

  IF NOT v_is_service THEN
    INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
    VALUES (
      auth.uid(),
      'app_update_announced',
      'system_config',
      NULL,
      jsonb_build_object('version', v_clean, 'notified_users', v_count)
    );
  END IF;

  RETURN v_count;
END;
$$;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS card_request_banned_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS is_card_request_permanently_banned BOOLEAN NOT NULL DEFAULT false;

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
  v_mint INTEGER;
  v_rank INTEGER;
  v_uc_id UUID;
BEGIN
  PERFORM 1 FROM public.profiles WHERE id = p_target_user_id FOR UPDATE;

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
    UPDATE public.cards
    SET mint_counter = mint_counter + 1
    WHERE id = (p_payload ->> 'card_id')::UUID
    RETURNING mint_counter, rank INTO v_mint, v_rank;

    INSERT INTO public.user_cards (
      user_id, card_id, finish_id, mint_number, rank_when_obtained, original_owner_id, origin
    )
    VALUES (
      p_target_user_id,
      (p_payload ->> 'card_id')::UUID,
      (p_payload ->> 'finish_id')::UUID,
      v_mint,
      v_rank,
      p_target_user_id,
      'admin'
    );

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
    UPDATE public.profiles
    SET is_invisible = COALESCE((p_payload ->> 'is_invisible')::BOOLEAN, false),
        updated_at = now()
    WHERE id = p_target_user_id;

  ELSE
    RAISE EXCEPTION 'Unknown moderation action: %', p_action;
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'user_moderation_' || p_action, 'profile', p_target_user_id, p_payload);
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_card_request(
  p_name TEXT,
  p_suggested_rarity_id UUID,
  p_source_label TEXT,
  p_description TEXT,
  p_image_path TEXT,
  p_image_hash TEXT,
  p_image_dhash TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_clean_name TEXT := trim(COALESCE(p_name, ''));
  v_pending_count INTEGER;
  v_request_id UUID;
  v_ban_until TIMESTAMPTZ;
  v_ban_perm BOOLEAN;
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Approved account required';
  END IF;

  SELECT card_request_banned_until, COALESCE(is_card_request_permanently_banned, false)
  INTO v_ban_until, v_ban_perm
  FROM public.profiles
  WHERE id = v_uid;

  IF v_ban_perm OR (v_ban_until IS NOT NULL AND v_ban_until > now()) THEN
    RAISE EXCEPTION 'You are banned from submitting card requests';
  END IF;

  IF char_length(v_clean_name) < 1 OR char_length(v_clean_name) > 80 THEN
    RAISE EXCEPTION 'Card name must be between 1 and 80 characters';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.rarities WHERE id = p_suggested_rarity_id AND is_active = true) THEN
    RAISE EXCEPTION 'Selected rarity is not valid';
  END IF;

  IF p_image_path IS NULL OR p_image_path NOT LIKE ('card-requests/' || v_uid::TEXT || '/%') THEN
    RAISE EXCEPTION 'Invalid request image path';
  END IF;

  SELECT COUNT(*) INTO v_pending_count
  FROM public.card_requests
  WHERE requester_id = v_uid AND status = 'pending';

  IF v_pending_count >= 10 THEN
    RAISE EXCEPTION 'You already have 10 pending card requests. Wait for review before submitting more.';
  END IF;

  INSERT INTO public.card_requests (
    requester_id,
    name,
    suggested_rarity_id,
    source_label,
    description,
    image_path,
    image_hash,
    image_dhash,
    status
  )
  VALUES (
    v_uid,
    v_clean_name,
    p_suggested_rarity_id,
    NULLIF(trim(COALESCE(p_source_label, '')), ''),
    NULLIF(trim(COALESCE(p_description, '')), ''),
    p_image_path,
    COALESCE(trim(p_image_hash), ''),
    NULLIF(trim(COALESCE(p_image_dhash, '')), ''),
    'pending'
  )
  RETURNING id INTO v_request_id;

  RETURN v_request_id;
END;
$$;
