import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Bell,
  ChevronDown,
  ChevronRight,
  LogOut,
  Menu,
  Search,
  Share2,
  User,
  X,
} from 'lucide-react';
import { MoodleActivityIcon } from './components/MoodleBlocks';
import {
  MoodleBookIcon,
  MoodleCalendarIcon,
  MoodleChatIcon,
  MoodleGlossaryIcon,
  MoodleParticipantsIcon,
  MoodleQuizCheckIcon,
  MoodleSurveyChartIcon,
} from './components/MoodleIcons';
import {
  Course,
  CourseMaterial,
  CourseTopic,
  FriendRequest,
  GradeGroup,
  GradeItem,
  Lecturer,
  PortalData,
  PortalSettings,
  PortalView,
  QuestionBankItem,
  Quiz,
  QuizAttempt,
  QuizQuestion,
  RegisteredAccount,
  Semester,
  SharedCourseBundle,
  SharedItemRecord,
  StudentProfile,
  StudyPlan,
} from './types/academic';
import {
  computeAcademicMetrics,
  createEmptyPortalData,
  createInitialSeedData,
  DEFAULT_UEH_SCALE,
  EMPTY_STUDENT_PROFILE,
  formatCourseDisplayName,
  getInitials,
  uid,
} from './utils/uehGrading';
import {
  isGasEnvironment,
  loadFromGoogleSheet,
  normalizePortalData,
  saveToGoogleSheet,
} from './utils/gasBridge';
import { getQuizAvailability, ParsedQuestionDraft } from './utils/quizParser';
import {
  activateAccountCredentials,
  bootstrapAccountSession,
  createShareToFriends,
  deleteShareRecord,
  getFriendsForAccount,
  getRememberedAccountId,
  isAllowedStudentEmail,
  loadAccountPortalData,
  loadAccounts,
  loadFriendRequests,
  loadLegacyPortalData,
  loadSharedItems,
  loginLegacyAccountById,
  loginRememberedAccountById,
  loginWithEmail,
  markShareImported,
  normalizeStudentId,
  PortableSharePayload,
  registerAccount,
  removeFriendOrRequest,
  respondFriendRequest,
  saveAccountPortalData,
  sendFriendRequest,
  setActiveSessionAccountId,
  setRememberedAccountId,
  syncAccountProfile,
} from './utils/socialStore';
import type { Session } from '@supabase/supabase-js';
import {
  isSupabaseConfigured,
  signInWithGoogleOAuth,
  signOutSupabase,
  supabase,
  syncDriveTokenFromSession,
} from './lib/supabaseClient';
import { resetDriveFolderCache } from './lib/googleDrive';
import {
  createCloudShares,
  deleteCloudShare,
  loadCloudSessionState,
  markCloudShareImported,
  refreshCloudSocialState,
  registerCloudAccount,
  removeCloudFriendRequest,
  respondCloudFriendRequest,
  saveCloudPortalData,
  sendCloudFriendRequest,
  syncCloudProfile,
} from './utils/cloudSync';
import { useAppLanguage } from './utils/i18n';
import { OnboardingView } from './components/OnboardingView';
import { DashboardView } from './components/DashboardView';
import { CoursesView } from './components/CoursesView';
import { MaterialsCenterView } from './components/MaterialsCenterView';
import { CourseLmsView } from './components/CourseLmsView';
import { CourseDetailView } from './components/CourseDetailView';
import { CourseBackupPackage, CourseStudioView, StudioToolId } from './components/CourseStudioView';
import { LecturersView } from './components/LecturersView';
import { ScheduleView } from './components/ScheduleView';
import { SettingsView } from './components/SettingsView';
import { QuizCenterView, QuizSubViewMode } from './components/QuizCenterView';
import { QuizEditorModal } from './components/QuizEditorModal';
import { FriendsShareView, ImportShareDestination } from './components/FriendsShareView';
import { ShareDraftPayload, ShareItemModal } from './components/ShareItemModal';
import { buildDmRoomId, ChatWidget, getChatIdentityKey } from './components/ChatWidget';
import {
  ExamScheduleModal,
  LecturerModal,
  SemesterModal,
  StudentProfileModal,
  StudyPlanModal,
} from './components/Modals';

interface ParsedPortalRoute {
  view: PortalView;
  courseId?: string | null;
  courseSubView?: 'lms' | 'grades';
  quizId?: string | null;
  quizCourseFilterId?: string;
}

function parsePortalRouteFromLocation(): ParsedPortalRoute {
  if (typeof window === 'undefined' || isGasEnvironment()) {
    return { view: 'dashboard' };
  }
  const rawPath = (window.location.pathname || '/').replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search || '');

  if (rawPath === '/' || rawPath === '/dashboard') {
    return { view: 'dashboard' };
  }
  if (rawPath === '/courses') {
    return { view: 'courses' };
  }
  if (rawPath.startsWith('/courses/')) {
    const cid = decodeURIComponent(rawPath.slice('/courses/'.length)).trim();
    if (cid) {
      const tab = params.get('tab') === 'grades' ? 'grades' : 'lms';
      return { view: 'courseDetail', courseId: cid, courseSubView: tab };
    }
    return { view: 'courses' };
  }
  if (rawPath === '/materials') {
    return { view: 'materials' };
  }
  if (rawPath === '/studio') {
    return { view: 'courseStudio' };
  }
  if (rawPath === '/quiz') {
    const courseFilter = params.get('course') || undefined;
    return { view: 'quiz', quizId: null, quizCourseFilterId: courseFilter };
  }
  if (rawPath.startsWith('/quiz/')) {
    const qid = decodeURIComponent(rawPath.slice('/quiz/'.length)).trim();
    if (qid === 'editor') return { view: 'quizEditor' };
    if (qid) return { view: 'quiz', quizId: qid };
    return { view: 'quiz', quizId: null };
  }
  if (rawPath === '/schedule') {
    return { view: 'schedule' };
  }
  if (rawPath === '/lecturers') {
    return { view: 'lecturers' };
  }
  if (rawPath === '/friends') {
    return { view: 'friends' };
  }
  if (rawPath === '/settings') {
    return { view: 'settings' };
  }
  return { view: 'dashboard' };
}

function buildPortalUrlPath(params: {
  view: PortalView;
  courseId?: string | null;
  courseSubView?: 'lms' | 'grades';
  quizId?: string | null;
  quizCourseFilterId?: string;
}): string {
  switch (params.view) {
    case 'dashboard':
      return '/dashboard';
    case 'courses':
      return '/courses';
    case 'materials':
      return '/materials';
    case 'courseDetail': {
      if (!params.courseId) return '/courses';
      const base = `/courses/${encodeURIComponent(params.courseId)}`;
      return params.courseSubView === 'grades' ? `${base}?tab=grades` : base;
    }
    case 'courseStudio':
      return '/studio';
    case 'quiz': {
      if (params.quizId) return `/quiz/${encodeURIComponent(params.quizId)}`;
      if (params.quizCourseFilterId && params.quizCourseFilterId !== 'ALL') {
        return `/quiz?course=${encodeURIComponent(params.quizCourseFilterId)}`;
      }
      return '/quiz';
    }
    case 'quizEditor':
      return '/quiz/editor';
    case 'schedule':
      return '/schedule';
    case 'lecturers':
      return '/lecturers';
    case 'friends':
      return '/friends';
    case 'settings':
      return '/settings';
    default:
      return '/dashboard';
  }
}

export default function App() {
  const { lang, setLang, tr } = useAppLanguage();
  const trRef = useRef(tr);
  trRef.current = tr;
  const [initialBoot] = useState<{ account: RegisteredAccount | null; data: PortalData }>(() =>
    isGasEnvironment() || isSupabaseConfigured
      ? { account: null, data: createEmptyPortalData() }
      : bootstrapAccountSession()
  );

  const [activeAccount, setActiveAccount] = useState<RegisteredAccount | null>(initialBoot.account);
  const [data, setData] = useState<PortalData>(initialBoot.data);
  const [allAccounts, setAllAccounts] = useState<RegisteredAccount[]>(() =>
    isSupabaseConfigured ? [] : loadAccounts()
  );
  const [rememberedAccountId, setRememberedAccountIdState] = useState<string | null>(() =>
    isSupabaseConfigured ? null : getRememberedAccountId()
  );
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>(() =>
    isSupabaseConfigured ? [] : loadFriendRequests()
  );
  const [sharedItems, setSharedItems] = useState<SharedItemRecord[]>(() =>
    isSupabaseConfigured ? [] : loadSharedItems()
  );
  const [cloudPendingUser, setCloudPendingUser] = useState<{ userId: string; email: string } | null>(null);
  const [cloudAuthError, setCloudAuthError] = useState<string>('');

  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const remoteReadyRef = useRef<boolean>(!isGasEnvironment() && !isSupabaseConfigured);
  const lastSavedJsonRef = useRef<string>('');
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cloudSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastCloudSavedJsonRef = useRef<string>('');

  const [initialRoute] = useState<ParsedPortalRoute>(() => parsePortalRouteFromLocation());
  const [view, setView] = useState<PortalView>(initialRoute.view);
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>('ALL');
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(initialRoute.courseId ?? null);
  const [courseSubView, setCourseSubView] = useState<'lms' | 'grades'>(
    initialRoute.courseSubView ?? 'lms'
  );
  const [targetCourseSection, setTargetCourseSection] = useState<{
    courseId: string;
    sectionName: string;
    nonce: number;
  } | null>(null);
  const [studioConfig, setStudioConfig] = useState<{ tool: StudioToolId; courseId?: string }>({
    tool: 'create_course',
  });
  const [selectedQuizId, setSelectedQuizId] = useState<string | null>(initialRoute.quizId ?? null);
  const [quizCourseFilterId, setQuizCourseFilterId] = useState<string | undefined>(
    initialRoute.quizCourseFilterId
  );
  const isPopstateNavRef = useRef<boolean>(false);
  const hasSyncedInitialRouteRef = useRef<boolean>(false);
  const [quizBreadcrumbInfo, setQuizBreadcrumbInfo] = useState<{
    mode: QuizSubViewMode;
    quizTitle?: string;
    course?: Course | null;
  }>({ mode: 'hub' });

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [openNavGroup, setOpenNavGroup] = useState<'courses' | 'community' | null>(null);
  const [headerSearch, setHeaderSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchHovered, setSearchHovered] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const desktopNavRef = useRef<HTMLDivElement | null>(null);
  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [isNavigating, setIsNavigating] = useState(false);
  const [navSpinMs, setNavSpinMs] = useState(420);
  const [navCycleId, setNavCycleId] = useState(0);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const navTimersRef = useRef<{ raf1?: number; raf2?: number; timer?: ReturnType<typeof setTimeout> }>({});

  // Modal states
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [semesterModal, setSemesterModal] = useState<{ open: boolean; editing: Semester | null }>({
    open: false,
    editing: null,
  });
  const [lecturerModal, setLecturerModal] = useState<{ open: boolean; editing: Lecturer | null }>({
    open: false,
    editing: null,
  });
  const [studyPlanModal, setStudyPlanModal] = useState<{
    open: boolean;
    editing: StudyPlan | null;
    prefillDate?: string;
    prefillCourseId?: string;
  }>({ open: false, editing: null });
  const [examModal, setExamModal] = useState<{ open: boolean; course: Course | null }>({
    open: false,
    course: null,
  });
  const [quizEditorState, setQuizEditorState] = useState<{
    editing: Quiz | null;
    prefillCourseId?: string;
    prefillSectionName?: string;
    returnView: PortalView;
    returnCourseId?: string | null;
  }>({ editing: null, returnView: 'quiz' });

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
  } | null>(null);

  const [shareDraft, setShareDraft] = useState<ShareDraftPayload | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [requestedChatRoomId, setRequestedChatRoomId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ message: string; tone: 'teal' | 'orange' | 'danger' } | null>(null);

  useEffect(() => {
    if (isGasEnvironment()) return;
    if (!isSupabaseConfigured || !supabase) {
      const timer = setTimeout(() => setIsInitialLoading(false), 550);
      return () => clearTimeout(timer);
    }

    const client = supabase;
    let cancelled = false;

    const handleSession = async (session: Session | null) => {
      if (cancelled) return;
      syncDriveTokenFromSession(session);

      if (!session?.user) {
        remoteReadyRef.current = false;
        setActiveAccount(null);
        setCloudPendingUser(null);
        setData(createEmptyPortalData());
        setAllAccounts([]);
        setFriendRequests([]);
        setSharedItems([]);
        setIsInitialLoading(false);
        return;
      }

      const email = (session.user.email || '').trim().toLowerCase();
      if (!isAllowedStudentEmail(email)) {
        await signOutSupabase();
        resetDriveFolderCache();
        if (cancelled) return;
        remoteReadyRef.current = false;
        setActiveAccount(null);
        setCloudPendingUser(null);
        setCloudAuthError(
          trRef.current(
            'Hệ thống chỉ chấp nhận Email Gmail (@gmail.com) hoặc Email giáo dục (.edu / .edu.vn). Vui lòng chọn tài khoản Google hợp lệ.',
            'Only Gmail (@gmail.com) or educational (.edu / .edu.vn) emails are accepted. Please select a valid Google account.'
          )
        );
        setIsInitialLoading(false);
        return;
      }

      try {
        const boot = await loadCloudSessionState(session.user.id, email);
        if (cancelled) return;
        setCloudAuthError('');
        setAllAccounts(boot.allAccounts);
        setFriendRequests(boot.friendRequests);
        setSharedItems(boot.sharedItems);

        if (boot.onboardingCompleted && boot.account) {
          lastCloudSavedJsonRef.current = JSON.stringify(boot.data);
          setActiveAccount(boot.account);
          setData(boot.data);
          setCloudPendingUser(null);
          remoteReadyRef.current = true;
        } else {
          setActiveAccount(null);
          setData(createEmptyPortalData());
          setCloudPendingUser({ userId: session.user.id, email });
          remoteReadyRef.current = false;
        }
      } catch {
        if (!cancelled) {
          setCloudAuthError(
            trRef.current(
              'Không thể tải dữ liệu tài khoản từ Supabase. Vui lòng kiểm tra cấu hình bảng SQL.',
              'Unable to load account data from Supabase. Please verify your database tables.'
            )
          );
        }
      } finally {
        if (!cancelled) {
          setIsInitialLoading(false);
        }
      }
    };

    void client.auth.getSession().then(({ data: sessionData }) => {
      void handleSession(sessionData.session);
    });

    const { data: authListener } = client.auth.onAuthStateChange((_event, nextSession) => {
      void handleSession(nextSession);
    });

    return () => {
      cancelled = true;
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!isGasEnvironment()) {
      return;
    }

    let cancelled = false;
    loadFromGoogleSheet()
      .then((res) => {
        if (cancelled) return;
        if (res.hasData && res.data) {
          const hydrated = normalizePortalData(res.data);
          lastSavedJsonRef.current = JSON.stringify(hydrated);
          setData(hydrated);
        } else {
          const empty = createEmptyPortalData();
          lastSavedJsonRef.current = JSON.stringify(empty);
          setData(empty);
        }
        remoteReadyRef.current = true;
        setIsInitialLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        const fallback = loadLegacyPortalData() || createEmptyPortalData();
        lastSavedJsonRef.current = JSON.stringify(fallback);
        setData(fallback);
        remoteReadyRef.current = true;
        setIsInitialLoading(false);
        showToast(
          trRef.current(
            'Không thể đọc dữ liệu từ Google Sheet. Đang dùng bản lưu cục bộ.',
            'Unable to read data from Google Sheet. Using local backup instead.'
          ),
          'danger'
        );
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    document.documentElement.classList.remove('dark');
  }, []);

  const latestDataRef = useRef<PortalData>(data);
  latestDataRef.current = data;
  const activeAccountRef = useRef<RegisteredAccount | null>(activeAccount);
  activeAccountRef.current = activeAccount;
  const localSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (localSaveTimerRef.current) clearTimeout(localSaveTimerRef.current);
    localSaveTimerRef.current = setTimeout(() => {
      if (!activeAccountRef.current && !isGasEnvironment()) return;
      saveAccountPortalData(activeAccountRef.current?.accountId ?? null, latestDataRef.current);
    }, 280);

    if (isSupabaseConfigured && !isGasEnvironment() && remoteReadyRef.current && activeAccountRef.current) {
      if (cloudSaveTimerRef.current) clearTimeout(cloudSaveTimerRef.current);
      const userId = activeAccountRef.current.accountId;
      cloudSaveTimerRef.current = setTimeout(() => {
        const currentData = latestDataRef.current;
        const snapshot = JSON.stringify(currentData);
        if (snapshot === lastCloudSavedJsonRef.current) return;
        lastCloudSavedJsonRef.current = snapshot;
        void saveCloudPortalData(userId, currentData);
      }, 800);
    }

    if (isGasEnvironment() && remoteReadyRef.current) {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      saveTimerRef.current = setTimeout(() => {
        const currentData = latestDataRef.current;
        const snapshot = JSON.stringify(currentData);
        if (snapshot === lastSavedJsonRef.current) return;
        saveToGoogleSheet(currentData)
          .then(() => {
            lastSavedJsonRef.current = snapshot;
          })
          .catch(() => {
            showToast(
              trRef.current(
                'Lỗi lưu dữ liệu lên Google Sheet. Vui lòng thử lại.',
                'Failed to save data to Google Sheet. Please try again.'
              ),
              'danger'
            );
          });
      }, 450);
    }

    return () => {
      if (localSaveTimerRef.current) clearTimeout(localSaveTimerRef.current);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      if (cloudSaveTimerRef.current) clearTimeout(cloudSaveTimerRef.current);
    };
  }, [data, activeAccount?.accountId]);

  useEffect(() => {
    const flushLocal = () => {
      if (!activeAccountRef.current && !isGasEnvironment()) return;
      saveAccountPortalData(activeAccountRef.current?.accountId ?? null, latestDataRef.current);
    };
    window.addEventListener('beforeunload', flushLocal);
    window.addEventListener('pagehide', flushLocal);
    return () => {
      window.removeEventListener('beforeunload', flushLocal);
      window.removeEventListener('pagehide', flushLocal);
      flushLocal();
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || isGasEnvironment() || isInitialLoading) return;

    const hash = window.location.hash || '';
    const isLoggedIn = Boolean(activeAccount);
    const targetUrl = isLoggedIn
      ? buildPortalUrlPath({
          view,
          courseId: selectedCourseId,
          courseSubView,
          quizId: selectedQuizId,
          quizCourseFilterId,
        })
      : '/';

    const currentUrl = `${window.location.pathname || '/'}${window.location.search || ''}`;

    if (isPopstateNavRef.current) {
      isPopstateNavRef.current = false;
      if (hash) {
        window.history.replaceState(null, '', targetUrl);
      }
      return;
    }

    if (!hasSyncedInitialRouteRef.current) {
      hasSyncedInitialRouteRef.current = true;
      if (currentUrl !== targetUrl || hash) {
        window.history.replaceState(null, '', targetUrl);
      }
      return;
    }

    if (currentUrl !== targetUrl || hash) {
      window.history.pushState(null, '', targetUrl);
    }
  }, [
    isInitialLoading,
    activeAccount?.accountId,
    view,
    selectedCourseId,
    courseSubView,
    selectedQuizId,
    quizCourseFilterId,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined' || isGasEnvironment()) return;
    const onPopState = () => {
      if (!activeAccountRef.current) return;
      const parsed = parsePortalRouteFromLocation();
      isPopstateNavRef.current = true;
      setView(parsed.view);
      setSelectedCourseId('courseId' in parsed ? (parsed.courseId ?? null) : null);
      setCourseSubView(parsed.courseSubView ?? 'lms');
      setSelectedQuizId('quizId' in parsed ? (parsed.quizId ?? null) : null);
      setQuizCourseFilterId(parsed.quizCourseFilterId);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (
      !isInitialLoading &&
      activeAccount &&
      view === 'courseDetail' &&
      !data.courses.some((c) => c.Course_ID === selectedCourseId)
    ) {
      setView('courses');
      setSelectedCourseId(null);
    }
  }, [isInitialLoading, activeAccount, view, selectedCourseId, data.courses]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target as Node)) {
        setProfileMenuOpen(false);
      }
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
      if (desktopNavRef.current && !desktopNavRef.current.contains(e.target as Node)) {
        setOpenNavGroup(null);
      }
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      setShowScrollTop(window.scrollY > 220);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const showToast = (message: string, tone: 'teal' | 'orange' | 'danger' = 'orange') => {
    setToast({ message, tone });
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const rememberedAccount = useMemo(
    () =>
      rememberedAccountId
        ? allAccounts.find((a) => a.accountId === rememberedAccountId) ?? null
        : null,
    [rememberedAccountId, allAccounts]
  );

  const metrics = useMemo(
    () => computeAcademicMetrics(data, lang),
    [data.semesters, data.courses, data.gradeGroups, data.gradeItems, data.scaleTable, data.settings, lang]
  );

  const activeCourse = useMemo(
    () => (selectedCourseId ? data.courses.find((c) => c.Course_ID === selectedCourseId) ?? null : null),
    [data.courses, selectedCourseId]
  );

  const connectedFriends = useMemo(() => {
    if (!activeAccount) return [];
    return getFriendsForAccount(activeAccount.accountId, allAccounts, friendRequests).map(
      (x) => x.friend
    );
  }, [activeAccount, allAccounts, friendRequests]);

  const pendingIncomingRequests = useMemo(() => {
    if (!activeAccount) return [];
    return friendRequests.filter(
      (r) => r.toAccountId === activeAccount.accountId && r.status === 'pending'
    );
  }, [activeAccount, friendRequests]);

  const unreadReceivedShares = useMemo(() => {
    if (!activeAccount) return [];
    return sharedItems.filter(
      (s) => s.toAccountId === activeAccount.accountId && s.status === 'unread'
    );
  }, [activeAccount, sharedItems]);

  // Header Notifications (Friend requests, shared items, open quizzes, deadlines <= 5 days, exams <= 7 days)
  const notifications = useMemo(() => {
    const list: { id: string; title: string; subtitle: string; tone: 'teal' | 'orange' | 'danger'; onClick: () => void }[] = [];
    const now = Date.now();
    const todayMs = new Date().setHours(0, 0, 0, 0);

    pendingIncomingRequests.forEach((req) => {
      list.push({
        id: `fr_${req.id}`,
        title: `${tr('Lời mời kết bạn từ', 'Friend request from')} ${req.fromName}`,
        subtitle: `${tr('MSSV', 'ID')} ${req.fromStudentId} · ${req.fromMajor}`,
        tone: 'orange',
        onClick: () => {
          setNotifOpen(false);
          navigate('friends');
        },
      });
    });

    unreadReceivedShares.forEach((shr) => {
      list.push({
        id: `sh_${shr.shareId}`,
        title: `${tr('Tài nguyên chia sẻ', 'Shared item')}: ${shr.title}`,
        subtitle: `${tr('Từ', 'From')} ${shr.fromStudentId} - ${shr.fromName}`,
        tone: 'teal',
        onClick: () => {
          setNotifOpen(false);
          navigate('friends');
        },
      });
    });

    (data.quizzes || []).forEach((q) => {
      const avail = getQuizAvailability(q, now, lang);
      if (avail.code === 'open') {
        const crs = data.courses.find((c) => c.Course_ID === q.Course_ID);
        list.push({
          id: `qz_${q.Quiz_ID}`,
          title: `${tr('Bài thi đang mở', 'Open quiz')}: ${q.Title}`,
          subtitle: `${crs ? formatCourseDisplayName(crs) : tr('Học phần', 'Course')} · ${
            q.Time_Limit_Min > 0
              ? `${q.Time_Limit_Min} ${tr('phút', q.Time_Limit_Min === 1 ? 'minute' : 'minutes')}`
              : tr('Không giới hạn', 'Unlimited')
          }`,
          tone: 'teal',
          onClick: () => {
            setNotifOpen(false);
            openQuizById(q.Quiz_ID);
          },
        });
      }
    });

    data.courses.forEach((c) => {
      if (!c.Exam_Date) return;
      const dMs = new Date(`${c.Exam_Date}T00:00:00`).getTime();
      const diffDays = Math.ceil((dMs - todayMs) / 86400000);
      if (diffDays >= 0 && diffDays <= 7) {
        list.push({
          id: `ex_${c.Course_ID}`,
          title: `${tr('Lịch thi', 'Exam')}: ${formatCourseDisplayName(c)}`,
          subtitle: `${
            diffDays === 0
              ? tr('Hôm nay', 'Today')
              : tr(`Còn ${diffDays} ngày`, `In ${diffDays} days`)
          } · ${c.Exam_Time || '07:30'}${c.Exam_Room ? ` · ${c.Exam_Room}` : ''}`,
          tone: diffDays <= 2 ? 'danger' : 'orange',
          onClick: () => {
            setNotifOpen(false);
            navigate('courseDetail', c.Course_ID);
          },
        });
      }
    });

    data.gradeItems.forEach((it) => {
      if (!it.Deadline_Date || it.Score !== null) return;
      const dMs = new Date(`${it.Deadline_Date}T00:00:00`).getTime();
      const diffDays = Math.ceil((dMs - todayMs) / 86400000);
      if (diffDays >= -1 && diffDays <= 5) {
        const crs = data.courses.find((c) => c.Course_ID === it.Course_ID);
        list.push({
          id: `dl_${it.Item_ID}`,
          title: `${tr('Hạn nộp', 'Deadline')}: ${it.Item_Name}`,
          subtitle: `${crs ? formatCourseDisplayName(crs) : ''} · ${
            diffDays < 0
              ? tr('Quá hạn', 'Overdue')
              : diffDays === 0
              ? tr('Hôm nay', 'Today')
              : tr(`Còn ${diffDays} ngày`, `In ${diffDays} days`)
          }`,
          tone: diffDays <= 1 ? 'danger' : 'orange',
          onClick: () => {
            setNotifOpen(false);
            navigate('courseDetail', it.Course_ID);
          },
        });
      }
    });

    return list.slice(0, 10);
  }, [pendingIncomingRequests, unreadReceivedShares, data.quizzes, data.courses, data.gradeItems, lang]);

  // Global Header Search Results
  const searchResults = useMemo(() => {
    const q = headerSearch.trim().toLowerCase();
    if (!q) return { courses: [] as Course[], quizzes: [] as Quiz[] };
    const matchedCourses = data.courses
      .filter((c) => `${c.Course_Code} ${c.Course_Name}`.toLowerCase().includes(q))
      .slice(0, 5);
    const matchedQuizzes = (data.quizzes || [])
      .filter((qz) => `${qz.Title} ${qz.Section_Name} ${qz.Description}`.toLowerCase().includes(q))
      .slice(0, 5);
    return { courses: matchedCourses, quizzes: matchedQuizzes };
  }, [headerSearch, data.courses, data.quizzes]);

  useEffect(() => {
    return () => {
      if (navTimersRef.current.raf1) cancelAnimationFrame(navTimersRef.current.raf1);
      if (navTimersRef.current.raf2) cancelAnimationFrame(navTimersRef.current.raf2);
      if (navTimersRef.current.timer) clearTimeout(navTimersRef.current.timer);
    };
  }, []);

  const getViewDataWeight = (targetView: PortalView, courseId?: string): number => {
    const cid = courseId ?? selectedCourseId;
    switch (targetView) {
      case 'dashboard':
        return data.semesters.length + data.courses.length + data.studyPlans.length;
      case 'schedule':
        return data.studyPlans.length + data.courses.length + data.gradeItems.length;
      case 'courses':
        return data.semesters.length + data.courses.length + data.gradeItems.length;
      case 'materials':
        return (data.courseMaterials || []).length + data.courses.length;
      case 'courseDetail':
        return (
          (data.gradeGroups || []).filter((g) => g.Course_ID === cid).length +
          data.gradeItems.filter((it) => it.Course_ID === cid).length
        );
      case 'quiz':
        return (
          (data.quizzes || []).length +
          (data.quizQuestions || []).length +
          (data.quizAttempts || []).length
        );
      case 'quizEditor':
        return (data.quizQuestions || []).length + data.courses.length;
      case 'lecturers':
        return data.lecturers.length + data.courses.length;
      case 'friends':
        return allAccounts.length + friendRequests.length + sharedItems.length;
      case 'settings':
        return data.scaleTable.length;
      default:
        return 0;
    }
  };

  const navigate = (
    nextView: PortalView,
    courseId?: string,
    opts?: { quizId?: string | null; quizCourseFilterId?: string; courseSubView?: 'lms' | 'grades' }
  ) => {
    setMobileMenuOpen(false);
    setNotifOpen(false);
    setSearchOpen(false);

    const targetSubView = opts?.courseSubView ?? 'lms';
    const sameTarget =
      nextView === view &&
      (!courseId || courseId === selectedCourseId) &&
      (nextView !== 'courseDetail' || targetSubView === courseSubView) &&
      (nextView !== 'quiz' || (opts?.quizId === undefined && opts?.quizCourseFilterId === undefined));

    if (sameTarget) return;

    if (navTimersRef.current.raf1) cancelAnimationFrame(navTimersRef.current.raf1);
    if (navTimersRef.current.raf2) cancelAnimationFrame(navTimersRef.current.raf2);
    if (navTimersRef.current.timer) clearTimeout(navTimersRef.current.timer);

    const weight = getViewDataWeight(nextView, courseId);
    const targetDurationMs = weight <= 10 ? 420 : Math.min(640, 420 + Math.round((weight - 10) * 2.2));
    const startedAt = performance.now();

    setNavSpinMs(targetDurationMs);
    setNavCycleId((n) => n + 1);
    setIsNavigating(true);

    navTimersRef.current.raf1 = requestAnimationFrame(() => {
      setView(nextView);
      if (courseId) setSelectedCourseId(courseId);
      if (nextView === 'courseDetail') {
        setCourseSubView(targetSubView);
      }
      if (nextView === 'quiz') {
        if (opts && 'quizId' in opts) setSelectedQuizId(opts.quizId ?? null);
        if (opts && 'quizCourseFilterId' in opts) setQuizCourseFilterId(opts.quizCourseFilterId);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });

      navTimersRef.current.raf2 = requestAnimationFrame(() => {
        const elapsed = performance.now() - startedAt;
        const remaining = Math.max(0, Math.round(targetDurationMs - elapsed));
        navTimersRef.current.timer = setTimeout(() => {
          setIsNavigating(false);
        }, remaining);
      });
    });
  };

  const openCourseGrades = (courseId: string) => {
    navigate('courseDetail', courseId, { courseSubView: 'grades' });
  };

  const openCourseSection = (courseId: string, sectionName: string) => {
    setTargetCourseSection({
      courseId,
      sectionName: sectionName.trim() || 'Chung',
      nonce: Date.now(),
    });
    navigate('courseDetail', courseId, { courseSubView: 'lms' });
  };

  const openCourseStudio = (tool: StudioToolId = 'create_course', courseId?: string) => {
    setStudioConfig({ tool, courseId });
    navigate('courseStudio');
  };

  const openQuizById = (quizId: string) => {
    navigate('quiz', undefined, { quizId });
  };

  const openQuizCenterForCourse = (courseId?: string) => {
    navigate('quiz', undefined, { quizId: null, quizCourseFilterId: courseId || 'ALL' });
  };

  const updateSettings = (patch: Partial<PortalSettings>) => {
    setData((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const refreshSocialState = () => {
    if (isSupabaseConfigured && activeAccountRef.current) {
      void refreshCloudSocialState(activeAccountRef.current.accountId).then((res) => {
        if (!res) return;
        setAllAccounts(res.allAccounts);
        setFriendRequests(res.friendRequests);
        setSharedItems(res.sharedItems);
      });
      return;
    }
    setAllAccounts(loadAccounts());
    setFriendRequests(loadFriendRequests());
    setSharedItems(loadSharedItems());
  };

  const handleSaveProfile = (profile: StudentProfile) => {
    const lockedEmail = (activeAccount?.email || data.profile.email || '').trim();
    const isIdentityLocked = Boolean(activeAccount && data.onboardingCompleted);

    const nextProfile: StudentProfile = {
      fullName:
        isIdentityLocked && data.profile.fullName.trim()
          ? data.profile.fullName
          : profile.fullName.trim(),
      studentId:
        isIdentityLocked && data.profile.studentId.trim()
          ? data.profile.studentId
          : profile.studentId.trim(),
      major:
        isIdentityLocked && data.profile.major.trim()
          ? data.profile.major
          : profile.major.trim(),
      className:
        isIdentityLocked && data.profile.className.trim()
          ? data.profile.className
          : profile.className.trim(),
      cohort:
        isIdentityLocked && data.profile.cohort.trim()
          ? data.profile.cohort
          : profile.cohort.trim(),
      email: lockedEmail || profile.email.trim(),
      faculty:
        isIdentityLocked && data.profile.faculty.trim()
          ? data.profile.faculty
          : profile.faculty.trim(),
    };

    if (
      activeAccount &&
      !data.profile.studentId.trim() &&
      nextProfile.studentId &&
      allAccounts.some(
        (acc) =>
          acc.accountId !== activeAccount.accountId &&
          normalizeStudentId(acc.profile.studentId) === normalizeStudentId(nextProfile.studentId)
      )
    ) {
      showToast(
        tr(
          `MSSV ${nextProfile.studentId} đã tồn tại trong hệ thống.`,
          `Student ID ${nextProfile.studentId} already exists in the system.`
        ),
        'danger'
      );
      return;
    }

    setData((prev) => ({ ...prev, profile: nextProfile, onboardingCompleted: true }));
    if (activeAccount) {
      if (isSupabaseConfigured) {
        void syncCloudProfile(activeAccount.accountId, nextProfile).then((updated) => {
          if (updated) setActiveAccount(updated);
          refreshSocialState();
        });
      } else {
        const updated = syncAccountProfile(activeAccount.accountId, nextProfile);
        if (updated) setActiveAccount(updated);
        refreshSocialState();
      }
    }
    setProfileModalOpen(false);
    showToast(tr('Đã cập nhật hồ sơ sinh viên.', 'Student profile updated.'));
  };

  const handleStartGoogleOAuth = async () => {
    setCloudAuthError('');
    const res = await signInWithGoogleOAuth();
    if (!res.ok) {
      setCloudAuthError(res.error);
    }
  };

  const handleSignOutCloudPending = async () => {
    await signOutSupabase();
    resetDriveFolderCache();
    setCloudPendingUser(null);
    setCloudAuthError('');
  };

  const handleRegisterAccount = async (payload: {
    email: string;
    password?: string;
    profile: StudentProfile;
    settingsPatch: Partial<PortalSettings>;
    loadSampleCourses: boolean;
    rememberMe?: boolean;
  }): Promise<{ ok: boolean; error?: string }> => {
    if (isSupabaseConfigured && cloudPendingUser) {
      const res = await registerCloudAccount({
        userId: cloudPendingUser.userId,
        email: cloudPendingUser.email,
        profile: payload.profile,
        settingsPatch: payload.settingsPatch,
        loadSampleCourses: payload.loadSampleCourses,
        lang,
      });
      if (!res.ok) return { ok: false, error: res.error };

      lastCloudSavedJsonRef.current = JSON.stringify(res.data);
      remoteReadyRef.current = true;
      setCloudPendingUser(null);
      setActiveAccount(res.account);
      setData(res.data);
      void refreshCloudSocialState(res.account.accountId).then((social) => {
        if (!social) return;
        setAllAccounts(social.allAccounts);
        setFriendRequests(social.friendRequests);
        setSharedItems(social.sharedItems);
      });
      setSelectedSemesterId('ALL');
      setSelectedCourseId(null);
      setSelectedQuizId(null);
      setView('dashboard');
      showToast(
        tr(
          `Đăng ký thành công! Chào mừng ${res.account.profile.fullName}.`,
          `Registration successful! Welcome ${res.account.profile.fullName}.`
        )
      );
      return { ok: true };
    }

    const res = registerAccount({
      email: payload.email,
      password: payload.password,
      profile: payload.profile,
      settingsPatch: payload.settingsPatch,
      loadSampleCourses: payload.loadSampleCourses,
      setAsActiveSession: true,
      lang,
    });
    if (!res.ok) return { ok: false, error: res.error };

    const shouldRemember = payload.rememberMe !== false;
    setRememberedAccountId(shouldRemember ? res.account.accountId : null);
    setRememberedAccountIdState(shouldRemember ? res.account.accountId : null);

    setActiveAccount(res.account);
    setData(res.data);
    refreshSocialState();
    setSelectedSemesterId('ALL');
    setSelectedCourseId(null);
    setSelectedQuizId(null);
    setView('dashboard');
    showToast(
      tr(
        `Đăng ký thành công! Chào mừng ${res.account.profile.fullName}.`,
        `Registration successful! Welcome ${res.account.profile.fullName}.`
      )
    );
    return { ok: true };
  };

  const handleLoginAccount = (
    email: string,
    rememberMe = true
  ): { ok: boolean; error?: string } => {
    const res = loginWithEmail(email, undefined, lang);
    if (!res.ok) return { ok: false, error: res.error };

    setRememberedAccountId(rememberMe ? res.account.accountId : null);
    setRememberedAccountIdState(rememberMe ? res.account.accountId : null);

    setActiveAccount(res.account);
    setData(res.data);
    refreshSocialState();
    setSelectedSemesterId('ALL');
    setSelectedCourseId(null);
    setSelectedQuizId(null);
    setView('dashboard');
    showToast(
      tr(
        `Đăng nhập thành công (${res.account.profile.fullName}).`,
        `Signed in successfully (${res.account.profile.fullName}).`
      )
    );
    return { ok: true };
  };

  const handleLoginLegacyAccount = (accountId: string) => {
    const res = loginLegacyAccountById(accountId, lang);
    if (!res.ok) {
      showToast(res.error, 'danger');
      return;
    }
    setRememberedAccountId(res.account.accountId);
    setRememberedAccountIdState(res.account.accountId);
    setActiveAccount(res.account);
    setData(res.data);
    refreshSocialState();
    setSelectedSemesterId('ALL');
    setSelectedCourseId(null);
    setSelectedQuizId(null);
    setView('dashboard');
    showToast(
      tr(
        `Đã mở lại hồ sơ ${res.account.profile.fullName}.`,
        `Reopened profile ${res.account.profile.fullName}.`
      )
    );
  };

  const handleContinueRememberedAccount = (accountId: string) => {
    const res = loginRememberedAccountById(accountId, lang);
    if (!res.ok) {
      setRememberedAccountId(null);
      setRememberedAccountIdState(null);
      showToast(res.error, 'danger');
      return;
    }
    setActiveAccount(res.account);
    setData(res.data);
    refreshSocialState();
    setSelectedSemesterId('ALL');
    setSelectedCourseId(null);
    setSelectedQuizId(null);
    setView('dashboard');
    showToast(
      tr(
        `Chào mừng trở lại, ${res.account.profile.fullName}.`,
        `Welcome back, ${res.account.profile.fullName}.`
      )
    );
  };

  const handleForgetRememberedAccount = () => {
    setRememberedAccountId(null);
    setRememberedAccountIdState(null);
  };

  const handleLogoutAccount = useCallback(
    (reason: 'manual' | 'idle' = 'manual') => {
      const currentAcc = activeAccountRef.current;
      if (currentAcc) {
        saveAccountPortalData(currentAcc.accountId, latestDataRef.current);
        if (isSupabaseConfigured) {
          void saveCloudPortalData(currentAcc.accountId, latestDataRef.current);
        }
        if (reason === 'idle' && !isSupabaseConfigured) {
          setRememberedAccountId(currentAcc.accountId);
          setRememberedAccountIdState(currentAcc.accountId);
        }
      }
      if (isSupabaseConfigured) {
        remoteReadyRef.current = false;
        resetDriveFolderCache();
        void signOutSupabase();
      }
      setActiveSessionAccountId(null);
      setActiveAccount(null);
      setCloudPendingUser(null);
      setData(createEmptyPortalData());
      setProfileMenuOpen(false);
      setChatOpen(false);
      setRequestedChatRoomId(null);
      setSelectedCourseId(null);
      setSelectedQuizId(null);
      refreshSocialState();
      if (reason !== 'idle') {
        showToast(trRef.current('Đã đăng xuất.', 'Signed out.'));
      }
    },
    []
  );

  // Automatic Inactivity Idle Logout (standard web session timeout; paused during active quiz/exam)
  const isActivelyTakingQuiz =
    view === 'quiz' &&
    (quizBreadcrumbInfo.mode === 'attempt' || quizBreadcrumbInfo.mode === 'summary');

  useEffect(() => {
    if (isGasEnvironment() || !activeAccount || isActivelyTakingQuiz) return;
    const timeoutMin = data.settings.Idle_Timeout_Min ?? 15;
    if (timeoutMin <= 0) return;

    const timeoutMs = timeoutMin * 60 * 1000;
    let warnTimer: number | null = null;
    let logoutTimer: number | null = null;
    let lastResetAt = 0;

    const scheduleTimers = (force = false) => {
      const now = Date.now();
      if (!force && now - lastResetAt < 2000) return;
      lastResetAt = now;

      if (warnTimer !== null) window.clearTimeout(warnTimer);
      if (logoutTimer !== null) window.clearTimeout(logoutTimer);

      if (timeoutMin >= 2) {
        warnTimer = window.setTimeout(() => {
          showToast(
            trRef.current(
              'Bạn chưa thao tác trong một thời gian — hệ thống sẽ tự khóa phiên sau 60 giây.',
              'You have been inactive for a while — your session will lock automatically in 60 seconds.'
            ),
            'orange'
          );
        }, timeoutMs - 60000);
      }

      logoutTimer = window.setTimeout(() => {
        handleLogoutAccount('idle');
      }, timeoutMs);
    };

    scheduleTimers(true);
    const events: (keyof WindowEventMap)[] = [
      'mousemove',
      'mousedown',
      'keydown',
      'scroll',
      'touchstart',
      'click',
    ];
    const onActivity = () => scheduleTimers(false);
    events.forEach((ev) => window.addEventListener(ev, onActivity, { passive: true }));

    return () => {
      if (warnTimer !== null) window.clearTimeout(warnTimer);
      if (logoutTimer !== null) window.clearTimeout(logoutTimer);
      events.forEach((ev) => window.removeEventListener(ev, onActivity));
    };
  }, [activeAccount?.accountId, data.settings.Idle_Timeout_Min, isActivelyTakingQuiz, handleLogoutAccount]);

  const handleSwitchAccount = (accountId: string) => {
    if (activeAccount?.accountId === accountId) return;
    if (activeAccount) {
      saveAccountPortalData(activeAccount.accountId, latestDataRef.current);
    }
    const target = loadAccounts().find((a) => a.accountId === accountId);
    if (!target) {
      showToast(tr('Không tìm thấy tài khoản chuyển đổi.', 'Target account not found.'), 'danger');
      return;
    }
    setActiveSessionAccountId(target.accountId);
    const targetData = loadAccountPortalData(target.accountId);
    saveAccountPortalData(target.accountId, targetData);
    setActiveAccount(target);
    setData(targetData);
    setSelectedSemesterId('ALL');
    setSelectedCourseId(null);
    setSelectedQuizId(null);
    setChatOpen(false);
    setRequestedChatRoomId(null);
    refreshSocialState();
    showToast(
      tr(
        `Đã chuyển sang tài khoản ${target.profile.studentId} - ${target.profile.fullName}.`,
        `Switched to account ${target.profile.studentId} - ${target.profile.fullName}.`
      )
    );
  };

  const handleActivateCredentials = (
    email: string,
    password: string
  ): { ok: boolean; error?: string } => {
    if (!activeAccount) return { ok: false, error: tr('Chưa có phiên đăng nhập.', 'No active session.') };
    const res = activateAccountCredentials(activeAccount.accountId, email, password, lang);
    if (!res.ok) return { ok: false, error: res.error };

    setActiveAccount(res.account);
    setData((prev) => ({
      ...prev,
      profile: {
        ...prev.profile,
        email: res.account.email,
      },
    }));
    refreshSocialState();
    showToast(
      tr(
        `Đã thiết lập đăng nhập bằng email ${res.account.email}.`,
        `Email sign-in configured for ${res.account.email}.`
      )
    );
    return { ok: true };
  };

  const handleRegisterAdditionalAccount = (payload: {
    email: string;
    password: string;
    fullName: string;
    studentId: string;
    major: string;
    className: string;
    cohort: string;
    switchAfterCreate: boolean;
  }): { ok: boolean; error?: string } => {
    if (payload.switchAfterCreate && activeAccount) {
      saveAccountPortalData(activeAccount.accountId, latestDataRef.current);
    }
    const res = registerAccount({
      email: payload.email,
      password: payload.password,
      profile: {
        ...EMPTY_STUDENT_PROFILE,
        fullName: payload.fullName,
        studentId: payload.studentId,
        major: payload.major,
        className: payload.className,
        cohort: payload.cohort,
        email: payload.email,
      },
      setAsActiveSession: payload.switchAfterCreate,
      lang,
    });
    if (!res.ok) return { ok: false, error: res.error };

    if (payload.switchAfterCreate) {
      setActiveAccount(res.account);
      setData(res.data);
      setSelectedSemesterId('ALL');
      setSelectedCourseId(null);
      setSelectedQuizId(null);
    }
    refreshSocialState();
    showToast(
      payload.switchAfterCreate
        ? tr(
            `Đã tạo và chuyển sang tài khoản ${res.account.profile.studentId}.`,
            `Created and switched to account ${res.account.profile.studentId}.`
          )
        : tr(
            `Đã tạo thêm tài khoản ${res.account.profile.studentId} (${res.account.profile.fullName}). Bạn có thể tìm MSSV này để kết bạn ngay!`,
            `Created additional account ${res.account.profile.studentId} (${res.account.profile.fullName}). You can search this ID to connect right away!`
          )
    );
    return { ok: true };
  };

  const handleSendFriendRequest = (toAccount: RegisteredAccount) => {
    if (!activeAccount) return;
    if (isSupabaseConfigured) {
      void sendCloudFriendRequest(activeAccount, toAccount, friendRequests, lang).then((res) => {
        if (!res.ok) {
          showToast(res.error, 'orange');
          return;
        }
        refreshSocialState();
        showToast(
          res.autoAccepted
            ? tr(
                `Hai bạn đã tự động trở thành bạn bè (${toAccount.profile.fullName})!`,
                `You are now connected with ${toAccount.profile.fullName}!`
              )
            : tr(
                `Đã gửi lời mời kết bạn đến ${toAccount.profile.studentId} - ${toAccount.profile.fullName}.`,
                `Friend request sent to ${toAccount.profile.studentId} - ${toAccount.profile.fullName}.`
              )
        );
      });
      return;
    }

    const res = sendFriendRequest(activeAccount, toAccount, lang);
    if (!res.ok) {
      showToast(res.error, 'orange');
      return;
    }
    setFriendRequests(res.requests);
    showToast(
      res.autoAccepted
        ? tr(
            `Hai bạn đã tự động trở thành bạn bè (${toAccount.profile.fullName})!`,
            `You are now connected with ${toAccount.profile.fullName}!`
          )
        : tr(
            `Đã gửi lời mời kết bạn đến ${toAccount.profile.studentId} - ${toAccount.profile.fullName}.`,
            `Friend request sent to ${toAccount.profile.studentId} - ${toAccount.profile.fullName}.`
          )
    );
  };

  const handleRespondFriendRequest = (requestId: string, decision: 'accepted' | 'declined') => {
    if (isSupabaseConfigured) {
      void respondCloudFriendRequest(requestId, decision).then(() => refreshSocialState());
      showToast(
        decision === 'accepted'
          ? tr(
              'Đã chấp nhận kết bạn! Hai bạn có thể chia sẻ tài liệu và bài test cho nhau.',
              'Friend request accepted! You can now share materials and quizzes with each other.'
            )
          : tr('Đã từ chối lời mời kết bạn.', 'Friend request declined.')
      );
      return;
    }
    const next = respondFriendRequest(requestId, decision);
    setFriendRequests(next);
    showToast(
      decision === 'accepted'
        ? tr(
            'Đã chấp nhận kết bạn! Hai bạn có thể chia sẻ tài liệu và bài test cho nhau.',
            'Friend request accepted! You can now share materials and quizzes with each other.'
          )
        : tr('Đã từ chối lời mời kết bạn.', 'Friend request declined.')
    );
  };

  const handleRemoveFriendOrRequest = (requestId: string) => {
    if (isSupabaseConfigured) {
      void removeCloudFriendRequest(requestId).then(() => refreshSocialState());
      showToast(tr('Đã cập nhật danh sách bạn bè và lời mời.', 'Friends and requests list updated.'));
      return;
    }
    const next = removeFriendOrRequest(requestId);
    setFriendRequests(next);
    showToast(tr('Đã cập nhật danh sách bạn bè và lời mời.', 'Friends and requests list updated.'));
  };

  const openShareMaterial = (mat: CourseMaterial, course: Course) => {
    const { Material_ID: _mid, Course_ID: _cid, Created_At: _cat, Is_Completed: _done, ...rest } = mat;
    const topicLabel = !mat.Topic_Name || mat.Topic_Name === 'Chung' ? tr('Chung', 'General') : mat.Topic_Name;
    setShareDraft({
      kind: 'material',
      title: mat.Title,
      subtitle: `${formatCourseDisplayName(course)} · ${tr('Mục', 'Section')} ${topicLabel}`,
      courseCodeHint: course.Course_Code,
      courseNameHint: course.Course_Name,
      material: rest,
    });
  };

  const openShareQuiz = (qz: Quiz) => {
    const course = data.courses.find((c) => c.Course_ID === qz.Course_ID);
    const {
      Quiz_ID: _qid,
      Course_ID: _cid,
      Created_At: _cat,
      Target_Grade_Item_ID: _tgid,
      Is_Done: _done,
      ...quizRest
    } = qz;
    const questions = (data.quizQuestions || [])
      .filter((qq) => qq.Quiz_ID === qz.Quiz_ID)
      .sort((a, b) => a.Order_Index - b.Order_Index)
      .map(({ Question_ID: _qsid, Quiz_ID: _qqid, ...qRest }) => qRest);

    setShareDraft({
      kind: 'quiz',
      title: qz.Title,
      subtitle: `${course ? formatCourseDisplayName(course) : tr('Bài kiểm tra', 'Online Exam')} · ${questions.length} ${tr('câu hỏi', 'questions')}`,
      courseCodeHint: course?.Course_Code,
      courseNameHint: course?.Course_Name,
      quiz: quizRest,
      quizQuestions: questions,
    });
  };

  const openShareCourse = (course: Course) => {
    const topics = (data.courseTopics || [])
      .filter((t) => t.Course_ID === course.Course_ID)
      .sort((a, b) => a.Order_Index - b.Order_Index)
      .map(({ Title, Order_Index }) => ({ Title, Order_Index }));
    const materials = (data.courseMaterials || [])
      .filter((m) => m.Course_ID === course.Course_ID)
      .map(({ Material_ID: _mid, Course_ID: _cid, Created_At: _cat, Is_Completed: _done, ...rest }) => rest);
    const quizzesBundle = (data.quizzes || [])
      .filter((q) => q.Course_ID === course.Course_ID)
      .map((qz) => {
        const {
          Quiz_ID: _qid,
          Course_ID: _cid,
          Created_At: _cat,
          Target_Grade_Item_ID: _tgid,
          Is_Done: _done,
          ...qRest
        } = qz;
        const questions = (data.quizQuestions || [])
          .filter((qq) => qq.Quiz_ID === qz.Quiz_ID)
          .sort((a, b) => a.Order_Index - b.Order_Index)
          .map(({ Question_ID: _qsid, Quiz_ID: _qqid, ...qqRest }) => qqRest);
        return { quiz: qRest, questions };
      });

    const bundle: SharedCourseBundle = {
      courseCode: course.Course_Code,
      courseName: course.Course_Name,
      credits: course.Credits,
      topics,
      materials,
      quizzes: quizzesBundle,
    };

    setShareDraft({
      kind: 'course',
      title: formatCourseDisplayName(course),
      subtitle: `${topics.length} ${tr('chủ đề', 'topics')} · ${materials.length} ${tr('tài liệu', 'materials')} · ${quizzesBundle.length} ${tr('bài kiểm tra', 'exams')}`,
      courseCodeHint: course.Course_Code,
      courseNameHint: course.Course_Name,
      courseBundle: bundle,
    });
  };

  const handleSendShareToFriends = (friendAccounts: RegisteredAccount[], message: string) => {
    if (!activeAccount || !shareDraft || friendAccounts.length === 0) return;
    const title = shareDraft.title;
    if (isSupabaseConfigured) {
      void createCloudShares({
        fromAccount: activeAccount,
        toAccounts: friendAccounts,
        kind: shareDraft.kind,
        title: shareDraft.title,
        subtitle: shareDraft.subtitle,
        message,
        courseCodeHint: shareDraft.courseCodeHint,
        courseNameHint: shareDraft.courseNameHint,
        material: shareDraft.material,
        quiz: shareDraft.quiz,
        quizQuestions: shareDraft.quizQuestions,
        courseBundle: shareDraft.courseBundle,
      }).then(() => refreshSocialState());
      setShareDraft(null);
      showToast(
        tr(
          `Đã gửi "${title}" đến ${friendAccounts.length} bạn bè.`,
          `Sent "${title}" to ${friendAccounts.length} friend(s).`
        )
      );
      return;
    }

    const nextShares = createShareToFriends({
      fromAccount: activeAccount,
      toAccounts: friendAccounts,
      kind: shareDraft.kind,
      title: shareDraft.title,
      subtitle: shareDraft.subtitle,
      message,
      courseCodeHint: shareDraft.courseCodeHint,
      courseNameHint: shareDraft.courseNameHint,
      material: shareDraft.material,
      quiz: shareDraft.quiz,
      quizQuestions: shareDraft.quizQuestions,
      courseBundle: shareDraft.courseBundle,
    });
    setSharedItems(nextShares);
    setShareDraft(null);
    showToast(
      tr(
        `Đã gửi "${title}" đến ${friendAccounts.length} bạn bè.`,
        `Sent "${title}" to ${friendAccounts.length} friend(s).`
      )
    );
  };

  const handleImportSharedItem = (
    payload: PortableSharePayload,
    dest: ImportShareDestination,
    shareIdToMark?: string
  ) => {
    const nowIso = new Date().toISOString();
    let createdOrTargetCourseId = dest.courseId || '';
    let createdCourseName = '';

    setData((prev) => {
      let nextSemesters = [...prev.semesters];
      let nextCourses = [...prev.courses];
      let nextTopics = [...(prev.courseTopics || [])];
      let nextMaterials = [...(prev.courseMaterials || [])];
      let nextQuizzes = [...(prev.quizzes || [])];
      let nextQuestions = [...(prev.quizQuestions || [])];

      if (dest.mode === 'new_course' || !createdOrTargetCourseId) {
        let semId = nextSemesters[0]?.Semester_ID;
        if (!semId) {
          semId = uid('SEM');
          nextSemesters.push({
            Semester_ID: semId,
            Semester_Name: tr('Học kỳ hiện tại', 'Current Semester'),
            Academic_Year: String(new Date().getFullYear()),
            Target_GPA_10: 8.5,
            Target_GPA_4: 3.6,
            Status: 'Active',
            Note: '',
          });
        }
        const newCid = uid('CRS');
        const cCode =
          dest.newCourseCode?.trim() ||
          payload.courseCodeHint ||
          payload.courseBundle?.courseCode ||
          'SHARED';
        const cName =
          dest.newCourseName?.trim() ||
          payload.courseNameHint ||
          payload.courseBundle?.courseName ||
          payload.title;
        createdOrTargetCourseId = newCid;
        createdCourseName = `${cCode} - ${cName}`;
        nextCourses.push({
          Course_ID: newCid,
          Semester_ID: semId,
          Course_Code: cCode,
          Course_Name: cName,
          Credits: payload.courseBundle?.credits || 3,
          Lecturer_ID: '',
          Progress_Weight: 50,
          Progress_Weight_Mode: 'inner_pct',
          Final_Weight: 50,
          Final_Exam_Score: null,
          Target_Score_10: 8.5,
          Exclude_GPA: false,
          Status: 'Active',
          Resource_Link: '',
          Retake_Of_ID: '',
          Progress_Equal_Mode: false,
          Exam_Date: '',
          Exam_Time: '',
          Exam_Room: '',
          Exam_Duration_Min: 60,
          Exam_Format: 'Trắc nghiệm',
        });
      }

      const targetSection = (dest.sectionName || 'Chung').trim() || 'Chung';

      const ensureTopicExists = (topicTitle: string, orderHint?: number) => {
        const clean = topicTitle.trim();
        if (!clean || clean === 'Chung') return;
        const exists = nextTopics.some(
          (t) =>
            t.Course_ID === createdOrTargetCourseId &&
            t.Title.trim().toLowerCase() === clean.toLowerCase()
        );
        if (!exists) {
          const count = nextTopics.filter((t) => t.Course_ID === createdOrTargetCourseId).length;
          nextTopics.push({
            Topic_ID: uid('TOP'),
            Course_ID: createdOrTargetCourseId,
            Title: clean,
            Order_Index: orderHint ?? count + 1,
          });
        }
      };

      if (payload.kind === 'material' && payload.material) {
        ensureTopicExists(targetSection);
        const secOrder =
          nextMaterials.filter(
            (m) =>
              m.Course_ID === createdOrTargetCourseId &&
              (m.Topic_Name || 'Chung').trim() === targetSection
          ).length +
          nextQuizzes.filter(
            (q) =>
              q.Course_ID === createdOrTargetCourseId &&
              (q.Section_Name || 'Chung').trim() === targetSection
          ).length +
          1;
        nextMaterials.push({
          ...payload.material,
          Material_ID: uid('MAT'),
          Course_ID: createdOrTargetCourseId,
          Topic_Name: targetSection,
          Order_Index: secOrder,
          Is_Completed: false,
          Created_At: nowIso,
        });
      } else if (payload.kind === 'quiz' && payload.quiz) {
        ensureTopicExists(targetSection);
        const newQid = uid('QUZ');
        const secOrder =
          nextMaterials.filter(
            (m) =>
              m.Course_ID === createdOrTargetCourseId &&
              (m.Topic_Name || 'Chung').trim() === targetSection
          ).length +
          nextQuizzes.filter(
            (q) =>
              q.Course_ID === createdOrTargetCourseId &&
              (q.Section_Name || 'Chung').trim() === targetSection
          ).length +
          1;
        nextQuizzes.push({
          ...payload.quiz,
          Quiz_ID: newQid,
          Course_ID: createdOrTargetCourseId,
          Section_Name: targetSection,
          Order_Index: secOrder,
          Target_Grade_Item_ID: undefined,
          Is_Done: false,
          Created_At: nowIso,
        });
        (payload.quizQuestions || []).forEach((qq, idx) => {
          nextQuestions.push({
            ...qq,
            Question_ID: uid('QST'),
            Quiz_ID: newQid,
            Order_Index: qq.Order_Index || idx + 1,
          });
        });
      } else if (payload.kind === 'course' && payload.courseBundle) {
        (payload.courseBundle.topics || []).forEach((t, idx) => {
          ensureTopicExists(t.Title, t.Order_Index || idx + 1);
        });
        (payload.courseBundle.materials || []).forEach((m, idx) => {
          const sec = (m.Topic_Name || 'Chung').trim() || 'Chung';
          ensureTopicExists(sec);
          nextMaterials.push({
            ...m,
            Material_ID: uid('MAT'),
            Course_ID: createdOrTargetCourseId,
            Topic_Name: sec,
            Order_Index: m.Order_Index || idx + 1,
            Is_Completed: false,
            Created_At: nowIso,
          });
        });
        (payload.courseBundle.quizzes || []).forEach((entry, qIdx) => {
          const sec = (entry.quiz.Section_Name || 'Chung').trim() || 'Chung';
          ensureTopicExists(sec);
          const newQid = uid('QUZ');
          nextQuizzes.push({
            ...entry.quiz,
            Quiz_ID: newQid,
            Course_ID: createdOrTargetCourseId,
            Section_Name: sec,
            Order_Index: entry.quiz.Order_Index || qIdx + 1,
            Target_Grade_Item_ID: undefined,
            Is_Done: false,
            Created_At: nowIso,
          });
          (entry.questions || []).forEach((qq, qqIdx) => {
            nextQuestions.push({
              ...qq,
              Question_ID: uid('QST'),
              Quiz_ID: newQid,
              Order_Index: qq.Order_Index || qqIdx + 1,
            });
          });
        });
      }

      return {
        ...prev,
        semesters: nextSemesters,
        courses: nextCourses,
        courseTopics: nextTopics,
        courseMaterials: nextMaterials,
        quizzes: nextQuizzes,
        quizQuestions: nextQuestions,
      };
    });

    if (shareIdToMark) {
      if (isSupabaseConfigured) {
        void markCloudShareImported(shareIdToMark).then(() => refreshSocialState());
      } else {
        setSharedItems(markShareImported(shareIdToMark));
      }
    }

    showToast(
      createdCourseName
        ? tr(
            `Đã tạo học phần "${createdCourseName}" và nhập nội dung chia sẻ!`,
            `Created course "${createdCourseName}" and imported shared content!`
          )
        : tr(
            `Đã lưu "${payload.title}" vào học phần của bạn!`,
            `Saved "${payload.title}" to your course!`
          )
    );
  };

  const handleDeleteShareRecord = (shareId: string) => {
    if (isSupabaseConfigured) {
      void deleteCloudShare(shareId).then(() => refreshSocialState());
      showToast(tr('Đã xóa mục khỏi hộp thư chia sẻ.', 'Removed item from share inbox.'));
      return;
    }
    setSharedItems(deleteShareRecord(shareId));
    showToast(tr('Đã xóa mục khỏi hộp thư chia sẻ.', 'Removed item from share inbox.'));
  };

  // Semester CRUD
  const handleSaveSemester = (payload: Omit<Semester, 'Semester_ID'>, existingId?: string) => {
    setData((prev) => {
      if (existingId) {
        return {
          ...prev,
          semesters: prev.semesters.map((s) =>
            s.Semester_ID === existingId ? { ...payload, Semester_ID: existingId } : s
          ),
        };
      }
      return {
        ...prev,
        semesters: [...prev.semesters, { ...payload, Semester_ID: uid('SEM') }],
      };
    });
    setSemesterModal({ open: false, editing: null });
    showToast(
      existingId
        ? tr('Đã cập nhật học kỳ.', 'Semester updated.')
        : tr('Đã thêm học kỳ mới.', 'New semester added.')
    );
  };

  const handleDeleteSemester = (semId: string) => {
    const sem = data.semesters.find((s) => s.Semester_ID === semId);
    setConfirmState({
      open: true,
      title: tr('Xóa học kỳ', 'Delete semester'),
      message: tr(
        `Bạn có chắc muốn xóa "${sem?.Semester_Name ?? 'học kỳ này'}" cùng toàn bộ học phần, cột điểm và đề thi bên trong?`,
        `Are you sure you want to delete "${sem?.Semester_Name ?? 'this semester'}" along with all its courses, grade items, and quizzes?`
      ),
      onConfirm: () => {
        setData((prev) => {
          const removedCourses = new Set(prev.courses.filter((c) => c.Semester_ID === semId).map((c) => c.Course_ID));
          const removedQuizzes = new Set(
            (prev.quizzes || []).filter((q) => removedCourses.has(q.Course_ID)).map((q) => q.Quiz_ID)
          );
          return {
            ...prev,
            semesters: prev.semesters.filter((s) => s.Semester_ID !== semId),
            courses: prev.courses.filter((c) => c.Semester_ID !== semId),
            gradeGroups: (prev.gradeGroups || []).filter((g) => !removedCourses.has(g.Course_ID)),
            gradeItems: prev.gradeItems.filter((it) => !removedCourses.has(it.Course_ID)),
            studyPlans: prev.studyPlans.filter((p) => !removedCourses.has(p.Course_ID)),
            quizzes: (prev.quizzes || []).filter((q) => !removedCourses.has(q.Course_ID)),
            quizQuestions: (prev.quizQuestions || []).filter((qq) => !removedQuizzes.has(qq.Quiz_ID)),
            quizAttempts: (prev.quizAttempts || []).filter((att) => !removedQuizzes.has(att.Quiz_ID)),
            courseTopics: (prev.courseTopics || []).filter((t) => !removedCourses.has(t.Course_ID)),
            courseMaterials: (prev.courseMaterials || []).filter((m) => !removedCourses.has(m.Course_ID)),
          };
        });
        if (selectedSemesterId === semId) setSelectedSemesterId('ALL');
        setConfirmState(null);
        showToast(tr('Đã xóa học kỳ.', 'Semester deleted.'));
      },
    });
  };

  // Course CRUD
  const openAddCourse = () => {
    openCourseStudio('create_course');
  };

  const handleCreateSemesterFromStudio = (payload: Omit<Semester, 'Semester_ID'>): string => {
    const newId = uid('SEM');
    setData((prev) => ({
      ...prev,
      semesters: [...prev.semesters, { ...payload, Semester_ID: newId }],
    }));
    showToast(tr('Đã thêm học kỳ mới.', 'New semester added.'));
    return newId;
  };

  const handleCreateCourseFromStudio = (payload: Omit<Course, 'Course_ID'>): string => {
    const newCourseId = uid('CRS');
    const isCoursePct = payload.Progress_Weight_Mode === 'course_pct';
    const w1 = isCoursePct ? Math.round(payload.Progress_Weight * 0.4 * 10) / 10 : 40;
    const w2 = isCoursePct ? Math.round((payload.Progress_Weight - w1) * 10) / 10 : 60;
    setData((prev) => ({
      ...prev,
      courses: [...prev.courses, { ...payload, Course_ID: newCourseId }],
      gradeItems: [
        ...prev.gradeItems,
        {
          Item_ID: uid('ITM'),
          Course_ID: newCourseId,
          Item_Name: tr('Chuyên cần, Bài tập', 'Attendance and Assignments'),
          Category: 'Chuyên cần',
          Sub_Weight: w1,
          Score: null,
          Deadline_Date: '',
          Note: '',
        },
        {
          Item_ID: uid('ITM'),
          Course_ID: newCourseId,
          Item_Name: tr('Kiểm tra giữa kỳ', 'Midterm Exam'),
          Category: 'Giữa kỳ',
          Sub_Weight: w2,
          Score: null,
          Deadline_Date: '',
          Note: '',
        },
      ],
    }));
    showToast(tr('Đã tạo khóa học mới.', 'New course created.'));
    return newCourseId;
  };

  const handleSaveCourse = (payload: Omit<Course, 'Course_ID'>, existingId?: string) => {
    if (existingId) {
      setData((prev) => ({
        ...prev,
        courses: prev.courses.map((c) =>
          c.Course_ID === existingId ? { ...c, ...payload, Course_ID: existingId } : c
        ),
      }));
      showToast(tr('Đã cập nhật học phần.', 'Course updated.'));
    } else {
      const newCourseId = uid('CRS');
      const isCoursePct = payload.Progress_Weight_Mode === 'course_pct';
      const w1 = isCoursePct ? Math.round(payload.Progress_Weight * 0.4 * 10) / 10 : 40;
      const w2 = isCoursePct ? Math.round((payload.Progress_Weight - w1) * 10) / 10 : 60;
      setData((prev) => ({
        ...prev,
        courses: [...prev.courses, { ...payload, Course_ID: newCourseId }],
        gradeItems: [
          ...prev.gradeItems,
          {
            Item_ID: uid('ITM'),
            Course_ID: newCourseId,
            Item_Name: tr('Chuyên cần, Bài tập', 'Attendance and Assignments'),
            Category: 'Chuyên cần',
            Sub_Weight: w1,
            Score: null,
            Deadline_Date: '',
            Note: '',
          },
          {
            Item_ID: uid('ITM'),
            Course_ID: newCourseId,
            Item_Name: tr('Kiểm tra giữa kỳ', 'Midterm Exam'),
            Category: 'Giữa kỳ',
            Sub_Weight: w2,
            Score: null,
            Deadline_Date: '',
            Note: '',
          },
        ],
      }));
      showToast(tr('Đã thêm học phần mới.', 'New course added.'));
    }
  };

  const handleUpdateCourse = (courseId: string, patch: Partial<Course>) => {
    setData((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => (c.Course_ID === courseId ? { ...c, ...patch } : c)),
    }));
  };

  const handleDeleteCourse = (courseId: string) => {
    const c = data.courses.find((x) => x.Course_ID === courseId);
    setConfirmState({
      open: true,
      title: tr('Xóa học phần', 'Delete course'),
      message: tr(
        `Xóa môn "${formatCourseDisplayName(c)}" cùng toàn bộ cột điểm và đề thi liên quan?`,
        `Delete "${formatCourseDisplayName(c)}" along with all its grade items and quizzes?`
      ),
      onConfirm: () => {
        setData((prev) => {
          const removedQuizzes = new Set(
            (prev.quizzes || []).filter((q) => q.Course_ID === courseId).map((q) => q.Quiz_ID)
          );
          return {
            ...prev,
            courses: prev.courses.filter((x) => x.Course_ID !== courseId),
            gradeGroups: (prev.gradeGroups || []).filter((g) => g.Course_ID !== courseId),
            gradeItems: prev.gradeItems.filter((it) => it.Course_ID !== courseId),
            studyPlans: prev.studyPlans.filter((p) => p.Course_ID !== courseId),
            quizzes: (prev.quizzes || []).filter((q) => q.Course_ID !== courseId),
            quizQuestions: (prev.quizQuestions || []).filter((qq) => !removedQuizzes.has(qq.Quiz_ID)),
            quizAttempts: (prev.quizAttempts || []).filter((att) => !removedQuizzes.has(att.Quiz_ID)),
            courseTopics: (prev.courseTopics || []).filter((t) => t.Course_ID !== courseId),
            courseMaterials: (prev.courseMaterials || []).filter((m) => m.Course_ID !== courseId),
          };
        });
        if (selectedCourseId === courseId) {
          setSelectedCourseId(null);
          setView('courses');
        }
        setConfirmState(null);
        showToast(tr('Đã xóa học phần.', 'Course deleted.'));
      },
    });
  };

  // Quiz CRUD
  const openQuizEditorPage = (
    editing: Quiz | null,
    prefillCourseId?: string,
    prefillSectionName?: string
  ) => {
    if (!editing && data.courses.length === 0) {
      showToast(
        tr('Vui lòng thêm ít nhất 1 học phần trước khi tạo đề thi.', 'Please add at least 1 course before creating a quiz.'),
        'orange'
      );
      openAddCourse();
      return;
    }
    const returnView: PortalView = view === 'quizEditor' ? quizEditorState.returnView : view;
    const returnCourseId = view === 'quizEditor' ? quizEditorState.returnCourseId : selectedCourseId;
    setQuizEditorState({
      editing,
      prefillCourseId: prefillCourseId ?? editing?.Course_ID,
      prefillSectionName: prefillSectionName ?? editing?.Section_Name,
      returnView,
      returnCourseId,
    });
    navigate('quizEditor');
  };

  const closeQuizEditorPage = () => {
    const targetView = quizEditorState.returnView === 'quizEditor' ? 'quiz' : quizEditorState.returnView;
    if (targetView === 'courseDetail' && quizEditorState.returnCourseId) {
      navigate('courseDetail', quizEditorState.returnCourseId, { courseSubView });
    } else {
      navigate(targetView);
    }
  };

  const handleSaveQuiz = (
    quizPayload: Omit<Quiz, 'Quiz_ID' | 'Created_At'>,
    questionsPayload: Omit<QuizQuestion, 'Quiz_ID'>[],
    existingQuizId?: string
  ) => {
    const targetQuizId = existingQuizId || uid('QUZ');
    const existingQuiz = existingQuizId
      ? (data.quizzes || []).find((q) => q.Quiz_ID === existingQuizId)
      : undefined;
    const createdAt = existingQuiz?.Created_At || new Date().toISOString();

    const targetSec = (quizPayload.Section_Name || 'Chung').trim();
    const secMatCount = (data.courseMaterials || []).filter(
      (m) => m.Course_ID === quizPayload.Course_ID && (m.Topic_Name || 'Chung').trim() === targetSec
    ).length;
    const secQuizCount = (data.quizzes || []).filter(
      (q) => q.Course_ID === quizPayload.Course_ID && (q.Section_Name || 'Chung').trim() === targetSec
    ).length;

    const savedQuiz: Quiz = {
      ...quizPayload,
      Order_Index: existingQuiz?.Order_Index ?? quizPayload.Order_Index ?? secMatCount + secQuizCount + 1,
      Quiz_ID: targetQuizId,
      Created_At: createdAt,
    };

    const savedQuestions: QuizQuestion[] = questionsPayload.map((q, idx) => ({
      ...q,
      Quiz_ID: targetQuizId,
      Order_Index: idx + 1,
    }));

    setData((prev) => {
      const prevQuizzes = prev.quizzes || [];
      const prevQuestions = prev.quizQuestions || [];
      const nextQuizzes = existingQuizId
        ? prevQuizzes.map((q) => (q.Quiz_ID === existingQuizId ? savedQuiz : q))
        : [...prevQuizzes, savedQuiz];
      const nextQuestions = [
        ...prevQuestions.filter((qq) => qq.Quiz_ID !== targetQuizId),
        ...savedQuestions,
      ];
      return {
        ...prev,
        quizzes: nextQuizzes,
        quizQuestions: nextQuestions,
      };
    });

    showToast(
      existingQuizId
        ? tr(
            `Đã cập nhật đề thi "${savedQuiz.Title}" (${savedQuestions.length} câu).`,
            `Updated quiz "${savedQuiz.Title}" (${savedQuestions.length} questions).`
          )
        : tr(
            `Đã tạo đề thi "${savedQuiz.Title}" với ${savedQuestions.length} câu hỏi.`,
            `Created quiz "${savedQuiz.Title}" with ${savedQuestions.length} questions.`
          )
    );
    if (!existingQuizId && quizEditorState.returnView !== 'courseDetail') {
      openQuizById(targetQuizId);
    } else {
      closeQuizEditorPage();
    }
  };

  const handleDeleteQuiz = (quizId: string) => {
    const qz = (data.quizzes || []).find((q) => q.Quiz_ID === quizId);
    setConfirmState({
      open: true,
      title: tr('Xóa bài kiểm tra', 'Delete exam'),
      message: tr(
        `Xóa đề "${qz?.Title ?? 'này'}" cùng toàn bộ câu hỏi và lịch sử lượt làm bài?`,
        `Delete exam "${qz?.Title ?? 'this exam'}" along with all questions and attempt history?`
      ),
      onConfirm: () => {
        setData((prev) => ({
          ...prev,
          quizzes: (prev.quizzes || []).filter((q) => q.Quiz_ID !== quizId),
          quizQuestions: (prev.quizQuestions || []).filter((qq) => qq.Quiz_ID !== quizId),
          quizAttempts: (prev.quizAttempts || []).filter((att) => att.Quiz_ID !== quizId),
        }));
        if (selectedQuizId === quizId) {
          setSelectedQuizId(null);
        }
        setConfirmState(null);
        showToast(tr('Đã xóa bài kiểm tra.', 'Exam deleted.'));
      },
    });
  };

  const handleSaveQuizAttempt = (attempt: QuizAttempt) => {
    setData((prev) => {
      const existing = prev.quizAttempts || [];
      const exists = existing.some((a) => a.Attempt_ID === attempt.Attempt_ID);
      const nextAttempts = exists
        ? existing.map((a) => (a.Attempt_ID === attempt.Attempt_ID ? attempt : a))
        : [...existing, attempt];
      return {
        ...prev,
        quizAttempts: nextAttempts,
      };
    });
  };

  const handleSyncQuizScoreToCourse = (courseId: string, targetId: string, score10: number) => {
    const clamped = Math.min(10, Math.max(0, Math.round(score10 * 100) / 100));
    if (targetId === '__FINAL__') {
      setData((prev) => ({
        ...prev,
        courses: prev.courses.map((c) =>
          c.Course_ID === courseId ? { ...c, Final_Exam_Score: clamped } : c
        ),
      }));
      showToast(
        tr(
          `Đã cập nhật điểm Thi cuối kỳ (${clamped.toFixed(2)}/10).`,
          `Updated Final Exam score (${clamped.toFixed(2)}/10).`
        )
      );
      return;
    }

    const item = data.gradeItems.find((it) => it.Item_ID === targetId && it.Course_ID === courseId);
    if (!item) {
      showToast(
        tr('Không tìm thấy cột điểm đích để đồng bộ.', 'Target grade item not found for syncing.'),
        'danger'
      );
      return;
    }
    setData((prev) => ({
      ...prev,
      gradeItems: prev.gradeItems.map((it) =>
        it.Item_ID === targetId ? { ...it, Score: clamped } : it
      ),
    }));
    showToast(
      tr(
        `Đã đồng bộ ${clamped.toFixed(2)}/10 vào cột "${item.Item_Name}".`,
        `Synced ${clamped.toFixed(2)}/10 to "${item.Item_Name}".`
      )
    );
  };

  const handleToggleQuizDone = (quizId: string) => {
    setData((prev) => ({
      ...prev,
      quizzes: (prev.quizzes || []).map((q) =>
        q.Quiz_ID === quizId ? { ...q, Is_Done: !q.Is_Done } : q
      ),
    }));
  };

  // Course LMS Topics & Materials CRUD
  const handleSaveTopic = (courseId: string, title: string, existingTopicId?: string) => {
    const cleanTitle = title.trim();
    if (!cleanTitle) return;
    setData((prev) => {
      const existingTopics = prev.courseTopics || [];
      if (existingTopicId) {
        const oldTopic = existingTopics.find((t) => t.Topic_ID === existingTopicId);
        const oldTitle = oldTopic?.Title;
        return {
          ...prev,
          courseTopics: existingTopics.map((t) =>
            t.Topic_ID === existingTopicId ? { ...t, Title: cleanTitle } : t
          ),
          courseMaterials: oldTitle
            ? (prev.courseMaterials || []).map((m) =>
                m.Course_ID === courseId && m.Topic_Name === oldTitle
                  ? { ...m, Topic_Name: cleanTitle }
                  : m
              )
            : prev.courseMaterials || [],
          quizzes: oldTitle
            ? (prev.quizzes || []).map((q) =>
                q.Course_ID === courseId && q.Section_Name === oldTitle
                  ? { ...q, Section_Name: cleanTitle }
                  : q
              )
            : prev.quizzes || [],
        };
      }
      const nextOrder =
        existingTopics.filter((t) => t.Course_ID === courseId).length + 1;
      const created: CourseTopic = {
        Topic_ID: uid('TOP'),
        Course_ID: courseId,
        Title: cleanTitle,
        Order_Index: nextOrder,
      };
      return {
        ...prev,
        courseTopics: [...existingTopics, created],
      };
    });
    showToast(
      existingTopicId
        ? tr('Đã đổi tên chủ đề.', 'Topic renamed.')
        : tr('Đã thêm chủ đề mới.', 'New topic added.')
    );
  };

  const handleDeleteTopic = (topicId: string) => {
    const top = (data.courseTopics || []).find((t) => t.Topic_ID === topicId);
    if (!top) return;
    setConfirmState({
      open: true,
      title: tr('Xóa chủ đề', 'Delete topic'),
      message: tr(
        `Xóa chủ đề "${top.Title}"? Các tài liệu và bài thi bên trong sẽ được chuyển về mục Chung.`,
        `Delete topic "${top.Title}"? Materials and quizzes inside will be moved to General.`
      ),
      onConfirm: () => {
        setData((prev) => ({
          ...prev,
          courseTopics: (prev.courseTopics || []).filter((t) => t.Topic_ID !== topicId),
          courseMaterials: (prev.courseMaterials || []).map((m) =>
            m.Course_ID === top.Course_ID && m.Topic_Name === top.Title
              ? { ...m, Topic_Name: 'Chung' }
              : m
          ),
          quizzes: (prev.quizzes || []).map((q) =>
            q.Course_ID === top.Course_ID && q.Section_Name === top.Title
              ? { ...q, Section_Name: 'Chung' }
              : q
          ),
        }));
        setConfirmState(null);
        showToast(tr('Đã xóa chủ đề.', 'Topic deleted.'));
      },
    });
  };

  const handleSaveMaterial = (
    payload: Omit<CourseMaterial, 'Material_ID' | 'Created_At'>,
    existingMaterialId?: string
  ) => {
    setData((prev) => {
      const existing = prev.courseMaterials || [];
      if (existingMaterialId) {
        return {
          ...prev,
          courseMaterials: existing.map((m) =>
            m.Material_ID === existingMaterialId
              ? { ...payload, Material_ID: existingMaterialId, Created_At: m.Created_At }
              : m
          ),
        };
      }
      const targetSec = (payload.Topic_Name || 'Chung').trim();
      const secMatCount = existing.filter(
        (m) => m.Course_ID === payload.Course_ID && (m.Topic_Name || 'Chung').trim() === targetSec
      ).length;
      const secQuizCount = (prev.quizzes || []).filter(
        (q) => q.Course_ID === payload.Course_ID && (q.Section_Name || 'Chung').trim() === targetSec
      ).length;
      const created: CourseMaterial = {
        ...payload,
        Order_Index: secMatCount + secQuizCount + 1,
        Material_ID: uid('MAT'),
        Created_At: new Date().toISOString(),
      };
      return {
        ...prev,
        courseMaterials: [...existing, created],
      };
    });
    showToast(
      existingMaterialId
        ? tr('Đã cập nhật tài liệu.', 'Document updated.')
        : tr('Đã thêm tài liệu mới.', 'New document added.')
    );
  };

  const handleReorderCourseTopics = (courseId: string, orderedSectionNames: string[]) => {
    setData((prev) => {
      const existingTopics = prev.courseTopics || [];
      const otherTopics = existingTopics.filter((t) => t.Course_ID !== courseId);
      const topicByTitle = new Map<string, CourseTopic>();
      existingTopics
        .filter((t) => t.Course_ID === courseId)
        .forEach((t) => topicByTitle.set(t.Title.trim(), t));

      const nextCourseTopics: CourseTopic[] = orderedSectionNames
        .filter((name) => name && name !== 'Chung')
        .map((name, idx) => {
          const existing = topicByTitle.get(name);
          if (existing) return { ...existing, Order_Index: idx + 1 };
          return {
            Topic_ID: uid('TOP'),
            Course_ID: courseId,
            Title: name,
            Order_Index: idx + 1,
          };
        });

      return {
        ...prev,
        courseTopics: [...otherTopics, ...nextCourseTopics],
      };
    });
  };

  const handleMoveCourseActivity = (
    courseId: string,
    itemKind: 'material' | 'quiz',
    itemId: string,
    targetSectionName: string,
    targetItemKey?: string,
    position: 'before' | 'after' = 'before'
  ) => {
    const draggedKey = `${itemKind === 'material' ? 'mat' : 'quiz'}:${itemId}`;
    if (targetItemKey && draggedKey === targetItemKey) return;

    setData((prev) => {
      const allMats = prev.courseMaterials || [];
      const allQuizzes = prev.quizzes || [];

      const draggedMat = itemKind === 'material' ? allMats.find((m) => m.Material_ID === itemId) : undefined;
      const draggedQuiz = itemKind === 'quiz' ? allQuizzes.find((q) => q.Quiz_ID === itemId) : undefined;
      if (!draggedMat && !draggedQuiz) return prev;

      const buildSectionList = (secName: string) => {
        type Entry = {
          kind: 'material' | 'quiz';
          id: string;
          key: string;
          isPinned: boolean;
          order?: number;
          createdAt: string;
        };
        const mats: Entry[] = allMats
          .filter((m) => m.Course_ID === courseId && (m.Topic_Name || 'Chung').trim() === secName)
          .map((m) => ({
            kind: 'material',
            id: m.Material_ID,
            key: `mat:${m.Material_ID}`,
            isPinned: Boolean(m.Is_Pinned),
            order: typeof m.Order_Index === 'number' && Number.isFinite(m.Order_Index) ? m.Order_Index : undefined,
            createdAt: m.Created_At || '',
          }));
        const qzs: Entry[] = allQuizzes
          .filter((q) => q.Course_ID === courseId && (q.Section_Name || 'Chung').trim() === secName)
          .map((q) => ({
            kind: 'quiz',
            id: q.Quiz_ID,
            key: `quiz:${q.Quiz_ID}`,
            isPinned: false,
            order: typeof q.Order_Index === 'number' && Number.isFinite(q.Order_Index) ? q.Order_Index : undefined,
            createdAt: q.Created_At || '',
          }));
        const combined = [...mats, ...qzs];
        const seen = new Set<number>();
        let distinct = true;
        for (const e of combined) {
          if (e.order === undefined || seen.has(e.order)) {
            distinct = false;
            break;
          }
          seen.add(e.order);
        }
        return combined.sort((a, b) => {
          if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
          if (distinct) return (a.order as number) - (b.order as number);
          const cmp = a.createdAt.localeCompare(b.createdAt);
          if (cmp !== 0) return cmp;
          return (a.order ?? 999999) - (b.order ?? 999999);
        });
      };

      const cleanTargetSec = targetSectionName.trim() || 'Chung';
      const targetList = buildSectionList(cleanTargetSec).filter((e) => e.key !== draggedKey);

      const movedEntry = {
        kind: itemKind,
        id: itemId,
        key: draggedKey,
        isPinned: Boolean(draggedMat?.Is_Pinned),
        order: 0,
        createdAt: draggedMat?.Created_At || draggedQuiz?.Created_At || '',
      };

      if (targetItemKey) {
        const tIdx = targetList.findIndex((e) => e.key === targetItemKey);
        if (tIdx !== -1) {
          const insertIdx = position === 'after' ? tIdx + 1 : tIdx;
          targetList.splice(insertIdx, 0, movedEntry);
        } else {
          targetList.push(movedEntry);
        }
      } else {
        targetList.push(movedEntry);
      }

      const newMatOrder: Record<string, { order: number; topic: string }> = {};
      const newQuizOrder: Record<string, { order: number; section: string }> = {};
      targetList.forEach((e, idx) => {
        if (e.kind === 'material') {
          newMatOrder[e.id] = { order: idx + 1, topic: cleanTargetSec };
        } else {
          newQuizOrder[e.id] = { order: idx + 1, section: cleanTargetSec };
        }
      });

      return {
        ...prev,
        courseMaterials: allMats.map((m) =>
          newMatOrder[m.Material_ID]
            ? { ...m, Topic_Name: newMatOrder[m.Material_ID].topic, Order_Index: newMatOrder[m.Material_ID].order }
            : m
        ),
        quizzes: allQuizzes.map((q) =>
          newQuizOrder[q.Quiz_ID]
            ? { ...q, Section_Name: newQuizOrder[q.Quiz_ID].section, Order_Index: newQuizOrder[q.Quiz_ID].order }
            : q
        ),
      };
    });
  };

  // Clone Course / Import Backup / Question Bank / Quiz from Bank
  const handleCloneCourse = ({
    sourceCourseId,
    targetSemesterId,
    newCourseCode,
    newCourseName,
    includeTopics,
    includeMaterials,
    includeQuizzes,
    includeQuestionBank,
    includeGradeStructure,
  }: {
    sourceCourseId: string;
    targetSemesterId: string;
    newCourseCode: string;
    newCourseName: string;
    includeTopics: boolean;
    includeMaterials: boolean;
    includeQuizzes: boolean;
    includeQuestionBank: boolean;
    includeGradeStructure: boolean;
  }): string | null => {
    const src = data.courses.find((c) => c.Course_ID === sourceCourseId);
    if (!src) return null;
    const newCourseId = uid('CRS');
    const nowIso = new Date().toISOString();

    setData((prev) => {
      const clonedCourse: Course = {
        ...src,
        Course_ID: newCourseId,
        Semester_ID: targetSemesterId,
        Course_Code: newCourseCode.trim() || src.Course_Code,
        Course_Name: newCourseName.trim() || `${src.Course_Name} ${tr('(Bản sao)', '(Copy)')}`,
        Final_Exam_Score: null,
        Status: 'Active',
      };

      const clonedTopics: CourseTopic[] = includeTopics
        ? (prev.courseTopics || [])
            .filter((t) => t.Course_ID === sourceCourseId)
            .map((t) => ({ ...t, Topic_ID: uid('TOP'), Course_ID: newCourseId }))
        : [];

      const clonedMaterials: CourseMaterial[] = includeMaterials
        ? (prev.courseMaterials || [])
            .filter((m) => m.Course_ID === sourceCourseId)
            .map((m) => ({
              ...m,
              Material_ID: uid('MAT'),
              Course_ID: newCourseId,
              Is_Completed: false,
              Created_At: nowIso,
            }))
        : [];

      const clonedQuizzes: Quiz[] = [];
      const clonedQuestions: QuizQuestion[] = [];
      if (includeQuizzes) {
        (prev.quizzes || [])
          .filter((q) => q.Course_ID === sourceCourseId)
          .forEach((q) => {
            const newQid = uid('QUZ');
            clonedQuizzes.push({
              ...q,
              Quiz_ID: newQid,
              Course_ID: newCourseId,
              Target_Grade_Item_ID: undefined,
              Is_Done: false,
              Created_At: nowIso,
            });
            (prev.quizQuestions || [])
              .filter((qq) => qq.Quiz_ID === q.Quiz_ID)
              .forEach((qq) => {
                clonedQuestions.push({
                  ...qq,
                  Question_ID: uid('QST'),
                  Quiz_ID: newQid,
                });
              });
          });
      }

      const clonedBank: QuestionBankItem[] = includeQuestionBank
        ? (prev.questionBank || [])
            .filter((b) => b.Course_ID === sourceCourseId)
            .map((b) => ({
              ...b,
              Bank_ID: uid('BNK'),
              Course_ID: newCourseId,
              Created_At: nowIso,
            }))
        : [];

      const groupIdMap: Record<string, string> = {};
      const clonedGroups: GradeGroup[] = includeGradeStructure
        ? (prev.gradeGroups || [])
            .filter((g) => g.Course_ID === sourceCourseId)
            .map((g) => {
              const newGid = uid('GRP');
              groupIdMap[g.Group_ID] = newGid;
              return { ...g, Group_ID: newGid, Course_ID: newCourseId };
            })
        : [];

      const clonedItems: GradeItem[] = includeGradeStructure
        ? prev.gradeItems
            .filter((it) => it.Course_ID === sourceCourseId)
            .map((it) => ({
              ...it,
              Item_ID: uid('ITM'),
              Course_ID: newCourseId,
              Group_ID: it.Group_ID ? groupIdMap[it.Group_ID] : undefined,
              Score: null,
            }))
        : [];

      return {
        ...prev,
        courses: [...prev.courses, clonedCourse],
        courseTopics: [...(prev.courseTopics || []), ...clonedTopics],
        courseMaterials: [...(prev.courseMaterials || []), ...clonedMaterials],
        quizzes: [...(prev.quizzes || []), ...clonedQuizzes],
        quizQuestions: [...(prev.quizQuestions || []), ...clonedQuestions],
        questionBank: [...(prev.questionBank || []), ...clonedBank],
        gradeGroups: [...(prev.gradeGroups || []), ...clonedGroups],
        gradeItems: [...prev.gradeItems, ...clonedItems],
      };
    });

    showToast(tr('Đã nhân bản khóa học thành công.', 'Course cloned successfully.'));
    return newCourseId;
  };

  const handleImportCourseBackup = (pkg: CourseBackupPackage, targetSemesterId: string): string | null => {
    const newCourseId = uid('CRS');
    const nowIso = new Date().toISOString();

    setData((prev) => {
      const restoredCourse: Course = {
        ...pkg.course,
        Course_ID: newCourseId,
        Semester_ID: targetSemesterId,
        Final_Exam_Score: null,
        Status: 'Active',
      };

      const restoredTopics: CourseTopic[] = (pkg.topics || []).map((t, idx) => ({
        Topic_ID: uid('TOP'),
        Course_ID: newCourseId,
        Title: t.Title,
        Order_Index: t.Order_Index || idx + 1,
      }));

      const restoredMaterials: CourseMaterial[] = (pkg.materials || []).map((m, idx) => ({
        ...m,
        Material_ID: uid('MAT'),
        Course_ID: newCourseId,
        Order_Index: m.Order_Index || idx + 1,
        Is_Completed: false,
        Created_At: nowIso,
      }));

      const restoredQuizzes: Quiz[] = [];
      const restoredQuestions: QuizQuestion[] = [];
      (pkg.quizzes || []).forEach((entry, qIdx) => {
        const newQid = uid('QUZ');
        restoredQuizzes.push({
          ...entry.quiz,
          Quiz_ID: newQid,
          Course_ID: newCourseId,
          Order_Index: entry.quiz.Order_Index ?? qIdx + 1,
          Is_Done: false,
          Created_At: nowIso,
        });
        (entry.questions || []).forEach((qq, qqIdx) => {
          restoredQuestions.push({
            ...qq,
            Question_ID: uid('QST'),
            Quiz_ID: newQid,
            Order_Index: qq.Order_Index || qqIdx + 1,
          });
        });
      });

      const restoredBank: QuestionBankItem[] = (pkg.questionBank || []).map((b) => ({
        ...b,
        Bank_ID: uid('BNK'),
        Course_ID: newCourseId,
        Created_At: nowIso,
      }));

      const groupByName: Record<string, string> = {};
      const restoredGroups: GradeGroup[] = (pkg.gradeGroups || []).map((g) => {
        const newGid = uid('GRP');
        groupByName[g.Group_Name] = newGid;
        return {
          Group_ID: newGid,
          Course_ID: newCourseId,
          Group_Name: g.Group_Name,
          Category: (g.Category as GradeGroup['Category']) || 'Nhóm',
          Group_Weight: Number(g.Group_Weight) || 20,
          Equal_Sub_Mode: Boolean(g.Equal_Sub_Mode),
        };
      });

      const restoredItems: GradeItem[] = (pkg.gradeItems || []).map((it) => ({
        Item_ID: uid('ITM'),
        Course_ID: newCourseId,
        Group_ID: it.Group_Name ? groupByName[it.Group_Name] : undefined,
        Item_Name: it.Item_Name,
        Category: (it.Category as GradeItem['Category']) || 'Cá nhân',
        Sub_Weight: Number(it.Sub_Weight) || 0,
        Score: null,
        Deadline_Date: it.Deadline_Date || '',
        Note: it.Note || '',
      }));

      return {
        ...prev,
        courses: [...prev.courses, restoredCourse],
        courseTopics: [...(prev.courseTopics || []), ...restoredTopics],
        courseMaterials: [...(prev.courseMaterials || []), ...restoredMaterials],
        quizzes: [...(prev.quizzes || []), ...restoredQuizzes],
        quizQuestions: [...(prev.quizQuestions || []), ...restoredQuestions],
        questionBank: [...(prev.questionBank || []), ...restoredBank],
        gradeGroups: [...(prev.gradeGroups || []), ...restoredGroups],
        gradeItems: [...prev.gradeItems, ...restoredItems],
      };
    });

    showToast(
      tr(
        `Đã khôi phục khóa học "${pkg.course.Course_Name}" từ tệp sao lưu.`,
        `Restored course "${pkg.course.Course_Name}" from backup file.`
      )
    );
    return newCourseId;
  };

  const handleAddQuestionBankItems = (
    courseId: string,
    category: string,
    items: ParsedQuestionDraft[]
  ): number => {
    const cleanCat = category.trim() || 'Chung';
    const nowIso = new Date().toISOString();
    const mapped: QuestionBankItem[] = items.map((q) => ({
      Bank_ID: uid('BNK'),
      Course_ID: courseId,
      Category: cleanCat,
      Question_Type: q.Question_Type,
      Prompt: q.Prompt,
      Image_Data_Url: q.Image_Data_Url || undefined,
      Options: q.Options,
      Correct_Option_Ids: q.Correct_Option_Ids,
      Accepted_Answers: q.Accepted_Answers,
      Case_Sensitive: q.Case_Sensitive,
      Matching_Pairs: q.Matching_Pairs,
      Matching_Distractors: q.Matching_Distractors,
      Drag_Drop_Choices: q.Drag_Drop_Choices,
      Points: q.Points || 1,
      Explanation: q.Explanation || '',
      Created_At: nowIso,
    }));
    setData((prev) => ({
      ...prev,
      questionBank: [...(prev.questionBank || []), ...mapped],
    }));
    showToast(
      tr(
        `Đã lưu ${mapped.length} câu hỏi vào danh mục "${cleanCat}".`,
        `Saved ${mapped.length} questions to category "${cleanCat}".`
      )
    );
    return mapped.length;
  };

  const handleDeleteQuestionBankItem = (bankId: string) => {
    setData((prev) => ({
      ...prev,
      questionBank: (prev.questionBank || []).filter((b) => b.Bank_ID !== bankId),
    }));
  };

  const handleClearQuestionBankCategory = (courseId: string, category: string) => {
    setData((prev) => ({
      ...prev,
      questionBank: (prev.questionBank || []).filter(
        (b) => !(b.Course_ID === courseId && (category === 'ALL' || b.Category === category))
      ),
    }));
    showToast(
      category === 'ALL'
        ? tr('Đã xóa toàn bộ ngân hàng câu hỏi của khóa học.', 'Cleared entire question bank for this course.')
        : tr(`Đã xóa danh mục "${category}".`, `Deleted category "${category}".`)
    );
  };

  const handleCreateQuizFromBank = (
    quizPayload: Omit<Quiz, 'Quiz_ID' | 'Created_At'>,
    questionsPayload: Omit<QuizQuestion, 'Quiz_ID' | 'Question_ID'>[]
  ): string => {
    const newQid = uid('QUZ');
    const nowIso = new Date().toISOString();
    const targetSec = (quizPayload.Section_Name || 'Chung').trim();
    const secMatCount = (data.courseMaterials || []).filter(
      (m) => m.Course_ID === quizPayload.Course_ID && (m.Topic_Name || 'Chung').trim() === targetSec
    ).length;
    const secQuizCount = (data.quizzes || []).filter(
      (q) => q.Course_ID === quizPayload.Course_ID && (q.Section_Name || 'Chung').trim() === targetSec
    ).length;

    const newQuiz: Quiz = {
      ...quizPayload,
      Quiz_ID: newQid,
      Order_Index: secMatCount + secQuizCount + 1,
      Created_At: nowIso,
    };

    const newQuestions: QuizQuestion[] = questionsPayload.map((q, idx) => ({
      ...q,
      Question_ID: uid('QST'),
      Quiz_ID: newQid,
      Order_Index: idx + 1,
    }));

    setData((prev) => ({
      ...prev,
      quizzes: [...(prev.quizzes || []), newQuiz],
      quizQuestions: [...(prev.quizQuestions || []), ...newQuestions],
    }));

    showToast(
      tr(
        `Đã tạo bài kiểm tra "${newQuiz.Title}" với ${newQuestions.length} câu hỏi.`,
        `Created exam "${newQuiz.Title}" with ${newQuestions.length} questions.`
      )
    );
    return newQid;
  };

  const handleToggleMaterialDone = (materialId: string) => {
    setData((prev) => ({
      ...prev,
      courseMaterials: (prev.courseMaterials || []).map((m) =>
        m.Material_ID === materialId ? { ...m, Is_Completed: !m.Is_Completed } : m
      ),
    }));
  };

  const handleToggleMaterialPin = (materialId: string) => {
    const target = (data.courseMaterials || []).find((m) => m.Material_ID === materialId);
    const nextPinned = !target?.Is_Pinned;
    setData((prev) => ({
      ...prev,
      courseMaterials: (prev.courseMaterials || []).map((m) =>
        m.Material_ID === materialId ? { ...m, Is_Pinned: nextPinned } : m
      ),
    }));
    showToast(
      nextPinned
        ? tr('Đã ghim ghi chú / tài liệu lên đầu mục.', 'Pinned note / document to top.')
        : tr('Đã bỏ ghim khỏi đầu mục.', 'Unpinned from top.')
    );
  };

  const handleDeleteMaterial = (materialId: string) => {
    const mat = (data.courseMaterials || []).find((m) => m.Material_ID === materialId);
    setConfirmState({
      open: true,
      title: tr('Xóa tài liệu', 'Delete document'),
      message: tr(
        `Xóa tài liệu "${mat?.Title ?? 'này'}" khỏi khóa học?`,
        `Delete document "${mat?.Title ?? 'this item'}" from the course?`
      ),
      onConfirm: () => {
        setData((prev) => ({
          ...prev,
          courseMaterials: (prev.courseMaterials || []).filter((m) => m.Material_ID !== materialId),
        }));
        setConfirmState(null);
        showToast(tr('Đã xóa tài liệu.', 'Document deleted.'));
      },
    });
  };

  const handleDeleteMaterialsBulk = (materialIds: string[]) => {
    if (materialIds.length === 0) return;
    const idSet = new Set(materialIds);
    setConfirmState({
      open: true,
      title: tr('Xóa nhiều tài liệu', 'Delete multiple documents'),
      message: tr(
        `Bạn có chắc muốn xóa ${materialIds.length} tài liệu đã chọn khỏi kho học liệu?`,
        `Are you sure you want to delete ${materialIds.length} selected documents from the library?`
      ),
      onConfirm: () => {
        setData((prev) => ({
          ...prev,
          courseMaterials: (prev.courseMaterials || []).filter((m) => !idSet.has(m.Material_ID)),
        }));
        setConfirmState(null);
        showToast(tr(`Đã xóa ${materialIds.length} tài liệu.`, `Deleted ${materialIds.length} documents.`));
      },
    });
  };

  // Grade Groups & Items CRUD
  const handleAddGradeGroup = (courseId: string) => {
    const newGroupId = uid('GRP');
    setData((prev) => ({
      ...prev,
      gradeGroups: [
        ...(prev.gradeGroups || []),
        {
          Group_ID: newGroupId,
          Course_ID: courseId,
          Group_Name: tr('Nhóm điểm mới', 'New Grade Group'),
          Category: 'Nhóm',
          Group_Weight: 25,
          Equal_Sub_Mode: true,
        },
      ],
      gradeItems: [
        ...prev.gradeItems,
        {
          Item_ID: uid('ITM'),
          Course_ID: courseId,
          Group_ID: newGroupId,
          Item_Name: tr('Thành phần 1', 'Component 1'),
          Category: 'Nhóm',
          Sub_Weight: 100,
          Score: null,
          Deadline_Date: '',
          Note: '',
        },
      ],
    }));
  };

  const handleUpdateGradeGroup = (groupId: string, patch: Partial<GradeGroup>) => {
    setData((prev) => ({
      ...prev,
      gradeGroups: (prev.gradeGroups || []).map((g) => (g.Group_ID === groupId ? { ...g, ...patch } : g)),
    }));
  };

  const handleDeleteGradeGroup = (groupId: string) => {
    setData((prev) => ({
      ...prev,
      gradeGroups: (prev.gradeGroups || []).filter((g) => g.Group_ID !== groupId),
      gradeItems: prev.gradeItems.filter((it) => it.Group_ID !== groupId),
    }));
  };

  const handleAddGradeItem = (courseId: string, groupId?: string) => {
    setData((prev) => ({
      ...prev,
      gradeItems: [
        ...prev.gradeItems,
        {
          Item_ID: uid('ITM'),
          Course_ID: courseId,
          ...(groupId ? { Group_ID: groupId } : {}),
          Item_Name: groupId ? tr('Bài thành phần', 'Sub-component') : tr('Cột điểm mới', 'New Grade Item'),
          Category: groupId ? 'Nhóm' : 'Cá nhân',
          Sub_Weight: 20,
          Score: null,
          Deadline_Date: '',
          Note: '',
        },
      ],
    }));
  };

  const handleUpdateGradeItem = (itemId: string, patch: Partial<GradeItem>) => {
    setData((prev) => ({
      ...prev,
      gradeItems: prev.gradeItems.map((it) => (it.Item_ID === itemId ? { ...it, ...patch } : it)),
    }));
  };

  const handleDeleteGradeItem = (itemId: string) => {
    setData((prev) => ({
      ...prev,
      gradeItems: prev.gradeItems.filter((it) => it.Item_ID !== itemId),
    }));
  };

  const handleMoveCourse = (courseId: string, targetSemesterId: string, beforeCourseId?: string) => {
    let movedToNewSemester = false;
    setData((prev) => {
      const dragged = prev.courses.find((c) => c.Course_ID === courseId);
      if (!dragged) return prev;
      movedToNewSemester = dragged.Semester_ID !== targetSemesterId;
      const updatedDragged = { ...dragged, Semester_ID: targetSemesterId };
      const remaining = prev.courses.filter((c) => c.Course_ID !== courseId);
      if (beforeCourseId) {
        const idx = remaining.findIndex((c) => c.Course_ID === beforeCourseId);
        if (idx !== -1) {
          remaining.splice(idx, 0, updatedDragged);
          return { ...prev, courses: remaining };
        }
      }
      return { ...prev, courses: [...remaining, updatedDragged] };
    });
    if (movedToNewSemester) {
      const targetSem = data.semesters.find((s) => s.Semester_ID === targetSemesterId);
      showToast(
        tr(
          `Đã chuyển môn học sang ${targetSem?.Semester_Name ?? 'học kỳ mới'}.`,
          `Moved course to ${targetSem?.Semester_Name ?? 'new semester'}.`
        )
      );
    }
  };

  const handleAssignLecturer = (courseId: string, lecturerId: string) => {
    const course = data.courses.find((c) => c.Course_ID === courseId);
    const lec = data.lecturers.find((l) => l.Lecturer_ID === lecturerId);
    if (!course || !lec) return;
    setData((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => (c.Course_ID === courseId ? { ...c, Lecturer_ID: lecturerId } : c)),
    }));
    showToast(
      tr(
        `Đã gắn ${lec.Full_Name} vào môn ${formatCourseDisplayName(course)}.`,
        `Assigned ${lec.Full_Name} to ${formatCourseDisplayName(course)}.`
      )
    );
  };

  const handleReorderGradeItems = (courseId: string, draggedItemId: string, targetItemId: string) => {
    setData((prev) => {
      const dragged = prev.gradeItems.find((it) => it.Item_ID === draggedItemId && it.Course_ID === courseId);
      if (!dragged) return prev;
      const remaining = prev.gradeItems.filter((it) => it.Item_ID !== draggedItemId);
      const targetIdx = remaining.findIndex((it) => it.Item_ID === targetItemId);
      if (targetIdx === -1) return prev;
      remaining.splice(targetIdx, 0, dragged);
      return { ...prev, gradeItems: remaining };
    });
  };

  const handleReorderLecturers = (draggedId: string, targetId: string) => {
    setData((prev) => {
      const dragged = prev.lecturers.find((l) => l.Lecturer_ID === draggedId);
      if (!dragged) return prev;
      const remaining = prev.lecturers.filter((l) => l.Lecturer_ID !== draggedId);
      const targetIdx = remaining.findIndex((l) => l.Lecturer_ID === targetId);
      if (targetIdx === -1) return prev;
      remaining.splice(targetIdx, 0, dragged);
      return { ...prev, lecturers: remaining };
    });
  };

  // Lecturer CRUD
  const handleSaveLecturer = (payload: Omit<Lecturer, 'Lecturer_ID'>, existingId?: string) => {
    setData((prev) => {
      if (existingId) {
        return {
          ...prev,
          lecturers: prev.lecturers.map((l) =>
            l.Lecturer_ID === existingId ? { ...payload, Lecturer_ID: existingId } : l
          ),
        };
      }
      return {
        ...prev,
        lecturers: [{ ...payload, Lecturer_ID: uid('LEC') }, ...prev.lecturers],
      };
    });
    setLecturerModal({ open: false, editing: null });
    showToast(
      existingId
        ? tr('Đã cập nhật hồ sơ giảng viên.', 'Lecturer profile updated.')
        : tr('Đã thêm giảng viên mới.', 'New lecturer added.')
    );
  };

  const handleDeleteLecturer = (lecId: string) => {
    const lec = data.lecturers.find((l) => l.Lecturer_ID === lecId);
    setConfirmState({
      open: true,
      title: tr('Xóa hồ sơ giảng viên', 'Delete lecturer profile'),
      message: tr(
        `Xóa "${lec?.Full_Name ?? ''}"? Các môn học gắn giảng viên này sẽ được giữ nguyên và gỡ liên kết.`,
        `Delete "${lec?.Full_Name ?? ''}"? Linked courses will be kept with the lecturer unassigned.`
      ),
      onConfirm: () => {
        setData((prev) => ({
          ...prev,
          lecturers: prev.lecturers.filter((l) => l.Lecturer_ID !== lecId),
          courses: prev.courses.map((c) => (c.Lecturer_ID === lecId ? { ...c, Lecturer_ID: '' } : c)),
        }));
        setConfirmState(null);
        showToast(tr('Đã xóa hồ sơ giảng viên.', 'Lecturer profile deleted.'));
      },
    });
  };

  // Study Plan & Exam Schedule CRUD
  const handleSaveStudyPlan = (payload: Omit<StudyPlan, 'Plan_ID'>, existingId?: string) => {
    setData((prev) => {
      if (existingId) {
        return {
          ...prev,
          studyPlans: prev.studyPlans.map((p) =>
            p.Plan_ID === existingId ? { ...payload, Plan_ID: existingId } : p
          ),
        };
      }
      return {
        ...prev,
        studyPlans: [...prev.studyPlans, { ...payload, Plan_ID: uid('PLN') }],
      };
    });
    setStudyPlanModal({ open: false, editing: null });
    showToast(
      existingId
        ? tr('Đã cập nhật buổi ôn tập.', 'Study session updated.')
        : tr('Đã thêm buổi ôn tập mới.', 'New study session added.')
    );
  };

  const handleTogglePlanDone = (planId: string) => {
    setData((prev) => ({
      ...prev,
      studyPlans: prev.studyPlans.map((p) =>
        p.Plan_ID === planId ? { ...p, Is_Done: !p.Is_Done } : p
      ),
    }));
  };

  const handleMovePlanDate = (planId: string, newDate: string) => {
    const existing = data.studyPlans.find((p) => p.Plan_ID === planId);
    if (!existing || existing.Plan_Date === newDate) return;
    setData((prev) => ({
      ...prev,
      studyPlans: prev.studyPlans.map((p) =>
        p.Plan_ID === planId ? { ...p, Plan_Date: newDate } : p
      ),
    }));
    showToast(
      tr(
        `Đã dời buổi ôn sang ngày ${newDate.split('-').reverse().join('/')}.`,
        `Rescheduled study session to ${newDate}.`
      )
    );
  };

  const handleDeleteStudyPlan = (planId: string) => {
    setData((prev) => ({
      ...prev,
      studyPlans: prev.studyPlans.filter((p) => p.Plan_ID !== planId),
    }));
    showToast(tr('Đã xóa buổi ôn tập.', 'Study session deleted.'));
  };

  const handleUpdateCourseExam = (
    courseId: string,
    patch: Partial<
      Pick<
        Course,
        | 'Exam_Date'
        | 'Exam_Time'
        | 'Exam_Room'
        | 'Exam_Duration_Min'
        | 'Exam_Format'
        | 'Exam_Format_Custom'
        | 'Final_Exam_Grading_Method'
      >
    >
  ) => {
    setData((prev) => ({
      ...prev,
      courses: prev.courses.map((c) => (c.Course_ID === courseId ? { ...c, ...patch } : c)),
    }));
  };

  const handleSaveExamSchedule = (
    courseId: string,
    patch: Pick<
      Course,
      | 'Exam_Date'
      | 'Exam_Time'
      | 'Exam_Room'
      | 'Exam_Duration_Min'
      | 'Exam_Format'
      | 'Exam_Format_Custom'
      | 'Final_Exam_Grading_Method'
    >
  ) => {
    handleUpdateCourseExam(courseId, patch);
    setExamModal({ open: false, course: null });
    showToast(tr('Đã lưu lịch thi học phần.', 'Course exam schedule saved.'));
  };

  const handleDeleteCourseExam = (courseId: string) => {
    const c = data.courses.find((x) => x.Course_ID === courseId);
    setConfirmState({
      open: true,
      title: tr('Xóa lịch thi', 'Delete exam schedule'),
      message: tr(
        `Bạn có chắc muốn xóa ngày giờ thi của môn "${c ? formatCourseDisplayName(c) : 'này'}"? Điểm số và thông tin môn học vẫn được giữ nguyên.`,
        `Are you sure you want to delete the exam schedule for "${c ? formatCourseDisplayName(c) : 'this course'}"? Grades and course details will be preserved.`
      ),
      onConfirm: () => {
        handleUpdateCourseExam(courseId, {
          Exam_Date: '',
          Exam_Time: '',
          Exam_Room: '',
          Exam_Duration_Min: 90,
        });
        setConfirmState(null);
        showToast(tr('Đã xóa lịch thi.', 'Exam schedule deleted.'));
      },
    });
  };

  const handleHeaderSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!headerSearch.trim()) {
      setSearchOpen(true);
      searchInputRef.current?.focus();
      return;
    }
    if (searchResults.quizzes.length > 0) {
      openQuizById(searchResults.quizzes[0].Quiz_ID);
      setHeaderSearch('');
      setSearchOpen(false);
    } else if (searchResults.courses.length > 0) {
      navigate('courseDetail', searchResults.courses[0].Course_ID);
      setHeaderSearch('');
      setSearchOpen(false);
    } else {
      setSearchOpen(true);
    }
  };

  const navItems: { id: PortalView; label: string; renderIcon: (cls: string) => React.ReactNode }[] = [
    { id: 'dashboard', label: tr('Bảng điều khiển', 'Dashboard'), renderIcon: (cls) => <MoodleSurveyChartIcon className={cls} /> },
    { id: 'courses', label: tr('Tổng quan khóa học', 'My courses'), renderIcon: (cls) => <MoodleBookIcon className={cls} /> },
    { id: 'materials', label: tr('Tài liệu', 'Documents'), renderIcon: (cls) => <MoodleActivityIcon type="folder" className={cls} /> },
    { id: 'quiz', label: tr('Thi trực tuyến', 'Online Exams'), renderIcon: (cls) => <MoodleQuizCheckIcon className={cls} /> },
    { id: 'schedule', label: tr('Lịch ôn thi', 'Exam Schedule'), renderIcon: (cls) => <MoodleCalendarIcon className={cls} /> },
    { id: 'lecturers', label: tr('Giảng viên', 'Lecturers'), renderIcon: (cls) => <MoodleParticipantsIcon className={cls} /> },
    { id: 'friends', label: tr('Bạn bè', 'Friends'), renderIcon: (cls) => <MoodleChatIcon className={cls} /> },
    { id: 'settings', label: tr('Quy chế điểm UEH', 'UEH Grading Rules'), renderIcon: (cls) => <MoodleGlossaryIcon className={cls} /> },
  ];

  // Build UEH LMS Breadcrumb Trail
  const breadcrumbSegments: { label: string; onClick?: () => void }[] = [
    {
      label: tr('Bảng Điều khiển', 'Dashboard'),
      onClick: view !== 'dashboard' ? () => navigate('dashboard') : undefined,
    },
  ];

  if (view === 'courses') {
    breadcrumbSegments.push({ label: tr('Các khoá học của tôi', 'My courses') });
  } else if (view === 'materials') {
    breadcrumbSegments.push({ label: tr('Trung tâm Quản lý Tài liệu', 'Document Management Center') });
  } else if (view === 'courseStudio') {
    breadcrumbSegments.push({
      label: tr('Các khoá học của tôi', 'My courses'),
      onClick: () => navigate('courses'),
    });
    const studioCourse = studioConfig.courseId
      ? data.courses.find((c) => c.Course_ID === studioConfig.courseId)
      : null;
    if (studioCourse) {
      breadcrumbSegments.push({
        label: formatCourseDisplayName(studioCourse),
        onClick: () => navigate('courseDetail', studioCourse.Course_ID, { courseSubView: 'lms' }),
      });
    }
    breadcrumbSegments.push({ label: tr('Trung tâm Quản trị Khóa học', 'Course Administration') });
  } else if (view === 'courseDetail' && activeCourse) {
    breadcrumbSegments.push({
      label: tr('Các khoá học của tôi', 'My courses'),
      onClick: () => navigate('courses'),
    });
    breadcrumbSegments.push({
      label: formatCourseDisplayName(activeCourse),
      onClick:
        courseSubView === 'grades'
          ? () => navigate('courseDetail', activeCourse.Course_ID, { courseSubView: 'lms' })
          : undefined,
    });
    if (courseSubView === 'grades') {
      breadcrumbSegments.push({ label: tr('Điểm số', 'Grades') });
    }
  } else if (view === 'quiz') {
    if (quizBreadcrumbInfo.mode === 'hub' || !quizBreadcrumbInfo.quizTitle) {
      breadcrumbSegments.push({ label: tr('Hệ thống Thi trực tuyến', 'Online Exam System') });
    } else {
      breadcrumbSegments.push({
        label: tr('Các khoá học của tôi', 'My courses'),
        onClick: () => navigate('courses'),
      });
      if (quizBreadcrumbInfo.course) {
        const c = quizBreadcrumbInfo.course;
        breadcrumbSegments.push({
          label: formatCourseDisplayName(c),
          onClick: () => navigate('courseDetail', c.Course_ID),
        });
      }
      const qObj = selectedQuizId ? (data.quizzes || []).find((q) => q.Quiz_ID === selectedQuizId) : null;
      if (qObj?.Section_Name) {
        breadcrumbSegments.push({
          label: qObj.Section_Name,
          onClick: () => openCourseSection(qObj.Course_ID, qObj.Section_Name),
        });
      }
      breadcrumbSegments.push({ label: quizBreadcrumbInfo.quizTitle });
    }
  } else if (view === 'quizEditor') {
    breadcrumbSegments.push({
      label: tr('Hệ thống Thi trực tuyến', 'Online Exam System'),
      onClick: () => openQuizCenterForCourse('ALL'),
    });
    const editorCourseId = quizEditorState.editing?.Course_ID || quizEditorState.prefillCourseId;
    const editorCourse = editorCourseId
      ? data.courses.find((c) => c.Course_ID === editorCourseId)
      : null;
    if (editorCourse) {
      breadcrumbSegments.push({
        label: formatCourseDisplayName(editorCourse),
        onClick: () => navigate('courseDetail', editorCourse.Course_ID, { courseSubView: 'lms' }),
      });
    }
    breadcrumbSegments.push({
      label: quizEditorState.editing
        ? `${tr('Biên soạn', 'Editing')}: ${quizEditorState.editing.Title}`
        : tr('Tạo bài thi mới', 'Create New Exam'),
    });
  } else if (view === 'schedule') {
    breadcrumbSegments.push({ label: tr('Lịch ôn thi', 'Exam Schedule') });
  } else if (view === 'lecturers') {
    breadcrumbSegments.push({ label: tr('Giảng viên', 'Lecturers') });
  } else if (view === 'friends') {
    breadcrumbSegments.push({ label: tr('Bạn bè', 'Friends') });
  } else if (view === 'settings') {
    breadcrumbSegments.push({ label: tr('Quy chế điểm UEH', 'UEH Grading Rules') });
  }

  const handleQuizModeChange = useCallback(
    (mode: QuizSubViewMode, quizTitle?: string, course?: Course | null) => {
      setQuizBreadcrumbInfo((prev) => {
        if (
          prev.mode === mode &&
          prev.quizTitle === quizTitle &&
          (prev.course?.Course_ID ?? null) === (course?.Course_ID ?? null)
        ) {
          return prev;
        }
        return { mode, quizTitle, course };
      });
    },
    []
  );

  const is4 = data.settings.Default_Scale === '4';
  const initials = getInitials(data.profile.fullName);
  const needsAuthOrOnboarding =
    (!isGasEnvironment() && !activeAccount) ||
    !data.onboardingCompleted ||
    !data.profile.fullName.trim() ||
    !data.profile.studentId.trim() ||
    !data.profile.major.trim();

  if (isInitialLoading) {
    return (
      <div
        className="min-h-screen bg-white flex flex-col items-center justify-center gap-3 p-6"
        aria-busy="true"
        aria-label={tr('Đang tải dữ liệu...', 'Loading data...')}
      >
        <div className="w-10 h-10 rounded-full border-[3px] border-[#005F69]/15 border-t-[#005F69] border-r-[#F26522] animate-spin" />
        <div className="text-xs font-semibold text-[#555555]">
          {tr('Đang tải dữ liệu hệ thống...', 'Loading system data...')}
        </div>
      </div>
    );
  }

  if (needsAuthOrOnboarding) {
    return (
      <OnboardingView
        initialProfile={data.profile}
        initialSettings={data.settings}
        existingAccounts={allAccounts}
        rememberedAccount={rememberedAccount}
        cloudPendingUser={cloudPendingUser}
        cloudAuthError={cloudAuthError}
        onStartGoogleOAuth={handleStartGoogleOAuth}
        onSignOutCloudPending={handleSignOutCloudPending}
        onContinueRememberedAccount={handleContinueRememberedAccount}
        onForgetRememberedAccount={handleForgetRememberedAccount}
        onRegister={handleRegisterAccount}
        onLogin={handleLoginAccount}
        onLoginLegacyAccount={handleLoginLegacyAccount}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F2F2F2] dark:bg-[#070B10] text-[#333333] dark:text-slate-100">
      <div className="max-w-[1360px] w-full mx-auto min-h-screen flex flex-col bg-white dark:bg-[#0B1117] dark:border-x dark:border-slate-800/80">
        {/* Full Sticky Portal Header (Top orange bar + white header + teal navbar) */}
        <div className="sticky top-0 z-30 shrink-0">
          {/* Top 3px Orange Accent Line — flush with white frame edges */}
          <div className="h-[3px] w-full bg-[#F26522] shrink-0" />

          {/* TIER 1: LMS White Top Header (flush with white frame edges) */}
          <header className="bg-white dark:bg-[#0B1117] dark:border-b dark:border-slate-800 shrink-0 px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
            {/* Left System Title */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="lg:hidden p-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 text-[#333333] dark:text-slate-200 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                aria-label={tr('Mở thanh điều hướng', 'Open navigation menu')}
              >
                <Menu className="w-5 h-5" />
              </button>

            <button
              onClick={() => navigate('dashboard')}
              className="flex items-center gap-2.5 text-left group min-w-0 cursor-pointer"
            >
              <img
                src="/assets/aistudio/logo_e9593f3a.png"
                alt="GoalTrack"
                className="w-9 h-9 object-contain shrink-0 dark:bg-white dark:p-0.5"
              />
              <div className="min-w-0 leading-tight">
                <div className="text-[16px] sm:text-[18px] font-extrabold text-[#005F69] dark:text-teal-400 group-hover:text-[#004850] dark:group-hover:text-teal-300 transition-colors truncate">
                  Goal<span className="text-[#F26522]">Track</span>
                </div>
                <div className="text-[11px] font-normal text-[#666666] truncate">
                  {tr(
                    'Hệ thống quản lý và lên kế hoạch học tập',
                    'Learning Management and Study Planning System'
                  )}
                </div>
              </div>
            </button>
          </div>

          {/* Right Utilities + Student Profile */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Moodle Notification Bell Popover */}
            <div ref={notifRef} className="relative">
              <button
                onClick={() => setNotifOpen((v) => !v)}
                className="relative p-1.5 rounded-[1.5px] text-[#666666] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                title={tr('Thông báo học tập và lịch thi', 'Study and exam notifications')}
                aria-label={tr('Thông báo học tập và lịch thi', 'Study and exam notifications')}
              >
                <Bell className="w-4 h-4" />
                {notifications.length > 0 && (
                  <span
                    className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-[#DC2626] ring-2 ring-white"
                    aria-label={tr(`${notifications.length} thông báo mới`, `${notifications.length} new notifications`)}
                  />
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-[#CCCCCC] rounded-[1.5px] shadow-lg z-50 overflow-hidden">
                  <div className="bg-[#F2F2F2] px-3.5 py-2 border-b border-[#E5E5E5] flex items-center justify-between">
                    <span className="text-xs font-bold text-[#333333]">
                      {tr('Thông báo', 'Notifications')} ({notifications.length})
                    </span>
                    <button
                      onClick={() => setNotifOpen(false)}
                      className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                      aria-label={tr('Đóng', 'Close')}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[#EEEEEE]">
                    {notifications.length === 0 ? (
                      <div className="p-5 text-center text-xs text-slate-400">
                        {tr('Chưa có bài thi đang mở hoặc deadline sắp tới.', 'No active quizzes or upcoming deadlines.')}
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <button
                          key={n.id}
                          onClick={n.onClick}
                          className="w-full text-left px-3.5 py-2.5 text-[#333333] hover:text-[#005F69] transition-colors flex items-start gap-2.5 cursor-pointer"
                        >
                          <span
                            className={`mt-1 w-2 h-2 rounded-full shrink-0 ${
                              n.tone === 'danger'
                                ? 'bg-ueh-danger'
                                : n.tone === 'orange'
                                ? 'bg-ueh-orange'
                                : 'bg-ueh-teal'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-[#333333] truncate">
                              {n.title}
                            </div>
                            <div className="text-[11px] text-[#666666] truncate mt-0.5">
                              {n.subtitle}
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Student Account Dropdown + Signature Orange Square Avatar (0px sharp corners) */}
            <div ref={profileMenuRef} className="relative min-w-0">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((v) => !v)}
                className="flex items-center gap-2.5 pl-1 group text-right cursor-pointer min-w-0"
                title={tr('Hồ sơ sinh viên', 'Student Profile')}
              >
                <div className="hidden sm:block leading-tight min-w-0">
                  <div className="text-[13px] font-bold text-ueh-orange group-hover:text-[#d95314] transition-colors max-w-[280px] md:max-w-[420px] lg:max-w-[520px] flex items-center justify-end gap-1">
                    <span className="truncate min-w-0">
                      {data.profile.studentId ? `${data.profile.studentId} - ` : ''}
                      {data.profile.fullName}
                    </span>
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  </div>
                  <div className="text-[11px] text-[#666666] truncate max-w-[280px] md:max-w-[420px] lg:max-w-[520px] ml-auto">
                    {data.profile.major}
                  </div>
                </div>
                <div className="w-10 h-10 rounded-[1.5px] bg-ueh-orange group-hover:bg-[#d95314] text-white font-semibold text-sm flex items-center justify-center shrink-0 transition-colors">
                  {initials}
                </div>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-white border border-[#CCCCCC] rounded-[1.5px] shadow-lg z-50 overflow-hidden text-xs">
                  <div className="px-4 py-3 bg-[#F2F2F2] border-b border-[#DCDCDC]">
                    <div className="font-bold text-[#333333] truncate">
                      {data.profile.fullName}
                    </div>
                    <div className="text-[11px] text-[#555555] mt-0.5 truncate">
                      {tr('MSSV', 'ID')} {data.profile.studentId} · {data.profile.major}
                    </div>
                    <div className="text-[11px] text-[#005F69] mt-0.5 truncate">
                      {activeAccount?.email || tr('Chưa liên kết Email đăng nhập', 'No email linked')}
                    </div>
                  </div>

                  <div className="py-1 text-[#333333]">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setProfileModalOpen(true);
                      }}
                      className="w-full text-left px-4 py-2 flex items-center gap-2.5 hover:text-[#005F69] transition-colors cursor-pointer"
                    >
                      <User className="w-3.5 h-3.5 text-[#005F69]" />
                      <span>{tr('Hồ sơ sinh viên', 'Student profile')}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        navigate('friends');
                      }}
                      className="w-full text-left px-4 py-2 flex items-center gap-2.5 hover:text-[#005F69] transition-colors cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5 text-[#F26522]" />
                      <span>{tr('Bạn bè', 'Friends')}</span>
                    </button>

                    {!isGasEnvironment() && (
                      <>
                        <div className="my-1 border-t border-[#EAEAEA]" />
                        <button
                          type="button"
                          onClick={() => handleLogoutAccount('manual')}
                          className="w-full text-left px-4 py-2 flex items-center gap-2.5 text-ueh-danger hover:text-[#B91C1C] transition-colors cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>{tr('Đăng xuất', 'Sign out')}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* TIER 2: Teal Navbar (#005F69) — exact same width as content, crisp 0px sharp corners */}
        <nav className="bg-[#005F69] text-white shrink-0 flex items-stretch justify-between gap-2 min-h-[44px]">
          {/* Horizontal Grouped Desktop Tabs + Hover Dropdowns + Language Switcher */}
          <div ref={desktopNavRef} className="hidden lg:flex items-stretch">
            {/* Direct Dashboard Button */}
            <button
              type="button"
              onClick={() => {
                setOpenNavGroup(null);
                navigate('dashboard');
              }}
              className={`px-3.5 xl:px-4 py-2.5 text-[13px] rounded-[1.5px] whitespace-nowrap flex items-center transition-colors cursor-pointer ${
                view === 'dashboard'
                  ? 'bg-[#F26522] hover:bg-[#d95314] text-white font-semibold'
                  : 'text-white font-normal hover:bg-[#004c54]'
              }`}
            >
              {tr('Bảng điều khiển', 'Dashboard')}
            </button>

            {/* Courses Grouped Hover Dropdown */}
            {(() => {
              const coursesGroup = {
                key: 'courses' as const,
                label: tr('Khóa học', 'Courses'),
                active:
                  view === 'courses' ||
                  view === 'courseDetail' ||
                  view === 'courseStudio' ||
                  view === 'materials',
                items: [
                  {
                    key: 'courses',
                    label: tr('Tổng quan khóa học', 'My courses'),
                    active: view === 'courses' || view === 'courseDetail',
                    onSelect: () => navigate('courses'),
                  },
                  {
                    key: 'materials',
                    label: tr('Quản lý Tài liệu', 'Document Center'),
                    active: view === 'materials',
                    onSelect: () => navigate('materials'),
                  },
                  {
                    key: 'courseStudio',
                    label: tr('Quản trị Khóa học', 'Course Administration'),
                    active: view === 'courseStudio',
                    onSelect: () => openCourseStudio('create_course'),
                  },
                ],
              };
              const isOpen = openNavGroup === 'courses';
              return (
                <div
                  key={coursesGroup.key}
                  onMouseEnter={() => setOpenNavGroup('courses')}
                  onMouseLeave={() =>
                    setOpenNavGroup((prev) => (prev === 'courses' ? null : prev))
                  }
                  className="relative flex items-stretch shrink-0"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setOpenNavGroup((prev) => (prev === 'courses' ? null : 'courses'))
                    }
                    aria-expanded={isOpen}
                    className={`px-3.5 xl:px-4 py-2.5 text-[13px] rounded-[1.5px] whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer ${
                      coursesGroup.active || isOpen
                        ? 'bg-[#F26522] hover:bg-[#d95314] text-white font-semibold'
                        : 'text-white font-normal hover:bg-[#004c54]'
                    }`}
                  >
                    <span>{coursesGroup.label}</span>
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  </button>

                  {isOpen && (
                    <div className="absolute left-0 top-full min-w-[200px] bg-white border border-[#CCCCCC] rounded-[1.5px] shadow-md z-50 text-[12.5px] text-[#333333] divide-y divide-[#EAEAEA]">
                      <span
                        aria-hidden="true"
                        className="absolute -top-[6px] left-10 w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-b-[6px] border-b-[#CCCCCC] pointer-events-none"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute -top-[5px] left-[41px] w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-b-[5px] border-b-white pointer-events-none"
                      />
                      {coursesGroup.items.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => {
                            item.onSelect();
                            setOpenNavGroup(null);
                          }}
                          className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer bg-white hover:text-[#005F69] whitespace-nowrap ${
                            item.active ? 'font-bold text-[#005F69]' : 'font-normal'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Separated Quizzes Button */}
            <button
              type="button"
              onClick={() => {
                setOpenNavGroup(null);
                openQuizCenterForCourse('ALL');
              }}
              className={`px-3.5 xl:px-4 py-2.5 text-[13px] rounded-[1.5px] whitespace-nowrap flex items-center transition-colors cursor-pointer ${
                view === 'quiz' || view === 'quizEditor'
                  ? 'bg-[#F26522] hover:bg-[#d95314] text-white font-semibold'
                  : 'text-white font-normal hover:bg-[#004c54]'
              }`}
            >
              {tr('Thi trực tuyến', 'Online Exams')}
            </button>

            {/* Separated Exam Schedule Button */}
            <button
              type="button"
              onClick={() => {
                setOpenNavGroup(null);
                navigate('schedule');
              }}
              className={`px-3.5 xl:px-4 py-2.5 text-[13px] rounded-[1.5px] whitespace-nowrap flex items-center transition-colors cursor-pointer ${
                view === 'schedule'
                  ? 'bg-[#F26522] hover:bg-[#d95314] text-white font-semibold'
                  : 'text-white font-normal hover:bg-[#004c54]'
              }`}
            >
              {tr('Lịch ôn thi', 'Exam Schedule')}
            </button>

            {/* Community Grouped Hover Dropdown */}
            {(() => {
              const communityGroup = {
                key: 'community' as const,
                label: tr('Cộng đồng', 'Community'),
                active: view === 'lecturers' || view === 'friends' || view === 'settings',
                items: [
                  {
                    key: 'lecturers',
                    label: tr('Giảng viên', 'Lecturers'),
                    active: view === 'lecturers',
                    onSelect: () => navigate('lecturers'),
                  },
                  {
                    key: 'friends',
                    label: tr('Bạn bè', 'Friends'),
                    active: view === 'friends',
                    onSelect: () => navigate('friends'),
                  },
                  {
                    key: 'settings',
                    label: tr('Quy chế điểm UEH', 'UEH Grading Rules'),
                    active: view === 'settings',
                    onSelect: () => navigate('settings'),
                  },
                ],
              };
              const isOpen = openNavGroup === 'community';
              return (
                <div
                  key={communityGroup.key}
                  onMouseEnter={() => setOpenNavGroup('community')}
                  onMouseLeave={() =>
                    setOpenNavGroup((prev) => (prev === 'community' ? null : prev))
                  }
                  className="relative flex items-stretch shrink-0"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setOpenNavGroup((prev) => (prev === 'community' ? null : 'community'))
                    }
                    aria-expanded={isOpen}
                    className={`px-3.5 xl:px-4 py-2.5 text-[13px] rounded-[1.5px] whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer ${
                      communityGroup.active || isOpen
                        ? 'bg-[#F26522] hover:bg-[#d95314] text-white font-semibold'
                        : 'text-white font-normal hover:bg-[#004c54]'
                    }`}
                  >
                    <span>{communityGroup.label}</span>
                    <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                  </button>

                  {isOpen && (
                    <div className="absolute left-0 top-full min-w-[200px] bg-white border border-[#CCCCCC] rounded-[1.5px] shadow-md z-50 text-[12.5px] text-[#333333] divide-y divide-[#EAEAEA]">
                      <span
                        aria-hidden="true"
                        className="absolute -top-[6px] left-10 w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-b-[6px] border-b-[#CCCCCC] pointer-events-none"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute -top-[5px] left-[41px] w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-b-[5px] border-b-white pointer-events-none"
                      />
                      {communityGroup.items.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => {
                            item.onSelect();
                            setOpenNavGroup(null);
                          }}
                          className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer bg-white hover:text-[#005F69] whitespace-nowrap ${
                            item.active ? 'font-bold text-[#005F69]' : 'font-normal'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Language Switcher Dropdown Tab (opens smoothly on hover & click) */}
            <div
              ref={langMenuRef}
              onMouseEnter={() => setLangMenuOpen(true)}
              onMouseLeave={() => setLangMenuOpen(false)}
              className="relative flex items-stretch shrink-0"
            >
              <button
                type="button"
                onClick={() => setLangMenuOpen((v) => !v)}
                className={`px-2.5 xl:px-3.5 2xl:px-4 py-2.5 text-[12.5px] xl:text-[13px] rounded-[1.5px] whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer ${
                  langMenuOpen
                    ? 'bg-[#F26522] text-white font-semibold'
                    : 'text-white font-normal hover:bg-[#004c54]'
                }`}
                aria-expanded={langMenuOpen}
                aria-label={tr('Đổi ngôn ngữ hệ thống', 'Switch system language')}
              >
                <span>{lang === 'en' ? 'English (en)' : 'Vietnamese (vi)'}</span>
                <ChevronDown className="w-3.5 h-3.5 shrink-0" />
              </button>

              {langMenuOpen && (
                <div className="absolute left-0 top-full w-44 bg-white border border-[#CCCCCC] rounded-[1.5px] shadow-md z-50 text-[12.5px] text-[#333333] divide-y divide-[#EAEAEA]">
                  <span
                    aria-hidden="true"
                    className="absolute -top-[6px] left-1/2 -translate-x-1/2 w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-b-[6px] border-b-[#CCCCCC] pointer-events-none"
                  />
                  <span
                    aria-hidden="true"
                    className="absolute -top-[5px] left-1/2 -translate-x-1/2 w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-b-[5px] border-b-white pointer-events-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setLang('en');
                      setLangMenuOpen(false);
                    }}
                    className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer bg-white hover:text-[#005F69] ${
                      lang === 'en' ? 'font-bold text-[#005F69]' : 'font-normal'
                    }`}
                  >
                    English (en)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLang('vi');
                      setLangMenuOpen(false);
                    }}
                    className={`w-full text-left px-3.5 py-2.5 transition-colors cursor-pointer bg-white hover:text-[#005F69] ${
                      lang === 'vi' ? 'font-bold text-[#005F69]' : 'font-normal'
                    }`}
                  >
                    Vietnamese (vi)
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Mobile compact label bar */}
          <div className="lg:hidden flex items-center gap-1.5 py-2 px-2 overflow-x-auto">
            {navItems.slice(0, 3).map(({ id, label }) => {
              const active =
                view === id ||
                ((view === 'courseDetail' || view === 'courseStudio') && id === 'courses') ||
                (view === 'quizEditor' && id === 'quiz');
              return (
                <button
                  key={id}
                  onClick={() => (id === 'quiz' ? openQuizCenterForCourse('ALL') : navigate(id))}
                  className={`px-3 py-1.5 text-xs rounded-[1.5px] whitespace-nowrap font-semibold transition-colors cursor-pointer shrink-0 ${
                    active
                      ? 'bg-[#F26522] hover:bg-[#d95314] text-white'
                      : 'bg-white/10 text-white/90 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => setLang(lang === 'vi' ? 'en' : 'vi')}
              className="px-2.5 py-1.5 text-xs rounded-[1.5px] whitespace-nowrap font-semibold bg-white/15 text-white hover:bg-white/25 transition-colors cursor-pointer shrink-0"
              title={tr('Đổi ngôn ngữ hệ thống', 'Switch system language')}
              aria-label={tr('Đổi ngôn ngữ hệ thống', 'Switch system language')}
            >
              {lang === 'en' ? 'EN' : 'VI'}
            </button>
          </div>

          {/* Right Search Input (hidden by default, revealed smoothly on hover/focus) + Signature UEH Orange Search Button */}
          <div className="flex items-stretch gap-0 shrink-0">
            <div
              ref={searchRef}
              onMouseEnter={() => setSearchHovered(true)}
              onMouseLeave={() => setSearchHovered(false)}
              className="relative flex items-stretch"
            >
              <form onSubmit={handleHeaderSearchSubmit} className="flex items-stretch h-full">
                {(() => {
                  const isSearchExpanded =
                    searchHovered || searchFocused || searchOpen || headerSearch.trim().length > 0;
                  return (
                    <input
                      ref={searchInputRef}
                      id="header-global-search"
                      name="headerSearch"
                      type="text"
                      autoComplete="off"
                      value={headerSearch}
                      onFocus={() => {
                        setSearchFocused(true);
                        setSearchOpen(true);
                      }}
                      onBlur={() => setSearchFocused(false)}
                      onChange={(e) => {
                        setHeaderSearch(e.target.value);
                        setSearchOpen(true);
                      }}
                      placeholder={tr('Tìm kiếm khoá học', 'Search courses')}
                      aria-label={tr('Tìm học phần hoặc bài thi trực tuyến', 'Search courses or exams')}
                      className={`h-full min-w-0 bg-[#19737D] dark:bg-teal-900/90 text-white placeholder:text-white/85 placeholder:italic text-[13px] focus:outline-none rounded-[1.5px] border-0 transition-all duration-200 ${
                        isSearchExpanded
                          ? 'w-44 sm:w-52 px-3.5 opacity-100 pointer-events-auto'
                          : 'w-0 px-0 opacity-0 pointer-events-none'
                      }`}
                    />
                  );
                })()}
                <button
                  type="submit"
                  className="w-11 h-full bg-[#F26522] hover:bg-[#d95314] text-white flex items-center justify-center transition-colors shrink-0 rounded-[1.5px] cursor-pointer"
                  title={tr('Tìm kiếm', 'Search')}
                  aria-label={tr('Tìm kiếm', 'Search')}
                >
                  <Search className="w-4 h-4" />
                </button>
              </form>

              {searchOpen && headerSearch.trim() && (
                <div className="absolute right-0 top-full mt-1 w-80 bg-white border border-[#CCCCCC] rounded-[1.5px] shadow-md z-50 overflow-hidden text-[#333333]">
                  {searchResults.courses.length === 0 && searchResults.quizzes.length === 0 ? (
                    <div className="p-4 text-xs text-slate-400 text-center">
                      {tr(
                        `Không tìm thấy học phần hoặc bài thi khớp "${headerSearch}".`,
                        `No courses or quizzes matching "${headerSearch}".`
                      )}
                    </div>
                  ) : (
                    <div className="max-h-80 overflow-y-auto divide-y divide-[#EEEEEE]">
                      {searchResults.quizzes.map((qz) => (
                        <button
                          key={qz.Quiz_ID}
                          onClick={() => {
                            openQuizById(qz.Quiz_ID);
                            setHeaderSearch('');
                            setSearchOpen(false);
                          }}
                          className="w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 text-[#333333] hover:text-[#005F69] transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-[#F26522] uppercase">
                              {tr('Bài thi trực tuyến', 'Online Exam')}
                            </div>
                            <div className="text-xs font-semibold truncate">{qz.Title}</div>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </button>
                      ))}
                      {searchResults.courses.map((c) => (
                        <button
                          key={c.Course_ID}
                          onClick={() => {
                            navigate('courseDetail', c.Course_ID);
                            setHeaderSearch('');
                            setSearchOpen(false);
                          }}
                          className="w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 text-[#333333] hover:text-[#005F69] transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-[11px] font-semibold text-[#005F69]">
                              {tr('Học phần', 'Course')} · {c.Credits} {tr('TC', 'Cr')}
                            </div>
                            <div className="text-xs font-semibold truncate">{formatCourseDisplayName(c)}</div>
                          </div>
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </nav>
        </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden fixed inset-0 z-40 bg-black/45"
        />
      )}
      <aside
        className={`lg:hidden fixed top-0 left-0 z-50 h-screen w-[260px] bg-white dark:bg-slate-900 border-r border-[#CCCCCC] dark:border-slate-800 rounded-[1.5px] flex flex-col justify-between transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div>
          <div className="px-4 h-14 bg-[#005F69] text-white flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src="/assets/aistudio/logo_e9593f3a.png"
                alt="GoalTrack"
                className="w-7 h-7 object-contain bg-white p-0.5 shrink-0 rounded-[1.5px]"
              />
              <span className="font-bold text-sm truncate">GoalTrack</span>
            </div>
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="p-1 text-white/80 hover:text-[#FFD6BD] transition-colors cursor-pointer"
              aria-label={tr('Đóng menu', 'Close menu')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3 space-y-1">
            {navItems.map(({ id, label, renderIcon }) => {
              const active =
                view === id ||
                ((view === 'courseDetail' || view === 'courseStudio') && id === 'courses') ||
                (view === 'quizEditor' && id === 'quiz');
              return (
                <button
                  key={id}
                  onClick={() => (id === 'quiz' ? openQuizCenterForCourse('ALL') : navigate(id))}
                  className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-[1.5px] text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#F26522] hover:bg-[#d95314] text-white'
                      : 'text-[#333333] dark:text-slate-300 hover:text-[#005F69] dark:hover:text-teal-300'
                  }`}
                >
                  {renderIcon('w-4 h-4 shrink-0')}
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="p-3 border-t border-[#E5E5E5] space-y-2">
          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => setLang('vi')}
              className={`py-1.5 px-2 rounded-[1.5px] border font-semibold cursor-pointer ${
                lang === 'vi'
                  ? 'bg-[#F26522] border-[#F26522] text-white'
                  : 'bg-white border-[#CCCCCC] text-[#333333]'
              }`}
            >
              Vietnamese (vi)
            </button>
            <button
              type="button"
              onClick={() => setLang('en')}
              className={`py-1.5 px-2 rounded-[1.5px] border font-semibold cursor-pointer ${
                lang === 'en'
                  ? 'bg-[#F26522] border-[#F26522] text-white'
                  : 'bg-white border-[#CCCCCC] text-[#333333]'
              }`}
            >
              English (en)
            </button>
          </div>
          <button
            onClick={() => {
              setMobileMenuOpen(false);
              openAddCourse();
            }}
            className="w-full py-2 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] text-white text-xs font-bold flex items-center justify-center transition-colors cursor-pointer"
          >
            {tr('Thêm học phần', 'Add course')}
          </button>
        </div>
      </aside>

      {/* TIER 3: Breadcrumb Strip + Lime Green Action Button */}
      <div className="bg-white dark:bg-[#0B1117] shrink-0 px-4 sm:px-6 pt-3 pb-1 flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[#555555] dark:text-slate-400">
          {breadcrumbSegments.map((seg, idx) => {
            const isLast = idx === breadcrumbSegments.length - 1;
            return (
              <span key={`${seg.label}-${idx}`} className="inline-flex items-center gap-1.5">
                {idx > 0 && <ChevronRight className="w-3 h-3 text-[#999999] shrink-0" />}
                {seg.onClick && !isLast ? (
                  <button
                    onClick={seg.onClick}
                    className="text-[#555555] dark:text-slate-300 hover:text-[#005F69] dark:hover:text-teal-300 font-normal transition-colors cursor-pointer"
                  >
                    {seg.label}
                  </button>
                ) : (
                  <span className={isLast ? 'font-normal text-[#333333] dark:text-slate-100' : ''}>
                    {seg.label}
                  </span>
                )}
              </span>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <button
            onClick={openAddCourse}
            className="hidden sm:inline-flex items-center px-3 py-1.5 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            {tr('Thêm học phần', 'Add course')}
          </button>
        </div>
      </div>

      {/* Main Content Viewport */}
      <main key={view + (selectedCourseId ?? '')} className="view-enter flex-1 px-4 sm:px-6 py-4 w-full">
        {view === 'dashboard' && (
          <DashboardView
            data={data}
            metrics={metrics}
            onOpenCourse={(id) => navigate('courseDetail', id)}
            onOpenCourseGrades={openCourseGrades}
            onOpenCourseSection={openCourseSection}
            onOpenCourses={() => navigate('courses')}
            onOpenSchedule={() => navigate('schedule')}
            onOpenQuizzes={() => openQuizCenterForCourse('ALL')}
            onOpenQuiz={openQuizById}
            onOpenLecturers={() => navigate('lecturers')}
            onOpenSettings={() => navigate('settings')}
            onAddSemester={() => setSemesterModal({ open: true, editing: null })}
            onAddCourse={openAddCourse}
            onEditProfile={() => setProfileModalOpen(true)}
            onUpdateSettings={updateSettings}
          />
        )}

        {view === 'schedule' && (
          <ScheduleView
            data={data}
            metrics={metrics}
            onAddPlan={(prefillDate, prefillCourseId) =>
              setStudyPlanModal({ open: true, editing: null, prefillDate, prefillCourseId })
            }
            onEditPlan={(plan) => setStudyPlanModal({ open: true, editing: plan })}
            onTogglePlanDone={handleTogglePlanDone}
            onMovePlanDate={handleMovePlanDate}
            onDeletePlan={handleDeleteStudyPlan}
            onOpenAddExam={(course) => {
              if (data.courses.length === 0) {
                showToast(
                  tr(
                    'Vui lòng thêm ít nhất 1 học phần trước khi tạo lịch thi.',
                    'Please add at least 1 course before creating an exam schedule.'
                  ),
                  'orange'
                );
                return;
              }
              setExamModal({ open: true, course: course ?? null });
            }}
            onDeleteExam={handleDeleteCourseExam}
            onUpdateCourseExam={handleUpdateCourseExam}
            onOpenCourse={(id) => navigate('courseDetail', id)}
          />
        )}

        {view === 'courses' && (
          <CoursesView
            data={data}
            metrics={metrics}
            selectedSemesterId={selectedSemesterId}
            onSelectSemester={setSelectedSemesterId}
            onOpenDashboard={() => navigate('dashboard')}
            onOpenCourse={(id) => navigate('courseDetail', id)}
            onOpenCourseGrades={openCourseGrades}
            onOpenCourseSection={openCourseSection}
            onOpenCourseQuizzes={(courseId) => openQuizCenterForCourse(courseId)}
            onSelectQuiz={openQuizById}
            onOpenSchedule={() => navigate('schedule')}
            onOpenLecturers={() => navigate('lecturers')}
            onOpenSettings={() => navigate('settings')}
            onAddSemester={() => setSemesterModal({ open: true, editing: null })}
            onEditSemester={(sem) => setSemesterModal({ open: true, editing: sem })}
            onDeleteSemester={handleDeleteSemester}
            onAddCourse={openAddCourse}
            onEditCourse={(c) => openCourseStudio('edit_course', c.Course_ID)}
            onDeleteCourse={handleDeleteCourse}
            onMoveCourse={handleMoveCourse}
            onAssignLecturer={handleAssignLecturer}
          />
        )}

        {view === 'materials' && (
          <MaterialsCenterView
            data={data}
            onGoDashboard={() => navigate('dashboard')}
            onOpenCourses={() => navigate('courses')}
            onOpenCourse={(cid) => navigate('courseDetail', cid, { courseSubView: 'lms' })}
            onOpenCourseGrades={openCourseGrades}
            onOpenCourseSection={openCourseSection}
            onOpenQuiz={openQuizById}
            onOpenSchedule={() => navigate('schedule')}
            onOpenLecturers={() => navigate('lecturers')}
            onOpenFriends={() => navigate('friends')}
            onOpenSettings={() => navigate('settings')}
            onAddCourse={openAddCourse}
            onSaveMaterial={handleSaveMaterial}
            onToggleMaterialDone={handleToggleMaterialDone}
            onToggleMaterialPin={handleToggleMaterialPin}
            onDeleteMaterial={handleDeleteMaterial}
            onDeleteMaterialsBulk={handleDeleteMaterialsBulk}
            onShareMaterial={(mat, crs) => {
              if (crs) {
                openShareMaterial(mat, crs);
              } else {
                const fallbackCourse = data.courses[0];
                if (fallbackCourse) openShareMaterial(mat, fallbackCourse);
              }
            }}
          />
        )}

        {view === 'courseStudio' && (
          <CourseStudioView
            data={data}
            initialTool={studioConfig.tool}
            initialCourseId={studioConfig.courseId}
            onGoDashboard={() => navigate('dashboard')}
            onOpenCourses={() => navigate('courses')}
            onOpenCourse={(cid) => navigate('courseDetail', cid, { courseSubView: 'lms' })}
            onOpenCourseGrades={openCourseGrades}
            onOpenCourseSection={openCourseSection}
            onOpenQuiz={openQuizById}
            onOpenSchedule={() => navigate('schedule')}
            onOpenLecturers={() => navigate('lecturers')}
            onOpenSettings={() => navigate('settings')}
            onCreateCourse={handleCreateCourseFromStudio}
            onSaveCourse={handleSaveCourse}
            onCreateSemester={handleCreateSemesterFromStudio}
            onSaveTopic={handleSaveTopic}
            onDeleteTopic={handleDeleteTopic}
            onReorderTopics={handleReorderCourseTopics}
            onMoveCourseActivity={handleMoveCourseActivity}
            onSaveMaterial={handleSaveMaterial}
            onCloneCourse={handleCloneCourse}
            onImportCourseBackup={handleImportCourseBackup}
            onAddQuestionBankItems={handleAddQuestionBankItems}
            onDeleteQuestionBankItem={handleDeleteQuestionBankItem}
            onClearQuestionBankCategory={handleClearQuestionBankCategory}
            onCreateQuizFromBank={handleCreateQuizFromBank}
            onOpenQuizEditor={(cid, sec) => openQuizEditorPage(null, cid, sec)}
          />
        )}

        {view === 'courseDetail' && activeCourse && courseSubView === 'lms' && (
          <CourseLmsView
            course={activeCourse}
            data={data}
            scrollToSectionTarget={targetCourseSection}
            onGoDashboard={() => navigate('dashboard')}
            onOpenCourses={() => navigate('courses')}
            onOpenCourse={(cid) => navigate('courseDetail', cid, { courseSubView: 'lms' })}
            onOpenGrades={(cid) => openCourseGrades(cid || activeCourse.Course_ID)}
            onEditCourseMeta={(c) => openCourseStudio('edit_course', c.Course_ID)}
            onOpenQuiz={openQuizById}
            onCreateQuizForCourse={(cid, secName) => openQuizEditorPage(null, cid, secName)}
            onEditQuiz={(qz) => openQuizEditorPage(qz)}
            onOpenSchedule={() => navigate('schedule')}
            onOpenLecturers={() => navigate('lecturers')}
            onOpenFriends={() => navigate('friends')}
            onOpenMaterialsCenter={() => navigate('materials')}
            onOpenSettings={() => navigate('settings')}
            onSaveTopic={handleSaveTopic}
            onDeleteTopic={handleDeleteTopic}
            onReorderTopics={handleReorderCourseTopics}
            onMoveCourseActivity={handleMoveCourseActivity}
            onSaveMaterial={handleSaveMaterial}
            onToggleMaterialDone={handleToggleMaterialDone}
            onToggleMaterialPin={handleToggleMaterialPin}
            onDeleteMaterial={handleDeleteMaterial}
            onToggleQuizDone={handleToggleQuizDone}
            onShareMaterial={(mat) => openShareMaterial(mat, activeCourse)}
            onShareQuiz={openShareQuiz}
            onShareCourse={openShareCourse}
          />
        )}

        {view === 'courseDetail' && activeCourse && courseSubView === 'grades' && (
          <CourseDetailView
            course={activeCourse}
            data={data}
            onBack={() => navigate('courses')}
            onOpenCourseContent={() =>
              navigate('courseDetail', activeCourse.Course_ID, { courseSubView: 'lms' })
            }
            onEditCourseMeta={(c) => openCourseStudio('edit_course', c.Course_ID)}
            onUpdateCourse={handleUpdateCourse}
            onAddGradeGroup={handleAddGradeGroup}
            onUpdateGradeGroup={handleUpdateGradeGroup}
            onDeleteGradeGroup={handleDeleteGradeGroup}
            onAddGradeItem={handleAddGradeItem}
            onUpdateGradeItem={handleUpdateGradeItem}
            onDeleteGradeItem={handleDeleteGradeItem}
            onReorderGradeItems={handleReorderGradeItems}
            onOpenLecturers={() => navigate('lecturers')}
            onOpenQuiz={openQuizById}
            onCreateQuizForCourse={(cid) => openQuizEditorPage(null, cid)}
            onEditQuiz={(qz) => openQuizEditorPage(qz)}
          />
        )}

        {view === 'quiz' && (
          <QuizCenterView
            data={data}
            selectedQuizId={selectedQuizId}
            selectedCourseFilterId={quizCourseFilterId}
            onSelectQuiz={(qid) => setSelectedQuizId(qid)}
            onOpenQuizEditor={(qz, prefillCid) => openQuizEditorPage(qz, prefillCid)}
            onDeleteQuiz={handleDeleteQuiz}
            onSaveAttempt={handleSaveQuizAttempt}
            onSyncScoreToCourse={handleSyncQuizScoreToCourse}
            onOpenCourse={(cid) => navigate('courseDetail', cid, { courseSubView: 'lms' })}
            onOpenCourseGrades={openCourseGrades}
            onOpenCourseSection={openCourseSection}
            onToggleQuizDone={handleToggleQuizDone}
            onModeChange={handleQuizModeChange}
            onNavigateView={(target) =>
              target === 'quiz' ? openQuizCenterForCourse('ALL') : navigate(target)
            }
            notificationCount={notifications.length}
            onShareQuiz={openShareQuiz}
            onOpenFriends={() => navigate('friends')}
          />
        )}

        {view === 'quizEditor' && (
          <QuizEditorModal
            key={quizEditorState.editing?.Quiz_ID || `new_${quizEditorState.prefillCourseId || ''}_${quizEditorState.prefillSectionName || ''}`}
            initialQuiz={quizEditorState.editing}
            initialQuestions={
              quizEditorState.editing
                ? (data.quizQuestions || []).filter((q) => q.Quiz_ID === quizEditorState.editing?.Quiz_ID)
                : []
            }
            courses={data.courses}
            gradeItems={data.gradeItems}
            defaultCourseId={quizEditorState.prefillCourseId}
            defaultSectionName={quizEditorState.prefillSectionName}
            onClose={closeQuizEditorPage}
            onSave={handleSaveQuiz}
          />
        )}

        {view === 'lecturers' && (
          <LecturersView
            data={data}
            onAddLecturer={() => setLecturerModal({ open: true, editing: null })}
            onEditLecturer={(lec) => setLecturerModal({ open: true, editing: lec })}
            onDeleteLecturer={handleDeleteLecturer}
            onReorderLecturers={handleReorderLecturers}
            onOpenCourse={(id) => navigate('courseDetail', id)}
          />
        )}

        {view === 'friends' && activeAccount && (
          <FriendsShareView
            data={data}
            activeAccount={activeAccount}
            allAccounts={allAccounts}
            friendRequests={friendRequests}
            sharedItems={sharedItems}
            onGoDashboard={() => navigate('dashboard')}
            onOpenCourses={() => navigate('courses')}
            onOpenCourse={(cid) => navigate('courseDetail', cid, { courseSubView: 'lms' })}
            onOpenCourseGrades={openCourseGrades}
            onOpenCourseSection={openCourseSection}
            onOpenQuiz={openQuizById}
            onOpenSchedule={() => navigate('schedule')}
            onOpenMaterials={() => navigate('materials')}
            onOpenLecturers={() => navigate('lecturers')}
            onOpenSettings={() => navigate('settings')}
            onSendFriendRequest={handleSendFriendRequest}
            onRespondFriendRequest={handleRespondFriendRequest}
            onRemoveFriendOrRequest={handleRemoveFriendOrRequest}
            onImportSharedItem={handleImportSharedItem}
            onDeleteShareRecord={handleDeleteShareRecord}
            onActivateCredentials={handleActivateCredentials}
            onSwitchAccount={handleSwitchAccount}
            onOpenChatWithFriend={(friend) => {
              const roomId = buildDmRoomId(
                getChatIdentityKey(data.profile, activeAccount),
                getChatIdentityKey(friend.profile, friend)
              );
              setRequestedChatRoomId(roomId);
              setChatOpen(true);
            }}
          />
        )}

        {view === 'settings' && (
          <SettingsView
            data={data}
            metrics={metrics}
            onUpdateSettings={updateSettings}
            onResetScale={() => {
              setData((prev) => ({ ...prev, scaleTable: DEFAULT_UEH_SCALE.map((t) => ({ ...t })) }));
              showToast(tr('Đã khôi phục bảng quy đổi mặc định.', 'Default grading scale restored.'));
            }}
            onResetAllDemoData={() => {
              setConfirmState({
                open: true,
                title: tr('Nạp dữ liệu mẫu', 'Load sample data'),
                message: tr(
                  'Thao tác này sẽ thay thế danh sách học kỳ, môn học, bài kiểm tra và giảng viên hiện tại bằng bộ dữ liệu mẫu, đồng thời vẫn giữ nguyên hồ sơ sinh viên của bạn.',
                  'This will replace your current semesters, courses, exams, and lecturers with sample data while keeping your student profile.'
                ),
                onConfirm: () => {
                  const seed = createInitialSeedData();
                  setData((prev) => ({
                    ...seed,
                    onboardingCompleted: true,
                    profile: prev.profile.fullName.trim() ? prev.profile : seed.profile,
                  }));
                  setSelectedSemesterId('ALL');
                  setSelectedCourseId(null);
                  setSelectedQuizId(null);
                  setView('dashboard');
                  setConfirmState(null);
                  showToast(tr('Đã nạp dữ liệu mẫu.', 'Sample data loaded.'));
                },
              });
            }}
          />
        )}
      </main>

      {/* Footer Bar — flush with white frame edges & centered */}
      <footer className="bg-[#005F69] text-white/95 text-xs py-3 px-4 sm:px-6 mt-8 shrink-0 flex flex-col items-center justify-center text-center gap-0.5">
        <div className="font-normal">
          {tr(
            'Website học tập và luyện thi độc lập, không phải hệ thống LMSE chính thức của UEH.',
            'Independent study and quiz preparation platform, not an official UEH LMSE system.'
          )}
        </div>
        <div className="text-white/80 text-[11px]">
          {data.profile.studentId ? `${tr('MSSV', 'Student ID')} ${data.profile.studentId} · ` : ''}
          {data.profile.fullName}
        </div>
      </footer>
      </div>

      {/* Modals */}
      {profileModalOpen && (
        <StudentProfileModal
          profile={data.profile}
          accountEmail={activeAccount?.email || data.profile.email}
          lockProfileIdentity={Boolean(activeAccount && data.onboardingCompleted)}
          onClose={() => setProfileModalOpen(false)}
          onSave={handleSaveProfile}
        />
      )}

      {semesterModal.open && (
        <SemesterModal
          initial={semesterModal.editing}
          onClose={() => setSemesterModal({ open: false, editing: null })}
          onSave={handleSaveSemester}
        />
      )}

      {lecturerModal.open && (
        <LecturerModal
          initial={lecturerModal.editing}
          onClose={() => setLecturerModal({ open: false, editing: null })}
          onSave={handleSaveLecturer}
        />
      )}

      {studyPlanModal.open && (
        <StudyPlanModal
          initial={studyPlanModal.editing}
          courses={data.courses}
          prefillDate={studyPlanModal.prefillDate}
          prefillCourseId={studyPlanModal.prefillCourseId}
          onClose={() => setStudyPlanModal({ open: false, editing: null })}
          onSave={handleSaveStudyPlan}
        />
      )}

      {examModal.open && (
        <ExamScheduleModal
          initialCourse={examModal.course}
          courses={data.courses}
          onClose={() => setExamModal({ open: false, course: null })}
          onSave={handleSaveExamSchedule}
        />
      )}

      {shareDraft && activeAccount && (
        <ShareItemModal
          draft={shareDraft}
          senderAccount={activeAccount}
          friends={connectedFriends}
          onSendToFriends={handleSendShareToFriends}
          onGoToFriends={() => {
            setShareDraft(null);
            navigate('friends');
          }}
          onClose={() => setShareDraft(null)}
        />
      )}

      {/* Custom Confirm Dialog */}
      {confirmState?.open && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 max-w-md w-full overflow-hidden shadow-md">
            <div className="px-5 py-3 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#DCDCDC] dark:border-slate-700">
              <h3 className="text-sm font-bold text-[#333333] dark:text-slate-100">{confirmState.title}</h3>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#555555] dark:text-slate-300 leading-relaxed">{confirmState.message}</p>
              <div className="flex justify-end gap-2 mt-5">
                <button
                  onClick={() => setConfirmState(null)}
                  className="px-4 py-1.5 rounded-[1.5px] border border-[#CCCCCC] text-xs font-semibold text-[#333333] hover:border-[#005F69] hover:text-[#005F69] transition-colors cursor-pointer"
                >
                  {tr('Hủy', 'Cancel')}
                </button>
                <button
                  onClick={confirmState.onConfirm}
                  className="px-4 py-1.5 rounded-[1.5px] bg-[#C9302C] hover:bg-[#AC2925] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  {tr('Xác nhận', 'Confirm')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-5 left-5 z-50 px-4 py-2.5 rounded-[1.5px] text-xs font-semibold text-white shadow-md ${
            toast.tone === 'danger' ? 'bg-ueh-danger' : 'bg-[#F26522]'
          }`}
        >
          {toast.message}
        </div>
      )}

      {/* UEH LMS Floating Orange Back-to-Top Circular Button (stacked cleanly above Chat FAB) */}
      {showScrollTop && !chatOpen && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          className="fixed bottom-[72px] right-5 z-40 w-10 h-10 rounded-full bg-[#F26522] hover:bg-[#d95314] text-white flex items-center justify-center shadow-md transition-colors cursor-pointer"
          title={tr('Lên đầu trang', 'Back to top')}
          aria-label={tr('Lên đầu trang', 'Back to top')}
        >
          <ArrowUp className="w-5 h-5" />
        </button>
      )}

      {/* Real-time Chat Floating Action Button (FAB) & Drawer */}
      {!(
        view === 'quiz' &&
        (quizBreadcrumbInfo.mode === 'attempt' ||
          quizBreadcrumbInfo.mode === 'summary' ||
          quizBreadcrumbInfo.mode === 'examResult')
      ) && (
        <ChatWidget
          profile={data.profile}
          activeAccount={activeAccount}
          friends={connectedFriends}
          courses={data.courses}
          courseTopics={data.courseTopics || []}
          courseMaterials={data.courseMaterials || []}
          quizzes={data.quizzes || []}
          quizQuestions={data.quizQuestions || []}
          isOpen={chatOpen}
          requestedRoomId={requestedChatRoomId}
          onToggleOpen={setChatOpen}
          onClearRequestedRoom={() => setRequestedChatRoomId(null)}
          onOpenFriends={() => navigate('friends')}
          onImportSharedItem={handleImportSharedItem}
        />
      )}

      {/* Fullscreen Blurred Navigation Overlay */}
      {isNavigating && (
        <div
          className="fixed inset-0 z-[70] bg-ueh-bg/65 backdrop-blur-md flex items-center justify-center"
          aria-busy="true"
          aria-label={tr('Đang chuyển trang', 'Loading page')}
        >
          <div className="relative flex items-center justify-center w-12 h-12">
            <div
              key={navCycleId}
              style={{ animationDuration: `${navSpinMs}ms` }}
              className="absolute inset-0 rounded-full border-[3px] border-ueh-teal/15 dark:border-teal-400/15 border-t-ueh-teal dark:border-t-teal-400 border-r-ueh-orange nav-spin-ring"
            />
          </div>
        </div>
      )}
    </div>
  );
}
