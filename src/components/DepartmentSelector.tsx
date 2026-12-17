import React from 'react';
import { ArrowRight, Car, CheckCircle2, KeyRound, ShieldCheck } from 'lucide-react';
import {
  DEALERSHIP_COMPANIES,
  DEALERSHIP_COMPANY_ORDER,
  FORMULA_META,
  FORMULA_ORDER,
  NUOVA_4M_BRAND_PRESETS,
} from '../constants/packages';
import type { DealershipCompanyId, DepartmentMode } from '../types';
import {
  BrandLogo,
  DealershipCompanyLogo,
  FormulaLogo,
  PalmucciLogo,
  UsedTierLogo,
} from './BrandLogos';

interface DepartmentSelectorProps {
  activeCompany: DealershipCompanyId;
  lockedCompany?: DealershipCompanyId;
  onSelectCompany: (company: DealershipCompanyId) => void;
  onSelectDepartment: (mode: DepartmentMode) => void;
  onOpenAdmin: () => void;
  canManageExcel: boolean;
  canUseNew: boolean;
  canUseUsed: boolean;
}

const PALMUCCI_NEW_BRANDS: Array<{ id: string; name: string; accentColor: string }> = [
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
  activeCompany,
  lockedCompany,
  onSelectCompany,
  onSelectDepartment,
  onOpenAdmin,
  canManageExcel,
  canUseNew,
  canUseUsed,
}) => {
  const effectiveCompany = lockedCompany ?? activeCompany;
  const companyMeta = DEALERSHIP_COMPANIES[effectiveCompany];
  const visibleCompanies = lockedCompany
    ? DEALERSHIP_COMPANY_ORDER.filter((id) => id === lockedCompany)
    : DEALERSHIP_COMPANY_ORDER;

  return (
    <div className="w-full max-w-5xl mx-auto py-4 sm:py-8 space-y-7">
      {/* Corporate Title Plate */}
      <div className="bg-[#0B1F42] rounded-2xl p-7 sm:p-9 text-white shadow-[0_10px_30px_rgba(11,31,66,0.14)] border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-3">
          <PalmucciLogo variant="dark" />
          <div className="pt-1">
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Assistente Vendite · Portale Finanziamenti
            </h1>
            <p className="text-sm text-slate-300 mt-1 max-w-xl leading-relaxed">
              Scegli la concessionaria del Gruppo Palmucci e il reparto operativo per consultare i
              listini finanziari aggiornati, i pacchetti assicurativi e i quotatori convenzionati.
            </p>
          </div>
        </div>

        <div className="shrink-0 flex flex-col items-start md:items-end gap-3 md:border-l md:border-white/15 md:pl-6">
          <span className="font-mono text-xs font-bold tracking-widest text-slate-300 uppercase">
            PRATO · PISTOIA · FIRENZE
          </span>
          {canManageExcel && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#B00014] hover:bg-[#930011] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
              Aggiorna Excel Listini
            </button>
          )}
        </div>
      </div>

      {/* Step 1: Dealership Company Selector — Selected Company Enlarges & Stands Out */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
            1. Seleziona la Concessionaria del Gruppo
          </h2>
          <span className="text-xs text-slate-500">
            Concessionaria attiva: <strong className="text-[#0B1F42]">{companyMeta.name}</strong>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          {visibleCompanies.map((companyId) => {
            const meta = DEALERSHIP_COMPANIES[companyId];
            const isSelected = effectiveCompany === companyId;
            const isNuova4m = companyId === 'nuova-4m';
            const companyBrands = isNuova4m ? NUOVA_4M_BRAND_PRESETS : PALMUCCI_NEW_BRANDS;

            return (
              <button
                key={companyId}
                type="button"
                onClick={() => {
                  if (!lockedCompany) onSelectCompany(companyId);
                }}
                className={`text-left rounded-2xl transition-all duration-300 ease-out flex flex-col justify-between ${
                  lockedCompany ? 'cursor-default' : 'cursor-pointer'
                } ${
                  isSelected
                    ? `${lockedCompany ? 'md:col-span-12' : 'md:col-span-7'} p-6 sm:p-7 gap-5 bg-white border-2 border-[#0B1F42] ring-4 ring-[#0B1F42]/12 shadow-[0_16px_38px_rgba(11,31,66,0.16)] z-10`
                    : 'md:col-span-5 p-4 sm:p-5 gap-3.5 bg-white/85 border border-slate-200/90 hover:border-slate-400 hover:bg-white shadow-[0_2px_6px_rgba(11,31,66,0.04)] opacity-85 hover:opacity-100'
                }`}
              >
                {isSelected ? (
                  /* Expanded Prominent Selected Layout */
                  <div className="space-y-4">
                    <div className="relative">
                      <DealershipCompanyLogo
                        companyId={companyId}
                        size="xl"
                        className="border-[#0B1F42]/25 ring-1 ring-[#0B1F42]/10"
                      />
                      <span className="absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wide px-3 py-1 rounded-lg bg-[#B00014] text-white shadow-sm">
                        <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                        Attiva
                      </span>
                    </div>

                    <div>
                      <div className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] leading-tight">
                        {meta.name}
                      </div>
                      <p className="text-xs text-slate-600 mt-1">
                        Marchi ufficiali gestiti ({companyBrands.length}) + Veicoli d&apos;Occasione
                      </p>
                    </div>
                  </div>
                ) : (
                  /* Compact Original-Scale Unselected Layout */
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <DealershipCompanyLogo companyId={companyId} size="md" />
                      <div className="min-w-0">
                        <div className="font-display text-base font-extrabold text-[#0B1F42] leading-tight">
                          {meta.name}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {companyBrands.length} marchi + Usato
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 inline-flex items-center text-[11px] font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 border border-slate-200">
                      Seleziona
                    </span>
                  </div>
                )}

                {/* All Dealership Brands Visible (Larger logos for Nuova 4M) */}
                <div
                  className={`border-t border-slate-100 flex flex-wrap items-center ${
                    isSelected ? 'pt-4 gap-2.5' : 'pt-3 gap-1.5'
                  }`}
                >
                  {companyBrands.map((brand) => (
                    <div
                      key={brand.id}
                      title={brand.name}
                      className="flex items-center justify-center"
                    >
                      <BrandLogo
                        brandId={brand.id}
                        brandName={brand.name}
                        accentColor={brand.accentColor}
                        size={isNuova4m ? (isSelected ? 'lg' : 'md') : 'sm'}
                      />
                    </div>
                  ))}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Step 2: Department Cards (filtered by Suite permissions) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
            2. Seleziona il Reparto Operativo · {companyMeta.name}
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {canUseNew && (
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
                    {companyMeta.shortName} · Nuovi &amp; Km0
                  </span>
                </div>

                <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight mt-5">
                  Veicoli Nuovi e Km Zero
                </h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Listini completi per i marchi ufficiali di{' '}
                  <strong className="text-[#0B1F42]">{companyMeta.name}</strong> con tutte le
                  formule finanziarie disponibili.
                </p>

                {/* Financing Formulas with Official Icons (for both Palmucci & Nuova 4M) */}
                <div className="mt-5 pt-4 border-t border-slate-200/80 grid grid-cols-2 gap-2">
                  {FORMULA_ORDER.map((code) => {
                    const formula = FORMULA_META[code];
                    return (
                      <div
                        key={code}
                        className="flex items-center gap-2 bg-[#F8FAFC] border border-slate-200/80 rounded-lg p-2"
                      >
                        <FormulaLogo formula={code} compact />
                        <div className="min-w-0">
                          <div className="font-display font-bold text-[11px] text-[#0B1F42] truncate">
                            {formula.label}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {formula.contractBadge}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
                <span className="font-display font-bold text-sm text-[#0B1F42] group-hover:text-[#B00014] transition-colors">
                  Apri Nuovi e Km Zero · {companyMeta.shortName}
                </span>
                <span className="w-9 h-9 rounded-lg bg-slate-100 group-hover:bg-[#B00014] text-[#0B1F42] group-hover:text-white flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </button>
          )}

          {canUseUsed && (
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
                    {companyMeta.shortName} · Occasione
                  </span>
                </div>

                <h3 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight mt-5">
                  Veicoli d&apos;Occasione
                </h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Inserisci targa e data di immatricolazione per identificare subito la fascia di
                  anzianità e consultare i listini Usato di{' '}
                  <strong className="text-[#0B1F42]">{companyMeta.name}</strong> (Formula Standard e
                  Formula Promo).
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
                  Apri Veicoli d&apos;Occasione · {companyMeta.shortName}
                </span>
                <span className="w-9 h-9 rounded-lg bg-slate-100 group-hover:bg-[#B00014] text-[#0B1F42] group-hover:text-white flex items-center justify-center transition-colors">
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </button>
          )}
        </div>
      </section>
    </div>
  );
};
