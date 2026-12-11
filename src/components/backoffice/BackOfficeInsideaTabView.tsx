import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  FilePlus2,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  computeInsideaPolicyLine,
  deleteBackOfficeInsideaPractice,
  extractSaleInsideaPolicies,
  INSIDEA_ORIGIN_LABELS,
  printInsideaPracticeArchivioPdf,
  saleHasInsideaPolicies,
} from '../../services/backOfficeInsideaService';
import {
  BO_SALE_PAYMENT_LABELS,
  isBackOfficeOwnerAdmin,
} from '../../services/backOfficeSalesService';
import type {
  BackOfficeInsideaOriginType,
  BackOfficeInsideaPracticeDoc,
  BackOfficeSaleDoc,
  UserProfileDoc,
} from '../../types';

interface BackOfficeInsideaTabViewProps {
  sales: BackOfficeSaleDoc[];
  insideaPractices: BackOfficeInsideaPracticeDoc[];
  insideaBySaleId: Record<string, BackOfficeInsideaPracticeDoc[]>;
  isFiManager: boolean;
  userProfile: UserProfileDoc;
  onActivateFromSale: (sale: BackOfficeSaleDoc) => void;
  onOpenManualModal: (defaultOrigin: 'RINNOVO_MANUALE' | 'PRATICA_VECCHIA') => void;
  onOpenRenewalFromPractice: (practice: BackOfficeInsideaPracticeDoc) => void;
  onEditPractice: (practice: BackOfficeInsideaPracticeDoc) => void;
  onStatusMessage: (msg: string) => void;
}

function formatEur(n: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(n) || 0);
}

function formatDateIT(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export const BackOfficeInsideaTabView: React.FC<BackOfficeInsideaTabViewProps> = ({
  sales,
  insideaPractices,
  insideaBySaleId,
  isFiManager,
  userProfile,
  onActivateFromSale,
  onOpenManualModal,
  onOpenRenewalFromPractice,
  onEditPractice,
  onStatusMessage,
}) => {
  const isOwnerAdmin = useMemo(() => isBackOfficeOwnerAdmin(userProfile), [userProfile]);

  // Sub-panel 1 (Venduto -> Da Attivare) filters
  const [vendutoSearch, setVendutoSearch] = useState('');
  const [vendutoPaymentFilter, setVendutoPaymentFilter] = useState<'ALL' | 'CONTANTI' | 'RATEALE'>('ALL');
  const [vendutoStatusFilter, setVendutoStatusFilter] = useState<'PENDING' | 'ALL' | 'ACTIVATED'>('PENDING');

  // Sub-panel 2 (Registro Fatturato & Provvigioni Insidea) filters
  const [regSearch, setRegSearch] = useState('');
  const [regMonthFilter, setRegMonthFilter] = useState<string>('ALL');
  const [regOriginFilter, setRegOriginFilter] = useState<'ALL' | BackOfficeInsideaOriginType>('ALL');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // All non-cancelled Venduto contracts (Rateale AND Contanti) that include Insidea policies
  const vendutoWithInsidea = useMemo(() => {
    return sales
      .filter((s) => saleHasInsideaPolicies(s))
      .map((s) => {
        const linkedPractices = insideaBySaleId[s.id] || [];
        const policies = extractSaleInsideaPolicies(s);
        return {
          sale: s,
          policies,
          linkedPractices,
          isActivated: linkedPractices.length > 0,
          isContanti: s.modalitaPagamento === 'CONTANTI',
        };
      });
  }, [sales, insideaBySaleId]);

  const pendingCount = useMemo(
    () => vendutoWithInsidea.filter((row) => !row.isActivated).length,
    [vendutoWithInsidea]
  );

  const filteredVenduto = useMemo(() => {
    const q = vendutoSearch.trim().toLowerCase();
    return vendutoWithInsidea.filter((row) => {
      if (vendutoStatusFilter === 'PENDING' && row.isActivated) return false;
      if (vendutoStatusFilter === 'ACTIVATED' && !row.isActivated) return false;
      if (vendutoPaymentFilter === 'CONTANTI' && !row.isContanti) return false;
      if (vendutoPaymentFilter === 'RATEALE' && row.isContanti) return false;
      if (q) {
        const hay = [
          row.sale.clienteNome,
          row.sale.numeroContratto,
          row.sale.targa,
          row.sale.telaio,
          row.sale.marca,
          row.sale.modello,
          row.sale.venditoreNome,
          ...row.policies.map((p) => p.nome),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [vendutoWithInsidea, vendutoSearch, vendutoPaymentFilter, vendutoStatusFilter]);

  // Available months in Insidea register
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const p of insideaPractices) {
      if (p.meseCompetenza) set.add(p.meseCompetenza);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [insideaPractices]);

  const filteredRegister = useMemo(() => {
    const q = regSearch.trim().toLowerCase();
    return insideaPractices.filter((p) => {
      if (regMonthFilter !== 'ALL' && p.meseCompetenza !== regMonthFilter) return false;
      if (regOriginFilter !== 'ALL' && p.originType !== regOriginFilter) return false;
      if (q) {
        const hay = [
          p.protocollo,
          p.clienteNome,
          p.numeroContratto,
          p.targa,
          p.telaio,
          p.marca,
          p.modello,
          p.venditoreNome,
          ...p.polizze.map((pol) => pol.nome),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [insideaPractices, regSearch, regMonthFilter, regOriginFilter]);

  const kpis = useMemo(() => {
    let totaleFatturato = 0;
    let totaleProvvigioni = 0;
    let rinnoviCount = 0;
    for (const p of filteredRegister) {
      totaleFatturato += Number(p.totaleFatturato) || 0;
      totaleProvvigioni += Number(p.totaleProvvigioni) || 0;
      if (
        p.originType === 'RINNOVO_MANUALE' ||
        p.polizze.some((pol) => pol.tipoPolizza === 'FLEXY' && pol.numeroRinnovo > 0)
      ) {
        rinnoviCount += 1;
      }
    }
    return {
      praticheCount: filteredRegister.length,
      rinnoviCount,
      totaleFatturato,
      totaleProvvigioni,
    };
  }, [filteredRegister]);

  const handleDeletePractice = async (practice: BackOfficeInsideaPracticeDoc) => {
    if (!isOwnerAdmin || deletingId) return;
    setDeletingId(practice.id);
    try {
      await deleteBackOfficeInsideaPractice(practice.id, userProfile);
      onStatusMessage(`Pratica Insidea ${practice.protocollo} eliminata.`);
    } catch (err: any) {
      onStatusMessage(err?.message || 'Errore durante eliminazione pratica Insidea.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
            Da Attivare dal Venduto
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-black text-[#B00014] tabular-nums">
              {pendingCount}
            </span>
            <span className="text-[11px] font-semibold text-slate-500">
              Rateali &amp; Contanti
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
            Pratiche Insidea Registrate
          </div>
          <div className="mt-1.5 flex items-baseline justify-between">
            <span className="font-mono text-2xl font-black text-[#0B1F42] tabular-nums">
              {kpis.praticheCount}
            </span>
            <span className="text-[11px] font-semibold text-slate-500">
              di cui {kpis.rinnoviCount} rinnovi Flexy
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
            Fatturato Insidea (Filtro)
          </div>
          <div className="mt-1.5 font-mono text-2xl font-black text-[#0B1F42] tabular-nums">
            {formatEur(kpis.totaleFatturato)}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Include Flexy Omaggio 1–4 rinnovi
          </div>
        </div>

        <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 shadow-xs">
          <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
            Provvigioni Fatturato Insidea
          </div>
          <div className="mt-1.5 font-mono text-2xl font-black text-emerald-800 tabular-nums">
            {formatEur(kpis.totaleProvvigioni)}
          </div>
          <div className="text-[11px] text-emerald-700 mt-0.5">
            45% Vendute/Shield/Luxury/One Shot/5°+ rin.
          </div>
        </div>
      </section>

      {/* Manual Entry Quick Bar */}
      {isFiManager && (
        <section className="bg-gradient-to-r from-[#0B1F42] to-[#132E5E] text-white rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
          <div className="min-w-0">
            <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
              Inserimento Manuale Pratiche Insidea
            </div>
            <p className="text-xs sm:text-sm text-slate-200 mt-0.5">
              Registra manualmente rinnovi polizze Flexy (con contatore rinnovo 1–4 omaggio / 5+) o
              pratiche Insidea vecchie non presenti nel Venduto.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onOpenManualModal('RINNOVO_MANUALE')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold tracking-wide transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>+ Registra Rinnovo Manuale</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenManualModal('PRATICA_VECCHIA')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/12 hover:bg-white/20 border border-white/20 text-white text-xs font-extrabold tracking-wide transition-colors cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>+ Inserisci Pratica Vecchia</span>
            </button>
          </div>
        </section>
      )}

      {/* PANEL 1: Contratti del Venduto (Rateale + Contanti) con Polizze Insidea */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-[#0B1F42] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#B00014]" />
              <span>Contratti del Venduto con Polizze Insidea (Rateali &amp; Contanti)</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Richiama qualsiasi cliente venduto con polizza Insidea (sia finanziamento che contanti)
              e registra la data di attivazione per generare il protocollo Insidea.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={vendutoSearch}
                onChange={(e) => setVendutoSearch(e.target.value)}
                placeholder="Cerca cliente, contratto, targa..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 w-56 focus:outline-none focus:border-[#0B1F42]"
              />
            </div>

            <select
              value={vendutoPaymentFilter}
              onChange={(e) => setVendutoPaymentFilter(e.target.value as any)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700"
            >
              <option value="ALL">Tutti (Rateali + Contanti)</option>
              <option value="RATEALE">Solo Rateali / Leasing</option>
              <option value="CONTANTI">Solo Contanti</option>
            </select>

            <select
              value={vendutoStatusFilter}
              onChange={(e) => setVendutoStatusFilter(e.target.value as any)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700"
            >
              <option value="PENDING">Da Attivare ({pendingCount})</option>
              <option value="ALL">Tutti ({vendutoWithInsidea.length})</option>
              <option value="ACTIVATED">Già Attivate</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-extrabold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Contratto / Data</th>
                <th className="py-3 px-4">Cliente &amp; Venditore</th>
                <th className="py-3 px-4">Veicolo / Targa</th>
                <th className="py-3 px-4">Pagamento</th>
                <th className="py-3 px-4">Polizze Insidea Vendute</th>
                <th className="py-3 px-4 text-right">Stato / Azione</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredVenduto.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 px-4 text-center text-slate-500">
                    Nessun contratto trovato con i filtri selezionati.
                  </td>
                </tr>
              ) : (
                filteredVenduto.map(({ sale, policies, linkedPractices, isActivated, isContanti }) => (
                  <tr key={sale.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono font-extrabold text-[#0B1F42]">
                        {sale.numeroContratto}
                      </div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {formatDateIT(sale.dataContratto)}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900">{sale.clienteNome}</div>
                      <div className="text-[11px] text-slate-500">{sale.venditoreNome || '—'}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800">
                        {[sale.marca, sale.modello].filter(Boolean).join(' ') || '—'}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500">
                        {sale.targa || 'Da targare'}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                          isContanti
                            ? 'bg-sky-50 text-sky-900 border-sky-200'
                            : 'bg-indigo-50 text-indigo-900 border-indigo-200'
                        }`}
                      >
                        {BO_SALE_PAYMENT_LABELS[sale.modalitaPagamento] || sale.modalitaPagamento}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap gap-1.5">
                        {policies.map((pol) => (
                          <span
                            key={pol.id}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-800"
                          >
                            <span>{pol.nome}</span>
                            {pol.modalita === 'OMAGGIO' && (
                              <span className="text-amber-700 font-bold">(Omaggio)</span>
                            )}
                            {pol.importoFatturato > 0 && (
                              <span className="font-mono text-slate-600">
                                · {formatEur(pol.importoFatturato)}
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {isActivated ? (
                        <div className="inline-flex flex-col items-end gap-1">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-extrabold text-emerald-800 font-mono">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                            <span>Attivata · {linkedPractices[0].protocollo}</span>
                          </span>
                          {isFiManager && (
                            <button
                              type="button"
                              onClick={() => onOpenRenewalFromPractice(linkedPractices[0])}
                              className="text-[11px] font-bold text-[#0B1F42] hover:text-[#B00014] underline cursor-pointer"
                            >
                              + Registra Rinnovo
                            </button>
                          )}
                        </div>
                      ) : isFiManager ? (
                        <button
                          type="button"
                          onClick={() => onActivateFromSale(sale)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold tracking-wide shadow-xs transition-colors cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Registra Attivazione Insidea</span>
                        </button>
                      ) : (
                        <span className="text-[11px] font-semibold text-slate-400">In attesa</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* PANEL 2: Registro Fatturato & Provvigioni Insidea */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-[#0B1F42]">
              Registro Fatturato &amp; Provvigioni Insidea (Protocolli Attivati e Rinnovi)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Elenco completo di tutte le attivazioni da Venduto, rinnovi Flexy e pratiche vecchie
              inserite a mano.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={regSearch}
                onChange={(e) => setRegSearch(e.target.value)}
                placeholder="Cerca protocollo, cliente, targa..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-slate-900 w-56 focus:outline-none focus:border-[#0B1F42]"
              />
            </div>

            <select
              value={regMonthFilter}
              onChange={(e) => setRegMonthFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 font-mono"
            >
              <option value="ALL">Tutti i mesi</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <select
              value={regOriginFilter}
              onChange={(e) => setRegOriginFilter(e.target.value as any)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700"
            >
              <option value="ALL">Tutte le origini</option>
              <option value="VENDUTO_RATEALE">Venduto Rateale</option>
              <option value="VENDUTO_CONTANTI">Venduto Contanti</option>
              <option value="RINNOVO_MANUALE">Rinnovo Manuale</option>
              <option value="PRATICA_VECCHIA">Pratica Vecchia / Pregressa</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-extrabold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Protocollo / Data Att.</th>
                <th className="py-3 px-4">Cliente / Contratto</th>
                <th className="py-3 px-4">Veicolo / Targa</th>
                <th className="py-3 px-4">Polizze &amp; Rinnovo</th>
                <th className="py-3 px-4 text-right">Fatturato Insidea</th>
                <th className="py-3 px-4 text-right">Provvigione</th>
                <th className="py-3 px-4 text-right">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRegister.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 px-4 text-center text-slate-500">
                    Nessuna pratica Insidea registrata con i filtri selezionati.
                  </td>
                </tr>
              ) : (
                filteredRegister.map((practice) => {
                  const hasFlexy = practice.polizze.some((p) => p.tipoPolizza === 'FLEXY');
                  return (
                    <tr key={practice.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono font-black text-[#0B1F42]">
                          {practice.protocollo}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          Att. {formatDateIT(practice.dataAttivazione)}
                        </div>
                        <div className="text-[10px] font-bold text-slate-500 mt-0.5">
                          {INSIDEA_ORIGIN_LABELS[practice.originType]}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900">{practice.clienteNome}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {practice.numeroContratto || 'Pratica manuale'}
                          {practice.venditoreNome ? ` · ${practice.venditoreNome}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-800">
                          {[practice.marca, practice.modello].filter(Boolean).join(' ') || '—'}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {practice.targa || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="space-y-1">
                          {practice.polizze.map((pol) => {
                            const calc = computeInsideaPolicyLine(pol);
                            return (
                              <div key={pol.id} className="flex flex-wrap items-center gap-1.5">
                                <span className="font-bold text-slate-800">{pol.nome}</span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                                    pol.modalita === 'OMAGGIO'
                                      ? 'bg-amber-100 text-amber-900'
                                      : 'bg-emerald-100 text-emerald-900'
                                  }`}
                                >
                                  {pol.modalita === 'OMAGGIO' ? 'OMAGGIO' : 'VENDITA'}
                                </span>
                                {pol.tipoPolizza === 'FLEXY' && pol.numeroRinnovo > 0 && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[10px] font-bold text-[#0B1F42]">
                                    Rinnovo #{pol.numeroRinnovo}
                                  </span>
                                )}
                                {calc.isFlexyOmaggioNoCommission && (
                                  <span className="text-[10px] font-semibold text-amber-800">
                                    (No provv. 1–4)
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap font-mono font-bold text-[#0B1F42] tabular-nums">
                        {formatEur(practice.totaleFatturato)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap font-mono font-black tabular-nums">
                        <span
                          className={
                            practice.totaleProvvigioni > 0 ? 'text-emerald-700' : 'text-amber-700'
                          }
                        >
                          {formatEur(practice.totaleProvvigioni)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {isFiManager && hasFlexy && (
                            <button
                              type="button"
                              onClick={() => onOpenRenewalFromPractice(practice)}
                              title="Registra Rinnovo successivo Flexy"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[11px] font-bold text-emerald-800 transition-colors cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" />
                              <span>Rinnovo</span>
                            </button>
                          )}
                          {isFiManager && (
                            <button
                              type="button"
                              onClick={() => onEditPractice(practice)}
                              title="Modifica Pratica Insidea"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-bold text-[#0B1F42] transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Modifica</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => printInsideaPracticeArchivioPdf(practice)}
                            title="Stampa Scheda Archivio PDF"
                            className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition-colors cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                          {isOwnerAdmin && (
                            <button
                              type="button"
                              disabled={deletingId === practice.id}
                              onClick={() => handleDeletePractice(practice)}
                              title="Elimina Pratica Insidea"
                              className="p-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 transition-colors cursor-pointer disabled:opacity-40"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
