import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  BackOfficeMonthClosureDoc,
  BackOfficeMonthClosureSection,
  BackOfficeSaleCompany,
  UserProfileDoc,
} from '../types';
import { isBootstrappedAdminEmail } from './firestoreService';
import { isBackOfficePalmucciContractsEmail } from '../constants/packages';

const BO_MONTH_CLOSURES_COLLECTION = 'backoffice_month_closures';

export const BO_MONTH_CLOSURE_SECTION_LABELS: Record<
  BackOfficeMonthClosureSection,
  { shortLabel: string; fullLabel: string; platformLabel: string }
> = {
  contratti_venduto: {
    shortLabel: 'Venduto Contratti',
    fullLabel: '1° Gestione Contratti · a) Venduto',
    platformLabel: '1° Gestione Contratti Back Office',
  },
  contratti_immatricolato: {
    shortLabel: 'Immatricolato',
    fullLabel: '1° Gestione Contratti · b) Immatricolato',
    platformLabel: '1° Gestione Contratti Back Office',
  },
  fi_venduto: {
    shortLabel: 'Finanziamenti Venduto',
    fullLabel: '2° Gestione Finanziamenti F.&I. · a) Venduto',
    platformLabel: '2° Gestione Finanziamenti F.&I. Manager',
  },
  fi_fatturato: {
    shortLabel: 'Finanziamenti Fatturato',
    fullLabel: '2° Gestione Finanziamenti F.&I. · b) Fatturato',
    platformLabel: '2° Gestione Finanziamenti F.&I. Manager',
  },
};

const ITALIAN_MONTHS = [
  'Gennaio',
  'Febbraio',
  'Marzo',
  'Aprile',
  'Maggio',
  'Giugno',
  'Luglio',
  'Agosto',
  'Settembre',
  'Ottobre',
  'Novembre',
  'Dicembre',
];

export function formatBackOfficeMonthLabel(ym: string): string {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) return ym;
  const [y, m] = ym.split('-');
  const idx = Number(m) - 1;
  return `${ITALIAN_MONTHS[idx] || m} ${y}`;
}

export function getCompanySlugForClosure(company: BackOfficeSaleCompany): string {
  return company === 'PALMUCCI SPA' ? 'palmucci_spa' : 'nuova_4m_srl';
}

export function getCompanyShortLabelForClosure(company: BackOfficeSaleCompany): string {
  return company === 'PALMUCCI SPA' ? 'Palmucci S.p.A.' : 'Nuova 4M S.r.l.';
}

export function getBackOfficeMonthClosureId(
  company: BackOfficeSaleCompany,
  section: BackOfficeMonthClosureSection,
  month: string
): string {
  return `${getCompanySlugForClosure(company)}__${section}__${month}`;
}

export function isValidYearMonth(ym: string | null | undefined): ym is string {
  return typeof ym === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(ym.trim());
}

/**
 * Only the bootstrapped owner admin (massi.canaccini@gmail.com) can reopen a closed month.
 */
export function canReopenBackOfficeMonth(
  userProfile: Pick<UserProfileDoc, 'email' | 'active'> | null | undefined
): boolean {
  if (!userProfile || !userProfile.active) return false;
  return isBootstrappedAdminEmail(userProfile.email);
}

/**
 * Who can CLOSE a month:
 * - Platform 1 (contratti_venduto / contratti_immatricolato): Platform 1 operators for that company OR owner admin.
 * - Platform 2 (fi_venduto / fi_fatturato): F&I Manager (admin) OR owner admin.
 */
export function canCloseBackOfficeMonth(
  userProfile: Pick<UserProfileDoc, 'role' | 'email' | 'active'> | null | undefined,
  company: BackOfficeSaleCompany,
  section: BackOfficeMonthClosureSection
): boolean {
  if (!userProfile || !userProfile.active) return false;
  if (isBootstrappedAdminEmail(userProfile.email)) return true;

  if (section === 'fi_venduto' || section === 'fi_fatturato') {
    return userProfile.role === 'admin';
  }

  // Platform 1: contratti_venduto | contratti_immatricolato
  if (company === 'PALMUCCI SPA') {
    return (
      userProfile.role === 'back_office_palmucci' &&
      isBackOfficePalmucciContractsEmail(userProfile.email)
    );
  }
  return userProfile.role === 'back_office_nuova4m';
}

export function subscribeBackOfficeMonthClosures(
  company: BackOfficeSaleCompany,
  section: BackOfficeMonthClosureSection,
  onData: (items: BackOfficeMonthClosureDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, BO_MONTH_CLOSURES_COLLECTION),
    where('company', '==', company),
    where('section', '==', section)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as BackOfficeMonthClosureDoc)
        .sort((a, b) => b.month.localeCompare(a.month));
      onData(list);
    },
    (err) => {
      if (onError) onError(err);
      else handleFirestoreError(err, OperationType.LIST, BO_MONTH_CLOSURES_COLLECTION);
    }
  );
}

export async function isBackOfficeMonthClosedNow(
  company: BackOfficeSaleCompany,
  section: BackOfficeMonthClosureSection,
  month: string
): Promise<boolean> {
  if (!isValidYearMonth(month)) return false;
  const id = getBackOfficeMonthClosureId(company, section, month.trim());
  try {
    const snap = await getDoc(doc(db, BO_MONTH_CLOSURES_COLLECTION, id));
    if (!snap.exists()) return false;
    const data = snap.data() as Partial<BackOfficeMonthClosureDoc>;
    return data.closed === true;
  } catch {
    return false;
  }
}

export async function assertBackOfficeMonthOpen(
  company: BackOfficeSaleCompany,
  section: BackOfficeMonthClosureSection,
  month: string
): Promise<void> {
  if (!isValidYearMonth(month)) return;
  const closed = await isBackOfficeMonthClosedNow(company, section, month);
  if (closed) {
    const sectionLabel = BO_MONTH_CLOSURE_SECTION_LABELS[section].shortLabel;
    const companyLabel = getCompanyShortLabelForClosure(company);
    throw new Error(
      `Il mese ${formatBackOfficeMonthLabel(month)} per ${companyLabel} (${sectionLabel}) è CHIUSO: non è più possibile inserire, modificare, variare o eliminare alcuna scrittura. Solo Massimiliano Canaccini può riaprire il mese.`
    );
  }
}

function resolveActor(userProfile: UserProfileDoc): { uid: string; name: string } {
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
  return { uid, name };
}

export async function closeBackOfficeMonth(
  company: BackOfficeSaleCompany,
  section: BackOfficeMonthClosureSection,
  month: string,
  userProfile: UserProfileDoc,
  note = ''
): Promise<void> {
  const cleanMonth = month.trim();
  if (!isValidYearMonth(cleanMonth)) {
    throw new Error('Seleziona un mese valido (YYYY-MM) da chiudere.');
  }
  if (!canCloseBackOfficeMonth(userProfile, company, section)) {
    throw new Error('Non hai i permessi per chiudere questo mese.');
  }

  const id = getBackOfficeMonthClosureId(company, section, cleanMonth);
  const ref = doc(db, BO_MONTH_CLOSURES_COLLECTION, id);
  const actor = resolveActor(userProfile);
  const cleanNote = note.trim().slice(0, 300);

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const existingData = existingSnap.data() as Partial<BackOfficeMonthClosureDoc>;
      if (existingData.closed === true) {
        return;
      }
      await updateDoc(ref, {
        closed: true,
        note: cleanNote,
        closedByUid: actor.uid,
        closedByName: actor.name,
        closedAt: serverTimestamp(),
        updatedByUid: actor.uid,
        updatedByName: actor.name,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id,
        company,
        section,
        month: cleanMonth,
        closed: true,
        note: cleanNote,
        closedByUid: actor.uid,
        closedByName: actor.name,
        closedAt: serverTimestamp(),
        reopenedByUid: '',
        reopenedByName: '',
        reopenedAt: null,
        updatedByUid: actor.uid,
        updatedByName: actor.name,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${BO_MONTH_CLOSURES_COLLECTION}/${id}`);
  }
}

export async function reopenBackOfficeMonth(
  company: BackOfficeSaleCompany,
  section: BackOfficeMonthClosureSection,
  month: string,
  userProfile: UserProfileDoc,
  note = ''
): Promise<void> {
  const cleanMonth = month.trim();
  if (!isValidYearMonth(cleanMonth)) {
    throw new Error('Mese non valido.');
  }
  if (!canReopenBackOfficeMonth(userProfile)) {
    throw new Error(
      'Solo Massimiliano Canaccini può riaprire un mese chiuso.'
    );
  }

  const id = getBackOfficeMonthClosureId(company, section, cleanMonth);
  const ref = doc(db, BO_MONTH_CLOSURES_COLLECTION, id);
  const actor = resolveActor(userProfile);
  const cleanNote = note.trim().slice(0, 300);

  try {
    await updateDoc(ref, {
      closed: false,
      note: cleanNote,
      reopenedByUid: actor.uid,
      reopenedByName: actor.name,
      reopenedAt: serverTimestamp(),
      updatedByUid: actor.uid,
      updatedByName: actor.name,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${BO_MONTH_CLOSURES_COLLECTION}/${id}`);
  }
}
