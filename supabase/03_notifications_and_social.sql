CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title_key TEXT NOT NULL,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON public.notifications(user_id, is_read, created_at DESC);

CREATE TABLE IF NOT EXISTS public.friendships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  addressee_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (requester_id <> addressee_id),
  UNIQUE (requester_id, addressee_id)
);

CREATE TABLE IF NOT EXISTS public.user_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  blocker_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  blocked_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT user_blocks_no_self CHECK (blocker_id <> blocked_id),
  CONSTRAINT user_blocks_unique UNIQUE (blocker_id, blocked_id)
);

CREATE INDEX IF NOT EXISTS idx_user_blocks_blocker ON public.user_blocks(blocker_id);
CREATE INDEX IF NOT EXISTS idx_user_blocks_blocked ON public.user_blocks(blocked_id);

CREATE TABLE IF NOT EXISTS public.bug_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  description TEXT NOT NULL CHECK (char_length(description) BETWEEN 1 AND 4000),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved', 'closed', 'declined')),
  admin_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.bug_reports DROP CONSTRAINT IF EXISTS bug_reports_status_check;
ALTER TABLE public.bug_reports ADD CONSTRAINT bug_reports_status_check
  CHECK (status IN ('open', 'in_progress', 'resolved', 'closed', 'declined'));

CREATE TABLE IF NOT EXISTS public.feature_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'gameplay',
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  description TEXT NOT NULL CHECK (char_length(description) BETWEEN 1 AND 4000),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'planned', 'in_progress', 'done', 'declined')),
  admin_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_feature_requests_user ON public.feature_requests (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.user_wishlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  card_id UUID NOT NULL REFERENCES public.cards(id) ON DELETE CASCADE,
  finish_id UUID REFERENCES public.finish_variants(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_wishlists_unique
  ON public.user_wishlists (user_id, card_id, COALESCE(finish_id, '00000000-0000-0000-0000-000000000000'::uuid));
CREATE INDEX IF NOT EXISTS idx_user_wishlists_user ON public.user_wishlists (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.rare_pulls_feed (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  card_id UUID NOT NULL REFERENCES public.cards(id) ON DELETE RESTRICT,
  finish_id UUID NOT NULL REFERENCES public.finish_variants(id) ON DELETE RESTRICT,
  rarity_id UUID NOT NULL REFERENCES public.rarities(id) ON DELETE RESTRICT,
  mint_number INTEGER NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rare_pulls_feed_created ON public.rare_pulls_feed(created_at DESC);

CREATE TABLE IF NOT EXISTS public.rare_pull_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  pull_id UUID NOT NULL REFERENCES public.rare_pulls_feed(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (pull_id, user_id, emoji)
);

CREATE INDEX IF NOT EXISTS idx_rare_pull_reactions_pull ON public.rare_pull_reactions (pull_id);

CREATE OR REPLACE FUNCTION public.is_blocked_between(p_a UUID, p_b UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_blocks
    WHERE (blocker_id = p_a AND blocked_id = p_b)
       OR (blocker_id = p_b AND blocked_id = p_a)
  );
$$;

CREATE OR REPLACE FUNCTION public.notify_on_friend_request_created()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_requester_name TEXT;
BEGIN
  IF NEW.status = 'pending' THEN
    SELECT username INTO v_requester_name FROM public.profiles WHERE id = NEW.requester_id;
    INSERT INTO public.notifications (user_id, type, title_key, payload)
    VALUES (
      NEW.addressee_id,
      'friend_request_received',
      'notifications.friendRequestReceived',
      jsonb_build_object(
        'friendship_id', NEW.id,
        'from_user_id', NEW.requester_id,
        'from_username', COALESCE(v_requester_name, 'Player')
      )
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_friend_request_created ON public.friendships;
CREATE TRIGGER trg_notify_friend_request_created
  AFTER INSERT ON public.friendships
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_friend_request_created();

CREATE OR REPLACE FUNCTION public.notify_on_friend_request_accepted()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_addressee_name TEXT;
BEGIN
  IF NEW.status = 'accepted' AND OLD.status IS DISTINCT FROM 'accepted' THEN
    SELECT username INTO v_addressee_name FROM public.profiles WHERE id = NEW.addressee_id;
    INSERT INTO public.notifications (user_id, type, title_key, payload)
    VALUES (
      NEW.requester_id,
      'friend_request_accepted',
      'notifications.friendRequestAccepted',
      jsonb_build_object(
        'friendship_id', NEW.id,
        'by_user_id', NEW.addressee_id,
        'by_username', COALESCE(v_addressee_name, 'Player')
      )
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_friend_request_accepted ON public.friendships;
CREATE TRIGGER trg_notify_friend_request_accepted
  AFTER UPDATE OF status ON public.friendships
  FOR EACH ROW
  EXECUTE FUNCTION public.notify_on_friend_request_accepted();

CREATE OR REPLACE FUNCTION public.cleanup_wishlist_on_card_acquired()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.user_wishlists
  WHERE user_id = NEW.user_id
    AND card_id = NEW.card_id
    AND (finish_id IS NULL OR finish_id = NEW.finish_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_cleanup_wishlist_on_card_acquired ON public.user_cards;
CREATE TRIGGER trg_cleanup_wishlist_on_card_acquired
  AFTER INSERT OR UPDATE OF user_id ON public.user_cards
  FOR EACH ROW
  EXECUTE FUNCTION public.cleanup_wishlist_on_card_acquired();

CREATE OR REPLACE FUNCTION public.toggle_wishlist_item(
  p_card_id UUID,
  p_finish_id UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_existing_id UUID;
  v_count INTEGER;
  v_owns BOOLEAN;
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT id INTO v_existing_id
  FROM public.user_wishlists
  WHERE user_id = v_uid
    AND card_id = p_card_id
    AND finish_id IS NOT DISTINCT FROM p_finish_id;

  IF v_existing_id IS NOT NULL THEN
    DELETE FROM public.user_wishlists WHERE id = v_existing_id;
    RETURN jsonb_build_object('wishlisted', false);
  END IF;

  IF p_finish_id IS NULL THEN
    RAISE EXCEPTION 'Please select a specific finish (Normal, Holo, or Bommel)';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.cards WHERE id = p_card_id AND status = 'active') THEN
    RAISE EXCEPTION 'Card not found';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.finish_variants WHERE id = p_finish_id AND is_active = true) THEN
    RAISE EXCEPTION 'Invalid finish';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_cards WHERE user_id = v_uid AND card_id = p_card_id AND finish_id = p_finish_id
  ) INTO v_owns;

  IF v_owns THEN
    RAISE EXCEPTION 'You already own this card variant';
  END IF;

  DELETE FROM public.user_wishlists
  WHERE id IN (
    SELECT id
    FROM (
      SELECT id, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at DESC, id DESC) AS rn
      FROM public.user_wishlists
      WHERE user_id = v_uid
    ) ranked
    WHERE ranked.rn > 10
  );

  SELECT COUNT(*)::INTEGER INTO v_count FROM public.user_wishlists WHERE user_id = v_uid;
  IF v_count >= 10 THEN
    RAISE EXCEPTION 'Wishlist limit reached (max 10)';
  END IF;

  INSERT INTO public.user_wishlists (user_id, card_id, finish_id)
  VALUES (v_uid, p_card_id, p_finish_id);

  RETURN jsonb_build_object('wishlisted', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.toggle_rare_pull_reaction(
  p_pull_id UUID,
  p_emoji TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_allowed TEXT[] := ARRAY['🔥','🎉','😱','💀','❤️','😂','🍀','🤯','😭','👀','✨','🥀','🙅‍♂️','🗣️','🐟','🗿','🏳️‍🌈'];
  v_existing UUID;
  v_user_count INTEGER;
  v_distinct_count INTEGER;
  v_emoji_exists BOOLEAN;
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF NOT (p_emoji = ANY(v_allowed)) THEN
    RAISE EXCEPTION 'Invalid reaction emoji';
  END IF;

  SELECT id INTO v_existing
  FROM public.rare_pull_reactions
  WHERE pull_id = p_pull_id AND user_id = v_uid AND emoji = p_emoji;

  IF v_existing IS NOT NULL THEN
    DELETE FROM public.rare_pull_reactions WHERE id = v_existing;
    RETURN jsonb_build_object('reacted', false);
  END IF;

  SELECT COUNT(*)::INTEGER INTO v_user_count
  FROM public.rare_pull_reactions
  WHERE pull_id = p_pull_id AND user_id = v_uid;

  IF v_user_count >= 3 THEN
    RAISE EXCEPTION 'Max 3 reactions per pull';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.rare_pull_reactions WHERE pull_id = p_pull_id AND emoji = p_emoji
  ) INTO v_emoji_exists;

  IF NOT v_emoji_exists THEN
    SELECT COUNT(DISTINCT emoji)::INTEGER INTO v_distinct_count
    FROM public.rare_pull_reactions
    WHERE pull_id = p_pull_id;

    IF v_distinct_count >= 10 THEN
      RAISE EXCEPTION 'Max 10 different emojis per pull';
    END IF;
  END IF;

  INSERT INTO public.rare_pull_reactions (pull_id, user_id, emoji)
  VALUES (p_pull_id, v_uid, p_emoji);

  RETURN jsonb_build_object('reacted', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_all_notifications_read()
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

  UPDATE public.notifications
  SET is_read = true
  WHERE user_id = v_uid AND is_read = false;
END;
$$;

CREATE OR REPLACE FUNCTION public.enforce_friendship_update_rules()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.requester_id IS DISTINCT FROM OLD.requester_id
     OR NEW.addressee_id IS DISTINCT FROM OLD.addressee_id THEN
    RAISE EXCEPTION 'Friendship participants cannot be changed';
  END IF;
  IF OLD.status <> 'pending' OR NEW.status NOT IN ('accepted', 'declined') THEN
    RAISE EXCEPTION 'Invalid friendship status transition';
  END IF;
  IF public.is_blocked_between(NEW.requester_id, NEW.addressee_id) THEN
    RAISE EXCEPTION 'Cannot accept friendship with a blocked user';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_friendship_update ON public.friendships;
CREATE TRIGGER trg_enforce_friendship_update
  BEFORE UPDATE ON public.friendships
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_friendship_update_rules();

CREATE OR REPLACE FUNCTION public.enforce_bug_report_rate_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_recent INTEGER;
  v_banned_until TIMESTAMPTZ;
  v_perm_banned BOOLEAN := false;
BEGIN
  SELECT bug_report_banned_until, COALESCE(is_bug_report_permanently_banned, false)
  INTO v_banned_until, v_perm_banned
  FROM public.profiles
  WHERE id = NEW.user_id;

  IF v_perm_banned OR (v_banned_until IS NOT NULL AND v_banned_until > now()) THEN
    RAISE EXCEPTION 'You are banned from submitting bug reports.';
  END IF;

  SELECT COUNT(*)::INTEGER INTO v_recent
  FROM public.bug_reports
  WHERE user_id = NEW.user_id
    AND created_at > (now() - interval '10 minutes');

  IF v_recent >= 5 THEN
    RAISE EXCEPTION 'Too many bug reports submitted recently. Please wait a few minutes.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bug_report_rate_limit ON public.bug_reports;
CREATE TRIGGER trg_bug_report_rate_limit
  BEFORE INSERT ON public.bug_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_bug_report_rate_limit();

CREATE OR REPLACE FUNCTION public.enforce_feature_request_rate_limit()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_recent INTEGER;
  v_banned_until TIMESTAMPTZ;
  v_perm_banned BOOLEAN := false;
BEGIN
  SELECT bug_report_banned_until, COALESCE(is_bug_report_permanently_banned, false)
  INTO v_banned_until, v_perm_banned
  FROM public.profiles
  WHERE id = NEW.user_id;

  IF v_perm_banned OR (v_banned_until IS NOT NULL AND v_banned_until > now()) THEN
    RAISE EXCEPTION 'You are restricted from submitting feedback.';
  END IF;

  SELECT COUNT(*)::INTEGER INTO v_recent
  FROM public.feature_requests
  WHERE user_id = NEW.user_id
    AND created_at > (now() - interval '1 hour');

  IF v_recent >= 5 THEN
    RAISE EXCEPTION 'Too many feature suggestions submitted recently. Please wait a bit.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_feature_request_rate_limit ON public.feature_requests;
CREATE TRIGGER trg_feature_request_rate_limit
  BEFORE INSERT ON public.feature_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_feature_request_rate_limit();

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bug_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.feature_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_wishlists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rare_pulls_feed ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rare_pull_reactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS notifications_read_own ON public.notifications;
CREATE POLICY notifications_read_own ON public.notifications
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.is_approved_user());

DROP POLICY IF EXISTS notifications_update_own ON public.notifications;

DROP POLICY IF EXISTS notifications_delete_own ON public.notifications;
CREATE POLICY notifications_delete_own ON public.notifications
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.is_approved_user());

DROP POLICY IF EXISTS friendships_read_own ON public.friendships;
CREATE POLICY friendships_read_own ON public.friendships
  FOR SELECT TO authenticated
  USING (
    public.is_approved_user()
    AND (requester_id = (SELECT auth.uid()) OR addressee_id = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS friendships_insert_own ON public.friendships;
CREATE POLICY friendships_insert_own ON public.friendships
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_approved_user()
    AND requester_id = (SELECT auth.uid())
    AND status = 'pending'
    AND NOT public.is_blocked_between(requester_id, addressee_id)
  );

DROP POLICY IF EXISTS friendships_update_own ON public.friendships;
CREATE POLICY friendships_update_own ON public.friendships
  FOR UPDATE TO authenticated
  USING (
    public.is_approved_user()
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
    public.is_approved_user()
    AND (requester_id = (SELECT auth.uid()) OR addressee_id = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS user_blocks_read_involved ON public.user_blocks;
CREATE POLICY user_blocks_read_involved ON public.user_blocks
  FOR SELECT TO authenticated
  USING (
    public.is_approved_user()
    AND (blocker_id = (SELECT auth.uid()) OR blocked_id = (SELECT auth.uid()))
  );

DROP POLICY IF EXISTS user_blocks_insert_own ON public.user_blocks;
CREATE POLICY user_blocks_insert_own ON public.user_blocks
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_approved_user()
    AND blocker_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS user_blocks_delete_own ON public.user_blocks;
CREATE POLICY user_blocks_delete_own ON public.user_blocks
  FOR DELETE TO authenticated
  USING (
    public.is_approved_user()
    AND blocker_id = (SELECT auth.uid())
  );

DROP POLICY IF EXISTS bug_reports_read_own_or_admin ON public.bug_reports;
CREATE POLICY bug_reports_read_own_or_admin ON public.bug_reports
  FOR SELECT TO authenticated
  USING (
    (user_id = (SELECT auth.uid()) AND public.is_approved_user())
    OR public.is_admin_user()
  );

DROP POLICY IF EXISTS bug_reports_insert_own ON public.bug_reports;
CREATE POLICY bug_reports_insert_own ON public.bug_reports
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.is_approved_user());

DROP POLICY IF EXISTS feature_requests_read_own_or_admin ON public.feature_requests;
CREATE POLICY feature_requests_read_own_or_admin ON public.feature_requests
  FOR SELECT TO authenticated
  USING (
    (user_id = (SELECT auth.uid()) AND public.is_approved_user())
    OR public.is_admin_user()
  );

DROP POLICY IF EXISTS feature_requests_insert_own ON public.feature_requests;
CREATE POLICY feature_requests_insert_own ON public.feature_requests
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.is_approved_user());

DROP POLICY IF EXISTS user_wishlists_read ON public.user_wishlists;
CREATE POLICY user_wishlists_read ON public.user_wishlists
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS rare_pulls_feed_read ON public.rare_pulls_feed;
CREATE POLICY rare_pulls_feed_read ON public.rare_pulls_feed
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

DROP POLICY IF EXISTS rare_pull_reactions_read ON public.rare_pull_reactions;
CREATE POLICY rare_pull_reactions_read ON public.rare_pull_reactions
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.friendships; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.user_blocks; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.bug_reports; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.user_wishlists; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.rare_pulls_feed; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.rare_pull_reactions; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE OR REPLACE FUNCTION public.prune_rare_pulls_feed()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.rare_pulls_feed
  WHERE id NOT IN (
    SELECT id
    FROM public.rare_pulls_feed
    ORDER BY created_at DESC, id DESC
    LIMIT 40
  );
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_prune_rare_pulls_feed ON public.rare_pulls_feed;
CREATE TRIGGER trg_prune_rare_pulls_feed
  AFTER INSERT ON public.rare_pulls_feed
  FOR EACH STATEMENT
  EXECUTE FUNCTION public.prune_rare_pulls_feed();

DELETE FROM public.rare_pulls_feed
WHERE id NOT IN (
  SELECT id
  FROM public.rare_pulls_feed
  ORDER BY created_at DESC, id DESC
  LIMIT 40
);

DELETE FROM public.notifications
WHERE (is_read = true AND created_at < now() - INTERVAL '7 days')
   OR created_at < now() - INTERVAL '30 days';

DELETE FROM public.user_wishlists
WHERE id IN (
  SELECT id
  FROM (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at DESC, id DESC) AS rn
    FROM public.user_wishlists
  ) ranked
  WHERE ranked.rn > 10
);

CREATE OR REPLACE FUNCTION public.rate_limit_bug_report_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.enforce_rpc_rate_limit('bug_report', 30, NEW.user_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_rate_limit_bug_reports ON public.bug_reports;
CREATE TRIGGER trg_rate_limit_bug_reports
  BEFORE INSERT ON public.bug_reports
  FOR EACH ROW
  EXECUTE FUNCTION public.rate_limit_bug_report_insert();

CREATE OR REPLACE FUNCTION public.rate_limit_feature_request_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.enforce_rpc_rate_limit('feature_request', 30, NEW.user_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_rate_limit_feature_requests ON public.feature_requests;
CREATE TRIGGER trg_rate_limit_feature_requests
  BEFORE INSERT ON public.feature_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.rate_limit_feature_request_insert();
