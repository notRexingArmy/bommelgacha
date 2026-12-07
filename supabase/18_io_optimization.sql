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

DELETE FROM public.idempotency_keys
WHERE created_at < now() - INTERVAL '7 days';

DELETE FROM public.notifications
WHERE is_read = true
  AND created_at < now() - INTERVAL '30 days';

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
