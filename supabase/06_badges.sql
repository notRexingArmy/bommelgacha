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

CREATE TABLE IF NOT EXISTS public.custom_badges (
  id TEXT PRIMARY KEY CHECK (id ~ '^[a-z0-9_]{2,40}$'),
  label_de TEXT NOT NULL CHECK (char_length(label_de) BETWEEN 1 AND 80),
  label_en TEXT NOT NULL CHECK (char_length(label_en) BETWEEN 1 AND 80),
  shape TEXT NOT NULL DEFAULT 'shield',
  icon TEXT NOT NULL DEFAULT 'sparkle',
  metric_type TEXT NOT NULL DEFAULT 'manual',
  tiers JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.custom_badges ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS custom_badges_read ON public.custom_badges;
CREATE POLICY custom_badges_read ON public.custom_badges
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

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
  v_override_ids TEXT[] := ARRAY[]::TEXT[];
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  SELECT COALESCE(array_agg(id), ARRAY[]::TEXT[])
  INTO v_override_ids
  FROM public.custom_badges
  WHERE is_active = true;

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

  IF NOT ('collection' = ANY(v_override_ids)) THEN
    v_thresholds := ARRAY[10, 50, 100, 250, 400];
    FOR v_t IN 1..5 LOOP
      IF v_unique_cards >= v_thresholds[v_t] THEN
        v_keys := array_append(v_keys, 'collection:' || v_t);
      END IF;
    END LOOP;
    IF v_total_active > 0 AND v_unique_cards >= v_total_active THEN
      v_keys := array_append(v_keys, 'collection:6');
    END IF;
  END IF;

  IF NOT ('top_owner' = ANY(v_override_ids)) AND v_min_rank IS NOT NULL THEN
    v_thresholds := ARRAY[50, 25, 10, 5, 1];
    FOR v_t IN 1..5 LOOP
      IF v_min_rank <= v_thresholds[v_t] THEN
        v_keys := array_append(v_keys, 'top_owner:' || v_t);
      END IF;
    END LOOP;
  END IF;

  IF NOT ('top50_set' = ANY(v_override_ids)) THEN
    v_thresholds := ARRAY[5, 10, 25, 50];
    FOR v_t IN 1..4 LOOP
      IF v_top50_unique >= v_thresholds[v_t] THEN
        v_keys := array_append(v_keys, 'top50_set:' || v_t);
      END IF;
    END LOOP;
  END IF;

  IF NOT ('dupes' = ANY(v_override_ids)) THEN
    v_thresholds := ARRAY[5, 10, 25, 50];
    FOR v_t IN 1..4 LOOP
      IF v_max_dupes >= v_thresholds[v_t] THEN
        v_keys := array_append(v_keys, 'dupes:' || v_t);
      END IF;
    END LOOP;
  END IF;

  IF NOT ('self_pull' = ANY(v_override_ids)) AND v_best_self_pull_sort IS NOT NULL THEN
    v_thresholds := ARRAY[6, 5, 4, 3, 2, 1];
    FOR v_t IN 1..6 LOOP
      IF v_best_self_pull_sort <= v_thresholds[v_t] THEN
        v_keys := array_append(v_keys, 'self_pull:' || v_t);
      END IF;
    END LOOP;
  END IF;

  v_thresholds := ARRAY[1, 10, 50, 100, 250];
  IF NOT ('holo_unique' = ANY(v_override_ids)) THEN
    FOR v_t IN 1..5 LOOP
      IF v_holo_unique >= v_thresholds[v_t] THEN
        v_keys := array_append(v_keys, 'holo_unique:' || v_t);
      END IF;
    END LOOP;
    IF v_total_active > 0 AND v_holo_unique >= v_total_active THEN
      v_keys := array_append(v_keys, 'holo_unique:6');
    END IF;
  END IF;

  IF NOT ('bommel_unique' = ANY(v_override_ids)) THEN
    FOR v_t IN 1..5 LOOP
      IF v_bommel_unique >= v_thresholds[v_t] THEN
        v_keys := array_append(v_keys, 'bommel_unique:' || v_t);
      END IF;
    END LOOP;
    IF v_total_active > 0 AND v_bommel_unique >= v_total_active THEN
      v_keys := array_append(v_keys, 'bommel_unique:6');
    END IF;
  END IF;

  IF NOT ('holo_rarity' = ANY(v_override_ids)) AND v_best_holo_sort IS NOT NULL THEN
    v_thresholds := ARRAY[9, 8, 7, 6, 5, 4, 3, 2, 1];
    FOR v_t IN 1..9 LOOP
      IF v_best_holo_sort <= v_thresholds[v_t] THEN
        v_keys := array_append(v_keys, 'holo_rarity:' || v_t);
      END IF;
    END LOOP;
  END IF;

  IF NOT ('bommel_rarity' = ANY(v_override_ids)) AND v_best_bommel_sort IS NOT NULL THEN
    v_thresholds := ARRAY[9, 8, 7, 6, 5, 4, 3, 2, 1];
    FOR v_t IN 1..9 LOOP
      IF v_best_bommel_sort <= v_thresholds[v_t] THEN
        v_keys := array_append(v_keys, 'bommel_rarity:' || v_t);
      END IF;
    END LOOP;
  END IF;

  IF NOT ('packs' = ANY(v_override_ids)) THEN
    v_thresholds := ARRAY[10, 100, 500, 1000, 2500];
    FOR v_t IN 1..5 LOOP
      IF v_packs_opened >= v_thresholds[v_t] THEN
        v_keys := array_append(v_keys, 'packs:' || v_t);
      END IF;
    END LOOP;
  END IF;

  IF NOT ('trades' = ANY(v_override_ids)) THEN
    v_thresholds := ARRAY[1, 10, 50, 100];
    FOR v_t IN 1..4 LOOP
      IF v_trades_done >= v_thresholds[v_t] THEN
        v_keys := array_append(v_keys, 'trades:' || v_t);
      END IF;
    END LOOP;
  END IF;

  IF NOT ('bad_luck' = ANY(v_override_ids)) THEN
    IF COALESCE(v_profile.dry_streak_no_epic, 0) >= 10 THEN
      v_keys := array_append(v_keys, 'bad_luck:1');
    END IF;
    IF COALESCE(v_profile.dry_streak_no_rare, 0) >= 10 THEN
      v_keys := array_append(v_keys, 'bad_luck:2');
    END IF;
  END IF;

  IF NOT ('login_streak' = ANY(v_override_ids)) THEN
    v_thresholds := ARRAY[3, 7, 14, 31];
    FOR v_t IN 1..4 LOOP
      IF v_best_streak >= v_thresholds[v_t] THEN
        v_keys := array_append(v_keys, 'login_streak:' || v_t);
      END IF;
    END LOOP;
  END IF;

  IF NOT ('scrapper' = ANY(v_override_ids)) THEN
    v_thresholds := ARRAY[1, 25, 100, 250, 500, 1000, 2500, 5000, 10000];
    FOR v_t IN 1..9 LOOP
      IF v_dismantled >= v_thresholds[v_t] THEN
        v_keys := array_append(v_keys, 'scrapper:' || v_t);
      END IF;
    END LOOP;
  END IF;

  DECLARE
    v_cb RECORD;
    v_tier JSONB;
    v_cb_val INTEGER;
    v_cb_target INTEGER;
    v_cb_tier_num INTEGER;
    v_tier_key TEXT;
    v_lower_better BOOLEAN;
  BEGIN
    FOR v_cb IN
      SELECT id, metric_type, tiers
      FROM public.custom_badges
      WHERE is_active = true AND metric_type <> 'manual'
    LOOP
      v_lower_better := false;
      v_cb_val := NULL;
      IF v_cb.metric_type = 'unique_cards' THEN v_cb_val := v_unique_cards;
      ELSIF v_cb.metric_type = 'packs_opened' THEN v_cb_val := v_packs_opened;
      ELSIF v_cb.metric_type = 'trades_done' THEN v_cb_val := v_trades_done;
      ELSIF v_cb.metric_type = 'holo_unique' THEN v_cb_val := v_holo_unique;
      ELSIF v_cb.metric_type = 'bommel_unique' THEN v_cb_val := v_bommel_unique;
      ELSIF v_cb.metric_type = 'login_streak' THEN v_cb_val := v_best_streak;
      ELSIF v_cb.metric_type = 'dismantled_total' THEN v_cb_val := v_dismantled;
      ELSIF v_cb.metric_type = 'max_dupes' THEN v_cb_val := v_max_dupes;
      ELSIF v_cb.metric_type = 'top50_unique' THEN v_cb_val := v_top50_unique;
      ELSIF v_cb.metric_type = 'dry_streak_no_epic' THEN v_cb_val := COALESCE(v_profile.dry_streak_no_epic, 0);
      ELSIF v_cb.metric_type = 'dry_streak_no_rare' THEN v_cb_val := COALESCE(v_profile.dry_streak_no_rare, 0);
      ELSIF v_cb.metric_type = 'best_rank' THEN v_cb_val := v_min_rank; v_lower_better := true;
      ELSIF v_cb.metric_type = 'best_self_pull_sort' THEN v_cb_val := v_best_self_pull_sort; v_lower_better := true;
      ELSIF v_cb.metric_type = 'best_holo_sort' THEN v_cb_val := v_best_holo_sort; v_lower_better := true;
      ELSIF v_cb.metric_type = 'best_bommel_sort' THEN v_cb_val := v_best_bommel_sort; v_lower_better := true;
      END IF;

      IF v_cb_val IS NOT NULL AND jsonb_typeof(v_cb.tiers) = 'array' THEN
        FOR v_tier IN SELECT elem FROM jsonb_array_elements(v_cb.tiers) AS elem LOOP
          v_cb_tier_num := (v_tier ->> 'tier')::INTEGER;
          v_cb_target := (v_tier ->> 'target')::INTEGER;
          v_tier_key := COALESCE(NULLIF(trim(v_tier ->> 'key'), ''), v_cb.id || ':' || v_cb_tier_num);
          IF v_cb_tier_num IS NOT NULL AND v_cb_target IS NOT NULL THEN
            IF v_cb_target = -1 THEN
              IF v_total_active > 0 AND v_cb_val >= v_total_active THEN
                v_keys := array_append(v_keys, v_tier_key);
              END IF;
            ELSIF (v_lower_better AND v_cb_val <= v_cb_target) OR (NOT v_lower_better AND v_cb_val >= v_cb_target) THEN
              v_keys := array_append(v_keys, v_tier_key);
            END IF;
          END IF;
        END LOOP;
      END IF;
    END LOOP;
  END;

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

CREATE OR REPLACE FUNCTION public.admin_upsert_custom_badge(
  p_badge JSONB,
  p_evaluate_all BOOLEAN DEFAULT true
)
RETURNS public.custom_badges
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_id TEXT := lower(regexp_replace(trim(COALESCE(p_badge ->> 'id', '')), '[^a-z0-9_]', '_', 'g'));
  v_label_de TEXT := trim(COALESCE(p_badge ->> 'label_de', ''));
  v_label_en TEXT := trim(COALESCE(p_badge ->> 'label_en', ''));
  v_shape TEXT := COALESCE(p_badge ->> 'shape', 'shield');
  v_icon TEXT := COALESCE(p_badge ->> 'icon', 'sparkle');
  v_metric TEXT := COALESCE(p_badge ->> 'metric_type', 'manual');
  v_is_active BOOLEAN := COALESCE((p_badge ->> 'is_active')::BOOLEAN, true);
  v_raw_tiers JSONB := p_badge -> 'tiers';
  v_clean_tiers JSONB := '[]'::jsonb;
  v_tier JSONB;
  v_idx INTEGER := 0;
  v_target INTEGER;
  v_row public.custom_badges%ROWTYPE;
  v_u RECORD;
BEGIN
  IF v_id !~ '^[a-z0-9_]{2,40}$' THEN
    RAISE EXCEPTION 'Badge ID must be 2-40 chars (a-z, 0-9, _)';
  END IF;
  IF v_label_de = '' OR v_label_en = '' THEN
    RAISE EXCEPTION 'Label DE and EN are required';
  END IF;
  IF v_shape NOT IN ('circle', 'shield', 'octagon', 'hexagon', 'diamond', 'burst', 'rounded', 'pentagon') THEN
    v_shape := 'shield';
  END IF;
  IF v_icon NOT IN (
    'cards', 'crown', 'trophy', 'copy', 'sparkle', 'diamond', 'glitch',
    'holo_star', 'bommel_star', 'pack', 'trade', 'cloud', 'flame', 'recycle', 'bug',
    'bolt', 'heart', 'shield', 'sword', 'gem', 'dice', 'gift', 'coin', 'clock',
    'eye', 'ghost', 'skull', 'rocket', 'moon', 'sun', 'snowflake', 'clover',
    'music', 'wand', 'key', 'target', 'medal', 'infinity', 'paw', 'magnet'
  ) THEN
    v_icon := 'sparkle';
  END IF;
  IF v_metric NOT IN (
    'manual', 'unique_cards', 'packs_opened', 'trades_done', 'holo_unique', 'bommel_unique',
    'login_streak', 'dismantled_total', 'max_dupes', 'top50_unique',
    'dry_streak_no_epic', 'dry_streak_no_rare',
    'best_rank', 'best_self_pull_sort', 'best_holo_sort', 'best_bommel_sort'
  ) THEN
    RAISE EXCEPTION 'Invalid badge metric type: %', v_metric;
  END IF;
  IF v_raw_tiers IS NULL OR jsonb_typeof(v_raw_tiers) <> 'array' OR jsonb_array_length(v_raw_tiers) < 1 THEN
    RAISE EXCEPTION 'At least one badge tier is required';
  END IF;

  FOR v_tier IN SELECT elem FROM jsonb_array_elements(v_raw_tiers) AS elem LOOP
    v_idx := v_idx + 1;
    IF v_idx > 15 THEN
      EXIT;
    END IF;
    v_target := CASE
      WHEN v_metric = 'manual' THEN NULL
      WHEN COALESCE((v_tier ->> 'target')::INTEGER, 1) = -1 THEN -1
      ELSE GREATEST(1, COALESCE((v_tier ->> 'target')::INTEGER, 1))
    END;
    v_clean_tiers := v_clean_tiers || jsonb_build_array(
      jsonb_build_object(
        'tier', v_idx,
        'key', COALESCE(NULLIF(trim(v_tier ->> 'key'), ''), v_id || ':' || v_idx),
        'name_de', COALESCE(NULLIF(trim(v_tier ->> 'name_de'), ''), v_label_de),
        'name_en', COALESCE(NULLIF(trim(v_tier ->> 'name_en'), ''), v_label_en),
        'description_de', COALESCE(NULLIF(trim(v_tier ->> 'description_de'), ''), v_label_de),
        'description_en', COALESCE(NULLIF(trim(v_tier ->> 'description_en'), ''), v_label_en),
        'metal', CASE
          WHEN (v_tier ->> 'metal') IN (
            'iron', 'copper', 'bronze', 'brass', 'silver', 'steel', 'platinum', 'pearl',
            'amber', 'gold', 'sunset', 'rose', 'crimson', 'ruby', 'magenta', 'amethyst',
            'indigo', 'sapphire', 'cobalt', 'cyan', 'teal', 'jade', 'emerald', 'lime',
            'obsidian', 'prismatic', 'aurora'
          )
          THEN v_tier ->> 'metal'
          ELSE 'gold'
        END,
        'pill', NULLIF(left(trim(COALESCE(v_tier ->> 'pill', '')), 6), ''),
        'target', v_target
      )
    );
  END LOOP;

  INSERT INTO public.custom_badges (
    id, label_de, label_en, shape, icon, metric_type, tiers, is_active, updated_at
  )
  VALUES (
    v_id, v_label_de, v_label_en, v_shape, v_icon, v_metric, v_clean_tiers, v_is_active, now()
  )
  ON CONFLICT (id) DO UPDATE
  SET label_de = EXCLUDED.label_de,
      label_en = EXCLUDED.label_en,
      shape = EXCLUDED.shape,
      icon = EXCLUDED.icon,
      metric_type = EXCLUDED.metric_type,
      tiers = EXCLUDED.tiers,
      is_active = EXCLUDED.is_active,
      updated_at = now()
  RETURNING * INTO v_row;

  PERFORM public.bump_catalog_version();

  IF COALESCE(p_evaluate_all, true) AND v_is_active AND v_metric <> 'manual' THEN
    PERFORM set_config('bommel.skip_badge_notify', '1', true);
    FOR v_u IN SELECT id FROM public.profiles WHERE status = 'approved' LOOP
      PERFORM public.evaluate_user_badges(v_u.id);
    END LOOP;
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'upsert_custom_badge', 'custom_badge', NULL, jsonb_build_object('badge_id', v_id, 'metric', v_metric));

  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_upsert_custom_badge(JSONB, BOOLEAN) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_delete_custom_badge(
  p_badge_id TEXT,
  p_remove_earned BOOLEAN DEFAULT false
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_id TEXT := trim(COALESCE(p_badge_id, ''));
BEGIN
  IF v_id = '' THEN
    RAISE EXCEPTION 'Badge ID required';
  END IF;

  DELETE FROM public.custom_badges WHERE id = v_id;

  IF COALESCE(p_remove_earned, false) THEN
    DELETE FROM public.user_badges WHERE badge_key LIKE v_id || ':%' OR badge_key = v_id;
    UPDATE public.profiles
    SET pinned_badge_family = NULL
    WHERE pinned_badge_family LIKE v_id || ':%' OR pinned_badge_family = v_id;
  END IF;

  PERFORM public.bump_catalog_version();

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'delete_custom_badge', 'custom_badge', NULL, jsonb_build_object('badge_id', v_id, 'removed_earned', COALESCE(p_remove_earned, false)));
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_delete_custom_badge(TEXT, BOOLEAN) TO authenticated;
