import React from 'react';
import { Box, Breadcrumbs, Button, Checkbox, Chip, Fade, IconButton, List, ListItemButton, Paper, Stack, Typography } from '@mui/material';
import {
  Article as ArticleIcon,
  CloudUpload as CloudUploadIcon,
  CreateNewFolder as CreateFolderIcon,
  Delete as DeleteIcon,
  Description as DescriptionIcon,
  Download as DownloadIcon,
  Folder as FolderIcon,
  InsertDriveFile as FileIcon,
  OpenInNew as OpenInNewIcon,
} from '@mui/icons-material';
import { addDoc, collection, deleteDoc, doc, Timestamp } from 'firebase/firestore';
import { deleteObject, ref as storageRef } from 'firebase/storage';
import { toast } from 'react-toastify';
import { auth, db, storage } from '../firebase/config';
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
}

interface DocumentsTabProps {
  tripId: string;
  documents: TripDocument[];
}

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

const getItemTime = (item: TripDocument) => item.uploadedAt?.toDate().getTime() || 0;

const DocumentsTab: React.FC<DocumentsTabProps> = ({ tripId, documents }) => {
  const [currentFolderId, setCurrentFolderId] = React.useState<string | null>(null);
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(new Set());
  const currentUserEmail = auth.currentUser?.email || null;

  const folders = React.useMemo(
    () => documents.filter((item) => item.type === 'folder'),
    [documents]
  );

  const currentFolder = folders.find((folder) => folder.id === currentFolderId);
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
    .filter((folder) => (folder.parentId || null) === currentFolderId)
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''));

  const visibleDocuments = documents
    .filter((item) => item.type !== 'folder' && (item.folderId || null) === currentFolderId)
    .sort((a, b) => getItemTime(b) - getItemTime(a));

  const selectedDocuments = visibleDocuments.filter((item) => selectedIds.has(item.id));
  const deletableSelectedDocuments = selectedDocuments.filter((item) => item.uploadedBy && item.uploadedBy === currentUserEmail);

  const clearSelection = () => setSelectedIds(new Set());

  const uploadInput = (
    <input
      style={{ display: 'none' }}
      id="document-file-input"
      type="file"
      accept={DOCUMENT_ACCEPT}
      multiple
      onChange={(event) => {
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

  const openDocument = (item: TripDocument) => {
    if (!item.url) {
      toast.warn('Document is still loading');
      return;
    }
    if (!window.confirm('Open document?')) return;
    const opened = window.open(item.url, '_blank');
    if (opened) {
      opened.opener = null;
    } else {
      window.location.href = item.url;
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === visibleDocuments.length) {
      clearSelection();
      return;
    }
    setSelectedIds(new Set(visibleDocuments.map((item) => item.id)));
  };

  const downloadDocuments = async (items: TripDocument[]) => {
    const entries = items
      .filter((item) => item.url)
      .map((item) => ({ url: item.url || '', filename: item.name || `document-${item.id}` }));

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
        await downloadAsZip(entries, `${currentFolder?.name || 'documents'}.zip`);
      }
      clearSelection();
    } catch (error) {
      console.error('Document download failed', error);
      toast.error('Download failed');
    }
  };

  const deleteDocument = async (item: TripDocument) => {
    if (!item.uploadedBy || item.uploadedBy !== currentUserEmail) return;
    if (!window.confirm('Delete document?')) return;

    try {
      if (item.storagePath) {
        await deleteObject(storageRef(storage, item.storagePath)).catch((error) => {
          if ((error as { code?: string })?.code !== 'storage/object-not-found') throw error;
        });
      }
      await deleteDoc(doc(db, 'trips', tripId, 'documents', item.id));
      setSelectedIds((current) => {
        const next = new Set(current);
        next.delete(item.id);
        return next;
      });
    } catch (error) {
      console.error('Document delete failed', error);
      toast.error('Delete failed');
    }
  };

  const deleteSelected = async () => {
    if (deletableSelectedDocuments.length === 0) {
      toast.warn('No owned documents selected');
      return;
    }
    if (!window.confirm(`Delete ${deletableSelectedDocuments.length} document${deletableSelectedDocuments.length === 1 ? '' : 's'}?`)) return;

    for (const item of deletableSelectedDocuments) {
      try {
        if (item.storagePath) {
          await deleteObject(storageRef(storage, item.storagePath)).catch((error) => {
            if ((error as { code?: string })?.code !== 'storage/object-not-found') throw error;
          });
        }
        await deleteDoc(doc(db, 'trips', tripId, 'documents', item.id));
      } catch (error) {
        console.error('Document delete failed', item.id, error);
        toast.error('Some deletes failed');
      }
    }
    clearSelection();
  };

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
          <Button variant="outlined" startIcon={<CreateFolderIcon />} size="small" onClick={createFolder}>
            Folder
          </Button>
          <label htmlFor="document-file-input" style={{ display: 'inline-flex' }}>
            <Button component="span" variant="contained" startIcon={<CloudUploadIcon />} size="small">
              Upload
            </Button>
          </label>
        </Stack>
      </Box>

      {visibleDocuments.length > 0 && (
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 2 }}>
          <Button size="small" variant="outlined" onClick={toggleSelectAll}>
            {selectedIds.size === visibleDocuments.length ? 'Clear' : 'Select All'}
          </Button>
          <Button size="small" variant="contained" startIcon={<DownloadIcon />} disabled={selectedDocuments.length === 0} onClick={() => downloadDocuments(selectedDocuments)}>
            Download {selectedDocuments.length || ''}
          </Button>
          <Button size="small" color="error" variant="contained" startIcon={<DeleteIcon />} disabled={deletableSelectedDocuments.length === 0} onClick={deleteSelected}>
            Delete {deletableSelectedDocuments.length || ''}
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
              <FolderIcon color="primary" />
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>{folder.name || 'Folder'}</Typography>
                <Typography variant="caption" color="text.secondary">Folder</Typography>
              </Box>
            </ListItemButton>
          ))}

          {visibleDocuments.map((item, index) => {
            const canDelete = item.uploadedBy && item.uploadedBy === currentUserEmail;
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
                    {[getExtension(item.name), formatFileSize(item.size)].filter(Boolean).join(' - ')}
                  </Typography>
                </Box>
                <IconButton edge="end" aria-label="Download document" onClick={(event) => { event.stopPropagation(); downloadDocuments([item]); }}>
                  <DownloadIcon fontSize="small" />
                </IconButton>
                {canDelete && (
                  <IconButton edge="end" aria-label="Delete document" color="error" onClick={(event) => { event.stopPropagation(); deleteDocument(item); }}>
                    <DeleteIcon fontSize="small" />
                  </IconButton>
                )}
                <IconButton edge="end" aria-label="Open document">
                  <OpenInNewIcon fontSize="small" />
                </IconButton>
              </ListItemButton>
            );
          })}
        </List>
      )}
    </Box>
  );
};

export default DocumentsTab;
