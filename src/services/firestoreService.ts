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
import type { User } from 'firebase/auth';
import {
  ALL_SUITE_APPS,
  BOOTSTRAPPED_ADMIN_EMAIL,
  BRAND_PRESETS,
  DEALERSHIP_ID,
  DEFAULT_SETTINGS,
  FORMULA_ORDER,
  SEDI_OPTIONS,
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
  RoleInviteDoc,
  RowCounts,
  SuiteAppId,
  SuiteRole,
  TableRowMap,
  UsedMacroFormula,
  UserProfileDoc,
} from '../types';
import type { LocalPortalStore } from './localStore';

const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

const VALID_SUITE_ROLES: SuiteRole[] = [
  'admin',
  'titolare',
  'direttore_amministrativo',
  'direttore_amministrativo_nuova4m',
  'referente_bdc',
  'resp_nuovo',
  'resp_usato',
  'venditore_nuovo',
  'venditore_usato',
  'venditore',
  'back_office',
  'back_office_palmucci',
  'back_office_nuova4m',
];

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

function sanitizeAllowedApps(apps: SuiteAppId[]): SuiteAppId[] {
  const unique = Array.from(new Set(apps)).filter((a): a is SuiteAppId =>
    ALL_SUITE_APPS.includes(a)
  );
  return unique.slice(0, 10);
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

export function isBootstrappedAdminEmail(email?: string | null): boolean {
  return (email ?? '').trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
}

export async function checkIsAdmin(user: User): Promise<boolean> {
  if (isBootstrappedAdminEmail(user.email)) {
    return Boolean(user.emailVerified);
  }
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch {
    return false;
  }
}

/**
 * Synchronizes the logged-in user's Suite Madre profile (/users/{uid} and /staff_directory/{uid}).
 * - Bootstrapped admin (massi.canaccini@gmail.com) is automatically initialized/migrated to role: 'admin', active: true.
 * - Pre-authorized collaborators matching /role_invites (by exact email) inherit their role, sede, allowedApps, and active: true.
 * - Unknown self-registrations are created as active: false, allowedApps: [] until Admin approves them.
 */
export async function syncSuiteUserProfile(user: User): Promise<UserProfileDoc | null> {
  if (!user.email) {
    return null;
  }

  const normalizedEmail = user.email.trim().toLowerCase();
  const tokenEmail = user.email.trim();
  const isOwnerAdmin = isBootstrappedAdminEmail(tokenEmail) && Boolean(user.emailVerified);
  const userRef = doc(db, 'users', user.uid);
  const staffRef = doc(db, 'staff_directory', user.uid);
  const fallbackName = (user.displayName || tokenEmail.split('@')[0] || 'Collaboratore')
    .trim()
    .slice(0, 120);

  try {
    const [userSnap, staffSnap] = await Promise.all([getDoc(userRef), getDoc(staffRef)]);

    // 1. Existing user profile
    if (userSnap.exists()) {
      const raw = userSnap.data() as Record<string, unknown>;
      const rawRole = String(raw.role ?? '');
      const hasValidSuiteSchema =
        VALID_SUITE_ROLES.includes(rawRole as SuiteRole) &&
        typeof raw.active === 'boolean' &&
        Array.isArray(raw.allowedApps) &&
        typeof raw.canManageExcel === 'boolean' &&
        typeof raw.sede === 'string' &&
        typeof raw.inviteId === 'string';

      // Auto-migrate Massimiliano's legacy 'manager' doc to full Suite Madre admin schema
      if (isOwnerAdmin && (!hasValidSuiteSchema || rawRole !== 'admin' || raw.active !== true)) {
        const displayName =
          typeof raw.displayName === 'string' && raw.displayName.trim()
            ? raw.displayName.trim().slice(0, 120)
            : 'Massimiliano Canaccini';
        const sede =
          typeof raw.sede === 'string' && raw.sede.trim()
            ? raw.sede.trim().slice(0, 80)
            : SEDI_OPTIONS[0];
        await updateDoc(userRef, {
          displayName,
          role: 'admin',
          sede,
          allowedApps: ALL_SUITE_APPS,
          canManageExcel: true,
          active: true,
          inviteId: typeof raw.inviteId === 'string' ? raw.inviteId : '',
          updatedAt: serverTimestamp(),
        });

        if (!staffSnap.exists()) {
          await setDoc(staffRef, {
            uid: user.uid,
            displayName,
            role: 'admin',
            sede,
            inviteId: '',
            active: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(staffRef, {
            displayName,
            role: 'admin',
            sede,
            active: true,
            inviteId: '',
            updatedAt: serverTimestamp(),
          });
        }

        const refreshed = await getDoc(userRef);
        return refreshed.data() as UserProfileDoc;
      }

      // Ensure staff_directory entry exists for existing users
      const profile = raw as unknown as UserProfileDoc;
      if (!staffSnap.exists() && hasValidSuiteSchema) {
        try {
          await setDoc(staffRef, {
            uid: user.uid,
            displayName: profile.displayName || fallbackName,
            role: profile.role,
            sede: profile.sede || SEDI_OPTIONS[0],
            inviteId: profile.inviteId || '',
            active: Boolean(profile.active),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Non-fatal if staff entry requires admin update
        }
      }

      return profile;
    }

    // 2. First-time Bootstrapped Admin profile creation
    if (isOwnerAdmin) {
      const displayName =
        user.displayName && user.displayName.trim().length > 0
          ? user.displayName.trim().slice(0, 120)
          : 'Massimiliano Canaccini';
      const payload = {
        uid: user.uid,
        email: normalizedEmail.slice(0, 254),
        displayName,
        role: 'admin' as SuiteRole,
        sede: SEDI_OPTIONS[0],
        dealershipId: DEALERSHIP_ID,
        allowedApps: ALL_SUITE_APPS,
        canManageExcel: true,
        active: true,
        inviteId: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, payload);
      if (!staffSnap.exists()) {
        await setDoc(staffRef, {
          uid: user.uid,
          displayName,
          role: 'admin',
          sede: SEDI_OPTIONS[0],
          inviteId: '',
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      const createdSnap = await getDoc(userRef);
      return createdSnap.data() as UserProfileDoc;
    }

    // 3. First-time Collaborator: check pre-authorized /role_invites matching exact email
    let matchedInvite: RoleInviteDoc | null = null;
    try {
      const inviteQuery = query(
        collection(db, 'role_invites'),
        where('email', '==', normalizedEmail)
      );
      const inviteSnap = await getDocs(inviteQuery);
      if (!inviteSnap.empty) {
        matchedInvite = inviteSnap.docs[0].data() as RoleInviteDoc;
      }
    } catch {
      // No invite found or permission fallback -> create pending profile
      matchedInvite = null;
    }

    if (matchedInvite) {
      const displayName = (matchedInvite.displayName || fallbackName).trim().slice(0, 120);
      const sede = (matchedInvite.sede || SEDI_OPTIONS[0]).trim().slice(0, 80);
      const allowedApps = sanitizeAllowedApps(matchedInvite.allowedApps || []);
      const canManageExcel = Boolean(matchedInvite.canManageExcel);

      const userPayload: Record<string, unknown> = {
        uid: user.uid,
        email: normalizedEmail.slice(0, 254),
        displayName,
        role: matchedInvite.role,
        sede,
        dealershipId: DEALERSHIP_ID,
        allowedApps,
        canManageExcel,
        active: true,
        inviteId: matchedInvite.id,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (matchedInvite.telefono && matchedInvite.telefono.trim()) {
        userPayload.telefono = matchedInvite.telefono.trim().slice(0, 32);
      }

      await setDoc(userRef, userPayload);
      await setDoc(staffRef, {
        uid: user.uid,
        displayName,
        role: matchedInvite.role,
        sede,
        inviteId: matchedInvite.id,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const createdSnap = await getDoc(userRef);
      return createdSnap.data() as UserProfileDoc;
    }

    // 4. Uninvited self-registration: locked pending Admin authorization
    await setDoc(userRef, {
      uid: user.uid,
      email: normalizedEmail.slice(0, 254),
      displayName: fallbackName,
      role: 'venditore',
      sede: SEDI_OPTIONS[0],
      dealershipId: DEALERSHIP_ID,
      allowedApps: [],
      canManageExcel: false,
      active: false,
      inviteId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (!staffSnap.exists()) {
      await setDoc(staffRef, {
        uid: user.uid,
        displayName: fallbackName,
        role: 'venditore',
        sede: SEDI_OPTIONS[0],
        inviteId: '',
        active: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const pendingSnap = await getDoc(userRef);
    return pendingSnap.data() as UserProfileDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }
}

export function subscribeOwnUserProfile(
  uid: string,
  onData: (profile: UserProfileDoc | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      onData(snap.exists() ? (snap.data() as UserProfileDoc) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

// ============================================================================
// Admin-only Suite Madre User & Role Invite Management
// ============================================================================

export function subscribeAllUsers(
  onData: (users: UserProfileDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'users';
  return onSnapshot(
    collection(db, 'users'),
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => d.data() as UserProfileDoc)
        .sort((a, b) => {
          if (a.active !== b.active) return a.active ? 1 : -1; // Pending users first
          return (a.displayName || a.email).localeCompare(b.displayName || b.email);
        });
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

export function subscribeRoleInvites(
  onData: (invites: RoleInviteDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'role_invites';
  return onSnapshot(
    collection(db, 'role_invites'),
    (snapshot) => {
      const items = snapshot.docs
        .map((d) => d.data() as RoleInviteDoc)
        .sort((a, b) => a.email.localeCompare(b.email));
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

export async function createOrUpdateRoleInvite(input: {
  id?: string;
  email: string;
  displayName: string;
  role: SuiteRole;
  sede: string;
  allowedApps: SuiteAppId[];
  canManageExcel: boolean;
  telefono?: string;
}): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Utente non autenticato.');

  const cleanEmail = input.email.trim().toLowerCase().slice(0, 254);
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Inserisci un indirizzo email aziendale valido.');
  }

  const displayName = input.displayName.trim().slice(0, 120) || cleanEmail.split('@')[0];
  const sede = input.sede.trim().slice(0, 80) || SEDI_OPTIONS[0];
  const allowedApps = sanitizeAllowedApps(input.allowedApps);
  const canManageExcel = input.role === 'admin' ? true : Boolean(input.canManageExcel);
  const telefono = (input.telefono ?? '').trim().slice(0, 32);

  try {
    // Check if an invite already exists for this email when creating
    let targetId = input.id && ID_PATTERN.test(input.id) ? input.id : '';
    if (!targetId) {
      const existingQ = query(collection(db, 'role_invites'), where('email', '==', cleanEmail));
      const existingSnap = await getDocs(existingQ);
      if (!existingSnap.empty) {
        targetId = existingSnap.docs[0].id;
      } else {
        targetId = `inv_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      }
    }

    const ref = doc(db, 'role_invites', targetId);
    const snap = await getDoc(ref);

    if (snap.exists()) {
      const updatePayload: Record<string, unknown> = {
        displayName,
        role: input.role,
        sede,
        allowedApps,
        canManageExcel,
        updatedAt: serverTimestamp(),
      };
      if (telefono) {
        updatePayload.telefono = telefono;
      } else {
        updatePayload.telefono = '';
      }
      await updateDoc(ref, updatePayload);
    } else {
      const createPayload: Record<string, unknown> = {
        id: targetId,
        email: cleanEmail,
        displayName,
        role: input.role,
        sede,
        allowedApps,
        canManageExcel,
        createdByUid: currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (telefono) {
        createPayload.telefono = telefono;
      }
      await setDoc(ref, createPayload);
    }

    return targetId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'role_invites');
  }
}

export async function deleteRoleInvite(inviteId: string): Promise<void> {
  const path = `role_invites/${inviteId}`;
  try {
    await deleteDoc(doc(db, 'role_invites', inviteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateManagedUser(
  targetUser: UserProfileDoc,
  patch: {
    displayName: string;
    role: SuiteRole;
    sede: string;
    allowedApps: SuiteAppId[];
    canManageExcel: boolean;
    active: boolean;
    telefono?: string;
  }
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Utente non autenticato.');

  const isTargetOwnerAdmin = isBootstrappedAdminEmail(targetUser.email);
  const safeRole: SuiteRole = isTargetOwnerAdmin ? 'admin' : patch.role;
  const safeActive = isTargetOwnerAdmin ? true : Boolean(patch.active);
  const safeApps = isTargetOwnerAdmin ? ALL_SUITE_APPS : sanitizeAllowedApps(patch.allowedApps);
  const safeExcel = isTargetOwnerAdmin || safeRole === 'admin' ? true : Boolean(patch.canManageExcel);
  const safeName = patch.displayName.trim().slice(0, 120) || targetUser.displayName;
  const safeSede = patch.sede.trim().slice(0, 80) || SEDI_OPTIONS[0];
  const safeTel = (patch.telefono ?? '').trim().slice(0, 32);

  const userRef = doc(db, 'users', targetUser.uid);
  const staffRef = doc(db, 'staff_directory', targetUser.uid);
  const adminRef = doc(db, 'admins', targetUser.uid);

  try {
    const [staffSnap, adminSnap] = await Promise.all([getDoc(staffRef), getDoc(adminRef)]);
    const batch = writeBatch(db);

    batch.update(userRef, {
      displayName: safeName,
      role: safeRole,
      sede: safeSede,
      allowedApps: safeApps,
      canManageExcel: safeExcel,
      active: safeActive,
      telefono: safeTel,
      updatedAt: serverTimestamp(),
    });

    if (staffSnap.exists()) {
      batch.update(staffRef, {
        displayName: safeName,
        role: safeRole,
        sede: safeSede,
        active: safeActive,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(staffRef, {
        uid: targetUser.uid,
        displayName: safeName,
        role: safeRole,
        sede: safeSede,
        inviteId: targetUser.inviteId || '',
        active: safeActive,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const shouldHaveAdminGrant = safeRole === 'admin' && safeActive;
    if (shouldHaveAdminGrant && !adminSnap.exists()) {
      batch.set(adminRef, {
        uid: targetUser.uid,
        email: targetUser.email.slice(0, 254),
        grantedBy: currentUser.uid,
        createdAt: serverTimestamp(),
      });
    } else if (!shouldHaveAdminGrant && adminSnap.exists() && !isTargetOwnerAdmin) {
      batch.delete(adminRef);
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${targetUser.uid}`);
  }
}

export async function deleteManagedUser(targetUser: UserProfileDoc): Promise<void> {
  if (isBootstrappedAdminEmail(targetUser.email)) {
    throw new Error('Non è possibile eliminare l’amministratore principale della Suite.');
  }
  const userRef = doc(db, 'users', targetUser.uid);
  const staffRef = doc(db, 'staff_directory', targetUser.uid);
  const adminRef = doc(db, 'admins', targetUser.uid);

  try {
    const [staffSnap, adminSnap] = await Promise.all([getDoc(staffRef), getDoc(adminRef)]);
    const batch = writeBatch(db);
    batch.delete(userRef);
    if (staffSnap.exists()) batch.delete(staffRef);
    if (adminSnap.exists()) batch.delete(adminRef);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${targetUser.uid}`);
  }
}

// ============================================================================
// Assistente Vendite: Brands, Tables & Settings
// ============================================================================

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
        const rawAvvera = remote.avveraUrl?.trim() || '';
        const normalizedAvveraUrl =
          !rawAvvera || /crea\.avverafinanziamenti\.it/i.test(rawAvvera)
            ? DEFAULT_SETTINGS.avveraUrl
            : rawAvvera;
        onData({
          ...DEFAULT_SETTINGS,
          ...remote,
          avveraUrl: normalizedAvveraUrl,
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

export async function deleteFinancingTableRowAdmin(params: {
  brandId: string;
  formula: FormulaCode;
  rowIndex: number;
  periodLabel: string;
  allTables: Partial<Record<FormulaCode, FinancingTableDoc>>;
}): Promise<RowCounts> {
  const currentUser = auth.currentUser;
  if (!currentUser || !isBootstrappedAdminEmail(currentUser.email)) {
    throw new Error('Operazione consentita esclusivamente al titolare dell’utenza amministratore.');
  }

  const targetTable = params.allTables[params.formula];
  if (!targetTable) {
    throw new Error('Tabella finanziamenti non trovata.');
  }
  if (params.rowIndex < 0 || params.rowIndex >= targetTable.rows.length) {
    throw new Error('Indice riga non valido.');
  }

  const nextRows = targetTable.rows.filter((_, idx) => idx !== params.rowIndex);
  const brandSnap = await getDoc(doc(db, 'brands', params.brandId));

  const tablesPayload: Partial<Record<FormulaCode, { headers: string[]; rows: TableRowMap[] }>> = {};

  if (!brandSnap.exists()) {
    // Materialize all existing builtin/local formulas into cloud so no other formula tab is lost
    for (const code of FORMULA_ORDER) {
      const tbl = params.allTables[code];
      if (!tbl || tbl.headers.length === 0) continue;
      tablesPayload[code] = {
        headers: tbl.headers,
        rows: code === params.formula ? nextRows : tbl.rows,
      };
    }
  } else {
    tablesPayload[params.formula] = {
      headers: targetTable.headers,
      rows: nextRows,
    };
  }

  return saveFormulaTables({
    brandId: params.brandId,
    periodLabel: targetTable.periodLabel || params.periodLabel || 'Listino Attivo',
    sourceFileName: targetTable.sourceFileName || 'Modifica manuale amministratore',
    tables: tablesPayload,
  });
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
