import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  KeyRound,
  Loader2,
  Lock,
  Printer,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Target,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import {
  FI_MONTH_CODES,
  FI_MONTH_NAMES_IT,
  FI_MONTH_SHORT_IT,
} from '../../services/backOfficeFiHistoricalService';
import {
  FI_ACCESS_KEY_CATALOG,
  INSIDEA_FLEXY_DEFAULT_THRESHOLD_PCT,
  SALES_MANAGER_ROLES_SET,
  SELLER_ROLES_SET,
  computeFiCumulativeMonthAnalytics,
  createEmptyMonthPlan,
  createEmptySellerMonthPlan,
  createEmptyYearMonths,
  exportFiCumulativeTargetsToExcel,
  fetchPreviousYearDecemberPlan,
  formatAccessKeyValue,
  getSellerRoleLabel,
  isSalesManagerWithoutTargets,
  monthPlanHasAnyConfig,
  normalizeAccessKeys,
  normalizeObjectiveSteps,
  normalizeSellerKey,
  normalizeSellerPlans,
  printFiCumulativeTargetsPdf,
  saveBackOfficeFiGroupTargetsYear,
  sellerPlanHasAnyConfig,
  subscribeBackOfficeFiGroupTargetsYear,
  type FiRoleSellerDirectoryEntry,
  type FiSellerCumulativeMonthRow,
} from '../../services/backOfficeFiSellerTargetsService';
import { subscribeBackOfficeInsideaPractices } from '../../services/backOfficeInsideaService';
import {
  getAllowedBackOfficeSaleCompanies,
  isFiManagerUser,
  subscribeBackOfficeSales,
} from '../../services/backOfficeSalesService';
import {
  subscribeAllUsers,
  subscribeRoleInvites,
} from '../../services/firestoreService';
import type {
  BackOfficeFiAccessKeyConfig,
  BackOfficeFiMonthPlan,
  BackOfficeFiObjectiveStep,
  BackOfficeFiSellerMonthPlan,
  BackOfficeFiSellerTargetsDoc,
  BackOfficeInsideaPracticeDoc,
  BackOfficeSaleCompany,
  BackOfficeSaleDoc,
  RoleInviteDoc,
  UserProfileDoc,
} from '../../types';
import { DealershipCompanyLogo } from '../BrandLogos';
import {
  canonicalizeSellerName,
  mergeRoleSellersForPistoia,
} from '../../utils/sellerGrouping';

interface BackOfficeFiSellerTargetsWorkspaceProps {
  userProfile: UserProfileDoc;
}

type StepFilterMode =
  | 'ALL'
  | 'CONFIGURED'
  | 'UNCONFIGURED'
  | 'EXEMPT'
  | 'STEP_3'
  | 'STEP_2'
  | 'STEP_1'
  | 'BLOCKED'
  | 'MANAGERS';
type SortOption =
  | 'PROVV_DESC'
  | 'MARGINE_DESC'
  | 'PRATICHE_DESC'
  | 'STEP_DESC'
  | 'NAME_ASC';

function formatEuro(v: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(v) ? v : 0);
}

function formatEuroInt(v: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(v) ? v : 0);
}

function cloneSteps(steps: BackOfficeFiObjectiveStep[]): BackOfficeFiObjectiveStep[] {
  return normalizeObjectiveSteps(steps).map((s) => ({ ...s }));
}

function cloneAccessKeys(keys: BackOfficeFiAccessKeyConfig[]): BackOfficeFiAccessKeyConfig[] {
  return normalizeAccessKeys(keys).map((k) => ({ ...k }));
}

function cloneMonthPlan(plan: BackOfficeFiMonthPlan): BackOfficeFiMonthPlan {
  const defaultAccessKeys = cloneAccessKeys(plan.defaultAccessKeys);
  return {
    month: plan.month,
    defaultSteps: cloneSteps(plan.defaultSteps),
    defaultAccessKeys,
    sellerPlans: normalizeSellerPlans(plan.sellerPlans, defaultAccessKeys).map((sp) => ({
      venditore: sp.venditore,
      brandLabel: sp.brandLabel || '',
      steps: cloneSteps(sp.steps),
      accessKeys: cloneAccessKeys(sp.accessKeys),
      guaranteedStep: sp.guaranteedStep || 0,
      exemptKeys: Boolean(sp.exemptKeys),
      note: sp.note || '',
    })),
    note: plan.note || '',
  };
}

function stepAccentStyle(step: 0 | 1 | 2 | 3): {
  label: string;
  textCls: string;
  barCls: string;
  borderCls: string;
} {
  if (step === 3) {
    return {
      label: '3° Step',
      textCls: 'text-emerald-700',
      barCls: 'bg-emerald-600',
      borderCls: 'border-emerald-300 bg-emerald-50/70',
    };
  }
  if (step === 2) {
    return {
      label: '2° Step',
      textCls: 'text-[#0B1F42]',
      barCls: 'bg-[#0B1F42]',
      borderCls: 'border-blue-200 bg-blue-50/70',
    };
  }
  if (step === 1) {
    return {
      label: '1° Step',
      textCls: 'text-amber-800',
      barCls: 'bg-amber-500',
      borderCls: 'border-amber-200 bg-amber-50/70',
    };
  }
  return {
    label: 'Nessuno step',
    textCls: 'text-slate-500',
    barCls: 'bg-slate-400',
    borderCls: 'border-slate-200 bg-slate-50',
  };
}

function applyStepFieldChange(
  steps: BackOfficeFiObjectiveStep[],
  stepNum: 1 | 2 | 3,
  field: 'nrFinanziamenti' | 'mediaFinanziamentoEuro' | 'sogliaMargineEuro' | 'provvigionePct',
  rawVal: string
): BackOfficeFiObjectiveStep[] {
  const parsed = rawVal === '' ? 0 : Number(rawVal);
  const safeVal = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;

  return steps.map((s) => {
    if (s.step !== stepNum) return s;
    const clamped = field === 'provvigionePct' ? Math.min(100, safeVal) : safeVal;
    const next = { ...s, [field]: clamped };
    // Auto-calculate Euro threshold when Nr. Finanziamenti or Media €/Finanziamento changes
    if (field === 'nrFinanziamenti' || field === 'mediaFinanziamentoEuro') {
      if (next.nrFinanziamenti > 0 && next.mediaFinanziamentoEuro > 0) {
        next.sogliaMargineEuro =
          Math.round(next.nrFinanziamenti * next.mediaFinanziamentoEuro * 100) / 100;
      }
    }
    return next;
  });
}

export const BackOfficeFiSellerTargetsWorkspace: React.FC<
  BackOfficeFiSellerTargetsWorkspaceProps
> = ({ userProfile }) => {
  const canEdit = useMemo(() => isFiManagerUser(userProfile), [userProfile]);
  const allowedCompanies = useMemo(
    () => getAllowedBackOfficeSaleCompanies(userProfile),
    [userProfile]
  );

  const configuratorRef = useRef<HTMLDivElement | null>(null);

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonthCode = String(now.getMonth() + 1).padStart(2, '0');

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonthCode);

  // Roles directory (users + role_invites) — PRIMARY source of sellers
  const [suiteUsers, setSuiteUsers] = useState<UserProfileDoc[]>([]);
  const [roleInvites, setRoleInvites] = useState<RoleInviteDoc[]>([]);

  // Live Firestore datasets across BOTH Palmucci S.p.A. and Nuova 4M S.r.l.
  const [salesByCompany, setSalesByCompany] = useState<
    Record<BackOfficeSaleCompany, BackOfficeSaleDoc[]>
  >({
    'PALMUCCI SPA': [],
    'NUOVA 4M SRL': [],
  });
  const [insideaByCompany, setInsideaByCompany] = useState<
    Record<BackOfficeSaleCompany, BackOfficeInsideaPracticeDoc[]>
  >({
    'PALMUCCI SPA': [],
    'NUOVA 4M SRL': [],
  });

  // Group targets document for selectedYear (gruppo_YYYY)
  const [targetsDoc, setTargetsDoc] = useState<BackOfficeFiSellerTargetsDoc | null>(null);
  const [loadingTargets, setLoadingTargets] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Local editable draft for the selected month (zero keystroke writes)
  const [monthDraft, setMonthDraft] = useState<BackOfficeFiMonthPlan>(() =>
    createEmptyMonthPlan(currentMonthCode)
  );
  const [dirty, setDirty] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [replicating, setReplicating] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Active seller selected in the direct Configurator workbench
  const [activeSellerKey, setActiveSellerKey] = useState<string>('');

  // Table controls
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [stepFilter, setStepFilter] = useState<StepFilterMode>('ALL');
  const [sortOption, setSortOption] = useState<SortOption>('PROVV_DESC');

  const yearMonths: BackOfficeFiMonthPlan[] = useMemo(
    () => targetsDoc?.months || createEmptyYearMonths(),
    [targetsDoc]
  );

  // Subscribe to Roles directory (users + role_invites) when user is F&I Manager / Admin
  useEffect(() => {
    if (!canEdit) return;
    const unsubUsers = subscribeAllUsers(
      (items) => setSuiteUsers(items),
      () => {}
    );
    const unsubInvites = subscribeRoleInvites(
      (items) => setRoleInvites(items),
      () => {}
    );
    return () => {
      unsubUsers();
      unsubInvites();
    };
  }, [canEdit]);

  // Build deduplicated directory from Roles:
  // - Regular sellers (with targets/commissions)
  // - Sales Managers (resp_nuovo/resp_usato/Nuova 4M) flagged isSalesManager=true (no targets, included in totals if they sell)
  const roleSellers: FiRoleSellerDirectoryEntry[] = useMemo(() => {
    const byEmail = new Set<string>();
    const byNameKey = new Set<string>();
    const list: FiRoleSellerDirectoryEntry[] = [];

    const isSellerOrManager = (role: UserProfileDoc['role']) =>
      SELLER_ROLES_SET.has(role) || SALES_MANAGER_ROLES_SET.has(role);

    for (const u of suiteUsers) {
      if (!u.active) continue;
      if (!isSellerOrManager(u.role)) continue;
      const name = (u.displayName || '').trim().replace(/\s+/g, ' ');
      if (!name) continue;
      const emailLow = (u.email || '').trim().toLowerCase();
      const nameKey = normalizeSellerKey(name);
      if (emailLow) byEmail.add(emailLow);
      byNameKey.add(nameKey);
      list.push({
        uid: u.uid,
        displayName: name,
        email: emailLow,
        role: u.role,
        roleLabel: getSellerRoleLabel(u.role),
        sede: u.sede || '',
        isSalesManager: isSalesManagerWithoutTargets(u),
      });
    }

    for (const inv of roleInvites) {
      if (!isSellerOrManager(inv.role)) continue;
      const emailLow = (inv.email || '').trim().toLowerCase();
      if (emailLow && byEmail.has(emailLow)) continue;
      const name = (inv.displayName || '').trim().replace(/\s+/g, ' ');
      if (!name) continue;
      const nameKey = normalizeSellerKey(name);
      if (byNameKey.has(nameKey)) continue;
      if (emailLow) byEmail.add(emailLow);
      byNameKey.add(nameKey);
      list.push({
        displayName: name,
        email: emailLow,
        role: inv.role,
        roleLabel: getSellerRoleLabel(inv.role),
        sede: inv.sede || '',
        isSalesManager: isSalesManagerWithoutTargets(inv),
      });
    }

    return mergeRoleSellersForPistoia(list);
  }, [suiteUsers, roleInvites]);

  // Subscribe to sales and Insidea practices across BOTH Palmucci + Nuova 4M
  useEffect(() => {
    const unsubs: Array<() => void> = [];
    const companiesToLoad: BackOfficeSaleCompany[] =
      allowedCompanies.length > 0
        ? allowedCompanies
        : ['PALMUCCI SPA', 'NUOVA 4M SRL'];

    for (const company of companiesToLoad) {
      unsubs.push(
        subscribeBackOfficeSales(
          company,
          (items) => {
            setSalesByCompany((prev) => ({ ...prev, [company]: items }));
          },
          () => {}
        )
      );
      unsubs.push(
        subscribeBackOfficeInsideaPractices(
          company,
          (items) => {
            setInsideaByCompany((prev) => ({ ...prev, [company]: items }));
          },
          () => {}
        )
      );
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [allowedCompanies]);

  // Subscribe to cumulative Group targets document for selectedYear
  useEffect(() => {
    setLoadingTargets(true);
    setLoadError(null);
    const unsub = subscribeBackOfficeFiGroupTargetsYear(
      selectedYear,
      (docData) => {
        setTargetsDoc(docData);
        setLoadingTargets(false);
      },
      (err) => {
        setLoadError(err.message || 'Errore caricamento obiettivi venditori.');
        setLoadingTargets(false);
      }
    );
    return () => unsub();
  }, [selectedYear]);

  // Sync monthDraft when year/month/saved doc changes (if no unsaved local edits)
  useEffect(() => {
    if (dirty) return;
    const saved =
      yearMonths.find((m) => m.month === selectedMonth) ||
      createEmptyMonthPlan(selectedMonth);
    setMonthDraft(cloneMonthPlan(saved));
  }, [yearMonths, selectedMonth, dirty]);

  const handleSelectYear = (nextYear: number) => {
    if (nextYear === selectedYear) return;
    setDirty(false);
    setFeedback(null);
    setSelectedYear(nextYear);
  };

  const handleSelectMonth = (nextMonth: string) => {
    if (nextMonth === selectedMonth) return;
    setDirty(false);
    setFeedback(null);
    setSelectedMonth(nextMonth);
    const saved =
      yearMonths.find((m) => m.month === nextMonth) || createEmptyMonthPlan(nextMonth);
    setMonthDraft(cloneMonthPlan(saved));
  };

  // Cumulative merged data (Palmucci S.p.A. + Nuova 4M S.r.l.)
  const allSales = useMemo(
    () => [
      ...(salesByCompany['PALMUCCI SPA'] || []),
      ...(salesByCompany['NUOVA 4M SRL'] || []),
    ],
    [salesByCompany]
  );

  const allInsidea = useMemo(
    () => [
      ...(insideaByCompany['PALMUCCI SPA'] || []),
      ...(insideaByCompany['NUOVA 4M SRL'] || []),
    ],
    [insideaByCompany]
  );

  // Live analytics computed immediately against monthDraft + Roles sellers list
  const analytics = useMemo(
    () =>
      computeFiCumulativeMonthAnalytics({
        roleSellers,
        allSales,
        allInsidea,
        year: selectedYear,
        month: selectedMonth,
        monthPlan: monthDraft,
      }),
    [roleSellers, allSales, allInsidea, selectedYear, selectedMonth, monthDraft]
  );

  // Only non-Sales-Manager sellers can be configured with targets/commissions
  const configurableSellerRows = useMemo(
    () => analytics.rows.filter((r) => !r.isSalesManager),
    [analytics.rows]
  );

  // Ensure a valid configurable seller is automatically selected in the direct Configurator
  useEffect(() => {
    if (configurableSellerRows.length === 0) {
      if (activeSellerKey) setActiveSellerKey('');
      return;
    }
    const stillExists = configurableSellerRows.some(
      (r) => r.sellerKey === activeSellerKey
    );
    if (!stillExists) {
      setActiveSellerKey(configurableSellerRows[0].sellerKey);
    }
  }, [configurableSellerRows, activeSellerKey]);

  const activeSellerRow = useMemo(
    () => configurableSellerRows.find((r) => r.sellerKey === activeSellerKey) || null,
    [configurableSellerRows, activeSellerKey]
  );

  const prevMonthLabel = useMemo(() => {
    const idx = FI_MONTH_CODES.indexOf(selectedMonth as (typeof FI_MONTH_CODES)[number]);
    if (idx > 0) {
      const prevCode = FI_MONTH_CODES[idx - 1];
      return `${FI_MONTH_NAMES_IT[prevCode]} ${selectedYear}`;
    }
    return `Dicembre ${selectedYear - 1}`;
  }, [selectedMonth, selectedYear]);

  // Upsert a single seller's plan inside monthDraft
  const mutateSellerPlan = (
    venditore: string,
    updater: (current: BackOfficeFiSellerMonthPlan) => BackOfficeFiSellerMonthPlan
  ) => {
    if (!canEdit) return;
    const canonicalVenditore = canonicalizeSellerName(venditore);
    const key = normalizeSellerKey(canonicalVenditore);
    setMonthDraft((prev) => {
      const existing = prev.sellerPlans.find(
        (sp) => normalizeSellerKey(canonicalizeSellerName(sp.venditore)) === key
      );
      const base = existing
        ? {
            ...existing,
            venditore: canonicalVenditore,
            steps: cloneSteps(existing.steps),
            accessKeys: cloneAccessKeys(existing.accessKeys),
          }
        : createEmptySellerMonthPlan(canonicalVenditore);
      const updated = {
        ...updater(base),
        venditore: canonicalVenditore,
      };
      const others = prev.sellerPlans.filter(
        (sp) => normalizeSellerKey(canonicalizeSellerName(sp.venditore)) !== key
      );
      return {
        ...prev,
        sellerPlans: [...others, updated].sort((a, b) =>
          a.venditore.localeCompare(b.venditore, 'it')
        ),
      };
    });
    setDirty(true);
    setFeedback(null);
  };

  const fetchPrevMonthPlan = async (): Promise<BackOfficeFiMonthPlan | null> => {
    const idx = FI_MONTH_CODES.indexOf(selectedMonth as (typeof FI_MONTH_CODES)[number]);
    if (idx > 0) {
      const prevCode = FI_MONTH_CODES[idx - 1];
      return yearMonths.find((m) => m.month === prevCode) || null;
    }
    return fetchPreviousYearDecemberPlan(selectedYear);
  };

  const handleReplicateEntireMonth = async () => {
    if (!canEdit || replicating) return;
    setFeedback(null);
    setReplicating(true);
    try {
      const sourcePlan = await fetchPrevMonthPlan();
      if (!sourcePlan || !monthPlanHasAnyConfig(sourcePlan)) {
        setFeedback({
          type: 'info',
          text: `Nessuna configurazione trovata per ${prevMonthLabel} da replicare.`,
        });
        return;
      }
      const cloned = cloneMonthPlan(sourcePlan);
      cloned.month = selectedMonth;
      setMonthDraft(cloned);
      setDirty(true);
      setFeedback({
        type: 'info',
        text: `Intero piano (step in €, provvigioni % e chiavi di ogni venditore) replicato da ${prevMonthLabel}. Verifica e premi "Salva Piano".`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : `Impossibile leggere ${prevMonthLabel}.`,
      });
    } finally {
      setReplicating(false);
    }
  };

  const handleReplicateSingleSellerFromPrev = async (venditore: string) => {
    if (!canEdit || replicating) return;
    setFeedback(null);
    setReplicating(true);
    try {
      const sourcePlan = await fetchPrevMonthPlan();
      const targetKey = normalizeSellerKey(venditore);
      const prevSeller = sourcePlan?.sellerPlans.find(
        (sp) => normalizeSellerKey(sp.venditore) === targetKey
      );
      if (!prevSeller || !sellerPlanHasAnyConfig(prevSeller)) {
        setFeedback({
          type: 'info',
          text: `Nessun obiettivo trovato per ${venditore} in ${prevMonthLabel}.`,
        });
        return;
      }
      mutateSellerPlan(venditore, () => ({
        venditore,
        brandLabel: prevSeller.brandLabel || '',
        steps: cloneSteps(prevSeller.steps),
        accessKeys: cloneAccessKeys(prevSeller.accessKeys),
        guaranteedStep: prevSeller.guaranteedStep || 0,
        exemptKeys: Boolean(prevSeller.exemptKeys),
        note: prevSeller.note || '',
      }));
      setFeedback({
        type: 'info',
        text: `Obiettivi e chiavi di ${venditore} replicati da ${prevMonthLabel}. Premi "Salva Piano" per confermare.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : `Errore nella replica da ${prevMonthLabel}.`,
      });
    } finally {
      setReplicating(false);
    }
  };

  const handleCopyFromAnotherSeller = (
    targetVenditore: string,
    sourceSellerKey: string
  ) => {
    if (!canEdit || !sourceSellerKey) return;
    const sourcePlan = monthDraft.sellerPlans.find(
      (sp) => normalizeSellerKey(sp.venditore) === sourceSellerKey
    );
    if (!sourcePlan) return;
    mutateSellerPlan(targetVenditore, (curr) => ({
      ...curr,
      brandLabel: curr.brandLabel || sourcePlan.brandLabel || '',
      steps: cloneSteps(sourcePlan.steps),
      accessKeys: cloneAccessKeys(sourcePlan.accessKeys),
    }));
    setFeedback({
      type: 'info',
      text: `3 Step e Chiavi di Accesso copiati da ${sourcePlan.venditore} su ${targetVenditore}.`,
    });
  };

  const handleClearSellerPlan = (venditore: string) => {
    if (!canEdit) return;
    const targetKey = normalizeSellerKey(venditore);
    setMonthDraft((prev) => ({
      ...prev,
      sellerPlans: prev.sellerPlans.filter(
        (sp) => normalizeSellerKey(sp.venditore) !== targetKey
      ),
    }));
    setDirty(true);
    setFeedback({
      type: 'info',
      text: `Obiettivi e chiavi di ${venditore} azzerati in bozza. Premi "Salva Piano" per confermare.`,
    });
  };

  const handleDiscardDraft = () => {
    const saved =
      yearMonths.find((m) => m.month === selectedMonth) ||
      createEmptyMonthPlan(selectedMonth);
    setMonthDraft(cloneMonthPlan(saved));
    setDirty(false);
    setFeedback(null);
  };

  const handleSaveMonthPlan = async () => {
    if (!canEdit || saving) return;
    setSaving(true);
    setFeedback(null);
    try {
      const normalizedPlan: BackOfficeFiMonthPlan = {
        month: selectedMonth,
        defaultSteps: normalizeObjectiveSteps(monthDraft.defaultSteps),
        defaultAccessKeys: normalizeAccessKeys(monthDraft.defaultAccessKeys),
        sellerPlans: monthDraft.sellerPlans.filter((sp) => sellerPlanHasAnyConfig(sp)),
        note: (monthDraft.note || '').trim().slice(0, 300),
      };
      const nextMonths = yearMonths.map((m) =>
        m.month === selectedMonth ? normalizedPlan : m
      );
      await saveBackOfficeFiGroupTargetsYear({
        year: selectedYear,
        note: targetsDoc?.note || '',
        months: nextMonths,
        userProfile,
        roleSellers,
      });
      setDirty(false);
      setFeedback({
        type: 'success',
        text: `Piano obiettivi ${FI_MONTH_NAMES_IT[selectedMonth]} ${selectedYear} salvato e pubblicato nella sezione Performance & Obiettivi F&I.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error
            ? err.message
            : 'Errore durante il salvataggio del piano obiettivi.',
      });
    } finally {
      setSaving(false);
    }
  };

  const selectSellerAndFocusEditor = (sellerKey: string) => {
    setActiveSellerKey(sellerKey);
    if (configuratorRef.current) {
      configuratorRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const configuredSellersForCopy = useMemo(
    () =>
      monthDraft.sellerPlans
        .filter((sp) => sellerPlanHasAnyConfig(sp))
        .map((sp) => ({
          key: normalizeSellerKey(sp.venditore),
          label: sp.brandLabel ? `${sp.venditore} (${sp.brandLabel})` : sp.venditore,
        })),
    [monthDraft.sellerPlans]
  );

  // Filtered and sorted seller rows for summary table
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = analytics.rows.filter((r) => {
      if (
        q &&
        !r.venditore.toLowerCase().includes(q) &&
        !(r.memberNames || []).join(' ').toLowerCase().includes(q) &&
        !(r.brandLabel || '').toLowerCase().includes(q) &&
        !(r.roleLabel || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      if (stepFilter === 'CONFIGURED' && (r.isSalesManager || !r.isConfigured)) return false;
      if (stepFilter === 'UNCONFIGURED' && (r.isSalesManager || r.isConfigured)) return false;
      if (stepFilter === 'EXEMPT' && (r.isSalesManager || (r.guaranteedStep === 0 && !r.exemptKeys)))
        return false;
      if (stepFilter === 'STEP_3' && (r.isSalesManager || r.reachedStep !== 3)) return false;
      if (stepFilter === 'STEP_2' && (r.isSalesManager || r.reachedStep !== 2)) return false;
      if (stepFilter === 'STEP_1' && (r.isSalesManager || r.reachedStep !== 1)) return false;
      if (stepFilter === 'BLOCKED' && (r.isSalesManager || !(r.reachedStep > 0 && !r.accessUnlocked)))
        return false;
      if (stepFilter === 'MANAGERS' && !r.isSalesManager) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      switch (sortOption) {
        case 'MARGINE_DESC':
          return b.margineNetto - a.margineNetto || a.venditore.localeCompare(b.venditore, 'it');
        case 'PRATICHE_DESC':
          return b.praticheFi - a.praticheFi || b.margineNetto - a.margineNetto;
        case 'STEP_DESC':
          return (
            b.reachedStep - a.reachedStep ||
            b.provvigioneMaturataEuro - a.provvigioneMaturataEuro ||
            b.margineNetto - a.margineNetto
          );
        case 'NAME_ASC':
          return a.venditore.localeCompare(b.venditore, 'it');
        case 'PROVV_DESC':
        default:
          return (
            b.provvigioneMaturataEuro - a.provvigioneMaturataEuro ||
            b.provvigionePotenzialeEuro - a.provvigionePotenzialeEuro ||
            b.margineNetto - a.margineNetto ||
            a.venditore.localeCompare(b.venditore, 'it')
          );
      }
    });
  }, [analytics.rows, searchQuery, stepFilter, sortOption]);

  const yearOptions = useMemo(() => {
    const list: number[] = [];
    for (let y = currentYear + 1; y >= 2023; y--) list.push(y);
    return list;
  }, [currentYear]);

  const operatorName =
    userProfile.displayName || userProfile.email || 'F&I Manager';

  const activeOrderWarning = useMemo(() => {
    if (!activeSellerRow) return null;
    const s1 = activeSellerRow.appliedSteps.find((s) => s.step === 1)?.sogliaMargineEuro || 0;
    const s2 = activeSellerRow.appliedSteps.find((s) => s.step === 2)?.sogliaMargineEuro || 0;
    const s3 = activeSellerRow.appliedSteps.find((s) => s.step === 3)?.sogliaMargineEuro || 0;
    if (
      (s2 > 0 && s1 > 0 && s2 <= s1) ||
      (s3 > 0 && s2 > 0 && s3 <= s2) ||
      (s3 > 0 && s1 > 0 && s3 <= s1)
    ) {
      return 'Verifica l’ordine crescente delle soglie in Euro (1° Step < 2° Step < 3° Step).';
    }
    return null;
  }, [activeSellerRow]);

  return (
    <div className="space-y-5">
      {/* HEADER BANNER */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xs">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[#0B1F42] text-white flex items-center justify-center shrink-0">
                <Target className="w-4 h-4" />
              </div>
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#0B1F42] tracking-tight">
                e) Obiettivi Venditori &amp; Provvigioni F&amp;I
              </h2>
              <span className="text-xs font-bold text-[#B00014] whitespace-nowrap">
                · Cumulativo Gruppo
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
              <span className="inline-flex items-center gap-2">
                <DealershipCompanyLogo companyId="palmucci" size="sm" />
                <span className="font-semibold text-slate-400">+</span>
                <DealershipCompanyLogo companyId="nuova-4m" size="sm" />
              </span>
              <span className="text-slate-300">|</span>
              <span>
                Venditori dall&apos;elenco Ruoli · 3 Step a soglia € con provvigione % sul Margine Netto e 5 Chiavi personalizzate per venditore
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Anno obiettivi"
              value={selectedYear}
              onChange={(e) => handleSelectYear(Number(e.target.value))}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-bold text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>

            <select
              aria-label="Mese obiettivi"
              value={selectedMonth}
              onChange={(e) => handleSelectMonth(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-bold text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
            >
              {FI_MONTH_CODES.map((code) => (
                <option key={code} value={code}>
                  {FI_MONTH_NAMES_IT[code]} {selectedYear}
                </option>
              ))}
            </select>

            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={handleReplicateEntireMonth}
                  disabled={replicating || saving}
                  className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#0B1F42] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  title={`Replica 3 Step, % provvigione e 5 Chiavi di tutti i venditori da ${prevMonthLabel}`}
                >
                  {replicating ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Replica da {prevMonthLabel}
                </button>

                <button
                  type="button"
                  onClick={handleSaveMonthPlan}
                  disabled={saving}
                  className="h-9 px-4 rounded-lg bg-[#0B1F42] hover:bg-[#143066] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  Salva Piano {FI_MONTH_SHORT_IT[selectedMonth]}
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() =>
                exportFiCumulativeTargetsToExcel(analytics, {
                  scopeLabel: 'Cumulativo Gruppo (Palmucci + Nuova 4M)',
                  filePrefix: 'Report_Obiettivi_FI_Gruppo',
                })
              }
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#0B1F42] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Report Excel
            </button>

            <button
              type="button"
              onClick={() =>
                printFiCumulativeTargetsPdf(analytics, operatorName, {
                  scopeLabel: 'Cumulativo Gruppo (Palmucci + Nuova 4M)',
                  filePrefix: 'Report_Obiettivi_FI_Gruppo',
                })
              }
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#0B1F42] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              Report PDF
            </button>
          </div>
        </div>

        {/* 12-Month Navigation Strip */}
        <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-4 sm:grid-cols-6 lg:grid-cols-12 gap-1.5">
          {FI_MONTH_CODES.map((code) => {
            const mPlan = yearMonths.find((m) => m.month === code);
            const configuredCount = (mPlan?.sellerPlans || []).filter((sp) =>
              sellerPlanHasAnyConfig(sp)
            ).length;
            const hasConfig = monthPlanHasAnyConfig(mPlan);
            const active = code === selectedMonth;
            return (
              <button
                key={code}
                type="button"
                onClick={() => handleSelectMonth(code)}
                className={`px-2 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap border ${
                  active
                    ? 'bg-[#0B1F42] text-white border-[#0B1F42]'
                    : hasConfig
                      ? 'bg-slate-50 text-[#0B1F42] border-slate-300 hover:bg-white hover:border-[#0B1F42]'
                      : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50 hover:text-[#0B1F42]'
                }`}
              >
                <div>{FI_MONTH_SHORT_IT[code]}</div>
                <div
                  className={`text-[10px] font-mono tabular-nums ${
                    active
                      ? 'text-emerald-300'
                      : configuredCount > 0
                        ? 'text-[#B00014]'
                        : 'text-slate-400'
                  }`}
                >
                  {configuredCount > 0 ? `${configuredCount} vend.` : '—'}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* ALERTS & UNSAVED DRAFT BAR */}
      {loadError && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-[#B00014]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {feedback && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-semibold ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : feedback.type === 'error'
                ? 'border-red-200 bg-red-50 text-[#B00014]'
                : 'border-blue-200 bg-blue-50 text-[#0B1F42]'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 rounded hover:bg-black/5 cursor-pointer"
            aria-label="Chiudi messaggio"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {dirty && canEdit && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 rounded-xl border border-amber-300 bg-amber-50 text-xs text-amber-950">
          <div className="font-semibold">
            Modifiche in bozza per{' '}
            <span className="font-extrabold">
              {FI_MONTH_NAMES_IT[selectedMonth]} {selectedYear}
            </span>
            : i calcoli in tabella sono aggiornati in anteprima, premi Salva Piano per confermare.
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDiscardDraft}
              disabled={saving}
              className="px-3 py-1.5 rounded-lg border border-amber-300 bg-white hover:bg-amber-100/50 text-xs font-bold text-amber-900 inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Annulla
            </button>
            <button
              type="button"
              onClick={handleSaveMonthPlan}
              disabled={saving}
              className="px-3.5 py-1.5 rounded-lg bg-[#0B1F42] hover:bg-[#143066] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              Salva Piano {FI_MONTH_SHORT_IT[selectedMonth]}
            </button>
          </div>
        </div>
      )}

      {/* 4-COLUMN CUMULATIVE KPI STRIP */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Margine Netto Cumulativo
          </div>
          <div className="mt-1.5 font-mono text-2xl font-extrabold text-[#0B1F42] tabular-nums">
            {formatEuro(analytics.totals.margineNetto)}
          </div>
          <div className="mt-1.5 text-[11px] text-slate-600 tabular-nums">
            <strong>{analytics.totals.praticheFi}</strong> F&amp;I (Palmucci{' '}
            {analytics.totals.pratichePalmucci} · Nuova 4M{' '}
            {analytics.totals.praticheNuova4m}) · Media{' '}
            <strong>{formatEuroInt(analytics.totals.mediaMarginePratica)}</strong>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Step Raggiunti ({analytics.totals.configuredSellersCount}/{analytics.totals.sellersCount} configurati)
          </div>
          <div className="mt-1.5 flex items-baseline gap-3 font-mono text-lg font-extrabold tabular-nums">
            <span className="text-emerald-700">3°: {analytics.totals.step3Count}</span>
            <span className="text-[#0B1F42]">2°: {analytics.totals.step2Count}</span>
            <span className="text-amber-700">1°: {analytics.totals.step1Count}</span>
          </div>
          <div className="mt-1.5 text-[11px] text-slate-600 tabular-nums">
            Nessuno step: <strong>{analytics.totals.noStepCount}</strong> · FPR Gruppo:{' '}
            <strong>{analytics.totals.fpr.toFixed(1)}%</strong>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Provvigioni Maturate (Sbloccate)
          </div>
          <div className="mt-1.5 font-mono text-2xl font-extrabold text-emerald-700 tabular-nums">
            {formatEuro(analytics.totals.provvigioneMaturataTotale)}
          </div>
          <div className="mt-1.5 text-[11px] text-slate-600 tabular-nums">
            Potenziale lordo da Step:{' '}
            <strong>{formatEuro(analytics.totals.provvigionePotenzialeTotale)}</strong>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Provvigioni Bloccate da Chiavi
          </div>
          <div
            className={`mt-1.5 font-mono text-2xl font-extrabold tabular-nums ${
              analytics.totals.provvigioneBloccataTotale > 0
                ? 'text-[#B00014]'
                : 'text-slate-400'
            }`}
          >
            {formatEuro(analytics.totals.provvigioneBloccataTotale)}
          </div>
          <div className="mt-1.5 text-[11px] text-slate-600 tabular-nums">
            Venditori bloccati dalle proprie chiavi:{' '}
            <strong>{analytics.totals.blockedByKeysCount}</strong>
          </div>
        </div>
      </section>

      {/* DIRECT PER-SELLER CONFIGURATOR WORKBENCH (POPULATED FROM ROLES DIRECTORY) */}
      {canEdit && (
        <section
          ref={configuratorRef}
          className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden"
        >
          {/* Configurator Header + Seller Selector Strip */}
          <div className="p-5 border-b border-slate-200 bg-slate-50/70 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#B00014]" />
                  <h3 className="text-sm font-extrabold text-[#0B1F42] uppercase tracking-wide">
                    Configura Obiettivi &amp; Chiavi per Singolo Venditore —{' '}
                    {FI_MONTH_NAMES_IT[selectedMonth]} {selectedYear}
                  </h3>
                </div>
                <p className="text-xs text-slate-600">
                  Seleziona un venditore dall&apos;elenco Ruoli qui sotto per impostare i suoi 3 Step in Euro, la % di provvigione sul Margine Netto e le sue 5 Chiavi di Accesso.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap">
                  Nota mese:
                </span>
                <input
                  type="text"
                  maxLength={300}
                  value={monthDraft.note}
                  onChange={(e) => {
                    setMonthDraft((prev) => ({ ...prev, note: e.target.value.slice(0, 300) }));
                    setDirty(true);
                  }}
                  placeholder="Nota mercato mensile..."
                  className="h-8 px-3 w-56 rounded-lg border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:border-[#0B1F42]"
                />
              </div>
            </div>

            {/* Seller Selector Buttons Grid (from Roles list — excludes Sales Managers who have no targets) */}
            {configurableSellerRows.length === 0 ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                Nessun venditore trovato nell&apos;elenco Ruoli (ruoli <strong>Venditore</strong>,{' '}
                <strong>Venditore Nuovo</strong> o <strong>Venditore Usato</strong>). Aggiungi i venditori in Gestione Utenti &amp; Ruoli per configurarli qui.
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    1. Seleziona Venditore ({configurableSellerRows.length} disponibili ·{' '}
                    {analytics.totals.configuredSellersCount} configurati
                    {analytics.totals.exemptOrGuaranteedCount > 0
                      ? ` · ${analytics.totals.exemptOrGuaranteedCount} con esonero/step garantito`
                      : ''}
                    )
                  </span>
                  <select
                    aria-label="Seleziona venditore da configurare"
                    value={activeSellerKey}
                    onChange={(e) => setActiveSellerKey(e.target.value)}
                    className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
                  >
                    {configurableSellerRows.map((r) => (
                      <option key={r.sellerKey} value={r.sellerKey}>
                        {r.venditore}
                        {r.roleLabel ? ` — ${r.roleLabel}` : ''}
                        {r.guaranteedStep > 0
                          ? ` (${r.guaranteedStep}° Step Garantito)`
                          : r.isConfigured
                            ? ' (Configurato)'
                            : ' (Da impostare)'}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2">
                  {configurableSellerRows.map((r) => {
                    const isSelected = r.sellerKey === activeSellerKey;
                    return (
                      <button
                        key={r.sellerKey}
                        type="button"
                        onClick={() => setActiveSellerKey(r.sellerKey)}
                        className={`text-left px-3 py-2 rounded-xl border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#0B1F42] text-white border-[#0B1F42]'
                            : r.guaranteedStep > 0 || r.exemptKeys
                              ? 'bg-amber-50/60 text-[#0B1F42] border-amber-300 hover:border-[#0B1F42]'
                              : r.isConfigured
                                ? 'bg-white text-[#0B1F42] border-emerald-300 hover:border-[#0B1F42]'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-[#0B1F42]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-extrabold truncate">
                            {r.venditore}
                          </span>
                          {r.guaranteedStep > 0 ? (
                            <span
                              className={`text-[9px] font-mono font-extrabold shrink-0 ${
                                isSelected ? 'text-amber-300' : 'text-amber-700'
                              }`}
                            >
                              {r.guaranteedStep}°G
                            </span>
                          ) : r.isConfigured ? (
                            <Check
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isSelected ? 'text-emerald-300' : 'text-emerald-600'
                              }`}
                            />
                          ) : null}
                        </div>
                        <div
                          className={`mt-0.5 text-[10px] truncate ${
                            isSelected ? 'text-slate-300' : 'text-slate-500'
                          }`}
                        >
                          {r.memberNames.length > 0
                            ? r.memberNames.join(' + ')
                            : r.guaranteedStep > 0
                              ? `Esonero · ${r.guaranteedStep}° Step Garantito`
                              : r.brandLabel || r.roleLabel || 'Venditore'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Active Seller Editor Body */}
          {activeSellerRow && (
            <div className="p-5 space-y-5">
              {/* Seller Info + Brand + Quick Actions */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex flex-wrap items-center gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-extrabold text-[#0B1F42]">
                        {activeSellerRow.venditore}
                      </span>
                      {activeSellerRow.roleLabel && (
                        <span className="text-xs font-semibold text-slate-500">
                          · {activeSellerRow.roleLabel}
                        </span>
                      )}
                      {activeSellerRow.sede && (
                        <span className="text-xs text-slate-500">
                          · {activeSellerRow.sede}
                        </span>
                      )}
                    </div>
                    {activeSellerRow.memberNames.length > 0 && (
                      <div className="text-[11px] font-semibold text-[#B00014] mt-0.5">
                        Cumulativo: {activeSellerRow.memberNames.join(' + ')}
                      </div>
                    )}
                    <div className="text-xs text-slate-600 mt-0.5 tabular-nums">
                      Cumulativo {FI_MONTH_NAMES_IT[selectedMonth]}:{' '}
                      <strong className="text-[#0B1F42] font-mono">
                        {activeSellerRow.praticheFi} F&amp;I / {activeSellerRow.vettureVendute} vett. ·{' '}
                        {activeSellerRow.venditeContanti} cont. ·{' '}
                        {formatEuro(activeSellerRow.margineNetto)}
                      </strong>{' '}
                      (Palmucci {activeSellerRow.pratichePalmucci} · Nuova 4M{' '}
                      {activeSellerRow.praticheNuova4m})
                    </div>
                  </div>

                  <input
                    type="text"
                    maxLength={80}
                    value={activeSellerRow.brandLabel}
                    onChange={(e) =>
                      mutateSellerPlan(activeSellerRow.venditore, (curr) => ({
                        ...curr,
                        brandLabel: e.target.value.slice(0, 80),
                      }))
                    }
                    placeholder="Brand / Reparto (es. Jeep-Alfa, Peugeot, Usato...)"
                    className="h-9 px-3 w-64 rounded-lg border border-slate-300 bg-slate-50/60 focus:bg-white text-xs font-semibold text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {configuredSellersForCopy.filter((c) => c.key !== activeSellerRow.sellerKey)
                    .length > 0 && (
                    <select
                      aria-label="Copia obiettivi da un altro venditore"
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) {
                          handleCopyFromAnotherSeller(
                            activeSellerRow.venditore,
                            e.target.value
                          );
                          e.target.value = '';
                        }
                      }}
                      className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
                    >
                      <option value="">Copia da altro venditore...</option>
                      {configuredSellersForCopy
                        .filter((c) => c.key !== activeSellerRow.sellerKey)
                        .map((c) => (
                          <option key={c.key} value={c.key}>
                            {c.label}
                          </option>
                        ))}
                    </select>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      handleReplicateSingleSellerFromPrev(activeSellerRow.venditore)
                    }
                    disabled={replicating}
                    className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#0B1F42] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
                    title={`Replica solo ${activeSellerRow.venditore} da ${prevMonthLabel}`}
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Replica {prevMonthLabel}
                  </button>

                  {activeSellerRow.isConfigured && (
                    <button
                      type="button"
                      onClick={() => handleClearSellerPlan(activeSellerRow.venditore)}
                      className="h-9 px-3 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-xs font-bold text-[#B00014] cursor-pointer whitespace-nowrap"
                    >
                      Azzera
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleSaveMonthPlan}
                    disabled={saving}
                    className="h-9 px-4 rounded-lg bg-[#0B1F42] hover:bg-[#143066] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    {saving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5" />
                    )}
                    Salva Piano
                  </button>
                </div>
              </div>

              {/* ESONERO OBIETTIVI / STEP GARANTITO BAR */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#0B1F42]">
                    <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>Esonero Obiettivi / Step Garantito per {activeSellerRow.venditore}</span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Se attivo, il venditore riceve a prescindere dal margine raggiunto la % provvigione dello Step scelto (e le chiavi sono automaticamente esonerate).
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div className="inline-flex items-center p-0.5 rounded-lg border border-amber-300 bg-white">
                    {(
                      [
                        { val: 0, label: 'Standard' },
                        { val: 1, label: '1° Step Garantito' },
                        { val: 2, label: '2° Step Garantito' },
                        { val: 3, label: '3° Step Garantito' },
                      ] as Array<{ val: 0 | 1 | 2 | 3; label: string }>
                    ).map((opt) => {
                      const active = activeSellerRow.guaranteedStep === opt.val;
                      return (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() =>
                            mutateSellerPlan(activeSellerRow.venditore, (curr) => ({
                              ...curr,
                              guaranteedStep: opt.val,
                              exemptKeys: opt.val > 0 ? true : curr.exemptKeys,
                            }))
                          }
                          className={`px-2.5 py-1.5 rounded-md text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
                            active
                              ? opt.val === 0
                                ? 'bg-[#0B1F42] text-white'
                                : 'bg-amber-600 text-white'
                              : 'text-slate-700 hover:bg-amber-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>

                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-[11px] font-bold text-[#0B1F42] cursor-pointer whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={activeSellerRow.exemptKeys || activeSellerRow.guaranteedStep > 0}
                      disabled={activeSellerRow.guaranteedStep > 0}
                      onChange={(e) =>
                        mutateSellerPlan(activeSellerRow.venditore, (curr) => ({
                          ...curr,
                          exemptKeys: e.target.checked,
                        }))
                      }
                      className="h-3.5 w-3.5 accent-amber-600 cursor-pointer"
                    />
                    Esonero Chiavi
                  </label>
                </div>
              </div>

              {/* SECTION 2: 3 STEPS IN EURO + COMMISSION IN % ON NET MARGIN */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    2. 3 Step Obiettivi (Soglia in €) &amp; Provvigione (% sul Margine Netto)
                  </h4>
                  <span className="text-[11px] text-slate-500">
                    Esempio: 5 finanziamenti × € 1.000 = 1° Step € 5.000 → inserisci la % di provvigione sul Margine Netto
                  </span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {([1, 2, 3] as const).map((stepNum) => {
                    const sc = activeSellerRow.appliedSteps.find(
                      (s) => s.step === stepNum
                    ) || {
                      step: stepNum,
                      nrFinanziamenti: 0,
                      mediaFinanziamentoEuro: 0,
                      sogliaMargineEuro: 0,
                      provvigionePct: 0,
                    };
                    const reached =
                      activeSellerRow.reachedStep >= stepNum && sc.sogliaMargineEuro > 0;
                    const previewEuroAtThreshold =
                      sc.sogliaMargineEuro > 0 && sc.provvigionePct > 0
                        ? (sc.sogliaMargineEuro * sc.provvigionePct) / 100
                        : 0;
                    const topBorder =
                      stepNum === 3
                        ? 'border-t-emerald-600'
                        : stepNum === 2
                          ? 'border-t-[#0B1F42]'
                          : 'border-t-amber-500';

                    return (
                      <div
                        key={stepNum}
                        className={`rounded-xl border border-slate-200 border-t-4 ${topBorder} bg-slate-50/50 p-4 space-y-3`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-extrabold text-[#0B1F42]">
                            {stepNum}° Step Obiettivo
                          </span>
                          <span
                            className={`font-mono text-[11px] font-bold ${
                              reached ? 'text-emerald-700' : 'text-slate-500'
                            }`}
                          >
                            {reached
                              ? `Raggiunto (${sc.provvigionePct.toFixed(2)}%)`
                              : sc.sogliaMargineEuro > 0
                                ? `Target ${formatEuroInt(sc.sogliaMargineEuro)}`
                                : 'Da impostare'}
                          </span>
                        </div>

                        {/* Calculator Row: Nr. Finanziamenti x Media €/Fin. */}
                        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                              Nr. Finanziamenti
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="1"
                              value={sc.nrFinanziamenti || ''}
                              placeholder={
                                stepNum === 1 ? 'es. 5' : stepNum === 2 ? 'es. 8' : 'es. 10'
                              }
                              onChange={(e) =>
                                mutateSellerPlan(activeSellerRow.venditore, (curr) => ({
                                  ...curr,
                                  steps: applyStepFieldChange(
                                    curr.steps,
                                    stepNum,
                                    'nrFinanziamenti',
                                    e.target.value
                                  ),
                                }))
                              }
                              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white font-mono text-xs font-bold text-[#0B1F42] tabular-nums focus:outline-none focus:border-[#0B1F42]"
                            />
                          </div>
                          <span className="pb-2 font-mono text-xs font-bold text-slate-400">
                            ×
                          </span>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                              Media €/Fin.
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="50"
                              value={sc.mediaFinanziamentoEuro || ''}
                              placeholder="es. 1000"
                              onChange={(e) =>
                                mutateSellerPlan(activeSellerRow.venditore, (curr) => ({
                                  ...curr,
                                  steps: applyStepFieldChange(
                                    curr.steps,
                                    stepNum,
                                    'mediaFinanziamentoEuro',
                                    e.target.value
                                  ),
                                }))
                              }
                              className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white font-mono text-xs font-bold text-[#0B1F42] tabular-nums focus:outline-none focus:border-[#0B1F42]"
                            />
                          </div>
                        </div>

                        {/* Step Target (€) + Commission (%) */}
                        <div className="grid grid-cols-2 gap-3 pt-2.5 border-t border-slate-200/80">
                          <div>
                            <label className="block text-[10px] font-extrabold text-[#0B1F42] mb-1">
                              Soglia {stepNum}° Step (€)
                            </label>
                            <div className="relative">
                              <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-slate-400">
                                €
                              </span>
                              <input
                                type="number"
                                min={0}
                                step="100"
                                value={sc.sogliaMargineEuro || ''}
                                placeholder={
                                  stepNum === 1 ? '5000' : stepNum === 2 ? '8000' : '10000'
                                }
                                onChange={(e) =>
                                  mutateSellerPlan(activeSellerRow.venditore, (curr) => ({
                                    ...curr,
                                    steps: applyStepFieldChange(
                                      curr.steps,
                                      stepNum,
                                      'sogliaMargineEuro',
                                      e.target.value
                                    ),
                                  }))
                                }
                                className="w-full h-9 pl-6 pr-2 rounded-lg border border-[#0B1F42]/50 bg-white font-mono text-sm font-extrabold text-[#0B1F42] tabular-nums focus:outline-none focus:border-[#0B1F42]"
                              />
                            </div>
                          </div>

                          <div>
                            <label className="block text-[10px] font-extrabold text-emerald-800 mb-1">
                              Provvigione (% Marg.)
                            </label>
                            <div className="relative">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step="0.25"
                                value={sc.provvigionePct || ''}
                                placeholder={
                                  stepNum === 1 ? 'es. 5' : stepNum === 2 ? 'es. 8' : 'es. 12'
                                }
                                onChange={(e) =>
                                  mutateSellerPlan(activeSellerRow.venditore, (curr) => ({
                                    ...curr,
                                    steps: applyStepFieldChange(
                                      curr.steps,
                                      stepNum,
                                      'provvigionePct',
                                      e.target.value
                                    ),
                                  }))
                                }
                                className="w-full h-9 pl-2.5 pr-7 rounded-lg border border-emerald-400 bg-white font-mono text-sm font-extrabold text-emerald-800 tabular-nums focus:outline-none focus:border-emerald-700"
                              />
                              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-emerald-600">
                                %
                              </span>
                            </div>
                          </div>
                        </div>

                        {previewEuroAtThreshold > 0 && (
                          <div className="text-[11px] font-mono text-slate-600 tabular-nums">
                            A soglia {formatEuroInt(sc.sogliaMargineEuro)} →{' '}
                            <strong className="text-emerald-700">
                              {formatEuro(previewEuroAtThreshold)}
                            </strong>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {activeOrderWarning && (
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{activeOrderWarning}</span>
                  </div>
                )}
              </div>

              {/* SECTION 3: 5 PERSONAL ACCESS KEYS FOR THIS SELLER */}
              <div className="space-y-3 pt-4 border-t border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#B00014]" />
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                      3. Chiavi di Accesso Personalizzate per {activeSellerRow.venditore}
                    </h4>
                    <span className="font-mono text-[11px] font-bold text-[#0B1F42]">
                      ({activeSellerRow.activeKeysCount}/5 attive)
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Attiva solo le chiavi pertinenti al brand seguito e imposta le soglie minime del venditore.
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {FI_ACCESS_KEY_CATALOG.map((meta) => {
                    const ev = activeSellerRow.accessKeysEvaluation.find(
                      (e) => e.code === meta.code
                    );
                    const cfg = activeSellerRow.appliedAccessKeys.find(
                      (k) => k.code === meta.code
                    ) || {
                      code: meta.code,
                      enabled: false,
                      sogliaMinima: 0,
                    };

                    return (
                      <div
                        key={meta.code}
                        className={`rounded-xl border p-3.5 transition-colors flex flex-col justify-between gap-2.5 ${
                          cfg.enabled
                            ? ev?.passed
                              ? 'border-emerald-400 bg-white'
                              : 'border-[#B00014]/60 bg-white'
                            : 'border-slate-200 bg-slate-50'
                        }`}
                      >
                        <div className="space-y-1">
                          <label className="flex items-center justify-between gap-2 cursor-pointer">
                            <span className="text-xs font-extrabold text-[#0B1F42]">
                              {meta.label}
                            </span>
                            <input
                              type="checkbox"
                              checked={cfg.enabled}
                              onChange={() =>
                                mutateSellerPlan(activeSellerRow.venditore, (curr) => ({
                                  ...curr,
                                  accessKeys: curr.accessKeys.map((k) => {
                                    if (k.code !== meta.code) return k;
                                    const nextEnabled = !k.enabled;
                                    const nextThreshold =
                                      nextEnabled &&
                                      meta.code === 'INSIDEA_FLEXY' &&
                                      (!k.sogliaMinima || k.sogliaMinima <= 0)
                                        ? INSIDEA_FLEXY_DEFAULT_THRESHOLD_PCT
                                        : k.sogliaMinima;
                                    return {
                                      ...k,
                                      enabled: nextEnabled,
                                      sogliaMinima: nextThreshold,
                                    };
                                  }),
                                }))
                              }
                              className="h-4 w-4 accent-[#0B1F42] cursor-pointer"
                            />
                          </label>
                          <div className="text-[11px] font-mono tabular-nums text-slate-600">
                            Attuale:{' '}
                            <strong
                              className={
                                !cfg.enabled
                                  ? 'text-slate-700'
                                  : ev?.passed
                                    ? 'text-emerald-700'
                                    : 'text-[#B00014]'
                              }
                            >
                              {formatAccessKeyValue(meta.code, ev?.actualValue || 0)}
                            </strong>
                            {ev?.detailText && (
                              <span className="ml-1 text-[10px] text-slate-500">
                                ({ev.detailText})
                              </span>
                            )}
                          </div>
                          {meta.code === 'INSIDEA_FLEXY' && (
                            <div className="text-[10px] text-slate-500 leading-tight">
                              1 ogni 3 vendite in contanti (soglia 33,33%)
                            </div>
                          )}
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[10px] font-bold uppercase text-slate-500">
                              Min. ({meta.unit})
                            </span>
                            <span
                              className={`text-[10px] font-bold uppercase ${
                                cfg.enabled
                                  ? ev?.passed
                                    ? 'text-emerald-700'
                                    : 'text-[#B00014]'
                                  : 'text-slate-400'
                              }`}
                            >
                              {cfg.enabled ? (ev?.passed ? 'OK' : 'Mancante') : 'Spenta'}
                            </span>
                          </div>
                          <input
                            type="number"
                            min={0}
                            max={meta.maxValue}
                            step={meta.stepInput}
                            disabled={!cfg.enabled}
                            value={cfg.enabled ? cfg.sogliaMinima || '' : ''}
                            placeholder={cfg.enabled ? meta.placeholder : '—'}
                            onChange={(e) => {
                              const parsed =
                                e.target.value === '' ? 0 : Number(e.target.value);
                              const safeVal =
                                Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
                              mutateSellerPlan(activeSellerRow.venditore, (curr) => ({
                                ...curr,
                                accessKeys: curr.accessKeys.map((k) =>
                                  k.code === meta.code
                                    ? { ...k, sogliaMinima: safeVal }
                                    : k
                                ),
                              }));
                            }}
                            className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white font-mono text-xs font-bold text-[#0B1F42] tabular-nums focus:outline-none focus:border-[#0B1F42] disabled:bg-slate-100 disabled:text-slate-400"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Optional Seller Note */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-2">
                <span className="text-[11px] font-bold text-slate-500 whitespace-nowrap">
                  Nota venditore:
                </span>
                <input
                  type="text"
                  maxLength={200}
                  value={activeSellerRow.personalNote}
                  onChange={(e) =>
                    mutateSellerPlan(activeSellerRow.venditore, (curr) => ({
                      ...curr,
                      note: e.target.value.slice(0, 200),
                    }))
                  }
                  placeholder="Nota interna opzionale su obiettivi o chiavi del venditore..."
                  className="flex-1 h-8 px-3 rounded-lg border border-slate-200 bg-slate-50/60 focus:bg-white text-xs text-slate-700 focus:outline-none focus:border-[#0B1F42]"
                />
                {targetsDoc?.updatedByName && (
                  <span className="text-[11px] text-slate-400 whitespace-nowrap">
                    Ultimo salvataggio: {targetsDoc.updatedByName}
                  </span>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* CUMULATIVE OVERVIEW TABLE FOR ALL SELLERS */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cerca venditore, ruolo o brand..."
                className="h-9 pl-8 pr-3 w-56 rounded-lg border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-[#0B1F42]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'ALL', label: `Tutti (${analytics.rows.length})` },
                  {
                    id: 'CONFIGURED',
                    label: `Configurati (${analytics.totals.configuredSellersCount})`,
                  },
                  {
                    id: 'UNCONFIGURED',
                    label: `Da impostare (${Math.max(0, analytics.totals.sellersCount - analytics.totals.configuredSellersCount)})`,
                  },
                  {
                    id: 'EXEMPT',
                    label: `Esonero/Garantito (${analytics.totals.exemptOrGuaranteedCount})`,
                  },
                  { id: 'STEP_3', label: `3° Step (${analytics.totals.step3Count})` },
                  { id: 'STEP_2', label: `2° Step (${analytics.totals.step2Count})` },
                  { id: 'STEP_1', label: `1° Step (${analytics.totals.step1Count})` },
                  {
                    id: 'BLOCKED',
                    label: `Bloccate (${analytics.totals.blockedByKeysCount})`,
                  },
                  ...(analytics.totals.salesManagersCount > 0
                    ? [
                        {
                          id: 'MANAGERS' as StepFilterMode,
                          label: `Resp. Vendite (${analytics.totals.salesManagersCount})`,
                        },
                      ]
                    : []),
                ] as Array<{ id: StepFilterMode; label: string }>
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStepFilter(f.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer border ${
                    stepFilter === f.id
                      ? f.id === 'BLOCKED'
                        ? 'bg-[#B00014] text-white border-[#B00014]'
                        : 'bg-[#0B1F42] text-white border-[#0B1F42]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {loadingTargets && (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-400" />
            )}
            <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
              Ordina:
            </span>
            <select
              aria-label="Ordina venditori"
              value={sortOption}
              onChange={(e) => setSortOption(e.target.value as SortOption)}
              className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
            >
              <option value="PROVV_DESC">Provvigione Maturata (€)</option>
              <option value="MARGINE_DESC">Margine Netto Cumulativo</option>
              <option value="PRATICHE_DESC">Pratiche F&amp;I Cumulative</option>
              <option value="STEP_DESC">Step Raggiunto</option>
              <option value="NAME_ASC">Venditore (A-Z)</option>
            </select>
          </div>
        </div>

        {/* Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#0B1F42] text-white text-[11px] font-bold uppercase tracking-wider">
                <th className="py-3 px-4">Venditore &amp; Ruolo (Palmucci + 4M)</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">F&amp;I / Vett.</th>
                <th className="py-3 px-3 text-right whitespace-nowrap">Margine Netto (€)</th>
                <th className="py-3 px-3 min-w-[205px]">3 Step (€) &amp; % Provv.</th>
                <th className="py-3 px-3 min-w-[280px]">
                  5 Chiavi di Accesso Personali
                </th>
                <th className="py-3 px-4 text-right whitespace-nowrap">
                  Provvigione Maturata
                </th>
                {canEdit && (
                  <th className="py-3 px-3 text-right whitespace-nowrap">Azioni</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={canEdit ? 7 : 6}
                    className="py-10 text-center text-slate-500 text-xs"
                  >
                    Nessun venditore trovato per {FI_MONTH_NAMES_IT[selectedMonth]}{' '}
                    {selectedYear} con i filtri selezionati.
                  </td>
                </tr>
              ) : (
                filteredRows.map((row) => {
                  const sMeta = stepAccentStyle(row.reachedStep);
                  const isActiveRow = activeSellerKey === row.sellerKey;
                  const isBlocked = row.reachedStep > 0 && !row.accessUnlocked;

                  return (
                    <tr
                      key={row.sellerKey}
                      onClick={() => {
                        if (canEdit && !row.isSalesManager) {
                          selectSellerAndFocusEditor(row.sellerKey);
                        }
                      }}
                      className={`transition-colors align-top ${
                        canEdit && !row.isSalesManager ? 'cursor-pointer' : ''
                      } ${
                        row.isSalesManager
                          ? 'bg-slate-50/90'
                          : isActiveRow
                            ? 'bg-blue-50/50'
                            : 'hover:bg-slate-50/80'
                      }`}
                    >
                      {/* Venditore + Role + Brand + Company Split */}
                      <td className="py-3 px-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-[#0B1F42] text-xs">
                            {row.venditore}
                          </span>
                          {row.isSalesManager && (
                            <span className="text-[10px] font-extrabold text-[#0B1F42]">
                              · Responsabile Vendite
                            </span>
                          )}
                        </div>
                        {row.memberNames.length > 0 && (
                          <div className="mt-0.5 text-[10px] font-semibold text-[#B00014]">
                            {row.memberNames.join(' + ')}
                          </div>
                        )}
                        <div className="mt-0.5 text-[11px] text-slate-600">
                          {row.brandLabel ? (
                            <span className="font-semibold text-[#B00014]">
                              {row.brandLabel}
                            </span>
                          ) : null}
                          {row.brandLabel && row.roleLabel ? ' · ' : ''}
                          {row.roleLabel ? <span>{row.roleLabel}</span> : null}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                          Palmucci: <strong className="text-slate-700">{row.pratichePalmucci}</strong>{' '}
                          · Nuova 4M: <strong className="text-slate-700">{row.praticheNuova4m}</strong>
                        </div>
                      </td>

                      {/* F&I / Vetture / Contanti */}
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-extrabold text-[#0B1F42]">
                          {row.praticheFi} F&amp;I
                        </div>
                        <div className="text-[11px] text-slate-500">
                          su {row.vettureVendute} vett.
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {row.venditeContanti} contanti
                        </div>
                      </td>

                      {/* Margine Netto Cumulativo */}
                      <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div className="font-extrabold text-[#0B1F42]">
                          {formatEuro(row.margineNetto)}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Media: {formatEuroInt(row.mediaMarginePratica)}/fin.
                        </div>
                        {(row.marginePalmucci > 0 || row.margineNuova4m > 0) && (
                          <div className="text-[10px] text-slate-400">
                            P: {formatEuroInt(row.marginePalmucci)} · 4M:{' '}
                            {formatEuroInt(row.margineNuova4m)}
                          </div>
                        )}
                      </td>

                      {/* Personal 3 Steps (€) + % Commission OR Sales Manager Notice */}
                      <td className="py-3 px-3">
                        {row.isSalesManager ? (
                          <div className="space-y-1">
                            <div className="text-[11px] font-extrabold text-slate-600">
                              Nessun obiettivo individuale
                            </div>
                            <div className="text-[10px] text-slate-500">
                              Vendite e margini F&amp;I conteggiati regolarmente nei totali gruppo.
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-extrabold ${
                                  row.guaranteedStep > 0
                                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                                    : `${sMeta.borderCls} ${sMeta.textCls}`
                                }`}
                              >
                                {row.guaranteedStep > 0
                                  ? `${row.reachedStep}° Step Garantito · ${row.appliedProvvigionePct.toFixed(2)}%`
                                  : row.isConfigured
                                    ? row.reachedStep > 0
                                      ? `${sMeta.label} · ${row.appliedProvvigionePct.toFixed(2)}%`
                                      : 'Nessuno step'
                                    : 'Da configurare'}
                              </span>

                              {canEdit && (
                                <select
                                  aria-label={`Esonero o Step Garantito per ${row.venditore}`}
                                  value={row.guaranteedStep}
                                  onClick={(e) => e.stopPropagation()}
                                  onChange={(e) => {
                                    e.stopPropagation();
                                    const val = Number(e.target.value) as 0 | 1 | 2 | 3;
                                    mutateSellerPlan(row.venditore, (curr) => ({
                                      ...curr,
                                      guaranteedStep: val,
                                      exemptKeys: val > 0 ? true : false,
                                    }));
                                  }}
                                  className={`h-6 px-1.5 rounded border text-[10px] font-bold cursor-pointer focus:outline-none ${
                                    row.guaranteedStep > 0
                                      ? 'border-amber-400 bg-amber-50 text-amber-900'
                                      : 'border-slate-300 bg-white text-slate-600 hover:border-[#0B1F42]'
                                  }`}
                                  title="Imposta Esonero Obiettivi / Step Garantito (1°, 2° o 3°)"
                                >
                                  <option value={0}>Esonero: No</option>
                                  <option value={1}>Garantito: 1° Step</option>
                                  <option value={2}>Garantito: 2° Step</option>
                                  <option value={3}>Garantito: 3° Step</option>
                                </select>
                              )}
                            </div>

                            {row.isConfigured ? (
                              <>
                                <div className="mt-1.5 text-[10px] font-mono text-slate-600 tabular-nums">
                                  {row.appliedSteps.map((s, i) => (
                                    <span key={s.step}>
                                      {i > 0 ? ' · ' : ''}
                                      <span
                                        className={
                                          row.reachedStep >= s.step
                                            ? 'font-extrabold text-emerald-700'
                                            : ''
                                        }
                                      >
                                        {s.step}°:
                                        {s.sogliaMargineEuro > 0
                                          ? `${formatEuroInt(s.sogliaMargineEuro)} (${s.provvigionePct}%)`
                                          : s.provvigionePct > 0
                                            ? `(${s.provvigionePct}%)`
                                            : '—'}
                                      </span>
                                    </span>
                                  ))}
                                </div>

                                {row.guaranteedStep > 0 ? (
                                  <div className="mt-1 text-[10px] font-semibold text-amber-800">
                                    Esonero obiettivi attivo ({row.guaranteedStep}° Step garantito
                                    {row.earnedStep > row.guaranteedStep
                                      ? ` · superato al ${row.earnedStep}°`
                                      : ''}
                                    )
                                  </div>
                                ) : row.nextStepNumber !== null &&
                                  row.nextStepSogliaEuro !== null ? (
                                  <div className="mt-1.5 space-y-1">
                                    <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                                      <div
                                        className={`h-full rounded-full ${sMeta.barCls}`}
                                        style={{
                                          width: `${Math.min(
                                            100,
                                            Math.max(0, row.progressToNextPct)
                                          )}%`,
                                        }}
                                      />
                                    </div>
                                    <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                                      Al {row.nextStepNumber}° Step: mancano{' '}
                                      <strong className="text-slate-700">
                                        {formatEuroInt(row.nextStepMissingEuro || 0)}
                                      </strong>
                                    </div>
                                  </div>
                                ) : row.reachedStep === 3 ? (
                                  <div className="mt-1 text-[10px] font-semibold text-emerald-700">
                                    3° Step raggiunto
                                  </div>
                                ) : null}
                              </>
                            ) : (
                              <div className="mt-1.5 text-[10px] text-slate-400">
                                Clicca per configurare 3 Step e Chiavi sopra
                              </div>
                            )}
                          </>
                        )}
                      </td>

                      {/* Personal 5 Access Keys */}
                      <td className="py-3 px-3">
                        <div className="grid grid-cols-5 gap-1.5 text-center font-mono tabular-nums">
                          {row.accessKeysEvaluation.map((ev) => {
                            const cellCls =
                              row.isSalesManager || !ev.enabled
                                ? 'border-slate-200 bg-slate-50/70 text-slate-500'
                                : row.guaranteedStep > 0 || row.exemptKeys
                                  ? 'border-amber-200 bg-amber-50/50 text-amber-900'
                                  : ev.passed
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                    : 'border-red-300 bg-red-50 text-[#B00014]';
                            return (
                              <div
                                key={ev.code}
                                className={`rounded-md border px-1 py-1 ${cellCls}`}
                                title={
                                  row.isSalesManager
                                    ? `${ev.label}: ${formatAccessKeyValue(ev.code, ev.actualValue)}${ev.detailText ? ` (${ev.detailText})` : ''} (Responsabile Vendite)`
                                    : ev.enabled
                                      ? `${ev.label} (${row.venditore}): ${formatAccessKeyValue(ev.code, ev.actualValue)}${ev.detailText ? ` (${ev.detailText})` : ''} / soglia ${formatAccessKeyValue(ev.code, ev.sogliaMinima)} (${row.guaranteedStep > 0 || row.exemptKeys ? 'Esonerato' : ev.passed ? 'Raggiunta' : 'Mancante'})`
                                      : `${ev.label}: ${formatAccessKeyValue(ev.code, ev.actualValue)}${ev.detailText ? ` (${ev.detailText})` : ''} (chiave non attiva)`
                                }
                              >
                                <div className="text-[9px] font-sans font-bold uppercase tracking-tight truncate flex items-center justify-center gap-0.5">
                                  <span>
                                    {ev.shortLabel.replace(' %', '').replace(' €', '')}
                                  </span>
                                  {!row.isSalesManager &&
                                    ev.enabled &&
                                    !(row.guaranteedStep > 0 || row.exemptKeys) &&
                                    (ev.passed ? (
                                      <Check className="w-2.5 h-2.5 shrink-0" />
                                    ) : (
                                      <X className="w-2.5 h-2.5 shrink-0" />
                                    ))}
                                </div>
                                <div className="text-[11px] font-extrabold leading-tight mt-0.5">
                                  {formatAccessKeyValue(ev.code, ev.actualValue)}
                                </div>
                                {ev.detailText && (
                                  <div className="text-[8px] opacity-80 leading-tight truncate">
                                    {ev.detailText}
                                  </div>
                                )}
                                {row.isSalesManager ? (
                                  <div className="text-[9px] text-slate-400 leading-tight">
                                    resp.
                                  </div>
                                ) : ev.enabled ? (
                                  <div className="text-[9px] opacity-85 leading-tight">
                                    ≥{formatAccessKeyValue(ev.code, ev.sogliaMinima)}
                                  </div>
                                ) : (
                                  <div className="text-[9px] text-slate-400 leading-tight">
                                    off
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                        {row.isSalesManager ? (
                          <div className="mt-1 text-[10px] text-slate-500">
                            Indici inclusi nel totale gruppo
                          </div>
                        ) : row.guaranteedStep > 0 || row.exemptKeys ? (
                          <div className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold text-amber-800">
                            <ShieldCheck className="w-3 h-3" />
                            Esonero chiavi attivo (sbloccata)
                          </div>
                        ) : row.activeKeysCount > 0 ? (
                          <div className="mt-1.5 flex items-center gap-1.5 text-[10px] font-bold">
                            {row.accessUnlocked ? (
                              <span className="inline-flex items-center gap-1 text-emerald-700">
                                <Unlock className="w-3 h-3" />
                                Chiavi OK ({row.passedKeysCount}/{row.activeKeysCount})
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[#B00014]">
                                <Lock className="w-3 h-3" />
                                Manca: {row.missingKeyLabels.join(', ')}
                              </span>
                            )}
                          </div>
                        ) : (
                          <div className="mt-1 text-[10px] text-slate-400">
                            Nessuna chiave attiva
                          </div>
                        )}
                      </td>

                      {/* Provvigione Maturata (€ from % of Net Margin) */}
                      <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                        {row.isSalesManager ? (
                          <div>
                            <div className="font-bold text-slate-400 text-xs">—</div>
                            <div className="text-[10px] font-sans text-slate-500">
                              Resp. Vendite
                            </div>
                          </div>
                        ) : isBlocked ? (
                          <div>
                            <div className="font-extrabold text-[#B00014] text-sm">
                              {formatEuro(0)}
                            </div>
                            <div className="text-[10px] font-sans font-bold text-[#B00014]">
                              Bloccata · Pot. {formatEuro(row.provvigionePotenzialeEuro)}
                            </div>
                          </div>
                        ) : row.provvigioneMaturataEuro > 0 ? (
                          <div>
                            <div className="font-extrabold text-emerald-700 text-sm">
                              {formatEuro(row.provvigioneMaturataEuro)}
                            </div>
                            <div className="text-[10px] font-sans text-slate-500">
                              {row.appliedProvvigionePct.toFixed(2)}% sul margine netto
                              {row.guaranteedStep > 0 ? ' (gar.)' : ''}
                            </div>
                          </div>
                        ) : (
                          <div className="font-bold text-slate-400 text-sm">
                            {formatEuro(0)}
                          </div>
                        )}
                      </td>

                      {/* Actions: Message + Select in Configurator */}
                      {canEdit && (
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          {row.isSalesManager ? (
                            <span className="text-[10px] font-semibold text-slate-400">
                              Solo totali gruppo
                            </span>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  selectSellerAndFocusEditor(row.sellerKey);
                                }}
                                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                                  isActiveRow
                                    ? 'bg-[#0B1F42] text-white border-[#0B1F42]'
                                    : row.isConfigured
                                      ? 'bg-white text-[#0B1F42] border-slate-300 hover:border-[#0B1F42]'
                                      : 'bg-white text-[#B00014] border-red-200 hover:bg-red-50'
                                }`}
                              >
                                <SlidersHorizontal className="w-3 h-3" />
                                {isActiveRow
                                  ? 'Selezionato'
                                  : row.isConfigured
                                    ? 'Modifica'
                                    : 'Configura'}
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>

            {/* Cumulative Group Total Footer */}
            {analytics.rows.length > 0 && (
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-xs text-[#0B1F42]">
                  <td className="py-3 px-4">
                    <div>
                      TOTALE GRUPPO (Palmucci S.p.A. + Nuova 4M S.r.l.)
                      {analytics.totals.salesManagersCount > 0 && (
                        <span className="ml-1.5 text-[10px] font-semibold text-slate-600">
                          · incl. {analytics.totals.salesManagersCount} Resp. Vendite
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] font-normal text-slate-600 tabular-nums">
                      Palmucci: {analytics.totals.pratichePalmucci} prat. (
                      {formatEuroInt(analytics.totals.marginePalmucci)}) · Nuova 4M:{' '}
                      {analytics.totals.praticheNuova4m} prat. (
                      {formatEuroInt(analytics.totals.margineNuova4m)})
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    <div>{analytics.totals.praticheFi} F&amp;I</div>
                    <div className="text-[10px] font-normal text-slate-600">
                      su {analytics.totals.vettureVendute} vett. · {analytics.totals.venditeContanti} cont.
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    <div>{formatEuro(analytics.totals.margineNetto)}</div>
                    <div className="text-[10px] font-normal text-slate-600">
                      Media {formatEuroInt(analytics.totals.mediaMarginePratica)}/fin.
                    </div>
                  </td>
                  <td className="py-3 px-3 font-mono text-[11px] tabular-nums">
                    3°:{analytics.totals.step3Count} · 2°:{analytics.totals.step2Count} ·
                    1°:{analytics.totals.step1Count}
                    {analytics.totals.exemptOrGuaranteedCount > 0 && (
                      <div className="text-[10px] font-sans font-semibold text-amber-800">
                        Esonero/Garantiti: {analytics.totals.exemptOrGuaranteedCount}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3 font-mono text-[11px] tabular-nums text-slate-700">
                    FPR {analytics.totals.fpr.toFixed(1)}% · I.P.P.{' '}
                    {analytics.totals.ipp.toFixed(2)} · PVR{' '}
                    {Math.round(analytics.totals.pvr)}€ · Flexy{' '}
                    {analytics.totals.insideaFlexyPctOnCash.toFixed(2)}% (
                    {analytics.totals.insideaFlexyCount}/{analytics.totals.venditeContanti} cont.) ·
                    Shield {analytics.totals.shieldPackCount}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap">
                    <div className="text-emerald-700 text-sm font-extrabold">
                      {formatEuro(analytics.totals.provvigioneMaturataTotale)}
                    </div>
                    {analytics.totals.provvigioneBloccataTotale > 0 && (
                      <div className="text-[10px] font-sans text-[#B00014]">
                        Bloccate: {formatEuro(analytics.totals.provvigioneBloccataTotale)}
                      </div>
                    )}
                  </td>
                  {canEdit && <td className="py-3 px-3" />}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>
    </div>
  );
};
