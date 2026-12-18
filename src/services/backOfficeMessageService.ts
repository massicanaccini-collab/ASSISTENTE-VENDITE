import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  canBackOfficeRoleHandleCompany,
  isAnyBackOfficeRole,
  SUITE_ROLE_META,
} from '../constants/packages';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { isBootstrappedAdminEmail } from './firestoreService';
import { companyToSocieta, formatRiepilogoTimestamp } from './riepilogoScontiService';
import type {
  BackOfficeMessageCategory,
  BackOfficeMessageDepartment,
  BackOfficeMessageDoc,
  BackOfficeMessageDraft,
  BackOfficeMessagePriority,
  BackOfficeMessageStatus,
  TradeInCompany,
  UserProfileDoc,
} from '../types';

const MESSAGES_COLLECTION = 'backoffice_messages';

const ALL_MESSAGE_STATUSES: BackOfficeMessageStatus[] = [
  'APERTO',
  'LETTO',
  'RISPOSTO',
  'RISOLTO',
];

export const BACKOFFICE_MESSAGE_DEPARTMENT_LABELS: Record<BackOfficeMessageDepartment, string> = {
  NUOVO_KM0: 'Nuovo / Km Zero',
  USATO: 'Usato',
  GENERALE: 'Generale / Altro',
};

export const BACKOFFICE_MESSAGE_CATEGORY_LABELS: Record<BackOfficeMessageCategory, string> = {
  DOCUMENTAZIONE_MANCANTE: 'Documentazione Mancante',
  CORREZIONE_CONTRATTO: 'Correzione Contratto',
  RIEPILOGO_SCONTI: 'Riepilogo Sconti',
  FINANZIAMENTO: 'Finanziamento / Istruttoria',
  PERMUTA_VOLTURA: 'Permuta / Voltura',
  GENERICO: 'Comunicazione Generica',
};

export const BACKOFFICE_MESSAGE_STATUS_LABELS: Record<BackOfficeMessageStatus, string> = {
  APERTO: 'Da Leggere',
  LETTO: 'Letto dal Venditore',
  RISPOSTO: 'Risposto dal Venditore',
  RISOLTO: 'Risolto / Chiuso',
};

export function canUserManageBackOfficeMessages(
  userProfile?: Pick<UserProfileDoc, 'role' | 'email' | 'active'> | null
): boolean {
  if (!userProfile || !userProfile.active) return false;
  if (isBootstrappedAdminEmail(userProfile.email)) return true;
  if (
    userProfile.role === 'titolare' ||
    userProfile.role === 'direttore_amministrativo' ||
    userProfile.role === 'direttore_amministrativo_nuova4m' ||
    userProfile.role === 'referente_bdc' ||
    userProfile.role === 'addetto_ritiro_permute'
  ) {
    return false;
  }
  return userProfile.role === 'admin' || isAnyBackOfficeRole(userProfile.role);
}

export function canUserManageBackOfficeMessageForCompany(
  userProfile: Pick<UserProfileDoc, 'role' | 'email' | 'active'>,
  company: TradeInCompany
): boolean {
  if (!userProfile.active) return false;
  if (isBootstrappedAdminEmail(userProfile.email)) return true;
  if (
    userProfile.role === 'titolare' ||
    userProfile.role === 'direttore_amministrativo' ||
    userProfile.role === 'direttore_amministrativo_nuova4m' ||
    userProfile.role === 'referente_bdc' ||
    userProfile.role === 'addetto_ritiro_permute'
  ) {
    return false;
  }
  if (userProfile.role === 'admin') return true;
  return canBackOfficeRoleHandleCompany(userProfile.role, company);
}

export function getAllowedMessageCompanies(
  userProfile: Pick<UserProfileDoc, 'role' | 'email'>
): TradeInCompany[] {
  if (isBootstrappedAdminEmail(userProfile.email)) {
    return ['PALMUCCI SPA', 'NUOVA 4M SRL', 'PALMUCCI SRL'];
  }
  if (
    userProfile.role === 'titolare' ||
    userProfile.role === 'direttore_amministrativo' ||
    userProfile.role === 'direttore_amministrativo_nuova4m' ||
    userProfile.role === 'referente_bdc' ||
    userProfile.role === 'addetto_ritiro_permute'
  ) {
    return [];
  }
  if (userProfile.role === 'admin' || userProfile.role === 'back_office') {
    return ['PALMUCCI SPA', 'NUOVA 4M SRL', 'PALMUCCI SRL'];
  }
  if (userProfile.role === 'back_office_nuova4m') {
    return ['NUOVA 4M SRL'];
  }
  if (userProfile.role === 'back_office_palmucci') {
    return ['PALMUCCI SPA', 'PALMUCCI SRL'];
  }
  return [];
}

function generateRandomAlnum(length: number): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

function generateBackOfficeMessageId(): string {
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0'),
  ].join('');
  return `bom_${stamp}_${generateRandomAlnum(6)}`;
}

function toEpochMs(value: unknown): number {
  if (!value) return 0;
  if (value instanceof Timestamp) return value.toMillis();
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

export function formatBackOfficeMessageTime(value: unknown): string {
  return formatRiepilogoTimestamp(value);
}

export function subscribeBackOfficeMessages(
  userProfile: UserProfileDoc,
  onUpdate: (items: BackOfficeMessageDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colRef = collection(db, MESSAGES_COLLECTION);
  const isTitolare = userProfile.role === 'titolare' && !isBootstrappedAdminEmail(userProfile.email);
  const isDirettoreAmministrativo =
    userProfile.role === 'direttore_amministrativo' && !isBootstrappedAdminEmail(userProfile.email);
  const isDirAmmNuova4m =
    userProfile.role === 'direttore_amministrativo_nuova4m' &&
    !isBootstrappedAdminEmail(userProfile.email);
  const isGlobalManager =
    !isTitolare &&
    !isDirAmmNuova4m &&
    (isBootstrappedAdminEmail(userProfile.email) ||
      userProfile.role === 'admin' ||
      userProfile.role === 'back_office' ||
      isDirettoreAmministrativo);
  const isBoPalmucci = !isTitolare && userProfile.role === 'back_office_palmucci';
  const isBoNuova4m = !isTitolare && userProfile.role === 'back_office_nuova4m';
  const isBackOfficeManager = isGlobalManager || isBoPalmucci || isBoNuova4m || isDirAmmNuova4m;

  const queriesToWatch = isDirAmmNuova4m
    ? [query(colRef, where('company', '==', 'NUOVA 4M SRL'))]
    : isGlobalManager
      ? [query(colRef, where('status', 'in', ALL_MESSAGE_STATUSES))]
      : isBoPalmucci
        ? [
            query(colRef, where('company', 'in', ['PALMUCCI SPA', 'PALMUCCI SRL'])),
            query(colRef, where('recipientUid', '==', userProfile.uid)),
          ]
        : isBoNuova4m
          ? [
              query(colRef, where('company', '==', 'NUOVA 4M SRL')),
              query(colRef, where('recipientUid', '==', userProfile.uid)),
            ]
          : [query(colRef, where('recipientUid', '==', userProfile.uid))];

  const buckets: Array<Map<string, BackOfficeMessageDoc>> = queriesToWatch.map(() => new Map());

  const emitMerged = () => {
    const merged = new Map<string, BackOfficeMessageDoc>();
    buckets.forEach((bucket) => {
      bucket.forEach((item, id) => {
        if (isDirAmmNuova4m && item.company !== 'NUOVA 4M SRL') return;
        if (!isBackOfficeManager && item.recipientUid !== userProfile.uid) return;
        merged.set(id, item);
      });
    });
    const list = Array.from(merged.values()).sort(
      (a, b) => toEpochMs(b.updatedAt || b.createdAt) - toEpochMs(a.updatedAt || a.createdAt)
    );
    onUpdate(list);
  };

  const unsubs = queriesToWatch.map((q, index) =>
    onSnapshot(
      q,
      (snap) => {
        const nextMap = new Map<string, BackOfficeMessageDoc>();
        snap.docs.forEach((d) => {
          nextMap.set(d.id, d.data() as BackOfficeMessageDoc);
        });
        buckets[index] = nextMap;
        emitMerged();
      },
      (error) => {
        if (onError) {
          onError(error instanceof Error ? error : new Error(String(error)));
        }
        try {
          handleFirestoreError(error, OperationType.LIST, MESSAGES_COLLECTION);
        } catch {
          // Handled via onError callback
        }
      }
    )
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

export async function createBackOfficeMessage(
  draft: BackOfficeMessageDraft,
  userProfile: UserProfileDoc
): Promise<BackOfficeMessageDoc> {
  if (!canUserManageBackOfficeMessageForCompany(userProfile, draft.company)) {
    throw new Error(
      'Solo il personale di Back Office abilitato o l’Amministratore può inviare messaggi ai venditori.'
    );
  }
  const recipientUid = draft.recipientUid.trim();
  const recipientName = draft.recipientName.trim().slice(0, 120);
  if (!recipientUid || !recipientName) {
    throw new Error('Seleziona il venditore destinatario del messaggio.');
  }
  const oggetto = draft.oggetto.trim().slice(0, 160);
  const messaggio = draft.messaggio.trim().slice(0, 2000);
  if (oggetto.length < 1) {
    throw new Error('Inserisci un oggetto sintetico per il messaggio.');
  }
  if (messaggio.length < 1) {
    throw new Error('Inserisci il testo del messaggio da inviare al venditore.');
  }

  const id = generateBackOfficeMessageId();
  const senderUid = auth.currentUser?.uid || userProfile.uid;
  const senderName = (
    userProfile.displayName?.trim() ||
    userProfile.email?.trim() ||
    auth.currentUser?.email?.trim() ||
    'Back Office'
  ).slice(0, 120);
  const senderRoleLabel = (
    SUITE_ROLE_META[userProfile.role]?.label ||
    (userProfile.role === 'admin' ? 'Direzione / Amministratore' : 'Back Office')
  ).slice(0, 80);

  const record: Omit<BackOfficeMessageDoc, 'createdAt' | 'updatedAt'> = {
    id,
    status: 'APERTO',
    company: draft.company,
    societa: companyToSocieta(draft.company),
    reparto: draft.reparto,
    categoria: draft.categoria,
    priorita: draft.priorita,
    senderUid,
    senderName,
    senderRoleLabel,
    recipientUid,
    recipientName,
    clienteRiferimento: (draft.clienteRiferimento || '').trim().slice(0, 120),
    veicoloRiferimento: (draft.veicoloRiferimento || '').trim().slice(0, 140),
    praticaRiferimento: (draft.praticaRiferimento || '').trim().slice(0, 60),
    oggetto,
    messaggio,
    readAt: null,
    sellerReply: '',
    sellerRepliedAt: null,
    resolvedAt: null,
    resolvedByUid: null,
    resolvedByName: null,
    backOfficeFollowUp: '',
    backOfficeFollowUpAt: null,
  };

  const path = `${MESSAGES_COLLECTION}/${id}`;
  try {
    await setDoc(doc(db, MESSAGES_COLLECTION, id), {
      ...record,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      ...record,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markBackOfficeMessageRead(
  message: BackOfficeMessageDoc,
  userProfile: UserProfileDoc
): Promise<void> {
  if (message.recipientUid !== userProfile.uid) {
    throw new Error('Solo il venditore destinatario può segnare il messaggio come letto.');
  }
  if (message.status !== 'APERTO') return;
  const path = `${MESSAGES_COLLECTION}/${message.id}`;
  try {
    await updateDoc(doc(db, MESSAGES_COLLECTION, message.id), {
      status: 'LETTO',
      readAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function replyToBackOfficeMessage(
  message: BackOfficeMessageDoc,
  replyText: string,
  userProfile: UserProfileDoc
): Promise<void> {
  if (message.recipientUid !== userProfile.uid) {
    throw new Error('Solo il venditore destinatario può rispondere a questo messaggio.');
  }
  if (message.status === 'RISOLTO') {
    throw new Error('Questa segnalazione è già stata chiusa dal Back Office.');
  }
  const cleanReply = replyText.trim().slice(0, 1500);
  if (cleanReply.length < 1) {
    throw new Error('Inserisci un testo di risposta o conferma per il Back Office.');
  }

  const path = `${MESSAGES_COLLECTION}/${message.id}`;
  const payload: Record<string, unknown> = {
    status: 'RISPOSTO',
    sellerReply: cleanReply,
    sellerRepliedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (!message.readAt) {
    payload.readAt = serverTimestamp();
  }

  try {
    await updateDoc(doc(db, MESSAGES_COLLECTION, message.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateBackOfficeMessageAsManager(
  message: BackOfficeMessageDoc,
  updates: {
    status?: BackOfficeMessageStatus;
    priorita?: BackOfficeMessagePriority;
    backOfficeFollowUp?: string;
  },
  userProfile: UserProfileDoc
): Promise<void> {
  if (!canUserManageBackOfficeMessageForCompany(userProfile, message.company)) {
    throw new Error('Non sei autorizzato a gestire questa segnalazione.');
  }

  const nextStatus = updates.status ?? message.status;
  const nextPriority = updates.priorita ?? message.priorita;
  const actorUid = auth.currentUser?.uid || userProfile.uid;
  const actorName = (
    userProfile.displayName?.trim() ||
    userProfile.email?.trim() ||
    auth.currentUser?.email?.trim() ||
    'Back Office'
  ).slice(0, 120);

  const payload: Record<string, unknown> = {
    status: nextStatus,
    priorita: nextPriority,
    updatedAt: serverTimestamp(),
  };

  if (typeof updates.backOfficeFollowUp === 'string') {
    const cleanFollowUp = updates.backOfficeFollowUp.trim().slice(0, 1500);
    payload.backOfficeFollowUp = cleanFollowUp;
    payload.backOfficeFollowUpAt = cleanFollowUp ? serverTimestamp() : null;
  }

  if (nextStatus === 'RISOLTO') {
    payload.resolvedAt = serverTimestamp();
    payload.resolvedByUid = actorUid;
    payload.resolvedByName = actorName;
  } else {
    payload.resolvedAt = null;
    payload.resolvedByUid = null;
    payload.resolvedByName = null;
  }

  const path = `${MESSAGES_COLLECTION}/${message.id}`;
  try {
    await updateDoc(doc(db, MESSAGES_COLLECTION, message.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteBackOfficeMessageAdmin(messageId: string): Promise<void> {
  const path = `${MESSAGES_COLLECTION}/${messageId}`;
  try {
    await deleteDoc(doc(db, MESSAGES_COLLECTION, messageId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
