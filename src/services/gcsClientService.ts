import { auth } from '../firebase';

export const MAX_GCS_FILE_BYTES = 4 * 1024 * 1024; // 4 MB

export type GcsFolder = 'dip' | 'financing' | 'tradeins' | 'privacy';

export interface GcsUploadResult {
  gcsPath: string;
  sizeBytes: number;
  mimeType: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';
  fileName: string;
}

const dataUrlCache = new Map<string, string>();
const MAX_DATA_URL_CACHE_ENTRIES = 80;

async function getAuthBearerToken(): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sessione utente non attiva. Effettua il login per operare sui documenti.');
  }
  return user.getIdToken();
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const json = (await res.json()) as { error?: unknown };
    if (typeof json.error === 'string' && json.error.trim()) {
      return json.error.trim();
    }
  } catch {
    // ignore non-JSON body
  }
  return fallback;
}

export function dataUrlToBlob(dataUrl: string): { blob: Blob; mimeType: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error('Formato file base64 non valido.');
  }
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { blob: new Blob([bytes], { type: mimeType }), mimeType };
}

export function dataUrlToBlobUrl(dataUrl: string, fallbackMime = 'application/pdf'): string | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length < 2) return null;
    const headerMatch = parts[0].match(/^data:([^;]+);base64$/i);
    const mime = headerMatch?.[1] || fallbackMime;
    const binary = atob(parts[1]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return URL.createObjectURL(new Blob([bytes], { type: mime }));
  } catch {
    return null;
  }
}

export class GcsUploadHttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'GcsUploadHttpError';
    this.status = status;
  }
}

export function blobToDataUrl(blob: Blob, fallbackMime = 'application/pdf'): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      if (result.startsWith('data:')) {
        resolve(result);
      } else {
        reject(new Error('Impossibile codificare il file in formato base64.'));
      }
    };
    reader.onerror = () => reject(new Error('Errore durante la lettura del file selezionato.'));
    const typedBlob = blob.type ? blob : new Blob([blob], { type: fallbackMime });
    reader.readAsDataURL(typedBlob);
  });
}

export async function uploadBlobToGcs(params: {
  folder: GcsFolder;
  entityId: string;
  docId: string;
  blob: Blob;
  fileName: string;
  mimeType: string;
}): Promise<GcsUploadResult> {
  if (params.blob.size <= 0) {
    throw new Error('Il file selezionato risulta vuoto.');
  }
  if (params.blob.size > MAX_GCS_FILE_BYTES) {
    throw new Error('Il file supera la dimensione massima consentita di 4 MB.');
  }

  const token = await getAuthBearerToken();
  const query = new URLSearchParams({
    folder: params.folder,
    entityId: params.entityId,
    docId: params.docId,
    fileName: params.fileName.trim().slice(0, 140) || 'documento',
  });

  const res = await fetch(`/api/storage/upload?${query.toString()}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': params.mimeType || params.blob.type || 'application/octet-stream',
    },
    body: params.blob,
  });

  if (!res.ok) {
    throw new GcsUploadHttpError(
      res.status,
      await parseErrorMessage(
        res,
        'Impossibile caricare il documento su Google Cloud Storage. Riprova tra poco.',
      ),
    );
  }

  return (await res.json()) as GcsUploadResult;
}

export async function uploadDataUrlToGcs(params: {
  folder: GcsFolder;
  entityId: string;
  docId: string;
  dataUrl: string;
  fileName: string;
}): Promise<GcsUploadResult> {
  const { blob, mimeType } = dataUrlToBlob(params.dataUrl);
  const result = await uploadBlobToGcs({
    folder: params.folder,
    entityId: params.entityId,
    docId: params.docId,
    blob,
    fileName: params.fileName,
    mimeType,
  });
  dataUrlCache.delete(result.gcsPath.trim());
  return result;
}

export async function fetchGcsFileBlob(
  gcsPath: string,
  options?: { download?: boolean; fileName?: string },
): Promise<Blob> {
  const token = await getAuthBearerToken();
  const query = new URLSearchParams({ path: gcsPath });
  if (options?.download) query.set('download', '1');
  if (options?.fileName) query.set('name', options.fileName);

  const res = await fetch(`/api/storage/file?${query.toString()}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    throw new Error(
      await parseErrorMessage(res, 'Impossibile recuperare il documento dal bucket cloud.'),
    );
  }

  return res.blob();
}

export async function resolveDocumentBlobUrl(params: {
  gcsPath?: string;
  dataUrl?: string;
  fileName?: string;
  mimeType?: string;
}): Promise<string> {
  if (params.gcsPath && params.gcsPath.trim()) {
    const blob = await fetchGcsFileBlob(params.gcsPath.trim(), {
      fileName: params.fileName,
    });
    return URL.createObjectURL(blob);
  }

  if (params.dataUrl && params.dataUrl.trim()) {
    const blobUrl = dataUrlToBlobUrl(params.dataUrl, params.mimeType || 'application/pdf');
    if (blobUrl) return blobUrl;
  }

  throw new Error('Contenuto del documento non disponibile per la visualizzazione.');
}

export async function fetchGcsFileDataUrl(gcsPath: string): Promise<string> {
  const trimmed = gcsPath.trim();
  const cached = dataUrlCache.get(trimmed);
  if (cached) return cached;

  const blob = await fetchGcsFileBlob(trimmed);
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Impossibile decodificare il file dal bucket cloud.'));
    reader.readAsDataURL(blob);
  });

  if (dataUrlCache.size >= MAX_DATA_URL_CACHE_ENTRIES) {
    const oldestKey = dataUrlCache.keys().next().value;
    if (oldestKey) dataUrlCache.delete(oldestKey);
  }
  dataUrlCache.set(trimmed, dataUrl);
  return dataUrl;
}

export async function downloadGcsOrLegacyFile(params: {
  gcsPath?: string;
  dataUrl?: string;
  fileName: string;
  mimeType?: string;
}): Promise<void> {
  let blobUrl: string | null = null;
  if (params.gcsPath && params.gcsPath.trim()) {
    const blob = await fetchGcsFileBlob(params.gcsPath.trim(), {
      download: true,
      fileName: params.fileName,
    });
    blobUrl = URL.createObjectURL(blob);
  } else if (params.dataUrl && params.dataUrl.trim()) {
    blobUrl = dataUrlToBlobUrl(params.dataUrl, params.mimeType || 'application/octet-stream');
  }

  if (!blobUrl) {
    throw new Error('File non disponibile per il download.');
  }

  const anchor = document.createElement('a');
  anchor.href = blobUrl;
  anchor.download = params.fileName || 'documento';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl!), 4000);
}

export async function deleteGcsFile(gcsPath?: string): Promise<void> {
  const trimmed = (gcsPath ?? '').trim();
  if (!trimmed) return;
  dataUrlCache.delete(trimmed);

  try {
    const token = await getAuthBearerToken();
    const query = new URLSearchParams({ path: trimmed });
    const res = await fetch(`/api/storage/delete?${query.toString()}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok && res.status !== 404) {
      console.warn('[GCS] Could not delete object:', trimmed, res.status);
    }
  } catch (err) {
    console.warn('[GCS] Delete request failed:', trimmed, err);
  }
}
