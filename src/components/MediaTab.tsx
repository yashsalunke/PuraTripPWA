import React, { useEffect, useRef, useCallback, useMemo, useState } from 'react';
import { Typography, Box, Button, ImageList, ImageListItem, Checkbox, IconButton, Fade, Paper, useMediaQuery, Chip, Stack, Dialog, DialogContent, TextField, FormControl, InputLabel, MenuItem, Select } from '@mui/material';
import { PermMedia as PermMediaIcon, Download as DownloadIcon, Sort as SortIcon, SortByAlpha as SortByAlphaIcon, Group as GroupIcon, Clear as ClearIcon, CloudUpload as CloudUploadIcon, Delete as DeleteIcon, PlayCircleFilled as PlayIcon, Close as CloseIcon } from '@mui/icons-material';
import { alpha, useTheme } from '@mui/material/styles';
import { UploadManager, PHOTO_THUMBNAIL_VERSION, VIDEO_THUMBNAIL_VERSION } from '../services/UploadManager';

interface Photo {
  id: string;
  url: string;
  uploadedBy: string;
  // Firebase Timestamp-like object with toDate()
  uploadedAt?: { toDate: () => Date } | null;
  type: string;
  size?: number;
  name?: string;
  storagePath?: string;
  thumbnailUrl?: string;
  thumbnailStoragePath?: string;
  thumbnailWidth?: number;
  thumbnailHeight?: number;
  thumbnailVersion?: number;
}

interface MediaTabProps {
  tripId: string;
  photos: Photo[];
  totalMediaCount?: number;
  selectionMode: boolean;
  selectedPhotos: Set<string>;
  sortBy: 'date' | 'size' | 'uploadedBy' | null;
  sortOrder: 'asc' | 'desc';
  groupBy: 'date' | 'uploadedBy' | null;
  onToggleSelectionMode: () => void;
  onSelectAll: (visibleIds?: string[]) => void;
  onPhotoSelect: (photoId: string) => void;
  onBulkDownload: (selectedMedia?: Photo[]) => void;
  onBulkDelete: (selectedMedia?: Photo[]) => void;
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

const MediaTab: React.FC<MediaTabProps> = ({
  tripId,
  photos,
  selectionMode,
  selectedPhotos,
  sortBy,
  sortOrder,
  groupBy,
  onToggleSelectionMode: _onToggleSelectionMode,
  onSelectAll,
  onPhotoSelect,
  onBulkDownload,
  onBulkDelete,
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
  const [previewMedia, setPreviewMedia] = useState<Photo | null>(null);
  const [typeFilter, setTypeFilter] = useState<'all' | 'photo' | 'video'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [uploaderFilter, setUploaderFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7days' | '30days'>('all');
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel || !hasMoreMedia || loadingMoreMedia) return;

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) onLoadMore();
    }, { rootMargin: '500px' });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreMedia, loadingMoreMedia, onLoadMore]);

  const dedupePhotos = useCallback((items: Photo[]) => {
    const byId = new Map<string, Photo>();
    items.forEach((item) => byId.set(item.id, item));
    return Array.from(byId.values());
  }, []);

  const getSortedAndGroupedPhotos = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase();
    const now = Date.now();
    const dateCutoff = dateFilter === 'today'
      ? new Date().setHours(0, 0, 0, 0)
      : dateFilter === '7days'
        ? now - 7 * 24 * 60 * 60 * 1000
        : dateFilter === '30days'
          ? now - 30 * 24 * 60 * 60 * 1000
          : 0;
    const sortedPhotos = dedupePhotos(photos).filter((photo) => {
      if (typeFilter !== 'all' && photo.type !== typeFilter) return false;
      if (uploaderFilter !== 'all' && photo.uploadedBy !== uploaderFilter) return false;
      if (dateCutoff && (photo.uploadedAt?.toDate().getTime() || 0) < dateCutoff) return false;
      if (!normalizedSearch) return true;
      return `${photo.name || ''} ${getUserName(photo.uploadedBy)}`.toLowerCase().includes(normalizedSearch);
    });

    if (sortBy) {
      sortedPhotos.sort((a, b) => {
        let aValue: number | string | undefined, bValue: number | string | undefined;

        switch (sortBy) {
          case 'date':
            aValue = a.uploadedAt?.toDate().getTime() || 0;
            bValue = b.uploadedAt?.toDate().getTime() || 0;
            break;
          case 'size':
            aValue = a.size || 0;
            bValue = b.size || 0;
            break;
          case 'uploadedBy':
            aValue = getUserName(a.uploadedBy);
            bValue = getUserName(b.uploadedBy);
            break;
          default:
            return 0;
        }

        if (sortOrder === 'asc') {
          return aValue > bValue ? 1 : -1;
        } else {
          return aValue < bValue ? 1 : -1;
        }
      });
    }

    if (groupBy) {
      const grouped: Record<string, Photo[]> = {};

      sortedPhotos.forEach(photo => {
        let groupKey: string;

        switch (groupBy) {
          case 'date':
            groupKey = photo.uploadedAt?.toDate().toDateString() || 'Unknown Date';
            break;
          case 'uploadedBy':
            groupKey = photo.uploadedBy;
            break;
          default:
            groupKey = 'Ungrouped';
        }

        if (!grouped[groupKey]) {
          grouped[groupKey] = [];
        }
        grouped[groupKey].push(photo);
      });

      return grouped;
    }

    return sortedPhotos;
  }, [dateFilter, dedupePhotos, getUserName, groupBy, photos, searchQuery, sortBy, sortOrder, typeFilter, uploaderFilter]);

  // Helper to compute currently visible photo ids (used by Select All and counts)
  const getVisibleIds = () => {
    const result = getSortedAndGroupedPhotos;
    const ids = Array.isArray(result)
      ? result.map(p => p.id)
      : Object.keys(result).reduce((acc: string[], k) => acc.concat(result[k].map(p => p.id)), []);
    return Array.from(new Set(ids));
  };

  const getKnownPhotos = () => {
    return dedupePhotos(photos);
  };

  const getKnownAllIds = () => {
    return getKnownPhotos().map((photo) => photo.id);
  };

  useEffect(() => {
    if (!tripId) return;

    const mediaNeedingThumbnails = getKnownPhotos()
      .filter((photo) => (
        photo.url
        && !thumbnailBackfillIdsRef.current.has(photo.id)
        && (
          !photo.thumbnailUrl
          || photo.thumbnailVersion !== (photo.type === 'video' ? VIDEO_THUMBNAIL_VERSION : PHOTO_THUMBNAIL_VERSION)
        )
      ))
      .slice(0, 4);

    if (mediaNeedingThumbnails.length === 0) return;

    mediaNeedingThumbnails.forEach((photo) => thumbnailBackfillIdsRef.current.add(photo.id));
    let cancelled = false;

    const backfill = async () => {
      for (const photo of mediaNeedingThumbnails) {
        if (cancelled) return;
        try {
          await UploadManager.createThumbnailForExistingMedia(tripId, photo);
        } catch (error) {
          console.warn('Failed to backfill media thumbnail', photo.id, error);
          thumbnailBackfillIdsRef.current.delete(photo.id);
        }
      }
    };

    backfill();

    return () => {
      cancelled = true;
    };
  }, [tripId, photos]);

  const getSelectedMedia = () => {
    const mediaById = new Map(getKnownPhotos().map((photo) => [photo.id, photo]));
    return Array.from(selectedPhotos)
      .map((photoId) => mediaById.get(photoId))
      .filter((photo): photo is Photo => Boolean(photo));
  };

  const hasActiveFilters = Boolean(searchQuery.trim())
    || typeFilter !== 'all'
    || uploaderFilter !== 'all'
    || dateFilter !== 'all';
  const selectionTargetIds = hasActiveFilters ? getVisibleIds() : getKnownAllIds();
  const selectedTargetCount = selectionTargetIds.filter((id) => selectedPhotos.has(id)).length;
  const allTargetSelected = selectionTargetIds.length > 0
    && selectedTargetCount === selectionTargetIds.length;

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
    return photo.type === 'video' ? '' : photo.url;
  };

  const openMediaPreview = (photo: Photo) => {
    if (!selectionMode) setPreviewMedia(photo);
  };

  const visibleMediaCount = getVisibleIds().length;
  const totalMediaCount = photos.length;
  const uploaderOptions = useMemo(() => Array.from(new Set(photos.map((photo) => photo.uploadedBy).filter(Boolean)))
    .sort((a, b) => getUserName(a).localeCompare(getUserName(b))), [getUserName, photos]);


  const uploadInput = (
    <input
      style={{ display: 'none' }}
      id="media-file-input"
      type="file"
      accept="image/*,video/*"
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

  if (photos.length === 0) {
    return (
      <Fade in={true}>
        <Paper elevation={2} sx={{ p: 6, textAlign: 'center', borderRadius: 4, bgcolor: 'background.paper', border: '2px dashed', borderColor: 'divider' }}>
          {uploadInput}
          <PermMediaIcon sx={{ fontSize: 64, color: 'text.secondary', mb: 3 }} />
          <Typography variant="h5" color="text.secondary" sx={{ mb: 2 }}>
            No media yet
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
            Capture a memory to share with your trip mates!
          </Typography>
          <label htmlFor="media-file-input">
            <Button
              component="span"
              variant="contained"
              startIcon={<CloudUploadIcon />}
            >
              Upload Media
            </Button>
          </label>
        </Paper>
      </Fade>
    );
  }

  return (
    <Box>
      <Box sx={{ mb: { xs: 2, md: 3 }, display: 'flex', alignItems: { xs: 'stretch', sm: 'center' }, justifyContent: 'space-between', flexDirection: { xs: 'column', sm: 'row' }, flexWrap: 'wrap', gap: { xs: 1.5, md: 2 } }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ xs: 'flex-start', sm: 'center' }}>
          <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center', fontWeight: 600 }}>
            <PermMediaIcon sx={{ mr: 2, color: 'primary.main' }} />
            Media
          </Typography>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Chip size="small" color="primary" variant="outlined" label={`${totalMediaCount} media`} />
            {(sortBy || groupBy) && <Chip size="small" color="secondary" variant="outlined" label={`${visibleMediaCount} shown`} />}
          </Stack>
        </Stack>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'auto auto auto' }, alignItems: 'center', justifyContent: { xs: 'stretch', sm: 'flex-end' }, gap: 1, width: { xs: '100%', sm: 'auto' } }}>
          {uploadInput}

          <label htmlFor="media-file-input" style={{ display: 'inline-flex', width: '100%' }}>
            <Button
              component="span"
              variant="contained"
              startIcon={<CloudUploadIcon />}
              size="small"
              fullWidth
            >
              Upload
            </Button>
          </label>

          {selectionMode && selectedPhotos.size > 0 && (
            <Button
              variant="contained"
              startIcon={<DownloadIcon />}
              onClick={() => onBulkDownload(getSelectedMedia())}
              size="small"
              disabled={selectedPhotos.size === 0}
              sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' } }}
            >
              Download Selected ({selectedPhotos.size})
            </Button>
          )}

          {selectionMode && selectedPhotos.size > 0 && (
            <Button
              variant="contained"
              color="error"
              startIcon={<DeleteIcon />}
              onClick={() => onBulkDelete(getSelectedMedia())}
              size="small"
              disabled={selectedPhotos.size === 0}
              sx={{ gridColumn: { xs: '1 / -1', sm: 'auto' } }}
            >
              Delete Selected ({selectedPhotos.size})
            </Button>
          )}

          <Button
            variant={selectionMode ? "outlined" : "contained"}
            onClick={_onToggleSelectionMode}
            size="small"
            fullWidth
          >
            {selectionMode ? 'Cancel Selection' : 'Select Media'}
          </Button>
        </Box>
      </Box>

      <Box sx={{ mb: { xs: 2, md: 3 }, display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr auto' }, alignItems: 'center', gap: { xs: 1.5, md: 2 } }}>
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

      <Box sx={{ mb: { xs: 2, md: 3 }, display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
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
        {(searchQuery || typeFilter !== 'all' || uploaderFilter !== 'all' || dateFilter !== 'all') && (
          <Button size="small" variant="text" startIcon={<ClearIcon />} onClick={() => {
            setSearchQuery('');
            setTypeFilter('all');
            setUploaderFilter('all');
            setDateFilter('all');
          }}>
            Clear filters
          </Button>
        )}
      </Box>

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

      {(() => {
    const result = getSortedAndGroupedPhotos;

        if (Array.isArray(result)) {
          return (
            <Box>
            {Array.from({ length: Math.ceil(result.length / MEDIA_PAGE_BLOCK_SIZE) }, (_, pageIndex) => (
              <ImageList key={`media-page-${pageIndex}`} variant="masonry" cols={imageListCols} gap={isSmallScreen ? 4 : 8}>
              {result.slice(pageIndex * MEDIA_PAGE_BLOCK_SIZE, (pageIndex + 1) * MEDIA_PAGE_BLOCK_SIZE).map((photo) => (
                <ImageListItem key={photo.id} sx={{ borderRadius: 2, overflow: 'hidden', position: 'relative' }}>
                  <Box sx={{ position: 'relative' }}>
                    {selectionMode && (
                      <Checkbox
                        checked={selectedPhotos.has(photo.id)}
                        onChange={() => onPhotoSelect(photo.id)}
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
                    )}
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
                        <PlayIcon sx={{ fontSize: 48, color: 'text.secondary' }} />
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
                          opacity: 0,
                          transition: 'opacity 0.3s ease',
                          '&:hover': { opacity: 1 },
                          '.MuiImageListItem-root:hover &': { opacity: 1 }
                        }}
                      >
                        <IconButton
                          size="small"
                          onClick={async (e) => {
                            e.stopPropagation();
                            await onDownload(photo.url, getDownloadFilename(photo));
                          } }
                          sx={{
                            bgcolor: 'rgba(0, 0, 0, 0.6)',
                            color: 'white',
                            '&:hover': {
                              bgcolor: 'rgba(0, 0, 0, 0.8)',
                            },
                          }}
                        >
                          <DownloadIcon fontSize="small" />
                        </IconButton>
                      </Box>
                    )}
                  </Box>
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
                    <ImageListItem key={photo.id} sx={{ borderRadius: 2, overflow: 'hidden', position: 'relative' }}>
                      <Box sx={{ position: 'relative' }}>
                        {selectionMode && (
                          <Checkbox
                            checked={selectedPhotos.has(photo.id)}
                            onChange={() => onPhotoSelect(photo.id)}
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
                        )}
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
                            <PlayIcon sx={{ fontSize: 48, color: 'text.secondary' }} />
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
                              opacity: 0,
                              transition: 'opacity 0.3s ease',
                              '&:hover': { opacity: 1 },
                              '.MuiImageListItem-root:hover &': { opacity: 1 }
                            }}
                          >
                            <IconButton
                              size="small"
                              onClick={async (e) => {
                                e.stopPropagation();
                                await onDownload(photo.url, getDownloadFilename(photo));
                              }}
                              sx={{
                                bgcolor: 'rgba(0, 0, 0, 0.6)',
                                color: 'white',
                                '&:hover': {
                                  bgcolor: 'rgba(0, 0, 0, 0.8)',
                                },
                              }}
                            >
                              <DownloadIcon fontSize="small" />
                            </IconButton>
                          </Box>
                        )}
                      </Box>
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
              src={previewMedia.url}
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
          ) : previewMedia ? (
            <Box
              component="img"
              src={previewMedia.url}
              alt={previewMedia.name || 'Trip media preview'}
              sx={{
                display: 'block',
                width: '100%',
                maxHeight: '82vh',
                objectFit: 'contain',
                bgcolor: 'common.black',
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>

    </Box>
  );
};

export default MediaTab;
