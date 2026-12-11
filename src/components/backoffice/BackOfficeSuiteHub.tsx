import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  FileSpreadsheet,
  Headphones,
  Landmark,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import { SUITE_ROLE_META } from '../../constants/packages';
import {
  BO_SALE_COMPANY_META,
  canEditBackOfficeSales,
  getAllowedBackOfficeSaleCompanies,
  isFiManagerUser,
} from '../../services/backOfficeSalesService';
import type { UserProfileDoc } from '../../types';
import { BackOfficeBdcWorkspace } from './BackOfficeBdcWorkspace';
import { BackOfficeCampaignsCollectionWorkspace } from './BackOfficeCampaignsCollectionWorkspace';
import { BackOfficeFiWorkspace } from './BackOfficeFiWorkspace';
import { BackOfficeImmatricolatoWorkspace } from './BackOfficeImmatricolatoWorkspace';
import { BackOfficeReportsWorkspace } from './BackOfficeReportsWorkspace';
import { BackOfficeSalesWorkspace } from './BackOfficeSalesWorkspace';

export type BackOfficeSuiteSection =
  | 'hub'
  | 'contratti_venduto'
  | 'contratti_immatricolato'
  | 'contratti_campagne'
  | 'contratti_report'
  | 'fi_venduto'
  | 'fi_fatturato'
  | 'fi_insidea'
  | 'bdc';

interface BackOfficeSuiteHubProps {
  userProfile: UserProfileDoc;
  resetSignal?: number;
}

export const BackOfficeSuiteHub: React.FC<BackOfficeSuiteHubProps> = ({
  userProfile,
  resetSignal = 0,
}) => {
  const isReferenteBdc = userProfile.role === 'referente_bdc';
  const isDirettoreAmministrativo = userProfile.role === 'direttore_amministrativo';

  const [activeSection, setActiveSection] = useState<BackOfficeSuiteSection>(() => {
    if (isReferenteBdc) return 'bdc';
    if (isDirettoreAmministrativo) return 'contratti_report';
    return 'hub';
  });

  // Enforce role-locked section if profile switches dynamically
  useEffect(() => {
    if (isReferenteBdc) {
      setActiveSection('bdc');
    } else if (isDirettoreAmministrativo) {
      setActiveSection('contratti_report');
    }
  }, [isReferenteBdc, isDirettoreAmministrativo]);

  // Return to the 3-platform hub (or locked section) whenever the user re-clicks SUITE REPARTO BACK OFFICE
  useEffect(() => {
    if (resetSignal > 0) {
      if (isReferenteBdc) {
        setActiveSection('bdc');
      } else if (isDirettoreAmministrativo) {
        setActiveSection('contratti_report');
      } else {
        setActiveSection('hub');
      }
    }
  }, [resetSignal, isReferenteBdc, isDirettoreAmministrativo]);

  const allowedCompanies = useMemo(
    () => getAllowedBackOfficeSaleCompanies(userProfile),
    [userProfile]
  );
  const canEditPlatform1 = useMemo(() => canEditBackOfficeSales(userProfile), [userProfile]);
  const isFiManager = useMemo(() => isFiManagerUser(userProfile), [userProfile]);
  const roleLabel = SUITE_ROLE_META[userProfile.role]?.label || userProfile.role;
  const companiesText = allowedCompanies
    .map((c) => BO_SALE_COMPANY_META[c].shortLabel)
    .join(' · ');

  // ---------------------------------------------------------------------------
  // STRICT LOCK 1: Referente BDC -> ONLY 3° Gestione BDC
  // ---------------------------------------------------------------------------
  if (isReferenteBdc) {
    return (
      <div className="space-y-4">
        <div className="max-w-[1640px] mx-auto bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0B1F42]">
              <Headphones className="w-3.5 h-3.5 text-[#B00014]" />
              <span>Suite Reparto Back Office</span>
            </span>
            <span className="text-slate-300" aria-hidden="true">
              /
            </span>
            <span className="text-xs font-bold text-[#0B1F42]">3° Gestione BDC</span>
          </div>
          <span className="text-[11px] font-semibold text-slate-600">
            Profilo Referente BDC · Accesso dedicato alla piattaforma BDC
          </span>
        </div>
        <BackOfficeBdcWorkspace userProfile={userProfile} />
      </div>
    );
  }

  // ---------------------------------------------------------------------------
  // STRICT LOCK 2: Direttore Amministrativo -> ONLY Report & Statistiche (All Departments, Read-Only)
  // ---------------------------------------------------------------------------
  if (isDirettoreAmministrativo) {
    return (
      <div className="space-y-4">
        <div className="max-w-[1640px] mx-auto bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0B1F42]">
              <BarChart3 className="w-3.5 h-3.5 text-[#B00014]" />
              <span>Suite Reparto Back Office</span>
            </span>
            <span className="text-slate-300" aria-hidden="true">
              /
            </span>
            <span className="text-xs font-bold text-[#0B1F42]">
              Report &amp; Statistiche — Tutti i Reparti ({companiesText})
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
            <Lock className="w-3.5 h-3.5 text-slate-400" />
            <span>Direttore Amministrativo · Consultazione e Reportistica (sola lettura)</span>
          </span>
        </div>
        <BackOfficeReportsWorkspace userProfile={userProfile} />
      </div>
    );
  }

  const sectionBreadcrumb = useMemo(() => {
    switch (activeSection) {
      case 'contratti_venduto':
        return { platform: '1° Gestione Contratti Back Office', sub: 'a) Venduto' };
      case 'contratti_immatricolato':
        return { platform: '1° Gestione Contratti Back Office', sub: 'b) Immatricolato' };
      case 'contratti_campagne':
        return {
          platform: '1° Gestione Contratti Back Office',
          sub: 'c) Incasso Campagne e Premi',
        };
      case 'contratti_report':
        return {
          platform: '1° Gestione Contratti Back Office',
          sub: 'd) Report & Statistiche',
        };
      case 'fi_venduto':
        return { platform: '2° Gestione Finanziamenti F.&I. Manager', sub: 'a) Venduto' };
      case 'fi_fatturato':
        return { platform: '2° Gestione Finanziamenti F.&I. Manager', sub: 'b) Fatturato' };
      case 'fi_insidea':
        return { platform: '2° Gestione Finanziamenti F.&I. Manager', sub: 'c) Polizze Insidea' };
      case 'bdc':
        return { platform: '3° Gestione BDC', sub: null };
      default:
        return null;
    }
  }, [activeSection]);

  if (activeSection !== 'hub') {
    const isContratti =
      activeSection === 'contratti_venduto' ||
      activeSection === 'contratti_immatricolato' ||
      activeSection === 'contratti_campagne' ||
      activeSection === 'contratti_report';
    const isFi =
      activeSection === 'fi_venduto' ||
      activeSection === 'fi_fatturato' ||
      activeSection === 'fi_insidea';

    return (
      <div className="space-y-4">
        {/* Persistent Back Office Suite Sub-Navigation Bar */}
        <div className="max-w-[1640px] mx-auto bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setActiveSection('hub')}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B1F42] hover:text-[#B00014] transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Suite Reparto Back Office</span>
            </button>
            {sectionBreadcrumb && (
              <>
                <span className="text-slate-300" aria-hidden="true">
                  /
                </span>
                <span className="text-xs font-semibold text-slate-600 truncate">
                  {sectionBreadcrumb.platform}
                </span>
                {sectionBreadcrumb.sub && (
                  <>
                    <span className="text-slate-300" aria-hidden="true">
                      /
                    </span>
                    <span className="text-xs font-bold text-[#0B1F42] truncate">
                      {sectionBreadcrumb.sub}
                    </span>
                  </>
                )}
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isContratti && (
              <div className="inline-flex flex-wrap items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setActiveSection('contratti_venduto')}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                    activeSection === 'contratti_venduto'
                      ? 'bg-[#0B1F42] text-white'
                      : 'text-slate-600 hover:text-[#0B1F42]'
                  }`}
                >
                  a) Venduto
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('contratti_immatricolato')}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                    activeSection === 'contratti_immatricolato'
                      ? 'bg-[#0B1F42] text-white'
                      : 'text-slate-600 hover:text-[#0B1F42]'
                  }`}
                >
                  b) Immatricolato
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('contratti_campagne')}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                    activeSection === 'contratti_campagne'
                      ? 'bg-[#0B1F42] text-white'
                      : 'text-slate-600 hover:text-[#0B1F42]'
                  }`}
                >
                  c) Incasso Campagne e Premi
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('contratti_report')}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                    activeSection === 'contratti_report'
                      ? 'bg-[#0B1F42] text-white'
                      : 'text-slate-600 hover:text-[#0B1F42]'
                  }`}
                >
                  d) Report &amp; Statistiche
                </button>
              </div>
            )}

            {isFi && (
              <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setActiveSection('fi_venduto')}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                    activeSection === 'fi_venduto'
                      ? 'bg-[#0B1F42] text-white'
                      : 'text-slate-600 hover:text-[#0B1F42]'
                  }`}
                >
                  a) Venduto
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('fi_fatturato')}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                    activeSection === 'fi_fatturato'
                      ? 'bg-[#0B1F42] text-white'
                      : 'text-slate-600 hover:text-[#0B1F42]'
                  }`}
                >
                  b) Fatturato
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSection('fi_insidea')}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer ${
                    activeSection === 'fi_insidea'
                      ? 'bg-[#0B1F42] text-white'
                      : 'text-slate-600 hover:text-[#0B1F42]'
                  }`}
                >
                  c) Polizze Insidea
                </button>
              </div>
            )}

            {/* Quick cross-platform links */}
            <div className="hidden xl:flex items-center gap-3 pl-2 ml-1 border-l border-slate-200 text-xs">
              {!isContratti && (
                <button
                  type="button"
                  onClick={() => setActiveSection('contratti_venduto')}
                  className="font-semibold text-slate-500 hover:text-[#0B1F42] transition-colors cursor-pointer"
                >
                  1° Contratti
                </button>
              )}
              {!isFi && (
                <button
                  type="button"
                  onClick={() => setActiveSection('fi_venduto')}
                  className="font-semibold text-slate-500 hover:text-[#0B1F42] transition-colors cursor-pointer"
                >
                  2° Finanziamenti F.&amp;I.
                </button>
              )}
              {activeSection !== 'bdc' && (
                <button
                  type="button"
                  onClick={() => setActiveSection('bdc')}
                  className="font-semibold text-slate-500 hover:text-[#0B1F42] transition-colors cursor-pointer"
                >
                  3° Gestione BDC
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Active Platform Content */}
        {activeSection === 'contratti_venduto' && (
          <BackOfficeSalesWorkspace userProfile={userProfile} />
        )}
        {activeSection === 'contratti_immatricolato' && (
          <BackOfficeImmatricolatoWorkspace userProfile={userProfile} />
        )}
        {activeSection === 'contratti_campagne' && (
          <BackOfficeCampaignsCollectionWorkspace userProfile={userProfile} />
        )}
        {activeSection === 'contratti_report' && (
          <BackOfficeReportsWorkspace userProfile={userProfile} />
        )}
        {activeSection === 'fi_venduto' && (
          <BackOfficeFiWorkspace
            userProfile={userProfile}
            mode="venduto"
            onChangeMode={(m) =>
              setActiveSection(
                m === 'venduto' ? 'fi_venduto' : m === 'fatturato' ? 'fi_fatturato' : 'fi_insidea'
              )
            }
          />
        )}
        {activeSection === 'fi_fatturato' && (
          <BackOfficeFiWorkspace
            userProfile={userProfile}
            mode="fatturato"
            onChangeMode={(m) =>
              setActiveSection(
                m === 'venduto' ? 'fi_venduto' : m === 'fatturato' ? 'fi_fatturato' : 'fi_insidea'
              )
            }
          />
        )}
        {activeSection === 'fi_insidea' && (
          <BackOfficeFiWorkspace
            userProfile={userProfile}
            mode="insidea"
            onChangeMode={(m) =>
              setActiveSection(
                m === 'venduto' ? 'fi_venduto' : m === 'fatturato' ? 'fi_fatturato' : 'fi_insidea'
              )
            }
          />
        )}
        {activeSection === 'bdc' && <BackOfficeBdcWorkspace userProfile={userProfile} />}
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto py-2 sm:py-6 space-y-7">
      {/* Executive Header */}
      <section className="bg-gradient-to-br from-[#0B1F42] via-[#132E5E] to-[#1A1033] rounded-2xl p-6 sm:p-8 text-white border border-slate-800 shadow-[0_10px_30px_rgba(11,31,66,0.18)]">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-13 h-13 rounded-2xl bg-white/12 border border-white/20 flex items-center justify-center shrink-0">
              <svg
                viewBox="0 0 36 36"
                className="w-8 h-8"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <rect x="3" y="4" width="30" height="28" rx="5" fill="#FFFFFF" fillOpacity="0.14" stroke="#FFFFFF" strokeWidth="2" />
                <path d="M3 12H33" stroke="#FFFFFF" strokeWidth="1.8" />
                <path d="M13 12V32" stroke="#FFFFFF" strokeWidth="1.8" />
                <rect x="17" y="16" width="11" height="3.5" rx="1.2" fill="#E11D48" />
                <rect x="17" y="22.5" width="7.5" height="3" rx="1.2" fill="#38BDF8" />
              </svg>
            </div>
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-slate-300">
                {userProfile.displayName} <span aria-hidden="true">·</span> {roleLabel}
                {companiesText ? (
                  <>
                    <span aria-hidden="true"> · </span>
                    {companiesText}
                  </>
                ) : null}
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                Suite Reparto Back Office
              </h1>
              <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">
                Seleziona la piattaforma operativa dedicata a contratti, immatricolazioni,
                finanziamenti F.&amp;I. Manager o attività BDC.
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-300 md:text-right shrink-0">
            <div className="font-semibold text-white">
              {canEditPlatform1
                ? '1° Contratti: gestione operativa abilitata'
                : '1° Contratti: sola consultazione'}
            </div>
            <div className="text-slate-300/90 mt-0.5">
              {isFiManager
                ? '2° F&I Manager: sezione operativa sbloccata'
                : '2° F&I Manager: riservata a F&I Manager'}
            </div>
          </div>
        </div>
      </section>

      {/* 3 Platforms Grid */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 1° GESTIONE CONTRATTI BACK OFFICE */}
        <article className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-xs font-bold text-[#B00014]">1° PIATTAFORMA</span>
              <FileSpreadsheet className="w-5 h-5 text-[#0B1F42]" />
            </div>
            <h2 className="font-display text-lg font-extrabold text-[#0B1F42] leading-snug">
              1° GESTIONE CONTRATTI BACK OFFICE
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Inserimento vendite con numerazione contratto automatica, gestione permute, OCF,
              targature / CCF e controllo campagne e ripianamenti Casa Madre.
            </p>
            <div
              className={`rounded-xl px-3 py-2 text-[11px] font-semibold flex items-center gap-2 ${
                canEditPlatform1
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                  : 'bg-slate-50 border border-slate-200 text-slate-600'
              }`}
            >
              {canEditPlatform1 ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>Gestione operativa abilitata ({companiesText})</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  <span>
                    Gestione esclusiva Back Office Palmucci (operatori abilitati) e Back Office
                    Nuova 4M
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="space-y-2.5 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setActiveSection('contratti_venduto')}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#0B1F42] hover:bg-[#132E5E] text-white text-left transition-colors cursor-pointer group"
            >
              <div>
                <div className="text-xs font-extrabold tracking-wide">a) VENDUTO</div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  Registro contratti, vendite e campagne Back Office
                </div>
              </div>
              <ArrowRight className="w-4 h-4 shrink-0 text-white/80 group-hover:translate-x-0.5 transition-transform" />
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('contratti_immatricolato')}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white hover:border-[#0B1F42] text-[#0B1F42] text-left transition-colors cursor-pointer group"
            >
              <div>
                <div className="text-xs font-extrabold tracking-wide">b) IMMATRICOLATO</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Dati immatricolazione: CCF, Data CCF, Targa e Telaio
                </div>
              </div>
              <ArrowRight className="w-4 h-4 shrink-0 text-slate-400 group-hover:text-[#0B1F42] group-hover:translate-x-0.5 transition-transform" />
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('contratti_campagne')}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white hover:border-[#0B1F42] text-[#0B1F42] text-left transition-colors cursor-pointer group"
            >
              <div>
                <div className="text-xs font-extrabold tracking-wide">
                  c) INCASSO CAMPAGNE E PREMI
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Ricerca contratto e incassi multipli di campagne e premi
                </div>
              </div>
              <ArrowRight className="w-4 h-4 shrink-0 text-slate-400 group-hover:text-[#0B1F42] group-hover:translate-x-0.5 transition-transform" />
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('contratti_report')}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white hover:border-[#0B1F42] text-[#0B1F42] text-left transition-colors cursor-pointer group"
            >
              <div>
                <div className="text-xs font-extrabold tracking-wide">
                  d) REPORT &amp; STATISTICHE
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Analisi venduto, immatricolato, brand, venditori e campagne
                </div>
              </div>
              <ArrowRight className="w-4 h-4 shrink-0 text-slate-400 group-hover:text-[#0B1F42] group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </article>

        {/* 2° GESTIONE FINANZIAMENTI F.&I. MANAGER */}
        <article className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-xs font-bold text-[#B00014]">2° PIATTAFORMA</span>
              <Landmark className="w-5 h-5 text-[#0B1F42]" />
            </div>
            <h2 className="font-display text-lg font-extrabold text-[#0B1F42] leading-snug">
              2° GESTIONE FINANZIAMENTI F.&amp;I. MANAGER
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Controllo e gestione pratiche Rateali, Leasing e Noleggio, servizi assicurativi
              abbinati e remuneratività finanziaria.
            </p>
          </div>

          <div className="space-y-2.5 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setActiveSection('fi_venduto')}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white hover:border-[#0B1F42] text-[#0B1F42] text-left transition-colors cursor-pointer group"
            >
              <div>
                <div className="text-xs font-extrabold tracking-wide">a) VENDUTO</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Contratti Rateali, Leasing e Noleggio acquisiti
                </div>
              </div>
              <ArrowRight className="w-4 h-4 shrink-0 text-slate-400 group-hover:text-[#0B1F42] group-hover:translate-x-0.5 transition-transform" />
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('fi_fatturato')}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white hover:border-[#0B1F42] text-[#0B1F42] text-left transition-colors cursor-pointer group"
            >
              <div>
                <div className="text-xs font-extrabold tracking-wide">b) FATTURATO</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Pratiche finanziarie liquidate, protocolli e scadenze
                </div>
              </div>
              <ArrowRight className="w-4 h-4 shrink-0 text-slate-400 group-hover:text-[#0B1F42] group-hover:translate-x-0.5 transition-transform" />
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('fi_insidea')}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-white hover:border-emerald-700 text-[#0B1F42] text-left transition-colors cursor-pointer group"
            >
              <div>
                <div className="text-xs font-extrabold tracking-wide text-emerald-950">
                  c) POLIZZE INSIDEA
                </div>
                <div className="text-[11px] text-emerald-800/90 mt-0.5">
                  Attivazioni Rateali &amp; Contanti, rinnovi Flexy e Fatturato Insidea
                </div>
              </div>
              <ArrowRight className="w-4 h-4 shrink-0 text-emerald-600 group-hover:text-emerald-800 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </article>

        {/* 3° GESTIONE BDC */}
        <article className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <span className="font-mono text-xs font-bold text-[#B00014]">3° PIATTAFORMA</span>
              <Headphones className="w-5 h-5 text-[#0B1F42]" />
            </div>
            <h2 className="font-display text-lg font-extrabold text-[#0B1F42] leading-snug">
              3° GESTIONE BDC
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              Business Development Center: gestione lead, appuntamenti showroom, recall clienti e
              raccordo diretto con le vendite registrate in Back Office.
            </p>
          </div>

          <div className="pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setActiveSection('bdc')}
              className="w-full flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-white hover:border-[#0B1F42] text-[#0B1F42] text-left transition-colors cursor-pointer group"
            >
              <div>
                <div className="text-xs font-extrabold tracking-wide">APRI GESTIONE BDC</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Panoramica BDC e raccordo contratti mese
                </div>
              </div>
              <ArrowRight className="w-4 h-4 shrink-0 text-slate-400 group-hover:text-[#0B1F42] group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </article>
      </section>
    </div>
  );
};
