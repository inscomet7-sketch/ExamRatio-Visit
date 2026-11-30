import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { pickLang } from '../data/i18n.ts';
import type { Language } from '../types/exam.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { playSoundEffect, triggerHaptic } from '../utils/soundEffects.ts';

interface ForgotPasswordScreenProps {
  lang: Language;
  initialEmail?: string;
  onBackToLogin: (prefillEmail?: string) => void;
}

type RecoveryStep = 'email' | 'otp' | 'reset' | 'done';

function formatCountdown(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

export function ForgotPasswordScreen({
  lang,
  initialEmail = '',
  onBackToLogin,
}: ForgotPasswordScreenProps) {
  const [step, setStep] = useState<RecoveryStep>('email');
  const [email, setEmail] = useState(
    initialEmail && initialEmail.includes('@') ? initialEmail.trim() : ''
  );
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPw, setShowNewPw] = useState(false);

  const [busy, setBusy] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [otpExpirySeconds, setOtpExpirySeconds] = useState(0);
  const [infoMessage, setInfoMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (otpExpirySeconds <= 0) return;
    const timer = window.setInterval(() => {
      setOtpExpirySeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [otpExpirySeconds]);

  const pwLengthOk = newPassword.length >= 8 && newPassword.length <= 100;
  const pwUpperOk = /[A-Z]/.test(newPassword);
  const pwLowerOk = /[a-z]/.test(newPassword);
  const pwNumberOk = /[0-9]/.test(newPassword);
  const pwStrong = pwLengthOk && pwUpperOk && pwLowerOk && pwNumberOk;
  const pwMatches = newPassword.length > 0 && newPassword === confirmPassword;

  const headers = {
    'Content-Type': 'application/json',
    'X-ExamRatio-Client': getOrCreateClientId(),
  };

  const handleSendOtp = async () => {
    const cleanEmail = email.trim().toLowerCase();
    setError('');
    setInfoMessage('');

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError(
        pickLang(lang, {
          en: 'Please enter a valid registered email address.',
          hi: 'कृपया एक मान्य पंजीकृत ईमेल पता दर्ज करें।',
          bn: 'অনুগ্রহ করে একটি বৈধ নিবন্ধিত ইমেল ঠিকানা লিখুন।',
          ta: 'செல்லுபடியாகும் மின்னஞ்சல் முகவரியை உள்ளிடவும்.',
        })
      );
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/auth/forgot-password/send-otp', {
        method: 'POST',
        headers,
        body: JSON.stringify({ email: cleanEmail }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
        retryAfterSeconds?: number;
        cooldownSeconds?: number;
        expiresInSeconds?: number;
      };

      if (!res.ok) {
        if (data.retryAfterSeconds) {
          setResendCooldown(Math.max(1, Number(data.retryAfterSeconds)));
        }
        setError(data.error || 'Unable to send verification OTP right now.');
        playSoundEffect('wrong');
        return;
      }

      playSoundEffect('correct');
      triggerHaptic(12);
      setStep('otp');
      setOtp('');
      setResendCooldown(Number(data.cooldownSeconds || 60));
      setOtpExpirySeconds(Number(data.expiresInSeconds || 300));
      setInfoMessage(
        data.message ||
          'If an account is registered with this email address, a 6-digit verification OTP has been sent.'
      );
    } catch {
      playSoundEffect('wrong');
      setError('Network error while connecting to server.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = otp.trim();
    if (!/^\d{6}$/.test(cleanOtp)) {
      setError('Please enter the 6-digit verification OTP sent to your email.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/auth/forgot-password/verify-otp', {
        method: 'POST',
        headers,
        body: JSON.stringify({ email: cleanEmail, otp: cleanOtp }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        verified?: boolean;
        resetToken?: string;
        error?: string;
        message?: string;
      };

      if (!res.ok || !data.resetToken) {
        playSoundEffect('wrong');
        setError(data.error || 'Invalid or expired OTP.');
        return;
      }

      playSoundEffect('correct');
      triggerHaptic(14);
      setResetToken(data.resetToken);
      setStep('reset');
      setInfoMessage(data.message || 'OTP verified. Enter your new password below.');
    } catch {
      setError('Network error while verifying OTP.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMessage('');

    if (!pwStrong) {
      setError('Password must be 8+ chars with uppercase, lowercase, and a number.');
      return;
    }
    if (!pwMatches) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/auth/forgot-password/reset', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          resetToken,
          newPassword,
          confirmPassword,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };

      if (!res.ok) {
        playSoundEffect('wrong');
        setError(data.error || 'Could not update password.');
        return;
      }

      playSoundEffect('complete');
      triggerHaptic(16);
      setStep('done');
      setNewPassword('');
      setConfirmPassword('');
      setResetToken('');
      setInfoMessage(
        data.message || 'Password updated securely. You can now sign in with your new password.'
      );
    } catch {
      setError('Network error while updating password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <button
        type="button"
        onClick={() => onBackToLogin(email.trim() || undefined)}
        className="er-press-btn inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--er-accent-text)] hover:underline cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>
          {pickLang(lang, {
            en: 'Back to Sign In',
            hi: 'साइन इन पर वापस जाएं',
            bn: 'সাইন ইন-এ ফিরে যান',
            ta: 'உள்நுழைவுக்குத் திரும்பு',
          })}
        </span>
      </button>

      {/* Step progress bar */}
      <div className="grid grid-cols-3 gap-1.5 text-[10px] font-bold uppercase tracking-wider">
        {[
          { id: 'email', label: '1. Email' },
          { id: 'otp', label: '2. 6-Digit OTP' },
          { id: 'reset', label: '3. New Password' },
        ].map((item, idx) => {
          const currentIdx = step === 'email' ? 0 : step === 'otp' ? 1 : 2;
          const active = idx === currentIdx && step !== 'done';
          const done = step === 'done' || idx < currentIdx;
          return (
            <div
              key={item.id}
              className={`px-2 py-1.5 rounded-lg border text-center truncate ${
                done
                  ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-500'
                  : active
                  ? 'bg-[#2563EB]/15 border-[#2563EB] text-[var(--er-accent-text)]'
                  : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-muted)]'
              }`}
            >
              {item.label}
            </div>
          );
        })}
      </div>

      {infoMessage && step !== 'done' && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 flex items-start gap-2 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{infoMessage}</span>
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 flex items-start gap-2 text-xs text-rose-500 font-medium">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {step === 'email' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!busy) void handleSendOtp();
          }}
          className="space-y-4"
        >
          <div className="space-y-1">
            <h2 className="font-display text-base sm:text-lg font-extrabold text-[var(--er-text)]">
              {pickLang(lang, {
                en: 'Email OTP Password Recovery',
                hi: 'ईमेल OTP पासवर्ड रिकवरी',
                bn: 'ইমেল OTP পাসওয়ার্ড রিকভারি',
                ta: 'மின்னஞ்சல் OTP கடவுச்சொல் மீட்பு',
              })}
            </h2>
            <p className="text-xs text-[var(--er-text-secondary)] leading-relaxed">
              Enter your registered email address to receive a 6-digit verification OTP (valid for 5 minutes).
            </p>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--er-text-secondary)] mb-1">
              Registered Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[var(--er-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@gmail.com"
                autoComplete="email"
                className="min-h-[44px] w-full pl-10 pr-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] placeholder:text-[var(--er-text-muted)]"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={busy || resendCooldown > 0}
            className="er-btn-primary min-h-[46px] w-full rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>
              {busy
                ? 'Sending OTP...'
                : resendCooldown > 0
                ? `Wait ${resendCooldown}s`
                : 'Send 6-Digit Email OTP'}
            </span>
          </button>
        </form>
      )}

      {step === 'otp' && (
        <form onSubmit={handleVerifyOtp} className="space-y-4">
          <div className="p-3.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--er-text-secondary)] truncate">
                OTP sent to <strong className="text-[var(--er-text)]">{email.trim()}</strong>
              </span>
              <span
                className={`font-mono-num font-bold inline-flex items-center gap-1 shrink-0 ${
                  otpExpirySeconds > 0 ? 'text-[var(--er-accent-text)]' : 'text-rose-500'
                }`}
              >
                <Clock className="w-3.5 h-3.5" />
                {otpExpirySeconds > 0 ? formatCountdown(otpExpirySeconds) : 'Expired'}
              </span>
            </div>
            <p className="text-[11px] text-[var(--er-text-muted)]">
              Check your Inbox or Spam folder for your 6-digit verification code.
            </p>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--er-text-secondary)] mb-1">
              6-Digit Verification OTP
            </label>
            <input
              type="text"
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="000000"
              className="min-h-[48px] w-full px-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] font-mono-num text-center text-lg font-extrabold tracking-[0.45em] text-[var(--er-text)]"
            />
          </div>

          <button
            type="submit"
            disabled={busy || otp.length !== 6 || otpExpirySeconds <= 0}
            className="er-btn-primary min-h-[46px] w-full rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
            <span>{busy ? 'Verifying OTP...' : 'Verify OTP & Continue'}</span>
          </button>

          <div className="flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              disabled={busy || resendCooldown > 0}
              onClick={() => void handleSendOtp()}
              className="font-bold text-[var(--er-accent-text)] hover:underline inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{resendCooldown > 0 ? `Resend OTP (${resendCooldown}s)` : 'Resend OTP'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setStep('email');
                setOtp('');
                setError('');
                setInfoMessage('');
              }}
              className="font-semibold text-[var(--er-text-secondary)] hover:text-[var(--er-text)] cursor-pointer"
            >
              Change email
            </button>
          </div>
        </form>
      )}

      {step === 'reset' && (
        <form onSubmit={handleResetPassword} className="space-y-4">
          <div className="space-y-1">
            <h3 className="font-display text-base font-extrabold text-[var(--er-text)] flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-[var(--er-accent-text)]" />
              <span>Create New Password</span>
            </h3>
            <p className="text-xs text-[var(--er-text-secondary)]">
              Set a strong password for <strong className="text-[var(--er-text)]">{email.trim()}</strong>.
            </p>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--er-text-secondary)] mb-1">
              New Password
            </label>
            <div className="relative">
              <input
                type={showNewPw ? 'text' : 'password'}
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="min-h-[44px] w-full px-3.5 pr-12 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)]"
              />
              <button
                type="button"
                onClick={() => setShowNewPw((v) => !v)}
                aria-label="Toggle new password visibility"
                className="absolute right-0.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center text-[var(--er-text-muted)] cursor-pointer"
              >
                {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            {[
              [pwLengthOk, '8+ characters'],
              [pwUpperOk, 'Uppercase (A-Z)'],
              [pwLowerOk, 'Lowercase (a-z)'],
              [pwNumberOk, 'Number (0-9)'],
            ].map(([ok, label], idx) => (
              <div
                key={idx}
                className={`flex items-center gap-1.5 font-medium ${
                  ok ? 'text-emerald-500' : 'text-[var(--er-text-muted)]'
                }`}
              >
                <Check className="w-3 h-3 shrink-0" />
                <span>{label}</span>
              </div>
            ))}
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[var(--er-text-secondary)] mb-1">
              Confirm New Password
            </label>
            <input
              type={showNewPw ? 'text' : 'password'}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new password"
              className="min-h-[44px] w-full px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)]"
            />
            {confirmPassword.length > 0 && !pwMatches && (
              <p className="mt-1 text-[11px] font-semibold text-rose-500">Passwords do not match.</p>
            )}
          </div>

          <button
            type="submit"
            disabled={busy || !pwStrong || !pwMatches}
            className="er-btn-primary min-h-[46px] w-full rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {busy && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{busy ? 'Updating Password...' : 'Update Password'}</span>
          </button>
        </form>
      )}

      {step === 'done' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/35 flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="text-sm font-extrabold text-[var(--er-text)]">
                Password Updated Successfully
              </div>
              <p className="text-xs text-[var(--er-text-secondary)] leading-relaxed">
                {infoMessage}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onBackToLogin(email.trim() || undefined)}
            className="er-btn-primary min-h-[46px] w-full rounded-xl text-sm font-bold cursor-pointer"
          >
            Sign In Now
          </button>
        </div>
      )}
    </div>
  );
}
