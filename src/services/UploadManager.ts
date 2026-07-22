/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable no-empty */
import { storage, db } from '../firebase/config';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { addDoc, collection, Timestamp, getDoc, doc } from 'firebase/firestore';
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
    const storageRef = ref(storage, uploadPath);

    this.uploads[id] = {
      id,
      tripId,
      fileName: file.name,
      fileType: file.type || (file.name.endsWith('.mp4') ? 'video/mp4' : 'image/jpeg'),
      progress: 0,
      status: 'uploading',
    };
    this.notify(id);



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
          // store metadata in Firestore
          await addDoc(collection(db, 'trips', tripId, 'photos'), {
            url: downloadURL,
            storagePath: uploadPath,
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
