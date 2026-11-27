import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signOut, type User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpRight,
  FileSpreadsheet,
  Lock,
  Menu,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { AuthScreen } from './components/AuthScreen';
import {
  BrandLogo,
  FinanziariaLogo,
  PalmucciLogo,
  UsedTierLogo,
  type FinanziariaKey,
} from './components/BrandLogos';
import { DepartmentSelector } from './components/DepartmentSelector';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FinancingWorkspace } from './components/FinancingWorkspace';
import { InsuranceLegend } from './components/InsuranceLegend';
import { PortalFooter } from './components/PortalFooter';
import { UsedFinancingWorkspace } from './components/UsedFinancingWorkspace';
import {
  DEALERSHIP_ID,
  DEFAULT_SETTINGS,
  USED_BRAND_IDS,
  USED_PARTNER_URLS,
  USED_TIER_META,
  USED_TIER_ORDER,
  isUsedBrandId,
} from './constants/packages';
import { auth } from './firebase';
import {
  checkIsAdmin,
  seedFiatNovember2026,
  subscribeBrands,
  subscribeBrandTables,
  subscribeDealershipSettings,
  syncUserProfile,
  upsertBrand,
} from './services/firestoreService';
import { getBuiltinFiatBundle, getBuiltinUsedBundle } from './services/localStore';
import { classifyUsedVehicleAge } from './utils/usedVehicleAge';
import type {
  BrandDoc,
  DealershipSettingsDoc,
  DepartmentMode,
  FinancingTableDoc,
  FormulaCode,
  UsedAgeTier,
} from './types';

type ActiveView = 'workspace' | 'packages' | 'quotatori' | 'admin';

function PortalShell() {
  // Top-level department switcher: null -> shows startup gateway (Nuovi e Km Zero vs Veicoli d'Occasione)
  const [department, setDepartment] = useState<DepartmentMode | null>(null);

  // F&I Manager Authentication state (required ONLY to enter Aggiorna Excel)
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [isManager, setIsManager] = useState(false);
  const [verifySent, setVerifySent] = useState(false);

  // Public real-time Cloud Firestore data (zero login required to read)
  const [cloudBrands, setCloudBrands] = useState<BrandDoc[]>([]);
  const [cloudLoaded, setCloudLoaded] = useState(false);
  const [cloudTables, setCloudTables] = useState<Partial<Record<FormulaCode, FinancingTableDoc>>>(
    {}
  );
  const [cloudUsedStandardTables, setCloudUsedStandardTables] = useState<
    Partial<Record<FormulaCode, FinancingTableDoc>>
  >({});
  const [cloudUsedPromoTables, setCloudUsedPromoTables] = useState<
    Partial<Record<FormulaCode, FinancingTableDoc>>
  >({});
  const [settings, setSettings] = useState<DealershipSettingsDoc>(DEFAULT_SETTINGS);
  const [loadingCloudTables, setLoadingCloudTables] = useState(false);
  const [loadingUsedTables, setLoadingUsedTables] = useState(false);

  // Navigation & UI state
  const [selectedBrandId, setSelectedBrandId] = useState<string>('fiat');
  const [selectedUsedTier, setSelectedUsedTier] = useState<UsedAgeTier>('EVOLUTION');
  const [usedPlate, setUsedPlate] = useState<string>('');
  const [usedRegDate, setUsedRegDate] = useState<string>('');
  const usedClassification = useMemo(() => classifyUsedVehicleAge(usedRegDate), [usedRegDate]);
  const [activeView, setActiveView] = useState<ActiveView>('workspace');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [seedingFiat, setSeedingFiat] = useState(false);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const autoSeedAttemptedRef = useRef(false);
  const fawAutoEnsureRef = useRef(false);

  const builtinFiat = useMemo(() => getBuiltinFiatBundle(), []);
  const builtinUsed = useMemo(() => getBuiltinUsedBundle(), []);
  const builtinFaw = useMemo<BrandDoc>(
    () => ({
      id: 'faw',
      name: 'FAW',
      accentColor: '#1E293B',
      periodLabel: 'Listino Attivo',
      dealershipId: DEALERSHIP_ID,
      sortOrder: 95,
      active: true,
      rowCounts: { L: 0, V: 0, D: 0, E: 0 },
      updatedBy: 'builtin',
    }),
    []
  );

  // 1. Firebase Auth listener (unlocks Area F&I Manager for Excel uploads)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setEmailVerified(Boolean(firebaseUser?.emailVerified));
      if (!firebaseUser) {
        setIsManager(false);
        return;
      }

      try {
        if (firebaseUser.emailVerified) {
          await firebaseUser.getIdToken(true);
        }
        const adminFlag = await checkIsAdmin(firebaseUser);
        setIsManager(adminFlag);
        if (firebaseUser.emailVerified) {
          await syncUserProfile(firebaseUser, adminFlag);
        }
      } catch (err) {
        console.error(err);
      }
    });
    return () => unsub();
  }, []);

  // 2. Public real-time Firestore subscription (immediately active for all salespeople)
  useEffect(() => {
    const unsubBrands = subscribeBrands(
      (items) => {
        setCloudBrands(items);
        setCloudLoaded(true);
      },
      () => {
        setCloudLoaded(true);
      }
    );

    const unsubSettings = subscribeDealershipSettings((docData) => {
      setSettings(docData);
    });

    return () => {
      unsubBrands();
      unsubSettings();
    };
  }, []);

  // 3. Auto-seed FIAT November 2026 to Firestore when F&I Manager signs in and DB is empty
  useEffect(() => {
    if (isManager && cloudLoaded && cloudBrands.length === 0 && !autoSeedAttemptedRef.current) {
      autoSeedAttemptedRef.current = true;
      setSeedingFiat(true);
      seedFiatNovember2026()
        .catch((err) => setRuntimeError(err instanceof Error ? err.message : String(err)))
        .finally(() => setSeedingFiat(false));
    }
  }, [isManager, cloudLoaded, cloudBrands.length]);

  // 3b. Automatically ensure FAW brand document exists in Firestore when F&I Manager signs in
  useEffect(() => {
    if (
      isManager &&
      cloudLoaded &&
      !fawAutoEnsureRef.current &&
      !cloudBrands.some((b) => b.id === 'faw' || b.name.toUpperCase() === 'FAW')
    ) {
      fawAutoEnsureRef.current = true;
      upsertBrand({
        id: 'faw',
        name: 'FAW',
        accentColor: '#1E293B',
        periodLabel: 'Listino Attivo',
        sortOrder: Math.max(cloudBrands.length, 10),
        active: true,
      }).catch(() => {
        // Non-blocking: FAW still displays via builtin fallback until saved
      });
    }
  }, [isManager, cloudLoaded, cloudBrands]);

  // New / Km Zero brands (exclude internal usato-standard & usato-promo documents)
  const newBrands = useMemo<BrandDoc[]>(() => {
    const cloudNew = cloudBrands.filter((b) => !isUsedBrandId(b.id));
    const base = cloudNew.length > 0 ? [...cloudNew] : [builtinFiat.brand];
    const hasFaw = base.some((b) => b.id === 'faw' || b.name.toUpperCase() === 'FAW');
    if (!hasFaw) {
      base.push(builtinFaw);
    }
    return base;
  }, [cloudBrands, builtinFiat, builtinFaw]);

  // Used Cars brand docs (preferring Firestore docs when updated, falling back to built-in November 2026)
  const usedStandardBrand = useMemo<BrandDoc>(() => {
    return (
      cloudBrands.find((b) => b.id === USED_BRAND_IDS.STANDARD) ?? builtinUsed.standard.brand
    );
  }, [cloudBrands, builtinUsed]);

  const usedPromoBrand = useMemo<BrandDoc>(() => {
    return cloudBrands.find((b) => b.id === USED_BRAND_IDS.PROMO) ?? builtinUsed.promo.brand;
  }, [cloudBrands, builtinUsed]);

  // Full list for AdminPanel (all New brands + both Used Cars lists)
  const adminBrands = useMemo<BrandDoc[]>(() => {
    return [...newBrands, usedStandardBrand, usedPromoBrand];
  }, [newBrands, usedStandardBrand, usedPromoBrand]);

  useEffect(() => {
    if (
      activeView !== 'admin' &&
      newBrands.length > 0 &&
      !newBrands.some((b) => b.id === selectedBrandId)
    ) {
      setSelectedBrandId(newBrands[0].id);
    }
  }, [newBrands, selectedBrandId, activeView]);

  const selectedExistsInCloud = useMemo(
    () => cloudBrands.some((b) => b.id === selectedBrandId),
    [cloudBrands, selectedBrandId]
  );

  // 4. Public real-time tables subscription for the active New brand (or selected admin brand)
  useEffect(() => {
    if (!selectedBrandId || !selectedExistsInCloud) {
      setCloudTables({});
      setLoadingCloudTables(false);
      return;
    }

    setLoadingCloudTables(true);
    const unsub = subscribeBrandTables(
      selectedBrandId,
      (tablesMap) => {
        setCloudTables(tablesMap);
        setLoadingCloudTables(false);
      },
      () => {
        setLoadingCloudTables(false);
      }
    );

    return () => unsub();
  }, [selectedBrandId, selectedExistsInCloud]);

  // 5. Real-time tables subscription for Used Cars (Standard + Promo)
  const usedStandardInCloud = useMemo(
    () => cloudBrands.some((b) => b.id === USED_BRAND_IDS.STANDARD),
    [cloudBrands]
  );
  const usedPromoInCloud = useMemo(
    () => cloudBrands.some((b) => b.id === USED_BRAND_IDS.PROMO),
    [cloudBrands]
  );

  useEffect(() => {
    if (department !== 'used') return;
    if (!usedStandardInCloud && !usedPromoInCloud) {
      setCloudUsedStandardTables({});
      setCloudUsedPromoTables({});
      setLoadingUsedTables(false);
      return;
    }

    setLoadingUsedTables(true);
    const unsubs: Array<() => void> = [];

    if (usedStandardInCloud) {
      unsubs.push(
        subscribeBrandTables(
          USED_BRAND_IDS.STANDARD,
          (tablesMap) => {
            setCloudUsedStandardTables(tablesMap);
            setLoadingUsedTables(false);
          },
          () => setLoadingUsedTables(false)
        )
      );
    } else {
      setCloudUsedStandardTables({});
    }

    if (usedPromoInCloud) {
      unsubs.push(
        subscribeBrandTables(
          USED_BRAND_IDS.PROMO,
          (tablesMap) => {
            setCloudUsedPromoTables(tablesMap);
            setLoadingUsedTables(false);
          },
          () => setLoadingUsedTables(false)
        )
      );
    } else {
      setCloudUsedPromoTables({});
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [department, usedStandardInCloud, usedPromoInCloud]);

  const brandTables = useMemo<Partial<Record<FormulaCode, FinancingTableDoc>>>(() => {
    if (selectedExistsInCloud) return cloudTables;
    if (selectedBrandId === 'fiat') return builtinFiat.tables;
    if (selectedBrandId === USED_BRAND_IDS.STANDARD) return builtinUsed.standard.tables;
    if (selectedBrandId === USED_BRAND_IDS.PROMO) return builtinUsed.promo.tables;
    return {};
  }, [selectedExistsInCloud, cloudTables, selectedBrandId, builtinFiat, builtinUsed]);

  const effectiveUsedStandardTables = useMemo<Partial<Record<FormulaCode, FinancingTableDoc>>>(
    () =>
      Object.keys(cloudUsedStandardTables).length > 0
        ? cloudUsedStandardTables
        : builtinUsed.standard.tables,
    [cloudUsedStandardTables, builtinUsed]
  );

  const effectiveUsedPromoTables = useMemo<Partial<Record<FormulaCode, FinancingTableDoc>>>(
    () =>
      Object.keys(cloudUsedPromoTables).length > 0
        ? cloudUsedPromoTables
        : builtinUsed.promo.tables,
    [cloudUsedPromoTables, builtinUsed]
  );

  const handleResendVerification = async () => {
    if (!user) return;
    try {
      await sendEmailVerification(user);
      setVerifySent(true);
    } catch {
      // Ignore rate limit
    }
  };

  const handleReloadUserVerification = async () => {
    const activeUser = auth.currentUser;
    if (!activeUser) return;
    await activeUser.reload();
    const refreshed = auth.currentUser;
    if (refreshed?.emailVerified) {
      await refreshed.getIdToken(true);
      setEmailVerified(true);
      setUser(refreshed);
      const adminFlag = await checkIsAdmin(refreshed);
      setIsManager(adminFlag);
      await syncUserProfile(refreshed, adminFlag);
    }
  };

  // Startup Department Selector Gateway
  if (department === null && activeView !== 'admin') {
    return (
      <DepartmentSelector
        onSelectDepartment={(mode) => {
          setDepartment(mode);
          setActiveView('workspace');
        }}
        onOpenAdmin={() => {
          setDepartment('new');
          setActiveView('admin');
        }}
        isManagerAuthenticated={isManager}
      />
    );
  }

  const effectiveDepartment: DepartmentMode = department ?? 'new';
  const activeBrand = newBrands.find((b) => b.id === selectedBrandId) ?? newBrands[0] ?? null;

  // Quotatori Rapidi — Financial Partners with Official Corporate Logos
  const basePartners: Array<{ key: FinanziariaKey; label: string; url: string }> = [
    { key: 'stellantis', label: 'Stellantis Financial Services', url: settings.stellantisUrl },
    { key: 'deutsche-bank', label: 'Deutsche Bank (db easy)', url: settings.deutscheBankUrl },
    {
      key: 'avvera',
      label: 'Avvera (Gruppo Credem)',
      url: settings.avveraUrl || DEFAULT_SETTINGS.avveraUrl || '',
    },
    {
      key: 'findomestic',
      label: 'Findomestic (Gruppo BNP Paribas)',
      url: USED_PARTNER_URLS.findomestic,
    },
    { key: 'insidea', label: 'Insidea Preventivatore', url: settings.insideaUrl },
  ];

  const usedExtraPartners: Array<{ key: FinanziariaKey; label: string; url: string }> = [
    { key: 'agos', label: 'Agos Web Dealer', url: USED_PARTNER_URLS.agos },
    { key: 'compass', label: 'Compass Dealer Portal', url: USED_PARTNER_URLS.compass },
  ];

  const quotatoriPartners = (
    effectiveDepartment === 'used' ? [...basePartners, ...usedExtraPartners] : basePartners
  ).filter((item) => Boolean(item.url));

  const handleSwitchDepartment = (nextMode: DepartmentMode) => {
    setDepartment(nextMode);
    if (activeView === 'admin') {
      setActiveView('workspace');
    }
    setMobileSidebarOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Prominent Official Dott. M. Palmucci S.p.A. Corporate Emblem Plate */}
      <div className="bg-[#0B1F42] px-4 py-5 border-b border-slate-800">
        <PalmucciLogo variant="dark" />
        <div className="mt-3 pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-300">
          <span className="font-semibold">
            {effectiveDepartment === 'used'
              ? 'Portale Finanziamenti · Usato'
              : 'Portale Finanziamenti'}
          </span>
          <span className="font-mono text-[10px] text-slate-400">PRATO · PT · FI</span>
        </div>
      </div>

      {/* Department-specific Sidebar List */}
      {effectiveDepartment === 'used' ? (
        <div className="p-4 flex-1 overflow-y-auto flex flex-col justify-between gap-6">
          <div>
            <div className="flex items-center justify-between mb-3 px-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Fasce Anzianità Usato
              </span>
              {(usedPlate || usedRegDate) && (
                <button
                  type="button"
                  onClick={() => {
                    setUsedPlate('');
                    setUsedRegDate('');
                  }}
                  title="Sblocca e inserisci un nuovo veicolo"
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-[#B00014] hover:underline cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  Sblocca
                </button>
              )}
            </div>

            {(() => {
              const isPlateValid = usedPlate.replace(/\s+/g, '').length >= 5;
              const isUsedIdentified = Boolean(isPlateValid && usedClassification);

              return (
                <>
                  {isUsedIdentified && usedClassification ? (
                    <div className="mb-3 px-3 py-2 rounded-lg bg-slate-100 border border-slate-300 text-[11px] text-slate-700 flex items-center gap-2">
                      <Lock className="w-3.5 h-3.5 text-[#B00014] shrink-0" />
                      <span>
                        Veicolo bloccato su <strong>{usedClassification.tier}</strong>
                      </span>
                    </div>
                  ) : (
                    <div className="mb-3 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-950 flex items-start gap-2">
                      <Lock className="w-3.5 h-3.5 text-[#B00014] shrink-0 mt-0.5" />
                      <span>
                        Inserisci <strong>targa</strong> e <strong>data immatricolazione</strong>{' '}
                        per sbloccare il listino.
                      </span>
                    </div>
                  )}

                  <div className="space-y-2.5">
                    {USED_TIER_ORDER.map((tier) => {
                      const meta = USED_TIER_META[tier];
                      const activeLockedTier = usedClassification?.tier ?? selectedUsedTier;
                      const isLockedOut =
                        !isUsedIdentified ||
                        Boolean(usedClassification && usedClassification.tier !== tier);
                      const isSelected =
                        isUsedIdentified &&
                        activeLockedTier === tier &&
                        activeView === 'workspace';
                      return (
                        <button
                          key={tier}
                          type="button"
                          disabled={isLockedOut}
                          onClick={() => {
                            if (isLockedOut) return;
                            setSelectedUsedTier(tier);
                            setActiveView('workspace');
                            setMobileSidebarOpen(false);
                          }}
                          title={
                            !isUsedIdentified
                              ? 'Inserisci targa e data di immatricolazione per sbloccare'
                              : isLockedOut
                                ? `Non selezionabile: la vettura rientra obbligatoriamente in ${usedClassification?.tier}`
                                : meta.ruleLong
                          }
                          className={`w-full text-left p-3 rounded-xl border transition-all duration-150 flex items-center gap-3 ${
                            isLockedOut
                              ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed opacity-65'
                              : isSelected
                                ? 'bg-slate-200/85 border-slate-400 ring-1 ring-slate-400/60 text-[#0B1F42] shadow-xs cursor-pointer'
                                : 'bg-white border-slate-200/90 text-slate-700 hover:border-slate-300 hover:bg-slate-50 cursor-pointer'
                          }`}
                        >
                          <UsedTierLogo tier={tier} size="sm" />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className={`font-display font-bold text-xs truncate ${
                                  isLockedOut ? 'text-slate-400' : 'text-[#0B1F42]'
                                }`}
                              >
                                {meta.label}
                              </span>
                              {isLockedOut ? (
                                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              ) : (
                                <Lock className="w-3.5 h-3.5 text-[#B00014] shrink-0" />
                              )}
                            </div>
                            <div
                              className={`text-[11px] font-medium truncate mt-0.5 ${
                                isLockedOut
                                  ? 'text-slate-400'
                                  : isSelected
                                    ? 'text-slate-700'
                                    : 'text-slate-500'
                              }`}
                            >
                              {!isUsedIdentified
                                ? 'Richiede targa e data imm.'
                                : isLockedOut
                                  ? 'Bloccata da immatricolazione'
                                  : meta.ruleShort}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              );
            })()}
          </div>

          <div className="pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={() => handleSwitchDepartment('new')}
              className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-[#0B1F42] transition-colors cursor-pointer"
            >
              <span>Passa a Nuovi e Km Zero</span>
              <ArrowLeftRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            </button>
          </div>
        </div>
      ) : (
        <div className="p-4 flex-1 overflow-y-auto flex flex-col justify-between gap-6">
          <div>
            <div className="flex items-center justify-between mb-3 px-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Marchi Concessionaria
              </span>
              <button
                type="button"
                onClick={() => {
                  setActiveView('admin');
                  setMobileSidebarOpen(false);
                }}
                title="Area Riservata · Gestisci marchi ed Excel"
                className="p-1 text-slate-400 hover:text-[#0B1F42] rounded cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-2">
              {newBrands.map((b) => {
                const isSelected = b.id === selectedBrandId && activeView === 'workspace';

                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setSelectedBrandId(b.id);
                      setActiveView('workspace');
                      setMobileSidebarOpen(false);
                    }}
                    className={`w-full text-left p-2.5 rounded-xl border transition-all duration-150 cursor-pointer flex items-center gap-3 ${
                      isSelected
                        ? 'bg-slate-200/85 border-slate-400 ring-1 ring-slate-400/60 text-[#0B1F42] shadow-xs'
                        : 'bg-white border-slate-200/90 text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <BrandLogo
                      brandId={b.id}
                      brandName={b.name}
                      accentColor={b.accentColor}
                      size="sm"
                      inverted={false}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-display font-bold text-xs truncate text-[#0B1F42]">
                        {b.name}
                      </div>
                      <div
                        className={`text-[11px] font-medium truncate mt-0.5 ${
                          isSelected ? 'text-slate-600' : 'text-slate-500'
                        }`}
                      >
                        {b.periodLabel}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={() => handleSwitchDepartment('used')}
              className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-[#F8FAFC] hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-[#0B1F42] transition-colors cursor-pointer"
            >
              <span>Passa a Veicoli d&apos;Occasione</span>
              <ArrowLeftRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            </button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F3F5F9] flex flex-col">
      {/* Top Bar — Strict 3-Zone Executive Contract */}
      <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200/90 shadow-[0_1px_2px_rgba(11,31,66,0.04)]">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-6">
          {/* Zone 1: Brand Mark + Compact Department Switch */}
          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen((v) => !v)}
              aria-label="Apri menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-[#0B1F42] rounded-lg cursor-pointer"
            >
              {mobileSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setDepartment(null);
                setActiveView('workspace');
              }}
              title="Torna alla scelta reparto"
              className="cursor-pointer whitespace-nowrap shrink-0"
            >
              <PalmucciLogo variant="compact" />
            </button>

            {/* Quick Department Switcher */}
            <div className="hidden sm:flex items-center p-1 bg-slate-100 border border-slate-200/90 rounded-lg">
              <button
                type="button"
                onClick={() => handleSwitchDepartment('new')}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  effectiveDepartment === 'new'
                    ? 'bg-white text-[#0B1F42] shadow-xs'
                    : 'text-slate-600 hover:text-[#0B1F42]'
                }`}
              >
                Nuovi e Km 0
              </button>
              <button
                type="button"
                onClick={() => handleSwitchDepartment('used')}
                className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  effectiveDepartment === 'used'
                    ? 'bg-white text-[#0B1F42] shadow-xs'
                    : 'text-slate-600 hover:text-[#0B1F42]'
                }`}
              >
                Occasione
              </button>
            </div>
          </div>

          {/* Zone 2: Clean single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-semibold text-slate-600">
            <button
              type="button"
              onClick={() => setActiveView('workspace')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b-2 ${
                activeView === 'workspace'
                  ? 'text-[#0B1F42] border-[#B00014]'
                  : 'border-transparent hover:text-[#0B1F42]'
              }`}
            >
              {effectiveDepartment === 'used' ? 'Listini Usato' : 'Listini Brand'}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('packages')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b-2 ${
                activeView === 'packages'
                  ? 'text-[#0B1F42] border-[#B00014]'
                  : 'border-transparent hover:text-[#0B1F42]'
              }`}
            >
              Pacchetti Assicurativi
            </button>
            <button
              type="button"
              onClick={() => setActiveView('quotatori')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b-2 ${
                activeView === 'quotatori'
                  ? 'text-[#0B1F42] border-[#B00014]'
                  : 'border-transparent hover:text-[#0B1F42]'
              }`}
            >
              Quotatori Rapidi
            </button>
          </nav>

          {/* Zone 3: 1 Primary Action (Protected F&I Manager Excel Area) */}
          <div className="shrink-0">
            {activeView === 'admin' ? (
              <button
                type="button"
                onClick={() => setActiveView('workspace')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0B1F42] bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Torna ai Listini
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveView('admin')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1F42] hover:bg-[#132E5E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isManager ? (
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-slate-300" />
                )}
                Aggiorna Excel
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Email verification banner (only when manager signs in via unverified email/password) */}
      {user && !emailVerified && activeView === 'admin' && (
        <div className="no-print bg-amber-50 border-b border-amber-200 px-6 py-2.5">
          <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Email <strong>{user.email}</strong> non ancora verificata. Conferma il link ricevuto
                via email per sbloccare l’Area F&amp;I Manager.
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleResendVerification}
                className="font-semibold underline cursor-pointer"
              >
                {verifySent ? 'Email inviata' : 'Invia di nuovo link'}
              </button>
              <button
                type="button"
                onClick={handleReloadUserVerification}
                className="px-2.5 py-1 bg-amber-900 text-white rounded font-semibold cursor-pointer"
              >
                Ho verificato
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Workspace Shell */}
      <div className="flex-1 max-w-[1920px] w-full mx-auto flex relative">
        {/* Desktop Sidebar */}
        <aside className="no-print hidden lg:block w-60 shrink-0 bg-white border-r border-slate-200/90">
          <div className="sticky top-16 h-[calc(100vh-4rem)]">{renderSidebarContent()}</div>
        </aside>

        {/* Mobile Drawer Sidebar */}
        {mobileSidebarOpen && (
          <div className="no-print fixed inset-0 z-40 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-900/45"
              onClick={() => setMobileSidebarOpen(false)}
            />
            <aside className="relative w-72 max-w-[85vw] bg-white h-full border-r border-slate-200 z-10">
              {renderSidebarContent()}
            </aside>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 min-w-0 p-3 sm:p-4 lg:p-5 print-full-width">
          {runtimeError && (
            <div className="no-print mb-5 p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
              <span className="break-words">{runtimeError}</span>
            </div>
          )}

          {/* Mobile Department Switcher */}
          <div className="no-print sm:hidden grid grid-cols-2 gap-1 p-1 bg-slate-200/75 rounded-lg mb-3">
            <button
              type="button"
              onClick={() => handleSwitchDepartment('new')}
              className={`py-2 text-xs font-bold rounded-md cursor-pointer ${
                effectiveDepartment === 'new'
                  ? 'bg-white text-[#0B1F42] shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              Nuovi e Km Zero
            </button>
            <button
              type="button"
              onClick={() => handleSwitchDepartment('used')}
              className={`py-2 text-xs font-bold rounded-md cursor-pointer ${
                effectiveDepartment === 'used'
                  ? 'bg-white text-[#0B1F42] shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              Veicoli d&apos;Occasione
            </button>
          </div>

          {/* Mobile View Switcher */}
          <div className="no-print md:hidden grid grid-cols-4 gap-1 p-1 bg-slate-200/75 rounded-lg mb-5">
            <button
              type="button"
              onClick={() => setActiveView('workspace')}
              className={`py-2 text-[11px] font-semibold rounded-md cursor-pointer ${
                activeView === 'workspace' ? 'bg-white text-[#0B1F42] shadow-xs' : 'text-slate-600'
              }`}
            >
              Listini
            </button>
            <button
              type="button"
              onClick={() => setActiveView('packages')}
              className={`py-2 text-[11px] font-semibold rounded-md cursor-pointer ${
                activeView === 'packages' ? 'bg-white text-[#0B1F42] shadow-xs' : 'text-slate-600'
              }`}
            >
              Pacchetti
            </button>
            <button
              type="button"
              onClick={() => setActiveView('quotatori')}
              className={`py-2 text-[11px] font-semibold rounded-md cursor-pointer ${
                activeView === 'quotatori' ? 'bg-white text-[#0B1F42] shadow-xs' : 'text-slate-600'
              }`}
            >
              Quotatori
            </button>
            <button
              type="button"
              onClick={() => setActiveView('admin')}
              className={`py-2 text-[11px] font-semibold rounded-md cursor-pointer inline-flex items-center justify-center gap-1 ${
                activeView === 'admin' ? 'bg-white text-[#0B1F42] shadow-xs' : 'text-slate-600'
              }`}
            >
              <Lock className="w-3 h-3" />
              Excel
            </button>
          </div>

          {activeView === 'admin' ? (
            isManager ? (
              <AdminPanel
                brands={adminBrands}
                initialBrandId={selectedBrandId}
                currentBrandTables={brandTables}
                settings={settings}
                currentUserEmail={user?.email || ''}
                onManagerSignOut={() => {
                  void signOut(auth);
                  setActiveView('workspace');
                }}
                onSelectBrand={setSelectedBrandId}
                onDoneNavigateToWorkspace={(bId) => {
                  if (isUsedBrandId(bId)) {
                    setDepartment('used');
                  } else {
                    setDepartment('new');
                    setSelectedBrandId(bId);
                  }
                  setActiveView('workspace');
                }}
              />
            ) : (
              <div className="py-4">
                <AuthScreen
                  currentUser={user}
                  isManager={isManager}
                  onBackToListini={() => setActiveView('workspace')}
                  onAuthenticated={() => setRuntimeError(null)}
                />
              </div>
            )
          ) : activeView === 'packages' ? (
            <div className="space-y-6">
              <InsuranceLegend mode={effectiveDepartment} />
            </div>
          ) : activeView === 'quotatori' ? (
            <section className="no-print bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_3px_rgba(11,31,66,0.06)] p-6 sm:p-7">
              <div className="pb-5 border-b border-slate-200/90">
                <h2 className="font-display text-xl font-extrabold text-[#0B1F42] tracking-tight">
                  Quotatori Rapidi
                  {effectiveDepartment === 'used' ? ' · Veicoli d’Occasione' : ''}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Seleziona la società finanziaria o assicurativa per accedere direttamente al
                  portale di configurazione.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-6">
                {quotatoriPartners.map((partner) => (
                  <a
                    key={partner.key}
                    href={partner.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group flex items-center justify-between gap-4 p-5 rounded-xl bg-[#F8FAFC] border border-slate-200/90 hover:bg-slate-100 hover:border-slate-400 transition-all"
                  >
                    <div className="flex flex-col gap-2 min-w-0">
                      <FinanziariaLogo provider={partner.key} size="md" />
                      <span className="text-xs font-semibold text-slate-600 truncate">
                        {partner.label}
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B1F42] group-hover:bg-[#B00014] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0">
                      Apri portale
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </span>
                  </a>
                ))}
              </div>
            </section>
          ) : effectiveDepartment === 'used' ? (
            <UsedFinancingWorkspace
              activeTier={selectedUsedTier}
              onSelectTier={setSelectedUsedTier}
              plate={usedPlate}
              onPlateChange={setUsedPlate}
              registrationDate={usedRegDate}
              onRegistrationDateChange={setUsedRegDate}
              standardTables={effectiveUsedStandardTables}
              promoTables={effectiveUsedPromoTables}
              standardPeriodLabel={usedStandardBrand.periodLabel}
              promoPeriodLabel={usedPromoBrand.periodLabel}
              loadingTables={loadingUsedTables}
              settings={settings}
              isManagerAuthenticated={isManager}
              onOpenAdminImport={(bId) => {
                setSelectedBrandId(bId);
                setActiveView('admin');
              }}
            />
          ) : seedingFiat ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
              <RefreshCw className="w-7 h-7 animate-spin text-[#B00014] mx-auto mb-3" />
              <h2 className="font-display text-lg font-bold text-[#0B1F42]">
                Sincronizzazione listino FIAT Novembre 2026 in corso...
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Salvataggio delle 1.025 configurazioni sul database cloud.
              </p>
            </div>
          ) : activeBrand ? (
            <FinancingWorkspace
              brand={activeBrand}
              tables={brandTables}
              loadingTables={loadingCloudTables && Object.keys(brandTables).length === 0}
              settings={settings}
              isManagerAuthenticated={isManager}
              onOpenAdminImport={(bId) => {
                setSelectedBrandId(bId);
                setActiveView('admin');
              }}
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
              <FileSpreadsheet className="w-10 h-10 text-slate-400 mx-auto mb-3" />
              <h2 className="font-display text-xl font-bold text-[#0B1F42]">
                Nessun listino attivo
              </h2>
              <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
                L’F&amp;I Manager può accedere all’area riservata per caricare il file Excel mensile.
              </p>
            </div>
          )}
        </main>
      </div>
      <PortalFooter />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PortalShell />
    </ErrorBoundary>
  );
}
