-- =============================================================================
-- Trinity Prayer House Madukkarai — Consolidated Security, Indexes & Rate Limits
-- Idempotent — safe to paste and run once in Supabase SQL Editor.
-- =============================================================================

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

CREATE TABLE IF NOT EXISTS public.prayer_requests (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  phone text,
  prayer_need text NOT NULL,
  status text DEFAULT 'new' CHECK (status IN ('new','praying','answered','closed')),
  created_at timestamptz DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  email text UNIQUE NOT NULL,
  name text,
  source text DEFAULT 'website',
  subscribed_at timestamptz DEFAULT timezone('utc'::text, now()) NOT NULL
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
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contact_first_name_len') THEN
    ALTER TABLE public.contact_submissions
      ADD CONSTRAINT contact_first_name_len CHECK (char_length(first_name) BETWEEN 1 AND 80);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contact_email_len') THEN
    ALTER TABLE public.contact_submissions
      ADD CONSTRAINT contact_email_len CHECK (char_length(email) BETWEEN 3 AND 254);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'contact_message_len') THEN
    ALTER TABLE public.contact_submissions
      ADD CONSTRAINT contact_message_len CHECK (char_length(message) BETWEEN 1 AND 3000);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'prayer_need_len') THEN
    ALTER TABLE public.prayer_requests
      ADD CONSTRAINT prayer_need_len CHECK (char_length(prayer_need) BETWEEN 1 AND 3000);
  END IF;
END $$;

-- ── 4. Performance & Lookup Indexes ──────────────────────────────────────────
CREATE INDEX IF NOT EXISTS idx_contact_email           ON public.contact_submissions(email);
CREATE INDEX IF NOT EXISTS idx_contact_status_created  ON public.contact_submissions(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_contact_created_at      ON public.contact_submissions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_prayer_status_created   ON public.prayer_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_prayer_created_at       ON public.prayer_requests(created_at DESC);
DROP INDEX IF EXISTS public.idx_newsletter_email;
CREATE INDEX IF NOT EXISTS idx_newsletter_subscribed   ON public.newsletter_subscribers(subscribed_at DESC);
CREATE INDEX IF NOT EXISTS idx_push_created_at         ON public.push_subscriptions(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_rate_limits_window      ON public.rate_limits(window_start);
CREATE INDEX IF NOT EXISTS idx_security_events_created ON public.security_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_security_events_type_created ON public.security_events(event_type, created_at DESC);

-- ── 5. Audit Retention Pruning & Atomic Rate-Limit RPC ───────────────────────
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
        WHEN extract(epoch FROM (v_now - rate_limits.window_start)) >= p_window_seconds THEN 1
        ELSE rate_limits.count + 1
      END,
      window_start = CASE
        WHEN extract(epoch FROM (v_now - rate_limits.window_start)) >= p_window_seconds THEN v_now
        ELSE rate_limits.window_start
      END
  RETURNING * INTO v_row;

  v_elapsed := greatest(0, floor(extract(epoch FROM (v_now - v_row.window_start)))::int);

  IF v_row.count > p_max THEN
    RETURN QUERY SELECT false, 0, greatest(1, p_window_seconds - v_elapsed);
  ELSE
    RETURN QUERY SELECT true, greatest(0, p_max - v_row.count), 0;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.consume_rate_limit(text, int, int) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_rate_limit(text, int, int) TO service_role;

-- ── 6. Full Zero-Anon RLS & Privilege Lockdown (Server BFF via service_role) ─
ALTER TABLE public.push_subscriptions    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_submissions   ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.prayer_requests       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_events       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rate_limits           ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow anonymous inserts to push_subscriptions" ON public.push_subscriptions;
DROP POLICY IF EXISTS "Deny anonymous reads from push_subscriptions" ON public.push_subscriptions;
DROP POLICY IF EXISTS "Allow service role full access to push_subscriptions" ON public.push_subscriptions;

DROP POLICY IF EXISTS "Allow anonymous inserts to contact_submissions" ON public.contact_submissions;
DROP POLICY IF EXISTS "Deny anonymous reads from contact_submissions" ON public.contact_submissions;
DROP POLICY IF EXISTS "Allow service role full access to contact_submissions" ON public.contact_submissions;

DROP POLICY IF EXISTS "Allow anonymous inserts to prayer_requests" ON public.prayer_requests;
DROP POLICY IF EXISTS "Deny anonymous reads from prayer_requests" ON public.prayer_requests;
DROP POLICY IF EXISTS "Allow service role full access to prayer_requests" ON public.prayer_requests;

DROP POLICY IF EXISTS "Allow anonymous inserts to newsletter_subscribers" ON public.newsletter_subscribers;
DROP POLICY IF EXISTS "Deny anonymous reads from newsletter_subscribers" ON public.newsletter_subscribers;
DROP POLICY IF EXISTS "Allow service role full access to newsletter_subscribers" ON public.newsletter_subscribers;

REVOKE ALL ON public.push_subscriptions     FROM public, anon, authenticated;
REVOKE ALL ON public.contact_submissions    FROM public, anon, authenticated;
REVOKE ALL ON public.prayer_requests        FROM public, anon, authenticated;
REVOKE ALL ON public.newsletter_subscribers FROM public, anon, authenticated;
REVOKE ALL ON public.security_events        FROM public, anon, authenticated;
REVOKE ALL ON public.rate_limits            FROM public, anon, authenticated;
