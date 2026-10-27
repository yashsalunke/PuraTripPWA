// Centralizes progress, cancellation, and cleanup for large media uploads.
/* eslint-disable no-control-regex, prefer-const */
/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable no-empty */
import { auth, storage, db, functionsBaseUrl } from '../firebase/config';
import { ref, uploadBytesResumable, getDownloadURL, getBytes } from 'firebase/storage';
import type { UploadTask } from 'firebase/storage';
import { addDoc, collection, Timestamp, getDoc, doc, updateDoc, setDoc } from 'firebase/firestore';
import { createNotification } from '../utils/notificationManager';
import { formatAuthUserNameEmail } from '../utils/userDisplay';
import { toast } from 'react-toastify';
import { getErrorDetails, reportOperationalEvent } from '../utils/operationalEvents';
import { runWriteOnce } from '../utils/writeGate';

export type UploadState = {
  ownerUid?: string;
  id: string;
  tripId: string;
  fileName: string;
  fileType: string;
  progress: number; // 0 - 100
  status: 'queued' | 'uploading' | 'paused' | 'failed' | 'completed' | 'canceled';
  error?: string;
  downloadURL?: string;
  batchId?: string;
  retryCount?: number;

};

type ThumbnailResult = {
  blob: Blob;
  width: number;
  height: number;
};

type ExistingMedia = {
  id: string;
  url: string;
  type: string;
  name?: string;
  storagePath?: string;
  originalUrl?: string;
  thumbnailUrl?: string;
  thumbnailVersion?: number;
};

type MediaUploadBatch = {
  tripId: string;
  total: number;
  completed: number;
  failed: number;
  notified: boolean;
};

const DOCUMENT_EXTENSIONS = new Set([
  '.pdf', '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.txt', '.rtf', '.csv', '.zip', '.png', '.jpg', '.jpeg', '.gif', '.bmp', '.tiff', '.svg',
]);

const DOCUMENT_MIME_PREFIXES = [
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
];

const THUMBNAIL_MAX_SIZE = 480;
const THUMBNAIL_QUALITY = 0.72;
export const PHOTO_THUMBNAIL_VERSION = 2;
export const VIDEO_THUMBNAIL_VERSION = 3;
const MAX_CONCURRENT_MEDIA_UPLOADS = 2;
const MEDIA_UPLOAD_DB = 'puratrip-media-upload-queue';
const MEDIA_UPLOAD_DB_VERSION = 1;
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.bmp', '.tif', '.tiff', '.svg', '.heic', '.heif']);
const VIDEO_EXTENSIONS = new Set(['.mp4', '.mov', '.m4v', '.webm', '.avi', '.mkv']);

const getFileExtension = (name: string) => {
  const extensionIndex = name.lastIndexOf('.');
  return extensionIndex >= 0 ? name.slice(extensionIndex).toLowerCase() : '';
};

const isHeicFile = (file: Pick<File, 'name' | 'type'>) => {
  const mimeType = file.type.toLowerCase();
  return ['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence'].includes(mimeType)
    || ['.heic', '.heif'].includes(getFileExtension(file.name));
};

const isImageFile = (file: Pick<File, 'name' | 'type'>) => file.type.startsWith('image/') || IMAGE_EXTENSIONS.has(getFileExtension(file.name));
const isVideoFile = (file: Pick<File, 'name' | 'type'>) => file.type.startsWith('video/') || VIDEO_EXTENSIONS.has(getFileExtension(file.name));
const heicConversionCache = new Map<string, Blob>();

type PersistedMediaUpload = {
  ownerUid?: string;
  id: string;
  batchId: string;
  tripId: string;
  file: Blob;
  fileName: string;
  fileType: string;
  fileSize: number;
  createdAt: number;
  status: UploadState['status'];
  progress: number;
  retryCount?: number;
};

type PersistedMediaBatch = MediaUploadBatch & { batchId: string; updatedAt: number; ownerUid?: string };

const openMediaUploadDb = (): Promise<IDBDatabase | null> => {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(MEDIA_UPLOAD_DB, MEDIA_UPLOAD_DB_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains('uploads')) database.createObjectStore('uploads', { keyPath: 'id' });
      if (!database.objectStoreNames.contains('batches')) database.createObjectStore('batches', { keyPath: 'batchId' });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Could not open upload queue.'));
  });
};

const sanitizeStorageName = (name: string) => {
  const normalized = name.normalize('NFKC').replace(/[\\/#?%\u0000-\u001F]/g, '-').trim();
  return normalized.slice(0, 180) || 'media-file';
};

export const isSupportedDocumentFile = (file: File) => {
  const extension = file.name.split('.').pop()?.toLowerCase() || '';
  return DOCUMENT_EXTENSIONS.has(extension) || DOCUMENT_MIME_PREFIXES.some((prefix) => file.type.startsWith(prefix));
};

const canvasToBlob = (canvas: HTMLCanvasElement, type = 'image/jpeg', quality = THUMBNAIL_QUALITY) => (
  new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Could not create media thumbnail.'));
      }
    }, type, quality);
  })
);

const drawThumbnail = async (source: CanvasImageSource, width: number, height: number, rejectBlankFrame = false): Promise<ThumbnailResult> => {
  if (!width || !height) {
    throw new Error('Media thumbnail source has no dimensions.');
  }

  const scale = Math.min(THUMBNAIL_MAX_SIZE / width, THUMBNAIL_MAX_SIZE / height, 1);
  const thumbWidth = Math.max(1, Math.round(width * scale));
  const thumbHeight = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = thumbWidth;
  canvas.height = thumbHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not prepare media thumbnail.');
  ctx.drawImage(source, 0, 0, thumbWidth, thumbHeight);

  if (rejectBlankFrame) {
    const sampleWidth = Math.min(thumbWidth, 160);
    const sampleHeight = Math.min(thumbHeight, 160);
    const sample = ctx.getImageData(0, 0, sampleWidth, sampleHeight).data;
    let nonBlackPixels = 0;
    let minimumLuma = 255;
    let maximumLuma = 0;
    for (let y = 0; y < sampleHeight; y += 4) {
      for (let x = 0; x < sampleWidth; x += 4) {
        const index = (y * sampleWidth + x) * 4;
        const luma = Math.round((sample[index] + sample[index + 1] + sample[index + 2]) / 3);
        minimumLuma = Math.min(minimumLuma, luma);
        maximumLuma = Math.max(maximumLuma, luma);
        if (luma > 8) {
          nonBlackPixels++;
        }
      }
    }

    const sampledPixels = Math.ceil(sampleWidth / 4) * Math.ceil(sampleHeight / 4);
    if (nonBlackPixels < Math.max(12, Math.floor(sampledPixels * 0.01)) && maximumLuma - minimumLuma < 12) {
      throw new Error('Video thumbnail frame was blank.');
    }
  }

  const blob = await canvasToBlob(canvas);
  return { blob, width: thumbWidth, height: thumbHeight };
};

const waitForPaint = () => new Promise<void>((resolve) => {
  if (typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(() => resolve());
  } else {
    window.setTimeout(resolve, 50);
  }
});

const createImageThumbnail = (file: File): Promise<ThumbnailResult> => (
  new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);

    image.onload = async () => {
      try {
        resolve(await drawThumbnail(image, image.naturalWidth, image.naturalHeight));
      } catch (error) {
        reject(error);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not load image thumbnail.'));
    };

    image.src = objectUrl;
  })
);

export const convertHeicToJpeg = async (blob: Blob, name = 'media.heic', cacheKey?: string): Promise<Blob> => {
  const key = cacheKey || `${name}:${blob.size}:${blob.type}`;
  const cached = heicConversionCache.get(key);
  if (cached) return cached;
  const { default: heic2any } = await import('heic2any');
  const converted = await heic2any({ blob, toType: 'image/jpeg', quality: 0.92 });
  const jpegBlob = Array.isArray(converted) ? converted[0] : converted;
  if (!jpegBlob) throw new Error('Could not convert HEIC image.');
  heicConversionCache.set(key, jpegBlob);
  return jpegBlob;
};

const createHeicThumbnail = async (file: File): Promise<ThumbnailResult> => {
  const jpegBlob = await convertHeicToJpeg(file, file.name, `${file.name}:${file.size}:${file.lastModified}`);
  const jpegName = file.name.replace(/\.(heic|heif)$/i, '.jpg');
  return createImageThumbnail(new File([jpegBlob], jpegName, { type: 'image/jpeg' }));
};

const createVideoThumbnail = (file: File): Promise<ThumbnailResult> => (
  new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const objectUrl = URL.createObjectURL(file);
    let settled = false;
    let attempts = 0;
    let timeoutId: number | undefined;
    let startedSeeking = false;

    const cleanup = () => {
      if (timeoutId) window.clearTimeout(timeoutId);
      video.pause();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(objectUrl);
    };

    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      callback();
      cleanup();
    };

    const seekNextFrame = () => {
      if (settled) return;
      attempts++;
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
      const seekTimes = [0.05, 0.2, duration * 0.4, duration * 0.65, duration * 0.85]
        .map((time) => Math.max(0, Math.min(time, Math.max(0, duration - 0.05))));
      video.currentTime = seekTimes[Math.min(attempts - 1, seekTimes.length - 1)] || 0;
    };

    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';

    timeoutId = window.setTimeout(() => {
      finish(() => reject(new Error('Video thumbnail timed out.')));
    }, 15000);

    const startSeeking = () => {
      if (startedSeeking || video.readyState < 2) return;
      startedSeeking = true;
      seekNextFrame();
    };

    video.onloadedmetadata = startSeeking;
    video.onloadeddata = startSeeking;

    video.onseeked = async () => {
      try {
        await waitForPaint();
        const thumbnail = await drawThumbnail(video, video.videoWidth, video.videoHeight, true);
        finish(() => resolve(thumbnail));
      } catch (error) {
        if (attempts < 5) {
          seekNextFrame();
        } else {
          finish(() => reject(error));
        }
      }
    };

    video.onerror = () => {
      finish(() => reject(new Error('Could not load video thumbnail.')));
    };

    video.src = objectUrl;
    video.load();
  })
);

const createThumbnail = async (file: File): Promise<ThumbnailResult | null> => {
  try {
    if (isHeicFile(file)) return await createHeicThumbnail(file);
    if (isImageFile(file)) return await createImageThumbnail(file);
    if (isVideoFile(file)) return await createVideoThumbnail(file);
  } catch (error) {
    console.error('Thumbnail generation failed', error);
  }

  return null;
};

const waitForUpload = (task: ReturnType<typeof uploadBytesResumable>) => (
  new Promise<void>((resolve, reject) => {
    task.on('state_changed', undefined, reject, resolve);
  })
);

const getAuthHeaders = async (): Promise<Record<string, string>> => {
  const user = auth.currentUser;
  if (!user) return {};
  return { Authorization: `Bearer ${await user.getIdToken()}` };
};

const getStorageInfoFromUrl = (storageUrl: string): { bucket: string; objectPath: string } | null => {
  const storageMatch = storageUrl.match(/https:\/\/firebasestorage\.googleapis\.com\/v0\/b\/([^/]+)\/o\/(.+)$/);
  if (!storageMatch) return null;

  return {
    bucket: decodeURIComponent(storageMatch[1]),
    objectPath: decodeURIComponent(storageMatch[2].split(/[?#]/)[0]),
  };
};

export const fetchOriginalMediaBlob = async (tripId: string, media: ExistingMedia): Promise<Blob> => {
  const storageInfo = media.storagePath
    ? {
        bucket: String(storage.app.options.storageBucket || '').trim(),
        objectPath: media.storagePath,
      }
    : getStorageInfoFromUrl(media.url);
  let lastError: unknown = null;

  if (storageInfo?.objectPath) {
    const params = new URLSearchParams({
      path: storageInfo.objectPath,
      bucket: storageInfo.bucket,
      filename: media.name || storageInfo.objectPath.split('/').pop() || media.id,
      tripId,
    });
    const headers = await getAuthHeaders();
    const relativeUrl = `/download?${params.toString()}`;
    const projectFunctionUrl = `${functionsBaseUrl}/downloadFile?${params.toString()}`;
    const urls = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      ? [projectFunctionUrl, relativeUrl]
      : [relativeUrl, projectFunctionUrl];

    for (const proxyUrl of urls) {
      try {
        const response = await fetch(proxyUrl, { headers });
        if (!response.ok) throw new Error(`Proxy HTTP ${response.status}`);
        const blob = await response.blob();
        const sample = new TextDecoder().decode(await blob.slice(0, 128).arrayBuffer());
        if (blob.type.includes('text/html') || /<html|<!doctype/i.test(sample)) throw new Error('Download proxy returned HTML instead of the original media.');
        return blob;
      } catch (error) {
        lastError = error;
      }
    }
  }

  if (media.type === 'video') {
    throw lastError || new Error('Could not fetch original video through the download proxy.');
  }

  if (storageInfo?.objectPath) {
    try {
      const bytes = await getBytes(ref(storage, storageInfo.objectPath));
      return new Blob([bytes], { type: 'image/heic' });
    } catch (error) {
      lastError = error;
    }
  }

  const directUrls = [media.originalUrl, media.url];
  if (storageInfo?.objectPath) {
    try {
      directUrls.unshift(await getDownloadURL(ref(storage, storageInfo.objectPath)));
    } catch (error) {
      console.error('Could not resolve media storage URL', media.id, error);
    }
  }

  for (const url of directUrls.filter((candidate): candidate is string => Boolean(candidate))) {
    try {
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.blob();
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error('Could not fetch original media.');
};

class UploadManagerClass {
  private sessionUid: string | null = null;
  uploads: Record<string, UploadState> = {};
  listeners: Record<string, ((u: UploadState) => void)[]> = {};
  private mediaUploadQueue: Array<{ id: string; tripId: string; file: File }> = [];
  private activeMediaUploads = 0;
  private mediaUploadBatches: Record<string, MediaUploadBatch> = {};
  private mediaUploadFiles: Record<string, File> = {};
  private retryTimers: Record<string, number> = {};
  private persistTimers: Record<string, number> = {};
  private tasks: Record<string, UploadTask | undefined> = {};

  private aggregateToastId?: string | number;

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('puratrip:privacy-session', (event) => {
        const uid = (event as CustomEvent<string | null>).detail;
        if (uid === this.sessionUid) return;
        Object.keys(this.tasks).forEach((id) => this.pauseUpload(id));
        this.mediaUploadQueue = [];
        this.sessionUid = uid;
        if (uid) void this.restorePersistedUploads();
      });
      window.addEventListener('puratrip:clear-upload-queue', () => {
        this.sessionUid = null;
        Object.keys(this.uploads).forEach((id) => this.cancelUpload(id));
        this.mediaUploadQueue = [];
        Object.values(this.retryTimers).forEach(window.clearTimeout);
        Object.values(this.persistTimers).forEach(window.clearTimeout);
      });
      window.addEventListener('online', () => { void this.restorePersistedUploads(); });
      window.addEventListener('beforeunload', (event) => {
        if (this.hasActiveUploads()) {
          event.preventDefault();
          event.returnValue = 'Uploads are still in progress.';
        }
      });
    }
  }

  private async persistBatch(batchId: string) {
    if (!this.sessionUid) return;
    try {
      const database = await openMediaUploadDb();
      const batch = this.mediaUploadBatches[batchId];
      if (!database || !batch) return;
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction('batches', 'readwrite');
        transaction.objectStore('batches').put({ batchId, ...batch, updatedAt: Date.now() } satisfies PersistedMediaBatch);
        transaction.oncomplete = () => { database.close(); resolve(); };
        transaction.onerror = () => { database.close(); reject(transaction.error); };
      });
    } catch (error) {
      console.error('Could not persist media batch', error);
    }
  }

  private async persistUpload(id: string) {
    if (!this.sessionUid || this.uploads[id]?.ownerUid !== this.sessionUid) return;
    try {
      const database = await openMediaUploadDb();
      const state = this.uploads[id];
      const file = this.mediaUploadFiles[id];
      if (!database || !state || !file || !state.batchId) return;
      const record: PersistedMediaUpload = {
        id, batchId: state.batchId, tripId: state.tripId, file, ownerUid: state.ownerUid,
        fileName: file.name, fileType: file.type || 'application/octet-stream', fileSize: file.size,
        createdAt: Date.now(), status: state.status, progress: state.progress,
        retryCount: state.retryCount || 0,
      };
      await new Promise<void>((resolve, reject) => {
        const transaction = database.transaction('uploads', 'readwrite');
        transaction.objectStore('uploads').put(record);
        transaction.oncomplete = () => { database.close(); resolve(); };
        transaction.onerror = () => { database.close(); reject(transaction.error); };
      });
    } catch (error) {
      this.markPersistenceFailure(id, error);
    }
  }

  private schedulePersistUpload(id: string) {
    if (this.persistTimers[id]) return;
    this.persistTimers[id] = window.setTimeout(() => {
      delete this.persistTimers[id];
      void this.persistUpload(id);
    }, 750);
  }

  private markPersistenceFailure(id: string, error: unknown) {
    const state = this.uploads[id];
    if (!state) return;
    state.status = 'failed';
    state.error = 'This device could not save the upload queue. Free storage and try again.';
    this.notify(id);
    console.error('Could not persist media upload', error);
    const details = getErrorDetails(error);
    reportOperationalEvent('upload_queue_persistence_failed', details.message, { source: 'upload', severity: 'warning', tripId: state.tripId, metadata: { fileName: state.fileName, stack: details.stack } });
  }

  private async removePersistedUpload(id: string) {
    const database = await openMediaUploadDb();
    if (!database) return;
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction('uploads', 'readwrite');
      transaction.objectStore('uploads').delete(id);
      transaction.oncomplete = () => { database.close(); resolve(); };
      transaction.onerror = () => { database.close(); reject(transaction.error); };
    });
  }

  private async restorePersistedUploads() {
    const ownerUid = this.sessionUid;
    if (!ownerUid) return;
    const database = await openMediaUploadDb();
    if (!database) return;
    const { batches, uploads } = await new Promise<{ batches: PersistedMediaBatch[]; uploads: PersistedMediaUpload[] }>((resolve, reject) => {
      const transaction = database.transaction(['batches', 'uploads'], 'readonly');
      const batchRequest = transaction.objectStore('batches').getAll();
      const uploadRequest = transaction.objectStore('uploads').getAll();
      transaction.oncomplete = () => resolve({ batches: batchRequest.result || [], uploads: uploadRequest.result || [] });
      transaction.onerror = () => reject(transaction.error);
    }).finally(() => database.close());

    if (ownerUid !== this.sessionUid) return;
    const allowedBatches = new Set(uploads.filter((record) => record.ownerUid === ownerUid).map((record) => record.batchId));
    const staleBatchCutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
    batches.forEach(({ batchId, updatedAt, ...batch }) => {
      if (!allowedBatches.has(batchId)) return;
      if (batch.notified && updatedAt < staleBatchCutoff) return;
      this.mediaUploadBatches[batchId] = batch;
    });
    uploads.forEach((record) => {
      if (record.ownerUid !== ownerUid) return;
      const existing = this.uploads[record.id];
      if (existing) {
        if (existing.status === 'queued' && !this.mediaUploadQueue.some((queued) => queued.id === record.id)) {
          const file = this.mediaUploadFiles[record.id] || new File([record.file], record.fileName, { type: record.fileType, lastModified: record.createdAt });
          this.mediaUploadFiles[record.id] = file;
          this.mediaUploadQueue.push({ id: record.id, tripId: record.tripId, file });
        }
        return;
      }
      const file = new File([record.file], record.fileName, { type: record.fileType, lastModified: record.createdAt });
      this.mediaUploadFiles[record.id] = file;
      this.uploads[record.id] = {
        id: record.id, tripId: record.tripId, fileName: record.fileName, fileType: record.fileType, ownerUid,
        progress: 0, status: 'queued', batchId: record.batchId,
        retryCount: record.retryCount || 0,
      };
      this.mediaUploadQueue.push({ id: record.id, tripId: record.tripId, file });
      this.notify(record.id);
    });
    this.drainMediaUploadQueue();
  }

  private async showUploadNotification(batchId?: string, completedOverride?: number) {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || !('serviceWorker' in navigator)) return;
    const batch = batchId ? this.mediaUploadBatches[batchId] : undefined;
    const all = Object.values(this.uploads).filter((upload) => upload.batchId === batchId && batchId);
    const completed = completedOverride ?? (batch?.completed ?? all.filter((upload) => upload.status === 'completed').length);
    const total = batch?.total ?? all.length;
    const active = all.filter((upload) => upload.status !== 'completed' && upload.status !== 'failed' && upload.status !== 'canceled');
    const progress = total ? Math.floor((completed / total) * 100) : 0;
    const done = total > 0 && completed + (batch?.failed || 0) >= total;
    try {
      const registration = await navigator.serviceWorker.ready;
      await registration.showNotification(done ? 'Media upload complete' : 'Uploading media…', {
        body: done ? `${completed} of ${total} media items uploaded.` : `${completed} of ${total} uploaded (${progress}%).${active.length ? '' : ' Waiting for connection.'}`,
        icon: '/ic_launcher.webp', badge: '/notification-badge.png', tag: `puratrip-media-upload-${batchId || 'queue'}`,
        silent: true, data: { url: window.location.href },
      });
    } catch { /* Notifications are optional and browser-dependent. */ }
  }

  private notify(id: string) {
    const u = this.uploads[id];
    (this.listeners[id] || []).forEach((cb) => cb(u));
    // update aggregate upload toast whenever an upload state changes
    this.updateAggregateToast();
  }

  private updateAggregateToast() {
    const uploads = Object.values(this.uploads);
    const total = uploads.length;

    // If there are no tracked uploads, dismiss any existing aggregate toast
    if (total === 0) {
      if (this.aggregateToastId !== undefined) {
        try { toast.dismiss(this.aggregateToastId); } catch {}
        this.aggregateToastId = undefined;
      }
      return;
    }

    const completed = uploads.filter((u) => u.status === 'completed').length;
    //const failed = uploads.filter((u) => u.status === 'failed').length;
    const avgProgress = Math.floor(uploads.reduce((s, u) => s + (u.progress || 0), 0) / (total || 1));

    if (completed < total) {
      const content = `Uploading ${total}`;
      const progress = Math.max(0, Math.min(1, avgProgress / 100));

      if (this.aggregateToastId !== undefined) {
        try {
          toast.update(this.aggregateToastId, {
            render: content,
            progress,
            autoClose: false,
            containerId: 'upload',
          });
        } catch {}
      } else {
        try {
          const id = toast.info(content, {
            autoClose: false,
            containerId: 'upload',
            hideProgressBar: false,
            closeOnClick: false,
            pauseOnHover: true,
            progress,
          });
          this.aggregateToastId = id;
        } catch {}
      }
    } else {
      // all uploads completed
      const content = `Uploaded ${total}/${total}`;
      if (this.aggregateToastId !== undefined) {
        try {
          toast.update(this.aggregateToastId, {
            render: content,
            type: 'success',
            progress: 1,
            autoClose: 3000,
            containerId: 'upload',
          });
        } catch {}
      } else {
        try {
          const id = toast.success(content, { autoClose: 3000, containerId: 'upload' });
          this.aggregateToastId = id;
        } catch {}
      }

      // Clear after 3s
      setTimeout(() => {
        try { if (this.aggregateToastId !== undefined) toast.dismiss(this.aggregateToastId); } catch {}
        this.aggregateToastId = undefined;
      }, 3000);
    }
  }

  subscribe(id: string, cb: (u: UploadState) => void) {
    this.listeners[id] = this.listeners[id] || [];
    this.listeners[id].push(cb);
    // emit current state immediately
    if (this.uploads[id]) cb(this.uploads[id]);
    return () => {
      this.listeners[id] = (this.listeners[id] || []).filter((c) => c !== cb);
    };
  }

  hasActiveUploads() {
    return Object.values(this.uploads).some(u => u.status === 'queued' || u.status === 'uploading' || u.status === 'paused');
  }

  getAll() {
    return this.sessionUid ? Object.values(this.uploads).filter((upload) => upload.ownerUid === this.sessionUid) : [];
  }

  getBatchSummaries() {
    return Object.entries(this.mediaUploadBatches).map(([batchId, batch]) => ({
      batchId,
      ...batch,
      uploads: Object.values(this.uploads).filter((upload) => upload.batchId === batchId),
    }));
  }

  pauseBatch(batchId: string) {
    Object.values(this.uploads).filter((upload) => upload.batchId === batchId).forEach((upload) => this.pauseUpload(upload.id));
  }

  resumeBatch(batchId: string) {
    Object.values(this.uploads).filter((upload) => upload.batchId === batchId && upload.status !== 'completed' && upload.status !== 'canceled').forEach((upload) => this.resumeUpload(upload.id));
    this.drainMediaUploadQueue();
  }

  cancelBatch(batchId: string) {
    Object.values(this.uploads).filter((upload) => upload.batchId === batchId && upload.status !== 'completed').forEach((upload) => this.cancelUpload(upload.id));
  }

  pauseUpload(id: string) {
    const task = this.tasks[id];
    if (task && typeof task.pause === 'function') {
      try { task.pause(); } catch (err) { /* ignore */ }
    }
    if (this.uploads[id]) {
      this.uploads[id].status = 'paused';
      void this.persistUpload(id);
      this.notify(id);
    }
  }

  resumeUpload(id: string) {
    const task = this.tasks[id];
    if (task && typeof task.resume === 'function') {
      try { task.resume(); } catch (err) { /* ignore */ }
    }
    if (this.uploads[id]) {
      this.uploads[id].status = task ? 'uploading' : 'queued';
      if (!task) {
        const file = this.mediaUploadFiles[id];
        if (file && !this.mediaUploadQueue.some((queued) => queued.id === id)) this.mediaUploadQueue.push({ id, tripId: this.uploads[id].tripId, file });
      }
      void this.persistUpload(id);
      this.notify(id);
      this.drainMediaUploadQueue();
    }
  }

  retryUpload(id: string) {
    const upload = this.uploads[id];
    const file = this.mediaUploadFiles[id];
    if (!upload || !file || upload.status === 'completed' || upload.status === 'canceled') return;
    upload.status = 'queued';
    upload.progress = 0;
    upload.error = undefined;
    upload.retryCount = 0;
    if (!this.mediaUploadQueue.some((queued) => queued.id === id)) this.mediaUploadQueue.push({ id, tripId: upload.tripId, file });
    void this.persistUpload(id);
    this.notify(id);
    this.drainMediaUploadQueue();
  }

  startUpload(tripId: string, file: File) {
    return this.startBatchUpload(tripId, [file])[0];
  }

  startBatchUpload(tripId: string, files: File[]) {
    const validFiles = files.filter((file) => {
      if (!isImageFile(file) && !isVideoFile(file)) {
        console.error('Skipping unsupported media file', file.name);
        return false;
      }
      return true;
    });
    if (validFiles.length === 0) throw new Error('No supported media files were selected.');

    const batchId = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    this.mediaUploadBatches[batchId] = {
      tripId,
      total: validFiles.length,
      completed: 0,
      failed: 0,
      notified: false,
    };
    void this.persistBatch(batchId);

    const ids = validFiles.map((file, index) => this.enqueueMediaUpload(tripId, file, batchId, index));
    void Promise.all(ids.map((id) => this.persistUpload(id))).then(() => this.drainMediaUploadQueue());
    void this.showUploadNotification(batchId);
    return ids;
  }

  private enqueueMediaUpload(tripId: string, file: File, batchId: string, index: number) {
    if (!this.sessionUid) throw new Error('Confirm your age and privacy choices before uploading.');
    if (!isImageFile(file) && !isVideoFile(file)) {
      throw new Error('Only image and video files can be uploaded here.');
    }
    const id = `${batchId}-${index}`;
    this.uploads[id] = {
      ownerUid: this.sessionUid,
      id,
      tripId,
      fileName: file.name,
      fileType: file.type || 'application/octet-stream',
      progress: 0,
      status: 'queued',
      batchId,
    };
    this.mediaUploadFiles[id] = file;
    this.mediaUploadQueue.push({ id, tripId, file });
    this.notify(id);
    return id;
  }

  private drainMediaUploadQueue() {
    if (!this.sessionUid) return;
    while (this.activeMediaUploads < MAX_CONCURRENT_MEDIA_UPLOADS && this.mediaUploadQueue.length > 0) {
      const next = this.mediaUploadQueue.shift();
      if (!next || this.uploads[next.id]?.ownerUid !== this.sessionUid || ['canceled', 'paused'].includes(this.uploads[next.id]?.status || '')) continue;
      this.activeMediaUploads += 1;
      this.runMediaUpload(next.tripId, next.file, next.id).finally(() => {
        this.activeMediaUploads -= 1;
        this.drainMediaUploadQueue();
      });
    }
  }

  private scheduleRetry(id: string) {
    const state = this.uploads[id];
    if (!state || this.retryTimers[id] || !navigator.onLine) return;
    const retryCount = Math.min((state.retryCount || 0) + 1, 5);
    state.retryCount = retryCount;
    const delay = Math.min(60_000, 2 ** retryCount * 1_000);
    state.error = `Retrying in ${Math.ceil(delay / 1000)} seconds.`;
    void this.persistUpload(id);
    this.notify(id);
    this.retryTimers[id] = window.setTimeout(() => {
      delete this.retryTimers[id];
      if (this.uploads[id]?.status === 'queued') {
        const file = this.mediaUploadFiles[id];
        if (file && !this.mediaUploadQueue.some((queued) => queued.id === id)) this.mediaUploadQueue.push({ id, tripId: state.tripId, file });
        this.drainMediaUploadQueue();
      }
    }, delay);
  }

  private async recordMediaBatchResult(id: string, succeeded: boolean) {
    const batchId = this.uploads[id]?.batchId;
    if (!batchId) return;
    const batch = this.mediaUploadBatches[batchId];
    if (!batch) return;

    if (succeeded) batch.completed += 1;
    else batch.failed += 1;
    void this.persistBatch(batchId);
    void this.showUploadNotification(batchId);

    if (batch.notified || batch.completed + batch.failed < batch.total) return;
    batch.notified = true;
    if (batch.completed === 0) return;

    try {
      const uploaderEmail = auth.currentUser?.email || null;
      const tripSnap = await getDoc(doc(db, 'trips', batch.tripId));
      if (!tripSnap.exists()) return;

      const tripData = tripSnap.data() as { users?: string[]; name?: string };
      const users = tripData.users || [];
      const uploaderLabel = formatAuthUserNameEmail(auth.currentUser);
      const itemLabel = `${batch.completed} media item${batch.completed === 1 ? '' : 's'}`;
      const failureLabel = batch.failed > 0 ? ` ${batch.failed} failed.` : '';
      await Promise.all(users
        .filter((memberEmail) => memberEmail !== uploaderEmail)
        .map((memberEmail) => createNotification(
          memberEmail,
          batch.tripId,
          'media_uploaded',
          'Media Batch Uploaded',
          `${uploaderLabel} uploaded ${itemLabel} to ${tripData.name}.${failureLabel}`
        )));
    } catch (error) {
      console.error('Failed to create media batch notification', error);
      const details = getErrorDetails(error);
      reportOperationalEvent('upload_notification_failed', details.message, { source: 'upload', tripId: batch.tripId, metadata: { batchId, completed: batch.completed, failed: batch.failed, stack: details.stack } });
    }
  }

  private async runMediaUpload(tripId: string, file: File, id: string) {
    const ownerUid = this.uploads[id]?.ownerUid;
    if (!ownerUid || ownerUid !== this.sessionUid) return;
    const safeName = sanitizeStorageName(file.name);
    const uploadPath = `trips/${tripId}/media/${id}-${safeName}`;
    const thumbnailPath = `trips/${tripId}/thumbnails/${id}.jpg`;
    const storageRef = ref(storage, uploadPath);
    const thumbnailStorageRef = ref(storage, thumbnailPath);

    this.uploads[id].status = 'uploading';
    this.notify(id);



    const thumbnailPromise = createThumbnail(file);
    const uploadTask = uploadBytesResumable(storageRef, file, { customMetadata: { ownerUid: auth.currentUser?.uid || '' } });
    // keep reference so we can pause/resume/cancel
    this.tasks[id] = uploadTask;

    await new Promise<void>((resolve) => {
      uploadTask.on(
        'state_changed',
        (snapshot) => {
          const progress = Math.floor((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
          const state = snapshot.state;
          this.uploads[id].progress = progress;
          this.uploads[id].status = state === 'paused' ? 'paused' : 'uploading';
          this.schedulePersistUpload(id);
          this.notify(id);
          if (progress === 100 || progress % 10 === 0) void this.showUploadNotification(this.uploads[id].batchId);
        },
        (error) => {
          const msg = error.message || 'Upload failed';
          const code = error.code || '';
          if (code === 'storage/canceled') {
            this.uploads[id].status = 'canceled';
            void this.removePersistedUpload(id);
          } else if (typeof navigator !== 'undefined' && (!navigator.onLine || ['storage/retry-limit-exceeded', 'storage/unknown'].includes(code))) {
            this.uploads[id].status = 'queued';
            this.uploads[id].progress = 0;
            this.uploads[id].error = 'Waiting for network connection.';
            void this.persistUpload(id);
            if (navigator.onLine && (this.uploads[id].retryCount || 0) < 5) this.scheduleRetry(id);
          } else {
            this.uploads[id].status = 'failed';
            this.uploads[id].error = msg;
            void this.persistUpload(id);
            reportOperationalEvent('media_upload_failed', msg, { source: 'upload', tripId, metadata: { fileName: file.name, code, size: file.size } });
          }
          this.notify(id);
          if (this.uploads[id].status !== 'queued') void this.recordMediaBatchResult(id, false);
          void this.showUploadNotification(this.uploads[id].batchId);
          resolve();
        },
        async () => {
          try {
            const downloadURL = await getDownloadURL(storageRef);
            const thumbnail = await thumbnailPromise;
            let thumbnailURL: string | undefined;

            if (thumbnail) {
              if (ownerUid !== this.sessionUid || auth.currentUser?.uid !== ownerUid) throw new Error('Upload paused because the account changed.');
              const thumbnailTask = uploadBytesResumable(thumbnailStorageRef, thumbnail.blob, {
                contentType: 'image/jpeg',
                customMetadata: { originalPath: uploadPath, ownerUid },
              });
              await waitForUpload(thumbnailTask);
              thumbnailURL = await getDownloadURL(thumbnailStorageRef);
            }

            if (ownerUid !== this.sessionUid || auth.currentUser?.uid !== ownerUid) throw new Error('Upload paused because the account changed.');
            await setDoc(doc(db, 'trips', tripId, 'photos', id), {
              url: downloadURL,
              storagePath: uploadPath,
              thumbnailUrl: thumbnailURL || null,
              thumbnailStoragePath: thumbnailURL ? thumbnailPath : null,
              thumbnailWidth: thumbnail?.width || null,
              thumbnailHeight: thumbnail?.height || null,
              thumbnailVersion: isVideoFile(file) ? VIDEO_THUMBNAIL_VERSION : PHOTO_THUMBNAIL_VERSION,
              uploadedBy: auth.currentUser?.email || null,
              uploadedAt: Timestamp.now(),
              type: isVideoFile(file) ? 'video' : 'photo',
              size: file.size,
              name: file.name,
            }, { merge: true });

            this.uploads[id].status = 'completed';
            this.uploads[id].progress = 100;
            this.uploads[id].retryCount = 0;
            this.uploads[id].downloadURL = downloadURL;
            await this.removePersistedUpload(id);
            delete this.mediaUploadFiles[id];
            this.notify(id);
            await this.recordMediaBatchResult(id, true);
          } catch (err) {
            this.uploads[id].status = 'failed';
            const details = getErrorDetails(err);
            this.uploads[id].error = details.message || 'Failed to finalize upload';
            reportOperationalEvent('media_upload_finalize_failed', this.uploads[id].error, { source: 'upload', tripId, metadata: { fileName: file.name, stack: details.stack } });
            await this.persistUpload(id);
            this.notify(id);
            await this.recordMediaBatchResult(id, false);
          } finally {
            resolve();
          }
        }
      );
    });
    return id;
  }

  async startDocumentUpload(tripId: string, file: File, folderId: string | null = null) {
    const ownerUid = this.sessionUid;
    if (!ownerUid) throw new Error('Confirm your age and privacy choices before uploading.');
    if (!isSupportedDocumentFile(file)) {
      throw new Error('Unsupported document type.');
    }

    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const safeName = file.name.replace(/[\\/#?]/g, '-');
    const uploadPath = `trips/${tripId}/documents/${id}-${safeName}`;
    const storageRef = ref(storage, uploadPath);

    this.uploads[id] = {
      ownerUid,
      id,
      tripId,
      fileName: file.name,
      fileType: file.type || 'application/octet-stream',
      progress: 0,
      status: 'uploading',
    };
    this.notify(id);

    const uploadTask = uploadBytesResumable(storageRef, file, {
      contentType: file.type || undefined,
      customMetadata: {
        originalName: file.name,
        ownerUid: auth.currentUser?.uid || '',
        tripId,
      },
    });

    this.tasks[id] = uploadTask;

    uploadTask.on(
      'state_changed',
      (snapshot) => {
        const progress = Math.floor((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
        const state = snapshot.state;
        this.uploads[id].progress = progress;
        this.uploads[id].status = state === 'paused' ? 'paused' : 'uploading';
        this.notify(id);
      },
      (error) => {
        const msg = error.message || 'Upload failed';
        const code = error.code || '';
        if (code === 'storage/canceled') {
          this.uploads[id].status = 'canceled';
        } else {
          this.uploads[id].status = 'failed';
          this.uploads[id].error = msg;
          reportOperationalEvent('document_upload_failed', msg, { source: 'upload', tripId, metadata: { fileName: file.name, code, size: file.size } });
        }
        this.notify(id);
      },
      async () => {
        try {
          const downloadURL = await getDownloadURL(storageRef);
          if (ownerUid !== this.sessionUid || auth.currentUser?.uid !== ownerUid) throw new Error('Upload paused because the account changed.');
          await runWriteOnce(`document-upload-record:${tripId}:${uploadPath}`, () => addDoc(collection(db, 'trips', tripId, 'documents'), {
            url: downloadURL,
            storagePath: uploadPath,
            folderId,
            uploadedBy: auth.currentUser?.email || null,
            uploadedAt: Timestamp.now(),
            type: 'document',
            contentType: file.type || null,
            size: file.size,
            name: file.name,
          }));

          try {
            const uploaderEmail = auth.currentUser?.email || null;
            const tripSnap = await getDoc(doc(db, 'trips', tripId));
            if (tripSnap.exists()) {
              const tripData = tripSnap.data() as { users?: string[]; name?: string };
              const users = tripData.users || [];
              const uploaderLabel = formatAuthUserNameEmail(auth.currentUser);
              for (const memberEmail of users) {
                if (memberEmail !== uploaderEmail) {
                  await createNotification(
                    memberEmail,
                    tripId,
                    'media_uploaded',
                    'New Document Uploaded',
                    `${uploaderLabel} uploaded a document to ${tripData.name}`
                  );
                }
              }
            }
          } catch (err) {
            console.error('Failed to create document upload notifications', err);
          }

          this.uploads[id].status = 'completed';
          this.uploads[id].progress = 100;
          this.uploads[id].downloadURL = downloadURL;
          this.notify(id);
        } catch (err) {
          this.uploads[id].status = 'failed';
          const details = getErrorDetails(err);
          this.uploads[id].error = details.message || 'Failed to finalize upload';
          reportOperationalEvent('document_upload_finalize_failed', this.uploads[id].error, { source: 'upload', tripId, metadata: { fileName: file.name, stack: details.stack } });
          this.notify(id);
        }
      }
    );

    return id;
  }

  async createThumbnailForExistingMedia(tripId: string, media: ExistingMedia) {
    const expectedVersion = media.type === 'video' ? VIDEO_THUMBNAIL_VERSION : PHOTO_THUMBNAIL_VERSION;
    const needsUpdatedThumbnail = media.thumbnailVersion !== expectedVersion;
    if (!media.url || (media.thumbnailUrl && !needsUpdatedThumbnail)) return;

    const blob = await fetchOriginalMediaBlob(tripId, media);
    const fallbackType = media.type === 'video' ? 'video/mp4' : 'image/jpeg';
    const file = new File([blob], media.name || `media-${media.id}`, {
      type: blob.type || fallbackType,
    });
    const thumbnail = await createThumbnail(file);
    if (!thumbnail) throw new Error('Could not create media thumbnail.');

    const thumbnailPath = `trips/${tripId}/thumbnails/${media.id}.jpg`;
    const thumbnailStorageRef = ref(storage, thumbnailPath);
    const thumbnailTask = uploadBytesResumable(thumbnailStorageRef, thumbnail.blob, {
      contentType: 'image/jpeg',
      customMetadata: {
        originalUrl: media.url,
      },
    });
    await waitForUpload(thumbnailTask);

    const thumbnailURL = await getDownloadURL(thumbnailStorageRef);
    await updateDoc(doc(db, 'trips', tripId, 'photos', media.id), {
      thumbnailUrl: thumbnailURL,
      thumbnailStoragePath: thumbnailPath,
      thumbnailWidth: thumbnail.width,
      thumbnailHeight: thumbnail.height,
      thumbnailVersion: media.type === 'video' ? VIDEO_THUMBNAIL_VERSION : PHOTO_THUMBNAIL_VERSION,
    });
  }

  async generateServerThumbnailForExistingMedia(tripId: string, media: ExistingMedia) {
    if (!media.storagePath) throw new Error('Media storage path is missing.');
    const response = await fetch(`${functionsBaseUrl}/generateMediaThumbnail`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await getAuthHeaders()) },
      body: JSON.stringify({ tripId, mediaId: media.id, storagePath: media.storagePath }),
    });
    if (!response.ok) {
      let details = '';
      try {
        const payload = await response.json() as { details?: string; error?: string };
        details = payload.details || payload.error || '';
      } catch { /* Preserve the HTTP status when the response is not JSON. */ }
      throw new Error(`Server thumbnail generation failed (${response.status})${details ? `: ${details}` : '.'}`);
    }
    const result = await response.json() as { ok: boolean; thumbnailPath?: string };
    if (result.thumbnailPath) {
      const thumbnailUrl = await getDownloadURL(ref(storage, result.thumbnailPath));
      await updateDoc(doc(db, 'trips', tripId, 'photos', media.id), { thumbnailUrl });
      return { ok: result.ok, thumbnailUrl };
    }
    return result;
  }

  cancelUpload(id: string) {
    if (!this.uploads[id]) return;
    const wasQueued = this.uploads[id].status === 'queued';
    // attempt to cancel underlying task if present
    const task = this.tasks[id];
    if (task && typeof task.cancel === 'function') {
      try {
        task.cancel();
      } catch (err) {
        // ignore
      }
    }
    this.uploads[id].status = 'canceled';
    void this.removePersistedUpload(id);
    delete this.mediaUploadFiles[id];
    this.notify(id);
    if (wasQueued) void this.recordMediaBatchResult(id, false);
  }
}

export const UploadManager = new UploadManagerClass();
export default UploadManager;
/* eslint-disable no-control-regex, prefer-const */
