import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Filter,
  Flag,
  LayoutGrid,
  Lock,
  Pencil,
  Power,
  Save,
  Search,
  Share2,
  ShieldAlert,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  Course,
  GradeItem,
  PortalData,
  PortalView,
  Quiz,
  QuizAttempt,
  QuizAttemptAnswer,
  QuizQuestion,
} from '../types/academic';
import {
  computeQuizFinalGrade,
  createQuizAttemptSession,
  evaluateQuizAttempt,
  extractDragDropBlankNumbers,
  formatDateTimeVN,
  formatDurationHMS,
  formatMoodleDateTime,
  getQuizAvailability,
  isQuestionAnswered,
  isQuestionCorrect,
  sortQuizzesChronological,
} from '../utils/quizParser';
import { useAppLanguage } from '../utils/i18n';
import {
  fmtScore,
  formatCourseDisplayName,
  getInitials,
  localizeExamFormat,
  localizeGradeCategory,
} from '../utils/uehGrading';
import { FloatingMenu } from './FloatingMenu';
import { MathText } from './MathText';
import {
  MoodleCourseBannerPattern,
  MoodleDropdown,
  MoodleNavigationBlock,
} from './MoodleBlocks';
import { MoodleOverviewAsteriskBlockIcon, MoodleQuizBlockIcon } from './MoodleIcons';

export type QuizSubViewMode = 'hub' | 'intro' | 'attempt' | 'summary' | 'review' | 'examResult';

interface QuizCenterViewProps {
  data: PortalData;
  selectedQuizId: string | null;
  selectedCourseFilterId?: string;
  onSelectQuiz: (quizId: string | null) => void;
  onOpenQuizEditor: (quiz: Quiz | null, prefillCourseId?: string) => void;
  onDeleteQuiz: (quizId: string) => void;
  onSaveAttempt: (attempt: QuizAttempt) => void;
  onSyncScoreToCourse: (courseId: string, targetId: string, score10: number) => void;
  onOpenCourse: (courseId: string) => void;
  onOpenCourseGrades?: (courseId: string) => void;
  onOpenCourseSection?: (courseId: string, sectionName: string) => void;
  onToggleQuizDone?: (quizId: string) => void;
  onModeChange?: (mode: QuizSubViewMode, quizTitle?: string, course?: Course | null) => void;
  onNavigateView?: (view: PortalView) => void;
  notificationCount?: number;
  onShareQuiz?: (quiz: Quiz) => void;
  onOpenFriends?: () => void;
}

const OPTION_LABELS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function formatCommaDecimal(n: number): string {
  return n.toFixed(2).replace('.', ',');
}

interface BatteryManagerLike extends EventTarget {
  level: number;
  charging: boolean;
}

function formatTaskbarTime(ms: number): string {
  const d = new Date(ms);
  let hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${hours}:${mins} ${ampm}`;
}

function formatTaskbarDateVN(ms: number): string {
  const d = new Date(ms);
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function TaskbarClockInfo() {
  const [ms, setMs] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="flex flex-col items-end justify-center leading-[1.15] text-[11px] text-[#F3F3F3] tabular-nums px-1">
      <span>{formatTaskbarTime(ms)}</span>
      <span>{formatTaskbarDateVN(ms)}</span>
    </div>
  );
}

function formatCountdownTimer(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function calcAttemptRemainingSec(startedAt: string, timeLimitMin: number, now: number): number | null {
  if (!timeLimitMin || timeLimitMin <= 0) return null;
  const startMs = new Date(startedAt).getTime();
  if (Number.isNaN(startMs)) return null;
  const limitEndMs = startMs + timeLimitMin * 60 * 1000;
  return Math.max(0, Math.ceil((limitEndMs - now) / 1000));
}

function AttemptTimerBadge({
  attemptId,
  startedAt,
  timeLimitMin,
  autoSubmit,
  onExpire,
  variant = 'box',
  stickyTopClass = 'top-[121px]',
}: {
  attemptId: string;
  startedAt: string;
  timeLimitMin: number;
  autoSubmit: boolean;
  onExpire: () => void;
  variant?: 'box' | 'inline';
  stickyTopClass?: string;
}) {
  const { tr } = useAppLanguage();
  const [remainingSec, setRemainingSec] = useState<number | null>(() =>
    calcAttemptRemainingSec(startedAt, timeLimitMin, Date.now())
  );
  const onExpireRef = useRef(onExpire);
  onExpireRef.current = onExpire;
  const expiredAttemptRef = useRef<string | null>(null);

  useEffect(() => {
    const sync = () => {
      const rem = calcAttemptRemainingSec(startedAt, timeLimitMin, Date.now());
      setRemainingSec(rem);
      if (autoSubmit && rem === 0 && expiredAttemptRef.current !== attemptId) {
        expiredAttemptRef.current = attemptId;
        onExpireRef.current();
      }
    };
    sync();
    if (!timeLimitMin || timeLimitMin <= 0) return;
    const id = window.setInterval(sync, 1000);
    return () => window.clearInterval(id);
  }, [attemptId, startedAt, timeLimitMin, autoSubmit]);

  if (remainingSec === null) return null;

  const timerPill = (
    <div
      className={`pointer-events-auto inline-flex items-center gap-2 rounded-[1.5px] bg-[#CE4A22] text-white font-bold tabular-nums select-none shadow-sm ${
        variant === 'inline' ? 'px-2.5 py-1 text-[12px]' : 'px-3 py-1.5 text-[13.5px]'
      }`}
    >
      <svg
        viewBox="0 0 20 20"
        className={variant === 'inline' ? 'w-3.5 h-3.5 shrink-0' : 'w-4 h-4 shrink-0'}
        aria-hidden="true"
      >
        <circle cx="10" cy="10" r="9" fill="#FFFFFF" />
        <path
          d="M10 4.5V10L13.5 12"
          stroke="#CE4A22"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          fill="none"
        />
      </svg>
      <span>
        {tr('Thời gian còn lại', 'Time left')} {formatCountdownTimer(remainingSec)}
      </span>
    </div>
  );

  if (variant === 'inline') {
    return timerPill;
  }

  return (
    <div className={`sticky ${stickyTopClass} z-[25] flex justify-end pointer-events-none`}>
      {timerPill}
    </div>
  );
}

export function QuizCenterView({
  data,
  selectedQuizId,
  selectedCourseFilterId,
  onSelectQuiz,
  onOpenQuizEditor,
  onDeleteQuiz,
  onSaveAttempt,
  onSyncScoreToCourse,
  onOpenCourse,
  onOpenCourseGrades,
  onOpenCourseSection,
  onToggleQuizDone,
  onModeChange,
  onNavigateView,
  notificationCount = 0,
  onShareQuiz,
  onOpenFriends,
}: QuizCenterViewProps) {
  const { lang, setLang, tr } = useAppLanguage();
  const quizzes = data.quizzes || [];
  const allQuestions = data.quizQuestions || [];
  const allAttempts = data.quizAttempts || [];

  const [openExamNavGroup, setOpenExamNavGroup] = useState<'courses' | 'community' | null>(null);
  const [examLangMenuOpen, setExamLangMenuOpen] = useState(false);
  const examDesktopNavRef = useRef<HTMLDivElement | null>(null);

  const formatMinutesAsMoodleDuration = (mins: number): string => {
    if (mins <= 0) return tr('Không giới hạn', 'Unlimited');
    return `${mins} ${tr('phút', mins === 1 ? 'minute' : 'minutes')}`;
  };

  const [courseFilter, setCourseFilter] = useState<string>(selectedCourseFilterId || 'ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'open' | 'upcoming' | 'closed'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [mode, setMode] = useState<QuizSubViewMode>(selectedQuizId ? 'intro' : 'hub');
  const [activeAttemptId, setActiveAttemptId] = useState<string | null>(null);
  const [reviewAttemptId, setReviewAttemptId] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(0);
  const [focusedQuestionId, setFocusedQuestionId] = useState<string | null>(null);
  const [startConfirmOpen, setStartConfirmOpen] = useState(false);
  const [examPrepSecondsLeft, setExamPrepSecondsLeft] = useState<number | null>(null);
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);
  const [exitExamConfirmOpen, setExitExamConfirmOpen] = useState(false);
  const [pendingNavTarget, setPendingNavTarget] = useState<PortalView | null>(null);
  const [examResultCountdown, setExamResultCountdown] = useState(30);
  const [isNativeFullscreen, setIsNativeFullscreen] = useState(() =>
    Boolean(typeof document !== 'undefined' && document.fullscreenElement)
  );
  const [batteryState, setBatteryState] = useState<{ level: number; charging: boolean }>({
    level: 1,
    charging: true,
  });
  const [syncTargetId, setSyncTargetId] = useState<string>('');
  const [doneQuizIds, setDoneQuizIds] = useState<Record<string, boolean>>({});
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [zoomedImageUrl, setZoomedImageUrl] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const questionRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const examShellScrollRef = useRef<HTMLDivElement | null>(null);

  const scrollAttemptToTop = () => {
    examShellScrollRef.current?.scrollTo({ top: 0, behavior: 'auto' });
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  useEffect(() => {
    if (mode !== 'attempt') {
      setMobileNavOpen(false);
    }
  }, [mode]);

  useEffect(() => {
    if (!openExamNavGroup && !examLangMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        examDesktopNavRef.current &&
        !examDesktopNavRef.current.contains(event.target as Node)
      ) {
        setOpenExamNavGroup(null);
        setExamLangMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [openExamNavGroup, examLangMenuOpen]);

  useEffect(() => {
    if (mode !== 'hub' && mode !== 'intro') return;
    setNowMs(Date.now());
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [mode]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsNativeFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  useEffect(() => {
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManagerLike> };
    if (typeof nav.getBattery !== 'function') return;
    let mounted = true;
    let batteryRef: BatteryManagerLike | null = null;
    const syncBattery = () => {
      if (!mounted || !batteryRef) return;
      setBatteryState({
        level: Number.isFinite(batteryRef.level) ? batteryRef.level : 1,
        charging: Boolean(batteryRef.charging),
      });
    };
    nav
      .getBattery()
      .then((bat) => {
        if (!mounted) return;
        batteryRef = bat;
        syncBattery();
        bat.addEventListener('levelchange', syncBattery);
        bat.addEventListener('chargingchange', syncBattery);
      })
      .catch(() => {});

    return () => {
      mounted = false;
      if (batteryRef) {
        batteryRef.removeEventListener('levelchange', syncBattery);
        batteryRef.removeEventListener('chargingchange', syncBattery);
      }
    };
  }, []);

  const [pickedDragChip, setPickedDragChip] = useState<{
    questionId: string;
    choiceId: string;
  } | null>(null);

  useEffect(() => {
    if (selectedCourseFilterId) {
      setCourseFilter(selectedCourseFilterId);
    }
  }, [selectedCourseFilterId]);

  useEffect(() => {
    if (!selectedQuizId) {
      setMode('hub');
      setActiveAttemptId(null);
      setReviewAttemptId(null);
    } else if (mode === 'hub') {
      setMode('intro');
    }
  }, [selectedQuizId]);

  const activeQuiz = useMemo(
    () => (selectedQuizId ? quizzes.find((q) => q.Quiz_ID === selectedQuizId) ?? null : null),
    [quizzes, selectedQuizId]
  );

  const activeQuizCourse = useMemo(
    () => (activeQuiz ? data.courses.find((c) => c.Course_ID === activeQuiz.Course_ID) ?? null : null),
    [activeQuiz, data.courses]
  );

  const onModeChangeRef = useRef(onModeChange);
  onModeChangeRef.current = onModeChange;

  useEffect(() => {
    onModeChangeRef.current?.(mode, activeQuiz?.Title, activeQuizCourse);
  }, [mode, activeQuiz?.Title, activeQuizCourse]);

  const activeQuizQuestions = useMemo(() => {
    if (!activeQuiz) return [];
    return allQuestions
      .filter((q) => q.Quiz_ID === activeQuiz.Quiz_ID)
      .sort((a, b) => a.Order_Index - b.Order_Index);
  }, [allQuestions, activeQuiz]);

  const activeQuizAttempts = useMemo(() => {
    if (!activeQuiz) return [];
    return allAttempts
      .filter((a) => a.Quiz_ID === activeQuiz.Quiz_ID)
      .sort((a, b) => b.Started_At.localeCompare(a.Started_At));
  }, [allAttempts, activeQuiz]);

  const inProgressAttempt = useMemo(
    () => activeQuizAttempts.find((a) => a.Status === 'in_progress') ?? null,
    [activeQuizAttempts]
  );

  const currentAttempt = useMemo(() => {
    if (activeAttemptId) {
      return activeQuizAttempts.find((a) => a.Attempt_ID === activeAttemptId) ?? null;
    }
    return inProgressAttempt;
  }, [activeAttemptId, activeQuizAttempts, inProgressAttempt]);

  const reviewAttempt = useMemo(
    () => (reviewAttemptId ? activeQuizAttempts.find((a) => a.Attempt_ID === reviewAttemptId) ?? null : null),
    [reviewAttemptId, activeQuizAttempts]
  );

  const courseById = useMemo(() => {
    const map: Record<string, Course> = {};
    data.courses.forEach((c) => {
      map[c.Course_ID] = c;
    });
    return map;
  }, [data.courses]);

  const mcCourses = useMemo(
    () =>
      data.courses.filter(
        (c) => c.Exam_Format === 'Trắc nghiệm' || c.Exam_Format === 'Trắc nghiệm & Tự luận'
      ),
    [data.courses]
  );

  const filteredQuizzes = useMemo(() => {
    return sortQuizzesChronological(
      quizzes.filter((qz) => {
        if (courseFilter !== 'ALL' && qz.Course_ID !== courseFilter) return false;
        const avail = getQuizAvailability(qz, nowMs, lang);
        if (statusFilter !== 'ALL' && avail.code !== statusFilter) return false;
        if (searchQuery.trim()) {
          const c = courseById[qz.Course_ID];
          const hay = `${qz.Title} ${qz.Section_Name} ${qz.Description} ${c?.Course_Name || ''} ${c?.Course_Code || ''}`.toLowerCase();
          if (!hay.includes(searchQuery.trim().toLowerCase())) return false;
        }
        return true;
      })
    );
  }, [quizzes, courseFilter, statusFilter, searchQuery, nowMs, courseById, lang]);

  const isExamMode = activeQuiz?.Exam_Mode === 'exam';
  const isExamLocked = Boolean(
    isExamMode &&
      (((mode === 'attempt' || mode === 'summary') && currentAttempt) ||
        (mode === 'examResult' && reviewAttempt))
  );

  const enterFullscreenSafely = () => {
    try {
      const el = document.documentElement;
      if (el?.requestFullscreen && !document.fullscreenElement) {
        void el.requestFullscreen().catch(() => {});
      }
    } catch {
      // Browser/iframe blocked native fullscreen; fixed overlay still locks UI cleanly
    }
  };

  const exitFullscreenSafely = () => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().catch(() => {});
      }
    } catch {
      // Ignore fullscreen exit errors
    }
  };

  const exitExamAndReturnToIntro = (nextView?: PortalView) => {
    setExitExamConfirmOpen(false);
    setSubmitConfirmOpen(false);
    setPendingNavTarget(null);
    setActiveAttemptId(null);
    setReviewAttemptId(null);
    exitFullscreenSafely();
    setMode('intro');
    if (typeof nextView === 'string' && onNavigateView) {
      onNavigateView(nextView);
    }
  };

  useEffect(() => {
    if (!isExamLocked) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isExamLocked]);

  useEffect(() => {
    if (!isExamMode || (mode !== 'attempt' && mode !== 'summary') || currentAttempt?.Status !== 'in_progress') {
      return;
    }
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isExamMode, mode, currentAttempt?.Status]);

  useEffect(() => {
    if (mode !== 'examResult') return;
    if (examResultCountdown <= 0) {
      exitExamAndReturnToIntro();
      return;
    }
    const timer = window.setTimeout(() => {
      setExamResultCountdown((prev) => prev - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [mode, examResultCountdown]);

  const finalizeSubmitAttempt = (
    attempt: QuizAttempt,
    exitImmediately = false,
    nextView?: PortalView
  ) => {
    const evaluated = evaluateQuizAttempt(attempt, activeQuizQuestions);
    onSaveAttempt(evaluated);
    setSubmitConfirmOpen(false);
    setExitExamConfirmOpen(false);
    setPendingNavTarget(null);
    setActiveAttemptId(null);
    if (exitImmediately) {
      setReviewAttemptId(null);
      exitFullscreenSafely();
      setMode('intro');
      if (nextView && onNavigateView) {
        onNavigateView(nextView);
      }
      return;
    }
    setReviewAttemptId(evaluated.Attempt_ID);
    if (activeQuiz?.Exam_Mode === 'exam') {
      setExamResultCountdown(30);
      setMode('examResult');
    } else {
      setMode('review');
    }
  };

  useEffect(() => {
    setStartConfirmOpen(false);
    setExamPrepSecondsLeft(null);
    if (activeQuiz) {
      setSyncTargetId(activeQuiz.Target_Grade_Item_ID || '');
    }
  }, [activeQuiz?.Quiz_ID]);

  const launchNewOrResumeAttempt = () => {
    if (!activeQuiz) return;
    setStartConfirmOpen(false);
    setExamPrepSecondsLeft(null);
    setExitExamConfirmOpen(false);
    setSubmitConfirmOpen(false);
    if (activeQuiz.Exam_Mode === 'exam') {
      enterFullscreenSafely();
    }
    if (inProgressAttempt) {
      setActiveAttemptId(inProgressAttempt.Attempt_ID);
      setCurrentPage(0);
      setFocusedQuestionId(inProgressAttempt.Question_Order[0] ?? null);
      setMode('attempt');
      return;
    }
    const session = createQuizAttemptSession(activeQuiz, activeQuizQuestions);
    onSaveAttempt(session);
    setActiveAttemptId(session.Attempt_ID);
    setCurrentPage(0);
    setFocusedQuestionId(session.Question_Order[0] ?? null);
    setMode('attempt');
  };

  const launchAttemptRef = useRef(launchNewOrResumeAttempt);
  launchAttemptRef.current = launchNewOrResumeAttempt;

  useEffect(() => {
    if (mode !== 'intro') {
      if (examPrepSecondsLeft !== null) {
        setExamPrepSecondsLeft(null);
      }
      return;
    }
    if (examPrepSecondsLeft === null || !activeQuiz) return;
    if (examPrepSecondsLeft <= 0) {
      setExamPrepSecondsLeft(null);
      launchAttemptRef.current();
      return;
    }
    const timer = window.setTimeout(() => {
      setExamPrepSecondsLeft((prev) => (prev !== null ? prev - 1 : null));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [examPrepSecondsLeft, mode, activeQuiz?.Quiz_ID]);

  const handleConfirmStartAttempt = () => {
    if (!activeQuiz) return;
    setStartConfirmOpen(false);
    if (activeQuiz.Exam_Mode === 'exam') {
      if (mode !== 'intro') {
        setMode('intro');
      }
      enterFullscreenSafely();
      setExamPrepSecondsLeft(10);
      return;
    }
    launchNewOrResumeAttempt();
  };

  const startOrResumeAttempt = () => {
    if (!activeQuiz || examPrepSecondsLeft !== null) return;
    if (inProgressAttempt) {
      launchNewOrResumeAttempt();
      return;
    }
    setStartConfirmOpen(true);
  };

  const updateAttemptAnswer = (
    questionId: string,
    updater: (prev: QuizAttemptAnswer) => QuizAttemptAnswer
  ) => {
    if (!currentAttempt || currentAttempt.Status !== 'in_progress') return;
    setFocusedQuestionId(questionId);
    const prevAns: QuizAttemptAnswer = currentAttempt.Answers[questionId] || {
      selectedOptionIds: [],
      flagged: false,
    };
    const nextAns = updater(prevAns);
    onSaveAttempt({
      ...currentAttempt,
      Answers: {
        ...currentAttempt.Answers,
        [questionId]: nextAns,
      },
    });
  };

  const orderedAttemptQuestions = useMemo(() => {
    const qMap: Record<string, QuizQuestion> = {};
    activeQuizQuestions.forEach((q) => {
      qMap[q.Question_ID] = q;
    });
    const target = mode === 'review' ? reviewAttempt : currentAttempt;
    if (!target) return [];
    return target.Question_Order.map((qid) => qMap[qid]).filter((q): q is QuizQuestion => Boolean(q));
  }, [activeQuizQuestions, currentAttempt, reviewAttempt, mode]);

  const perPage = activeQuiz?.Questions_Per_Page || 0;
  const totalPages = perPage > 0 ? Math.max(1, Math.ceil(orderedAttemptQuestions.length / perPage)) : 1;
  const pagedQuestions =
    perPage > 0
      ? orderedAttemptQuestions.slice(currentPage * perPage, (currentPage + 1) * perPage)
      : orderedAttemptQuestions;

  const jumpToQuestion = (globalIndex: number, qid: string) => {
    setFocusedQuestionId(qid);
    const targetPage = perPage > 0 ? Math.floor(globalIndex / perPage) : 0;
    if (perPage > 0 && targetPage !== currentPage) {
      setCurrentPage(targetPage);
      requestAnimationFrame(() => {
        questionRefs.current[qid]?.scrollIntoView({ behavior: 'auto', block: 'center' });
      });
    } else {
      questionRefs.current[qid]?.scrollIntoView({ behavior: 'auto', block: 'center' });
    }
  };

  // ============================================================================
  // MODE 1: QUIZ HUB (MOODLE BLOCK + RIGHT NAVIGATION TREE)
  // ============================================================================
  if (mode === 'hub' || !activeQuiz) {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-9 space-y-5">
          {/* Highlighted MC Courses Quick Bar */}
          {mcCourses.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-[1.5px]">
              <div className="px-4 py-2.5 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#EAEAEA] dark:border-slate-700/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 flex items-center justify-center shrink-0">
                    <MoodleQuizBlockIcon className="w-7 h-7" />
                  </span>
                  <h2 className="text-[14px] font-bold text-[#333333] dark:text-slate-100">
                    {tr('Môn học có hình thức Thi trực tuyến', 'Online Exam Courses')}
                  </h2>
                </div>
                <span className="text-xs text-[#666666] dark:text-slate-400">
                  {mcCourses.length} {tr('học phần', 'courses')}
                </span>
              </div>
              <div className="p-4 flex flex-wrap gap-2.5">
                {mcCourses.map((c) => {
                  const count = quizzes.filter((q) => q.Course_ID === c.Course_ID).length;
                  return (
                    <div
                      key={c.Course_ID}
                      className="flex items-center gap-3 px-3 py-2 rounded-[1.5px] bg-[#F5F5F5] dark:bg-slate-800/60 text-xs"
                    >
                      <div>
                        <button
                          onClick={() => setCourseFilter(c.Course_ID)}
                          className="font-bold text-[#005F69] dark:text-teal-300 hover:text-[#d95314] dark:hover:text-orange-400 transition-colors text-left cursor-pointer"
                        >
                          {formatCourseDisplayName(c)}
                        </button>
                        <div className="text-[11px] text-[#666666] dark:text-slate-400">
                          {localizeExamFormat(c.Exam_Format, lang)} · {count} {tr('bài kiểm tra', 'exams')}
                        </div>
                      </div>
                      <button
                        onClick={() => onOpenQuizEditor(null, c.Course_ID)}
                        className="px-2.5 py-1.5 rounded-[1.5px] bg-ueh-orange hover:bg-[#d95314] transition-colors text-white font-semibold whitespace-nowrap cursor-pointer"
                      >
                        {tr('Tạo đề', 'Create exam')}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Main Moodle Quiz Overview Block */}
          <div className="bg-white dark:bg-slate-900 rounded-[1.5px]">
            <div className="px-4 py-3 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#EAEAEA] dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 flex items-center justify-center shrink-0">
                  <MoodleQuizBlockIcon className="w-7 h-7" />
                </span>
                <div>
                  <h1 className="text-[15px] font-bold text-[#333333] dark:text-white leading-tight">
                    {tr('Tổng quan Thi trực tuyến', 'Online Exam Overview')}
                  </h1>
                </div>
              </div>

              <button
                onClick={() => onOpenQuizEditor(null, courseFilter !== 'ALL' ? courseFilter : undefined)}
                className="px-3.5 py-2 rounded-[1.5px] bg-ueh-orange hover:bg-[#d95314] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                {tr('Tạo đề thi / Upload file', 'Create quiz / Upload file')}
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4">
              {/* Moodle Lime-Green Filter Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <MoodleDropdown
                  value={statusFilter}
                  onChange={setStatusFilter}
                  ariaLabel={tr('Lọc trạng thái đề thi', 'Filter quiz status')}
                  icon={<Filter className="w-3.5 h-3.5" />}
                  menuMinWidthClass="min-w-[175px]"
                  options={[
                    { value: 'ALL', label: tr('Tất cả đề thi', 'All quizzes') },
                    { value: 'open', label: tr('Đang mở thi', 'Open') },
                    { value: 'upcoming', label: tr('Sắp mở', 'Upcoming') },
                    { value: 'closed', label: tr('Đã đóng', 'Closed') },
                  ]}
                />

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="quiz-hub-search"
                      name="quizHubSearch"
                      type="text"
                      autoComplete="off"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={tr('Tìm tên đề thi, mã môn...', 'Search quiz title, course code...')}
                      aria-label={tr('Tìm tên đề thi hoặc mã môn', 'Search quiz title or course code')}
                      className="pl-8 pr-3 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-[#333333] dark:text-slate-100 w-48 focus:border-[#005F69] focus:outline-none"
                    />
                  </div>
                  <MoodleDropdown
                    value={courseFilter}
                    onChange={setCourseFilter}
                    ariaLabel={tr('Lọc theo học phần', 'Filter by course')}
                    icon={<BookOpen className="w-3.5 h-3.5" />}
                    align="right"
                    menuMinWidthClass="min-w-[210px]"
                    options={[
                      { value: 'ALL', label: tr('Tất cả học phần', 'All courses') },
                      ...data.courses.map((c) => ({
                        value: c.Course_ID,
                        label: formatCourseDisplayName(c),
                      })),
                    ]}
                  />
                </div>
              </div>

              {filteredQuizzes.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-[#CCCCCC] dark:border-slate-700 rounded-[1.5px] space-y-3">
                  <div className="text-sm font-semibold text-[#333333] dark:text-slate-200">
                    {quizzes.length === 0
                      ? tr('Chưa có bài thi nào được tạo', 'No exams have been created yet')
                      : tr('Không tìm thấy bài thi phù hợp bộ lọc', 'No exams match the current filters')}
                  </div>
                  <p className="text-xs text-[#666666] dark:text-slate-400 max-w-md mx-auto">
                    {tr(
                      'Bạn có thể tải lên file Word (.docx), PDF, Text, CSV hoặc JSON để hệ thống tự động nhận diện đề thi và thiết lập thời gian mở bài.',
                      'Upload a Word (.docx), PDF, Text, CSV, or JSON file to automatically parse questions and configure quiz timing.'
                    )}
                  </p>
                  <button
                    onClick={() => onOpenQuizEditor(null, courseFilter !== 'ALL' ? courseFilter : undefined)}
                    className="px-4 py-2 rounded-[1.5px] bg-ueh-orange hover:bg-[#d95314] transition-colors text-white text-xs font-semibold cursor-pointer"
                  >
                    {tr('Tạo bài thi đầu tiên', 'Create your first quiz')}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                  {filteredQuizzes.map((quiz, idx) => {
                    const course = courseById[quiz.Course_ID];
                    const qCount = allQuestions.filter((q) => q.Quiz_ID === quiz.Quiz_ID).length;
                    const attempts = allAttempts.filter((a) => a.Quiz_ID === quiz.Quiz_ID);
                    const submittedCount = attempts.filter((a) => a.Status === 'submitted').length;
                    const hasInProgress = attempts.some((a) => a.Status === 'in_progress');
                    const finalGrade = computeQuizFinalGrade(quiz, allAttempts);
                    const avail = getQuizAvailability(quiz, nowMs, lang);

                    const toneIdx =
                      avail.code === 'open' ? 4 : avail.code === 'upcoming' ? 0 : idx % 6;

                    return (
                      <div
                        key={quiz.Quiz_ID}
                        className="relative bg-[#FAFAFA] dark:bg-slate-800/40 rounded-[1.5px] shadow-[0_3px_10px_rgba(0,0,0,0.13)] hover:shadow-[0_6px_16px_rgba(0,0,0,0.19)] dark:shadow-[0_3px_10px_rgba(0,0,0,0.45)] dark:hover:shadow-[0_6px_16px_rgba(0,0,0,0.6)] flex flex-col justify-between"
                      >
                        <div>
                          {/* Moodle Course-Card Geometric Pattern Banner */}
                          <MoodleCourseBannerPattern
                            seed={`${quiz.Quiz_ID}-${quiz.Title}`}
                            toneIndex={toneIdx}
                            heightClass="h-[88px]"
                          >
                            <div className="relative flex items-center justify-between gap-1.5 text-[10.5px] font-semibold text-white/95">
                              <span className="truncate">
                                {quiz.Section_Name && quiz.Section_Name !== 'Chung'
                                  ? quiz.Section_Name
                                  : tr('Chung', 'General')}
                              </span>
                              <span className="font-bold whitespace-nowrap shrink-0">
                                {avail.code === 'open'
                                  ? tr('Đang mở', 'Open')
                                  : avail.code === 'upcoming'
                                  ? tr('Sắp mở', 'Upcoming')
                                  : tr('Đã đóng', 'Closed')}
                              </span>
                            </div>
                            <div className="relative">
                              <div className="flex items-center justify-between gap-1 text-[10.5px] text-white/95 mb-1">
                                <span className="truncate">
                                  {qCount} {tr('câu', qCount === 1 ? 'question' : 'questions')} ·{' '}
                                  {quiz.Time_Limit_Min > 0
                                    ? `${quiz.Time_Limit_Min} ${tr('phút', quiz.Time_Limit_Min === 1 ? 'minute' : 'minutes')}`
                                    : tr('Không giới hạn', 'Unlimited')}{' '}
                                  · {quiz.Exam_Mode === 'exam' ? tr('Thi', 'Exam') : tr('Luyện tập', 'Practice')}
                                </span>
                                <span className="font-bold tabular-nums shrink-0">
                                  {finalGrade !== null
                                    ? `${finalGrade.toFixed(2)}/10`
                                    : `${submittedCount} ${tr('lượt', 'attempts')}`}
                                </span>
                              </div>
                              <div className="w-full h-[5px] bg-white/35 rounded-[1.5px] overflow-hidden">
                                <div
                                  className="h-full bg-[#F26522] rounded-[1.5px]"
                                  style={{
                                    width: `${finalGrade !== null ? Math.min(100, finalGrade * 10) : hasInProgress ? 45 : 0}%`,
                                  }}
                                />
                              </div>
                            </div>
                          </MoodleCourseBannerPattern>

                          <div className="p-3 space-y-1.5">
                            <div className="text-[11px] text-[#666666] dark:text-slate-400 truncate">
                              {course ? formatCourseDisplayName(course) : tr('Chưa gắn học phần', 'No course linked')}
                            </div>
                            <button
                              onClick={() => {
                                onSelectQuiz(quiz.Quiz_ID);
                                setMode('intro');
                              }}
                              className="text-[13.5px] font-bold text-[#333333] dark:text-white hover:text-[#005F69] dark:hover:text-teal-300 transition-colors text-left leading-snug block w-full pb-1.5 border-b border-[#EAEAEA] dark:border-slate-700/80 line-clamp-2 cursor-pointer"
                            >
                              {quiz.Title}
                            </button>

                            <div className="text-[11px] text-[#666666] dark:text-slate-400 space-y-0.5 pt-0.5">
                              <div className="truncate">
                                Opened: {quiz.Open_At ? formatMoodleDateTime(quiz.Open_At, 'en') : tr('Không giới hạn', 'Unlimited')}
                              </div>
                              <div className="truncate">
                                Closed: {quiz.Close_At ? formatMoodleDateTime(quiz.Close_At, 'en') : tr('Không giới hạn', 'Unlimited')}
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="px-3 py-2.5 bg-[#F2F2F2] dark:bg-slate-800/70 border-t border-[#EAEAEA] dark:border-slate-700/80 flex items-center justify-between gap-2">
                          <button
                            onClick={() => {
                              onSelectQuiz(quiz.Quiz_ID);
                              setMode('intro');
                            }}
                            className="inline-flex items-center px-3 py-1.5 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] transition-colors text-white text-xs font-semibold cursor-pointer"
                          >
                            <span>{hasInProgress ? tr('Tiếp tục', 'Continue') : tr('Vào làm bài', 'Open quiz')}</span>
                          </button>

                          <FloatingMenu
                            title={tr('Tùy chọn đề thi', 'Quiz options')}
                            ariaLabel={tr('Tùy chọn đề thi', 'Quiz options')}
                            menuWidthClass="w-48"
                          >
                            {(close) => (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    close();
                                    onOpenQuizEditor(quiz);
                                  }}
                                  className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5 text-[#666666]" />
                                  <span>{tr('Cài đặt đề thi', 'Quiz Settings')}</span>
                                </button>
                                {onShareQuiz && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      close();
                                      onShareQuiz(quiz);
                                    }}
                                    className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                                  >
                                    <Share2 className="w-3.5 h-3.5 text-[#005F69]" />
                                    <span>{tr('Chia sẻ đề cho bạn bè', 'Share with friends')}</span>
                                  </button>
                                )}
                                <div className="my-1 border-t border-[#EAEAEA] dark:border-slate-800" />
                                <button
                                  type="button"
                                  onClick={() => {
                                    close();
                                    onDeleteQuiz(quiz.Quiz_ID);
                                  }}
                                  className="w-full text-left px-3 py-1.5 text-ueh-danger hover:text-[#B91C1C] dark:hover:text-red-300 flex items-center gap-2 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>{tr('Xóa đề thi', 'Delete quiz')}</span>
                                </button>
                              </>
                            )}
                          </FloatingMenu>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        <MoodleNavigationBlock
          courses={data.courses}
          quizzes={quizzes}
          courseTopics={data.courseTopics || []}
          courseMaterials={data.courseMaterials || []}
          activeQuizId={selectedQuizId}
          onSelectQuiz={(qid) => {
            onSelectQuiz(qid);
            setMode('intro');
          }}
          onGoDashboard={() => {
            onSelectQuiz(null);
            setMode('hub');
          }}
          onOpenCourse={onOpenCourse}
          onOpenCourseGrades={onOpenCourseGrades}
          onSelectCourseSection={onOpenCourseSection}
          onOpenFriends={onOpenFriends}
        />
      </div>
    );
  }

  // Shared Moodle Quiz Detail Context
  const availability = getQuizAvailability(activeQuiz, nowMs, lang);
  const submittedAttempts = activeQuizAttempts.filter((a) => a.Status === 'submitted');
  const limitReached =
    activeQuiz.Max_Attempts > 0 && submittedAttempts.length >= activeQuiz.Max_Attempts && !inProgressAttempt;
  const computedFinalGrade = computeQuizFinalGrade(activeQuiz, allAttempts);
  const canStartOrResume =
    (availability.code === 'open' || Boolean(inProgressAttempt)) && !limitReached && activeQuizQuestions.length > 0;

  // ============================================================================
  // MODE 2: QUIZ INTRO (99% UEH MOODLE PRE-ATTEMPT SCREEN LIKE ATTACHED PHOTOS)
  // ============================================================================
  if (mode === 'intro') {
    const gradeMethodLabel =
      activeQuiz.Grade_Method === 'highest'
        ? tr('Lần cao nhất', 'Highest grade')
        : activeQuiz.Grade_Method === 'average'
        ? tr('Điểm trung bình', 'Average grade')
        : activeQuiz.Grade_Method === 'first'
        ? tr('Lượt làm bài đầu', 'First attempt')
        : tr('Lượt làm bài cuối', 'Last attempt');

    const effectiveCount =
      activeQuiz.Random_Count > 0 && activeQuiz.Random_Count < activeQuizQuestions.length
        ? activeQuiz.Random_Count
        : activeQuizQuestions.length;

    const sameCourseQuizzes = sortQuizzesChronological(
      quizzes.filter((q) => q.Course_ID === activeQuiz.Course_ID)
    );
    const navPool = sameCourseQuizzes.length > 1 ? sameCourseQuizzes : sortQuizzesChronological(quizzes);
    const currentIdxInPool = navPool.findIndex((q) => q.Quiz_ID === activeQuiz.Quiz_ID);
    const prevQuiz = currentIdxInPool > 0 ? navPool[currentIdxInPool - 1] : null;
    const nextQuiz = currentIdxInPool >= 0 && currentIdxInPool < navPool.length - 1 ? navPool[currentIdxInPool + 1] : null;
    const isMarkedDone =
      Boolean(activeQuiz.Is_Done) || Boolean(doneQuizIds[activeQuiz.Quiz_ID]) || submittedAttempts.length > 0;

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* MAIN CONTENT AREA (9 COLS) */}
        <div className="lg:col-span-9 bg-white dark:bg-slate-900 rounded-[1.5px] px-2 sm:px-3 py-3 space-y-5">
          {/* Top Title + Subtle Edit Button */}
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#EAEAEA] dark:border-slate-800">
            <div className="space-y-2 min-w-0">
              <h1 className="text-[22px] sm:text-[24px] font-bold text-[#333333] dark:text-white leading-snug">
                {activeQuiz.Title}
              </h1>

              {/* Moodle Opened / Closed lines (always English per UEH LMS standard) */}
              {(activeQuiz.Open_At || activeQuiz.Close_At) && (
                <div className="text-[13px] text-[#333333] dark:text-slate-300 space-y-0.5 leading-relaxed">
                  {activeQuiz.Open_At && (
                    <div>
                      <strong className="font-bold">Opened:</strong>{' '}
                      {formatMoodleDateTime(activeQuiz.Open_At, 'en')}
                    </div>
                  )}
                  {activeQuiz.Close_At && (
                    <div>
                      <strong className="font-bold">Closed:</strong>{' '}
                      {formatMoodleDateTime(activeQuiz.Close_At, 'en')}
                    </div>
                  )}
                </div>
              )}

              {/* Moodle "Đánh dấu đã xong" toggle button */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (onToggleQuizDone) {
                      onToggleQuizDone(activeQuiz.Quiz_ID);
                    } else {
                      setDoneQuizIds((prev) => ({
                        ...prev,
                        [activeQuiz.Quiz_ID]: !isMarkedDone,
                      }));
                    }
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[1.5px] border text-[12px] font-medium leading-tight transition-colors cursor-pointer ${
                    isMarkedDone
                      ? 'border-[#1E8E5A] bg-[#1E8E5A] hover:bg-[#177348] text-white'
                      : 'border-[#CCCCCC] dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 text-[#333333] dark:text-slate-200'
                  }`}
                >
                  {isMarkedDone && <Check className="w-3.5 h-3.5 stroke-[2.75]" />}
                  <span>{isMarkedDone ? tr('Đã xong', 'Done') : tr('Đánh dấu đã xong', 'Mark as done')}</span>
                </button>
              </div>
            </div>

            <FloatingMenu
              title={tr('Tùy chọn đề thi', 'Quiz options')}
              ariaLabel={tr('Tùy chọn đề thi', 'Quiz options')}
              buttonClassName="p-1.5 rounded-[1.5px] text-[#555555] dark:text-slate-200 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer shrink-0"
              menuWidthClass="w-48"
            >
              {(close) => (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      onOpenQuizEditor(activeQuiz);
                    }}
                    className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#666666]" />
                    <span>{tr('Chỉnh sửa đề', 'Edit quiz')}</span>
                  </button>
                  {onShareQuiz && (
                    <button
                      type="button"
                      onClick={() => {
                        close();
                        onShareQuiz(activeQuiz);
                      }}
                      className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5 text-[#005F69]" />
                      <span>{tr('Chia sẻ đề cho bạn bè', 'Share with friends')}</span>
                    </button>
                  )}
                  <div className="my-1 border-t border-[#EAEAEA] dark:border-slate-800" />
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      onDeleteQuiz(activeQuiz.Quiz_ID);
                    }}
                    className="w-full text-left px-3 py-1.5 text-ueh-danger hover:text-[#B91C1C] dark:hover:text-red-300 flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{tr('Xóa đề thi', 'Delete quiz')}</span>
                  </button>
                </>
              )}
            </FloatingMenu>
          </div>

          {/* Red Bold Moodle Quiz Summary Line (matching image_7f640d38.png) */}
          <div className="text-[13px] text-[#333333] dark:text-slate-200 space-y-2 pt-1">
            <p>
              {tr('Thời gian', 'Time limit')}{' '}
              <strong className="font-bold text-[#DC2626] dark:text-red-400">
                {activeQuiz.Time_Limit_Min > 0
                  ? `${activeQuiz.Time_Limit_Min} ${tr('phút', 'minutes')}`
                  : tr('không giới hạn', 'unlimited')}
              </strong>{' '}
              {tr('gồm', 'with')}{' '}
              <strong className="font-bold text-[#DC2626] dark:text-red-400">
                {effectiveCount} {tr('câu hỏi.', 'questions.')}
              </strong>{' '}
              <span className="text-[#666666] dark:text-slate-400 text-[12px]">
                ·{' '}
                {activeQuiz.Questions_Per_Page === 1
                  ? tr('Hiển thị mỗi trang 1 câu', '1 question per page')
                  : activeQuiz.Questions_Per_Page > 1
                  ? tr(`Hiển thị ${activeQuiz.Questions_Per_Page} câu/trang`, `${activeQuiz.Questions_Per_Page} questions per page`)
                  : tr('Hiển thị toàn bộ câu trên 1 trang', 'All questions on 1 page')}
              </span>
            </p>
            {activeQuiz.Description && (
              <p className="text-[#555555] dark:text-slate-300 leading-relaxed">{activeQuiz.Description}</p>
            )}
          </div>

          {/* Centered Metadata + Green Moodle CTA Button (matching image_7f640d38.png & image_83d577fb.png) */}
          <div className="py-5 flex flex-col items-center justify-center text-center space-y-2.5 text-[13px] text-[#333333] dark:text-slate-200">
            {activeQuiz.Max_Attempts > 0 && (
              <div>
                {tr('Số lần làm cho phép:', 'Attempts allowed:')} {activeQuiz.Max_Attempts}
              </div>
            )}
            <div>
              {tr('Thời gian làm bài:', 'Time limit:')} {formatMinutesAsMoodleDuration(activeQuiz.Time_Limit_Min)}
            </div>
            <div>
              {tr('Cách chấm điểm:', 'Grading method:')} {gradeMethodLabel}
            </div>
            <div>
              {tr('Chế độ làm bài:', 'Mode:')}{' '}
              <strong className={isExamMode ? 'text-[#005F69] dark:text-teal-400' : ''}>
                {isExamMode ? tr('Thi toàn màn hình', 'Fullscreen Exam') : tr('Luyện tập', 'Practice')}
              </strong>
            </div>

            {availability.code === 'upcoming' && !inProgressAttempt && (
              <div className="mt-2 px-4 py-2.5 rounded-[1.5px] bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 inline-flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  {tr('Bài thi mở lúc', 'Quiz opens at')} {formatMoodleDateTime(activeQuiz.Open_At, lang)}
                  {availability.remainingToOpenMs !== null
                    ? ` (${tr('Còn', 'In')} ${formatDurationHMS(Math.ceil(availability.remainingToOpenMs / 1000))})`
                    : ''}
                </span>
              </div>
            )}

            <div className="pt-2">
              {examPrepSecondsLeft !== null ? (
                <div className="py-1.5 text-[13.5px] font-bold text-[#F26522] dark:text-orange-400 tabular-nums">
                  {tr(
                    `Đang tải đề thi và chuẩn bị... Vào làm bài sau ${examPrepSecondsLeft}s`,
                    `Loading quiz and preparing... Entering in ${examPrepSecondsLeft}s`
                  )}
                </div>
              ) : canStartOrResume ? (
                <button
                  onClick={startOrResumeAttempt}
                  className="px-4 py-2 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] text-white text-[13px] font-semibold transition-colors cursor-pointer"
                >
                  {inProgressAttempt
                    ? tr('Tiếp tục làm bài', 'Continue your attempt')
                    : submittedAttempts.length > 0
                    ? tr('Làm bài lại', 'Re-attempt quiz')
                    : tr('Bắt đầu làm bài', 'Attempt quiz now')}
                </button>
              ) : (
                <button
                  onClick={() => {
                    if (activeQuizCourse) {
                      onOpenCourse(activeQuizCourse.Course_ID);
                    } else {
                      onSelectQuiz(null);
                      setMode('hub');
                    }
                  }}
                  className="px-4 py-2 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] text-white text-[13px] font-semibold transition-colors cursor-pointer"
                >
                  {tr('Quay về khoá học', 'Back to course')}
                </button>
              )}
            </div>
          </div>

          {/* Attempt History Table */}
          {activeQuizAttempts.length > 0 && (
            <div className="space-y-2.5 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EAEAEA] dark:border-slate-800">
                <h2 className="text-[14px] font-bold text-[#333333] dark:text-white">
                  {tr('Tóm tắt các lần làm bài trước của bạn', 'Summary of your previous attempts')}
                </h2>
                {computedFinalGrade !== null && (
                  <div className="text-xs font-medium text-[#555555] dark:text-slate-300">
                    {tr('Điểm chính thức', 'Final grade')} ({gradeMethodLabel}):{' '}
                    <span className="text-sm font-semibold tabular-nums text-[#005F69] dark:text-teal-400">
                      {formatCommaDecimal(computedFinalGrade)} / 10,00
                    </span>
                  </div>
                )}
              </div>

              <div className="overflow-x-auto border border-[#DCDCDC] dark:border-slate-700 rounded-[1.5px]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#DCDCDC] dark:border-slate-700 text-[#333333] dark:text-slate-300">
                      <th className="py-2.5 px-3 font-semibold">{tr('Lần', 'Attempt')}</th>
                      <th className="py-2.5 px-3 font-semibold">{tr('Trạng thái', 'State')}</th>
                      <th className="py-2.5 px-3 font-semibold text-right">{tr('Điểm / 10,00', 'Grade / 10.00')}</th>
                      <th className="py-2.5 px-3 font-semibold text-right">{tr('Số câu đúng', 'Correct')}</th>
                      <th className="py-2.5 px-3 font-semibold text-right">{tr('Thời gian', 'Duration')}</th>
                      <th className="py-2.5 px-3 font-semibold text-right">{tr('Xem lại', 'Review')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAEAEA] dark:divide-slate-800">
                    {activeQuizAttempts.map((att, idx) => {
                      const attNum = activeQuizAttempts.length - idx;
                      return (
                        <tr key={att.Attempt_ID}>
                          <td className="py-2.5 px-3 font-semibold">#{attNum}</td>
                          <td className="py-2.5 px-3">
                            {att.Status === 'in_progress' ? (
                              <span className="font-semibold text-ueh-orange">{tr('Đang làm dở', 'In progress')}</span>
                            ) : (
                              <span>
                                {tr('Đã hoàn thành', 'Finished')}{' '}
                                <span className="text-[#777777]">({formatMoodleDateTime(att.Submitted_At, lang)})</span>
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold tabular-nums text-[#005F69] dark:text-teal-400">
                            {att.Status === 'submitted' ? formatCommaDecimal(att.Score_10) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {att.Status === 'submitted' ? `${att.Correct_Count}/${att.Total_Count}` : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right text-[#666666] dark:text-slate-400">
                            {att.Status === 'submitted' ? formatDurationHMS(att.Duration_Sec) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {att.Status === 'in_progress' ? (
                              <button
                                onClick={startOrResumeAttempt}
                                className="font-semibold text-ueh-orange hover:text-[#d95314] transition-colors cursor-pointer"
                              >
                                {tr('Tiếp tục', 'Continue')}
                              </button>
                            ) : activeQuiz.Allow_Review ? (
                              <button
                                onClick={() => {
                                  setReviewAttemptId(att.Attempt_ID);
                                  setMode('review');
                                }}
                                className="inline-flex items-center gap-1 font-semibold text-[#005F69] dark:text-teal-400 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>{tr('Xem lại', 'Review')}</span>
                              </button>
                            ) : (
                              <span className="text-slate-400">{tr('Đã khóa xem lại', 'Not permitted')}</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Bottom 3-Column Moodle Navigation Bar (matching image_7f640d38.png & image_83d577fb.png) */}
          <div className="pt-4 grid grid-cols-1 sm:grid-cols-3 items-center gap-3">
            <div className="flex justify-start">
              <button
                type="button"
                onClick={() => {
                  if (prevQuiz) {
                    onSelectQuiz(prevQuiz.Quiz_ID);
                  } else {
                    onSelectQuiz(null);
                    setMode('hub');
                  }
                }}
                className="max-w-full px-3 py-2 rounded-[1.5px] bg-[#ECECEC] dark:bg-slate-800 border border-[#D4D4D4] dark:border-slate-700 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors text-[12px] text-[#333333] dark:text-slate-200 truncate cursor-pointer"
              >
                ◄ {prevQuiz ? prevQuiz.Title : tr('Danh sách đề thi', 'Quiz list')}
              </button>
            </div>

            <div className="flex justify-center">
              <select
                id="quiz-jump-to"
                name="quizJumpTo"
                value=""
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__HUB__') {
                    onSelectQuiz(null);
                    setMode('hub');
                  } else if (val.startsWith('CRS:')) {
                    onOpenCourse(val.slice(4));
                  } else if (val) {
                    onSelectQuiz(val);
                  }
                }}
                aria-label={tr('Chuyển tới hoạt động khác', 'Jump to another activity')}
                className="w-full max-w-[260px] px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-[12px] text-[#333333] dark:text-slate-200 focus:border-[#005F69] focus:outline-none"
              >
                <option value="">{tr('Chuyển tới...', 'Jump to...')}</option>
                <option value="__HUB__">{tr('Tổng quan Thi trực tuyến', 'Online Exam Overview')}</option>
                {activeQuizCourse && (
                  <option value={`CRS:${activeQuizCourse.Course_ID}`}>
                    {tr('Học phần:', 'Course:')} {formatCourseDisplayName(activeQuizCourse)}
                  </option>
                )}
                {quizzes.map((qz) => (
                  <option key={qz.Quiz_ID} value={qz.Quiz_ID}>
                    {qz.Title}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex justify-end">
              {nextQuiz ? (
                <button
                  type="button"
                  onClick={() => onSelectQuiz(nextQuiz.Quiz_ID)}
                  className="max-w-full px-3 py-2 rounded-[1.5px] bg-[#ECECEC] dark:bg-slate-800 border border-[#D4D4D4] dark:border-slate-700 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors text-[12px] text-[#333333] dark:text-slate-200 truncate cursor-pointer"
                >
                  {nextQuiz.Title} ►
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onSelectQuiz(null);
                    setMode('hub');
                  }}
                  className="max-w-full px-3 py-2 rounded-[1.5px] bg-[#ECECEC] dark:bg-slate-800 border border-[#D4D4D4] dark:border-slate-700 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors text-[12px] text-[#333333] dark:text-slate-200 truncate cursor-pointer"
                >
                  {tr('Tổng quan bài thi', 'Quiz overview')} ►
                </button>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT SIDEBAR: MOODLE ĐIỀU HƯỚNG BLOCK */}
        <MoodleNavigationBlock
          courses={data.courses}
          quizzes={quizzes}
          courseTopics={data.courseTopics || []}
          courseMaterials={data.courseMaterials || []}
          activeQuizId={activeQuiz.Quiz_ID}
          onSelectQuiz={(qid) => onSelectQuiz(qid)}
          onGoDashboard={() => {
            onSelectQuiz(null);
            setMode('hub');
          }}
          onOpenCourse={onOpenCourse}
          onOpenCourseGrades={onOpenCourseGrades}
          onSelectCourseSection={onOpenCourseSection}
          onOpenFriends={onOpenFriends}
        />

        {startConfirmOpen && (
          <div
            className="fixed inset-0 z-[75] bg-black/50 flex items-center justify-center p-4"
            onClick={() => setStartConfirmOpen(false)}
          >
            <div
              className="bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-700 rounded-[1.5px] max-w-xl w-full overflow-hidden shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 bg-[#F5F5F5] dark:bg-slate-800 border-b border-[#E5E5E5] dark:border-slate-700 relative flex items-center justify-center">
                <h3 className="text-[15px] font-bold text-[#333333] dark:text-white">
                  {tr('Bắt đầu làm bài', 'Start attempt')}
                </h3>
                <button
                  type="button"
                  onClick={() => setStartConfirmOpen(false)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                  aria-label={tr('Đóng', 'Close')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-6 py-5 bg-white dark:bg-slate-900">
                <div className="text-[20px] font-normal text-[#333333] dark:text-slate-100 pb-2 mb-3 border-b border-[#EEEEEE] dark:border-slate-800">
                  {activeQuiz.Time_Limit_Min > 0
                    ? tr('Giới hạn thời gian', 'Time limit')
                    : tr('Xác nhận làm bài', 'Confirm attempt')}
                </div>
                <p className="text-[13px] text-[#333333] dark:text-slate-300 leading-relaxed">
                  {activeQuiz.Time_Limit_Min > 0
                    ? tr(
                        `Lượt làm bài của bạn sẽ có giới hạn thời gian là ${activeQuiz.Time_Limit_Min} phút. Khi bạn bắt đầu, đồng hồ sẽ đếm ngược và không thể tạm dừng. Bạn phải hoàn thành bài làm trước khi hết giờ. Bạn có chắc chắn muốn bắt đầu ngay không?`,
                        `Your attempt will have a time limit of ${activeQuiz.Time_Limit_Min} minutes. When you start, the timer will begin to count down and cannot be paused. You must finish your attempt before it expires. Are you sure you wish to start now?`
                      )
                    : tr(
                        'Bài thi này không giới hạn thời gian làm bài. Bạn có chắc chắn muốn bắt đầu lượt làm bài ngay bây giờ không?',
                        'This quiz has no time limit. Are you sure you wish to start your attempt now?'
                      )}
                </p>
              </div>

              <div className="px-6 py-3 bg-[#F5F5F5] dark:bg-slate-800/80 border-t border-[#E5E5E5] dark:border-slate-700 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleConfirmStartAttempt}
                  className="px-4 py-2 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] transition-colors text-white text-[13px] font-semibold cursor-pointer"
                >
                  {tr('Bắt đầu làm bài', 'Start attempt')}
                </button>
                <button
                  type="button"
                  onClick={() => setStartConfirmOpen(false)}
                  className="px-4 py-2 rounded-[1.5px] bg-[#C9302C] hover:bg-[#AC2925] transition-colors text-white text-[13px] font-semibold cursor-pointer"
                >
                  {tr('Huỷ bỏ', 'Cancel')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Shared Fullscreen Exam Shell Wrapper when Exam_Mode === 'exam'
  const renderExamLockedShell = (bodyContent: React.ReactNode, showExitButton: boolean) => {
    const studentInitials = getInitials(data.profile.fullName);
    const batteryPercent = Math.round(Math.min(1, Math.max(0, batteryState.level)) * 100);

    const handleExamNavSelect = (targetView: PortalView) => {
      setOpenExamNavGroup(null);
      setExamLangMenuOpen(false);
      if (showExitButton) {
        if (targetView !== 'quiz') {
          setPendingNavTarget(targetView);
          setExitExamConfirmOpen(true);
        }
      } else {
        exitExamAndReturnToIntro(targetView === 'quiz' ? undefined : targetView);
      }
    };

    const examCoursesGroup = {
      key: 'courses' as const,
      label: tr('Khóa học', 'Courses'),
      active: false,
      items: [
        { key: 'courses' as PortalView, label: tr('Tổng quan khóa học', 'My courses'), active: false },
        { key: 'materials' as PortalView, label: tr('Quản lý Tài liệu', 'Document Center'), active: false },
        {
          key: 'courseStudio' as PortalView,
          label: tr('Quản trị Khóa học', 'Course Administration'),
          active: false,
        },
      ],
    };

    const examCommunityGroup = {
      key: 'community' as const,
      label: tr('Cộng đồng', 'Community'),
      active: false,
      items: [
        { key: 'lecturers' as PortalView, label: tr('Giảng viên', 'Lecturers'), active: false },
        { key: 'friends' as PortalView, label: tr('Bạn bè', 'Friends'), active: false },
        { key: 'settings' as PortalView, label: tr('Quy chế điểm UEH', 'UEH Grading Rules'), active: false },
      ],
    };

    const examMobileNavItems: { id: PortalView; label: string; active: boolean }[] = [
      { id: 'dashboard', label: tr('Bảng điều khiển', 'Dashboard'), active: false },
      { id: 'courses', label: tr('Khóa học', 'Courses'), active: false },
      { id: 'quiz', label: tr('Thi trực tuyến', 'Online Exams'), active: true },
    ];

    return (
      <div
        ref={examShellScrollRef}
        className="fixed inset-0 z-[60] bg-[#F2F2F2] overflow-y-auto pb-10"
      >
        <div className="max-w-[1360px] w-full mx-auto min-h-full flex flex-col bg-white border-x border-[#E5E5E5]">
          {/* Full Sticky Exam Header (Top orange bar + white header + teal navbar) */}
          <div className="sticky top-0 z-30 shrink-0">
            {/* Top 3px Orange Accent Line */}
            <div className="h-[3px] w-full bg-[#F26522] shrink-0" />

            {/* TIER 1: LMS White Top Header (kept in exam mode, navigation protected by confirm exit) */}
            <header className="bg-white border-b border-[#E5E5E5] shrink-0 px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => handleExamNavSelect('dashboard')}
                className="flex items-center gap-2.5 text-left group min-w-0 cursor-pointer"
              >
                <img
                  src="/assets/aistudio/logo_e9593f3a.png"
                  alt="GoalTrack"
                  className="w-9 h-9 object-contain shrink-0"
                />
                <div className="min-w-0 leading-tight">
                  <div className="text-[16px] sm:text-[18px] font-extrabold text-[#005F69] group-hover:text-[#004850] transition-colors truncate">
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

              <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                <div
                  className="relative p-1.5 rounded-[1.5px] text-[#666666] select-none"
                  title={tr('Thông báo tạm khóa trong chế độ thi', 'Notifications are locked during exam mode')}
                >
                  <Bell className="w-4 h-4" />
                  {notificationCount > 0 && (
                    <span
                      className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-[#DC2626] ring-2 ring-white dark:ring-[#0B1117]"
                      aria-label={tr(`${notificationCount} thông báo mới`, `${notificationCount} new notifications`)}
                    />
                  )}
                </div>

                <div className="flex items-center gap-2.5 pl-1 text-right select-none">
                  <div className="hidden sm:block leading-tight">
                    <div className="text-[13px] font-bold text-ueh-orange truncate max-w-[210px]">
                      {data.profile.studentId ? `${data.profile.studentId} - ` : ''}
                      {data.profile.fullName}
                    </div>
                    <div className="text-[11px] text-[#666666] dark:text-slate-400 truncate max-w-[210px]">
                      {data.profile.major}
                    </div>
                  </div>
                  <div className="w-10 h-10 rounded-[1.5px] bg-ueh-orange text-white font-semibold text-sm flex items-center justify-center shrink-0">
                    {studentInitials}
                  </div>
                </div>
              </div>
            </header>

            {/* TIER 2: Compact Grouped UEH LMS Teal Navigation Bar (matching main portal) */}
            <nav className="bg-[#005F69] dark:bg-[#00444C] text-white shrink-0 flex items-stretch justify-between gap-2 min-h-[44px]">
              <div ref={examDesktopNavRef} className="hidden lg:flex items-stretch">
                <button
                  type="button"
                  onClick={() => handleExamNavSelect('dashboard')}
                  className="px-3.5 xl:px-4 py-2.5 text-[13px] rounded-[1.5px] whitespace-nowrap flex items-center text-white font-normal hover:bg-[#004c54] transition-colors cursor-pointer"
                >
                  {tr('Bảng điều khiển', 'Dashboard')}
                </button>

                {/* Courses Dropdown */}
                {(() => {
                  const isOpen = openExamNavGroup === 'courses';
                  return (
                    <div
                      onMouseEnter={() => {
                        setOpenExamNavGroup('courses');
                        setExamLangMenuOpen(false);
                      }}
                      onMouseLeave={() =>
                        setOpenExamNavGroup((prev) => (prev === 'courses' ? null : prev))
                      }
                      className="relative flex items-stretch shrink-0"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setExamLangMenuOpen(false);
                          setOpenExamNavGroup((prev) => (prev === 'courses' ? null : 'courses'));
                        }}
                        aria-expanded={isOpen}
                        className={`px-3.5 xl:px-4 py-2.5 text-[13px] rounded-[1.5px] whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer ${
                          examCoursesGroup.active || isOpen
                            ? 'bg-[#F26522] hover:bg-[#d95314] text-white font-semibold'
                            : 'text-white font-normal hover:bg-[#004c54]'
                        }`}
                      >
                        <span>{examCoursesGroup.label}</span>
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
                          {examCoursesGroup.items.map((item) => (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() => handleExamNavSelect(item.key)}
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

              {/* Direct Online Exams Tab */}
              <button
                type="button"
                onClick={() => handleExamNavSelect('quiz')}
                className="px-3.5 xl:px-4 py-2.5 text-[13px] rounded-[1.5px] whitespace-nowrap flex items-center bg-[#F26522] hover:bg-[#d95314] text-white font-semibold transition-colors cursor-pointer"
              >
                {tr('Thi trực tuyến', 'Online Exams')}
              </button>

              {/* Direct Exam Schedule Tab */}
              <button
                type="button"
                onClick={() => handleExamNavSelect('schedule')}
                className="px-3.5 xl:px-4 py-2.5 text-[13px] rounded-[1.5px] whitespace-nowrap flex items-center text-white font-normal hover:bg-[#004c54] transition-colors cursor-pointer"
              >
                {tr('Lịch ôn thi', 'Exam Schedule')}
              </button>

              {/* Community Dropdown */}
              {(() => {
                const isOpen = openExamNavGroup === 'community';
                return (
                  <div
                    onMouseEnter={() => {
                      setOpenExamNavGroup('community');
                      setExamLangMenuOpen(false);
                    }}
                    onMouseLeave={() =>
                      setOpenExamNavGroup((prev) => (prev === 'community' ? null : prev))
                    }
                    className="relative flex items-stretch shrink-0"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setExamLangMenuOpen(false);
                        setOpenExamNavGroup((prev) => (prev === 'community' ? null : 'community'));
                      }}
                      aria-expanded={isOpen}
                      className={`px-3.5 xl:px-4 py-2.5 text-[13px] rounded-[1.5px] whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer ${
                        examCommunityGroup.active || isOpen
                          ? 'bg-[#F26522] hover:bg-[#d95314] text-white font-semibold'
                          : 'text-white font-normal hover:bg-[#004c54]'
                      }`}
                    >
                      <span>{examCommunityGroup.label}</span>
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
                        {examCommunityGroup.items.map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => handleExamNavSelect(item.key)}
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

              {/* Language Switcher Dropdown Tab (opens on hover & click) */}
              <div
                onMouseEnter={() => {
                  setExamLangMenuOpen(true);
                  setOpenExamNavGroup(null);
                }}
                onMouseLeave={() => setExamLangMenuOpen(false)}
                className="relative flex items-stretch shrink-0"
              >
                <button
                  type="button"
                  onClick={() => {
                    setOpenExamNavGroup(null);
                    setExamLangMenuOpen((v) => !v);
                  }}
                  className={`px-2.5 xl:px-3.5 2xl:px-4 py-2.5 text-[12.5px] xl:text-[13px] rounded-[1.5px] whitespace-nowrap flex items-center gap-1.5 transition-colors cursor-pointer ${
                    examLangMenuOpen
                      ? 'bg-[#F26522] text-white font-semibold'
                      : 'text-white font-normal hover:bg-[#004c54]'
                  }`}
                  aria-expanded={examLangMenuOpen}
                  aria-label={tr('Đổi ngôn ngữ hệ thống', 'Switch system language')}
                >
                  <span>{lang === 'en' ? 'English (en)' : 'Vietnamese (vi)'}</span>
                  <ChevronDown className="w-3.5 h-3.5 shrink-0" />
                </button>

                {examLangMenuOpen && (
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
                        setExamLangMenuOpen(false);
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
                        setExamLangMenuOpen(false);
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

            <div className="lg:hidden flex items-center gap-1.5 px-2 py-2 overflow-x-auto">
              {examMobileNavItems.map(({ id, label, active }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleExamNavSelect(id)}
                  className={`px-3 py-1.5 text-xs rounded-[1.5px] whitespace-nowrap font-semibold transition-colors cursor-pointer shrink-0 ${
                    active ? 'bg-[#F26522] text-white' : 'bg-white/10 text-white/90 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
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

            <div className="flex items-stretch gap-0 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (showExitButton) {
                    setPendingNavTarget(null);
                    setExitExamConfirmOpen(true);
                  } else {
                    exitFullscreenSafely();
                  }
                }}
                className="w-11 h-full bg-[#F26522] hover:bg-[#d95314] transition-colors text-white flex items-center justify-center shrink-0 rounded-[1.5px] cursor-pointer"
                title={tr('Tìm kiếm', 'Search')}
                aria-label={tr('Tìm kiếm', 'Search')}
              >
                <Search className="w-4 h-4" />
              </button>
            </div>
          </nav>
          </div>

          {/* Scrollable Exam Content */}
          <main className="flex-1 px-4 sm:px-6 py-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E5E5E5] dark:border-slate-800">
              <div className="min-w-0 flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                <div className="text-[16px] font-bold text-[#333333] dark:text-white truncate">
                  {activeQuiz.Title}
                </div>
                {activeQuizCourse && (
                  <div className="text-[12px] text-[#666666] dark:text-slate-400 truncate">
                    {formatCourseDisplayName(activeQuizCourse)}
                  </div>
                )}
              </div>
              {!isNativeFullscreen && (
                <button
                  type="button"
                  onClick={enterFullscreenSafely}
                  className="px-2.5 py-1 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors text-[#333333] dark:text-slate-200 text-xs font-semibold whitespace-nowrap cursor-pointer"
                  title={tr('Mở rộng toàn màn hình trình duyệt', 'Expand browser fullscreen')}
                >
                  {tr('Toàn màn hình', 'Fullscreen')}
                </button>
              )}
            </div>
            {bodyContent}
          </main>

          {/* Centered Footer matching main site */}
          <footer className="bg-[#005F69] dark:bg-[#00444C] text-white/95 text-xs py-3 px-4 sm:px-6 shrink-0 flex flex-col items-center justify-center text-center gap-0.5">
            <div className="font-normal">
              {tr(
                'Website học tập và luyện thi độc lập, không phải hệ thống LMSE chính thức của UEH.',
                'Independent study and quiz platform, not the official UEH LMSE system.'
              )}
            </div>
            <div className="text-white/80 text-[11px]">
              {data.profile.studentId ? `${tr('MSSV', 'ID')} ${data.profile.studentId} · ` : ''}
              {data.profile.fullName}
            </div>
          </footer>
        </div>

        {/* Fixed Computer/SEB-Style Bottom Taskbar */}
        <div
          className="fixed bottom-0 left-0 right-0 z-[65] h-10 bg-[#1F1F1F] text-[#F3F3F3] border-t border-[#343434] px-3 sm:px-4 flex items-center justify-between select-none"
          role="region"
          aria-label={tr('Thanh tác vụ chế độ thi', 'Exam mode taskbar')}
        >
          <div className="min-w-0 text-[11px] text-[#A8A8A8] truncate">
            {activeQuiz.Title}
          </div>

          <div className="flex items-center gap-3 h-full shrink-0">
            {/* Battery Status Indicator */}
            <div
              className="flex items-center gap-1.5 text-[12px] font-normal text-[#F3F3F3] tabular-nums px-1"
              title={
                batteryState.charging
                  ? tr(`Đang sạc (${batteryPercent}%)`, `Charging (${batteryPercent}%)`)
                  : tr(`Pin còn ${batteryPercent}%`, `Battery ${batteryPercent}%`)
              }
            >
              <svg
                viewBox="0 0 26 16"
                className="w-[22px] h-[14px] text-[#F3F3F3] shrink-0"
                fill="none"
                aria-hidden="true"
              >
                <rect
                  x="1"
                  y="4"
                  width="20"
                  height="10"
                  rx="1.5"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
                <rect x="21.5" y="7" width="2" height="4" rx="0.5" fill="currentColor" />
                <rect
                  x="3"
                  y="6"
                  width={Math.max(1, Math.round((batteryPercent / 100) * 16))}
                  height="6"
                  rx="0.5"
                  fill={batteryPercent <= 20 && !batteryState.charging ? '#EF4444' : 'currentColor'}
                />
                {batteryState.charging && (
                  <path
                    d="M9.5 1.5V4M12.5 1.5V4M8.5 4H13.5V6.5C13.5 7.9 12.4 9 11 9C9.6 9 8.5 7.9 8.5 6.5V4ZM11 9V11.5"
                    stroke="#1F1F1F"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                )}
                {batteryState.charging && (
                  <path
                    d="M9.5 1.5V4M12.5 1.5V4M8.5 4H13.5V6.5C13.5 7.9 12.4 9 11 9C9.6 9 8.5 7.9 8.5 6.5V4ZM11 9V11.5"
                    stroke="currentColor"
                    strokeWidth="1.2"
                    strokeLinecap="round"
                  />
                )}
              </svg>
              <span>{batteryPercent}%</span>
            </div>

            {/* Time + Date (DD/MM/YYYY) isolated in leaf component */}
            <TaskbarClockInfo />

            {/* Power-Off Exit Button (right of date/time) */}
            <button
              type="button"
              onClick={() => {
                if (showExitButton) {
                  setExitExamConfirmOpen(true);
                } else {
                  exitExamAndReturnToIntro();
                }
              }}
              className="h-full px-2.5 -mr-2 sm:-mr-3 flex items-center justify-center text-[#F3F3F3] hover:text-[#EF4444] transition-colors cursor-pointer"
              title={tr('Thoát bài thi', 'Exit exam')}
              aria-label={tr('Thoát bài thi', 'Exit exam')}
            >
              <Power className="w-4 h-4" />
            </button>
          </div>
        </div>

      {/* Confirm Exit Exam Modal (Auto-submit before exiting) */}
      {exitExamConfirmOpen && currentAttempt && (
        <div className="fixed inset-0 z-[70] bg-black/60 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-700 rounded-[1.5px] max-w-md w-full overflow-hidden shadow-lg">
            <div className="px-5 py-3 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#DCDCDC] dark:border-slate-700 flex items-center gap-2 text-[#333333] dark:text-white font-bold text-sm">
              <ShieldAlert className="w-4 h-4 text-[#DC2626] shrink-0" />
              <span>{tr('Xác nhận thoát bài thi', 'Confirm exit exam')}</span>
            </div>
            <div className="p-5 space-y-3 text-xs text-[#333333] dark:text-slate-300 leading-relaxed">
              <p>
                {tr(
                  'Nếu thoát bài thi ngay lúc này, hệ thống sẽ tự động nộp bài và ghi nhận điểm dựa trên các câu bạn đã trả lời.',
                  'If you exit the exam right now, the system will automatically submit your attempt and grade your answered questions.'
                )}
              </p>
              <div className="p-3 rounded-[1.5px] bg-[#F5F5F5] dark:bg-slate-800 border border-[#E5E5E5] dark:border-slate-700">
                {tr('Đã trả lời:', 'Answered:')}{' '}
                <strong>
                  {
                    orderedAttemptQuestions.filter((q) =>
                      isQuestionAnswered(currentAttempt.Answers[q.Question_ID])
                    ).length
                  }
                </strong>{' '}
                / {orderedAttemptQuestions.length} {tr('câu', 'questions')}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setPendingNavTarget(null);
                    setExitExamConfirmOpen(false);
                  }}
                  className="px-4 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors font-semibold cursor-pointer"
                >
                  {tr('Tiếp tục làm bài', 'Continue attempt')}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    finalizeSubmitAttempt(currentAttempt, true, pendingNavTarget ?? undefined)
                  }
                  className="px-4 py-2 rounded-[1.5px] bg-[#C9302C] hover:bg-[#AC2925] transition-colors text-white font-bold cursor-pointer"
                >
                  {tr('Nộp bài và thoát', 'Submit and Exit')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      </div>
    );
  };

  const imageZoomModal = zoomedImageUrl ? (
    <div
      className="fixed inset-0 z-[80] bg-black/75 flex items-center justify-center p-4"
      onClick={() => setZoomedImageUrl(null)}
    >
      <div
        className="max-w-5xl max-h-[90vh] bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-700 rounded-[1.5px] overflow-hidden shadow-xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-2.5 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#DCDCDC] dark:border-slate-700 flex items-center justify-between gap-3 shrink-0">
          <span className="text-xs font-bold text-[#333333] dark:text-slate-100">
            {tr('Xem ảnh phóng to', 'Enlarged image')}
          </span>
          <button
            type="button"
            onClick={() => setZoomedImageUrl(null)}
            className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            aria-label={tr('Đóng ảnh', 'Close image')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-2 flex items-center justify-center overflow-auto">
          <img
            src={zoomedImageUrl}
            alt={tr('Hình ảnh câu hỏi phóng to', 'Enlarged question image')}
            className="max-w-full max-h-[80vh] object-contain"
          />
        </div>
      </div>
    </div>
  ) : null;

  // ============================================================================
  // MODE 3: ATTEMPT SCREEN (CHUẨN GIAO DIỆN THI UEH MOODLE TRONG ẢNH)
  // ============================================================================
  if (mode === 'attempt' && currentAttempt) {
    const attemptAnsweredCount = orderedAttemptQuestions.filter((q) =>
      isQuestionAnswered(currentAttempt.Answers[q.Question_ID])
    ).length;
    const attemptFlaggedCount = orderedAttemptQuestions.filter((q) =>
      Boolean(currentAttempt.Answers[q.Question_ID]?.flagged)
    ).length;

    const renderQuestionNavGrid = (closeDrawerOnJump: boolean) => (
      <div className="grid grid-cols-6 gap-1.5">
        {orderedAttemptQuestions.map((q, idx) => {
          const ans = currentAttempt.Answers[q.Question_ID];
          const answered = isQuestionAnswered(ans);
          const flagged = Boolean(ans?.flagged);
          const isCurrent = focusedQuestionId === q.Question_ID;

          return (
            <button
              key={q.Question_ID}
              type="button"
              onClick={() => {
                jumpToQuestion(idx, q.Question_ID);
                if (closeDrawerOnJump) {
                  setMobileNavOpen(false);
                }
              }}
              className={`relative h-10 rounded-[1.5px] border text-xs flex flex-col justify-between overflow-hidden transition-colors cursor-pointer ${
                isCurrent
                  ? 'border-2 border-[#005F69] dark:border-teal-400 bg-white dark:bg-slate-950 text-[#005F69] dark:text-teal-300 font-bold'
                  : 'border-[#555555] dark:border-slate-600 bg-white dark:bg-slate-950 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 text-[#333333] dark:text-slate-100 font-semibold'
              }`}
              title={`${tr('Câu', 'Question')} ${idx + 1}${
                answered ? tr(' (Đã trả lời)', ' (Answered)') : tr(' (Chưa trả lời)', ' (Unanswered)')
              }${flagged ? tr(' · Đã đặt cờ', ' · Flagged') : ''}`}
            >
              <span
                className={`w-full text-center pt-1 leading-none ${
                  isCurrent ? 'font-bold text-[#005F69] dark:text-teal-300' : ''
                }`}
              >
                {idx + 1}
              </span>
              <span
                className={`w-full h-3.5 block ${
                  answered ? 'bg-[#008000] dark:bg-emerald-600' : 'bg-transparent'
                }`}
              />
              {flagged && (
                <span
                  className="absolute top-0 right-0 w-0 h-0 border-t-[9px] border-t-[#DC2626] border-l-[9px] border-l-transparent"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </div>
    );

    const attemptBody = (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN: QUESTION CARDS */}
        <div className="lg:col-span-9 space-y-4 pb-16 lg:pb-0">
          {/* Separate Square Countdown Timer Box pinned while scrolling */}
          <AttemptTimerBadge
            attemptId={currentAttempt.Attempt_ID}
            startedAt={currentAttempt.Started_At}
            timeLimitMin={activeQuiz.Time_Limit_Min}
            autoSubmit={Boolean(activeQuiz.Auto_Submit_On_Expire || isExamMode)}
            onExpire={() => finalizeSubmitAttempt(currentAttempt, false)}
            variant="box"
            stickyTopClass="top-[121px]"
          />

          <div className="space-y-6">
            {pagedQuestions.map((q, localIdx) => {
              const globalIndex = perPage > 0 ? currentPage * perPage + localIdx : localIdx;
              const ans = currentAttempt.Answers[q.Question_ID];
              const answered = isQuestionAnswered(ans);
              const flagged = Boolean(ans?.flagged);
              const optIds = currentAttempt.Option_Order[q.Question_ID] || q.Options.map((o) => o.id);
              const orderedOpts = optIds
                .map((id) => q.Options.find((o) => o.id === id))
                .filter((o): o is NonNullable<typeof o> => Boolean(o));

              return (
                <div
                  key={q.Question_ID}
                  ref={(el) => {
                    questionRefs.current[q.Question_ID] = el;
                  }}
                >
                  {/* Horizontal Moodle SEB .info bar */}
                  <div className="px-4 py-2.5 bg-[#F2F2F2] dark:bg-slate-800 border border-[#DFDFDF] dark:border-slate-700 rounded-[1.5px] flex flex-wrap items-center justify-between gap-3 text-[12px] text-[#333333] dark:text-slate-200">
                    <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                      <span className="text-[14px] font-bold text-[#333333] dark:text-white">
                        {tr('Câu Hỏi', 'Question')} {globalIndex + 1}
                      </span>
                      <span
                        className={
                          answered ? 'text-[#333333] dark:text-slate-200' : 'text-[#666666] dark:text-slate-400'
                        }
                      >
                        {answered ? tr('Câu trả lời đã được lưu', 'Answer saved') : tr('Chưa trả lời', 'Not yet answered')}
                      </span>
                      <span className="tabular-nums text-[#444444] dark:text-slate-300">
                        {tr('Đạt điểm', 'Marked out of')} {formatCommaDecimal(Number(q.Points) || 1)}
                      </span>
                      {q.Section && q.Section !== 'Chung' && (
                        <span className="text-[#666666] dark:text-slate-400">{q.Section}</span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        updateAttemptAnswer(q.Question_ID, (prev) => ({
                          ...prev,
                          flagged: !prev.flagged,
                        }))
                      }
                      className={`inline-flex items-center gap-1.5 text-xs font-normal cursor-pointer transition-colors ${
                        flagged
                          ? 'text-[#DC2626] dark:text-red-400 font-semibold'
                          : 'text-[#555555] dark:text-slate-300 hover:text-[#DC2626] dark:hover:text-red-400'
                      }`}
                    >
                      <Flag className={`w-3.5 h-3.5 ${flagged ? 'fill-current' : ''}`} />
                      <span>{flagged ? tr('Bỏ cờ', 'Remove flag') : tr('Đặt cờ', 'Flag question')}</span>
                    </button>
                  </div>

                  {/* Borderless Question Formulation Body */}
                  <div className="pt-3.5 pb-1 px-1 sm:px-2 bg-white dark:bg-transparent space-y-3.5">
                    {q.Question_Type === 'drag_drop_text' ? (
                      (() => {
                        const choices = q.Drag_Drop_Choices || [];
                        const orderedChoiceIds =
                          currentAttempt.Option_Order[q.Question_ID] &&
                          currentAttempt.Option_Order[q.Question_ID].length > 0
                            ? currentAttempt.Option_Order[q.Question_ID]
                            : choices.map((c) => c.id);
                        const orderedChoices = orderedChoiceIds
                          .map((cid) => choices.find((c) => c.id === cid))
                          .filter((c): c is NonNullable<typeof c> => Boolean(c));
                        const dragAnswers = ans?.dragDropAnswers || {};
                        const usedChoiceIds = new Set(Object.values(dragAnswers).filter(Boolean));
                        const availableChoices = orderedChoices.filter((c) => !usedChoiceIds.has(c.id));

                        const assignChoiceToBlank = (blankNumStr: string, choiceId: string) => {
                          updateAttemptAnswer(q.Question_ID, (prev) => {
                            const nextMap: Record<string, string> = { ...(prev.dragDropAnswers || {}) };
                            Object.keys(nextMap).forEach((k) => {
                              if (nextMap[k] === choiceId) delete nextMap[k];
                            });
                            nextMap[blankNumStr] = choiceId;
                            return { ...prev, dragDropAnswers: nextMap };
                          });
                          setPickedDragChip(null);
                        };

                        const clearBlank = (blankNumStr: string) => {
                          updateAttemptAnswer(q.Question_ID, (prev) => {
                            const nextMap: Record<string, string> = { ...(prev.dragDropAnswers || {}) };
                            delete nextMap[blankNumStr];
                            return { ...prev, dragDropAnswers: nextMap };
                          });
                        };

                        const segments = q.Prompt.split(/(\[\[\d+\]\])/g);

                        return (
                          <div className="space-y-3.5">
                            <div className="text-[14px] text-[#333333] dark:text-slate-100 leading-8 font-normal">
                              {segments.map((seg, sIdx) => {
                                const blankMatch = seg.match(/^\[\[(\d+)\]\]$/);
                                if (!blankMatch) {
                                  return <MathText key={sIdx} inline text={seg} />;
                                }
                                const bNum = blankMatch[1];
                                const assignedId = dragAnswers[bNum];
                                const assignedChoice = choices.find((c) => c.id === assignedId);
                                const isActivePickTarget =
                                  pickedDragChip && pickedDragChip.questionId === q.Question_ID;

                                return (
                                  <span
                                    key={sIdx}
                                    onDragOver={(e) => e.preventDefault()}
                                    onDrop={(e) => {
                                      e.preventDefault();
                                      const droppedChoiceId = e.dataTransfer.getData('text/plain');
                                      if (droppedChoiceId) {
                                        assignChoiceToBlank(bNum, droppedChoiceId);
                                      }
                                    }}
                                    onClick={() => {
                                      if (isActivePickTarget) {
                                        assignChoiceToBlank(bNum, pickedDragChip.choiceId);
                                      } else if (assignedChoice) {
                                        clearBlank(bNum);
                                      }
                                    }}
                                    title={
                                      assignedChoice
                                        ? tr(
                                            'Bấm để bỏ thẻ từ khỏi ô trống này',
                                            'Click to remove tile from this blank'
                                          )
                                        : tr(
                                            'Kéo thẻ từ vào đây hoặc chọn thẻ từ bên dưới',
                                            'Drag a tile here or select one below'
                                          )
                                    }
                                    className={`rounded-[1.5px] inline-flex items-center justify-center min-w-[96px] px-2.5 py-0.5 mx-1 border text-[13px] align-baseline transition-colors cursor-pointer select-none ${
                                      assignedChoice
                                        ? 'border-[#005F69] bg-[#EDF6F5] dark:bg-teal-950/50 text-[#005F69] dark:text-teal-200 font-semibold'
                                        : isActivePickTarget
                                        ? 'border-dashed border-[#0075FF] bg-blue-50/70 dark:bg-blue-950/40 text-[#0075FF] font-semibold'
                                        : 'border-dashed border-[#999999] dark:border-slate-600 bg-[#FAFAFA] dark:bg-slate-800/70 text-[#777777] dark:text-slate-400'
                                    }`}
                                  >
                                    {assignedChoice ? assignedChoice.text : tr(`Ô trống ${bNum}`, `Blank ${bNum}`)}
                                  </span>
                                );
                              })}
                            </div>

                            {q.Image_Data_Url && (
                              <div className="space-y-1">
                                <img
                                  src={q.Image_Data_Url}
                                  alt={tr(`Hình minh họa câu ${globalIndex + 1}`, `Question ${globalIndex + 1} image`)}
                                  onClick={() => setZoomedImageUrl(q.Image_Data_Url!)}
                                  className="max-w-full max-h-[360px] object-contain border border-[#DCDCDC] dark:border-slate-700 bg-white cursor-pointer rounded-[1.5px]"
                                />
                                <div className="text-[11px] text-[#777777] dark:text-slate-400">
                                  {tr('Nhấn vào ảnh để phóng to', 'Click image to zoom')}
                                </div>
                              </div>
                            )}

                            <div
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={(e) => {
                                e.preventDefault();
                                const droppedChoiceId = e.dataTransfer.getData('text/plain');
                                if (!droppedChoiceId) return;
                                updateAttemptAnswer(q.Question_ID, (prev) => {
                                  const nextMap = { ...(prev.dragDropAnswers || {}) };
                                  Object.keys(nextMap).forEach((k) => {
                                    if (nextMap[k] === droppedChoiceId) delete nextMap[k];
                                  });
                                  return { ...prev, dragDropAnswers: nextMap };
                                });
                              }}
                              className="p-3 border border-[#DCDCDC] dark:border-slate-700 bg-[#F8F9FA] dark:bg-slate-800/50 space-y-2"
                            >
                              <div className="text-[11px] text-[#555555] dark:text-slate-400">
                                {tr(
                                  'Kéo thẻ từ thả vào ô trống (hoặc bấm chọn thẻ rồi bấm vào ô trống):',
                                  'Drag word tiles into blanks (or click a tile then click a blank):'
                                )}
                              </div>
                              <div className="flex flex-wrap gap-2">
                                {availableChoices.length === 0 ? (
                                  <span className="text-xs text-slate-400 italic">
                                    {tr(
                                      'Đã đặt hết các thẻ từ vào ô trống (bấm vào ô đã điền để trả thẻ về).',
                                      'All tiles have been placed (click a filled blank to return its tile).'
                                    )}
                                  </span>
                                ) : (
                                  availableChoices.map((choice) => {
                                    const isPicked =
                                      pickedDragChip?.questionId === q.Question_ID &&
                                      pickedDragChip.choiceId === choice.id;
                                    return (
                                      <button
                                        key={choice.id}
                                        type="button"
                                        draggable
                                        onDragStart={(e) => {
                                          e.dataTransfer.setData('text/plain', choice.id);
                                          setPickedDragChip({ questionId: q.Question_ID, choiceId: choice.id });
                                        }}
                                        onClick={() =>
                                          setPickedDragChip((prev) =>
                                            prev?.questionId === q.Question_ID && prev.choiceId === choice.id
                                              ? null
                                              : { questionId: q.Question_ID, choiceId: choice.id }
                                          )
                                        }
                                        className={`px-3 py-1 rounded-[1.5px] border text-[13px] font-semibold transition-colors cursor-grab active:cursor-grabbing ${
                                          isPicked
                                            ? 'border-[#0075FF] bg-[#0075FF] text-white'
                                            : 'border-[#CCCCCC] dark:border-slate-600 bg-white dark:bg-slate-900 text-[#333333] dark:text-slate-100 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300'
                                        }`}
                                      >
                                        {choice.text}
                                      </button>
                                    );
                                  })
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })()
                    ) : (
                      <>
                        <div className="text-[14px] text-[#333333] dark:text-slate-100 leading-relaxed font-normal">
                          <MathText text={q.Prompt} />
                        </div>

                        {q.Image_Data_Url && (
                          <div className="space-y-1">
                            <img
                              src={q.Image_Data_Url}
                              alt={tr(`Hình minh họa câu ${globalIndex + 1}`, `Question ${globalIndex + 1} image`)}
                              onClick={() => setZoomedImageUrl(q.Image_Data_Url!)}
                              className="max-w-full max-h-[360px] object-contain border border-[#DCDCDC] dark:border-slate-700 bg-white cursor-pointer rounded-[1.5px]"
                            />
                            <div className="text-[11px] text-[#777777] dark:text-slate-400">
                              {tr('Nhấn vào ảnh để phóng to', 'Click image to zoom')}
                            </div>
                          </div>
                        )}

                        {q.Question_Type === 'multiple' && (
                          <div className="text-[11px] font-semibold text-[#005F69] dark:text-teal-400">
                            {tr('Chọn một hoặc nhiều đáp án đúng', 'Select one or more')}
                          </div>
                        )}

                        {q.Question_Type === 'short_answer' && (
                          <div className="flex flex-wrap items-center gap-3 pl-1 sm:pl-2">
                            <label
                              htmlFor={`quiz-short-ans-${currentAttempt.Attempt_ID}-${q.Question_ID}`}
                              className="text-[13px] font-semibold text-[#333333] dark:text-slate-200"
                            >
                              {tr('Câu trả lời:', 'Answer:')}
                            </label>
                            <input
                              id={`quiz-short-ans-${currentAttempt.Attempt_ID}-${q.Question_ID}`}
                              name={`shortAnswer_${q.Question_ID}`}
                              type="text"
                              autoComplete="off"
                              value={ans?.textAnswer || ''}
                              onChange={(e) =>
                                updateAttemptAnswer(q.Question_ID, (prev) => ({
                                  ...prev,
                                  textAnswer: e.target.value,
                                }))
                              }
                              placeholder={tr('Nhập câu trả lời ngắn của bạn...', 'Enter your short answer...')}
                              className="w-full max-w-md px-3 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-[13.5px] text-[#333333] dark:text-slate-100 focus:outline-none focus:border-[#005F69]"
                            />
                          </div>
                        )}

                        {q.Question_Type === 'matching' && (
                          <div className="border border-[#DFDFDF] dark:border-slate-700 divide-y divide-[#EAEAEA] dark:divide-slate-800 max-w-3xl rounded-[1.5px]">
                            {(q.Matching_Pairs || []).map((pair, pIdx) => {
                              const candidateMatches =
                                currentAttempt.Option_Order[q.Question_ID] &&
                                currentAttempt.Option_Order[q.Question_ID].length > 0
                                  ? currentAttempt.Option_Order[q.Question_ID]
                                  : Array.from(
                                      new Set([
                                        ...(q.Matching_Pairs || []).map((x) => x.match).filter(Boolean),
                                        ...(q.Matching_Distractors || []).filter(Boolean),
                                      ])
                                    );
                              const chosenMatch = ans?.matchingAnswers?.[pair.id] || '';
                              return (
                                <div
                                  key={pair.id || pIdx}
                                  className="p-2.5 grid grid-cols-1 sm:grid-cols-[1fr_240px] items-center gap-3 bg-white dark:bg-slate-900"
                                >
                                  <div className="text-[13.5px] text-[#333333] dark:text-slate-200">
                                    <MathText inline text={pair.prompt} />
                                  </div>
                                  <select
                                    id={`quiz-match-${currentAttempt.Attempt_ID}-${q.Question_ID}-${pair.id || pIdx}`}
                                    name={`match_${q.Question_ID}_${pair.id || pIdx}`}
                                    value={chosenMatch}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      updateAttemptAnswer(q.Question_ID, (prev) => ({
                                        ...prev,
                                        matchingAnswers: {
                                          ...(prev.matchingAnswers || {}),
                                          [pair.id]: val,
                                        },
                                      }));
                                    }}
                                    aria-label={`${tr('Chọn cặp ghép', 'Choose match')} ${pIdx + 1}`}
                                    className="w-full px-2.5 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-[13px] text-[#333333] dark:text-slate-100 focus:outline-none focus:border-[#005F69] cursor-pointer"
                                  >
                                    <option value="">{tr('Chọn...', 'Choose...')}</option>
                                    {candidateMatches.map((mOpt, mIdx) => (
                                      <option key={mIdx} value={mOpt}>
                                        {mOpt}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {(q.Question_Type === 'single' ||
                          q.Question_Type === 'multiple' ||
                          q.Question_Type === 'true_false') && (
                          <div className="space-y-1.5 pl-1 sm:pl-2">
                            {orderedOpts.map((opt, displayOptIdx) => {
                              const selected = (ans?.selectedOptionIds || []).includes(opt.id);
                              const displayLetter = OPTION_LABELS[displayOptIdx] || opt.id;
                              const isRadio =
                                q.Question_Type === 'single' || q.Question_Type === 'true_false';
                              const optText =
                                q.Question_Type === 'true_false'
                                  ? opt.id === 'true'
                                    ? tr('Đúng', 'True')
                                    : opt.id === 'false'
                                    ? tr('Sai', 'False')
                                    : opt.text
                                  : opt.text;
                              const optInputId = `quiz-opt-${currentAttempt.Attempt_ID}-${q.Question_ID}-${opt.id}`;
                              return (
                                <label
                                  key={opt.id}
                                  htmlFor={optInputId}
                                  className="flex items-start gap-2.5 py-1.5 px-2 -mx-2 rounded-[1.5px] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer select-none text-[13.5px] text-[#333333] dark:text-slate-200"
                                >
                                  <input
                                    id={optInputId}
                                    type={isRadio ? 'radio' : 'checkbox'}
                                    name={`q_${currentAttempt.Attempt_ID}_${q.Question_ID}`}
                                    checked={selected}
                                    onChange={() => {
                                      updateAttemptAnswer(q.Question_ID, (prev) => {
                                        if (isRadio) {
                                          return { ...prev, selectedOptionIds: [opt.id] };
                                        }
                                        const exists = prev.selectedOptionIds.includes(opt.id);
                                        return {
                                          ...prev,
                                          selectedOptionIds: exists
                                            ? prev.selectedOptionIds.filter((id) => id !== opt.id)
                                            : [...prev.selectedOptionIds, opt.id],
                                        };
                                      });
                                    }}
                                    className="mt-1 w-4 h-4 accent-[#0075FF] cursor-pointer shrink-0"
                                  />
                                  <span className="leading-relaxed">
                                    {q.Question_Type !== 'true_false' && (
                                      <span className="font-medium mr-1.5">{displayLetter}.</span>
                                    )}
                                    <MathText inline text={optText} />
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </>
                    )}

                    {answered && (
                      <div className="pl-1 sm:pl-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() =>
                            updateAttemptAnswer(q.Question_ID, (prev) => ({
                              ...prev,
                              selectedOptionIds: [],
                              textAnswer: '',
                              matchingAnswers: {},
                              dragDropAnswers: {},
                            }))
                          }
                          className="text-xs font-normal text-[#F26522] hover:text-[#d95314] transition-colors cursor-pointer"
                        >
                          {tr('Xóa lựa chọn', 'Clear my choice')}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom Pagination & Finish Attempt Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-2">
              {perPage > 0 && currentPage > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const nextPage = currentPage - 1;
                    setCurrentPage(nextPage);
                    const nextQ = perPage > 0 ? orderedAttemptQuestions[nextPage * perPage] : null;
                    if (nextQ) setFocusedQuestionId(nextQ.Question_ID);
                    scrollAttemptToTop();
                  }}
                  className="inline-flex items-center gap-1 px-4 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-[#ECECEC] dark:bg-slate-900 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors text-xs font-semibold text-[#333333] dark:text-slate-200 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{tr('Trang trước', 'Previous page')}</span>
                </button>
              )}
              {perPage > 0 && (
                <span className="text-xs text-[#666666] dark:text-slate-400">
                  {tr('Trang', 'Page')} {currentPage + 1} / {totalPages}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {perPage > 0 && currentPage < totalPages - 1 ? (
                <button
                  type="button"
                  onClick={() => {
                    const nextPage = currentPage + 1;
                    setCurrentPage(nextPage);
                    const nextQ = perPage > 0 ? orderedAttemptQuestions[nextPage * perPage] : null;
                    if (nextQ) setFocusedQuestionId(nextQ.Question_ID);
                    scrollAttemptToTop();
                  }}
                  className="inline-flex items-center gap-1 px-5 py-2 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] transition-colors text-white text-xs font-semibold cursor-pointer"
                >
                  <span>{tr('Trang tiếp theo', 'Next page')}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setMode('summary')}
                  className="px-5 py-2 rounded-[1.5px] bg-ueh-orange hover:bg-[#d95314] transition-colors text-white text-xs font-semibold cursor-pointer"
                >
                  {tr('Làm xong ...', 'Finish attempt ...')}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* DESKTOP RIGHT SIDEBAR: BẢNG CÂU HỎI */}
        <aside
          className={`hidden lg:flex lg:flex-col lg:col-span-3 lg:sticky ${
            isExamMode
              ? 'lg:top-[121px] lg:max-h-[calc(100vh-176px)]'
              : 'lg:top-[121px] lg:max-h-[calc(100vh-137px)]'
          } bg-[#F5F5F5] dark:bg-slate-900 rounded-[1.5px] overflow-hidden shadow-[2px_2px_0_rgba(0,0,0,0.08)] dark:shadow-[2px_2px_0_rgba(0,0,0,0.35)]`}
        >
          <div className="px-3.5 py-2.5 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#EAEAEA] dark:border-slate-700/80 flex items-center gap-2.5 shrink-0">
            <span className="w-7 h-7 flex items-center justify-center shrink-0">
              <MoodleOverviewAsteriskBlockIcon className="w-7 h-7" />
            </span>
            <h2 className="text-[14px] font-bold text-[#333333] dark:text-slate-100">
              {tr('Bảng câu hỏi', 'Quiz navigation')}
            </h2>
          </div>

          <div className="p-3.5 space-y-4 overflow-y-auto">
            {renderQuestionNavGrid(false)}

            <div className="pt-1 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setMode('summary')}
                className="text-left text-xs font-normal text-[#F26522] hover:text-[#d95314] transition-colors cursor-pointer"
              >
                {tr('Làm xong ...', 'Finish attempt ...')}
              </button>
              {!isExamMode && (
                <button
                  type="button"
                  onClick={() => setMode('intro')}
                  className="text-left text-[11px] text-[#666666] dark:text-slate-400 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                >
                  {tr('← Quay lại thông tin bài thi', '← Back to quiz info')}
                </button>
              )}
            </div>
          </div>
        </aside>

        {/* MOBILE / TABLET FLOATING QUESTION NAVIGATOR BUTTON */}
        <button
          type="button"
          onClick={() => setMobileNavOpen(true)}
          className={`fixed right-4 z-[62] lg:hidden inline-flex items-center gap-2 px-3.5 py-2.5 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] transition-colors text-white border border-white/25 shadow-lg text-xs font-bold cursor-pointer ${
            isExamLocked ? 'bottom-12' : 'bottom-4'
          }`}
          aria-label={tr('Mở nhanh bảng câu hỏi', 'Open quiz navigation')}
        >
          <LayoutGrid className="w-4 h-4 text-[#F26522] shrink-0" />
          <span>
            {tr('Bảng câu hỏi', 'Questions')} ({attemptAnsweredCount}/{orderedAttemptQuestions.length})
          </span>
          {attemptFlaggedCount > 0 && (
            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-[#DC2626] text-white text-[10px] font-bold rounded-[1.5px]">
              <Flag className="w-2.5 h-2.5 fill-current" />
              {attemptFlaggedCount}
            </span>
          )}
        </button>

        {/* MOBILE / TABLET FLOATING QUESTION NAVIGATOR DRAWER */}
        {mobileNavOpen && (
          <div
            className="fixed inset-0 z-[66] lg:hidden bg-black/55 flex flex-col justify-end"
            onClick={() => setMobileNavOpen(false)}
          >
            <div
              className="bg-[#F5F5F5] dark:bg-slate-900 border-t-2 border-[#F26522] rounded-[1.5px] max-h-[78vh] flex flex-col shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#DCDCDC] dark:border-slate-700 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 flex items-center justify-center shrink-0">
                    <MoodleOverviewAsteriskBlockIcon className="w-7 h-7" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[14px] font-bold text-[#333333] dark:text-white truncate">
                      {tr('Bảng câu hỏi', 'Quiz navigation')} ({attemptAnsweredCount}/{orderedAttemptQuestions.length}{' '}
                      {tr('câu', 'questions')})
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <AttemptTimerBadge
                    attemptId={currentAttempt.Attempt_ID}
                    startedAt={currentAttempt.Started_At}
                    timeLimitMin={activeQuiz.Time_Limit_Min}
                    autoSubmit={Boolean(activeQuiz.Auto_Submit_On_Expire || isExamMode)}
                    onExpire={() => finalizeSubmitAttempt(currentAttempt, false)}
                    variant="inline"
                  />
                  <button
                    type="button"
                    onClick={() => setMobileNavOpen(false)}
                    className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                    aria-label={tr('Đóng bảng câu hỏi', 'Close quiz navigation')}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="p-4 overflow-y-auto space-y-4">
                {renderQuestionNavGrid(true)}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E0E0E0] dark:border-slate-700">
                  {!isExamMode ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileNavOpen(false);
                        setMode('intro');
                      }}
                      className="text-xs text-[#666666] dark:text-slate-400 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                    >
                      {tr('← Quay lại thông tin bài thi', '← Back to quiz info')}
                    </button>
                  ) : (
                    <span className="text-[11px] text-[#666666] dark:text-slate-400">
                      {tr('Bấm số câu để nhảy nhanh', 'Tap a question number to jump')}
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMobileNavOpen(false);
                      setMode('summary');
                    }}
                    className="px-4 py-2 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] transition-colors text-white text-xs font-bold cursor-pointer"
                  >
                    {tr('Làm xong ...', 'Finish attempt ...')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {imageZoomModal}
      </div>
    );

    return isExamMode ? renderExamLockedShell(attemptBody, true) : attemptBody;
  }

  // ============================================================================
  // MODE 4: SUMMARY OF ATTEMPT (TÓM TẮT BÀI LÀM TRƯỚC KHI NỘP)
  // ============================================================================
  if (mode === 'summary' && currentAttempt) {
    const answeredCount = orderedAttemptQuestions.filter((q) =>
      isQuestionAnswered(currentAttempt.Answers[q.Question_ID])
    ).length;
    const unansweredCount = orderedAttemptQuestions.length - answeredCount;

    const summaryContent = (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div
          className={`${
            isExamMode ? 'lg:col-span-12' : 'lg:col-span-9'
          } bg-white dark:bg-slate-900 rounded-[1.5px] overflow-hidden`}
        >
          <div className="px-5 py-3 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#EAEAEA] dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 flex items-center justify-center shrink-0">
                <MoodleQuizBlockIcon className="w-7 h-7" />
              </span>
              <h1 className="text-[16px] font-bold text-[#333333] dark:text-white">
                {activeQuiz.Title} — {tr('Tóm tắt bài làm', 'Summary of attempt')}
              </h1>
            </div>
            <AttemptTimerBadge
              attemptId={currentAttempt.Attempt_ID}
              startedAt={currentAttempt.Started_At}
              timeLimitMin={activeQuiz.Time_Limit_Min}
              autoSubmit={Boolean(activeQuiz.Auto_Submit_On_Expire || isExamMode)}
              onExpire={() => finalizeSubmitAttempt(currentAttempt, false)}
              variant="inline"
            />
          </div>

          <div className="p-5 space-y-4">
            {unansweredCount > 0 && (
              <div className="p-3 rounded-[1.5px] bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 font-medium">
                {lang === 'en' ? (
                  <>
                    You still have <strong>{unansweredCount}</strong> unanswered{' '}
                    {unansweredCount === 1 ? 'question' : 'questions'}. You can click any question number below to review before submitting.
                  </>
                ) : (
                  <>
                    Bạn còn <strong>{unansweredCount}</strong> câu hỏi chưa trả lời. Bạn có thể bấm vào số câu bên dưới để quay lại kiểm tra trước khi nộp bài.
                  </>
                )}
              </div>
            )}

            <div className="overflow-x-auto border border-[#DCDCDC] dark:border-slate-700 rounded-[1.5px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#DCDCDC] dark:border-slate-700 text-[#333333] dark:text-slate-300">
                    <th className="py-2.5 px-4 font-bold">{tr('Câu hỏi', 'Question')}</th>
                    <th className="py-2.5 px-4 font-bold">{tr('Trạng thái', 'Status')}</th>
                    <th className="py-2.5 px-4 font-bold text-right">{tr('Đặt cờ', 'Flagged')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEAEA] dark:divide-slate-800">
                  {orderedAttemptQuestions.map((q, idx) => {
                    const ans = currentAttempt.Answers[q.Question_ID];
                    const answered = isQuestionAnswered(ans);
                    const flagged = Boolean(ans?.flagged);
                    return (
                      <tr key={q.Question_ID}>
                        <td className="py-2 px-4">
                          <button
                            onClick={() => {
                              setMode('attempt');
                              setTimeout(() => jumpToQuestion(idx, q.Question_ID), 40);
                            }}
                            className="font-bold text-[#005F69] dark:text-teal-400 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer"
                          >
                            {tr('Câu', 'Question')} {idx + 1}
                          </button>
                        </td>
                        <td className="py-2 px-4">
                          {answered ? (
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                              {tr('Câu trả lời đã được lưu', 'Answer saved')}
                            </span>
                          ) : (
                            <span className="text-ueh-orange font-semibold">{tr('Chưa trả lời', 'Not yet answered')}</span>
                          )}
                        </td>
                        <td className="py-2 px-4 text-right">
                          {flagged ? (
                            <span className="inline-flex items-center gap-1 text-ueh-danger font-semibold">
                              <Flag className="w-3.5 h-3.5 fill-current" /> {tr('Đã đặt cờ', 'Flagged')}
                            </span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setMode('attempt')}
                className="px-4 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-[#ECECEC] dark:bg-slate-900 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors text-xs font-semibold text-[#333333] dark:text-slate-200 cursor-pointer"
              >
                {tr('◄ Quay lại làm bài', '◄ Return to attempt')}
              </button>
              <button
                type="button"
                onClick={() => setSubmitConfirmOpen(true)}
                className="px-5 py-2.5 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] transition-colors text-white text-xs font-semibold cursor-pointer"
              >
                {tr('Nộp bài và kết thúc', 'Submit all and finish')}
              </button>
            </div>
          </div>
        </div>

        {!isExamMode && (
          <MoodleNavigationBlock
            courses={data.courses}
            quizzes={quizzes}
            courseTopics={data.courseTopics || []}
            courseMaterials={data.courseMaterials || []}
            activeQuizId={activeQuiz.Quiz_ID}
            onSelectQuiz={(qid) => onSelectQuiz(qid)}
            onGoDashboard={() => {
              onSelectQuiz(null);
              setMode('hub');
            }}
            onOpenCourse={onOpenCourse}
            onOpenCourseGrades={onOpenCourseGrades}
            onSelectCourseSection={onOpenCourseSection}
            onOpenFriends={onOpenFriends}
          />
        )}

        {/* Confirm Final Submit Modal (Moodle Style) */}
        {submitConfirmOpen && (
          <div className="fixed inset-0 z-[70] bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-700 rounded-[1.5px] max-w-md w-full overflow-hidden shadow-md">
              <div className="px-5 py-3 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#DCDCDC] dark:border-slate-700 text-[#333333] dark:text-white font-bold text-sm">
                {tr('Xác nhận nộp bài thi', 'Confirmation')}
              </div>
              <div className="p-5 space-y-3 text-xs text-[#333333] dark:text-slate-300">
                <p>
                  {tr(
                    'Một khi đã nộp bài, bạn sẽ không thể thay đổi câu trả lời của lượt làm bài này nữa.',
                    'Once you submit, you will no longer be able to change your answers for this attempt.'
                  )}
                </p>
                <div className="p-3 rounded-[1.5px] bg-[#F5F5F5] dark:bg-slate-800 border border-[#E5E5E5] dark:border-slate-700">
                  {lang === 'en' ? (
                    <>
                      Answered: <strong>{answeredCount}</strong> / {orderedAttemptQuestions.length}
                      {unansweredCount > 0 && ` · Unanswered: ${unansweredCount}`}
                    </>
                  ) : (
                    <>
                      Đã trả lời: <strong>{answeredCount}</strong> / {orderedAttemptQuestions.length} câu
                      {unansweredCount > 0 && ` · Chưa trả lời: ${unansweredCount} câu`}
                    </>
                  )}
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSubmitConfirmOpen(false)}
                    className="px-4 py-2 rounded-[1.5px] bg-[#C9302C] hover:bg-[#AC2925] transition-colors text-white font-semibold cursor-pointer"
                  >
                    {tr('Hủy', 'Cancel')}
                  </button>
                  <button
                    type="button"
                    onClick={() => finalizeSubmitAttempt(currentAttempt, false)}
                    className="px-4 py-2 rounded-[1.5px] bg-ueh-orange hover:bg-[#d95314] transition-colors text-white font-bold cursor-pointer"
                  >
                    {tr('Nộp bài và kết thúc', 'Submit all and finish')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    );

    return isExamMode ? renderExamLockedShell(summaryContent, true) : summaryContent;
  }

  // ============================================================================
  // MODE 4B: EXAM RESULT SUMMARY (ONLY SCORE SUMMARY + 30S AUTO-EXIT)
  // ============================================================================
  if (mode === 'examResult' && reviewAttempt) {
    const passed = reviewAttempt.Score_10 >= (activeQuiz.Pass_Score_10 || 5);
    const examResultBody = (
      <div className="max-w-3xl mx-auto space-y-5 py-2">
        <div className="bg-white dark:bg-slate-900 rounded-[1.5px] overflow-hidden">
          <div className="px-5 py-3.5 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#EAEAEA] dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-7 h-7 flex items-center justify-center shrink-0">
                <MoodleQuizBlockIcon className="w-7 h-7" />
              </span>
              <h1 className="text-[16px] font-bold text-[#333333] dark:text-white">
                {tr('Kết quả bài thi:', 'Exam result:')} {activeQuiz.Title}
              </h1>
            </div>
            <div className="px-3 py-1 bg-white dark:bg-slate-900 border border-[#D4C4BE] dark:border-slate-700 text-xs font-semibold tabular-nums text-[#C84B2A] dark:text-orange-400 rounded-[1.5px]">
              {tr(`Tự động thoát sau ${examResultCountdown}s`, `Auto-exit in ${examResultCountdown}s`)}
            </div>
          </div>

          <div className="p-5 space-y-4">
            <div className="border border-[#DCDCDC] dark:border-slate-700 rounded-[1.5px] overflow-hidden text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#DCDCDC] dark:divide-slate-700">
                <div className="divide-y divide-[#EAEAEA] dark:divide-slate-800">
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="font-semibold text-[#666666]">{tr('Bắt đầu vào lúc', 'Started on')}</span>
                    <span>{formatMoodleDateTime(reviewAttempt.Started_At, lang)}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="font-semibold text-[#666666]">{tr('Kết thúc lúc', 'Completed on')}</span>
                    <span>{formatMoodleDateTime(reviewAttempt.Submitted_At, lang)}</span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="font-semibold text-[#666666]">{tr('Thời gian thực hiện', 'Time taken')}</span>
                    <span className="tabular-nums">{formatDurationHMS(reviewAttempt.Duration_Sec)}</span>
                  </div>
                </div>
                <div className="divide-y divide-[#EAEAEA] dark:divide-slate-800">
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="font-semibold text-[#666666]">{tr('Số câu trả lời đúng', 'Correct answers')}</span>
                    <span className="font-semibold text-[#333333] dark:text-white tabular-nums">
                      {reviewAttempt.Correct_Count} / {reviewAttempt.Total_Count}
                    </span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="font-semibold text-[#666666]">{tr('Điểm lượt thi thang 10', 'Attempt grade out of 10')}</span>
                    <span
                      className={`font-semibold text-sm tabular-nums ${
                        passed ? 'text-emerald-700 dark:text-emerald-400' : 'text-ueh-danger'
                      }`}
                    >
                      {formatCommaDecimal(reviewAttempt.Score_10)} / 10,00 ({passed ? tr('Đạt', 'Passed') : tr('Chưa đạt', 'Not passed')})
                    </span>
                  </div>
                  <div className="flex justify-between px-4 py-2.5">
                    <span className="font-semibold text-[#666666]">{tr('Điểm chính thức của bài thi', 'Final exam grade')}</span>
                    <span className="font-semibold text-[#005F69] dark:text-teal-400 tabular-nums">
                      {computedFinalGrade !== null ? `${formatCommaDecimal(computedFinalGrade)} / 10,00` : '—'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-3.5 rounded-[1.5px] bg-[#EDF6F5] dark:bg-teal-950/40 border border-[#005F69]/25 dark:border-teal-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="text-[#333333] dark:text-slate-200 leading-relaxed">
                {lang === 'en' ? (
                  <>
                    The system will exit exam mode automatically in{' '}
                    <strong className="tabular-nums text-[#C84B2A] dark:text-orange-400">
                      {examResultCountdown} seconds
                    </strong>
                    . To review detailed answers, please click <strong>Review</strong> in the attempt history table.
                  </>
                ) : (
                  <>
                    Hệ thống sẽ tự động thoát chế độ thi sau{' '}
                    <strong className="tabular-nums text-[#C84B2A] dark:text-orange-400">
                      {examResultCountdown} giây
                    </strong>
                    . Để xem lại chi tiết đáp án, vui lòng bấm mục <strong>Xem lại</strong> trong bảng lịch sử làm bài.
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => exitExamAndReturnToIntro()}
                className="px-4 py-2 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] transition-colors text-white font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {tr('Thoát chế độ thi ngay', 'Exit exam mode now')}
              </button>
            </div>
          </div>
        </div>
      </div>
    );

    return isExamMode ? renderExamLockedShell(examResultBody, false) : examResultBody;
  }

  // ============================================================================
  // MODE 5: REVIEW ATTEMPT (XEM LẠI KẾT QUẢ & ĐÁP ÁN)
  // ============================================================================
  if (mode === 'review' && reviewAttempt) {
    const courseGradeItems = activeQuizCourse
      ? data.gradeItems.filter((it) => it.Course_ID === activeQuizCourse.Course_ID)
      : [];
    const passed = reviewAttempt.Score_10 >= (activeQuiz.Pass_Score_10 || 5);

    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-9 space-y-5">
          {/* Summary Block */}
          <div className="bg-white dark:bg-slate-900 rounded-[1.5px] overflow-hidden">
            <div className="px-5 py-3 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#EAEAEA] dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 flex items-center justify-center shrink-0">
                  <MoodleQuizBlockIcon className="w-7 h-7" />
                </span>
                <h1 className="text-[16px] font-bold text-[#333333] dark:text-white">
                  {tr('Xem lại bài làm:', 'Review attempt:')} {activeQuiz.Title}
                </h1>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setMode('intro')}
                  className="px-3 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors text-xs font-semibold text-[#333333] dark:text-slate-200 cursor-pointer"
                >
                  {tr('Kết thúc xem lại', 'Finish review')}
                </button>
                {availability.code === 'open' && !limitReached && (
                  <button
                    onClick={startOrResumeAttempt}
                    className="px-3 py-1.5 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] transition-colors text-white text-xs font-semibold cursor-pointer"
                  >
                    {tr('Làm lại', 'Re-attempt quiz')}
                  </button>
                )}
              </div>
            </div>

            <div className="p-5 space-y-4">
              {/* Moodle Result Metadata Table */}
              <div className="border border-[#DCDCDC] dark:border-slate-700 rounded-[1.5px] overflow-hidden text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#DCDCDC] dark:divide-slate-700">
                  <div className="divide-y divide-[#EAEAEA] dark:divide-slate-800">
                    <div className="flex justify-between px-4 py-2">
                      <span className="font-semibold text-[#666666]">{tr('Bắt đầu vào lúc', 'Started on')}</span>
                      <span>{formatMoodleDateTime(reviewAttempt.Started_At, lang)}</span>
                    </div>
                    <div className="flex justify-between px-4 py-2">
                      <span className="font-semibold text-[#666666]">{tr('Kết thúc lúc', 'Completed on')}</span>
                      <span>{formatMoodleDateTime(reviewAttempt.Submitted_At, lang)}</span>
                    </div>
                    <div className="flex justify-between px-4 py-2">
                      <span className="font-semibold text-[#666666]">{tr('Thời gian thực hiện', 'Time taken')}</span>
                      <span>{formatDurationHMS(reviewAttempt.Duration_Sec)}</span>
                    </div>
                  </div>
                  <div className="divide-y divide-[#EAEAEA] dark:divide-slate-800">
                    <div className="flex justify-between px-4 py-2">
                      <span className="font-semibold text-[#666666]">{tr('Số câu trả lời đúng', 'Correct answers')}</span>
                      <span className="font-semibold text-[#333333] dark:text-white tabular-nums">
                        {reviewAttempt.Correct_Count} / {reviewAttempt.Total_Count}
                      </span>
                    </div>
                    <div className="flex justify-between px-4 py-2">
                      <span className="font-semibold text-[#666666]">{tr('Điểm lượt thi thang 10', 'Attempt grade out of 10')}</span>
                      <span className={`font-semibold text-sm ${passed ? 'text-emerald-700 dark:text-emerald-400' : 'text-ueh-danger'}`}>
                        {formatCommaDecimal(reviewAttempt.Score_10)} / 10,00 ({passed ? tr('Đạt', 'Passed') : tr('Chưa đạt', 'Not passed')})
                      </span>
                    </div>
                    <div className="flex justify-between px-4 py-2">
                      <span className="font-semibold text-[#666666]">{tr('Điểm chính thức của bài thi', 'Final exam grade')}</span>
                      <span className="font-semibold text-[#005F69] dark:text-teal-400">
                        {computedFinalGrade !== null ? `${formatCommaDecimal(computedFinalGrade)} / 10,00` : '—'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sync quiz score directly to course GradeItem or Final Exam */}
              {activeQuizCourse && (
                <div className="p-3.5 rounded-[1.5px] bg-[#EDF6F5] dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="font-bold text-[#005F69] dark:text-teal-300">
                      {tr(
                        `Đồng bộ điểm thi vào bảng điểm môn “${formatCourseDisplayName(activeQuizCourse)}”`,
                        `Sync score to gradebook of “${formatCourseDisplayName(activeQuizCourse)}”`
                      )}
                    </div>
                    <div className="text-[#555555] dark:text-slate-300 mt-0.5">
                      {lang === 'en' ? (
                        <>
                          Directly update{' '}
                          <strong>
                            {fmtScore(reviewAttempt.Score_10, data.settings.Rounding_Rule)}
                          </strong>{' '}
                          into a coursework or final exam column of this course.
                        </>
                      ) : (
                        <>
                          Cập nhật trực tiếp điểm{' '}
                          <strong>
                            {fmtScore(reviewAttempt.Score_10, data.settings.Rounding_Rule)}
                          </strong>{' '}
                          vào cột điểm quá trình hoặc điểm cuối kỳ của học phần.
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <select
                      id="quiz-sync-grade-target"
                      name="quizSyncGradeTarget"
                      value={syncTargetId}
                      onChange={(e) => setSyncTargetId(e.target.value)}
                      aria-label={tr('Chọn cột điểm để đồng bộ', 'Select grade item to sync')}
                      className="px-2.5 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-900 text-xs focus:border-[#005F69] focus:outline-none"
                    >
                      <option value="">{tr('-- Chọn cột điểm --', '-- Select grade item --')}</option>
                      <option value="__FINAL__">{tr('Thi Cuối kỳ', 'Final exam')}</option>
                      {courseGradeItems.map((it: GradeItem) => (
                        <option key={it.Item_ID} value={it.Item_ID}>
                          {it.Item_Name} ({localizeGradeCategory(it.Category, lang)})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!syncTargetId}
                      onClick={() => {
                        if (syncTargetId) {
                          onSyncScoreToCourse(activeQuizCourse.Course_ID, syncTargetId, reviewAttempt.Score_10);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] transition-colors text-white font-semibold disabled:opacity-45 whitespace-nowrap cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{tr('Lưu vào cột điểm', 'Save to gradebook')}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Question-by-Question Review */}
          {!activeQuiz.Allow_Review ? (
            <div className="bg-[#FAFAFA] dark:bg-slate-900 rounded-[1.5px] p-6 text-center text-xs text-slate-500">
              {tr(
                'Cấu hình bài thi đang tắt chế độ xem lại chi tiết đáp án từng câu.',
                'Detailed answer review per question is disabled in quiz settings.'
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {orderedAttemptQuestions.map((q, idx) => {
                const ans = reviewAttempt.Answers[q.Question_ID];
                const correct = isQuestionCorrect(q, ans);
                const optIds = reviewAttempt.Option_Order[q.Question_ID] || q.Options.map((o) => o.id);
                const orderedOpts = optIds
                  .map((id) => q.Options.find((o) => o.id === id))
                  .filter((o): o is NonNullable<typeof o> => Boolean(o));

                return (
                  <div key={q.Question_ID}>
                    {/* Horizontal Moodle SEB .info bar */}
                    <div className="px-4 py-2.5 bg-[#F2F2F2] dark:bg-slate-800 border border-[#DFDFDF] dark:border-slate-700 rounded-[1.5px] flex flex-wrap items-center justify-between gap-3 text-[12px]">
                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1">
                        <span className="text-[14px] font-bold text-[#333333] dark:text-white">
                          {tr('Câu Hỏi', 'Question')} {idx + 1}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 font-bold ${
                            correct ? 'text-emerald-700 dark:text-emerald-400' : 'text-ueh-danger dark:text-red-400'
                          }`}
                        >
                          {correct ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                          <span>{correct ? tr('Đúng', 'Correct') : tr('Sai', 'Incorrect')}</span>
                        </span>
                        <span className="tabular-nums text-[#444444] dark:text-slate-300">
                          {tr('Đạt', 'Mark')} {correct ? formatCommaDecimal(Number(q.Points) || 1) : '0,00'}{' '}
                          {tr('/', 'out of')}{' '}
                          {formatCommaDecimal(Number(q.Points) || 1)}
                        </span>
                      </div>
                    </div>

                    {/* Borderless Review Content */}
                    <div className="pt-3.5 pb-1 px-1 sm:px-2 bg-white dark:bg-transparent space-y-3">
                      {q.Question_Type === 'drag_drop_text' ? (
                        <div className="text-[14px] font-normal text-[#333333] dark:text-slate-100 leading-8">
                          {q.Prompt.split(/(\[\[\d+\]\])/g).map((seg, sIdx) => {
                            const m = seg.match(/^\[\[(\d+)\]\]$/);
                            if (!m) return <MathText key={sIdx} inline text={seg} />;
                            const bNum = m[1];
                            const blankIdx = extractDragDropBlankNumbers(q.Prompt).indexOf(Number(bNum));
                            const expectedId = q.Correct_Option_Ids?.[blankIdx] || bNum;
                            const choices = q.Drag_Drop_Choices || [];
                            const expectedText = choices.find((c) => c.id === expectedId)?.text || '';
                            const chosenId = ans?.dragDropAnswers?.[bNum] || '';
                            const chosenText = choices.find((c) => c.id === chosenId)?.text || '';
                            const blankOk =
                              chosenId === expectedId ||
                              Boolean(
                                expectedText &&
                                  chosenText &&
                                  chosenText.trim().toLowerCase() === expectedText.trim().toLowerCase()
                              );
                            return (
                              <span
                                key={sIdx}
                                className={`rounded-[1.5px] inline-flex items-center gap-1 px-2.5 py-0.5 mx-1 border text-[13px] font-semibold ${
                                  blankOk
                                    ? 'border-emerald-500 bg-emerald-100/80 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200'
                                    : 'border-red-400 bg-red-100/80 dark:bg-red-950/50 text-red-900 dark:text-red-200'
                                }`}
                              >
                                <span>{chosenText || tr('Trống', 'Blank')}</span>
                                <span>{blankOk ? '✓' : '✗'}</span>
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="text-[14px] font-normal text-[#333333] dark:text-slate-100 leading-relaxed">
                          <MathText text={q.Prompt} />
                        </div>
                      )}

                      {q.Image_Data_Url && (
                        <div>
                          <img
                            src={q.Image_Data_Url}
                            alt={tr(`Hình minh họa câu ${idx + 1}`, `Question ${idx + 1} illustration`)}
                            onClick={() => setZoomedImageUrl(q.Image_Data_Url!)}
                            className="max-w-full max-h-[340px] object-contain border border-[#DCDCDC] dark:border-slate-700 bg-white cursor-pointer rounded-[1.5px]"
                          />
                        </div>
                      )}

                      {q.Question_Type === 'short_answer' && (
                        <div className="pl-1 sm:pl-2">
                          <div
                            className={`rounded-[1.5px] inline-flex items-center gap-2 px-3 py-1.5 border text-[13.5px] ${
                              correct
                                ? 'border-emerald-400 bg-emerald-100/80 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-200 font-semibold'
                                : 'border-red-300 bg-red-100/80 dark:bg-red-950/50 text-red-950 dark:text-red-200'
                            }`}
                          >
                            <span>{tr('Câu trả lời của bạn:', 'Your answer:')}</span>
                            <strong>{ans?.textAnswer?.trim() || tr('Chưa nhập', 'No answer')}</strong>
                            <span>{correct ? '✓' : '✗'}</span>
                          </div>
                        </div>
                      )}

                      {q.Question_Type === 'matching' && (
                        <div className="border border-[#DFDFDF] dark:border-slate-700 divide-y divide-[#EAEAEA] dark:divide-slate-800 max-w-3xl rounded-[1.5px]">
                          {(q.Matching_Pairs || []).map((pair, pIdx) => {
                            const chosen = ans?.matchingAnswers?.[pair.id] || '';
                            const pairOk =
                              chosen.trim() !== '' &&
                              chosen.trim().toLowerCase() === pair.match.trim().toLowerCase();
                            return (
                              <div
                                key={pair.id || pIdx}
                                className={`p-2.5 grid grid-cols-1 sm:grid-cols-[1fr_1fr] items-center gap-2 text-[13px] ${
                                  pairOk
                                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-200'
                                    : 'bg-red-50/70 dark:bg-red-950/30 text-red-950 dark:text-red-200'
                                }`}
                              >
                                <div>
                                  <MathText inline text={pair.prompt} />
                                </div>
                                <div className="flex items-center justify-between gap-2 font-semibold">
                                  <span>{chosen || tr('Chưa chọn', 'Not selected')}</span>
                                  <span>{pairOk ? '✓' : '✗'}</span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {(q.Question_Type === 'single' ||
                        q.Question_Type === 'multiple' ||
                        q.Question_Type === 'true_false') && (
                        <div className="space-y-1.5 pl-1 sm:pl-2">
                          {orderedOpts.map((opt, optIdx) => {
                            const wasSelected = (ans?.selectedOptionIds || []).includes(opt.id);
                            const isKey = q.Correct_Option_Ids.includes(opt.id);
                            const letter = OPTION_LABELS[optIdx] || opt.id;
                            const optText =
                              q.Question_Type === 'true_false'
                                ? opt.id === 'true'
                                  ? tr('Đúng', 'True')
                                  : opt.id === 'false'
                                  ? tr('Sai', 'False')
                                  : opt.text
                                : opt.text;

                            return (
                              <div
                                key={opt.id}
                                className={`flex items-center justify-between gap-2 px-3 py-1.5 rounded-[1.5px] text-[13.5px] ${
                                  isKey
                                    ? 'bg-emerald-100/80 dark:bg-emerald-950/50 text-emerald-950 dark:text-emerald-200 font-semibold'
                                    : wasSelected && !isKey
                                    ? 'bg-red-100/80 dark:bg-red-950/50 text-red-950 dark:text-red-200'
                                    : 'text-[#333333] dark:text-slate-300'
                                }`}
                              >
                                <span>
                                  {q.Question_Type !== 'true_false' && (
                                    <strong className="mr-1.5">{letter}.</strong>
                                  )}
                                  <MathText inline text={optText} />
                                </span>
                                <span className="text-xs font-bold shrink-0">
                                  {wasSelected && isKey
                                    ? tr('✓ Bạn chọn đúng', '✓ Your correct choice')
                                    : wasSelected && !isKey
                                    ? tr('✗ Bạn chọn', '✗ Your choice')
                                    : isKey
                                    ? tr('✓ Đáp án đúng', '✓ Correct answer')
                                    : ''}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="p-3 rounded-[1.5px] bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-200 space-y-1">
                        <div>
                          <strong>{tr('Đáp án đúng:', 'Correct answer:')}</strong>{' '}
                          {q.Question_Type === 'short_answer' ? (
                            <span>{(q.Accepted_Answers || []).join(' | ')}</span>
                          ) : q.Question_Type === 'matching' ? (
                            <span>
                              {(q.Matching_Pairs || []).map((p, pIdx) => (
                                <span key={p.id || pIdx}>
                                  {pIdx > 0 ? ' ; ' : ''}
                                  {p.prompt} → <strong>{p.match}</strong>
                                </span>
                              ))}
                            </span>
                          ) : q.Question_Type === 'drag_drop_text' ? (
                            <span>
                              {extractDragDropBlankNumbers(q.Prompt).map((bNum, bIdx) => {
                                const expectedId = q.Correct_Option_Ids?.[bIdx] || String(bNum);
                                const expectedText =
                                  (q.Drag_Drop_Choices || []).find((c) => c.id === expectedId)?.text || '';
                                return (
                                  <span key={bNum}>
                                    {bIdx > 0 ? ' | ' : ''}
                                    [[{bNum}]]: <strong>{expectedText}</strong>
                                  </span>
                                );
                              })}
                            </span>
                          ) : (
                            orderedOpts
                              .map((opt, optIdx) => ({ opt, optIdx }))
                              .filter(({ opt }) => q.Correct_Option_Ids.includes(opt.id))
                              .map(({ opt, optIdx }, kIdx) => {
                                const displayOptText =
                                  q.Question_Type === 'true_false'
                                    ? opt.id === 'true'
                                      ? tr('Đúng', 'True')
                                      : opt.id === 'false'
                                      ? tr('Sai', 'False')
                                      : opt.text
                                    : opt.text;
                                return (
                                  <span key={opt.id}>
                                    {kIdx > 0 ? ' | ' : ''}
                                    {q.Question_Type !== 'true_false' ? `${OPTION_LABELS[optIdx] || opt.id}. ` : ''}
                                    <MathText inline text={displayOptText} />
                                  </span>
                                );
                              })
                          )}
                        </div>
                        {q.Explanation && (
                          <div>
                            <strong>{tr('Giải thích:', 'Explanation:')}</strong> <MathText inline text={q.Explanation} />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <MoodleNavigationBlock
          courses={data.courses}
          quizzes={quizzes}
          courseTopics={data.courseTopics || []}
          courseMaterials={data.courseMaterials || []}
          activeQuizId={activeQuiz.Quiz_ID}
          onSelectQuiz={(qid) => {
            onSelectQuiz(qid);
            setMode('intro');
          }}
          onGoDashboard={() => {
            onSelectQuiz(null);
            setMode('hub');
          }}
          onOpenCourse={onOpenCourse}
          onOpenCourseGrades={onOpenCourseGrades}
          onSelectCourseSection={onOpenCourseSection}
          onOpenFriends={onOpenFriends}
        />

        {imageZoomModal}

        {startConfirmOpen && (
          <div
            className="fixed inset-0 z-[75] bg-black/50 flex items-center justify-center p-4"
            onClick={() => setStartConfirmOpen(false)}
          >
            <div
              className="bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-700 rounded-[1.5px] max-w-xl w-full overflow-hidden shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 bg-[#F5F5F5] dark:bg-slate-800 border-b border-[#E5E5E5] dark:border-slate-700 relative flex items-center justify-center">
                <h3 className="text-[15px] font-bold text-[#333333] dark:text-white">
                  {tr('Bắt đầu làm bài', 'Start attempt')}
                </h3>
                <button
                  type="button"
                  onClick={() => setStartConfirmOpen(false)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                  aria-label={tr('Đóng', 'Close')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-6 py-5 bg-white dark:bg-slate-900">
                <div className="text-[20px] font-normal text-[#333333] dark:text-slate-100 pb-2 mb-3 border-b border-[#EEEEEE] dark:border-slate-800">
                  {activeQuiz.Time_Limit_Min > 0
                    ? tr('Giới hạn thời gian', 'Time limit')
                    : tr('Xác nhận làm bài', 'Confirm attempt')}
                </div>
                <p className="text-[13px] text-[#333333] dark:text-slate-300 leading-relaxed">
                  {activeQuiz.Time_Limit_Min > 0
                    ? tr(
                        `Lượt làm bài của bạn có giới hạn thời gian là ${activeQuiz.Time_Limit_Min} phút. Khi bắt đầu, đồng hồ sẽ đếm ngược và không thể tạm dừng. Bạn phải hoàn thành bài làm trước khi hết giờ. Bạn có chắc chắn muốn bắt đầu ngay không?`,
                        `Your attempt will have a time limit of ${activeQuiz.Time_Limit_Min} minutes. When you start, the timer will begin to count down and cannot be paused. You must finish your attempt before it expires. Are you sure you wish to start now?`
                      )
                    : tr(
                        'Bài thi này không giới hạn thời gian làm bài. Bạn có chắc chắn muốn bắt đầu lượt làm bài ngay bây giờ không?',
                        'This quiz has no time limit. Are you sure you wish to start your attempt now?'
                      )}
                </p>
              </div>

              <div className="px-6 py-3 bg-[#F5F5F5] dark:bg-slate-800/80 border-t border-[#E5E5E5] dark:border-slate-700 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleConfirmStartAttempt}
                  className="px-4 py-2 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] transition-colors text-white text-[13px] font-semibold cursor-pointer"
                >
                  {tr('Bắt đầu làm bài', 'Start attempt')}
                </button>
                <button
                  type="button"
                  onClick={() => setStartConfirmOpen(false)}
                  className="px-4 py-2 rounded-[1.5px] bg-[#C9302C] hover:bg-[#AC2925] transition-colors text-white text-[13px] font-semibold cursor-pointer"
                >
                  {tr('Huỷ bỏ', 'Cancel')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return null;
}
