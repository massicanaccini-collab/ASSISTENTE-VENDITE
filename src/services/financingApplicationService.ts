import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  canEmailEvaluateFinancingCompany,
  getFinancingEvaluatorEmailsForCompany,
  isFinancingNuova4mEvaluatorEmail,
  isFinancingPalmucciEvaluatorEmail,
} from '../constants/packages';
import { auth, db } from '../firebase';
import { isBootstrappedAdminEmail } from './firestoreService';
import { timestampToMillis } from './vgfService';
import type {
  FinancingApplicationDoc,
  FinancingApplicationDocumentDoc,
  FinancingApplicationStatus,
  FinancingDocumentCategory,
  FinancingDocumentCounts,
  FinancingIstruttoriaData,
  TradeInCompany,
  UserProfileDoc,
} from '../types';
import {
  convertTiffFileToJpegBlob,
  isTiffScanFile,
} from '../utils/scanFileConverter';
import {
  MAX_GCS_FILE_BYTES,
  deleteGcsFile,
  uploadBlobToGcs,
} from './gcsClientService';

const FINANCING_APPS_COLLECTION = 'financing_applications';
const ALL_STATUSES: FinancingApplicationStatus[] = [
  'BOZZA',
  'IN_VALUTAZIONE',
  'IN_LAVORAZIONE',
  'APPROVATA',
  'INTEGRAZIONE_RICHIESTA',
  'RESPINTA',
];

export const FINANCING_DOCUMENT_CATEGORIES: Array<{
  key: FinancingDocumentCategory;
  label: string;
  shortLabel: string;
  hint: string;
  examples: string;
}> = [
  {
    key: 'DOCUMENTI_ANAGRAFICI',
    label: 'Documenti Anagrafici',
    shortLabel: 'Anagrafici',
    hint: 'Identificazione richiedente, firmatario o garante',
    examples: "Carta d'Identità / Patente (fronte-retro), Codice Fiscale / Tessera Sanitaria, Permesso di Soggiorno, Visura Camerale",
  },
  {
    key: 'DOCUMENTI_DI_REDDITO',
    label: 'Documenti di Reddito',
    shortLabel: 'Reddito',
    hint: 'Giustificativi reddituali per la delibera',
    examples: 'Ultime 2 buste paga, CU / Modello 730 / Unico + ricevuta telematica, Cedolino pensione, Bilancio aziendale',
  },
  {
    key: 'SECCI',
    label: 'SECCI',
    shortLabel: 'SECCI',
    hint: 'Informazioni europee di base sul credito ai consumatori',
    examples: 'Modulo SECCI firmato dal cliente e prospetto precontrattuale della finanziaria',
  },
  {
    key: 'PRIVACY',
    label: 'Privacy',
    shortLabel: 'Privacy',
    hint: 'Informativa e consenso trattamento dati (obbligatoria tranne Stellantis)',
    examples:
      'Modulo consenso Privacy firmato dal cliente (richiedente e/o garante) per la società finanziaria',
  },
  {
    key: 'ALTRI_DOCUMENTI',
    label: 'Altri Documenti',
    shortLabel: 'Altri',
    hint: 'Coordinate bancarie e allegati integrativi',
    examples:
      'Coordinate IBAN / Estratto conto, Contratto/Preventivo veicolo, Documenti Garante, altri allegati',
  },
];

export function isStellantisFinanziaria(
  societaFinanziaria?: string | null,
  societaFinanziariaAltro?: string | null
): boolean {
  const effective =
    societaFinanziaria === 'Altro'
      ? (societaFinanziariaAltro || '').trim()
      : (societaFinanziaria || '').trim();
  return effective.toLowerCase().includes('stellantis');
}

export function isPrivacyDocumentMandatory(
  societaFinanziaria?: string | null,
  societaFinanziariaAltro?: string | null
): boolean {
  return !isStellantisFinanziaria(societaFinanziaria, societaFinanziariaAltro);
}

export const FINANCING_STATUS_META: Record<
  FinancingApplicationStatus,
  { label: string; badgeCls: string; description: string }
> = {
  BOZZA: {
    label: 'Salvata (Bozza)',
    badgeCls: 'bg-slate-100 text-slate-700 border-slate-300',
    description: 'Pratica salvata dal venditore: carica i documenti e invia per valutazione.',
  },
  IN_VALUTAZIONE: {
    label: 'Inviata per Valutazione',
    badgeCls: 'bg-amber-100 text-amber-900 border-amber-300',
    description: 'In coda al referente finanziamenti per la verifica e delibera.',
  },
  IN_LAVORAZIONE: {
    label: 'In Lavorazione',
    badgeCls: 'bg-sky-100 text-sky-900 border-sky-300',
    description: 'Presa in carico dal referente finanziamenti.',
  },
  INTEGRAZIONE_RICHIESTA: {
    label: 'Integrazione Richiesta',
    badgeCls: 'bg-orange-100 text-orange-900 border-orange-300',
    description: 'Richiesta integrazione dati o documenti al venditore.',
  },
  APPROVATA: {
    label: 'Approvata / Deliberata',
    badgeCls: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    description: 'Pratica finanziaria approvata dal referente.',
  },
  RESPINTA: {
    label: 'Respinta',
    badgeCls: 'bg-red-100 text-[#B00014] border-red-300',
    description: 'Pratica non approvata.',
  },
};

function resolveActor(userProfile: UserProfileDoc): {
  uid: string;
  name: string;
  email: string;
} {
  const uid = (auth.currentUser?.uid || userProfile.uid || '').trim();
  const name =
    (
      userProfile.displayName ||
      auth.currentUser?.displayName ||
      userProfile.email ||
      auth.currentUser?.email ||
      'Operatore'
    )
      .trim()
      .slice(0, 120) || 'Operatore';
  const email =
    (userProfile.email || auth.currentUser?.email || '')
      .trim()
      .toLowerCase()
      .slice(0, 254) || 'utente@palmucci.it';
  return { uid, name, email };
}

export function mapConcessionariaToCompany(
  concessionaria: FinancingIstruttoriaData['concessionaria']
): TradeInCompany {
  if (concessionaria === 'Nuova 4M S.r.l.') return 'NUOVA 4M SRL';
  if (concessionaria === 'Palmucci S.r.l.') return 'PALMUCCI SRL';
  return 'PALMUCCI SPA';
}

export function canUserCreateFinancingApplication(
  userProfile: UserProfileDoc | null | undefined
): boolean {
  if (!userProfile || !userProfile.active) return false;
  if (
    userProfile.role === 'direttore_amministrativo' ||
    userProfile.role === 'direttore_amministrativo_nuova4m' ||
    userProfile.role === 'referente_bdc'
  ) {
    return false;
  }
  return true;
}

export function canUserEvaluateFinancingApplication(
  userProfile: UserProfileDoc | null | undefined,
  company: TradeInCompany
): boolean {
  if (!userProfile || !userProfile.active) return false;
  if (
    userProfile.role === 'direttore_amministrativo' ||
    userProfile.role === 'direttore_amministrativo_nuova4m' ||
    userProfile.role === 'referente_bdc'
  ) {
    return false;
  }
  if (isBootstrappedAdminEmail(userProfile.email)) return true;
  return canEmailEvaluateFinancingCompany(userProfile.email, company);
}

export function canUserEditFinancingApplication(
  userProfile: UserProfileDoc | null | undefined,
  app: FinancingApplicationDoc
): boolean {
  if (!userProfile || !userProfile.active) return false;
  if (
    userProfile.role === 'direttore_amministrativo' ||
    userProfile.role === 'direttore_amministrativo_nuova4m' ||
    userProfile.role === 'referente_bdc'
  ) {
    return false;
  }
  if (app.status !== 'BOZZA' && app.status !== 'IN_VALUTAZIONE') return false;
  return app.sellerUid === userProfile.uid || isBootstrappedAdminEmail(userProfile.email);
}

/**
 * Only Enrico Gori (enrico.gori@palmucci.it, for Palmucci companies) or Bootstrapped Admin (massi.canaccini@gmail.com)
 * can reopen a financing practice from a locked status back to IN_VALUTAZIONE so it can be modified again.
 */
export function canUserReopenFinancingApplication(
  userProfile: UserProfileDoc | null | undefined,
  app: FinancingApplicationDoc
): boolean {
  if (!userProfile || !userProfile.active) return false;
  if (
    userProfile.role === 'direttore_amministrativo' ||
    userProfile.role === 'direttore_amministrativo_nuova4m' ||
    userProfile.role === 'referente_bdc'
  ) {
    return false;
  }
  if (app.status === 'BOZZA' || app.status === 'IN_VALUTAZIONE') return false;
  if (isBootstrappedAdminEmail(userProfile.email)) return true;
  return (
    isFinancingPalmucciEvaluatorEmail(userProfile.email) &&
    (app.company === 'PALMUCCI SPA' || app.company === 'PALMUCCI SRL')
  );
}

function generateId(prefix: 'fin' | 'fdoc'): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp =
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const rand = Math.random().toString(36).slice(2, 8).padEnd(6, '0');
  return `${prefix}_${stamp}_${rand}`;
}

function generateProtocollo(): string {
  const year = new Date().getFullYear();
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `FIN-${year}-${code}`;
}

function buildClienteLabel(data: FinancingIstruttoriaData): string {
  if (data.tipologiaCliente === 'Società') {
    const rs = data.societa.ragioneSociale.trim();
    const firm = data.firmatario.cognomeNome.trim();
    if (rs && firm) return `${rs} (${firm})`.slice(0, 160);
    return (rs || firm || 'Cliente Società').slice(0, 160);
  }
  return (data.richiedente.cognomeNome.trim() || 'Cliente da completare').slice(0, 160);
}

function buildVeicoloLabel(data: FinancingIstruttoriaData): string {
  const marca =
    data.veicoloMarca === 'ALTRO'
      ? data.veicoloMarcaAltro.trim() || 'ALTRO'
      : data.veicoloMarca;
  const modello = data.veicoloModelloVersione.trim();
  const parts = [marca, modello].filter(Boolean).join(' ');
  return `${parts || 'Veicolo'} (${data.veicoloTipo})`.slice(0, 180);
}

function buildFinanziariaLabel(data: FinancingIstruttoriaData): string {
  if (data.societaFinanziaria === 'Altro') {
    return (data.societaFinanziariaAltro.trim() || 'Altro').slice(0, 120);
  }
  return (data.societaFinanziaria.trim() || '').slice(0, 120);
}

function buildSummaryMetadata(data: FinancingIstruttoriaData) {
  const company = mapConcessionariaToCompany(data.concessionaria);
  return {
    company,
    societa: data.concessionaria,
    clienteLabel: buildClienteLabel(data),
    tipologiaCliente: data.tipologiaCliente,
    veicoloLabel: buildVeicoloLabel(data),
    societaFinanziaria: buildFinanziariaLabel(data),
    importoDaFinanziare: Number.isFinite(data.importoDaFinanziare) ? data.importoDaFinanziare : 0,
    numeroRate: String(data.numeroRate || '').slice(0, 30),
    importoRata: Number.isFinite(data.importoRata) ? data.importoRata : 0,
    payload: data,
    assignedEvaluatorEmails: getFinancingEvaluatorEmailsForCompany(company),
  };
}

function appTimestampMs(item: FinancingApplicationDoc): number {
  return (
    timestampToMillis(item.updatedAt) ||
    timestampToMillis(item.submittedAt) ||
    timestampToMillis(item.createdAt) ||
    0
  );
}

/**
 * Real-time subscription scoped strictly to Firestore security rules:
 * - Bootstrapped Admin: all financing applications
 * - Enrico Gori: PALMUCCI SPA & PALMUCCI SRL + own applications
 * - Silvia Bondi / Eleonora Bacarelli: NUOVA 4M SRL + own applications
 * - Sellers / other users: strictly own applications (sellerUid == uid)
 */
export function subscribeFinancingApplications(
  userProfile: UserProfileDoc,
  onUpdate: (items: FinancingApplicationDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colRef = collection(db, FINANCING_APPS_COLLECTION);
  const isOwnerAdmin = isBootstrappedAdminEmail(userProfile.email);
  const isDirAmmNuova4m = !isOwnerAdmin && userProfile.role === 'direttore_amministrativo_nuova4m';
  const isGlobalReader =
    isOwnerAdmin ||
    userProfile.role === 'admin' ||
    userProfile.role === 'titolare' ||
    userProfile.role === 'direttore_amministrativo' ||
    userProfile.role === 'resp_nuovo' ||
    userProfile.role === 'resp_usato' ||
    userProfile.role === 'back_office' ||
    userProfile.role === 'back_office_palmucci' ||
    userProfile.role === 'back_office_nuova4m';
  const isPalmucciEval = isFinancingPalmucciEvaluatorEmail(userProfile.email);
  const isNuova4mEval = isFinancingNuova4mEvaluatorEmail(userProfile.email);

  if (isDirAmmNuova4m) {
    const qNuova4mOnly = query(colRef, where('company', '==', 'NUOVA 4M SRL'));
    return onSnapshot(
      qNuova4mOnly,
      (snap) => {
        const items = snap.docs
          .map((d) => d.data() as FinancingApplicationDoc)
          .filter((item) => item.company === 'NUOVA 4M SRL')
          .sort((a, b) => appTimestampMs(b) - appTimestampMs(a));
        onUpdate(items);
      },
      (err) => onError?.(err)
    );
  }

  if (isGlobalReader) {
    const q = query(colRef, where('status', 'in', ALL_STATUSES));
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => d.data() as FinancingApplicationDoc)
          .sort((a, b) => appTimestampMs(b) - appTimestampMs(a));
        onUpdate(items);
      },
      (err) => onError?.(err)
    );
  }

  const buckets = new Map<string, FinancingApplicationDoc[]>();
  const emitMerged = () => {
    const dedup = new Map<string, FinancingApplicationDoc>();
    buckets.forEach((list) => {
      list.forEach((item) => dedup.set(item.id, item));
    });
    const merged = Array.from(dedup.values()).sort(
      (a, b) => appTimestampMs(b) - appTimestampMs(a)
    );
    onUpdate(merged);
  };

  const unsubs: Unsubscribe[] = [];

  // Always subscribe to own seller applications
  const actor = resolveActor(userProfile);
  const qOwn = query(colRef, where('sellerUid', '==', actor.uid));
  unsubs.push(
    onSnapshot(
      qOwn,
      (snap) => {
        buckets.set(
          'own',
          snap.docs.map((d) => d.data() as FinancingApplicationDoc)
        );
        emitMerged();
      },
      (err) => onError?.(err)
    )
  );

  if (isPalmucciEval) {
    const qPalmucci = query(colRef, where('company', 'in', ['PALMUCCI SPA', 'PALMUCCI SRL']));
    unsubs.push(
      onSnapshot(
        qPalmucci,
        (snap) => {
          buckets.set(
            'palmucci',
            snap.docs.map((d) => d.data() as FinancingApplicationDoc)
          );
          emitMerged();
        },
        (err) => onError?.(err)
      )
    );
  }

  if (isNuova4mEval) {
    const qNuova4m = query(colRef, where('company', '==', 'NUOVA 4M SRL'));
    unsubs.push(
      onSnapshot(
        qNuova4m,
        (snap) => {
          buckets.set(
            'nuova4m',
            snap.docs.map((d) => d.data() as FinancingApplicationDoc)
          );
          emitMerged();
        },
        (err) => onError?.(err)
      )
    );
  }

  return () => {
    unsubs.forEach((fn) => fn());
  };
}

export function subscribeFinancingApplicationDocuments(
  applicationId: string,
  onUpdate: (docs: FinancingApplicationDocumentDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const docsCol = collection(db, FINANCING_APPS_COLLECTION, applicationId, 'documents');
  return onSnapshot(
    docsCol,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as FinancingApplicationDocumentDoc)
        .sort((a, b) => timestampToMillis(a.createdAt) - timestampToMillis(b.createdAt));
      onUpdate(items);
    },
    (err) => onError?.(err)
  );
}

/**
 * Saves a new financing practice (BOZZA) or updates an existing editable one (BOZZA / INTEGRAZIONE_RICHIESTA).
 */
export async function saveFinancingApplicationDraft(
  existingApp: FinancingApplicationDoc | null,
  data: FinancingIstruttoriaData,
  userProfile: UserProfileDoc
): Promise<FinancingApplicationDoc> {
  const meta = buildSummaryMetadata(data);

  if (!existingApp) {
    const id = generateId('fin');
    const protocollo = generateProtocollo();
    const initialDocCounts: FinancingDocumentCounts = {
      DOCUMENTI_ANAGRAFICI: 0,
      DOCUMENTI_DI_REDDITO: 0,
      SECCI: 0,
      PRIVACY: 0,
      ALTRI_DOCUMENTI: 0,
    };
    const actor = resolveActor(userProfile);
    const newRecord: FinancingApplicationDoc = {
      id,
      protocollo,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      status: 'BOZZA',
      ...meta,
      sellerUid: actor.uid,
      sellerName: actor.name,
      docCounts: initialDocCounts,
      totalDocsCount: 0,
      submittedAt: null,
      evaluatedAt: null,
      evaluatedByUid: null,
      evaluatedByName: null,
      evaluatedByEmail: null,
      evaluatorNotes: '',
    };

    await setDoc(doc(db, FINANCING_APPS_COLLECTION, id), newRecord);
    return {
      ...newRecord,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
  }

  const appRef = doc(db, FINANCING_APPS_COLLECTION, existingApp.id);
  const currentCounts: FinancingDocumentCounts = {
    DOCUMENTI_ANAGRAFICI: existingApp.docCounts?.DOCUMENTI_ANAGRAFICI ?? 0,
    DOCUMENTI_DI_REDDITO: existingApp.docCounts?.DOCUMENTI_DI_REDDITO ?? 0,
    SECCI: existingApp.docCounts?.SECCI ?? 0,
    PRIVACY: existingApp.docCounts?.PRIVACY ?? 0,
    ALTRI_DOCUMENTI: existingApp.docCounts?.ALTRI_DOCUMENTI ?? 0,
  };
  const totalDocsCount =
    currentCounts.DOCUMENTI_ANAGRAFICI +
    currentCounts.DOCUMENTI_DI_REDDITO +
    currentCounts.SECCI +
    currentCounts.PRIVACY +
    currentCounts.ALTRI_DOCUMENTI;

  await updateDoc(appRef, {
    ...meta,
    docCounts: currentCounts,
    totalDocsCount,
    updatedAt: serverTimestamp(),
  });

  return {
    ...existingApp,
    ...meta,
    docCounts: currentCounts,
    totalDocsCount,
    updatedAt: new Date(),
  };
}

// ============================================================================
// Scanned Document Optimization & Google Cloud Storage Upload (<= 4 MB)
// ============================================================================

const MAX_PDF_BYTES = MAX_GCS_FILE_BYTES; // 4 MB raw PDF stored directly in Google Cloud Storage
const MAX_IMAGE_TARGET_BYTES = 3_600_000;

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error('Impossibile convertire l’immagine in JPEG.'));
        }
      },
      'image/jpeg',
      quality
    );
  });
}

function optimizeScannedImageToJpegBlob(file: File): Promise<{ blob: Blob; sizeBytes: number }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = async () => {
      try {
        URL.revokeObjectURL(objectUrl);
        let maxDim = 2000;
        let quality = 0.86;
        let blob: Blob | null = null;

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Browser non compatibile con la compressione immagini.'));
          return;
        }

        for (let attempt = 0; attempt < 5; attempt += 1) {
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

          blob = await canvasToJpegBlob(canvas, quality);
          if (blob.size <= MAX_IMAGE_TARGET_BYTES) {
            break;
          }
          maxDim = Math.round(maxDim * 0.8);
          quality = Math.max(0.55, quality - 0.1);
        }

        if (!blob || blob.size > MAX_GCS_FILE_BYTES) {
          reject(
            new Error(
              'Immagine troppo pesante anche dopo l’ottimizzazione (limite 4 MB). Riduci la risoluzione dello scanner.'
            )
          );
          return;
        }

        resolve({ blob, sizeBytes: blob.size });
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Errore durante la compressione immagine.'));
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('File immagine non valido o danneggiato.'));
    };
    img.src = objectUrl;
  });
}

async function prepareUploadedDocument(
  file: File
): Promise<{
  mimeType: FinancingApplicationDocumentDoc['mimeType'];
  blob: Blob;
  sizeBytes: number;
  convertedToJpeg?: boolean;
}> {
  const lowerName = file.name.toLowerCase();
  const isPdf = file.type === 'application/pdf' || lowerName.endsWith('.pdf');
  const isTiff = isTiffScanFile(file);
  const isImage =
    file.type.startsWith('image/') ||
    /\.(jpe?g|png|webp|bmp|gif|avif|jfif|heic|heif)$/i.test(lowerName);

  if (isPdf) {
    if (file.size <= 0) {
      throw new Error(`Il file "${file.name}" risulta vuoto.`);
    }
    if (file.size > MAX_PDF_BYTES) {
      throw new Error(
        `Il PDF "${file.name}" supera il limite di 4 MB (${(file.size / (1024 * 1024)).toFixed(2)} MB). Comprimi il PDF o dividi le pagine.`
      );
    }
    return {
      mimeType: 'application/pdf',
      blob: file,
      sizeBytes: file.size,
    };
  }

  if (isTiff) {
    const converted = await convertTiffFileToJpegBlob(
      file,
      MAX_IMAGE_TARGET_BYTES,
      MAX_GCS_FILE_BYTES
    );
    return {
      mimeType: 'image/jpeg',
      blob: converted.blob,
      sizeBytes: converted.sizeBytes,
      convertedToJpeg: true,
    };
  }

  if (isImage) {
    const optimized = await optimizeScannedImageToJpegBlob(file);
    return {
      mimeType: 'image/jpeg',
      blob: optimized.blob,
      sizeBytes: optimized.sizeBytes,
    };
  }

  throw new Error(
    `Formato non supportato per "${file.name}". Carica file PDF oppure scansioni/foto TIFF, JPG, PNG, WEBP o BMP.`
  );
}

/**
 * Uploads a single scanned document to Google Cloud Storage and atomically saves metadata & updates parent's docCounts.
 */
export async function uploadFinancingApplicationDocument(
  application: FinancingApplicationDoc,
  category: FinancingDocumentCategory,
  file: File,
  userProfile: UserProfileDoc
): Promise<FinancingApplicationDocumentDoc> {
  const prepared = await prepareUploadedDocument(file);
  const docId = generateId('fdoc');
  const rawName = (file.name || 'documento').trim().slice(0, 180) || 'documento';
  const safeFileName = prepared.convertedToJpeg
    ? rawName.replace(/\.tiff?$/i, '.jpg')
    : rawName;

  const uploaded = await uploadBlobToGcs({
    folder: 'financing',
    entityId: application.id,
    docId,
    blob: prepared.blob,
    fileName: safeFileName,
    mimeType: prepared.mimeType,
  });

  const actor = resolveActor(userProfile);
  const docRecord: FinancingApplicationDocumentDoc = {
    id: docId,
    applicationId: application.id,
    category,
    fileName: safeFileName,
    mimeType: uploaded.mimeType,
    sizeBytes: uploaded.sizeBytes,
    gcsPath: uploaded.gcsPath,
    dataUrl: '',
    uploadedByUid: actor.uid,
    uploadedByName: actor.name,
    createdAt: serverTimestamp(),
  };

  const nextCounts: FinancingDocumentCounts = {
    DOCUMENTI_ANAGRAFICI: application.docCounts?.DOCUMENTI_ANAGRAFICI ?? 0,
    DOCUMENTI_DI_REDDITO: application.docCounts?.DOCUMENTI_DI_REDDITO ?? 0,
    SECCI: application.docCounts?.SECCI ?? 0,
    PRIVACY: application.docCounts?.PRIVACY ?? 0,
    ALTRI_DOCUMENTI: application.docCounts?.ALTRI_DOCUMENTI ?? 0,
  };
  nextCounts[category] += 1;
  const nextTotal =
    nextCounts.DOCUMENTI_ANAGRAFICI +
    nextCounts.DOCUMENTI_DI_REDDITO +
    nextCounts.SECCI +
    nextCounts.PRIVACY +
    nextCounts.ALTRI_DOCUMENTI;

  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, FINANCING_APPS_COLLECTION, application.id, 'documents', docId),
      docRecord
    );
    batch.update(doc(db, FINANCING_APPS_COLLECTION, application.id), {
      docCounts: nextCounts,
      totalDocsCount: nextTotal,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    await deleteGcsFile(uploaded.gcsPath);
    throw err;
  }

  return {
    ...docRecord,
    createdAt: new Date(),
  };
}

/**
 * Deletes an uploaded document from Firestore (enforcing RBAC), decrements parent's docCounts, and deletes the GCS object.
 */
export async function deleteFinancingApplicationDocument(
  application: FinancingApplicationDoc,
  docItem: FinancingApplicationDocumentDoc
): Promise<void> {
  const nextCounts: FinancingDocumentCounts = {
    DOCUMENTI_ANAGRAFICI: application.docCounts?.DOCUMENTI_ANAGRAFICI ?? 0,
    DOCUMENTI_DI_REDDITO: application.docCounts?.DOCUMENTI_DI_REDDITO ?? 0,
    SECCI: application.docCounts?.SECCI ?? 0,
    PRIVACY: application.docCounts?.PRIVACY ?? 0,
    ALTRI_DOCUMENTI: application.docCounts?.ALTRI_DOCUMENTI ?? 0,
  };
  nextCounts[docItem.category] = Math.max(0, nextCounts[docItem.category] - 1);
  const nextTotal =
    nextCounts.DOCUMENTI_ANAGRAFICI +
    nextCounts.DOCUMENTI_DI_REDDITO +
    nextCounts.SECCI +
    nextCounts.PRIVACY +
    nextCounts.ALTRI_DOCUMENTI;

  const batch = writeBatch(db);
  batch.delete(doc(db, FINANCING_APPS_COLLECTION, application.id, 'documents', docItem.id));
  batch.update(doc(db, FINANCING_APPS_COLLECTION, application.id), {
    docCounts: nextCounts,
    totalDocsCount: nextTotal,
    updatedAt: serverTimestamp(),
  });
  await batch.commit();

  if (docItem.gcsPath) {
    await deleteGcsFile(docItem.gcsPath);
  }
}

/**
 * Submits a saved practice with uploaded documents for evaluation by the company's designated evaluator(s).
 */
export async function submitFinancingApplicationForEvaluation(
  application: FinancingApplicationDoc,
  data: FinancingIstruttoriaData,
  currentDocsCount: FinancingDocumentCounts
): Promise<FinancingApplicationDoc> {
  const safeCounts = currentCountsSafe(currentDocsCount);
  const totalDocsCount =
    safeCounts.DOCUMENTI_ANAGRAFICI +
    safeCounts.DOCUMENTI_DI_REDDITO +
    safeCounts.SECCI +
    safeCounts.PRIVACY +
    safeCounts.ALTRI_DOCUMENTI;

  if (totalDocsCount < 1) {
    throw new Error('Carica almeno un documento pratica prima di inviare per valutazione.');
  }

  const requireSecci =
    application.status === 'BOZZA' || (application.docCounts?.SECCI ?? 0) > 0;
  if (requireSecci && safeCounts.SECCI < 1) {
    throw new Error(
      'È obbligatorio caricare il documento SECCI prima di inviare la pratica per valutazione.'
    );
  }

  const privacyMandatoryForSelected = isPrivacyDocumentMandatory(
    data.societaFinanziaria,
    data.societaFinanziariaAltro
  );
  const requirePrivacy =
    privacyMandatoryForSelected &&
    (application.status === 'BOZZA' ||
      (application.docCounts?.PRIVACY ?? 0) > 0 ||
      isStellantisFinanziaria(application.societaFinanziaria));
  if (requirePrivacy && safeCounts.PRIVACY < 1) {
    throw new Error(
      'È obbligatorio caricare il documento Privacy prima di inviare la pratica per valutazione (richiesto per tutte le finanziarie tranne Stellantis).'
    );
  }

  const meta = buildSummaryMetadata(data);
  const appRef = doc(db, FINANCING_APPS_COLLECTION, application.id);

  await updateDoc(appRef, {
    ...meta,
    status: 'IN_VALUTAZIONE',
    docCounts: safeCounts,
    totalDocsCount,
    submittedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    ...application,
    ...meta,
    status: 'IN_VALUTAZIONE',
    docCounts: safeCounts,
    totalDocsCount,
    submittedAt: new Date(),
    updatedAt: new Date(),
  };
}

function currentCountsSafe(c: FinancingDocumentCounts): FinancingDocumentCounts {
  return {
    DOCUMENTI_ANAGRAFICI: Math.max(0, Math.floor(c.DOCUMENTI_ANAGRAFICI || 0)),
    DOCUMENTI_DI_REDDITO: Math.max(0, Math.floor(c.DOCUMENTI_DI_REDDITO || 0)),
    SECCI: Math.max(0, Math.floor(c.SECCI || 0)),
    PRIVACY: Math.max(0, Math.floor(c.PRIVACY || 0)),
    ALTRI_DOCUMENTI: Math.max(0, Math.floor(c.ALTRI_DOCUMENTI || 0)),
  };
}

/**
 * Evaluator (Enrico Gori for Palmucci S.p.A./S.r.l.; Silvia Bondi / Eleonora Bacarelli for Nuova 4M)
 * or Admin updates evaluation outcome and notes.
 */
export async function updateFinancingApplicationEvaluation(
  applicationId: string,
  nextStatus: Exclude<FinancingApplicationStatus, 'BOZZA' | 'IN_VALUTAZIONE'>,
  evaluatorNotes: string,
  userProfile: UserProfileDoc
): Promise<void> {
  const actor = resolveActor(userProfile);
  const appRef = doc(db, FINANCING_APPS_COLLECTION, applicationId);
  await updateDoc(appRef, {
    status: nextStatus,
    evaluatedAt: serverTimestamp(),
    evaluatedByUid: actor.uid,
    evaluatedByName: actor.name,
    evaluatedByEmail: actor.email,
    evaluatorNotes: evaluatorNotes.trim().slice(0, 1500),
    updatedAt: serverTimestamp(),
  });
}

/**
 * Reopens a locked financing practice back to IN_VALUTAZIONE so the seller can modify & re-submit it.
 * Restricted strictly to Enrico Gori (Palmucci) and Bootstrapped Admin (massi.canaccini@gmail.com).
 */
export async function reopenFinancingApplication(
  application: FinancingApplicationDoc,
  userProfile: UserProfileDoc
): Promise<void> {
  if (!canUserReopenFinancingApplication(userProfile, application)) {
    throw new Error(
      'Solo Enrico Gori o l’amministratore possono riaprire un’istruttoria bloccata.'
    );
  }
  const actor = resolveActor(userProfile);
  const appRef = doc(db, FINANCING_APPS_COLLECTION, application.id);
  await updateDoc(appRef, {
    status: 'IN_VALUTAZIONE',
    evaluatedAt: serverTimestamp(),
    evaluatedByUid: actor.uid,
    evaluatedByName: actor.name,
    evaluatedByEmail: actor.email,
    evaluatorNotes: `Istruttoria riaperta per modifica da ${actor.name}`.slice(0, 1500),
    updatedAt: serverTimestamp(),
  });
}

/**
 * Deletes a practice and all its subcollection documents cleanly, removing GCS objects as well.
 */
export async function deleteFinancingApplication(applicationId: string): Promise<void> {
  const docsCol = collection(db, FINANCING_APPS_COLLECTION, applicationId, 'documents');
  const snap = await getDocs(docsCol);
  const gcsPaths: string[] = [];
  if (!snap.empty) {
    const batch = writeBatch(db);
    snap.docs.forEach((d) => {
      const data = d.data() as Partial<FinancingApplicationDocumentDoc>;
      if (typeof data.gcsPath === 'string' && data.gcsPath.trim()) {
        gcsPaths.push(data.gcsPath.trim());
      }
      batch.delete(d.ref);
    });
    await batch.commit();
  }
  await deleteDoc(doc(db, FINANCING_APPS_COLLECTION, applicationId));
  if (gcsPaths.length > 0) {
    await Promise.allSettled(gcsPaths.map((p) => deleteGcsFile(p)));
  }
}
