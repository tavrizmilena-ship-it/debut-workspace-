'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, ShieldCheck } from 'lucide-react';
import { AuthShell } from '@/components/brand';
import { createClient } from '@/lib/supabase/client';
import { createClient as createPlainClient } from '@supabase/supabase-js';

type Step = 'loading' | 'password' | 'verify' | 'enroll';

export default function AdminLoginPage() {
  const supabase = createClient();
  const [step, setStep] = useState<Step>('loading');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [factorId, setFactorId] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  // Decide which step applies to the current session (e.g. signed in with password but 2FA pending).
  async function nextStep() {
    try {
      if (sessionStorage.getItem('debut-needs-password') === '1') return window.location.replace('/admin-login/set-password');
    } catch {}
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (!aal || !aal.currentLevel) return setStep('password');
    if (aal.currentLevel === 'aal2') return window.location.replace('/');

    const { data: factors } = await supabase.auth.mfa.listFactors();
    const verified = factors?.totp?.find((f) => f.status === 'verified');
    if (verified) {
      setFactorId(verified.id);
      return setStep('verify');
    }
    // No authenticator yet: clean up half-finished enrolments, then enrol a fresh one.
    for (const f of factors?.all ?? []) {
      if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data: enrolled, error: enrollError } = await supabase.auth.mfa.enroll({
      factorType: 'totp',
      friendlyName: 'DÉBUT Workspace',
    });
    if (enrollError) {
      setError(enrollError.message);
      return setStep('password');
    }
    setFactorId(enrolled.id);
    setQr(enrolled.totp.qr_code);
    setSecret(enrolled.totp.secret);
    setStep('enroll');
  }

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => (data.user ? nextStep() : setStep('password')));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    setPassword('');
    if (signInError) {
      setError(signInError.message === 'Invalid login credentials' ? 'Неверная почта или пароль.' : signInError.message);
      setBusy(false);
      return;
    }
    await nextStep();
    setBusy(false);
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    if (!factorId) return;
    setBusy(true);
    setError(null);
    const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: otp.replace(/\s/g, '') });
    if (verifyError) {
      setError('Код не подошёл. Проверьте время на телефоне и введите самый свежий код.');
      setOtp('');
      setBusy(false);
      return;
    }
    window.location.replace('/');
  }

  async function forgot() {
    if (!email) return setError('Сначала введите почту, потом нажмите «Забыли пароль».');
    setBusy(true);
    setError(null);
    // A separate client without PKCE: the emailed link then carries its own one-time session
    // (in the #fragment), so it works in any browser or mail app — not only the one that asked.
    const linkClient = createPlainClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
      auth: { flowType: 'implicit', persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { error: resetError } = await linkClient.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/auth/confirm`,
    });
    setBusy(false);
    setError(resetError ? (/rate|security purposes|seconds/i.test(resetError.message) ? 'Письмо уже отправлено недавно. Подождите минуту и попробуйте снова.' : resetError.message) : null);
    if (!resetError) setInfo('Если это почта админа, ссылка для нового пароля уже отправлена.');
  }

  async function signOut() {
    await supabase.auth.signOut();
    setStep('password');
    setError(null);
  }

  return (
    <AuthShell subtitle="Админы входят по паролю и коду из приложения-аутентификатора.">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-teal" />
        <h1 className="text-lg font-bold">Вход для админов</h1>
      </div>

      {step === 'loading' && <Loader2 className="mx-auto mt-6 h-5 w-5 animate-spin text-ink-muted" />}

      {step === 'password' && (
        <form onSubmit={signIn} className="mt-5 space-y-4">
          <div>
            <label htmlFor="email" className="label">Почта</label>
            <input id="email" type="email" className="input" autoComplete="username" value={email}
              onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="password" className="label">Пароль</label>
            <input id="password" type="password" className="input" autoComplete="current-password" value={password}
              onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {error && <p role="alert" className="text-sm text-burgundy">{error}</p>}
          {info && <p className="text-sm text-teal">{info}</p>}
          <button className="btn-primary w-full h-10" disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Продолжить
          </button>
          <button type="button" onClick={forgot} disabled={busy} className="btn-ghost w-full text-xs">
            Забыли пароль / первый вход
          </button>
        </form>
      )}

      {(step === 'verify' || step === 'enroll') && (
        <form onSubmit={verify} className="mt-5 space-y-4">
          {step === 'enroll' ? (
            <>
              <p className="text-sm text-ink-muted">
                Один раз настройте вход в два шага: отсканируйте QR-код в Google Authenticator, 1Password или похожем приложении.
              </p>
              {qr && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr} alt="QR-код для приложения-аутентификатора" className="mx-auto h-44 w-44 rounded-lg border border-line bg-white p-2" />
              )}
              {secret && (
                <p className="text-center text-xs text-ink-muted">
                  Не сканируется? Введите ключ: <span className="font-mono break-all text-ink">{secret}</span>
                </p>
              )}
            </>
          ) : (
            <p className="text-sm text-ink-muted">Введите 6-значный код из приложения-аутентификатора.</p>
          )}
          <div>
            <label htmlFor="otp" className="label">Код подтверждения</label>
            <input id="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={7}
              className="input text-center font-mono text-lg tracking-[0.4em]" value={otp}
              onChange={(e) => setOtp(e.target.value)} required />
          </div>
          {error && <p role="alert" className="text-sm text-burgundy">{error}</p>}
          <button className="btn-primary w-full h-10" disabled={busy || otp.replace(/\s/g, '').length !== 6}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Подтвердить
          </button>
          <button type="button" onClick={signOut} className="btn-ghost w-full">Другой аккаунт</button>
        </form>
      )}

      <div className="mt-6 border-t border-line pt-4 text-center">
        <Link href="/join" className="text-xs font-semibold text-ink-muted hover:text-navy">Вы из команды? Вход по коду</Link>
      </div>
    </AuthShell>
  );
}
