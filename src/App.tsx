import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpRight,
  BookOpen,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  Lock,
  LogOut,
  Mail,
  Menu,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Target,
  X,
} from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { AuthScreen } from './components/AuthScreen';
import {
  BrandLogo,
  DealershipCompanyLogo,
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
import { SuiteHub } from './components/SuiteHub';
import { SuiteLiveToast, SuiteNotificationCenter } from './components/SuiteNotificationCenter';
import { UsedFinancingWorkspace } from './components/UsedFinancingWorkspace';
import { UserManagementPanel } from './components/UserManagementPanel';
import { BackOfficeMessagesWorkspace } from './components/backoffice/BackOfficeMessagesWorkspace';
import { BackOfficeSuiteHub } from './components/backoffice/BackOfficeSuiteHub';
import { DipAssicurativiWorkspace } from './components/dip/DipAssicurativiWorkspace';
import { FiPerformanceSuiteWorkspace } from './components/fi/FiPerformanceSuiteWorkspace';
import { GestioneFinanziamentiWorkspace } from './components/finanziamenti/GestioneFinanziamentiWorkspace';
import { OperationalManualWorkspace } from './components/manual/OperationalManualWorkspace';
import { TradeInWorkspace } from './components/permuta/TradeInWorkspace';
import { PrivacyFinanziarieWorkspace } from './components/privacy/PrivacyFinanziarieWorkspace';
import { RiepilogoScontiWorkspace } from './components/riepilogo/RiepilogoScontiWorkspace';
import { VgfWorkspace } from './components/vgf/VgfWorkspace';
import { useSuiteNotifications } from './hooks/useSuiteNotifications';
import {
  DEALERSHIP_COMPANIES,
  DEALERSHIP_ID,
  DEFAULT_SETTINGS,
  NUOVA_4M_BRAND_PRESETS,
  NUOVA_4M_USED_BRAND_IDS,
  SUITE_ROLE_META,
  USED_BRAND_IDS,
  USED_PARTNER_URLS,
  USED_TIER_META,
  USED_TIER_ORDER,
  getCompanyUsedBrandIds,
  getLockedDealershipCompanyId,
  getUserFiPerformanceScope,
  isFinancingPalmucciEvaluatorEmail,
  isNuova4mBrandId,
  isNuova4mCertifierEmail,
  isUsedBrandId,
} from './constants/packages';
import { auth } from './firebase';
import { canAccessBackOfficeSales } from './services/backOfficeSalesService';
import {
  assignAndreaAlongiCommercialiRole,
  cleanupRemovedTestSellerCanaccini,
  deleteFinancingTableRowAdmin,
  isBootstrappedAdminEmail,
  isSelfPublishedListinoRevision,
  seedFiatNovember2026,
  subscribeAllUsers,
  subscribeBrandTables,
  subscribeBrands,
  subscribeDealershipSettings,
  subscribeOwnUserProfile,
  subscribeRoleInvites,
  syncSuiteUserProfile,
  upsertBrand,
} from './services/firestoreService';
import { getBuiltinFiatBundle, getBuiltinUsedBundle } from './services/localStore';
import type {
  BrandDoc,
  DealershipCompanyId,
  DealershipSettingsDoc,
  DepartmentMode,
  FinancingTableDoc,
  FormulaCode,
  RoleInviteDoc,
  SuiteModuleView,
  UsedAgeTier,
  UserProfileDoc,
} from './types';
import {
  clearManualUrlParam,
  clearPendingCertificationDeepLink,
  readManualUrlRequest,
  readPendingCertificationDeepLink,
  type CertificationDeepLink,
} from './utils/deepLink';
import { classifyUsedVehicleAge } from './utils/usedVehicleAge';

type AssistenteSubView = 'workspace' | 'packages' | 'quotatori' | 'admin';

function SuiteMadreShell() {
  // 1. Suite Madre Authentication & Profile State (Single Sign-On)
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfileDoc | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Online Operational Manual public/deep-link state (?manuale=1 or ?manuale=<sectionId>)
  const initialManualRequest = useMemo(() => readManualUrlRequest(), []);
  const [publicManualOpen, setPublicManualOpen] = useState<boolean>(initialManualRequest.open);
  const [manualSectionId, setManualSectionId] = useState<string | null>(
    initialManualRequest.sectionId
  );

  // Suite Madre top-level module router
  const [activeModule, setActiveModule] = useState<SuiteModuleView>(() =>
    initialManualRequest.open ? 'manuale' : 'hub'
  );
  const [boSuiteResetSignal, setBoSuiteResetSignal] = useState(0);
  const [pendingDeepLink, setPendingDeepLink] = useState<CertificationDeepLink | null>(() =>
    readPendingCertificationDeepLink()
  );

  // Admin-only centralized users & invites state
  const [managedUsers, setManagedUsers] = useState<UserProfileDoc[]>([]);
  const [roleInvites, setRoleInvites] = useState<RoleInviteDoc[]>([]);

  // Assistente Vendite state
  const [activeCompany, setActiveCompany] = useState<DealershipCompanyId>('palmucci');
  const [department, setDepartment] = useState<DepartmentMode | null>(null);
  const [assistenteView, setAssistenteView] = useState<AssistenteSubView>('workspace');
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
  const [selectedBrandId, setSelectedBrandId] = useState<string>('fiat');
  const [selectedUsedTier, setSelectedUsedTier] = useState<UsedAgeTier>('EVOLUTION');
  const [usedPlate, setUsedPlate] = useState<string>('');
  const [usedRegDate, setUsedRegDate] = useState<string>('');
  const usedClassification = useMemo(() => classifyUsedVehicleAge(usedRegDate), [usedRegDate]);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [seedingFiat, setSeedingFiat] = useState(false);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const [pendingListinoReload, setPendingListinoReload] = useState<{
    revision: string;
    label: string;
  } | null>(null);

  const initialListinoRevisionRef = useRef<string | null>(null);
  const autoSeedAttemptedRef = useRef(false);
  const fawAutoEnsureRef = useRef(false);
  const nuova4mAutoEnsureRef = useRef(false);
  const testSellerCleanupRef = useRef(false);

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

  const builtinNuova4mNewBrands = useMemo<BrandDoc[]>(
    () =>
      NUOVA_4M_BRAND_PRESETS.map((preset, index) => ({
        id: preset.id,
        name: preset.name,
        accentColor: preset.accentColor,
        periodLabel: 'Listino Attivo',
        dealershipId: DEALERSHIP_ID,
        sortOrder: 200 + index,
        active: true,
        rowCounts: { L: 0, V: 0, D: 0, E: 0 },
        updatedBy: 'builtin',
      })),
    []
  );

  const builtinNuova4mUsedStandard = useMemo<BrandDoc>(
    () => ({
      id: NUOVA_4M_USED_BRAND_IDS.STANDARD,
      name: 'USATO STANDARD · NUOVA 4M',
      accentColor: '#0B1F42',
      periodLabel: 'Listino Attivo',
      dealershipId: DEALERSHIP_ID,
      sortOrder: 250,
      active: true,
      rowCounts: { L: 0, V: 0, D: 0, E: 0 },
      updatedBy: 'builtin',
    }),
    []
  );

  const builtinNuova4mUsedPromo = useMemo<BrandDoc>(
    () => ({
      id: NUOVA_4M_USED_BRAND_IDS.PROMO,
      name: 'USATO PROMO · NUOVA 4M',
      accentColor: '#B00014',
      periodLabel: 'Listino Attivo',
      dealershipId: DEALERSHIP_ID,
      sortOrder: 251,
      active: true,
      rowCounts: { L: 0, V: 0, D: 0, E: 0 },
      updatedBy: 'builtin',
    }),
    []
  );

  // Derived permissions
  const isOwnerAdmin = Boolean(
    userProfile?.active && isBootstrappedAdminEmail(userProfile.email)
  );
  const isSuiteAdmin = Boolean(userProfile?.active && userProfile.role === 'admin');
  const isDirettoreAmministrativoNuova4m = Boolean(
    userProfile?.active &&
      userProfile.role === 'direttore_amministrativo_nuova4m' &&
      !isOwnerAdmin
  );
  const isDirettoreAmministrativo = Boolean(
    userProfile?.active &&
      (userProfile.role === 'direttore_amministrativo' ||
        userProfile.role === 'direttore_amministrativo_nuova4m') &&
      !isOwnerAdmin
  );
  const isReferenteBdc = Boolean(
    userProfile?.active && userProfile.role === 'referente_bdc' && !isOwnerAdmin
  );
  const isAddettoRitiroPermute = Boolean(
    userProfile?.active && userProfile.role === 'addetto_ritiro_permute' && !isOwnerAdmin
  );
  const canManageExcel = Boolean(
    userProfile?.active &&
      !isDirettoreAmministrativo &&
      !isReferenteBdc &&
      !isAddettoRitiroPermute &&
      (userProfile.role === 'admin' || userProfile.canManageExcel)
  );
  const canUseNuovo = Boolean(
    userProfile?.active &&
      !isReferenteBdc &&
      !isAddettoRitiroPermute &&
      (userProfile.role === 'admin' ||
        isDirettoreAmministrativo ||
        userProfile.allowedApps.includes('assistente_nuovo'))
  );
  const canUseUsato = Boolean(
    userProfile?.active &&
      !isReferenteBdc &&
      !isAddettoRitiroPermute &&
      (userProfile.role === 'admin' ||
        isDirettoreAmministrativo ||
        userProfile.allowedApps.includes('assistente_usato'))
  );
  const canUseAssistente = canUseNuovo || canUseUsato;
  const canUseGestioneFinanziamenti = Boolean(
    userProfile?.active && !isReferenteBdc && !isAddettoRitiroPermute
  );
  const lockedDealershipCompany = useMemo(
    () => (userProfile?.active ? getLockedDealershipCompanyId(userProfile) : null),
    [userProfile]
  );
  const canUseVgf = Boolean(
    userProfile?.active &&
      !isReferenteBdc &&
      !isAddettoRitiroPermute &&
      (userProfile.role === 'admin' ||
        isDirettoreAmministrativo ||
        userProfile.role === 'resp_vendite_palmucci' ||
        userProfile.role === 'resp_vendite_nuova4m' ||
        userProfile.role === 'resp_veicoli_commerciali_palmucci' ||
        userProfile.role === 'resp_nuovo' ||
        userProfile.role === 'resp_usato' ||
        userProfile.role === 'resp_nuovo_nuova4m' ||
        userProfile.role === 'resp_usato_nuova4m' ||
        userProfile.role === 'titolare' ||
        userProfile.role === 'back_office' ||
        userProfile.role === 'back_office_palmucci' ||
        userProfile.role === 'back_office_nuova4m' ||
        userProfile.allowedApps.includes('certificazione_vgf') ||
        isNuova4mCertifierEmail(userProfile.email))
  );
  const canUsePermuta = Boolean(userProfile?.active && !isReferenteBdc);
  const canUseRiepilogoSconti = Boolean(
    userProfile?.active && !isReferenteBdc && !isAddettoRitiroPermute
  );
  const canUseBoMessages = Boolean(
    userProfile?.active && !isReferenteBdc && !isAddettoRitiroPermute
  );
  const canUseFiPerformance = useMemo(
    () => getUserFiPerformanceScope(userProfile) !== 'NONE',
    [userProfile]
  );
  const canUseDip = Boolean(userProfile?.active && !isReferenteBdc && !isAddettoRitiroPermute);
  const canUseManuale = Boolean(userProfile?.active && !isReferenteBdc && !isAddettoRitiroPermute);
  const canUseBackOfficeSales = canAccessBackOfficeSales(userProfile);

  // One-time guarded cleanup of removed test seller & auto-assignment of Andrea Alongi Commerciali role
  useEffect(() => {
    if (!isOwnerAdmin || !userProfile?.active || testSellerCleanupRef.current) return;
    testSellerCleanupRef.current = true;
    cleanupRemovedTestSellerCanaccini(userProfile).catch(() => {});
    assignAndreaAlongiCommercialiRole(userProfile).catch(() => {});
  }, [isOwnerAdmin, userProfile]);

  // Force Addetto Ritiro Permute directly onto Certificazione Permuta
  useEffect(() => {
    if (isAddettoRitiroPermute && activeModule !== 'permuta') {
      setActiveModule('permuta');
    }
  }, [isAddettoRitiroPermute, activeModule]);

  // Resolve incoming WhatsApp certification deep link as soon as the user profile is active
  useEffect(() => {
    if (!userProfile?.active || !pendingDeepLink) return;
    if (pendingDeepLink.module === 'vgf' && canUseVgf) {
      setActiveModule('vgf');
    } else if (pendingDeepLink.module === 'permuta' && canUsePermuta) {
      setActiveModule('permuta');
    } else if (pendingDeepLink.module === 'riepilogo_sconti' && canUseRiepilogoSconti) {
      setActiveModule('riepilogo_sconti');
    } else {
      clearPendingCertificationDeepLink();
      setPendingDeepLink(null);
    }
  }, [userProfile?.active, pendingDeepLink, canUseVgf, canUsePermuta, canUseRiepilogoSconti]);

  const handleConsumeDeepLink = () => {
    clearPendingCertificationDeepLink();
    setPendingDeepLink(null);
  };

  // 1. Firebase Auth listener + Suite Profile Sync
  useEffect(() => {
    let unsubOwnProfile: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
      if (unsubOwnProfile) {
        unsubOwnProfile();
        unsubOwnProfile = null;
      }

      setUser(firebaseUser);
      setProfileError(null);

      if (!firebaseUser) {
        setUserProfile(null);
        setProfileLoading(false);
        setActiveModule('hub');
        setDepartment(null);
        setAuthReady(true);
        return;
      }

      setProfileLoading(true);
      setAuthReady(true);
      try {
        await firebaseUser.getIdToken(true);
        const synced = await syncSuiteUserProfile(firebaseUser);
        setUserProfile(synced);
        unsubOwnProfile = subscribeOwnUserProfile(
          firebaseUser.uid,
          (liveProfile) => {
            if (liveProfile) setUserProfile(liveProfile);
          },
          () => {}
        );
      } catch (err) {
        setProfileError(
          err instanceof Error ? err.message : 'Errore nel caricamento del profilo Suite.'
        );
      } finally {
        setProfileLoading(false);
      }
    });

    return () => {
      unsubAuth();
      if (unsubOwnProfile) unsubOwnProfile();
    };
  }, []);

  // 2. Admin-only real-time subscriptions for User Management & Pending Count
  useEffect(() => {
    if (!isSuiteAdmin) {
      setManagedUsers([]);
      setRoleInvites([]);
      return;
    }

    const unsubUsers = subscribeAllUsers(setManagedUsers, () => {});
    const unsubInvites = subscribeRoleInvites(setRoleInvites, () => {});
    return () => {
      unsubUsers();
      unsubInvites();
    };
  }, [isSuiteAdmin]);

  // 3. Real-time Firestore brands & settings subscription (active for authenticated verified Suite users)
  useEffect(() => {
    if (!userProfile?.active || isReferenteBdc || isAddettoRitiroPermute) return;

    const unsubSettings = subscribeDealershipSettings((docData, meta) => {
      setSettings(docData);
      if (meta?.fromServerDoc) {
        const incomingRev = (docData.listinoRevision || '').trim();
        if (initialListinoRevisionRef.current === null) {
          initialListinoRevisionRef.current = incomingRev;
        } else if (
          incomingRev &&
          incomingRev !== initialListinoRevisionRef.current &&
          !isSelfPublishedListinoRevision(incomingRev)
        ) {
          setPendingListinoReload({
            revision: incomingRev,
            label: (docData.listinoPublishedLabel || '').trim(),
          });
        }
      }
    });

    if (!canUseAssistente) {
      return () => {
        unsubSettings();
      };
    }

    const unsubBrands = subscribeBrands(
      (items) => {
        setCloudBrands(items);
        setCloudLoaded(true);
      },
      () => {
        setCloudLoaded(true);
      }
    );

    return () => {
      unsubBrands();
      unsubSettings();
    };
  }, [userProfile?.active, canUseAssistente, isReferenteBdc, isAddettoRitiroPermute]);

  // 4. Auto-seed FIAT November 2026 & FAW brand when Excel Manager logs in
  useEffect(() => {
    if (
      canManageExcel &&
      cloudLoaded &&
      cloudBrands.length === 0 &&
      !autoSeedAttemptedRef.current
    ) {
      autoSeedAttemptedRef.current = true;
      setSeedingFiat(true);
      seedFiatNovember2026()
        .catch((err) => setRuntimeError(err instanceof Error ? err.message : String(err)))
        .finally(() => setSeedingFiat(false));
    }
  }, [canManageExcel, cloudLoaded, cloudBrands.length]);

  useEffect(() => {
    if (
      canManageExcel &&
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
      }).catch(() => {});
    }
  }, [canManageExcel, cloudLoaded, cloudBrands]);

  useEffect(() => {
    if (canManageExcel && cloudLoaded && !nuova4mAutoEnsureRef.current) {
      const missingDocs = [
        ...builtinNuova4mNewBrands,
        builtinNuova4mUsedStandard,
        builtinNuova4mUsedPromo,
      ].filter((item) => !cloudBrands.some((b) => b.id === item.id));

      if (missingDocs.length > 0) {
        nuova4mAutoEnsureRef.current = true;
        Promise.all(
          missingDocs.map((item) =>
            upsertBrand({
              id: item.id,
              name: item.name,
              accentColor: item.accentColor,
              periodLabel: item.periodLabel,
              sortOrder: item.sortOrder,
              active: true,
            })
          )
        ).catch(() => {});
      } else {
        nuova4mAutoEnsureRef.current = true;
      }
    }
  }, [
    canManageExcel,
    cloudLoaded,
    cloudBrands,
    builtinNuova4mNewBrands,
    builtinNuova4mUsedStandard,
    builtinNuova4mUsedPromo,
  ]);

  const activeCompanyMeta = DEALERSHIP_COMPANIES[activeCompany];
  const activeUsedIds = useMemo(() => getCompanyUsedBrandIds(activeCompany), [activeCompany]);

  // Assistente Vendite brand lists (filtered by active dealership company)
  const newBrands = useMemo<BrandDoc[]>(() => {
    if (activeCompany === 'nuova-4m') {
      const cloud4m = cloudBrands.filter((b) => !isUsedBrandId(b.id) && isNuova4mBrandId(b.id));
      const merged = [...cloud4m];
      for (const preset of builtinNuova4mNewBrands) {
        if (
          !merged.some(
            (b) => b.id === preset.id || b.name.toUpperCase() === preset.name.toUpperCase()
          )
        ) {
          merged.push(preset);
        }
      }
      return merged.sort((a, b) => a.sortOrder - b.sortOrder);
    }

    const cloudPalmucci = cloudBrands.filter(
      (b) => !isUsedBrandId(b.id) && !isNuova4mBrandId(b.id)
    );
    const base = cloudPalmucci.length > 0 ? [...cloudPalmucci] : [builtinFiat.brand];
    const hasFaw = base.some((b) => b.id === 'faw' || b.name.toUpperCase() === 'FAW');
    if (!hasFaw) {
      base.push(builtinFaw);
    }
    return base;
  }, [activeCompany, cloudBrands, builtinFiat, builtinFaw, builtinNuova4mNewBrands]);

  const usedStandardBrand = useMemo<BrandDoc>(() => {
    const found = cloudBrands.find((b) => b.id === activeUsedIds.STANDARD);
    if (found) return found;
    return activeCompany === 'nuova-4m'
      ? builtinNuova4mUsedStandard
      : builtinUsed.standard.brand;
  }, [activeCompany, activeUsedIds.STANDARD, cloudBrands, builtinNuova4mUsedStandard, builtinUsed]);

  const usedPromoBrand = useMemo<BrandDoc>(() => {
    const found = cloudBrands.find((b) => b.id === activeUsedIds.PROMO);
    if (found) return found;
    return activeCompany === 'nuova-4m' ? builtinNuova4mUsedPromo : builtinUsed.promo.brand;
  }, [activeCompany, activeUsedIds.PROMO, cloudBrands, builtinNuova4mUsedPromo, builtinUsed]);

  const adminBrands = useMemo<BrandDoc[]>(() => {
    return [...newBrands, usedStandardBrand, usedPromoBrand];
  }, [newBrands, usedStandardBrand, usedPromoBrand]);

  useEffect(() => {
    if (assistenteView === 'admin') {
      if (adminBrands.length > 0 && !adminBrands.some((b) => b.id === selectedBrandId)) {
        setSelectedBrandId(adminBrands[0].id);
      }
    } else if (newBrands.length > 0 && !newBrands.some((b) => b.id === selectedBrandId)) {
      setSelectedBrandId(newBrands[0].id);
    }
  }, [newBrands, adminBrands, selectedBrandId, assistenteView]);

  const selectedExistsInCloud = useMemo(
    () => cloudBrands.some((b) => b.id === selectedBrandId),
    [cloudBrands, selectedBrandId]
  );

  // Tables subscription for active New brand
  useEffect(() => {
    if (!userProfile?.active || !selectedBrandId || !selectedExistsInCloud) {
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
  }, [userProfile?.active, selectedBrandId, selectedExistsInCloud]);

  const usedStandardInCloud = useMemo(
    () => cloudBrands.some((b) => b.id === activeUsedIds.STANDARD),
    [cloudBrands, activeUsedIds.STANDARD]
  );
  const usedPromoInCloud = useMemo(
    () => cloudBrands.some((b) => b.id === activeUsedIds.PROMO),
    [cloudBrands, activeUsedIds.PROMO]
  );

  useEffect(() => {
    if (!userProfile?.active || department !== 'used') return;
    if (!usedStandardInCloud && !usedPromoInCloud) {
      setCloudUsedStandardTables({});
      setCloudUsedPromoTables({});
      setLoadingUsedTables(false);
      return;
    }

    setLoadingUsedTables(true);
    setCloudUsedStandardTables({});
    setCloudUsedPromoTables({});
    const unsubs: Array<() => void> = [];

    if (usedStandardInCloud) {
      unsubs.push(
        subscribeBrandTables(
          activeUsedIds.STANDARD,
          (tablesMap) => {
            setCloudUsedStandardTables(tablesMap);
            setLoadingUsedTables(false);
          },
          () => setLoadingUsedTables(false)
        )
      );
    }

    if (usedPromoInCloud) {
      unsubs.push(
        subscribeBrandTables(
          activeUsedIds.PROMO,
          (tablesMap) => {
            setCloudUsedPromoTables(tablesMap);
            setLoadingUsedTables(false);
          },
          () => setLoadingUsedTables(false)
        )
      );
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [
    userProfile?.active,
    department,
    activeUsedIds.STANDARD,
    activeUsedIds.PROMO,
    usedStandardInCloud,
    usedPromoInCloud,
  ]);

  const brandTables = useMemo<Partial<Record<FormulaCode, FinancingTableDoc>>>(() => {
    if (selectedExistsInCloud) return cloudTables;
    if (selectedBrandId === 'fiat') return builtinFiat.tables;
    if (selectedBrandId === USED_BRAND_IDS.STANDARD) return builtinUsed.standard.tables;
    if (selectedBrandId === USED_BRAND_IDS.PROMO) return builtinUsed.promo.tables;
    return {};
  }, [selectedExistsInCloud, cloudTables, selectedBrandId, builtinFiat, builtinUsed]);

  const effectiveUsedStandardTables = useMemo<Partial<Record<FormulaCode, FinancingTableDoc>>>(
    () => {
      if (Object.keys(cloudUsedStandardTables).length > 0) return cloudUsedStandardTables;
      return activeCompany === 'palmucci' ? builtinUsed.standard.tables : {};
    },
    [activeCompany, cloudUsedStandardTables, builtinUsed]
  );

  const effectiveUsedPromoTables = useMemo<Partial<Record<FormulaCode, FinancingTableDoc>>>(() => {
    if (Object.keys(cloudUsedPromoTables).length > 0) return cloudUsedPromoTables;
    return activeCompany === 'palmucci' ? builtinUsed.promo.tables : {};
  }, [activeCompany, cloudUsedPromoTables, builtinUsed]);

  const pendingUsersCount = useMemo(
    () => managedUsers.filter((u) => !u.active).length,
    [managedUsers]
  );

  // Suite-wide real-time notifications across ALL roles & modules
  const suiteNotifications = useSuiteNotifications({
    userProfile,
    canUseVgf,
    canUsePermuta,
    isSuiteAdmin,
    pendingUsersCount,
  });

  useEffect(() => {
    if (lockedDealershipCompany && activeCompany !== lockedDealershipCompany) {
      setActiveCompany(lockedDealershipCompany);
    }
  }, [lockedDealershipCompany, activeCompany]);

  // ========================================================================
  // Suite Madre Entry Gates (Mandatory Login -> Active Authorization)
  // ========================================================================

  // Public Online Operational Manual — immediately readable by anyone without login
  if (publicManualOpen && (!user || !userProfile?.active)) {
    return (
      <OperationalManualWorkspace
        isPublicView
        initialSectionId={manualSectionId}
        onExitPublicManual={() => {
          clearManualUrlParam();
          setPublicManualOpen(false);
        }}
      />
    );
  }

  if (!authReady || profileLoading) {
    return (
      <div className="min-h-screen bg-[#F3F5F9] flex flex-col items-center justify-center p-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-8 shadow-sm text-center max-w-sm w-full space-y-4">
          <div className="flex justify-center">
            <PalmucciLogo variant="compact" />
          </div>
          <RefreshCw className="w-6 h-6 animate-spin text-[#B00014] mx-auto" />
          <p className="text-xs font-semibold text-slate-600">
            Accesso alla Suite Operativa Gruppo Palmucci...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        onOpenPublicManual={() => {
          setManualSectionId(null);
          setPublicManualOpen(true);
        }}
      />
    );
  }

  if (profileError) {
    return (
      <div className="min-h-screen bg-[#F3F5F9] flex flex-col">
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="bg-white border border-red-200 rounded-2xl p-7 max-w-md w-full space-y-4">
            <div className="flex items-start gap-2.5 text-red-900">
              <AlertTriangle className="w-5 h-5 text-[#B00014] shrink-0 mt-0.5" />
              <div>
                <h2 className="font-display font-bold text-base text-[#0B1F42]">
                  Errore di sincronizzazione profilo
                </h2>
                <p className="text-xs text-slate-600 mt-1 break-words">{profileError}</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 bg-[#0B1F42] text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Riprova
              </button>
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="px-4 py-2 bg-white border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
              >
                Esci
              </button>
            </div>
          </div>
        </div>
        <PortalFooter />
      </div>
    );
  }

  if (!userProfile || !userProfile.active) {
    return (
      <AuthScreen
        currentUser={user}
        isPendingApproval
        onOpenPublicManual={() => {
          setManualSectionId(null);
          setPublicManualOpen(true);
        }}
      />
    );
  }

  // ========================================================================
  // Authenticated & Active Suite Madre Shell
  // ========================================================================

  const openModule = (nextModule: SuiteModuleView) => {
    if (isAddettoRitiroPermute) {
      setActiveModule('permuta');
      setMobileSidebarOpen(false);
      return;
    }
    setActiveModule(nextModule);
    setMobileSidebarOpen(false);
    if (nextModule === 'assistente') {
      setAssistenteView('workspace');
      setDepartment(null);
    }
  };

  const effectiveDepartment: DepartmentMode =
    department ?? (canUseNuovo ? 'new' : 'used');
  const activeBrand = newBrands.find((b) => b.id === selectedBrandId) ?? newBrands[0] ?? null;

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
    if (nextMode === 'new' && !canUseNuovo) return;
    if (nextMode === 'used' && !canUseUsato) return;
    setDepartment(nextMode);
    if (assistenteView === 'admin') {
      setAssistenteView('workspace');
    }
    setMobileSidebarOpen(false);
  };

  const handleSwitchCompany = (nextCompany: DealershipCompanyId) => {
    if (lockedDealershipCompany && nextCompany !== lockedDealershipCompany) return;
    if (nextCompany === activeCompany) return;
    setActiveCompany(nextCompany);
    setMobileSidebarOpen(false);
  };

  const renderAssistenteSidebar = () => (
    <div className="flex flex-col h-full">
      <div className="bg-[#0B1F42] px-4 py-4 border-b border-slate-800 space-y-3">
        <div className="flex items-center gap-2.5">
          <DealershipCompanyLogo companyId={activeCompany} size="sm" />
          <div className="min-w-0">
            <div className="font-display font-extrabold text-xs text-white leading-tight truncate">
              {activeCompanyMeta.name}
            </div>
            <div className="text-[10px] text-slate-300 mt-0.5 truncate">
              Gruppo Palmucci
            </div>
          </div>
        </div>
        <div className="pt-2.5 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-300">
          <span className="font-semibold">
            {effectiveDepartment === 'used'
              ? 'Portale Finanziamenti · Usato'
              : 'Portale Finanziamenti'}
          </span>
          <span className="font-mono text-[10px] text-slate-400">PRATO · PT · FI</span>
        </div>
      </div>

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
                        assistenteView === 'workspace';
                      return (
                        <button
                          key={tier}
                          type="button"
                          disabled={isLockedOut}
                          onClick={() => {
                            if (isLockedOut) return;
                            setSelectedUsedTier(tier);
                            setAssistenteView('workspace');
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
                              <Lock
                                className={`w-3.5 h-3.5 shrink-0 ${
                                  isLockedOut ? 'text-slate-400' : 'text-[#B00014]'
                                }`}
                              />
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

          {canUseNuovo && (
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
          )}
        </div>
      ) : (
        <div className="p-4 flex-1 overflow-y-auto flex flex-col justify-between gap-6">
          <div>
            <div className="flex items-center justify-between mb-3 px-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Marchi Concessionaria
              </span>
              {canManageExcel && (
                <button
                  type="button"
                  onClick={() => {
                    setAssistenteView('admin');
                    setMobileSidebarOpen(false);
                  }}
                  title="Caricamento Listini"
                  className="p-1 text-slate-400 hover:text-[#0B1F42] rounded cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="space-y-2">
              {newBrands.map((b) => {
                const isSelected = b.id === selectedBrandId && assistenteView === 'workspace';
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setSelectedBrandId(b.id);
                      setAssistenteView('workspace');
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

          {canUseUsato && (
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
          )}
        </div>
      )}
    </div>
  );

  const showAssistenteWorkspace =
    activeModule === 'assistente' && (department !== null || assistenteView === 'admin');

  return (
    <div className="min-h-screen bg-[#F3F5F9] flex flex-col">
      {/* Unified Suite Madre Executive Header (3-Zone Contract) */}
      <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200/90 shadow-[0_1px_2px_rgba(11,31,66,0.04)]">
        {/* Mandatory Persistent Reload Banner on New Listino Publication (Cannot be dismissed until reload) */}
        {canUseAssistente && pendingListinoReload && (
          <div
            role="alert"
            aria-live="assertive"
            className="bg-[#B00014] text-white border-b-2 border-amber-300 shadow-md"
          >
            <div className="max-w-[1920px] mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-center sm:text-left">
                <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-amber-300 text-[#0B1F42] shrink-0 animate-pulse">
                  <AlertTriangle className="w-5 h-5" />
                </span>
                <div>
                  <div className="font-display font-extrabold text-xs sm:text-sm tracking-wide uppercase">
                    AGGIORNAMENTO LISTINI ASSISTENTE VENDITE, RICARICARE LA PAGINA PER ATTIVARE NUOVO LISTINO
                  </div>
                  {pendingListinoReload.label && (
                    <div className="text-[11px] font-semibold text-amber-200 mt-0.5">
                      Nuovo listino pubblicato: {pendingListinoReload.label}
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-300 hover:bg-amber-200 text-[#0B1F42] font-display font-extrabold text-xs uppercase tracking-wider shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-4 h-4" />
                Ricarica Pagina Ora
              </button>
            </div>
          </div>
        )}
        <div
          className={`${
            activeModule === 'gestione_finanziamenti'
              ? 'w-full max-w-none px-3 sm:px-4'
              : 'max-w-[1920px] mx-auto px-4 sm:px-6'
          } h-16 flex items-center justify-between gap-4`}
        >
          {/* Zone 1: Brand Logo + Mobile Sidebar Drawer Trigger */}
          <div className="flex items-center gap-3 shrink-0">
            {showAssistenteWorkspace && (
              <button
                type="button"
                onClick={() => setMobileSidebarOpen((v) => !v)}
                aria-label="Apri menu marchi"
                className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-[#0B1F42] rounded-lg cursor-pointer"
              >
                {mobileSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => openModule(isAddettoRitiroPermute ? 'permuta' : 'hub')}
              title={
                isAddettoRitiroPermute
                  ? 'Certificazione Permuta'
                  : 'Torna alla Scrivania Suite Madre'
              }
              className="cursor-pointer whitespace-nowrap shrink-0"
            >
              <PalmucciLogo variant="compact" />
            </button>
          </div>

          {/* Zone 2: Clean Single-Line Suite Module Navigation */}
          <nav className="hidden md:flex items-center gap-4 lg:gap-5 text-[13px] font-semibold text-slate-600">
            {!isAddettoRitiroPermute && (
              <button
                type="button"
                onClick={() => openModule('hub')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b-2 ${
                  activeModule === 'hub'
                    ? 'text-[#0B1F42] border-[#B00014]'
                    : 'border-transparent hover:text-[#0B1F42]'
                }`}
              >
                Scrivania Suite
              </button>
            )}
            {canUseAssistente && (
              <button
                type="button"
                onClick={() => openModule('assistente')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b-2 ${
                  activeModule === 'assistente'
                    ? 'text-[#0B1F42] border-[#B00014]'
                    : 'border-transparent hover:text-[#0B1F42]'
                }`}
              >
                Assistente Vendite
              </button>
            )}
            {canUseGestioneFinanziamenti && (
              <button
                type="button"
                onClick={() => openModule('gestione_finanziamenti')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b-2 inline-flex items-center gap-1.5 ${
                  activeModule === 'gestione_finanziamenti'
                    ? 'text-[#0B1F42] border-[#B00014]'
                    : 'border-transparent hover:text-[#0B1F42]'
                }`}
              >
                <span>Gestione Finanziamenti</span>
                {suiteNotifications.moduleCounts.gestione_finanziamenti > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] px-1 py-0.5 rounded bg-[#B00014] text-white text-[10px] font-mono font-bold leading-none tabular-nums">
                    {suiteNotifications.moduleCounts.gestione_finanziamenti}
                  </span>
                )}
              </button>
            )}
            {canUseVgf && (
              <button
                type="button"
                onClick={() => openModule('vgf')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b-2 inline-flex items-center gap-1.5 ${
                  activeModule === 'vgf'
                    ? 'text-[#0B1F42] border-[#B00014]'
                    : 'border-transparent hover:text-[#0B1F42]'
                }`}
              >
                <span>Certificazione VGF</span>
                {suiteNotifications.moduleCounts.vgf > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] px-1 py-0.5 rounded bg-[#B00014] text-white text-[10px] font-mono font-bold leading-none tabular-nums">
                    {suiteNotifications.moduleCounts.vgf}
                  </span>
                )}
              </button>
            )}
            {canUsePermuta && (
              <button
                type="button"
                onClick={() => openModule('permuta')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b-2 inline-flex items-center gap-1.5 ${
                  activeModule === 'permuta'
                    ? 'text-[#0B1F42] border-[#B00014]'
                    : 'border-transparent hover:text-[#0B1F42]'
                }`}
              >
                <span>Certificazione Permuta</span>
                {suiteNotifications.moduleCounts.permuta > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] px-1 py-0.5 rounded bg-emerald-700 text-white text-[10px] font-mono font-bold leading-none tabular-nums">
                    {suiteNotifications.moduleCounts.permuta}
                  </span>
                )}
              </button>
            )}
            {canUseRiepilogoSconti && (
              <button
                type="button"
                onClick={() => openModule('riepilogo_sconti')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b-2 inline-flex items-center gap-1.5 ${
                  activeModule === 'riepilogo_sconti'
                    ? 'text-[#0B1F42] border-[#B00014]'
                    : 'border-transparent hover:text-[#0B1F42]'
                }`}
              >
                <span>Riepiloghi Sconti</span>
                {suiteNotifications.moduleCounts.riepilogo_sconti > 0 && (
                  <span
                    title="Operazioni o novità su Riepiloghi Sconti"
                    className={`inline-flex items-center justify-center min-w-[18px] px-1 py-0.5 rounded text-white text-[10px] font-mono font-bold leading-none tabular-nums ${
                      suiteNotifications.reopenedSummaries.length > 0
                        ? 'bg-orange-600'
                        : 'bg-[#B00014]'
                    }`}
                  >
                    {suiteNotifications.moduleCounts.riepilogo_sconti}
                  </span>
                )}
              </button>
            )}
            {canUseBoMessages && (
              <button
                type="button"
                onClick={() => openModule('bo_messages')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b-2 inline-flex items-center gap-1.5 ${
                  activeModule === 'bo_messages'
                    ? 'text-[#0B1F42] border-[#B00014]'
                    : 'border-transparent hover:text-[#0B1F42]'
                }`}
              >
                <Mail className="w-3.5 h-3.5 text-[#B00014]" />
                <span>Comunicazioni BO</span>
                {suiteNotifications.moduleCounts.bo_messages > 0 && (
                  <span
                    title="Messaggi Back Office da gestire o leggere"
                    className="inline-flex items-center justify-center min-w-[18px] px-1 py-0.5 rounded bg-[#B00014] text-white text-[10px] font-mono font-bold leading-none tabular-nums"
                  >
                    {suiteNotifications.moduleCounts.bo_messages}
                  </span>
                )}
              </button>
            )}
            {canUseFiPerformance && (
              <button
                type="button"
                onClick={() => openModule('fi_performance')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b-2 inline-flex items-center gap-1.5 ${
                  activeModule === 'fi_performance'
                    ? 'text-[#0B1F42] border-[#B00014]'
                    : 'border-transparent hover:text-[#0B1F42]'
                }`}
              >
                <Target className="w-3.5 h-3.5 text-[#B00014]" />
                <span>Performance F&amp;I</span>
              </button>
            )}
            {canUseDip && (
              <button
                type="button"
                onClick={() => openModule('dip_assicurativi')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b-2 inline-flex items-center gap-1.5 ${
                  activeModule === 'dip_assicurativi'
                    ? 'text-[#0B1F42] border-[#B00014]'
                    : 'border-transparent hover:text-[#0B1F42]'
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-teal-700" />
                <span>D.I.P. Assicurativi</span>
              </button>
            )}
            {canUseDip && (
              <button
                type="button"
                onClick={() => openModule('privacy_finanziarie')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b-2 inline-flex items-center gap-1.5 ${
                  activeModule === 'privacy_finanziarie'
                    ? 'text-[#0B1F42] border-[#B00014]'
                    : 'border-transparent hover:text-[#0B1F42]'
                }`}
              >
                <FileCheck2 className="w-3.5 h-3.5 text-[#B00014]" />
                <span>Privacy Finanziarie</span>
              </button>
            )}
            {canUseManuale && (
              <button
                type="button"
                onClick={() => openModule('manuale')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b-2 inline-flex items-center gap-1.5 ${
                  activeModule === 'manuale'
                    ? 'text-[#0B1F42] border-[#B00014]'
                    : 'border-transparent hover:text-[#0B1F42]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 text-[#0B1F42]" />
                <span>Manuale</span>
              </button>
            )}
            {isSuiteAdmin && (
              <button
                type="button"
                onClick={() => openModule('users')}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b-2 inline-flex items-center gap-1.5 ${
                  activeModule === 'users'
                    ? 'text-[#0B1F42] border-[#B00014]'
                    : 'border-transparent hover:text-[#0B1F42]'
                }`}
              >
                <span>Utenze &amp; Ruoli</span>
                {!isBootstrappedAdminEmail(userProfile.email) &&
                  !isFinancingPalmucciEvaluatorEmail(userProfile.email) &&
                  pendingUsersCount > 0 && (
                  <span className="inline-flex items-center justify-center min-w-[18px] px-1 py-0.5 rounded bg-[#B00014] text-white text-[10px] font-mono font-bold leading-none tabular-nums">
                    {pendingUsersCount}
                  </span>
                )}
              </button>
            )}
          </nav>

          {/* Zone 3: Suite Notifications + Operator Identity + Logout */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {!isBootstrappedAdminEmail(userProfile.email) && (
              <SuiteNotificationCenter
                notifications={suiteNotifications.notifications}
                actionCount={suiteNotifications.actionCount}
                unreadNewsCount={suiteNotifications.unreadNewsCount}
                totalBadgeCount={suiteNotifications.totalBadgeCount}
                onSelectModule={openModule}
                onMarkItemRead={suiteNotifications.markItemRead}
                onMarkAllNewsRead={suiteNotifications.markAllNewsRead}
              />
            )}
            <div className="hidden sm:block text-right leading-tight">
              <div className="text-xs font-bold text-[#0B1F42] truncate max-w-[180px]">
                {userProfile.displayName}
              </div>
              <div className="text-[11px] text-slate-500">
                {SUITE_ROLE_META[userProfile.role]?.shortLabel || userProfile.role}
              </div>
            </div>
            <button
              type="button"
              onClick={() => signOut(auth)}
              title="Disconnetti dalla Suite"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Esci</span>
            </button>
          </div>
        </div>

        {/* High-Visibility Branded Button: SUITE REPARTO BACK OFFICE (Authorized roles only) */}
        {canUseBackOfficeSales && (
          <div className="border-t border-slate-200/80 bg-white px-3 sm:px-4 py-2">
            <div
              className={`${
                activeModule === 'gestione_finanziamenti'
                  ? 'w-full max-w-none'
                  : 'max-w-[1920px] mx-auto'
              } flex items-center justify-between gap-3`}
            >
              {isDirettoreAmministrativo ? (
                <span className="hidden md:inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                  Modalità Sola Visione · Report &amp; Statistiche abilitato
                </span>
              ) : (
                <span />
              )}

              <button
                type="button"
                onClick={() => {
                  if (activeModule === 'bo_sales') {
                    setBoSuiteResetSignal((n) => n + 1);
                  } else {
                    openModule('bo_sales');
                  }
                }}
                className={`ml-auto group inline-flex items-center gap-3 px-4 py-1.5 rounded-xl transition-all cursor-pointer whitespace-nowrap ${
                  activeModule === 'bo_sales'
                    ? 'bg-sky-50 text-[#0B1F42] border border-[#0B1F42]/40 shadow-xs ring-1 ring-[#0B1F42]/15'
                    : 'bg-slate-50 hover:bg-slate-100 text-[#0B1F42] border border-slate-200 hover:border-slate-300 shadow-2xs'
                }`}
              >
                <span className="w-7 h-7 rounded-lg bg-white flex items-center justify-center shrink-0 border border-slate-200/90 shadow-2xs">
                  <svg
                    viewBox="0 0 32 32"
                    className="w-5 h-5"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    aria-hidden="true"
                  >
                    <path d="M5 24H27" stroke="#94A3B8" strokeWidth="1.6" strokeLinecap="round" />
                    <rect x="6" y="16" width="5" height="8" rx="1.4" fill="#CBD5E1" />
                    <rect x="13.5" y="11.5" width="5" height="12.5" rx="1.4" fill="#64748B" />
                    <rect x="21" y="7" width="5" height="17" rx="1.4" fill="#B00014" />
                    <path
                      d="M7 13L13 9L18 10.5L25 5.5"
                      stroke="#0B1F42"
                      strokeWidth="1.7"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </span>
                <span className="font-display text-xs sm:text-[13px] font-extrabold tracking-wider uppercase text-[#0B1F42]">
                  {isReferenteBdc
                    ? 'SUITE BACK OFFICE · 3° GESTIONE BDC'
                    : isDirettoreAmministrativo
                      ? 'SUITE BACK OFFICE · REPORT & STATISTICHE'
                      : 'SUITE REPARTO BACK OFFICE'}
                </span>
                <span className="hidden sm:inline text-[11px] font-medium pl-2.5 border-l text-slate-500 border-slate-300">
                  {isReferenteBdc
                    ? 'Accesso dedicato BDC'
                    : isDirettoreAmministrativo
                      ? 'Tutti i reparti · Analisi'
                      : 'Contratti · Finanziamenti F&I · BDC · Report'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Mobile Suite Module Switcher */}
        <div className="md:hidden border-t border-slate-200 px-3 py-2 bg-[#F8FAFC] flex items-center gap-1.5 overflow-x-auto">
          {!isAddettoRitiroPermute && (
            <button
              type="button"
              onClick={() => openModule('hub')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                activeModule === 'hub' ? 'bg-[#0B1F42] text-white' : 'text-slate-600'
              }`}
            >
              Suite
            </button>
          )}
          {canUseAssistente && (
            <button
              type="button"
              onClick={() => openModule('assistente')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                activeModule === 'assistente' ? 'bg-[#0B1F42] text-white' : 'text-slate-600'
              }`}
            >
              Assistente Vendite
            </button>
          )}
          {canUseGestioneFinanziamenti && (
            <button
              type="button"
              onClick={() => openModule('gestione_finanziamenti')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                activeModule === 'gestione_finanziamenti'
                  ? 'bg-[#0B1F42] text-white'
                  : 'text-slate-600'
              }`}
            >
              <span>Gestione Finanziamenti</span>
              {suiteNotifications.moduleCounts.gestione_finanziamenti > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-[#B00014] text-white text-[10px] font-mono font-bold leading-none tabular-nums">
                  {suiteNotifications.moduleCounts.gestione_finanziamenti}
                </span>
              )}
            </button>
          )}
          {canUseVgf && (
            <button
              type="button"
              onClick={() => openModule('vgf')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                activeModule === 'vgf' ? 'bg-[#0B1F42] text-white' : 'text-slate-600'
              }`}
            >
              <span>Certificazione VGF</span>
              {suiteNotifications.moduleCounts.vgf > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-[#B00014] text-white text-[10px] font-mono font-bold leading-none tabular-nums">
                  {suiteNotifications.moduleCounts.vgf}
                </span>
              )}
            </button>
          )}
          {canUsePermuta && (
            <button
              type="button"
              onClick={() => openModule('permuta')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                activeModule === 'permuta' ? 'bg-[#0B1F42] text-white' : 'text-slate-600'
              }`}
            >
              <span>Certificazione Permuta</span>
              {suiteNotifications.moduleCounts.permuta > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-700 text-white text-[10px] font-mono font-bold leading-none tabular-nums">
                  {suiteNotifications.moduleCounts.permuta}
                </span>
              )}
            </button>
          )}
          {canUseRiepilogoSconti && (
            <button
              type="button"
              onClick={() => openModule('riepilogo_sconti')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                activeModule === 'riepilogo_sconti' ? 'bg-[#0B1F42] text-white' : 'text-slate-600'
              }`}
            >
              <span>Riepiloghi Sconti</span>
              {suiteNotifications.moduleCounts.riepilogo_sconti > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded text-white text-[10px] font-mono font-bold leading-none tabular-nums ${
                    suiteNotifications.reopenedSummaries.length > 0
                      ? 'bg-orange-600'
                      : 'bg-[#B00014]'
                  }`}
                >
                  {suiteNotifications.moduleCounts.riepilogo_sconti}
                </span>
              )}
            </button>
          )}
          {canUseBoMessages && (
            <button
              type="button"
              onClick={() => openModule('bo_messages')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                activeModule === 'bo_messages' ? 'bg-[#0B1F42] text-white' : 'text-slate-600'
              }`}
            >
              <span>Comunicazioni BO</span>
              {suiteNotifications.moduleCounts.bo_messages > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-[#B00014] text-white text-[10px] font-mono font-bold leading-none tabular-nums">
                  {suiteNotifications.moduleCounts.bo_messages}
                </span>
              )}
            </button>
          )}
          {canUseFiPerformance && (
            <button
              type="button"
              onClick={() => openModule('fi_performance')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                activeModule === 'fi_performance' ? 'bg-[#0B1F42] text-white' : 'text-slate-600'
              }`}
            >
              <Target className="w-3.5 h-3.5" />
              <span>Performance F&amp;I</span>
            </button>
          )}
          {canUseDip && (
            <button
              type="button"
              onClick={() => openModule('dip_assicurativi')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                activeModule === 'dip_assicurativi' ? 'bg-[#0B1F42] text-white' : 'text-slate-600'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>D.I.P. Assicurativi</span>
            </button>
          )}
          {canUseDip && (
            <button
              type="button"
              onClick={() => openModule('privacy_finanziarie')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                activeModule === 'privacy_finanziarie' ? 'bg-[#0B1F42] text-white' : 'text-slate-600'
              }`}
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>Privacy Finanziarie</span>
            </button>
          )}
          {canUseManuale && (
            <button
              type="button"
              onClick={() => openModule('manuale')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 ${
                activeModule === 'manuale' ? 'bg-[#0B1F42] text-white' : 'text-slate-600'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Manuale</span>
            </button>
          )}
          {isSuiteAdmin && (
            <button
              type="button"
              onClick={() => openModule('users')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap cursor-pointer ${
                activeModule === 'users' ? 'bg-[#0B1F42] text-white' : 'text-slate-600'
              }`}
            >
              Utenze{' '}
              {!isBootstrappedAdminEmail(userProfile.email) &&
              !isFinancingPalmucciEvaluatorEmail(userProfile.email) &&
              pendingUsersCount > 0
                ? `(${pendingUsersCount})`
                : ''}
            </button>
          )}
        </div>

        {/* Secondary Sub-Bar when inside Assistente Vendite workspace */}
        {showAssistenteWorkspace && (
          <div className="border-t border-slate-200/80 bg-[#F8FAFC] px-4 sm:px-6 py-2">
            <div className="max-w-[1920px] mx-auto flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-wrap">
                {canUseNuovo && canUseUsato && (
                  <div className="flex items-center p-0.5 bg-slate-200/75 rounded-lg">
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
                )}

                <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
                  <button
                    type="button"
                    onClick={() => setAssistenteView('workspace')}
                    className={`cursor-pointer whitespace-nowrap ${
                      assistenteView === 'workspace'
                        ? 'text-[#0B1F42] underline underline-offset-4 decoration-[#B00014] decoration-2'
                        : 'hover:text-[#0B1F42]'
                    }`}
                  >
                    {effectiveDepartment === 'used' ? 'Listini Usato' : 'Listini Brand'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssistenteView('packages')}
                    className={`cursor-pointer whitespace-nowrap ${
                      assistenteView === 'packages'
                        ? 'text-[#0B1F42] underline underline-offset-4 decoration-[#B00014] decoration-2'
                        : 'hover:text-[#0B1F42]'
                    }`}
                  >
                    Pacchetti Assicurativi
                  </button>
                  <button
                    type="button"
                    onClick={() => setAssistenteView('quotatori')}
                    className={`cursor-pointer whitespace-nowrap ${
                      assistenteView === 'quotatori'
                        ? 'text-[#0B1F42] underline underline-offset-4 decoration-[#B00014] decoration-2'
                        : 'hover:text-[#0B1F42]'
                    }`}
                  >
                    Quotatori Rapidi
                  </button>
                  <button
                    type="button"
                    onClick={() => openModule('dip_assicurativi')}
                    className="cursor-pointer whitespace-nowrap hover:text-[#0B1F42]"
                  >
                    D.I.P. Assicurativi
                  </button>
                  <button
                    type="button"
                    onClick={() => openModule('privacy_finanziarie')}
                    className="cursor-pointer whitespace-nowrap hover:text-[#0B1F42]"
                  >
                    Privacy Finanziarie
                  </button>
                  <button
                    type="button"
                    onClick={() => openModule('gestione_finanziamenti')}
                    className="cursor-pointer whitespace-nowrap hover:text-[#0B1F42]"
                  >
                    Gestione Finanziamenti
                  </button>
                </div>
              </div>

              {canManageExcel && (
                <div>
                  {assistenteView === 'admin' ? (
                    <button
                      type="button"
                      onClick={() => setAssistenteView('workspace')}
                      className="px-3 py-1.5 text-xs font-semibold text-[#0B1F42] bg-slate-200/80 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      Torna ai Listini
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAssistenteView('admin')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B1F42] hover:bg-[#132E5E] rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      Caricamento Listini
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Main Content Area */}
      {activeModule === 'hub' && !isAddettoRitiroPermute ? (
        <main className="flex-1 px-4 sm:px-6 py-4">
          <SuiteHub
            userProfile={userProfile}
            onSelectModule={openModule}
            pendingUsersCount={
              isBootstrappedAdminEmail(userProfile.email) ||
              isFinancingPalmucciEvaluatorEmail(userProfile.email)
                ? 0
                : pendingUsersCount
            }
            reopenedSummaries={suiteNotifications.reopenedSummaries}
            unreadBackOfficeMessages={suiteNotifications.unreadBackOfficeMessages}
            notifications={suiteNotifications.notifications}
            actionCount={suiteNotifications.actionCount}
            unreadNewsCount={suiteNotifications.unreadNewsCount}
            moduleCounts={suiteNotifications.moduleCounts}
            onMarkNotificationRead={suiteNotifications.markItemRead}
            onMarkAllNewsRead={suiteNotifications.markAllNewsRead}
          />
        </main>
      ) : activeModule === 'users' && isSuiteAdmin ? (
        <main className="flex-1 px-4 sm:px-6 py-5">
          <UserManagementPanel
            users={managedUsers}
            invites={roleInvites}
            currentAdminEmail={userProfile.email}
          />
        </main>
      ) : activeModule === 'vgf' && canUseVgf ? (
        <main className="flex-1 px-4 sm:px-6 py-5">
          <VgfWorkspace
            userProfile={userProfile}
            initialRequestId={pendingDeepLink?.module === 'vgf' ? pendingDeepLink.id : null}
            onDeepLinkConsumed={handleConsumeDeepLink}
          />
        </main>
      ) : activeModule === 'permuta' && canUsePermuta ? (
        <main className="flex-1 px-4 sm:px-6 py-5">
          <TradeInWorkspace
            userProfile={userProfile}
            initialTradeInId={pendingDeepLink?.module === 'permuta' ? pendingDeepLink.id : null}
            onDeepLinkConsumed={handleConsumeDeepLink}
          />
        </main>
      ) : activeModule === 'riepilogo_sconti' && canUseRiepilogoSconti ? (
        <main className="flex-1 px-4 sm:px-6 py-5">
          <RiepilogoScontiWorkspace
            userProfile={userProfile}
            initialSummaryId={
              pendingDeepLink?.module === 'riepilogo_sconti' ? pendingDeepLink.id : null
            }
            onDeepLinkConsumed={handleConsumeDeepLink}
          />
        </main>
      ) : activeModule === 'bo_messages' && canUseBoMessages ? (
        <main className="flex-1 px-4 sm:px-6 py-5">
          <BackOfficeMessagesWorkspace userProfile={userProfile} />
        </main>
      ) : activeModule === 'bo_sales' && canUseBackOfficeSales ? (
        <main className="flex-1 px-4 sm:px-6 py-5">
          <BackOfficeSuiteHub
            userProfile={userProfile}
            resetSignal={boSuiteResetSignal}
          />
        </main>
      ) : activeModule === 'gestione_finanziamenti' && canUseGestioneFinanziamenti ? (
        <main className="flex-1 w-full px-2 sm:px-3 py-2.5 overflow-x-hidden">
          <GestioneFinanziamentiWorkspace userProfile={userProfile} />
        </main>
      ) : activeModule === 'fi_performance' && canUseFiPerformance ? (
        <main className="flex-1 px-4 sm:px-6 py-5">
          <FiPerformanceSuiteWorkspace userProfile={userProfile} />
        </main>
      ) : activeModule === 'dip_assicurativi' && canUseDip ? (
        <main className="flex-1 px-4 sm:px-6 py-5">
          <DipAssicurativiWorkspace
            userProfile={userProfile}
            canManageDip={canManageExcel}
            insuranceDriveUrl={settings.insuranceDriveUrl}
          />
        </main>
      ) : activeModule === 'privacy_finanziarie' && canUseDip ? (
        <main className="flex-1 px-4 sm:px-6 py-5">
          <PrivacyFinanziarieWorkspace
            userProfile={userProfile}
            canManagePrivacy={canManageExcel}
          />
        </main>
      ) : activeModule === 'manuale' && canUseManuale ? (
        <main className="flex-1 px-4 sm:px-6 py-6">
          <OperationalManualWorkspace
            initialSectionId={manualSectionId}
            onOpenModule={(targetModule) => {
              clearManualUrlParam();
              openModule(targetModule);
            }}
            availableModules={{
              assistente: canUseAssistente,
              gestione_finanziamenti: canUseGestioneFinanziamenti,
              vgf: canUseVgf,
              permuta: canUsePermuta,
              riepilogo_sconti: canUseRiepilogoSconti,
              bo_messages: canUseBoMessages,
              bo_sales: canUseBackOfficeSales,
              users: isSuiteAdmin,
            }}
          />
        </main>
      ) : activeModule === 'assistente' && canUseAssistente ? (
        !showAssistenteWorkspace ? (
          <main className="flex-1 px-4 sm:px-6 py-4">
            <DepartmentSelector
              activeCompany={activeCompany}
              lockedCompany={lockedDealershipCompany ?? undefined}
              onSelectCompany={handleSwitchCompany}
              onSelectDepartment={(mode) => {
                setDepartment(mode);
                setAssistenteView('workspace');
              }}
              onOpenAdmin={() => {
                setDepartment(canUseNuovo ? 'new' : 'used');
                setAssistenteView('admin');
              }}
              canManageExcel={canManageExcel}
              canUseNew={canUseNuovo}
              canUseUsed={canUseUsato}
            />
          </main>
        ) : (
          <div className="flex-1 max-w-[1920px] w-full mx-auto flex relative">
            {/* Desktop Sidebar */}
            <aside className="no-print hidden lg:block w-60 shrink-0 bg-white border-r border-slate-200/90">
              <div className="sticky top-[108px] h-[calc(100vh-108px)]">
                {renderAssistenteSidebar()}
              </div>
            </aside>

            {/* Mobile Drawer Sidebar */}
            {mobileSidebarOpen && (
              <div className="no-print fixed inset-0 z-40 lg:hidden flex">
                <div
                  className="fixed inset-0 bg-slate-900/45"
                  onClick={() => setMobileSidebarOpen(false)}
                />
                <aside className="relative w-72 max-w-[85vw] bg-white h-full border-r border-slate-200 z-10">
                  {renderAssistenteSidebar()}
                </aside>
              </div>
            )}

            <main className="flex-1 min-w-0 p-3 sm:p-4 lg:p-5 print-full-width">
              {runtimeError && (
                <div className="no-print mb-5 p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
                  <span className="break-words">{runtimeError}</span>
                </div>
              )}

              {assistenteView === 'admin' && canManageExcel ? (
                <AdminPanel
                  activeCompany={activeCompany}
                  onSelectCompany={handleSwitchCompany}
                  brands={adminBrands}
                  initialBrandId={selectedBrandId}
                  currentBrandTables={brandTables}
                  settings={settings}
                  currentUserEmail={userProfile.email}
                  isSuiteAdmin={isSuiteAdmin}
                  onOpenUserManagement={isSuiteAdmin ? () => openModule('users') : undefined}
                  onSelectBrand={setSelectedBrandId}
                  onDoneNavigateToWorkspace={(bId) => {
                    if (isUsedBrandId(bId) && canUseUsato) {
                      setDepartment('used');
                    } else if (canUseNuovo) {
                      setDepartment('new');
                      setSelectedBrandId(bId);
                    }
                    setAssistenteView('workspace');
                  }}
                />
              ) : assistenteView === 'packages' ? (
                <div className="space-y-6">
                  <InsuranceLegend
                    mode={effectiveDepartment}
                    onOpenDipPage={() => openModule('dip_assicurativi')}
                  />
                </div>
              ) : assistenteView === 'quotatori' ? (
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
                  dealershipName={activeCompanyMeta.name}
                  usedStandardBrandId={activeUsedIds.STANDARD}
                  usedPromoBrandId={activeUsedIds.PROMO}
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
                  isManagerAuthenticated={canManageExcel}
                  canDeleteRows={isBootstrappedAdminEmail(userProfile.email)}
                  onDeleteRow={async (targetBrandId, formula, originalRowIndex) => {
                    const isPromo = targetBrandId === activeUsedIds.PROMO;
                    await deleteFinancingTableRowAdmin({
                      brandId: targetBrandId,
                      formula,
                      rowIndex: originalRowIndex,
                      periodLabel: isPromo
                        ? usedPromoBrand.periodLabel
                        : usedStandardBrand.periodLabel,
                      allTables: isPromo ? effectiveUsedPromoTables : effectiveUsedStandardTables,
                    });
                  }}
                  onOpenAdminImport={(bId) => {
                    if (!canManageExcel) return;
                    setSelectedBrandId(bId);
                    setAssistenteView('admin');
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
                  dealershipName={activeCompanyMeta.name}
                  brand={activeBrand}
                  tables={brandTables}
                  loadingTables={loadingCloudTables && Object.keys(brandTables).length === 0}
                  settings={settings}
                  isManagerAuthenticated={canManageExcel}
                  canDeleteRows={isBootstrappedAdminEmail(userProfile.email)}
                  onDeleteRow={async (formula, originalRowIndex) => {
                    await deleteFinancingTableRowAdmin({
                      brandId: activeBrand.id,
                      formula,
                      rowIndex: originalRowIndex,
                      periodLabel: activeBrand.periodLabel,
                      allTables: brandTables,
                    });
                  }}
                  onOpenAdminImport={(bId) => {
                    if (!canManageExcel) return;
                    setSelectedBrandId(bId);
                    setAssistenteView('admin');
                  }}
                />
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
                  <FileSpreadsheet className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                  <h2 className="font-display text-xl font-bold text-[#0B1F42]">
                    Nessun listino attivo
                  </h2>
                  <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
                    L’F&amp;I Manager può caricare il file Excel mensile dalla gestione listini.
                  </p>
                </div>
              )}
            </main>
          </div>
        )
      ) : isAddettoRitiroPermute ? (
        <main className="flex-1 px-4 sm:px-6 py-5">
          <TradeInWorkspace
            userProfile={userProfile}
            initialTradeInId={pendingDeepLink?.module === 'permuta' ? pendingDeepLink.id : null}
            onDeepLinkConsumed={handleConsumeDeepLink}
          />
        </main>
      ) : (
        <main className="flex-1 px-4 sm:px-6 py-4">
          <SuiteHub
            userProfile={userProfile}
            onSelectModule={openModule}
            pendingUsersCount={
              isBootstrappedAdminEmail(userProfile.email) ||
              isFinancingPalmucciEvaluatorEmail(userProfile.email)
                ? 0
                : pendingUsersCount
            }
            reopenedSummaries={suiteNotifications.reopenedSummaries}
            unreadBackOfficeMessages={suiteNotifications.unreadBackOfficeMessages}
            notifications={suiteNotifications.notifications}
            actionCount={suiteNotifications.actionCount}
            unreadNewsCount={suiteNotifications.unreadNewsCount}
            moduleCounts={suiteNotifications.moduleCounts}
            onMarkNotificationRead={suiteNotifications.markItemRead}
            onMarkAllNewsRead={suiteNotifications.markAllNewsRead}
          />
        </main>
      )}

      {!isBootstrappedAdminEmail(userProfile.email) && (
        <SuiteLiveToast
          toast={suiteNotifications.liveToast}
          onOpenModule={(item) => {
            if (item.kind === 'news' && !item.read) {
              suiteNotifications.markItemRead(item.signature);
            }
            suiteNotifications.dismissToast();
            openModule(item.module);
          }}
          onDismiss={suiteNotifications.dismissToast}
        />
      )}

      <PortalFooter />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SuiteMadreShell />
    </ErrorBoundary>
  );
}
