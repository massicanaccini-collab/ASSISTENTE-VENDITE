import {
  Timestamp,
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
  BrandPeriodSummary,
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
import { isRemovedTestSellerName } from '../utils/sellerGrouping';

const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

const VALID_SUITE_ROLES: SuiteRole[] = [
  'admin',
  'titolare',
  'direttore_amministrativo',
  'direttore_amministrativo_nuova4m',
  'referente_bdc',
  'addetto_ritiro_permute',
  'resp_vendite_palmucci',
  'resp_vendite_nuova4m',
  'resp_veicoli_commerciali_palmucci',
  'resp_nuovo',
  'resp_usato',
  'resp_nuovo_nuova4m',
  'resp_usato_nuova4m',
  'venditore_palmucci',
  'venditore_nuova4m',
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

export function slugifyPeriodId(rawPeriodLabel: string): string {
  const cleaned = rawPeriodLabel
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return cleaned || `periodo-${Date.now()}`;
}

function periodTableDocId(periodId: string, formula: FormulaCode): string {
  return `${periodId}__${formula}`;
}

function normalizeSavedPeriods(raw: unknown): BrandPeriodSummary[] {
  if (!Array.isArray(raw)) return [];
  const out: BrandPeriodSummary[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' && ID_PATTERN.test(obj.id) ? obj.id.slice(0, 80) : '';
    const periodLabel =
      typeof obj.periodLabel === 'string' ? obj.periodLabel.trim().slice(0, 60) : '';
    if (!id || !periodLabel || seen.has(id)) continue;
    seen.add(id);
    const rc = (obj.rowCounts && typeof obj.rowCounts === 'object'
      ? obj.rowCounts
      : {}) as Record<string, unknown>;
    const toCount = (v: unknown) => {
      const n = Number(v);
      return Number.isFinite(n) && n >= 0 ? Math.min(1500, Math.floor(n)) : 0;
    };
    out.push({
      id,
      periodLabel,
      rowCounts: {
        L: toCount(rc.L),
        V: toCount(rc.V),
        D: toCount(rc.D),
        E: toCount(rc.E),
      },
      sourceFileName:
        typeof obj.sourceFileName === 'string'
          ? obj.sourceFileName.trim().slice(0, 160)
          : 'Importazione Excel',
      updatedAtIso:
        typeof obj.updatedAtIso === 'string' && obj.updatedAtIso.trim()
          ? obj.updatedAtIso.trim().slice(0, 40)
          : new Date().toISOString(),
    });
    if (out.length >= 48) break;
  }
  return out;
}

function upsertSavedPeriodList(
  existing: BrandPeriodSummary[],
  entry: BrandPeriodSummary,
  pinnedActivePeriodId?: string
): BrandPeriodSummary[] {
  const withoutCurrent = existing.filter((p) => p.id !== entry.id);
  const next = [entry, ...withoutCurrent];
  if (next.length <= 48) return next;
  // Keep newest 48 while ensuring the active period is never evicted
  const trimmed = next.slice(0, 48);
  if (pinnedActivePeriodId && !trimmed.some((p) => p.id === pinnedActivePeriodId)) {
    const pinned = next.find((p) => p.id === pinnedActivePeriodId);
    if (pinned) {
      trimmed[trimmed.length - 1] = pinned;
    }
  }
  return trimmed;
}

const selfPublishedListinoRevisions = new Set<string>();

export function isSelfPublishedListinoRevision(revision?: string | null): boolean {
  if (!revision) return false;
  return selfPublishedListinoRevisions.has(revision.trim());
}

export async function broadcastListinoPublished(label: string): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) return '';
  const revision = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const cleanLabel = label.trim().slice(0, 120) || 'Nuovo Listino';
  const nowIso = new Date().toISOString();
  selfPublishedListinoRevisions.add(revision);

  const ref = doc(db, 'settings', 'dealership');
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        listinoRevision: revision,
        listinoPublishedLabel: cleanLabel,
        listinoPublishedAtIso: nowIso,
        updatedBy: currentUser.uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        dealershipName: DEFAULT_SETTINGS.dealershipName,
        stellantisUrl: DEFAULT_SETTINGS.stellantisUrl,
        deutscheBankUrl: DEFAULT_SETTINGS.deutscheBankUrl,
        insideaUrl: DEFAULT_SETTINGS.insideaUrl,
        avveraUrl: DEFAULT_SETTINGS.avveraUrl ?? '',
        insuranceDriveUrl: DEFAULT_SETTINGS.insuranceDriveUrl,
        listinoRevision: revision,
        listinoPublishedLabel: cleanLabel,
        listinoPublishedAtIso: nowIso,
        updatedBy: currentUser.uid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-blocking: listino tables are already saved even if broadcast doc fails
  }
  return revision;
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
        const firstDoc = inviteSnap.docs[0];
        matchedInvite = {
          ...(firstDoc.data() as RoleInviteDoc),
          id: firstDoc.id,
        };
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
        .map((d) => {
          const raw = d.data() as Partial<UserProfileDoc>;
          const uid = d.id;
          const email = typeof raw.email === 'string' ? raw.email.trim() : '';
          const displayName =
            typeof raw.displayName === 'string' && raw.displayName.trim()
              ? raw.displayName.trim()
              : email.split('@')[0] || 'Collaboratore';
          const role =
            typeof raw.role === 'string' && VALID_SUITE_ROLES.includes(raw.role as SuiteRole)
              ? (raw.role as SuiteRole)
              : 'venditore';
          return {
            ...raw,
            uid,
            email,
            displayName,
            role,
            sede: typeof raw.sede === 'string' && raw.sede.trim() ? raw.sede.trim() : SEDI_OPTIONS[0],
            dealershipId: DEALERSHIP_ID,
            allowedApps: Array.isArray(raw.allowedApps)
              ? sanitizeAllowedApps(raw.allowedApps as SuiteAppId[])
              : [],
            canManageExcel: Boolean(raw.canManageExcel),
            active: Boolean(raw.active),
            inviteId: typeof raw.inviteId === 'string' ? raw.inviteId : '',
            telefono: typeof raw.telefono === 'string' ? raw.telefono : '',
          } as UserProfileDoc;
        })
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
        .map((d) => {
          const raw = d.data() as Partial<RoleInviteDoc>;
          const email = typeof raw.email === 'string' ? raw.email.trim() : '';
          const displayName =
            typeof raw.displayName === 'string' && raw.displayName.trim()
              ? raw.displayName.trim()
              : email.split('@')[0] || 'Collaboratore';
          const role =
            typeof raw.role === 'string' && VALID_SUITE_ROLES.includes(raw.role as SuiteRole)
              ? (raw.role as SuiteRole)
              : 'venditore';
          return {
            ...raw,
            id: d.id,
            email,
            displayName,
            role,
            sede: typeof raw.sede === 'string' && raw.sede.trim() ? raw.sede.trim() : SEDI_OPTIONS[0],
            allowedApps: Array.isArray(raw.allowedApps)
              ? sanitizeAllowedApps(raw.allowedApps as SuiteAppId[])
              : [],
            canManageExcel: Boolean(raw.canManageExcel),
            telefono: typeof raw.telefono === 'string' ? raw.telefono : '',
          } as RoleInviteDoc;
        })
        .sort((a, b) => (a.email || '').localeCompare(b.email || ''));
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

const ROLE_INVITE_ID_PATTERN = /^[^/]+$/;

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
  const safeRole: SuiteRole = VALID_SUITE_ROLES.includes(input.role) ? input.role : 'venditore';
  const allowedApps = sanitizeAllowedApps(input.allowedApps);
  const canManageExcel = safeRole === 'admin' ? true : Boolean(input.canManageExcel);
  const telefono = (input.telefono ?? '').trim().slice(0, 32);

  try {
    const rawInputId = typeof input.id === 'string' ? input.id : '';
    let targetId =
      rawInputId.length > 0 && ROLE_INVITE_ID_PATTERN.test(rawInputId) ? rawInputId : '';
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
    const existingRaw = snap.exists() ? (snap.data() as Record<string, unknown>) : null;
    const existingCreatedByUid =
      typeof existingRaw?.createdByUid === 'string' && ID_PATTERN.test(existingRaw.createdByUid)
        ? existingRaw.createdByUid
        : currentUser.uid;
    const existingCreatedAt =
      existingRaw?.createdAt instanceof Timestamp ? existingRaw.createdAt : serverTimestamp();

    const fullPayload: Record<string, unknown> = {
      id: targetId,
      email: cleanEmail,
      displayName,
      role: safeRole,
      sede,
      allowedApps,
      canManageExcel,
      telefono,
      createdByUid: existingCreatedByUid,
      createdAt: existingCreatedAt,
      updatedAt: serverTimestamp(),
    };

    await setDoc(ref, fullPayload);
    return targetId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'role_invites');
  }
}

export async function deleteRoleInvite(inviteId: string, email?: string): Promise<void> {
  const exactId = typeof inviteId === 'string' ? inviteId : '';
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!exactId && !cleanEmail) {
    throw new Error('Identificativo pre-autorizzazione mancante.');
  }
  const path = `role_invites/${exactId || cleanEmail}`;
  try {
    const refsToDelete = new Map<string, ReturnType<typeof doc>>();
    if (exactId && ROLE_INVITE_ID_PATTERN.test(exactId)) {
      refsToDelete.set(exactId, doc(db, 'role_invites', exactId));
    }
    if (cleanEmail) {
      const allInvitesSnap = await getDocs(collection(db, 'role_invites'));
      allInvitesSnap.docs.forEach((d) => {
        const rawEmail = String(d.data()?.email ?? '').trim().toLowerCase();
        if (d.id === exactId || rawEmail === cleanEmail) {
          refsToDelete.set(d.id, d.ref);
        }
      });
    }
    if (refsToDelete.size === 0) {
      throw new Error('Pre-autorizzazione non trovata.');
    }
    await Promise.all(Array.from(refsToDelete.values()).map((ref) => deleteDoc(ref)));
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

  const targetUid = typeof targetUser.uid === 'string' ? targetUser.uid : '';
  if (!targetUid) throw new Error('Identificativo utente mancante.');

  const userRef = doc(db, 'users', targetUid);
  const staffRef = doc(db, 'staff_directory', targetUid);
  const adminRef = doc(db, 'admins', targetUid);

  try {
    const [userSnap, staffSnap, adminSnap] = await Promise.all([
      getDoc(userRef),
      getDoc(staffRef),
      getDoc(adminRef),
    ]);
    const existingUserRaw = userSnap.exists()
      ? (userSnap.data() as Record<string, unknown>)
      : null;
    const existingStaffRaw = staffSnap.exists()
      ? (staffSnap.data() as Record<string, unknown>)
      : null;

    const rawEmail =
      (typeof existingUserRaw?.email === 'string' && existingUserRaw.email.trim()) ||
      (targetUser.email || '').trim();
    const safeEmail = rawEmail.slice(0, 254);
    if (safeEmail.length < 3) {
      throw new Error('Email utente non valida o mancante nel profilo.');
    }

    const isTargetOwnerAdmin = isBootstrappedAdminEmail(safeEmail);
    const requestedRole = VALID_SUITE_ROLES.includes(patch.role) ? patch.role : 'venditore';
    const safeRole: SuiteRole = isTargetOwnerAdmin ? 'admin' : requestedRole;
    const safeActive = isTargetOwnerAdmin ? true : Boolean(patch.active);
    const safeApps = isTargetOwnerAdmin ? ALL_SUITE_APPS : sanitizeAllowedApps(patch.allowedApps);
    const safeExcel =
      isTargetOwnerAdmin || safeRole === 'admin' ? true : Boolean(patch.canManageExcel);
    const safeName =
      patch.displayName.trim().slice(0, 120) ||
      (targetUser.displayName || '').trim().slice(0, 120) ||
      safeEmail.split('@')[0] ||
      'Collaboratore';
    const safeSede = patch.sede.trim().slice(0, 80) || SEDI_OPTIONS[0];
    const safeTel = (patch.telefono ?? '').trim().slice(0, 32);
    const safeInviteId =
      typeof existingUserRaw?.inviteId === 'string'
        ? existingUserRaw.inviteId.slice(0, 128)
        : (targetUser.inviteId || '').slice(0, 128);

    const existingUserCreatedAt =
      existingUserRaw?.createdAt instanceof Timestamp ? existingUserRaw.createdAt : serverTimestamp();
    const existingStaffCreatedAt =
      existingStaffRaw?.createdAt instanceof Timestamp
        ? existingStaffRaw.createdAt
        : existingUserCreatedAt;

    const batch = writeBatch(db);

    // Full clean set automatically repairs legacy user docs (missing inviteId/dealershipId/createdAt or extra legacy keys)
    batch.set(userRef, {
      uid: targetUid,
      email: safeEmail,
      displayName: safeName,
      role: safeRole,
      sede: safeSede,
      dealershipId: DEALERSHIP_ID,
      allowedApps: safeApps,
      canManageExcel: safeExcel,
      active: safeActive,
      inviteId: safeInviteId,
      telefono: safeTel,
      createdAt: existingUserCreatedAt,
      updatedAt: serverTimestamp(),
    });

    batch.set(staffRef, {
      uid: targetUid,
      displayName: safeName,
      role: safeRole,
      sede: safeSede,
      inviteId: safeInviteId,
      active: safeActive,
      createdAt: existingStaffCreatedAt,
      updatedAt: serverTimestamp(),
    });

    const shouldHaveAdminGrant = safeRole === 'admin' && safeActive;
    if (shouldHaveAdminGrant && !adminSnap.exists()) {
      batch.set(adminRef, {
        uid: targetUid,
        email: safeEmail,
        grantedBy: currentUser.uid,
        createdAt: serverTimestamp(),
      });
    } else if (!shouldHaveAdminGrant && adminSnap.exists() && !isTargetOwnerAdmin) {
      batch.delete(adminRef);
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${targetUid}`);
  }
}

export async function deleteManagedUser(targetUser: UserProfileDoc): Promise<void> {
  if (isBootstrappedAdminEmail(targetUser.email)) {
    throw new Error('Non è possibile eliminare l’amministratore principale della Suite.');
  }
  const targetUid = typeof targetUser.uid === 'string' ? targetUser.uid : '';
  if (!targetUid) {
    throw new Error('Identificativo utente mancante.');
  }
  const userRef = doc(db, 'users', targetUid);
  const staffRef = doc(db, 'staff_directory', targetUid);
  const adminRef = doc(db, 'admins', targetUid);
  const cleanEmail = (targetUser.email || '').trim().toLowerCase();

  try {
    const [staffSnap, adminSnap, invitesSnap] = await Promise.all([
      getDoc(staffRef).catch(() => null),
      getDoc(adminRef).catch(() => null),
      cleanEmail
        ? getDocs(collection(db, 'role_invites')).catch(() => null)
        : Promise.resolve(null),
    ]);
    const batch = writeBatch(db);
    batch.delete(userRef);
    if (staffSnap?.exists()) batch.delete(staffRef);
    if (adminSnap?.exists()) batch.delete(adminRef);
    if (invitesSnap && cleanEmail) {
      invitesSnap.docs.forEach((d) => {
        const invEmail = String(d.data()?.email ?? '').trim().toLowerCase();
        if (invEmail === cleanEmail) {
          batch.delete(d.ref);
        }
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${targetUid}`);
  }
}

const CLEANUP_CANACCINI_TEST_SELLER_KEY = 'palmucci_cleanup_canaccini_test_seller_v1';

/**
 * One-time idempotent admin cleanup that permanently deletes the test seller account
 * ("Canaccini Massimiliano" / "Canacini Massimiliano") from users, staff_directory,
 * role_invites, and backoffice_fi_seller_targets while strictly preserving the
 * bootstrapped owner admin account (massi.canaccini@gmail.com) and all other saved sellers.
 */
export async function cleanupRemovedTestSellerCanaccini(
  currentProfile: UserProfileDoc
): Promise<{ removedUsers: number; removedInvites: number; cleanedTargetDocs: number }> {
  const currentUser = auth.currentUser;
  if (
    !currentUser ||
    !currentProfile.active ||
    currentProfile.role !== 'admin' ||
    !isBootstrappedAdminEmail(currentProfile.email)
  ) {
    return { removedUsers: 0, removedInvites: 0, cleanedTargetDocs: 0 };
  }

  try {
    if (typeof window !== 'undefined' && window.localStorage.getItem(CLEANUP_CANACCINI_TEST_SELLER_KEY) === 'done') {
      return { removedUsers: 0, removedInvites: 0, cleanedTargetDocs: 0 };
    }
  } catch {
    // Ignore storage read errors
  }

  let removedUsers = 0;
  let removedInvites = 0;
  let cleanedTargetDocs = 0;
  const removedUids = new Set<string>();

  try {
    const [usersSnap, staffSnap, invitesSnap, targetsSnap] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'staff_directory')),
      getDocs(collection(db, 'role_invites')),
      getDocs(collection(db, 'backoffice_fi_seller_targets')),
    ]);

    const deleteOps: Promise<void>[] = [];

    // 1. Delete matching non-admin test user docs (never touch bootstrapped owner admin)
    usersSnap.docs.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      const email = String(data.email || '').trim().toLowerCase();
      const displayName = String(data.displayName || '').trim();
      const role = String(data.role || '').trim();
      if (d.id === currentUser.uid || isBootstrappedAdminEmail(email) || role === 'admin') {
        return;
      }
      if (isRemovedTestSellerName(displayName, email)) {
        removedUids.add(d.id);
        removedUsers += 1;
        deleteOps.push(deleteDoc(d.ref));
      }
    });

    // 2. Delete matching non-admin staff_directory docs
    staffSnap.docs.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      const displayName = String(data.displayName || '').trim();
      const role = String(data.role || '').trim();
      if (d.id === currentUser.uid || role === 'admin') {
        return;
      }
      if (removedUids.has(d.id) || isRemovedTestSellerName(displayName)) {
        removedUids.add(d.id);
        deleteOps.push(deleteDoc(d.ref));
      }
    });

    // 3. Delete matching non-admin role_invites docs
    invitesSnap.docs.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      const email = String(data.email || '').trim().toLowerCase();
      const displayName = String(data.displayName || '').trim();
      const role = String(data.role || '').trim();
      if (isBootstrappedAdminEmail(email) || role === 'admin') {
        return;
      }
      if (isRemovedTestSellerName(displayName, email)) {
        removedInvites += 1;
        deleteOps.push(deleteDoc(d.ref));
      }
    });

    // 4. Clean backoffice_fi_seller_targets (delete test private docs & strip from gruppo_YYYY without touching other sellers)
    targetsSnap.docs.forEach((d) => {
      const docId = d.id;
      const data = d.data() as Record<string, unknown>;

      if (docId.startsWith('seller_')) {
        const sellerUid = String(data.sellerUid || '');
        const venditore = String(data.venditore || '');
        if (
          (sellerUid && sellerUid !== currentUser.uid && removedUids.has(sellerUid)) ||
          isRemovedTestSellerName(venditore)
        ) {
          cleanedTargetDocs += 1;
          deleteOps.push(deleteDoc(d.ref));
        }
        return;
      }

      if (docId.startsWith('gruppo_') && Array.isArray(data.months) && data.months.length === 12) {
        let changed = false;
        const cleanedMonths = (data.months as Array<Record<string, unknown>>).map((m) => {
          const sellerPlans = Array.isArray(m?.sellerPlans)
            ? (m.sellerPlans as Array<Record<string, unknown>>)
            : [];
          const filtered = sellerPlans.filter((sp) => {
            const matchesRemoved = isRemovedTestSellerName(String(sp?.venditore || ''));
            if (matchesRemoved) changed = true;
            return !matchesRemoved;
          });
          return {
            month: String(m?.month || ''),
            defaultSteps: Array.isArray(m?.defaultSteps) ? m.defaultSteps : [],
            defaultAccessKeys: Array.isArray(m?.defaultAccessKeys) ? m.defaultAccessKeys : [],
            sellerPlans: filtered,
            note: String(m?.note || '').slice(0, 300),
          };
        });

        if (changed) {
          cleanedTargetDocs += 1;
          const payload = {
            id: docId,
            year: Number(data.year) || Number(docId.slice(7)) || new Date().getFullYear(),
            note: String(data.note || '').slice(0, 500),
            months: cleanedMonths,
            updatedByUid: currentUser.uid,
            updatedByName: (currentProfile.displayName || 'Massimiliano Canaccini').slice(0, 120),
            updatedAt: serverTimestamp(),
          };
          deleteOps.push(setDoc(d.ref, payload));
        }
      }
    });

    if (deleteOps.length > 0) {
      await Promise.all(deleteOps);
    }

    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(CLEANUP_CANACCINI_TEST_SELLER_KEY, 'done');
      }
    } catch {
      // Ignore storage write errors
    }

    return { removedUsers, removedInvites, cleanedTargetDocs };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'users/cleanup_test_seller');
    return { removedUsers, removedInvites, cleanedTargetDocs };
  }
}

const ASSIGN_ALONGI_COMMERCIALI_KEY = 'palmucci_assign_alongi_commerciali_v1';

/**
 * One-time idempotent admin migration that links Andrea Alongi to the new
 * `resp_veicoli_commerciali_palmucci` role across users, staff_directory,
 * and role_invites, and initializes the default WhatsApp reminder contact
 * (`393349930097`) for Palmucci Veicoli Commerciali if missing.
 */
export async function assignAndreaAlongiCommercialiRole(
  currentProfile: UserProfileDoc
): Promise<{ updatedUsers: number; updatedInvites: number }> {
  const currentUser = auth.currentUser;
  if (
    !currentUser ||
    !currentProfile.active ||
    currentProfile.role !== 'admin' ||
    !isBootstrappedAdminEmail(currentProfile.email)
  ) {
    return { updatedUsers: 0, updatedInvites: 0 };
  }

  try {
    if (
      typeof window !== 'undefined' &&
      window.localStorage.getItem(ASSIGN_ALONGI_COMMERCIALI_KEY) === 'done'
    ) {
      return { updatedUsers: 0, updatedInvites: 0 };
    }
  } catch {
    // Ignore storage read errors
  }

  const isAlongiMatch = (displayName?: string | null, email?: string | null): boolean => {
    const n = String(displayName || '').trim().toLowerCase();
    const e = String(email || '').trim().toLowerCase();
    return n.includes('alongi') || e.includes('alongi');
  };

  let updatedUsers = 0;
  let updatedInvites = 0;
  let foundAlongiUid = '';
  const defaultCommercialApps: SuiteAppId[] = [
    'assistente_nuovo',
    'assistente_usato',
    'certificazione_vgf',
    'certificazione_permuta',
  ];

  try {
    const [usersSnap, staffSnap, invitesSnap, waCommercialSnap] = await Promise.all([
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'staff_directory')),
      getDocs(collection(db, 'role_invites')),
      getDoc(doc(db, 'whatsapp_confermatori', 'palmucci_commerciali')),
    ]);

    const writeOps: Promise<void>[] = [];
    const matchedUids = new Set<string>();

    usersSnap.docs.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      const email = String(data.email || '').trim().toLowerCase();
      const displayName = String(data.displayName || '').trim();
      const role = String(data.role || '').trim();
      if (d.id === currentUser.uid || isBootstrappedAdminEmail(email) || role === 'admin') {
        return;
      }
      if (isAlongiMatch(displayName, email)) {
        matchedUids.add(d.id);
        if (!foundAlongiUid) foundAlongiUid = d.id;
        const existingApps = Array.isArray(data.allowedApps)
          ? (data.allowedApps as SuiteAppId[])
          : [];
        const mergedApps = sanitizeAllowedApps([...existingApps, ...defaultCommercialApps]);
        if (
          role !== 'resp_veicoli_commerciali_palmucci' ||
          data.active !== true ||
          mergedApps.length !== existingApps.length
        ) {
          updatedUsers += 1;
          writeOps.push(
            updateDoc(d.ref, {
              role: 'resp_veicoli_commerciali_palmucci',
              allowedApps: mergedApps,
              active: true,
              updatedAt: serverTimestamp(),
            })
          );
        }
      }
    });

    staffSnap.docs.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      const displayName = String(data.displayName || '').trim();
      const role = String(data.role || '').trim();
      if (d.id === currentUser.uid || role === 'admin') {
        return;
      }
      if (matchedUids.has(d.id) || isAlongiMatch(displayName)) {
        if (!foundAlongiUid) foundAlongiUid = d.id;
        if (role !== 'resp_veicoli_commerciali_palmucci' || data.active !== true) {
          writeOps.push(
            updateDoc(d.ref, {
              role: 'resp_veicoli_commerciali_palmucci',
              active: true,
              updatedAt: serverTimestamp(),
            })
          );
        }
      }
    });

    invitesSnap.docs.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      const email = String(data.email || '').trim().toLowerCase();
      const displayName = String(data.displayName || '').trim();
      const role = String(data.role || '').trim();
      if (isBootstrappedAdminEmail(email) || role === 'admin') {
        return;
      }
      if (isAlongiMatch(displayName, email)) {
        const existingApps = Array.isArray(data.allowedApps)
          ? (data.allowedApps as SuiteAppId[])
          : [];
        const mergedApps = sanitizeAllowedApps([...existingApps, ...defaultCommercialApps]);
        if (
          role !== 'resp_veicoli_commerciali_palmucci' ||
          mergedApps.length !== existingApps.length
        ) {
          updatedInvites += 1;
          writeOps.push(
            updateDoc(d.ref, {
              role: 'resp_veicoli_commerciali_palmucci',
              allowedApps: mergedApps,
              updatedAt: serverTimestamp(),
            })
          );
        }
      }
    });

    if (!waCommercialSnap.exists()) {
      writeOps.push(
        setDoc(doc(db, 'whatsapp_confermatori', 'palmucci_commerciali'), {
          side: 'palmucci_commerciali',
          responsabileUid: foundAlongiUid || currentUser.uid,
          responsabileNome: 'Andrea Alongi',
          telefono: '393349930097',
          updatedByUid: currentUser.uid,
          updatedAt: serverTimestamp(),
        })
      );
    }

    if (writeOps.length > 0) {
      await Promise.all(writeOps);
    }

    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(ASSIGN_ALONGI_COMMERCIALI_KEY, 'done');
      }
    } catch {
      // Ignore storage write errors
    }

    return { updatedUsers, updatedInvites };
  } catch {
    // Non-blocking background sync (may run before rules are refreshed)
    return { updatedUsers, updatedInvites };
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
  onData: (settings: DealershipSettingsDoc, meta?: { fromServerDoc: boolean }) => void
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
        onData(
          {
            ...DEFAULT_SETTINGS,
            ...remote,
            avveraUrl: normalizedAvveraUrl,
          },
          { fromServerDoc: true }
        );
      } else {
        onData(DEFAULT_SETTINGS, { fromServerDoc: true });
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch {
        onData(DEFAULT_SETTINGS, { fromServerDoc: false });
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
    const brandSnap = await getDoc(doc(db, 'brands', brandId));
    const savedPeriods = brandSnap.exists()
      ? normalizeSavedPeriods((brandSnap.data() as BrandDoc).savedPeriods)
      : [];

    for (const period of savedPeriods) {
      for (const formula of FORMULA_ORDER) {
        const ptRef = doc(db, 'brands', brandId, 'period_tables', periodTableDocId(period.id, formula));
        const ptSnap = await getDoc(ptRef);
        if (ptSnap.exists()) {
          await deleteDoc(ptRef);
        }
      }
    }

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

async function ensureCurrentActivePeriodArchived(
  brandId: string,
  existingBrand: BrandDoc,
  currentUserUid: string
): Promise<{ activePeriodId: string; savedPeriods: BrandPeriodSummary[] }> {
  const currentActiveLabel = (existingBrand.periodLabel || 'Listino Attivo').trim().slice(0, 60);
  const currentActiveId =
    existingBrand.activePeriodId && ID_PATTERN.test(existingBrand.activePeriodId)
      ? existingBrand.activePeriodId
      : slugifyPeriodId(currentActiveLabel);

  const existingSaved = normalizeSavedPeriods(existingBrand.savedPeriods);
  const alreadyArchived = existingSaved.some((p) => p.id === currentActiveId);

  const liveCounts: RowCounts = {
    L: existingBrand.rowCounts?.L ?? 0,
    V: existingBrand.rowCounts?.V ?? 0,
    D: existingBrand.rowCounts?.D ?? 0,
    E: existingBrand.rowCounts?.E ?? 0,
  };
  const hasLiveRows = liveCounts.L + liveCounts.V + liveCounts.D + liveCounts.E > 0;

  if (alreadyArchived || !hasLiveRows) {
    return { activePeriodId: currentActiveId, savedPeriods: existingSaved };
  }

  // Snapshot existing live tables into period_tables so switching months never loses the current active month
  const archivedCounts: RowCounts = { L: 0, V: 0, D: 0, E: 0 };
  let archivedSourceFile = 'Listino Attivo';
  let copiedAny = false;

  for (const formula of FORMULA_ORDER) {
    const liveSnap = await getDoc(doc(db, 'brands', brandId, 'tables', formula));
    if (!liveSnap.exists()) continue;
    const liveData = liveSnap.data() as FinancingTableDoc;
    const { headers, rows } = sanitizeTablePayload(liveData.headers || [], liveData.rows || []);
    archivedCounts[formula] = rows.length;
    if (liveData.sourceFileName) {
      archivedSourceFile = liveData.sourceFileName.trim().slice(0, 160);
    }
    const ptRef = doc(db, 'brands', brandId, 'period_tables', periodTableDocId(currentActiveId, formula));
    const ptSnap = await getDoc(ptRef);
    if (ptSnap.exists()) {
      await updateDoc(ptRef, {
        periodLabel: currentActiveLabel,
        headers,
        rows,
        rowCount: rows.length,
        sourceFileName: archivedSourceFile,
        updatedBy: currentUserUid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ptRef, {
        brandId,
        formula,
        dealershipId: DEALERSHIP_ID,
        periodLabel: currentActiveLabel,
        headers,
        rows,
        rowCount: rows.length,
        sourceFileName: archivedSourceFile,
        updatedBy: currentUserUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    copiedAny = true;
  }

  if (!copiedAny) {
    return { activePeriodId: currentActiveId, savedPeriods: existingSaved };
  }

  const archivedEntry: BrandPeriodSummary = {
    id: currentActiveId,
    periodLabel: currentActiveLabel,
    rowCounts: archivedCounts,
    sourceFileName: archivedSourceFile,
    updatedAtIso: new Date().toISOString(),
  };

  return {
    activePeriodId: currentActiveId,
    savedPeriods: upsertSavedPeriodList(existingSaved, archivedEntry, currentActiveId),
  };
}

export async function saveFormulaTables(params: {
  brandId: string;
  periodLabel: string;
  sourceFileName: string;
  tables: Partial<Record<FormulaCode, { headers: string[]; rows: TableRowMap[] }>>;
  activateImmediately?: boolean;
  notifySellers?: boolean;
}): Promise<RowCounts> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Utente non autenticato.');

  const activateImmediately = params.activateImmediately !== false;
  const shouldNotifySellers = activateImmediately && params.notifySellers !== false;
  const brandRef = doc(db, 'brands', params.brandId);
  const path = `brands/${params.brandId}/${activateImmediately ? 'tables' : 'period_tables'}`;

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
      const initialPeriod = activateImmediately
        ? params.periodLabel.trim().slice(0, 60) || 'Listino Attivo'
        : 'Nessun listino attivo';
      await setDoc(brandRef, {
        id: params.brandId,
        name: fallbackName,
        accentColor: fallbackColor,
        periodLabel: initialPeriod,
        activePeriodId: activateImmediately ? slugifyPeriodId(initialPeriod) : '',
        savedPeriods: [],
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

    const { activePeriodId: currentActivePeriodId, savedPeriods: baseSavedPeriods } =
      await ensureCurrentActivePeriodArchived(params.brandId, existingBrand, currentUser.uid);

    const safePeriod = params.periodLabel.trim().slice(0, 60) || existingBrand.periodLabel;
    const targetPeriodId = slugifyPeriodId(safePeriod);
    const safeFile = params.sourceFileName.trim().slice(0, 160) || 'Importazione Excel';
    const isUpdatingSameActivePeriod =
      activateImmediately &&
      Boolean(currentActivePeriodId) &&
      targetPeriodId === currentActivePeriodId;

    const existingPeriodEntry = baseSavedPeriods.find((p) => p.id === targetPeriodId);
    const periodRowCounts: RowCounts = {
      L: existingPeriodEntry?.rowCounts.L ?? (isUpdatingSameActivePeriod ? existingBrand.rowCounts?.L ?? 0 : 0),
      V: existingPeriodEntry?.rowCounts.V ?? (isUpdatingSameActivePeriod ? existingBrand.rowCounts?.V ?? 0 : 0),
      D: existingPeriodEntry?.rowCounts.D ?? (isUpdatingSameActivePeriod ? existingBrand.rowCounts?.D ?? 0 : 0),
      E: existingPeriodEntry?.rowCounts.E ?? (isUpdatingSameActivePeriod ? existingBrand.rowCounts?.E ?? 0 : 0),
    };

    const formulasToWrite = (Object.keys(params.tables) as FormulaCode[]).filter((code) => {
      const entry = params.tables[code];
      return entry && entry.headers.length > 0;
    });

    for (const formula of formulasToWrite) {
      const raw = params.tables[formula]!;
      const { headers, rows } = sanitizeTablePayload(raw.headers, raw.rows);
      periodRowCounts[formula] = rows.length;

      // 1. Always write to period_tables archive for this (brandId, targetPeriodId, formula)
      const ptRef = doc(
        db,
        'brands',
        params.brandId,
        'period_tables',
        periodTableDocId(targetPeriodId, formula)
      );
      const ptSnap = await getDoc(ptRef);
      if (ptSnap.exists()) {
        await updateDoc(ptRef, {
          periodLabel: safePeriod,
          headers,
          rows,
          rowCount: rows.length,
          sourceFileName: safeFile,
          updatedBy: currentUser.uid,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ptRef, {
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

      // 2. If updating the already-active period in place, mirror straight to live tables
      if (isUpdatingSameActivePeriod) {
        const liveRef = doc(db, 'brands', params.brandId, 'tables', formula);
        const liveSnap = await getDoc(liveRef);
        if (liveSnap.exists()) {
          await updateDoc(liveRef, {
            periodLabel: safePeriod,
            headers,
            rows,
            rowCount: rows.length,
            sourceFileName: safeFile,
            updatedBy: currentUser.uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(liveRef, {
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
    }

    const updatedPeriodEntry: BrandPeriodSummary = {
      id: targetPeriodId,
      periodLabel: safePeriod,
      rowCounts: periodRowCounts,
      sourceFileName: safeFile,
      updatedAtIso: new Date().toISOString(),
    };
    const nextSavedPeriods = upsertSavedPeriodList(
      baseSavedPeriods,
      updatedPeriodEntry,
      activateImmediately ? targetPeriodId : currentActivePeriodId
    );

    if (isUpdatingSameActivePeriod) {
      await updateDoc(brandRef, {
        periodLabel: safePeriod,
        activePeriodId: targetPeriodId,
        savedPeriods: nextSavedPeriods,
        rowCounts: periodRowCounts,
        updatedBy: currentUser.uid,
        updatedByEmail: deleteField(),
        updatedAt: serverTimestamp(),
      });
      if (shouldNotifySellers) {
        await broadcastListinoPublished(`${existingBrand.name} · ${safePeriod}`);
      }
      return periodRowCounts;
    }

    // Save period metadata into brand.savedPeriods without touching live tables yet
    await updateDoc(brandRef, {
      activePeriodId: currentActivePeriodId,
      savedPeriods: nextSavedPeriods,
      updatedBy: currentUser.uid,
      updatedByEmail: deleteField(),
      updatedAt: serverTimestamp(),
    });

    if (activateImmediately) {
      const activated = await activateBrandPeriod(params.brandId, targetPeriodId, {
        notifySellers: shouldNotifySellers,
      });
      return activated.rowCounts;
    }

    return periodRowCounts;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function activateBrandPeriod(
  brandId: string,
  periodId: string,
  options?: { notifySellers?: boolean }
): Promise<{ periodLabel: string; rowCounts: RowCounts }> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Utente non autenticato.');

  const brandRef = doc(db, 'brands', brandId);
  const path = `brands/${brandId}/tables`;

  try {
    const brandSnap = await getDoc(brandRef);
    if (!brandSnap.exists()) {
      throw new Error('Brand non trovato sul cloud.');
    }
    const existingBrand = brandSnap.data() as BrandDoc;

    // Preserve currently live month before switching away
    const { savedPeriods } = await ensureCurrentActivePeriodArchived(
      brandId,
      existingBrand,
      currentUser.uid
    );

    const targetPeriod = savedPeriods.find((p) => p.id === periodId);
    if (!targetPeriod) {
      throw new Error('Listino mensile selezionato non trovato in archivio.');
    }

    const periodSnaps = await Promise.all(
      FORMULA_ORDER.map((formula) =>
        getDoc(doc(db, 'brands', brandId, 'period_tables', periodTableDocId(periodId, formula)))
      )
    );

    const loadedTables: Partial<Record<FormulaCode, FinancingTableDoc>> = {};
    FORMULA_ORDER.forEach((formula, idx) => {
      if (periodSnaps[idx].exists()) {
        loadedTables[formula] = periodSnaps[idx].data() as FinancingTableDoc;
      }
    });

    if (Object.keys(loadedTables).length === 0) {
      throw new Error(
        `Nessuna tabella salvata trovata per "${targetPeriod.periodLabel}". Ricarica il file Excel per questo mese.`
      );
    }

    const nextRowCounts: RowCounts = { L: 0, V: 0, D: 0, E: 0 };

    for (const formula of FORMULA_ORDER) {
      const liveRef = doc(db, 'brands', brandId, 'tables', formula);
      const liveSnap = await getDoc(liveRef);
      const source = loadedTables[formula];

      if (source) {
        const { headers, rows } = sanitizeTablePayload(source.headers || [], source.rows || []);
        nextRowCounts[formula] = rows.length;
        const safeFile =
          (source.sourceFileName || targetPeriod.sourceFileName || 'Archivio Mensile')
            .trim()
            .slice(0, 160);
        if (liveSnap.exists()) {
          await updateDoc(liveRef, {
            periodLabel: targetPeriod.periodLabel,
            headers,
            rows,
            rowCount: rows.length,
            sourceFileName: safeFile,
            updatedBy: currentUser.uid,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(liveRef, {
            brandId,
            formula,
            dealershipId: DEALERSHIP_ID,
            periodLabel: targetPeriod.periodLabel,
            headers,
            rows,
            rowCount: rows.length,
            sourceFileName: safeFile,
            updatedBy: currentUser.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else if (liveSnap.exists()) {
        // Formula not present in the newly activated month -> remove stale live table
        await deleteDoc(liveRef);
      }
    }

    const refreshedEntry: BrandPeriodSummary = {
      ...targetPeriod,
      rowCounts: nextRowCounts,
    };
    const nextSavedPeriods = upsertSavedPeriodList(savedPeriods, refreshedEntry, periodId);

    await updateDoc(brandRef, {
      periodLabel: targetPeriod.periodLabel,
      activePeriodId: periodId,
      savedPeriods: nextSavedPeriods,
      rowCounts: nextRowCounts,
      updatedBy: currentUser.uid,
      updatedByEmail: deleteField(),
      updatedAt: serverTimestamp(),
    });

    if (options?.notifySellers !== false) {
      await broadcastListinoPublished(`${existingBrand.name} · ${targetPeriod.periodLabel}`);
    }

    return { periodLabel: targetPeriod.periodLabel, rowCounts: nextRowCounts };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function activatePeriodAcrossBrands(
  targets: Array<{ brandId: string; brandName: string; periodId: string }>,
  periodLabel: string
): Promise<{ activatedCount: number; failedBrands: string[] }> {
  let activatedCount = 0;
  const failedBrands: string[] = [];

  for (const item of targets) {
    try {
      await activateBrandPeriod(item.brandId, item.periodId, { notifySellers: false });
      activatedCount += 1;
    } catch {
      failedBrands.push(item.brandName);
    }
  }

  if (activatedCount > 0) {
    await broadcastListinoPublished(
      `${periodLabel} (${activatedCount} ${activatedCount === 1 ? 'brand' : 'brand'})`
    );
  }

  return { activatedCount, failedBrands };
}

export async function fetchBrandPeriodTables(
  brandId: string,
  periodId: string
): Promise<Partial<Record<FormulaCode, FinancingTableDoc>>> {
  const path = `brands/${brandId}/period_tables`;
  try {
    const snaps = await Promise.all(
      FORMULA_ORDER.map((formula) =>
        getDoc(doc(db, 'brands', brandId, 'period_tables', periodTableDocId(periodId, formula)))
      )
    );
    const out: Partial<Record<FormulaCode, FinancingTableDoc>> = {};
    FORMULA_ORDER.forEach((formula, idx) => {
      if (snaps[idx].exists()) {
        out[formula] = snaps[idx].data() as FinancingTableDoc;
      }
    });
    return out;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function deleteBrandPeriod(brandId: string, periodId: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) throw new Error('Utente non autenticato.');

  const brandRef = doc(db, 'brands', brandId);
  const path = `brands/${brandId}/period_tables`;

  try {
    const brandSnap = await getDoc(brandRef);
    if (!brandSnap.exists()) {
      throw new Error('Brand non trovato.');
    }
    const existingBrand = brandSnap.data() as BrandDoc;
    const activeId =
      existingBrand.activePeriodId || slugifyPeriodId(existingBrand.periodLabel || '');
    if (periodId === activeId) {
      throw new Error(
        'Non puoi eliminare il listino attualmente operativo. Attiva prima un altro mese.'
      );
    }

    for (const formula of FORMULA_ORDER) {
      const ptRef = doc(db, 'brands', brandId, 'period_tables', periodTableDocId(periodId, formula));
      const ptSnap = await getDoc(ptRef);
      if (ptSnap.exists()) {
        await deleteDoc(ptRef);
      }
    }

    const nextSaved = normalizeSavedPeriods(existingBrand.savedPeriods).filter(
      (p) => p.id !== periodId
    );
    await updateDoc(brandRef, {
      savedPeriods: nextSaved,
      updatedBy: currentUser.uid,
      updatedByEmail: deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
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
