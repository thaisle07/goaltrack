import { CourseFolderItem, CourseMaterial, CourseMaterialType } from '../types/academic';
import { renderRichNoteHtml } from '../components/RichTextEditor';
import { GoogleDriveAuthError, hasActiveGoogleDriveSession, uploadFileToGoogleDrive } from '../lib/googleDrive';
import { isSupabaseConfigured } from '../lib/supabaseClient';
import { uid } from './uehGrading';
import type { AppLanguage } from './i18n';

export const MAX_MATERIAL_FILE_BYTES = 100 * 1024 * 1024; // 100MB
const INLINE_DATA_URL_THRESHOLD_BYTES = 1.5 * 1024 * 1024; // Store files >1.5MB in IndexedDB
const IDB_NAME = 'goaltrack_ueh_files_v1';
const IDB_STORE = 'files';
const IDB_PREFIX = 'idb://';

const resolvedObjectUrlCache = new Map<string, string>();
const memoryBlobFallback = new Map<string, Blob>();

export interface UploadedMaterialAssetResult {
  storageMode: 'google_drive' | 'local';
  fileName: string;
  sizeBytes: number;
  materialType: CourseMaterialType;
  fileDataUrl?: string;
  url?: string;
  embedUrl?: string;
  driveFileId?: string;
  driveWebViewLink?: string;
}

export { GoogleDriveAuthError };

export function isIdbFileRef(ref?: string): boolean {
  return Boolean(ref && ref.startsWith(IDB_PREFIX));
}

function openFileDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

async function putBlobInIdb(key: string, blob: Blob): Promise<void> {
  memoryBlobFallback.set(key, blob);
  try {
    const db = await openFileDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(blob, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Memory fallback remains active for current session
  }
}

async function getBlobFromIdb(key: string): Promise<Blob | null> {
  const mem = memoryBlobFallback.get(key);
  if (mem) return mem;
  try {
    const db = await openFileDb();
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve((req.result as Blob | undefined) || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function resolveMaterialFileUrl(ref?: string): Promise<string> {
  if (!ref) return '';
  if (!isIdbFileRef(ref)) return ref;
  const cached = resolvedObjectUrlCache.get(ref);
  if (cached) return cached;
  const key = ref.slice(IDB_PREFIX.length);
  const blob = await getBlobFromIdb(key);
  if (!blob) return '';
  const url = URL.createObjectURL(blob);
  resolvedObjectUrlCache.set(ref, url);
  return url;
}

export function getCachedResolvedFileUrl(ref?: string): string {
  if (!ref) return '';
  if (!isIdbFileRef(ref)) return ref;
  return resolvedObjectUrlCache.get(ref) || '';
}

export async function storeUploadedFile(file: File): Promise<string> {
  if (file.size <= INLINE_DATA_URL_THRESHOLD_BYTES) {
    return readFileAsDataUrl(file);
  }
  const key = uid('FILEBLOB');
  await putBlobInIdb(key, file);
  const ref = `${IDB_PREFIX}${key}`;
  const objUrl = URL.createObjectURL(file);
  resolvedObjectUrlCache.set(ref, objUrl);
  return ref;
}

export async function uploadMaterialAsset(file: File): Promise<UploadedMaterialAssetResult> {
  const materialType = detectMaterialTypeFromFileName(file.name);

  if (hasActiveGoogleDriveSession()) {
    const driveRes = await uploadFileToGoogleDrive(file);
    return {
      storageMode: 'google_drive',
      fileName: driveRes.fileName,
      sizeBytes: driveRes.sizeBytes,
      materialType,
      url: driveRes.webViewLink,
      embedUrl: driveRes.previewUrl,
      driveFileId: driveRes.fileId,
      driveWebViewLink: driveRes.webViewLink,
    };
  }

  if (isSupabaseConfigured) {
    throw new GoogleDriveAuthError(
      'Phiên Google Drive hiện chưa sẵn sàng hoặc đã hết hạn sau lần đăng nhập trước. Vui lòng bấm Kết nối lại Google Drive để tự động lưu tệp lên Drive của bạn.'
    );
  }

  const storedRef = await storeUploadedFile(file);
  return {
    storageMode: 'local',
    fileName: file.name,
    sizeBytes: file.size,
    materialType,
    fileDataUrl: storedRef,
  };
}

export function isPreviewableImage(fileName?: string, dataUrl?: string): boolean {
  if (dataUrl?.startsWith('data:image/')) return true;
  if (!fileName) return false;
  return /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(fileName);
}

export function isPreviewablePdf(fileName?: string, dataUrl?: string): boolean {
  if (dataUrl?.startsWith('data:application/pdf')) return true;
  if (!fileName) return false;
  return /\.pdf$/i.test(fileName);
}

export function stripFileExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx > 0 ? fileName.slice(0, idx) : fileName;
}

export function detectMaterialTypeFromFileName(fileName: string): CourseMaterialType {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.pdf')) return 'pdf';
  if (lower.endsWith('.doc') || lower.endsWith('.docx')) return 'word';
  if (lower.endsWith('.xls') || lower.endsWith('.xlsx') || lower.endsWith('.csv')) return 'excel';
  if (lower.endsWith('.ppt') || lower.endsWith('.pptx')) return 'ppt';
  return 'note';
}

export function formatBytes(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function estimateDataUrlBytes(dataUrl?: string): number {
  if (!dataUrl || isIdbFileRef(dataUrl)) return 0;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return 0;
  const base64Len = dataUrl.length - commaIdx - 1;
  return Math.max(0, Math.round((base64Len * 3) / 4));
}

export function extractSafeEmbedUrl(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  let candidate = trimmed;
  if (/<iframe[\s>]/i.test(trimmed)) {
    const srcMatch = trimmed.match(/src\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
    candidate = (srcMatch?.[1] || srcMatch?.[2] || srcMatch?.[3] || '').trim();
  }

  if (!candidate) return '';
  if (!/^https?:\/\//i.test(candidate)) {
    if (/^[a-z0-9.-]+\.[a-z]{2,}/i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return '';
    }
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';

    const driveFileMatch = parsed.href.match(
      /^https:\/\/drive\.google\.com\/file\/d\/([^/?#]+)(?:\/(?:view|edit|usp=sharing)?)?/i
    );
    if (driveFileMatch?.[1]) {
      return `https://drive.google.com/file/d/${driveFileMatch[1]}/preview`;
    }

    const gDocMatch = parsed.href.match(
      /^https:\/\/docs\.google\.com\/(document|spreadsheets|presentation)\/d\/([^/?#]+)\/edit/i
    );
    if (gDocMatch?.[1] && gDocMatch?.[2]) {
      return `https://docs.google.com/${gDocMatch[1]}/d/${gDocMatch[2]}/preview`;
    }

    if (
      parsed.hostname === 'www.youtube.com' ||
      parsed.hostname === 'youtube.com' ||
      parsed.hostname === 'm.youtube.com'
    ) {
      const videoId = parsed.searchParams.get('v');
      if (videoId) return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}`;
    }
    if (parsed.hostname === 'youtu.be') {
      const videoId = parsed.pathname.replace(/^\/+/, '').split('/')[0];
      if (videoId) return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}`;
    }

    return parsed.href;
  } catch {
    return '';
  }
}

export function triggerDataUrlDownload(dataUrl: string, fileName: string): void {
  if (!dataUrl) return;
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = fileName || 'tai-lieu';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function downloadRichNoteAsHtml(title: string, content: string): void {
  const safeHtml = renderRichNoteHtml(content || '');
  const fullHtml = `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>${title.replace(/[<>&"]/g, '')}</title>
<style>
  body { font-family: Arial, sans-serif; max-width: 820px; margin: 32px auto; padding: 0 20px; line-height: 1.6; color: #222; }
  h1 { color: #005F69; border-bottom: 2px solid #F26522; padding-bottom: 8px; }
  img { max-width: 100%; height: auto; }
  blockquote { border-left: 3px solid #005F69; padding-left: 12px; color: #555; font-style: italic; }
</style>
</head>
<body>
<h1>${title.replace(/[<>&"]/g, '')}</h1>
${safeHtml}
</body>
</html>`;
  const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  const safeName = (title || 'ghi-chu').replace(/[\\/:*?"<>|]+/g, '_');
  triggerDataUrlDownload(blobUrl, `${safeName}.html`);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 2500);
}

export async function downloadMaterialAsset(mat: CourseMaterial): Promise<boolean> {
  if (mat.File_Data_Url) {
    const resolved = await resolveMaterialFileUrl(mat.File_Data_Url);
    if (!resolved) return false;
    triggerDataUrlDownload(resolved, mat.File_Name || `${mat.Title}.file`);
    return true;
  }
  if (mat.Material_Type === 'folder' && mat.Folder_Items && mat.Folder_Items.length > 0) {
    const fileItems = mat.Folder_Items.filter((it) => Boolean(it.fileDataUrl));
    if (fileItems.length > 0) {
      for (let idx = 0; idx < fileItems.length; idx++) {
        const it = fileItems[idx];
        const resolved = await resolveMaterialFileUrl(it.fileDataUrl);
        if (resolved) {
          window.setTimeout(() => {
            triggerDataUrlDownload(resolved, it.fileName || `${it.title}.file`);
          }, idx * 220);
        }
      }
      return true;
    }
  }
  if (mat.Content) {
    downloadRichNoteAsHtml(mat.Title, mat.Content);
    return true;
  }
  return false;
}

export async function downloadFolderItem(item: CourseFolderItem): Promise<boolean> {
  if (item.fileDataUrl) {
    const resolved = await resolveMaterialFileUrl(item.fileDataUrl);
    if (!resolved) return false;
    triggerDataUrlDownload(resolved, item.fileName || `${item.title}.file`);
    return true;
  }
  return false;
}

export function getMaterialTypeLabel(type: CourseMaterialType, lang: AppLanguage = 'vi'): string {
  switch (type) {
    case 'pdf':
      return 'PDF';
    case 'word':
      return 'Word';
    case 'excel':
      return 'Excel';
    case 'ppt':
      return 'PowerPoint';
    case 'folder':
      return lang === 'en' ? 'Folder' : 'Thư mục';
    case 'link':
      return lang === 'en' ? 'URL Link' : 'Liên kết URL';
    case 'announcement':
      return lang === 'en' ? 'Announcement / Forum' : 'Thông báo / Diễn đàn';
    case 'note':
    default:
      return lang === 'en' ? 'Notes / Document' : 'Ghi chú / Tài liệu';
  }
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(new Error('Không thể đọc tệp đã chọn.'));
    reader.readAsDataURL(file);
  });
}
