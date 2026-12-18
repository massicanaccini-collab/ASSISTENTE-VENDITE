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
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  DipDocumentDoc,
  DipPolicyCategory,
  DipProviderId,
  DipSourceType,
  UserProfileDoc,
} from '../types';
import {
  GcsUploadHttpError,
  MAX_GCS_FILE_BYTES,
  blobToDataUrl,
  deleteGcsFile,
  downloadGcsOrLegacyFile,
  resolveDocumentBlobUrl,
  uploadBlobToGcs,
} from './gcsClientService';

const MAX_FIRESTORE_FALLBACK_DATA_URL_LEN = 850000;

const DIP_DOCUMENTS_COLLECTION = 'dip_documents';
export const MAX_DIP_PDF_BYTES = MAX_GCS_FILE_BYTES; // 4 MB direct upload to Google Cloud Storage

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
        .filter((d) => (d.category as string) !== 'PRIVACY_FINANZIARIA')
        .sort((a, b) => getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.LIST, DIP_DOCUMENTS_COLLECTION);
    }
  );
}

export interface ValidatedDipPdfFile {
  file: File;
  fileName: string;
  mimeType: 'application/pdf';
  sizeBytes: number;
}

export function validateDipPdfFile(file: File): ValidatedDipPdfFile {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) {
    throw new Error('Sono supportati solo file in formato PDF (.pdf).');
  }
  if (file.size <= 0) {
    throw new Error('Il file PDF selezionato risulta vuoto.');
  }
  if (file.size > MAX_DIP_PDF_BYTES) {
    throw new Error(
      `Il file PDF supera il limite di ${Math.round(MAX_DIP_PDF_BYTES / (1024 * 1024))} MB per il caricamento diretto su Google Cloud Storage. Per fascicoli più pesanti usa l’opzione "Link esterno / Google Drive".`
    );
  }
  return {
    file,
    fileName: file.name.trim().slice(0, 180) || 'dip_assicurativo.pdf',
    mimeType: 'application/pdf',
    sizeBytes: Math.round(file.size),
  };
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
  file?: File | null;
  fileName?: string;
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

  let gcsPath = '';
  let dataUrl = '';
  let fileName = '';
  let sizeBytes = 0;

  if (isPdf) {
    if (!input.file) {
      throw new Error('Seleziona un file PDF valido da caricare.');
    }
    const validated = validateDipPdfFile(input.file);
    fileName = (input.fileName || validated.fileName).trim().slice(0, 180) || 'dip.pdf';
    try {
      const uploaded = await uploadBlobToGcs({
        folder: 'dip',
        entityId: id,
        docId: id,
        blob: validated.file,
        fileName,
        mimeType: 'application/pdf',
      });
      gcsPath = uploaded.gcsPath;
      sizeBytes = uploaded.sizeBytes;
    } catch (gcsErr) {
      const isClientValidationErr =
        gcsErr instanceof GcsUploadHttpError && gcsErr.status >= 400 && gcsErr.status < 500;
      if (isClientValidationErr) {
        throw gcsErr;
      }
      const fallbackUrl = await blobToDataUrl(validated.file, 'application/pdf');
      if (fallbackUrl.length <= MAX_FIRESTORE_FALLBACK_DATA_URL_LEN) {
        gcsPath = '';
        dataUrl = fallbackUrl;
        sizeBytes = validated.sizeBytes;
      } else {
        throw new Error(
          'Google Cloud Storage non è al momento disponibile (credenziali GCS da aggiornare) e questo PDF supera i 600 KB per il salvataggio diretto. Comprimi il PDF sotto i 600 KB oppure usa l’opzione "Link PDF / Google Drive".'
        );
      }
    }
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
    fileName,
    mimeType: isPdf ? ('application/pdf' as const) : ('' as const),
    sizeBytes,
    gcsPath,
    dataUrl,
    uploadedByUid: (auth.currentUser?.uid || userProfile.uid || '').trim(),
    uploadedByName:
      (
        userProfile.displayName ||
        auth.currentUser?.displayName ||
        userProfile.email ||
        auth.currentUser?.email ||
        'Amministratore'
      )
        .trim()
        .slice(0, 120) || 'Amministratore',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, DIP_DOCUMENTS_COLLECTION, id), payload);
    return id;
  } catch (err) {
    if (gcsPath) {
      await deleteGcsFile(gcsPath);
    }
    handleFirestoreError(err, OperationType.CREATE, path);
    throw err;
  }
}

export async function deleteDipDocument(
  docOrId: Pick<DipDocumentDoc, 'id' | 'gcsPath'> | string
): Promise<void> {
  const docId = typeof docOrId === 'string' ? docOrId : docOrId.id;
  const gcsPath = typeof docOrId === 'string' ? undefined : docOrId.gcsPath;
  const path = `${DIP_DOCUMENTS_COLLECTION}/${docId}`;
  try {
    await deleteDoc(doc(db, DIP_DOCUMENTS_COLLECTION, docId));
    if (gcsPath) {
      await deleteGcsFile(gcsPath);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    throw err;
  }
}

export async function resolveDipPdfBlobUrl(docItem: DipDocumentDoc): Promise<string> {
  return resolveDocumentBlobUrl({
    gcsPath: docItem.gcsPath,
    dataUrl: docItem.dataUrl,
    fileName: docItem.fileName || `${docItem.id}.pdf`,
    mimeType: 'application/pdf',
  });
}

export async function downloadDipPdf(docItem: DipDocumentDoc): Promise<void> {
  await downloadGcsOrLegacyFile({
    gcsPath: docItem.gcsPath,
    dataUrl: docItem.dataUrl,
    fileName: docItem.fileName || `${docItem.id}.pdf`,
    mimeType: 'application/pdf',
  });
}
