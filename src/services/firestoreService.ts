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
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { LocalPortalStore } from './localStore';
import type { User } from 'firebase/auth';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  BRAND_PRESETS,
  DEALERSHIP_ID,
  DEFAULT_SETTINGS,
  FORMULA_ORDER,
  USED_BRAND_IDS,
} from '../constants/packages';
import fiatSeedData from '../data/fiatNovember2026.json';
import usedSeedData from '../data/usedNovember2026.json';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  BrandDoc,
  DealershipSettingsDoc,
  FinancingTableDoc,
  FormulaCode,
  RowCounts,
  TableRowMap,
  UsedMacroFormula,
  UserProfileDoc,
  UserRole,
} from '../types';

const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

export function slugifyBrandId(rawName: string): string {
  const cleaned = rawName
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return cleaned || `brand-${Date.now()}`;
}

function sanitizeColor(hex: string): string {
  return HEX_COLOR_PATTERN.test(hex.trim()) ? hex.trim().toUpperCase() : '#B00014';
}

function sanitizeTablePayload(headers: string[], rows: TableRowMap[]): {
  headers: string[];
  rows: TableRowMap[];
} {
  const safeHeaders = headers
    .slice(0, 30)
    .map((h, i) => String(h ?? '').trim().slice(0, 100) || `COLONNA ${i + 1}`);
  if (safeHeaders.length === 0) {
    safeHeaders.push('MODELLO');
  }
  const safeRows = rows.slice(0, 1500).map((row) => {
    const out: TableRowMap = {};
    safeHeaders.forEach((_, idx) => {
      out[String(idx)] = String(row[String(idx)] ?? '').trim().slice(0, 300);
    });
    return out;
  });
  return { headers: safeHeaders, rows: safeRows };
}

export async function checkIsAdmin(user: User): Promise<boolean> {
  if (!user.emailVerified) return false;
  if (user.email?.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncUserProfile(user: User, isManager: boolean): Promise<UserProfileDoc | null> {
  if (!user.emailVerified || !user.email) {
    return null;
  }
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  try {
    const snap = await getDoc(ref);
    const displayName = (user.displayName || user.email.split('@')[0] || 'Utente').trim().slice(0, 100);
    if (!snap.exists()) {
      const role: UserRole = isManager ? 'manager' : 'seller';
      await setDoc(ref, {
        uid: user.uid,
        email: user.email.slice(0, 254),
        displayName,
        role,
        dealershipId: DEALERSHIP_ID,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return {
        uid: user.uid,
        email: user.email,
        displayName,
        role,
        dealershipId: DEALERSHIP_ID,
      };
    }
    return snap.data() as UserProfileDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeBrands(
  onData: (brands: BrandDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'brands';
  const q = query(collection(db, 'brands'), where('dealershipId', '==', DEALERSHIP_ID));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => d.data() as BrandDoc)
        .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999) || a.name.localeCompare(b.name));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export function subscribeBrandTables(
  brandId: string,
  onData: (tables: Partial<Record<FormulaCode, FinancingTableDoc>>) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `brands/${brandId}/tables`;
  const q = query(
    collection(db, 'brands', brandId, 'tables'),
    where('dealershipId', '==', DEALERSHIP_ID),
    where('brandId', '==', brandId)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const map: Partial<Record<FormulaCode, FinancingTableDoc>> = {};
      snapshot.docs.forEach((d) => {
        const data = d.data() as FinancingTableDoc;
        map[data.formula] = data;
      });
      onData(map);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export function subscribeDealershipSettings(
  onData: (settings: DealershipSettingsDoc) => void
): Unsubscribe {
  const path = 'settings/dealership';
  const ref = doc(db, 'settings', 'dealership');
  return onSnapshot(
    ref,
    (snap) => {
      if (snap.exists()) {
        const remote = snap.data() as Partial<DealershipSettingsDoc>;
        onData({
          ...DEFAULT_SETTINGS,
          ...remote,
          avveraUrl: remote.avveraUrl?.trim()
            ? remote.avveraUrl
            : DEFAULT_SETTINGS.avveraUrl,
        });
      } else {
        onData(DEFAULT_SETTINGS);
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        onData(DEFAULT_SETTINGS);
      }
    }
  );
}

export async function saveDealershipSettings(
  settings: Omit<DealershipSettingsDoc, 'updatedBy' | 'updatedAt'>
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Utente non autenticato.');
  const path = 'settings/dealership';
  const ref = doc(db, 'settings', 'dealership');
  const payload = {
    dealershipName: settings.dealershipName.trim().slice(0, 100) || DEFAULT_SETTINGS.dealershipName,
    stellantisUrl: settings.stellantisUrl.trim().slice(0, 300),
    deutscheBankUrl: settings.deutscheBankUrl.trim().slice(0, 300),
    insideaUrl: settings.insideaUrl.trim().slice(0, 300),
    avveraUrl: (settings.avveraUrl ?? DEFAULT_SETTINGS.avveraUrl ?? '').trim().slice(0, 300),
    insuranceDriveUrl: settings.insuranceDriveUrl.trim().slice(0, 400),
    updatedBy: currentUser.uid,
    updatedAt: serverTimestamp(),
  };
  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertBrand(input: {
  id?: string;
  name: string;
  accentColor: string;
  periodLabel: string;
  sortOrder: number;
  active?: boolean;
}): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Utente non autenticato.');

  const brandId = input.id && ID_PATTERN.test(input.id) ? input.id : slugifyBrandId(input.name);
  const path = `brands/${brandId}`;
  const ref = doc(db, 'brands', brandId);

  try {
    const snap = await getDoc(ref);
    const name = input.name.trim().toUpperCase().slice(0, 60);
    const accentColor = sanitizeColor(input.accentColor);
    const periodLabel = input.periodLabel.trim().slice(0, 60) || 'Listino Attivo';
    const sortOrder = Math.max(0, Math.min(1000, Number(input.sortOrder) || 0));
    const active = input.active ?? true;

    if (snap.exists()) {
      await updateDoc(ref, {
        name,
        accentColor,
        periodLabel,
        sortOrder,
        active,
        updatedBy: currentUser.uid,
        updatedByEmail: deleteField(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: brandId,
        name,
        accentColor,
        periodLabel,
        dealershipId: DEALERSHIP_ID,
        sortOrder,
        active,
        rowCounts: { L: 0, V: 0, D: 0, E: 0 },
        updatedBy: currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return brandId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteBrandAndTables(brandId: string): Promise<void> {
  const path = `brands/${brandId}`;
  try {
    for (const formula of FORMULA_ORDER) {
      const tRef = doc(db, 'brands', brandId, 'tables', formula);
      const tSnap = await getDoc(tRef);
      if (tSnap.exists()) {
        await deleteDoc(tRef);
      }
    }
    await deleteDoc(doc(db, 'brands', brandId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveFormulaTables(params: {
  brandId: string;
  periodLabel: string;
  sourceFileName: string;
  tables: Partial<Record<FormulaCode, { headers: string[]; rows: TableRowMap[] }>>;
}): Promise<RowCounts> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Utente non autenticato.');

  const brandRef = doc(db, 'brands', params.brandId);
  const path = `brands/${params.brandId}/tables`;

  try {
    let brandSnap = await getDoc(brandRef);
    let existingBrand: BrandDoc;
    if (!brandSnap.exists()) {
      const preset = BRAND_PRESETS.find((p) => p.id === params.brandId);
      const isUsedStd = params.brandId === USED_BRAND_IDS.STANDARD;
      const isUsedPromo = params.brandId === USED_BRAND_IDS.PROMO;
      const fallbackName = isUsedStd
        ? 'USATO · FORMULA STANDARD'
        : isUsedPromo
          ? 'USATO · FORMULA PROMO PALMUCCI'
          : (preset?.name || params.brandId).toUpperCase().slice(0, 60);
      const fallbackColor = sanitizeColor(
        isUsedStd ? '#0B1F42' : isUsedPromo ? '#B00014' : preset?.accentColor || '#1E293B'
      );
      const initialPeriod = params.periodLabel.trim().slice(0, 60) || 'Listino Attivo';
      await setDoc(brandRef, {
        id: params.brandId,
        name: fallbackName,
        accentColor: fallbackColor,
        periodLabel: initialPeriod,
        dealershipId: DEALERSHIP_ID,
        sortOrder: isUsedStd ? 901 : isUsedPromo ? 902 : 90,
        active: true,
        rowCounts: { L: 0, V: 0, D: 0, E: 0 },
        updatedBy: currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      brandSnap = await getDoc(brandRef);
      existingBrand = brandSnap.data() as BrandDoc;
    } else {
      existingBrand = brandSnap.data() as BrandDoc;
    }
    const nextRowCounts: RowCounts = {
      L: existingBrand.rowCounts?.L ?? 0,
      V: existingBrand.rowCounts?.V ?? 0,
      D: existingBrand.rowCounts?.D ?? 0,
      E: existingBrand.rowCounts?.E ?? 0,
    };

    const safePeriod = params.periodLabel.trim().slice(0, 60) || existingBrand.periodLabel;
    const safeFile = params.sourceFileName.trim().slice(0, 160) || 'Importazione Excel';

    const formulasToWrite = (Object.keys(params.tables) as FormulaCode[]).filter((code) => {
      const entry = params.tables[code];
      return entry && entry.headers.length > 0;
    });

    for (const formula of formulasToWrite) {
      const ref = doc(db, 'brands', params.brandId, 'tables', formula);
      const snap = await getDoc(ref);
      const raw = params.tables[formula]!;
      const { headers, rows } = sanitizeTablePayload(raw.headers, raw.rows);
      nextRowCounts[formula] = rows.length;

      if (snap.exists()) {
        await updateDoc(ref, {
          periodLabel: safePeriod,
          headers,
          rows,
          rowCount: rows.length,
          sourceFileName: safeFile,
          updatedBy: currentUser.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          brandId: params.brandId,
          formula,
          dealershipId: DEALERSHIP_ID,
          periodLabel: safePeriod,
          headers,
          rows,
          rowCount: rows.length,
          sourceFileName: safeFile,
          updatedBy: currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await updateDoc(brandRef, {
      periodLabel: safePeriod,
      rowCounts: nextRowCounts,
      updatedBy: currentUser.uid,
      updatedByEmail: deleteField(),
      updatedAt: serverTimestamp(),
    });

    return nextRowCounts;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedFiatNovember2026(): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Utente non autenticato.');

  const brandId = 'fiat';
  const brandRef = doc(db, 'brands', brandId);
  const path = 'brands/fiat';

  try {
    const seed = fiatSeedData as Record<FormulaCode, { headers: string[]; rows: TableRowMap[] }>;
    const rowCounts: RowCounts = {
      L: seed.L.rows.length,
      V: seed.V.rows.length,
      D: seed.D.rows.length,
      E: seed.E.rows.length,
    };

    const brandSnap = await getDoc(brandRef);
    const brandAlreadyExists = brandSnap.exists();

    // Ensure parent brand document exists BEFORE reading or writing subcollection tables
    if (brandAlreadyExists) {
      await updateDoc(brandRef, {
        name: 'FIAT',
        accentColor: '#B00014',
        periodLabel: 'Novembre 2026',
        sortOrder: 0,
        active: true,
        rowCounts,
        updatedBy: currentUser.uid,
        updatedByEmail: deleteField(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(brandRef, {
        id: brandId,
        name: 'FIAT',
        accentColor: '#B00014',
        periodLabel: 'Novembre 2026',
        dealershipId: DEALERSHIP_ID,
        sortOrder: 0,
        active: true,
        rowCounts,
        updatedBy: currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    for (const formula of FORMULA_ORDER) {
      const ref = doc(db, 'brands', brandId, 'tables', formula);
      const { headers, rows } = sanitizeTablePayload(seed[formula].headers, seed[formula].rows);
      const tableExists = brandAlreadyExists ? (await getDoc(ref)).exists() : false;

      if (tableExists) {
        await updateDoc(ref, {
          periodLabel: 'Novembre 2026',
          headers,
          rows,
          rowCount: rows.length,
          sourceFileName: '11_TABELLE_FIAT_NOVEMBRE_2026.html',
          updatedBy: currentUser.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          brandId,
          formula,
          dealershipId: DEALERSHIP_ID,
          periodLabel: 'Novembre 2026',
          headers,
          rows,
          rowCount: rows.length,
          sourceFileName: '11_TABELLE_FIAT_NOVEMBRE_2026.html',
          updatedBy: currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedUsedNovember2026(): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Utente non autenticato.');

  const seed = usedSeedData as Record<
    UsedMacroFormula,
    Record<FormulaCode, { headers: string[]; rows: TableRowMap[] }>
  >;

  const targets: Array<{
    macro: UsedMacroFormula;
    brandId: string;
    name: string;
    accentColor: string;
    sortOrder: number;
  }> = [
    {
      macro: 'STANDARD',
      brandId: USED_BRAND_IDS.STANDARD,
      name: 'USATO · FORMULA STANDARD',
      accentColor: '#0B1F42',
      sortOrder: 901,
    },
    {
      macro: 'PROMO',
      brandId: USED_BRAND_IDS.PROMO,
      name: 'USATO · FORMULA PROMO PALMUCCI',
      accentColor: '#B00014',
      sortOrder: 902,
    },
  ];

  for (const target of targets) {
    const brandRef = doc(db, 'brands', target.brandId);
    const path = `brands/${target.brandId}`;
    try {
      const formulaSeed = seed[target.macro];
      const rowCounts: RowCounts = {
        L: formulaSeed.L.rows.length,
        V: formulaSeed.V.rows.length,
        D: formulaSeed.D.rows.length,
        E: formulaSeed.E.rows.length,
      };

      const brandSnap = await getDoc(brandRef);
      const brandAlreadyExists = brandSnap.exists();

      if (brandAlreadyExists) {
        await updateDoc(brandRef, {
          name: target.name,
          accentColor: target.accentColor,
          periodLabel: 'Novembre 2026',
          sortOrder: target.sortOrder,
          active: true,
          rowCounts,
          updatedBy: currentUser.uid,
          updatedByEmail: deleteField(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(brandRef, {
          id: target.brandId,
          name: target.name,
          accentColor: target.accentColor,
          periodLabel: 'Novembre 2026',
          dealershipId: DEALERSHIP_ID,
          sortOrder: target.sortOrder,
          active: true,
          rowCounts,
          updatedBy: currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      for (const formula of FORMULA_ORDER) {
        const ref = doc(db, 'brands', target.brandId, 'tables', formula);
        const { headers, rows } = sanitizeTablePayload(
          formulaSeed[formula].headers,
          formulaSeed[formula].rows
        );
        const tableExists = brandAlreadyExists ? (await getDoc(ref)).exists() : false;

        if (tableExists) {
          await updateDoc(ref, {
            periodLabel: 'Novembre 2026',
            headers,
            rows,
            rowCount: rows.length,
            sourceFileName: 'ASSISTENTE_VENDITE_USATO_NOVEMBRE_2026.html',
            updatedBy: currentUser.uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(ref, {
            brandId: target.brandId,
            formula,
            dealershipId: DEALERSHIP_ID,
            periodLabel: 'Novembre 2026',
            headers,
            rows,
            rowCount: rows.length,
            sourceFileName: 'ASSISTENTE_VENDITE_USATO_NOVEMBRE_2026.html',
            updatedBy: currentUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}

export async function syncLocalStoreToCloud(local: LocalPortalStore): Promise<void> {
  for (const deletedId of local.deletedBrandIds) {
    const snap = await getDoc(doc(db, 'brands', deletedId));
    if (snap.exists()) {
      await deleteBrandAndTables(deletedId);
    }
  }

  for (const brand of Object.values(local.brands)) {
    if (local.deletedBrandIds.includes(brand.id)) continue;
    await upsertBrand({
      id: brand.id,
      name: brand.name,
      accentColor: brand.accentColor,
      periodLabel: brand.periodLabel,
      sortOrder: brand.sortOrder,
      active: brand.active,
    });
  }

  for (const [brandId, formulaMap] of Object.entries(local.tables)) {
    if (local.deletedBrandIds.includes(brandId) || !formulaMap) continue;
    const entries: Partial<Record<FormulaCode, { headers: string[]; rows: TableRowMap[] }>> = {};
    let periodLabel = local.brands[brandId]?.periodLabel || 'Listino Attivo';
    let sourceFileName = 'Importazione Excel';

    for (const formula of FORMULA_ORDER) {
      const table = formulaMap[formula];
      if (table) {
        entries[formula] = { headers: table.headers, rows: table.rows };
        periodLabel = table.periodLabel || periodLabel;
        sourceFileName = table.sourceFileName || sourceFileName;
      }
    }

    if (Object.keys(entries).length > 0) {
      await saveFormulaTables({
        brandId,
        periodLabel,
        sourceFileName,
        tables: entries,
      });
    }
  }

  if (local.settings) {
    await saveDealershipSettings({
      dealershipName: local.settings.dealershipName,
      stellantisUrl: local.settings.stellantisUrl,
      deutscheBankUrl: local.settings.deutscheBankUrl,
      insideaUrl: local.settings.insideaUrl,
      insuranceDriveUrl: local.settings.insuranceDriveUrl,
    });
  }
}

export async function listTeamUsers(): Promise<UserProfileDoc[]> {
  const path = 'users';
  try {
    const snap = await getDocs(collection(db, 'users'));
    return snap.docs
      .map((d) => d.data() as UserProfileDoc)
      .sort((a, b) => a.email.localeCompare(b.email));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function setTeamUserRole(targetUser: UserProfileDoc, makeManager: boolean): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Utente non autenticato.');

  const path = `users/${targetUser.uid}`;
  try {
    const userRef = doc(db, 'users', targetUser.uid);
    const adminRef = doc(db, 'admins', targetUser.uid);
    const adminSnap = await getDoc(adminRef);

    const batch = writeBatch(db);
    batch.update(userRef, {
      role: makeManager ? 'manager' : 'seller',
      updatedAt: serverTimestamp(),
    });

    if (makeManager && !adminSnap.exists()) {
      batch.set(adminRef, {
        uid: targetUser.uid,
        email: targetUser.email.slice(0, 254),
        grantedBy: currentUser.uid,
        createdAt: serverTimestamp(),
      });
    } else if (!makeManager && adminSnap.exists()) {
      batch.delete(adminRef);
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
