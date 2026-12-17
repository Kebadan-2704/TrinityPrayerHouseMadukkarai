-- =============================================================================
-- Trinity Prayer House Madukkarai — Consolidated Security, Indexes & Rate Limits
-- Idempotent — safe to paste and run once in Supabase SQL Editor.
-- =============================================================================

-- ── 0. Drop Legacy Unused Tables ─────────────────────────────────────────────
DROP TABLE IF EXISTS public.prayer_requests CASCADE;
DROP TABLE IF EXISTS public.newsletter_subscribers CASCADE;

-- ── 1. Core Application Tables ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  endpoint text UNIQUE NOT NULL,
  p256dh text NOT NULL,
  auth text NOT NULL,
  created_at timestamptz DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.contact_submissions (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  first_name text NOT NULL,
  last_name text,
  email text NOT NULL,
  phone text,
  subject text DEFAULT 'General Enquiry',
  message text NOT NULL,
  status text DEFAULT 'new' CHECK (status IN ('new','read','replied','closed')),
  created_at timestamptz DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ── 2. Server-Only Security Audit & Rate-Limit Tables ────────────────────────
CREATE TABLE IF NOT EXISTS public.security_events (
  id bigserial PRIMARY KEY,
  event_type text NOT NULL,
  ip_hash text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.rate_limits (
  key text PRIMARY KEY,
  count int NOT NULL DEFAULT 0,
  window_start timestamptz DEFAULT timezone('utc'::text, now()) NOT NULL
);

-- ── 3. Storage-Level Length & Format CHECK Constraints ───────────────────────
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'push_endpoint_https') THEN
    ALTER TABLE public.push_subscriptions
      ADD CONSTRAINT push_endpoint_https CHECK (endpoint LIKE 'https://%' AND char_length(endpoint) <= 2048);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'push_keys_len') THEN
    ALTER TABLE public.push_subscriptions
      ADD CONSTRAINT push_keys_len CHECK (char_length(p256dh) BETWEEN 16 AND 256 AND char_length(auth) BETWEEN 16 AND 128);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contact_first_name_len') THEN
    ALTER TABLE public.contact_submissions
      ADD CONSTRAINT contact_first_name_len CHECK (char_length(first_name) BETWEEN 1 AND 80);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contact_last_name_len') THEN
    ALTER TABLE public.contact_submissions
      ADD CONSTRAINT contact_last_name_len CHECK (last_name IS NULL OR char_length(last_name) <= 80);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contact_email_len') THEN
    ALTER TABLE public.contact_submissions
      ADD CONSTRAINT contact_email_len CHECK (char_length(email) BETWEEN 3 AND 254);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contact_phone_len') THEN
    ALTER TABLE public.contact_submissions
      ADD CONSTRAINT contact_phone_len CHECK (phone IS NULL OR char_length(phone) <= 24);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contact_subject_len') THEN
    ALTER TABLE public.contact_submissions
      ADD CONSTRAINT contact_subject_len CHECK (subject IS NULL OR char_length(subject) <= 120);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contact_message_len') THEN
    ALTER TABLE public.contact_submissions
      ADD CONSTRAINT contact_message_len CHECK (char_length(message) BETWEEN 1 AND 3000);
  END IF;
END $$;

-- ── 4. Performance & Lookup Indexes ──────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_contact_email               ON public.contact_submissions(email);
CREATE INDEX IF NOT EXISTS idx_contact_status_created      ON public.contact_submissions(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_contact_created_at          ON public.contact_submissions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_push_created_at             ON public.push_subscriptions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rate_limits_window          ON public.rate_limits(window_start);
CREATE INDEX IF NOT EXISTS idx_security_events_created     ON public.security_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_events_type_created ON public.security_events(event_type, created_at DESC);

-- ── 5. Audit Retention Pruning & Atomic Rate-Limit RPCs ──────────────────────
CREATE OR REPLACE FUNCTION public.prune_security_events(p_retention_days int DEFAULT 90)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_deleted int := 0;
BEGIN
  DELETE FROM public.security_events
  WHERE created_at < now() - make_interval(days => greatest(7, p_retention_days));
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.prune_security_events(int) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prune_security_events(int) TO service_role;

CREATE OR REPLACE FUNCTION public.prune_rate_limits(p_max_age_hours int DEFAULT 2)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_deleted int := 0;
BEGIN
  DELETE FROM public.rate_limits
  WHERE window_start < now() - make_interval(hours => greatest(1, p_max_age_hours));
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$$;

REVOKE ALL ON FUNCTION public.prune_rate_limits(int) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prune_rate_limits(int) TO service_role;

CREATE OR REPLACE FUNCTION public.consume_rate_limit(
  p_key text,
  p_max int,
  p_window_seconds int
)
RETURNS TABLE(allowed boolean, remaining int, retry_after_seconds int)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_now timestamptz := now();
  v_window int := greatest(1, p_window_seconds);
  v_row public.rate_limits%rowtype;
  v_elapsed int;
BEGIN
  IF random() < 0.05 THEN
    DELETE FROM public.rate_limits
    WHERE window_start < v_now - interval '2 hours';
  END IF;

  INSERT INTO public.rate_limits (key, count, window_start)
  VALUES (p_key, 1, v_now)
  ON CONFLICT (key) DO UPDATE
    SET
      count = CASE
        WHEN extract(epoch FROM (v_now - rate_limits.window_start)) >= v_window THEN 1
        ELSE least(rate_limits.count + 1, 2000000000)
      END,
      window_start = CASE
        WHEN extract(epoch FROM (v_now - rate_limits.window_start)) >= v_window THEN v_now
        ELSE rate_limits.window_start
      END
  RETURNING * INTO v_row;

  v_elapsed := greatest(0, floor(extract(epoch FROM (v_now - v_row.window_start)))::int);

  IF v_row.count > p_max THEN
    RETURN QUERY SELECT false, 0, greatest(1, v_window - v_elapsed);
  ELSE
    RETURN QUERY SELECT true, greatest(0, p_max - v_row.count), 0;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_rate_limit(text, int, int) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_rate_limit(text, int, int) TO service_role;

CREATE OR REPLACE FUNCTION public.consume_rate_limits(p_checks jsonb)
RETURNS TABLE(key text, allowed boolean, remaining int, retry_after_seconds int)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_item jsonb;
  v_key text;
  v_max int;
  v_win int;
  v_res record;
BEGIN
  FOR v_item IN SELECT value FROM jsonb_array_elements(coalesce(p_checks, '[]'::jsonb))
  LOOP
    v_key := v_item->>'key';
    v_max := (v_item->>'max')::int;
    v_win := (v_item->>'window_seconds')::int;

    SELECT * INTO v_res FROM public.consume_rate_limit(v_key, v_max, v_win);
    key := v_key;
    allowed := v_res.allowed;
    remaining := v_res.remaining;
    retry_after_seconds := v_res.retry_after_seconds;
    RETURN NEXT;

    IF NOT v_res.allowed THEN
      EXIT;
    END IF;
  END LOOP;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_rate_limits(jsonb) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_rate_limits(jsonb) TO service_role;

-- ── 6. Full Zero-Anon RLS & Privilege Lockdown (Server BFF via service_role) ─
ALTER TABLE public.push_subscriptions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_events     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limits         ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anonymous inserts to push_subscriptions" ON public.push_subscriptions;
DROP POLICY IF EXISTS "Deny anonymous reads from push_subscriptions" ON public.push_subscriptions;
DROP POLICY IF EXISTS "Allow service role full access to push_subscriptions" ON public.push_subscriptions;

DROP POLICY IF EXISTS "Allow anonymous inserts to contact_submissions" ON public.contact_submissions;
DROP POLICY IF EXISTS "Deny anonymous reads from contact_submissions" ON public.contact_submissions;
DROP POLICY IF EXISTS "Allow service role full access to contact_submissions" ON public.contact_submissions;

REVOKE ALL ON public.push_subscriptions  FROM public, anon, authenticated;
REVOKE ALL ON public.contact_submissions FROM public, anon, authenticated;
REVOKE ALL ON public.security_events     FROM public, anon, authenticated;
REVOKE ALL ON public.rate_limits         FROM public, anon, authenticated;
