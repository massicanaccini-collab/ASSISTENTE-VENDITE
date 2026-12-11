import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  FI_MONTH_NAMES_IT,
  createEmptyFiHistoricalMonths,
  deleteBackOfficeFiHistoricalYear,
  downloadFiHistoricalExcelTemplate,
  getFiAllSegmentsForCompany,
  getFiPrimarySegmentsForCompany,
  normalizeFiHistoricalMonths,
  parseFiHistoricalExcelFile,
  saveBackOfficeFiHistoricalYear,
} from '../../services/backOfficeFiHistoricalService';
import { BO_SALE_COMPANY_META } from '../../services/backOfficeSalesService';
import type {
  BackOfficeFiHistoricalMonthEntry,
  BackOfficeFiHistoricalVendutoDoc,
  BackOfficeSaleCompany,
  UserProfileDoc,
} from '../../types';

interface BackOfficeFiHistoricalModalProps {
  company: BackOfficeSaleCompany;
  year: number;
  existingDoc: BackOfficeFiHistoricalVendutoDoc | null;
  userProfile: UserProfileDoc;
  onClose: () => void;
  onSaved: (message: string) => void;
}

type GridEditView = 'MARGINE' | 'PRATICHE' | 'ENTRAMBI';

function formatEuroCompact(value: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);
}

export const BackOfficeFiHistoricalModal: React.FC<BackOfficeFiHistoricalModalProps> = ({
  company,
  year,
  existingDoc,
  userProfile,
  onClose,
  onSaved,
}) => {
  const companyMeta = BO_SALE_COMPANY_META[company];
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [months, setMonths] = useState<BackOfficeFiHistoricalMonthEntry[]>(() =>
    existingDoc ? normalizeFiHistoricalMonths(existingDoc.months) : createEmptyFiHistoricalMonths()
  );
  const [sourceMode, setSourceMode] = useState<'MANUAL' | 'EXCEL'>(
    existingDoc?.sourceMode || 'MANUAL'
  );
  const [sourceFileName, setSourceFileName] = useState<string>(existingDoc?.sourceFileName || '');
  const [note, setNote] = useState<string>(existingDoc?.note || '');
  const [gridView, setGridView] = useState<GridEditView>('MARGINE');
  const [showNoleggioLt, setShowNoleggioLt] = useState<boolean>(() =>
    Boolean(
      existingDoc?.months.some(
        (m) => m.noleggioLtPratiche > 0 || Math.abs(m.noleggioLtMargine) > 0
      )
    )
  );
  const [singleColMode, setSingleColMode] = useState<'MARGINE' | 'PRATICHE'>('MARGINE');

  const [importSummary, setImportSummary] = useState<{
    fileName: string;
    matchedMonthsCount: number;
    detectedColumns: string[];
    warnings: string[];
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isNuova4m = company === 'NUOVA 4M SRL';
  const companyAllSegments = useMemo(() => getFiAllSegmentsForCompany(company), [company]);
  const companyPrimarySegments = useMemo(() => getFiPrimarySegmentsForCompany(company), [company]);
  const activeSegments = showNoleggioLt ? companyAllSegments : companyPrimarySegments;

  const totals = useMemo(() => {
    const bySeg: Record<string, { pratiche: number; margine: number }> = {};
    for (const seg of companyAllSegments) {
      bySeg[seg.key] = { pratiche: 0, margine: 0 };
    }
    let grandPratiche = 0;
    let grandMargine = 0;

    for (const row of months) {
      for (const seg of companyAllSegments) {
        const p = Number(row[seg.praticheField]) || 0;
        const m = Number(row[seg.margineField]) || 0;
        bySeg[seg.key].pratiche += p;
        bySeg[seg.key].margine += m;
        grandPratiche += p;
        grandMargine += m;
      }
    }

    return {
      bySeg,
      grandPratiche,
      grandMargine: Math.round(grandMargine * 100) / 100,
    };
  }, [months, companyAllSegments]);

  const handleCellChange = (
    monthIdx: number,
    field: keyof BackOfficeFiHistoricalMonthEntry,
    rawVal: string
  ) => {
    const cleaned = rawVal.replace(',', '.');
    const parsed = cleaned === '' || cleaned === '-' ? 0 : Number(cleaned);
    const safeVal = Number.isFinite(parsed) ? parsed : 0;
    setMonths((prev) =>
      prev.map((row, i) => (i === monthIdx ? { ...row, [field]: safeVal } : row))
    );
  };

  const handleExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setImportSummary(null);
    try {
      const res = await parseFiHistoricalExcelFile(file, singleColMode);
      setMonths(res.months);
      setSourceMode('EXCEL');
      setSourceFileName(file.name);
      if (res.months.some((m) => m.noleggioLtPratiche > 0 || Math.abs(m.noleggioLtMargine) > 0)) {
        setShowNoleggioLt(true);
      }
      setImportSummary({
        fileName: file.name,
        matchedMonthsCount: res.matchedMonthsCount,
        detectedColumns: res.detectedColumns,
        warnings: res.warnings,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Errore durante la lettura del file Excel.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleResetZero = () => {
    setMonths(createEmptyFiHistoricalMonths());
    setSourceMode('MANUAL');
    setSourceFileName('');
    setImportSummary(null);
    setErrorMsg(null);
  };

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await saveBackOfficeFiHistoricalYear({
        company,
        year,
        sourceMode,
        sourceFileName,
        note,
        months,
        userProfile,
      });
      onSaved(
        `Dati storici Venduto F&I anno ${year} (${companyMeta.shortLabel}) salvati correttamente.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Errore durante il salvataggio dei dati storici.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setErrorMsg(null);
    try {
      await deleteBackOfficeFiHistoricalYear(company, year, userProfile);
      onSaved(
        `Dati storici manuali/Excel anno ${year} rimossi. Il confronto torna sui dati di archivio.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Errore durante la rimozione dei dati storici.'
      );
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-50 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Inserimento dati anno precedente ${year}`}
    >
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              disabled={saving || deleting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-[#0B1F42] text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Torna al Report</span>
            </button>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-extrabold text-[#0B1F42] truncate">
                Dati Storici Venduto F&amp;I — Anno {year} ({companyMeta.shortLabel})
              </h2>
              <p className="text-xs text-slate-500 truncate">
                {isNuova4m
                  ? 'Inserimento manuale o import Excel mensile per Nuovo, Km Zero e Usato'
                  : 'Inserimento manuale o import Excel mensile per Nuovo, Km Zero, Imperdibili, Stock Locator e Usato'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || deleting}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#132E5E] disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Salvataggio...' : `Salva Dati ${year}`}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1600px] mx-auto p-4 sm:p-6 space-y-5">
        {/* Excel Import Strip */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1">
              <h3 className="font-display text-sm font-extrabold text-[#0B1F42]">
                Importazione Rapida da File Excel (.xlsx, .xls, .csv)
              </h3>
              <p className="text-xs text-slate-500 max-w-3xl">
                {isNuova4m
                  ? 'Scarica il modello precompilato oppure carica un tuo foglio con i mesi nella prima colonna e le colonne per Nuovo, Km Zero e Usato. Potrai verificare e rifinire ogni valore nella griglia prima di salvare.'
                  : 'Scarica il modello precompilato oppure carica un tuo foglio con i mesi nella prima colonna e le colonne per Nuovo, Km Zero, Imperdibili, Stock Locator e Usato. Potrai verificare e rifinire ogni valore nella griglia prima di salvare.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => downloadFiHistoricalExcelTemplate(company, year)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-emerald-700" />
                <span>Scarica Modello Excel</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                onChange={handleExcelUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Importa File Excel</span>
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600">
              <span className="font-medium">
                Se il file ha 1 sola colonna per segmento (senza distinzione Nr / €):
              </span>
              <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setSingleColMode('MARGINE')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    singleColMode === 'MARGINE'
                      ? 'bg-white text-[#0B1F42] shadow-xs'
                      : 'text-slate-600 hover:text-[#0B1F42]'
                  }`}
                >
                  Importa come Margine Netto (€)
                </button>
                <button
                  type="button"
                  onClick={() => setSingleColMode('PRATICHE')}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    singleColMode === 'PRATICHE'
                      ? 'bg-white text-[#0B1F42] shadow-xs'
                      : 'text-slate-600 hover:text-[#0B1F42]'
                  }`}
                >
                  Importa come Nr. Pratiche
                </button>
              </div>
            </div>

            <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-600">
              <span>
                Totale {year}:{' '}
                <strong className="text-[#0B1F42]">{totals.grandPratiche} prat.</strong> ·{' '}
                <strong className="text-emerald-700">
                  {formatEuroCompact(totals.grandMargine)}
                </strong>
              </span>
            </div>
          </div>

          {importSummary && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-950 space-y-1.5">
              <div className="flex items-center gap-2 font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>
                  File &ldquo;{importSummary.fileName}&rdquo; caricato: {importSummary.matchedMonthsCount}{' '}
                  mesi riconosciuti.
                </span>
              </div>
              <div className="text-[11px] text-emerald-900">
                Colonne mappate: {importSummary.detectedColumns.join(' · ')}
              </div>
              {importSummary.warnings.map((w, i) => (
                <div key={i} className="text-[11px] text-amber-900 font-medium">
                  {w}
                </div>
              ))}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3.5 text-xs text-red-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#B00014] shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
        </section>

        {/* Manual / Editable 12-Month Grid */}
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#0B1F42]" />
              <h3 className="font-display text-sm font-extrabold text-[#0B1F42]">
                Griglia Mensile {year} — Compilazione &amp; Verifica
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
                <button
                  type="button"
                  onClick={() => setGridView('MARGINE')}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    gridView === 'MARGINE'
                      ? 'bg-white text-[#0B1F42] shadow-xs'
                      : 'text-slate-600 hover:text-[#0B1F42]'
                  }`}
                >
                  Margine Netto (€)
                </button>
                <button
                  type="button"
                  onClick={() => setGridView('PRATICHE')}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    gridView === 'PRATICHE'
                      ? 'bg-white text-[#0B1F42] shadow-xs'
                      : 'text-slate-600 hover:text-[#0B1F42]'
                  }`}
                >
                  Nr. Pratiche
                </button>
                <button
                  type="button"
                  onClick={() => setGridView('ENTRAMBI')}
                  className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    gridView === 'ENTRAMBI'
                      ? 'bg-white text-[#0B1F42] shadow-xs'
                      : 'text-slate-600 hover:text-[#0B1F42]'
                  }`}
                >
                  Entrambi (Nr. + €)
                </button>
              </div>

              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showNoleggioLt}
                  onChange={(e) => setShowNoleggioLt(e.target.checked)}
                  className="rounded border-slate-300 text-[#0B1F42] focus:ring-[#0B1F42]"
                />
                <span>Includi Noleggio LT</span>
              </label>

              <button
                type="button"
                onClick={handleResetZero}
                className="text-xs font-semibold text-slate-500 hover:text-[#B00014] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Azzera celle
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-3 px-4 whitespace-nowrap w-32">Mese {year}</th>
                  {activeSegments.map((seg) => (
                    <th key={seg.key} className="py-3 px-3 text-right whitespace-nowrap">
                      {seg.label}{' '}
                      <span className="font-normal text-slate-400">
                        {gridView === 'MARGINE'
                          ? '(€)'
                          : gridView === 'PRATICHE'
                            ? '(Nr.)'
                            : '(Nr. / €)'}
                      </span>
                    </th>
                  ))}
                  <th className="py-3 px-4 text-right whitespace-nowrap bg-slate-100/70">
                    Totale Mese
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {months.map((row, idx) => {
                  const rowPratiche = activeSegments.reduce(
                    (acc, s) => acc + (Number(row[s.praticheField]) || 0),
                    0
                  );
                  const rowMargine = activeSegments.reduce(
                    (acc, s) => acc + (Number(row[s.margineField]) || 0),
                    0
                  );
                  return (
                    <tr key={row.month} className="hover:bg-slate-50/70">
                      <td className="py-2 px-4 font-bold text-[#0B1F42] whitespace-nowrap">
                        <span className="font-mono text-slate-400 mr-1.5">{row.month}</span>
                        {FI_MONTH_NAMES_IT[row.month]}
                      </td>
                      {activeSegments.map((seg) => (
                        <td key={seg.key} className="py-1.5 px-2">
                          {gridView === 'MARGINE' && (
                            <input
                              type="number"
                              step="0.01"
                              value={row[seg.margineField] === 0 ? '' : String(row[seg.margineField])}
                              placeholder="0"
                              onChange={(e) =>
                                handleCellChange(idx, seg.margineField, e.target.value)
                              }
                              className="w-full min-w-[96px] text-right font-mono tabular-nums px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#0B1F42] focus:outline-none text-xs text-[#0B1F42]"
                            />
                          )}
                          {gridView === 'PRATICHE' && (
                            <input
                              type="number"
                              min={0}
                              step="1"
                              value={
                                row[seg.praticheField] === 0 ? '' : String(row[seg.praticheField])
                              }
                              placeholder="0"
                              onChange={(e) =>
                                handleCellChange(idx, seg.praticheField, e.target.value)
                              }
                              className="w-full min-w-[78px] text-right font-mono tabular-nums px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#0B1F42] focus:outline-none text-xs text-[#0B1F42]"
                            />
                          )}
                          {gridView === 'ENTRAMBI' && (
                            <div className="flex items-center gap-1.5 min-w-[162px]">
                              <input
                                type="number"
                                min={0}
                                step="1"
                                title={`${seg.label} Pratiche`}
                                value={
                                  row[seg.praticheField] === 0
                                    ? ''
                                    : String(row[seg.praticheField])
                                }
                                placeholder="Nr"
                                onChange={(e) =>
                                  handleCellChange(idx, seg.praticheField, e.target.value)
                                }
                                className="w-16 text-right font-mono tabular-nums px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#0B1F42] focus:outline-none text-xs text-[#0B1F42]"
                              />
                              <input
                                type="number"
                                step="0.01"
                                title={`${seg.label} Margine Netto (€)`}
                                value={
                                  row[seg.margineField] === 0 ? '' : String(row[seg.margineField])
                                }
                                placeholder="€"
                                onChange={(e) =>
                                  handleCellChange(idx, seg.margineField, e.target.value)
                                }
                                className="flex-1 min-w-[82px] text-right font-mono tabular-nums px-2 py-1.5 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#0B1F42] focus:outline-none text-xs text-emerald-800"
                              />
                            </div>
                          )}
                        </td>
                      ))}
                      <td className="py-2 px-4 text-right font-mono tabular-nums bg-slate-50/70 whitespace-nowrap">
                        {gridView === 'MARGINE' && (
                          <span className="font-bold text-[#0B1F42]">
                            {formatEuroCompact(rowMargine)}
                          </span>
                        )}
                        {gridView === 'PRATICHE' && (
                          <span className="font-bold text-[#0B1F42]">{rowPratiche}</span>
                        )}
                        {gridView === 'ENTRAMBI' && (
                          <span className="font-bold text-[#0B1F42]">
                            {rowPratiche} · {formatEuroCompact(rowMargine)}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-[#0B1F42] text-white font-mono tabular-nums font-bold">
                  <td className="py-3 px-4 font-sans">TOTALE {year}</td>
                  {activeSegments.map((seg) => (
                    <td key={seg.key} className="py-3 px-3 text-right whitespace-nowrap">
                      {gridView === 'MARGINE' && formatEuroCompact(totals.bySeg[seg.key].margine)}
                      {gridView === 'PRATICHE' && totals.bySeg[seg.key].pratiche}
                      {gridView === 'ENTRAMBI' &&
                        `${totals.bySeg[seg.key].pratiche} · ${formatEuroCompact(totals.bySeg[seg.key].margine)}`}
                    </td>
                  ))}
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {gridView === 'MARGINE' && formatEuroCompact(totals.grandMargine)}
                    {gridView === 'PRATICHE' && totals.grandPratiche}
                    {gridView === 'ENTRAMBI' &&
                      `${totals.grandPratiche} · ${formatEuroCompact(totals.grandMargine)}`}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        {/* Notes & Danger Zone */}
        <section className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="flex-1 max-w-2xl">
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Note interne / Riferimento file storico {year} (opzionale)
            </label>
            <input
              type="text"
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Es. Chiusura F&I consolidata da gestionale 2025, già al netto sconti push..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#0B1F42] focus:outline-none text-xs text-[#0B1F42]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {existingDoc && !confirmDelete && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                disabled={saving || deleting}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-red-200 text-xs font-bold text-[#B00014] hover:bg-red-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Elimina Storico Salvato</span>
              </button>
            )}

            {existingDoc && confirmDelete && (
              <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-3 py-1.5">
                <span className="text-xs font-bold text-red-900">Confermi eliminazione?</span>
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting}
                  className="px-2.5 py-1 rounded-lg bg-[#B00014] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  {deleting ? 'Rimozione...' : 'Conferma'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  disabled={deleting}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap"
                >
                  Annulla
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleSave}
              disabled={saving || deleting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B1F42] hover:bg-[#132E5E] disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Salvataggio...' : `Salva e Torna al Report`}</span>
            </button>
          </div>
        </section>
      </main>
    </div>
  );
};
