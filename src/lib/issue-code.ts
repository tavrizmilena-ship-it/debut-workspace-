import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { generateAccessCode, hashAccessCode, joinUrl, normalizeAccessCode } from '@/lib/access-codes';

/**
 * Issues a person's personal access code. Any previous code stops working at once
 * (devices already signed in stay signed in until access is revoked).
 * Returns the plain code — it is shown once and never stored.
 */
export async function issueAccessCode(admin: SupabaseClient, workspaceId: string, userId: string, issuedBy: string, origin?: string) {
  const { error: revokeError } = await admin
    .from('access_codes')
    .update({ revoked_at: new Date().toISOString() })
    .eq('user_id', userId)
    .is('revoked_at', null);
  if (revokeError) throw revokeError;

  const code = generateAccessCode();
  const { error } = await admin.from('access_codes').insert({
    workspace_id: workspaceId,
    user_id: userId,
    code_hash: hashAccessCode(normalizeAccessCode(code)!),
    created_by: issuedBy,
  });
  if (error) throw error;
  return { code, link: joinUrl(code, origin) };
}
