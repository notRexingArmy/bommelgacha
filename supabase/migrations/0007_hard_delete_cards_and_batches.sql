DROP FUNCTION IF EXISTS public.admin_rollback_batch(UUID, TEXT);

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

DROP FUNCTION IF EXISTS public.admin_delete_card(UUID, TEXT);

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

DO $$
DECLARE
  v_reverted_ids UUID[];
BEGIN
  SELECT COALESCE(array_agg(id), ARRAY[]::UUID[])
  INTO v_reverted_ids
  FROM public.cards
  WHERE status = 'reverted';

  IF array_length(v_reverted_ids, 1) IS NOT NULL THEN
    DELETE FROM public.user_cards WHERE card_id = ANY(v_reverted_ids);
    DELETE FROM public.trade_items WHERE card_id = ANY(v_reverted_ids);
    DELETE FROM public.rare_pulls_feed WHERE card_id = ANY(v_reverted_ids);
    DELETE FROM public.cards WHERE id = ANY(v_reverted_ids);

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

    PERFORM public.bump_catalog_version();
  END IF;
END $$;
