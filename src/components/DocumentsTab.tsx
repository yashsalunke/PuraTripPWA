import React from 'react';
import { Box, Breadcrumbs, Button, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Fade, IconButton, List, ListItemButton, MenuItem, Paper, Stack, TextField, Typography, useMediaQuery } from '@mui/material';
import { useTheme } from '@mui/material/styles';
import {
  Article as ArticleIcon,
  Close as CloseIcon,
  CloudUpload as CloudUploadIcon,
  CreateNewFolder as CreateFolderIcon,
  Delete as DeleteIcon,
  Description as DescriptionIcon,
  Download as DownloadIcon,
  DriveFolderUpload as DriveIcon,
  Folder as FolderIcon,
  InsertDriveFile as FileIcon,
  ManageAccounts as ManageAccessIcon,
  OpenInNew as OpenInNewIcon,
  Restore as RestoreIcon,
} from '@mui/icons-material';
import { addDoc, collection, deleteField, doc, Timestamp, updateDoc } from 'firebase/firestore';
import { GoogleAuthProvider, reauthenticateWithPopup } from 'firebase/auth';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { auth, db, googleApiKey, googleAppId } from '../firebase/config';
import { UploadManager, isSupportedDocumentFile } from '../services/UploadManager';

interface TripDocument {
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

interface DocumentsTabProps {
  tripId: string;
  documents: TripDocument[];
  users: Record<string, { name?: string; email?: string }>;
}

type DocumentAccessLevel = 'none' | 'read' | 'write';

const DOCUMENT_ACCEPT = [
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.rtf', '.csv', '.zip', '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.tiff', '.svg',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/zip',
  'application/x-zip-compressed',
  'text/plain',
  'text/rtf',
  'text/csv',
  'image/',
].join(',');

const formatFileSize = (size?: number) => {
  if (!size) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(size < 10 * 1024 * 1024 ? 1 : 0)} MB`;
};

const getExtension = (name?: string) => {
  const extension = name?.split('.').pop()?.toUpperCase();
  return extension && extension !== name?.toUpperCase() ? extension : 'DOC';
};

const getDocumentIcon = (name?: string) => {
  const extension = getExtension(name).toLowerCase();
  if (extension === 'pdf') return <DescriptionIcon color="error" />;
  if (['doc', 'docx', 'txt', 'rtf'].includes(extension)) return <ArticleIcon color="primary" />;
  return <FileIcon color="action" />;
};

const getPreviewType = (item: TripDocument) => {
  const extension = getExtension(item.name).toLowerCase();
  const contentType = item.contentType || '';
  if (contentType.startsWith('image/') || ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'tiff', 'svg'].includes(extension)) return 'image';
  if (contentType === 'application/pdf' || extension === 'pdf') return 'pdf';
  if (contentType.startsWith('text/') || ['txt', 'csv', 'rtf'].includes(extension)) return 'text';
  if (['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx'].includes(extension)) return 'office';
  return 'download';
};

const getItemTime = (item: TripDocument) => item.uploadedAt?.toDate().getTime() || 0;
const getDeletedTime = (item: TripDocument) => item.deletedAt?.toDate().getTime() || 0;
const isFolder = (item: TripDocument) => item.type === 'folder';
const isDeleted = (item: TripDocument) => Boolean(item.deletedAt);
const isOwnedBy = (item: TripDocument, email: string | null) => Boolean(email && (item.uploadedBy === email || item.createdBy === email));
const DRIVE_FOLDER_MIME = 'application/vnd.google-apps.folder';
const ACCESS_OPTIONS: Array<{ value: DocumentAccessLevel; label: string }> = [
  { value: 'none', label: 'No access' },
  { value: 'read', label: 'Read' },
  { value: 'write', label: 'Write' },
];

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
}

interface PickedDriveItem {
  id: string;
  name: string;
  mimeType?: string;
}

const GOOGLE_EXPORTS: Record<string, { mimeType: string; extension: string }> = {
  'application/vnd.google-apps.document': {
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    extension: 'docx',
  },
  'application/vnd.google-apps.spreadsheet': {
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    extension: 'xlsx',
  },
  'application/vnd.google-apps.presentation': {
    mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    extension: 'pptx',
  },
  'application/vnd.google-apps.drawing': {
    mimeType: 'image/png',
    extension: 'png',
  },
};

const DocumentsTab: React.FC<DocumentsTabProps> = ({ tripId, documents, users }) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('sm'));
  const [searchParams, setSearchParams] = useSearchParams();
  const [currentFolderId, setCurrentFolderId] = React.useState<string | null>(null);
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const [driveImporting, setDriveImporting] = React.useState(false);
  const [driveImportStatus, setDriveImportStatus] = React.useState('');
  const [previewDocument, setPreviewDocument] = React.useState<TripDocument | null>(null);
  const [previewUrl, setPreviewUrl] = React.useState('');
  const [previewLoading, setPreviewLoading] = React.useState(false);
  const [accessItem, setAccessItem] = React.useState<TripDocument | null>(null);
  const [accessDraft, setAccessDraft] = React.useState<Record<string, DocumentAccessLevel>>({});
  const [accessSaving, setAccessSaving] = React.useState(false);
  const [recycleBinOpen, setRecycleBinOpen] = React.useState(false);
  const [restoringIds, setRestoringIds] = React.useState<Set<string>>(new Set());
  const currentUserEmail = auth.currentUser?.email || null;

  const activeDocuments = React.useMemo(
    () => documents.filter((item) => !isDeleted(item)),
    [documents]
  );
  const deletedItems = React.useMemo(
    () => documents.filter((item) => isDeleted(item)).sort((a, b) => getDeletedTime(b) - getDeletedTime(a)),
    [documents]
  );
  const allFolders = React.useMemo(
    () => documents.filter((item) => item.type === 'folder'),
    [documents]
  );
  const folders = React.useMemo(
    () => activeDocuments.filter((item) => item.type === 'folder'),
    [activeDocuments]
  );
  const folderById = React.useMemo(() => new Map(allFolders.map((folder) => [folder.id, folder])), [allFolders]);
  const tripUserEmails = React.useMemo(() => Object.keys(users).sort(), [users]);

  const getUserLabel = React.useCallback((email: string) => users[email]?.name || users[email]?.email || email, [users]);

  const getAccessLevel = React.useCallback((item: TripDocument, email: string | null): DocumentAccessLevel => {
    if (!email) return 'none';
    if (isOwnedBy(item, email)) return 'write';

    let cursor: TripDocument | undefined = item;
    const seen = new Set<string>();

    while (cursor && !seen.has(cursor.id)) {
      seen.add(cursor.id);
      const explicitAccess = cursor.access?.[email];
      if (explicitAccess) return explicitAccess;
      const parentId: string | null | undefined = isFolder(cursor) ? cursor.parentId : cursor.folderId;
      cursor = parentId ? folderById.get(parentId) : undefined;
    }

    return 'read';
  }, [folderById]);

  const canReadItem = React.useCallback((item: TripDocument) => getAccessLevel(item, currentUserEmail) !== 'none', [currentUserEmail, getAccessLevel]);
  const canWriteItem = React.useCallback((item: TripDocument) => getAccessLevel(item, currentUserEmail) === 'write', [currentUserEmail, getAccessLevel]);
  const canManageAccess = React.useCallback((item: TripDocument) => isOwnedBy(item, currentUserEmail), [currentUserEmail]);

  const currentFolder = folders.find((folder) => folder.id === currentFolderId);
  const canWriteCurrentFolder = !currentFolder || canWriteItem(currentFolder);
  const path = React.useMemo(() => {
    const result: TripDocument[] = [];
    let folder = currentFolder;
    const seen = new Set<string>();
    while (folder && !seen.has(folder.id)) {
      result.unshift(folder);
      seen.add(folder.id);
      folder = folders.find((item) => item.id === folder?.parentId);
    }
    return result;
  }, [currentFolder, folders]);

  const visibleFolders = folders
    .filter((folder) => (folder.parentId || null) === currentFolderId && canReadItem(folder))
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''));

  const visibleDocuments = documents
    .filter((item) => !isDeleted(item) && item.type !== 'folder' && (item.folderId || null) === currentFolderId && canReadItem(item))
    .sort((a, b) => getItemTime(b) - getItemTime(a));

  const selectedDocuments = visibleDocuments.filter((item) => selectedIds.has(item.id));
  const selectedFolders = visibleFolders.filter((item) => selectedIds.has(item.id));
  const selectedItems = [...selectedFolders, ...selectedDocuments];

  const getDescendantFolders = React.useCallback((folderId: string, includeDeleted = false) => {
    const result: TripDocument[] = [];
    const sourceFolders = includeDeleted ? allFolders : folders;
    const stack = sourceFolders.filter((folder) => folder.parentId === folderId);

    while (stack.length > 0) {
      const folder = stack.shift();
      if (!folder) continue;
      result.push(folder);
      stack.push(...sourceFolders.filter((child) => child.parentId === folder.id));
    }

    return result;
  }, [allFolders, folders]);

  const getFolderTree = React.useCallback((folder: TripDocument, includeDeleted = false) => [
    folder,
    ...getDescendantFolders(folder.id, includeDeleted),
  ], [getDescendantFolders]);

  const getFolderTreeDocuments = React.useCallback((folder: TripDocument) => {
    const folderIds = new Set(getFolderTree(folder).map((item) => item.id));
    return documents.filter((item) => !isFolder(item) && item.folderId && folderIds.has(item.folderId) && canReadItem(item));
  }, [canReadItem, documents, getFolderTree]);

  const getAllFolderTreeDocuments = React.useCallback((folder: TripDocument) => {
    const folderIds = new Set(getFolderTree(folder, true).map((item) => item.id));
    return documents.filter((item) => !isFolder(item) && item.folderId && folderIds.has(item.folderId));
  }, [documents, getFolderTree]);

  const canDeleteFolderTree = React.useCallback((folder: TripDocument) => {
    const folderTree = getFolderTree(folder);
    const folderDocuments = getAllFolderTreeDocuments(folder);
    return [...folderTree, ...folderDocuments].every((item) => canWriteItem(item));
  }, [canWriteItem, getAllFolderTreeDocuments, getFolderTree]);

  const selectedFolderDocuments = React.useMemo(() => (
    selectedFolders.flatMap((folder) => getFolderTreeDocuments(folder))
  ), [getFolderTreeDocuments, selectedFolders]);

  const selectedDownloadDocuments = React.useMemo(() => {
    const byId = new Map<string, TripDocument>();
    [...selectedDocuments, ...selectedFolderDocuments].forEach((item) => byId.set(item.id, item));
    return Array.from(byId.values());
  }, [selectedDocuments, selectedFolderDocuments]);

  const deletableSelectedFolders = selectedFolders.filter(canDeleteFolderTree);
  const deletableSelectedDocuments = selectedDocuments.filter((item) => canWriteItem(item));
  const selectedItemCount = selectedItems.length;
  const accessManageSelectedItem = selectedItemCount === 1 && canManageAccess(selectedItems[0]) ? selectedItems[0] : null;

  const clearSelection = () => setSelectedIds(new Set());

  const uploadInput = (
    <input
      style={{ display: 'none' }}
      id="document-file-input"
      type="file"
      accept={DOCUMENT_ACCEPT}
      multiple
      onChange={(event) => {
        if (!canWriteCurrentFolder) {
          toast.warn('You need write access to upload here');
          event.currentTarget.value = '';
          return;
        }
        const files = Array.from(event.target.files || []);
        files.forEach((file) => {
          try {
            if (!isSupportedDocumentFile(file)) {
              toast.warn(`${file.name}: unsupported type`);
              return;
            }
            UploadManager.startDocumentUpload(tripId, file, currentFolderId);
          } catch (error) {
            console.error('Document upload start failed', error);
            toast.error('Upload failed');
          }
        });
        event.currentTarget.value = '';
      }}
    />
  );

  const createFolder = async () => {
    if (!canWriteCurrentFolder) {
      toast.warn('You need write access to create a folder here');
      return;
    }

    const name = window.prompt('Folder name');
    const cleanName = name?.trim();
    if (!cleanName) return;

    try {
      await addDoc(collection(db, 'trips', tripId, 'documents'), {
        type: 'folder',
        name: cleanName,
        parentId: currentFolderId,
        createdBy: currentUserEmail,
        uploadedBy: currentUserEmail,
        uploadedAt: Timestamp.now(),
      });
    } catch (error) {
      console.error('Folder create failed', error);
      toast.error('Folder not created');
    }
  };

  const openAccessDialog = (item: TripDocument) => {
    setAccessItem(item);
    setAccessDraft(item.access || {});
  };

  const closeAccessDialog = () => {
    if (accessSaving) return;
    setAccessItem(null);
    setAccessDraft({});
  };

  const saveAccess = async () => {
    if (!accessItem) return;

    const cleanedAccess = Object.fromEntries(
      Object.entries(accessDraft).filter(([email]) => email !== currentUserEmail)
    );

    try {
      setAccessSaving(true);
      await updateDoc(doc(db, 'trips', tripId, 'documents', accessItem.id), {
        access: cleanedAccess,
      });
      toast.success('Access updated');
      closeAccessDialog();
    } catch (error) {
      console.error('Access update failed', error);
      toast.error('Access not updated');
    } finally {
      setAccessSaving(false);
    }
  };

  const getDriveAccessToken = async () => {
    const user = auth.currentUser;
    if (!user) throw new Error('Sign in first.');

    const provider = new GoogleAuthProvider();
    provider.addScope('https://www.googleapis.com/auth/drive.readonly');
    provider.setCustomParameters({ prompt: 'consent' });

    const result = await reauthenticateWithPopup(user, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('Google Drive permission was not granted.');
    }
    return credential.accessToken;
  };

  const loadScript = (src: string) => new Promise<void>((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      resolve();
      return;
    }

    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Could not load ${src}`));
    document.head.appendChild(script);
  });

  const loadPickerApi = async () => {
    await loadScript('https://apis.google.com/js/api.js');
    await new Promise<void>((resolve, reject) => {
      const gapi = (window as any).gapi;
      if (!gapi?.load) {
        reject(new Error('Google Picker API is not available.'));
        return;
      }
      gapi.load('picker', { callback: resolve });
    });
  };

  const createPicker = async <T,>(
    accessToken: string,
    buildView: (google: any) => any,
    handlePicked: (docs: any[]) => T
  ) => {
    if (!googleApiKey) {
      throw new Error('Add VITE_GOOGLE_API_KEY to enable Google Drive Picker.');
    }

    await loadPickerApi();

    return new Promise<T | null>((resolve) => {
      const google = (window as any).google;
      const view = buildView(google);

      const picker = new google.picker.PickerBuilder()
        .setOAuthToken(accessToken)
        .setDeveloperKey(googleApiKey)
        .setAppId(googleAppId)
        .setOrigin(window.location.origin)
        .addView(view)
        .setCallback((data: any) => {
          const action = data[google.picker.Response.ACTION] || data.action;
          if (action === google.picker.Action.PICKED) {
            const docs = data[google.picker.Response.DOCUMENTS] || data.docs || [];
            resolve(handlePicked(docs));
            picker.setVisible(false);
          }
          if (action === google.picker.Action.CANCEL) {
            resolve(null);
            picker.setVisible(false);
          }
        })
        .build();

      picker.setVisible(true);
    });
  };

  const pickDriveFolder = async (accessToken: string) => (
    createPicker<{ id: string; name: string } | null>(accessToken, (google) => {
      const view = new google.picker.DocsView(google.picker.ViewId.FOLDERS || google.picker.ViewId.DOCS)
        .setIncludeFolders(true)
        .setSelectFolderEnabled(true);

      if (google.picker.DocsViewMode?.LIST) {
        view.setMode(google.picker.DocsViewMode.LIST);
      }

      return view;
    }, (docs) => {
      const picked = docs[0];
      return picked ? { id: picked.id, name: picked.name } : null;
    })
  );

  const pickDriveFilesFromFolder = async (accessToken: string, folderId: string) => (
    createPicker<PickedDriveItem[]>(accessToken, (google) => {
      const view = new google.picker.DocsView(google.picker.ViewId.DOCS)
        .setIncludeFolders(false)
        .setParent(folderId);

      if (google.picker.DocsViewMode?.LIST) {
        view.setMode(google.picker.DocsViewMode.LIST);
      }

      return view;
    }, (docs) => docs.map((item) => ({
      id: item.id,
      name: item.name,
      mimeType: item.mimeType,
    })))
  );

  const driveFetch = async <T,>(accessToken: string, url: string): Promise<T> => {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) throw new Error(`Google Drive request failed (${response.status})`);
    return response.json() as Promise<T>;
  };

  const listDriveChildren = async (accessToken: string, folderId: string) => {
    const files: DriveFile[] = [];
    let pageToken = '';

    do {
      const params = new URLSearchParams({
        q: `'${folderId}' in parents and trashed = false`,
        fields: 'nextPageToken,files(id,name,mimeType,size)',
        pageSize: '1000',
        supportsAllDrives: 'true',
        includeItemsFromAllDrives: 'true',
      });
      if (pageToken) params.set('pageToken', pageToken);

      const data = await driveFetch<{ nextPageToken?: string; files?: DriveFile[] }>(
        accessToken,
        `https://www.googleapis.com/drive/v3/files?${params.toString()}`
      );
      files.push(...(data.files || []));
      pageToken = data.nextPageToken || '';
    } while (pageToken);

    return files;
  };

  const downloadDriveFile = async (accessToken: string, driveFile: DriveFile) => {
    const exportConfig = GOOGLE_EXPORTS[driveFile.mimeType];
    const params = new URLSearchParams({ supportsAllDrives: 'true' });
    const url = exportConfig
      ? `https://www.googleapis.com/drive/v3/files/${driveFile.id}/export?mimeType=${encodeURIComponent(exportConfig.mimeType)}`
      : `https://www.googleapis.com/drive/v3/files/${driveFile.id}?alt=media&${params.toString()}`;

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) throw new Error(`Could not download ${driveFile.name}`);

    const blob = await response.blob();
    const fileName = exportConfig && !driveFile.name.toLowerCase().endsWith(`.${exportConfig.extension}`)
      ? `${driveFile.name}.${exportConfig.extension}`
      : driveFile.name;
    return new File([blob], fileName, { type: exportConfig?.mimeType || driveFile.mimeType || blob.type });
  };

  const createImportedFolder = async (name: string, parentId: string | null, driveFolderId: string) => {
    const result = await addDoc(collection(db, 'trips', tripId, 'documents'), {
      type: 'folder',
      name,
      parentId,
      createdBy: currentUserEmail,
      uploadedBy: currentUserEmail,
      uploadedAt: Timestamp.now(),
      source: 'google-drive',
      sourceId: driveFolderId,
    });
    return result.id;
  };

  const importDriveFile = async (accessToken: string, item: DriveFile, targetFolderId: string | null) => {
    try {
      const file = await downloadDriveFile(accessToken, item);
      if (!isSupportedDocumentFile(file)) {
        toast.warn(`${file.name}: unsupported type`);
        return false;
      }
      await UploadManager.startDocumentUpload(tripId, file, targetFolderId);
      return true;
    } catch (error) {
      console.error('Drive file import failed', item, error);
      toast.error(`Failed: ${item.name}`);
      return false;
    }
  };

  const importDriveFolderContents = async (accessToken: string, driveFolderId: string, targetFolderId: string | null): Promise<number> => {
    const children = await listDriveChildren(accessToken, driveFolderId);
    if (children.length === 0) {
      setDriveImportStatus('Selected folder has no importable items');
      return 0;
    }

    let importedCount = 0;
    for (const item of children) {
      setDriveImportStatus(`Importing ${item.name}`);
      if (item.mimeType === DRIVE_FOLDER_MIME) {
        const importedFolderId = await createImportedFolder(item.name, targetFolderId, item.id);
        importedCount += await importDriveFolderContents(accessToken, item.id, importedFolderId);
        continue;
      }

      if (await importDriveFile(accessToken, item, targetFolderId)) importedCount++;
    }

    return importedCount;
  };

  const importDriveFolder = async () => {
    if (!canWriteCurrentFolder) {
      toast.warn('You need write access to import here');
      return;
    }

    try {
      setDriveImporting(true);
      setDriveImportStatus('Opening Google Picker');
      const accessToken = await getDriveAccessToken();
      const pickedFolder = await pickDriveFolder(accessToken);
      if (!pickedFolder) {
        setDriveImportStatus('');
        return;
      }

      setDriveImportStatus(`Importing ${pickedFolder.name}`);
      const rootFolderId = await createImportedFolder(pickedFolder.name, currentFolderId, pickedFolder.id);
      const importedCount = await importDriveFolderContents(accessToken, pickedFolder.id, rootFolderId);
      if (importedCount === 0) {
        toast.info('No accessible files found. You can select files manually from this folder.');
        const pickedFiles = await pickDriveFilesFromFolder(accessToken, pickedFolder.id);
        if (pickedFiles?.length) {
          for (const pickedFile of pickedFiles) {
            setDriveImportStatus(`Importing ${pickedFile.name}`);
            if (await importDriveFile(accessToken, {
              id: pickedFile.id,
              name: pickedFile.name,
              mimeType: pickedFile.mimeType || '',
            }, rootFolderId)) {
              // Upload progress is handled by UploadManager.
            }
          }
        }
      }
      toast.success('Google Drive import started. Upload progress appears in the upload toast.');
      setDriveImportStatus('');
    } catch (error) {
      console.error('Google Drive import failed', error);
      toast.error((error as Error).message || 'Google Drive import failed');
    } finally {
      setDriveImporting(false);
      setDriveImportStatus('');
    }
  };

  const openDocument = (item: TripDocument) => {
    if (!canReadItem(item)) {
      toast.warn('You do not have access to this document');
      return;
    }
    if (!item.url) {
      toast.warn('Document is still loading');
      return;
    }
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('section', 'docs');
    nextParams.set('document', item.id);
    setPreviewDocument(item);
    setSearchParams(nextParams);
  };

  const closeDocumentPreview = () => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('document');
    setPreviewDocument(null);
    setSearchParams(nextParams, { replace: true });
  };

  const previewType = previewDocument ? getPreviewType(previewDocument) : null;
  const mobilePdfPreview = Boolean(isMobile && previewType === 'pdf');
  const sourcePreviewUrl = previewUrl || previewDocument?.url || '';
  const officePreviewUrl = previewDocument?.url
    ? `https://docs.google.com/gview?embedded=1&url=${encodeURIComponent(previewDocument.url)}`
    : '';

  React.useEffect(() => {
    if (!previewDocument?.url || mobilePdfPreview || !['image', 'pdf', 'text'].includes(previewType || '')) {
      setPreviewUrl('');
      setPreviewLoading(false);
      return;
    }

    let cancelled = false;
    let objectUrl = '';

    const loadPreview = async () => {
      setPreviewLoading(true);
      try {
        const response = await fetch(previewDocument.url || '', { cache: 'no-store' });
        if (!response.ok) throw new Error(`Preview failed: ${response.status}`);
        const blob = await response.blob();
        objectUrl = URL.createObjectURL(blob);
        if (cancelled) {
          URL.revokeObjectURL(objectUrl);
          return;
        }
        setPreviewUrl(objectUrl);
      } catch (error) {
        console.warn('Direct document preview failed, using original URL', error);
        if (!cancelled) setPreviewUrl('');
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    };

    loadPreview();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [mobilePdfPreview, previewDocument, previewType]);

  React.useEffect(() => {
    const documentId = searchParams.get('document');
    if (!documentId) {
      if (previewDocument) setPreviewDocument(null);
      return;
    }

    const nextDocument = documents.find((item) => item.id === documentId && !isFolder(item) && canReadItem(item));
    if (!nextDocument || previewDocument?.id === nextDocument.id) return;

    setCurrentFolderId(nextDocument.folderId || null);
    setPreviewDocument(nextDocument);
  }, [canReadItem, documents, previewDocument, searchParams]);

  const toggleSelect = (id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    const visibleIds = [...visibleFolders, ...visibleDocuments].map((item) => item.id);
    if (visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id))) {
      clearSelection();
      return;
    }
    setSelectedIds(new Set(visibleIds));
  };

  const getFolderRelativePath = (folderId: string | null | undefined, selectedRootFolders: TripDocument[]) => {
    if (!folderId) return '';
    const folderById = new Map(folders.map((folder) => [folder.id, folder]));
    const selectedRootIds = new Set(selectedRootFolders.map((folder) => folder.id));
    const parts: string[] = [];
    let folder = folderById.get(folderId);
    const seen = new Set<string>();

    while (folder && !seen.has(folder.id)) {
      parts.unshift(folder.name || 'Folder');
      if (selectedRootIds.has(folder.id)) break;
      seen.add(folder.id);
      folder = folder.parentId ? folderById.get(folder.parentId) : undefined;
    }

    return parts.join('/');
  };

  const downloadDocuments = async (items: TripDocument[]) => {
    const entries = items
      .filter((item) => item.url)
      .map((item) => {
        const folderPath = getFolderRelativePath(item.folderId, selectedFolders);
        const filename = item.name || `document-${item.id}`;
        return {
          url: item.url || '',
          filename: folderPath ? `${folderPath}/${filename}` : filename,
        };
      });

    if (entries.length === 0) {
      toast.warn('No documents selected');
      return;
    }

    try {
      if (entries.length === 1) {
        const { downloadUrl } = await import('../utils/download');
        await downloadUrl(entries[0].url, entries[0].filename);
      } else {
        const { downloadAsZip } = await import('../utils/zipDownload');
        await downloadAsZip(entries, `${selectedFolders[0]?.name || currentFolder?.name || 'documents'}.zip`);
      }
      clearSelection();
    } catch (error) {
      console.error('Document download failed', error);
      toast.error('Download failed');
    }
  };

  const softDeleteItems = async (items: TripDocument[]) => {
    const deletedAt = Timestamp.now();
    await Promise.all(items.map((item) => updateDoc(doc(db, 'trips', tripId, 'documents', item.id), {
      deletedAt,
      deletedBy: currentUserEmail,
    })));
  };

  const getAncestorFolders = React.useCallback((item: TripDocument) => {
    const ancestors: TripDocument[] = [];
    const seen = new Set<string>();
    let parentId = isFolder(item) ? item.parentId : item.folderId;

    while (parentId && !seen.has(parentId)) {
      seen.add(parentId);
      const parent = folderById.get(parentId);
      if (!parent) break;
      ancestors.push(parent);
      parentId = parent.parentId;
    }

    return ancestors;
  }, [folderById]);

  const restoreItems = async (items: TripDocument[]) => {
    const byId = new Map<string, TripDocument>();

    items.forEach((item) => {
      byId.set(item.id, item);
      getAncestorFolders(item).forEach((folder) => byId.set(folder.id, folder));
      if (isFolder(item)) {
        getFolderTree(item, true).forEach((folder) => byId.set(folder.id, folder));
        getAllFolderTreeDocuments(item).forEach((documentItem) => byId.set(documentItem.id, documentItem));
      }
    });

    const itemsToRestore = Array.from(byId.values()).filter((item) => isDeleted(item));
    if (itemsToRestore.length === 0) return;

    setRestoringIds((current) => new Set([...current, ...itemsToRestore.map((item) => item.id)]));
    try {
      await Promise.all(itemsToRestore.map((item) => updateDoc(doc(db, 'trips', tripId, 'documents', item.id), {
        deletedAt: deleteField(),
        deletedBy: deleteField(),
      })));
      toast.success(`Restored ${itemsToRestore.length} item${itemsToRestore.length === 1 ? '' : 's'}`);
    } catch (error) {
      console.error('Document restore failed', error);
      toast.error('Restore failed');
    } finally {
      setRestoringIds((current) => {
        const next = new Set(current);
        itemsToRestore.forEach((item) => next.delete(item.id));
        return next;
      });
    }
  };

  const deleteDocument = async (item: TripDocument) => {
    if (!canWriteItem(item)) return;
    if (!window.confirm('Move document to recycle bin?')) return;

    try {
      await softDeleteItems([item]);
      setSelectedIds((current) => {
        const next = new Set(current);
        next.delete(item.id);
        return next;
      });
      toast.success('Moved to recycle bin');
    } catch (error) {
      console.error('Document delete failed', error);
      toast.error('Delete failed');
    }
  };

  const deleteSelected = async () => {
    if (deletableSelectedDocuments.length === 0 && deletableSelectedFolders.length === 0) {
      toast.warn('No writable files or folders selected');
      return;
    }

    const folderTrees = deletableSelectedFolders.flatMap((folder) => getFolderTree(folder, true));
    const folderDocuments = deletableSelectedFolders.flatMap((folder) => getAllFolderTreeDocuments(folder));
    const documentsById = new Map<string, TripDocument>();
    [...deletableSelectedDocuments, ...folderDocuments].forEach((item) => documentsById.set(item.id, item));
    const foldersById = new Map<string, TripDocument>();
    folderTrees.forEach((item) => foldersById.set(item.id, item));
    const documentsToDelete = Array.from(documentsById.values()).filter((item) => canWriteItem(item));
    const foldersToDelete = Array.from(foldersById.values())
      .filter((item) => canWriteItem(item))
      .sort((a, b) => getFolderTree(b).length - getFolderTree(a).length);

    const totalItems = documentsToDelete.length + foldersToDelete.length;
    if (!window.confirm(`Delete ${totalItems} selected item${totalItems === 1 ? '' : 's'}?`)) return;

    try {
      await softDeleteItems([...documentsToDelete, ...foldersToDelete]);
      toast.success(`Moved ${totalItems} item${totalItems === 1 ? '' : 's'} to recycle bin`);
    } catch (error) {
      console.error('Document delete failed', error);
      toast.error('Delete failed');
    }

    if (currentFolderId && foldersToDelete.some((folder) => folder.id === currentFolderId)) {
      setCurrentFolderId(null);
    }
    clearSelection();
  };

  const restorableDeletedItems = deletedItems.filter((item) => canWriteItem(item) || item.deletedBy === currentUserEmail);
  const hasItems = visibleFolders.length > 0 || visibleDocuments.length > 0;

  return (
    <Box>
      <Box sx={{ mb: { xs: 2, md: 3 }, display: 'flex', alignItems: { xs: 'stretch', sm: 'center' }, justifyContent: 'space-between', flexDirection: { xs: 'column', sm: 'row' }, gap: 1.5 }}>
        <Stack spacing={1}>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center', fontWeight: 600 }}>
              <DescriptionIcon sx={{ mr: 2, color: 'primary.main' }} />
              Documents
            </Typography>
            <Chip size="small" color="primary" variant="outlined" label={`${visibleDocuments.length} files`} />
          </Stack>
          <Breadcrumbs maxItems={3} aria-label="Folder path">
            <Button size="small" variant="text" onClick={() => { setCurrentFolderId(null); clearSelection(); }}>
              All
            </Button>
            {path.map((folder) => (
              <Button key={folder.id} size="small" variant="text" onClick={() => { setCurrentFolderId(folder.id); clearSelection(); }}>
                {folder.name}
              </Button>
            ))}
          </Breadcrumbs>
        </Stack>

        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {uploadInput}
          <Button variant="outlined" startIcon={<CreateFolderIcon />} size="small" onClick={createFolder} disabled={!canWriteCurrentFolder}>
            Folder
          </Button>
          <label htmlFor="document-file-input" style={{ display: 'inline-flex' }}>
            <Button component="span" variant="contained" startIcon={<CloudUploadIcon />} size="small" disabled={!canWriteCurrentFolder}>
              Upload
            </Button>
          </label>
          <Button variant="outlined" startIcon={<RestoreIcon />} size="small" onClick={() => setRecycleBinOpen(true)}>
            Recycle Bin {restorableDeletedItems.length ? `(${restorableDeletedItems.length})` : ''}
          </Button>
        </Stack>
      </Box>

      <Paper elevation={0} sx={{ p: 1.5, mb: 2, border: 1, borderColor: 'divider' }}>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1} alignItems={{ xs: 'stretch', md: 'center' }} justifyContent="space-between">
          <Typography variant="body2" color="text.secondary">
            Select a Google Drive folder to import all nested documents into this trip folder.
          </Typography>
          <Button
            variant="outlined"
            startIcon={driveImporting ? <CircularProgress size={16} /> : <DriveIcon />}
            onClick={importDriveFolder}
            disabled={driveImporting || !canWriteCurrentFolder}
            sx={{ minWidth: { md: 180 } }}
          >
            Select Folder
          </Button>
        </Stack>
        {driveImportStatus && (
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
            {driveImportStatus}
          </Typography>
        )}
      </Paper>

      {(visibleFolders.length > 0 || visibleDocuments.length > 0) && (
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
          <Button size="small" variant="outlined" onClick={toggleSelectAll}>
            {[...visibleFolders, ...visibleDocuments].every((item) => selectedIds.has(item.id)) ? 'Clear' : 'Select All'}
          </Button>
          <Button size="small" variant="contained" startIcon={<DownloadIcon />} disabled={selectedDownloadDocuments.length === 0} onClick={() => downloadDocuments(selectedDownloadDocuments)}>
            Download {selectedItemCount || ''}
          </Button>
          <Button size="small" variant="outlined" startIcon={<ManageAccessIcon />} disabled={!accessManageSelectedItem} onClick={() => accessManageSelectedItem && openAccessDialog(accessManageSelectedItem)}>
            Access
          </Button>
          <Button size="small" color="error" variant="contained" startIcon={<DeleteIcon />} disabled={deletableSelectedDocuments.length === 0 && deletableSelectedFolders.length === 0} onClick={deleteSelected}>
            Delete {deletableSelectedDocuments.length + deletableSelectedFolders.length || ''}
          </Button>
        </Stack>
      )}

      {!hasItems ? (
        <Fade in>
          <Paper elevation={2} sx={{ p: 6, textAlign: 'center', borderRadius: 4, bgcolor: 'background.paper', border: '2px dashed', borderColor: 'divider' }}>
            <DescriptionIcon sx={{ fontSize: 64, color: 'text.secondary', mb: 3 }} />
            <Typography variant="h5" color="text.secondary" sx={{ mb: 3 }}>
              No documents yet
            </Typography>
            <label htmlFor="document-file-input">
              <Button component="span" variant="contained" startIcon={<CloudUploadIcon />}>
                Upload Documents
              </Button>
            </label>
          </Paper>
        </Fade>
      ) : (
        <List disablePadding sx={{ bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}>
          {visibleFolders.map((folder) => (
            <ListItemButton key={folder.id} onClick={() => { setCurrentFolderId(folder.id); clearSelection(); }} sx={{ minHeight: 64, borderBottom: 1, borderColor: 'divider', gap: 1.5 }}>
              <Checkbox
                edge="start"
                checked={selectedIds.has(folder.id)}
                onClick={(event) => {
                  event.stopPropagation();
                  toggleSelect(folder.id);
                }}
              />
              <FolderIcon color="primary" />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>{folder.name || 'Folder'}</Typography>
                <Typography variant="caption" color="text.secondary">
                  Folder{canWriteItem(folder) && !isOwnedBy(folder, currentUserEmail) ? ' - Write access' : ''}
                </Typography>
              </Box>
              {canManageAccess(folder) && (
                <IconButton edge="end" aria-label="Manage folder access" onClick={(event) => { event.stopPropagation(); openAccessDialog(folder); }}>
                  <ManageAccessIcon fontSize="small" />
                </IconButton>
              )}
            </ListItemButton>
          ))}

          {visibleDocuments.map((item, index) => {
            const canDelete = canWriteItem(item);
            const canManage = canManageAccess(item);
            const isLast = index === visibleDocuments.length - 1;
            return (
              <ListItemButton
                key={item.id}
                onClick={() => openDocument(item)}
                sx={{
                  minHeight: 64,
                  borderBottom: isLast ? 0 : 1,
                  borderColor: 'divider',
                  gap: 1.5,
                }}
              >
                <Checkbox
                  edge="start"
                  checked={selectedIds.has(item.id)}
                  onClick={(event) => {
                    event.stopPropagation();
                    toggleSelect(item.id);
                  }}
                />
                {getDocumentIcon(item.name)}
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>{item.name || 'Document'}</Typography>
                  <Typography variant="caption" color="text.secondary" noWrap>
                    {[getExtension(item.name), formatFileSize(item.size), canWriteItem(item) && !isOwnedBy(item, currentUserEmail) ? 'Write access' : ''].filter(Boolean).join(' - ')}
                  </Typography>
                </Box>
                <IconButton edge="end" aria-label="Download document" onClick={(event) => { event.stopPropagation(); downloadDocuments([item]); }}>
                  <DownloadIcon fontSize="small" />
                </IconButton>
                {canManage && (
                  <IconButton edge="end" aria-label="Manage access" onClick={(event) => { event.stopPropagation(); openAccessDialog(item); }}>
                    <ManageAccessIcon fontSize="small" />
                  </IconButton>
                )}
                {canDelete && (
                  <IconButton edge="end" aria-label="Delete document" color="error" onClick={(event) => { event.stopPropagation(); deleteDocument(item); }}>
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                )}
                <IconButton edge="end" aria-label="Preview document" onClick={(event) => { event.stopPropagation(); openDocument(item); }}>
                  <OpenInNewIcon fontSize="small" />
                </IconButton>
              </ListItemButton>
            );
          })}
        </List>
      )}

      <Dialog open={Boolean(accessItem)} onClose={closeAccessDialog} fullWidth maxWidth="sm">
        <DialogTitle>
          Access: {accessItem?.name || (accessItem && isFolder(accessItem) ? 'Folder' : 'Document')}
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">
              Read access can open and download. Write access can also delete. Folder access applies to items inside unless a file or subfolder has its own setting.
            </Typography>
            {tripUserEmails.filter((email) => email !== currentUserEmail).length === 0 ? (
              <Typography color="text.secondary">No other trip members found.</Typography>
            ) : (
              tripUserEmails
                .filter((email) => email !== currentUserEmail)
                .map((email) => (
                  <TextField
                    key={email}
                    select
                    fullWidth
                    size="small"
                    label={getUserLabel(email)}
                    value={accessDraft[email] || (accessItem ? getAccessLevel(accessItem, email) : 'read')}
                    onChange={(event) => {
                      const value = event.target.value as DocumentAccessLevel;
                      setAccessDraft((current) => ({
                        ...current,
                        [email]: value,
                      }));
                    }}
                  >
                    {ACCESS_OPTIONS.map((option) => (
                      <MenuItem key={option.value} value={option.value}>
                        {option.label}
                      </MenuItem>
                    ))}
                  </TextField>
                ))
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeAccessDialog} disabled={accessSaving}>
            Cancel
          </Button>
          <Button variant="contained" onClick={saveAccess} disabled={accessSaving || !accessItem}>
            {accessSaving ? 'Saving...' : 'Save Access'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={recycleBinOpen} onClose={() => setRecycleBinOpen(false)} fullWidth maxWidth="md">
        <DialogTitle>Recycle Bin</DialogTitle>
        <DialogContent dividers>
          {restorableDeletedItems.length === 0 ? (
            <Box sx={{ py: 4, textAlign: 'center' }}>
              <RestoreIcon sx={{ fontSize: 48, color: 'text.secondary', mb: 1 }} />
              <Typography variant="h6">Recycle bin is empty</Typography>
              <Typography color="text.secondary">Deleted documents and folders you can restore will appear here.</Typography>
            </Box>
          ) : (
            <List disablePadding sx={{ border: 1, borderColor: 'divider', borderRadius: 2, overflow: 'hidden' }}>
              {restorableDeletedItems.map((item, index) => {
                const isRestoring = restoringIds.has(item.id);
                const isLast = index === restorableDeletedItems.length - 1;
                return (
                  <ListItemButton
                    key={item.id}
                    disabled={isRestoring}
                    sx={{ minHeight: 64, borderBottom: isLast ? 0 : 1, borderColor: 'divider', gap: 1.5 }}
                  >
                    {isFolder(item) ? <FolderIcon color="primary" /> : getDocumentIcon(item.name)}
                    <Box sx={{ flex: 1, minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>
                        {item.name || (isFolder(item) ? 'Folder' : 'Document')}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" noWrap>
                        {[isFolder(item) ? 'Folder' : getExtension(item.name), item.deletedBy ? `Deleted by ${getUserLabel(item.deletedBy)}` : '', item.deletedAt ? item.deletedAt.toDate().toLocaleString() : ''].filter(Boolean).join(' - ')}
                      </Typography>
                    </Box>
                    <Button
                      variant="outlined"
                      size="small"
                      startIcon={isRestoring ? <CircularProgress size={16} /> : <RestoreIcon />}
                      onClick={() => restoreItems([item])}
                      disabled={isRestoring}
                    >
                      Restore
                    </Button>
                  </ListItemButton>
                );
              })}
            </List>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRecycleBinOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(previewDocument)} onClose={closeDocumentPreview} fullScreen>
        <DialogTitle sx={{ pr: 7 }}>
          <Typography variant="h6" noWrap>
            {previewDocument?.name || 'Document'}
          </Typography>
          <IconButton
            aria-label="Close preview"
            onClick={closeDocumentPreview}
            sx={{ position: 'absolute', right: 12, top: 10 }}
          >
            <CloseIcon />
          </IconButton>
        </DialogTitle>
        <DialogContent dividers sx={{ p: 0, bgcolor: 'background.default' }}>
          {previewLoading && (
            <Box sx={{ minHeight: '65vh', display: 'grid', placeItems: 'center' }}>
              <Stack spacing={1.5} alignItems="center">
                <CircularProgress />
                <Typography color="text.secondary">Opening preview...</Typography>
              </Stack>
            </Box>
          )}

          {previewDocument?.url && previewType === 'image' && (
            <Box sx={{ width: '100%', height: '100%', minHeight: '75vh', display: previewLoading ? 'none' : 'grid', placeItems: 'center', p: 2 }}>
              <Box
                component="img"
                src={sourcePreviewUrl}
                alt={previewDocument.name || 'Document preview'}
                sx={{ maxWidth: '100%', maxHeight: '78vh', objectFit: 'contain' }}
              />
            </Box>
          )}

          {previewDocument?.url && previewType === 'pdf' && !mobilePdfPreview && (
            <Box
              component="iframe"
              title={previewDocument.name || 'PDF preview'}
              src={sourcePreviewUrl}
              sx={{ width: '100%', height: 'calc(100vh - 132px)', border: 0, display: previewLoading ? 'none' : 'block', bgcolor: 'background.paper' }}
            />
          )}

          {previewDocument?.url && mobilePdfPreview && (
            <Box sx={{ minHeight: '65vh', display: 'grid', placeItems: 'center', p: 3, textAlign: 'center' }}>
              <Stack spacing={2} alignItems="center">
                <DescriptionIcon sx={{ fontSize: 56, color: 'text.secondary' }} />
                <Box>
                  <Typography variant="h6">Open this PDF</Typography>
                  <Typography color="text.secondary">
                    Mobile browsers can block embedded PDF previews. Open it directly or download it.
                  </Typography>
                </Box>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ width: { xs: '100%', sm: 'auto' } }}>
                  <Button
                    variant="contained"
                    startIcon={<OpenInNewIcon />}
                    onClick={() => window.open(previewDocument.url, '_blank', 'noopener,noreferrer')}
                    fullWidth
                  >
                    Open PDF
                  </Button>
                  <Button variant="outlined" startIcon={<DownloadIcon />} onClick={() => downloadDocuments([previewDocument])} fullWidth>
                    Download
                  </Button>
                </Stack>
              </Stack>
            </Box>
          )}

          {previewDocument?.url && previewType === 'text' && (
            <Box
              component="iframe"
              title={previewDocument.name || 'Text preview'}
              src={sourcePreviewUrl}
              sx={{ width: '100%', height: 'calc(100vh - 132px)', border: 0, display: previewLoading ? 'none' : 'block', bgcolor: 'background.paper' }}
            />
          )}

          {previewDocument?.url && previewType === 'office' && (
            <Box
              component="iframe"
              title={previewDocument.name || 'Office preview'}
              src={officePreviewUrl}
              sx={{ width: '100%', height: 'calc(100vh - 132px)', border: 0, display: 'block', bgcolor: 'background.paper' }}
            />
          )}

          {previewDocument && previewType === 'download' && (
            <Box sx={{ minHeight: '65vh', display: 'grid', placeItems: 'center', p: 3, textAlign: 'center' }}>
              <Stack spacing={2} alignItems="center">
                <DescriptionIcon sx={{ fontSize: 56, color: 'text.secondary' }} />
                <Box>
                  <Typography variant="h6">Preview not available</Typography>
                  <Typography color="text.secondary">
                    Download this file to view it on your device.
                  </Typography>
                </Box>
                <Button variant="contained" startIcon={<DownloadIcon />} onClick={() => downloadDocuments([previewDocument])}>
                  Download
                </Button>
              </Stack>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          {previewDocument && (
            <Button startIcon={<DownloadIcon />} onClick={() => downloadDocuments([previewDocument])}>
              Download
            </Button>
          )}
          <Button variant="contained" onClick={closeDocumentPreview}>
            Close
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default DocumentsTab;
