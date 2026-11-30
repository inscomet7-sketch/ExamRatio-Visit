import { useEffect } from 'react';
import { ArrowRight } from 'lucide-react';
import heroBlackGold from '../assets/images/hero_black_gold_1795344880412.jpg';
import { pickLang } from '../data/i18n.ts';
import { prefersReducedMotion } from '../utils/navigationMotion.ts';
import type { BrandSettings, Language } from '../types/exam.ts';
import { ExamRatioBrandLogo } from './ExamRatioBrandLogo.tsx';

interface SplashScreenProps {
  lang: Language;
  branding?: BrandSettings | null;
  onFinish: () => void;
}

export function SplashScreen({ lang, branding, onFinish }: SplashScreenProps) {
  useEffect(() => {
    const duration = prefersReducedMotion() ? 220 : 900;
    const timer = window.setTimeout(() => {
      onFinish();
    }, duration);
    return () => window.clearTimeout(timer);
  }, [onFinish]);

  const splashBg = branding?.splashBgColor?.trim() || '#1D4ED8';
  const accent = branding?.primaryColor?.trim() || '#2563EB';
  const appName = branding?.appName?.trim() || 'ExamRatio';
  const splashLogoUrl = branding?.splashLogoUrl?.trim() || branding?.logoUrl?.trim() || '';
  const customTagline = branding?.tagline?.trim();

  return (
    <div
      className="fixed inset-0 z-50 text-white flex flex-col items-center justify-center p-6 overflow-hidden"
      style={{
        background: `linear-gradient(155deg, ${splashBg} 0%, #0F2557 100%)`,
      }}
      role="status"
      aria-label={`${appName} Loading`}
    >
      <img
        src={heroBlackGold}
        alt=""
        aria-hidden="true"
        className="absolute inset-0 w-full h-full object-cover opacity-12 pointer-events-none select-none mix-blend-luminosity"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 er-diagonal-pattern opacity-40 pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute -top-24 -right-24 w-72 h-72 rounded-full blur-3xl pointer-events-none bg-white/15"
      />

      <div className="relative z-10 flex flex-col items-center text-center max-w-sm space-y-6 animate-pop-in">
        {/* Geometric Crest or Custom Remote Splash Logo */}
        <div className="relative">
          {splashLogoUrl ? (
            <div className="w-20 h-20 rounded-2xl overflow-hidden border-2 border-white/80 flex items-center justify-center bg-white shadow-xl">
              <img src={splashLogoUrl} alt={appName} className="w-full h-full object-cover" />
            </div>
          ) : (
            <div className="w-20 h-20 rounded-2xl bg-white text-[#1D4ED8] flex items-center justify-center shadow-[0_18px_48px_rgba(0,0,0,0.28)]">
              <ExamRatioBrandLogo size={52} primaryColor={accent} />
            </div>
          )}
          <div
            aria-hidden="true"
            className="absolute -bottom-1.5 -right-1.5 w-6 h-6 rounded-lg border-2 border-white"
            style={{ backgroundColor: accent }}
          />
        </div>

        <div className="space-y-2">
          <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            {appName.toUpperCase() === 'EXAMRATIO' ? (
              <>
                EXAM<span className="text-blue-200">RATIO</span>
              </>
            ) : (
              appName
            )}
          </h1>
          <p className="text-xs sm:text-sm font-semibold tracking-widest uppercase text-blue-100">
            {customTagline ||
              pickLang(lang, {
                en: 'Practice Smart. Crack Exams.',
                hi: 'स्मार्ट अभ्यास • परीक्षा सफलता',
                bn: 'স্মার্ট অনুশীলন • পরীক্ষায় সাফল্য',
                ta: 'புத்திசாலி பயிற்சி • தேர்வு வெற்றி',
              })}
          </p>
        </div>

        <div className="w-48 h-1.5 rounded-full bg-white/20 overflow-hidden">
          <div className="h-full w-full rounded-full origin-left animate-[erShimmer_1.1s_ease-in-out_infinite] bg-white" />
        </div>

        <button
          type="button"
          onClick={onFinish}
          className="er-press-btn px-4 py-2 rounded-xl border border-white/30 bg-white/15 text-xs font-semibold text-white hover:bg-white/25 inline-flex items-center gap-1.5 cursor-pointer backdrop-blur-xs"
        >
          <span>
            {pickLang(lang, {
              en: 'Skip',
              hi: 'आगे बढ़ें',
              bn: 'এগিয়ে যান',
              ta: 'தவிர்',
            })}
          </span>
          <ArrowRight className="w-3.5 h-3.5 text-white" />
        </button>
      </div>
    </div>
  );
}
