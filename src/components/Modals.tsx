import React, { useState } from 'react';
import { Lock, X } from 'lucide-react';
import {
  Course,
  ExamFormatType,
  Lecturer,
  ProgressWeightMode,
  Semester,
  SemesterStatus,
  StudentProfile,
  StudyPlan,
  StudyPlanType,
} from '../types/academic';
import {
  approx10From4,
  approx4From10,
  EXAM_FORMATS,
  FINAL_EXAM_GRADING_PRESETS,
  formatCourseDisplayName,
  getExamFormatMeta,
  localizeExamFormat,
  localizeFinalGradingPreset,
  localizeLecturerTag,
  localizeStudyPlanType,
  QUICK_TAGS,
  resolveProgressWeightMode,
  UEH_MEMBER_SCHOOLS,
} from '../utils/uehGrading';
import { useAppLanguage } from '../utils/i18n';

const INPUT_CLS =
  'w-full px-3 py-1.5 rounded-[1.5px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:border-ueh-teal focus:outline-none text-sm';
const LABEL_CLS = 'block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1';
const BTN_CANCEL_CLS =
  'px-4 py-2 rounded-[1.5px] bg-[#C9302C] hover:bg-[#AC2925] text-white text-xs font-semibold transition-colors cursor-pointer';

function ModalShell({
  title,
  onClose,
  size = 'md',
  children,
}: {
  title: string;
  onClose: () => void;
  size?: 'md' | 'lg';
  children: React.ReactNode;
}) {
  const { tr } = useAppLanguage();
  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`bg-white dark:bg-slate-900 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 ${
          size === 'lg' ? 'max-w-2xl' : 'max-w-xl'
        } w-full shadow-md max-h-[calc(100dvh-1.5rem)] flex flex-col overflow-hidden`}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-3 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#DCDCDC] dark:border-slate-700 shrink-0">
          <h3 className="text-[15px] font-bold text-[#333333] dark:text-slate-100">{title}</h3>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            aria-label={tr('Đóng', 'Close')}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-5 py-4 overflow-y-auto min-h-0 flex-1">{children}</div>
      </div>
    </div>
  );
}

export function SemesterModal({
  initial,
  onClose,
  onSave,
}: {
  initial?: Semester | null;
  onClose: () => void;
  onSave: (sem: Omit<Semester, 'Semester_ID'>, existingId?: string) => void;
}) {
  const { tr } = useAppLanguage();
  const [name, setName] = useState(initial?.Semester_Name ?? '');
  const [year, setYear] = useState(initial?.Academic_Year ?? '2026-2027');
  const [gpa4, setGpa4] = useState(initial?.Target_GPA_4 ?? 3.6);
  const [gpa10, setGpa10] = useState(initial?.Target_GPA_10 ?? 8.5);
  const [status, setStatus] = useState<SemesterStatus>(initial?.Status ?? 'Active');
  const [note, setNote] = useState(initial?.Note ?? '');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave(
      {
        Semester_Name: name.trim(),
        Academic_Year: year.trim(),
        Target_GPA_4: gpa4,
        Target_GPA_10: gpa10,
        Status: status,
        Note: note.trim(),
      },
      initial?.Semester_ID
    );
  };

  return (
    <ModalShell
      title={initial ? tr('Sửa Học kỳ', 'Edit Semester') : tr('Thêm Học kỳ', 'Add Semester')}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="modal-sem-name" className={LABEL_CLS}>
              {tr('Tên học kỳ', 'Semester name')} <span className="text-ueh-danger dark:text-red-400">*</span>
            </label>
            <input
              id="modal-sem-name"
              name="semesterName"
              type="text"
              autoComplete="off"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={tr('VD: HK Đầu 2027', 'e.g. Semester 1 2027')}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label htmlFor="modal-sem-year" className={LABEL_CLS}>{tr('Năm học', 'Academic year')}</label>
            <input
              id="modal-sem-year"
              name="academicYear"
              type="text"
              autoComplete="off"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              placeholder="2026-2027"
              className={INPUT_CLS}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="modal-sem-gpa4" className={LABEL_CLS}>{tr('Mục tiêu Hệ 4', 'Target 4.0 Scale')}</label>
            <input
              id="modal-sem-gpa4"
              name="targetGpa4"
              type="number"
              min={0}
              max={4}
              step={0.05}
              value={gpa4}
              onChange={(e) => {
                const v = Number(e.target.value);
                setGpa4(v);
                setGpa10(approx10From4(v));
              }}
              className={`${INPUT_CLS} tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="modal-sem-gpa10" className={LABEL_CLS}>{tr('Mục tiêu Hệ 10', 'Target 10-pt Scale')}</label>
            <input
              id="modal-sem-gpa10"
              name="targetGpa10"
              type="number"
              min={0}
              max={10}
              step={0.1}
              value={gpa10}
              onChange={(e) => {
                const v = Number(e.target.value);
                setGpa10(v);
                setGpa4(approx4From10(v));
              }}
              className={`${INPUT_CLS} tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="modal-sem-status" className={LABEL_CLS}>{tr('Trạng thái', 'Status')}</label>
            <select
              id="modal-sem-status"
              name="semesterStatus"
              value={status}
              onChange={(e) => setStatus(e.target.value as SemesterStatus)}
              className={INPUT_CLS}
            >
              <option value="Active">{tr('Đang học', 'Active')}</option>
              <option value="Completed">{tr('Đã hoàn thành', 'Completed')}</option>
              <option value="Planned">{tr('Dự kiến', 'Planned')}</option>
              <option value="Archived">{tr('Lưu trữ', 'Archived')}</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="modal-sem-note" className={LABEL_CLS}>{tr('Ghi chú', 'Notes')}</label>
          <input
            id="modal-sem-note"
            name="semesterNote"
            type="text"
            autoComplete="off"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className={INPUT_CLS}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={BTN_CANCEL_CLS}>
            {tr('Hủy', 'Cancel')}
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-[1.5px] bg-ueh-orange hover:bg-[#d95314] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            {tr('Lưu', 'Save')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function CourseModal({
  initial,
  semesters,
  lecturers,
  existingCourses,
  defaultSemesterId,
  onClose,
  onSave,
}: {
  initial?: Course | null;
  semesters: Semester[];
  lecturers: Lecturer[];
  existingCourses: Course[];
  defaultSemesterId: string;
  onClose: () => void;
  onSave: (course: Omit<Course, 'Course_ID'>, existingId?: string) => void;
}) {
  const { lang, tr } = useAppLanguage();
  const [name, setName] = useState(initial?.Course_Name ?? '');
  const [code, setCode] = useState(initial?.Course_Code ?? '');
  const [semId, setSemId] = useState(
    initial?.Semester_ID ?? (defaultSemesterId !== 'ALL' ? defaultSemesterId : semesters[semesters.length - 1]?.Semester_ID ?? '')
  );
  const [credits, setCredits] = useState(initial?.Credits ?? 3);
  const [target, setTarget] = useState(initial?.Target_Score_10 ?? 8.5);
  const [pw, setPw] = useState(initial?.Progress_Weight ?? 50);
  const [fw, setFw] = useState(initial?.Final_Weight ?? 50);
  const [lecId, setLecId] = useState(initial?.Lecturer_ID ?? '');
  const [retakeOf, setRetakeOf] = useState(initial?.Retake_Of_ID ?? '');
  const [resourceLink, setResourceLink] = useState(initial?.Resource_Link ?? '');
  const [excludeGpa, setExcludeGpa] = useState(initial?.Exclude_GPA ?? false);
  const [progressWeightMode, setProgressWeightMode] = useState<ProgressWeightMode>(
    initial ? resolveProgressWeightMode(initial) : 'inner_pct'
  );
  const [examFormat, setExamFormat] = useState<ExamFormatType | ''>(initial?.Exam_Format ?? '');
  const [examFormatCustom, setExamFormatCustom] = useState(initial?.Exam_Format_Custom ?? '');
  const [finalExamGradingMethod, setFinalExamGradingMethod] = useState(
    initial?.Final_Exam_Grading_Method ?? ''
  );

  const invalidWeight = Math.abs(pw + fw - 100) > 0.01;
  const otherCourses = existingCourses.filter((c) => !initial || c.Course_ID !== initial.Course_ID);
  const selectedFormatMeta = getExamFormatMeta(examFormat, examFormatCustom, lang);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || invalidWeight) return;
    onSave(
      {
        Semester_ID: semId,
        Course_Code: code.trim(),
        Course_Name: name.trim(),
        Credits: Math.max(1, Math.round(credits)),
        Lecturer_ID: lecId,
        Progress_Weight: pw,
        Final_Weight: fw,
        Final_Exam_Score: initial ? initial.Final_Exam_Score : null,
        Target_Score_10: Math.min(10, Math.max(0, target)),
        Exclude_GPA: excludeGpa,
        Status: initial?.Status ?? 'Active',
        Resource_Link: resourceLink.trim(),
        Retake_Of_ID: retakeOf,
        Progress_Equal_Mode: progressWeightMode === 'equal',
        Progress_Weight_Mode: progressWeightMode,
        Exam_Date: initial?.Exam_Date,
        Exam_Time: initial?.Exam_Time,
        Exam_Room: initial?.Exam_Room,
        Exam_Duration_Min: initial?.Exam_Duration_Min,
        Exam_Format: examFormat,
        Exam_Format_Custom: examFormat === 'Khác' ? examFormatCustom.trim() : '',
        Final_Exam_Grading_Method: finalExamGradingMethod.trim(),
      },
      initial?.Course_ID
    );
  };

  return (
    <ModalShell
      title={initial ? tr('Sửa Học phần', 'Edit Course') : tr('Thêm Học phần', 'Add Course')}
      onClose={onClose}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-3 text-sm">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="sm:col-span-2">
            <label htmlFor="modal-course-name" className={LABEL_CLS}>
              {tr('Tên học phần', 'Course name')} <span className="text-ueh-danger dark:text-red-400">*</span>
            </label>
            <input
              id="modal-course-name"
              name="courseName"
              type="text"
              autoComplete="off"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={tr('VD: Phân tích dữ liệu kinh doanh', 'e.g. Business Data Analytics')}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label htmlFor="modal-course-code" className={LABEL_CLS}>{tr('Mã lớp học phần', 'Course code')}</label>
            <input
              id="modal-course-code"
              name="courseCode"
              type="text"
              autoComplete="off"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="26D1BIT50502001"
              className={INPUT_CLS}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div>
            <label htmlFor="modal-course-credits" className={LABEL_CLS}>
              {tr('Số tín chỉ', 'Credits')} <span className="text-ueh-danger dark:text-red-400">*</span>
            </label>
            <input
              id="modal-course-credits"
              name="courseCredits"
              type="number"
              min={1}
              max={15}
              step={1}
              required
              value={credits}
              onChange={(e) => setCredits(Number(e.target.value))}
              className={`${INPUT_CLS} tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="modal-course-target" className={LABEL_CLS}>{tr('Mục tiêu thang 10', 'Target 10-pt')}</label>
            <input
              id="modal-course-target"
              name="courseTarget"
              type="number"
              min={0}
              max={10}
              step={0.1}
              required
              value={target}
              onChange={(e) => setTarget(Number(e.target.value))}
              className={`${INPUT_CLS} tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="modal-course-pw" className={LABEL_CLS}>{tr('Quá trình (%)', 'Progress (%)')}</label>
            <input
              id="modal-course-pw"
              name="courseProgressWeight"
              type="number"
              min={0}
              max={100}
              required
              value={pw}
              onChange={(e) => setPw(Number(e.target.value))}
              className={`${INPUT_CLS} tabular-nums`}
            />
          </div>
          <div>
            <label htmlFor="modal-course-fw" className={LABEL_CLS}>{tr('Cuối kỳ (%)', 'Final Exam (%)')}</label>
            <input
              id="modal-course-fw"
              name="courseFinalWeight"
              type="number"
              min={0}
              max={100}
              required
              value={fw}
              onChange={(e) => setFw(Number(e.target.value))}
              className={`${INPUT_CLS} tabular-nums`}
            />
          </div>
        </div>

        {invalidWeight && (
          <div className="text-xs font-semibold text-ueh-danger dark:text-red-400">
            {tr(
              `Tổng trọng số Quá trình + Cuối kỳ phải bằng 100% (${pw + fw}%).`,
              `Total Progress + Final weight must equal 100% (${pw + fw}%).`
            )}
          </div>
        )}
        {pw > 70 && (
          <div className="text-xs font-medium text-amber-700 dark:text-amber-400">
            {tr('Lưu ý: Điểm quá trình không vượt quá 70%.', 'Note: Progress weight normally does not exceed 70%.')}
          </div>
        )}

        <div>
          <label htmlFor="modal-course-pw-mode" className={LABEL_CLS}>{tr('Cách tính tổng % Điểm quá trình', 'Progress calculation mode')}</label>
          <select
            id="modal-course-pw-mode"
            name="progressWeightMode"
            value={progressWeightMode}
            onChange={(e) => setProgressWeightMode(e.target.value as ProgressWeightMode)}
            aria-label={tr('Cách tính tổng % Điểm quá trình', 'Progress calculation mode')}
            className={INPUT_CLS}
          >
            <option value="inner_pct">{tr('Theo 100% khối QT', 'Scaled to 100% of Progress')}</option>
            <option value="course_pct">
              {tr(`Theo ${pw}% toàn môn`, `By ${pw}% of total course`)}
            </option>
            <option value="equal">{tr('Chia đều', 'Equal weight')}</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div>
            <label htmlFor="modal-course-sem" className={LABEL_CLS}>
              {tr('Học kỳ', 'Semester')} <span className="text-ueh-danger dark:text-red-400">*</span>
            </label>
            <select
              id="modal-course-sem"
              name="courseSemesterId"
              value={semId}
              onChange={(e) => setSemId(e.target.value)}
              className={INPUT_CLS}
            >
              {semesters.map((s) => (
                <option key={s.Semester_ID} value={s.Semester_ID}>
                  {s.Semester_Name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="modal-course-lec" className={LABEL_CLS}>{tr('Giảng viên', 'Lecturer')}</label>
            <select
              id="modal-course-lec"
              name="courseLecturerId"
              value={lecId}
              onChange={(e) => setLecId(e.target.value)}
              className={INPUT_CLS}
            >
              <option value="">{tr('-- Chưa chọn --', '-- None --')}</option>
              {lecturers.map((l) => (
                <option key={l.Lecturer_ID} value={l.Lecturer_ID}>
                  {l.Full_Name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="modal-course-retake" className={LABEL_CLS}>{tr('Học cải thiện cho', 'Retake / Improve for')}</label>
            <select
              id="modal-course-retake"
              name="courseRetakeOf"
              value={retakeOf}
              onChange={(e) => setRetakeOf(e.target.value)}
              className={INPUT_CLS}
            >
              <option value="">{tr('-- Không --', '-- None --')}</option>
              {otherCourses.map((oc) => (
                <option key={oc.Course_ID} value={oc.Course_ID}>
                  {formatCourseDisplayName(oc)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="p-3 rounded-[1.5px] bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
              {tr('Kế hoạch Thi kết thúc học phần', 'Final Exam Plan')}
            </span>
            <select
              id="modal-course-final-preset"
              name="finalExamGradingPreset"
              value=""
              onChange={(e) => {
                if (e.target.value) setFinalExamGradingMethod(localizeFinalGradingPreset(e.target.value, lang));
              }}
              aria-label={tr('Chọn nhanh cách tính điểm cuối kỳ', 'Quick select final exam grading method')}
              className="text-[11px] px-2 py-1 rounded-[1.5px] border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 focus:border-ueh-teal focus:outline-none max-w-[230px]"
            >
              <option value="">{tr('Chọn mẫu cách tính điểm...', 'Select preset...')}</option>
              {FINAL_EXAM_GRADING_PRESETS.map((preset) => (
                <option key={preset} value={preset}>
                  {localizeFinalGradingPreset(preset, lang)}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label htmlFor="modal-course-exam-format" className={LABEL_CLS}>{tr('Hình thức thi', 'Exam format')}</label>
              <div className="flex items-center gap-2">
                {selectedFormatMeta && (
                  <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${selectedFormatMeta.dotClass}`} />
                )}
                <select
                  id="modal-course-exam-format"
                  name="courseExamFormat"
                  value={examFormat}
                  onChange={(e) => setExamFormat(e.target.value as ExamFormatType | '')}
                  className={INPUT_CLS}
                >
                  <option value="">{tr('-- Chưa xác định --', '-- Not specified --')}</option>
                  {EXAM_FORMATS.map((fmt) => (
                    <option key={fmt} value={fmt}>
                      {localizeExamFormat(fmt, lang)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label htmlFor="modal-course-final-rule" className={LABEL_CLS}>{tr('Cách tính điểm cuối kỳ', 'Final exam grading rule')}</label>
              <input
                id="modal-course-final-rule"
                name="finalExamGradingMethod"
                type="text"
                autoComplete="off"
                value={finalExamGradingMethod}
                onChange={(e) => setFinalExamGradingMethod(e.target.value)}
                placeholder={tr('VD: Đề đóng · 40% LT + 60% SQL', 'e.g. Closed book · 40% Theory + 60% Lab')}
                className={`${INPUT_CLS} text-xs`}
              />
            </div>
          </div>

          {examFormat === 'Khác' && (
            <div>
              <label htmlFor="modal-course-exam-custom" className={LABEL_CLS}>
                {tr('Nhập hình thức thi khác', 'Enter custom exam format')} <span className="text-ueh-danger dark:text-red-400">*</span>
              </label>
              <input
                id="modal-course-exam-custom"
                name="examFormatCustom"
                type="text"
                autoComplete="off"
                required
                value={examFormatCustom}
                onChange={(e) => setExamFormatCustom(e.target.value)}
                placeholder={tr('VD: Vấn đáp, Đồ án...', 'e.g. Oral exam, Project...')}
                className={INPUT_CLS}
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
          <div>
            <label htmlFor="modal-course-resource-link" className={LABEL_CLS}>{tr('Tài liệu học tập', 'Study resource link')}</label>
            <input
              id="modal-course-resource-link"
              name="resourceLink"
              type="text"
              autoComplete="url"
              value={resourceLink}
              onChange={(e) => setResourceLink(e.target.value)}
              placeholder={tr('Nhập URL', 'Enter URL')}
              className={`${INPUT_CLS} text-xs`}
            />
          </div>
          <label
            htmlFor="modal-course-exclude-gpa"
            className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none py-1.5"
          >
            <input
              id="modal-course-exclude-gpa"
              name="excludeGpa"
              type="checkbox"
              checked={excludeGpa}
              onChange={(e) => setExcludeGpa(e.target.checked)}
              className="accent-[#0075FF] shrink-0"
            />
            <span>{tr('Môn điều kiện - Không tính GPA (GDTC, GDQP...)', 'Conditional course - Excluded from GPA (PE, Defense...)')}</span>
          </label>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className={BTN_CANCEL_CLS}>
            {tr('Hủy', 'Cancel')}
          </button>
          <button
            type="submit"
            disabled={invalidWeight}
            className="px-4 py-2 rounded-[1.5px] bg-ueh-orange hover:bg-[#d95314] disabled:opacity-45 disabled:hover:bg-ueh-orange text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            {tr('Lưu', 'Save')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function LecturerModal({
  initial,
  onClose,
  onSave,
}: {
  initial?: Lecturer | null;
  onClose: () => void;
  onSave: (lec: Omit<Lecturer, 'Lecturer_ID'>, existingId?: string) => void;
}) {
  const { lang, tr } = useAppLanguage();
  const [name, setName] = useState(initial?.Full_Name ?? '');
  const [dept, setDept] = useState(initial?.Department ?? '');
  const [email, setEmail] = useState(initial?.Email ?? '');
  const [rating, setRating] = useState(initial?.Difficulty_Rating ?? 3);
  const [selectedTags, setSelectedTags] = useState<string[]>(
    initial?.Tags ? initial.Tags.split(',').map((t) => t.trim()).filter(Boolean) : []
  );
  const [reviews, setReviews] = useState(initial?.Senior_Reviews ?? '');
  const [tips, setTips] = useState(initial?.High_Score_Tips ?? '');

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave(
      {
        Full_Name: name.trim(),
        Department: dept.trim(),
        Email: email.trim(),
        Difficulty_Rating: rating,
        Tags: selectedTags.join(', '),
        Senior_Reviews: reviews.trim(),
        High_Score_Tips: tips.trim(),
      },
      initial?.Lecturer_ID
    );
  };

  return (
    <ModalShell
      title={initial ? tr('Sửa Giảng viên', 'Edit Lecturer') : tr('Thêm Giảng viên', 'Add Lecturer')}
      onClose={onClose}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-3 text-sm">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="modal-lec-name" className={LABEL_CLS}>
              {tr('Họ và tên', 'Full name')} <span className="text-ueh-danger dark:text-red-400">*</span>
            </label>
            <input
              id="modal-lec-name"
              name="lecturerName"
              type="text"
              autoComplete="name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={tr('TS. Nguyễn Văn A', 'Dr. Nguyen Van A')}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label htmlFor="modal-lec-dept" className={LABEL_CLS}>{tr('Khoa / Bộ môn', 'Faculty / Department')}</label>
            <input
              id="modal-lec-dept"
              name="lecturerDepartment"
              type="text"
              autoComplete="organization"
              value={dept}
              onChange={(e) => setDept(e.target.value)}
              placeholder={tr('Khoa BIT...', 'School of BIT...')}
              className={INPUT_CLS}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="modal-lec-email" className={LABEL_CLS}>Email</label>
            <input
              id="modal-lec-email"
              name="lecturerEmail"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@ueh.edu.vn"
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label htmlFor="modal-lec-rating" className={LABEL_CLS}>{tr('Độ dễ (1–5 sao)', 'Ease Rating (1–5 stars)')}</label>
            <select
              id="modal-lec-rating"
              name="lecturerRating"
              value={rating}
              onChange={(e) => setRating(Number(e.target.value))}
              className={INPUT_CLS}
            >
              <option value={1}>1★ {tr('Khó', 'Hard')}</option>
              <option value={2}>2★ {tr('Hơi khó', 'Fairly hard')}</option>
              <option value={3}>3★ {tr('Bình thường', 'Moderate')}</option>
              <option value={4}>4★ {tr('Hơi dễ', 'Fairly easy')}</option>
              <option value={5}>5★ {tr('Dễ', 'Easy')}</option>
            </select>
          </div>
        </div>

        <div>
          <div className={LABEL_CLS}>{tr('Thẻ đặc điểm', 'Tags')}</div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_TAGS.map((tag) => {
              const active = selectedTags.includes(tag);
              return (
                <button
                  type="button"
                  key={tag}
                  onClick={() => toggleTag(tag)}
                  className={`px-2 py-1 rounded-[1.5px] text-xs font-medium border transition-colors cursor-pointer ${
                    active
                      ? 'bg-ueh-teal hover:bg-[#004c54] text-white border-ueh-teal'
                      : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300'
                  }`}
                >
                  {localizeLecturerTag(tag, lang)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div>
            <label htmlFor="modal-lec-reviews" className={LABEL_CLS}>{tr('Nhận xét khóa trước', 'Senior student reviews')}</label>
            <textarea
              id="modal-lec-reviews"
              name="lecturerReviews"
              rows={2}
              value={reviews}
              onChange={(e) => setReviews(e.target.value)}
              placeholder={tr('Kinh nghiệm học & thi...', 'Study & exam experience...')}
              className={`${INPUT_CLS} text-xs`}
            />
          </div>
          <div>
            <label htmlFor="modal-lec-tips" className={LABEL_CLS}>{tr('Chiến lược ăn điểm cao', 'High-score strategy')}</label>
            <textarea
              id="modal-lec-tips"
              name="lecturerTips"
              rows={2}
              value={tips}
              onChange={(e) => setTips(e.target.value)}
              placeholder={tr('- Lưu ý trọng tâm...', '- Key focus notes...')}
              className={`${INPUT_CLS} text-xs`}
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className={BTN_CANCEL_CLS}>
            {tr('Hủy', 'Cancel')}
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-[1.5px] bg-ueh-orange hover:bg-[#d95314] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            {tr('Lưu', 'Save')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function StudentProfileModal({
  profile,
  accountEmail = '',
  lockProfileIdentity = false,
  onClose,
  onSave,
}: {
  profile: StudentProfile;
  accountEmail?: string;
  lockProfileIdentity?: boolean;
  onClose: () => void;
  onSave: (next: StudentProfile) => void;
}) {
  const { lang, tr } = useAppLanguage();
  const lockedEmail = (accountEmail || profile.email || '').trim();
  const isEmailLocked = Boolean(lockedEmail);
  const isFullNameLocked = Boolean(lockProfileIdentity && profile.fullName.trim());
  const isStudentIdLocked = Boolean(lockProfileIdentity && profile.studentId.trim());
  const isMajorLocked = Boolean(lockProfileIdentity && profile.major.trim());
  const isClassLocked = Boolean(lockProfileIdentity && profile.className.trim());
  const isCohortLocked = Boolean(lockProfileIdentity && profile.cohort.trim());
  const isFacultyLocked = Boolean(lockProfileIdentity && profile.faculty.trim());
  const areClassAndCohortLocked = isClassLocked && isCohortLocked;
  const anyFieldLocked =
    isEmailLocked ||
    isFullNameLocked ||
    isStudentIdLocked ||
    isMajorLocked ||
    isClassLocked ||
    isCohortLocked ||
    isFacultyLocked;
  const allFieldsLocked =
    isEmailLocked &&
    isFullNameLocked &&
    isStudentIdLocked &&
    isMajorLocked &&
    isClassLocked &&
    isCohortLocked &&
    isFacultyLocked;

  const [fullName, setFullName] = useState(profile.fullName);
  const [studentId, setStudentId] = useState(profile.studentId);
  const [major, setMajor] = useState(profile.major);
  const [className, setClassName] = useState(profile.className);
  const [cohort, setCohort] = useState(profile.cohort);
  const [email, setEmail] = useState(lockedEmail || profile.email);
  const [faculty, setFaculty] = useState(profile.faculty);

  const LOCKED_INPUT_CLS =
    'w-full px-3 py-1.5 rounded-[1.5px] border border-[#D4D4D4] bg-[#F5F5F5] text-[#555555] cursor-not-allowed focus:outline-none text-sm';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (allFieldsLocked) {
      onClose();
      return;
    }
    if (!fullName.trim() || (!isEmailLocked && !email.trim())) return;
    onSave({
      fullName: isFullNameLocked ? profile.fullName : fullName.trim(),
      studentId: isStudentIdLocked ? profile.studentId : studentId.trim(),
      major: isMajorLocked ? profile.major : major.trim(),
      className: isClassLocked ? profile.className : className.trim(),
      cohort: isCohortLocked ? profile.cohort : cohort.trim(),
      email: isEmailLocked ? lockedEmail : email.trim(),
      faculty: isFacultyLocked ? profile.faculty : faculty.trim(),
    });
  };

  return (
    <ModalShell title={tr('Hồ sơ Sinh viên', 'Student Profile')} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4 text-sm">
        {anyFieldLocked && (
          <div className="px-3 py-2 bg-[#F8FAFB] border border-[#DCE5EA] text-[11.5px] text-[#3E556B] flex items-start gap-2 rounded-[1.5px]">
            <Lock className="w-3.5 h-3.5 text-[#005F69] shrink-0 mt-0.5" />
            <span>
              {tr(
                'Các thông tin đã nhập sẽ được khóa cố định để tránh trùng lặp và hỗ trợ tìm bạn bè. Những mục chưa điền vẫn có thể cập nhật bổ sung.',
                'Completed fields are permanently locked to prevent duplicates and support friend lookup. Any blank fields can still be filled in.'
              )}
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="modal-profile-fullname" className={`${LABEL_CLS} flex items-center gap-1`}>
              <span>
                {tr('Họ và tên', 'Full name')} <span className="text-ueh-danger dark:text-red-400">*</span>
              </span>
              {isFullNameLocked && <Lock className="w-3 h-3 text-[#777777]" />}
            </label>
            <input
              id="modal-profile-fullname"
              name="fullName"
              type="text"
              autoComplete="name"
              required
              disabled={isFullNameLocked}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={isFullNameLocked ? LOCKED_INPUT_CLS : INPUT_CLS}
            />
          </div>
          <div>
            <label htmlFor="modal-profile-studentid" className={`${LABEL_CLS} flex items-center gap-1`}>
              <span>
                {tr('MSSV', 'Student ID')} <span className="text-ueh-danger dark:text-red-400">*</span>
              </span>
              {isStudentIdLocked && <Lock className="w-3 h-3 text-[#777777]" />}
            </label>
            <input
              id="modal-profile-studentid"
              name="studentId"
              type="text"
              autoComplete="off"
              required
              disabled={isStudentIdLocked}
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              className={`${isStudentIdLocked ? LOCKED_INPUT_CLS : INPUT_CLS} tabular-nums`}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label htmlFor="modal-profile-major" className={`${LABEL_CLS} flex items-center gap-1`}>
              <span>
                {tr('Ngành học', 'Major')} <span className="text-ueh-danger dark:text-red-400">*</span>
              </span>
              {isMajorLocked && <Lock className="w-3 h-3 text-[#777777]" />}
            </label>
            <input
              id="modal-profile-major"
              name="major"
              type="text"
              autoComplete="off"
              required
              disabled={isMajorLocked}
              value={major}
              onChange={(e) => setMajor(e.target.value)}
              className={isMajorLocked ? LOCKED_INPUT_CLS : INPUT_CLS}
            />
          </div>
          <div>
            <label htmlFor="modal-profile-class" className={`${LABEL_CLS} flex items-center gap-1`}>
              <span>{tr('Lớp / Khóa', 'Class / Cohort')}</span>
              {areClassAndCohortLocked && <Lock className="w-3 h-3 text-[#777777]" />}
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                id="modal-profile-class"
                name="className"
                type="text"
                autoComplete="off"
                disabled={isClassLocked}
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder="IC001"
                aria-label={tr('Lớp', 'Class')}
                className={`${isClassLocked ? LOCKED_INPUT_CLS : INPUT_CLS} px-2.5 text-xs`}
              />
              <input
                id="modal-profile-cohort"
                name="cohort"
                type="text"
                autoComplete="off"
                disabled={isCohortLocked}
                value={cohort}
                onChange={(e) => setCohort(e.target.value)}
                placeholder="K50"
                aria-label={tr('Khóa', 'Cohort')}
                className={`${isCohortLocked ? LOCKED_INPUT_CLS : INPUT_CLS} px-2.5 text-xs`}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="modal-profile-email" className={`${LABEL_CLS} flex items-center gap-1`}>
              <span>
                {tr('Email', 'Email')} <span className="text-ueh-danger dark:text-red-400">*</span>
              </span>
              {isEmailLocked && <Lock className="w-3 h-3 text-[#777777]" />}
            </label>
            <input
              id="modal-profile-email"
              name="email"
              type="email"
              autoComplete="email"
              required
              disabled={isEmailLocked}
              value={isEmailLocked ? lockedEmail : email}
              onChange={(e) => setEmail(e.target.value)}
              className={`${isEmailLocked ? LOCKED_INPUT_CLS : INPUT_CLS} text-xs`}
            />
          </div>
          <div>
            <label htmlFor="modal-profile-faculty" className={`${LABEL_CLS} flex items-center gap-1`}>
              <span>{tr('Thuộc Trường thành viên / Phân hiệu', 'Member School / Branch Campus')}</span>
              {isFacultyLocked && <Lock className="w-3 h-3 text-[#777777]" />}
            </label>
            <select
              id="modal-profile-faculty"
              name="faculty"
              disabled={isFacultyLocked}
              value={faculty}
              onChange={(e) => setFaculty(e.target.value)}
              className={`${isFacultyLocked ? LOCKED_INPUT_CLS : INPUT_CLS} text-xs`}
            >
              <option value="">
                {tr(
                  '-- Chọn Trường thành viên / Phân hiệu --',
                  '-- Select Member School / Branch Campus --'
                )}
              </option>
              {faculty && !UEH_MEMBER_SCHOOLS.some((item) => item.value === faculty) && (
                <option value={faculty}>{faculty}</option>
              )}
              {UEH_MEMBER_SCHOOLS.map((item) => (
                <option key={item.value} value={item.value}>
                  {lang === 'en' ? item.en : item.vi}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          {allFieldsLocked ? (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {tr('Đóng', 'Close')}
            </button>
          ) : (
            <>
              <button type="button" onClick={onClose} className={BTN_CANCEL_CLS}>
                {tr('Hủy', 'Cancel')}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-[1.5px] bg-ueh-orange hover:bg-[#d95314] text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {tr('Lưu', 'Save')}
              </button>
            </>
          )}
        </div>
      </form>
    </ModalShell>
  );
}

export function StudyPlanModal({
  initial,
  courses,
  prefillDate,
  prefillCourseId,
  onClose,
  onSave,
}: {
  initial?: StudyPlan | null;
  courses: Course[];
  prefillDate?: string;
  prefillCourseId?: string;
  onClose: () => void;
  onSave: (plan: Omit<StudyPlan, 'Plan_ID'>, existingId?: string) => void;
}) {
  const { lang, tr } = useAppLanguage();
  const defaultDate = initial?.Plan_Date || prefillDate || new Date().toISOString().slice(0, 10);
  const defaultCourse =
    initial?.Course_ID || prefillCourseId || courses.find((c) => c.Status !== 'Completed')?.Course_ID || courses[0]?.Course_ID || '';

  const [courseId, setCourseId] = useState(defaultCourse);
  const [title, setTitle] = useState(initial?.Title ?? '');
  const [planDate, setPlanDate] = useState(defaultDate);
  const [startTime, setStartTime] = useState(initial?.Start_Time ?? '19:30');
  const [endTime, setEndTime] = useState(initial?.End_Time ?? '21:00');
  const [planType, setPlanType] = useState<StudyPlanType>(initial?.Plan_Type ?? 'Ôn thi');
  const [note, setNote] = useState(initial?.Note ?? '');

  return (
    <ModalShell
      title={initial ? tr('Sửa Buổi ôn tập', 'Edit Study Session') : tr('Thêm Buổi ôn tập', 'Add Study Session')}
      onClose={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim() || !planDate) return;
          onSave(
            {
              Course_ID: courseId,
              Title: title.trim(),
              Plan_Date: planDate,
              Start_Time: startTime || '19:30',
              End_Time: endTime || '21:00',
              Plan_Type: planType,
              Is_Done: initial?.Is_Done ?? false,
              Note: note.trim(),
            },
            initial?.Plan_ID
          );
        }}
        className="space-y-3.5 text-sm"
      >
        <div>
          <label htmlFor="modal-plan-course" className={LABEL_CLS}>{tr('Học phần', 'Course')}</label>
          <select
            id="modal-plan-course"
            name="planCourseId"
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            className={INPUT_CLS}
          >
            <option value="">{tr('-- Chung --', '-- General --')}</option>
            {courses.map((c) => (
              <option key={c.Course_ID} value={c.Course_ID}>
                {formatCourseDisplayName(c)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="modal-plan-title" className={LABEL_CLS}>
            {tr('Nội dung', 'Topic / Title')} <span className="text-ueh-danger dark:text-red-400">*</span>
          </label>
          <input
            id="modal-plan-title"
            name="planTitle"
            type="text"
            autoComplete="off"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={tr('VD: Ôn chương 4–5 & Giải đề', 'e.g. Review Ch. 4–5 & Practice tests')}
            className={INPUT_CLS}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="modal-plan-date" className={LABEL_CLS}>
              {tr('Ngày', 'Date')} <span className="text-ueh-danger dark:text-red-400">*</span>
            </label>
            <input
              id="modal-plan-date"
              name="planDate"
              type="date"
              required
              value={planDate}
              onChange={(e) => setPlanDate(e.target.value)}
              className={`${INPUT_CLS} tabular-nums text-xs`}
            />
          </div>
          <div>
            <label htmlFor="modal-plan-start" className={LABEL_CLS}>{tr('Từ', 'From')}</label>
            <input
              id="modal-plan-start"
              name="planStartTime"
              type="time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className={`${INPUT_CLS} tabular-nums text-xs`}
            />
          </div>
          <div>
            <label htmlFor="modal-plan-end" className={LABEL_CLS}>{tr('Đến', 'To')}</label>
            <input
              id="modal-plan-end"
              name="planEndTime"
              type="time"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className={`${INPUT_CLS} tabular-nums text-xs`}
            />
          </div>
        </div>

        <div>
          <label htmlFor="modal-plan-type" className={LABEL_CLS}>{tr('Phân loại', 'Category')}</label>
          <select
            id="modal-plan-type"
            name="planType"
            value={planType}
            onChange={(e) => setPlanType(e.target.value as StudyPlanType)}
            className={INPUT_CLS}
          >
            <option value="Ôn thi">{localizeStudyPlanType('Ôn thi', lang)}</option>
            <option value="Luyện đề">{localizeStudyPlanType('Luyện đề', lang)}</option>
            <option value="Làm bài">{localizeStudyPlanType('Làm bài', lang)}</option>
            <option value="Tổng hợp">{localizeStudyPlanType('Tổng hợp', lang)}</option>
          </select>
        </div>

        <div>
          <label htmlFor="modal-plan-note" className={LABEL_CLS}>{tr('Ghi chú', 'Notes')}</label>
          <textarea
            id="modal-plan-note"
            name="planNote"
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={tr('Trọng tâm ôn tập...', 'Key focus notes...')}
            className={`${INPUT_CLS} text-xs`}
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button type="button" onClick={onClose} className={BTN_CANCEL_CLS}>
            {tr('Hủy', 'Cancel')}
          </button>
          <button
            type="submit"
            className="px-4 py-2 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            {tr('Lưu', 'Save')}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

export function ExamScheduleModal({
  initialCourse,
  courses,
  onClose,
  onSave,
}: {
  initialCourse?: Course | null;
  courses: Course[];
  onClose: () => void;
  onSave: (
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
  ) => void;
}) {
  const { lang, tr } = useAppLanguage();
  const defaultCourse =
    initialCourse ||
    courses.find((c) => !c.Exam_Date && c.Status !== 'Completed') ||
    courses.find((c) => c.Status !== 'Completed') ||
    courses[0];

  const [courseId, setCourseId] = useState(defaultCourse?.Course_ID ?? '');
  const [examDate, setExamDate] = useState(defaultCourse?.Exam_Date ?? '');
  const [examTime, setExamTime] = useState(defaultCourse?.Exam_Time ?? '07:30');
  const [examRoom, setExamRoom] = useState(defaultCourse?.Exam_Room ?? '');
  const [examDuration, setExamDuration] = useState(defaultCourse?.Exam_Duration_Min ?? 90);
  const [examFormat, setExamFormat] = useState<ExamFormatType>(
    (defaultCourse?.Exam_Format as ExamFormatType) || 'Trắc nghiệm'
  );
  const [examFormatCustom, setExamFormatCustom] = useState(defaultCourse?.Exam_Format_Custom ?? '');
  const [finalExamGradingMethod, setFinalExamGradingMethod] = useState(
    defaultCourse?.Final_Exam_Grading_Method ?? ''
  );

  const handleSelectCourse = (nextId: string) => {
    setCourseId(nextId);
    const picked = courses.find((c) => c.Course_ID === nextId);
    if (picked) {
      setExamDate(picked.Exam_Date ?? '');
      setExamTime(picked.Exam_Time || '07:30');
      setExamRoom(picked.Exam_Room ?? '');
      setExamDuration(picked.Exam_Duration_Min ?? 90);
      setExamFormat((picked.Exam_Format as ExamFormatType) || 'Trắc nghiệm');
      setExamFormatCustom(picked.Exam_Format_Custom ?? '');
      setFinalExamGradingMethod(picked.Final_Exam_Grading_Method ?? '');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!courseId || !examDate) return;
    onSave(courseId, {
      Exam_Date: examDate,
      Exam_Time: examTime || '07:30',
      Exam_Room: examRoom.trim(),
      Exam_Duration_Min: Math.max(15, Number(examDuration) || 90),
      Exam_Format: examFormat,
      Exam_Format_Custom: examFormat === 'Khác' ? examFormatCustom.trim() : '',
      Final_Exam_Grading_Method: finalExamGradingMethod.trim(),
    });
  };

  return (
    <ModalShell
      title={initialCourse?.Exam_Date ? tr('Sửa Lịch thi', 'Edit Exam Schedule') : tr('Thêm Lịch thi', 'Add Exam Schedule')}
      onClose={onClose}
      size="lg"
    >
      {courses.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
          {tr('Vui lòng thêm ít nhất 1 học phần trước khi tạo lịch thi.', 'Please add at least 1 course before adding an exam schedule.')}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3 text-sm">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label htmlFor="modal-exam-course" className={LABEL_CLS}>
                {tr('Học phần', 'Course')} <span className="text-ueh-danger dark:text-red-400">*</span>
              </label>
              <select
                id="modal-exam-course"
                name="examCourseId"
                required
                value={courseId}
                disabled={Boolean(initialCourse)}
                onChange={(e) => handleSelectCourse(e.target.value)}
                className={`${INPUT_CLS} disabled:opacity-70`}
              >
                {courses.map((c) => (
                  <option key={c.Course_ID} value={c.Course_ID}>
                    {formatCourseDisplayName(c)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="modal-exam-duration" className={LABEL_CLS}>{tr('Thời lượng phút', 'Duration min')}</label>
              <input
                id="modal-exam-duration"
                name="examDuration"
                type="number"
                min={15}
                max={240}
                step={5}
                value={examDuration}
                onChange={(e) => setExamDuration(Number(e.target.value))}
                className={`${INPUT_CLS} tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label htmlFor="modal-exam-date" className={LABEL_CLS}>
                {tr('Ngày thi', 'Exam date')} <span className="text-ueh-danger dark:text-red-400">*</span>
              </label>
              <input
                id="modal-exam-date"
                name="examDate"
                type="date"
                required
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className={`${INPUT_CLS} tabular-nums text-xs`}
              />
            </div>
            <div>
              <label htmlFor="modal-exam-time" className={LABEL_CLS}>{tr('Giờ thi', 'Start time')}</label>
              <input
                id="modal-exam-time"
                name="examTime"
                type="time"
                value={examTime}
                onChange={(e) => setExamTime(e.target.value)}
                className={`${INPUT_CLS} tabular-nums text-xs`}
              />
            </div>
            <div>
              <label htmlFor="modal-exam-room" className={LABEL_CLS}>{tr('Phòng thi', 'Room')}</label>
              <input
                id="modal-exam-room"
                name="examRoom"
                type="text"
                autoComplete="off"
                value={examRoom}
                onChange={(e) => setExamRoom(e.target.value)}
                placeholder={tr('VD: B1.302 hoặc trống', 'e.g. B1.302 or leave blank')}
                className={INPUT_CLS}
              />
            </div>
          </div>

          <div>
            <div className={LABEL_CLS}>
              {tr('Hình thức thi', 'Exam format')} <span className="text-ueh-danger dark:text-red-400">*</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {EXAM_FORMATS.map((fmt) => {
                const meta = getExamFormatMeta(fmt, undefined, lang);
                const active = examFormat === fmt;
                return (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setExamFormat(fmt)}
                    className={`flex items-center gap-2 px-2.5 py-1.5 rounded-[1.5px] border text-left text-xs font-semibold transition-all cursor-pointer ${
                      active
                        ? `${meta?.tagClass || ''} ring-1 ring-current/30`
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${meta?.dotClass || 'bg-slate-400'}`} />
                    <span className="truncate">{localizeExamFormat(fmt, lang)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {examFormat === 'Khác' && (
            <div>
              <label htmlFor="modal-exam-format-custom" className={LABEL_CLS}>
                {tr('Nhập hình thức thi khác', 'Enter custom exam format')} <span className="text-ueh-danger dark:text-red-400">*</span>
              </label>
              <input
                id="modal-exam-format-custom"
                name="examFormatCustom"
                type="text"
                autoComplete="off"
                required
                value={examFormatCustom}
                onChange={(e) => setExamFormatCustom(e.target.value)}
                placeholder={tr('VD: Vấn đáp, Đồ án...', 'e.g. Oral exam, Project...')}
                className={INPUT_CLS}
              />
            </div>
          )}

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <label htmlFor="modal-exam-final-rule" className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {tr('Cách thức tính điểm bài thi cuối kỳ', 'Final exam grading rule')}
              </label>
              <select
                id="modal-exam-final-preset"
                name="examFinalPreset"
                value=""
                onChange={(e) => {
                  if (e.target.value) setFinalExamGradingMethod(localizeFinalGradingPreset(e.target.value, lang));
                }}
                aria-label={tr('Chọn nhanh cách tính điểm cuối kỳ', 'Quick select final exam grading method')}
                className="text-[11px] px-2 py-0.5 rounded-[1.5px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 focus:border-ueh-teal focus:outline-none max-w-[230px]"
              >
                <option value="">{tr('Chọn mẫu nhanh...', 'Select preset...')}</option>
                {FINAL_EXAM_GRADING_PRESETS.map((preset) => (
                  <option key={preset} value={preset}>
                    {localizeFinalGradingPreset(preset, lang)}
                  </option>
                ))}
              </select>
            </div>
            <input
              id="modal-exam-final-rule"
              name="finalExamGradingMethod"
              type="text"
              autoComplete="off"
              value={finalExamGradingMethod}
              onChange={(e) => setFinalExamGradingMethod(e.target.value)}
              placeholder={tr('VD: Đề đóng · 40% Lý thuyết + 60% Thực hành SQL', 'e.g. Closed book · 40% Theory + 60% Practical')}
              className={`${INPUT_CLS} text-xs`}
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button type="button" onClick={onClose} className={BTN_CANCEL_CLS}>
              {tr('Hủy', 'Cancel')}
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-[1.5px] bg-ueh-orange hover:bg-[#d95314] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {tr('Lưu lịch thi', 'Save exam')}
            </button>
          </div>
        </form>
      )}
    </ModalShell>
  );
}
