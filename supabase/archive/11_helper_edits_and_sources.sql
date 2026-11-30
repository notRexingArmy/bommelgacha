ALTER TABLE public.card_requests
  ADD COLUMN IF NOT EXISTS was_reverted BOOLEAN NOT NULL DEFAULT false;

UPDATE public.card_requests
SET was_reverted = true
WHERE status = 'rejected'
  AND review_note LIKE 'Reverted:%'
  AND was_reverted = false;

UPDATE public.cards c
SET source_user_id = p.id
FROM public.profiles p
WHERE c.source_user_id IS NULL
  AND c.source_label IS NOT NULL
  AND lower(trim(c.source_label)) = lower(trim(p.username));

DROP FUNCTION IF EXISTS public.admin_upsert_card(
  UUID, TEXT, UUID, INTEGER, TEXT, TEXT, TEXT, TEXT, NUMERIC, INTEGER, INTEGER, TEXT, BOOLEAN, NUMERIC, TEXT, JSONB
);

CREATE OR REPLACE FUNCTION public.admin_upsert_card(
  p_id UUID,
  p_name TEXT,
  p_rarity_id UUID,
  p_rank INTEGER,
  p_source_label TEXT,
  p_description TEXT,
  p_image_path TEXT,
  p_image_hash TEXT,
  p_custom_drop_weight NUMERIC,
  p_custom_dismantle_coins INTEGER,
  p_custom_point_value INTEGER,
  p_custom_border_color TEXT,
  p_is_hidden BOOLEAN,
  p_custom_drop_rate NUMERIC DEFAULT NULL,
  p_image_dhash TEXT DEFAULT NULL,
  p_custom_style JSONB DEFAULT NULL,
  p_source_user_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_id UUID;
  v_target_rank INTEGER;
  v_old_rank INTEGER;
  v_old_rarity_id UUID;
  v_temp_rank INTEGER;
  v_insert_meta JSONB := '{}'::jsonb;
  v_resolved_source_user_id UUID := p_source_user_id;
  v_clean_source_label TEXT := NULLIF(trim(COALESCE(p_source_label, '')), '');
BEGIN
  IF v_resolved_source_user_id IS NULL AND v_clean_source_label IS NOT NULL THEN
    SELECT id INTO v_resolved_source_user_id
    FROM public.profiles
    WHERE lower(trim(username)) = lower(v_clean_source_label)
    LIMIT 1;
  END IF;

  IF NULLIF(trim(COALESCE(p_image_dhash, '')), '') IS NOT NULL THEN
    v_insert_meta := v_insert_meta || jsonb_build_object('image_dhash', trim(p_image_dhash));
  END IF;
  IF p_custom_style IS NOT NULL AND p_custom_style <> '{}'::jsonb THEN
    v_insert_meta := v_insert_meta || jsonb_build_object('custom_style', p_custom_style);
  END IF;

  IF p_id IS NULL THEN
    IF p_rank IS NULL OR p_rank < 1 THEN
      SELECT GREATEST(COALESCE(MAX(rank), 0) + 1, 2000000)
      INTO v_temp_rank
      FROM public.cards
      WHERE status = 'active';

      INSERT INTO public.cards (
        rank, name, rarity_id, source_user_id, source_label, description, image_path, image_hash,
        custom_drop_weight, custom_drop_rate, custom_dismantle_coins, custom_point_value, custom_border_color,
        is_hidden, status, metadata
      )
      VALUES (
        v_temp_rank, p_name, p_rarity_id, v_resolved_source_user_id, v_clean_source_label,
        NULLIF(trim(COALESCE(p_description, '')), ''),
        p_image_path, p_image_hash, p_custom_drop_weight, p_custom_drop_rate, p_custom_dismantle_coins,
        p_custom_point_value, p_custom_border_color, COALESCE(p_is_hidden, false), 'active',
        v_insert_meta
      )
      RETURNING id INTO v_id;

      PERFORM public.rebalance_card_ranks_by_rarity();
      SELECT rank INTO v_target_rank FROM public.cards WHERE id = v_id;
    ELSE
      v_target_rank := p_rank;

      UPDATE public.cards
      SET rank = rank + 1000000
      WHERE status = 'active' AND rank >= v_target_rank;

      UPDATE public.cards
      SET rank = rank - 999999, updated_at = now()
      WHERE status = 'active' AND rank >= (v_target_rank + 1000000);

      INSERT INTO public.cards (
        rank, name, rarity_id, source_user_id, source_label, description, image_path, image_hash,
        custom_drop_weight, custom_drop_rate, custom_dismantle_coins, custom_point_value, custom_border_color,
        is_hidden, status, metadata
      )
      VALUES (
        v_target_rank, p_name, p_rarity_id, v_resolved_source_user_id, v_clean_source_label,
        NULLIF(trim(COALESCE(p_description, '')), ''),
        p_image_path, p_image_hash, p_custom_drop_weight, p_custom_drop_rate, p_custom_dismantle_coins,
        p_custom_point_value, p_custom_border_color, COALESCE(p_is_hidden, false), 'active',
        v_insert_meta
      )
      RETURNING id INTO v_id;
    END IF;
  ELSE
    SELECT rank, rarity_id INTO v_old_rank, v_old_rarity_id FROM public.cards WHERE id = p_id FOR UPDATE;

    IF v_old_rarity_id IS DISTINCT FROM p_rarity_id AND (p_rank IS NULL OR p_rank < 1 OR p_rank = v_old_rank) THEN
      SELECT GREATEST(COALESCE(MAX(rank), 0) + 1, 2000000)
      INTO v_temp_rank
      FROM public.cards
      WHERE status = 'active';

      UPDATE public.cards
      SET rank = v_temp_rank,
          name = p_name,
          rarity_id = p_rarity_id,
          source_user_id = v_resolved_source_user_id,
          source_label = v_clean_source_label,
          description = NULLIF(trim(COALESCE(p_description, '')), ''),
          image_path = p_image_path,
          image_hash = p_image_hash,
          custom_drop_weight = p_custom_drop_weight,
          custom_drop_rate = p_custom_drop_rate,
          custom_dismantle_coins = p_custom_dismantle_coins,
          custom_point_value = p_custom_point_value,
          custom_border_color = p_custom_border_color,
          is_hidden = COALESCE(p_is_hidden, false),
          metadata = (
            CASE
              WHEN p_custom_style IS NULL THEN COALESCE(metadata, '{}'::jsonb)
              WHEN p_custom_style = '{}'::jsonb THEN COALESCE(metadata, '{}'::jsonb) - 'custom_style'
              ELSE COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('custom_style', p_custom_style)
            END
          ) || (
            CASE
              WHEN NULLIF(trim(COALESCE(p_image_dhash, '')), '') IS NOT NULL
              THEN jsonb_build_object('image_dhash', trim(p_image_dhash))
              ELSE '{}'::jsonb
            END
          ),
          updated_at = now()
      WHERE id = p_id
      RETURNING id INTO v_id;

      PERFORM public.rebalance_card_ranks_by_rarity();
      SELECT rank INTO v_target_rank FROM public.cards WHERE id = v_id;
    ELSE
      v_target_rank := CASE WHEN p_rank IS NULL OR p_rank < 1 THEN v_old_rank ELSE p_rank END;

      IF v_old_rank IS DISTINCT FROM v_target_rank THEN
        UPDATE public.cards SET rank = 999999 WHERE id = p_id;
        IF v_target_rank < v_old_rank THEN
          UPDATE public.cards
          SET rank = rank + 1000000
          WHERE status = 'active' AND rank >= v_target_rank AND rank < v_old_rank;
          UPDATE public.cards
          SET rank = rank - 999999, updated_at = now()
          WHERE status = 'active' AND rank >= (v_target_rank + 1000000) AND rank < (v_old_rank + 1000000);
        ELSE
          UPDATE public.cards
          SET rank = rank + 1000000
          WHERE status = 'active' AND rank > v_old_rank AND rank <= v_target_rank;
          UPDATE public.cards
          SET rank = rank - 1000001, updated_at = now()
          WHERE status = 'active' AND rank > (v_old_rank + 1000000) AND rank <= (v_target_rank + 1000000);
        END IF;
      END IF;

      UPDATE public.cards
      SET rank = v_target_rank,
          name = p_name,
          rarity_id = p_rarity_id,
          source_user_id = v_resolved_source_user_id,
          source_label = v_clean_source_label,
          description = NULLIF(trim(COALESCE(p_description, '')), ''),
          image_path = p_image_path,
          image_hash = p_image_hash,
          custom_drop_weight = p_custom_drop_weight,
          custom_drop_rate = p_custom_drop_rate,
          custom_dismantle_coins = p_custom_dismantle_coins,
          custom_point_value = p_custom_point_value,
          custom_border_color = p_custom_border_color,
          is_hidden = COALESCE(p_is_hidden, false),
          metadata = (
            CASE
              WHEN p_custom_style IS NULL THEN COALESCE(metadata, '{}'::jsonb)
              WHEN p_custom_style = '{}'::jsonb THEN COALESCE(metadata, '{}'::jsonb) - 'custom_style'
              ELSE COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('custom_style', p_custom_style)
            END
          ) || (
            CASE
              WHEN NULLIF(trim(COALESCE(p_image_dhash, '')), '') IS NOT NULL
              THEN jsonb_build_object('image_dhash', trim(p_image_dhash))
              ELSE '{}'::jsonb
            END
          ),
          updated_at = now()
      WHERE id = p_id
      RETURNING id INTO v_id;
    END IF;
  END IF;

  PERFORM public.bump_catalog_version();

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'card_upserted', 'card', v_id, jsonb_build_object('name', p_name, 'rank', v_target_rank));

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_publish_bulk_batch(
  p_label TEXT,
  p_cards JSONB
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_batch_id UUID;
  v_item JSONB;
  v_next_temp_rank INTEGER;
  v_count INTEGER := 0;
  v_item_source_label TEXT;
  v_item_source_user_id UUID;
BEGIN
  INSERT INTO public.card_batches (label, created_by, status, card_count, published_at)
  VALUES (p_label, v_admin, 'published', jsonb_array_length(p_cards), now())
  RETURNING id INTO v_batch_id;

  SELECT GREATEST(COALESCE(MAX(rank), 0), 2000000)
  INTO v_next_temp_rank
  FROM public.cards
  WHERE status = 'active';

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_cards) LOOP
    v_next_temp_rank := v_next_temp_rank + 1;
    v_item_source_label := NULLIF(trim(COALESCE(v_item ->> 'source_label', '')), '');
    v_item_source_user_id := NULLIF(trim(COALESCE(v_item ->> 'source_user_id', '')), '')::UUID;

    IF v_item_source_user_id IS NULL AND v_item_source_label IS NOT NULL THEN
      SELECT id INTO v_item_source_user_id
      FROM public.profiles
      WHERE lower(trim(username)) = lower(v_item_source_label)
      LIMIT 1;
    END IF;

    INSERT INTO public.cards (
      rank, name, rarity_id, source_user_id, source_label, description, image_path, image_hash,
      custom_border_color, is_hidden, status, batch_id, metadata
    )
    VALUES (
      v_next_temp_rank,
      v_item ->> 'name',
      (v_item ->> 'rarity_id')::UUID,
      v_item_source_user_id,
      v_item_source_label,
      NULLIF(v_item ->> 'description', ''),
      v_item ->> 'image_path',
      COALESCE(v_item ->> 'image_hash', ''),
      NULLIF(v_item ->> 'custom_border_color', ''),
      false,
      'active',
      v_batch_id,
      CASE
        WHEN NULLIF(trim(COALESCE(v_item ->> 'image_dhash', '')), '') IS NOT NULL
        THEN jsonb_build_object('image_dhash', trim(v_item ->> 'image_dhash'))
        ELSE '{}'::jsonb
      END
    );
    v_count := v_count + 1;
  END LOOP;

  PERFORM public.rebalance_card_ranks_by_rarity();
  PERFORM public.bump_catalog_version();

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'batch_published', 'card_batch', v_batch_id, jsonb_build_object('label', p_label, 'card_count', v_count));

  RETURN v_batch_id;
END;
$$;

DROP FUNCTION IF EXISTS public.review_accept_card_request(
  UUID, TEXT, UUID, INTEGER, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, TEXT
);

CREATE OR REPLACE FUNCTION public.review_accept_card_request(
  p_request_id UUID,
  p_name TEXT,
  p_rarity_id UUID,
  p_rank INTEGER DEFAULT NULL,
  p_source_label TEXT DEFAULT NULL,
  p_description TEXT DEFAULT NULL,
  p_image_path TEXT DEFAULT NULL,
  p_image_hash TEXT DEFAULT NULL,
  p_image_dhash TEXT DEFAULT NULL,
  p_custom_border_color TEXT DEFAULT NULL,
  p_custom_style JSONB DEFAULT NULL,
  p_review_note TEXT DEFAULT NULL,
  p_source_user_id UUID DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reviewer UUID := public.assert_helper_or_admin();
  v_is_admin BOOLEAN := public.is_admin_user();
  v_reviewer_name TEXT;
  v_reviewer_role TEXT;
  v_req public.card_requests%ROWTYPE;
  v_clean_name TEXT := trim(COALESCE(p_name, ''));
  v_final_image_path TEXT;
  v_final_image_hash TEXT;
  v_final_dhash TEXT;
  v_final_source_user_id UUID;
  v_target_rank INTEGER;
  v_temp_rank INTEGER;
  v_card_id UUID;
  v_meta JSONB := '{}'::jsonb;
  v_accepted_at TIMESTAMPTZ := now();
BEGIN
  SELECT username, role INTO v_reviewer_name, v_reviewer_role
  FROM public.profiles
  WHERE id = v_reviewer;

  SELECT * INTO v_req
  FROM public.card_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Card request not found';
  END IF;

  IF v_req.status = 'approved' THEN
    RAISE EXCEPTION 'Card request has already been accepted';
  ELSIF v_req.status = 'rejected' THEN
    IF COALESCE(v_req.image_path, '') = '' THEN
      RAISE EXCEPTION 'Declined card image has expired and can no longer be published';
    END IF;
    IF NOT v_is_admin THEN
      IF COALESCE(v_req.was_reverted, false) THEN
        RAISE EXCEPTION 'Admin-reverted cards cannot be re-published by helpers';
      END IF;
      IF v_req.reviewed_by IS DISTINCT FROM v_reviewer THEN
        RAISE EXCEPTION 'Only the helper who declined this card can publish it';
      END IF;
      IF v_req.reviewed_at IS NULL OR v_req.reviewed_at < now() - INTERVAL '24 hours' THEN
        RAISE EXCEPTION 'Declined cards can only be published by helpers within 24 hours';
      END IF;
    END IF;
  ELSIF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Card request has already been reviewed';
  END IF;

  IF char_length(v_clean_name) < 1 OR char_length(v_clean_name) > 80 THEN
    RAISE EXCEPTION 'Card name must be between 1 and 80 characters';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.rarities WHERE id = p_rarity_id) THEN
    RAISE EXCEPTION 'Selected rarity does not exist';
  END IF;

  v_final_image_path := COALESCE(NULLIF(trim(COALESCE(p_image_path, '')), ''), v_req.image_path);
  v_final_image_hash := COALESCE(NULLIF(trim(COALESCE(p_image_hash, '')), ''), v_req.image_hash);
  v_final_dhash := COALESCE(NULLIF(trim(COALESCE(p_image_dhash, '')), ''), v_req.image_dhash);
  v_final_source_user_id := COALESCE(p_source_user_id, v_req.requester_id);

  IF v_final_dhash IS NOT NULL THEN
    v_meta := v_meta || jsonb_build_object('image_dhash', v_final_dhash);
  END IF;
  IF p_custom_style IS NOT NULL AND p_custom_style <> '{}'::jsonb THEN
    v_meta := v_meta || jsonb_build_object('custom_style', p_custom_style);
  END IF;
  v_meta := v_meta || jsonb_build_object(
    'requested_by', v_req.requester_id,
    'accepted_by', v_reviewer,
    'accepted_by_username', v_reviewer_name,
    'accepted_by_role', v_reviewer_role,
    'accepted_at', v_accepted_at
  );

  IF p_rank IS NULL OR p_rank < 1 THEN
    SELECT GREATEST(COALESCE(MAX(rank), 0) + 1, 2000000)
    INTO v_temp_rank
    FROM public.cards
    WHERE status = 'active';

    INSERT INTO public.cards (
      rank, name, rarity_id, source_user_id, source_label, description,
      image_path, image_hash, custom_border_color, is_hidden, status, metadata
    )
    VALUES (
      v_temp_rank, v_clean_name, p_rarity_id, v_final_source_user_id,
      NULLIF(trim(COALESCE(p_source_label, '')), ''),
      NULLIF(trim(COALESCE(p_description, '')), ''),
      v_final_image_path, v_final_image_hash,
      NULLIF(trim(COALESCE(p_custom_border_color, '')), ''),
      false, 'active', v_meta
    )
    RETURNING id INTO v_card_id;

    PERFORM public.rebalance_card_ranks_by_rarity();
    SELECT rank INTO v_target_rank FROM public.cards WHERE id = v_card_id;
  ELSE
    v_target_rank := p_rank;

    UPDATE public.cards
    SET rank = rank + 1000000
    WHERE status = 'active' AND rank >= v_target_rank;

    UPDATE public.cards
    SET rank = rank - 999999, updated_at = v_accepted_at
    WHERE status = 'active' AND rank >= (v_target_rank + 1000000);

    INSERT INTO public.cards (
      rank, name, rarity_id, source_user_id, source_label, description,
      image_path, image_hash, custom_border_color, is_hidden, status, metadata
    )
    VALUES (
      v_target_rank, v_clean_name, p_rarity_id, v_final_source_user_id,
      NULLIF(trim(COALESCE(p_source_label, '')), ''),
      NULLIF(trim(COALESCE(p_description, '')), ''),
      v_final_image_path, v_final_image_hash,
      NULLIF(trim(COALESCE(p_custom_border_color, '')), ''),
      false, 'active', v_meta
    )
    RETURNING id INTO v_card_id;
  END IF;

  UPDATE public.card_requests
  SET status = 'approved',
      was_reverted = false,
      reviewed_by = v_reviewer,
      reviewed_by_username = v_reviewer_name,
      reviewed_by_role = v_reviewer_role,
      reviewed_at = v_accepted_at,
      review_note = NULLIF(trim(COALESCE(p_review_note, '')), ''),
      accepted_card_id = v_card_id,
      accepted_card_name = v_clean_name,
      accepted_card_rank = v_target_rank,
      accepted_rarity_id = p_rarity_id,
      source_label = NULLIF(trim(COALESCE(p_source_label, '')), ''),
      updated_at = v_accepted_at
  WHERE id = p_request_id;

  PERFORM public.bump_catalog_version();

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    v_reviewer,
    'card_request_accepted',
    'card_request',
    p_request_id,
    jsonb_build_object(
      'card_id', v_card_id,
      'card_name', v_clean_name,
      'rank', v_target_rank,
      'rarity_id', p_rarity_id,
      'requester_id', v_req.requester_id,
      'source_user_id', v_final_source_user_id,
      'accepted_by_username', v_reviewer_name,
      'accepted_by_role', v_reviewer_role,
      'accepted_at', v_accepted_at,
      'republished_from_declined', v_req.status = 'rejected'
    )
  );

  INSERT INTO public.notifications (user_id, type, title_key, payload)
  VALUES (
    v_req.requester_id,
    'system',
    'notifications.cardRequestAccepted',
    jsonb_build_object(
      'cardName', v_clean_name,
      'rank', v_target_rank,
      'reviewer', v_reviewer_name
    )
  );

  RETURN v_card_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.review_update_accepted_card_request(
  p_request_id UUID,
  p_name TEXT,
  p_rarity_id UUID,
  p_rank INTEGER DEFAULT NULL,
  p_source_label TEXT DEFAULT NULL,
  p_source_user_id UUID DEFAULT NULL,
  p_description TEXT DEFAULT NULL,
  p_custom_border_color TEXT DEFAULT NULL,
  p_custom_style JSONB DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_actor UUID := public.assert_helper_or_admin();
  v_is_admin BOOLEAN := public.is_admin_user();
  v_actor_name TEXT;
  v_req public.card_requests%ROWTYPE;
  v_card public.cards%ROWTYPE;
  v_clean_name TEXT := trim(COALESCE(p_name, ''));
  v_clean_source_label TEXT := NULLIF(trim(COALESCE(p_source_label, '')), '');
  v_final_source_user_id UUID;
  v_target_rank INTEGER;
  v_temp_rank INTEGER;
  v_now TIMESTAMPTZ := now();
BEGIN
  SELECT username INTO v_actor_name FROM public.profiles WHERE id = v_actor;

  SELECT * INTO v_req
  FROM public.card_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Card request not found';
  END IF;

  IF v_req.status <> 'approved' OR v_req.accepted_card_id IS NULL THEN
    RAISE EXCEPTION 'Only accepted cards can be edited here';
  END IF;

  IF NOT v_is_admin THEN
    IF v_req.reviewed_at IS NULL OR v_req.reviewed_at < now() - INTERVAL '7 days' THEN
      RAISE EXCEPTION 'Helpers can only edit accepted cards within 7 days of acceptance';
    END IF;
  END IF;

  IF char_length(v_clean_name) < 1 OR char_length(v_clean_name) > 80 THEN
    RAISE EXCEPTION 'Card name must be between 1 and 80 characters';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.rarities WHERE id = p_rarity_id) THEN
    RAISE EXCEPTION 'Selected rarity does not exist';
  END IF;

  SELECT * INTO v_card
  FROM public.cards
  WHERE id = v_req.accepted_card_id
  FOR UPDATE;

  IF NOT FOUND OR v_card.status <> 'active' THEN
    RAISE EXCEPTION 'Accepted card is no longer active';
  END IF;

  v_final_source_user_id := COALESCE(p_source_user_id, v_card.source_user_id, v_req.requester_id);

  IF v_card.rarity_id IS DISTINCT FROM p_rarity_id AND (p_rank IS NULL OR p_rank < 1 OR p_rank = v_card.rank) THEN
    SELECT GREATEST(COALESCE(MAX(rank), 0) + 1, 2000000)
    INTO v_temp_rank
    FROM public.cards
    WHERE status = 'active';

    UPDATE public.cards
    SET rank = v_temp_rank,
        name = v_clean_name,
        rarity_id = p_rarity_id,
        source_user_id = v_final_source_user_id,
        source_label = v_clean_source_label,
        description = CASE WHEN v_is_admin THEN NULLIF(trim(COALESCE(p_description, '')), '') ELSE description END,
        custom_border_color = NULLIF(trim(COALESCE(p_custom_border_color, '')), ''),
        metadata = CASE
          WHEN p_custom_style IS NULL THEN COALESCE(metadata, '{}'::jsonb)
          WHEN p_custom_style = '{}'::jsonb THEN COALESCE(metadata, '{}'::jsonb) - 'custom_style'
          ELSE COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('custom_style', p_custom_style)
        END,
        updated_at = v_now
    WHERE id = v_card.id;

    PERFORM public.rebalance_card_ranks_by_rarity();
    SELECT rank INTO v_target_rank FROM public.cards WHERE id = v_card.id;
  ELSE
    v_target_rank := CASE WHEN p_rank IS NULL OR p_rank < 1 THEN v_card.rank ELSE p_rank END;

    IF v_card.rank IS DISTINCT FROM v_target_rank THEN
      UPDATE public.cards SET rank = 999999 WHERE id = v_card.id;
      IF v_target_rank < v_card.rank THEN
        UPDATE public.cards
        SET rank = rank + 1000000
        WHERE status = 'active' AND rank >= v_target_rank AND rank < v_card.rank;
        UPDATE public.cards
        SET rank = rank - 999999, updated_at = v_now
        WHERE status = 'active' AND rank >= (v_target_rank + 1000000) AND rank < (v_card.rank + 1000000);
      ELSE
        UPDATE public.cards
        SET rank = rank + 1000000
        WHERE status = 'active' AND rank > v_card.rank AND rank <= v_target_rank;
        UPDATE public.cards
        SET rank = rank - 1000001, updated_at = v_now
        WHERE status = 'active' AND rank > (v_card.rank + 1000000) AND rank <= (v_target_rank + 1000000);
      END IF;
    END IF;

    UPDATE public.cards
    SET rank = v_target_rank,
        name = v_clean_name,
        rarity_id = p_rarity_id,
        source_user_id = v_final_source_user_id,
        source_label = v_clean_source_label,
        description = CASE WHEN v_is_admin THEN NULLIF(trim(COALESCE(p_description, '')), '') ELSE description END,
        custom_border_color = NULLIF(trim(COALESCE(p_custom_border_color, '')), ''),
        metadata = CASE
          WHEN p_custom_style IS NULL THEN COALESCE(metadata, '{}'::jsonb)
          WHEN p_custom_style = '{}'::jsonb THEN COALESCE(metadata, '{}'::jsonb) - 'custom_style'
          ELSE COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('custom_style', p_custom_style)
        END,
        updated_at = v_now
    WHERE id = v_card.id;
  END IF;

  UPDATE public.card_requests
  SET accepted_card_name = v_clean_name,
      accepted_card_rank = v_target_rank,
      accepted_rarity_id = p_rarity_id,
      source_label = v_clean_source_label,
      updated_at = v_now
  WHERE id = p_request_id;

  PERFORM public.bump_catalog_version();

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    v_actor,
    'card_request_accepted_edited',
    'card',
    v_card.id,
    jsonb_build_object(
      'request_id', p_request_id,
      'edited_by', v_actor_name,
      'old_name', v_card.name,
      'new_name', v_clean_name,
      'old_rank', v_card.rank,
      'new_rank', v_target_rank,
      'old_rarity_id', v_card.rarity_id,
      'new_rarity_id', p_rarity_id
    )
  );

  RETURN v_card.id;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_revert_card_request(
  p_request_id UUID,
  p_reason TEXT DEFAULT 'Admin reverted accepted card request'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_admin_name TEXT;
  v_req public.card_requests%ROWTYPE;
  v_delete_res JSONB := '{}'::jsonb;
  v_reason TEXT := COALESCE(NULLIF(trim(COALESCE(p_reason, '')), ''), 'Admin reverted accepted card request');
  v_reverted_at TIMESTAMPTZ := now();
  v_paths JSONB := '[]'::jsonb;
BEGIN
  SELECT username INTO v_admin_name FROM public.profiles WHERE id = v_admin;

  SELECT * INTO v_req
  FROM public.card_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Card request not found';
  END IF;

  IF v_req.status <> 'approved' THEN
    RAISE EXCEPTION 'Only accepted card requests can be reverted';
  END IF;

  IF v_req.accepted_card_id IS NOT NULL AND EXISTS (SELECT 1 FROM public.cards WHERE id = v_req.accepted_card_id) THEN
    v_delete_res := public.admin_delete_card(v_req.accepted_card_id, v_reason);
    PERFORM public.rebalance_card_ranks_by_rarity();
    IF v_delete_res ? 'deleted_image_paths' THEN
      v_paths := v_delete_res -> 'deleted_image_paths';
    END IF;
  END IF;

  IF v_req.image_path IS NOT NULL AND v_req.image_path <> '' THEN
    IF NOT EXISTS (SELECT 1 FROM public.cards c WHERE c.image_path = v_req.image_path) THEN
      v_paths := v_paths || to_jsonb(v_req.image_path);
    END IF;
  END IF;

  UPDATE public.card_requests
  SET status = 'rejected',
      was_reverted = true,
      accepted_card_id = NULL,
      reviewed_by = v_admin,
      reviewed_by_username = v_admin_name,
      reviewed_by_role = 'admin',
      reviewed_at = v_reverted_at,
      review_note = 'Reverted: ' || v_reason,
      updated_at = v_reverted_at
  WHERE id = p_request_id;

  PERFORM public.bump_catalog_version();

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    v_admin,
    'card_request_reverted',
    'card_request',
    p_request_id,
    jsonb_build_object(
      'original_card_id', v_req.accepted_card_id,
      'card_name', COALESCE(v_req.accepted_card_name, v_req.name),
      'originally_accepted_by', v_req.reviewed_by_username,
      'originally_accepted_role', v_req.reviewed_by_role,
      'reverted_by', v_admin_name,
      'reason', v_reason
    )
  );

  RETURN jsonb_build_object(
    'reverted', true,
    'deleted_image_paths', v_paths,
    'delete_details', v_delete_res
  );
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
    AND c.mint_counter = 0
    AND NOT EXISTS (SELECT 1 FROM public.user_cards uc WHERE uc.card_id = c.id);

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
      AND c.mint_counter = 0
      AND NOT EXISTS (SELECT 1 FROM public.user_cards uc WHERE uc.card_id = c.id)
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

CREATE OR REPLACE FUNCTION public.admin_bulk_update_card_sources(
  p_card_ids UUID[],
  p_source_user_id UUID DEFAULT NULL,
  p_source_label TEXT DEFAULT NULL,
  p_update_publisher BOOLEAN DEFAULT true,
  p_update_source_label BOOLEAN DEFAULT true
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_count INTEGER := 0;
  v_clean_label TEXT := NULLIF(trim(COALESCE(p_source_label, '')), '');
BEGIN
  IF p_card_ids IS NULL OR array_length(p_card_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  IF p_update_publisher AND p_source_user_id IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_source_user_id) THEN
      RAISE EXCEPTION 'Selected publisher account does not exist';
    END IF;
  END IF;

  UPDATE public.cards
  SET source_user_id = CASE WHEN p_update_publisher THEN p_source_user_id ELSE source_user_id END,
      source_label = CASE WHEN p_update_source_label THEN v_clean_label ELSE source_label END,
      updated_at = now()
  WHERE id = ANY(p_card_ids)
    AND status = 'active';

  GET DIAGNOSTICS v_count = ROW_COUNT;

  IF v_count > 0 THEN
    PERFORM public.bump_catalog_version();

    INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
    VALUES (
      v_admin,
      'cards_sources_bulk_updated',
      'catalog',
      NULL,
      jsonb_build_object(
        'updated_count', v_count,
        'source_user_id', p_source_user_id,
        'source_label', v_clean_label,
        'update_publisher', p_update_publisher,
        'update_source_label', p_update_source_label
      )
    );
  END IF;

  RETURN v_count;
END;
$$;

SELECT public.bump_catalog_version();
