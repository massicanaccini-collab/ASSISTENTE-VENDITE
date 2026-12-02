import React from 'react';
import {
  ArrowRight,
  Bell,
  Calculator,
  CarFront,
  FileCheck2,
  FileSpreadsheet,
  Layers,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { SUITE_ROLE_META, isNuova4mCertifierEmail } from '../constants/packages';
import type { DiscountSummaryDoc, SuiteModuleView, UserProfileDoc } from '../types';
import { PalmucciLogo } from './BrandLogos';

interface SuiteHubProps {
  userProfile: UserProfileDoc;
  onSelectModule: (module: SuiteModuleView) => void;
  pendingUsersCount?: number;
  reopenedSummaries?: DiscountSummaryDoc[];
}

export const SuiteHub: React.FC<SuiteHubProps> = ({
  userProfile,
  onSelectModule,
  pendingUsersCount = 0,
  reopenedSummaries = [],
}) => {
  const isAdmin = userProfile.role === 'admin';
  const canUseNuovo = isAdmin || userProfile.allowedApps.includes('assistente_nuovo');
  const canUseUsato = isAdmin || userProfile.allowedApps.includes('assistente_usato');
  const canUseAssistente = canUseNuovo || canUseUsato;
  const canUseVgf =
    isAdmin ||
    userProfile.allowedApps.includes('certificazione_vgf') ||
    isNuova4mCertifierEmail(userProfile.email);
  const canUsePermuta = Boolean(userProfile.active);
  const canUseRiepilogoSconti = Boolean(userProfile.active);

  const roleMeta = SUITE_ROLE_META[userProfile.role];
  const assistenteScopeLabel =
    canUseNuovo && canUseUsato
      ? 'Nuovi, Km Zero & Veicoli d’Occasione'
      : canUseNuovo
        ? 'Reparto Veicoli Nuovi e Km Zero'
        : 'Reparto Veicoli d’Occasione';

  return (
    <div className="max-w-6xl mx-auto py-4 sm:py-8 space-y-8">
      {/* Executive Welcome Plate */}
      <section className="bg-[#0B1F42] rounded-2xl p-7 sm:p-9 text-white shadow-[0_10px_30px_rgba(11,31,66,0.14)] border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-3">
          <PalmucciLogo variant="dark" />
          <div className="pt-1">
            <p className="text-xs font-semibold text-slate-300">
              {userProfile.displayName} <span className="text-slate-500">·</span>{' '}
              <span className="text-white">{roleMeta?.label || userProfile.role}</span>{' '}
              <span className="text-slate-500">·</span> {userProfile.sede}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white mt-1.5">
              Gruppo Palmucci - Suite Operativa
            </h1>
            <p className="text-sm text-slate-300 mt-1.5 max-w-2xl leading-relaxed">
              Seleziona l’applicativo abilitato per il tuo profilo. Il tuo nominativo e i tuoi
              permessi sono già attivi automaticamente in ogni modulo senza ulteriori accessi.
            </p>
          </div>
        </div>

        <div className="shrink-0 hidden md:flex flex-col items-end text-right border-l border-white/15 pl-6">
          <span className="font-mono text-xs font-bold tracking-widest text-slate-300 uppercase">
            PRATO · PISTOIA · FIRENZE
          </span>
          <span className="text-xs text-slate-400 mt-1">
            Sessione unica attiva · {userProfile.email}
          </span>
        </div>
      </section>

      {/* Live Seller Notification Banner for Reopened Riepilogo Sconti */}
      {reopenedSummaries.length > 0 && (
        <section className="bg-orange-50 border-2 border-orange-400 rounded-2xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="font-display font-extrabold text-sm sm:text-base text-orange-950">
                {reopenedSummaries.length === 1
                  ? 'Notifica Back Office: 1 Riepilogo Sconti riaperto per correzione'
                  : `Notifica Back Office: ${reopenedSummaries.length} Riepiloghi Sconti riaperti per correzione`}
              </div>
              <p className="text-xs text-orange-900 leading-relaxed">
                <strong>{reopenedSummaries[0].protocollo}</strong> ({reopenedSummaries[0].marca}{' '}
                {reopenedSummaries[0].modello})
                {reopenedSummaries[0].reopenRequest?.note
                  ? ` — “${reopenedSummaries[0].reopenRequest.note}”`
                  : ''}
                {reopenedSummaries.length > 1
                  ? ` (+ altri ${reopenedSummaries.length - 1})`
                  : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSelectModule('riepilogo_sconti')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition-colors cursor-pointer shrink-0 shadow-sm"
          >
            <span>Apri e Correggi Ora</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>
      )}

      {/* Authorized Software Modules Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-extrabold text-[#0B1F42] tracking-tight">
              Applicativi Abilitati
            </h2>
            <p className="text-xs text-slate-500">
              Accedi direttamente agli strumenti configurati per il tuo profilo operativo.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Module 1: Assistente Vendite */}
          {canUseAssistente && (
            <button
              type="button"
              onClick={() => onSelectModule('assistente')}
              className="group text-left bg-white border border-slate-200/90 hover:border-[#0B1F42] rounded-2xl p-7 shadow-[0_2px_8px_rgba(11,31,66,0.05)] hover:shadow-[0_12px_28px_rgba(11,31,66,0.10)] transition-all duration-200 cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-4">
                  <div className="w-12 h-12 rounded-xl bg-[#0B1F42] text-white flex items-center justify-center shrink-0">
                    <Calculator className="w-6 h-6" />
                  </div>
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Modulo 01 · Finanziamenti
                  </span>
                </div>

                <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight mt-5">
                  Assistente Vendite
                </h3>
                <p className="text-xs font-semibold text-[#B00014] mt-1">{assistenteScopeLabel}</p>
                <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                  Consultazione listini finanziari mensili per{' '}
                  <strong className="text-[#0B1F42]">Dott. M. Palmucci S.p.A.</strong> e{' '}
                  <strong className="text-[#0B1F42]">Nuova 4M S.r.l.</strong> (Volvo, Mazda, DR,
                  EVO e Usato), calcolo anzianità, pacchetti assicurativi e quotatori convenzionati.
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="font-display font-bold text-sm text-[#0B1F42] group-hover:text-[#B00014] transition-colors">
                  Apri Assistente Vendite
                </span>
                <span className="w-9 h-9 rounded-lg bg-slate-100 group-hover:bg-[#B00014] text-[#0B1F42] group-hover:text-white flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </button>
          )}

          {/* Module 2: Certificazione Valore VGF */}
          {canUseVgf && (
            <button
              type="button"
              onClick={() => onSelectModule('vgf')}
              className="group text-left bg-white border border-slate-200/90 hover:border-[#B00014] rounded-2xl p-7 shadow-[0_2px_8px_rgba(11,31,66,0.05)] hover:shadow-[0_12px_28px_rgba(176,0,20,0.10)] transition-all duration-200 cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-4">
                  <div className="w-12 h-12 rounded-xl bg-[#B00014] text-white flex items-center justify-center shrink-0">
                    <FileCheck2 className="w-6 h-6" />
                  </div>
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Modulo 02 · Valore Futuro
                  </span>
                </div>

                <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight mt-5">
                  Certificazione Valore VGF
                </h3>
                <p className="text-xs font-semibold text-emerald-700 mt-1">
                  Doppia Firma Digitale · Resp. Nuovo &amp; Resp. Usato
                </p>
                <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                  Apertura pratiche VGF, verifica e rettifica importi, doppia validazione con firma
                  digitale, sollecito WhatsApp, congelamento Direzione e scarico certificato PDF.
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="font-display font-bold text-sm text-[#0B1F42] group-hover:text-[#B00014] transition-colors">
                  Apri Certificazione VGF
                </span>
                <span className="w-9 h-9 rounded-lg bg-slate-100 group-hover:bg-[#B00014] text-[#0B1F42] group-hover:text-white flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </button>
          )}

          {/* Module 3: Gestione e Certificazione Permuta (Accesso libero a tutti i venditori/utenti attivi) */}
          {canUsePermuta && (
            <button
              type="button"
              onClick={() => onSelectModule('permuta')}
              className="group text-left bg-white border border-slate-200/90 hover:border-[#0B1F42] rounded-2xl p-7 shadow-[0_2px_8px_rgba(11,31,66,0.05)] hover:shadow-[0_12px_28px_rgba(11,31,66,0.10)] transition-all duration-200 cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-4">
                  <div className="w-12 h-12 rounded-xl bg-emerald-700 text-white flex items-center justify-center shrink-0">
                    <CarFront className="w-6 h-6" />
                  </div>
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Modulo 03 · Permute
                  </span>
                </div>

                <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight mt-5">
                  Gestione e Certificazione Permuta
                </h3>
                <p className="text-xs font-semibold text-emerald-700 mt-1">
                  Accesso Libero Venditori · Certificazione Esclusiva Resp. Usato
                </p>
                <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                  Perizia permuta con mappatura danni, 9 foto, firma cliente, validazione esclusiva
                  del Responsabile Usato, blocco Direzione e certificato PDF post-certificazione.
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="font-display font-bold text-sm text-[#0B1F42] group-hover:text-[#B00014] transition-colors">
                  Apri Gestione Permuta
                </span>
                <span className="w-9 h-9 rounded-lg bg-slate-100 group-hover:bg-[#B00014] text-[#0B1F42] group-hover:text-white flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </button>
          )}

          {/* Module 4: Riepilogo Sconti Nuovo Km Zero (Certificato con Firma Digitale) */}
          {canUseRiepilogoSconti && (
            <button
              type="button"
              onClick={() => onSelectModule('riepilogo_sconti')}
              className="group text-left bg-white border border-slate-200/90 hover:border-[#0B1F42] rounded-2xl p-7 shadow-[0_2px_8px_rgba(11,31,66,0.05)] hover:shadow-[0_12px_28px_rgba(11,31,66,0.10)] transition-all duration-200 cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-4">
                  <div className="w-12 h-12 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-6 h-6" />
                  </div>
                  <div className="flex items-center gap-2">
                    {reopenedSummaries.length > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-orange-600 text-white text-[11px] font-bold">
                        <Bell className="w-3 h-3" />
                        <span>{reopenedSummaries.length} da correggere</span>
                      </span>
                    )}
                    <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Modulo 04 · Riepilogo Sconti
                    </span>
                  </div>
                </div>

                <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight mt-5">
                  Riepilogo Sconti Nuovo Km Zero
                </h3>
                <p className="text-xs font-semibold text-amber-700 mt-1">
                  Venditore → Back Office Palmucci / Nuova 4M → Certificazione (Nuovo + Ref. Usato)
                </p>
                <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                  Compilazione venditore, verifica/modifica o riapertura con nota dal Back Office,
                  certificazione digitale Resp. Vendite Nuovo (e Referente Usato se usato di valore)
                  e stampa PDF certificato.
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="font-display font-bold text-sm text-[#0B1F42] group-hover:text-[#B00014] transition-colors">
                  Apri Riepilogo Sconti
                </span>
                <span className="w-9 h-9 rounded-lg bg-slate-100 group-hover:bg-[#B00014] text-[#0B1F42] group-hover:text-white flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </button>
          )}
        </div>

        {!canUseAssistente && !canUseVgf && !canUsePermuta && !canUseRiepilogoSconti && (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center">
            <p className="font-display font-bold text-base text-[#0B1F42]">
              Nessun modulo ancora assegnato al tuo profilo
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Richiedi all’Amministratore della Suite l’abilitazione ai moduli di tua competenza.
            </p>
          </div>
        )}
      </section>

      {/* Admin-Only Governance Section */}
      {isAdmin && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
          <button
            type="button"
            onClick={() => onSelectModule('users')}
            className="group text-left bg-white border border-slate-200/90 hover:border-[#0B1F42] rounded-2xl p-6 shadow-[0_2px_8px_rgba(11,31,66,0.04)] hover:shadow-[0_10px_24px_rgba(11,31,66,0.08)] transition-all cursor-pointer flex items-center justify-between gap-4"
          >
            <div className="flex items-start gap-4 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Area Riservata Amministratore</span>
                </div>
                <h3 className="font-display text-lg font-extrabold text-[#0B1F42] mt-0.5">
                  Gestione Utenze &amp; Ruoli
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Autorizza email, assegna ruoli (Venditore, Resp. Nuovo/Usato, Titolare, Back
                  Office) e scegli quali moduli può aprire ciascun collaboratore.
                </p>
                {pendingUsersCount > 0 && (
                  <p className="text-xs font-bold text-[#B00014] mt-2">
                    {pendingUsersCount}{' '}
                    {pendingUsersCount === 1
                      ? 'nuova richiesta in attesa di abilitazione'
                      : 'nuove richieste in attesa di abilitazione'}
                  </p>
                )}
              </div>
            </div>
            <span className="w-9 h-9 rounded-lg bg-slate-100 group-hover:bg-[#0B1F42] text-[#0B1F42] group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
              <ArrowRight className="w-4 h-4" />
            </span>
          </button>

          <div className="bg-slate-50/90 border border-dashed border-slate-300 rounded-2xl p-6 flex items-start gap-4">
            <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center shrink-0">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <div className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Architettura Modulare Pronta
              </div>
              <h3 className="font-display text-lg font-bold text-slate-700 mt-0.5">
                Spazio Futuri Applicativi
              </h3>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                La Suite Madre è predisposta per integrare direttamente ulteriori programmi interni
                condividendo la stessa anagrafica utenze, l’accesso unico SSO e gli stessi ruoli.
              </p>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
