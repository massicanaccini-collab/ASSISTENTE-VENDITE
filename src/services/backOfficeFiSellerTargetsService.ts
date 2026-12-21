import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import { getBrandTeamFromRole, type FiBrandTeam } from '../constants/packages';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  BackOfficeFiAccessKeyConfig,
  BackOfficeFiMonthPlan,
  BackOfficeFiObjectiveStep,
  BackOfficeFiSellerMonthPlan,
  BackOfficeFiSellerPrivateMonthPlan,
  BackOfficeFiSellerPrivateTargetsDoc,
  BackOfficeFiSellerTargetsDoc,
  BackOfficeInsideaPracticeDoc,
  BackOfficeSaleDoc,
  FiAccessKeyCode,
  SuiteRole,
  UserProfileDoc,
} from '../types';
import { computeSaleIppScore } from './backOfficeFiAnalyticsService';
import {
  FI_MONTH_CODES,
  FI_MONTH_NAMES_IT,
} from './backOfficeFiHistoricalService';
import {
  computeFiMargineNettoPratica,
  isAutoImmatricolazione,
  isContractReversed,
  isFiManagerUser,
  isFiPaymentMethod,
  isManualFiLiquidazione,
  isManualImmatricolazione,
  isStornoContract,
} from './backOfficeSalesService';
import {
  PISTOIA_SALONE_GROUP_NAME,
  PISTOIA_SALONE_QUERY_VARIANTS,
  canonicalizeSellerName,
  isPistoiaSaloneMemberName,
  isRemovedTestSellerName,
  mergeRoleSellersForPistoia,
} from '../utils/sellerGrouping';

export const BO_FI_SELLER_TARGETS_COLLECTION = 'backoffice_fi_seller_targets';

export const INSIDEA_FLEXY_DEFAULT_THRESHOLD_PCT = 33.33;

export const SELLER_ROLES_SET = new Set<SuiteRole>([
  'venditore_palmucci',
  'venditore_nuova4m',
  'venditore',
  'venditore_nuovo',
  'venditore_usato',
]);

export const SALES_MANAGER_ROLES_SET = new Set<SuiteRole>([
  'resp_vendite_palmucci',
  'resp_veicoli_commerciali_palmucci',
  'resp_vendite_nuova4m',
  'resp_nuovo',
  'resp_usato',
  'resp_nuovo_nuova4m',
  'resp_usato_nuova4m',
]);

export const SALES_MANAGER_NO_TARGETS_ROLES_SET = new Set<SuiteRole>([
  'resp_vendite_palmucci',
  'resp_vendite_nuova4m',
  'resp_nuovo',
  'resp_usato',
  'resp_nuovo_nuova4m',
]);

export const TARGET_ELIGIBLE_ROLES_SET = new Set<SuiteRole>([
  ...Array.from(SELLER_ROLES_SET),
  'resp_usato_nuova4m',
  'resp_veicoli_commerciali_palmucci',
]);

/**
 * Sellers and target-eligible roles (including Maurizio Muffi / resp_usato_nuova4m
 * and Andrea Alongi / resp_veicoli_commerciali_palmucci) who have individual
 * monthly F&I 3-Step objectives, access keys, and commissions.
 */
export function isTargetEligibleSellerOrManager(entry?: {
  role?: SuiteRole;
  displayName?: string;
  email?: string;
} | null): boolean {
  if (!entry) return false;
  if (entry.role && TARGET_ELIGIBLE_ROLES_SET.has(entry.role)) return true;
  const nameLow = (entry.displayName || '').toLowerCase();
  const emailLow = (entry.email || '').toLowerCase();
  return (
    nameLow.includes('muffi') ||
    emailLow.includes('muffi') ||
    nameLow.includes('alongi') ||
    emailLow.includes('alongi')
  );
}

/**
 * True only for Sales Managers who do NOT have individual F&I targets
 * (excluded from objectives, included in Group totals if they sell).
 */
export function isSalesManagerWithoutTargets(entry?: {
  role?: SuiteRole;
  displayName?: string;
  email?: string;
} | null): boolean {
  if (!entry) return false;
  if (isTargetEligibleSellerOrManager(entry)) return false;
  return Boolean(entry.role && SALES_MANAGER_NO_TARGETS_ROLES_SET.has(entry.role));
}

export interface FiRoleSellerDirectoryEntry {
  uid?: string;
  memberUids?: string[];
  memberNames?: string[];
  displayName: string;
  email?: string;
  role: SuiteRole;
  roleLabel: string;
  sede?: string;
  isSalesManager?: boolean;
}

export function getSellerRoleLabel(role?: SuiteRole | string): string {
  switch (role) {
    case 'venditore_palmucci':
      return 'Venditore Palmucci S.p.A.';
    case 'venditore_nuova4m':
      return 'Venditore Nuova 4M S.r.l.';
    case 'venditore_nuovo':
      return 'Venditore Nuovo';
    case 'venditore_usato':
      return 'Venditore Usato';
    case 'venditore':
      return 'Venditore';
    case 'resp_vendite_palmucci':
      return 'Resp. Vendite Palmucci S.p.A.';
    case 'resp_veicoli_commerciali_palmucci':
      return 'Resp. Veicoli Commerciali (Palmucci)';
    case 'resp_vendite_nuova4m':
      return 'Resp. Vendite Nuova 4M S.r.l.';
    case 'resp_nuovo':
      return 'Resp. Vendite Nuovo (Palmucci)';
    case 'resp_usato':
      return 'Resp. Vendite Usato (Palmucci)';
    case 'resp_nuovo_nuova4m':
      return 'Resp. Vendite Nuovo (Nuova 4M)';
    case 'resp_usato_nuova4m':
      return 'Resp. Vendite Usato (Nuova 4M)';
    case 'titolare':
      return 'Titolare';
    default:
      return '';
  }
}

export interface FiAccessKeyMeta {
  code: FiAccessKeyCode;
  label: string;
  shortLabel: string;
  unit: string;
  stepInput: string;
  maxValue: number;
  defaultThreshold: number;
  placeholder: string;
  description: string;
}

export const FI_ACCESS_KEY_CATALOG: FiAccessKeyMeta[] = [
  {
    code: 'FPR',
    label: 'Indice FPR',
    shortLabel: 'FPR %',
    unit: '%',
    stepInput: '0.5',
    maxValue: 100,
    defaultThreshold: 0,
    placeholder: 'es. 55',
    description: 'Penetrazione finanziaria % sulle vetture vendute nel mese',
  },
  {
    code: 'IPP',
    label: 'Indice I.P.P.',
    shortLabel: 'I.P.P.',
    unit: 'pt/F&I',
    stepInput: '0.1',
    maxValue: 20,
    defaultThreshold: 0,
    placeholder: 'es. 1.8',
    description: 'Punti assicurativi I.P.P. medi per pratica finanziaria',
  },
  {
    code: 'PVR',
    label: 'Indice PVR',
    shortLabel: 'PVR €',
    unit: '€/vett.',
    stepInput: '10',
    maxValue: 50000,
    defaultThreshold: 0,
    placeholder: 'es. 450',
    description: 'Margine Netto F&I medio per vettura venduta',
  },
  {
    code: 'INSIDEA_FLEXY',
    label: 'Insidea Flexy',
    shortLabel: 'Flexy %',
    unit: '% cont.',
    stepInput: '0.01',
    maxValue: 100,
    defaultThreshold: INSIDEA_FLEXY_DEFAULT_THRESHOLD_PCT,
    placeholder: '33.33',
    description:
      'Polizze Insidea Flexy su vendite in contanti (soglia standard 33,33% = 1 ogni 3 vendite in contanti)',
  },
  {
    code: 'SHIELD_PACK',
    label: 'Shield Pack',
    shortLabel: 'Shield Pack',
    unit: 'nr.',
    stepInput: '1',
    maxValue: 500,
    defaultThreshold: 0,
    placeholder: 'es. 2',
    description: 'Numero polizze Insidea Shield Pack attivate nel mese',
  },
];

export const FI_ACCESS_KEY_CODES: FiAccessKeyCode[] = FI_ACCESS_KEY_CATALOG.map((k) => k.code);

function roundTwo(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.round(v * 100) / 100;
}

function roundOne(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.round(v * 10) / 10;
}

function clampFloat(v: unknown, max: number, decimals: 1 | 2 = 2): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  const clamped = Math.min(max, n);
  return decimals === 1 ? roundOne(clamped) : roundTwo(clamped);
}

function clampInt(v: unknown, max: number): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(max, Math.round(n));
}

export function normalizeSellerKey(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Order-insensitive token signature (e.g. "Mario Rossi" === "ROSSI MARIO")
 * so contracts recorded as "COGNOME NOME" automatically match "Nome Cognome" from the Roles list.
 */
function sellerTokenSignature(raw: string): string {
  return normalizeSellerKey(raw)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(' ')
    .filter(Boolean)
    .sort()
    .join(' ');
}

export function buildFiGroupTargetsDocId(year: number): string {
  const safeYear = Math.max(
    2020,
    Math.min(2100, Math.floor(Number(year) || new Date().getFullYear()))
  );
  return `gruppo_${safeYear}`;
}

export function buildFiSellerPrivateTargetsDocId(uid: string, year: number): string {
  const safeYear = Math.max(
    2020,
    Math.min(2100, Math.floor(Number(year) || new Date().getFullYear()))
  );
  const safeUid = String(uid || '').trim().replace(/[^a-zA-Z0-9_-]/g, '');
  return `seller_${safeUid}_${safeYear}`;
}

export function createEmptyObjectiveSteps(): BackOfficeFiObjectiveStep[] {
  return [
    { step: 1, nrFinanziamenti: 0, mediaFinanziamentoEuro: 0, sogliaMargineEuro: 0, provvigionePct: 0 },
    { step: 2, nrFinanziamenti: 0, mediaFinanziamentoEuro: 0, sogliaMargineEuro: 0, provvigionePct: 0 },
    { step: 3, nrFinanziamenti: 0, mediaFinanziamentoEuro: 0, sogliaMargineEuro: 0, provvigionePct: 0 },
  ];
}

export function createEmptyAccessKeys(): BackOfficeFiAccessKeyConfig[] {
  return FI_ACCESS_KEY_CATALOG.map((k) => ({
    code: k.code,
    enabled: false,
    sogliaMinima: k.defaultThreshold,
  }));
}

export function createEmptySellerMonthPlan(
  venditore: string,
  templateSteps?: BackOfficeFiObjectiveStep[],
  templateKeys?: BackOfficeFiAccessKeyConfig[]
): BackOfficeFiSellerMonthPlan {
  return {
    venditore: canonicalizeSellerName(venditore).slice(0, 120),
    brandLabel: '',
    steps: normalizeObjectiveSteps(templateSteps),
    accessKeys: normalizeAccessKeys(templateKeys),
    guaranteedStep: 0,
    exemptKeys: false,
    note: '',
  };
}

export function createEmptyMonthPlan(month: string): BackOfficeFiMonthPlan {
  return {
    month,
    defaultSteps: createEmptyObjectiveSteps(),
    defaultAccessKeys: createEmptyAccessKeys(),
    sellerPlans: [],
    note: '',
  };
}

export function createEmptyYearMonths(): BackOfficeFiMonthPlan[] {
  return FI_MONTH_CODES.map((month) => createEmptyMonthPlan(month));
}

type RawObjectiveStepInput = Partial<BackOfficeFiObjectiveStep> & {
  soglia?: unknown;
};

type RawSellerPlanInput = Partial<BackOfficeFiSellerMonthPlan> & {
  steps?: RawObjectiveStepInput[];
};

type RawMonthPlanInput = Partial<BackOfficeFiMonthPlan> & {
  steps?: RawObjectiveStepInput[];
  accessKeys?: Partial<BackOfficeFiAccessKeyConfig>[];
  sellerOverrides?: RawSellerPlanInput[];
};

export function normalizeObjectiveSteps(
  raw?: RawObjectiveStepInput[] | null
): BackOfficeFiObjectiveStep[] {
  const byStep = new Map<number, RawObjectiveStepInput>();
  for (const item of raw || []) {
    const s = Number(item?.step);
    if (s === 1 || s === 2 || s === 3) byStep.set(s, item);
  }
  return ([1, 2, 3] as const).map((step) => {
    const src = byStep.get(step) || {};
    const nrFinanziamenti = clampInt(src.nrFinanziamenti, 5000);
    const mediaFinanziamentoEuro = clampFloat(src.mediaFinanziamentoEuro, 100000, 2);
    const rawSoglia =
      src.sogliaMargineEuro !== undefined ? src.sogliaMargineEuro : src.soglia;
    let sogliaMargineEuro = clampFloat(rawSoglia, 10000000, 2);
    if (sogliaMargineEuro === 0 && nrFinanziamenti > 0 && mediaFinanziamentoEuro > 0) {
      sogliaMargineEuro = roundTwo(nrFinanziamenti * mediaFinanziamentoEuro);
    }
    const provvigionePct = clampFloat(src.provvigionePct, 100, 2);
    return {
      step,
      nrFinanziamenti,
      mediaFinanziamentoEuro,
      sogliaMargineEuro,
      provvigionePct,
    };
  });
}

export function normalizeAccessKeys(
  raw?: Partial<BackOfficeFiAccessKeyConfig>[] | null
): BackOfficeFiAccessKeyConfig[] {
  const byCode = new Map<string, Partial<BackOfficeFiAccessKeyConfig>>();
  for (const item of raw || []) {
    if (item?.code) byCode.set(item.code, item);
  }
  return FI_ACCESS_KEY_CATALOG.map((meta) => {
    const src = byCode.get(meta.code);
    const isInt = meta.code === 'SHIELD_PACK';
    const rawVal = src?.sogliaMinima;
    let sogliaMinima =
      rawVal !== undefined
        ? isInt
          ? clampInt(rawVal, meta.maxValue)
          : clampFloat(rawVal, meta.maxValue, meta.code === 'FPR' ? 1 : 2)
        : meta.defaultThreshold;
    // Default Insidea Flexy to 33.33% (1 every 3 cash sales) when not configured yet
    if (meta.code === 'INSIDEA_FLEXY' && sogliaMinima === 0) {
      sogliaMinima = INSIDEA_FLEXY_DEFAULT_THRESHOLD_PCT;
    }
    return {
      code: meta.code,
      enabled: Boolean(src?.enabled),
      sogliaMinima,
    };
  });
}

export function normalizeSellerPlans(
  raw?: RawSellerPlanInput[] | null,
  fallbackKeys?: BackOfficeFiAccessKeyConfig[]
): BackOfficeFiSellerMonthPlan[] {
  const byKey = new Map<string, BackOfficeFiSellerMonthPlan>();
  for (const item of raw || []) {
    const name = canonicalizeSellerName(item?.venditore).slice(0, 120);
    if (!name || isRemovedTestSellerName(name)) continue;
    const key = normalizeSellerKey(name);
    const rawGuaranteed = Number(item?.guaranteedStep || 0);
    const guaranteedStep: 0 | 1 | 2 | 3 =
      rawGuaranteed === 1 || rawGuaranteed === 2 || rawGuaranteed === 3
        ? rawGuaranteed
        : 0;
    const normalizedItem: BackOfficeFiSellerMonthPlan = {
      venditore: name,
      brandLabel: String(item?.brandLabel || '')
        .trim()
        .slice(0, 80),
      steps: normalizeObjectiveSteps(item?.steps),
      accessKeys: normalizeAccessKeys(
        item?.accessKeys !== undefined ? item.accessKeys : fallbackKeys
      ),
      guaranteedStep,
      exemptKeys: Boolean(item?.exemptKeys),
      note: String(item?.note || '')
        .trim()
        .slice(0, 200),
    };
    const existing = byKey.get(key);
    if (!existing) {
      if (byKey.size >= 60) continue;
      byKey.set(key, normalizedItem);
    } else {
      const existingHasCfg = sellerPlanHasAnyConfig(existing);
      const nextHasCfg = sellerPlanHasAnyConfig(normalizedItem);
      const nextIsExplicitGroup =
        String(item?.venditore || '').trim() === PISTOIA_SALONE_GROUP_NAME;
      if ((!existingHasCfg && nextHasCfg) || (nextIsExplicitGroup && nextHasCfg)) {
        byKey.set(key, normalizedItem);
      }
    }
  }
  return Array.from(byKey.values()).sort((a, b) => a.venditore.localeCompare(b.venditore, 'it'));
}

export function normalizeYearMonths(
  raw?: RawMonthPlanInput[] | null
): BackOfficeFiMonthPlan[] {
  const byMonth = new Map<string, RawMonthPlanInput>();
  for (const item of raw || []) {
    const code = String(item?.month || '').padStart(2, '0');
    if (FI_MONTH_CODES.includes(code as (typeof FI_MONTH_CODES)[number])) {
      byMonth.set(code, item);
    }
  }
  return FI_MONTH_CODES.map((month) => {
    const src = byMonth.get(month) || {};
    const defaultSteps = normalizeObjectiveSteps(src.defaultSteps ?? src.steps);
    const defaultAccessKeys = normalizeAccessKeys(
      src.defaultAccessKeys ?? src.accessKeys
    );
    const rawSellerList = src.sellerPlans ?? src.sellerOverrides;
    return {
      month,
      defaultSteps,
      defaultAccessKeys,
      sellerPlans: normalizeSellerPlans(rawSellerList, defaultAccessKeys),
      note: String(src.note || '')
        .trim()
        .slice(0, 300),
    };
  });
}

export function sellerPlanHasAnyConfig(plan?: BackOfficeFiSellerMonthPlan | null): boolean {
  if (!plan) return false;
  return (
    plan.steps.some((s) => s.sogliaMargineEuro > 0 || s.provvigionePct > 0) ||
    plan.accessKeys.some((k) => k.enabled) ||
    Boolean(plan.brandLabel?.trim()) ||
    Boolean(plan.guaranteedStep && plan.guaranteedStep > 0) ||
    Boolean(plan.exemptKeys)
  );
}

export function monthPlanHasAnyConfig(plan?: BackOfficeFiMonthPlan | null): boolean {
  if (!plan) return false;
  return (
    (plan.sellerPlans || []).some((sp) => sellerPlanHasAnyConfig(sp)) ||
    (plan.defaultSteps || []).some((s) => s.sogliaMargineEuro > 0 || s.provvigionePct > 0) ||
    (plan.defaultAccessKeys || []).some((k) => k.enabled)
  );
}

export function subscribeBackOfficeFiGroupTargetsYear(
  year: number,
  onData: (docData: BackOfficeFiSellerTargetsDoc | null) => void,
  onError?: (err: Error) => void
): () => void {
  if (!auth.currentUser?.uid) {
    onData(null);
    return () => {};
  }

  const docId = buildFiGroupTargetsDocId(year);
  const path = `${BO_FI_SELLER_TARGETS_COLLECTION}/${docId}`;
  const ref = doc(db, BO_FI_SELLER_TARGETS_COLLECTION, docId);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data() as Partial<BackOfficeFiSellerTargetsDoc> & {
        months?: RawMonthPlanInput[];
      };
      onData({
        id: snap.id,
        year: Number(data.year) || year,
        note: String(data.note || ''),
        months: normalizeYearMonths(data.months),
        updatedByUid: String(data.updatedByUid || ''),
        updatedByName: String(data.updatedByName || ''),
        updatedAt: data.updatedAt,
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (wrapped) {
        if (onError) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    }
  );
}

export async function fetchPreviousYearDecemberPlan(
  year: number
): Promise<BackOfficeFiMonthPlan | null> {
  if (!auth.currentUser?.uid || year <= 2020) return null;
  const prevYear = year - 1;
  const docId = buildFiGroupTargetsDocId(prevYear);
  const path = `${BO_FI_SELLER_TARGETS_COLLECTION}/${docId}`;
  try {
    const snap = await getDoc(doc(db, BO_FI_SELLER_TARGETS_COLLECTION, docId));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<BackOfficeFiSellerTargetsDoc> & {
      months?: RawMonthPlanInput[];
    };
    const months = normalizeYearMonths(data.months);
    return months.find((m) => m.month === '12') || null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
    return null;
  }
}

export function subscribeSellerOwnFiTargetsYear(
  sellerUid: string,
  year: number,
  onData: (docData: BackOfficeFiSellerPrivateTargetsDoc | null) => void,
  onError?: (err: Error) => void
): () => void {
  if (!auth.currentUser?.uid || !sellerUid) {
    onData(null);
    return () => {};
  }

  const docId = buildFiSellerPrivateTargetsDocId(sellerUid, year);
  const path = `${BO_FI_SELLER_TARGETS_COLLECTION}/${docId}`;
  const ref = doc(db, BO_FI_SELLER_TARGETS_COLLECTION, docId);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data() as Partial<BackOfficeFiSellerPrivateTargetsDoc>;
      const rawMonths = Array.isArray(data.months) ? data.months : [];
      const byMonth = new Map<string, BackOfficeFiSellerPrivateMonthPlan>();
      for (const item of rawMonths) {
        const code = String(item?.month || '').padStart(2, '0');
        if (FI_MONTH_CODES.includes(code as (typeof FI_MONTH_CODES)[number])) {
          const normalizedList = item?.plan ? normalizeSellerPlans([item.plan]) : [];
          byMonth.set(code, {
            month: code,
            monthNote: String(item?.monthNote || '').slice(0, 300),
            plan: normalizedList[0] || null,
          });
        }
      }
      const normalizedMonths: BackOfficeFiSellerPrivateMonthPlan[] = FI_MONTH_CODES.map(
        (code) =>
          byMonth.get(code) || {
            month: code,
            monthNote: '',
            plan: null,
          }
      );

      onData({
        id: snap.id,
        sellerUid: String(data.sellerUid || sellerUid),
        venditore: String(data.venditore || ''),
        year: Number(data.year) || year,
        note: String(data.note || ''),
        months: normalizedMonths,
        updatedByUid: String(data.updatedByUid || ''),
        updatedByName: String(data.updatedByName || ''),
        updatedAt: data.updatedAt,
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (wrapped) {
        if (onError) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    }
  );
}

function chunkList<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    out.push(items.slice(i, i + size));
  }
  return out;
}

export function subscribeSellerOwnBackOfficeSales(
  displayName: string,
  onData: (sales: BackOfficeSaleDoc[]) => void,
  onError?: (err: Error) => void,
  email?: string
): () => void {
  const cleanName = String(displayName || '').trim();
  if (!auth.currentUser?.uid || cleanName.length < 2) {
    onData([]);
    return () => {};
  }

  if (isPistoiaSaloneMemberName(cleanName, email)) {
    const variantSet = new Set(PISTOIA_SALONE_QUERY_VARIANTS);
    const chunks = chunkList(PISTOIA_SALONE_QUERY_VARIANTS, 10);
    const extraSelf = Array.from(new Set([cleanName, cleanName.toUpperCase()])).filter(
      (v) => !variantSet.has(v)
    );
    const buckets = new Map<string, BackOfficeSaleDoc[]>();
    const emitMerged = () => {
      const byId = new Map<string, BackOfficeSaleDoc>();
      for (const list of buckets.values()) {
        for (const item of list) byId.set(item.id, item);
      }
      onData(Array.from(byId.values()));
    };

    const unsubs: Array<() => void> = [];
    chunks.forEach((chunk, idx) => {
      const key = `chunk_${idx}`;
      const q = query(
        collection(db, 'backoffice_sales'),
        where('venditoreNome', 'in', chunk),
        limit(1500)
      );
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            buckets.set(
              key,
              snap.docs.map((d) => {
                const raw = d.data() as BackOfficeSaleDoc;
                return {
                  ...raw,
                  id: d.id,
                  venditoreNome: canonicalizeSellerName(raw.venditoreNome),
                };
              })
            );
            emitMerged();
          },
          (err) => {
            try {
              handleFirestoreError(err, OperationType.LIST, 'backoffice_sales');
            } catch (wrapped) {
              if (onError) {
                onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
              }
            }
          }
        )
      );
    });

    extraSelf.forEach((variant) => {
      const key = `self_${variant}`;
      const q = query(
        collection(db, 'backoffice_sales'),
        where('venditoreNome', '==', variant),
        limit(1500)
      );
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            buckets.set(
              key,
              snap.docs.map((d) => {
                const raw = d.data() as BackOfficeSaleDoc;
                return {
                  ...raw,
                  id: d.id,
                  venditoreNome: canonicalizeSellerName(raw.venditoreNome),
                };
              })
            );
            emitMerged();
          },
          () => {}
        )
      );
    });

    return () => {
      for (const u of unsubs) u();
    };
  }

  const variants = Array.from(new Set([cleanName, cleanName.toUpperCase()]));
  const buckets = new Map<string, BackOfficeSaleDoc[]>();
  const emitMerged = () => {
    const byId = new Map<string, BackOfficeSaleDoc>();
    for (const list of buckets.values()) {
      for (const item of list) {
        byId.set(item.id, item);
      }
    }
    onData(Array.from(byId.values()));
  };

  const unsubs = variants.map((variant) => {
    const q = query(
      collection(db, 'backoffice_sales'),
      where('venditoreNome', '==', variant),
      limit(1500)
    );
    return onSnapshot(
      q,
      (snap) => {
        buckets.set(
          variant,
          snap.docs.map((d) => {
            const raw = d.data() as BackOfficeSaleDoc;
            return {
              ...raw,
              id: d.id,
              venditoreNome: canonicalizeSellerName(raw.venditoreNome),
            };
          })
        );
        emitMerged();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'backoffice_sales');
        } catch (wrapped) {
          if (onError) {
            onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
          }
        }
      }
    );
  });

  return () => {
    for (const u of unsubs) u();
  };
}

export function subscribeSellerOwnInsideaPractices(
  displayName: string,
  onData: (practices: BackOfficeInsideaPracticeDoc[]) => void,
  onError?: (err: Error) => void,
  email?: string
): () => void {
  const cleanName = String(displayName || '').trim();
  if (!auth.currentUser?.uid || cleanName.length < 2) {
    onData([]);
    return () => {};
  }

  if (isPistoiaSaloneMemberName(cleanName, email)) {
    const variantSet = new Set(PISTOIA_SALONE_QUERY_VARIANTS);
    const chunks = chunkList(PISTOIA_SALONE_QUERY_VARIANTS, 10);
    const extraSelf = Array.from(new Set([cleanName, cleanName.toUpperCase()])).filter(
      (v) => !variantSet.has(v)
    );
    const buckets = new Map<string, BackOfficeInsideaPracticeDoc[]>();
    const emitMerged = () => {
      const byId = new Map<string, BackOfficeInsideaPracticeDoc>();
      for (const list of buckets.values()) {
        for (const item of list) byId.set(item.id, item);
      }
      onData(Array.from(byId.values()));
    };

    const unsubs: Array<() => void> = [];
    chunks.forEach((chunk, idx) => {
      const key = `chunk_${idx}`;
      const q = query(
        collection(db, 'backoffice_insidea_practices'),
        where('venditoreNome', 'in', chunk),
        limit(1000)
      );
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            buckets.set(
              key,
              snap.docs.map((d) => {
                const raw = d.data() as BackOfficeInsideaPracticeDoc;
                return {
                  ...raw,
                  id: d.id,
                  venditoreNome: canonicalizeSellerName(raw.venditoreNome),
                };
              })
            );
            emitMerged();
          },
          (err) => {
            try {
              handleFirestoreError(err, OperationType.LIST, 'backoffice_insidea_practices');
            } catch (wrapped) {
              if (onError) {
                onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
              }
            }
          }
        )
      );
    });

    extraSelf.forEach((variant) => {
      const key = `self_${variant}`;
      const q = query(
        collection(db, 'backoffice_insidea_practices'),
        where('venditoreNome', '==', variant),
        limit(1000)
      );
      unsubs.push(
        onSnapshot(
          q,
          (snap) => {
            buckets.set(
              key,
              snap.docs.map((d) => {
                const raw = d.data() as BackOfficeInsideaPracticeDoc;
                return {
                  ...raw,
                  id: d.id,
                  venditoreNome: canonicalizeSellerName(raw.venditoreNome),
                };
              })
            );
            emitMerged();
          },
          () => {}
        )
      );
    });

    return () => {
      for (const u of unsubs) u();
    };
  }

  const variants = Array.from(new Set([cleanName, cleanName.toUpperCase()]));
  const buckets = new Map<string, BackOfficeInsideaPracticeDoc[]>();
  const emitMerged = () => {
    const byId = new Map<string, BackOfficeInsideaPracticeDoc>();
    for (const list of buckets.values()) {
      for (const item of list) {
        byId.set(item.id, item);
      }
    }
    onData(Array.from(byId.values()));
  };

  const unsubs = variants.map((variant) => {
    const q = query(
      collection(db, 'backoffice_insidea_practices'),
      where('venditoreNome', '==', variant),
      limit(1000)
    );
    return onSnapshot(
      q,
      (snap) => {
        buckets.set(
          variant,
          snap.docs.map((d) => {
            const raw = d.data() as BackOfficeInsideaPracticeDoc;
            return {
              ...raw,
              id: d.id,
              venditoreNome: canonicalizeSellerName(raw.venditoreNome),
            };
          })
        );
        emitMerged();
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, 'backoffice_insidea_practices');
        } catch (wrapped) {
          if (onError) {
            onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
          }
        }
      }
    );
  });

  return () => {
    for (const u of unsubs) u();
  };
}

export async function saveBackOfficeFiGroupTargetsYear(params: {
  year: number;
  note: string;
  months: BackOfficeFiMonthPlan[];
  userProfile: UserProfileDoc;
  roleSellers?: FiRoleSellerDirectoryEntry[];
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !isFiManagerUser(params.userProfile)) {
    throw new Error('Solo F&I Manager / Admin può salvare il piano obiettivi venditori.');
  }

  const safeYear = Math.max(2020, Math.min(2100, Math.floor(Number(params.year))));
  const docId = buildFiGroupTargetsDocId(safeYear);
  const path = `${BO_FI_SELLER_TARGETS_COLLECTION}/${docId}`;
  const ref = doc(db, BO_FI_SELLER_TARGETS_COLLECTION, docId);
  const normalizedMonths = normalizeYearMonths(params.months);
  const safeNote = (params.note || '').trim().slice(0, 500);
  const updatedByName = (
    params.userProfile.displayName ||
    params.userProfile.email ||
    'F&I Manager'
  )
    .trim()
    .slice(0, 120);

  const payload = {
    id: docId,
    year: safeYear,
    note: safeNote,
    months: normalizedMonths,
    updatedByUid: uid,
    updatedByName,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return;
  }

  // Sync strictly isolated private target documents (seller_{uid}_{YYYY}) for each active seller
  // (including EVERY member UID of consolidated groups like Venditori Salone Pistoia = Bendini + Narducci)
  const mergedRoleSellers = mergeRoleSellersForPistoia(params.roleSellers || []);
  const syncOps: Array<Promise<void>> = [];

  for (const seller of mergedRoleSellers) {
    if (seller.isSalesManager || !isTargetEligibleSellerOrManager(seller)) continue;
    const targetUids = Array.from(
      new Set(
        [
          ...(seller.memberUids || []),
          ...(seller.uid ? [seller.uid] : []),
        ].filter(Boolean)
      )
    );
    if (targetUids.length === 0) continue;

    const canonicalName = canonicalizeSellerName(seller.displayName);
    const sellerSig = sellerTokenSignature(canonicalName);
    const sellerKey = normalizeSellerKey(canonicalName);
    const privateMonths: BackOfficeFiSellerPrivateMonthPlan[] = normalizedMonths.map((m) => {
      const matchedPlan =
        (m.sellerPlans || []).find((sp) => {
          const spName = canonicalizeSellerName(sp.venditore);
          const spKey = normalizeSellerKey(spName);
          if (spKey === sellerKey) return true;
          const spSig = sellerTokenSignature(spName);
          return Boolean(sellerSig && spSig && spSig === sellerSig);
        }) || null;
      return {
        month: m.month,
        monthNote: m.note || '',
        plan: matchedPlan,
      };
    });

    for (const sellerUid of targetUids) {
      const sellerDocId = buildFiSellerPrivateTargetsDocId(sellerUid, safeYear);
      syncOps.push(
        setDoc(doc(db, BO_FI_SELLER_TARGETS_COLLECTION, sellerDocId), {
          id: sellerDocId,
          sellerUid,
          venditore: canonicalName.slice(0, 120),
          year: safeYear,
          note: safeNote,
          months: privateMonths,
          updatedByUid: uid,
          updatedByName,
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  if (syncOps.length > 0) {
    await Promise.allSettled(syncOps);
  }
}

// ============================================================================
// Cumulative Cross-Company (Palmucci + Nuova 4M) Engine + Weekly Breakdown
// ============================================================================

export interface FiSellerWeeklyStat {
  weekIndex: 1 | 2 | 3 | 4 | 5;
  label: string; // e.g. 'Sett. 1 (01-07)'
  vettureVendute: number;
  venditeContanti: number;
  praticheFi: number;
  margineNetto: number;
  insideaFlexyCount: number;
  shieldPackCount: number;
}

export interface FiAccessKeyEvaluation {
  code: FiAccessKeyCode;
  label: string;
  shortLabel: string;
  unit: string;
  enabled: boolean;
  sogliaMinima: number;
  actualValue: number;
  passed: boolean;
  detailText?: string; // e.g. '1/3 cont.' for INSIDEA_FLEXY
}

export interface FiSellerCumulativeMonthRow {
  venditore: string;
  sellerKey: string;
  sellerUid: string;
  memberUids: string[];
  memberNames: string[];
  sellerEmail: string;
  role?: SuiteRole;
  roleLabel: string;
  brandTeam: FiBrandTeam;
  sede: string;
  fromRolesDirectory: boolean;
  isSalesManager: boolean; // Responsabile Vendite: vende e rientra nei totali gruppo, ma non ha obiettivi/provvigioni
  brandLabel: string;
  personalNote: string;
  isConfigured: boolean;
  // Exemption / Guaranteed Step override
  guaranteedStep: 0 | 1 | 2 | 3; // 1|2|3 = esonero obiettivi con step garantito minimo
  exemptKeys: boolean; // true = esonero chiavi di accesso
  isGuaranteedActive: boolean; // true se lo step applicato proviene dal garantito (o se guaranteedStep > 0)
  // Cumulative actuals across Palmucci S.p.A. + Nuova 4M S.r.l.
  vettureVendute: number;
  venditeContanti: number;
  praticheFi: number;
  pratichePalmucci: number;
  praticheNuova4m: number;
  margineNetto: number;
  marginePalmucci: number;
  margineNuova4m: number;
  mediaMarginePratica: number; // margineNetto / praticheFi (€)
  volumeFinanziato: number;
  fpr: number; // %
  puntiIpp: number;
  ipp: number; // pt/F&I
  pvr: number; // €/vett.
  insideaFlexyCount: number;
  insideaFlexyPctOnCash: number; // % of Insidea Flexy over cash sales (33.33% = 1 every 3 cash)
  shieldPackCount: number;
  weeklyBreakdown: FiSellerWeeklyStat[];
  // Seller's OWN 3 Steps (Euro thresholds + % commission on Net Margin)
  appliedSteps: BackOfficeFiObjectiveStep[];
  earnedStep: 0 | 1 | 2 | 3; // Step maturato realmente dal margine netto
  reachedStep: 0 | 1 | 2 | 3; // Step effettivo applicato (max tra earnedStep e guaranteedStep)
  appliedStepSogliaEuro: number;
  appliedProvvigionePct: number;
  nextStepNumber: 1 | 2 | 3 | null;
  nextStepSogliaEuro: number | null;
  nextStepMissingEuro: number | null;
  progressToNextPct: number;
  // Seller's OWN 5 Access Keys
  appliedAccessKeys: BackOfficeFiAccessKeyConfig[];
  accessKeysEvaluation: FiAccessKeyEvaluation[];
  activeKeysCount: number;
  passedKeysCount: number;
  accessUnlocked: boolean;
  missingKeyLabels: string[];
  // Commission calculated as appliedProvvigionePct % of cumulative Net Margin
  provvigionePotenzialeEuro: number;
  provvigioneMaturataEuro: number;
  provvigioneBloccataEuro: number;
}

export interface FiCumulativeMonthAnalytics {
  year: number;
  month: string; // '01'..'12'
  monthLabel: string;
  plan: BackOfficeFiMonthPlan;
  rows: FiSellerCumulativeMonthRow[];
  weeklyTotals: FiSellerWeeklyStat[];
  totals: {
    sellersCount: number; // Venditori soggetti a obiettivi (esclusi responsabili vendite)
    salesManagersCount: number; // Responsabili Vendite presenti nel mese
    configuredSellersCount: number;
    exemptOrGuaranteedCount: number;
    step3Count: number;
    step2Count: number;
    step1Count: number;
    noStepCount: number;
    blockedByKeysCount: number;
    vettureVendute: number;
    venditeContanti: number;
    praticheFi: number;
    pratichePalmucci: number;
    praticheNuova4m: number;
    margineNetto: number;
    marginePalmucci: number;
    margineNuova4m: number;
    mediaMarginePratica: number;
    fpr: number;
    pvr: number;
    ipp: number;
    insideaFlexyCount: number;
    insideaFlexyPctOnCash: number;
    shieldPackCount: number;
    provvigionePotenzialeTotale: number;
    provvigioneMaturataTotale: number;
    provvigioneBloccataTotale: number;
  };
}

interface RawSellerMonthAccum {
  vettureVendute: number;
  venditeContanti: number;
  praticheFi: number;
  pratichePalmucci: number;
  praticheNuova4m: number;
  margineNetto: number;
  marginePalmucci: number;
  margineNuova4m: number;
  volumeFinanziato: number;
  puntiIpp: number;
  insideaFlexyCount: number;
  shieldPackCount: number;
  weeks: Record<1 | 2 | 3 | 4 | 5, FiSellerWeeklyStat>;
}

function getDaysInMonth(year: number, monthCode: string): number {
  const m = Number(monthCode) || 1;
  return new Date(year, m, 0).getDate();
}

function getWeekIndexFromIso(isoDate?: string): 1 | 2 | 3 | 4 | 5 {
  const day = Number(isoDate?.slice(8, 10) || '1');
  if (day <= 7) return 1;
  if (day <= 14) return 2;
  if (day <= 21) return 3;
  if (day <= 28) return 4;
  return 5;
}

function createEmptyWeeks(daysInMonth: number): Record<1 | 2 | 3 | 4 | 5, FiSellerWeeklyStat> {
  return {
    1: { weekIndex: 1, label: 'Sett. 1 (01-07)', vettureVendute: 0, venditeContanti: 0, praticheFi: 0, margineNetto: 0, insideaFlexyCount: 0, shieldPackCount: 0 },
    2: { weekIndex: 2, label: 'Sett. 2 (08-14)', vettureVendute: 0, venditeContanti: 0, praticheFi: 0, margineNetto: 0, insideaFlexyCount: 0, shieldPackCount: 0 },
    3: { weekIndex: 3, label: 'Sett. 3 (15-21)', vettureVendute: 0, venditeContanti: 0, praticheFi: 0, margineNetto: 0, insideaFlexyCount: 0, shieldPackCount: 0 },
    4: { weekIndex: 4, label: 'Sett. 4 (22-28)', vettureVendute: 0, venditeContanti: 0, praticheFi: 0, margineNetto: 0, insideaFlexyCount: 0, shieldPackCount: 0 },
    5: { weekIndex: 5, label: `Sett. 5 (29-${daysInMonth})`, vettureVendute: 0, venditeContanti: 0, praticheFi: 0, margineNetto: 0, insideaFlexyCount: 0, shieldPackCount: 0 },
  };
}

function createEmptyAccum(daysInMonth: number): RawSellerMonthAccum {
  return {
    vettureVendute: 0,
    venditeContanti: 0,
    praticheFi: 0,
    pratichePalmucci: 0,
    praticheNuova4m: 0,
    margineNetto: 0,
    marginePalmucci: 0,
    margineNuova4m: 0,
    volumeFinanziato: 0,
    puntiIpp: 0,
    insideaFlexyCount: 0,
    shieldPackCount: 0,
    weeks: createEmptyWeeks(daysInMonth),
  };
}

function matchesYearAndMonth(isoDate: string | undefined, year: number, month: string): boolean {
  if (!isoDate || !/^\d{4}-\d{2}/.test(isoDate)) return false;
  return Number(isoDate.slice(0, 4)) === year && isoDate.slice(5, 7) === month;
}

export function formatAccessKeyValue(code: FiAccessKeyCode, value: number): string {
  switch (code) {
    case 'FPR':
      return `${roundOne(value).toFixed(1)}%`;
    case 'INSIDEA_FLEXY':
      return `${roundTwo(value).toFixed(2)}%`;
    case 'IPP':
      return `${roundTwo(value).toFixed(2)}`;
    case 'PVR':
      return `${Math.round(value)} €`;
    case 'SHIELD_PACK':
      return String(Math.round(value));
    default:
      return String(value);
  }
}

export function computeFiCumulativeMonthAnalytics(params: {
  roleSellers: FiRoleSellerDirectoryEntry[]; // Primary source: sellers from Roles list (users + role_invites)
  allSales: BackOfficeSaleDoc[]; // Combined Palmucci S.p.A. + Nuova 4M S.r.l.
  allInsidea: BackOfficeInsideaPracticeDoc[]; // Combined Palmucci S.p.A. + Nuova 4M S.r.l.
  year: number;
  month: string; // '01'..'12'
  monthPlan: BackOfficeFiMonthPlan;
}): FiCumulativeMonthAnalytics {
  const { roleSellers, allSales, allInsidea, year, month, monthPlan } = params;

  const safeMonth = FI_MONTH_CODES.includes(month as (typeof FI_MONTH_CODES)[number])
    ? month
    : '01';
  const monthLabel = `${FI_MONTH_NAMES_IT[safeMonth]} ${year}`;
  const daysInMonth = getDaysInMonth(year, safeMonth);

  const canonicalNameByKey = new Map<string, string>();
  const signatureToKey = new Map<string, string>();
  const roleInfoByKey = new Map<string, FiRoleSellerDirectoryEntry>();
  const sellerPlanByKey = new Map<string, BackOfficeFiSellerMonthPlan>();

  const resolveOrRegisterKey = (rawName: string): string => {
    const clean = canonicalizeSellerName(rawName);
    if (!clean) return '';
    const exactKey = normalizeSellerKey(clean);
    if (canonicalNameByKey.has(exactKey)) return exactKey;
    const sig = sellerTokenSignature(clean);
    const existingBySig = sig ? signatureToKey.get(sig) : undefined;
    if (existingBySig) return existingBySig;
    canonicalNameByKey.set(exactKey, clean);
    if (sig) signatureToKey.set(sig, exactKey);
    return exactKey;
  };

  // 1) Register all sellers from the Roles directory FIRST (merging Bendini + Narducci -> Venditori Salone Pistoia)
  const mergedRoleSellers = mergeRoleSellersForPistoia(roleSellers || []);
  for (const rs of mergedRoleSellers) {
    if (isRemovedTestSellerName(rs.displayName, rs.email)) continue;
    const key = resolveOrRegisterKey(rs.displayName);
    if (!key) continue;
    const existing = roleInfoByKey.get(key);
    if (!existing || (!existing.uid && rs.uid)) {
      roleInfoByKey.set(key, rs);
    }
  }

  // 2) Attach any saved seller plans for the month
  for (const sp of monthPlan.sellerPlans || []) {
    if (isRemovedTestSellerName(sp.venditore)) continue;
    const key = resolveOrRegisterKey(sp.venditore);
    if (!key) continue;
    const existingPlan = sellerPlanByKey.get(key);
    if (!existingPlan || (!sellerPlanHasAnyConfig(existingPlan) && sellerPlanHasAnyConfig(sp))) {
      sellerPlanByKey.set(key, {
        ...sp,
        venditore: canonicalNameByKey.get(key) || canonicalizeSellerName(sp.venditore),
      });
    }
  }

  const accumByKey = new Map<string, RawSellerMonthAccum>();
  const getOrCreateAccum = (key: string): RawSellerMonthAccum => {
    let acc = accumByKey.get(key);
    if (!acc) {
      acc = createEmptyAccum(daysInMonth);
      accumByKey.set(key, acc);
    }
    return acc;
  };

  // 3) Aggregate Sales across BOTH Palmucci S.p.A. and Nuova 4M S.r.l.
  for (const sale of allSales) {
    if (
      isContractReversed(sale) ||
      isStornoContract(sale) ||
      isAutoImmatricolazione(sale) ||
      isManualImmatricolazione(sale) ||
      isManualFiLiquidazione(sale)
    ) {
      continue;
    }
    if (!matchesYearAndMonth(sale.dataContratto, year, safeMonth)) continue;

    const rawSeller = (sale.venditoreNome || '').trim().replace(/\s+/g, ' ');
    if (!rawSeller || isRemovedTestSellerName(rawSeller)) continue;
    const key = resolveOrRegisterKey(rawSeller);
    if (!key) continue;

    const acc = getOrCreateAccum(key);
    const wk = acc.weeks[getWeekIndexFromIso(sale.dataContratto)];
    acc.vettureVendute += 1;
    wk.vettureVendute += 1;

    if (sale.modalitaPagamento === 'CONTANTI') {
      acc.venditeContanti += 1;
      wk.venditeContanti += 1;
    } else if (isFiPaymentMethod(sale.modalitaPagamento)) {
      const mNet = computeFiMargineNettoPratica(sale).margineNetto;
      acc.praticheFi += 1;
      acc.margineNetto += mNet;
      acc.volumeFinanziato += Number(sale.fiImportoFinanziato || 0);
      acc.puntiIpp += computeSaleIppScore(sale).points;
      wk.praticheFi += 1;
      wk.margineNetto = roundTwo(wk.margineNetto + mNet);
      if (sale.company === 'NUOVA 4M SRL') {
        acc.praticheNuova4m += 1;
        acc.margineNuova4m += mNet;
      } else {
        acc.pratichePalmucci += 1;
        acc.marginePalmucci += mNet;
      }
    }
  }

  // 4) Aggregate Insidea Flexy & Shield Pack across BOTH companies
  for (const prac of allInsidea) {
    if (!matchesYearAndMonth(prac.dataAttivazione, year, safeMonth)) continue;
    const rawSeller = (prac.venditoreNome || '').trim().replace(/\s+/g, ' ');
    if (!rawSeller || isRemovedTestSellerName(rawSeller)) continue;
    const key = resolveOrRegisterKey(rawSeller);
    if (!key) continue;

    const acc = getOrCreateAccum(key);
    const wk = acc.weeks[getWeekIndexFromIso(prac.dataAttivazione)];
    for (const pol of prac.polizze || []) {
      if (pol?.tipoPolizza === 'FLEXY') {
        acc.insideaFlexyCount += 1;
        wk.insideaFlexyCount += 1;
      } else if (pol?.tipoPolizza === 'SHIELD_PACK') {
        acc.shieldPackCount += 1;
        wk.shieldPackCount += 1;
      }
    }
  }

  const rows: FiSellerCumulativeMonthRow[] = [];
  const totalWeeksAccum = createEmptyWeeks(daysInMonth);

  let sellersCount = 0;
  let salesManagersCount = 0;
  let configuredSellersCount = 0;
  let exemptOrGuaranteedCount = 0;
  let step3Count = 0;
  let step2Count = 0;
  let step1Count = 0;
  let noStepCount = 0;
  let blockedByKeysCount = 0;
  let totVetture = 0;
  let totContanti = 0;
  let totPratiche = 0;
  let totPratichePalmucci = 0;
  let totPraticheNuova4m = 0;
  let totMargine = 0;
  let totMarginePalmucci = 0;
  let totMargineNuova4m = 0;
  let totPuntiIpp = 0;
  let totFlexy = 0;
  let totShield = 0;
  let totProvvPotenziale = 0;
  let totProvvMaturata = 0;
  let totProvvBloccata = 0;

  const sortedKeys = Array.from(canonicalNameByKey.keys()).sort((a, b) =>
    (canonicalNameByKey.get(a) || '').localeCompare(canonicalNameByKey.get(b) || '', 'it')
  );

  for (const key of sortedKeys) {
    const venditore = canonicalNameByKey.get(key) || key;
    const roleInfo = roleInfoByKey.get(key);
    const isSalesManager = Boolean(
      !isTargetEligibleSellerOrManager(roleInfo || { displayName: venditore }) &&
        (roleInfo?.isSalesManager || isSalesManagerWithoutTargets(roleInfo))
    );
    const acc = accumByKey.get(key) || createEmptyAccum(daysInMonth);

    // Include Sales Managers in the month table & totals ONLY if they actually have activity (sales / F&I / Insidea)
    // OR keep all regular sellers from the Roles directory even with 0 activity
    const hasMonthActivity =
      acc.vettureVendute > 0 ||
      acc.praticheFi > 0 ||
      acc.insideaFlexyCount > 0 ||
      acc.shieldPackCount > 0;
    if (isSalesManager && !hasMonthActivity) {
      continue;
    }

    const sellerPlan = isSalesManager ? undefined : sellerPlanByKey.get(key);
    const appliedSteps = normalizeObjectiveSteps(sellerPlan?.steps);
    const appliedAccessKeys = normalizeAccessKeys(sellerPlan?.accessKeys);
    const rawGuaranteed = Number(sellerPlan?.guaranteedStep || 0);
    const guaranteedStep: 0 | 1 | 2 | 3 =
      !isSalesManager &&
      (rawGuaranteed === 1 || rawGuaranteed === 2 || rawGuaranteed === 3)
        ? rawGuaranteed
        : 0;
    const exemptKeys = !isSalesManager && Boolean(sellerPlan?.exemptKeys);
    const isConfigured = !isSalesManager && sellerPlanHasAnyConfig(sellerPlan);

    if (isSalesManager) {
      salesManagersCount += 1;
    } else {
      sellersCount += 1;
      if (isConfigured) configuredSellersCount += 1;
      if (guaranteedStep > 0 || exemptKeys) exemptOrGuaranteedCount += 1;
    }

    const margineNetto = roundTwo(acc.margineNetto);
    const mediaMarginePratica = acc.praticheFi > 0 ? roundTwo(margineNetto / acc.praticheFi) : 0;
    const puntiIpp = roundTwo(acc.puntiIpp);
    const fpr = acc.vettureVendute > 0 ? roundOne((acc.praticheFi / acc.vettureVendute) * 100) : 0;
    const pvr = acc.vettureVendute > 0 ? roundTwo(margineNetto / acc.vettureVendute) : 0;
    const ipp = acc.praticheFi > 0 ? roundTwo(puntiIpp / acc.praticheFi) : 0;
    // Insidea Flexy penetration on cash sales (33.33% = 1 every 3 cash sales)
    const insideaFlexyPctOnCash =
      acc.venditeContanti > 0
        ? roundTwo((acc.insideaFlexyCount / acc.venditeContanti) * 100)
        : acc.insideaFlexyCount > 0
          ? 100
          : 0;

    // Evaluate highest earned Step (3 -> 2 -> 1) against cumulative Net Margin (€)
    const step1 = appliedSteps.find((s) => s.step === 1)!;
    const step2 = appliedSteps.find((s) => s.step === 2)!;
    const step3 = appliedSteps.find((s) => s.step === 3)!;

    let earnedStep: 0 | 1 | 2 | 3 = 0;
    if (!isSalesManager) {
      if (step3.sogliaMargineEuro > 0 && margineNetto >= step3.sogliaMargineEuro) {
        earnedStep = 3;
      } else if (step2.sogliaMargineEuro > 0 && margineNetto >= step2.sogliaMargineEuro) {
        earnedStep = 2;
      } else if (step1.sogliaMargineEuro > 0 && margineNetto >= step1.sogliaMargineEuro) {
        earnedStep = 1;
      }
    }

    // Apply Guaranteed Step override (takes max of earnedStep and guaranteedStep)
    const reachedStep: 0 | 1 | 2 | 3 = isSalesManager
      ? 0
      : (Math.max(earnedStep, guaranteedStep) as 0 | 1 | 2 | 3);
    const isGuaranteedActive = !isSalesManager && guaranteedStep > 0 && reachedStep === guaranteedStep && guaranteedStep > earnedStep;

    const effectiveStepObj =
      reachedStep === 3
        ? step3
        : reachedStep === 2
          ? step2
          : reachedStep === 1
            ? step1
            : null;
    const appliedStepSogliaEuro = effectiveStepObj ? effectiveStepObj.sogliaMargineEuro : 0;
    const appliedProvvigionePct = effectiveStepObj ? effectiveStepObj.provvigionePct : 0;

    // Progress toward next Euro step
    let nextStepNumber: 1 | 2 | 3 | null = null;
    let nextStepSogliaEuro: number | null = null;
    let nextStepMissingEuro: number | null = null;
    let progressToNextPct = 0;

    if (!isSalesManager) {
      if (reachedStep === 0 && step1.sogliaMargineEuro > 0) {
        nextStepNumber = 1;
        nextStepSogliaEuro = step1.sogliaMargineEuro;
        nextStepMissingEuro = roundTwo(Math.max(0, step1.sogliaMargineEuro - margineNetto));
        progressToNextPct = Math.min(
          100,
          Math.max(0, roundOne((margineNetto / step1.sogliaMargineEuro) * 100))
        );
      } else if (reachedStep === 1 && step2.sogliaMargineEuro > 0) {
        nextStepNumber = 2;
        nextStepSogliaEuro = step2.sogliaMargineEuro;
        nextStepMissingEuro = roundTwo(Math.max(0, step2.sogliaMargineEuro - margineNetto));
        progressToNextPct = Math.min(
          100,
          Math.max(0, roundOne((margineNetto / step2.sogliaMargineEuro) * 100))
        );
      } else if (reachedStep === 2 && step3.sogliaMargineEuro > 0) {
        nextStepNumber = 3;
        nextStepSogliaEuro = step3.sogliaMargineEuro;
        nextStepMissingEuro = roundTwo(Math.max(0, step3.sogliaMargineEuro - margineNetto));
        progressToNextPct = Math.min(
          100,
          Math.max(0, roundOne((margineNetto / step3.sogliaMargineEuro) * 100))
        );
      } else if (reachedStep === 3) {
        progressToNextPct = 100;
      }
    }

    // Evaluate seller's OWN 5 Access Keys
    const actualByKeyCode: Record<FiAccessKeyCode, number> = {
      FPR: fpr,
      IPP: ipp,
      PVR: pvr,
      INSIDEA_FLEXY: insideaFlexyPctOnCash,
      SHIELD_PACK: acc.shieldPackCount,
    };

    const accessKeysEvaluation: FiAccessKeyEvaluation[] = FI_ACCESS_KEY_CATALOG.map((meta) => {
      const cfg = isSalesManager
        ? { code: meta.code, enabled: false, sogliaMinima: meta.defaultThreshold }
        : appliedAccessKeys.find((k) => k.code === meta.code) || {
            code: meta.code,
            enabled: false,
            sogliaMinima: meta.defaultThreshold,
          };
      const actualValue = actualByKeyCode[meta.code];
      let passed = !cfg.enabled || actualValue >= cfg.sogliaMinima;
      // For Insidea Flexy on cash sales: if the seller made 0 cash sales, they have 0 required Flexy on cash
      if (meta.code === 'INSIDEA_FLEXY' && cfg.enabled && acc.venditeContanti === 0) {
        passed = true;
      }
      const detailText =
        meta.code === 'INSIDEA_FLEXY'
          ? `${acc.insideaFlexyCount}/${acc.venditeContanti} cont.`
          : undefined;
      return {
        code: meta.code,
        label: meta.label,
        shortLabel: meta.shortLabel,
        unit: meta.unit,
        enabled: cfg.enabled,
        sogliaMinima: cfg.sogliaMinima,
        actualValue,
        passed,
        detailText,
      };
    });

    const enabledEvals = accessKeysEvaluation.filter((e) => e.enabled);
    const passedEvals = enabledEvals.filter((e) => e.passed);
    // Access keys are automatically unlocked when exemptKeys is ON or guaranteedStep is set or user is Sales Manager
    const keysBypassed = isSalesManager || exemptKeys || guaranteedStep > 0;
    const accessUnlocked =
      keysBypassed || enabledEvals.length === 0 || passedEvals.length === enabledEvals.length;
    const missingKeyLabels = keysBypassed
      ? []
      : enabledEvals.filter((e) => !e.passed).map((e) => e.shortLabel);

    // Percentage commission on seller's cumulative Net Margin (€) (0 for Sales Managers)
    const provvigionePotenzialeEuro =
      !isSalesManager && reachedStep > 0 && margineNetto > 0 && appliedProvvigionePct > 0
        ? roundTwo((margineNetto * appliedProvvigionePct) / 100)
        : 0;
    const provvigioneMaturataEuro = accessUnlocked ? provvigionePotenzialeEuro : 0;
    const provvigioneBloccataEuro = !accessUnlocked ? provvigionePotenzialeEuro : 0;

    if (!isSalesManager) {
      if (reachedStep === 3) step3Count += 1;
      else if (reachedStep === 2) step2Count += 1;
      else if (reachedStep === 1) step1Count += 1;
      else noStepCount += 1;

      if (reachedStep > 0 && !accessUnlocked) blockedByKeysCount += 1;
    }

    // Group totals ALWAYS include BOTH sellers AND Sales Managers who sold vehicles
    totVetture += acc.vettureVendute;
    totContanti += acc.venditeContanti;
    totPratiche += acc.praticheFi;
    totPratichePalmucci += acc.pratichePalmucci;
    totPraticheNuova4m += acc.praticheNuova4m;
    totMargine += margineNetto;
    totMarginePalmucci += acc.marginePalmucci;
    totMargineNuova4m += acc.margineNuova4m;
    totPuntiIpp += puntiIpp;
    totFlexy += acc.insideaFlexyCount;
    totShield += acc.shieldPackCount;
    totProvvPotenziale += provvigionePotenzialeEuro;
    totProvvMaturata += provvigioneMaturataEuro;
    totProvvBloccata += provvigioneBloccataEuro;

    for (const wIdx of [1, 2, 3, 4, 5] as const) {
      totalWeeksAccum[wIdx].vettureVendute += acc.weeks[wIdx].vettureVendute;
      totalWeeksAccum[wIdx].venditeContanti += acc.weeks[wIdx].venditeContanti;
      totalWeeksAccum[wIdx].praticheFi += acc.weeks[wIdx].praticheFi;
      totalWeeksAccum[wIdx].margineNetto = roundTwo(
        totalWeeksAccum[wIdx].margineNetto + acc.weeks[wIdx].margineNetto
      );
      totalWeeksAccum[wIdx].insideaFlexyCount += acc.weeks[wIdx].insideaFlexyCount;
      totalWeeksAccum[wIdx].shieldPackCount += acc.weeks[wIdx].shieldPackCount;
    }

    const weeklyBreakdown: FiSellerWeeklyStat[] = ([1, 2, 3, 4, 5] as const)
      .filter((w) => w !== 5 || daysInMonth > 28)
      .map((w) => acc.weeks[w]);

    rows.push({
      venditore,
      sellerKey: key,
      sellerUid: roleInfo?.uid || '',
      memberUids:
        roleInfo?.memberUids && roleInfo.memberUids.length > 0
          ? roleInfo.memberUids
          : roleInfo?.uid
            ? [roleInfo.uid]
            : [],
      memberNames:
        roleInfo?.memberNames && roleInfo.memberNames.length > 0
          ? roleInfo.memberNames
          : venditore === PISTOIA_SALONE_GROUP_NAME
            ? ['Bendini Massimiliano', 'Narducci Roberto']
            : [],
      sellerEmail: roleInfo?.email || '',
      role: roleInfo?.role,
      roleLabel: roleInfo?.roleLabel || '',
      brandTeam: getBrandTeamFromRole(roleInfo?.role),
      sede: roleInfo?.sede || '',
      fromRolesDirectory: Boolean(roleInfo),
      isSalesManager,
      brandLabel: sellerPlan?.brandLabel || '',
      personalNote: sellerPlan?.note || '',
      isConfigured,
      guaranteedStep,
      exemptKeys,
      isGuaranteedActive,
      vettureVendute: acc.vettureVendute,
      venditeContanti: acc.venditeContanti,
      praticheFi: acc.praticheFi,
      pratichePalmucci: acc.pratichePalmucci,
      praticheNuova4m: acc.praticheNuova4m,
      margineNetto,
      marginePalmucci: roundTwo(acc.marginePalmucci),
      margineNuova4m: roundTwo(acc.margineNuova4m),
      mediaMarginePratica,
      volumeFinanziato: roundTwo(acc.volumeFinanziato),
      fpr,
      puntiIpp,
      ipp,
      pvr,
      insideaFlexyCount: acc.insideaFlexyCount,
      insideaFlexyPctOnCash,
      shieldPackCount: acc.shieldPackCount,
      weeklyBreakdown,
      appliedSteps,
      earnedStep,
      reachedStep,
      appliedStepSogliaEuro,
      appliedProvvigionePct,
      nextStepNumber,
      nextStepSogliaEuro,
      nextStepMissingEuro,
      progressToNextPct,
      appliedAccessKeys,
      accessKeysEvaluation,
      activeKeysCount: enabledEvals.length,
      passedKeysCount: passedEvals.length,
      accessUnlocked,
      missingKeyLabels,
      provvigionePotenzialeEuro,
      provvigioneMaturataEuro,
      provvigioneBloccataEuro,
    });
  }

  const weeklyTotals: FiSellerWeeklyStat[] = ([1, 2, 3, 4, 5] as const)
    .filter((w) => w !== 5 || daysInMonth > 28)
    .map((w) => totalWeeksAccum[w]);

  return {
    year,
    month: safeMonth,
    monthLabel,
    plan: monthPlan,
    rows,
    weeklyTotals,
    totals: {
      sellersCount,
      salesManagersCount,
      configuredSellersCount,
      exemptOrGuaranteedCount,
      step3Count,
      step2Count,
      step1Count,
      noStepCount,
      blockedByKeysCount,
      vettureVendute: totVetture,
      venditeContanti: totContanti,
      praticheFi: totPratiche,
      pratichePalmucci: totPratichePalmucci,
      praticheNuova4m: totPraticheNuova4m,
      margineNetto: roundTwo(totMargine),
      marginePalmucci: roundTwo(totMarginePalmucci),
      margineNuova4m: roundTwo(totMargineNuova4m),
      mediaMarginePratica: totPratiche > 0 ? roundTwo(totMargine / totPratiche) : 0,
      fpr: totVetture > 0 ? roundOne((totPratiche / totVetture) * 100) : 0,
      pvr: totVetture > 0 ? roundTwo(totMargine / totVetture) : 0,
      ipp: totPratiche > 0 ? roundTwo(totPuntiIpp / totPratiche) : 0,
      insideaFlexyCount: totFlexy,
      insideaFlexyPctOnCash:
        totContanti > 0 ? roundTwo((totFlexy / totContanti) * 100) : totFlexy > 0 ? 100 : 0,
      shieldPackCount: totShield,
      provvigionePotenzialeTotale: roundTwo(totProvvPotenziale),
      provvigioneMaturataTotale: roundTwo(totProvvMaturata),
      provvigioneBloccataTotale: roundTwo(totProvvBloccata),
    },
  };
}

// ============================================================================
// Structured Message Templates for Seller Communication
// (Obiettivi del Mese · Andamento Settimanale & Scostamenti · Risultato Finale)
// ============================================================================

export type FiSellerMessageType =
  | 'OBIETTIVI_MESE'
  | 'ANDAMENTO_SETTIMANALE'
  | 'RISULTATO_FINALE';

function fmtEuroPlain(v: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(v) ? v : 0);
}

function fmtEuroInt(v: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(v) ? v : 0);
}

function stepLabel(step: 0 | 1 | 2 | 3): string {
  if (step === 3) return '3° Step';
  if (step === 2) return '2° Step';
  if (step === 1) return '1° Step';
  return 'Nessuno step';
}

function formatKeyGap(ev: FiAccessKeyEvaluation): string {
  const diff = roundTwo(ev.actualValue - ev.sogliaMinima);
  const sign = diff >= 0 ? '+' : '';
  if (ev.code === 'FPR') return `${sign}${roundOne(diff).toFixed(1)}%`;
  if (ev.code === 'INSIDEA_FLEXY') return `${sign}${diff.toFixed(2)}%`;
  if (ev.code === 'IPP') return `${sign}${diff.toFixed(2)} pt`;
  if (ev.code === 'PVR') return `${sign}${Math.round(diff)} €`;
  return `${sign}${Math.round(diff)}`;
}

export function buildFiSellerMessageTemplate(params: {
  row: FiSellerCumulativeMonthRow;
  monthLabel: string;
  monthNote?: string;
  type: FiSellerMessageType;
}): { oggetto: string; messaggio: string } {
  const { row, monthLabel, monthNote, type } = params;
  const brandLine = row.brandLabel ? ` (${row.brandLabel})` : '';
  const enabledKeys = row.accessKeysEvaluation.filter((e) => e.enabled);

  if (type === 'OBIETTIVI_MESE') {
    const stepsLines = row.appliedSteps
      .map((s) => {
        if (s.sogliaMargineEuro <= 0) return `• ${s.step}° Step: non impostato`;
        const calcDetail =
          s.nrFinanziamenti > 0 && s.mediaFinanziamentoEuro > 0
            ? ` (${s.nrFinanziamenti} fin. × ${fmtEuroInt(s.mediaFinanziamentoEuro)})`
            : '';
        return `• ${s.step}° Step: ${fmtEuroInt(s.sogliaMargineEuro)}${calcDetail} → Provvigione ${s.provvigionePct.toFixed(2)}% sul Margine Netto`;
      })
      .join('\n');

    const keysLines =
      enabledKeys.length === 0
        ? '• Nessuna chiave di accesso attiva per questo mese.'
        : enabledKeys
            .map((k) => {
              const extra =
                k.code === 'INSIDEA_FLEXY'
                  ? ' su vendite in contanti (1 ogni 3 contanti)'
                  : '';
              return `• ${k.label}: soglia minima >= ${formatAccessKeyValue(k.code, k.sogliaMinima)}${extra}`;
            })
            .join('\n');

    const noteBlock = [
      monthNote?.trim() ? `Nota mese: ${monthNote.trim()}` : '',
      row.personalNote?.trim() ? `Nota personale: ${row.personalNote.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const oggetto = `Obiettivi F&I ${monthLabel} — ${row.venditore}`.slice(0, 160);
    const messaggio = [
      `Ciao ${row.venditore}${brandLine},`,
      `di seguito i tuoi obiettivi F&I cumulativi (Palmucci S.p.A. + Nuova 4M S.r.l.) per ${monthLabel}:`,
      '',
      '3 STEP OBIETTIVI (Soglia Margine Netto € e % Provvigione):',
      stepsLines,
      '',
      'CHIAVI DI ACCESSO DEL MESE:',
      keysLines,
      noteBlock ? `\n${noteBlock}` : '',
      '',
      'Buon lavoro!',
    ]
      .filter((line) => line !== undefined)
      .join('\n')
      .slice(0, 2000);

    return { oggetto, messaggio };
  }

  if (type === 'ANDAMENTO_SETTIMANALE') {
    const weekLines = row.weeklyBreakdown
      .map(
        (w) =>
          `• ${w.label}: ${w.praticheFi} F&I / ${w.vettureVendute} vett. (${w.venditeContanti} cont.) · Margine ${fmtEuroInt(w.margineNetto)}`
      )
      .join('\n');

    const stepGapLines = row.appliedSteps
      .filter((s) => s.sogliaMargineEuro > 0)
      .map((s) => {
        const diff = roundTwo(row.margineNetto - s.sogliaMargineEuro);
        if (diff >= 0) {
          return `• ${s.step}° Step (${fmtEuroInt(s.sogliaMargineEuro)} · ${s.provvigionePct.toFixed(2)}%): RAGGIUNTO (+${fmtEuroInt(diff)})`;
        }
        return `• ${s.step}° Step (${fmtEuroInt(s.sogliaMargineEuro)} · ${s.provvigionePct.toFixed(2)}%): mancano ${fmtEuroInt(Math.abs(diff))}`;
      })
      .join('\n');

    const keysGapLines =
      enabledKeys.length === 0
        ? '• Nessuna chiave di accesso attiva.'
        : enabledKeys
            .map((k) => {
              const detail = k.detailText ? ` [${k.detailText}]` : '';
              const statusTxt = k.passed
                ? 'OK'
                : `SCOSTAMENTO ${formatKeyGap(k)}`;
              return `• ${k.label}: attuale ${formatAccessKeyValue(k.code, k.actualValue)}${detail} vs soglia ${formatAccessKeyValue(k.code, k.sogliaMinima)} → ${statusTxt}`;
            })
            .join('\n');

    const oggetto = `Andamento Settimanale & Scostamenti F&I ${monthLabel} — ${row.venditore}`.slice(
      0,
      160
    );
    const messaggio = [
      `Ciao ${row.venditore}${brandLine},`,
      `ecco il riepilogo dell'andamento settimanale F&I cumulativo (Palmucci + Nuova 4M) per ${monthLabel}:`,
      '',
      `SITUAZIONE ATTUALE:`,
      `• Vetture: ${row.vettureVendute} (di cui ${row.venditeContanti} contanti) · Pratiche F&I: ${row.praticheFi} (Palmucci ${row.pratichePalmucci} · Nuova 4M ${row.praticheNuova4m})`,
      `• Margine Netto cumulativo: ${fmtEuroPlain(row.margineNetto)} (media ${fmtEuroInt(row.mediaMarginePratica)}/fin.)`,
      '',
      'ANDAMENTO PER SETTIMANA:',
      weekLines,
      '',
      'SCOSTAMENTO RISPETTO AGLI STEP:',
      stepGapLines || '• Step mensili non ancora configurati.',
      '',
      'SCOSTAMENTO CHIAVI DI ACCESSO:',
      keysGapLines,
      '',
      `Provvigione stimata ad oggi: ${
        row.reachedStep > 0 && !row.accessUnlocked
          ? `${fmtEuroPlain(0)} (BLOCCATA da chiavi — potenziale ${fmtEuroPlain(row.provvigionePotenzialeEuro)})`
          : fmtEuroPlain(row.provvigioneMaturataEuro)
      }`,
    ]
      .join('\n')
      .slice(0, 2000);

    return { oggetto, messaggio };
  }

  // RISULTATO_FINALE
  const keysFinalLines =
    enabledKeys.length === 0
      ? '• Nessuna chiave di accesso attiva.'
      : enabledKeys
          .map((k) => {
            const detail = k.detailText ? ` [${k.detailText}]` : '';
            return `• ${k.label}: ${formatAccessKeyValue(k.code, k.actualValue)}${detail} / soglia ${formatAccessKeyValue(k.code, k.sogliaMinima)} → ${k.passed ? 'RAGGIUNTA' : 'NON RAGGIUNTA'}`;
          })
          .join('\n');

  const guaranteedNote =
    row.guaranteedStep > 0
      ? ` (ESONERO OBIETTIVI — ${row.guaranteedStep}° Step Garantito)`
      : row.exemptKeys
        ? ' (Esonero Chiavi di Accesso)'
        : '';

  const finalOutcomeLine =
    row.reachedStep === 0
      ? `• Step raggiunto: Nessuno step raggiunto → Provvigione finale: ${fmtEuroPlain(0)}`
      : row.accessUnlocked
        ? `• Step applicato: ${stepLabel(row.reachedStep)}${guaranteedNote} (${row.appliedProvvigionePct.toFixed(2)}% sul Margine Netto) → PROVVIGIONE MATURATA: ${fmtEuroPlain(row.provvigioneMaturataEuro)}`
        : `• Step raggiunto: ${stepLabel(row.reachedStep)} (${row.appliedProvvigionePct.toFixed(2)}%) ma BLOCCATO per chiavi mancanti (${row.missingKeyLabels.join(', ')}) → Provvigione maturata: ${fmtEuroPlain(0)} (potenziale bloccata: ${fmtEuroPlain(row.provvigionePotenzialeEuro)})`;

  const oggetto = `Risultato Finale F&I ${monthLabel} — ${row.venditore}`.slice(0, 160);
  const messaggio = [
    `Ciao ${row.venditore}${brandLine},`,
    `di seguito il risultato finale F&I cumulativo (Palmucci S.p.A. + Nuova 4M S.r.l.) per ${monthLabel}:`,
    '',
    'CONSUNTIVO FINALE:',
    `• Vetture totali: ${row.vettureVendute} (di cui ${row.venditeContanti} contanti)`,
    `• Pratiche F&I: ${row.praticheFi} (Palmucci ${row.pratichePalmucci} · Nuova 4M ${row.praticheNuova4m})`,
    `• Margine Netto cumulativo: ${fmtEuroPlain(row.margineNetto)} (media ${fmtEuroInt(row.mediaMarginePratica)}/fin.)`,
    `• Indici: FPR ${row.fpr.toFixed(1)}% · I.P.P. ${row.ipp.toFixed(2)} · PVR ${Math.round(row.pvr)} € · Flexy ${row.insideaFlexyPctOnCash.toFixed(2)}% (${row.insideaFlexyCount}/${row.venditeContanti} cont.) · Shield Pack ${row.shieldPackCount}`,
    '',
    'VERIFICA CHIAVI DI ACCESSO:',
    row.guaranteedStep > 0 || row.exemptKeys
      ? '• Esonero chiavi attivo: provvigione sbloccata.'
      : keysFinalLines,
    '',
    'ESITO PROVVIGIONI:',
    finalOutcomeLine,
  ]
    .join('\n')
    .slice(0, 2000);

  return { oggetto, messaggio };
}

// ============================================================================
// Group Weekly / Final Report Templates for Sales Managers & Owners
// ============================================================================

export type FiExecutiveReportType = 'REPORT_SETTIMANALE' | 'REPORT_FINALE';

export function buildFiExecutiveReportTemplate(params: {
  analytics: FiCumulativeMonthAnalytics;
  type: FiExecutiveReportType;
}): { oggetto: string; messaggio: string } {
  const { analytics, type } = params;
  const t = analytics.totals;

  const sortedRows = [...analytics.rows].sort(
    (a, b) =>
      b.margineNetto - a.margineNetto ||
      b.praticheFi - a.praticheFi ||
      a.venditore.localeCompare(b.venditore, 'it')
  );

  const sellersLines = sortedRows
    .map((r) => {
      if (r.isSalesManager) {
        return `• ${r.venditore} [Resp. Vendite]: ${r.praticheFi} F&I/${r.vettureVendute}v · Marg. ${fmtEuroInt(r.margineNetto)} (incluso nei totali, no ob.)`;
      }
      const stepTag =
        r.guaranteedStep > 0
          ? `${r.guaranteedStep}°S GAR.`
          : r.reachedStep > 0
            ? `${r.reachedStep}°S${r.accessUnlocked ? '' : ' BLOCC.'}`
            : '0S';
      return `• ${r.venditore}: ${r.praticheFi} F&I/${r.vettureVendute}v · Marg. ${fmtEuroInt(r.margineNetto)} · ${stepTag} · Provv. ${fmtEuroInt(r.provvigioneMaturataEuro)}`;
    })
    .join('\n');

  if (type === 'REPORT_SETTIMANALE') {
    const weekLines = analytics.weeklyTotals
      .map(
        (w) =>
          `• ${w.label}: ${w.praticheFi} F&I / ${w.vettureVendute} vett. (${w.venditeContanti} cont.) · Margine ${fmtEuroInt(w.margineNetto)}`
      )
      .join('\n');

    const oggetto = `Report Settimanale F&I Gruppo — ${analytics.monthLabel}`.slice(0, 160);
    const messaggio = [
      `REPORT SETTIMANALE F&I CUMULATIVO GRUPPO — ${analytics.monthLabel}`,
      '(Palmucci S.p.A. + Nuova 4M S.r.l., incluse vendite Responsabili Vendite)',
      '',
      'TOTALI GRUPPO AD OGGI:',
      `• Vetture: ${t.vettureVendute} (${t.venditeContanti} contanti) · Pratiche F&I: ${t.praticheFi} (Palmucci ${t.pratichePalmucci} · Nuova 4M ${t.praticheNuova4m})`,
      `• Margine Netto Cumulativo: ${fmtEuroPlain(t.margineNetto)} (media ${fmtEuroInt(t.mediaMarginePratica)}/fin.)`,
      `• Indici Gruppo: FPR ${t.fpr.toFixed(1)}% · I.P.P. ${t.ipp.toFixed(2)} · PVR ${Math.round(t.pvr)} € · Flexy ${t.insideaFlexyPctOnCash.toFixed(2)}% (${t.insideaFlexyCount}/${t.venditeContanti} cont.) · Shield ${t.shieldPackCount}`,
      `• Step Venditori: 3°:${t.step3Count} · 2°:${t.step2Count} · 1°:${t.step1Count} · Nessuno:${t.noStepCount} · Bloccati chiavi:${t.blockedByKeysCount}`,
      `• Provvigioni maturate ad oggi: ${fmtEuroPlain(t.provvigioneMaturataTotale)} (bloccate: ${fmtEuroPlain(t.provvigioneBloccataTotale)})`,
      '',
      'ANDAMENTO SETTIMANALE GRUPPO:',
      weekLines,
      '',
      'DETTAGLIO PER VENDITORE / RESPONSABILE:',
      sellersLines || '• Nessun dato nel mese.',
    ]
      .join('\n')
      .slice(0, 2000);

    return { oggetto, messaggio };
  }

  // REPORT_FINALE
  const oggetto = `Report Finale Mensile F&I Gruppo — ${analytics.monthLabel}`.slice(0, 160);
  const messaggio = [
    `CONSUNTIVO FINALE F&I CUMULATIVO GRUPPO — ${analytics.monthLabel}`,
    '(Palmucci S.p.A. + Nuova 4M S.r.l., incluse vendite Responsabili Vendite)',
    '',
    'RISULTATI FINALI GRUPPO:',
    `• Vetture totali: ${t.vettureVendute} (${t.venditeContanti} contanti) · Pratiche F&I: ${t.praticheFi}`,
    `• Ripartizione aziende: Palmucci ${t.pratichePalmucci} F&I (${fmtEuroInt(t.marginePalmucci)}) · Nuova 4M ${t.praticheNuova4m} F&I (${fmtEuroInt(t.margineNuova4m)})`,
    `• Margine Netto Finale: ${fmtEuroPlain(t.margineNetto)} (media ${fmtEuroInt(t.mediaMarginePratica)}/fin.)`,
    `• Indici Finali: FPR ${t.fpr.toFixed(1)}% · I.P.P. ${t.ipp.toFixed(2)} · PVR ${Math.round(t.pvr)} € · Flexy ${t.insideaFlexyPctOnCash.toFixed(2)}% (${t.insideaFlexyCount}/${t.venditeContanti} cont.) · Shield ${t.shieldPackCount}`,
    `• Step Venditori: 3°:${t.step3Count} · 2°:${t.step2Count} · 1°:${t.step1Count} · Nessuno:${t.noStepCount} · Esoneri/Garantiti:${t.exemptOrGuaranteedCount} · Bloccati:${t.blockedByKeysCount}`,
    `• Totale Provvigioni Maturate: ${fmtEuroPlain(t.provvigioneMaturataTotale)} (Bloccate da chiavi: ${fmtEuroPlain(t.provvigioneBloccataTotale)})`,
    '',
    'RIEPILOGO VENDITORI & RESPONSABILI:',
    sellersLines || '• Nessun dato nel mese.',
  ]
    .join('\n')
    .slice(0, 2000);

  return { oggetto, messaggio };
}

// ============================================================================
// Excel & PDF Exporters
// ============================================================================

export interface FiTargetsReportExportOptions {
  scopeLabel?: string;
  filePrefix?: string;
  rowsOverride?: FiSellerCumulativeMonthRow[];
}

export function exportFiCumulativeTargetsToExcel(
  analytics: FiCumulativeMonthAnalytics,
  options?: FiTargetsReportExportOptions
): void {
  const wb = XLSX.utils.book_new();
  const scopeLabel = options?.scopeLabel || 'Gruppo Completo (Palmucci + Nuova 4M)';
  const sourceRows = options?.rowsOverride || analytics.rows;

  const rows = sourceRows.map((r) => {
    const s1 = r.appliedSteps[0];
    const s2 = r.appliedSteps[1];
    const s3 = r.appliedSteps[2];
    const memberInfo = r.memberNames.length > 0 ? ` [${r.memberNames.join(' + ')}]` : '';
    return {
      Venditore: `${r.venditore}${memberInfo}`,
      Ruolo: r.roleLabel || '',
      'Brand / Reparto': r.brandLabel || '',
      'Vetture Cumul.': r.vettureVendute,
      'Vendite Contanti': r.venditeContanti,
      'Pratiche F&I Cumul.': r.praticheFi,
      'di cui Palmucci': r.pratichePalmucci,
      'di cui Nuova 4M': r.praticheNuova4m,
      'Margine Netto Cumul. (€)': r.margineNetto,
      'Media €/Pratica': r.mediaMarginePratica,
      '1° Step Soglia (€)': s1?.sogliaMargineEuro || 0,
      '1° Step Provv. (%)': s1?.provvigionePct ? `${s1.provvigionePct.toFixed(2)}%` : '0%',
      '2° Step Soglia (€)': s2?.sogliaMargineEuro || 0,
      '2° Step Provv. (%)': s2?.provvigionePct ? `${s2.provvigionePct.toFixed(2)}%` : '0%',
      '3° Step Soglia (€)': s3?.sogliaMargineEuro || 0,
      '3° Step Provv. (%)': s3?.provvigionePct ? `${s3.provvigionePct.toFixed(2)}%` : '0%',
      'Step Raggiunto': r.isSalesManager
        ? 'Resp. Vendite (no ob.)'
        : r.guaranteedStep > 0
          ? `${r.guaranteedStep}° Step Garantito (Esonero)`
          : stepLabel(r.reachedStep),
      '% Provv. Applicata': r.appliedProvvigionePct > 0 ? `${r.appliedProvvigionePct.toFixed(2)}%` : '0%',
      'Indice FPR (%)': `${r.fpr.toFixed(1)}%`,
      'Indice I.P.P.': r.ipp,
      'Indice PVR (€)': r.pvr,
      'Insidea Flexy (% cont.)': `${r.insideaFlexyPctOnCash.toFixed(2)}% (${r.insideaFlexyCount}/${r.venditeContanti})`,
      'Shield Pack': r.shieldPackCount,
      'Chiavi Personali': r.isSalesManager
        ? 'Non applicabili (Resp.)'
        : r.guaranteedStep > 0 || r.exemptKeys
          ? 'Esonerato (Sbloccata)'
          : r.activeKeysCount === 0
            ? 'Nessuna chiave attiva'
            : r.accessUnlocked
              ? `OK (${r.passedKeysCount}/${r.activeKeysCount})`
              : `Bloccata (manca: ${r.missingKeyLabels.join(', ')})`,
      'Provvigione Potenziale (€)': r.provvigionePotenzialeEuro,
      'Provvigione Maturata (€)': r.provvigioneMaturataEuro,
    };
  });

  if (!options?.rowsOverride || sourceRows.length > 1) {
    rows.push({
      Venditore: `TOTALE — ${scopeLabel.toUpperCase()}`,
      Ruolo: '',
      'Brand / Reparto': analytics.monthLabel,
      'Vetture Cumul.': analytics.totals.vettureVendute,
      'Vendite Contanti': analytics.totals.venditeContanti,
      'Pratiche F&I Cumul.': analytics.totals.praticheFi,
      'di cui Palmucci': analytics.totals.pratichePalmucci,
      'di cui Nuova 4M': analytics.totals.praticheNuova4m,
      'Margine Netto Cumul. (€)': analytics.totals.margineNetto,
      'Media €/Pratica': analytics.totals.mediaMarginePratica,
      '1° Step Soglia (€)': 0,
      '1° Step Provv. (%)': '',
      '2° Step Soglia (€)': 0,
      '2° Step Provv. (%)': '',
      '3° Step Soglia (€)': 0,
      '3° Step Provv. (%)': '',
      'Step Raggiunto': `3°:${analytics.totals.step3Count} · 2°:${analytics.totals.step2Count} · 1°:${analytics.totals.step1Count}`,
      '% Provv. Applicata': '',
      'Indice FPR (%)': `${analytics.totals.fpr.toFixed(1)}%`,
      'Indice I.P.P.': analytics.totals.ipp,
      'Indice PVR (€)': analytics.totals.pvr,
      'Insidea Flexy (% cont.)': `${analytics.totals.insideaFlexyPctOnCash.toFixed(2)}% (${analytics.totals.insideaFlexyCount}/${analytics.totals.venditeContanti})`,
      'Shield Pack': analytics.totals.shieldPackCount,
      'Chiavi Personali': `${analytics.totals.blockedByKeysCount} bloccate`,
      'Provvigione Potenziale (€)': analytics.totals.provvigionePotenzialeTotale,
      'Provvigione Maturata (€)': analytics.totals.provvigioneMaturataTotale,
    });
  }

  const wsMain = XLSX.utils.json_to_sheet(rows);
  wsMain['!cols'] = [
    { wch: 30 },
    { wch: 24 },
    { wch: 18 },
    { wch: 12 },
    { wch: 14 },
    { wch: 14 },
    { wch: 12 },
    { wch: 12 },
    { wch: 18 },
    { wch: 14 },
    { wch: 15 },
    { wch: 14 },
    { wch: 15 },
    { wch: 14 },
    { wch: 15 },
    { wch: 14 },
    { wch: 20 },
    { wch: 14 },
    { wch: 12 },
    { wch: 11 },
    { wch: 12 },
    { wch: 22 },
    { wch: 11 },
    { wch: 28 },
    { wch: 18 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, wsMain, 'Obiettivi_Provvigioni');

  // Sheet 2: Chiavi di Accesso Personalizzate per Venditore (Obiettivo vs Attuale)
  const keyRows = sourceRows.map((r) => {
    const mapKey = (code: FiAccessKeyCode) => {
      const ev = r.accessKeysEvaluation.find((x) => x.code === code);
      if (!ev) return 'Spenta';
      if (!ev.enabled) return `Off (att. ${formatAccessKeyValue(code, ev.actualValue)})`;
      const stato =
        r.guaranteedStep > 0 || r.exemptKeys ? 'ESONERO' : ev.passed ? 'OK' : 'MANCANTE';
      return `${formatAccessKeyValue(code, ev.actualValue)} / >= ${formatAccessKeyValue(code, ev.sogliaMinima)} [${stato}]`;
    };
    return {
      Venditore: r.venditore,
      Ruolo: r.roleLabel || '',
      'Brand / Reparto': r.brandLabel || '',
      'Chiave FPR': mapKey('FPR'),
      'Chiave I.P.P.': mapKey('IPP'),
      'Chiave PVR': mapKey('PVR'),
      'Chiave Insidea Flexy (% cont.)': mapKey('INSIDEA_FLEXY'),
      'Chiave Shield Pack': mapKey('SHIELD_PACK'),
      Note: r.personalNote || '',
    };
  });
  const wsKeys = XLSX.utils.json_to_sheet(keyRows);
  wsKeys['!cols'] = [
    { wch: 26 },
    { wch: 24 },
    { wch: 18 },
    { wch: 24 },
    { wch: 24 },
    { wch: 24 },
    { wch: 28 },
    { wch: 22 },
    { wch: 28 },
  ];
  XLSX.utils.book_append_sheet(wb, wsKeys, 'Chiavi_Per_Venditore');

  // Sheet 3: Andamento Settimanale (Totale + Dettaglio per Venditore)
  const weeklyRows: Array<Record<string, string | number>> = [];
  if (!options?.rowsOverride || sourceRows.length > 1) {
    for (const w of analytics.weeklyTotals) {
      weeklyRows.push({
        Venditore: `TOTALE (${scopeLabel})`,
        Settimana: w.label,
        Vetture: w.vettureVendute,
        Contanti: w.venditeContanti,
        'Pratiche F&I': w.praticheFi,
        'Margine Netto (€)': w.margineNetto,
        'Insidea Flexy': w.insideaFlexyCount,
        'Shield Pack': w.shieldPackCount,
      });
    }
  }
  for (const r of sourceRows) {
    for (const w of r.weeklyBreakdown) {
      weeklyRows.push({
        Venditore: r.venditore,
        Settimana: w.label,
        Vetture: w.vettureVendute,
        Contanti: w.venditeContanti,
        'Pratiche F&I': w.praticheFi,
        'Margine Netto (€)': w.margineNetto,
        'Insidea Flexy': w.insideaFlexyCount,
        'Shield Pack': w.shieldPackCount,
      });
    }
  }
  const wsWeekly = XLSX.utils.json_to_sheet(weeklyRows);
  wsWeekly['!cols'] = [
    { wch: 28 },
    { wch: 18 },
    { wch: 10 },
    { wch: 10 },
    { wch: 14 },
    { wch: 18 },
    { wch: 14 },
    { wch: 12 },
  ];
  XLSX.utils.book_append_sheet(wb, wsWeekly, 'Andamento_Settimanale');

  const periodSlug = analytics.monthLabel.replace(/[^a-zA-Z0-9]+/g, '_');
  const filePrefix = options?.filePrefix || 'Report_Obiettivi_FI_Gruppo';
  XLSX.writeFile(wb, `${filePrefix}_${periodSlug}.xlsx`);
}

export function printFiCumulativeTargetsPdf(
  analytics: FiCumulativeMonthAnalytics,
  operatorName: string,
  options?: FiTargetsReportExportOptions
): void {
  const docPdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = docPdf.internal.pageSize.getWidth();
  const pageH = docPdf.internal.pageSize.getHeight();
  const margin = 10;
  const scopeLabel = options?.scopeLabel || 'CUMULATIVO GRUPPO (PALMUCCI + NUOVA 4M)';
  const sourceRows = options?.rowsOverride || analytics.rows;
  const isSingleSeller = Boolean(options?.rowsOverride && sourceRows.length === 1);

  // Header
  docPdf.setFillColor(11, 31, 66);
  docPdf.rect(0, 0, pageW, 22, 'F');
  docPdf.setFillColor(176, 0, 20);
  docPdf.rect(0, 22, pageW, 1.5, 'F');

  docPdf.setTextColor(255, 255, 255);
  docPdf.setFont('helvetica', 'bold');
  docPdf.setFontSize(12);
  docPdf.text(
    `REPORT OBIETTIVI & PERFORMANCE F&I — ${scopeLabel.toUpperCase()}`.slice(0, 95),
    margin,
    10
  );
  docPdf.setFont('helvetica', 'normal');
  docPdf.setFontSize(8.2);
  docPdf.text(
    `Mese: ${analytics.monthLabel}   |   3 Step in € con provvigione % sul Margine Netto e Chiavi di Accesso   |   Generato il ${new Date().toLocaleDateString('it-IT')} da ${operatorName}`,
    margin,
    17
  );

  // Compact 4-KPI Summary Strip
  const kpiY = 26;
  const kpiGap = 3;
  const kpiW = (pageW - margin * 2 - kpiGap * 3) / 4;
  const kpiH = 13.5;

  const singleRow = isSingleSeller ? sourceRows[0] : null;
  const kpiCards = [
    {
      label: 'MARGINE NETTO F&I',
      value: fmtEuroPlain(singleRow ? singleRow.margineNetto : analytics.totals.margineNetto),
      sub: singleRow
        ? `Palmucci ${fmtEuroInt(singleRow.marginePalmucci)} | 4M ${fmtEuroInt(singleRow.margineNuova4m)}`
        : `Palmucci ${fmtEuroInt(analytics.totals.marginePalmucci)} | 4M ${fmtEuroInt(analytics.totals.margineNuova4m)}`,
    },
    {
      label: 'PRATICHE F&I / VETTURE',
      value: `${singleRow ? singleRow.praticheFi : analytics.totals.praticheFi} F&I / ${singleRow ? singleRow.vettureVendute : analytics.totals.vettureVendute} vett.`,
      sub: `FPR ${(singleRow ? singleRow.fpr : analytics.totals.fpr).toFixed(1)}% | Contanti: ${singleRow ? singleRow.venditeContanti : analytics.totals.venditeContanti}`,
    },
    {
      label: isSingleSeller ? 'STEP RAGGIUNTO' : 'AVANZAMENTO STEP',
      value: isSingleSeller && singleRow
        ? singleRow.guaranteedStep > 0
          ? `${singleRow.guaranteedStep}° Step Garantito (${singleRow.appliedProvvigionePct.toFixed(1)}%)`
          : singleRow.reachedStep > 0
            ? `${singleRow.reachedStep}° Step (${singleRow.appliedProvvigionePct.toFixed(1)}%)`
            : 'Nessuno step'
        : `3°:${analytics.totals.step3Count}  2°:${analytics.totals.step2Count}  1°:${analytics.totals.step1Count}  0:${analytics.totals.noStepCount}`,
      sub: isSingleSeller && singleRow
        ? singleRow.nextStepNumber && singleRow.nextStepMissingEuro !== null
          ? `Al ${singleRow.nextStepNumber}° Step: mancano ${fmtEuroInt(singleRow.nextStepMissingEuro)}`
          : singleRow.reachedStep === 3
            ? 'Step massimo raggiunto'
            : 'Obiettivi del mese'
        : `Configurati ${analytics.totals.configuredSellersCount}/${analytics.totals.sellersCount} | Esoneri: ${analytics.totals.exemptOrGuaranteedCount}`,
    },
    {
      label: 'PROVVIGIONI MATURATE',
      value: fmtEuroPlain(
        singleRow ? singleRow.provvigioneMaturataEuro : analytics.totals.provvigioneMaturataTotale
      ),
      sub:
        (singleRow ? singleRow.provvigioneBloccataEuro : analytics.totals.provvigioneBloccataTotale) > 0
          ? `Bloccate da chiavi: ${fmtEuroPlain(singleRow ? singleRow.provvigioneBloccataEuro : analytics.totals.provvigioneBloccataTotale)}`
          : 'Nessuna provvigione bloccata',
    },
  ];

  kpiCards.forEach((card, i) => {
    const cx = margin + i * (kpiW + kpiGap);
    docPdf.setFillColor(248, 250, 252);
    docPdf.setDrawColor(226, 232, 240);
    docPdf.roundedRect(cx, kpiY, kpiW, kpiH, 1.5, 1.5, 'FD');
    docPdf.setTextColor(100, 116, 139);
    docPdf.setFont('helvetica', 'bold');
    docPdf.setFontSize(6.2);
    docPdf.text(card.label, cx + 2.5, kpiY + 4);
    docPdf.setTextColor(11, 31, 66);
    docPdf.setFontSize(9.2);
    docPdf.text(card.value, cx + 2.5, kpiY + 8.6);
    docPdf.setTextColor(71, 85, 105);
    docPdf.setFont('helvetica', 'normal');
    docPdf.setFontSize(6.1);
    docPdf.text(card.sub.slice(0, 44), cx + 2.5, kpiY + 12.1);
  });

  let y = kpiY + kpiH + 4;

  const cols = [
    { label: 'Venditore / Ruolo', x: margin, w: 42, align: 'left' as const },
    { label: 'F&I/Vett', x: margin + 42, w: 16, align: 'right' as const },
    { label: 'Margine Netto', x: margin + 58, w: 23, align: 'right' as const },
    { label: 'Obiettivi Dati (1° / 2° / 3° Step)', x: margin + 81, w: 48, align: 'left' as const },
    { label: 'Step / %', x: margin + 129, w: 19, align: 'left' as const },
    { label: 'FPR', x: margin + 148, w: 12, align: 'right' as const },
    { label: 'I.P.P.', x: margin + 160, w: 11, align: 'right' as const },
    { label: 'PVR', x: margin + 171, w: 14, align: 'right' as const },
    { label: 'Flexy / Shd', x: margin + 185, w: 21, align: 'right' as const },
    { label: 'Chiavi Assegnate', x: margin + 206, w: 41, align: 'left' as const },
    { label: 'Provv. Maturata', x: margin + 247, w: 30, align: 'right' as const },
  ];

  const drawTableHeader = (startY: number) => {
    docPdf.setFillColor(11, 31, 66);
    docPdf.rect(margin, startY, pageW - margin * 2, 7, 'F');
    docPdf.setTextColor(255, 255, 255);
    docPdf.setFont('helvetica', 'bold');
    docPdf.setFontSize(6.6);
    for (const c of cols) {
      const tx = c.align === 'right' ? c.x + c.w - 1.5 : c.x + 1.5;
      docPdf.text(c.label, tx, startY + 4.7, { align: c.align });
    }
    return startY + 7;
  };

  y = drawTableHeader(y);

  sourceRows.forEach((r, idx) => {
    const rowH = r.memberNames.length > 0 ? 8.6 : 7.4;
    if (y > pageH - 20) {
      docPdf.addPage();
      y = drawTableHeader(12);
    }
    if (idx % 2 === 1) {
      docPdf.setFillColor(248, 250, 252);
      docPdf.rect(margin, y, pageW - margin * 2, rowH, 'F');
    }

    const stepsCompact = r.isSalesManager
      ? 'Resp. Vendite (no obiettivi)'
      : r.appliedSteps.some((s) => s.sogliaMargineEuro > 0 || s.provvigionePct > 0)
        ? r.appliedSteps
            .map((s) =>
              s.sogliaMargineEuro > 0
                ? `${Math.round(s.sogliaMargineEuro / 1000 * 10) / 10}k(${s.provvigionePct}%)`
                : '—'
            )
            .join(' / ')
        : 'Da impostare';

    const enabledKeySummary = r.accessKeysEvaluation
      .filter((k) => k.enabled)
      .map(
        (k) =>
          `${k.shortLabel.replace(' %', '').replace(' €', '')}>=${formatAccessKeyValue(k.code, k.sogliaMinima)}`
      )
      .join(' ');

    const keysCell = r.isSalesManager
      ? 'Resp. Vendite'
      : r.guaranteedStep > 0 || r.exemptKeys
        ? 'Esonero chiavi (OK)'
        : r.activeKeysCount === 0
          ? 'Nessuna chiave'
          : r.accessUnlocked
            ? `OK · ${enabledKeySummary}`
            : `KO(${r.missingKeyLabels.join(',')}) · ${enabledKeySummary}`;

    const nameCell = r.isSalesManager
      ? `${r.venditore.slice(0, 18)} [Resp.]`
      : r.brandLabel
        ? `${r.venditore.slice(0, 19)} (${r.brandLabel.slice(0, 9)})`
        : r.venditore.slice(0, 26);

    const stepPdfLabel = r.isSalesManager
      ? 'No ob.'
      : r.guaranteedStep > 0
        ? `${r.guaranteedStep}° GAR (${r.appliedProvvigionePct.toFixed(1)}%)`
        : r.reachedStep > 0
          ? `${r.reachedStep}° (${r.appliedProvvigionePct.toFixed(1)}%)`
          : '—';

    const vals = [
      nameCell,
      `${r.praticheFi}/${r.vettureVendute}`,
      fmtEuroPlain(r.margineNetto),
      stepsCompact.slice(0, 34),
      stepPdfLabel,
      `${r.fpr.toFixed(1)}%`,
      r.ipp.toFixed(2),
      `${Math.round(r.pvr)}€`,
      `${r.insideaFlexyPctOnCash.toFixed(0)}% / ${r.shieldPackCount}`,
      keysCell.slice(0, 28),
      r.reachedStep > 0 && !r.accessUnlocked
        ? `0,00 € (Blocc.)`
        : fmtEuroPlain(r.provvigioneMaturataEuro),
    ];

    docPdf.setFontSize(6.6);
    cols.forEach((c, ci) => {
      const tx = c.align === 'right' ? c.x + c.w - 1.5 : c.x + 1.5;
      docPdf.setFont('helvetica', ci === 0 || ci === 10 ? 'bold' : 'normal');
      if (ci === 9) {
        if (!r.accessUnlocked) docPdf.setTextColor(176, 0, 20);
        else docPdf.setTextColor(22, 163, 74);
      } else if (ci === 10 && r.provvigioneMaturataEuro > 0) {
        docPdf.setTextColor(22, 163, 74);
      } else if (ci === 10 && r.reachedStep > 0 && !r.accessUnlocked) {
        docPdf.setTextColor(176, 0, 20);
      } else {
        docPdf.setTextColor(15, 23, 42);
      }
      docPdf.text(vals[ci], tx, y + 4.4, { align: c.align });
    });

    if (r.memberNames.length > 0) {
      docPdf.setFont('helvetica', 'normal');
      docPdf.setFontSize(5.5);
      docPdf.setTextColor(176, 0, 20);
      docPdf.text(r.memberNames.join(' + ').slice(0, 36), cols[0].x + 1.5, y + 7.4);
    }

    docPdf.setDrawColor(241, 245, 249);
    docPdf.line(margin, y + rowH, pageW - margin, y + rowH);
    y += rowH;
  });

  // Total Footer (for multi-seller reports)
  if (!isSingleSeller) {
    if (y > pageH - 18) {
      docPdf.addPage();
      y = 14;
    }
    docPdf.setFillColor(241, 245, 249);
    docPdf.rect(margin, y, pageW - margin * 2, 7.8, 'F');
    docPdf.setTextColor(11, 31, 66);
    docPdf.setFont('helvetica', 'bold');
    docPdf.setFontSize(6.9);

    const totVals = [
      `TOTALE (${analytics.totals.sellersCount} vend.${analytics.totals.salesManagersCount > 0 ? ` + ${analytics.totals.salesManagersCount} resp.` : ''})`,
      `${analytics.totals.praticheFi}/${analytics.totals.vettureVendute}`,
      fmtEuroPlain(analytics.totals.margineNetto),
      `Configurati: ${analytics.totals.configuredSellersCount}/${analytics.totals.sellersCount}`,
      `3°:${analytics.totals.step3Count} 2°:${analytics.totals.step2Count} 1°:${analytics.totals.step1Count}`,
      `${analytics.totals.fpr.toFixed(1)}%`,
      analytics.totals.ipp.toFixed(2),
      `${Math.round(analytics.totals.pvr)}€`,
      `${analytics.totals.insideaFlexyPctOnCash.toFixed(0)}% / ${analytics.totals.shieldPackCount}`,
      `${analytics.totals.blockedByKeysCount} bloccate`,
      fmtEuroPlain(analytics.totals.provvigioneMaturataTotale),
    ];

    cols.forEach((c, ci) => {
      const tx = c.align === 'right' ? c.x + c.w - 1.5 : c.x + 1.5;
      docPdf.text(totVals[ci], tx, y + 5.1, { align: c.align });
    });
    y += 10;
  } else {
    y += 4;
  }

  // Weekly Breakdown Section (Andamento Settimanale Sett. 1-5)
  const weeklySource =
    isSingleSeller && singleRow ? singleRow.weeklyBreakdown : analytics.weeklyTotals;
  if (weeklySource.length > 0) {
    const neededH = 12 + weeklySource.length * 6;
    if (y + neededH > pageH - 10) {
      docPdf.addPage();
      y = 14;
    }
    docPdf.setFont('helvetica', 'bold');
    docPdf.setFontSize(8.5);
    docPdf.setTextColor(11, 31, 66);
    docPdf.text(
      `ANDAMENTO SETTIMANALE — ${analytics.monthLabel.toUpperCase()}`,
      margin,
      y + 4
    );
    y += 6.5;

    const wCols = [
      { label: 'Settimana', x: margin, w: 58, align: 'left' as const },
      { label: 'Vetture', x: margin + 58, w: 28, align: 'right' as const },
      { label: 'Contanti', x: margin + 86, w: 28, align: 'right' as const },
      { label: 'Pratiche F&I', x: margin + 114, w: 32, align: 'right' as const },
      { label: 'Margine Netto', x: margin + 146, w: 45, align: 'right' as const },
      { label: 'Insidea Flexy', x: margin + 191, w: 43, align: 'right' as const },
      { label: 'Shield Pack', x: margin + 234, w: 43, align: 'right' as const },
    ];

    docPdf.setFillColor(11, 31, 66);
    docPdf.rect(margin, y, pageW - margin * 2, 6.2, 'F');
    docPdf.setTextColor(255, 255, 255);
    docPdf.setFontSize(6.6);
    wCols.forEach((c) => {
      const tx = c.align === 'right' ? c.x + c.w - 2 : c.x + 2;
      docPdf.text(c.label, tx, y + 4.2, { align: c.align });
    });
    y += 6.2;

    weeklySource.forEach((w, idx) => {
      if (idx % 2 === 1) {
        docPdf.setFillColor(248, 250, 252);
        docPdf.rect(margin, y, pageW - margin * 2, 5.8, 'F');
      }
      const wVals = [
        w.label,
        String(w.vettureVendute),
        String(w.venditeContanti),
        String(w.praticheFi),
        fmtEuroPlain(w.margineNetto),
        String(w.insideaFlexyCount),
        String(w.shieldPackCount),
      ];
      docPdf.setFontSize(6.8);
      docPdf.setTextColor(15, 23, 42);
      wCols.forEach((c, ci) => {
        docPdf.setFont('helvetica', ci === 0 || ci === 4 ? 'bold' : 'normal');
        const tx = c.align === 'right' ? c.x + c.w - 2 : c.x + 2;
        docPdf.text(wVals[ci], tx, y + 4, { align: c.align });
      });
      docPdf.setDrawColor(241, 245, 249);
      docPdf.line(margin, y + 5.8, pageW - margin, y + 5.8);
      y += 5.8;
    });
  }

  const periodSlug = analytics.monthLabel.replace(/[^a-zA-Z0-9]+/g, '_');
  const filePrefix = options?.filePrefix || 'Report_Obiettivi_FI_Gruppo';
  docPdf.save(`${filePrefix}_${periodSlug}.pdf`);
}
