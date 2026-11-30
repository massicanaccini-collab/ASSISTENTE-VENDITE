import React from 'react';
import {
  ArrowRight,
  FileCheck2,
  FileSignature,
  FileText,
  FolderPlus,
  ShieldCheck,
} from 'lucide-react';
import type { UserProfileDoc } from '../types';

interface SalesDocumentFormatsViewProps {
  userProfile: UserProfileDoc;
  canUseVgf: boolean;
  onOpenVgf: () => void;
}

export const SalesDocumentFormatsView: React.FC<SalesDocumentFormatsViewProps> = ({
  userProfile,
  canUseVgf,
  onOpenVgf,
}) => {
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
              S.p.A. · Palmucci S.r.l.). Operatore attivo:{' '}
              <strong className="text-[#0B1F42]">{userProfile.displayName}</strong>.
            </p>
          </div>

          <div className="shrink-0 text-left md:text-right border-t md:border-t-0 md:border-l border-slate-200 pt-3 md:pt-0 md:pl-5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Format Collegati
            </div>
            <div className="font-display text-2xl font-extrabold text-[#0B1F42] tabular-nums">
              1 <span className="text-xs font-semibold text-slate-500">attivo</span>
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

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Format 1: Patto di Riacquisto (strictly linked to Certified VGF) */}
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

          {/* Ready Slot for Next Sales Document Formats */}
          <div className="bg-slate-50/90 border border-dashed border-slate-300 rounded-2xl p-6 flex flex-col justify-between gap-5">
            <div>
              <div className="flex items-center justify-between gap-3">
                <div className="w-11 h-11 rounded-xl bg-white border border-slate-200 text-slate-400 flex items-center justify-center shrink-0">
                  <FolderPlus className="w-5 h-5" />
                </div>
                <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Spazio Nuovi Format
                </span>
              </div>

              <h3 className="font-display text-lg font-bold text-slate-700 mt-4">
                Prossimi Format Documenti Vendita
              </h3>
              <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                Questa sezione è predisposta per ospitare tutti gli altri format necessari alla
                vendita (moduli consegna, dichiarazioni cliente, deleghe, allegati contrattuali,
                liberatorie permuta e finanziamento) con compilazione guidata e stampa PDF.
              </p>
            </div>

            <div className="pt-4 border-t border-slate-200/80 text-[11px] font-semibold text-slate-500">
              Invia i prossimi format da aggiungere per attivarli immediatamente in questa sezione.
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
