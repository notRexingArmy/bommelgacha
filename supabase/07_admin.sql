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

DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.admin_audit_logs; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;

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

DROP FUNCTION IF EXISTS public.admin_upsert_rarity(UUID, TEXT, TEXT, TEXT, INTEGER, NUMERIC, BOOLEAN, INTEGER, INTEGER, BOOLEAN, BOOLEAN, BOOLEAN, TEXT, JSONB, BOOLEAN);
DROP FUNCTION IF EXISTS public.admin_upsert_rarity(UUID, TEXT, TEXT, TEXT, INTEGER, NUMERIC, BOOLEAN, INTEGER, INTEGER, BOOLEAN, BOOLEAN, BOOLEAN, TEXT, JSONB, BOOLEAN, BOOLEAN);
DROP FUNCTION IF EXISTS public.admin_upsert_rarity(UUID, TEXT, TEXT, TEXT, INTEGER, NUMERIC, BOOLEAN, INTEGER, INTEGER, BOOLEAN, BOOLEAN, BOOLEAN, TEXT, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, NUMERIC);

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
  p_is_active BOOLEAN,
  p_is_secret BOOLEAN DEFAULT false,
  p_choice_enabled BOOLEAN DEFAULT false,
  p_choice_chance NUMERIC DEFAULT 0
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
  v_clean_chance NUMERIC(5, 2) := GREATEST(0, LEAST(100, COALESCE(p_choice_chance, 0)));
BEGIN
  IF p_id IS NULL THEN
    INSERT INTO public.rarities (
      slug, name_de, name_en, sort_order, drop_rate, use_individual_card_weights,
      base_dismantle_coins, base_point_value, triggers_announcement, triggers_custom_reveal,
      allow_per_card_border_color, border_effect_type, style_config, is_active, is_secret,
      choice_enabled, choice_chance
    )
    VALUES (
      p_slug, p_name_de, p_name_en, p_sort_order, p_drop_rate, p_use_individual_weights,
      p_base_dismantle_coins, p_base_point_value, p_triggers_announcement, p_triggers_custom_reveal,
      p_allow_per_card_border_color, p_border_effect_type, COALESCE(p_style_config, '{}'::jsonb), p_is_active,
      COALESCE(p_is_secret, false), COALESCE(p_choice_enabled, false), v_clean_chance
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
        is_secret = COALESCE(p_is_secret, false),
        choice_enabled = COALESCE(p_choice_enabled, false),
        choice_chance = v_clean_chance,
        updated_at = now()
    WHERE id = p_id
    RETURNING id INTO v_id;
  END IF;

  PERFORM public.bump_catalog_version();

  FOR v_user IN SELECT id FROM public.profiles WHERE status = 'approved' LOOP
    PERFORM public.recalculate_user_stats(v_user.id);
  END LOOP;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    v_admin,
    'rarity_upserted',
    'rarity',
    v_id,
    jsonb_build_object(
      'slug', p_slug,
      'drop_rate', p_drop_rate,
      'is_secret', COALESCE(p_is_secret, false),
      'choice_enabled', COALESCE(p_choice_enabled, false),
      'choice_chance', v_clean_chance
    )
  );

  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_upsert_rarity(UUID, TEXT, TEXT, TEXT, INTEGER, NUMERIC, BOOLEAN, INTEGER, INTEGER, BOOLEAN, BOOLEAN, BOOLEAN, TEXT, JSONB, BOOLEAN, BOOLEAN, BOOLEAN, NUMERIC) TO authenticated;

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
  v_target public.profiles%ROWTYPE;
  v_card public.cards%ROWTYPE;
  v_mint INTEGER;
  v_requested_mint INTEGER;
  v_slot INTEGER;
  v_quantity INTEGER;
  v_i INTEGER;
  v_uc_id UUID;
  v_uc_ids UUID[];
  v_cfg public.system_config%ROWTYPE;
  v_max_total_packs INTEGER := 30;
BEGIN
  SELECT * INTO v_target
  FROM public.profiles
  WHERE id = p_target_user_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Target user not found';
  END IF;

  IF p_action = 'adjust_economy' THEN
    SELECT * INTO v_cfg FROM public.system_config WHERE id = 1;
    v_max_total_packs := COALESCE(v_cfg.pack_cap, 10) + COALESCE(v_cfg.max_extra_packs, 20);
    UPDATE public.profiles
    SET bommel_coins = GREATEST(0, bommel_coins + COALESCE((p_payload ->> 'coins_delta')::INTEGER, 0)),
        packs_stored = LEAST(v_max_total_packs, GREATEST(0, packs_stored + COALESCE((p_payload ->> 'packs_delta')::INTEGER, 0))),
        last_pack_regen_at = CASE
          WHEN COALESCE((p_payload ->> 'reset_timer')::BOOLEAN, false) THEN now()
          ELSE last_pack_regen_at
        END,
        updated_at = now()
    WHERE id = p_target_user_id;

  ELSIF p_action = 'grant_card' THEN
    SELECT * INTO v_card
    FROM public.cards
    WHERE id = (p_payload ->> 'card_id')::UUID
    FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Card not found';
    END IF;

    v_requested_mint := NULLIF(COALESCE((p_payload ->> 'mint_number')::INTEGER, 0), 0);
    v_quantity := LEAST(20, GREATEST(1, COALESCE((p_payload ->> 'quantity')::INTEGER, 1)));

    IF COALESCE(v_target.is_invisible, false) THEN
      v_slot := COALESCE(GREATEST(1, v_requested_mint), GREATEST(1, COALESCE(v_card.mint_counter, 0) + 1));

      FOR v_i IN 0..(v_quantity - 1) LOOP
        INSERT INTO public.user_cards (
          user_id, card_id, finish_id, mint_number, rank_when_obtained, original_owner_id, origin, is_mint_hidden
        )
        VALUES (
          p_target_user_id,
          v_card.id,
          (p_payload ->> 'finish_id')::UUID,
          v_slot + v_i,
          v_card.rank,
          p_target_user_id,
          'admin',
          true
        );
      END LOOP;
    ELSE
      IF v_requested_mint IS NOT NULL AND v_requested_mint >= 1 THEN
        v_slot := v_requested_mint;

        UPDATE public.user_cards
        SET mint_number = mint_number + v_quantity
        WHERE card_id = v_card.id
          AND COALESCE(is_mint_hidden, false) = false
          AND mint_number >= v_slot;

        UPDATE public.cards
        SET mint_counter = GREATEST(COALESCE(mint_counter, 0) + v_quantity, v_slot + v_quantity - 1)
        WHERE id = v_card.id;
      ELSE
        UPDATE public.cards
        SET mint_counter = COALESCE(mint_counter, 0) + v_quantity
        WHERE id = v_card.id
        RETURNING mint_counter INTO v_mint;
        v_slot := v_mint - v_quantity + 1;
      END IF;

      FOR v_i IN 0..(v_quantity - 1) LOOP
        INSERT INTO public.user_cards (
          user_id, card_id, finish_id, mint_number, rank_when_obtained, original_owner_id, origin, is_mint_hidden
        )
        VALUES (
          p_target_user_id,
          v_card.id,
          (p_payload ->> 'finish_id')::UUID,
          v_slot + v_i,
          v_card.rank,
          p_target_user_id,
          'admin',
          false
        );
      END LOOP;
    END IF;

    PERFORM public.recalculate_user_stats(p_target_user_id);
    PERFORM public.evaluate_user_badges(p_target_user_id);

  ELSIF p_action = 'remove_card' THEN
    v_uc_id := (p_payload ->> 'user_card_id')::UUID;
    PERFORM public.cancel_pending_trades_for_cards(ARRAY[v_uc_id], 'removed_by_admin');
    DELETE FROM public.user_cards WHERE id = v_uc_id AND user_id = p_target_user_id;
    PERFORM public.recalculate_user_stats(p_target_user_id);
    PERFORM public.evaluate_user_badges(p_target_user_id);

  ELSIF p_action = 'remove_cards_bulk' THEN
    SELECT ARRAY(
      SELECT uc.id
      FROM public.user_cards uc
      WHERE uc.user_id = p_target_user_id
        AND uc.id = ANY(
          ARRAY(
            SELECT elem::UUID
            FROM jsonb_array_elements_text(COALESCE(p_payload -> 'user_card_ids', '[]'::jsonb)) AS elem
          )
        )
    ) INTO v_uc_ids;

    IF COALESCE(array_length(v_uc_ids, 1), 0) > 0 THEN
      PERFORM public.cancel_pending_trades_for_cards(v_uc_ids, 'removed_by_admin');
      DELETE FROM public.user_cards WHERE id = ANY(v_uc_ids) AND user_id = p_target_user_id;
      PERFORM public.recalculate_user_stats(p_target_user_id);
      PERFORM public.evaluate_user_badges(p_target_user_id);
    END IF;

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

DROP FUNCTION IF EXISTS public.admin_revert_user_to_session(UUID, TEXT);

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

DROP FUNCTION IF EXISTS public.admin_enter_debug_mode(BOOLEAN);
DROP FUNCTION IF EXISTS public.admin_enter_debug_mode(BOOLEAN, BOOLEAN);

CREATE OR REPLACE FUNCTION public.admin_enter_debug_mode(
  p_unlimited_packs BOOLEAN DEFAULT false,
  p_unlimited_coins BOOLEAN DEFAULT false,
  p_unlock_all_shop BOOLEAN DEFAULT false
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
        debug_unlimited_coins = COALESCE(p_unlimited_coins, false),
        debug_unlock_all_shop = COALESCE(p_unlock_all_shop, false),
        packs_stored = CASE WHEN COALESCE(p_unlimited_packs, false) THEN GREATEST(packs_stored, v_cfg.pack_cap) ELSE packs_stored END,
        last_pack_regen_at = CASE WHEN COALESCE(p_unlimited_packs, false) THEN now() ELSE last_pack_regen_at END,
        updated_at = now()
    WHERE id = v_admin;
  ELSE
    UPDATE public.profiles
    SET debug_unlimited_packs = COALESCE(p_unlimited_packs, false),
        debug_unlimited_coins = COALESCE(p_unlimited_coins, false),
        debug_unlock_all_shop = COALESCE(p_unlock_all_shop, false),
        packs_stored = CASE WHEN COALESCE(p_unlimited_packs, false) THEN GREATEST(packs_stored, v_cfg.pack_cap) ELSE packs_stored END,
        last_pack_regen_at = CASE WHEN COALESCE(p_unlimited_packs, false) THEN now() ELSE last_pack_regen_at END,
        updated_at = now()
    WHERE id = v_admin;
  END IF;

  IF COALESCE(p_unlock_all_shop, false) THEN
    INSERT INTO public.user_cosmetics (user_id, shop_item_id, is_equipped)
    SELECT v_admin, si.id, false
    FROM public.shop_items si
    WHERE si.is_active = true AND si.category <> 'title'
    ON CONFLICT (user_id, shop_item_id) DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'debug_mode_active', true,
    'debug_unlimited_packs', COALESCE(p_unlimited_packs, false),
    'debug_unlimited_coins', COALESCE(p_unlimited_coins, false),
    'debug_unlock_all_shop', COALESCE(p_unlock_all_shop, false)
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_enter_debug_mode(BOOLEAN, BOOLEAN, BOOLEAN) TO authenticated;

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
  v_reverted_card_ids UUID[];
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
        debug_unlimited_coins = false,
        debug_unlock_all_shop = false,
        debug_local_event = NULL,
        updated_at = now()
    WHERE id = v_admin;
    DELETE FROM public.admin_debug_states WHERE user_id = v_admin;

    RETURN jsonb_build_object('reverted', false, 'kept', true);
  END IF;

  SELECT COALESCE(array_agg(id ORDER BY id ASC), ARRAY[]::UUID[])
  INTO v_current_card_ids
  FROM public.user_cards
  WHERE user_id = v_admin;

  SELECT COALESCE(array_agg(DISTINCT card_id), ARRAY[]::UUID[])
  INTO v_reverted_card_ids
  FROM public.user_cards
  WHERE user_id = v_admin
    AND COALESCE(is_mint_hidden, false) = false
    AND mint_number > 0;

  IF array_length(v_current_card_ids, 1) IS NOT NULL THEN
    PERFORM public.cancel_pending_trades_for_cards(v_current_card_ids, 'debug_reverted');
  END IF;

  PERFORM set_config('app.skip_mint_recompact', 'on', true);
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

  PERFORM set_config('app.skip_mint_recompact', 'off', true);
  IF array_length(v_reverted_card_ids, 1) IS NOT NULL THEN
    PERFORM public.recompact_card_mints(v_reverted_card_ids);
  END IF;

  DELETE FROM public.pack_history WHERE user_id = v_admin AND created_at >= v_started_at;
  DELETE FROM public.rare_pulls_feed WHERE user_id = v_admin AND created_at >= v_started_at;
  DELETE FROM public.user_daily_pack_purchases WHERE user_id = v_admin AND updated_at >= v_started_at;
  DELETE FROM public.user_pack_shop_windows WHERE user_id = v_admin AND updated_at >= v_started_at;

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
      debug_unlimited_coins = false,
      debug_unlock_all_shop = false,
      debug_local_event = NULL,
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

CREATE OR REPLACE FUNCTION public.admin_update_pack_shop_config(
  p_pack_type_id UUID,
  p_daily_purchase_limit INTEGER,
  p_purchase_cooldown_hours INTEGER,
  p_coin_price INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_limit INTEGER := GREATEST(1, LEAST(100, COALESCE(p_daily_purchase_limit, 5)));
  v_hours INTEGER := GREATEST(1, LEAST(168, COALESCE(p_purchase_cooldown_hours, 24)));
  v_row public.pack_types%ROWTYPE;
BEGIN
  IF p_coin_price IS NOT NULL AND p_coin_price < 0 THEN
    RAISE EXCEPTION 'Invalid coin price';
  END IF;

  UPDATE public.pack_types
  SET daily_purchase_limit = v_limit,
      purchase_cooldown_hours = v_hours,
      coin_price = COALESCE(p_coin_price, coin_price)
  WHERE id = p_pack_type_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Pack type not found';
  END IF;

  UPDATE public.system_config
  SET catalog_version = catalog_version + 1,
      updated_at = now()
  WHERE id = 1;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    v_admin,
    'pack_shop_config_updated',
    'pack_type',
    v_row.id,
    jsonb_build_object(
      'daily_purchase_limit', v_row.daily_purchase_limit,
      'purchase_cooldown_hours', v_row.purchase_cooldown_hours,
      'coin_price', v_row.coin_price
    )
  );

  RETURN jsonb_build_object(
    'pack_type_id', v_row.id,
    'daily_purchase_limit', v_row.daily_purchase_limit,
    'purchase_cooldown_hours', v_row.purchase_cooldown_hours,
    'coin_price', v_row.coin_price
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_update_pack_shop_config(UUID, INTEGER, INTEGER, INTEGER) TO authenticated;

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
  v_online_users JSONB := '[]'::jsonb;
  v_top_holders JSONB;
  v_rarest_unpulled JSONB;
  v_most_traded JSONB;
  v_luckiest JSONB := '[]'::jsonb;
  v_unluckiest JSONB := '[]'::jsonb;
  v_luck_avg NUMERIC := 0;
BEGIN
  IF (SELECT auth.uid()) IS NULL OR NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  v_is_admin := public.is_admin_user();

  SELECT
    COALESCE(SUM(p.bommel_coins), 0)::BIGINT,
    COUNT(*)::INTEGER,
    COUNT(*) FILTER (WHERE p.last_seen_at >= now() - INTERVAL '5 minutes')::INTEGER
  INTO v_total_coins, v_total_players, v_online_players
  FROM public.profiles p
  WHERE p.status = 'approved' AND NOT COALESCE(p.is_invisible, false);

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_online_users
  FROM (
    SELECT
      p.id AS user_id,
      p.username,
      p.avatar_url,
      p.role,
      p.name_color,
      p.last_seen_at
    FROM public.profiles p
    WHERE p.status = 'approved'
      AND NOT COALESCE(p.is_invisible, false)
      AND p.last_seen_at >= now() - INTERVAL '5 minutes'
    ORDER BY p.last_seen_at DESC NULLS LAST, p.username ASC
  ) t;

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
  JOIN public.rarities r ON r.id = c.rarity_id
  WHERE c.status = 'active'
    AND NOT COALESCE(c.is_hidden, false)
    AND (v_is_admin OR NOT COALESCE(r.is_secret, false) OR c.first_discovered_at IS NOT NULL)
    AND NOT EXISTS (
      SELECT 1
      FROM public.user_cards uc
      JOIN public.profiles p ON p.id = uc.user_id
      WHERE uc.card_id = c.id
        AND NOT COALESCE(p.is_invisible, false)
    );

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
      AND NOT COALESCE(c.is_hidden, false)
      AND (v_is_admin OR NOT COALESCE(r.is_secret, false) OR c.first_discovered_at IS NOT NULL)
      AND NOT EXISTS (
        SELECT 1
        FROM public.user_cards uc
        JOIN public.profiles p ON p.id = uc.user_id
        WHERE uc.card_id = c.id
          AND NOT COALESCE(p.is_invisible, false)
      )
    ORDER BY r.sort_order ASC, c.rank ASC
    LIMIT 10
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
    WHERE v_is_admin OR (NOT COALESCE(c.is_hidden, false) AND (NOT COALESCE(r.is_secret, false) OR c.first_discovered_at IS NOT NULL))
    GROUP BY c.id, c.rank, c.name, r.id, r.name_de, r.name_en
    ORDER BY trade_count DESC, c.rank ASC
    LIMIT 10
  ) t;

  WITH per_user AS (
    SELECT
      p.id AS user_id,
      p.username,
      COALESCE(us.packs_opened, 0)::INTEGER AS packs_opened,
      COALESCE(p.dry_streak_no_epic, 0)::INTEGER AS dry_streak_no_epic,
      COALESCE(COUNT(uc.id) FILTER (WHERE r.sort_order <= 3 OR COALESCE(r.is_secret, false)), 0)::INTEGER AS mythical_plus_pulls,
      COALESCE(COUNT(uc.id) FILTER (WHERE r.sort_order = 4 AND NOT COALESCE(r.is_secret, false)), 0)::INTEGER AS legendary_pulls,
      COALESCE(COUNT(uc.id) FILTER (WHERE r.sort_order IN (5, 6) AND NOT COALESCE(r.is_secret, false)), 0)::INTEGER AS epic_pulls,
      COALESCE(COUNT(uc.id) FILTER (WHERE fv.slug = 'holo'), 0)::INTEGER AS holo_pulls,
      COALESCE(COUNT(uc.id) FILTER (WHERE fv.slug = 'bommel'), 0)::INTEGER AS bommel_pulls
    FROM public.profiles p
    LEFT JOIN public.user_stats us ON us.user_id = p.id
    LEFT JOIN public.user_cards uc
      ON uc.origin = 'pack'
      AND COALESCE(uc.original_owner_id, uc.user_id) = p.id
    LEFT JOIN public.cards c ON c.id = uc.card_id AND c.status = 'active'
    LEFT JOIN public.rarities r ON r.id = c.rarity_id
    LEFT JOIN public.finish_variants fv ON fv.id = uc.finish_id
    WHERE p.status = 'approved'
      AND NOT COALESCE(p.is_invisible, false)
      AND NOT COALESCE(p.is_leaderboard_invisible, false)
      AND COALESCE(us.packs_opened, 0) >= 5
    GROUP BY p.id, p.username, us.packs_opened, p.dry_streak_no_epic
  ),
  scored_pts AS (
    SELECT
      user_id,
      username,
      packs_opened,
      dry_streak_no_epic,
      mythical_plus_pulls,
      legendary_pulls,
      (mythical_plus_pulls + legendary_pulls)::INTEGER AS leg_plus_pulls,
      epic_pulls,
      holo_pulls,
      bommel_pulls,
      ROUND(
        (mythical_plus_pulls * 25.0)
        + (legendary_pulls * 10.0)
        + (epic_pulls * 2.0)
        + (bommel_pulls * 8.0)
        + (holo_pulls * 1.5),
        1
      ) AS luck_points
    FROM per_user
  ),
  scored AS (
    SELECT
      *,
      ROUND(luck_points / GREATEST(1, packs_opened), 2) AS value_per_pack,
      AVG(luck_points / GREATEST(1, packs_opened)) OVER () AS global_avg_vpp
    FROM scored_pts
  ),
  final_luck AS (
    SELECT
      user_id,
      username,
      packs_opened,
      holo_pulls,
      bommel_pulls,
      leg_plus_pulls,
      mythical_plus_pulls,
      legendary_pulls,
      epic_pulls,
      luck_points,
      dry_streak_no_epic,
      value_per_pack,
      global_avg_vpp,
      CASE
        WHEN global_avg_vpp > 0 THEN ROUND((value_per_pack / global_avg_vpp) * 100)::INTEGER
        ELSE 100
      END AS luck_score
    FROM scored
  )
  SELECT
    COALESCE((
      SELECT jsonb_agg(row_to_json(x))
      FROM (
        SELECT
          user_id, username, packs_opened, holo_pulls, bommel_pulls,
          leg_plus_pulls, mythical_plus_pulls, legendary_pulls, epic_pulls,
          luck_points, dry_streak_no_epic, value_per_pack, luck_score
        FROM final_luck
        ORDER BY luck_score DESC, value_per_pack DESC, packs_opened DESC
        LIMIT 6
      ) x
    ), '[]'::jsonb),
    COALESCE((
      SELECT jsonb_agg(row_to_json(x))
      FROM (
        SELECT
          user_id, username, packs_opened, holo_pulls, bommel_pulls,
          leg_plus_pulls, mythical_plus_pulls, legendary_pulls, epic_pulls,
          luck_points, dry_streak_no_epic, value_per_pack, luck_score
        FROM final_luck
        ORDER BY luck_score ASC, dry_streak_no_epic DESC, value_per_pack ASC
        LIMIT 6
      ) x
    ), '[]'::jsonb),
    COALESCE(ROUND(MAX(global_avg_vpp), 2), 0)
  INTO v_luckiest, v_unluckiest, v_luck_avg
  FROM final_luck;

  RETURN jsonb_build_object(
    'total_coins_in_circulation', v_total_coins,
    'average_coins', CASE WHEN v_total_players > 0 THEN ROUND(v_total_coins::NUMERIC / v_total_players)::INTEGER ELSE 0 END,
    'total_packs_opened', v_total_packs,
    'total_cards_owned', v_total_cards,
    'total_accepted_trades', v_total_trades,
    'total_players', v_total_players,
    'online_players', v_online_players,
    'online_users_list', v_online_users,
    'total_active_players', v_total_players,
    'unpulled_card_count', v_unpulled_count,
    'top_coin_holders', v_top_holders,
    'rarest_unpulled_cards', v_rarest_unpulled,
    'most_traded_cards', v_most_traded,
    'luckiest_users', v_luckiest,
    'unluckiest_users', v_unluckiest,
    'luck_avg_per_pack', v_luck_avg
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_get_economy_dashboard() TO authenticated;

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

  SELECT COUNT(*)::INTEGER INTO v_count
  FROM public.profiles
  WHERE status = 'approved';

  IF NOT v_is_service THEN
    INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
    VALUES (
      auth.uid(),
      'app_update_announced',
      'system_config',
      NULL,
      jsonb_build_object('version', v_clean, 'online_target_users', v_count)
    );
  END IF;

  RETURN v_count;
END;
$$;

GRANT EXECUTE ON FUNCTION public.announce_app_update(TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_update_feature_request(
  p_request_id UUID,
  p_status TEXT,
  p_admin_note TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
BEGIN
  IF p_status NOT IN ('open', 'planned', 'in_progress', 'done', 'declined') THEN
    RAISE EXCEPTION 'Invalid feature request status: %', p_status;
  END IF;

  UPDATE public.feature_requests
  SET status = p_status,
      admin_note = NULLIF(trim(COALESCE(p_admin_note, '')), ''),
      updated_at = now()
  WHERE id = p_request_id;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'feature_request_updated', 'feature_request', p_request_id, jsonb_build_object('status', p_status));
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_update_feature_request(UUID, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.recompact_card_mints(p_card_ids UUID[])
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_card_ids UUID[];
  v_card_id UUID;
  v_max_mint INTEGER;
  v_fixed_cards INTEGER := 0;
BEGIN
  SELECT ARRAY(
    SELECT DISTINCT c.id
    FROM public.cards c
    WHERE c.id = ANY(COALESCE(p_card_ids, ARRAY[]::UUID[]))
    ORDER BY c.id ASC
  ) INTO v_card_ids;

  IF COALESCE(array_length(v_card_ids, 1), 0) = 0 THEN
    RETURN 0;
  END IF;

  PERFORM 1
  FROM public.cards c
  WHERE c.id = ANY(v_card_ids)
  ORDER BY c.id ASC
  FOR UPDATE;

  FOREACH v_card_id IN ARRAY v_card_ids LOOP
    WITH ranked AS (
      SELECT
        uc.id,
        ROW_NUMBER() OVER (ORDER BY uc.mint_number ASC, uc.obtained_at ASC, uc.id ASC)::INTEGER AS new_mint
      FROM public.user_cards uc
      WHERE uc.card_id = v_card_id
        AND COALESCE(uc.is_mint_hidden, false) = false
        AND uc.mint_number > 0
    )
    UPDATE public.user_cards uc
    SET mint_number = r.new_mint
    FROM ranked r
    WHERE uc.id = r.id
      AND uc.mint_number IS DISTINCT FROM r.new_mint;

    SELECT COUNT(*)::INTEGER
    INTO v_max_mint
    FROM public.user_cards uc
    WHERE uc.card_id = v_card_id
      AND COALESCE(uc.is_mint_hidden, false) = false
      AND uc.mint_number > 0;

    UPDATE public.cards
    SET mint_counter = v_max_mint
    WHERE id = v_card_id
      AND mint_counter IS DISTINCT FROM v_max_mint;

    v_fixed_cards := v_fixed_cards + 1;
  END LOOP;

  RETURN v_fixed_cards;
END;
$$;

REVOKE ALL ON FUNCTION public.recompact_card_mints(UUID[]) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.trg_fn_recompact_mints_after_delete()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_card_ids UUID[];
BEGIN
  IF COALESCE(current_setting('app.skip_mint_recompact', true), '') = 'on' THEN
    RETURN NULL;
  END IF;

  SELECT ARRAY(
    SELECT DISTINCT d.card_id
    FROM deleted_rows d
    WHERE COALESCE(d.is_mint_hidden, false) = false
      AND d.mint_number > 0
  ) INTO v_card_ids;

  IF COALESCE(array_length(v_card_ids, 1), 0) > 0 THEN
    PERFORM public.recompact_card_mints(v_card_ids);
  END IF;

  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_recompact_mints_after_delete ON public.user_cards;
CREATE TRIGGER trg_recompact_mints_after_delete
  AFTER DELETE ON public.user_cards
  REFERENCING OLD TABLE AS deleted_rows
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.trg_fn_recompact_mints_after_delete();

CREATE OR REPLACE FUNCTION public.admin_check_and_recompact_mints(
  p_apply BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_total_cards INTEGER := 0;
  v_cards_with_issues INTEGER := 0;
  v_copies_to_shift INTEGER := 0;
  v_counters_out_of_sync INTEGER := 0;
  v_issue_card_ids UUID[] := ARRAY[]::UUID[];
  v_sample_issues JSONB := '[]'::jsonb;
  v_cards_fixed INTEGER := 0;
BEGIN
  WITH visible_copies AS (
    SELECT
      uc.card_id,
      uc.mint_number,
      ROW_NUMBER() OVER (
        PARTITION BY uc.card_id
        ORDER BY uc.mint_number ASC, uc.obtained_at ASC, uc.id ASC
      )::INTEGER AS expected_mint
    FROM public.user_cards uc
    WHERE COALESCE(uc.is_mint_hidden, false) = false
      AND uc.mint_number > 0
  ),
  per_card AS (
    SELECT
      c.id AS card_id,
      c.name AS card_name,
      c.rank AS card_rank,
      COALESCE(c.mint_counter, 0) AS current_counter,
      COUNT(vc.card_id)::INTEGER AS actual_copies,
      COALESCE(SUM(CASE WHEN vc.mint_number IS DISTINCT FROM vc.expected_mint THEN 1 ELSE 0 END), 0)::INTEGER AS copies_to_shift
    FROM public.cards c
    LEFT JOIN visible_copies vc ON vc.card_id = c.id
    GROUP BY c.id, c.name, c.rank, c.mint_counter
  ),
  issues AS (
    SELECT
      p.*,
      (p.current_counter IS DISTINCT FROM p.actual_copies) AS counter_mismatch
    FROM per_card p
    WHERE p.copies_to_shift > 0
       OR p.current_counter IS DISTINCT FROM p.actual_copies
  )
  SELECT
    (SELECT COUNT(*)::INTEGER FROM per_card),
    COUNT(*)::INTEGER,
    COALESCE(SUM(i.copies_to_shift), 0)::INTEGER,
    COALESCE(SUM(CASE WHEN i.counter_mismatch THEN 1 ELSE 0 END), 0)::INTEGER,
    COALESCE(ARRAY_AGG(i.card_id ORDER BY i.card_rank ASC), ARRAY[]::UUID[]),
    COALESCE(
      (
        SELECT jsonb_agg(
          jsonb_build_object(
            'card_id', s.card_id,
            'card_name', s.card_name,
            'card_rank', s.card_rank,
            'current_counter', s.current_counter,
            'actual_copies', s.actual_copies,
            'copies_to_shift', s.copies_to_shift
          )
          ORDER BY s.card_rank ASC
        )
        FROM (
          SELECT * FROM issues ORDER BY copies_to_shift DESC, card_rank ASC LIMIT 50
        ) s
      ),
      '[]'::jsonb
    )
  INTO
    v_total_cards,
    v_cards_with_issues,
    v_copies_to_shift,
    v_counters_out_of_sync,
    v_issue_card_ids,
    v_sample_issues
  FROM issues i;

  IF p_apply AND v_cards_with_issues > 0 THEN
    v_cards_fixed := public.recompact_card_mints(v_issue_card_ids);
    INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
    VALUES (
      v_admin,
      'recompact_mints',
      'cards',
      NULL,
      jsonb_build_object(
        'cards_fixed', v_cards_fixed,
        'copies_shifted', v_copies_to_shift,
        'counters_synced', v_counters_out_of_sync
      )
    );
  END IF;

  RETURN jsonb_build_object(
    'applied', p_apply,
    'total_cards_checked', v_total_cards,
    'cards_with_issues', v_cards_with_issues,
    'copies_needing_shift', v_copies_to_shift,
    'counters_out_of_sync', v_counters_out_of_sync,
    'cards_fixed', v_cards_fixed,
    'sample_issues', v_sample_issues
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_check_and_recompact_mints(BOOLEAN) TO authenticated;

ALTER TABLE public.system_config
  ADD COLUMN IF NOT EXISTS max_extra_packs INTEGER NOT NULL DEFAULT 20,
  ADD COLUMN IF NOT EXISTS trade_min_value_ratio NUMERIC(5, 4) NOT NULL DEFAULT 0.25;

CREATE OR REPLACE FUNCTION public.admin_update_system_rules(
  p_max_extra_packs INTEGER DEFAULT NULL,
  p_trade_min_value_ratio NUMERIC DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_cfg public.system_config%ROWTYPE;
BEGIN
  UPDATE public.system_config
  SET max_extra_packs = GREATEST(0, LEAST(500, COALESCE(p_max_extra_packs, max_extra_packs))),
      trade_min_value_ratio = GREATEST(0, LEAST(1, COALESCE(p_trade_min_value_ratio, trade_min_value_ratio))),
      updated_at = now()
  WHERE id = 1
  RETURNING * INTO v_cfg;

  PERFORM public.bump_catalog_version();

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    v_admin,
    'system_rules_updated',
    'system_config',
    NULL,
    jsonb_build_object(
      'max_extra_packs', v_cfg.max_extra_packs,
      'trade_min_value_ratio', v_cfg.trade_min_value_ratio
    )
  );

  RETURN jsonb_build_object(
    'max_extra_packs', v_cfg.max_extra_packs,
    'trade_min_value_ratio', v_cfg.trade_min_value_ratio
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_update_system_rules(INTEGER, NUMERIC) TO authenticated;
