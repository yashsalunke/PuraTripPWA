import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Typography, Box, Button, ImageList, ImageListItem, Checkbox, IconButton, Fade, Paper, CircularProgress, useMediaQuery, Chip, Stack } from '@mui/material';
import { PermMedia as PermMediaIcon, Download as DownloadIcon, Sort as SortIcon, SortByAlpha as SortByAlphaIcon, Group as GroupIcon, Clear as ClearIcon, CloudUpload as CloudUploadIcon, Delete as DeleteIcon } from '@mui/icons-material';
import { alpha, useTheme } from '@mui/material/styles';
import { UploadManager } from '../services/UploadManager';
import { collection, query, orderBy, limit, startAfter, getDocs, onSnapshot, QueryDocumentSnapshot } from 'firebase/firestore';
import type { Query, QuerySnapshot, DocumentData } from 'firebase/firestore';
import { db } from '../firebase/config';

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
}

const MediaTab: React.FC<MediaTabProps> = ({
  tripId,
  photos,
  totalMediaCount: tripTotalMediaCount,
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
}) => {
  const theme = useTheme();
  const isSmallScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const isMediumScreen = useMediaQuery(theme.breakpoints.down('md'));
  const imageListCols = isSmallScreen ? 2 : isMediumScreen ? 3 : 4;

  // Pagination / infinite scroll (stable refs to avoid update loops)
  const PAGE_SIZE = 50;
  const [pagedPhotos, setPagedPhotos] = useState<Photo[]>([]);
  const lastDocRef = useRef<QueryDocumentSnapshot | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // When sorting/grouping is active we fetch the full list so sorting applies to all items
  const [allPhotos, setAllPhotos] = useState<Photo[] | null>(null);
  const [loadingAll, setLoadingAll] = useState(false);
  const isFetchingAllRef = useRef(false);
  const fetchAllRunIdRef = useRef(0);
  const previousPhotoIdsRef = useRef<Set<string>>(new Set());

  const dedupePhotos = useCallback((items: Photo[]) => {
    const byId = new Map<string, Photo>();
    items.forEach((item) => byId.set(item.id, item));
    return Array.from(byId.values());
  }, []);

  const fetchPage = useCallback(async (isFirst = false) => {
    if (!tripId) return;
    try {
      setLoadingMore(true);
      const q = isFirst
        ? query(collection(db, 'trips', tripId, 'photos'), orderBy('uploadedAt', 'desc'), limit(PAGE_SIZE))
        : (lastDocRef.current
            ? query(collection(db, 'trips', tripId, 'photos'), orderBy('uploadedAt', 'desc'), startAfter(lastDocRef.current), limit(PAGE_SIZE))
            : query(collection(db, 'trips', tripId, 'photos'), orderBy('uploadedAt', 'desc'), limit(PAGE_SIZE)));

      const snap = await getDocs(q);
      const docs: Photo[] = [];
      snap.forEach((d) => docs.push({ ...(d.data() as Photo), id: d.id }));

      if (isFirst) {
        setPagedPhotos(dedupePhotos(docs));
      } else {
        setPagedPhotos((prev) => dedupePhotos([...prev, ...docs]));
      }

      const last = snap.docs[snap.docs.length - 1] || null;
      lastDocRef.current = last;
      setHasMore(snap.docs.length === PAGE_SIZE);
    } catch (err) {
      console.error('Failed to fetch photos page', err);
    } finally {
      setLoadingMore(false);
    }
  }, [tripId, dedupePhotos]);

  // Fetch all pages (used when sorting or grouping to ensure operations run across whole collection)
  const fetchAllPages = useCallback(async () => {
    if (!tripId) return [];
    isFetchingAllRef.current = true;
    setLoadingAll(true);
    const runId = ++fetchAllRunIdRef.current;

    try {
      const all: Photo[] = [];
      let last: QueryDocumentSnapshot | null = null;
      let more = true;
      while (more) {
        const q: Query<DocumentData> = last
          ? query(collection(db, 'trips', tripId, 'photos'), orderBy('uploadedAt', 'desc'), startAfter(last), limit(PAGE_SIZE))
          : query(collection(db, 'trips', tripId, 'photos'), orderBy('uploadedAt', 'desc'), limit(PAGE_SIZE));

        const snap: QuerySnapshot<DocumentData> = await getDocs(q);
        snap.forEach((d: QueryDocumentSnapshot<DocumentData>) => all.push({ ...(d.data() as Photo), id: d.id }));

        if (fetchAllRunIdRef.current !== runId) {
          return [];
        }

        if (snap.docs.length < PAGE_SIZE) {
          more = false;
        } else {
          last = snap.docs[snap.docs.length - 1] || null;
        }
      }

      const uniquePhotos = dedupePhotos(all);
      setAllPhotos(uniquePhotos);
      return uniquePhotos;
    } catch (err) {
      console.error('Failed to fetch photos for full sort/group', err);
      return [];
    } finally {
      if (fetchAllRunIdRef.current === runId) {
        isFetchingAllRef.current = false;
        setLoadingAll(false);
      }
    }
  }, [tripId, dedupePhotos]);

  useEffect(() => {
    const currentPhotoIds = new Set(photos.map((photo) => photo.id));
    const previousPhotoIds = previousPhotoIdsRef.current;
    const removedPhotoIds = Array.from(previousPhotoIds).filter((photoId) => !currentPhotoIds.has(photoId));

    if (removedPhotoIds.length > 0) {
      const removedSet = new Set(removedPhotoIds);
      setPagedPhotos((prev) => prev.filter((photo) => !removedSet.has(photo.id)));
      setAllPhotos((prev) => prev ? prev.filter((photo) => !removedSet.has(photo.id)) : prev);
    }

    previousPhotoIdsRef.current = currentPhotoIds;
  }, [photos]);

  // Initialize first page and watch for new top-level items
  useEffect(() => {
    setPagedPhotos([]);
    lastDocRef.current = null;
    setHasMore(true);
    fetchPage(true);

    // small real-time listener to detect new photo at top
    if (!tripId) return;
    const topQuery = query(collection(db, 'trips', tripId, 'photos'), orderBy('uploadedAt', 'desc'), limit(1));
    const unsub = onSnapshot(topQuery, (snap) => {
      if (!snap.empty) {
        const newest = snap.docs[0];
        setPagedPhotos((prev) => {
          if (prev.length === 0 || prev[0].id !== newest.id) {
            // prepend newest doc
            const data = { ...(newest.data() as Photo), id: newest.id };
            return dedupePhotos([data, ...prev]);
          }
          return prev;
        });
      }
    });

    return () => unsub();
  }, [tripId, fetchPage, dedupePhotos]);

  // When the user toggles sort/group, fetch the entire collection so the view reflects full dataset
  useEffect(() => {
    if (!tripId) return;
    if (sortBy || groupBy) {
      setAllPhotos(null);
      fetchAllPages();
    } else {
      setAllPhotos(null);
    }
  }, [tripId, sortBy, sortOrder, groupBy, fetchAllPages]);

  // intersection observer to load more when sentinel visible
  useEffect(() => {
    if (!sentinelRef.current) return;
    const obs = new IntersectionObserver((entries) => {
      const e = entries[0];
      if (e.isIntersecting && hasMore && !loadingMore) {
        fetchPage(false);
      }
    });
    obs.observe(sentinelRef.current);
    return () => obs.disconnect();
  }, [hasMore, loadingMore, fetchPage]);

  const getSortedAndGroupedPhotos = () => {
    // If sorting or grouping is active, prefer the full fetched `allPhotos` list (if present),
    // otherwise fall back to realtime `photos`. Without sort/group, use paged result for efficiency.
    const source = (sortBy || groupBy) ? (allPhotos ?? photos) : (pagedPhotos.length ? pagedPhotos : photos);
    const sortedPhotos = dedupePhotos(source);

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
            aValue = a.uploadedBy;
            bValue = b.uploadedBy;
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
  };

  // Helper to compute currently visible photo ids (used by Select All and counts)
  const getVisibleIds = () => {
    const result = getSortedAndGroupedPhotos();
    const ids = Array.isArray(result)
      ? result.map(p => p.id)
      : Object.keys(result).reduce((acc: string[], k) => acc.concat(result[k].map(p => p.id)), []);
    return Array.from(new Set(ids));
  };

  const getKnownPhotos = () => {
    return dedupePhotos([...(allPhotos ?? []), ...photos, ...pagedPhotos]);
  };

  const getKnownAllIds = () => {
    return getKnownPhotos().map((photo) => photo.id);
  };

  const getSelectedMedia = () => {
    const mediaById = new Map(getKnownPhotos().map((photo) => [photo.id, photo]));
    return Array.from(selectedPhotos)
      .map((photoId) => mediaById.get(photoId))
      .filter((photo): photo is Photo => Boolean(photo));
  };

  const handleSelectAllMedia = async () => {
    const allIds = (await fetchAllPages()).map((photo) => photo.id);
    onSelectAll(Array.from(new Set(allIds)));
  };

  const getDownloadFilename = (photo: Photo) => {
    if (photo.name) return photo.name;
    const extension = photo.type === 'video' ? 'mp4' : 'jpg';
    return `trip-media-${photo.id}.${extension}`;
  };

  const visibleMediaCount = getVisibleIds().length;
  const totalMediaCount = Math.max(tripTotalMediaCount ?? 0, photos.length, pagedPhotos.length, allPhotos?.length ?? 0);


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
        Array.from(files).forEach((f) => {
          try {
            UploadManager.startUpload(tripId, f);
          } catch (err) {
            console.error('Upload start failed', err);
          }
        });
        (e.target as HTMLInputElement).value = '';
      }}
    />
  );

  // If there are no photos in props AND no paged photos yet, show 'No media'.
  // If the first page is loading, show a spinner instead.
  if (pagedPhotos.length === 0 && photos.length === 0) {
    if (loadingMore) {
      return (
        <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '45vh' }}>
          <CircularProgress />
        </Box>
      );
    }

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
            <Chip size="small" color="primary" variant="outlined" label={`All media: ${totalMediaCount}`} />
            <Chip size="small" color="secondary" variant="outlined" label={`Showing: ${visibleMediaCount}`} />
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

      {selectionMode && (
        <Box sx={{ mb: 2 }}>
          <Button
            size="small"
            onClick={handleSelectAllMedia}
            disabled={loadingAll}
            sx={{ mr: 2 }}
          >
            {loadingAll ? 'Loading...' : (selectedPhotos.size > 0 && selectedPhotos.size === getKnownAllIds().length ? 'Deselect All' : 'Select All')}
          </Button>
          {selectedPhotos.size > 0 && (
            <Typography variant="body2" color="text.secondary">
              {selectedPhotos.size} of {Math.max(getKnownAllIds().length, getVisibleIds().length)} selected
            </Typography>
          )}
        </Box>
      )}

      {(() => {
        const result = getSortedAndGroupedPhotos();

        if (Array.isArray(result)) {
          return (
            <>
            {loadingAll && (
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
                <CircularProgress size={18} />
                <Typography variant="body2" color="text.secondary">Loading full list for sort/group...</Typography>
              </Box>
            )}
            <ImageList variant="masonry" cols={imageListCols} gap={isSmallScreen ? 10 : 16}>
              {result.map((photo) => (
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
                    {photo.type === 'video' ? (
                      <video
                        src={photo.url}
                        controls
                        style={{
                          width: '100%',
                          height: 'auto',
                          objectFit: 'cover',
                          borderRadius: 8,
                          cursor: selectionMode ? 'default' : 'pointer',
                          transition: 'transform 0.3s ease',
                          boxShadow: theme.palette.mode === 'dark' ? '0 4px 12px rgba(0,0,0,0.3)' : '0 4px 12px rgba(0,0,0,0.15)',
                        }}
                        onMouseEnter={(e) => !selectionMode && (e.currentTarget.style.transform = 'scale(1.05)')}
                        onMouseLeave={(e) => !selectionMode && (e.currentTarget.style.transform = 'scale(1)')}
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                      />
                    ) : (
                      <img
                        src={photo.url}
                        alt="Trip photo"
                        loading="lazy"
                        style={{
                          width: '100%',
                          height: 'auto',
                          objectFit: 'cover',
                          borderRadius: 8,
                          cursor: selectionMode ? 'default' : 'pointer',
                          transition: 'transform 0.3s ease',
                          boxShadow: theme.palette.mode === 'dark' ? '0 4px 12px rgba(0,0,0,0.3)' : '0 4px 12px rgba(0,0,0,0.15)',
                        }}
                        onClick={() => !selectionMode && window.open(photo.url, '_blank')}
                        onMouseEnter={(e) => !selectionMode && (e.currentTarget.style.transform = 'scale(1.05)')}
                        onMouseLeave={(e) => !selectionMode && (e.currentTarget.style.transform = 'scale(1)')}
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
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
            <div ref={sentinelRef} style={{ height: 1 }} />
            {loadingMore && (
              <Box sx={{ display: 'flex', justifyContent: 'center', mt: 2 }}>
                <CircularProgress size={24} />
              </Box>
            )}
            {!loadingMore && hasMore && (
              <Typography variant="body2" color="text.secondary" sx={{ mt: 2, textAlign: 'center' }}>Scroll to load more</Typography>
            )}
            </>
          );
        }

        const grouped = result as Record<string, Photo[]>;
        const groupKeys = Object.keys(grouped);

        return (
          <Box>
            {groupKeys.map((groupKey) => (
              <Box key={groupKey} sx={{ mb: 3 }}>
                <Typography variant="subtitle1" sx={{ mb: 1, fontWeight: 600 }}>{groupKey} ({grouped[groupKey].length})</Typography>
                <ImageList variant="masonry" cols={imageListCols} gap={isSmallScreen ? 10 : 16}>
                  {grouped[groupKey].map((photo) => (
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
                        {photo.type === 'video' ? (
                          <video
                            src={photo.url}
                            controls
                            style={{
                              width: '100%',
                              height: 'auto',
                              objectFit: 'cover',
                              borderRadius: 8,
                              cursor: selectionMode ? 'default' : 'pointer',
                              transition: 'transform 0.3s ease',
                              boxShadow: theme.palette.mode === 'dark' ? '0 4px 12px rgba(0,0,0,0.3)' : '0 4px 12px rgba(0,0,0,0.15)',
                            }}
                            onMouseEnter={(e) => !selectionMode && (e.currentTarget.style.transform = 'scale(1.05)')}
                            onMouseLeave={(e) => !selectionMode && (e.currentTarget.style.transform = 'scale(1)')}
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                        ) : (
                          <img
                            src={photo.url}
                            alt="Trip photo"
                            loading="lazy"
                            style={{
                              width: '100%',
                              height: 'auto',
                              objectFit: 'cover',
                              borderRadius: 8,
                              cursor: selectionMode ? 'default' : 'pointer',
                              transition: 'transform 0.3s ease',
                              boxShadow: theme.palette.mode === 'dark' ? '0 4px 12px rgba(0,0,0,0.3)' : '0 4px 12px rgba(0,0,0,0.15)',
                            }}
                            onClick={() => !selectionMode && window.open(photo.url, '_blank')}
                            onMouseEnter={(e) => !selectionMode && (e.currentTarget.style.transform = 'scale(1.05)')}
                            onMouseLeave={(e) => !selectionMode && (e.currentTarget.style.transform = 'scale(1)')}
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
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
              </Box>
            ))}
          </Box>
        );
      })()}

    </Box>
  );
};

export default MediaTab;
