'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, ShieldCheck } from 'lucide-react';
import { AuthShell } from '@/components/brand';
import { createClient } from '@/lib/supabase/client';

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
      setError(signInError.message === 'Invalid login credentials' ? 'Email or password is incorrect.' : signInError.message);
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
      setError('That code did not match. Check the time on your phone and try the newest code.');
      setOtp('');
      setBusy(false);
      return;
    }
    window.location.replace('/');
  }

  async function forgot() {
    if (!email) return setError('Enter your email first, then press “Forgot password”.');
    setBusy(true);
    setError(null);
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/confirm`,
    });
    setBusy(false);
    setError(resetError ? resetError.message : null);
    if (!resetError) setInfo('If this is an admin email, a link to set a new password is on its way.');
  }

  async function signOut() {
    await supabase.auth.signOut();
    setStep('password');
    setError(null);
  }

  return (
    <AuthShell subtitle="Admin accounts use a password and an authenticator app.">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-teal" />
        <h1 className="text-lg font-bold">Admin sign-in</h1>
      </div>

      {step === 'loading' && <Loader2 className="mx-auto mt-6 h-5 w-5 animate-spin text-ink-muted" />}

      {step === 'password' && (
        <form onSubmit={signIn} className="mt-5 space-y-4">
          <div>
            <label htmlFor="email" className="label">Email</label>
            <input id="email" type="email" className="input" autoComplete="username" value={email}
              onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div>
            <label htmlFor="password" className="label">Password</label>
            <input id="password" type="password" className="input" autoComplete="current-password" value={password}
              onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {error && <p role="alert" className="text-sm text-burgundy">{error}</p>}
          {info && <p className="text-sm text-teal">{info}</p>}
          <button className="btn-primary w-full h-10" disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Continue
          </button>
          <button type="button" onClick={forgot} disabled={busy} className="btn-ghost w-full text-xs">
            Forgot password / first time here
          </button>
        </form>
      )}

      {(step === 'verify' || step === 'enroll') && (
        <form onSubmit={verify} className="mt-5 space-y-4">
          {step === 'enroll' ? (
            <>
              <p className="text-sm text-ink-muted">
                Set up two-step verification once. Scan this with Google Authenticator, 1Password or a similar app.
              </p>
              {qr && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr} alt="Authenticator QR code" className="mx-auto h-44 w-44 rounded-lg border border-line bg-white p-2" />
              )}
              {secret && (
                <p className="text-center text-xs text-ink-muted">
                  Can’t scan? Enter this key: <span className="font-mono break-all text-ink">{secret}</span>
                </p>
              )}
            </>
          ) : (
            <p className="text-sm text-ink-muted">Enter the 6-digit code from your authenticator app.</p>
          )}
          <div>
            <label htmlFor="otp" className="label">Verification code</label>
            <input id="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={7}
              className="input text-center font-mono text-lg tracking-[0.4em]" value={otp}
              onChange={(e) => setOtp(e.target.value)} required />
          </div>
          {error && <p role="alert" className="text-sm text-burgundy">{error}</p>}
          <button className="btn-primary w-full h-10" disabled={busy || otp.replace(/\s/g, '').length !== 6}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" />} Verify
          </button>
          <button type="button" onClick={signOut} className="btn-ghost w-full">Use a different account</button>
        </form>
      )}

      <div className="mt-6 border-t border-line pt-4 text-center">
        <Link href="/join" className="text-xs font-semibold text-ink-muted hover:text-navy">Team member? Use your code</Link>
      </div>
    </AuthShell>
  );
}
