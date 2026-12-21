import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  KeyRound,
  Lock,
  Printer,
  Search,
  ShieldCheck,
  Target,
  TrendingUp,
  Unlock,
  Users,
} from 'lucide-react';
import {
  getBrandTeamFromRole,
  getUserFiPerformanceScope,
  type FiBrandTeam,
  type FiPerformanceScope,
} from '../../constants/packages';
import {
  FI_MONTH_CODES,
  FI_MONTH_NAMES_IT,
} from '../../services/backOfficeFiHistoricalService';
import {
  SALES_MANAGER_ROLES_SET,
  SELLER_ROLES_SET,
  computeFiCumulativeMonthAnalytics,
  createEmptyMonthPlan,
  exportFiCumulativeTargetsToExcel,
  formatAccessKeyValue,
  getSellerRoleLabel,
  isSalesManagerWithoutTargets,
  printFiCumulativeTargetsPdf,
  subscribeBackOfficeFiGroupTargetsYear,
  subscribeSellerOwnBackOfficeSales,
  subscribeSellerOwnFiTargetsYear,
  subscribeSellerOwnInsideaPractices,
  type FiRoleSellerDirectoryEntry,
  type FiSellerCumulativeMonthRow,
} from '../../services/backOfficeFiSellerTargetsService';
import { subscribeBackOfficeInsideaPractices } from '../../services/backOfficeInsideaService';
import { subscribeBackOfficeSales } from '../../services/backOfficeSalesService';
import { subscribeActiveStaffDirectory } from '../../services/vgfService';
import type {
  BackOfficeFiMonthPlan,
  BackOfficeFiSellerPrivateTargetsDoc,
  BackOfficeFiSellerTargetsDoc,
  BackOfficeInsideaPracticeDoc,
  BackOfficeSaleCompany,
  BackOfficeSaleDoc,
  StaffDirectoryEntryDoc,
  UserProfileDoc,
} from '../../types';
import { DealershipCompanyLogo } from '../BrandLogos';
import {
  PISTOIA_SALONE_GROUP_NAME,
  PISTOIA_SALONE_MEMBERS_LABEL,
  canonicalizeSellerName,
  isPistoiaSaloneMemberName,
  mergeRoleSellersForPistoia,
} from '../../utils/sellerGrouping';

interface FiPerformanceSuiteWorkspaceProps {
  userProfile: UserProfileDoc;
}

type GroupViewSlice = 'ALL_CUMULATIVE' | 'BRAND_PALMUCCI' | 'BRAND_NUOVA4M';
type TeamFilter = 'ALL' | 'TEAM_PALMUCCI' | 'TEAM_NUOVA4M' | 'MANAGERS' | 'BLOCKED' | 'EXEMPT';
type SortKey = 'MARGINE_DESC' | 'PROVV_DESC' | 'PRATICHE_DESC' | 'FPR_DESC' | 'NAME_ASC';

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

function stepBadgeMeta(step: 0 | 1 | 2 | 3): {
  label: string;
  cls: string;
  barCls: string;
} {
  if (step === 3) {
    return {
      label: '3° Step',
      cls: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      barCls: 'bg-emerald-600',
    };
  }
  if (step === 2) {
    return {
      label: '2° Step',
      cls: 'bg-blue-50 text-[#0B1F42] border-blue-200',
      barCls: 'bg-[#0B1F42]',
    };
  }
  if (step === 1) {
    return {
      label: '1° Step',
      cls: 'bg-amber-50 text-amber-800 border-amber-200',
      barCls: 'bg-amber-500',
    };
  }
  return {
    label: 'Nessuno step',
    cls: 'bg-slate-50 text-slate-600 border-slate-200',
    barCls: 'bg-slate-400',
  };
}

function brandTeamBadge(team: FiBrandTeam): { label: string; cls: string } {
  if (team === 'PALMUCCI') {
    return { label: 'Team Palmucci', cls: 'bg-blue-50 text-[#0B1F42] border-blue-200' };
  }
  if (team === 'NUOVA_4M') {
    return { label: 'Team Nuova 4M', cls: 'bg-red-50 text-[#B00014] border-red-200' };
  }
  return { label: 'Team Gruppo', cls: 'bg-slate-100 text-slate-700 border-slate-200' };
}

export const FiPerformanceSuiteWorkspace: React.FC<FiPerformanceSuiteWorkspaceProps> = ({
  userProfile,
}) => {
  const scope: FiPerformanceScope = useMemo(
    () => getUserFiPerformanceScope(userProfile),
    [userProfile]
  );

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = String(now.getMonth() + 1).padStart(2, '0');

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentMonth);
  const [groupSlice, setGroupSlice] = useState<GroupViewSlice>('ALL_CUMULATIVE');
  const [teamFilter, setTeamFilter] = useState<TeamFilter>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('MARGINE_DESC');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedSellerKey, setExpandedSellerKey] = useState<string | null>(null);

  // Data state
  const [salesPalmucci, setSalesPalmucci] = useState<BackOfficeSaleDoc[]>([]);
  const [salesNuova4m, setSalesNuova4m] = useState<BackOfficeSaleDoc[]>([]);
  const [ownSales, setOwnSales] = useState<BackOfficeSaleDoc[]>([]);
  const [insideaPalmucci, setInsideaPalmucci] = useState<BackOfficeInsideaPracticeDoc[]>([]);
  const [insideaNuova4m, setInsideaNuova4m] = useState<BackOfficeInsideaPracticeDoc[]>([]);
  const [ownInsidea, setOwnInsidea] = useState<BackOfficeInsideaPracticeDoc[]>([]);
  const [groupTargetsDoc, setGroupTargetsDoc] = useState<BackOfficeFiSellerTargetsDoc | null>(null);
  const [privateTargetsDoc, setPrivateTargetsDoc] =
    useState<BackOfficeFiSellerPrivateTargetsDoc | null>(null);
  const [staffDirectory, setStaffDirectory] = useState<StaffDirectoryEntryDoc[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);

  const yearOptions = useMemo(() => {
    const yrs = new Set<number>([currentYear - 1, currentYear, currentYear + 1]);
    return Array.from(yrs).sort((a, b) => b - a);
  }, [currentYear]);

  // 1) Subscribe to Staff Directory for Manager / Owner views (non-PII active staff list)
  useEffect(() => {
    if (scope !== 'ALL_GROUP' && scope !== 'BRAND_PALMUCCI' && scope !== 'BRAND_NUOVA4M') {
      setStaffDirectory([]);
      return;
    }
    const unsub = subscribeActiveStaffDirectory(
      (items) => setStaffDirectory(items),
      () => {}
    );
    return () => unsub();
  }, [scope]);

  // 2) Subscribe to Sales & Insidea according to strict role scope
  useEffect(() => {
    setLoadError(null);
    const unsubs: Array<() => void> = [];

    if (scope === 'SELF_SELLER') {
      setSalesPalmucci([]);
      setSalesNuova4m([]);
      setInsideaPalmucci([]);
      setInsideaNuova4m([]);

      unsubs.push(
        subscribeSellerOwnBackOfficeSales(
          userProfile.displayName,
          (items) => setOwnSales(items),
          (err) => setLoadError(err.message),
          userProfile.email
        )
      );
      unsubs.push(
        subscribeSellerOwnInsideaPractices(
          userProfile.displayName,
          (items) => setOwnInsidea(items),
          () => {},
          userProfile.email
        )
      );
    } else if (scope === 'BRAND_PALMUCCI' || scope === 'BRAND_NUOVA4M' || scope === 'ALL_GROUP') {
      setOwnSales([]);
      setOwnInsidea([]);

      const companies: BackOfficeSaleCompany[] =
        scope === 'ALL_GROUP'
          ? ['PALMUCCI SPA', 'NUOVA 4M SRL']
          : scope === 'BRAND_PALMUCCI'
            ? ['PALMUCCI SPA']
            : ['NUOVA 4M SRL'];

      if (!companies.includes('PALMUCCI SPA')) {
        setSalesPalmucci([]);
        setInsideaPalmucci([]);
      }
      if (!companies.includes('NUOVA 4M SRL')) {
        setSalesNuova4m([]);
        setInsideaNuova4m([]);
      }

      for (const comp of companies) {
        unsubs.push(
          subscribeBackOfficeSales(
            comp,
            (items) => {
              if (comp === 'PALMUCCI SPA') setSalesPalmucci(items);
              else setSalesNuova4m(items);
            },
            (err) => setLoadError(err.message)
          )
        );
        unsubs.push(
          subscribeBackOfficeInsideaPractices(
            comp,
            (items) => {
              if (comp === 'PALMUCCI SPA') setInsideaPalmucci(items);
              else setInsideaNuova4m(items);
            },
            () => {}
          )
        );
      }
    }

    return () => {
      for (const u of unsubs) u();
    };
  }, [scope, userProfile.displayName, userProfile.email]);

  // 3) Subscribe to Targets according to strict role scope
  useEffect(() => {
    if (scope === 'SELF_SELLER') {
      setGroupTargetsDoc(null);
      const unsub = subscribeSellerOwnFiTargetsYear(
        userProfile.uid,
        selectedYear,
        (docData) => setPrivateTargetsDoc(docData),
        () => setPrivateTargetsDoc(null)
      );
      return () => unsub();
    }
    if (scope === 'ALL_GROUP' || scope === 'BRAND_PALMUCCI' || scope === 'BRAND_NUOVA4M') {
      setPrivateTargetsDoc(null);
      const unsub = subscribeBackOfficeFiGroupTargetsYear(
        selectedYear,
        (docData) => setGroupTargetsDoc(docData),
        () => setGroupTargetsDoc(null)
      );
      return () => unsub();
    }
    return undefined;
  }, [scope, selectedYear, userProfile.uid]);

  // =========================================================================
  // Compute Role-Scoped Analytics
  // =========================================================================

  // Active company slice (locked for Brand Managers, switchable for Owners/Admin)
  const effectiveSlice: GroupViewSlice =
    scope === 'BRAND_PALMUCCI'
      ? 'BRAND_PALMUCCI'
      : scope === 'BRAND_NUOVA4M'
        ? 'BRAND_NUOVA4M'
        : groupSlice;

  // Build role directory for Manager / Owner analytics (with Bendini + Narducci merged into Venditori Salone Pistoia)
  const isPistoiaSelfUser = useMemo(
    () =>
      scope === 'SELF_SELLER' &&
      isPistoiaSaloneMemberName(userProfile.displayName, userProfile.email),
    [scope, userProfile.displayName, userProfile.email]
  );

  const roleSellersForScope: FiRoleSellerDirectoryEntry[] = useMemo(() => {
    if (scope === 'SELF_SELLER') {
      return [
        {
          uid: userProfile.uid,
          memberUids: [userProfile.uid],
          memberNames: isPistoiaSelfUser
            ? ['Bendini Massimiliano', 'Narducci Roberto']
            : [],
          displayName: isPistoiaSelfUser
            ? PISTOIA_SALONE_GROUP_NAME
            : userProfile.displayName,
          email: userProfile.email,
          role: userProfile.role,
          roleLabel: getSellerRoleLabel(userProfile.role),
          sede: userProfile.sede || (isPistoiaSelfUser ? 'Pistoia' : ''),
          isSalesManager: false,
        },
      ];
    }

    const list: FiRoleSellerDirectoryEntry[] = [];
    for (const s of staffDirectory) {
      if (!s.active) continue;
      const isSeller = SELLER_ROLES_SET.has(s.role);
      const isMgr = SALES_MANAGER_ROLES_SET.has(s.role);
      if (!isSeller && !isMgr) continue;

      const team = getBrandTeamFromRole(s.role);
      // For Brand Managers (or when Owner filters to a single Brand slice),
      // pre-list ONLY the sellers belonging to that brand team; any other seller
      // who actually sold a vehicle of that brand still appears automatically from contracts.
      if (effectiveSlice === 'BRAND_PALMUCCI' && team === 'NUOVA_4M') continue;
      if (effectiveSlice === 'BRAND_NUOVA4M' && team === 'PALMUCCI') continue;

      const isMgrNoTargets = isSalesManagerWithoutTargets(s);

      list.push({
        uid: s.uid,
        displayName: (s.displayName || '').trim().replace(/\s+/g, ' '),
        role: s.role,
        roleLabel: getSellerRoleLabel(s.role),
        sede: s.sede || '',
        isSalesManager: isMgrNoTargets,
      });
    }
    return mergeRoleSellersForPistoia(list);
  }, [scope, staffDirectory, effectiveSlice, userProfile, isPistoiaSelfUser]);

  const scopedSales: BackOfficeSaleDoc[] = useMemo(() => {
    if (scope === 'SELF_SELLER') return ownSales;
    if (effectiveSlice === 'BRAND_PALMUCCI') return salesPalmucci;
    if (effectiveSlice === 'BRAND_NUOVA4M') return salesNuova4m;
    return [...salesPalmucci, ...salesNuova4m];
  }, [scope, ownSales, effectiveSlice, salesPalmucci, salesNuova4m]);

  const scopedInsidea: BackOfficeInsideaPracticeDoc[] = useMemo(() => {
    if (scope === 'SELF_SELLER') return ownInsidea;
    if (effectiveSlice === 'BRAND_PALMUCCI') return insideaPalmucci;
    if (effectiveSlice === 'BRAND_NUOVA4M') return insideaNuova4m;
    return [...insideaPalmucci, ...insideaNuova4m];
  }, [scope, ownInsidea, effectiveSlice, insideaPalmucci, insideaNuova4m]);

  const activeMonthPlan: BackOfficeFiMonthPlan = useMemo(() => {
    if (scope === 'SELF_SELLER') {
      const mEntry = privateTargetsDoc?.months.find((m) => m.month === selectedMonth);
      const empty = createEmptyMonthPlan(selectedMonth);
      if (!mEntry) return empty;
      return {
        ...empty,
        note: mEntry.monthNote || '',
        sellerPlans: mEntry.plan ? [mEntry.plan] : [],
      };
    }
    const found = groupTargetsDoc?.months.find((m) => m.month === selectedMonth);
    return found || createEmptyMonthPlan(selectedMonth);
  }, [scope, privateTargetsDoc, groupTargetsDoc, selectedMonth]);

  // For single-brand slices, avoid showing unrelated sellers who only have a saved plan on the other brand
  const filteredMonthPlanForSlice: BackOfficeFiMonthPlan = useMemo(() => {
    if (scope === 'SELF_SELLER' || effectiveSlice === 'ALL_CUMULATIVE') {
      return activeMonthPlan;
    }
    const allowedNames = new Set(
      roleSellersForScope.map((r) => canonicalizeSellerName(r.displayName).toLowerCase())
    );
    const activeSaleNames = new Set(
      scopedSales
        .filter(
          (s) =>
            s.dataContratto &&
            Number(s.dataContratto.slice(0, 4)) === selectedYear &&
            s.dataContratto.slice(5, 7) === selectedMonth
        )
        .map((s) => canonicalizeSellerName(s.venditoreNome).toLowerCase())
    );
    return {
      ...activeMonthPlan,
      sellerPlans: (activeMonthPlan.sellerPlans || []).filter((sp) => {
        const key = canonicalizeSellerName(sp.venditore).toLowerCase();
        return allowedNames.has(key) || activeSaleNames.has(key);
      }),
    };
  }, [
    scope,
    effectiveSlice,
    activeMonthPlan,
    roleSellersForScope,
    scopedSales,
    selectedYear,
    selectedMonth,
  ]);

  const analytics = useMemo(
    () =>
      computeFiCumulativeMonthAnalytics({
        roleSellers: roleSellersForScope,
        allSales: scopedSales,
        allInsidea: scopedInsidea,
        year: selectedYear,
        month: selectedMonth,
        monthPlan: filteredMonthPlanForSlice,
      }),
    [
      roleSellersForScope,
      scopedSales,
      scopedInsidea,
      selectedYear,
      selectedMonth,
      filteredMonthPlanForSlice,
    ]
  );

  // Own seller row (for SELF_SELLER)
  const selfRow: FiSellerCumulativeMonthRow | null = useMemo(() => {
    if (scope !== 'SELF_SELLER') return null;
    if (analytics.rows.length === 0) return null;
    const byUid = analytics.rows.find(
      (r) => r.sellerUid === userProfile.uid || r.memberUids.includes(userProfile.uid)
    );
    return byUid || analytics.rows[0] || null;
  }, [scope, analytics.rows, userProfile.uid]);

  // Filtered & sorted rows for Brand Manager / Owner view
  const visibleRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = analytics.rows.filter((r) => {
      if (teamFilter === 'TEAM_PALMUCCI' && r.brandTeam !== 'PALMUCCI') return false;
      if (teamFilter === 'TEAM_NUOVA4M' && r.brandTeam !== 'NUOVA_4M') return false;
      if (teamFilter === 'MANAGERS' && !r.isSalesManager) return false;
      if (teamFilter === 'BLOCKED' && !(r.reachedStep > 0 && !r.accessUnlocked)) return false;
      if (teamFilter === 'EXEMPT' && !(r.guaranteedStep > 0 || r.exemptKeys)) return false;
      if (q) {
        const hay = `${r.venditore} ${r.memberNames.join(' ')} ${r.roleLabel} ${r.brandLabel} ${r.sede}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sortKey === 'MARGINE_DESC') {
        return b.margineNetto - a.margineNetto || a.venditore.localeCompare(b.venditore, 'it');
      }
      if (sortKey === 'PROVV_DESC') {
        return (
          b.provvigioneMaturataEuro - a.provvigioneMaturataEuro ||
          b.margineNetto - a.margineNetto
        );
      }
      if (sortKey === 'PRATICHE_DESC') {
        return b.praticheFi - a.praticheFi || b.margineNetto - a.margineNetto;
      }
      if (sortKey === 'FPR_DESC') {
        return b.fpr - a.fpr || b.margineNetto - a.margineNetto;
      }
      return a.venditore.localeCompare(b.venditore, 'it');
    });

    return list;
  }, [analytics.rows, teamFilter, searchQuery, sortKey]);

  if (scope === 'NONE') {
    return (
      <div className="max-w-4xl mx-auto py-12">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
          <AlertCircle className="w-8 h-8 text-[#B00014] mx-auto" />
          <h2 className="text-lg font-bold text-[#0B1F42]">Sezione non abilitata per il tuo ruolo</h2>
          <p className="text-sm text-slate-600">
            La dashboard Performance &amp; Obiettivi F&amp;I è riservata a Venditori, Responsabili
            Vendite, Titolari e Direzione.
          </p>
        </div>
      </div>
    );
  }

  // =========================================================================
  // RENDER 1: SELLER PERSONAL VIEW (STRICTLY OWN PERFORMANCE ONLY)
  // =========================================================================
  if (scope === 'SELF_SELLER') {
    const row = selfRow;
    const stepMeta = stepBadgeMeta(row?.reachedStep || 0);
    const hasPublishedTargets = Boolean(privateTargetsDoc && row?.isConfigured);
    const enabledKeys = (row?.accessKeysEvaluation || []).filter((k) => k.enabled);

    return (
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header Bar */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-[#0B1F42] text-white">
                  Performance Personali F&amp;I
                </span>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                  {getSellerRoleLabel(userProfile.role) || 'Venditore'}
                </span>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md bg-blue-50 text-[#0B1F42] border border-blue-200">
                  Cumulativo: Palmucci S.p.A. + Nuova 4M S.r.l.
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight">
                {isPistoiaSelfUser ? PISTOIA_SALONE_GROUP_NAME : userProfile.displayName} — Obiettivi
                &amp; Risultati {analytics.monthLabel}
              </h1>
              <p className="text-xs text-slate-500">
                {isPistoiaSelfUser
                  ? `Conteggio cumulativo Salone Pistoia (${PISTOIA_SALONE_MEMBERS_LABEL} · accesso come ${userProfile.displayName}) su tutto il Gruppo Palmucci S.p.A. + Nuova 4M S.r.l.`
                  : 'Visualizzazione strettamente personale delle tue vendite, pratiche F&I, step in Euro, chiavi di accesso e andamento settimanale su tutto il Gruppo.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
                className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-bold text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    Anno {y}
                  </option>
                ))}
              </select>
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-bold text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
              >
                {FI_MONTH_CODES.map((code) => (
                  <option key={code} value={code}>
                    {FI_MONTH_NAMES_IT[code]} {selectedYear}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => {
                  const selfLabel = isPistoiaSelfUser
                    ? PISTOIA_SALONE_GROUP_NAME
                    : userProfile.displayName;
                  exportFiCumulativeTargetsToExcel(analytics, {
                    scopeLabel: selfLabel,
                    filePrefix: `Report_Personale_FI_${selfLabel.replace(/[^a-zA-Z0-9]+/g, '_')}`,
                    rowsOverride: row ? [row] : [],
                  });
                }}
                className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#0B1F42] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Report Excel
              </button>

              <button
                type="button"
                onClick={() => {
                  const selfLabel = isPistoiaSelfUser
                    ? PISTOIA_SALONE_GROUP_NAME
                    : userProfile.displayName;
                  printFiCumulativeTargetsPdf(
                    analytics,
                    userProfile.displayName || userProfile.email,
                    {
                      scopeLabel: selfLabel,
                      filePrefix: `Report_Personale_FI_${selfLabel.replace(/[^a-zA-Z0-9]+/g, '_')}`,
                      rowsOverride: row ? [row] : [],
                    }
                  );
                }}
                className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#0B1F42] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Report PDF
              </button>
            </div>
          </div>

          {loadError && (
            <div className="mt-4 p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-[#B00014] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{loadError}</span>
            </div>
          )}

          {!hasPublishedTargets && (
            <div className="mt-4 p-3 rounded-lg border border-amber-200 bg-amber-50/70 text-xs text-amber-900 flex items-center gap-2">
              <Target className="w-4 h-4 shrink-0 text-amber-700" />
              <span>
                I dati di vendita e margine qui sotto sono aggiornati in tempo reale. Gli obiettivi
                e le chiavi personalizzate di <strong>{analytics.monthLabel}</strong> appariranno
                non appena pubblicati dall&apos;F&amp;I Manager.
              </span>
            </div>
          )}
        </section>

        {/* Top 4 KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Margine Netto F&amp;I Cumulativo
            </div>
            <div className="mt-1.5 text-2xl font-extrabold text-[#0B1F42] font-mono tabular-nums">
              {formatEuro(row?.margineNetto || 0)}
            </div>
            <div className="mt-1.5 text-[11px] text-slate-600 font-mono tabular-nums">
              Palmucci: {formatEuroInt(row?.marginePalmucci || 0)} · 4M:{' '}
              {formatEuroInt(row?.margineNuova4m || 0)}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
              Media pratica: {formatEuroInt(row?.mediaMarginePratica || 0)}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Pratiche F&amp;I &amp; Vetture
            </div>
            <div className="mt-1.5 text-2xl font-extrabold text-[#0B1F42] font-mono tabular-nums">
              {row?.praticheFi || 0}{' '}
              <span className="text-sm font-bold text-slate-500">
                / {row?.vettureVendute || 0} vett.
              </span>
            </div>
            <div className="mt-1.5 text-[11px] text-slate-600 font-mono tabular-nums">
              Palmucci: {row?.pratichePalmucci || 0} · Nuova 4M: {row?.praticheNuova4m || 0}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
              Contanti: {row?.venditeContanti || 0} · FPR {(row?.fpr || 0).toFixed(1)}%
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Step Raggiunto &amp; Aliquota
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <span
                className={`text-sm font-extrabold px-2.5 py-0.5 rounded-md border ${stepMeta.cls}`}
              >
                {stepMeta.label}
              </span>
              {(row?.appliedProvvigionePct || 0) > 0 && (
                <span className="text-lg font-extrabold text-[#0B1F42] font-mono tabular-nums">
                  {(row?.appliedProvvigionePct || 0).toFixed(2)}%
                </span>
              )}
            </div>
            {row && row.guaranteedStep > 0 && (
              <div className="mt-1.5 text-[11px] font-bold text-amber-800 inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Esonero obiettivi · {row.guaranteedStep}° Step garantito
              </div>
            )}
            {row && row.nextStepNumber !== null && row.nextStepMissingEuro !== null && (
              <div className="mt-2">
                <div className="flex items-center justify-between text-[11px] text-slate-600 font-mono tabular-nums mb-1">
                  <span>Prossimo: {row.nextStepNumber}° Step</span>
                  <span>Mancano {formatEuroInt(row.nextStepMissingEuro)}</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full ${stepMeta.barCls}`}
                    style={{ width: `${Math.min(100, row.progressToNextPct)}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Provvigione Maturata
            </div>
            <div
              className={`mt-1.5 text-2xl font-extrabold font-mono tabular-nums ${
                (row?.provvigioneMaturataEuro || 0) > 0
                  ? 'text-emerald-700'
                  : (row?.provvigioneBloccataEuro || 0) > 0
                    ? 'text-[#B00014]'
                    : 'text-slate-700'
              }`}
            >
              {formatEuro(row?.provvigioneMaturataEuro || 0)}
            </div>
            {row && row.provvigioneBloccataEuro > 0 ? (
              <div className="mt-1.5 text-[11px] font-bold text-[#B00014] flex items-center gap-1">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Bloccata ({formatEuro(row.provvigioneBloccataEuro)}): manca{' '}
                  {row.missingKeyLabels.join(', ')}
                </span>
              </div>
            ) : row && row.exemptKeys ? (
              <div className="mt-1.5 text-[11px] font-bold text-amber-800 inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                Esonero chiavi di accesso attivo
              </div>
            ) : (
              <div className="mt-1.5 text-[11px] text-emerald-700 font-semibold inline-flex items-center gap-1">
                <Unlock className="w-3.5 h-3.5" />
                {enabledKeys.length > 0
                  ? `Chiavi OK (${row?.passedKeysCount || 0}/${enabledKeys.length})`
                  : 'Nessuna chiave bloccante'}
              </div>
            )}
          </div>
        </section>

        {/* 3 Steps Breakdown + 5 Access Keys */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* 3 Steps */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-[#0B1F42] flex items-center gap-2">
                  <Target className="w-4 h-4 text-[#B00014]" />
                  I Tuoi 3 Step Obiettivi ({analytics.monthLabel})
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Soglie in Euro sul Margine Netto cumulativo (Palmucci + Nuova 4M) e % provvigione.
                </p>
              </div>
              {row?.brandLabel && (
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-slate-100 text-[#0B1F42] border border-slate-200">
                  {row.brandLabel}
                </span>
              )}
            </div>

            <div className="space-y-3">
              {(row?.appliedSteps || []).map((st) => {
                const isConfiguredStep = st.sogliaMargineEuro > 0 || st.provvigionePct > 0;
                const marginDiff = (row?.margineNetto || 0) - st.sogliaMargineEuro;
                const isEarned = isConfiguredStep && st.sogliaMargineEuro > 0 && marginDiff >= 0;
                const isGuaranteed = Boolean(row && row.guaranteedStep === st.step);
                const isApplied = row?.reachedStep === st.step;

                return (
                  <div
                    key={st.step}
                    className={`rounded-lg border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isApplied
                        ? 'border-emerald-300 bg-emerald-50/40'
                        : 'border-slate-200 bg-slate-50/40'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-extrabold text-[#0B1F42]">
                          {st.step}° Step
                        </span>
                        {st.provvigionePct > 0 && (
                          <span className="text-xs font-mono font-bold text-[#B00014] tabular-nums">
                            Provv. {st.provvigionePct.toFixed(2)}%
                          </span>
                        )}
                        {isGuaranteed && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                            GARANTITO
                          </span>
                        )}
                      </div>
                      <div className="mt-1 text-xs text-slate-600 font-mono tabular-nums">
                        {st.sogliaMargineEuro > 0 ? (
                          <>
                            Soglia:{' '}
                            <strong className="text-[#0B1F42]">
                              {formatEuroInt(st.sogliaMargineEuro)}
                            </strong>
                            {st.nrFinanziamenti > 0 && st.mediaFinanziamentoEuro > 0 && (
                              <span className="text-slate-500">
                                {' '}
                                ({st.nrFinanziamenti} fin. ×{' '}
                                {formatEuroInt(st.mediaFinanziamentoEuro)})
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-slate-400 font-sans">Non impostato</span>
                        )}
                      </div>
                    </div>

                    <div className="text-left sm:text-right">
                      {!isConfiguredStep ? (
                        <span className="text-[11px] font-semibold text-slate-400">—</span>
                      ) : isEarned ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 font-mono tabular-nums">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          RAGGIUNTO (+{formatEuroInt(marginDiff)})
                        </span>
                      ) : isGuaranteed ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-800">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Step garantito attivo
                        </span>
                      ) : (
                        <span className="text-xs font-bold text-slate-600 font-mono tabular-nums">
                          Mancano {formatEuroInt(Math.abs(marginDiff))}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {(activeMonthPlan.note || row?.personalNote) && (
              <div className="pt-2 border-t border-slate-100 space-y-1 text-xs text-slate-600">
                {activeMonthPlan.note && (
                  <p>
                    <strong className="text-[#0B1F42]">Nota mese:</strong> {activeMonthPlan.note}
                  </p>
                )}
                {row?.personalNote && (
                  <p>
                    <strong className="text-[#0B1F42]">Nota personale:</strong> {row.personalNote}
                  </p>
                )}
              </div>
            )}
          </section>

          {/* 5 Access Keys */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold text-[#0B1F42] flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#B00014]" />
                  Chiavi di Accesso del Mese
                </h2>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Insidea Flexy calcolato sulle vendite in contanti (soglia standard 33,33% = 1 ogni
                  3 contanti).
                </p>
              </div>
              {row && (row.exemptKeys || row.guaranteedStep > 0) && (
                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200">
                  Esonero chiavi
                </span>
              )}
            </div>

            <div className="space-y-2.5">
              {(row?.accessKeysEvaluation || []).map((ev) => {
                const bypassed = Boolean(row && (row.exemptKeys || row.guaranteedStep > 0));
                return (
                  <div
                    key={ev.code}
                    className={`rounded-lg border px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                      !ev.enabled
                        ? 'border-slate-200 bg-slate-50/40'
                        : bypassed || ev.passed
                          ? 'border-emerald-200 bg-emerald-50/40'
                          : 'border-red-200 bg-red-50/40'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-bold text-[#0B1F42] flex items-center gap-2">
                        <span>{ev.label}</span>
                        {ev.detailText && (
                          <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                            ({ev.detailText})
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-600 font-mono tabular-nums mt-0.5">
                        Attuale:{' '}
                        <strong className="text-[#0B1F42]">
                          {formatAccessKeyValue(ev.code, ev.actualValue)}
                        </strong>
                        {ev.enabled && (
                          <span className="text-slate-500">
                            {' '}
                            · Soglia min. &ge; {formatAccessKeyValue(ev.code, ev.sogliaMinima)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0">
                      {!ev.enabled ? (
                        <span className="text-[11px] font-semibold text-slate-400">Non attiva</span>
                      ) : bypassed ? (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900">
                          ESONERO
                        </span>
                      ) : ev.passed ? (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          OK
                        </span>
                      ) : (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-red-100 text-[#B00014] inline-flex items-center gap-1">
                          <Lock className="w-3 h-3" />
                          MANCANTE
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Weekly Breakdown (Sett. 1-5) */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-[#0B1F42] flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-[#0B1F42]" />
              Andamento Settimanale — {analytics.monthLabel}
            </h2>
            <span className="text-[11px] text-slate-500">
              Ripartizione settimanale delle tue vendite e pratiche F&amp;I
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 bg-slate-50">
                  <th className="py-2.5 px-3">Settimana</th>
                  <th className="py-2.5 px-3 text-right">Vetture</th>
                  <th className="py-2.5 px-3 text-right">Contanti</th>
                  <th className="py-2.5 px-3 text-right">Pratiche F&amp;I</th>
                  <th className="py-2.5 px-3 text-right">Margine Netto</th>
                  <th className="py-2.5 px-3 text-right">Insidea Flexy</th>
                  <th className="py-2.5 px-3 text-right">Shield Pack</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {(row?.weeklyBreakdown || analytics.weeklyTotals).map((w) => (
                  <tr key={w.weekIndex} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-semibold text-[#0B1F42]">{w.label}</td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {w.vettureVendute}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {w.venditeContanti}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#0B1F42]">
                      {w.praticheFi}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#0B1F42]">
                      {formatEuro(w.margineNetto)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {w.insideaFlexyCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                      {w.shieldPackCount}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    );
  }

  // =========================================================================
  // RENDER 2: BRAND SALES MANAGER & OWNER / TITOLARE VIEW
  // =========================================================================
  const isOwnerFullView = scope === 'ALL_GROUP';
  const scopeTitle =
    effectiveSlice === 'BRAND_PALMUCCI'
      ? 'Performance & Obiettivi F&I — Brand Palmucci S.p.A.'
      : effectiveSlice === 'BRAND_NUOVA4M'
        ? 'Performance & Obiettivi F&I — Brand Nuova 4M S.r.l.'
        : 'Performance & Obiettivi F&I — Gruppo Completo (Palmucci + Nuova 4M)';

  const scopeSubtitle =
    scope === 'BRAND_PALMUCCI'
      ? 'Vista riservata al Responsabile Vendite Palmucci S.p.A.: include solo le vendite e pratiche F&I dei brand Palmucci S.p.A. (inclusi i Responsabili Vendite attivi nei totali).'
      : scope === 'BRAND_NUOVA4M'
        ? 'Vista riservata al Responsabile Vendite Nuova 4M S.r.l.: include solo le vendite e pratiche F&I dei brand Nuova 4M S.r.l. (inclusi i Responsabili Vendite attivi nei totali).'
        : 'Visione completa Titolari e Direzione su tutto il Gruppo: dati cumulativi Palmucci S.p.A. + Nuova 4M S.r.l., con filtro rapido per singolo brand o team.';

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Executive Header & Controls */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              {effectiveSlice === 'BRAND_PALMUCCI' && (
                <DealershipCompanyLogo companyId="palmucci" size="sm" />
              )}
              {effectiveSlice === 'BRAND_NUOVA4M' && (
                <DealershipCompanyLogo companyId="nuova-4m" size="sm" />
              )}
              <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-md bg-[#0B1F42] text-white">
                {isOwnerFullView
                  ? 'Vista Titolari / Direzione'
                  : effectiveSlice === 'BRAND_PALMUCCI'
                    ? 'Vista Brand Palmucci S.p.A.'
                    : 'Vista Brand Nuova 4M S.r.l.'}
              </span>
              <span className="text-[11px] font-semibold text-slate-500">
                {analytics.monthLabel}
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight">
              {scopeTitle}
            </h1>
            <p className="text-xs text-slate-500 max-w-3xl">{scopeSubtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-bold text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  Anno {y}
                </option>
              ))}
            </select>

            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white text-xs font-bold text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
            >
              {FI_MONTH_CODES.map((code) => (
                <option key={code} value={code}>
                  {FI_MONTH_NAMES_IT[code]} {selectedYear}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                const exportScopeLabel =
                  effectiveSlice === 'BRAND_PALMUCCI'
                    ? 'Brand Palmucci S.p.A.'
                    : effectiveSlice === 'BRAND_NUOVA4M'
                      ? 'Brand Nuova 4M S.r.l.'
                      : 'Cumulativo Gruppo (Palmucci + Nuova 4M)';
                const exportPrefix =
                  effectiveSlice === 'BRAND_PALMUCCI'
                    ? 'Report_Performance_FI_Palmucci'
                    : effectiveSlice === 'BRAND_NUOVA4M'
                      ? 'Report_Performance_FI_Nuova4M'
                      : 'Report_Performance_FI_Gruppo';
                exportFiCumulativeTargetsToExcel(analytics, {
                  scopeLabel: exportScopeLabel,
                  filePrefix: exportPrefix,
                });
              }}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#0B1F42] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Report Excel
            </button>

            <button
              type="button"
              onClick={() => {
                const exportScopeLabel =
                  effectiveSlice === 'BRAND_PALMUCCI'
                    ? 'Brand Palmucci S.p.A.'
                    : effectiveSlice === 'BRAND_NUOVA4M'
                      ? 'Brand Nuova 4M S.r.l.'
                      : 'Cumulativo Gruppo (Palmucci + Nuova 4M)';
                const exportPrefix =
                  effectiveSlice === 'BRAND_PALMUCCI'
                    ? 'Report_Performance_FI_Palmucci'
                    : effectiveSlice === 'BRAND_NUOVA4M'
                      ? 'Report_Performance_FI_Nuova4M'
                      : 'Report_Performance_FI_Gruppo';
                printFiCumulativeTargetsPdf(
                  analytics,
                  userProfile.displayName || userProfile.email,
                  {
                    scopeLabel: exportScopeLabel,
                    filePrefix: exportPrefix,
                  }
                );
              }}
              className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#0B1F42] inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Report PDF
            </button>
          </div>
        </div>

        {/* Owner / Titolare Brand Switcher */}
        {isOwnerFullView && (
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mr-1">
              Perimetro Aziendale:
            </span>
            {(
              [
                { id: 'ALL_CUMULATIVE', label: 'Tutto il Gruppo (Cumulativo)' },
                { id: 'BRAND_PALMUCCI', label: 'Solo Brand Palmucci S.p.A.' },
                { id: 'BRAND_NUOVA4M', label: 'Solo Brand Nuova 4M S.r.l.' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setGroupSlice(tab.id)}
                className={`h-8 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  groupSlice === tab.id
                    ? 'bg-[#0B1F42] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}

        {effectiveSlice !== 'ALL_CUMULATIVE' && (
          <div className="p-3 rounded-lg border border-blue-200 bg-blue-50/50 text-xs text-[#0B1F42]">
            Nota: i venditori possono vendere su entrambe le aziende del Gruppo. In questa vista di
            brand sono conteggiate <strong>esclusivamente le vendite e pratiche F&amp;I</strong>{' '}
            generate su{' '}
            <strong>
              {effectiveSlice === 'BRAND_PALMUCCI' ? 'Palmucci S.p.A.' : 'Nuova 4M S.r.l.'}
            </strong>
            .
          </div>
        )}

        {loadError && (
          <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-[#B00014] flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{loadError}</span>
          </div>
        )}
      </section>

      {/* Top 4 KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Margine Netto F&amp;I
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-[#0B1F42] font-mono tabular-nums">
            {formatEuro(analytics.totals.margineNetto)}
          </div>
          {effectiveSlice === 'ALL_CUMULATIVE' ? (
            <div className="mt-1.5 text-[11px] text-slate-600 font-mono tabular-nums">
              Palmucci: {formatEuroInt(analytics.totals.marginePalmucci)} · 4M:{' '}
              {formatEuroInt(analytics.totals.margineNuova4m)}
            </div>
          ) : (
            <div className="mt-1.5 text-[11px] text-slate-600 font-mono tabular-nums">
              Media pratica: {formatEuroInt(analytics.totals.mediaMarginePratica)}
            </div>
          )}
          <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
            PVR {Math.round(analytics.totals.pvr)} € · I.P.P. {analytics.totals.ipp.toFixed(2)}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Volumi Vendite &amp; F&amp;I
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-[#0B1F42] font-mono tabular-nums">
            {analytics.totals.praticheFi}{' '}
            <span className="text-sm font-bold text-slate-500">
              / {analytics.totals.vettureVendute} vett.
            </span>
          </div>
          <div className="mt-1.5 text-[11px] text-slate-600 font-mono tabular-nums">
            FPR {analytics.totals.fpr.toFixed(1)}% · Contanti: {analytics.totals.venditeContanti}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
            Flexy {analytics.totals.insideaFlexyPctOnCash.toFixed(2)}% (
            {analytics.totals.insideaFlexyCount}/{analytics.totals.venditeContanti}) · Shield{' '}
            {analytics.totals.shieldPackCount}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Squadra &amp; Avanzamento Step
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-[#0B1F42] font-mono tabular-nums">
            {analytics.totals.sellersCount}{' '}
            <span className="text-sm font-bold text-slate-500">venditori</span>
          </div>
          <div className="mt-1.5 text-[11px] text-slate-600 font-mono tabular-nums">
            3°:{analytics.totals.step3Count} · 2°:{analytics.totals.step2Count} · 1°:
            {analytics.totals.step1Count} · 0:{analytics.totals.noStepCount}
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500">
            {analytics.totals.salesManagersCount > 0
              ? `+ ${analytics.totals.salesManagersCount} Resp. Vendite nei totali`
              : 'Nessun Resp. Vendite con vendite nel mese'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Provvigioni Maturate
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-emerald-700 font-mono tabular-nums">
            {formatEuro(analytics.totals.provvigioneMaturataTotale)}
          </div>
          <div className="mt-1.5 text-[11px] font-mono tabular-nums">
            {analytics.totals.provvigioneBloccataTotale > 0 ? (
              <span className="text-[#B00014] font-bold">
                Bloccate da chiavi: {formatEuro(analytics.totals.provvigioneBloccataTotale)} (
                {analytics.totals.blockedByKeysCount})
              </span>
            ) : (
              <span className="text-emerald-700 font-semibold">Nessuna provvigione bloccata</span>
            )}
          </div>
          {analytics.totals.exemptOrGuaranteedCount > 0 && (
            <div className="mt-0.5 text-[11px] font-semibold text-amber-800">
              Esonero / Step garantiti: {analytics.totals.exemptOrGuaranteedCount}
            </div>
          )}
        </div>
      </section>

      {/* Weekly Breakdown (Sett. 1-5) */}
      <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-extrabold text-[#0B1F42] flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#B00014]" />
            Andamento Settimanale — {analytics.monthLabel}
          </h2>
          <span className="text-[11px] text-slate-500">
            Include venditori e responsabili vendite del perimetro attivo
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500 bg-slate-50">
                <th className="py-2 px-3">Settimana</th>
                <th className="py-2 px-3 text-right">Vetture</th>
                <th className="py-2 px-3 text-right">Contanti</th>
                <th className="py-2 px-3 text-right">Pratiche F&amp;I</th>
                <th className="py-2 px-3 text-right">Margine Netto</th>
                <th className="py-2 px-3 text-right">Insidea Flexy</th>
                <th className="py-2 px-3 text-right">Shield Pack</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {analytics.weeklyTotals.map((w) => (
                <tr key={w.weekIndex} className="hover:bg-slate-50/70">
                  <td className="py-2 px-3 font-semibold text-[#0B1F42]">{w.label}</td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">
                    {w.vettureVendute}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">
                    {w.venditeContanti}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-[#0B1F42]">
                    {w.praticheFi}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-[#0B1F42]">
                    {formatEuro(w.margineNetto)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">
                    {w.insideaFlexyCount}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums">
                    {w.shieldPackCount}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Sellers Performance Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-extrabold text-[#0B1F42] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0B1F42]" />
              Dettaglio Performance per Venditore ({visibleRows.length})
            </h2>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Clicca su una riga per espandere l&apos;andamento settimanale e il dettaglio delle 5
              chiavi di accesso.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cerca venditore o brand..."
                className="h-8 pl-8 pr-3 rounded-lg border border-slate-300 text-xs text-[#0B1F42] focus:outline-none focus:border-[#0B1F42] w-48"
              />
            </div>

            <select
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value as TeamFilter)}
              className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
            >
              <option value="ALL">Tutti</option>
              {isOwnerFullView && <option value="TEAM_PALMUCCI">Team Palmucci S.p.A.</option>}
              {isOwnerFullView && <option value="TEAM_NUOVA4M">Team Nuova 4M S.r.l.</option>}
              <option value="MANAGERS">Solo Resp. Vendite</option>
              <option value="BLOCKED">Chiavi Bloccate</option>
              <option value="EXEMPT">Esonero / Step Garantiti</option>
            </select>

            <select
              value={sortKey}
              onChange={(e) => setSortKey(e.target.value as SortKey)}
              className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
            >
              <option value="MARGINE_DESC">Ordina: Margine Netto</option>
              <option value="PROVV_DESC">Ordina: Provvigione</option>
              <option value="PRATICHE_DESC">Ordina: Pratiche F&amp;I</option>
              <option value="FPR_DESC">Ordina: FPR %</option>
              <option value="NAME_ASC">Ordina: Nome A-Z</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-4">Venditore / Team</th>
                <th className="py-2.5 px-3 text-right">F&amp;I / Vett.</th>
                <th className="py-2.5 px-3 text-right">Margine Netto</th>
                <th className="py-2.5 px-3 min-w-[235px]">Obiettivi Dati (3 Step) &amp; Stato</th>
                <th className="py-2.5 px-3 min-w-[240px]">Chiavi di Accesso (Attuale / Soglia)</th>
                <th className="py-2.5 px-4 text-right">Provv. Maturata</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {visibleRows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-slate-500">
                    Nessun venditore trovato con i filtri selezionati per {analytics.monthLabel}.
                  </td>
                </tr>
              ) : (
                visibleRows.map((row) => {
                  const isExpanded = expandedSellerKey === row.sellerKey;
                  const sBadge = stepBadgeMeta(row.reachedStep);
                  const tBadge = brandTeamBadge(row.brandTeam);

                  return (
                    <React.Fragment key={row.sellerKey}>
                      <tr
                        onClick={() =>
                          setExpandedSellerKey(isExpanded ? null : row.sellerKey)
                        }
                        className={`cursor-pointer transition-colors ${
                          isExpanded ? 'bg-blue-50/40' : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-3 px-4 align-top">
                          <div className="flex items-start gap-2">
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                            )}
                            <div>
                              <div className="font-bold text-[#0B1F42] flex flex-wrap items-center gap-1.5">
                                <span>{row.venditore}</span>
                                {row.isSalesManager ? (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-200 text-slate-800">
                                    Resp. Vendite
                                  </span>
                                ) : (
                                  <span
                                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${tBadge.cls}`}
                                  >
                                    {tBadge.label}
                                  </span>
                                )}
                              </div>
                              {row.memberNames.length > 0 && (
                                <div className="text-[10px] font-semibold text-[#B00014] mt-0.5">
                                  {row.memberNames.join(' + ')}
                                </div>
                              )}
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {row.roleLabel || 'Venditore'}
                                {row.brandLabel ? ` · ${row.brandLabel}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap align-top">
                          <div className="font-bold text-[#0B1F42]">
                            {row.praticheFi} F&amp;I / {row.vettureVendute}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {row.venditeContanti} cont. · FPR {row.fpr.toFixed(1)}%
                          </div>
                        </td>

                        <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap align-top">
                          <div className="font-bold text-[#0B1F42]">
                            {formatEuro(row.margineNetto)}
                          </div>
                          {effectiveSlice === 'ALL_CUMULATIVE' ? (
                            <div className="text-[10px] text-slate-500">
                              P: {formatEuroInt(row.marginePalmucci)} · 4M:{' '}
                              {formatEuroInt(row.margineNuova4m)}
                            </div>
                          ) : (
                            <div className="text-[10px] text-slate-500">
                              Media {formatEuroInt(row.mediaMarginePratica)}/fin.
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3 align-top">
                          {row.isSalesManager ? (
                            <span className="text-[11px] font-semibold text-slate-400">
                              Senza obiettivi (incluso nei totali)
                            </span>
                          ) : (
                            <div className="space-y-1.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`text-[11px] font-bold px-2 py-0.5 rounded border ${sBadge.cls}`}
                                >
                                  {sBadge.label}
                                </span>
                                {row.appliedProvvigionePct > 0 && (
                                  <span className="text-[11px] font-mono font-bold text-[#0B1F42] tabular-nums">
                                    {row.appliedProvvigionePct.toFixed(2)}%
                                  </span>
                                )}
                                {row.guaranteedStep > 0 && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-300">
                                    Esonero · {row.guaranteedStep}° Garantito
                                  </span>
                                )}
                              </div>

                              {/* Obiettivi dati: tutti e 3 gli step direttamente visibili su ogni venditore */}
                              {row.appliedSteps.some(
                                (s) => s.sogliaMargineEuro > 0 || s.provvigionePct > 0
                              ) ? (
                                <div className="flex flex-wrap items-center gap-1 text-[10px] font-mono tabular-nums">
                                  {row.appliedSteps.map((s) => {
                                    const stepHit = row.reachedStep >= s.step;
                                    const isCurrent = row.reachedStep === s.step;
                                    return (
                                      <span
                                        key={s.step}
                                        className={`px-1.5 py-0.5 rounded border ${
                                          isCurrent
                                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-extrabold'
                                            : stepHit
                                              ? 'bg-slate-100 border-slate-200 text-slate-700 font-bold'
                                              : 'bg-white border-slate-200 text-slate-600'
                                        }`}
                                      >
                                        {s.step}°:{' '}
                                        {s.sogliaMargineEuro > 0
                                          ? `${formatEuroInt(s.sogliaMargineEuro)}`
                                          : '—'}
                                        {s.provvigionePct > 0
                                          ? ` (${s.provvigionePct.toFixed(1)}%)`
                                          : ''}
                                      </span>
                                    );
                                  })}
                                </div>
                              ) : (
                                <div className="text-[10px] text-slate-400">
                                  Obiettivi step non ancora impostati
                                </div>
                              )}

                              {row.nextStepNumber !== null && row.nextStepMissingEuro !== null && (
                                <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                                  Al {row.nextStepNumber}° Step: mancano{' '}
                                  <strong className="text-[#0B1F42]">
                                    {formatEuroInt(row.nextStepMissingEuro)}
                                  </strong>
                                </div>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-3 align-top">
                          <div className="text-[11px] font-mono tabular-nums text-slate-700">
                            I.P.P. {row.ipp.toFixed(2)} · PVR {Math.round(row.pvr)}€ · Flexy{' '}
                            {row.insideaFlexyPctOnCash.toFixed(1)}% ({row.insideaFlexyCount}/
                            {row.venditeContanti}) · Shd {row.shieldPackCount}
                          </div>
                          {!row.isSalesManager && (
                            <div className="mt-1.5 space-y-1">
                              {row.activeKeysCount > 0 ? (
                                <div className="flex flex-wrap gap-1 text-[10px] font-mono tabular-nums">
                                  {row.accessKeysEvaluation
                                    .filter((k) => k.enabled)
                                    .map((k) => {
                                      const isBypass = row.exemptKeys || row.guaranteedStep > 0;
                                      return (
                                        <span
                                          key={k.code}
                                          className={`px-1.5 py-0.5 rounded border ${
                                            isBypass
                                              ? 'bg-amber-50 text-amber-900 border-amber-200'
                                              : k.passed
                                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                                : 'bg-red-50 text-[#B00014] border-red-200 font-bold'
                                          }`}
                                        >
                                          {k.shortLabel.replace(' %', '').replace(' €', '')}{' '}
                                          {formatAccessKeyValue(k.code, k.actualValue)} / ≥
                                          {formatAccessKeyValue(k.code, k.sogliaMinima)}
                                        </span>
                                      );
                                    })}
                                </div>
                              ) : null}

                              <div className="text-[10px] font-semibold">
                                {row.exemptKeys || row.guaranteedStep > 0 ? (
                                  <span className="text-amber-800">Esonero chiavi attivo</span>
                                ) : row.activeKeysCount === 0 ? (
                                  <span className="text-slate-400">Nessuna chiave assegnata</span>
                                ) : row.accessUnlocked ? (
                                  <span className="text-emerald-700">
                                    Chiavi OK ({row.passedKeysCount}/{row.activeKeysCount})
                                  </span>
                                ) : (
                                  <span className="text-[#B00014]">
                                    Bloccato: manca {row.missingKeyLabels.join(', ')}
                                  </span>
                                )}
                              </div>
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap align-top">
                          {row.isSalesManager ? (
                            <span className="text-slate-400">—</span>
                          ) : row.provvigioneMaturataEuro > 0 ? (
                            <span className="text-emerald-700 font-extrabold text-sm">
                              {formatEuro(row.provvigioneMaturataEuro)}
                            </span>
                          ) : row.provvigioneBloccataEuro > 0 ? (
                            <div>
                              <div className="text-[#B00014] font-bold">{formatEuro(0)}</div>
                              <div className="text-[10px] font-sans text-[#B00014]">
                                Blocc. {formatEuro(row.provvigioneBloccataEuro)}
                              </div>
                            </div>
                          ) : (
                            <span className="text-slate-500">{formatEuro(0)}</span>
                          )}
                        </td>
                      </tr>

                      {/* Expanded Seller Details (Weekly + Keys) */}
                      {isExpanded && (
                        <tr className="bg-slate-50/70">
                          <td colSpan={6} className="px-6 py-4 border-t border-slate-200">
                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                              <div>
                                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#0B1F42]">
                                    Andamento Settimanale — {row.venditore}
                                  </div>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        exportFiCumulativeTargetsToExcel(analytics, {
                                          scopeLabel: row.venditore,
                                          filePrefix: `Scheda_FI_${row.venditore.replace(/[^a-zA-Z0-9]+/g, '_')}`,
                                          rowsOverride: [row],
                                        });
                                      }}
                                      className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[10px] font-bold text-[#0B1F42] inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Download className="w-3 h-3" />
                                      Scheda Excel
                                    </button>
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        printFiCumulativeTargetsPdf(
                                          analytics,
                                          userProfile.displayName || userProfile.email,
                                          {
                                            scopeLabel: row.venditore,
                                            filePrefix: `Scheda_FI_${row.venditore.replace(/[^a-zA-Z0-9]+/g, '_')}`,
                                            rowsOverride: [row],
                                          }
                                        );
                                      }}
                                      className="px-2 py-1 rounded border border-slate-300 bg-white hover:bg-slate-100 text-[10px] font-bold text-[#0B1F42] inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Printer className="w-3 h-3" />
                                      Scheda PDF
                                    </button>
                                  </div>
                                </div>
                                <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                                  <table className="w-full text-[11px]">
                                    <thead>
                                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-500">
                                        <th className="py-1.5 px-2.5 text-left">Sett.</th>
                                        <th className="py-1.5 px-2 text-right">Vett.</th>
                                        <th className="py-1.5 px-2 text-right">Cont.</th>
                                        <th className="py-1.5 px-2 text-right">F&amp;I</th>
                                        <th className="py-1.5 px-2.5 text-right">Margine</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                                      {row.weeklyBreakdown.map((w) => (
                                        <tr key={w.weekIndex}>
                                          <td className="py-1.5 px-2.5 font-sans font-semibold text-slate-700">
                                            {w.label}
                                          </td>
                                          <td className="py-1.5 px-2 text-right">
                                            {w.vettureVendute}
                                          </td>
                                          <td className="py-1.5 px-2 text-right">
                                            {w.venditeContanti}
                                          </td>
                                          <td className="py-1.5 px-2 text-right font-bold text-[#0B1F42]">
                                            {w.praticheFi}
                                          </td>
                                          <td className="py-1.5 px-2.5 text-right font-bold text-[#0B1F42]">
                                            {formatEuro(w.margineNetto)}
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              </div>

                              <div>
                                <div className="text-[11px] font-bold uppercase tracking-wider text-[#0B1F42] mb-2">
                                  {row.isSalesManager
                                    ? 'Profilo Responsabile Vendite'
                                    : 'Step & Chiavi di Accesso'}
                                </div>
                                {row.isSalesManager ? (
                                  <div className="bg-white border border-slate-200 rounded-lg p-3 text-xs text-slate-600">
                                    I Responsabili Vendite non hanno obiettivi individuali né
                                    provvigioni F&amp;I, ma le loro vendite e pratiche rientrano
                                    regolarmente nei totali di brand e di Gruppo.
                                  </div>
                                ) : (
                                  <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2 text-[11px]">
                                    <div className="flex flex-wrap gap-2">
                                      {row.appliedSteps.map((s) => (
                                        <span
                                          key={s.step}
                                          className="px-2 py-1 rounded bg-slate-50 border border-slate-200 font-mono tabular-nums"
                                        >
                                          <strong>{s.step}°:</strong>{' '}
                                          {s.sogliaMargineEuro > 0
                                            ? `${formatEuroInt(s.sogliaMargineEuro)} (${s.provvigionePct.toFixed(1)}%)`
                                            : '—'}
                                        </span>
                                      ))}
                                    </div>
                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                      {row.accessKeysEvaluation
                                        .filter((k) => k.enabled)
                                        .map((k) => (
                                          <span
                                            key={k.code}
                                            className={`px-2 py-0.5 rounded border font-mono tabular-nums ${
                                              row.exemptKeys || row.guaranteedStep > 0 || k.passed
                                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                                : 'bg-red-50 text-[#B00014] border-red-200'
                                            }`}
                                          >
                                            {k.shortLabel}:{' '}
                                            {formatAccessKeyValue(k.code, k.actualValue)} /{' '}
                                            {formatAccessKeyValue(k.code, k.sogliaMinima)}
                                          </span>
                                        ))}
                                      {row.activeKeysCount === 0 && (
                                        <span className="text-slate-400">
                                          Nessuna chiave di accesso attiva per questo mese.
                                        </span>
                                      )}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>

            {/* Totals Footer */}
            {analytics.rows.length > 0 && (
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-xs text-[#0B1F42]">
                  <td className="py-3 px-4">
                    <div>
                      {effectiveSlice === 'BRAND_PALMUCCI'
                        ? 'TOTALE BRAND PALMUCCI S.P.A.'
                        : effectiveSlice === 'BRAND_NUOVA4M'
                          ? 'TOTALE BRAND NUOVA 4M S.R.L.'
                          : 'TOTALE GRUPPO (PALMUCCI + NUOVA 4M)'}
                    </div>
                    {analytics.totals.salesManagersCount > 0 && (
                      <div className="text-[10px] font-normal text-slate-600">
                        Include {analytics.totals.salesManagersCount} Resp. Vendite
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    <div>
                      {analytics.totals.praticheFi} F&amp;I / {analytics.totals.vettureVendute}
                    </div>
                    <div className="text-[10px] font-normal text-slate-600">
                      {analytics.totals.venditeContanti} cont. · FPR {analytics.totals.fpr.toFixed(1)}%
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    <div>{formatEuro(analytics.totals.margineNetto)}</div>
                    <div className="text-[10px] font-normal text-slate-600">
                      Media {formatEuroInt(analytics.totals.mediaMarginePratica)}/fin.
                    </div>
                  </td>
                  <td className="py-3 px-3 font-mono text-[11px] tabular-nums">
                    3°:{analytics.totals.step3Count} · 2°:{analytics.totals.step2Count} · 1°:
                    {analytics.totals.step1Count}
                  </td>
                  <td className="py-3 px-3 font-mono text-[11px] tabular-nums text-slate-700">
                    I.P.P. {analytics.totals.ipp.toFixed(2)} · PVR {Math.round(analytics.totals.pvr)}€
                    · Flexy {analytics.totals.insideaFlexyPctOnCash.toFixed(1)}% · Shd{' '}
                    {analytics.totals.shieldPackCount}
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
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>
    </div>
  );
};
