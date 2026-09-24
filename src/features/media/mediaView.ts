export interface MediaItem {
  id: string;
  url: string;
  uploadedBy: string;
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
  favorite?: boolean;
  caption?: string;
  tags?: string[];
  album?: string;
  location?: string;
  deletedAt?: unknown;
  deletedBy?: string | null;
}

export type MediaSort = 'date' | 'size' | 'uploadedBy' | null;
export type MediaGroup = 'date' | 'uploadedBy' | null;
export type MediaTypeFilter = 'all' | 'photo' | 'video';
export type MediaDateFilter = 'all' | 'today' | '7days' | '30days';

export interface MediaViewOptions {
  searchQuery: string;
  typeFilter: MediaTypeFilter;
  uploaderFilter: string;
  favoritesOnly: boolean;
  dateFilter: MediaDateFilter;
  fromDate: string;
  toDate: string;
  minSizeMb: string;
  maxSizeMb: string;
  sortBy: MediaSort;
  sortOrder: 'asc' | 'desc';
  groupBy: MediaGroup;
  getUserName: (email: string) => string;
}

export const dedupeMedia = (items: MediaItem[]) => Array.from(new Map(items.map((item) => [item.id, item])).values());

export const buildMediaView = (items: MediaItem[], options: MediaViewOptions): MediaItem[] | Record<string, MediaItem[]> => {
  const normalizedSearch = options.searchQuery.trim().toLowerCase();
  const now = Date.now();
  const dateCutoff = options.dateFilter === 'today'
    ? new Date().setHours(0, 0, 0, 0)
    : options.dateFilter === '7days' ? now - 7 * 86400000
      : options.dateFilter === '30days' ? now - 30 * 86400000 : 0;
  const sorted = dedupeMedia(items).filter((photo) => {
    const uploadedTime = photo.uploadedAt?.toDate().getTime() || 0;
    if (options.typeFilter !== 'all' && photo.type !== options.typeFilter) return false;
    if (options.uploaderFilter !== 'all' && photo.uploadedBy !== options.uploaderFilter) return false;
    if (options.favoritesOnly && !photo.favorite) return false;
    if (dateCutoff && uploadedTime < dateCutoff) return false;
    if (options.fromDate && uploadedTime < new Date(`${options.fromDate}T00:00:00`).getTime()) return false;
    if (options.toDate && uploadedTime > new Date(`${options.toDate}T23:59:59.999`).getTime()) return false;
    const sizeMb = (photo.size || 0) / (1024 * 1024);
    if (options.minSizeMb && sizeMb < Number(options.minSizeMb)) return false;
    if (options.maxSizeMb && sizeMb > Number(options.maxSizeMb)) return false;
    return !normalizedSearch || `${photo.name || ''} ${options.getUserName(photo.uploadedBy)}`.toLowerCase().includes(normalizedSearch);
  });

  if (options.sortBy) {
    sorted.sort((left, right) => {
      const value = (photo: MediaItem): number | string => options.sortBy === 'date'
        ? photo.uploadedAt?.toDate().getTime() || 0
        : options.sortBy === 'size' ? photo.size || 0 : options.getUserName(photo.uploadedBy);
      const comparison = value(left) > value(right) ? 1 : -1;
      return options.sortOrder === 'asc' ? comparison : -comparison;
    });
  }

  if (!options.groupBy) return sorted;
  return sorted.reduce<Record<string, MediaItem[]>>((groups, photo) => {
    const key = options.groupBy === 'date' ? photo.uploadedAt?.toDate().toDateString() || 'Unknown Date' : photo.uploadedBy;
    (groups[key] ||= []).push(photo);
    return groups;
  }, {});
};
