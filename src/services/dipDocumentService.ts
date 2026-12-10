import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { ALL_DIP_PROVIDER_IDS } from '../data/dipCatalogData';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  DipDocumentDoc,
  DipPolicyCategory,
  DipProviderId,
  DipSourceType,
  UserProfileDoc,
} from '../types';

const DIP_DOCUMENTS_COLLECTION = 'dip_documents';
export const MAX_DIP_PDF_BYTES = 600_000; // 600 KB raw PDF so base64 stays safely under Firestore 1 MB doc limit

function generateDipDocId(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(
    now.getHours()
  )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const rand = Math.random().toString(36).slice(2, 8).padEnd(6, '0');
  return `dip_${stamp}_${rand}`;
}

function getTimestampMillis(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'object' && value !== null && 'toMillis' in value) {
    const fn = (value as { toMillis?: unknown }).toMillis;
    if (typeof fn === 'function') {
      try {
        return Number(fn.call(value)) || 0;
      } catch {
        return 0;
      }
    }
  }
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    const secs = Number((value as { seconds?: unknown }).seconds);
    if (Number.isFinite(secs)) return secs * 1000;
  }
  if (value instanceof Date) return value.getTime();
  return 0;
}

export function subscribeDipDocuments(
  onData: (docs: DipDocumentDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, DIP_DOCUMENTS_COLLECTION),
    where('provider', 'in', ALL_DIP_PROVIDER_IDS),
    limit(200)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as DipDocumentDoc)
        .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.LIST, DIP_DOCUMENTS_COLLECTION);
    }
  );
}

export function readPdfFileAsDataUrl(file: File): Promise<{
  fileName: string;
  mimeType: 'application/pdf';
  sizeBytes: number;
  dataUrl: string;
}> {
  return new Promise((resolve, reject) => {
    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
    if (!isPdf) {
      reject(new Error('Sono supportati solo file in formato PDF (.pdf).'));
      return;
    }
    if (file.size <= 0) {
      reject(new Error('Il file PDF selezionato risulta vuoto.'));
      return;
    }
    if (file.size > MAX_DIP_PDF_BYTES) {
      reject(
        new Error(
          `Il file PDF supera il limite di ${Math.round(MAX_DIP_PDF_BYTES / 1024)} KB per il caricamento diretto. Per fascicoli più pesanti usa l’opzione "Link esterno / Google Drive".`
        )
      );
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossibile leggere il file PDF selezionato.'));
    reader.onload = () => {
      const raw = typeof reader.result === 'string' ? reader.result : '';
      if (!raw.startsWith('data:application/pdf;base64,')) {
        reject(new Error('Formato PDF non valido per il salvataggio in archivio.'));
        return;
      }
      resolve({
        fileName: file.name.trim().slice(0, 180) || 'dip_assicurativo.pdf',
        mimeType: 'application/pdf',
        sizeBytes: Math.round(file.size),
        dataUrl: raw,
      });
    };
    reader.readAsDataURL(file);
  });
}

export interface CreateDipDocumentInput {
  provider: DipProviderId;
  category: DipPolicyCategory;
  title: string;
  insurer: string;
  editionLabel: string;
  notes: string;
  sourceType: DipSourceType;
  externalUrl?: string;
  fileName?: string;
  mimeType?: '' | 'application/pdf';
  sizeBytes?: number;
  dataUrl?: string;
}

export async function createDipDocument(
  input: CreateDipDocumentInput,
  userProfile: UserProfileDoc
): Promise<string> {
  const id = generateDipDocId();
  const path = `${DIP_DOCUMENTS_COLLECTION}/${id}`;

  const cleanTitle = input.title.trim().slice(0, 160);
  if (!cleanTitle) {
    throw new Error('Inserisci il titolo del D.I.P. o del Set Informativo.');
  }

  const isPdf = input.sourceType === 'PDF_UPLOAD';
  const cleanExternalUrl = isPdf ? '' : (input.externalUrl || '').trim().slice(0, 600);
  if (!isPdf && !/^https?:\/\/\S+$/i.test(cleanExternalUrl)) {
    throw new Error('Inserisci un indirizzo web valido che inizi con https:// o http://.');
  }

  const cleanDataUrl = isPdf ? (input.dataUrl || '').trim() : '';
  if (isPdf && !cleanDataUrl.startsWith('data:application/pdf;base64,')) {
    throw new Error('Seleziona un file PDF valido da caricare.');
  }

  const payload = {
    id,
    provider: input.provider,
    category: input.category,
    title: cleanTitle,
    insurer: input.insurer.trim().slice(0, 120),
    editionLabel: input.editionLabel.trim().slice(0, 60),
    notes: input.notes.trim().slice(0, 600),
    sourceType: input.sourceType,
    externalUrl: cleanExternalUrl,
    fileName: isPdf ? (input.fileName || 'dip.pdf').trim().slice(0, 180) : '',
    mimeType: isPdf ? ('application/pdf' as const) : ('' as const),
    sizeBytes: isPdf ? Math.max(1, Math.round(input.sizeBytes || 0)) : 0,
    dataUrl: cleanDataUrl,
    uploadedByUid: userProfile.uid,
    uploadedByName: (userProfile.displayName || userProfile.email).trim().slice(0, 120),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, DIP_DOCUMENTS_COLLECTION, id), payload);
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
    throw err;
  }
}

export async function deleteDipDocument(docId: string): Promise<void> {
  const path = `${DIP_DOCUMENTS_COLLECTION}/${docId}`;
  try {
    await deleteDoc(doc(db, DIP_DOCUMENTS_COLLECTION, docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    throw err;
  }
}

/**
 * Converts a stored PDF base64 dataUrl into a safe Blob URL for direct viewing or download.
 */
export function buildPdfBlobUrl(dataUrl: string): string | null {
  try {
    const parts = dataUrl.split(',');
    if (parts.length < 2) return null;
    const binary = atob(parts[1]);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    const blob = new Blob([bytes], { type: 'application/pdf' });
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}
