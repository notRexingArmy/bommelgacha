CREATE TABLE IF NOT EXISTS public.user_badges (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  badge_key TEXT NOT NULL,
  earned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  granted_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  PRIMARY KEY (user_id, badge_key)
);

CREATE INDEX IF NOT EXISTS idx_user_badges_key ON public.user_badges (badge_key);

ALTER TABLE public.user_badges ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_badges_read ON public.user_badges;
CREATE POLICY user_badges_read ON public.user_badges
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.user_badges; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE OR REPLACE FUNCTION public.notify_on_badge_earned()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('bommel.skip_badge_notify', true) = '1' THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.notifications (user_id, type, title_key, payload)
  VALUES (
    NEW.user_id,
    'badge_earned',
    'notifications.badgeEarned',
    jsonb_build_object('badge_key', NEW.badge_key)
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_badge_earned ON public.user_badges;
CREATE TRIGGER trg_notify_badge_earned
  AFTER INSERT ON public.user_badges
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_badge_earned();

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
  FROM public.cards
  WHERE status = 'active' AND is_hidden = false;

  SELECT
    COUNT(DISTINCT uc.card_id)::INTEGER,
    MIN(c.rank),
    COUNT(DISTINCT uc.card_id) FILTER (WHERE c.rank <= 50)::INTEGER
  INTO v_unique_cards, v_min_rank, v_top50_unique
  FROM public.user_cards uc
  JOIN public.cards c ON c.id = uc.card_id AND c.status = 'active'
  WHERE uc.user_id = p_user_id;

  SELECT COALESCE(MAX(cnt), 0)::INTEGER INTO v_max_dupes
  FROM (
    SELECT COUNT(*) AS cnt
    FROM public.user_cards uc
    JOIN public.cards c ON c.id = uc.card_id AND c.status = 'active'
    WHERE uc.user_id = p_user_id
    GROUP BY uc.card_id
  ) sub;

  SELECT MIN(r.sort_order) INTO v_best_self_pull_sort
  FROM public.user_cards uc
  JOIN public.cards c ON c.id = uc.card_id AND c.status = 'active'
  JOIN public.rarities r ON r.id = c.rarity_id
  WHERE uc.user_id = p_user_id
    AND uc.origin = 'pack'
    AND (uc.original_owner_id IS NULL OR uc.original_owner_id = p_user_id);

  SELECT
    COUNT(DISTINCT uc.card_id) FILTER (WHERE fv.slug = 'holo')::INTEGER,
    COUNT(DISTINCT uc.card_id) FILTER (WHERE fv.slug = 'bommel')::INTEGER,
    MIN(r.sort_order) FILTER (WHERE fv.slug = 'holo'),
    MIN(r.sort_order) FILTER (WHERE fv.slug = 'bommel')
  INTO v_holo_unique, v_bommel_unique, v_best_holo_sort, v_best_bommel_sort
  FROM public.user_cards uc
  JOIN public.cards c ON c.id = uc.card_id AND c.status = 'active'
  JOIN public.rarities r ON r.id = c.rarity_id
  JOIN public.finish_variants fv ON fv.id = uc.finish_id
  WHERE uc.user_id = p_user_id;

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

CREATE OR REPLACE FUNCTION public.get_badge_percentages()
RETURNS TABLE (
  badge_key TEXT,
  earned_count INTEGER,
  total_players INTEGER,
  pct INTEGER
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH player_total AS (
    SELECT GREATEST(1, COUNT(*)::INTEGER) AS cnt
    FROM public.profiles
    WHERE status = 'approved'
      AND NOT COALESCE(is_invisible, false)
  )
  SELECT
    ub.badge_key,
    COUNT(DISTINCT ub.user_id)::INTEGER AS earned_count,
    pt.cnt AS total_players,
    ROUND((COUNT(DISTINCT ub.user_id)::NUMERIC * 100.0) / pt.cnt)::INTEGER AS pct
  FROM public.user_badges ub
  JOIN public.profiles p
    ON p.id = ub.user_id
   AND p.status = 'approved'
   AND NOT COALESCE(p.is_invisible, false)
  CROSS JOIN player_total pt
  GROUP BY ub.badge_key, pt.cnt;
$$;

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
  IF (SELECT auth.uid()) IS NULL OR NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id;
  IF NOT FOUND THEN
    RETURN '{}'::jsonb;
  END IF;

  SELECT COUNT(*)::INTEGER INTO v_total_active
  FROM public.cards
  WHERE status = 'active' AND is_hidden = false;

  SELECT
    COUNT(DISTINCT uc.card_id)::INTEGER,
    MIN(c.rank),
    COUNT(DISTINCT uc.card_id) FILTER (WHERE c.rank <= 50)::INTEGER
  INTO v_unique_cards, v_min_rank, v_top50_unique
  FROM public.user_cards uc
  JOIN public.cards c ON c.id = uc.card_id AND c.status = 'active'
  WHERE uc.user_id = p_user_id;

  SELECT COALESCE(MAX(cnt), 0)::INTEGER INTO v_max_dupes
  FROM (
    SELECT COUNT(*) AS cnt
    FROM public.user_cards uc
    JOIN public.cards c ON c.id = uc.card_id AND c.status = 'active'
    WHERE uc.user_id = p_user_id
    GROUP BY uc.card_id
  ) sub;

  SELECT MIN(r.sort_order) INTO v_best_self_pull_sort
  FROM public.user_cards uc
  JOIN public.cards c ON c.id = uc.card_id AND c.status = 'active'
  JOIN public.rarities r ON r.id = c.rarity_id
  WHERE uc.user_id = p_user_id
    AND uc.origin = 'pack'
    AND (uc.original_owner_id IS NULL OR uc.original_owner_id = p_user_id);

  SELECT
    COUNT(DISTINCT uc.card_id) FILTER (WHERE fv.slug = 'holo')::INTEGER,
    COUNT(DISTINCT uc.card_id) FILTER (WHERE fv.slug = 'bommel')::INTEGER,
    MIN(r.sort_order) FILTER (WHERE fv.slug = 'holo'),
    MIN(r.sort_order) FILTER (WHERE fv.slug = 'bommel')
  INTO v_holo_unique, v_bommel_unique, v_best_holo_sort, v_best_bommel_sort
  FROM public.user_cards uc
  JOIN public.cards c ON c.id = uc.card_id AND c.status = 'active'
  JOIN public.rarities r ON r.id = c.rarity_id
  JOIN public.finish_variants fv ON fv.id = uc.finish_id
  WHERE uc.user_id = p_user_id;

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

CREATE OR REPLACE FUNCTION public.set_pinned_badge(p_family TEXT DEFAULT NULL)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  UPDATE public.profiles
  SET pinned_badge_family = NULLIF(trim(COALESCE(p_family, '')), ''),
      updated_at = now()
  WHERE id = v_uid;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_user_badge(
  p_target_user_id UUID,
  p_badge_key TEXT,
  p_grant BOOLEAN
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
BEGIN
  IF p_grant THEN
    INSERT INTO public.user_badges (user_id, badge_key, granted_by)
    VALUES (p_target_user_id, p_badge_key, v_admin)
    ON CONFLICT (user_id, badge_key) DO NOTHING;
  ELSE
    DELETE FROM public.user_badges
    WHERE user_id = p_target_user_id AND badge_key = p_badge_key;
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    v_admin,
    CASE WHEN p_grant THEN 'badge_granted' ELSE 'badge_removed' END,
    'profile',
    p_target_user_id,
    jsonb_build_object('badge_key', p_badge_key)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.trigger_badges_on_trade_accepted()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.status = 'accepted' AND OLD.status IS DISTINCT FROM 'accepted' THEN
    PERFORM public.evaluate_user_badges(NEW.sender_id);
    PERFORM public.evaluate_user_badges(NEW.receiver_id);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_badges_on_trade_accepted ON public.trades;
CREATE TRIGGER trg_badges_on_trade_accepted
  AFTER UPDATE OF status ON public.trades
  FOR EACH ROW
  EXECUTE FUNCTION public.trigger_badges_on_trade_accepted();
