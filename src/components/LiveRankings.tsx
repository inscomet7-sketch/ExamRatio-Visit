import { useCallback, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  CheckCircle2,
  Clock,
  Crown,
  Filter,
  Lock,
  Medal,
  RefreshCw,
  Trophy,
  Users,
} from 'lucide-react';
import { pickLang } from '../data/i18n.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { playSoundEffect } from '../utils/soundEffects.ts';
import { ExamCategoryIcon } from './ExamCategoryIcon.tsx';
import type { ExamConfig, Language, LeaderboardEntry, StudentAchievement } from '../types/exam.ts';

interface AchievementDefinition {
  code: string;
  title: string;
  description: string;
}

interface LiveRankingsProps {
  lang: Language;
  studentToken: string | null;
  onStartMock?: () => void;
}

function formatDurationShort(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m === 0) return `${rem}s`;
  return `${m}m ${String(rem).padStart(2, '0')}s`;
}

function AspirantAvatar({
  avatarUrl,
  displayName,
  size = 'md',
}: {
  avatarUrl?: string;
  displayName: string;
  size?: 'sm' | 'md';
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const dim = size === 'sm' ? 'w-8 h-8 rounded-lg text-xs' : 'w-10 h-10 rounded-xl text-sm';
  const initial = (displayName || 'S').trim().charAt(0).toUpperCase() || 'S';

  return (
    <div
      className={`${dim} bg-[#1D4ED8]/15 border border-[#2563EB]/35 text-[#2563EB] font-extrabold flex items-center justify-center shrink-0 overflow-hidden`}
    >
      {avatarUrl && !imgFailed ? (
        <img
          src={avatarUrl}
          alt={displayName}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
}

export function LiveRankings({ lang, studentToken, onStartMock }: LiveRankingsProps) {
  const [period, setPeriod] = useState<'today' | 'weekly' | 'all'>('all');
  const [examCode, setExamCode] = useState<string>('all');
  const [examConfigs, setExamConfigs] = useState<ExamConfig[]>([]);
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [myRank, setMyRank] = useState<number | null>(null);
  const [previousRank, setPreviousRank] = useState<number | null>(null);
  const [rankImprovement, setRankImprovement] = useState<number>(0);
  const [baselinePool, setBaselinePool] = useState<number>(25008);
  const [totalRealParticipants, setTotalRealParticipants] = useState<number>(0);
  const [effectiveTotalParticipants, setEffectiveTotalParticipants] = useState<number>(25008);
  const [loading, setLoading] = useState(true);

  const [unlocked, setUnlocked] = useState<StudentAchievement[]>([]);
  const [definitions, setDefinitions] = useState<AchievementDefinition[]>([]);
  const [achLoading, setAchLoading] = useState(true);

  useEffect(() => {
    fetch('/api/exam-configs', {
      headers: { 'X-ExamRatio-Client': getOrCreateClientId() },
    })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d?.configs)) {
          setExamConfigs(d.configs as ExamConfig[]);
        }
      })
      .catch(() => {});
  }, []);

  const loadLeaderboard = useCallback(
    async (selectedPeriod: 'today' | 'weekly' | 'all', selectedExam: string) => {
      setLoading(true);
      try {
        const headers: Record<string, string> = {
          'X-ExamRatio-Client': getOrCreateClientId(),
        };
        if (studentToken) headers.Authorization = `Bearer ${studentToken}`;
        const res = await fetch(
          `/api/leaderboard?period=${selectedPeriod}&examCode=${encodeURIComponent(selectedExam)}`,
          { headers }
        );
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          setEntries(Array.isArray(data.entries) ? data.entries : []);
          setMyRank(typeof data.myRank === 'number' ? data.myRank : null);
          setPreviousRank(typeof data.previousRank === 'number' ? data.previousRank : null);
          setRankImprovement(typeof data.rankImprovement === 'number' ? data.rankImprovement : 0);
          setBaselinePool(typeof data.baselinePool === 'number' ? data.baselinePool : 25008);
          setTotalRealParticipants(
            typeof data.totalRealParticipants === 'number'
              ? data.totalRealParticipants
              : Array.isArray(data.entries)
              ? data.entries.length
              : 0
          );
          setEffectiveTotalParticipants(
            typeof data.effectiveTotalParticipants === 'number'
              ? data.effectiveTotalParticipants
              : 25008
          );
        }
      } catch {
        // ignore transient errors
      } finally {
        setLoading(false);
      }
    },
    [studentToken]
  );

  const loadAchievements = useCallback(async () => {
    setAchLoading(true);
    try {
      const headers: Record<string, string> = {
        'X-ExamRatio-Client': getOrCreateClientId(),
      };
      if (studentToken) headers.Authorization = `Bearer ${studentToken}`;
      const res = await fetch('/api/achievements', { headers });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setUnlocked(Array.isArray(data.unlocked) ? data.unlocked : []);
        setDefinitions(Array.isArray(data.definitions) ? data.definitions : []);
      }
    } catch {
      // ignore
    } finally {
      setAchLoading(false);
    }
  }, [studentToken]);

  useEffect(() => {
    void loadLeaderboard(period, examCode);
  }, [loadLeaderboard, period, examCode]);

  useEffect(() => {
    void loadAchievements();
  }, [loadAchievements]);

  const topThree = entries.slice(0, 3);
  const unlockedCodes = new Set(unlocked.map((a) => a.code));

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="h-1 w-full bg-[#2563EB] absolute top-0 left-0 right-0" />
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-[#2563EB] text-white flex items-center justify-center shrink-0">
            <Trophy className="w-6 h-6" />
          </div>
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--er-text)]">
              {pickLang(lang, {
                en: 'Live Rankings & All-India Leaderboard',
                hi: 'लाइव रैंकिंग और ऑल-इंडिया लीडरबोर्ड',
                bn: 'লাইভ র‍্যাংকিং ও অল-ইন্ডিয়া লিডারবোর্ড',
                ta: 'நேரடி தரவரிசை & அகில இந்திய பட்டியல்',
              })}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] mt-0.5">
              {pickLang(lang, {
                en: 'Ranked strictly by Normalized Score, Accuracy %, and Completion Time across genuine test attempts.',
                hi: 'वास्तविक परीक्षा स्कोर, सटीकता (%) और समय के आधार पर लाइव रैंक और परसेंटाइल।',
                bn: 'প্রকৃত স্কোর, নির্ভুলতা ও সময়ের ভিত্তিতে র‍্যাংক এবং পারসেন্টাইল।',
                ta: 'உண்மையான மதிப்பெண், துல்லியம் & நேரத்தின் அடிப்படையில் தரவரிசை.',
              })}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-center">
          <div className="px-3.5 py-2 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-right">
            <div className="text-[10px] uppercase tracking-wider text-[var(--er-text-muted)]">
              Total Aspirant Pool
            </div>
            <div className="font-mono-num text-base font-extrabold text-[var(--er-text)]">
              {effectiveTotalParticipants.toLocaleString('en-IN')}
            </div>
            <div className="text-[10px] font-mono-num text-[var(--er-text-muted)]">
              {baselinePool.toLocaleString('en-IN')} baseline + {totalRealParticipants} live
            </div>
          </div>

          <div className="px-4 py-2 rounded-xl bg-[var(--er-card-alt)] border border-[#2563EB]/35 text-right">
            <div className="text-[10px] uppercase tracking-wider text-[var(--er-text-muted)]">Your Rank</div>
            <div className="flex items-center justify-end gap-1.5">
              <span className="font-mono-num text-lg font-extrabold text-[var(--er-accent-text)]">
                {myRank ? `#${myRank}` : 'Unranked'}
              </span>
              {rankImprovement > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-mono-num font-bold inline-flex items-center">
                  <ArrowUpRight className="w-3 h-3" />+{rankImprovement}
                </span>
              )}
            </div>
            {previousRank && (
              <div className="text-[10px] font-mono-num text-[var(--er-text-muted)]">
                Prev: #{previousRank}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              playSoundEffect('click');
              void loadLeaderboard(period, examCode);
            }}
            aria-label="Refresh rankings"
            className="er-press-icon min-h-[44px] min-w-[44px] rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text)] inline-flex items-center justify-center cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </section>

      {/* Period & Exam Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center p-1 rounded-xl bg-[var(--er-card)] border border-[var(--er-border)]">
            {(
              [
                ['all', pickLang(lang, { en: 'All Time', hi: 'कुल रैंक', bn: 'সর্বকালীন', ta: 'மொத்தம்' })],
                ['weekly', pickLang(lang, { en: 'This Week', hi: 'इस सप्ताह', bn: 'এই সপ্তাহ', ta: 'இந்த வாரம்' })],
                ['today', pickLang(lang, { en: 'Today', hi: 'आज', bn: 'আজ', ta: 'இன்று' })],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  playSoundEffect('click');
                  setPeriod(key);
                }}
                className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                  period === key
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--er-card)] border border-[var(--er-border)]">
            <Filter className="w-3.5 h-3.5 text-[var(--er-accent-text)] shrink-0" />
            <select
              aria-label="Filter leaderboard by exam"
              value={examCode}
              onChange={(e) => {
                playSoundEffect('click');
                setExamCode(e.target.value);
              }}
              className="bg-transparent text-xs font-bold text-[var(--er-text)] focus:outline-none cursor-pointer"
            >
              <option value="all" className="bg-[var(--er-card)] text-[var(--er-text)]">
                All Exams (Global Rank)
              </option>
              {examConfigs.map((cfg) => (
                <option key={cfg.examCode} value={cfg.examCode} className="bg-[var(--er-card)] text-[var(--er-text)]">
                  {cfg.shortName} — {cfg.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <span className="text-xs font-mono-num text-[var(--er-text-muted)] inline-flex items-center gap-1.5">
          <Users className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
          <span>
            {totalRealParticipants} real ranked participants · {effectiveTotalParticipants.toLocaleString('en-IN')}{' '}
            pool percentile base
          </span>
        </span>
      </div>

      {/* Honest Empty / Single Participant State */}
      {!loading && entries.length < 2 && (
        <div className="p-6 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-sm sm:text-base font-bold text-[var(--er-text)]">
              {entries.length === 0
                ? 'No Mock Attempts Recorded for This Filter Yet'
                : 'You Are Currently Leading — More Competitors Will Appear As Students Complete Mocks'}
            </h2>
            <p className="text-xs text-[var(--er-text-secondary)]">
              ExamRatio never fabricates fake leaderboard profiles. Ranks, marks, accuracy, time taken, and percentiles
              are computed from real submitted mocks against the {baselinePool.toLocaleString('en-IN')} initial baseline pool.
            </p>
          </div>
          {onStartMock && (
            <button
              type="button"
              onClick={onStartMock}
              className="er-btn-primary min-h-[44px] px-5 rounded-xl text-xs sm:text-sm shrink-0 cursor-pointer"
            >
              Take a Mock Test
            </button>
          )}
        </div>
      )}

      {/* Top 3 Podium Cards */}
      {topThree.length > 0 && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {topThree.map((entry, idx) => {
            const medalColors = [
              'border-[#2563EB] bg-[#2563EB]/12 text-[#2563EB]',
              'border-slate-400/60 bg-slate-400/10 text-slate-500 dark:text-slate-300',
              'border-amber-600/60 bg-amber-600/10 text-amber-600 dark:text-amber-400',
            ];
            const cls = medalColors[idx] || medalColors[2];
            return (
              <div
                key={entry.userId}
                className={`p-5 rounded-2xl border bg-[var(--er-card)] flex flex-col justify-between gap-4 ${
                  idx === 0 ? 'border-[#2563EB] shadow-[0_12px_32px_rgba(37,99,235,0.14)]' : 'border-[var(--er-border)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`px-3 py-1 rounded-lg border text-xs font-mono-num font-bold inline-flex items-center gap-1.5 ${cls}`}>
                      {idx === 0 ? <Crown className="w-3.5 h-3.5" /> : <Medal className="w-3.5 h-3.5" />}
                      Rank #{entry.rank}
                    </span>
                    {typeof entry.rankImprovement === 'number' && entry.rankImprovement > 0 && (
                      <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[10px] font-mono-num font-bold">
                        ↑ +{entry.rankImprovement}
                      </span>
                    )}
                  </div>
                  {entry.isCurrentUser && (
                    <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-500 text-[10px] font-bold uppercase">
                      You
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3 min-w-0">
                  <AspirantAvatar avatarUrl={entry.avatarUrl} displayName={entry.displayName} size="md" />
                  <div className="min-w-0">
                    <div className="text-base font-bold text-[var(--er-text)] truncate">{entry.displayName}</div>
                    <div className="text-xs text-[var(--er-text-muted)] truncate flex items-center gap-1.5">
                      <span>{entry.targetExam}</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 pt-3 border-t border-[var(--er-border)] text-center font-mono-num">
                  <div>
                    <div className="text-[10px] text-[var(--er-text-muted)]">Norm</div>
                    <div className="text-xs sm:text-sm font-bold text-[var(--er-accent-text)]">
                      {Number(entry.normalizedScore ?? 0).toFixed(1)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--er-text-muted)]">Acc</div>
                    <div className="text-xs sm:text-sm font-bold text-emerald-500">{entry.avgAccuracy}%</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--er-text-muted)]">Time</div>
                    <div className="text-xs font-bold text-[var(--er-text)]">
                      {formatDurationShort(entry.avgTimeTakenSec || 0)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[var(--er-text-muted)]">%tile</div>
                    <div className="text-xs sm:text-sm font-bold text-sky-400">
                      {Number(entry.percentile ?? 0).toFixed(1)}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Full Leaderboard Table */}
      {entries.length > 0 && (
        <section className="rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text-muted)] text-[11px] uppercase tracking-wider">
                  <th className="py-3 px-4">Rank</th>
                  <th className="py-3 px-4">Aspirant</th>
                  <th className="py-3 px-4">Target Exam</th>
                  <th className="py-3 px-4 text-right">Norm /100</th>
                  <th className="py-3 px-4 text-right">Best Marks</th>
                  <th className="py-3 px-4 text-right">Accuracy</th>
                  <th className="py-3 px-4 text-right">Avg Time</th>
                  <th className="py-3 px-4 text-right">Percentile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--er-border)]">
                {entries.map((e) => (
                  <tr
                    key={e.userId}
                    className={e.isCurrentUser ? 'bg-[#2563EB]/10 font-semibold' : 'hover:bg-[var(--er-card-alt)]/50'}
                  >
                    <td className="py-3 px-4 font-mono-num font-bold text-[var(--er-accent-text)] whitespace-nowrap">
                      <span>#{e.rank}</span>
                      {typeof e.rankImprovement === 'number' && e.rankImprovement > 0 && (
                        <span className="ml-1.5 text-[10px] text-emerald-400">↑+{e.rankImprovement}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-[var(--er-text)]">
                      <div className="flex items-center gap-2.5">
                        <AspirantAvatar avatarUrl={e.avatarUrl} displayName={e.displayName} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate">{e.displayName}</span>
                            {e.isCurrentUser && (
                              <span className="px-1.5 py-0.5 rounded bg-[#2563EB] text-white text-[10px] font-bold">
                                YOU
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[var(--er-text-muted)]">
                            {e.totalMocks} mocks
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[var(--er-text-secondary)]">
                      <div className="inline-flex items-center gap-2">
                        <ExamCategoryIcon name={e.targetExam} size="xs" />
                        <span>{e.targetExam}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-bold text-[var(--er-accent-text)]">
                      {Number(e.normalizedScore ?? 0).toFixed(1)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-[var(--er-text)]">{e.bestScore}</td>
                    <td className="py-3 px-4 text-right font-mono-num text-emerald-500">{e.avgAccuracy}%</td>
                    <td className="py-3 px-4 text-right font-mono-num text-[var(--er-text-secondary)] whitespace-nowrap">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 opacity-70" />
                        {formatDurationShort(e.avgTimeTakenSec || 0)}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num font-bold text-sky-400">
                      {Number(e.percentile ?? 0).toFixed(2)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Achievements Showcase */}
      <section className="p-5 sm:p-6 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-[var(--er-accent-text)]" />
            <h2 className="font-display text-base sm:text-lg font-bold text-[var(--er-text)]">
              {pickLang(lang, {
                en: 'Your Exam Achievements',
                hi: 'आपकी परीक्षा उपलब्धियाँ',
                bn: 'আপনার পরীক্ষার অর্জন',
                ta: 'உங்கள் தேர்வு சாதனைகள்',
              })}
            </h2>
          </div>
          <span className="text-xs font-mono-num font-bold text-[var(--er-accent-text)]">
            {unlocked.length} / {definitions.length || 6} Unlocked
          </span>
        </div>

        {achLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 rounded-xl er-skeleton" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {definitions.map((def) => {
              const isUnlocked = unlockedCodes.has(def.code);
              const record = unlocked.find((u) => u.code === def.code);
              return (
                <div
                  key={def.code}
                  className={`p-4 rounded-xl border flex items-start gap-3 ${
                    isUnlocked
                      ? 'border-[#2563EB]/55 bg-[#2563EB]/10'
                      : 'border-[var(--er-border)] bg-[var(--er-card-alt)] opacity-75'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      isUnlocked
                        ? 'bg-[#2563EB] text-white'
                        : 'bg-[var(--er-card)] border border-[var(--er-border)] text-[var(--er-text-muted)]'
                    }`}
                  >
                    {isUnlocked ? <CheckCircle2 className="w-5 h-5" /> : <Lock className="w-4 h-4" />}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[var(--er-text)]">{def.title}</div>
                    <p className="text-xs text-[var(--er-text-secondary)] mt-0.5 leading-snug">
                      {def.description}
                    </p>
                    {record && (
                      <div className="text-[10px] font-mono-num text-emerald-500 font-semibold mt-1.5">
                        Unlocked {new Date(record.unlockedAt).toLocaleDateString()}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
