import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CalendarPlus,
  Check,
  ChevronDown,
  ExternalLink,
} from 'lucide-react';
import { AcademicMetrics, PortalData, PortalSettings } from '../types/academic';
import {
  buildGoogleCalendarUrl,
  classifyAcademicRankUEH,
  fmtScore,
  formatCourseDisplayName,
  getExamCountdown,
  getExamFormatMeta,
  getInitials,
  getVietnameseDateLabel,
  getVietnameseGreeting,
  normalizeResourceUrl,
} from '../utils/uehGrading';
import { getQuizAvailability, sortQuizzesChronological } from '../utils/quizParser';
import { GpaLineChart } from './GpaLineChart';
import { MoodleBlockHeader, MoodleNavigationBlock } from './MoodleBlocks';
import {
  MoodleCalendarAddIcon,
  MoodleCalendarBlockIcon,
  MoodleChartBlockIcon,
  MoodleDeadlineBlockIcon,
  MoodleOverviewAsteriskBlockIcon,
  MoodlePriorityBlockIcon,
  MoodleQuizBlockIcon,
} from './MoodleIcons';
import { useAppLanguage } from '../utils/i18n';

interface DashboardViewProps {
  data: PortalData;
  metrics: AcademicMetrics;
  onOpenCourse: (courseId: string) => void;
  onOpenCourseGrades?: (courseId: string) => void;
  onOpenCourseSection?: (courseId: string, sectionName: string) => void;
  onOpenCourses?: () => void;
  onOpenSchedule: () => void;
  onOpenQuizzes?: () => void;
  onOpenQuiz?: (quizId: string) => void;
  onOpenLecturers?: () => void;
  onOpenSettings?: () => void;
  onAddSemester: () => void;
  onAddCourse: () => void;
  onEditProfile: () => void;
  onUpdateSettings: (patch: Partial<PortalSettings>) => void;
}

const MOODLE_BLOCK =
  'bg-white dark:bg-slate-900 rounded-[1.5px] overflow-hidden';

export function DashboardView({
  data,
  metrics,
  onOpenCourse,
  onOpenCourseGrades,
  onOpenCourseSection,
  onOpenCourses,
  onOpenSchedule,
  onOpenQuizzes,
  onOpenQuiz,
  onOpenLecturers,
  onOpenSettings,
  onAddSemester,
  onAddCourse,
  onEditProfile,
  onUpdateSettings,
}: DashboardViewProps) {
  const { lang, tr } = useAppLanguage();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [scaleDropdownOpen, setScaleDropdownOpen] = useState(false);
  const scaleDropdownRef = useRef<HTMLDivElement | null>(null);
  const hasAnyExamDate = data.courses.some((c) => Boolean(c.Exam_Date)) || (data.quizzes || []).length > 0;

  useEffect(() => {
    if (!hasAnyExamDate) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [hasAnyExamDate]);

  useEffect(() => {
    if (!scaleDropdownOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (scaleDropdownRef.current && !scaleDropdownRef.current.contains(e.target as Node)) {
        setScaleDropdownOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setScaleDropdownOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [scaleDropdownOpen]);

  const { profile } = data;
  const is4 = data.settings.Default_Scale === '4';
  const cpaVal = is4 ? metrics.cpa4 : metrics.cpa10;
  const rank = classifyAcademicRankUEH(
    metrics.cpa4 !== null
      ? metrics.cpa4
      : metrics.activeSemStat
      ? metrics.activeSemStat.projectedGpa4
      : null,
    lang
  );

  const act = metrics.activeSemStat;
  const curGpa = act
    ? is4
      ? act.gpa4 ?? act.projectedGpa4
      : act.gpa10 ?? act.projectedGpa10
    : null;
  const targetGpa = act ? (is4 ? act.semester.Target_GPA_4 : act.semester.Target_GPA_10) : null;
  const diff = curGpa !== null && targetGpa !== null ? curGpa - targetGpa : null;

  const greeting = lang === 'en' ? 'Welcome back' : getVietnameseGreeting();
  const dateLabel =
    lang === 'en'
      ? new Date().toLocaleDateString('en-US', {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        })
      : getVietnameseDateLabel();
  const initials = getInitials(profile.fullName);

  const insights = data.courses
    .map((c) => {
      const a = metrics.courseMap[c.Course_ID].analysis;
      if (a.isFullyGraded) return null;
      let priority = 0;
      if (a.statusCode === 'impossible') priority = 100 + c.Credits * 5;
      else if (a.statusCode === 'pressure') priority = 70 + c.Credits * 5;
      else if (a.statusCode === 'focus') priority = 40 + c.Credits * 3;
      else priority = 10 + c.Credits;
      return { course: c, analysis: a, priority };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => b.priority - a.priority);

  let semesterInsight = '';
  if (act && act.projectedGpa4 !== null && act.projectedGpa10 !== null) {
    const projVal = is4 ? act.projectedGpa4 : act.projectedGpa10;
    const tgtVal = is4 ? act.semester.Target_GPA_4 : act.semester.Target_GPA_10;
    const highCreditRisk = insights.find(
      (i) =>
        i.course.Credits >= 3 &&
        (i.analysis.statusCode === 'pressure' ||
          i.analysis.statusCode === 'focus' ||
          i.analysis.statusCode === 'impossible')
    );
    if (projVal < tgtVal) {
      semesterInsight = tr(
        `${act.semester.Semester_Name}: Dự kiến ${projVal.toFixed(2)} < mục tiêu ${tgtVal.toFixed(2)}.${
          highCreditRisk ? ` Ưu tiên ${formatCourseDisplayName(highCreditRisk.course)} (${highCreditRisk.course.Credits} TC).` : ''
        }`,
        `${act.semester.Semester_Name}: Projected ${projVal.toFixed(2)} < target ${tgtVal.toFixed(2)}.${
          highCreditRisk ? ` Prioritize ${formatCourseDisplayName(highCreditRisk.course)} (${highCreditRisk.course.Credits} Cr).` : ''
        }`
      );
    } else {
      semesterInsight = tr(
        `${act.semester.Semester_Name}: Dự kiến ${projVal.toFixed(2)} / ${tgtVal.toFixed(2)}.${
          highCreditRisk ? ` Lưu ý giữ ${formatCourseDisplayName(highCreditRisk.course)} (${highCreditRisk.course.Credits} TC).` : ' Tiến độ ổn định.'
        }`,
        `${act.semester.Semester_Name}: Projected ${projVal.toFixed(2)} / ${tgtVal.toFixed(2)}.${
          highCreditRisk ? ` Keep focus on ${formatCourseDisplayName(highCreditRisk.course)} (${highCreditRisk.course.Credits} Cr).` : ' On track.'
        }`
      );
    }
  }

  const todayMs = new Date().setHours(0, 0, 0, 0);
  const upcoming = data.gradeItems
    .filter((it) => it.Deadline_Date && it.Score === null)
    .map((it) => {
      const dMs = new Date(`${it.Deadline_Date}T00:00:00`).getTime();
      const daysLeft = Math.ceil((dMs - todayMs) / 86400000);
      const course = data.courses.find((c) => c.Course_ID === it.Course_ID);
      return { item: it, course, daysLeft };
    })
    .filter((x) => !Number.isNaN(x.daysLeft) && x.daysLeft >= -2)
    .sort((a, b) => a.daysLeft - b.daysLeft)
    .slice(0, 5);

  const examEntries = data.courses
    .filter((c) => Boolean(c.Exam_Date))
    .map((c) => {
      const countdown = getExamCountdown(c.Exam_Date, c.Exam_Time, nowMs);
      const analysis = metrics.courseMap[c.Course_ID]?.analysis;
      return { course: c, countdown, analysis };
    })
    .filter((e) => e.countdown.valid);

  const upcomingExams = examEntries
    .filter((e) => !e.countdown.isPast)
    .sort((a, b) => a.countdown.targetMs - b.countdown.targetMs);

  const pastPendingExams = examEntries.filter(
    (e) => e.countdown.isPast && !e.analysis?.isFullyGraded && e.course.Final_Exam_Score === null
  );

  const nearestExam = upcomingExams[0] || null;
  const otherUpcomingExams = upcomingExams.slice(1);

  const activeQuizzes = sortQuizzesChronological(data.quizzes || [])
    .map((q) => ({
      quiz: q,
      course: data.courses.find((c) => c.Course_ID === q.Course_ID),
      avail: getQuizAvailability(q, nowMs),
      qCount: (data.quizQuestions || []).filter((qq) => qq.Quiz_ID === q.Quiz_ID).length,
    }))
    .filter((item) => item.avail.code !== 'closed')
    .slice(0, 4);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* MAIN CONTENT (9 COLS — UEH LMS LAYOUT) */}
      <div className="lg:col-span-9 space-y-5">
        {/* Learning Plans & GPA Overview Block */}
        <section className={MOODLE_BLOCK}>
          <MoodleBlockHeader
            title={tr('Tổng quan GPA và Kế hoạch học tập', 'GPA Overview and Study Plans')}
            moodleIcon={<MoodleOverviewAsteriskBlockIcon className="w-7 h-7" />}
            asH1
            right={
              <>
                {onOpenQuizzes && (
                  <button
                    onClick={onOpenQuizzes}
                    className="px-3 py-1.5 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                    title={tr('Mở hệ thống Thi trực tuyến', 'Open Online Exam Center')}
                  >
                    {tr('Thi trực tuyến', 'Online Exams')} ({(data.quizzes || []).length})
                  </button>
                )}
                <button
                  onClick={onEditProfile}
                  className="px-3 py-1.5 rounded-[1.5px] border border-[#CCCCCC] bg-white hover:border-[#005F69] text-xs font-semibold text-[#333333] hover:text-[#005F69] transition-colors whitespace-nowrap cursor-pointer"
                  title={tr('Chỉnh sửa hồ sơ sinh viên', 'Edit student profile')}
                >
                  {tr('Hồ sơ', 'Profile')}
                </button>
                <button
                  onClick={onAddSemester}
                  className="px-3 py-1.5 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  title={tr('Thêm học kỳ mới', 'Add new semester')}
                >
                  {tr('Thêm học kỳ', 'Add semester')}
                </button>
              </>
            }
          />

          <div className="p-4 sm:p-5 space-y-4">
            {/* Student Header Row */}
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-[1.5px] bg-[#F26522] text-white flex items-center justify-center text-sm font-bold shrink-0">
                  {initials}
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] text-[#666666] truncate">
                    {dateLabel}
                    {profile.faculty ? ` · ${profile.faculty}` : ''}
                  </div>
                  <div className="text-[16px] sm:text-[18px] font-bold text-[#333333] truncate">
                    {greeting}, {profile.fullName}
                  </div>
                  <div className="text-xs text-[#666666] mt-0.5 truncate">
                    {profile.studentId ? `${tr('MSSV', 'ID')}: ${profile.studentId}` : ''}
                    {profile.className ? ` · ${tr('Lớp', 'Class')}: ${profile.className}` : ''}
                    {profile.major ? ` · ${profile.major}` : ''}
                  </div>
                </div>
              </div>

              <div className="flex flex-col sm:items-end gap-2 shrink-0">
                {act && (
                  <div className="text-xs text-[#555555] sm:text-right">
                    <div>{tr('Kỳ hiện tại', 'Current semester')}</div>
                    <div className="font-bold text-[#005F69]">
                      {act.semester.Semester_Name} ({act.semester.Academic_Year})
                    </div>
                  </div>
                )}

                {/* Compact Corner Scale Dropdown & 0.1 Rounding Toggle */}
                <div className="flex items-center gap-1.5 flex-wrap sm:justify-end">
                  <div ref={scaleDropdownRef} className="relative">
                    <button
                      type="button"
                      onClick={() => setScaleDropdownOpen((v) => !v)}
                      aria-haspopup="listbox"
                      aria-expanded={scaleDropdownOpen}
                      aria-label={tr('Chọn hệ điểm hiển thị', 'Select GPA scale')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[1.5px] border border-[#CCCCCC] bg-white hover:border-[#005F69] text-[11.5px] font-semibold text-[#333333] hover:text-[#005F69] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <span>{is4 ? tr('Hệ 4.0', '4.0 Scale') : tr('Hệ 10.0', '10.0 Scale')}</span>
                      <ChevronDown className="w-3 h-3 text-[#666666]" />
                    </button>

                    {scaleDropdownOpen && (
                      <div
                        role="listbox"
                        aria-label={tr('Thang điểm', 'Grade scale')}
                        className="absolute left-0 sm:left-auto sm:right-0 top-full mt-1 min-w-[128px] bg-white border border-[#CCCCCC] rounded-[1.5px] shadow-md z-30 py-1"
                      >
                        {(
                          [
                            { value: '4' as const, label: tr('Hệ 4.0', '4.0 Scale') },
                            { value: '10' as const, label: tr('Hệ 10.0', '10.0 Scale') },
                          ]
                        ).map((opt) => {
                          const selected = data.settings.Default_Scale === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              role="option"
                              aria-selected={selected}
                              onClick={() => {
                                onUpdateSettings({ Default_Scale: opt.value });
                                setScaleDropdownOpen(false);
                              }}
                              className={`w-full text-left px-3 py-1.5 text-[12px] flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-[#EDF6F5] text-[#005F69] font-bold'
                                  : 'text-[#333333] hover:text-[#005F69]'
                              }`}
                            >
                              <span>{opt.label}</span>
                              {selected && <Check className="w-3 h-3 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <label
                    htmlFor="dashboard-rounding-checkbox"
                    title={tr('Bật/tắt quy tắc làm tròn 0.1 điểm học phần', 'Toggle 0.1 course score rounding')}
                    className="inline-flex items-center gap-1.5 pl-1 text-[11.5px] font-semibold text-[#333333] hover:text-[#005F69] transition-colors whitespace-nowrap cursor-pointer select-none"
                  >
                    <input
                      id="dashboard-rounding-checkbox"
                      type="checkbox"
                      checked={data.settings.Rounding_Rule}
                      onChange={(e) => onUpdateSettings({ Rounding_Rule: e.target.checked })}
                      className="cursor-pointer"
                    />
                    <span>{tr('Làm tròn 0.1', 'Round 0.1')}</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Clean Flat 4-Column Moodle Academic Metrics Grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 divide-y md:divide-y-0 md:divide-x divide-[#EAEAEA] bg-[#FAFAFA]">
              <div className="p-3.5">
                <div className="text-[11px] font-semibold text-[#666666]">
                  CPA ({is4 ? tr('Hệ 4', '4.0 Scale') : tr('Hệ 10', '10-pt Scale')})
                </div>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="text-2xl font-semibold tabular-nums text-[#005F69]">
                    {cpaVal !== null ? cpaVal.toFixed(2) : '—'}
                  </span>
                  <span className="text-[11px] text-[#777777] tabular-nums">
                    / {is4 ? '4.00' : '10.0'}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-[#666666]">
                  {metrics.cpaCredits} {tr('TC đã chốt', 'graded credits')}
                </div>
              </div>

              <div className="p-3.5">
                <div className="text-[11px] font-semibold text-[#666666] truncate">
                  {tr('GPA Kỳ', 'Term GPA')} {act ? `· ${act.semester.Semester_Name}` : ''}
                </div>
                <div className="mt-1 flex items-baseline gap-1.5 flex-wrap">
                  <span className="text-2xl font-semibold tabular-nums text-[#333333]">
                    {curGpa !== null ? curGpa.toFixed(2) : '—'}
                  </span>
                  {diff !== null && (
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        diff >= 0 ? 'text-emerald-700' : 'text-[#D9530F]'
                      }`}
                    >
                      {diff >= 0 ? '+' : ''}
                      {diff.toFixed(2)}
                    </span>
                  )}
                </div>
                <div className="mt-1 text-[11px] text-[#666666]">
                  {tr('Mục tiêu:', 'Target:')}{' '}
                  <strong className="font-semibold tabular-nums text-[#333333]">
                    {targetGpa !== null ? targetGpa.toFixed(2) : '—'}
                  </strong>
                </div>
              </div>

              <div className="p-3.5">
                <div className="text-[11px] font-semibold text-[#666666]">
                  {tr('Tín chỉ tích lũy', 'Accumulated Credits')}
                </div>
                <div className="mt-1 flex items-baseline gap-1.5">
                  <span className="text-2xl font-semibold tabular-nums text-[#333333]">
                    {metrics.passedCreditsAll}
                  </span>
                  <span className="text-[11px] text-[#666666]">
                    {tr('đạt', 'passed')} ·{' '}
                    <strong className="font-semibold text-[#005F69] tabular-nums">
                      {metrics.activeCreditsAll}
                    </strong>{' '}
                    {tr('đang học', 'active')}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-[#666666]">
                  {tr('Không tính GPA:', 'Excluded from GPA:')} {metrics.excludedCompletedCredits} {tr('TC', 'Cr')}
                </div>
              </div>

              <div className="p-3.5">
                <div className="text-[11px] font-semibold text-[#666666]">
                  {tr('Xếp loại học lực', 'Academic Standing')}
                </div>
                <div className={`mt-1 text-xl font-semibold tracking-tight ${rank.colorClass}`}>{rank.label}</div>
                <div className="mt-1 text-[11px] text-[#666666]">
                  {act ? (
                    <>
                      {tr('Nhập điểm:', 'Graded:')}{' '}
                      <strong className="tabular-nums text-[#333333]">
                        {act.completionPct}%
                      </strong>
                    </>
                  ) : (
                    tr('Chưa có học kỳ', 'No semester yet')
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Exam Countdown Section */}
        <section className={MOODLE_BLOCK}>
          <MoodleBlockHeader
            title={tr('Đếm ngược Lịch thi', 'Exam Countdown')}
            moodleIcon={<MoodleCalendarBlockIcon className="w-7 h-7" />}
            right={
              <button
                onClick={onOpenSchedule}
                className="px-3 py-1.5 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                {tr('Lịch ôn thi', 'Exam Schedule')}
              </button>
            }
          />

          <div className="p-4 sm:p-5">
            {!nearestExam ? (
              <div className="py-3.5 px-4 rounded-[1.5px] bg-[#FAFAFA] border border-[#E5E5E5] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-[#666666]">
                  {pastPendingExams.length > 0
                    ? tr(
                        `${pastPendingExams.length} học phần đã qua giờ thi chưa nhập điểm cuối kỳ.`,
                        `${pastPendingExams.length} past exam(s) missing final scores.`
                      )
                    : tr('Chưa có lịch thi nào được thiết lập.', 'No exam schedule configured yet.')}
                </div>
                <button
                  onClick={onOpenSchedule}
                  className="px-3.5 py-1.5 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] text-white text-xs font-semibold transition-colors whitespace-nowrap self-start sm:self-auto cursor-pointer"
                >
                  {tr('Thiết lập lịch thi', 'Set exam schedule')}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {(() => {
                  const { course, countdown, analysis } = nearestExam;
                  const formatMeta = getExamFormatMeta(course.Exam_Format, course.Exam_Format_Custom, lang);
                  const resUrl = normalizeResourceUrl(course.Resource_Link);
                  const calUrl = buildGoogleCalendarUrl({
                    title: `[Final Exam] ${formatCourseDisplayName(course)}`,
                    date: course.Exam_Date || '',
                    startTime: course.Exam_Time || '07:30',
                    durationMinutes: course.Exam_Duration_Min || 90,
                    location: course.Exam_Room || '',
                    details: [
                      course.Course_Code ? `${tr('Mã lớp học phần', 'Course code')}: ${course.Course_Code}` : '',
                      formatMeta ? `${tr('Hình thức thi', 'Format')}: ${formatMeta.label}` : '',
                      `${tr('Mục tiêu', 'Target')}: ${fmtScore(course.Target_Score_10, data.settings.Rounding_Rule)}/10`,
                      analysis?.xReqTarget !== null && analysis?.xReqTarget !== undefined
                        ? `${tr('Cần đạt tối thiểu', 'Min required')}: ${Math.max(0, analysis.xReqTarget).toFixed(2)}/10`
                        : '',
                      resUrl ? `${tr('Tài liệu', 'Resources')}: ${resUrl}` : '',
                    ]
                      .filter(Boolean)
                      .join('\n'),
                  });

                  return (
                    <div className="rounded-[1.5px] bg-[#D9530F] border border-[#B84306] text-white p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
                      <div className="min-w-0 space-y-1.5">
                        <div className="text-xs text-orange-100 font-semibold tabular-nums">
                          {tr('Thi gần nhất', 'Next exam')} · <span>{course.Exam_Date?.split('-').reverse().join('/')}</span> ·{' '}
                          <span>{course.Exam_Time || '07:30'}</span>
                          {course.Exam_Room ? ` · ${course.Exam_Room}` : ''}
                          {formatMeta ? ` · ${formatMeta.label}` : ''}
                        </div>
                        <h3 className="text-lg sm:text-xl font-bold text-white">{formatCourseDisplayName(course)}</h3>
                        <div className="text-xs text-orange-100 flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
                          <span>{course.Credits} {tr('TC', 'Cr')}</span>
                          <span>
                            · {tr('Mục tiêu', 'Target')}{' '}
                            <strong className="text-white">
                              {fmtScore(course.Target_Score_10, data.settings.Rounding_Rule)}
                            </strong>
                          </span>
                          {analysis && analysis.xReqTarget !== null && !analysis.isFullyGraded && (
                            <span>
                              · {tr('Cần đạt', 'Need')}{' '}
                              <strong className="text-white">
                                {analysis.xReqTarget > 10 ? '> 10.0' : Math.max(0, analysis.xReqTarget).toFixed(2)}
                              </strong>
                            </span>
                          )}
                        </div>
                        {course.Final_Exam_Grading_Method && (
                          <div className="text-xs text-orange-100/95">
                            {tr('Tính điểm CK:', 'Final grading:')} <strong className="text-white">{course.Final_Exam_Grading_Method}</strong>
                          </div>
                        )}

                        <div className="pt-1.5 flex flex-wrap items-center gap-2">
                          <a
                            href={calUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[1.5px] bg-white text-[#B84306] hover:text-[#F26522] text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
                            title={tr('Thêm vào Google Calendar', 'Add to Google Calendar')}
                          >
                            <CalendarPlus className="w-3.5 h-3.5" />
                            <span>Google Calendar</span>
                          </a>
                          {resUrl && (
                            <a
                              href={resUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[1.5px] bg-black/15 text-white hover:text-[#FFD6BD] text-xs font-semibold transition-colors cursor-pointer"
                              title={tr('Mở tài liệu học phần', 'Open course resources')}
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>{tr('Tài liệu', 'Resources')}</span>
                            </a>
                          )}
                          <button
                            onClick={() => onOpenCourse(course.Course_ID)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[1.5px] bg-black/15 text-white hover:text-[#FFD6BD] text-xs font-semibold transition-colors cursor-pointer"
                            title={tr('Xem chi tiết học phần', 'View course details')}
                          >
                            <span>{tr('Chi tiết', 'Details')}</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-2 shrink-0">
                        {[
                          { label: tr('Ngày', 'Days'), val: String(countdown.days).padStart(2, '0') },
                          { label: tr('Giờ', 'Hrs'), val: String(countdown.hours).padStart(2, '0') },
                          { label: tr('Phút', 'Min'), val: String(countdown.minutes).padStart(2, '0') },
                          { label: tr('Giây', 'Sec'), val: String(countdown.seconds).padStart(2, '0') },
                        ].map((unit) => (
                          <div
                            key={unit.label}
                            className="bg-black/20 border border-white/25 rounded-[1.5px] px-2.5 py-2 sm:px-3.5 sm:py-2.5 text-center min-w-[60px] sm:min-w-[70px]"
                          >
                            <div className="text-xl sm:text-2xl font-bold tabular-nums text-white leading-none">
                              {unit.val}
                            </div>
                            <div className="text-[11px] font-medium text-orange-100 mt-1">{unit.label}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                {otherUpcomingExams.length > 0 && (
                  <div className="divide-y divide-[#EAEAEA]">
                    {otherUpcomingExams.map(({ course, countdown, analysis }, idx) => {
                      const resUrl = normalizeResourceUrl(course.Resource_Link);
                      const calUrl = buildGoogleCalendarUrl({
                        title: `[Final Exam] ${formatCourseDisplayName(course)}`,
                        date: course.Exam_Date || '',
                        startTime: course.Exam_Time || '07:30',
                        durationMinutes: course.Exam_Duration_Min || 90,
                        location: course.Exam_Room || '',
                        details: [
                          course.Course_Code ? `${tr('Mã lớp học phần', 'Course code')}: ${course.Course_Code}` : '',
                          `${tr('Mục tiêu', 'Target')}: ${fmtScore(course.Target_Score_10, data.settings.Rounding_Rule)}/10`,
                          resUrl ? `${tr('Tài liệu', 'Resources')}: ${resUrl}` : '',
                        ]
                          .filter(Boolean)
                          .join('\n'),
                      });

                      return (
                        <div
                          key={course.Course_ID}
                          className="py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="text-xs tabular-nums text-[#777777]">#{idx + 2}</span>
                              <button
                                onClick={() => onOpenCourse(course.Course_ID)}
                                className="text-sm font-semibold text-[#333333] hover:text-[#005F69] text-left transition-colors cursor-pointer"
                              >
                                {formatCourseDisplayName(course)}
                              </button>
                              <span className="text-xs tabular-nums text-[#666666]">
                                {course.Exam_Date?.split('-').reverse().join('/')} · {course.Exam_Time || '07:30'}
                                {course.Exam_Room ? ` · ${course.Exam_Room}` : ''}
                              </span>
                            </div>
                            {analysis && analysis.xReqTarget !== null && !analysis.isFullyGraded && (
                              <div className="text-xs text-[#666666] mt-0.5">
                                {tr('Cần đạt:', 'Need:')}{' '}
                                <span className={`font-semibold tabular-nums ${analysis.statusColorClass}`}>
                                  {analysis.xReqTarget > 10 ? '> 10.0' : Math.max(0, analysis.xReqTarget).toFixed(2)}
                                </span>
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <div
                              className={`text-xs font-bold tabular-nums mr-1 ${
                                countdown.days <= 3 ? 'text-[#F26522]' : 'text-[#005F69]'
                              }`}
                            >
                              {countdown.days} {tr('Ngày', 'd')} {String(countdown.hours).padStart(2, '0')} {tr('Giờ', 'h')}{' '}
                              {String(countdown.minutes).padStart(2, '0')} {tr('Phút', 'm')}{' '}
                              {String(countdown.seconds).padStart(2, '0')} {tr('Giây', 's')}
                            </div>
                            <a
                              href={calUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1 rounded-[1.5px] border border-[#DCDCDC] hover:border-[#005F69] transition-colors cursor-pointer"
                              title={tr('Thêm vào Google Calendar', 'Add to Google Calendar')}
                              aria-label={tr('Thêm vào Google Calendar', 'Add to Google Calendar')}
                            >
                              <MoodleCalendarAddIcon className="w-4 h-4" />
                            </a>
                            {resUrl && (
                              <a
                                href={resUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1.5 rounded-[1.5px] border border-[#DCDCDC] text-[#555555] hover:text-[#005F69] hover:border-[#005F69] transition-colors cursor-pointer"
                                title={tr('Mở tài liệu', 'Open resource')}
                                aria-label={tr('Mở tài liệu', 'Open resource')}
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {pastPendingExams.length > 0 && nearestExam && (
              <div className="mt-4 pt-3 border-t border-[#EAEAEA] flex flex-wrap items-center justify-between gap-2 text-xs text-[#666666]">
                <span>
                  {tr('Đã qua giờ thi', 'Past exam time')} ({pastPendingExams.map((e) => formatCourseDisplayName(e.course)).join(', ')})
                </span>
                <button
                  onClick={() => onOpenCourse(pastPendingExams[0].course.Course_ID)}
                  className="font-semibold text-[#005F69] hover:text-[#F26522] whitespace-nowrap transition-colors cursor-pointer"
                >
                  {tr('Nhập điểm', 'Enter score')}
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Active Quizzes Strip */}
        {activeQuizzes.length > 0 && onOpenQuiz && (
          <section className={MOODLE_BLOCK}>
            <MoodleBlockHeader
              title={tr('Bài thi trực tuyến đang mở', 'Open Online Exams')}
              moodleIcon={<MoodleQuizBlockIcon className="w-7 h-7" />}
              right={
                onOpenQuizzes && (
                  <button
                    onClick={onOpenQuizzes}
                    className="px-3 py-1.5 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {tr('Mở Trung tâm Thi', 'Open Exam Center')}
                  </button>
                )
              }
            />
            <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {activeQuizzes.map(({ quiz, course, avail, qCount }) => (
                <button
                  key={quiz.Quiz_ID}
                  onClick={() => onOpenQuiz(quiz.Quiz_ID)}
                  className="group text-left p-3 rounded-[1.5px] border border-transparent bg-[#FAFAFA] dark:bg-slate-900 shadow-[0_3px_10px_rgba(0,0,0,0.13)] hover:shadow-[0_6px_16px_rgba(0,0,0,0.19)] dark:shadow-[0_3px_10px_rgba(0,0,0,0.45)] dark:hover:shadow-[0_6px_16px_rgba(0,0,0,0.6)] flex flex-col justify-between gap-2 transition-shadow cursor-pointer"
                >
                  <div>
                    <div className="text-[11px] text-[#005F69] font-semibold truncate">
                      {course ? formatCourseDisplayName(course) : tr('Học phần', 'Course')}
                    </div>
                    <div className="text-[13.5px] font-bold text-[#333333] group-hover:text-[#005F69] transition-colors mt-0.5 line-clamp-2">
                      {quiz.Title}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#666666] pt-2 border-t border-[#EAEAEA]">
                    <span className="tabular-nums">
                      {qCount} {tr('câu', qCount === 1 ? 'question' : 'questions')} ·{' '}
                      {quiz.Time_Limit_Min > 0
                        ? `${quiz.Time_Limit_Min} ${tr('phút', quiz.Time_Limit_Min === 1 ? 'minute' : 'minutes')}`
                        : tr('Không giới hạn', 'Unlimited')}
                    </span>
                    <span
                      className={`font-semibold shrink-0 ${
                        avail.code === 'open' ? 'text-emerald-700' : 'text-[#F26522]'
                      }`}
                    >
                      {avail.code === 'open' ? tr('Đang mở', 'Open') : tr('Sắp mở', 'Upcoming')}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Chart + Deadlines */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
          <div className={`${MOODLE_BLOCK} xl:col-span-2`}>
            <MoodleBlockHeader
              title={tr('GPA Thực tế & Mục tiêu', 'Actual vs Target GPA')}
              moodleIcon={<MoodleChartBlockIcon className="w-7 h-7" />}
              right={
                act && (
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs tabular-nums text-[#555555]">
                      {act.completionPct}%
                    </span>
                    <div className="w-28 h-1.5 bg-[#DCDCDC] rounded-[1.5px] overflow-hidden">
                      <div
                        className="h-full bg-[#F26522] rounded-[1.5px] transition-all duration-300"
                        style={{ width: `${act.completionPct}%` }}
                      />
                    </div>
                  </div>
                )
              }
            />
            <div className="p-4 sm:p-5">
              <GpaLineChart semesterStats={metrics.semesterStats} scale={data.settings.Default_Scale} />
            </div>
          </div>

          <div className={`${MOODLE_BLOCK} flex flex-col`}>
            <MoodleBlockHeader
              title={tr('Deadline sắp tới', 'Upcoming Deadlines')}
              moodleIcon={<MoodleDeadlineBlockIcon className="w-7 h-7" />}
            />

            <div className="p-4 flex-1 flex flex-col">
              {upcoming.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-center text-xs text-[#777777] py-8">
                  {tr('Không có deadline nào.', 'No upcoming deadlines.')}
                </div>
              ) : (
                <div className="divide-y divide-[#EAEAEA]">
                  {upcoming.map(({ item, course, daysLeft }) => {
                    const dText =
                      daysLeft < 0
                        ? tr(`Trễ ${Math.abs(daysLeft)}n`, `${Math.abs(daysLeft)}d late`)
                        : daysLeft === 0
                        ? tr('Hôm nay', 'Today')
                        : tr(`Còn ${daysLeft}n`, `${daysLeft}d left`);
                    const dColor =
                      daysLeft <= 2
                        ? 'text-ueh-danger'
                        : daysLeft <= 5
                        ? 'text-[#F26522]'
                        : 'text-[#005F69]';
                    return (
                      <button
                        key={item.Item_ID}
                        onClick={() => onOpenCourse(item.Course_ID)}
                        className="group w-full py-2.5 flex items-start justify-between gap-3 text-left transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="text-[13px] font-semibold text-[#333333] group-hover:text-[#005F69] transition-colors truncate">
                            {item.Item_Name}
                          </div>
                          <div className="text-[11px] text-[#666666] truncate mt-0.5">
                            {course ? formatCourseDisplayName(course) : ''} · <span className="tabular-nums">{item.Deadline_Date}</span>
                          </div>
                        </div>
                        <span className={`text-xs font-semibold tabular-nums whitespace-nowrap shrink-0 ${dColor}`}>
                          {dText}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Priority Insights */}
        <section className={MOODLE_BLOCK}>
          <MoodleBlockHeader
            title={tr('Ưu tiên Học tập', 'Study Priorities')}
            moodleIcon={<MoodlePriorityBlockIcon className="w-7 h-7" />}
            right={
              <button
                onClick={onAddCourse}
                className="sm:hidden px-3 py-1.5 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
              >
                {tr('Thêm môn học', 'Add course')}
              </button>
            }
          />

          <div className="p-4 sm:p-5">
            {semesterInsight && (
              <div className="p-3 rounded-[1.5px] bg-[#EDF6F5] border border-[#BCE0DC] text-xs sm:text-[13px] text-[#333333] mb-3.5">
                <strong className="text-[#005F69] font-semibold">{tr('Tổng kết kỳ:', 'Term summary:')} </strong>
                {semesterInsight}
              </div>
            )}

            {insights.length === 0 ? (
              <div className="text-xs text-[#666666] py-3">
                {tr('Chưa có học phần đang học.', 'No active courses yet.')}
              </div>
            ) : (
              <div className="divide-y divide-[#EAEAEA]">
                {insights.slice(0, 5).map(({ course, analysis }) => (
                  <div key={course.Course_ID} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <button
                          onClick={() => onOpenCourse(course.Course_ID)}
                          className="font-semibold text-[#D9530F] hover:text-[#005F69] text-[13.5px] text-left transition-colors cursor-pointer"
                        >
                          {formatCourseDisplayName(course)}
                        </button>
                        <span className="text-xs text-[#777777] tabular-nums">
                          {course.Credits} {tr('TC', 'Cr')}
                        </span>
                        <span className={`text-xs font-semibold ${analysis.statusColorClass}`}>
                          {analysis.statusLabel}
                        </span>
                      </div>
                      <p className="text-xs text-[#666666] mt-0.5 truncate">{analysis.adviceText}</p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div className="text-[11px] text-[#777777]">{tr('Cần đạt', 'Need')}</div>
                        <div className={`text-sm font-bold tabular-nums ${analysis.statusColorClass}`}>
                          {analysis.xReqTarget !== null
                            ? analysis.xReqTarget > 10
                              ? '> 10.0'
                              : Math.max(0, analysis.xReqTarget).toFixed(2)
                            : '—'}
                        </div>
                      </div>
                      <button
                        onClick={() => onOpenCourse(course.Course_ID)}
                        className="p-1.5 rounded-[1.5px] border border-[#DCDCDC] text-[#555555] hover:text-[#005F69] hover:border-[#005F69] transition-colors cursor-pointer"
                        title={tr('Chi tiết học phần', 'Course details')}
                        aria-label={tr('Chi tiết học phần', 'Course details')}
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* RIGHT SIDEBAR (3 COLS — AUTHENTIC UEH LMS ĐIỀU HƯỚNG BLOCK) */}
      <MoodleNavigationBlock
        courses={data.courses}
        quizzes={data.quizzes || []}
        courseTopics={data.courseTopics || []}
        courseMaterials={data.courseMaterials || []}
        onGoDashboard={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
        onOpenCourses={onOpenCourses}
        onOpenCourse={onOpenCourse}
        onOpenCourseGrades={onOpenCourseGrades}
        onSelectCourseSection={onOpenCourseSection}
        onSelectQuiz={(qid) => onOpenQuiz?.(qid)}
        onOpenSchedule={onOpenSchedule}
        onOpenLecturers={onOpenLecturers}
        onOpenSettings={onOpenSettings}
      />
    </div>
  );
}
