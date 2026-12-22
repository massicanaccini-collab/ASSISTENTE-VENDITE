import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  Filter,
  Loader2,
  Lock,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { FORMULA_META, FORMULA_ORDER } from '../constants/packages';
import type {
  BrandDoc,
  DealershipSettingsDoc,
  FinancingTableDoc,
  FormulaCode,
  TableRowMap,
} from '../types';
import { downloadTariffPdf } from '../utils/pdfGenerator';
import {
  BrandLogo,
  FinanziariaLogo,
  FormulaLogo,
  resolveFinanziariaForRow,
} from './BrandLogos';
import {
  FinancingCellContent,
  formatColumnHeader,
  formatExecutiveText,
  getHeaderAlignmentClass,
} from './FinancingCellRenderer';

interface FinancingWorkspaceProps {
  dealershipName?: string;
  brand: BrandDoc;
  tables: Partial<Record<FormulaCode, FinancingTableDoc>>;
  loadingTables: boolean;
  settings: DealershipSettingsDoc;
  isManagerAuthenticated: boolean;
  onOpenAdminImport: (brandId: string) => void;
  canDeleteRows?: boolean;
  onDeleteRow?: (formula: FormulaCode, originalRowIndex: number) => Promise<void>;
}

function parseMonthSortValue(val: string): number {
  const digits = val.replace(/[^0-9]/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

function formatDurationOption(val: string): string {
  if (!val) return '';
  return val.toLowerCase().includes('mesi') ? val : `${val} mesi`;
}

function findColumnValue(headers: string[], row: TableRowMap, pattern: RegExp): string {
  const idx = headers.findIndex((h) => pattern.test(h));
  return idx >= 0 ? row[String(idx)] || '' : '';
}

function getVoucherForRow(
  headers: string[],
  row: TableRowMap
): { amount: number; label: string } | null {
  const pkgVal = findColumnValue(headers, row, /pacchetto|servizi/i).toUpperCase();
  if (!pkgVal) return null;
  if (pkgVal.includes('PLATINUM')) return { amount: 150, label: 'PLATINUM' };
  if (pkgVal.includes('GOLD')) return { amount: 100, label: 'GOLD' };
  if (pkgVal.includes('SILVER')) return { amount: 50, label: 'SILVER' };
  return null;
}

export const FinancingWorkspace: React.FC<FinancingWorkspaceProps> = ({
  dealershipName,
  brand,
  tables,
  loadingTables,
  settings,
  isManagerAuthenticated,
  onOpenAdminImport,
  canDeleteRows = false,
  onDeleteRow,
}) => {
  const [selectedFormula, setSelectedFormula] = useState<FormulaCode | null>(null);
  const [filterModel, setFilterModel] = useState('');
  const [filterRange, setFilterRange] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterDuration, setFilterDuration] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showPartialResults, setShowPartialResults] = useState(false);
  const [selectedRowIdx, setSelectedRowIdx] = useState<number | null>(null);
  const [copiedRowIdx, setCopiedRowIdx] = useState<number | null>(null);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [confirmDeleteEntry, setConfirmDeleteEntry] = useState<{
    row: TableRowMap;
    originalIdx: number;
  } | null>(null);
  const [deletingRow, setDeletingRow] = useState(false);
  const [deleteRowError, setDeleteRowError] = useState<string | null>(null);

  // Reset selections when switching brand
  useEffect(() => {
    setSelectedFormula(null);
    setFilterModel('');
    setFilterRange('');
    setFilterType('');
    setFilterDuration('');
    setSearchQuery('');
    setShowPartialResults(false);
    setSelectedRowIdx(null);
  }, [brand.id]);

  // Clear selected row whenever active filter set changes
  useEffect(() => {
    setSelectedRowIdx(null);
  }, [selectedFormula, filterModel, filterRange, filterType, filterDuration, searchQuery]);

  const handleSelectFormula = (code: FormulaCode) => {
    setSelectedFormula(code);
    setFilterModel('');
    setFilterRange('');
    setFilterType('');
    setFilterDuration('');
    setSearchQuery('');
    setShowPartialResults(false);
    setSelectedRowIdx(null);
  };

  const activeTable = selectedFormula ? tables[selectedFormula] : undefined;
  const allRows: TableRowMap[] = activeTable?.rows ?? [];
  const headers: string[] = activeTable?.headers ?? [];

  // Interdependent cascading dropdown options
  const modelOptions = useMemo(() => {
    const subset = allRows.filter(
      (r) =>
        (!filterRange || r['1'] === filterRange) &&
        (!filterType || r['2'] === filterType) &&
        (!filterDuration || r['3'] === filterDuration)
    );
    return Array.from(new Set(subset.map((r) => r['0']).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, 'it')
    );
  }, [allRows, filterRange, filterType, filterDuration]);

  const rangeOptions = useMemo(() => {
    const subset = allRows.filter(
      (r) =>
        (!filterModel || r['0'] === filterModel) &&
        (!filterType || r['2'] === filterType) &&
        (!filterDuration || r['3'] === filterDuration)
    );
    return Array.from(new Set(subset.map((r) => r['1']).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, 'it')
    );
  }, [allRows, filterModel, filterType, filterDuration]);

  const typeOptions = useMemo(() => {
    const subset = allRows.filter(
      (r) =>
        (!filterModel || r['0'] === filterModel) &&
        (!filterRange || r['1'] === filterRange) &&
        (!filterDuration || r['3'] === filterDuration)
    );
    return Array.from(new Set(subset.map((r) => r['2']).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, 'it')
    );
  }, [allRows, filterModel, filterRange, filterDuration]);

  const durationOptions = useMemo(() => {
    const subset = allRows.filter(
      (r) =>
        (!filterModel || r['0'] === filterModel) &&
        (!filterRange || r['1'] === filterRange) &&
        (!filterType || r['2'] === filterType)
    );
    return Array.from(new Set(subset.map((r) => r['3']).filter(Boolean))).sort(
      (a, b) => parseMonthSortValue(a) - parseMonthSortValue(b)
    );
  }, [allRows, filterModel, filterRange, filterType]);

  const filteredRowEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const entries: Array<{ row: TableRowMap; originalIdx: number }> = [];
    allRows.forEach((r, originalIdx) => {
      if (filterModel && r['0'] !== filterModel) return;
      if (filterRange && r['1'] !== filterRange) return;
      if (filterType && r['2'] !== filterType) return;
      if (filterDuration && r['3'] !== filterDuration) return;
      if (q && !Object.values(r).some((val) => val.toLowerCase().includes(q))) return;
      entries.push({ row: r, originalIdx });
    });
    return entries;
  }, [allRows, filterModel, filterRange, filterType, filterDuration, searchQuery]);

  const filteredRows = useMemo(
    () => filteredRowEntries.map((entry) => entry.row),
    [filteredRowEntries]
  );

  const handleConfirmDeleteRow = async () => {
    if (!confirmDeleteEntry || !selectedFormula || !onDeleteRow || !canDeleteRows) return;
    setDeletingRow(true);
    setDeleteRowError(null);
    try {
      await onDeleteRow(selectedFormula, confirmDeleteEntry.originalIdx);
      setConfirmDeleteEntry(null);
      setSelectedRowIdx(null);
    } catch (err) {
      setDeleteRowError(
        err instanceof Error ? err.message : 'Errore durante la cancellazione della riga.'
      );
    } finally {
      setDeletingRow(false);
    }
  };

  const allFourSelected = Boolean(filterModel && filterRange && filterType && filterDuration);
  const hasAnyFilter = Boolean(
    filterModel || filterRange || filterType || filterDuration || searchQuery.trim()
  );
  // Strict duration gate: never display any solutions before Durata is selected
  const shouldRenderTable = Boolean(
    selectedFormula &&
      activeTable &&
      allRows.length > 0 &&
      filterDuration &&
      (allFourSelected || showPartialResults || searchQuery.trim())
  );

  const selectedRow =
    selectedRowIdx !== null && filteredRows[selectedRowIdx] ? filteredRows[selectedRowIdx] : null;

  const selectedRowTarget = useMemo(() => {
    if (!selectedRow) return null;
    return resolveFinanziariaForRow(selectedRow, headers, settings);
  }, [selectedRow, headers, settings]);

  const handleResetFilters = () => {
    setFilterModel('');
    setFilterRange('');
    setFilterType('');
    setFilterDuration('');
    setSearchQuery('');
    setShowPartialResults(false);
    setSelectedRowIdx(null);
  };

  const handleCopyRow = async (row: TableRowMap, idx: number) => {
    if (!selectedFormula) return;
    const summary = [
      `${brand.name} · ${FORMULA_META[selectedFormula].label} (${brand.periodLabel})`,
      ...headers.map((h, i) => `${h}: ${row[String(i)] || '-'}`),
    ].join(' | ');
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedRowIdx(idx);
      setTimeout(() => setCopiedRowIdx(null), 1800);
    } catch {
      // Clipboard blocked in sandbox
    }
  };

  const todayFormatted = useMemo(() => {
    const now = new Date();
    return `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}/${now.getFullYear()}`;
  }, []);

  const handlePrintTariff = async (row: TableRowMap) => {
    if (generatingPdf || !selectedFormula) return;
    setGeneratingPdf(true);
    try {
      const target = resolveFinanziariaForRow(row, headers, settings);
      const voucher = getVoucherForRow(headers, row);
      const modelName = row['0'] || 'Veicolo Nuovo / Km Zero';

      await downloadTariffPdf({
        dealershipName,
        departmentLabel: `Veicoli Nuovi e Km Zero | ${brand.name}`,
        headline: `${brand.name} - ${modelName}`,
        subheadline: `${FORMULA_META[selectedFormula].label} | Periodo: ${brand.periodLabel}`,
        periodLabel: brand.periodLabel,
        printDate: todayFormatted,
        contractBadge: FORMULA_META[selectedFormula].contractBadge,
        providerKey: target.provider,
        providerLabel: target.label,
        voucher,
        fields: headers.map((h, i) => ({
          label: h,
          value: row[String(i)] || '-',
        })),
        fileNameBase: `Tariffa_${brand.name}_${modelName}_${FORMULA_META[selectedFormula].shortLabel}`,
      });
    } finally {
      setGeneratingPdf(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Main Dealership Financing Console Card */}
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_3px_rgba(11,31,66,0.06)] p-4 sm:p-5">
        {/* Executive Brand Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-200/90">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <BrandLogo
              brandId={brand.id}
              brandName={brand.name}
              accentColor={brand.accentColor}
              size="md"
            />
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-xl font-extrabold text-[#0B1F42] tracking-tight leading-tight">
                Listini Finanziari {brand.name}
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
                {dealershipName && (
                  <>
                    <span className="font-bold text-[#0B1F42]">{dealershipName}</span>
                    <span aria-hidden="true">·</span>
                  </>
                )}
                <span className="font-semibold text-slate-700">Periodo: {brand.periodLabel}</span>
                {activeTable?.sourceFileName && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate max-w-[260px]">Fonte: {activeTable.sourceFileName}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isManagerAuthenticated && (
              <button
                type="button"
                onClick={() => onOpenAdminImport(brand.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Aggiorna Excel {brand.name}
              </button>
            )}
          </div>
        </div>

        {/* Formula Selector — Compact Single-Row Cards */}
        <div className="no-print pt-3.5">
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-display text-[11px] font-bold uppercase tracking-wider text-[#0B1F42]">
              Seleziona la Tipologia di Finanziamento
            </h2>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            {FORMULA_ORDER.map((code) => {
              const meta = FORMULA_META[code];
              const isSelected = selectedFormula === code;

              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => handleSelectFormula(code)}
                  className={`group text-left px-3 py-2.5 rounded-lg border transition-all duration-150 cursor-pointer flex items-center gap-2.5 ${
                    isSelected
                      ? 'bg-slate-200/85 border-slate-400 ring-1 ring-slate-400/60 text-[#0B1F42] shadow-xs'
                      : 'bg-white border-slate-200/90 text-slate-900 hover:border-slate-400 hover:bg-slate-50/70'
                  }`}
                >
                  <FormulaLogo formula={code} selected={isSelected} compact />
                  <div className="min-w-0">
                    <div className="font-display font-bold text-xs leading-tight text-[#0B1F42] truncate">
                      {meta.label}
                    </div>
                    <p
                      className={`text-[11px] mt-0.5 leading-tight line-clamp-1 ${
                        isSelected ? 'text-slate-700' : 'text-slate-500'
                      }`}
                    >
                      {meta.description}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Cascading Filters — Compact Bar */}
        <div
          className={`no-print mt-3.5 p-3.5 rounded-xl border border-slate-200/90 bg-[#F8FAFC] transition-opacity duration-150 ${
            selectedFormula ? 'opacity-100' : 'opacity-45 pointer-events-none select-none'
          }`}
        >
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-[#0B1F42] mb-1">
                Modello
              </label>
              <select
                value={filterModel}
                onChange={(e) => setFilterModel(e.target.value)}
                disabled={!selectedFormula}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/15 focus:border-[#0B1F42]"
              >
                <option value="">-- Scegli modello --</option>
                {modelOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {formatExecutiveText(opt)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#0B1F42] mb-1">
                Range Importo
              </label>
              <select
                value={filterRange}
                onChange={(e) => setFilterRange(e.target.value)}
                disabled={!selectedFormula}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/15 focus:border-[#0B1F42]"
              >
                <option value="">-- Scegli fascia --</option>
                {rangeOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {formatExecutiveText(opt)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#0B1F42] mb-1">
                Tipo Vettura
              </label>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                disabled={!selectedFormula}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/15 focus:border-[#0B1F42]"
              >
                <option value="">-- Scegli tipologia --</option>
                {typeOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {formatExecutiveText(opt)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#0B1F42] mb-1">
                Durata
              </label>
              <select
                value={filterDuration}
                onChange={(e) => setFilterDuration(e.target.value)}
                disabled={!selectedFormula}
                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/15 focus:border-[#0B1F42]"
              >
                <option value="">-- Scegli durata --</option>
                {durationOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {formatDurationOption(opt)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedFormula && allRows.length > 0 && (
            <div className="mt-4 pt-3.5 border-t border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-md">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cerca finanziaria, tariffa, tasso, codice push..."
                  className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#0B1F42]"
                />
              </div>

              <div className="flex items-center gap-4">
                {filterDuration && !allFourSelected && (
                  <button
                    type="button"
                    onClick={() => setShowPartialResults((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B1F42] hover:text-[#B00014] cursor-pointer whitespace-nowrap"
                  >
                    <Filter className="w-3.5 h-3.5" />
                    {showPartialResults
                      ? 'Richiedi tutti e 4 i filtri'
                      : `Mostra subito (${filteredRows.length} righe)`}
                  </button>
                )}

                {hasAnyFilter && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B00014] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Azzera filtri
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Results / Empty / Loading States */}
        <div className="mt-6">
          {loadingTables && selectedFormula ? (
            <div className="space-y-2.5 py-4">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="h-11 bg-slate-100 rounded-lg animate-pulse" />
              ))}
            </div>
          ) : !selectedFormula ? (
            <div className="no-print py-12 text-center border border-dashed border-slate-300 rounded-xl bg-[#F8FAFC]">
              <p className="text-sm font-semibold text-[#0B1F42]">
                Seleziona una tipologia di finanziamento in alto per attivare i filtri.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Scegli tra Formula Lineare, Valore (VGF), Flex Steps o Leasing.
              </p>
            </div>
          ) : allRows.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-300 rounded-xl bg-[#F8FAFC]">
              <FileSpreadsheet className="w-8 h-8 text-slate-400 mx-auto mb-2.5" />
              <p className="text-sm font-semibold text-[#0B1F42]">
                Nessun dato caricato per {brand.name} · {FORMULA_META[selectedFormula].label}
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                L’F&amp;I Manager può caricare il file Excel mensile dall’Area Riservata per popolare
                subito questa formula.
              </p>
              <button
                type="button"
                onClick={() => onOpenAdminImport(brand.id)}
                className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                Area F&amp;I · Importa Excel {brand.name}
              </button>
            </div>
          ) : !shouldRenderTable ? (
            <div className="no-print py-10 text-center border border-dashed border-slate-300 rounded-xl bg-[#F8FAFC]">
              <p className="text-sm font-semibold text-[#0B1F42]">
                {!filterDuration
                  ? `Seleziona la durata per visualizzare le tariffe di ${FORMULA_META[selectedFormula].label}.`
                  : `Compila i filtri sopra per visualizzare le tariffe esatte di ${FORMULA_META[selectedFormula].label}.`}
              </p>
              {filterDuration ? (
                <>
                  <p className="text-xs text-slate-500 mt-1 tabular-nums">
                    {filteredRows.length} combinazioni corrispondono ai filtri attuali.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowPartialResults(true)}
                    className="mt-3.5 inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-[#0B1F42] text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    Mostra comunque tutte le {filteredRows.length} righe
                  </button>
                </>
              ) : (
                <p className="text-xs text-slate-500 mt-1">
                  Le soluzioni di finanziamento vengono mostrate solo dopo aver scelto la durata.
                </p>
              )}
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-slate-300 rounded-xl bg-[#F8FAFC]">
              <p className="text-sm font-semibold text-[#0B1F42]">
                Nessuna soluzione trovata con questi criteri.
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 bg-[#0B1F42] text-white text-xs font-semibold rounded-lg hover:bg-[#132E5E] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Ripristina filtri
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Contextual Selected Solution Launch Bar */}
              {selectedRow && selectedRowTarget && (
                <div className="no-print rounded-xl border-2 border-slate-400 bg-slate-100 p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-4 min-w-0">
                    <div className="bg-white border border-slate-200 rounded-lg px-3 py-2 shrink-0 w-fit">
                      <FinanziariaLogo provider={selectedRowTarget.provider} size="md" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#B00014]">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>Soluzione selezionata pronta per la configurazione</span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[13px] text-slate-700">
                        <span className="font-display font-bold text-[#0B1F42]">
                          {formatExecutiveText(selectedRow['0'] || brand.name)}
                        </span>
                        <span className="text-slate-400" aria-hidden="true">·</span>
                        <span className="font-medium text-slate-700">
                          {FORMULA_META[selectedFormula].label}
                        </span>
                        {selectedRow['3'] && (
                          <>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span className="tabular-nums font-semibold text-slate-800">
                              {formatDurationOption(selectedRow['3'])}
                            </span>
                          </>
                        )}
                        {findColumnValue(headers, selectedRow, /tasso/i) && (
                          <>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span className="font-mono font-bold text-[#0B1F42] tabular-nums">
                              TAN {findColumnValue(headers, selectedRow, /tasso/i)}
                            </span>
                          </>
                        )}
                        {findColumnValue(headers, selectedRow, /tariffa/i) && (
                          <>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span className="font-display text-xs font-extrabold bg-[#B00014] text-white px-2 py-0.5 rounded">
                              Tariffa {formatExecutiveText(findColumnValue(headers, selectedRow, /tariffa/i))}
                            </span>
                          </>
                        )}
                        {findColumnValue(headers, selectedRow, /codice|push/i) && (
                          <>
                            <span className="text-slate-400" aria-hidden="true">·</span>
                            <span className="font-mono text-xs font-semibold text-[#0B1F42] bg-white border border-slate-300 px-1.5 py-0.5 rounded">
                              Push {findColumnValue(headers, selectedRow, /codice|push/i)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      disabled={generatingPdf}
                      onClick={() => void handlePrintTariff(selectedRow)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white hover:bg-slate-50 disabled:opacity-60 border border-slate-300 text-[#0B1F42] text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      Stampa tariffa (PDF)
                    </button>

                    <a
                      href={selectedRowTarget.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#B00014] hover:bg-[#930011] text-white text-xs font-bold rounded-lg transition-colors whitespace-nowrap shadow-xs"
                    >
                      Vai alla configurazione
                      <ArrowUpRight className="w-4 h-4" />
                    </a>

                    {selectedRowTarget.provider === 'deutsche-bank' &&
                      selectedRowTarget.hasInsideaPackage && (
                        <a
                          href={selectedRowTarget.insideaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
                        >
                          Apri Insidea
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </a>
                      )}

                    <button
                      type="button"
                      onClick={() => setSelectedRowIdx(null)}
                      title="Deseleziona riga"
                      className="p-2 text-slate-500 hover:text-slate-900 hover:bg-white rounded-lg border border-transparent hover:border-slate-200 transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Table Status Bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
                <span className="tabular-nums font-semibold text-[#0B1F42]">
                  {filteredRows.length}{' '}
                  {filteredRows.length === 1 ? 'soluzione trovata' : 'soluzioni trovate'}
                  {' · '}
                  {FORMULA_META[selectedFormula].label}
                </span>
                <span className="no-print text-slate-500">
                  Clicca su <strong>Seleziona</strong> (o su una riga) per evidenziarla e aprire il
                  portale della finanziaria
                </span>
              </div>

              {/* Solutions Data Table — Compact High-Density Fit */}
              <div className="overflow-x-auto border border-slate-200/90 rounded-xl bg-white shadow-[0_1px_2px_rgba(11,31,66,0.04)]">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="bg-[#0B1F42] text-slate-100 border-b-2 border-[#B00014]">
                      <th className="py-2 px-2 font-display font-semibold text-[10px] tracking-[0.03em] leading-tight whitespace-nowrap">
                        Contratto
                      </th>
                      {headers.map((h, i) => (
                        <th
                          key={`${h}-${i}`}
                          className={`py-2 px-2 font-display font-semibold text-[10px] tracking-[0.03em] leading-tight max-w-[125px] ${getHeaderAlignmentClass(
                            h
                          )}`}
                        >
                          {formatColumnHeader(h)}
                        </th>
                      ))}
                      <th className="no-print py-2 px-2 font-display font-semibold text-[10px] tracking-[0.03em] text-right whitespace-nowrap">
                        Azioni
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80">
                    {filteredRowEntries.map(({ row, originalIdx }, rowIdx) => {
                      const isRowSelected = selectedRowIdx === rowIdx;
                      const rowTarget = isRowSelected
                        ? resolveFinanziariaForRow(row, headers, settings)
                        : null;

                      return (
                        <tr
                          key={`${originalIdx}-${rowIdx}`}
                          onClick={() =>
                            setSelectedRowIdx((prev) => (prev === rowIdx ? null : rowIdx))
                          }
                          className={`transition-colors duration-150 cursor-pointer align-middle ${
                            isRowSelected
                              ? 'bg-slate-200/80 ring-2 ring-inset ring-slate-500 relative z-10'
                              : 'odd:bg-white even:bg-[#F8FAFC]/80 hover:bg-slate-100/80'
                          }`}
                        >
                          <td className="py-1.5 px-2 whitespace-nowrap align-middle">
                            <div className="flex items-center gap-1.5">
                              {isRowSelected && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#0B1F42] shrink-0" />
                              )}
                              <span
                                className={`font-display text-[11px] tracking-wide ${
                                  isRowSelected
                                    ? 'text-[#0B1F42] font-extrabold'
                                    : 'text-[#0B1F42] font-bold'
                                }`}
                              >
                                {FORMULA_META[selectedFormula].contractBadge}
                              </span>
                            </div>
                          </td>

                          {headers.map((h, colIdx) => (
                            <td key={colIdx} className="py-1.5 px-2 align-middle">
                              <FinancingCellContent
                                header={h}
                                rawValue={row[String(colIdx)] || ''}
                                colIdx={colIdx}
                                mode="new"
                                isRowSelected={isRowSelected}
                                finanziariaValue={findColumnValue(headers, row, /finanziaria|banca|istituto/i)}
                              />
                            </td>
                          ))}

                          <td
                            className="no-print py-1.5 px-2 text-right whitespace-nowrap align-middle"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedRowIdx((prev) => (prev === rowIdx ? null : rowIdx))
                                }
                                className={`inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-semibold rounded border transition-colors cursor-pointer whitespace-nowrap ${
                                  isRowSelected
                                    ? 'bg-slate-700 border-slate-700 text-white'
                                    : 'bg-white border-slate-300 text-slate-700 hover:border-slate-500 hover:text-slate-900'
                                }`}
                              >
                                <Check className="w-3 h-3" />
                                {isRowSelected ? 'Attiva' : 'Seleziona'}
                              </button>

                              {isRowSelected && rowTarget && (
                                <a
                                  href={rowTarget.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={`Vai alla configurazione su ${rowTarget.label}`}
                                  className="inline-flex items-center gap-0.5 px-2 py-1 text-[10.5px] font-bold bg-[#B00014] hover:bg-[#930011] text-white rounded transition-colors whitespace-nowrap"
                                >
                                  Configura
                                  <ArrowUpRight className="w-3 h-3" />
                                </a>
                              )}

                              <button
                                type="button"
                                disabled={generatingPdf}
                                onClick={() => void handlePrintTariff(row)}
                                title="Stampa tariffa PDF con premio venditore in evidenza"
                                className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-semibold bg-white border border-slate-300 text-[#0B1F42] hover:bg-slate-100 hover:border-slate-500 disabled:opacity-60 rounded transition-colors cursor-pointer whitespace-nowrap"
                              >
                                <Printer className="w-3 h-3" />
                                PDF
                              </button>

                              <button
                                type="button"
                                onClick={() => handleCopyRow(row, rowIdx)}
                                title={copiedRowIdx === rowIdx ? 'Copiato!' : 'Copia riepilogo riga'}
                                aria-label="Copia riepilogo riga"
                                className="inline-flex items-center justify-center p-1 text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded transition-colors cursor-pointer"
                              >
                                {copiedRowIdx === rowIdx ? (
                                  <Check className="w-3.5 h-3.5 text-emerald-700" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                              </button>

                              {canDeleteRows && onDeleteRow && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDeleteRowError(null);
                                    setConfirmDeleteEntry({ row, originalIdx });
                                  }}
                                  title="Elimina riga dal listino (solo titolare utenza)"
                                  aria-label="Elimina riga dal listino"
                                  className="inline-flex items-center justify-center p-1 text-red-700 bg-red-50 border border-red-200 hover:bg-[#B00014] hover:text-white hover:border-[#B00014] rounded transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Owner-Only Row Delete Confirmation Modal */}
      {confirmDeleteEntry && canDeleteRows && selectedFormula && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-[#B00014] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4" />
                <h3 className="font-display font-bold text-sm">
                  Elimina Riga Listino (Solo Proprietario)
                </h3>
              </div>
              <button
                type="button"
                disabled={deletingRow}
                onClick={() => setConfirmDeleteEntry(null)}
                className="p-1 rounded-lg text-white/80 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {deleteRowError && (
                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs text-[#B00014] font-semibold">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{deleteRowError}</span>
                </div>
              )}
              <p className="text-xs text-slate-700 leading-relaxed">
                Confermi la rimozione definitiva di questa riga dalla tabella{' '}
                <strong>
                  {brand.name} · {FORMULA_META[selectedFormula].label}
                </strong>
                ?
              </p>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-700 space-y-1">
                <div className="font-bold text-[#0B1F42]">
                  {formatExecutiveText(confirmDeleteEntry.row['0'] || brand.name)}
                  {confirmDeleteEntry.row['3']
                    ? ` · ${formatDurationOption(confirmDeleteEntry.row['3'])}`
                    : ''}
                </div>
                {findColumnValue(headers, confirmDeleteEntry.row, /tariffa/i) && (
                  <div className="text-[11px] text-slate-600">
                    Tariffa:{' '}
                    <strong>
                      {formatExecutiveText(
                        findColumnValue(headers, confirmDeleteEntry.row, /tariffa/i)
                      )}
                    </strong>
                  </div>
                )}
              </div>
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={deletingRow}
                  onClick={() => setConfirmDeleteEntry(null)}
                  className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="button"
                  disabled={deletingRow}
                  onClick={handleConfirmDeleteRow}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#B00014] hover:bg-[#8E0010] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {deletingRow ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>{deletingRow ? 'Eliminazione...' : 'Elimina Definitivamente'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
