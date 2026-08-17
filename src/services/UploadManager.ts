/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable no-empty */
import { storage, db } from '../firebase/config';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { addDoc, collection, Timestamp, getDoc, doc, updateDoc } from 'firebase/firestore';
import { createNotification } from '../utils/notificationManager';
import { formatAuthUserNameEmail } from '../utils/userDisplay';
import { toast } from 'react-toastify';

type UploadState = {
  id: string;
  tripId: string;
  fileName: string;
  fileType: string;
  progress: number; // 0 - 100
  status: 'uploading' | 'paused' | 'failed' | 'completed' | 'canceled';
  error?: string;
  downloadURL?: string;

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
  thumbnailUrl?: string;
  thumbnailVersion?: number;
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
export const VIDEO_THUMBNAIL_VERSION = 2;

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
    const sample = ctx.getImageData(0, 0, Math.min(thumbWidth, 80), Math.min(thumbHeight, 80)).data;
    let nonBlackPixels = 0;
    for (let index = 0; index < sample.length; index += 4) {
      if (sample[index] > 8 || sample[index + 1] > 8 || sample[index + 2] > 8) {
        nonBlackPixels++;
      }
    }

    if (nonBlackPixels < 12) {
      throw new Error('Video thumbnail frame was blank.');
    }
  }

  const blob = await canvasToBlob(canvas);
  return { blob, width: thumbWidth, height: thumbHeight };
};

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

const createVideoThumbnail = (file: File): Promise<ThumbnailResult> => (
  new Promise((resolve, reject) => {
    const video = document.createElement('video');
    const objectUrl = URL.createObjectURL(file);
    let settled = false;
    let attempts = 0;
    let timeoutId: number | undefined;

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
      attempts++;
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
      const seekTimes = [0.2, 1, duration * 0.25, duration * 0.5].filter((time) => time < duration);
      video.currentTime = seekTimes[Math.min(attempts - 1, seekTimes.length - 1)] || 0;
    };

    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';

    timeoutId = window.setTimeout(() => {
      finish(() => reject(new Error('Video thumbnail timed out.')));
    }, 12000);

    video.onloadeddata = () => {
      video.play().then(() => video.pause()).catch(() => {});
      seekNextFrame();
    };

    video.onseeked = async () => {
      try {
        const thumbnail = await drawThumbnail(video, video.videoWidth, video.videoHeight, true);
        finish(() => resolve(thumbnail));
      } catch (error) {
        if (attempts < 4) {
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
    if (file.type.startsWith('image/')) return await createImageThumbnail(file);
    if (file.type.startsWith('video/')) return await createVideoThumbnail(file);
  } catch (error) {
    console.warn('Thumbnail generation failed', error);
  }

  return null;
};

const waitForUpload = (task: ReturnType<typeof uploadBytesResumable>) => (
  new Promise<void>((resolve, reject) => {
    task.on('state_changed', undefined, reject, resolve);
  })
);

const getAuthHeaders = async (): Promise<Record<string, string>> => {
  const { auth } = await import('../firebase/config');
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

const fetchOriginalMediaBlob = async (tripId: string, media: ExistingMedia): Promise<Blob> => {
  const storageInfo = media.storagePath
    ? {
        bucket: String((storage as any).app?.options?.storageBucket || '').trim(),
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
    const projectFunctionUrl = `https://us-central1-pura-trip-firebase.cloudfunctions.net/downloadFile?${params.toString()}`;
    const urls = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1'
      ? [projectFunctionUrl, relativeUrl]
      : [relativeUrl, projectFunctionUrl];

    for (const proxyUrl of urls) {
      try {
        const response = await fetch(proxyUrl, { headers });
        if (!response.ok) throw new Error(`Proxy HTTP ${response.status}`);
        return await response.blob();
      } catch (error) {
        lastError = error;
      }
    }
  }

  if (media.type === 'video') {
    throw lastError || new Error('Could not fetch original video through the download proxy.');
  }

  const directUrls = [media.url];
  if (storageInfo?.objectPath) {
    try {
      directUrls.unshift(await getDownloadURL(ref(storage, storageInfo.objectPath)));
    } catch (error) {
      console.warn('Could not resolve media storage URL', media.id, error);
    }
  }

  for (const url of directUrls.filter(Boolean)) {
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
  uploads: Record<string, UploadState> = {};
  listeners: Record<string, ((u: UploadState) => void)[]> = {};

  private aggregateToastId?: string | number;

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
    return Object.values(this.uploads).some(u => u.status === 'uploading' || u.status === 'paused');
  }

  getAll() {
    return Object.values(this.uploads);
  }

  pauseUpload(id: string) {
    const task = (this as any)._tasks && (this as any)._tasks[id];
    if (task && typeof task.pause === 'function') {
      try { task.pause(); } catch (err) { /* ignore */ }
    }
    if (this.uploads[id]) {
      this.uploads[id].status = 'paused';
      this.notify(id);
    }
  }

  resumeUpload(id: string) {
    const task = (this as any)._tasks && (this as any)._tasks[id];
    if (task && typeof task.resume === 'function') {
      try { task.resume(); } catch (err) { /* ignore */ }
    }
    if (this.uploads[id]) {
      this.uploads[id].status = 'uploading';
      this.notify(id);
    }
  }

  async startUpload(tripId: string, file: File) {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const uploadPath = `trips/${tripId}/media/${id}-${file.name}`;
    const thumbnailPath = `trips/${tripId}/thumbnails/${id}.jpg`;
    const storageRef = ref(storage, uploadPath);
    const thumbnailStorageRef = ref(storage, thumbnailPath);

    this.uploads[id] = {
      id,
      tripId,
      fileName: file.name,
      fileType: file.type || (file.name.endsWith('.mp4') ? 'video/mp4' : 'image/jpeg'),
      progress: 0,
      status: 'uploading',
    };
    this.notify(id);



    const thumbnailPromise = createThumbnail(file);
    const uploadTask = uploadBytesResumable(storageRef, file);
    // keep reference so we can pause/resume/cancel
    (this as any)._tasks = (this as any)._tasks || {};
    (this as any)._tasks[id] = uploadTask;

    uploadTask.on(
      'state_changed',
      (snapshot) => {
        const progress = Math.floor((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
        const state: any = (snapshot as any).state; // 'paused' | 'running'
        this.uploads[id].progress = progress;
        this.uploads[id].status = state === 'paused' ? 'paused' : 'uploading';
        this.notify(id);


      },
      (error) => {
        // if cancelled via task.cancel(), Firebase reports an error with code 'storage/canceled'
        const msg = (error && (error as any).message) || 'Upload failed';
        const code = (error && (error as any).code) || '';
        if (code === 'storage/canceled') {
          this.uploads[id].status = 'canceled';
        } else {
          this.uploads[id].status = 'failed';
          this.uploads[id].error = msg;
        }
        this.notify(id);
      },
      async () => {
        // success
        try {
          const downloadURL = await getDownloadURL(storageRef);
          const thumbnail = await thumbnailPromise;
          let thumbnailURL: string | undefined;

          if (thumbnail) {
            const thumbnailTask = uploadBytesResumable(thumbnailStorageRef, thumbnail.blob, {
              contentType: 'image/jpeg',
              customMetadata: {
                originalPath: uploadPath,
              },
            });
            await waitForUpload(thumbnailTask);
            thumbnailURL = await getDownloadURL(thumbnailStorageRef);
          }

          // store metadata in Firestore
          await addDoc(collection(db, 'trips', tripId, 'photos'), {
            url: downloadURL,
            storagePath: uploadPath,
            thumbnailUrl: thumbnailURL || null,
            thumbnailStoragePath: thumbnailURL ? thumbnailPath : null,
            thumbnailWidth: thumbnail?.width || null,
            thumbnailHeight: thumbnail?.height || null,
            thumbnailVersion: file.type.startsWith('video') ? VIDEO_THUMBNAIL_VERSION : 1,
            uploadedBy: (await import('../firebase/config')).auth.currentUser?.email || null,
            uploadedAt: Timestamp.now(),
            type: file.type.startsWith('video') ? 'video' : 'photo',
            size: file.size,
            name: file.name,
          });

          // Create in-app notifications for media upload to other trip members
          try {
            const uploaderEmail = (await import('../firebase/config')).auth.currentUser?.email || null;
            const tripSnap = await getDoc(doc(db, 'trips', tripId));
            if (tripSnap.exists()) {
              const tripData: any = tripSnap.data();
              const users: string[] = tripData.users || [];
              const uploaderLabel = formatAuthUserNameEmail((await import('../firebase/config')).auth.currentUser);
              for (const memberEmail of users) {
                if (memberEmail !== uploaderEmail) {
                  await createNotification(
                    memberEmail,
                    tripId,
                    'media_uploaded',
                    'New Media Uploaded',
                    `${uploaderLabel} uploaded media to ${tripData.name}`
                  );
                }
              }
            }
          } catch (err) {
            console.error('Failed to create media upload notifications', err);
          }



          this.uploads[id].status = 'completed';
          this.uploads[id].progress = 100;
          this.uploads[id].downloadURL = downloadURL;
          this.notify(id);
        } catch (err) {
          this.uploads[id].status = 'failed';
          this.uploads[id].error = (err && (err as any).message) || 'Failed to finalize upload';
          this.notify(id);
        }
      }
    );

    return id;
  }

  async startDocumentUpload(tripId: string, file: File, folderId: string | null = null) {
    if (!isSupportedDocumentFile(file)) {
      throw new Error('Unsupported document type.');
    }

    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
    const safeName = file.name.replace(/[\\/#?]/g, '-');
    const uploadPath = `trips/${tripId}/documents/${id}-${safeName}`;
    const storageRef = ref(storage, uploadPath);

    this.uploads[id] = {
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
        tripId,
      },
    });

    (this as any)._tasks = (this as any)._tasks || {};
    (this as any)._tasks[id] = uploadTask;

    uploadTask.on(
      'state_changed',
      (snapshot) => {
        const progress = Math.floor((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
        const state: any = (snapshot as any).state;
        this.uploads[id].progress = progress;
        this.uploads[id].status = state === 'paused' ? 'paused' : 'uploading';
        this.notify(id);
      },
      (error) => {
        const msg = (error && (error as any).message) || 'Upload failed';
        const code = (error && (error as any).code) || '';
        if (code === 'storage/canceled') {
          this.uploads[id].status = 'canceled';
        } else {
          this.uploads[id].status = 'failed';
          this.uploads[id].error = msg;
        }
        this.notify(id);
      },
      async () => {
        try {
          const downloadURL = await getDownloadURL(storageRef);
          await addDoc(collection(db, 'trips', tripId, 'documents'), {
            url: downloadURL,
            storagePath: uploadPath,
            folderId,
            uploadedBy: (await import('../firebase/config')).auth.currentUser?.email || null,
            uploadedAt: Timestamp.now(),
            type: 'document',
            contentType: file.type || null,
            size: file.size,
            name: file.name,
          });

          try {
            const uploaderEmail = (await import('../firebase/config')).auth.currentUser?.email || null;
            const tripSnap = await getDoc(doc(db, 'trips', tripId));
            if (tripSnap.exists()) {
              const tripData: any = tripSnap.data();
              const users: string[] = tripData.users || [];
              const uploaderLabel = formatAuthUserNameEmail((await import('../firebase/config')).auth.currentUser);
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
          this.uploads[id].error = (err && (err as any).message) || 'Failed to finalize upload';
          this.notify(id);
        }
      }
    );

    return id;
  }

  async createThumbnailForExistingMedia(tripId: string, media: ExistingMedia) {
    const needsUpdatedVideoThumbnail = media.type === 'video' && media.thumbnailVersion !== VIDEO_THUMBNAIL_VERSION;
    if (!media.url || (media.thumbnailUrl && !needsUpdatedVideoThumbnail)) return;

    const blob = await fetchOriginalMediaBlob(tripId, media);
    const fallbackType = media.type === 'video' ? 'video/mp4' : 'image/jpeg';
    const file = new File([blob], media.name || `media-${media.id}`, {
      type: blob.type || fallbackType,
    });
    const thumbnail = await createThumbnail(file);
    if (!thumbnail) return;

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
      thumbnailVersion: media.type === 'video' ? VIDEO_THUMBNAIL_VERSION : 1,
    });
  }

  cancelUpload(id: string) {
    if (!this.uploads[id]) return;
    // attempt to cancel underlying task if present
    const task = (this as any)._tasks && (this as any)._tasks[id];
    if (task && typeof task.cancel === 'function') {
      try {
        task.cancel();
      } catch (err) {
        // ignore
      }
    }
    this.uploads[id].status = 'canceled';
    this.notify(id);
  }
}

export const UploadManager = new UploadManagerClass();
export default UploadManager;
