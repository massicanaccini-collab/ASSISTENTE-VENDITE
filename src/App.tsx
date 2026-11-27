import React, { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signOut, type User } from 'firebase/auth';
import {
  AlertTriangle,
  ExternalLink,
  FileSpreadsheet,
  Menu,
  Plus,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { AuthScreen } from './components/AuthScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FinancingWorkspace } from './components/FinancingWorkspace';
import { InsuranceLegend } from './components/InsuranceLegend';
import { DEFAULT_SETTINGS } from './constants/packages';
import { auth } from './firebase';
import {
  checkIsAdmin,
  seedFiatNovember2026,
  subscribeBrands,
  subscribeBrandTables,
  subscribeDealershipSettings,
  syncUserProfile,
} from './services/firestoreService';
import {
  loadLocalStore,
  mergeBrands,
  mergeBrandTables,
  mergeSettings,
  persistLocalStore,
  type LocalPortalStore,
} from './services/localStore';
import type { BrandDoc, DealershipSettingsDoc, FinancingTableDoc, FormulaCode } from './types';

type ActiveView = 'workspace' | 'packages' | 'admin';

function PortalShell() {
  // Optional background Firebase Auth state (never blocks portal access)
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [isCloudAdmin, setIsCloudAdmin] = useState(false);
  const [showCloudAuthModal, setShowCloudAuthModal] = useState(false);
  const [verifySent, setVerifySent] = useState(false);

  // Cloud Firestore state (public read, zero login required)
  const [cloudBrands, setCloudBrands] = useState<BrandDoc[]>([]);
  const [cloudLoaded, setCloudLoaded] = useState(false);
  const [cloudTables, setCloudTables] = useState<Partial<Record<FormulaCode, FinancingTableDoc>>>(
    {}
  );
  const [cloudSettings, setCloudSettings] = useState<DealershipSettingsDoc>(DEFAULT_SETTINGS);
  const [loadingCloudTables, setLoadingCloudTables] = useState(false);

  // Local browser state (so anyone with the link can operate freely without auth)
  const [localStore, setLocalStore] = useState<LocalPortalStore>(() => loadLocalStore());

  // Navigation & UI state
  const [selectedBrandId, setSelectedBrandId] = useState<string>('fiat');
  const [activeView, setActiveView] = useState<ActiveView>('workspace');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [seedingFiat, setSeedingFiat] = useState(false);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const autoSeedAttemptedRef = useRef(false);

  const handleUpdateLocalStore = (updater: (prev: LocalPortalStore) => LocalPortalStore) => {
    setLocalStore((prev) => {
      const next = updater(prev);
      persistLocalStore(next);
      return next;
    });
  };

  // 1. Optional Firebase Auth listener (for Cloud Sync when F&I Manager chooses to connect)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setEmailVerified(Boolean(firebaseUser?.emailVerified));
      if (!firebaseUser) {
        setIsCloudAdmin(false);
        return;
      }

      try {
        if (firebaseUser.emailVerified) {
          await firebaseUser.getIdToken(true);
        }
        const adminFlag = await checkIsAdmin(firebaseUser);
        setIsCloudAdmin(adminFlag);
        if (firebaseUser.emailVerified) {
          await syncUserProfile(firebaseUser, adminFlag);
        }
      } catch (err) {
        console.error(err);
      }
    });
    return () => unsub();
  }, []);

  // 2. Public real-time Firestore subscription (starts immediately, no login required)
  useEffect(() => {
    const unsubBrands = subscribeBrands(
      (items) => {
        setCloudBrands(items);
        setCloudLoaded(true);
      },
      () => {
        // Fallback smoothly to built-in FIAT November 2026 + local storage if offline/unavailable
        setCloudLoaded(true);
      }
    );

    const unsubSettings = subscribeDealershipSettings((docData) => {
      setCloudSettings(docData);
    });

    return () => {
      unsubBrands();
      unsubSettings();
    };
  }, []);

  // 3. Auto-seed FIAT November 2026 to Cloud if F&I Manager is signed in and Cloud DB is empty
  useEffect(() => {
    if (
      isCloudAdmin &&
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
  }, [isCloudAdmin, cloudLoaded, cloudBrands.length]);

  // Merged view: Cloud Firestore + Built-in FIAT fallback + Local edits
  const brands = useMemo(() => mergeBrands(cloudBrands, localStore), [cloudBrands, localStore]);
  const settings = useMemo(
    () => mergeSettings(cloudSettings, localStore),
    [cloudSettings, localStore]
  );

  // Ensure selectedBrandId always points to an available brand
  useEffect(() => {
    if (brands.length > 0 && !brands.some((b) => b.id === selectedBrandId)) {
      setSelectedBrandId(brands[0].id);
    }
  }, [brands, selectedBrandId]);

  const selectedExistsInCloud = useMemo(
    () => cloudBrands.some((b) => b.id === selectedBrandId),
    [cloudBrands, selectedBrandId]
  );

  // 4. Public real-time tables subscription for the active cloud brand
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

  const brandTables = useMemo(
    () => mergeBrandTables(selectedBrandId, cloudTables, localStore, cloudBrands.length > 0),
    [selectedBrandId, cloudTables, localStore, cloudBrands.length]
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
      setIsCloudAdmin(adminFlag);
      await syncUserProfile(refreshed, adminFlag);
    }
  };

  const activeBrand = brands.find((b) => b.id === selectedBrandId) ?? null;

  const quotatoriLinks = [
    { label: 'Stellantis F.S.', url: settings.stellantisUrl },
    { label: 'Deutsche Bank', url: settings.deutscheBankUrl },
    { label: 'Insidea', url: settings.insideaUrl },
    { label: 'Schede Assicurative', url: settings.insuranceDriveUrl },
  ].filter((l) => Boolean(l.url));

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      <div className="p-4 flex-1 overflow-y-auto">
        <div className="flex items-center justify-between mb-3 px-2">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Brand Concessionaria
          </span>
          <button
            type="button"
            onClick={() => {
              setActiveView('admin');
              setMobileSidebarOpen(false);
            }}
            title="Aggiungi o gestisci brand"
            className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {brands.length === 0 ? (
          <div className="px-2 py-4 text-xs text-slate-500">Nessun brand attivo.</div>
        ) : (
          <div className="space-y-1">
            {brands.map((b) => {
              const isSelected = b.id === selectedBrandId && activeView === 'workspace';
              const total =
                (b.rowCounts?.L ?? 0) +
                (b.rowCounts?.V ?? 0) +
                (b.rowCounts?.D ?? 0) +
                (b.rowCounts?.E ?? 0);

              return (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => {
                    setSelectedBrandId(b.id);
                    setActiveView('workspace');
                    setMobileSidebarOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-lg transition-colors cursor-pointer flex items-center justify-between gap-2 ${
                    isSelected
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    <span
                      className="w-2 h-6 rounded-xs shrink-0"
                      style={{ backgroundColor: b.accentColor || '#B00014' }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="font-display font-bold text-xs tracking-wide truncate">
                        {b.name}
                      </div>
                      <div
                        className={`text-[11px] truncate ${
                          isSelected ? 'text-slate-300' : 'text-slate-400'
                        }`}
                      >
                        {b.periodLabel}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`font-mono text-[11px] tabular-nums shrink-0 ${
                      isSelected ? 'text-slate-300' : 'text-slate-400'
                    }`}
                  >
                    {total}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick Quotatori Links */}
      <div className="p-4 border-t border-slate-200 bg-[#F8FAFC]">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-2 mb-2">
          Quotatori Rapidi
        </p>
        <div className="space-y-1">
          {quotatoriLinks.map((item) => (
            <a
              key={item.label}
              href={item.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-md text-xs font-medium text-slate-700 hover:bg-white hover:text-[#B00014] transition-colors"
            >
              <span className="truncate">{item.label}</span>
              <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-60" />
            </a>
          ))}
        </div>

        <div className="mt-4 pt-3 border-t border-slate-200 px-2">
          <p className="text-xs font-semibold text-slate-800 truncate">
            {settings.dealershipName}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Portale F&amp;I · Accesso libero</p>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      {/* Top Bar — Strict 3-Zone Contract */}
      <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Title */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen((v) => !v)}
              aria-label="Apri menu brand"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer"
            >
              {mobileSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('workspace')}
              className="font-display font-extrabold text-base sm:text-lg tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Gruppo Palmucci F&amp;I
            </button>
          </div>

          {/* Zone 2: Clean single-line text nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveView('workspace')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b-2 ${
                activeView === 'workspace'
                  ? 'text-slate-950 border-[#B00014]'
                  : 'border-transparent hover:text-slate-950'
              }`}
            >
              Listini Brand
            </button>
            <button
              type="button"
              onClick={() => setActiveView('packages')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b-2 ${
                activeView === 'packages'
                  ? 'text-slate-950 border-[#B00014]'
                  : 'border-transparent hover:text-slate-950'
              }`}
            >
              Pacchetti Assicurativi
            </button>
            <button
              type="button"
              onClick={() => setActiveView('admin')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 border-b-2 ${
                activeView === 'admin'
                  ? 'text-slate-950 border-[#B00014]'
                  : 'border-transparent hover:text-slate-950'
              }`}
            >
              Gestione Excel
            </button>
            <a
              href={settings.stellantisUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="whitespace-nowrap shrink-0 hover:text-slate-950 transition-colors"
            >
              Stellantis F.S.
            </a>
            <a
              href={settings.deutscheBankUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="whitespace-nowrap shrink-0 hover:text-slate-950 transition-colors"
            >
              Deutsche Bank
            </a>
          </nav>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0">
            {activeView === 'admin' ? (
              <button
                type="button"
                onClick={() => setActiveView('workspace')}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:text-slate-950 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Torna ai Listini
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveView('admin')}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#B00014] hover:bg-[#930011] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Carica Excel
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Unverified email notice (shown only if someone voluntarily signed in with unverified email) */}
      {user && !emailVerified && (
        <div className="no-print bg-amber-50 border-b border-amber-200 px-6 py-2.5">
          <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Email <strong>{user.email}</strong> non ancora verificata per la sincronizzazione
                cloud.
              </span>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleResendVerification}
                className="font-semibold underline cursor-pointer"
              >
                {verifySent ? 'Email inviata' : 'Invia link di verifica'}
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
      <div className="flex-1 max-w-[1600px] w-full mx-auto flex relative">
        {/* Desktop Sidebar */}
        <aside className="no-print hidden lg:block w-64 shrink-0 bg-white border-r border-slate-200">
          <div className="sticky top-16 h-[calc(100vh-4rem)]">{renderSidebarContent()}</div>
        </aside>

        {/* Mobile Drawer Sidebar */}
        {mobileSidebarOpen && (
          <div className="no-print fixed inset-0 z-40 lg:hidden flex">
            <div
              className="fixed inset-0 bg-slate-900/40"
              onClick={() => setMobileSidebarOpen(false)}
            />
            <aside className="relative w-72 max-w-[85vw] bg-white h-full border-r border-slate-200 z-10">
              {renderSidebarContent()}
            </aside>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 print-full-width">
          {runtimeError && (
            <div className="no-print mb-5 p-4 rounded-lg bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
              <span className="break-words">{runtimeError}</span>
            </div>
          )}

          {/* Mobile View Switcher */}
          <div className="no-print md:hidden flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg mb-5">
            <button
              type="button"
              onClick={() => setActiveView('workspace')}
              className={`flex-1 py-2 text-xs font-semibold rounded-md cursor-pointer ${
                activeView === 'workspace' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Listini
            </button>
            <button
              type="button"
              onClick={() => setActiveView('packages')}
              className={`flex-1 py-2 text-xs font-semibold rounded-md cursor-pointer ${
                activeView === 'packages' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Pacchetti
            </button>
            <button
              type="button"
              onClick={() => setActiveView('admin')}
              className={`flex-1 py-2 text-xs font-semibold rounded-md cursor-pointer ${
                activeView === 'admin' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Excel
            </button>
          </div>

          {activeView === 'admin' ? (
            <AdminPanel
              brands={brands}
              initialBrandId={selectedBrandId}
              currentBrandTables={brandTables}
              settings={settings}
              isCloudAdmin={isCloudAdmin}
              currentUserEmail={user?.email || ''}
              localStore={localStore}
              onUpdateLocalStore={handleUpdateLocalStore}
              onOpenCloudAuth={() => setShowCloudAuthModal(true)}
              onCloudSignOut={() => signOut(auth)}
              onSelectBrand={setSelectedBrandId}
              onDoneNavigateToWorkspace={(bId) => {
                setSelectedBrandId(bId);
                setActiveView('workspace');
              }}
            />
          ) : activeView === 'packages' ? (
            <div className="space-y-6">
              <InsuranceLegend driveUrl={settings.insuranceDriveUrl} />
            </div>
          ) : seedingFiat ? (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
              <RefreshCw className="w-7 h-7 animate-spin text-[#B00014] mx-auto mb-3" />
              <h2 className="font-display text-lg font-bold text-slate-900">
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
              isAdmin={true}
              onOpenAdminImport={(bId) => {
                setSelectedBrandId(bId);
                setActiveView('admin');
              }}
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
              <FileSpreadsheet className="w-10 h-10 text-slate-400 mx-auto mb-3" />
              <h2 className="font-display text-xl font-bold text-slate-900">
                Nessun listino attivo
              </h2>
              <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
                Apri Gestione Excel per caricare un file mensile oppure ripristinare il listino
                FIAT Novembre 2026.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveView('admin')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#B00014] hover:bg-[#930011] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Apri Gestione Excel &amp; Brand
                </button>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Optional Cloud F&I Manager Sign-in Modal (only when requested from Gestione Excel) */}
      {showCloudAuthModal && (
        <AuthScreen
          onClose={() => setShowCloudAuthModal(false)}
          onAuthenticated={() => setRuntimeError(null)}
        />
      )}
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
