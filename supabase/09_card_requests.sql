DO $$
DECLARE
  v_constraint TEXT;
BEGIN
  SELECT conname INTO v_constraint
  FROM pg_constraint
  WHERE conrelid = 'public.profiles'::regclass
    AND contype = 'c'
    AND pg_get_constraintdef(oid) LIKE '%role%admin%';

  IF v_constraint IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', v_constraint);
  END IF;
END $$;

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_role_check CHECK (role IN ('user', 'helper', 'admin'));

CREATE OR REPLACE FUNCTION public.is_helper_or_admin()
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
      AND role IN ('admin', 'helper')
      AND is_permanently_banned = false
      AND (game_banned_until IS NULL OR game_banned_until <= now())
  );
$$;

CREATE OR REPLACE FUNCTION public.assert_helper_or_admin()
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL OR NOT public.is_helper_or_admin() THEN
    RAISE EXCEPTION 'Helper or admin privileges required';
  END IF;
  RETURN v_uid;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_set_user_role(
  p_target_user_id UUID,
  p_role TEXT
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_admin UUID := public.assert_admin();
  v_existing_role TEXT;
BEGIN
  IF p_role NOT IN ('user', 'helper') THEN
    RAISE EXCEPTION 'Invalid role. Allowed values: user, helper';
  END IF;

  SELECT role INTO v_existing_role
  FROM public.profiles
  WHERE id = p_target_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'User not found';
  END IF;

  IF v_existing_role = 'admin' THEN
    RAISE EXCEPTION 'Cannot change role of an admin account';
  END IF;

  UPDATE public.profiles
  SET role = p_role,
      updated_at = now()
  WHERE id = p_target_user_id;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    v_admin,
    'user_role_updated',
    'profile',
    p_target_user_id,
    jsonb_build_object('previous_role', v_existing_role, 'new_role', p_role)
  );
END;
$$;

CREATE TABLE IF NOT EXISTS public.card_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  suggested_rarity_id UUID NOT NULL REFERENCES public.rarities(id) ON DELETE RESTRICT,
  source_label TEXT,
  description TEXT,
  image_path TEXT NOT NULL,
  image_hash TEXT NOT NULL DEFAULT '',
  image_dhash TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_by_username TEXT,
  reviewed_by_role TEXT,
  reviewed_at TIMESTAMPTZ,
  review_note TEXT,
  accepted_card_id UUID REFERENCES public.cards(id) ON DELETE SET NULL,
  accepted_card_name TEXT,
  accepted_card_rank INTEGER,
  accepted_rarity_id UUID REFERENCES public.rarities(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_card_requests_status_created ON public.card_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_card_requests_requester ON public.card_requests(requester_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_card_requests_reviewed ON public.card_requests(status, reviewed_at DESC);

ALTER TABLE public.card_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS card_requests_read ON public.card_requests;
CREATE POLICY card_requests_read ON public.card_requests
  FOR SELECT TO authenticated
  USING (
    requester_id = (SELECT auth.uid())
    OR public.is_helper_or_admin()
  );

DROP POLICY IF EXISTS card_images_admin_insert ON storage.objects;
CREATE POLICY card_images_admin_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'card-images'
    AND (
      public.is_helper_or_admin()
      OR (
        public.is_approved_user()
        AND (storage.foldername(name))[1] = 'card-requests'
        AND (storage.foldername(name))[2] = (SELECT auth.uid())::TEXT
      )
    )
  );

DROP POLICY IF EXISTS card_images_admin_delete ON storage.objects;
CREATE POLICY card_images_admin_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'card-images'
    AND public.is_helper_or_admin()
  );

CREATE OR REPLACE FUNCTION public.submit_card_request(
  p_name TEXT,
  p_suggested_rarity_id UUID,
  p_source_label TEXT,
  p_description TEXT,
  p_image_path TEXT,
  p_image_hash TEXT,
  p_image_dhash TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_clean_name TEXT := trim(COALESCE(p_name, ''));
  v_pending_count INTEGER;
  v_request_id UUID;
BEGIN
  IF v_uid IS NULL OR NOT public.is_approved_user() THEN
    RAISE EXCEPTION 'Approved account required';
  END IF;

  IF char_length(v_clean_name) < 1 OR char_length(v_clean_name) > 80 THEN
    RAISE EXCEPTION 'Card name must be between 1 and 80 characters';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.rarities WHERE id = p_suggested_rarity_id AND is_active = true) THEN
    RAISE EXCEPTION 'Selected rarity is not valid';
  END IF;

  IF p_image_path IS NULL OR p_image_path NOT LIKE ('card-requests/' || v_uid::TEXT || '/%') THEN
    RAISE EXCEPTION 'Invalid request image path';
  END IF;

  SELECT COUNT(*) INTO v_pending_count
  FROM public.card_requests
  WHERE requester_id = v_uid AND status = 'pending';

  IF v_pending_count >= 10 THEN
    RAISE EXCEPTION 'You already have 10 pending card requests. Wait for review before submitting more.';
  END IF;

  INSERT INTO public.card_requests (
    requester_id,
    name,
    suggested_rarity_id,
    source_label,
    description,
    image_path,
    image_hash,
    image_dhash,
    status
  )
  VALUES (
    v_uid,
    v_clean_name,
    p_suggested_rarity_id,
    NULLIF(trim(COALESCE(p_source_label, '')), ''),
    NULLIF(trim(COALESCE(p_description, '')), ''),
    p_image_path,
    COALESCE(trim(p_image_hash), ''),
    NULLIF(trim(COALESCE(p_image_dhash, '')), ''),
    'pending'
  )
  RETURNING id INTO v_request_id;

  RETURN v_request_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.review_accept_card_request(
  p_request_id UUID,
  p_name TEXT,
  p_rarity_id UUID,
  p_rank INTEGER DEFAULT NULL,
  p_source_label TEXT DEFAULT NULL,
  p_description TEXT DEFAULT NULL,
  p_image_path TEXT DEFAULT NULL,
  p_image_hash TEXT DEFAULT NULL,
  p_image_dhash TEXT DEFAULT NULL,
  p_custom_border_color TEXT DEFAULT NULL,
  p_custom_style JSONB DEFAULT NULL,
  p_review_note TEXT DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reviewer UUID := public.assert_helper_or_admin();
  v_reviewer_name TEXT;
  v_reviewer_role TEXT;
  v_req public.card_requests%ROWTYPE;
  v_clean_name TEXT := trim(COALESCE(p_name, ''));
  v_final_image_path TEXT;
  v_final_image_hash TEXT;
  v_final_dhash TEXT;
  v_target_rank INTEGER;
  v_card_id UUID;
  v_meta JSONB := '{}'::jsonb;
  v_accepted_at TIMESTAMPTZ := now();
BEGIN
  SELECT username, role INTO v_reviewer_name, v_reviewer_role
  FROM public.profiles
  WHERE id = v_reviewer;

  SELECT * INTO v_req
  FROM public.card_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Card request not found';
  END IF;

  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Card request has already been reviewed';
  END IF;

  IF char_length(v_clean_name) < 1 OR char_length(v_clean_name) > 80 THEN
    RAISE EXCEPTION 'Card name must be between 1 and 80 characters';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.rarities WHERE id = p_rarity_id) THEN
    RAISE EXCEPTION 'Selected rarity does not exist';
  END IF;

  IF p_rank IS NULL OR p_rank < 1 THEN
    SELECT COALESCE(MAX(rank), 0) + 1 INTO v_target_rank FROM public.cards WHERE status = 'active';
  ELSE
    v_target_rank := p_rank;
  END IF;

  v_final_image_path := COALESCE(NULLIF(trim(COALESCE(p_image_path, '')), ''), v_req.image_path);
  v_final_image_hash := COALESCE(NULLIF(trim(COALESCE(p_image_hash, '')), ''), v_req.image_hash);
  v_final_dhash := COALESCE(NULLIF(trim(COALESCE(p_image_dhash, '')), ''), v_req.image_dhash);

  IF v_final_dhash IS NOT NULL THEN
    v_meta := v_meta || jsonb_build_object('image_dhash', v_final_dhash);
  END IF;
  IF p_custom_style IS NOT NULL AND p_custom_style <> '{}'::jsonb THEN
    v_meta := v_meta || jsonb_build_object('custom_style', p_custom_style);
  END IF;
  v_meta := v_meta || jsonb_build_object(
    'requested_by', v_req.requester_id,
    'accepted_by', v_reviewer,
    'accepted_by_username', v_reviewer_name,
    'accepted_by_role', v_reviewer_role,
    'accepted_at', v_accepted_at
  );

  UPDATE public.cards
  SET rank = rank + 1, updated_at = v_accepted_at
  WHERE status = 'active' AND rank >= v_target_rank;

  INSERT INTO public.cards (
    rank,
    name,
    rarity_id,
    source_user_id,
    source_label,
    description,
    image_path,
    image_hash,
    custom_border_color,
    is_hidden,
    status,
    metadata
  )
  VALUES (
    v_target_rank,
    v_clean_name,
    p_rarity_id,
    v_req.requester_id,
    NULLIF(trim(COALESCE(p_source_label, '')), ''),
    NULLIF(trim(COALESCE(p_description, '')), ''),
    v_final_image_path,
    v_final_image_hash,
    NULLIF(trim(COALESCE(p_custom_border_color, '')), ''),
    false,
    'active',
    v_meta
  )
  RETURNING id INTO v_card_id;

  UPDATE public.card_requests
  SET status = 'approved',
      reviewed_by = v_reviewer,
      reviewed_by_username = v_reviewer_name,
      reviewed_by_role = v_reviewer_role,
      reviewed_at = v_accepted_at,
      review_note = NULLIF(trim(COALESCE(p_review_note, '')), ''),
      accepted_card_id = v_card_id,
      accepted_card_name = v_clean_name,
      accepted_card_rank = v_target_rank,
      accepted_rarity_id = p_rarity_id,
      updated_at = v_accepted_at
  WHERE id = p_request_id;

  PERFORM public.bump_catalog_version();

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    v_reviewer,
    'card_request_accepted',
    'card_request',
    p_request_id,
    jsonb_build_object(
      'card_id', v_card_id,
      'card_name', v_clean_name,
      'rank', v_target_rank,
      'rarity_id', p_rarity_id,
      'requester_id', v_req.requester_id,
      'accepted_by_username', v_reviewer_name,
      'accepted_by_role', v_reviewer_role,
      'accepted_at', v_accepted_at
    )
  );

  INSERT INTO public.notifications (user_id, type, title_key, payload)
  VALUES (
    v_req.requester_id,
    'system',
    'notifications.cardRequestAccepted',
    jsonb_build_object(
      'cardName', v_clean_name,
      'rank', v_target_rank,
      'reviewer', v_reviewer_name
    )
  );

  RETURN v_card_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.review_reject_card_request(
  p_request_id UUID,
  p_review_note TEXT DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reviewer UUID := public.assert_helper_or_admin();
  v_reviewer_name TEXT;
  v_reviewer_role TEXT;
  v_req public.card_requests%ROWTYPE;
  v_rejected_at TIMESTAMPTZ := now();
BEGIN
  SELECT username, role INTO v_reviewer_name, v_reviewer_role
  FROM public.profiles
  WHERE id = v_reviewer;

  SELECT * INTO v_req
  FROM public.card_requests
  WHERE id = p_request_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Card request not found';
  END IF;

  IF v_req.status <> 'pending' THEN
    RAISE EXCEPTION 'Card request has already been reviewed';
  END IF;

  UPDATE public.card_requests
  SET status = 'rejected',
      reviewed_by = v_reviewer,
      reviewed_by_username = v_reviewer_name,
      reviewed_by_role = v_reviewer_role,
      reviewed_at = v_rejected_at,
      review_note = NULLIF(trim(COALESCE(p_review_note, '')), ''),
      updated_at = v_rejected_at
  WHERE id = p_request_id;

  INSERT INTO public.admin_audit_logs (admin_id, action, target_type, target_id, details)
  VALUES (
    v_reviewer,
    'card_request_rejected',
    'card_request',
    p_request_id,
    jsonb_build_object(
      'requested_name', v_req.name,
      'requester_id', v_req.requester_id,
      'rejected_by_username', v_reviewer_name,
      'rejected_by_role', v_reviewer_role,
      'review_note', NULLIF(trim(COALESCE(p_review_note, '')), '')
    )
  );

  INSERT INTO public.notifications (user_id, type, title_key, payload)
  VALUES (
    v_req.requester_id,
    'system',
    'notifications.cardRequestRejected',
    jsonb_build_object(
      'cardName', v_req.name,
      'reviewer', v_reviewer_name
    )
  );

  RETURN v_req.image_path;
END;
$$;

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.card_requests; EXCEPTION WHEN duplicate_object THEN NULL; END $$;
