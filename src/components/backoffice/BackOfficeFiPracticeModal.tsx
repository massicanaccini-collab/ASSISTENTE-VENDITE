import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  Check,
  FileSpreadsheet,
  Lock,
  Plus,
  Printer,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { printBackOfficeSingleContract } from '../../services/backOfficePrintService';
import {
  BO_FI_PRODOTTI_BY_STRUTTURA,
  BO_FI_STRUTTURA_OPTIONS,
  BO_FI_TIPO_FINANZIAMENTO_OPTIONS,
  BO_SALE_COMPANY_META,
  BO_SALE_PAYMENT_LABELS,
  computeFiRemunerazione,
  findBestMatchingFiTariffa,
  saveBackOfficeFiFinanziarie,
  updateBackOfficeSaleFiAnagrafica,
} from '../../services/backOfficeSalesService';
import type {
  BackOfficeCatalogFiTariffaItem,
  BackOfficeFiAnagraficaDraft,
  BackOfficeFiRemunerazioneBase,
  BackOfficeFiStruttura,
  BackOfficeSaleDoc,
  BackOfficeSalesCatalogDoc,
  UserProfileDoc,
} from '../../types';
import type { BackOfficeFiSectionMode } from './BackOfficeFiWorkspace';

interface BackOfficeFiPracticeModalProps {
  sale: BackOfficeSaleDoc | null;
  mode: BackOfficeFiSectionMode;
  isFiManager: boolean;
  userProfile: UserProfileDoc;
  catalog: BackOfficeSalesCatalogDoc;
  onClose: () => void;
  onSaved: (message: string) => void;
  onOpenTariffeImport?: (tab?: 'tariffe' | 'multipliers', finanziaria?: string) => void;
}

function formatDateIT(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '—';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

function formatEuro(value: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

function buildInitialFiDraft(sale: BackOfficeSaleDoc): BackOfficeFiAnagraficaDraft {
  const struttura: BackOfficeFiStruttura = sale.fiStruttura || '';
  const prodotto =
    struttura === 'LINEARE'
      ? 'CLASSICO'
      : sale.fiProdotto || '';

  return {
    fiFinanziaria: sale.fiFinanziaria || '',
    fiImportoDaLiquidare: sale.fiImportoDaLiquidare ?? sale.fiImportoFinanziato ?? 0,
    fiTipoFinanziamento: sale.fiTipoFinanziamento || '',
    fiStruttura: struttura,
    fiProdotto: prodotto,
    fiTariffa: sale.fiTariffa || '',
    fiTasso: sale.fiTasso ?? 0,
    fiRataUnica: sale.fiRataUnica ?? 0,
    fiRataPrimoPeriodo: sale.fiRataPrimoPeriodo ?? 0,
    fiValoreMaxirata: sale.fiValoreMaxirata ?? 0,
    fiValoreVgf: sale.fiValoreVgf ?? 0,
    fiRataSecondoPeriodo: sale.fiRataSecondoPeriodo ?? 0,
    fiCanonePrimoPeriodo: sale.fiCanonePrimoPeriodo ?? 0,
    fiValoreRiscatto: sale.fiValoreRiscatto ?? 0,
    fiDurataMesi: sale.fiDurataMesi ?? 0,
    fiDurataPrimoPeriodo: sale.fiDurataPrimoPeriodo ?? 0,
    fiDurataSecondoPeriodo: sale.fiDurataSecondoPeriodo ?? 0,
    fiCapitaleFinanziato: sale.fiCapitaleFinanziato ?? 0,
    fiMonteInteressi: sale.fiMonteInteressi ?? 0,
    fiRistornoSpese: sale.fiRistornoSpese ?? 0,
    fiGettoniExtra: sale.fiGettoniExtra ?? 0,
    fiRemunerazionePercApplicata: sale.fiRemunerazionePercApplicata ?? 0,
    fiBaseCalcoloApplicata: sale.fiBaseCalcoloApplicata || 'AUTO',
    fiMoltiplicatoreDurataApplicato: sale.fiMoltiplicatoreDurataApplicato ?? 0,
    fiProvvigioneFinanziamento: sale.fiProvvigioneFinanziamento ?? 0,
    fiTotaleRemunerazione: sale.fiTotaleRemunerazione ?? sale.fiRemunerativita ?? 0,
  };
}

function parseNumericInput(raw: string): number {
  const normalized = raw.replace(',', '.').trim();
  if (!normalized) return 0;
  const n = Number(normalized);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export const BackOfficeFiPracticeModal: React.FC<BackOfficeFiPracticeModalProps> = ({
  sale,
  mode,
  isFiManager,
  userProfile,
  catalog,
  onClose,
  onSaved,
  onOpenTariffeImport,
}) => {
  const [draft, setDraft] = useState<BackOfficeFiAnagraficaDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Manual Finanziaria management state (strictly NO default suggestions)
  const [showAddFinanziaria, setShowAddFinanziaria] = useState(false);
  const [showManageFinanziarie, setShowManageFinanziarie] = useState(false);
  const [newFinanziariaName, setNewFinanziariaName] = useState('');
  const [savingFinanziaria, setSavingFinanziaria] = useState(false);
  const [manualTariffaMode, setManualTariffaMode] = useState(false);
  const [selectedTariffaId, setSelectedTariffaId] = useState<string | null>(null);

  useEffect(() => {
    if (sale) {
      setDraft(buildInitialFiDraft(sale));
      setErrorMsg(null);
      setShowAddFinanziaria(false);
      setShowManageFinanziarie(false);
      setNewFinanziariaName('');
      setManualTariffaMode(false);
      setSelectedTariffaId(null);
    } else {
      setDraft(null);
      setSelectedTariffaId(null);
    }
  }, [sale?.id]);

  // Dropdown options come EXCLUSIVELY from manually added finanziarie + listini finanziarie (+ saved value if legacy)
  const finanziarieOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of Array.isArray(catalog.fiFinanziarie) ? catalog.fiFinanziarie : []) {
      const clean = f.trim();
      if (clean && !map.has(clean.toLowerCase())) map.set(clean.toLowerCase(), clean);
    }
    for (const t of Array.isArray(catalog.fiTariffe) ? catalog.fiTariffe : []) {
      const clean = (t.finanziaria || '').trim();
      if (clean && !map.has(clean.toLowerCase())) map.set(clean.toLowerCase(), clean);
    }
    const current = draft?.fiFinanziaria?.trim() || '';
    if (current && !map.has(current.toLowerCase())) {
      map.set(current.toLowerCase(), current);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'it'));
  }, [catalog.fiFinanziarie, catalog.fiTariffe, draft?.fiFinanziaria]);

  const importedTariffe = useMemo(
    () => (Array.isArray(catalog.fiTariffe) ? catalog.fiTariffe : []),
    [catalog.fiTariffe]
  );

  const groupedTariffe = useMemo(() => {
    if (importedTariffe.length === 0 || !draft) {
      return {
        finListino: [] as BackOfficeCatalogFiTariffaItem[],
        others: [] as BackOfficeCatalogFiTariffaItem[],
      };
    }
    const finNorm = draft.fiFinanziaria.trim().toLowerCase();
    const targetMonth = sale?.meseCompetenza || '';

    const sortByMonthPriority = (list: BackOfficeCatalogFiTariffaItem[]) =>
      [...list].sort((a, b) => {
        const aExact = targetMonth && a.meseValidita === targetMonth ? 1 : 0;
        const bExact = targetMonth && b.meseValidita === targetMonth ? 1 : 0;
        if (bExact !== aExact) return bExact - aExact;
        const mCmp = (b.meseValidita || '').localeCompare(a.meseValidita || '');
        if (mCmp !== 0) return mCmp;
        const tCmp = a.tariffa.localeCompare(b.tariffa, 'it');
        if (tCmp !== 0) return tCmp;
        return (a.remunerazionePerc || 0) - (b.remunerazionePerc || 0);
      });

    if (!finNorm) {
      return {
        finListino: sortByMonthPriority(importedTariffe),
        others: [] as BackOfficeCatalogFiTariffaItem[],
      };
    }

    const finListino: BackOfficeCatalogFiTariffaItem[] = [];
    const others: BackOfficeCatalogFiTariffaItem[] = [];
    for (const t of importedTariffe) {
      const tFin = (t.finanziaria || '').trim().toLowerCase();
      if (tFin === finNorm) {
        finListino.push(t);
      } else {
        others.push(t);
      }
    }
    return { finListino: sortByMonthPriority(finListino), others: sortByMonthPriority(others) };
  }, [importedTariffe, draft?.fiFinanziaria, sale?.meseCompetenza]);

  const hasDedicatedListinoForSelectedFin =
    Boolean(draft?.fiFinanziaria?.trim()) && groupedTariffe.finListino.length > 0;

  const catalogTariffaMatch = useMemo(() => {
    if (!draft?.fiTariffa) return null;
    if (selectedTariffaId) {
      const exactById = importedTariffe.find((t) => t.id === selectedTariffaId);
      if (exactById && exactById.tariffa === draft.fiTariffa) return exactById;
    }
    return findBestMatchingFiTariffa(importedTariffe, {
      tariffa: draft.fiTariffa,
      finanziaria: draft.fiFinanziaria,
      meseCompetenza: sale?.meseCompetenza,
      remunerazionePerc: draft.fiRemunerazionePercApplicata,
      tasso: draft.fiTasso,
    });
  }, [
    importedTariffe,
    selectedTariffaId,
    draft?.fiTariffa,
    draft?.fiFinanziaria,
    draft?.fiRemunerazionePercApplicata,
    draft?.fiTasso,
    sale?.meseCompetenza,
  ]);

  const selectedTariffaSelectValue = useMemo(() => {
    if (!draft?.fiTariffa) return '';
    if (catalogTariffaMatch) return `id:${catalogTariffaMatch.id}`;
    return `raw:${draft.fiTariffa}`;
  }, [draft?.fiTariffa, catalogTariffaMatch]);

  const remCalc = useMemo(() => {
    if (!draft) return null;
    return computeFiRemunerazione({
      fiFinanziaria: draft.fiFinanziaria,
      fiTipoFinanziamento: draft.fiTipoFinanziamento,
      fiStruttura: draft.fiStruttura,
      fiDurataMesi: draft.fiDurataMesi,
      fiDurataPrimoPeriodo: draft.fiDurataPrimoPeriodo,
      fiDurataSecondoPeriodo: draft.fiDurataSecondoPeriodo,
      fiCapitaleFinanziato: draft.fiCapitaleFinanziato,
      fiMonteInteressi: draft.fiMonteInteressi,
      fiRistornoSpese: draft.fiRistornoSpese,
      fiGettoniExtra: draft.fiGettoniExtra,
      fiRemunerazionePercApplicata: draft.fiRemunerazionePercApplicata,
      fiBaseCalcoloApplicata: draft.fiBaseCalcoloApplicata,
      stellantisMultipliers: catalog.fiStellantisMultipliers,
    });
  }, [draft, catalog.fiStellantisMultipliers]);

  const handleSelectImportedTariffa = (selectedValue: string) => {
    if (!selectedValue) {
      setSelectedTariffaId(null);
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              fiTariffa: '',
              fiRemunerazionePercApplicata: 0,
              fiBaseCalcoloApplicata: 'AUTO',
            }
          : prev
      );
      return;
    }

    let match: BackOfficeCatalogFiTariffaItem | undefined;
    if (selectedValue.startsWith('id:')) {
      const targetId = selectedValue.slice(3);
      match = importedTariffe.find((t) => t.id === targetId);
    } else if (selectedValue.startsWith('raw:')) {
      const rawName = selectedValue.slice(4);
      setSelectedTariffaId(null);
      setDraft((prev) => (prev ? { ...prev, fiTariffa: rawName } : prev));
      return;
    } else {
      match =
        groupedTariffe.finListino.find((t) => t.tariffa === selectedValue) ||
        importedTariffe.find((t) => t.tariffa === selectedValue);
    }

    setSelectedTariffaId(match ? match.id : null);
    setDraft((prev) => {
      if (!prev) return prev;
      if (!match) return { ...prev, fiTariffa: selectedValue };
      const next: BackOfficeFiAnagraficaDraft = {
        ...prev,
        fiTariffa: match.tariffa,
        fiRemunerazionePercApplicata: match.remunerazionePerc ?? 0,
        fiBaseCalcoloApplicata: match.baseCalcolo || 'AUTO',
      };
      if (match.tasso && match.tasso > 0) {
        next.fiTasso = match.tasso;
      }
      if (!prev.fiFinanziaria && match.finanziaria) {
        next.fiFinanziaria = match.finanziaria;
      }
      if (!prev.fiTipoFinanziamento && match.tipoFinanziamento) {
        next.fiTipoFinanziamento = match.tipoFinanziamento;
      }
      if (!prev.fiStruttura && match.struttura) {
        next.fiStruttura = match.struttura;
        next.fiProdotto =
          match.struttura === 'LINEARE' ? 'CLASSICO' : match.prodotto || prev.fiProdotto;
      } else if (!prev.fiProdotto && match.prodotto) {
        next.fiProdotto = match.prodotto;
      }
      return next;
    });
  };

  if (!sale || !draft || !remCalc) return null;

  const companyMeta = BO_SALE_COMPANY_META[sale.company];
  const modeLabel = mode === 'venduto' ? 'a) Venduto' : 'b) Fatturato';
  const structureProducts =
    draft.fiStruttura && draft.fiStruttura !== 'NOLEGGIO'
      ? BO_FI_PRODOTTI_BY_STRUTTURA[draft.fiStruttura]
      : [];
  const isFreeValueFidelizzante =
    draft.fiStruttura === 'FIDELIZZANTE' && draft.fiProdotto === 'FREE-VALUE';

  const handlePrint = () => {
    printBackOfficeSingleContract(
      sale,
      userProfile.displayName || userProfile.email,
      `2° Gestione Finanziamenti F.&I. Manager · ${modeLabel}`
    );
  };

  const handleStructureChange = (nextStruttura: BackOfficeFiStruttura) => {
    setDraft((prev) => {
      if (!prev) return prev;
      let nextProdotto = prev.fiProdotto;
      if (nextStruttura === 'LINEARE') {
        nextProdotto = 'CLASSICO';
      } else if (nextStruttura === '' || nextStruttura === 'NOLEGGIO') {
        const allKnown = [
          ...BO_FI_PRODOTTI_BY_STRUTTURA.LINEARE,
          ...BO_FI_PRODOTTI_BY_STRUTTURA.FIDELIZZANTE,
          ...BO_FI_PRODOTTI_BY_STRUTTURA.DOPPIO_PERIODO,
          ...BO_FI_PRODOTTI_BY_STRUTTURA.LEASING,
        ];
        if (nextStruttura === '' || allKnown.includes(prev.fiProdotto)) {
          nextProdotto = '';
        }
      } else {
        const allowed = BO_FI_PRODOTTI_BY_STRUTTURA[nextStruttura];
        if (!allowed.includes(prev.fiProdotto)) {
          nextProdotto = '';
        }
      }

      return {
        ...prev,
        fiStruttura: nextStruttura,
        fiProdotto: nextProdotto,
      };
    });
  };

  const handleAddFinanziaria = async () => {
    const cleaned = newFinanziariaName.trim().slice(0, 80);
    if (!cleaned) return;
    setSavingFinanziaria(true);
    setErrorMsg(null);
    try {
      const existing = Array.isArray(catalog.fiFinanziarie) ? catalog.fiFinanziarie : [];
      const alreadyExists = existing.find((f) => f.toLowerCase() === cleaned.toLowerCase());
      if (!alreadyExists) {
        await saveBackOfficeFiFinanziarie(
          sale.company,
          catalog,
          [...existing, cleaned],
          userProfile
        );
      }
      setDraft((prev) => (prev ? { ...prev, fiFinanziaria: alreadyExists || cleaned } : prev));
      setNewFinanziariaName('');
      setShowAddFinanziaria(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Errore durante l’aggiunta della finanziaria.'
      );
    } finally {
      setSavingFinanziaria(false);
    }
  };

  const handleRemoveFinanziariaFromList = async (nameToRemove: string) => {
    setSavingFinanziaria(true);
    setErrorMsg(null);
    try {
      const existing = Array.isArray(catalog.fiFinanziarie) ? catalog.fiFinanziarie : [];
      const next = existing.filter((f) => f.toLowerCase() !== nameToRemove.toLowerCase());
      await saveBackOfficeFiFinanziarie(sale.company, catalog, next, userProfile);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Errore durante la rimozione della finanziaria.'
      );
    } finally {
      setSavingFinanziaria(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFiManager) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await updateBackOfficeSaleFiAnagrafica(
        sale,
        draft,
        userProfile,
        catalog.fiStellantisMultipliers
      );
      onSaved(`Dati finanziamento e remunerazione salvati per contratto ${sale.numeroContratto}.`);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Errore durante il salvataggio dei dati F&I.'
      );
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0B1F42] disabled:bg-slate-100 disabled:text-slate-500';
  const monoInputClass = `${inputClass} font-mono tabular-nums`;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fi-practice-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden"
      >
        {/* Header */}
        <header className="px-6 py-4 bg-[#0B1F42] text-white flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0 space-y-1">
            <div className="text-xs text-slate-300">
              2° Gestione Finanziamenti F.&amp;I. Manager <span aria-hidden="true">·</span>{' '}
              {modeLabel} <span aria-hidden="true">·</span> {companyMeta.shortLabel}
            </div>
            <h2
              id="fi-practice-modal-title"
              className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-white truncate"
            >
              Pratica {sale.numeroContratto}
            </h2>
            <div className="text-xs text-slate-300 font-mono tabular-nums">
              Contratto del {formatDateIT(sale.dataContratto)} <span aria-hidden="true">·</span>{' '}
              <span className="font-sans">
                {BO_SALE_PAYMENT_LABELS[sale.modalitaPagamento]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Stampa</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Chiudi scheda pratica F&I"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Body — strictly Customer Anagrafica (read-only) + Reserved F&I Manager Section */}
        <div className="p-6 overflow-y-auto space-y-7">
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-[#B00014] rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 01. Dati Anagrafici Cliente (Sola Visione) */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-slate-200">
              <h3 className="font-display text-sm font-extrabold text-[#0B1F42]">
                01. Dati Anagrafici Cliente
              </h3>
              <span className="text-xs font-medium text-slate-500">Sola visione</span>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-4 text-sm">
              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-slate-500">Cliente / Ragione Sociale</dt>
                <dd className="mt-1 font-bold text-[#0B1F42] break-words">
                  {sale.clienteNome || '—'}
                </dd>
              </div>

              <div>
                <dt className="text-xs font-medium text-slate-500">Codice Cliente</dt>
                <dd className="mt-1 font-mono tabular-nums font-semibold text-slate-900">
                  {sale.codiceCliente || '—'}
                </dd>
              </div>

              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-slate-500">Comune di Residenza</dt>
                <dd className="mt-1 font-semibold text-slate-900">
                  {sale.comuneResidenza || '—'}
                </dd>
              </div>

              <div>
                <dt className="text-xs font-medium text-slate-500">Provincia</dt>
                <dd className="mt-1 font-mono font-semibold text-slate-900">
                  {sale.provinciaResidenza || '—'}
                </dd>
              </div>

              <div>
                <dt className="text-xs font-medium text-slate-500">Telefono</dt>
                <dd className="mt-1 font-mono tabular-nums font-semibold text-slate-900">
                  {sale.clienteTelefono || '—'}
                </dd>
              </div>

              <div className="sm:col-span-2">
                <dt className="text-xs font-medium text-slate-500">Email</dt>
                <dd className="mt-1 font-semibold text-slate-900 break-all">
                  {sale.clienteEmail || '—'}
                </dd>
              </div>
            </dl>
          </section>

          {/* 02. Sezione Riservata F&I Manager — Anagrafica del Finanziamento */}
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-slate-200">
              <div>
                <h3 className="font-display text-sm font-extrabold text-[#0B1F42]">
                  02. Sezione Riservata F&amp;I Manager — Anagrafica del Finanziamento
                </h3>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B00014]">
                {isFiManager ? (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Area Riservata F&amp;I Manager</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5 text-slate-500" />
                    <span className="text-slate-500">Accesso riservato</span>
                  </>
                )}
              </span>
            </div>

            {!isFiManager ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-5 py-6 flex items-start gap-3">
                <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-sm font-bold text-slate-800">
                    Sezione riservata al profilo F&amp;I Manager
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    I dati anagrafici del finanziamento sono visibili e modificabili
                    esclusivamente dal reparto F&amp;I Manager.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Blocco A: Finanziaria, Importo da Liquidare, Tipo Finanziamento */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Finanziaria — Dropdown senza suggerimenti + Aggiungi a mano */}
                  <div className="sm:col-span-2 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold text-slate-700">Finanziaria</label>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddFinanziaria((v) => !v);
                            setShowManageFinanziarie(false);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#B00014] hover:text-red-800 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Aggiungi finanziaria</span>
                        </button>
                        {(catalog.fiFinanziarie || []).length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowManageFinanziarie((v) => !v);
                              setShowAddFinanziaria(false);
                            }}
                            className="text-xs font-semibold text-slate-500 hover:text-[#0B1F42] cursor-pointer"
                          >
                            {showManageFinanziarie ? 'Chiudi elenco' : 'Gestisci elenco'}
                          </button>
                        )}
                      </div>
                    </div>

                    <select
                      value={draft.fiFinanziaria}
                      onChange={(e) => {
                        const nextFin = e.target.value;
                        setSelectedTariffaId(null);
                        setDraft((prev) =>
                          prev
                            ? {
                                ...prev,
                                fiFinanziaria: nextFin,
                                fiBaseCalcoloApplicata: 'AUTO',
                              }
                            : prev
                        );
                      }}
                      className={inputClass}
                    >
                      <option value="">
                        {finanziarieOptions.length === 0
                          ? 'Nessuna finanziaria in elenco — aggiungine una a mano'
                          : 'Seleziona finanziaria...'}
                      </option>
                      {finanziarieOptions.map((fin) => (
                        <option key={fin} value={fin}>
                          {fin}
                        </option>
                      ))}
                    </select>

                    {showAddFinanziaria && (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={newFinanziariaName}
                          onChange={(e) => setNewFinanziariaName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleAddFinanziaria();
                            }
                          }}
                          maxLength={80}
                          placeholder="Scrivi nome finanziaria da aggiungere..."
                          className={inputClass}
                        />
                        <button
                          type="button"
                          disabled={savingFinanziaria || !newFinanziariaName.trim()}
                          onClick={() => void handleAddFinanziaria()}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{savingFinanziaria ? 'Salvo...' : 'Aggiungi'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddFinanziaria(false);
                            setNewFinanziariaName('');
                          }}
                          className="p-2 rounded-xl border border-slate-300 text-slate-500 hover:text-slate-800 cursor-pointer"
                          aria-label="Annulla aggiunta finanziaria"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {showManageFinanziarie && (catalog.fiFinanziarie || []).length > 0 && (
                      <div className="pt-1.5 border-t border-slate-200 space-y-1">
                        <div className="text-[11px] font-medium text-slate-500">
                          Finanziarie salvate per {companyMeta.shortLabel}
                        </div>
                        <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl bg-slate-50 overflow-hidden">
                          {(catalog.fiFinanziarie || []).map((fin) => (
                            <li
                              key={fin}
                              className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs"
                            >
                              <span className="font-semibold text-slate-800 truncate">{fin}</span>
                              <button
                                type="button"
                                disabled={savingFinanziaria}
                                onClick={() => void handleRemoveFinanziariaFromList(fin)}
                                className="inline-flex items-center gap-1 text-slate-500 hover:text-[#B00014] font-semibold cursor-pointer disabled:opacity-40"
                                title={`Rimuovi ${fin} dall'elenco`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Rimuovi</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Importo da Liquidare */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">
                      Importo da Liquidare (€)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="10000000"
                      value={draft.fiImportoDaLiquidare || ''}
                      onChange={(e) =>
                        setDraft((prev) =>
                          prev
                            ? {
                                ...prev,
                                fiImportoDaLiquidare: parseNumericInput(e.target.value),
                              }
                            : prev
                        )
                      }
                      placeholder="0,00"
                      className={monoInputClass}
                    />
                  </div>
                </div>

                {/* Blocco B: Tipo Finanziamento, Struttura, Prodotto */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Tipo Finanziamento: Campagna o Standard */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">
                      Tipo Finanziamento
                    </label>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
                      {BO_FI_TIPO_FINANZIAMENTO_OPTIONS.map((opt) => {
                        const active = draft.fiTipoFinanziamento === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiTipoFinanziamento: active ? '' : opt.value,
                                    }
                                  : prev
                              )
                            }
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? 'bg-[#0B1F42] text-white shadow-xs'
                                : 'text-slate-600 hover:text-[#0B1F42]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Struttura */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">Struttura</label>
                    <select
                      value={draft.fiStruttura}
                      onChange={(e) =>
                        handleStructureChange(e.target.value as BackOfficeFiStruttura)
                      }
                      className={inputClass}
                    >
                      <option value="">Seleziona struttura...</option>
                      {BO_FI_STRUTTURA_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Prodotto (dinamico in base alla Struttura) */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">Prodotto</label>
                    {!draft.fiStruttura ? (
                      <select disabled value="" className={inputClass}>
                        <option value="">Seleziona prima la struttura</option>
                      </select>
                    ) : draft.fiStruttura === 'NOLEGGIO' ? (
                      <input
                        type="text"
                        maxLength={80}
                        value={draft.fiProdotto}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev ? { ...prev, fiProdotto: e.target.value } : prev
                          )
                        }
                        placeholder="Prodotto / Formula Noleggio (opzionale)"
                        className={inputClass}
                      />
                    ) : (
                      <select
                        value={draft.fiProdotto}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev ? { ...prev, fiProdotto: e.target.value } : prev
                          )
                        }
                        className={inputClass}
                      >
                        {structureProducts.length > 1 && (
                          <option value="">Seleziona prodotto...</option>
                        )}
                        {structureProducts.map((prod) => (
                          <option key={prod} value={prod}>
                            {prod}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>

                {/* Blocco C: Tariffa & Tasso (%) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold text-slate-700">
                        Tariffa
                        {hasDedicatedListinoForSelectedFin && (
                          <span className="font-normal text-slate-500">
                            {' '}
                            · Listino {draft.fiFinanziaria} ({groupedTariffe.finListino.length})
                          </span>
                        )}
                      </label>
                      <div className="flex items-center gap-3">
                        {(hasDedicatedListinoForSelectedFin ||
                          (!draft.fiFinanziaria && importedTariffe.length > 0)) && (
                          <button
                            type="button"
                            onClick={() => setManualTariffaMode((v) => !v)}
                            className="text-xs font-semibold text-slate-500 hover:text-[#0B1F42] cursor-pointer"
                          >
                            {manualTariffaMode ? 'Scegli da listino' : 'Scrivi a mano'}
                          </button>
                        )}
                        {onOpenTariffeImport && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenTariffeImport('tariffe', draft.fiFinanziaria || undefined)
                            }
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#0B1F42] hover:text-[#B00014] cursor-pointer"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5" />
                            <span>
                              {draft.fiFinanziaria
                                ? `Listino ${draft.fiFinanziaria}`
                                : `Listini Finanziarie (${importedTariffe.length})`}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    {(hasDedicatedListinoForSelectedFin ||
                      (!draft.fiFinanziaria && importedTariffe.length > 0)) &&
                    !manualTariffaMode ? (
                      <select
                        value={selectedTariffaSelectValue}
                        onChange={(e) => handleSelectImportedTariffa(e.target.value)}
                        className={inputClass}
                      >
                        <option value="">
                          {draft.fiFinanziaria
                            ? `Seleziona tariffa dal listino ${draft.fiFinanziaria}...`
                            : 'Seleziona tariffa da listino...'}
                        </option>
                        {draft.fiTariffa && !catalogTariffaMatch && (
                          <option value={`raw:${draft.fiTariffa}`}>
                            {draft.fiTariffa} (manuale)
                          </option>
                        )}
                        {groupedTariffe.finListino.length > 0 && (
                          <optgroup
                            label={
                              draft.fiFinanziaria
                                ? `Listino ${draft.fiFinanziaria}`
                                : 'Tariffe in archivio'
                            }
                          >
                            {groupedTariffe.finListino.map((t) => (
                              <option key={t.id} value={`id:${t.id}`}>
                                {t.tariffa}
                                {t.remunerazionePerc && t.remunerazionePerc > 0
                                  ? ` · Provv ${t.remunerazionePerc.toFixed(2)}%`
                                  : ''}
                                {t.tasso && t.tasso > 0 ? ` · TAN ${t.tasso.toFixed(2)}%` : ''}
                                {t.meseValidita ? ` · ${t.meseValidita}` : ''}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {groupedTariffe.others.length > 0 && (
                          <optgroup label="Altre finanziarie in archivio">
                            {groupedTariffe.others.map((t) => (
                              <option key={t.id} value={`id:${t.id}`}>
                                {t.tariffa}
                                {t.finanziaria ? ` (${t.finanziaria})` : ''}
                                {t.remunerazionePerc && t.remunerazionePerc > 0
                                  ? ` · Provv ${t.remunerazionePerc.toFixed(2)}%`
                                  : ''}
                                {t.tasso && t.tasso > 0 ? ` · TAN ${t.tasso.toFixed(2)}%` : ''}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    ) : (
                      <div className="space-y-1">
                        <input
                          type="text"
                          maxLength={80}
                          value={draft.fiTariffa}
                          onChange={(e) => {
                            setSelectedTariffaId(null);
                            setDraft((prev) =>
                              prev ? { ...prev, fiTariffa: e.target.value } : prev
                            );
                          }}
                          placeholder="Inserisci codice o descrizione tariffa a mano..."
                          className={inputClass}
                        />
                        {draft.fiFinanziaria && !hasDedicatedListinoForSelectedFin && (
                          <div className="text-[11px] text-slate-500">
                            Nessun listino caricato per{' '}
                            <span className="font-semibold text-slate-700">
                              {draft.fiFinanziaria}
                            </span>
                            : puoi inserire tariffa e % provvigioni sul Monte Interessi a mano qui
                            sotto.
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">Tasso (%)</label>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        value={draft.fiTasso || ''}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev
                              ? { ...prev, fiTasso: Math.min(100, parseNumericInput(e.target.value)) }
                              : prev
                          )
                        }
                        placeholder="0,00"
                        className={`${monoInputClass} pr-8`}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 pointer-events-none">
                        %
                      </span>
                    </div>
                  </div>
                </div>

                {/* Blocco D: Valori Rata (dinamici in base a Struttura & Prodotto; nascosti per Noleggio) */}
                {draft.fiStruttura && draft.fiStruttura !== 'NOLEGGIO' && (
                  <div className="pt-4 border-t border-slate-200 space-y-3">
                    <div className="text-xs font-extrabold text-[#0B1F42]">
                      {draft.fiStruttura === 'LEASING'
                        ? 'Canone e Valore di Riscatto'
                        : 'Valore Rate'}
                    </div>

                    {draft.fiStruttura === 'LINEARE' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Valore Rata Unica (€)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="1000000"
                            value={draft.fiRataUnica || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? { ...prev, fiRataUnica: parseNumericInput(e.target.value) }
                                  : prev
                              )
                            }
                            placeholder="0,00"
                            className={monoInputClass}
                          />
                        </div>
                      </div>
                    )}

                    {draft.fiStruttura === 'DOPPIO_PERIODO' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Valore Rata 1° Periodo (€)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="1000000"
                            value={draft.fiRataPrimoPeriodo || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiRataPrimoPeriodo: parseNumericInput(e.target.value),
                                    }
                                  : prev
                              )
                            }
                            placeholder="0,00"
                            className={monoInputClass}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Valore Maxirata / Uscita Garantita (€)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="10000000"
                            value={draft.fiValoreMaxirata || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiValoreMaxirata: parseNumericInput(e.target.value),
                                    }
                                  : prev
                              )
                            }
                            placeholder="0,00"
                            className={monoInputClass}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Valore Rate 2° Periodo (€)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="1000000"
                            value={draft.fiRataSecondoPeriodo || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiRataSecondoPeriodo: parseNumericInput(e.target.value),
                                    }
                                  : prev
                              )
                            }
                            placeholder="0,00"
                            className={monoInputClass}
                          />
                        </div>
                      </div>
                    )}

                    {draft.fiStruttura === 'FIDELIZZANTE' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Valore Rate 1° Periodo (€)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="1000000"
                            value={draft.fiRataPrimoPeriodo || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiRataPrimoPeriodo: parseNumericInput(e.target.value),
                                    }
                                  : prev
                              )
                            }
                            placeholder="0,00"
                            className={monoInputClass}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Valore VGF (€)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="10000000"
                            value={draft.fiValoreVgf || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? { ...prev, fiValoreVgf: parseNumericInput(e.target.value) }
                                  : prev
                              )
                            }
                            placeholder="0,00"
                            className={monoInputClass}
                          />
                        </div>

                        {isFreeValueFidelizzante && (
                          <div className="space-y-1.5">
                            <label className="text-xs font-bold text-slate-700 block">
                              Valore Rata 2° Periodo (€) — Free-Value
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              max="1000000"
                              value={draft.fiRataSecondoPeriodo || ''}
                              onChange={(e) =>
                                setDraft((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        fiRataSecondoPeriodo: parseNumericInput(e.target.value),
                                      }
                                    : prev
                                )
                              }
                              placeholder="0,00"
                              className={monoInputClass}
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {draft.fiStruttura === 'LEASING' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Valore Canone 1° Periodo (€)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="1000000"
                            value={draft.fiCanonePrimoPeriodo || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiCanonePrimoPeriodo: parseNumericInput(e.target.value),
                                    }
                                  : prev
                              )
                            }
                            placeholder="0,00"
                            className={monoInputClass}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Valore Riscatto (€)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="10000000"
                            value={draft.fiValoreRiscatto || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiValoreRiscatto: parseNumericInput(e.target.value),
                                    }
                                  : prev
                              )
                            }
                            placeholder="0,00"
                            className={monoInputClass}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Blocco E: Durata in Mesi (dinamica in base alla Struttura) */}
                {draft.fiStruttura && (
                  <div className="pt-4 border-t border-slate-200 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-extrabold text-[#0B1F42]">Durata in Mesi</div>
                      {draft.fiStruttura === 'DOPPIO_PERIODO' &&
                        (draft.fiDurataPrimoPeriodo > 0 || draft.fiDurataSecondoPeriodo > 0) && (
                          <span className="text-xs font-mono tabular-nums font-semibold text-slate-600">
                            Totale: {draft.fiDurataPrimoPeriodo + draft.fiDurataSecondoPeriodo} mesi
                          </span>
                        )}
                    </div>

                    {(draft.fiStruttura === 'LINEARE' || draft.fiStruttura === 'NOLEGGIO') && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            {draft.fiStruttura === 'LINEARE'
                              ? 'Durata Generale (mesi)'
                              : 'Durata Noleggio (mesi)'}
                          </label>
                          <input
                            type="number"
                            step="1"
                            min="0"
                            max="240"
                            value={draft.fiDurataMesi || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiDurataMesi: Math.min(
                                        240,
                                        Math.round(parseNumericInput(e.target.value))
                                      ),
                                    }
                                  : prev
                              )
                            }
                            placeholder="es. 60"
                            className={monoInputClass}
                          />
                        </div>
                      </div>
                    )}

                    {draft.fiStruttura === 'DOPPIO_PERIODO' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Durata 1° Periodo (mesi)
                          </label>
                          <input
                            type="number"
                            step="1"
                            min="0"
                            max="240"
                            value={draft.fiDurataPrimoPeriodo || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiDurataPrimoPeriodo: Math.min(
                                        240,
                                        Math.round(parseNumericInput(e.target.value))
                                      ),
                                    }
                                  : prev
                              )
                            }
                            placeholder="es. 36"
                            className={monoInputClass}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Durata 2° Periodo (mesi)
                          </label>
                          <input
                            type="number"
                            step="1"
                            min="0"
                            max="240"
                            value={draft.fiDurataSecondoPeriodo || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiDurataSecondoPeriodo: Math.min(
                                        240,
                                        Math.round(parseNumericInput(e.target.value))
                                      ),
                                    }
                                  : prev
                              )
                            }
                            placeholder="es. 48"
                            className={monoInputClass}
                          />
                        </div>
                      </div>
                    )}

                    {(draft.fiStruttura === 'FIDELIZZANTE' || draft.fiStruttura === 'LEASING') && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Durata 1° Periodo (mesi)
                          </label>
                          <input
                            type="number"
                            step="1"
                            min="0"
                            max="240"
                            value={draft.fiDurataPrimoPeriodo || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiDurataPrimoPeriodo: Math.min(
                                        240,
                                        Math.round(parseNumericInput(e.target.value))
                                      ),
                                    }
                                  : prev
                              )
                            }
                            placeholder="es. 36"
                            className={monoInputClass}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 03. Remunerazione Finanziamento */}
                <div className="pt-6 border-t border-slate-200 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-slate-200">
                    <div className="flex items-center gap-2">
                      <Calculator className="w-4 h-4 text-[#0B1F42]" />
                      <h4 className="font-display text-sm font-extrabold text-[#0B1F42]">
                        03. Remunerazione Finanziamento
                      </h4>
                    </div>
                    {onOpenTariffeImport && (
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenTariffeImport('tariffe', draft.fiFinanziaria || undefined)
                          }
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#0B1F42] hover:text-[#B00014] cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>Listini per Finanziaria</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenTariffeImport('multipliers')}
                          className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-[#0B1F42] cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>Moltiplicatori Stellantis</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Riga 1: Capitale Finanziato, Monte Interessi, % Provvigione (da listino o manuale) */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-bold text-slate-700">
                          Capitale Finanziato (€)
                        </label>
                        {draft.fiImportoDaLiquidare > 0 &&
                          draft.fiCapitaleFinanziato !== draft.fiImportoDaLiquidare && (
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        fiCapitaleFinanziato: prev.fiImportoDaLiquidare,
                                      }
                                    : prev
                                )
                              }
                              className="text-[11px] font-semibold text-[#B00014] hover:text-red-800 cursor-pointer whitespace-nowrap"
                            >
                              Copia da liquidare
                            </button>
                          )}
                      </div>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="10000000"
                        value={draft.fiCapitaleFinanziato || ''}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  fiCapitaleFinanziato: parseNumericInput(e.target.value),
                                }
                              : prev
                          )
                        }
                        placeholder="0,00"
                        className={monoInputClass}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 block">
                        Monte Interessi (€)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="10000000"
                        value={draft.fiMonteInteressi || ''}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  fiMonteInteressi: parseNumericInput(e.target.value),
                                }
                              : prev
                          )
                        }
                        placeholder="0,00"
                        className={monoInputClass}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-bold text-slate-700">
                          {remCalc.isStellantis
                            ? '% Provv. su Cap. Finanziato'
                            : '% Provv. su Monte Interessi'}
                        </label>
                        {catalogTariffaMatch &&
                          (catalogTariffaMatch.remunerazionePerc || 0) > 0 &&
                          Math.abs(
                            (catalogTariffaMatch.remunerazionePerc || 0) -
                              draft.fiRemunerazionePercApplicata
                          ) > 0.001 && (
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        fiRemunerazionePercApplicata:
                                          catalogTariffaMatch.remunerazionePerc || 0,
                                        fiBaseCalcoloApplicata:
                                          catalogTariffaMatch.baseCalcolo || prev.fiBaseCalcoloApplicata,
                                      }
                                    : prev
                                )
                              }
                              className="text-[11px] font-semibold text-[#B00014] hover:text-red-800 cursor-pointer whitespace-nowrap"
                              title={`Applica aliquota del listino${catalogTariffaMatch.meseValidita ? ` (${catalogTariffaMatch.meseValidita})` : ''}`}
                            >
                              Listino {(catalogTariffaMatch.remunerazionePerc || 0).toFixed(2)}%
                            </button>
                          )}
                      </div>
                      <div className="relative">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          max="100"
                          value={draft.fiRemunerazionePercApplicata || ''}
                          onChange={(e) =>
                            setDraft((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    fiRemunerazionePercApplicata: Math.min(
                                      100,
                                      parseNumericInput(e.target.value)
                                    ),
                                  }
                                : prev
                            )
                          }
                          placeholder={remCalc.isStellantis ? 'es. 7,70' : 'Inserisci % manuale (es. 25,00)'}
                          className={`${monoInputClass} pr-8`}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 pointer-events-none">
                          %
                        </span>
                      </div>
                      {!remCalc.isStellantis && (
                        <div className="text-[11px] text-slate-500">
                          Da listino o inseribile liberamente a mano sul Monte Interessi
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Riga 2: Ristorno Spese, Gettoni Extra, Base di Calcolo */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 block">
                        Ristorno Spese (€)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="1000000"
                        value={draft.fiRistornoSpese || ''}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  fiRistornoSpese: parseNumericInput(e.target.value),
                                }
                              : prev
                          )
                        }
                        placeholder="0,00"
                        className={monoInputClass}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 block">
                        Gettoni Extra (€)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="1000000"
                        value={draft.fiGettoniExtra || ''}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  fiGettoniExtra: parseNumericInput(e.target.value),
                                }
                              : prev
                          )
                        }
                        placeholder="0,00"
                        className={monoInputClass}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 block">
                        Regola / Base di Calcolo
                      </label>
                      <select
                        value={draft.fiBaseCalcoloApplicata}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  fiBaseCalcoloApplicata: e.target
                                    .value as BackOfficeFiRemunerazioneBase,
                                }
                              : prev
                          )
                        }
                        className={inputClass}
                      >
                        <option value="AUTO">
                          Automatico ({remCalc.isStellantis ? 'Stellantis · Cap. Fin.' : 'Altre · Monte Int.'})
                        </option>
                        <option value="CAPITALE_FINANZIATO">
                          Stellantis — Su Capitale Finanziato (× moltiplicatore durata)
                        </option>
                        <option value="MONTE_INTERESSI">
                          Altre Finanziarie — Su Monte Interessi
                        </option>
                      </select>
                    </div>
                  </div>

                  {/* Riepilogo Calcolo Remunerazione */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200 text-xs">
                      <div className="text-slate-700 font-medium">{remCalc.motivoCalcolo}</div>
                      {remCalc.isStellantis &&
                        draft.fiTipoFinanziamento === 'STANDARD' &&
                        remCalc.durataEffettivaMesi > 0 &&
                        !remCalc.multiplierMatched && (
                          <button
                            type="button"
                            onClick={() => onOpenTariffeImport?.('multipliers')}
                            className="text-[#B00014] font-bold hover:underline cursor-pointer whitespace-nowrap"
                          >
                            Durata {remCalc.durataEffettivaMesi} mesi non in tabella (applicato ×1) · Configura
                          </button>
                        )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div>
                        <div className="text-[11px] font-medium text-slate-500">
                          Provvigione Finanziamento
                        </div>
                        <div className="font-mono tabular-nums text-base font-extrabold text-[#0B1F42] mt-0.5">
                          {formatEuro(remCalc.provvigioneFinanziamento)}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                          {draft.fiTipoFinanziamento === 'CAMPAGNA'
                            ? 'Campagna · € 0,00'
                            : remCalc.isStellantis
                              ? `${remCalc.percentualeBase.toFixed(2)}% × ${remCalc.moltiplicatoreDurata.toFixed(2)} = ${remCalc.percentualeEffettiva.toFixed(2)}%`
                              : `${remCalc.percentualeBase.toFixed(2)}% su Monte Int.`}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-medium text-slate-500">Ristorno Spese</div>
                        <div className="font-mono tabular-nums text-base font-bold text-slate-900 mt-0.5">
                          {formatEuro(remCalc.ristornoSpese)}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-medium text-slate-500">Gettoni Extra</div>
                        <div className="font-mono tabular-nums text-base font-bold text-slate-900 mt-0.5">
                          {formatEuro(remCalc.gettoniExtra)}
                        </div>
                      </div>

                      <div className="sm:text-right">
                        <div className="text-[11px] font-bold text-slate-600">
                          Totale Remunerazione Finanziamento
                        </div>
                        <div
                          className={`font-mono tabular-nums text-xl font-extrabold mt-0.5 ${
                            remCalc.totaleRemunerazione > 0
                              ? 'text-emerald-700'
                              : 'text-[#0B1F42]'
                          }`}
                        >
                          {formatEuro(remCalc.totaleRemunerazione)}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {sale.fiUpdatedByName && (
                  <div className="pt-2 text-xs text-slate-500">
                    Ultimo salvataggio F&amp;I effettuato da{' '}
                    <span className="font-semibold text-slate-700">{sale.fiUpdatedByName}</span>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Footer */}
        <footer className="px-6 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] transition-colors cursor-pointer"
          >
            Chiudi
          </button>
          {isFiManager && (
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Salvataggio...' : 'Salva Dati F&I'}</span>
            </button>
          )}
        </footer>
      </form>
    </div>
  );
};
