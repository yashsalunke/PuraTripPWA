import React from 'react';
import { Typography, Box, Button, ImageList, ImageListItem, Checkbox, IconButton, Fade, Paper } from '@mui/material';
import { PermMedia as PermMediaIcon, Download as DownloadIcon, Sort as SortIcon, SortByAlpha as SortByAlphaIcon, Group as GroupIcon, Clear as ClearIcon } from '@mui/icons-material';
import { useTheme } from '@mui/material/styles';

interface Photo {
  id: string;
  url: string;
  uploadedBy: string;
  uploadedAt: any;
  type: string;
  size?: number;
}

interface MediaTabProps {
  photos: Photo[];
  selectionMode: boolean;
  selectedPhotos: Set<string>;
  sortBy: 'date' | 'size' | 'uploadedBy' | null;
  sortOrder: 'asc' | 'desc';
  groupBy: 'date' | 'uploadedBy' | null;
  onToggleSelectionMode: () => void;
  onSelectAll: () => void;
  onPhotoSelect: (photoId: string) => void;
  onBulkDownload: () => void;
  onSort: (sortType: 'date' | 'size' | 'uploadedBy') => void;
  onGroup: (groupType: 'date' | 'uploadedBy') => void;
  onClearSortAndGroup: () => void;
  onDownload: (url: string, filename: string) => void;
}

const MediaTab: React.FC<MediaTabProps> = ({
  photos,
  selectionMode,
  selectedPhotos,
  sortBy,
  sortOrder,
  groupBy,
  onToggleSelectionMode,
  onSelectAll,
  onPhotoSelect,
  onBulkDownload,
  onSort,
  onGroup,
  onClearSortAndGroup,
  onDownload,
}) => {
  const theme = useTheme();

  const getSortedAndGroupedPhotos = () => {
    let sortedPhotos = [...photos];

    if (sortBy) {
      sortedPhotos.sort((a, b) => {
        let aValue: any, bValue: any;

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

  if (photos.length === 0) {
    return (
      <Fade in={true}>
        <Paper elevation={2} sx={{ p: 6, textAlign: 'center', borderRadius: 4, bgcolor: 'background.paper', border: '2px dashed', borderColor: 'divider' }}>
          <PermMediaIcon sx={{ fontSize: 64, color: 'text.secondary', mb: 3 }} />
          <Typography variant="h5" color="text.secondary" sx={{ mb: 2 }}>
            No media yet
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Capture a memory to share with your trip mates!
          </Typography>
        </Paper>
      </Fade>
    );
  }

  return (
    <Box>
      <Box sx={{ mb: 3, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
        <Typography variant="h6" sx={{ display: 'flex', alignItems: 'center', fontWeight: 600 }}>
          <PermMediaIcon sx={{ mr: 2, color: 'primary.main' }} />
          Media ({photos.length})
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          {selectionMode && selectedPhotos.size > 0 && (
            <Button
              variant="contained"
              startIcon={<DownloadIcon />}
              onClick={onBulkDownload}
              size="small"
            >
              Download Selected ({selectedPhotos.size})
            </Button>
          )}
          <Button
            variant={selectionMode ? "outlined" : "contained"}
            onClick={onToggleSelectionMode}
            size="small"
          >
            {selectionMode ? 'Cancel Selection' : 'Select Media'}
          </Button>
        </Box>
      </Box>

      <Box sx={{ mb: 3, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 2 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Typography variant="body2" sx={{ mr: 1, fontWeight: 500 }}>Sort by:</Typography>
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
          <Typography variant="body2" sx={{ mr: 1, fontWeight: 500 }}>Group by:</Typography>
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
            onClick={onSelectAll}
            sx={{ mr: 2 }}
          >
            {selectedPhotos.size === photos.length ? 'Deselect All' : 'Select All'}
          </Button>
          {selectedPhotos.size > 0 && (
            <Typography variant="body2" color="text.secondary">
              {selectedPhotos.size} of {photos.length} selected
            </Typography>
          )}
        </Box>
      )}

      {(() => {
        const result = getSortedAndGroupedPhotos();

        if (Array.isArray(result)) {
          return (
            <ImageList variant="masonry" cols={4} gap={16}>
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
                          bgcolor: 'rgba(255, 255, 255, 0.8)',
                          '&.Mui-checked': {
                            bgcolor: 'rgba(25, 118, 210, 0.8)',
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
                          onClick={(e) => {
                            e.stopPropagation();
                            const filename = photo.type === 'video' ? `trip-video-${photo.id}.mp4` : `trip-photo-${photo.id}.jpg`;
                            onDownload(photo.url, filename);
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
          );
        }

        const grouped = result as Record<string, Photo[]>;
        const groupKeys = Object.keys(grouped);

        return (
          <Box>
            {groupKeys.map((groupKey) => (
              <Box key={groupKey} sx={{ mb: 3 }}>
                <Typography variant="subtitle1" sx={{ mb: 1, fontWeight: 600 }}>{groupKey} ({grouped[groupKey].length})</Typography>
                <ImageList variant="masonry" cols={4} gap={16}>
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
                              bgcolor: 'rgba(255, 255, 255, 0.8)',
                              '&.Mui-checked': {
                                bgcolor: 'rgba(25, 118, 210, 0.8)',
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
                              onClick={(e) => {
                                e.stopPropagation();
                                const filename = photo.type === 'video' ? `trip-video-${photo.id}.mp4` : `trip-photo-${photo.id}.jpg`;
                                onDownload(photo.url, filename);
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