import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookMarked,
  Bot,
  CalendarClock,
  Camera,
  CheckCircle2,
  Database,
  Download,
  Edit3,
  FileText,
  GraduationCap,
  Layers,
  LayoutGrid,
  Loader2,
  NotebookPen,
  Play,
  Plus,
  Radio,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { TeacherPromoThumbnail } from './TeacherPromoThumbnail.tsx';
import type {
  AiAutomationConfig,
  AiGenerationJob,
  BackupFileInfo,
  BatchCompletionStatus,
  BatchCourse,
  BatchExamGroup,
  BatchTeacherMode,
  HomeSectionConfig,
  LiveClassStream,
  NavMenuConfig,
  PremiumBook,
  QuarterlyReviewEntry,
  RemoteAppConfig,
  ShortNoteItem,
  StudyPdfItem,
} from '../types/exam.ts';
import type { AdminPanelSharedProps } from './AdminUpgradePanels.tsx';

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      const comma = res.indexOf(',');
      resolve(comma >= 0 ? res.slice(comma + 1) : res);
    };
    reader.onerror = () => reject(new Error('Unable to read PDF file.'));
    reader.readAsDataURL(file);
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Unable to read image file.'));
    reader.readAsDataURL(file);
  });
}

// =====================================================================
// 1. BATCHES & COURSES ADMIN PANEL
// =====================================================================
export function AdminBatchesPanel({
  adminToken,
  adminHeaders,
  notify,
  askConfirm,
}: AdminPanelSharedProps) {
  const [batches, setBatches] = useState<Array<BatchCourse & { enrolledCount?: number }>>([]);
  const [liveStreams, setLiveStreams] = useState<LiveClassStream[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [validating, setValidating] = useState(false);
  const [validationMsg, setValidationMsg] = useState('');

  const [batchForm, setBatchForm] = useState<{
    id: string;
    title: string;
    examFocus: string;
    examGroup: BatchExamGroup;
    examSlug: string;
    subjectsText: string;
    description: string;
    instructorName: string;
    language: string;
    published: boolean;
  }>({
    id: '',
    title: '',
    examFocus: 'SSC CGL',
    examGroup: 'ssc',
    examSlug: '',
    subjectsText: 'Mathematics, Reasoning, General Awareness, English',
    description: '',
    instructorName: 'Multi-Teacher Open Faculty',
    language: 'Bilingual (EN + HI)',
    published: true,
  });

  const [selectedBatchId, setSelectedBatchId] = useState<string>('');
  const [classForm, setClassForm] = useState({
    teacherPlaylistId: '',
    subject: 'Mathematics',
    title: '',
    instructorName: 'ExamRatio Faculty',
    channelName: '',
    videoUrl: '',
    notesTitle: '',
    durationMinutes: 45,
  });

  const [uploadingTeacherMedia, setUploadingTeacherMedia] = useState<
    'teacher_photo' | 'playlist_thumbnail' | null
  >(null);

  const [teacherForm, setTeacherForm] = useState<{
    id: string;
    subject: string;
    teacherName: string;
    youtubeChannelName: string;
    youtubeChannelUrl: string;
    playlistTitle: string;
    youtubePlaylistUrl: string;
    batchMode: BatchTeacherMode;
    language: string;
    completionStatus: BatchCompletionStatus;
    lectureCount: number;
    accentColor: string;
    courseName: string;
    teacherPhotoUrl: string;
    playlistThumbnailUrl: string;
    published: boolean;
  }>({
    id: '',
    subject: 'Mathematics',
    teacherName: '',
    youtubeChannelName: '',
    youtubeChannelUrl: 'https://www.youtube.com/',
    playlistTitle: '',
    youtubePlaylistUrl: '',
    batchMode: 'Foundation',
    language: 'Bilingual (EN + HI)',
    completionStatus: 'Ongoing',
    lectureCount: 0,
    accentColor: '#1D4ED8',
    courseName: '',
    teacherPhotoUrl: '',
    playlistThumbnailUrl: '',
    published: true,
  });

  const [liveForm, setLiveForm] = useState<{
    streamUrl: string;
    examSlug: string;
    examName: string;
    subject: string;
    teacherName: string;
    channelName: string;
    title: string;
    status: 'live' | 'upcoming' | 'ended';
  }>({
    streamUrl: '',
    examSlug: 'ssc_cgl',
    examName: 'SSC CGL',
    subject: 'Mathematics',
    teacherName: '',
    channelName: '',
    title: '',
    status: 'live',
  });

  const loadBatches = useCallback(async () => {
    if (!adminToken) return;
    setLoading(true);
    try {
      const res = await fetch('/api/admin/batches', { headers: adminHeaders() });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.batches)) {
        setBatches(data.batches);
        setLiveStreams(Array.isArray(data.liveStreams) ? data.liveStreams : []);
        if (!selectedBatchId && data.batches.length > 0) {
          setSelectedBatchId(data.batches[0].id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [adminToken, adminHeaders, selectedBatchId]);

  useEffect(() => {
    void loadBatches();
  }, [loadBatches]);

  const resetTeacherForm = (keepSubject?: string) => {
    setTeacherForm({
      id: '',
      subject: keepSubject || 'Mathematics',
      teacherName: '',
      youtubeChannelName: '',
      youtubeChannelUrl: 'https://www.youtube.com/',
      playlistTitle: '',
      youtubePlaylistUrl: '',
      batchMode: 'Foundation',
      language: 'Bilingual (EN + HI)',
      completionStatus: 'Ongoing',
      lectureCount: 0,
      accentColor: '#1D4ED8',
      courseName: '',
      teacherPhotoUrl: '',
      playlistThumbnailUrl: '',
      published: true,
    });
  };

  const handleSaveBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchForm.title.trim()) return;
    setBusy(true);
    try {
      const url = batchForm.id
        ? `/api/admin/batches/${encodeURIComponent(batchForm.id)}`
        : '/api/admin/batches';
      const method = batchForm.id ? 'PUT' : 'POST';
      const subjects = batchForm.subjectsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch(url, {
        method,
        headers: adminHeaders(true),
        body: JSON.stringify({
          ...batchForm,
          subjects: subjects.length > 0 ? subjects : ['Mathematics', 'Reasoning', 'General Awareness'],
          isFree: true,
          priceInr: 0,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('err', data.error || 'Could not save course.');
        return;
      }
      notify('ok', batchForm.id ? 'Free course updated.' : 'New free course created.');
      setBatchForm({
        id: '',
        title: '',
        examFocus: 'SSC CGL',
        examGroup: 'ssc',
        examSlug: '',
        subjectsText: 'Mathematics, Reasoning, General Awareness, English',
        description: '',
        instructorName: 'Multi-Teacher Open Faculty',
        language: 'Bilingual (EN + HI)',
        published: true,
      });
      await loadBatches();
    } finally {
      setBusy(false);
    }
  };

  const handleUploadTeacherMedia = async (
    file: File,
    kind: 'teacher_photo' | 'playlist_thumbnail'
  ) => {
    setUploadingTeacherMedia(kind);
    try {
      const dataUrl = await fileToDataUrl(file);
      const res = await fetch('/api/admin/batches/upload-media', {
        method: 'POST',
        headers: adminHeaders(true),
        body: JSON.stringify({ imageBase64: dataUrl, kind }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        notify('err', data.error || 'Image upload failed.');
        return;
      }
      if (kind === 'teacher_photo') {
        setTeacherForm((f) => ({ ...f, teacherPhotoUrl: data.url }));
        notify('ok', 'Teacher photo uploaded cleanly.');
      } else {
        setTeacherForm((f) => ({ ...f, playlistThumbnailUrl: data.url }));
        notify('ok', 'Custom 70/30 thumbnail uploaded cleanly.');
      }
    } finally {
      setUploadingTeacherMedia(null);
    }
  };

  const handleSaveTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatchId || !teacherForm.teacherName.trim() || !teacherForm.playlistTitle.trim()) return;
    setBusy(true);
    try {
      const isEdit = Boolean(teacherForm.id);
      const url = isEdit
        ? `/api/admin/batches/${encodeURIComponent(selectedBatchId)}/teachers/${encodeURIComponent(teacherForm.id)}`
        : `/api/admin/batches/${encodeURIComponent(selectedBatchId)}/teachers`;
      const method = isEdit ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: adminHeaders(true),
        body: JSON.stringify({
          ...teacherForm,
          teacherPhotoUrl: teacherForm.teacherPhotoUrl.trim() || null,
          playlistThumbnailUrl: teacherForm.playlistThumbnailUrl.trim() || null,
          courseName: teacherForm.courseName.trim() || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('err', data.error || 'Could not save teacher playlist.');
        return;
      }
      notify('ok', isEdit ? 'Teacher playlist & branding updated.' : 'Teacher playlist added (70% Educator / 30% Platform credit).');
      resetTeacherForm(teacherForm.subject);
      await loadBatches();
    } finally {
      setBusy(false);
    }
  };

  const handleAddClass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBatchId || !classForm.title.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/batches/${encodeURIComponent(selectedBatchId)}/classes`, {
        method: 'POST',
        headers: adminHeaders(true),
        body: JSON.stringify(classForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('err', data.error || 'Failed to add lecture.');
        return;
      }
      notify('ok', 'Lecture added to course schedule.');
      setClassForm({
        teacherPlaylistId: classForm.teacherPlaylistId,
        subject: classForm.subject,
        title: '',
        instructorName: classForm.instructorName,
        channelName: '',
        videoUrl: '',
        notesTitle: '',
        durationMinutes: 45,
      });
      await loadBatches();
    } finally {
      setBusy(false);
    }
  };

  const handleAddLiveStream = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveForm.streamUrl.trim() || !liveForm.teacherName.trim() || !liveForm.title.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/admin/batches/live-classes', {
        method: 'POST',
        headers: adminHeaders(true),
        body: JSON.stringify(liveForm),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify('err', data.error || 'Failed to save live class stream.');
        return;
      }
      notify('ok', 'Live stream published (duplicate video IDs automatically prevented).');
      setLiveForm((f) => ({ ...f, streamUrl: '', title: '' }));
      await loadBatches();
    } finally {
      setBusy(false);
    }
  };

  const handleValidatePlaylists = async () => {
    setValidating(true);
    setValidationMsg('');
    try {
      const res = await fetch('/api/admin/batches/validate-playlists', {
        method: 'POST',
        headers: adminHeaders(),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setValidationMsg(data.message || `Checked ${data.checked ?? 0} videos.`);
        notify('ok', data.message || 'Playlist validation finished.');
        await loadBatches();
      } else {
        notify('err', data.error || 'Playlist validation failed.');
      }
    } finally {
      setValidating(false);
    }
  };

  const activeBatch = batches.find((b) => b.id === selectedBatchId) || batches[0] || null;

  return (
    <div className="space-y-6 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-[#0B1630] border border-[#1E335E]">
        <div>
          <h2 className="text-sm font-extrabold text-white">
            100% Free Competitive Courses · Multi-Teacher Playlists &amp; Live Streams
          </h2>
          <p className="text-[11px] text-slate-400">
            All courses are free for students. Manage 24+ exam batches, isolated teacher YouTube playlists, live streams, and run availability checks.
          </p>
        </div>
        <button
          type="button"
          disabled={validating}
          onClick={() => void handleValidatePlaylists()}
          className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
        >
          {validating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldCheck className="w-3.5 h-3.5" />}
          <span>{validating ? 'Checking Playlists...' : 'Validate Playlists Availability'}</span>
        </button>
      </div>

      {validationMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-emerald-300 font-semibold">
          {validationMsg}
        </div>
      )}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={(e) => void handleSaveBatch(e)}
          className="lg:col-span-5 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-[#38BDF8]" />
              <span>{batchForm.id ? 'Edit Free Course' : 'Create Free Exam Course'}</span>
            </h2>
            {batchForm.id && (
              <button
                type="button"
                onClick={() =>
                  setBatchForm({
                    id: '',
                    title: '',
                    examFocus: 'SSC CGL',
                    examGroup: 'ssc',
                    examSlug: '',
                    subjectsText: 'Mathematics, Reasoning, General Awareness, English',
                    description: '',
                    instructorName: 'Multi-Teacher Open Faculty',
                    language: 'Bilingual (EN + HI)',
                    published: true,
                  })
                }
                className="px-2 py-1 rounded border border-[#1E335E] text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
            )}
          </div>
          <input
            type="text"
            required
            value={batchForm.title}
            onChange={(e) => setBatchForm({ ...batchForm, title: e.target.value })}
            placeholder="Course Title (e.g. SSC CGL Complete Free Course)"
            className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={batchForm.examGroup}
              onChange={(e) => setBatchForm({ ...batchForm, examGroup: e.target.value as BatchExamGroup })}
              className="min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
            >
              <option value="ssc">SSC Exams</option>
              <option value="railway">Railway Exams</option>
              <option value="other">Other State/Central Exams</option>
            </select>
            <input
              type="text"
              value={batchForm.examFocus}
              onChange={(e) => setBatchForm({ ...batchForm, examFocus: e.target.value })}
              placeholder="Exam Name (e.g. SSC CGL)"
              className="min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
            />
          </div>
          <input
            type="text"
            value={batchForm.subjectsText}
            onChange={(e) => setBatchForm({ ...batchForm, subjectsText: e.target.value })}
            placeholder="Subjects (comma-separated: Mathematics, Reasoning, General Awareness, English)"
            className="w-full min-h-[38px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
          />
          <textarea
            rows={2}
            value={batchForm.description}
            onChange={(e) => setBatchForm({ ...batchForm, description: e.target.value })}
            placeholder="Course syllabus coverage, open multi-teacher playlists..."
            className="w-full p-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-bold">
              100% FREE COURSE
            </span>
            <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={batchForm.published}
                onChange={(e) => setBatchForm({ ...batchForm, published: e.target.checked })}
              />
              <span>Published</span>
            </label>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[40px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>{batchForm.id ? 'Update Free Course' : 'Create Free Course'}</span>
          </button>
        </form>

        <div className="lg:col-span-7 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-white">Exam Courses ({batches.length})</h3>
            <button
              type="button"
              onClick={() => void loadBatches()}
              className="px-2.5 py-1.5 rounded-lg border border-[#1E335E] text-slate-300 inline-flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>

          <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
            {batches.map((b) => {
              const selected = activeBatch?.id === b.id;
              return (
                <div
                  key={b.id}
                  onClick={() => setSelectedBatchId(b.id)}
                  className={`p-3.5 rounded-xl border cursor-pointer transition-colors ${
                    selected
                      ? 'bg-[#2563EB]/15 border-[#38BDF8]'
                      : 'bg-[#060D1E] border-[#1E335E] hover:border-[#38BDF8]/40'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-white text-sm">{b.title}</div>
                      <div className="font-mono-num text-[11px] text-slate-400">
                        {(b.examGroup || 'ssc').toUpperCase()} · {b.examFocus} · 100% FREE ·{' '}
                        {b.teacherCount ?? b.teachers?.length ?? 0} teachers · {b.classCount ?? b.classes?.length ?? 0} lectures
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() =>
                          setBatchForm({
                            id: b.id,
                            title: b.title,
                            examFocus: b.examFocus,
                            examGroup: b.examGroup || 'ssc',
                            examSlug: b.examSlug || '',
                            subjectsText: (b.subjects || []).join(', '),
                            description: b.description,
                            instructorName: b.instructorName,
                            language: b.language,
                            published: b.published,
                          })
                        }
                        className="px-2.5 py-1 rounded-lg border border-[#38BDF8]/40 bg-[#2563EB]/20 text-[#38BDF8] font-semibold cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          askConfirm(
                            'Delete Course',
                            `Delete "${b.title}" and all attached teacher playlists & lectures?`,
                            'Delete Course',
                            async () => {
                              const r = await fetch(`/api/admin/batches/${encodeURIComponent(b.id)}`, {
                                method: 'DELETE',
                                headers: adminHeaders(),
                              });
                              if (r.ok) {
                                notify('ok', 'Course deleted.');
                                await loadBatches();
                              }
                            }
                          )
                        }
                        className="p-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-300 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Selected Course: Teachers/Playlists & Lectures */}
      {activeBatch && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Add or Edit Teacher Playlist + Photo / 70-30 Thumbnail */}
          <form
            onSubmit={(e) => void handleSaveTeacher(e)}
            className="lg:col-span-5 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-[#38BDF8]" />
                <span>
                  {teacherForm.id ? 'Edit Teacher Playlist' : 'Add Teacher Playlist'} · {activeBatch.examFocus}
                </span>
              </h3>
              {teacherForm.id && (
                <button
                  type="button"
                  onClick={() => resetTeacherForm()}
                  className="px-2 py-1 rounded border border-[#1E335E] text-slate-300 cursor-pointer"
                >
                  Cancel Edit
                </button>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={teacherForm.subject}
                onChange={(e) => setTeacherForm({ ...teacherForm, subject: e.target.value })}
                placeholder="Subject (Mathematics)"
                className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              />
              <select
                value={teacherForm.batchMode}
                onChange={(e) => setTeacherForm({ ...teacherForm, batchMode: e.target.value as BatchTeacherMode })}
                className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              >
                <option value="Foundation">Foundation</option>
                <option value="Complete Batch">Complete Batch</option>
                <option value="Revision">Revision</option>
                <option value="Practice">Practice</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={teacherForm.teacherName}
                onChange={(e) => setTeacherForm({ ...teacherForm, teacherName: e.target.value })}
                placeholder="Educator Name"
                className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              />
              <input
                type="text"
                value={teacherForm.youtubeChannelName}
                onChange={(e) => setTeacherForm({ ...teacherForm, youtubeChannelName: e.target.value })}
                placeholder="YouTube Channel Name"
                className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              />
            </div>
            <input
              type="text"
              required
              value={teacherForm.playlistTitle}
              onChange={(e) => setTeacherForm({ ...teacherForm, playlistTitle: e.target.value })}
              placeholder="Playlist Title (e.g. Complete Arithmetic Mastery)"
              className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={teacherForm.courseName}
                onChange={(e) => setTeacherForm({ ...teacherForm, courseName: e.target.value })}
                placeholder={`Course Tag (${activeBatch.examFocus})`}
                className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={0}
                  max={500}
                  value={teacherForm.lectureCount}
                  onChange={(e) => setTeacherForm({ ...teacherForm, lectureCount: Number(e.target.value) || 0 })}
                  placeholder="Lectures"
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                />
                <input
                  type="color"
                  value={teacherForm.accentColor}
                  onChange={(e) => setTeacherForm({ ...teacherForm, accentColor: e.target.value })}
                  title="70% Left Accent Color"
                  className="w-full min-h-[36px] p-1 rounded-lg bg-[#060D1E] border border-[#1E335E] cursor-pointer"
                />
              </div>
            </div>
            <input
              type="url"
              value={teacherForm.youtubePlaylistUrl}
              onChange={(e) => setTeacherForm({ ...teacherForm, youtubePlaylistUrl: e.target.value })}
              placeholder="YouTube Playlist URL (https://www.youtube.com/playlist?list=...)"
              className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
            />

            {/* Upload Teacher Photo + Custom 70/30 Thumbnail */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="p-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold text-slate-300">Educator Photo</span>
                  {teacherForm.teacherPhotoUrl && (
                    <button
                      type="button"
                      onClick={() => setTeacherForm({ ...teacherForm, teacherPhotoUrl: '' })}
                      className="text-[10px] text-rose-300 hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <label className="w-full min-h-[32px] px-2 rounded border border-dashed border-[#38BDF8]/40 text-[#38BDF8] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer hover:bg-[#2563EB]/10">
                  {uploadingTeacherMedia === 'teacher_photo' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Camera className="w-3.5 h-3.5" />
                  )}
                  <span>{teacherForm.teacherPhotoUrl ? 'Replace Photo' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadTeacherMedia(f, 'teacher_photo');
                    }}
                  />
                </label>
              </div>

              <div className="p-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] space-y-1.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-bold text-slate-300">Custom 70/30 Banner</span>
                  {teacherForm.playlistThumbnailUrl && (
                    <button
                      type="button"
                      onClick={() => setTeacherForm({ ...teacherForm, playlistThumbnailUrl: '' })}
                      className="text-[10px] text-rose-300 hover:underline cursor-pointer"
                    >
                      Use Auto 70/30
                    </button>
                  )}
                </div>
                <label className="w-full min-h-[32px] px-2 rounded border border-dashed border-emerald-500/40 text-emerald-300 font-semibold inline-flex items-center justify-center gap-1 cursor-pointer hover:bg-emerald-500/10">
                  {uploadingTeacherMedia === 'playlist_thumbnail' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  <span>{teacherForm.playlistThumbnailUrl ? 'Replace Banner' : 'Upload Thumbnail'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadTeacherMedia(f, 'playlist_thumbnail');
                    }}
                  />
                </label>
              </div>
            </div>

            {/* Live 70/30 Promotional Thumbnail Preview */}
            <div className="space-y-1">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Live 70/30 Card Preview
              </div>
              <TeacherPromoThumbnail
                compact
                examFocus={activeBatch.examFocus}
                teacher={{
                  teacherName: teacherForm.teacherName || 'Educator Name',
                  youtubeChannelName: teacherForm.youtubeChannelName || 'Official YouTube Channel',
                  subject: teacherForm.subject || 'Mathematics',
                  courseName: teacherForm.courseName || activeBatch.examFocus,
                  playlistTitle: teacherForm.playlistTitle || 'Complete Free Batch Playlist',
                  lectureCount: teacherForm.lectureCount,
                  batchMode: teacherForm.batchMode,
                  accentColor: teacherForm.accentColor,
                  channelInitials:
                    (teacherForm.teacherName || 'Educator Name')
                      .split(/\s+/)
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((w) => w.charAt(0).toUpperCase())
                      .join('') || 'ER',
                  teacherPhotoUrl: teacherForm.teacherPhotoUrl || undefined,
                  playlistThumbnailUrl: teacherForm.playlistThumbnailUrl || undefined,
                }}
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={teacherForm.published}
                  onChange={(e) => setTeacherForm({ ...teacherForm, published: e.target.checked })}
                />
                <span>Visible to Students</span>
              </label>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[36px] px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold cursor-pointer disabled:opacity-60"
              >
                {teacherForm.id ? 'Update Teacher Playlist' : 'Add Teacher Playlist'}
              </button>
            </div>

            {activeBatch.teachers && activeBatch.teachers.length > 0 && (
              <div className="pt-3 border-t border-[#1E335E] space-y-1.5 max-h-56 overflow-y-auto">
                <div className="text-[11px] font-bold text-slate-300">
                  Educators in {activeBatch.examFocus} ({activeBatch.teachers.length})
                </div>
                {activeBatch.teachers.map((tp) => (
                  <div
                    key={tp.id}
                    className={`p-2 rounded-lg border flex items-center justify-between gap-2 ${
                      teacherForm.id === tp.id
                        ? 'bg-[#2563EB]/15 border-[#38BDF8]'
                        : 'bg-[#060D1E] border-[#1E335E]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[#1E335E] overflow-hidden flex items-center justify-center shrink-0 text-[10px] font-bold text-white">
                        {tp.teacherPhotoUrl ? (
                          <img
                            src={tp.teacherPhotoUrl}
                            alt={tp.teacherName}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          tp.channelInitials || 'ER'
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">
                          [{tp.subject}] {tp.teacherName}
                          {tp.published === false ? ' (Hidden)' : ''}
                        </div>
                        <div className="text-[10px] text-slate-400 truncate">
                          {tp.playlistTitle} · {tp.youtubeChannelName} · {tp.lectureCount} lectures
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setTeacherForm({
                            id: tp.id,
                            subject: tp.subject || 'Mathematics',
                            teacherName: tp.teacherName || '',
                            youtubeChannelName: tp.youtubeChannelName || '',
                            youtubeChannelUrl: tp.youtubeChannelUrl || 'https://www.youtube.com/',
                            playlistTitle: tp.playlistTitle || '',
                            youtubePlaylistUrl: tp.youtubePlaylistUrl || '',
                            batchMode: tp.batchMode || 'Foundation',
                            language: tp.language || 'Bilingual (EN + HI)',
                            completionStatus: tp.completionStatus || 'Ongoing',
                            lectureCount: Number(tp.lectureCount || 0),
                            accentColor: tp.accentColor || '#1D4ED8',
                            courseName: tp.courseName || activeBatch.examFocus,
                            teacherPhotoUrl: tp.teacherPhotoUrl || '',
                            playlistThumbnailUrl: tp.playlistThumbnailUrl || '',
                            published: tp.published !== false,
                          })
                        }
                        className="p-1 rounded border border-[#38BDF8]/40 text-[#38BDF8] cursor-pointer"
                        title="Edit Educator & Media"
                      >
                        <Edit3 className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const r = await fetch(
                            `/api/admin/batches/${encodeURIComponent(activeBatch.id)}/teachers/${encodeURIComponent(tp.id)}`,
                            { method: 'DELETE', headers: adminHeaders() }
                          );
                          if (r.ok) {
                            if (teacherForm.id === tp.id) resetTeacherForm();
                            notify('ok', 'Teacher playlist removed.');
                            await loadBatches();
                          }
                        }}
                        className="p-1 rounded border border-rose-500/40 text-rose-300 cursor-pointer shrink-0"
                        title="Remove Educator Playlist"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </form>

          {/* Add Lecture & Lecture List */}
          <div className="lg:col-span-7 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
            <form onSubmit={(e) => void handleAddClass(e)} className="space-y-2.5 pb-4 border-b border-[#1E335E]">
              <h3 className="text-sm font-bold text-white">
                Add Lecture to: <span className="text-[#38BDF8]">{activeBatch.title}</span>
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={classForm.teacherPlaylistId}
                  onChange={(e) => {
                    const tp = activeBatch.teachers?.find((x) => x.id === e.target.value);
                    setClassForm({
                      ...classForm,
                      teacherPlaylistId: e.target.value,
                      subject: tp?.subject || classForm.subject,
                      instructorName: tp?.teacherName || classForm.instructorName,
                      channelName: tp?.youtubeChannelName || classForm.channelName,
                    });
                  }}
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                >
                  <option value="">Select Teacher Playlist...</option>
                  {(activeBatch.teachers || []).map((tp) => (
                    <option key={tp.id} value={tp.id}>
                      {tp.subject} · {tp.teacherName}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={classForm.subject}
                  onChange={(e) => setClassForm({ ...classForm, subject: e.target.value })}
                  placeholder="Subject"
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                />
                <input
                  type="number"
                  min={5}
                  value={classForm.durationMinutes}
                  onChange={(e) => setClassForm({ ...classForm, durationMinutes: Number(e.target.value) })}
                  placeholder="Duration (min)"
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={classForm.title}
                  onChange={(e) => setClassForm({ ...classForm, title: e.target.value })}
                  placeholder="Lecture Title (e.g. Percentage Part 1)"
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                />
                <input
                  type="url"
                  value={classForm.videoUrl}
                  onChange={(e) => setClassForm({ ...classForm, videoUrl: e.target.value })}
                  placeholder="YouTube Video URL (watch?v=... or youtu.be/...)"
                  className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[36px] px-4 rounded-lg bg-[#2563EB] text-white font-bold cursor-pointer"
                >
                  Add Lecture
                </button>
              </div>
            </form>

            <h4 className="text-xs font-bold text-slate-300">
              Lectures ({activeBatch.classes?.length || 0})
            </h4>
            {!activeBatch.classes || activeBatch.classes.length === 0 ? (
              <p className="text-slate-400">No lectures added yet for this course.</p>
            ) : (
              <div className="divide-y divide-[#1E335E] rounded-xl border border-[#1E335E] bg-[#060D1E] max-h-60 overflow-y-auto">
                {activeBatch.classes.map((cls, idx) => (
                  <div key={cls.id} className="p-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-semibold text-white truncate">
                        {idx + 1}. [{cls.subject}] {cls.title}
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-400">
                        {cls.instructorName} · {cls.durationMinutes} min · {cls.availabilityStatus || 'available'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        const r = await fetch(
                          `/api/admin/batches/${encodeURIComponent(activeBatch.id)}/classes/${encodeURIComponent(cls.id)}`,
                          { method: 'DELETE', headers: adminHeaders() }
                        );
                        if (r.ok) {
                          notify('ok', 'Lecture removed.');
                          await loadBatches();
                        }
                      }}
                      className="p-1.5 rounded border border-rose-500/40 text-rose-300 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live YouTube Streams Manager */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form
          onSubmit={(e) => void handleAddLiveStream(e)}
          className="lg:col-span-5 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3"
        >
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Radio className="w-4 h-4 text-rose-400" />
            <span>Add Verified Live Class Stream</span>
          </h3>
          <input
            type="url"
            required
            value={liveForm.streamUrl}
            onChange={(e) => setLiveForm({ ...liveForm, streamUrl: e.target.value })}
            placeholder="YouTube Live URL (e.g. https://www.youtube.com/watch?v=...)"
            className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
          />
          <input
            type="text"
            required
            value={liveForm.title}
            onChange={(e) => setLiveForm({ ...liveForm, title: e.target.value })}
            placeholder="Live Class Title"
            className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              value={liveForm.teacherName}
              onChange={(e) => setLiveForm({ ...liveForm, teacherName: e.target.value })}
              placeholder="Teacher Name"
              className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
            />
            <input
              type="text"
              value={liveForm.examName}
              onChange={(e) => setLiveForm({ ...liveForm, examName: e.target.value })}
              placeholder="Exam Name (SSC CGL)"
              className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
            />
            <input
              type="text"
              value={liveForm.subject}
              onChange={(e) => setLiveForm({ ...liveForm, subject: e.target.value })}
              placeholder="Subject"
              className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
            />
            <select
              value={liveForm.status}
              onChange={(e) => setLiveForm({ ...liveForm, status: e.target.value as 'live' | 'upcoming' | 'ended' })}
              className="min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
            >
              <option value="live">LIVE NOW</option>
              <option value="upcoming">Upcoming</option>
              <option value="ended">Ended</option>
            </select>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full min-h-[38px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold cursor-pointer"
          >
            Publish Live Stream
          </button>
        </form>

        <div className="lg:col-span-7 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-2.5">
          <h3 className="text-sm font-bold text-white">Active &amp; Upcoming Live Streams ({liveStreams.length})</h3>
          {liveStreams.length === 0 ? (
            <p className="text-slate-400">No live streams configured yet.</p>
          ) : (
            <div className="divide-y divide-[#1E335E] rounded-xl border border-[#1E335E] bg-[#060D1E] max-h-60 overflow-y-auto">
              {liveStreams.map((st) => (
                <div key={st.id} className="p-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-bold text-white truncate">
                      [{st.status.toUpperCase()}] {st.title}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {st.examName} · {st.subject} · {st.teacherName} ({st.videoId})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const r = await fetch(`/api/admin/batches/live-classes/${encodeURIComponent(st.id)}`, {
                        method: 'DELETE',
                        headers: adminHeaders(),
                      });
                      if (r.ok) {
                        notify('ok', 'Live stream removed.');
                        await loadBatches();
                      }
                    }}
                    className="p-1.5 rounded border border-rose-500/40 text-rose-300 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// 2. BOOKS (400-450p), SHORT NOTES (100-200p) & STUDY PDFs MANAGER
// =====================================================================
export function AdminStudyMaterialsPanel({
  adminToken,
  adminHeaders,
  notify,
  askConfirm,
}: AdminPanelSharedProps) {
  const [subTab, setSubTab] = useState<'short_notes' | 'study_pdfs' | 'books_400p'>('short_notes');
  const [notes, setNotes] = useState<ShortNoteItem[]>([]);
  const [studyPdfs, setStudyPdfs] = useState<StudyPdfItem[]>([]);
  const [books, setBooks] = useState<PremiumBook[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [noteForm, setNoteForm] = useState({
    subject: 'Mathematics',
    title: '',
    examFocus: 'SSC CGL / CHSL / RRB NTPC',
    language: 'English',
    description: '',
    expectedPages: 132,
    isFree: false,
    pdfBase64: '',
    fileNameLabel: '',
  });

  const [pdfForm, setPdfForm] = useState({
    title: '',
    category: 'Formula Sheet',
    examName: 'SSC & Railway',
    subject: 'Mathematics',
    language: 'Bilingual (EN + HI)',
    description: '',
    isFree: true,
    pdfBase64: '',
    fileNameLabel: '',
  });

  const loadAll = useCallback(async () => {
    if (!adminToken) return;
    const [snRes, spRes, bkRes] = await Promise.all([
      fetch('/api/admin/short-notes', { headers: adminHeaders() }),
      fetch('/api/admin/study-pdfs', { headers: adminHeaders() }),
      fetch('/api/admin/books', { headers: adminHeaders() }),
    ]);
    if (snRes.ok) {
      const d = await snRes.json();
      setNotes(Array.isArray(d.notes) ? d.notes : []);
    }
    if (spRes.ok) {
      const d = await spRes.json();
      setStudyPdfs(Array.isArray(d.pdfs) ? d.pdfs : []);
    }
    if (bkRes.ok) {
      const d = await bkRes.json();
      setBooks(Array.isArray(d.books) ? d.books : []);
    }
  }, [adminToken, adminHeaders]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  return (
    <div className="space-y-5 text-xs">
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['short_notes', NotebookPen, `Short Notes (${notes.length})`],
            ['study_pdfs', FileText, `Study PDFs (${studyPdfs.length})`],
            ['books_400p', BookMarked, `400–450p Books (${books.length})`],
          ] as const
        ).map(([id, Icon, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`min-h-[38px] px-4 rounded-xl border font-bold inline-flex items-center gap-1.5 cursor-pointer ${
              subTab === id
                ? 'bg-[#2563EB] border-[#2563EB] text-white'
                : 'bg-[#0B1630] border-[#1E335E] text-slate-300'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* SHORT NOTES MANAGER (100-200 PAGES) */}
      {subTab === 'short_notes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSubmitting(true);
              try {
                const res = await fetch('/api/admin/short-notes', {
                  method: 'POST',
                  headers: adminHeaders(true),
                  body: JSON.stringify(noteForm),
                });
                const d = await res.json().catch(() => ({}));
                if (!res.ok) {
                  notify('err', d.error || 'Failed to create Short Notes.');
                  return;
                }
                notify('ok', `Short Notes created (${d.note?.pageCount || noteForm.expectedPages} pages).`);
                setNoteForm({
                  subject: 'Mathematics',
                  title: '',
                  examFocus: 'SSC CGL / CHSL / RRB NTPC',
                  language: 'English',
                  description: '',
                  expectedPages: 132,
                  isFree: false,
                  pdfBase64: '',
                  fileNameLabel: '',
                });
                await loadAll();
              } finally {
                setSubmitting(false);
              }
            }}
            className="lg:col-span-5 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3"
          >
            <h3 className="text-sm font-bold text-white">Create / Upload Short Notes (100–200 Pages)</h3>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={noteForm.subject}
                onChange={(e) => setNoteForm({ ...noteForm, subject: e.target.value })}
                placeholder="Subject (e.g. Polity)"
                className="min-h-[36px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              />
              <input
                type="number"
                min={100}
                max={200}
                value={noteForm.expectedPages}
                onChange={(e) => setNoteForm({ ...noteForm, expectedPages: Number(e.target.value) })}
                placeholder="Target Pages (100-200)"
                className="min-h-[36px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
              />
            </div>
            <input
              type="text"
              required
              value={noteForm.title}
              onChange={(e) => setNoteForm({ ...noteForm, title: e.target.value })}
              placeholder="Short Notes Title"
              className="w-full min-h-[36px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
            />
            <textarea
              rows={2}
              value={noteForm.description}
              onChange={(e) => setNoteForm({ ...noteForm, description: e.target.value })}
              placeholder="Chapters & revision notes summary..."
              className="w-full p-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
            />
            <label className="block p-3 rounded-lg border border-dashed border-[#38BDF8]/40 bg-[#060D1E] cursor-pointer text-slate-300">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Upload className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>
                  {noteForm.fileNameLabel || 'Optional: Upload 100–200p PDF (or auto-generate on save)'}
                </span>
              </span>
              <input
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const b64 = await fileToBase64(file);
                  setNoteForm((f) => ({ ...f, pdfBase64: b64, fileNameLabel: file.name }));
                }}
              />
            </label>
            <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={noteForm.isFree}
                onChange={(e) => setNoteForm({ ...noteForm, isFree: e.target.checked })}
              />
              <span>Free Preview Notes</span>
            </label>
            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[40px] rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Building Verified PDF...' : 'Publish Short Notes'}
            </button>
          </form>

          <div className="lg:col-span-7 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-2.5 max-h-[540px] overflow-y-auto">
            {notes.map((n) => (
              <div
                key={n.id}
                className="p-3.5 rounded-xl bg-[#060D1E] border border-[#1E335E] flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-white truncate">{n.title}</div>
                  <div className="font-mono-num text-[11px] text-slate-400">
                    {n.subject} · {n.pageCount} pages · {formatBytes(n.fileSizeBytes)} ·{' '}
                    {n.isFree ? 'FREE' : 'PREMIUM'}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={busyId === n.id}
                    onClick={async () => {
                      setBusyId(n.id);
                      try {
                        const r = await fetch(
                          `/api/admin/short-notes/${encodeURIComponent(n.id)}/regenerate`,
                          { method: 'POST', headers: adminHeaders() }
                        );
                        const d = await r.json().catch(() => ({}));
                        if (r.ok) {
                          notify('ok', `Regenerated ${d.pageCount} pages.`);
                          await loadAll();
                        } else {
                          notify('err', d.error || 'Regeneration failed.');
                        }
                      } finally {
                        setBusyId(null);
                      }
                    }}
                    className="px-2.5 py-1 rounded-lg border border-[#38BDF8]/40 bg-[#2563EB]/15 text-[#38BDF8] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${busyId === n.id ? 'animate-spin' : ''}`} />
                    <span>Rebuild PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      askConfirm(
                        'Delete Short Note',
                        `Remove "${n.title}"?`,
                        'Delete',
                        async () => {
                          const r = await fetch(`/api/admin/short-notes/${encodeURIComponent(n.id)}`, {
                            method: 'DELETE',
                            headers: adminHeaders(),
                          });
                          if (r.ok) {
                            notify('ok', 'Short note removed.');
                            await loadAll();
                          }
                        }
                      )
                    }
                    className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STUDY PDFs MANAGER */}
      {subTab === 'study_pdfs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setSubmitting(true);
              try {
                const res = await fetch('/api/admin/study-pdfs', {
                  method: 'POST',
                  headers: adminHeaders(true),
                  body: JSON.stringify(pdfForm),
                });
                const d = await res.json().catch(() => ({}));
                if (!res.ok) {
                  notify('err', d.error || 'Failed to add Study PDF.');
                  return;
                }
                notify('ok', 'Study PDF published.');
                setPdfForm({
                  title: '',
                  category: 'Formula Sheet',
                  examName: 'SSC & Railway',
                  subject: 'Mathematics',
                  language: 'Bilingual (EN + HI)',
                  description: '',
                  isFree: true,
                  pdfBase64: '',
                  fileNameLabel: '',
                });
                await loadAll();
              } finally {
                setSubmitting(false);
              }
            }}
            className="lg:col-span-5 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3"
          >
            <h3 className="text-sm font-bold text-white">Upload / Create Study PDF</h3>
            <input
              type="text"
              required
              value={pdfForm.title}
              onChange={(e) => setPdfForm({ ...pdfForm, title: e.target.value })}
              placeholder="Study PDF Title"
              className="w-full min-h-[36px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                value={pdfForm.category}
                onChange={(e) => setPdfForm({ ...pdfForm, category: e.target.value })}
                placeholder="Category (Formula Sheet / Capsule)"
                className="min-h-[36px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              />
              <input
                type="text"
                value={pdfForm.examName}
                onChange={(e) => setPdfForm({ ...pdfForm, examName: e.target.value })}
                placeholder="Exam Focus"
                className="min-h-[36px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white"
              />
            </div>
            <label className="block p-3 rounded-lg border border-dashed border-[#38BDF8]/40 bg-[#060D1E] cursor-pointer text-slate-300">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Upload className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span>{pdfForm.fileNameLabel || 'Optional: Upload PDF (or auto-build study PDF)'}</span>
              </span>
              <input
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const b64 = await fileToBase64(file);
                  setPdfForm((f) => ({ ...f, pdfBase64: b64, fileNameLabel: file.name }));
                }}
              />
            </label>
            <label className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={pdfForm.isFree}
                onChange={(e) => setPdfForm({ ...pdfForm, isFree: e.target.checked })}
              />
              <span>Free Study PDF</span>
            </label>
            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[40px] rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Saving PDF...' : 'Publish Study PDF'}
            </button>
          </form>

          <div className="lg:col-span-7 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-2.5 max-h-[520px] overflow-y-auto">
            {studyPdfs.map((p) => (
              <div
                key={p.id}
                className="p-3.5 rounded-xl bg-[#060D1E] border border-[#1E335E] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">{p.title}</div>
                  <div className="font-mono-num text-[11px] text-slate-400">
                    {p.category} · {p.examName} · {p.pageCount} pages · {formatBytes(p.fileSizeBytes)} ·{' '}
                    {p.isFree ? 'FREE' : 'PREMIUM'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    askConfirm('Delete Study PDF', `Delete "${p.title}"?`, 'Delete', async () => {
                      const r = await fetch(`/api/admin/study-pdfs/${encodeURIComponent(p.id)}`, {
                        method: 'DELETE',
                        headers: adminHeaders(),
                      });
                      if (r.ok) {
                        notify('ok', 'Study PDF removed.');
                        await loadAll();
                      }
                    })
                  }
                  className="p-1.5 rounded-lg border border-rose-500/40 text-rose-300 cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 400-450 PAGE BOOKS VERIFICATION & REGENERATION */}
      {subTab === 'books_400p' && (
        <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white">
                Complete Textbook Volumes (400–450 Pages Verification)
              </h3>
              <p className="text-slate-400">
                Rebuild any book PDF on demand to verify full multi-chapter 400–450 page output on disk.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadAll()}
              className="px-3 py-1.5 rounded-lg border border-[#1E335E] text-slate-300 cursor-pointer"
            >
              Refresh Status
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[500px] overflow-y-auto">
            {books.map((bk) => (
              <div
                key={bk.id}
                className="p-3.5 rounded-xl bg-[#060D1E] border border-[#1E335E] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="font-bold text-white truncate">{bk.title}</div>
                  <div className="font-mono-num text-[11px] text-slate-400">
                    {bk.category} ·{' '}
                    <span className={bk.pageCount >= 400 ? 'text-emerald-400 font-bold' : 'text-amber-300'}>
                      {bk.pageCount} pages
                    </span>{' '}
                    · {formatBytes(bk.fileSizeBytes)}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyId === bk.id}
                  onClick={async () => {
                    setBusyId(bk.id);
                    try {
                      const r = await fetch(
                        `/api/admin/books/${encodeURIComponent(bk.id)}/regenerate-400p`,
                        { method: 'POST', headers: adminHeaders() }
                      );
                      const d = await r.json().catch(() => ({}));
                      if (r.ok) {
                        notify('ok', `Verified 400+p book built: ${d.pageCount} pages.`);
                        await loadAll();
                      } else {
                        notify('err', d.error || 'Rebuild failed.');
                      }
                    } finally {
                      setBusyId(null);
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[#38BDF8]/40 bg-[#2563EB]/20 text-[#38BDF8] font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busyId === bk.id ? 'animate-spin' : ''}`} />
                  <span>{busyId === bk.id ? 'Building...' : 'Build 400p+'}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// =====================================================================
// 3. HOME LAYOUT, NAVIGATION MENU, FEATURE FLAGS & CAPABILITY MATRIX
// =====================================================================
const DEFAULT_HOME_SECTIONS: HomeSectionConfig[] = [
  { id: 'core_grid', title: 'Core Study Grid (Books, PDF, Govt Jobs, Mocks, PYQ, Short Notes)', enabled: true, order: 1 },
  { id: 'govt_jobs_highlight', title: 'Latest Government Jobs & Vacancy Alerts', enabled: true, order: 2 },
  { id: 'continue_reading', title: 'Continue Reading Shelf', enabled: true, order: 3 },
  { id: 'live_ca_preview', title: 'Today Current Affairs Feed', enabled: true, order: 4 },
  { id: 'daily_practice', title: 'Daily 20Q & Mock Arena Quick Launch', enabled: true, order: 5 },
];

export function AdminLayoutAndCapabilitiesPanel({
  remoteConfig,
  onChangeRemoteConfig,
  adminHeaders,
  notify,
  onAppSettingsUpdated,
}: {
  remoteConfig: RemoteAppConfig | null;
  onChangeRemoteConfig: (cfg: RemoteAppConfig) => void;
  adminHeaders: (json?: boolean) => Record<string, string>;
  notify: (type: 'ok' | 'err', text: string) => void;
  onAppSettingsUpdated?: () => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);

  if (!remoteConfig) {
    return (
      <div className="p-6 rounded-xl bg-[#0B1630] border border-[#1E335E] text-xs text-slate-300">
        Loading remote layout &amp; module configuration...
      </div>
    );
  }

  const sections =
    remoteConfig.homeSections && remoteConfig.homeSections.length > 0
      ? [...remoteConfig.homeSections].sort((a, b) => a.order - b.order)
      : DEFAULT_HOME_SECTIONS;

  const navCfg: NavMenuConfig = remoteConfig.navMenuConfig || {
    showSearchIcon: true,
    showDownloadIcon: true,
    showNotificationsIcon: true,
    showBottomNav: true,
    drawerLinks: [
      { id: 'home', label: 'Home', view: 'home', enabled: true },
      { id: 'books', label: 'Books Library', view: 'books', enabled: true },
      { id: 'study_pdfs', label: 'Study PDFs', view: 'study_pdfs', enabled: true },
      { id: 'short_notes', label: 'Short Notes', view: 'short_notes', enabled: true },
      { id: 'pyqs', label: 'Previous Year Papers', view: 'pyqs', enabled: true },
      { id: 'ca', label: 'Current Affairs & News', view: 'ca', enabled: true },
      { id: 'govt_jobs', label: 'Latest Govt Jobs', view: 'govt_jobs', enabled: true },
      { id: 'downloads', label: 'Saved & Downloads', view: 'downloads', enabled: true },
      { id: 'subscription', label: 'Premium Pass', view: 'subscription', enabled: true },
    ],
  };

  const moveSection = (index: number, delta: -1 | 1) => {
    const next = [...sections];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    const normalized = next.map((s, idx) => ({ ...s, order: idx + 1 }));
    onChangeRemoteConfig({ ...remoteConfig, homeSections: normalized });
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const r = await fetch('/api/admin/remote-config', {
        method: 'PUT',
        headers: adminHeaders(true),
        body: JSON.stringify(remoteConfig),
      });
      if (r.ok) {
        notify('ok', 'Home layout, navigation menu & feature modules synced live.');
        await onAppSettingsUpdated?.();
      } else {
        notify('err', 'Could not save layout configuration.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 text-xs">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Homepage Section Ordering & Visibility */}
        <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <LayoutGrid className="w-4 h-4 text-[#38BDF8]" />
              <span>Homepage Sections Order &amp; Visibility</span>
            </h3>
          </div>
          <div className="space-y-2">
            {sections.map((sec, idx) => (
              <div
                key={sec.id}
                className="p-3 rounded-xl bg-[#060D1E] border border-[#1E335E] flex items-center justify-between gap-2"
              >
                <label className="flex items-center gap-2.5 text-slate-200 cursor-pointer min-w-0 flex-1">
                  <input
                    type="checkbox"
                    checked={sec.enabled}
                    onChange={(e) => {
                      const updated = sections.map((item) =>
                        item.id === sec.id ? { ...item, enabled: e.target.checked } : item
                      );
                      onChangeRemoteConfig({ ...remoteConfig, homeSections: updated });
                    }}
                  />
                  <span className="font-semibold truncate">{sec.title}</span>
                </label>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveSection(idx, -1)}
                    className="px-2 py-1 rounded border border-[#1E335E] text-slate-300 disabled:opacity-35 cursor-pointer"
                  >
                    Up
                  </button>
                  <button
                    type="button"
                    disabled={idx === sections.length - 1}
                    onClick={() => moveSection(idx, 1)}
                    className="px-2 py-1 rounded border border-[#1E335E] text-slate-300 disabled:opacity-35 cursor-pointer"
                  >
                    Down
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Top Bar, Bottom Bar & Drawer Menu Controls */}
        <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#38BDF8]" />
            <span>Navigation Bar &amp; App Modules</span>
          </h3>
          <div className="grid grid-cols-2 gap-2.5 p-3 rounded-xl bg-[#060D1E] border border-[#1E335E]">
            {(
              [
                ['showSearchIcon', 'Header Search Icon'],
                ['showDownloadIcon', 'Header Downloads Icon'],
                ['showNotificationsIcon', 'Header Bell Icon'],
                ['showBottomNav', 'Bottom Tab Bar'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={navCfg[k]}
                  onChange={(e) =>
                    onChangeRemoteConfig({
                      ...remoteConfig,
                      navMenuConfig: { ...navCfg, [k]: e.target.checked },
                    })
                  }
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 p-3 rounded-xl bg-[#060D1E] border border-[#1E335E]">
            {(
              [
                ['booksEnabled', 'Books Library'],
                ['studyPdfsEnabled', 'Study PDFs Hub'],
                ['shortNotesEnabled', 'Short Notes'],
                ['govtJobsEnabled', 'Latest Govt Jobs'],
                ['pyqsEnabled', 'PYQ Archive'],
                ['currentAffairsEnabled', 'Current Affairs'],
                ['dailyTestsEnabled', 'Test Series / Daily'],
                ['aiDostEnabled', 'VEDA AI Tutor'],
                ['subscriptionsEnabled', 'Subscriptions'],
              ] as const
            ).map(([k, label]) => (
              <label key={k} className="inline-flex items-center gap-2 text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={remoteConfig.featureFlags[k] !== false}
                  onChange={(e) =>
                    onChangeRemoteConfig({
                      ...remoteConfig,
                      featureFlags: { ...remoteConfig.featureFlags, [k]: e.target.checked },
                    })
                  }
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="w-full min-h-[40px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-bold cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Syncing Layout...' : 'Save Layout & Navigation Live'}
          </button>
        </div>
      </div>

      {/* Honest Platform Capability Matrix */}
      <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Platform Capability &amp; Deployment Matrix (Verified Scope)</span>
        </h3>
        <div className="overflow-x-auto rounded-xl border border-[#1E335E] bg-[#060D1E]">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b border-[#1E335E] text-slate-400">
                <th className="py-2.5 px-3">Feature / Module</th>
                <th className="py-2.5 px-3">Runtime Status</th>
                <th className="py-2.5 px-3">Environment / Native Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E335E]/60 text-slate-300">
              <tr>
                <td className="py-2 px-3 font-semibold text-white">400–450p Books &amp; 100–200p Short Notes</td>
                <td className="py-2 px-3 text-emerald-400 font-bold">Live DB + PDF Engine</td>
                <td className="py-2 px-3">Pre-warmed multi-chapter PDFs on local disk with progress &amp; bookmarks.</td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-semibold text-white">Free Membership Grant &amp; Dynamic Plans</td>
                <td className="py-2 px-3 text-emerald-400 font-bold">Live DB + Audit Trail</td>
                <td className="py-2 px-3">Zero interference with paid Razorpay revenue metrics.</td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-semibold text-white">AI Automated Mock Generation</td>
                <td className="py-2 px-3 text-sky-400 font-bold">Requires Env Secret</td>
                <td className="py-2 px-3">Uses server-side GEMINI_API_KEY + enforces daily token &amp; USD budget caps.</td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-semibold text-white">FCM Push Broadcast Relay</td>
                <td className="py-2 px-3 text-sky-400 font-bold">Requires Env Secret</td>
                <td className="py-2 px-3">Delivers in-app inbox immediately; FCM device push activates when FCM_SERVER_KEY is set.</td>
              </tr>
              <tr>
                <td className="py-2 px-3 font-semibold text-white">OS-Level Screenshot Block (FLAG_SECURE)</td>
                <td className="py-2 px-3 text-amber-300 font-bold">Native Android APK</td>
                <td className="py-2 px-3">Web reader applies student watermark + blur-on-unfocus curtain; native hook calls ExamRatioNativeBridge.setSecureFlag(true).</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// 4. AI AUTOMATION, BUDGET CAPS & QUARTERLY REVIEW PANEL
// =====================================================================
export function AdminAiAutomationPanel({
  adminToken,
  adminHeaders,
  notify,
}: AdminPanelSharedProps) {
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [config, setConfig] = useState<AiAutomationConfig | null>(null);
  const [todayUsage, setTodayUsage] = useState<{ tokensUsed: number; estimatedUsdCost: number; jobCount: number }>({
    tokensUsed: 0,
    estimatedUsdCost: 0,
    jobCount: 0,
  });
  const [jobs, setJobs] = useState<AiGenerationJob[]>([]);
  const [reviews, setReviews] = useState<QuarterlyReviewEntry[]>([]);
  const [triggerExamCode, setTriggerExamCode] = useState('ssc_cgl');
  const [triggerCount, setTriggerCount] = useState(10);
  const [busy, setBusy] = useState(false);

  const loadStatus = useCallback(async () => {
    if (!adminToken) return;
    const res = await fetch('/api/admin/ai-automation/status', { headers: adminHeaders() });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setGeminiConfigured(Boolean(d.geminiConfigured));
      setConfig(d.config || null);
      setTodayUsage(d.todayUsage || { tokensUsed: 0, estimatedUsdCost: 0, jobCount: 0 });
      setJobs(Array.isArray(d.jobs) ? d.jobs : []);
      setReviews(Array.isArray(d.quarterlyReviews) ? d.quarterlyReviews : []);
    }
  }, [adminToken, adminHeaders]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  return (
    <div className="space-y-5 text-xs">
      <div className="p-4 rounded-xl bg-[#0B1630] border border-[#1E335E] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Bot className="w-5 h-5 text-[#38BDF8]" />
          <div>
            <div className="font-bold text-white text-sm">
              Gemini AI Automation &amp; Budget Guardrails
            </div>
            <div className="text-slate-400">
              API Status:{' '}
              <span className={geminiConfigured ? 'text-emerald-400 font-bold' : 'text-amber-300 font-bold'}>
                {geminiConfigured ? 'GEMINI_API_KEY Active' : 'GEMINI_API_KEY Not Configured (Safe Standby)'}
              </span>{' '}
              · Today Usage: {todayUsage.tokensUsed.toLocaleString()} tokens ($
              {todayUsage.estimatedUsdCost.toFixed(4)})
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadStatus()}
          className="px-3 py-1.5 rounded-lg border border-[#1E335E] text-slate-200 inline-flex items-center gap-1 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {config && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
            <h3 className="text-sm font-bold text-white">Daily Schedule &amp; Budget Controls</h3>
            <label className="flex items-center gap-2 text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={config.enabled}
                onChange={(e) => setConfig({ ...config, enabled: e.target.checked })}
              />
              <span>Enable Automated Daily Mock Test Generation</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[10px] text-slate-400">Daily Papers</label>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={config.dailyPaperCount}
                  onChange={(e) =>
                    setConfig({ ...config, dailyPaperCount: Number(e.target.value) })
                  }
                  className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400">Daily Token Cap</label>
                <input
                  type="number"
                  min={10000}
                  step={10000}
                  value={config.dailyTokenCap}
                  onChange={(e) => setConfig({ ...config, dailyTokenCap: Number(e.target.value) })}
                  className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                />
              </div>
              <div>
                <label className="text-[10px] text-slate-400">Daily USD Cap ($)</label>
                <input
                  type="number"
                  min={0.25}
                  step={0.5}
                  value={config.dailyUsdBudget}
                  onChange={(e) => setConfig({ ...config, dailyUsdBudget: Number(e.target.value) })}
                  className="w-full min-h-[36px] px-2.5 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
                />
              </div>
            </div>
            <input
              type="text"
              value={config.modelName}
              onChange={(e) => setConfig({ ...config, modelName: e.target.value })}
              placeholder="Model Name (e.g. gemini-2.5-flash)"
              className="w-full min-h-[36px] px-3 rounded-lg bg-[#060D1E] border border-[#1E335E] text-white font-mono-num"
            />
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const r = await fetch('/api/admin/ai-automation/config', {
                    method: 'PUT',
                    headers: adminHeaders(true),
                    body: JSON.stringify(config),
                  });
                  if (r.ok) {
                    notify('ok', 'AI automation settings & budget caps saved.');
                    await loadStatus();
                  }
                } finally {
                  setBusy(false);
                }
              }}
              className="w-full min-h-[38px] rounded-xl bg-[#2563EB] text-white font-bold cursor-pointer"
            >
              Save Automation Policy
            </button>
          </div>

          <div className="lg:col-span-6 p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
            <h3 className="text-sm font-bold text-white">Manual Triggers &amp; Quarterly Audit</h3>
            <div className="p-3.5 rounded-xl bg-[#060D1E] border border-[#1E335E] space-y-2.5">
              <div className="font-semibold text-white">Generate New AI Practice Set (Dedup-Checked)</div>
              <div className="flex flex-wrap gap-2">
                <select
                  value={triggerExamCode}
                  onChange={(e) => setTriggerExamCode(e.target.value)}
                  className="flex-1 min-h-[36px] px-2.5 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white"
                >
                  <option value="ssc_cgl">SSC CGL</option>
                  <option value="ssc_chsl">SSC CHSL</option>
                  <option value="rrb_ntpc">RRB NTPC</option>
                  <option value="rrb_group_d">RRB Group D</option>
                  <option value="up_police">UP Police Constable</option>
                </select>
                <input
                  type="number"
                  min={5}
                  max={25}
                  value={triggerCount}
                  onChange={(e) => setTriggerCount(Number(e.target.value))}
                  className="w-20 min-h-[36px] px-2 rounded-lg bg-[#0B1630] border border-[#1E335E] text-white font-mono-num"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const r = await fetch('/api/admin/ai-automation/run-mock', {
                        method: 'POST',
                        headers: adminHeaders(true),
                        body: JSON.stringify({ examCode: triggerExamCode, count: triggerCount }),
                      });
                      const d = await r.json().catch(() => ({}));
                      if (r.ok && d.ok) {
                        notify('ok', `Generated ${d.job?.questionsGenerated || 0} unique questions.`);
                      } else {
                        notify('err', d.job?.errorMessage || d.error || 'AI mock run skipped.');
                      }
                      await loadStatus();
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="min-h-[36px] px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Run AI Mock</span>
                </button>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#060D1E] border border-[#1E335E] flex items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-white">Quarterly Syllabus &amp; Bank Audit</div>
                <div className="text-[11px] text-slate-400">
                  Verifies coverage across SSC, Railway &amp; Police subjects automatically every 90 days.
                </div>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const r = await fetch('/api/admin/ai-automation/run-quarterly', {
                      method: 'POST',
                      headers: adminHeaders(),
                    });
                    if (r.ok) {
                      notify('ok', 'Quarterly syllabus audit completed.');
                      await loadStatus();
                    }
                  } finally {
                    setBusy(false);
                  }
                }}
                className="min-h-[36px] px-3 rounded-lg border border-[#38BDF8]/45 bg-[#2563EB]/20 text-[#38BDF8] font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Run Audit Now
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-2.5">
          <h3 className="text-sm font-bold text-white">AI Generation Job Log ({jobs.length})</h3>
          {jobs.length === 0 ? (
            <p className="text-slate-400">No AI generation jobs executed yet.</p>
          ) : (
            <div className="divide-y divide-[#1E335E] rounded-xl border border-[#1E335E] bg-[#060D1E] max-h-64 overflow-y-auto">
              {jobs.map((j) => (
                <div key={j.id} className="p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white font-mono-num">
                      {j.examCode} ({j.jobType})
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase ${
                        j.status === 'completed' ? 'text-emerald-400' : 'text-amber-300'
                      }`}
                    >
                      {j.status}
                    </span>
                  </div>
                  <div className="text-[11px] font-mono-num text-slate-400">
                    +{j.questionsGenerated} Qs · {j.tokensUsed} tokens · ${j.estimatedUsdCost.toFixed(4)}
                  </div>
                  {j.errorMessage && <div className="text-[11px] text-rose-300">{j.errorMessage}</div>}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-2.5">
          <h3 className="text-sm font-bold text-white">Quarterly Syllabus Audits ({reviews.length})</h3>
          {reviews.length === 0 ? (
            <p className="text-slate-400">No quarterly audits recorded yet.</p>
          ) : (
            <div className="divide-y divide-[#1E335E] rounded-xl border border-[#1E335E] bg-[#060D1E] max-h-64 overflow-y-auto">
              {reviews.map((rev) => (
                <div key={rev.id} className="p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white font-mono-num">
                      {rev.reviewQuarter} ({rev.examsAudited} exams)
                    </span>
                    <span className="text-[10px] font-bold uppercase text-emerald-400">{rev.status}</span>
                  </div>
                  <p className="text-slate-300">{rev.summary}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// =====================================================================
// 5. SQLITE DAILY BACKUPS & FCM PUSH STATUS PANEL
// =====================================================================
export function AdminBackupsPanel({
  adminToken,
  adminHeaders,
  notify,
}: AdminPanelSharedProps) {
  const [backups, setBackups] = useState<BackupFileInfo[]>([]);
  const [fcmConfigured, setFcmConfigured] = useState(false);
  const [firebaseProjectId, setFirebaseProjectId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [downloadingName, setDownloadingName] = useState<string | null>(null);

  const loadBackups = useCallback(async () => {
    if (!adminToken) return;
    const res = await fetch('/api/admin/backups', { headers: adminHeaders() });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      setBackups(Array.isArray(d.backups) ? d.backups : []);
      setFcmConfigured(Boolean(d.fcmConfigured));
      setFirebaseProjectId(d.firebaseProjectId || null);
    }
  }, [adminToken, adminHeaders]);

  useEffect(() => {
    void loadBackups();
  }, [loadBackups]);

  const handleDownloadBackup = async (fileName: string) => {
    setDownloadingName(fileName);
    try {
      const res = await fetch(`/api/admin/backups/${encodeURIComponent(fileName)}/download`, {
        headers: adminHeaders(),
      });
      if (!res.ok) {
        notify('err', 'Failed to download backup file.');
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      notify('ok', `Downloaded ${fileName}`);
    } finally {
      setDownloadingName(null);
    }
  };

  return (
    <div className="space-y-5 text-xs">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="p-4 rounded-xl bg-[#0B1630] border border-[#1E335E] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Database className="w-5 h-5 text-[#38BDF8]" />
            <div>
              <div className="font-bold text-white text-sm">Hot SQLite Backups (VACUUM INTO)</div>
              <div className="text-slate-400">
                Automated daily snapshot + manual one-click database backup retention (14 days).
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                const r = await fetch('/api/admin/backups/create', {
                  method: 'POST',
                  headers: adminHeaders(),
                });
                const d = await r.json().catch(() => ({}));
                if (r.ok) {
                  notify('ok', `Created snapshot ${d.backup?.fileName || ''}`);
                  setBackups(Array.isArray(d.backups) ? d.backups : []);
                } else {
                  notify('err', d.error || 'Backup creation failed.');
                }
              } finally {
                setBusy(false);
              }
            }}
            className="min-h-[38px] px-4 rounded-xl bg-[#2563EB] text-white font-bold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {busy ? 'Creating...' : 'Create Backup Now'}
          </button>
        </div>

        <div className="p-4 rounded-xl bg-[#0B1630] border border-[#1E335E] flex items-center gap-3">
          <CalendarClock className="w-5 h-5 text-emerald-400 shrink-0" />
          <div>
            <div className="font-bold text-white text-sm">
              FCM Push Delivery Status:{' '}
              <span className={fcmConfigured ? 'text-emerald-400' : 'text-amber-300'}>
                {fcmConfigured ? 'Connected' : 'In-App Inbox Active (FCM_SERVER_KEY optional)'}
              </span>
            </div>
            <div className="text-slate-400">
              {firebaseProjectId
                ? `Firebase Project ID: ${firebaseProjectId}`
                : 'Set FCM_SERVER_KEY & FIREBASE_PROJECT_ID in environment secrets for device push delivery.'}
            </div>
          </div>
        </div>
      </div>

      <div className="p-5 rounded-xl bg-[#0B1630] border border-[#1E335E] space-y-3">
        <h3 className="text-sm font-bold text-white">Available Database Snapshots ({backups.length})</h3>
        {backups.length === 0 ? (
          <p className="text-slate-400">No backup files found yet. Click Create Backup Now above.</p>
        ) : (
          <div className="divide-y divide-[#1E335E] rounded-xl border border-[#1E335E] bg-[#060D1E]">
            {backups.map((b) => (
              <div key={b.fileName} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-mono-num font-bold text-white">{b.fileName}</div>
                  <div className="font-mono-num text-[11px] text-slate-400">
                    {b.source} · {formatBytes(b.sizeBytes)} ·{' '}
                    {new Date(b.createdAt).toLocaleString('en-IN')}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={downloadingName === b.fileName}
                  onClick={() => void handleDownloadBackup(b.fileName)}
                  className="px-3 py-1.5 rounded-lg border border-[#38BDF8]/45 bg-[#2563EB]/20 text-[#38BDF8] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {downloadingName === b.fileName ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>Download .db</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
