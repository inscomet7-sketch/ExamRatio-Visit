import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  KeyRound,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { pickLang } from '../data/i18n.ts';
import { confirmFirebaseNewPassword, verifyFirebaseResetCode } from '../lib/firebase.ts';
import type { Language } from '../types/exam.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { playSoundEffect, triggerHaptic } from '../utils/soundEffects.ts';

interface ResetPasswordPageProps {
  oobCode: string;
  lang: Language;
  onDone: (prefillEmail?: string) => void;
  onRequestNewLink: () => void;
}

export function ResetPasswordPage({
  oobCode,
  lang,
  onDone,
  onRequestNewLink,
}: ResetPasswordPageProps) {
  const [verifying, setVerifying] = useState(true);
  const [verifyError, setVerifyError] = useState('');
  const [accountEmail, setAccountEmail] = useState('');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    let active = true;
    setVerifying(true);
    setVerifyError('');

    verifyFirebaseResetCode(oobCode)
      .then((email) => {
        if (!active) return;
        setAccountEmail(email || '');
      })
      .catch((err: unknown) => {
        if (!active) return;
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/expired-action-code') {
          setVerifyError(
            pickLang(lang, {
              en: 'This password recovery link has expired. Recovery links are valid for a limited time.',
              hi: 'यह पासवर्ड रिकवरी लिंक समाप्त हो चुका है। कृपया नया लिंक मांगें।',
              bn: 'এই পাসওয়ার্ড রিকভারি লিংকটির মেয়াদ শেষ হয়ে গেছে।',
              ta: 'இந்த கடவுச்சொல் மீட்பு இணைப்பு காலாவதியாகிவிட்டது.',
            })
          );
        } else {
          setVerifyError(
            pickLang(lang, {
              en: 'This password recovery link is invalid or has already been used.',
              hi: 'यह पासवर्ड रिकवरी लिंक अमान्य है या पहले ही उपयोग किया जा चुका है।',
              bn: 'এই পাসওয়ার্ড রিকভারি লিংকটি অবৈধ বা ইতিমধ্যে ব্যবহার করা হয়েছে।',
              ta: 'இந்த மீட்பு இணைப்பு தவறானது அல்லது ஏற்கனவே பயன்படுத்தப்பட்டது.',
            })
          );
        }
      })
      .finally(() => {
        if (active) setVerifying(false);
      });

    return () => {
      active = false;
    };
  }, [oobCode, lang]);

  const hasMinLen = newPassword.length >= 8;
  const hasUpper = /[A-Z]/.test(newPassword);
  const hasLower = /[a-z]/.test(newPassword);
  const hasDigit = /\d/.test(newPassword);
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;
  const isStrong = hasMinLen && hasUpper && hasLower && hasDigit;

  const strengthScore = [hasMinLen, hasUpper, hasLower, hasDigit].filter(Boolean).length;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!isStrong) {
      setSubmitError(
        pickLang(lang, {
          en: 'Please meet all password strength rules (8+ characters, uppercase, lowercase, and a number).',
          hi: 'कृपया पासवर्ड के सभी नियम पूरे करें (8+ अक्षर, बड़ा अक्षर, छोटा अक्षर और एक अंक)।',
          bn: 'পাসওয়ার্ডের সমস্ত শর্ত পূরণ করুন (৮+ অক্ষর, বড় হাতের, ছোট হাতের ও সংখ্যা)।',
          ta: 'அனைத்து கடவுச்சொல் விதிகளையும் பூர்த்தி செய்யவும்.',
        })
      );
      return;
    }

    if (!passwordsMatch) {
      setSubmitError(
        pickLang(lang, {
          en: 'Passwords do not match. Please enter the same password in both fields.',
          hi: 'दोनों पासवर्ड मेल नहीं खा रहे हैं। कृपया एक जैसा पासवर्ड दर्ज करें।',
          bn: 'পাসওয়ার্ড দুটি মিলছে না। অনুগ্রহ করে একই পাসওয়ার্ড লিখুন।',
          ta: 'கடவுச்சொற்கள் பொருந்தவில்லை.',
        })
      );
      return;
    }

    setSubmitting(true);
    try {
      const { email, idToken } = await confirmFirebaseNewPassword(oobCode, newPassword);
      if (idToken) {
        await fetch('/api/auth/firebase-password-sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-ExamRatio-Client': getOrCreateClientId(),
          },
          body: JSON.stringify({ idToken, newPassword }),
        }).catch(() => undefined);
      }

      playSoundEffect('correct');
      triggerHaptic(18);
      if (email) setAccountEmail(email);
      setCompleted(true);
    } catch (err: unknown) {
      playSoundEffect('wrong');
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/expired-action-code' || code === 'auth/invalid-action-code') {
        setSubmitError(
          pickLang(lang, {
            en: 'This recovery link expired or was already used. Please request a fresh recovery link.',
            hi: 'यह रिकवरी लिंक समाप्त हो चुका है या उपयोग किया जा चुका है। कृपया नया लिंक मांगें।',
            bn: 'এই রিকভারি লিংকটি মেয়াদোত্তীর্ণ বা ব্যবহৃত হয়েছে। নতুন লিংক অনুরোধ করুন।',
            ta: 'இந்த மீட்பு இணைப்பு காலாவதியாகிவிட்டது. புதிய இணைப்பைக் கோரவும்.',
          })
        );
      } else if (code === 'auth/weak-password') {
        setSubmitError('Please choose a stronger password (at least 8 characters with letters and numbers).');
      } else {
        setSubmitError(
          err instanceof Error && err.message
            ? err.message
            : 'Unable to update your password right now. Please try again.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--er-bg)] text-[var(--er-text)] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] shadow-2xl overflow-hidden">
        {/* Top Royal Header */}
        <div className="bg-gradient-to-r from-[#0F2557] via-[#1E40AF] to-[#2563EB] px-5 py-4 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5 text-white" />
            </span>
            <div>
              <div className="font-display text-base font-extrabold leading-tight">ExamRatio</div>
              <div className="text-[11px] text-blue-100">Account Password Recovery</div>
            </div>
          </div>
          <ShieldCheck className="w-5 h-5 text-blue-100 shrink-0" />
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {verifying && (
            <div className="py-10 text-center space-y-3">
              <Loader2 className="w-8 h-8 animate-spin text-[#2563EB] mx-auto" />
              <p className="text-sm font-semibold text-[var(--er-text)]">
                {pickLang(lang, {
                  en: 'Verifying your secure recovery link...',
                  hi: 'आपका सुरक्षित रिकवरी लिंक सत्यापित किया जा रहा है...',
                  bn: 'আপনার রিকভারি লিংক যাচাই করা হচ্ছে...',
                  ta: 'உங்கள் மீட்பு இணைப்பு சரிபார்க்கப்படுகிறது...',
                })}
              </p>
            </div>
          )}

          {!verifying && verifyError && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/30 flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h2 className="font-display text-sm font-extrabold text-[var(--er-text)]">
                    Recovery Link Unavailable
                  </h2>
                  <p className="text-xs text-[var(--er-text-secondary)] leading-relaxed">
                    {verifyError}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={onRequestNewLink}
                  className="er-btn-primary min-h-[46px] w-full rounded-xl text-sm font-bold cursor-pointer"
                >
                  Request New Recovery Link
                </button>
                <button
                  type="button"
                  onClick={() => onDone()}
                  className="min-h-[44px] w-full rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-bold text-[var(--er-text)] hover:border-[#2563EB]/60 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Sign In</span>
                </button>
              </div>
            </div>
          )}

          {!verifying && !verifyError && completed && (
            <div className="space-y-5 py-2 text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-500 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-lg font-extrabold text-[var(--er-text)]">
                  {pickLang(lang, {
                    en: 'Password Updated Successfully',
                    hi: 'पासवर्ड सफलतापूर्वक बदल दिया गया',
                    bn: 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে',
                    ta: 'கடவுச்சொல் வெற்றிகரமாக மாற்றப்பட்டது',
                  })}
                </h2>
                <p className="text-xs text-[var(--er-text-secondary)] leading-relaxed">
                  Your new password is active. Sign in now to continue your SSC &amp; Railway preparation.
                </p>
              </div>

              <button
                type="button"
                onClick={() => onDone(accountEmail || undefined)}
                className="er-btn-primary min-h-[48px] w-full rounded-xl text-sm font-bold cursor-pointer"
              >
                Continue to Sign In
              </button>
            </div>
          )}

          {!verifying && !verifyError && !completed && (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1">
                <h1 className="font-display text-lg font-extrabold text-[var(--er-text)] flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#2563EB] shrink-0" />
                  <span>
                    {pickLang(lang, {
                      en: 'Create New Password',
                      hi: 'नया पासवर्ड बनाएं',
                      bn: 'নতুন পাসওয়ার্ড তৈরি করুন',
                      ta: 'புதிய கடவுச்சொல்லை உருவாக்கவும்',
                    })}
                  </span>
                </h1>
                {accountEmail && (
                  <p className="text-xs text-[var(--er-text-secondary)]">
                    Resetting password for{' '}
                    <span className="font-semibold text-[var(--er-text)]">{accountEmail}</span>
                  </p>
                )}
              </div>

              {submitError && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-500 font-medium">
                  {submitError}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-[var(--er-text-secondary)] mb-1">
                  New Password
                </label>
                <div className="relative">
                  <input
                    type={showNew ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    autoComplete="new-password"
                    className="er-input min-h-[46px] pr-11 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNew((v) => !v)}
                    aria-label={showNew ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-2 text-[var(--er-text-muted)] hover:text-[var(--er-text)] cursor-pointer"
                  >
                    {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* Live Password Strength Meter */}
                <div className="mt-2 space-y-2">
                  <div className="grid grid-cols-4 gap-1">
                    {[1, 2, 3, 4].map((step) => (
                      <span
                        key={step}
                        className={`h-1.5 rounded-full transition-colors ${
                          strengthScore >= step
                            ? strengthScore === 4
                              ? 'bg-emerald-500'
                              : strengthScore >= 2
                              ? 'bg-[#2563EB]'
                              : 'bg-amber-500'
                            : 'bg-[var(--er-track)]'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                    <span className={hasMinLen ? 'text-emerald-500 font-semibold' : 'text-[var(--er-text-muted)]'}>
                      {hasMinLen ? '✓' : '•'} 8+ characters
                    </span>
                    <span className={hasUpper ? 'text-emerald-500 font-semibold' : 'text-[var(--er-text-muted)]'}>
                      {hasUpper ? '✓' : '•'} Uppercase (A-Z)
                    </span>
                    <span className={hasLower ? 'text-emerald-500 font-semibold' : 'text-[var(--er-text-muted)]'}>
                      {hasLower ? '✓' : '•'} Lowercase (a-z)
                    </span>
                    <span className={hasDigit ? 'text-emerald-500 font-semibold' : 'text-[var(--er-text-muted)]'}>
                      {hasDigit ? '✓' : '•'} Number (0-9)
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[var(--er-text-secondary)] mb-1">
                  Confirm New Password
                </label>
                <div className="relative">
                  <input
                    type={showConfirm ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    autoComplete="new-password"
                    className="er-input min-h-[46px] pr-11 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirm((v) => !v)}
                    aria-label={showConfirm ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-2 text-[var(--er-text-muted)] hover:text-[var(--er-text)] cursor-pointer"
                  >
                    {showConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {confirmPassword.length > 0 && !passwordsMatch && (
                  <p className="mt-1 text-[11px] font-medium text-red-500">
                    Passwords do not match.
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || !isStrong || !passwordsMatch}
                className="er-btn-primary min-h-[48px] w-full rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{submitting ? 'Updating Password...' : 'Save New Password'}</span>
              </button>

              <button
                type="button"
                onClick={() => onDone()}
                className="min-h-[40px] w-full text-xs font-semibold text-[var(--er-text-secondary)] hover:text-[var(--er-text)] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Cancel &amp; Back to Sign In</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
