import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FolderOpen,
  Mail,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Share2,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import {
  Course,
  CourseFolderItem,
  CourseMaterial,
  CourseMaterialType,
  CourseTopic,
  PortalData,
  Quiz,
} from '../types/academic';
import {
  formatDateTimeVN,
  formatMoodleDateTime,
  sortQuizzesChronological,
} from '../utils/quizParser';
import {
  formatCourseDisplayName,
  localizeExamFormat,
  normalizeResourceUrl,
  uid,
} from '../utils/uehGrading';
import {
  downloadFolderItem,
  downloadMaterialAsset,
  extractSafeEmbedUrl,
  formatBytes,
  GoogleDriveAuthError,
  MAX_MATERIAL_FILE_BYTES,
  uploadMaterialAsset,
} from '../utils/materialHelpers';
import { isSupabaseConfigured, signInWithGoogleOAuth } from '../lib/supabaseClient';
import { useAppLanguage } from '../utils/i18n';
import { FloatingMenu } from './FloatingMenu';
import { MathText } from './MathText';
import { MoodleActivityIcon, MoodleNavigationBlock } from './MoodleBlocks';
import { MoodleGradesTableIcon } from './MoodleIcons';
import {
  hasRichContent,
  isRichHtmlContent,
  renderRichNoteHtml,
  RichTextEditor,
  sanitizeRichHtml,
} from './RichTextEditor';

interface CourseLmsViewProps {
  course: Course;
  data: PortalData;
  scrollToSectionTarget?: { courseId: string; sectionName: string; nonce: number } | null;
  onGoDashboard: () => void;
  onOpenCourses: () => void;
  onOpenCourse: (courseId: string) => void;
  onOpenGrades: (courseId?: string) => void;
  onEditCourseMeta: (course: Course) => void;
  onOpenQuiz: (quizId: string) => void;
  onCreateQuizForCourse: (courseId: string, sectionName?: string) => void;
  onEditQuiz: (quiz: Quiz) => void;
  onOpenSchedule: () => void;
  onOpenLecturers: () => void;
  onOpenSettings: () => void;
  onSaveTopic: (courseId: string, title: string, existingTopicId?: string) => void;
  onDeleteTopic: (topicId: string) => void;
  onReorderTopics: (courseId: string, orderedSectionNames: string[]) => void;
  onMoveCourseActivity: (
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
  onToggleMaterialDone: (materialId: string) => void;
  onToggleMaterialPin: (materialId: string) => void;
  onDeleteMaterial: (materialId: string) => void;
  onToggleQuizDone: (quizId: string) => void;
  onShareMaterial?: (material: CourseMaterial) => void;
  onShareQuiz?: (quiz: Quiz) => void;
  onShareCourse?: (course: Course) => void;
  onOpenFriends?: () => void;
  onOpenMaterialsCenter?: () => void;
}

type SectionActivityEntry =
  | {
      kind: 'material';
      key: string;
      order?: number;
      createdAt: string;
      material: CourseMaterial;
    }
  | {
      kind: 'quiz';
      key: string;
      order?: number;
      createdAt: string;
      quiz: Quiz;
    };

const MAX_FILE_BYTES = MAX_MATERIAL_FILE_BYTES; // 100MB limit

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

function renderTextWithLinks(text: string): React.ReactNode {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const lines = text.split('\n');
  return lines.map((line, lineIdx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <div key={lineIdx} className="h-1.5" />;
    }
    const parts = line.split(urlRegex);
    return (
      <div key={lineIdx} className="leading-[1.45]">
        {parts.map((part, pIdx) => {
          if (/^https?:\/\/[^\s]+$/i.test(part)) {
            return (
              <a
                key={pIdx}
                href={part}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#D9530F] dark:text-orange-400 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors break-all cursor-pointer"
              >
                {part}
              </a>
            );
          }
          return <span key={pIdx}>{part}</span>;
        })}
      </div>
    );
  });
}

function DoneToggleButton({
  done,
  onClick,
}: {
  done: boolean;
  onClick: () => void;
}) {
  const { tr } = useAppLanguage();
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1 px-2 py-[3px] rounded-[1.5px] border text-[11px] font-medium leading-tight transition-colors cursor-pointer ${
        done
          ? 'border-[#1E8E5A] bg-[#1E8E5A] hover:bg-[#177348] text-white'
          : 'border-[#CCCCCC] dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 text-[#333333] dark:text-slate-200'
      }`}
    >
      {done && <Check className="w-3 h-3 stroke-[2.75]" />}
      <span>{done ? tr('Đã xong', 'Done') : tr('Đánh dấu đã xong', 'Mark as done')}</span>
    </button>
  );
}

export function CourseLmsView({
  course,
  data,
  scrollToSectionTarget,
  onGoDashboard,
  onOpenCourses,
  onOpenCourse,
  onOpenGrades,
  onEditCourseMeta,
  onOpenQuiz,
  onCreateQuizForCourse,
  onEditQuiz,
  onOpenSchedule,
  onOpenLecturers,
  onOpenSettings,
  onSaveTopic,
  onDeleteTopic,
  onSaveMaterial,
  onToggleMaterialDone,
  onToggleMaterialPin,
  onDeleteMaterial,
  onToggleQuizDone,
  onShareMaterial,
  onShareQuiz,
  onShareCourse,
  onOpenFriends,
  onOpenMaterialsCenter,
}: CourseLmsViewProps) {
  const { lang, tr } = useAppLanguage();
  const materialTypeOptions: { value: CourseMaterialType; label: string }[] = [
    { value: 'pdf', label: tr('Tài liệu PDF', 'PDF Document') },
    { value: 'word', label: tr('Tài liệu Word (.docx/.doc)', 'Word Document (.docx/.doc)') },
    { value: 'excel', label: tr('Bảng tính Excel (.xlsx/.csv)', 'Excel Spreadsheet (.xlsx/.csv)') },
    { value: 'ppt', label: tr('Bài giảng PowerPoint (.pptx)', 'PowerPoint Slides (.pptx)') },
    { value: 'folder', label: tr('Thư mục tài liệu', 'Document Folder') },
    { value: 'link', label: tr('Liên kết ngoài / URL', 'External Link / URL') },
    { value: 'note', label: tr('Ghi chú / Thông báo học tập', 'Study Note / Notice') },
    { value: 'announcement', label: tr('Diễn đàn / Thông báo lớp', 'Forum / Class Announcement') },
  ];

  const lecturer = data.lecturers.find((l) => l.Lecturer_ID === course.Lecturer_ID);
  const semester = data.semesters.find((s) => s.Semester_ID === course.Semester_ID);
  const courseUrl = normalizeResourceUrl(course.Resource_Link);

  const courseTopics = useMemo(
    () =>
      (data.courseTopics || [])
        .filter((t) => t.Course_ID === course.Course_ID)
        .sort((a, b) => a.Order_Index - b.Order_Index),
    [data.courseTopics, course.Course_ID]
  );

  const courseMaterials = useMemo(
    () =>
      (data.courseMaterials || [])
        .filter((m) => m.Course_ID === course.Course_ID)
        .sort((a, b) => {
          if (a.Order_Index !== b.Order_Index) return a.Order_Index - b.Order_Index;
          return (a.Created_At || '').localeCompare(b.Created_At || '');
        }),
    [data.courseMaterials, course.Course_ID]
  );

  const courseQuizzes = useMemo(
    () => sortQuizzesChronological((data.quizzes || []).filter((q) => q.Course_ID === course.Course_ID)),
    [data.quizzes, course.Course_ID]
  );

  const allSectionNames = useMemo(() => {
    const list: { name: string; topic?: CourseTopic }[] = [];
    const seen = new Set<string>(['Chung']);
    courseTopics.forEach((t) => {
      const n = t.Title.trim();
      if (n && !seen.has(n)) {
        seen.add(n);
        list.push({ name: n, topic: t });
      }
    });

    // Collect implicit sections from materials & quizzes sorted chronologically (earlier stands on top)
    const implicitWithTime: { name: string; createdAt: string }[] = [];
    courseMaterials.forEach((m) => {
      const n = (m.Topic_Name || '').trim();
      if (n && !seen.has(n)) {
        const existing = implicitWithTime.find((x) => x.name === n);
        const t = m.Created_At || '';
        if (!existing) implicitWithTime.push({ name: n, createdAt: t });
        else if (t && (!existing.createdAt || t < existing.createdAt)) existing.createdAt = t;
      }
    });
    courseQuizzes.forEach((q) => {
      const n = (q.Section_Name || '').trim();
      if (n && !seen.has(n)) {
        const existing = implicitWithTime.find((x) => x.name === n);
        const t = q.Created_At || '';
        if (!existing) implicitWithTime.push({ name: n, createdAt: t });
        else if (t && (!existing.createdAt || t < existing.createdAt)) existing.createdAt = t;
      }
    });
    implicitWithTime
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .forEach((item) => {
        seen.add(item.name);
        list.push({ name: item.name });
      });

    return list;
  }, [courseTopics, courseMaterials, courseQuizzes]);

  const getOrderedSectionActivities = (sectionName: string): SectionActivityEntry[] => {
    const mats: SectionActivityEntry[] = courseMaterials
      .filter((m) => (m.Topic_Name || 'Chung').trim() === sectionName)
      .map((m) => ({
        kind: 'material',
        key: `mat:${m.Material_ID}`,
        order: typeof m.Order_Index === 'number' && Number.isFinite(m.Order_Index) ? m.Order_Index : undefined,
        createdAt: m.Created_At || '',
        material: m,
      }));
    const qzs: SectionActivityEntry[] = courseQuizzes
      .filter((q) => (q.Section_Name || 'Chung').trim() === sectionName)
      .map((q) => ({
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
      if (allDistinctOrders) {
        return (a.order as number) - (b.order as number);
      }
      const cmp = a.createdAt.localeCompare(b.createdAt);
      if (cmp !== 0) return cmp;
      return (a.order ?? 999999) - (b.order ?? 999999);
    });
  };

  const [activeSection, setActiveSection] = useState<string | null>(null);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  // Scroll cleanly to target section when navigated from breadcrumb (e.g. clicking "Mock Test") or sidebar
  useEffect(() => {
    if (!scrollToSectionTarget || scrollToSectionTarget.courseId !== course.Course_ID) return;
    const secName = scrollToSectionTarget.sectionName;
    setActiveSection(secName);
    const timer = window.setTimeout(() => {
      const el = sectionRefs.current[secName];
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [scrollToSectionTarget?.nonce, scrollToSectionTarget?.courseId, scrollToSectionTarget?.sectionName, course.Course_ID]);

  // Topic Modal State
  const [topicModal, setTopicModal] = useState<{
    open: boolean;
    editing: CourseTopic | null;
    title: string;
  }>({ open: false, editing: null, title: '' });

  // Material Modal State
  const [materialModal, setMaterialModal] = useState<{
    open: boolean;
    editing: CourseMaterial | null;
    topicName: string;
    title: string;
    materialType: CourseMaterialType;
    url: string;
    embedUrl: string;
    fileName: string;
    fileDataUrl: string;
    driveFileId?: string;
    driveWebViewLink?: string;
    fileSizeBytes: number;
    folderItems: CourseFolderItem[];
    folderLinkTitle: string;
    folderLinkUrl: string;
    folderEmbedUrl: string;
    content: string;
    highlightWarning: string;
    isPinned: boolean;
    fileError: string;
  }>({
    open: false,
    editing: null,
    topicName: 'Chung',
    title: '',
    materialType: 'pdf',
    url: '',
    embedUrl: '',
    fileName: '',
    fileDataUrl: '',
    driveFileId: undefined,
    driveWebViewLink: undefined,
    fileSizeBytes: 0,
    folderItems: [],
    folderLinkTitle: '',
    folderLinkUrl: '',
    folderEmbedUrl: '',
    content: '',
    highlightWarning: '',
    isPinned: false,
    fileError: '',
  });

  // Inline Rich-Text Note Composer State
  const [noteComposer, setNoteComposer] = useState<{
    open: boolean;
    editing: CourseMaterial | null;
    topicName: string;
    title: string;
    content: string;
    highlightWarning: string;
    isPinned: boolean;
    resetNonce: number;
  }>({
    open: false,
    editing: null,
    topicName: 'Chung',
    title: '',
    content: '',
    highlightWarning: '',
    isPinned: false,
    resetNonce: 0,
  });
  const noteComposerRef = useRef<HTMLFormElement | null>(null);

  const [expandedMaterialIds, setExpandedMaterialIds] = useState<Record<string, boolean>>({});
  const [expandedEmbedIds, setExpandedEmbedIds] = useState<Record<string, boolean>>({});
  const [zoomedImageUrl, setZoomedImageUrl] = useState<string | null>(null);
  const [announcementDone, setAnnouncementDone] = useState(true);

  const scrollToSection = (sectionName: string) => {
    setActiveSection(sectionName);
    const el = sectionRefs.current[sectionName];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const openNoteComposer = (defaultTopic = 'Chung', editingMat: CourseMaterial | null = null) => {
    setNoteComposer({
      open: true,
      editing: editingMat,
      topicName: editingMat?.Topic_Name || defaultTopic || 'Chung',
      title: editingMat?.Title || '',
      content: editingMat?.Content || '',
      highlightWarning: editingMat?.Highlight_Warning || '',
      isPinned: Boolean(editingMat?.Is_Pinned),
      resetNonce: Date.now(),
    });
    window.setTimeout(() => {
      noteComposerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 40);
  };

  const handleSaveRichNote = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanHtml = sanitizeRichHtml(noteComposer.content);
    const hasContent = hasRichContent(cleanHtml);
    if (!hasContent && !noteComposer.title.trim() && !noteComposer.highlightWarning.trim()) return;
    const finalTitle = noteComposer.title.trim() || tr('Ghi chú học phần', 'Course note');
    const targetTopic = noteComposer.topicName || 'Chung';
    const currentEntries = getOrderedSectionActivities(targetTopic);
    const maxOrder = currentEntries.reduce((max, entry) => Math.max(max, entry.order ?? 0), 0);
    const existingOrder = noteComposer.editing?.Order_Index ?? maxOrder + 1;

    onSaveMaterial(
      {
        Course_ID: course.Course_ID,
        Topic_Name: targetTopic,
        Title: finalTitle,
        Material_Type: noteComposer.editing?.Material_Type || 'note',
        Url: noteComposer.editing?.Url || undefined,
        File_Name: noteComposer.editing?.File_Name || undefined,
        File_Data_Url: noteComposer.editing?.File_Data_Url || undefined,
        Content: hasContent ? cleanHtml : undefined,
        Highlight_Warning: noteComposer.highlightWarning.trim() || undefined,
        Is_Completed: noteComposer.editing ? noteComposer.editing.Is_Completed : false,
        Is_Pinned: noteComposer.isPinned,
        Order_Index: existingOrder,
      },
      noteComposer.editing?.Material_ID
    );
    setNoteComposer((prev) => ({ ...prev, open: false, editing: null }));
  };

  const openAddMaterial = (defaultTopic = 'Chung') => {
    setMaterialModal({
      open: true,
      editing: null,
      topicName: defaultTopic,
      title: '',
      materialType: 'pdf',
      url: '',
      embedUrl: '',
      fileName: '',
      fileDataUrl: '',
      fileSizeBytes: 0,
      folderItems: [],
      folderLinkTitle: '',
      folderLinkUrl: '',
      folderEmbedUrl: '',
      content: '',
      highlightWarning: '',
      isPinned: false,
      fileError: '',
    });
  };

  const openEditMaterial = (mat: CourseMaterial) => {
    if (
      mat.Material_Type === 'note' &&
      !mat.Url &&
      !mat.Embed_Url &&
      !mat.File_Data_Url &&
      (!mat.Folder_Items || mat.Folder_Items.length === 0)
    ) {
      openNoteComposer(mat.Topic_Name || 'Chung', mat);
      return;
    }
    setMaterialModal({
      open: true,
      editing: mat,
      topicName: mat.Topic_Name || 'Chung',
      title: mat.Title,
      materialType: mat.Material_Type,
      url: mat.Url || '',
      embedUrl: mat.Embed_Url || '',
      fileName: mat.File_Name || '',
      fileDataUrl: mat.File_Data_Url || '',
      fileSizeBytes: mat.File_Size_Bytes || 0,
      folderItems: mat.Folder_Items ? [...mat.Folder_Items] : [],
      folderLinkTitle: '',
      folderLinkUrl: '',
      folderEmbedUrl: '',
      content: mat.Content || '',
      highlightWarning: mat.Highlight_Warning || '',
      isPinned: Boolean(mat.Is_Pinned),
      fileError: '',
    });
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setMaterialModal((prev) => ({
        ...prev,
        fileError: tr(
          'File vượt quá giới hạn 100MB. Vui lòng dùng file nhẹ hơn hoặc dán liên kết URL.',
          'File exceeds 100MB limit. Please choose a smaller file or paste a URL.'
        ),
      }));
      return;
    }
    try {
      const uploaded = await uploadMaterialAsset(file);
      const baseTitle = stripFileExtension(file.name);
      setMaterialModal((prev) => {
        const prevBase = prev.fileName ? stripFileExtension(prev.fileName) : '';
        const shouldAutoTitle = !prev.title.trim() || prev.title.trim() === prevBase;
        return {
          ...prev,
          fileName: uploaded.fileName,
          fileDataUrl: uploaded.fileDataUrl || '',
          url: uploaded.url || prev.url,
          embedUrl: uploaded.embedUrl || prev.embedUrl,
          driveFileId: uploaded.driveFileId,
          driveWebViewLink: uploaded.driveWebViewLink,
          fileSizeBytes: uploaded.sizeBytes,
          materialType: prev.materialType === 'folder' ? 'folder' : uploaded.materialType,
          title: shouldAutoTitle ? baseTitle : prev.title,
          fileError: '',
        };
      });
    } catch (err) {
      setMaterialModal((prev) => ({
        ...prev,
        fileError:
          err instanceof GoogleDriveAuthError || err instanceof Error
            ? err.message
            : tr(
                'Không thể đọc hoặc lưu tệp này. Vui lòng thử lại.',
                'Could not read or save this file. Please try again.'
              ),
      }));
    }
    e.target.value = '';
  };

  const handleFolderFilesUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const added: CourseFolderItem[] = [];
    for (const file of files) {
      if (file.size > MAX_FILE_BYTES) {
        setMaterialModal((prev) => ({
          ...prev,
          fileError: tr(
            `Tệp "${file.name}" vượt quá 100MB nên đã bỏ qua.`,
            `File "${file.name}" exceeds 100MB and was skipped.`
          ),
        }));
        continue;
      }
      try {
        const uploaded = await uploadMaterialAsset(file);
        added.push({
          id: uid('FLD'),
          title: stripFileExtension(file.name),
          itemType: uploaded.storageMode === 'google_drive' && uploaded.embedUrl ? 'embed' : 'file',
          url: uploaded.url,
          embedUrl: uploaded.embedUrl,
          fileName: uploaded.fileName,
          fileDataUrl: uploaded.fileDataUrl,
          driveFileId: uploaded.driveFileId,
          driveWebViewLink: uploaded.driveWebViewLink,
          sizeBytes: uploaded.sizeBytes,
          addedAt: new Date().toISOString(),
        });
      } catch (err) {
        setMaterialModal((prev) => ({
          ...prev,
          fileError:
            err instanceof GoogleDriveAuthError || err instanceof Error
              ? err.message
              : tr(
                  `Không thể lưu tệp "${file.name}". Vui lòng thử lại.`,
                  `Could not save file "${file.name}". Please try again.`
                ),
        }));
        if (err instanceof GoogleDriveAuthError) break;
      }
    }
    if (added.length > 0) {
      setMaterialModal((prev) => ({
        ...prev,
        folderItems: [...prev.folderItems, ...added],
        fileError: '',
      }));
    }
    e.target.value = '';
  };

  const handleSubmitMaterial = (e: React.FormEvent) => {
    e.preventDefault();
    const isLink = materialModal.materialType === 'link';
    const isFolder = materialModal.materialType === 'folder';
    const fallbackFromFile = materialModal.fileName ? stripFileExtension(materialModal.fileName) : '';
    const resolvedTitle = materialModal.title.trim() || fallbackFromFile;
    const cleanedHtml = sanitizeRichHtml(materialModal.content);
    const hasContent = hasRichContent(cleanedHtml);
    const safeEmbed = extractSafeEmbedUrl(materialModal.embedUrl);

    if (isLink && !resolvedTitle) return;
    if (
      !isLink &&
      !resolvedTitle &&
      !hasContent &&
      !materialModal.url.trim() &&
      !safeEmbed &&
      !(isFolder && materialModal.folderItems.length > 0)
    ) {
      return;
    }

    const targetTopic = materialModal.topicName.trim() || 'Chung';
    const currentEntries = getOrderedSectionActivities(targetTopic);
    const maxOrder = currentEntries.reduce((max, entry) => Math.max(max, entry.order ?? 0), 0);
    const existingOrder = materialModal.editing?.Order_Index ?? maxOrder + 1;

    onSaveMaterial(
      {
        Course_ID: course.Course_ID,
        Topic_Name: targetTopic,
        Title:
          resolvedTitle ||
          (isFolder
            ? tr('Thư mục tài liệu', 'Material folder')
            : hasContent
            ? tr('Ghi chú học tập', 'Study note')
            : tr('Tài liệu học tập', 'Course material')),
        Material_Type: materialModal.materialType,
        Url: materialModal.url.trim() || undefined,
        Embed_Url: safeEmbed || undefined,
        File_Name: materialModal.fileName || undefined,
        File_Data_Url: materialModal.fileDataUrl || undefined,
        Drive_File_Id: materialModal.driveFileId,
        Drive_Web_View_Link: materialModal.driveWebViewLink,
        File_Size_Bytes: materialModal.fileSizeBytes || undefined,
        Folder_Items: isFolder ? materialModal.folderItems : undefined,
        Content: hasContent ? cleanedHtml : undefined,
        Highlight_Warning: materialModal.highlightWarning.trim() || undefined,
        Is_Completed: materialModal.editing?.Is_Completed ?? false,
        Is_Pinned: materialModal.isPinned,
        Order_Index: existingOrder,
      },
      materialModal.editing?.Material_ID
    );
    setMaterialModal((prev) => ({ ...prev, open: false, editing: null }));
  };

  const handleSubmitTopic = (e: React.FormEvent) => {
    e.preventDefault();
    if (!topicModal.title.trim()) return;
    onSaveTopic(course.Course_ID, topicModal.title.trim(), topicModal.editing?.Topic_ID);
    setTopicModal({ open: false, editing: null, title: '' });
  };

  const renderMaterialRow = (mat: CourseMaterial) => {
    const extUrl = normalizeResourceUrl(mat.Url);
    const safeEmbedUrl = mat.Embed_Url ? extractSafeEmbedUrl(mat.Embed_Url) : '';
    const hasFile = Boolean(mat.File_Data_Url);
    const folderItems = mat.Material_Type === 'folder' ? mat.Folder_Items || [] : [];
    const hasFolderItems = folderItems.length > 0;
    const isCompleted = Boolean(mat.Is_Completed);
    const isInlineOnly = !extUrl && !hasFile && !hasFolderItems && !safeEmbedUrl;
    const isExpanded = Boolean(expandedMaterialIds[mat.Material_ID]);
    const isEmbedOpen = Boolean(expandedEmbedIds[mat.Material_ID]);

    return (
      <div
        key={mat.Material_ID}
        className={`rounded-[1.5px] py-1 space-y-1 ${
          mat.Is_Pinned
            ? 'border-l-[3px] border-[#F26522] bg-[#FFF8F4] dark:bg-orange-950/20 px-2'
            : ''
        }`}
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <div className="shrink-0">
                <MoodleActivityIcon type={mat.Material_Type} className="w-[19px] h-[19px]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {hasFolderItems ? (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedMaterialIds((prev) => ({
                          ...prev,
                          [mat.Material_ID]: !prev[mat.Material_ID],
                        }))
                      }
                      className="text-left text-[12.5px] sm:text-[13px] font-medium text-[#333333] dark:text-slate-100 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors inline-flex items-center gap-1 break-words cursor-pointer"
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-3 h-3 text-[#005F69] shrink-0" />
                      ) : (
                        <ChevronRight className="w-3 h-3 text-[#005F69] shrink-0" />
                      )}
                      <span>{mat.Title}</span>
                      <span className="text-[10.5px] font-normal text-[#666666] dark:text-slate-400">
                        ({tr(`${folderItems.length} mục`, `${folderItems.length} items`)})
                      </span>
                    </button>
                  ) : extUrl ? (
                    <a
                      href={extUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[12.5px] sm:text-[13px] font-medium text-[#333333] dark:text-slate-100 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors inline-flex items-center gap-1 break-words cursor-pointer"
                    >
                      <span>{mat.Title}</span>
                      <ExternalLink className="w-3 h-3 text-[#888888] shrink-0" />
                    </a>
                  ) : hasFile ? (
                    <button
                      type="button"
                      onClick={() => void downloadMaterialAsset(mat)}
                      className="text-left text-[12.5px] sm:text-[13px] font-medium text-[#333333] dark:text-slate-100 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors inline-flex items-center gap-1 break-words cursor-pointer"
                    >
                      <span>{mat.Title}</span>
                      <Download className="w-3 h-3 text-[#005F69] dark:text-teal-400 shrink-0" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedMaterialIds((prev) => ({
                          ...prev,
                          [mat.Material_ID]: !prev[mat.Material_ID],
                        }))
                      }
                      className="text-left text-[12.5px] sm:text-[13px] font-medium text-[#333333] dark:text-slate-100 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors break-words cursor-pointer"
                    >
                      {mat.Title}
                    </button>
                  )}

                  {safeEmbedUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedEmbedIds((prev) => ({
                          ...prev,
                          [mat.Material_ID]: !prev[mat.Material_ID],
                        }))
                      }
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[1.5px] border border-[#BCE0DC] dark:border-teal-800 bg-[#EDF6F5] dark:bg-teal-950/50 text-[#005F69] dark:text-teal-300 text-[10.5px] font-semibold hover:border-[#005F69] hover:text-[#004c54] dark:hover:text-teal-200 transition-colors cursor-pointer"
                    >
                      <Video className="w-2.5 h-2.5" />
                      <span>
                        {isEmbedOpen
                          ? tr('Thu gọn nhúng', 'Hide embed')
                          : tr('Xem nhúng trực tiếp', 'View inline embed')}
                      </span>
                    </button>
                  )}

                  {mat.Is_Pinned && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[1.5px] bg-[#F26522] text-white text-[10px] font-bold">
                      <Pin className="w-2.5 h-2.5" />
                      <span>{tr('Đã ghim', 'Pinned')}</span>
                    </span>
                  )}
                </div>

                {mat.File_Name && hasFile && (
                  <div className="text-[10.5px] text-[#777777] dark:text-slate-400 mt-0.5">
                    {tr('Tệp đính kèm:', 'Attached file:')} {mat.File_Name}
                    {mat.File_Size_Bytes ? ` · ${formatBytes(mat.File_Size_Bytes)}` : ''}
                  </div>
                )}
              </div>
            </div>

            {(!isInlineOnly || mat.Material_Type !== 'note' || mat.Title) && (
              <div className="ml-0.5 mt-0.5">
                <DoneToggleButton
                  done={isCompleted}
                  onClick={() => onToggleMaterialDone(mat.Material_ID)}
                />
              </div>
            )}

            {/* Expandable Nested Folder Contents */}
            {hasFolderItems && isExpanded && (
              <div className="ml-5 mt-1.5 border border-[#DCDCDC] dark:border-slate-700 bg-[#FAFAFA] dark:bg-slate-800/40 rounded-[1.5px]">
                <div className="px-2.5 py-1.5 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#DCDCDC] dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-bold text-[#333333] dark:text-slate-200 flex items-center gap-1.5">
                    <MoodleActivityIcon type="folder" className="w-3.5 h-3.5" />
                    <span>
                      {tr(
                        `Thư mục gồm ${folderItems.length} tài liệu`,
                        `Folder contains ${folderItems.length} items`
                      )}
                    </span>
                  </span>
                  {folderItems.some((it) => Boolean(it.fileDataUrl)) && (
                    <button
                      type="button"
                      onClick={() => downloadMaterialAsset(mat)}
                      className="px-2 py-0.5 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] text-white text-[11px] font-semibold transition-colors cursor-pointer"
                    >
                      {tr('Tải tất cả tệp', 'Download all files')}
                    </button>
                  )}
                </div>
                <div className="divide-y divide-[#EAEAEA] dark:divide-slate-700/70">
                  {folderItems.map((item) => {
                    const itemUrl = normalizeResourceUrl(item.url);
                    const itemEmbed = item.embedUrl ? extractSafeEmbedUrl(item.embedUrl) : '';
                    return (
                      <div
                        key={item.id}
                        className="px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px]"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-[#333333] dark:text-slate-100 truncate">
                            {item.title}
                          </div>
                          <div className="text-[10.5px] text-[#666666] dark:text-slate-400 truncate">
                            {item.itemType === 'file'
                              ? `${tr('Tệp:', 'File:')} ${item.fileName || tr('đính kèm', 'attached')}${
                                  item.sizeBytes ? ` · ${formatBytes(item.sizeBytes)}` : ''
                                }`
                              : item.itemType === 'embed'
                              ? `${tr('Nhúng:', 'Embed:')} ${itemEmbed || item.embedUrl}`
                              : `${tr('Liên kết:', 'Link:')} ${itemUrl || item.url}`}
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {item.fileDataUrl && (
                            <button
                              type="button"
                              onClick={() => downloadFolderItem(item)}
                              className="px-1.5 py-0.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-[#005F69] text-[10.5px] font-semibold text-[#005F69] dark:text-teal-300 cursor-pointer"
                            >
                              {tr('Tải', 'Download')}
                            </button>
                          )}
                          {(itemUrl || itemEmbed) && (
                            <a
                              href={itemUrl || itemEmbed}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-1.5 py-0.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-600 bg-white dark:bg-slate-900 hover:border-[#005F69] text-[10.5px] font-semibold text-[#333333] dark:text-slate-200"
                            >
                              {tr('Mở', 'Open')}
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Sandboxed Safe Embed Frame */}
            {safeEmbedUrl && isEmbedOpen && (
              <div className="ml-5 mt-1.5 border border-[#CCCCCC] dark:border-slate-700 bg-black/5 dark:bg-slate-950 rounded-[1.5px]">
                <iframe
                  src={safeEmbedUrl}
                  title={tr(`Nhúng tài liệu: ${mat.Title}`, `Embedded material: ${mat.Title}`)}
                  sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
                  loading="lazy"
                  className="w-full h-[320px] border-0 bg-white dark:bg-slate-900 rounded-[1.5px]"
                />
              </div>
            )}

            {(mat.Content || mat.Highlight_Warning) && (isExpanded || !isInlineOnly || Boolean(mat.Content)) && (
              <div className="pl-6 pt-0.5 space-y-1 text-[12px] text-[#333333] dark:text-slate-200 leading-[1.45]">
                {mat.Content &&
                  (isRichHtmlContent(mat.Content) ? (
                    <div
                      onClick={(e) => {
                        const target = e.target as HTMLElement | null;
                        if (target && target.tagName === 'IMG') {
                          const src = (target as HTMLImageElement).src;
                          if (src) setZoomedImageUrl(src);
                        }
                      }}
                      className="leading-[1.45] [&_h2]:text-[13.5px] [&_h2]:font-bold [&_h2]:my-1 [&_h3]:text-[12.5px] [&_h3]:font-bold [&_h3]:my-0.5 [&_h4]:text-[12px] [&_h4]:font-bold [&_ul]:list-disc [&_ul]:pl-4 [&_ul]:my-1 [&_ol]:list-decimal [&_ol]:pl-4 [&_ol]:my-1 [&_blockquote]:border-l-2 [&_blockquote]:border-[#005F69] [&_blockquote]:pl-2.5 [&_blockquote]:italic [&_blockquote]:text-[#555555] dark:[&_blockquote]:text-slate-300 [&_pre]:bg-[#F5F5F5] dark:[&_pre]:bg-slate-800 [&_pre]:p-1.5 [&_pre]:font-mono [&_pre]:text-[11px] [&_a]:text-[#D9530F] [&_hr]:my-1.5 [&_hr]:border-[#DCDCDC] [&_img]:max-w-full [&_img]:max-h-[340px] [&_img]:h-auto [&_img]:my-1.5 [&_img]:border [&_img]:border-[#DCDCDC] dark:[&_img]:border-slate-700 [&_img]:cursor-pointer"
                      dangerouslySetInnerHTML={{ __html: renderRichNoteHtml(mat.Content) }}
                    />
                  ) : mat.Content.includes('$') ? (
                    <MathText text={mat.Content} className="leading-[1.45]" />
                  ) : (
                    <div>{renderTextWithLinks(mat.Content)}</div>
                  ))}
                {mat.Highlight_Warning && (
                  <div className="text-[12px] font-bold text-[#DC2626] dark:text-red-400 leading-snug">
                    {mat.Highlight_Warning}
                  </div>
                )}
              </div>
            )}
          </div>

          <FloatingMenu
            title={tr('Tùy chọn tài liệu', 'Material options')}
            ariaLabel={tr('Tùy chọn tài liệu', 'Material options')}
            menuWidthClass="w-48"
            buttonClassName="p-1 rounded-[1.5px] text-[#777777] dark:text-slate-300 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer"
          >
            {(close) => (
              <>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onToggleMaterialPin(mat.Material_ID);
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                >
                  {mat.Is_Pinned ? (
                    <PinOff className="w-3.5 h-3.5 text-[#F26522]" />
                  ) : (
                    <Pin className="w-3.5 h-3.5 text-[#F26522]" />
                  )}
                  <span>
                    {mat.Is_Pinned
                      ? tr('Bỏ ghim đầu mục', 'Unpin from top')
                      : tr('Ghim lên đầu mục', 'Pin to top')}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    openEditMaterial(mat);
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#666666]" />
                  <span>{tr('Chỉnh sửa', 'Edit')}</span>
                </button>
                {onShareMaterial && (
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      onShareMaterial(mat);
                    }}
                    className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5 text-[#005F69]" />
                    <span>{tr('Chia sẻ cho bạn bè', 'Share with friends')}</span>
                  </button>
                )}
                <div className="my-1 border-t border-[#EAEAEA] dark:border-slate-800" />
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onDeleteMaterial(mat.Material_ID);
                  }}
                  className="w-full text-left px-3 py-1.5 text-ueh-danger flex items-center gap-2 hover:text-[#B91C1C] dark:hover:text-red-300 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{tr('Xóa tài liệu', 'Delete material')}</span>
                </button>
              </>
            )}
          </FloatingMenu>
        </div>
      </div>
    );
  };

  const renderQuizRow = (qz: Quiz) => {
    const submittedCount = (data.quizAttempts || []).filter(
      (a) => a.Quiz_ID === qz.Quiz_ID && a.Status === 'submitted'
    ).length;
    const isDone = Boolean(qz.Is_Done) || submittedCount > 0;
    const qCount = (data.quizQuestions || []).filter((q) => q.Quiz_ID === qz.Quiz_ID).length;

    return (
      <div
        key={qz.Quiz_ID}
        className="py-1.5 space-y-1"
      >
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center gap-2">
              <div className="shrink-0">
                <MoodleActivityIcon type="quiz" className="w-[19px] h-[19px]" />
              </div>
              <button
                type="button"
                onClick={() => onOpenQuiz(qz.Quiz_ID)}
                className="text-left text-[12.5px] sm:text-[13px] font-medium text-[#333333] dark:text-slate-100 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors break-words cursor-pointer"
              >
                {qz.Title}
              </button>
            </div>

            <div className="ml-0.5 mt-0.5">
              <DoneToggleButton done={isDone} onClick={() => onToggleQuizDone(qz.Quiz_ID)} />
            </div>

            <div className="mt-1 ml-0.5 space-y-0.5 text-[12px] text-[#333333] dark:text-slate-300 leading-[1.45]">
              {qz.Open_At && (
                <div>
                  <strong className="font-bold">Opened:</strong>{' '}
                  {formatMoodleDateTime(qz.Open_At, 'en')}
                </div>
              )}
              {qz.Close_At && (
                <div>
                  <strong className="font-bold">Closed:</strong>{' '}
                  {formatMoodleDateTime(qz.Close_At, 'en')}
                </div>
              )}
              {!qz.Open_At && !qz.Close_At && (
                <div className="text-[11px] text-[#666666] dark:text-slate-400">
                  {tr(`${qCount} câu hỏi`, `${qCount} ${qCount === 1 ? 'question' : 'questions'}`)} ·{' '}
                  {qz.Time_Limit_Min > 0
                    ? tr(`${qz.Time_Limit_Min} phút`, `${qz.Time_Limit_Min} ${qz.Time_Limit_Min === 1 ? 'minute' : 'minutes'}`)
                    : tr('Không giới hạn', 'Unlimited')}{' '}
                  ·{' '}
                  {qz.Exam_Mode === 'exam'
                    ? tr('Chế độ Thi', 'Exam Mode')
                    : tr('Luyện tập', 'Practice Mode')}
                </div>
              )}
              {qz.Description && (
                <div className="pt-0.5 font-semibold text-[#333333] dark:text-slate-200 whitespace-pre-line">
                  {renderTextWithLinks(qz.Description)}
                </div>
              )}
              {qz.Exam_Mode === 'exam' && (
                <div className="text-[11px] font-semibold text-[#DC2626] dark:text-red-400">
                  {tr(
                    `Chế độ Thi tập trung · Toàn màn hình · Thời gian ${qz.Time_Limit_Min} phút`,
                    `Focused Exam Mode · Fullscreen · ${qz.Time_Limit_Min} ${qz.Time_Limit_Min === 1 ? 'minute' : 'minutes'}`
                  )}
                </div>
              )}
            </div>
          </div>

          <FloatingMenu
            title={tr('Tùy chọn bài kiểm tra', 'Exam options')}
            ariaLabel={tr('Tùy chọn bài kiểm tra', 'Exam options')}
            menuWidthClass="w-44"
            buttonClassName="p-1 rounded-[1.5px] text-[#777777] dark:text-slate-300 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer"
          >
            {(close) => (
              <>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onOpenQuiz(qz.Quiz_ID);
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                >
                  <MoodleActivityIcon type="quiz" className="w-3.5 h-3.5" />
                  <span>{tr('Vào làm bài', 'Attempt quiz')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onEditQuiz(qz);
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
                      onShareQuiz(qz);
                    }}
                    className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5 text-[#005F69]" />
                    <span>{tr('Chia sẻ cho bạn bè', 'Share with friends')}</span>
                  </button>
                )}
              </>
            )}
          </FloatingMenu>
        </div>
      </div>
    );
  };

  const renderSectionActivity = (entry: SectionActivityEntry) =>
    entry.kind === 'material'
      ? renderMaterialRow(entry.material)
      : renderQuizRow(entry.quiz);

  const chungEntries = getOrderedSectionActivities('Chung');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
      {/* LEFT 9 COLS: AUTHENTIC UEH MOODLE COURSE PAGE */}
      <div className="lg:col-span-9 bg-white dark:bg-slate-900 rounded-[1.5px]">
        {/* Course Banner & Quick Toolbar */}
        <div className="px-2 sm:px-3 py-2 border-b border-[#EAEAEA] dark:border-slate-800 flex items-start sm:items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <h1 className="text-[17px] sm:text-[19px] font-bold text-[#333333] dark:text-white leading-snug break-words">
              {formatCourseDisplayName(course)}
            </h1>
            <div className="text-[11px] text-[#666666] dark:text-slate-400 mt-0.5 flex flex-wrap items-center gap-x-1.5">
              <span>{tr(`${course.Credits} tín chỉ`, `${course.Credits} credits`)}</span>
              {semester && (
                <>
                  <span>·</span>
                  <span>{semester.Semester_Name}</span>
                </>
              )}
              {course.Exam_Format && (
                <>
                  <span>·</span>
                  <span>
                    {course.Exam_Format === 'Khác' && course.Exam_Format_Custom
                      ? course.Exam_Format_Custom
                      : localizeExamFormat(course.Exam_Format, lang)}
                  </span>
                </>
              )}
              {course.Exam_Date && (
                <>
                  <span>·</span>
                  <span>
                    {tr('Thi', 'Exam')}{' '}
                    {formatDateTimeVN(`${course.Exam_Date}T${course.Exam_Time || '07:30'}`, lang)}
                  </span>
                </>
              )}
            </div>
          </div>

          <FloatingMenu
            title={tr('Tùy chọn khóa học', 'Course options')}
            ariaLabel={tr('Tùy chọn khóa học', 'Course options')}
            menuWidthClass="w-56"
            buttonClassName="p-1.5 rounded-[1.5px] text-[#555555] dark:text-slate-200 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer"
          >
            {(close) => (
              <>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onOpenGrades(course.Course_ID);
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                >
                  <MoodleGradesTableIcon className="w-3.5 h-3.5" />
                  <span>{tr('Điểm số', 'Grades')}</span>
                </button>
                <div className="my-1 border-t border-[#EAEAEA] dark:border-slate-800" />
                <button
                  type="button"
                  onClick={() => {
                    close();
                    openNoteComposer('Chung');
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                >
                  <MoodleActivityIcon type="announcement" className="w-3.5 h-3.5" />
                  <span>{tr('Soạn ghi chú', 'Compose note')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    openAddMaterial('Chung');
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#F26522]" />
                  <span>{tr('Thêm tài liệu', 'Add material')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    setTopicModal({ open: true, editing: null, title: '' });
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                >
                  <MoodleActivityIcon type="folder" className="w-3.5 h-3.5" />
                  <span>{tr('Chủ đề', 'Topics')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onCreateQuizForCourse(
                      course.Course_ID,
                      allSectionNames[allSectionNames.length - 1]?.name || 'Chung'
                    );
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                >
                  <MoodleActivityIcon type="quiz" className="w-3.5 h-3.5" />
                  <span>{tr('Tạo Quiz', 'Create Quiz')}</span>
                </button>
                <div className="my-1 border-t border-[#EAEAEA] dark:border-slate-800" />
                {onShareCourse && (
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      onShareCourse(course);
                    }}
                    className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5 text-[#005F69]" />
                    <span>{tr('Chia sẻ khóa học', 'Share course')}</span>
                  </button>
                )}
                {onOpenMaterialsCenter && (
                  <button
                    type="button"
                    onClick={() => {
                      close();
                      onOpenMaterialsCenter();
                    }}
                    className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                  >
                    <MoodleActivityIcon type="folder" className="w-3.5 h-3.5" />
                    <span>{tr('Trung tâm Quản lý Tài liệu', 'Materials Center')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onEditCourseMeta(course);
                  }}
                  className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5 text-[#666666]" />
                  <span>{tr('Quản trị học phần', 'Manage Course')}</span>
                </button>
              </>
            )}
          </FloatingMenu>
        </div>

        {/* INLINE RICH-TEXT NOTE COMPOSER */}
        {noteComposer.open && (
          <form
            ref={noteComposerRef}
            onSubmit={handleSaveRichNote}
            className="mx-2 sm:mx-3 mt-4 bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-700 rounded-[1.5px] overflow-hidden"
          >
            <div className="px-4 py-2.5 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#DCDCDC] dark:border-slate-700 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-[#333333] dark:text-white">
                <MoodleActivityIcon type="announcement" className="w-4 h-4" />
                <span>
                  {noteComposer.editing
                    ? tr('Chỉnh sửa ghi chú văn bản', 'Edit rich-text note')
                    : tr('Soạn ghi chú văn bản vào trang thông tin khóa học', 'Compose rich-text note on course page')}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setNoteComposer((prev) => ({ ...prev, open: false, editing: null }))}
                className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                aria-label={tr('Đóng trình soạn ghi chú', 'Close note composer')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="lms-note-title" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {tr('Tiêu đề ghi chú', 'Note title')}
                  </label>
                  <input
                    id="lms-note-title"
                    name="noteTitle"
                    type="text"
                    autoComplete="off"
                    value={noteComposer.title}
                    onChange={(e) =>
                      setNoteComposer((prev) => ({ ...prev, title: e.target.value }))
                    }
                    placeholder={tr(
                      'VD: Lưu ý môn học / Tóm tắt kiến thức trọng tâm',
                      'e.g. Course reminders / Key exam summary'
                    )}
                    className="w-full px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:border-[#005F69] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="lms-note-topic" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {tr('Hiển thị ở mục', 'Display in section')}
                  </label>
                  <select
                    id="lms-note-topic"
                    name="noteTopicName"
                    value={noteComposer.topicName}
                    onChange={(e) =>
                      setNoteComposer((prev) => ({ ...prev, topicName: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:border-[#005F69] focus:outline-none"
                  >
                    <option value="Chung">{tr('Chung', 'General')}</option>
                    {allSectionNames.map((sec) => (
                      <option key={sec.name} value={sec.name}>
                        {sec.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <div className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {tr('Nội dung ghi chú', 'Note content')}
                </div>
                <RichTextEditor
                  value={noteComposer.content}
                  onChange={(html) => setNoteComposer((prev) => ({ ...prev, content: html }))}
                  resetToken={noteComposer.resetNonce}
                  placeholder={tr(
                    'Soạn ghi chú, công thức, danh sách ôn tập, trích dẫn hoặc chèn liên kết...',
                    'Write notes, formulas, study checklist, quotes, or insert links...'
                  )}
                />
              </div>

              <div>
                <label htmlFor="lms-note-warning" className="block font-semibold text-[#DC2626] dark:text-red-400 mb-1">
                  {tr('Dòng lưu ý nổi bật chữ đỏ', 'Highlighted red warning line')}
                </label>
                <input
                  id="lms-note-warning"
                  name="noteHighlightWarning"
                  type="text"
                  autoComplete="off"
                  value={noteComposer.highlightWarning}
                  onChange={(e) =>
                    setNoteComposer((prev) => ({ ...prev, highlightWarning: e.target.value }))
                  }
                  placeholder={tr(
                    'VD: Deadline nộp bài tập nhóm trước 23:59 thứ Sáu...',
                    'e.g. Group assignment deadline before 23:59 Friday...'
                  )}
                  className="w-full px-3 py-2 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:border-[#005F69] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label htmlFor="lms-note-pin" className="inline-flex items-center gap-2 text-xs font-semibold text-[#333333] dark:text-slate-200 cursor-pointer">
                  <input
                    id="lms-note-pin"
                    name="noteIsPinned"
                    type="checkbox"
                    checked={noteComposer.isPinned}
                    onChange={(e) =>
                      setNoteComposer((prev) => ({ ...prev, isPinned: e.target.checked }))
                    }
                    className="accent-[#0075FF] cursor-pointer"
                  />
                  <Pin className="w-3.5 h-3.5 text-[#F26522]" />
                  <span>{tr('Ghim ghi chú này lên đầu mục', 'Pin this note to section top')}</span>
                </label>

                <div className="flex items-center gap-2 ml-auto">
                  <button
                    type="button"
                    onClick={() => setNoteComposer((prev) => ({ ...prev, open: false, editing: null }))}
                    className="px-3 py-1.5 rounded-[1.5px] bg-[#C9302C] hover:bg-[#AC2925] text-white transition-colors font-semibold cursor-pointer"
                  >
                    {tr('Hủy', 'Cancel')}
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] transition-colors text-white font-bold cursor-pointer"
                  >
                    {noteComposer.editing
                      ? tr('Lưu cập nhật ghi chú', 'Save note updates')
                      : tr('Đăng ghi chú lên khóa học', 'Post note to course')}
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}

        {/* Course Sections Content */}
        <div className="px-2 sm:px-3 py-2.5 space-y-4">
          {/* SECTION: CHUNG */}
          <section
            ref={(el) => {
              sectionRefs.current['Chung'] = el;
            }}
            className="scroll-mt-16 space-y-2.5"
          >
            {/* Thông tin giảng viên */}
            <div className="pl-0 sm:pl-1 space-y-1 text-[12px] text-[#333333] dark:text-slate-200 leading-[1.45]">
              <div className="font-bold">{tr('Thông tin giảng viên:', 'Lecturer information:')}</div>
              {lecturer ? (
                <div className="space-y-0.5">
                  <div>{lecturer.Full_Name}</div>
                  {lecturer.Email && (
                    <div className="flex items-center gap-1.5 text-[#555555] dark:text-slate-300">
                      <Mail className="w-3 h-3 text-[#D9530F] shrink-0" />
                      <span>:</span>
                      <a href={`mailto:${lecturer.Email}`} className="hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer">
                        {lecturer.Email}
                      </a>
                    </div>
                  )}
                  {lecturer.Department && (
                    <div className="text-[11px] text-[#666666] dark:text-slate-400">
                      {lecturer.Department}
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-[11.5px] text-[#777777] dark:text-slate-400">
                  {tr('Chưa gắn giảng viên.', 'No lecturer assigned.')}{' '}
                  <button
                    type="button"
                    onClick={() => onEditCourseMeta(course)}
                    className="text-[#D9530F] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors font-semibold cursor-pointer"
                  >
                    {tr('Chọn giảng viên', 'Select lecturer')}
                  </button>
                </div>
              )}

              <div className="pt-0.5">
                <DoneToggleButton
                  done={announcementDone}
                  onClick={() => setAnnouncementDone((v) => !v)}
                />
              </div>
            </div>

            {courseUrl && (
              <div className="pt-0.5">
                <div className="flex items-center gap-2">
                  <div className="shrink-0">
                    <MoodleActivityIcon type="link" className="w-[19px] h-[19px]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <a
                      href={courseUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[12.5px] sm:text-[13px] font-medium text-[#333333] dark:text-slate-100 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>
                        {tr(
                          'Thư mục tài liệu môn học (Google Drive / Link ngoài)',
                          'Course material folder (Google Drive / External link)'
                        )}
                      </span>
                      <ExternalLink className="w-3 h-3 text-[#888888]" />
                    </a>
                  </div>
                </div>
              </div>
            )}

            {/* Items in "Chung" */}
            <div className="space-y-1">
              {chungEntries.map((entry) => renderSectionActivity(entry))}
            </div>
          </section>

          {/* TOPIC SECTIONS */}
          {allSectionNames.map(({ name, topic }) => {
            const secEntries = getOrderedSectionActivities(name);

            return (
              <section
                key={name}
                ref={(el) => {
                  sectionRefs.current[name] = el;
                }}
                className="scroll-mt-16 space-y-2"
              >
                <div className="bg-[#F2F2F2] dark:bg-slate-800 border-l-[3px] border-[#F26522] px-3 py-1.5 flex items-center justify-between gap-2 rounded-[1.5px]">
                  <h2 className="text-[14px] sm:text-[14.5px] font-bold text-[#333333] dark:text-slate-100">
                    {name}
                  </h2>

                  <FloatingMenu
                    title={tr('Tùy chọn chủ đề', 'Topic options')}
                    ariaLabel={tr('Tùy chọn chủ đề', 'Topic options')}
                    menuWidthClass="w-48"
                    buttonClassName="p-1 rounded-[1.5px] text-[#666666] dark:text-slate-300 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer"
                  >
                    {(close) => (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            close();
                            openNoteComposer(name);
                          }}
                          className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#2563EB]" />
                          <span>{tr('Thêm ghi chú', 'Add note')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            close();
                            openAddMaterial(name);
                          }}
                          className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#F26522]" />
                          <span>{tr('Thêm tài liệu', 'Add material')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            close();
                            onCreateQuizForCourse(course.Course_ID, name);
                          }}
                          className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#7AB800]" />
                          <span>{tr('Tạo Quiz', 'Create Quiz')}</span>
                        </button>
                        {topic && (
                          <>
                            <div className="my-1 border-t border-[#EAEAEA] dark:border-slate-800" />
                            <button
                              type="button"
                              onClick={() => {
                                close();
                                setTopicModal({ open: true, editing: topic, title: topic.Title });
                              }}
                              className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5 text-[#666666]" />
                              <span>{tr('Đổi tên chủ đề', 'Rename topic')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                close();
                                onDeleteTopic(topic.Topic_ID);
                              }}
                              className="w-full text-left px-3 py-1.5 text-ueh-danger flex items-center gap-2 hover:text-[#B91C1C] dark:hover:text-red-300 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>{tr('Xóa chủ đề', 'Delete topic')}</span>
                            </button>
                          </>
                        )}
                      </>
                    )}
                  </FloatingMenu>
                </div>

                {secEntries.length === 0 ? (
                  <div className="px-2 py-2 text-[11.5px] text-[#888888] dark:text-slate-500 italic">
                    {tr(
                      'Chưa có tài liệu hoặc hoạt động nào trong chủ đề này.',
                      'No materials or activities in this topic yet.'
                    )}{' '}
                    <button
                      type="button"
                      onClick={() => openAddMaterial(name)}
                      className="text-[#005F69] dark:text-teal-400 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors not-italic font-semibold cursor-pointer"
                    >
                      {tr('+ Thêm tài liệu ngay', '+ Add material now')}
                    </button>
                  </div>
                ) : (
                  <div className="px-1 sm:px-1.5 space-y-1">
                    {secEntries.map((entry) => renderSectionActivity(entry))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      </div>

      {/* RIGHT 3 COLS: UEH LMS ĐIỀU HƯỚNG TREE */}
      <MoodleNavigationBlock
        courses={data.courses}
        quizzes={data.quizzes || []}
        courseTopics={data.courseTopics || []}
        courseMaterials={data.courseMaterials || []}
        activeCourseId={course.Course_ID}
        activeCourseSubView="lms"
        activeCourseSection={activeSection}
        onGoDashboard={onGoDashboard}
        onOpenCourses={onOpenCourses}
        onOpenCourse={onOpenCourse}
        onOpenCourseGrades={(cid) => onOpenGrades(cid)}
        onSelectCourseSection={(cid, secName) => {
          if (cid === course.Course_ID) {
            scrollToSection(secName);
          } else {
            onOpenCourse(cid);
          }
        }}
        onSelectQuiz={onOpenQuiz}
        onOpenSchedule={onOpenSchedule}
        onOpenMaterials={onOpenMaterialsCenter}
        onOpenLecturers={onOpenLecturers}
        onOpenFriends={onOpenFriends}
        onOpenSettings={onOpenSettings}
      />

      {/* ADD / EDIT TOPIC MODAL */}
      {topicModal.open && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setTopicModal({ open: false, editing: null, title: '' })}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitTopic}
            className="bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-700 rounded-[1.5px] w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="px-5 py-3 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#DCDCDC] dark:border-slate-700 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#333333] dark:text-white">
                {topicModal.editing
                  ? tr('Đổi tên chủ đề', 'Rename topic')
                  : tr('Thêm chủ đề mới', 'Add new topic')}
              </h3>
              <button
                type="button"
                onClick={() => setTopicModal({ open: false, editing: null, title: '' })}
                className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                aria-label={tr('Đóng', 'Close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label htmlFor="lms-topic-title" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {tr('Tên chủ đề / Chương học', 'Topic / Chapter name')}{' '}
                  <span className="text-ueh-danger dark:text-red-400">*</span>
                </label>
                <input
                  id="lms-topic-title"
                  name="topicTitle"
                  type="text"
                  required
                  autoFocus
                  autoComplete="off"
                  placeholder={tr('VD: Chủ đề 3 - SQL Nâng cao', 'e.g. Topic 3 - Advanced SQL')}
                  value={topicModal.title}
                  onChange={(e) => setTopicModal((prev) => ({ ...prev, title: e.target.value }))}
                  className="w-full px-3 py-2 rounded-[1.5px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm focus:border-ueh-teal focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setTopicModal({ open: false, editing: null, title: '' })}
                  className="px-3 py-1.5 rounded-[1.5px] bg-[#C9302C] hover:bg-[#AC2925] text-white transition-colors text-xs font-semibold cursor-pointer"
                >
                  {tr('Hủy', 'Cancel')}
                </button>
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] transition-colors text-white text-xs font-bold cursor-pointer"
                >
                  {topicModal.editing
                    ? tr('Lưu thay đổi', 'Save changes')
                    : tr('Thêm chủ đề', 'Add topic')}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ADD / EDIT MATERIAL MODAL */}
      {materialModal.open && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setMaterialModal((prev) => ({ ...prev, open: false }))}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitMaterial}
            className="bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-700 rounded-[1.5px] w-full max-w-xl shadow-xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="px-5 py-3 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#DCDCDC] dark:border-slate-700 flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold text-[#333333] dark:text-white">
                {materialModal.editing
                  ? tr('Chỉnh sửa tài liệu / thông báo', 'Edit material / note')
                  : tr('Thêm tài liệu học tập mới', 'Add new learning material')}
              </h3>
              <button
                type="button"
                onClick={() => setMaterialModal((prev) => ({ ...prev, open: false }))}
                className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                aria-label={tr('Đóng', 'Close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 overflow-y-auto text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="lms-mat-topic" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {tr('Chủ đề / Mục hiển thị', 'Topic / Section')}
                  </label>
                  <select
                    id="lms-mat-topic"
                    name="materialTopicName"
                    value={materialModal.topicName}
                    onChange={(e) =>
                      setMaterialModal((prev) => ({ ...prev, topicName: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-[1.5px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:border-ueh-teal focus:outline-none"
                  >
                    <option value="Chung">{tr('Chung', 'General')}</option>
                    {allSectionNames.map((sec) => (
                      <option key={sec.name} value={sec.name}>
                        {sec.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="lms-mat-type" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {tr('Loại tài liệu / Biểu tượng', 'Material type / Icon')}
                  </label>
                  <select
                    id="lms-mat-type"
                    name="materialType"
                    value={materialModal.materialType}
                    onChange={(e) =>
                      setMaterialModal((prev) => ({
                        ...prev,
                        materialType: e.target.value as CourseMaterialType,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-[1.5px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:border-ueh-teal focus:outline-none"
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
                <label htmlFor="lms-mat-title" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {tr('Tên hiển thị', 'Display title')}{' '}
                  {materialModal.materialType === 'link' ? (
                    <span className="text-ueh-danger dark:text-red-400">*</span>
                  ) : (
                    <span className="font-normal text-slate-500 dark:text-slate-400">
                      {tr(
                        '(không bắt buộc — tự lấy tên tệp bỏ đuôi)',
                        '(optional — defaults to filename without extension)'
                      )}
                    </span>
                  )}
                </label>
                <input
                  id="lms-mat-title"
                  name="materialTitle"
                  type="text"
                  autoComplete="off"
                  required={materialModal.materialType === 'link'}
                  placeholder={
                    materialModal.materialType === 'link'
                      ? tr('VD: Slide bài giảng trên Google Drive', 'e.g. Lecture slides on Google Drive')
                      : tr(
                          'Không bắt buộc (hệ thống tự lấy tên tệp bỏ đuôi)',
                          'Optional (defaults to filename without extension)'
                        )
                  }
                  value={materialModal.title}
                  onChange={(e) =>
                    setMaterialModal((prev) => ({ ...prev, title: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-[1.5px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:border-ueh-teal focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="lms-mat-url" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {tr(
                    'Đường dẫn liên kết URL (Google Drive, OneDrive, Web...)',
                    'External URL (Google Drive, OneDrive, Web...)'
                  )}
                </label>
                <input
                  id="lms-mat-url"
                  name="materialUrl"
                  type="text"
                  autoComplete="url"
                  placeholder="https://..."
                  value={materialModal.url}
                  onChange={(e) =>
                    setMaterialModal((prev) => ({ ...prev, url: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-[1.5px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:border-ueh-teal focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="lms-mat-embed" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {tr(
                    'Nhúng trực tiếp (Embed URL hoặc mã <iframe>)',
                    'Direct embed (Embed URL or <iframe> tag)'
                  )}
                </label>
                <input
                  id="lms-mat-embed"
                  name="materialEmbedUrl"
                  type="text"
                  autoComplete="off"
                  placeholder={tr(
                    "Dán link Google Drive / Docs / Slides / YouTube hoặc thẻ <iframe src='...'>",
                    "Paste Google Drive / Docs / Slides / YouTube URL or <iframe src='...'>"
                  )}
                  value={materialModal.embedUrl}
                  onChange={(e) =>
                    setMaterialModal((prev) => ({ ...prev, embedUrl: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-[1.5px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:border-ueh-teal focus:outline-none"
                />
              </div>

              {materialModal.materialType === 'folder' ? (
                <div className="p-3 bg-[#F8FAFA] dark:bg-slate-800/50 border border-[#DCEAEA] dark:border-slate-700 space-y-2.5 rounded-[1.5px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#005F69] dark:text-teal-300 flex items-center gap-1.5">
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>
                        {tr(
                          `Tài liệu bên trong thư mục (${materialModal.folderItems.length})`,
                          `Items inside folder (${materialModal.folderItems.length})`
                        )}
                      </span>
                    </span>
                    <label htmlFor="lms-mat-folder-files" className="px-2.5 py-1 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] text-white text-[11.5px] font-semibold cursor-pointer">
                      <span>{tr('Thêm nhiều tệp', 'Add multiple files')}</span>
                      <input
                        id="lms-mat-folder-files"
                        name="folderFiles"
                        type="file"
                        multiple
                        accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.txt,.png,.jpg,.jpeg"
                        onChange={handleFolderFilesUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
                    <input
                      id="lms-mat-folder-title"
                      name="folderLinkTitle"
                      aria-label={tr('Tên mục trong thư mục', 'Folder item title')}
                      type="text"
                      autoComplete="off"
                      placeholder={tr('Tên mục, VD: Slide chương 1', 'Item title, e.g. Chapter 1 slides')}
                      value={materialModal.folderLinkTitle}
                      onChange={(e) =>
                        setMaterialModal((prev) => ({ ...prev, folderLinkTitle: e.target.value }))
                      }
                      className="sm:col-span-4 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs rounded-[1.5px]"
                    />
                    <input
                      id="lms-mat-folder-url"
                      name="folderLinkUrl"
                      aria-label={tr('URL hoặc mã nhúng trong thư mục', 'Folder item URL or embed')}
                      type="text"
                      autoComplete="off"
                      placeholder={tr('URL hoặc mã <iframe> nhúng...', 'URL or <iframe> embed code...')}
                      value={materialModal.folderLinkUrl || materialModal.folderEmbedUrl}
                      onChange={(e) => {
                        const val = e.target.value;
                        const isIframe = /<iframe/i.test(val);
                        setMaterialModal((prev) => ({
                          ...prev,
                          folderLinkUrl: isIframe ? '' : val,
                          folderEmbedUrl: isIframe ? val : '',
                        }));
                      }}
                      className="sm:col-span-6 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs rounded-[1.5px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const rawVal = (materialModal.folderEmbedUrl || materialModal.folderLinkUrl).trim();
                        if (!rawVal) return;
                        const isEmbed = Boolean(materialModal.folderEmbedUrl) || /youtube|youtu\.be|drive\.google\.com\/file/i.test(rawVal);
                        const safe = extractSafeEmbedUrl(rawVal);
                        const newItem: CourseFolderItem = {
                          id: uid('FLD'),
                          title: materialModal.folderLinkTitle.trim() || tr('Tài liệu liên kết', 'Linked material'),
                          itemType: isEmbed && safe ? 'embed' : 'link',
                          url: isEmbed ? undefined : normalizeResourceUrl(rawVal) || rawVal,
                          embedUrl: isEmbed ? safe || rawVal : undefined,
                          addedAt: new Date().toISOString(),
                        };
                        setMaterialModal((prev) => ({
                          ...prev,
                          folderItems: [...prev.folderItems, newItem],
                          folderLinkTitle: '',
                          folderLinkUrl: '',
                          folderEmbedUrl: '',
                        }));
                      }}
                      className="sm:col-span-2 px-2.5 py-1 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] text-white text-[11.5px] font-semibold cursor-pointer text-center"
                    >
                      {tr('Thêm', 'Add')}
                    </button>
                  </div>

                  {materialModal.folderItems.length > 0 && (
                    <div className="divide-y divide-[#EAEAEA] dark:divide-slate-700 border border-[#DCDCDC] dark:border-slate-700 bg-white dark:bg-slate-900 max-h-40 overflow-y-auto rounded-[1.5px]">
                      {materialModal.folderItems.map((it) => (
                        <div key={it.id} className="px-2.5 py-1.5 flex items-center justify-between gap-2">
                          <span className="truncate text-[#333333] dark:text-slate-200">
                            {it.title}{' '}
                            <span className="text-[#777777] text-[11px]">
                              ({it.itemType === 'file' ? it.fileName : it.itemType === 'embed' ? tr('Nhúng', 'Embed') : tr('Link', 'Link')})
                            </span>
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              setMaterialModal((prev) => ({
                                ...prev,
                                folderItems: prev.folderItems.filter((x) => x.id !== it.id),
                              }))
                            }
                            className="text-ueh-danger hover:underline text-[11px] font-semibold cursor-pointer shrink-0"
                          >
                            {tr('Gỡ', 'Remove')}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {materialModal.fileError && (
                    <div className="mt-1 text-ueh-danger font-semibold">{materialModal.fileError}</div>
                  )}
                </div>
              ) : (
                <div>
                  <div className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {tr(
                      'Hoặc tải tệp từ máy tính · tối đa 100MB',
                      'Or upload file from computer · max 100MB'
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor="lms-mat-single-file" className="px-2.5 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-[#F7F7F7] dark:bg-slate-800 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer text-[11.5px] font-semibold text-slate-700 dark:text-slate-200">
                      <span>{tr('Chọn tệp PDF / Word / Excel / PPT', 'Choose PDF / Word / Excel / PPT')}</span>
                      <input
                        id="lms-mat-single-file"
                        name="materialFile"
                        type="file"
                        accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.txt,.png,.jpg,.jpeg"
                        onChange={handleFileUpload}
                        className="hidden"
                      />
                    </label>
                    {materialModal.fileName && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#EDF6F5] dark:bg-teal-950/60 border border-[#BCE0DC] dark:border-teal-800 text-[#005F69] dark:text-teal-300 rounded-[1.5px]">
                        <span className="truncate max-w-[200px]">{materialModal.fileName}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setMaterialModal((prev) => ({
                              ...prev,
                              fileName: '',
                              fileDataUrl: '',
                              fileSizeBytes: 0,
                            }))
                          }
                          className="text-slate-500 hover:text-ueh-danger transition-colors cursor-pointer"
                          title={tr('Gỡ tệp', 'Remove file')}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    )}
                  </div>
                  {materialModal.fileError && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-ueh-danger font-semibold">
                      <span>{materialModal.fileError}</span>
                      {isSupabaseConfigured && (
                        <button
                          type="button"
                          onClick={() => void signInWithGoogleOAuth({ forceConsent: true })}
                          className="px-2 py-0.5 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] text-white text-[11px] font-semibold cursor-pointer"
                        >
                          {tr('Kết nối Google Drive', 'Connect Google Drive')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div>
                <div className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {tr(
                    'Nội dung mô tả / Ghi chú kèm theo',
                    'Description / Attached note'
                  )}
                </div>
                <RichTextEditor
                  value={materialModal.content}
                  onChange={(html) =>
                    setMaterialModal((prev) => ({ ...prev, content: html }))
                  }
                  resetToken={materialModal.editing?.Material_ID || (materialModal.open ? 'new-mat' : 'closed')}
                  minHeightClass="min-h-[140px]"
                  placeholder={tr(
                    'Nhập hướng dẫn học tập, đường link phần mềm hoặc ghi chú...',
                    'Enter study guide, software links, or notes...'
                  )}
                />
              </div>

              <div>
                <label htmlFor="lms-mat-warning" className="block font-semibold text-[#DC2626] dark:text-red-400 mb-1">
                  {tr(
                    'Dòng lưu ý / Quy định nổi bật chữ đỏ',
                    'Highlighted red notice / rule line'
                  )}
                </label>
                <input
                  id="lms-mat-warning"
                  name="materialHighlightWarning"
                  type="text"
                  autoComplete="off"
                  placeholder={tr(
                    'VD: Sử dụng AI trong quá trình kiểm tra là hành vi gian lận -> bài làm 0 điểm',
                    'e.g. Using AI during exams is strictly prohibited -> 0 points'
                  )}
                  value={materialModal.highlightWarning}
                  onChange={(e) =>
                    setMaterialModal((prev) => ({ ...prev, highlightWarning: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-[1.5px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:border-ueh-teal focus:outline-none"
                />
              </div>

              <label htmlFor="lms-mat-pin" className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer pt-1">
                <input
                  id="lms-mat-pin"
                  name="materialIsPinned"
                  type="checkbox"
                  checked={materialModal.isPinned}
                  onChange={(e) =>
                    setMaterialModal((prev) => ({ ...prev, isPinned: e.target.checked }))
                  }
                  className="accent-[#0075FF] cursor-pointer"
                />
                <Pin className="w-3.5 h-3.5 text-[#F26522]" />
                <span>{tr('Ghim tài liệu / ghi chú này lên đầu mục', 'Pin this material / note to section top')}</span>
              </label>
            </div>

            <div className="px-5 py-2.5 bg-[#F7F7F7] dark:bg-slate-800/60 border-t border-[#E5E5E5] dark:border-slate-800 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setMaterialModal((prev) => ({ ...prev, open: false }))}
                className="px-3 py-1.5 rounded-[1.5px] bg-[#C9302C] hover:bg-[#AC2925] text-white transition-colors text-xs font-semibold cursor-pointer"
              >
                {tr('Hủy', 'Cancel')}
              </button>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] transition-colors text-white text-xs font-bold cursor-pointer"
              >
                {materialModal.editing
                  ? tr('Lưu cập nhật', 'Save changes')
                  : tr('Thêm tài liệu', 'Add material')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ZOOM IMAGE LIGHTBOX */}
      {zoomedImageUrl && (
        <div
          className="fixed inset-0 z-[75] bg-black/75 flex items-center justify-center p-4"
          onClick={() => setZoomedImageUrl(null)}
        >
          <div
            className="max-w-5xl max-h-[90vh] bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-700 rounded-[1.5px] shadow-2xl overflow-hidden flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-2.5 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#DCDCDC] dark:border-slate-700 flex items-center justify-between gap-2 shrink-0">
              <span className="text-xs font-bold text-[#333333] dark:text-white truncate">
                {tr('Xem ảnh minh họa', 'View illustration image')}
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
            <div className="p-2 overflow-auto">
              <img
                src={zoomedImageUrl}
                alt={tr('Ảnh minh họa ghi chú', 'Note illustration image')}
                className="max-w-full max-h-[82vh] object-contain mx-auto"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
