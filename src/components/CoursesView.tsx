import React, { useState } from 'react';
import {
  ArrowDownWideNarrow,
  ArrowUpRight,
  ExternalLink,
  Filter,
  LayoutGrid,
  Pencil,
  Trash2,
} from 'lucide-react';
import { AcademicMetrics, Course, PortalData, Semester } from '../types/academic';
import {
  convertScore10,
  fmtScore,
  formatCourseDisplayName,
  getExamFormatMeta,
  getLecturerEaseMeta,
  localizeSemesterStatus,
  normalizeResourceUrl,
} from '../utils/uehGrading';
import {
  MoodleBlockHeader,
  MoodleCourseBannerPattern,
  MoodleDropdown,
  MoodleNavigationBlock,
} from './MoodleBlocks';
import {
  MoodleEditSettingsIcon,
  MoodleGradesTableIcon,
  MoodleMyCoursesBlockIcon,
  MoodleOverviewAsteriskBlockIcon,
  MoodleQuizCheckIcon,
} from './MoodleIcons';
import { FloatingMenu } from './FloatingMenu';
import { useAppLanguage } from '../utils/i18n';

type CourseDisplayMode = 'cards' | 'board' | 'table';

interface CoursesViewProps {
  data: PortalData;
  metrics: AcademicMetrics;
  selectedSemesterId: string;
  onSelectSemester: (id: string) => void;
  onOpenDashboard?: () => void;
  onOpenCourse: (courseId: string) => void;
  onOpenCourseGrades?: (courseId: string) => void;
  onOpenCourseSection?: (courseId: string, sectionName: string) => void;
  onOpenCourseQuizzes?: (courseId: string) => void;
  onSelectQuiz?: (quizId: string) => void;
  onOpenSchedule?: () => void;
  onOpenLecturers?: () => void;
  onOpenSettings?: () => void;
  onAddSemester: () => void;
  onEditSemester: (sem: Semester) => void;
  onDeleteSemester: (semId: string) => void;
  onAddCourse: () => void;
  onEditCourse: (course: Course) => void;
  onDeleteCourse: (courseId: string) => void;
  onMoveCourse: (courseId: string, targetSemesterId: string, beforeCourseId?: string) => void;
  onAssignLecturer: (courseId: string, lecturerId: string) => void;
}

export function CoursesView({
  data,
  metrics,
  selectedSemesterId,
  onSelectSemester,
  onOpenDashboard,
  onOpenCourse,
  onOpenCourseGrades,
  onOpenCourseSection,
  onOpenCourseQuizzes,
  onSelectQuiz,
  onOpenSchedule,
  onOpenLecturers,
  onOpenSettings,
  onAddSemester,
  onEditSemester,
  onDeleteSemester,
  onAddCourse,
  onEditCourse,
  onDeleteCourse,
  onMoveCourse,
  onAssignLecturer,
}: CoursesViewProps) {
  const { lang, tr } = useAppLanguage();
  const [displayMode, setDisplayMode] = useState<CourseDisplayMode>('cards');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'safe' | 'focus' | 'risk'>('ALL');
  const [sortBy, setSortBy] = useState<'default' | 'credits_desc' | 'credits_asc'>('default');
  const [pageLimit, setPageLimit] = useState<'12' | '24' | 'ALL'>('ALL');

  const [dragCourseId, setDragCourseId] = useState<string | null>(null);
  const [dragLecturerId, setDragLecturerId] = useState<string | null>(null);
  const [overSemesterId, setOverSemesterId] = useState<string | null>(null);
  const [overCourseId, setOverCourseId] = useState<string | null>(null);

  const is4 = data.settings.Default_Scale === '4';
  const rounding = data.settings.Rounding_Rule;

  const matchesStatus = (c: Course) => {
    const a = metrics.courseMap[c.Course_ID].analysis;
    if (statusFilter === 'risk') {
      return a.statusCode === 'pressure' || a.statusCode === 'impossible' || a.statusCode === 'completed_fail';
    }
    if (statusFilter === 'safe') {
      return a.statusCode === 'safe' || a.statusCode === 'completed_pass';
    }
    if (statusFilter === 'focus') return a.statusCode === 'focus';
    return true;
  };

  const filteredAll = data.courses
    .filter((c) => {
      if (displayMode !== 'board' && selectedSemesterId !== 'ALL' && c.Semester_ID !== selectedSemesterId) {
        return false;
      }
      return matchesStatus(c);
    })
    .sort((a, b) => {
      if (sortBy === 'credits_desc') return b.Credits - a.Credits;
      if (sortBy === 'credits_asc') return a.Credits - b.Credits;
      return 0;
    });

  const filtered =
    displayMode === 'cards' && pageLimit !== 'ALL'
      ? filteredAll.slice(0, Number(pageLimit))
      : filteredAll;

  const clearDragState = () => {
    setDragCourseId(null);
    setDragLecturerId(null);
    setOverSemesterId(null);
    setOverCourseId(null);
  };

  const handleCardDragStart = (e: React.DragEvent, courseId: string) => {
    setDragCourseId(courseId);
    setDragLecturerId(null);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', courseId);
  };

  const handleLecturerDragStart = (e: React.DragEvent, lecturerId: string) => {
    setDragLecturerId(lecturerId);
    setDragCourseId(null);
    e.dataTransfer.effectAllowed = 'linkMove';
    e.dataTransfer.setData('text/plain', lecturerId);
  };

  const handleDropOnCourse = (e: React.DragEvent, targetCourse: Course) => {
    e.preventDefault();
    e.stopPropagation();
    if (dragLecturerId) {
      onAssignLecturer(targetCourse.Course_ID, dragLecturerId);
    } else if (dragCourseId && dragCourseId !== targetCourse.Course_ID) {
      onMoveCourse(dragCourseId, targetCourse.Semester_ID, targetCourse.Course_ID);
    }
    clearDragState();
  };

  const handleDropOnSemester = (e: React.DragEvent, targetSemesterId: string) => {
    e.preventDefault();
    if (dragCourseId) {
      onMoveCourse(dragCourseId, targetSemesterId);
    }
    clearDragState();
  };

  const renderVisualCourseCard = (c: Course, compact = false, cardIndex = 0) => {
    const a = metrics.courseMap[c.Course_ID].analysis;
    const lec = data.lecturers.find((l) => l.Lecturer_ID === c.Lecturer_ID);
    const sem = data.semesters.find((s) => s.Semester_ID === c.Semester_ID);

    const reqText = a.isFullyGraded
      ? tr('Đã chốt', 'Finalized')
      : a.xReqTarget !== null && a.xReqTarget > 10
      ? '> 10.0'
      : Math.max(0, a.xReqTarget ?? 0).toFixed(2);

    const targetConv = convertScore10(c.Target_Score_10, data.scaleTable, lang);
    const gradedPct = Math.min(100, Math.round(a.wGraded * 100));

    const isDragging = dragCourseId === c.Course_ID;
    const isDropTarget = overCourseId === c.Course_ID && (dragCourseId !== c.Course_ID || Boolean(dragLecturerId));
    const resUrl = normalizeResourceUrl(c.Resource_Link);
    const examFormatMeta = getExamFormatMeta(c.Exam_Format, c.Exam_Format_Custom, lang);
    const quizCount = (data.quizzes || []).filter((q) => q.Course_ID === c.Course_ID).length;
    const isMcCourse = c.Exam_Format === 'Trắc nghiệm' || c.Exam_Format === 'Trắc nghiệm & Tự luận';

    const subtitleText = lec
      ? lec.Full_Name
      : sem?.Semester_Name || tr('Học phần', 'Course');

    return (
      <div
        key={c.Course_ID}
        draggable={compact}
        onDragStart={(e) => {
          if (!compact) return;
          handleCardDragStart(e, c.Course_ID);
        }}
        onDragEnd={clearDragState}
        onDragOver={(e) => {
          if (!dragLecturerId && !(compact && dragCourseId)) return;
          e.preventDefault();
          e.stopPropagation();
          setOverCourseId(c.Course_ID);
        }}
        onDragLeave={() => {
          if (overCourseId === c.Course_ID) setOverCourseId(null);
        }}
        onDrop={(e) => handleDropOnCourse(e, c)}
        className={`relative bg-[#FAFAFA] dark:bg-slate-900 border rounded-[1.5px] shadow-[0_3px_10px_rgba(0,0,0,0.13)] hover:shadow-[0_6px_16px_rgba(0,0,0,0.19)] dark:shadow-[0_3px_10px_rgba(0,0,0,0.45)] dark:hover:shadow-[0_6px_16px_rgba(0,0,0,0.6)] flex flex-col justify-between ${
          compact ? 'cursor-grab active:cursor-grabbing' : ''
        } ${
          isDragging
            ? 'opacity-50 scale-[0.98] border-[#005F69]'
            : isDropTarget
            ? 'border-[#005F69] ring-2 ring-[#005F69]/25 bg-[#EDF6F5]/40 dark:bg-teal-950/40'
            : 'border-transparent'
        }`}
      >
        {/* UEH LMS Moodle Course Card Geometric Banner */}
        {!compact && (
          <div className="relative">
            <MoodleCourseBannerPattern
              seed={`${c.Course_ID}-${c.Course_Code || c.Course_Name}`}
              toneIndex={cardIndex}
              heightClass="h-[88px]"
            >
              <div className="relative flex items-center justify-between gap-2 text-[11px] text-white/95">
                <span className="truncate font-semibold drop-shadow-xs">
                  {sem?.Semester_Name || tr('Học phần', 'Course')}
                </span>
                <span className="tabular-nums font-semibold drop-shadow-xs shrink-0">{c.Credits} {tr('TC', 'Cr')}</span>
              </div>

              <div className="relative flex items-end justify-between gap-2">
                <div className="flex-1 min-w-0 pr-1">
                  <div className="w-full h-[5px] bg-white/35 rounded-[1.5px] overflow-hidden">
                    <div
                      className="h-full bg-[#F26522] transition-all rounded-[1.5px]"
                      style={{ width: `${gradedPct}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-white font-semibold mt-1 tabular-nums">
                    {gradedPct}% {tr('hoàn thành', 'complete')}
                  </div>
                </div>

                <div onClick={(e) => e.stopPropagation()}>
                  <FloatingMenu
                    title={tr('Tùy chọn học phần', 'Course options')}
                    ariaLabel={tr('Tùy chọn học phần', 'Course options')}
                    menuWidthClass="w-48"
                    buttonClassName="w-7 h-7 rounded-full bg-white/95 text-[#555555] hover:text-[#F26522] flex items-center justify-center shadow-xs shrink-0 transition-colors cursor-pointer"
                  >
                    {(close) => (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            close();
                            onOpenCourse(c.Course_ID);
                          }}
                          className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                        >
                          <ArrowUpRight className="w-3.5 h-3.5 text-[#005F69]" />
                          <span>{tr('Mở khóa học', 'Open course')}</span>
                        </button>
                        {onOpenCourseGrades && (
                          <button
                            type="button"
                            onClick={() => {
                              close();
                              onOpenCourseGrades(c.Course_ID);
                            }}
                            className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                          >
                            <MoodleGradesTableIcon className="w-3.5 h-3.5" />
                            <span>{tr('Điểm số học phần', 'Course Grades')}</span>
                          </button>
                        )}
                        {onOpenCourseQuizzes && (
                          <button
                            type="button"
                            onClick={() => {
                              close();
                              onOpenCourseQuizzes(c.Course_ID);
                            }}
                            className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                          >
                            <MoodleQuizCheckIcon className="w-3.5 h-3.5" />
                            <span>{tr('Thi trực tuyến', 'Online Exams')} ({quizCount})</span>
                          </button>
                        )}
                        {resUrl && (
                          <a
                            href={resUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={close}
                            className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5 text-[#005F69]" />
                            <span>{tr('Mở tài liệu', 'Open resource')}</span>
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            close();
                            onEditCourse(c);
                          }}
                          className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5 text-[#666666]" />
                          <span>{tr('Sửa thông tin', 'Edit info')}</span>
                        </button>
                        <div className="my-1 border-t border-[#EAEAEA] dark:border-slate-800" />
                        <button
                          type="button"
                          onClick={() => {
                            close();
                            onDeleteCourse(c.Course_ID);
                          }}
                          className="w-full text-left px-3 py-1.5 text-ueh-danger hover:text-[#B91C1C] dark:hover:text-red-300 flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{tr('Xóa học phần', 'Delete course')}</span>
                        </button>
                      </>
                    )}
                  </FloatingMenu>
                </div>
              </div>
            </MoodleCourseBannerPattern>
          </div>
        )}

        {/* Below-Banner Moodle Card Body */}
        <div className={compact ? 'p-3 space-y-2' : 'p-3 space-y-2 flex-1 flex flex-col justify-between'}>
          <div>
            <div className="flex items-center justify-between gap-1.5 text-[11px] text-[#777777] dark:text-slate-400">
              <span className="truncate">
                {subtitleText}
              </span>
              {compact && (
                <span className={`font-semibold shrink-0 ${a.statusColorClass}`}>{a.statusLabel}</span>
              )}
              {!compact && examFormatMeta && (
                <span className="truncate shrink-0 text-[10.5px] text-[#888888] dark:text-slate-400">
                  {examFormatMeta.label}
                </span>
              )}
            </div>

            <button
              onClick={() => onOpenCourse(c.Course_ID)}
              className="mt-1 font-bold text-[#333333] dark:text-slate-100 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors text-[13.5px] leading-snug text-left block w-full cursor-pointer"
            >
              {formatCourseDisplayName(c)}
            </button>
          </div>

          <div className="pt-2.5 border-t border-[#EEEEEE] dark:border-slate-800 space-y-2">
            <div className="grid grid-cols-3 gap-2 text-[11.5px]">
              <div>
                <div className="text-[10.5px] text-[#888888] dark:text-slate-500">{tr('Hiện tại', 'Current')}</div>
                <div className="font-semibold tabular-nums text-[#333333] dark:text-white">
                  {a.displayScore10 !== null
                    ? is4
                      ? `${a.converted.gpa4?.toFixed(1)} (${a.converted.letter})`
                      : `${fmtScore(a.displayScore10, rounding)} (${a.converted.letter})`
                    : '—'}
                </div>
              </div>
              <div>
                <div className="text-[10.5px] text-[#888888] dark:text-slate-500">{tr('Mục tiêu', 'Target')}</div>
                <div className="font-semibold tabular-nums text-[#555555] dark:text-slate-300">
                  {is4
                    ? `${targetConv.gpa4?.toFixed(1)} (${targetConv.letter})`
                    : fmtScore(c.Target_Score_10, rounding)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10.5px] text-[#888888] dark:text-slate-500">{tr('Cần đạt', 'Needed')}</div>
                <div className={`font-semibold tabular-nums ${a.statusColorClass}`}>{reqText}</div>
              </div>
            </div>

            {(compact || isMcCourse || quizCount > 0) && (
              <div className="flex items-center justify-between gap-2 pt-1 text-[11px]">
                {(isMcCourse || quizCount > 0) && onOpenCourseQuizzes ? (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenCourseQuizzes(c.Course_ID);
                    }}
                    className="px-2.5 py-1 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] text-white font-semibold transition-colors cursor-pointer"
                  >
                    Quiz{quizCount > 0 ? ` (${quizCount})` : ''}
                  </button>
                ) : (
                  <span className="text-[#888888] tabular-nums">{gradedPct}% {tr('hoàn thành', 'complete')}</span>
                )}

                {compact && (
                  <div onClick={(e) => e.stopPropagation()}>
                    <FloatingMenu
                      title={tr('Tùy chọn học phần', 'Course options')}
                      ariaLabel={tr('Tùy chọn học phần', 'Course options')}
                      menuWidthClass="w-48"
                    >
                      {(close) => (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              close();
                              onOpenCourse(c.Course_ID);
                            }}
                            className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5 text-[#005F69]" />
                            <span>{tr('Mở khóa học', 'Open course')}</span>
                          </button>
                          {onOpenCourseGrades && (
                            <button
                              type="button"
                              onClick={() => {
                                close();
                                onOpenCourseGrades(c.Course_ID);
                              }}
                              className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                            >
                              <MoodleGradesTableIcon className="w-3.5 h-3.5" />
                              <span>{tr('Điểm số học phần', 'Course Grades')}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              close();
                              onEditCourse(c);
                            }}
                            className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5 text-[#666666]" />
                            <span>{tr('Sửa thông tin', 'Edit info')}</span>
                          </button>
                          <div className="my-1 border-t border-[#EAEAEA] dark:border-slate-800" />
                          <button
                            type="button"
                            onClick={() => {
                              close();
                              onDeleteCourse(c.Course_ID);
                            }}
                            className="w-full text-left px-3 py-1.5 text-ueh-danger hover:text-[#B91C1C] dark:hover:text-red-300 flex items-center gap-2 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{tr('Xóa học phần', 'Delete course')}</span>
                          </button>
                        </>
                      )}
                    </FloatingMenu>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* MAIN LEFT CONTENT (9 COLS — UEH LMS LAYOUT) */}
      <div className="lg:col-span-9 space-y-5">
        {/* Moodle "Tổng quan về khóa học" Block */}
        <section className="bg-white dark:bg-slate-900 rounded-[1.5px]">
          <MoodleBlockHeader
            title={tr('Tổng quan về khóa học', 'Course overview')}
            moodleIcon={<MoodleOverviewAsteriskBlockIcon className="w-7 h-7" />}
            asH1
            right={
              <>
                <button
                  onClick={onAddSemester}
                  className="px-3 py-1.5 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  {tr('Thêm học kỳ', 'Add semester')}
                </button>
                <button
                  onClick={onAddCourse}
                  className="px-3.5 py-1.5 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  {tr('Thêm học phần', 'Add course')}
                </button>
              </>
            }
          />

          <div className="p-4 space-y-4">
            {/* Lime-Green UEH LMS Filter / Sort / View Dropdown Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {/* Left Lime-Green Filter Dropdown */}
              <MoodleDropdown
                value={statusFilter}
                onChange={setStatusFilter}
                icon={<Filter className="w-3.5 h-3.5" />}
                ariaLabel={tr('Lọc trạng thái học phần', 'Filter course status')}
                menuMinWidthClass="min-w-[200px]"
                options={[
                  { value: 'ALL', label: tr('Tất cả môn đang hiển thị', 'All visible courses') },
                  { value: 'safe', label: tr('An toàn / Đạt mục tiêu', 'Safe / On target') },
                  { value: 'focus', label: tr('Cần tập trung', 'Needs focus') },
                  { value: 'risk', label: tr('Áp lực / Cảnh báo', 'At risk / Warning') },
                ]}
              />

              {/* Right Lime-Green Sort & View Dropdowns */}
              <div className="flex flex-wrap items-center gap-2">
                {displayMode !== 'board' && (
                  <MoodleDropdown
                    value={sortBy}
                    onChange={setSortBy}
                    icon={<ArrowDownWideNarrow className="w-3.5 h-3.5" />}
                    ariaLabel={tr('Sắp xếp học phần', 'Sort courses')}
                    align="right"
                    menuMinWidthClass="min-w-[190px]"
                    options={[
                      { value: 'default', label: tr('Tên khóa học mặc định', 'Default by course name') },
                      { value: 'credits_desc', label: tr('Tín chỉ giảm dần', 'Credits descending') },
                      { value: 'credits_asc', label: tr('Tín chỉ tăng dần', 'Credits ascending') },
                    ]}
                  />
                )}

                <MoodleDropdown
                  value={displayMode}
                  onChange={setDisplayMode}
                  icon={<LayoutGrid className="w-3.5 h-3.5" />}
                  ariaLabel={tr('Chế độ hiển thị khóa học', 'Course display mode')}
                  align="right"
                  menuMinWidthClass="min-w-[140px]"
                  options={[
                    { value: 'cards', label: tr('Card', 'Card') },
                    { value: 'board', label: tr('Lộ trình', 'Board') },
                    { value: 'table', label: tr('Bảng', 'Table') },
                  ]}
                />
              </div>
            </div>

            {/* Semester Selector Cards */}
            {displayMode !== 'board' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => onSelectSemester('ALL')}
                  className={`group border rounded-[1.5px] p-3 text-left transition-shadow cursor-pointer bg-[#FAFAFA] dark:bg-slate-900 shadow-[0_3px_10px_rgba(0,0,0,0.13)] hover:shadow-[0_6px_16px_rgba(0,0,0,0.19)] dark:shadow-[0_3px_10px_rgba(0,0,0,0.45)] dark:hover:shadow-[0_6px_16px_rgba(0,0,0,0.6)] ${
                    selectedSemesterId === 'ALL'
                      ? 'border-[#F26522]'
                      : 'border-transparent'
                  }`}
                >
                  <div className="text-[11px] text-[#666666] dark:text-slate-400">{tr('Toàn khóa', 'All semesters')}</div>
                  <div className="text-sm font-bold text-[#333333] dark:text-white group-hover:text-[#005F69] dark:group-hover:text-teal-300 transition-colors mt-0.5">
                    {tr('Tất cả', 'All')} ({data.courses.length} {tr('môn', 'courses')})
                  </div>
                  <div className="text-[11px] text-[#555555] dark:text-slate-400 mt-1">
                    CPA:{' '}
                    <strong className="tabular-nums text-[#005F69] dark:text-teal-400">
                      {is4
                        ? metrics.cpa4 !== null
                          ? metrics.cpa4.toFixed(2)
                          : '—'
                        : metrics.cpa10 !== null
                        ? metrics.cpa10.toFixed(2)
                        : '—'}
                    </strong>
                  </div>
                </button>

                {metrics.semesterStats.map(({ semester, courseCount, gpa4, gpa10, completionPct }) => {
                  const selected = selectedSemesterId === semester.Semester_ID;
                  const shownGpa = is4 ? gpa4 : gpa10;
                  const shownTarget = is4 ? semester.Target_GPA_4 : semester.Target_GPA_10;
                  return (
                    <div
                      key={semester.Semester_ID}
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelectSemester(semester.Semester_ID)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectSemester(semester.Semester_ID);
                        }
                      }}
                      onDragOver={(e) => {
                        if (!dragCourseId) return;
                        e.preventDefault();
                        setOverSemesterId(semester.Semester_ID);
                      }}
                      onDragLeave={() => {
                        if (overSemesterId === semester.Semester_ID) setOverSemesterId(null);
                      }}
                      onDrop={(e) => handleDropOnSemester(e, semester.Semester_ID)}
                      className={`group border rounded-[1.5px] p-3 transition-shadow cursor-pointer shadow-[0_3px_10px_rgba(0,0,0,0.13)] hover:shadow-[0_6px_16px_rgba(0,0,0,0.19)] dark:shadow-[0_3px_10px_rgba(0,0,0,0.45)] dark:hover:shadow-[0_6px_16px_rgba(0,0,0,0.6)] ${
                        overSemesterId === semester.Semester_ID
                          ? 'border-[#005F69] ring-2 ring-[#005F69]/25 bg-[#EDF6F5]/40 dark:bg-teal-950/40'
                          : selected
                          ? 'border-[#F26522] bg-[#FAFAFA] dark:bg-slate-900'
                          : 'border-transparent bg-[#FAFAFA] dark:bg-slate-900'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-left flex-1 min-w-0">
                          <div className="text-[11px] text-[#666666] dark:text-slate-400">
                            {semester.Academic_Year || tr('Năm học', 'Academic year')} · {localizeSemesterStatus(semester.Status, lang)}
                          </div>
                          <div className="text-sm font-bold text-[#333333] dark:text-white group-hover:text-[#005F69] dark:group-hover:text-teal-300 transition-colors truncate mt-0.5">
                            {semester.Semester_Name}
                          </div>
                        </div>
                        <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                          <FloatingMenu
                            title={tr('Tùy chọn học kỳ', 'Semester options')}
                            ariaLabel={tr('Tùy chọn học kỳ', 'Semester options')}
                            menuWidthClass="w-40"
                          >
                            {(close) => (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    close();
                                    onEditSemester(semester);
                                  }}
                                  className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5 text-[#666666]" />
                                  <span>{tr('Sửa học kỳ', 'Edit semester')}</span>
                                </button>
                                <div className="my-1 border-t border-[#EAEAEA] dark:border-slate-800" />
                                <button
                                  type="button"
                                  onClick={() => {
                                    close();
                                    onDeleteSemester(semester.Semester_ID);
                                  }}
                                  className="w-full text-left px-3 py-1.5 text-ueh-danger hover:text-[#B91C1C] dark:hover:text-red-300 flex items-center gap-2 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>{tr('Xóa học kỳ', 'Delete semester')}</span>
                                </button>
                              </>
                            )}
                          </FloatingMenu>
                        </div>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[11px] text-[#555555] dark:text-slate-400">
                        <span>
                          {courseCount} {tr('môn', 'courses')} · {completionPct}%
                        </span>
                        <span className="tabular-nums">
                          <strong className="text-[#005F69] dark:text-teal-400">
                            {shownGpa !== null ? shownGpa.toFixed(2) : '—'}
                          </strong>{' '}
                          / {shownTarget.toFixed(2)}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Quick Draggable Lecturer Bar */}
            {data.lecturers.length > 0 && displayMode !== 'table' && (
              <div className="bg-[#FAFAFA] dark:bg-slate-800/40 border border-[#E5E5E5] dark:border-slate-700 rounded-[1.5px] px-3 py-2 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[#666666] dark:text-slate-400 font-medium mr-1">{tr('Kéo GV thả vào môn:', 'Drag lecturer onto a course:')}</span>
                {data.lecturers.map((lec) => {
                  const ease = getLecturerEaseMeta(lec.Difficulty_Rating, lang);
                  return (
                    <div
                      key={lec.Lecturer_ID}
                      draggable
                      onDragStart={(e) => handleLecturerDragStart(e, lec.Lecturer_ID)}
                      onDragEnd={clearDragState}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[1.5px] border border-[#DCDCDC] dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-grab active:cursor-grabbing select-none"
                    >
                      <span className="font-semibold text-[#333333] dark:text-slate-200">{lec.Full_Name}</span>
                      <span className={`font-semibold tabular-nums ${ease.colorClass}`}>{ease.rating}/5</span>
                    </div>
                  );
                })}
              </div>
            )}

            {/* VIEW MODE 1: VISUAL CARDS */}
            {displayMode === 'cards' && (
              <>
                {filtered.length === 0 ? (
                  <div className="bg-[#FAFAFA] dark:bg-slate-900 border border-[#DCDCDC] dark:border-slate-800 rounded-[1.5px] p-10 text-center">
                    <div className="text-[#333333] dark:text-slate-200 font-semibold mb-3">
                      {tr('Chưa có học phần nào', 'No courses yet')}
                    </div>
                    <button
                      onClick={onAddCourse}
                      className="px-4 py-2 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {tr('Thêm học phần', 'Add course')}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                      {filtered.map((c, idx) => renderVisualCourseCard(c, false, idx))}
                    </div>

                    {/* UEH LMS "Mở [ 0 ▾ ]" bottom dropdown */}
                    <div className="flex items-center gap-2 pt-1 text-[13px] text-[#555555] dark:text-slate-400">
                      <span>{tr('Mở', 'Show')}</span>
                      <MoodleDropdown
                        value={pageLimit}
                        onChange={setPageLimit}
                        ariaLabel={tr('Số lượng khóa học hiển thị', 'Number of courses to show')}
                        menuMinWidthClass="min-w-[140px]"
                        buttonPaddingClass="px-3 py-1"
                        options={[
                          { value: '12', label: '12' },
                          { value: '24', label: '24' },
                          { value: 'ALL', label: tr('Tất cả', 'All'), triggerLabel: '0' },
                        ]}
                      />
                    </div>
                  </div>
                )}
              </>
            )}

            {/* VIEW MODE 2: SEMESTER KANBAN BOARD */}
            {displayMode === 'board' && (
              <>
                {data.semesters.length === 0 ? (
                  <div className="bg-[#FAFAFA] dark:bg-slate-900 border border-[#DCDCDC] dark:border-slate-800 rounded-[1.5px] p-10 text-center">
                    <div className="text-[#333333] dark:text-slate-200 font-semibold mb-3">
                      {tr('Chưa có học kỳ nào', 'No semesters yet')}
                    </div>
                    <button
                      onClick={onAddSemester}
                      className="px-4 py-2 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {tr('Thêm học kỳ', 'Add semester')}
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                    {metrics.semesterStats.map(({ semester, gpa4, gpa10, completionPct }) => {
                      const semCourses = data.courses.filter(
                        (c) => c.Semester_ID === semester.Semester_ID && matchesStatus(c)
                      );
                      const semCredits = semCourses.reduce((acc, c) => acc + (Number(c.Credits) || 0), 0);
                      const shownGpa = is4 ? gpa4 : gpa10;
                      const shownTarget = is4 ? semester.Target_GPA_4 : semester.Target_GPA_10;
                      const isDroppingHere = overSemesterId === semester.Semester_ID;

                      return (
                        <div
                          key={semester.Semester_ID}
                          onDragOver={(e) => {
                            if (!dragCourseId) return;
                            e.preventDefault();
                            setOverSemesterId(semester.Semester_ID);
                          }}
                          onDragLeave={() => {
                            if (overSemesterId === semester.Semester_ID) setOverSemesterId(null);
                          }}
                          onDrop={(e) => handleDropOnSemester(e, semester.Semester_ID)}
                          className={`rounded-[1.5px] border p-3.5 space-y-3 transition-colors min-h-[220px] ${
                            isDroppingHere
                              ? 'bg-[#EDF6F5] dark:bg-teal-950/40 border-[#005F69] ring-2 ring-[#005F69]/20'
                              : 'bg-[#F5F5F5] dark:bg-slate-900/60 border-transparent'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-[#EAEAEA] dark:border-slate-800">
                            <div className="min-w-0">
                              <div className="text-[11px] font-medium text-[#666666] dark:text-slate-400">
                                {semester.Academic_Year} · {localizeSemesterStatus(semester.Status, lang)}
                              </div>
                              <h3 className="text-sm font-semibold text-[#333333] dark:text-white truncate">
                                {semester.Semester_Name}
                              </h3>
                              <div className="text-xs text-[#555555] dark:text-slate-400 mt-0.5 tabular-nums">
                                {semCourses.length} {tr('môn', 'courses')} · {semCredits} {tr('TC', 'Cr')} ·{' '}
                                <strong className="font-semibold text-[#005F69] dark:text-teal-400">
                                  {shownGpa !== null ? shownGpa.toFixed(2) : '—'}
                                </strong>{' '}
                                / {shownTarget.toFixed(2)} ({completionPct}%)
                              </div>
                            </div>
                            <FloatingMenu
                              title={tr('Tùy chọn học kỳ', 'Semester options')}
                              ariaLabel={tr('Tùy chọn học kỳ', 'Semester options')}
                              menuWidthClass="w-40"
                            >
                              {(close) => (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      close();
                                      onEditSemester(semester);
                                    }}
                                    className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5 text-[#666666]" />
                                    <span>{tr('Sửa học kỳ', 'Edit semester')}</span>
                                  </button>
                                  <div className="my-1 border-t border-[#EAEAEA] dark:border-slate-800" />
                                  <button
                                    type="button"
                                    onClick={() => {
                                      close();
                                      onDeleteSemester(semester.Semester_ID);
                                    }}
                                    className="w-full text-left px-3 py-1.5 text-ueh-danger hover:text-[#B91C1C] dark:hover:text-red-300 flex items-center gap-2 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>{tr('Xóa học kỳ', 'Delete semester')}</span>
                                  </button>
                                </>
                              )}
                            </FloatingMenu>
                          </div>

                          {semCourses.length === 0 ? (
                            <div className="py-10 text-center text-xs text-[#888888] dark:text-slate-500 border border-dashed border-[#CCCCCC] dark:border-slate-700 rounded-[1.5px]">
                              {tr('Kéo thẻ môn học vào đây', 'Drag a course card here')}
                            </div>
                          ) : (
                            <div className="space-y-3">
                              {semCourses.map((c, idx) => renderVisualCourseCard(c, true, idx))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {/* VIEW MODE 3: CLASSIC TABLE (overflow-visible + upward flip on bottom rows so menus never clip) */}
            {displayMode === 'table' && (
              <>
                {filtered.length === 0 ? (
                  <div className="bg-[#FAFAFA] dark:bg-slate-900 rounded-[1.5px] p-10 text-center">
                    <div className="text-[#333333] dark:text-slate-200 font-semibold mb-3">
                      {tr('Chưa có học phần nào', 'No courses yet')}
                    </div>
                    <button
                      onClick={onAddCourse}
                      className="px-4 py-2 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] text-white text-xs font-semibold transition-colors cursor-pointer"
                    >
                      {tr('Thêm học phần', 'Add course')}
                    </button>
                  </div>
                ) : (
                  <div className="bg-white dark:bg-slate-900 rounded-[1.5px]">
                    <div className="overflow-x-auto overflow-y-visible">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-[#F2F2F2] dark:bg-slate-800 text-[#333333] dark:text-slate-300 text-xs">
                            <th className="py-2.5 px-4 font-bold">{tr('Học phần', 'Course')}</th>
                            <th className="py-2.5 px-3 font-bold text-right">{tr('TC', 'Cr')}</th>
                            <th className="py-2.5 px-3 font-bold text-right">{tr('QT / CK', 'Prog / Fin')}</th>
                            <th className="py-2.5 px-3 font-bold text-right">{tr('Hiện tại', 'Current')}</th>
                            <th className="py-2.5 px-3 font-bold text-right">{tr('Mục tiêu', 'Target')}</th>
                            <th className="py-2.5 px-3 font-bold text-right">{tr('Cần đạt', 'Needed')}</th>
                            <th className="py-2.5 px-4 font-bold">{tr('Trạng thái', 'Status')}</th>
                            <th className="py-2.5 px-4 font-bold text-right">{tr('Thao tác', 'Actions')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EAEAEA] dark:divide-slate-800 text-xs">
                          {filtered.map((c) => {
                            const a = metrics.courseMap[c.Course_ID].analysis;
                            const lec = data.lecturers.find((l) => l.Lecturer_ID === c.Lecturer_ID);
                            const sem = data.semesters.find((s) => s.Semester_ID === c.Semester_ID);
                            const curDisplay =
                              a.displayScore10 !== null
                                ? is4
                                  ? `${a.converted.gpa4?.toFixed(1)} (${a.converted.letter})`
                                  : `${fmtScore(a.displayScore10, rounding)} (${a.converted.letter})`
                                : '—';
                            const targetConv = convertScore10(c.Target_Score_10, data.scaleTable, lang);
                            const targetDisplay = is4
                              ? `${targetConv.gpa4?.toFixed(1)} (${targetConv.letter})`
                              : fmtScore(c.Target_Score_10, rounding);
                            const reqText = a.isFullyGraded
                              ? tr('Đã chốt', 'Finalized')
                              : a.xReqTarget !== null && a.xReqTarget > 10
                              ? '> 10.0'
                              : Math.max(0, a.xReqTarget ?? 0).toFixed(2);
                            const metaParts = [
                              sem?.Semester_Name,
                              lec ? lec.Full_Name : '',
                              c.Exclude_GPA ? tr('Không tính GPA', 'Excluded from GPA') : '',
                            ].filter(Boolean);
                            const resUrl = normalizeResourceUrl(c.Resource_Link);
                            const examFormatMeta = getExamFormatMeta(c.Exam_Format, c.Exam_Format_Custom, lang);

                            return (
                              <tr
                                key={c.Course_ID}
                                className="transition-colors"
                              >
                                <td className="py-3 px-4">
                                  <div className="flex items-stretch gap-2.5">
                                    {examFormatMeta && (
                                      <span
                                        className={`w-[3px] shrink-0 rounded-[1.5px] ${examFormatMeta.dotClass}`}
                                        title={`${tr('Hình thức thi', 'Exam format')}: ${examFormatMeta.label}`}
                                        aria-label={`${tr('Hình thức thi', 'Exam format')}: ${examFormatMeta.label}`}
                                      />
                                    )}
                                    <div className="min-w-0">
                                      <button
                                        onClick={() => onOpenCourse(c.Course_ID)}
                                        className="font-bold text-[#333333] dark:text-slate-100 hover:text-[#005F69] dark:hover:text-teal-300 text-left block transition-colors text-[13px] cursor-pointer"
                                      >
                                        {formatCourseDisplayName(c)}
                                      </button>
                                      {metaParts.length > 0 && (
                                        <div className="text-[11px] text-[#666666] dark:text-slate-400 mt-0.5">
                                          {metaParts.join(' · ')}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-right tabular-nums text-[#333333] dark:text-slate-300">
                                  {c.Credits}
                                </td>
                                <td className="py-3 px-3 text-right tabular-nums text-[#666666] dark:text-slate-400">
                                  {c.Progress_Weight}/{c.Final_Weight}
                                </td>
                                <td className="py-3 px-3 text-right tabular-nums font-semibold text-[#333333] dark:text-white">
                                  {curDisplay}
                                </td>
                                <td className="py-3 px-3 text-right tabular-nums text-[#555555] dark:text-slate-300">
                                  {targetDisplay}
                                </td>
                                <td className={`py-3 px-3 text-right tabular-nums font-bold ${a.statusColorClass}`}>
                                  {reqText}
                                </td>
                                <td className={`py-3 px-4 font-semibold ${a.statusColorClass}`}>{a.statusLabel}</td>
                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                  <div className="relative inline-flex items-center gap-1">
                                    {resUrl && (
                                      <a
                                        href={resUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="p-1.5 rounded-[1.5px] bg-[#EDF6F5] dark:bg-teal-950/60 text-[#005F69] dark:text-teal-300 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer"
                                        title={tr('Mở tài liệu', 'Open resource')}
                                        aria-label={tr('Tài liệu', 'Resource')}
                                      >
                                        <ExternalLink className="w-3.5 h-3.5" />
                                      </a>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => onOpenCourse(c.Course_ID)}
                                      className="p-1.5 rounded-[1.5px] text-[#005F69] dark:text-teal-400 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer"
                                      title={tr('Mở khóa học', 'Open course')}
                                      aria-label={tr('Mở khóa học', 'Open course')}
                                    >
                                      <ArrowUpRight className="w-4 h-4" />
                                    </button>
                                    <FloatingMenu
                                      title={tr('Tùy chọn', 'Options')}
                                      ariaLabel={tr('Tùy chọn học phần', 'Course options')}
                                      menuWidthClass="w-44"
                                      buttonClassName="p-1.5 rounded-[1.5px] text-[#666666] dark:text-slate-300 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer"
                                    >
                                      {(close) => (
                                        <>
                                          {onOpenCourseGrades && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                close();
                                                onOpenCourseGrades(c.Course_ID);
                                              }}
                                              className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                                            >
                                              <MoodleGradesTableIcon className="w-3.5 h-3.5" />
                                              <span>{tr('Điểm số học phần', 'Course Grades')}</span>
                                            </button>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => {
                                              close();
                                              onEditCourse(c);
                                            }}
                                            className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                                          >
                                            <Pencil className="w-3.5 h-3.5 text-[#666666]" />
                                            <span>{tr('Sửa thông tin', 'Edit info')}</span>
                                          </button>
                                          <div className="my-1 border-t border-[#EAEAEA] dark:border-slate-800" />
                                          <button
                                            type="button"
                                            onClick={() => {
                                              close();
                                              onDeleteCourse(c.Course_ID);
                                            }}
                                            className="w-full text-left px-3 py-1.5 text-ueh-danger flex items-center gap-2 hover:text-[#B91C1C] dark:hover:text-red-300 transition-colors cursor-pointer"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                            <span>{tr('Xóa học phần', 'Delete course')}</span>
                                          </button>
                                        </>
                                      )}
                                    </FloatingMenu>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        {/* Bottom UEH LMS "Các khoá học của tôi" Block */}
        <section className="bg-white dark:bg-slate-900 rounded-[1.5px]">
          <MoodleBlockHeader
            title={tr('Các khoá học của tôi', 'My courses')}
            moodleIcon={<MoodleMyCoursesBlockIcon className="w-7 h-7" />}
          />
          <div className="p-3.5 space-y-1.5">
            {data.courses.length === 0 ? (
              <div className="text-xs text-[#777777] py-2">{tr('Chưa có khóa học nào.', 'No courses yet.')}</div>
            ) : (
              data.courses.map((c) => (
                <div key={c.Course_ID} className="flex items-center gap-2 text-[12.5px]">
                  <MoodleEditSettingsIcon className="w-4 h-4" />
                  <button
                    type="button"
                    onClick={() => onOpenCourse(c.Course_ID)}
                    className="text-left text-[#D9530F] dark:text-orange-400 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors font-normal truncate cursor-pointer"
                  >
                    {formatCourseDisplayName(c)}
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      {/* RIGHT SIDEBAR (3 COLS — UEH LMS ĐIỀU HƯỚNG BLOCK) */}
      <MoodleNavigationBlock
        courses={data.courses}
        quizzes={data.quizzes || []}
        courseTopics={data.courseTopics || []}
        courseMaterials={data.courseMaterials || []}
        onGoDashboard={() => onOpenDashboard?.()}
        onOpenCourse={onOpenCourse}
        onOpenCourseGrades={onOpenCourseGrades}
        onSelectCourseSection={onOpenCourseSection}
        onSelectQuiz={(qid) => onSelectQuiz?.(qid)}
        onOpenSchedule={onOpenSchedule}
        onOpenLecturers={onOpenLecturers}
        onOpenSettings={onOpenSettings}
      />
    </div>
  );
}
