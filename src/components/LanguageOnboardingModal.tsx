import { useState } from 'react';
import { Check, Languages, ArrowRight } from 'lucide-react';
import { getActiveLanguages, pickLang } from '../data/i18n.ts';
import type { Language } from '../types/exam.ts';

interface LanguageOnboardingModalProps {
  open: boolean;
  initialLang: Language;
  onConfirm: (selectedLang: Language) => void;
}

export function LanguageOnboardingModal({
  open,
  initialLang,
  onConfirm,
}: LanguageOnboardingModalProps) {
  const [selected, setSelected] = useState<Language>(initialLang);

  if (!open) return null;
  const activeLanguages = getActiveLanguages();

  const heading = pickLang(selected, {
    en: 'Choose Your Preferred Language',
    hi: 'अपनी पसंदीदा भाषा चुनें',
    bn: 'আপনার পছন্দের ভাষা নির্বাচন করুন',
    ta: 'உங்கள் விருப்ப மொழியைத் தேர்ந்தெடுக்கவும்',
  });

  const subtitle = pickLang(selected, {
    en: `ExamRatio is available in ${activeLanguages.length} languages. You can change this anytime in Settings.`,
    hi: `ExamRatio ${activeLanguages.length} भाषाओं में उपलब्ध है। आप इसे कभी भी सेटिंग्स से बदल सकते हैं।`,
    bn: `ExamRatio ${activeLanguages.length}টি ভাষায় উপলব্ধ। যেকোনো সময় সেটিংস থেকে পরিবর্তন করা যাবে।`,
    ta: `ExamRatio ${activeLanguages.length} மொழிகளில் கிடைக்கிறது. அமைப்புகளில் எப்போது வேண்டுமானாலும் மாற்றலாம்.`,
  });

  const ctaLabel = pickLang(selected, {
    en: 'Continue to ExamRatio',
    hi: 'ExamRatio में आगे बढ़ें',
    bn: 'ExamRatio-তে এগিয়ে যান',
    ta: 'ExamRatio-வுக்குத் தொடரவும்',
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="er-lang-onboarding-title"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="animate-section-enter relative w-full max-w-lg rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] shadow-2xl overflow-hidden my-auto">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#60A5FA]" />

        <div className="p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
              <Languages className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase text-[var(--er-accent-text)]">
                <span>ExamRatio</span>
                <span aria-hidden="true">•</span>
                <span>SSC &amp; Railway</span>
              </div>
              <h1
                id="er-lang-onboarding-title"
                className="font-display text-xl sm:text-2xl font-bold text-[var(--er-text)] tracking-tight leading-snug"
              >
                {heading}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">{subtitle}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {activeLanguages.map((item) => {
              const active = selected === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setSelected(item.code)}
                  className={`er-press-card text-left p-4 rounded-xl border flex items-start justify-between gap-3 cursor-pointer ${
                    active
                      ? 'border-[#2563EB] bg-[#2563EB]/10'
                      : 'border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/50'
                  }`}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="text-base sm:text-lg font-bold text-[var(--er-text)] leading-tight">
                        {item.nativeName}
                      </span>
                      {item.nativeName !== item.englishName && (
                        <span className="text-xs text-[var(--er-text-muted)]">({item.englishName})</span>
                      )}
                    </div>
                    <p className="text-xs text-[var(--er-text-secondary)] line-clamp-2 leading-relaxed">
                      {item.sampleGreeting}
                    </p>
                  </div>
                  <span
                    className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                      active
                        ? 'bg-[#2563EB] border-[#2563EB] text-white'
                        : 'border-[var(--er-border)] bg-[var(--er-card)] text-transparent'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5 stroke-[2.75]" />
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onConfirm(selected)}
            className="er-btn-primary min-h-[48px] w-full px-5 py-3 rounded-xl text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>{ctaLabel}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
