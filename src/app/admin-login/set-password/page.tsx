'use client';

import { useEffect, useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
import { AuthShell } from '@/components/brand';
import { createClient } from '@/lib/supabase/client';

export default function SetPasswordPage() {
  const supabase = createClient();
  const [email, setEmail] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) window.location.replace('/admin-login');
      else setEmail(data.user.email ?? '');
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 10) return setError('Минимум 10 символов.');
    if (password !== repeat) return setError('Пароли не совпадают.');
    setBusy(true);
    setError(null);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      setError(updateError.message);
      setBusy(false);
      return;
    }
    try { sessionStorage.removeItem('debut-needs-password'); } catch {}
    // Next: set up / verify the authenticator app.
    window.location.replace('/admin-login');
  }

  return (
    <AuthShell subtitle="Дальше подключим приложение-аутентификатор.">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-teal" />
        <h1 className="text-lg font-bold">Придумайте пароль</h1>
      </div>
      {email === null ? (
        <Loader2 className="mx-auto mt-6 h-5 w-5 animate-spin text-ink-muted" />
      ) : (
        <form onSubmit={save} className="mt-5 space-y-4">
          <p className="text-sm text-ink-muted">Для <span className="font-semibold text-ink">{email}</span></p>
          <input type="email" value={email} autoComplete="username" readOnly hidden />
          <div>
            <label htmlFor="pw" className="label">Новый пароль</label>
            <input id="pw" type="password" className="input" autoComplete="new-password" minLength={10}
              value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="pw2" className="label">Повторите пароль</label>
            <input id="pw2" type="password" className="input" autoComplete="new-password"
              value={repeat} onChange={(e) => setRepeat(e.target.value)} required />
          </div>
          {error && <p role="alert" className="text-sm text-burgundy">{error}</p>}
          <button className="btn-primary w-full h-10" disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Сохранить пароль
          </button>
        </form>
      )}
    </AuthShell>
  );
}
