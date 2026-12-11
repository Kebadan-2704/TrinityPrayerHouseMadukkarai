import { createClient, type SupabaseClient } from '@supabase/supabase-js';

if (typeof window !== 'undefined') {
  throw new Error('supabaseAdmin is a server-only module');
}

let supabaseAdmin: SupabaseClient | null = null;

/**
 * Return a cached server-only Supabase client authenticated with `SUPABASE_SERVICE_ROLE_KEY`.
 * Forces `cache: 'no-store'` on fetch calls so dynamic API routes never read stale Next.js fetch cache.
 */
export function getSupabaseAdmin(): SupabaseClient | null {
  if (supabaseAdmin) return supabaseAdmin;

  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
  const cleanUrl = rawUrl.replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

  if (!cleanUrl || !serviceRoleKey) return null;

  supabaseAdmin = createClient(cleanUrl, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
    global: {
      fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
    },
  });

  return supabaseAdmin;
}
