import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  ClipboardList,
  FileCheck2,
  FileSignature,
  FileText,
  FolderPlus,
  Lock,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { DEFAULT_RIEPILOGO_SCONTI_CATALOG } from '../constants/riepilogoScontiCatalog';
import { isBootstrappedAdminEmail } from '../services/firestoreService';
import { subscribeRiepilogoScontiCatalog } from '../services/riepilogoScontiService';
import type { RiepilogoScontiCatalogDoc, UserProfileDoc } from '../types';
import { FinancingIstruttoriaForm } from './FinancingIstruttoriaForm';
import { RiepilogoScontiCatalogManager } from './RiepilogoScontiCatalogManager';
import { RiepilogoScontiForm } from './RiepilogoScontiForm';

interface SalesDocumentFormatsViewProps {
  userProfile: UserProfileDoc;
  canUseVgf: boolean;
  onOpenVgf: () => void;
}

type ActiveDocumentFormat =
  | 'index'
  | 'istruttoria_finanziamento'
  | 'riepilogo_sconti'
  | 'riepilogo_catalog';

export const SalesDocumentFormatsView: React.FC<SalesDocumentFormatsViewProps> = ({
  userProfile,
  canUseVgf,
  onOpenVgf,
}) => {
  const [activeFormat, setActiveFormat] = useState<ActiveDocumentFormat>('index');
  const [catalogReturnTarget, setCatalogReturnTarget] = useState<'index' | 'riepilogo_sconti'>(
    'index'
  );
  const [riepilogoCatalog, setRiepilogoCatalog] = useState<RiepilogoScontiCatalogDoc>(
    DEFAULT_RIEPILOGO_SCONTI_CATALOG
  );

  const isOwnerAdmin = isBootstrappedAdminEmail(userProfile.email);

  useEffect(() => {
    const unsubscribe = subscribeRiepilogoScontiCatalog((nextCatalog) => {
      setRiepilogoCatalog(nextCatalog);
    });
    return () => unsubscribe();
  }, []);

  const openCatalogManager = (from: 'index' | 'riepilogo_sconti') => {
    if (!isOwnerAdmin) return;
    setCatalogReturnTarget(from);
    setActiveFormat('riepilogo_catalog');
  };

  if (activeFormat === 'istruttoria_finanziamento') {
    return (
      <FinancingIstruttoriaForm
        userProfile={userProfile}
        onBack={() => setActiveFormat('index')}
      />
    );
  }

  if (activeFormat === 'riepilogo_catalog' && isOwnerAdmin) {
    return (
      <RiepilogoScontiCatalogManager
        userProfile={userProfile}
        catalog={riepilogoCatalog}
        onClose={() => setActiveFormat(catalogReturnTarget)}
      />
    );
  }

  if (activeFormat === 'riepilogo_sconti') {
    return (
      <RiepilogoScontiForm
        userProfile={userProfile}
        catalog={riepilogoCatalog}
        onBack={() => setActiveFormat('index')}
        onOpenCatalogManager={
          isOwnerAdmin ? () => openCatalogManager('riepilogo_sconti') : undefined
        }
      />
    );
  }

  return (
    <div className="max-w-6xl mx-auto py-3 sm:py-6 space-y-6">
      {/* Compact Header Section */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-7 shadow-[0_1px_4px_rgba(11,31,66,0.05)]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#B00014]">
              <FileText className="w-4 h-4" />
              <span>Modulistica Commerciale · Gruppo Palmucci</span>
            </div>
            <h1 className="font-display text-2xl font-extrabold text-[#0B1F42] tracking-tight mt-1">
              Format Documenti Necessari alla Vendita
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-2xl leading-relaxed">
              Raccolta centralizzata dei format ufficiali per la vendita veicoli (Dott. M. Palmucci
              S.p.A. · Nuova 4M S.r.l. · Palmucci S.r.l.). Operatore attivo:{' '}
              <strong className="text-[#0B1F42]">{userProfile.displayName}</strong>.
            </p>
          </div>

          <div className="shrink-0 flex flex-col sm:flex-row sm:items-center gap-3 md:border-l border-slate-200 pt-3 md:pt-0 md:pl-5 border-t md:border-t-0">
            {isOwnerAdmin && (
              <button
                type="button"
                onClick={() => openCatalogManager('index')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B1F42] hover:bg-[#16356B] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shadow-sm"
              >
                <SlidersHorizontal className="w-4 h-4 text-sky-300" />
                <span>Gestione Finanziarie & Servizi</span>
                <Lock className="w-3.5 h-3.5 text-slate-300" />
              </button>
            )}
            <div className="text-left md:text-right">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Format Attivi
              </div>
              <div className="font-display text-2xl font-extrabold text-[#0B1F42] tabular-nums">
                3 <span className="text-xs font-semibold text-slate-500">disponibili</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Active Sales Document Formats */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#0B1F42]">
            Format Disponibili
          </h2>
          <span className="text-xs text-slate-500">
            Compilazione guidata e stampa PDF ufficiale
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {/* Format 1: Istruttoria Finanziamento (Direct Compilation + A4 PDF) */}
          <button
            type="button"
            onClick={() => setActiveFormat('istruttoria_finanziamento')}
            className="group text-left bg-white border border-slate-200/90 hover:border-[#0B1F42] rounded-2xl p-6 shadow-[0_2px_8px_rgba(11,31,66,0.05)] hover:shadow-[0_12px_28px_rgba(11,31,66,0.10)] transition-all duration-200 cursor-pointer flex flex-col justify-between gap-5"
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#B00014] text-white flex items-center justify-center shrink-0">
                  <ClipboardList className="w-5 h-5" />
                </div>
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Format 01 · Finanziamenti
                </span>
              </div>

              <h3 className="font-display text-lg font-extrabold text-[#0B1F42] mt-4">
                Istruttoria Finanziamento
              </h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Modulo completo con menu a tendina per Richiedente, Fidejussore/Garante, Veicolo
                Acquistato (Nuovo / Km Zero / Usato), Modalità Pagamento SEPA/IBAN e Prospetto
                Finanziario con Codice Tariffa e stampa A4 in PDF.
              </p>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
              <span className="font-display font-bold text-xs text-[#0B1F42] group-hover:text-[#B00014] transition-colors">
                Compila Istruttoria Finanziamento
              </span>
              <span className="w-8 h-8 rounded-lg bg-slate-100 group-hover:bg-[#B00014] text-[#0B1F42] group-hover:text-white flex items-center justify-center transition-colors shrink-0">
                <ArrowRight className="w-4 h-4" />
              </span>
            </div>
          </button>

          {/* Format 2: Riepilogo Sconti (Single-page A4 Executive PDF) */}
          <button
            type="button"
            onClick={() => setActiveFormat('riepilogo_sconti')}
            className="group text-left bg-white border border-slate-200/90 hover:border-[#0B1F42] rounded-2xl p-6 shadow-[0_2px_8px_rgba(11,31,66,0.05)] hover:shadow-[0_12px_28px_rgba(11,31,66,0.10)] transition-all duration-200 cursor-pointer flex flex-col justify-between gap-5"
          >
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#0B1F42] text-white flex items-center justify-center shrink-0">
                  <Calculator className="w-5 h-5" />
                </div>
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Format 02 · Quadratura
                </span>
              </div>

              <h3 className="font-display text-lg font-extrabold text-[#0B1F42] mt-4">
                Riepilogo Sconti Nuovo Km Zero
              </h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Scheda configurazione vendita multi-società (Nuova / Km Zero, Contanti o Rateale /
                Leasing / Noleggio) con sezioni dinamiche, calcolo automatico sconti, incentivi,
                permuta o rottamazione, delta live e stampa PDF in unica pagina A4.
              </p>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
              <span className="font-display font-bold text-xs text-[#0B1F42] group-hover:text-[#B00014] transition-colors">
                Compila Riepilogo Sconti Nuovo Km Zero
              </span>
              <span className="w-8 h-8 rounded-lg bg-slate-100 group-hover:bg-[#B00014] text-[#0B1F42] group-hover:text-white flex items-center justify-center transition-colors shrink-0">
                <ArrowRight className="w-4 h-4" />
              </span>
            </div>
          </button>

          {/* Format 3: Patto di Riacquisto (strictly linked to Certified VGF) */}
          <div className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-[0_2px_8px_rgba(11,31,66,0.04)] flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-[#0B1F42] text-amber-300 flex items-center justify-center shrink-0">
                  <FileSignature className="w-5 h-5" />
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  <FileCheck2 className="w-3.5 h-3.5" />
                  Collegato a Certificazione VGF
                </span>
              </div>

              <h3 className="font-display text-lg font-extrabold text-[#0B1F42] mt-4">
                Patto di Riacquisto Veicolo (Free-Value)
              </h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Scrittura privata con clausole economiche e legali (eccedenza km, franchigia danni,
                manutenzione, preavviso 60 gg prima della maxirata, artt. 1341–1342 c.c.). Viene
                compilato e stampato direttamente dalla pratica VGF non appena la certificazione
                ufficiale è emessa.
              </p>
            </div>

            <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                <ShieldCheck className="w-3.5 h-3.5 text-slate-400" />
                <span>Abilitato solo da Certificato VGF</span>
              </div>
              {canUseVgf ? (
                <button
                  type="button"
                  onClick={onOpenVgf}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0B1F42] hover:bg-[#B00014] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Vai a Certificazione VGF</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span className="text-[11px] font-semibold text-slate-400">
                  Richiede accesso VGF
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Ready Slot for Next Sales Document Formats */}
      <section className="bg-slate-50/90 border border-dashed border-slate-300 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center shrink-0">
            <FolderPlus className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display text-sm font-bold text-slate-700">
              Spazio predisposto per i prossimi format vendita
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
              Invia gli altri modelli (consegna, deleghe, liberatorie permuta, privacy, allegati
              contrattuali) per aggiungerli in questa sezione con compilazione guidata e PDF.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
