import {
  collection,
  doc,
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
import { TRADE_IN_PHOTO_SLOTS } from '../constants/packages';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  TradeInCompany,
  TradeInDamageMarker,
  TradeInDoc,
  TradeInPhotoDoc,
  TradeInPhotoSlotKey,
  TradeInPurchaseType,
  TradeInVatRegime,
  TradeInWhatsAppConfigDoc,
} from '../types';
import { formatEuro, formatItalianNumber } from '../utils/currency';

const ALLOWED_PHOTO_SLOTS = new Set<TradeInPhotoSlotKey>(
  TRADE_IN_PHOTO_SLOTS.map((s) => s.key)
);

const MAX_PHOTO_DATA_URL_LEN = 640000;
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
 * Compresses an uploaded image File to a JPEG Data URL (max 700px) strictly under the 650KB Firestore rule ceiling.
 */
export async function compressImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossibile leggere il file immagine.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato immagine non supportato.'));
      img.onload = () => {
        try {
          const maxDim = 700;
          let targetW = img.naturalWidth || img.width;
          let targetH = img.naturalHeight || img.height;

          if (targetW > maxDim || targetH > maxDim) {
            if (targetW >= targetH) {
              targetH = Math.max(1, Math.round((targetH * maxDim) / targetW));
              targetW = maxDim;
            } else {
              targetW = Math.max(1, Math.round((targetW * maxDim) / targetH));
              targetH = maxDim;
            }
          }

          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas grafico non disponibile.'));
            return;
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);

          let quality = 0.78;
          let dataUrl = canvas.toDataURL('image/jpeg', quality);
          while (dataUrl.length > MAX_PHOTO_DATA_URL_LEN && quality > 0.35) {
            quality -= 0.1;
            dataUrl = canvas.toDataURL('image/jpeg', quality);
          }

          if (dataUrl.length > MAX_PHOTO_DATA_URL_LEN) {
            reject(new Error('Immagine troppo pesante anche dopo la compressione.'));
            return;
          }

          resolve(dataUrl);
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Errore durante la compressione foto.'));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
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
  onData: (items: TradeInDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colRef = collection(db, 'tradeIns');
  const q = query(colRef, where('status', 'in', TRADE_IN_STATUS_LIST));
  return onSnapshot(
    q,
    (snap) => {
      const items: TradeInDoc[] = snap.docs
        .map((d) => {
          const raw = d.data() as TradeInDoc;
          return {
            ...raw,
            id: raw.id || d.id,
            damageMarkers: Array.isArray(raw.damageMarkers) ? raw.damageMarkers : [],
            photoSlots: Array.isArray(raw.photoSlots) ? raw.photoSlots : [],
            isFrozen: Boolean(raw.isFrozen),
            frozenNote: typeof raw.frozenNote === 'string' ? raw.frozenNote : '',
          };
        })
        .sort((a, b) => tradeInTimestampToMillis(b.createdAt) - tradeInTimestampToMillis(a.createdAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'tradeIns');
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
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
    snap.docs.forEach((d) => {
      const data = d.data() as TradeInPhotoDoc;
      if (data.slot && ALLOWED_PHOTO_SLOTS.has(data.slot) && typeof data.dataUrl === 'string') {
        out[data.slot] = data.dataUrl;
      }
    });
    return out;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export interface CreateTradeInInput {
  company: TradeInCompany;
  sellerUid: string;
  sellerName: string;
  customerName: string;
  purchaseType: TradeInPurchaseType;
  purchasedModel: string;
  tradeInBrandModel: string;
  licensePlate: string;
  registrationDate: string; // YYYY-MM-DD
  mileageKm: number;
  fuelAndGearbox: string;
  vatRegime: TradeInVatRegime;
  isVgfReturn: boolean;
  isForScrapping: boolean;
  tireConditionPercent: number;
  hasSpareKey: boolean;
  tradeInOwner: string;
  damageMarkers: TradeInDamageMarker[];
  conditionNotes: string;
  proposedValue: number;
  customerSignature: string | null;
  photos: Partial<Record<TradeInPhotoSlotKey, string>>;
}

export async function createTradeInWithPhotos(input: CreateTradeInInput): Promise<TradeInDoc> {
  const tradeInId = generateTradeInId();
  const path = `tradeIns/${tradeInId}`;

  const regDate = input.registrationDate.trim().slice(0, 10);
  const parsedYear = Number.parseInt(regDate.slice(0, 4), 10);
  const registrationYear =
    Number.isFinite(parsedYear) && parsedYear >= 1950 && parsedYear <= 2030
      ? parsedYear
      : new Date().getFullYear();

  const sanitizedMarkers: TradeInDamageMarker[] = (input.damageMarkers || [])
    .slice(0, 30)
    .map((m, index) => ({
      id: String(m.id || `dmg_${index + 1}`).slice(0, 48),
      x: Math.max(0, Math.min(100, Math.round(Number(m.x) * 10) / 10)),
      y: Math.max(0, Math.min(100, Math.round(Number(m.y) * 10) / 10)),
      zone: String(m.zone || 'Carrozzeria').trim().slice(0, 80) || 'Carrozzeria',
      type:
        m.type === 'Ammaccatura' || m.type === 'Graffio' || m.type === 'Danno'
          ? m.type
          : 'Danno',
    }));

  const photoEntries = (Object.entries(input.photos || {}) as Array<[TradeInPhotoSlotKey, string]>)
    .filter(
      ([slot, dataUrl]) =>
        ALLOWED_PHOTO_SLOTS.has(slot) &&
        typeof dataUrl === 'string' &&
        dataUrl.length >= 30 &&
        dataUrl.length <= MAX_PHOTO_DATA_URL_LEN
    )
    .slice(0, 9);

  const photoSlots = photoEntries.map(([slot]) => slot);
  const cleanSignature =
    input.customerSignature &&
    input.customerSignature.length >= 30 &&
    input.customerSignature.length <= MAX_SIGNATURE_DATA_URL_LEN &&
    /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/.test(input.customerSignature)
      ? input.customerSignature
      : null;

  const cleanProposedValue = input.isForScrapping
    ? 0
    : Math.max(0, Math.min(10000000, Math.round(Number(input.proposedValue) || 0)));

  const cleanMileage = Math.max(0, Math.min(2000000, Math.round(Number(input.mileageKm) || 0)));
  const cleanTires = Math.max(0, Math.min(100, Math.round(Number(input.tireConditionPercent) || 0)));

  const docPayload = {
    id: tradeInId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    status: 'IN ATTESA' as const,
    company: input.company,
    sellerUid: input.sellerUid.trim().slice(0, 128),
    sellerName: input.sellerName.trim().slice(0, 120),
    customerName: input.customerName.trim().slice(0, 120),
    purchaseType: input.purchaseType,
    purchasedModel: input.purchasedModel.trim().slice(0, 140),
    tradeInBrandModel: input.tradeInBrandModel.trim().slice(0, 140),
    licensePlate: input.licensePlate.trim().toUpperCase().slice(0, 20),
    registrationDate: regDate,
    registrationYear,
    mileageKm: cleanMileage,
    fuelAndGearbox: input.fuelAndGearbox.trim().slice(0, 100),
    vatRegime: input.vatRegime,
    isVgfReturn: Boolean(input.isVgfReturn),
    isForScrapping: Boolean(input.isForScrapping),
    tireConditionPercent: cleanTires,
    hasSpareKey: Boolean(input.hasSpareKey),
    tradeInOwner: input.tradeInOwner.trim().slice(0, 120),
    damageMarkers: sanitizedMarkers,
    conditionNotes: input.conditionNotes.trim().slice(0, 1200),
    proposedValue: cleanProposedValue,
    customerSignature: cleanSignature,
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

  try {
    const batch = writeBatch(db);
    const parentRef = doc(db, 'tradeIns', tradeInId);
    batch.set(parentRef, docPayload);

    for (const [slot, dataUrl] of photoEntries) {
      const photoRef = doc(db, 'tradeIns', tradeInId, 'photos', slot);
      batch.set(photoRef, {
        slot,
        dataUrl,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();

    return {
      ...docPayload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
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
}): Promise<string> {
  const path = `tradeIns/${params.tradeInId}`;
  const certificateCode = generateCertificateCode();
  const cleanValue = Math.max(0, Math.min(10000000, Math.round(Number(params.certifiedValue) || 0)));

  try {
    const ref = doc(db, 'tradeIns', params.tradeInId);
    await updateDoc(ref, {
      status: 'CERTIFICATO',
      certifiedValue: cleanValue,
      managerNotes: params.managerNotes.trim().slice(0, 1500),
      certificateCode,
      certifiedAt: serverTimestamp(),
      certifiedByUid: params.certifiedByUid.trim().slice(0, 128),
      certifiedByName: params.certifiedByName.trim().slice(0, 120),
      updatedAt: serverTimestamp(),
    });
    return certificateCode;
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
  try {
    const ref = doc(db, 'tradeIns', params.tradeInId);
    await updateDoc(ref, {
      isFrozen: params.isFrozen,
      frozenNote: params.isFrozen ? params.frozenNote.trim().slice(0, 500) : '',
      frozenAt: params.isFrozen ? serverTimestamp() : null,
      frozenByName: params.isFrozen ? params.frozenByName.trim().slice(0, 120) : '',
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
    const batch = writeBatch(db);
    photosSnap.docs.forEach((photoDoc) => {
      batch.delete(photoDoc.ref);
    });
    batch.delete(doc(db, 'tradeIns', tradeInId));
    await batch.commit();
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
          updatedAt: raw.updatedAt,
        });
      } else {
        onData({ managerWhatsappNumber: '' });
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

export async function saveTradeInWhatsAppConfig(rawPhone: string): Promise<string> {
  const normalized = normalizeWhatsAppDigits(rawPhone);
  if (normalized && (normalized.length < 8 || normalized.length > 15)) {
    throw new Error('Inserisci un numero WhatsApp valido (8-15 cifre, es. 393331234567).');
  }
  const path = 'appSettings/whatsapp';
  try {
    await setDoc(doc(db, 'appSettings', 'whatsapp'), {
      managerWhatsappNumber: normalized,
      updatedAt: serverTimestamp(),
    });
    return normalized;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function buildTradeInWhatsAppUrl(
  tradeIn: TradeInDoc,
  managerWhatsappNumber: string
): string {
  const cleanPhone = normalizeWhatsAppDigits(managerWhatsappNumber);
  const lines = [
    `*GRUPPO PALMUCCI — RICHIESTA CERTIFICAZIONE PERMUTA*`,
    `Azienda: ${tradeIn.company}`,
    `Venditore: ${tradeIn.sellerName}`,
    `Cliente: ${tradeIn.customerName}`,
    `Acquisto: ${tradeIn.purchaseType} · ${tradeIn.purchasedModel}`,
    `---`,
    `*Permuta:* ${tradeIn.tradeInBrandModel}`,
    `Targa: ${tradeIn.licensePlate} | Imm.: ${tradeIn.registrationDate}`,
    `Km: ${formatItalianNumber(tradeIn.mileageKm, 0)} km | ${tradeIn.fuelAndGearbox}`,
    `Regime IVA: ${tradeIn.vatRegime}${tradeIn.isVgfReturn ? ' | Rientro VGF' : ''}${tradeIn.isForScrapping ? ' | ROTTAMAZIONE' : ''}`,
    `Pneumatici: ${tradeIn.tireConditionPercent}% | Doppia chiave: ${tradeIn.hasSpareKey ? 'Sì' : 'No'}`,
    `Danni segnalati: ${tradeIn.damageMarkers.length} | Foto allegate: ${tradeIn.photoCount}/9`,
    `Valore proposto: ${formatEuro(tradeIn.proposedValue)}`,
    tradeIn.status === 'CERTIFICATO' && tradeIn.certificateCode
      ? `*CERTIFICATO UFFICIALE:* ${formatEuro(tradeIn.certifiedValue ?? 0)} (Cod. ${tradeIn.certificateCode})`
      : `Stato: IN ATTESA DI CERTIFICAZIONE RESP. USATO`,
  ];

  const text = encodeURIComponent(lines.join('\n'));
  return cleanPhone ? `https://wa.me/${cleanPhone}?text=${text}` : `https://wa.me/?text=${text}`;
}
