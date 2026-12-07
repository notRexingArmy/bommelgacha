CREATE OR REPLACE FUNCTION public.assert_discord_not_in_cooldown()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_until TIMESTAMPTZ;
BEGIN
  IF NEW.discord_id IS NOT NULL THEN
    SELECT blocked_until INTO v_until
    FROM public.deleted_discord_cooldowns
    WHERE discord_id = NEW.discord_id AND blocked_until > now();

    IF v_until IS NOT NULL THEN
      RAISE EXCEPTION 'This Discord account cannot create a new account until %',
        to_char(v_until AT TIME ZONE 'Europe/Berlin', 'DD.MM.YYYY HH24:MI CET');
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_discord_cooldown ON public.profiles;
CREATE TRIGGER trg_enforce_discord_cooldown
  BEFORE INSERT ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.assert_discord_not_in_cooldown();

CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_username TEXT;
  v_avatar TEXT;
  v_discord_id TEXT;
BEGIN
  v_username := left(COALESCE(
    NULLIF(NEW.raw_user_meta_data -> 'custom_claims' ->> 'global_name', ''),
    NULLIF(NEW.raw_user_meta_data ->> 'full_name', ''),
    NULLIF(NEW.raw_user_meta_data ->> 'name', ''),
    split_part(COALESCE(NEW.email, 'player'), '@', 1)
  ), 50);
  v_avatar := NEW.raw_user_meta_data ->> 'avatar_url';
  v_discord_id := NEW.raw_user_meta_data ->> 'provider_id';

  INSERT INTO public.profiles (id, discord_id, username, avatar_url, status)
  VALUES (NEW.id, v_discord_id, v_username, v_avatar, 'pending')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_stats (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_auth_user();

DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.user_sessions; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;
DO $$ BEGIN ALTER PUBLICATION supabase_realtime DROP TABLE public.profile_revert_notices; EXCEPTION WHEN undefined_object OR undefined_table THEN NULL; END $$;
DROP FUNCTION IF EXISTS public.acknowledge_profile_revert_notice(UUID);
DROP TABLE IF EXISTS public.profile_revert_notices CASCADE;
DROP TABLE IF EXISTS public.user_sessions CASCADE;

CREATE OR REPLACE FUNCTION public.build_user_session_snapshot(p_user_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile public.profiles%ROWTYPE;
  v_stats public.user_stats%ROWTYPE;
  v_cards JSONB;
  v_badges JSONB;
  v_cosmetics JSONB;
BEGIN
  SELECT * INTO v_profile FROM public.profiles WHERE id = p_user_id;
  IF NOT FOUND THEN
    RETURN '{}'::jsonb;
  END IF;

  SELECT * INTO v_stats FROM public.user_stats WHERE user_id = p_user_id;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', uc.id,
      'card_id', uc.card_id,
      'finish_id', uc.finish_id,
      'mint_number', uc.mint_number,
      'rank_when_obtained', uc.rank_when_obtained,
      'original_owner_id', uc.original_owner_id,
      'origin', uc.origin,
      'is_traded', uc.is_traded,
      'is_favorite', uc.is_favorite,
      'obtained_at', uc.obtained_at
    )
    ORDER BY uc.obtained_at ASC, uc.id ASC
  ), '[]'::jsonb)
  INTO v_cards
  FROM public.user_cards uc
  WHERE uc.user_id = p_user_id;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'badge_key', ub.badge_key,
      'earned_at', ub.earned_at,
      'granted_by', ub.granted_by
    )
    ORDER BY ub.earned_at ASC
  ), '[]'::jsonb)
  INTO v_badges
  FROM public.user_badges ub
  WHERE ub.user_id = p_user_id;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'shop_item_id', uc.shop_item_id,
      'is_equipped', uc.is_equipped,
      'acquired_at', uc.acquired_at
    )
    ORDER BY uc.acquired_at ASC
  ), '[]'::jsonb)
  INTO v_cosmetics
  FROM public.user_cosmetics uc
  WHERE uc.user_id = p_user_id;

  RETURN jsonb_build_object(
    'bommel_coins', v_profile.bommel_coins,
    'packs_stored', v_profile.packs_stored,
    'last_pack_regen_at', v_profile.last_pack_regen_at,
    'login_streak', COALESCE(v_profile.login_streak, 0),
    'longest_login_streak', COALESCE(v_profile.longest_login_streak, 0),
    'last_login_claim_date', v_profile.last_login_claim_date,
    'dismantled_total', COALESCE(v_profile.dismantled_total, 0),
    'dry_streak_no_epic', COALESCE(v_profile.dry_streak_no_epic, 0),
    'dry_streak_no_rare', COALESCE(v_profile.dry_streak_no_rare, 0),
    'stats', jsonb_build_object(
      'total_points', COALESCE(v_stats.total_points, 0),
      'unique_cards', COALESCE(v_stats.unique_cards, 0),
      'total_cards', COALESCE(v_stats.total_cards, 0),
      'finish_counts', COALESCE(v_stats.finish_counts, '{}'::jsonb),
      'packs_opened', COALESCE(v_stats.packs_opened, 0)
    ),
    'cards', v_cards,
    'badges', v_badges,
    'cosmetics', v_cosmetics
  );
END;
$$;

REVOKE ALL ON FUNCTION public.build_user_session_snapshot(UUID) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.start_user_session()
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RETURN NULL;
  END IF;

  UPDATE public.profiles
  SET last_seen_at = now()
  WHERE id = v_uid
    AND (last_seen_at IS NULL OR last_seen_at < now() - INTERVAL '90 seconds');

  DELETE FROM public.idempotency_keys
  WHERE user_id = v_uid
    AND created_at < now() - INTERVAL '2 hours';

  DELETE FROM public.notifications
  WHERE user_id = v_uid
    AND (
      (is_read = true AND created_at < now() - INTERVAL '7 days')
      OR created_at < now() - INTERVAL '30 days'
    );

  DELETE FROM public.trades
  WHERE status IN ('declined', 'cancelled')
    AND updated_at < now() - INTERVAL '3 days'
    AND (sender_id = v_uid OR receiver_id = v_uid);

  RETURN NULL;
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
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.profiles
  SET last_seen_at = now()
  WHERE id = v_uid
    AND (last_seen_at IS NULL OR last_seen_at < now() - INTERVAL '90 seconds');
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
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.profiles
  SET last_seen_at = now()
  WHERE id = v_uid
    AND (last_seen_at IS NULL OR last_seen_at < now() - INTERVAL '90 seconds');
END;
$$;

CREATE OR REPLACE FUNCTION public.touch_presence()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.profiles
  SET last_seen_at = now()
  WHERE id = v_uid
    AND (last_seen_at IS NULL OR last_seen_at < now() - INTERVAL '90 seconds');
END;
$$;

CREATE OR REPLACE FUNCTION public.update_my_settings(
  p_username TEXT,
  p_bio TEXT,
  p_announce_rare_pulls BOOLEAN,
  p_accepting_trades BOOLEAN,
  p_sound_enabled BOOLEAN,
  p_sound_volume INTEGER,
  p_default_collection_layout TEXT
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_cur public.profiles%ROWTYPE;
  v_clean_username TEXT := trim(COALESCE(p_username, ''));
  v_clean_bio TEXT := COALESCE(p_bio, '');
  v_username_changed BOOLEAN := false;
  v_updated public.profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_cur FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;
  IF v_cur.profile_edit_banned_until IS NOT NULL AND v_cur.profile_edit_banned_until > now() THEN
    RAISE EXCEPTION 'Profile editing is temporarily restricted';
  END IF;
  IF char_length(v_clean_username) < 2 OR char_length(v_clean_username) > 50 THEN
    RAISE EXCEPTION 'Username must be between 2 and 50 characters';
  END IF;
  IF char_length(v_clean_bio) > 250 THEN
    RAISE EXCEPTION 'Bio cannot exceed 250 characters';
  END IF;
  IF p_default_collection_layout NOT IN ('compact', 'large', 'list') THEN
    RAISE EXCEPTION 'Invalid collection layout';
  END IF;

  IF v_clean_username <> v_cur.username THEN
    IF v_cur.username_changed_at IS NOT NULL AND v_cur.username_changed_at > (now() - interval '14 days') THEN
      RAISE EXCEPTION 'You can only change your username once every 14 days';
    END IF;
    v_username_changed := true;
  END IF;

  UPDATE public.profiles
  SET username = v_clean_username,
      username_changed_at = CASE WHEN v_username_changed THEN now() ELSE username_changed_at END,
      bio = v_clean_bio,
      announce_rare_pulls = COALESCE(p_announce_rare_pulls, true),
      accepting_trades = COALESCE(p_accepting_trades, true),
      sound_enabled = COALESCE(p_sound_enabled, true),
      sound_volume = GREATEST(0, LEAST(100, COALESCE(p_sound_volume, 50))),
      default_collection_layout = p_default_collection_layout,
      updated_at = now()
  WHERE id = v_uid
  RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

UPDATE public.profiles
SET name_glow = false,
    updated_at = now()
WHERE name_glow = true;

DROP FUNCTION IF EXISTS public.update_my_profile_customization(TEXT, TEXT, TEXT, BOOLEAN, TEXT, UUID, TEXT, TEXT, INTEGER);
DROP FUNCTION IF EXISTS public.update_my_profile_customization(TEXT, TEXT, TEXT, BOOLEAN, TEXT, UUID, TEXT, TEXT, INTEGER, INTEGER);

CREATE OR REPLACE FUNCTION public.update_my_profile_customization(
  p_theme_color TEXT,
  p_name_color TEXT,
  p_name_gradient_to TEXT,
  p_name_glow BOOLEAN,
  p_banner_mode TEXT,
  p_banner_card_id UUID,
  p_banner_gradient_from TEXT,
  p_banner_gradient_to TEXT,
  p_banner_position_y INTEGER,
  p_banner_zoom INTEGER DEFAULT 100
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_cur public.profiles%ROWTYPE;
  v_updated public.profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_cur FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;
  IF v_cur.profile_edit_banned_until IS NOT NULL AND v_cur.profile_edit_banned_until > now() THEN
    RAISE EXCEPTION 'Profile editing is temporarily restricted';
  END IF;
  IF p_banner_mode NOT IN ('default', 'gradient', 'card') THEN
    RAISE EXCEPTION 'Invalid banner mode';
  END IF;
  IF p_theme_color IS NOT NULL AND p_theme_color !~ '^#[0-9a-fA-F]{6}$' THEN
    RAISE EXCEPTION 'Invalid theme color';
  END IF;
  IF p_name_color IS NOT NULL AND p_name_color !~ '^#[0-9a-fA-F]{6}$' THEN
    RAISE EXCEPTION 'Invalid name color';
  END IF;
  IF p_name_gradient_to IS NOT NULL AND p_name_gradient_to !~ '^#[0-9a-fA-F]{6}$' THEN
    RAISE EXCEPTION 'Invalid gradient color';
  END IF;
  IF p_banner_gradient_from IS NOT NULL AND p_banner_gradient_from !~ '^#[0-9a-fA-F]{6}$' THEN
    RAISE EXCEPTION 'Invalid banner gradient color';
  END IF;
  IF p_banner_gradient_to IS NOT NULL AND p_banner_gradient_to !~ '^#[0-9a-fA-F]{6}$' THEN
    RAISE EXCEPTION 'Invalid banner gradient color';
  END IF;
  IF p_banner_mode = 'card' AND p_banner_card_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.user_cards WHERE user_id = v_uid AND card_id = p_banner_card_id
    ) THEN
      RAISE EXCEPTION 'You must own the selected banner card';
    END IF;
  END IF;

  UPDATE public.profiles
  SET theme_color = p_theme_color,
      name_color = p_name_color,
      name_gradient_to = p_name_gradient_to,
      name_glow = false,
      banner_mode = p_banner_mode,
      banner_card_id = CASE WHEN p_banner_mode = 'card' THEN p_banner_card_id ELSE NULL END,
      banner_gradient_from = p_banner_gradient_from,
      banner_gradient_to = p_banner_gradient_to,
      banner_position_y = GREATEST(0, LEAST(100, COALESCE(p_banner_position_y, 50))),
      banner_zoom = GREATEST(50, LEAST(250, COALESCE(p_banner_zoom, 100))),
      updated_at = now()
  WHERE id = v_uid
  RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

UPDATE public.profiles
SET name_glow = false,
    updated_at = now()
WHERE name_glow = true;

CREATE OR REPLACE FUNCTION public.delete_my_account(
  p_confirm_username TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_profile public.profiles%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;
  IF trim(COALESCE(p_confirm_username, '')) <> v_profile.username THEN
    RAISE EXCEPTION 'Confirmation username does not match';
  END IF;

  UPDATE public.trades
  SET status = 'cancelled', cancel_reason = 'account_deleted', updated_at = now()
  WHERE status = 'pending' AND (sender_id = v_uid OR receiver_id = v_uid);

  IF v_profile.discord_id IS NOT NULL THEN
    INSERT INTO public.deleted_discord_cooldowns (discord_id, blocked_until)
    VALUES (v_profile.discord_id, now() + interval '7 days')
    ON CONFLICT (discord_id) DO UPDATE SET blocked_until = EXCLUDED.blocked_until;
  END IF;

  DELETE FROM public.user_cards WHERE user_id = v_uid;
  DELETE FROM public.profiles WHERE id = v_uid;
  DELETE FROM auth.users WHERE id = v_uid;
END;
$$;

CREATE OR REPLACE FUNCTION public.refresh_my_avatar(p_avatar_url TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_clean TEXT := trim(COALESCE(p_avatar_url, ''));
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  IF v_clean = '' THEN
    RETURN;
  END IF;
  IF char_length(v_clean) > 512
     OR (v_clean NOT LIKE 'https://cdn.discordapp.com/%' AND v_clean NOT LIKE 'https://media.discordapp.net/%') THEN
    RAISE EXCEPTION 'Invalid Discord avatar URL';
  END IF;

  UPDATE public.profiles
  SET avatar_url = v_clean,
      updated_at = now()
  WHERE id = v_uid;
END;
$$;

CREATE OR REPLACE FUNCTION public.set_accepting_trades(p_accepting BOOLEAN)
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
  SET accepting_trades = COALESCE(p_accepting, true),
      updated_at = now()
  WHERE id = v_uid;
END;
$$;
