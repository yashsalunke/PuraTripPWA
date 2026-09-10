/* eslint-disable react-refresh/only-export-components */
import { Article as ArticleIcon, Description as DescriptionIcon, InsertDriveFile as FileIcon } from '@mui/icons-material';

export type DocumentAccessLevel = 'none' | 'read' | 'write';

export interface TripDocument {
  id: string;
  url?: string;
  uploadedBy?: string | null;
  uploadedAt?: { toDate: () => Date } | null;
  type?: string;
  contentType?: string | null;
  size?: number;
  name?: string;
  storagePath?: string;
  folderId?: string | null;
  parentId?: string | null;
  createdBy?: string | null;
  access?: Record<string, DocumentAccessLevel>;
  deletedAt?: { toDate: () => Date } | null;
  deletedBy?: string | null;
}

export interface DriveFile { id: string; name: string; mimeType: string; size?: string }
export interface PickedDriveItem { id: string; name: string; mimeType?: string }

export interface GooglePickerDocument { id: string; name: string; mimeType?: string }
export interface GooglePickerView {
  setIncludeFolders: (value: boolean) => GooglePickerView;
  setSelectFolderEnabled: (value: boolean) => GooglePickerView;
  setParent: (folderId: string) => GooglePickerView;
  setMode: (mode: string) => GooglePickerView;
}
export interface GooglePickerInstance { setVisible: (visible: boolean) => void }
export interface GooglePickerApi {
  picker: {
    DocsView: new (viewId: string) => GooglePickerView;
    DocsViewMode?: { LIST?: string };
    ViewId: { FOLDERS?: string; DOCS: string };
    Response: { ACTION: string; DOCUMENTS: string };
    Action: { PICKED: string; CANCEL: string };
    PickerBuilder: new () => {
      setOAuthToken: (token: string) => GooglePickerApi['picker']['PickerBuilder']['prototype'];
      setDeveloperKey: (key: string) => GooglePickerApi['picker']['PickerBuilder']['prototype'];
      setAppId: (id: string) => GooglePickerApi['picker']['PickerBuilder']['prototype'];
      setOrigin: (origin: string) => GooglePickerApi['picker']['PickerBuilder']['prototype'];
      addView: (view: GooglePickerView) => GooglePickerApi['picker']['PickerBuilder']['prototype'];
      setCallback: (callback: (data: Record<string, unknown>) => void) => GooglePickerApi['picker']['PickerBuilder']['prototype'];
      build: () => GooglePickerInstance;
    };
  };
}

export const DOCUMENT_ACCEPT = [
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.rtf', '.csv', '.zip', '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.tiff', '.svg',
  'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/zip', 'application/x-zip-compressed', 'text/plain', 'text/rtf', 'text/csv', 'image/',
].join(',');

export const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';
export const ACCESS_OPTIONS: Array<{ value: DocumentAccessLevel; label: string }> = [
  { value: 'none', label: 'No access' }, { value: 'read', label: 'Read' }, { value: 'write', label: 'Write' },
];

export const GOOGLE_EXPORTS: Record<string, { mimeType: string; extension: string }> = {
  'application/vnd.google-apps.document': { mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', extension: 'docx' },
  'application/vnd.google-apps.spreadsheet': { mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', extension: 'xlsx' },
  'application/vnd.google-apps.presentation': { mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', extension: 'pptx' },
  'application/vnd.google-apps.drawing': { mimeType: 'image/png', extension: 'png' },
};

export const formatFileSize = (size?: number) => {
  if (!size) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(size < 10 * 1024 * 1024 ? 1 : 0)} MB`;
};

export const getExtension = (name?: string) => {
  const extension = name?.split('.').pop()?.toUpperCase();
  return extension && extension !== name?.toUpperCase() ? extension : 'DOC';
};

export const getDocumentIcon = (name?: string) => {
  const extension = getExtension(name).toLowerCase();
  if (extension === 'pdf') return <DescriptionIcon color="error" />;
  if (['doc', 'docx', 'txt', 'rtf'].includes(extension)) return <ArticleIcon color="primary" />;
  return <FileIcon color="action" />;
};

export const getPreviewType = (item: TripDocument) => {
  const extension = getExtension(item.name).toLowerCase();
  const contentType = item.contentType || '';
  if (contentType.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'tiff', 'svg'].includes(extension)) return 'image';
  if (contentType === 'application/pdf' || extension === 'pdf') return 'pdf';
  if (contentType.startsWith('text/') || ['txt', 'csv', 'rtf'].includes(extension)) return 'text';
  if (['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'].includes(extension)) return 'office';
  return 'download';
};

export const getItemTime = (item: TripDocument) => item.uploadedAt?.toDate().getTime() || 0;
export const getDeletedTime = (item: TripDocument) => item.deletedAt?.toDate().getTime() || 0;
export const isFolder = (item: TripDocument) => item.type === 'folder';
export const isDeleted = (item: TripDocument) => Boolean(item.deletedAt);
export const isOwnedBy = (item: TripDocument, email: string | null) => Boolean(email && (item.uploadedBy === email || item.createdBy === email));
