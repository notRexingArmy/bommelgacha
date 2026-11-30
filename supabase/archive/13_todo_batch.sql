ALTER TABLE public.card_requests
  ADD COLUMN IF NOT EXISTS requester_dismissed_at TIMESTAMPTZ;

CREATE OR REPLACE FUNCTION public.dismiss_my_card_request(p_request_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  UPDATE public.card_requests
  SET requester_dismissed_at = now()
  WHERE id = p_request_id
    AND requester_id = v_uid
    AND status IN ('approved', 'rejected')
    AND requester_dismissed_at IS NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.dismiss_all_my_reviewed_card_requests()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := (SELECT auth.uid());
  v_count INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  UPDATE public.card_requests
  SET requester_dismissed_at = now()
  WHERE requester_id = v_uid
    AND status IN ('approved', 'rejected')
    AND requester_dismissed_at IS NULL;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;
