import { useState } from 'react';
import { ExternalLink, Pencil, Trash2 } from 'lucide-react';
import {
  Course,
  ExamFormatType,
  GradeCategory,
  GradeGroup,
  GradeItem,
  PortalData,
  ProgressWeightMode,
  Quiz,
} from '../types/academic';
import {
  analyzeCourse,
  EXAM_FORMATS,
  fmtScore,
  formatCourseDisplayName,
  getExamFormatMeta,
  getLecturerEaseMeta,
  localizeExamFormat,
  localizeGradeCategory,
  localizeLecturerTag,
  normalizeResourceUrl,
} from '../utils/uehGrading';
import { computeQuizFinalGrade, formatDateTimeVN, getQuizAvailability } from '../utils/quizParser';
import { useAppLanguage } from '../utils/i18n';
import { FloatingMenu } from './FloatingMenu';
import { MoodleQuizBlockIcon } from './MoodleIcons';

const CATEGORIES: GradeCategory[] = ['Nhóm', 'Cá nhân', 'Chuyên cần', 'Giữa kỳ', 'Tiểu luận', 'Thuyết trình'];

interface CourseDetailViewProps {
  course: Course;
  data: PortalData;
  onBack: () => void;
  onEditCourseMeta: (course: Course) => void;
  onUpdateCourse: (courseId: string, patch: Partial<Course>) => void;
  onAddGradeGroup: (courseId: string) => void;
  onUpdateGradeGroup: (groupId: string, patch: Partial<GradeGroup>) => void;
  onDeleteGradeGroup: (groupId: string) => void;
  onAddGradeItem: (courseId: string, groupId?: string) => void;
  onUpdateGradeItem: (itemId: string, patch: Partial<GradeItem>) => void;
  onDeleteGradeItem: (itemId: string) => void;
  onReorderGradeItems: (courseId: string, draggedItemId: string, targetItemId: string) => void;
  onOpenLecturers: () => void;
  onOpenQuiz: (quizId: string) => void;
  onCreateQuizForCourse: (courseId: string) => void;
  onEditQuiz: (quiz: Quiz) => void;
  onOpenCourseContent?: () => void;
}

export function CourseDetailView({
  course,
  data,
  onBack,
  onEditCourseMeta,
  onUpdateCourse,
  onAddGradeGroup,
  onUpdateGradeGroup,
  onDeleteGradeGroup,
  onAddGradeItem,
  onUpdateGradeItem,
  onDeleteGradeItem,
  onOpenLecturers,
  onOpenQuiz,
  onCreateQuizForCourse,
  onEditQuiz,
  onOpenCourseContent,
}: CourseDetailViewProps) {
  const { lang, tr } = useAppLanguage();
  const [sandboxMode, setSandboxMode] = useState(false);
  const [sandboxScores, setSandboxScores] = useState<Record<string, number | null>>({});

  const rounding = data.settings.Rounding_Rule;
  const analysis = analyzeCourse(
    course,
    data.gradeItems,
    data.scaleTable,
    rounding,
    sandboxMode ? sandboxScores : undefined,
    data.gradeGroups || [],
    lang
  );

  const lecturer = data.lecturers.find((l) => l.Lecturer_ID === course.Lecturer_ID);
  const semester = data.semesters.find((s) => s.Semester_ID === course.Semester_ID);
  const weightInvalid = Math.abs(course.Progress_Weight + course.Final_Weight - 100) > 0.01;
  const examFormatMeta = getExamFormatMeta(course.Exam_Format, course.Exam_Format_Custom, lang);

  const handleWeightModeChange = (mode: ProgressWeightMode) => {
    onUpdateCourse(course.Course_ID, {
      Progress_Weight_Mode: mode,
      Progress_Equal_Mode: mode === 'equal',
    });
  };

  const handleWeightChange = (field: 'Progress_Weight' | 'Final_Weight', raw: string) => {
    const v = Math.min(100, Math.max(0, Number(raw) || 0));
    if (field === 'Progress_Weight') {
      onUpdateCourse(course.Course_ID, { Progress_Weight: v, Final_Weight: Math.max(0, 100 - v) });
    } else {
      onUpdateCourse(course.Course_ID, { Final_Weight: v, Progress_Weight: Math.max(0, 100 - v) });
    }
  };

  const handleItemScore = (itemId: string, raw: string) => {
    const val = raw === '' ? null : Math.min(10, Math.max(0, Number(raw)));
    if (sandboxMode) {
      setSandboxScores((prev) => ({ ...prev, [itemId]: val }));
    } else {
      onUpdateGradeItem(itemId, { Score: val });
    }
  };

  const handleFinalScore = (raw: string) => {
    const val = raw === '' ? null : Math.min(10, Math.max(0, Number(raw)));
    if (sandboxMode) {
      setSandboxScores((prev) => ({ ...prev, __FINAL__: val }));
    } else {
      onUpdateCourse(course.Course_ID, { Final_Exam_Score: val });
    }
  };

  const progressPct = Math.min(
    100,
    Math.round((analysis.sCurr / (Number(course.Target_Score_10) || 10)) * 100)
  );

  const courseQuizzes = (data.quizzes || []).filter((q) => q.Course_ID === course.Course_ID);
  const isMcCourse =
    course.Exam_Format === 'Trắc nghiệm' || course.Exam_Format === 'Trắc nghiệm & Tự luận';

  const cardCls = 'bg-white dark:bg-slate-900 rounded-[1.5px]';
  const inpCls =
    'w-full px-3 py-2 rounded-[1.5px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 tabular-nums text-sm focus:outline-none focus:border-ueh-teal';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-3 mb-1">
            {onOpenCourseContent && (
              <button
                onClick={onOpenCourseContent}
                className="text-xs font-semibold text-ueh-teal dark:text-teal-400 hover:text-[#004c54] dark:hover:text-teal-300 transition-colors cursor-pointer"
              >
                {tr('Nội dung khóa học', 'Course content')}
              </button>
            )}
            <button
              onClick={onBack}
              className="text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
            >
              {tr('Danh sách khóa học', 'Course list')}
            </button>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {formatCourseDisplayName(course)}
          </h1>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {[
              `${course.Credits} ${tr('TC', 'credits')}`,
              semester?.Semester_Name,
              course.Exclude_GPA ? tr('Không tính GPA', 'Excluded from GPA') : tr('Tính GPA', 'Included in GPA'),
            ]
              .filter(Boolean)
              .join(' · ')}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            onClick={() => onCreateQuizForCourse(course.Course_ID)}
            className="px-3.5 py-2 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] text-white text-xs font-bold transition-colors whitespace-nowrap cursor-pointer"
          >
            {tr('Tạo bài thi', 'Create Exam')} ({courseQuizzes.length})
          </button>
          <button
            onClick={() => {
              setSandboxMode((prev) => !prev);
              setSandboxScores({});
            }}
            className={`px-3.5 py-2 rounded-[1.5px] text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
              sandboxMode
                ? 'bg-ueh-orange hover:bg-[#d95314] text-white border-ueh-orange'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300'
            }`}
          >
            {sandboxMode ? tr('Thoát What-if', 'Exit What-if') : 'What-if'}
          </button>
          <FloatingMenu
            title={tr('Tùy chọn học phần', 'Course options')}
            buttonClassName="p-2 rounded-[1.5px] text-slate-600 dark:text-slate-300 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer"
            menuWidthClass="w-48"
          >
            {(close) => (
              <button
                type="button"
                onClick={() => {
                  close();
                  onEditCourseMeta(course);
                }}
                className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5 text-[#666666]" />
                <span>{tr('Sửa thông tin môn', 'Edit course details')}</span>
              </button>
            )}
          </FloatingMenu>
        </div>
      </div>

      {sandboxMode && (
        <div className="p-3.5 rounded-[1.5px] bg-orange-50 dark:bg-orange-950/40 border border-orange-200 dark:border-orange-900 text-xs text-orange-950 dark:text-orange-200 flex flex-wrap items-center justify-between gap-3">
          <span>
            <strong>What-if:</strong> {tr('Điểm nhập thử không lưu vào dữ liệu thật.', 'Trial scores are not saved to your real records.')}
          </span>
          <button
            onClick={() => setSandboxScores({})}
            className="px-2.5 py-1 rounded-[1.5px] bg-white dark:bg-slate-900 border border-orange-300 dark:border-orange-800 hover:border-[#F26522] hover:text-[#C2410C] dark:hover:text-orange-300 font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            {tr('Đặt lại', 'Reset')}
          </button>
        </div>
      )}

      {(analysis.uehWarnings.length > 0 || analysis.uehZeroCapTriggered) && (
        <div className="p-3.5 rounded-[1.5px] bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-900 text-xs text-amber-950 dark:text-amber-200 space-y-1">
          <div className="font-bold">{tr('Lưu ý quy chế:', 'Academic notes:')}</div>
          {analysis.uehZeroCapTriggered && (
            <div className="text-ueh-danger dark:text-red-400 font-semibold">
              • {tr('Điểm 0 ở Quá trình hoặc Cuối kỳ → trần tối đa 4.9 (Không đạt).', 'A 0 in Process or Final caps the course grade at 4.9 (Fail).')}
            </div>
          )}
          {analysis.uehWarnings.map((w, i) => (
            <div key={i}>• {w}</div>
          ))}
        </div>
      )}

      {/* 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN */}
        <div className="lg:col-span-8 space-y-5">
          {/* Weight Configuration */}
          <div className={`${cardCls} p-5`}>
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-4 border-b border-[#EAEAEA] dark:border-slate-800">
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {tr('Trọng số và Mục tiêu', 'Weights and Target')}
              </h2>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="course-weight-mode-select"
                  className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap"
                >
                  {tr('Cách tính tổng % QT:', 'Process weight mode:')}
                </label>
                <select
                  id="course-weight-mode-select"
                  name="courseWeightMode"
                  value={analysis.weightMode}
                  onChange={(e) => handleWeightModeChange(e.target.value as ProgressWeightMode)}
                  className="px-2.5 py-1.5 rounded-[1.5px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-ueh-teal dark:text-teal-300 focus:outline-none focus:border-ueh-teal"
                >
                  <option value="inner_pct">{tr('Theo 100% khối QT', '100% of Process block')}</option>
                  <option value="course_pct">{tr(`Theo ${course.Progress_Weight}% toàn môn`, `Direct ${course.Progress_Weight}% of course`)}</option>
                  <option value="equal">{tr('Chia đều', 'Equal split')}</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="cd-progress-weight" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {tr('Quá trình (%)', 'Process (%)')}
                </label>
                <input
                  id="cd-progress-weight"
                  name="progressWeight"
                  type="number"
                  min={0}
                  max={100}
                  step={5}
                  value={course.Progress_Weight}
                  onChange={(e) => handleWeightChange('Progress_Weight', e.target.value)}
                  className={inpCls}
                />
              </div>
              <div>
                <label htmlFor="cd-final-weight" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {tr('Cuối kỳ (%)', 'Final (%)')}
                </label>
                <input
                  id="cd-final-weight"
                  name="finalWeight"
                  type="number"
                  min={0}
                  max={100}
                  step={5}
                  value={course.Final_Weight}
                  onChange={(e) => handleWeightChange('Final_Weight', e.target.value)}
                  className={inpCls}
                />
              </div>
              <div>
                <label htmlFor="cd-target-score" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {tr('Mục tiêu thang 10', 'Target 10-pt')}
                </label>
                <input
                  id="cd-target-score"
                  name="targetScore10"
                  type="number"
                  min={0}
                  max={10}
                  step={0.1}
                  value={course.Target_Score_10}
                  onChange={(e) =>
                    onUpdateCourse(course.Course_ID, {
                      Target_Score_10: Math.min(10, Math.max(0, Number(e.target.value) || 0)),
                    })
                  }
                  className={`${inpCls} font-bold text-ueh-teal dark:text-teal-400`}
                />
              </div>
            </div>
            {weightInvalid && (
              <div className="mt-3 text-xs font-semibold text-ueh-danger dark:text-red-400">
                {tr('Tổng trọng số Quá trình + Cuối kỳ phải bằng 100%!', 'Process + Final weights must total 100%!')}
              </div>
            )}

            {!weightInvalid && (
              <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800">
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mb-1.5 tabular-nums">
                  <span>{tr('Tỷ trọng 100%', '100% breakdown')}</span>
                  <span>
                    {tr('QT', 'Proc')} {course.Progress_Weight}% · {tr('CK', 'Final')} {course.Final_Weight}%
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-[1.5px] bg-slate-100 dark:bg-slate-800 overflow-hidden flex gap-[2px]">
                  {analysis.items.map((it) => {
                    const effPct = analysis.itemEffectiveCoursePct[it.Item_ID] ?? 0;
                    const sc =
                      sandboxMode && Object.prototype.hasOwnProperty.call(sandboxScores, it.Item_ID)
                        ? sandboxScores[it.Item_ID]
                        : it.Score;
                    const hasScore = sc !== null && sc !== undefined;
                    return (
                      <div
                        key={it.Item_ID}
                        style={{ width: `${Math.max(2, effPct)}%` }}
                        title={`${it.Item_Name}: ${effPct.toFixed(1)}% · ${hasScore ? `${sc}` : tr('Chưa có', 'Not graded')}`}
                        className={`rounded-[1.5px] h-full transition-colors ${
                          hasScore ? 'bg-ueh-teal' : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                      />
                    );
                  })}
                  {course.Final_Weight > 0 && (
                    <div
                      style={{ width: `${course.Final_Weight}%` }}
                      title={`${tr('Cuối kỳ', 'Final')}: ${course.Final_Weight}% · ${
                        analysis.finalScore !== null ? `${analysis.finalScore}` : tr('Chưa thi', 'Pending')
                      }`}
                      className={`rounded-[1.5px] h-full transition-colors ${
                        analysis.finalScore !== null ? 'bg-ueh-mint' : 'bg-ueh-orange/55'
                      }`}
                    />
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Inline Grade Editing Table & Groups */}
          <div className={cardCls}>
            <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {tr('1. Quá trình', '1. Process')} ({course.Progress_Weight}%)
                </h2>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {tr('TB QT:', 'Proc Avg:')}{' '}
                  <strong className="tabular-nums text-ueh-teal dark:text-teal-400">
                    {analysis.qtAvg !== null ? analysis.qtAvg.toFixed(2) : '—'}
                  </strong>
                  {analysis.weightMode !== 'equal' ? (
                    <>
                      {' '}
                      · {tr('Tổng:', 'Total:')}{' '}
                      <strong
                        className={`tabular-nums ${
                          Math.abs(analysis.topLevelWeightSum - analysis.expectedWeightSum) <= 0.1
                            ? 'text-ueh-mint dark:text-teal-400'
                            : 'text-ueh-danger dark:text-red-400'
                        }`}
                      >
                        {analysis.topLevelWeightSum.toFixed(1)}% / {analysis.expectedWeightSum}%
                      </strong>
                    </>
                  ) : (
                    tr(' · Chia đều', ' · Equal split')
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  onClick={() => onAddGradeGroup(course.Course_ID)}
                  className="px-3 py-1.5 rounded-[1.5px] border border-ueh-teal dark:border-teal-600 text-ueh-teal dark:text-teal-300 bg-white dark:bg-slate-900 hover:border-[#004c54] hover:text-[#004c54] dark:hover:text-teal-200 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  {tr('Thêm nhóm điểm', 'Add grade group')}
                </button>
                <button
                  onClick={() => onAddGradeItem(course.Course_ID)}
                  className="px-3 py-1.5 rounded-[1.5px] bg-ueh-teal hover:bg-[#004c54] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  {tr('Thêm cột điểm', 'Add grade item')}
                </button>
              </div>
            </div>

            {/* 2-Tier Grade Groups */}
            {analysis.groups.length > 0 && (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 border-b border-slate-200 dark:border-slate-800">
                {analysis.groups.map((gs) => {
                  const childSumValid = Math.abs(gs.childWeightSum - 100) <= 0.1;
                  return (
                    <div key={gs.group.Group_ID} className="bg-slate-50/40 dark:bg-slate-900/50">
                      <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
                          <input
                            id={`cd-group-name-${gs.group.Group_ID}`}
                            name={`groupName_${gs.group.Group_ID}`}
                            type="text"
                            aria-label={tr('Tên nhóm điểm', 'Grade group name')}
                            value={gs.group.Group_Name}
                            onChange={(e) => onUpdateGradeGroup(gs.group.Group_ID, { Group_Name: e.target.value })}
                            className="bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-[1.5px] px-2.5 py-1 text-sm font-bold text-slate-900 dark:text-white focus:border-ueh-teal focus:outline-none w-44 sm:w-52"
                          />
                          <select
                            id={`cd-group-cat-${gs.group.Group_ID}`}
                            name={`groupCategory_${gs.group.Group_ID}`}
                            aria-label={tr('Loại nhóm điểm', 'Grade group category')}
                            value={gs.group.Category}
                            onChange={(e) =>
                              onUpdateGradeGroup(gs.group.Group_ID, { Category: e.target.value as GradeCategory })
                            }
                            className="text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-[1.5px] px-2 py-1 text-slate-600 dark:text-slate-300 focus:outline-none focus:border-ueh-teal"
                          >
                            {CATEGORIES.map((cat) => (
                              <option key={cat} value={cat}>
                                {localizeGradeCategory(cat, lang)}
                              </option>
                            ))}
                          </select>
                          {analysis.weightMode !== 'equal' && (
                            <div className="inline-flex items-center gap-1 text-xs">
                              <input
                                id={`cd-group-weight-${gs.group.Group_ID}`}
                                name={`groupWeight_${gs.group.Group_ID}`}
                                aria-label={tr('Trọng số nhóm điểm', 'Grade group weight')}
                                type="number"
                                min={0}
                                max={100}
                                step={0.5}
                                value={gs.group.Group_Weight}
                                onChange={(e) =>
                                  onUpdateGradeGroup(gs.group.Group_ID, {
                                    Group_Weight: Math.max(0, Number(e.target.value) || 0),
                                  })
                                }
                                className="w-16 text-right px-2 py-1 rounded-[1.5px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs tabular-nums focus:border-ueh-teal focus:outline-none"
                              />
                              <span className="text-slate-500 dark:text-slate-400">%</span>
                            </div>
                          )}
                          <span className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                            ({gs.effectiveCoursePct.toFixed(1)}% {tr('môn', 'course')})
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 text-xs">
                          <label htmlFor={`cd-group-equal-${gs.group.Group_ID}`} className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                            <input
                              id={`cd-group-equal-${gs.group.Group_ID}`}
                              name={`groupEqualSub_${gs.group.Group_ID}`}
                              type="checkbox"
                              checked={gs.group.Equal_Sub_Mode}
                              onChange={(e) =>
                                onUpdateGradeGroup(gs.group.Group_ID, { Equal_Sub_Mode: e.target.checked })
                              }
                              className="accent-[#0075FF] cursor-pointer"
                            />
                            <span>{tr('Chia đều con', 'Equal sub-items')}</span>
                          </label>
                          <span className="tabular-nums text-slate-600 dark:text-slate-300">
                            {tr('TB:', 'Avg:')}{' '}
                            <strong className="text-ueh-teal dark:text-teal-400">
                              {gs.avg !== null ? gs.avg.toFixed(2) : '—'}
                            </strong>
                          </span>
                          {!gs.group.Equal_Sub_Mode && gs.items.length > 0 && (
                            <span
                              className={`tabular-nums text-[11px] font-semibold ${
                                childSumValid
                                  ? 'text-ueh-mint dark:text-teal-400'
                                  : 'text-ueh-danger dark:text-red-400'
                              }`}
                            >
                              ({gs.childWeightSum.toFixed(0)}%/100%)
                            </span>
                          )}
                          <button
                            onClick={() => onAddGradeItem(course.Course_ID, gs.group.Group_ID)}
                            className="px-2.5 py-1 rounded-[1.5px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap cursor-pointer"
                          >
                            {tr('Bài con', 'Sub-item')}
                          </button>
                          <FloatingMenu
                            title={tr('Tùy chọn nhóm điểm', 'Grade group options')}
                            buttonClassName="p-1 text-slate-400 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer"
                            menuWidthClass="w-40"
                          >
                            {(close) => (
                              <button
                                type="button"
                                onClick={() => {
                                  close();
                                  onDeleteGradeGroup(gs.group.Group_ID);
                                }}
                                className="w-full text-left px-3 py-1.5 text-ueh-danger hover:text-[#B91C1C] dark:hover:text-red-300 flex items-center gap-2 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>{tr('Xóa nhóm điểm', 'Delete group')}</span>
                              </button>
                            )}
                          </FloatingMenu>
                        </div>
                      </div>

                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
                            {gs.items.length === 0 ? (
                              <tr>
                                <td colSpan={5} className="py-4 px-6 text-xs text-slate-400 dark:text-slate-500">
                                  {tr('Chưa có bài thành phần trong nhóm này.', 'No items in this group yet.')}
                                </td>
                              </tr>
                            ) : (
                              gs.items.map((it) => {
                                const val =
                                  sandboxMode && Object.prototype.hasOwnProperty.call(sandboxScores, it.Item_ID)
                                    ? sandboxScores[it.Item_ID]
                                    : it.Score;
                                const effCoursePct = analysis.itemEffectiveCoursePct[it.Item_ID] ?? 0;
                                return (
                                  <tr
                                    key={it.Item_ID}
                                    className="transition-colors"
                                  >
                                    <td className="py-2 pl-7 pr-3">
                                      <input
                                        id={`cd-item-name-${it.Item_ID}`}
                                        name={`itemName_${it.Item_ID}`}
                                        aria-label={tr('Tên bài thành phần', 'Sub-item name')}
                                        type="text"
                                        value={it.Item_Name}
                                        onChange={(e) => onUpdateGradeItem(it.Item_ID, { Item_Name: e.target.value })}
                                        className="w-full bg-transparent border-b border-transparent focus:border-ueh-teal focus:outline-none text-sm font-medium text-slate-900 dark:text-slate-100 py-0.5"
                                      />
                                    </td>
                                    {!gs.group.Equal_Sub_Mode && (
                                      <td className="py-2 px-2 text-right whitespace-nowrap">
                                        <div className="inline-flex items-center gap-1">
                                          <input
                                            id={`cd-item-weight-${it.Item_ID}`}
                                            name={`itemWeight_${it.Item_ID}`}
                                            aria-label={tr('Trọng số bài thành phần', 'Sub-item weight')}
                                            type="number"
                                            min={0}
                                            max={100}
                                            step={0.01}
                                            value={it.Sub_Weight}
                                            onChange={(e) =>
                                              onUpdateGradeItem(it.Item_ID, { Sub_Weight: Number(e.target.value) || 0 })
                                            }
                                            className="w-16 text-right px-2 py-1 rounded-[1.5px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs tabular-nums focus:border-ueh-teal focus:outline-none"
                                          />
                                          <span className="text-[11px] text-slate-400">%</span>
                                        </div>
                                      </td>
                                    )}
                                    <td className="py-2 px-2 text-right text-[11px] tabular-nums text-slate-400 dark:text-slate-500 whitespace-nowrap">
                                      {effCoursePct.toFixed(1)}% {tr('môn', 'course')}
                                    </td>
                                    <td className="py-2 px-2 text-right">
                                      <input
                                        id={`cd-item-score-${it.Item_ID}`}
                                        name={`itemScore_${it.Item_ID}`}
                                        aria-label={tr('Điểm bài thành phần', 'Sub-item score')}
                                        type="number"
                                        min={0}
                                        max={10}
                                        step={0.05}
                                        placeholder="—"
                                        value={val === null ? '' : val}
                                        onChange={(e) => handleItemScore(it.Item_ID, e.target.value)}
                                        className={`w-24 text-right px-2.5 py-1.5 rounded-[1.5px] border text-sm font-semibold tabular-nums focus:border-ueh-teal focus:outline-none ${
                                          sandboxMode
                                            ? 'border-ueh-orange bg-orange-50/50 dark:bg-orange-950/30 text-slate-900 dark:text-slate-100'
                                            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100'
                                        }`}
                                      />
                                    </td>
                                    <td className="py-2 px-2 w-36">
                                      <input
                                        id={`cd-item-deadline-${it.Item_ID}`}
                                        name={`itemDeadline_${it.Item_ID}`}
                                        aria-label={tr('Hạn chót bài thành phần', 'Sub-item deadline')}
                                        type="date"
                                        value={it.Deadline_Date || ''}
                                        onChange={(e) => onUpdateGradeItem(it.Item_ID, { Deadline_Date: e.target.value })}
                                        className="text-xs tabular-nums text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-[1.5px] px-2 py-1 w-full focus:border-ueh-teal focus:outline-none"
                                      />
                                    </td>
                                    <td className="py-2 px-3 text-right w-10">
                                      <FloatingMenu
                                        title={tr('Tùy chọn bài con', 'Sub-item options')}
                                        buttonClassName="p-1 text-slate-400 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer"
                                        menuWidthClass="w-36"
                                      >
                                        {(close) => (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              close();
                                              onDeleteGradeItem(it.Item_ID);
                                            }}
                                            className="w-full text-left px-3 py-1.5 text-ueh-danger hover:text-[#B91C1C] dark:hover:text-red-300 flex items-center gap-2 transition-colors cursor-pointer"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                            <span>{tr('Xóa bài con', 'Delete sub-item')}</span>
                                          </button>
                                        )}
                                      </FloatingMenu>
                                    </td>
                                  </tr>
                                );
                              })
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Standalone Grade Items Table */}
            {(analysis.standaloneItems.length > 0 || analysis.groups.length === 0) && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                      <th className="py-2.5 px-4 font-semibold">{tr('Tên cột điểm', 'Grade item name')}</th>
                      <th className="py-2.5 px-2 font-semibold">{tr('Loại', 'Category')}</th>
                      {analysis.weightMode !== 'equal' && (
                        <th className="py-2.5 px-2 font-semibold text-right w-24">
                          {analysis.weightMode === 'course_pct' ? tr('% môn', '% course') : tr('% QT', '% Proc')}
                        </th>
                      )}
                      <th className="py-2.5 px-2 font-semibold text-right w-24">{tr('Điểm', 'Score')}</th>
                      <th className="py-2.5 px-2 font-semibold w-36">{tr('Hạn chót', 'Deadline')}</th>
                      <th className="py-2.5 px-3 w-10" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                    {analysis.standaloneItems.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-8 text-center text-xs text-slate-400 dark:text-slate-500">
                          {tr(
                            'Chưa có cột điểm thành phần. Nhấn + Nhóm điểm hoặc + Cột điểm để bắt đầu.',
                            'No grade items yet. Click + Grade group or + Grade item to start.'
                          )}
                        </td>
                      </tr>
                    ) : (
                      analysis.standaloneItems.map((it) => {
                        const val =
                          sandboxMode && Object.prototype.hasOwnProperty.call(sandboxScores, it.Item_ID)
                            ? sandboxScores[it.Item_ID]
                            : it.Score;
                        const effPct = analysis.itemEffectiveCoursePct[it.Item_ID] ?? 0;
                        return (
                          <tr
                            key={it.Item_ID}
                            className="transition-colors"
                          >
                            <td className="py-2.5 px-4">
                              <input
                                id={`cd-item-name-${it.Item_ID}`}
                                name={`itemName_${it.Item_ID}`}
                                aria-label={tr('Tên cột điểm', 'Grade item name')}
                                type="text"
                                value={it.Item_Name}
                                onChange={(e) => onUpdateGradeItem(it.Item_ID, { Item_Name: e.target.value })}
                                className="w-full bg-transparent border-b border-transparent focus:border-ueh-teal focus:outline-none text-sm font-medium text-slate-900 dark:text-slate-100 py-0.5 cursor-text"
                              />
                            </td>
                            <td className="py-2.5 px-2">
                              <select
                                id={`cd-item-cat-${it.Item_ID}`}
                                name={`itemCategory_${it.Item_ID}`}
                                aria-label={tr('Loại cột điểm', 'Grade item category')}
                                value={it.Category}
                                onChange={(e) =>
                                  onUpdateGradeItem(it.Item_ID, { Category: e.target.value as GradeCategory })
                                }
                                className="text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-[1.5px] px-2 py-1 text-slate-600 dark:text-slate-300 focus:outline-none focus:border-ueh-teal cursor-pointer"
                              >
                                {CATEGORIES.map((cat) => (
                                  <option key={cat} value={cat}>
                                    {localizeGradeCategory(cat, lang)}
                                  </option>
                                ))}
                              </select>
                            </td>
                            {analysis.weightMode !== 'equal' && (
                              <td className="py-2.5 px-2 text-right">
                                <div className="inline-flex flex-col items-end">
                                  <input
                                    id={`cd-item-weight-${it.Item_ID}`}
                                    name={`itemWeight_${it.Item_ID}`}
                                    aria-label={tr('Trọng số cột điểm', 'Grade item weight')}
                                    type="number"
                                    min={0}
                                    max={100}
                                    step={0.01}
                                    value={it.Sub_Weight}
                                    onChange={(e) =>
                                      onUpdateGradeItem(it.Item_ID, { Sub_Weight: Number(e.target.value) || 0 })
                                    }
                                    className="w-20 text-right px-2 py-1 rounded-[1.5px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs tabular-nums focus:border-ueh-teal focus:outline-none cursor-text"
                                  />
                                  {analysis.weightMode === 'inner_pct' && (
                                    <span className="text-[10px] tabular-nums text-slate-400 dark:text-slate-500 mt-0.5">
                                      {effPct.toFixed(1)}% {tr('môn', 'course')}
                                    </span>
                                  )}
                                </div>
                              </td>
                            )}
                            <td className="py-2.5 px-2 text-right">
                              <input
                                id={`cd-item-score-${it.Item_ID}`}
                                name={`itemScore_${it.Item_ID}`}
                                aria-label={tr('Điểm cột điểm', 'Grade item score')}
                                type="number"
                                min={0}
                                max={10}
                                step={0.05}
                                placeholder="—"
                                value={val === null ? '' : val}
                                onChange={(e) => handleItemScore(it.Item_ID, e.target.value)}
                                className={`w-24 text-right px-2.5 py-1.5 rounded-[1.5px] border text-sm font-semibold tabular-nums focus:border-ueh-teal focus:outline-none cursor-text ${
                                  sandboxMode
                                    ? 'border-ueh-orange bg-orange-50/50 dark:bg-orange-950/30 text-slate-900 dark:text-slate-100'
                                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100'
                                }`}
                              />
                            </td>
                            <td className="py-2.5 px-2">
                              <input
                                id={`cd-item-deadline-${it.Item_ID}`}
                                name={`itemDeadline_${it.Item_ID}`}
                                aria-label={tr('Hạn chót cột điểm', 'Grade item deadline')}
                                type="date"
                                value={it.Deadline_Date || ''}
                                onChange={(e) => onUpdateGradeItem(it.Item_ID, { Deadline_Date: e.target.value })}
                                className="text-xs tabular-nums text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-[1.5px] px-2 py-1 w-full focus:border-ueh-teal focus:outline-none cursor-text"
                              />
                            </td>
                            <td className="py-2.5 px-3 text-right">
                              <FloatingMenu
                                title={tr('Tùy chọn cột điểm', 'Grade item options')}
                                buttonClassName="p-1 text-slate-400 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer"
                                menuWidthClass="w-36"
                              >
                                {(close) => (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      close();
                                      onDeleteGradeItem(it.Item_ID);
                                    }}
                                    className="w-full text-left px-3 py-1.5 text-ueh-danger hover:text-[#B91C1C] dark:hover:text-red-300 flex items-center gap-2 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>{tr('Xóa cột điểm', 'Delete item')}</span>
                                  </button>
                                )}
                              </FloatingMenu>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            )}

            {/* Final Exam Row + Format & Grading Method */}
            <div className="p-5 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-bold text-slate-900 dark:text-white">
                    {tr('2. Thi Cuối kỳ', '2. Final Exam')} ({course.Final_Weight}%)
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {tr('Để trống nếu chưa thi.', 'Leave blank if not yet taken.')}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {sandboxMode && (
                    <input
                      id="cd-final-range"
                      name="finalScoreRange"
                      aria-label={tr('Thanh trượt điểm cuối kỳ thử nghiệm', 'Final exam sandbox slider')}
                      type="range"
                      min={0}
                      max={10}
                      step={0.1}
                      value={analysis.finalScore ?? 8}
                      onChange={(e) => handleFinalScore(e.target.value)}
                      className="w-32 accent-ueh-orange"
                    />
                  )}
                  <input
                    id="cd-final-score"
                    name="finalScore"
                    aria-label={tr('Điểm thi cuối kỳ', 'Final exam score')}
                    type="number"
                    min={0}
                    max={10}
                    step={0.1}
                    placeholder="—"
                    value={analysis.finalScore === null ? '' : analysis.finalScore}
                    onChange={(e) => handleFinalScore(e.target.value)}
                    className={`w-28 text-right px-3 py-2 rounded-[1.5px] border-2 text-base font-bold tabular-nums text-ueh-teal dark:text-teal-400 focus:outline-none ${
                      sandboxMode
                        ? 'border-ueh-orange bg-orange-50/40 dark:bg-orange-950/30'
                        : 'border-ueh-teal bg-white dark:bg-slate-950'
                    }`}
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200/70 dark:border-slate-700/70 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label htmlFor="cd-exam-format" className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {tr('Hình thức thi', 'Exam format')}
                  </label>
                  <div className="flex items-center gap-2">
                    {examFormatMeta && (
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${examFormatMeta.dotClass}`} />
                    )}
                    <select
                      id="cd-exam-format"
                      name="examFormat"
                      value={course.Exam_Format || ''}
                      onChange={(e) =>
                        onUpdateCourse(course.Course_ID, {
                          Exam_Format: e.target.value as ExamFormatType | '',
                          Exam_Format_Custom: e.target.value === 'Khác' ? course.Exam_Format_Custom || '' : '',
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded-[1.5px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:border-ueh-teal focus:outline-none"
                    >
                      <option value="">{tr('-- Chưa xác định --', '-- Not specified --')}</option>
                      {EXAM_FORMATS.map((fmt) => (
                        <option key={fmt} value={fmt}>
                          {localizeExamFormat(fmt, lang)}
                        </option>
                      ))}
                    </select>
                  </div>
                  {course.Exam_Format === 'Khác' && (
                    <input
                      id="cd-exam-format-custom"
                      name="examFormatCustom"
                      aria-label={tr('Hình thức thi khác', 'Custom exam format')}
                      type="text"
                      value={course.Exam_Format_Custom || ''}
                      onChange={(e) => onUpdateCourse(course.Course_ID, { Exam_Format_Custom: e.target.value })}
                      placeholder={tr('Nhập hình thức thi khác...', 'Enter other exam format...')}
                      className="mt-2 w-full px-2.5 py-1.5 rounded-[1.5px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:border-ueh-teal focus:outline-none"
                    />
                  )}
                </div>

                <div>
                  <label htmlFor="cd-final-grading-method" className="block font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {tr('Cách thức tính điểm bài thi cuối kỳ', 'Final exam grading method')}
                  </label>
                  <input
                    id="cd-final-grading-method"
                    name="finalExamGradingMethod"
                    type="text"
                    value={course.Final_Exam_Grading_Method || ''}
                    onChange={(e) => onUpdateCourse(course.Course_ID, { Final_Exam_Grading_Method: e.target.value })}
                    placeholder={tr(
                      'VD: Đề đóng · 40% Lý thuyết + 60% Thực hành SQL',
                      'e.g. Closed book · 40% Theory + 60% SQL Practice'
                    )}
                    className="w-full px-2.5 py-1.5 rounded-[1.5px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:border-ueh-teal focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* UEH LMS Online Exam Block */}
          <div className={cardCls}>
            <div className="px-4 py-2.5 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#EAEAEA] dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 flex items-center justify-center shrink-0">
                  <MoodleQuizBlockIcon className="w-7 h-7" />
                </span>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {tr('Bài thi trực tuyến', 'Online Exams')}
                  {isMcCourse && (
                    <span className="ml-2 text-[11px] font-semibold text-ueh-teal dark:text-teal-400">
                      · {tr('Môn thi', 'Format:')} {localizeExamFormat(course.Exam_Format, lang)}
                    </span>
                  )}
                </h2>
              </div>
              <button
                onClick={() => onCreateQuizForCourse(course.Course_ID)}
                className="px-3 py-1.5 rounded-[1.5px] bg-ueh-orange hover:bg-[#d95314] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                {tr('Tạo đề từ File / Soạn mới', 'Create from File / Compose')}
              </button>
            </div>

            <div className="p-4">
              {courseQuizzes.length === 0 ? (
                <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-2">
                  <span>
                    {isMcCourse
                      ? tr(
                          'Môn học này hỗ trợ thi trực tuyến — bạn có thể tải file đề (.docx, .pdf, .txt...) lên để luyện thi ngay.',
                          'This course supports online exams — upload a question file (.docx, .pdf, .txt...) to practice now.'
                        )
                      : tr('Chưa có bài kiểm tra nào cho học phần này.', 'No exams yet for this course.')}
                  </span>
                  <button
                    onClick={() => onCreateQuizForCourse(course.Course_ID)}
                    className="text-xs font-bold text-ueh-teal dark:text-teal-400 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors whitespace-nowrap text-left cursor-pointer"
                  >
                    {tr('+ Tạo đề ngay', '+ Create quiz now')}
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {courseQuizzes.map((qz) => {
                    const qCount = (data.quizQuestions || []).filter((q) => q.Quiz_ID === qz.Quiz_ID).length;
                    const finalScore = computeQuizFinalGrade(qz, data.quizAttempts || []);
                    const avail = getQuizAvailability(qz, Date.now(), lang);
                    return (
                      <div key={qz.Quiz_ID} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                          <button
                            onClick={() => onOpenQuiz(qz.Quiz_ID)}
                            className="text-sm font-bold text-slate-900 dark:text-white hover:text-[#005F69] dark:hover:text-teal-300 transition-colors text-left cursor-pointer"
                          >
                            {qz.Title}
                          </button>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-2">
                            <span>{tr(`${qCount} câu`, `${qCount} questions`)}</span>
                            <span>·</span>
                            <span>
                              {qz.Time_Limit_Min > 0
                                ? tr(`${qz.Time_Limit_Min} phút`, `${qz.Time_Limit_Min} ${qz.Time_Limit_Min === 1 ? 'minute' : 'minutes'}`)
                                : tr('Không giới hạn', 'Unlimited')}
                            </span>
                            <span>·</span>
                            <span>
                              {avail.code === 'open'
                                ? tr('Đang mở', 'Open')
                                : avail.code === 'upcoming'
                                ? tr(`Mở ${formatDateTimeVN(qz.Open_At, lang)}`, `Opens ${formatDateTimeVN(qz.Open_At, lang)}`)
                                : tr('Đã đóng', 'Closed')}
                            </span>
                            {finalScore !== null && (
                              <>
                                <span>·</span>
                                <strong className="tabular-nums text-ueh-teal dark:text-teal-400">
                                  {tr('Điểm:', 'Score:')} {finalScore.toFixed(2)}/10
                                </strong>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            onClick={() => onOpenQuiz(qz.Quiz_ID)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-[1.5px] bg-ueh-teal hover:bg-[#004c54] text-white text-xs font-bold transition-colors cursor-pointer"
                          >
                            <span>{tr('Vào thi', 'Start quiz')}</span>
                          </button>
                          <FloatingMenu
                            title={tr('Tùy chọn đề thi', 'Quiz options')}
                            ariaLabel={tr('Tùy chọn đề thi', 'Quiz options')}
                            menuWidthClass="w-44"
                            buttonClassName="p-1.5 rounded-[1.5px] text-slate-500 dark:text-slate-300 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer"
                            icon={<span className="text-xs font-bold leading-none px-0.5">•••</span>}
                          >
                            {(close) => (
                              <button
                                type="button"
                                onClick={() => {
                                  close();
                                  onEditQuiz(qz);
                                }}
                                className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5 text-[#666666]" />
                                <span>{tr('Cài đặt câu hỏi', 'Quiz Settings')}</span>
                              </button>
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

          {/* Resource Link */}
          <div className={`${cardCls} p-5`}>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-2">
              {tr('Tài liệu học tập', 'Learning materials')}
            </h2>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="cd-resource-link"
                name="resourceLink"
                aria-label={tr('Tài liệu học tập', 'Learning materials')}
                type="text"
                autoComplete="url"
                placeholder={tr('Nhập URL', 'Enter URL')}
                value={course.Resource_Link || ''}
                onChange={(e) => onUpdateCourse(course.Course_ID, { Resource_Link: e.target.value })}
                className="flex-1 px-3 py-2 rounded-[1.5px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs focus:border-ueh-teal focus:outline-none"
              />
              {normalizeResourceUrl(course.Resource_Link) && (
                <a
                  href={normalizeResourceUrl(course.Resource_Link)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-[1.5px] bg-ueh-mint-soft dark:bg-teal-950/60 text-ueh-teal dark:text-teal-300 hover:text-[#F26522] dark:hover:text-orange-400 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{tr('Mở', 'Open')}</span>
                </a>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN */}
        <div className="lg:col-span-4 space-y-5 lg:sticky lg:top-[121px]">
          <div className={`${cardCls} p-6`}>
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>{analysis.isFullyGraded ? tr('Tổng kết', 'Final') : tr('Dự kiến', 'Projected')}</span>
              <span className={`font-semibold ${analysis.statusColorClass}`}>{analysis.statusLabel}</span>
            </div>

            <div className="mt-3 flex items-baseline justify-between">
              <div>
                <span className="text-3xl sm:text-4xl font-semibold tabular-nums text-ueh-orange">
                  {analysis.displayScore10 !== null ? fmtScore(analysis.displayScore10, rounding) : '—'}
                </span>
                <span className="text-xs text-slate-400"> / 10</span>
              </div>
              <div className="text-right">
                <div className="text-2xl font-semibold text-ueh-teal dark:text-teal-400">
                  {analysis.converted.letter}
                </div>
                <div className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                  {tr('Hệ 4:', 'GPA 4.0:')} {analysis.converted.gpa4 !== null ? analysis.converted.gpa4.toFixed(1) : '—'}
                </div>
              </div>
            </div>

            <div className="mt-4">
              <div className="flex justify-between text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                <span>
                  {tr('Tích lũy:', 'Accumulated:')}{' '}
                  <strong className="tabular-nums text-slate-800 dark:text-slate-200">{analysis.sCurr.toFixed(2)}</strong>
                </span>
                <span>
                  {tr('Mục tiêu:', 'Target:')}{' '}
                  <strong className="tabular-nums text-ueh-teal dark:text-teal-400">
                    {fmtScore(course.Target_Score_10, rounding)}
                  </strong>
                </span>
              </div>
              <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-[1.5px] overflow-hidden">
                <div
                  className={`h-full rounded-[1.5px] transition-all duration-200 ${
                    analysis.statusCode === 'impossible' || analysis.statusCode === 'completed_fail'
                      ? 'bg-ueh-danger'
                      : 'bg-ueh-mint'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="mt-2 flex justify-between text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                <span>{tr(`${Math.round(analysis.wGraded * 100)}% xong`, `${Math.round(analysis.wGraded * 100)}% graded`)}</span>
                <span>
                  {tr('Trần:', 'Ceiling:')}{' '}
                  <strong className="text-slate-800 dark:text-slate-200">{fmtScore(analysis.maxScore, rounding)}</strong>
                </span>
              </div>
            </div>
          </div>

          <div className={`${cardCls} p-5`}>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white pb-2.5 mb-3 border-b border-[#EAEAEA] dark:border-slate-800">
              {tr('Kịch bản Điểm', 'Grade Scenarios')}
            </h3>
            {analysis.isFullyGraded ? (
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {tr('Đã hoàn tất 100%.', '100% completed.')}
              </div>
            ) : (
              <>
                <div className="space-y-2 text-xs">
                  <ScenarioRow
                    label={tr(`Mục tiêu (${fmtScore(course.Target_Score_10, rounding)})`, `Target (${fmtScore(course.Target_Score_10, rounding)})`)}
                    reqVal={analysis.xReqTarget}
                    achievedLabel={tr('Đã đạt', 'Achieved')}
                    highlight
                  />
                  <ScenarioRow
                    label={tr('Qua môn — D+ (5.0)', 'Pass — D+ (5.0)')}
                    reqVal={analysis.xReqPass}
                    achievedLabel={tr('Đã đạt', 'Achieved')}
                  />
                  <ScenarioRow
                    label={tr('Giỏi — B+ (8.0 · 3.5)', 'Very Good — B+ (8.0 · 3.5)')}
                    reqVal={analysis.xReqBPlus}
                    achievedLabel={tr('Đã đạt', 'Achieved')}
                  />
                  <ScenarioRow
                    label={tr('Xuất sắc — A (8.5 · 4.0)', 'Excellent — A (8.5 · 4.0)')}
                    reqVal={analysis.xReqA}
                    achievedLabel={tr('Đã đạt', 'Achieved')}
                  />
                </div>
                {analysis.finalOnlyTarget !== null && (
                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
                    {tr('Cuối kỳ tối thiểu:', 'Min final exam:')}{' '}
                    <strong className="tabular-nums text-slate-900 dark:text-slate-100">
                      {analysis.finalOnlyTarget > 10
                        ? '> 10.0'
                        : `${Math.max(0, analysis.finalOnlyTarget).toFixed(2)} / 10`}
                    </strong>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="p-4 rounded-[1.5px] bg-ueh-mint-soft dark:bg-teal-950/50 border border-teal-200/70 dark:border-teal-900">
            <div className="text-xs font-bold text-ueh-teal dark:text-teal-300 mb-1">
              {tr('Nhận định', 'Insights')}
            </div>
            <p className="text-xs text-slate-800 dark:text-slate-200 leading-relaxed">{analysis.adviceText}</p>
          </div>

          <div className={`${cardCls} p-5`}>
            <div className="flex items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-[#EAEAEA] dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {tr('Giảng viên', 'Lecturer')}
              </h3>
              {lecturer && (
                <button
                  onClick={onOpenLecturers}
                  className="text-xs text-ueh-teal dark:text-teal-400 hover:text-[#F26522] dark:hover:text-orange-400 font-semibold transition-colors cursor-pointer"
                >
                  {tr('Hồ sơ', 'Profile')}
                </button>
              )}
            </div>
            {lecturer ? (
              (() => {
                const ease = getLecturerEaseMeta(lecturer.Difficulty_Rating, lang);
                return (
                  <>
                    <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 flex flex-wrap items-center gap-1.5">
                      <span>{lecturer.Full_Name}</span>
                      <span className="text-ueh-orange">
                        {'★'.repeat(ease.rating)}
                        {'☆'.repeat(5 - ease.rating)}
                      </span>
                      <span className={`font-semibold ${ease.colorClass}`}>
                        {ease.rating}/5 · {ease.label}
                      </span>
                    </div>
                    {lecturer.Tags && (
                      <div className="text-[11px] text-ueh-teal dark:text-teal-400 mt-1">
                        {lecturer.Tags.split(',')
                          .map((t) => localizeLecturerTag(t.trim(), lang))
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    )}
                    <div className="mt-3 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed bg-slate-50 dark:bg-slate-800/60 p-3 rounded-[1.5px]">
                      {lecturer.High_Score_Tips || tr('Chưa có ghi chú.', 'No notes yet.')}
                    </div>
                  </>
                );
              })()
            ) : (
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {tr('Chưa gắn giảng viên.', 'No lecturer assigned.')}{' '}
                <button
                  onClick={() => onEditCourseMeta(course)}
                  className="text-ueh-teal dark:text-teal-400 hover:text-[#F26522] dark:hover:text-orange-400 font-semibold transition-colors cursor-pointer"
                >
                  {tr('Chọn', 'Select')}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ScenarioRow({
  label,
  reqVal,
  achievedLabel,
  highlight,
}: {
  label: string;
  reqVal: number | null;
  achievedLabel: string;
  highlight?: boolean;
}) {
  let text = '—';
  let color = 'text-slate-700 dark:text-slate-300';
  if (reqVal !== null) {
    if (reqVal > 10) {
      text = '> 10.0';
      color = 'text-ueh-danger dark:text-red-400';
    } else if (reqVal <= 0) {
      text = achievedLabel;
      color = 'text-ueh-mint dark:text-teal-400';
    } else {
      text = `${reqVal.toFixed(2)} / 10`;
      color =
        reqVal > 8.5
          ? 'text-ueh-orange dark:text-orange-400'
          : reqVal > 6.5
          ? 'text-ueh-info dark:text-sky-400'
          : 'text-ueh-mint dark:text-teal-400';
    }
  }
  return (
    <div
      className={`flex items-center justify-between py-1.5 ${
        highlight ? 'font-semibold border-b border-slate-100 dark:border-slate-800 pb-2' : ''
      }`}
    >
      <span className="text-slate-600 dark:text-slate-400">{label}</span>
      <span className={`tabular-nums font-semibold ${color}`}>{text}</span>
    </div>
  );
}
