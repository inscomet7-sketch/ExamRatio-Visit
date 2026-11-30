import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  Bell,
  BellOff,
  BookMarked,
  CalendarCheck,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Crown,
  Download,
  FileText,
  Flame,
  HardDrive,
  HelpCircle,
  Info,
  KeyRound,
  Languages,
  Layers,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Monitor,
  Moon,
  Move,
  Pencil,
  Phone,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Target,
  Trash2,
  Trophy,
  Upload,
  User,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
} from 'lucide-react';
import { getActiveLanguages, getLocaleCode, pickLang, t } from '../data/i18n.ts';
import type { DailyStreakReminderState } from '../hooks/useDailyStreakReminder.ts';
import type {
  AiQuotaInfo,
  AppTheme,
  AuthorizedDevice,
  Language,
  StudentProgressSnapshot,
  StudentUser,
  SubscriptionSnapshot,
  ThemePreference,
  UserDownloadRecord,
} from '../types/exam.ts';
import { getOrCreateClientId } from '../utils/aiClient.ts';
import { downloadProtectedPdf } from '../utils/pdfDownload.ts';
import { playSoundEffect, triggerHaptic } from '../utils/soundEffects.ts';
import { computeStreakStats } from '../utils/streak.ts';
import type { ActiveView } from './HomeDashboard.tsx';

function formatDownloadBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${bytes || 0} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

async function readImageDimensions(file: File): Promise<{ src: string; width: number; height: number }> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a PNG, JPG, or WEBP image from your gallery.');
  }
  const readerUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Could not read the selected photo.'));
    reader.readAsDataURL(file);
  });
  return new Promise<{ src: string; width: number; height: number }>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      resolve({
        src: readerUrl,
        width: img.naturalWidth || img.width || 400,
        height: img.naturalHeight || img.height || 400,
      });
    };
    img.onerror = () => reject(new Error('Invalid image file selected.'));
    img.src = readerUrl;
  });
}

function renderCroppedAvatarDataUrl(
  src: string,
  naturalW: number,
  naturalH: number,
  zoom: number,
  offsetX: number,
  offsetY: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const viewportSize = 240;
      const outSize = 360;
      const factor = outSize / viewportSize;
      const baseScale = Math.max(viewportSize / Math.max(1, naturalW), viewportSize / Math.max(1, naturalH));
      const dispW = naturalW * baseScale * zoom;
      const dispH = naturalH * baseScale * zoom;
      const maxX = Math.max(0, (dispW - viewportSize) / 2);
      const maxY = Math.max(0, (dispH - viewportSize) / 2);
      const dx = Math.max(-maxX, Math.min(maxX, offsetX));
      const dy = Math.max(-maxY, Math.min(maxY, offsetY));

      const canvas = document.createElement('canvas');
      canvas.width = outSize;
      canvas.height = outSize;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas crop is unavailable.'));
        return;
      }
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, outSize, outSize);
      const drawW = dispW * factor;
      const drawH = dispH * factor;
      const drawX = (outSize - drawW) / 2 + dx * factor;
      const drawY = (outSize - drawH) / 2 + dy * factor;
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
      resolve(canvas.toDataURL('image/jpeg', 0.88));
    };
    img.onerror = () => reject(new Error('Could not crop selected photo.'));
    img.src = src;
  });
}

interface ProfileSettingsProps {
  lang: Language;
  onChangeLang: (next: Language) => void;
  theme: AppTheme;
  themePreference?: ThemePreference;
  onChangeTheme: (next: ThemePreference) => void;
  soundEnabled: boolean;
  soundVolume: number;
  onChangeSoundPrefs: (enabled: boolean, volume: number) => void;
  studentUser: StudentUser | null;
  studentToken: string | null;
  progress: StudentProgressSnapshot;
  reminder: DailyStreakReminderState;
  aiQuota: AiQuotaInfo | null;
  subscription?: SubscriptionSnapshot | null;
  onNavigateSubscription?: () => void;
  onOpenExamSelector?: () => void;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onInstallApp: () => void;
  onShowIOSInstall: () => void;
  onOpenAuthModal: () => void;
  onSignOut: () => void;
  onOpenStudyPlan: () => void;
  onNavigate?: (view: ActiveView) => void;
  onProfileUpdated?: (user: StudentUser) => void;
  onForgotPassword?: () => void;
}

type InfoDocKey = 'help' | 'faq' | 'contact' | 'about' | 'privacy' | 'terms';

export function ProfileSettings({
  lang,
  onChangeLang,
  theme,
  themePreference = 'system',
  onChangeTheme,
  soundEnabled,
  soundVolume,
  onChangeSoundPrefs,
  studentUser,
  studentToken,
  progress,
  reminder,
  aiQuota,
  subscription,
  onNavigateSubscription,
  onOpenExamSelector,
  isInstallable,
  isInstalled,
  isIOS,
  onInstallApp,
  onShowIOSInstall,
  onOpenAuthModal,
  onSignOut,
  onOpenStudyPlan,
  onNavigate,
  onProfileUpdated,
  onForgotPassword,
}: ProfileSettingsProps) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwStatus, setPwStatus] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);
  const [recPassword, setRecPassword] = useState('');
  const [recBusy, setRecBusy] = useState(false);
  const [recError, setRecError] = useState('');
  const [newRecoveryCode, setNewRecoveryCode] = useState<string | null>(null);
  const [recCopied, setRecCopied] = useState(false);
  const [recRevealed, setRecRevealed] = useState(false);
  const [recSavedConfirmed, setRecSavedConfirmed] = useState(false);
  const [cacheNotice, setCacheNotice] = useState('');
  const [openDoc, setOpenDoc] = useState<InfoDocKey | null>(null);
  const [downloads, setDownloads] = useState<UserDownloadRecord[]>([]);
  const [downloadsLoading, setDownloadsLoading] = useState<boolean>(true);
  const [downloadsModalOpen, setDownloadsModalOpen] = useState<boolean>(false);
  const [dlBusyId, setDlBusyId] = useState<string | null>(null);
  const [dlRemovingId, setDlRemovingId] = useState<string | null>(null);
  const [dlNotice, setDlNotice] = useState<string>('');

  // Complete Profile Editor Modal State
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editAvatarUrl, setEditAvatarUrl] = useState<string | null>(null);
  const [avatarLoading, setAvatarLoading] = useState(false);
  const [heroAvatarFailed, setHeroAvatarFailed] = useState(false);
  const [cropDraft, setCropDraft] = useState<{
    src: string;
    naturalW: number;
    naturalH: number;
    zoom: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);
  const [cropSaving, setCropSaving] = useState(false);
  const cropDragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originOffsetX: number;
    originOffsetY: number;
  }>({ active: false, startX: 0, startY: 0, originOffsetX: 0, originOffsetY: 0 });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMsg, setProfileMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement | null>(null);

  // Strictly isolate avatar & edit draft state per logged-in user ID
  useEffect(() => {
    setEditAvatarUrl(studentUser?.avatarUrl || null);
    setHeroAvatarFailed(false);
    setCropDraft(null);
    setProfileMsg(null);
    setEditProfileOpen(false);
  }, [studentUser?.id]);

  useEffect(() => {
    setHeroAvatarFailed(false);
  }, [studentUser?.avatarUrl]);

  // Email Change Verification Flow inside Edit Profile
  const [emailChangeOpen, setEmailChangeOpen] = useState(false);
  const [newEmailInput, setNewEmailInput] = useState('');
  const [emailCurrentPw, setEmailCurrentPw] = useState('');
  const [emailCodeSent, setEmailCodeSent] = useState(false);
  const [emailOtpCode, setEmailOtpCode] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailMsg, setEmailMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [authorizedDevices, setAuthorizedDevices] = useState<AuthorizedDevice[]>([]);
  const [revokingDeviceId, setRevokingDeviceId] = useState<string | null>(null);

  useEffect(() => {
    if (!studentUser) {
      setAuthorizedDevices([]);
      return;
    }
    let active = true;
    const h: Record<string, string> = { 'X-ExamRatio-Client': getOrCreateClientId() };
    if (studentToken) h.Authorization = `Bearer ${studentToken}`;
    fetch('/api/auth/devices', { headers: h, credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { devices?: AuthorizedDevice[] } | null) => {
        if (active && d && Array.isArray(d.devices)) setAuthorizedDevices(d.devices);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [studentUser, studentToken]);

  const handleRevokeAuthorizedDevice = async (sessionId: string) => {
    setRevokingDeviceId(sessionId);
    try {
      const h: Record<string, string> = { 'X-ExamRatio-Client': getOrCreateClientId() };
      if (studentToken) h.Authorization = `Bearer ${studentToken}`;
      const res = await fetch(`/api/auth/devices/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
        headers: h,
        credentials: 'include',
      });
      if (res.ok) {
        setAuthorizedDevices((prev) => prev.filter((d) => d.sessionId !== sessionId));
      }
    } finally {
      setRevokingDeviceId(null);
    }
  };

  const openEditProfileModal = () => {
    if (!studentUser) {
      onOpenAuthModal();
      return;
    }
    setEditName(studentUser.displayName || '');
    setEditPhone(studentUser.phone || '');
    setEditCity(studentUser.city || '');
    setEditBio(studentUser.bio || '');
    setEditAvatarUrl(studentUser.avatarUrl || null);
    setProfileMsg(null);
    setEmailChangeOpen(false);
    setNewEmailInput('');
    setEmailCurrentPw('');
    setEmailCodeSent(false);
    setEmailOtpCode('');
    setEmailMsg(null);
    setEditProfileOpen(true);
  };

  const handleAvatarSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setAvatarLoading(true);
    setProfileMsg(null);
    try {
      const info = await readImageDimensions(file);
      setCropDraft({
        src: info.src,
        naturalW: info.width,
        naturalH: info.height,
        zoom: 1.15,
        offsetX: 0,
        offsetY: 0,
      });
      playSoundEffect('click');
    } catch (err) {
      setProfileMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to process image.',
      });
    } finally {
      setAvatarLoading(false);
    }
  };

  const handleOpenCropForExistingAvatar = async () => {
    if (!editAvatarUrl) return;
    setAvatarLoading(true);
    try {
      const img = await new Promise<{ width: number; height: number }>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve({ width: el.naturalWidth || 400, height: el.naturalHeight || 400 });
        el.onerror = () => reject(new Error('Could not open avatar image.'));
        el.src = editAvatarUrl;
      });
      setCropDraft({
        src: editAvatarUrl,
        naturalW: img.width,
        naturalH: img.height,
        zoom: 1.1,
        offsetX: 0,
        offsetY: 0,
      });
    } catch (err) {
      setProfileMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to open crop editor.',
      });
    } finally {
      setAvatarLoading(false);
    }
  };

  const handleApplyAndSaveCroppedAvatar = async () => {
    if (!cropDraft || !studentUser || cropSaving) return;
    setCropSaving(true);
    setProfileMsg(null);
    try {
      const croppedUrl = await renderCroppedAvatarDataUrl(
        cropDraft.src,
        cropDraft.naturalW,
        cropDraft.naturalH,
        cropDraft.zoom,
        cropDraft.offsetX,
        cropDraft.offsetY
      );
      setEditAvatarUrl(croppedUrl);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-ExamRatio-Client': getOrCreateClientId(),
      };
      if (studentToken) headers.Authorization = `Bearer ${studentToken}`;
      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          displayName: (editName || studentUser.displayName).trim(),
          phone: (editPhone || studentUser.phone || '').trim() || null,
          city: (editCity || studentUser.city || '').trim() || null,
          bio: (editBio || studentUser.bio || '').trim() || null,
          avatarBase64: croppedUrl,
          avatarUrl: croppedUrl,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { user?: StudentUser; error?: string };
      if (!res.ok || !data.user) {
        setProfileMsg({ type: 'err', text: data.error || 'Could not save cropped photo.' });
        return;
      }
      playSoundEffect('complete');
      triggerHaptic(12);
      onProfileUpdated?.(data.user);
      setCropDraft(null);
      setProfileMsg({ type: 'ok', text: 'Profile photo cropped & saved permanently.' });
    } catch (err) {
      setProfileMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not apply crop.',
      });
    } finally {
      setCropSaving(false);
    }
  };

  const handleSaveProfileDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentUser || profileSaving) return;
    setProfileSaving(true);
    setProfileMsg(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-ExamRatio-Client': getOrCreateClientId(),
      };
      if (studentToken) headers.Authorization = `Bearer ${studentToken}`;
      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          displayName: editName.trim(),
          phone: editPhone.trim() || null,
          city: editCity.trim() || null,
          bio: editBio.trim() || null,
          avatarUrl: editAvatarUrl ?? null,
          removeAvatar: editAvatarUrl === null,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: StudentUser;
        error?: string;
      };
      if (!res.ok || !data.user) {
        playSoundEffect('wrong');
        setProfileMsg({ type: 'err', text: data.error || 'Could not update profile.' });
        return;
      }
      playSoundEffect('complete');
      triggerHaptic(12);
      onProfileUpdated?.(data.user);
      setProfileMsg({ type: 'ok', text: 'Profile updated successfully.' });
    } catch {
      setProfileMsg({ type: 'err', text: 'Network error while saving profile.' });
    } finally {
      setProfileSaving(false);
    }
  };

  const handleRequestEmailChange = async () => {
    if (emailBusy) return;
    setEmailMsg(null);
    setEmailBusy(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-ExamRatio-Client': getOrCreateClientId(),
      };
      if (studentToken) headers.Authorization = `Bearer ${studentToken}`;
      const res = await fetch('/api/auth/request-email-change', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          newEmail: newEmailInput.trim(),
          currentPassword: emailCurrentPw,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        sent?: boolean;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        playSoundEffect('wrong');
        setEmailMsg({ type: 'err', text: data.error || 'Unable to send verification code.' });
        return;
      }
      playSoundEffect('click');
      setEmailCodeSent(true);
      setEmailMsg({
        type: 'ok',
        text: data.message || 'Verification code sent to your new email address.',
      });
    } catch {
      setEmailMsg({ type: 'err', text: 'Network error while requesting email change.' });
    } finally {
      setEmailBusy(false);
    }
  };

  const handleConfirmEmailChange = async () => {
    if (emailBusy) return;
    setEmailMsg(null);
    setEmailBusy(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-ExamRatio-Client': getOrCreateClientId(),
      };
      if (studentToken) headers.Authorization = `Bearer ${studentToken}`;
      const res = await fetch('/api/auth/confirm-email-change', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({ code: emailOtpCode.trim() }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: StudentUser;
        error?: string;
      };
      if (!res.ok || !data.user) {
        playSoundEffect('wrong');
        setEmailMsg({ type: 'err', text: data.error || 'Verification code did not match.' });
        return;
      }
      playSoundEffect('complete');
      onProfileUpdated?.(data.user);
      setEmailCodeSent(false);
      setEmailOtpCode('');
      setEmailCurrentPw('');
      setNewEmailInput('');
      setEmailMsg({ type: 'ok', text: `Email updated and verified as ${data.user.email}.` });
    } catch {
      setEmailMsg({ type: 'err', text: 'Network error while verifying email code.' });
    } finally {
      setEmailBusy(false);
    }
  };

  const loadDownloads = useCallback(async () => {
    if (!studentUser && !studentToken) {
      setDownloads([]);
      setDownloadsLoading(false);
      return;
    }
    setDownloadsLoading(true);
    try {
      const headers: Record<string, string> = {
        'X-ExamRatio-Client': getOrCreateClientId(),
      };
      if (studentToken) headers.Authorization = `Bearer ${studentToken}`;
      const res = await fetch('/api/downloads', { headers, credentials: 'include' });
      if (res.ok) {
        const data = (await res.json()) as { downloads?: UserDownloadRecord[] };
        setDownloads(Array.isArray(data.downloads) ? data.downloads : []);
      }
    } catch {
      // ignore transient fetch errors
    } finally {
      setDownloadsLoading(false);
    }
  }, [studentUser, studentToken]);

  useEffect(() => {
    void loadDownloads();
  }, [loadDownloads]);

  const handleRedownloadItem = async (item: UserDownloadRecord) => {
    if (dlBusyId) return;
    setDlBusyId(item.id);
    setDlNotice('');
    try {
      const url =
        item.itemType === 'book'
          ? `/api/books/${encodeURIComponent(item.itemId)}/download`
          : `/api/pyq-pdfs/${encodeURIComponent(item.itemId)}/download`;
      const result = await downloadProtectedPdf({
        url,
        fallbackFilename: `${item.title}.pdf`,
        token: studentToken,
      });
      playSoundEffect('complete');
      setDlNotice(`Saved ${result.filename} (${formatDownloadBytes(result.bytes)})`);
      void loadDownloads();
    } catch (err) {
      setDlNotice(err instanceof Error ? err.message : 'Unable to save PDF right now.');
    } finally {
      setDlBusyId(null);
    }
  };

  const handleDeleteDownloadRecord = async (recordId: string) => {
    if (dlRemovingId) return;
    setDlRemovingId(recordId);
    setDlNotice('');
    try {
      const headers: Record<string, string> = {
        'X-ExamRatio-Client': getOrCreateClientId(),
      };
      if (studentToken) headers.Authorization = `Bearer ${studentToken}`;
      const res = await fetch(`/api/downloads/${encodeURIComponent(recordId)}`, {
        method: 'DELETE',
        headers,
        credentials: 'include',
      });
      if (res.ok) {
        playSoundEffect('click');
        setDownloads((prev) => prev.filter((d) => d.id !== recordId));
      }
    } catch {
      setDlNotice('Could not remove download entry.');
    } finally {
      setDlRemovingId(null);
    }
  };

  const streakStats = computeStreakStats(progress.attempts, progress.mockHistory, lang);
  const totalSolved = progress.attempts.length;
  const totalCorrect = progress.attempts.filter((a) => a.isCorrect).length;
  const accuracy = totalSolved > 0 ? Math.round((totalCorrect / totalSolved) * 100) : 0;
  const isPremium = Boolean(subscription?.isPremium ?? aiQuota?.isPremium);
  const formattedPurchaseDate = subscription?.startedAt
    ? new Date(subscription.startedAt).toLocaleDateString(getLocaleCode(lang), {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : null;
  const formattedExpiry = subscription?.expiresAt
    ? new Date(subscription.expiresAt).toLocaleDateString(getLocaleCode(lang), {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : null;

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwStatus(null);
    if (newPassword.length < 6) {
      setPwStatus({
        type: 'err',
        msg: pickLang(lang, {
          en: 'New password must be at least 6 characters.',
          hi: 'नया पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।',
          bn: 'নতুন পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।',
          ta: 'புதிய கடவுச்சொல் குறைந்தது 6 எழுத்துகளாக இருக்க வேண்டும்.',
        }),
      });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPwStatus({
        type: 'err',
        msg: pickLang(lang, {
          en: 'New passwords do not match.',
          hi: 'नए पासवर्ड मेल नहीं खाते।',
          bn: 'নতুন পাসওয়ার্ড দুটি মিলছে না।',
          ta: 'புதிய கடவுச்சொற்கள் பொருந்தவில்லை.',
        }),
      });
      return;
    }

    setPwBusy(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-ExamRatio-Client': getOrCreateClientId(),
      };
      if (studentToken) headers.Authorization = `Bearer ${studentToken}`;
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers,
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        playSoundEffect('wrong');
        setPwStatus({ type: 'err', msg: data.error || 'Unable to update password.' });
        return;
      }
      playSoundEffect('correct');
      triggerHaptic(10);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setPwStatus({
        type: 'ok',
        msg: pickLang(lang, {
          en: 'Password changed successfully.',
          hi: 'पासवर्ड सफलतापूर्वक बदल दिया गया।',
          bn: 'পাসওয়ার্ড সফলভাবে পরিবর্তন হয়েছে।',
          ta: 'கடவுச்சொல் வெற்றிகரமாக மாற்றப்பட்டது.',
        }),
      });
    } catch {
      setPwStatus({ type: 'err', msg: 'Network error while updating password.' });
    } finally {
      setPwBusy(false);
    }
  };

  const infoDocs: Array<{ key: InfoDocKey; title: string; body: string }> = [
    {
      key: 'help',
      title: pickLang(lang, {
        en: 'Help Centre & CBT Guide',
        hi: 'सहायता केंद्र व CBT गाइड',
        bn: 'সহায়তা কেন্দ্র ও CBT গাইড',
        ta: 'உதவி மையம் & CBT வழிகாட்டி',
      }),
      body: pickLang(lang, {
        en: 'Use Previous Year Papers for protected 13-exam PDF archives & saved reading, Verified PYQs for authentic past exam questions, and Mock Tests for TCS iON CBT exam simulation with 5-state palette, bilingual switcher, and automatic submission.',
        hi: '13 परीक्षाओं के पिछले वर्ष के प्रश्न पत्र (PDF व In-App सेव), प्रमाणित PYQs, और आधिकारिक पैटर्न आधारित CBT मॉक टेस्ट के साथ तैयारी करें। किसी भी प्रश्न पर "VEDA AI से पूछें" दबाकर फोटो या टेक्स्ट समाधान पाएं।',
        bn: '১৩টি পরীক্ষার বিগত বছরের প্রশ্নপত্র (PDF), যাচাইকৃত PYQs এবং অফিসিয়াল প্যাটার্ন অনুযায়ী CBT মক টেস্ট দিয়ে প্রস্তুতি নিন।',
        ta: '13 தேர்வுகளின் முந்தைய ஆண்டு வினாத்தாள்கள் (PDF), சரிபார்க்கப்பட்ட PYQகள் மற்றும் அதிகாரப்பூர்வ CBT மாதிரித் தேர்வுகளுடன் தயாராகுங்கள்.',
      }),
    },
    {
      key: 'faq',
      title: pickLang(lang, {
        en: 'Frequently Asked Questions (FAQ)',
        hi: 'अक्सर पूछे जाने वाले प्रश्न (FAQ)',
        bn: 'সচরাচর জিজ্ঞাসিত প্রশ্ন (FAQ)',
        ta: 'அடிக்கடி கேட்கப்படும் கேள்விகள் (FAQ)',
      }),
      body: pickLang(lang, {
        en: 'Q: Are Free Daily 20Q & Free 2 Full Mocks included? Yes! Every account gets Daily Free 20Q Practice plus 1 Free SSC & 1 Free Railway Mock. Q: How is UPI membership activated? Only after verified server/webhook confirmation via Razorpay UPI.',
        hi: 'प्र: क्या रोज़ाना 20 मुफ्त प्रश्न मिलते हैं? हाँ, Daily 20Q प्रैक्टिस और 2 फुल मॉक (1 SSC + 1 रेलवे) निःशुल्क हैं। प्र: प्रीमियम कैसे सक्रिय होता है? केवल सर्वर-सत्यापित UPI भुगतान के बाद।',
        bn: 'প্রশ্ন: প্রতিদিন ২০টি ফ্রি প্রশ্ন কি পাওয়া যায়? হ্যাঁ! এবং পেমেন্ট কেবল সার্ভার যাচাইয়ের পরই সক্রিয় হয়।',
        ta: 'கே: தினசரி 20 இலவச வினாக்கள் கிடைக்குமா? ஆம்! கட்டணம் சர்வர் சரிபார்ப்புக்குப் பிறகே செயல்படுத்தப்படும்.',
      }),
    },
    {
      key: 'contact',
      title: pickLang(lang, {
        en: 'Contact & Support',
        hi: 'संपर्क और सहायता',
        bn: 'যোগাযোগ ও সহায়তা',
        ta: 'தொடர்பு & ஆதரவு',
      }),
      body: 'Support Desk: support@examratio.in · Available Monday–Saturday, 9:00 AM – 7:00 PM IST.',
    },
    {
      key: 'about',
      title: pickLang(lang, {
        en: 'About ExamRatio',
        hi: 'ExamRatio के बारे में',
        bn: 'ExamRatio সম্পর্কে',
        ta: 'ExamRatio பற்றி',
      }),
      body: pickLang(lang, {
        en: 'ExamRatio is built specifically for Indian SSC (CGL, CHSL, MTS, CPO, GD), Railway (RRB NTPC, Group D, ALP, JE, Technician), and State/Police exam aspirants seeking honest verified PYQs, live rankings, and focused bilingual practice.',
        hi: 'ExamRatio भारतीय SSC, रेलवे (RRB NTPC, Group D, ALP) और राज्य परीक्षाओं की तैयारी करने वाले छात्रों के लिए प्रमाणित PYQs, रैंकिंग और AI समाधान मंच है।',
        bn: 'ExamRatio ভারতীয় SSC, রেলওয়ে ও রাজ্য পরীক্ষার প্রস্তুতির জন্য তৈরি একটি নির্ভুল প্র্যাকটিস ও মক টেস্ট প্ল্যাটফর্ম।',
        ta: 'ExamRatio என்பது SSC, ரயில்வே மற்றும் மாநிலத் தேர்வுகளுக்குத் தயாராகும் இந்திய மாணவர்களுக்கான பயிற்சித் தளமாகும்.',
      }),
    },
    {
      key: 'privacy',
      title: pickLang(lang, {
        en: 'Privacy Policy',
        hi: 'गोपनीयता नीति',
        bn: 'গোপনীয়তা নীতি',
        ta: 'தனியுரிமைக் கொள்கை',
      }),
      body: pickLang(lang, {
        en: 'We store only your study attempts, bookmarks, mock scores, and verified account email securely using HttpOnly session cookies. Passwords and verification codes are cryptographically hashed.',
        hi: 'हम आपका अभ्यास डेटा, बुकमार्क और सत्यापित ईमेल सुरक्षित HttpOnly सेशन कुकीज़ के साथ रखते हैं। पासवर्ड और कोड हैश करके सहेजे जाते हैं।',
        bn: 'আপনার অনুশীলনের তথ্য ও ইমেইল HttpOnly কুকির মাধ্যমে সুরক্ষিতভাবে সংরক্ষিত হয়।',
        ta: 'உங்கள் பயிற்சித் தரவு மற்றும் சரிபார்க்கப்பட்ட மின்னஞ்சல் பாதுகாப்பான HttpOnly குக்கீகள் மூலம் சேமிக்கப்படுகின்றன.',
      }),
    },
    {
      key: 'terms',
      title: pickLang(lang, {
        en: 'Terms & Conditions',
        hi: 'नियम और शर्तें',
        bn: 'শর্তাবলী',
        ta: 'விதிமுறைகள் மற்றும் நிபந்தனைகள்',
      }),
      body: pickLang(lang, {
        en: 'ExamRatio mock scores reflect your real submitted responses under official CBT marking rules. Premium plans automatically expire at the end of the verified validity period unless extended.',
        hi: 'ExamRatio स्कोर आपके वास्तविक उत्तरों और आधिकारिक मार्किंग नियम पर आधारित होते हैं। प्रीमियम सदस्यता वैधता समाप्त होने पर स्वतः समाप्त हो जाती है।',
        bn: 'স্কোর আপনার প্রকৃত উত্তরের ওপর নির্ভরশীল। প্রিমিয়াম মেয়াদ শেষ হলে তা স্বয়ংক্রিয়ভাবে বন্ধ হয়ে যায়।',
        ta: 'மதிப்பெண்கள் அதிகாரப்பூர்வ CBT விதிகளின் அடிப்படையில் கணக்கிடப்படுகின்றன. செல்லுபடியாகும் காலம் முடிந்ததும் சந்தா காலாவதியாகும்.',
      }),
    },
  ];

  const downloadsTotalBytes = downloads.reduce((sum, item) => sum + (item.fileSizeBytes || 0), 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[var(--er-text)] tracking-tight">
          {t(lang, 'profileTitle')}
        </h1>
        <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] mt-1">
          {t(lang, 'profileSub')}
        </p>
      </div>

      {/* 1. Student Identity & Profile Hero Card */}
      <section className="relative overflow-hidden rounded-[22px] bg-[var(--er-card)] er-diagonal-pattern border border-[var(--er-border)] p-6 sm:p-8 shadow-lg">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 right-0 h-[3px] bg-gradient-to-r from-[#1D4ED8] via-[#2563EB]/60 to-transparent"
        />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4">
            <button
              type="button"
              onClick={openEditProfileModal}
              title={studentUser ? 'Edit Profile Photo & Details' : 'Sign In'}
              className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-blue-500/12 border-2 border-[#2563EB]/40 flex items-center justify-center shrink-0 overflow-hidden group cursor-pointer shadow-sm"
            >
              {studentUser?.avatarUrl && !heroAvatarFailed ? (
                <img
                  src={studentUser.avatarUrl}
                  alt={studentUser.displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setHeroAvatarFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : studentUser ? (
                <span className="text-2xl sm:text-3xl font-extrabold text-[#2563EB]">
                  {(studentUser.displayName || studentUser.email || 'S').charAt(0).toUpperCase()}
                </span>
              ) : (
                <User className="w-8 h-8 text-[#2563EB]" />
              )}
              {studentUser && (
                <span className="absolute bottom-1 right-1 w-6 h-6 rounded-lg bg-[#1D4ED8] text-white flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                  <Camera className="w-3.5 h-3.5" />
                </span>
              )}
            </button>

            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--er-accent-text)]">
                <span>{studentUser ? t(lang, 'syncedMode') : t(lang, 'guestMode')}</span>
                {studentUser && studentUser.emailVerified && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--er-success)]/15 border border-[var(--er-success)]/40 text-[10px] font-bold text-[var(--er-success)]">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>
                      {pickLang(lang, {
                        en: 'Email Verified',
                        hi: 'ईमेल सत्यापित',
                        bn: 'ইমেইল যাচাইকৃত',
                        ta: 'மின்னஞ்சல் சரிபார்க்கப்பட்டது',
                      })}
                    </span>
                  </span>
                )}
              </div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[var(--er-text)] truncate">
                {studentUser
                  ? studentUser.displayName
                  : pickLang(lang, {
                      en: 'Guest Aspirant',
                      hi: 'अतिथि परीक्षार्थी',
                      bn: 'অতিথি পরীক্ষার্থী',
                      ta: 'விருந்தினர் தேர்வர்',
                    })}
              </h2>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--er-text-secondary)]">
                {studentUser ? (
                  <>
                    {studentUser.email ? (
                      <span className="inline-flex items-center gap-1 truncate max-w-[260px]">
                        <Mail className="w-3.5 h-3.5 text-[var(--er-accent-text)] shrink-0" />
                        <span className="truncate">{studentUser.email}</span>
                      </span>
                    ) : (
                      <span className="font-mono-num text-[var(--er-text-muted)]">{studentUser.id}</span>
                    )}
                    {studentUser.phone && (
                      <span className="inline-flex items-center gap-1 font-mono-num">
                        <Phone className="w-3.5 h-3.5 text-[var(--er-accent-text)] shrink-0" />
                        <span>{studentUser.phone}</span>
                      </span>
                    )}
                    {studentUser.city && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[var(--er-accent-text)] shrink-0" />
                        <span>{studentUser.city}</span>
                      </span>
                    )}
                  </>
                ) : (
                  <span>
                    {pickLang(lang, {
                      en: 'Sign in to customize your profile, upload photo, and sync progress across devices.',
                      hi: 'प्रोफ़ाइल संपादित करने, फ़ोटो जोड़ने और सभी डिवाइस पर प्रगति सिंक करने के लिए साइन इन करें।',
                      bn: 'প্রোফাইল সাজাতে ও অগ্রগতি সিঙ্ক করতে সাইন ইন করুন।',
                      ta: 'சுயவிவரத்தைத் திருத்த மற்றும் முன்னேற்றத்தை ஒத்திசைக்க உள்நுழையவும்.',
                    })}
                  </span>
                )}
              </div>
              {studentUser?.bio && (
                <p className="text-xs text-[var(--er-text-muted)] line-clamp-2 max-w-xl">
                  {studentUser.bio}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {studentUser ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    openEditProfileModal();
                  }}
                  className="er-btn-primary min-h-[42px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Pencil className="w-4 h-4" />
                  <span>
                    {pickLang(lang, {
                      en: 'Edit Profile',
                      hi: 'प्रोफ़ाइल संपादित करें',
                      bn: 'প্রোফাইল এডিট',
                      ta: 'சுயவிவரத்தைத் திருத்து',
                    })}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    onSignOut();
                  }}
                  className="er-press-btn min-h-[42px] px-4 py-2 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 text-xs sm:text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{t(lang, 'signOut')}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="er-btn-primary min-h-[44px] px-5 py-2.5 rounded-xl text-xs sm:text-sm inline-flex items-center gap-2 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {pickLang(lang, {
                    en: 'Sign In / Create Account',
                    hi: 'साइन इन / रजिस्टर करें',
                    bn: 'সাইন ইন / অ্যাকাউন্ট তৈরি করুন',
                    ta: 'உள்நுழை / கணக்கு உருவாக்கு',
                  })}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Target Exams Selector Chips */}
        {studentUser && (
          <div className="mt-5 pt-4 border-t border-[var(--er-border)] flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--er-text-muted)]">
                {pickLang(lang, {
                  en: 'Target Exams:',
                  hi: 'लक्ष्य परीक्षाएं:',
                  bn: 'লক্ষ্য পরীক্ষা:',
                  ta: 'இலக்கு தேர்வுகள்:',
                })}
              </span>
              {(studentUser.selectedExams && studentUser.selectedExams.length > 0
                ? studentUser.selectedExams
                : [studentUser.targetExam]
              )
                .filter(Boolean)
                .map((ex) => (
                  <span
                    key={ex}
                    className="px-2.5 py-1 rounded-lg bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs font-semibold text-[var(--er-text)]"
                  >
                    {ex}
                  </span>
                ))}
            </div>
            {(onOpenExamSelector || onNavigate) && (
              <button
                type="button"
                onClick={() => {
                  playSoundEffect('click');
                  if (onOpenExamSelector) onOpenExamSelector();
                  else onNavigate?.('exam_select');
                }}
                className="er-press-btn min-h-[38px] px-3.5 py-1.5 rounded-xl border border-blue-500/45 bg-blue-500/10 hover:bg-blue-500/18 text-xs font-bold text-[var(--er-accent-text)] cursor-pointer"
              >
                {pickLang(lang, {
                  en: 'Edit Selected Exams',
                  hi: 'परीक्षाएं बदलें',
                  bn: 'পরীক্ষা পরিবর্তন করুন',
                  ta: 'தேர்வுகளை மாற்று',
                })}
              </button>
            )}
          </div>
        )}

        <div className="mt-6 pt-5 border-t border-[var(--er-border)] grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div>
            <div className="text-xs text-[var(--er-text-muted)]">
              {pickLang(lang, {
                en: 'Questions Solved',
                hi: 'हल किए गए प्रश्न',
                bn: 'সমাধানকৃত প্রশ্ন',
                ta: 'தீர்க்கப்பட்ட வினாக்கள்',
              })}
            </div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-[var(--er-text)] mt-0.5">
              {totalSolved}
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--er-text-muted)]">{t(lang, 'overallAccuracy')}</div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-[var(--er-success)] mt-0.5">
              {accuracy}%
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--er-text-muted)]">{t(lang, 'dailyStreak')}</div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-[var(--er-accent-text)] mt-0.5 inline-flex items-center gap-1.5">
              <Flame className="w-4 h-4" />
              <span>{streakStats.currentStreak}d</span>
            </div>
          </div>
          <div>
            <div className="text-xs text-[var(--er-text-muted)]">
              {pickLang(lang, {
                en: 'Mocks Completed',
                hi: 'मॉक टेस्ट पूर्ण',
                bn: 'সম্পন্ন মক টেস্ট',
                ta: 'முடிந்த மாதிரித் தேர்வுகள்',
              })}
            </div>
            <div className="text-xl sm:text-2xl font-extrabold font-mono-num text-[var(--er-text)] mt-0.5">
              {progress.mockHistory.length}
            </div>
          </div>
        </div>
      </section>

      {/* Membership & Subscription Plan Card */}
      <section className="p-5 sm:p-6 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-blue-500/12 border border-blue-500/35 text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
            {isPremium ? <Crown className="w-6 h-6" /> : <Award className="w-6 h-6" />}
          </div>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-[var(--er-text)]">
                {subscription?.planName ||
                  pickLang(lang, {
                    en: 'ExamRatio Membership',
                    hi: 'ExamRatio सदस्यता',
                    bn: 'ExamRatio মেম্বারশিপ',
                    ta: 'ExamRatio உறுப்பினர் திட்டம்',
                  })}
              </h3>
              <span
                className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold uppercase tracking-wider ${
                  isPremium
                    ? 'bg-blue-500/15 border-blue-500/45 text-[var(--er-accent-text)]'
                    : 'bg-[var(--er-success)]/15 border-[var(--er-success)]/40 text-[var(--er-success)]'
                }`}
              >
                {isPremium
                  ? subscription?.status === 'cancelled'
                    ? 'PREMIUM PLAN · RENEWAL OFF'
                    : 'PREMIUM PLAN'
                  : subscription?.status === 'expired'
                  ? 'PLAN EXPIRED · FREE PLAN'
                  : 'FREE PLAN'}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--er-text-secondary)] leading-relaxed">
              {isPremium
                ? pickLang(lang, {
                    en: 'Unlimited SSC & Railway mock tests, full PYQ question bank, detailed explanations, performance analytics, and mock history are unlocked.',
                    hi: 'असीमित SSC और रेलवे मॉक टेस्ट, पूर्ण PYQ बैंक, विस्तृत व्याख्याएं, विश्लेषण और मॉक इतिहास अनलॉक हैं।',
                    bn: 'আনলিমিটেড SSC ও রেলওয়ে মক টেস্ট, সম্পূর্ণ PYQ ব্যাংক, ব্যাখ্যা, বিশ্লেষণ ও মক ইতিহাস আনলক আছে।',
                    ta: 'வரம்பற்ற SSC & ரயில்வே தேர்வுகள், முழு PYQ வங்கி, விளக்கங்கள், பகுப்பாய்வு மற்றும் தேர்வு வரலாறு திறக்கப்பட்டுள்ளன.',
                  })
                : pickLang(lang, {
                    en: 'Includes 2 free mock tests (1 SSC + 1 Railway) and sample practice questions. Upgrade to unlock unlimited mocks, full PYQs, explanations, analytics & history.',
                    hi: 'इसमें 2 निःशुल्क मॉक टेस्ट (1 SSC + 1 रेलवे) और सैंपल अभ्यास प्रश्न शामिल हैं। असीमित मॉक, PYQ, व्याख्या व विश्लेषण के लिए अपग्रेड करें।',
                    bn: '২টি ফ্রি মক টেস্ট (১টি SSC + ১টি রেলওয়ে) এবং স্যাম্পল অনুশীলন অন্তর্ভুক্ত। আনলিমিটেড মক ও পূর্ণ সুবিধা পেতে আপগ্রেড করুন।',
                    ta: '2 இலவச மாதிரித் தேர்வுகள் (1 SSC + 1 ரயில்வே) மற்றும் மாதிரிப் பயிற்சி வினாக்கள் உள்ளன. முழு அணுகலுக்கு மேம்படுத்துங்கள்.',
                  })}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 pt-1">
              <div className="p-2.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)]">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--er-text-muted)]">
                  Current Plan
                </div>
                <div className="text-xs font-extrabold text-[var(--er-text)] mt-0.5 truncate">
                  {subscription?.planName || (isPremium ? 'ExamRatio Pro' : 'Free Tier')}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)]">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--er-text-muted)]">
                  Membership Status
                </div>
                <div className={`text-xs font-extrabold mt-0.5 ${isPremium ? 'text-[var(--er-success)]' : 'text-[var(--er-text)]'}`}>
                  {isPremium
                    ? subscription?.status === 'cancelled'
                      ? 'Active (Ends on Expiry)'
                      : 'Active'
                    : subscription?.status === 'expired'
                    ? 'Expired'
                    : 'Free Tier'}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)]">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--er-text-muted)]">
                  Purchase Date
                </div>
                <div className="text-xs font-bold font-mono-num text-[var(--er-text)] mt-0.5">
                  {formattedPurchaseDate || '—'}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)]">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--er-text-muted)]">
                  Expiry Date
                </div>
                <div className="text-xs font-bold font-mono-num text-[var(--er-accent-text)] mt-0.5">
                  {formattedExpiry || '—'}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)]">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-[var(--er-text-muted)]">
                  Remaining Days
                </div>
                <div className="text-xs font-extrabold font-mono-num text-[var(--er-text)] mt-0.5">
                  {isPremium && typeof subscription?.daysRemaining === 'number'
                    ? `${subscription.daysRemaining} days`
                    : '—'}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono-num text-[var(--er-text-muted)]">
              {!isPremium && subscription && (
                <span>
                  {pickLang(lang, {
                    en: 'Free Mocks:',
                    hi: 'फ्री मॉक:',
                    bn: 'ফ্রি মক:',
                    ta: 'இலவச தேர்வுகள்:',
                  })}{' '}
                  <strong className="text-[var(--er-text)]">
                    SSC {subscription.freeSscUsed}/{subscription.freeSscLimit} · Railway{' '}
                    {subscription.freeRailwayUsed}/{subscription.freeRailwayLimit}
                  </strong>
                </span>
              )}
              {aiQuota && (
                <span>
                  {pickLang(lang, {
                    en: 'VEDA AI Today:',
                    hi: 'आज VEDA AI:',
                    bn: 'আজ VEDA AI:',
                    ta: 'இன்று VEDA AI:',
                  })}{' '}
                  <strong className="text-[var(--er-text)]">
                    {aiQuota.isPremium
                      ? `${aiQuota.usedToday} (${pickLang(lang, {
                          en: 'Unlimited*',
                          hi: 'असीमित*',
                          bn: 'আনলিমিটেড*',
                          ta: 'வரம்பற்ற*',
                        })})`
                      : `${aiQuota.usedToday}/${aiQuota.dailyLimit}`}
                  </strong>
                </span>
              )}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start lg:self-center">
          <button
            type="button"
            onClick={() => (onNavigateSubscription ? onNavigateSubscription() : onNavigate?.('subscription'))}
            className="er-btn-primary min-h-[42px] px-4 py-2 rounded-xl text-xs inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Crown className="w-3.5 h-3.5" />
            <span>
              {isPremium
                ? pickLang(lang, {
                    en: 'Manage Subscription',
                    hi: 'सदस्यता प्रबंधित करें',
                    bn: 'সাবস্ক্রিপশন পরিচালনা',
                    ta: 'சந்தாவை நிர்வகி',
                  })
                : pickLang(lang, {
                    en: 'Upgrade to Premium',
                    hi: 'प्रीमियम में अपग्रेड करें',
                    bn: 'প্রিমিয়াম আপগ্রেড করুন',
                    ta: 'பிரீமியத்திற்கு மேம்படுத்து',
                  })}
            </span>
          </button>
        </div>
      </section>

      {/* Study Modules & Admin Shortcuts */}
      {onNavigate && (
        <section className="p-5 sm:p-6 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-4">
          <h3 className="text-base font-bold text-[var(--er-text)]">
            {pickLang(lang, {
              en: 'Study Tools & Portals',
              hi: 'अध्ययन उपकरण और पोर्टल',
              bn: 'স্টাডি টুলস ও পোর্টাল',
              ta: 'படிப்புக் கருவிகள் & தளங்கள்',
            })}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {(
              [
                [
                  'rankings',
                  Trophy,
                  pickLang(lang, {
                    en: 'Rankings & Badges',
                    hi: 'रैंकिंग व उपलब्धियाँ',
                    bn: 'র‌্যাঙ্কিং ও ব্যাজ',
                    ta: 'தரவரிசை & பதக்கங்கள்',
                  }),
                  pickLang(lang, {
                    en: 'Live student leaderboard',
                    hi: 'लाइव छात्र लीडरबोर्ड',
                    bn: 'লাইভ শিক্ষার্থী লিডারবোর্ড',
                    ta: 'நேரடி மாணவர் தரவரிசை',
                  }),
                ],
                [
                  'subscription',
                  Crown,
                  pickLang(lang, {
                    en: 'Subscription Plans',
                    hi: 'सदस्यता प्लान',
                    bn: 'সাবস্ক্রিপশন প্ল্যান',
                    ta: 'சந்தா திட்டங்கள்',
                  }),
                  pickLang(lang, {
                    en: 'Plans from ₹99/mo & billing',
                    hi: '₹99 से प्लान व बिलिंग',
                    bn: '₹৯৯ থেকে প্ল্যান ও বিলিং',
                    ta: '₹99 முதல் திட்டங்கள் & பில்லிங்',
                  }),
                ],
                [
                  'ai_dost',
                  Sparkles,
                  t(lang, 'navAiDost'),
                  pickLang(lang, {
                    en: 'AI Solutions, tricks & photo solver',
                    hi: 'AI सॉल्यूशंस, ट्रिक्स व फोटो सॉल्वर',
                    bn: 'ব্যক্তিগত টিউটর, ট্রিক ও ফটো সলভার',
                    ta: 'தனிப்பட்ட ஆசிரியர் & புகைப்படத் தீர்வு',
                  }),
                ],
                [
                  'analytics',
                  BarChart3,
                  t(lang, 'navAnalytics'),
                  pickLang(lang, {
                    en: 'Accuracy & weak topics',
                    hi: 'सटीकता व कमजोर विषय',
                    bn: 'নির্ভুলতা ও দুর্বল অধ্যায়',
                    ta: 'துல்லியம் & பலவீன தலைப்புகள்',
                  }),
                ],
                [
                  'study_plan',
                  CalendarCheck,
                  t(lang, 'navStudyPlan'),
                  `${progress.studyGoals.length} ${pickLang(lang, {
                    en: 'weekly goals',
                    hi: 'सक्रिय लक्ष्य',
                    bn: 'সাপ্তাহিক লক্ষ্য',
                    ta: 'வார இலக்குகள்',
                  })}`,
                ],
                [
                  'pyqs',
                  Layers,
                  t(lang, 'previousYearTitle'),
                  pickLang(lang, {
                    en: 'SSC & Railway PYQs',
                    hi: 'SSC व रेलवे PYQs',
                    bn: 'SSC ও রেলওয়ে PYQs',
                    ta: 'SSC & ரயில்வே PYQs',
                  }),
                ],
                [
                  'wrong',
                  RotateCcw,
                  t(lang, 'wrongTrackerTitle'),
                  `${progress.wrongQuestions.length} ${pickLang(lang, {
                    en: 'pending',
                    hi: 'लंबित',
                    bn: 'বাকি',
                    ta: 'நிலுவை',
                  })}`,
                ],
                [
                  'bookmarks',
                  BookMarked,
                  t(lang, 'bookmarksTitle'),
                  `${progress.bookmarks.length} ${pickLang(lang, {
                    en: 'saved',
                    hi: 'सहेजे गए',
                    bn: 'সংরক্ষিত',
                    ta: 'சேமிக்கப்பட்டவை',
                  })}`,
                ],
                [
                  'about',
                  Info,
                  pickLang(lang, {
                    en: 'About ExamRatio',
                    hi: 'ExamRatio के बारे में',
                    bn: 'ExamRatio সম্পর্কে',
                    ta: 'ExamRatio பற்றி',
                  }),
                  pickLang(lang, {
                    en: 'Platform overview, policies & agreements',
                    hi: 'मंच परिचय, नीतियाँ और उपयोग शर्तें',
                    bn: 'প্ল্যাটফর্ম পরিচিতি, নীতি ও শর্তাবলী',
                    ta: 'தள அறிமுகம், கொள்கைகள் & விதிமுறைகள்',
                  }),
                ],
              ] as const
            ).map(([targetView, Icon, label, sub]) => {
              const isLockedGuest = !studentUser && targetView !== 'about';
              return (
                <button
                  key={targetView}
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    onNavigate(targetView);
                  }}
                  className="er-press-card min-h-[60px] p-3.5 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)] hover:border-[#2563EB]/60 flex items-center justify-between gap-3 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="er-icon-box w-9 h-9 rounded-xl bg-[var(--er-card)] border border-[var(--er-border)] text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--er-text)] truncate">{label}</div>
                      <div className="text-xs text-[var(--er-text-muted)] truncate">{sub}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isLockedGuest && (
                      <Lock className="w-3.5 h-3.5 text-[var(--er-text-muted)]" aria-label="Login required" />
                    )}
                    <ChevronRight className="w-4 h-4 text-[var(--er-text-muted)] shrink-0" />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Settings Grid: Language, Theme, Sound, Normal Downloads Row + Alerts & Account Security */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Appearance, Language & Audio Preferences */}
        <section className="lg:col-span-7 p-6 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-5">
          {/* 4-Language Selector */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
              <Languages className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--er-text)]">{t(lang, 'languageLabel')}</h3>
              <p className="text-xs text-[var(--er-text-muted)]">
                {pickLang(lang, {
                  en: 'Select from English, Hindi, Bengali, or Tamil anytime',
                  hi: 'English, हिन्दी, বাংলা या தமிழ் में से कभी भी चुनें',
                  bn: 'যেকোনো সময় English, हिन्दी, বাংলা বা தமிழ் নির্বাচন করুন',
                  ta: 'English, हिन्दी, বাংলা அல்லது தமிழ் மொழியை எப்போதும் தேர்ந்தெடுக்கலாம்',
                })}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {getActiveLanguages().map((item) => {
              const active = lang === item.code;
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    onChangeLang(item.code);
                  }}
                  aria-pressed={active}
                  className={`er-press-btn p-3 rounded-2xl border text-left cursor-pointer flex flex-col justify-between gap-2 ${
                    active
                      ? 'border-[#2563EB] bg-[#2563EB] text-white'
                      : 'border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/60 text-[var(--er-text)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-sm font-bold leading-tight">{item.nativeName}</span>
                    {active && <Check className="w-4 h-4 shrink-0 stroke-[2.5]" />}
                  </div>
                  <span
                    className={`text-[11px] font-medium ${
                      active ? 'text-white/85' : 'text-[var(--er-text-muted)]'
                    }`}
                  >
                    {item.englishName}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Dark / Light / System Theme Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-[var(--er-border)]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
                {themePreference === 'system' ? (
                  <Monitor className="w-5 h-5" />
                ) : theme === 'dark' ? (
                  <Moon className="w-5 h-5" />
                ) : (
                  <Sun className="w-5 h-5" />
                )}
              </div>
              <div>
                <div className="text-sm font-semibold text-[var(--er-text)]">
                  {pickLang(lang, {
                    en: 'Color Theme',
                    hi: 'रंग थीम',
                    bn: 'রঙের থিম',
                    ta: 'நிறத் தீம்',
                  })}
                </div>
                <div className="text-xs text-[var(--er-text-muted)]">
                  {themePreference === 'system'
                    ? `Auto OS Match (Currently ${theme === 'dark' ? 'Dark' : 'Light'})`
                    : theme === 'dark'
                    ? pickLang(lang, {
                        en: 'Navy & Royal Blue Dark',
                        hi: 'नेवी और रॉयल ब्लू डार्क',
                        bn: 'নেভি ও রয়্যাল ব্লু ডার্ক',
                        ta: 'கருநீல இருண்ட பயன்முறை',
                      })
                    : pickLang(lang, {
                        en: 'Clean Blue & White',
                        hi: 'क्लीन ब्लू और व्हाइट',
                        bn: 'ক্লিন ব্লু ও হোয়াইট',
                        ta: 'நீலம் & வெள்ளை',
                      })}
                </div>
              </div>
            </div>

            <div className="inline-flex p-1 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] gap-1">
              <button
                type="button"
                onClick={() => {
                  playSoundEffect('click');
                  onChangeTheme('system');
                }}
                aria-pressed={themePreference === 'system'}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  themePreference === 'system'
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                <span>System</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  playSoundEffect('click');
                  onChangeTheme('dark');
                }}
                aria-pressed={themePreference === 'dark'}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  themePreference === 'dark'
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Dark</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  playSoundEffect('click');
                  onChangeTheme('light');
                }}
                aria-pressed={themePreference === 'light'}
                className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  themePreference === 'light'
                    ? 'bg-[#2563EB] text-white'
                    : 'text-[var(--er-text-secondary)] hover:text-[var(--er-text)]'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Light</span>
              </button>
            </div>
          </div>

          {/* Sound Effects Toggle & Volume Control */}
          <div className="pt-4 border-t border-[var(--er-border)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
                  {soundEnabled ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
                </div>
                <div>
                  <div className="text-sm font-semibold text-[var(--er-text)]">
                    {pickLang(lang, {
                      en: 'Sound Effects & Feedback',
                      hi: 'ध्वनि प्रभाव व फीडबैक',
                      bn: 'সাউন্ড ইফেক্ট ও ফিডব্যাক',
                      ta: 'ஒலி விளைவுகள்',
                    })}
                  </div>
                  <div className="text-xs text-[var(--er-text-muted)]">
                    {pickLang(lang, {
                      en: 'Subtle chime for answers, unlocks & mock completion',
                      hi: 'सही/गलत उत्तर, उपलब्धि व टेस्ट पूर्ण होने पर ध्वनि',
                      bn: 'সঠিক উত্তর ও টেস্ট সম্পন্ন হওয়ার শব্দ',
                      ta: 'விடைகள் மற்றும் தேர்வு முடிவில் ஒலி',
                    })}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const next = !soundEnabled;
                    onChangeSoundPrefs(next, soundVolume);
                    if (next) playSoundEffect('correct');
                  }}
                  className={`er-press-btn min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                    soundEnabled
                      ? 'bg-[#2563EB] text-white'
                      : 'border border-[var(--er-border)] bg-[var(--er-card-alt)] text-[var(--er-text-secondary)]'
                  }`}
                >
                  {soundEnabled
                    ? pickLang(lang, { en: 'Sound ON', hi: 'चालू', bn: 'চালু', ta: 'இயக்கு' })
                    : pickLang(lang, { en: 'Muted', hi: 'म्यूट', bn: 'মিউট', ta: 'ஒலியடக்கு' })}
                </button>
              </div>
            </div>

            {soundEnabled && (
              <div className="flex items-center gap-3 pl-13">
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={soundVolume}
                  onChange={(e) => onChangeSoundPrefs(true, Number(e.target.value))}
                  aria-label="Sound effects volume"
                  className="flex-1 accent-[#2563EB] cursor-pointer"
                />
                <span className="text-xs font-mono-num text-[var(--er-text-muted)] w-10 text-right">
                  {Math.round(soundVolume * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => {
                    playSoundEffect('unlock');
                    triggerHaptic(12);
                  }}
                  className="px-3 py-1 rounded-lg border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB] text-[11px] font-semibold text-[var(--er-text)] cursor-pointer"
                >
                  {pickLang(lang, { en: 'Test', hi: 'टेस्ट', bn: 'টেস্ট', ta: 'சோதனை' })}
                </button>
              </div>
            )}
          </div>

          {/* Normal-Sized Downloads Setting Row */}
          <div
            id="settings-downloads"
            className="flex items-center justify-between gap-4 pt-4 border-t border-[var(--er-border)]"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
                <Download className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[var(--er-text)]">
                  {pickLang(lang, {
                    en: 'Downloads',
                    hi: 'डाउनलोड',
                    bn: 'ডাউনলোড',
                    ta: 'பதிவிறக்கங்கள்',
                  })}
                </div>
                <div className="text-xs text-[var(--er-text-muted)] font-mono-num">
                  {downloadsLoading
                    ? 'Loading saved PDFs...'
                    : downloads.length > 0
                    ? `${downloads.length} saved PDFs · ${formatDownloadBytes(downloadsTotalBytes)}`
                    : pickLang(lang, {
                        en: 'Saved PYQ papers & Digital Library PDFs',
                        hi: 'डाउनलोड किए गए PYQ पेपर और ई-बुक',
                        bn: 'ডাউনলোড করা PYQ ও ই-বুক ফাইল',
                        ta: 'சேமிக்கப்பட்ட PYQ & புத்தக PDF-கள்',
                      })}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                playSoundEffect('click');
                setDownloadsModalOpen(true);
              }}
              className="er-press-btn min-h-[38px] px-4 py-1.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB]/60 text-xs font-semibold text-[var(--er-text)] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <span>
                {pickLang(lang, {
                  en: 'Manage',
                  hi: 'प्रबंधित करें',
                  bn: 'পরিচালনা',
                  ta: 'நிர்வகி',
                })}
              </span>
              {downloads.length > 0 && (
                <span className="px-1.5 py-0.5 rounded-md bg-blue-500/15 text-[10px] font-bold text-[var(--er-accent-text)]">
                  {downloads.length}
                </span>
              )}
            </button>
          </div>
        </section>

        {/* Reminders, Study Goals & App Install */}
        <section className="lg:col-span-5 p-6 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-5">
          <h3 className="text-base font-bold text-[var(--er-text)]">
            {pickLang(lang, {
              en: 'Study Alerts & App',
              hi: 'अध्ययन अलर्ट और ऐप',
              bn: 'স্টাডি অ্যালার্ট ও অ্যাপ',
              ta: 'படிப்பு எச்சரிக்கைகள் & செயலி',
            })}
          </h3>

          <div className="space-y-3 py-2 border-b border-[var(--er-border)]">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
                  {reminder.enabled ? <Bell className="w-5 h-5" /> : <BellOff className="w-5 h-5" />}
                </div>
                <div>
                  <div className="text-sm font-semibold text-[var(--er-text)]">
                    {pickLang(lang, {
                      en: 'Daily Study Reminders (Up to 5/day)',
                      hi: 'दैनिक अध्ययन रिमाइंडर (दिन में 5 तक)',
                      bn: 'দৈনিক স্টাডি রিমাইন্ডার (দিনে ৫টি পর্যন্ত)',
                      ta: 'தினசரி படிப்பு நினைவூட்டல்கள் (நாளுக்கு 5 வரை)',
                    })}
                  </div>
                  <div className="text-xs text-[var(--er-text-muted)]">
                    Timezone: <span className="font-mono-num">{reminder.preferences.timezone}</span>
                    {reminder.permission === 'denied' && ' · Browser notifications blocked'}
                  </div>
                </div>
              </div>
              {reminder.permission === 'default' && (
                <button
                  type="button"
                  onClick={() => void reminder.requestNotificationPermission()}
                  className="er-press-btn min-h-[34px] px-3 rounded-xl border border-blue-500/45 bg-blue-500/12 text-[var(--er-accent-text)] text-[11px] font-bold cursor-pointer shrink-0"
                >
                  Allow Browser Alerts
                </button>
              )}
            </div>

            {reminder.permission === 'denied' && (
              <div className="p-2.5 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[11px] text-[var(--er-text-muted)]">
                Browser notification permission was denied. In-app banners remain active; enable notifications in browser site settings if you want background alerts.
              </div>
            )}

            {/* 5 Study Reminder Slots */}
            <div className="space-y-2">
              {reminder.preferences.slots.map((slot) => (
                <div
                  key={slot.id}
                  className="px-3 py-2 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] flex items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <Clock className="w-3.5 h-3.5 text-[var(--er-accent-text)] shrink-0" />
                    <span className="text-xs font-medium text-[var(--er-text)] truncate">{slot.label}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      type="time"
                      value={slot.time}
                      onChange={(e) => void reminder.updateSlot(slot.id, { time: e.target.value })}
                      aria-label={`${slot.label} time`}
                      className="px-2 py-1 rounded-lg border border-[var(--er-border)] bg-[var(--er-bg)] text-[11px] font-mono-num text-[var(--er-text)]"
                    />
                    <button
                      type="button"
                      onClick={() => void reminder.updateSlot(slot.id, { enabled: !slot.enabled })}
                      className={`min-w-[54px] px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                        slot.enabled
                          ? 'bg-[#2563EB] text-white'
                          : 'border border-[var(--er-border)] bg-[var(--er-bg)] text-[var(--er-text-secondary)]'
                      }`}
                    >
                      {slot.enabled ? 'On' : 'Off'}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Quiet Hours & Broadcast Alerts Opt-in */}
            <div className="p-3 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[var(--er-text)]">Quiet Hours</div>
                  <div className="text-[11px] text-[var(--er-text-muted)]">
                    Silence reminders during rest hours
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void reminder.updateQuietHours({
                      quietHoursEnabled: !reminder.preferences.quietHoursEnabled,
                    })
                  }
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    reminder.preferences.quietHoursEnabled
                      ? 'bg-[#2563EB] text-white'
                      : 'border border-[var(--er-border)] bg-[var(--er-bg)] text-[var(--er-text-secondary)]'
                  }`}
                >
                  {reminder.preferences.quietHoursEnabled ? 'On' : 'Off'}
                </button>
              </div>
              {reminder.preferences.quietHoursEnabled && (
                <div className="flex items-center gap-2 text-xs">
                  <input
                    type="time"
                    value={reminder.preferences.quietHoursStart}
                    onChange={(e) =>
                      void reminder.updateQuietHours({ quietHoursStart: e.target.value })
                    }
                    aria-label="Quiet hours start"
                    className="px-2 py-1 rounded-lg border border-[var(--er-border)] bg-[var(--er-bg)] text-[11px] font-mono-num text-[var(--er-text)]"
                  />
                  <span className="text-[var(--er-text-muted)]">to</span>
                  <input
                    type="time"
                    value={reminder.preferences.quietHoursEnd}
                    onChange={(e) =>
                      void reminder.updateQuietHours({ quietHoursEnd: e.target.value })
                    }
                    aria-label="Quiet hours end"
                    className="px-2 py-1 rounded-lg border border-[var(--er-border)] bg-[var(--er-bg)] text-[11px] font-mono-num text-[var(--er-text)]"
                  />
                </div>
              )}

              <div className="pt-2 border-t border-[var(--er-border)] flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[var(--er-text)]">Exam &amp; Paper Alerts</div>
                  <div className="text-[11px] text-[var(--er-text-muted)]">
                    Receive notifications about new mock tests &amp; exam dates
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void reminder.setOptInBroadcasts(!reminder.optInBroadcasts)}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    reminder.optInBroadcasts
                      ? 'bg-[#2563EB] text-white'
                      : 'border border-[var(--er-border)] bg-[var(--er-bg)] text-[var(--er-text-secondary)]'
                  }`}
                >
                  {reminder.optInBroadcasts ? 'Subscribed' : 'Muted'}
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 py-2">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
                <Target className="w-5 h-5" />
              </div>
              <div>
                <div className="text-sm font-semibold text-[var(--er-text)]">{t(lang, 'navStudyPlan')}</div>
                <div className="text-xs text-[var(--er-text-muted)] font-mono-num">
                  {progress.studyGoals.length}{' '}
                  {pickLang(lang, {
                    en: 'weekly goals configured',
                    hi: 'साप्ताहिक लक्ष्य सहेजे गए',
                    bn: 'সাপ্তাহিক লক্ষ্য নির্ধারিত',
                    ta: 'வார இலக்குகள் அமைக்கப்பட்டுள்ளன',
                  })}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenStudyPlan}
              className="er-press-btn min-h-[40px] px-4 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-semibold text-[var(--er-text)] hover:border-[#2563EB]/60 cursor-pointer shrink-0"
            >
              {pickLang(lang, { en: 'Manage', hi: 'प्रबंधित करें', bn: 'পরিচালনা', ta: 'நிர்வகி' })}
            </button>
          </div>
        </section>
      </div>

      {/* Password & Security + Support & Legal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {studentUser && (
          <section
            id="settings-password"
            className="lg:col-span-5 p-6 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[var(--er-text)]">
                  {pickLang(lang, {
                    en: 'Password & Security',
                    hi: 'पासवर्ड और सुरक्षा',
                    bn: 'পাসওয়ার্ড ও নিরাপত্তা',
                    ta: 'கடவுச்சொல் & பாதுகாப்பு',
                  })}
                </h3>
                <p className="text-xs text-[var(--er-text-muted)]">
                  {pickLang(lang, {
                    en: 'Registered credentials & account recovery options',
                    hi: 'पंजीकृत विवरण और पासवर्ड रिकवरी विकल्प',
                    bn: 'নিবন্ধিত অ্যাকাউন্ট তথ্য ও রিকভারি',
                    ta: 'பதிவுசெய்யப்பட்ட விவரங்கள் & மீட்பு விருப்பங்கள்',
                  })}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-xs">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--er-text-muted)]">
                  Registered Email
                </div>
                <div className="font-semibold text-[var(--er-text)] truncate mt-0.5">
                  {studentUser.email || '—'}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--er-text-muted)]">
                  Account ID
                </div>
                <div className="font-mono-num font-bold text-[var(--er-accent-text)] truncate mt-0.5">
                  {studentUser.id}
                </div>
              </div>
            </div>

            {studentUser.authProvider === 'google' ? (
              <div className="p-3.5 rounded-xl bg-blue-500/8 border border-blue-500/30 text-xs text-[var(--er-text-secondary)] leading-relaxed">
                Signed in with Google Authentication. Password management is handled securely by your Google account.
              </div>
            ) : (
              <>
            <form onSubmit={handleChangePassword} className="space-y-3">
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                placeholder={pickLang(lang, {
                  en: 'Current Password',
                  hi: 'वर्तमान पासवर्ड',
                  bn: 'বর্তমান পাসওয়ার্ড',
                  ta: 'தற்போதைய கடவுச்சொல்',
                })}
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] placeholder:text-[var(--er-text-muted)] focus:outline-none focus:border-[#2563EB]"
              />
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                minLength={6}
                placeholder={pickLang(lang, {
                  en: 'New Password (min 6 chars)',
                  hi: 'नया पासवर्ड (कम से कम 6 अक्षर)',
                  bn: 'নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)',
                  ta: 'புதிய கடவுச்சொல் (குறைந்தது 6 எழுத்துகள்)',
                })}
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] placeholder:text-[var(--er-text-muted)] focus:outline-none focus:border-[#2563EB]"
              />
              <input
                type="password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                required
                minLength={6}
                placeholder={pickLang(lang, {
                  en: 'Confirm New Password',
                  hi: 'नया पासवर्ड पुनः लिखें',
                  bn: 'নতুন পাসওয়ার্ড নিশ্চিত করুন',
                  ta: 'புதிய கடவுச்சொல்லை உறுதிப்படுத்து',
                })}
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] placeholder:text-[var(--er-text-muted)] focus:outline-none focus:border-[#2563EB]"
              />
              {pwStatus && (
                <p
                  className={`text-xs font-medium ${
                    pwStatus.type === 'ok' ? 'text-[var(--er-success)]' : 'text-rose-500'
                  }`}
                >
                  {pwStatus.msg}
                </p>
              )}
              <button
                type="submit"
                disabled={pwBusy}
                className="er-btn-primary w-full min-h-[42px] px-4 rounded-xl text-xs cursor-pointer disabled:opacity-60"
              >
                {pwBusy
                  ? '...'
                  : pickLang(lang, {
                      en: 'Update Password',
                      hi: 'पासवर्ड अपडेट करें',
                      bn: 'পাসওয়ার্ড আপডেট করুন',
                      ta: 'கடவுச்சொல்லைப் புதுப்பி',
                    })}
              </button>
              {onForgotPassword && (
                <button
                  type="button"
                  onClick={() => {
                    playSoundEffect('click');
                    onForgotPassword();
                  }}
                  className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[var(--er-accent)] text-xs font-bold text-[var(--er-accent-text)] cursor-pointer transition-colors"
                >
                  Forgot Password? Send Recovery Link
                </button>
              )}
            </form>

            {/* Recovery Code Regeneration */}
            <div className="pt-4 border-t border-[var(--er-border)] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-[var(--er-accent-text)]">
                    Account Recovery Code
                  </h4>
                  <p className="text-[11px] text-[var(--er-text-muted)]">
                    {studentUser.hasRecoveryCode
                      ? 'Active & hashed on server. Regenerate anytime if misplaced.'
                      : 'Generate a personal Recovery Code for OTP-free password recovery.'}
                  </p>
                </div>
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!recPassword || recBusy) return;
                  setRecBusy(true);
                  setRecError('');
                  setNewRecoveryCode(null);
                  try {
                    const headers: Record<string, string> = {
                      'Content-Type': 'application/json',
                      'X-ExamRatio-Client': getOrCreateClientId(),
                    };
                    if (studentToken) headers.Authorization = `Bearer ${studentToken}`;
                    const res = await fetch('/api/auth/regenerate-recovery-code', {
                      method: 'POST',
                      credentials: 'include',
                      headers,
                      body: JSON.stringify({ currentPassword: recPassword }),
                    });
                    const d = await res.json().catch(() => ({}));
                    if (!res.ok) {
                      setRecError(d?.error || 'Could not regenerate Recovery Code.');
                      return;
                    }
                    playSoundEffect('complete');
                    setNewRecoveryCode(d.recoveryCode || null);
                    setRecRevealed(false);
                    setRecSavedConfirmed(false);
                    setRecPassword('');
                  } catch {
                    setRecError('Network error while generating Recovery Code.');
                  } finally {
                    setRecBusy(false);
                  }
                }}
                className="flex flex-col sm:flex-row gap-2"
              >
                <input
                  type="password"
                  required
                  value={recPassword}
                  onChange={(e) => setRecPassword(e.target.value)}
                  placeholder="Verify current password..."
                  className="flex-1 min-h-[38px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs text-[var(--er-text)]"
                />
                <button
                  type="submit"
                  disabled={recBusy}
                  className="min-h-[38px] px-3.5 rounded-xl border border-blue-500/45 bg-blue-500/10 hover:bg-blue-500/18 text-xs font-bold text-[var(--er-accent-text)] cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {recBusy ? 'Generating...' : 'Regenerate Code'}
                </button>
              </form>

              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/40 text-xs text-[var(--er-text-secondary)] space-y-2">
                <div className="font-extrabold text-amber-700 dark:text-amber-300">
                  ⚠️ IMPORTANT – SAVE YOUR RECOVERY CODE
                </div>
                <p className="font-semibold text-[var(--er-text)]">
                  Your Recovery Code is extremely important for your account security.
                </p>
                <ul className="space-y-1 pl-5 list-disc text-[11px] leading-relaxed">
                  <li>This code is required to recover your account if you lose access.</li>
                  <li>Without this code, account recovery will NOT be possible.</li>
                  <li>ExamRatio cannot guarantee account recovery if the Recovery Code is lost.</li>
                  <li>Never share this code with anyone.</li>
                  <li>Save it somewhere safe before proceeding.</li>
                </ul>
              </div>

              {recError && <p className="text-xs text-rose-500 font-medium">{recError}</p>}
              {newRecoveryCode && (
                <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/40 space-y-3">
                  <div className="text-[10px] font-bold uppercase text-[var(--er-accent-text)]">
                    New Private Recovery Code (Save Now — Shown Once)
                  </div>
                  <div className="font-mono-num text-sm font-black tracking-wider text-[var(--er-text)] select-none">
                    {recRevealed
                      ? newRecoveryCode
                      : `ER-••••-••••-${newRecoveryCode.slice(-4)}`}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setRecRevealed((p) => !p)}
                      className="px-2.5 py-1 rounded-lg border border-[var(--er-border)] bg-[var(--er-card)] text-[11px] font-bold text-[var(--er-text)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>{recRevealed ? 'Hide Code' : 'Reveal Code'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(newRecoveryCode).catch(() => undefined);
                        setRecCopied(true);
                        window.setTimeout(() => setRecCopied(false), 2000);
                      }}
                      className="px-2.5 py-1 rounded-lg border border-[var(--er-border)] bg-[var(--er-card)] text-[11px] font-bold text-[var(--er-text)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      {recCopied ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                      <span>{recCopied ? 'Copied' : 'Copy'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const blob = new Blob(
                          [
                            `ExamRatio Recovery Code\nAccount: ${studentUser.email || studentUser.id}\nCode: ${newRecoveryCode}\n`,
                          ],
                          { type: 'text/plain;charset=utf-8' }
                        );
                        const u = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = u;
                        a.download = `examratio-recovery-code-${studentUser.id}.txt`;
                        document.body.appendChild(a);
                        a.click();
                        a.remove();
                        window.setTimeout(() => URL.revokeObjectURL(u), 1000);
                      }}
                      className="px-2.5 py-1 rounded-lg border border-[var(--er-border)] bg-[var(--er-card)] text-[11px] font-bold text-[var(--er-text)] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>Download .txt</span>
                    </button>
                  </div>
                  <label className="flex items-center gap-2 text-xs font-semibold text-[var(--er-text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recSavedConfirmed}
                      onChange={(e) => setRecSavedConfirmed(e.target.checked)}
                      className="w-4 h-4 accent-[#2563EB]"
                    />
                    <span>I have saved my Recovery Code safely.</span>
                  </label>
                  <button
                    type="button"
                    disabled={!recSavedConfirmed}
                    onClick={() => {
                      setNewRecoveryCode(null);
                      setRecRevealed(false);
                      setRecSavedConfirmed(false);
                    }}
                    className="er-btn-primary px-3 py-1.5 rounded-lg text-xs cursor-pointer disabled:opacity-45"
                  >
                    Done
                  </button>
                </div>
              )}
            </div>
              </>
            )}
          </section>
        )}

        {/* Authorized Devices (Max 2 Devices per Account) */}
        {studentUser && (
          <section className="lg:col-span-12 p-6 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[var(--er-text)]">
                    Authorized Devices (Up to 2 Devices)
                  </h3>
                  <p className="text-xs text-[var(--er-text-muted)]">
                    Manage active sign-in sessions for your subscription &amp; account ({authorizedDevices.length}/2 active)
                  </p>
                </div>
              </div>
              <span className="font-mono-num text-xs font-bold text-[var(--er-accent-text)]">
                {authorizedDevices.length} / 2 Active
              </span>
            </div>

            {authorizedDevices.length === 0 ? (
              <p className="text-xs text-[var(--er-text-muted)]">
                No other active device sessions recorded.
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {authorizedDevices.map((dev) => (
                  <div
                    key={dev.sessionId}
                    className="p-4 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)] flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-bold text-[var(--er-text)]">
                        <span className="truncate">{dev.deviceName}</span>
                        {dev.isCurrent && (
                          <span className="text-[10px] font-bold text-emerald-500">· This Device</span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono-num text-[var(--er-text-muted)] mt-0.5">
                        Last active: {new Date(dev.lastActiveAt).toLocaleString()}
                      </div>
                    </div>
                    {!dev.isCurrent && (
                      <button
                        type="button"
                        disabled={revokingDeviceId === dev.sessionId}
                        onClick={() => void handleRevokeAuthorizedDevice(dev.sessionId)}
                        className="min-h-[34px] px-3 rounded-xl border border-rose-500/35 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-bold text-rose-400 inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Permissions & Privacy Controls */}
        <section className="lg:col-span-12 p-6 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-emerald-400 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[var(--er-text)]">Permissions &amp; Privacy</h3>
                <p className="text-xs text-[var(--er-text-muted)]">
                  Manage browser notifications, PDF downloads &amp; local offline cache safely
                </p>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/12 border border-emerald-500/30 text-[11px] font-bold text-emerald-400">
              No Unnecessary Media Permissions Requested
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 text-xs">
            <div className="p-4 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)] flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--er-text)] inline-flex items-center gap-1.5">
                    <Bell className="w-4 h-4 text-[var(--er-accent-text)]" />
                    <span>Notifications</span>
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      reminder.permission === 'granted'
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : reminder.permission === 'denied'
                          ? 'bg-rose-500/15 text-rose-400'
                          : 'bg-amber-500/15 text-amber-400'
                    }`}
                  >
                    {reminder.permission}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--er-text-secondary)] leading-relaxed">
                  {reminder.permission === 'granted'
                    ? 'Study reminders & exam alerts are enabled for this browser.'
                    : reminder.permission === 'denied'
                      ? 'Notifications are blocked in your browser. Click the lock/site icon beside the address bar to set Notifications to Allow.'
                      : 'Allow notifications for daily study reminders and streak alerts.'}
                </p>
              </div>
              {reminder.permission === 'default' && (
                <button
                  type="button"
                  onClick={() => void reminder.requestNotificationPermission()}
                  className="er-btn-primary min-h-[36px] px-3 rounded-xl text-xs font-bold cursor-pointer"
                >
                  Enable Notifications
                </button>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)] flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--er-text)] inline-flex items-center gap-1.5">
                    <Download className="w-4 h-4 text-sky-400" />
                    <span>PDF Downloads</span>
                  </span>
                  <span className="px-2 py-0.5 rounded bg-sky-500/15 text-sky-400 text-[10px] font-bold uppercase">
                    Native Browser Save
                  </span>
                </div>
                <p className="text-[11px] text-[var(--er-text-secondary)] leading-relaxed">
                  Uses your device&apos;s built-in download manager for PYQs &amp; Books without asking for camera, contacts, or photo gallery permissions.
                </p>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)] flex flex-col justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[var(--er-text)] inline-flex items-center gap-1.5">
                    <HardDrive className="w-4 h-4 text-[var(--er-accent-text)]" />
                    <span>Local UI Cache</span>
                  </span>
                  <span className="text-[10px] font-mono-num text-[var(--er-text-muted)]">Safe</span>
                </div>
                <p className="text-[11px] text-[var(--er-text-secondary)] leading-relaxed">
                  Clears dismissed banners &amp; reminder alert logs locally. Your account, subscription, and test history remain safe on the server.
                </p>
              </div>
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => {
                    try {
                      localStorage.removeItem('examratio_reminder_sent_log_v2');
                      localStorage.removeItem('examratio_popup_meta_v1');
                      setCacheNotice('Local UI cache cleared safely.');
                      window.setTimeout(() => setCacheNotice(''), 3000);
                    } catch {
                      setCacheNotice('Unable to clear cache.');
                    }
                  }}
                  className="min-h-[36px] w-full px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card)] text-xs font-bold text-[var(--er-text)] hover:border-[#2563EB] cursor-pointer"
                >
                  Clear Local UI Cache
                </button>
                {cacheNotice && <p className="text-[11px] text-emerald-500 font-semibold">{cacheNotice}</p>}
              </div>
            </div>
          </div>
        </section>

        <section
          className={`${
            studentUser && studentUser.authProvider !== 'google' ? 'lg:col-span-7' : 'lg:col-span-12'
          } p-6 rounded-[18px] bg-[var(--er-card)] border border-[var(--er-border)] space-y-4`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)] text-[var(--er-accent-text)] flex items-center justify-center shrink-0">
                <HelpCircle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[var(--er-text)]">
                  {pickLang(lang, {
                    en: 'Help, Support & Legal',
                    hi: 'सहायता, संपर्क व कानूनी जानकारी',
                    bn: 'সহায়তা ও আইনি তথ্য',
                    ta: 'உதவி, ஆதரவு & சட்டத் தகவல்',
                  })}
                </h3>
                <p className="text-xs text-[var(--er-text-muted)] font-mono-num">
                  ExamRatio App v2.5.0 · SSC & Railway Edition
                </p>
              </div>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => {
                  playSoundEffect('click');
                  onNavigate('about');
                }}
                className="er-press-btn min-h-[38px] px-3.5 py-1.5 rounded-xl border border-blue-500/45 bg-blue-500/10 hover:bg-blue-500/18 text-xs font-bold text-[var(--er-accent-text)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Info className="w-3.5 h-3.5" />
                <span>About ExamRatio &amp; Policies</span>
              </button>
            )}
          </div>

          <div className="divide-y divide-[var(--er-border)] rounded-2xl border border-[var(--er-border)] bg-[var(--er-card-alt)] overflow-hidden">
            {infoDocs.map((doc) => {
              const isOpen = openDoc === doc.key;
              return (
                <div key={doc.key}>
                  <button
                    type="button"
                    onClick={() => {
                      playSoundEffect('click');
                      setOpenDoc(isOpen ? null : doc.key);
                    }}
                    className="w-full min-h-[46px] px-4 py-2.5 flex items-center justify-between gap-3 text-left text-xs sm:text-sm font-semibold text-[var(--er-text)] hover:text-[var(--er-accent-text)] cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      {doc.key === 'contact' ? (
                        <Mail className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />
                      ) : doc.key === 'about' ? (
                        <Info className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />
                      ) : (
                        <FileText className="w-4 h-4 text-[var(--er-accent-text)] shrink-0" />
                      )}
                      <span>{doc.title}</span>
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-[var(--er-text-muted)] transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-3.5 text-xs text-[var(--er-text-secondary)] leading-relaxed bg-[var(--er-bg)]/50 border-t border-[var(--er-border)] pt-2.5 space-y-3">
                      <p>{doc.body}</p>
                      {doc.key === 'about' && (
                        <div className="pt-2.5 border-t border-[var(--er-border)] flex flex-wrap items-center justify-between gap-2.5">
                          <div>
                            <div className="text-[11px] font-bold text-[var(--er-text)]">
                              Developer Information
                            </div>
                            <div className="text-[11px] text-[var(--er-text-muted)]">
                              ExamRatio Engineering · v2.5.0 · Offline-Ready PWA
                            </div>
                          </div>
                          {isInstalled ? (
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--er-success)]">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>App Installed</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                if (isInstallable && !isIOS) onInstallApp();
                                else onShowIOSInstall();
                              }}
                              className="er-btn-primary min-h-[34px] px-3 py-1.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>{t(lang, 'installApp')}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Downloads Manager Modal (Opened from normal-sized Settings -> Downloads row) */}
      {downloadsModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Downloads Manager"
        >
          <div className="animate-section-enter w-full max-w-2xl max-h-[85vh] overflow-hidden rounded-[22px] bg-[var(--er-card)] border border-[var(--er-border)] shadow-2xl flex flex-col">
            <div className="px-5 py-4 bg-[#1D4ED8] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <Download className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold">
                    {pickLang(lang, {
                      en: 'Downloads & Offline Study Files',
                      hi: 'डाउनलोड व ऑफ़लाइन अध्ययन सामग्री',
                      bn: 'ডাউনলোড ও অফলাইন স্টাডি ফাইল',
                      ta: 'பதிவிறக்கங்கள் & ஆஃப்லைன் கோப்புகள்',
                    })}
                  </h2>
                  <p className="text-[11px] text-white/80">
                    {downloads.length > 0
                      ? `${downloads.length} saved PDFs · ${formatDownloadBytes(downloadsTotalBytes)}`
                      : 'Saved PYQ papers & Digital Library PDFs'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDownloadsModalOpen(false)}
                aria-label="Close Downloads"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {dlNotice && (
                <div className="p-3 rounded-xl bg-emerald-500/12 border border-emerald-500/35 text-xs font-semibold text-emerald-500">
                  {dlNotice}
                </div>
              )}

              {downloadsLoading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[0, 1].map((idx) => (
                    <div key={idx} className="h-20 rounded-xl er-skeleton border border-[var(--er-border)]" />
                  ))}
                </div>
              ) : downloads.length === 0 ? (
                <div className="p-6 rounded-2xl border border-dashed border-[var(--er-border)] bg-[var(--er-card-alt)] text-center space-y-3">
                  <div className="text-sm font-bold text-[var(--er-text)]">No downloaded PDFs recorded yet</div>
                  <p className="text-xs text-[var(--er-text-secondary)] max-w-md mx-auto">
                    Download any complete PYQ paper or Digital Library book to access your offline files here.
                  </p>
                  {onNavigate && (
                    <button
                      type="button"
                      onClick={() => {
                        setDownloadsModalOpen(false);
                        onNavigate('pyqs');
                      }}
                      className="er-btn-primary min-h-[38px] px-4 rounded-xl text-xs font-bold cursor-pointer"
                    >
                      Explore PYQs &amp; Books
                    </button>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {downloads.map((item) => {
                    const busy = dlBusyId === item.id;
                    const removing = dlRemovingId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="p-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-[var(--er-accent-text)]">
                            <span>{item.itemType === 'book' ? 'BOOK' : 'PYQ PAPER'}</span>
                            <span aria-hidden="true">·</span>
                            <span className="text-[var(--er-text-muted)] truncate">
                              {item.examName || item.subject}
                            </span>
                          </div>
                          <div className="text-xs sm:text-sm font-bold text-[var(--er-text)] truncate">
                            {item.title}
                          </div>
                          <div className="text-[11px] font-mono-num text-[var(--er-text-muted)]">
                            {formatDownloadBytes(item.fileSizeBytes)} ·{' '}
                            {new Date(item.downloadedAt).toLocaleDateString()}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleRedownloadItem(item)}
                            title="Download PDF"
                            className="min-h-[36px] px-3 rounded-lg border border-[var(--er-border)] bg-[var(--er-card)] hover:border-[#2563EB]/60 text-xs font-bold text-[var(--er-text)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                          >
                            {busy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                            )}
                            <span>Save</span>
                          </button>
                          <button
                            type="button"
                            disabled={removing}
                            onClick={() => void handleDeleteDownloadRecord(item.id)}
                            aria-label={`Remove ${item.title} from download history`}
                            className="min-h-[36px] min-w-[36px] rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 flex items-center justify-center cursor-pointer disabled:opacity-50"
                          >
                            {removing ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Complete Edit Profile Modal */}
      {editProfileOpen && studentUser && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Profile"
        >
          <div className="animate-section-enter w-full max-w-xl max-h-[90vh] overflow-hidden rounded-[22px] bg-[var(--er-card)] border border-[var(--er-border)] shadow-2xl flex flex-col">
            <div className="px-5 py-4 bg-[#1D4ED8] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
                  <Pencil className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-base font-extrabold">Edit Profile</h2>
                  <p className="text-[11px] text-white/80">
                    Update photo, personal details, verified email &amp; password
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditProfileOpen(false)}
                aria-label="Close Edit Profile"
                className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-6">
              {/* Photo Upload + Personal Details Form */}
              <form onSubmit={handleSaveProfileDetails} className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)]">
                  <div className="w-20 h-20 rounded-2xl bg-blue-500/12 border-2 border-[#2563EB]/40 flex items-center justify-center overflow-hidden shrink-0">
                    {editAvatarUrl ? (
                      <img
                        src={editAvatarUrl}
                        alt={editName || 'Profile preview'}
                        referrerPolicy="no-referrer"
                        onError={() => setEditAvatarUrl(null)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-2xl font-extrabold text-[#2563EB]">
                        {(editName || studentUser.displayName || studentUser.email || 'S').charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="space-y-2 flex-1">
                    <div className="text-xs font-bold text-[var(--er-text)]">Profile Photo</div>
                    <p className="text-[11px] text-[var(--er-text-muted)]">
                      Upload a photo from your device gallery (JPG, PNG, or WEBP).
                    </p>
                    <input
                      ref={avatarFileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarSelected}
                      className="hidden"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={avatarLoading}
                        onClick={() => avatarFileInputRef.current?.click()}
                        className="er-press-btn min-h-[34px] px-3 py-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        {avatarLoading ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Upload className="w-3.5 h-3.5" />
                        )}
                        <span>{editAvatarUrl ? 'Upload New & Crop' : 'Upload & Crop Photo'}</span>
                      </button>
                      {editAvatarUrl && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleOpenCropForExistingAvatar()}
                            className="min-h-[34px] px-3 py-1.5 rounded-xl border border-[#2563EB]/45 bg-[#2563EB]/10 text-[var(--er-accent-text)] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Move className="w-3.5 h-3.5" />
                            <span>Adjust Crop</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditAvatarUrl(null)}
                            className="min-h-[34px] px-3 py-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 text-rose-500 text-xs font-semibold cursor-pointer"
                          >
                            Remove
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--er-text-secondary)] mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--er-text-secondary)] mb-1">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      maxLength={20}
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      placeholder="+91 98XXXXXXXX"
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--er-text-secondary)] mb-1">
                      City / State
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={editCity}
                      onChange={(e) => setEditCity(e.target.value)}
                      placeholder="e.g. Patna, Bihar"
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--er-text-secondary)] mb-1">
                      Target Exams
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setEditProfileOpen(false);
                        if (onOpenExamSelector) onOpenExamSelector();
                        else onNavigate?.('exam_select');
                      }}
                      className="w-full min-h-[42px] px-3.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB] text-left text-xs font-semibold text-[var(--er-accent-text)] flex items-center justify-between cursor-pointer"
                    >
                      <span className="truncate">
                        {(studentUser.selectedExams && studentUser.selectedExams.length > 0
                          ? studentUser.selectedExams
                          : [studentUser.targetExam]
                        ).join(', ')}
                      </span>
                      <span className="shrink-0 ml-2 underline">Change</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--er-text-secondary)] mb-1">
                    Study Goal / Bio
                  </label>
                  <textarea
                    rows={2}
                    maxLength={220}
                    value={editBio}
                    onChange={(e) => setEditBio(e.target.value)}
                    placeholder="e.g. Preparing for SSC CGL 2026 & RRB NTPC"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-sm text-[var(--er-text)] focus:outline-none focus:border-[#2563EB] resize-none"
                  />
                </div>

                {profileMsg && (
                  <div
                    className={`p-3 rounded-xl border text-xs font-semibold ${
                      profileMsg.type === 'ok'
                        ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-500'
                        : 'bg-rose-500/10 border-rose-500/35 text-rose-500'
                    }`}
                  >
                    {profileMsg.text}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  {studentUser.authProvider !== 'google' && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditProfileOpen(false);
                        window.setTimeout(() => {
                          document.getElementById('settings-password')?.scrollIntoView({
                            behavior: 'smooth',
                            block: 'center',
                          });
                        }, 100);
                      }}
                      className="min-h-[40px] px-3.5 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] hover:border-[#2563EB] text-xs font-semibold text-[var(--er-text)] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                      <span>Change Password</span>
                    </button>
                  )}
                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      type="button"
                      onClick={() => setEditProfileOpen(false)}
                      className="min-h-[40px] px-4 py-2 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-semibold text-[var(--er-text)] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={profileSaving}
                      className="er-btn-primary min-h-[40px] px-5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {profileSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      <span>{profileSaving ? 'Saving...' : 'Save Changes'}</span>
                    </button>
                  </div>
                </div>
              </form>

              {/* Verified Email / Gmail Address Change Section */}
              <div className="pt-5 border-t border-[var(--er-border)] space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold text-[var(--er-text)] flex items-center gap-1.5">
                      <Mail className="w-4 h-4 text-[var(--er-accent-text)]" />
                      <span>Gmail / Email Address</span>
                    </div>
                    <div className="text-[11px] text-[var(--er-text-muted)]">
                      Current: <span className="font-mono-num text-[var(--er-text)]">{studentUser.email || 'Not set'}</span>
                    </div>
                  </div>
                  {studentUser.authProvider !== 'google' && (
                    <button
                      type="button"
                      onClick={() => {
                        setEmailChangeOpen((prev) => !prev);
                        setEmailMsg(null);
                      }}
                      className="min-h-[34px] px-3 rounded-xl border border-blue-500/45 bg-blue-500/10 text-xs font-bold text-[var(--er-accent-text)] cursor-pointer"
                    >
                      {emailChangeOpen ? 'Close' : 'Change Email'}
                    </button>
                  )}
                </div>

                {studentUser.authProvider === 'google' && (
                  <p className="text-[11px] text-[var(--er-text-muted)]">
                    Your account is linked via Google Sign-In. Email address is managed directly by your Google account.
                  </p>
                )}

                {emailChangeOpen && studentUser.authProvider !== 'google' && (
                  <div className="p-4 rounded-2xl bg-[var(--er-card-alt)] border border-[var(--er-border)] space-y-3">
                    {!emailCodeSent ? (
                      <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="email"
                            value={newEmailInput}
                            onChange={(e) => setNewEmailInput(e.target.value)}
                            placeholder="New Gmail / Email address"
                            className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card)] text-xs text-[var(--er-text)] focus:outline-none focus:border-[#2563EB]"
                          />
                          <input
                            type="password"
                            value={emailCurrentPw}
                            onChange={(e) => setEmailCurrentPw(e.target.value)}
                            placeholder="Verify current password"
                            className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card)] text-xs text-[var(--er-text)] focus:outline-none focus:border-[#2563EB]"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={emailBusy || !newEmailInput.trim() || !emailCurrentPw}
                          onClick={() => void handleRequestEmailChange()}
                          className="er-btn-primary min-h-[38px] px-4 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          {emailBusy ? 'Sending Code...' : 'Send Verification Code'}
                        </button>
                      </>
                    ) : (
                      <>
                        <p className="text-[11px] text-[var(--er-text-secondary)]">
                          Enter the 6-digit verification code sent to <strong>{newEmailInput}</strong>.
                        </p>
                        <div className="flex flex-col sm:flex-row gap-2">
                          <input
                            type="text"
                            maxLength={6}
                            value={emailOtpCode}
                            onChange={(e) => setEmailOtpCode(e.target.value)}
                            placeholder="6-digit code"
                            className="flex-1 min-h-[40px] px-3 rounded-xl border border-[var(--er-border)] bg-[var(--er-card)] text-sm font-mono-num tracking-widest text-[var(--er-text)] focus:outline-none focus:border-[#2563EB]"
                          />
                          <button
                            type="button"
                            disabled={emailBusy || emailOtpCode.trim().length < 6}
                            onClick={() => void handleConfirmEmailChange()}
                            className="er-btn-primary min-h-[40px] px-4 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            {emailBusy ? 'Verifying...' : 'Verify & Update Email'}
                          </button>
                        </div>
                      </>
                    )}
                    {emailMsg && (
                      <div
                        className={`text-xs font-semibold ${
                          emailMsg.type === 'ok' ? 'text-emerald-500' : 'text-rose-500'
                        }`}
                      >
                        {emailMsg.text}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Canvas Photo Crop & Zoom Modal */}
      {cropDraft && (() => {
        const vp = 240;
        const baseScale = Math.max(vp / Math.max(1, cropDraft.naturalW), vp / Math.max(1, cropDraft.naturalH));
        const dispW = cropDraft.naturalW * baseScale * cropDraft.zoom;
        const dispH = cropDraft.naturalH * baseScale * cropDraft.zoom;
        const maxX = Math.max(0, (dispW - vp) / 2);
        const maxY = Math.max(0, (dispH - vp) / 2);
        const dx = Math.max(-maxX, Math.min(maxX, cropDraft.offsetX));
        const dy = Math.max(-maxY, Math.min(maxY, cropDraft.offsetY));

        return (
          <div
            className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Crop Profile Photo"
          >
            <div className="w-full max-w-md rounded-[22px] bg-[var(--er-card)] border border-[var(--er-border)] shadow-2xl overflow-hidden">
              <div className="px-5 py-3.5 bg-[#0F172A] text-white flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Move className="w-4 h-4 text-amber-400" />
                  <span className="text-sm font-extrabold">Crop &amp; Position Photo</span>
                </div>
                <button
                  type="button"
                  onClick={() => setCropDraft(null)}
                  className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                  aria-label="Cancel crop"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-4">
                <p className="text-xs text-[var(--er-text-secondary)] text-center">
                  Drag the image to position your face cleanly inside the frame and adjust zoom below.
                </p>

                <div className="flex justify-center">
                  <div
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      cropDragRef.current = {
                        active: true,
                        startX: e.clientX,
                        startY: e.clientY,
                        originOffsetX: dx,
                        originOffsetY: dy,
                      };
                    }}
                    onPointerMove={(e) => {
                      if (!cropDragRef.current.active) return;
                      const nx = cropDragRef.current.originOffsetX + (e.clientX - cropDragRef.current.startX);
                      const ny = cropDragRef.current.originOffsetY + (e.clientY - cropDragRef.current.startY);
                      setCropDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              offsetX: Math.max(-maxX, Math.min(maxX, nx)),
                              offsetY: Math.max(-maxY, Math.min(maxY, ny)),
                            }
                          : prev
                      );
                    }}
                    onPointerUp={() => {
                      cropDragRef.current.active = false;
                    }}
                    onPointerCancel={() => {
                      cropDragRef.current.active = false;
                    }}
                    style={{ width: `${vp}px`, height: `${vp}px`, touchAction: 'none' }}
                    className="relative rounded-2xl overflow-hidden border-2 border-[#2563EB] bg-slate-950 cursor-grab active:cursor-grabbing select-none shadow-lg"
                  >
                    <img
                      src={cropDraft.src}
                      alt="Crop preview"
                      draggable={false}
                      style={{
                        position: 'absolute',
                        left: '50%',
                        top: '50%',
                        width: `${dispW}px`,
                        height: `${dispH}px`,
                        maxWidth: 'none',
                        transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`,
                      }}
                      className="pointer-events-none select-none"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-full border-2 border-dashed border-white/75 shadow-[0_0_0_999px_rgba(15,23,42,0.45)]"
                    />
                  </div>
                </div>

                <div className="space-y-2 p-3 rounded-xl bg-[var(--er-card-alt)] border border-[var(--er-border)]">
                  <div className="flex items-center justify-between text-xs font-bold text-[var(--er-text)]">
                    <span className="inline-flex items-center gap-1.5">
                      <ZoomIn className="w-3.5 h-3.5 text-[var(--er-accent-text)]" />
                      <span>Zoom</span>
                    </span>
                    <span className="font-mono-num text-[var(--er-accent-text)]">
                      {cropDraft.zoom.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={3}
                    step={0.05}
                    value={cropDraft.zoom}
                    onChange={(e) => {
                      const z = Number(e.target.value);
                      setCropDraft((prev) => (prev ? { ...prev, zoom: z } : prev));
                    }}
                    aria-label="Zoom profile photo"
                    className="w-full accent-[#2563EB] cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCropDraft(null)}
                    className="min-h-[40px] px-4 rounded-xl border border-[var(--er-border)] bg-[var(--er-card-alt)] text-xs font-bold text-[var(--er-text)] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={cropSaving}
                    onClick={() => void handleApplyAndSaveCroppedAvatar()}
                    className="er-btn-primary min-h-[40px] px-5 rounded-xl text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {cropSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    <span>{cropSaving ? 'Saving Photo...' : 'Apply & Save Photo'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
