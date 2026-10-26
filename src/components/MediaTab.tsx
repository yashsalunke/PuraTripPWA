import React, { useEffect, useRef, useMemo, useState } from 'react';
import { Typography, Box, Button, ImageList, ImageListItem, Checkbox, IconButton, Fade, Paper, useMediaQuery, Chip, Stack, Dialog, DialogContent, DialogTitle, DialogActions, TextField, FormControl, InputLabel, MenuItem, Select, Collapse, Alert, LinearProgress, CircularProgress } from '@mui/material';
import { PermMedia as PermMediaIcon, Download as DownloadIcon, Sort as SortIcon, SortByAlpha as SortByAlphaIcon, Group as GroupIcon, Clear as ClearIcon, CloudUpload as CloudUploadIcon, Delete as DeleteIcon, PlayCircleFilled as PlayIcon, Close as CloseIcon, History as HistoryIcon, Storage as StorageIcon, FilterList as FilterListIcon, Edit as EditIcon, Pause as PauseIcon, PlayArrow as PlayArrowIcon, Cancel as CancelIcon, ExpandMore as ExpandMoreIcon } from '@mui/icons-material';
import { alpha, useTheme } from '@mui/material/styles';
import { convertHeicToJpeg, fetchOriginalMediaBlob, UploadManager, PHOTO_THUMBNAIL_VERSION, VIDEO_THUMBNAIL_VERSION } from '../services/UploadManager';
import { doc, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { buildMediaView, dedupeMedia, type MediaDateFilter, type MediaGroup, type MediaItem as Photo, type MediaSort, type MediaTypeFilter } from '../features/media/mediaView';
import type { DownloadProgress } from '../utils/zipDownload';
import MobilePrimaryAction from './MobilePrimaryAction';
import ResponsiveFormDialog from './ResponsiveFormDialog';
import { runWriteOnce } from '../utils/writeGate';

interface MediaTabProps {
  tripId: string;
  photos: Photo[];
  deletedPhotos: Photo[];
  totalMediaCount?: number;
  selectionMode: boolean;
  selectedPhotos: Set<string>;
  sortBy: MediaSort;
  sortOrder: 'asc' | 'desc';
  groupBy: MediaGroup;
  onToggleSelectionMode: () => void;
  onClearSelection: () => void;
  onSelectAll: (visibleIds?: string[]) => void;
  onPhotoSelect: (photoId: string) => void;
  onBulkDownload: (selectedMedia?: Photo[], onProgress?: (progress: DownloadProgress) => void, onControls?: (controls: import('../utils/zipDownload').DownloadControls | null) => void) => Promise<{ failedMediaIds?: string[] } | void>;
  onBulkDelete: (selectedMedia?: Photo[]) => void;
  onRestoreMedia: (photo: Photo) => Promise<void>;
  onRestoreMediaBulk: (photos: Photo[]) => Promise<void>;
  onPermanentDeleteMedia: (photos: Photo[]) => Promise<void>;
  onSort: (sortType: 'date' | 'size' | 'uploadedBy') => void;
  onGroup: (groupType: 'date' | 'uploadedBy') => void;
  onClearSortAndGroup: () => void;
  onDownload: (url: string, filename: string) => void;
  getUserName: (email: string) => string;
  hasMoreMedia: boolean;
  loadingMoreMedia: boolean;
  onLoadMore: () => void;
}

const MEDIA_PAGE_BLOCK_SIZE = 48;
const isHeicMedia = (photo: Photo) => /\.(heic|heif)(?:$|[?#])/i.test(`${photo.name || ''} ${photo.storagePath || ''} ${photo.url || ''}`) || /heic|heif/i.test(photo.type || '');

const MediaTab: React.FC<MediaTabProps> = ({
  tripId,
  photos,
  deletedPhotos,
  selectionMode,
  selectedPhotos,
  sortBy,
  sortOrder,
  groupBy,
  onToggleSelectionMode: _onToggleSelectionMode,
  onClearSelection,
  onSelectAll,
  onPhotoSelect,
  onBulkDownload,
  onBulkDelete,
  onRestoreMedia,
  onRestoreMediaBulk,
  onPermanentDeleteMedia,
  onSort,
  onGroup,
  onClearSortAndGroup,
  onDownload,
  getUserName,
  hasMoreMedia,
  loadingMoreMedia,
  onLoadMore,
}) => {
  const theme = useTheme();
  const isSmallScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const isMediumScreen = useMediaQuery(theme.breakpoints.down('md'));
  const imageListCols = isSmallScreen ? 2 : isMediumScreen ? 3 : 4;

  const thumbnailBackfillIdsRef = useRef<Set<string>>(new Set());
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const [thumbnailFailures, setThumbnailFailures] = useState<Set<string>>(new Set());
  const [thumbnailRepairStatus, setThumbnailRepairStatus] = useState({ running: false, completed: 0, total: 0 });
  const [previewMedia, setPreviewMedia] = useState<Photo | null>(null);
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [metadataMedia, setMetadataMedia] = useState<Photo | null>(null);
  const [metadataCaption, setMetadataCaption] = useState('');
  const [metadataTags, setMetadataTags] = useState('');
  const [metadataAlbum, setMetadataAlbum] = useState('');
  const [metadataLocation, setMetadataLocation] = useState('');
  const [metadataFavorite, setMetadataFavorite] = useState(false);
  const [typeFilter, setTypeFilter] = useState<MediaTypeFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [uploaderFilter, setUploaderFilter] = useState('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [dateFilter, setDateFilter] = useState<MediaDateFilter>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [minSizeMb, setMinSizeMb] = useState('');
  const [maxSizeMb, setMaxSizeMb] = useState('');
  const [showUploadHistory, setShowUploadHistory] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [mediaToolsOpen, setMediaToolsOpen] = useState(false);
  const [filterToolsOpen, setFilterToolsOpen] = useState(false);
  const [recycleBinOpen, setRecycleBinOpen] = useState(false);
  const [selectedDeletedPhotos, setSelectedDeletedPhotos] = useState<Set<string>>(new Set());

  useEffect(() => {
    const availableIds = new Set(deletedPhotos.map((photo) => photo.id));
    setSelectedDeletedPhotos((current) => new Set(Array.from(current).filter((id) => availableIds.has(id))));
  }, [deletedPhotos]);
  const [uploadHistoryTick, setUploadHistoryTick] = useState(0);
  const [downloadDialogOpen, setDownloadDialogOpen] = useState(false);
  const [downloadProgress, setDownloadProgress] = useState<DownloadProgress | null>(null);
  const [downloadError, setDownloadError] = useState('');
  const [singleDownloadId, setSingleDownloadId] = useState('');
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<number | null>(null);

  const clearLongPress = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const handleMediaTouchStart = (photoId: string) => {
    if (selectionMode) return;
    clearLongPress();
    longPressTimerRef.current = window.setTimeout(() => {
      _onToggleSelectionMode();
      onPhotoSelect(photoId);
      longPressTimerRef.current = null;
    }, 550);
  };

  const handleDirectMediaSelect = (photoId: string) => {
    if (!selectionMode) _onToggleSelectionMode();
    onPhotoSelect(photoId);
  };

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(`puratrip-media-filters-${tripId}`);
      if (!saved) return;
      const parsed = JSON.parse(saved) as Partial<{ searchQuery: string; typeFilter: typeof typeFilter; uploaderFilter: string; favoritesOnly: boolean; dateFilter: typeof dateFilter; fromDate: string; toDate: string; minSizeMb: string; maxSizeMb: string }>;
      if (typeof parsed.searchQuery === 'string') setSearchQuery(parsed.searchQuery);
      if (parsed.typeFilter === 'all' || parsed.typeFilter === 'photo' || parsed.typeFilter === 'video') setTypeFilter(parsed.typeFilter);
      if (typeof parsed.uploaderFilter === 'string') setUploaderFilter(parsed.uploaderFilter);
      if (typeof parsed.favoritesOnly === 'boolean') setFavoritesOnly(parsed.favoritesOnly);
      if (parsed.dateFilter === 'all' || parsed.dateFilter === 'today' || parsed.dateFilter === '7days' || parsed.dateFilter === '30days') setDateFilter(parsed.dateFilter);
      if (typeof parsed.fromDate === 'string') setFromDate(parsed.fromDate);
      if (typeof parsed.toDate === 'string') setToDate(parsed.toDate);
      if (typeof parsed.minSizeMb === 'string') setMinSizeMb(parsed.minSizeMb);
      if (typeof parsed.maxSizeMb === 'string') setMaxSizeMb(parsed.maxSizeMb);
    } catch { /* Ignore malformed local filter state. */ }
  }, [tripId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(`puratrip-media-filters-${tripId}`, JSON.stringify({ searchQuery, typeFilter, uploaderFilter, favoritesOnly, dateFilter, fromDate, toDate, minSizeMb, maxSizeMb }));
    } catch { /* Local persistence is optional. */ }
  }, [dateFilter, favoritesOnly, fromDate, maxSizeMb, minSizeMb, searchQuery, toDate, tripId, typeFilter, uploaderFilter]);

  useEffect(() => {
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel || !hasMoreMedia || loadingMoreMedia) return;

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) onLoadMore();
    }, { rootMargin: '500px' });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreMedia, loadingMoreMedia, onLoadMore]);

  useEffect(() => {
    const interval = window.setInterval(() => setUploadHistoryTick((value) => value + 1), 1500);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (photos.some(isHeicMedia)) void import('heic2any');
  }, [photos]);

  const getSortedAndGroupedPhotos = useMemo(() => {
    return buildMediaView(photos, { searchQuery, typeFilter, uploaderFilter, favoritesOnly, dateFilter, fromDate, toDate, minSizeMb, maxSizeMb, sortBy, sortOrder, groupBy, getUserName });
  }, [dateFilter, favoritesOnly, fromDate, getUserName, groupBy, maxSizeMb, minSizeMb, photos, searchQuery, sortBy, sortOrder, toDate, typeFilter, uploaderFilter]);

  // Helper to compute currently visible photo ids (used by Select All and counts)
  const getVisibleIds = () => {
    const result = getSortedAndGroupedPhotos;
    const ids = Array.isArray(result)
      ? result.map(p => p.id)
      : Object.keys(result).reduce((acc: string[], k) => acc.concat(result[k].map(p => p.id)), []);
    return Array.from(new Set(ids));
  };

  const getKnownPhotos = () => {
    return dedupeMedia(photos);
  };

  const getKnownAllIds = () => {
    return getKnownPhotos().map((photo) => photo.id);
  };

  useEffect(() => {
    if (!tripId) return;

    const allMediaNeedingThumbnails = getKnownPhotos()
      .filter((photo) => (
        photo.url
        && !thumbnailBackfillIdsRef.current.has(photo.id)
        && (
          !photo.thumbnailUrl
          || photo.thumbnailVersion !== (photo.type === 'video' ? VIDEO_THUMBNAIL_VERSION : PHOTO_THUMBNAIL_VERSION)
        )
      ));
    const mediaNeedingThumbnails = allMediaNeedingThumbnails.slice(0, 4);

    if (mediaNeedingThumbnails.length === 0) return;

    mediaNeedingThumbnails.forEach((photo) => thumbnailBackfillIdsRef.current.add(photo.id));
    setThumbnailRepairStatus((current) => ({ running: true, completed: current.completed, total: Math.max(current.total, allMediaNeedingThumbnails.length) }));
    let cancelled = false;

    const backfill = async () => {
      for (const photo of mediaNeedingThumbnails) {
        if (cancelled) return;
        try {
          await UploadManager.createThumbnailForExistingMedia(tripId, photo);
        } catch (error) {
          console.error('Failed to backfill media thumbnail', photo.id, error);
          thumbnailBackfillIdsRef.current.delete(photo.id);
          setThumbnailFailures((current) => new Set(current).add(photo.id));
        } finally {
          setThumbnailRepairStatus((current) => ({ ...current, completed: current.completed + 1 }));
        }
      }
      if (!cancelled) setThumbnailRepairStatus((current) => ({ ...current, running: false }));
    };

    backfill();

    return () => {
      cancelled = true;
    };
  }, [tripId, photos]);

  const retryThumbnail = async (photo: Photo) => {
    setThumbnailFailures((current) => {
      const next = new Set(current);
      next.delete(photo.id);
      return next;
    });
    thumbnailBackfillIdsRef.current.delete(photo.id);
    thumbnailBackfillIdsRef.current.add(photo.id);
    try {
      await UploadManager.createThumbnailForExistingMedia(tripId, photo);
    } catch {
      thumbnailBackfillIdsRef.current.delete(photo.id);
      setThumbnailFailures((current) => new Set(current).add(photo.id));
    }
  };

  useEffect(() => {
    let cancelled = false;
    let objectUrl = '';
    setPreviewUrl(previewMedia && isHeicMedia(previewMedia) ? (previewMedia.thumbnailUrl || '') : '');
    setPreviewLoading(Boolean(previewMedia && isHeicMedia(previewMedia)));
    if (!previewMedia) return () => undefined;
    const mediaWithOriginal = previewMedia as Photo & { originalUrl?: string };
    const preferredUrl = mediaWithOriginal.originalUrl || previewMedia.url;
    const isHeic = isHeicMedia(previewMedia);
    if (!isHeic) {
      setPreviewLoading(false);
      setPreviewUrl(preferredUrl);
      return () => { cancelled = true; };
    }
    const loadPreview = async () => {
      try {
        const sourceBlob = await fetchOriginalMediaBlob(tripId, previewMedia);
        const jpegBlob = await convertHeicToJpeg(sourceBlob, previewMedia.name, `preview:${previewMedia.id}`);
        if (!cancelled) {
          objectUrl = URL.createObjectURL(jpegBlob);
          setPreviewUrl(objectUrl);
          setPreviewLoading(false);
        }
      } catch (error) {
        console.error('Could not prepare HEIC preview', error);
        if (!cancelled) setPreviewLoading(false);
      }
    };
    void loadPreview();
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [previewMedia, tripId]);

  const openMetadataEditor = (photo: Photo) => {
    setMetadataMedia(photo);
    setMetadataCaption(photo.caption || '');
    setMetadataTags((photo.tags || []).join(', '));
    setMetadataAlbum(photo.album || '');
    setMetadataLocation(photo.location || '');
    setMetadataFavorite(Boolean(photo.favorite));
  };

  const saveMetadata = async () => {
    if (!metadataMedia) return;
    await runWriteOnce(`media-metadata:${tripId}:${metadataMedia.id}`, () => updateDoc(doc(db, 'trips', tripId, 'photos', metadataMedia.id), {
      caption: metadataCaption.trim(),
      tags: metadataTags.split(',').map((tag) => tag.trim()).filter(Boolean).slice(0, 30),
      album: metadataAlbum.trim(),
      location: metadataLocation.trim(),
      favorite: metadataFavorite,
    }));
    setMetadataMedia(null);
  };

  const getSelectedMedia = () => {
    const mediaById = new Map(getKnownPhotos().map((photo) => [photo.id, photo]));
    return Array.from(selectedPhotos)
      .map((photoId) => mediaById.get(photoId))
      .filter((photo): photo is Photo => Boolean(photo));
  };

  const hasActiveFilters = Boolean(searchQuery.trim())
    || typeFilter !== 'all'
    || uploaderFilter !== 'all'
    || favoritesOnly
    || dateFilter !== 'all'
    || Boolean(fromDate || toDate || minSizeMb || maxSizeMb);
  const selectionTargetIds = hasActiveFilters ? getVisibleIds() : getKnownAllIds();
  const selectedTargetCount = selectionTargetIds.filter((id) => selectedPhotos.has(id)).length;
  const allTargetSelected = selectionTargetIds.length > 0
    && selectedTargetCount === selectionTargetIds.length;

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA' || target?.isContentEditable) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a' && selectionMode) {
        event.preventDefault();
        onSelectAll(hasActiveFilters ? selectionTargetIds : undefined);
      } else if (event.key === 'Escape' && selectedPhotos.size > 0) {
        onClearSelection();
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [hasActiveFilters, onClearSelection, onSelectAll, selectedPhotos.size, selectionMode, selectionTargetIds]);

  const handleSelectAllMedia = () => {
    onSelectAll(hasActiveFilters ? selectionTargetIds : undefined);
  };

  const getDownloadFilename = (photo: Photo) => {
    if (photo.name) return photo.name;
    const extension = photo.type === 'video' ? 'mp4' : 'jpg';
    return `trip-media-${photo.id}.${extension}`;
  };

  const getPreviewUrl = (photo: Photo) => {
    if (photo.thumbnailUrl) return photo.thumbnailUrl;
    if (isHeicMedia(photo)) return '';
    return photo.type === 'video' ? '' : photo.url;
  };

  const getFullPreviewUrl = (photo: Photo) => {
    if (isHeicMedia(photo)) return previewUrl;
    return previewUrl || (photo as Photo & { originalUrl?: string }).originalUrl || photo.url;
  };

  const openMediaPreview = (photo: Photo) => {
    if (!selectionMode) setPreviewMedia(photo);
  };

  const visibleMediaCount = getVisibleIds().length;
  const totalMediaCount = photos.length;
  const uploaderOptions = useMemo(() => Array.from(new Set(photos.map((photo) => photo.uploadedBy).filter(Boolean)))
    .sort((a, b) => getUserName(a).localeCompare(getUserName(b))), [getUserName, photos]);
  const storageSummary = useMemo(() => {
    const byUploader = new Map<string, number>();
    const byType = new Map<string, number>();
    let total = 0;
    photos.forEach((photo) => {
      const size = photo.size || 0;
      total += size;
      byUploader.set(photo.uploadedBy, (byUploader.get(photo.uploadedBy) || 0) + size);
      byType.set(photo.type, (byType.get(photo.type) || 0) + size);
    });
    return { total, byUploader: Array.from(byUploader.entries()).sort((a, b) => b[1] - a[1]), byType: Array.from(byType.entries()).sort((a, b) => b[1] - a[1]) };
  }, [photos]);
  const uploadHistory = useMemo(() => UploadManager.getBatchSummaries().filter((batch) => batch.tripId === tripId), [tripId, uploadHistoryTick]);
  const formatBytes = (bytes: number) => bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
  const selectedMediaForDownload = getSelectedMedia();
  const selectedDownloadSize = selectedMediaForDownload.reduce((total, photo) => total + (photo.size || 0), 0);
  const mobileLike = useMediaQuery('(pointer: coarse)');
  const openDownloadDialog = () => {
    setDownloadError('');
    setDownloadProgress(null);
    setDownloadDialogOpen(true);
  };
  const [downloadControls, setDownloadControls] = useState<import('../utils/zipDownload').DownloadControls | null>(null);
  const [downloadPaused, setDownloadPaused] = useState(false);
  const [downloadExpanded, setDownloadExpanded] = useState(false);
  const [downloadHistory, setDownloadHistory] = useState<import('../utils/zipDownload').DownloadHistoryEntry[]>([]);
  const [pendingDownloads, setPendingDownloads] = useState<import('../utils/zipDownload').PendingDownload[]>([]);
  const [downloadHistoryOpen, setDownloadHistoryOpen] = useState(false);
  const [downloadQueueOpen, setDownloadQueueOpen] = useState(false);
  const [failedDownloadIds, setFailedDownloadIds] = useState<string[]>([]);
  useEffect(() => { void import('../utils/zipDownload').then(({ getDownloadHistory, getPendingDownloads }) => { setDownloadHistory(getDownloadHistory()); setPendingDownloads(getPendingDownloads()); }); }, []);
  useEffect(() => {
    const handler = (event: MessageEvent<{ type?: string; action?: string }>) => {
      if (event.data?.type === 'media-download-resume') {
        void import('../utils/zipDownload').then(({ getPendingDownloads }) => setPendingDownloads(getPendingDownloads()));
        return;
      }
      if (event.data?.type !== 'media-download-control' || !downloadControls) return;
      if (event.data.action === 'pause') { downloadControls.pause(); setDownloadPaused(true); }
      if (event.data.action === 'resume') { downloadControls.resume(); setDownloadPaused(false); }
      if (event.data.action === 'cancel') downloadControls.cancel();
    };
    navigator.serviceWorker?.addEventListener('message', handler);
    return () => navigator.serviceWorker?.removeEventListener('message', handler);
  }, [downloadControls]);
  const startSelectedDownload = async (mediaToDownload: Photo[] = selectedMediaForDownload) => {
    setDownloadError('');
    setDownloadExpanded(false);
    const expectedBytes = mediaToDownload.reduce((total, media) => total + (media.size || 0), 0);
    try {
      const estimate = await navigator.storage?.estimate?.();
      if (estimate?.quota && estimate.usage && expectedBytes > estimate.quota - estimate.usage) {
        setDownloadError('Your device does not have enough free browser storage to prepare this download. Free space or download fewer files.');
        return;
      }
    } catch { /* storage estimation is optional */ }
    const notifyDownloadStart = async () => {
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        try { await Notification.requestPermission(); } catch { /* notification permission is optional */ }
      }
      const { emitDownloadProgress } = await import('../utils/zipDownload');
      emitDownloadProgress({ stage: 'downloading', done: 0, total: mediaToDownload.length, percent: 0 });
    };
    void notifyDownloadStart();
    setDownloadProgress({ stage: 'downloading', done: 0, total: mediaToDownload.length, percent: 0 });
    try {
      const result = await onBulkDownload(mediaToDownload, (progress) => { setDownloadProgress(progress); setDownloadPaused(progress.stage === 'paused'); }, setDownloadControls);
      setFailedDownloadIds(result?.failedMediaIds || []);
      if (result?.failedMediaIds?.length) {
        setDownloadProgress(null);
        setDownloadControls(null);
        setDownloadError(`${result.failedMediaIds.length} file${result.failedMediaIds.length === 1 ? '' : 's'} could not be downloaded.`);
        return;
      }
      setDownloadDialogOpen(false);
      setDownloadProgress(null);
      setDownloadControls(null);
      void import('../utils/zipDownload').then(({ getDownloadHistory }) => setDownloadHistory(getDownloadHistory()));
    } catch (error) {
      setDownloadProgress(null);
      setDownloadControls(null);
      setDownloadError((error as DOMException)?.name === 'AbortError' ? 'Download cancelled. Your selection is still available.' : 'The download could not be prepared. Try selecting fewer items.');
    }
  };
  const downloadSingleMedia = async (photo: Photo) => {
    setSingleDownloadId(photo.id);
    try {
      await onDownload(photo.url, getDownloadFilename(photo));
    } finally {
      setSingleDownloadId('');
    }
  };


  const uploadInput = (
    <input
      style={{ display: 'none' }}
      ref={uploadInputRef}
      id="media-file-input"
      type="file"
      accept="image/*,video/*,.heic,.heif"
      multiple
      onChange={(e) => {
        const files = e.target.files;
        if (!files) return;
        try {
          UploadManager.startBatchUpload(tripId, Array.from(files));
        } catch (err) {
          console.error('Upload batch start failed', err);
        }
        (e.target as HTMLInputElement).value = '';
      }}
    />
  );

  // Keep the standard empty state, but render the header so the recycle-bin
  // control remains visible even when there is no active or deleted media.
  if (photos.length === 0 && deletedPhotos.length === 0) {
    return (
      <Box sx={{ pb: { xs: 12, md: 0 } }}>
        <Fade in={true}>
          <Paper elevation={2} sx={{ p: { xs: 3, sm: 4, md: 6 }, textAlign: 'center', borderRadius: { xs: 2, md: 4 }, bgcolor: 'background.paper', border: '2px dashed', borderColor: 'divider' }}>
          {uploadInput}
          <PermMediaIcon sx={{ fontSize: 64, color: 'text.secondary', mb: 3 }} />
          <Typography variant="h5" color="text.secondary" sx={{ mb: 2 }}>
            No media yet
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
            Upload photos and videos so the whole group can relive the trip together.
          </Typography>
          <Box component="label" htmlFor="media-file-input" sx={{ display: { xs: 'none', md: 'inline-flex' } }}>
            <Button
              component="span"
              variant="contained"
              startIcon={<CloudUploadIcon />}
            >
              Upload Media
            </Button>
          </Box>
          </Paper>
        </Fade>
        <MobilePrimaryAction label="Upload Media" icon={<CloudUploadIcon sx={{ mr: 1 }} />} onClick={() => uploadInputRef.current?.click()} />
      </Box>
    );
  }

  return (
    <Box sx={{ pb: { xs: 12, md: 0 } }}>
      <Box sx={{ mb: { xs: 2, md: 3 }, display: 'flex', alignItems: { xs: 'stretch', sm: 'center' }, justifyContent: 'space-between', flexDirection: { xs: 'column', sm: 'row' }, flexWrap: 'wrap', gap: { xs: 1.5, md: 2 } }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ xs: 'flex-start', sm: 'center' }}>
          <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center', fontWeight: 600 }}>
            <PermMediaIcon sx={{ mr: 2, color: 'primary.main' }} />
            Media
          </Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {photos.length > 0 && <Chip size="small" color="primary" variant="outlined" label={`${totalMediaCount} media`} />}
            {photos.length > 0 && (sortBy || groupBy) && <Chip size="small" color="secondary" variant="outlined" label={`${visibleMediaCount} shown`} />}
            <Button size="small" variant="outlined" startIcon={<DeleteIcon />} onClick={() => setRecycleBinOpen(true)} disabled={deletedPhotos.length === 0}>
              Recycle bin{deletedPhotos.length > 0 ? ` (${deletedPhotos.length})` : ''}
            </Button>
          </Stack>
        </Stack>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'auto auto auto' }, alignItems: 'center', justifyContent: { xs: 'stretch', sm: 'flex-end' }, gap: 1, width: { xs: '100%', sm: 'auto' } }}>
          {uploadInput}

          <Box component="label" htmlFor="media-file-input" sx={{ display: { xs: 'none', md: 'inline-flex' }, width: '100%' }}>
            <Button
              component="span"
              variant="contained"
              startIcon={<CloudUploadIcon />}
              size="small"
              fullWidth
            >
              Upload
            </Button>
          </Box>

          {!selectionMode && visibleMediaCount > 0 && (
            <Button variant="outlined" startIcon={<DownloadIcon />} size="small" onClick={() => { setDownloadDialogOpen(true); void startSelectedDownload(photos.filter((photo) => getVisibleIds().includes(photo.id))); }}>
              Download all visible
            </Button>
          )}

          {photos.length > 0 && selectionMode && selectedPhotos.size > 0 && (
            <Button
              variant="contained"
              startIcon={<DownloadIcon />}
              onClick={openDownloadDialog}
              size="small"
              disabled={selectedPhotos.size === 0}
              sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
            >
              Download Selected ({selectedPhotos.size})
            </Button>
          )}

          {photos.length > 0 && selectionMode && selectedPhotos.size > 0 && (
            <Button
              variant="text"
              onClick={onClearSelection}
              size="small"
              aria-label="Clear selected media"
              sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
            >
              Clear selection
            </Button>
          )}

          {photos.length > 0 && selectionMode && selectedPhotos.size > 0 && (
            <Button
              variant="contained"
              color="error"
              startIcon={<DeleteIcon />}
              onClick={() => onBulkDelete(getSelectedMedia())}
              size="small"
              disabled={selectedPhotos.size === 0}
              sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
            >
              Delete Selected ({selectedPhotos.size})
            </Button>
          )}

          <Button
            sx={photos.length === 0 ? { display: 'none' } : undefined}
            variant={selectionMode ? "outlined" : "contained"}
            onClick={_onToggleSelectionMode}
            size="small"
            fullWidth
          >
            {selectionMode ? 'Cancel Selection' : 'Select Media'}
          </Button>
        </Box>
      </Box>

      {photos.length === 0 && (
        <Paper elevation={2} sx={{ p: 6, mb: 2, textAlign: 'center', borderRadius: 4, bgcolor: 'background.paper', border: '2px dashed', borderColor: 'divider' }}>
          <PermMediaIcon sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
          <Typography variant="h5" color="text.secondary" sx={{ mb: 1 }}>No active media</Typography>
          <Typography color="text.secondary">Upload new media or open the recycle bin to restore deleted items.</Typography>
      </Paper>
      )}

      <Button size="small" variant={mediaToolsOpen || sortBy || groupBy ? 'contained' : 'outlined'} startIcon={<SortIcon />} onClick={() => setMediaToolsOpen(true)} sx={{ display: photos.length === 0 ? 'none' : { xs: 'inline-flex', lg: 'none' }, width: 'fit-content', mb: 1.5 }}>
        Sort & group{sortBy || groupBy ? ' • Active' : ''}
      </Button>
      <Dialog open={mediaToolsOpen} onClose={() => setMediaToolsOpen(false)} fullWidth maxWidth="sm" sx={{ display: { xs: 'block', lg: 'none' }, '& .MuiDialog-container': { alignItems: 'flex-end' }, '& .MuiDialog-paper': { m: 0, borderRadius: '18px 18px 0 0', width: '100%' } }}>
        <DialogTitle>Sort and group media</DialogTitle>
        <DialogContent>
          <Stack spacing={1.5} sx={{ pt: 1 }}>
            <Typography variant="subtitle2">Sort by</Typography>
            <Stack direction="row" flexWrap="wrap" gap={1}>{[['date', 'Date', <SortIcon key="date" />], ['size', 'Size', <SortByAlphaIcon key="size" />], ['uploadedBy', 'Uploader', <SortByAlphaIcon key="uploader" />]].map(([value, label, icon]) => <Button key={String(value)} size="small" variant={sortBy === value ? 'contained' : 'outlined'} startIcon={icon} onClick={() => onSort(value as 'date' | 'size' | 'uploadedBy')}>{label} {sortBy === value && (sortOrder === 'asc' ? '↑' : '↓')}</Button>)}</Stack>
            <Typography variant="subtitle2">Group by</Typography>
            <Stack direction="row" flexWrap="wrap" gap={1}><Button size="small" variant={groupBy === 'date' ? 'contained' : 'outlined'} startIcon={<GroupIcon />} onClick={() => onGroup('date')}>Date</Button><Button size="small" variant={groupBy === 'uploadedBy' ? 'contained' : 'outlined'} startIcon={<GroupIcon />} onClick={() => onGroup('uploadedBy')}>Uploader</Button>{(sortBy || groupBy) && <Button size="small" variant="text" startIcon={<ClearIcon />} onClick={onClearSortAndGroup}>Clear</Button>}</Stack>
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={() => setMediaToolsOpen(false)}>Done</Button></DialogActions>
      </Dialog>
      <Dialog open={filterToolsOpen} onClose={() => setFilterToolsOpen(false)} fullWidth maxWidth="sm" sx={{ display: { xs: 'block', lg: 'none' }, '& .MuiDialog-container': { alignItems: 'flex-end' }, '& .MuiDialog-paper': { m: 0, borderRadius: '18px 18px 0 0', width: '100%' } }}>
        <DialogTitle>Filter media</DialogTitle>
        <DialogContent>
          <Stack spacing={1.25} sx={{ pt: 1 }}>
            <TextField size="small" label="Search media" value={searchQuery} onChange={(event) => setSearchQuery(event.target.value)} fullWidth />
            <Stack direction="row" flexWrap="wrap" gap={1}><Button size="small" variant={typeFilter === 'all' ? 'contained' : 'outlined'} onClick={() => setTypeFilter('all')}>All</Button><Button size="small" variant={typeFilter === 'photo' ? 'contained' : 'outlined'} onClick={() => setTypeFilter('photo')}>Photos</Button><Button size="small" variant={typeFilter === 'video' ? 'contained' : 'outlined'} onClick={() => setTypeFilter('video')}>Videos</Button><Button size="small" variant={favoritesOnly ? 'contained' : 'outlined'} onClick={() => setFavoritesOnly((current) => !current)}>Favorites</Button></Stack>
            <FormControl size="small" fullWidth><InputLabel id="mobile-media-uploader-filter-label">Uploader</InputLabel><Select labelId="mobile-media-uploader-filter-label" label="Uploader" value={uploaderFilter} onChange={(event) => setUploaderFilter(String(event.target.value))}><MenuItem value="all">All uploaders</MenuItem>{uploaderOptions.map((uploader) => <MenuItem key={uploader} value={uploader}>{getUserName(uploader)}</MenuItem>)}</Select></FormControl>
            <Typography variant="subtitle2">Date</Typography>
            <Stack direction="row" flexWrap="wrap" gap={1}>{([['all', 'Any date'], ['today', 'Today'], ['7days', '7 days'], ['30days', '30 days']] as Array<[typeof dateFilter, string]>).map(([value, label]) => <Button key={value} size="small" variant={dateFilter === value ? 'contained' : 'outlined'} onClick={() => setDateFilter(value)}>{label}</Button>)}</Stack>
            <Stack direction="row" spacing={1}><TextField size="small" type="date" label="From" value={fromDate} onChange={(event) => setFromDate(event.target.value)} InputLabelProps={{ shrink: true }} fullWidth /><TextField size="small" type="date" label="To" value={toDate} onChange={(event) => setToDate(event.target.value)} InputLabelProps={{ shrink: true }} fullWidth /></Stack>
            <Stack direction="row" spacing={1}><TextField size="small" type="number" label="Min MB" value={minSizeMb} onChange={(event) => setMinSizeMb(event.target.value)} inputProps={{ min: 0, step: 0.1 }} fullWidth /><TextField size="small" type="number" label="Max MB" value={maxSizeMb} onChange={(event) => setMaxSizeMb(event.target.value)} inputProps={{ min: 0, step: 0.1 }} fullWidth /></Stack>
          </Stack>
        </DialogContent>
        <DialogActions><Button onClick={() => setFilterToolsOpen(false)}>Done</Button></DialogActions>
      </Dialog>
      <Box sx={{ mb: { xs: 2, md: 3 }, display: photos.length === 0 ? 'none' : { xs: 'none', lg: 'grid' }, gridTemplateColumns: '1fr auto', alignItems: 'center', gap: { xs: 1.5, md: 2 } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Typography variant="body2" sx={{ width: { xs: '100%', sm: 'auto' }, mr: { sm: 1 }, fontWeight: 700 }}>Sort by</Typography>
          <Button
            size="small"
            variant={sortBy === 'date' ? 'contained' : 'outlined'}
            onClick={() => onSort('date')}
            startIcon={<SortIcon />}
            sx={{ minWidth: 'auto' }}
          >
            Date {sortBy === 'date' && (sortOrder === 'asc' ? '↑' : '↓')}
          </Button>
          <Button
            size="small"
            variant={sortBy === 'size' ? 'contained' : 'outlined'}
            onClick={() => onSort('size')}
            startIcon={<SortByAlphaIcon />}
            sx={{ minWidth: 'auto' }}
          >
            Size {sortBy === 'size' && (sortOrder === 'asc' ? '↑' : '↓')}
          </Button>
          <Button
            size="small"
            variant={sortBy === 'uploadedBy' ? 'contained' : 'outlined'}
            onClick={() => onSort('uploadedBy')}
            startIcon={<SortByAlphaIcon />}
            sx={{ minWidth: 'auto' }}
          >
            Uploader {sortBy === 'uploadedBy' && (sortOrder === 'asc' ? '↑' : '↓')}
          </Button>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Typography variant="body2" sx={{ width: { xs: '100%', sm: 'auto' }, mr: { sm: 1 }, fontWeight: 700 }}>Group by</Typography>
          <Button
            size="small"
            variant={groupBy === 'date' ? 'contained' : 'outlined'}
            onClick={() => onGroup('date')}
            startIcon={<GroupIcon />}
            sx={{ minWidth: 'auto' }}
          >
            Date
          </Button>
          <Button
            size="small"
            variant={groupBy === 'uploadedBy' ? 'contained' : 'outlined'}
            onClick={() => onGroup('uploadedBy')}
            startIcon={<GroupIcon />}
            sx={{ minWidth: 'auto' }}
          >
            Uploader
          </Button>
          {(sortBy || groupBy) && (
            <Button
              size="small"
              variant="text"
              onClick={onClearSortAndGroup}
              startIcon={<ClearIcon />}
              sx={{ minWidth: 'auto' }}
            >
              Clear
            </Button>
          )}
        </Box>
      </Box>

      <Button
        size="small"
        variant={showFilters || hasActiveFilters ? 'contained' : 'outlined'}
        startIcon={<FilterListIcon />}
        aria-expanded={showFilters}
        aria-controls="media-filters-panel"
        onClick={() => {
          if (window.matchMedia('(min-width: 900px)').matches) setShowFilters((current) => !current);
           else setFilterToolsOpen(true);
        }}
         sx={{ display: photos.length === 0 ? 'none' : { xs: 'inline-flex', lg: 'none' }, width: 'fit-content', mt: 0, ml: 1.5, mb: 1.5 }}
      >
        {showFilters ? 'Hide filters' : 'Show filters'}{hasActiveFilters ? ' • Active' : ''}
      </Button>
      <Collapse in={showFilters} unmountOnExit>
      <Box id="media-filters-panel" sx={{ mb: { xs: 2, md: 3 }, display: { xs: 'none', sm: 'flex' }, alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
        <TextField
          size="small"
          label="Search media"
          value={searchQuery}
          onChange={(event) => setSearchQuery(event.target.value)}
          sx={{ minWidth: { xs: '100%', sm: 240 } }}
        />
        <Button size="small" variant={typeFilter === 'all' ? 'contained' : 'outlined'} onClick={() => setTypeFilter('all')}>All</Button>
        <Button size="small" variant={typeFilter === 'photo' ? 'contained' : 'outlined'} onClick={() => setTypeFilter('photo')}>Photos</Button>
        <Button size="small" variant={typeFilter === 'video' ? 'contained' : 'outlined'} onClick={() => setTypeFilter('video')}>Videos</Button>
        <FormControl size="small" sx={{ minWidth: { xs: '100%', sm: 180 } }}>
          <InputLabel id="media-uploader-filter-label">Uploader</InputLabel>
          <Select
            labelId="media-uploader-filter-label"
            label="Uploader"
            value={uploaderFilter}
            onChange={(event) => setUploaderFilter(String(event.target.value))}
          >
            <MenuItem value="all">All uploaders</MenuItem>
            {uploaderOptions.map((uploader) => <MenuItem key={uploader} value={uploader}>{getUserName(uploader)}</MenuItem>)}
          </Select>
        </FormControl>
        <Button size="small" variant={favoritesOnly ? 'contained' : 'outlined'} onClick={() => setFavoritesOnly((current) => !current)} aria-pressed={favoritesOnly}>Favorites</Button>
        <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
          {([
            ['all', 'Any date'],
            ['today', 'Today'],
            ['7days', '7 days'],
            ['30days', '30 days'],
          ] as Array<[typeof dateFilter, string]>).map(([value, label]) => (
            <Button key={value} size="small" variant={dateFilter === value ? 'contained' : 'outlined'} onClick={() => setDateFilter(value)}>{label}</Button>
          ))}
        </Stack>
        <TextField size="small" type="date" label="From" value={fromDate} onChange={(event) => setFromDate(event.target.value)} InputLabelProps={{ shrink: true }} inputProps={{ 'aria-label': 'Media start date' }} />
        <TextField size="small" type="date" label="To" value={toDate} onChange={(event) => setToDate(event.target.value)} InputLabelProps={{ shrink: true }} inputProps={{ 'aria-label': 'Media end date' }} />
        <TextField size="small" type="number" label="Min MB" value={minSizeMb} onChange={(event) => setMinSizeMb(event.target.value)} inputProps={{ min: 0, step: 0.1, 'aria-label': 'Minimum media size in megabytes' }} sx={{ width: 100 }} />
        <TextField size="small" type="number" label="Max MB" value={maxSizeMb} onChange={(event) => setMaxSizeMb(event.target.value)} inputProps={{ min: 0, step: 0.1, 'aria-label': 'Maximum media size in megabytes' }} sx={{ width: 100 }} />
        {hasActiveFilters && (
          <Button size="small" variant="text" startIcon={<ClearIcon />} onClick={() => {
            setSearchQuery('');
            setTypeFilter('all');
            setUploaderFilter('all');
            setFavoritesOnly(false);
            setDateFilter('all');
            setFromDate('');
            setToDate('');
            setMinSizeMb('');
            setMaxSizeMb('');
          }}>
            Clear filters
          </Button>
        )}
        <Button size="small" variant="contained" onClick={() => setShowFilters(false)} sx={{ display: { xs: 'inline-flex', sm: 'none' }, ml: 'auto' }}>
          Done
        </Button>
      </Box>
      </Collapse>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mb: 2, display: photos.length === 0 ? 'none' : 'flex' }}>
        <Button size="small" variant="outlined" startIcon={<StorageIcon />} onClick={() => setShowUploadHistory((current) => !current)} aria-expanded={showUploadHistory}>
          Storage: {formatBytes(storageSummary.total)}
        </Button>
        <Button size="small" variant="outlined" startIcon={<HistoryIcon />} onClick={() => setShowUploadHistory((current) => !current)} aria-expanded={showUploadHistory}>
          Upload history ({uploadHistory.length})
        </Button>
      </Stack>
      <Collapse in={showUploadHistory}>
        <Paper variant="outlined" sx={{ p: 1.5, mb: 2 }}>
          <Typography variant="subtitle2">Storage usage</Typography>
          <Typography variant="body2" color="text.secondary">This trip: {formatBytes(storageSummary.total)} · {storageSummary.byType.map(([type, size]) => `${type}: ${formatBytes(size)}`).join(' · ') || 'No size data'}</Typography>
          <Typography variant="body2" color="text.secondary">{storageSummary.byUploader.map(([email, size]) => `${getUserName(email)}: ${formatBytes(size)}`).join(' · ') || 'No uploader size data'}</Typography>
          <Typography variant="subtitle2" sx={{ mt: 1 }}>Upload history</Typography>
          {uploadHistory.length === 0 ? <Typography variant="body2" color="text.secondary">No upload batches recorded on this device.</Typography> : uploadHistory.map((batch) => {
            const completed = batch.uploads.filter((upload) => upload.status === 'completed').length;
            const failed = batch.uploads.filter((upload) => upload.status === 'failed').length;
            const canceled = batch.uploads.filter((upload) => upload.status === 'canceled').length;
            return <Typography key={batch.batchId} variant="body2" color="text.secondary">{batch.batchId.slice(0, 8)}… · {completed}/{batch.total} completed · {failed} failed · {canceled} canceled · {batch.uploads.some((upload) => upload.status === 'paused') ? 'paused' : 'active/complete'}</Typography>;
          })}
        </Paper>
      </Collapse>

      <Dialog open={recycleBinOpen} onClose={() => setRecycleBinOpen(false)} fullWidth maxWidth="md">
        <DialogTitle>Recycle bin</DialogTitle>
        <DialogContent dividers>
          {deletedPhotos.length === 0 ? <Typography color="text.secondary">The recycle bin is empty.</Typography> : (
            <>
              <Stack direction="row" spacing={1} sx={{ mb: 2 }} flexWrap="wrap">
                <Button size="small" variant="outlined" onClick={() => setSelectedDeletedPhotos(new Set(deletedPhotos.map((photo) => photo.id)))}>Select all</Button>
                <Button size="small" variant="outlined" disabled={selectedDeletedPhotos.size === 0} onClick={async () => { const selected = deletedPhotos.filter((photo) => selectedDeletedPhotos.has(photo.id)); await onRestoreMediaBulk(selected); setSelectedDeletedPhotos(new Set()); }}>Restore selected</Button>
                <Button size="small" color="error" variant="contained" disabled={selectedDeletedPhotos.size === 0} onClick={async () => { const selected = deletedPhotos.filter((photo) => selectedDeletedPhotos.has(photo.id)); await onPermanentDeleteMedia(selected); setSelectedDeletedPhotos(new Set()); }}>Delete permanently</Button>
              </Stack>
              <ImageList cols={isSmallScreen ? 2 : 4} gap={10}>
                {deletedPhotos.map((photo) => (
                  <ImageListItem key={photo.id} sx={{ border: selectedDeletedPhotos.has(photo.id) ? 2 : 1, borderColor: selectedDeletedPhotos.has(photo.id) ? 'primary.main' : 'divider', borderRadius: 1, overflow: 'hidden' }}>
                    <Box sx={{ position: 'relative', height: 150, bgcolor: 'action.hover' }}>
                      {photo.thumbnailUrl || photo.url ? <Box component="img" src={photo.thumbnailUrl || photo.url} alt={photo.name || 'Deleted media'} sx={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.75 }} /> : null}
                      <Checkbox checked={selectedDeletedPhotos.has(photo.id)} onChange={() => setSelectedDeletedPhotos((current) => { const next = new Set(current); if (next.has(photo.id)) next.delete(photo.id); else next.add(photo.id); return next; })} sx={{ position: 'absolute', top: 0, left: 0, bgcolor: 'background.paper' }} />
                      <Stack direction="row" spacing={0.5} sx={{ position: 'absolute', bottom: 4, left: 4, right: 4 }}>
                        <Button size="small" variant="contained" onClick={async () => { await onRestoreMedia(photo); setSelectedDeletedPhotos((current) => { const next = new Set(current); next.delete(photo.id); return next; }); }}>Restore</Button>
                        <Button size="small" color="error" variant="contained" onClick={async () => { await onPermanentDeleteMedia([photo]); setSelectedDeletedPhotos((current) => { const next = new Set(current); next.delete(photo.id); return next; }); }}>Delete</Button>
                      </Stack>
                    </Box>
                  </ImageListItem>
                ))}
              </ImageList>
            </>
          )}
        </DialogContent>
        <DialogActions><Button onClick={() => setRecycleBinOpen(false)}>Close</Button></DialogActions>
      </Dialog>

      {selectionMode && (
        <Box sx={{ mb: 2 }}>
          <Button
            size="small"
            onClick={handleSelectAllMedia}
            sx={{ mr: 2 }}
          >
            {allTargetSelected ? 'Deselect All' : 'Select All'}
          </Button>
          {selectedTargetCount > 0 && (
            <Typography variant="body2" color="text.secondary">
              {selectedTargetCount} of {selectionTargetIds.length} selected
            </Typography>
          )}
        </Box>
      )}

      {selectionMode && (
        <Paper elevation={8} sx={{ display: { xs: 'flex', sm: 'none' }, position: 'fixed', left: 12, right: 12, bottom: 'var(--app-fixed-bottom)', zIndex: 1200, p: 1, gap: 0.75, alignItems: 'center', borderRadius: 2 }}>
          <Typography variant="body2" sx={{ flex: 1, fontWeight: 700, minWidth: 0 }} noWrap>{selectedPhotos.size} selected</Typography>
          <Button size="small" onClick={handleSelectAllMedia}>{allTargetSelected ? 'None' : 'All'}</Button>
          <IconButton size="small" aria-label="Download selected media" disabled={selectedPhotos.size === 0} onClick={openDownloadDialog}><DownloadIcon /></IconButton>
          <IconButton size="small" aria-label="Delete selected media" disabled={selectedPhotos.size === 0} onClick={() => void onBulkDelete(selectedMediaForDownload)}><DeleteIcon /></IconButton>
          <IconButton size="small" aria-label="Exit media selection" onClick={_onToggleSelectionMode}><CloseIcon /></IconButton>
        </Paper>
      )}

      {thumbnailRepairStatus.running && thumbnailRepairStatus.total > 0 && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Preparing media thumbnails: {Math.min(thumbnailRepairStatus.completed, thumbnailRepairStatus.total)} of {thumbnailRepairStatus.total}
          <LinearProgress sx={{ mt: 1 }} />
        </Alert>
      )}
      {thumbnailFailures.size > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {thumbnailFailures.size} media thumbnail{thumbnailFailures.size === 1 ? '' : 's'} could not be prepared. Use Retry thumbnail on the affected item.
        </Alert>
      )}

      {(() => {
    const result = getSortedAndGroupedPhotos;

        if (Array.isArray(result)) {
          return (
            <Box>
            {Array.from({ length: Math.ceil(result.length / MEDIA_PAGE_BLOCK_SIZE) }, (_, pageIndex) => (
              <ImageList key={`media-page-${pageIndex}`} variant="masonry" cols={imageListCols} gap={isSmallScreen ? 4 : 8}>
              {result.slice(pageIndex * MEDIA_PAGE_BLOCK_SIZE, (pageIndex + 1) * MEDIA_PAGE_BLOCK_SIZE).map((photo) => (
                <ImageListItem key={photo.id} onTouchStart={() => handleMediaTouchStart(photo.id)} onTouchEnd={clearLongPress} onTouchCancel={clearLongPress} sx={{ borderRadius: 2, overflow: 'hidden', position: 'relative' }}>
                  <Box sx={{ position: 'relative' }}>
                    <>
                      <Checkbox
                        checked={selectedPhotos.has(photo.id)}
                        onChange={() => handleDirectMediaSelect(photo.id)}
                        onClick={(event) => event.stopPropagation()}
                        inputProps={{ 'aria-label': `Select media uploaded by ${getUserName(photo.uploadedBy)}` }}
                        sx={{
                          position: 'absolute',
                          top: 8,
                          left: 8,
                          zIndex: 2,
                          bgcolor: alpha(theme.palette.background.paper, 0.86),
                          '&.Mui-checked': {
                            bgcolor: alpha(theme.palette.primary.main, 0.86),
                          },
                        }}
                      />
                    </>
                    {getPreviewUrl(photo) ? (
                      <img
                        src={getPreviewUrl(photo)}
                        alt={photo.type === 'video' ? 'Trip video thumbnail' : 'Trip photo thumbnail'}
                        width={photo.thumbnailWidth || undefined}
                        height={photo.thumbnailHeight || undefined}
                        loading="lazy"
                        decoding="async"
                        style={{
                          width: '100%',
                          height: 'auto',
                          objectFit: 'cover',
                          borderRadius: 8,
                          cursor: selectionMode ? 'default' : 'pointer',
                          transition: 'transform 0.3s ease',
                          boxShadow: theme.palette.mode === 'dark' ? '0 4px 12px rgba(0,0,0,0.3)' : '0 4px 12px rgba(0,0,0,0.15)',
                        }}
                        onClick={() => openMediaPreview(photo)}
                        onMouseEnter={(e) => !selectionMode && (e.currentTarget.style.transform = 'scale(1.05)')}
                        onMouseLeave={(e) => !selectionMode && (e.currentTarget.style.transform = 'scale(1)')}
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    ) : (
                      <Box
                        onClick={() => openMediaPreview(photo)}
                        sx={{
                          aspectRatio: '4 / 3',
                          bgcolor: 'action.hover',
                          borderRadius: 1,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: selectionMode ? 'default' : 'pointer',
                        }}
                      >
                        <Box sx={{ textAlign: 'center' }}>
                          {photo.type === 'video' ? <PlayIcon sx={{ fontSize: 48, color: 'text.secondary' }} /> : <PermMediaIcon sx={{ fontSize: 48, color: 'text.secondary' }} />}
                          {thumbnailFailures.has(photo.id) && (
                            <Button size="small" onClick={(event) => { event.stopPropagation(); void retryThumbnail(photo); }} aria-label={`Retry thumbnail for ${photo.name || 'media item'}`} sx={{ display: 'block' }}>
                              Retry thumbnail
                            </Button>
                          )}
                        </Box>
                      </Box>
                    )}
                    {photo.type === 'video' && (
                      <PlayIcon
                        sx={{
                          position: 'absolute',
                          left: '50%',
                          top: '50%',
                          transform: 'translate(-50%, -50%)',
                          fontSize: 48,
                          color: 'common.white',
                          filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.5))',
                          pointerEvents: 'none',
                        }}
                      />
                    )}
                    {selectionMode && (
                      <Box
                        onClick={() => onPhotoSelect(photo.id)}
                        sx={{
                          position: 'absolute',
                          inset: 0,
                          cursor: 'pointer',
                          zIndex: 1,
                        }}
                      />
                    )}
                    {!selectionMode && (
                      <Box
                        sx={{
                          position: 'absolute',
                          top: 8,
                          right: 8,
                          opacity: { xs: 1, md: 0 },
                          transition: 'opacity 0.3s ease',
                          '&:hover': { opacity: 1 },
                          '.MuiImageListItem-root:hover &': { opacity: 1 }
                        }}
                      >
                        <IconButton size="small" aria-label={`Edit details for ${photo.name || 'media item'}`} onClick={(e) => { e.stopPropagation(); openMetadataEditor(photo); }} sx={{ bgcolor: 'rgba(0, 0, 0, 0.6)', color: 'white', mr: 0.5 }}>
                          <EditIcon fontSize="small" />
                        </IconButton>
                        <IconButton
                          size="small"
                          aria-label={`Download ${photo.name || 'media item'}`}
                          onClick={async (e) => {
                            e.stopPropagation();
                            await downloadSingleMedia(photo);
                          } }
                          sx={{
                            bgcolor: 'rgba(0, 0, 0, 0.6)',
                            color: 'white',
                            '&:hover': {
                              bgcolor: 'rgba(0, 0, 0, 0.8)',
                            },
                          }}
                        >
                            {singleDownloadId === photo.id ? <CircularProgress size={18} color="inherit" /> : <DownloadIcon fontSize="small" />}
                        </IconButton>
                      </Box>
                    )}
                  </Box>
                  <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', px: 0.5, pt: 0.5 }} title={getUserName(photo.uploadedBy)}>
                    Uploaded by {getUserName(photo.uploadedBy)}
                  </Typography>
                </ImageListItem>
              ))}
              </ImageList>
            ))}
            </Box>
          );
        }

        const grouped = result as Record<string, Photo[]>;
        const groupKeys = Object.keys(grouped);

        return (
          <Box>
            {groupKeys.map((groupKey) => (
              <Box key={groupKey} sx={{ mb: 3 }}>
                <Typography variant="subtitle1" sx={{ mb: 1, fontWeight: 600 }}>{groupBy === 'uploadedBy' ? getUserName(groupKey) : groupKey} ({grouped[groupKey].length})</Typography>
                {Array.from({ length: Math.ceil(grouped[groupKey].length / MEDIA_PAGE_BLOCK_SIZE) }, (_, pageIndex) => (
                <ImageList key={`${groupKey}-media-page-${pageIndex}`} variant="masonry" cols={imageListCols} gap={isSmallScreen ? 4 : 8}>
                  {grouped[groupKey].slice(pageIndex * MEDIA_PAGE_BLOCK_SIZE, (pageIndex + 1) * MEDIA_PAGE_BLOCK_SIZE).map((photo) => (
                    <ImageListItem key={photo.id} onTouchStart={() => handleMediaTouchStart(photo.id)} onTouchEnd={clearLongPress} onTouchCancel={clearLongPress} sx={{ borderRadius: 2, overflow: 'hidden', position: 'relative' }}>
                      <Box sx={{ position: 'relative' }}>
                        <>
                          <Checkbox
                            checked={selectedPhotos.has(photo.id)}
                            onChange={() => handleDirectMediaSelect(photo.id)}
                            onClick={(event) => event.stopPropagation()}
                            inputProps={{ 'aria-label': `Select media uploaded by ${getUserName(photo.uploadedBy)}` }}
                            sx={{
                              position: 'absolute',
                              top: 8,
                              left: 8,
                              zIndex: 2,
                              bgcolor: alpha(theme.palette.background.paper, 0.86),
                              '&.Mui-checked': {
                                bgcolor: alpha(theme.palette.primary.main, 0.86),
                              },
                            }}
                          />
                        </>
                        {getPreviewUrl(photo) ? (
                            <img
                              src={getPreviewUrl(photo)}
                              alt={photo.type === 'video' ? 'Trip video thumbnail' : 'Trip photo thumbnail'}
                              width={photo.thumbnailWidth || undefined}
                              height={photo.thumbnailHeight || undefined}
                            loading="lazy"
                            decoding="async"
                            style={{
                              width: '100%',
                              height: 'auto',
                              objectFit: 'cover',
                              borderRadius: 8,
                              cursor: selectionMode ? 'default' : 'pointer',
                              transition: 'transform 0.3s ease',
                              boxShadow: theme.palette.mode === 'dark' ? '0 4px 12px rgba(0,0,0,0.3)' : '0 4px 12px rgba(0,0,0,0.15)',
                            }}
                            onClick={() => openMediaPreview(photo)}
                            onMouseEnter={(e) => !selectionMode && (e.currentTarget.style.transform = 'scale(1.05)')}
                            onMouseLeave={(e) => !selectionMode && (e.currentTarget.style.transform = 'scale(1)')}
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                        ) : (
                          <Box
                            onClick={() => openMediaPreview(photo)}
                            sx={{
                              aspectRatio: '4 / 3',
                              bgcolor: 'action.hover',
                              borderRadius: 1,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              cursor: selectionMode ? 'default' : 'pointer',
                            }}
                          >
                            <Box sx={{ textAlign: 'center' }}>
                              {photo.type === 'video' ? <PlayIcon sx={{ fontSize: 48, color: 'text.secondary' }} /> : <PermMediaIcon sx={{ fontSize: 48, color: 'text.secondary' }} />}
                              {thumbnailFailures.has(photo.id) && (
                                <Button size="small" onClick={(event) => { event.stopPropagation(); void retryThumbnail(photo); }} aria-label={`Retry thumbnail for ${photo.name || 'media item'}`} sx={{ display: 'block' }}>
                                  Retry thumbnail
                                </Button>
                              )}
                            </Box>
                          </Box>
                        )}
                        {photo.type === 'video' && (
                          <PlayIcon
                            sx={{
                              position: 'absolute',
                              left: '50%',
                              top: '50%',
                              transform: 'translate(-50%, -50%)',
                              fontSize: 48,
                              color: 'common.white',
                              filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.5))',
                              pointerEvents: 'none',
                            }}
                          />
                        )}
                        {selectionMode && (
                          <Box
                            onClick={() => onPhotoSelect(photo.id)}
                            sx={{
                              position: 'absolute',
                              inset: 0,
                              cursor: 'pointer',
                              zIndex: 1,
                            }}
                          />
                        )}
                        {!selectionMode && (
                          <Box
                            sx={{
                              position: 'absolute',
                              top: 8,
                              right: 8,
                              opacity: { xs: 1, md: 0 },
                              transition: 'opacity 0.3s ease',
                              '&:hover': { opacity: 1 },
                              '.MuiImageListItem-root:hover &': { opacity: 1 }
                            }}
                          >
                            <IconButton size="small" aria-label={`Edit details for ${photo.name || 'media item'}`} onClick={(e) => { e.stopPropagation(); openMetadataEditor(photo); }} sx={{ bgcolor: 'rgba(0, 0, 0, 0.6)', color: 'white', mr: 0.5 }}>
                              <EditIcon fontSize="small" />
                            </IconButton>
                            <IconButton
                              size="small"
                              aria-label={`Download ${photo.name || 'media item'}`}
                              onClick={async (e) => {
                                e.stopPropagation();
                                await downloadSingleMedia(photo);
                              }}
                              sx={{
                                bgcolor: 'rgba(0, 0, 0, 0.6)',
                                color: 'white',
                                '&:hover': {
                                  bgcolor: 'rgba(0, 0, 0, 0.8)',
                                },
                              }}
                            >
                              {singleDownloadId === photo.id ? <CircularProgress size={18} color="inherit" /> : <DownloadIcon fontSize="small" />}
                            </IconButton>
                          </Box>
                        )}
                      </Box>
                      <Typography variant="caption" color="text.secondary" noWrap sx={{ display: 'block', px: 0.5, pt: 0.5 }} title={getUserName(photo.uploadedBy)}>
                        Uploaded by {getUserName(photo.uploadedBy)}
                      </Typography>
                    </ImageListItem>
                  ))}
                </ImageList>
                ))}
              </Box>
            ))}
          </Box>
        );
      })()}

      {hasMoreMedia && (
        <Box ref={loadMoreSentinelRef} sx={{ minHeight: 24, display: 'flex', justifyContent: 'center', alignItems: 'center', mt: 2 }}>
          {loadingMoreMedia && <Typography variant="body2" color="text.secondary">Loading more media…</Typography>}
        </Box>
      )}

      <MobilePrimaryAction
        label="Upload Media"
        icon={<CloudUploadIcon sx={{ mr: 1 }} />}
        onClick={() => uploadInputRef.current?.click()}
        hidden={selectionMode || Boolean(metadataMedia || previewMedia || downloadDialogOpen || downloadHistoryOpen || downloadQueueOpen)}
      />

      <ResponsiveFormDialog
        open={Boolean(metadataMedia)}
        onClose={() => setMetadataMedia(null)}
        title="Edit media details"
        actions={<><Button onClick={() => setMetadataMedia(null)}>Cancel</Button><Button onClick={() => void saveMetadata()} variant="contained">Save details</Button></>}
      >
        <Stack spacing={1.5}>
          <TextField fullWidth margin="dense" label="Caption" value={metadataCaption} onChange={(event) => setMetadataCaption(event.target.value)} />
          <TextField fullWidth margin="dense" label="Tags" helperText="Separate tags with commas" value={metadataTags} onChange={(event) => setMetadataTags(event.target.value)} />
          <TextField fullWidth margin="dense" label="Album" value={metadataAlbum} onChange={(event) => setMetadataAlbum(event.target.value)} />
          <TextField fullWidth margin="dense" label="Location" value={metadataLocation} onChange={(event) => setMetadataLocation(event.target.value)} />
          <Button sx={{ mt: 1 }} variant={metadataFavorite ? 'contained' : 'outlined'} onClick={() => setMetadataFavorite((current) => !current)} aria-pressed={metadataFavorite}>
            {metadataFavorite ? '★ Favorite' : '☆ Add to favorites'}
          </Button>
        </Stack>
      </ResponsiveFormDialog>

      <Dialog open={downloadDialogOpen} onClose={() => { if (!downloadProgress) setDownloadDialogOpen(false); }} fullWidth maxWidth="xs" fullScreen={false} BackdropProps={{ invisible: Boolean(downloadProgress) }} PaperProps={{ sx: downloadProgress ? { position: 'fixed', bottom: 'var(--app-fixed-bottom)', left: '50%', transform: 'translateX(-50%)', width: 'min(440px, calc(100vw - 24px))', m: 0, borderRadius: 3, boxShadow: 8 } : undefined }}>
        <DialogTitle sx={downloadProgress ? { p: 1.5, px: 2, fontSize: '1rem' } : undefined}>
          {downloadProgress ? <Stack direction="row" alignItems="center" spacing={1.5} sx={{ width: '100%' }}><Button sx={{ flex: 1, justifyContent: 'flex-start', color: 'inherit', fontSize: '0.95rem' }} onClick={() => setDownloadExpanded((value) => !value)} endIcon={<ExpandMoreIcon sx={{ transform: downloadExpanded ? 'rotate(180deg)' : 'none' }} />}>{downloadProgress.stage === 'packing' ? 'Preparing ZIP' : `Downloading ${downloadProgress.percent}%`}</Button>{downloadControls && <><IconButton size="medium" aria-label={downloadPaused ? 'Resume download' : 'Pause download'} onClick={() => { if (downloadPaused) { downloadControls.resume(); setDownloadPaused(false); } else { downloadControls.pause(); setDownloadPaused(true); } }}>{downloadPaused ? <PlayArrowIcon /> : <PauseIcon />}</IconButton><IconButton size="medium" color="error" aria-label="Cancel download" onClick={() => downloadControls.cancel()}><CancelIcon /></IconButton></>}</Stack> : selectedMediaForDownload.length === 1 ? 'Download media' : 'Download selected media'}
        </DialogTitle>
        <DialogContent sx={downloadProgress ? { display: downloadExpanded ? 'block' : 'none', py: 1, px: 1.5 } : undefined}>
          {downloadProgress ? (
            <Box sx={{ py: 0 }}>
              <Typography variant="body2" sx={{ mb: 1 }}>{downloadProgress.stage === 'downloading' ? `Preparing ${downloadProgress.done} of ${downloadProgress.total} files` : downloadProgress.stage === 'packing' ? 'Building the download file…' : 'Saving download…'}</Typography>
              <LinearProgress variant="determinate" value={downloadProgress.percent} sx={{ width: 80, display: 'inline-flex', ml: 1 }} />
              <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.7rem' }}>{downloadProgress.percent}% · You can keep using PuraTrip.</Typography>
              {downloadExpanded && <Typography variant="caption" display="block" color="text.secondary">Detailed status: {downloadProgress.stage}.</Typography>}
              {downloadExpanded && <Typography variant="caption" display="block" color="text.secondary">{downloadProgress.done} of {downloadProgress.total} files processed · {downloadProgress.percent}% complete.</Typography>}
              {downloadExpanded && downloadProgress.speedBytesPerSecond && <Typography variant="caption" display="block" color="text.secondary">Speed {(downloadProgress.speedBytesPerSecond / 1048576).toFixed(1)} MB/s{downloadProgress.remainingSeconds ? ` · About ${Math.ceil(downloadProgress.remainingSeconds)}s remaining` : ''}{downloadProgress.currentFile ? ` · ${downloadProgress.currentFile}` : ''}</Typography>}
              {downloadExpanded && downloadProgress.bytesTotal && <Typography variant="caption" display="block" color="text.secondary">{formatBytes(downloadProgress.bytesDone || 0)} of {formatBytes(downloadProgress.bytesTotal)}</Typography>}
            </Box>
          ) : (
            <>
              <Typography>Download {selectedMediaForDownload.length} selected {selectedMediaForDownload.length === 1 ? 'item' : 'items'}{selectedDownloadSize > 0 ? ` (${formatBytes(selectedDownloadSize)})` : ''}.</Typography>
              {selectedMediaForDownload.length > 1 && <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{mobileLike ? 'Your phone may offer Save to Files or another app first. ZIP download remains available when native sharing is unavailable.' : 'Multiple items are prepared as one ZIP.'}</Typography>}
              {downloadError && <Alert severity="error" sx={{ mt: 1.5 }}>{downloadError}</Alert>}
              {failedDownloadIds.length > 0 && <Button size="small" sx={{ mt: 1 }} onClick={() => void onBulkDownload(selectedMediaForDownload.filter((item) => failedDownloadIds.includes(item.id)), setDownloadProgress, setDownloadControls)}>Retry {failedDownloadIds.length} failed file{failedDownloadIds.length === 1 ? '' : 's'}</Button>}
              {downloadHistory.length > 0 && <Box sx={{ mt: 1.5 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center"><Button size="small" onClick={() => setDownloadHistoryOpen(true)}>Download history</Button><Button size="small" onClick={() => void import('../utils/zipDownload').then(({ clearDownloadHistory }) => { clearDownloadHistory(); setDownloadHistory([]); })}>Clear</Button></Stack>
                {downloadHistory.slice(0, 3).map((item) => <Typography key={item.id} variant="caption" display="block" color="text.secondary">{item.status} · {item.total} files · {new Date(item.startedAt).toLocaleString()}</Typography>)}
              </Box>}
              {pendingDownloads.length > 0 && <Alert severity="info" sx={{ mt: 1.5 }} action={<Button size="small" onClick={() => { const pending = pendingDownloads[0]; const retryItems = photos.filter((photo) => pending.entries.some((entry) => entry.url === photo.url)); if (retryItems.length) { void import('../utils/zipDownload').then(({ removePendingDownload }) => removePendingDownload(pending.id)); setPendingDownloads((items) => items.slice(1)); setDownloadDialogOpen(true); void startSelectedDownload(retryItems); } }}>Resume</Button>}>{pendingDownloads.length} interrupted download{pendingDownloads.length === 1 ? '' : 's'} waiting · {pendingDownloads[0].entries.length} files in next job.</Alert>}
              {pendingDownloads.length > 0 && <Button size="small" sx={{ mt: 0.5 }} onClick={() => setDownloadQueueOpen(true)}>Manage download queue</Button>}
            </>
          )}
        </DialogContent>
        <DialogActions sx={downloadProgress ? { display: 'none' } : undefined}>
          {downloadProgress && downloadControls && <Stack direction="row" spacing={5} sx={{ width: '100%' }}>
            <IconButton size="small" aria-label={downloadPaused ? 'Resume download' : 'Pause download'} onClick={() => { if (downloadPaused) { downloadControls.resume(); setDownloadPaused(false); } else { downloadControls.pause(); setDownloadPaused(true); } }}>{downloadPaused ? <PlayArrowIcon /> : <PauseIcon />}</IconButton>
            <IconButton size="small" color="error" aria-label="Cancel download" onClick={() => { downloadControls.cancel(); setDownloadError('Download cancelled. Your selection is still available.'); }}><CancelIcon /></IconButton>
          </Stack>}
          {!downloadProgress && <Button onClick={() => setDownloadDialogOpen(false)}>Cancel</Button>}
          {!downloadProgress && <Button variant="contained" startIcon={<DownloadIcon />} disabled={selectedMediaForDownload.length === 0} onClick={() => void startSelectedDownload()}>{selectedMediaForDownload.length > 1 && mobileLike ? 'Share / Save' : selectedMediaForDownload.length > 1 ? 'Download ZIP' : 'Download'}</Button>}
        </DialogActions>
      </Dialog>

      <Dialog open={downloadHistoryOpen} onClose={() => setDownloadHistoryOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Download history</DialogTitle>
        <DialogContent>
          {downloadHistory.length === 0 ? <Typography color="text.secondary">No downloads yet.</Typography> : downloadHistory.map((item) => <Paper key={item.id} variant="outlined" sx={{ p: 1.25, mb: 1 }}><Typography sx={{ textTransform: 'capitalize', fontWeight: 600 }}>{item.status}</Typography><Typography variant="body2" color="text.secondary">{item.total} files{item.bytesTotal ? ` · ${formatBytes(item.bytesTotal)}` : ''} · {new Date(item.startedAt).toLocaleString()}</Typography></Paper>)}
        </DialogContent>
        <DialogActions><Button onClick={() => setDownloadHistoryOpen(false)}>Close</Button></DialogActions>
      </Dialog>

      <Dialog open={downloadQueueOpen} onClose={() => setDownloadQueueOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Download queue</DialogTitle>
        <DialogContent>
          {pendingDownloads.length === 0 ? <Typography color="text.secondary">No pending downloads.</Typography> : pendingDownloads.map((pending) => <Paper key={pending.id} variant="outlined" sx={{ p: 1.25, mb: 1 }}><Stack direction="row" justifyContent="space-between" alignItems="center" gap={1}><Box><Typography fontWeight={600}>{pending.entries.length} files</Typography><Typography variant="caption" color="text.secondary">Queued {new Date(pending.createdAt).toLocaleString()}</Typography></Box><Stack direction="row"><Button size="small" onClick={() => { const retryItems = photos.filter((photo) => pending.entries.some((entry) => entry.url === photo.url)); if (retryItems.length) { void import('../utils/zipDownload').then(({ removePendingDownload }) => removePendingDownload(pending.id)); setPendingDownloads((items) => items.filter((item) => item.id !== pending.id)); setDownloadQueueOpen(false); void startSelectedDownload(retryItems); } }}>Resume</Button><IconButton size="small" aria-label="Remove queued download" onClick={() => { void import('../utils/zipDownload').then(({ removePendingDownload }) => removePendingDownload(pending.id)); setPendingDownloads((items) => items.filter((item) => item.id !== pending.id)); }}><DeleteIcon /></IconButton></Stack></Stack></Paper>)}
        </DialogContent>
        <DialogActions><Button onClick={() => setDownloadQueueOpen(false)}>Close</Button></DialogActions>
      </Dialog>

      <Dialog
        open={Boolean(previewMedia)}
        onClose={() => setPreviewMedia(null)}
        maxWidth="lg"
        fullWidth
        PaperProps={{
          sx: {
            bgcolor: 'background.default',
            overflow: 'hidden',
          },
        }}
      >
        <DialogContent sx={{ p: 0, position: 'relative', bgcolor: 'common.black' }}>
          <IconButton
            aria-label="Close media preview"
            onClick={() => setPreviewMedia(null)}
            sx={{
              position: 'absolute',
              top: 8,
              right: 8,
              zIndex: 2,
              bgcolor: 'rgba(0,0,0,0.55)',
              color: 'common.white',
              '&:hover': { bgcolor: 'rgba(0,0,0,0.75)' },
            }}
          >
            <CloseIcon />
          </IconButton>
          {previewMedia?.type === 'video' ? (
            <Box
              component="video"
              src={getFullPreviewUrl(previewMedia)}
              controls
              autoPlay
              preload="metadata"
              playsInline
              sx={{
                display: 'block',
                width: '100%',
                maxHeight: '82vh',
                bgcolor: 'common.black',
              }}
            />
          ) : previewMedia && getFullPreviewUrl(previewMedia) ? (
            <Box
              component="img"
              src={getFullPreviewUrl(previewMedia)}
              alt={previewMedia.name || 'Trip media preview'}
              sx={{
                display: 'block',
                width: '100%',
                height: 'auto',
                maxWidth: '100%',
                maxHeight: '82vh',
                objectFit: 'contain',
                bgcolor: 'common.black',
              }}
            />
          ) : previewMedia ? (
            <Box sx={{ minHeight: { xs: '55vh', sm: 360 }, display: 'grid', placeItems: 'center', bgcolor: 'common.black' }}>
              <Stack spacing={1} alignItems="center" sx={{ color: 'common.white' }}>
                <CircularProgress color="inherit" />
                <Typography variant="body2">Preparing full-resolution preview…</Typography>
              </Stack>
            </Box>
          ) : null}
          {previewLoading && (
            <Box sx={{ position: 'absolute', left: 12, right: 12, bottom: 12, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
              <Typography variant="body2" sx={{ px: 1.5, py: 0.75, borderRadius: 2, bgcolor: 'rgba(0,0,0,0.72)', color: 'common.white' }}>
                Loading full-resolution media…
              </Typography>
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ justifyContent: 'space-between', px: 2 }}>
          <Typography variant="body2" noWrap sx={{ maxWidth: '60%' }}>{previewMedia?.name || 'Media preview'}</Typography>
          {previewMedia && <Button color="primary" variant="contained" startIcon={<DownloadIcon />} disabled={singleDownloadId === previewMedia.id} onClick={() => void downloadSingleMedia(previewMedia)}>{singleDownloadId === previewMedia.id ? 'Preparing…' : 'Download'}</Button>}
        </DialogActions>
      </Dialog>

    </Box>
  );
};

export default MediaTab;
