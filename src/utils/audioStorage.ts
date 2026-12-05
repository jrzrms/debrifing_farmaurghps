const DB_NAME = 'caja_negra_box_cero_audio';
const STORE_NAME = 'grabaciones';
const AUDIO_KEY = 'sesion_actual';

export interface AudioGuardado {
  blob: Blob;
  nombre: string;
  mimeType: string;
  duracion_s: number;
  guardadoEn: string;
}

function abrirDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function guardarAudioLocal(data: AudioGuardado): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await abrirDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(data, AUDIO_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function cargarAudioLocal(): Promise<AudioGuardado | null> {
  if (typeof indexedDB === 'undefined') return null;
  const db = await abrirDB();
  const res = await new Promise<AudioGuardado | null>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(AUDIO_KEY);
    req.onsuccess = () => resolve((req.result as AudioGuardado) ?? null);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return res;
}

export async function borrarAudioLocal(): Promise<void> {
  if (typeof indexedDB === 'undefined') return;
  const db = await abrirDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(AUDIO_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
