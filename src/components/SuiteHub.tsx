import React from 'react';
import {
  ArrowRight,
  Bell,
  Calculator,
  CarFront,
  ClipboardList,
  FileCheck2,
  FileSpreadsheet,
  Layers,
  Mail,
  ShieldCheck,
  Target,
  Users,
} from 'lucide-react';
import {
  SUITE_ROLE_META,
  getUserFiPerformanceScope,
  isNuova4mCertifierEmail,
} from '../constants/packages';
import type {
  SuiteNotificationItem,
  SuiteNotificationModuleCounts,
} from '../hooks/useSuiteNotifications';
import { canUserManageBackOfficeMessages } from '../services/backOfficeMessageService';
import { canAccessBackOfficeSales } from '../services/backOfficeSalesService';
import type {
  BackOfficeMessageDoc,
  DiscountSummaryDoc,
  SuiteModuleView,
  UserProfileDoc,
} from '../types';
import { PalmucciLogo } from './BrandLogos';

interface SuiteHubProps {
  userProfile: UserProfileDoc;
  onSelectModule: (module: SuiteModuleView) => void;
  pendingUsersCount?: number;
  reopenedSummaries?: DiscountSummaryDoc[];
  unreadBackOfficeMessages?: BackOfficeMessageDoc[];
  notifications?: SuiteNotificationItem[];
  actionCount?: number;
  unreadNewsCount?: number;
  moduleCounts?: SuiteNotificationModuleCounts;
  onMarkNotificationRead?: (signature: string) => void;
  onMarkAllNewsRead?: () => void;
}

export const SuiteHub: React.FC<SuiteHubProps> = ({
  userProfile,
  onSelectModule,
  pendingUsersCount = 0,
  reopenedSummaries = [],
  unreadBackOfficeMessages = [],
  moduleCounts = {
    riepilogo_sconti: 0,
    gestione_finanziamenti: 0,
    bo_messages: 0,
    vgf: 0,
    permuta: 0,
    users: 0,
  },
}) => {
  const isAdmin = userProfile.role === 'admin';
  const isDirettoreAmministrativoNuova4m = userProfile.role === 'direttore_amministrativo_nuova4m';
  const isDirettoreAmministrativo =
    userProfile.role === 'direttore_amministrativo' || isDirettoreAmministrativoNuova4m;
  const isReferenteBdc = userProfile.role === 'referente_bdc';
  const isAddettoRitiroPermute = userProfile.role === 'addetto_ritiro_permute';
  const canUseNuovo =
    !isReferenteBdc &&
    !isAddettoRitiroPermute &&
    (isAdmin || isDirettoreAmministrativo || userProfile.allowedApps.includes('assistente_nuovo'));
  const canUseUsato =
    !isReferenteBdc &&
    !isAddettoRitiroPermute &&
    (isAdmin || isDirettoreAmministrativo || userProfile.allowedApps.includes('assistente_usato'));
  const canUseAssistente = canUseNuovo || canUseUsato;
  const canUseGestioneFinanziamenti =
    !isReferenteBdc && !isAddettoRitiroPermute && Boolean(userProfile.active);
  const canUseVgf =
    !isReferenteBdc &&
    !isAddettoRitiroPermute &&
    (isAdmin ||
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
      isNuova4mCertifierEmail(userProfile.email));
  const canUsePermuta = !isReferenteBdc && Boolean(userProfile.active);
  const canUseRiepilogoSconti =
    !isReferenteBdc && !isAddettoRitiroPermute && Boolean(userProfile.active);
  const canUseBackOfficeMessages =
    !isReferenteBdc && !isAddettoRitiroPermute && Boolean(userProfile.active);
  const fiPerfScope = getUserFiPerformanceScope(userProfile);
  const canUseFiPerformance = fiPerfScope !== 'NONE';
  const isBackOfficeMessageManager = canUserManageBackOfficeMessages(userProfile);
  const canUseBackOfficeSales = canAccessBackOfficeSales(userProfile);
  const hasAnyStandardModule =
    canUseAssistente ||
    canUseGestioneFinanziamenti ||
    canUseFiPerformance ||
    canUseVgf ||
    canUsePermuta ||
    canUseRiepilogoSconti ||
    canUseBackOfficeMessages;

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
              {isAddettoRitiroPermute
                ? 'Profilo Addetto Ritiro Permute attivo: consultazione in sola lettura riservata esclusivamente alle permute certificate.'
                : isReferenteBdc
                  ? 'Profilo Referente BDC attivo: accedi direttamente alla piattaforma dedicata 3° Gestione BDC nella Suite Reparto Back Office.'
                  : isDirettoreAmministrativoNuova4m
                    ? 'Profilo Direttore Amministrativo Nuova 4M S.r.l.: consultazione in sola lettura riservata esclusivamente a Nuova 4M S.r.l. e accesso a Report & Statistiche Nuova 4M.'
                    : isDirettoreAmministrativo
                      ? 'Profilo Direttore Amministrativo Palmucci S.p.A.: consultazione integrale in sola lettura su Palmucci S.p.A., Palmucci S.r.l. e Nuova 4M S.r.l., con accesso a Report & Statistiche Back Office.'
                      : 'Seleziona l’applicativo abilitato per il tuo profilo. Il tuo nominativo e i tuoi permessi sono già attivi automaticamente in ogni modulo senza ulteriori accessi.'}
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
      {!isReferenteBdc && !isAddettoRitiroPermute && reopenedSummaries.length > 0 && (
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

      {/* Live Seller Notification Banner for Unread Back Office Messages */}
      {!isReferenteBdc && !isAddettoRitiroPermute && unreadBackOfficeMessages.length > 0 && (
        <section className="bg-red-50/90 border-2 border-[#B00014]/60 rounded-2xl p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[#B00014] text-white flex items-center justify-center shrink-0">
              <Mail className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="font-display font-extrabold text-sm sm:text-base text-[#0B1F42]">
                {unreadBackOfficeMessages.length === 1
                  ? 'Nuova Comunicazione dal Back Office da leggere'
                  : `${unreadBackOfficeMessages.length} Nuove Comunicazioni dal Back Office da leggere`}
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                <strong>{unreadBackOfficeMessages[0].oggetto}</strong> — da{' '}
                <strong>{unreadBackOfficeMessages[0].senderName}</strong>
                {unreadBackOfficeMessages[0].clienteRiferimento
                  ? ` (Cliente: ${unreadBackOfficeMessages[0].clienteRiferimento})`
                  : ''}
                {unreadBackOfficeMessages.length > 1
                  ? ` (+ altri ${unreadBackOfficeMessages.length - 1})`
                  : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onSelectModule('bo_messages')}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#B00014] hover:bg-[#8E0010] text-white text-xs font-bold transition-colors cursor-pointer shrink-0 shadow-sm"
          >
            <span>Apri Messaggi Back Office</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </section>
      )}

      {/* Authorized Software Modules Grid */}
      {(!isReferenteBdc || !canUseBackOfficeSales) && (
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-extrabold text-[#0B1F42] tracking-tight">
              Applicativi Abilitati
            </h2>
            <p className="text-xs text-slate-500">
              {isDirettoreAmministrativo
                ? 'Consultazione in sola lettura di tutti gli applicativi aziendali (D.I.P. Assicurativi e Manuale Operativo sono disponibili nella barra in alto).'
                : 'Accedi direttamente agli strumenti configurati per il tuo profilo operativo.'}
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

          {/* Module 2: Gestione Finanziamenti (Istruttoria + Caricamento Documenti + Invio Valutazione) */}
          {canUseGestioneFinanziamenti && (
            <button
              type="button"
              onClick={() => onSelectModule('gestione_finanziamenti')}
              className="group text-left bg-white border border-slate-200/90 hover:border-[#B00014] rounded-2xl p-7 shadow-[0_2px_8px_rgba(11,31,66,0.05)] hover:shadow-[0_12px_28px_rgba(176,0,20,0.10)] transition-all duration-200 cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-4">
                  <div className="w-12 h-12 rounded-xl bg-[#B00014] text-white flex items-center justify-center shrink-0">
                    <ClipboardList className="w-6 h-6" />
                  </div>
                  <div className="flex items-center gap-2">
                    {moduleCounts.gestione_finanziamenti > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#B00014] text-white text-[11px] font-bold tabular-nums">
                        <Bell className="w-3 h-3" />
                        <span>{moduleCounts.gestione_finanziamenti}</span>
                      </span>
                    )}
                    <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Modulo 02 · Pratiche Finanziarie
                    </span>
                  </div>
                </div>

                <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight mt-5">
                  Gestione Finanziamenti
                </h3>
                <p className="text-xs font-semibold text-[#B00014] mt-1">
                  Istruttoria · Carica Documenti Pratica · Valutazione Pratiche
                </p>
                <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                  Compilazione e salvataggio istruttoria di finanziamento, caricamento scansioni
                  (Anagrafici, Reddito, SECCI, Altri Documenti) e invio diretto per valutazione ai
                  referenti Palmucci e Nuova 4M.
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="font-display font-bold text-sm text-[#0B1F42] group-hover:text-[#B00014] transition-colors">
                  Apri Gestione Finanziamenti
                </span>
                <span className="w-9 h-9 rounded-lg bg-slate-100 group-hover:bg-[#B00014] text-[#0B1F42] group-hover:text-white flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </button>
          )}

          {/* Module 3: Certificazione Valore VGF */}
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
                  <div className="flex items-center gap-2">
                    {moduleCounts.vgf > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#B00014] text-white text-[11px] font-bold tabular-nums">
                        <Bell className="w-3 h-3" />
                        <span>{moduleCounts.vgf}</span>
                      </span>
                    )}
                    <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Modulo 02 · Valore Futuro
                    </span>
                  </div>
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
                  <div className="flex items-center gap-2">
                    {moduleCounts.permuta > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-700 text-white text-[11px] font-bold tabular-nums">
                        <Bell className="w-3 h-3" />
                        <span>{moduleCounts.permuta}</span>
                      </span>
                    )}
                    <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Modulo 03 · Permute
                    </span>
                  </div>
                </div>

                <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight mt-5">
                  Gestione e Certificazione Permuta
                </h3>
                <p className="text-xs font-semibold text-emerald-700 mt-1">
                  Accesso Libero Venditori · Certificazione Esclusiva Resp. Usato
                </p>
                <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                  Perizia permuta con mappatura danni, 9 foto, validazione esclusiva del
                  Responsabile Usato, blocco Direzione e certificato PDF in pagina unica con firma
                  autografa di accettazione cliente.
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
                    {reopenedSummaries.length > 0 ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-orange-600 text-white text-[11px] font-bold tabular-nums">
                        <Bell className="w-3 h-3" />
                        <span>{reopenedSummaries.length} da correggere</span>
                      </span>
                    ) : moduleCounts.riepilogo_sconti > 0 ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#B00014] text-white text-[11px] font-bold tabular-nums">
                        <Bell className="w-3 h-3" />
                        <span>{moduleCounts.riepilogo_sconti}</span>
                      </span>
                    ) : null}
                    <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Modulo 04 · Riepiloghi Sconti
                    </span>
                  </div>
                </div>

                <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight mt-5">
                  Riepiloghi Sconti
                </h3>
                <p className="text-xs font-semibold text-amber-700 mt-1">
                  Nuovo / Km Zero &amp; Usato · Back Office Palmucci / Nuova 4M → Certificazione
                </p>
                <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                  Due sezioni dedicate (Nuovo/Km Zero e Usato): compilazione venditore, verifica,
                  modifica o riapertura diretta dal Back Office, certificazione digitale con
                  responsabili dedicati e stampa PDF certificato.
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="font-display font-bold text-sm text-[#0B1F42] group-hover:text-[#B00014] transition-colors">
                  Apri Riepiloghi Sconti
                </span>
                <span className="w-9 h-9 rounded-lg bg-slate-100 group-hover:bg-[#B00014] text-[#0B1F42] group-hover:text-white flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </button>
          )}

          {/* Module 5: Comunicazioni Back Office (Invio esclusivo Back Office & Admin, Ricezione Venditori) */}
          {canUseBackOfficeMessages && (
            <button
              type="button"
              onClick={() => onSelectModule('bo_messages')}
              className="group text-left bg-white border border-slate-200/90 hover:border-[#B00014] rounded-2xl p-7 shadow-[0_2px_8px_rgba(11,31,66,0.05)] hover:shadow-[0_12px_28px_rgba(176,0,20,0.10)] transition-all duration-200 cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-4">
                  <div className="w-12 h-12 rounded-xl bg-[#0B1F42] text-white flex items-center justify-center shrink-0">
                    <Mail className="w-6 h-6" />
                  </div>
                  <div className="flex items-center gap-2">
                    {moduleCounts.bo_messages > 0 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#B00014] text-white text-[11px] font-bold tabular-nums">
                        <Bell className="w-3 h-3" />
                        <span>{moduleCounts.bo_messages}</span>
                      </span>
                    )}
                    <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Modulo 05 · Comunicazioni
                    </span>
                  </div>
                </div>

                <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight mt-5">
                  Comunicazioni Back Office
                </h3>
                <p className="text-xs font-semibold text-[#B00014] mt-1">
                  {isBackOfficeMessageManager
                    ? 'Console Invio Back Office → Venditori · Nuovo / Km Zero & Usato'
                    : 'Avvisi, Documentazione Mancante & Correzioni Pratiche'}
                </p>
                <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                  {isBackOfficeMessageManager
                    ? 'Invia in qualsiasi momento segnalazioni mirate ai venditori per contratti di vendita (Nuovo/Km0 o Usato) da correggere o documentazione mancante, con notifica live e riscontro.'
                    : 'Consulta i messaggi ricevuti dal Back Office relativi a documentazione mancante o correzioni sui contratti di vendita, conferma la presa visione e invia riscontro.'}
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="font-display font-bold text-sm text-[#0B1F42] group-hover:text-[#B00014] transition-colors">
                  {isBackOfficeMessageManager
                    ? 'Apri Console Comunicazioni'
                    : 'Apri Messaggi Ricevuti'}
                </span>
                <span className="w-9 h-9 rounded-lg bg-slate-100 group-hover:bg-[#B00014] text-[#0B1F42] group-hover:text-white flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </button>
          )}

          {/* Module 6: Performance & Obiettivi F&I (Venditori: solo proprie · Resp. Brand: solo proprio brand · Titolari: tutto) */}
          {canUseFiPerformance && (
            <button
              type="button"
              onClick={() => onSelectModule('fi_performance')}
              className="group text-left bg-white border border-slate-200/90 hover:border-[#B00014] rounded-2xl p-7 shadow-[0_2px_8px_rgba(11,31,66,0.05)] hover:shadow-[0_12px_28px_rgba(176,0,20,0.10)] transition-all duration-200 cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-4">
                  <div className="w-12 h-12 rounded-xl bg-[#0B1F42] text-white flex items-center justify-center shrink-0">
                    <Target className="w-6 h-6" />
                  </div>
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Modulo 06 · Performance F&amp;I
                  </span>
                </div>

                <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight mt-5">
                  {fiPerfScope === 'SELF_SELLER'
                    ? 'Le Mie Performance & Obiettivi F&I'
                    : fiPerfScope === 'BRAND_PALMUCCI'
                      ? 'Performance F&I · Brand Palmucci'
                      : fiPerfScope === 'BRAND_NUOVA4M'
                        ? 'Performance F&I · Brand Nuova 4M'
                        : 'Performance & Obiettivi F&I Gruppo'}
                </h3>
                <p className="text-xs font-semibold text-[#B00014] mt-1">
                  {fiPerfScope === 'SELF_SELLER'
                    ? 'Vista Personale Cumulativa · Palmucci S.p.A. + Nuova 4M S.r.l.'
                    : fiPerfScope === 'BRAND_PALMUCCI'
                      ? 'Solo Performance Brand Palmucci S.p.A. · Venditori & Totali'
                      : fiPerfScope === 'BRAND_NUOVA4M'
                        ? 'Solo Performance Brand Nuova 4M S.r.l. · Venditori & Totali'
                        : 'Visione Completa Direzione & Titolari · Palmucci + Nuova 4M'}
                </p>
                <p className="text-sm text-slate-600 mt-2.5 leading-relaxed">
                  {fiPerfScope === 'SELF_SELLER'
                    ? 'Controlla in tempo reale solo le tue performance F&I: vendite, margine netto cumulativo, 3 step in Euro, chiavi di accesso, scostamenti e andamento settimanale.'
                    : fiPerfScope === 'BRAND_PALMUCCI'
                      ? 'Monitora le performance F&I del solo perimetro Palmucci S.p.A., andamento settimanale, step, chiavi di accesso e totali inclusi i Responsabili Vendite.'
                      : fiPerfScope === 'BRAND_NUOVA4M'
                        ? 'Monitora le performance F&I del solo perimetro Nuova 4M S.r.l., andamento settimanale, step, chiavi di accesso e totali inclusi i Responsabili Vendite.'
                        : 'Supervisiona tutte le performance F&I del Gruppo: risultati cumulativi o filtrati per singolo brand, step raggiunti, chiavi di accesso, esoneri e provvigioni.'}
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="font-display font-bold text-sm text-[#0B1F42] group-hover:text-[#B00014] transition-colors">
                  {fiPerfScope === 'SELF_SELLER'
                    ? 'Apri Le Mie Performance'
                    : 'Apri Dashboard Performance F&I'}
                </span>
                <span className="w-9 h-9 rounded-lg bg-slate-100 group-hover:bg-[#B00014] text-[#0B1F42] group-hover:text-white flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </button>
          )}
        </div>

        {!hasAnyStandardModule && !canUseBackOfficeSales && (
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
      )}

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
