CREATE TABLE IF NOT EXISTS public.admin_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id UUID,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created ON public.admin_audit_logs(created_at DESC);

ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS admin_audit_logs_admin_read ON public.admin_audit_logs;
CREATE POLICY admin_audit_logs_admin_read ON public.admin_audit_logs
  FOR SELECT TO authenticated
  USING (public.is_admin_user());

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.admin_audit_logs; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE OR REPLACE FUNCTION public.prune_admin_audit_logs()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.admin_audit_logs
  WHERE id NOT IN (
    SELECT id
    FROM public.admin_audit_logs
    ORDER BY created_at DESC, id DESC
    LIMIT 25
  );
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_prune_admin_audit_logs ON public.admin_audit_logs;
CREATE TRIGGER trg_prune_admin_audit_logs
  AFTER INSERT ON public.admin_audit_logs
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.prune_admin_audit_logs();

DELETE FROM public.admin_audit_logs
WHERE id NOT IN (
  SELECT id
  FROM public.admin_audit_logs
  ORDER BY created_at DESC, id DESC
  LIMIT 25
);

CREATE OR REPLACE FUNCTION public.admin_approve_user(
  p_target_user_id UUID,
  p_status TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_target public.profiles%ROWTYPE;
BEGIN
  IF p_status NOT IN ('approved', 'rejected', 'pending') THEN
    RAISE EXCEPTION 'Invalid status';
  END IF;

  IF p_status = 'rejected' THEN
    SELECT * INTO v_target FROM public.profiles WHERE id = p_target_user_id FOR UPDATE;
    IF FOUND AND v_target.role <> 'admin' AND v_target.status <> 'approved' THEN
      INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
      VALUES (
        v_admin,
        'user_approval_rejected',
        'profile',
        p_target_user_id,
        jsonb_build_object('username', v_target.username, 'discord_id', v_target.discord_id)
      );
      DELETE FROM public.profiles WHERE id = p_target_user_id;
      DELETE FROM auth.users WHERE id = p_target_user_id;
      RETURN;
    END IF;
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

DROP FUNCTION IF EXISTS public.admin_upsert_card(UUID, TEXT, UUID, INTEGER, TEXT, TEXT, TEXT, TEXT, NUMERIC, INTEGER, INTEGER, TEXT, BOOLEAN);
DROP FUNCTION IF EXISTS public.admin_upsert_card(UUID, TEXT, UUID, INTEGER, TEXT, TEXT, TEXT, TEXT, NUMERIC, INTEGER, INTEGER, TEXT, BOOLEAN, NUMERIC);

DROP FUNCTION IF EXISTS public.admin_upsert_card(
  UUID, TEXT, UUID, INTEGER, TEXT, TEXT, TEXT, TEXT, NUMERIC, INTEGER, INTEGER, TEXT, BOOLEAN, NUMERIC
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
  p_custom_style JSONB DEFAULT NULL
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
  v_insert_meta JSONB := '{}'::jsonb;
BEGIN
  IF p_rank IS NULL OR p_rank < 1 THEN
    SELECT COALESCE(MAX(rank), 0) + 1 INTO v_target_rank FROM public.cards WHERE status = 'active';
  ELSE
    v_target_rank := p_rank;
  END IF;

  IF NULLIF(trim(COALESCE(p_image_dhash, '')), '') IS NOT NULL THEN
    v_insert_meta := v_insert_meta || jsonb_build_object('image_dhash', trim(p_image_dhash));
  END IF;
  IF p_custom_style IS NOT NULL AND p_custom_style <> '{}'::jsonb THEN
    v_insert_meta := v_insert_meta || jsonb_build_object('custom_style', p_custom_style);
  END IF;

  IF p_id IS NULL THEN
    UPDATE public.cards
    SET rank = rank + 1, updated_at = now()
    WHERE status = 'active' AND rank >= v_target_rank;

    INSERT INTO public.cards (
      rank, name, rarity_id, source_label, description, image_path, image_hash,
      custom_drop_weight, custom_drop_rate, custom_dismantle_coins, custom_point_value, custom_border_color,
      is_hidden, status, metadata
    )
    VALUES (
      v_target_rank, p_name, p_rarity_id, p_source_label, NULLIF(trim(COALESCE(p_description, '')), ''),
      p_image_path, p_image_hash, p_custom_drop_weight, p_custom_drop_rate, p_custom_dismantle_coins,
      p_custom_point_value, p_custom_border_color, COALESCE(p_is_hidden, false), 'active',
      v_insert_meta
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
      custom_border_color, is_hidden, status, batch_id, metadata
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
      v_batch_id,
      CASE
        WHEN NULLIF(trim(COALESCE(v_item ->> 'image_dhash', '')), '') IS NOT NULL
        THEN jsonb_build_object('image_dhash', trim(v_item ->> 'image_dhash'))
        ELSE '{}'::jsonb
      END
    );
    v_count := v_count + 1;
  END LOOP;

  PERFORM public.bump_catalog_version();

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'batch_published', 'card_batch', v_batch_id, jsonb_build_object('label', p_label, 'card_count', v_count));

  RETURN v_batch_id;
END;
$$;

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
        bug_report_banned_until = CASE
          WHEN p_payload ? 'bug_report_banned_until' THEN (p_payload ->> 'bug_report_banned_until')::TIMESTAMPTZ
          ELSE bug_report_banned_until
        END,
        is_bug_report_permanently_banned = CASE
          WHEN p_payload ? 'is_bug_report_permanently_banned' THEN COALESCE((p_payload ->> 'is_bug_report_permanently_banned')::BOOLEAN, false)
          ELSE is_bug_report_permanently_banned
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

  IF COALESCE(v_trade.sender_coins, 0) > 0 OR COALESCE(v_trade.receiver_coins, 0) > 0 THEN
    UPDATE public.profiles
    SET bommel_coins = GREATEST(0, bommel_coins + COALESCE(v_trade.sender_coins, 0) - COALESCE(v_trade.receiver_coins, 0)),
        updated_at = now()
    WHERE id = v_trade.sender_id;

    UPDATE public.profiles
    SET bommel_coins = GREATEST(0, bommel_coins + COALESCE(v_trade.receiver_coins, 0) - COALESCE(v_trade.sender_coins, 0)),
        updated_at = now()
    WHERE id = v_trade.receiver_id;
  END IF;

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
  IF p_status NOT IN ('open', 'in_progress', 'resolved', 'closed', 'declined') THEN
    RAISE EXCEPTION 'Invalid bug report status: %', p_status;
  END IF;

  UPDATE public.bug_reports
  SET status = p_status,
      admin_note = NULLIF(trim(COALESCE(p_admin_note, '')), ''),
      updated_at = now()
  WHERE id = p_report_id;

  DELETE FROM public.bug_reports
  WHERE status IN ('resolved', 'closed', 'declined')
    AND id NOT IN (
      SELECT id
      FROM public.bug_reports
      WHERE status IN ('resolved', 'closed', 'declined')
      ORDER BY updated_at DESC, created_at DESC, id DESC
      LIMIT 10
    );

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'bug_report_updated', 'bug_report', p_report_id, jsonb_build_object('status', p_status));
END;
$$;

DELETE FROM public.bug_reports
WHERE status IN ('resolved', 'closed', 'declined')
  AND id NOT IN (
    SELECT id
    FROM public.bug_reports
    WHERE status IN ('resolved', 'closed', 'declined')
    ORDER BY updated_at DESC, created_at DESC, id DESC
    LIMIT 10
  );

CREATE OR REPLACE FUNCTION public.admin_revert_user_to_session(
  p_session_id UUID,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_session public.user_sessions%ROWTYPE;
  v_snap JSONB;
  v_user_id UUID;
  v_target_time TIMESTAMPTZ;
  v_current_card_ids UUID[];
  v_card_elem JSONB;
  v_badge_elem JSONB;
  v_clean_reason TEXT := NULLIF(trim(COALESCE(p_reason, '')), '');
  v_stats public.user_stats%ROWTYPE;
  v_profile public.profiles%ROWTYPE;
  v_before_stats JSONB;
  v_restored_stats JSONB;
  v_notice_id UUID;
  v_snap_packs_opened INTEGER;
BEGIN
  SELECT * INTO v_session FROM public.user_sessions WHERE id = p_session_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Session not found';
  END IF;

  v_user_id := v_session.user_id;
  v_snap := COALESCE(v_session.snapshot, '{}'::jsonb);
  v_target_time := COALESCE(v_session.ended_at, v_session.snapshot_at, v_session.last_active_at, v_session.started_at);

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'User profile not found';
  END IF;

  SELECT * INTO v_stats FROM public.user_stats WHERE user_id = v_user_id;
  v_before_stats := jsonb_build_object(
    'total_points', COALESCE(v_stats.total_points, 0),
    'unique_cards', COALESCE(v_stats.unique_cards, 0),
    'total_cards', COALESCE(v_stats.total_cards, 0),
    'packs_opened', COALESCE(v_stats.packs_opened, 0),
    'bommel_coins', COALESCE(v_profile.bommel_coins, 0),
    'packs_stored', COALESCE(v_profile.packs_stored, 0),
    'login_streak', COALESCE(v_profile.login_streak, 0)
  );

  SELECT COALESCE(array_agg(id ORDER BY id ASC), ARRAY[]::UUID[])
  INTO v_current_card_ids
  FROM public.user_cards
  WHERE user_id = v_user_id;

  IF array_length(v_current_card_ids, 1) IS NOT NULL THEN
    PERFORM public.cancel_pending_trades_for_cards(v_current_card_ids, 'profile_reverted_by_admin');
  END IF;

  DELETE FROM public.user_cards WHERE user_id = v_user_id;

  IF jsonb_typeof(v_snap -> 'cards') = 'array' THEN
    FOR v_card_elem IN SELECT * FROM jsonb_array_elements(v_snap -> 'cards') LOOP
      IF EXISTS (SELECT 1 FROM public.cards WHERE id = (v_card_elem ->> 'card_id')::UUID)
         AND EXISTS (SELECT 1 FROM public.finish_variants WHERE id = (v_card_elem ->> 'finish_id')::UUID) THEN
        INSERT INTO public.user_cards (
          id,
          user_id,
          card_id,
          finish_id,
          mint_number,
          rank_when_obtained,
          original_owner_id,
          origin,
          is_traded,
          is_favorite,
          obtained_at
        )
        VALUES (
          COALESCE(NULLIF(v_card_elem ->> 'id', '')::UUID, gen_random_uuid()),
          v_user_id,
          (v_card_elem ->> 'card_id')::UUID,
          (v_card_elem ->> 'finish_id')::UUID,
          GREATEST(1, COALESCE((v_card_elem ->> 'mint_number')::INTEGER, 1)),
          NULLIF(v_card_elem ->> 'rank_when_obtained', '')::INTEGER,
          CASE
            WHEN NULLIF(v_card_elem ->> 'original_owner_id', '') IS NOT NULL
                 AND EXISTS (SELECT 1 FROM public.profiles WHERE id = (v_card_elem ->> 'original_owner_id')::UUID)
            THEN (v_card_elem ->> 'original_owner_id')::UUID
            ELSE NULL
          END,
          CASE
            WHEN v_card_elem ->> 'origin' IN ('pack', 'admin', 'wonder_pick', 'fusion') THEN v_card_elem ->> 'origin'
            ELSE 'pack'
          END,
          COALESCE((v_card_elem ->> 'is_traded')::BOOLEAN, false),
          COALESCE((v_card_elem ->> 'is_favorite')::BOOLEAN, false),
          COALESCE(NULLIF(v_card_elem ->> 'obtained_at', '')::TIMESTAMPTZ, v_target_time)
        )
        ON CONFLICT (id) DO NOTHING;
      END IF;
    END LOOP;
  END IF;

  DELETE FROM public.pack_history
  WHERE user_id = v_user_id AND created_at > v_target_time;

  UPDATE public.profiles
  SET bommel_coins = GREATEST(0, COALESCE((v_snap ->> 'bommel_coins')::INTEGER, bommel_coins)),
      packs_stored = GREATEST(0, COALESCE((v_snap ->> 'packs_stored')::INTEGER, packs_stored)),
      last_pack_regen_at = COALESCE(NULLIF(v_snap ->> 'last_pack_regen_at', '')::TIMESTAMPTZ, last_pack_regen_at),
      login_streak = GREATEST(0, COALESCE((v_snap ->> 'login_streak')::INTEGER, 0)),
      longest_login_streak = GREATEST(0, COALESCE((v_snap ->> 'longest_login_streak')::INTEGER, 0)),
      last_login_claim_date = NULLIF(v_snap ->> 'last_login_claim_date', '')::DATE,
      dismantled_total = GREATEST(0, COALESCE((v_snap ->> 'dismantled_total')::INTEGER, 0)),
      dry_streak_no_epic = GREATEST(0, COALESCE((v_snap ->> 'dry_streak_no_epic')::INTEGER, 0)),
      dry_streak_no_rare = GREATEST(0, COALESCE((v_snap ->> 'dry_streak_no_rare')::INTEGER, 0)),
      updated_at = now()
  WHERE id = v_user_id;

  PERFORM set_config('bommel.skip_badge_notify', '1', true);
  DELETE FROM public.user_badges WHERE user_id = v_user_id;
  IF jsonb_typeof(v_snap -> 'badges') = 'array' THEN
    FOR v_badge_elem IN SELECT * FROM jsonb_array_elements(v_snap -> 'badges') LOOP
      IF NULLIF(v_badge_elem ->> 'badge_key', '') IS NOT NULL AND (v_badge_elem ->> 'badge_key') <> 'bug_hunter:1' THEN
        INSERT INTO public.user_badges (user_id, badge_key, earned_at, granted_by)
        VALUES (
          v_user_id,
          v_badge_elem ->> 'badge_key',
          COALESCE(NULLIF(v_badge_elem ->> 'earned_at', '')::TIMESTAMPTZ, v_target_time),
          CASE
            WHEN NULLIF(v_badge_elem ->> 'granted_by', '') IS NOT NULL
                 AND EXISTS (SELECT 1 FROM public.profiles WHERE id = (v_badge_elem ->> 'granted_by')::UUID)
            THEN (v_badge_elem ->> 'granted_by')::UUID
            ELSE NULL
          END
        )
        ON CONFLICT (user_id, badge_key) DO NOTHING;
      END IF;
    END LOOP;
  END IF;

  PERFORM public.recalculate_user_stats(v_user_id);

  v_snap_packs_opened := NULLIF(v_snap -> 'stats' ->> 'packs_opened', '')::INTEGER;
  IF v_snap_packs_opened IS NOT NULL THEN
    UPDATE public.user_stats
    SET packs_opened = v_snap_packs_opened, updated_at = now()
    WHERE user_id = v_user_id;
  END IF;

  SELECT * INTO v_stats FROM public.user_stats WHERE user_id = v_user_id;
  SELECT * INTO v_profile FROM public.profiles WHERE id = v_user_id;

  v_restored_stats := jsonb_build_object(
    'total_points', COALESCE(v_stats.total_points, 0),
    'unique_cards', COALESCE(v_stats.unique_cards, 0),
    'total_cards', COALESCE(v_stats.total_cards, 0),
    'packs_opened', COALESCE(v_stats.packs_opened, 0),
    'bommel_coins', COALESCE(v_profile.bommel_coins, 0),
    'packs_stored', COALESCE(v_profile.packs_stored, 0),
    'login_streak', COALESCE(v_profile.login_streak, 0),
    'previous', v_before_stats
  );

  INSERT INTO public.profile_revert_notices (
    user_id, admin_id, session_id, reverted_to_at, reason, restored_stats
  )
  VALUES (
    v_user_id, v_admin, p_session_id, v_target_time, v_clean_reason, v_restored_stats
  )
  RETURNING id INTO v_notice_id;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    v_admin,
    'profile_reverted_to_session',
    'profile',
    v_user_id,
    jsonb_build_object(
      'session_id', p_session_id,
      'reverted_to_at', v_target_time,
      'reason', v_clean_reason,
      'restored_stats', v_restored_stats
    )
  );

  RETURN jsonb_build_object(
    'notice_id', v_notice_id,
    'reverted_to_at', v_target_time,
    'restored_stats', v_restored_stats
  );
END;
$$;

CREATE TABLE IF NOT EXISTS public.admin_debug_states (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  snapshot JSONB NOT NULL DEFAULT '{}'::jsonb
);

ALTER TABLE public.admin_debug_states ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS admin_debug_states_admin_read ON public.admin_debug_states;
CREATE POLICY admin_debug_states_admin_read ON public.admin_debug_states
  FOR SELECT TO authenticated
  USING (public.is_admin_user() AND user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.admin_enter_debug_mode(
  p_unlimited_packs BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_profile public.profiles%ROWTYPE;
  v_cfg public.system_config%ROWTYPE;
  v_snap JSONB;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE id = v_admin FOR UPDATE;
  SELECT * INTO v_cfg FROM public.system_config WHERE id = 1;

  IF NOT COALESCE(v_profile.debug_mode_active, false) THEN
    v_snap := public.build_user_session_snapshot(v_admin);
    INSERT INTO public.admin_debug_states (user_id, started_at, snapshot)
    VALUES (v_admin, now(), v_snap)
    ON CONFLICT (user_id) DO UPDATE
      SET started_at = EXCLUDED.started_at,
          snapshot = EXCLUDED.snapshot;

    UPDATE public.profiles
    SET debug_mode_active = true,
        debug_unlimited_packs = COALESCE(p_unlimited_packs, false),
        packs_stored = CASE WHEN COALESCE(p_unlimited_packs, false) THEN GREATEST(packs_stored, v_cfg.pack_cap) ELSE packs_stored END,
        last_pack_regen_at = CASE WHEN COALESCE(p_unlimited_packs, false) THEN now() ELSE last_pack_regen_at END,
        updated_at = now()
    WHERE id = v_admin;
  ELSE
    UPDATE public.profiles
    SET debug_unlimited_packs = COALESCE(p_unlimited_packs, false),
        packs_stored = CASE WHEN COALESCE(p_unlimited_packs, false) THEN GREATEST(packs_stored, v_cfg.pack_cap) ELSE packs_stored END,
        last_pack_regen_at = CASE WHEN COALESCE(p_unlimited_packs, false) THEN now() ELSE last_pack_regen_at END,
        updated_at = now()
    WHERE id = v_admin;
  END IF;

  RETURN jsonb_build_object(
    'debug_mode_active', true,
    'debug_unlimited_packs', COALESCE(p_unlimited_packs, false)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_exit_debug_mode(
  p_keep_changes BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_profile public.profiles%ROWTYPE;
  v_dbg public.admin_debug_states%ROWTYPE;
  v_snap JSONB;
  v_started_at TIMESTAMPTZ;
  v_current_card_ids UUID[];
  v_card_elem JSONB;
  v_badge_elem JSONB;
  v_cosmetic_elem JSONB;
  v_snap_packs_opened INTEGER;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE id = v_admin FOR UPDATE;
  IF NOT COALESCE(v_profile.debug_mode_active, false) THEN
    DELETE FROM public.admin_debug_states WHERE user_id = v_admin;
    RETURN jsonb_build_object('reverted', false, 'kept', true);
  END IF;

  SELECT * INTO v_dbg FROM public.admin_debug_states WHERE user_id = v_admin;
  v_snap := v_dbg.snapshot;
  v_started_at := COALESCE(v_dbg.started_at, now());

  IF COALESCE(p_keep_changes, true) OR v_snap IS NULL THEN
    UPDATE public.profiles
    SET debug_mode_active = false,
        debug_unlimited_packs = false,
        updated_at = now()
    WHERE id = v_admin;
    DELETE FROM public.admin_debug_states WHERE user_id = v_admin;

    RETURN jsonb_build_object('reverted', false, 'kept', true);
  END IF;

  SELECT COALESCE(array_agg(id ORDER BY id ASC), ARRAY[]::UUID[])
  INTO v_current_card_ids
  FROM public.user_cards
  WHERE user_id = v_admin;

  IF array_length(v_current_card_ids, 1) IS NOT NULL THEN
    PERFORM public.cancel_pending_trades_for_cards(v_current_card_ids, 'debug_reverted');
  END IF;

  DELETE FROM public.user_cards WHERE user_id = v_admin;

  IF jsonb_typeof(v_snap -> 'cards') = 'array' THEN
    FOR v_card_elem IN SELECT * FROM jsonb_array_elements(v_snap -> 'cards') LOOP
      IF EXISTS (SELECT 1 FROM public.cards WHERE id = (v_card_elem ->> 'card_id')::UUID)
         AND EXISTS (SELECT 1 FROM public.finish_variants WHERE id = (v_card_elem ->> 'finish_id')::UUID) THEN
        INSERT INTO public.user_cards (
          id,
          user_id,
          card_id,
          finish_id,
          mint_number,
          rank_when_obtained,
          original_owner_id,
          origin,
          is_traded,
          is_favorite,
          obtained_at
        )
        VALUES (
          COALESCE(NULLIF(v_card_elem ->> 'id', '')::UUID, gen_random_uuid()),
          v_admin,
          (v_card_elem ->> 'card_id')::UUID,
          (v_card_elem ->> 'finish_id')::UUID,
          GREATEST(1, COALESCE((v_card_elem ->> 'mint_number')::INTEGER, 1)),
          NULLIF(v_card_elem ->> 'rank_when_obtained', '')::INTEGER,
          CASE
            WHEN NULLIF(v_card_elem ->> 'original_owner_id', '') IS NOT NULL
                 AND EXISTS (SELECT 1 FROM public.profiles WHERE id = (v_card_elem ->> 'original_owner_id')::UUID)
            THEN (v_card_elem ->> 'original_owner_id')::UUID
            ELSE NULL
          END,
          CASE
            WHEN v_card_elem ->> 'origin' IN ('pack', 'admin', 'wonder_pick', 'fusion') THEN v_card_elem ->> 'origin'
            ELSE 'pack'
          END,
          COALESCE((v_card_elem ->> 'is_traded')::BOOLEAN, false),
          COALESCE((v_card_elem ->> 'is_favorite')::BOOLEAN, false),
          COALESCE(NULLIF(v_card_elem ->> 'obtained_at', '')::TIMESTAMPTZ, v_started_at)
        )
        ON CONFLICT (id) DO NOTHING;
      END IF;
    END LOOP;
  END IF;

  DELETE FROM public.pack_history WHERE user_id = v_admin AND created_at >= v_started_at;
  DELETE FROM public.rare_pulls_feed WHERE user_id = v_admin AND created_at >= v_started_at;
  DELETE FROM public.user_daily_pack_purchases WHERE user_id = v_admin AND updated_at >= v_started_at;

  IF jsonb_typeof(v_snap -> 'cosmetics') = 'array' THEN
    DELETE FROM public.user_cosmetics WHERE user_id = v_admin;
    FOR v_cosmetic_elem IN SELECT * FROM jsonb_array_elements(v_snap -> 'cosmetics') LOOP
      IF NULLIF(v_cosmetic_elem ->> 'shop_item_id', '') IS NOT NULL
         AND EXISTS (SELECT 1 FROM public.shop_items WHERE id = (v_cosmetic_elem ->> 'shop_item_id')::UUID) THEN
        INSERT INTO public.user_cosmetics (user_id, shop_item_id, is_equipped, acquired_at)
        VALUES (
          v_admin,
          (v_cosmetic_elem ->> 'shop_item_id')::UUID,
          COALESCE((v_cosmetic_elem ->> 'is_equipped')::BOOLEAN, false),
          COALESCE(NULLIF(v_cosmetic_elem ->> 'acquired_at', '')::TIMESTAMPTZ, v_started_at)
        )
        ON CONFLICT (user_id, shop_item_id) DO NOTHING;
      END IF;
    END LOOP;
  END IF;

  UPDATE public.profiles
  SET bommel_coins = GREATEST(0, COALESCE((v_snap ->> 'bommel_coins')::INTEGER, bommel_coins)),
      packs_stored = GREATEST(0, COALESCE((v_snap ->> 'packs_stored')::INTEGER, packs_stored)),
      last_pack_regen_at = COALESCE(NULLIF(v_snap ->> 'last_pack_regen_at', '')::TIMESTAMPTZ, last_pack_regen_at),
      login_streak = GREATEST(0, COALESCE((v_snap ->> 'login_streak')::INTEGER, 0)),
      longest_login_streak = GREATEST(0, COALESCE((v_snap ->> 'longest_login_streak')::INTEGER, 0)),
      last_login_claim_date = NULLIF(v_snap ->> 'last_login_claim_date', '')::DATE,
      dismantled_total = GREATEST(0, COALESCE((v_snap ->> 'dismantled_total')::INTEGER, 0)),
      dry_streak_no_epic = GREATEST(0, COALESCE((v_snap ->> 'dry_streak_no_epic')::INTEGER, 0)),
      dry_streak_no_rare = GREATEST(0, COALESCE((v_snap ->> 'dry_streak_no_rare')::INTEGER, 0)),
      debug_mode_active = false,
      debug_unlimited_packs = false,
      updated_at = now()
  WHERE id = v_admin;

  DELETE FROM public.admin_debug_states WHERE user_id = v_admin;

  PERFORM set_config('bommel.skip_badge_notify', '1', true);
  DELETE FROM public.user_badges WHERE user_id = v_admin;
  IF jsonb_typeof(v_snap -> 'badges') = 'array' THEN
    FOR v_badge_elem IN SELECT * FROM jsonb_array_elements(v_snap -> 'badges') LOOP
      IF NULLIF(v_badge_elem ->> 'badge_key', '') IS NOT NULL AND (v_badge_elem ->> 'badge_key') <> 'bug_hunter:1' THEN
        INSERT INTO public.user_badges (user_id, badge_key, earned_at, granted_by)
        VALUES (
          v_admin,
          v_badge_elem ->> 'badge_key',
          COALESCE(NULLIF(v_badge_elem ->> 'earned_at', '')::TIMESTAMPTZ, v_started_at),
          CASE
            WHEN NULLIF(v_badge_elem ->> 'granted_by', '') IS NOT NULL
                 AND EXISTS (SELECT 1 FROM public.profiles WHERE id = (v_badge_elem ->> 'granted_by')::UUID)
            THEN (v_badge_elem ->> 'granted_by')::UUID
            ELSE NULL
          END
        )
        ON CONFLICT (user_id, badge_key) DO NOTHING;
      END IF;
    END LOOP;
  END IF;

  PERFORM public.recalculate_user_stats(v_admin);

  v_snap_packs_opened := NULLIF(v_snap -> 'stats' ->> 'packs_opened', '')::INTEGER;
  IF v_snap_packs_opened IS NOT NULL THEN
    UPDATE public.user_stats
    SET packs_opened = v_snap_packs_opened, updated_at = now()
    WHERE user_id = v_admin;
  END IF;

  RETURN jsonb_build_object('reverted', true, 'kept', false);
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
  v_total_coins BIGINT := 0;
  v_active_players INTEGER := 0;
  v_total_packs BIGINT := 0;
  v_total_cards BIGINT := 0;
  v_total_trades INTEGER := 0;
  v_unpulled_count INTEGER := 0;
  v_top_holders JSONB;
  v_rarest_unpulled JSONB;
  v_most_traded JSONB;
  v_luckiest JSONB;
  v_unluckiest JSONB;
BEGIN
  PERFORM public.assert_admin();

  SELECT COALESCE(SUM(bommel_coins), 0)::BIGINT, COUNT(*)::INTEGER
  INTO v_total_coins, v_active_players
  FROM public.profiles
  WHERE status = 'approved' AND NOT COALESCE(is_invisible, false);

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
    LIMIT 15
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

  RETURN jsonb_build_object(
    'total_coins_in_circulation', v_total_coins,
    'average_coins', CASE WHEN v_active_players > 0 THEN ROUND(v_total_coins::NUMERIC / v_active_players)::INTEGER ELSE 0 END,
    'total_packs_opened', v_total_packs,
    'total_cards_owned', v_total_cards,
    'total_accepted_trades', v_total_trades,
    'total_active_players', v_active_players,
    'unpulled_card_count', v_unpulled_count,
    'top_coin_holders', v_top_holders,
    'rarest_unpulled_cards', v_rarest_unpulled,
    'most_traded_cards', v_most_traded,
    'luckiest_users', v_luckiest,
    'unluckiest_users', v_unluckiest
  );
END;
$$;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_leaderboard_invisible BOOLEAN NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.admin_set_leaderboard_invisible(
  p_target_user_id UUID,
  p_hidden BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_hidden BOOLEAN := COALESCE(p_hidden, false);
BEGIN
  UPDATE public.profiles
  SET is_leaderboard_invisible = v_hidden,
      updated_at = now()
  WHERE id = p_target_user_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target user not found';
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    v_admin,
    'set_leaderboard_invisible',
    'profile',
    p_target_user_id,
    jsonb_build_object('is_leaderboard_invisible', v_hidden)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_leaderboard_invisible(UUID, BOOLEAN) TO authenticated;

CREATE OR REPLACE FUNCTION public.cleanup_expired_rejected_card_requests()
RETURNS TEXT[]
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_paths TEXT[] := ARRAY[]::TEXT[];
BEGIN
  PERFORM public.assert_helper_or_admin();

  WITH expired AS (
    SELECT cr.id, cr.image_path
    FROM public.card_requests cr
    WHERE cr.status = 'rejected'
      AND cr.reviewed_at IS NOT NULL
      AND cr.reviewed_at < now() - INTERVAL '7 days'
      AND cr.image_path <> ''
    FOR UPDATE SKIP LOCKED
  ),
  cleared AS (
    UPDATE public.card_requests cr
    SET image_path = '',
        updated_at = now()
    FROM expired e
    WHERE cr.id = e.id
    RETURNING e.image_path
  ),
  pruned_rejected AS (
    DELETE FROM public.card_requests cr
    WHERE cr.status = 'rejected'
      AND cr.id NOT IN (
        SELECT id
        FROM public.card_requests
        WHERE status = 'rejected'
        ORDER BY COALESCE(reviewed_at, updated_at, created_at) DESC, id DESC
        LIMIT 30
      )
    RETURNING cr.image_path
  ),
  pruned_approved AS (
    DELETE FROM public.card_requests cr
    WHERE cr.status = 'approved'
      AND cr.id NOT IN (
        SELECT id
        FROM public.card_requests
        WHERE status = 'approved'
        ORDER BY COALESCE(reviewed_at, updated_at, created_at) DESC, id DESC
        LIMIT 30
      )
  ),
  candidate_paths AS (
    SELECT image_path FROM cleared
    UNION ALL
    SELECT image_path FROM pruned_rejected WHERE image_path <> ''
  )
  SELECT COALESCE(array_agg(DISTINCT cp.image_path), ARRAY[]::TEXT[])
  INTO v_paths
  FROM candidate_paths cp
  WHERE NOT EXISTS (
    SELECT 1 FROM public.cards card WHERE card.image_path = cp.image_path
  );

  RETURN v_paths;
END;
$$;

GRANT EXECUTE ON FUNCTION public.cleanup_expired_rejected_card_requests() TO authenticated;

DELETE FROM public.card_requests
WHERE status = 'approved'
  AND id NOT IN (
    SELECT id
    FROM public.card_requests
    WHERE status = 'approved'
    ORDER BY COALESCE(reviewed_at, updated_at, created_at) DESC, id DESC
    LIMIT 30
  );

DELETE FROM public.card_requests
WHERE status = 'rejected'
  AND id NOT IN (
    SELECT id
    FROM public.card_requests
    WHERE status = 'rejected'
    ORDER BY COALESCE(reviewed_at, updated_at, created_at) DESC, id DESC
    LIMIT 30
  );
