DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;
EXCEPTION WHEN OTHERS THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.user_quest_claims (
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  period_type TEXT NOT NULL CHECK (period_type IN ('daily', 'weekly')),
  period_key TEXT NOT NULL,
  quest_key TEXT NOT NULL,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, period_key, quest_key)
);

CREATE INDEX IF NOT EXISTS idx_user_quest_claims_user_period
  ON public.user_quest_claims(user_id, period_key);

ALTER TABLE public.user_quest_claims ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS user_quest_claims_read_own ON public.user_quest_claims;
CREATE POLICY user_quest_claims_read_own ON public.user_quest_claims
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()) OR (SELECT public.is_admin_user()));

CREATE TABLE IF NOT EXISTS public.quest_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  started_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.quest_config
  ADD COLUMN IF NOT EXISTS reward_overrides JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE TABLE IF NOT EXISTS public.quest_coin_baselines (
  user_id UUID PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  baseline_day DATE NOT NULL,
  day_coins INTEGER NOT NULL DEFAULT 0,
  week_coins INTEGER NOT NULL DEFAULT 0
);

ALTER TABLE public.quest_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quest_coin_baselines ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  v_now_berlin TIMESTAMP := (now() AT TIME ZONE 'Europe/Berlin');
  v_today DATE := date_trunc('day', v_now_berlin)::DATE;
  v_week_start DATE := date_trunc('week', v_now_berlin)::DATE;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.quest_config WHERE id = 1) THEN
    INSERT INTO public.quest_config (id, started_at) VALUES (1, now());

    INSERT INTO public.quest_coin_baselines (user_id, baseline_day, day_coins, week_coins)
    SELECT
      ced.user_id,
      v_today,
      COALESCE(SUM(ced.coins_earned) FILTER (WHERE ced.day = v_today), 0)::INTEGER,
      COALESCE(SUM(ced.coins_earned) FILTER (WHERE ced.day >= v_week_start AND ced.day <= v_today), 0)::INTEGER
    FROM public.coin_earnings_daily ced
    WHERE ced.day >= LEAST(v_today, v_week_start)
    GROUP BY ced.user_id
    ON CONFLICT (user_id) DO UPDATE
    SET baseline_day = EXCLUDED.baseline_day,
        day_coins = EXCLUDED.day_coins,
        week_coins = EXCLUDED.week_coins;
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.live_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title_de TEXT NOT NULL CHECK (char_length(title_de) BETWEEN 1 AND 120),
  title_en TEXT NOT NULL CHECK (char_length(title_en) BETWEEN 1 AND 120),
  description_de TEXT NOT NULL DEFAULT '' CHECK (char_length(description_de) <= 300),
  description_en TEXT NOT NULL DEFAULT '' CHECK (char_length(description_en) <= 300),
  accent_color TEXT NOT NULL DEFAULT 'amber' CHECK (accent_color IN ('amber', 'fuchsia', 'cyan', 'emerald', 'rose')),
  holo_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.00 CHECK (holo_multiplier >= 1.00 AND holo_multiplier <= 10.00),
  bommel_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.00 CHECK (bommel_multiplier >= 1.00 AND bommel_multiplier <= 10.00),
  dismantle_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.00 CHECK (dismantle_multiplier >= 1.00 AND dismantle_multiplier <= 10.00),
  pack_regen_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.00 CHECK (pack_regen_multiplier >= 1.00 AND pack_regen_multiplier <= 10.00),
  boost_rarity_id UUID REFERENCES public.rarities(id) ON DELETE SET NULL,
  boost_rarity_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.00 CHECK (boost_rarity_multiplier >= 1.00 AND boost_rarity_multiplier <= 10.00),
  is_auto_triggered BOOLEAN NOT NULL DEFAULT false,
  starts_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ends_at TIMESTAMPTZ NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.live_events
  ADD COLUMN IF NOT EXISTS boost_rarity_id UUID REFERENCES public.rarities(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS boost_rarity_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.00,
  ADD COLUMN IF NOT EXISTS is_auto_triggered BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_live_events_active_window
  ON public.live_events(starts_at, ends_at)
  WHERE is_active = true;

ALTER TABLE public.live_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS live_events_read ON public.live_events;
CREATE POLICY live_events_read ON public.live_events
  FOR SELECT TO authenticated
  USING ((SELECT public.is_approved_user()));

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.live_events; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.discord_webhook_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  webhook_url TEXT NOT NULL DEFAULT '',
  enabled BOOLEAN NOT NULL DEFAULT false,
  min_rarity_sort INTEGER NOT NULL DEFAULT 4,
  include_first_discovery BOOLEAN NOT NULL DEFAULT true,
  include_bommel_finish BOOLEAN NOT NULL DEFAULT true,
  include_live_events BOOLEAN NOT NULL DEFAULT true,
  events_webhook_url TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.discord_webhook_config
  ADD COLUMN IF NOT EXISTS include_live_events BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS events_webhook_url TEXT NOT NULL DEFAULT '';

INSERT INTO public.discord_webhook_config (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.auto_event_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  enabled BOOLEAN NOT NULL DEFAULT false,
  interval_hours INTEGER NOT NULL DEFAULT 6 CHECK (interval_hours BETWEEN 1 AND 168),
  duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes BETWEEN 5 AND 1440),
  next_trigger_at TIMESTAMPTZ,
  last_triggered_at TIMESTAMPTZ,
  last_event_id UUID REFERENCES public.live_events(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.auto_event_config (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.auto_event_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS auto_event_config_read ON public.auto_event_config;
CREATE POLICY auto_event_config_read ON public.auto_event_config
  FOR SELECT TO authenticated
  USING ((SELECT public.is_approved_user()));

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.auto_event_config; EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE public.discord_webhook_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS discord_webhook_config_admin_read ON public.discord_webhook_config;
CREATE POLICY discord_webhook_config_admin_read ON public.discord_webhook_config
  FOR SELECT TO authenticated
  USING ((SELECT public.is_admin_user()));

CREATE TABLE IF NOT EXISTS public.bounties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  poster_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  wanted_card_id UUID NOT NULL REFERENCES public.cards(id) ON DELETE RESTRICT,
  wanted_finish_id UUID REFERENCES public.finish_variants(id) ON DELETE RESTRICT,
  reward_coins INTEGER NOT NULL DEFAULT 0 CHECK (reward_coins >= 0),
  offered_user_card_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[],
  offered_cards_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  note TEXT CHECK (note IS NULL OR char_length(note) <= 140),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'fulfilled', 'cancelled', 'expired')),
  fulfilled_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  fulfilled_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + INTERVAL '7 days'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_bounties_status_created
  ON public.bounties(status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_bounties_open_poster
  ON public.bounties(poster_id)
  WHERE status = 'open';

CREATE INDEX IF NOT EXISTS idx_bounties_open_offered_cards
  ON public.bounties USING GIN (offered_user_card_ids)
  WHERE status = 'open';

ALTER TABLE public.bounties ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS bounties_read ON public.bounties;
CREATE POLICY bounties_read ON public.bounties
  FOR SELECT TO authenticated
  USING ((SELECT public.is_approved_user()));

CREATE OR REPLACE FUNCTION public.guard_escrowed_bounty_cards()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF current_setting('bommel.bounty_transfer', true) = '1' THEN
    IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
  END IF;

  IF (TG_OP = 'DELETE' OR NEW.user_id IS DISTINCT FROM OLD.user_id)
     AND EXISTS (
       SELECT 1
       FROM public.bounties b
       WHERE b.status = 'open'
         AND b.expires_at > now()
         AND OLD.id = ANY(b.offered_user_card_ids)
     ) THEN
    RAISE EXCEPTION 'This card is currently escrowed in an active bounty. Cancel the bounty first.';
  END IF;

  IF TG_OP = 'DELETE' THEN RETURN OLD; ELSE RETURN NEW; END IF;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_escrowed_bounty_cards ON public.user_cards;
CREATE TRIGGER trg_guard_escrowed_bounty_cards
  BEFORE DELETE OR UPDATE OF user_id ON public.user_cards
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_escrowed_bounty_cards();

CREATE OR REPLACE FUNCTION public.get_active_live_event_multipliers()
RETURNS TABLE (
  holo_multiplier NUMERIC,
  bommel_multiplier NUMERIC,
  dismantle_multiplier NUMERIC,
  pack_regen_multiplier NUMERIC
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    COALESCE(MAX(holo_multiplier), 1.00)::NUMERIC,
    COALESCE(MAX(bommel_multiplier), 1.00)::NUMERIC,
    COALESCE(MAX(dismantle_multiplier), 1.00)::NUMERIC,
    COALESCE(MAX(pack_regen_multiplier), 1.00)::NUMERIC
  FROM public.live_events
  WHERE is_active = true
    AND starts_at <= now()
    AND ends_at > now();
$$;

CREATE OR REPLACE FUNCTION public.list_active_live_events()
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  FROM (
    SELECT
      id, title_de, title_en, description_de, description_en, accent_color,
      holo_multiplier, bommel_multiplier, dismantle_multiplier, pack_regen_multiplier,
      boost_rarity_id, boost_rarity_multiplier, is_auto_triggered,
      starts_at, ends_at
    FROM public.live_events
    WHERE is_active = true
      AND starts_at <= now()
      AND ends_at > now()
    ORDER BY ends_at ASC
    LIMIT 5
  ) t;
$$;

GRANT EXECUTE ON FUNCTION public.list_active_live_events() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_list_live_events()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_res JSONB;
BEGIN
  PERFORM public.assert_admin();
  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_res
  FROM (
    SELECT *
    FROM public.live_events
    ORDER BY is_active DESC, ends_at DESC
    LIMIT 40
  ) t;
  RETURN v_res;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_list_live_events() TO authenticated;

CREATE OR REPLACE FUNCTION public.send_live_event_discord_webhook(p_event_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ev public.live_events%ROWTYPE;
  v_cfg public.discord_webhook_config%ROWTYPE;
  v_target_url TEXT;
  v_rarity_name TEXT;
  v_parts TEXT[] := ARRAY[]::TEXT[];
  v_desc TEXT;
  v_color INTEGER := 16098851;
BEGIN
  SELECT * INTO v_cfg FROM public.discord_webhook_config WHERE id = 1;
  IF NOT FOUND OR NOT COALESCE(v_cfg.enabled, false) OR NOT COALESCE(v_cfg.include_live_events, true) THEN
    RETURN;
  END IF;

  v_target_url := COALESCE(NULLIF(trim(COALESCE(v_cfg.events_webhook_url, '')), ''), trim(COALESCE(v_cfg.webhook_url, '')));
  IF v_target_url = '' THEN
    RETURN;
  END IF;

  SELECT * INTO v_ev FROM public.live_events WHERE id = p_event_id;
  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF v_ev.holo_multiplier > 1 THEN
    v_parts := array_append(v_parts, trim(to_char(v_ev.holo_multiplier, 'FM999990.##')) || 'x Holo');
  END IF;
  IF v_ev.bommel_multiplier > 1 THEN
    v_parts := array_append(v_parts, trim(to_char(v_ev.bommel_multiplier, 'FM999990.##')) || 'x Bommel');
  END IF;
  IF v_ev.dismantle_multiplier > 1 THEN
    v_parts := array_append(v_parts, '+' || ROUND((v_ev.dismantle_multiplier - 1) * 100)::TEXT || '% Dismantle Coins');
  END IF;
  IF v_ev.pack_regen_multiplier > 1 THEN
    v_parts := array_append(v_parts, trim(to_char(v_ev.pack_regen_multiplier, 'FM999990.##')) || 'x Pack Speed');
  END IF;
  IF v_ev.boost_rarity_id IS NOT NULL AND COALESCE(v_ev.boost_rarity_multiplier, 1) > 1 THEN
    SELECT name_en INTO v_rarity_name FROM public.rarities WHERE id = v_ev.boost_rarity_id;
    IF v_rarity_name IS NOT NULL THEN
      v_parts := array_append(
        v_parts,
        trim(to_char(v_ev.boost_rarity_multiplier, 'FM999990.##')) || 'x ' || v_rarity_name || ' Drop Rate'
      );
    END IF;
  END IF;

  v_color := CASE v_ev.accent_color
    WHEN 'fuchsia' THEN 14251446
    WHEN 'cyan' THEN 2278350
    WHEN 'emerald' THEN 1094529
    WHEN 'rose' THEN 16007990
    ELSE 16098851
  END;

  v_desc := COALESCE(NULLIF(trim(v_ev.description_en), ''), '')
    || CASE WHEN array_length(v_parts, 1) IS NOT NULL THEN E'\n**Boosts:** ' || array_to_string(v_parts, ' · ') ELSE '' END
    || E'\n**Ends:** <t:' || FLOOR(EXTRACT(EPOCH FROM v_ev.ends_at))::BIGINT::TEXT || ':R>';

  BEGIN
    PERFORM net.http_post(
      url := v_target_url,
      headers := '{"Content-Type":"application/json"}'::jsonb,
      body := jsonb_build_object(
        'username', 'Bommel Gacha',
        'embeds', jsonb_build_array(
          jsonb_build_object(
            'title', CASE WHEN v_ev.is_auto_triggered THEN '⚡ AUTO LIVE EVENT: ' ELSE '🔥 LIVE EVENT: ' END || v_ev.title_en,
            'description', trim(v_desc),
            'color', v_color,
            'timestamp', now()
          )
        )
      )
    );
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
END;
$$;

CREATE OR REPLACE FUNCTION public.trigger_random_auto_event(p_force BOOLEAN DEFAULT false)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cfg public.auto_event_config%ROWTYPE;
  v_now TIMESTAMPTZ := now();
  v_ends TIMESTAMPTZ;
  v_pick INTEGER;
  v_rarity public.rarities%ROWTYPE;
  v_title_de TEXT;
  v_title_en TEXT;
  v_desc_de TEXT;
  v_desc_en TEXT;
  v_accent TEXT := 'amber';
  v_holo NUMERIC := 1.00;
  v_bommel NUMERIC := 1.00;
  v_dismantle NUMERIC := 1.00;
  v_pack_regen NUMERIC := 1.00;
  v_boost_rarity_id UUID := NULL;
  v_boost_rarity_mult NUMERIC := 1.00;
  v_event_id UUID;
BEGIN
  SELECT * INTO v_cfg
  FROM public.auto_event_config
  WHERE id = 1
  FOR UPDATE SKIP LOCKED;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('triggered', false);
  END IF;

  IF NOT COALESCE(p_force, false) THEN
    IF NOT v_cfg.enabled OR v_cfg.next_trigger_at IS NULL OR v_cfg.next_trigger_at > v_now THEN
      RETURN jsonb_build_object(
        'triggered', false,
        'enabled', v_cfg.enabled,
        'interval_hours', v_cfg.interval_hours,
        'duration_minutes', v_cfg.duration_minutes,
        'next_trigger_at', v_cfg.next_trigger_at,
        'last_triggered_at', v_cfg.last_triggered_at,
        'last_event_id', v_cfg.last_event_id
      );
    END IF;
  END IF;

  v_ends := v_now + make_interval(mins => v_cfg.duration_minutes);
  v_pick := floor(random() * 5)::INTEGER;

  IF v_pick = 4 THEN
    SELECT * INTO v_rarity
    FROM public.rarities
    WHERE is_active = true
      AND sort_order BETWEEN 3 AND 5
    ORDER BY random()
    LIMIT 1;
    IF NOT FOUND THEN
      v_pick := 0;
    END IF;
  END IF;

  IF v_pick = 0 THEN
    v_holo := 2.00;
    v_accent := 'fuchsia';
    v_title_de := '2× HOLO Event';
    v_title_en := '2× HOLO Event';
    v_desc_de := 'Doppelte Chance auf Holo-Karten für begrenzte Zeit!';
    v_desc_en := 'Double chance to pull Holo cards for a limited time!';
  ELSIF v_pick = 1 THEN
    v_bommel := 2.00;
    v_accent := 'cyan';
    v_title_de := '2× BOMMEL Event';
    v_title_en := '2× BOMMEL Event';
    v_desc_de := 'Doppelte Chance auf Bommel-Karten!';
    v_desc_en := 'Double chance to pull Bommel finish cards!';
  ELSIF v_pick = 2 THEN
    v_pack_regen := 2.00;
    v_accent := 'amber';
    v_title_de := '2× Pack-Geschwindigkeit';
    v_title_en := '2× Pack Speed';
    v_desc_de := 'Packs laden doppelt so schnell nach!';
    v_desc_en := 'Packs regenerate twice as fast!';
  ELSIF v_pick = 3 THEN
    v_dismantle := 1.50;
    v_accent := 'emerald';
    v_title_de := '+50% Zerlege-Coins';
    v_title_en := '+50% Dismantle Coins';
    v_desc_de := 'Erhalte 50 % mehr Coins beim Zerlegen von Karten!';
    v_desc_en := 'Earn 50% more coins from dismantling cards!';
  ELSE
    v_boost_rarity_id := v_rarity.id;
    v_boost_rarity_mult := 2.00;
    v_accent := 'rose';
    v_title_de := '2× ' || v_rarity.name_de || ' Rate';
    v_title_en := '2× ' || v_rarity.name_en || ' Rate';
    v_desc_de := 'Doppelte Pull-Chance für ' || v_rarity.name_de || '!';
    v_desc_en := 'Double drop rate for ' || v_rarity.name_en || ' cards!';
  END IF;

  INSERT INTO public.live_events (
    title_de, title_en, description_de, description_en, accent_color,
    holo_multiplier, bommel_multiplier, dismantle_multiplier, pack_regen_multiplier,
    boost_rarity_id, boost_rarity_multiplier, is_auto_triggered,
    starts_at, ends_at, is_active
  )
  VALUES (
    v_title_de, v_title_en, v_desc_de, v_desc_en, v_accent,
    v_holo, v_bommel, v_dismantle, v_pack_regen,
    v_boost_rarity_id, v_boost_rarity_mult, true,
    v_now, v_ends, true
  )
  RETURNING id INTO v_event_id;

  UPDATE public.auto_event_config
  SET last_triggered_at = v_now,
      last_event_id = v_event_id,
      next_trigger_at = CASE
        WHEN enabled THEN v_now + make_interval(hours => interval_hours)
        ELSE next_trigger_at
      END,
      updated_at = v_now
  WHERE id = 1
  RETURNING * INTO v_cfg;

  PERFORM public.send_live_event_discord_webhook(v_event_id);

  RETURN jsonb_build_object(
    'triggered', true,
    'event_id', v_event_id,
    'enabled', v_cfg.enabled,
    'interval_hours', v_cfg.interval_hours,
    'duration_minutes', v_cfg.duration_minutes,
    'next_trigger_at', v_cfg.next_trigger_at,
    'last_triggered_at', v_cfg.last_triggered_at,
    'last_event_id', v_cfg.last_event_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_auto_event_status()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cfg public.auto_event_config%ROWTYPE;
BEGIN
  IF NOT public.is_approved_user() THEN
    RETURN jsonb_build_object('enabled', false, 'interval_hours', 6, 'duration_minutes', 60);
  END IF;

  SELECT * INTO v_cfg FROM public.auto_event_config WHERE id = 1;
  IF FOUND AND v_cfg.enabled AND v_cfg.next_trigger_at IS NOT NULL AND v_cfg.next_trigger_at <= now() THEN
    RETURN public.trigger_random_auto_event(false);
  END IF;

  RETURN jsonb_build_object(
    'triggered', false,
    'enabled', COALESCE(v_cfg.enabled, false),
    'interval_hours', COALESCE(v_cfg.interval_hours, 6),
    'duration_minutes', COALESCE(v_cfg.duration_minutes, 60),
    'next_trigger_at', v_cfg.next_trigger_at,
    'last_triggered_at', v_cfg.last_triggered_at,
    'last_event_id', v_cfg.last_event_id
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_auto_event_status() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_save_auto_event_config(
  p_enabled BOOLEAN,
  p_interval_hours INTEGER,
  p_duration_minutes INTEGER
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_enabled BOOLEAN := COALESCE(p_enabled, false);
  v_hours INTEGER := GREATEST(1, LEAST(168, COALESCE(p_interval_hours, 6)));
  v_mins INTEGER := GREATEST(5, LEAST(1440, COALESCE(p_duration_minutes, 60)));
  v_cur public.auto_event_config%ROWTYPE;
  v_next TIMESTAMPTZ;
BEGIN
  SELECT * INTO v_cur FROM public.auto_event_config WHERE id = 1 FOR UPDATE;

  IF v_enabled THEN
    IF NOT COALESCE(v_cur.enabled, false)
       OR v_cur.next_trigger_at IS NULL
       OR v_cur.next_trigger_at <= now()
       OR v_cur.interval_hours IS DISTINCT FROM v_hours THEN
      v_next := now() + make_interval(hours => v_hours);
    ELSE
      v_next := v_cur.next_trigger_at;
    END IF;
  ELSE
    v_next := NULL;
  END IF;

  UPDATE public.auto_event_config
  SET enabled = v_enabled,
      interval_hours = v_hours,
      duration_minutes = v_mins,
      next_trigger_at = v_next,
      updated_at = now()
  WHERE id = 1
  RETURNING * INTO v_cur;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    v_admin,
    'auto_event_config_updated',
    'system_config',
    NULL,
    jsonb_build_object('enabled', v_cur.enabled, 'interval_hours', v_cur.interval_hours, 'duration_minutes', v_cur.duration_minutes)
  );

  RETURN row_to_json(v_cur)::jsonb;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_save_auto_event_config(BOOLEAN, INTEGER, INTEGER) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_trigger_auto_event_now()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_res JSONB;
BEGIN
  v_res := public.trigger_random_auto_event(true);
  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'auto_event_triggered_manually', 'live_event', (v_res ->> 'event_id')::UUID, v_res);
  RETURN v_res;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_trigger_auto_event_now() TO authenticated;

DROP FUNCTION IF EXISTS public.admin_upsert_live_event(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, NUMERIC, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN);

CREATE OR REPLACE FUNCTION public.admin_upsert_live_event(
  p_id UUID,
  p_title_de TEXT,
  p_title_en TEXT,
  p_description_de TEXT,
  p_description_en TEXT,
  p_accent_color TEXT,
  p_holo_multiplier NUMERIC,
  p_bommel_multiplier NUMERIC,
  p_dismantle_multiplier NUMERIC,
  p_pack_regen_multiplier NUMERIC,
  p_starts_at TIMESTAMPTZ,
  p_ends_at TIMESTAMPTZ,
  p_is_active BOOLEAN,
  p_boost_rarity_id UUID DEFAULT NULL,
  p_boost_rarity_multiplier NUMERIC DEFAULT 1.00,
  p_is_auto BOOLEAN DEFAULT false
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_id UUID;
  v_boost_sort INTEGER;
  v_boost_mult NUMERIC := 1.00;
BEGIN
  IF p_ends_at <= p_starts_at THEN
    RAISE EXCEPTION 'End time must be after start time';
  END IF;

  IF p_boost_rarity_id IS NOT NULL THEN
    SELECT sort_order INTO v_boost_sort FROM public.rarities WHERE id = p_boost_rarity_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Target boost rarity not found';
    END IF;
    IF COALESCE(p_is_auto, false) AND (v_boost_sort < 3 OR v_boost_sort > 5) THEN
      RAISE EXCEPTION 'Auto-triggered events can only boost Thumbnails through Mythical rarities';
    END IF;
    v_boost_mult := GREATEST(1.0, LEAST(10.0, COALESCE(p_boost_rarity_multiplier, 1.0)));
  END IF;

  IF p_id IS NULL THEN
    INSERT INTO public.live_events (
      title_de, title_en, description_de, description_en, accent_color,
      holo_multiplier, bommel_multiplier, dismantle_multiplier, pack_regen_multiplier,
      boost_rarity_id, boost_rarity_multiplier, is_auto_triggered,
      starts_at, ends_at, is_active, created_by
    )
    VALUES (
      trim(p_title_de), trim(p_title_en), COALESCE(trim(p_description_de), ''), COALESCE(trim(p_description_en), ''),
      COALESCE(p_accent_color, 'amber'),
      GREATEST(1.0, LEAST(10.0, COALESCE(p_holo_multiplier, 1.0))),
      GREATEST(1.0, LEAST(10.0, COALESCE(p_bommel_multiplier, 1.0))),
      GREATEST(1.0, LEAST(10.0, COALESCE(p_dismantle_multiplier, 1.0))),
      GREATEST(1.0, LEAST(10.0, COALESCE(p_pack_regen_multiplier, 1.0))),
      p_boost_rarity_id, v_boost_mult, COALESCE(p_is_auto, false),
      p_starts_at, p_ends_at, COALESCE(p_is_active, true), v_admin
    )
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.live_events
    SET title_de = trim(p_title_de),
        title_en = trim(p_title_en),
        description_de = COALESCE(trim(p_description_de), ''),
        description_en = COALESCE(trim(p_description_en), ''),
        accent_color = COALESCE(p_accent_color, 'amber'),
        holo_multiplier = GREATEST(1.0, LEAST(10.0, COALESCE(p_holo_multiplier, 1.0))),
        bommel_multiplier = GREATEST(1.0, LEAST(10.0, COALESCE(p_bommel_multiplier, 1.0))),
        dismantle_multiplier = GREATEST(1.0, LEAST(10.0, COALESCE(p_dismantle_multiplier, 1.0))),
        pack_regen_multiplier = GREATEST(1.0, LEAST(10.0, COALESCE(p_pack_regen_multiplier, 1.0))),
        boost_rarity_id = p_boost_rarity_id,
        boost_rarity_multiplier = v_boost_mult,
        is_auto_triggered = COALESCE(p_is_auto, is_auto_triggered),
        starts_at = p_starts_at,
        ends_at = p_ends_at,
        is_active = COALESCE(p_is_active, true),
        updated_at = now()
    WHERE id = p_id
    RETURNING id INTO v_id;
  END IF;

  IF p_id IS NULL AND COALESCE(p_is_active, true) AND p_starts_at <= now() AND p_ends_at > now() THEN
    PERFORM public.send_live_event_discord_webhook(v_id);
  END IF;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'live_event_upserted', 'live_event', v_id, jsonb_build_object('title_en', p_title_en));

  RETURN v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_upsert_live_event(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, NUMERIC, NUMERIC, NUMERIC, NUMERIC, TIMESTAMPTZ, TIMESTAMPTZ, BOOLEAN, UUID, NUMERIC, BOOLEAN) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_delete_live_event(p_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
BEGIN
  DELETE FROM public.live_events WHERE id = p_id;
  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'live_event_deleted', 'live_event', p_id, '{}'::jsonb);
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_delete_live_event(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.compute_lazy_packs(
  p_packs_stored INTEGER,
  p_last_regen_at TIMESTAMPTZ,
  p_now TIMESTAMPTZ DEFAULT now(),
  p_pack_cap INTEGER DEFAULT 10,
  p_regen_seconds INTEGER DEFAULT 600
)
RETURNS TABLE (
  packs_stored INTEGER,
  last_pack_regen_at TIMESTAMPTZ,
  next_pack_in_seconds INTEGER
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_speed_mult NUMERIC := 1.00;
  v_eff_regen INTEGER;
  v_elapsed INTEGER;
  v_gained INTEGER;
  v_total INTEGER;
  v_ended_ev RECORD;
  v_ev_regen INTEGER;
  v_ev_elapsed INTEGER;
  v_ev_gained INTEGER;
  v_rem_at_end INTEGER;
  v_post_elapsed INTEGER;
  v_after_finish_at TIMESTAMPTZ;
  v_post_extra_gained INTEGER;
BEGIN
  IF p_packs_stored >= p_pack_cap THEN
    RETURN QUERY SELECT p_packs_stored, p_now, 0;
    RETURN;
  END IF;

  SELECT COALESCE(MAX(le.pack_regen_multiplier), 1.00)
  INTO v_speed_mult
  FROM public.live_events le
  WHERE le.is_active = true
    AND le.starts_at <= p_now
    AND le.ends_at > p_now;

  IF COALESCE(v_speed_mult, 1.0) <= 1.0 THEN
    SELECT le.ends_at, le.pack_regen_multiplier
    INTO v_ended_ev
    FROM public.live_events le
    WHERE le.is_active = true
      AND le.pack_regen_multiplier > 1.00
      AND le.ends_at > p_last_regen_at
      AND le.ends_at <= p_now
    ORDER BY le.ends_at DESC
    LIMIT 1;

    IF FOUND THEN
      v_ev_regen := GREATEST(10, ROUND(p_regen_seconds / v_ended_ev.pack_regen_multiplier)::INTEGER);
      v_ev_elapsed := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (v_ended_ev.ends_at - p_last_regen_at)))::INTEGER);
      v_ev_gained := v_ev_elapsed / v_ev_regen;
      v_rem_at_end := GREATEST(1, v_ev_regen - (v_ev_elapsed % v_ev_regen));
      v_post_elapsed := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (p_now - v_ended_ev.ends_at)))::INTEGER);

      IF v_post_elapsed < v_rem_at_end THEN
        v_total := p_packs_stored + v_ev_gained;
        IF v_total >= p_pack_cap THEN
          RETURN QUERY SELECT p_pack_cap, p_now, 0;
          RETURN;
        END IF;
        RETURN QUERY SELECT
          v_total,
          v_ended_ev.ends_at - make_interval(secs => GREATEST(0, p_regen_seconds - v_rem_at_end)),
          GREATEST(1, v_rem_at_end - v_post_elapsed);
        RETURN;
      END IF;

      v_after_finish_at := v_ended_ev.ends_at + make_interval(secs => v_rem_at_end);
      v_post_extra_gained := (v_post_elapsed - v_rem_at_end) / p_regen_seconds;
      v_total := p_packs_stored + v_ev_gained + 1 + v_post_extra_gained;
      IF v_total >= p_pack_cap THEN
        RETURN QUERY SELECT p_pack_cap, p_now, 0;
        RETURN;
      END IF;
      RETURN QUERY SELECT
        v_total,
        v_after_finish_at + make_interval(secs => v_post_extra_gained * p_regen_seconds),
        p_regen_seconds - ((v_post_elapsed - v_rem_at_end) % p_regen_seconds);
      RETURN;
    END IF;
  END IF;

  v_eff_regen := GREATEST(10, ROUND(p_regen_seconds / GREATEST(1.0, COALESCE(v_speed_mult, 1.0)))::INTEGER);
  v_elapsed := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (p_now - p_last_regen_at)))::INTEGER);
  v_gained := v_elapsed / v_eff_regen;
  v_total := p_packs_stored + v_gained;

  IF v_total >= p_pack_cap THEN
    RETURN QUERY SELECT p_pack_cap, p_now, 0;
    RETURN;
  END IF;

  RETURN QUERY SELECT
    v_total,
    p_last_regen_at + make_interval(secs => v_gained * v_eff_regen),
    v_eff_regen - (v_elapsed % v_eff_regen);
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_pack_status()
RETURNS TABLE (
  packs_stored INTEGER,
  pack_cap INTEGER,
  last_pack_regen_at TIMESTAMPTZ,
  next_pack_in_seconds INTEGER
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_profile public.profiles%ROWTYPE;
  v_cfg public.system_config%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_cfg FROM public.system_config WHERE id = 1;
  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid;

  IF v_profile.role = 'admin' AND COALESCE(v_profile.debug_mode_active, false) AND COALESCE(v_profile.debug_unlimited_packs, false) THEN
    RETURN QUERY
    SELECT
      GREATEST(v_cfg.pack_cap, v_profile.packs_stored)::INTEGER,
      v_cfg.pack_cap,
      now(),
      0::INTEGER;
    RETURN;
  END IF;

  RETURN QUERY
  SELECT
    c.packs_stored,
    v_cfg.pack_cap,
    c.last_pack_regen_at,
    c.next_pack_in_seconds
  FROM public.compute_lazy_packs(
    v_profile.packs_stored,
    v_profile.last_pack_regen_at,
    now(),
    v_cfg.pack_cap,
    v_cfg.pack_regen_seconds
  ) c;
END;
$$;

CREATE TABLE IF NOT EXISTS public.pending_pack_announcements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  feed_rows JSONB NOT NULL DEFAULT '[]'::jsonb,
  webhook_embeds JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pending_pack_ann_user
  ON public.pending_pack_announcements(user_id, created_at);

ALTER TABLE public.pending_pack_announcements ENABLE ROW LEVEL SECURITY;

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
  v_ev RECORD;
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
  v_step_chance NUMERIC;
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
  v_wh_cfg public.discord_webhook_config%ROWTYPE;
  v_wh_active BOOLEAN := false;
  v_wh_embeds JSONB := '[]'::jsonb;
  v_wh_color INTEGER;
  v_wh_title TEXT;
  v_wh_desc TEXT;
  v_prev_p1 UUID[] := ARRAY[]::UUID[];
  v_prev_p2 UUID[] := ARRAY[]::UUID[];
  v_prev_p3 UUID[] := ARRAY[]::UUID[];
  v_recent_card_ids UUID[] := ARRAY[]::UUID[];
  v_curr_pack_cards UUID[] := ARRAY[]::UUID[];
  v_hist_row RECORD;
  v_boost_map JSONB := '{}'::jsonb;
  v_pending_feed_rows JSONB := '[]'::jsonb;
  v_pending_ann_id UUID := NULL;
  v_wishlist_card_ids UUID[] := ARRAY[]::UUID[];
  v_wl_match_count INTEGER := 0;
  v_wl_bonus NUMERIC := 0.0;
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
  SELECT * INTO v_ev FROM public.get_active_live_event_multipliers();

  SELECT * INTO v_wh_cfg FROM public.discord_webhook_config WHERE id = 1;
  v_wh_active := FOUND
    AND v_wh_cfg.enabled
    AND trim(COALESCE(v_wh_cfg.webhook_url, '')) <> ''
    AND NOT v_is_invisible;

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

  SELECT COALESCE(jsonb_object_agg(rid::TEXT, m), '{}'::jsonb)
  INTO v_boost_map
  FROM (
    SELECT le.boost_rarity_id AS rid, MAX(le.boost_rarity_multiplier) AS m
    FROM public.live_events le
    WHERE le.is_active = true
      AND le.starts_at <= v_now
      AND le.ends_at > v_now
      AND le.boost_rarity_id IS NOT NULL
      AND le.boost_rarity_multiplier > 1.0
    GROUP BY le.boost_rarity_id
  ) t;

  SELECT COALESCE(SUM(
    c.custom_drop_rate * COALESCE((v_boost_map ->> r.id::TEXT)::NUMERIC, 1.0)
  ), 0) INTO v_fixed_total
  FROM public.cards c
  JOIN public.rarities r ON r.id = c.rarity_id AND r.is_active = true
  WHERE c.status = 'active' AND c.custom_drop_rate IS NOT NULL AND c.custom_drop_rate > 0;

  SELECT COALESCE(SUM(
    r.drop_rate * COALESCE((v_boost_map ->> r.id::TEXT)::NUMERIC, 1.0)
  ), 0) INTO v_total_rarity_weight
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

  SELECT COALESCE(array_agg(DISTINCT w.card_id), ARRAY[]::UUID[])
  INTO v_wishlist_card_ids
  FROM public.user_wishlists w
  WHERE w.user_id = v_uid;

  FOR v_hist_row IN
    SELECT
      row_number() OVER (ORDER BY ph.created_at DESC) AS rn,
      ARRAY(
        SELECT DISTINCT (elem ->> 'card_id')::UUID
        FROM jsonb_array_elements(ph.pulled_cards) AS elem
        WHERE (elem ->> 'card_id') IS NOT NULL
      ) AS card_ids
    FROM public.pack_history ph
    WHERE ph.user_id = v_uid
    ORDER BY ph.created_at DESC
    LIMIT 3
  LOOP
    IF v_hist_row.rn = 1 THEN
      v_prev_p1 := COALESCE(v_hist_row.card_ids, ARRAY[]::UUID[]);
    ELSIF v_hist_row.rn = 2 THEN
      v_prev_p2 := COALESCE(v_hist_row.card_ids, ARRAY[]::UUID[]);
    ELSIF v_hist_row.rn = 3 THEN
      v_prev_p3 := COALESCE(v_hist_row.card_ids, ARRAY[]::UUID[]);
    END IF;
  END LOOP;

  FOR v_pack_idx IN 1..p_pack_count LOOP
    v_pack_had_epic := false;
    v_pack_had_rare := false;
    v_recent_card_ids := COALESCE(v_prev_p1, ARRAY[]::UUID[])
      || COALESCE(v_prev_p2, ARRAY[]::UUID[])
      || COALESCE(v_prev_p3, ARRAY[]::UUID[]);
    v_curr_pack_cards := ARRAY[]::UUID[];

    FOR v_slot_idx IN 1..v_pack_type.cards_per_pack LOOP
      v_hit_fixed := false;
      v_auto_dismantled := false;
      v_auto_coins := 0;
      v_is_first_discovery := false;
      v_user_card_id := NULL;
      v_mint_number := 0;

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
          v_acc := v_acc + (v_card.custom_drop_rate * COALESCE((v_boost_map ->> v_card.rarity_id::TEXT)::NUMERIC, 1.0));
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
          v_acc := v_acc + (v_rarity.drop_rate * COALESCE((v_boost_map ->> v_rarity.id::TEXT)::NUMERIC, 1.0));
          IF v_roll <= v_acc THEN
            EXIT;
          END IF;
        END LOOP;

        SELECT COUNT(*)::INTEGER INTO v_wl_match_count
        FROM public.cards c
        WHERE c.rarity_id = v_rarity.id
          AND c.status = 'active'
          AND c.custom_drop_rate IS NULL
          AND COALESCE(c.custom_drop_weight, 1) > 0
          AND c.id = ANY(v_wishlist_card_ids);

        v_wl_bonus := CASE
          WHEN v_wl_match_count > 0 THEN 0.35 / v_wl_match_count::NUMERIC
          ELSE 0.0
        END;

        SELECT COALESCE(SUM(
          (
            COALESCE(c.custom_drop_weight, 1)
            + CASE WHEN c.id = ANY(v_wishlist_card_ids) THEN v_wl_bonus ELSE 0.0 END
          )
          * CASE WHEN c.id = ANY(v_recent_card_ids) THEN 0.35 ELSE 1.0 END
        ), 0) INTO v_total_card_weight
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
          v_acc := v_acc + (
            (
              COALESCE(v_card.custom_drop_weight, 1)
              + CASE WHEN v_card.id = ANY(v_wishlist_card_ids) THEN v_wl_bonus ELSE 0.0 END
            )
            * CASE WHEN v_card.id = ANY(v_recent_card_ids) THEN 0.35 ELSE 1.0 END
          );
          IF v_roll <= v_acc THEN
            EXIT;
          END IF;
        END LOOP;
      END IF;
      v_curr_pack_cards := array_append(v_curr_pack_cards, v_card.id);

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
          v_step_chance := v_step_finish.upgrade_chance;
          IF v_step_finish.slug = 'holo' THEN
            v_step_chance := LEAST(0.95, v_step_chance * COALESCE(v_ev.holo_multiplier, 1.0));
          ELSIF v_step_finish.slug = 'bommel' THEN
            v_step_chance := LEAST(0.95, v_step_chance * COALESCE(v_ev.bommel_multiplier, 1.0));
          END IF;
          IF random() < v_step_chance THEN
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
          v_auto_coins := FLOOR(
            COALESCE(v_card.custom_dismantle_coins, v_rarity.base_dismantle_coins)
            * v_finish.dismantle_multiplier
            * COALESCE(v_ev.dismantle_multiplier, 1.0)
          )::INTEGER;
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
           AND NOT v_is_invisible THEN
          IF NOT v_unlimited_debug THEN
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
          ELSIF v_card.first_discovered_at IS NULL THEN
            v_is_first_discovery := true;
          END IF;
        END IF;

        IF (v_is_first_discovery OR (v_rarity.triggers_announcement AND v_profile.announce_rare_pulls))
           AND NOT v_is_invisible
           AND NOT v_unlimited_debug THEN
          v_pending_feed_rows := v_pending_feed_rows || jsonb_build_object(
            'card_id', v_card.id,
            'finish_id', v_finish.id,
            'rarity_id', v_rarity.id,
            'mint_number', v_mint_number,
            'is_first_discovery', v_is_first_discovery
          );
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

      IF v_wh_active
         AND NOT v_unlimited_debug
         AND NOT v_is_invisible
         AND jsonb_array_length(v_wh_embeds) < 10
         AND (
           (v_is_first_discovery AND v_wh_cfg.include_first_discovery)
           OR (v_rarity.sort_order <= v_wh_cfg.min_rarity_sort)
           OR (v_finish.slug = 'bommel' AND v_wh_cfg.include_bommel_finish)
         ) THEN
        IF v_is_first_discovery THEN
          v_wh_color := 15235577;
          v_wh_title := '✨ FIRST DISCOVERY!';
        ELSIF v_rarity.sort_order <= 1 THEN
          v_wh_color := 16634186;
          v_wh_title := '🌟 ' || v_rarity.name_en || ' Pull!';
        ELSIF v_rarity.sort_order = 2 THEN
          v_wh_color := 3718648;
          v_wh_title := '⚡ ' || v_rarity.name_en || ' Pull!';
        ELSIF v_rarity.sort_order = 3 THEN
          v_wh_color := 16351281;
          v_wh_title := '🔥 ' || v_rarity.name_en || ' Pull!';
        ELSIF v_rarity.sort_order = 4 THEN
          v_wh_color := 15381256;
          v_wh_title := '🏆 ' || v_rarity.name_en || ' Pull!';
        ELSIF v_rarity.sort_order = 5 THEN
          v_wh_color := 14372187;
          v_wh_title := '🎬 ' || v_rarity.name_en || ' Pull!';
        ELSIF v_rarity.sort_order = 6 THEN
          v_wh_color := 9647082;
          v_wh_title := '💜 ' || v_rarity.name_en || ' Pull!';
        ELSIF v_rarity.sort_order = 7 THEN
          v_wh_color := 2450411;
          v_wh_title := '🔷 ' || v_rarity.name_en || ' Pull!';
        ELSIF v_rarity.sort_order = 8 THEN
          v_wh_color := 1483594;
          v_wh_title := '🍀 ' || v_rarity.name_en || ' Pull!';
        ELSE
          v_wh_color := 6583435;
          v_wh_title := '🃏 ' || v_rarity.name_en || ' Pull!';
        END IF;

        v_wh_desc := format(
          '**%s** pulled **#%s %s** (%s%s)%s',
          v_profile.username,
          v_card.rank,
          v_card.name,
          v_rarity.name_en,
          CASE WHEN v_finish.tier_order > 0 THEN ' · ' || v_finish.name_en ELSE '' END,
          CASE WHEN v_mint_number IS NOT NULL AND v_mint_number > 0 THEN format(' · Mint **#%s**', v_mint_number) ELSE '' END
        );

        v_wh_embeds := v_wh_embeds || jsonb_build_object(
          'title', v_wh_title,
          'description', v_wh_desc,
          'color', v_wh_color,
          'timestamp', to_char(v_now AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
        );
      END IF;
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

    v_prev_p3 := v_prev_p2;
    v_prev_p2 := v_prev_p1;
    v_prev_p1 := v_curr_pack_cards;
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

  DELETE FROM public.pack_history
  WHERE user_id = v_uid
    AND created_at < now() - INTERVAL '14 days'
    AND id NOT IN (
      SELECT id
      FROM public.pack_history
      WHERE user_id = v_uid
      ORDER BY created_at DESC, id DESC
      LIMIT 3
    );

  PERFORM public.recalculate_user_stats(v_uid);
  PERFORM public.evaluate_user_badges(v_uid);

  SELECT * INTO v_stats_row FROM public.user_stats WHERE user_id = v_uid;

  SELECT * INTO v_after
  FROM public.compute_lazy_packs(
    v_new_packs, v_new_regen_at, now(), v_cfg.pack_cap, v_cfg.pack_regen_seconds
  );

  IF jsonb_array_length(v_pending_feed_rows) > 0
     OR (v_wh_active AND jsonb_array_length(v_wh_embeds) > 0) THEN
    INSERT INTO public.pending_pack_announcements (user_id, feed_rows, webhook_embeds)
    VALUES (
      v_uid,
      v_pending_feed_rows,
      CASE WHEN v_wh_active THEN v_wh_embeds ELSE '[]'::jsonb END
    )
    RETURNING id INTO v_pending_ann_id;
  END IF;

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
    'pending_announcement_id', v_pending_ann_id,
    'stats', row_to_json(v_stats_row)
  );

  INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response)
  VALUES (p_idempotency_key, v_uid, 'open_packs', v_response);

  RETURN v_response;
END;
$$;

CREATE OR REPLACE FUNCTION public.flush_pack_announcements(
  p_announcement_id UUID DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_row RECORD;
  v_item JSONB;
  v_inserted INTEGER := 0;
  v_wh_cfg public.discord_webhook_config%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  SELECT * INTO v_wh_cfg FROM public.discord_webhook_config WHERE id = 1;

  FOR v_row IN
    DELETE FROM public.pending_pack_announcements
    WHERE id IN (
      SELECT id
      FROM public.pending_pack_announcements
      WHERE (user_id = v_uid AND (p_announcement_id IS NULL OR id = p_announcement_id))
         OR created_at < now() - INTERVAL '90 seconds'
      FOR UPDATE SKIP LOCKED
    )
    RETURNING *
  LOOP
    FOR v_item IN SELECT value FROM jsonb_array_elements(COALESCE(v_row.feed_rows, '[]'::jsonb))
    LOOP
      INSERT INTO public.rare_pulls_feed (
        user_id, card_id, finish_id, rarity_id, mint_number, is_first_discovery
      )
      VALUES (
        v_row.user_id,
        (v_item ->> 'card_id')::UUID,
        (v_item ->> 'finish_id')::UUID,
        (v_item ->> 'rarity_id')::UUID,
        (v_item ->> 'mint_number')::INTEGER,
        COALESCE((v_item ->> 'is_first_discovery')::BOOLEAN, false)
      );
      v_inserted := v_inserted + 1;
    END LOOP;

    IF v_wh_cfg.enabled
       AND length(trim(COALESCE(v_wh_cfg.webhook_url, ''))) > 0
       AND jsonb_array_length(COALESCE(v_row.webhook_embeds, '[]'::jsonb)) > 0 THEN
      BEGIN
        PERFORM net.http_post(
          url := v_wh_cfg.webhook_url,
          headers := '{"Content-Type":"application/json"}'::jsonb,
          body := jsonb_build_object(
            'username', 'Bommel Gacha',
            'embeds', v_row.webhook_embeds
          )
        );
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
    END IF;
  END LOOP;

  RETURN v_inserted;
END;
$$;

GRANT EXECUTE ON FUNCTION public.flush_pack_announcements(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.dismantle_card(
  p_user_card_id UUID,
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
  v_ev RECORD;
  v_existing JSONB;
  v_uc public.user_cards%ROWTYPE;
  v_payout INTEGER;
  v_cancelled INTEGER;
  v_new_balance INTEGER;
  v_response JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND OR v_profile.status <> 'approved' OR v_profile.is_permanently_banned THEN
    RAISE EXCEPTION 'Account not permitted';
  END IF;
  IF v_profile.game_banned_until IS NOT NULL AND v_profile.game_banned_until > now() THEN
    RAISE EXCEPTION 'Account is currently banned';
  END IF;

  SELECT response INTO v_existing
  FROM public.idempotency_keys
  WHERE key = p_idempotency_key AND user_id = v_uid AND rpc_name = 'dismantle_card';
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  SELECT * INTO v_uc FROM public.user_cards WHERE id = p_user_card_id AND user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Card copy not found';
  END IF;
  IF v_uc.is_traded THEN
    RAISE EXCEPTION 'Traded cards cannot be dismantled';
  END IF;

  SELECT * INTO v_ev FROM public.get_active_live_event_multipliers();

  SELECT FLOOR(
    COALESCE(c.custom_dismantle_coins, r.base_dismantle_coins)
    * fv.dismantle_multiplier
    * COALESCE(v_ev.dismantle_multiplier, 1.0)
  )::INTEGER
  INTO v_payout
  FROM public.cards c
  JOIN public.rarities r ON r.id = c.rarity_id
  JOIN public.finish_variants fv ON fv.id = v_uc.finish_id
  WHERE c.id = v_uc.card_id AND c.status = 'active';

  IF v_payout IS NULL THEN
    RAISE EXCEPTION 'Card is no longer active';
  END IF;

  v_cancelled := public.cancel_pending_trades_for_cards(ARRAY[p_user_card_id], 'card_dismantled');
  DELETE FROM public.user_cards WHERE id = p_user_card_id;

  UPDATE public.profiles
  SET bommel_coins = bommel_coins + v_payout,
      dismantled_total = dismantled_total + 1,
      updated_at = now()
  WHERE id = v_uid
  RETURNING bommel_coins INTO v_new_balance;

  PERFORM public.recalculate_user_stats(v_uid);
  PERFORM public.evaluate_user_badges(v_uid);

  v_response := jsonb_build_object(
    'dismantled_count', 1,
    'coins_earned', v_payout,
    'new_balance', v_new_balance,
    'cancelled_trades', v_cancelled
  );

  INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response)
  VALUES (p_idempotency_key, v_uid, 'dismantle_card', v_response);

  RETURN v_response;
END;
$$;

CREATE OR REPLACE FUNCTION public.bulk_dismantle_cards(
  p_rarity_ids UUID[],
  p_keep_count INTEGER,
  p_exclude_favorites BOOLEAN,
  p_exclude_special_finishes BOOLEAN,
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
  v_ev RECORD;
  v_existing JSONB;
  v_target_ids UUID[];
  v_total_coins INTEGER := 0;
  v_deleted_count INTEGER := 0;
  v_cancelled INTEGER := 0;
  v_new_balance INTEGER;
  v_response JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;
  IF p_keep_count < 0 THEN
    RAISE EXCEPTION 'Invalid keep count';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND OR v_profile.status <> 'approved' OR v_profile.is_permanently_banned THEN
    RAISE EXCEPTION 'Account not permitted';
  END IF;
  IF v_profile.game_banned_until IS NOT NULL AND v_profile.game_banned_until > now() THEN
    RAISE EXCEPTION 'Account is currently banned';
  END IF;

  SELECT response INTO v_existing
  FROM public.idempotency_keys
  WHERE key = p_idempotency_key AND user_id = v_uid AND rpc_name = 'bulk_dismantle_cards';
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  SELECT * INTO v_ev FROM public.get_active_live_event_multipliers();

  PERFORM 1 FROM public.user_cards WHERE user_id = v_uid ORDER BY id ASC FOR UPDATE;

  WITH escrowed AS (
    SELECT unnest(offered_user_card_ids) AS uc_id
    FROM public.bounties
    WHERE status = 'open' AND expires_at > now() AND poster_id = v_uid
  ),
  ranked AS (
    SELECT
      uc.id,
      uc.is_traded,
      uc.is_favorite,
      uc.is_locked,
      (e.uc_id IS NOT NULL) AS in_bounty,
      c.rarity_id,
      fv.tier_order,
      FLOOR(
        COALESCE(c.custom_dismantle_coins, r.base_dismantle_coins)
        * fv.dismantle_multiplier
        * COALESCE(v_ev.dismantle_multiplier, 1.0)
      )::INTEGER AS payout,
      ROW_NUMBER() OVER (
        PARTITION BY uc.card_id
        ORDER BY uc.is_locked DESC, uc.is_favorite DESC, uc.is_traded DESC, fv.tier_order DESC, uc.mint_number ASC, uc.obtained_at ASC, uc.id ASC
      ) AS copy_rank
    FROM public.user_cards uc
    JOIN public.cards c ON c.id = uc.card_id AND c.status = 'active'
    JOIN public.rarities r ON r.id = c.rarity_id
    JOIN public.finish_variants fv ON fv.id = uc.finish_id
    LEFT JOIN escrowed e ON e.uc_id = uc.id
    WHERE uc.user_id = v_uid
  ),
  eligible AS (
    SELECT id, payout
    FROM ranked
    WHERE copy_rank > p_keep_count
      AND rarity_id = ANY(p_rarity_ids)
      AND is_traded = false
      AND is_locked = false
      AND in_bounty = false
      AND (NOT p_exclude_favorites OR is_favorite = false)
      AND (NOT p_exclude_special_finishes OR tier_order = 0)
  )
  SELECT
    COALESCE(array_agg(id ORDER BY id ASC), ARRAY[]::UUID[]),
    COALESCE(SUM(payout), 0)::INTEGER,
    COUNT(*)::INTEGER
  INTO v_target_ids, v_total_coins, v_deleted_count
  FROM eligible;

  IF v_deleted_count > 0 THEN
    v_cancelled := public.cancel_pending_trades_for_cards(v_target_ids, 'card_dismantled');
    DELETE FROM public.user_cards WHERE id = ANY(v_target_ids);

    UPDATE public.profiles
    SET bommel_coins = bommel_coins + v_total_coins,
        dismantled_total = dismantled_total + v_deleted_count,
        updated_at = now()
    WHERE id = v_uid
    RETURNING bommel_coins INTO v_new_balance;

    PERFORM public.recalculate_user_stats(v_uid);
    PERFORM public.evaluate_user_badges(v_uid);
  ELSE
    v_new_balance := v_profile.bommel_coins;
  END IF;

  v_response := jsonb_build_object(
    'dismantled_count', v_deleted_count,
    'coins_earned', v_total_coins,
    'new_balance', v_new_balance,
    'cancelled_trades', v_cancelled
  );

  INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response)
  VALUES (p_idempotency_key, v_uid, 'bulk_dismantle_cards', v_response);

  RETURN v_response;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_discord_rare_pull ON public.rare_pulls_feed;
DROP FUNCTION IF EXISTS public.notify_discord_rare_pull();

CREATE OR REPLACE FUNCTION public.admin_get_discord_webhook_config()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cfg public.discord_webhook_config%ROWTYPE;
BEGIN
  PERFORM public.assert_admin();
  SELECT * INTO v_cfg FROM public.discord_webhook_config WHERE id = 1;
  RETURN row_to_json(v_cfg)::jsonb;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_get_discord_webhook_config() TO authenticated;

DROP FUNCTION IF EXISTS public.admin_save_discord_webhook_config(TEXT, BOOLEAN, INTEGER, BOOLEAN, BOOLEAN);

CREATE OR REPLACE FUNCTION public.admin_save_discord_webhook_config(
  p_webhook_url TEXT,
  p_enabled BOOLEAN,
  p_min_rarity_sort INTEGER,
  p_include_first_discovery BOOLEAN,
  p_include_bommel_finish BOOLEAN,
  p_include_live_events BOOLEAN DEFAULT true,
  p_events_webhook_url TEXT DEFAULT ''
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_clean_url TEXT := trim(COALESCE(p_webhook_url, ''));
  v_clean_events_url TEXT := trim(COALESCE(p_events_webhook_url, ''));
  v_cfg public.discord_webhook_config%ROWTYPE;
BEGIN
  IF v_clean_url <> '' AND v_clean_url !~ '^https://(discord\.com|discordapp\.com|canary\.discord\.com|ptb\.discord\.com)/api/webhooks/' THEN
    RAISE EXCEPTION 'Invalid Discord webhook URL';
  END IF;
  IF v_clean_events_url <> '' AND v_clean_events_url !~ '^https://(discord\.com|discordapp\.com|canary\.discord\.com|ptb\.discord\.com)/api/webhooks/' THEN
    RAISE EXCEPTION 'Invalid Discord Events webhook URL';
  END IF;

  UPDATE public.discord_webhook_config
  SET webhook_url = v_clean_url,
      enabled = COALESCE(p_enabled, false),
      min_rarity_sort = GREATEST(0, LEAST(9, COALESCE(p_min_rarity_sort, 4))),
      include_first_discovery = COALESCE(p_include_first_discovery, true),
      include_bommel_finish = COALESCE(p_include_bommel_finish, true),
      include_live_events = COALESCE(p_include_live_events, true),
      events_webhook_url = v_clean_events_url,
      updated_at = now()
  WHERE id = 1
  RETURNING * INTO v_cfg;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_admin, 'discord_webhook_updated', 'system_config', NULL, jsonb_build_object('enabled', v_cfg.enabled, 'min_rarity_sort', v_cfg.min_rarity_sort));

  RETURN row_to_json(v_cfg)::jsonb;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_save_discord_webhook_config(TEXT, BOOLEAN, INTEGER, BOOLEAN, BOOLEAN, BOOLEAN, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_test_discord_webhook()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_cfg public.discord_webhook_config%ROWTYPE;
  v_target_url TEXT;
BEGIN
  PERFORM public.assert_admin();
  SELECT * INTO v_cfg FROM public.discord_webhook_config WHERE id = 1;
  v_target_url := COALESCE(NULLIF(trim(COALESCE(v_cfg.webhook_url, '')), ''), trim(COALESCE(v_cfg.events_webhook_url, '')));
  IF v_target_url = '' THEN
    RAISE EXCEPTION 'Save a Discord webhook URL first';
  END IF;

  PERFORM net.http_post(
    url := v_target_url,
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := jsonb_build_object(
      'username', 'Bommel Gacha',
      'embeds', jsonb_build_array(
        jsonb_build_object(
          'title', '✅ Bommel Gacha Webhook Connected',
          'description', 'Rare pull announcements are configured and working!',
          'color', 3066993
        )
      )
    )
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_test_discord_webhook() TO authenticated;

CREATE OR REPLACE FUNCTION public.pick_rotating_daily_quest_keys(p_day DATE)
RETURNS TEXT[]
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_pool TEXT[] := ARRAY[
    'd_packs_3', 'd_packs_6', 'd_packs_10', 'd_cards_15', 'd_rare_3',
    'd_epic_1', 'd_epic_2', 'd_holo_1', 'd_special_1', 'd_trade_1',
    'd_trade_2', 'd_coins_50', 'd_coins_150', 'd_fuse_1', 'd_fuse_rare_1'
  ];
  v_prev2 TEXT[] := ARRAY[]::TEXT[];
  v_prev1 TEXT[] := ARRAY[]::TEXT[];
  v_curr TEXT[] := ARRAY[]::TEXT[];
  v_d DATE;
BEGIN
  FOR v_d IN SELECT generate_series((p_day - 12)::TIMESTAMP, p_day::TIMESTAMP, INTERVAL '1 day')::DATE LOOP
    SELECT ARRAY(
      SELECT q
      FROM unnest(v_pool) AS q
      WHERE NOT (q = ANY(COALESCE(v_prev1, ARRAY[]::TEXT[])))
        AND NOT (q = ANY(COALESCE(v_prev2, ARRAY[]::TEXT[])))
      ORDER BY md5('bommel_dq:' || v_d::TEXT || ':' || q)
      LIMIT 4
    ) INTO v_curr;
    v_prev2 := COALESCE(v_prev1, ARRAY[]::TEXT[]);
    v_prev1 := COALESCE(v_curr, ARRAY[]::TEXT[]);
  END LOOP;
  RETURN v_curr;
END;
$$;

CREATE OR REPLACE FUNCTION public.pick_rotating_weekly_quest_keys(p_week_start DATE)
RETURNS TEXT[]
LANGUAGE plpgsql
IMMUTABLE
SET search_path = public
AS $$
DECLARE
  v_pool TEXT[] := ARRAY[
    'w_packs_35', 'w_packs_50', 'w_rare_15', 'w_epic_5', 'w_leg_1',
    'w_myth_1', 'w_special_3', 'w_coins_500', 'w_fuse_3', 'w_fuse_thumb_2'
  ];
  v_prev TEXT[] := ARRAY[]::TEXT[];
  v_curr TEXT[] := ARRAY[]::TEXT[];
  v_w DATE;
BEGIN
  FOR v_w IN SELECT generate_series((p_week_start - 56)::TIMESTAMP, p_week_start::TIMESTAMP, INTERVAL '7 days')::DATE LOOP
    SELECT ARRAY(
      SELECT q
      FROM unnest(v_pool) AS q
      WHERE NOT (q = ANY(COALESCE(v_prev, ARRAY[]::TEXT[])))
      ORDER BY md5('bommel_wq:' || v_w::TEXT || ':' || q)
      LIMIT 4
    ) INTO v_curr;
    v_prev := COALESCE(v_curr, ARRAY[]::TEXT[]);
  END LOOP;
  RETURN v_curr;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_quests()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_now_berlin TIMESTAMP := (now() AT TIME ZONE 'Europe/Berlin');
  v_day_start_local TIMESTAMP := date_trunc('day', v_now_berlin);
  v_day_end_local TIMESTAMP := v_day_start_local + INTERVAL '1 day';
  v_week_start_local TIMESTAMP := date_trunc('week', v_now_berlin);
  v_week_end_local TIMESTAMP := v_week_start_local + INTERVAL '7 days';
  v_day_start TIMESTAMPTZ := v_day_start_local AT TIME ZONE 'Europe/Berlin';
  v_day_end TIMESTAMPTZ := v_day_end_local AT TIME ZONE 'Europe/Berlin';
  v_week_start TIMESTAMPTZ := v_week_start_local AT TIME ZONE 'Europe/Berlin';
  v_week_end TIMESTAMPTZ := v_week_end_local AT TIME ZONE 'Europe/Berlin';
  v_quest_started_at TIMESTAMPTZ;
  v_eff_day_start TIMESTAMPTZ;
  v_eff_week_start TIMESTAMPTZ;
  v_coin_base public.quest_coin_baselines%ROWTYPE;
  v_daily_key TEXT := to_char(v_day_start_local, 'YYYY-MM-DD');
  v_weekly_key TEXT := to_char(v_week_start_local, 'IYYY-"W"IW');
  v_today_date DATE := v_day_start_local::DATE;
  v_week_start_date DATE := v_week_start_local::DATE;
  v_d_packs INTEGER := 0;
  v_d_cards INTEGER := 0;
  v_d_rare_plus INTEGER := 0;
  v_d_epic_plus INTEGER := 0;
  v_d_holo INTEGER := 0;
  v_d_special INTEGER := 0;
  v_d_trades INTEGER := 0;
  v_d_coins INTEGER := 0;
  v_d_fusions INTEGER := 0;
  v_d_fuse_rare_plus INTEGER := 0;
  v_w_packs INTEGER := 0;
  v_w_rare_plus INTEGER := 0;
  v_w_epic_plus INTEGER := 0;
  v_w_leg_plus INTEGER := 0;
  v_w_myth_plus INTEGER := 0;
  v_w_special INTEGER := 0;
  v_w_coins INTEGER := 0;
  v_w_fusions INTEGER := 0;
  v_w_fuse_thumb_plus INTEGER := 0;
  v_daily_keys TEXT[];
  v_weekly_keys TEXT[];
  v_reward_overrides JSONB := '{}'::jsonb;
  v_claimed TEXT[];
  v_daily JSONB;
  v_weekly JSONB;
  v_claimable INTEGER := 0;
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT started_at, COALESCE(reward_overrides, '{}'::jsonb)
  INTO v_quest_started_at, v_reward_overrides
  FROM public.quest_config
  WHERE id = 1;
  v_eff_day_start := GREATEST(v_day_start, COALESCE(v_quest_started_at, v_day_start));
  v_eff_week_start := GREATEST(v_week_start, COALESCE(v_quest_started_at, v_week_start));

  v_daily_keys := public.pick_rotating_daily_quest_keys(v_today_date);
  v_weekly_keys := public.pick_rotating_weekly_quest_keys(v_week_start_date);

  SELECT
    COALESCE(SUM(ph.pack_count) FILTER (WHERE ph.created_at >= v_eff_day_start), 0)::INTEGER,
    COALESCE(SUM(ph.pack_count) FILTER (WHERE ph.created_at >= v_eff_week_start), 0)::INTEGER
  INTO v_d_packs, v_w_packs
  FROM public.pack_history ph
  WHERE ph.user_id = v_uid
    AND ph.created_at >= LEAST(v_eff_day_start, v_eff_week_start)
    AND ph.created_at < GREATEST(v_day_end, v_week_end);

  SELECT
    COUNT(*) FILTER (WHERE ph.created_at >= v_eff_day_start)::INTEGER,
    COUNT(*) FILTER (WHERE ph.created_at >= v_eff_day_start AND r.sort_order <= 7)::INTEGER,
    COUNT(*) FILTER (WHERE ph.created_at >= v_eff_day_start AND r.sort_order <= 6)::INTEGER,
    COUNT(*) FILTER (WHERE ph.created_at >= v_eff_day_start AND fv.slug = 'holo')::INTEGER,
    COUNT(*) FILTER (WHERE ph.created_at >= v_eff_day_start AND fv.tier_order >= 1)::INTEGER,
    COUNT(*) FILTER (WHERE ph.created_at >= v_eff_week_start AND r.sort_order <= 7)::INTEGER,
    COUNT(*) FILTER (WHERE ph.created_at >= v_eff_week_start AND r.sort_order <= 6)::INTEGER,
    COUNT(*) FILTER (WHERE ph.created_at >= v_eff_week_start AND r.sort_order <= 4)::INTEGER,
    COUNT(*) FILTER (WHERE ph.created_at >= v_eff_week_start AND r.sort_order <= 3)::INTEGER,
    COUNT(*) FILTER (WHERE ph.created_at >= v_eff_week_start AND fv.tier_order >= 1)::INTEGER
  INTO
    v_d_cards, v_d_rare_plus, v_d_epic_plus, v_d_holo, v_d_special,
    v_w_rare_plus, v_w_epic_plus, v_w_leg_plus, v_w_myth_plus, v_w_special
  FROM public.pack_history ph
  CROSS JOIN LATERAL jsonb_array_elements(ph.pulled_cards) AS item
  JOIN public.rarities r ON r.id = (item ->> 'rarity_id')::UUID
  JOIN public.finish_variants fv ON fv.id = (item ->> 'finish_id')::UUID
  WHERE ph.user_id = v_uid
    AND ph.created_at >= LEAST(v_eff_day_start, v_eff_week_start)
    AND ph.created_at < GREATEST(v_day_end, v_week_end);

  SELECT
    COUNT(*)::INTEGER
  INTO v_d_trades
  FROM public.trades
  WHERE status = 'accepted'
    AND (sender_id = v_uid OR receiver_id = v_uid)
    AND COALESCE(completed_at, updated_at) >= v_eff_day_start;

  SELECT
    COALESCE(SUM(coins_earned) FILTER (WHERE day = v_today_date), 0)::INTEGER,
    COALESCE(SUM(coins_earned) FILTER (WHERE day >= v_week_start_date AND day <= v_today_date), 0)::INTEGER
  INTO v_d_coins, v_w_coins
  FROM public.coin_earnings_daily
  WHERE user_id = v_uid
    AND day >= LEAST(v_today_date, v_week_start_date);

  SELECT * INTO v_coin_base
  FROM public.quest_coin_baselines
  WHERE user_id = v_uid;

  IF FOUND THEN
    IF v_coin_base.baseline_day = v_today_date THEN
      v_d_coins := GREATEST(0, v_d_coins - v_coin_base.day_coins);
    END IF;
    IF date_trunc('week', v_coin_base.baseline_day::TIMESTAMP)::DATE = v_week_start_date THEN
      v_w_coins := GREATEST(0, v_w_coins - v_coin_base.week_coins);
    END IF;
  END IF;

  SELECT
    COUNT(*) FILTER (WHERE uc.obtained_at >= v_eff_day_start)::INTEGER,
    COUNT(*) FILTER (WHERE uc.obtained_at >= v_eff_day_start AND r.sort_order <= 7)::INTEGER,
    COUNT(*) FILTER (WHERE uc.obtained_at >= v_eff_week_start)::INTEGER,
    COUNT(*) FILTER (WHERE uc.obtained_at >= v_eff_week_start AND r.sort_order <= 5)::INTEGER
  INTO v_d_fusions, v_d_fuse_rare_plus, v_w_fusions, v_w_fuse_thumb_plus
  FROM public.user_cards uc
  JOIN public.cards c ON c.id = uc.card_id
  JOIN public.rarities r ON r.id = c.rarity_id
  WHERE uc.user_id = v_uid
    AND (uc.original_owner_id IS NULL OR uc.original_owner_id = v_uid)
    AND uc.origin = 'fusion'
    AND uc.obtained_at >= LEAST(v_eff_day_start, v_eff_week_start);

  SELECT COALESCE(array_agg(period_key || ':' || quest_key), ARRAY[]::TEXT[])
  INTO v_claimed
  FROM public.user_quest_claims
  WHERE user_id = v_uid
    AND period_key IN (v_daily_key, v_weekly_key);

  WITH all_daily(key, title_de, title_en, progress, target, reward_coins, reward_packs) AS (
    VALUES
      ('d_packs_3', 'Öffne 3 Packs', 'Open 3 Packs', LEAST(3, v_d_packs), 3, 10, 0),
      ('d_packs_6', 'Öffne 6 Packs', 'Open 6 Packs', LEAST(6, v_d_packs), 6, 20, 0),
      ('d_packs_10', 'Öffne 10 Packs', 'Open 10 Packs', LEAST(10, v_d_packs), 10, 35, 0),
      ('d_cards_15', 'Ziehe 15 Karten', 'Pull 15 Cards', LEAST(15, v_d_cards), 15, 25, 0),
      ('d_rare_3', 'Ziehe 3 Selten+ Karten', 'Pull 3 Rare+ Cards', LEAST(3, v_d_rare_plus), 3, 20, 0),
      ('d_epic_1', 'Ziehe 1 Episch+ Karte', 'Pull 1 Epic+ Card', LEAST(1, v_d_epic_plus), 1, 25, 0),
      ('d_epic_2', 'Ziehe 2 Episch+ Karten', 'Pull 2 Epic+ Cards', LEAST(2, v_d_epic_plus), 2, 40, 0),
      ('d_holo_1', 'Ziehe 1 Holo-Karte', 'Pull 1 Holo Card', LEAST(1, v_d_holo), 1, 25, 0),
      ('d_special_1', 'Ziehe 1 Holo- oder Bommel-Karte', 'Pull 1 Holo or Bommel Card', LEAST(1, v_d_special), 1, 25, 0),
      ('d_trade_1', 'Schließe 1 Tausch ab', 'Complete 1 Trade', LEAST(1, v_d_trades), 1, 5, 0),
      ('d_trade_2', 'Schließe 2 Tausche ab', 'Complete 2 Trades', LEAST(2, v_d_trades), 2, 10, 0),
      ('d_coins_50', 'Verdiene 50 BommelCoins', 'Earn 50 BommelCoins', LEAST(50, v_d_coins), 50, 15, 0),
      ('d_coins_150', 'Verdiene 150 BommelCoins', 'Earn 150 BommelCoins', LEAST(150, v_d_coins), 150, 0, 1),
      ('d_fuse_1', 'Schmiede 1 Karte per Fusion', 'Forge 1 Card via Fusion', LEAST(1, v_d_fusions), 1, 25, 0),
      ('d_fuse_rare_1', 'Schmiede 1 Selten+ Karte per Fusion', 'Forge 1 Rare+ Card via Fusion', LEAST(1, v_d_fuse_rare_plus), 1, 40, 0)
  )
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'key', d.key,
      'period_type', 'daily',
      'title_de', d.title_de,
      'title_en', d.title_en,
      'progress', d.progress,
      'target', d.target,
      'reward_coins', GREATEST(0, COALESCE((v_reward_overrides -> d.key ->> 'coins')::INTEGER, d.reward_coins)),
      'reward_packs', GREATEST(0, COALESCE((v_reward_overrides -> d.key ->> 'packs')::INTEGER, d.reward_packs)),
      'claimed', (v_daily_key || ':' || d.key) = ANY(v_claimed)
    )
    ORDER BY array_position(v_daily_keys, d.key)
  ), '[]'::jsonb)
  INTO v_daily
  FROM all_daily d
  WHERE d.key = ANY(v_daily_keys);

  WITH all_weekly(key, title_de, title_en, progress, target, reward_coins, reward_packs) AS (
    VALUES
      ('w_packs_35', 'Öffne 35 Packs diese Woche', 'Open 35 Packs This Week', LEAST(35, v_w_packs), 35, 60, 1),
      ('w_packs_50', 'Öffne 50 Packs diese Woche', 'Open 50 Packs This Week', LEAST(50, v_w_packs), 50, 100, 1),
      ('w_rare_15', 'Ziehe 15 Selten+ Karten', 'Pull 15 Rare+ Cards', LEAST(15, v_w_rare_plus), 15, 60, 0),
      ('w_epic_5', 'Ziehe 5 Episch+ Karten', 'Pull 5 Epic+ Cards', LEAST(5, v_w_epic_plus), 5, 70, 0),
      ('w_leg_1', 'Ziehe 1 Legendär+ Karte', 'Pull 1 Legendary+ Card', LEAST(1, v_w_leg_plus), 1, 75, 0),
      ('w_myth_1', 'Ziehe 1 Mythisch+ Karte', 'Pull 1 Mythical+ Card', LEAST(1, v_w_myth_plus), 1, 100, 2),
      ('w_special_3', 'Ziehe 3 Holo- oder Bommel-Karten', 'Pull 3 Holo or Bommel Cards', LEAST(3, v_w_special), 3, 30, 1),
      ('w_coins_500', 'Verdiene 500 BommelCoins', 'Earn 500 BommelCoins This Week', LEAST(500, v_w_coins), 500, 0, 3),
      ('w_fuse_3', 'Schmiede 3 Karten per Fusion', 'Forge 3 Cards via Fusion', LEAST(3, v_w_fusions), 3, 50, 0),
      ('w_fuse_thumb_2', 'Schmiede 2 Thumbnail+ Karten per Fusion', 'Forge 2 Thumbnail+ Cards via Fusion', LEAST(2, v_w_fuse_thumb_plus), 2, 75, 1)
  )
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'key', w.key,
      'period_type', 'weekly',
      'title_de', w.title_de,
      'title_en', w.title_en,
      'progress', w.progress,
      'target', w.target,
      'reward_coins', GREATEST(0, COALESCE((v_reward_overrides -> w.key ->> 'coins')::INTEGER, w.reward_coins)),
      'reward_packs', GREATEST(0, COALESCE((v_reward_overrides -> w.key ->> 'packs')::INTEGER, w.reward_packs)),
      'claimed', (v_weekly_key || ':' || w.key) = ANY(v_claimed)
    )
    ORDER BY array_position(v_weekly_keys, w.key)
  ), '[]'::jsonb)
  INTO v_weekly
  FROM all_weekly w
  WHERE w.key = ANY(v_weekly_keys);

  SELECT COUNT(*)::INTEGER INTO v_claimable
  FROM (
    SELECT elem FROM jsonb_array_elements(v_daily) elem
    UNION ALL
    SELECT elem FROM jsonb_array_elements(v_weekly) elem
  ) q
  WHERE (q.elem ->> 'progress')::INTEGER >= (q.elem ->> 'target')::INTEGER
    AND COALESCE((q.elem ->> 'claimed')::BOOLEAN, false) = false;

  RETURN jsonb_build_object(
    'daily_key', v_daily_key,
    'weekly_key', v_weekly_key,
    'daily_resets_at', v_day_end,
    'weekly_resets_at', v_week_end,
    'claimable_count', v_claimable,
    'daily', v_daily,
    'weekly', v_weekly
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_my_quests() TO authenticated;

CREATE OR REPLACE FUNCTION public.claim_quest_reward(
  p_period_type TEXT,
  p_quest_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_quests JSONB;
  v_period_key TEXT;
  v_list JSONB;
  v_quest JSONB;
  v_coins INTEGER := 0;
  v_packs INTEGER := 0;
  v_new_coins INTEGER;
  v_new_packs INTEGER;
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  PERFORM 1 FROM public.profiles WHERE id = v_uid FOR UPDATE;

  v_quests := public.get_my_quests();
  IF p_period_type = 'daily' THEN
    v_period_key := v_quests ->> 'daily_key';
    v_list := v_quests -> 'daily';
  ELSIF p_period_type = 'weekly' THEN
    v_period_key := v_quests ->> 'weekly_key';
    v_list := v_quests -> 'weekly';
  ELSE
    RAISE EXCEPTION 'Invalid period type';
  END IF;

  SELECT elem INTO v_quest
  FROM jsonb_array_elements(v_list) elem
  WHERE elem ->> 'key' = p_quest_key
  LIMIT 1;

  IF v_quest IS NULL THEN
    RAISE EXCEPTION 'Quest not found';
  END IF;
  IF COALESCE((v_quest ->> 'claimed')::BOOLEAN, false) THEN
    RAISE EXCEPTION 'Quest reward already claimed';
  END IF;
  IF (v_quest ->> 'progress')::INTEGER < (v_quest ->> 'target')::INTEGER THEN
    RAISE EXCEPTION 'Quest is not completed yet';
  END IF;

  v_coins := COALESCE((v_quest ->> 'reward_coins')::INTEGER, 0);
  v_packs := COALESCE((v_quest ->> 'reward_packs')::INTEGER, 0);

  INSERT INTO public.user_quest_claims (user_id, period_type, period_key, quest_key)
  VALUES (v_uid, p_period_type, v_period_key, p_quest_key);

  UPDATE public.profiles
  SET bommel_coins = bommel_coins + v_coins,
      packs_stored = packs_stored + v_packs,
      updated_at = now()
  WHERE id = v_uid
  RETURNING bommel_coins, packs_stored INTO v_new_coins, v_new_packs;

  DELETE FROM public.user_quest_claims
  WHERE user_id = v_uid
    AND claimed_at < now() - INTERVAL '30 days';

  RETURN jsonb_build_object(
    'quest_key', p_quest_key,
    'reward_coins', v_coins,
    'reward_packs', v_packs,
    'new_balance', v_new_coins,
    'packs_stored', v_new_packs
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.claim_quest_reward(TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_bounties()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_exp RECORD;
  v_res JSONB := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  FOR v_exp IN
    SELECT id, poster_id, reward_coins
    FROM public.bounties
    WHERE status = 'open' AND expires_at <= now()
    FOR UPDATE SKIP LOCKED
  LOOP
    UPDATE public.bounties
    SET status = 'expired'
    WHERE id = v_exp.id AND status = 'open';

    IF FOUND AND v_exp.reward_coins > 0 THEN
      UPDATE public.profiles
      SET bommel_coins = bommel_coins + v_exp.reward_coins,
          updated_at = now()
      WHERE id = v_exp.poster_id;
    END IF;
  END LOOP;

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_res
  FROM (
    SELECT
      b.id,
      b.poster_id,
      pp.username AS poster_username,
      pp.avatar_url AS poster_avatar_url,
      pp.name_color AS poster_name_color,
      b.wanted_card_id,
      b.wanted_finish_id,
      b.reward_coins,
      b.offered_user_card_ids,
      b.offered_cards_snapshot,
      b.note,
      b.status,
      b.fulfilled_by,
      fp.username AS fulfiller_username,
      b.fulfilled_at,
      b.expires_at,
      b.created_at
    FROM public.bounties b
    JOIN public.profiles pp ON pp.id = b.poster_id AND NOT COALESCE(pp.is_invisible, false)
    LEFT JOIN public.profiles fp ON fp.id = b.fulfilled_by
    WHERE (b.status = 'open' AND b.expires_at > now())
       OR (b.status = 'fulfilled' AND b.fulfilled_at >= now() - INTERVAL '14 days')
    ORDER BY (b.status = 'open') DESC, b.created_at DESC
    LIMIT 60
  ) t;

  RETURN v_res;
END;
$$;

GRANT EXECUTE ON FUNCTION public.list_bounties() TO authenticated;

CREATE OR REPLACE FUNCTION public.create_bounty(
  p_wanted_card_id UUID,
  p_wanted_finish_id UUID DEFAULT NULL,
  p_reward_coins INTEGER DEFAULT 0,
  p_offered_user_card_ids UUID[] DEFAULT ARRAY[]::UUID[],
  p_note TEXT DEFAULT NULL,
  p_idempotency_key UUID DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_profile public.profiles%ROWTYPE;
  v_existing JSONB;
  v_clean_cards UUID[];
  v_open_count INTEGER;
  v_owned_valid INTEGER;
  v_snapshot JSONB := '[]'::jsonb;
  v_bounty_id UUID;
  v_new_balance INTEGER;
  v_response JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND OR v_profile.status <> 'approved' OR v_profile.is_permanently_banned THEN
    RAISE EXCEPTION 'Account not permitted';
  END IF;
  IF v_profile.game_banned_until IS NOT NULL AND v_profile.game_banned_until > now() THEN
    RAISE EXCEPTION 'Account is currently banned';
  END IF;
  IF v_profile.trade_banned_until IS NOT NULL AND v_profile.trade_banned_until > now() THEN
    RAISE EXCEPTION 'Account is currently trade-banned';
  END IF;

  IF p_idempotency_key IS NOT NULL THEN
    SELECT response INTO v_existing
    FROM public.idempotency_keys
    WHERE key = p_idempotency_key AND user_id = v_uid AND rpc_name = 'create_bounty';
    IF FOUND THEN
      RETURN v_existing;
    END IF;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.cards WHERE id = p_wanted_card_id AND status = 'active') THEN
    RAISE EXCEPTION 'Wanted card not found';
  END IF;
  IF p_wanted_finish_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.finish_variants WHERE id = p_wanted_finish_id AND is_active = true) THEN
    RAISE EXCEPTION 'Invalid wanted finish';
  END IF;

  SELECT COALESCE(array_agg(DISTINCT x), ARRAY[]::UUID[])
  INTO v_clean_cards
  FROM unnest(COALESCE(p_offered_user_card_ids, ARRAY[]::UUID[])) AS x
  WHERE x IS NOT NULL;

  IF COALESCE(p_reward_coins, 0) < 0 THEN
    RAISE EXCEPTION 'Invalid coin reward';
  END IF;
  IF COALESCE(p_reward_coins, 0) = 0 AND COALESCE(array_length(v_clean_cards, 1), 0) = 0 THEN
    RAISE EXCEPTION 'Offer at least some BommelCoins or a card';
  END IF;
  IF COALESCE(array_length(v_clean_cards, 1), 0) > 5 THEN
    RAISE EXCEPTION 'You can offer at most 5 cards per bounty';
  END IF;
  IF v_profile.bommel_coins < COALESCE(p_reward_coins, 0) THEN
    RAISE EXCEPTION 'Not enough BommelCoins';
  END IF;

  SELECT COUNT(*)::INTEGER INTO v_open_count
  FROM public.bounties
  WHERE poster_id = v_uid AND status = 'open' AND expires_at > now();

  IF v_open_count >= 5 THEN
    RAISE EXCEPTION 'You already have 5 active bounties';
  END IF;

  IF COALESCE(array_length(v_clean_cards, 1), 0) > 0 THEN
    SELECT COUNT(*)::INTEGER INTO v_owned_valid
    FROM public.user_cards uc
    WHERE uc.id = ANY(v_clean_cards)
      AND uc.user_id = v_uid
      AND NOT uc.is_favorite
      AND NOT COALESCE(uc.is_locked, false)
      AND NOT EXISTS (
        SELECT 1
        FROM public.trade_items ti
        JOIN public.trades tr ON tr.id = ti.trade_id
        WHERE tr.status = 'pending' AND ti.user_card_id = uc.id
      )
      AND NOT EXISTS (
        SELECT 1
        FROM public.bounties b
        WHERE b.status = 'open' AND b.expires_at > now() AND uc.id = ANY(b.offered_user_card_ids)
      );

    IF v_owned_valid <> array_length(v_clean_cards, 1) THEN
      RAISE EXCEPTION 'One or more offered cards are locked, favorited, or already in a trade/bounty';
    END IF;

    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'user_card_id', uc.id,
        'card_id', uc.card_id,
        'finish_id', uc.finish_id,
        'mint_number', uc.mint_number
      )
    ), '[]'::jsonb)
    INTO v_snapshot
    FROM public.user_cards uc
    WHERE uc.id = ANY(v_clean_cards);
  END IF;

  IF COALESCE(p_reward_coins, 0) > 0 THEN
    UPDATE public.profiles
    SET bommel_coins = bommel_coins - p_reward_coins,
        updated_at = now()
    WHERE id = v_uid
    RETURNING bommel_coins INTO v_new_balance;
  ELSE
    v_new_balance := v_profile.bommel_coins;
  END IF;

  INSERT INTO public.bounties (
    poster_id, wanted_card_id, wanted_finish_id, reward_coins,
    offered_user_card_ids, offered_cards_snapshot, note
  )
  VALUES (
    v_uid, p_wanted_card_id, p_wanted_finish_id, COALESCE(p_reward_coins, 0),
    v_clean_cards, v_snapshot, NULLIF(trim(COALESCE(p_note, '')), '')
  )
  RETURNING id INTO v_bounty_id;

  v_response := jsonb_build_object(
    'bounty_id', v_bounty_id,
    'new_balance', v_new_balance
  );

  IF p_idempotency_key IS NOT NULL THEN
    INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response)
    VALUES (p_idempotency_key, v_uid, 'create_bounty', v_response);
  END IF;

  RETURN v_response;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_bounty(UUID, UUID, INTEGER, UUID[], TEXT, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.cancel_bounty(p_bounty_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_bounty public.bounties%ROWTYPE;
  v_new_balance INTEGER;
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT * INTO v_bounty FROM public.bounties WHERE id = p_bounty_id FOR UPDATE;
  IF NOT FOUND OR v_bounty.status <> 'open' THEN
    RAISE EXCEPTION 'Bounty is no longer open';
  END IF;
  IF v_bounty.poster_id <> v_uid AND NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Not permitted to cancel this bounty';
  END IF;

  UPDATE public.bounties
  SET status = 'cancelled'
  WHERE id = p_bounty_id;

  IF v_bounty.reward_coins > 0 THEN
    UPDATE public.profiles
    SET bommel_coins = bommel_coins + v_bounty.reward_coins,
        updated_at = now()
    WHERE id = v_bounty.poster_id
    RETURNING bommel_coins INTO v_new_balance;
  ELSE
    SELECT bommel_coins INTO v_new_balance FROM public.profiles WHERE id = v_bounty.poster_id;
  END IF;

  RETURN jsonb_build_object(
    'refunded_coins', v_bounty.reward_coins,
    'new_balance', v_new_balance
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.cancel_bounty(UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.fulfill_bounty(
  p_bounty_id UUID,
  p_user_card_id UUID,
  p_idempotency_key UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_fulfiller public.profiles%ROWTYPE;
  v_bounty public.bounties%ROWTYPE;
  v_existing JSONB;
  v_uc public.user_cards%ROWTYPE;
  v_offered_count INTEGER;
  v_owned_offered INTEGER;
  v_new_balance INTEGER;
  v_response JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  SELECT response INTO v_existing
  FROM public.idempotency_keys
  WHERE key = p_idempotency_key AND user_id = v_uid AND rpc_name = 'fulfill_bounty';
  IF FOUND THEN
    RETURN v_existing;
  END IF;

  SELECT * INTO v_fulfiller FROM public.profiles WHERE id = v_uid FOR UPDATE;
  IF NOT FOUND OR v_fulfiller.status <> 'approved' OR v_fulfiller.is_permanently_banned THEN
    RAISE EXCEPTION 'Account not permitted';
  END IF;
  IF v_fulfiller.game_banned_until IS NOT NULL AND v_fulfiller.game_banned_until > now() THEN
    RAISE EXCEPTION 'Account is currently banned';
  END IF;
  IF v_fulfiller.trade_banned_until IS NOT NULL AND v_fulfiller.trade_banned_until > now() THEN
    RAISE EXCEPTION 'Account is currently trade-banned';
  END IF;

  SELECT * INTO v_bounty FROM public.bounties WHERE id = p_bounty_id FOR UPDATE;
  IF NOT FOUND OR v_bounty.status <> 'open' OR v_bounty.expires_at <= now() THEN
    RAISE EXCEPTION 'Bounty is no longer available';
  END IF;
  IF v_bounty.poster_id = v_uid THEN
    RAISE EXCEPTION 'You cannot fulfill your own bounty';
  END IF;
  IF public.is_blocked_between(v_uid, v_bounty.poster_id) THEN
    RAISE EXCEPTION 'Cannot trade with a blocked user';
  END IF;

  SELECT * INTO v_uc FROM public.user_cards WHERE id = p_user_card_id AND user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Card copy not found in your collection';
  END IF;
  IF v_uc.card_id <> v_bounty.wanted_card_id THEN
    RAISE EXCEPTION 'Card does not match the wanted card';
  END IF;
  IF v_bounty.wanted_finish_id IS NOT NULL AND v_uc.finish_id <> v_bounty.wanted_finish_id THEN
    RAISE EXCEPTION 'Card finish does not match the bounty requirement';
  END IF;
  IF EXISTS (
    SELECT 1
    FROM public.trade_items ti
    JOIN public.trades tr ON tr.id = ti.trade_id
    WHERE tr.status = 'pending' AND ti.user_card_id = v_uc.id
  ) THEN
    RAISE EXCEPTION 'This card is currently in a pending trade';
  END IF;

  v_offered_count := COALESCE(array_length(v_bounty.offered_user_card_ids, 1), 0);
  IF v_offered_count > 0 THEN
    SELECT COUNT(*)::INTEGER INTO v_owned_offered
    FROM public.user_cards
    WHERE id = ANY(v_bounty.offered_user_card_ids)
      AND user_id = v_bounty.poster_id;

    IF v_owned_offered <> v_offered_count THEN
      UPDATE public.bounties SET status = 'cancelled' WHERE id = p_bounty_id;
      IF v_bounty.reward_coins > 0 THEN
        UPDATE public.profiles SET bommel_coins = bommel_coins + v_bounty.reward_coins WHERE id = v_bounty.poster_id;
      END IF;
      RAISE EXCEPTION 'Offered bounty cards are no longer available; bounty has been cancelled';
    END IF;
  END IF;

  PERFORM set_config('bommel.bounty_transfer', '1', true);

  UPDATE public.user_cards
  SET user_id = v_bounty.poster_id,
      is_traded = true,
      is_favorite = false,
      is_locked = false,
      obtained_at = now()
  WHERE id = v_uc.id;

  IF v_offered_count > 0 THEN
    UPDATE public.user_cards
    SET user_id = v_uid,
        is_traded = true,
        is_favorite = false,
        is_locked = false,
        obtained_at = now()
    WHERE id = ANY(v_bounty.offered_user_card_ids);
  END IF;

  IF v_bounty.reward_coins > 0 THEN
    UPDATE public.profiles
    SET bommel_coins = bommel_coins + v_bounty.reward_coins,
        updated_at = now()
    WHERE id = v_uid
    RETURNING bommel_coins INTO v_new_balance;
  ELSE
    v_new_balance := v_fulfiller.bommel_coins;
  END IF;

  UPDATE public.bounties
  SET status = 'fulfilled',
      fulfilled_by = v_uid,
      fulfilled_at = now()
  WHERE id = p_bounty_id;

  INSERT INTO public.notifications (user_id, type, title_key, payload)
  VALUES (
    v_bounty.poster_id,
    'bounty_fulfilled',
    'notifications.bountyFulfilled',
    jsonb_build_object(
      'bounty_id', v_bounty.id,
      'card_id', v_bounty.wanted_card_id,
      'by_user_id', v_uid,
      'by_username', v_fulfiller.username
    )
  );

  PERFORM public.recalculate_user_stats(v_uid);
  PERFORM public.recalculate_user_stats(v_bounty.poster_id);
  PERFORM public.evaluate_user_badges(v_uid);
  PERFORM public.evaluate_user_badges(v_bounty.poster_id);

  v_response := jsonb_build_object(
    'bounty_id', v_bounty.id,
    'coins_received', v_bounty.reward_coins,
    'cards_received', v_offered_count,
    'new_balance', v_new_balance
  );

  INSERT INTO public.idempotency_keys (key, user_id, rpc_name, response)
  VALUES (p_idempotency_key, v_uid, 'fulfill_bounty', v_response);

  RETURN v_response;
END;
$$;

GRANT EXECUTE ON FUNCTION public.fulfill_bounty(UUID, UUID, UUID) TO authenticated;

DELETE FROM public.pack_history
WHERE created_at < now() - INTERVAL '14 days'
  AND id NOT IN (
    SELECT id
    FROM (
      SELECT id, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at DESC, id DESC) AS rn
      FROM public.pack_history
    ) ranked
    WHERE ranked.rn <= 3
  );

CREATE OR REPLACE FUNCTION public.admin_get_quest_rewards()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_overrides JSONB := '{}'::jsonb;
  v_rows JSONB := '[]'::jsonb;
BEGIN
  IF NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  SELECT COALESCE(reward_overrides, '{}'::jsonb)
  INTO v_overrides
  FROM public.quest_config
  WHERE id = 1;

  WITH quest_defs(sort_idx, period_type, key, title_de, title_en, default_coins, default_packs) AS (
    VALUES
      (1, 'daily', 'd_packs_3', 'Öffne 3 Packs', 'Open 3 Packs', 10, 0),
      (2, 'daily', 'd_packs_6', 'Öffne 6 Packs', 'Open 6 Packs', 20, 0),
      (3, 'daily', 'd_packs_10', 'Öffne 10 Packs', 'Open 10 Packs', 35, 0),
      (4, 'daily', 'd_cards_15', 'Ziehe 15 Karten', 'Pull 15 Cards', 25, 0),
      (5, 'daily', 'd_rare_3', 'Ziehe 3 Selten+ Karten', 'Pull 3 Rare+ Cards', 20, 0),
      (6, 'daily', 'd_epic_1', 'Ziehe 1 Episch+ Karte', 'Pull 1 Epic+ Card', 25, 0),
      (7, 'daily', 'd_epic_2', 'Ziehe 2 Episch+ Karten', 'Pull 2 Epic+ Cards', 40, 0),
      (8, 'daily', 'd_holo_1', 'Ziehe 1 Holo-Karte', 'Pull 1 Holo Card', 25, 0),
      (9, 'daily', 'd_special_1', 'Ziehe 1 Holo- oder Bommel-Karte', 'Pull 1 Holo or Bommel Card', 25, 0),
      (10, 'daily', 'd_trade_1', 'Schließe 1 Tausch ab', 'Complete 1 Trade', 5, 0),
      (11, 'daily', 'd_trade_2', 'Schließe 2 Tausche ab', 'Complete 2 Trades', 10, 0),
      (12, 'daily', 'd_coins_50', 'Verdiene 50 BommelCoins', 'Earn 50 BommelCoins', 15, 0),
      (13, 'daily', 'd_coins_150', 'Verdiene 150 BommelCoins', 'Earn 150 BommelCoins', 0, 1),
      (14, 'daily', 'd_fuse_1', 'Schmiede 1 Karte per Fusion', 'Forge 1 Card via Fusion', 25, 0),
      (15, 'daily', 'd_fuse_rare_1', 'Schmiede 1 Selten+ Karte per Fusion', 'Forge 1 Rare+ Card via Fusion', 40, 0),
      (16, 'weekly', 'w_packs_35', 'Öffne 35 Packs diese Woche', 'Open 35 Packs This Week', 60, 1),
      (17, 'weekly', 'w_packs_50', 'Öffne 50 Packs diese Woche', 'Open 50 Packs This Week', 100, 1),
      (18, 'weekly', 'w_rare_15', 'Ziehe 15 Selten+ Karten', 'Pull 15 Rare+ Cards', 60, 0),
      (19, 'weekly', 'w_epic_5', 'Ziehe 5 Episch+ Karten', 'Pull 5 Epic+ Cards', 70, 0),
      (20, 'weekly', 'w_leg_1', 'Ziehe 1 Legendär+ Karte', 'Pull 1 Legendary+ Card', 75, 0),
      (21, 'weekly', 'w_myth_1', 'Ziehe 1 Mythisch+ Karte', 'Pull 1 Mythical+ Card', 100, 2),
      (22, 'weekly', 'w_special_3', 'Ziehe 3 Holo- oder Bommel-Karten', 'Pull 3 Holo or Bommel Cards', 30, 1),
      (23, 'weekly', 'w_coins_500', 'Verdiene 500 BommelCoins', 'Earn 500 BommelCoins This Week', 0, 3),
      (24, 'weekly', 'w_fuse_3', 'Schmiede 3 Karten per Fusion', 'Forge 3 Cards via Fusion', 50, 0),
      (25, 'weekly', 'w_fuse_thumb_2', 'Schmiede 2 Thumbnail+ Karten per Fusion', 'Forge 2 Thumbnail+ Cards via Fusion', 75, 1)
  )
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'key', q.key,
      'period_type', q.period_type,
      'title_de', q.title_de,
      'title_en', q.title_en,
      'default_coins', q.default_coins,
      'default_packs', q.default_packs,
      'reward_coins', GREATEST(0, COALESCE((v_overrides -> q.key ->> 'coins')::INTEGER, q.default_coins)),
      'reward_packs', GREATEST(0, COALESCE((v_overrides -> q.key ->> 'packs')::INTEGER, q.default_packs))
    )
    ORDER BY q.sort_idx
  ), '[]'::jsonb)
  INTO v_rows
  FROM quest_defs q;

  RETURN v_rows;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_get_quest_rewards() TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_save_quest_rewards(p_overrides JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_clean JSONB := '{}'::jsonb;
  v_key TEXT;
  v_val JSONB;
  v_coins INTEGER;
  v_packs INTEGER;
BEGIN
  IF NOT public.is_admin_user() THEN
    RAISE EXCEPTION 'Forbidden';
  END IF;

  IF p_overrides IS NOT NULL AND jsonb_typeof(p_overrides) = 'object' THEN
    FOR v_key, v_val IN SELECT key, value FROM jsonb_each(p_overrides)
    LOOP
      IF v_key ~ '^(d|w)_[a-z0-9_]+$' AND jsonb_typeof(v_val) = 'object' THEN
        v_coins := LEAST(100000, GREATEST(0, COALESCE((v_val ->> 'coins')::INTEGER, 0)));
        v_packs := LEAST(100, GREATEST(0, COALESCE((v_val ->> 'packs')::INTEGER, 0)));
        v_clean := v_clean || jsonb_build_object(
          v_key,
          jsonb_build_object('coins', v_coins, 'packs', v_packs)
        );
      END IF;
    END LOOP;
  END IF;

  INSERT INTO public.quest_config (id, started_at, reward_overrides, updated_at)
  VALUES (1, now(), v_clean, now())
  ON CONFLICT (id) DO UPDATE
  SET reward_overrides = EXCLUDED.reward_overrides,
      updated_at = now();

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (v_uid, 'update_quest_rewards', 'quest_config', NULL, jsonb_build_object('overrides', v_clean));

  RETURN public.admin_get_quest_rewards();
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_save_quest_rewards(JSONB) TO authenticated;
