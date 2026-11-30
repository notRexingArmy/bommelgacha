CREATE OR REPLACE FUNCTION public.start_user_session()
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_existing_id UUID;
  v_session_id UUID;
  v_snap JSONB;
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RETURN NULL;
  END IF;

  SELECT id INTO v_existing_id
  FROM public.user_sessions
  WHERE user_id = v_uid
    AND ended_at IS NULL
    AND last_active_at >= now() - INTERVAL '10 minutes'
  ORDER BY started_at DESC
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    UPDATE public.user_sessions
    SET last_active_at = now()
    WHERE id = v_existing_id
      AND last_active_at < now() - INTERVAL '60 seconds';

    UPDATE public.profiles
    SET last_seen_at = now()
    WHERE id = v_uid
      AND (last_seen_at IS NULL OR last_seen_at < now() - INTERVAL '60 seconds');

    RETURN v_existing_id;
  END IF;

  UPDATE public.user_sessions
  SET ended_at = COALESCE(last_active_at, now())
  WHERE user_id = v_uid AND ended_at IS NULL;

  v_snap := public.build_user_session_snapshot(v_uid);

  INSERT INTO public.user_sessions (user_id, started_at, last_active_at, snapshot, snapshot_at)
  VALUES (v_uid, now(), now(), v_snap, now())
  RETURNING id INTO v_session_id;

  DELETE FROM public.user_sessions
  WHERE user_id = v_uid
    AND id NOT IN (
      SELECT id
      FROM public.user_sessions
      WHERE user_id = v_uid
      ORDER BY started_at DESC
      LIMIT 10
    );

  DELETE FROM public.idempotency_keys
  WHERE user_id = v_uid
    AND created_at < now() - INTERVAL '7 days';

  DELETE FROM public.notifications
  WHERE user_id = v_uid
    AND is_read = true
    AND created_at < now() - INTERVAL '30 days';

  UPDATE public.profiles
  SET last_seen_at = now()
  WHERE id = v_uid;

  RETURN v_session_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.heartbeat_user_session(p_session_id UUID DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_target_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.profiles
  SET last_seen_at = now()
  WHERE id = v_uid
    AND (last_seen_at IS NULL OR last_seen_at < now() - INTERVAL '90 seconds');

  IF p_session_id IS NOT NULL THEN
    SELECT id INTO v_target_id
    FROM public.user_sessions
    WHERE id = p_session_id AND user_id = v_uid AND ended_at IS NULL;
  END IF;

  IF v_target_id IS NULL THEN
    SELECT id INTO v_target_id
    FROM public.user_sessions
    WHERE user_id = v_uid AND ended_at IS NULL
    ORDER BY started_at DESC
    LIMIT 1;
  END IF;

  IF v_target_id IS NOT NULL THEN
    UPDATE public.user_sessions
    SET last_active_at = now()
    WHERE id = v_target_id
      AND last_active_at < now() - INTERVAL '90 seconds';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.end_user_session(p_session_id UUID DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_target_id UUID;
  v_snapshot_at TIMESTAMPTZ;
  v_stats_changed BOOLEAN := false;
  v_snap JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  IF p_session_id IS NOT NULL THEN
    SELECT id, snapshot_at INTO v_target_id, v_snapshot_at
    FROM public.user_sessions
    WHERE id = p_session_id AND user_id = v_uid AND ended_at IS NULL;
  END IF;

  IF v_target_id IS NULL THEN
    SELECT id, snapshot_at INTO v_target_id, v_snapshot_at
    FROM public.user_sessions
    WHERE user_id = v_uid AND ended_at IS NULL
    ORDER BY started_at DESC
    LIMIT 1;
  END IF;

  IF v_target_id IS NOT NULL THEN
    SELECT EXISTS (
      SELECT 1
      FROM public.user_stats
      WHERE user_id = v_uid
        AND updated_at > COALESCE(v_snapshot_at, to_timestamp(0))
    ) INTO v_stats_changed;

    IF v_stats_changed THEN
      v_snap := public.build_user_session_snapshot(v_uid);
      UPDATE public.user_sessions
      SET last_active_at = now(),
          ended_at = now(),
          snapshot = v_snap,
          snapshot_at = now()
      WHERE id = v_target_id;
    ELSE
      UPDATE public.user_sessions
      SET last_active_at = now(),
          ended_at = now()
      WHERE id = v_target_id;
    END IF;
  END IF;

  UPDATE public.profiles
  SET last_seen_at = now()
  WHERE id = v_uid
    AND (last_seen_at IS NULL OR last_seen_at < now() - INTERVAL '60 seconds');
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
  v_online_users JSONB := '[]'::jsonb;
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
      WHERE p.last_seen_at >= now() - INTERVAL '5 minutes'
        OR EXISTS (
          SELECT 1
          FROM public.user_sessions s
          WHERE s.user_id = p.id
            AND s.ended_at IS NULL
            AND s.last_active_at >= now() - INTERVAL '5 minutes'
        )
    )::INTEGER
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
      AND (
        p.last_seen_at >= now() - INTERVAL '5 minutes'
        OR EXISTS (
          SELECT 1
          FROM public.user_sessions s
          WHERE s.user_id = p.id
            AND s.ended_at IS NULL
            AND s.last_active_at >= now() - INTERVAL '5 minutes'
        )
      )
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
  WHERE c.status = 'active'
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
      AND NOT EXISTS (
        SELECT 1
        FROM public.user_cards uc
        JOIN public.profiles p ON p.id = uc.user_id
        WHERE uc.card_id = c.id
          AND NOT COALESCE(p.is_invisible, false)
      )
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
    'online_users_list', v_online_users,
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

DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.user_sessions; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.cards; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.user_cards; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.user_stats; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.card_batches; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.admin_audit_logs; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.bug_reports; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.redeem_codes; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.user_badges; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.user_wishlists; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.user_cosmetics; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.user_blocks; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.user_daily_pack_purchases; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;

DELETE FROM public.user_sessions
WHERE id IN (
  SELECT id
  FROM (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY started_at DESC) AS rn
    FROM public.user_sessions
  ) ranked
  WHERE rn > 10
);

DELETE FROM public.idempotency_keys
WHERE created_at < now() - INTERVAL '7 days';

DELETE FROM public.notifications
WHERE is_read = true
  AND created_at < now() - INTERVAL '30 days';

CREATE INDEX IF NOT EXISTS idx_user_sessions_open_active
  ON public.user_sessions(user_id, last_active_at DESC)
  WHERE ended_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_idempotency_keys_created_at
  ON public.idempotency_keys(created_at);

CREATE INDEX IF NOT EXISTS idx_user_cards_card_visible_mint
  ON public.user_cards(card_id, mint_number)
  WHERE is_mint_hidden = false;

CREATE INDEX IF NOT EXISTS idx_profiles_approved_visible_seen
  ON public.profiles(last_seen_at DESC)
  WHERE status = 'approved' AND is_invisible = false;

CREATE INDEX IF NOT EXISTS idx_notifications_read_cleanup
  ON public.notifications(created_at)
  WHERE is_read = true;
