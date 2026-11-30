import { useMemo, useState } from 'react';
import { ArrowRight, Check, Search, Shield, Target, TrainFront } from 'lucide-react';
import { pickLang } from '../data/i18n.ts';
import { EXAM_CATALOG } from '../data/topics.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { playSoundEffect, triggerHaptic } from '../utils/soundEffects.ts';
import type { ExamGroup, Language, StudentUser } from '../types/exam.ts';
import { ExamCategoryIcon } from './ExamCategoryIcon.tsx';

interface ExamSelectionScreenProps {
  lang: Language;
  studentUser: StudentUser;
  studentToken: string | null;
  isOnboarding?: boolean;
  onSaved: (updatedUser: StudentUser) => void;
  onCancel?: () => void;
}

const GROUP_LABELS: Record<ExamGroup, { en: string; hi: string }> = {
  railway: { en: 'Railway Exams (RRB)', hi: 'रेलवे परीक्षाएं (RRB)' },
  ssc: { en: 'SSC Exams', hi: 'SSC परीक्षाएं' },
  other: { en: 'Police & State Exams', hi: 'पुलिस व राज्य परीक्षाएं' },
};

export function ExamSelectionScreen({
  lang,
  studentUser,
  studentToken,
  isOnboarding = false,
  onSaved,
  onCancel,
}: ExamSelectionScreenProps) {
  const [selected, setSelected] = useState<string[]>(
    studentUser.selectedExams.length > 0 ? studentUser.selectedExams : ['RRB NTPC (Under Graduate)', 'SSC CGL']
  );
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const filteredByGroup = useMemo(() => {
    const q = search.trim().toLowerCase();
    const groups: ExamGroup[] = ['railway', 'ssc', 'other'];
    return groups.map((group) => ({
      group,
      items: EXAM_CATALOG.filter(
        (item) =>
          item.group === group &&
          (!q || item.label.toLowerCase().includes(q) || item.subLabel.toLowerCase().includes(q))
      ),
    }));
  }, [search]);

  const toggleExam = (label: string) => {
    playSoundEffect('click');
    triggerHaptic(8);
    setError('');
    setSelected((prev) =>
      prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]
    );
  };

  const handleSave = async () => {
    if (selected.length === 0) {
      setError(
        pickLang(lang, {
          en: 'Please select at least one exam to personalize your dashboard.',
          hi: 'कृपया कम से कम एक परीक्षा चुनें।',
          bn: 'অন্তত একটি পরীক্ষা নির্বাচন করুন।',
          ta: 'குறைந்தது ஒரு தேர்வையாவது தேர்ந்தெடுக்கவும்.',
        })
      );
      return;
    }

    setSaving(true);
    setError('');
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-ExamRatio-Client': getOrCreateClientId(),
      };
      if (studentToken) {
        headers.Authorization = `Bearer ${studentToken}`;
      }
      const res = await fetch('/api/auth/exams', {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          selectedExams: selected,
          targetExam: selected.slice(0, 2).join(', '),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'Could not save your exam selection.');
        return;
      }
      playSoundEffect('complete');
      triggerHaptic(14);
      onSaved(data.user as StudentUser);
    } catch {
      setError('Network error while saving exam selection.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--er-bg)] text-[var(--er-text)] py-8 px-4 sm:px-6 flex items-center justify-center">
      <div className="animate-section-enter w-full max-w-4xl rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] shadow-2xl overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#1D4ED8] via-[#2563EB] to-[#60A5FA]" />

        <div className="p-5 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#2563EB]/12 text-[var(--er-accent-text)] text-xs font-bold uppercase tracking-wider">
                <Target className="w-3.5 h-3.5" />
                <span>
                  {isOnboarding
                    ? pickLang(lang, {
                        en: 'Step 1 · Personalize Your Prep',
                        hi: 'चरण 1 · परीक्षा चुनें',
                        bn: 'ধাপ ১ · আপনার পরীক্ষা নির্বাচন',
                        ta: 'படி 1 · தேர்வுத் தேர்வு',
                      })
                    : pickLang(lang, {
                        en: 'Update Target Exams',
                        hi: 'लक्ष्य परीक्षाएं बदलें',
                        bn: 'লক্ষ্য পরীক্ষা পরিবর্তন',
                        ta: 'இலக்குத் தேர்வுகளை மாற்று',
                      })}
                </span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--er-text)]">
                {pickLang(lang, {
                  en: 'Which Exams Are You Preparing For?',
                  hi: 'आप किन परीक्षाओं की तैयारी कर रहे हैं?',
                  bn: 'আপনি কোন পরীক্ষার প্রস্তুতি নিচ্ছেন?',
                  ta: 'நீங்கள் எந்தத் தேர்வுகளுக்குத் தயாராகிறீர்கள்?',
                })}
              </h1>
              <p className="text-xs sm:text-sm text-[var(--er-text-secondary)]">
                {pickLang(lang, {
                  en: 'Select one or multiple exams. We tailor your Daily PYQs, CBT mocks & rankings accordingly — editable anytime in Settings.',
                  hi: 'एक या अधिक परीक्षाएं चुनें। इसके अनुसार आपके डेली पेपर व मॉक टेस्ट दिखेंगे।',
                  bn: 'এক বা একাধিক পরীক্ষা নির্বাচন করুন। পরে সেটিংস থেকে পরিবর্তন করা যাবে।',
                  ta: 'ஒன்று அல்லது அதற்கு மேற்பட்ட தேர்வுகளைத் தேர்ந்தெடுக்கவும்.',
                })}
              </p>
            </div>

            <div className="text-right shrink-0">
              <div className="text-xs font-semibold text-[var(--er-text-muted)]">Selected</div>
              <div className="font-mono-num text-2xl font-extrabold text-[var(--er-accent-text)]">
                {selected.length}
              </div>
            </div>
          </div>

          {/* Search Filter */}
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--er-text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={pickLang(lang, {
                en: 'Search RRB NTPC, SSC CGL, Group D, UP Police...',
                hi: 'RRB NTPC, SSC CGL, Group D, UP Police खोजें...',
                bn: 'RRB NTPC, SSC CGL, Group D খুঁজুন...',
                ta: 'RRB NTPC, SSC CGL, Group D தேடு...',
              })}
              className="min-h-[44px] w-full pl-10 pr-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] placeholder:text-[var(--er-text-muted)]"
            />
          </div>

          {/* Exam Groups */}
          <div className="space-y-6 max-h-[52vh] overflow-y-auto pr-1">
            {filteredByGroup.map(({ group, items }) => {
              if (items.length === 0) return null;
              return (
                <div key={group} className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[var(--er-accent-text)]">
                    {group === 'railway' ? (
                      <TrainFront className="w-4 h-4" />
                    ) : (
                      <Shield className="w-4 h-4" />
                    )}
                    <span>{lang === 'hi' ? GROUP_LABELS[group].hi : GROUP_LABELS[group].en}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {items.map((item) => {
                      const active = selected.includes(item.label);
                      return (
                        <button
                          key={item.code}
                          type="button"
                          onClick={() => toggleExam(item.label)}
                          className={`er-press-card text-left p-3.5 rounded-xl border flex items-start justify-between gap-2.5 cursor-pointer ${
                            active
                              ? 'border-[#2563EB] bg-[#2563EB]/10'
                              : 'border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/50'
                          }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <ExamCategoryIcon examCode={item.code} name={item.label} board={item.group} size="xs" />
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-[var(--er-text)] truncate">
                                {item.label}
                              </div>
                              <div className="text-[11px] text-[var(--er-text-muted)] mt-0.5">
                                {item.subLabel}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                              active
                                ? 'bg-[#2563EB] border-[#2563EB] text-white'
                                : 'border-[var(--er-border)] bg-[var(--er-card)] text-transparent'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/35 text-xs text-rose-500 font-medium">
              {error}
            </div>
          )}

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3 pt-2 border-t border-[var(--er-border)]">
            {onCancel && !isOnboarding && (
              <button
                type="button"
                onClick={onCancel}
                className="er-press-btn min-h-[46px] px-5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm font-semibold text-[var(--er-text)] cursor-pointer"
              >
                Cancel
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="er-btn-primary min-h-[46px] px-6 rounded-xl text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <span>
                {saving
                  ? 'Saving...'
                  : pickLang(lang, {
                      en: 'Save Target Exams & Continue',
                      hi: 'परीक्षाएं सहेजें व आगे बढ़ें',
                      bn: 'সংরক্ষণ করে এগিয়ে যান',
                      ta: 'சேமித்துத் தொடரவும்',
                    })}
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
