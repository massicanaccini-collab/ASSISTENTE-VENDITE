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
  isGlobalCrossCompanyProfile,
  isNuova4mOnlyProfile,
  isPalmucciOnlyProfile,
  isRespNuovoNuova4mRole,
  isRespNuovoPalmucciRole,
  isRespUsatoNuova4mRole,
  isRespUsatoPalmucciRole,
} from '../constants/packages';
import { auth, db } from '../firebase';
import { isBootstrappedAdminEmail } from './firestoreService';
import { timestampToMillis } from './vgfService';
import type {
  FinancingApplicationDoc,
  FinancingApplicationDocumentDoc,
  FinancingApplicationStatus,
  FinancingCommunicationDoc,
  FinancingCommunicationStatus,
  FinancingDocumentCategory,
  FinancingDocumentCounts,
  FinancingIstruttoriaData,
  FinancingStepCode,
  FinancingTimelineEventDoc,
  TradeInCompany,
  UserProfileDoc,
} from '../types';
import {
  convertTiffFileToJpegBlob,
  isTiffScanFile,
} from '../utils/scanFileConverter';
import {
  GcsUploadHttpError,
  MAX_GCS_FILE_BYTES,
  blobToDataUrl,
  deleteGcsFile,
  uploadBlobToGcs,
} from './gcsClientService';

const MAX_FINANCING_FALLBACK_DATA_URL_LEN = 820000;

const FINANCING_APPS_COLLECTION = 'financing_applications';
const FINANCING_COMMS_COLLECTION = 'financing_communications';
const NON_DRAFT_STATUSES: FinancingApplicationStatus[] = [
  'IN_VALUTAZIONE',
  'IN_LAVORAZIONE',
  'APPROVATA',
  'LIQUIDATA',
  'INTEGRAZIONE_RICHIESTA',
  'RESPINTA',
  'ANNULLATA',
];
const ALL_COMM_STATUSES: FinancingCommunicationStatus[] = ['NON_LETTA', 'LETTA', 'RISPOSTO'];

/**
 * Normalizes legacy practices where step "LIQUIDATA" previously kept status "APPROVATA".
 */
export function getEffectiveFinancingStatus(
  app: Pick<FinancingApplicationDoc, 'status' | 'lastStepCode'>
): FinancingApplicationStatus {
  if (app.status === 'APPROVATA' && app.lastStepCode === 'LIQUIDATA') {
    return 'LIQUIDATA';
  }
  return app.status;
}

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
    label: 'Bozza (Solo Venditore)',
    badgeCls: 'bg-slate-100 text-slate-700 border-slate-300',
    description:
      'Bozza personale del venditore: non visibile all’Ufficio Finanziamenti fino all’invio.',
  },
  IN_VALUTAZIONE: {
    label: 'Inviata a Uff. Finanziamenti',
    badgeCls: 'bg-amber-100 text-amber-900 border-amber-300',
    description:
      'Inviata all’Ufficio Finanziamenti da lavorare (in attesa di inserimento nel portale della finanziaria).',
  },
  IN_LAVORAZIONE: {
    label: 'In Valutazione',
    badgeCls: 'bg-sky-100 text-sky-900 border-sky-300',
    description:
      'Inserita nel portale della finanziaria e attualmente in fase di valutazione da parte della stessa.',
  },
  INTEGRAZIONE_RICHIESTA: {
    label: 'Richiesta di Integrazione',
    badgeCls: 'bg-orange-100 text-orange-900 border-orange-300',
    description:
      'Valutata dalla finanziaria: richiede un’integrazione documentale o una variazione.',
  },
  APPROVATA: {
    label: 'Approvata / Deliberata',
    badgeCls: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    description: 'Pratica finanziaria approvata / deliberata dalla finanziaria.',
  },
  LIQUIDATA: {
    label: 'Liquidata',
    badgeCls: 'bg-teal-100 text-teal-900 border-teal-300',
    description: 'Finanziamento perfezionato e liquidato dalla finanziaria.',
  },
  RESPINTA: {
    label: 'Respinta',
    badgeCls: 'bg-red-100 text-[#B00014] border-red-300',
    description: 'Pratica non approvata dalla finanziaria.',
  },
  ANNULLATA: {
    label: 'Annullata',
    badgeCls: 'bg-rose-100 text-rose-900 border-rose-300',
    description: 'Pratica annullata su richiesta cliente o concessionaria.',
  },
};

export interface FinancingWorkflowStepDefinition {
  code: FinancingStepCode;
  label: string;
  shortLabel: string;
  targetStatus: Exclude<FinancingApplicationStatus, 'BOZZA'> | 'KEEP_CURRENT';
  description: string;
  requireComment?: boolean;
  tone: 'sky' | 'amber' | 'emerald' | 'red' | 'slate';
}

export const FINANCING_WORKFLOW_STEPS: FinancingWorkflowStepDefinition[] = [
  {
    code: 'IN_ISTRUTTORIA_FINANZIARIA',
    label: 'Inserita nel Portale Finanziaria (In Valutazione)',
    shortLabel: 'In valutazione finanziaria',
    targetStatus: 'IN_LAVORAZIONE',
    description:
      'Pratica inserita nel portale della società finanziaria e attualmente in fase di valutazione.',
    tone: 'sky',
  },
  {
    code: 'PRESA_IN_CARICO',
    label: 'Presa in Carico / In Valutazione Finanziaria',
    shortLabel: 'Presa in carico',
    targetStatus: 'IN_LAVORAZIONE',
    description:
      'La pratica è stata presa in carico dall’Ufficio Finanziamenti e inoltrata per valutazione.',
    tone: 'sky',
  },
  {
    code: 'INTEGRAZIONE_DOCUMENTI',
    label: 'Richiesta di Integrazione (Documenti / Variazione)',
    shortLabel: 'Richiesta di integrazione',
    targetStatus: 'INTEGRAZIONE_RICHIESTA',
    description:
      'Pratica valutata dalla finanziaria: richiesta integrazione documentale o variazione dati/piano.',
    requireComment: true,
    tone: 'amber',
  },
  {
    code: 'APPROVATA_DELIBERATA',
    label: 'Deliberata / Approvata',
    shortLabel: 'Deliberata / Approvata',
    targetStatus: 'APPROVATA',
    description: 'Esito positivo dalla finanziaria: pratica deliberata.',
    tone: 'emerald',
  },
  {
    code: 'CONTRATTO_INVIATO_FIRMA',
    label: 'Contratto Emesso / In Firma Cliente',
    shortLabel: 'Contratto in firma',
    targetStatus: 'APPROVATA',
    description: 'Contratto di finanziamento generato e pronto/inviato per la firma.',
    tone: 'emerald',
  },
  {
    code: 'LIQUIDATA',
    label: 'Pratica Liquidata',
    shortLabel: 'Liquidata',
    targetStatus: 'LIQUIDATA',
    description: 'Finanziamento perfezionato e liquidato dalla finanziaria.',
    tone: 'emerald',
  },
  {
    code: 'RESPINTA',
    label: 'Pratica Respinta dalla Finanziaria',
    shortLabel: 'Respinta',
    targetStatus: 'RESPINTA',
    description: 'La richiesta di finanziamento non è stata approvata.',
    requireComment: true,
    tone: 'red',
  },
  {
    code: 'ANNULLATA',
    label: 'Pratica Annullata',
    shortLabel: 'Annullata',
    targetStatus: 'ANNULLATA',
    description: 'Pratica annullata (rinuncia cliente, cambio formula o sostituzione).',
    requireComment: true,
    tone: 'red',
  },
  {
    code: 'CONTRATTO_AGGIORNATO',
    label: 'Inserimento / Aggiornamento N° Contratto',
    shortLabel: 'N° Contratto aggiornato',
    targetStatus: 'KEEP_CURRENT',
    description: 'Registra o aggiorna il numero di contratto del finanziamento mantenendo lo stato.',
    tone: 'slate',
  },
  {
    code: 'NOTA_AGGIORNAMENTO',
    label: 'Aggiornamento / Nota Operativa',
    shortLabel: 'Nota operativa',
    targetStatus: 'KEEP_CURRENT',
    description: 'Invia un aggiornamento o nota al venditore senza cambiare lo stato.',
    requireComment: true,
    tone: 'slate',
  },
];

export function getFinancingWorkflowStepDefinition(
  stepCode?: FinancingStepCode | string
): FinancingWorkflowStepDefinition | undefined {
  return FINANCING_WORKFLOW_STEPS.find((s) => s.code === stepCode);
}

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
    userProfile.role === 'referente_bdc' ||
    userProfile.role === 'addetto_ritiro_permute'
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
    userProfile.role === 'referente_bdc' ||
    userProfile.role === 'addetto_ritiro_permute'
  ) {
    return false;
  }
  if (isBootstrappedAdminEmail(userProfile.email)) return true;
  if (
    userProfile.role === 'back_office_palmucci' &&
    !isNuova4mOnlyProfile(userProfile) &&
    (company === 'PALMUCCI SPA' || company === 'PALMUCCI SRL')
  ) {
    return true;
  }
  if (userProfile.role === 'back_office_nuova4m' && company === 'NUOVA 4M SRL') {
    return true;
  }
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
    userProfile.role === 'referente_bdc' ||
    userProfile.role === 'addetto_ritiro_permute'
  ) {
    return false;
  }
  if (app.status !== 'BOZZA' && app.status !== 'IN_VALUTAZIONE') return false;
  return app.sellerUid === userProfile.uid || isBootstrappedAdminEmail(userProfile.email);
}

/**
 * Enrico Gori & Referenti Back Office Palmucci (for Palmucci companies),
 * Silvia Bondi, Eleonora Bacarelli & Referenti Back Office Nuova 4M (for Nuova 4M),
 * or Bootstrapped Admin (massi.canaccini@gmail.com) can reopen a locked financing practice
 * back to IN_VALUTAZIONE so it can be modified again.
 */
export function canUserReopenFinancingApplication(
  userProfile: UserProfileDoc | null | undefined,
  app: FinancingApplicationDoc
): boolean {
  if (!userProfile || !userProfile.active) return false;
  if (
    userProfile.role === 'direttore_amministrativo' ||
    userProfile.role === 'direttore_amministrativo_nuova4m' ||
    userProfile.role === 'referente_bdc' ||
    userProfile.role === 'addetto_ritiro_permute'
  ) {
    return false;
  }
  if (app.status === 'BOZZA' || app.status === 'IN_VALUTAZIONE') return false;
  if (isBootstrappedAdminEmail(userProfile.email)) return true;
  if (app.company === 'NUOVA 4M SRL') {
    return (
      isFinancingNuova4mEvaluatorEmail(userProfile.email) ||
      userProfile.role === 'back_office_nuova4m'
    );
  }
  if (isNuova4mOnlyProfile(userProfile)) return false;
  return (
    isFinancingPalmucciEvaluatorEmail(userProfile.email) ||
    userProfile.role === 'back_office_palmucci'
  );
}

function generateId(prefix: 'fin' | 'fdoc' | 'ftim' | 'fcom'): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp =
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const rand = Math.random().toString(36).slice(2, 8).padEnd(6, '0');
  return `${prefix}_${stamp}_${rand}`;
}

export function getBackOfficeTargetForCompany(company: TradeInCompany): {
  code: 'PALMUCCI' | 'NUOVA_4M';
  label: string;
  shortLabel: string;
} {
  if (company === 'NUOVA 4M SRL') {
    return {
      code: 'NUOVA_4M',
      label: 'Referenti Back Office Nuova 4M S.r.l.',
      shortLabel: 'Back Office Nuova 4M',
    };
  }
  return {
    code: 'PALMUCCI',
    label: 'Referenti Back Office Palmucci S.p.A. / S.r.l.',
    shortLabel: 'Back Office Palmucci',
  };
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

function buildClienteEmail(data: FinancingIstruttoriaData): string {
  const raw =
    data.tipologiaCliente === 'Società'
      ? data.societa?.email || data.firmatario?.email || ''
      : data.richiedente?.email || '';
  return raw.trim().toLowerCase().slice(0, 120);
}

function buildSummaryMetadata(data: FinancingIstruttoriaData) {
  const company = mapConcessionariaToCompany(data.concessionaria);
  return {
    company,
    societa: data.concessionaria,
    clienteLabel: buildClienteLabel(data),
    clienteEmail: buildClienteEmail(data),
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
 * - Bootstrapped Admin / Global Cross-Company roles: all financing applications
 * - Enrico Gori & Referenti Back Office Palmucci: strictly PALMUCCI SPA & PALMUCCI SRL (never Nuova 4M)
 * - Back Office Nuova 4M & Silvia Bondi / Eleonora Bacarelli: strictly NUOVA 4M SRL (never Palmucci)
 * - Sellers / other users: strictly own applications (sellerUid == uid)
 */
export function subscribeFinancingApplications(
  userProfile: UserProfileDoc,
  onUpdate: (items: FinancingApplicationDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colRef = collection(db, FINANCING_APPS_COLLECTION);
  const isPalmucciEval =
    !isNuova4mOnlyProfile(userProfile) &&
    (isFinancingPalmucciEvaluatorEmail(userProfile.email) ||
      userProfile.role === 'back_office_palmucci');
  const isNuova4mEval =
    isFinancingNuova4mEvaluatorEmail(userProfile.email) ||
    userProfile.role === 'back_office_nuova4m';
  const isGlobalReader =
    isGlobalCrossCompanyProfile(userProfile) && !isPalmucciEval && !isNuova4mEval;
  const isNuova4mScoped = !isGlobalReader && (isNuova4mOnlyProfile(userProfile) || isNuova4mEval);
  const isPalmucciScoped =
    !isGlobalReader && !isNuova4mScoped && (isPalmucciOnlyProfile(userProfile) || isPalmucciEval);
  const isCompanyOnlyNoOwn =
    userProfile.role === 'direttore_amministrativo_nuova4m' ||
    userProfile.role === 'back_office_nuova4m' ||
    userProfile.role === 'back_office_palmucci' ||
    isPalmucciEval ||
    isNuova4mEval;

  const actor = resolveActor(userProfile);

  if (isGlobalReader) {
    const globalBuckets = new Map<string, FinancingApplicationDoc[]>();
    const emitGlobal = () => {
      const dedup = new Map<string, FinancingApplicationDoc>();
      globalBuckets.forEach((list) => {
        list.forEach((item) => dedup.set(item.id, item));
      });
      const items = Array.from(dedup.values())
        .filter((item) => item.status !== 'BOZZA' || item.sellerUid === actor.uid)
        .sort((a, b) => appTimestampMs(b) - appTimestampMs(a));
      onUpdate(items);
    };
    const globalUnsubs: Unsubscribe[] = [];
    const qNonDrafts = query(colRef, where('status', 'in', NON_DRAFT_STATUSES));
    globalUnsubs.push(
      onSnapshot(
        qNonDrafts,
        (snap) => {
          globalBuckets.set(
            'all_submitted',
            snap.docs.map((d) => d.data() as FinancingApplicationDoc)
          );
          emitGlobal();
        },
        (err) => onError?.(err)
      )
    );
    if (actor.uid) {
      const qOwnGlobal = query(colRef, where('sellerUid', '==', actor.uid));
      globalUnsubs.push(
        onSnapshot(
          qOwnGlobal,
          (snap) => {
            globalBuckets.set(
              'own_global',
              snap.docs.map((d) => d.data() as FinancingApplicationDoc)
            );
            emitGlobal();
          },
          (err) => onError?.(err)
        )
      );
    }
    return () => {
      globalUnsubs.forEach((fn) => fn());
    };
  }

  const isPureNuovoManager =
    !isPalmucciEval &&
    !isNuova4mEval &&
    (isRespNuovoPalmucciRole(userProfile.role) || isRespNuovoNuova4mRole(userProfile.role));
  const isPureUsatoManager =
    !isPalmucciEval &&
    !isNuova4mEval &&
    (isRespUsatoPalmucciRole(userProfile.role) || isRespUsatoNuova4mRole(userProfile.role));

  const buckets = new Map<string, FinancingApplicationDoc[]>();
  const emitMerged = () => {
    const dedup = new Map<string, FinancingApplicationDoc>();
    buckets.forEach((list) => {
      list.forEach((item) => dedup.set(item.id, item));
    });
    const merged = Array.from(dedup.values())
      .filter((item) => {
        if (isNuova4mScoped && item.company !== 'NUOVA 4M SRL') return false;
        if (isPalmucciScoped && item.company === 'NUOVA 4M SRL') return false;
        const isOwn = item.sellerUid === actor.uid;
        if (item.status === 'BOZZA' && !isOwn) return false;
        if (isOwn) return true;
        const isUsedVehicle = (item.payload?.veicoloTipo || '').toUpperCase().includes('USAT');
        if (isPureNuovoManager && isUsedVehicle) return false;
        if (isPureUsatoManager && !isUsedVehicle) return false;
        return true;
      })
      .sort((a, b) => appTimestampMs(b) - appTimestampMs(a));
    onUpdate(merged);
  };

  const unsubs: Unsubscribe[] = [];

  if (!isCompanyOnlyNoOwn) {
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
  }

  if (isPalmucciScoped) {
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

  if (isNuova4mScoped) {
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

export function subscribeFinancingApplicationTimeline(
  applicationId: string,
  onUpdate: (events: FinancingTimelineEventDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const timelineCol = collection(db, FINANCING_APPS_COLLECTION, applicationId, 'timeline');
  return onSnapshot(
    timelineCol,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as FinancingTimelineEventDoc)
        .sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
      onUpdate(items);
    },
    (err) => onError?.(err)
  );
}

/**
 * Merges real Firestore timeline events with synthesized legacy milestones for practices created
 * before the timeline subcollection was introduced, sorted newest-first.
 */
export function buildDisplayTimelineEvents(
  application: FinancingApplicationDoc,
  rawEvents: FinancingTimelineEventDoc[]
): FinancingTimelineEventDoc[] {
  const combined: FinancingTimelineEventDoc[] = [...rawEvents];
  const hasCreated = combined.some((e) => e.stepCode === 'PRATICA_CREATA');
  const hasSubmitted = combined.some((e) => e.stepCode === 'INVIATA_VALUTAZIONE');
  const hasAnyEvaluatorEvent = combined.some(
    (e) => e.stepCode !== 'PRATICA_CREATA' && e.stepCode !== 'INVIATA_VALUTAZIONE'
  );

  if (!hasCreated && application.createdAt) {
    combined.push({
      id: `legacy_created_${application.id}`,
      applicationId: application.id,
      stepCode: 'PRATICA_CREATA',
      stepLabel: 'Pratica creata dal venditore',
      previousStatus: '',
      newStatus: 'BOZZA',
      comment: '',
      actorUid: application.sellerUid,
      actorName: application.sellerName,
      actorEmail: application.sellerEmail || '',
      emailRecipient: '',
      emailDeliveryMode: 'NONE',
      createdAt: application.createdAt,
    });
  }

  if (!hasSubmitted && application.submittedAt) {
    combined.push({
      id: `legacy_submitted_${application.id}`,
      applicationId: application.id,
      stepCode: 'INVIATA_VALUTAZIONE',
      stepLabel: 'Inviata a Ufficio Finanziamenti (Da Lavorare)',
      previousStatus: 'BOZZA',
      newStatus: 'IN_VALUTAZIONE',
      comment: '',
      actorUid: application.sellerUid,
      actorName: application.sellerName,
      actorEmail: application.sellerEmail || '',
      emailRecipient: '',
      emailDeliveryMode: 'NONE',
      createdAt: application.submittedAt,
    });
  }

  if (!hasAnyEvaluatorEvent && application.evaluatedAt) {
    const effectiveStatus = getEffectiveFinancingStatus(application);
    combined.push({
      id: `legacy_evaluated_${application.id}`,
      applicationId: application.id,
      stepCode:
        effectiveStatus === 'LIQUIDATA'
          ? 'LIQUIDATA'
          : effectiveStatus === 'APPROVATA'
            ? 'APPROVATA_DELIBERATA'
            : effectiveStatus === 'RESPINTA'
              ? 'RESPINTA'
              : effectiveStatus === 'ANNULLATA'
                ? 'ANNULLATA'
                : effectiveStatus === 'INTEGRAZIONE_RICHIESTA'
                  ? 'INTEGRAZIONE_DOCUMENTI'
                  : 'IN_ISTRUTTORIA_FINANZIARIA',
      stepLabel: FINANCING_STATUS_META[effectiveStatus]?.label || effectiveStatus,
      previousStatus: 'IN_VALUTAZIONE',
      newStatus: effectiveStatus,
      comment: application.evaluatorNotes || '',
      numeroContrattoFinanziamento: application.numeroContrattoFinanziamento || '',
      actorUid: application.evaluatedByUid || '',
      actorName: application.evaluatedByName || 'Reparto Finanziamenti',
      actorEmail: application.evaluatedByEmail || '',
      emailRecipient: '',
      emailDeliveryMode: 'NONE',
      createdAt: application.evaluatedAt,
    });
  }

  return combined.sort((a, b) => timestampToMillis(b.createdAt) - timestampToMillis(a.createdAt));
}

/**
 * Saves a new financing practice (BOZZA) or updates an existing editable one (BOZZA).
 */
export async function saveFinancingApplicationDraft(
  existingApp: FinancingApplicationDoc | null,
  data: FinancingIstruttoriaData,
  userProfile: UserProfileDoc
): Promise<FinancingApplicationDoc> {
  const meta = buildSummaryMetadata(data);
  const actor = resolveActor(userProfile);

  if (!existingApp) {
    const id = generateId('fin');
    const eventId = generateId('ftim');
    const protocollo = generateProtocollo();
    const initialDocCounts: FinancingDocumentCounts = {
      DOCUMENTI_ANAGRAFICI: 0,
      DOCUMENTI_DI_REDDITO: 0,
      SECCI: 0,
      PRIVACY: 0,
      ALTRI_DOCUMENTI: 0,
    };
    const newRecord: FinancingApplicationDoc = {
      id,
      protocollo,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      status: 'BOZZA',
      ...meta,
      sellerUid: actor.uid,
      sellerName: actor.name,
      sellerEmail: actor.email,
      numeroContrattoFinanziamento: '',
      docCounts: initialDocCounts,
      totalDocsCount: 0,
      submittedAt: null,
      evaluatedAt: null,
      evaluatedByUid: null,
      evaluatedByName: null,
      evaluatedByEmail: null,
      evaluatorNotes: '',
      lastStepCode: 'PRATICA_CREATA',
      lastStepLabel: 'Pratica salvata in bozza',
      lastStepAt: serverTimestamp(),
      lastStepComment: '',
    };

    const initialEvent: FinancingTimelineEventDoc = {
      id: eventId,
      applicationId: id,
      stepCode: 'PRATICA_CREATA',
      stepLabel: 'Pratica salvata in bozza',
      previousStatus: '',
      newStatus: 'BOZZA',
      comment: '',
      numeroContrattoFinanziamento: '',
      actorUid: actor.uid,
      actorName: actor.name,
      actorEmail: actor.email,
      emailRecipient: '',
      emailDeliveryMode: 'NONE',
      createdAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    batch.set(doc(db, FINANCING_APPS_COLLECTION, id), newRecord);
    batch.set(doc(db, FINANCING_APPS_COLLECTION, id, 'timeline', eventId), initialEvent);
    await batch.commit();

    return {
      ...newRecord,
      createdAt: new Date(),
      updatedAt: new Date(),
      lastStepAt: new Date(),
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

  const sellerEmail = (existingApp.sellerEmail || actor.email).trim().toLowerCase().slice(0, 254);

  await updateDoc(appRef, {
    ...meta,
    sellerEmail,
    docCounts: currentCounts,
    totalDocsCount,
    updatedAt: serverTimestamp(),
  });

  return {
    ...existingApp,
    ...meta,
    sellerEmail,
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

  let gcsPath = '';
  let dataUrl = '';
  let sizeBytes = prepared.blob.size;
  let mimeType: FinancingApplicationDocumentDoc['mimeType'] =
    prepared.mimeType as FinancingApplicationDocumentDoc['mimeType'];

  try {
    const uploaded = await uploadBlobToGcs({
      folder: 'financing',
      entityId: application.id,
      docId,
      blob: prepared.blob,
      fileName: safeFileName,
      mimeType: prepared.mimeType,
    });
    gcsPath = uploaded.gcsPath;
    sizeBytes = uploaded.sizeBytes;
    mimeType = uploaded.mimeType;
  } catch (gcsErr) {
    const isClientValidationErr =
      gcsErr instanceof GcsUploadHttpError && gcsErr.status >= 400 && gcsErr.status < 500;
    if (isClientValidationErr) {
      throw gcsErr;
    }
    const fallbackUrl = await blobToDataUrl(prepared.blob, prepared.mimeType);
    if (fallbackUrl.length <= MAX_FINANCING_FALLBACK_DATA_URL_LEN) {
      gcsPath = '';
      dataUrl = fallbackUrl;
      sizeBytes = Math.round(prepared.blob.size);
    } else {
      throw new Error(
        'Google Cloud Storage non è al momento disponibile (credenziali GCS da aggiornare) e questo file supera i 600 KB per il salvataggio diretto. Comprimi il file sotto i 600 KB oppure aggiorna le credenziali GCS.'
      );
    }
  }

  const actor = resolveActor(userProfile);
  const docRecord: FinancingApplicationDocumentDoc = {
    id: docId,
    applicationId: application.id,
    category,
    fileName: safeFileName,
    mimeType,
    sizeBytes,
    gcsPath,
    dataUrl,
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
    if (gcsPath) {
      await deleteGcsFile(gcsPath);
    }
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
  currentDocsCount: FinancingDocumentCounts,
  userProfile?: UserProfileDoc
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
  const actor = userProfile
    ? resolveActor(userProfile)
    : {
        uid: (auth.currentUser?.uid || application.sellerUid).trim(),
        name: (auth.currentUser?.displayName || application.sellerName || 'Venditore').trim().slice(0, 120),
        email: (auth.currentUser?.email || application.sellerEmail || 'utente@palmucci.it')
          .trim()
          .toLowerCase()
          .slice(0, 254),
      };
  const sellerEmail = (application.sellerEmail || actor.email).trim().toLowerCase().slice(0, 254);
  const stepLabel =
    application.status === 'IN_VALUTAZIONE'
      ? 'Modifiche salvate e reinviata a Ufficio Finanziamenti'
      : 'Inviata a Ufficio Finanziamenti (Da Lavorare)';
  const eventId = generateId('ftim');

  const timelineEvent: FinancingTimelineEventDoc = {
    id: eventId,
    applicationId: application.id,
    stepCode: 'INVIATA_VALUTAZIONE',
    stepLabel,
    previousStatus: application.status,
    newStatus: 'IN_VALUTAZIONE',
    comment: '',
    numeroContrattoFinanziamento: application.numeroContrattoFinanziamento || '',
    actorUid: actor.uid,
    actorName: actor.name,
    actorEmail: actor.email,
    emailRecipient: '',
    emailDeliveryMode: 'NONE',
    createdAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.update(appRef, {
    ...meta,
    sellerEmail,
    status: 'IN_VALUTAZIONE',
    docCounts: safeCounts,
    totalDocsCount,
    submittedAt: serverTimestamp(),
    lastStepCode: 'INVIATA_VALUTAZIONE',
    lastStepLabel: stepLabel,
    lastStepAt: serverTimestamp(),
    lastStepComment: '',
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, FINANCING_APPS_COLLECTION, application.id, 'timeline', eventId), timelineEvent);
  await batch.commit();

  return {
    ...application,
    ...meta,
    sellerEmail,
    status: 'IN_VALUTAZIONE',
    docCounts: safeCounts,
    totalDocsCount,
    submittedAt: new Date(),
    lastStepCode: 'INVIATA_VALUTAZIONE',
    lastStepLabel: stepLabel,
    lastStepAt: new Date(),
    lastStepComment: '',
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

export interface UpdateFinancingStepInput {
  stepCode: FinancingStepCode;
  comment: string;
  numeroContrattoFinanziamento?: string;
  notifyBackOffice?: boolean;
}

export interface UpdateFinancingStepResult {
  updatedApplication: FinancingApplicationDoc;
  timelineEvent: FinancingTimelineEventDoc;
  communication: FinancingCommunicationDoc;
  summaryMessage: string;
}

export function formatStepDateTimeIt(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

/**
 * Updates a financing practice's step, status, contract number (Back Office only), and comment,
 * atomically writes the immutable timeline event AND creates the automatic in-app communication
 * in Comunicazione Finanziamenti addressed to the seller (and optionally to the company's Back Office referents).
 */
export async function updateFinancingApplicationStep(
  application: FinancingApplicationDoc,
  input: UpdateFinancingStepInput,
  userProfile: UserProfileDoc
): Promise<UpdateFinancingStepResult> {
  if (!canUserEvaluateFinancingApplication(userProfile, application.company)) {
    throw new Error(
      'Non sei abilitato ad aggiornare gli step o il numero contratto per le pratiche di questa società.'
    );
  }
  if (application.status === 'BOZZA') {
    throw new Error(
      'La pratica è ancora in bozza presso il venditore e deve prima essere inviata per valutazione.'
    );
  }

  const stepDef = getFinancingWorkflowStepDefinition(input.stepCode);
  if (!stepDef) {
    throw new Error('Step di avanzamento non riconosciuto.');
  }

  const trimmedComment = (input.comment || '').trim().slice(0, 1500);
  if (stepDef.requireComment && !trimmedComment) {
    throw new Error(`Inserisci un commento operativo per lo step "${stepDef.label}".`);
  }

  const nextStatus: FinancingApplicationStatus =
    stepDef.targetStatus === 'KEEP_CURRENT' ? application.status : stepDef.targetStatus;

  const nextContractNum =
    input.numeroContrattoFinanziamento !== undefined
      ? input.numeroContrattoFinanziamento.trim().toUpperCase().slice(0, 80)
      : (application.numeroContrattoFinanziamento || '').trim();

  const notifyBackOffice = Boolean(input.notifyBackOffice);
  const boTarget = getBackOfficeTargetForCompany(application.company);
  const backOfficeTargetCompany: '' | 'PALMUCCI' | 'NUOVA_4M' = notifyBackOffice
    ? boTarget.code
    : '';

  const actor = resolveActor(userProfile);
  const eventId = generateId('ftim');
  const commId = generateId('fcom');
  const nowDate = new Date();
  const appRef = doc(db, FINANCING_APPS_COLLECTION, application.id);

  const recipientSummary = (
    notifyBackOffice
      ? `${application.sellerName} + ${boTarget.shortLabel}`
      : application.sellerName
  ).slice(0, 254);

  const timelineEvent: FinancingTimelineEventDoc = {
    id: eventId,
    applicationId: application.id,
    stepCode: stepDef.code,
    stepLabel: stepDef.label,
    previousStatus: application.status,
    newStatus: nextStatus,
    comment: trimmedComment,
    numeroContrattoFinanziamento: nextContractNum,
    actorUid: actor.uid,
    actorName: actor.name,
    actorEmail: actor.email,
    emailRecipient: recipientSummary,
    emailDeliveryMode: 'NONE',
    createdAt: serverTimestamp(),
  };

  const communicationDoc: FinancingCommunicationDoc = {
    id: commId,
    applicationId: application.id,
    protocollo: application.protocollo,
    company: application.company,
    societa: application.societa,
    clienteLabel: application.clienteLabel,
    veicoloLabel: application.veicoloLabel,
    societaFinanziaria: application.societaFinanziaria || '',
    numeroContrattoFinanziamento: nextContractNum,
    stepCode: stepDef.code,
    stepLabel: stepDef.label,
    previousStatus: application.status,
    newStatus: nextStatus,
    comment: trimmedComment,
    sellerUid: application.sellerUid,
    sellerName: application.sellerName,
    sellerEmail: (application.sellerEmail || '').trim().toLowerCase().slice(0, 254),
    notifyBackOffice,
    backOfficeTargetCompany,
    senderUid: actor.uid,
    senderName: actor.name,
    senderEmail: actor.email,
    status: 'NON_LETTA',
    readBySellerAt: null,
    readByBackOfficeAt: null,
    readByBackOfficeName: '',
    sellerReply: '',
    sellerRepliedAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const parentUpdate: Record<string, unknown> = {
    status: nextStatus,
    evaluatedAt: serverTimestamp(),
    evaluatedByUid: actor.uid,
    evaluatedByName: actor.name,
    evaluatedByEmail: actor.email,
    evaluatorNotes: trimmedComment || application.evaluatorNotes || '',
    numeroContrattoFinanziamento: nextContractNum,
    lastStepCode: stepDef.code,
    lastStepLabel: stepDef.label,
    lastStepAt: serverTimestamp(),
    lastStepComment: trimmedComment,
    updatedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.update(appRef, parentUpdate);
  batch.set(doc(db, FINANCING_APPS_COLLECTION, application.id, 'timeline', eventId), timelineEvent);
  batch.set(doc(db, FINANCING_COMMS_COLLECTION, commId), communicationDoc);
  await batch.commit();

  const updatedApplication: FinancingApplicationDoc = {
    ...application,
    status: nextStatus,
    evaluatedAt: nowDate,
    evaluatedByUid: actor.uid,
    evaluatedByName: actor.name,
    evaluatedByEmail: actor.email,
    evaluatorNotes: trimmedComment || application.evaluatorNotes || '',
    numeroContrattoFinanziamento: nextContractNum,
    lastStepCode: stepDef.code,
    lastStepLabel: stepDef.label,
    lastStepAt: nowDate,
    lastStepComment: trimmedComment,
    updatedAt: nowDate,
  };

  const summaryMessage = notifyBackOffice
    ? `Comunicazione inviata automaticamente al venditore ${application.sellerName} e ai ${boTarget.label}.`
    : `Comunicazione inviata automaticamente al venditore ${application.sellerName} nella sezione Comunicazione Finanziamenti.`;

  return {
    updatedApplication,
    timelineEvent: {
      ...timelineEvent,
      createdAt: nowDate,
    },
    communication: {
      ...communicationDoc,
      createdAt: nowDate,
      updatedAt: nowDate,
    },
    summaryMessage,
  };
}

// ============================================================================
// Comunicazione Finanziamenti (In-App Real-Time Feed & Actions)
// ============================================================================

function commTimestampMs(item: FinancingCommunicationDoc): number {
  return timestampToMillis(item.createdAt) || timestampToMillis(item.updatedAt) || 0;
}

export function subscribeFinancingCommunications(
  userProfile: UserProfileDoc,
  onUpdate: (items: FinancingCommunicationDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colRef = collection(db, FINANCING_COMMS_COLLECTION);
  const isPalmucciEval =
    !isNuova4mOnlyProfile(userProfile) &&
    (isFinancingPalmucciEvaluatorEmail(userProfile.email) ||
      userProfile.role === 'back_office_palmucci');
  const isNuova4mEval =
    isFinancingNuova4mEvaluatorEmail(userProfile.email) ||
    userProfile.role === 'back_office_nuova4m';
  const isGlobalReader =
    isGlobalCrossCompanyProfile(userProfile) && !isPalmucciEval && !isNuova4mEval;
  const isNuova4mScoped = !isGlobalReader && (isNuova4mOnlyProfile(userProfile) || isNuova4mEval);
  const isPalmucciScoped =
    !isGlobalReader && !isNuova4mScoped && (isPalmucciOnlyProfile(userProfile) || isPalmucciEval);
  const isCompanyOnlyNoOwn =
    userProfile.role === 'direttore_amministrativo_nuova4m' ||
    userProfile.role === 'back_office_nuova4m' ||
    userProfile.role === 'back_office_palmucci' ||
    isPalmucciEval ||
    isNuova4mEval;

  if (isGlobalReader) {
    const q = query(colRef, where('status', 'in', ALL_COMM_STATUSES));
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => d.data() as FinancingCommunicationDoc)
          .sort((a, b) => commTimestampMs(b) - commTimestampMs(a));
        onUpdate(items);
      },
      (err) => onError?.(err)
    );
  }

  const actor = resolveActor(userProfile);
  const buckets = new Map<string, FinancingCommunicationDoc[]>();
  const emitMerged = () => {
    const dedup = new Map<string, FinancingCommunicationDoc>();
    buckets.forEach((list) => {
      list.forEach((item) => dedup.set(item.id, item));
    });
    const merged = Array.from(dedup.values())
      .filter((item) => {
        if (isNuova4mScoped && item.company !== 'NUOVA 4M SRL') return false;
        if (isPalmucciScoped && item.company === 'NUOVA 4M SRL') return false;
        return true;
      })
      .sort((a, b) => commTimestampMs(b) - commTimestampMs(a));
    onUpdate(merged);
  };

  const unsubs: Unsubscribe[] = [];

  if (!isCompanyOnlyNoOwn) {
    const qSeller = query(colRef, where('sellerUid', '==', actor.uid));
    unsubs.push(
      onSnapshot(
        qSeller,
        (snap) => {
          buckets.set(
            'seller',
            snap.docs.map((d) => d.data() as FinancingCommunicationDoc)
          );
          emitMerged();
        },
        (err) => onError?.(err)
      )
    );
  }

  if (isPalmucciScoped) {
    const qPalmucci = query(colRef, where('company', 'in', ['PALMUCCI SPA', 'PALMUCCI SRL']));
    unsubs.push(
      onSnapshot(
        qPalmucci,
        (snap) => {
          buckets.set(
            'palmucci',
            snap.docs.map((d) => d.data() as FinancingCommunicationDoc)
          );
          emitMerged();
        },
        (err) => onError?.(err)
      )
    );
  }

  if (isNuova4mScoped) {
    const qNuova4m = query(colRef, where('company', '==', 'NUOVA 4M SRL'));
    unsubs.push(
      onSnapshot(
        qNuova4m,
        (snap) => {
          buckets.set(
            'nuova4m',
            snap.docs.map((d) => d.data() as FinancingCommunicationDoc)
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

export async function createManualFinancingCommunication(
  application: FinancingApplicationDoc,
  comment: string,
  notifyBackOffice: boolean,
  userProfile: UserProfileDoc
): Promise<FinancingCommunicationDoc> {
  if (!canUserEvaluateFinancingApplication(userProfile, application.company)) {
    throw new Error(
      'Non sei abilitato a inviare comunicazioni per le pratiche di questa società.'
    );
  }
  const trimmed = comment.trim().slice(0, 1500);
  if (!trimmed) {
    throw new Error('Inserisci il testo della comunicazione prima di inviare.');
  }

  const actor = resolveActor(userProfile);
  const commId = generateId('fcom');
  const boTarget = getBackOfficeTargetForCompany(application.company);
  const record: FinancingCommunicationDoc = {
    id: commId,
    applicationId: application.id,
    protocollo: application.protocollo,
    company: application.company,
    societa: application.societa,
    clienteLabel: application.clienteLabel,
    veicoloLabel: application.veicoloLabel,
    societaFinanziaria: application.societaFinanziaria || '',
    numeroContrattoFinanziamento: (application.numeroContrattoFinanziamento || '').trim(),
    stepCode: 'COMUNICAZIONE_MANUALE',
    stepLabel: 'Comunicazione Operativa Finanziamento',
    previousStatus: application.status,
    newStatus: application.status,
    comment: trimmed,
    sellerUid: application.sellerUid,
    sellerName: application.sellerName,
    sellerEmail: (application.sellerEmail || '').trim().toLowerCase().slice(0, 254),
    notifyBackOffice,
    backOfficeTargetCompany: notifyBackOffice ? boTarget.code : '',
    senderUid: actor.uid,
    senderName: actor.name,
    senderEmail: actor.email,
    status: 'NON_LETTA',
    readBySellerAt: null,
    readByBackOfficeAt: null,
    readByBackOfficeName: '',
    sellerReply: '',
    sellerRepliedAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  await setDoc(doc(db, FINANCING_COMMS_COLLECTION, commId), record);
  return {
    ...record,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export async function markFinancingCommunicationReadBySeller(
  comm: FinancingCommunicationDoc,
  userProfile: UserProfileDoc
): Promise<void> {
  const actor = resolveActor(userProfile);
  if (comm.sellerUid !== actor.uid) return;
  await updateDoc(doc(db, FINANCING_COMMS_COLLECTION, comm.id), {
    status: comm.status === 'RISPOSTO' ? 'RISPOSTO' : 'LETTA',
    readBySellerAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function replyToFinancingCommunicationAsSeller(
  comm: FinancingCommunicationDoc,
  replyText: string,
  userProfile: UserProfileDoc
): Promise<void> {
  const actor = resolveActor(userProfile);
  if (comm.sellerUid !== actor.uid) {
    throw new Error('Solo il venditore titolare della pratica può rispondere a questa comunicazione.');
  }
  const cleanReply = replyText.trim().slice(0, 1000);
  if (!cleanReply) {
    throw new Error('Scrivi una risposta prima di inviare.');
  }
  await updateDoc(doc(db, FINANCING_COMMS_COLLECTION, comm.id), {
    status: 'RISPOSTO',
    readBySellerAt: comm.readBySellerAt || serverTimestamp(),
    sellerReply: cleanReply,
    sellerRepliedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
}

export async function markFinancingCommunicationReadByBackOffice(
  comm: FinancingCommunicationDoc,
  userProfile: UserProfileDoc
): Promise<void> {
  if (!canUserEvaluateFinancingApplication(userProfile, comm.company)) return;
  const actor = resolveActor(userProfile);
  await updateDoc(doc(db, FINANCING_COMMS_COLLECTION, comm.id), {
    readByBackOfficeAt: serverTimestamp(),
    readByBackOfficeName: actor.name,
    updatedAt: serverTimestamp(),
  });
}

export async function deleteFinancingCommunicationAdmin(commId: string): Promise<void> {
  await deleteDoc(doc(db, FINANCING_COMMS_COLLECTION, commId));
}

/**
 * Legacy-compatible evaluator update wrapper.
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
 * Restricted to authorized company financing evaluators / Back Office referents and Bootstrapped Admin.
 */
export async function reopenFinancingApplication(
  application: FinancingApplicationDoc,
  userProfile: UserProfileDoc
): Promise<void> {
  if (!canUserReopenFinancingApplication(userProfile, application)) {
    throw new Error(
      'Solo i referenti Finanziamenti / Back Office della società o l’amministratore possono riaprire un’istruttoria bloccata.'
    );
  }
  const actor = resolveActor(userProfile);
  const appRef = doc(db, FINANCING_APPS_COLLECTION, application.id);
  const eventId = generateId('ftim');
  const note = `Istruttoria riaperta per modifica da ${actor.name}`.slice(0, 1500);

  const timelineEvent: FinancingTimelineEventDoc = {
    id: eventId,
    applicationId: application.id,
    stepCode: 'RIAPERTA',
    stepLabel: 'Pratica riaperta per modifica',
    previousStatus: application.status,
    newStatus: 'IN_VALUTAZIONE',
    comment: note,
    numeroContrattoFinanziamento: application.numeroContrattoFinanziamento || '',
    actorUid: actor.uid,
    actorName: actor.name,
    actorEmail: actor.email,
    emailRecipient: '',
    emailDeliveryMode: 'NONE',
    createdAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.update(appRef, {
    status: 'IN_VALUTAZIONE',
    evaluatedAt: serverTimestamp(),
    evaluatedByUid: actor.uid,
    evaluatedByName: actor.name,
    evaluatedByEmail: actor.email,
    evaluatorNotes: note,
    lastStepCode: 'RIAPERTA',
    lastStepLabel: 'Pratica riaperta per modifica',
    lastStepAt: serverTimestamp(),
    lastStepComment: note,
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, FINANCING_APPS_COLLECTION, application.id, 'timeline', eventId), timelineEvent);
  await batch.commit();
}

/**
 * Deletes a practice and all its subcollection documents (documents + timeline) cleanly, removing GCS objects as well.
 */
export async function deleteFinancingApplication(applicationId: string): Promise<void> {
  const docsCol = collection(db, FINANCING_APPS_COLLECTION, applicationId, 'documents');
  const timelineCol = collection(db, FINANCING_APPS_COLLECTION, applicationId, 'timeline');
  const [docsSnap, timelineSnap] = await Promise.all([getDocs(docsCol), getDocs(timelineCol)]);
  const gcsPaths: string[] = [];

  if (!docsSnap.empty || !timelineSnap.empty) {
    const batch = writeBatch(db);
    docsSnap.docs.forEach((d) => {
      const data = d.data() as Partial<FinancingApplicationDocumentDoc>;
      if (typeof data.gcsPath === 'string' && data.gcsPath.trim()) {
        gcsPaths.push(data.gcsPath.trim());
      }
      batch.delete(d.ref);
    });
    timelineSnap.docs.forEach((d) => {
      batch.delete(d.ref);
    });
    await batch.commit();
  }
  await deleteDoc(doc(db, FINANCING_APPS_COLLECTION, applicationId));
  if (gcsPaths.length > 0) {
    await Promise.allSettled(gcsPaths.map((p) => deleteGcsFile(p)));
  }
}
