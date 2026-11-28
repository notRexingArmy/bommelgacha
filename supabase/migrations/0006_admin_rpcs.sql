CREATE OR REPLACE FUNCTION public.admin_approve_user(
  p_target_user_id UUID,
  p_status TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
BEGIN
  IF p_status NOT IN ('approved', 'rejected', 'pending') THEN
    RAISE EXCEPTION 'Invalid status';
  END IF;

  UPDATE public.profiles
  SET status = p_status, updated_at = now()
  WHERE id = p_target_user_id;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'user_approval_updated', 'profile', p_target_user_id, jsonb_build_object('status', p_status));
END;
$$;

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
  p_is_active BOOLEAN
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
      allow_per_card_border_color, border_effect_type, style_config, is_active
    )
    VALUES (
      p_slug, p_name_de, p_name_en, p_sort_order, p_drop_rate, p_use_individual_weights,
      p_base_dismantle_coins, p_base_point_value, p_triggers_announcement, p_triggers_custom_reveal,
      p_allow_per_card_border_color, p_border_effect_type, COALESCE(p_style_config, '{}'::jsonb), p_is_active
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
        updated_at = now()
    WHERE id = p_id
    RETURNING id INTO v_id;
  END IF;

  PERFORM public.bump_catalog_version();

  FOR v_user IN SELECT id FROM public.profiles WHERE status = 'approved' LOOP
    PERFORM public.recalculate_user_stats(v_user.id);
  END LOOP;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'rarity_upserted', 'rarity', v_id, jsonb_build_object('slug', p_slug, 'drop_rate', p_drop_rate));

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_upsert_finish(
  p_id UUID,
  p_slug TEXT,
  p_name_de TEXT,
  p_name_en TEXT,
  p_tier_order INTEGER,
  p_upgrade_chance NUMERIC,
  p_point_multiplier NUMERIC,
  p_dismantle_multiplier NUMERIC,
  p_badge_label_de TEXT,
  p_badge_label_en TEXT,
  p_badge_icon_url TEXT,
  p_effect_type TEXT,
  p_style_config JSONB,
  p_show_in_stats BOOLEAN,
  p_is_active BOOLEAN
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
    INSERT INTO public.finish_variants (
      slug, name_de, name_en, tier_order, upgrade_chance, point_multiplier,
      dismantle_multiplier, badge_label_de, badge_label_en, badge_icon_url,
      effect_type, style_config, show_in_stats, is_active
    )
    VALUES (
      p_slug, p_name_de, p_name_en, p_tier_order, p_upgrade_chance, p_point_multiplier,
      p_dismantle_multiplier, p_badge_label_de, p_badge_label_en, p_badge_icon_url,
      p_effect_type, COALESCE(p_style_config, '{}'::jsonb), p_show_in_stats, p_is_active
    )
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.finish_variants
    SET slug = p_slug,
        name_de = p_name_de,
        name_en = p_name_en,
        tier_order = p_tier_order,
        upgrade_chance = p_upgrade_chance,
        point_multiplier = p_point_multiplier,
        dismantle_multiplier = p_dismantle_multiplier,
        badge_label_de = p_badge_label_de,
        badge_label_en = p_badge_label_en,
        badge_icon_url = p_badge_icon_url,
        effect_type = p_effect_type,
        style_config = COALESCE(p_style_config, '{}'::jsonb),
        show_in_stats = p_show_in_stats,
        is_active = p_is_active,
        updated_at = now()
    WHERE id = p_id
    RETURNING id INTO v_id;
  END IF;

  PERFORM public.bump_catalog_version();

  FOR v_user IN SELECT id FROM public.profiles WHERE status = 'approved' LOOP
    PERFORM public.recalculate_user_stats(v_user.id);
  END LOOP;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'finish_upserted', 'finish_variant', v_id, jsonb_build_object('slug', p_slug, 'tier_order', p_tier_order));

  RETURN v_id;
END;
$$;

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
  p_is_hidden BOOLEAN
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
BEGIN
  IF p_rank IS NULL OR p_rank < 1 THEN
    SELECT COALESCE(MAX(rank), 0) + 1 INTO v_target_rank FROM public.cards WHERE status = 'active';
  ELSE
    v_target_rank := p_rank;
  END IF;

  IF p_id IS NULL THEN
    UPDATE public.cards
    SET rank = rank + 1, updated_at = now()
    WHERE status = 'active' AND rank >= v_target_rank;

    INSERT INTO public.cards (
      rank, name, rarity_id, source_label, description, image_path, image_hash,
      custom_drop_weight, custom_dismantle_coins, custom_point_value, custom_border_color,
      is_hidden, status
    )
    VALUES (
      v_target_rank, p_name, p_rarity_id, p_source_label, NULLIF(trim(COALESCE(p_description, '')), ''),
      p_image_path, p_image_hash, p_custom_drop_weight, p_custom_dismantle_coins,
      p_custom_point_value, p_custom_border_color, COALESCE(p_is_hidden, false), 'active'
    )
    RETURNING id INTO v_id;
  ELSE
    SELECT rank INTO v_old_rank FROM public.cards WHERE id = p_id FOR UPDATE;
    IF v_old_rank IS DISTINCT FROM v_target_rank THEN
      UPDATE public.cards SET rank = 999999 WHERE id = p_id;
      IF v_target_rank < v_old_rank THEN
        UPDATE public.cards SET rank = rank + 1 WHERE status = 'active' AND rank >= v_target_rank AND rank < v_old_rank;
      ELSE
        UPDATE public.cards SET rank = rank - 1 WHERE status = 'active' AND rank > v_old_rank AND rank <= v_target_rank;
      END IF;
    END IF;

    UPDATE public.cards
    SET rank = v_target_rank,
        name = p_name,
        rarity_id = p_rarity_id,
        source_label = p_source_label,
        description = NULLIF(trim(COALESCE(p_description, '')), ''),
        image_path = p_image_path,
        image_hash = p_image_hash,
        custom_drop_weight = p_custom_drop_weight,
        custom_dismantle_coins = p_custom_dismantle_coins,
        custom_point_value = p_custom_point_value,
        custom_border_color = p_custom_border_color,
        is_hidden = COALESCE(p_is_hidden, false),
        updated_at = now()
    WHERE id = p_id
    RETURNING id INTO v_id;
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
  v_next_rank INTEGER;
  v_count INTEGER := 0;
BEGIN
  INSERT INTO public.card_batches (label, created_by, status, card_count, published_at)
  VALUES (p_label, v_admin, 'published', jsonb_array_length(p_cards), now())
  RETURNING id INTO v_batch_id;

  SELECT COALESCE(MAX(rank), 0) INTO v_next_rank FROM public.cards WHERE status = 'active';

  FOR v_item IN SELECT * FROM jsonb_array_elements(p_cards) LOOP
    v_next_rank := v_next_rank + 1;
    INSERT INTO public.cards (
      rank, name, rarity_id, source_label, description, image_path, image_hash,
      custom_border_color, is_hidden, status, batch_id
    )
    VALUES (
      v_next_rank,
      v_item ->> 'name',
      (v_item ->> 'rarity_id')::UUID,
      NULLIF(v_item ->> 'source_label', ''),
      NULLIF(v_item ->> 'description', ''),
      v_item ->> 'image_path',
      COALESCE(v_item ->> 'image_hash', ''),
      NULLIF(v_item ->> 'custom_border_color', ''),
      false,
      'active',
      v_batch_id
    );
    v_count := v_count + 1;
  END LOOP;

  PERFORM public.bump_catalog_version();

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'batch_published', 'card_batch', v_batch_id, jsonb_build_object('label', p_label, 'card_count', v_count));

  RETURN v_batch_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_rollback_batch(
  p_batch_id UUID,
  p_reason TEXT DEFAULT 'Admin rollback'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_card_ids UUID[];
  v_image_paths TEXT[];
  v_orphan_paths TEXT[];
  v_uc_ids UUID[];
  v_cancelled INTEGER := 0;
  v_refund RECORD;
  v_total_refunded INTEGER := 0;
  v_affected_users INTEGER := 0;
BEGIN
  SELECT
    COALESCE(array_agg(id), ARRAY[]::UUID[]),
    COALESCE(array_agg(DISTINCT image_path) FILTER (WHERE image_path IS NOT NULL AND image_path <> ''), ARRAY[]::TEXT[])
  INTO v_card_ids, v_image_paths
  FROM public.cards
  WHERE batch_id = p_batch_id;

  IF array_length(v_card_ids, 1) IS NULL THEN
    UPDATE public.card_batches SET status = 'reverted', reverted_at = COALESCE(reverted_at, now()) WHERE id = p_batch_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Batch not found';
    END IF;
    PERFORM public.bump_catalog_version();
    RETURN jsonb_build_object(
      'cards_reverted', 0,
      'affected_users', 0,
      'total_refunded', 0,
      'cancelled_trades', 0,
      'deleted_image_paths', '[]'::jsonb
    );
  END IF;

  SELECT COALESCE(array_agg(id ORDER BY id ASC), ARRAY[]::UUID[])
  INTO v_uc_ids
  FROM public.user_cards
  WHERE card_id = ANY(v_card_ids);

  IF array_length(v_uc_ids, 1) IS NOT NULL THEN
    PERFORM 1 FROM public.user_cards WHERE id = ANY(v_uc_ids) ORDER BY id ASC FOR UPDATE;
    v_cancelled := public.cancel_pending_trades_for_cards(v_uc_ids, 'batch_reverted');
  END IF;

  FOR v_refund IN
    SELECT
      uc.user_id,
      COUNT(*)::INTEGER AS copies_removed,
      COALESCE(SUM(FLOOR(COALESCE(c.custom_dismantle_coins, r.base_dismantle_coins) * fv.dismantle_multiplier)), 0)::INTEGER AS refund_coins
    FROM public.user_cards uc
    JOIN public.cards c ON c.id = uc.card_id
    JOIN public.rarities r ON r.id = c.rarity_id
    JOIN public.finish_variants fv ON fv.id = uc.finish_id
    WHERE uc.card_id = ANY(v_card_ids)
    GROUP BY uc.user_id
    ORDER BY uc.user_id ASC
  LOOP
    PERFORM 1 FROM public.profiles WHERE id = v_refund.user_id FOR UPDATE;
    UPDATE public.profiles
    SET bommel_coins = bommel_coins + v_refund.refund_coins, updated_at = now()
    WHERE id = v_refund.user_id;

    DELETE FROM public.user_cards WHERE user_id = v_refund.user_id AND card_id = ANY(v_card_ids);
    PERFORM public.recalculate_user_stats(v_refund.user_id);

    INSERT INTO public.notifications (user_id, type, title_key, payload)
    VALUES (
      v_refund.user_id,
      'batch_rollback_refund',
      'notifications.batchRollbackRefund',
      jsonb_build_object(
        'batch_id', p_batch_id,
        'copies_removed', v_refund.copies_removed,
        'refund_coins', v_refund.refund_coins,
        'reason', p_reason
      )
    );

    v_total_refunded := v_total_refunded + v_refund.refund_coins;
    v_affected_users := v_affected_users + 1;
  END LOOP;

  DELETE FROM public.user_cards WHERE card_id = ANY(v_card_ids);
  DELETE FROM public.trade_items WHERE card_id = ANY(v_card_ids);
  DELETE FROM public.rare_pulls_feed WHERE card_id = ANY(v_card_ids);
  DELETE FROM public.cards WHERE id = ANY(v_card_ids);

  UPDATE public.cards
  SET rank = rank + 900000
  WHERE status = 'active';

  WITH reordered AS (
    SELECT id, ROW_NUMBER() OVER (ORDER BY rank ASC, created_at ASC, id ASC) AS new_rank
    FROM public.cards
    WHERE status = 'active'
  )
  UPDATE public.cards c
  SET rank = r.new_rank, updated_at = now()
  FROM reordered r
  WHERE c.id = r.id;

  UPDATE public.card_batches SET status = 'reverted', reverted_at = now() WHERE id = p_batch_id;

  SELECT COALESCE(array_agg(p), ARRAY[]::TEXT[])
  INTO v_orphan_paths
  FROM unnest(v_image_paths) AS p
  WHERE NOT EXISTS (SELECT 1 FROM public.cards c WHERE c.image_path = p);

  PERFORM public.bump_catalog_version();

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    v_admin,
    'batch_rolled_back',
    'card_batch',
    p_batch_id,
    jsonb_build_object(
      'reason', p_reason,
      'cards_reverted', array_length(v_card_ids, 1),
      'affected_users', v_affected_users,
      'total_refunded', v_total_refunded,
      'cancelled_trades', v_cancelled
    )
  );

  RETURN jsonb_build_object(
    'cards_reverted', array_length(v_card_ids, 1),
    'affected_users', v_affected_users,
    'total_refunded', v_total_refunded,
    'cancelled_trades', v_cancelled,
    'deleted_image_paths', to_jsonb(v_orphan_paths)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_card(
  p_card_id UUID,
  p_reason TEXT DEFAULT 'Admin removed card'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_card public.cards%ROWTYPE;
  v_uc_ids UUID[];
  v_cancelled INTEGER := 0;
  v_refund RECORD;
  v_total_refunded INTEGER := 0;
  v_affected_users INTEGER := 0;
  v_orphan_paths TEXT[] := ARRAY[]::TEXT[];
BEGIN
  SELECT * INTO v_card FROM public.cards WHERE id = p_card_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Card not found';
  END IF;

  SELECT COALESCE(array_agg(id ORDER BY id ASC), ARRAY[]::UUID[])
  INTO v_uc_ids
  FROM public.user_cards
  WHERE card_id = p_card_id;

  IF array_length(v_uc_ids, 1) IS NOT NULL THEN
    PERFORM 1 FROM public.user_cards WHERE id = ANY(v_uc_ids) ORDER BY id ASC FOR UPDATE;
    v_cancelled := public.cancel_pending_trades_for_cards(v_uc_ids, 'card_removed');
  END IF;

  FOR v_refund IN
    SELECT
      uc.user_id,
      COUNT(*)::INTEGER AS copies_removed,
      COALESCE(SUM(FLOOR(COALESCE(c.custom_dismantle_coins, r.base_dismantle_coins) * fv.dismantle_multiplier)), 0)::INTEGER AS refund_coins
    FROM public.user_cards uc
    JOIN public.cards c ON c.id = uc.card_id
    JOIN public.rarities r ON r.id = c.rarity_id
    JOIN public.finish_variants fv ON fv.id = uc.finish_id
    WHERE uc.card_id = p_card_id
    GROUP BY uc.user_id
    ORDER BY uc.user_id ASC
  LOOP
    PERFORM 1 FROM public.profiles WHERE id = v_refund.user_id FOR UPDATE;
    UPDATE public.profiles
    SET bommel_coins = bommel_coins + v_refund.refund_coins, updated_at = now()
    WHERE id = v_refund.user_id;

    DELETE FROM public.user_cards WHERE user_id = v_refund.user_id AND card_id = p_card_id;
    PERFORM public.recalculate_user_stats(v_refund.user_id);

    INSERT INTO public.notifications (user_id, type, title_key, payload)
    VALUES (
      v_refund.user_id,
      'batch_rollback_refund',
      'notifications.batchRollbackRefund',
      jsonb_build_object(
        'card_id', p_card_id,
        'copies_removed', v_refund.copies_removed,
        'refund_coins', v_refund.refund_coins,
        'reason', p_reason
      )
    );

    v_total_refunded := v_total_refunded + v_refund.refund_coins;
    v_affected_users := v_affected_users + 1;
  END LOOP;

  DELETE FROM public.user_cards WHERE card_id = p_card_id;
  DELETE FROM public.trade_items WHERE card_id = p_card_id;
  DELETE FROM public.rare_pulls_feed WHERE card_id = p_card_id;
  DELETE FROM public.cards WHERE id = p_card_id;

  UPDATE public.cards
  SET rank = rank + 900000
  WHERE status = 'active';

  WITH reordered AS (
    SELECT id, ROW_NUMBER() OVER (ORDER BY rank ASC, created_at ASC, id ASC) AS new_rank
    FROM public.cards
    WHERE status = 'active'
  )
  UPDATE public.cards c
  SET rank = r.new_rank, updated_at = now()
  FROM reordered r
  WHERE c.id = r.id;

  IF v_card.image_path IS NOT NULL AND v_card.image_path <> '' THEN
    IF NOT EXISTS (SELECT 1 FROM public.cards c WHERE c.image_path = v_card.image_path) THEN
      v_orphan_paths := ARRAY[v_card.image_path];
    END IF;
  END IF;

  PERFORM public.bump_catalog_version();

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    v_admin,
    'card_deleted',
    'card',
    p_card_id,
    jsonb_build_object(
      'name', v_card.name,
      'rank', v_card.rank,
      'reason', p_reason,
      'affected_users', v_affected_users,
      'total_refunded', v_total_refunded,
      'cancelled_trades', v_cancelled
    )
  );

  RETURN jsonb_build_object(
    'card_id', p_card_id,
    'affected_users', v_affected_users,
    'total_refunded', v_total_refunded,
    'cancelled_trades', v_cancelled,
    'deleted_image_paths', to_jsonb(v_orphan_paths)
  );
END;
$$;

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

  ELSE
    RAISE EXCEPTION 'Unknown moderation action: %', p_action;
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'user_moderation_' || p_action, 'profile', p_target_user_id, p_payload);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_revert_trade(
  p_trade_id UUID,
  p_reason TEXT,
  p_force_partial BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_trade public.trades%ROWTYPE;
  v_first_uid UUID;
  v_second_uid UUID;
  v_item RECORD;
  v_uc public.user_cards%ROWTYPE;
  v_warnings JSONB := '[]'::jsonb;
  v_revert_ids UUID[] := ARRAY[]::UUID[];
  v_expected_current_owner UUID;
  v_original_owner UUID;
  v_reverted_count INTEGER := 0;
  v_cancelled_pending INTEGER := 0;
BEGIN
  SELECT * INTO v_trade FROM public.trades WHERE id = p_trade_id FOR UPDATE;
  IF NOT FOUND OR v_trade.status <> 'accepted' THEN
    RAISE EXCEPTION 'Only accepted trades can be reverted';
  END IF;

  v_first_uid := LEAST(v_trade.sender_id, v_trade.receiver_id);
  v_second_uid := GREATEST(v_trade.sender_id, v_trade.receiver_id);
  PERFORM 1 FROM public.profiles WHERE id = v_first_uid FOR UPDATE;
  PERFORM 1 FROM public.profiles WHERE id = v_second_uid FOR UPDATE;

  SELECT COALESCE(array_agg(ti.user_card_id ORDER BY ti.user_card_id ASC) FILTER (WHERE ti.user_card_id IS NOT NULL), ARRAY[]::UUID[])
  INTO v_revert_ids
  FROM public.trade_items ti
  WHERE ti.trade_id = p_trade_id;

  IF array_length(v_revert_ids, 1) IS NOT NULL THEN
    PERFORM 1 FROM public.user_cards WHERE id = ANY(v_revert_ids) ORDER BY id ASC FOR UPDATE;
  END IF;

  FOR v_item IN SELECT * FROM public.trade_items WHERE trade_id = p_trade_id ORDER BY id ASC LOOP
    v_expected_current_owner := CASE WHEN v_item.owner_side = 'sender' THEN v_trade.receiver_id ELSE v_trade.sender_id END;
    IF v_item.user_card_id IS NULL THEN
      v_warnings := v_warnings || jsonb_build_object('item_id', v_item.id, 'card_id', v_item.card_id, 'issue', 'dismantled_or_deleted');
    ELSE
      SELECT * INTO v_uc FROM public.user_cards WHERE id = v_item.user_card_id;
      IF NOT FOUND THEN
        v_warnings := v_warnings || jsonb_build_object('item_id', v_item.id, 'card_id', v_item.card_id, 'issue', 'dismantled_or_deleted');
      ELSIF v_uc.user_id <> v_expected_current_owner THEN
        v_warnings := v_warnings || jsonb_build_object('item_id', v_item.id, 'card_id', v_item.card_id, 'issue', 're_traded_to_third_party');
      END IF;
    END IF;
  END LOOP;

  IF jsonb_array_length(v_warnings) > 0 AND NOT p_force_partial THEN
    RETURN jsonb_build_object('requires_confirmation', true, 'reverted', false, 'warnings', v_warnings);
  END IF;

  v_cancelled_pending := public.cancel_pending_trades_for_cards(v_revert_ids, 'admin_trade_reverted');

  FOR v_item IN SELECT * FROM public.trade_items WHERE trade_id = p_trade_id ORDER BY id ASC LOOP
    IF v_item.user_card_id IS NULL THEN
      CONTINUE;
    END IF;
    v_expected_current_owner := CASE WHEN v_item.owner_side = 'sender' THEN v_trade.receiver_id ELSE v_trade.sender_id END;
    v_original_owner := CASE WHEN v_item.owner_side = 'sender' THEN v_trade.sender_id ELSE v_trade.receiver_id END;

    UPDATE public.user_cards
    SET user_id = v_original_owner, is_traded = v_item.was_traded_before, is_favorite = false
    WHERE id = v_item.user_card_id AND user_id = v_expected_current_owner;

    IF FOUND THEN
      v_reverted_count := v_reverted_count + 1;
    END IF;
  END LOOP;

  UPDATE public.trades
  SET status = 'reverted',
      reverted_at = now(),
      reverted_by = v_admin,
      revert_reason = p_reason,
      updated_at = now()
  WHERE id = p_trade_id;

  PERFORM public.recalculate_user_stats(v_trade.sender_id);
  PERFORM public.recalculate_user_stats(v_trade.receiver_id);

  INSERT INTO public.notifications (user_id, type, title_key, payload)
  VALUES
    (v_trade.sender_id, 'trade_reverted', 'notifications.tradeRevertedByAdmin', jsonb_build_object('trade_id', p_trade_id, 'reason', p_reason)),
    (v_trade.receiver_id, 'trade_reverted', 'notifications.tradeRevertedByAdmin', jsonb_build_object('trade_id', p_trade_id, 'reason', p_reason));

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    v_admin,
    'trade_reverted',
    'trade',
    p_trade_id,
    jsonb_build_object(
      'reason', p_reason,
      'cards_returned', v_reverted_count,
      'cancelled_pending', v_cancelled_pending,
      'warnings', v_warnings
    )
  );

  RETURN jsonb_build_object(
    'requires_confirmation', false,
    'reverted', true,
    'cards_returned', v_reverted_count,
    'warnings', v_warnings
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_upsert_redeem_code(
  p_id UUID,
  p_code TEXT,
  p_reward_coins INTEGER,
  p_reward_packs INTEGER,
  p_max_uses INTEGER,
  p_expires_at TIMESTAMPTZ,
  p_is_active BOOLEAN
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_id UUID;
BEGIN
  IF p_id IS NULL THEN
    INSERT INTO public.redeem_codes (code, reward_coins, reward_packs, max_uses, expires_at, is_active, created_by)
    VALUES (upper(trim(p_code)), p_reward_coins, p_reward_packs, p_max_uses, p_expires_at, p_is_active, v_admin)
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.redeem_codes
    SET code = upper(trim(p_code)),
        reward_coins = p_reward_coins,
        reward_packs = p_reward_packs,
        max_uses = p_max_uses,
        expires_at = p_expires_at,
        is_active = p_is_active
    WHERE id = p_id
    RETURNING id INTO v_id;
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'redeem_code_upserted', 'redeem_code', v_id, jsonb_build_object('code', upper(trim(p_code))));

  RETURN v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_delete_redeem_code(
  p_code_id UUID
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_code TEXT;
BEGIN
  SELECT code INTO v_code FROM public.redeem_codes WHERE id = p_code_id;
  DELETE FROM public.redeem_codes WHERE id = p_code_id;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'redeem_code_deleted', 'redeem_code', p_code_id, jsonb_build_object('code', v_code));
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_update_bug_report(
  p_report_id UUID,
  p_status TEXT,
  p_admin_note TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
BEGIN
  UPDATE public.bug_reports
  SET status = p_status,
      admin_note = NULLIF(trim(COALESCE(p_admin_note, '')), ''),
      updated_at = now()
  WHERE id = p_report_id;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'bug_report_updated', 'bug_report', p_report_id, jsonb_build_object('status', p_status));
END;
$$;