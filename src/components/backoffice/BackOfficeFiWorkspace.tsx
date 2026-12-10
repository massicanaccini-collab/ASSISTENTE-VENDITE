import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  FileSpreadsheet,
  Landmark,
  Lock,
  Printer,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  printBackOfficeFiRegistry,
  printBackOfficeSingleContract,
} from '../../services/backOfficePrintService';
import {
  BO_FI_STRUTTURA_LABELS,
  BO_SALE_CHANNEL_LABELS,
  BO_SALE_COMPANY_META,
  BO_SALE_PAYMENT_LABELS,
  BO_SALE_PRACTICE_STATUS_LABELS,
  createEmptySalesCatalog,
  deleteBackOfficeSale,
  getAllowedBackOfficeSaleCompanies,
  isBackOfficeOwnerAdmin,
  isContractReversed,
  isFiManagerUser,
  isFiPaymentMethod,
  isStornoContract,
  subscribeBackOfficeSales,
  subscribeBackOfficeSalesCatalog,
} from '../../services/backOfficeSalesService';
import type {
  BackOfficeSaleCompany,
  BackOfficeSaleDoc,
  BackOfficeSalesCatalogDoc,
  UserProfileDoc,
} from '../../types';
import { DealershipCompanyLogo } from '../BrandLogos';
import { BackOfficeFiPracticeModal } from './BackOfficeFiPracticeModal';
import { BackOfficeFiTariffeImportModal } from './BackOfficeFiTariffeImportModal';

export type BackOfficeFiSectionMode = 'venduto' | 'fatturato';

interface BackOfficeFiWorkspaceProps {
  userProfile: UserProfileDoc;
  mode: BackOfficeFiSectionMode;
  onChangeMode: (next: BackOfficeFiSectionMode) => void;
}

function formatEuro(value: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

function formatDateIT(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '—';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

function isSaleFatturata(sale: BackOfficeSaleDoc): boolean {
  return Boolean(
    sale.statoPratica === 'FATTURATA' ||
      sale.statoPratica === 'CONSEGNATA' ||
      sale.statoPratica === 'IMMATRICOLATA' ||
      sale.targa?.trim() ||
      sale.dataCcf?.trim()
  );
}

export const BackOfficeFiWorkspace: React.FC<BackOfficeFiWorkspaceProps> = ({
  userProfile,
  mode,
  onChangeMode,
}) => {
  const allowedCompanies = useMemo(
    () => getAllowedBackOfficeSaleCompanies(userProfile),
    [userProfile]
  );
  const isFiManager = useMemo(() => isFiManagerUser(userProfile), [userProfile]);
  const isOwnerAdmin = useMemo(() => isBackOfficeOwnerAdmin(userProfile), [userProfile]);
  const [ownerDeleteTarget, setOwnerDeleteTarget] = useState<BackOfficeSaleDoc | null>(null);
  const [ownerDeleting, setOwnerDeleting] = useState(false);

  const [activeCompany, setActiveCompany] = useState<BackOfficeSaleCompany>(
    allowedCompanies[0] || 'PALMUCCI SPA'
  );
  const [sales, setSales] = useState<BackOfficeSaleDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<BackOfficeSalesCatalogDoc>(() =>
    createEmptySalesCatalog(allowedCompanies[0] || 'PALMUCCI SPA')
  );

  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [paymentFilter, setPaymentFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);
  const [tariffeImportOpen, setTariffeImportOpen] = useState(false);
  const [tariffeInitialTab, setTariffeInitialTab] = useState<'tariffe' | 'multipliers'>('tariffe');
  const [tariffeInitialFinanziaria, setTariffeInitialFinanziaria] = useState<string>('');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const openTariffeModal = (
    tab: 'tariffe' | 'multipliers' = 'tariffe',
    finanziaria?: string
  ) => {
    setTariffeInitialTab(tab);
    setTariffeInitialFinanziaria(finanziaria || '');
    setTariffeImportOpen(true);
  };

  useEffect(() => {
    if (allowedCompanies.length > 0 && !allowedCompanies.includes(activeCompany)) {
      setActiveCompany(allowedCompanies[0]);
    }
  }, [allowedCompanies, activeCompany]);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    const unsub = subscribeBackOfficeSales(
      activeCompany,
      (items) => {
        setSales(items);
        setLoading(false);
      },
      (err) => {
        setLoadError(err.message || 'Errore nel caricamento pratiche finanziarie.');
        setLoading(false);
      }
    );
    return () => unsub();
  }, [activeCompany]);

  useEffect(() => {
    const unsub = subscribeBackOfficeSalesCatalog(activeCompany, (cat) => setCatalog(cat));
    return () => unsub();
  }, [activeCompany]);

  const companyMeta = BO_SALE_COMPANY_META[activeCompany];

  const activeNonCancelled = useMemo(
    () =>
      sales.filter(
        (s) =>
          s.statoPratica !== 'ANNULLATA' &&
          !isStornoContract(s) &&
          !isContractReversed(s)
      ),
    [sales]
  );

  const fiEligibleSales = useMemo(
    () => activeNonCancelled.filter((s) => isFiPaymentMethod(s.modalitaPagamento)),
    [activeNonCancelled]
  );

  const modeScopedSales = useMemo(
    () =>
      mode === 'fatturato'
        ? fiEligibleSales.filter((s) => isSaleFatturata(s))
        : fiEligibleSales,
    [fiEligibleSales, mode]
  );

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const s of fiEligibleSales) {
      if (s.meseCompetenza) set.add(s.meseCompetenza);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [fiEligibleSales]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return modeScopedSales.filter((s) => {
      if (monthFilter !== 'ALL' && s.meseCompetenza !== monthFilter) return false;
      if (paymentFilter !== 'ALL' && s.modalitaPagamento !== paymentFilter) return false;
      if (!q) return true;
      return [
        s.numeroContratto,
        s.codiceCliente,
        s.clienteNome,
        s.comuneResidenza,
        s.provinciaResidenza,
        s.clienteTelefono,
        s.clienteEmail,
        s.venditoreNome,
        s.marca,
        s.modello,
        s.targa,
        s.fiFinanziaria,
        s.fiProdotto,
        s.fiTariffa,
        s.finanziaria,
        s.fiServizi,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [modeScopedSales, monthFilter, paymentFilter, searchQuery]);

  const kpis = useMemo(() => {
    let volumeFinanziato = 0;
    let remunerativitaTot = 0;
    let compilateFi = 0;

    for (const s of filteredRows) {
      const importo = s.fiCapitaleFinanziato || s.fiImportoDaLiquidare || s.fiImportoFinanziato || 0;
      const remTot = s.fiTotaleRemunerazione ?? s.fiRemunerativita ?? 0;
      volumeFinanziato += importo;
      remunerativitaTot += remTot;
      if (
        s.fiFinanziaria ||
        importo > 0 ||
        s.fiStruttura ||
        s.fiProdotto ||
        remTot !== 0 ||
        (s.fiGettoniExtra ?? 0) > 0 ||
        (s.fiRistornoSpese ?? 0) > 0 ||
        s.fiServizi
      ) {
        compilateFi += 1;
      }
    }

    const totalBaseForPenetration =
      mode === 'fatturato'
        ? activeNonCancelled.filter((s) => isSaleFatturata(s)).length
        : activeNonCancelled.length;
    const penetrationPct =
      totalBaseForPenetration > 0
        ? Math.round((modeScopedSales.length / totalBaseForPenetration) * 1000) / 10
        : 0;

    return {
      pratiche: filteredRows.length,
      compilateFi,
      volumeFinanziato,
      remunerativitaTot,
      penetrationPct,
    };
  }, [filteredRows, mode, activeNonCancelled, modeScopedSales.length]);

  const selectedSale = useMemo(
    () => (selectedSaleId ? sales.find((s) => s.id === selectedSaleId) || null : null),
    [sales, selectedSaleId]
  );

  const handleOpenPractice = (sale: BackOfficeSaleDoc) => {
    setSelectedSaleId(sale.id);
  };

  const handleConfirmOwnerDeleteRow = async () => {
    if (!ownerDeleteTarget || !isOwnerAdmin) return;
    setOwnerDeleting(true);
    setLoadError(null);
    try {
      await deleteBackOfficeSale(ownerDeleteTarget.id, ownerDeleteTarget.company, userProfile);
      setFeedbackMsg(
        `Scrittura ${ownerDeleteTarget.numeroContratto} eliminata definitivamente dal database.`
      );
      setOwnerDeleteTarget(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Errore durante eliminazione definitiva.');
      setOwnerDeleteTarget(null);
    } finally {
      setOwnerDeleting(false);
    }
  };

  return (
    <div className="max-w-[1640px] mx-auto space-y-5">
      {/* Header */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-slate-500">
              2° Gestione Finanziamenti F.&amp;I. Manager <span aria-hidden="true">/</span>{' '}
              {mode === 'venduto' ? 'a) Venduto' : 'b) Fatturato'}
              <span aria-hidden="true"> · </span>
              {isFiManager ? 'Modifica F&I abilitata' : 'Solo lettura (modifica riservata F&I Manager)'}
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight">
              {mode === 'venduto'
                ? `Finanziamenti Venduto — ${companyMeta.shortLabel}`
                : `Finanziamenti Fatturato — ${companyMeta.shortLabel}`}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
              {mode === 'venduto'
                ? 'Tutti i contratti con pagamento Rateale, Leasing o Noleggio inseriti dal Back Office, con finanziaria, importo finanziato, servizi e remuneratività F&I.'
                : 'Pratiche Rateali, Leasing e Noleggio su vetture già targate / immatricolate / fatturate per il controllo del fatturato e della remuneratività maturata.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Sub-section Switcher: a) Venduto | b) Fatturato */}
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => onChangeMode('venduto')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'venduto'
                    ? 'bg-white text-[#0B1F42] shadow-sm'
                    : 'text-slate-600 hover:text-[#0B1F42]'
                }`}
              >
                a) Venduto
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('fatturato')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'fatturato'
                    ? 'bg-white text-[#0B1F42] shadow-sm'
                    : 'text-slate-600 hover:text-[#0B1F42]'
                }`}
              >
                b) Fatturato
              </button>
            </div>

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

            {isFiManager && (
              <button
                type="button"
                onClick={() => openTariffeModal('tariffe')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#B00014]" />
                <span>
                  Tariffe &amp; Remunerazione
                  {(catalog.fiTariffe || []).length > 0
                    ? ` (${(catalog.fiTariffe || []).length})`
                    : ''}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                printBackOfficeFiRegistry(
                  activeCompany,
                  mode,
                  filteredRows,
                  kpis.penetrationPct,
                  `Mese: ${monthFilter === 'ALL' ? 'Tutti' : monthFilter} · Pagamento: ${paymentFilter === 'ALL' ? 'Tutti' : paymentFilter}${searchQuery.trim() ? ` · Ricerca "${searchQuery.trim()}"` : ''}`,
                  userProfile.displayName || userProfile.email
                )
              }
              disabled={filteredRows.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-[#0B1F42]" />
              <span>Stampa</span>
            </button>
          </div>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mt-5 pt-5 border-t border-slate-100">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500">
              {mode === 'venduto' ? 'Pratiche Venduto' : 'Pratiche Fatturato'}
            </div>
            <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42] mt-1">
              {kpis.pratiche}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500">Con Dati F&amp;I Compilati</div>
            <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42] mt-1">
              {kpis.compilateFi}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500">Penetrazione Finanziaria</div>
            <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42] mt-1">
              {kpis.penetrationPct.toFixed(1)}%
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80">
            <div className="text-xs text-slate-500">Volume Finanziato</div>
            <div className="font-mono tabular-nums text-lg font-extrabold text-[#0B1F42] mt-1.5">
              {formatEuro(kpis.volumeFinanziato)}
            </div>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 col-span-2 lg:col-span-1">
            <div className="text-xs text-slate-500">Remuneratività F&amp;I</div>
            <div
              className={`font-mono tabular-nums text-lg font-extrabold mt-1.5 ${
                kpis.remunerativitaTot < 0 ? 'text-[#B00014]' : 'text-emerald-700'
              }`}
            >
              {formatEuro(kpis.remunerativitaTot)}
            </div>
          </div>
        </div>
      </section>

      {!isFiManager && (
        <div className="bg-slate-50 border border-slate-200 text-slate-700 rounded-xl px-4 py-3 text-xs flex items-center gap-2">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>
            La modifica dei dati finanziari, servizi e remuneratività è riservata esclusivamente al
            profilo <strong>F&amp;I Manager</strong>.
          </span>
        </div>
      )}

      {feedbackMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {loadError && (
        <div className="bg-red-50 border border-red-200 text-[#B00014] rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Table */}
      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#0B1F42]"
            >
              <option value="ALL">Tutte le formule (Rateale / Leasing / Noleggio)</option>
              <option value="FINANZIAMENTO">Rateale</option>
              <option value="LEASING">Leasing</option>
              <option value="NOLEGGIO">Noleggio</option>
            </select>

            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#0B1F42]"
            >
              <option value="ALL">Tutti i mesi</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="relative min-w-[240px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cerca contratto, cliente, finanziaria..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-[#0B1F42]"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Caricamento pratiche F&amp;I in corso...
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Landmark className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-bold text-[#0B1F42]">
              {mode === 'venduto'
                ? 'Nessun contratto Rateale, Leasing o Noleggio nel periodo selezionato'
                : 'Nessuna pratica finanziaria fatturata / targata nel periodo selezionato'}
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              I contratti inseriti dal Back Office con pagamento Rateale, Leasing o Noleggio
              confluiscono automaticamente qui per la gestione F&amp;I Manager.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <th className="py-3 px-4">Contratto / Data</th>
                  <th className="py-3 px-4">Cliente &amp; Venditore</th>
                  <th className="py-3 px-4">Veicolo / Targa</th>
                  <th className="py-3 px-4">Formula / Finanziaria</th>
                  <th className="py-3 px-4 text-right">Finanziato / Mesi</th>
                  <th className="py-3 px-4">Servizi F&amp;I</th>
                  <th className="py-3 px-4 text-right">Remuneratività</th>
                  <th className="py-3 px-4 text-right">Gestione</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((sale) => (
                  <tr
                    key={sale.id}
                    onClick={() => handleOpenPractice(sale)}
                    className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4 align-top">
                      <div className="font-mono font-bold text-[#0B1F42]">
                        {sale.numeroContratto}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                        {formatDateIT(sale.dataContratto)} ·{' '}
                        {BO_SALE_PRACTICE_STATUS_LABELS[sale.statoPratica]}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="font-semibold text-slate-900">{sale.clienteNome}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {sale.venditoreNome}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="font-semibold text-slate-900">
                        {sale.marca} {sale.modello}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {BO_SALE_CHANNEL_LABELS[sale.canaleVendita]}
                        {sale.targa ? ` · Targa ${sale.targa}` : ' · In attesa targa'}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top">
                      <div className="font-semibold text-[#0B1F42]">
                        {sale.fiStruttura
                          ? BO_FI_STRUTTURA_LABELS[sale.fiStruttura]
                          : BO_SALE_PAYMENT_LABELS[sale.modalitaPagamento]}
                        {sale.fiProdotto ? ` · ${sale.fiProdotto}` : ''}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        {sale.fiFinanziaria || 'Da definire'}
                        {sale.fiTipoFinanziamento
                          ? ` · ${sale.fiTipoFinanziamento === 'CAMPAGNA' ? 'Campagna' : 'Standard'}`
                          : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top text-right font-mono tabular-nums">
                      <div className="font-bold text-slate-900">
                        {formatEuro(
                          sale.fiCapitaleFinanziato ||
                            sale.fiImportoDaLiquidare ||
                            sale.fiImportoFinanziato ||
                            0
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {sale.fiStruttura === 'DOPPIO_PERIODO' &&
                        ((sale.fiDurataPrimoPeriodo ?? 0) > 0 ||
                          (sale.fiDurataSecondoPeriodo ?? 0) > 0)
                          ? `${sale.fiDurataPrimoPeriodo || 0}+${sale.fiDurataSecondoPeriodo || 0} mesi`
                          : (sale.fiStruttura === 'FIDELIZZANTE' ||
                                sale.fiStruttura === 'LEASING') &&
                              (sale.fiDurataPrimoPeriodo ?? 0) > 0
                            ? `${sale.fiDurataPrimoPeriodo} mesi (1° per.)`
                            : sale.fiDurataMesi
                              ? `${sale.fiDurataMesi} mesi`
                              : '—'}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top max-w-[220px]">
                      <div className="text-slate-700 truncate" title={sale.fiServizi || ''}>
                        {sale.fiServizi || '—'}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-top text-right font-mono tabular-nums">
                      {(() => {
                        const remTot = sale.fiTotaleRemunerazione ?? sale.fiRemunerativita ?? 0;
                        return (
                          <div
                            className={`font-bold ${
                              remTot < 0
                                ? 'text-[#B00014]'
                                : remTot > 0
                                  ? 'text-emerald-700'
                                  : 'text-slate-400'
                            }`}
                          >
                            {formatEuro(remTot)}
                          </div>
                        );
                      })()}
                    </td>
                    <td
                      className="py-3 px-4 align-top text-right whitespace-nowrap"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            printBackOfficeSingleContract(
                              sale,
                              userProfile.displayName || userProfile.email,
                              `2° Gestione Finanziamenti F.&I. Manager · ${mode === 'venduto' ? 'a) Venduto' : 'b) Fatturato'}`
                            )
                          }
                          title="Stampa scheda pratica F&I"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-600 hover:text-[#0B1F42] transition-colors cursor-pointer"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>Stampa</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenPractice(sale)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] transition-colors cursor-pointer"
                        >
                          {isFiManager ? (
                            <>
                              <ShieldCheck className="w-3.5 h-3.5 text-[#B00014]" />
                              <span>Apri Pratica F&amp;I</span>
                            </>
                          ) : (
                            <>
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Visualizza</span>
                            </>
                          )}
                        </button>
                        {isOwnerAdmin && (
                          <button
                            type="button"
                            onClick={() => setOwnerDeleteTarget(sale)}
                            title="Riservato al titolare: elimina definitivamente questa scrittura"
                            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-red-300 bg-white hover:bg-[#B00014] hover:border-[#B00014] hover:text-white text-xs font-bold text-[#B00014] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Elimina</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {isOwnerAdmin && ownerDeleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-red-200 shadow-2xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-extrabold text-[#0B1F42]">
                Elimina Scrittura {ownerDeleteTarget.numeroContratto}
              </h3>
              <button
                type="button"
                onClick={() => setOwnerDeleteTarget(null)}
                className="p-1 text-slate-500 hover:text-[#B00014] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              Confermi la cancellazione definitiva della scrittura{' '}
              <strong className="font-mono">{ownerDeleteTarget.numeroContratto}</strong> (
              {ownerDeleteTarget.clienteNome})? Azione riservata esclusivamente al tuo account.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setOwnerDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="button"
                disabled={ownerDeleting}
                onClick={handleConfirmOwnerDeleteRow}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B00014] hover:bg-red-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{ownerDeleting ? 'Eliminazione...' : 'Conferma Eliminazione'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      <BackOfficeFiPracticeModal
        sale={selectedSale}
        mode={mode}
        isFiManager={isFiManager}
        userProfile={userProfile}
        catalog={catalog}
        onClose={() => setSelectedSaleId(null)}
        onSaved={(msg) => setFeedbackMsg(msg)}
        onOpenTariffeImport={isFiManager ? openTariffeModal : undefined}
      />

      {isFiManager && (
        <BackOfficeFiTariffeImportModal
          open={tariffeImportOpen}
          company={activeCompany}
          catalog={catalog}
          userProfile={userProfile}
          initialTab={tariffeInitialTab}
          initialFinanziaria={tariffeInitialFinanziaria}
          onClose={() => setTariffeImportOpen(false)}
          onSaved={(msg) => setFeedbackMsg(msg)}
        />
      )}
    </div>
  );
};
