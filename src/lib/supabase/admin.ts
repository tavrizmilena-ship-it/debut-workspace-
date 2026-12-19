import 'server-only';
import { createClient } from '@supabase/supabase-js';

/**
 * Privileged client (bypasses RLS). Server-only: used for creating team accounts,
 * issuing/redeeming access codes and revoking access. Never import from client code.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error('SUPABASE_SECRET_KEY is not configured on the server.');
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
