import React, { useEffect, useMemo, useState } from 'react';
import { Headphones, PhoneCall, Printer, Users } from 'lucide-react';
import { printBackOfficeBdcSummary } from '../../services/backOfficePrintService';
import {
  BO_SALE_COMPANY_META,
  getAllowedBackOfficeSaleCompanies,
  isContractReversed,
  isStornoContract,
  subscribeBackOfficeSales,
} from '../../services/backOfficeSalesService';
import type { BackOfficeSaleCompany, BackOfficeSaleDoc, UserProfileDoc } from '../../types';
import { DealershipCompanyLogo } from '../BrandLogos';

interface BackOfficeBdcWorkspaceProps {
  userProfile: UserProfileDoc;
}

export const BackOfficeBdcWorkspace: React.FC<BackOfficeBdcWorkspaceProps> = ({ userProfile }) => {
  const allowedCompanies = useMemo(
    () => getAllowedBackOfficeSaleCompanies(userProfile),
    [userProfile]
  );
  const [activeCompany, setActiveCompany] = useState<BackOfficeSaleCompany>(
    allowedCompanies[0] || 'PALMUCCI SPA'
  );
  const [sales, setSales] = useState<BackOfficeSaleDoc[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (allowedCompanies.length > 0 && !allowedCompanies.includes(activeCompany)) {
      setActiveCompany(allowedCompanies[0]);
    }
  }, [allowedCompanies, activeCompany]);

  useEffect(() => {
    setLoading(true);
    const unsub = subscribeBackOfficeSales(
      activeCompany,
      (items) => {
        setSales(items);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, [activeCompany]);

  const companyMeta = BO_SALE_COMPANY_META[activeCompany];
  const currentMonth = new Date().toISOString().slice(0, 7);

  const summary = useMemo(() => {
    const valid = sales.filter(
      (s) => s.statoPratica !== 'ANNULLATA' && !isStornoContract(s) && !isContractReversed(s)
    );
    const thisMonth = valid.filter((s) => s.meseCompetenza === currentMonth);
    const withPhone = valid.filter((s) => Boolean(s.clienteTelefono?.trim())).length;
    const withEmail = valid.filter((s) => Boolean(s.clienteEmail?.trim())).length;
    const withMediazione = valid.filter((s) => s.hasMediazione).length;

    const bySellerMap = new Map<string, { total: number; nuovo: number; km0: number; usato: number }>();
    for (const s of thisMonth) {
      const seller = s.venditoreNome || 'Non assegnato';
      const entry = bySellerMap.get(seller) || { total: 0, nuovo: 0, km0: 0, usato: 0 };
      entry.total += 1;
      if (s.canaleVendita === 'NUOVO') entry.nuovo += 1;
      else if (s.canaleVendita === 'KM0') entry.km0 += 1;
      else if (s.canaleVendita === 'USATO') entry.usato += 1;
      bySellerMap.set(seller, entry);
    }

    const bySeller = Array.from(bySellerMap.entries())
      .map(([name, counts]) => ({ name, ...counts }))
      .sort((a, b) => b.total - a.total);

    return {
      totalContracts: valid.length,
      monthContracts: thisMonth.length,
      withPhone,
      withEmail,
      withMediazione,
      bySeller,
    };
  }, [sales, currentMonth]);

  return (
    <div className="max-w-[1640px] mx-auto space-y-5">
      {/* Header */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-slate-500">
              3° Gestione BDC <span aria-hidden="true">·</span> {companyMeta.societa}
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight">
              Gestione BDC — Business Development Center
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
              Area dedicata alla gestione lead, appuntamenti showroom, recall clienti e monitoraggio
              conversioni sui contratti registrati per {companyMeta.shortLabel}.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start">
            {allowedCompanies.length > 1 && (
              <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
                {allowedCompanies.map((comp) => (
                  <button
                    key={comp}
                    type="button"
                    onClick={() => setActiveCompany(comp)}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      activeCompany === comp
                        ? 'bg-[#0B1F42] text-white shadow-sm'
                        : 'text-slate-600 hover:text-[#0B1F42]'
                    }`}
                  >
                    <DealershipCompanyLogo
                      companyId={comp === 'PALMUCCI SPA' ? 'palmucci' : 'nuova-4m'}
                      size="sm"
                      className="h-3.5"
                    />
                    <span>{BO_SALE_COMPANY_META[comp].shortLabel}</span>
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                printBackOfficeBdcSummary(
                  activeCompany,
                  currentMonth,
                  summary,
                  userProfile.displayName || userProfile.email
                )
              }
              disabled={loading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-[#0B1F42]" />
              <span>Stampa</span>
            </button>
          </div>
        </div>

        {/* Live Context KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5 pt-5 border-t border-slate-100">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500">Contratti Mese Corrente ({currentMonth})</div>
            <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42] mt-1">
              {loading ? '—' : summary.monthContracts}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500">Anagrafiche con Telefono</div>
            <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42] mt-1">
              {loading ? '—' : summary.withPhone}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500">Anagrafiche con Email</div>
            <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42] mt-1">
              {loading ? '—' : summary.withEmail}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500">Contratti con Mediazione</div>
            <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42] mt-1">
              {loading ? '—' : summary.withMediazione}
            </div>
          </div>
        </div>
      </section>

      {/* Two-Column Operational Readiness + Live Seller Conversion Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#0B1F42] text-white flex items-center justify-center shrink-0">
              <Headphones className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                Struttura Operativa BDC
              </h2>
              <p className="text-xs text-slate-500">
                Piattaforma pronta per configurazione campi e flussi dedicati
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 text-xs">
            <div className="py-3 space-y-0.5">
              <div className="font-bold text-[#0B1F42]">01. Gestione Lead &amp; Fonti Contatto</div>
              <p className="text-slate-600 leading-relaxed">
                Registrazione contatti web, telefono, portali, campagne marketing e assegnazione ai
                venditori di sede.
              </p>
            </div>
            <div className="py-3 space-y-0.5">
              <div className="font-bold text-[#0B1F42]">02. Agenda Appuntamenti &amp; Recall</div>
              <p className="text-slate-600 leading-relaxed">
                Pianificazione appuntamenti showroom, esiti chiamata, ricontatti programmati e
                storico interazioni cliente.
              </p>
            </div>
            <div className="py-3 space-y-0.5">
              <div className="font-bold text-[#0B1F42]">03. Raccordo Conversione Contratti</div>
              <p className="text-slate-600 leading-relaxed">
                Collegamento diretto con i contratti registrati in 1° Gestione Contratti Back Office
                per misurare i tassi di conversione per canale e venditore.
              </p>
            </div>
          </div>
        </section>

        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Users className="w-4 h-4 text-[#0B1F42]" />
              <div>
                <h2 className="font-display text-sm font-extrabold text-[#0B1F42]">
                  Contratti Mese Corrente per Venditore ({currentMonth})
                </h2>
                <p className="text-[11px] text-slate-500">
                  Dati sincronizzati dal registro Back Office — {companyMeta.shortLabel}
                </p>
              </div>
            </div>
            <PhoneCall className="w-4 h-4 text-slate-400" />
          </div>

          {loading ? (
            <div className="p-8 text-center text-xs text-slate-500">Caricamento riepilogo...</div>
          ) : summary.bySeller.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Nessun contratto registrato nel mese corrente ({currentMonth}) per{' '}
              {companyMeta.shortLabel}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                    <th className="py-2.5 px-4">Venditore</th>
                    <th className="py-2.5 px-4 text-right">Nuovo</th>
                    <th className="py-2.5 px-4 text-right">Km Zero</th>
                    <th className="py-2.5 px-4 text-right">Usato</th>
                    <th className="py-2.5 px-4 text-right">Totale</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {summary.bySeller.map((row) => (
                    <tr key={row.name} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 font-sans font-semibold text-slate-900">
                        {row.name}
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-700">{row.nuovo}</td>
                      <td className="py-2.5 px-4 text-right text-slate-700">{row.km0}</td>
                      <td className="py-2.5 px-4 text-right text-slate-700">{row.usato}</td>
                      <td className="py-2.5 px-4 text-right font-bold text-[#0B1F42]">
                        {row.total}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
