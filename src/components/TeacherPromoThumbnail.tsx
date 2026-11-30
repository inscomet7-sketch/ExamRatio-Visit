import { useState } from 'react';
import { Play, Sparkles } from 'lucide-react';
import type { BatchTeacherPlaylist } from '../types/exam.ts';

interface TeacherPromoThumbnailProps {
  teacher: Pick<
    BatchTeacherPlaylist,
    | 'teacherName'
    | 'youtubeChannelName'
    | 'subject'
    | 'courseName'
    | 'playlistTitle'
    | 'lectureCount'
    | 'batchMode'
    | 'accentColor'
    | 'channelInitials'
    | 'teacherPhotoUrl'
    | 'playlistThumbnailUrl'
  >;
  examFocus?: string;
  compact?: boolean;
}

export function TeacherPromoThumbnail({
  teacher,
  examFocus,
  compact = false,
}: TeacherPromoThumbnailProps) {
  const [customThumbError, setCustomThumbError] = useState(false);
  const [photoError, setPhotoError] = useState(false);

  const courseTag = teacher.courseName || examFocus || 'Competitive Exam';
  const accent = teacher.accentColor || '#1D4ED8';
  const initials =
    teacher.channelInitials ||
    teacher.teacherName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w.charAt(0).toUpperCase())
      .join('') ||
    'ER';

  // If admin uploaded an explicit custom 70/30 thumbnail image, render it cleanly with subtle verified free tag
  if (teacher.playlistThumbnailUrl && !customThumbError) {
    return (
      <div
        className={`relative w-full ${
          compact ? 'h-32' : 'h-40'
        } rounded-xl overflow-hidden border border-[var(--er-border)] bg-[#0B1E49]`}
      >
        <img
          src={teacher.playlistThumbnailUrl}
          alt={`${teacher.teacherName} — ${teacher.subject}`}
          onError={() => setCustomThumbError(true)}
          className="w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
        <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/65 backdrop-blur-xs text-[10px] font-bold text-amber-300 border border-amber-300/35">
          {teacher.subject}
        </div>
        <div className="absolute top-2 right-2 px-2 py-0.5 rounded bg-emerald-500 text-white text-[9px] font-extrabold uppercase tracking-wider shadow">
          100% FREE · ExamRatio
        </div>
        <div className="absolute bottom-2 left-2.5 right-2.5 flex items-end justify-between gap-2 text-white">
          <div className="min-w-0">
            <div className="text-xs font-extrabold truncate">{teacher.teacherName}</div>
            <div className="text-[10px] text-white/80 truncate">{courseTag}</div>
          </div>
          <span className="w-7 h-7 rounded-full bg-white/90 text-[#0B1E49] flex items-center justify-center shrink-0 shadow">
            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
          </span>
        </div>
      </div>
    );
  }

  // Engineered 70/30 Promotional Thumbnail Split:
  // 70% Left: Teacher Portrait/Monogram, Subject, Course Tag, Teacher & Channel Branding
  // 30% Right: ExamRatio Crest, Logo, "100% FREE", Watch Lectures Cue
  return (
    <div
      className={`w-full ${
        compact ? 'min-h-[126px]' : 'min-h-[148px]'
      } rounded-xl overflow-hidden border border-[var(--er-border)] grid grid-cols-10 shadow-xs select-none`}
    >
      {/* 70% TEACHER / COURSE BRANDING */}
      <div
        className="col-span-7 relative p-3 sm:p-3.5 text-white flex flex-col justify-between overflow-hidden"
        style={{
          background: `linear-gradient(135deg, ${accent} 0%, #0F172A 100%)`,
        }}
      >
        <div
          aria-hidden="true"
          className="absolute -right-6 -bottom-6 w-24 h-24 rounded-full bg-white/10 pointer-events-none"
        />

        <div className="relative z-10 flex items-center justify-between gap-1.5">
          <span className="px-2 py-0.5 rounded bg-white/18 backdrop-blur-xs text-[10px] font-extrabold uppercase tracking-wide text-amber-200 truncate max-w-[65%]">
            {teacher.subject}
          </span>
          <span className="px-1.5 py-0.5 rounded bg-black/30 text-[9px] font-bold text-white/90 truncate">
            {courseTag}
          </span>
        </div>

        <div className="relative z-10 flex items-center gap-2.5 my-1.5">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl border-2 border-white/60 bg-white/15 overflow-hidden flex items-center justify-center shrink-0 shadow-md">
            {teacher.teacherPhotoUrl && !photoError ? (
              <img
                src={teacher.teacherPhotoUrl}
                alt={teacher.teacherName}
                onError={() => setPhotoError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="font-display text-sm sm:text-base font-black text-white tracking-tight">
                {initials}
              </span>
            )}
          </div>
          <div className="min-w-0">
            <div className="font-display text-xs sm:text-sm font-black leading-tight text-white truncate">
              {teacher.teacherName}
            </div>
            <div className="text-[10px] font-semibold text-white/80 truncate mt-0.5">
              {teacher.youtubeChannelName}
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between gap-2 text-[10px] font-bold text-white/90">
          <span className="truncate">{teacher.batchMode || 'Foundation'}</span>
          <span className="font-mono-num shrink-0 px-1.5 py-0.5 rounded bg-black/30">
            {teacher.lectureCount || 0} Lectures
          </span>
        </div>
      </div>

      {/* 30% EXAMRATIO PROMOTIONAL BRANDING */}
      <div
        className="col-span-3 p-2.5 text-white flex flex-col items-center justify-between text-center border-l border-white/20"
        style={{
          background: 'linear-gradient(160deg, #0B1E49 0%, #1E3A8A 65%, #1D4ED8 100%)',
        }}
      >
        <div className="flex flex-col items-center gap-1 pt-0.5">
          <div className="w-7 h-7 rounded-lg bg-white/12 border border-amber-400/50 flex items-center justify-center text-amber-300 shadow-xs">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <div className="font-display text-[9px] sm:text-[10px] font-black tracking-wider text-white">
            EXAMRATIO
          </div>
        </div>

        <div className="px-2 py-0.5 rounded-md bg-emerald-500 text-white text-[9px] font-black uppercase tracking-wider shadow-xs">
          100% FREE
        </div>

        <div className="w-full py-1 px-1.5 rounded-lg bg-white text-[#0B1E49] text-[9px] sm:text-[10px] font-extrabold inline-flex items-center justify-center gap-1 shadow-xs">
          <Play className="w-2.5 h-2.5 fill-current shrink-0" />
          <span className="truncate">Watch</span>
        </div>
      </div>
    </div>
  );
}
