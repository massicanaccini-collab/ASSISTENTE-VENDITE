import React from 'react';
import { ArrowRight, Car, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import type { DepartmentMode } from '../types';
import { BrandLogo, PalmucciLogo, UsedTierLogo } from './BrandLogos';
import { PortalFooter } from './PortalFooter';

interface DepartmentSelectorProps {
  onSelectDepartment: (mode: DepartmentMode) => void;
  onOpenAdmin: () => void;
  isManagerAuthenticated: boolean;
}

const DEALERSHIP_NEW_BRANDS: Array<{ id: string; name: string; accentColor: string }> = [
  { id: 'fiat', name: 'FIAT', accentColor: '#B00014' },
  { id: 'jeep', name: 'JEEP', accentColor: '#3F6212' },
  { id: 'alfa-romeo', name: 'ALFA ROMEO', accentColor: '#991B1B' },
  { id: 'lancia', name: 'LANCIA', accentColor: '#1E3A8A' },
  { id: 'peugeot', name: 'PEUGEOT', accentColor: '#0F172A' },
  { id: 'mitsubishi', name: 'MITSUBISHI', accentColor: '#DC2626' },
  { id: 'leapmotor', name: 'LEAPMOTOR', accentColor: '#0369A1' },
  { id: 'fiat-professional', name: 'FIAT PROFESSIONAL', accentColor: '#0F172A' },
  { id: 'dfsk', name: 'DFSK', accentColor: '#DC2626' },
  { id: 'faw', name: 'FAW', accentColor: '#1E293B' },
];

export const DepartmentSelector: React.FC<DepartmentSelectorProps> = ({
  onSelectDepartment,
  onOpenAdmin,
  isManagerAuthenticated,
}) => {
  return (
    <div className="min-h-screen bg-[#F3F5F9] flex flex-col">
      {/* Executive Header */}
      <header className="bg-white border-b border-slate-200/90 shadow-[0_1px_2px_rgba(11,31,66,0.04)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <PalmucciLogo variant="compact" />
          <button
            type="button"
            onClick={onOpenAdmin}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B1F42] hover:bg-[#132E5E] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isManagerAuthenticated ? (
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Lock className="w-3.5 h-3.5 text-slate-300" />
            )}
            Aggiorna Excel
          </button>
        </div>
      </header>

      {/* Main Gateway Stage */}
      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-10 sm:py-14">
        <div className="w-full max-w-5xl space-y-8">
          {/* Corporate Title Plate */}
          <div className="bg-[#0B1F42] rounded-2xl p-7 sm:p-9 text-white shadow-[0_10px_30px_rgba(11,31,66,0.14)] border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="space-y-3">
              <PalmucciLogo variant="dark" />
              <div className="pt-1">
                <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                  Portale Finanziamenti
                </h1>
                <p className="text-sm text-slate-300 mt-1 max-w-xl leading-relaxed">
                  Seleziona il reparto operativo per consultare i listini finanziari aggiornati, i
                  pacchetti assicurativi e i quotatori delle società convenzionate.
                </p>
              </div>
            </div>

            <div className="shrink-0 hidden md:flex flex-col items-end text-right border-l border-white/15 pl-6">
              <span className="font-mono text-xs font-bold tracking-widest text-slate-300 uppercase">
                PRATO · PISTOIA · FIRENZE
              </span>
              <span className="text-xs text-slate-400 mt-1">
                Accesso diretto consulenti vendite
              </span>
            </div>
          </div>

          {/* 2 Department Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Department 1: Veicoli Nuovi e Km Zero */}
            <button
              type="button"
              onClick={() => onSelectDepartment('new')}
              className="group text-left bg-white border border-slate-200/90 hover:border-[#0B1F42] rounded-2xl p-7 shadow-[0_2px_8px_rgba(11,31,66,0.05)] hover:shadow-[0_12px_28px_rgba(11,31,66,0.10)] transition-all duration-200 cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-4">
                  <div className="w-12 h-12 rounded-xl bg-[#0B1F42] text-white flex items-center justify-center shrink-0">
                    <Car className="w-6 h-6" />
                  </div>
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Multi-Brand Ufficiale
                  </span>
                </div>

                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight mt-5">
                  Veicoli Nuovi e Km Zero
                </h2>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Listini completi per tutti i marchi ufficiali gestiti dalla concessionaria con
                  filtri per modello, fascia importo, tipologia vettura e durata.
                </p>

                {/* Official Brand Logos Only (no text names next to logos) */}
                <div className="mt-5 pt-4 border-t border-slate-200/80 flex flex-wrap items-center gap-2">
                  {DEALERSHIP_NEW_BRANDS.map((brand) => (
                    <div
                      key={brand.id}
                      title={brand.name}
                      className="flex items-center justify-center"
                    >
                      <BrandLogo
                        brandId={brand.id}
                        brandName={brand.name}
                        accentColor={brand.accentColor}
                        size="sm"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="font-display font-bold text-sm text-[#0B1F42] group-hover:text-[#B00014] transition-colors">
                  Apri reparto Nuovi e Km Zero
                </span>
                <span className="w-9 h-9 rounded-lg bg-slate-100 group-hover:bg-[#B00014] text-[#0B1F42] group-hover:text-white flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </button>

            {/* Department 2: Veicoli d'Occasione */}
            <button
              type="button"
              onClick={() => onSelectDepartment('used')}
              className="group text-left bg-white border border-slate-200/90 hover:border-[#B00014] rounded-2xl p-7 shadow-[0_2px_8px_rgba(11,31,66,0.05)] hover:shadow-[0_12px_28px_rgba(176,0,20,0.10)] transition-all duration-200 cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-4">
                  <div className="w-12 h-12 rounded-xl bg-[#B00014] text-white flex items-center justify-center shrink-0">
                    <KeyRound className="w-6 h-6" />
                  </div>
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Calcolo Anzianità Automatico
                  </span>
                </div>

                <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight mt-5">
                  Veicoli d&apos;Occasione
                </h2>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Inserisci targa e data di immatricolazione per identificare subito la fascia di
                  anzianità e consultare Formula Standard e Formula Promo Palmucci.
                </p>

                <div className="mt-5 pt-4 border-t border-slate-200/80 grid grid-cols-3 gap-2">
                  <div className="flex items-center gap-2 bg-[#F8FAFC] border border-slate-200/80 rounded-lg p-2">
                    <UsedTierLogo tier="EVOLUTION" size="sm" />
                    <div className="min-w-0">
                      <div className="font-display font-bold text-[11px] text-[#0B1F42] truncate">
                        EVOLUTION
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">≤ 4 anni</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 bg-[#F8FAFC] border border-slate-200/80 rounded-lg p-2">
                    <UsedTierLogo tier="SMART" size="sm" />
                    <div className="min-w-0">
                      <div className="font-display font-bold text-[11px] text-[#0B1F42] truncate">
                        SMART
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">4 – 5 anni</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 bg-[#F8FAFC] border border-slate-200/80 rounded-lg p-2">
                    <UsedTierLogo tier="VINTAGE" size="sm" />
                    <div className="min-w-0">
                      <div className="font-display font-bold text-[11px] text-[#0B1F42] truncate">
                        VINTAGE
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">&gt; 5 anni</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="font-display font-bold text-sm text-[#0B1F42] group-hover:text-[#B00014] transition-colors">
                  Apri reparto Veicoli d&apos;Occasione
                </span>
                <span className="w-9 h-9 rounded-lg bg-slate-100 group-hover:bg-[#B00014] text-[#0B1F42] group-hover:text-white flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </button>
          </div>
        </div>
      </main>
      <PortalFooter />
    </div>
  );
};
