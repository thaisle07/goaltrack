import { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  Pencil,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import { Lecturer, PortalData } from '../types/academic';
import { formatCourseDisplayName, getLecturerEaseMeta, localizeLecturerTag, QUICK_TAGS } from '../utils/uehGrading';
import { useAppLanguage } from '../utils/i18n';
import { MoodleDropdown } from './MoodleBlocks';
import { MoodleLecturersBlockIcon } from './MoodleIcons';
import { FloatingMenu } from './FloatingMenu';

interface LecturersViewProps {
  data: PortalData;
  onAddLecturer: () => void;
  onEditLecturer: (lec: Lecturer) => void;
  onDeleteLecturer: (lecId: string) => void;
  onReorderLecturers?: (draggedId: string, targetId: string) => void;
  onOpenCourse: (courseId: string) => void;
}

export function LecturersView({
  data,
  onAddLecturer,
  onEditLecturer,
  onDeleteLecturer,
  onOpenCourse,
}: LecturersViewProps) {
  const { lang, tr } = useAppLanguage();
  const [search, setSearch] = useState('');
  const [tagFilter, setTagFilter] = useState('');
  const [courseFilter, setCourseFilter] = useState('ALL');
  const [starFilter, setStarFilter] = useState<'ALL' | '5' | '4' | '3' | '1-2'>('ALL');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const filtered = data.lecturers.filter((l) => {
    const rating = Math.min(5, Math.max(1, Math.round(Number(l.Difficulty_Rating) || 3)));
    if (starFilter === '5' && rating !== 5) return false;
    if (starFilter === '4' && rating !== 4) return false;
    if (starFilter === '3' && rating !== 3) return false;
    if (starFilter === '1-2' && rating > 2) return false;

    if (courseFilter === '__UNASSIGNED__') {
      if (data.courses.some((c) => c.Lecturer_ID === l.Lecturer_ID)) return false;
    } else if (courseFilter !== 'ALL') {
      if (!data.courses.some((c) => c.Course_ID === courseFilter && c.Lecturer_ID === l.Lecturer_ID)) {
        return false;
      }
    }

    if (tagFilter) {
      const tags = l.Tags.split(',').map((t) => t.trim());
      if (!tags.includes(tagFilter)) return false;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      const hay = `${l.Full_Name} ${l.Department} ${l.Email} ${l.Tags} ${l.Senior_Reviews} ${l.High_Score_Tips}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const isFiltered = Boolean(search.trim() || tagFilter || courseFilter !== 'ALL' || starFilter !== 'ALL');

  const toggleExpand = (lecturerId: string) => {
    setExpandedIds((prev) => ({ ...prev, [lecturerId]: !prev[lecturerId] }));
  };

  return (
    <div className="space-y-5">
      <div className="bg-white dark:bg-slate-900 rounded-[1.5px]">
        <div className="bg-[#F2F2F2] dark:bg-slate-800/90 px-4 py-2.5 border-b border-[#EAEAEA] dark:border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 flex items-center justify-center shrink-0" aria-hidden="true">
              <MoodleLecturersBlockIcon className="w-7 h-7" />
            </span>
            <div>
              <h1 className="text-[16px] font-bold text-slate-800 tracking-tight">
                {tr('Giảng viên và Kinh nghiệm học phần', 'Lecturers and Course Reviews')}
              </h1>
              <p className="text-[11px] text-slate-500">
                {tr('1 sao Khó → 5 sao Dễ', '1 star Hard → 5 stars Easy')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onAddLecturer}
            className="px-3.5 py-2 rounded-[1.5px] bg-ueh-orange hover:bg-[#d95314] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
          >
            {tr('Thêm giảng viên', 'Add lecturer')}
          </button>
        </div>

        {/* Search, Star Filter & Quick Tag Filter */}
        <div className="p-4 space-y-3">
          <div className="flex flex-col lg:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="lecturers-search"
                name="lecturersSearch"
                type="text"
                autoComplete="off"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tr('Tìm tên, khoa, review...', 'Search name, department, review...')}
                aria-label={tr('Tìm giảng viên theo tên, khoa hoặc đánh giá', 'Search lecturers')}
                className="w-full pl-9 pr-3.5 py-2 rounded-[1.5px] border border-slate-300 bg-white text-slate-900 text-sm focus:border-ueh-teal focus:outline-none"
              />
            </div>
            <MoodleDropdown
              value={courseFilter}
              onChange={setCourseFilter}
              ariaLabel={tr('Lọc giảng viên theo môn học', 'Filter lecturers by course')}
              icon={<BookOpen className="w-3.5 h-3.5" />}
              menuMinWidthClass="min-w-[240px]"
              triggerClassName="lg:max-w-[260px]"
              options={[
                { value: 'ALL', label: tr('Tất cả học phần', 'All courses') },
                ...data.courses.map((c) => ({
                  value: c.Course_ID,
                  label: formatCourseDisplayName(c),
                })),
                { value: '__UNASSIGNED__', label: tr('Chưa gắn môn học', 'Unassigned') },
              ]}
            />
            <MoodleDropdown
              value={starFilter}
              onChange={(v) => setStarFilter(v as 'ALL' | '5' | '4' | '3' | '1-2')}
              ariaLabel={tr('Lọc theo mức đánh giá sao', 'Filter by rating')}
              icon={<Star className="w-3.5 h-3.5" />}
              align="right"
              menuMinWidthClass="min-w-[165px]"
              options={[
                { value: 'ALL', label: tr('Tất cả mức sao', 'All ratings') },
                { value: '5', label: `5 ${tr('sao', 'stars')}` },
                { value: '4', label: `4 ${tr('sao', 'stars')}` },
                { value: '3', label: `3 ${tr('sao', 'stars')}` },
                { value: '1-2', label: `1–2 ${tr('sao', 'stars')}` },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setTagFilter('')}
              className={`px-2.5 py-1.5 rounded-[1.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                !tagFilter
                  ? 'bg-ueh-teal hover:bg-[#004c54] text-white'
                  : 'bg-slate-100 text-slate-600 hover:text-[#005F69]'
              }`}
            >
              {tr('Tất cả', 'All')}
            </button>
            {QUICK_TAGS.map((tag) => (
              <button
                type="button"
                key={tag}
                onClick={() => setTagFilter((prev) => (prev === tag ? '' : tag))}
                className={`px-2.5 py-1.5 rounded-[1.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  tagFilter === tag
                    ? 'bg-ueh-teal hover:bg-[#004c54] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-[#005F69] dark:hover:text-teal-300'
                }`}
              >
                {localizeLecturerTag(tag, lang)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="space-y-2">
          <div className="text-[11px] font-medium text-slate-500 px-0.5 tabular-nums">
            {tr('Giảng viên', 'Lecturers')}: 0
          </div>
          <div className="bg-[#FAFAFA] rounded-[1.5px] p-10 text-center space-y-3">
            <div className="text-xs text-slate-500">
              {isFiltered
                ? tr('Không tìm thấy giảng viên phù hợp bộ lọc.', 'No lecturers match current filters.')
                : tr('Chưa có hồ sơ giảng viên.', 'No lecturer profiles yet.')}
            </div>
            {isFiltered && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setTagFilter('');
                  setCourseFilter('ALL');
                  setStarFilter('ALL');
                }}
                className="px-3.5 py-1.5 rounded-[1.5px] border border-slate-300 hover:border-[#005F69] text-xs font-semibold text-slate-700 hover:text-[#005F69] transition-colors cursor-pointer"
              >
                {tr('Đặt lại bộ lọc', 'Reset filters')}
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="text-[11px] font-medium text-slate-500 px-0.5 tabular-nums">
            {tr('Giảng viên', 'Lecturers')}: {filtered.length}
          </div>
          <div className="bg-white border border-slate-200 rounded-[1.5px] divide-y divide-slate-200">
          {filtered.map((lec) => {
            const taughtCourses = data.courses.filter((c) => c.Lecturer_ID === lec.Lecturer_ID);
            const ease = getLecturerEaseMeta(lec.Difficulty_Rating, lang);
            const tagList = lec.Tags.split(',')
              .map((t) => t.trim())
              .filter(Boolean);
            const isExpanded = Boolean(expandedIds[lec.Lecturer_ID]);

            return (
              <div key={lec.Lecturer_ID} className="relative">
                {/* Collapsed clean row: Full Name on left, 3-dot menu & dropdown arrow on right */}
                <div
                  role="button"
                  tabIndex={0}
                  aria-expanded={isExpanded}
                  onClick={() => {
                    toggleExpand(lec.Lecturer_ID);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      toggleExpand(lec.Lecturer_ID);
                    }
                  }}
                  className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors cursor-pointer select-none group"
                >
                  <h3 className="text-[14.5px] font-bold text-slate-900 dark:text-white group-hover:text-[#005F69] dark:group-hover:text-teal-300 transition-colors truncate">
                    {lec.Full_Name}
                  </h3>

                  <div className="flex items-center gap-1.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <FloatingMenu
                      title={tr('Tùy chọn', 'Options')}
                      ariaLabel={tr('Tùy chọn giảng viên', 'Lecturer options')}
                      menuWidthClass="w-40"
                      buttonClassName="p-1.5 rounded-[1.5px] text-slate-500 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer"
                    >
                      {(close) => (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              close();
                              onEditLecturer(lec);
                            }}
                            className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5 text-[#666666]" />
                            <span>{tr('Chỉnh sửa', 'Edit')}</span>
                          </button>
                          <div className="my-1 border-t border-[#EAEAEA]" />
                          <button
                            type="button"
                            onClick={() => {
                              close();
                              onDeleteLecturer(lec.Lecturer_ID);
                            }}
                            className="w-full text-left px-3 py-1.5 text-ueh-danger hover:text-[#B91C1C] flex items-center gap-2 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{tr('Xóa giảng viên', 'Delete lecturer')}</span>
                          </button>
                        </>
                      )}
                    </FloatingMenu>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleExpand(lec.Lecturer_ID);
                      }}
                      className="p-1.5 rounded-[1.5px] text-slate-500 hover:text-[#005F69] transition-colors cursor-pointer"
                      title={isExpanded ? tr('Thu gọn thông tin', 'Collapse details') : tr('Xem thông tin đầy đủ', 'Expand details')}
                      aria-label={isExpanded ? tr('Thu gọn thông tin', 'Collapse details') : tr('Xem thông tin đầy đủ', 'Expand details')}
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4" />
                      ) : (
                        <ChevronDown className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Expanded full details */}
                {isExpanded && (
                  <div className="px-4 pb-4 pt-3 border-t border-slate-100 bg-[#FCFCFC] space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="text-xs text-slate-500">
                        {[lec.Department, lec.Email].filter(Boolean).join(' · ') ||
                          tr('Chưa cập nhật khoa / email', 'Department / email not set')}
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-bold text-ueh-orange">
                          {ease.rating} {tr('sao', 'stars')}
                        </div>
                        <div className={`text-xs font-semibold mt-0.5 ${ease.colorClass}`}>
                          {ease.rating}/5 {tr('sao', 'stars')} · {ease.label}
                        </div>
                      </div>
                    </div>

                    {tagList.length > 0 && (
                      <div className="text-xs font-medium text-ueh-teal">
                        {tagList.map((t) => localizeLecturerTag(t, lang)).join(' · ')}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="p-3 rounded-[1.5px] bg-slate-50 border border-slate-100">
                        <div className="text-xs font-bold text-slate-700 mb-1">
                          {tr('Nhận xét', 'Reviews')}
                        </div>
                        <p className="text-xs text-slate-600 whitespace-pre-line leading-relaxed">
                          {lec.Senior_Reviews || '—'}
                        </p>
                      </div>
                      <div className="p-3 rounded-[1.5px] bg-ueh-mint-soft/80 border border-teal-100">
                        <div className="text-xs font-bold text-ueh-teal mb-1">
                          {tr('Chiến lược', 'Tips & Strategy')}
                        </div>
                        <p className="text-xs text-slate-700 whitespace-pre-line leading-relaxed">
                          {lec.High_Score_Tips || '—'}
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 text-xs text-slate-500">
                      {tr('Môn', 'Courses')}:{' '}
                      {taughtCourses.length > 0 ? (
                        taughtCourses.map((c, idx) => (
                          <span key={c.Course_ID}>
                            {idx > 0 && ', '}
                            <button
                              type="button"
                              onClick={() => onOpenCourse(c.Course_ID)}
                              className="text-ueh-teal hover:text-[#F26522] font-semibold transition-colors cursor-pointer"
                            >
                              {formatCourseDisplayName(c)}
                            </button>
                          </span>
                        ))
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          </div>
        </div>
      )}
    </div>
  );
}
