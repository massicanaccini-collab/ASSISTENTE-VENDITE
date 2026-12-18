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
import { ALL_PRIVACY_PROVIDER_IDS } from '../data/privacyCatalogData';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  PrivacyClientScope,
  PrivacyCompanyScope,
  PrivacyDocumentDoc,
  PrivacyFinanziariaProviderId,
  PrivacySourceType,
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

// Stored in the unified dealership document collection with category === 'PRIVACY_FINANZIARIA'
const PRIVACY_COLLECTION = 'dip_documents';
const PRIVACY_CATEGORY = 'PRIVACY_FINANZIARIA';
export const MAX_PRIVACY_PDF_BYTES = MAX_GCS_FILE_BYTES; // 4 MB

function generatePrivacyDocId(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(
    now.getHours()
  )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const rand = Math.random().toString(36).slice(2, 8).padEnd(6, '0');
  return `dip_${stamp}_${rand}`;
}

function encodePrivacyScopes(
  clientScope: PrivacyClientScope,
  companyScope: PrivacyCompanyScope
): string {
  return `PRIVACY|${clientScope}|${companyScope}`;
}

function decodePrivacyScopes(rawInsurer: unknown): {
  clientScope: PrivacyClientScope;
  companyScope: PrivacyCompanyScope;
} {
  if (typeof rawInsurer === 'string' && rawInsurer.startsWith('PRIVACY|')) {
    const [, rawClient, rawCompany] = rawInsurer.split('|');
    const clientScope: PrivacyClientScope =
      rawClient === 'PRIVATO' || rawClient === 'AZIENDA' ? rawClient : 'TUTTI';
    const companyScope: PrivacyCompanyScope =
      rawCompany === 'PALMUCCI_SPA' || rawCompany === 'NUOVA_4M_SRL' ? rawCompany : 'TUTTE';
    return { clientScope, companyScope };
  }
  return { clientScope: 'TUTTI', companyScope: 'TUTTE' };
}

export function getPrivacyTimestampMillis(value: unknown): number {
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

export function subscribePrivacyDocuments(
  onData: (docs: PrivacyDocumentDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, PRIVACY_COLLECTION),
    where('provider', 'in', ALL_PRIVACY_PROVIDER_IDS),
    limit(200)
  );

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as Record<string, unknown>)
        .filter((raw) => raw.category === PRIVACY_CATEGORY)
        .map((raw): PrivacyDocumentDoc => {
          const { clientScope, companyScope } = decodePrivacyScopes(raw.insurer);
          return {
            id: String(raw.id || ''),
            provider: raw.provider as PrivacyFinanziariaProviderId,
            clientScope,
            companyScope,
            title: String(raw.title || ''),
            editionLabel: String(raw.editionLabel || ''),
            notes: String(raw.notes || ''),
            sourceType: (raw.sourceType === 'EXTERNAL_URL'
              ? 'EXTERNAL_URL'
              : 'PDF_UPLOAD') as PrivacySourceType,
            externalUrl: String(raw.externalUrl || ''),
            fileName: String(raw.fileName || ''),
            mimeType: raw.mimeType === 'application/pdf' ? 'application/pdf' : '',
            sizeBytes: Number(raw.sizeBytes) || 0,
            gcsPath: typeof raw.gcsPath === 'string' ? raw.gcsPath : '',
            dataUrl: String(raw.dataUrl || ''),
            uploadedByUid: String(raw.uploadedByUid || ''),
            uploadedByName: String(raw.uploadedByName || ''),
            createdAt: raw.createdAt,
            updatedAt: raw.updatedAt,
          };
        })
        .sort(
          (a, b) =>
            getPrivacyTimestampMillis(b.createdAt) - getPrivacyTimestampMillis(a.createdAt)
        );
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.LIST, PRIVACY_COLLECTION);
    }
  );
}

export interface ValidatedPrivacyPdfFile {
  file: File;
  fileName: string;
  mimeType: 'application/pdf';
  sizeBytes: number;
}

export function validatePrivacyPdfFile(file: File): ValidatedPrivacyPdfFile {
  const isPdf =
    file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdf) {
    throw new Error('Sono supportati solo file in formato PDF (.pdf).');
  }
  if (file.size <= 0) {
    throw new Error('Il file PDF selezionato risulta vuoto.');
  }
  if (file.size > MAX_PRIVACY_PDF_BYTES) {
    throw new Error(
      `Il file PDF supera il limite di ${Math.round(MAX_PRIVACY_PDF_BYTES / (1024 * 1024))} MB. Per moduli più pesanti usa l’opzione "Link esterno / Google Drive".`
    );
  }
  return {
    file,
    fileName: file.name.trim().slice(0, 180) || 'privacy_finanziaria.pdf',
    mimeType: 'application/pdf',
    sizeBytes: Math.round(file.size),
  };
}

export interface CreatePrivacyDocumentInput {
  provider: PrivacyFinanziariaProviderId;
  clientScope: PrivacyClientScope;
  companyScope: PrivacyCompanyScope;
  title: string;
  editionLabel: string;
  notes: string;
  sourceType: PrivacySourceType;
  externalUrl?: string;
  file?: File | null;
  fileName?: string;
}

export async function createPrivacyDocument(
  input: CreatePrivacyDocumentInput,
  userProfile: UserProfileDoc
): Promise<string> {
  const id = generatePrivacyDocId();
  const path = `${PRIVACY_COLLECTION}/${id}`;

  const cleanTitle = input.title.trim().slice(0, 160);
  if (!cleanTitle) {
    throw new Error('Inserisci il titolo del modulo Privacy.');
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
    const validated = validatePrivacyPdfFile(input.file);
    fileName = (input.fileName || validated.fileName).trim().slice(0, 180) || 'privacy.pdf';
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
    category: PRIVACY_CATEGORY,
    title: cleanTitle,
    insurer: encodePrivacyScopes(input.clientScope, input.companyScope),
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
    await setDoc(doc(db, PRIVACY_COLLECTION, id), payload);
    return id;
  } catch (err) {
    if (gcsPath) {
      await deleteGcsFile(gcsPath);
    }
    handleFirestoreError(err, OperationType.CREATE, path);
    throw err;
  }
}

export async function deletePrivacyDocument(
  docOrId: Pick<PrivacyDocumentDoc, 'id' | 'gcsPath'> | string
): Promise<void> {
  const docId = typeof docOrId === 'string' ? docOrId : docOrId.id;
  const gcsPath = typeof docOrId === 'string' ? undefined : docOrId.gcsPath;
  const path = `${PRIVACY_COLLECTION}/${docId}`;
  try {
    await deleteDoc(doc(db, PRIVACY_COLLECTION, docId));
    if (gcsPath) {
      await deleteGcsFile(gcsPath);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    throw err;
  }
}

export async function resolvePrivacyPdfBlobUrl(docItem: PrivacyDocumentDoc): Promise<string> {
  return resolveDocumentBlobUrl({
    gcsPath: docItem.gcsPath,
    dataUrl: docItem.dataUrl,
    fileName: docItem.fileName || `${docItem.id}.pdf`,
    mimeType: 'application/pdf',
  });
}

export async function downloadPrivacyPdf(docItem: PrivacyDocumentDoc): Promise<void> {
  await downloadGcsOrLegacyFile({
    gcsPath: docItem.gcsPath,
    dataUrl: docItem.dataUrl,
    fileName: docItem.fileName || `${docItem.id}.pdf`,
    mimeType: 'application/pdf',
  });
}
