import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  TRADE_IN_PHOTO_SLOTS,
  getSuiteCompanyMeta,
  isAddettoRitiroPermuteRole,
  isGlobalCrossCompanyProfile,
  isNuova4mCertifierEmail,
  isNuova4mOnlyProfile,
  isPalmucciOnlyProfile,
  isPalmucciTradeInCertifierEmail,
  isPalmucciTradeInPrimaryCertifierEmail,
  isRespNuovoNuova4mRole,
  isRespNuovoPalmucciRole,
  isRespUsatoNuova4mRole,
  isRespUsatoPalmucciRole,
} from '../constants/packages';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  ClientEntityType,
  TradeInCompany,
  TradeInDamageMarker,
  TradeInDoc,
  TradeInPhotoDoc,
  TradeInPhotoSlotKey,
  TradeInPurchaseType,
  TradeInResaleChannel,
  TradeInVatRegime,
  TradeInWhatsAppConfigDoc,
  UserProfileDoc,
} from '../types';
import { formatEuro, formatItalianNumber } from '../utils/currency';
import { buildCertificationDeepLink } from '../utils/deepLink';
import { convertImageOrScanFileToJpegDataUrls } from '../utils/scanFileConverter';
import {
  deleteGcsFile,
  fetchGcsFileDataUrl,
  uploadDataUrlToGcs,
} from './gcsClientService';

/**
 * Mirrors Firestore security rules 1-to-1:
 * - NUOVA 4M SRL: ONLY maurizio.muffi@nuova4m.it OR massimiliano.parenti@palmucci.it
 * - PALMUCCI SPA: Responsabile Usato (role === 'resp_usato') OR stefano.palmucci@palmucci.it OR christian.mendola@palmucci.it
 * - PALMUCCI SRL: Responsabile Usato (role === 'resp_usato') OR stefano.palmucci@palmucci.it
 * Admin / Titolare / Back Office / Sellers are strictly denied for all companies.
 */
export function canUserCertifyTradeIn(
  userProfile: Pick<UserProfileDoc, 'role' | 'email'>,
  company: TradeInCompany
): boolean {
  if (
    userProfile.role === 'direttore_amministrativo' ||
    userProfile.role === 'direttore_amministrativo_nuova4m' ||
    isAddettoRitiroPermuteRole(userProfile.role)
  ) {
    return false;
  }
  if (company === 'NUOVA 4M SRL') {
    return (
      isNuova4mCertifierEmail(userProfile.email) ||
      isRespUsatoNuova4mRole(userProfile.role) ||
      isRespNuovoNuova4mRole(userProfile.role)
    );
  }
  if (company === 'PALMUCCI SPA') {
    return (
      (isRespUsatoPalmucciRole(userProfile.role) && !isNuova4mCertifierEmail(userProfile.email)) ||
      isPalmucciTradeInCertifierEmail(userProfile.email)
    );
  }
  return (
    (isRespUsatoPalmucciRole(userProfile.role) && !isNuova4mCertifierEmail(userProfile.email)) ||
    isPalmucciTradeInPrimaryCertifierEmail(userProfile.email)
  );
}

/**
 * Mirrors Firestore security rules 1-to-1:
 * Reopening a certified Trade-In to revise the certified amount is strictly reserved to:
 * - PALMUCCI SPA & PALMUCCI SRL: Stefano Palmucci (stefano.palmucci@palmucci.it)
 * - NUOVA 4M SRL: Maurizio Muffi, Massimiliano Parenti, Resp. Usato Nuova 4M, Resp. Nuovo Nuova 4M
 */
export function canUserReopenTradeIn(
  userProfile: Pick<UserProfileDoc, 'role' | 'email'>,
  company: TradeInCompany
): boolean {
  if (
    userProfile.role === 'direttore_amministrativo' ||
    userProfile.role === 'direttore_amministrativo_nuova4m' ||
    isAddettoRitiroPermuteRole(userProfile.role)
  ) {
    return false;
  }
  if (company === 'NUOVA 4M SRL') {
    return (
      isNuova4mCertifierEmail(userProfile.email) ||
      isRespUsatoNuova4mRole(userProfile.role) ||
      isRespNuovoNuova4mRole(userProfile.role)
    );
  }
  return isPalmucciTradeInPrimaryCertifierEmail(userProfile.email);
}

/**
 * Mirrors Firestore security rules 1-to-1:
 * - Global cross-company profiles (admin, titolare, direttore_amministrativo Palmucci S.p.A., generic back_office)
 *   can view trade-in requests across all companies.
 * - Company-scoped Back Office, Dir. Amm. Nuova 4M, sales managers, and certifiers are restricted to their company.
 * - Pure sellers can ONLY view their own trade-ins.
 */
export function canUserViewAllTradeIns(
  userProfile: Pick<UserProfileDoc, 'role' | 'email'>
): boolean {
  return isGlobalCrossCompanyProfile(userProfile) || userProfile.role === 'back_office';
}

const NON_CREATOR_TRADE_IN_ROLES = new Set<string>([
  'titolare',
  'back_office',
  'back_office_palmucci',
  'back_office_nuova4m',
  'direttore_amministrativo',
  'direttore_amministrativo_nuova4m',
  'referente_bdc',
  'addetto_ritiro_permute',
]);

/**
 * Mirrors Firestore security rules 1-to-1:
 * Sellers (and operational creators) can edit their own Trade-In ONLY while it is
 * still in status 'IN ATTESA' and NOT frozen. Once 'CERTIFICATO', editing is strictly locked.
 */
export function canUserEditTradeIn(
  userProfile: Pick<UserProfileDoc, 'uid' | 'role' | 'email'>,
  tradeIn: Pick<TradeInDoc, 'sellerUid' | 'status' | 'isFrozen'>
): boolean {
  if (NON_CREATOR_TRADE_IN_ROLES.has(userProfile.role)) return false;
  if (tradeIn.status !== 'IN ATTESA') return false;
  if (tradeIn.isFrozen) return false;
  const currentUid = (auth.currentUser?.uid || userProfile.uid || '').trim();
  return Boolean(currentUid) && tradeIn.sellerUid === currentUid;
}

const ALLOWED_PHOTO_SLOTS = new Set<TradeInPhotoSlotKey>(
  TRADE_IN_PHOTO_SLOTS.map((s) => s.key)
);

const MAX_PHOTO_DATA_URL_LEN = 3_500_000;
const MAX_SIGNATURE_DATA_URL_LEN = 195000;

function generateRandomCode(length: number): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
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

export function generateTradeInId(): string {
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0'),
  ].join('');
  return `ti_${stamp}_${generateRandomCode(6).toLowerCase()}`;
}

export function generateCertificateCode(): string {
  const year = new Date().getFullYear();
  return `PERM-${year}-${generateRandomCode(6)}`;
}

export function normalizeWhatsAppDigits(raw: string): string {
  const digits = raw.replace(/\D+/g, '').slice(0, 15);
  if (!digits) return '';
  if (digits.length >= 9 && digits.length <= 10 && digits.startsWith('3')) {
    return `39${digits}`;
  }
  return digits;
}

/**
 * Converts and compresses an uploaded image or scanner file (JPG, PNG, WEBP, BMP, GIF, TIFF, PDF)
 * into a JPEG Data URL compatible with GCS storage, gallery preview, and A4 PDF certificates.
 */
export async function compressImageFileToDataUrl(file: File): Promise<string> {
  const pages = await convertImageOrScanFileToJpegDataUrls(file, {
    maxPages: 1,
    maxDim: 1400,
    maxDataUrlLen: MAX_PHOTO_DATA_URL_LEN,
  });
  return pages[0];
}

/**
 * Converts an uploaded photo or multi-page scanner file (PDF / TIFF) into up to `maxPages`
 * compressed JPEG Data URLs (used for multi-page Libretto / Carta di Circolazione scans).
 */
export async function compressImageOrScanToDataUrls(
  file: File,
  maxPages = 4
): Promise<string[]> {
  return convertImageOrScanFileToJpegDataUrls(file, {
    maxPages,
    maxDim: 1500,
    maxDataUrlLen: MAX_PHOTO_DATA_URL_LEN,
  });
}

const TRADE_IN_STATUS_LIST: Array<'IN ATTESA' | 'CERTIFICATO'> = ['IN ATTESA', 'CERTIFICATO'];
const TRADE_IN_PHOTO_SLOT_LIST: TradeInPhotoSlotKey[] = TRADE_IN_PHOTO_SLOTS.map((s) => s.key);

function tradeInTimestampToMillis(ts: unknown): number {
  if (!ts) return Number.MAX_SAFE_INTEGER;
  if (ts instanceof Timestamp) return ts.toMillis();
  if (typeof (ts as { toMillis?: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  if (typeof ts === 'string' || typeof ts === 'number') {
    const parsed = new Date(ts).getTime();
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

export function subscribeTradeIns(
  userProfile: UserProfileDoc,
  onData: (items: TradeInDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colRef = collection(db, 'tradeIns');
  const isGlobal = canUserViewAllTradeIns(userProfile);
  const isNuova4mScoped = !isGlobal && isNuova4mOnlyProfile(userProfile);
  const isPalmucciScoped = !isGlobal && !isNuova4mScoped && isPalmucciOnlyProfile(userProfile);
  const currentUid = auth.currentUser?.uid || userProfile.uid;
  const isCompanyOnlyNoOwn =
    userProfile.role === 'direttore_amministrativo_nuova4m' ||
    userProfile.role === 'back_office_nuova4m' ||
    userProfile.role === 'back_office_palmucci';
  const isPureRespNuovoPalmucci =
    isRespNuovoPalmucciRole(userProfile.role) &&
    !isPalmucciTradeInCertifierEmail(userProfile.email) &&
    !isNuova4mCertifierEmail(userProfile.email);

  const normalizeDoc = (id: string, raw: TradeInDoc): TradeInDoc => ({
    ...raw,
    id: raw.id || id,
    damageMarkers: Array.isArray(raw.damageMarkers) ? raw.damageMarkers : [],
    photoSlots: Array.isArray(raw.photoSlots) ? raw.photoSlots : [],
    isFrozen: Boolean(raw.isFrozen),
    frozenNote: typeof raw.frozenNote === 'string' ? raw.frozenNote : '',
  });

  const handleErr = (error: unknown) => {
    try {
      handleFirestoreError(error, OperationType.LIST, 'tradeIns');
    } catch (wrapped) {
      if (onError && wrapped instanceof Error) {
        onError(wrapped);
      }
    }
  };

  if (isGlobal) {
    const q = query(colRef, where('status', 'in', TRADE_IN_STATUS_LIST));
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs
          .map((d) => normalizeDoc(d.id, d.data() as TradeInDoc))
          .filter((item) => item.status === 'IN ATTESA' || item.status === 'CERTIFICATO')
          .sort((a, b) => tradeInTimestampToMillis(b.createdAt) - tradeInTimestampToMillis(a.createdAt));
        onData(items);
      },
      handleErr
    );
  }

  if (isAddettoRitiroPermuteRole(userProfile.role)) {
    const qCertified = query(colRef, where('status', '==', 'CERTIFICATO'));
    return onSnapshot(
      qCertified,
      (snap) => {
        const items = snap.docs
          .map((d) => normalizeDoc(d.id, d.data() as TradeInDoc))
          .filter((item) => item.status === 'CERTIFICATO')
          .sort((a, b) => tradeInTimestampToMillis(b.createdAt) - tradeInTimestampToMillis(a.createdAt));
        onData(items);
      },
      handleErr
    );
  }

  if (!isNuova4mScoped && !isPalmucciScoped) {
    const qOwn = query(colRef, where('sellerUid', '==', currentUid));
    return onSnapshot(
      qOwn,
      (snap) => {
        const items = snap.docs
          .map((d) => normalizeDoc(d.id, d.data() as TradeInDoc))
          .filter(
            (item) =>
              (item.status === 'IN ATTESA' || item.status === 'CERTIFICATO') &&
              item.sellerUid === currentUid
          )
          .sort((a, b) => tradeInTimestampToMillis(b.createdAt) - tradeInTimestampToMillis(a.createdAt));
        onData(items);
      },
      handleErr
    );
  }

  let companyDocs = new Map<string, TradeInDoc>();
  let ownDocs = new Map<string, TradeInDoc>();

  const emitMerged = () => {
    const merged = new Map<string, TradeInDoc>();
    companyDocs.forEach((v, k) => merged.set(k, v));
    if (!isCompanyOnlyNoOwn) {
      ownDocs.forEach((v, k) => merged.set(k, v));
    }
    const items = Array.from(merged.values())
      .filter((item) => {
        if (item.status !== 'IN ATTESA' && item.status !== 'CERTIFICATO') return false;
        const isOwn = item.sellerUid === currentUid;
        if (isNuova4mScoped) {
          if (item.company !== 'NUOVA 4M SRL' && !isOwn) return false;
          return true;
        }
        if (isPalmucciScoped) {
          if (item.company !== 'PALMUCCI SPA' && item.company !== 'PALMUCCI SRL' && !isOwn) {
            return false;
          }
          if (isPureRespNuovoPalmucci && !isOwn && item.purchaseType === 'Usato') return false;
          return true;
        }
        return isOwn;
      })
      .sort((a, b) => tradeInTimestampToMillis(b.createdAt) - tradeInTimestampToMillis(a.createdAt));
    onData(items);
  };

  const qCompany = isNuova4mScoped
    ? query(colRef, where('company', '==', 'NUOVA 4M SRL'))
    : query(colRef, where('company', 'in', ['PALMUCCI SPA', 'PALMUCCI SRL']));

  const unsubCompany = onSnapshot(
    qCompany,
    (snap) => {
      companyDocs = new Map(snap.docs.map((d) => [d.id, normalizeDoc(d.id, d.data() as TradeInDoc)]));
      emitMerged();
    },
    handleErr
  );

  let unsubOwn: Unsubscribe | null = null;
  if (!isCompanyOnlyNoOwn) {
    unsubOwn = onSnapshot(
      query(colRef, where('sellerUid', '==', currentUid)),
      (snap) => {
        ownDocs = new Map(snap.docs.map((d) => [d.id, normalizeDoc(d.id, d.data() as TradeInDoc)]));
        emitMerged();
      },
      handleErr
    );
  }

  return () => {
    unsubCompany();
    if (unsubOwn) unsubOwn();
  };
}

export async function loadTradeInPhotos(
  tradeInId: string
): Promise<Partial<Record<TradeInPhotoSlotKey, string>>> {
  const path = `tradeIns/${tradeInId}/photos`;
  try {
    const q = query(
      collection(db, 'tradeIns', tradeInId, 'photos'),
      where('slot', 'in', TRADE_IN_PHOTO_SLOT_LIST)
    );
    const snap = await getDocs(q);
    const out: Partial<Record<TradeInPhotoSlotKey, string>> = {};
    const tasks = snap.docs.map(async (d) => {
      const data = d.data() as TradeInPhotoDoc;
      if (!data.slot || !ALLOWED_PHOTO_SLOTS.has(data.slot)) return;
      if (typeof data.gcsPath === 'string' && data.gcsPath.trim()) {
        try {
          out[data.slot] = await fetchGcsFileDataUrl(data.gcsPath.trim());
          return;
        } catch (err) {
          console.warn('[GCS] Failed to load trade-in photo:', data.gcsPath, err);
        }
      }
      if (typeof data.dataUrl === 'string' && data.dataUrl.length >= 30) {
        out[data.slot] = data.dataUrl;
      }
    });
    await Promise.all(tasks);
    return out;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface EditableTradeInFieldsInput {
  company: TradeInCompany;
  customerType?: ClientEntityType;
  customerName: string;
  purchaseType: TradeInPurchaseType;
  purchasedModel: string;
  tradeInBrandModel: string;
  licensePlate: string;
  tradeInColor?: string;
  registrationDate: string; // YYYY-MM-DD
  revisionExpiryDate?: string; // YYYY-MM-DD
  mileageKm: number;
  fuelAndGearbox: string;
  vatRegime: TradeInVatRegime;
  resaleChannel?: TradeInResaleChannel | '';
  expectedReturnDate: string; // YYYY-MM-DD
  requiresTowTruck: boolean;
  testedByWorkshopManager: boolean;
  isFloodedVehicle: boolean;
  isVgfReturn: boolean;
  isForScrapping: boolean;
  tireConditionPercent: number;
  hasSpareKey: boolean;
  tradeInOwner: string;
  damageMarkers: TradeInDamageMarker[];
  conditionNotes: string;
  proposedValue: number;
  customerSignature: string | null;
}

export interface CreateTradeInInput extends EditableTradeInFieldsInput {
  sellerUid: string;
  sellerName: string;
  photos: Partial<Record<TradeInPhotoSlotKey, string>>;
}

export interface UpdateTradeInInput extends EditableTradeInFieldsInput {
  existingTradeIn: TradeInDoc;
  photos: Partial<Record<TradeInPhotoSlotKey, string>>;
  dirtyPhotoSlots: TradeInPhotoSlotKey[];
  removedPhotoSlots: TradeInPhotoSlotKey[];
}

function sanitizeEditableTradeInFields(input: EditableTradeInFieldsInput) {
  const rawRegDate = (input.registrationDate || '').trim().slice(0, 10);
  const regDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(rawRegDate)
    ? rawRegDate
    : new Date().toISOString().slice(0, 10);
  const parsedYear = Number.parseInt(regDate.slice(0, 4), 10);
  const registrationYear =
    Number.isFinite(parsedYear) && parsedYear >= 1950 && parsedYear <= 2035
      ? parsedYear
      : new Date().getFullYear();

  const isScrapping = Boolean(input.isForScrapping);
  const rawExpectedReturn = isScrapping ? '' : (input.expectedReturnDate || '').trim().slice(0, 10);
  const cleanExpectedReturnDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(rawExpectedReturn)
    ? rawExpectedReturn
    : '';
  const rawRevisionExpiry = isScrapping ? '' : (input.revisionExpiryDate || '').trim().slice(0, 10);
  const cleanRevisionExpiryDate = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(rawRevisionExpiry)
    ? rawRevisionExpiry
    : '';
  const cleanCustomerType: ClientEntityType =
    input.customerType === 'DITTA_INDIVIDUALE' || input.customerType === 'AZIENDA'
      ? input.customerType
      : 'PRIVATO';
  const cleanResaleChannel: TradeInResaleChannel | undefined =
    !isScrapping &&
    (input.resaleChannel === 'Commerciante' || input.resaleChannel === 'Privato')
      ? input.resaleChannel
      : undefined;
  const cleanFuelAndGearbox = isScrapping
    ? 'N/D'
    : (input.fuelAndGearbox || '').trim().slice(0, 100) || 'Benzina · Manuale';

  const sanitizedMarkers: TradeInDamageMarker[] = isScrapping
    ? []
    : (input.damageMarkers || [])
        .slice(0, 30)
        .map((m, index) => {
          const rawX = Number(m.x);
          const rawY = Number(m.y);
          const safeX = Number.isFinite(rawX)
            ? Math.max(0, Math.min(100, Math.round(rawX * 10) / 10))
            : 50;
          const safeY = Number.isFinite(rawY)
            ? Math.max(0, Math.min(100, Math.round(rawY * 10) / 10))
            : 50;
          return {
            id: String(m.id || `dmg_${index + 1}`).slice(0, 48),
            x: safeX,
            y: safeY,
            zone: String(m.zone || 'Carrozzeria').trim().slice(0, 80) || 'Carrozzeria',
            type:
              m.type === 'Ammaccatura' || m.type === 'Graffio' || m.type === 'Danno'
                ? m.type
                : 'Danno',
          };
        });

  const cleanSignature =
    input.customerSignature &&
    input.customerSignature.length >= 30 &&
    input.customerSignature.length <= MAX_SIGNATURE_DATA_URL_LEN &&
    /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(input.customerSignature)
      ? input.customerSignature
      : null;

  const cleanProposedValue = isScrapping
    ? 0
    : Math.max(0, Math.min(10000000, Math.round(Number(input.proposedValue) || 0)));

  const cleanMileage = isScrapping
    ? 0
    : Math.max(0, Math.min(2000000, Math.round(Number(input.mileageKm) || 0)));
  const cleanTires = isScrapping
    ? 0
    : Math.max(0, Math.min(100, Math.round(Number(input.tireConditionPercent) || 0)));

  return {
    company: input.company,
    customerType: cleanCustomerType,
    customerName: input.customerName.trim().slice(0, 120),
    purchaseType: input.purchaseType,
    purchasedModel: input.purchasedModel.trim().slice(0, 140),
    tradeInBrandModel: input.tradeInBrandModel.trim().slice(0, 140),
    licensePlate: input.licensePlate.trim().toUpperCase().slice(0, 20),
    tradeInColor:
      input.company === 'NUOVA 4M SRL' ? (input.tradeInColor || '').trim().slice(0, 60) : '',
    registrationDate: regDate,
    registrationYear,
    revisionExpiryDate: cleanRevisionExpiryDate,
    mileageKm: cleanMileage,
    fuelAndGearbox: cleanFuelAndGearbox,
    vatRegime: isScrapping ? ('IVA del Margine' as TradeInVatRegime) : input.vatRegime,
    ...(cleanResaleChannel ? { resaleChannel: cleanResaleChannel } : {}),
    expectedReturnDate: cleanExpectedReturnDate,
    requiresTowTruck: Boolean(input.requiresTowTruck),
    testedByWorkshopManager: isScrapping ? false : Boolean(input.testedByWorkshopManager),
    isFloodedVehicle: isScrapping ? false : Boolean(input.isFloodedVehicle),
    isVgfReturn: isScrapping ? false : Boolean(input.isVgfReturn),
    isForScrapping: isScrapping,
    tireConditionPercent: cleanTires,
    hasSpareKey: isScrapping ? false : Boolean(input.hasSpareKey),
    tradeInOwner: (input.tradeInOwner.trim() || input.customerName.trim()).slice(0, 120),
    damageMarkers: sanitizedMarkers,
    conditionNotes: isScrapping ? '' : input.conditionNotes.trim().slice(0, 1200),
    proposedValue: cleanProposedValue,
    customerSignature: cleanSignature,
  };
}

export async function createTradeInWithPhotos(input: CreateTradeInInput): Promise<TradeInDoc> {
  const tradeInId = generateTradeInId();
  const path = `tradeIns/${tradeInId}`;

  const editableFields = sanitizeEditableTradeInFields(input);

  const photoEntries = (Object.entries(input.photos || {}) as Array<[TradeInPhotoSlotKey, string]>)
    .filter(
      ([slot, dataUrl]) =>
        ALLOWED_PHOTO_SLOTS.has(slot) &&
        typeof dataUrl === 'string' &&
        dataUrl.length >= 30 &&
        dataUrl.length <= MAX_PHOTO_DATA_URL_LEN
    )
    .slice(0, TRADE_IN_PHOTO_SLOTS.length);

  const photoSlots = photoEntries.map(([slot]) => slot);

  const docPayload = {
    id: tradeInId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    status: 'IN ATTESA' as const,
    sellerUid: (auth.currentUser?.uid || input.sellerUid || '').trim().slice(0, 128),
    sellerName:
      (input.sellerName || auth.currentUser?.displayName || auth.currentUser?.email?.split('@')[0] || 'Consulente')
        .trim()
        .slice(0, 120) || 'Consulente',
    ...editableFields,
    photoSlots,
    photoCount: photoSlots.length,
    certifiedValue: null,
    managerNotes: '',
    certificateCode: null,
    certifiedAt: null,
    certifiedByUid: null,
    certifiedByName: null,
    isFrozen: false,
    frozenNote: '',
    frozenAt: null,
    frozenByName: '',
  };

  const parentRef = doc(db, 'tradeIns', tradeInId);
  try {
    await setDoc(parentRef, docPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  for (const [slot, dataUrl] of photoEntries) {
    const photoPath = `tradeIns/${tradeInId}/photos/${slot}`;
    let uploadedGcsPath = '';
    try {
      const uploaded = await uploadDataUrlToGcs({
        folder: 'tradeins',
        entityId: tradeInId,
        docId: slot,
        dataUrl,
        fileName: `${slot}.jpg`,
      });
      uploadedGcsPath = uploaded.gcsPath;

      const photoRef = doc(db, 'tradeIns', tradeInId, 'photos', slot);
      await setDoc(photoRef, {
        slot,
        gcsPath: uploadedGcsPath,
        dataUrl: '',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (uploadedGcsPath) {
        await deleteGcsFile(uploadedGcsPath);
      }
      handleFirestoreError(error, OperationType.CREATE, photoPath);
    }
  }

  return {
    ...docPayload,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Allows the seller who created the Trade-In to modify its details & photos
 * STRICTLY BEFORE certification (status === 'IN ATTESA' and not frozen).
 * Enforced both here and in Firestore security rules.
 */
export async function updateTradeInWithPhotos(input: UpdateTradeInInput): Promise<TradeInDoc> {
  const { existingTradeIn } = input;
  const tradeInId = existingTradeIn.id;
  const path = `tradeIns/${tradeInId}`;

  if (existingTradeIn.status !== 'IN ATTESA') {
    throw new Error('Questa pratica è già stata certificata e non può più essere modificata.');
  }
  if (existingTradeIn.isFrozen) {
    throw new Error('Questa pratica è congelata dalla Direzione e non può essere modificata.');
  }

  const parentRef = doc(db, 'tradeIns', tradeInId);
  const latestSnap = await getDoc(parentRef);
  if (!latestSnap.exists()) {
    throw new Error('Pratica permuta non trovata.');
  }
  const latestData = latestSnap.data() as Partial<TradeInDoc>;
  if (latestData.status !== 'IN ATTESA') {
    throw new Error('Questa pratica è appena stata certificata e non può più essere modificata.');
  }
  if (latestData.isFrozen) {
    throw new Error('Questa pratica è stata congelata dalla Direzione e non può essere modificata.');
  }

  const editableFields = sanitizeEditableTradeInFields(input);

  const validCurrentPhotoEntries = (
    Object.entries(input.photos || {}) as Array<[TradeInPhotoSlotKey, string]>
  )
    .filter(
      ([slot, dataUrl]) =>
        ALLOWED_PHOTO_SLOTS.has(slot) &&
        typeof dataUrl === 'string' &&
        dataUrl.length >= 30 &&
        dataUrl.length <= MAX_PHOTO_DATA_URL_LEN
    )
    .slice(0, TRADE_IN_PHOTO_SLOTS.length);

  const currentPhotoMap = new Map<TradeInPhotoSlotKey, string>(validCurrentPhotoEntries);
  const photoSlots = Array.from(currentPhotoMap.keys());

  const dirtySet = new Set<TradeInPhotoSlotKey>(
    (input.dirtyPhotoSlots || []).filter((slot) => ALLOWED_PHOTO_SLOTS.has(slot))
  );
  const removedSlots = Array.from(
    new Set<TradeInPhotoSlotKey>(
      (input.removedPhotoSlots || []).filter(
        (slot) => ALLOWED_PHOTO_SLOTS.has(slot) && !currentPhotoMap.has(slot)
      )
    )
  );

  // 1. Upload only newly added or replaced photos
  for (const slot of dirtySet) {
    const dataUrl = currentPhotoMap.get(slot);
    if (!dataUrl) continue;
    const photoPath = `tradeIns/${tradeInId}/photos/${slot}`;
    let uploadedGcsPath = '';
    try {
      const uploaded = await uploadDataUrlToGcs({
        folder: 'tradeins',
        entityId: tradeInId,
        docId: slot,
        dataUrl,
        fileName: `${slot}.jpg`,
      });
      uploadedGcsPath = uploaded.gcsPath;

      const photoRef = doc(db, 'tradeIns', tradeInId, 'photos', slot);
      await setDoc(photoRef, {
        slot,
        gcsPath: uploadedGcsPath,
        dataUrl: '',
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (uploadedGcsPath) {
        await deleteGcsFile(uploadedGcsPath);
      }
      handleFirestoreError(error, OperationType.WRITE, photoPath);
    }
  }

  // 2. Delete removed photo docs & clean up their GCS blobs (best-effort)
  for (const slot of removedSlots) {
    const photoPath = `tradeIns/${tradeInId}/photos/${slot}`;
    const photoRef = doc(db, 'tradeIns', tradeInId, 'photos', slot);
    let oldGcsPath = '';
    try {
      const photoSnap = await getDoc(photoRef);
      if (photoSnap.exists()) {
        const photoData = photoSnap.data() as Partial<TradeInPhotoDoc>;
        if (typeof photoData.gcsPath === 'string') {
          oldGcsPath = photoData.gcsPath.trim();
        }
        await deleteDoc(photoRef);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, photoPath);
    }
    if (oldGcsPath) {
      await deleteGcsFile(oldGcsPath);
    }
  }

  // 3. Update ONLY editable fields on parent document
  const updatePayload: Record<string, unknown> = {
    ...editableFields,
    ...(editableFields.resaleChannel ? {} : { resaleChannel: deleteField() }),
    photoSlots,
    photoCount: photoSlots.length,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(parentRef, updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  return {
    ...existingTradeIn,
    ...editableFields,
    resaleChannel: editableFields.resaleChannel,
    photoSlots,
    photoCount: photoSlots.length,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * STRICTLY Responsabile Usato ONLY (enforced in Firestore rules).
 */
export async function certifyTradeIn(params: {
  tradeInId: string;
  certifiedValue: number;
  managerNotes: string;
  certifiedByUid: string;
  certifiedByName: string;
  testedByWorkshopManager?: boolean;
}): Promise<string> {
  const path = `tradeIns/${params.tradeInId}`;
  const certificateCode = generateCertificateCode();
  const cleanValue = Math.max(0, Math.min(10000000, Math.round(Number(params.certifiedValue) || 0)));

  const safeCertifierUid = (auth.currentUser?.uid || params.certifiedByUid || '').trim().slice(0, 128);
  const safeCertifierName =
    (params.certifiedByName || auth.currentUser?.displayName || auth.currentUser?.email || 'Responsabile')
      .trim()
      .slice(0, 120) || 'Responsabile';

  const updatePayload: Record<string, unknown> = {
    status: 'CERTIFICATO',
    certifiedValue: cleanValue,
    managerNotes: params.managerNotes.trim().slice(0, 1500),
    certificateCode,
    certifiedAt: serverTimestamp(),
    certifiedByUid: safeCertifierUid,
    certifiedByName: safeCertifierName,
    updatedAt: serverTimestamp(),
  };

  if (typeof params.testedByWorkshopManager === 'boolean') {
    updatePayload.testedByWorkshopManager = params.testedByWorkshopManager;
  }

  try {
    const ref = doc(db, 'tradeIns', params.tradeInId);
    await updateDoc(ref, updatePayload);
    return certificateCode;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Reopens an already-certified Trade-In back to 'IN ATTESA' so the primary certifier
 * can modify the certified amount and issue an updated official certificate.
 * STRICTLY Stefano Palmucci (PALMUCCI SPA / PALMUCCI SRL) & Maurizio Muffi (NUOVA 4M SRL) ONLY.
 */
export async function reopenTradeInCertification(params: {
  tradeIn: TradeInDoc;
  userProfile: UserProfileDoc;
  reopenNote?: string;
}): Promise<void> {
  const { tradeIn, userProfile, reopenNote = '' } = params;
  if (!canUserReopenTradeIn(userProfile, tradeIn.company)) {
    throw new Error(
      tradeIn.company === 'NUOVA 4M SRL'
        ? 'Solo Maurizio Muffi o Massimiliano Parenti possono riaprire un certificato permuta per Nuova 4M S.r.l.'
        : 'Solo il Responsabile Usato Stefano Palmucci può riaprire un certificato permuta per Palmucci S.p.A. / Palmucci S.r.l.'
    );
  }
  if (tradeIn.status !== 'CERTIFICATO' || tradeIn.certifiedValue === null || !tradeIn.certificateCode) {
    throw new Error('La pratica non risulta attualmente certificata.');
  }
  if (tradeIn.isFrozen) {
    throw new Error('Pratica congelata dalla Direzione: impossibile riaprire il certificato.');
  }

  const path = `tradeIns/${tradeIn.id}`;
  const safeActorUid = (auth.currentUser?.uid || userProfile.uid || '').trim().slice(0, 128);
  const safeActorName =
    (
      userProfile.displayName ||
      auth.currentUser?.displayName ||
      userProfile.email ||
      auth.currentUser?.email ||
      'Responsabile Usato'
    )
      .trim()
      .slice(0, 120) || 'Responsabile Usato';
  const cleanNote = reopenNote.trim().slice(0, 500);
  const nextRevision = Math.min(999, Math.max(1, (tradeIn.revisionCount ?? 0) + 1));

  try {
    const ref = doc(db, 'tradeIns', tradeIn.id);
    await updateDoc(ref, {
      status: 'IN ATTESA',
      certifiedValue: null,
      certificateCode: null,
      certifiedAt: null,
      certifiedByUid: null,
      certifiedByName: null,
      reopenedAt: serverTimestamp(),
      reopenedByUid: safeActorUid,
      reopenedByName: safeActorName,
      reopenNote: cleanNote,
      previousCertifiedValue: tradeIn.certifiedValue,
      previousCertificateCode: tradeIn.certificateCode,
      revisionCount: nextRevision,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * STRICTLY Titolare ONLY (enforced in Firestore rules).
 */
export async function toggleFreezeTradeIn(params: {
  tradeInId: string;
  isFrozen: boolean;
  frozenNote: string;
  frozenByName: string;
}): Promise<void> {
  const path = `tradeIns/${params.tradeInId}`;
  const safeFrozenByName =
    (params.frozenByName || auth.currentUser?.displayName || auth.currentUser?.email || 'Direzione')
      .trim()
      .slice(0, 120) || 'Direzione';
  try {
    const ref = doc(db, 'tradeIns', params.tradeInId);
    await updateDoc(ref, {
      isFrozen: params.isFrozen,
      frozenNote: params.isFrozen ? params.frozenNote.trim().slice(0, 500) : '',
      frozenAt: params.isFrozen ? serverTimestamp() : null,
      frozenByName: params.isFrozen ? safeFrozenByName : '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * STRICTLY Owner-only (massi.canaccini@gmail.com) — enforced in Firestore rules.
 * Atomically removes subcollection photos and the parent trade-in document.
 */
export async function deleteTradeInWithPhotos(tradeInId: string): Promise<void> {
  const path = `tradeIns/${tradeInId}`;
  try {
    const photosQuery = query(
      collection(db, 'tradeIns', tradeInId, 'photos'),
      where('slot', 'in', TRADE_IN_PHOTO_SLOT_LIST)
    );
    const photosSnap = await getDocs(photosQuery);
    const gcsPaths: string[] = [];
    const batch = writeBatch(db);
    photosSnap.docs.forEach((photoDoc) => {
      const data = photoDoc.data() as Partial<TradeInPhotoDoc>;
      if (typeof data.gcsPath === 'string' && data.gcsPath.trim()) {
        gcsPaths.push(data.gcsPath.trim());
      }
      batch.delete(photoDoc.ref);
    });
    batch.delete(doc(db, 'tradeIns', tradeInId));
    await batch.commit();

    if (gcsPaths.length > 0) {
      await Promise.allSettled(gcsPaths.map((p) => deleteGcsFile(p)));
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeTradeInWhatsAppConfig(
  onData: (config: TradeInWhatsAppConfigDoc) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const ref = doc(db, 'appSettings', 'whatsapp');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const raw = snap.data() as Partial<TradeInWhatsAppConfigDoc>;
        onData({
          managerWhatsappNumber:
            typeof raw.managerWhatsappNumber === 'string' ? raw.managerWhatsappNumber : '',
          palmucciBackupWhatsappNumber:
            typeof raw.palmucciBackupWhatsappNumber === 'string'
              ? raw.palmucciBackupWhatsappNumber
              : '',
          nuova4mPrimaryWhatsappNumber:
            typeof raw.nuova4mPrimaryWhatsappNumber === 'string'
              ? raw.nuova4mPrimaryWhatsappNumber
              : '',
          nuova4mBackupWhatsappNumber:
            typeof raw.nuova4mBackupWhatsappNumber === 'string'
              ? raw.nuova4mBackupWhatsappNumber
              : '',
          updatedAt: raw.updatedAt,
        });
      } else {
        onData({
          managerWhatsappNumber: '',
          palmucciBackupWhatsappNumber: '',
          nuova4mPrimaryWhatsappNumber: '',
          nuova4mBackupWhatsappNumber: '',
        });
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, 'appSettings/whatsapp');
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

function validateNormalizedWhatsApp(raw: string, fieldLabel: string): string {
  const normalized = normalizeWhatsAppDigits(raw);
  if (normalized && (normalized.length < 8 || normalized.length > 15)) {
    throw new Error(
      `Numero WhatsApp non valido per "${fieldLabel}" (8-15 cifre, es. 393331234567).`
    );
  }
  return normalized;
}

export async function saveTradeInWhatsAppConfig(input: {
  managerWhatsappNumber: string;
  palmucciBackupWhatsappNumber?: string;
  nuova4mPrimaryWhatsappNumber?: string;
  nuova4mBackupWhatsappNumber?: string;
}): Promise<TradeInWhatsAppConfigDoc> {
  const managerWhatsappNumber = validateNormalizedWhatsApp(
    input.managerWhatsappNumber || '',
    'Palmucci · Stefano Palmucci'
  );
  const palmucciBackupWhatsappNumber = validateNormalizedWhatsApp(
    input.palmucciBackupWhatsappNumber || '',
    'Palmucci S.p.A. · Christian Mendola'
  );
  const nuova4mPrimaryWhatsappNumber = validateNormalizedWhatsApp(
    input.nuova4mPrimaryWhatsappNumber || '',
    'Nuova 4M · Maurizio Muffi'
  );
  const nuova4mBackupWhatsappNumber = validateNormalizedWhatsApp(
    input.nuova4mBackupWhatsappNumber || '',
    'Nuova 4M · Massimiliano Parenti'
  );

  const path = 'appSettings/whatsapp';
  try {
    await setDoc(doc(db, 'appSettings', 'whatsapp'), {
      managerWhatsappNumber,
      palmucciBackupWhatsappNumber,
      nuova4mPrimaryWhatsappNumber,
      nuova4mBackupWhatsappNumber,
      updatedAt: serverTimestamp(),
    });
    return {
      managerWhatsappNumber,
      palmucciBackupWhatsappNumber,
      nuova4mPrimaryWhatsappNumber,
      nuova4mBackupWhatsappNumber,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface TradeInWhatsAppRecipient {
  key: string;
  label: string;
  shortLabel: string;
  phone: string;
}

export function getTradeInWhatsAppRecipients(
  company: TradeInCompany,
  config: TradeInWhatsAppConfigDoc
): TradeInWhatsAppRecipient[] {
  if (company === 'NUOVA 4M SRL') {
    return [
      {
        key: 'muffi',
        label: 'Sollecita M. Muffi (Nuova 4M)',
        shortLabel: 'WA M. Muffi',
        phone: config.nuova4mPrimaryWhatsappNumber || '',
      },
      {
        key: 'parenti',
        label: 'Sollecita M. Parenti (Alternativa)',
        shortLabel: 'WA M. Parenti',
        phone: config.nuova4mBackupWhatsappNumber || '',
      },
    ];
  }

  if (company === 'PALMUCCI SPA') {
    return [
      {
        key: 'palmucci_usato',
        label: 'Sollecita S. Palmucci (Resp. Usato)',
        shortLabel: 'WA S. Palmucci',
        phone: config.managerWhatsappNumber || '',
      },
      {
        key: 'christian_mendola',
        label: 'Sollecita C. Mendola (Alternativa)',
        shortLabel: 'WA C. Mendola',
        phone: config.palmucciBackupWhatsappNumber || '',
      },
    ];
  }

  return [
    {
      key: 'palmucci_usato',
      label: 'Avvisa S. Palmucci (Resp. Usato)',
      shortLabel: 'WA S. Palmucci',
      phone: config.managerWhatsappNumber || '',
    },
  ];
}

export function buildTradeInWhatsAppUrl(
  tradeIn: TradeInDoc,
  targetWhatsappNumber: string
): string {
  const cleanPhone = normalizeWhatsAppDigits(targetWhatsappNumber);
  const companyLabel = getSuiteCompanyMeta(tradeIn.company).label;
  const isNuova4m = tradeIn.company === 'NUOVA 4M SRL';
  const isPalmucciSpa = tradeIn.company === 'PALMUCCI SPA';
  const lines = [
    `*${companyLabel.toUpperCase()} — RICHIESTA CERTIFICAZIONE PERMUTA*`,
    `Azienda: ${companyLabel}`,
    `Venditore: ${tradeIn.sellerName}`,
    `Cliente: ${tradeIn.customerName}`,
    `Acquisto: ${tradeIn.purchaseType} · ${tradeIn.purchasedModel}`,
    `---`,
    `*Permuta:* ${tradeIn.tradeInBrandModel}`,
    `Targa: ${tradeIn.licensePlate}${tradeIn.company === 'NUOVA 4M SRL' && tradeIn.tradeInColor ? ` | Colore: ${tradeIn.tradeInColor}` : ''} | Imm.: ${tradeIn.registrationDate}${tradeIn.revisionExpiryDate ? ` | Scad. Rev.: ${tradeIn.revisionExpiryDate}` : ''}`,
    `Km: ${formatItalianNumber(tradeIn.mileageKm, 0)} km | ${tradeIn.fuelAndGearbox}`,
    `Regime IVA: ${tradeIn.vatRegime}${tradeIn.isVgfReturn ? ' | Rientro VGF' : ''}${tradeIn.isForScrapping ? ' | ROTTAMAZIONE' : ''}`,
    ...(tradeIn.resaleChannel ? [`Destinazione rivendita: ${tradeIn.resaleChannel}`] : []),
    ...(tradeIn.expectedReturnDate ? [`Data rientro previsto: ${tradeIn.expectedReturnDate}`] : []),
    ...(tradeIn.requiresTowTruck ? [`Ritiro con carroattrezzi: SI`] : []),
    ...(typeof tradeIn.isFloodedVehicle === 'boolean'
      ? [`Vettura alluvionata: ${tradeIn.isFloodedVehicle ? 'SI' : 'NO'}`]
      : []),
    ...(tradeIn.testedByWorkshopManager ? [`Vettura provata da resp. Officina: SI`] : []),
    `Pneumatici: ${tradeIn.tireConditionPercent}% | Doppia chiave: ${tradeIn.hasSpareKey ? 'Sì' : 'No'}`,
    `Danni segnalati: ${tradeIn.damageMarkers.length} | Foto allegate: ${tradeIn.photoCount}`,
    `Valore proposto: ${formatEuro(tradeIn.proposedValue)}`,
    tradeIn.status === 'CERTIFICATO' && tradeIn.certificateCode
      ? `*CERTIFICATO UFFICIALE:* ${formatEuro(tradeIn.certifiedValue ?? 0)} (Cod. ${tradeIn.certificateCode})`
      : isNuova4m
        ? `Stato: IN ATTESA DI CERTIFICAZIONE NUOVA 4M (M. MUFFI / M. PARENTI)`
        : isPalmucciSpa
          ? `Stato: IN ATTESA DI CERTIFICAZIONE RESP. USATO (S. PALMUCCI / C. MENDOLA)`
          : `Stato: IN ATTESA DI CERTIFICAZIONE RESP. USATO (S. PALMUCCI)`,
    '',
    'Apri e certifica direttamente da telefono:',
    buildCertificationDeepLink('permuta', tradeIn.id),
  ];

  const text = encodeURIComponent(lines.join('\n'));
  return cleanPhone ? `https://wa.me/${cleanPhone}?text=${text}` : `https://wa.me/?text=${text}`;
}
