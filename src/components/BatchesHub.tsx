import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  Bell,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Layers,
  Loader2,
  Play,
  Radio,
  Search,
  Sparkles,
  Users,
  Video,
  X,
} from 'lucide-react';
import type {
  BatchClassItem,
  BatchCourse,
  BatchExamGroup,
  BatchLectureQuizAttemptSummary,
  BatchSyllabusTopic,
  BatchTeacherPlaylist,
  Language,
  LiveClassStream,
  Question,
  StudentUser,
} from '../types/exam.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { downloadProtectedPdf } from '../utils/pdfDownload.ts';
import { playSoundEffect } from '../utils/soundEffects.ts';
import { TeacherPromoThumbnail } from './TeacherPromoThumbnail.tsx';

interface BatchesHubProps {
  lang: Language;
  studentToken: string | null;
  studentUser: StudentUser | null;
  onOpenAuthModal: () => void;
}

const EXAM_GROUP_TABS: Array<{ id: 'all' | BatchExamGroup; label: string }> = [
  { id: 'all', label: 'All Exams' },
  { id: 'ssc', label: 'SSC Exams' },
  { id: 'railway', label: 'Railway Exams' },
  { id: 'other', label: 'Police, UPSC, State & Others' },
];

const EXAM_CATEGORY_PILLS: Array<{ id: string; label: string; match: string[] }> = [
  { id: 'all', label: 'All Exams', match: [] },
  { id: 'ssc_cgl', label: 'SSC CGL', match: ['ssc cgl'] },
  { id: 'ssc_chsl', label: 'SSC CHSL', match: ['ssc chsl'] },
  { id: 'ssc_mts', label: 'SSC MTS', match: ['ssc mts'] },
  { id: 'rrb_ntpc', label: 'Railway NTPC', match: ['ntpc'] },
  { id: 'rrb_group_d', label: 'Railway Group D', match: ['group d'] },
  { id: 'rrb_alp', label: 'RRB ALP', match: ['alp'] },
  { id: 'rrb_tech', label: 'RRB Technician', match: ['technician'] },
  { id: 'rpf', label: 'RPF', match: ['rpf'] },
  { id: 'up_police', label: 'UP Police', match: ['up police'] },
];

const SUBJECT_FILTER_PILLS = [
  'All Subjects',
  'Mathematics',
  'Reasoning',
  'General Awareness',
  'General Science',
  'English',
  'Hindi',
] as const;

const LIVE_NOTIFICATION_EXAMS = [
  'SSC CGL',
  'SSC CHSL',
  'SSC MTS',
  'SSC GD',
  'RRB NTPC',
  'RRB Group D',
  'UP Police',
  'UPSC & State PCS',
  'Banking',
] as const;

function extractYouTubeVideoId(url?: string | null, explicitId?: string | null): string | null {
  if (explicitId && /^[a-zA-Z0-9_-]{6,20}$/.test(explicitId)) return explicitId;
  if (!url) return null;
  const watchMatch = url.match(/[?&]v=([a-zA-Z0-9_-]{6,20})/);
  if (watchMatch) return watchMatch[1];
  const shortMatch = url.match(/youtu\.be\/([a-zA-Z0-9_-]{6,20})/);
  if (shortMatch) return shortMatch[1];
  const embedMatch = url.match(/embed\/([a-zA-Z0-9_-]{6,20})/);
  if (embedMatch && embedMatch[1] !== 'videoseries') return embedMatch[1];
  return null;
}

function getEmbedSrc(lecture: BatchClassItem | null, playlist?: BatchTeacherPlaylist | null): string | null {
  if (!lecture) return null;
  const vid = extractYouTubeVideoId(lecture.videoUrl, lecture.youtubeVideoId);
  if (vid) return `https://www.youtube.com/embed/${vid}?rel=0`;
  const listId = lecture.playlistId || playlist?.youtubePlaylistId;
  if (listId) return `https://www.youtube.com/embed/videoseries?list=${encodeURIComponent(listId)}&rel=0`;
  return null;
}

export function BatchesHub({
  lang,
  studentToken,
  studentUser,
  onOpenAuthModal,
}: BatchesHubProps) {
  const [batches, setBatches] = useState<BatchCourse[]>([]);
  const [featuredTeachers, setFeaturedTeachers] = useState<BatchTeacherPlaylist[]>([]);
  const [loading, setLoading] = useState(true);
  const [groupFilter, setGroupFilter] = useState<'all' | BatchExamGroup>('all');
  const [examCategoryFilter, setExamCategoryFilter] = useState<string>('all');
  const [subjectDirectoryFilter, setSubjectDirectoryFilter] = useState<string>('All Subjects');
  const [searchQuery, setSearchQuery] = useState('');

  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [batchDetail, setBatchDetail] = useState<BatchCourse | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [activeSubject, setActiveSubject] = useState<string>('');
  const [selectedTeacherId, setSelectedTeacherId] = useState<string | null>(null);
  const [activeLectureId, setActiveLectureId] = useState<string | null>(null);
  const [videoLoadError, setVideoLoadError] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<'lectures' | 'syllabus'>('lectures');
  const classroomRef = useRef<HTMLDivElement | null>(null);

  // Live classes & smart notifications
  const [liveStreams, setLiveStreams] = useState<LiveClassStream[]>([]);
  const [activeLiveStream, setActiveLiveStream] = useState<LiveClassStream | null>(null);
  const [notifPrefs, setNotifPrefs] = useState<string[]>([]);
  const [showNotifPrefs, setShowNotifPrefs] = useState(false);
  const [savingNotifPrefs, setSavingNotifPrefs] = useState(false);

  // 35-Question Post-Lecture Practice Quiz state
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizQuestions, setQuizQuestions] = useState<Question[]>([]);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizStartTime, setQuizStartTime] = useState(0);
  const [quizSubmitting, setQuizSubmitting] = useState(false);
  const [quizResult, setQuizResult] = useState<{
    score: number;
    total: number;
    correctCount: number;
    incorrectCount: number;
    accuracy: number;
    results: Array<{ questionId: string; selectedIndex: number | null; correctIndex: number; isCorrect: boolean }>;
  } | null>(null);
  const [lastQuizSummary, setLastQuizSummary] = useState<BatchLectureQuizAttemptSummary | null>(null);

  const [toastMsg, setToastMsg] = useState<string>('');

  const buildHeaders = useCallback(
    (json = false): Record<string, string> => {
      const h: Record<string, string> = { 'X-ExamRatio-Client': getOrCreateClientId() };
      if (json) h['Content-Type'] = 'application/json';
      if (studentToken) h.Authorization = `Bearer ${studentToken}`;
      return h;
    },
    [studentToken]
  );

  const loadBatchesAndLive = useCallback(async () => {
    setLoading(true);
    try {
      const [bRes, lRes, pRes] = await Promise.all([
        fetch('/api/batches', { credentials: 'include', headers: buildHeaders() }),
        fetch('/api/batches/live-classes', { credentials: 'include', headers: buildHeaders() }).catch(() => null),
        studentToken
          ? fetch('/api/batches/live-preferences', { credentials: 'include', headers: buildHeaders() }).catch(() => null)
          : Promise.resolve(null),
      ]);
      const bData = (await bRes.json().catch(() => null)) as {
        batches?: BatchCourse[];
        featuredTeachers?: BatchTeacherPlaylist[];
      } | null;
      if (bRes.ok && Array.isArray(bData?.batches)) {
        setBatches(bData.batches);
      }
      if (bRes.ok && Array.isArray(bData?.featuredTeachers)) {
        setFeaturedTeachers(bData.featuredTeachers);
      }
      if (lRes?.ok) {
        const lData = (await lRes.json().catch(() => null)) as { streams?: LiveClassStream[] } | null;
        if (Array.isArray(lData?.streams)) setLiveStreams(lData.streams);
      }
      if (pRes?.ok) {
        const pData = (await pRes.json().catch(() => null)) as {
          preferences?: { priorityExams?: string[]; enabled?: boolean };
        } | null;
        if (Array.isArray(pData?.preferences?.priorityExams)) {
          setNotifPrefs(pData.preferences.priorityExams);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [buildHeaders, studentToken]);

  useEffect(() => {
    void loadBatchesAndLive();
  }, [loadBatchesAndLive]);

  const loadCourseDetail = useCallback(
    async (batchId: string, opts?: { subject?: string; teacherId?: string }) => {
      setSelectedBatchId(batchId);
      setLoadingDetail(true);
      setVideoLoadError(false);
      try {
        const res = await fetch(`/api/batches/${encodeURIComponent(batchId)}`, {
          credentials: 'include',
          headers: buildHeaders(),
        });
        const data = (await res.json().catch(() => null)) as { batch?: BatchCourse } | null;
        if (res.ok && data?.batch) {
          const b = data.batch;
          setBatchDetail(b);

          // Auto-select subject (honor requested subject/teacher, else resume last watched, else first subject)
          const subjects = Array.isArray(b.subjects) && b.subjects.length > 0
            ? b.subjects
            : Array.from(new Set((b.teachers || []).map((t) => t.subject)));
          const lastWatchedCls = (b.classes || []).find((c) => c.id === b.lastWatchedClassId);
          const initialSubj =
            (opts?.subject && subjects.includes(opts.subject) ? opts.subject : null) ||
            (subjectDirectoryFilter !== 'All Subjects' && subjects.includes(subjectDirectoryFilter)
              ? subjectDirectoryFilter
              : null) ||
            lastWatchedCls?.subject ||
            subjects[0] ||
            '';
          setActiveSubject(initialSubj);

          const teachersForSubj = (b.teachers || []).filter((t) => t.subject === initialSubj);
          const initialTeacher =
            (opts?.teacherId ? teachersForSubj.find((t) => t.id === opts.teacherId) : null) ||
            teachersForSubj.find((t) => t.id === lastWatchedCls?.teacherPlaylistId) ||
            teachersForSubj[0] ||
            null;
          setSelectedTeacherId(initialTeacher?.id || null);

          const initialLectures = (b.classes || [])
            .filter((c) => !initialTeacher || c.teacherPlaylistId === initialTeacher.id)
            .sort((a, b2) => a.sortOrder - b2.sortOrder);
          const targetLecture =
            initialLectures.find((c) => c.id === b.lastWatchedClassId) || initialLectures[0] || null;
          setActiveLectureId(targetLecture?.id || null);
        }
      } finally {
        setLoadingDetail(false);
      }
    },
    [buildHeaders, subjectDirectoryFilter]
  );

  // Filtered catalog list
  const filteredBatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const activePill = EXAM_CATEGORY_PILLS.find((p) => p.id === examCategoryFilter);
    return batches.filter((b) => {
      if (groupFilter !== 'all' && (b.examGroup || 'other') !== groupFilter) return false;
      if (activePill && activePill.match.length > 0) {
        const hay = `${b.examFocus} ${b.title} ${b.examSlug || ''}`.toLowerCase();
        if (!activePill.match.some((m) => hay.includes(m))) return false;
      }
      if (subjectDirectoryFilter !== 'All Subjects') {
        const subjMatches = (b.subjects || []).some((s) =>
          s.toLowerCase().includes(subjectDirectoryFilter.toLowerCase())
        );
        if (!subjMatches) return false;
      }
      if (!q) return true;
      return `${b.title} ${b.examFocus} ${b.description} ${(b.subjects || []).join(' ')}`
        .toLowerCase()
        .includes(q);
    });
  }, [batches, groupFilter, examCategoryFilter, subjectDirectoryFilter, searchQuery]);

  // Unique showcase of 70/30 teacher playlists matching active directory filters
  const showcasedTeachers = useMemo(() => {
    const allowedBatchIds = new Set(filteredBatches.map((b) => b.id));
    const q = searchQuery.trim().toLowerCase();
    const seenKeys = new Set<string>();
    const subjectOrder = [
      'mathematics',
      'general awareness',
      'english',
      'reasoning',
      'general science',
    ];
    const teacherPriority = [
      'gagan pratap',
      'abhinay sharma',
      'rakesh yadav',
      'neetu singh',
      'parmar',
      'naveen',
      'vikramjeet',
      'sahil khandelwal',
      'deepak tirthyani',
    ];
    const scoreTeacher = (tp: BatchTeacherPlaylist): number => {
      const tLow = tp.teacherName.toLowerCase();
      const sLow = tp.subject.toLowerCase();
      const tIdx = teacherPriority.findIndex((p) => tLow.includes(p));
      const sIdx = subjectOrder.findIndex((s) => sLow.includes(s));
      const tScore = tIdx >= 0 ? (teacherPriority.length - tIdx) * 20 : 0;
      const sScore = sIdx >= 0 ? (subjectOrder.length - sIdx) * 5 : 0;
      return tScore + sScore;
    };

    const sortedPool = [...featuredTeachers].sort((a, b) => scoreTeacher(b) - scoreTeacher(a));
    const picked: BatchTeacherPlaylist[] = [];

    for (const tp of sortedPool) {
      if (allowedBatchIds.size > 0 && !allowedBatchIds.has(tp.batchId)) continue;
      if (
        subjectDirectoryFilter !== 'All Subjects' &&
        !tp.subject.toLowerCase().includes(subjectDirectoryFilter.toLowerCase())
      ) {
        continue;
      }
      if (
        q &&
        !`${tp.teacherName} ${tp.youtubeChannelName} ${tp.subject} ${tp.playlistTitle} ${tp.courseName || ''}`
          .toLowerCase()
          .includes(q)
      ) {
        continue;
      }
      const dedupeKey = `${tp.teacherName.toLowerCase()}::${tp.subject.toLowerCase()}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);
      picked.push(tp);
      if (picked.length >= 15) break;
    }
    return picked;
  }, [featuredTeachers, filteredBatches, subjectDirectoryFilter, searchQuery]);

  // Derived inside Course Detail
  const courseSubjects = useMemo(() => {
    if (!batchDetail) return [];
    if (Array.isArray(batchDetail.subjects) && batchDetail.subjects.length > 0) {
      return batchDetail.subjects;
    }
    return Array.from(new Set((batchDetail.teachers || []).map((t) => t.subject)));
  }, [batchDetail]);

  const subjectTeachers = useMemo(() => {
    if (!batchDetail) return [];
    return (batchDetail.teachers || []).filter((t) => t.subject === activeSubject);
  }, [batchDetail, activeSubject]);

  const selectedTeacher = useMemo(() => {
    return (
      subjectTeachers.find((t) => t.id === selectedTeacherId) || subjectTeachers[0] || null
    );
  }, [subjectTeachers, selectedTeacherId]);

  const playlistLectures = useMemo(() => {
    if (!batchDetail) return [];
    const list = (batchDetail.classes || []).filter((c) => {
      if (selectedTeacher) return c.teacherPlaylistId === selectedTeacher.id;
      return c.subject === activeSubject;
    });
    return [...list].sort((a, b) => a.sortOrder - b.sortOrder);
  }, [batchDetail, selectedTeacher, activeSubject]);

  const activeLecture = useMemo(() => {
    return playlistLectures.find((c) => c.id === activeLectureId) || playlistLectures[0] || null;
  }, [playlistLectures, activeLectureId]);

  const activeLectureIdx = playlistLectures.findIndex((c) => c.id === activeLecture?.id);

  const subjectSyllabus = useMemo(() => {
    if (!batchDetail) return [];
    return (batchDetail.syllabusTopics || [])
      .filter((t) => !activeSubject || t.subject === activeSubject)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [batchDetail, activeSubject]);

  const handleSelectSubject = (subj: string) => {
    playSoundEffect('click');
    setActiveSubject(subj);
    setVideoLoadError(false);
    const teachers = (batchDetail?.teachers || []).filter((t) => t.subject === subj);
    const firstTeacher = teachers[0] || null;
    setSelectedTeacherId(firstTeacher?.id || null);
    const firstLectures = (batchDetail?.classes || [])
      .filter((c) => (firstTeacher ? c.teacherPlaylistId === firstTeacher.id : c.subject === subj))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    setActiveLectureId(firstLectures[0]?.id || null);
  };

  const handleSelectTeacher = (teacher: BatchTeacherPlaylist) => {
    playSoundEffect('click');
    setSelectedTeacherId(teacher.id);
    setVideoLoadError(false);
    const lecs = (batchDetail?.classes || [])
      .filter((c) => c.teacherPlaylistId === teacher.id)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    setActiveLectureId(lecs[0]?.id || null);
  };

  const handleMarkLectureProgress = async (lecture: BatchClassItem, completed: boolean) => {
    if (!batchDetail) return;
    if (!studentUser) {
      onOpenAuthModal();
      return;
    }
    playSoundEffect('complete');
    try {
      const res = await fetch(
        `/api/batches/${encodeURIComponent(batchDetail.id)}/classes/${encodeURIComponent(lecture.id)}/progress`,
        {
          method: 'POST',
          credentials: 'include',
          headers: buildHeaders(true),
          body: JSON.stringify({
            watchedSeconds: (lecture.durationMinutes || 40) * 60,
            completed,
          }),
        }
      );
      const data = (await res.json().catch(() => null)) as {
        progressPercent?: number;
        completedCount?: number;
      } | null;
      if (res.ok) {
        setBatchDetail((prev) =>
          prev
            ? {
                ...prev,
                courseProgressPct: data?.progressPercent ?? prev.courseProgressPct,
                completedClassesCount: data?.completedCount ?? prev.completedClassesCount,
                lastWatchedClassId: lecture.id,
                classes: (prev.classes || []).map((c) =>
                  c.id === lecture.id ? { ...c, completed } : c
                ),
              }
            : null
        );
        setToastMsg(completed ? `Completed: ${lecture.title}` : 'Marked incomplete');
        window.setTimeout(() => setToastMsg(''), 2500);
      }
    } catch {
      // ignore transient progress save errors
    }
  };

  const handleToggleSyllabus = async (topic: BatchSyllabusTopic) => {
    if (!batchDetail) return;
    if (!studentUser) {
      onOpenAuthModal();
      return;
    }
    playSoundEffect('click');
    try {
      const res = await fetch(
        `/api/batches/${encodeURIComponent(batchDetail.id)}/syllabus/${encodeURIComponent(topic.id)}/toggle`,
        {
          method: 'POST',
          credentials: 'include',
          headers: buildHeaders(true),
        }
      );
      const data = (await res.json().catch(() => null)) as { completed?: boolean } | null;
      if (res.ok) {
        setBatchDetail((prev) =>
          prev
            ? {
                ...prev,
                syllabusTopics: (prev.syllabusTopics || []).map((st) =>
                  st.id === topic.id ? { ...st, completed: data?.completed ?? !st.completed } : st
                ),
              }
            : null
        );
      }
    } catch {
      // ignore
    }
  };

  const handleToggleLiveExamPref = async (examName: string) => {
    if (!studentUser) {
      onOpenAuthModal();
      return;
    }
    const next = notifPrefs.includes(examName)
      ? notifPrefs.filter((e) => e !== examName)
      : [...notifPrefs, examName];
    setNotifPrefs(next);
    setSavingNotifPrefs(true);
    try {
      await fetch('/api/batches/live-preferences', {
        method: 'PUT',
        credentials: 'include',
        headers: buildHeaders(true),
        body: JSON.stringify({ enabled: true, priorityExams: next }),
      });
    } finally {
      setSavingNotifPrefs(false);
    }
  };

  const handleOpenLectureQuiz = async (lecture: BatchClassItem) => {
    if (!batchDetail) return;
    playSoundEffect('click');
    setQuizOpen(true);
    setQuizLoading(true);
    setQuizResult(null);
    setQuizAnswers({});
    setQuizIdx(0);
    setLastQuizSummary(null);

    try {
      const res = await fetch(
        `/api/batches/${encodeURIComponent(batchDetail.id)}/classes/${encodeURIComponent(lecture.id)}/quiz`,
        {
          credentials: 'include',
          headers: buildHeaders(),
        }
      );
      const data = (await res.json().catch(() => null)) as {
        questions?: Question[];
        lastAttempt?: BatchLectureQuizAttemptSummary | null;
      } | null;
      if (res.ok && Array.isArray(data?.questions)) {
        setQuizQuestions(data.questions);
        setLastQuizSummary(data.lastAttempt || null);
        setQuizStartTime(Date.now());
      } else {
        setQuizQuestions([]);
      }
    } finally {
      setQuizLoading(false);
    }
  };

  const handleSubmitLectureQuiz = async () => {
    if (!batchDetail || !activeLecture) return;
    if (!studentUser) {
      onOpenAuthModal();
      return;
    }
    setQuizSubmitting(true);
    try {
      const elapsedSec = Math.max(5, Math.round((Date.now() - quizStartTime) / 1000));
      const res = await fetch(
        `/api/batches/${encodeURIComponent(batchDetail.id)}/classes/${encodeURIComponent(activeLecture.id)}/quiz/submit`,
        {
          method: 'POST',
          credentials: 'include',
          headers: buildHeaders(true),
          body: JSON.stringify({ answers: quizAnswers, timeTakenSec: elapsedSec }),
        }
      );
      const data = await res.json().catch(() => null);
      if (res.ok && data) {
        playSoundEffect('complete');
        setQuizResult(data);
        setBatchDetail((prev) =>
          prev
            ? {
                ...prev,
                classes: (prev.classes || []).map((c) =>
                  c.id === activeLecture.id
                    ? { ...c, quizAttempted: true, quizBestScore: data.score }
                    : c
                ),
              }
            : null
        );
      }
    } finally {
      setQuizSubmitting(false);
    }
  };

  // ===================== DETAIL COURSE LEARNING STUDIO VIEW =====================
  if (selectedBatchId) {
    const embedUrl = getEmbedSrc(activeLecture, selectedTeacher);

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setSelectedBatchId(null);
              setBatchDetail(null);
            }}
            className="min-h-[38px] px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card)] hover:border-[#2563EB] text-xs font-bold text-[var(--er-text)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to All 24 Free Exam Courses</span>
          </button>

          {batchDetail && (
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="text-[10px] font-bold uppercase text-[var(--er-text-muted)]">Course Progress</div>
                <div className="text-xs font-mono-num font-extrabold text-[var(--er-accent-text)]">
                  {batchDetail.courseProgressPct || 0}% ({batchDetail.completedClassesCount || 0}/{batchDetail.classCount || 0})
                </div>
              </div>
              <div className="w-24 h-2 rounded-full bg-[var(--er-track)] overflow-hidden">
                <div
                  className="h-full bg-emerald-500 transition-all"
                  style={{ width: `${batchDetail.courseProgressPct || 0}%` }}
                />
              </div>
            </div>
          )}
        </div>

        {toastMsg && (
          <div className="p-3 rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-xs font-bold text-emerald-600 dark:text-emerald-400">
            {toastMsg}
          </div>
        )}

        {loadingDetail || !batchDetail ? (
          <div className="h-96 rounded-2xl er-skeleton border border-[var(--er-border)]" />
        ) : (
          <div className="space-y-5">
            {/* Course Header Banner */}
            <section
              className="relative overflow-hidden rounded-2xl p-5 sm:p-6 text-white"
              style={{ background: 'linear-gradient(135deg, #0B1E49 0%, #173B8F 55%, #1D4ED8 100%)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-extrabold uppercase tracking-wider">
                <span className="px-2.5 py-0.5 rounded bg-amber-400/20 text-amber-300 border border-amber-300/35">
                  {batchDetail.examFocus} · 100% FREE COURSE
                </span>
                <span className="px-2.5 py-0.5 rounded bg-white/10 text-blue-100">
                  {batchDetail.teacherCount || (batchDetail.teachers || []).length} Verified Educators · {batchDetail.classCount || 0} Lectures
                </span>
              </div>
              <h1 className="font-display text-xl sm:text-2xl font-extrabold mt-2">{batchDetail.title}</h1>
              <p className="text-xs sm:text-sm text-blue-100/90 mt-1 max-w-3xl">{batchDetail.description}</p>

              {/* Subject Tabs strictly scoped to this Exam */}
              <div className="mt-4 pt-3 border-t border-white/15 flex items-center gap-2 overflow-x-auto pb-1">
                {courseSubjects.map((subj) => {
                  const active = subj === activeSubject;
                  return (
                    <button
                      key={subj}
                      type="button"
                      onClick={() => handleSelectSubject(subj)}
                      className={`min-h-[36px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? 'bg-white text-[#0B1E49] shadow-md'
                          : 'bg-white/10 hover:bg-white/20 text-white'
                      }`}
                    >
                      {subj}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Isolated Multi-Teacher Playlists for Active Subject */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wider text-[var(--er-text-secondary)]">
                  Select Educator &amp; Complete Isolated Playlist — {activeSubject} ({subjectTeachers.length} Educators)
                </h2>
                <span className="text-[11px] text-[var(--er-text-muted)]">
                  70% Educator Credit · 30% ExamRatio Platform
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {subjectTeachers.map((teacher) => {
                  const isSelected = selectedTeacher?.id === teacher.id;
                  return (
                    <div
                      key={teacher.id}
                      className={`p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between gap-3 ${
                        isSelected
                          ? 'border-[#2563EB] bg-[#2563EB]/8 ring-2 ring-[#2563EB]/25'
                          : 'border-[var(--er-border)] bg-[var(--er-card)] hover:border-[#2563EB]/50'
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div
                          onClick={() => handleSelectTeacher(teacher)}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') handleSelectTeacher(teacher);
                          }}
                          className="cursor-pointer"
                        >
                          <TeacherPromoThumbnail
                            teacher={teacher}
                            examFocus={batchDetail.examFocus}
                            compact
                          />
                        </div>

                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-extrabold text-[var(--er-text)] truncate">
                              {teacher.playlistTitle}
                            </div>
                            <a
                              href={teacher.youtubeChannelUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[11px] font-semibold text-[var(--er-accent-text)] hover:underline inline-flex items-center gap-1 truncate max-w-full"
                            >
                              <span className="truncate">{teacher.youtubeChannelName}</span>
                              <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                            </a>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                              teacher.completionStatus === 'Completed'
                                ? 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400'
                                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {teacher.completionStatus}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                          <span className="px-2 py-0.5 rounded bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-accent-text)]">
                            {teacher.batchMode}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-text-secondary)]">
                            {teacher.language}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-[var(--er-card-alt)] border border-[var(--er-border)] font-mono-num text-[var(--er-text)]">
                            {teacher.lectureCount} Lectures
                          </span>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-[var(--er-border)] space-y-2">
                        <div className="flex items-center justify-between text-[10px] font-semibold text-[var(--er-text-muted)]">
                          <span>70% {teacher.teacherName}</span>
                          <span>30% ExamRatio</span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[var(--er-track)] overflow-hidden flex">
                          <div className="h-full bg-[#2563EB]" style={{ width: `${teacher.creditEducatorPct || 70}%` }} />
                          <div className="h-full bg-amber-500" style={{ width: `${teacher.creditPlatformPct || 30}%` }} />
                        </div>
                        <div className="flex items-center gap-2 pt-0.5">
                          <button
                            type="button"
                            onClick={() => {
                              handleSelectTeacher(teacher);
                              classroomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                            className={`flex-1 min-h-[34px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                              isSelected
                                ? 'er-btn-primary'
                                : 'border border-[#2563EB]/45 bg-[#2563EB]/10 text-[var(--er-accent-text)] hover:bg-[#2563EB] hover:text-white'
                            }`}
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>{isSelected ? 'Watching Playlist' : 'Watch Lectures'}</span>
                          </button>
                          {teacher.youtubePlaylistUrl && (
                            <a
                              href={teacher.youtubePlaylistUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[34px] px-2.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-[11px] font-bold text-[var(--er-text)] inline-flex items-center justify-center gap-1 hover:border-[#2563EB]"
                              title="Open Playlist on YouTube"
                            >
                              <span>YouTube</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* In-App Video Classroom + Playlist Sidebar */}
            <div ref={classroomRef} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left: Player + Actions */}
              <div className="lg:col-span-7 space-y-4">
                <div className="rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] overflow-hidden shadow-sm">
                  {activeLecture && embedUrl && !videoLoadError && activeLecture.availabilityStatus !== 'unavailable' ? (
                    <div className="aspect-video w-full bg-black">
                      <iframe
                        key={activeLecture.id}
                        src={embedUrl}
                        title={activeLecture.title}
                        className="w-full h-full"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        onError={() => setVideoLoadError(true)}
                      />
                    </div>
                  ) : (
                    <div className="aspect-video w-full bg-[#0B1E49] text-white p-6 flex flex-col items-center justify-center text-center gap-3">
                      <Video className="w-10 h-10 text-amber-400" />
                      <div className="text-sm font-bold">
                        {activeLecture?.title || 'Select a lecture to start watching'}
                      </div>
                      <p className="text-xs text-blue-100/80 max-w-md">
                        If embedding is restricted by the channel owner, open the verified lecture directly on YouTube.
                      </p>
                      {(activeLecture?.videoUrl || selectedTeacher?.youtubePlaylistUrl) && (
                        <a
                          href={activeLecture?.videoUrl || selectedTeacher?.youtubePlaylistUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="er-btn-primary px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <span>Watch on YouTube</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  )}

                  {activeLecture && (
                    <div className="p-4 sm:p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold">
                        <span className="text-[var(--er-accent-text)]">
                          Lecture #{activeLecture.sortOrder} · {activeLecture.subject}
                          {activeLecture.topicTag ? ` · ${activeLecture.topicTag}` : ''}
                        </span>
                        <span className="text-[var(--er-text-muted)] font-mono-num">
                          {activeLecture.durationMinutes} min · {activeLecture.instructorName}
                        </span>
                      </div>

                      <h3 className="font-display text-base sm:text-lg font-extrabold text-[var(--er-text)]">
                        {activeLecture.title}
                      </h3>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--er-border)]">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => void handleMarkLectureProgress(activeLecture, !activeLecture.completed)}
                            className={`min-h-[38px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                              activeLecture.completed
                                ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-600 dark:text-emerald-400'
                                : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text)] hover:border-[#2563EB]'
                            }`}
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>{activeLecture.completed ? 'Completed' : 'Mark Completed'}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleOpenLectureQuiz(activeLecture)}
                            className="er-btn-primary min-h-[38px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>35Q Practice Quiz</span>
                          </button>

                          {activeLecture.notesPdfId && (
                            <button
                              type="button"
                              onClick={() =>
                                void downloadProtectedPdf({
                                  url: `/api/study-pdfs/${encodeURIComponent(activeLecture.notesPdfId!)}/download`,
                                  fallbackFilename: `${activeLecture.subject}_Notes.pdf`,
                                  token: studentToken,
                                })
                              }
                              className="min-h-[38px] px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-bold text-[var(--er-text)] inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                              <span>Notes PDF</span>
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={activeLectureIdx <= 0}
                            onClick={() => {
                              if (activeLectureIdx > 0) {
                                setActiveLectureId(playlistLectures[activeLectureIdx - 1].id);
                                setVideoLoadError(false);
                              }
                            }}
                            className="min-h-[36px] px-3 rounded-lg border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-bold disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" />
                            <span>Prev</span>
                          </button>
                          <button
                            type="button"
                            disabled={activeLectureIdx < 0 || activeLectureIdx >= playlistLectures.length - 1}
                            onClick={() => {
                              if (activeLectureIdx < playlistLectures.length - 1) {
                                setActiveLectureId(playlistLectures[activeLectureIdx + 1].id);
                                setVideoLoadError(false);
                              }
                            }}
                            className="min-h-[36px] px-3 rounded-lg border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-bold disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <span>Next</span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Lecture Sequence 1..N + Syllabus Tracker Tabs */}
              <div className="lg:col-span-5 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] overflow-hidden">
                <div className="grid grid-cols-2 border-b border-[var(--er-border)] bg-[var(--er-card-alt)]">
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('lectures')}
                    className={`py-3 text-xs font-extrabold uppercase tracking-wider cursor-pointer border-b-2 ${
                      activeSubTab === 'lectures'
                        ? 'border-[#2563EB] text-[var(--er-accent-text)] bg-[var(--er-card)]'
                        : 'border-transparent text-[var(--er-text-muted)]'
                    }`}
                  >
                    Playlist Lectures ({playlistLectures.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSubTab('syllabus')}
                    className={`py-3 text-xs font-extrabold uppercase tracking-wider cursor-pointer border-b-2 ${
                      activeSubTab === 'syllabus'
                        ? 'border-[#2563EB] text-[var(--er-accent-text)] bg-[var(--er-card)]'
                        : 'border-transparent text-[var(--er-text-muted)]'
                    }`}
                  >
                    Syllabus &amp; Notes ({subjectSyllabus.length})
                  </button>
                </div>

                <div className="max-h-[540px] overflow-y-auto p-3 space-y-2">
                  {activeSubTab === 'lectures' ? (
                    playlistLectures.map((cls, idx) => {
                      const isCurrent = activeLecture?.id === cls.id;
                      return (
                        <div
                          key={cls.id}
                          onClick={() => {
                            playSoundEffect('click');
                            setActiveLectureId(cls.id);
                            setVideoLoadError(false);
                          }}
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              setActiveLectureId(cls.id);
                              setVideoLoadError(false);
                            }
                          }}
                          className={`p-3 rounded-xl border transition-colors cursor-pointer flex items-start justify-between gap-2.5 ${
                            isCurrent
                              ? 'border-[#2563EB] bg-[#2563EB]/10'
                              : 'border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/50'
                          }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <span
                              className={`w-7 h-7 rounded-lg text-xs font-mono-num font-bold flex items-center justify-center shrink-0 ${
                                cls.completed
                                  ? 'bg-emerald-500 text-white'
                                  : isCurrent
                                  ? 'bg-[#2563EB] text-white'
                                  : 'bg-[var(--er-card)] border border-[var(--er-border)] text-[var(--er-text-secondary)]'
                              }`}
                            >
                              {cls.completed ? '✓' : idx + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-[var(--er-text)] leading-snug">
                                {cls.title}
                              </div>
                              <div className="flex items-center gap-2 text-[10px] text-[var(--er-text-muted)] mt-0.5 font-mono-num">
                                <span>{cls.durationMinutes} min</span>
                                {cls.quizAttempted && (
                                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                                    · Quiz: {cls.quizBestScore}/35
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <Play className="w-4 h-4 text-[var(--er-accent-text)] shrink-0 mt-1" />
                        </div>
                      );
                    })
                  ) : subjectSyllabus.length === 0 ? (
                    <div className="p-6 text-center text-xs text-[var(--er-text-muted)]">
                      Syllabus tracker topics for {activeSubject} will appear here.
                    </div>
                  ) : (
                    subjectSyllabus.map((topic) => (
                      <div
                        key={topic.id}
                        className="p-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] flex items-center justify-between gap-2.5"
                      >
                        <button
                          type="button"
                          onClick={() => void handleToggleSyllabus(topic)}
                          className="flex items-start gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <span
                            className={`w-5 h-5 rounded border flex items-center justify-center shrink-0 mt-0.5 ${
                              topic.completed
                                ? 'bg-emerald-500 border-emerald-500 text-white'
                                : 'bg-[var(--er-card)] border-[var(--er-border)]'
                            }`}
                          >
                            {topic.completed && <CheckCircle2 className="w-3.5 h-3.5" />}
                          </span>
                          <div className="min-w-0">
                            <div className="text-[10px] font-bold uppercase text-[var(--er-accent-text)]">
                              {topic.chapterName}
                            </div>
                            <div className={`text-xs font-bold ${topic.completed ? 'line-through text-[var(--er-text-muted)]' : 'text-[var(--er-text)]'}`}>
                              {topic.topicTitle}
                            </div>
                          </div>
                        </button>
                        {topic.notesPdfId && (
                          <button
                            type="button"
                            onClick={() =>
                              void downloadProtectedPdf({
                                url: `/api/study-pdfs/${encodeURIComponent(topic.notesPdfId!)}/download`,
                                fallbackFilename: `${topic.chapterName}_Notes.pdf`,
                                token: studentToken,
                              })
                            }
                            className="p-2 rounded-lg border border-[var(--er-border)] bg-[var(--er-card)] text-[var(--er-accent-text)] cursor-pointer shrink-0"
                            title="Download Topic Notes PDF"
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 35-Question Post-Lecture Practice Quiz Modal */}
        {quizOpen && activeLecture && (
          <div
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="35 Question Lecture Quiz"
          >
            <div className="w-full max-w-3xl max-h-[92vh] overflow-hidden rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] shadow-2xl flex flex-col">
              <div className="px-5 py-3.5 bg-[#0B1E49] text-white flex items-center justify-between gap-3 shrink-0">
                <div className="min-w-0">
                  <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                    Post-Lecture Practice Test · 35 Topic Questions
                  </div>
                  <h3 className="text-sm font-extrabold truncate">{activeLecture.title}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setQuizOpen(false)}
                  aria-label="Close quiz"
                  className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-4">
                {quizLoading ? (
                  <div className="py-12 text-center space-y-2">
                    <Loader2 className="w-8 h-8 animate-spin mx-auto text-[var(--er-accent-text)]" />
                    <div className="text-xs font-semibold text-[var(--er-text-secondary)]">
                      Preparing 35 topic-relevant practice questions...
                    </div>
                  </div>
                ) : quizResult ? (
                  <div className="space-y-4">
                    <div className="p-5 rounded-2xl border border-[#2563EB]/40 bg-blue-500/8 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <div className="text-xs font-extrabold uppercase text-[var(--er-accent-text)]">Quiz Scorecard</div>
                        <div className="font-display text-2xl sm:text-3xl font-extrabold font-mono-num text-[var(--er-text)] mt-1">
                          {quizResult.correctCount} / {quizResult.total} Correct ({quizResult.accuracy}%)
                        </div>
                        <div className="text-xs text-[var(--er-text-secondary)] mt-1">
                          Incorrect: {quizResult.incorrectCount} · Topic: {activeLecture.topicTag || activeLecture.subject}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setQuizResult(null);
                          setQuizAnswers({});
                          setQuizIdx(0);
                          setQuizStartTime(Date.now());
                        }}
                        className="er-btn-primary px-4 py-2 rounded-xl text-xs font-bold cursor-pointer"
                      >
                        Retake 35Q Quiz
                      </button>
                    </div>

                    <div className="space-y-3">
                      {quizQuestions.map((q, idx) => {
                        const r = quizResult.results.find((item) => item.questionId === q.id);
                        return (
                          <div key={q.id} className="p-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] space-y-2 text-xs">
                            <div className="flex items-center justify-between font-bold">
                              <span>Q{idx + 1}. {lang === 'hi' && q.questionHi ? q.questionHi : q.questionEn}</span>
                              <span className={r?.isCorrect ? 'text-emerald-500' : 'text-rose-500'}>
                                {r?.isCorrect ? 'Correct' : 'Review'}
                              </span>
                            </div>
                            <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                              Correct Answer: {q.optionsEn[q.correctIndex]}
                            </div>
                            <div className="text-[11px] text-[var(--er-text-secondary)]">{q.explanationEn}</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : quizQuestions.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[var(--er-text-muted)]">
                    No quiz questions found for this lecture.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {lastQuizSummary && (
                      <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        Previous Best: {lastQuizSummary.score}/{lastQuizSummary.totalQuestions} ({lastQuizSummary.accuracy}% accuracy)
                      </div>
                    )}

                    <div className="flex items-center justify-between text-xs font-mono-num">
                      <span className="font-bold text-[var(--er-accent-text)]">
                        Question {quizIdx + 1} of {quizQuestions.length}
                      </span>
                      <span className="text-[var(--er-text-muted)]">
                        Answered: {Object.keys(quizAnswers).length}/{quizQuestions.length}
                      </span>
                    </div>

                    {/* Quick 35-Q Number Strip */}
                    <div className="flex items-center gap-1 overflow-x-auto pb-1">
                      {quizQuestions.map((q, idx) => {
                        const ans = quizAnswers[q.id] !== undefined;
                        const curr = idx === quizIdx;
                        return (
                          <button
                            key={q.id}
                            type="button"
                            onClick={() => setQuizIdx(idx)}
                            className={`w-7 h-7 rounded-lg text-[10px] font-mono-num font-bold shrink-0 cursor-pointer border ${
                              curr
                                ? 'bg-[#2563EB] text-white border-[#2563EB]'
                                : ans
                                ? 'bg-emerald-500 text-white border-emerald-500'
                                : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-secondary)]'
                            }`}
                          >
                            {idx + 1}
                          </button>
                        );
                      })}
                    </div>

                    {(() => {
                      const q = quizQuestions[quizIdx];
                      const opts = lang === 'hi' && q.optionsHi ? q.optionsHi : q.optionsEn;
                      return (
                        <div className="space-y-3">
                          <div className="p-4 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-sm font-semibold text-[var(--er-text)]">
                            {lang === 'hi' && q.questionHi ? q.questionHi : q.questionEn}
                          </div>
                          <div className="space-y-2">
                            {opts.map((opt, oIdx) => {
                              const picked = quizAnswers[q.id] === oIdx;
                              return (
                                <button
                                  key={oIdx}
                                  type="button"
                                  onClick={() => {
                                    playSoundEffect('click');
                                    setQuizAnswers((prev) => ({ ...prev, [q.id]: oIdx }));
                                  }}
                                  className={`w-full text-left p-3 rounded-xl border text-xs sm:text-sm font-medium flex items-center gap-3 cursor-pointer ${
                                    picked
                                      ? 'border-[#2563EB] bg-[#2563EB]/12 text-[var(--er-text)]'
                                      : 'border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text-secondary)]'
                                  }`}
                                >
                                  <span
                                    className={`w-6 h-6 rounded-md font-mono-num text-xs font-bold flex items-center justify-center shrink-0 ${
                                      picked ? 'bg-[#2563EB] text-white' : 'bg-[var(--er-card)] border border-[var(--er-border)]'
                                    }`}
                                  >
                                    {['A', 'B', 'C', 'D'][oIdx]}
                                  </span>
                                  <span>{opt}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}

                    <div className="flex items-center justify-between pt-3 border-t border-[var(--er-border)]">
                      <button
                        type="button"
                        disabled={quizIdx === 0}
                        onClick={() => setQuizIdx((i) => Math.max(0, i - 1))}
                        className="min-h-[38px] px-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-bold disabled:opacity-40 cursor-pointer"
                      >
                        Previous
                      </button>
                      <div className="flex items-center gap-2">
                        {quizIdx < quizQuestions.length - 1 && (
                          <button
                            type="button"
                            onClick={() => setQuizIdx((i) => Math.min(quizQuestions.length - 1, i + 1))}
                            className="min-h-[38px] px-4 rounded-xl border border-[#2563EB] text-[var(--er-accent-text)] text-xs font-bold cursor-pointer"
                          >
                            Next Question
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={quizSubmitting}
                          onClick={() => void handleSubmitLectureQuiz()}
                          className="er-btn-primary min-h-[38px] px-4 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {quizSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>Submit Quiz</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ===================== MAIN 24-COURSE FREE PLATFORM DIRECTORY =====================
  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] p-5 sm:p-6 shadow-sm space-y-4">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#0B1E49] via-[#1D4ED8] to-[#F59E0B] absolute top-0 left-0 right-0" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
              100% FREE COMPETITIVE EXAMINATION LEARNING PLATFORM · 24 MAIN COURSES
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[var(--er-text)]">
              {lang === 'hi' ? 'निःशुल्क परीक्षा-वार संपूर्ण बैच एवं कोर्स' : 'Free Exam-Wise Learning Courses & Batches'}
            </h1>
            <p className="text-xs sm:text-sm text-[var(--er-text-secondary)]">
              Dedicated subject playlists by top educators with full attribution, syllabus tracker, PDF notes &amp; 35Q lecture quizzes.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowNotifPrefs((prev) => !prev)}
            className="min-h-[40px] px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB] text-xs font-bold text-[var(--er-text)] inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Bell className="w-4 h-4 text-[var(--er-accent-text)]" />
            <span>Live Class Alerts ({notifPrefs.length})</span>
          </button>
        </div>

        {/* Smart Live Notification Preferences Panel */}
        {showNotifPrefs && (
          <div className="p-4 rounded-xl border border-[#2563EB]/35 bg-blue-500/5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-[var(--er-text)]">
                Choose exams for Live Class Notifications (max 3-5 helpful alerts/day)
              </div>
              {savingNotifPrefs && <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--er-accent-text)]" />}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {LIVE_NOTIFICATION_EXAMS.map((examLabel) => {
                const active = notifPrefs.includes(examLabel);
                return (
                  <button
                    key={examLabel}
                    type="button"
                    onClick={() => void handleToggleLiveExamPref(examLabel)}
                    className={`px-3 py-1 rounded-lg border text-xs font-bold cursor-pointer ${
                      active
                        ? 'bg-[#2563EB] border-[#2563EB] text-white'
                        : 'bg-[var(--er-card)] border-[var(--er-border)] text-[var(--er-text-secondary)]'
                    }`}
                  >
                    {examLabel}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Group Tabs + Search */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center p-1 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] gap-1">
            {EXAM_GROUP_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  playSoundEffect('click');
                  setGroupFilter(tab.id);
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  groupFilter === tab.id
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 lg:max-w-xs">
            <Search className="w-4 h-4 text-[var(--er-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search SSC CGL, NTPC, Gagan Pratap..."
              className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs text-[var(--er-text)] focus:outline-none focus:border-[#2563EB]"
            />
          </div>
        </div>

        {/* Explicit Exam Category Quick Filter Pills */}
        <div className="space-y-2 pt-2 border-t border-[var(--er-border)]">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {EXAM_CATEGORY_PILLS.map((pill) => {
              const active = examCategoryFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    setExamCategoryFilter(pill.id);
                    if (pill.id !== 'all') setGroupFilter('all');
                  }}
                  className={`px-3 py-1.5 rounded-xl border text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#2563EB] border-[#2563EB] text-white'
                      : 'bg-[var(--er-card-alt)] border-[var(--er-border)] text-[var(--er-text-secondary)] hover:border-[#2563EB]/50'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          {/* Subject Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--er-text-muted)] mr-1 shrink-0">
              Subject:
            </span>
            {SUBJECT_FILTER_PILLS.map((subj) => {
              const active = subjectDirectoryFilter === subj;
              return (
                <button
                  key={subj}
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    setSubjectDirectoryFilter(subj);
                  }}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-[var(--er-card)] border-[var(--er-border)] text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                  }`}
                >
                  {subj}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Featured Teacher Playlists (70/30 Educator + ExamRatio Promotional Cards) */}
      {!loading && showcasedTeachers.length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm sm:text-base font-extrabold text-[var(--er-text)] flex items-center gap-2">
                <Users className="w-4 h-4 text-[var(--er-accent-text)]" />
                <span>Featured Subject Playlists · Top Free Educators</span>
              </h2>
              <p className="text-[11px] text-[var(--er-text-muted)]">
                70% Educator &amp; Course Branding · 30% ExamRatio Platform — 100% Free Video Classrooms
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {showcasedTeachers.slice(0, 9).map((tp) => (
              <article
                key={tp.id}
                className="p-3.5 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] hover:border-[#2563EB]/60 flex flex-col justify-between gap-3 shadow-xs transition-colors"
              >
                <div className="space-y-2.5">
                  <div
                    onClick={() =>
                      void loadCourseDetail(tp.batchId, { subject: tp.subject, teacherId: tp.id })
                    }
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        void loadCourseDetail(tp.batchId, { subject: tp.subject, teacherId: tp.id });
                      }
                    }}
                    className="cursor-pointer"
                  >
                    <TeacherPromoThumbnail teacher={tp} compact />
                  </div>
                  <div>
                    <h3 className="text-xs sm:text-sm font-extrabold text-[var(--er-text)] line-clamp-1">
                      {tp.playlistTitle}
                    </h3>
                    <div className="text-[11px] text-[var(--er-text-secondary)] truncate mt-0.5">
                      {tp.teacherName} · {tp.youtubeChannelName} ·{' '}
                      <span className="font-mono-num font-bold text-[var(--er-accent-text)]">
                        {tp.lectureCount} Lectures
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      playSoundEffect('click');
                      void loadCourseDetail(tp.batchId, { subject: tp.subject, teacherId: tp.id });
                    }}
                    className="er-btn-primary flex-1 min-h-[36px] px-3 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>Watch Lectures</span>
                  </button>
                  {tp.youtubePlaylistUrl && (
                    <a
                      href={tp.youtubePlaylistUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[36px] px-2.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-[11px] font-bold text-[var(--er-text)] inline-flex items-center justify-center gap-1"
                    >
                      <span>YouTube</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Live Classes Strip (only if verified live/upcoming streams exist) */}
      {liveStreams.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="font-display text-sm sm:text-base font-extrabold text-[var(--er-text)] inline-flex items-center gap-2">
            <Radio className="w-4 h-4 text-rose-500 animate-pulse" />
            <span>Live &amp; Upcoming Educator Sessions</span>
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {liveStreams.slice(0, 3).map((stream) => (
              <div
                key={stream.id}
                className="p-4 rounded-2xl border border-rose-500/35 bg-[var(--er-card)] flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-extrabold uppercase">
                    <span className="text-rose-500 inline-flex items-center gap-1">
                      <Radio className="w-3 h-3" /> {stream.status}
                    </span>
                    <span className="text-[var(--er-accent-text)]">{stream.examName}</span>
                  </div>
                  <div className="text-xs sm:text-sm font-bold text-[var(--er-text)] line-clamp-2">{stream.title}</div>
                  <div className="text-[11px] text-[var(--er-text-muted)]">
                    {stream.teacherName} · {stream.channelName}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveLiveStream(stream)}
                  className="er-btn-primary min-h-[36px] rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Watch Live Stream</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Course Cards Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-56 rounded-2xl er-skeleton border border-[var(--er-border)]" />
          ))}
        </div>
      ) : filteredBatches.length === 0 ? (
        <div className="p-8 rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] text-center text-sm text-[var(--er-text-secondary)]">
          No free courses match your filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredBatches.map((batch) => (
            <article
              key={batch.id}
              className="rounded-2xl border border-[var(--er-border)] bg-[var(--er-card)] hover:border-[#2563EB]/60 overflow-hidden flex flex-col justify-between shadow-xs transition-colors"
            >
              <div>
                <div
                  className="relative px-4 py-3.5 text-white overflow-hidden"
                  style={{ background: 'linear-gradient(135deg, #0B1E49 0%, #173B8F 60%, #1D4ED8 100%)' }}
                >
                  <svg
                    aria-hidden="true"
                    className="absolute right-0 top-0 h-full w-28 opacity-20 pointer-events-none"
                    viewBox="0 0 120 80"
                    fill="none"
                  >
                    <circle cx="96" cy="20" r="34" stroke="#F59E0B" strokeWidth="1.5" strokeDasharray="4 4" />
                    <circle cx="96" cy="20" r="18" stroke="#FFFFFF" strokeWidth="1" />
                  </svg>
                  <div className="relative z-10 flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider">
                    <span className="px-2 py-0.5 rounded bg-white/15 text-amber-300">{batch.examFocus}</span>
                    <span className="px-2 py-0.5 rounded bg-emerald-500/25 text-emerald-200 border border-emerald-400/35">
                      100% FREE
                    </span>
                  </div>
                  <h2 className="relative z-10 font-display text-sm sm:text-base font-extrabold mt-2 leading-snug line-clamp-2">
                    {batch.title}
                  </h2>
                </div>

                <div className="p-4 space-y-2.5">
                  <p className="text-xs text-[var(--er-text-secondary)] line-clamp-2 leading-relaxed">
                    {batch.description}
                  </p>

                  {Array.isArray(batch.subjects) && batch.subjects.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {batch.subjects.slice(0, 4).map((subj) => (
                        <span
                          key={subj}
                          className="px-2 py-0.5 rounded bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[10px] font-semibold text-[var(--er-text-secondary)]"
                        >
                          {subj}
                        </span>
                      ))}
                      {batch.subjects.length > 4 && (
                        <span className="px-2 py-0.5 rounded bg-[var(--er-card-alt)] text-[10px] font-semibold text-[var(--er-text-muted)]">
                          +{batch.subjects.length - 4} more
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between text-[11px] font-mono-num text-[var(--er-text-muted)] pt-1 border-t border-[var(--er-border)]">
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                      <span>{batch.teacherCount || 0} Educators</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Layers className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                      <span>{batch.classCount || 0} Lectures</span>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <BookOpen className="w-3.5 h-3.5 text-emerald-500" />
                      <span>{batch.language}</span>
                    </span>
                  </div>
                </div>
              </div>

              <div className="px-4 pb-4">
                <button
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    void loadCourseDetail(batch.id);
                  }}
                  className="er-btn-primary min-h-[40px] w-full rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>Open Course &amp; Educators</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Live Stream Modal */}
      {activeLiveStream && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-3xl rounded-2xl bg-[var(--er-card)] border border-[var(--er-border)] overflow-hidden shadow-2xl">
            <div className="px-4 py-3 bg-[#0B1E49] text-white flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-extrabold uppercase text-rose-300">
                  {activeLiveStream.examName} · {activeLiveStream.teacherName}
                </div>
                <div className="text-xs sm:text-sm font-bold truncate">{activeLiveStream.title}</div>
              </div>
              <button
                type="button"
                onClick={() => setActiveLiveStream(null)}
                className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              <iframe
                src={`https://www.youtube.com/embed/${activeLiveStream.videoId}?rel=0`}
                title={activeLiveStream.title}
                className="w-full h-full"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
