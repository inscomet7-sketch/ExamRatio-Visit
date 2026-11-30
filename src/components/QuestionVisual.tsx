import { pickLang } from '../data/i18n.ts';
import type { Language, VisualDiagramType } from '../types/exam.ts';

interface QuestionVisualProps {
  visualType?: VisualDiagramType | null;
  lang?: Language;
}

export function QuestionVisual({ visualType, lang = 'en' }: QuestionVisualProps) {
  if (!visualType) return null;

  if (visualType === 'venn_doctors_men_humans') {
    return (
      <div className="my-4 p-4 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card-alt)]">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="flex flex-col items-center p-2.5 rounded-xl bg-[var(--er-card)] border border-[var(--er-border)]">
            <svg viewBox="0 0 100 80" className="w-24 h-20 text-[var(--er-text)]">
              <circle cx="50" cy="40" r="34" fill="none" stroke="currentColor" strokeWidth="2" />
              <circle cx="40" cy="40" r="14" fill="none" stroke="var(--er-text-secondary)" strokeWidth="2" />
              <circle cx="58" cy="40" r="14" fill="none" stroke="#2563EB" strokeWidth="2" />
            </svg>
            <span className="text-xs font-semibold text-[var(--er-text-secondary)] mt-1">A</span>
          </div>
          <div className="flex flex-col items-center p-2.5 rounded-xl bg-[var(--er-card)] border border-[var(--er-border)]">
            <svg viewBox="0 0 100 80" className="w-24 h-20 text-[var(--er-text)]">
              <circle cx="50" cy="40" r="34" fill="none" stroke="currentColor" strokeWidth="2" />
              <circle cx="50" cy="40" r="22" fill="none" stroke="var(--er-text-secondary)" strokeWidth="2" />
              <circle cx="50" cy="40" r="10" fill="none" stroke="#2563EB" strokeWidth="2" />
            </svg>
            <span className="text-xs font-semibold text-[var(--er-text-secondary)] mt-1">B</span>
          </div>
          <div className="flex flex-col items-center p-2.5 rounded-xl bg-[var(--er-card)] border border-[var(--er-border)]">
            <svg viewBox="0 0 100 80" className="w-24 h-20 text-[var(--er-text)]">
              <circle cx="24" cy="42" r="14" fill="none" stroke="currentColor" strokeWidth="2" />
              <circle cx="50" cy="26" r="14" fill="none" stroke="var(--er-text-secondary)" strokeWidth="2" />
              <circle cx="74" cy="42" r="14" fill="none" stroke="#2563EB" strokeWidth="2" />
            </svg>
            <span className="text-xs font-semibold text-[var(--er-text-secondary)] mt-1">C</span>
          </div>
          <div className="flex flex-col items-center p-2.5 rounded-xl bg-[var(--er-card)] border border-[var(--er-border)]">
            <svg viewBox="0 0 100 80" className="w-24 h-20 text-[var(--er-text)]">
              <circle cx="50" cy="40" r="34" fill="none" stroke="currentColor" strokeWidth="2" />
              <circle cx="34" cy="40" r="12" fill="none" stroke="var(--er-text-secondary)" strokeWidth="2" />
              <circle cx="66" cy="40" r="12" fill="none" stroke="#2563EB" strokeWidth="2" />
            </svg>
            <span className="text-xs font-semibold text-[var(--er-text-secondary)] mt-1">D</span>
          </div>
        </div>
      </div>
    );
  }

  if (visualType === 'missing_grid_3x3') {
    const rows = [
      ['4', '5', '3', '23'],
      ['6', '4', '7', '31'],
      ['5', '7', '4', '?'],
    ];
    return (
      <div className="my-4 p-4 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card-alt)] flex justify-center">
        <div className="grid grid-cols-4 gap-2 max-w-xs w-full">
          {rows.flatMap((row, rIdx) =>
            row.map((cell, cIdx) => (
              <div
                key={`${rIdx}-${cIdx}`}
                className={`h-11 flex items-center justify-center rounded-xl font-mono-num font-semibold text-sm border ${
                  cell === '?'
                    ? 'bg-[#2563EB]/15 border-[#2563EB] text-[var(--er-accent-text)]'
                    : cIdx === 3
                    ? 'bg-[var(--er-bg)] border-[var(--er-border)] text-[var(--er-text)]'
                    : 'bg-[var(--er-card)] border-[var(--er-border)] text-[var(--er-text-secondary)]'
                }`}
              >
                {cell}
              </div>
            ))
          )}
        </div>
      </div>
    );
  }

  if (visualType === 'nonverbal_rotation') {
    return (
      <div className="my-4 p-4 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card-alt)] space-y-3">
        <div className="text-xs font-medium text-[var(--er-text-muted)]">
          {pickLang(lang, {
            en: 'Sequence',
            hi: 'अनुक्रम',
            bn: 'ক্রম',
            ta: 'வரிசை',
          })}
        </div>
        <div className="grid grid-cols-4 gap-2 max-w-md">
          <div className="flex flex-col items-center p-2 rounded-xl bg-[var(--er-card)] border border-[var(--er-border)]">
            <svg viewBox="0 0 60 60" className="w-12 h-12 text-[var(--er-text)]">
              <line x1="30" y1="48" x2="30" y2="14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
              <polyline points="22,22 30,14 38,22" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="16" cy="30" r="4" fill="#2563EB" />
            </svg>
            <span className="text-[11px] text-[var(--er-text-muted)] font-mono-num">1</span>
          </div>
          <div className="flex flex-col items-center p-2 rounded-xl bg-[var(--er-card)] border border-[var(--er-border)]">
            <svg viewBox="0 0 60 60" className="w-12 h-12 text-[var(--er-text)]">
              <line x1="12" y1="30" x2="46" y2="30" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
              <polyline points="38,22 46,30 38,38" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="30" cy="16" r="4" fill="#2563EB" />
            </svg>
            <span className="text-[11px] text-[var(--er-text-muted)] font-mono-num">2</span>
          </div>
          <div className="flex flex-col items-center p-2 rounded-xl bg-[var(--er-card)] border border-[var(--er-border)]">
            <svg viewBox="0 0 60 60" className="w-12 h-12 text-[var(--er-text)]">
              <line x1="30" y1="12" x2="30" y2="46" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
              <polyline points="22,38 30,46 38,38" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="44" cy="30" r="4" fill="#2563EB" />
            </svg>
            <span className="text-[11px] text-[var(--er-text-muted)] font-mono-num">3</span>
          </div>
          <div className="flex flex-col items-center justify-center p-2 rounded-xl bg-[#2563EB]/15 border border-[#2563EB]">
            <span className="text-lg font-bold text-[var(--er-accent-text)] font-mono-num">?</span>
            <span className="text-[11px] text-[var(--er-accent-text)] font-mono-num">4</span>
          </div>
        </div>
      </div>
    );
  }

  if (visualType === 'nonverbal_dice') {
    return (
      <div className="my-4 p-4 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card-alt)] flex items-center justify-center gap-6">
        <div className="flex flex-col items-center">
          <svg viewBox="0 0 100 100" className="w-24 h-24 text-[var(--er-text)]">
            <polygon points="50,12 86,28 50,44 14,28" fill="none" stroke="currentColor" strokeWidth="2.2" />
            <polygon points="14,28 50,44 50,86 14,70" fill="none" stroke="currentColor" strokeWidth="2.2" />
            <polygon points="50,44 86,28 86,70 50,86" fill="none" stroke="currentColor" strokeWidth="2.2" />
            <text x="50" y="32" textAnchor="middle" fill="#2563EB" fontSize="14" fontWeight="700">2</text>
            <text x="32" y="62" textAnchor="middle" fill="currentColor" fontSize="14" fontWeight="700">3</text>
            <text x="68" y="62" textAnchor="middle" fill="currentColor" fontSize="14" fontWeight="700">5</text>
          </svg>
          <span className="text-xs text-[var(--er-text-muted)]">
            {pickLang(lang, {
              en: 'Position I',
              hi: 'स्थिति I',
              bn: 'অবস্থান I',
              ta: 'நிலை I',
            })}
          </span>
        </div>
        <div className="flex flex-col items-center">
          <svg viewBox="0 0 100 100" className="w-24 h-24 text-[var(--er-text)]">
            <polygon points="50,12 86,28 50,44 14,28" fill="none" stroke="currentColor" strokeWidth="2.2" />
            <polygon points="14,28 50,44 50,86 14,70" fill="none" stroke="currentColor" strokeWidth="2.2" />
            <polygon points="50,44 86,28 86,70 50,86" fill="none" stroke="currentColor" strokeWidth="2.2" />
            <text x="50" y="32" textAnchor="middle" fill="#2563EB" fontSize="14" fontWeight="700">2</text>
            <text x="32" y="62" textAnchor="middle" fill="currentColor" fontSize="14" fontWeight="700">6</text>
            <text x="68" y="62" textAnchor="middle" fill="currentColor" fontSize="14" fontWeight="700">4</text>
          </svg>
          <span className="text-xs text-[var(--er-text-muted)]">
            {pickLang(lang, {
              en: 'Position II',
              hi: 'स्थिति II',
              bn: 'অবস্থান II',
              ta: 'நிலை II',
            })}
          </span>
        </div>
      </div>
    );
  }

  return null;
}
