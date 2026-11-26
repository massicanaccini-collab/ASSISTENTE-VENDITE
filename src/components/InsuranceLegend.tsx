import React, { useState } from 'react';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import { INSURANCE_PACKAGES } from '../constants/packages';

interface InsuranceLegendProps {
  driveUrl: string;
}

export const InsuranceLegend: React.FC<InsuranceLegendProps> = ({ driveUrl }) => {
  const [selectedId, setSelectedId] = useState<string>('plat');

  const standardPackages = INSURANCE_PACKAGES.filter((p) => p.provider === 'Stellantis F.S.');
  const insideaPackages = INSURANCE_PACKAGES.filter((p) => p.provider === 'Deutsche Bank · Insidea');
  const activePackage = INSURANCE_PACKAGES.find((p) => p.id === selectedId) ?? INSURANCE_PACKAGES[0];

  return (
    <section className="no-print bg-white border border-slate-200 rounded-xl p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900">
            Legenda Pacchetti Assicurativi
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Seleziona un pacchetto per verificare le coperture minime incluse nei listini Stellantis F.S. e Deutsche Bank Insidea.
          </p>
        </div>

        {driveUrl && (
          <a
            href={driveUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#B00014] hover:bg-[#930011] text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            Schede Tecniche Assicurative
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      <div className="grid lg:grid-cols-12 gap-6 pt-5 items-start">
        {/* Left Package Selectors */}
        <div className="lg:col-span-7 space-y-4">
          <div>
            <p className="text-xs font-semibold text-slate-500 mb-2">Stellantis F.S.</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {standardPackages.map((pkg) => {
                const isSelected = pkg.id === selectedId;
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => setSelectedId(pkg.id)}
                    style={{ backgroundColor: pkg.swatchBg }}
                    className={`px-3 py-2.5 rounded-lg text-white font-display font-bold text-xs tracking-wide transition-transform duration-150 cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'ring-2 ring-offset-2 ring-slate-900 scale-[1.02]'
                        : 'opacity-85 hover:opacity-100'
                    }`}
                  >
                    {pkg.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-slate-500 mb-2">Deutsche Bank · Insidea</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {insideaPackages.map((pkg) => {
                const isSelected = pkg.id === selectedId;
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => setSelectedId(pkg.id)}
                    style={{ backgroundColor: pkg.swatchBg }}
                    className={`px-2.5 py-2.5 rounded-lg text-white font-display font-bold text-[11px] tracking-wide transition-transform duration-150 cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'ring-2 ring-offset-2 ring-slate-900 scale-[1.02]'
                        : 'opacity-85 hover:opacity-100'
                    }`}
                  >
                    {pkg.name}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Active Package Detail */}
        <div className="lg:col-span-5 bg-[#F8FAFC] border border-slate-200 rounded-lg p-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
              <span className="font-display font-bold text-sm text-slate-900">
                {activePackage.name}
              </span>
            </div>
            <span className="text-xs text-slate-500">{activePackage.provider}</span>
          </div>

          <ul className="mt-3 space-y-2">
            {activePackage.coverages.map((cov) => (
              <li key={cov} className="text-xs text-slate-700 flex items-start gap-2 leading-relaxed">
                <span className="text-emerald-700 font-bold select-none" aria-hidden="true">
                  ·
                </span>
                <span className="font-medium">{cov}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
};
