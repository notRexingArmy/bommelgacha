CREATE OR REPLACE FUNCTION public.is_approved_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND status = 'approved'
      AND is_permanently_banned = false
      AND (game_banned_until IS NULL OR game_banned_until <= now())
  );
$$;

CREATE OR REPLACE FUNCTION public.is_admin_user()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = (SELECT auth.uid())
      AND status = 'approved'
      AND role = 'admin'
      AND is_permanently_banned = false
      AND (game_banned_until IS NULL OR game_banned_until <= now())
  );
$$;

CREATE OR REPLACE FUNCTION public.assert_admin()
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL OR NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Admin privileges required';
  END IF;
  RETURN v_uid;
END;
$$;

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

ALTER TABLE public.system_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rarities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finish_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pack_types ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.card_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.card_rank_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_stats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.idempotency_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trades ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trade_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pack_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rare_pulls_feed ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.redeem_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.code_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bug_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deleted_discord_cooldowns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.shop_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_cosmetics ENABLE ROW LEVEL SECURITY;

CREATE POLICY system_config_read ON public.system_config
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

CREATE POLICY profiles_read_own_or_approved ON public.profiles
  FOR SELECT TO authenticated
  USING (
    id = (SELECT auth.uid())
    OR public.is_approved_user()
    OR public.is_admin_user()
  );

CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE TO authenticated
  USING (
    id = (SELECT auth.uid())
    AND public.is_approved_user()
    AND (profile_edit_banned_until IS NULL OR profile_edit_banned_until <= now())
  )
  WITH CHECK (id = (SELECT auth.uid()));

CREATE POLICY rarities_read ON public.rarities
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

CREATE POLICY finish_variants_read ON public.finish_variants
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

CREATE POLICY pack_types_read ON public.pack_types
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

CREATE POLICY card_batches_admin_read ON public.card_batches
  FOR SELECT TO authenticated
  USING (public.is_admin_user());

CREATE POLICY cards_read_active ON public.cards
  FOR SELECT TO authenticated
  USING (
    (public.is_approved_user() AND status = 'active')
    OR public.is_admin_user()
  );

CREATE POLICY card_rank_history_read ON public.card_rank_history
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

CREATE POLICY user_cards_read ON public.user_cards
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

CREATE POLICY user_cards_update_favorite ON public.user_cards
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.is_approved_user())
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY user_stats_read ON public.user_stats
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

CREATE POLICY idempotency_keys_read_own ON public.idempotency_keys
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY notifications_read_own ON public.notifications
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.is_approved_user());

CREATE POLICY notifications_update_own ON public.notifications
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.is_approved_user())
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY notifications_delete_own ON public.notifications
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND public.is_approved_user());

CREATE POLICY trades_read_participant_or_accepted ON public.trades
  FOR SELECT TO authenticated
  USING (
    public.is_admin_user()
    OR (
      public.is_approved_user()
      AND (
        sender_id = (SELECT auth.uid())
        OR receiver_id = (SELECT auth.uid())
        OR status = 'accepted'
      )
    )
  );

CREATE POLICY trade_items_read ON public.trade_items
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.trades t
      WHERE t.id = trade_items.trade_id
        AND (
          public.is_admin_user()
          OR (
            public.is_approved_user()
            AND (
              t.sender_id = (SELECT auth.uid())
              OR t.receiver_id = (SELECT auth.uid())
              OR t.status = 'accepted'
            )
          )
        )
    )
  );

CREATE POLICY pack_history_read_own_or_admin ON public.pack_history
  FOR SELECT TO authenticated
  USING (
    (user_id = (SELECT auth.uid()) AND public.is_approved_user())
    OR public.is_admin_user()
  );

CREATE POLICY rare_pulls_feed_read ON public.rare_pulls_feed
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

CREATE POLICY admin_audit_logs_admin_read ON public.admin_audit_logs
  FOR SELECT TO authenticated
  USING (public.is_admin_user());

CREATE POLICY redeem_codes_admin_read ON public.redeem_codes
  FOR SELECT TO authenticated
  USING (public.is_admin_user());

CREATE POLICY code_redemptions_read_own ON public.code_redemptions
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR public.is_admin_user());

CREATE POLICY bug_reports_read_own_or_admin ON public.bug_reports
  FOR SELECT TO authenticated
  USING (
    (user_id = (SELECT auth.uid()) AND public.is_approved_user())
    OR public.is_admin_user()
  );

CREATE POLICY bug_reports_insert_own ON public.bug_reports
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()) AND public.is_approved_user());

CREATE POLICY friendships_read_own ON public.friendships
  FOR SELECT TO authenticated
  USING (
    public.is_approved_user()
    AND (requester_id = (SELECT auth.uid()) OR addressee_id = (SELECT auth.uid()))
  );

CREATE POLICY friendships_insert_own ON public.friendships
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_approved_user()
    AND requester_id = (SELECT auth.uid())
  );

CREATE POLICY friendships_update_own ON public.friendships
  FOR UPDATE TO authenticated
  USING (
    public.is_approved_user()
    AND (requester_id = (SELECT auth.uid()) OR addressee_id = (SELECT auth.uid()))
  )
  WITH CHECK (
    requester_id = (SELECT auth.uid()) OR addressee_id = (SELECT auth.uid())
  );

CREATE POLICY friendships_delete_own ON public.friendships
  FOR DELETE TO authenticated
  USING (
    public.is_approved_user()
    AND (requester_id = (SELECT auth.uid()) OR addressee_id = (SELECT auth.uid()))
  );

CREATE POLICY user_blocks_read_involved ON public.user_blocks
  FOR SELECT TO authenticated
  USING (
    public.is_approved_user()
    AND (blocker_id = (SELECT auth.uid()) OR blocked_id = (SELECT auth.uid()))
  );

CREATE POLICY user_blocks_insert_own ON public.user_blocks
  FOR INSERT TO authenticated
  WITH CHECK (
    public.is_approved_user()
    AND blocker_id = (SELECT auth.uid())
  );

CREATE POLICY user_blocks_delete_own ON public.user_blocks
  FOR DELETE TO authenticated
  USING (
    public.is_approved_user()
    AND blocker_id = (SELECT auth.uid())
  );

CREATE POLICY shop_items_read ON public.shop_items
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

CREATE POLICY user_cosmetics_read_own ON public.user_cosmetics
  FOR SELECT TO authenticated
  USING (public.is_approved_user());

INSERT INTO storage.buckets (id, name, public)
VALUES ('card-images', 'card-images', false)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY card_images_approved_read ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'card-images' AND public.is_approved_user());

CREATE POLICY card_images_admin_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'card-images' AND public.is_admin_user());

CREATE POLICY card_images_admin_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'card-images' AND public.is_admin_user())
  WITH CHECK (bucket_id = 'card-images' AND public.is_admin_user());

CREATE POLICY card_images_admin_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'card-images' AND public.is_admin_user());

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.rare_pulls_feed;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.trades;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.system_config;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;