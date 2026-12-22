import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  Calendar,
  Car,
  Check,
  CheckCircle2,
  Copy,
  FileSpreadsheet,
  Fuel,
  Loader2,
  Lock,
  Printer,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  FORMULA_META,
  FORMULA_ORDER,
  USED_BRAND_IDS,
  USED_TIER_META,
  USED_TIER_ORDER,
} from '../constants/packages';
import type {
  DealershipSettingsDoc,
  FinancingTableDoc,
  FormulaCode,
  TableRowMap,
  UsedAgeTier,
  UsedMacroFormula,
} from '../types';
import { classifyUsedVehicleAge, formatItalianPlate } from '../utils/usedVehicleAge';
import { downloadTariffPdf, downloadUsedVehicleTypePdf } from '../utils/pdfGenerator';
import {
  FinanziariaLogo,
  FormulaLogo,
  UsedMacroLogo,
  UsedTierLogo,
  resolveFinanziariaForRow,
} from './BrandLogos';
import {
  FinancingCellContent,
  formatColumnHeader,
  formatExecutiveText,
  getHeaderAlignmentClass,
} from './FinancingCellRenderer';

interface UsedFinancingWorkspaceProps {
  dealershipName?: string;
  usedStandardBrandId?: string;
  usedPromoBrandId?: string;
  activeTier: UsedAgeTier;
  onSelectTier: (tier: UsedAgeTier) => void;
  plate: string;
  onPlateChange: (value: string) => void;
  registrationDate: string;
  onRegistrationDateChange: (value: string) => void;
  standardTables: Partial<Record<FormulaCode, FinancingTableDoc>>;
  promoTables: Partial<Record<FormulaCode, FinancingTableDoc>>;
  standardPeriodLabel: string;
  promoPeriodLabel: string;
  loadingTables: boolean;
  settings: DealershipSettingsDoc;
  isManagerAuthenticated: boolean;
  onOpenAdminImport: (brandId: string) => void;
  canDeleteRows?: boolean;
  onDeleteRow?: (brandId: string, formula: FormulaCode, originalRowIndex: number) => Promise<void>;
}

function parseMonthSortValue(val: string): number {
  const digits = val.replace(/[^0-9]/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

function formatDurationOption(val: string): string {
  if (!val) return '';
  return val.toLowerCase().includes('mesi') ? val : `${val} mesi`;
}

function findColumnIndex(headers: string[], pattern: RegExp, fallback: number): number {
  const idx = headers.findIndex((h) => pattern.test(h));
  return idx >= 0 ? idx : fallback;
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

function rowRequiresBuybackPact(headers: string[], row: TableRowMap): boolean {
  const familyVal = findColumnValue(headers, row, /famiglia|prodotto/i).toUpperCase();
  if (familyVal.includes('FREE-VALUE')) return true;
  return Object.values(row).some((val) => val.toUpperCase().includes('FREE-VALUE'));
}

export const UsedFinancingWorkspace: React.FC<UsedFinancingWorkspaceProps> = ({
  dealershipName,
  usedStandardBrandId = USED_BRAND_IDS.STANDARD,
  usedPromoBrandId = USED_BRAND_IDS.PROMO,
  activeTier,
  onSelectTier,
  plate,
  onPlateChange,
  registrationDate,
  onRegistrationDateChange,
  standardTables,
  promoTables,
  standardPeriodLabel,
  promoPeriodLabel,
  loadingTables,
  settings,
  isManagerAuthenticated,
  onOpenAdminImport,
  canDeleteRows = false,
  onDeleteRow,
}) => {
  const isNuova4m = Boolean(dealershipName && dealershipName.toUpperCase().includes('4M'));
  const promoFormulaTitle = isNuova4m ? 'Formula Promo Nuova 4M' : 'Formula Promo Palmucci';
  const [macroFormula, setMacroFormula] = useState<UsedMacroFormula | null>(null);
  const [selectedFormula, setSelectedFormula] = useState<FormulaCode | null>(null);
  const [filterDuration, setFilterDuration] = useState('');
  const [filterPackage, setFilterPackage] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRowIdx, setSelectedRowIdx] = useState<number | null>(null);
  const [copiedRowIdx, setCopiedRowIdx] = useState<number | null>(null);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [confirmDeleteEntry, setConfirmDeleteEntry] = useState<{
    row: TableRowMap;
    originalIdx: number;
  } | null>(null);
  const [deletingRow, setDeletingRow] = useState(false);
  const [deleteRowError, setDeleteRowError] = useState<string | null>(null);

  // Automatic exact calendar-age calculation from registration date vs today's date
  const classification = useMemo(
    () => classifyUsedVehicleAge(registrationDate),
    [registrationDate]
  );

  // Full program lock: BOTH plate (at least 5 alphanumeric chars) AND valid registration date are required
  const isPlateValid = plate.replace(/\s+/g, '').length >= 5;
  const isVehicleIdentified = Boolean(isPlateValid && classification);

  // Strict tier lock: once a registration date classifies the vehicle, the salesperson MUST use that tier
  const isTierLocked = Boolean(classification);
  const effectiveTier: UsedAgeTier = classification ? classification.tier : activeTier;

  // Auto-route directly to EVOLUTION, SMART, or VINTAGE when registrationDate changes
  useEffect(() => {
    if (classification && activeTier !== classification.tier) {
      onSelectTier(classification.tier);
    }
  }, [classification, activeTier, onSelectTier]);

  // Reset financing selections whenever vehicle identification is incomplete
  useEffect(() => {
    if (!isVehicleIdentified) {
      setMacroFormula(null);
      setSelectedFormula(null);
      setFilterDuration('');
      setFilterPackage('');
      setSearchQuery('');
      setSelectedRowIdx(null);
    }
  }, [isVehicleIdentified]);

  // Clear dependent filters when switching tier or macro formula
  useEffect(() => {
    setFilterDuration('');
    setFilterPackage('');
    setSelectedRowIdx(null);
  }, [effectiveTier, macroFormula, selectedFormula]);

  // Clear selected row whenever filter criteria change
  useEffect(() => {
    setSelectedRowIdx(null);
  }, [filterDuration, filterPackage, searchQuery]);

  const activeTablesMap = macroFormula === 'STANDARD' ? standardTables : promoTables;
  const activePeriodLabel =
    macroFormula === 'STANDARD' ? standardPeriodLabel : promoPeriodLabel;
  const activeBrandId =
    macroFormula === 'STANDARD' ? usedStandardBrandId : usedPromoBrandId;

  const activeTable = macroFormula && selectedFormula ? activeTablesMap[selectedFormula] : undefined;
  const allRows: TableRowMap[] = activeTable?.rows ?? [];
  const headers: string[] = activeTable?.headers ?? [];

  const tierColIdx = useMemo(() => findColumnIndex(headers, /anzianit/i, 1), [headers]);
  const durationColIdx = useMemo(() => findColumnIndex(headers, /durata/i, 2), [headers]);
  const packageColIdx = useMemo(() => findColumnIndex(headers, /pacchetto|servizi/i, 9), [headers]);

  const tierRowEntries = useMemo(() => {
    const entries: Array<{ row: TableRowMap; originalIdx: number }> = [];
    allRows.forEach((r, originalIdx) => {
      const val = (r[String(tierColIdx)] || '').toUpperCase().trim();
      if (val === effectiveTier) {
        entries.push({ row: r, originalIdx });
      }
    });
    return entries;
  }, [allRows, tierColIdx, effectiveTier]);

  const tierRows = useMemo(() => tierRowEntries.map((e) => e.row), [tierRowEntries]);

  const durationOptions = useMemo(() => {
    const subset = tierRows.filter(
      (r) => !filterPackage || (r[String(packageColIdx)] || '').trim() === filterPackage
    );
    return Array.from(
      new Set(subset.map((r) => (r[String(durationColIdx)] || '').trim()).filter(Boolean))
    ).sort((a, b) => parseMonthSortValue(a) - parseMonthSortValue(b));
  }, [tierRows, filterPackage, packageColIdx, durationColIdx]);

  const packageOptions = useMemo(() => {
    const subset = tierRows.filter(
      (r) => !filterDuration || (r[String(durationColIdx)] || '').trim() === filterDuration
    );
    return Array.from(
      new Set(subset.map((r) => (r[String(packageColIdx)] || '').trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b, 'it'));
  }, [tierRows, filterDuration, durationColIdx, packageColIdx]);

  const filteredRowEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tierRowEntries.filter(({ row: r }) => {
      if (filterDuration && (r[String(durationColIdx)] || '').trim() !== filterDuration) {
        return false;
      }
      if (
        macroFormula === 'PROMO' &&
        filterPackage &&
        (r[String(packageColIdx)] || '').trim() !== filterPackage
      ) {
        return false;
      }
      if (q) {
        return Object.values(r).some((val) => val.toLowerCase().includes(q));
      }
      return true;
    });
  }, [
    tierRowEntries,
    filterDuration,
    filterPackage,
    macroFormula,
    durationColIdx,
    packageColIdx,
    searchQuery,
  ]);

  const filteredRows = useMemo(
    () => filteredRowEntries.map((entry) => entry.row),
    [filteredRowEntries]
  );

  const handleConfirmDeleteRow = async () => {
    if (!confirmDeleteEntry || !selectedFormula || !onDeleteRow || !canDeleteRows) return;
    setDeletingRow(true);
    setDeleteRowError(null);
    try {
      await onDeleteRow(activeBrandId, selectedFormula, confirmDeleteEntry.originalIdx);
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

  const hasAnyFilter = Boolean(filterDuration || filterPackage || searchQuery.trim());
  // Strict duration gate: never render any solutions before Durata is selected
  const shouldRenderTable = Boolean(
    macroFormula && selectedFormula && activeTable && allRows.length > 0 && filterDuration
  );

  const selectedRow =
    shouldRenderTable && selectedRowIdx !== null && filteredRows[selectedRowIdx]
      ? filteredRows[selectedRowIdx]
      : null;

  const selectedRowTarget = useMemo(() => {
    if (!selectedRow) return null;
    return resolveFinanziariaForRow(selectedRow, headers, settings);
  }, [selectedRow, headers, settings]);

  const hasBuybackPactAlert = useMemo(() => {
    if (!shouldRenderTable) return false;
    if (selectedRow) return rowRequiresBuybackPact(headers, selectedRow);
    return filteredRows.some((r) => rowRequiresBuybackPact(headers, r));
  }, [shouldRenderTable, selectedRow, filteredRows, headers]);

  const activeVoucherInfo = useMemo(() => {
    if (!shouldRenderTable || macroFormula !== 'PROMO') return null;
    const refRow = selectedRow ?? (filteredRows.length === 1 ? filteredRows[0] : null);
    if (!refRow) return null;
    return getVoucherForRow(headers, refRow);
  }, [shouldRenderTable, macroFormula, selectedRow, filteredRows, headers]);

  const handleResetFilters = () => {
    setFilterDuration('');
    setFilterPackage('');
    setSearchQuery('');
    setSelectedRowIdx(null);
  };

  const handleResetVehicleLookup = () => {
    onPlateChange('');
    onRegistrationDateChange('');
  };

  const handlePrintVehicleType = async () => {
    if (generatingPdf) return;
    setGeneratingPdf(true);
    try {
      await downloadUsedVehicleTypePdf({
        dealershipName,
        tier: effectiveTier,
        tierRuleShort: tierMeta.ruleShort,
        tierRuleLong: tierMeta.ruleLong,
        plate,
        registrationDateFormatted: classification?.registrationDateFormatted || 'Non indicata',
        referenceDateFormatted: classification?.referenceDateFormatted || todayFormatted,
        ageLabel: classification?.ageLabel || tierMeta.ruleShort,
        periodLabel: activePeriodLabel,
        printDate: todayFormatted,
      });
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handlePrintTariff = async (row: TableRowMap) => {
    if (generatingPdf || !selectedFormula) return;
    setGeneratingPdf(true);
    try {
      const target = resolveFinanziariaForRow(row, headers, settings);
      const voucher = getVoucherForRow(headers, row);
      const needsBuyback = rowRequiresBuybackPact(headers, row);

      await downloadTariffPdf({
        dealershipName,
        departmentLabel: `Veicoli d'Occasione | Fascia ${effectiveTier}`,
        headline: plate ? `USATO ${effectiveTier} - Targa ${plate}` : `USATO ${effectiveTier}`,
        subheadline: `${
          macroFormula === 'PROMO'
            ? promoFormulaTitle
            : 'Formula Standard (Prezzo Contanti)'
        } | ${FORMULA_META[selectedFormula].label}`,
        extraMeta: classification
          ? `Immatricolazione: ${classification.registrationDateFormatted} | Anzianita': ${classification.ageLabel}`
          : undefined,
        periodLabel: activePeriodLabel,
        printDate: todayFormatted,
        contractBadge: FORMULA_META[selectedFormula].contractBadge,
        providerKey: target.provider,
        providerLabel: target.label,
        voucher,
        requiresBuybackPact: needsBuyback,
        fields: headers.map((h, i) => ({
          label: h,
          value: row[String(i)] || '-',
        })),
        fileNameBase: `Tariffa_Usato_${effectiveTier}${plate ? `_${plate}` : ''}_${FORMULA_META[selectedFormula].shortLabel}`,
      });
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleCopyRow = async (row: TableRowMap, idx: number) => {
    if (!selectedFormula) return;
    const vehicleHeader = [
      dealershipName || '',
      `USATO ${effectiveTier}`,
      plate ? `Targa: ${plate}` : '',
      classification ? `Imm.: ${classification.registrationDateFormatted}` : '',
      macroFormula === 'PROMO' ? promoFormulaTitle : 'Formula Standard',
      FORMULA_META[selectedFormula].label,
    ]
      .filter(Boolean)
      .join(' · ');

    const summary = [
      vehicleHeader,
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

  const tierMeta = USED_TIER_META[effectiveTier];
  const todayFormatted = useMemo(() => {
    const now = new Date();
    return `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(
      2,
      '0'
    )}/${now.getFullYear()}`;
  }, []);

  return (
    <div className="space-y-4">
      <div className="space-y-4">
        {/* Vehicle Plate & Registration Date Auto-Classifier Card — Compact */}
        <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_3px_rgba(11,31,66,0.06)] p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
            <div>
              <h2 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                Identificazione Veicolo d&apos;Occasione
              </h2>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Inserisci targa e data di immatricolazione: calcolo anzianità al {todayFormatted} con blocco automatico sulla fascia corretta.
              </p>
            </div>
            {(plate || registrationDate) && (
              <button
                type="button"
                onClick={handleResetVehicleLookup}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B00014] hover:underline cursor-pointer whitespace-nowrap self-start sm:self-auto"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Nuova ricerca
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-3 items-end">
            <div className="md:col-span-3">
                <label
                  htmlFor="used-plate-input"
                  className="block text-[11px] font-semibold text-[#0B1F42] mb-1"
                >
                  Targa Veicolo <span className="text-[#B00014]">*</span>
                </label>
                <div className="relative">
                  <Car className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="used-plate-input"
                    type="text"
                    value={plate}
                    onChange={(e) => onPlateChange(formatItalianPlate(e.target.value))}
                    placeholder="Es. GA 482 KL"
                    maxLength={12}
                    className={`w-full pl-8 pr-2.5 py-1.5 text-xs font-mono font-bold uppercase tracking-wider bg-white border rounded-lg text-[#0B1F42] placeholder:text-slate-400 placeholder:font-normal placeholder:tracking-normal focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/15 focus:border-[#0B1F42] ${
                      isPlateValid ? 'border-emerald-500/70' : 'border-slate-300'
                    }`}
                  />
                </div>
              </div>

              <div className="md:col-span-4">
                <label
                  htmlFor="used-reg-date-input"
                  className="block text-[11px] font-semibold text-[#0B1F42] mb-1"
                >
                  Data di Immatricolazione <span className="text-[#B00014]">*</span>
                </label>
                <div className="relative">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="used-reg-date-input"
                    type="date"
                    value={registrationDate}
                    onChange={(e) => onRegistrationDateChange(e.target.value)}
                    className={`w-full pl-8 pr-2.5 py-1.5 text-xs font-medium bg-white border rounded-lg text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/15 focus:border-[#0B1F42] ${
                      classification ? 'border-emerald-500/70' : 'border-slate-300'
                    }`}
                  />
                </div>
              </div>

              <div className="md:col-span-5">
                {isVehicleIdentified && classification ? (
                  <div className="rounded-xl border-2 border-slate-400 bg-slate-100 px-4 py-2.5 flex items-center gap-3.5">
                    <UsedTierLogo tier={classification.tier} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="font-display font-extrabold text-sm text-[#0B1F42] inline-flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 text-[#B00014]" />
                          Fascia vincolata: {classification.tier}
                        </span>
                        <span className="font-mono text-xs font-bold px-2 py-0.5 bg-white border border-slate-300 rounded text-[#0B1F42]">
                          {plate}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-700 mt-0.5 leading-snug">
                        Età calcolata: <strong>{classification.ageLabel}</strong> (imm.{' '}
                        {classification.registrationDateFormatted} · calcolo al{' '}
                        {classification.referenceDateFormatted})
                      </p>
                    </div>
                  </div>
                ) : classification && !isPlateValid ? (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 leading-snug flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-bold">Fascia rilevata: {classification.tier}.</span>{' '}
                      Inserisci ora la <strong>targa completa</strong> del veicolo per sbloccare il
                      programma finanziamenti.
                    </div>
                  </div>
                ) : isPlateValid && !classification ? (
                  <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 leading-snug flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      Targa <strong className="font-mono">{plate}</strong> inserita. Inserisci ora
                      la <strong>data di immatricolazione</strong> per calcolare la fascia e
                      sbloccare il programma.
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-300 bg-[#F8FAFC] px-4 py-3 text-xs text-slate-600 leading-snug flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
                    <div>
                      Inserisci <strong>targa</strong> e <strong>data di immatricolazione</strong>{' '}
                      per sbloccare il listino nella fascia corretta:{' '}
                      <strong className="text-[#0B1F42]">EVOLUTION</strong> (≤ 4 anni),{' '}
                      <strong className="text-[#0B1F42]">SMART</strong> (&gt; 4 e ≤ 5 anni) o{' '}
                      <strong className="text-[#0B1F42]">VINTAGE</strong> (&gt; 5 anni).
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

        {/* Full Program Gate: blocked until BOTH plate AND registration date are entered */}
        {!isVehicleIdentified ? (
          <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_3px_rgba(11,31,66,0.06)] px-6 py-12 sm:py-16 text-center">
            <div className="w-12 h-12 rounded-2xl bg-[#0B1F42] text-white flex items-center justify-center mx-auto shadow-xs">
              <Lock className="w-5 h-5" />
            </div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-[#0B1F42] mt-4">
              Programma Veicoli d&apos;Occasione bloccato
            </h2>
            <p className="text-sm text-slate-600 mt-1.5 max-w-lg mx-auto leading-relaxed">
              Per accedere alle formule commerciali, ai tassi e alle tariffe finanziarie è
              obbligatorio compilare sia la <strong>targa del veicolo</strong> sia la{' '}
              <strong>data di immatricolazione</strong> nel pannello sopra.
            </p>

            <div className="mt-6 inline-flex flex-col sm:flex-row items-center gap-3 sm:gap-6 px-5 py-3 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs font-semibold">
              <div
                className={`flex items-center gap-2 ${
                  isPlateValid ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {isPlateValid ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-[#B00014] shrink-0" />
                )}
                <span>Targa veicolo {isPlateValid ? `(${plate})` : 'mancante'}</span>
              </div>
              <span className="hidden sm:inline text-slate-300" aria-hidden="true">
                |
              </span>
              <div
                className={`flex items-center gap-2 ${
                  classification ? 'text-emerald-700' : 'text-slate-500'
                }`}
              >
                {classification ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-[#B00014] shrink-0" />
                )}
                <span>
                  Data di immatricolazione{' '}
                  {classification ? `(${classification.tier})` : 'mancante'}
                </span>
              </div>
            </div>

            {isManagerAuthenticated && (
              <div className="mt-6">
                <button
                  type="button"
                  onClick={() => onOpenAdminImport(activeBrandId)}
                  className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Area F&amp;I · Aggiorna Excel Usato
                </button>
              </div>
            )}
          </div>
        ) : (
        /* Main Used Financing Console Card — Compact */
        <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_3px_rgba(11,31,66,0.06)] p-4 sm:p-5">
          {/* Executive Tier Header */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-slate-200/90">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <UsedTierLogo tier={effectiveTier} size="sm" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-lg sm:text-xl font-extrabold text-[#0B1F42] tracking-tight leading-tight">
                    Listini Usato · {tierMeta.label}
                  </h1>
                  {plate && (
                    <span className="font-mono text-xs font-bold px-2 py-0.5 bg-slate-100 border border-slate-300 rounded text-[#0B1F42]">
                      {plate}
                    </span>
                  )}
                  {isTierLocked && (
                    <span className="inline-flex items-center gap-1 text-[10.5px] font-bold text-[#0B1F42] bg-slate-200/85 border border-slate-400 px-2 py-0.5 rounded">
                      <Lock className="w-3 h-3 text-[#B00014]" />
                      Fascia obbligatoria
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
                  {dealershipName && (
                    <>
                      <span className="font-bold text-[#0B1F42]">{dealershipName}</span>
                      <span aria-hidden="true">·</span>
                    </>
                  )}
                  <span className="font-semibold text-slate-700">{tierMeta.ruleLong}</span>
                  <span aria-hidden="true">·</span>
                  <span>Periodo: {activePeriodLabel}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={generatingPdf}
                onClick={() => void handlePrintVehicleType()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B1F42] hover:bg-[#132E5E] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-3.5 h-3.5" />
                {generatingPdf ? 'Creazione PDF...' : 'Stampa tipo veicolo (PDF)'}
              </button>
              {isManagerAuthenticated && (
                <button
                  type="button"
                  onClick={() => onOpenAdminImport(activeBrandId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Aggiorna Excel Usato
                </button>
              )}
            </div>
          </div>

          {/* Step 1: Macro Formula Selector — Compact Cards */}
          <div className="pt-3.5">
            <h2 className="font-display text-[11px] font-bold uppercase tracking-wider text-[#0B1F42] mb-2">
              1. Seleziona la Formula Commerciale
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMacroFormula('PROMO');
                  if (!selectedFormula) setSelectedFormula('L');
                }}
                className={`text-left px-3 py-2.5 rounded-lg border transition-all duration-200 cursor-pointer flex items-center gap-3 ${
                  macroFormula === 'PROMO'
                    ? 'bg-slate-200/85 border-slate-400 ring-1 ring-slate-400/60 text-[#0B1F42] shadow-xs'
                    : macroFormula === 'STANDARD'
                      ? 'bg-white border-slate-200/80 text-slate-700 opacity-40 blur-[1.2px] saturate-50 hover:opacity-90 hover:blur-0 hover:saturate-100'
                      : 'bg-white border-slate-200/90 text-slate-900 hover:border-slate-400 hover:bg-slate-50/70'
                }`}
              >
                <UsedMacroLogo macro="PROMO" selected={macroFormula === 'PROMO'} compact />
                <div className="min-w-0">
                  <div className="font-display font-extrabold text-xs text-[#0B1F42] leading-tight">
                    {promoFormulaTitle}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-tight line-clamp-1">
                    Campagne promo con pacchetti Platinum, Gold, Silver, Bronze e Basic
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMacroFormula('STANDARD');
                  if (!selectedFormula) setSelectedFormula('L');
                }}
                className={`text-left px-3 py-2.5 rounded-lg border transition-all duration-200 cursor-pointer flex items-center gap-3 ${
                  macroFormula === 'STANDARD'
                    ? 'bg-slate-200/85 border-slate-400 ring-1 ring-slate-400/60 text-[#0B1F42] shadow-xs'
                    : macroFormula === 'PROMO'
                      ? 'bg-white border-slate-200/80 text-slate-700 opacity-40 blur-[1.2px] saturate-50 hover:opacity-90 hover:blur-0 hover:saturate-100'
                      : 'bg-white border-slate-200/90 text-slate-900 hover:border-slate-400 hover:bg-slate-50/70'
                }`}
              >
                <UsedMacroLogo macro="STANDARD" selected={macroFormula === 'STANDARD'} compact />
                <div className="min-w-0">
                  <div className="font-display font-extrabold text-xs text-[#0B1F42] leading-tight">
                    Formula Standard (Prezzo Contanti)
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-tight line-clamp-1">
                    Soluzioni finanziarie classiche su prezzo contanti senza vincolo promo
                  </p>
                </div>
              </button>
            </div>
          </div>

          {/* Step 2: 4 Financing Formula Cards — Compact Single Row */}
          <div
            className={`pt-3.5 transition-opacity duration-150 ${
              macroFormula ? 'opacity-100' : 'opacity-45 pointer-events-none select-none'
            }`}
          >
            <h2 className="font-display text-[11px] font-bold uppercase tracking-wider text-[#0B1F42] mb-2">
              2. Seleziona la Tipologia di Finanziamento
            </h2>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              {FORMULA_ORDER.map((code) => {
                const meta = FORMULA_META[code];
                const isSelected = Boolean(macroFormula) && selectedFormula === code;

                return (
                  <button
                    key={code}
                    type="button"
                    disabled={!macroFormula}
                    onClick={() => setSelectedFormula(code)}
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

          {/* Step 3: Cascading Filters — Compact Bar */}
          <div
            className={`mt-3.5 p-3.5 rounded-xl border border-slate-200/90 bg-[#F8FAFC] transition-opacity duration-150 ${
              macroFormula && selectedFormula
                ? 'opacity-100'
                : 'opacity-45 pointer-events-none select-none'
            }`}
          >
            <div
              className={`grid grid-cols-1 gap-2.5 ${
                macroFormula === 'PROMO' ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
              }`}
            >
              <div>
                <label className="flex items-center justify-between text-[11px] font-semibold text-[#0B1F42] mb-1">
                  <span>Fascia Anzianità Veicolo</span>
                  {isTierLocked && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#B00014]">
                      <Lock className="w-3 h-3" />
                      Non modificabile
                    </span>
                  )}
                </label>
                {isTierLocked ? (
                  <div
                    className="w-full px-2.5 py-1.5 text-xs font-bold bg-slate-200/85 border border-slate-400 rounded-lg text-[#0B1F42] flex items-center justify-between gap-2 select-none cursor-not-allowed"
                    title="Fascia vincolata dalla data di immatricolazione. Clicca Nuova ricerca per inserire un altro veicolo."
                  >
                    <span className="truncate">
                      {tierMeta.label} ({tierMeta.ruleShort})
                    </span>
                    <Lock className="w-3.5 h-3.5 text-slate-600 shrink-0" />
                  </div>
                ) : (
                  <select
                    value={effectiveTier}
                    onChange={(e) => onSelectTier(e.target.value as UsedAgeTier)}
                    className="w-full px-2.5 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-[#0B1F42] focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/15 focus:border-[#0B1F42]"
                  >
                    {USED_TIER_ORDER.map((tier) => (
                      <option key={tier} value={tier}>
                        {USED_TIER_META[tier].label} ({USED_TIER_META[tier].ruleShort})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#0B1F42] mb-1">Durata</label>
                <select
                  value={filterDuration}
                  onChange={(e) => setFilterDuration(e.target.value)}
                  disabled={!macroFormula || !selectedFormula}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/15 focus:border-[#0B1F42]"
                >
                  <option value="">-- Seleziona durata --</option>
                  {durationOptions.map((opt) => (
                    <option key={opt} value={opt}>
                      {formatDurationOption(opt)}
                    </option>
                  ))}
                </select>
              </div>

              {macroFormula === 'PROMO' && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#0B1F42] mb-1">
                    Pacchetto Servizi
                  </label>
                  <select
                    value={filterPackage}
                    onChange={(e) => setFilterPackage(e.target.value)}
                    disabled={!selectedFormula}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/15 focus:border-[#0B1F42]"
                  >
                    <option value="">Tutti i pacchetti</option>
                    {packageOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {formatExecutiveText(opt)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {macroFormula && selectedFormula && allRows.length > 0 && (
              <div className="mt-4 pt-3.5 border-t border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cerca finanziaria, tariffa, tasso, pacchetto..."
                    className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#0B1F42]"
                  />
                </div>

                <div className="flex items-center gap-4">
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

          {/* Mandatory Buyback Alert (FREE-VALUE) & Promo Fuel Voucher Callout */}
          {(hasBuybackPactAlert || activeVoucherInfo) && (
            <div className="mt-5 space-y-3">
              {hasBuybackPactAlert && (
                <div className="rounded-xl border-2 border-[#B00014] bg-red-50 px-4 py-3.5 flex items-center gap-3 text-[#9B0012]">
                  <AlertTriangle className="w-5 h-5 shrink-0 text-[#B00014]" />
                  <div className="font-display font-extrabold text-xs sm:text-sm tracking-wide uppercase">
                    PATTO DI RIACQUISTO CONCESSIONARIA OBBLIGATORIO
                  </div>
                </div>
              )}

              {activeVoucherInfo && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-amber-950">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0">
                      <Fuel className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-800">
                        <Award className="w-3.5 h-3.5" />
                        Premio Venditore · {activeVoucherInfo.label}
                      </div>
                      <div className="font-display font-extrabold text-sm sm:text-base tabular-nums">
                        € {activeVoucherInfo.amount} in buoni benzina
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Results Table Section */}
          <div className="mt-6">
            {loadingTables && macroFormula && selectedFormula ? (
              <div className="space-y-2.5 py-4">
                {[0, 1, 2, 3].map((idx) => (
                  <div key={idx} className="h-11 bg-slate-100 rounded-lg animate-pulse" />
                ))}
              </div>
            ) : !macroFormula ? (
              <div className="py-12 text-center border border-dashed border-slate-300 rounded-xl bg-[#F8FAFC]">
                <p className="text-sm font-semibold text-[#0B1F42]">
                  Seleziona {promoFormulaTitle} o Formula Standard per procedere.
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Scegli poi la tipologia di finanziamento e la durata per visualizzare le tariffe.
                </p>
              </div>
            ) : !selectedFormula ? (
              <div className="py-12 text-center border border-dashed border-slate-300 rounded-xl bg-[#F8FAFC]">
                <p className="text-sm font-semibold text-[#0B1F42]">
                  Seleziona una tipologia di finanziamento in alto per attivare la scelta durata.
                </p>
              </div>
            ) : allRows.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-slate-300 rounded-xl bg-[#F8FAFC]">
                <FileSpreadsheet className="w-8 h-8 text-slate-400 mx-auto mb-2.5" />
                <p className="text-sm font-semibold text-[#0B1F42]">
                  Nessun dato caricato per questa combinazione Usato.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenAdminImport(activeBrandId)}
                  className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Area F&amp;I · Importa Excel Usato
                </button>
              </div>
            ) : !filterDuration ? (
              <div className="py-10 text-center border border-dashed border-slate-300 rounded-xl bg-[#F8FAFC]">
                <p className="text-sm font-semibold text-[#0B1F42]">
                  Seleziona la durata per visualizzare le tariffe {effectiveTier} ·{' '}
                  {FORMULA_META[selectedFormula].label}.
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {durationOptions.length > 0
                    ? 'Le soluzioni vengono mostrate solo dopo aver scelto la durata dal menu sopra.'
                    : `Nessuna durata disponibile per la fascia ${effectiveTier} con ${FORMULA_META[selectedFormula].label}. Prova un'altra tipologia di finanziamento.`}
                </p>
              </div>
            ) : filteredRows.length === 0 ? (
              <div className="py-10 text-center border border-dashed border-slate-300 rounded-xl bg-[#F8FAFC]">
                <p className="text-sm font-semibold text-[#0B1F42]">
                  Nessuna soluzione disponibile per la fascia {effectiveTier} con{' '}
                  {FORMULA_META[selectedFormula].label}
                  {filterDuration ? ` (${formatDurationOption(filterDuration)})` : ''}.
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Prova a cambiare tipologia di finanziamento (es. Lineare) oppure azzera i filtri.
                </p>
                {hasAnyFilter && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="mt-3 inline-flex items-center gap-1.5 px-4 py-2 bg-[#0B1F42] text-white text-xs font-semibold rounded-lg hover:bg-[#132E5E] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Ripristina filtri
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {/* Contextual Selected Solution Launch Bar */}
                {selectedRow && selectedRowTarget && (
                  <div className="rounded-xl border-2 border-slate-400 bg-slate-100 p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-4 shadow-xs">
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
                            Usato {effectiveTier}
                          </span>
                          {plate && (
                            <>
                              <span className="text-slate-400" aria-hidden="true">·</span>
                              <span className="font-mono font-bold text-[#0B1F42]">{plate}</span>
                            </>
                          )}
                          <span className="text-slate-400" aria-hidden="true">·</span>
                          <span className="font-medium text-slate-700">
                            {FORMULA_META[selectedFormula].label}
                          </span>
                          {selectedRow[String(durationColIdx)] && (
                            <>
                              <span className="text-slate-400" aria-hidden="true">·</span>
                              <span className="tabular-nums font-semibold text-slate-800">
                                {formatDurationOption(selectedRow[String(durationColIdx)])}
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

                      {selectedRowTarget.hasInsideaPackage &&
                        selectedRowTarget.provider !== 'insidea' && (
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
                    {effectiveTier}
                    {' · '}
                    {macroFormula === 'PROMO' ? 'Promo Palmucci' : 'Standard'}
                    {' · '}
                    {FORMULA_META[selectedFormula].label}
                  </span>
                  <span className="text-slate-500">
                    Clicca su <strong>Seleziona</strong> per configurare o su{' '}
                    <strong>Stampa tariffa</strong> per stampare con il premio venditore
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
                        <th className="py-2 px-2 font-display font-semibold text-[10px] tracking-[0.03em] text-right whitespace-nowrap">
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
                                  mode="used"
                                  isRowSelected={isRowSelected}
                                  finanziariaValue={findColumnValue(headers, row, /finanziaria|banca|istituto/i)}
                                />
                              </td>
                            ))}

                            <td
                              className="py-1.5 px-2 text-right whitespace-nowrap align-middle"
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
                                    title="Elimina riga dal listino Usato (solo titolare utenza)"
                                    aria-label="Elimina riga dal listino Usato"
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
        )}
      </div>

      {/* Owner-Only Row Delete Confirmation Modal */}
      {confirmDeleteEntry && canDeleteRows && selectedFormula && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-[#B00014] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4" />
                <h3 className="font-display font-bold text-sm">
                  Elimina Riga Listino Usato (Solo Proprietario)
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
                Confermi la rimozione definitiva di questa riga dal listino{' '}
                <strong>
                  Usato {effectiveTier} · {macroFormula === 'PROMO' ? promoFormulaTitle : 'Standard'} ·{' '}
                  {FORMULA_META[selectedFormula].label}
                </strong>
                ?
              </p>
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-700 space-y-1">
                <div className="font-bold text-[#0B1F42]">
                  {effectiveTier}
                  {confirmDeleteEntry.row[String(durationColIdx)]
                    ? ` · ${formatDurationOption(confirmDeleteEntry.row[String(durationColIdx)])}`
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
