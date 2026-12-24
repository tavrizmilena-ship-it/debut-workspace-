'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { KeyRound, Loader2 } from 'lucide-react';
import { AuthShell } from '@/components/brand';

export default function JoinPage() {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Personal links look like /join#ABCD-EFGH-…  The fragment never reaches any server log.
  useEffect(() => {
    const fromLink = decodeURIComponent(window.location.hash.replace(/^#/, ''));
    if (fromLink) {
      setCode(fromLink);
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/auth/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? 'Что-то пошло не так. Попробуйте ещё раз.');
      window.location.replace('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Нет связи. Проверьте интернет и попробуйте ещё раз.');
      setBusy(false);
    }
  }

  return (
    <AuthShell subtitle="Одно пространство. Одна команда. Всё в движении.">
      <h1 className="text-lg font-bold">Вход для команды</h1>
      <p className="mt-1 text-sm text-ink-muted">
        Введите личный код от Милены или Кристины. На этом устройстве вход сохранится.
      </p>
      <form onSubmit={submit} className="mt-5 space-y-4">
        <div>
          <label htmlFor="code" className="label">Личный код</label>
          <input
            id="code"
            className="input font-mono tracking-widest uppercase"
            placeholder="XXXX-XXXX-XXXX-XXXX"
            autoComplete="one-time-code"
            autoCapitalize="characters"
            spellCheck={false}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
          />
        </div>
        {error && <p role="alert" className="text-sm text-burgundy">{error}</p>}
        <button className="btn-primary w-full h-10" disabled={busy || code.trim().length < 16}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
          {busy ? 'Входим…' : 'Войти'}
        </button>
      </form>
      <div className="mt-6 border-t border-line pt-4 text-center">
        <Link href="/admin-login" className="text-xs font-semibold text-ink-muted hover:text-navy">
          Вход для админов
        </Link>
      </div>
    </AuthShell>
  );
}
