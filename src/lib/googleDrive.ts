import { getInMemoryGoogleDriveToken, setInMemoryGoogleDriveToken } from './supabaseClient';

const DRIVE_FILES_ENDPOINT = 'https://www.googleapis.com/upload/drive/v3/files';
const DRIVE_META_ENDPOINT = 'https://www.googleapis.com/drive/v3/files';
const GOALTRACK_FOLDER_NAME = 'GoalTrack Documents';

let cachedFolderId: string | null = null;
let cachedFolderToken: string | null = null;

export class GoogleDriveAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GoogleDriveAuthError';
  }
}

export interface UploadedDriveFileResult {
  fileId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  webViewLink: string;
  webContentLink?: string;
  previewUrl: string;
}

export function resetDriveFolderCache(): void {
  cachedFolderId = null;
  cachedFolderToken = null;
}

export function hasActiveGoogleDriveSession(): boolean {
  return Boolean(getInMemoryGoogleDriveToken());
}

async function ensureGoalTrackDriveFolder(accessToken: string): Promise<string> {
  if (cachedFolderId && cachedFolderToken === accessToken) {
    return cachedFolderId;
  }

  const query = encodeURIComponent(
    `name = '${GOALTRACK_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const searchRes = await fetch(
    `${DRIVE_META_ENDPOINT}?q=${query}&fields=files(id,name)&spaces=drive`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (searchRes.status === 401 || searchRes.status === 403) {
    setInMemoryGoogleDriveToken(null);
    resetDriveFolderCache();
    throw new GoogleDriveAuthError('Phiên Google Drive đã hết hạn hoặc chưa cấp quyền Drive.');
  }

  if (!searchRes.ok) {
    throw new Error(`Không thể kiểm tra thư mục Google Drive (${searchRes.status}).`);
  }

  const searchJson = (await searchRes.json()) as { files?: Array<{ id?: string }> };
  const existingId = searchJson.files?.[0]?.id;
  if (existingId) {
    cachedFolderId = existingId;
    cachedFolderToken = accessToken;
    return existingId;
  }

  const createRes = await fetch(DRIVE_META_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: GOALTRACK_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });

  if (createRes.status === 401 || createRes.status === 403) {
    setInMemoryGoogleDriveToken(null);
    resetDriveFolderCache();
    throw new GoogleDriveAuthError('Phiên Google Drive đã hết hạn hoặc chưa cấp quyền Drive.');
  }

  if (!createRes.ok) {
    throw new Error(`Không thể tạo thư mục GoalTrack trên Google Drive (${createRes.status}).`);
  }

  const created = (await createRes.json()) as { id: string };
  cachedFolderId = created.id;
  cachedFolderToken = accessToken;
  return created.id;
}

export async function uploadFileToGoogleDrive(
  file: File,
  explicitToken?: string
): Promise<UploadedDriveFileResult> {
  const accessToken = explicitToken || getInMemoryGoogleDriveToken();
  if (!accessToken) {
    throw new GoogleDriveAuthError(
      'Phiên Google Drive chưa được kích hoạt. Vui lòng kết nối lại Google để lưu tệp trực tiếp vào Drive của bạn.'
    );
  }

  const folderId = await ensureGoalTrackDriveFolder(accessToken);

  const metadata = {
    name: file.name,
    parents: [folderId],
    mimeType: file.type || 'application/octet-stream',
  };

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json; charset=UTF-8' })
  );
  form.append('file', file);

  const uploadRes = await fetch(
    `${DRIVE_FILES_ENDPOINT}?uploadType=multipart&fields=id,name,mimeType,size,webViewLink,webContentLink`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: form,
    }
  );

  if (uploadRes.status === 401 || uploadRes.status === 403) {
    setInMemoryGoogleDriveToken(null);
    resetDriveFolderCache();
    throw new GoogleDriveAuthError('Phiên Google Drive đã hết hạn. Vui lòng xác nhận lại quyền Google Drive.');
  }

  if (!uploadRes.ok) {
    const errText = await uploadRes.text().catch(() => '');
    throw new Error(
      `Tải tệp lên Google Drive thất bại (${uploadRes.status})${errText ? `: ${errText.slice(0, 140)}` : ''}`
    );
  }

  const json = (await uploadRes.json()) as {
    id: string;
    name?: string;
    mimeType?: string;
    size?: string;
    webViewLink?: string;
    webContentLink?: string;
  };

  const fileId = json.id;
  const webViewLink = json.webViewLink || `https://drive.google.com/file/d/${fileId}/view`;
  const previewUrl = `https://drive.google.com/file/d/${fileId}/preview`;

  return {
    fileId,
    fileName: json.name || file.name,
    mimeType: json.mimeType || file.type || 'application/octet-stream',
    sizeBytes: Number(json.size || file.size) || file.size,
    webViewLink,
    webContentLink: json.webContentLink,
    previewUrl,
  };
}
