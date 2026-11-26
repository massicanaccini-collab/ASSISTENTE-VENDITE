import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  FileSpreadsheet,
  Filter,
  Printer,
  RotateCcw,
  Search,
  Upload,
} from 'lucide-react';
import { FORMULA_META, FORMULA_ORDER } from '../constants/packages';
import type { BrandDoc, DealershipSettingsDoc, FinancingTableDoc, FormulaCode, TableRowMap } from '../types';
import { InsuranceLegend } from './InsuranceLegend';

interface FinancingWorkspaceProps {
  brand: BrandDoc;
  tables: Partial<Record<FormulaCode, FinancingTableDoc>>;
  loadingTables: boolean;
  settings: DealershipSettingsDoc;
  isAdmin: boolean;
  onOpenAdminImport: (brandId: string) => void;
}

function parseMonthSortValue(val: string): number {
  const digits = val.replace(/[^0-9]/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

function formatDurationOption(val: string): string {
  if (!val) return '';
  return val.toLowerCase().includes('mesi') ? val : `${val} mesi`;
}

export const FinancingWorkspace: React.FC<FinancingWorkspaceProps> = ({
  brand,
  tables,
  loadingTables,
  settings,
  isAdmin,
  onOpenAdminImport,
}) => {
  const [selectedFormula, setSelectedFormula] = useState<FormulaCode | null>(null);
  const [filterModel, setFilterModel] = useState('');
  const [filterRange, setFilterRange] = useState('');
  const [filterType, setFilterType] = useState('');
  const [filterDuration, setFilterDuration] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [showPartialResults, setShowPartialResults] = useState(false);
  const [copiedRowIdx, setCopiedRowIdx] = useState<number | null>(null);

  // Reset selections when switching brand
  useEffect(() => {
    setSelectedFormula(null);
    setFilterModel('');
    setFilterRange('');
    setFilterType('');
    setFilterDuration('');
    setSearchQuery('');
    setShowPartialResults(false);
  }, [brand.id]);

  // Reset cascading filters when formula changes
  const handleSelectFormula = (code: FormulaCode) => {
    setSelectedFormula(code);
    setFilterModel('');
    setFilterRange('');
    setFilterType('');
    setFilterDuration('');
    setSearchQuery('');
    setShowPartialResults(false);
  };

  const activeTable = selectedFormula ? tables[selectedFormula] : undefined;
  const allRows: TableRowMap[] = activeTable?.rows ?? [];
  const headers: string[] = activeTable?.headers ?? [];

  // Interdependent cascading dropdown options (matching the original dealership tool logic)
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

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRows.filter((r) => {
      if (filterModel && r['0'] !== filterModel) return false;
      if (filterRange && r['1'] !== filterRange) return false;
      if (filterType && r['2'] !== filterType) return false;
      if (filterDuration && r['3'] !== filterDuration) return false;
      if (q) {
        return Object.values(r).some((val) => val.toLowerCase().includes(q));
      }
      return true;
    });
  }, [allRows, filterModel, filterRange, filterType, filterDuration, searchQuery]);

  const allFourSelected = Boolean(filterModel && filterRange && filterType && filterDuration);
  const hasAnyFilter = Boolean(
    filterModel || filterRange || filterType || filterDuration || searchQuery.trim()
  );
  const shouldRenderTable = Boolean(
    selectedFormula && activeTable && allRows.length > 0 && (allFourSelected || showPartialResults || searchQuery.trim())
  );

  const totalBrandRows =
    (brand.rowCounts?.L ?? 0) +
    (brand.rowCounts?.V ?? 0) +
    (brand.rowCounts?.D ?? 0) +
    (brand.rowCounts?.E ?? 0);

  const handleResetFilters = () => {
    setFilterModel('');
    setFilterRange('');
    setFilterType('');
    setFilterDuration('');
    setSearchQuery('');
    setShowPartialResults(false);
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

  const getCellClass = (header: string, colIdx: number): string => {
    const upper = header.toUpperCase();
    if (upper.includes('FINANZIARIA') || upper.includes('CODICE')) {
      return 'font-mono font-bold text-[#B00014]';
    }
    if (upper.includes('TASSO') || upper.includes('SPESE')) {
      return 'font-mono font-semibold text-slate-900 tabular-nums';
    }
    if (
      upper.includes('SERVIZI') ||
      upper.includes('OBBLIGATORI') ||
      upper.includes('MINIMI') ||
      upper.includes('MINIMO') ||
      upper.includes('PACCHETTO')
    ) {
      return 'font-semibold text-[#15803D]';
    }
    if (upper.includes('FAMIGLIA') || upper.includes('PRODOTTO') || upper.includes('TARIFFA')) {
      return 'font-semibold text-slate-900 bg-slate-900/[0.02]';
    }
    if (colIdx === 0 || colIdx === 2) {
      return 'font-semibold text-slate-900';
    }
    if (colIdx === 3) {
      return 'tabular-nums text-slate-700';
    }
    return 'text-slate-700';
  };

  return (
    <div className="space-y-6">
      {/* Brand Header Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 print-full-width">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <div className="flex items-baseline gap-3 flex-wrap">
              <h1
                className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight"
                style={{ color: brand.accentColor || '#B00014' }}
              >
                {brand.name}
              </h1>
              <span className="font-display text-base font-semibold text-slate-700">
                Assistente Vendite {settings.dealershipName}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-1.5 tabular-nums">
              <span>Listino attivo: {brand.periodLabel}</span>
              <span aria-hidden="true">·</span>
              <span>{totalBrandRows.toLocaleString('it-IT')} configurazioni totali</span>
              {activeTable?.sourceFileName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Fonte: {activeTable.sourceFileName}</span>
                </>
              )}
            </div>
          </div>

          <div className="no-print flex items-center gap-2.5 shrink-0">
            {shouldRenderTable && (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                Stampa tabella
              </button>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => onOpenAdminImport(brand.id)}
                className="inline-flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                Aggiorna Excel {brand.name}
              </button>
            )}
          </div>
        </div>

        {/* Step 1: Formula Selector */}
        <div className="no-print pt-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xs font-bold text-slate-600">
              1. Seleziona la Tipologia di Finanziamento
            </h2>
            {selectedFormula && (
              <span className="text-xs text-slate-500 tabular-nums">
                {allRows.length} righe disponibili in {FORMULA_META[selectedFormula].shortLabel}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
            {FORMULA_ORDER.map((code) => {
              const meta = FORMULA_META[code];
              const isSelected = selectedFormula === code;
              const count = tables[code]?.rowCount ?? brand.rowCounts?.[code] ?? 0;

              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => handleSelectFormula(code)}
                  style={
                    isSelected
                      ? {
                          backgroundColor: brand.accentColor || '#B00014',
                          borderColor: brand.accentColor || '#B00014',
                        }
                      : undefined
                  }
                  className={`text-left p-4 rounded-lg border transition-colors duration-150 cursor-pointer ${
                    isSelected
                      ? 'text-white'
                      : 'bg-white border-slate-200 text-slate-900 hover:border-slate-400 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-sm">{meta.label}</span>
                    <span
                      className={`font-mono text-xs tabular-nums ${
                        isSelected ? 'text-white/85' : 'text-slate-400'
                      }`}
                    >
                      {count}
                    </span>
                  </div>
                  <p
                    className={`text-xs mt-1 leading-snug ${
                      isSelected ? 'text-white/80' : 'text-slate-500'
                    }`}
                  >
                    {meta.description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Steps 2-5: Cascading Filters */}
        <div
          className={`no-print mt-5 p-4 rounded-lg border border-slate-200 bg-[#F8FAFC] transition-opacity duration-150 ${
            selectedFormula ? 'opacity-100' : 'opacity-45 pointer-events-none select-none'
          }`}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                2. Modello
              </label>
              <select
                value={filterModel}
                onChange={(e) => setFilterModel(e.target.value)}
                disabled={!selectedFormula}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              >
                <option value="">-- Scegli --</option>
                {modelOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                3. Range Importo
              </label>
              <select
                value={filterRange}
                onChange={(e) => setFilterRange(e.target.value)}
                disabled={!selectedFormula}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              >
                <option value="">-- Scegli --</option>
                {rangeOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                4. Tipo Vettura
              </label>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                disabled={!selectedFormula}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              >
                <option value="">-- Scegli --</option>
                {typeOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                5. Durata
              </label>
              <select
                value={filterDuration}
                onChange={(e) => setFilterDuration(e.target.value)}
                disabled={!selectedFormula}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
              >
                <option value="">-- Scegli --</option>
                {durationOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {formatDurationOption(opt)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedFormula && allRows.length > 0 && (
            <div className="mt-3 pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cerca finanziaria, tariffa, tasso, codice push..."
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-slate-900"
                />
              </div>

              <div className="flex items-center gap-3">
                {!allFourSelected && (
                  <button
                    type="button"
                    onClick={() => setShowPartialResults((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-slate-950 cursor-pointer whitespace-nowrap"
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
        <div className="mt-5">
          {loadingTables && selectedFormula ? (
            <div className="space-y-2 py-4">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="h-10 bg-slate-100 rounded-md animate-pulse" />
              ))}
            </div>
          ) : !selectedFormula ? (
            <div className="no-print py-12 text-center border border-dashed border-slate-300 rounded-lg bg-[#F8FAFC]">
              <p className="text-sm font-medium text-slate-700">
                Seleziona una tipologia di finanziamento in alto per attivare i filtri.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Scegli tra Formula Lineare, Valore (VGF), Flex Steps o Leasing.
              </p>
            </div>
          ) : allRows.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-300 rounded-lg bg-[#F8FAFC]">
              <FileSpreadsheet className="w-8 h-8 text-slate-400 mx-auto mb-2.5" />
              <p className="text-sm font-semibold text-slate-800">
                Nessun dato caricato per {brand.name} · {FORMULA_META[selectedFormula].label}
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                Carica il file Excel mensile per popolare questa formula e renderla subito consultabile dai venditori.
              </p>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => onOpenAdminImport(brand.id)}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-[#B00014] hover:bg-[#930011] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Importa Excel per {brand.name}
                </button>
              )}
            </div>
          ) : !shouldRenderTable ? (
            <div className="no-print py-10 text-center border border-dashed border-slate-300 rounded-lg bg-[#F8FAFC]">
              <p className="text-sm font-medium text-slate-700">
                Compila i 4 filtri sopra per visualizzare le tariffe esatte di{' '}
                <strong>{FORMULA_META[selectedFormula].label}</strong>.
              </p>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                {filteredRows.length} combinazioni corrispondono ai filtri attuali.
              </p>
              <button
                type="button"
                onClick={() => setShowPartialResults(true)}
                className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Mostra comunque tutte le {filteredRows.length} righe
              </button>
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="py-10 text-center border border-dashed border-slate-300 rounded-lg bg-[#F8FAFC]">
              <p className="text-sm font-semibold text-slate-800">
                Nessuna soluzione trovata con questi criteri.
              </p>
              <button
                type="button"
                onClick={handleResetFilters}
                className="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Ripristina filtri
              </button>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-2.5 text-xs text-slate-500">
                <span className="tabular-nums font-medium text-slate-700">
                  {filteredRows.length}{' '}
                  {filteredRows.length === 1 ? 'soluzione trovata' : 'soluzioni trovate'}
                  {' · '}
                  {FORMULA_META[selectedFormula].label}
                </span>
                <span className="no-print hidden sm:inline">
                  Scorri orizzontalmente per leggere tutte le colonne o copia una riga
                </span>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr
                      className="bg-[#0F172A] text-slate-50 border-b-2"
                      style={{ borderBottomColor: brand.accentColor || '#B00014' }}
                    >
                      <th className="py-2.5 px-3 font-display font-bold text-[10px] uppercase tracking-wider whitespace-nowrap">
                        CONTRATTO
                      </th>
                      {headers.map((h, i) => (
                        <th
                          key={`${h}-${i}`}
                          className="py-2.5 px-3 font-display font-bold text-[10px] uppercase tracking-wider whitespace-nowrap"
                        >
                          {h}
                        </th>
                      ))}
                      <th className="no-print py-2.5 px-2.5 font-display font-bold text-[10px] uppercase tracking-wider text-right whitespace-nowrap">
                        AZIONI
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filteredRows.map((row, rowIdx) => (
                      <tr
                        key={rowIdx}
                        className="odd:bg-white even:bg-[#F8FAFC] hover:bg-slate-100/80 transition-colors"
                      >
                        <td
                          className="py-2.5 px-3 font-display font-bold whitespace-nowrap"
                          style={{ color: brand.accentColor || '#B00014' }}
                        >
                          {FORMULA_META[selectedFormula].contractBadge}
                        </td>
                        {headers.map((h, colIdx) => (
                          <td
                            key={colIdx}
                            className={`py-2.5 px-3 whitespace-nowrap ${getCellClass(h, colIdx)}`}
                          >
                            {row[String(colIdx)] || '-'}
                          </td>
                        ))}
                        <td className="no-print py-2 px-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleCopyRow(row, rowIdx)}
                            title="Copia riepilogo riga negli appunti"
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 rounded transition-colors cursor-pointer"
                          >
                            {copiedRowIdx === rowIdx ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-700" />
                                <span className="text-emerald-700">Copiato</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>Copia</span>
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Interactive Insurance Packages Legend */}
      <InsuranceLegend driveUrl={settings.insuranceDriveUrl} />
    </div>
  );
};
