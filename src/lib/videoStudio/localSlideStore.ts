/** Browser-local slide blobs — never uploaded to Supabase. */

const DB_NAME = 'nexestate-video-studio';
const STORE = 'local-slides';
const DB_VERSION = 1;
const MAX_BLOB_BYTES = 4 * 1024 * 1024;
const MAX_ENTRIES = 12;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onerror = () => reject(req.error);
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
  });
}

export function localSlideStoreKey(userId: string, slideId: string): string {
  return `${userId}:${slideId}`;
}

export async function saveLocalSlideBlob(storeKey: string, blob: Blob): Promise<void> {
  if (blob.size > MAX_BLOB_BYTES) {
    throw new Error('local_slide_too_large');
  }
  const db = await openDb();
  const count = await new Promise<number>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).count();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  if (count >= MAX_ENTRIES) {
    db.close();
    throw new Error('local_slide_quota');
  }
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(STORE).put(blob, storeKey);
  });
  db.close();
}

export async function loadLocalSlideBlob(storeKey: string): Promise<Blob | null> {
  const db = await openDb();
  const blob = await new Promise<Blob | undefined>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).get(storeKey);
    req.onsuccess = () => resolve(req.result as Blob | undefined);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return blob ?? null;
}

export async function deleteLocalSlideBlob(storeKey: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.objectStore(STORE).delete(storeKey);
  });
  db.close();
}