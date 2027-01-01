import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  ExternalLink,
  LayoutList,
  MapPin,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { AcademicMetrics, Course, ExamFormatType, PortalData, StudyPlan } from '../types/academic';
import {
  buildGoogleCalendarUrl,
  EXAM_FORMATS,
  fmtScore,
  formatCourseDisplayName,
  getExamCountdown,
  getExamFormatMeta,
  localizeExamFormat,
  localizeStudyPlanType,
  normalizeResourceUrl,
} from '../utils/uehGrading';
import { AppLanguage, useAppLanguage } from '../utils/i18n';
import { MoodleCalendarAddIcon, MoodleCalendarBlockIcon, MoodleStudyAddIcon } from './MoodleIcons';
import { MoodleDropdown } from './MoodleBlocks';
import { FloatingMenu } from './FloatingMenu';

interface ScheduleViewProps {
  data: PortalData;
  metrics: AcademicMetrics;
  onAddPlan: (prefillDate?: string, prefillCourseId?: string) => void;
  onEditPlan: (plan: StudyPlan) => void;
  onTogglePlanDone: (planId: string) => void;
  onMovePlanDate: (planId: string, newDate: string) => void;
  onDeletePlan: (planId: string) => void;
  onOpenAddExam: (course?: Course) => void;
  onDeleteExam: (courseId: string) => void;
  onUpdateCourseExam: (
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
  ) => void;
  onOpenCourse: (courseId: string) => void;
}

const WEEKDAY_NAMES_VI = ['Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7', 'Chủ nhật'];
const WEEKDAY_NAMES_EN = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function toLocalISODate(d: Date): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getMondayOfWeek(base: Date, weekOffset: number): Date {
  const d = new Date(base.getFullYear(), base.getMonth(), base.getDate());
  const day = d.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diffToMon + weekOffset * 7);
  return d;
}

function formatShortDate(d: Date): string {
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function formatExamDateLabel(isoDate: string, lang: AppLanguage): string {
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  const days =
    lang === 'en'
      ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
      : ['Chủ nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${days[d.getDay()]}, ${dd}/${mm}/${yyyy}`;
}

export function ScheduleView({
  data,
  metrics,
  onAddPlan,
  onEditPlan,
  onTogglePlanDone,
  onMovePlanDate,
  onDeletePlan,
  onOpenAddExam,
  onDeleteExam,
  onUpdateCourseExam,
  onOpenCourse,
}: ScheduleViewProps) {
  const { lang, tr } = useAppLanguage();
  const [calendarMode, setCalendarMode] = useState<'week' | 'month'>('week');
  const [examViewMode, setExamViewMode] = useState<'timeline' | 'table'>('timeline');
  const [weekOffset, setWeekOffset] = useState(0);
  const [monthOffset, setMonthOffset] = useState(0);
  const [draggedPlanId, setDraggedPlanId] = useState<string | null>(null);
  const [dropDayISO, setDropDayISO] = useState<string | null>(null);
  const [showAllCoursesForExam, setShowAllCoursesForExam] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const weekdayNames = lang === 'en' ? WEEKDAY_NAMES_EN : WEEKDAY_NAMES_VI;

  const hasAnyExamDate = data.courses.some((c) => Boolean(c.Exam_Date));
  useEffect(() => {
    if (!hasAnyExamDate) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [hasAnyExamDate]);

  const todayISO = toLocalISODate(new Date());

  const weekDays = useMemo(() => {
    const mon = getMondayOfWeek(new Date(), weekOffset);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(mon);
      d.setDate(mon.getDate() + i);
      return {
        label: weekdayNames[i],
        shortDate: formatShortDate(d),
        iso: toLocalISODate(d),
      };
    });
  }, [weekOffset, weekdayNames]);

  const monthMeta = useMemo(() => {
    const now = new Date();
    const targetMonthStart = new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
    const targetYear = targetMonthStart.getFullYear();
    const targetMonth = targetMonthStart.getMonth();
    const lastDayOfMonth = new Date(targetYear, targetMonth + 1, 0);

    const startDayOfWeek = targetMonthStart.getDay();
    const startOffset = startDayOfWeek === 0 ? -6 : 1 - startDayOfWeek;
    const gridStart = new Date(targetYear, targetMonth, 1 + startOffset);

    const endDayOfWeek = lastDayOfMonth.getDay();
    const endPad = endDayOfWeek === 0 ? 0 : 7 - endDayOfWeek;
    const gridEnd = new Date(targetYear, targetMonth + 1, endPad);

    const cells: {
      iso: string;
      dayNum: number;
      isCurrentMonth: boolean;
      shortDate: string;
    }[] = [];

    const cursor = new Date(gridStart);
    while (cursor <= gridEnd) {
      cells.push({
        iso: toLocalISODate(cursor),
        dayNum: cursor.getDate(),
        isCurrentMonth: cursor.getMonth() === targetMonth,
        shortDate: formatShortDate(cursor),
      });
      cursor.setDate(cursor.getDate() + 1);
    }

    return {
      label:
        lang === 'en'
          ? targetMonthStart.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
          : `Tháng ${String(targetMonth + 1).padStart(2, '0')} / ${targetYear}`,
      cells,
    };
  }, [monthOffset, lang]);

  const weekRangeLabel = `${weekDays[0].shortDate} – ${weekDays[6].shortDate}/${weekDays[6].iso.slice(0, 4)}`;

  const courseById = useMemo(() => {
    const map: Record<string, Course> = {};
    data.courses.forEach((c) => {
      map[c.Course_ID] = c;
    });
    return map;
  }, [data.courses]);

  const plansByDate = useMemo(() => {
    const map: Record<string, StudyPlan[]> = {};
    data.studyPlans.forEach((p) => {
      if (!map[p.Plan_Date]) map[p.Plan_Date] = [];
      map[p.Plan_Date].push(p);
    });
    Object.keys(map).forEach((k) => {
      map[k].sort((a, b) => a.Start_Time.localeCompare(b.Start_Time));
    });
    return map;
  }, [data.studyPlans]);

  const examsByDate = useMemo(() => {
    const map: Record<string, Course[]> = {};
    data.courses.forEach((c) => {
      if (c.Exam_Date) {
        if (!map[c.Exam_Date]) map[c.Exam_Date] = [];
        map[c.Exam_Date].push(c);
      }
    });
    return map;
  }, [data.courses]);

  const deadlinesByDate = useMemo(() => {
    const map: Record<string, { itemName: string; courseName: string; courseId: string }[]> = {};
    data.gradeItems.forEach((it) => {
      if (it.Deadline_Date && it.Score === null) {
        const c = courseById[it.Course_ID];
        if (!map[it.Deadline_Date]) map[it.Deadline_Date] = [];
        map[it.Deadline_Date].push({
          itemName: it.Item_Name,
          courseName: c ? formatCourseDisplayName(c) : '',
          courseId: it.Course_ID,
        });
      }
    });
    return map;
  }, [data.gradeItems, courseById]);

  const scheduledTimelineExams = useMemo(() => {
    return data.courses
      .filter((c) => Boolean(c.Exam_Date))
      .sort((a, b) =>
        `${a.Exam_Date} ${a.Exam_Time || '07:30'}`.localeCompare(
          `${b.Exam_Date} ${b.Exam_Time || '07:30'}`
        )
      );
  }, [data.courses]);

  const examEditableCourses = useMemo(() => {
    const list = showAllCoursesForExam
      ? data.courses
      : data.courses.filter((c) => c.Status !== 'Completed' || Boolean(c.Exam_Date));
    return [...list].sort((a, b) => {
      if (a.Exam_Date && b.Exam_Date) {
        return `${a.Exam_Date} ${a.Exam_Time || '07:30'}`.localeCompare(
          `${b.Exam_Date} ${b.Exam_Time || '07:30'}`
        );
      }
      if (a.Exam_Date) return -1;
      if (b.Exam_Date) return 1;
      return a.Course_Name.localeCompare(b.Course_Name);
    });
  }, [data.courses, showAllCoursesForExam]);

  const activeDates =
    calendarMode === 'week'
      ? weekDays.map((d) => d.iso)
      : monthMeta.cells.filter((c) => c.isCurrentMonth).map((c) => c.iso);

  const periodPlanCount = activeDates.reduce((sum, iso) => sum + (plansByDate[iso]?.length || 0), 0);
  const periodDoneCount = activeDates.reduce(
    (sum, iso) => sum + (plansByDate[iso]?.filter((p) => p.Is_Done).length || 0),
    0
  );

  return (
    <div className="space-y-5">
      {/* Header & Calendar Controls */}
      <div className="bg-white dark:bg-slate-900 rounded-[1.5px]">
        <div className="bg-[#F2F2F2] dark:bg-slate-800/90 px-4 py-2.5 border-b border-[#EAEAEA] dark:border-slate-700/80 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 flex items-center justify-center shrink-0" aria-hidden="true">
              <MoodleCalendarBlockIcon className="w-7 h-7" />
            </span>
            <h1 className="text-[16px] font-bold text-slate-800 dark:text-white">
              {tr('Lịch ôn thi', 'Exam Schedule')}
            </h1>
            {periodPlanCount > 0 && (
              <span className="text-xs tabular-nums text-ueh-teal dark:text-teal-400 font-semibold">
                {periodDoneCount}/{periodPlanCount} {tr('xong', 'done')}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <MoodleDropdown
              value={calendarMode}
              onChange={setCalendarMode}
              icon={<Calendar className="w-3.5 h-3.5" />}
              ariaLabel={tr('Chế độ xem lịch', 'Calendar view mode')}
              align="right"
              menuMinWidthClass="min-w-[140px]"
              options={[
                { value: 'week', label: tr('Xem Tuần', 'Week view') },
                { value: 'month', label: tr('Xem Tháng', 'Month view') },
              ]}
            />

            <div className="inline-flex items-center border border-[#CCCCCC] dark:border-slate-700 rounded-[1.5px] bg-white dark:bg-slate-900">
              <button
                type="button"
                onClick={() =>
                  calendarMode === 'week' ? setWeekOffset((w) => w - 1) : setMonthOffset((m) => m - 1)
                }
                className="p-1.5 rounded-[1.5px] text-slate-600 dark:text-slate-300 hover:text-[#005F69] dark:hover:text-white transition-colors cursor-pointer"
                aria-label={calendarMode === 'week' ? tr('Tuần trước', 'Previous week') : tr('Tháng trước', 'Previous month')}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-2.5 py-1 text-xs tabular-nums font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap select-none border-x border-[#EAEAEA] dark:border-slate-700">
                {calendarMode === 'week' ? weekRangeLabel : monthMeta.label}
              </span>
              <button
                type="button"
                onClick={() =>
                  calendarMode === 'week' ? setWeekOffset((w) => w + 1) : setMonthOffset((m) => m + 1)
                }
                className="p-1.5 rounded-[1.5px] text-slate-600 dark:text-slate-300 hover:text-[#005F69] dark:hover:text-white transition-colors cursor-pointer"
                aria-label={calendarMode === 'week' ? tr('Tuần sau', 'Next week') : tr('Tháng sau', 'Next month')}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => (calendarMode === 'week' ? setWeekOffset(0) : setMonthOffset(0))}
              className={`px-3 py-1.5 border text-xs font-semibold rounded-[1.5px] transition-colors whitespace-nowrap cursor-pointer ${
                (calendarMode === 'week' && weekOffset === 0) ||
                (calendarMode === 'month' && monthOffset === 0)
                  ? 'border-[#005F69] bg-[#EDF6F5] dark:bg-teal-950/40 text-[#005F69] dark:text-teal-300'
                  : 'border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300'
              }`}
            >
              {calendarMode === 'week' ? tr('Tuần này', 'This week') : tr('Tháng này', 'This month')}
            </button>

            <button
              type="button"
              onClick={() => onAddPlan(todayISO)}
              className="px-3.5 py-2 rounded-[1.5px] bg-ueh-teal hover:bg-[#004c54] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              {tr('Thêm buổi ôn', 'Add study session')}
            </button>
            <button
              type="button"
              onClick={() => onOpenAddExam()}
              className="px-3.5 py-2 rounded-[1.5px] bg-ueh-orange hover:bg-[#d95314] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              {tr('Thêm lịch thi', 'Add exam')}
            </button>
          </div>
        </div>
      </div>

      {/* Calendar View: Weekly OR Monthly */}
      {calendarMode === 'week' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-7 gap-3 items-stretch">
          {weekDays.map((day) => {
            const isToday = day.iso === todayISO;
            const isDropTarget = dropDayISO === day.iso;
            const dayPlans = plansByDate[day.iso] || [];
            const dayExams = examsByDate[day.iso] || [];
            const dayDeadlines = deadlinesByDate[day.iso] || [];

            return (
              <div
                key={day.iso}
                onDragOver={(e) => {
                  if (!draggedPlanId) return;
                  e.preventDefault();
                  if (dropDayISO !== day.iso) setDropDayISO(day.iso);
                }}
                onDragLeave={() => {
                  if (dropDayISO === day.iso) setDropDayISO(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const pid = draggedPlanId || e.dataTransfer.getData('text/plain');
                  if (pid) onMovePlanDate(pid, day.iso);
                  setDraggedPlanId(null);
                  setDropDayISO(null);
                }}
                className={`rounded-[1.5px] p-3.5 flex flex-col min-h-[280px] transition-colors ${
                  isDropTarget
                    ? 'border-2 border-ueh-teal bg-ueh-mint-soft/45 dark:bg-teal-950/40'
                    : isToday
                    ? 'border-2 border-ueh-orange bg-orange-50/40 dark:bg-orange-950/20 shadow-sm'
                    : 'bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800'
                }`}
              >
                <div
                  className={`flex items-center justify-between pb-2 mb-2.5 ${
                    isToday
                      ? 'bg-ueh-orange text-white rounded-[1.5px] px-2.5 py-2 -mx-0.5'
                      : 'border-b border-slate-100 dark:border-slate-800'
                  }`}
                >
                  <div>
                    <div className={`text-xs font-bold ${isToday ? 'text-white' : 'text-slate-800 dark:text-slate-200'}`}>
                      {day.label}
                      {isToday ? tr(' · Hôm nay', ' · Today') : ''}
                    </div>
                    <div
                      className={`text-[11px] tabular-nums mt-0.5 ${
                        isToday ? 'text-orange-100 font-semibold' : 'text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {day.shortDate}
                    </div>
                  </div>
                  <button
                    onClick={() => onAddPlan(day.iso)}
                    className={`p-1 rounded-[1.5px] transition-colors cursor-pointer ${
                      isToday
                        ? 'text-white hover:text-[#FFE0B2]'
                        : 'text-slate-400 hover:text-[#005F69] dark:hover:text-teal-300'
                    }`}
                    title={tr(`Thêm buổi ôn ${day.shortDate}`, `Add study session ${day.shortDate}`)}
                    aria-label={tr(`Thêm buổi ôn ${day.shortDate}`, `Add study session ${day.shortDate}`)}
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex-1 space-y-2.5">
                  {dayExams.map((examCourse) => {
                    const resUrl = normalizeResourceUrl(examCourse.Resource_Link);
                    const formatMeta = getExamFormatMeta(examCourse.Exam_Format, examCourse.Exam_Format_Custom, lang);
                    const calUrl = buildGoogleCalendarUrl({
                      title: `[${tr('Thi cuối kỳ', 'Final Exam')}] ${formatCourseDisplayName(examCourse)}`,
                      date: examCourse.Exam_Date || day.iso,
                      startTime: examCourse.Exam_Time || '07:30',
                      durationMinutes: examCourse.Exam_Duration_Min || 90,
                      location: examCourse.Exam_Room || '',
                      details: [
                        examCourse.Course_Code ? `${tr('Mã lớp học phần', 'Course code')}: ${examCourse.Course_Code}` : '',
                        formatMeta ? `${tr('Hình thức thi', 'Exam format')}: ${formatMeta.label}` : '',
                        `${tr('Mục tiêu', 'Target')}: ${examCourse.Target_Score_10}/10`,
                        resUrl ? `${tr('Tài liệu', 'Materials')}: ${resUrl}` : '',
                      ]
                        .filter(Boolean)
                        .join('\n'),
                    });

                    return (
                      <div key={examCourse.Course_ID} className="rounded-[1.5px] bg-[#D9530F] text-white p-2.5 text-xs shadow-xs">
                        <div className="flex items-center justify-between gap-1 text-[11px] tabular-nums font-bold text-orange-100">
                          <span>{tr('THI CUỐI KỲ', 'FINAL EXAM')} · {examCourse.Exam_Time || '07:30'}</span>
                          {examCourse.Exam_Room && <span className="truncate">{examCourse.Exam_Room}</span>}
                        </div>
                        <button
                          onClick={() => onOpenCourse(examCourse.Course_ID)}
                          className="font-bold text-white hover:text-orange-100 transition-colors cursor-pointer text-left mt-1 block truncate w-full"
                        >
                          {formatCourseDisplayName(examCourse)}
                        </button>
                        {formatMeta && (
                          <div className="mt-1.5">
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[1.5px] border text-[10px] font-bold max-w-full ${formatMeta.calendarTagClass}`}
                            >
                              <span className={`w-[3px] h-3 rounded-[1.5px] shrink-0 ${formatMeta.dotClass}`} />
                              <span className="truncate">{formatMeta.label}</span>
                            </span>
                          </div>
                        )}
                        <div className="mt-2 flex items-center justify-between gap-1.5">
                          <a
                            href={calUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-block px-2 py-1 rounded-[1.5px] bg-white transition-colors text-[#C2410C] hover:text-[#F26522] text-[11px] font-bold cursor-pointer"
                            title={tr('Thêm vào Google Calendar', 'Add to Google Calendar')}
                          >
                            Calendar
                          </a>
                          <div onClick={(e) => e.stopPropagation()}>
                            <FloatingMenu
                              title={tr('Tùy chọn lịch thi', 'Exam options')}
                              ariaLabel={tr('Tùy chọn lịch thi', 'Exam options')}
                              buttonClassName="p-1 rounded-[1.5px] text-white/90 hover:text-[#FFE0B2] transition-colors cursor-pointer"
                              menuWidthClass="w-40"
                            >
                              {(close) => (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      close();
                                      onOpenAddExam(examCourse);
                                    }}
                                    className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5 text-[#666666]" />
                                    <span>{tr('Sửa lịch thi', 'Edit exam')}</span>
                                  </button>
                                  <div className="my-1 border-t border-[#EAEAEA] dark:border-slate-800" />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      close();
                                      onDeleteExam(examCourse.Course_ID);
                                    }}
                                    className="w-full text-left px-3 py-1.5 text-ueh-danger flex items-center gap-2 hover:text-[#B91C1C] dark:hover:text-red-300 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>{tr('Xóa lịch thi', 'Delete exam')}</span>
                                  </button>
                                </>
                              )}
                            </FloatingMenu>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {dayDeadlines.map((dl, idx) => (
                    <button
                      key={`${dl.courseId}-${idx}`}
                      onClick={() => onOpenCourse(dl.courseId)}
                      className="w-full text-left rounded-[1.5px] bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 hover:border-[#005F69] p-2 text-[11px] transition-colors cursor-pointer"
                    >
                      <div className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                        {tr('Hạn:', 'Due:')} {dl.itemName}
                      </div>
                      <div className="text-slate-400 truncate mt-0.5">{dl.courseName}</div>
                    </button>
                  ))}

                  {dayPlans.map((plan) => {
                    const course = courseById[plan.Course_ID];
                    const analysis = course ? metrics.courseMap[course.Course_ID]?.analysis : undefined;
                    const resUrl = normalizeResourceUrl(course?.Resource_Link);
                    const calUrl = buildGoogleCalendarUrl({
                      title: `[${tr('Ôn tập', 'Study')}] ${course ? formatCourseDisplayName(course) : tr('Học phần', 'Course')} — ${plan.Title}`,
                      date: plan.Plan_Date,
                      startTime: plan.Start_Time,
                      endTime: plan.End_Time,
                      details: [
                        `${tr('Loại', 'Type')}: ${localizeStudyPlanType(plan.Plan_Type, lang)}`,
                        course ? `${tr('Học phần', 'Course')}: ${formatCourseDisplayName(course)}` : '',
                        analysis?.xReqTarget !== null && analysis?.xReqTarget !== undefined
                          ? `${tr('Cần đạt', 'Need')}: ${Math.max(0, analysis.xReqTarget).toFixed(2)}/10`
                          : '',
                        plan.Note ? `${tr('Ghi chú', 'Note')}: ${plan.Note}` : '',
                        resUrl ? `${tr('Tài liệu', 'Materials')}: ${resUrl}` : '',
                      ]
                        .filter(Boolean)
                        .join('\n'),
                    });

                    const isBeingDragged = draggedPlanId === plan.Plan_ID;

                    return (
                      <div
                        key={plan.Plan_ID}
                        draggable
                        onDragStart={(e) => {
                          setDraggedPlanId(plan.Plan_ID);
                          e.dataTransfer.setData('text/plain', plan.Plan_ID);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggedPlanId(null);
                          setDropDayISO(null);
                        }}
                        className={`group rounded-[1.5px] border p-2.5 cursor-grab active:cursor-grabbing transition-all duration-150 ${
                          isBeingDragged
                            ? 'opacity-45 border-ueh-teal'
                            : plan.Is_Done
                            ? 'bg-slate-50/70 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-800 opacity-70 hover:border-[#005F69]'
                            : 'bg-white dark:bg-slate-950/60 border-slate-200/90 dark:border-slate-800 hover:border-[#005F69] dark:hover:border-teal-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1 text-[11px] font-semibold tabular-nums text-ueh-teal dark:text-teal-400">
                            <Clock className="w-3 h-3 shrink-0" />
                            <span>
                              {plan.Start_Time}–{plan.End_Time}
                            </span>
                          </div>
                          <button
                            onClick={() => onTogglePlanDone(plan.Plan_ID)}
                            className="text-slate-400 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                            title={plan.Is_Done ? tr('Chưa xong', 'Mark incomplete') : tr('Hoàn thành', 'Mark completed')}
                            aria-label={plan.Is_Done ? tr('Chưa xong', 'Mark incomplete') : tr('Hoàn thành', 'Mark completed')}
                          >
                            {plan.Is_Done ? (
                              <CheckCircle2 className="w-4 h-4 text-ueh-mint dark:text-teal-400" />
                            ) : (
                              <Circle className="w-4 h-4" />
                            )}
                          </button>
                        </div>

                        <div
                          className={`text-xs font-bold mt-1 leading-snug ${
                            plan.Is_Done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {plan.Title}
                        </div>

                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                          {course ? formatCourseDisplayName(course) : tr('Chung', 'General')} · {localizeStudyPlanType(plan.Plan_Type, lang)}
                        </div>

                        <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1.5">
                            <a
                              href={calUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1 rounded-[1.5px] hover:opacity-80 transition-opacity cursor-pointer"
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
                                className="p-1 rounded-[1.5px] text-slate-500 dark:text-slate-400 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                                title={tr('Tài liệu', 'Materials')}
                                aria-label={tr('Tài liệu', 'Materials')}
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>

                          <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                            <FloatingMenu
                              title={tr('Tùy chọn buổi ôn', 'Study session options')}
                              ariaLabel={tr('Tùy chọn buổi ôn', 'Study session options')}
                              buttonClassName="p-1 rounded-[1.5px] text-slate-400 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer"
                              menuWidthClass="w-40"
                            >
                              {(close) => (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      close();
                                      onEditPlan(plan);
                                    }}
                                    className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5 text-[#666666]" />
                                    <span>{tr('Chỉnh sửa', 'Edit')}</span>
                                  </button>
                                  <div className="my-1 border-t border-[#EAEAEA] dark:border-slate-800" />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      close();
                                      onDeletePlan(plan.Plan_ID);
                                    }}
                                    className="w-full text-left px-3 py-1.5 text-ueh-danger flex items-center gap-2 hover:text-[#B91C1C] dark:hover:text-red-300 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>{tr('Xóa buổi ôn', 'Delete session')}</span>
                                  </button>
                                </>
                              )}
                            </FloatingMenu>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {dayPlans.length === 0 && dayExams.length === 0 && dayDeadlines.length === 0 && (
                    <div className="h-full flex items-center justify-center text-center py-6">
                      <span className="text-[11px] text-slate-300 dark:text-slate-700">—</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 rounded-[1.5px] p-4 sm:p-5 overflow-x-auto">
          <div className="min-w-[840px]">
            <div className="grid grid-cols-7 gap-2 pb-2 mb-2 border-b border-slate-100 dark:border-slate-800">
              {weekdayNames.map((name) => (
                <div key={name} className="text-xs font-bold text-slate-500 dark:text-slate-400 px-2">
                  {name}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-2">
              {monthMeta.cells.map((cell) => {
                const isToday = cell.iso === todayISO;
                const isDropTarget = dropDayISO === cell.iso;
                const dayPlans = plansByDate[cell.iso] || [];
                const dayExams = examsByDate[cell.iso] || [];
                const dayDeadlines = deadlinesByDate[cell.iso] || [];

                return (
                  <div
                    key={cell.iso}
                    onDragOver={(e) => {
                      if (!draggedPlanId) return;
                      e.preventDefault();
                      if (dropDayISO !== cell.iso) setDropDayISO(cell.iso);
                    }}
                    onDragLeave={() => {
                      if (dropDayISO === cell.iso) setDropDayISO(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const pid = draggedPlanId || e.dataTransfer.getData('text/plain');
                      if (pid) onMovePlanDate(pid, cell.iso);
                      setDraggedPlanId(null);
                      setDropDayISO(null);
                    }}
                    className={`rounded-[1.5px] p-2 min-h-[128px] flex flex-col transition-colors ${
                      isDropTarget
                        ? 'border-2 border-ueh-teal bg-ueh-mint-soft/45 dark:bg-teal-950/40'
                        : isToday
                        ? 'border-2 border-ueh-orange bg-orange-50/45 dark:bg-orange-950/20 shadow-xs'
                        : cell.isCurrentMonth
                        ? 'border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900'
                        : 'border border-slate-100 dark:border-slate-800/60 bg-slate-50/60 dark:bg-slate-950/40 opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1 mb-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`text-xs tabular-nums ${
                            isToday
                              ? 'px-2 py-0.5 rounded-[1.5px] bg-ueh-orange text-white font-bold'
                              : cell.isCurrentMonth
                              ? 'font-semibold text-slate-800 dark:text-slate-200 px-1'
                              : 'font-medium text-slate-400 dark:text-slate-600 px-1'
                          }`}
                        >
                          {cell.dayNum}
                        </span>
                        {isToday && (
                          <span className="text-[11px] font-bold text-ueh-orange truncate">{tr('Hôm nay', 'Today')}</span>
                        )}
                      </div>
                      <button
                        onClick={() => onAddPlan(cell.iso)}
                        className={`p-1 rounded-[1.5px] transition-colors cursor-pointer ${
                          isToday
                            ? 'text-ueh-orange hover:text-[#B84306] dark:hover:text-orange-300'
                            : 'text-slate-300 dark:text-slate-600 hover:text-[#005F69] dark:hover:text-teal-300'
                        }`}
                        title={tr(`Thêm buổi ôn ${cell.shortDate}`, `Add study session ${cell.shortDate}`)}
                        aria-label={tr(`Thêm buổi ôn ${cell.shortDate}`, `Add study session ${cell.shortDate}`)}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="space-y-1.5 flex-1">
                      {dayExams.map((examCourse) => {
                        const resUrl = normalizeResourceUrl(examCourse.Resource_Link);
                        const formatMeta = getExamFormatMeta(examCourse.Exam_Format, examCourse.Exam_Format_Custom, lang);
                        const calUrl = buildGoogleCalendarUrl({
                          title: `[${tr('Thi cuối kỳ', 'Final Exam')}] ${formatCourseDisplayName(examCourse)}`,
                          date: examCourse.Exam_Date || cell.iso,
                          startTime: examCourse.Exam_Time || '07:30',
                          durationMinutes: examCourse.Exam_Duration_Min || 90,
                          location: examCourse.Exam_Room || '',
                          details: [
                            examCourse.Course_Code ? `${tr('Mã lớp học phần', 'Course code')}: ${examCourse.Course_Code}` : '',
                            formatMeta ? `${tr('Hình thức thi', 'Exam format')}: ${formatMeta.label}` : '',
                            `${tr('Mục tiêu', 'Target')}: ${examCourse.Target_Score_10}/10`,
                            resUrl ? `${tr('Tài liệu', 'Materials')}: ${resUrl}` : '',
                          ]
                            .filter(Boolean)
                            .join('\n'),
                        });

                        return (
                          <div key={examCourse.Course_ID} className="rounded-[1.5px] bg-[#D9530F] text-white px-2 py-1 text-[11px] space-y-1">
                            <div className="flex items-center justify-between gap-1">
                              <button
                                onClick={() => onOpenCourse(examCourse.Course_ID)}
                                className="font-bold truncate text-left hover:text-orange-100 transition-colors cursor-pointer"
                                title={`${tr('Thi cuối kỳ', 'Final exam')}: ${formatCourseDisplayName(examCourse)}`}
                              >
                                {tr('THI:', 'EXAM:')} {formatCourseDisplayName(examCourse)}
                              </button>
                              <a
                                href={calUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="shrink-0 hover:opacity-85 transition-opacity cursor-pointer"
                                title={tr('Thêm vào Google Calendar', 'Add to Google Calendar')}
                                aria-label={tr('Thêm vào Google Calendar', 'Add to Google Calendar')}
                              >
                                <MoodleCalendarAddIcon className="w-3.5 h-3.5" />
                              </a>
                            </div>
                            {formatMeta && (
                              <div
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[1.5px] border text-[10px] font-bold max-w-full ${formatMeta.calendarTagClass}`}
                              >
                                <span className={`w-[3px] h-2.5 rounded-[1.5px] shrink-0 ${formatMeta.dotClass}`} />
                                <span className="truncate">{formatMeta.label}</span>
                              </div>
                            )}
                          </div>
                        );
                      })}

                      {dayDeadlines.map((dl, idx) => (
                        <button
                          key={`${dl.courseId}-${idx}`}
                          onClick={() => onOpenCourse(dl.courseId)}
                          className="w-full text-left rounded-[1.5px] bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors px-1.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 truncate cursor-pointer"
                          title={`${tr('Hạn:', 'Due:')} ${dl.itemName}`}
                        >
                          {tr('Hạn:', 'Due:')} {dl.itemName}
                        </button>
                      ))}

                      {dayPlans.map((plan) => {
                        const course = courseById[plan.Course_ID];
                        const calUrl = buildGoogleCalendarUrl({
                          title: `[${tr('Ôn tập', 'Study')}] ${course ? formatCourseDisplayName(course) : tr('Học phần', 'Course')} — ${plan.Title}`,
                          date: plan.Plan_Date,
                          startTime: plan.Start_Time,
                          endTime: plan.End_Time,
                          details: [
                            `${tr('Loại', 'Type')}: ${localizeStudyPlanType(plan.Plan_Type, lang)}`,
                            course ? `${tr('Học phần', 'Course')}: ${formatCourseDisplayName(course)}` : '',
                            plan.Note ? `${tr('Ghi chú', 'Note')}: ${plan.Note}` : '',
                          ]
                            .filter(Boolean)
                            .join('\n'),
                        });

                        return (
                          <div
                            key={plan.Plan_ID}
                            draggable
                            onDragStart={(e) => {
                              setDraggedPlanId(plan.Plan_ID);
                              e.dataTransfer.setData('text/plain', plan.Plan_ID);
                              e.dataTransfer.effectAllowed = 'move';
                            }}
                            onDragEnd={() => {
                              setDraggedPlanId(null);
                              setDropDayISO(null);
                            }}
                            className={`rounded-[1.5px] border px-1.5 py-1 text-[11px] cursor-grab active:cursor-grabbing transition-colors ${
                              plan.Is_Done
                                ? 'bg-slate-50 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-800 hover:border-[#005F69] text-slate-400'
                                : 'bg-white dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 hover:border-[#005F69] dark:hover:border-teal-700'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1">
                              <button
                                onClick={() => onEditPlan(plan)}
                                className={`truncate text-left font-semibold flex-1 transition-colors cursor-pointer ${
                                  plan.Is_Done
                                    ? 'line-through text-slate-400 hover:text-[#005F69]'
                                    : 'text-slate-800 dark:text-slate-200 hover:text-[#005F69] dark:hover:text-teal-300'
                                }`}
                                title={`${plan.Start_Time}–${plan.End_Time}: ${plan.Title}`}
                              >
                                <span className="tabular-nums text-ueh-teal dark:text-teal-400 mr-1">{plan.Start_Time}</span>
                                {plan.Title}
                              </button>
                              <div className="flex items-center gap-1 shrink-0">
                                <a
                                  href={calUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="hover:opacity-85 transition-opacity cursor-pointer"
                                  title={tr('Thêm vào Google Calendar', 'Add to Google Calendar')}
                                  aria-label={tr('Thêm vào Google Calendar', 'Add to Google Calendar')}
                                >
                                  <MoodleCalendarAddIcon className="w-3.5 h-3.5" />
                                </a>
                                <button
                                  onClick={() => onTogglePlanDone(plan.Plan_ID)}
                                  className="text-slate-400 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                                  title={plan.Is_Done ? tr('Chưa xong', 'Mark incomplete') : tr('Xong', 'Done')}
                                >
                                  {plan.Is_Done ? (
                                    <CheckCircle2 className="w-3 h-3 text-ueh-mint dark:text-teal-400" />
                                  ) : (
                                    <Circle className="w-3 h-3" />
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Exam Timeline & Inline Configuration Section */}
      <section className="bg-white dark:bg-slate-900 rounded-[1.5px]">
        <div className="bg-[#F2F2F2] dark:bg-slate-800/90 px-4 py-2.5 border-b border-[#EAEAEA] dark:border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 flex items-center justify-center shrink-0" aria-hidden="true">
              <MoodleCalendarBlockIcon className="w-7 h-7" />
            </span>
            <h2 className="text-[15px] font-bold text-slate-800 dark:text-slate-100">
              {tr('Lịch thi Học phần', 'Course Exam Schedule')}
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              ({scheduledTimelineExams.length})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <MoodleDropdown
              value={examViewMode}
              onChange={setExamViewMode}
              icon={<LayoutList className="w-3.5 h-3.5" />}
              ariaLabel={tr('Chế độ hiển thị lịch thi', 'Exam display mode')}
              align="right"
              menuMinWidthClass="min-w-[155px]"
              options={[
                { value: 'timeline', label: tr('Dòng thời gian', 'Timeline') },
                { value: 'table', label: tr('Bảng nhập', 'Table') },
              ]}
            />

            {examViewMode === 'table' && (
              <label
                htmlFor="schedule-show-all-courses"
                className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer select-none whitespace-nowrap"
              >
                <input
                  id="schedule-show-all-courses"
                  name="showAllCoursesForExam"
                  type="checkbox"
                  checked={showAllCoursesForExam}
                  onChange={(e) => setShowAllCoursesForExam(e.target.checked)}
                  className="accent-[#0075FF] cursor-pointer"
                />
                <span>{tr('Hiện môn đã xong', 'Show completed courses')}</span>
              </label>
            )}

            <button
              type="button"
              onClick={() => onOpenAddExam()}
              className="px-3 py-1.5 rounded-[1.5px] bg-ueh-orange hover:bg-[#d95314] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              {tr('Thêm lịch thi', 'Add exam')}
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">

        {examViewMode === 'timeline' ? (
          scheduledTimelineExams.length === 0 ? (
            <div className="py-10 text-center space-y-3 border border-dashed border-slate-200 dark:border-slate-800 rounded-[1.5px]">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {tr('Chưa có lịch thi nào được thêm.', 'No exam schedules added yet.')}
              </div>
              <button
                type="button"
                onClick={() => onOpenAddExam()}
                className="px-3.5 py-2 rounded-[1.5px] bg-ueh-orange hover:bg-[#d95314] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {tr('Thêm lịch thi đầu tiên', 'Add first exam')}
              </button>
            </div>
          ) : (
            <div className="relative pl-6 sm:pl-7 space-y-4">
              <div
                className="absolute left-[9px] top-2 bottom-2 w-[1.5px] bg-slate-200 dark:bg-slate-800"
                aria-hidden="true"
              />
              {scheduledTimelineExams.map((course) => {
                const analysis = metrics.courseMap[course.Course_ID]?.analysis;
                const countdown = getExamCountdown(course.Exam_Date, course.Exam_Time, nowMs);
                const formatMeta = getExamFormatMeta(course.Exam_Format, course.Exam_Format_Custom, lang);
                const resUrl = normalizeResourceUrl(course.Resource_Link);
                const examCalUrl = buildGoogleCalendarUrl({
                  title: `[${tr('Thi cuối kỳ', 'Final Exam')}] ${formatCourseDisplayName(course)}`,
                  date: course.Exam_Date || '',
                  startTime: course.Exam_Time || '07:30',
                  durationMinutes: course.Exam_Duration_Min || 90,
                  location: course.Exam_Room || '',
                  details: [
                    course.Course_Code ? `${tr('Mã lớp học phần', 'Course code')}: ${course.Course_Code}` : '',
                    formatMeta ? `${tr('Hình thức thi', 'Exam format')}: ${formatMeta.label}` : '',
                    `${tr('Mục tiêu', 'Target')}: ${fmtScore(course.Target_Score_10, data.settings.Rounding_Rule)}/10`,
                    analysis?.xReqTarget !== null && analysis?.xReqTarget !== undefined
                      ? `${tr('Cần đạt', 'Need')}: ${Math.max(0, analysis.xReqTarget).toFixed(2)}/10`
                      : '',
                    resUrl ? `${tr('Tài liệu', 'Materials')}: ${resUrl}` : '',
                  ]
                    .filter(Boolean)
                    .join('\n'),
                });

                const isUrgent = !countdown.isPast && countdown.days <= 3;

                return (
                  <div key={course.Course_ID} className="relative">
                    <span
                      className={`absolute -left-6 sm:-left-7 top-4 w-5 h-5 rounded-full border-[3px] border-white dark:border-slate-900 flex items-center justify-center shadow-xs ${
                        formatMeta
                          ? formatMeta.dotClass
                          : countdown.isPast
                          ? 'bg-slate-400 dark:bg-slate-600'
                          : 'bg-ueh-orange'
                      }`}
                      aria-hidden="true"
                    />

                    <div
                      className={`rounded-[1.5px] border p-4 transition-colors ${
                        countdown.isPast
                          ? 'bg-slate-50/70 dark:bg-slate-950/40 border-slate-200/70 dark:border-slate-800 opacity-75'
                          : isUrgent
                          ? 'bg-orange-50/35 dark:bg-orange-950/15 border-orange-200/90 dark:border-orange-900/60'
                          : 'bg-white dark:bg-slate-950/50 border-slate-200/90 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                            <span className="tabular-nums font-bold text-slate-900 dark:text-slate-100">
                              {formatExamDateLabel(course.Exam_Date || '', lang)}
                            </span>
                            <span className="text-slate-300 dark:text-slate-700">·</span>
                            <span className="inline-flex items-center gap-1 tabular-nums font-semibold text-ueh-teal dark:text-teal-400">
                              <Clock className="w-3.5 h-3.5" />
                              {course.Exam_Time || '07:30'} ({course.Exam_Duration_Min || 90} {tr('phút', (course.Exam_Duration_Min || 90) === 1 ? 'minute' : 'minutes')})
                            </span>
                            {course.Exam_Room && (
                              <>
                                <span className="text-slate-300 dark:text-slate-700">·</span>
                                <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-slate-300">
                                  <MapPin className="w-3.5 h-3.5 text-slate-400" />
                                  {course.Exam_Room}
                                </span>
                              </>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2.5">
                            <button
                              onClick={() => onOpenCourse(course.Course_ID)}
                              className="text-base font-bold text-slate-900 dark:text-white hover:text-[#005F69] dark:hover:text-teal-300 text-left transition-colors cursor-pointer"
                            >
                              {formatCourseDisplayName(course)}
                            </button>

                            {formatMeta ? (
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-[1.5px] border text-xs font-bold ${formatMeta.tagClass}`}
                              >
                                <span className={`w-[3px] h-3 rounded-[1.5px] shrink-0 ${formatMeta.dotClass}`} />
                                <span>{formatMeta.label}</span>
                              </span>
                            ) : (
                              <button
                                onClick={() => onOpenAddExam(course)}
                                className="text-xs font-medium text-slate-400 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                              >
                                {tr('+ Chọn hình thức thi', '+ Select exam format')}
                              </button>
                            )}
                          </div>

                          <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span>{course.Credits} {tr('TC', 'cr')}</span>
                            {analysis && !analysis.isFullyGraded && analysis.xReqTarget !== null && (
                              <>
                                <span>·</span>
                                <span className={`font-semibold tabular-nums ${analysis.statusColorClass}`}>
                                  {tr('Cần đạt:', 'Need:')}{' '}
                                  {analysis.xReqTarget > 10
                                    ? '> 10.0'
                                    : `${Math.max(0, analysis.xReqTarget).toFixed(2)}/10`}
                                </span>
                              </>
                            )}
                          </div>
                          {course.Final_Exam_Grading_Method && (
                            <div className="text-xs text-slate-600 dark:text-slate-300">
                              {tr('Tính điểm CK:', 'Final grading:')} <span className="font-medium">{course.Final_Exam_Grading_Method}</span>
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <div className="text-xs font-bold tabular-nums mr-1">
                            {countdown.isPast ? (
                              <span className="text-slate-400 dark:text-slate-500">{tr('Đã thi', 'Completed')}</span>
                            ) : (
                              <span
                                className={
                                  isUrgent ? 'text-ueh-orange dark:text-orange-400' : 'text-ueh-teal dark:text-teal-400'
                                }
                              >
                                {lang === 'en'
                                  ? `${countdown.days}d ${String(countdown.hours).padStart(2, '0')}h ${String(countdown.minutes).padStart(2, '0')}m ${String(countdown.seconds).padStart(2, '0')}s`
                                  : `${countdown.days} Ngày ${String(countdown.hours).padStart(2, '0')} Giờ ${String(countdown.minutes).padStart(2, '0')} Phút ${String(countdown.seconds).padStart(2, '0')} Giây`}
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => onAddPlan(todayISO, course.Course_ID)}
                            className="p-1.5 rounded-[1.5px] hover:opacity-80 transition-opacity cursor-pointer"
                            title={tr('Thêm buổi ôn cho môn này', 'Add study session for this course')}
                            aria-label={tr('Thêm buổi ôn cho môn này', 'Add study session for this course')}
                          >
                            <MoodleStudyAddIcon className="w-5 h-5" />
                          </button>

                          <a
                            href={examCalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-[1.5px] hover:opacity-80 transition-opacity cursor-pointer"
                            title={tr('Thêm lịch thi vào Google Calendar', 'Add exam to Google Calendar')}
                            aria-label={tr('Thêm lịch thi vào Google Calendar', 'Add exam to Google Calendar')}
                          >
                            <MoodleCalendarAddIcon className="w-5 h-5" />
                          </a>

                          <div onClick={(e) => e.stopPropagation()}>
                            <FloatingMenu
                              title={tr('Tùy chọn lịch thi', 'Exam options')}
                              ariaLabel={tr('Tùy chọn lịch thi', 'Exam options')}
                              buttonClassName="p-2 rounded-[1.5px] text-slate-500 dark:text-slate-300 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer"
                              menuWidthClass="w-40"
                            >
                              {(close) => (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      close();
                                      onOpenAddExam(course);
                                    }}
                                    className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5 text-[#666666]" />
                                    <span>{tr('Sửa lịch thi', 'Edit exam')}</span>
                                  </button>
                                  <div className="my-1 border-t border-[#EAEAEA] dark:border-slate-800" />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      close();
                                      onDeleteExam(course.Course_ID);
                                    }}
                                    className="w-full text-left px-3 py-1.5 text-ueh-danger flex items-center gap-2 hover:text-[#B91C1C] dark:hover:text-red-300 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>{tr('Xóa lịch thi', 'Delete exam')}</span>
                                  </button>
                                </>
                              )}
                            </FloatingMenu>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : examEditableCourses.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-400 dark:text-slate-500">
            {tr('Chưa có học phần đang học.', 'No active courses yet.')}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-3">{tr('Học phần', 'Course')}</th>
                  <th className="py-2.5 px-2">{tr('Ngày thi', 'Exam date')}</th>
                  <th className="py-2.5 px-2">{tr('Giờ', 'Time')}</th>
                  <th className="py-2.5 px-2">{tr('Phòng', 'Room')}</th>
                  <th className="py-2.5 px-2">{tr('Phút', 'Min')}</th>
                  <th className="py-2.5 px-2">{tr('Hình thức thi', 'Exam format')}</th>
                  <th className="py-2.5 px-2">{tr('Đếm ngược', 'Countdown')}</th>
                  <th className="py-2.5 pl-2 text-right">{tr('Thao tác', 'Actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                {examEditableCourses.map((course) => {
                  const analysis = metrics.courseMap[course.Course_ID]?.analysis;
                  const countdown = getExamCountdown(course.Exam_Date, course.Exam_Time, nowMs);
                  const formatMeta = getExamFormatMeta(course.Exam_Format, course.Exam_Format_Custom, lang);
                  const resUrl = normalizeResourceUrl(course.Resource_Link);
                  const examCalUrl = course.Exam_Date
                    ? buildGoogleCalendarUrl({
                        title: `[${tr('Thi cuối kỳ', 'Final Exam')}] ${formatCourseDisplayName(course)}`,
                        date: course.Exam_Date,
                        startTime: course.Exam_Time || '07:30',
                        durationMinutes: course.Exam_Duration_Min || 90,
                        location: course.Exam_Room || '',
                        details: [
                          course.Course_Code ? `${tr('Mã lớp học phần', 'Course code')}: ${course.Course_Code}` : '',
                          formatMeta ? `${tr('Hình thức thi', 'Exam format')}: ${formatMeta.label}` : '',
                          `${tr('Mục tiêu', 'Target')}: ${fmtScore(course.Target_Score_10, data.settings.Rounding_Rule)}/10`,
                          analysis?.xReqTarget !== null && analysis?.xReqTarget !== undefined
                            ? `${tr('Cần đạt', 'Need')}: ${Math.max(0, analysis.xReqTarget).toFixed(2)}/10`
                            : '',
                          resUrl ? `${tr('Tài liệu', 'Materials')}: ${resUrl}` : '',
                        ]
                          .filter(Boolean)
                          .join('\n'),
                      })
                    : '';

                  const inpCls =
                    'px-2.5 py-1.5 rounded-[1.5px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums text-xs focus:outline-none focus:border-ueh-teal';

                  return (
                    <tr key={course.Course_ID} className="transition-colors">
                      <td className="py-3 pr-3 max-w-[240px]">
                        <button
                          onClick={() => onOpenCourse(course.Course_ID)}
                          className="font-semibold text-slate-900 dark:text-slate-100 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors text-left block truncate w-full cursor-pointer"
                        >
                          {formatCourseDisplayName(course)}
                        </button>
                        <div className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums truncate mt-0.5">
                          {course.Credits} {tr('TC', 'cr')}
                        </div>
                      </td>

                      <td className="py-3 px-2">
                        <input
                          id={`exam-date-${course.Course_ID}`}
                          name={`examDate_${course.Course_ID}`}
                          type="date"
                          value={course.Exam_Date || ''}
                          onChange={(e) =>
                            onUpdateCourseExam(course.Course_ID, {
                              Exam_Date: e.target.value,
                              Exam_Time: course.Exam_Time || (e.target.value ? '07:30' : ''),
                              Exam_Room: course.Exam_Room || '',
                              Exam_Duration_Min: course.Exam_Duration_Min || 90,
                              Exam_Format: course.Exam_Format || '',
                              Exam_Format_Custom: course.Exam_Format_Custom || '',
                            })
                          }
                          aria-label={`${tr('Ngày thi', 'Exam date')} ${course.Course_Name}`}
                          className={inpCls}
                        />
                      </td>

                      <td className="py-3 px-2">
                        <input
                          id={`exam-time-${course.Course_ID}`}
                          name={`examTime_${course.Course_ID}`}
                          type="time"
                          value={course.Exam_Time || ''}
                          onChange={(e) =>
                            onUpdateCourseExam(course.Course_ID, {
                              Exam_Date: course.Exam_Date || '',
                              Exam_Time: e.target.value,
                              Exam_Room: course.Exam_Room || '',
                              Exam_Duration_Min: course.Exam_Duration_Min || 90,
                              Exam_Format: course.Exam_Format || '',
                              Exam_Format_Custom: course.Exam_Format_Custom || '',
                            })
                          }
                          aria-label={`${tr('Giờ thi', 'Exam time')} ${course.Course_Name}`}
                          className={inpCls}
                        />
                      </td>

                      <td className="py-3 px-2">
                        <input
                          id={`exam-room-${course.Course_ID}`}
                          name={`examRoom_${course.Course_ID}`}
                          type="text"
                          autoComplete="off"
                          value={course.Exam_Room || ''}
                          placeholder="B1.302"
                          onChange={(e) =>
                            onUpdateCourseExam(course.Course_ID, {
                              Exam_Date: course.Exam_Date || '',
                              Exam_Time: course.Exam_Time || '',
                              Exam_Room: e.target.value,
                              Exam_Duration_Min: course.Exam_Duration_Min || 90,
                              Exam_Format: course.Exam_Format || '',
                              Exam_Format_Custom: course.Exam_Format_Custom || '',
                            })
                          }
                          aria-label={`${tr('Phòng thi', 'Exam room')} ${course.Course_Name}`}
                          className="w-24 px-2.5 py-1.5 rounded-[1.5px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:border-ueh-teal"
                        />
                      </td>

                      <td className="py-3 px-2">
                        <input
                          id={`exam-duration-${course.Course_ID}`}
                          name={`examDuration_${course.Course_ID}`}
                          type="number"
                          min={15}
                          max={240}
                          step={5}
                          value={course.Exam_Duration_Min || 90}
                          onChange={(e) =>
                            onUpdateCourseExam(course.Course_ID, {
                              Exam_Date: course.Exam_Date || '',
                              Exam_Time: course.Exam_Time || '',
                              Exam_Room: course.Exam_Room || '',
                              Exam_Duration_Min: Math.max(15, Number(e.target.value) || 90),
                              Exam_Format: course.Exam_Format || '',
                              Exam_Format_Custom: course.Exam_Format_Custom || '',
                            })
                          }
                          aria-label={`${tr('Thời lượng thi (phút)', 'Exam duration (minutes)')} ${course.Course_Name}`}
                          className={`w-16 ${inpCls}`}
                        />
                      </td>

                      <td className="py-3 px-2">
                        <div className="flex items-center gap-1.5">
                          {formatMeta && (
                            <span className={`w-[3px] h-4 rounded-[1.5px] shrink-0 ${formatMeta.dotClass}`} />
                          )}
                          <select
                            id={`exam-format-${course.Course_ID}`}
                            name={`examFormat_${course.Course_ID}`}
                            value={course.Exam_Format || ''}
                            onChange={(e) => {
                              const nextFmt = e.target.value as ExamFormatType | '';
                              if (nextFmt === 'Khác') {
                                onUpdateCourseExam(course.Course_ID, {
                                  Exam_Date: course.Exam_Date || '',
                                  Exam_Time: course.Exam_Time || '',
                                  Exam_Room: course.Exam_Room || '',
                                  Exam_Duration_Min: course.Exam_Duration_Min || 90,
                                  Exam_Format: 'Khác',
                                  Exam_Format_Custom: course.Exam_Format_Custom || '',
                                });
                                onOpenAddExam({ ...course, Exam_Format: 'Khác' });
                                return;
                              }
                              onUpdateCourseExam(course.Course_ID, {
                                Exam_Date: course.Exam_Date || '',
                                Exam_Time: course.Exam_Time || '',
                                Exam_Room: course.Exam_Room || '',
                                Exam_Duration_Min: course.Exam_Duration_Min || 90,
                                Exam_Format: nextFmt,
                                Exam_Format_Custom: '',
                              });
                            }}
                            aria-label={`${tr('Hình thức thi', 'Exam format')} ${course.Course_Name}`}
                            className="max-w-[165px] px-2 py-1.5 rounded-[1.5px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:border-ueh-teal"
                          >
                            <option value="">{tr('-- Hình thức --', '-- Format --')}</option>
                            {EXAM_FORMATS.map((fmt) => (
                              <option key={fmt} value={fmt}>
                                {fmt === 'Khác' && course.Exam_Format === 'Khác' && course.Exam_Format_Custom
                                  ? `${tr('Khác:', 'Other:')} ${course.Exam_Format_Custom}`
                                  : localizeExamFormat(fmt, lang)}
                              </option>
                            ))}
                          </select>
                        </div>
                      </td>

                      <td className="py-3 px-2 whitespace-nowrap">
                        {!course.Exam_Date ? (
                          <span className="text-slate-400 dark:text-slate-500">—</span>
                        ) : countdown.isPast ? (
                          <span className="text-slate-500 dark:text-slate-400 font-medium">{tr('Đã thi', 'Completed')}</span>
                        ) : (
                          <span
                            className={`font-bold tabular-nums ${
                              countdown.days <= 3 ? 'text-ueh-orange dark:text-orange-400' : 'text-ueh-teal dark:text-teal-400'
                            }`}
                          >
                            {lang === 'en'
                              ? `${countdown.days}d ${String(countdown.hours).padStart(2, '0')}h ${String(countdown.minutes).padStart(2, '0')}m ${String(countdown.seconds).padStart(2, '0')}s`
                              : `${countdown.days} Ngày ${String(countdown.hours).padStart(2, '0')} Giờ ${String(countdown.minutes).padStart(2, '0')} Phút ${String(countdown.seconds).padStart(2, '0')} Giây`}
                          </span>
                        )}
                      </td>

                      <td className="py-3 pl-2 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onAddPlan(todayISO, course.Course_ID)}
                            className="p-1.5 rounded-[1.5px] hover:opacity-80 transition-opacity cursor-pointer"
                            title={tr('Thêm buổi ôn cho môn này', 'Add study session for this course')}
                            aria-label={tr('Thêm buổi ôn cho môn này', 'Add study session for this course')}
                          >
                            <MoodleStudyAddIcon className="w-5 h-5" />
                          </button>
                          {course.Exam_Date && (
                            <a
                              href={examCalUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 rounded-[1.5px] hover:opacity-80 transition-opacity cursor-pointer"
                              title={tr('Thêm lịch thi vào Google Calendar', 'Add exam to Google Calendar')}
                              aria-label={tr('Thêm lịch thi vào Google Calendar', 'Add exam to Google Calendar')}
                            >
                              <MoodleCalendarAddIcon className="w-5 h-5" />
                            </a>
                          )}
                          <div onClick={(e) => e.stopPropagation()}>
                            <FloatingMenu
                              title={tr('Tùy chọn lịch thi', 'Exam options')}
                              ariaLabel={tr('Tùy chọn lịch thi', 'Exam options')}
                              buttonClassName="p-2 rounded-[1.5px] text-slate-500 dark:text-slate-300 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer"
                              menuWidthClass="w-44"
                            >
                              {(close) => (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      close();
                                      onOpenAddExam(course);
                                    }}
                                    className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5 text-[#666666]" />
                                    <span>{tr('Chỉnh sửa chi tiết', 'Edit details')}</span>
                                  </button>
                                  {course.Exam_Date && (
                                    <>
                                      <div className="my-1 border-t border-[#EAEAEA] dark:border-slate-800" />
                                      <button
                                        type="button"
                                        onClick={() => {
                                          close();
                                          onDeleteExam(course.Course_ID);
                                        }}
                                        className="w-full text-left px-3 py-1.5 text-ueh-danger flex items-center gap-2 hover:text-[#B91C1C] dark:hover:text-red-300 transition-colors cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        <span>{tr('Xóa lịch thi', 'Delete exam')}</span>
                                      </button>
                                    </>
                                  )}
                                </>
                              )}
                            </FloatingMenu>
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        </div>
      </section>
    </div>
  );
}
