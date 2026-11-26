import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signOut, type User } from 'firebase/auth';
import {
  AlertTriangle,
  ExternalLink,
  FileSpreadsheet,
  LogOut,
  Menu,
  Plus,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { AdminPanel } from './components/AdminPanel';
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
import type { BrandDoc, DealershipSettingsDoc, FinancingTableDoc, FormulaCode } from './types';

type ActiveView = 'workspace' | 'packages' | 'admin';

function PortalShell() {
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [brands, setBrands] = useState<BrandDoc[]>([]);
  const [brandsLoaded, setBrandsLoaded] = useState(false);
  const [selectedBrandId, setSelectedBrandId] = useState<string>('');
  const [brandTables, setBrandTables] = useState<Partial<Record<FormulaCode, FinancingTableDoc>>>(
    {}
  );
  const [loadingTables, setLoadingTables] = useState(false);
  const [settings, setSettings] = useState<DealershipSettingsDoc>(DEFAULT_SETTINGS);

  const [activeView, setActiveView] = useState<ActiveView>('workspace');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [seedingFiat, setSeedingFiat] = useState(false);
  const [verifySent, setVerifySent] = useState(false);
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const autoSeedAttemptedRef = useRef(false);

  // 1. Authentication listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      setEmailVerified(Boolean(firebaseUser?.emailVerified));
      setRuntimeError(null);
      if (!firebaseUser) {
        setIsAdmin(false);
        setBrands([]);
        setBrandsLoaded(false);
        setBrandTables({});
        setSelectedBrandId('');
        setAuthReady(true);
        return;
      }

      try {
        if (firebaseUser.emailVerified) {
          await firebaseUser.getIdToken(true);
        }
        const adminFlag = await checkIsAdmin(firebaseUser);
        setIsAdmin(adminFlag);
        if (firebaseUser.emailVerified) {
          await syncUserProfile(firebaseUser, adminFlag);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  // 2. Real-time brands & dealership settings subscription (only when authenticated)
  useEffect(() => {
    if (!authReady || !user) return;

    const unsubBrands = subscribeBrands(
      (items) => {
        setBrands(items);
        setBrandsLoaded(true);
        setSelectedBrandId((prev) => {
          if (prev && items.some((b) => b.id === prev)) return prev;
          return items[0]?.id || '';
        });
      },
      (err) => setRuntimeError(err.message)
    );

    const unsubSettings = subscribeDealershipSettings((docData) => {
      setSettings(docData);
    });

    return () => {
      unsubBrands();
      unsubSettings();
    };
  }, [authReady, user]);

  // 3. Auto-seed FIAT November 2026 on first admin login if database is empty
  useEffect(() => {
    if (
      authReady &&
      user &&
      isAdmin &&
      brandsLoaded &&
      brands.length === 0 &&
      !autoSeedAttemptedRef.current
    ) {
      autoSeedAttemptedRef.current = true;
      setSeedingFiat(true);
      seedFiatNovember2026()
        .catch((err) => setRuntimeError(err instanceof Error ? err.message : String(err)))
        .finally(() => setSeedingFiat(false));
    }
  }, [authReady, user, isAdmin, brandsLoaded, brands.length]);

  // 4. Real-time tables subscription for the active brand
  useEffect(() => {
    if (!authReady || !user || !selectedBrandId) {
      setBrandTables({});
      return;
    }

    setLoadingTables(true);
    const unsub = subscribeBrandTables(
      selectedBrandId,
      (tablesMap) => {
        setBrandTables(tablesMap);
        setLoadingTables(false);
      },
      (err) => {
        setRuntimeError(err.message);
        setLoadingTables(false);
      }
    );

    return () => unsub();
  }, [authReady, user, selectedBrandId]);

  const handleManualSeedFiat = async () => {
    setSeedingFiat(true);
    setRuntimeError(null);
    try {
      await seedFiatNovember2026();
    } catch (err) {
      setRuntimeError(err instanceof Error ? err.message : String(err));
    } finally {
      setSeedingFiat(false);
    }
  };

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
      setIsAdmin(adminFlag);
      await syncUserProfile(refreshed, adminFlag);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
          <RefreshCw className="w-4 h-4 animate-spin text-[#B00014]" />
          Avvio portale Gruppo Palmucci F&amp;I...
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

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
          {isAdmin && (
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
          )}
        </div>

        {!brandsLoaded ? (
          <div className="space-y-2 px-2">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-11 bg-slate-100 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : brands.length === 0 ? (
          <div className="px-2 py-4 text-xs text-slate-500">
            Nessun brand attivo.
          </div>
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
            {user.displayName || user.email}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {isAdmin ? 'F&I Manager' : 'Venditore'}
          </p>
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
            {isAdmin && (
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
            )}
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
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:text-slate-950 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Esci
            </button>
          </div>
        </div>
      </header>

      {/* Unverified email notice (for Email/Password signups) */}
      {!emailVerified && (
        <div className="no-print bg-amber-50 border-b border-amber-200 px-6 py-2.5">
          <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Email <strong>{user.email}</strong> non ancora verificata. Controlla la casella di posta per abilitare il profilo completo e i permessi di modifica.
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
            {isAdmin && (
              <button
                type="button"
                onClick={() => setActiveView('admin')}
                className={`flex-1 py-2 text-xs font-semibold rounded-md cursor-pointer ${
                  activeView === 'admin' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Excel
              </button>
            )}
          </div>

          {activeView === 'admin' && isAdmin ? (
            <AdminPanel
              brands={brands}
              initialBrandId={selectedBrandId}
              currentBrandTables={brandTables}
              settings={settings}
              currentUserEmail={user.email || ''}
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
                Caricamento listino FIAT Novembre 2026 in corso...
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Importazione delle 1.025 configurazioni (Lineare, VGF, Flex Steps e Leasing) nel database cloud.
              </p>
            </div>
          ) : !brandsLoaded ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="h-8 w-56 bg-slate-100 rounded animate-pulse" />
              <div className="grid grid-cols-4 gap-3">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-20 bg-slate-100 rounded-lg animate-pulse" />
                ))}
              </div>
              <div className="h-32 bg-slate-100 rounded-lg animate-pulse" />
            </div>
          ) : activeBrand ? (
            <FinancingWorkspace
              brand={activeBrand}
              tables={brandTables}
              loadingTables={loadingTables}
              settings={settings}
              isAdmin={isAdmin}
              onOpenAdminImport={(bId) => {
                setSelectedBrandId(bId);
                setActiveView('admin');
              }}
            />
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
              <FileSpreadsheet className="w-10 h-10 text-slate-400 mx-auto mb-3" />
              <h2 className="font-display text-xl font-bold text-slate-900">
                Nessun listino ancora pubblicato
              </h2>
              <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto">
                {isAdmin
                  ? 'Carica subito il listino FIAT Novembre 2026 dal file allegato oppure importa un file Excel mensile per i brand della concessionaria.'
                  : 'L’F&I Manager non ha ancora pubblicato i listini mensili. Riprova tra qualche istante.'}
              </p>
              {isAdmin && (
                <div className="mt-6 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleManualSeedFiat}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#B00014] hover:bg-[#930011] text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Carica FIAT Novembre 2026
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('admin')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Apri Gestione Excel &amp; Brand
                  </button>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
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
