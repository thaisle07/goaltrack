import {
  AcademicMetrics,
  Course,
  CourseAnalysis,
  CourseStatusCode,
  ExamFormatType,
  GradeGroup,
  GradeGroupStat,
  GradeItem,
  PortalData,
  ProgressWeightMode,
  ScaleTier,
} from '../types/academic';
import type { AppLanguage } from './i18n';

export const EXAM_FORMATS: ExamFormatType[] = [
  'Trắc nghiệm',
  'Tự luận',
  'Trắc nghiệm & Tự luận',
  'Thi tại phòng máy tính',
  'Tiểu luận thuyết trình',
  'Tiểu luận không thuyết trình',
  'Khác',
];

export const FINAL_EXAM_GRADING_PRESETS: string[] = [
  'Đề đóng · Điểm tổng kết = QT + CK',
  'Đề mở (mang tài liệu/A4) · Điểm tổng kết = QT + CK',
  'Thực hành trên máy tính · Chấm trực tiếp bài làm',
  'Nộp tiểu luận + Thuyết trình hội đồng',
  'Nộp tiểu luận cuối kỳ (không thuyết trình)',
];

export interface ExamFormatMeta {
  format: ExamFormatType;
  label: string;
  dotColorHex: string;
  dotClass: string;
  tagClass: string;
  calendarTagClass: string;
}

export function localizeExamFormat(format?: ExamFormatType | '', lang: AppLanguage = 'vi'): string {
  if (!format) return '';
  if (lang !== 'en') return format;
  switch (format) {
    case 'Trắc nghiệm':
      return 'Multiple Choice';
    case 'Tự luận':
      return 'Essay';
    case 'Trắc nghiệm & Tự luận':
      return 'MCQ & Essay';
    case 'Thi tại phòng máy tính':
      return 'Computer Lab Exam';
    case 'Tiểu luận thuyết trình':
      return 'Essay & Presentation';
    case 'Tiểu luận không thuyết trình':
      return 'Essay (No Presentation)';
    case 'Khác':
      return 'Other';
    default:
      return format;
  }
}

export function localizeFinalGradingPreset(preset: string, lang: AppLanguage = 'vi'): string {
  if (lang !== 'en') return preset;
  const map: Record<string, string> = {
    'Đề đóng · Điểm tổng kết = QT + CK': 'Closed book · Final Grade = Progress + Final Exam',
    'Đề mở (mang tài liệu/A4) · Điểm tổng kết = QT + CK': 'Open book (notes/A4 allowed) · Final Grade = Progress + Final Exam',
    'Thực hành trên máy tính · Chấm trực tiếp bài làm': 'Computer lab · Graded directly on practical work',
    'Nộp tiểu luận + Thuyết trình hội đồng': 'Submit final essay + Committee presentation',
    'Nộp tiểu luận cuối kỳ (không thuyết trình)': 'Submit final essay (no presentation)',
  };
  return map[preset] || preset;
}

export function localizeLecturerTag(tag: string, lang: AppLanguage = 'vi'): string {
  if (lang !== 'en') return tag;
  const map: Record<string, string> = {
    'Điểm danh gắt': 'Strict attendance',
    'Cộng điểm phát biểu': 'Participation bonus',
    'Chấm tiểu luận chặt': 'Strict essay grading',
    'Đề mở': 'Open-book exam',
    'Dạy dễ hiểu': 'Clear lectures',
    'Dễ đạt A': 'Easy to get A',
    'Đề thực tế': 'Practical exam',
    'Chấm SQL kỹ': 'Strict SQL grading',
    'Học nhóm nhiều': 'Heavy group work',
  };
  return map[tag.trim()] || tag;
}

export function localizeGradeCategory(cat: string, lang: AppLanguage = 'vi'): string {
  if (lang !== 'en') return cat;
  const map: Record<string, string> = {
    'Chuyên cần': 'Attendance',
    'Cá nhân': 'Individual',
    'Nhóm': 'Group work',
    'Thuyết trình': 'Presentation',
    'Giữa kỳ': 'Midterm',
    'Tiểu luận': 'Essay',
    'Khác': 'Other',
  };
  return map[cat] || cat;
}

export function localizeStudyPlanType(planType: string, lang: AppLanguage = 'vi'): string {
  if (lang !== 'en') return planType;
  const map: Record<string, string> = {
    'Ôn thi': 'Exam review',
    'Luyện đề': 'Practice tests',
    'Làm bài': 'Assignments / Essay',
    'Tổng hợp': 'Summary review',
  };
  return map[planType] || planType;
}

export function localizeScaleTierLabel(label: string, lang: AppLanguage = 'vi'): string {
  if (lang !== 'en') return label;
  const map: Record<string, string> = {
    'Xuất sắc': 'Excellent',
    'Xuất sắc / Giỏi': 'Excellent / Very Good',
    'Giỏi': 'Very Good',
    'Khá': 'Good',
    'Trung bình khá': 'High Average',
    'Trung bình': 'Average',
    'Đạt (Cận dưới)': 'Pass (Minimum)',
    'Không đạt': 'Fail',
    'Chưa có điểm': 'No grade yet',
  };
  return map[label] || label;
}

export function localizeSemesterStatus(status?: string, lang: AppLanguage = 'vi'): string {
  if (!status) return '';
  if (lang === 'en') return status;
  const map: Record<string, string> = {
    Active: 'Đang học',
    Completed: 'Đã hoàn thành',
    Planned: 'Dự kiến',
    Archived: 'Lưu trữ',
  };
  return map[status] || status;
}

export function getExamFormatMeta(
  format?: ExamFormatType | '',
  customText?: string,
  lang: AppLanguage = 'vi'
): ExamFormatMeta | null {
  if (!format) return null;
  const custom = (customText || '').trim();
  const label =
    format === 'Khác'
      ? custom || localizeExamFormat('Khác', lang)
      : localizeExamFormat(format, lang);

  switch (format) {
    case 'Trắc nghiệm':
      return {
        format,
        label,
        dotColorHex: '#2563EB',
        dotClass: 'bg-blue-600 dark:bg-blue-500',
        tagClass:
          'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/75 dark:text-blue-300 dark:border-blue-800',
        calendarTagClass: 'bg-white text-blue-700 border-blue-200',
      };
    case 'Tự luận':
      return {
        format,
        label,
        dotColorHex: '#7C3AED',
        dotClass: 'bg-violet-600 dark:bg-violet-500',
        tagClass:
          'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/75 dark:text-violet-300 dark:border-violet-800',
        calendarTagClass: 'bg-white text-violet-700 border-violet-200',
      };
    case 'Trắc nghiệm & Tự luận':
      return {
        format,
        label,
        dotColorHex: '#0D9488',
        dotClass: 'bg-teal-600 dark:bg-teal-400',
        tagClass:
          'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/75 dark:text-teal-300 dark:border-teal-800',
        calendarTagClass: 'bg-white text-teal-800 border-teal-200',
      };
    case 'Thi tại phòng máy tính':
      return {
        format,
        label,
        dotColorHex: '#16A34A',
        dotClass: 'bg-green-600 dark:bg-green-500',
        tagClass:
          'bg-green-50 text-green-700 border-green-200 dark:bg-green-950/75 dark:text-green-300 dark:border-green-800',
        calendarTagClass: 'bg-white text-green-700 border-green-200',
      };
    case 'Tiểu luận thuyết trình':
      return {
        format,
        label,
        dotColorHex: '#EA580C',
        dotClass: 'bg-orange-600 dark:bg-orange-500',
        tagClass:
          'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/75 dark:text-orange-300 dark:border-orange-800',
        calendarTagClass: 'bg-white text-orange-700 border-orange-200',
      };
    case 'Tiểu luận không thuyết trình':
      return {
        format,
        label,
        dotColorHex: '#E11D48',
        dotClass: 'bg-rose-600 dark:bg-rose-500',
        tagClass:
          'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/75 dark:text-rose-300 dark:border-rose-800',
        calendarTagClass: 'bg-white text-rose-700 border-rose-200',
      };
    case 'Khác':
    default:
      return {
        format: 'Khác',
        label,
        dotColorHex: '#CA8A04',
        dotClass: 'bg-yellow-500 dark:bg-yellow-400',
        tagClass:
          'bg-yellow-50 text-yellow-800 border-yellow-300 dark:bg-yellow-950/70 dark:text-yellow-300 dark:border-yellow-700',
        calendarTagClass: 'bg-white text-yellow-800 border-yellow-300',
      };
  }
}

export const QUICK_TAGS = [
  'Điểm danh gắt',
  'Cộng điểm phát biểu',
  'Chấm tiểu luận chặt',
  'Đề mở',
  'Dạy dễ hiểu',
  'Dễ đạt A',
  'Đề thực tế',
  'Chấm SQL kỹ',
  'Học nhóm nhiều',
];

// Quy định đánh giá kết quả học tập hiện hành của UEH
export const DEFAULT_UEH_SCALE: ScaleTier[] = [
  { min10: 9.0, max10: 10.0, letter: 'A+', gpa4: 4.0, label: 'Xuất sắc', passed: true },
  { min10: 8.5, max10: 8.9, letter: 'A', gpa4: 4.0, label: 'Xuất sắc / Giỏi', passed: true },
  { min10: 8.0, max10: 8.4, letter: 'B+', gpa4: 3.5, label: 'Giỏi', passed: true },
  { min10: 7.0, max10: 7.9, letter: 'B', gpa4: 3.0, label: 'Khá', passed: true },
  { min10: 6.5, max10: 6.9, letter: 'C+', gpa4: 2.5, label: 'Trung bình khá', passed: true },
  { min10: 5.5, max10: 6.4, letter: 'C', gpa4: 2.0, label: 'Trung bình', passed: true },
  { min10: 5.0, max10: 5.4, letter: 'D+', gpa4: 1.5, label: 'Đạt (Cận dưới)', passed: true },
  { min10: 4.0, max10: 4.9, letter: 'D', gpa4: 1.0, label: 'Không đạt', passed: false },
  { min10: 3.0, max10: 3.9, letter: 'F+', gpa4: 0.5, label: 'Không đạt', passed: false },
  { min10: 0.0, max10: 2.9, letter: 'F', gpa4: 0.0, label: 'Không đạt', passed: false },
];

export function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

export function normalizeResourceUrl(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function formatCourseDisplayName(
  course?: Pick<Course, 'Course_Code' | 'Course_Name'> | null
): string {
  if (!course) return '';
  const name = (course.Course_Name || '').trim();
  const code = (course.Course_Code || '').trim();
  if (!code) return name;
  if (name.toLowerCase().startsWith(`${code.toLowerCase()} - `)) {
    return name;
  }
  return name ? `${code} - ${name}` : code;
}

export function addMinutesToTime(timeStr: string, minutesToAdd: number): string {
  const [hRaw, mRaw] = (timeStr || '07:30').split(':').map((n) => parseInt(n, 10));
  const total = ((Number.isNaN(hRaw) ? 7 : hRaw) * 60 + (Number.isNaN(mRaw) ? 30 : mRaw) + minutesToAdd) % (24 * 60);
  const hh = String(Math.floor(total / 60)).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function buildGoogleCalendarUrl(opts: {
  title: string;
  date: string;
  startTime?: string;
  endTime?: string;
  durationMinutes?: number;
  location?: string;
  details?: string;
}): string {
  const cleanDate = (opts.date || '').replace(/-/g, '');
  if (!/^\d{8}$/.test(cleanDate)) {
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE';
  }
  const start = (opts.startTime || '08:00').slice(0, 5);
  const end =
    opts.endTime && opts.endTime.trim()
      ? opts.endTime.slice(0, 5)
      : addMinutesToTime(start, opts.durationMinutes || 90);

  const fmtTime = (t: string) => `${t.replace(':', '')}00`;
  const startStamp = `${cleanDate}T${fmtTime(start)}`;

  // Handle overnight edge case safely
  let endDateStr = cleanDate;
  if (end <= start) {
    const dt = new Date(`${opts.date}T00:00:00`);
    dt.setDate(dt.getDate() + 1);
    endDateStr = dt.toISOString().slice(0, 10).replace(/-/g, '');
  }
  const endStamp = `${endDateStr}T${fmtTime(end)}`;

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: opts.title,
    dates: `${startStamp}/${endStamp}`,
    ctz: 'Asia/Ho_Chi_Minh',
  });
  if (opts.location?.trim()) params.set('location', opts.location.trim());
  if (opts.details?.trim()) params.set('details', opts.details.trim());
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export interface ExamCountdown {
  valid: boolean;
  isPast: boolean;
  targetMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export function getExamCountdown(
  examDate?: string,
  examTime?: string,
  nowMs: number = Date.now()
): ExamCountdown {
  if (!examDate) {
    return { valid: false, isPast: false, targetMs: 0, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const timePart = examTime && /^\d{2}:\d{2}$/.test(examTime.trim()) ? examTime.trim() : '07:30';
  const targetMs = new Date(`${examDate}T${timePart}:00`).getTime();
  if (Number.isNaN(targetMs)) {
    return { valid: false, isPast: false, targetMs: 0, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const diff = targetMs - nowMs;
  if (diff <= 0) {
    return { valid: true, isPast: true, targetMs, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { valid: true, isPast: false, targetMs, days, hours, minutes, seconds };
}

export function roundUEH(val: number | null | undefined, roundingEnabled: boolean): number | null {
  if (val === null || val === undefined || Number.isNaN(val)) return null;
  if (roundingEnabled) {
    return Math.round((val + Number.EPSILON) * 10) / 10;
  }
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

export function fmtScore(val: number | null | undefined, roundingEnabled: boolean, forceDecimals?: number): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const dec = forceDecimals !== undefined ? forceDecimals : roundingEnabled ? 1 : 2;
  return val.toFixed(dec);
}

export function convertScore10(
  score10: number | null | undefined,
  scaleTable: ScaleTier[],
  lang: AppLanguage = 'vi'
) {
  if (score10 === null || score10 === undefined || Number.isNaN(score10)) {
    return {
      min10: 0,
      max10: 0,
      letter: '—',
      gpa4: null as number | null,
      label: lang === 'en' ? 'No grade yet' : 'Chưa có điểm',
      passed: null as boolean | null,
    };
  }
  const roundedForLookup = Math.round((score10 + Number.EPSILON) * 10) / 10;
  const sorted = [...scaleTable].sort((a, b) => b.min10 - a.min10);
  for (const tier of sorted) {
    if (roundedForLookup >= tier.min10) {
      return { ...tier, label: localizeScaleTierLabel(tier.label, lang) };
    }
  }
  const fallback = sorted[sorted.length - 1] || DEFAULT_UEH_SCALE[DEFAULT_UEH_SCALE.length - 1];
  return { ...fallback, label: localizeScaleTierLabel(fallback.label, lang) };
}

// Xếp loại học lực UEH theo Thang điểm 4
export function classifyAcademicRankUEH(
  gpa4: number | null | undefined,
  lang: AppLanguage = 'vi'
): { label: string; colorClass: string } {
  if (gpa4 === null || gpa4 === undefined || Number.isNaN(gpa4)) {
    return { label: lang === 'en' ? 'Unranked' : 'Chưa xếp loại', colorClass: 'text-slate-500 dark:text-slate-400' };
  }
  if (gpa4 >= 3.6) return { label: lang === 'en' ? 'Excellent' : 'Xuất sắc', colorClass: 'text-ueh-mint dark:text-teal-400' };
  if (gpa4 >= 3.2) return { label: lang === 'en' ? 'Very Good' : 'Giỏi', colorClass: 'text-ueh-teal dark:text-teal-300' };
  if (gpa4 >= 2.5) return { label: lang === 'en' ? 'Good' : 'Khá', colorClass: 'text-ueh-info dark:text-sky-400' };
  if (gpa4 >= 2.0) return { label: lang === 'en' ? 'Average' : 'Trung bình', colorClass: 'text-amber-600 dark:text-amber-400' };
  if (gpa4 >= 1.0) return { label: lang === 'en' ? 'Weak' : 'Yếu', colorClass: 'text-ueh-orange dark:text-orange-400' };
  return { label: lang === 'en' ? 'Poor' : 'Kém', colorClass: 'text-ueh-danger dark:text-red-400' };
}

// Thang 5 sao độ dễ giảng viên: 1 Khó -> 2 Hơi khó -> 3 Bình thường -> 4 Hơi dễ -> 5 Dễ
export function getLecturerEaseMeta(rating: number, lang: AppLanguage = 'vi'): {
  rating: number;
  label: string;
  colorClass: string;
  badgeBgClass: string;
} {
  const r = Math.min(5, Math.max(1, Math.round(Number(rating) || 3)));
  switch (r) {
    case 1:
      return { rating: 1, label: lang === 'en' ? 'Hard' : 'Khó', colorClass: 'text-ueh-danger dark:text-red-400', badgeBgClass: 'bg-red-50 dark:bg-red-950/50 text-ueh-danger dark:text-red-400' };
    case 2:
      return { rating: 2, label: lang === 'en' ? 'Moderately Hard' : 'Hơi khó', colorClass: 'text-ueh-orange dark:text-orange-400', badgeBgClass: 'bg-orange-50 dark:bg-orange-950/50 text-ueh-orange dark:text-orange-400' };
    case 3:
      return { rating: 3, label: lang === 'en' ? 'Average' : 'Bình thường', colorClass: 'text-ueh-info dark:text-sky-400', badgeBgClass: 'bg-sky-50 dark:bg-sky-950/50 text-ueh-info dark:text-sky-400' };
    case 4:
      return { rating: 4, label: lang === 'en' ? 'Moderately Easy' : 'Hơi dễ', colorClass: 'text-ueh-teal dark:text-teal-300', badgeBgClass: 'bg-ueh-mint-soft dark:bg-teal-950/50 text-ueh-teal dark:text-teal-300' };
    default:
      return { rating: 5, label: lang === 'en' ? 'Easy' : 'Dễ', colorClass: 'text-ueh-mint dark:text-emerald-400', badgeBgClass: 'bg-emerald-50 dark:bg-emerald-950/50 text-ueh-mint dark:text-emerald-400' };
  }
}

export function approx4From10(s10: number): number {
  if (Number.isNaN(s10)) return 3.5;
  if (s10 >= 8.5) return 4.0;
  if (s10 >= 8.0) return 3.5;
  if (s10 >= 7.0) return 3.0;
  if (s10 >= 6.5) return 2.5;
  if (s10 >= 5.5) return 2.0;
  if (s10 >= 5.0) return 1.5;
  if (s10 >= 4.0) return 1.0;
  if (s10 >= 3.0) return 0.5;
  return 0.0;
}

export function approx10From4(s4: number): number {
  if (Number.isNaN(s4)) return 8.0;
  if (s4 >= 3.8) return 9.0;
  if (s4 >= 3.6) return 8.5;
  if (s4 >= 3.2) return 8.0;
  if (s4 >= 2.5) return 7.0;
  if (s4 >= 2.0) return 6.0;
  return 5.0;
}

export function resolveProgressWeightMode(course: Course): ProgressWeightMode {
  if (course.Progress_Weight_Mode) return course.Progress_Weight_Mode;
  return course.Progress_Equal_Mode ? 'equal' : 'inner_pct';
}

export function analyzeCourse(
  course: Course,
  allGradeItems: GradeItem[],
  scaleTable: ScaleTier[],
  roundingEnabled: boolean,
  sandboxOverrides?: Record<string, number | null>,
  allGradeGroups: GradeGroup[] = [],
  lang: AppLanguage = 'vi'
): CourseAnalysis {
  const items = allGradeItems.filter((it) => it.Course_ID === course.Course_ID);
  const courseGroups = allGradeGroups.filter((g) => g.Course_ID === course.Course_ID);
  const groupIdSet = new Set(courseGroups.map((g) => g.Group_ID));
  const standaloneItems = items.filter((it) => !it.Group_ID || !groupIdSet.has(it.Group_ID));

  const pw = Number(course.Progress_Weight) || 0;
  const fw = Number(course.Final_Weight) || 0;
  const wQT = pw / 100;
  const wCK = fw / 100;
  const target = Number(course.Target_Score_10) || 8.0;

  const getItemScore = (item: GradeItem): number | null => {
    if (sandboxOverrides && Object.prototype.hasOwnProperty.call(sandboxOverrides, item.Item_ID)) {
      return sandboxOverrides[item.Item_ID];
    }
    return item.Score === null || item.Score === undefined ? null : Number(item.Score);
  };

  const finalScore: number | null =
    sandboxOverrides && Object.prototype.hasOwnProperty.call(sandboxOverrides, '__FINAL__')
      ? sandboxOverrides.__FINAL__
      : course.Final_Exam_Score === null || course.Final_Exam_Score === undefined
      ? null
      : Number(course.Final_Exam_Score);

  const weightMode = resolveProgressWeightMode(course);
  const expectedWeightSum = weightMode === 'course_pct' ? pw : 100;
  const topLevelWeightSum =
    courseGroups.reduce((sum, g) => sum + (Number(g.Group_Weight) || 0), 0) +
    standaloneItems.reduce((sum, it) => sum + (Number(it.Sub_Weight) || 0), 0);
  const totalTopUnits = courseGroups.length + standaloneItems.length;
  const useEqualTop = weightMode === 'equal' || totalTopUnits === 0;

  let sCurr = 0;
  let wGraded = 0;
  let wRemain = 0;
  let qtWeightedSum = 0;
  let qtGradedRatio = 0;
  let qtAllGraded = items.length > 0 || courseGroups.length > 0;
  let gradedItemCount = 0;

  const itemEffectiveCoursePct: Record<string, number> = {};
  const groupStats: GradeGroupStat[] = [];

  // Standalone top-level items
  standaloneItems.forEach((it) => {
    const subRatio = useEqualTop
      ? totalTopUnits > 0
        ? 1 / totalTopUnits
        : 0
      : topLevelWeightSum > 0
      ? (Number(it.Sub_Weight) || 0) / topLevelWeightSum
      : 0;
    const effWeight = wQT * subRatio;
    itemEffectiveCoursePct[it.Item_ID] = effWeight * 100;

    const sc = getItemScore(it);
    if (sc !== null && !Number.isNaN(sc)) {
      sCurr += sc * effWeight;
      wGraded += effWeight;
      qtWeightedSum += sc * subRatio;
      qtGradedRatio += subRatio;
      gradedItemCount++;
    } else {
      wRemain += effWeight;
      qtAllGraded = false;
    }
  });

  // 2-tier grouped items
  courseGroups.forEach((group) => {
    const children = items.filter((it) => it.Group_ID === group.Group_ID);
    const groupRatioInQT = useEqualTop
      ? totalTopUnits > 0
        ? 1 / totalTopUnits
        : 0
      : topLevelWeightSum > 0
      ? (Number(group.Group_Weight) || 0) / topLevelWeightSum
      : 0;

    const childWeightSum = children.reduce((sum, it) => sum + (Number(it.Sub_Weight) || 0), 0);
    const childEqual = Boolean(group.Equal_Sub_Mode) || childWeightSum <= 0;

    let grpWeightedSum = 0;
    let grpGradedRatio = 0;
    let grpGradedCount = 0;

    if (children.length === 0) {
      wRemain += wQT * groupRatioInQT;
      qtAllGraded = false;
    } else {
      children.forEach((it) => {
        const childRatio = childEqual
          ? 1 / children.length
          : (Number(it.Sub_Weight) || 0) / childWeightSum;
        const subRatio = groupRatioInQT * childRatio;
        const effWeight = wQT * subRatio;
        itemEffectiveCoursePct[it.Item_ID] = effWeight * 100;

        const sc = getItemScore(it);
        if (sc !== null && !Number.isNaN(sc)) {
          sCurr += sc * effWeight;
          wGraded += effWeight;
          qtWeightedSum += sc * subRatio;
          qtGradedRatio += subRatio;
          grpWeightedSum += sc * childRatio;
          grpGradedRatio += childRatio;
          grpGradedCount++;
          gradedItemCount++;
        } else {
          wRemain += effWeight;
          qtAllGraded = false;
        }
      });
    }

    groupStats.push({
      group,
      items: children,
      avg:
        grpGradedRatio > 0
          ? Math.round((grpWeightedSum / grpGradedRatio + Number.EPSILON) * 100) / 100
          : null,
      gradedCount: grpGradedCount,
      totalCount: children.length,
      childWeightSum,
      effectiveCoursePct: wQT * groupRatioInQT * 100,
    });
  });

  if (totalTopUnits === 0 && wQT > 0) {
    wRemain += wQT;
    qtAllGraded = false;
  }

  const qtAvg = qtGradedRatio > 0 ? qtWeightedSum / qtGradedRatio : null;

  if (finalScore !== null && !Number.isNaN(finalScore)) {
    sCurr += finalScore * wCK;
    wGraded += wCK;
  } else {
    wRemain += wCK;
  }

  const isFullyGraded = wRemain < 0.0001;
  const maxScoreRaw = sCurr + 10.0 * wRemain;
  const maxScore = roundUEH(Math.min(10, maxScoreRaw), roundingEnabled) ?? 10;

  // Quy chế UEH: Vắng hoặc 0 điểm quá trình hoặc điểm kết thúc học phần chỉ tính tối đa 4.9
  const zeroProgressViolation = qtAllGraded && qtAvg !== null && qtAvg <= 0;
  const zeroFinalViolation = finalScore !== null && finalScore <= 0;
  const uehZeroCapTriggered = zeroProgressViolation || zeroFinalViolation;

  let finalTotal10: number | null = null;
  if (isFullyGraded) {
    const raw = uehZeroCapTriggered ? Math.min(sCurr, 4.9) : sCurr;
    finalTotal10 = roundUEH(raw, roundingEnabled);
  }

  let currentAvg10 = wGraded > 0 ? sCurr / wGraded : null;
  if (currentAvg10 !== null && uehZeroCapTriggered) {
    currentAvg10 = Math.min(currentAvg10, 4.9);
  }

  const displayScore10 = isFullyGraded
    ? finalTotal10
    : currentAvg10 !== null
    ? roundUEH(currentAvg10, roundingEnabled)
    : null;

  const converted = convertScore10(displayScore10, scaleTable, lang);

  const calcReq = (goal10: number): number | null => {
    if (wRemain < 0.0001) return null;
    if (uehZeroCapTriggered && goal10 > 4.9) return 99;
    return (goal10 - sCurr) / wRemain;
  };

  const calcFinalOnlyReq = (goal10: number): number | null => {
    if (finalScore !== null || wCK <= 0) return null;
    if (zeroProgressViolation && goal10 > 4.9) return 99;
    const estQT = qtAvg !== null ? qtAvg : 7.5;
    const projectedQT = qtAllGraded ? qtWeightedSum : qtWeightedSum + (1 - qtGradedRatio) * estQT;
    return (goal10 - projectedQT * wQT) / wCK;
  };

  const xReqTarget = calcReq(target);
  const xReqPass = calcReq(5.0);
  const xReqBPlus = calcReq(8.0);
  const xReqA = calcReq(8.5);

  let statusCode: CourseStatusCode = 'safe';
  let statusLabel = lang === 'en' ? 'On track' : 'An toàn';
  let statusColorClass = 'text-ueh-mint dark:text-teal-400';
  let adviceText = '';

  if (isFullyGraded) {
    if (converted.passed) {
      statusCode = 'completed_pass';
      statusLabel =
        (finalTotal10 ?? 0) >= target
          ? lang === 'en'
            ? 'Goal achieved'
            : 'Đạt mục tiêu'
          : lang === 'en'
          ? 'Completed'
          : 'Hoàn thành';
      statusColorClass = 'text-ueh-mint dark:text-teal-400';
      adviceText =
        (finalTotal10 ?? 0) >= target
          ? lang === 'en'
            ? `Final ${fmtScore(finalTotal10, roundingEnabled)} (${converted.letter} · ${converted.gpa4?.toFixed(1)}) — target ${fmtScore(target, roundingEnabled)} achieved.`
            : `Chốt ${fmtScore(finalTotal10, roundingEnabled)} (${converted.letter} · ${converted.gpa4?.toFixed(1)}) — đạt mục tiêu ${fmtScore(target, roundingEnabled)}.`
          : lang === 'en'
          ? `Final ${fmtScore(finalTotal10, roundingEnabled)} (${converted.letter} · ${converted.gpa4?.toFixed(1)}). You can retake for grade improvement to raise your CPA.`
          : `Chốt ${fmtScore(finalTotal10, roundingEnabled)} (${converted.letter} · ${converted.gpa4?.toFixed(1)}). Có thể học cải thiện nếu muốn nâng CPA.`;
    } else {
      statusCode = 'completed_fail';
      statusLabel = lang === 'en' ? 'Failed' : 'Không đạt';
      statusColorClass = 'text-ueh-danger dark:text-red-400';
      adviceText = uehZeroCapTriggered
        ? lang === 'en'
          ? `Capped at 4.9 (${converted.letter}) due to a 0 score component — retake required.`
          : `Khóa trần 4.9 (${converted.letter}) do có cột điểm 0 — cần đăng ký học lại.`
        : lang === 'en'
        ? `Final score ${fmtScore(finalTotal10, roundingEnabled)} (< 5.0) — retake required.`
        : `Tổng kết ${fmtScore(finalTotal10, roundingEnabled)} (< 5.0) — cần đăng ký học lại.`;
    }
  } else if (uehZeroCapTriggered && target > 4.9) {
    statusCode = 'impossible';
    statusLabel = lang === 'en' ? 'Capped at 4.9' : 'Khóa trần 4.9';
    statusColorClass = 'text-ueh-danger dark:text-red-400';
    adviceText =
      lang === 'en'
        ? 'A 0 score in Progress or Final caps the course grade at 4.9 (Fail).'
        : 'Có điểm 0 ở Quá trình hoặc Cuối kỳ nên điểm môn tối đa 4.9 (Không đạt).';
  } else if (xReqTarget !== null && xReqTarget > 10.0) {
    statusCode = 'impossible';
    statusLabel = lang === 'en' ? 'Unreachable' : 'Không thể đạt';
    statusColorClass = 'text-ueh-danger dark:text-red-400';
    const nearestTier = convertScore10(maxScore, scaleTable, lang);
    adviceText =
      lang === 'en'
        ? `Current max possible is ${fmtScore(maxScore, roundingEnabled)}. Consider lowering target to ${nearestTier.letter} (${nearestTier.min10.toFixed(1)}).`
        : `Trần tối đa hiện tại ${fmtScore(maxScore, roundingEnabled)}. Nên hạ mục tiêu về ${nearestTier.letter} (${nearestTier.min10.toFixed(1)}).`;
  } else if (xReqTarget !== null && xReqTarget > 8.5) {
    statusCode = 'pressure';
    statusLabel = lang === 'en' ? 'High pressure' : 'Áp lực cao';
    statusColorClass = 'text-ueh-orange dark:text-orange-400';
    adviceText =
      lang === 'en'
        ? `Need ${xReqTarget.toFixed(2)}/10 on remaining weight — protect progress grades and focus on finals.`
        : `Cần ${xReqTarget.toFixed(2)}/10 cho phần còn lại — ưu tiên giữ điểm quá trình và ôn trọng tâm cuối kỳ.`;
  } else if (xReqTarget !== null && xReqTarget > 6.5) {
    statusCode = 'focus';
    statusLabel = lang === 'en' ? 'Needs focus' : 'Cần tập trung';
    statusColorClass = 'text-ueh-info dark:text-sky-400';
    adviceText =
      lang === 'en'
        ? `Need at least ${Math.max(0, xReqTarget).toFixed(2)} across remaining components.`
        : `Cần tối thiểu ${Math.max(0, xReqTarget).toFixed(2)} điểm ở các phần còn lại.`;
  } else {
    statusCode = 'safe';
    statusLabel = lang === 'en' ? 'On track' : 'An toàn';
    statusColorClass = 'text-ueh-mint dark:text-teal-400';
    adviceText =
      lang === 'en'
        ? `Maintain at least ${Math.max(0, xReqTarget ?? 0).toFixed(2)} on remaining work to reach ${fmtScore(target, roundingEnabled)}.`
        : `Chỉ cần giữ tối thiểu ${Math.max(0, xReqTarget ?? 0).toFixed(2)} điểm còn lại để đạt ${fmtScore(target, roundingEnabled)}.`;
  }

  const uehWarnings: string[] = [];
  if (pw > 70) {
    uehWarnings.push(
      lang === 'en'
        ? 'Per UEH rules, Progress weight must not exceed 70% of the course grade.'
        : 'Theo quy chế, tỷ trọng Điểm quá trình không vượt quá 70% điểm học phần.'
    );
  }
  if (course.Credits >= 2 && items.length + (fw > 0 ? 1 : 0) < 2) {
    uehWarnings.push(
      lang === 'en'
        ? 'Courses with 2 or more credits require at least 2 grade components.'
        : 'Học phần từ 2 tín chỉ trở lên đánh giá tối thiểu 2 điểm thành phần.'
    );
  }
  if (weightMode !== 'equal' && totalTopUnits > 0 && Math.abs(topLevelWeightSum - expectedWeightSum) > 0.1) {
    uehWarnings.push(
      lang === 'en'
        ? `Progress component weights currently sum to ${topLevelWeightSum.toFixed(1)}% (should equal ${expectedWeightSum.toFixed(0)}%).`
        : `Tổng tỷ trọng Quá trình hiện là ${topLevelWeightSum.toFixed(1)}% (cần bằng ${expectedWeightSum.toFixed(0)}%).`
    );
  }
  groupStats.forEach((gs) => {
    if (!gs.group.Equal_Sub_Mode && gs.items.length > 0 && Math.abs(gs.childWeightSum - 100) > 0.1) {
      uehWarnings.push(
        lang === 'en'
          ? `Group "${gs.group.Group_Name}" child weights sum to ${gs.childWeightSum.toFixed(1)}% (should equal 100% or enable Equal Split).`
          : `Nhóm "${gs.group.Group_Name}" có tổng trọng số con là ${gs.childWeightSum.toFixed(1)}% (nên bằng 100% hoặc bật Chia đều).`
      );
    }
  });

  return {
    items,
    groups: groupStats,
    standaloneItems,
    itemEffectiveCoursePct,
    weightMode,
    topLevelWeightSum,
    expectedWeightSum,
    totalComponents: items.length + 1,
    gradedComponents: gradedItemCount + (finalScore !== null ? 1 : 0),
    qtAvg: qtAvg !== null ? Math.round((qtAvg + Number.EPSILON) * 100) / 100 : null,
    finalScore,
    sCurr,
    wGraded,
    wRemain,
    maxScore: uehZeroCapTriggered ? Math.min(maxScore, 4.9) : maxScore,
    isFullyGraded,
    finalTotal10,
    displayScore10,
    converted,
    xReqTarget,
    xReqPass,
    xReqBPlus,
    xReqA,
    finalOnlyTarget: calcFinalOnlyReq(target),
    uehZeroCapTriggered,
    uehWarnings,
    statusCode,
    statusLabel,
    statusColorClass,
    adviceText,
  };
}

export function computeAcademicMetrics(data: PortalData, lang: AppLanguage = 'vi'): AcademicMetrics {
  const courseMap: Record<string, { course: Course; analysis: CourseAnalysis }> = {};
  const gradeGroups = data.gradeGroups || [];
  data.courses.forEach((c) => {
    courseMap[c.Course_ID] = {
      course: c,
      analysis: analyzeCourse(c, data.gradeItems, data.scaleTable, data.settings.Rounding_Rule, undefined, gradeGroups, lang),
    };
  });

  // Retake Tracking: lấy điểm cao hơn vào CPA, tránh cộng trùng tín chỉ
  const supersededIds = new Set<string>();
  data.courses.forEach((c) => {
    if (c.Retake_Of_ID && courseMap[c.Retake_Of_ID]) {
      const oldA = courseMap[c.Retake_Of_ID].analysis;
      const newA = courseMap[c.Course_ID].analysis;
      if (newA.isFullyGraded && oldA.isFullyGraded) {
        if ((newA.finalTotal10 ?? 0) >= (oldA.finalTotal10 ?? 0)) {
          supersededIds.add(c.Retake_Of_ID);
        } else {
          supersededIds.add(c.Course_ID);
        }
      }
    }
  });

  let cpaSum10 = 0;
  let cpaSum4 = 0;
  let cpaCredits = 0;
  let passedCreditsAll = 0;
  let excludedCompletedCredits = 0;
  let activeCreditsAll = 0;

  data.courses.forEach((c) => {
    if (supersededIds.has(c.Course_ID)) return;
    const a = courseMap[c.Course_ID].analysis;
    const cr = Number(c.Credits) || 0;

    if (a.isFullyGraded) {
      if (a.converted.passed) {
        if (c.Exclude_GPA) excludedCompletedCredits += cr;
        else passedCreditsAll += cr;
      }
      if (!c.Exclude_GPA && a.finalTotal10 !== null && a.converted.gpa4 !== null) {
        cpaSum10 += a.finalTotal10 * cr;
        cpaSum4 += a.converted.gpa4 * cr;
        cpaCredits += cr;
      }
    } else {
      activeCreditsAll += cr;
    }
  });

  const cpa10 = cpaCredits > 0 ? cpaSum10 / cpaCredits : null;
  const cpa4 = cpaCredits > 0 ? cpaSum4 / cpaCredits : null;

  const semesterStats = data.semesters.map((sem) => {
    const semCourses = data.courses.filter((c) => c.Semester_ID === sem.Semester_ID);
    let actualSum10 = 0;
    let actualSum4 = 0;
    let actualCr = 0;
    let projSum10 = 0;
    let projSum4 = 0;
    let projCr = 0;
    let totalComps = 0;
    let gradedComps = 0;

    semCourses.forEach((c) => {
      const a = courseMap[c.Course_ID].analysis;
      const cr = Number(c.Credits) || 0;
      totalComps += a.totalComponents;
      gradedComps += a.gradedComponents;
      if (c.Exclude_GPA) return;

      if (a.isFullyGraded && a.finalTotal10 !== null && a.converted.gpa4 !== null) {
        actualSum10 += a.finalTotal10 * cr;
        actualSum4 += a.converted.gpa4 * cr;
        actualCr += cr;
        projSum10 += a.finalTotal10 * cr;
        projSum4 += a.converted.gpa4 * cr;
        projCr += cr;
      } else {
        const targetConv = convertScore10(c.Target_Score_10, data.scaleTable, lang);
        projSum10 += (Number(c.Target_Score_10) || 8.0) * cr;
        projSum4 += (targetConv.gpa4 ?? 3.5) * cr;
        projCr += cr;
        if (a.displayScore10 !== null && a.converted.gpa4 !== null) {
          actualSum10 += a.displayScore10 * cr;
          actualSum4 += a.converted.gpa4 * cr;
          actualCr += cr;
        }
      }
    });

    return {
      semester: sem,
      courseCount: semCourses.length,
      gpa10: actualCr > 0 ? actualSum10 / actualCr : null,
      gpa4: actualCr > 0 ? actualSum4 / actualCr : null,
      projectedGpa10: projCr > 0 ? projSum10 / projCr : null,
      projectedGpa4: projCr > 0 ? projSum4 / projCr : null,
      completionPct: totalComps > 0 ? Math.round((gradedComps / totalComps) * 100) : 0,
    };
  });

  const activeSemStat =
    semesterStats.find((s) => s.semester.Status === 'Active') ||
    semesterStats[semesterStats.length - 1] ||
    null;

  return {
    courseMap,
    supersededIds,
    cpa10,
    cpa4,
    cpaCredits,
    passedCreditsAll,
    excludedCompletedCredits,
    activeCreditsAll,
    semesterStats,
    activeSemStat,
  };
}

function futureDateISO(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
}

export interface MemberSchoolOption {
  value: string;
  vi: string;
  en: string;
}

export const UEH_MEMBER_SCHOOLS: MemberSchoolOption[] = [
  {
    value: 'Trường Kinh doanh UEH (COB)',
    vi: 'Trường Kinh doanh UEH (COB)',
    en: 'UEH College of Business (COB)',
  },
  {
    value: 'Trường Kinh tế, Luật và Quản lý nhà nước UEH (CELG)',
    vi: 'Trường Kinh tế, Luật và Quản lý nhà nước UEH (CELG)',
    en: 'UEH College of Economics, Law and Government (CELG)',
  },
  {
    value: 'Trường Công nghệ và Thiết kế UEH (CTD)',
    vi: 'Trường Công nghệ và Thiết kế UEH (CTD)',
    en: 'UEH College of Technology and Design (CTD)',
  },
  {
    value: 'Trường Tài năng UEH.ISB (Honours College)',
    vi: 'Trường Tài năng UEH.ISB (Honours College)',
    en: 'UEH.ISB (Honours College)',
  },
  {
    value: 'UEH Mekong Vĩnh Long',
    vi: 'UEH Mekong Vĩnh Long',
    en: 'UEH Mekong Vinh Long Campus',
  },
  {
    value: 'UEH Nexus Nha Trang',
    vi: 'UEH Nexus Nha Trang',
    en: 'UEH Nexus Nha Trang Campus',
  },
];

export const EMPTY_STUDENT_PROFILE = {
  fullName: '',
  studentId: '',
  major: '',
  className: '',
  cohort: '',
  email: '',
  faculty: '',
};

export const DEFAULT_STUDENT_PROFILE = {
  fullName: 'Lê Quốc Thái',
  studentId: '31241023456',
  major: 'Hệ thống thông tin kinh doanh (BIT)',
  className: 'IC001',
  cohort: 'K50',
  email: 'thailq.31241023456@edu.vn',
  faculty: 'Khoa Công nghệ & Thiết kế',
};

export function getVietnameseGreeting(date: Date = new Date(), lang: AppLanguage = 'vi'): string {
  const hour = date.getHours();
  if (lang === 'en') {
    if (hour >= 5 && hour < 12) return 'Good morning';
    if (hour >= 12 && hour < 18) return 'Good afternoon';
    return 'Good evening';
  }
  if (hour >= 5 && hour < 12) return 'Chào buổi sáng';
  if (hour >= 12 && hour < 14) return 'Chào buổi trưa';
  if (hour >= 14 && hour < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
}

export function getVietnameseDateLabel(date: Date = new Date(), lang: AppLanguage = 'vi'): string {
  const days =
    lang === 'en'
      ? ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
      : ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
  const dayName = days[date.getDay()];
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dayName}, ${dd}/${mm}/${yyyy}`;
}

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SV';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function createEmptyPortalData(): PortalData {
  return {
    onboardingCompleted: false,
    profile: { ...EMPTY_STUDENT_PROFILE },
    settings: {
      Default_Scale: '4',
      Rounding_Rule: true,
      Total_Program_Credits: 120,
      Grad_Target_GPA4: 3.6,
      Theme: 'light',
    },
    scaleTable: DEFAULT_UEH_SCALE.map((t) => ({ ...t })),
    lecturers: [],
    semesters: [],
    courses: [],
    gradeGroups: [],
    gradeItems: [],
    studyPlans: [],
    quizzes: [],
    quizQuestions: [],
    quizAttempts: [],
    courseTopics: [],
    courseMaterials: [],
    questionBank: [],
  };
}

export function createInitialSeedData(): PortalData {
  return {
    onboardingCompleted: true,
    profile: { ...DEFAULT_STUDENT_PROFILE },
    settings: {
      Default_Scale: '4',
      Rounding_Rule: true,
      Total_Program_Credits: 120,
      Grad_Target_GPA4: 3.6,
      Theme: 'light',
    },
    scaleTable: DEFAULT_UEH_SCALE.map((t) => ({ ...t })),
    lecturers: [
      {
        Lecturer_ID: 'LEC_01',
        Full_Name: 'TS. Nguyễn Minh Khoa',
        Department: 'Khoa Công nghệ thông tin kinh doanh (BIT)',
        Email: 'khoanm@edu.vn',
        Difficulty_Rating: 3,
        Tags: 'Đề thực tế, Cộng điểm phát biểu, Chấm SQL kỹ',
        Senior_Reviews:
          'Khóa trước nhận xét thầy giảng rất chắc phần ERD và chuẩn hóa (NF). Bài tập Trigger thường ra dạng tình huống thực tế doanh nghiệp, không học vẹt được.',
        High_Score_Tips:
          '- Nộp đầy đủ bài tập cá nhân và bài nhóm đúng hạn.\n- Tích cực phát biểu sửa bài SQL trên lớp để lấy điểm cộng trực tiếp vào quá trình.\n- Ôn kỹ phần Trigger và Stored Procedure trước khi thi cuối kỳ.',
      },
      {
        Lecturer_ID: 'LEC_02',
        Full_Name: 'ThS. Trần Hoàng Lan',
        Department: 'Khoa Tài chính',
        Email: 'lanth@edu.vn',
        Difficulty_Rating: 5,
        Tags: 'Dạy dễ hiểu, Đề mở, Dễ đạt A',
        Senior_Reviews:
          'Cô dạy rất dễ hiểu, slide bám sát đề thi. Cuối kỳ thường cho mang 1 tờ A4 viết tay công thức.',
        High_Score_Tips:
          '- Làm hết ngân hàng bài tập cuối chương trong slide.\n- Chuẩn bị tờ A4 công thức rõ ràng và tập bấm máy tính tài chính nhanh.',
      },
      {
        Lecturer_ID: 'LEC_03',
        Full_Name: 'PGS.TS. Lê Quang Huy',
        Department: 'Khoa Kinh tế',
        Email: 'huylq@edu.vn',
        Difficulty_Rating: 2,
        Tags: 'Điểm danh gắt, Chấm tiểu luận chặt',
        Senior_Reviews:
          'Thầy rất coi trọng đi học đúng giờ và trích dẫn tài liệu chuẩn APA trong tiểu luận nhóm.',
        High_Score_Tips:
          '- Không nghỉ quá 1 buổi để giữ trọn điểm chuyên cần.\n- Dẫn số liệu thực tế Việt Nam mới nhất khi phân tích chính sách.',
      },
    ],
    semesters: [
      {
        Semester_ID: 'SEM_2025_2',
        Semester_Name: 'HK Cuối 2025',
        Academic_Year: '2025-2026',
        Target_GPA_10: 8.2,
        Target_GPA_4: 3.5,
        Status: 'Completed',
        Note: 'Học kỳ nền tảng kinh tế',
      },
      {
        Semester_ID: 'SEM_2026_1',
        Semester_Name: 'HK Đầu 2026',
        Academic_Year: '2025-2026',
        Target_GPA_10: 8.5,
        Target_GPA_4: 3.6,
        Status: 'Completed',
        Note: 'Học kỳ cơ sở ngành',
      },
      {
        Semester_ID: 'SEM_2026_2',
        Semester_Name: 'HK Cuối 2026',
        Academic_Year: '2026-2027',
        Target_GPA_10: 8.5,
        Target_GPA_4: 3.6,
        Status: 'Active',
        Note: 'Mục tiêu giữ vững danh hiệu Xuất sắc & Học bổng KKHT',
      },
    ],
    courses: [
      {
        Course_ID: 'CRS_01',
        Semester_ID: 'SEM_2025_2',
        Course_Code: 'ECO501001',
        Course_Name: 'Kinh tế vi mô',
        Credits: 3,
        Lecturer_ID: 'LEC_03',
        Progress_Weight: 40,
        Final_Weight: 60,
        Final_Exam_Score: 8.2,
        Target_Score_10: 8.0,
        Exclude_GPA: false,
        Status: 'Completed',
        Resource_Link: '',
        Retake_Of_ID: '',
        Progress_Equal_Mode: false,
      },
      {
        Course_ID: 'CRS_02',
        Semester_ID: 'SEM_2026_1',
        Course_Code: 'FIN505001',
        Course_Name: 'Tài chính doanh nghiệp',
        Credits: 3,
        Lecturer_ID: 'LEC_02',
        Progress_Weight: 40,
        Final_Weight: 60,
        Final_Exam_Score: 8.8,
        Target_Score_10: 8.5,
        Exclude_GPA: false,
        Status: 'Completed',
        Resource_Link: '',
        Retake_Of_ID: '',
        Progress_Equal_Mode: false,
      },
      {
        Course_ID: 'CRS_03',
        Semester_ID: 'SEM_2026_2',
        Course_Code: 'BIT505012',
        Course_Name: 'Cơ sở dữ liệu',
        Credits: 3,
        Lecturer_ID: 'LEC_01',
        Progress_Weight: 50,
        Final_Weight: 50,
        Final_Exam_Score: null,
        Target_Score_10: 8.0,
        Exclude_GPA: false,
        Status: 'Active',
        Resource_Link: 'https://drive.google.com',
        Retake_Of_ID: '',
        Progress_Equal_Mode: false,
        Progress_Weight_Mode: 'course_pct',
        Exam_Date: futureDateISO(5),
        Exam_Time: '07:30',
        Exam_Room: 'B1.302',
        Exam_Duration_Min: 90,
        Exam_Format: 'Trắc nghiệm & Tự luận',
        Final_Exam_Grading_Method: 'Đề đóng · 40% Lý thuyết & ERD + 60% Viết SQL Trigger',
      },
      {
        Course_ID: 'CRS_04',
        Semester_ID: 'SEM_2026_2',
        Course_Code: 'ECO501002',
        Course_Name: 'Kinh tế lượng ứng dụng',
        Credits: 3,
        Lecturer_ID: 'LEC_03',
        Progress_Weight: 40,
        Final_Weight: 60,
        Final_Exam_Score: null,
        Target_Score_10: 8.5,
        Exclude_GPA: false,
        Status: 'Active',
        Resource_Link: '',
        Retake_Of_ID: '',
        Progress_Equal_Mode: false,
        Exam_Date: futureDateISO(9),
        Exam_Time: '13:30',
        Exam_Room: 'B2.501',
        Exam_Duration_Min: 75,
        Exam_Format: 'Tiểu luận thuyết trình',
      },
      {
        Course_ID: 'CRS_05',
        Semester_ID: 'SEM_2026_2',
        Course_Code: 'PE505002',
        Course_Name: 'Giáo dục thể chất 2',
        Credits: 1,
        Lecturer_ID: '',
        Progress_Weight: 50,
        Final_Weight: 50,
        Final_Exam_Score: 8.5,
        Target_Score_10: 7.0,
        Exclude_GPA: true,
        Status: 'Completed',
        Resource_Link: '',
        Retake_Of_ID: '',
        Progress_Equal_Mode: true,
      },
    ],
    gradeGroups: [
      {
        Group_ID: 'GRP_01',
        Course_ID: 'CRS_03',
        Group_Name: 'Bài nhóm',
        Category: 'Nhóm',
        Group_Weight: 25,
        Equal_Sub_Mode: true,
      },
      {
        Group_ID: 'GRP_02',
        Course_ID: 'CRS_03',
        Group_Name: 'Bài cá nhân',
        Category: 'Cá nhân',
        Group_Weight: 25,
        Equal_Sub_Mode: true,
      },
    ],
    gradeItems: [
      { Item_ID: 'ITM_01', Course_ID: 'CRS_01', Item_Name: 'Chuyên cần & Bài tập', Category: 'Chuyên cần', Sub_Weight: 40, Score: 8.5, Deadline_Date: '', Note: '' },
      { Item_ID: 'ITM_02', Course_ID: 'CRS_01', Item_Name: 'Kiểm tra giữa kỳ', Category: 'Giữa kỳ', Sub_Weight: 60, Score: 8.0, Deadline_Date: '', Note: '' },
      { Item_ID: 'ITM_03', Course_ID: 'CRS_02', Item_Name: 'Bài tập tình huống', Category: 'Nhóm', Sub_Weight: 40, Score: 9.0, Deadline_Date: '', Note: '' },
      { Item_ID: 'ITM_04', Course_ID: 'CRS_02', Item_Name: 'Kiểm tra giữa kỳ', Category: 'Giữa kỳ', Sub_Weight: 60, Score: 8.5, Deadline_Date: '', Note: '' },
      // Môn Cơ sở dữ liệu: 25% Nhóm + 25% Cá nhân
      { Item_ID: 'ITM_05', Course_ID: 'CRS_03', Group_ID: 'GRP_01', Item_Name: 'ERD-RD', Category: 'Nhóm', Sub_Weight: 33.33, Score: 8.25, Deadline_Date: '', Note: 'Đã chốt điểm' },
      { Item_ID: 'ITM_06', Course_ID: 'CRS_03', Group_ID: 'GRP_01', Item_Name: 'Script SQL', Category: 'Nhóm', Sub_Weight: 33.33, Score: 9.0, Deadline_Date: '', Note: '' },
      { Item_ID: 'ITM_07', Course_ID: 'CRS_03', Group_ID: 'GRP_01', Item_Name: 'SQL Trigger', Category: 'Nhóm', Sub_Weight: 33.34, Score: null, Deadline_Date: futureDateISO(3), Note: 'Nộp demo trên lớp' },
      { Item_ID: 'ITM_08', Course_ID: 'CRS_03', Group_ID: 'GRP_02', Item_Name: 'ERD-RD', Category: 'Cá nhân', Sub_Weight: 25, Score: 2.5, Deadline_Date: '', Note: '' },
      { Item_ID: 'ITM_09', Course_ID: 'CRS_03', Group_ID: 'GRP_02', Item_Name: 'Chuẩn hóa NF', Category: 'Cá nhân', Sub_Weight: 25, Score: 4.0, Deadline_Date: '', Note: '' },
      { Item_ID: 'ITM_10', Course_ID: 'CRS_03', Group_ID: 'GRP_02', Item_Name: 'Truy vấn SQL', Category: 'Cá nhân', Sub_Weight: 25, Score: 9.0, Deadline_Date: '', Note: '' },
      { Item_ID: 'ITM_11', Course_ID: 'CRS_03', Group_ID: 'GRP_02', Item_Name: 'Trigger SQL', Category: 'Cá nhân', Sub_Weight: 25, Score: null, Deadline_Date: futureDateISO(6), Note: 'Ôn kỹ Trigger & Transaction' },
      // Môn Kinh tế lượng
      { Item_ID: 'ITM_12', Course_ID: 'CRS_04', Item_Name: 'Chuyên cần', Category: 'Chuyên cần', Sub_Weight: 25, Score: 9.5, Deadline_Date: '', Note: '' },
      { Item_ID: 'ITM_13', Course_ID: 'CRS_04', Item_Name: 'Tiểu luận chạy mô hình Stata', Category: 'Tiểu luận', Sub_Weight: 75, Score: null, Deadline_Date: futureDateISO(10), Note: 'Kiểm định đa cộng tuyến' },
      // GDTC
      { Item_ID: 'ITM_14', Course_ID: 'CRS_05', Item_Name: 'Thực hành quá trình', Category: 'Cá nhân', Sub_Weight: 100, Score: 8.0, Deadline_Date: '', Note: '' },
    ],
    studyPlans: [
      {
        Plan_ID: 'PLN_01',
        Course_ID: 'CRS_03',
        Title: 'Ôn Trigger & Stored Procedure',
        Plan_Date: futureDateISO(0),
        Start_Time: '19:30',
        End_Time: '21:30',
        Plan_Type: 'Ôn thi',
        Is_Done: false,
        Note: 'Làm lại đề mẫu chương 5-6',
      },
      {
        Plan_ID: 'PLN_02',
        Course_ID: 'CRS_04',
        Title: 'Chạy kiểm định mô hình Stata',
        Plan_Date: futureDateISO(1),
        Start_Time: '14:00',
        End_Time: '16:00',
        Plan_Type: 'Luyện đề',
        Is_Done: false,
        Note: 'Ôn đa cộng tuyến & phương sai sai số thay đổi',
      },
      {
        Plan_ID: 'PLN_03',
        Course_ID: 'CRS_03',
        Title: 'Tổng ôn ERD & Chuẩn hóa NF',
        Plan_Date: futureDateISO(3),
        Start_Time: '20:00',
        End_Time: '21:30',
        Plan_Type: 'Tổng hợp',
        Is_Done: false,
        Note: '',
      },
    ],
    quizzes: [
      {
        Quiz_ID: 'QUZ_DEMO_01',
        Course_ID: 'CRS_03',
        Title: 'Trắc nghiệm ôn tập — Mô hình Quan hệ & Chuẩn hóa SQL',
        Section_Name: 'Chủ đề 2',
        Description: 'Đề luyện tập mô phỏng hệ thống Thi trực tuyến. Không giới hạn số lần thử.',
        Open_At: '',
        Close_At: '',
        Time_Limit_Min: 15,
        Auto_Submit_On_Expire: true,
        Max_Attempts: 0,
        Grade_Method: 'highest',
        Pass_Score_10: 5.0,
        Questions_Per_Page: 0,
        Random_Count: 0,
        Shuffle_Questions: false,
        Shuffle_Options: false,
        Allow_Review: true,
        Exam_Mode: 'practice',
        Target_Grade_Item_ID: 'ITM_11',
        Created_At: new Date().toISOString(),
      },
    ],
    quizQuestions: [
      {
        Question_ID: 'QQ_DEMO_01',
        Quiz_ID: 'QUZ_DEMO_01',
        Section: 'Chương 1: Mô hình quan hệ',
        Question_Type: 'single',
        Prompt: 'Trong mô hình cơ sở dữ liệu quan hệ, khóa chính (Primary Key) phải thỏa mãn điều kiện nào?',
        Options: [
          { id: 'a', text: 'Giá trị duy nhất và không được phép NULL' },
          { id: 'b', text: 'Có thể trùng lặp nhưng không được NULL' },
          { id: 'c', text: 'Phải là kiểu dữ liệu số nguyên tự tăng' },
          { id: 'd', text: 'Mỗi bảng có thể có nhiều khóa chính độc lập' },
        ],
        Correct_Option_Ids: ['a'],
        Points: 1,
        Explanation: 'Khóa chính (Primary Key) đảm bảo tính duy nhất (Unique) cho từng bộ dữ liệu và không chứa giá trị NULL.',
        Order_Index: 1,
      },
      {
        Question_ID: 'QQ_DEMO_02',
        Quiz_ID: 'QUZ_DEMO_01',
        Section: 'Chương 2: Chuẩn hóa dữ liệu',
        Question_Type: 'single',
        Prompt: 'Một quan hệ đạt dạng chuẩn 2NF khi và chỉ khi đạt 1NF và:',
        Options: [
          { id: 'a', text: 'Mọi thuộc tính không khóa đều phụ thuộc hàm đầy đủ vào khóa chính' },
          { id: 'b', text: 'Không có phụ thuộc bắc cầu giữa các thuộc tính không khóa' },
          { id: 'c', text: 'Mọi định thức (determinant) đều là siêu khóa' },
          { id: 'd', text: 'Không có giá trị NULL trong bảng' },
        ],
        Correct_Option_Ids: ['a'],
        Points: 1,
        Explanation: 'Dạng chuẩn 2NF loại bỏ phụ thuộc bộ phận (partial dependency) vào một phần của khóa chính ghép.',
        Order_Index: 2,
      },
      {
        Question_ID: 'QQ_DEMO_03',
        Quiz_ID: 'QUZ_DEMO_01',
        Section: 'Chương 3: Ngôn ngữ SQL',
        Question_Type: 'single',
        Prompt: 'Mệnh đề nào trong câu lệnh SELECT dùng để lọc kết quả sau khi đã thực hiện gom nhóm GROUP BY?',
        Options: [
          { id: 'a', text: 'WHERE' },
          { id: 'b', text: 'HAVING' },
          { id: 'c', text: 'ORDER BY' },
          { id: 'd', text: 'DISTINCT' },
        ],
        Correct_Option_Ids: ['b'],
        Points: 1,
        Explanation: 'WHERE lọc dòng trước khi gom nhóm, còn HAVING lọc các nhóm dữ liệu sau GROUP BY.',
        Order_Index: 3,
      },
      {
        Question_ID: 'QQ_DEMO_04',
        Quiz_ID: 'QUZ_DEMO_01',
        Section: 'Chương 3: Ngôn ngữ SQL',
        Question_Type: 'single',
        Prompt: 'Khi xóa toàn bộ dữ liệu trong bảng nhưng giữ nguyên cấu trúc bảng và không thể ROLLBACK trong nhiều HQTCSDL chuẩn, lệnh nào thường được dùng?',
        Options: [
          { id: 'a', text: 'DROP TABLE' },
          { id: 'b', text: 'DELETE FROM' },
          { id: 'c', text: 'TRUNCATE TABLE' },
          { id: 'd', text: 'ALTER TABLE' },
        ],
        Correct_Option_Ids: ['c'],
        Points: 1,
        Explanation: 'TRUNCATE TABLE xóa nhanh toàn bộ bản ghi mà vẫn giữ lại định nghĩa bảng và các cột/ràng buộc.',
        Order_Index: 4,
      },
      {
        Question_ID: 'QQ_DEMO_05',
        Quiz_ID: 'QUZ_DEMO_01',
        Section: 'Chương 4: Giao dịch & Trigger',
        Question_Type: 'single',
        Prompt: 'Tính chất ACID trong giao dịch cơ sở dữ liệu là viết tắt của:',
        Options: [
          { id: 'a', text: 'Atomicity, Consistency, Isolation, Durability' },
          { id: 'b', text: 'Availability, Consistency, Integrity, Durability' },
          { id: 'c', text: 'Atomicity, Concurrency, Isolation, Dependency' },
          { id: 'd', text: 'Accuracy, Consistency, Isolation, Data-safety' },
        ],
        Correct_Option_Ids: ['a'],
        Points: 1,
        Explanation: 'ACID gồm Nguyên tố (Atomicity), Nhất quán (Consistency), Cô lập (Isolation) và Bền vững (Durability).',
        Order_Index: 5,
      },
    ],
    quizAttempts: [],
    courseTopics: [
      {
        Topic_ID: 'TOP_01',
        Course_ID: 'CRS_03',
        Title: 'MÔ HÌNH HOÁ DỮ LIỆU',
        Order_Index: 1,
      },
      {
        Topic_ID: 'TOP_02',
        Course_ID: 'CRS_03',
        Title: 'Chủ đề 2',
        Order_Index: 2,
      },
    ],
    courseMaterials: [
      {
        Material_ID: 'MAT_01',
        Course_ID: 'CRS_03',
        Topic_Name: 'Chung',
        Title: 'DANH SÁCH LỚP VÀ ĐIỂM QUÁ TRÌNH',
        Material_Type: 'link',
        Url: 'https://docs.google.com/spreadsheets',
        Is_Completed: true,
        Order_Index: 1,
        Created_At: new Date().toISOString(),
      },
      {
        Material_ID: 'MAT_02',
        Course_ID: 'CRS_03',
        Topic_Name: 'Chung',
        Title: 'HƯỚNG DẪN CÀI ĐẶT PHẦN MỀM HỌC TẬP',
        Material_Type: 'word',
        Url: 'https://learn.microsoft.com/en-us/sql/ssms/download-sql-server-management-studio-ssms',
        Content: 'SQL SERVER EXPRESS & SQL SERVER MANAGEMENT STUDIO:\nhttps://www.microsoft.com/en-us/sql-server/sql-server-downloads\nhttps://learn.microsoft.com/en-us/ssms/install/install',
        Is_Completed: true,
        Order_Index: 2,
        Created_At: new Date().toISOString(),
      },
      {
        Material_ID: 'MAT_03',
        Course_ID: 'CRS_03',
        Topic_Name: 'Chung',
        Title: 'CSDL - Nhập môn và Thực hành - Bài tập',
        Material_Type: 'pdf',
        Url: 'https://drive.google.com',
        Is_Completed: true,
        Order_Index: 3,
        Created_At: new Date().toISOString(),
      },
      {
        Material_ID: 'MAT_04',
        Course_ID: 'CRS_03',
        Topic_Name: 'Chung',
        Title: 'Giới thiệu môn học',
        Material_Type: 'pdf',
        Url: 'https://drive.google.com',
        Highlight_Warning:
          'Lưu ý quy định làm bài kiểm tra & thi cử: tuân thủ trung thực học thuật trong suốt quá trình đánh giá.',
        Is_Completed: true,
        Order_Index: 4,
        Created_At: new Date().toISOString(),
      },
      {
        Material_ID: 'MAT_05',
        Course_ID: 'CRS_03',
        Topic_Name: 'MÔ HÌNH HOÁ DỮ LIỆU',
        Title: 'Slide Chương 1 - Mô hình thực thể kết hợp (ERD)',
        Material_Type: 'ppt',
        Url: 'https://drive.google.com',
        Is_Completed: true,
        Order_Index: 1,
        Created_At: new Date().toISOString(),
      },
      {
        Material_ID: 'MAT_06',
        Course_ID: 'CRS_03',
        Topic_Name: 'Chủ đề 2',
        Title: 'Chuan hoa du lieu 1NF-BCNF',
        Material_Type: 'word',
        Url: 'https://drive.google.com',
        Is_Completed: false,
        Order_Index: 1,
        Created_At: new Date().toISOString(),
      },
      {
        Material_ID: 'MAT_07',
        Course_ID: 'CRS_03',
        Topic_Name: 'Chủ đề 2',
        Title: 'Chuan hoa du lieu slide',
        Material_Type: 'ppt',
        Url: 'https://drive.google.com',
        Is_Completed: false,
        Order_Index: 2,
        Created_At: new Date().toISOString(),
      },
      {
        Material_ID: 'MAT_08',
        Course_ID: 'CRS_03',
        Topic_Name: 'Chủ đề 2',
        Title: 'Bai tap thuc hanh du lieu',
        Material_Type: 'excel',
        Url: 'https://drive.google.com',
        Is_Completed: false,
        Order_Index: 3,
        Created_At: new Date().toISOString(),
      },
    ],
  };
}
