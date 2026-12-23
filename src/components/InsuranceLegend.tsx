import React, { useEffect, useState } from 'react';
import { Award, FileText, Fuel, ShieldCheck } from 'lucide-react';
import {
  INSURANCE_PACKAGES,
  USED_AVVERA_INSURANCE_PACKAGES,
  USED_INSIDEA_INSURANCE_PACKAGES,
  USED_INSURANCE_PACKAGES,
} from '../constants/packages';
import type { DepartmentMode } from '../types';
import { FinanziariaLogo } from './BrandLogos';

interface InsuranceLegendProps {
  mode?: DepartmentMode;
  onOpenDipPage?: () => void;
}

export const InsuranceLegend: React.FC<InsuranceLegendProps> = ({
  mode = 'new',
  onOpenDipPage,
}) => {
  const [selectedNewId, setSelectedNewId] = useState<string>('plat');
  const [selectedUsedId, setSelectedUsedId] = useState<string>('used-plat');

  useEffect(() => {
    if (mode === 'used') {
      setSelectedUsedId('used-plat');
    } else {
      setSelectedNewId('plat');
    }
  }, [mode]);

  const getRewardTheme = (tier: string) => {
    switch (tier) {
      case 'platinum':
        return {
          box: 'bg-[#0B1F42] border-[#0B1F42] text-white',
          iconWrap: 'bg-[#B00014] text-white',
          eyebrow: 'text-amber-300',
          amount: 'text-white',
          sub: 'text-slate-300',
        };
      case 'gold':
        return {
          box: 'bg-amber-50 border-amber-400 text-amber-950',
          iconWrap: 'bg-amber-500 text-white',
          eyebrow: 'text-amber-800',
          amount: 'text-amber-950',
          sub: 'text-amber-900/80',
        };
      default:
        return {
          box: 'bg-emerald-50 border-emerald-400 text-emerald-950',
          iconWrap: 'bg-emerald-600 text-white',
          eyebrow: 'text-emerald-800',
          amount: 'text-emerald-950',
          sub: 'text-emerald-900/80',
        };
    }
  };

  if (mode === 'used') {
    const activeUsedStellantis = USED_INSURANCE_PACKAGES.find((p) => p.id === selectedUsedId);
    const activeUsedAvvera = USED_AVVERA_INSURANCE_PACKAGES.find((p) => p.id === selectedUsedId);
    const activeUsedInsidea = USED_INSIDEA_INSURANCE_PACKAGES.find((p) => p.id === selectedUsedId);
    const activeUsedDetailed = activeUsedAvvera ?? activeUsedInsidea;
    const fallbackUsed = activeUsedStellantis ?? USED_INSURANCE_PACKAGES[0];
    const activeTier = activeUsedDetailed ? activeUsedDetailed.tier : fallbackUsed.tier;
    const activeName = activeUsedDetailed ? activeUsedDetailed.name : fallbackUsed.name;
    const activeVoucher = activeUsedDetailed
      ? activeUsedDetailed.voucherReward
      : fallbackUsed.voucherReward;
    const rewardTheme = getRewardTheme(activeTier);

    return (
      <section className="no-print bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_3px_rgba(11,31,66,0.06)] p-6 sm:p-7">
        <div className="pb-5 border-b border-slate-200/90 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-extrabold text-[#0B1F42] tracking-tight">
              Pacchetti Assicurativi · Veicoli d&apos;Occasione
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Seleziona un pacchetto Stellantis F.S., Avvera oppure Deutsche Bank · Insidea per
              verificare le coperture incluse e il premio venditore in buoni benzina previsto.
            </p>
          </div>
          {onOpenDipPage && (
            <button
              type="button"
              onClick={onOpenDipPage}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#B00014] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Consulta D.I.P. Assicurativi (7 Partner)</span>
            </button>
          )}
        </div>

        <div className="grid lg:grid-cols-12 gap-7 pt-6 items-start">
          {/* Left Package Selectors */}
          <div className="lg:col-span-7 space-y-6">
            {/* Stellantis Financial Services Used Packages */}
            <div className="p-4 sm:p-5 rounded-xl border border-slate-200/90 bg-[#F8FAFC]">
              <div className="mb-3.5 flex items-center gap-3 flex-wrap">
                <FinanziariaLogo provider="stellantis" size="md" />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {USED_INSURANCE_PACKAGES.map((pkg) => {
                  const isSelected = pkg.id === selectedUsedId;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setSelectedUsedId(pkg.id)}
                      style={{ backgroundColor: pkg.swatchBg }}
                      className={`px-3 py-3 rounded-lg text-white font-display font-bold text-xs tracking-wide transition-all duration-150 cursor-pointer whitespace-nowrap ${
                        isSelected
                          ? 'ring-2 ring-offset-2 ring-[#B00014] scale-[1.02] shadow-sm'
                          : 'hover:brightness-110'
                      }`}
                    >
                      {pkg.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Avvera Dedicated Used Packages */}
            <div className="p-4 sm:p-5 rounded-xl border border-slate-200/90 bg-[#F8FAFC]">
              <div className="mb-3.5 flex items-center gap-3 flex-wrap">
                <FinanziariaLogo provider="avvera" size="md" />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {USED_AVVERA_INSURANCE_PACKAGES.map((pkg) => {
                  const isSelected = pkg.id === selectedUsedId;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setSelectedUsedId(pkg.id)}
                      style={{ backgroundColor: pkg.swatchBg }}
                      className={`px-3 py-3 rounded-lg text-white font-display font-bold text-xs tracking-wide transition-all duration-150 cursor-pointer whitespace-nowrap ${
                        isSelected
                          ? 'ring-2 ring-offset-2 ring-[#B00014] scale-[1.02] shadow-sm'
                          : 'hover:brightness-110'
                      }`}
                    >
                      {pkg.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Deutsche Bank · Insidea Used Packages */}
            <div className="p-4 sm:p-5 rounded-xl border border-slate-200/90 bg-[#F8FAFC]">
              <div className="mb-3.5 flex items-center gap-3 flex-wrap">
                <FinanziariaLogo provider="deutsche-bank" size="md" />
                <FinanziariaLogo provider="insidea" size="md" />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                {USED_INSIDEA_INSURANCE_PACKAGES.map((pkg) => {
                  const isSelected = pkg.id === selectedUsedId;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      onClick={() => setSelectedUsedId(pkg.id)}
                      style={{ backgroundColor: pkg.swatchBg }}
                      className={`px-2 py-3 rounded-lg text-white font-display font-bold text-[10.5px] tracking-wide transition-all duration-150 cursor-pointer whitespace-nowrap ${
                        isSelected
                          ? 'ring-2 ring-offset-2 ring-[#B00014] scale-[1.02] shadow-sm'
                          : 'hover:brightness-110'
                      }`}
                    >
                      {pkg.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Detail & Salesperson Incentive */}
          <div className="lg:col-span-5 space-y-4">
            {activeVoucher ? (
              <div
                className={`rounded-xl border-2 p-5 shadow-xs transition-all duration-150 ${rewardTheme.box}`}
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${rewardTheme.iconWrap}`}
                  >
                    <Fuel className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div
                      className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${rewardTheme.eyebrow}`}
                    >
                      <Award className="w-3.5 h-3.5 shrink-0" />
                      <span>Premio Venditore</span>
                    </div>
                    <div
                      className={`font-display font-extrabold text-xl sm:text-2xl tracking-tight mt-1 tabular-nums leading-tight ${rewardTheme.amount}`}
                    >
                      € {activeVoucher} in buoni benzina
                    </div>
                    <p className={`text-xs mt-1.5 leading-snug ${rewardTheme.sub}`}>
                      Incentivo riconosciuto al venditore per il pacchetto{' '}
                      <strong>{activeName}</strong>.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-xs text-slate-600 flex items-center gap-2.5">
                <Fuel className="w-4 h-4 text-slate-400 shrink-0" />
                <span>
                  I premi in buoni benzina sono previsti su{' '}
                  <strong className="text-slate-800">Silver (€ 50)</strong>,{' '}
                  <strong className="text-slate-800">Gold (€ 100)</strong> e{' '}
                  <strong className="text-slate-800">Platinum (€ 150)</strong>.
                </span>
              </div>
            )}

            {activeUsedDetailed ? (
              <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-5">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span className="font-display font-bold text-sm text-[#0B1F42]">
                      {activeUsedDetailed.name}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500 font-medium text-right">
                    {activeUsedDetailed.provider}
                  </span>
                </div>

                {activeUsedDetailed.note ? (
                  <p className="mt-3.5 text-xs text-slate-600 font-medium leading-relaxed">
                    {activeUsedDetailed.note}
                  </p>
                ) : (
                  <ul className="mt-3.5 space-y-2">
                    {activeUsedDetailed.coverages.map((cov) => (
                      <li
                        key={cov}
                        className="text-xs text-slate-700 flex items-start gap-2 leading-relaxed"
                      >
                        <span
                          className="text-emerald-700 font-bold select-none"
                          aria-hidden="true"
                        >
                          ·
                        </span>
                        <span className="font-medium">{cov}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ) : (
              <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span className="font-display font-bold text-sm text-[#0B1F42]">
                      Pacchetto {fallbackUsed.name}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500 font-medium">Stellantis F.S.</span>
                </div>

                {fallbackUsed.note ? (
                  <p className="text-xs text-slate-600 font-medium leading-relaxed">
                    {fallbackUsed.note}
                  </p>
                ) : (
                  <div className="bg-white border border-slate-200/90 rounded-lg p-3.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                      Coperture Stellantis Financial Services
                    </div>
                    <p className="text-xs font-semibold text-[#0B1F42] leading-relaxed">
                      {fallbackUsed.stellantisCoverage}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  const standardPackages = INSURANCE_PACKAGES.filter((p) => p.provider === 'Stellantis F.S.');
  const avveraPackages = INSURANCE_PACKAGES.filter((p) => p.provider === 'Avvera');
  const insideaPackages = INSURANCE_PACKAGES.filter(
    (p) => p.provider === 'Deutsche Bank · Insidea'
  );
  const activePackage =
    INSURANCE_PACKAGES.find((p) => p.id === selectedNewId) ?? INSURANCE_PACKAGES[0];
  const rewardTheme = getRewardTheme(activePackage.tier);

  return (
    <section className="no-print bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_3px_rgba(11,31,66,0.06)] p-6 sm:p-7">
      <div className="pb-5 border-b border-slate-200/90 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-[#0B1F42] tracking-tight">
            Pacchetti Assicurativi
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Seleziona un pacchetto per verificare le coperture incluse e il premio venditore in buoni
            benzina previsto.
          </p>
        </div>
        {onOpenDipPage && (
          <button
            type="button"
            onClick={onOpenDipPage}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#B00014] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Consulta D.I.P. Assicurativi (7 Partner)</span>
          </button>
        )}
      </div>

      <div className="grid lg:grid-cols-12 gap-7 pt-6 items-start">
        {/* Left Package Selectors */}
        <div className="lg:col-span-7 space-y-6">
          {/* Stellantis Financial Services Packages */}
          <div className="p-4 sm:p-5 rounded-xl border border-slate-200/90 bg-[#F8FAFC]">
            <div className="mb-3.5 flex items-center gap-3 flex-wrap">
              <FinanziariaLogo provider="stellantis" size="md" />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {standardPackages.map((pkg) => {
                const isSelected = pkg.id === selectedNewId;
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => setSelectedNewId(pkg.id)}
                    style={{ backgroundColor: pkg.swatchBg }}
                    className={`px-3 py-3 rounded-lg text-white font-display font-bold text-xs tracking-wide transition-all duration-150 cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'ring-2 ring-offset-2 ring-[#B00014] scale-[1.02] shadow-sm'
                        : 'hover:brightness-110'
                    }`}
                  >
                    {pkg.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Avvera Dedicated Packages */}
          <div className="p-4 sm:p-5 rounded-xl border border-slate-200/90 bg-[#F8FAFC]">
            <div className="mb-3.5 flex items-center gap-3 flex-wrap">
              <FinanziariaLogo provider="avvera" size="md" />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {avveraPackages.map((pkg) => {
                const isSelected = pkg.id === selectedNewId;
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => setSelectedNewId(pkg.id)}
                    style={{ backgroundColor: pkg.swatchBg }}
                    className={`px-3 py-3 rounded-lg text-white font-display font-bold text-xs tracking-wide transition-all duration-150 cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'ring-2 ring-offset-2 ring-[#B00014] scale-[1.02] shadow-sm'
                        : 'hover:brightness-110'
                    }`}
                  >
                    {pkg.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Deutsche Bank · Insidea Packages */}
          <div className="p-4 sm:p-5 rounded-xl border border-slate-200/90 bg-[#F8FAFC]">
            <div className="mb-3.5 flex items-center gap-3 flex-wrap">
              <FinanziariaLogo provider="deutsche-bank" size="md" />
              <FinanziariaLogo provider="insidea" size="md" />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {insideaPackages.map((pkg) => {
                const isSelected = pkg.id === selectedNewId;
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => setSelectedNewId(pkg.id)}
                    style={{ backgroundColor: pkg.swatchBg }}
                    className={`px-2.5 py-3 rounded-lg text-white font-display font-bold text-[11px] tracking-wide transition-all duration-150 cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'ring-2 ring-offset-2 ring-[#B00014] scale-[1.02] shadow-sm'
                        : 'hover:brightness-110'
                    }`}
                  >
                    {pkg.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Active Package Detail & Salesperson Fuel Voucher Incentive */}
        <div className="lg:col-span-5 space-y-4">
          {activePackage.voucherReward ? (
            <div
              className={`rounded-xl border-2 p-5 shadow-xs transition-all duration-150 ${rewardTheme.box}`}
            >
              <div className="flex items-start gap-3.5">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-xs ${rewardTheme.iconWrap}`}
                >
                  <Fuel className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div
                    className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${rewardTheme.eyebrow}`}
                  >
                    <Award className="w-3.5 h-3.5 shrink-0" />
                    <span>Premio Venditore</span>
                  </div>
                  <div
                    className={`font-display font-extrabold text-xl sm:text-2xl tracking-tight mt-1 tabular-nums leading-tight ${rewardTheme.amount}`}
                  >
                    € {activePackage.voucherReward} in buoni benzina
                  </div>
                  <p className={`text-xs mt-1.5 leading-snug ${rewardTheme.sub}`}>
                    Incentivo riconosciuto al venditore per il pacchetto{' '}
                    <strong>{activePackage.name}</strong>.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-xs text-slate-600 flex items-center gap-2.5">
              <Fuel className="w-4 h-4 text-slate-400 shrink-0" />
              <span>
                Pacchetto base: i premi in buoni benzina sono previsti su{' '}
                <strong className="text-slate-800">Silver (€ 50)</strong>,{' '}
                <strong className="text-slate-800">Gold (€ 100)</strong> e{' '}
                <strong className="text-slate-800">Platinum (€ 150)</strong>.
              </span>
            </div>
          )}

          <div className="bg-[#F8FAFC] border border-slate-200 rounded-xl p-5">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                <span className="font-display font-bold text-sm text-[#0B1F42]">
                  {activePackage.name}
                </span>
              </div>
              <span className="text-[11px] text-slate-500 font-medium text-right">
                {activePackage.provider}
              </span>
            </div>

            <ul className="mt-3.5 space-y-2">
              {activePackage.coverages.map((cov) => (
                <li
                  key={cov}
                  className="text-xs text-slate-700 flex items-start gap-2 leading-relaxed"
                >
                  <span className="text-emerald-700 font-bold select-none" aria-hidden="true">
                    ·
                  </span>
                  <span className="font-medium">{cov}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
};
