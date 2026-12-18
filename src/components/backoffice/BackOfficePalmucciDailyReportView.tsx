import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  Loader2,
  Printer,
  RotateCcw,
  Save,
  X,
} from 'lucide-react';
import {
  canEditBackOfficeDailyReportConfig,
  createEmptySalesCatalog,
  saveBackOfficeDailyReportMonthConfig,
  subscribeBackOfficeSalesCatalog,
} from '../../services/backOfficeSalesService';
import {
  computePalmucciDailyReport,
  createDefaultMonthConfig,
  downloadPalmucciDailyReportPdf,
  exportPalmucciDailyReportToExcel,
  generatePalmucciDailyReportPdfArtifact,
  getLocalTodayIso,
  type PalmucciDailyDepartment,
  type PalmucciDailyReportData,
  type PalmucciDailySalesSubtotal,
} from '../../services/palmucciDailyReportService';
import type {
  BackOfficeDailyReportBrandManualEntry,
  BackOfficeDailyReportMonthConfig,
  BackOfficeDailyReportWorkWeekMode,
  BackOfficeSaleDoc,
  BackOfficeSalesCatalogDoc,
  UserProfileDoc,
} from '../../types';
import { PdfDocumentViewerModal } from '../PdfDocumentViewerModal';

interface BackOfficePalmucciDailyReportViewProps {
  sales: BackOfficeSaleDoc[];
  loadingSales: boolean;
  userProfile: UserProfileDoc;
}

function formatEuro(val: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(val) ? val : 0);
}

function formatSignedEuro(val: number): string {
  const safe = Number.isFinite(val) ? val : 0;
  const prefix = safe > 0 ? '+' : '';
  return `${prefix}${formatEuro(safe)}`;
}

function formatSignedInt(val: number): string {
  if (val > 0) return `+${val}`;
  return String(val);
}

function formatSignedPct(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '—';
  const prefix = val > 0 ? '+' : '';
  return `${prefix}${val.toFixed(1).replace('.', ',')}%`;
}

interface BrandDraftRow {
  brand: string;
  department: PalmucciDailyDepartment;
  deltaPrevYear: string;
  monthSalesPrevYear: string;
  prevMonthClosingPrevYear: string;
  prevMonthClosingCurrentYearManual: string;
  autoCurrentYearClosing: number;
}

export const BackOfficePalmucciDailyReportView: React.FC<BackOfficePalmucciDailyReportViewProps> = ({
  sales,
  loadingSales,
  userProfile,
}) => {
  const todayIso = useMemo(() => getLocalTodayIso(), []);
  const [refDate, setRefDate] = useState<string>(todayIso);
  const [catalog, setCatalog] = useState<BackOfficeSalesCatalogDoc>(() =>
    createEmptySalesCatalog('PALMUCCI SPA')
  );
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  // Manual Editor Modal State
  const [editorOpen, setEditorOpen] = useState(false);
  const [draftWorkWeekMode, setDraftWorkWeekMode] =
    useState<BackOfficeDailyReportWorkWeekMode>('MON_SAT');
  const [draftOverrideTotalDays, setDraftOverrideTotalDays] = useState<string>('');
  const [draftOverrideCurrentDays, setDraftOverrideCurrentDays] = useState<string>('');
  const [draftBrandRows, setDraftBrandRows] = useState<BrandDraftRow[]>([]);
  const [savingConfig, setSavingConfig] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);

  // PDF Preview Modal State (StrictMode-safe URL lifecycle via ref + direct Uint8Array bytes)
  const [pdfPreview, setPdfPreview] = useState<{
    pdfBytes: Uint8Array;
    blobUrl: string;
    fileName: string;
  } | null>(null);
  const activePdfBlobUrlRef = useRef<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const canEdit = useMemo(
    () => canEditBackOfficeDailyReportConfig(userProfile, 'PALMUCCI SPA'),
    [userProfile]
  );

  useEffect(() => {
    setLoadingCatalog(true);
    setCatalogError(null);
    const unsub = subscribeBackOfficeSalesCatalog(
      'PALMUCCI SPA',
      (docData) => {
        setCatalog(docData);
        setLoadingCatalog(false);
      },
      (err) => {
        setCatalogError(err.message || 'Errore nel caricamento dei parametri salvati.');
        setLoadingCatalog(false);
      }
    );
    return () => unsub();
  }, []);

  // Revoke active blob URL only on unmount (avoids React 19 StrictMode premature revocation)
  useEffect(() => {
    return () => {
      if (activePdfBlobUrlRef.current) {
        URL.revokeObjectURL(activePdfBlobUrlRef.current);
        activePdfBlobUrlRef.current = null;
      }
    };
  }, []);

  const refMonth = refDate.slice(0, 7);

  const activeMonthConfig = useMemo<BackOfficeDailyReportMonthConfig>(() => {
    const found = (catalog.dailyReportConfigs || []).find((c) => c.month === refMonth);
    return found || createDefaultMonthConfig(refMonth);
  }, [catalog.dailyReportConfigs, refMonth]);

  const report: PalmucciDailyReportData = useMemo(
    () => computePalmucciDailyReport(sales, refDate, activeMonthConfig),
    [sales, refDate, activeMonthConfig]
  );

  const operatorName = userProfile.displayName || userProfile.email;

  const openEditor = () => {
    setSaveError(null);
    setSaveSuccess(null);
    setDraftWorkWeekMode(activeMonthConfig.workWeekMode || 'MON_SAT');
    setDraftOverrideTotalDays(
      activeMonthConfig.overrideTotalWorkingDays !== null &&
        activeMonthConfig.overrideTotalWorkingDays !== undefined
        ? String(activeMonthConfig.overrideTotalWorkingDays)
        : ''
    );
    setDraftOverrideCurrentDays(
      activeMonthConfig.overrideCurrentWorkingDays !== null &&
        activeMonthConfig.overrideCurrentWorkingDays !== undefined
        ? String(activeMonthConfig.overrideCurrentWorkingDays)
        : ''
    );

    const rows: BrandDraftRow[] = report.allBrandSalesRows.map((sRow, idx) => {
      const dRow = report.allBrandDeltaRows[idx];
      return {
        brand: sRow.brand,
        department: sRow.department,
        deltaPrevYear: dRow && dRow.deltaPrevYear !== 0 ? String(dRow.deltaPrevYear) : '',
        monthSalesPrevYear: sRow.prevYearMonthTotal !== 0 ? String(sRow.prevYearMonthTotal) : '',
        prevMonthClosingPrevYear:
          sRow.prevMonthClosingPrevYear !== 0 ? String(sRow.prevMonthClosingPrevYear) : '',
        prevMonthClosingCurrentYearManual:
          sRow.prevMonthClosingCurrentYearManual !== null &&
          sRow.prevMonthClosingCurrentYearManual !== undefined
            ? String(sRow.prevMonthClosingCurrentYearManual)
            : '',
        autoCurrentYearClosing: sRow.prevMonthClosingCurrentYearAuto,
      };
    });
    setDraftBrandRows(rows);
    setEditorOpen(true);
  };

  const handleQuickWorkWeekToggle = async (mode: BackOfficeDailyReportWorkWeekMode) => {
    if (!canEdit || mode === activeMonthConfig.workWeekMode) return;
    setSaveError(null);
    try {
      await saveBackOfficeDailyReportMonthConfig(
        'PALMUCCI SPA',
        catalog,
        {
          ...activeMonthConfig,
          month: refMonth,
          workWeekMode: mode,
        },
        userProfile
      );
    } catch (err) {
      setCatalogError(
        err instanceof Error ? err.message : 'Errore durante l’aggiornamento del calendario.'
      );
    }
  };

  const handleSaveManualConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || savingConfig) return;
    setSavingConfig(true);
    setSaveError(null);

    try {
      const parseNum = (raw: string): number => {
        const cleaned = raw.trim().replace(',', '.');
        if (!cleaned) return 0;
        const n = Number(cleaned);
        return Number.isFinite(n) ? n : 0;
      };
      const parseOptInt = (raw: string): number | null => {
        const cleaned = raw.trim();
        if (!cleaned) return null;
        const n = parseInt(cleaned, 10);
        return Number.isFinite(n) ? n : null;
      };

      const brandEntries: BackOfficeDailyReportBrandManualEntry[] = [];
      for (const row of draftBrandRows) {
        const deltaPrevYear = Math.round(parseNum(row.deltaPrevYear) * 100) / 100;
        const monthSalesPrevYear = Math.max(0, Math.round(parseNum(row.monthSalesPrevYear)));
        const prevMonthClosingPrevYear = Math.max(
          0,
          Math.round(parseNum(row.prevMonthClosingPrevYear))
        );
        const prevMonthClosingCurrentYearManual = parseOptInt(
          row.prevMonthClosingCurrentYearManual
        );

        const hasAnyValue =
          deltaPrevYear !== 0 ||
          monthSalesPrevYear !== 0 ||
          prevMonthClosingPrevYear !== 0 ||
          prevMonthClosingCurrentYearManual !== null;

        if (hasAnyValue) {
          brandEntries.push({
            brand: row.brand,
            deltaPrevYear,
            monthSalesPrevYear,
            prevMonthClosingPrevYear,
            prevMonthClosingCurrentYearManual,
          });
        }
      }

      const nextConfig: BackOfficeDailyReportMonthConfig = {
        month: refMonth,
        workWeekMode: draftWorkWeekMode,
        overrideTotalWorkingDays: parseOptInt(draftOverrideTotalDays),
        overrideCurrentWorkingDays: parseOptInt(draftOverrideCurrentDays),
        brandEntries,
      };

      await saveBackOfficeDailyReportMonthConfig('PALMUCCI SPA', catalog, nextConfig, userProfile);
      setSaveSuccess(`Dati di riferimento salvati per ${report.refMonthName} ${report.refYear}.`);
      setEditorOpen(false);
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : 'Impossibile salvare i dati del Report Giornaliero.'
      );
    } finally {
      setSavingConfig(false);
    }
  };

  const handleClosePdfPreview = () => {
    if (activePdfBlobUrlRef.current) {
      URL.revokeObjectURL(activePdfBlobUrlRef.current);
      activePdfBlobUrlRef.current = null;
    }
    setPdfPreview(null);
  };

  const handleOpenPdf = () => {
    setPdfError(null);
    try {
      if (activePdfBlobUrlRef.current) {
        URL.revokeObjectURL(activePdfBlobUrlRef.current);
        activePdfBlobUrlRef.current = null;
      }
      const artifact = generatePalmucciDailyReportPdfArtifact(report, operatorName);
      activePdfBlobUrlRef.current = artifact.blobUrl;
      setPdfPreview(artifact);
    } catch (err) {
      setPdfError(
        err instanceof Error
          ? `Impossibile generare il PDF: ${err.message}`
          : 'Errore imprevisto durante la generazione del PDF.'
      );
    }
  };

  const handleDownloadPdf = () => {
    setPdfError(null);
    try {
      downloadPalmucciDailyReportPdf(report, operatorName);
    } catch (err) {
      setPdfError(
        err instanceof Error
          ? `Impossibile scaricare il PDF: ${err.message}`
          : 'Errore imprevisto durante il salvataggio del PDF.'
      );
    }
  };

  const handleExportExcel = () => {
    setPdfError(null);
    exportPalmucciDailyReportToExcel(report);
  };

  const draftSummary = useMemo(() => {
    const parseNum = (raw: string) => {
      const n = Number(raw.trim().replace(',', '.'));
      return Number.isFinite(n) ? n : 0;
    };
    const reduceRows = (rows: BrandDraftRow[]) =>
      rows.reduce(
        (acc, r) => ({
          deltaPrevYear: acc.deltaPrevYear + parseNum(r.deltaPrevYear),
          monthSalesPrevYear:
            acc.monthSalesPrevYear + Math.max(0, Math.round(parseNum(r.monthSalesPrevYear))),
          prevMonthClosingPrevYear:
            acc.prevMonthClosingPrevYear +
            Math.max(0, Math.round(parseNum(r.prevMonthClosingPrevYear))),
        }),
        { deltaPrevYear: 0, monthSalesPrevYear: 0, prevMonthClosingPrevYear: 0 }
      );
    const vn = reduceRows(draftBrandRows.filter((r) => r.department === 'VN_VD'));
    const used = reduceRows(draftBrandRows.filter((r) => r.department === 'USATO'));
    return {
      vn,
      used,
      total: {
        deltaPrevYear: vn.deltaPrevYear + used.deltaPrevYear,
        monthSalesPrevYear: vn.monthSalesPrevYear + used.monthSalesPrevYear,
        prevMonthClosingPrevYear: vn.prevMonthClosingPrevYear + used.prevMonthClosingPrevYear,
      },
    };
  }, [draftBrandRows]);

  const isLoading = loadingSales || loadingCatalog;

  const renderSalesNumericCells = (
    data: PalmucciDailySalesSubtotal,
    isUsedRow: boolean,
    isBoldRow = false
  ) => (
    <>
      <td
        className={`py-2.5 px-2.5 text-right font-mono tabular-nums font-extrabold border-l border-slate-200 ${
          data.dailyTotal > 0
            ? 'text-[#0B1F42]'
            : data.dailyTotal < 0
              ? 'text-[#B00014]'
              : 'text-slate-400'
        }`}
      >
        {data.dailyTotal}
      </td>
      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-600">
        {isUsedRow ? '—' : data.dailyNuovo}
      </td>
      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-600">
        {isUsedRow ? '—' : data.dailyKm0}
      </td>
      <td
        className={`py-2.5 px-2.5 text-right font-mono tabular-nums ${
          data.dailyMediatore > 0 ? 'font-bold text-[#B00014]' : 'text-slate-400'
        }`}
      >
        {data.dailyMediatore}
      </td>

      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-extrabold text-[#0B1F42] border-l border-slate-200">
        {data.mtdTotal}
      </td>
      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-600">
        {isUsedRow ? '—' : data.mtdNuovo}
      </td>
      <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-slate-600">
        {isUsedRow ? '—' : data.mtdKm0}
      </td>
      <td
        className={`py-2.5 px-2.5 text-right font-mono tabular-nums ${
          data.mtdMediatore > 0 ? 'font-bold text-[#B00014]' : 'text-slate-400'
        }`}
      >
        {data.mtdMediatore}
      </td>

      <td
        className={`py-2.5 px-3 text-right font-mono tabular-nums border-l border-slate-200 ${
          isBoldRow ? 'font-extrabold text-[#0B1F42]' : 'font-semibold text-slate-700'
        }`}
      >
        {data.prevYearMonthTotal}
      </td>

      <td
        className={`py-2.5 px-2.5 text-right font-mono tabular-nums font-bold border-l border-slate-200 ${
          data.diffUnits < 0
            ? 'text-[#B00014]'
            : data.diffUnits > 0
              ? 'text-emerald-700'
              : 'text-slate-400'
        }`}
      >
        {formatSignedInt(data.diffUnits)}
      </td>
      <td
        className={`py-2.5 px-2.5 text-right font-mono tabular-nums font-bold ${
          data.diffPct === null
            ? 'text-slate-400'
            : data.diffPct < 0
              ? 'text-[#B00014]'
              : data.diffPct > 0
                ? 'text-emerald-700'
                : 'text-slate-500'
        }`}
      >
        {formatSignedPct(data.diffPct)}
      </td>

      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#0B1F42] border-l border-slate-200">
        {data.prevMonthClosingCurrentYear}
      </td>
      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
        {data.prevMonthClosingPrevYear}
      </td>
    </>
  );

  return (
    <div className="space-y-5">
      {/* ====================================================================
          TOP TOOLBAR: Reference Date, Calendar Mode & Exports
      ==================================================================== */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-slate-500">
              Dott. M. Palmucci S.p.A. <span aria-hidden="true">·</span> Report Giornaliero Venduto{' '}
              <span aria-hidden="true">·</span> VN/VD (Nuovo &amp; Km Zero) + Usato
            </div>
            <h2 className="font-display text-xl font-extrabold text-[#0B1F42] tracking-tight">
              Report Giornaliero Palmucci S.p.A. — {report.refDateIT}
            </h2>
            <p className="text-xs text-slate-600">
              Giorni lavorativi di <strong>{report.refMonthName} {report.refYear}</strong>,
              Conteggio Delta Spese, Vendite Giornaliere &amp; Progressive con sottototali{' '}
              <strong>VN/VD</strong> e <strong>Usato</strong> (Imperdibili, Stock Locator, Usato) e
              Dettaglio Giornaliero per modello.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Reference Date Picker */}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-300 bg-slate-50">
              <Calendar className="w-3.5 h-3.5 text-[#0B1F42] shrink-0" />
              <label
                htmlFor="palmucci-daily-report-date"
                className="text-[11px] font-bold text-slate-600 whitespace-nowrap"
              >
                Data rif.
              </label>
              <input
                id="palmucci-daily-report-date"
                type="date"
                value={refDate}
                onChange={(e) => {
                  if (e.target.value) {
                    setRefDate(e.target.value);
                    setSaveSuccess(null);
                  }
                }}
                className="bg-transparent font-mono text-xs font-bold text-[#0B1F42] focus:outline-none cursor-pointer"
              />
              {refDate !== todayIso && (
                <button
                  type="button"
                  onClick={() => setRefDate(todayIso)}
                  className="text-[11px] font-bold text-[#B00014] hover:underline cursor-pointer whitespace-nowrap"
                  title="Torna alla data di oggi"
                >
                  Oggi
                </button>
              )}
            </div>

            {/* Work Week Toggle */}
            <div
              className="inline-flex items-center p-0.5 bg-slate-100 rounded-xl border border-slate-200"
              role="group"
              aria-label="Calendario giorni lavorativi"
            >
              <button
                type="button"
                disabled={!canEdit}
                onClick={() => void handleQuickWorkWeekToggle('MON_SAT')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                  activeMonthConfig.workWeekMode === 'MON_SAT'
                    ? 'bg-white text-[#0B1F42] shadow-xs'
                    : 'text-slate-600 hover:text-[#0B1F42]'
                } ${canEdit ? 'cursor-pointer' : 'cursor-default'}`}
              >
                Lun–Sab
              </button>
              <button
                type="button"
                disabled={!canEdit}
                onClick={() => void handleQuickWorkWeekToggle('MON_FRI')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 ${
                  activeMonthConfig.workWeekMode === 'MON_FRI'
                    ? 'bg-white text-[#0B1F42] shadow-xs'
                    : 'text-slate-600 hover:text-[#0B1F42]'
                } ${canEdit ? 'cursor-pointer' : 'cursor-default'}`}
              >
                Lun–Ven
              </button>
            </div>

            {/* Manual Inputs Button */}
            {canEdit && (
              <button
                type="button"
                onClick={openEditor}
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#0B1F42] bg-white hover:bg-slate-50 text-[#0B1F42] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Dati Anno Prec. &amp; Giorni</span>
              </button>
            )}

            {/* Preview & Print PDF Button */}
            <button
              type="button"
              onClick={handleOpenPdf}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#B00014] hover:bg-red-800 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Anteprima &amp; Stampa PDF</span>
            </button>

            {/* Direct Download PDF Button */}
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#B00014] bg-white hover:bg-red-50 text-[#B00014] text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Scarica PDF</span>
            </button>

            {/* Export Excel Button */}
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-40"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Esporta Excel</span>
            </button>
          </div>
        </div>

        {(catalogError || pdfError) && (
          <div className="mt-4 bg-red-50 border border-red-200 text-[#B00014] rounded-xl px-4 py-2.5 text-xs font-medium flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{pdfError || catalogError}</span>
            </div>
            {pdfError && (
              <button
                type="button"
                onClick={() => setPdfError(null)}
                className="p-0.5 text-[#B00014] hover:text-red-900 cursor-pointer"
                aria-label="Chiudi avviso"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {saveSuccess && (
          <div className="mt-4 bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{saveSuccess}</span>
            </div>
            <button
              type="button"
              onClick={() => setSaveSuccess(null)}
              className="p-0.5 text-emerald-700 hover:text-emerald-950 cursor-pointer"
              aria-label="Chiudi conferma"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
        {/* Compact Inline Box for Working Days (Not a Standalone Section) */}
        <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center gap-x-4 gap-y-1.5 px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <span className="font-bold text-slate-500">
              Giorni lavorativi {report.refMonthName} {report.refYear}
            </span>
            <span className="text-slate-300" aria-hidden="true">
              |
            </span>
            <span className="font-mono tabular-nums text-slate-600">
              Totale:{' '}
              <strong className="text-[#0B1F42] font-extrabold">
                {report.workingDays.totalWorkingDays} gg
              </strong>
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-slate-600">
              Correnti:{' '}
              <strong className="text-emerald-700 font-extrabold">
                {report.workingDays.currentWorkingDays} gg
              </strong>
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-slate-600">
              Rimanenti:{' '}
              <strong className="text-[#B00014] font-extrabold">
                {report.workingDays.remainingWorkingDays} gg
              </strong>
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums text-[11px] font-bold text-[#0B1F42]">
              {report.workingDays.progressPct.toFixed(1).replace('.', ',')}%
            </span>
          </div>

          <div className="text-[11px] text-slate-500">
            {report.workingDays.workWeekMode === 'MON_SAT' ? 'Lun–Sab' : 'Lun–Ven'}
            {report.workingDays.isManualOverride ? ' · Rettifica manuale' : ''}
            {report.workingDays.holidaysInMonth.length > 0
              ? ` · Festività escluse: ${report.workingDays.holidaysInMonth
                  .map((h) => `${h.date.slice(8, 10)}/${h.date.slice(5, 7)}`)
                  .join(', ')}`
              : ''}
          </div>
        </div>
      </section>

      {/* ====================================================================
          SECTION 1: CONTEGGIO DELTA SPESE (VN/VD + USATO + SOTTOTOTALI)
      ==================================================================== */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-extrabold text-[#0B1F42]">
              01. Conteggio Delta Spese — {report.refMonthName} {report.prevYear} vs{' '}
              {report.refMonthName} {report.refYear}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Diviso per reparto <strong>VN/VD</strong> e <strong>Usato</strong> (Imperdibili, Stock
              Locator, Usato). Le voci con entrambi i valori a zero sono nascoste automaticamente.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-500">
            <span>
              {report.vnDeltaRows.length} brand VN/VD · {report.usedDeltaRows.length} cat. Usato
            </span>
            {canEdit && (
              <button
                type="button"
                onClick={openEditor}
                className="font-sans text-xs font-bold text-[#0B1F42] hover:text-[#B00014] underline cursor-pointer"
              >
                Inserisci Delta {report.prevYear}
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                <th className="py-3 px-5 whitespace-nowrap">Marchio / Categoria Usato</th>
                <th className="py-3 px-5 text-right whitespace-nowrap">
                  Delta Prog. {report.refMonthName} {report.prevYear} (Manuale)
                </th>
                <th className="py-3 px-5 text-right whitespace-nowrap">
                  Delta Prog. {report.refMonthName} {report.refYear} (al {report.refDateIT})
                </th>
                <th className="py-3 px-5 text-right whitespace-nowrap">
                  Scostamento vs {report.prevYear}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-500">
                    Caricamento dati Delta Spese in corso...
                  </td>
                </tr>
              ) : report.deltaRows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 px-6 text-center text-slate-500">
                    Nessun marchio VN/VD o categoria Usato con Delta Spese diverso da zero per{' '}
                    <strong>
                      {report.refMonthName} {report.refYear}
                    </strong>
                    .
                  </td>
                </tr>
              ) : (
                <>
                  {/* Reparto VN & VD */}
                  {report.vnDeltaRows.length > 0 && (
                    <>
                      <tr className="bg-slate-50/80">
                        <td
                          colSpan={4}
                          className="py-1.5 px-5 text-[11px] font-extrabold uppercase tracking-wide text-[#0B1F42]"
                        >
                          Reparto VN &amp; VD (Nuovo e Km Zero)
                        </td>
                      </tr>
                      {report.vnDeltaRows.map((row) => (
                        <tr key={`vn-${row.brand}`} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-5 font-bold text-[#0B1F42] whitespace-nowrap">
                            {row.brand}
                          </td>
                          <td
                            className={`py-2.5 px-5 text-right font-mono tabular-nums ${
                              row.deltaPrevYear < 0 ? 'text-[#B00014]' : 'text-slate-700'
                            }`}
                          >
                            {formatEuro(row.deltaPrevYear)}
                          </td>
                          <td
                            className={`py-2.5 px-5 text-right font-mono tabular-nums font-bold ${
                              row.deltaCurrentYear < 0 ? 'text-[#B00014]' : 'text-emerald-700'
                            }`}
                          >
                            {formatEuro(row.deltaCurrentYear)}
                          </td>
                          <td
                            className={`py-2.5 px-5 text-right font-mono tabular-nums font-bold ${
                              row.deltaDiff < 0
                                ? 'text-[#B00014]'
                                : row.deltaDiff > 0
                                  ? 'text-emerald-700'
                                  : 'text-slate-400'
                            }`}
                          >
                            {formatSignedEuro(row.deltaDiff)}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-[#EEF2FA] border-t border-b border-[#0B1F42]/20 font-bold text-[#0B1F42]">
                        <td className="py-2.5 px-5 whitespace-nowrap">
                          SOTTOTOTALE REPARTO VN / VD ({report.vnDeltaRows.length} brand)
                        </td>
                        <td className="py-2.5 px-5 text-right font-mono tabular-nums">
                          {formatEuro(report.vnDeltaSubtotal.deltaPrevYear)}
                        </td>
                        <td
                          className={`py-2.5 px-5 text-right font-mono tabular-nums ${
                            report.vnDeltaSubtotal.deltaCurrentYear < 0
                              ? 'text-[#B00014]'
                              : 'text-emerald-700'
                          }`}
                        >
                          {formatEuro(report.vnDeltaSubtotal.deltaCurrentYear)}
                        </td>
                        <td
                          className={`py-2.5 px-5 text-right font-mono tabular-nums ${
                            report.vnDeltaSubtotal.deltaDiff < 0
                              ? 'text-[#B00014]'
                              : report.vnDeltaSubtotal.deltaDiff > 0
                                ? 'text-emerald-700'
                                : 'text-[#0B1F42]'
                          }`}
                        >
                          {formatSignedEuro(report.vnDeltaSubtotal.deltaDiff)}
                        </td>
                      </tr>
                    </>
                  )}

                  {/* Reparto Usato */}
                  {report.usedDeltaRows.length > 0 && (
                    <>
                      <tr className="bg-amber-50/70">
                        <td
                          colSpan={4}
                          className="py-1.5 px-5 text-[11px] font-extrabold uppercase tracking-wide text-amber-900"
                        >
                          Reparto Usato (Imperdibili · Stock Locator · Usato)
                        </td>
                      </tr>
                      {report.usedDeltaRows.map((row) => (
                        <tr key={`used-${row.brand}`} className="hover:bg-amber-50/30">
                          <td className="py-2.5 px-5 font-bold text-amber-900 whitespace-nowrap">
                            {row.brand}
                          </td>
                          <td
                            className={`py-2.5 px-5 text-right font-mono tabular-nums ${
                              row.deltaPrevYear < 0 ? 'text-[#B00014]' : 'text-slate-700'
                            }`}
                          >
                            {formatEuro(row.deltaPrevYear)}
                          </td>
                          <td
                            className={`py-2.5 px-5 text-right font-mono tabular-nums font-bold ${
                              row.deltaCurrentYear < 0 ? 'text-[#B00014]' : 'text-emerald-700'
                            }`}
                          >
                            {formatEuro(row.deltaCurrentYear)}
                          </td>
                          <td
                            className={`py-2.5 px-5 text-right font-mono tabular-nums font-bold ${
                              row.deltaDiff < 0
                                ? 'text-[#B00014]'
                                : row.deltaDiff > 0
                                  ? 'text-emerald-700'
                                  : 'text-slate-400'
                            }`}
                          >
                            {formatSignedEuro(row.deltaDiff)}
                          </td>
                        </tr>
                      ))}
                      <tr className="bg-amber-50 border-t border-b border-amber-300/70 font-bold text-amber-950">
                        <td className="py-2.5 px-5 whitespace-nowrap">
                          SOTTOTOTALE USATO (Imperdibili, Stock Locator, Usato)
                        </td>
                        <td className="py-2.5 px-5 text-right font-mono tabular-nums">
                          {formatEuro(report.usedDeltaSubtotal.deltaPrevYear)}
                        </td>
                        <td
                          className={`py-2.5 px-5 text-right font-mono tabular-nums ${
                            report.usedDeltaSubtotal.deltaCurrentYear < 0
                              ? 'text-[#B00014]'
                              : 'text-emerald-700'
                          }`}
                        >
                          {formatEuro(report.usedDeltaSubtotal.deltaCurrentYear)}
                        </td>
                        <td
                          className={`py-2.5 px-5 text-right font-mono tabular-nums ${
                            report.usedDeltaSubtotal.deltaDiff < 0
                              ? 'text-[#B00014]'
                              : report.usedDeltaSubtotal.deltaDiff > 0
                                ? 'text-emerald-700'
                                : 'text-amber-950'
                          }`}
                        >
                          {formatSignedEuro(report.usedDeltaSubtotal.deltaDiff)}
                        </td>
                      </tr>
                    </>
                  )}
                </>
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-[#0B1F42]/25 font-extrabold text-[#0B1F42]">
                <td className="py-3 px-5 whitespace-nowrap">
                  TOTALE GENERALE PALMUCCI S.P.A. (VN/VD + USATO)
                </td>
                <td
                  className={`py-3 px-5 text-right font-mono tabular-nums ${
                    report.deltaTotals.deltaPrevYear < 0 ? 'text-[#B00014]' : 'text-[#0B1F42]'
                  }`}
                >
                  {formatEuro(report.deltaTotals.deltaPrevYear)}
                </td>
                <td
                  className={`py-3 px-5 text-right font-mono tabular-nums ${
                    report.deltaTotals.deltaCurrentYear < 0 ? 'text-[#B00014]' : 'text-emerald-700'
                  }`}
                >
                  {formatEuro(report.deltaTotals.deltaCurrentYear)}
                </td>
                <td
                  className={`py-3 px-5 text-right font-mono tabular-nums ${
                    report.deltaTotals.deltaDiff < 0
                      ? 'text-[#B00014]'
                      : report.deltaTotals.deltaDiff > 0
                        ? 'text-emerald-700'
                        : 'text-[#0B1F42]'
                  }`}
                >
                  {formatSignedEuro(report.deltaTotals.deltaDiff)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* ====================================================================
          SECTION 2: VENDITE GIORNALIERE & PROGRESSIVO MESE (VN/VD + USATO)
      ==================================================================== */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-extrabold text-[#0B1F42]">
              02. Vendite Giornaliere &amp; Progressivo Mese (VN/VD &amp; Usato) — al{' '}
              {report.refDateIT}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Per <strong>VN/VD</strong>: dettaglio Nuovo, Km Zero e Mediatore con sottototale. Per{' '}
              <strong>Usato</strong> (Imperdibili, Stock Locator, Usato): Totale e di cui Mediatore
              con sottototale dedicato.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-500">
            <span>
              Giorno: <strong className="text-[#0B1F42]">{report.salesTotals.dailyTotal}</strong> ·
              Prog.: <strong className="text-[#0B1F42]">{report.salesTotals.mtdTotal}</strong>
            </span>
            {canEdit && (
              <button
                type="button"
                onClick={openEditor}
                className="font-sans text-xs font-bold text-[#0B1F42] hover:text-[#B00014] underline cursor-pointer"
              >
                Modifica Dati {report.prevYear}
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="text-[11px] font-bold text-white">
                <th
                  rowSpan={2}
                  className="bg-[#0B1F42] py-2.5 px-4 border-r border-white/15 align-bottom whitespace-nowrap"
                >
                  Brand / Categoria
                </th>
                <th
                  colSpan={4}
                  className="bg-[#1A3666] py-2 px-3 text-center border-r border-white/15 whitespace-nowrap"
                >
                  Vendite del Giorno ({report.refDateIT})
                </th>
                <th
                  colSpan={4}
                  className="bg-[#0B1F42] py-2 px-3 text-center border-r border-white/15 whitespace-nowrap"
                >
                  Progressivo Mese al {report.refDateIT}
                </th>
                <th
                  rowSpan={2}
                  className="bg-[#1A3666] py-2.5 px-3 text-right border-r border-white/15 align-bottom whitespace-nowrap"
                >
                  Totale {report.refMonthName}
                  <br />
                  {report.prevYear} (Man.)
                </th>
                <th
                  colSpan={2}
                  className="bg-[#B00014] py-2 px-3 text-center border-r border-white/15 whitespace-nowrap"
                >
                  Diff. vs {report.prevYear}
                </th>
                <th
                  colSpan={2}
                  className="bg-[#0B1F42] py-2 px-3 text-center whitespace-nowrap"
                >
                  Consuntivo Fine Mese Prec.
                </th>
              </tr>

              <tr className="bg-slate-100 border-b border-slate-300 text-[10px] font-bold text-[#0B1F42]">
                <th className="py-2 px-2.5 text-right whitespace-nowrap">Totale</th>
                <th className="py-2 px-2.5 text-right whitespace-nowrap text-slate-600">Nuovo</th>
                <th className="py-2 px-2.5 text-right whitespace-nowrap text-slate-600">Km0</th>
                <th className="py-2 px-2.5 text-right whitespace-nowrap text-[#B00014] border-r border-slate-200">
                  Med.
                </th>
                <th className="py-2 px-2.5 text-right whitespace-nowrap">Totale</th>
                <th className="py-2 px-2.5 text-right whitespace-nowrap text-slate-600">Nuovo</th>
                <th className="py-2 px-2.5 text-right whitespace-nowrap text-slate-600">Km0</th>
                <th className="py-2 px-2.5 text-right whitespace-nowrap text-[#B00014] border-r border-slate-200">
                  Med.
                </th>
                <th className="py-2 px-2.5 text-right whitespace-nowrap">Nr.</th>
                <th className="py-2 px-2.5 text-right whitespace-nowrap border-r border-slate-200">
                  %
                </th>
                <th className="py-2 px-3 text-right whitespace-nowrap">
                  Anno {report.refYear} ({report.prevMonthLabelCurrentYear})
                </th>
                <th className="py-2 px-3 text-right whitespace-nowrap">
                  Anno {report.prevYear} ({report.prevMonthLabelPrevYear})
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={14} className="py-10 text-center text-slate-500">
                    Calcolo vendite giornaliere e progressive in corso...
                  </td>
                </tr>
              ) : report.salesRows.length === 0 ? (
                <tr>
                  <td colSpan={14} className="py-10 px-6 text-center text-slate-500">
                    Nessun brand VN/VD o categoria Usato con vendite o consuntivi registrati per{' '}
                    <strong>
                      {report.refMonthName} {report.refYear}
                    </strong>
                    .
                  </td>
                </tr>
              ) : (
                <>
                  {/* Reparto VN & VD */}
                  {report.vnSalesRows.length > 0 && (
                    <>
                      <tr className="bg-slate-50/80">
                        <td
                          colSpan={14}
                          className="py-1.5 px-4 text-[11px] font-extrabold uppercase tracking-wide text-[#0B1F42]"
                        >
                          Reparto VN &amp; VD (Nuovo e Km Zero)
                        </td>
                      </tr>
                      {report.vnSalesRows.map((row) => (
                        <tr key={`sales-vn-${row.brand}`} className="hover:bg-slate-50/80">
                          <td className="py-2.5 px-4 font-bold text-[#0B1F42] whitespace-nowrap">
                            {row.brand}
                          </td>
                          {renderSalesNumericCells(row, false)}
                        </tr>
                      ))}
                      <tr className="bg-[#EEF2FA] border-t border-b border-[#0B1F42]/20 font-bold text-[#0B1F42]">
                        <td className="py-2.5 px-4 whitespace-nowrap font-extrabold">
                          SOTTOTOTALE REPARTO VN / VD
                        </td>
                        {renderSalesNumericCells(report.vnSalesSubtotal, false, true)}
                      </tr>
                    </>
                  )}

                  {/* Reparto Usato */}
                  {report.usedSalesRows.length > 0 && (
                    <>
                      <tr className="bg-amber-50/70">
                        <td
                          colSpan={14}
                          className="py-1.5 px-4 text-[11px] font-extrabold uppercase tracking-wide text-amber-900"
                        >
                          Reparto Usato (Imperdibili · Stock Locator · Usato — solo Mediatore)
                        </td>
                      </tr>
                      {report.usedSalesRows.map((row) => (
                        <tr key={`sales-used-${row.brand}`} className="hover:bg-amber-50/30">
                          <td className="py-2.5 px-4 font-bold text-amber-900 whitespace-nowrap">
                            {row.brand}
                          </td>
                          {renderSalesNumericCells(row, true)}
                        </tr>
                      ))}
                      <tr className="bg-amber-50 border-t border-b border-amber-300/70 font-bold text-amber-950">
                        <td className="py-2.5 px-4 whitespace-nowrap font-extrabold">
                          SOTTOTOTALE USATO (Imperdibili, Stock Locator, Usato)
                        </td>
                        {renderSalesNumericCells(report.usedSalesSubtotal, true, true)}
                      </tr>
                    </>
                  )}
                </>
              )}
            </tbody>
            <tfoot>
              <tr className="bg-slate-100 border-t-2 border-[#0B1F42]/25 font-extrabold text-[#0B1F42]">
                <td className="py-3 px-4 whitespace-nowrap">TOTALE GENERALE PALMUCCI S.P.A.</td>
                {renderSalesNumericCells(report.salesTotals, false, true)}
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      {/* ====================================================================
          SECTION 3: DETTAGLIO VENDITE GIORNALIERO (BRAND, MODELLO, ALLESTIMENTO)
      ==================================================================== */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-extrabold text-[#0B1F42]">
              03. Dettaglio Vendite Giornaliero — {report.refDateIT}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Elenco analitico ordinato per <strong>Brand</strong>, <strong>Modello</strong> e{' '}
              <strong>Allestimento</strong> con Tipo, Stato disponibilità vettura, Comune di
              residenza, Delta, Pagamento, Venditore e Permuta (solo Brand e Modello).
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-600">
            Vendite nette giorno:{' '}
            <strong className="text-[#0B1F42]">{report.dailyDetailNetCount}</strong>
            <span className="text-slate-400 mx-1.5" aria-hidden="true">
              ·
            </span>
            Delta giorno:{' '}
            <strong
              className={
                report.dailyDetailTotalDelta < 0 ? 'text-[#B00014]' : 'text-emerald-700'
              }
            >
              {formatEuro(report.dailyDetailTotalDelta)}
            </strong>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                <th className="py-3 px-3.5 whitespace-nowrap">Brand</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Modello</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Allestimento</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Tipo</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Stato (Disponibilità)</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Comune Residenza</th>
                <th className="py-3 px-3.5 text-right whitespace-nowrap">Delta</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Pagamento</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Nome Venditore</th>
                <th className="py-3 px-3.5 whitespace-nowrap">Permuta (Brand e Modello)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td colSpan={10} className="py-8 text-center text-slate-500">
                    Caricamento dettaglio vendite giornaliero...
                  </td>
                </tr>
              ) : report.dailySaleDetails.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-8 px-6 text-center text-slate-500">
                    Nessuna vendita registrata nel reparto Back Office in data{' '}
                    <strong>{report.refDateIT}</strong>.
                  </td>
                </tr>
              ) : (
                report.dailySaleDetails.map((row) => (
                  <tr
                    key={row.id}
                    className={
                      row.isStorno
                        ? 'bg-red-50/40 hover:bg-red-50/70'
                        : 'hover:bg-slate-50/80'
                    }
                  >
                    <td
                      className={`py-2.5 px-3.5 font-bold whitespace-nowrap ${
                        row.department === 'USATO' ? 'text-amber-900' : 'text-[#0B1F42]'
                      }`}
                    >
                      {row.brand}
                    </td>
                    <td className="py-2.5 px-3.5 font-semibold text-slate-900 whitespace-nowrap">
                      {row.modello}
                    </td>
                    <td className="py-2.5 px-3.5 text-slate-600 max-w-[220px] truncate" title={row.allestimento}>
                      {row.allestimento}
                    </td>
                    <td
                      className={`py-2.5 px-3.5 font-bold whitespace-nowrap ${
                        row.isStorno
                          ? 'text-[#B00014]'
                          : row.department === 'USATO'
                            ? 'text-amber-800'
                            : 'text-[#0B1F42]'
                      }`}
                    >
                      {row.tipoLabel}
                    </td>
                    <td className="py-2.5 px-3.5 text-slate-700 whitespace-nowrap">
                      {row.statoDisponibilita}
                    </td>
                    <td className="py-2.5 px-3.5 text-slate-700 whitespace-nowrap">
                      {row.comuneResidenza}
                    </td>
                    <td
                      className={`py-2.5 px-3.5 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                        row.delta < 0 ? 'text-[#B00014]' : 'text-emerald-700'
                      }`}
                    >
                      {formatEuro(row.delta)}
                    </td>
                    <td className="py-2.5 px-3.5 font-medium text-slate-700 whitespace-nowrap">
                      {row.tipoPagamento}
                    </td>
                    <td className="py-2.5 px-3.5 text-slate-800 whitespace-nowrap">
                      {row.venditoreNome}
                      {row.hasMediazione && (
                        <span className="ml-1 text-[10px] font-bold text-[#B00014]">(Med.)</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3.5 font-medium text-[#0B1F42] whitespace-nowrap">
                      {row.permutaBrandModello}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
            {report.dailySaleDetails.length > 0 && (
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-[#0B1F42]/25 font-extrabold text-[#0B1F42]">
                  <td colSpan={6} className="py-3 px-3.5 whitespace-nowrap">
                    TOTALE DETTAGLIO GIORNALIERO — {report.dailyDetailNetCount} vendite nette (
                    {report.dailySaleDetails.length} movimenti)
                  </td>
                  <td
                    className={`py-3 px-3.5 text-right font-mono tabular-nums whitespace-nowrap ${
                      report.dailyDetailTotalDelta < 0 ? 'text-[#B00014]' : 'text-emerald-700'
                    }`}
                  >
                    {formatEuro(report.dailyDetailTotalDelta)}
                  </td>
                  <td colSpan={3} className="py-3 px-3.5" />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {/* ====================================================================
          MODAL: INSERIMENTO DATI ANNO PRECEDENTE (VN/VD + USATO) & GIORNI
      ==================================================================== */}
      {editorOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-2 sm:p-4">
          <form
            onSubmit={handleSaveManualConfig}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl"
          >
            {/* Modal Header */}
            <div className="px-5 py-4 bg-[#0B1F42] text-white flex items-center justify-between gap-3 shrink-0">
              <div>
                <h3 className="font-display text-base font-extrabold">
                  Dati Anno Precedente &amp; Giorni Lavorativi — {report.refMonthName}{' '}
                  {report.refYear}
                </h3>
                <p className="text-[11px] text-slate-300 mt-0.5">
                  Inserisci i valori manuali {report.prevYear} per i brand VN/VD e per il reparto
                  Usato (Imperdibili, Stock Locator, Usato).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Chiudi finestra"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {saveError && (
                <div className="bg-red-50 border border-red-200 text-[#B00014] rounded-xl px-4 py-2.5 text-xs font-medium flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{saveError}</span>
                </div>
              )}

              {/* Working Days Override Box */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-[#0B1F42]">
                      Calendario Giorni Lavorativi ({report.refMonthName} {report.refYear})
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Calcolo automatico: <strong>{report.workingDays.autoTotalWorkingDays}</strong>{' '}
                      totali · <strong>{report.workingDays.autoCurrentWorkingDays}</strong> correnti
                      al {report.refDateIT}. Lascia vuoti gli override per usare il calendario
                      automatico.
                    </div>
                  </div>
                  {(draftOverrideTotalDays || draftOverrideCurrentDays) && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraftOverrideTotalDays('');
                        setDraftOverrideCurrentDays('');
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#B00014] hover:underline cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Ripristina automatico</span>
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Settimana lavorativa
                    </label>
                    <select
                      value={draftWorkWeekMode}
                      onChange={(e) =>
                        setDraftWorkWeekMode(e.target.value as BackOfficeDailyReportWorkWeekMode)
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
                    >
                      <option value="MON_SAT">Lunedì – Sabato (standard concessionaria)</option>
                      <option value="MON_FRI">Lunedì – Venerdì</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Override Totale Giorni Mese (opz.)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={31}
                      placeholder={`Auto (${report.workingDays.autoTotalWorkingDays})`}
                      value={draftOverrideTotalDays}
                      onChange={(e) => setDraftOverrideTotalDays(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Override Giorni Correnti (opz.)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={31}
                      placeholder={`Auto (${report.workingDays.autoCurrentWorkingDays})`}
                      value={draftOverrideCurrentDays}
                      onChange={(e) => setDraftOverrideCurrentDays(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
                    />
                  </div>
                </div>
              </div>

              {/* Manual Figures Table (VN/VD + USATO) */}
              <div className="border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#0B1F42]">
                    Valori Anno Precedente ({report.prevYear}) &amp; Consuntivi — VN/VD + Usato
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Lascia vuoto o 0 le voci non utilizzate
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-100 border-b border-slate-200 text-[10px] font-bold text-slate-600">
                        <th className="py-2.5 px-3 whitespace-nowrap">Brand / Categoria</th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">
                          Delta Prog. {report.refMonthName} {report.prevYear} (€)
                        </th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">
                          Vendite Mese {report.refMonthName} {report.prevYear} (Nr.)
                        </th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">
                          Consuntivo Fine Mese Prec. {report.prevYear}
                        </th>
                        <th className="py-2.5 px-3 text-right whitespace-nowrap">
                          Override Consuntivo {report.refYear} (opz.)
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {/* VN/VD Header */}
                      <tr className="bg-slate-50/90">
                        <td
                          colSpan={5}
                          className="py-1.5 px-3 text-[10px] font-extrabold uppercase tracking-wide text-[#0B1F42]"
                        >
                          Reparto VN &amp; VD (Nuovo e Km Zero)
                        </td>
                      </tr>
                      {draftBrandRows
                        .map((row, idx) => ({ row, idx }))
                        .filter(({ row }) => row.department === 'VN_VD')
                        .map(({ row, idx }) => (
                          <tr key={row.brand} className="hover:bg-slate-50/60">
                            <td className="py-2 px-3 font-bold text-[#0B1F42] whitespace-nowrap">
                              {row.brand}
                            </td>
                            <td className="py-1.5 px-2.5">
                              <input
                                type="number"
                                step="0.01"
                                placeholder="0,00"
                                value={row.deltaPrevYear}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setDraftBrandRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, deltaPrevYear: val } : r
                                    )
                                  );
                                }}
                                className="w-full min-w-[115px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-right font-mono text-xs text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
                              />
                            </td>
                            <td className="py-1.5 px-2.5">
                              <input
                                type="number"
                                min={0}
                                step={1}
                                placeholder="0"
                                value={row.monthSalesPrevYear}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setDraftBrandRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, monthSalesPrevYear: val } : r
                                    )
                                  );
                                }}
                                className="w-full min-w-[85px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-right font-mono text-xs text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
                              />
                            </td>
                            <td className="py-1.5 px-2.5">
                              <input
                                type="number"
                                min={0}
                                step={1}
                                placeholder="0"
                                value={row.prevMonthClosingPrevYear}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setDraftBrandRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, prevMonthClosingPrevYear: val } : r
                                    )
                                  );
                                }}
                                className="w-full min-w-[85px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-right font-mono text-xs text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
                              />
                            </td>
                            <td className="py-1.5 px-2.5">
                              <input
                                type="number"
                                step={1}
                                placeholder={`Auto (${row.autoCurrentYearClosing})`}
                                value={row.prevMonthClosingCurrentYearManual}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setDraftBrandRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? { ...r, prevMonthClosingCurrentYearManual: val }
                                        : r
                                    )
                                  );
                                }}
                                className="w-full min-w-[95px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-right font-mono text-xs text-slate-700 focus:bg-white focus:outline-none focus:border-[#0B1F42]"
                              />
                            </td>
                          </tr>
                        ))}

                      {/* VN/VD Live Subtotal */}
                      <tr className="bg-[#EEF2FA] font-bold text-[#0B1F42]">
                        <td className="py-2 px-3 text-[11px]">SOTTOTOTALE VN / VD</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {formatEuro(draftSummary.vn.deltaPrevYear)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {draftSummary.vn.monthSalesPrevYear}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {draftSummary.vn.prevMonthClosingPrevYear}
                        </td>
                        <td className="py-2 px-3" />
                      </tr>

                      {/* Usato Header */}
                      <tr className="bg-amber-50/90">
                        <td
                          colSpan={5}
                          className="py-1.5 px-3 text-[10px] font-extrabold uppercase tracking-wide text-amber-900"
                        >
                          Reparto Usato (Imperdibili · Stock Locator · Usato)
                        </td>
                      </tr>
                      {draftBrandRows
                        .map((row, idx) => ({ row, idx }))
                        .filter(({ row }) => row.department === 'USATO')
                        .map(({ row, idx }) => (
                          <tr key={row.brand} className="hover:bg-amber-50/30">
                            <td className="py-2 px-3 font-bold text-amber-900 whitespace-nowrap">
                              {row.brand}
                            </td>
                            <td className="py-1.5 px-2.5">
                              <input
                                type="number"
                                step="0.01"
                                placeholder="0,00"
                                value={row.deltaPrevYear}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setDraftBrandRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, deltaPrevYear: val } : r
                                    )
                                  );
                                }}
                                className="w-full min-w-[115px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-right font-mono text-xs text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
                              />
                            </td>
                            <td className="py-1.5 px-2.5">
                              <input
                                type="number"
                                min={0}
                                step={1}
                                placeholder="0"
                                value={row.monthSalesPrevYear}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setDraftBrandRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, monthSalesPrevYear: val } : r
                                    )
                                  );
                                }}
                                className="w-full min-w-[85px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-right font-mono text-xs text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
                              />
                            </td>
                            <td className="py-1.5 px-2.5">
                              <input
                                type="number"
                                min={0}
                                step={1}
                                placeholder="0"
                                value={row.prevMonthClosingPrevYear}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setDraftBrandRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx ? { ...r, prevMonthClosingPrevYear: val } : r
                                    )
                                  );
                                }}
                                className="w-full min-w-[85px] px-2.5 py-1.5 rounded-lg border border-slate-300 text-right font-mono text-xs text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
                              />
                            </td>
                            <td className="py-1.5 px-2.5">
                              <input
                                type="number"
                                step={1}
                                placeholder={`Auto (${row.autoCurrentYearClosing})`}
                                value={row.prevMonthClosingCurrentYearManual}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setDraftBrandRows((prev) =>
                                    prev.map((r, i) =>
                                      i === idx
                                        ? { ...r, prevMonthClosingCurrentYearManual: val }
                                        : r
                                    )
                                  );
                                }}
                                className="w-full min-w-[95px] px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-right font-mono text-xs text-slate-700 focus:bg-white focus:outline-none focus:border-[#0B1F42]"
                              />
                            </td>
                          </tr>
                        ))}

                      {/* Usato Live Subtotal */}
                      <tr className="bg-amber-50 font-bold text-amber-950">
                        <td className="py-2 px-3 text-[11px]">SOTTOTOTALE USATO</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {formatEuro(draftSummary.used.deltaPrevYear)}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {draftSummary.used.monthSalesPrevYear}
                        </td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">
                          {draftSummary.used.prevMonthClosingPrevYear}
                        </td>
                        <td className="py-2 px-3" />
                      </tr>
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100 border-t-2 border-[#0B1F42]/25 font-extrabold text-[#0B1F42]">
                        <td className="py-2.5 px-3">TOTALE GENERALE INSERITO</td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {formatEuro(draftSummary.total.deltaPrevYear)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {draftSummary.total.monthSalesPrevYear}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums">
                          {draftSummary.total.prevMonthClosingPrevYear}
                        </td>
                        <td className="py-2.5 px-3 text-right text-[10px] font-normal text-slate-500">
                          Vuoto = somma automatica Venduto
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                disabled={savingConfig}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="submit"
                disabled={savingConfig}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-bold disabled:opacity-50 transition-colors cursor-pointer"
              >
                {savingConfig ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>{savingConfig ? 'Salvataggio...' : 'Salva Dati Anno Precedente'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ====================================================================
          IN-APP PDF VIEWER & PRINT MODAL (Direct pdfBytes + Landscape Print)
      ==================================================================== */}
      {pdfPreview && (
        <PdfDocumentViewerModal
          title={`Report Giornaliero Venduto — Palmucci S.p.A. (${report.refDateIT})`}
          subtitle={`${report.refMonthName} ${report.refYear} · VN/VD & Usato · Giorni lav. ${report.workingDays.currentWorkingDays}/${report.workingDays.totalWorkingDays}`}
          fileName={pdfPreview.fileName}
          blobUrl={pdfPreview.blobUrl}
          pdfBytes={pdfPreview.pdfBytes}
          onDownload={handleDownloadPdf}
          onClose={handleClosePdfPreview}
        />
      )}
    </div>
  );
};
