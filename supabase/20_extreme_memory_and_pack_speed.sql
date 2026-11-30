DROP POLICY IF EXISTS system_config_read ON public.system_config;
CREATE POLICY system_config_read ON public.system_config
  FOR SELECT TO authenticated
  USING ((SELECT public.is_approved_user()));

DROP POLICY IF EXISTS profiles_read_own_or_approved ON public.profiles;
CREATE POLICY profiles_read_own_or_approved ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR (SELECT public.is_admin_user())
    OR ((SELECT public.is_approved_user()) AND NOT COALESCE(is_invisible, false))
  );

CREATE OR REPLACE FUNCTION public.secret_rarity_ids()
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(id), ARRAY[]::UUID[])
  FROM public.rarities
  WHERE COALESCE(is_secret, false) = true;
$$;

CREATE OR REPLACE FUNCTION public.discovered_secret_rarity_ids()
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(DISTINCT c.rarity_id), ARRAY[]::UUID[])
  FROM public.cards c
  JOIN public.rarities r ON r.id = c.rarity_id
  WHERE COALESCE(r.is_secret, false) = true
    AND c.status = 'active'
    AND c.first_discovered_at IS NOT NULL;
$$;

DROP POLICY IF EXISTS rarities_read ON public.rarities;
CREATE POLICY rarities_read ON public.rarities
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin_user())
    OR (
      (SELECT public.is_approved_user())
      AND (
        NOT COALESCE(is_secret, false)
        OR id = ANY(COALESCE((SELECT public.discovered_secret_rarity_ids()), ARRAY[]::UUID[]))
      )
    )
  );

DROP POLICY IF EXISTS finish_variants_read ON public.finish_variants;
CREATE POLICY finish_variants_read ON public.finish_variants
  FOR SELECT TO authenticated
  USING ((SELECT public.is_approved_user()));

DROP POLICY IF EXISTS pack_types_read ON public.pack_types;
CREATE POLICY pack_types_read ON public.pack_types
  FOR SELECT TO authenticated
  USING ((SELECT public.is_approved_user()));

DROP POLICY IF EXISTS card_batches_admin_read ON public.card_batches;
CREATE POLICY card_batches_admin_read ON public.card_batches
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin_user()));

DROP POLICY IF EXISTS cards_read_active ON public.cards;
CREATE POLICY cards_read_active ON public.cards
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin_user())
    OR (
      (SELECT public.is_approved_user())
      AND status = 'active'
      AND (
        NOT (rarity_id = ANY(COALESCE((SELECT public.secret_rarity_ids()), ARRAY[]::UUID[])))
        OR first_discovered_at IS NOT NULL
      )
    )
  );

DROP POLICY IF EXISTS card_rank_history_read ON public.card_rank_history;
CREATE POLICY card_rank_history_read ON public.card_rank_history
  FOR SELECT TO authenticated
  USING ((SELECT public.is_approved_user()));

DROP POLICY IF EXISTS user_cards_read ON public.user_cards;
CREATE POLICY user_cards_read ON public.user_cards
  FOR SELECT TO authenticated
  USING ((SELECT public.is_approved_user()));

DROP POLICY IF EXISTS user_stats_read ON public.user_stats;
CREATE POLICY user_stats_read ON public.user_stats
  FOR SELECT TO authenticated
  USING ((SELECT public.is_approved_user()));

DROP POLICY IF EXISTS card_images_approved_read ON storage.objects;
CREATE POLICY card_images_approved_read ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'card-images' AND (SELECT public.is_approved_user()));

DROP POLICY IF EXISTS card_images_admin_insert ON storage.objects;
CREATE POLICY card_images_admin_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'card-images'
    AND (
      (SELECT public.is_helper_or_admin())
      OR (
        (SELECT public.is_approved_user())
        AND (storage.foldername(name))[1] = 'card-requests'
        AND (storage.foldername(name))[2] = (SELECT auth.uid())::TEXT
      )
    )
  );

DROP POLICY IF EXISTS card_images_admin_update ON storage.objects;
CREATE POLICY card_images_admin_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'card-images' AND (SELECT public.is_admin_user()))
  WITH CHECK (bucket_id = 'card-images' AND (SELECT public.is_admin_user()));

DROP POLICY IF EXISTS card_images_admin_delete ON storage.objects;
CREATE POLICY card_images_admin_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'card-images' AND (SELECT public.is_helper_or_admin()));

DROP POLICY IF EXISTS user_sessions_admin_read ON public.user_sessions;
CREATE POLICY user_sessions_admin_read ON public.user_sessions
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin_user()));

DROP POLICY IF EXISTS profile_revert_notices_read ON public.profile_revert_notices;
CREATE POLICY profile_revert_notices_read ON public.profile_revert_notices
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_admin_user()));

DROP POLICY IF EXISTS notifications_read_own ON public.notifications;
CREATE POLICY notifications_read_own ON public.notifications
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) AND (SELECT public.is_approved_user()));

DROP POLICY IF EXISTS notifications_delete_own ON public.notifications;
CREATE POLICY notifications_delete_own ON public.notifications
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND (SELECT public.is_approved_user()));

DROP POLICY IF EXISTS friendships_read_own ON public.friendships;
CREATE POLICY friendships_read_own ON public.friendships
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_approved_user())
    AND (requester_id = (SELECT auth.uid()) OR addressee_id = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS friendships_insert_own ON public.friendships;
CREATE POLICY friendships_insert_own ON public.friendships
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_approved_user())
    AND requester_id = (SELECT auth.uid())
    AND status = 'pending'
    AND NOT public.is_blocked_between(requester_id, addressee_id)
  );

DROP POLICY IF EXISTS friendships_update_own ON public.friendships;
CREATE POLICY friendships_update_own ON public.friendships
  FOR UPDATE TO authenticated
  USING (
    (SELECT public.is_approved_user())
    AND addressee_id = (SELECT auth.uid())
    AND status = 'pending'
  )
  WITH CHECK (
    addressee_id = (SELECT auth.uid())
    AND status IN ('accepted', 'declined')
  );

DROP POLICY IF EXISTS friendships_delete_own ON public.friendships;
CREATE POLICY friendships_delete_own ON public.friendships
  FOR DELETE TO authenticated
  USING (
    (SELECT public.is_approved_user())
    AND (requester_id = (SELECT auth.uid()) OR addressee_id = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS user_blocks_read_involved ON public.user_blocks;
CREATE POLICY user_blocks_read_involved ON public.user_blocks
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_approved_user())
    AND (blocker_id = (SELECT auth.uid()) OR blocked_id = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS user_blocks_insert_own ON public.user_blocks;
CREATE POLICY user_blocks_insert_own ON public.user_blocks
  FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.is_approved_user())
    AND blocker_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS user_blocks_delete_own ON public.user_blocks;
CREATE POLICY user_blocks_delete_own ON public.user_blocks
  FOR DELETE TO authenticated
  USING (
    (SELECT public.is_approved_user())
    AND blocker_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS bug_reports_read_own_or_admin ON public.bug_reports;
CREATE POLICY bug_reports_read_own_or_admin ON public.bug_reports
  FOR SELECT TO authenticated
  USING (
    (user_id = (SELECT auth.uid()) AND (SELECT public.is_approved_user()))
    OR (SELECT public.is_admin_user())
  );

DROP POLICY IF EXISTS bug_reports_insert_own ON public.bug_reports;
CREATE POLICY bug_reports_insert_own ON public.bug_reports
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND (SELECT public.is_approved_user()));

DROP POLICY IF EXISTS user_wishlists_read ON public.user_wishlists;
CREATE POLICY user_wishlists_read ON public.user_wishlists
  FOR SELECT TO authenticated
  USING ((SELECT public.is_approved_user()));

DROP POLICY IF EXISTS rare_pulls_feed_read ON public.rare_pulls_feed;
CREATE POLICY rare_pulls_feed_read ON public.rare_pulls_feed
  FOR SELECT TO authenticated
  USING ((SELECT public.is_approved_user()));

DROP POLICY IF EXISTS rare_pull_reactions_read ON public.rare_pull_reactions;
CREATE POLICY rare_pull_reactions_read ON public.rare_pull_reactions
  FOR SELECT TO authenticated
  USING ((SELECT public.is_approved_user()));

DROP POLICY IF EXISTS trades_read_participant_or_accepted ON public.trades;
CREATE POLICY trades_read_participant_or_accepted ON public.trades
  FOR SELECT TO authenticated
  USING (
    (SELECT public.is_admin_user())
    OR (
      (SELECT public.is_approved_user())
      AND (
        sender_id = (SELECT auth.uid())
        OR receiver_id = (SELECT auth.uid())
        OR status = 'accepted'
      )
    )
  );

DROP POLICY IF EXISTS trade_items_read ON public.trade_items;
CREATE POLICY trade_items_read ON public.trade_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.trades t
      WHERE t.id = trade_items.trade_id
        AND (
          (SELECT public.is_admin_user())
          OR (
            (SELECT public.is_approved_user())
            AND (
              t.sender_id = (SELECT auth.uid())
              OR t.receiver_id = (SELECT auth.uid())
              OR t.status = 'accepted'
            )
          )
        )
    )
  );

DROP POLICY IF EXISTS pack_history_read_own_or_admin ON public.pack_history;
CREATE POLICY pack_history_read_own_or_admin ON public.pack_history
  FOR SELECT TO authenticated
  USING (
    (user_id = (SELECT auth.uid()) AND (SELECT public.is_approved_user()))
    OR (SELECT public.is_admin_user())
  );

DROP POLICY IF EXISTS redeem_codes_admin_read ON public.redeem_codes;
CREATE POLICY redeem_codes_admin_read ON public.redeem_codes
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin_user()));

DROP POLICY IF EXISTS code_redemptions_read_own ON public.code_redemptions;
CREATE POLICY code_redemptions_read_own ON public.code_redemptions
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_admin_user()));

DROP POLICY IF EXISTS shop_items_read ON public.shop_items;
CREATE POLICY shop_items_read ON public.shop_items
  FOR SELECT TO authenticated
  USING ((SELECT public.is_approved_user()));

DROP POLICY IF EXISTS user_cosmetics_read_own ON public.user_cosmetics;
CREATE POLICY user_cosmetics_read_own ON public.user_cosmetics
  FOR SELECT TO authenticated
  USING ((SELECT public.is_approved_user()));

DROP POLICY IF EXISTS user_daily_pack_purchases_read_own ON public.user_daily_pack_purchases;
CREATE POLICY user_daily_pack_purchases_read_own ON public.user_daily_pack_purchases
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_admin_user()));

DROP POLICY IF EXISTS user_badges_read ON public.user_badges;
CREATE POLICY user_badges_read ON public.user_badges
  FOR SELECT TO authenticated
  USING ((SELECT public.is_approved_user()));

DROP POLICY IF EXISTS card_requests_read ON public.card_requests;
CREATE POLICY card_requests_read ON public.card_requests
  FOR SELECT TO authenticated
  USING (
    requester_id = (SELECT auth.uid())
    OR (SELECT public.is_helper_or_admin())
  );

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'coin_earnings_daily') THEN
    EXECUTE 'DROP POLICY IF EXISTS coin_earnings_daily_read_own ON public.coin_earnings_daily';
    EXECUTE 'CREATE POLICY coin_earnings_daily_read_own ON public.coin_earnings_daily FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_admin_user()))';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = 'recap_snapshots') THEN
    EXECUTE 'DROP POLICY IF EXISTS recap_snapshots_read ON public.recap_snapshots';
    EXECUTE 'CREATE POLICY recap_snapshots_read ON public.recap_snapshots FOR SELECT TO authenticated USING ((SELECT public.is_approved_user()) AND (scope = ''global'' OR user_id = (SELECT auth.uid()) OR (SELECT public.is_admin_user())))';
  END IF;
END $$;

DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.rarities; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.finish_variants; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.pack_types; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;

CREATE INDEX IF NOT EXISTS idx_pack_history_user_pack_count
  ON public.pack_history(user_id)
  INCLUDE (pack_count);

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
  v_recent_snap JSONB;
  v_recent_snap_at TIMESTAMPTZ;
  v_snap JSONB;
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RETURN NULL;
  END IF;

  SELECT id INTO v_existing_id
  FROM public.user_sessions
  WHERE user_id = v_uid
    AND ended_at IS NULL
    AND last_active_at >= now() - INTERVAL '15 minutes'
  ORDER BY started_at DESC
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    UPDATE public.user_sessions
    SET last_active_at = now()
    WHERE id = v_existing_id
      AND last_active_at < now() - INTERVAL '90 seconds';

    UPDATE public.profiles
    SET last_seen_at = now()
    WHERE id = v_uid
      AND (last_seen_at IS NULL OR last_seen_at < now() - INTERVAL '90 seconds');

    RETURN v_existing_id;
  END IF;

  UPDATE public.user_sessions
  SET ended_at = COALESCE(last_active_at, now())
  WHERE user_id = v_uid AND ended_at IS NULL;

  SELECT snapshot, snapshot_at
  INTO v_recent_snap, v_recent_snap_at
  FROM public.user_sessions
  WHERE user_id = v_uid
    AND snapshot_at >= now() - INTERVAL '6 hours'
    AND snapshot <> '{}'::jsonb
  ORDER BY snapshot_at DESC
  LIMIT 1;

  IF v_recent_snap IS NOT NULL THEN
    v_snap := v_recent_snap;
  ELSE
    v_snap := public.build_user_session_snapshot(v_uid);
    v_recent_snap_at := now();
  END IF;

  INSERT INTO public.user_sessions (user_id, started_at, last_active_at, snapshot, snapshot_at)
  VALUES (v_uid, now(), now(), v_snap, COALESCE(v_recent_snap_at, now()))
  RETURNING id INTO v_session_id;

  DELETE FROM public.user_sessions
  WHERE user_id = v_uid
    AND id NOT IN (
      SELECT id
      FROM public.user_sessions
      WHERE user_id = v_uid
      ORDER BY started_at DESC
      LIMIT 2
    );

  DELETE FROM public.idempotency_keys
  WHERE user_id = v_uid
    AND created_at < now() - INTERVAL '2 hours';

  DELETE FROM public.notifications
  WHERE user_id = v_uid
    AND is_read = true
    AND created_at < now() - INTERVAL '14 days';

  UPDATE public.profiles
  SET last_seen_at = now()
  WHERE id = v_uid;

  RETURN v_session_id;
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
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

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
    SET last_active_at = now(),
        ended_at = now()
    WHERE id = v_target_id;
  END IF;

  UPDATE public.profiles
  SET last_seen_at = now()
  WHERE id = v_uid
    AND (last_seen_at IS NULL OR last_seen_at < now() - INTERVAL '90 seconds');
END;
$$;

CREATE OR REPLACE FUNCTION public.evaluate_user_badges(p_user_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_total_active INTEGER;
  v_unique_cards INTEGER;
  v_min_rank INTEGER;
  v_top50_unique INTEGER;
  v_max_dupes INTEGER;
  v_best_self_pull_sort INTEGER;
  v_holo_unique INTEGER;
  v_bommel_unique INTEGER;
  v_best_holo_sort INTEGER;
  v_best_bommel_sort INTEGER;
  v_packs_opened INTEGER;
  v_trades_done INTEGER;
  v_best_streak INTEGER;
  v_dismantled INTEGER;
  v_keys TEXT[] := ARRAY[]::TEXT[];
  v_t INTEGER;
  v_thresholds INTEGER[];
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  SELECT COUNT(*)::INTEGER INTO v_total_active
  FROM public.cards c
  JOIN public.rarities r ON r.id = c.rarity_id
  WHERE c.status = 'active'
    AND c.is_hidden = false
    AND NOT COALESCE(r.is_secret, false);

  WITH per_card AS (
    SELECT
      uc.card_id,
      c.rank,
      r.sort_order,
      COUNT(*)::INTEGER AS cnt,
      BOOL_OR(fv.slug = 'holo') AS has_holo,
      BOOL_OR(fv.slug = 'bommel') AS has_bommel,
      BOOL_OR(uc.origin = 'pack' AND (uc.original_owner_id IS NULL OR uc.original_owner_id = p_user_id)) AS is_self_pull
    FROM public.user_cards uc
    JOIN public.cards c ON c.id = uc.card_id AND c.status = 'active'
    JOIN public.rarities r ON r.id = c.rarity_id
    JOIN public.finish_variants fv ON fv.id = uc.finish_id
    WHERE uc.user_id = p_user_id
    GROUP BY uc.card_id, c.rank, r.sort_order
  )
  SELECT
    COUNT(*)::INTEGER,
    MIN(rank),
    COUNT(*) FILTER (WHERE rank <= 50)::INTEGER,
    COALESCE(MAX(cnt), 0)::INTEGER,
    MIN(sort_order) FILTER (WHERE is_self_pull),
    COUNT(*) FILTER (WHERE has_holo)::INTEGER,
    COUNT(*) FILTER (WHERE has_bommel)::INTEGER,
    MIN(sort_order) FILTER (WHERE has_holo),
    MIN(sort_order) FILTER (WHERE has_bommel)
  INTO
    v_unique_cards, v_min_rank, v_top50_unique, v_max_dupes,
    v_best_self_pull_sort, v_holo_unique, v_bommel_unique,
    v_best_holo_sort, v_best_bommel_sort
  FROM per_card;

  SELECT COALESCE(packs_opened, 0) INTO v_packs_opened
  FROM public.user_stats
  WHERE user_id = p_user_id;
  v_packs_opened := COALESCE(v_packs_opened, 0);

  SELECT COUNT(*)::INTEGER INTO v_trades_done
  FROM public.trades
  WHERE status = 'accepted' AND (sender_id = p_user_id OR receiver_id = p_user_id);

  v_best_streak := GREATEST(COALESCE(v_profile.login_streak, 0), COALESCE(v_profile.longest_login_streak, 0));
  v_dismantled := COALESCE(v_profile.dismantled_total, 0);

  v_thresholds := ARRAY[10, 50, 100, 250, 400];
  FOR v_t IN 1..5 LOOP
    IF v_unique_cards >= v_thresholds[v_t] THEN
      v_keys := array_append(v_keys, 'collection:' || v_t);
    END IF;
  END LOOP;
  IF v_total_active > 0 AND v_unique_cards >= v_total_active THEN
    v_keys := array_append(v_keys, 'collection:6');
  END IF;

  IF v_min_rank IS NOT NULL THEN
    v_thresholds := ARRAY[50, 25, 10, 5, 1];
    FOR v_t IN 1..5 LOOP
      IF v_min_rank <= v_thresholds[v_t] THEN
        v_keys := array_append(v_keys, 'top_owner:' || v_t);
      END IF;
    END LOOP;
  END IF;

  v_thresholds := ARRAY[5, 10, 25, 50];
  FOR v_t IN 1..4 LOOP
    IF v_top50_unique >= v_thresholds[v_t] THEN
      v_keys := array_append(v_keys, 'top50_set:' || v_t);
    END IF;
  END LOOP;

  v_thresholds := ARRAY[5, 10, 25, 50];
  FOR v_t IN 1..4 LOOP
    IF v_max_dupes >= v_thresholds[v_t] THEN
      v_keys := array_append(v_keys, 'dupes:' || v_t);
    END IF;
  END LOOP;

  IF v_best_self_pull_sort IS NOT NULL THEN
    v_thresholds := ARRAY[6, 5, 4, 3, 2, 1];
    FOR v_t IN 1..6 LOOP
      IF v_best_self_pull_sort <= v_thresholds[v_t] THEN
        v_keys := array_append(v_keys, 'self_pull:' || v_t);
      END IF;
    END LOOP;
  END IF;

  v_thresholds := ARRAY[1, 10, 50, 100, 250];
  FOR v_t IN 1..5 LOOP
    IF v_holo_unique >= v_thresholds[v_t] THEN
      v_keys := array_append(v_keys, 'holo_unique:' || v_t);
    END IF;
  END LOOP;
  IF v_total_active > 0 AND v_holo_unique >= v_total_active THEN
    v_keys := array_append(v_keys, 'holo_unique:6');
  END IF;

  FOR v_t IN 1..5 LOOP
    IF v_bommel_unique >= v_thresholds[v_t] THEN
      v_keys := array_append(v_keys, 'bommel_unique:' || v_t);
    END IF;
  END LOOP;
  IF v_total_active > 0 AND v_bommel_unique >= v_total_active THEN
    v_keys := array_append(v_keys, 'bommel_unique:6');
  END IF;

  IF v_best_holo_sort IS NOT NULL THEN
    v_thresholds := ARRAY[9, 8, 7, 6, 5, 4, 3, 2, 1];
    FOR v_t IN 1..9 LOOP
      IF v_best_holo_sort <= v_thresholds[v_t] THEN
        v_keys := array_append(v_keys, 'holo_rarity:' || v_t);
      END IF;
    END LOOP;
  END IF;

  IF v_best_bommel_sort IS NOT NULL THEN
    v_thresholds := ARRAY[9, 8, 7, 6, 5, 4, 3, 2, 1];
    FOR v_t IN 1..9 LOOP
      IF v_best_bommel_sort <= v_thresholds[v_t] THEN
        v_keys := array_append(v_keys, 'bommel_rarity:' || v_t);
      END IF;
    END LOOP;
  END IF;

  v_thresholds := ARRAY[10, 100, 500, 1000, 2500];
  FOR v_t IN 1..5 LOOP
    IF v_packs_opened >= v_thresholds[v_t] THEN
      v_keys := array_append(v_keys, 'packs:' || v_t);
    END IF;
  END LOOP;

  v_thresholds := ARRAY[1, 10, 50, 100];
  FOR v_t IN 1..4 LOOP
    IF v_trades_done >= v_thresholds[v_t] THEN
      v_keys := array_append(v_keys, 'trades:' || v_t);
    END IF;
  END LOOP;

  IF COALESCE(v_profile.dry_streak_no_epic, 0) >= 10 THEN
    v_keys := array_append(v_keys, 'bad_luck:1');
  END IF;
  IF COALESCE(v_profile.dry_streak_no_rare, 0) >= 10 THEN
    v_keys := array_append(v_keys, 'bad_luck:2');
  END IF;

  v_thresholds := ARRAY[3, 7, 14, 31];
  FOR v_t IN 1..4 LOOP
    IF v_best_streak >= v_thresholds[v_t] THEN
      v_keys := array_append(v_keys, 'login_streak:' || v_t);
    END IF;
  END LOOP;

  v_thresholds := ARRAY[1, 25, 100, 250, 500, 1000, 2500, 5000, 10000];
  FOR v_t IN 1..9 LOOP
    IF v_dismantled >= v_thresholds[v_t] THEN
      v_keys := array_append(v_keys, 'scrapper:' || v_t);
    END IF;
  END LOOP;

  IF array_length(v_keys, 1) IS NOT NULL THEN
    INSERT INTO public.user_badges (user_id, badge_key)
    SELECT p_user_id, k
    FROM unnest(v_keys) AS k
    ON CONFLICT (user_id, badge_key) DO NOTHING;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.evaluate_user_badges(UUID) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_user_badge_progress(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_total_active INTEGER;
  v_unique_cards INTEGER;
  v_min_rank INTEGER;
  v_top50_unique INTEGER;
  v_max_dupes INTEGER;
  v_best_self_pull_sort INTEGER;
  v_holo_unique INTEGER;
  v_bommel_unique INTEGER;
  v_best_holo_sort INTEGER;
  v_best_bommel_sort INTEGER;
  v_packs_opened INTEGER;
  v_trades_done INTEGER;
BEGIN
  IF (SELECT auth.uid()) IS NULL OR NOT (SELECT public.is_approved_user()) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id;
  IF NOT FOUND THEN
    RETURN '{}'::jsonb;
  END IF;

  SELECT COUNT(*)::INTEGER INTO v_total_active
  FROM public.cards c
  JOIN public.rarities r ON r.id = c.rarity_id
  WHERE c.status = 'active'
    AND c.is_hidden = false
    AND NOT COALESCE(r.is_secret, false);

  WITH per_card AS (
    SELECT
      uc.card_id,
      c.rank,
      r.sort_order,
      COUNT(*)::INTEGER AS cnt,
      BOOL_OR(fv.slug = 'holo') AS has_holo,
      BOOL_OR(fv.slug = 'bommel') AS has_bommel,
      BOOL_OR(uc.origin = 'pack' AND (uc.original_owner_id IS NULL OR uc.original_owner_id = p_user_id)) AS is_self_pull
    FROM public.user_cards uc
    JOIN public.cards c ON c.id = uc.card_id AND c.status = 'active'
    JOIN public.rarities r ON r.id = c.rarity_id
    JOIN public.finish_variants fv ON fv.id = uc.finish_id
    WHERE uc.user_id = p_user_id
    GROUP BY uc.card_id, c.rank, r.sort_order
  )
  SELECT
    COUNT(*)::INTEGER,
    MIN(rank),
    COUNT(*) FILTER (WHERE rank <= 50)::INTEGER,
    COALESCE(MAX(cnt), 0)::INTEGER,
    MIN(sort_order) FILTER (WHERE is_self_pull),
    COUNT(*) FILTER (WHERE has_holo)::INTEGER,
    COUNT(*) FILTER (WHERE has_bommel)::INTEGER,
    MIN(sort_order) FILTER (WHERE has_holo),
    MIN(sort_order) FILTER (WHERE has_bommel)
  INTO
    v_unique_cards, v_min_rank, v_top50_unique, v_max_dupes,
    v_best_self_pull_sort, v_holo_unique, v_bommel_unique,
    v_best_holo_sort, v_best_bommel_sort
  FROM per_card;

  SELECT COALESCE(packs_opened, 0) INTO v_packs_opened
  FROM public.user_stats
  WHERE user_id = p_user_id;

  SELECT COUNT(*)::INTEGER INTO v_trades_done
  FROM public.trades
  WHERE status = 'accepted' AND (sender_id = p_user_id OR receiver_id = p_user_id);

  RETURN jsonb_build_object(
    'total_active_cards', v_total_active,
    'unique_cards', COALESCE(v_unique_cards, 0),
    'min_rank', v_min_rank,
    'top50_unique', COALESCE(v_top50_unique, 0),
    'max_dupes', COALESCE(v_max_dupes, 0),
    'best_self_pull_sort', v_best_self_pull_sort,
    'holo_unique', COALESCE(v_holo_unique, 0),
    'bommel_unique', COALESCE(v_bommel_unique, 0),
    'best_holo_sort', v_best_holo_sort,
    'best_bommel_sort', v_best_bommel_sort,
    'packs_opened', COALESCE(v_packs_opened, 0),
    'trades_done', COALESCE(v_trades_done, 0),
    'dry_streak_no_epic', COALESCE(v_profile.dry_streak_no_epic, 0),
    'dry_streak_no_rare', COALESCE(v_profile.dry_streak_no_rare, 0),
    'login_streak', GREATEST(COALESCE(v_profile.login_streak, 0), COALESCE(v_profile.longest_login_streak, 0)),
    'dismantled_total', COALESCE(v_profile.dismantled_total, 0)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.open_packs(
  p_pack_type_id UUID,
  p_pack_count INTEGER,
  p_idempotency_key UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_profile public.profiles%ROWTYPE;
  v_cfg public.system_config%ROWTYPE;
  v_pack_type public.pack_types%ROWTYPE;
  v_existing JSONB;
  v_lazy RECORD;
  v_new_packs INTEGER;
  v_new_regen_at TIMESTAMPTZ;
  v_pack_idx INTEGER;
  v_slot_idx INTEGER;
  v_fixed_total NUMERIC;
  v_total_rarity_weight NUMERIC;
  v_roll NUMERIC;
  v_acc NUMERIC;
  v_rarity public.rarities%ROWTYPE;
  v_total_card_weight NUMERIC;
  v_card public.cards%ROWTYPE;
  v_finishes public.finish_variants[];
  v_finish public.finish_variants%ROWTYPE;
  v_step_finish public.finish_variants%ROWTYPE;
  v_f_idx INTEGER;
  v_mint_number INTEGER;
  v_user_card_id UUID;
  v_pulled JSONB := '[]'::jsonb;
  v_after RECORD;
  v_stats_row public.user_stats%ROWTYPE;
  v_new_coins INTEGER;
  v_response JSONB;
  v_pack_had_epic BOOLEAN;
  v_pack_had_rare BOOLEAN;
  v_dry_no_epic INTEGER;
  v_dry_no_rare INTEGER;
  v_hit_fixed BOOLEAN;
  v_unlimited_debug BOOLEAN := false;
  v_is_invisible BOOLEAN := false;
  v_auto_enabled BOOLEAN := false;
  v_auto_keep INTEGER := 3;
  v_auto_max_sort INTEGER := 7;
  v_existing_normal_count INTEGER := 0;
  v_auto_dismantled BOOLEAN := false;
  v_auto_coins INTEGER := 0;
  v_auto_coins_total INTEGER := 0;
  v_auto_count_total INTEGER := 0;
  v_is_first_discovery BOOLEAN := false;
  v_any_first_discovery BOOLEAN := false;
  v_any_announced BOOLEAN := false;
  v_claimed_id UUID;
  v_now TIMESTAMPTZ := now();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid FOR UPDATE;

  IF NOT FOUND OR v_profile.status <> 'approved' OR v_profile.is_permanently_banned THEN
    RAISE EXCEPTION 'Account not permitted to open packs';
  END IF;

  IF v_profile.game_banned_until IS NOT NULL AND v_profile.game_banned_until > v_now THEN
    RAISE EXCEPTION 'Account is currently banned';
  END IF;

  v_is_invisible := COALESCE(v_profile.is_invisible, false);
  v_unlimited_debug := (
    v_profile.role = 'admin'
    AND COALESCE(v_profile.debug_mode_active, false)
    AND COALESCE(v_profile.debug_unlimited_packs, false)
  );
  v_auto_enabled := COALESCE(v_profile.auto_dismantle_enabled, false);
  v_auto_keep := GREATEST(1, LEAST(20, COALESCE(v_profile.auto_dismantle_keep_count, 3)));
  v_auto_max_sort := GREATEST(4, LEAST(9, COALESCE(v_profile.auto_dismantle_max_rarity_sort, 7)));

  SELECT response INTO v_existing
  FROM public.idempotency_keys
  WHERE key = p_idempotency_key AND user_id = v_uid AND rpc_name = 'open_packs';

  IF FOUND THEN
    RETURN v_existing;
  END IF;

  SELECT * INTO v_cfg FROM public.system_config WHERE id = 1;

  IF p_pack_count < 1 OR p_pack_count > GREATEST(v_cfg.pack_cap, v_profile.packs_stored) THEN
    RAISE EXCEPTION 'Invalid pack count';
  END IF;

  SELECT * INTO v_pack_type FROM public.pack_types WHERE id = p_pack_type_id AND is_active = true;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid pack type';
  END IF;

  SELECT ARRAY(
    SELECT fv
    FROM public.finish_variants fv
    WHERE fv.is_active = true
    ORDER BY fv.tier_order ASC
  ) INTO v_finishes;

  SELECT * INTO v_lazy
  FROM public.compute_lazy_packs(
    v_profile.packs_stored, v_profile.last_pack_regen_at, v_now, v_cfg.pack_cap, v_cfg.pack_regen_seconds
  );

  IF v_unlimited_debug THEN
    v_new_packs := GREATEST(v_cfg.pack_cap, v_lazy.packs_stored);
    v_new_regen_at := v_now;
  ELSE
    IF v_lazy.packs_stored < p_pack_count THEN
      RAISE EXCEPTION 'Not enough packs available';
    END IF;
    v_new_packs := v_lazy.packs_stored - p_pack_count;
    v_new_regen_at := v_lazy.last_pack_regen_at;
  END IF;

  SELECT COALESCE(SUM(c.custom_drop_rate), 0) INTO v_fixed_total
  FROM public.cards c
  JOIN public.rarities r ON r.id = c.rarity_id AND r.is_active = true
  WHERE c.status = 'active' AND c.custom_drop_rate IS NOT NULL AND c.custom_drop_rate > 0;

  SELECT COALESCE(SUM(r.drop_rate), 0) INTO v_total_rarity_weight
  FROM public.rarities r
  WHERE r.is_active = true
    AND r.drop_rate > 0
    AND EXISTS (
      SELECT 1 FROM public.cards c
      WHERE c.rarity_id = r.id
        AND c.status = 'active'
        AND c.custom_drop_rate IS NULL
        AND COALESCE(c.custom_drop_weight, 1) > 0
    );

  IF v_fixed_total <= 0 AND v_total_rarity_weight <= 0 THEN
    RAISE EXCEPTION 'No active cards available in catalog';
  END IF;

  v_dry_no_epic := COALESCE(v_profile.dry_streak_no_epic, 0);
  v_dry_no_rare := COALESCE(v_profile.dry_streak_no_rare, 0);

  FOR v_pack_idx IN 1..p_pack_count LOOP
    v_pack_had_epic := false;
    v_pack_had_rare := false;

    FOR v_slot_idx IN 1..v_pack_type.cards_per_pack LOOP
      v_hit_fixed := false;
      v_auto_dismantled := false;
      v_auto_coins := 0;
      v_is_first_discovery := false;

      IF v_fixed_total > 0 AND (v_total_rarity_weight <= 0 OR random() * GREATEST(100.0, v_fixed_total) <= v_fixed_total) THEN
        v_roll := random() * v_fixed_total;
        v_acc := 0;
        FOR v_card IN
          SELECT c.*
          FROM public.cards c
          JOIN public.rarities r ON r.id = c.rarity_id AND r.is_active = true
          WHERE c.status = 'active' AND c.custom_drop_rate IS NOT NULL AND c.custom_drop_rate > 0
          ORDER BY c.rank ASC
        LOOP
          v_acc := v_acc + v_card.custom_drop_rate;
          IF v_roll <= v_acc THEN
            v_hit_fixed := true;
            EXIT;
          END IF;
        END LOOP;
        IF v_hit_fixed THEN
          SELECT * INTO v_rarity FROM public.rarities WHERE id = v_card.rarity_id;
        END IF;
      END IF;

      IF NOT v_hit_fixed THEN
        v_roll := random() * v_total_rarity_weight;
        v_acc := 0;

        FOR v_rarity IN
          SELECT r.*
          FROM public.rarities r
          WHERE r.is_active = true
            AND r.drop_rate > 0
            AND EXISTS (
              SELECT 1 FROM public.cards c
              WHERE c.rarity_id = r.id
                AND c.status = 'active'
                AND c.custom_drop_rate IS NULL
                AND COALESCE(c.custom_drop_weight, 1) > 0
            )
          ORDER BY r.sort_order ASC
        LOOP
          v_acc := v_acc + v_rarity.drop_rate;
          IF v_roll <= v_acc THEN
            EXIT;
          END IF;
        END LOOP;

        SELECT COALESCE(SUM(COALESCE(c.custom_drop_weight, 1)), 0) INTO v_total_card_weight
        FROM public.cards c
        WHERE c.rarity_id = v_rarity.id
          AND c.status = 'active'
          AND c.custom_drop_rate IS NULL
          AND COALESCE(c.custom_drop_weight, 1) > 0;

        v_roll := random() * v_total_card_weight;
        v_acc := 0;

        FOR v_card IN
          SELECT c.* FROM public.cards c
          WHERE c.rarity_id = v_rarity.id
            AND c.status = 'active'
            AND c.custom_drop_rate IS NULL
            AND COALESCE(c.custom_drop_weight, 1) > 0
          ORDER BY c.rank ASC
        LOOP
          v_acc := v_acc + COALESCE(v_card.custom_drop_weight, 1);
          IF v_roll <= v_acc THEN
            EXIT;
          END IF;
        END LOOP;
      END IF;

      IF v_rarity.sort_order <= 6 THEN
        v_pack_had_epic := true;
      END IF;
      IF v_rarity.sort_order <= 7 THEN
        v_pack_had_rare := true;
      END IF;

      v_finish := v_finishes[1];
      IF array_length(v_finishes, 1) > 1 THEN
        FOR v_f_idx IN 2..array_length(v_finishes, 1) LOOP
          v_step_finish := v_finishes[v_f_idx];
          IF random() < v_step_finish.upgrade_chance THEN
            v_finish := v_step_finish;
          ELSE
            EXIT;
          END IF;
        END LOOP;
      END IF;

      IF v_auto_enabled
         AND v_finish.tier_order = 0
         AND NOT COALESCE(v_rarity.is_secret, false)
         AND v_rarity.sort_order >= v_auto_max_sort THEN
        SELECT COUNT(*)::INTEGER INTO v_existing_normal_count
        FROM public.user_cards uc
        WHERE uc.user_id = v_uid
          AND uc.card_id = v_card.id
          AND uc.finish_id = v_finish.id;

        IF v_existing_normal_count >= v_auto_keep THEN
          v_auto_dismantled := true;
          v_auto_coins := FLOOR(COALESCE(v_card.custom_dismantle_coins, v_rarity.base_dismantle_coins) * v_finish.dismantle_multiplier)::INTEGER;
          v_auto_coins_total := v_auto_coins_total + v_auto_coins;
          v_auto_count_total := v_auto_count_total + 1;
          v_mint_number := 0;
          v_user_card_id := gen_random_uuid();
        END IF;
      END IF;

      IF NOT v_auto_dismantled THEN
        IF v_is_invisible THEN
          SELECT GREATEST(1, COALESCE(mint_counter, 0) + 1)
          INTO v_mint_number
          FROM public.cards
          WHERE id = v_card.id;

          INSERT INTO public.user_cards (
            user_id, card_id, finish_id, mint_number, rank_when_obtained, original_owner_id, origin, is_mint_hidden, obtained_at
          )
          VALUES (v_uid, v_card.id, v_finish.id, v_mint_number, v_card.rank, v_uid, 'pack', true, v_now)
          RETURNING id INTO v_user_card_id;
        ELSE
          UPDATE public.cards
          SET mint_counter = mint_counter + 1
          WHERE id = v_card.id
          RETURNING mint_counter INTO v_mint_number;

          INSERT INTO public.user_cards (
            user_id, card_id, finish_id, mint_number, rank_when_obtained, original_owner_id, origin, is_mint_hidden, obtained_at
          )
          VALUES (v_uid, v_card.id, v_finish.id, v_mint_number, v_card.rank, v_uid, 'pack', false, v_now)
          RETURNING id INTO v_user_card_id;
        END IF;

        IF COALESCE(v_rarity.is_secret, false)
           AND NOT v_is_invisible
           AND NOT v_unlimited_debug THEN
          v_claimed_id := NULL;
          UPDATE public.cards
          SET first_discovered_by = v_uid,
              first_discovered_at = v_now,
              updated_at = v_now
          WHERE id = v_card.id
            AND first_discovered_at IS NULL
          RETURNING id INTO v_claimed_id;

          IF v_claimed_id IS NOT NULL THEN
            v_is_first_discovery := true;
            v_any_first_discovery := true;
          END IF;
        END IF;

        IF (v_is_first_discovery OR (v_rarity.triggers_announcement AND v_profile.announce_rare_pulls))
           AND NOT v_is_invisible THEN
          INSERT INTO public.rare_pulls_feed (user_id, card_id, finish_id, rarity_id, mint_number, is_first_discovery)
          VALUES (v_uid, v_card.id, v_finish.id, v_rarity.id, v_mint_number, v_is_first_discovery);
          v_any_announced := true;
        END IF;
      END IF;

      v_pulled := v_pulled || jsonb_build_object(
        'user_card_id', v_user_card_id,
        'card_id', v_card.id,
        'rarity_id', v_rarity.id,
        'finish_id', v_finish.id,
        'mint_number', v_mint_number,
        'rank_when_obtained', v_card.rank,
        'obtained_at', v_now,
        'auto_dismantled', v_auto_dismantled,
        'auto_dismantle_coins', v_auto_coins,
        'is_first_discovery', v_is_first_discovery
      );
    END LOOP;

    IF v_pack_had_epic THEN
      v_dry_no_epic := 0;
    ELSE
      v_dry_no_epic := v_dry_no_epic + 1;
    END IF;

    IF v_pack_had_rare THEN
      v_dry_no_rare := 0;
    ELSE
      v_dry_no_rare := v_dry_no_rare + 1;
    END IF;
  END LOOP;

  UPDATE public.profiles
  SET packs_stored = v_new_packs,
      last_pack_regen_at = v_new_regen_at,
      dry_streak_no_epic = v_dry_no_epic,
      dry_streak_no_rare = v_dry_no_rare,
      bommel_coins = bommel_coins + v_auto_coins_total,
      dismantled_total = dismantled_total + v_auto_count_total,
      updated_at = v_now
  WHERE id = v_uid
  RETURNING bommel_coins INTO v_new_coins;

  IF v_any_first_discovery THEN
    PERFORM public.bump_catalog_version();
  END IF;

  INSERT INTO public.pack_history (user_id, pack_type_id, pack_count, pulled_cards)
  VALUES (v_uid, v_pack_type.id, p_pack_count, v_pulled);

  PERFORM public.recalculate_user_stats(v_uid);
  PERFORM public.evaluate_user_badges(v_uid);

  SELECT * INTO v_stats_row FROM public.user_stats WHERE user_id = v_uid;

  SELECT * INTO v_after
  FROM public.compute_lazy_packs(
    v_new_packs, v_new_regen_at, now(), v_cfg.pack_cap, v_cfg.pack_regen_seconds
  );

  v_response := jsonb_build_object(
    'packs_stored', v_after.packs_stored,
    'pack_cap', v_cfg.pack_cap,
    'last_pack_regen_at', v_after.last_pack_regen_at,
    'next_pack_in_seconds', v_after.next_pack_in_seconds,
    'pulls', v_pulled,
    'auto_dismantled_count', v_auto_count_total,
    'auto_dismantled_coins', v_auto_coins_total,
    'new_bommel_coins', v_new_coins,
    'announced', v_any_announced,
    'stats', row_to_json(v_stats_row)
  );

  INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response)
  VALUES (p_idempotency_key, v_uid, 'open_packs', v_response);

  RETURN v_response;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_globally_collected_card_ids()
RETURNS UUID[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(DISTINCT uc.card_id), ARRAY[]::UUID[])
  FROM public.user_cards uc
  JOIN public.profiles p
    ON p.id = uc.user_id
   AND p.status = 'approved'
   AND NOT COALESCE(p.is_invisible, false);
$$;

GRANT EXECUTE ON FUNCTION public.get_globally_collected_card_ids() TO authenticated;

CREATE OR REPLACE FUNCTION public.save_scanned_card_dhashes(p_hashes JSONB)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated INTEGER := 0;
BEGIN
  PERFORM public.assert_helper_or_admin();

  IF p_hashes IS NULL OR jsonb_typeof(p_hashes) <> 'object' THEN
    RETURN 0;
  END IF;

  WITH pairs AS (
    SELECT key::UUID AS card_id, value #>> '{}' AS dhash
    FROM jsonb_each(p_hashes)
    WHERE char_length(value #>> '{}') = 16
  )
  UPDATE public.cards c
  SET metadata = COALESCE(c.metadata, '{}'::jsonb) || jsonb_build_object('image_dhash', p.dhash)
  FROM pairs p
  WHERE c.id = p.card_id
    AND COALESCE(c.metadata ->> 'image_dhash', '') <> p.dhash;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$;

GRANT EXECUTE ON FUNCTION public.save_scanned_card_dhashes(JSONB) TO authenticated;

DELETE FROM public.user_sessions
WHERE id IN (
  SELECT id
  FROM (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY started_at DESC) AS rn
    FROM public.user_sessions
  ) ranked
  WHERE rn > 2
)
OR (ended_at IS NOT NULL AND ended_at < now() - INTERVAL '3 days');

DELETE FROM public.idempotency_keys
WHERE created_at < now() - INTERVAL '2 hours';

DELETE FROM public.notifications
WHERE is_read = true
  AND created_at < now() - INTERVAL '14 days';

DELETE FROM public.pack_history
WHERE created_at < now() - INTERVAL '370 days';
