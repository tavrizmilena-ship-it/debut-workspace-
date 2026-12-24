'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { AuthShell } from '@/components/brand';
import { createClient } from '@/lib/supabase/client';

/**
 * Landing page for links from Supabase emails (invite, password recovery, magic link).
 * Handles all three link formats Supabase can send, then asks the admin to set a password.
 */
export default function ConfirmPage() {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    (async () => {
      const url = new URL(window.location.href);
      const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
      const linkError = hash.get('error_description') ?? url.searchParams.get('error_description');
      if (linkError) return setError(linkError.replace(/\+/g, ' '));

      let failed: string | null = null;
      if (hash.get('access_token') && hash.get('refresh_token')) {
        const { error } = await supabase.auth.setSession({
          access_token: hash.get('access_token')!,
          refresh_token: hash.get('refresh_token')!,
        });
        failed = error?.message ?? null;
      } else if (url.searchParams.get('token_hash')) {
        const { error } = await supabase.auth.verifyOtp({
          token_hash: url.searchParams.get('token_hash')!,
          type: (url.searchParams.get('type') ?? 'recovery') as 'recovery' | 'invite' | 'magiclink' | 'email',
        });
        failed = error?.message ?? null;
      } else if (url.searchParams.get('code')) {
        const { error } = await supabase.auth.exchangeCodeForSession(url.searchParams.get('code')!);
        failed = error?.message ?? null;
      } else {
        failed = 'Ссылка неполная';
      }
      if (failed) {
        // Supabase answers in English; show people what to do instead.
        if (/code verifier|both auth code and code verifier/i.test(failed)) {
          return setError('Ссылка открылась в другом браузере, чем тот, где вы её запрашивали. Запросите новую и откройте письмо в том же браузере');
        }
        if (/expired|invalid/i.test(failed)) return setError('Ссылка устарела или уже использована');
        return setError(failed);
      }
      window.history.replaceState(null, '', url.pathname);
      // Remember that this session came from an email link: a password must be set before anything else.
      try { sessionStorage.setItem('debut-needs-password', '1'); } catch {}
      window.location.replace('/admin-login/set-password');
    })();
  }, []);

  return (
    <AuthShell subtitle="Админы входят по паролю и коду из приложения-аутентификатора.">
      {error ? (
        <>
          <h1 className="text-lg font-bold">Ссылка не сработала</h1>
          <p className="mt-1 text-sm text-ink-muted">{error}. Ссылки одноразовые и действуют час — запросите новую.</p>
          <Link href="/admin-login" className="btn-secondary mt-5 w-full">Ко входу</Link>
        </>
      ) : (
        <div className="flex items-center gap-3 text-sm text-ink-muted"><Loader2 className="h-4 w-4 animate-spin" /> Проверяем ссылку…</div>
      )}
    </AuthShell>
  );
}
