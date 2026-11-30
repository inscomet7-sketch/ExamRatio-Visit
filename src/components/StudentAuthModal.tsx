import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  Smartphone,
  X,
} from 'lucide-react';
import heroBlackGold from '../assets/images/hero_black_gold_1795344880412.jpg';
import { pickLang } from '../data/i18n.ts';
import {
  signInWithFirebaseEmailPassword,
  signInWithFirebaseGoogle,
  syncFirebaseLogin,
  syncFirebaseProfileDocs,
  syncFirebaseSignup,
} from '../lib/firebase.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { playSoundEffect, triggerHaptic } from '../utils/soundEffects.ts';
import type { AuthorizedDevice, BrandSettings, Language, StudentUser } from '../types/exam.ts';
import { BrandLogoBadge, ExamRatioBrandLogo } from './ExamRatioBrandLogo.tsx';
import { ForgotPasswordScreen } from './ForgotPasswordScreen.tsx';

type AuthView = 'login' | 'register' | 'forgot_password';

interface StudentAuthModalProps {
  lang: Language;
  open: boolean;
  mode?: 'page' | 'modal';
  initialView?: 'login' | 'register' | 'forgot_password';
  prefillEmail?: string;
  contextMessage?: string;
  googleClientId?: string | null;
  branding?: BrandSettings | null;
  onClose?: () => void;
  onSkipGuest?: () => void;
  onBackToHome?: () => void;
  onOpenAdmin?: () => void;
  onAuthenticated: (token: string, user: StudentUser) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: {
            client_id: string;
            callback: (res: { credential?: string }) => void;
          }) => void;
          renderButton: (el: HTMLElement, options: Record<string, unknown>) => void;
        };
      };
    };
  }
}

export function StudentAuthModal({
  lang,
  open,
  mode = 'page',
  initialView = 'login',
  prefillEmail = '',
  contextMessage = '',
  googleClientId = null,
  branding = null,
  onClose,
  onSkipGuest,
  onBackToHome,
  onOpenAdmin,
  onAuthenticated,
}: StudentAuthModalProps) {
  const [view, setView] = useState<AuthView>(initialView);
  const [loginEmail, setLoginEmail] = useState(prefillEmail);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    setView(initialView);
  }, [initialView]);

  useEffect(() => {
    if (prefillEmail) {
      setLoginEmail(prefillEmail);
    }
  }, [prefillEmail]);

  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [deviceLimitList, setDeviceLimitList] = useState<AuthorizedDevice[] | null>(null);
  const [pendingGoogleCred, setPendingGoogleCred] = useState<string | null>(null);
  const [pendingFirebaseIdToken, setPendingFirebaseIdToken] = useState<string | null>(null);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  // Load Google Identity Services button when GOOGLE_CLIENT_ID is configured
  useEffect(() => {
    if (!open || !googleClientId || (view !== 'login' && view !== 'register')) return;
    const container = googleBtnRef.current;
    if (!container) return;

    let cancelled = false;
    const renderGsi = () => {
      if (cancelled || !window.google?.accounts?.id || !googleBtnRef.current) return;
      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (response) => {
          if (!response.credential) return;
          setError('');
          setDeviceLimitList(null);
          setPendingGoogleCred(null);
          setBusy(true);
          try {
            const res = await fetch('/api/auth/google', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-ExamRatio-Client': getOrCreateClientId(),
              },
              body: JSON.stringify({ credential: response.credential }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              if (res.status === 403 && data?.code === 'DEVICE_LIMIT_REACHED') {
                setDeviceLimitList(Array.isArray(data.activeDevices) ? data.activeDevices : []);
                setPendingGoogleCred(response.credential);
              }
              setError(data?.error || 'Google Sign-In failed.');
              return;
            }
            playSoundEffect('complete');
            triggerHaptic(15);
            onAuthenticated(data.token, data.user);
            onClose?.();
          } catch {
            setError('Unable to reach server for Google Sign-In.');
          } finally {
            setBusy(false);
          }
        },
      });
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text: view === 'register' ? 'signup_with' : 'signin_with',
        width: 320,
      });
    };

    if (window.google?.accounts?.id) {
      renderGsi();
      return () => {
        cancelled = true;
      };
    }

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      existing.addEventListener('load', renderGsi, { once: true });
      return () => {
        cancelled = true;
      };
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = renderGsi;
    document.head.appendChild(script);
    return () => {
      cancelled = true;
    };
  }, [open, googleClientId, view, onAuthenticated, onClose]);

  if (!open) return null;

  const headers = {
    'Content-Type': 'application/json',
    'X-ExamRatio-Client': getOrCreateClientId(),
  };

  const resetMessages = () => {
    setError('');
    setInfoMessage('');
    setDeviceLimitList(null);
    setPendingGoogleCred(null);
    setPendingFirebaseIdToken(null);
  };

  const exchangeFirebaseTokenForSession = async (
    idToken: string,
    extra?: { replaceSessionId?: string; displayName?: string }
  ): Promise<boolean> => {
    const res = await fetch('/api/auth/firebase-session', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        idToken,
        replaceSessionId: extra?.replaceSessionId,
        displayName: extra?.displayName,
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 403 && data?.code === 'DEVICE_LIMIT_REACHED') {
        setDeviceLimitList(Array.isArray(data.activeDevices) ? data.activeDevices : []);
        setPendingFirebaseIdToken(idToken);
      }
      setError(data?.error || 'Could not establish session.');
      return false;
    }
    playSoundEffect('complete');
    triggerHaptic(15);
    if (data.user) {
      void syncFirebaseProfileDocs(data.user);
    }
    onAuthenticated(data.token, data.user);
    setPassword('');
    setConfirmPassword('');
    onClose?.();
    return true;
  };

  const handleFirebaseGoogleSignIn = async () => {
    resetMessages();
    setBusy(true);
    try {
      const outcome = await signInWithFirebaseGoogle();
      if (!outcome) return;
      if (outcome.redirected) {
        setInfoMessage('Redirecting to Google Sign-In...');
        return;
      }
      await exchangeFirebaseTokenForSession(outcome.idToken);
    } catch (err: unknown) {
      const errObj = err as { code?: string; message?: string };
      const code = errObj?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('Google Sign-In window was closed before completing sign in.');
      } else if (errObj?.message) {
        setError(errObj.message);
      } else {
        setError('Google Sign-In could not be completed. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const performLoginAttempt = async (replaceSessionId?: string) => {
    resetMessages();
    setBusy(true);
    try {
      const cleanLogin = loginEmail.trim().toLowerCase();
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers,
        body: JSON.stringify({ email: cleanLogin, password, replaceSessionId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (res.status === 403 && data?.code === 'DEVICE_LIMIT_REACHED') {
          setDeviceLimitList(Array.isArray(data.activeDevices) ? data.activeDevices : []);
          setError(data?.error || 'Maximum 2 authorized devices allowed.');
          return;
        }
        // Fallback through Firebase Auth in case serverless cold-start wiped ephemeral /tmp DB state
        if (res.status === 401 && cleanLogin.includes('@') && password) {
          try {
            const fbCred = await signInWithFirebaseEmailPassword(cleanLogin, password);
            if (fbCred?.idToken) {
              const bridged = await exchangeFirebaseTokenForSession(fbCred.idToken, { replaceSessionId });
              if (bridged) return;
            }
          } catch {
            // Fall through to standard invalid credentials message
          }
        }
        setError(data?.error || 'Invalid email or password.');
        return;
      }
      const enteredPassword = password;
      playSoundEffect('complete');
      triggerHaptic(12);
      if (data.user?.email && enteredPassword) {
        void syncFirebaseLogin(data.user.email, enteredPassword, data.user);
      }
      onAuthenticated(data.token, data.user);
      setPassword('');
      onClose?.();
    } catch {
      setError('Network error while connecting to server.');
    } finally {
      setBusy(false);
    }
  };

  const handleReplaceDeviceAndSignIn = async (sessionId: string) => {
    if (pendingFirebaseIdToken) {
      setBusy(true);
      setError('');
      try {
        await exchangeFirebaseTokenForSession(pendingFirebaseIdToken, { replaceSessionId: sessionId });
      } finally {
        setBusy(false);
      }
      return;
    }
    if (pendingGoogleCred) {
      setBusy(true);
      setError('');
      try {
        const res = await fetch('/api/auth/google', {
          method: 'POST',
          headers,
          body: JSON.stringify({ credential: pendingGoogleCred, replaceSessionId: sessionId }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setError(data?.error || 'Could not switch authorized device.');
          return;
        }
        playSoundEffect('complete');
        triggerHaptic(12);
        onAuthenticated(data.token, data.user);
        setDeviceLimitList(null);
        setPendingGoogleCred(null);
        onClose?.();
      } catch {
        setError('Network error while switching device.');
      } finally {
        setBusy(false);
      }
      return;
    }
    await performLoginAttempt(sessionId);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    await performLoginAttempt();
  };

  const regPasswordStrong =
    password.length >= 8 &&
    password.length <= 100 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /[0-9]/.test(password);
  const regPasswordMatch = password.length > 0 && password === confirmPassword;
  const regEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) && email.trim().length <= 120;

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();

    const cleanEmail = email.trim().toLowerCase();
    const cleanFullName = displayName.trim();

    if (!regEmailValid) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!cleanFullName) {
      setError('Please enter your Full Name.');
      return;
    }
    if (!regPasswordStrong) {
      setError('Password must be 8+ characters with uppercase, lowercase, and a number.');
      return;
    }
    if (!regPasswordMatch) {
      setError('Confirm Password does not match Password.');
      return;
    }

    setBusy(true);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          email: cleanEmail,
          displayName: cleanFullName,
          password,
          confirmPassword,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Registration failed.');
        return;
      }
      const enteredPassword = password;
      playSoundEffect('complete');
      triggerHaptic(15);
      if (data.user && cleanEmail && enteredPassword) {
        await syncFirebaseSignup(cleanEmail, enteredPassword, data.user).catch(() => undefined);
      }
      if (data.token && data.user) {
        setPassword('');
        setConfirmPassword('');
        onAuthenticated(data.token, data.user);
        onClose?.();
      }
    } catch {
      setError('Network error while connecting to server.');
    } finally {
      setBusy(false);
    }
  };



  const cardContent = (
    <div className="animate-section-enter relative w-full max-w-md rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] shadow-2xl overflow-hidden">
      <div className="h-1.5 w-full bg-[#2563EB]" />

      <div className="p-5 sm:p-7 space-y-4 sm:space-y-5">
        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            {view === 'forgot_password' ? (
              <div className="w-11 h-11 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shrink-0 shadow-md shadow-blue-600/25">
                <KeyRound className="w-5 h-5" />
              </div>
            ) : (
              <BrandLogoBadge
                logoUrl={branding?.logoUrl}
                appName={branding?.appName || 'ExamRatio'}
                primaryColor={branding?.primaryColor || '#1D4ED8'}
                size="md"
              />
            )}
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--er-text)]">
                {view === 'login' &&
                  pickLang(lang, {
                    en: 'Sign In to ExamRatio',
                    hi: 'ExamRatio में साइन इन करें',
                    bn: 'ExamRatio-তে সাইন ইন করুন',
                    ta: 'ExamRatio-வில் உள்நுழையவும்',
                  })}
                {view === 'register' &&
                  pickLang(lang, {
                    en: 'Create Student Account',
                    hi: 'नया छात्र खाता बनाएं',
                    bn: 'নতুন শিক্ষার্থী অ্যাকাউন্ট',
                    ta: 'புதிய மாணவர் கணக்கு',
                  })}
                {view === 'forgot_password' &&
                  pickLang(lang, {
                    en: 'Reset Password',
                    hi: 'पासवर्ड रीसेट करें',
                    bn: 'পাসওয়ার্ড রিসেট করুন',
                    ta: 'கடவுச்சொல்லை மாற்றவும்',
                  })}
              </h2>
              <p className="text-xs text-[var(--er-text-secondary)]">
                {pickLang(lang, {
                  en: 'SSC, Railway & State Exam Portal',
                  hi: 'SSC, रेलवे व राज्य परीक्षा तैयारी पोर्टल',
                  bn: 'SSC, রেলওয়ে ও রাজ্য পরীক্ষার প্রস্তুতি',
                  ta: 'SSC, ரயில்வே & மாநிலத் தேர்வுப் போர்டல்',
                })}
              </p>
            </div>
          </div>

          {mode === 'modal' && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="er-press-icon p-2 rounded-xl text-[var(--er-text-muted)] hover:text-[var(--er-text)] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Sign In / Sign Up Switcher */}
        {(view === 'login' || view === 'register') && (
          <div className="grid grid-cols-2 p-1 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)]">
            <button
              type="button"
              onClick={() => {
                setView('login');
                resetMessages();
              }}
              className={`er-press-btn py-2.5 rounded-lg text-xs font-bold cursor-pointer ${
                view === 'login'
                  ? 'bg-[#2563EB] text-white shadow-xs'
                  : 'text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
              }`}
            >
              {pickLang(lang, { en: 'Sign In', hi: 'साइन इन', bn: 'সাইন ইন', ta: 'உள்நுழை' })}
            </button>
            <button
              type="button"
              onClick={() => {
                setView('register');
                resetMessages();
              }}
              className={`er-press-btn py-2.5 rounded-lg text-xs font-bold cursor-pointer ${
                view === 'register'
                  ? 'bg-[#2563EB] text-white shadow-xs'
                  : 'text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
              }`}
            >
              {pickLang(lang, {
                en: 'Create Account',
                hi: 'रजिस्टर करें',
                bn: 'অ্যাকাউন্ট তৈরি',
                ta: 'கணக்கு உருவாக்கு',
              })}
            </button>
          </div>
        )}

        {/* Login Required Context Notice */}
        {contextMessage && (
          <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/35 text-xs text-[var(--er-text)] font-medium leading-relaxed">
            {contextMessage}
          </div>
        )}

        {/* Messages */}
        {infoMessage && (
          <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-xs text-emerald-500 font-medium flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{infoMessage}</span>
          </div>
        )}
        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-500 font-medium space-y-2.5">
            <p>{error}</p>
            {deviceLimitList && deviceLimitList.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-rose-500/25">
                <div className="text-[11px] font-bold text-[var(--er-text)]">
                  Authorized Devices (2/2 Active) — Select one to sign out:
                </div>
                {deviceLimitList.map((dev) => (
                  <div
                    key={dev.sessionId}
                    className="p-2.5 rounded-lg bg-[var(--er-card)] border border-[var(--er-border)] flex items-center justify-between gap-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Smartphone className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-[var(--er-text)] truncate">
                          {dev.deviceName}
                        </div>
                        <div className="text-[10px] font-mono-num text-[var(--er-text-muted)]">
                          Last active: {new Date(dev.lastActiveAt).toLocaleDateString()}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReplaceDeviceAndSignIn(dev.sessionId)}
                      className="min-h-[32px] px-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      Replace &amp; Sign In
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* VIEW: LOGIN */}
        {view === 'login' && (
          <form onSubmit={handleLogin} className="space-y-3.5">
            <div>
              <label className="block text-xs font-semibold text-[var(--er-text-secondary)] mb-1">
                {pickLang(lang, {
                  en: 'Email Address',
                  hi: 'ईमेल पता',
                  bn: 'ইমেল ঠিকানা',
                  ta: 'மின்னஞ்சல் முகவரி',
                })}
              </label>
              <input
                type="text"
                inputMode="email"
                autoComplete="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="you@gmail.com"
                className="min-h-[44px] w-full px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] placeholder:text-[var(--er-text-muted)]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-[var(--er-text-secondary)]">
                  {pickLang(lang, {
                    en: 'Password',
                    hi: 'पासवर्ड',
                    bn: 'পাসওয়ার্ড',
                    ta: 'கடவுச்சொல்',
                  })}
                </label>
                <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setView('forgot_password');
                      resetMessages();
                    }}
                    className="py-1 px-1.5 rounded-md text-[var(--er-accent-text)] hover:underline cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="min-h-[44px] w-full px-3.5 pr-12 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] placeholder:text-[var(--er-text-muted)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label="Toggle password visibility"
                  className="absolute right-0.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[var(--er-text-muted)] hover:text-[var(--er-text)] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <p className="mt-1.5 text-[11px] text-[var(--er-text-muted)]">
                Please save your password securely for future logins.
              </p>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="er-btn-primary min-h-[46px] w-full rounded-xl text-sm cursor-pointer disabled:opacity-50"
            >
              {busy
                ? 'Signing in...'
                : pickLang(lang, { en: 'Sign In', hi: 'साइन इन करें', bn: 'সাইন ইন করুন', ta: 'உள்நுழையவும்' })}
            </button>

            <div className="p-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] flex items-start gap-2.5 text-[11px] text-[var(--er-text-secondary)] leading-relaxed">
              <Mail className="w-4 h-4 text-[var(--er-accent-text)] shrink-0 mt-0.5" />
              <span>
                Having trouble logging in or accessing your membership? Contact our support team at{' '}
                <a
                  href="mailto:jihaha909@gmail.com?subject=ExamRatio%20Login%20%2F%20Membership%20Support"
                  className="font-bold text-[var(--er-accent-text)] hover:underline"
                >
                  jihaha909@gmail.com
                </a>
                .
              </span>
            </div>
          </form>
        )}

        {/* VIEW: REGISTER (1. EMAIL -> 2. FULL NAME -> 3. PASSWORD -> 4. CONFIRM PASSWORD) */}
        {view === 'register' && (
          <form onSubmit={handleRegister} className="space-y-3">
            {/* Step 1: Mandatory Email Address */}
            <div>
              <label className="block text-xs font-semibold text-[var(--er-text-secondary)] mb-1">
                {pickLang(lang, {
                  en: '1. Email Address',
                  hi: '1. ईमेल पता',
                  bn: '1. ইমেল ঠিকানা',
                  ta: '1. மின்னஞ்சல் முகவரி',
                })}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@gmail.com"
                className="min-h-[42px] w-full px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] placeholder:text-[var(--er-text-muted)]"
              />
              {email.trim().length > 0 && !regEmailValid && (
                <p className="mt-1 text-[11px] font-medium text-rose-500">
                  Enter a valid email address.
                </p>
              )}
            </div>

            {/* Step 2: Full Name (any name allowed without unnecessary restrictions) */}
            <div>
              <label className="block text-xs font-semibold text-[var(--er-text-secondary)] mb-1">
                {pickLang(lang, {
                  en: '2. Full Name',
                  hi: '2. पूरा नाम',
                  bn: '2. সম্পূর্ণ নাম',
                  ta: '2. முழுப் பெயர்',
                })}
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Your complete name"
                className="min-h-[42px] w-full px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] placeholder:text-[var(--er-text-muted)]"
              />
            </div>

            {/* Step 3: Password */}
            <div>
              <label className="block text-xs font-semibold text-[var(--er-text-secondary)] mb-1">
                {pickLang(lang, {
                  en: '3. Password (8+ chars, Upper, Lower, Number)',
                  hi: '3. पासवर्ड (8+ अक्षर, बड़े-छोटे अक्षर व संख्या)',
                  bn: '3. পাসওয়ার্ড (৮+ অক্ষর, বড়-ছোট হাতের ও সংখ্যা)',
                  ta: '3. கடவுச்சொல் (8+ எழுத்துகள், எண்கள்)',
                })}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="min-h-[42px] w-full px-3.5 pr-12 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] placeholder:text-[var(--er-text-muted)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((p) => !p)}
                  aria-label="Toggle password visibility"
                  className="absolute right-0.5 top-1/2 -translate-y-1/2 min-h-[42px] min-w-[42px] flex items-center justify-center rounded-lg text-[var(--er-text-muted)] hover:text-[var(--er-text)] cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {password.length > 0 && !regPasswordStrong && (
                <p className="mt-1 text-[11px] font-medium text-amber-500">
                  Include uppercase, lowercase, a number, and at least 8 characters.
                </p>
              )}
            </div>

            {/* Step 4: Confirm Password */}
            <div>
              <label className="block text-xs font-semibold text-[var(--er-text-secondary)] mb-1">
                {pickLang(lang, {
                  en: '4. Confirm Password',
                  hi: '4. पासवर्ड की पुष्टि करें',
                  bn: '4. পাসওয়ার্ড নিশ্চিত করুন',
                  ta: '4. கடவுச்சொல்லை உறுதி செய்க',
                })}
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="min-h-[42px] w-full px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] placeholder:text-[var(--er-text-muted)]"
              />
              {confirmPassword.length > 0 && !regPasswordMatch && (
                <p className="mt-1 text-[11px] font-semibold text-rose-500">Passwords do not match.</p>
              )}
            </div>

            <button
              type="submit"
              disabled={
                busy ||
                !regEmailValid ||
                displayName.trim().length === 0 ||
                !regPasswordStrong ||
                !regPasswordMatch
              }
              className="er-btn-primary min-h-[46px] w-full rounded-xl text-sm cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              {busy
                ? 'Creating account...'
                : pickLang(lang, {
                    en: 'Create Account',
                    hi: 'खाता बनाएं',
                    bn: 'অ্যাকাউন্ট তৈরি করুন',
                    ta: 'கணக்கை உருவாக்கு',
                  })}
            </button>
          </form>
        )}

        {/* VIEW: FORGOT PASSWORD (EMAIL OTP) */}
        {view === 'forgot_password' && (
          <ForgotPasswordScreen
            lang={lang}
            initialEmail={loginEmail}
            onBackToLogin={(prefill) => {
              if (prefill) setLoginEmail(prefill);
              setView('login');
              resetMessages();
            }}
          />
        )}

        {/* Google Sign-In Section */}
        {(view === 'login' || view === 'register') && (
          <div className="pt-1 space-y-3">
            <div className="relative flex items-center justify-center">
              <span className="h-px flex-1 bg-[var(--er-border)]" />
              <span className="px-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--er-text-muted)]">
                {pickLang(lang, { en: 'or', hi: 'या', bn: 'অথবা', ta: 'அல்லது' })}
              </span>
              <span className="h-px flex-1 bg-[var(--er-border)]" />
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => void handleFirebaseGoogleSignIn()}
              className="er-press-btn min-h-[44px] w-full px-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/60 text-xs sm:text-sm font-bold text-[var(--er-text)] flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                />
              </svg>
              <span>
                {pickLang(lang, {
                  en: 'Continue with Google',
                  hi: 'Google के साथ जारी रखें',
                  bn: 'Google দিয়ে চালিয়ে যান',
                  ta: 'Google உடன் தொடரவும்',
                })}
              </span>
            </button>

            {Boolean(googleClientId) && (
              <div ref={googleBtnRef} className="hidden justify-center min-h-[40px]" />
            )}
          </div>
        )}

        {/* Guest Mode (Page) OR Back to Home (Modal) */}
        {mode === 'page' && onSkipGuest && (
          <div className="pt-2 border-t border-[var(--er-border)] text-center space-y-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={onSkipGuest}
              className="er-press-btn min-h-[42px] w-full px-4 rounded-xl border border-[var(--er-border)] bg-transparent hover:bg-[var(--er-card-alt)] text-xs sm:text-sm font-semibold text-[var(--er-text-secondary)] hover:text-[var(--er-text)] cursor-pointer"
            >
              {pickLang(lang, {
                en: 'Continue as Guest',
                hi: 'अतिथि (Guest) के रूप में जारी रखें',
                bn: 'অতিথি হিসেবে চালিয়ে যান',
                ta: 'விருந்தினராகத் தொடரவும்',
              })}
            </button>
            <p className="text-[11px] text-[var(--er-text-muted)]">
              {pickLang(lang, {
                en: 'Browse homepage, news & Government Jobs without an account',
                hi: 'बिना खाते के होमपेज, समाचार और सरकारी नौकरी देखें',
                bn: 'অ্যাকাউন্ট ছাড়াই হোমপেজ ও সরকারি চাকরি দেখুন',
                ta: 'கணக்கின்றி முகப்புப் பக்கம் & அரசு வேலைகளைப் பார்க்கலாம்',
              })}
            </p>
          </div>
        )}

        {mode === 'modal' && (onBackToHome || onClose) && (
          <div className="pt-1 text-center">
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if (onBackToHome) onBackToHome();
                else onClose?.();
              }}
              className="er-press-btn min-h-[40px] w-full px-4 rounded-xl border border-[var(--er-border)] bg-transparent hover:bg-[var(--er-card-alt)] text-xs font-semibold text-[var(--er-text-secondary)] hover:text-[var(--er-text)] cursor-pointer"
            >
              {pickLang(lang, {
                en: 'Back to Home',
                hi: 'होम पेज पर वापस जाएं',
                bn: 'হোমপেজে ফিরে যান',
                ta: 'முகப்புக்குத் திரும்பு',
              })}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  if (mode === 'modal') {
    return (
      <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
        {cardContent}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--er-bg)] text-[var(--er-text)] relative flex flex-col items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <img
        src={heroBlackGold}
        alt=""
        aria-hidden="true"
        className="fixed inset-0 w-full h-full object-cover opacity-15 pointer-events-none select-none"
      />
      <div aria-hidden="true" className="fixed inset-0 er-diagonal-pattern opacity-80 pointer-events-none" />

      <div className="relative z-10 w-full max-w-md space-y-5 my-auto">
        {/* Top Brand Masthead */}
        <div className="flex flex-col items-center text-center space-y-2">
          {branding?.logoUrl?.trim() ? (
            <div className="w-14 h-14 rounded-2xl overflow-hidden border border-white/30 bg-white flex items-center justify-center shadow-[0_12px_32px_rgba(37,99,235,0.28)]">
              <img
                src={branding.logoUrl}
                alt={branding.appName || 'ExamRatio'}
                className="w-full h-full object-cover"
              />
            </div>
          ) : (
            <div className="w-14 h-14 rounded-2xl bg-white flex items-center justify-center shadow-[0_12px_32px_rgba(37,99,235,0.28)] border border-[var(--er-border)]">
              <ExamRatioBrandLogo size={38} primaryColor={branding?.primaryColor || '#1D4ED8'} />
            </div>
          )}
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-[var(--er-text)]">
              EXAM<span className="text-[var(--er-accent-text)]">RATIO</span>
            </h1>
            <p className="text-xs font-semibold uppercase tracking-widest text-[var(--er-text-secondary)]">
              {pickLang(lang, {
                en: 'Practice Smart. Crack Exams.',
                hi: 'स्मार्ट अभ्यास • परीक्षा सफलता',
                bn: 'স্মার্ট অনুশীলন • পরীক্ষায় সাফল্য',
                ta: 'புத்திசாலி பயிற்சி • தேர்வு வெற்றி',
              })}
            </p>
          </div>
        </div>

        {cardContent}

        {onOpenAdmin && (
          <div className="text-center">
            <button
              type="button"
              onClick={onOpenAdmin}
              className="text-[11px] font-semibold text-[var(--er-text-muted)] hover:text-[var(--er-accent-text)] cursor-pointer transition-colors"
            >
              Admin Portal Sign In
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
