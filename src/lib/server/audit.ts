import 'server-only';
import { getSupabaseAdmin } from './supabaseAdmin';
import { logStructured } from './logger';

/**
 * Record non-blocking security/rate-limit events into `security_events` when `supabaseAdmin`
 * is available. Stores only HMAC-hashed IPs (`ip_hash`) and metadata without plain-text PII.
 */
export async function logSecurityEvent(
  eventType: string,
  ipHash: string | null,
  metadata: Record<string, unknown> = {}
): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return;

  try {
    await supabase.from('security_events').insert({
      event_type: eventType,
      ip_hash: ipHash,
      metadata,
    });
  } catch (err) {
    logStructured('error', {
      event: 'security_audit_insert_failed',
      ipHash,
      code: err instanceof Error ? err.name : 'AUDIT_ERROR',
    });
  }
}
