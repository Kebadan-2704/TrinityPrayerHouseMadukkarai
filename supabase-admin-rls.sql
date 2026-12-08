-- =============================================================================
-- Trinity Prayer House — Zero-Anon & Authenticated Lockdown
-- Run after supabase.sql (or run supabase.sql directly, which includes this).
-- Note: SUPABASE_SERVICE_ROLE_KEY bypasses RLS natively; never grant access
-- to `authenticated` with USING (true) as that exposes rows to any non-service JWT.
-- =============================================================================

DROP POLICY IF EXISTS "Allow service role full access to prayer_requests" ON public.prayer_requests;
DROP POLICY IF EXISTS "Allow service role full access to contact_submissions" ON public.contact_submissions;
DROP POLICY IF EXISTS "Allow service role full access to newsletter_subscribers" ON public.newsletter_subscribers;
DROP POLICY IF EXISTS "Allow service role full access to push_subscriptions" ON public.push_subscriptions;

REVOKE ALL ON public.push_subscriptions     FROM public, anon, authenticated;
REVOKE ALL ON public.contact_submissions    FROM public, anon, authenticated;
REVOKE ALL ON public.prayer_requests        FROM public, anon, authenticated;
REVOKE ALL ON public.newsletter_subscribers FROM public, anon, authenticated;
REVOKE ALL ON public.security_events        FROM public, anon, authenticated;
REVOKE ALL ON public.rate_limits            FROM public, anon, authenticated;
