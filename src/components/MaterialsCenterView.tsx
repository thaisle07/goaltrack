import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Eye,
  FileText,
  Filter,
  Pencil,
  Pin,
  PinOff,
  Search,
  Share2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  Course,
  CourseFolderItem,
  CourseMaterial,
  CourseMaterialType,
  PortalData,
} from '../types/academic';
import { formatDateTimeVN } from '../utils/quizParser';
import { formatCourseDisplayName, normalizeResourceUrl, uid } from '../utils/uehGrading';
import {
  detectMaterialTypeFromFileName,
  downloadFolderItem,
  downloadMaterialAsset,
  estimateDataUrlBytes,
  extractSafeEmbedUrl,
  formatBytes,
  getCachedResolvedFileUrl,
  getMaterialTypeLabel,
  GoogleDriveAuthError,
  isPreviewableImage,
  isPreviewablePdf,
  MAX_MATERIAL_FILE_BYTES,
  resolveMaterialFileUrl,
  stripFileExtension,
  uploadMaterialAsset,
} from '../utils/materialHelpers';
import { hasActiveGoogleDriveSession } from '../lib/googleDrive';
import { isSupabaseConfigured, signInWithGoogleOAuth } from '../lib/supabaseClient';
import { MoodleActivityIcon, MoodleBlockHeader, MoodleDropdown, MoodleNavigationBlock } from './MoodleBlocks';
import { MoodleFolderBlockIcon } from './MoodleIcons';
import { FloatingMenu } from './FloatingMenu';
import { hasRichContent, isRichHtmlContent, renderRichNoteHtml, RichTextEditor, sanitizeRichHtml } from './RichTextEditor';
import { useAppLanguage } from '../utils/i18n';

interface MaterialsCenterViewProps {
  data: PortalData;
  onGoDashboard: () => void;
  onOpenCourses: () => void;
  onOpenCourse: (courseId: string) => void;
  onOpenCourseGrades: (courseId: string) => void;
  onOpenCourseSection: (courseId: string, sectionName: string) => void;
  onOpenQuiz: (quizId: string) => void;
  onOpenSchedule: () => void;
  onOpenLecturers: () => void;
  onOpenFriends: () => void;
  onOpenSettings: () => void;
  onAddCourse: () => void;
  onSaveMaterial: (
    payload: Omit<CourseMaterial, 'Material_ID' | 'Created_At'>,
    existingMaterialId?: string
  ) => void;
  onToggleMaterialDone: (materialId: string) => void;
  onToggleMaterialPin: (materialId: string) => void;
  onDeleteMaterial: (materialId: string) => void;
  onDeleteMaterialsBulk: (materialIds: string[]) => void;
  onShareMaterial: (material: CourseMaterial, course?: Course) => void;
}

type UploadSourceMode = 'file' | 'link' | 'embed' | 'folder';
type TypeFilterMode = 'ALL' | 'files' | 'link' | 'embed' | 'folder' | 'note';

interface StagedFileItem {
  id: string;
  fileName: string;
  title: string;
  dataUrl: string;
  url?: string;
  embedUrl?: string;
  driveFileId?: string;
  driveWebViewLink?: string;
  sizeBytes: number;
  materialType: CourseMaterialType;
}

export function MaterialsCenterView({
  data,
  onGoDashboard,
  onOpenCourses,
  onOpenCourse,
  onOpenCourseGrades,
  onOpenCourseSection,
  onOpenQuiz,
  onOpenSchedule,
  onOpenLecturers,
  onOpenFriends,
  onOpenSettings,
  onAddCourse,
  onSaveMaterial,
  onToggleMaterialDone,
  onToggleMaterialPin,
  onDeleteMaterial,
  onDeleteMaterialsBulk,
  onShareMaterial,
}: MaterialsCenterViewProps) {
  const { lang, tr } = useAppLanguage();
  const materials = data.courseMaterials || [];
  const courses = data.courses || [];

  const [searchQuery, setSearchQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<TypeFilterMode>('ALL');
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [dragOverZone, setDragOverZone] = useState(false);

  // Preview Modal State
  const [previewMat, setPreviewMat] = useState<CourseMaterial | null>(null);
  const [previewFolderItem, setPreviewFolderItem] = useState<CourseFolderItem | null>(null);
  const [resolvedPreviewFileUrl, setResolvedPreviewFileUrl] = useState<string>('');
  const [resolvedFolderFileUrl, setResolvedFolderFileUrl] = useState<string>('');

  // Unified Upload / Link / Embed / Folder Composer Modal
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingMat, setEditingMat] = useState<CourseMaterial | null>(null);
  const [sourceMode, setSourceMode] = useState<UploadSourceMode>('file');
  const [targetCourseId, setTargetCourseId] = useState<string>(courses[0]?.Course_ID || '');
  const [targetTopicName, setTargetTopicName] = useState<string>('Chung');
  const [title, setTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [embedRaw, setEmbedRaw] = useState('');
  const [noteHtml, setNoteHtml] = useState('');
  const [highlightWarning, setHighlightWarning] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [stagedFiles, setStagedFiles] = useState<StagedFileItem[]>([]);
  const [folderItems, setFolderItems] = useState<CourseFolderItem[]>([]);
  const [folderSubTitle, setFolderSubTitle] = useState('');
  const [folderSubUrl, setFolderSubUrl] = useState('');
  const [composerError, setComposerError] = useState('');
  const [needsDriveReconnect, setNeedsDriveReconnect] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!previewMat?.File_Data_Url) {
      setResolvedPreviewFileUrl('');
      return;
    }
    const cached = getCachedResolvedFileUrl(previewMat.File_Data_Url);
    if (cached) {
      setResolvedPreviewFileUrl(cached);
      return;
    }
    resolveMaterialFileUrl(previewMat.File_Data_Url).then((url) => {
      if (!cancelled) setResolvedPreviewFileUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [previewMat?.Material_ID, previewMat?.File_Data_Url]);

  useEffect(() => {
    let cancelled = false;
    if (!previewFolderItem?.fileDataUrl) {
      setResolvedFolderFileUrl('');
      return;
    }
    const cached = getCachedResolvedFileUrl(previewFolderItem.fileDataUrl);
    if (cached) {
      setResolvedFolderFileUrl(cached);
      return;
    }
    resolveMaterialFileUrl(previewFolderItem.fileDataUrl).then((url) => {
      if (!cancelled) setResolvedFolderFileUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [previewFolderItem?.id, previewFolderItem?.fileDataUrl]);

  const courseMap = useMemo(() => {
    const m = new Map<string, Course>();
    courses.forEach((c) => m.set(c.Course_ID, c));
    return m;
  }, [courses]);

  const availableTopicsForSelectedCourse = useMemo(() => {
    if (!targetCourseId) return ['Chung'];
    const names = new Set<string>(['Chung']);
    (data.courseTopics || [])
      .filter((t) => t.Course_ID === targetCourseId)
      .sort((a, b) => a.Order_Index - b.Order_Index)
      .forEach((t) => {
        if (t.Title.trim()) names.add(t.Title.trim());
      });
    materials
      .filter((m) => m.Course_ID === targetCourseId)
      .forEach((m) => {
        if (m.Topic_Name?.trim()) names.add(m.Topic_Name.trim());
      });
    return Array.from(names);
  }, [data.courseTopics, materials, targetCourseId]);

  const stats = useMemo(() => {
    let fileCount = 0;
    let linkEmbedCount = 0;
    let folderCount = 0;
    materials.forEach((m) => {
      if (m.File_Data_Url) fileCount += 1;
      if (m.Url || m.Embed_Url) linkEmbedCount += 1;
      if (m.Material_Type === 'folder') folderCount += 1;
    });
    return {
      total: materials.length,
      fileCount,
      linkEmbedCount,
      folderCount,
    };
  }, [materials]);

  const filteredMaterials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...materials]
      .filter((m) => {
        if (courseFilter !== 'ALL' && m.Course_ID !== courseFilter) return false;
        if (pinnedOnly && !m.Is_Pinned) return false;
        if (typeFilter === 'files') {
          if (!m.File_Data_Url && !['pdf', 'word', 'excel', 'ppt'].includes(m.Material_Type)) return false;
        } else if (typeFilter === 'link') {
          if (m.Material_Type !== 'link' && !m.Url) return false;
        } else if (typeFilter === 'embed') {
          if (!m.Embed_Url) return false;
        } else if (typeFilter === 'folder') {
          if (m.Material_Type !== 'folder') return false;
        } else if (typeFilter === 'note') {
          if (m.Material_Type !== 'note' && m.Material_Type !== 'announcement') return false;
        }
        if (!q) return true;
        const c = courseMap.get(m.Course_ID);
        const courseText = c ? `${c.Course_Code} ${c.Course_Name}` : '';
        const folderText = (m.Folder_Items || [])
          .map((it) => `${it.title} ${it.fileName || ''} ${it.url || ''}`)
          .join(' ');
        const haystack = `${m.Title} ${m.Topic_Name} ${m.File_Name || ''} ${m.Url || ''} ${
          m.Embed_Url || ''
        } ${courseText} ${folderText}`.toLowerCase();
        return haystack.includes(q);
      })
      .sort((a, b) => {
        if (Boolean(a.Is_Pinned) !== Boolean(b.Is_Pinned)) return a.Is_Pinned ? -1 : 1;
        return (b.Created_At || '').localeCompare(a.Created_At || '');
      });
  }, [materials, courseFilter, pinnedOnly, typeFilter, searchQuery, courseMap]);

  const allFilteredSelected =
    filteredMaterials.length > 0 && filteredMaterials.every((m) => selectedIds.includes(m.Material_ID));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredMaterials.map((m) => m.Material_ID));
    }
  };

  const toggleRowSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const openComposer = (mode: UploadSourceMode, matToEdit: CourseMaterial | null = null) => {
    setComposerError('');
    setNeedsDriveReconnect(false);
    setEditingMat(matToEdit);

    if (matToEdit) {
      const inferredMode: UploadSourceMode =
        matToEdit.Material_Type === 'folder'
          ? 'folder'
          : matToEdit.Embed_Url && !matToEdit.File_Data_Url && !matToEdit.Drive_File_Id
          ? 'embed'
          : matToEdit.Material_Type === 'link' || (matToEdit.Url && !matToEdit.File_Data_Url && !matToEdit.Drive_File_Id)
          ? 'link'
          : 'file';
      setSourceMode(inferredMode);
      setTargetCourseId(matToEdit.Course_ID || courses[0]?.Course_ID || '');
      setTargetTopicName(matToEdit.Topic_Name || 'Chung');
      setTitle(matToEdit.Title);
      setLinkUrl(matToEdit.Url || '');
      setEmbedRaw(matToEdit.Embed_Url || '');
      setNoteHtml(matToEdit.Content || '');
      setHighlightWarning(matToEdit.Highlight_Warning || '');
      setIsPinned(Boolean(matToEdit.Is_Pinned));
      setStagedFiles(
        matToEdit.File_Data_Url || matToEdit.Drive_File_Id
          ? [
              {
                id: uid('STG'),
                fileName: matToEdit.File_Name || matToEdit.Title,
                title: matToEdit.Title,
                dataUrl: matToEdit.File_Data_Url || '',
                url: matToEdit.Url,
                embedUrl: matToEdit.Embed_Url,
                driveFileId: matToEdit.Drive_File_Id,
                driveWebViewLink: matToEdit.Drive_Web_View_Link,
                sizeBytes:
                  matToEdit.File_Size_Bytes || estimateDataUrlBytes(matToEdit.File_Data_Url),
                materialType: matToEdit.Material_Type,
              },
            ]
          : []
      );
      setFolderItems(matToEdit.Folder_Items ? [...matToEdit.Folder_Items] : []);
    } else {
      setSourceMode(mode);
      setTargetCourseId(courseFilter !== 'ALL' ? courseFilter : courses[0]?.Course_ID || '');
      setTargetTopicName('Chung');
      setTitle('');
      setLinkUrl('');
      setEmbedRaw('');
      setNoteHtml('');
      setHighlightWarning('');
      setIsPinned(false);
      setStagedFiles([]);
      setFolderItems([]);
    }
    setFolderSubTitle('');
    setFolderSubUrl('');
    setComposerOpen(true);
  };

  const ingestFiles = async (fileList: FileList | File[], intoFolder: boolean) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;
    setComposerError('');
    setNeedsDriveReconnect(false);
    setUploadingFiles(true);

    try {
      const nextFiles: StagedFileItem[] = [];
      const nextFolderItems: CourseFolderItem[] = [];

      for (const file of files) {
        if (file.size > MAX_MATERIAL_FILE_BYTES) {
          setComposerError(
            tr(
              `Tệp "${file.name}" vượt quá giới hạn 100MB nên không thể tải lên.`,
              `File "${file.name}" exceeds the 100MB limit and cannot be uploaded.`
            )
          );
          continue;
        }
        try {
          const uploaded = await uploadMaterialAsset(file);
          if (intoFolder) {
            nextFolderItems.push({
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
          } else {
            nextFiles.push({
              id: uid('STG'),
              fileName: uploaded.fileName,
              title: stripFileExtension(file.name),
              dataUrl: uploaded.fileDataUrl || '',
              url: uploaded.url,
              embedUrl: uploaded.embedUrl,
              driveFileId: uploaded.driveFileId,
              driveWebViewLink: uploaded.driveWebViewLink,
              sizeBytes: uploaded.sizeBytes,
              materialType: uploaded.materialType,
            });
          }
        } catch (err) {
          if (err instanceof GoogleDriveAuthError) {
            setNeedsDriveReconnect(true);
            setComposerError(err.message);
            break;
          }
          setComposerError(
            err instanceof Error
              ? err.message
              : tr('Không thể tải tệp lên. Vui lòng thử lại.', 'Unable to upload file. Please try again.')
          );
        }
      }

      if (intoFolder && nextFolderItems.length > 0) {
        setFolderItems((prev) => [...prev, ...nextFolderItems]);
      } else if (nextFiles.length > 0) {
        if (editingMat) {
          setStagedFiles([nextFiles[0]]);
          if (!title.trim()) setTitle(nextFiles[0].title);
        } else {
          setStagedFiles((prev) => [...prev, ...nextFiles]);
          if (!title.trim() && nextFiles.length === 1) {
            setTitle(nextFiles[0].title);
          }
        }
      }
    } finally {
      setUploadingFiles(false);
    }
  };

  const parsedEmbedPreview = useMemo(() => extractSafeEmbedUrl(embedRaw), [embedRaw]);

  const handleComposerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setComposerError('');

    if (!targetCourseId) {
      setComposerError(tr('Vui lòng chọn hoặc tạo ít nhất 1 học phần để lưu tài liệu.', 'Please select or create at least 1 course.'));
      return;
    }

    const cleanHtml = sanitizeRichHtml(noteHtml);
    const hasNote = hasRichContent(cleanHtml);
    const safeTopic = targetTopicName.trim() || 'Chung';

    if (sourceMode === 'file') {
      if (stagedFiles.length === 0 && !hasNote && !title.trim()) {
        setComposerError(tr('Vui lòng chọn ít nhất 1 tệp tài liệu hoặc nhập ghi chú.', 'Please choose at least 1 file or enter a note.'));
        return;
      }

      if (editingMat || stagedFiles.length <= 1) {
        const singleFile = stagedFiles[0];
        const resolvedTitle =
          title.trim() || singleFile?.title || (hasNote ? tr('Ghi chú tài liệu', 'Material note') : tr('Tài liệu học tập', 'Learning material'));
        onSaveMaterial(
          {
            Course_ID: targetCourseId,
            Topic_Name: safeTopic,
            Title: resolvedTitle,
            Material_Type: singleFile?.materialType || editingMat?.Material_Type || 'note',
            Url: singleFile?.url || linkUrl.trim() || undefined,
            Embed_Url: singleFile?.embedUrl || parsedEmbedPreview || undefined,
            File_Name: singleFile?.fileName,
            File_Data_Url: singleFile?.dataUrl || undefined,
            Drive_File_Id: singleFile?.driveFileId,
            Drive_Web_View_Link: singleFile?.driveWebViewLink,
            File_Size_Bytes: singleFile?.sizeBytes,
            Content: hasNote ? cleanHtml : undefined,
            Highlight_Warning: highlightWarning.trim() || undefined,
            Is_Completed: editingMat?.Is_Completed ?? false,
            Is_Pinned: isPinned,
            Order_Index: editingMat?.Order_Index ?? 1,
          },
          editingMat?.Material_ID
        );
      } else {
        stagedFiles.forEach((f, idx) => {
          onSaveMaterial({
            Course_ID: targetCourseId,
            Topic_Name: safeTopic,
            Title: f.title,
            Material_Type: f.materialType,
            Url: f.url,
            Embed_Url: f.embedUrl,
            File_Name: f.fileName,
            File_Data_Url: f.dataUrl || undefined,
            Drive_File_Id: f.driveFileId,
            Drive_Web_View_Link: f.driveWebViewLink,
            File_Size_Bytes: f.sizeBytes,
            Content: idx === 0 && hasNote ? cleanHtml : undefined,
            Highlight_Warning: highlightWarning.trim() || undefined,
            Is_Completed: false,
            Is_Pinned: isPinned && idx === 0,
            Order_Index: idx + 1,
          });
        });
      }
      setComposerOpen(false);
      return;
    }

    if (sourceMode === 'link') {
      const normalized = normalizeResourceUrl(linkUrl);
      if (!normalized) {
        setComposerError(tr('Vui lòng nhập đường dẫn URL hợp lệ (https://...).', 'Please enter a valid URL (https://...).'));
        return;
      }
      onSaveMaterial(
        {
          Course_ID: targetCourseId,
          Topic_Name: safeTopic,
          Title: title.trim() || normalized,
          Material_Type: 'link',
          Url: normalized,
          Embed_Url: parsedEmbedPreview || undefined,
          Content: hasNote ? cleanHtml : undefined,
          Highlight_Warning: highlightWarning.trim() || undefined,
          Is_Completed: editingMat?.Is_Completed ?? false,
          Is_Pinned: isPinned,
          Order_Index: editingMat?.Order_Index ?? 1,
        },
        editingMat?.Material_ID
      );
      setComposerOpen(false);
      return;
    }

    if (sourceMode === 'embed') {
      if (!parsedEmbedPreview) {
        setComposerError(
          tr(
            'Vui lòng dán URL hợp lệ hoặc thẻ <iframe src="https://..."> để nhúng trực tiếp.',
            'Please paste a valid URL or <iframe src="https://..."> tag to embed.'
          )
        );
        return;
      }
      onSaveMaterial(
        {
          Course_ID: targetCourseId,
          Topic_Name: safeTopic,
          Title: title.trim() || tr('Tài liệu nhúng trực tiếp', 'Embedded material'),
          Material_Type: 'link',
          Url: normalizeResourceUrl(linkUrl) || parsedEmbedPreview,
          Embed_Url: parsedEmbedPreview,
          Content: hasNote ? cleanHtml : undefined,
          Highlight_Warning: highlightWarning.trim() || undefined,
          Is_Completed: editingMat?.Is_Completed ?? false,
          Is_Pinned: isPinned,
          Order_Index: editingMat?.Order_Index ?? 1,
        },
        editingMat?.Material_ID
      );
      setComposerOpen(false);
      return;
    }

    // Folder mode
    if (!title.trim() && folderItems.length === 0) {
      setComposerError(tr('Vui lòng đặt tên thư mục hoặc thêm ít nhất 1 mục tài liệu bên trong.', 'Please enter a folder name or add at least 1 item.'));
      return;
    }
    onSaveMaterial(
      {
        Course_ID: targetCourseId,
        Topic_Name: safeTopic,
        Title: title.trim() || tr('Thư mục tài liệu', 'Material folder'),
        Material_Type: 'folder',
        Folder_Items: folderItems,
        Content: hasNote ? cleanHtml : undefined,
        Highlight_Warning: highlightWarning.trim() || undefined,
        Is_Completed: editingMat?.Is_Completed ?? false,
        Is_Pinned: isPinned,
        Order_Index: editingMat?.Order_Index ?? 1,
      },
      editingMat?.Material_ID
    );
    setComposerOpen(false);
  };

  const handleBulkDownload = async () => {
    const picked = filteredMaterials.filter((m) => selectedIds.includes(m.Material_ID));
    for (let idx = 0; idx < picked.length; idx++) {
      const mat = picked[idx];
      window.setTimeout(() => {
        void downloadMaterialAsset(mat);
      }, idx * 260);
    }
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    onDeleteMaterialsBulk(selectedIds);
    setSelectedIds([]);
  };

  const openPreview = (mat: CourseMaterial) => {
    setPreviewMat(mat);
    setPreviewFolderItem(null);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* LEFT 9 COLS: DOCUMENT MANAGEMENT CENTER (100% Moodle UEH block alignment) */}
      <div className="lg:col-span-9 space-y-5">
        <section className="bg-white dark:bg-slate-900 rounded-[1.5px]">
          <MoodleBlockHeader
            asH1
            title={tr('Trung tâm Quản lý Tài liệu', 'Document Management Center')}
            moodleIcon={<MoodleFolderBlockIcon className="w-7 h-7" />}
            right={
              <>
                <button
                  type="button"
                  onClick={() => openComposer('folder')}
                  className="px-3 py-1.5 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  {tr('Tạo thư mục', 'New folder')}
                </button>
                <button
                  type="button"
                  onClick={() => openComposer('file')}
                  className="px-3 py-1.5 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  {tr('Thêm tài liệu', 'Add material')}
                </button>
              </>
            }
          />

          {/* Search & Filter Toolbar */}
          <div className="p-4 space-y-3 border-b border-[#EAEAEA] dark:border-slate-800">
            <div className="flex flex-col lg:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="matcenter-search"
                  name="materialsSearch"
                  aria-label={tr('Tìm kiếm tài liệu', 'Search materials')}
                  type="text"
                  autoComplete="off"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={tr('Tìm theo tên tài liệu, tệp đính kèm, link, môn học...', 'Search by title, file name, link, course...')}
                  className="w-full pl-9 pr-3.5 py-2 rounded-[1.5px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs focus:border-ueh-teal focus:outline-none"
                />
              </div>

              <MoodleDropdown
                value={courseFilter}
                onChange={setCourseFilter}
                ariaLabel={tr('Lọc theo học phần', 'Filter by course')}
                icon={<BookOpen className="w-3.5 h-3.5" />}
                align="right"
                menuMinWidthClass="min-w-[240px]"
                triggerClassName="lg:max-w-[260px]"
                options={[
                  { value: 'ALL', label: `${tr('Tất cả học phần', 'All courses')} (${courses.length})` },
                  ...courses.map((c) => ({
                    value: c.Course_ID,
                    label: formatCourseDisplayName(c),
                  })),
                ]}
              />

              <label htmlFor="matcenter-pinned-only" className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none px-1 shrink-0">
                <input
                  id="matcenter-pinned-only"
                  name="materialsPinnedOnly"
                  type="checkbox"
                  checked={pinnedOnly}
                  onChange={(e) => setPinnedOnly(e.target.checked)}
                  className="accent-[#0075FF] cursor-pointer"
                />
                <span>{tr('Đã ghim', 'Pinned')}</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <MoodleDropdown
                value={typeFilter}
                onChange={setTypeFilter}
                ariaLabel={tr('Lọc loại tài liệu', 'Filter material type')}
                icon={<Filter className="w-3.5 h-3.5" />}
                menuMinWidthClass="min-w-[180px]"
                options={[
                  { value: 'ALL', label: tr('Tất cả', 'All') },
                  { value: 'files', label: tr('Tệp tải lên', 'Uploaded files') },
                  { value: 'link', label: tr('Liên kết URL', 'URL links') },
                  { value: 'embed', label: tr('Nhúng trực tiếp', 'Embedded') },
                  { value: 'folder', label: tr('Thư mục', 'Folders') },
                  { value: 'note', label: tr('Ghi chú / Diễn đàn', 'Notes / Forum') },
                ]}
              />

              <div className="flex flex-wrap items-center gap-3">
                <span className="text-[11px] text-[#666666] dark:text-slate-400 tabular-nums">
                  {stats.total} {tr('tài liệu', 'items')} · {stats.fileCount} {tr('tệp', 'files')} · {stats.linkEmbedCount} {tr('link/nhúng', 'links/embeds')} · {stats.folderCount} {tr('thư mục', 'folders')}
                </span>

                {selectedIds.length > 0 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleBulkDownload()}
                      className="px-2.5 py-1 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] text-white text-[11.5px] font-semibold cursor-pointer"
                    >
                      {tr('Tải', 'Download')} ({selectedIds.length})
                    </button>
                    <button
                      type="button"
                      onClick={handleBulkDelete}
                      className="px-2.5 py-1 rounded-[1.5px] bg-[#C9302C] hover:bg-[#AC2925] text-white text-[11.5px] font-semibold cursor-pointer"
                    >
                      {tr('Xóa', 'Delete')}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Document Table */}
          {courses.length === 0 ? (
            <div className="p-10 text-center space-y-3 text-xs text-[#666666] dark:text-slate-400">
              <div className="font-semibold text-sm text-[#333333] dark:text-white">
                {tr('Bạn chưa có học phần nào để gắn tài liệu', 'No courses yet to attach materials')}
              </div>
              <p>
                {tr(
                  'Tạo học phần đầu tiên để bắt đầu lưu trữ giáo trình, slide, liên kết và tài liệu nhúng.',
                  'Create your first course to start organizing syllabi, slides, links, and embedded resources.'
                )}
              </p>
              <button
                type="button"
                onClick={onAddCourse}
                className="px-3 py-1.5 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] text-white font-semibold cursor-pointer"
              >
                {tr('Thêm học phần ngay', 'Add course now')}
              </button>
            </div>
          ) : filteredMaterials.length === 0 ? (
            <div className="p-10 text-center space-y-3 text-xs text-[#666666] dark:text-slate-400">
              <div className="font-semibold text-sm text-[#333333] dark:text-white">
                {tr('Không có tài liệu nào khớp bộ lọc hiện tại', 'No documents match the current filter')}
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                <button
                  type="button"
                  onClick={() => openComposer('file')}
                  className="px-3 py-1.5 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] text-white font-semibold cursor-pointer"
                >
                  {tr('Tải lên tài liệu', 'Upload document')}
                </button>
                {(searchQuery || courseFilter !== 'ALL' || typeFilter !== 'ALL' || pinnedOnly) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setCourseFilter('ALL');
                      setTypeFilter('ALL');
                      setPinnedOnly(false);
                    }}
                    className="px-3 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 font-semibold text-[#333333] dark:text-slate-200 hover:border-[#005F69] cursor-pointer"
                  >
                    {tr('Xóa bộ lọc', 'Clear filters')}
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="overflow-visible">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#DCDCDC] dark:border-slate-700 text-[#444444] dark:text-slate-300">
                    <th className="py-2.5 px-3 w-9 text-center">
                      <input
                        id="matcenter-select-all"
                        name="materialsSelectAll"
                        type="checkbox"
                        checked={allFilteredSelected}
                        onChange={toggleSelectAll}
                        aria-label={tr('Chọn tất cả tài liệu đang hiển thị', 'Select all visible documents')}
                        className="accent-[#0075FF] cursor-pointer"
                      />
                    </th>
                    <th className="py-2.5 px-3 font-semibold">{tr('Tài liệu & Nguồn', 'Document & Source')}</th>
                    <th className="py-2.5 px-3 font-semibold hidden md:table-cell">{tr('Học phần · Mục', 'Course · Section')}</th>
                    <th className="py-2.5 px-3 font-semibold w-24 whitespace-nowrap">{tr('Trạng thái', 'Status')}</th>
                    <th className="py-2.5 px-3 font-semibold text-right w-28 sm:w-32 whitespace-nowrap">{tr('Thao tác', 'Actions')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAEAEA] dark:divide-slate-800">
                  {filteredMaterials.map((mat) => {
                    const course = courseMap.get(mat.Course_ID);
                    const extUrl = normalizeResourceUrl(mat.Url);
                    const safeEmbed = mat.Embed_Url ? extractSafeEmbedUrl(mat.Embed_Url) : '';
                    const folderCount = mat.Material_Type === 'folder' ? (mat.Folder_Items || []).length : 0;
                    const sizeText = formatBytes(
                      mat.File_Size_Bytes || (mat.File_Data_Url ? estimateDataUrlBytes(mat.File_Data_Url) : 0)
                    );
                    const canDownload =
                      Boolean(mat.File_Data_Url) ||
                      Boolean(mat.Content) ||
                      Boolean(mat.Folder_Items?.some((it) => Boolean(it.fileDataUrl)));
                    const isChecked = selectedIds.includes(mat.Material_ID);

                    return (
                      <tr
                        key={mat.Material_ID}
                        className={`transition-colors ${
                          mat.Is_Pinned ? 'bg-[#FFF9F5] dark:bg-orange-950/15' : ''
                        }`}
                      >
                        <td className="py-2.5 px-3 text-center align-top">
                          <input
                            id={`matcenter-row-${mat.Material_ID}`}
                            name={`materialSelect_${mat.Material_ID}`}
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleRowSelect(mat.Material_ID)}
                            aria-label={`${tr('Chọn', 'Select')} ${mat.Title}`}
                            className="accent-[#0075FF] mt-0.5 cursor-pointer"
                          />
                        </td>
                        <td className="py-2.5 px-3 align-top">
                          <div className="flex items-start gap-2.5">
                            <div className="mt-0.5 shrink-0">
                              <MoodleActivityIcon type={mat.Material_Type} className="w-5 h-5" />
                            </div>
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openPreview(mat)}
                                  className="text-left font-bold text-[#333333] dark:text-white hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer break-words"
                                >
                                  {mat.Title}
                                </button>
                                {mat.Is_Pinned && (
                                  <span className="text-[10.5px] font-bold text-[#F26522]">· {tr('Đã ghim', 'Pinned')}</span>
                                )}
                              </div>
                              <div className="text-[11px] text-[#666666] dark:text-slate-400 flex flex-wrap items-center gap-x-1.5 tabular-nums">
                                <span>{getMaterialTypeLabel(mat.Material_Type, lang)}</span>
                                {folderCount > 0 && <span>· {folderCount} {tr('mục', 'items')}</span>}
                                {mat.File_Name && <span>· {mat.File_Name}</span>}
                                {sizeText && <span>· {sizeText}</span>}
                                {safeEmbed && <span className="text-[#005F69] dark:text-teal-400">· {tr('Có nhúng', 'Embedded')}</span>}
                                {extUrl && !mat.File_Name && <span className="truncate max-w-[220px]">· {extUrl}</span>}
                                <span>· {formatDateTimeVN(mat.Created_At, lang)}</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-top hidden md:table-cell">
                          {course ? (
                            <button
                              type="button"
                              onClick={() => onOpenCourseSection(course.Course_ID, mat.Topic_Name || 'Chung')}
                              className="text-left hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                            >
                              <div className="font-semibold text-[#333333] dark:text-slate-200 truncate max-w-[220px]">
                                {formatCourseDisplayName(course)}
                              </div>
                              <div className="text-[11px] text-[#777777] dark:text-slate-400 truncate max-w-[220px]">
                                {mat.Topic_Name === 'Chung' || !mat.Topic_Name ? tr('Chung', 'General') : mat.Topic_Name}
                              </div>
                            </button>
                          ) : (
                            <span className="text-[#888888]">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 align-top">
                          <button
                            type="button"
                            onClick={() => onToggleMaterialDone(mat.Material_ID)}
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-[1.5px] border text-[10.5px] leading-tight font-medium whitespace-nowrap transition-colors cursor-pointer ${
                              mat.Is_Completed
                                ? 'bg-[#198754] border-[#198754] text-white'
                                : 'bg-white dark:bg-slate-900 border-[#CCCCCC] dark:border-slate-700 text-[#444444] dark:text-slate-300 hover:border-[#005F69]'
                            }`}
                          >
                            {mat.Is_Completed && <Check className="w-2.5 h-2.5 stroke-[2.75]" />}
                            <span>{mat.Is_Completed ? tr('Đã xong', 'Done') : tr('Đánh dấu', 'Mark')}</span>
                          </button>
                        </td>
                        <td className="py-2.5 px-3 align-top text-right">
                          <div
                            className="inline-flex items-center justify-end gap-1.5"
                            onMouseDown={(e) => e.stopPropagation()}
                          >
                            {canDownload ? (
                              <button
                                type="button"
                                onClick={() => void downloadMaterialAsset(mat)}
                                title={tr('Tải xuống', 'Download')}
                                className="px-2 py-1 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 text-[11px] font-semibold transition-colors cursor-pointer"
                              >
                                {tr('Tải', 'Get')}
                              </button>
                            ) : extUrl ? (
                              <a
                                href={extUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2 py-1 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 text-[11px] font-semibold transition-colors"
                              >
                                {tr('Mở', 'Open')}
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openPreview(mat)}
                                className="px-2 py-1 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 text-[11px] font-semibold transition-colors cursor-pointer"
                              >
                                {tr('Xem', 'View')}
                              </button>
                            )}

                            <FloatingMenu
                              title={tr('Tùy chọn tài liệu', 'Document options')}
                              ariaLabel={tr('Tùy chọn tài liệu', 'Document options')}
                              menuWidthClass="w-44"
                            >
                              {(close) => (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      close();
                                      openPreview(mat);
                                    }}
                                    className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                                  >
                                    <Eye className="w-3.5 h-3.5 text-[#005F69]" />
                                    <span>{tr('Xem trước tài liệu', 'Preview document')}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      close();
                                      onToggleMaterialPin(mat.Material_ID);
                                    }}
                                    className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer"
                                  >
                                    {mat.Is_Pinned ? (
                                      <PinOff className="w-3.5 h-3.5 text-[#F26522]" />
                                    ) : (
                                      <Pin className="w-3.5 h-3.5 text-[#F26522]" />
                                    )}
                                    <span>{mat.Is_Pinned ? tr('Bỏ ghim', 'Unpin') : tr('Ghim lên đầu', 'Pin to top')}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      close();
                                      onShareMaterial(mat, course);
                                    }}
                                    className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                                  >
                                    <Share2 className="w-3.5 h-3.5 text-[#005F69]" />
                                    <span>{tr('Chia sẻ cho bạn bè', 'Share with friends')}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      close();
                                      openComposer('file', mat);
                                    }}
                                    className="w-full text-left px-3 py-1.5 flex items-center gap-2 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                    <span>{tr('Chỉnh sửa', 'Edit')}</span>
                                  </button>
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
                                    <span>{tr('Xóa tài liệu', 'Delete document')}</span>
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
          )}
        </section>
      </div>

      {/* RIGHT 3 COLS: MOODLE NAVIGATION TREE */}
      <MoodleNavigationBlock
        courses={data.courses}
        quizzes={data.quizzes || []}
        courseTopics={data.courseTopics || []}
        courseMaterials={data.courseMaterials || []}
        onGoDashboard={onGoDashboard}
        onOpenCourses={onOpenCourses}
        onOpenCourse={onOpenCourse}
        onOpenCourseGrades={onOpenCourseGrades}
        onSelectCourseSection={onOpenCourseSection}
        onSelectQuiz={onOpenQuiz}
        onOpenSchedule={onOpenSchedule}
        onOpenMaterials={() => {}}
        onOpenLecturers={onOpenLecturers}
        onOpenFriends={onOpenFriends}
        onOpenSettings={onOpenSettings}
      />

      {/* COMPOSER MODAL: FILE / LINK / EMBED / FOLDER (compact modal buttons) */}
      {composerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-3 sm:p-4"
          onClick={() => setComposerOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleComposerSubmit}
            className="bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-700 rounded-[1.5px] w-full max-w-2xl shadow-xl overflow-hidden max-h-[92vh] flex flex-col"
          >
            <div className="px-4 py-2.5 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#DCDCDC] dark:border-slate-700 flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold text-[#333333] dark:text-white truncate">
                {editingMat ? `${tr('Chỉnh sửa', 'Edit')}: ${editingMat.Title}` : tr('Tải lên / Nhúng tài liệu học tập', 'Upload / Embed Learning Document')}
              </h3>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                aria-label={tr('Đóng', 'Close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Compact Mode Switcher Tabs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-[#DCDCDC] dark:border-slate-700 bg-[#F8F8F8] dark:bg-slate-800/60 text-[11.5px] shrink-0">
              {(
                [
                  ['file', tr('Tải lên File', 'Upload File')],
                  ['link', tr('Liên kết URL', 'URL Link')],
                  ['embed', tr('Nhúng trực tiếp', 'Direct Embed')],
                  ['folder', tr('Thư mục tài liệu', 'Folder')],
                ] as [UploadSourceMode, string][]
              ).map(([m, label]) => {
                const active = sourceMode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setSourceMode(m);
                      setComposerError('');
                    }}
                    className={`py-2 px-2.5 font-semibold flex items-center justify-center border-r last:border-r-0 border-[#DCDCDC] dark:border-slate-700 transition-colors cursor-pointer ${
                      active
                        ? 'bg-white dark:bg-slate-900 text-[#005F69] dark:text-teal-300 border-t-2 border-t-[#F26522]'
                        : 'text-[#555555] dark:text-slate-400 hover:text-[#005F69] dark:hover:text-teal-300'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="p-4 sm:p-5 space-y-3 overflow-y-auto text-xs flex-1">
              {composerError && (
                <div className="p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-ueh-danger dark:text-red-400 font-semibold rounded-[1.5px] flex flex-wrap items-center justify-between gap-2">
                  <span>{composerError}</span>
                  {needsDriveReconnect && isSupabaseConfigured && (
                    <button
                      type="button"
                      onClick={() => void signInWithGoogleOAuth({ forceConsent: true })}
                      className="px-2.5 py-1 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] text-white text-[11px] font-semibold cursor-pointer shrink-0"
                    >
                      {tr('Kết nối lại Google Drive', 'Reconnect Google Drive')}
                    </button>
                  )}
                </div>
              )}

              {isSupabaseConfigured && (sourceMode === 'file' || sourceMode === 'folder') && (
                <div className="px-3 py-2 rounded-[1.5px] border border-[#BCE0DC] bg-[#EDF6F5] text-[11px] text-[#005F69] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    {hasActiveGoogleDriveSession()
                      ? tr(
                          'Tệp tải lên sẽ tự động lưu vào thư mục "GoalTrack Documents" trên Google Drive của bạn.',
                          'Uploaded files automatically save to "GoalTrack Documents" in your own Google Drive.'
                        )
                      : tr(
                          'Phiên Google Drive cần được cấp quyền lại sau khi tải lại trang để lưu tệp trực tiếp vào Drive.',
                          'Re-authorize Google Drive to auto-save uploaded files directly to your Drive.'
                        )}
                  </span>
                  {!hasActiveGoogleDriveSession() && (
                    <button
                      type="button"
                      onClick={() => void signInWithGoogleOAuth({ forceConsent: true })}
                      className="px-2.5 py-1 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] text-white font-semibold cursor-pointer shrink-0"
                    >
                      {tr('Kết nối Google Drive', 'Connect Google Drive')}
                    </button>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="matcenter-course" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {tr('Học phần', 'Course')} <span className="text-ueh-danger">*</span>
                  </label>
                  <select
                    id="matcenter-course"
                    name="targetCourseId"
                    required
                    value={targetCourseId}
                    onChange={(e) => {
                      setTargetCourseId(e.target.value);
                      setTargetTopicName('Chung');
                    }}
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:border-[#005F69] focus:outline-none rounded-[1.5px]"
                  >
                    {courses.map((c) => (
                      <option key={c.Course_ID} value={c.Course_ID}>
                        {formatCourseDisplayName(c)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="matcenter-topic" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {tr('Chủ đề / Chương trong môn', 'Topic / Section')}
                  </label>
                  <select
                    id="matcenter-topic"
                    name="targetTopicName"
                    value={targetTopicName}
                    onChange={(e) => setTargetTopicName(e.target.value)}
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:border-[#005F69] focus:outline-none rounded-[1.5px]"
                  >
                    {availableTopicsForSelectedCourse.map((tName) => (
                      <option key={tName} value={tName}>
                        {tName === 'Chung' ? tr('Chung', 'General') : tName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="matcenter-title" className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {tr('Tên tài liệu hiển thị', 'Display title')}
                  {sourceMode === 'file' && stagedFiles.length > 1
                    ? tr(' (tùy chọn — mỗi tệp giữ tên riêng khi tải hàng loạt)', ' (optional — each file keeps its own name in batch upload)')
                    : ''}
                </label>
                <input
                  id="matcenter-title"
                  name="materialTitle"
                  type="text"
                  autoComplete="off"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    sourceMode === 'folder'
                      ? tr('VD: Bộ slide & bài tập thực hành Chương 1–4', 'e.g., Slides & Practice Pack Chapters 1–4')
                      : tr('VD: Đề cương ôn tập Nguyên lý kế toán', 'e.g., Accounting Principles Study Guide')
                  }
                  className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:border-[#005F69] focus:outline-none rounded-[1.5px]"
                />
              </div>

              {/* FILE MODE */}
              {sourceMode === 'file' && (
                <div className="space-y-2">
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverZone(true);
                    }}
                    onDragLeave={() => setDragOverZone(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverZone(false);
                      if (e.dataTransfer.files?.length) {
                        void ingestFiles(e.dataTransfer.files, false);
                      }
                    }}
                    className={`rounded-[1.5px] p-4 border-2 border-dashed text-center space-y-1.5 transition-colors ${
                      dragOverZone
                        ? 'border-[#F26522] bg-[#FFF8F4] dark:bg-orange-950/20'
                        : 'border-[#CCCCCC] dark:border-slate-700 bg-[#FAFAFA] dark:bg-slate-800/40'
                    }`}
                  >
                    <Upload className="w-5 h-5 text-[#005F69] mx-auto" />
                    <div className="font-semibold text-[#333333] dark:text-slate-200">
                      {tr('Kéo thả tệp vào đây hoặc bấm để chọn từ máy tính', 'Drag & drop files here or click to browse')}
                    </div>
                    <div className="text-[11px] text-[#777777] dark:text-slate-400">
                      {tr('Hỗ trợ PDF, Word, Excel, PowerPoint, Ảnh, TXT (tối đa 100MB/tệp)', 'Supports PDF, Word, Excel, PowerPoint, Image, TXT (max 100MB/file)')}
                    </div>
                    <label htmlFor="matcenter-upload-files" className="inline-flex items-center px-2.5 py-1 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] text-white text-[11.5px] font-semibold cursor-pointer">
                      <span>
                        {uploadingFiles
                          ? tr('Đang đọc tệp...', 'Reading files...')
                          : editingMat
                          ? tr('Chọn tệp thay thế', 'Choose replacement file')
                          : tr('Chọn một hoặc nhiều tệp', 'Choose one or more files')}
                      </span>
                      <input
                        id="matcenter-upload-files"
                        name="materialUploadFiles"
                        type="file"
                        multiple={!editingMat}
                        accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.txt,.png,.jpg,.jpeg"
                        onChange={(e) => {
                          if (e.target.files?.length) void ingestFiles(e.target.files, false);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {stagedFiles.length > 0 && (
                    <div className="border border-[#DCDCDC] dark:border-slate-700 divide-y divide-[#EAEAEA] dark:divide-slate-800 rounded-[1.5px]">
                      {stagedFiles.map((sf) => (
                        <div key={sf.id} className="px-3 py-1.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-[#333333] dark:text-white truncate">
                              {sf.fileName}
                            </div>
                            <div className="text-[11px] text-[#777777] dark:text-slate-400">
                              {getMaterialTypeLabel(sf.materialType, lang)}
                              {formatBytes(sf.sizeBytes) ? ` · ${formatBytes(sf.sizeBytes)}` : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setStagedFiles((prev) => prev.filter((x) => x.id !== sf.id))}
                            className="text-ueh-danger text-[11px] font-semibold hover:underline cursor-pointer shrink-0"
                          >
                            {tr('Gỡ', 'Remove')}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* LINK MODE */}
              {sourceMode === 'link' && (
                <div className="space-y-1.5">
                  <label htmlFor="matcenter-link-url" className="block font-semibold text-slate-700 dark:text-slate-300">
                    {tr('Đường dẫn URL', 'URL Path')} <span className="text-ueh-danger">*</span>
                  </label>
                  <input
                    id="matcenter-link-url"
                    name="materialLinkUrl"
                    type="text"
                    autoComplete="url"
                    value={linkUrl}
                    onChange={(e) => setLinkUrl(e.target.value)}
                    placeholder={tr('https://drive.google.com/... hoặc https://...', 'https://drive.google.com/... or https://...')}
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:border-[#005F69] focus:outline-none rounded-[1.5px]"
                  />
                  <div className="text-[11px] text-[#666666] dark:text-slate-400">
                    {tr(
                      'Mẹo: Nếu liên kết là Google Drive, Docs, Slides hoặc YouTube, bạn có thể nhập thêm mã nhúng ở dưới để xem trực tiếp trong web.',
                      'Tip: For Google Drive, Docs, Slides, or YouTube links, you can also paste an embed URL below to preview inline.'
                    )}
                  </div>
                </div>
              )}

              {/* EMBED MODE */}
              {(sourceMode === 'embed' || sourceMode === 'link') && (
                <div className="space-y-1.5">
                  <label htmlFor="matcenter-embed-raw" className="block font-semibold text-slate-700 dark:text-slate-300">
                    {sourceMode === 'embed' ? (
                      <>
                        {tr('Link nhúng hoặc mã <iframe>', 'Embed URL or <iframe> code')} <span className="text-ueh-danger">*</span>
                      </>
                    ) : (
                      tr('Link nhúng trực tiếp', 'Direct embed link')
                    )}
                  </label>
                  <textarea
                    id="matcenter-embed-raw"
                    name="materialEmbedRaw"
                    rows={2}
                    value={embedRaw}
                    onChange={(e) => setEmbedRaw(e.target.value)}
                    placeholder={tr(
                      'Dán URL (Google Drive, Docs, Slides, YouTube, Canva...) hoặc dán nguyên thẻ <iframe src="https://..."></iframe>',
                      'Paste a URL (Google Drive, Docs, Slides, YouTube, Canva...) or full <iframe src="https://..."></iframe> tag'
                    )}
                    className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono focus:border-[#005F69] focus:outline-none rounded-[1.5px]"
                  />
                  {parsedEmbedPreview && (
                    <div className="p-2.5 bg-[#EDF6F5] dark:bg-teal-950/40 border border-[#BCE0DC] dark:border-teal-800 space-y-2 rounded-[1.5px]">
                      <div className="text-[11px] font-semibold text-[#005F69] dark:text-teal-300 truncate">
                        {tr('URL nhúng an toàn:', 'Safe embed URL:')} {parsedEmbedPreview}
                      </div>
                      {sourceMode === 'embed' && (
                        <iframe
                          src={parsedEmbedPreview}
                          title={tr('Xem trước nhúng tài liệu', 'Document embed preview')}
                          sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
                          className="w-full h-44 border border-[#CCCCCC] dark:border-slate-700 bg-white rounded-[1.5px]"
                        />
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* FOLDER MODE */}
              {sourceMode === 'folder' && (
                <div className="p-3 bg-[#F8FAFA] dark:bg-slate-800/50 border border-[#DCEAEA] dark:border-slate-700 space-y-2.5 rounded-[1.5px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#005F69] dark:text-teal-300">
                      {tr('Nội dung thư mục', 'Folder contents')} ({folderItems.length} {tr('mục', 'items')})
                    </span>
                    <label htmlFor="matcenter-folder-files" className="inline-flex items-center px-2.5 py-1 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] text-white text-[11.5px] font-semibold cursor-pointer">
                      <span>{tr('Tải nhiều tệp (≤100MB/tệp)', 'Upload multiple files (≤100MB/file)')}</span>
                      <input
                        id="matcenter-folder-files"
                        name="materialFolderFiles"
                        type="file"
                        multiple
                        accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.txt,.png,.jpg,.jpeg"
                        onChange={(e) => {
                          if (e.target.files?.length) void ingestFiles(e.target.files, true);
                          e.target.value = '';
                        }}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-1.5 items-center">
                    <input
                      id="matcenter-folder-sub-title"
                      name="folderSubTitle"
                      aria-label={tr('Tên mục trong thư mục', 'Folder item title')}
                      type="text"
                      autoComplete="off"
                      value={folderSubTitle}
                      onChange={(e) => setFolderSubTitle(e.target.value)}
                      placeholder={tr('Tên mục (VD: Video giảng chương 2)', 'Item title (e.g., Chapter 2 Lecture)')}
                      className="sm:col-span-4 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs rounded-[1.5px]"
                    />
                    <input
                      id="matcenter-folder-sub-url"
                      name="folderSubUrl"
                      aria-label={tr('Link URL hoặc mã nhúng trong thư mục', 'Folder item URL or embed')}
                      type="text"
                      autoComplete="off"
                      value={folderSubUrl}
                      onChange={(e) => setFolderSubUrl(e.target.value)}
                      placeholder={tr('Dán link URL hoặc <iframe> nhúng...', 'Paste URL link or <iframe> embed...')}
                      className="sm:col-span-6 px-2.5 py-1.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs rounded-[1.5px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const raw = folderSubUrl.trim();
                        if (!raw) return;
                        const safeEmbed = extractSafeEmbedUrl(raw);
                        const isEmbed =
                          /<iframe/i.test(raw) ||
                          /youtube\.com|youtu\.be|drive\.google\.com\/file|docs\.google\.com/i.test(raw);
                        const added: CourseFolderItem = {
                          id: uid('FLD'),
                          title: folderSubTitle.trim() || tr('Tài liệu liên kết', 'Linked resource'),
                          itemType: isEmbed && safeEmbed ? 'embed' : 'link',
                          url: isEmbed ? undefined : normalizeResourceUrl(raw) || raw,
                          embedUrl: isEmbed ? safeEmbed || raw : undefined,
                          addedAt: new Date().toISOString(),
                        };
                        setFolderItems((prev) => [...prev, added]);
                        setFolderSubTitle('');
                        setFolderSubUrl('');
                      }}
                      className="sm:col-span-2 px-2.5 py-1.5 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] text-white text-[11.5px] font-semibold cursor-pointer"
                    >
                      {tr('+ Thêm', '+ Add')}
                    </button>
                  </div>

                  {folderItems.length > 0 && (
                    <div className="divide-y divide-[#EAEAEA] dark:divide-slate-700 border border-[#DCDCDC] dark:border-slate-700 bg-white dark:bg-slate-900 max-h-40 overflow-y-auto rounded-[1.5px]">
                      {folderItems.map((it) => (
                        <div key={it.id} className="px-3 py-1.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-[#333333] dark:text-white truncate">
                              {it.title}
                            </div>
                            <div className="text-[11px] text-[#777777] dark:text-slate-400 truncate">
                              {it.itemType === 'file'
                                ? `${it.fileName}${it.sizeBytes ? ` · ${formatBytes(it.sizeBytes)}` : ''}`
                                : it.itemType === 'embed'
                                ? `${tr('Nhúng:', 'Embed:')} ${it.embedUrl}`
                                : `URL: ${it.url}`}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setFolderItems((prev) => prev.filter((x) => x.id !== it.id))
                            }
                            className="text-ueh-danger text-[11px] font-semibold hover:underline cursor-pointer shrink-0"
                          >
                            {tr('Gỡ', 'Remove')}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div>
                <div className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {tr('Mô tả / Ghi chú kèm theo', 'Description / Attached notes')}
                </div>
                <RichTextEditor
                  value={noteHtml}
                  onChange={setNoteHtml}
                  resetToken={editingMat?.Material_ID || (composerOpen ? 'new-center-mat' : 'closed')}
                  minHeightClass="min-h-[100px]"
                  placeholder={tr('Ghi chú nội dung trọng tâm, hướng dẫn sử dụng tài liệu...', 'Add key notes or study instructions...')}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                <input
                  id="matcenter-warning"
                  name="highlightWarning"
                  aria-label={tr('Lưu ý nổi bật chữ đỏ', 'Red highlight notice')}
                  type="text"
                  autoComplete="off"
                  value={highlightWarning}
                  onChange={(e) => setHighlightWarning(e.target.value)}
                  placeholder={tr('Lưu ý nổi bật chữ đỏ', 'Red highlight notice')}
                  className="w-full px-3 py-1.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:border-[#005F69] focus:outline-none rounded-[1.5px]"
                />
                <label htmlFor="matcenter-pinned" className="inline-flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    id="matcenter-pinned"
                    name="isPinned"
                    type="checkbox"
                    checked={isPinned}
                    onChange={(e) => setIsPinned(e.target.checked)}
                    className="accent-[#0075FF] cursor-pointer"
                  />
                  <Pin className="w-3.5 h-3.5 text-[#F26522]" />
                  <span>{tr('Ghim tài liệu lên đầu', 'Pin document to top')}</span>
                </label>
              </div>
            </div>

            <div className="px-4 py-2.5 bg-[#F7F7F7] dark:bg-slate-800/70 border-t border-[#E5E5E5] dark:border-slate-800 flex justify-end gap-2 shrink-0 text-xs">
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="px-3 py-1.5 rounded-[1.5px] bg-[#C9302C] hover:bg-[#AC2925] text-white font-semibold transition-colors cursor-pointer"
              >
                {tr('Hủy', 'Cancel')}
              </button>
              <button
                type="submit"
                disabled={uploadingFiles}
                className="px-3 py-1.5 rounded-[1.5px] bg-[#F26522] hover:bg-[#d95314] disabled:opacity-50 text-white font-semibold transition-colors cursor-pointer"
              >
                {editingMat ? tr('Lưu cập nhật', 'Save changes') : tr('Lưu vào kho', 'Save to library')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* PREVIEW & DOWNLOAD MODAL (compact modal buttons + IndexedDB support) */}
      {previewMat && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3 sm:p-4"
          onClick={() => setPreviewMat(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-700 rounded-[1.5px] w-full max-w-4xl shadow-2xl overflow-hidden max-h-[92vh] flex flex-col"
          >
            <div className="px-4 py-2.5 bg-[#F2F2F2] dark:bg-slate-800 border-b border-[#DCDCDC] dark:border-slate-700 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <MoodleActivityIcon type={previewMat.Material_Type} className="w-5 h-5" />
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[#333333] dark:text-white truncate">
                    {previewMat.Title}
                  </h3>
                  <div className="text-[11px] text-[#666666] dark:text-slate-400 truncate">
                    {courseMap.get(previewMat.Course_ID)
                      ? formatCourseDisplayName(courseMap.get(previewMat.Course_ID)!)
                      : ''}{' '}
                    · {previewMat.Topic_Name === 'Chung' || !previewMat.Topic_Name ? tr('Chung', 'General') : previewMat.Topic_Name}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {(previewMat.File_Data_Url ||
                  previewMat.Content ||
                  previewMat.Folder_Items?.some((it) => Boolean(it.fileDataUrl))) && (
                  <button
                    type="button"
                    onClick={() => void downloadMaterialAsset(previewMat)}
                    className="px-2.5 py-1 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] text-white text-[11.5px] font-semibold cursor-pointer"
                  >
                    {tr('Tải xuống', 'Download')}
                  </button>
                )}
                {normalizeResourceUrl(previewMat.Url) && (
                  <a
                    href={normalizeResourceUrl(previewMat.Url)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-600 bg-white dark:bg-slate-900 text-[11.5px] font-semibold text-[#333333] dark:text-slate-200 hover:border-[#005F69]"
                  >
                    {tr('Mở liên kết', 'Open link')}
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPreviewMat(null)}
                  className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                  aria-label={tr('Đóng', 'Close')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1 text-xs">
              {/* Folder Contents */}
              {previewMat.Material_Type === 'folder' && (previewMat.Folder_Items || []).length > 0 && (
                <div className="space-y-3">
                  <div className="border border-[#DCDCDC] dark:border-slate-700 divide-y divide-[#EAEAEA] dark:divide-slate-800 rounded-[1.5px]">
                    {(previewMat.Folder_Items || []).map((item) => {
                      const itemUrl = normalizeResourceUrl(item.url);
                      const itemEmbed = item.embedUrl ? extractSafeEmbedUrl(item.embedUrl) : '';
                      const isActiveItem = previewFolderItem?.id === item.id;
                      return (
                        <div
                          key={item.id}
                          className={`px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 ${
                            isActiveItem ? 'bg-[#EDF6F5] dark:bg-teal-950/30' : ''
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-[#333333] dark:text-white truncate">
                              {item.title}
                            </div>
                            <div className="text-[11px] text-[#666666] dark:text-slate-400 truncate">
                              {item.itemType === 'file'
                                ? `${item.fileName || tr('Tệp', 'File')}${
                                    item.sizeBytes ? ` · ${formatBytes(item.sizeBytes)}` : ''
                                  }`
                                : item.itemType === 'embed'
                                ? `${tr('Nhúng:', 'Embed:')} ${itemEmbed || item.embedUrl}`
                                : `URL: ${itemUrl || item.url}`}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {(item.fileDataUrl || itemEmbed) && (
                              <button
                                type="button"
                                onClick={() => setPreviewFolderItem(isActiveItem ? null : item)}
                                className="px-2 py-1 rounded-[1.5px] border border-[#005F69] text-[#005F69] dark:text-teal-300 text-[11px] font-semibold cursor-pointer"
                              >
                                {isActiveItem ? tr('Ẩn xem', 'Hide') : tr('Xem', 'View')}
                              </button>
                            )}
                            {item.fileDataUrl && (
                              <button
                                type="button"
                                onClick={() => void downloadFolderItem(item)}
                                className="px-2 py-1 rounded-[1.5px] bg-[#005F69] text-white text-[11px] font-semibold cursor-pointer"
                              >
                                {tr('Tải', 'Get')}
                              </button>
                            )}
                            {itemUrl && (
                              <a
                                href={itemUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-2 py-1 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-600 text-[11px] font-semibold"
                              >
                                {tr('Mở', 'Open')}
                              </a>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {previewFolderItem && (
                    <div className="border border-[#CCCCCC] dark:border-slate-700 p-3 bg-[#FAFAFA] dark:bg-slate-950 rounded-[1.5px]">
                      {previewFolderItem.embedUrl ? (
                        <iframe
                          src={extractSafeEmbedUrl(previewFolderItem.embedUrl)}
                          title={previewFolderItem.title}
                          sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
                          className="w-full h-[460px] border-0 bg-white rounded-[1.5px]"
                        />
                      ) : resolvedFolderFileUrl &&
                        isPreviewableImage(previewFolderItem.fileName, previewFolderItem.fileDataUrl) ? (
                        <img
                          src={resolvedFolderFileUrl}
                          alt={previewFolderItem.title}
                          className="max-w-full max-h-[460px] mx-auto object-contain"
                        />
                      ) : resolvedFolderFileUrl &&
                        isPreviewablePdf(previewFolderItem.fileName, previewFolderItem.fileDataUrl) ? (
                        <iframe
                          src={resolvedFolderFileUrl}
                          title={previewFolderItem.title}
                          className="w-full h-[480px] border-0 bg-white rounded-[1.5px]"
                        />
                      ) : (
                        <div className="p-4 text-center space-y-2">
                          <FileText className="w-8 h-8 text-[#005F69] mx-auto" />
                          <div className="font-semibold text-[#333333] dark:text-white">
                            {previewFolderItem.fileName}
                          </div>
                          <button
                            type="button"
                            onClick={() => void downloadFolderItem(previewFolderItem)}
                            className="px-3 py-1.5 rounded-[1.5px] bg-[#005F69] text-white text-[11.5px] font-semibold cursor-pointer"
                          >
                            {tr('Tải tệp xuống máy', 'Download file')}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Sandboxed Embed Preview */}
              {previewMat.Embed_Url && extractSafeEmbedUrl(previewMat.Embed_Url) && (
                <div className="border border-[#CCCCCC] dark:border-slate-700 bg-black/5 rounded-[1.5px]">
                  <iframe
                    src={extractSafeEmbedUrl(previewMat.Embed_Url)}
                    title={previewMat.Title}
                    sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
                    className="w-full h-[480px] border-0 bg-white rounded-[1.5px]"
                  />
                </div>
              )}

              {/* File Preview */}
              {previewMat.File_Data_Url && (
                <div className="border border-[#CCCCCC] dark:border-slate-700 bg-[#FAFAFA] dark:bg-slate-950 p-2 rounded-[1.5px]">
                  {resolvedPreviewFileUrl &&
                  isPreviewableImage(previewMat.File_Name, previewMat.File_Data_Url) ? (
                    <img
                      src={resolvedPreviewFileUrl}
                      alt={previewMat.Title}
                      className="max-w-full max-h-[500px] mx-auto object-contain"
                    />
                  ) : resolvedPreviewFileUrl &&
                    isPreviewablePdf(previewMat.File_Name, previewMat.File_Data_Url) ? (
                    <iframe
                      src={resolvedPreviewFileUrl}
                      title={previewMat.Title}
                      className="w-full h-[520px] border-0 bg-white rounded-[1.5px]"
                    />
                  ) : (
                    <div className="p-8 text-center space-y-2.5">
                      <FileText className="w-9 h-9 text-[#005F69] mx-auto" />
                      <div className="text-sm font-bold text-[#333333] dark:text-white">
                        {previewMat.File_Name || previewMat.Title}
                      </div>
                      <div className="text-xs text-[#666666] dark:text-slate-400">
                        {tr('Định dạng tệp', 'File format')} ({getMaterialTypeLabel(previewMat.Material_Type, lang)}) — {tr('bấm Tải xuống để mở trực tiếp trên máy tính.', 'click Download to open on your computer.')}
                      </div>
                      <button
                        type="button"
                        onClick={() => void downloadMaterialAsset(previewMat)}
                        className="px-3 py-1.5 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] text-white text-xs font-semibold cursor-pointer"
                      >
                        {tr('Tải xuống tệp', 'Download file')}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {/* Rich Note / Description */}
              {previewMat.Content && (
                <div className="p-4 border border-[#EAEAEA] dark:border-slate-800 bg-[#FAFAFA] dark:bg-slate-800/30 rounded-[1.5px]">
                  {isRichHtmlContent(previewMat.Content) ? (
                    <div
                      className="leading-relaxed [&_h2]:text-base [&_h2]:font-bold [&_h2]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_img]:max-w-full [&_img]:h-auto"
                      dangerouslySetInnerHTML={{ __html: renderRichNoteHtml(previewMat.Content) }}
                    />
                  ) : (
                    <div className="whitespace-pre-wrap leading-relaxed">{previewMat.Content}</div>
                  )}
                </div>
              )}

              {previewMat.Highlight_Warning && (
                <div className="p-3 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 font-bold text-[#DC2626] dark:text-red-400 rounded-[1.5px]">
                  {previewMat.Highlight_Warning}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
