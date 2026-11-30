export type SubjectKey = 'maths' | 'reasoning' | 'gk' | 'science' | 'english';

export type ExamCategory = 'Practice' | 'SSC' | 'Railway' | 'Other' | 'Current Affairs';

export type DifficultyLevel = 'Easy' | 'Medium' | 'Hard';

export type QuestionSource = 'sample' | 'admin' | 'ai_generated';

export type QuestionOrigin = 'pyq' | 'mock_ai' | 'practice';

export type Language = 'en' | 'hi' | 'bn' | 'ta';

export type AppTheme = 'dark' | 'light';

export type PracticeMode = 'practice' | 'timed' | 'pyq' | 'mock' | 'wrong_retry' | 'daily_free';

export type VisualDiagramType =
  | 'venn_doctors_men_humans'
  | 'venn_fruits_apple_red'
  | 'missing_grid_3x3'
  | 'nonverbal_rotation'
  | 'nonverbal_mirror'
  | 'nonverbal_dice';

export interface Question {
  id: string;
  subject: SubjectKey;
  topic: string;
  examCategory: ExamCategory;
  examName: string;
  examYear: number;
  difficulty: DifficultyLevel;
  questionEn: string;
  questionHi: string;
  questionBn?: string;
  questionTa?: string;
  optionsEn: [string, string, string, string];
  optionsHi: [string, string, string, string];
  optionsBn?: [string, string, string, string];
  optionsTa?: [string, string, string, string];
  correctIndex: number;
  explanationEn: string;
  explanationHi: string;
  explanationBn?: string;
  explanationTa?: string;
  source: QuestionSource;
  questionOrigin?: QuestionOrigin;
  visualType?: VisualDiagramType | null;
  examDate?: string | null;
  examShift?: string | null;
  metadataVerified?: boolean;
  createdAt: string;
}

export interface CurrentAffairNote {
  id: string;
  titleEn: string;
  titleHi: string;
  titleBn?: string;
  titleTa?: string;
  summaryEn: string;
  summaryHi: string;
  summaryBn?: string;
  summaryTa?: string;
  category: string;
  publishedDate: string;
}

export interface ProgressAttempt {
  questionId: string;
  isCorrect: boolean;
  selectedIndex: number;
  mode: PracticeMode;
  timeSpentSec: number;
  attemptedAt: string;
}

export interface WrongQuestionRecord {
  questionId: string;
  wrongCount: number;
  lastWrongAt: string;
}

export interface MockAttemptQuestionDetail {
  questionId: string;
  selectedIndex: number | null;
  correctIndex: number;
  isCorrect: boolean;
  markedForReview: boolean;
  subject?: SubjectKey;
  timeSpentSec?: number;
}

export interface MockAttempt {
  id: string;
  title: string;
  examCode?: string;
  paperType?: 'custom_mock' | 'official_mock' | 'daily_mock' | 'daily_pyq' | 'daily_free_20' | 'pdf_mock';
  subjects: SubjectKey[];
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  incorrectCount: number;
  score: number;
  maxScore: number;
  normalizedScore?: number;
  accuracy: number;
  durationSec: number;
  timeTakenSec: number;
  details: MockAttemptQuestionDetail[];
  completedAt: string;
  mockToken?: string;
  board?: MockBoard;
}

export interface UserPreferences {
  theme: AppTheme;
  language: Language;
  soundEnabled: boolean;
  soundVolume: number;
}

export interface StudentUser {
  id: string;
  username?: string;
  email: string;
  emailVerified: boolean;
  pendingEmail?: string;
  phone?: string;
  avatarUrl?: string;
  city?: string;
  bio?: string;
  displayName: string;
  targetExam: string;
  selectedExams: string[];
  examOnboardingDone: boolean;
  authProvider: 'password' | 'google';
  createdAt: string;
  isPremium?: boolean;
  isSuspended?: boolean;
  hasRecoveryCode?: boolean;
  preferences?: UserPreferences;
  activeDevicesCount?: number;
  maxDevices?: number;
}

export interface AuthorizedDevice {
  sessionId: string;
  deviceId: string;
  deviceName: string;
  ipAddress?: string | null;
  createdAt: string;
  lastActiveAt: string;
  isCurrent: boolean;
}

export type StudyGoalType = 'topic' | 'mock';

export interface StudyGoal {
  id: string;
  title: string;
  goalType: StudyGoalType;
  subject?: SubjectKey | null;
  topic?: string | null;
  targetCount: number;
  weekStart: string;
  weekEnd: string;
  createdAt: string;
}

export interface StudentProgressSnapshot {
  attempts: ProgressAttempt[];
  wrongQuestions: WrongQuestionRecord[];
  bookmarks: string[];
  mockHistory: MockAttempt[];
  studyGoals: StudyGoal[];
}

export type AiExplainMode = 'beginner' | 'trick' | 'detailed' | 'step_by_step';

export type AiChatRole = 'user' | 'model';

export interface AiQuestionContext {
  questionId?: string;
  subject?: SubjectKey;
  topic?: string;
  examName?: string;
  examYear?: number;
  questionText: string;
  options?: [string, string, string, string];
  correctIndex?: number;
  selectedIndex?: number | null;
  existingExplanation?: string;
}

export interface AiChatMessage {
  id: string;
  role: AiChatRole;
  text: string;
  imageDataUrl?: string;
  mode?: AiExplainMode;
  createdAt: string;
  questionContext?: AiQuestionContext;
}

export interface AiChatThread {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  mode: AiExplainMode;
  messages: AiChatMessage[];
}

export interface AiQuotaInfo {
  usedToday: number;
  dailyLimit: number | null;
  remaining: number | null;
  isPremium: boolean;
  tierLabel: string;
  resetDate: string;
}

export type MockBoard = 'ssc' | 'railway' | 'other';

export type UpiAppId = 'gpay' | 'phonepe' | 'paytm' | 'other';

export type PaymentOrderStatus = 'created' | 'pending' | 'paid' | 'failed';

export type SubscriptionPlanId = 'plan_1m' | 'plan_2m' | 'plan_3m' | 'plan_6m' | 'plan_12m' | (string & {});

export type SubscriptionStatus = 'free' | 'active' | 'cancelled' | 'expired';

export interface SubscriptionPlan {
  id: SubscriptionPlanId;
  name: string;
  durationMonths: number;
  durationDays: number;
  priceInr: number;
  amountPaise: number;
  monthlyEquivalentInr: number;
  savingsPercent: number;
  highlighted?: boolean;
  enabled?: boolean;
  sortOrder?: number;
  benefits?: string[];
  promoBadge?: string | null;
  promoOfferText?: string | null;
  paymentLinkUrl?: string | null;
}

export interface PaymentHistoryRecord {
  orderId: string;
  paymentId: string | null;
  planId: SubscriptionPlanId;
  planName: string;
  amountPaise: number;
  currency: string;
  status: PaymentOrderStatus;
  upiApp?: UpiAppId | null;
  failureReason?: string | null;
  createdAt: string;
  paidAt: string | null;
}

export interface SubscriptionHistoryRecord {
  id: string;
  planId: SubscriptionPlanId;
  planName: string;
  amountPaise: number;
  status: 'active' | 'cancelled' | 'expired';
  startedAt: string;
  expiresAt: string;
  cancelledAt: string | null;
  orderId: string | null;
  paymentId: string | null;
}

export interface SubscriptionSnapshot {
  isPremium: boolean;
  status: SubscriptionStatus;
  planId: SubscriptionPlanId | null;
  planName: string | null;
  startedAt: string | null;
  expiresAt: string | null;
  daysRemaining: number;
  cancelledAt: string | null;
  freeSscUsed: number;
  freeSscLimit: number;
  freeRailwayUsed: number;
  freeRailwayLimit: number;
  recentPayments: PaymentHistoryRecord[];
  paymentHistory: PaymentHistoryRecord[];
  subscriptionHistory: SubscriptionHistoryRecord[];
}

export interface PaymentGatewayStatus {
  configured: boolean;
  webhookConfigured: boolean;
  provider: 'razorpay';
  keyId: string | null;
  merchantUpiId: string;
  supportedUpiApps: UpiAppId[];
  missingCredentials: string[];
}

// ===================== EXAM PATTERN CONFIGS & DAILY TESTS =====================

export type ExamGroup = 'railway' | 'ssc' | 'other';

export interface ExamSectionRule {
  id?: string;
  key?: SubjectKey;
  label: string;
  subject?: SubjectKey;
  questionCount: number;
  marksPerCorrect: number;
  negativeMarks: number;
  durationMinutes?: number;
  note?: string;
}

export interface ExamConfig {
  examCode: string;
  name: string;
  shortName: string;
  examGroup: ExamGroup;
  description: string;
  totalQuestions: number;
  durationMinutes: number;
  marksPerCorrect: number;
  negativeMarks: number;
  subjectDistribution: Partial<Record<SubjectKey, number>>;
  sectionTimingEnabled?: boolean;
  sectionRules?: ExamSectionRule[];
  logoUrl?: string | null;
  enabled: boolean;
  updatedAt: string;
}

export interface DailyPaperSummary {
  id: string;
  paperDate: string;
  paperType: 'daily_pyq' | 'daily_mock' | 'daily_free_20';
  examCode: string;
  examName: string;
  title: string;
  questionOrigin: 'pyq' | 'mock_ai';
  totalQuestions: number;
  durationMinutes: number;
  marksPerCorrect: number;
  negativeMarks: number;
  published: boolean;
  metadataVerified: boolean;
  generatedBy: 'system' | 'gemini_ai' | 'admin';
  setNumber?: 1 | 2;
  createdAt: string;
}

export interface DailyPaperPayload extends DailyPaperSummary {
  questions: Question[];
}

export interface StudentAchievement {
  code: string;
  title: string;
  description: string;
  unlockedAt: string;
}

export interface LeaderboardEntry {
  rank: number;
  previousRank?: number | null;
  rankImprovement?: number;
  userId: string;
  username?: string;
  displayName: string;
  targetExam: string;
  totalMocks: number;
  bestScore: number;
  normalizedScore: number;
  avgAccuracy: number;
  avgTimeTakenSec: number;
  percentile: number;
  totalPoints: number;
  avatarUrl?: string;
  isCurrentUser: boolean;
}

export interface LeaderboardSettings {
  initialBaselineCount: number;
  includeBaselineInDisplay: boolean;
  rankingRule: 'score_accuracy_time';
}

export interface PopupSettings {
  enabled: boolean;
  showAfterLogin: boolean;
  cooldownHours: number;
  maxPerDay: number;
  headline: string;
  discountNote: string;
}

export interface AppConfigSnapshot {
  popupConfig: PopupSettings;
  defaultTheme: AppTheme;
  defaultLanguage: Language;
  dailyMockAutoEnabled: boolean;
  caAutoEnabled: boolean;
  googleClientId: string | null;
  emailServiceConfigured: boolean;
  registeredUsersCount?: number;
  remoteConfig?: RemoteAppConfig;
  languages?: ManagedLanguage[];
}

// ===================== LIVE CURRENT AFFAIRS =====================

export type CurrentAffairsCategory =
  | 'National'
  | 'International'
  | 'Economy'
  | 'Science and Technology'
  | 'Defence'
  | 'Sports'
  | 'Awards'
  | 'Appointments'
  | 'Government Schemes'
  | 'Important Reports and Indexes';

export interface CurrentAffairMcq {
  id: string;
  questionHi: string;
  questionEn: string;
  optionsHi: [string, string, string, string];
  optionsEn: [string, string, string, string];
  correctIndex: number;
  explanationHi: string;
  explanationEn: string;
}

export interface LiveCurrentAffairArticle {
  id: string;
  titleEn: string;
  titleHi: string;
  summaryHi: string;
  summaryEn: string;
  oneLinerEn?: string;
  oneLinerHi?: string;
  fullContentEn?: string;
  fullContentHi?: string;
  examPyqNoteEn?: string;
  examPyqNoteHi?: string;
  facts: string[];
  whyItMattersHi: string;
  whyItMattersEn: string;
  category: CurrentAffairsCategory;
  examTags: string[];
  imageUrl?: string | null;
  sourceName: string;
  sourceUrl: string;
  publishedDate: string;
  publishedAt: string;
  mcqs: CurrentAffairMcq[];
  aiVerified: boolean;
  enabled: boolean;
  createdAt: string;
}

export type CurrentAffairsPdfPeriod = 'daily' | 'weekly' | 'monthly' | '6months';

export interface CaFeedRecord {
  id: string;
  sourceName: string;
  url: string;
  defaultCategory: CurrentAffairsCategory;
  priority: boolean;
  enabled: boolean;
  lastFetchedAt: string | null;
}

export interface CaIngestRunLog {
  id: string;
  startedAt: string;
  finishedAt: string | null;
  fetchedCount: number;
  filteredOutCount: number;
  publishedCount: number;
  status: 'running' | 'completed' | 'failed';
  errorMessage: string | null;
}

export interface CaAutomationConfig {
  autoRefreshEnabled: boolean;
  refreshIntervalMinutes: number;
  priorityIntervalMinutes?: number;
  enabledCategories: CurrentAffairsCategory[];
  lastRunAt: string | null;
  nextRunAt: string | null;
}

// ===================== REMOTE CONFIG, BRANDING, LANGUAGES & NOTIFICATIONS =====================

export interface ThemeTokens {
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  surfaceColor: string;
  textPrimary: string;
  textSecondary: string;
  borderRadius: string;
  cardBorderColor?: string;
  extractedAt?: string;
  sourceLabel?: string;
}

export interface BrandSettings {
  appName: string;
  tagline: string;
  logoUrl: string;
  primaryColor: string;
  secondaryColor: string;
  fontPreset: 'outfit_jakarta' | 'manrope_dmsans' | 'system';
  splashLogoUrl: string;
  splashBgColor: string;
  logoApproved?: boolean;
  themeTokens?: ThemeTokens | null;
  previousThemeTokens?: ThemeTokens | null;
}

export interface FeatureFlags {
  aiDostEnabled: boolean;
  currentAffairsEnabled: boolean;
  rankingsEnabled: boolean;
  dailyTestsEnabled: boolean;
  pyqsEnabled: boolean;
  subscriptionsEnabled: boolean;
  promotionalBannersEnabled?: boolean;
  booksEnabled?: boolean;
  studyPdfsEnabled?: boolean;
  shortNotesEnabled?: boolean;
  batchesEnabled?: boolean;
  govtJobsEnabled?: boolean;
}

export interface HomeSectionConfig {
  id:
    | 'core_grid'
    | 'daily_mock_highlight'
    | 'govt_jobs_highlight'
    | 'books_highlight'
    | 'batches_highlight'
    | 'continue_reading'
    | 'live_ca_preview'
    | 'daily_practice';
  title: string;
  enabled: boolean;
  order: number;
}

export interface NavMenuConfig {
  showSearchIcon: boolean;
  showDownloadIcon: boolean;
  showNotificationsIcon: boolean;
  showBottomNav: boolean;
  drawerLinks: Array<{
    id: string;
    label: string;
    view: string;
    enabled: boolean;
  }>;
}

export interface RemoteAppConfig {
  branding: BrandSettings;
  homeAnnouncementBanner: {
    enabled: boolean;
    text: string;
  };
  maintenanceMode: {
    enabled: boolean;
    message: string;
  };
  appUpdate: {
    message: string;
    minApkVersion: string;
    newApkRequired: boolean;
  };
  featureFlags: FeatureFlags;
  homeSections?: HomeSectionConfig[];
  navMenuConfig?: NavMenuConfig;
}

export interface ManagedLanguage {
  code: string;
  nativeName: string;
  englishName: string;
  shortCode: string;
  sampleGreeting: string;
  enabled: boolean;
  isDefault: boolean;
  translations: Record<string, string>;
}

export interface SubscriptionPlanExtended extends SubscriptionPlan {
  enabled: boolean;
  sortOrder: number;
  benefits: string[];
  promoBadge?: string | null;
  promoOfferText?: string | null;
  autoRenewalEnabled?: boolean;
  subscriberCount?: number;
}

export interface AppAnnouncement {
  id: string;
  heading: string;
  description: string;
  imageUrl?: string | null;
  targetAudience: 'all' | 'free' | 'subscribed' | 'exam_group';
  targetExamGroup?: string | null;
  status: 'draft' | 'scheduled' | 'published';
  scheduledAt?: string | null;
  publishedAt?: string | null;
  sendNotification: boolean;
  createdAt: string;
  updatedAt: string;
}

export type NotificationCategory =
  | 'exam_update'
  | 'new_paper'
  | 'subscription'
  | 'app_update'
  | 'announcement'
  | 'general';

export interface AdminNotificationBroadcast {
  id: string;
  title: string;
  body: string;
  category: NotificationCategory;
  targetAudience: 'all' | 'exam_group' | 'free' | 'subscribed' | 'selected_users';
  targetExamGroup?: string | null;
  targetUserIds?: string[];
  status: 'scheduled' | 'sent' | 'failed';
  scheduledAt?: string | null;
  sentAt?: string | null;
  totalTargeted: number;
  deliveredCount: number;
  failedCount: number;
  createdAt: string;
}

export interface StudentInboxNotification {
  id: string;
  notificationId: string;
  title: string;
  body: string;
  category: NotificationCategory;
  readAt: string | null;
  createdAt: string;
}

export interface DailyStudyReminderSlot {
  id: string;
  label: string;
  time: string; // HH:MM (24h)
  enabled: boolean;
}

export interface StudyReminderPreferences {
  slots: DailyStudyReminderSlot[];
  quietHoursEnabled: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  timezone: string;
}

export interface ManagedPaper {
  id: string;
  title: string;
  paperType: 'pyq' | 'mock';
  examCode: string;
  examName: string;
  examYear: number;
  subject: string;
  chapter: string;
  totalQuestions: number;
  durationMinutes: number;
  marksPerCorrect: number;
  negativeMarks: number;
  status: 'draft' | 'scheduled' | 'published';
  scheduledAt?: string | null;
  publishedAt?: string | null;
  questions: Question[];
  createdAt: string;
  updatedAt: string;
}

export interface AdminAuditLogEntry {
  id: string;
  actor: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  details: Record<string, unknown>;
  ipAddress: string | null;
  createdAt: string;
}

export interface AdminConfigSnapshot {
  id: string;
  configKey: 'global_settings' | 'subscription_plans' | 'languages';
  changedBy: string;
  summary: string;
  createdAt: string;
}

export interface ControlCenterAnalytics {
  generatedAt: string;
  dateFilter: { start: string | null; end: string | null };
  users: {
    totalRegistered: number;
    newToday: number;
    newYesterday: number;
    newThisWeek: number;
    newThisMonth: number;
    newThisYear: number;
    returningUsers: number;
    dailyActiveUsers: number;
    monthlyActiveUsers: number;
    inactiveUsers: number;
    dailyRegistrations: Array<{ date: string; count: number }>;
    monthlyRegistrations: Array<{ month: string; count: number }>;
  };
  subscriptions: {
    totalSubscribedUsers: number;
    totalFreeUsers: number;
    activeSubscriptions: number;
    expiredSubscriptions: number;
    cancelledSubscriptions: number;
    usersByPlan: Array<{ planId: string; planName: string; activeCount: number; totalCount: number }>;
    upcomingRenewalsAndExpiries: Array<{
      userId: string | null;
      username: string;
      planName: string;
      status: string;
      expiresAt: string;
    }>;
  };
  revenue: {
    gatewayConnected: boolean;
    webhookConnected: boolean;
    totalVerifiedRevenuePaise: number;
    todayRevenuePaise: number;
    yesterdayRevenuePaise: number;
    weeklyRevenuePaise: number;
    monthlyRevenuePaise: number;
    yearlyRevenuePaise: number;
    successfulPayments: number;
    failedPayments: number;
    refundCount: number;
    refundedPaise: number;
    netRevenuePaise: number;
    revenueByPlan: Array<{ planId: string; planName: string; revenuePaise: number; count: number }>;
    dailyRevenue: Array<{ date: string; amountPaise: number }>;
    monthlyRevenue: Array<{ month: string; amountPaise: number }>;
  };
  papers: {
    totalQuestions: number;
    pyqQuestions: number;
    managedPapersCount: number;
    publishedPapersCount: number;
    scheduledPapersCount: number;
    dailyPapersCount: number;
  };
}

// ===================== UPGRADE: PYQ PDFs, BANNERS, PAID NEWS & VEDA AI ADMIN =====================

export type ExamBoardGroup = 'Railway' | 'SSC' | 'Police' | 'Banking' | 'Other';

export interface ExamCategoryItem {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  board: ExamBoardGroup;
  description: string;
  enabled: boolean;
  sortOrder: number;
  createdAt: string;
  paperCount?: number;
  freePaperCount?: number;
}

export type CompletenessStatus = 'complete' | 'partial' | 'unverified';

export interface PyqPaperQuestion {
  id: string;
  questionNo: number;
  subject: string;
  topic: string;
  difficulty?: string;
  questionEn: string;
  questionHi: string;
  optionsEn: [string, string, string, string];
  optionsHi: [string, string, string, string];
  correctIndex: number;
  explanationEn: string;
  explanationHi: string;
  mathStepsEn?: string;
  mathStepsHi?: string;
}

export interface PdfQualityCheckReport {
  verified: boolean;
  completenessStatus: CompletenessStatus;
  expectedQuestions: number;
  actualQuestions: number;
  missingPagesCount: number;
  pdfReadable: boolean;
  actualPdfPages: number;
  hasAllOptions: boolean;
  hasAnswerKey: boolean;
  hasExplanations: boolean;
  hasMathSolutions: boolean;
  hasHindiSupport: boolean;
  issues: string[];
  checkedAt: string;
}

export interface PyqPdfPaper {
  id: string;
  examSlug: string;
  examName: string;
  board?: ExamBoardGroup;
  year: number;
  examDate?: string | null;
  shift?: string;
  subject?: string;
  sectionsSummary?: string;
  title: string;
  description: string;
  language: string;
  isFree: boolean;
  locked?: boolean;
  saved?: boolean;
  fileSizeBytes: number;
  pageCount: number;
  published: boolean;
  expectedQuestions?: number;
  actualQuestions?: number;
  attemptedQuestions?: number;
  remainingQuestions?: number;
  markingScheme?: string;
  durationMinutes?: number;
  completenessStatus?: CompletenessStatus;
  qcVerified?: boolean;
  missingPagesCount?: number;
  hasAnswerKey?: boolean;
  hasExplanations?: boolean;
  hasHindi?: boolean;
  qcReport?: PdfQualityCheckReport | null;
  lastReadPage?: number;
  createdAt: string;
  updatedAt: string;
}

export type BookCategory =
  | 'Mathematics'
  | 'General Intelligence & Reasoning'
  | 'General Awareness'
  | 'Indian History'
  | 'Indian Geography'
  | 'Indian Polity'
  | 'Indian Economy'
  | 'General Science'
  | 'Physics'
  | 'Chemistry'
  | 'Biology'
  | 'Computer Knowledge'
  | 'English'
  | 'Hindi'
  | 'Static GK'
  | 'Current Affairs'
  | 'Reasoning'
  | 'General Knowledge'
  | 'History'
  | 'Geography'
  | 'Economics'
  | 'Previous Year Questions'
  | 'Chapter-wise Practice';

export type BookLicenseType =
  | 'ExamRatio Authorized Edition'
  | 'Authorized Open Study Resource'
  | 'Licensed Publisher Edition';

export interface PremiumBook {
  id: string;
  title: string;
  author: string;
  publisher: string;
  licenseType: BookLicenseType;
  category: BookCategory;
  examFocus: string;
  topic?: string;
  difficulty?: DifficultyLevel | 'All Levels';
  version?: string;
  language: string;
  description: string;
  coverImageUrl: string;
  fileSizeBytes: number;
  pageCount: number;
  expectedPages: number;
  completenessStatus: CompletenessStatus;
  qcVerified: boolean;
  isFree: boolean;
  locked?: boolean;
  saved?: boolean;
  published: boolean;
  lastReadPage?: number;
  createdAt: string;
  updatedAt: string;
}

export interface TopicCatalogTopic {
  name: string;
  questionCount: number;
  difficulties: DifficultyLevel[];
}

export interface TopicCatalogSubject {
  subject: SubjectKey;
  label: string;
  topics: TopicCatalogTopic[];
}

export interface TopicMockQuota {
  usedCount: number;
  freeLimit: number;
  remainingFree: number;
  isPremium: boolean;
}

export interface UserDownloadRecord {
  id: string;
  itemType: 'pyq' | 'book' | 'short_note' | 'study_pdf';
  itemId: string;
  title: string;
  subject: string;
  examName: string;
  fileSizeBytes: number;
  downloadedAt: string;
}

export interface AdminReminderSchedulePreset {
  id: string;
  label: string;
  time: string;
  message: string;
  enabled: boolean;
  sortOrder?: number;
  updatedAt?: string;
}

export interface ReaderProgressItem {
  itemType: 'pyq' | 'book' | 'short_note' | 'study_pdf';
  itemId: string;
  title: string;
  subtitle: string;
  lastPage: number;
  totalPages: number;
  locked: boolean;
  updatedAt: string;
}

export interface ReaderState {
  lastPage: number;
  totalPages: number;
  bookmarks: number[];
}

export type DynamicBannerCategory =
  | 'exam_prep'
  | 'latest_papers'
  | 'premium_membership'
  | 'study_motivation'
  | 'important_updates';

export interface DynamicBanner {
  id: string;
  title: string;
  description: string;
  category: DynamicBannerCategory;
  imageUrl: string;
  targetView?: string | null;
  targetUrl?: string | null;
  ctaLabel?: string | null;
  startsAt?: string | null;
  expiresAt?: string | null;
  sortOrder: number;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export type PremiumNewsCategory =
  | 'National'
  | 'International'
  | 'Sports'
  | 'Economy'
  | 'Science and Technology'
  | 'Awards'
  | 'Appointments'
  | 'Defence'
  | 'Government Schemes'
  | 'Important Reports and Indexes'
  | 'Daily Current Affairs'
  | 'Govt Job Notifications'
  | 'Admit Cards'
  | 'Results'
  | 'Answer Keys'
  | 'Exam Dates'
  | 'Govt Announcements'
  | 'RRB Recruitment'
  | 'SSC Notifications'
  | 'Admit Card Updates'
  | 'Exam Dates & Results'
  | 'Vacancies'
  | 'Govt Job Updates';

export interface PremiumNewsArticle {
  id: string;
  headline: string;
  headlineHi?: string;
  summary: string;
  summaryHi?: string;
  content: string;
  contentHi?: string;
  oneLinerEn?: string;
  oneLinerHi?: string;
  whyItMattersEn?: string;
  whyItMattersHi?: string;
  facts?: string[];
  mcqs?: CurrentAffairMcq[];
  category: PremiumNewsCategory;
  examTags: string[];
  imageUrl?: string | null;
  sourceName: string;
  sourceUrl: string;
  publishedDate: string;
  publishedAt?: string;
  scheduledAt?: string | null;
  status: 'draft' | 'scheduled' | 'published';
  sourceArticleType?: 'editorial' | 'live_ca';
  createdAt: string;
  updatedAt: string;
}

export type VinodAiActionType =
  | 'update_branding'
  | 'update_remote_config'
  | 'add_exam_category'
  | 'remove_exam_category'
  | 'upsert_subscription_plan'
  | 'create_banner'
  | 'update_banner'
  | 'delete_banner'
  | 'publish_news'
  | 'unpublish_news'
  | 'delete_news'
  | 'send_notification'
  | 'update_pdf_status'
  | 'upsert_pdf_paper'
  | 'manage_languages'
  | 'create_mock_test'
  | 'manage_user'
  | 'update_leaderboard_settings'
  | 'diagnose_health';

export interface VinodAiProposedAction {
  actionType: VinodAiActionType;
  summary: string;
  destructive: boolean;
  requiresConfirmation: boolean;
  payload: Record<string, unknown>;
  previewLines: string[];
}

export interface VinodAiHistoryEntry {
  id: string;
  prompt: string;
  assistantReply: string;
  actionType: string | null;
  summary: string | null;
  executed: boolean;
  destructive: boolean;
  rollbackSnapshotId: string | null;
  rolledBack: boolean;
  createdAt: string;
}

// ===================== PDF-TO-MOCK CONVERTER TYPES =====================

export interface PdfToMockQuestion {
  id: string;
  questionNo: number;
  subject: SubjectKey;
  topic: string;
  questionEn: string;
  questionHi: string;
  optionsEn: [string, string, string, string];
  optionsHi: [string, string, string, string];
  correctIndex: number;
  explanationEn: string;
  explanationHi: string;
  diagramNote?: string;
}

export interface PdfToMockConfig {
  title: string;
  examCode?: string;
  board: MockBoard;
  durationMinutes: number;
  marksPerCorrect: number;
  negativeMarks: number;
  questionCount: number;
  language: Language;
  order: 'original' | 'random';
}

export interface PdfToMockDiagnostics {
  pagesProcessed: number;
  detectedCount: number;
  expectedMaxQNo: number;
  missingQuestionNumbers: number[];
  incompleteOptionQuestions: number[];
  answerKeyDetected: boolean;
  warnings: string[];
}

export interface PdfToMockQuota {
  usedCount: number;
  freeLimit: number;
  remainingFree: number;
  isPremium: boolean;
}

// ===================== SHORT NOTES, STUDY PDFs, BATCHES, MEMBERSHIP GRANT, AI & BACKUPS =====================

export interface ShortNoteItem {
  id: string;
  subject: string;
  title: string;
  examFocus: string;
  language: string;
  description: string;
  coverImageUrl: string;
  fileSizeBytes: number;
  pageCount: number;
  expectedPages: number;
  completenessStatus: CompletenessStatus;
  qcVerified: boolean;
  isFree: boolean;
  locked?: boolean;
  saved?: boolean;
  published: boolean;
  lastReadPage?: number;
  createdAt: string;
  updatedAt: string;
}

export interface StudyPdfItem {
  id: string;
  title: string;
  category: string;
  examName: string;
  subject: string;
  language: string;
  description: string;
  fileSizeBytes: number;
  pageCount: number;
  isFree: boolean;
  locked?: boolean;
  saved?: boolean;
  published: boolean;
  lastReadPage?: number;
  createdAt: string;
  updatedAt: string;
}

export interface BatchClassItem {
  id: string;
  batchId: string;
  teacherPlaylistId?: string | null;
  subject: string;
  title: string;
  instructorName: string;
  channelName?: string | null;
  videoUrl: string;
  youtubeVideoId?: string | null;
  playlistId?: string | null;
  topicTag?: string | null;
  notesPdfId?: string | null;
  notesTitle?: string | null;
  durationMinutes: number;
  sortOrder: number;
  isFreePreview: boolean;
  availabilityStatus?: 'available' | 'unavailable';
  completed?: boolean;
  quizBestScore?: number | null;
  quizAttempted?: boolean;
  createdAt: string;
}

export interface BatchCourse {
  id: string;
  title: string;
  examFocus: string;
  examGroup?: BatchExamGroup;
  examSlug?: string;
  subjects?: string[];
  description: string;
  coverImageUrl: string;
  instructorName: string;
  language: string;
  isFree: boolean;
  priceInr: number;
  validityDays: number;
  startDate: string;
  endDate: string;
  published: boolean;
  enrolled?: boolean;
  enrollmentSource?: string | null;
  classCount?: number;
  teacherCount?: number;
  completedClassesCount?: number;
  courseProgressPct?: number;
  lastWatchedClassId?: string | null;
  teachers?: BatchTeacherPlaylist[];
  syllabusTopics?: BatchSyllabusTopic[];
  classes?: BatchClassItem[];
  createdAt: string;
  updatedAt: string;
}

export interface MembershipHistoryEntry {
  id: string;
  userId: string;
  planId: string;
  planName: string;
  source: 'razorpay_paid' | 'admin_granted' | 'system_migration';
  action: 'grant' | 'extend' | 'upgrade' | 'downgrade' | 'revoke' | 'purchase';
  durationDays: number;
  amountPaise: number;
  grantedBy?: string | null;
  notes?: string | null;
  startedAt: string;
  expiresAt: string;
  createdAt: string;
}

export interface AiAutomationConfig {
  enabled: boolean;
  dailyPaperCount: number;
  examCodes: string[];
  dailyTokenCap: number;
  dailyUsdBudget: number;
  modelName: string;
  lastRunAt: string | null;
  updatedAt: string;
}

export interface AiGenerationJob {
  id: string;
  jobType: 'daily_mock' | 'manual_mock' | 'quarterly_audit';
  examCode: string;
  questionsGenerated: number;
  tokensUsed: number;
  estimatedUsdCost: number;
  status: 'completed' | 'failed' | 'skipped_budget' | 'missing_api_key';
  errorMessage?: string | null;
  createdAt: string;
}

export interface QuarterlyReviewEntry {
  id: string;
  reviewQuarter: string;
  status: 'completed' | 'needs_attention';
  summary: string;
  recommendations: string[];
  examsAudited: number;
  questionsReviewed: number;
  createdBy: string;
  createdAt: string;
}

export interface BackupFileInfo {
  fileName: string;
  sizeBytes: number;
  createdAt: string;
  source: 'auto_daily' | 'manual' | 'legacy';
}

export type GovtJobCategory = 'Central' | 'State';

export type GovtJobUpdateType =
  | 'new_vacancy'
  | 'admit_card'
  | 'result'
  | 'corrigendum'
  | 'date_extended';

export type GovtJobStatusBadge = 'Active' | 'Upcoming' | 'Expected' | 'Closed';

export type GovtJobDateStatus = 'official' | 'expected' | 'not_announced';

export interface GovtJobDateStatuses {
  startDate: GovtJobDateStatus;
  lastDate: GovtJobDateStatus;
  examDate: GovtJobDateStatus;
  admitCardDate: GovtJobDateStatus;
  resultDate: GovtJobDateStatus;
}

export interface GovtJob12Sections {
  overview: {
    organization: string;
    postName: string;
    examCategory: string;
    jobType: string;
    location: string;
    advertisementNo: string;
  };
  importantDates: {
    notificationDate: string;
    applicationStartDate: string;
    lastDateToApply: string;
    feePaymentLastDate: string;
    examDate: string;
    admitCardDate: string;
    resultDate?: string;
  };
  applicationFee: {
    generalObcEws: string;
    scStPwdFemale: string;
    paymentMode: string;
  };
  ageLimit: {
    minimumAge: string;
    maximumAge: string;
    ageRelaxation: string;
    referenceDate: string;
  };
  vacancyDetails: {
    totalVacancies: string;
    breakdown: Array<{ postName: string; vacancies: string; categoryNote?: string }>;
  };
  eligibility: {
    qualification: string;
    nationality: string;
    additionalRequirements: string;
  };
  selectionProcess: string[];
  examPatternSyllabus: {
    mode: string;
    markingScheme: string;
    subjects: Array<{ name: string; questions: string; marks: string; duration?: string }>;
    syllabusTopics: string[];
  };
  salaryPayScale: {
    payLevel: string;
    basicPay: string;
    allowances: string;
  };
  howToApply: string[];
  importantLinks: {
    officialWebsite: string;
    applyOnline: string;
    notificationPdf: string;
    examRatioPrepView: string;
  };
  faqsNotes: Array<{ question: string; answer: string }>;
}

export interface GovtJobNotification {
  id: string;
  title: string;
  postName?: string | null;
  department: string;
  category: GovtJobCategory;
  stateName?: string | null;
  qualification: string[];
  vacanciesCount?: string | null;
  startDate?: string | null;
  lastDate?: string | null;
  feePaymentDeadline?: string | null;
  examDate?: string | null;
  admitCardDate?: string | null;
  resultDate?: string | null;
  dateStatuses?: GovtJobDateStatuses;
  imageUrl?: string | null;
  statusBadge?: GovtJobStatusBadge;
  posterTheme?: string | null;
  updateType: GovtJobUpdateType;
  officialUrl: string;
  applyUrl?: string | null;
  notificationUrl?: string | null;
  summary: string;
  linkedExamCode?: string | null;
  linkedBookId?: string | null;
  details?: GovtJob12Sections | null;
  reminderEnabled?: boolean;
  sourceHash: string;
  publishedAt: string;
  updatedAt: string;
}

export interface IntegrationVerificationCheck {
  ok: boolean;
  checkedAt: string | null;
  message: string;
}

export interface DeveloperIntegrationsState {
  aiConfig: {
    geminiEnvConfigured: boolean;
    modelName: string;
    thinkingLevel: 'MINIMAL' | 'LOW';
    dailyTokenCap: number;
    dailyUsdBudget: number;
    cacheEnabled: boolean;
  };
  firebaseConfig: {
    configured: boolean;
    projectId: string;
    authDomain: string;
    apiKeyMasked: string | null;
    appId: string;
    enabled: boolean;
  };
  paymentConfig: {
    configured: boolean;
    webhookConfigured: boolean;
    source: 'database' | 'env' | 'none';
    keyId: string | null;
    keySecretMasked: string | null;
    webhookSecretMasked: string | null;
    merchantUpiId: string;
    enabled: boolean;
  };
  youtubeConfig: {
    configured: boolean;
    apiKeyMasked: string | null;
    source: 'database' | 'env' | 'none';
    enabled: boolean;
  };
  automationConfig: {
    dailyMockAutoEnabled: boolean;
    caAutoEnabled: boolean;
    govtJobsAutoEnabled: boolean;
    yearlyPyqAuditEnabled: boolean;
  };
  otherConfig: {
    resendConfigured: boolean;
    resendKeyMasked?: string | null;
    resendFromEmail: string;
    smtpConfigured?: boolean;
    smtpHost?: string;
    smtpPort?: number;
    smtpSecure?: boolean;
    smtpUser?: string;
    smtpPassMasked?: string | null;
    smtpFromEmail?: string;
    emailProviderActive?: 'resend' | 'smtp' | 'none';
    customNotificationWebhookUrl: string;
    customWebhookEnabled: boolean;
  };
  verifiedChecks?: Partial<Record<'ai' | 'payment' | 'firebase' | 'youtube' | 'email', IntegrationVerificationCheck>>;
  updatedAt: string;
}

export interface VinodPerformanceMetrics {
  totalQueries: number;
  cacheHits: number;
  cacheHitRate: number;
  avgFirstChunkMs: number;
  avgTotalMs: number;
  p50TotalMs: number;
  p95TotalMs: number;
  backgroundJobsRunning: number;
  recentLogs: Array<{
    id: string;
    model: string;
    firstChunkMs: number;
    totalMs: number;
    cacheHit: boolean;
    backgroundOffloaded: boolean;
    promptPreview: string;
    createdAt: string;
  }>;
}

// ===================== FREE COMPETITIVE LEARNING PLATFORM (BATCHES V2) =====================

export type ThemePreference = 'system' | 'light' | 'dark';

export type BatchExamGroup = 'ssc' | 'railway' | 'other';

export type BatchTeacherMode = 'Foundation' | 'Complete Batch' | 'Revision' | 'Practice';

export type BatchCompletionStatus = 'Ongoing' | 'Completed' | 'In Progress';

export interface BatchTeacherPlaylist {
  id: string;
  batchId: string;
  subject: string;
  teacherName: string;
  youtubeChannelName: string;
  youtubeChannelUrl: string;
  playlistTitle: string;
  youtubePlaylistId: string;
  youtubePlaylistUrl: string;
  batchMode: BatchTeacherMode;
  language: string;
  lectureCount: number;
  completionStatus: BatchCompletionStatus;
  creditEducatorPct: number;
  creditPlatformPct: number;
  channelInitials: string;
  accentColor: string;
  teacherPhotoUrl?: string | null;
  playlistThumbnailUrl?: string | null;
  courseName?: string | null;
  published?: boolean;
  sourceVerified: boolean;
  lectures?: BatchClassItem[];
}

export interface BatchSyllabusTopic {
  id: string;
  batchId: string;
  subject: string;
  chapterName: string;
  topicTitle: string;
  notesPdfTitle?: string | null;
  notesPdfId?: string | null;
  sortOrder: number;
  completed?: boolean;
}

export interface BatchLectureQuizAttemptSummary {
  classId: string;
  score: number;
  totalQuestions: number;
  correctCount: number;
  incorrectCount: number;
  accuracy: number;
  attemptedAt: string;
}

export interface LiveClassStream {
  id: string;
  videoId: string;
  examSlug: string;
  examName: string;
  subject: string;
  teacherName: string;
  channelName: string;
  title: string;
  streamUrl: string;
  status: 'live' | 'upcoming' | 'ended';
  scheduledAt: string;
  sourceVerified: boolean;
}

export interface LiveNotificationPrefs {
  enabled: boolean;
  priorityExams: string[];
  quietHoursEnabled?: boolean;
}

export interface SearchResultItem {
  id: string;
  type: 'book' | 'short_note' | 'study_pdf' | 'pyq' | 'news' | 'batch' | 'govt_job' | 'practice_topic';
  title: string;
  subtitle: string;
  badge: string;
  isFree: boolean;
  targetView: string;
  score?: number;
  meta?: Record<string, string>;
}

