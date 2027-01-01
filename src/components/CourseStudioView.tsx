import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pencil,
  Pin,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  Course,
  CourseMaterial,
  CourseMaterialType,
  CourseTopic,
  ExamFormatType,
  PortalData,
  ProgressWeightMode,
  QuestionBankItem,
  Quiz,
  QuizExamMode,
  QuizGradeMethod,
  QuizQuestion,
  Semester,
} from '../types/academic';
import {
  extractAndParseQuizFile,
  getQuestionTypeLabel,
  ParsedQuestionDraft,
  sortQuizzesChronological,
} from '../utils/quizParser';
import {
  EXAM_FORMATS,
  FINAL_EXAM_GRADING_PRESETS,
  formatCourseDisplayName,
  localizeExamFormat,
  localizeFinalGradingPreset,
  resolveProgressWeightMode,
} from '../utils/uehGrading';
import { GoogleDriveAuthError, MAX_MATERIAL_FILE_BYTES, uploadMaterialAsset } from '../utils/materialHelpers';
import { useAppLanguage } from '../utils/i18n';
import { MathText } from './MathText';
import { MoodleActivityIcon, MoodleBlockHeader, MoodleDropdown, MoodleNavigationBlock } from './MoodleBlocks';
import {
  MoodleAdminBlockIcon,
  MoodleBookIcon,
  MoodleDatabaseIcon,
  MoodleEditSettingsIcon,
  MoodleLessonTreeIcon,
  MoodleQuizCheckIcon,
  MoodleScormPackageIcon,
  MoodleUploadFileIcon,
} from './MoodleIcons';
import { hasRichContent, RichTextEditor, sanitizeRichHtml } from './RichTextEditor';

export type StudioToolId =
  | 'create_course'
  | 'edit_course'
  | 'topics'
  | 'materials'
  | 'backup'
  | 'question_bank'
  | 'quiz_from_bank';

export interface CourseBackupPackage {
  version: number;
  exportedAt: string;
  course: Omit<Course, 'Course_ID' | 'Semester_ID'>;
  topics: { Title: string; Order_Index: number }[];
  materials: Omit<CourseMaterial, 'Material_ID' | 'Course_ID' | 'Created_At'>[];
  quizzes: {
    quiz: Omit<Quiz, 'Quiz_ID' | 'Course_ID' | 'Created_At' | 'Target_Grade_Item_ID'>;
    questions: Omit<QuizQuestion, 'Question_ID' | 'Quiz_ID'>[];
  }[];
  questionBank: Omit<QuestionBankItem, 'Bank_ID' | 'Course_ID' | 'Created_At'>[];
  gradeGroups: { Group_Name: string; Category: string; Group_Weight: number; Equal_Sub_Mode: boolean }[];
  gradeItems: {
    Item_Name: string;
    Category: string;
    Sub_Weight: number;
    Group_Name?: string;
    Deadline_Date: string;
    Note: string;
  }[];
}

interface CourseStudioViewProps {
  data: PortalData;
  initialTool?: StudioToolId;
  initialCourseId?: string;
  onGoDashboard: () => void;
  onOpenCourses: () => void;
  onOpenCourse: (courseId: string) => void;
  onOpenCourseGrades: (courseId: string) => void;
  onOpenCourseSection: (courseId: string, sectionName: string) => void;
  onOpenQuiz: (quizId: string) => void;
  onOpenSchedule: () => void;
  onOpenLecturers: () => void;
  onOpenSettings: () => void;
  onCreateCourse: (payload: Omit<Course, 'Course_ID'>) => string;
  onSaveCourse: (payload: Omit<Course, 'Course_ID'>, existingId?: string) => void;
  onCreateSemester: (payload: Omit<Semester, 'Semester_ID'>) => string;
  onSaveTopic: (courseId: string, title: string, existingTopicId?: string) => void;
  onDeleteTopic: (topicId: string) => void;
  onReorderTopics: (courseId: string, orderedSectionNames: string[]) => void;
  onMoveCourseActivity?: (
    courseId: string,
    itemKind: 'material' | 'quiz',
    itemId: string,
    targetSectionName: string,
    targetItemKey?: string,
    position?: 'before' | 'after'
  ) => void;
  onSaveMaterial: (
    payload: Omit<CourseMaterial, 'Material_ID' | 'Created_At'>,
    existingMaterialId?: string
  ) => void;
  onCloneCourse: (opts: {
    sourceCourseId: string;
    targetSemesterId: string;
    newCourseCode: string;
    newCourseName: string;
    includeTopics: boolean;
    includeMaterials: boolean;
    includeQuizzes: boolean;
    includeQuestionBank: boolean;
    includeGradeStructure: boolean;
  }) => string | null;
  onImportCourseBackup: (pkg: CourseBackupPackage, targetSemesterId: string) => string | null;
  onAddQuestionBankItems: (
    courseId: string,
    category: string,
    items: ParsedQuestionDraft[]
  ) => number;
  onDeleteQuestionBankItem: (bankId: string) => void;
  onClearQuestionBankCategory: (courseId: string, category: string) => void;
  onCreateQuizFromBank: (
    quizPayload: Omit<Quiz, 'Quiz_ID' | 'Created_At'>,
    questionsPayload: Omit<QuizQuestion, 'Quiz_ID' | 'Question_ID'>[]
  ) => string;
  onOpenQuizEditor: (courseId?: string, sectionName?: string) => void;
}

const MAX_FILE_BYTES = MAX_MATERIAL_FILE_BYTES;

function stripFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx > 0 ? fileName.slice(0, idx) : fileName;
}

function detectMaterialTypeFromFileName(fileName: string): CourseMaterialType {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.doc') || lower.endsWith('.docx')) return 'word';
  if (lower.endsWith('.xls') || lower.endsWith('.xlsx') || lower.endsWith('.csv')) return 'excel';
  if (lower.endsWith('.ppt') || lower.endsWith('.pptx')) return 'ppt';
  return 'note';
}

export function CourseStudioView({
  data,
  initialTool = 'create_course',
  initialCourseId,
  onGoDashboard,
  onOpenCourses,
  onOpenCourse,
  onOpenCourseGrades,
  onOpenCourseSection,
  onOpenQuiz,
  onOpenSchedule,
  onOpenLecturers,
  onOpenSettings,
  onCreateCourse,
  onSaveCourse,
  onCreateSemester,
  onSaveTopic,
  onDeleteTopic,
  onReorderTopics,
  onMoveCourseActivity,
  onSaveMaterial,
  onCloneCourse,
  onImportCourseBackup,
  onAddQuestionBankItems,
  onDeleteQuestionBankItem,
  onClearQuestionBankCategory,
  onCreateQuizFromBank,
  onOpenQuizEditor,
}: CourseStudioViewProps) {
  const { lang, tr } = useAppLanguage();
  const studioTools: {
    id: StudioToolId;
    label: string;
    subtitle: string;
    renderIcon: (cls: string) => React.ReactNode;
  }[] = [
    {
      id: 'create_course',
      label: tr('Tạo khóa học', 'Create Course'),
      subtitle: tr('Thiết lập lớp học phần mới', 'Set up a new course section'),
      renderIcon: (cls) => <MoodleBookIcon className={cls} />,
    },
    {
      id: 'topics',
      label: tr('Quản lý tiểu mục', 'Manage Topics'),
      subtitle: tr('Tạo, sửa và sắp xếp chủ đề, tài liệu', 'Add, edit, and reorder topics/items'),
      renderIcon: (cls) => <MoodleLessonTreeIcon className={cls} />,
    },
    {
      id: 'materials',
      label: tr('Tải tài liệu', 'Upload Materials'),
      subtitle: tr('Tệp ≤ 100MB, link, ghi chú', 'Files ≤ 100MB, links, notes'),
      renderIcon: (cls) => <MoodleUploadFileIcon className={cls} />,
    },
    {
      id: 'backup',
      label: tr('Sao lưu và Nhân bản', 'Backup and Clone'),
      subtitle: tr('Nhân bản môn, xuất/nhập gói', 'Clone course, export/import pack'),
      renderIcon: (cls) => <MoodleScormPackageIcon className={cls} />,
    },
    {
      id: 'question_bank',
      label: tr('Ngân hàng câu hỏi', 'Question Bank'),
      subtitle: tr('Hỗ trợ import Moodle XML', 'Supports Moodle XML import'),
      renderIcon: (cls) => <MoodleDatabaseIcon className={cls} />,
    },
    {
      id: 'quiz_from_bank',
      label: tr('Tạo bài kiểm tra', 'Build Exam'),
      subtitle: tr('Lấy đề từ ngân hàng câu hỏi', 'Generate exam from question bank'),
      renderIcon: (cls) => <MoodleQuizCheckIcon className={cls} />,
    },
  ];
  const materialTypeOptions: { value: CourseMaterialType; label: string }[] = [
    { value: 'pdf', label: tr('Tài liệu PDF', 'PDF Document') },
    { value: 'word', label: tr('Tài liệu Word (.docx/.doc)', 'Word Document (.docx/.doc)') },
    { value: 'excel', label: tr('Bảng tính Excel (.xlsx/.csv)', 'Excel Spreadsheet (.xlsx/.csv)') },
    { value: 'ppt', label: tr('Bài giảng PowerPoint (.pptx)', 'PowerPoint Slides (.pptx)') },
    { value: 'folder', label: tr('Thư mục tài liệu', 'Material Folder') },
    { value: 'link', label: tr('Liên kết ngoài / URL', 'External Link / URL') },
    { value: 'note', label: tr('Ghi chú / Thông báo học tập', 'Study Note / Announcement') },
    { value: 'announcement', label: tr('Diễn đàn / Thông báo lớp', 'Forum / Class Announcement') },
  ];
  const [activeTool, setActiveTool] = useState<StudioToolId>(initialTool);
  const [courseFormMode, setCourseFormMode] = useState<'create' | 'edit'>(
    initialTool === 'edit_course' ? 'edit' : 'create'
  );
  const [targetCourseId, setTargetCourseId] = useState<string>(
    initialCourseId || data.courses[0]?.Course_ID || ''
  );

  const activeCourse = useMemo(
    () => data.courses.find((c) => c.Course_ID === targetCourseId) || data.courses[0] || null,
    [data.courses, targetCourseId]
  );

  // ---------------- 1. CREATE / EDIT COURSE STATE ----------------
  const [showQuickSem, setShowQuickSem] = useState(data.semesters.length === 0);
  const [quickSemName, setQuickSemName] = useState('HK1 (2026-2027)');
  const [quickSemYear, setQuickSemYear] = useState('2026-2027');

  const [courseCode, setCourseCode] = useState('');
  const [courseName, setCourseName] = useState('');
  const [semesterId, setSemesterId] = useState(data.semesters[0]?.Semester_ID || '');
  const [credits, setCredits] = useState(3);
  const [lecturerId, setLecturerId] = useState('');
  const [progressWeight, setProgressWeight] = useState(50);
  const [finalWeight, setFinalWeight] = useState(50);
  const [progressWeightMode, setProgressWeightMode] = useState<ProgressWeightMode>('inner_pct');
  const [targetScore, setTargetScore] = useState(8.5);
  const [retakeOfId, setRetakeOfId] = useState('');
  const [examFormat, setExamFormat] = useState<ExamFormatType | ''>('Trắc nghiệm');
  const [examFormatCustom, setExamFormatCustom] = useState('');
  const [finalExamGradingMethod, setFinalExamGradingMethod] = useState('');
  const [resourceLink, setResourceLink] = useState('');
  const [excludeGpa, setExcludeGpa] = useState(false);
  const [lastCreatedCourseId, setLastCreatedCourseId] = useState<string | null>(null);
  const [savedEditCourseId, setSavedEditCourseId] = useState<string | null>(null);

  const populateFormFromCourse = (c: Course) => {
    setCourseCode(c.Course_Code || '');
    setCourseName(c.Course_Name || '');
    setSemesterId(c.Semester_ID || data.semesters[0]?.Semester_ID || '');
    setCredits(c.Credits || 3);
    setLecturerId(c.Lecturer_ID || '');
    setProgressWeight(c.Progress_Weight ?? 50);
    setFinalWeight(c.Final_Weight ?? Math.max(0, 100 - (c.Progress_Weight ?? 50)));
    setProgressWeightMode(resolveProgressWeightMode(c));
    setTargetScore(c.Target_Score_10 ?? 8.5);
    setRetakeOfId(c.Retake_Of_ID || '');
    setExamFormat(c.Exam_Format || '');
    setExamFormatCustom(c.Exam_Format_Custom || '');
    setFinalExamGradingMethod(c.Final_Exam_Grading_Method || '');
    setResourceLink(c.Resource_Link || '');
    setExcludeGpa(Boolean(c.Exclude_GPA));
  };

  const resetFormToCreate = () => {
    setCourseCode('');
    setCourseName('');
    setSemesterId(data.semesters[0]?.Semester_ID || '');
    setCredits(3);
    setLecturerId('');
    setProgressWeight(50);
    setFinalWeight(50);
    setProgressWeightMode('inner_pct');
    setTargetScore(8.5);
    setRetakeOfId('');
    setExamFormat('Trắc nghiệm');
    setExamFormatCustom('');
    setFinalExamGradingMethod('');
    setResourceLink('');
    setExcludeGpa(false);
  };

  useEffect(() => {
    setActiveTool(initialTool);
    if (initialTool === 'edit_course') {
      setCourseFormMode('edit');
    } else if (initialTool === 'create_course') {
      setCourseFormMode('create');
      resetFormToCreate();
    }
    if (initialCourseId) {
      setTargetCourseId(initialCourseId);
    }
    setLastCreatedCourseId(null);
    setSavedEditCourseId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTool, initialCourseId]);

  useEffect(() => {
    if (courseFormMode === 'edit' && activeCourse) {
      populateFormFromCourse(activeCourse);
      setSavedEditCourseId(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [courseFormMode, activeCourse?.Course_ID]);

  const invalidCourseWeight = Math.abs(progressWeight + finalWeight - 100) > 0.01;
  const otherCoursesForRetake = useMemo(
    () =>
      data.courses.filter(
        (c) => courseFormMode !== 'edit' || !activeCourse || c.Course_ID !== activeCourse.Course_ID
      ),
    [data.courses, courseFormMode, activeCourse]
  );

  const handleQuickCreateSemester = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickSemName.trim()) return;
    const newSemId = onCreateSemester({
      Semester_Name: quickSemName.trim(),
      Academic_Year: quickSemYear.trim() || '2026-2027',
      Target_GPA_10: 8.0,
      Target_GPA_4: 3.2,
      Status: 'Active',
      Note: '',
    });
    setSemesterId(newSemId);
    setShowQuickSem(false);
  };

  const handleCourseFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = courseName.trim();
    const cleanSem = semesterId || data.semesters[0]?.Semester_ID || '';
    if (!cleanName || !cleanSem || invalidCourseWeight) return;

    if (courseFormMode === 'edit' && activeCourse) {
      onSaveCourse(
        {
          Semester_ID: cleanSem,
          Course_Code: courseCode.trim().toUpperCase(),
          Course_Name: cleanName,
          Credits: Math.max(1, Math.round(Number(credits) || 3)),
          Lecturer_ID: lecturerId,
          Progress_Weight: progressWeight,
          Final_Weight: finalWeight,
          Final_Exam_Score: activeCourse.Final_Exam_Score,
          Target_Score_10: Math.min(10, Math.max(0, Number(targetScore) || 0)),
          Exclude_GPA: excludeGpa,
          Status: activeCourse.Status ?? 'Active',
          Resource_Link: resourceLink.trim(),
          Retake_Of_ID: retakeOfId,
          Progress_Equal_Mode: progressWeightMode === 'equal',
          Progress_Weight_Mode: progressWeightMode,
          Exam_Date: activeCourse.Exam_Date,
          Exam_Time: activeCourse.Exam_Time,
          Exam_Room: activeCourse.Exam_Room,
          Exam_Duration_Min: activeCourse.Exam_Duration_Min,
          Exam_Format: examFormat,
          Exam_Format_Custom: examFormat === 'Khác' ? examFormatCustom.trim() : '',
          Final_Exam_Grading_Method: finalExamGradingMethod.trim(),
        },
        activeCourse.Course_ID
      );
      setSavedEditCourseId(activeCourse.Course_ID);
      return;
    }

    const newId = onCreateCourse({
      Semester_ID: cleanSem,
      Course_Code: courseCode.trim().toUpperCase(),
      Course_Name: cleanName,
      Credits: Math.max(1, Math.round(Number(credits) || 3)),
      Lecturer_ID: lecturerId,
      Progress_Weight: progressWeight,
      Final_Weight: finalWeight,
      Final_Exam_Score: null,
      Target_Score_10: Math.min(10, Math.max(0, Number(targetScore) || 8)),
      Exclude_GPA: excludeGpa,
      Status: 'Active',
      Resource_Link: resourceLink.trim(),
      Retake_Of_ID: retakeOfId,
      Progress_Equal_Mode: progressWeightMode === 'equal',
      Progress_Weight_Mode: progressWeightMode,
      Exam_Format: examFormat,
      Exam_Format_Custom: examFormat === 'Khác' ? examFormatCustom.trim() : '',
      Final_Exam_Grading_Method: finalExamGradingMethod.trim(),
    });
    setTargetCourseId(newId);
    setLastCreatedCourseId(newId);
    resetFormToCreate();
  };

  // ---------------- 2. TOPICS MANAGEMENT STATE ----------------
  const selectedCourseSections = useMemo(() => {
    if (!activeCourse) return [] as { name: string; topic?: CourseTopic }[];
    const list: { name: string; topic?: CourseTopic }[] = [];
    const seen = new Set<string>(['Chung']);
    (data.courseTopics || [])
      .filter((t) => t.Course_ID === activeCourse.Course_ID)
      .sort((a, b) => a.Order_Index - b.Order_Index)
      .forEach((t) => {
        const n = t.Title.trim();
        if (n && !seen.has(n)) {
          seen.add(n);
          list.push({ name: n, topic: t });
        }
      });
    (data.courseMaterials || [])
      .filter((m) => m.Course_ID === activeCourse.Course_ID)
      .forEach((m) => {
        const n = (m.Topic_Name || '').trim();
        if (n && !seen.has(n)) {
          seen.add(n);
          list.push({ name: n });
        }
      });
    (data.quizzes || [])
      .filter((q) => q.Course_ID === activeCourse.Course_ID)
      .forEach((q) => {
        const n = (q.Section_Name || '').trim();
        if (n && !seen.has(n)) {
          seen.add(n);
          list.push({ name: n });
        }
      });
    return list;
  }, [activeCourse, data.courseTopics, data.courseMaterials, data.quizzes]);

  const [newTopicTitle, setNewTopicTitle] = useState('');
  const [editingTopicId, setEditingTopicId] = useState<string | null>(null);
  const [editingTopicTitle, setEditingTopicTitle] = useState('');
  const [dragSecName, setDragSecName] = useState<string | null>(null);
  const [overSecName, setOverSecName] = useState<string | null>(null);
  const [dragStudioItem, setDragStudioItem] = useState<{
    kind: 'material' | 'quiz';
    id: string;
    key: string;
    sectionName: string;
  } | null>(null);
  const [overStudioItemDrop, setOverStudioItemDrop] = useState<{
    sectionName: string;
    key?: string;
    pos: 'before' | 'after' | 'into';
  } | null>(null);

  type StudioSectionActivity =
    | { kind: 'material'; key: string; order?: number; createdAt: string; material: CourseMaterial }
    | { kind: 'quiz'; key: string; order?: number; createdAt: string; quiz: Quiz };

  const getOrderedStudioSectionActivities = (sectionName: string): StudioSectionActivity[] => {
    if (!activeCourse) return [];
    const mats: StudioSectionActivity[] = (data.courseMaterials || [])
      .filter((m) => m.Course_ID === activeCourse.Course_ID && (m.Topic_Name || 'Chung').trim() === sectionName)
      .map((m) => ({
        kind: 'material',
        key: `mat:${m.Material_ID}`,
        order: typeof m.Order_Index === 'number' && Number.isFinite(m.Order_Index) ? m.Order_Index : undefined,
        createdAt: m.Created_At || '',
        material: m,
      }));
    const qzs: StudioSectionActivity[] = sortQuizzesChronological(
      (data.quizzes || []).filter(
        (q) => q.Course_ID === activeCourse.Course_ID && (q.Section_Name || 'Chung').trim() === sectionName
      )
    ).map((q) => ({
      kind: 'quiz',
      key: `quiz:${q.Quiz_ID}`,
      order: typeof q.Order_Index === 'number' && Number.isFinite(q.Order_Index) ? q.Order_Index : undefined,
      createdAt: q.Created_At || '',
      quiz: q,
    }));

    const combined = [...mats, ...qzs];
    if (combined.length <= 1) return combined;

    const seenOrders = new Set<number>();
    let allDistinctOrders = true;
    for (const item of combined) {
      if (item.order === undefined || seenOrders.has(item.order)) {
        allDistinctOrders = false;
        break;
      }
      seenOrders.add(item.order);
    }

    return combined.sort((a, b) => {
      const aPinned = a.kind === 'material' && Boolean(a.material.Is_Pinned);
      const bPinned = b.kind === 'material' && Boolean(b.material.Is_Pinned);
      if (aPinned !== bPinned) return aPinned ? -1 : 1;
      if (allDistinctOrders) return (a.order as number) - (b.order as number);
      const cmp = a.createdAt.localeCompare(b.createdAt);
      if (cmp !== 0) return cmp;
      return (a.order ?? 999999) - (b.order ?? 999999);
    });
  };

  const clearStudioActivityDrag = () => {
    setDragStudioItem(null);
    setOverStudioItemDrop(null);
  };

  // ---------------- 3. MATERIAL UPLOAD STATE ----------------
  const [matTopic, setMatTopic] = useState('Chung');
  const [matType, setMatType] = useState<CourseMaterialType>('pdf');
  const [matTitle, setMatTitle] = useState('');
  const [matUrl, setMatUrl] = useState('');
  const [matFileName, setMatFileName] = useState('');
  const [matFileDataUrl, setMatFileDataUrl] = useState('');
  const [matEmbedUrl, setMatEmbedUrl] = useState('');
  const [matDriveFileId, setMatDriveFileId] = useState('');
  const [matDriveWebViewLink, setMatDriveWebViewLink] = useState('');
  const [matFileSizeBytes, setMatFileSizeBytes] = useState<number>(0);
  const [matContent, setMatContent] = useState('');
  const [matWarning, setMatWarning] = useState('');
  const [matPinned, setMatPinned] = useState(false);
  const [matEditorResetNonce, setMatEditorResetNonce] = useState(0);
  const [matFileError, setMatFileError] = useState('');
  const matFileInputRef = useRef<HTMLInputElement | null>(null);

  const handleMaterialFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setMatFileError(
        tr(
          'File vượt quá giới hạn 100MB. Vui lòng chọn file nhẹ hơn hoặc dán liên kết URL.',
          'File exceeds the 100MB limit. Please choose a smaller file or paste a URL link.'
        )
      );
      return;
    }
    try {
      const uploaded = await uploadMaterialAsset(file);
      const baseName = stripFileExtension(file.name);
      setMatFileName(uploaded.fileName);
      setMatFileDataUrl(uploaded.fileDataUrl || '');
      if (uploaded.url) setMatUrl(uploaded.url);
      setMatEmbedUrl(uploaded.embedUrl || '');
      setMatDriveFileId(uploaded.driveFileId || '');
      setMatDriveWebViewLink(uploaded.driveWebViewLink || '');
      setMatFileSizeBytes(uploaded.sizeBytes);
      setMatType(uploaded.materialType);
      setMatFileError('');
      setMatTitle((prev) => {
        const prevBase = matFileName ? stripFileExtension(matFileName) : '';
        return !prev.trim() || prev.trim() === prevBase ? baseName : prev;
      });
    } catch (err) {
      setMatFileError(
        err instanceof GoogleDriveAuthError || err instanceof Error
          ? err.message
          : tr(
              'Không thể đọc hoặc lưu tệp này. Vui lòng thử lại.',
              'Could not read or save this file. Please try again.'
            )
      );
    }
    e.target.value = '';
  };

  const handleMaterialSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse) return;
    const isLink = matType === 'link';
    const fallbackTitle = matFileName ? stripFileExtension(matFileName) : '';
    const resolvedTitle = matTitle.trim() || fallbackTitle;
    const cleanHtml = sanitizeRichHtml(matContent);
    const hasContent = hasRichContent(cleanHtml);
    if (isLink && !resolvedTitle) return;
    if (!isLink && !resolvedTitle && !hasContent && !matUrl.trim()) return;

    const targetTopic = matTopic.trim() || 'Chung';
    const existingCount = (data.courseMaterials || []).filter(
      (m) => m.Course_ID === activeCourse.Course_ID && (m.Topic_Name || 'Chung') === targetTopic
    ).length;

    onSaveMaterial({
      Course_ID: activeCourse.Course_ID,
      Topic_Name: targetTopic,
      Title:
        resolvedTitle ||
        (hasContent ? tr('Ghi chú học tập', 'Study note') : tr('Tài liệu học tập', 'Course material')),
      Material_Type: matType,
      Url: matUrl.trim() || undefined,
      Embed_Url: matEmbedUrl || undefined,
      File_Name: matFileName || undefined,
      File_Data_Url: matFileDataUrl || undefined,
      Drive_File_Id: matDriveFileId || undefined,
      Drive_Web_View_Link: matDriveWebViewLink || undefined,
      File_Size_Bytes: matFileSizeBytes || undefined,
      Content: hasContent ? cleanHtml : undefined,
      Highlight_Warning: matWarning.trim() || undefined,
      Is_Completed: false,
      Is_Pinned: matPinned,
      Order_Index: existingCount + 1,
    });

    setMatTitle('');
    setMatUrl('');
    setMatEmbedUrl('');
    setMatDriveFileId('');
    setMatDriveWebViewLink('');
    setMatFileName('');
    setMatFileDataUrl('');
    setMatFileSizeBytes(0);
    setMatContent('');
    setMatWarning('');
    setMatPinned(false);
    setMatFileError('');
    setMatEditorResetNonce((n) => n + 1);
  };

  // ---------------- 4. BACKUP & CLONE STATE ----------------
  const [cloneSourceId, setCloneSourceId] = useState(activeCourse?.Course_ID || '');
  const [cloneTargetSemId, setCloneTargetSemId] = useState(data.semesters[0]?.Semester_ID || '');
  const [cloneCode, setCloneCode] = useState('');
  const [cloneName, setCloneName] = useState('');
  const [cloneTopics, setCloneTopics] = useState(true);
  const [cloneMaterials, setCloneMaterials] = useState(true);
  const [cloneQuizzes, setCloneQuizzes] = useState(true);
  const [cloneBank, setCloneBank] = useState(true);
  const [cloneGrades, setCloneGrades] = useState(true);
  const [restoreSemId, setRestoreSemId] = useState(data.semesters[0]?.Semester_ID || '');
  const [restoreError, setRestoreError] = useState('');
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const handleExportCourseBackup = () => {
    const src = data.courses.find((c) => c.Course_ID === (cloneSourceId || activeCourse?.Course_ID));
    if (!src) return;
    const { Course_ID: _cid, Semester_ID: _sid, ...courseRest } = src;
    const topics = (data.courseTopics || [])
      .filter((t) => t.Course_ID === src.Course_ID)
      .sort((a, b) => a.Order_Index - b.Order_Index)
      .map((t) => ({ Title: t.Title, Order_Index: t.Order_Index }));
    const materials = (data.courseMaterials || [])
      .filter((m) => m.Course_ID === src.Course_ID)
      .map(({ Material_ID: _mid, Course_ID: _mcid, Created_At: _cat, ...rest }) => rest);
    const quizzes = (data.quizzes || [])
      .filter((q) => q.Course_ID === src.Course_ID)
      .map((q) => {
        const {
          Quiz_ID: _qid,
          Course_ID: _qcid,
          Created_At: _qcat,
          Target_Grade_Item_ID: _tg,
          ...qRest
        } = q;
        const questions = (data.quizQuestions || [])
          .filter((qq) => qq.Quiz_ID === q.Quiz_ID)
          .sort((a, b) => a.Order_Index - b.Order_Index)
          .map(({ Question_ID: _qqid, Quiz_ID: _qqqid, ...qqRest }) => qqRest);
        return { quiz: qRest, questions };
      });
    const questionBank = (data.questionBank || [])
      .filter((b) => b.Course_ID === src.Course_ID)
      .map(({ Bank_ID: _bid, Course_ID: _bcid, Created_At: _bcat, ...rest }) => rest);
    const groups = (data.gradeGroups || []).filter((g) => g.Course_ID === src.Course_ID);
    const groupById: Record<string, string> = {};
    groups.forEach((g) => {
      groupById[g.Group_ID] = g.Group_Name;
    });
    const gradeGroups = groups.map((g) => ({
      Group_Name: g.Group_Name,
      Category: g.Category,
      Group_Weight: g.Group_Weight,
      Equal_Sub_Mode: g.Equal_Sub_Mode,
    }));
    const gradeItems = data.gradeItems
      .filter((it) => it.Course_ID === src.Course_ID)
      .map((it) => ({
        Item_Name: it.Item_Name,
        Category: it.Category,
        Sub_Weight: it.Sub_Weight,
        Group_Name: it.Group_ID ? groupById[it.Group_ID] : undefined,
        Deadline_Date: it.Deadline_Date,
        Note: it.Note,
      }));

    const pkg: CourseBackupPackage = {
      version: 1,
      exportedAt: new Date().toISOString(),
      course: courseRest,
      topics,
      materials,
      quizzes,
      questionBank,
      gradeGroups,
      gradeItems,
    };
    const blob = new Blob([JSON.stringify(pkg, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `UEH-LMS-Backup-${(src.Course_Code || src.Course_Name).replace(/\s+/g, '_')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRestoreFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setRestoreError('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as CourseBackupPackage;
      if (!parsed || !parsed.course || !parsed.course.Course_Name) {
        setRestoreError(tr('File sao lưu không đúng định dạng khóa học.', 'Invalid course backup file format.'));
        return;
      }
      const sem = restoreSemId || data.semesters[0]?.Semester_ID || '';
      if (!sem) {
        setRestoreError(
          tr(
            'Vui lòng tạo ít nhất 1 học kỳ trước khi khôi phục khóa học.',
            'Please create at least 1 semester before restoring a course.'
          )
        );
        return;
      }
      const newCid = onImportCourseBackup(parsed, sem);
      if (newCid) {
        setTargetCourseId(newCid);
      }
    } catch {
      setRestoreError(tr('Không thể đọc file sao lưu JSON.', 'Could not read JSON backup file.'));
    }
  };

  // ---------------- 5. QUESTION BANK (Moodle XML) STATE ----------------
  const [bankCategoryInput, setBankCategoryInput] = useState('Chương 1');
  const [bankFilterCategory, setBankFilterCategory] = useState('ALL');
  const [xmlWarnings, setXmlWarnings] = useState<string[]>([]);
  const [xmlError, setXmlError] = useState('');
  const [xmlPreview, setXmlPreview] = useState<ParsedQuestionDraft[] | null>(null);
  const [xmlPreserveCategory, setXmlPreserveCategory] = useState(true);
  const xmlInputRef = useRef<HTMLInputElement | null>(null);

  const courseBankItems = useMemo(
    () =>
      activeCourse
        ? (data.questionBank || []).filter((b) => b.Course_ID === activeCourse.Course_ID)
        : [],
    [data.questionBank, activeCourse]
  );

  const bankCategories = useMemo(() => {
    const set = new Set<string>();
    courseBankItems.forEach((b) => {
      if (b.Category) set.add(b.Category);
    });
    return Array.from(set);
  }, [courseBankItems]);

  const filteredBankItems = useMemo(
    () =>
      bankFilterCategory === 'ALL'
        ? courseBankItems
        : courseBankItems.filter((b) => b.Category === bankFilterCategory),
    [courseBankItems, bankFilterCategory]
  );

  const handleBankFileUpload = async (file: File) => {
    setXmlError('');
    setXmlWarnings([]);
    setXmlPreview(null);
    try {
      const res = await extractAndParseQuizFile(file, lang);
      setXmlWarnings(res.warnings);
      if (res.questions.length === 0) {
        setXmlError(
          tr(
            'Không tìm thấy câu hỏi hợp lệ trong tệp này.',
            'No valid questions found in this file.'
          )
        );
        return;
      }
      setXmlPreview(res.questions);
    } catch (err) {
      setXmlError(
        err instanceof Error
          ? err.message
          : tr('Không đọc được file XML / đề thi.', 'Could not read XML / quiz file.')
      );
    }
  };

  const handleCommitXmlPreviewToBank = () => {
    if (!activeCourse || !xmlPreview || xmlPreview.length === 0) return;
    if (xmlPreserveCategory) {
      const grouped: Record<string, ParsedQuestionDraft[]> = {};
      xmlPreview.forEach((q) => {
        const cat = (q.Section && q.Section !== 'Chung' ? q.Section : bankCategoryInput.trim()) || 'Chung';
        if (!grouped[cat]) grouped[cat] = [];
        grouped[cat].push(q);
      });
      Object.entries(grouped).forEach(([cat, items]) => {
        onAddQuestionBankItems(activeCourse.Course_ID, cat, items);
      });
    } else {
      onAddQuestionBankItems(activeCourse.Course_ID, bankCategoryInput.trim() || 'Chung', xmlPreview);
    }
    setXmlPreview(null);
    setXmlWarnings([]);
  };

  // ---------------- 6. CREATE QUIZ FROM QUESTION BANK STATE ----------------
  const [quizTitle, setQuizTitle] = useState('');
  const [quizSection, setQuizSection] = useState('Mock Test');
  const [quizTimeLimit, setQuizTimeLimit] = useState(45);
  const [quizMode, setQuizMode] = useState<QuizExamMode>('practice');
  const [quizGradeMethod, setQuizGradeMethod] = useState<QuizGradeMethod>('highest');
  const [quizMaxAttempts, setQuizMaxAttempts] = useState(0);
  const [quizOpenAt, setQuizOpenAt] = useState('');
  const [quizCloseAt, setQuizCloseAt] = useState('');
  const [quizShuffleQ, setQuizShuffleQ] = useState(true);
  const [quizShuffleOpt, setQuizShuffleOpt] = useState(true);
  const [bankPickCategory, setBankPickCategory] = useState('ALL');
  const [bankPickMode, setBankPickMode] = useState<'all' | 'random' | 'manual'>('all');
  const [bankRandomCount, setBankRandomCount] = useState(20);
  const [manualSelectedIds, setManualSelectedIds] = useState<Record<string, boolean>>({});

  const poolForQuiz = useMemo(
    () =>
      bankPickCategory === 'ALL'
        ? courseBankItems
        : courseBankItems.filter((b) => b.Category === bankPickCategory),
    [courseBankItems, bankPickCategory]
  );

  const handleCreateQuizFromBankSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse || !quizTitle.trim()) return;
    let chosen: QuestionBankItem[] = [];
    if (bankPickMode === 'all') {
      chosen = poolForQuiz;
    } else if (bankPickMode === 'random') {
      const shuffled = [...poolForQuiz];
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
      }
      chosen = shuffled.slice(0, Math.min(shuffled.length, Math.max(1, Number(bankRandomCount) || 10)));
    } else {
      chosen = poolForQuiz.filter((b) => manualSelectedIds[b.Bank_ID]);
    }
    if (chosen.length === 0) return;

    const newQid = onCreateQuizFromBank(
      {
        Course_ID: activeCourse.Course_ID,
        Title: quizTitle.trim(),
        Section_Name: quizSection.trim() || 'Chung',
        Description: '',
        Open_At: quizOpenAt,
        Close_At: quizCloseAt,
        Time_Limit_Min: Math.max(0, Number(quizTimeLimit) || 0),
        Auto_Submit_On_Expire: true,
        Max_Attempts: Math.max(0, Number(quizMaxAttempts) || 0),
        Grade_Method: quizGradeMethod,
        Pass_Score_10: 5.0,
        Questions_Per_Page: 0,
        Random_Count: 0,
        Shuffle_Questions: quizShuffleQ,
        Shuffle_Options: quizShuffleOpt,
        Allow_Review: true,
        Exam_Mode: quizMode,
      },
      chosen.map((b, idx) => ({
        Section: b.Category || 'Chung',
        Question_Type: b.Question_Type,
        Prompt: b.Prompt,
        Image_Data_Url: b.Image_Data_Url || undefined,
        Options: b.Options,
        Correct_Option_Ids: b.Correct_Option_Ids,
        Accepted_Answers: b.Accepted_Answers,
        Case_Sensitive: b.Case_Sensitive,
        Matching_Pairs: b.Matching_Pairs,
        Matching_Distractors: b.Matching_Distractors,
        Drag_Drop_Choices: b.Drag_Drop_Choices,
        Points: b.Points || 1,
        Explanation: b.Explanation || '',
        Order_Index: idx + 1,
      }))
    );
    setQuizTitle('');
    onOpenQuiz(newQid);
  };

  const inpCls =
    'w-full px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-[#333333] dark:text-slate-100 focus:border-[#005F69] focus:outline-none';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* LEFT 9 COLS: TRUNG TÂM QUẢN TRỊ KHÓA HỌC */}
      <div className="lg:col-span-9 space-y-5">
        <div className="bg-white dark:bg-slate-900 rounded-[1.5px]">
          <MoodleBlockHeader
            title={tr('Trung tâm Quản trị Khóa học', 'Course Management Studio')}
            moodleIcon={<MoodleAdminBlockIcon className="w-7 h-7" />}
            asH1
            right={
              activeCourse ? (
                <button
                  type="button"
                  onClick={() => onOpenCourse(activeCourse.Course_ID)}
                  className="px-3 py-1.5 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] transition-colors text-white text-xs font-semibold cursor-pointer"
                >
                  {tr('Vào học phần đang chọn', 'Open selected course')}
                </button>
              ) : null
            }
          />

          {/* UEH LMS Icon + Function Label Grid */}
          <div className="p-4 sm:p-5 border-b border-[#EAEAEA] dark:border-slate-800 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2.5">
              {studioTools.map((tool) => {
                const isFirstCourseTile = tool.id === 'create_course';
                const isEditTile = isFirstCourseTile && courseFormMode === 'edit' && Boolean(activeCourse);
                const displayLabel = isEditTile ? tr('Sửa khóa học', 'Edit Course') : tool.label;
                const displaySubtitle = isEditTile
                  ? tr('Cập nhật học phần đang chọn', 'Update selected course')
                  : tool.subtitle;
                const active = isFirstCourseTile
                  ? activeTool === 'create_course' || activeTool === 'edit_course'
                  : activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      if (isFirstCourseTile) {
                        setActiveTool(courseFormMode === 'edit' && activeCourse ? 'edit_course' : 'create_course');
                      } else {
                        setActiveTool(tool.id);
                      }
                    }}
                    className={`group flex flex-col items-center text-center p-3 rounded-[1.5px] border transition-all cursor-pointer ${
                      active
                        ? 'border-[#F26522] dark:border-orange-400 bg-[#FAFAFA] dark:bg-slate-800/80 shadow-[0_3px_10px_rgba(0,0,0,0.13)]'
                        : 'border-transparent bg-[#FAFAFA] dark:bg-slate-900 shadow-[0_3px_10px_rgba(0,0,0,0.13)] dark:shadow-[0_3px_10px_rgba(0,0,0,0.4)] hover:shadow-[0_6px_16px_rgba(0,0,0,0.19)]'
                    }`}
                  >
                    <span className="w-10 h-10 flex items-center justify-center mb-2 shrink-0">
                      {isEditTile ? (
                        <MoodleEditSettingsIcon className="w-9 h-9" />
                      ) : (
                        tool.renderIcon('w-9 h-9')
                      )}
                    </span>
                    <span className="text-[12.5px] font-bold text-[#333333] dark:text-slate-100 group-hover:text-[#005F69] dark:group-hover:text-teal-300 leading-tight transition-colors">
                      {displayLabel}
                    </span>
                    <span className="text-[10.5px] text-[#666666] dark:text-slate-400 mt-1 leading-snug">
                      {displaySubtitle}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Active Course Context Selector (shown for tools that operate on a course) */}
            {activeTool !== 'create_course' && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-[#F0F0F0] dark:border-slate-800 text-xs">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <label htmlFor="studio-target-course" className="font-bold text-[#333333] dark:text-slate-200 whitespace-nowrap">
                    {tr('Khóa học thao tác:', 'Target course:')}
                  </label>
                  {data.courses.length > 0 ? (
                    <select
                      id="studio-target-course"
                      name="studioTargetCourse"
                      value={activeCourse?.Course_ID || ''}
                      onChange={(e) => setTargetCourseId(e.target.value)}
                      className="px-3 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-semibold text-[#005F69] dark:text-teal-300 max-w-md w-full focus:border-[#005F69] focus:outline-none"
                    >
                      {data.courses.map((c) => (
                        <option key={c.Course_ID} value={c.Course_ID}>
                          {formatCourseDisplayName(c)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <span className="text-[#888888]">
                      {tr(
                        'Chưa có khóa học nào — hãy tạo khóa học đầu tiên ở mục "Tạo khóa học".',
                        'No courses yet — create your first course under "Create Course".'
                      )}
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* TOOL WORKSPACE BODY */}
          <div className="p-4 sm:p-6">
            {/* 1. TẠO / SỬA KHÓA HỌC */}
            {(activeTool === 'create_course' || activeTool === 'edit_course') && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EAEAEA] dark:border-slate-800">
                  <div>
                    <h2 className="text-[15px] font-bold text-[#333333] dark:text-white">
                      {courseFormMode === 'edit' && activeCourse
                        ? `${tr('Chỉnh sửa học phần', 'Edit course')}: ${formatCourseDisplayName(activeCourse)}`
                        : tr('Tạo khóa học mới', 'Create new course')}
                    </h2>
                    <p className="text-xs text-[#666666] dark:text-slate-400">
                      {tr(
                        'Tên khóa học hiển thị dạng Mã lớp học phần - Tên học phần.',
                        'Course display name follows Class code - Course title.'
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <MoodleDropdown
                      value={courseFormMode}
                      icon={<SlidersHorizontal className="w-3.5 h-3.5" />}
                      onChange={(nextVal) => {
                        if (nextVal === 'edit') {
                          if (!activeCourse) return;
                          setCourseFormMode('edit');
                          setActiveTool('edit_course');
                          setLastCreatedCourseId(null);
                          populateFormFromCourse(activeCourse);
                        } else {
                          setCourseFormMode('create');
                          setActiveTool('create_course');
                          setSavedEditCourseId(null);
                          resetFormToCreate();
                        }
                      }}
                      ariaLabel={tr('Chế độ thao tác khóa học', 'Course form mode')}
                      options={[
                        { value: 'create', label: tr('Tạo khóa học mới', 'Create new course') },
                        ...(activeCourse
                          ? [{ value: 'edit', label: tr('Sửa khóa học đang chọn', 'Edit selected course') }]
                          : []),
                      ]}
                    />
                    <button
                      type="button"
                      onClick={() => setShowQuickSem((v) => !v)}
                      className="px-2.5 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-[#F5F5F5] dark:bg-slate-800 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors text-xs font-semibold text-[#333333] dark:text-slate-200 cursor-pointer"
                    >
                      {tr('Thêm học kỳ nhanh', 'Quick add semester')}
                    </button>
                  </div>
                </div>

                {showQuickSem && (
                  <form
                    onSubmit={handleQuickCreateSemester}
                    className="p-3.5 rounded-[1.5px] bg-[#F7F7F7] dark:bg-slate-800/50 border border-[#DCDCDC] dark:border-slate-700 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end text-xs"
                  >
                    <div>
                      <label htmlFor="studio-quick-sem-name" className="block font-semibold mb-1">
                        {tr('Tên học kỳ', 'Semester name')} <span className="text-ueh-danger">*</span>
                      </label>
                      <input
                        id="studio-quick-sem-name"
                        name="quickSemesterName"
                        type="text"
                        required
                        autoComplete="off"
                        value={quickSemName}
                        onChange={(e) => setQuickSemName(e.target.value)}
                        placeholder={tr('VD: HK1 (2026-2027)', 'e.g. Sem 1 (2026-2027)')}
                        className={inpCls}
                      />
                    </div>
                    <div>
                      <label htmlFor="studio-quick-sem-year" className="block font-semibold mb-1">{tr('Năm học', 'Academic year')}</label>
                      <input
                        id="studio-quick-sem-year"
                        name="quickSemesterYear"
                        type="text"
                        autoComplete="off"
                        value={quickSemYear}
                        onChange={(e) => setQuickSemYear(e.target.value)}
                        placeholder="2026-2027"
                        className={inpCls}
                      />
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="px-3.5 py-2 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] transition-colors text-white font-semibold cursor-pointer"
                      >
                        {tr('Lưu học kỳ', 'Save semester')}
                      </button>
                      {data.semesters.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setShowQuickSem(false)}
                          className="px-3 py-2 rounded-[1.5px] bg-[#DC2626] hover:bg-[#B91C1C] transition-colors text-white font-semibold cursor-pointer"
                        >
                          {tr('Đóng', 'Close')}
                        </button>
                      )}
                    </div>
                  </form>
                )}

                {lastCreatedCourseId && courseFormMode === 'create' && (
                  <div className="p-3 rounded-[1.5px] bg-[#EDF6F5] dark:bg-teal-950/40 border border-[#BCE0DC] dark:border-teal-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#005F69] dark:text-teal-300 font-semibold">
                      {tr(
                        'Đã tạo khóa học mới! Bạn có thể tiếp tục chọn các công cụ phía trên để thêm tiểu mục, tải tài liệu hoặc nhập XML.',
                        'New course created! You can now use the tools above to add topics, upload materials, or import XML.'
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenCourse(lastCreatedCourseId)}
                      className="px-3 py-1.5 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] transition-colors text-white font-semibold cursor-pointer"
                    >
                      {tr('Mở khóa học vừa tạo →', 'Open created course →')}
                    </button>
                  </div>
                )}

                {savedEditCourseId && courseFormMode === 'edit' && (
                  <div className="p-3 rounded-[1.5px] bg-[#EDF6F5] dark:bg-teal-950/40 border border-[#BCE0DC] dark:border-teal-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#005F69] dark:text-teal-300 font-semibold">
                      {tr('Đã cập nhật thông tin học phần thành công!', 'Course information updated successfully!')}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenCourse(savedEditCourseId)}
                      className="px-3 py-1.5 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] transition-colors text-white font-semibold cursor-pointer"
                    >
                      {tr('Quay lại học phần →', 'Back to course →')}
                    </button>
                  </div>
                )}

                <form onSubmit={handleCourseFormSubmit} className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="studio-course-code" className="block font-semibold text-[#333333] dark:text-slate-200 mb-1">
                        {tr('Mã lớp học phần', 'Class code')}
                      </label>
                      <input
                        id="studio-course-code"
                        name="courseCode"
                        type="text"
                        autoComplete="off"
                        value={courseCode}
                        onChange={(e) => setCourseCode(e.target.value)}
                        placeholder={tr('VD: 26C1ACC50700102', 'e.g. 26C1ACC50700102')}
                        className={inpCls}
                      />
                    </div>
                    <div>
                      <label htmlFor="studio-course-name" className="block font-semibold text-[#333333] dark:text-slate-200 mb-1">
                        {tr('Tên học phần', 'Course title')} <span className="text-ueh-danger">*</span>
                      </label>
                      <input
                        id="studio-course-name"
                        name="courseName"
                        type="text"
                        required
                        autoComplete="off"
                        value={courseName}
                        onChange={(e) => setCourseName(e.target.value)}
                        placeholder={tr('VD: Nguyên lý kế toán', 'e.g. Principles of Accounting')}
                        className={inpCls}
                      />
                    </div>
                    <div>
                      <label htmlFor="studio-course-semester" className="block font-semibold text-[#333333] dark:text-slate-200 mb-1">
                        {tr('Học kỳ', 'Semester')} <span className="text-ueh-danger">*</span>
                      </label>
                      <select
                        id="studio-course-semester"
                        name="semesterId"
                        required
                        value={semesterId || data.semesters[0]?.Semester_ID || ''}
                        onChange={(e) => setSemesterId(e.target.value)}
                        className={inpCls}
                      >
                        {data.semesters.length === 0 ? (
                          <option value="">{tr('-- Vui lòng tạo học kỳ trước --', '-- Please create a semester first --')}</option>
                        ) : (
                          data.semesters.map((s) => (
                            <option key={s.Semester_ID} value={s.Semester_ID}>
                              {s.Semester_Name} ({s.Academic_Year})
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="studio-course-lecturer" className="block font-semibold text-[#333333] dark:text-slate-200 mb-1">
                        {tr('Giảng viên phụ trách', 'Assigned lecturer')}
                      </label>
                      <select
                        id="studio-course-lecturer"
                        name="lecturerId"
                        value={lecturerId}
                        onChange={(e) => setLecturerId(e.target.value)}
                        className={inpCls}
                      >
                        <option value="">{tr('-- Chưa gắn giảng viên --', '-- No lecturer assigned --')}</option>
                        {data.lecturers.map((l) => (
                          <option key={l.Lecturer_ID} value={l.Lecturer_ID}>
                            {l.Full_Name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                    <div>
                      <label htmlFor="studio-course-credits" className="block font-semibold text-[#333333] dark:text-slate-200 mb-1">
                        {tr('Số tín chỉ', 'Credits')} <span className="text-ueh-danger">*</span>
                      </label>
                      <input
                        id="studio-course-credits"
                        name="credits"
                        type="number"
                        min={1}
                        max={15}
                        required
                        value={credits}
                        onChange={(e) => setCredits(Number(e.target.value))}
                        className={`${inpCls} tabular-nums`}
                      />
                    </div>
                    <div>
                      <label htmlFor="studio-course-target" className="block font-semibold text-[#333333] dark:text-slate-200 mb-1">
                        {tr('Điểm mục tiêu thang 10', 'Target score out of 10')}
                      </label>
                      <input
                        id="studio-course-target"
                        name="targetScore"
                        type="number"
                        min={0}
                        max={10}
                        step={0.1}
                        value={targetScore}
                        onChange={(e) => setTargetScore(Number(e.target.value))}
                        className={`${inpCls} tabular-nums`}
                      />
                    </div>
                    <div>
                      <label htmlFor="studio-course-pw" className="block font-semibold text-[#333333] dark:text-slate-200 mb-1">
                        {tr('Quá trình (%)', 'Process (%)')}
                      </label>
                      <input
                        id="studio-course-pw"
                        name="progressWeight"
                        type="number"
                        min={0}
                        max={100}
                        required
                        value={progressWeight}
                        onChange={(e) => {
                          const v = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                          setProgressWeight(v);
                          setFinalWeight(Math.max(0, 100 - v));
                        }}
                        className={`${inpCls} tabular-nums`}
                      />
                    </div>
                    <div>
                      <label htmlFor="studio-course-fw" className="block font-semibold text-[#333333] dark:text-slate-200 mb-1">
                        {tr('Cuối kỳ (%)', 'Final exam (%)')}
                      </label>
                      <input
                        id="studio-course-fw"
                        name="finalWeight"
                        type="number"
                        min={0}
                        max={100}
                        required
                        value={finalWeight}
                        onChange={(e) => {
                          const v = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                          setFinalWeight(v);
                        }}
                        className={`${inpCls} tabular-nums`}
                      />
                    </div>
                  </div>

                  {invalidCourseWeight && (
                    <div className="text-xs font-semibold text-ueh-danger dark:text-red-400">
                      {tr(
                        `Tổng trọng số Quá trình + Cuối kỳ phải bằng 100% (${progressWeight + finalWeight}%).`,
                        `Process + Final weights must total 100% (${progressWeight + finalWeight}%).`
                      )}
                    </div>
                  )}
                  {progressWeight > 70 && (
                    <div className="text-xs font-medium text-[#F26522] dark:text-orange-400">
                      {tr('Lưu ý: Điểm quá trình không vượt quá 70%.', 'Note: Process weight should not exceed 70%.')}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="studio-course-pw-mode" className="block font-semibold text-[#333333] dark:text-slate-200 mb-1">
                        {tr('Cách tính tổng % Điểm quá trình', 'Process weight calculation mode')}
                      </label>
                      <select
                        id="studio-course-pw-mode"
                        name="progressWeightMode"
                        value={progressWeightMode}
                        onChange={(e) => setProgressWeightMode(e.target.value as ProgressWeightMode)}
                        className={inpCls}
                      >
                        <option value="inner_pct">{tr('Theo 100% khối QT', 'By 100% of process block')}</option>
                        <option value="course_pct">
                          {tr(`Theo ${progressWeight}% toàn môn`, `By ${progressWeight}% of course total`)}
                        </option>
                        <option value="equal">{tr('Chia đều', 'Equal split')}</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="studio-course-retake" className="block font-semibold text-[#333333] dark:text-slate-200 mb-1">
                        {tr('Học cải thiện cho', 'Grade improvement for')}
                      </label>
                      <select
                        id="studio-course-retake"
                        name="retakeOfId"
                        value={retakeOfId}
                        onChange={(e) => setRetakeOfId(e.target.value)}
                        className={inpCls}
                      >
                        <option value="">{tr('-- Không --', '-- None --')}</option>
                        {otherCoursesForRetake.map((oc) => (
                          <option key={oc.Course_ID} value={oc.Course_ID}>
                            {formatCourseDisplayName(oc)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="p-3.5 rounded-[1.5px] bg-[#F9F9F9] dark:bg-slate-800/40 border border-[#EAEAEA] dark:border-slate-800 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#333333] dark:text-slate-200">
                        {tr('Kế hoạch Thi kết thúc học phần', 'Final Exam Plan')}
                      </span>
                      <select
                        id="studio-final-preset"
                        name="finalGradingPreset"
                        value=""
                        onChange={(e) => {
                          if (e.target.value) setFinalExamGradingMethod(e.target.value);
                        }}
                        aria-label={tr('Chọn nhanh cách tính điểm cuối kỳ', 'Quick select final exam grading method')}
                        className="text-[11px] px-2 py-1 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-900 text-[#444444] dark:text-slate-300 focus:border-[#005F69] focus:outline-none max-w-[240px]"
                      >
                        <option value="">{tr('Chọn mẫu cách tính điểm...', 'Choose grading preset...')}</option>
                        {FINAL_EXAM_GRADING_PRESETS.map((preset) => (
                          <option key={preset} value={preset}>
                            {localizeFinalGradingPreset(preset, lang)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label htmlFor="studio-exam-format" className="block font-semibold text-[#333333] dark:text-slate-200 mb-1">
                          {tr('Hình thức thi cuối kỳ', 'Final exam format')}
                        </label>
                        <select
                          id="studio-exam-format"
                          name="examFormat"
                          value={examFormat}
                          onChange={(e) => setExamFormat(e.target.value as ExamFormatType | '')}
                          className={inpCls}
                        >
                          <option value="">{tr('-- Chưa xác định --', '-- Not specified --')}</option>
                          {EXAM_FORMATS.map((fmt) => (
                            <option key={fmt} value={fmt}>
                              {localizeExamFormat(fmt, lang)}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="studio-final-grading" className="block font-semibold text-[#333333] dark:text-slate-200 mb-1">
                          {tr('Cách tính điểm cuối kỳ', 'Final grading method')}
                        </label>
                        <input
                          id="studio-final-grading"
                          name="finalExamGradingMethod"
                          type="text"
                          autoComplete="off"
                          value={finalExamGradingMethod}
                          onChange={(e) => setFinalExamGradingMethod(e.target.value)}
                          placeholder={tr('VD: Đề đóng · 40% LT + 60% SQL', 'e.g. Closed book · 40% Theory + 60% SQL')}
                          className={inpCls}
                        />
                      </div>
                    </div>

                    {examFormat === 'Khác' && (
                      <div>
                        <label htmlFor="studio-exam-format-custom" className="block font-semibold text-[#333333] dark:text-slate-200 mb-1">
                          {tr('Ghi rõ hình thức thi khác', 'Specify custom exam format')} <span className="text-ueh-danger">*</span>
                        </label>
                        <input
                          id="studio-exam-format-custom"
                          name="examFormatCustom"
                          type="text"
                          required
                          autoComplete="off"
                          value={examFormatCustom}
                          onChange={(e) => setExamFormatCustom(e.target.value)}
                          placeholder={tr('VD: Vấn đáp trực tiếp', 'e.g. In-person oral exam')}
                          className={inpCls}
                        />
                      </div>
                    )}
                  </div>

                  <div>
                    <label htmlFor="studio-resource-link" className="block font-semibold text-[#333333] dark:text-slate-200 mb-1">
                      {tr(
                        'Đường dẫn thư mục tài liệu môn học (Google Drive / OneDrive)',
                        'Course resource folder URL (Google Drive / OneDrive)'
                      )}
                    </label>
                    <input
                      id="studio-resource-link"
                      name="resourceLink"
                      type="text"
                      autoComplete="url"
                      value={resourceLink}
                      onChange={(e) => setResourceLink(e.target.value)}
                      placeholder="https://..."
                      className={inpCls}
                    />
                  </div>

                  <label htmlFor="studio-exclude-gpa" className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      id="studio-exclude-gpa"
                      name="excludeGpa"
                      type="checkbox"
                      checked={excludeGpa}
                      onChange={(e) => setExcludeGpa(e.target.checked)}
                    />
                    <span>{tr('Không tính vào GPA tích lũy (GDQP, Thể chất...)', 'Exclude from cumulative GPA (Defense Ed, PE...)')}</span>
                  </label>

                  <div className="pt-2 flex justify-end gap-2">
                    {courseFormMode === 'edit' && activeCourse ? (
                      <button
                        type="button"
                        onClick={() => onOpenCourse(activeCourse.Course_ID)}
                        className="px-4 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors font-semibold cursor-pointer"
                      >
                        {tr('Quay lại khóa học', 'Back to course')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={onOpenCourses}
                        className="px-4 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors font-semibold cursor-pointer"
                      >
                        {tr('Về danh sách khóa học', 'Back to courses list')}
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={
                        !courseName.trim() ||
                        invalidCourseWeight ||
                        (!semesterId && data.semesters.length === 0)
                      }
                      className="px-5 py-2 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] transition-colors text-white font-bold disabled:opacity-50 cursor-pointer"
                    >
                      {courseFormMode === 'edit' && activeCourse
                        ? tr('Lưu thay đổi khóa học', 'Save course changes')
                        : tr('Tạo khóa học', 'Create course')}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* 2. QUẢN LÝ TIỂU MỤC */}
            {activeTool === 'topics' && (
              <div className="space-y-4 text-xs">
                <div className="pb-2 border-b border-[#EAEAEA] dark:border-slate-800">
                  <h2 className="text-[15px] font-bold text-[#333333] dark:text-white">
                    {tr('Quản lý tiểu mục khóa học', 'Manage course sections')}
                  </h2>
                  <p className="text-[#666666] dark:text-slate-400 mt-0.5">
                    {tr(
                      'Tạo mới, đổi tên hoặc kéo thả trực tiếp các tiểu mục và tài liệu/quiz để sắp xếp thứ tự hiển thị trong khóa học.',
                      'Create, rename, or drag and drop sections and materials/quizzes directly to arrange display order in the course.'
                    )}
                  </p>
                </div>

                {!activeCourse ? (
                  <div className="p-6 text-center border border-dashed border-[#CCCCCC] dark:border-slate-700 text-[#666666] rounded-[1.5px]">
                    {tr('Vui lòng tạo ít nhất 1 khóa học trước khi quản lý tiểu mục.', 'Please create at least 1 course before managing sections.')}
                  </div>
                ) : (
                  <>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!newTopicTitle.trim()) return;
                        onSaveTopic(activeCourse.Course_ID, newTopicTitle.trim());
                        setNewTopicTitle('');
                      }}
                      className="flex flex-wrap gap-2"
                    >
                      <input
                        id="studio-new-topic-title"
                        name="newTopicTitle"
                        aria-label={tr('Tên tiểu mục mới', 'New section name')}
                        type="text"
                        autoComplete="off"
                        value={newTopicTitle}
                        onChange={(e) => setNewTopicTitle(e.target.value)}
                        placeholder={tr(
                          'Nhập tên tiểu mục mới (VD: Tài liệu tham khảo, Mock Test, Chương 1...)',
                          'Enter new section name (e.g. References, Mock Test, Chapter 1...)'
                        )}
                        className="flex-1 min-w-[240px] px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 focus:border-[#005F69] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] transition-colors text-white font-semibold cursor-pointer"
                      >
                        {tr('Thêm tiểu mục', 'Add section')}
                      </button>
                    </form>

                    {(() => {
                      const renderStudioSectionItems = (secName: string) => {
                        const entries = getOrderedStudioSectionActivities(secName);
                        if (entries.length === 0) {
                          return (
                            <div className="px-3.5 py-2 text-[11px] text-[#888888] dark:text-slate-500 italic">
                              {tr('Chưa có tài liệu hoặc bài thi nào trong mục này.', 'No materials or quizzes in this section yet.')}
                            </div>
                          );
                        }
                        return (
                          <div className="divide-y divide-[#EAEAEA] dark:divide-slate-800">
                            {entries.map((entry) => {
                              const isDraggingThis = dragStudioItem?.key === entry.key;
                              const isOverBefore =
                                overStudioItemDrop?.sectionName === secName &&
                                overStudioItemDrop.key === entry.key &&
                                overStudioItemDrop.pos === 'before';
                              const isOverAfter =
                                overStudioItemDrop?.sectionName === secName &&
                                overStudioItemDrop.key === entry.key &&
                                overStudioItemDrop.pos === 'after';
                              const title =
                                entry.kind === 'material' ? entry.material.Title : entry.quiz.Title;
                              const iconType =
                                entry.kind === 'material' ? entry.material.Material_Type : 'quiz';
                              const isPinned =
                                entry.kind === 'material' && Boolean(entry.material.Is_Pinned);

                              return (
                                <div
                                  key={entry.key}
                                  draggable={Boolean(onMoveCourseActivity)}
                                  onDragStart={(e) => {
                                    e.stopPropagation();
                                    setDragSecName(null);
                                    setDragStudioItem({
                                      kind: entry.kind,
                                      id: entry.kind === 'material' ? entry.material.Material_ID : entry.quiz.Quiz_ID,
                                      key: entry.key,
                                      sectionName: secName,
                                    });
                                    e.dataTransfer.effectAllowed = 'move';
                                    e.dataTransfer.setData('text/plain', entry.key);
                                  }}
                                  onDragOver={(e) => {
                                    if (!dragStudioItem || dragStudioItem.key === entry.key) return;
                                    e.preventDefault();
                                    e.stopPropagation();
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    const pos = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                                    setOverStudioItemDrop({ sectionName: secName, key: entry.key, pos });
                                  }}
                                  onDrop={(e) => {
                                    if (!dragStudioItem || !onMoveCourseActivity) return;
                                    e.preventDefault();
                                    e.stopPropagation();
                                    if (dragStudioItem.key !== entry.key) {
                                      const rect = e.currentTarget.getBoundingClientRect();
                                      const pos = e.clientY < rect.top + rect.height / 2 ? 'before' : 'after';
                                      onMoveCourseActivity(
                                        activeCourse.Course_ID,
                                        dragStudioItem.kind,
                                        dragStudioItem.id,
                                        secName,
                                        entry.key,
                                        pos
                                      );
                                    }
                                    clearStudioActivityDrag();
                                  }}
                                  onDragEnd={clearStudioActivityDrag}
                                  className={`px-3.5 py-2 bg-white dark:bg-slate-900 transition-colors flex items-center justify-between gap-2 ${
                                    onMoveCourseActivity ? 'cursor-grab active:cursor-grabbing' : ''
                                  } ${isDraggingThis ? 'opacity-45' : ''} ${
                                    isOverBefore ? 'border-t-2 border-t-[#005F69]' : ''
                                  } ${isOverAfter ? 'border-b-2 border-b-[#005F69]' : ''}`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <MoodleActivityIcon type={iconType} className="w-4 h-4 shrink-0" />
                                    <span className="truncate font-medium text-[#333333] dark:text-slate-200">
                                      {title}
                                    </span>
                                    {isPinned && (
                                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 bg-[#F26522] text-white text-[10px] font-bold shrink-0 rounded-[1.5px]">
                                        <Pin className="w-2.5 h-2.5" />
                                        <span>{tr('Ghim', 'Pinned')}</span>
                                      </span>
                                    )}
                                  </div>
                                  <span className="text-[11px] text-[#777777] shrink-0">
                                    {entry.kind === 'quiz'
                                      ? tr('Bài kiểm tra', 'Exam')
                                      : tr('Tài liệu / Ghi chú', 'Material / Note')}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        );
                      };

                      return (
                        <div className="space-y-3">
                          <div
                            onDragOver={(e) => {
                              if (!dragStudioItem) return;
                              e.preventDefault();
                              setOverStudioItemDrop({ sectionName: 'Chung', pos: 'into' });
                            }}
                            onDrop={(e) => {
                              if (!dragStudioItem || !onMoveCourseActivity) return;
                              e.preventDefault();
                              onMoveCourseActivity(
                                activeCourse.Course_ID,
                                dragStudioItem.kind,
                                dragStudioItem.id,
                                'Chung'
                              );
                              clearStudioActivityDrag();
                            }}
                            className={`rounded-[1.5px] border border-[#E5E5E5] dark:border-slate-700 ${
                              overStudioItemDrop?.sectionName === 'Chung' && overStudioItemDrop.pos === 'into'
                                ? 'outline-1 outline-dashed outline-[#005F69]'
                                : ''
                            }`}
                          >
                            <div className="px-3.5 py-2.5 bg-[#FAFAFA] dark:bg-slate-800/40 border-b border-[#E5E5E5] dark:border-slate-700 flex items-center justify-between">
                              <span className="font-bold text-[#333333] dark:text-slate-100">
                                {tr('Chung — Mặc định đầu khóa học', 'General — Default top section')}
                              </span>
                              <span className="text-[11px] text-[#777777]">{tr('Cố định', 'Fixed')}</span>
                            </div>
                            {renderStudioSectionItems('Chung')}
                          </div>

                          {selectedCourseSections.length === 0 ? (
                            <div className="py-6 text-center text-[#888888] border border-dashed border-[#DDDDDD] dark:border-slate-700 rounded-[1.5px]">
                              {tr('Chưa có tiểu mục nào ngoài mục Chung.', 'No sections outside General yet.')}
                            </div>
                          ) : (
                            selectedCourseSections.map(({ name, topic }) => (
                              <div
                                key={name}
                                onDragOver={(e) => {
                                  if (dragSecName && dragSecName !== name) {
                                    e.preventDefault();
                                    setOverSecName(name);
                                  } else if (dragStudioItem) {
                                    e.preventDefault();
                                    setOverStudioItemDrop({ sectionName: name, pos: 'into' });
                                  }
                                }}
                                onDrop={(e) => {
                                  e.preventDefault();
                                  if (dragSecName && dragSecName !== name) {
                                    const names = selectedCourseSections.map((s) => s.name);
                                    const filtered = names.filter((n) => n !== dragSecName);
                                    const idx = filtered.indexOf(name);
                                    if (idx !== -1) {
                                      filtered.splice(idx, 0, dragSecName);
                                      onReorderTopics(activeCourse.Course_ID, filtered);
                                    }
                                    setDragSecName(null);
                                    setOverSecName(null);
                                  } else if (dragStudioItem && onMoveCourseActivity) {
                                    onMoveCourseActivity(
                                      activeCourse.Course_ID,
                                      dragStudioItem.kind,
                                      dragStudioItem.id,
                                      name
                                    );
                                    clearStudioActivityDrag();
                                  }
                                }}
                                className={`border border-[#E5E5E5] dark:border-slate-700 ${
                                  overSecName === name ? 'border-t-2 border-t-[#005F69]' : ''
                                } ${
                                  overStudioItemDrop?.sectionName === name && overStudioItemDrop.pos === 'into'
                                    ? 'outline-1 outline-dashed outline-[#005F69]'
                                    : ''
                                }`}
                              >
                                <div
                                  draggable
                                  onDragStart={(e) => {
                                    clearStudioActivityDrag();
                                    setDragSecName(name);
                                    e.dataTransfer.effectAllowed = 'move';
                                    e.dataTransfer.setData('text/plain', name);
                                  }}
                                  onDragEnd={() => {
                                    setDragSecName(null);
                                    setOverSecName(null);
                                  }}
                                  className="px-3.5 py-2.5 bg-[#F2F2F2] dark:bg-slate-800 transition-colors border-l-[3px] border-[#F26522] flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing rounded-[1.5px]"
                                >
                                  {editingTopicId && topic?.Topic_ID === editingTopicId ? (
                                    <form
                                      onSubmit={(e) => {
                                        e.preventDefault();
                                        if (!editingTopicTitle.trim()) return;
                                        onSaveTopic(activeCourse.Course_ID, editingTopicTitle.trim(), topic.Topic_ID);
                                        setEditingTopicId(null);
                                      }}
                                      className="flex items-center gap-2 flex-1"
                                    >
                                      <input
                                        id={`studio-edit-topic-${topic.Topic_ID}`}
                                        name={`editTopicTitle_${topic.Topic_ID}`}
                                        aria-label={tr('Tên tiểu mục', 'Section title')}
                                        type="text"
                                        autoFocus
                                        autoComplete="off"
                                        value={editingTopicTitle}
                                        onChange={(e) => setEditingTopicTitle(e.target.value)}
                                        className="px-2.5 py-1 rounded-[1.5px] border border-[#005F69] bg-white dark:bg-slate-950 flex-1"
                                      />
                                      <button
                                        type="submit"
                                        className="px-2.5 py-1 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] transition-colors text-white font-semibold cursor-pointer"
                                      >
                                        {tr('Lưu', 'Save')}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingTopicId(null)}
                                        className="px-2.5 py-1 rounded-[1.5px] bg-[#DC2626] hover:bg-[#B91C1C] transition-colors text-white font-semibold cursor-pointer"
                                      >
                                        {tr('Hủy', 'Cancel')}
                                      </button>
                                    </form>
                                  ) : (
                                    <>
                                      <span className="font-bold text-[13.5px] text-[#333333] dark:text-slate-100">
                                        {name}
                                      </span>
                                      <div className="flex items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={() => onOpenCourseSection(activeCourse.Course_ID, name)}
                                          className="px-2 py-1 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors text-[11px] font-semibold cursor-pointer"
                                        >
                                          {tr('Mở tiểu mục', 'Open section')}
                                        </button>
                                        {topic && (
                                          <>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                setEditingTopicId(topic.Topic_ID);
                                                setEditingTopicTitle(topic.Title);
                                              }}
                                              className="p-1 rounded-[1.5px] text-[#555555] dark:text-slate-300 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                                              title={tr('Đổi tên tiểu mục', 'Rename section')}
                                            >
                                              <Pencil className="w-3.5 h-3.5" />
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => onDeleteTopic(topic.Topic_ID)}
                                              className="p-1 rounded-[1.5px] text-[#555555] dark:text-slate-300 hover:text-ueh-danger dark:hover:text-red-300 transition-colors cursor-pointer"
                                              title={tr('Xóa tiểu mục', 'Delete section')}
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          </>
                                        )}
                                      </div>
                                    </>
                                  )}
                                </div>
                                {renderStudioSectionItems(name)}
                              </div>
                            ))
                          )}
                        </div>
                      );
                    })()}
                  </>
                )}
              </div>
            )}

            {/* 3. TẢI TÀI LIỆU */}
            {activeTool === 'materials' && (
              <div className="space-y-4 text-xs">
                <div className="pb-2 border-b border-[#EAEAEA] dark:border-slate-800">
                  <h2 className="text-[15px] font-bold text-[#333333] dark:text-white">
                    {tr('Tải tài liệu học tập lên khóa học', 'Upload study materials to course')}
                  </h2>
                  <p className="text-[#666666] dark:text-slate-400 mt-0.5">
                    {tr(
                      'Hỗ trợ tải tệp tối đa 100MB (tự động lấy tên tệp bỏ đuôi), dán liên kết Drive hoặc thông báo học tập.',
                      'Supports file uploads up to 100MB (auto-uses filename without extension), Drive links, or course notes.'
                    )}
                  </p>
                </div>

                {!activeCourse ? (
                  <div className="p-6 text-center border border-dashed border-[#CCCCCC] dark:border-slate-700 text-[#666666] rounded-[1.5px]">
                    {tr('Vui lòng tạo ít nhất 1 khóa học trước khi tải tài liệu.', 'Please create at least 1 course before uploading materials.')}
                  </div>
                ) : (
                  <form onSubmit={handleMaterialSubmit} className="space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="studio-mat-topic" className="block font-semibold mb-1">{tr('Tiểu mục hiển thị', 'Display section')}</label>
                        <select
                          id="studio-mat-topic"
                          name="matTopic"
                          value={matTopic}
                          onChange={(e) => setMatTopic(e.target.value)}
                          className={inpCls}
                        >
                          <option value="Chung">{tr('Chung', 'General')}</option>
                          {selectedCourseSections.map((s) => (
                            <option key={s.name} value={s.name}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="studio-mat-type" className="block font-semibold mb-1">{tr('Loại tài liệu / Biểu tượng', 'Material type / Icon')}</label>
                        <select
                          id="studio-mat-type"
                          name="matType"
                          value={matType}
                          onChange={(e) => setMatType(e.target.value as CourseMaterialType)}
                          className={inpCls}
                        >
                          {materialTypeOptions.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="studio-mat-title" className="block font-semibold mb-1">
                        {tr('Tên hiển thị', 'Display title')}{' '}
                        {matType === 'link' ? (
                          <span className="text-ueh-danger">*</span>
                        ) : (
                          <span className="font-normal text-[#666666]">
                            {tr('· tự lấy tên tệp bỏ đuôi', '· defaults to filename without extension')}
                          </span>
                        )}
                      </label>
                      <input
                        id="studio-mat-title"
                        name="matTitle"
                        type="text"
                        autoComplete="off"
                        required={matType === 'link'}
                        value={matTitle}
                        onChange={(e) => setMatTitle(e.target.value)}
                        placeholder={
                          matType === 'link'
                            ? tr('VD: Slide bài giảng Google Drive', 'e.g. Google Drive Lecture Slides')
                            : tr('Không bắt buộc — hệ thống tự lấy tên tệp bỏ đuôi', 'Optional — auto-uses filename without extension')
                        }
                        className={inpCls}
                      />
                    </div>

                    <div>
                      <label htmlFor="studio-mat-file" className="block font-semibold mb-1">
                        {tr('Tải tệp từ máy tính · tối đa 100MB', 'Upload file from computer · max 100MB')}
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          id="studio-mat-file"
                          name="matFile"
                          ref={matFileInputRef}
                          type="file"
                          accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.txt,.png,.jpg,.jpeg,.zip,.rar"
                          onChange={handleMaterialFileChange}
                          className="hidden"
                        />
                        <button
                          type="button"
                          onClick={() => matFileInputRef.current?.click()}
                          className="px-3 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-[#F7F7F7] dark:bg-slate-800 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors font-semibold cursor-pointer"
                        >
                          {tr('Chọn tệp PDF / Word / Excel / PPT', 'Choose PDF / Word / Excel / PPT')}
                        </button>
                        {matFileName && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#EDF6F5] dark:bg-teal-950/60 border border-[#BCE0DC] dark:border-teal-800 text-[#005F69] dark:text-teal-300 rounded-[1.5px]">
                            <span className="truncate max-w-[240px]">{matFileName}</span>
                            <button
                              type="button"
                              onClick={() => {
                                setMatFileName('');
                                setMatFileDataUrl('');
                                setMatFileSizeBytes(0);
                              }}
                              className="hover:text-ueh-danger transition-colors cursor-pointer"
                              title={tr('Gỡ tệp', 'Remove file')}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                      {matFileError && <div className="mt-1 text-ueh-danger font-semibold">{matFileError}</div>}
                    </div>

                    <div>
                      <label htmlFor="studio-mat-url" className="block font-semibold mb-1">{tr('Liên kết URL ngoài', 'External URL')}</label>
                      <input
                        id="studio-mat-url"
                        name="matUrl"
                        type="text"
                        autoComplete="url"
                        value={matUrl}
                        onChange={(e) => setMatUrl(e.target.value)}
                        placeholder="https://..."
                        className={inpCls}
                      />
                    </div>

                    <div>
                      <div className="block font-semibold mb-1">
                        {tr(
                          'Mô tả / Nội dung ghi chú',
                          'Description / Note content'
                        )}
                      </div>
                      <RichTextEditor
                        value={matContent}
                        onChange={setMatContent}
                        resetToken={matEditorResetNonce}
                        minHeightClass="min-h-[165px]"
                        placeholder={tr(
                          'Soạn ghi chú, dán ảnh chụp slide/bảng số liệu (Ctrl+V), chèn công thức toán hoặc định dạng văn bản...',
                          'Write notes, paste screenshots/tables (Ctrl+V), insert math formulas or format text...'
                        )}
                      />
                    </div>

                    <div>
                      <label htmlFor="studio-mat-warning" className="block font-semibold text-[#DC2626] dark:text-red-400 mb-1">
                        {tr('Lưu ý nổi bật chữ đỏ', 'Highlighted red notice')}
                      </label>
                      <input
                        id="studio-mat-warning"
                        name="matWarning"
                        type="text"
                        autoComplete="off"
                        value={matWarning}
                        onChange={(e) => setMatWarning(e.target.value)}
                        placeholder={tr('VD: Phone, laptop, AI are not allowed.', 'e.g. Phone, laptop, AI are not allowed.')}
                        className={inpCls}
                      />
                    </div>

                    <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                      <label htmlFor="studio-mat-pinned" className="inline-flex items-center gap-2 font-semibold text-[#333333] dark:text-slate-200 cursor-pointer">
                        <input
                          id="studio-mat-pinned"
                          name="matPinned"
                          type="checkbox"
                          checked={matPinned}
                          onChange={(e) => setMatPinned(e.target.checked)}
                          className="accent-[#0075FF] cursor-pointer"
                        />
                        <Pin className="w-3.5 h-3.5 text-[#F26522]" />
                        <span>{tr('Ghim ghi chú / tài liệu này lên đầu tiểu mục', 'Pin this note / material to top of section')}</span>
                      </label>

                      <div className="flex items-center gap-2 ml-auto">
                        <button
                          type="button"
                          onClick={() => onOpenCourseSection(activeCourse.Course_ID, matTopic || 'Chung')}
                          className="px-4 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors font-semibold cursor-pointer"
                        >
                          {tr('Xem trong khóa học', 'View in course')}
                        </button>
                        <button
                          type="submit"
                          className="px-5 py-2 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] transition-colors text-white font-bold cursor-pointer"
                        >
                          {tr('Đưa tài liệu lên khóa học', 'Publish material to course')}
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </div>
            )}

            {/* 4. SAO LƯU & NHÂN BẢN KHÓA HỌC */}
            {activeTool === 'backup' && (
              <div className="space-y-5 text-xs">
                <div className="pb-2 border-b border-[#EAEAEA] dark:border-slate-800">
                  <h2 className="text-[15px] font-bold text-[#333333] dark:text-white">
                    {tr('Sao lưu và Nhân bản khóa học', 'Backup and Course Reuse')}
                  </h2>
                  <p className="text-[#666666] dark:text-slate-400 mt-0.5">
                    {tr(
                      'Nhân bản cấu trúc tiểu mục, tài liệu, đề thi sang học kỳ mới hoặc tải xuống gói sao lưu dự phòng.',
                      'Clone section structure, materials, and quizzes to a new semester or download a backup package.'
                    )}
                  </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Clone Course */}
                  <div className="p-4 border border-[#E0E0E0] dark:border-slate-700 bg-[#FAFAFA] dark:bg-slate-800/30 space-y-3 rounded-[1.5px]">
                    <div className="font-bold text-[13.5px] text-[#333333] dark:text-white">
                      {tr('Nhân bản khóa học hiện có', 'Clone existing course')}
                    </div>
                    {data.courses.length === 0 ? (
                      <div className="text-[#777777]">{tr('Chưa có khóa học nguồn để nhân bản.', 'No source course available to clone.')}</div>
                    ) : (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const srcId = cloneSourceId || activeCourse?.Course_ID || '';
                          const semId = cloneTargetSemId || data.semesters[0]?.Semester_ID || '';
                          if (!srcId || !semId || !cloneName.trim()) return;
                          const createdId = onCloneCourse({
                            sourceCourseId: srcId,
                            targetSemesterId: semId,
                            newCourseCode: cloneCode.trim().toUpperCase(),
                            newCourseName: cloneName.trim(),
                            includeTopics: cloneTopics,
                            includeMaterials: cloneMaterials,
                            includeQuizzes: cloneQuizzes,
                            includeQuestionBank: cloneBank,
                            includeGradeStructure: cloneGrades,
                          });
                          if (createdId) {
                            setTargetCourseId(createdId);
                            setCloneCode('');
                            setCloneName('');
                          }
                        }}
                        className="space-y-3"
                      >
                        <div>
                          <label htmlFor="studio-clone-source" className="block font-semibold mb-1">{tr('Khóa học nguồn', 'Source course')}</label>
                          <select
                            id="studio-clone-source"
                            name="cloneSourceId"
                            value={cloneSourceId || activeCourse?.Course_ID || ''}
                            onChange={(e) => setCloneSourceId(e.target.value)}
                            className={inpCls}
                          >
                            {data.courses.map((c) => (
                              <option key={c.Course_ID} value={c.Course_ID}>
                                {formatCourseDisplayName(c)}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label htmlFor="studio-clone-semester" className="block font-semibold mb-1">{tr('Học kỳ đích', 'Target semester')}</label>
                          <select
                            id="studio-clone-semester"
                            name="cloneTargetSemId"
                            value={cloneTargetSemId || data.semesters[0]?.Semester_ID || ''}
                            onChange={(e) => setCloneTargetSemId(e.target.value)}
                            className={inpCls}
                          >
                            {data.semesters.map((s) => (
                              <option key={s.Semester_ID} value={s.Semester_ID}>
                                {s.Semester_Name} ({s.Academic_Year})
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div>
                            <label htmlFor="studio-clone-code" className="block font-semibold mb-1">{tr('Mã lớp HP mới', 'New class code')}</label>
                            <input
                              id="studio-clone-code"
                              name="cloneCode"
                              type="text"
                              autoComplete="off"
                              value={cloneCode}
                              onChange={(e) => setCloneCode(e.target.value)}
                              placeholder={tr('VD: 26C1ACC50700201', 'e.g. 26C1ACC50700201')}
                              className={inpCls}
                            />
                          </div>
                          <div>
                            <label htmlFor="studio-clone-name" className="block font-semibold mb-1">
                              {tr('Tên học phần mới', 'New course title')} <span className="text-ueh-danger">*</span>
                            </label>
                            <input
                              id="studio-clone-name"
                              name="cloneName"
                              type="text"
                              required
                              autoComplete="off"
                              value={cloneName}
                              onChange={(e) => setCloneName(e.target.value)}
                              placeholder={tr('VD: Nguyên lý kế toán (Nhóm 2)', 'e.g. Principles of Accounting (Group 2)')}
                              className={inpCls}
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5 pt-1">
                          <div className="font-semibold text-[#555555] dark:text-slate-300">
                            {tr('Thành phần cần sao chép:', 'Items to copy:')}
                          </div>
                          <label htmlFor="studio-clone-topics" className="flex items-center gap-2 cursor-pointer">
                            <input
                              id="studio-clone-topics"
                              name="cloneTopics"
                              type="checkbox"
                              checked={cloneTopics}
                              onChange={(e) => setCloneTopics(e.target.checked)}
                            />
                            <span>{tr('Tiểu mục (chủ đề khóa học)', 'Sections (course topics)')}</span>
                          </label>
                          <label htmlFor="studio-clone-materials" className="flex items-center gap-2 cursor-pointer">
                            <input
                              id="studio-clone-materials"
                              name="cloneMaterials"
                              type="checkbox"
                              checked={cloneMaterials}
                              onChange={(e) => setCloneMaterials(e.target.checked)}
                            />
                            <span>{tr('Tài liệu học tập và thông báo', 'Study materials and notices')}</span>
                          </label>
                          <label htmlFor="studio-clone-quizzes" className="flex items-center gap-2 cursor-pointer">
                            <input
                              id="studio-clone-quizzes"
                              name="cloneQuizzes"
                              type="checkbox"
                              checked={cloneQuizzes}
                              onChange={(e) => setCloneQuizzes(e.target.checked)}
                            />
                            <span>{tr('Bài kiểm tra và bộ câu hỏi', 'Exams and question sets')}</span>
                          </label>
                          <label htmlFor="studio-clone-bank" className="flex items-center gap-2 cursor-pointer">
                            <input
                              id="studio-clone-bank"
                              name="cloneBank"
                              type="checkbox"
                              checked={cloneBank}
                              onChange={(e) => setCloneBank(e.target.checked)}
                            />
                            <span>{tr('Ngân hàng câu hỏi', 'Question bank')}</span>
                          </label>
                          <label htmlFor="studio-clone-grades" className="flex items-center gap-2 cursor-pointer">
                            <input
                              id="studio-clone-grades"
                              name="cloneGrades"
                              type="checkbox"
                              checked={cloneGrades}
                              onChange={(e) => setCloneGrades(e.target.checked)}
                            />
                            <span>{tr('Cấu trúc cột điểm quá trình', 'Process grade structure')}</span>
                          </label>
                        </div>

                        <button
                          type="submit"
                          className="w-full py-2 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] transition-colors text-white font-bold cursor-pointer"
                        >
                          {tr('Nhân bản khóa học', 'Clone course')}
                        </button>
                      </form>
                    )}
                  </div>

                  {/* Export & Restore Backup */}
                  <div className="p-4 border border-[#E0E0E0] dark:border-slate-700 bg-[#FAFAFA] dark:bg-slate-800/30 space-y-4 rounded-[1.5px]">
                    <div className="space-y-2">
                      <div className="font-bold text-[13.5px] text-[#333333] dark:text-white">
                        {tr('Sao lưu khóa học ra tệp (.json)', 'Export course backup (.json)')}
                      </div>
                      <p className="text-[#666666] dark:text-slate-400">
                        {tr(
                          'Đóng gói toàn bộ tiểu mục, tài liệu, đề thi và ngân hàng câu hỏi của khóa học đang chọn để lưu trữ hoặc chia sẻ.',
                          'Package all sections, materials, quizzes, and question banks of the selected course for storage or sharing.'
                        )}
                      </p>
                      <button
                        type="button"
                        disabled={!activeCourse}
                        onClick={handleExportCourseBackup}
                        className="px-4 py-2 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] transition-colors text-white font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        {tr('Tải xuống bản sao lưu khóa học', 'Download course backup')}
                      </button>
                    </div>

                    <div className="pt-3 border-t border-[#E0E0E0] dark:border-slate-700 space-y-2.5">
                      <div className="font-bold text-[13.5px] text-[#333333] dark:text-white">
                        {tr('Khôi phục khóa học từ tệp sao lưu', 'Restore course from backup file')}
                      </div>
                      <div>
                        <label htmlFor="studio-restore-sem" className="block font-semibold mb-1">{tr('Khôi phục vào học kỳ', 'Restore into semester')}</label>
                        <select
                          id="studio-restore-sem"
                          name="restoreSemId"
                          value={restoreSemId || data.semesters[0]?.Semester_ID || ''}
                          onChange={(e) => setRestoreSemId(e.target.value)}
                          className={inpCls}
                        >
                          {data.semesters.map((s) => (
                            <option key={s.Semester_ID} value={s.Semester_ID}>
                              {s.Semester_Name} ({s.Academic_Year})
                            </option>
                          ))}
                        </select>
                      </div>
                      <input
                        id="studio-restore-file"
                        name="restoreBackupFile"
                        aria-label={tr('Chọn tệp sao lưu (.json)', 'Choose backup file (.json)')}
                        ref={restoreInputRef}
                        type="file"
                        accept=".json"
                        onChange={handleRestoreFileChange}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => restoreInputRef.current?.click()}
                        className="px-4 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors font-semibold cursor-pointer"
                      >
                        {tr('Chọn tệp sao lưu (.json) để khôi phục', 'Choose backup file (.json) to restore')}
                      </button>
                      {restoreError && <div className="text-ueh-danger font-semibold">{restoreError}</div>}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 5. NGÂN HÀNG CÂU HỎI (HỖ TRỢ MOODLE XML) */}
            {activeTool === 'question_bank' && (
              <div className="space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EAEAEA] dark:border-slate-800">
                  <div>
                    <h2 className="text-[15px] font-bold text-[#333333] dark:text-white">
                      {tr('Ngân hàng câu hỏi · Hỗ trợ Import Moodle XML', 'Question Bank · Supports Moodle XML Import')}
                    </h2>
                    <p className="text-[#666666] dark:text-slate-400 mt-0.5">
                      {tr(
                        'Nhập câu hỏi từ file Moodle XML (.xml), Word (.docx), Text/CSV/JSON theo từng danh mục để tái sử dụng khi tạo đề thi.',
                        'Import questions from Moodle XML (.xml), Word (.docx), Text/CSV/JSON by category for reuse when creating quizzes.'
                      )}
                    </p>
                  </div>
                  {courseBankItems.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveTool('quiz_from_bank')}
                      className="px-3 py-1.5 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] transition-colors text-white font-semibold cursor-pointer"
                    >
                      {tr(
                        `Tạo đề từ ngân hàng (${courseBankItems.length} câu)`,
                        `Create quiz from bank (${courseBankItems.length} ${courseBankItems.length === 1 ? 'question' : 'questions'})`
                      )}
                    </button>
                  )}
                </div>

                {!activeCourse ? (
                  <div className="p-6 text-center border border-dashed border-[#CCCCCC] dark:border-slate-700 text-[#666666] rounded-[1.5px]">
                    {tr('Vui lòng tạo ít nhất 1 khóa học trước khi nhập ngân hàng câu hỏi.', 'Please create at least 1 course before importing to the question bank.')}
                  </div>
                ) : (
                  <>
                    {/* XML Import Dropzone */}
                    <div className="p-4 border border-[#DCDCDC] dark:border-slate-700 bg-[#FAFAFA] dark:bg-slate-800/30 space-y-3 rounded-[1.5px]">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label htmlFor="studio-bank-cat" className="block font-semibold mb-1">
                            {tr('Danh mục lưu trữ mặc định', 'Default storage category')} <span className="text-ueh-danger">*</span>
                          </label>
                          <input
                            id="studio-bank-cat"
                            name="bankCategoryInput"
                            type="text"
                            autoComplete="off"
                            value={bankCategoryInput}
                            onChange={(e) => setBankCategoryInput(e.target.value)}
                            placeholder={tr('VD: Chương 1, Mock Test...', 'e.g. Chapter 1, Mock Test...')}
                            className={inpCls}
                          />
                        </div>
                        <div className="flex items-end">
                          <label htmlFor="studio-xml-preserve-cat" className="inline-flex items-center gap-2 cursor-pointer pb-2">
                            <input
                              id="studio-xml-preserve-cat"
                              name="xmlPreserveCategory"
                              type="checkbox"
                              checked={xmlPreserveCategory}
                              onChange={(e) => setXmlPreserveCategory(e.target.checked)}
                            />
                            <span>
                              {tr(
                                'Tự nhận diện danh mục (<category>) trong file Moodle XML',
                                'Auto-detect categories (<category>) in Moodle XML file'
                              )}
                            </span>
                          </label>
                        </div>
                      </div>

                      <div
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          const f = e.dataTransfer.files?.[0];
                          if (f) void handleBankFileUpload(f);
                        }}
                        className="p-5 border-2 border-dashed border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-900 text-center space-y-2 rounded-[1.5px]"
                      >
                        <div className="font-bold text-[#333333] dark:text-slate-100">
                          {tr(
                            'Kéo thả tệp Moodle XML (.xml) hoặc Word / Text / CSV / JSON vào đây',
                            'Drag and drop Moodle XML (.xml) or Word / Text / CSV / JSON file here'
                          )}
                        </div>
                        <input
                          id="studio-bank-xml-file"
                          name="bankImportFile"
                          aria-label={tr('Chọn tệp câu hỏi Moodle XML hoặc Word', 'Choose Moodle XML or Word question file')}
                          ref={xmlInputRef}
                          type="file"
                          accept=".xml,.docx,.pdf,.txt,.md,.csv,.json"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleBankFileUpload(f);
                            e.target.value = '';
                          }}
                        />
                        <button
                          type="button"
                          onClick={() => xmlInputRef.current?.click()}
                          className="px-4 py-2 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] transition-colors text-white font-semibold cursor-pointer"
                        >
                          {tr('Chọn tệp Moodle XML / Đề thi', 'Choose Moodle XML / Quiz File')}
                        </button>
                      </div>

                      {xmlError && <div className="text-ueh-danger font-semibold">{xmlError}</div>}
                      {xmlWarnings.length > 0 && (
                        <div className="p-2.5 bg-[#FFF5EE] dark:bg-orange-950/30 border border-[#F26522]/40 dark:border-orange-800 text-[#9A3412] dark:text-orange-200 space-y-0.5 rounded-[1.5px]">
                          {xmlWarnings.map((w, i) => (
                            <div key={i}>• {w}</div>
                          ))}
                        </div>
                      )}

                      {xmlPreview && (
                        <div className="p-3.5 bg-[#EDF6F5] dark:bg-teal-950/40 border border-[#BCE0DC] dark:border-teal-800 space-y-2.5 rounded-[1.5px]">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[#005F69] dark:text-teal-300">
                              {tr(
                                `Đã đọc thành công ${xmlPreview.length} câu hỏi từ tệp!`,
                                `Successfully parsed ${xmlPreview.length} questions from file!`
                              )}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setXmlPreview(null)}
                                className="px-3 py-1.5 rounded-[1.5px] bg-[#DC2626] hover:bg-[#B91C1C] transition-colors text-white font-semibold cursor-pointer"
                              >
                                {tr('Hủy', 'Cancel')}
                              </button>
                              <button
                                type="button"
                                onClick={handleCommitXmlPreviewToBank}
                                className="px-4 py-1.5 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] transition-colors text-white font-bold cursor-pointer"
                              >
                                {tr('Nhập vào Ngân hàng câu hỏi', 'Import to Question Bank')}
                              </button>
                            </div>
                          </div>
                          <div className="max-h-48 overflow-y-auto space-y-1.5 bg-white dark:bg-slate-900 p-2.5 border border-[#E0E0E0] dark:border-slate-700 rounded-[1.5px]">
                            {xmlPreview.slice(0, 12).map((q, idx) => (
                              <div key={idx} className="text-[11.5px] pb-1.5 border-b border-[#F0F0F0] dark:border-slate-800 last:border-b-0 space-y-1">
                                <div>
                                  <span className="font-bold">{tr(`Câu ${idx + 1}:`, `Question ${idx + 1}:`)}</span>{' '}
                                  <MathText inline text={q.Prompt} />{' '}
                                  <span className="text-[#005F69] dark:text-teal-400">
                                    [{q.Section} · {q.Options.length} {tr('đáp án', 'options')}{q.Image_Data_Url ? tr(' · Có ảnh', ' · Has image') : ''}]
                                  </span>
                                </div>
                                {q.Image_Data_Url && (
                                  <img
                                    src={q.Image_Data_Url}
                                    alt={tr(`Ảnh câu ${idx + 1}`, `Question ${idx + 1} image`)}
                                    className="max-h-24 object-contain border border-[#DCDCDC] dark:border-slate-700 bg-white rounded-[1.5px]"
                                  />
                                )}
                              </div>
                            ))}
                            {xmlPreview.length > 12 && (
                              <div className="text-[11px] text-[#777777]">
                                {tr(`...và ${xmlPreview.length - 12} câu hỏi khác.`, `...and ${xmlPreview.length - 12} more questions.`)}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Existing Bank Filter + List */}
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#333333] dark:text-white">
                            {tr('Danh sách câu hỏi hiện có', 'Existing questions')} ({filteredBankItems.length})
                          </span>
                          <select
                            id="studio-bank-filter-cat"
                            name="bankFilterCategory"
                            aria-label={tr('Lọc theo danh mục câu hỏi', 'Filter by question category')}
                            value={bankFilterCategory}
                            onChange={(e) => setBankFilterCategory(e.target.value)}
                            className="px-2.5 py-1 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                          >
                            <option value="ALL">
                              {tr('Tất cả danh mục', 'All categories')} ({courseBankItems.length})
                            </option>
                            {bankCategories.map((cat) => (
                              <option key={cat} value={cat}>
                                {cat} ({courseBankItems.filter((b) => b.Category === cat).length})
                              </option>
                            ))}
                          </select>
                        </div>

                        {bankFilterCategory !== 'ALL' && filteredBankItems.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              onClearQuestionBankCategory(activeCourse.Course_ID, bankFilterCategory);
                              setBankFilterCategory('ALL');
                            }}
                            className="text-ueh-danger hover:text-red-700 dark:hover:text-red-400 transition-colors font-semibold cursor-pointer"
                          >
                            {tr('Xóa toàn bộ danh mục', 'Delete entire category')} &ldquo;{bankFilterCategory}&rdquo;
                          </button>
                        )}
                      </div>

                      {filteredBankItems.length === 0 ? (
                        <div className="py-8 text-center border border-dashed border-[#DDDDDD] dark:border-slate-700 text-[#888888] rounded-[1.5px]">
                          {tr(
                            'Ngân hàng câu hỏi của khóa học này chưa có câu hỏi nào. Hãy nhập tệp Moodle XML hoặc Word/Text ở trên.',
                            'This course question bank has no questions yet. Import a Moodle XML or Word/Text file above.'
                          )}
                        </div>
                      ) : (
                        <div className="border border-[#DCDCDC] dark:border-slate-700 divide-y divide-[#EAEAEA] dark:divide-slate-800 max-h-[380px] overflow-y-auto rounded-[1.5px]">
                          {filteredBankItems.map((b, idx) => (
                            <div key={b.Bank_ID} className="p-3 bg-white dark:bg-slate-900 flex items-start justify-between gap-3">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#666666] dark:text-slate-400">
                                  <span className="font-bold text-[#005F69] dark:text-teal-400">#{idx + 1}</span>
                                  <span>{tr('Danh mục:', 'Category:')} {b.Category}</span>
                                  <span>·</span>
                                  <span>{getQuestionTypeLabel(b.Question_Type, lang)}</span>
                                  <span>·</span>
                                  <span>{b.Points} {tr('điểm', 'pts')}</span>
                                </div>
                                <div className="text-[12.5px] font-semibold text-[#333333] dark:text-slate-100 whitespace-pre-line">
                                  <MathText text={b.Prompt} />
                                </div>
                                {b.Image_Data_Url && (
                                  <img
                                    src={b.Image_Data_Url}
                                    alt={tr(`Hình minh họa câu #${idx + 1}`, `Illustration for question #${idx + 1}`)}
                                    className="max-h-36 object-contain border border-[#DCDCDC] dark:border-slate-700 bg-white my-1 rounded-[1.5px]"
                                  />
                                )}
                                <div className="text-[11.5px] text-[#555555] dark:text-slate-300 space-y-0.5">
                                  {b.Question_Type === 'short_answer' ? (
                                    <div className="font-bold text-[#7AB800] dark:text-lime-400">
                                      {tr('Đáp án chấp nhận:', 'Accepted answers:')} {(b.Accepted_Answers || []).join(' | ')} ✓
                                    </div>
                                  ) : b.Question_Type === 'matching' ? (
                                    (b.Matching_Pairs || []).map((p, pIdx) => (
                                      <div key={p.id || pIdx}>
                                        {p.prompt} → <strong className="text-[#7AB800] dark:text-lime-400">{p.match}</strong>
                                      </div>
                                    ))
                                  ) : b.Question_Type === 'drag_drop_text' ? (
                                    <div className="flex flex-wrap gap-1.5">
                                      {(b.Drag_Drop_Choices || []).map((c) => (
                                        <span key={c.id} className="px-1.5 py-0.5 border border-[#DCDCDC] dark:border-slate-700 bg-[#FAFAFA] dark:bg-slate-800 rounded-[1.5px]">
                                          [{c.id}] {c.text}
                                        </span>
                                      ))}
                                    </div>
                                  ) : (
                                    b.Options.map((o) => {
                                      const isOk = b.Correct_Option_Ids.includes(o.id);
                                      return (
                                        <div key={o.id} className={isOk ? 'font-bold text-[#7AB800] dark:text-lime-400' : ''}>
                                          {o.id}. <MathText inline text={o.text} /> {isOk ? '✓' : ''}
                                        </div>
                                      );
                                    })
                                  )}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => onDeleteQuestionBankItem(b.Bank_ID)}
                                className="p-1 rounded-[1.5px] text-[#777777] hover:text-ueh-danger dark:hover:text-red-300 transition-colors shrink-0 cursor-pointer"
                                title={tr('Xóa câu hỏi khỏi ngân hàng', 'Delete question from bank')}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* 6. TẠO BÀI TRẮC NGHIỆM TỪ NGÂN HÀNG CÂU HỎI */}
            {activeTool === 'quiz_from_bank' && (
              <div className="space-y-4 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#EAEAEA] dark:border-slate-800">
                  <div>
                    <h2 className="text-[15px] font-bold text-[#333333] dark:text-white">
                      {tr('Tạo bài kiểm tra từ Ngân hàng câu hỏi', 'Create Exam from Question Bank')}
                    </h2>
                    <p className="text-[#666666] dark:text-slate-400 mt-0.5">
                      {tr(
                        'Lấy toàn bộ, bốc ngẫu nhiên hoặc chọn thủ công câu hỏi từ ngân hàng câu hỏi để tạo đề thi cho khóa học.',
                        'Include all, randomly pick, or manually choose questions from the bank to build a quiz for your course.'
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenQuizEditor(activeCourse?.Course_ID, quizSection)}
                    className="px-3 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-[#F5F5F5] dark:bg-slate-800 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors font-semibold cursor-pointer"
                  >
                    {tr('Mở trình soạn đề thủ công / Upload', 'Open manual quiz editor / Upload')}
                  </button>
                </div>

                {!activeCourse ? (
                  <div className="p-6 text-center border border-dashed border-[#CCCCCC] dark:border-slate-700 text-[#666666] rounded-[1.5px]">
                    {tr('Vui lòng tạo ít nhất 1 khóa học trước khi tạo bài kiểm tra.', 'Please create at least 1 course before creating an exam.')}
                  </div>
                ) : courseBankItems.length === 0 ? (
                  <div className="p-6 text-center border border-dashed border-[#CCCCCC] dark:border-slate-700 space-y-2.5 rounded-[1.5px]">
                    <div className="font-semibold text-[#333333] dark:text-slate-200">
                      {tr('Ngân hàng câu hỏi của khóa học này đang trống.', 'The question bank for this course is empty.')}
                    </div>
                    <div className="flex justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => setActiveTool('question_bank')}
                        className="px-4 py-2 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] transition-colors text-white font-semibold cursor-pointer"
                      >
                        {tr('Nhập câu hỏi XML vào Ngân hàng', 'Import XML Questions to Bank')}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenQuizEditor(activeCourse.Course_ID, quizSection)}
                        className="px-4 py-2 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] transition-colors text-white font-semibold cursor-pointer"
                      >
                        {tr('Soạn đề mới ngay', 'Create new quiz now')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={handleCreateQuizFromBankSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="studio-quiz-title" className="block font-semibold mb-1">
                          {tr('Tên bài kiểm tra', 'Exam title')} <span className="text-ueh-danger">*</span>
                        </label>
                        <input
                          id="studio-quiz-title"
                          name="quizTitle"
                          type="text"
                          required
                          autoComplete="off"
                          value={quizTitle}
                          onChange={(e) => setQuizTitle(e.target.value)}
                          placeholder={tr('VD: Đề số 1 - Chương 1 & 2', 'e.g. Quiz 1 - Chapters 1 & 2')}
                          className={inpCls}
                        />
                      </div>
                      <div>
                        <label htmlFor="studio-quiz-section" className="block font-semibold mb-1">
                          {tr('Tiểu mục hiển thị trong khóa học', 'Course display section')}
                        </label>
                        <input
                          id="studio-quiz-section"
                          name="quizSection"
                          type="text"
                          autoComplete="off"
                          value={quizSection}
                          onChange={(e) => setQuizSection(e.target.value)}
                          list="studio-quiz-sections"
                          placeholder={tr('VD: Mock Test', 'e.g. Mock Test')}
                          className={inpCls}
                        />
                        <datalist id="studio-quiz-sections">
                          <option value="Chung" />
                          <option value="Mock Test" />
                          {selectedCourseSections.map((s) => (
                            <option key={s.name} value={s.name} />
                          ))}
                        </datalist>
                      </div>
                      <div>
                        <label htmlFor="studio-quiz-time-limit" className="block font-semibold mb-1">
                          {tr('Thời gian làm bài tính bằng phút · 0 = không giới hạn', 'Time limit in minutes · 0 = unlimited')}
                        </label>
                        <input
                          id="studio-quiz-time-limit"
                          name="quizTimeLimit"
                          type="number"
                          min={0}
                          value={quizTimeLimit}
                          onChange={(e) => setQuizTimeLimit(Number(e.target.value))}
                          className={inpCls}
                        />
                      </div>
                      <div>
                        <label htmlFor="studio-quiz-mode" className="block font-semibold mb-1">{tr('Chế độ làm bài', 'Attempt mode')}</label>
                        <select
                          id="studio-quiz-mode"
                          name="quizMode"
                          value={quizMode}
                          onChange={(e) => setQuizMode(e.target.value as QuizExamMode)}
                          className={inpCls}
                        >
                          <option value="practice">{tr('Luyện tập · Xem đáp án ngay', 'Practice · Review immediately')}</option>
                          <option value="exam">{tr('Thi tập trung · Toàn màn hình', 'Focused Exam · Fullscreen')}</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="studio-quiz-grade-method" className="block font-semibold mb-1">{tr('Cách tính điểm', 'Grading method')}</label>
                        <select
                          id="studio-quiz-grade-method"
                          name="quizGradeMethod"
                          value={quizGradeMethod}
                          onChange={(e) => setQuizGradeMethod(e.target.value as QuizGradeMethod)}
                          className={inpCls}
                        >
                          <option value="highest">{tr('Lần cao nhất', 'Highest grade')}</option>
                          <option value="average">{tr('Điểm trung bình', 'Average grade')}</option>
                          <option value="first">{tr('Lượt làm bài đầu', 'First attempt')}</option>
                          <option value="last">{tr('Lượt làm bài cuối', 'Last attempt')}</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="studio-quiz-max-attempts" className="block font-semibold mb-1">
                          {tr('Số lần làm tối đa · 0 = không giới hạn', 'Attempts allowed · 0 = unlimited')}
                        </label>
                        <input
                          id="studio-quiz-max-attempts"
                          name="quizMaxAttempts"
                          type="number"
                          min={0}
                          value={quizMaxAttempts}
                          onChange={(e) => setQuizMaxAttempts(Number(e.target.value))}
                          className={inpCls}
                        />
                      </div>
                      <div>
                        <label htmlFor="studio-quiz-open-at" className="block font-semibold mb-1">{tr('Thời gian mở đề', 'Open date')}</label>
                        <input
                          id="studio-quiz-open-at"
                          name="quizOpenAt"
                          type="datetime-local"
                          value={quizOpenAt}
                          onChange={(e) => setQuizOpenAt(e.target.value)}
                          className={inpCls}
                        />
                      </div>
                      <div>
                        <label htmlFor="studio-quiz-close-at" className="block font-semibold mb-1">{tr('Thời gian đóng đề', 'Close date')}</label>
                        <input
                          id="studio-quiz-close-at"
                          name="quizCloseAt"
                          type="datetime-local"
                          value={quizCloseAt}
                          onChange={(e) => setQuizCloseAt(e.target.value)}
                          className={inpCls}
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-4">
                      <label htmlFor="studio-quiz-shuffle-q" className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          id="studio-quiz-shuffle-q"
                          name="quizShuffleQ"
                          type="checkbox"
                          checked={quizShuffleQ}
                          onChange={(e) => setQuizShuffleQ(e.target.checked)}
                        />
                        <span>{tr('Xáo trộn thứ tự câu hỏi', 'Shuffle question order')}</span>
                      </label>
                      <label htmlFor="studio-quiz-shuffle-opt" className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          id="studio-quiz-shuffle-opt"
                          name="quizShuffleOpt"
                          type="checkbox"
                          checked={quizShuffleOpt}
                          onChange={(e) => setQuizShuffleOpt(e.target.checked)}
                        />
                        <span>{tr('Xáo trộn đáp án', 'Shuffle answer choices')}</span>
                      </label>
                    </div>

                    {/* Question Bank Source Picker */}
                    <div className="p-4 border border-[#DCDCDC] dark:border-slate-700 bg-[#FAFAFA] dark:bg-slate-800/30 space-y-3 rounded-[1.5px]">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label htmlFor="studio-bank-pick-cat" className="block font-semibold mb-1">{tr('Chọn danh mục nguồn', 'Source category')}</label>
                          <select
                            id="studio-bank-pick-cat"
                            name="bankPickCategory"
                            value={bankPickCategory}
                            onChange={(e) => setBankPickCategory(e.target.value)}
                            className={inpCls}
                          >
                            <option value="ALL">
                              {tr('Tất cả danh mục', 'All categories')} ({courseBankItems.length} {tr('câu', courseBankItems.length === 1 ? 'question' : 'questions')})
                            </option>
                            {bankCategories.map((cat) => {
                              const catLen = courseBankItems.filter((b) => b.Category === cat).length;
                              return (
                                <option key={cat} value={cat}>
                                  {cat} ({catLen} {tr('câu', catLen === 1 ? 'question' : 'questions')})
                                </option>
                              );
                            })}
                          </select>
                        </div>
                        <div>
                          <label htmlFor="studio-bank-pick-mode" className="block font-semibold mb-1">{tr('Cách lấy câu hỏi', 'Selection method')}</label>
                          <select
                            id="studio-bank-pick-mode"
                            name="bankPickMode"
                            value={bankPickMode}
                            onChange={(e) => setBankPickMode(e.target.value as 'all' | 'random' | 'manual')}
                            className={inpCls}
                          >
                            <option value="all">
                              {tr('Lấy toàn bộ', 'Take all')} ({poolForQuiz.length} {tr('câu', poolForQuiz.length === 1 ? 'question' : 'questions')})
                            </option>
                            <option value="random">{tr('Bốc ngẫu nhiên N câu', 'Pick N random questions')}</option>
                            <option value="manual">{tr('Chọn thủ công từng câu', 'Select questions manually')}</option>
                          </select>
                        </div>
                        {bankPickMode === 'random' && (
                          <div>
                            <label htmlFor="studio-bank-random-count" className="block font-semibold mb-1">
                              {tr(`Số câu ngẫu nhiên · tối đa ${poolForQuiz.length}`, `Random count · max ${poolForQuiz.length}`)}
                            </label>
                            <input
                              id="studio-bank-random-count"
                              name="bankRandomCount"
                              type="number"
                              min={1}
                              max={poolForQuiz.length}
                              value={bankRandomCount}
                              onChange={(e) => setBankRandomCount(Number(e.target.value))}
                              className={inpCls}
                            />
                          </div>
                        )}
                      </div>

                      {bankPickMode === 'manual' && (
                        <div className="max-h-56 overflow-y-auto border border-[#DCDCDC] dark:border-slate-700 bg-white dark:bg-slate-900 divide-y divide-[#F0F0F0] dark:divide-slate-800 rounded-[1.5px]">
                          {poolForQuiz.map((b, idx) => (
                            <label
                              key={b.Bank_ID}
                              htmlFor={`studio-manual-bank-${b.Bank_ID}`}
                              className="flex items-start gap-2.5 p-2.5 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                            >
                              <input
                                id={`studio-manual-bank-${b.Bank_ID}`}
                                name={`manualBank_${b.Bank_ID}`}
                                type="checkbox"
                                checked={Boolean(manualSelectedIds[b.Bank_ID])}
                                onChange={(e) =>
                                  setManualSelectedIds((prev) => ({
                                    ...prev,
                                    [b.Bank_ID]: e.target.checked,
                                  }))
                                }
                                className="mt-0.5"
                              />
                              <span className="text-[12px]">
                                <strong>#{idx + 1} [{b.Category}]</strong> <MathText inline text={b.Prompt} />
                              </span>
                            </label>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="submit"
                        disabled={
                          !quizTitle.trim() ||
                          poolForQuiz.length === 0 ||
                          (bankPickMode === 'manual' &&
                            poolForQuiz.filter((b) => manualSelectedIds[b.Bank_ID]).length === 0)
                        }
                        className="px-5 py-2 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] transition-colors text-white font-bold disabled:opacity-50 cursor-pointer"
                      >
                        {tr('Tạo bài kiểm tra từ ngân hàng', 'Create exam from question bank')}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* RIGHT 3 COLS: UEH LMS ĐIỀU HƯỚNG */}
      <MoodleNavigationBlock
        courses={data.courses}
        quizzes={data.quizzes || []}
        courseTopics={data.courseTopics || []}
        courseMaterials={data.courseMaterials || []}
        activeCourseId={activeCourse?.Course_ID || null}
        onGoDashboard={onGoDashboard}
        onOpenCourses={onOpenCourses}
        onOpenCourse={onOpenCourse}
        onOpenCourseGrades={onOpenCourseGrades}
        onSelectCourseSection={onOpenCourseSection}
        onSelectQuiz={onOpenQuiz}
        onOpenSchedule={onOpenSchedule}
        onOpenLecturers={onOpenLecturers}
        onOpenSettings={onOpenSettings}
      />
    </div>
  );
}
