import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CalendarDays,
  Download,
  Printer,
  RotateCcw,
} from 'lucide-react';
import {
  computeBackOfficeAnalytics,
  exportBackOfficeAnalyticsToExcel,
  extractAnalyticsFilterOptions,
  formatYearMonthShortIT,
  type BackOfficeAnalyticsFilters,
  type MonthlyAnalyticsPoint,
} from '../../services/backOfficeAnalyticsService';
import { printBackOfficeExecutiveReport } from '../../services/backOfficePrintService';
import {
  BO_SALE_COMPANY_META,
  getAllowedBackOfficeSaleChannels,
  getAllowedBackOfficeSaleCompanies,
  subscribeBackOfficeSales,
} from '../../services/backOfficeSalesService';
import type {
  BackOfficeSaleCompany,
  BackOfficeSaleDoc,
  UserProfileDoc,
} from '../../types';
import { DealershipCompanyLogo } from '../BrandLogos';
import { BackOfficePalmucciDailyReportView } from './BackOfficePalmucciDailyReportView';

interface BackOfficeReportsWorkspaceProps {
  userProfile: UserProfileDoc;
}

type ReportSectionMode = 'direzionale' | 'giornaliero_palmucci';

type AnalyticsTab =
  | 'panoramica'
  | 'brand'
  | 'venditori'
  | 'immatricolazioni'
  | 'servizi_campagne';

function formatEuro(value: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

function formatEuroCompact(value: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    maximumFractionDigits: 0,
  }).format(Number.isFinite(value) ? value : 0);
}

function formatPct(value: number): string {
  return `${(Number.isFinite(value) ? value : 0).toFixed(1)}%`;
}

// ============================================================================
// Crisp Responsive SVG Grouped Bar Chart (Venduto Netto vs Immatricolato)
// ============================================================================
const MonthlyComparisonChart: React.FC<{
  series: MonthlyAnalyticsPoint[];
  mode: 'venduto_vs_imm' | 'imm_split';
}> = ({ series, mode }) => {
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);
  const visibleSeries = series.slice(-12);

  if (visibleSeries.length === 0) {
    return (
      <div className="py-12 text-center text-xs text-slate-500">
        Nessun movimento mensile nel periodo selezionato.
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...visibleSeries.map((pt) =>
      mode === 'venduto_vs_imm'
        ? Math.max(pt.vendutoNetto, pt.immatricolatoTotale, 0)
        : Math.max(pt.immatricolatoTotale, 0)
    )
  );
  // Nice rounded ceiling for gridlines
  const step = maxVal <= 5 ? 1 : maxVal <= 20 ? 5 : maxVal <= 50 ? 10 : Math.ceil(maxVal / 4 / 5) * 5;
  const yMax = Math.max(step * 4, Math.ceil(maxVal / step) * step);
  const gridTicks = [0, 1, 2, 3, 4].map((i) => Math.round((yMax / 4) * i));

  const chartHeight = 220;
  const padTop = 18;
  const padBottom = 34;
  const padLeft = 36;
  const padRight = 16;
  const plotHeight = chartHeight - padTop - padBottom;
  const slotWidth = Math.max(58, Math.floor(760 / Math.max(visibleSeries.length, 1)));
  const svgWidth = Math.max(560, padLeft + padRight + visibleSeries.length * slotWidth);

  const activePoint =
    visibleSeries.find((p) => p.month === hoveredMonth) ||
    visibleSeries[visibleSeries.length - 1];

  return (
    <div className="space-y-4">
      {/* Legend + Active Month Readout */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-4 text-slate-600">
          {mode === 'venduto_vs_imm' ? (
            <>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-3 h-2.5 rounded-xs bg-[#0B1F42]" aria-hidden="true" />
                Venduto Netto
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-3 h-2.5 rounded-xs bg-[#B00014]" aria-hidden="true" />
                Immatricolato Effettivo
              </span>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-3 h-2.5 rounded-xs bg-[#0B1F42]" aria-hidden="true" />
                Nuovo Clienti
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-3 h-2.5 rounded-xs bg-[#B00014]" aria-hidden="true" />
                KM0 Aziendali
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-3 h-2.5 rounded-xs bg-amber-500" aria-hidden="true" />
                Demo Aziendali
              </span>
            </>
          )}
        </div>

        {activePoint && (
          <div className="font-mono tabular-nums text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
            <span className="font-bold text-[#0B1F42]">{activePoint.label}</span>
            <span className="text-slate-400 mx-1.5" aria-hidden="true">
              ·
            </span>
            {mode === 'venduto_vs_imm' ? (
              <>
                <span>Venduto: </span>
                <strong className="text-[#0B1F42]">{activePoint.vendutoNetto}</strong>
                <span className="text-slate-400 mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span>Immatricolato: </span>
                <strong className="text-[#B00014]">{activePoint.immatricolatoTotale}</strong>
                <span className="text-slate-400 mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span>Fatturato: </span>
                <strong className="text-slate-900">
                  {formatEuroCompact(activePoint.fatturatoNetto)}
                </strong>
              </>
            ) : (
              <>
                <span>Totale: </span>
                <strong className="text-[#0B1F42]">{activePoint.immatricolatoTotale}</strong>
                <span className="text-slate-400 mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span>Nuovo: </span>
                <strong>{activePoint.immatricolatoNuovo}</strong>
                <span className="text-slate-400 mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span>KM0 Az.: </span>
                <strong className="text-[#B00014]">{activePoint.immatricolatoKm0Az}</strong>
                <span className="text-slate-400 mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span>Demo: </span>
                <strong className="text-amber-700">{activePoint.immatricolatoDemoAz}</strong>
              </>
            )}
          </div>
        )}
      </div>

      {/* SVG Plot */}
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgWidth} ${chartHeight}`}
          className="w-full min-w-[540px] h-[220px] select-none"
          role="img"
          aria-label={
            mode === 'venduto_vs_imm'
              ? 'Grafico andamento mensile Venduto Netto vs Immatricolato Effettivo'
              : 'Grafico andamento mensile Immatricolazioni per tipologia'
          }
        >
          {/* Horizontal gridlines */}
          {gridTicks.map((tick) => {
            const yPos = padTop + plotHeight - (tick / yMax) * plotHeight;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={yPos}
                  x2={svgWidth - padRight}
                  y2={yPos}
                  stroke="#E2E8F0"
                  strokeWidth={tick === 0 ? 1.2 : 0.8}
                  strokeDasharray={tick === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 8}
                  y={yPos + 3.5}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono"
                >
                  {tick}
                </text>
              </g>
            );
          })}

          {/* Bars per month */}
          {visibleSeries.map((pt, idx) => {
            const cx = padLeft + idx * slotWidth + slotWidth / 2;
            const isHovered = hoveredMonth === pt.month;

            if (mode === 'venduto_vs_imm') {
              const barW = Math.min(20, Math.floor(slotWidth * 0.28));
              const gap = 4;
              const vVal = Math.max(0, pt.vendutoNetto);
              const iVal = Math.max(0, pt.immatricolatoTotale);
              const vH = (vVal / yMax) * plotHeight;
              const iH = (iVal / yMax) * plotHeight;
              const vY = padTop + plotHeight - vH;
              const iY = padTop + plotHeight - iH;

              return (
                <g
                  key={pt.month}
                  onMouseEnter={() => setHoveredMonth(pt.month)}
                  onMouseLeave={() => setHoveredMonth(null)}
                  className="cursor-pointer"
                >
                  <rect
                    x={padLeft + idx * slotWidth + 2}
                    y={padTop}
                    width={slotWidth - 4}
                    height={plotHeight}
                    rx={6}
                    fill={isHovered ? '#F8FAFC' : 'transparent'}
                  />
                  {/* Venduto Bar */}
                  <rect
                    x={cx - barW - gap / 2}
                    y={vY}
                    width={barW}
                    height={Math.max(vVal > 0 ? 2 : 0, vH)}
                    rx={3}
                    fill="#0B1F42"
                    opacity={isHovered || !hoveredMonth ? 1 : 0.65}
                  />
                  {vVal > 0 && (
                    <text
                      x={cx - barW / 2 - gap / 2}
                      y={Math.max(11, vY - 4)}
                      textAnchor="middle"
                      className="fill-[#0B1F42] text-[10px] font-mono font-bold"
                    >
                      {vVal}
                    </text>
                  )}

                  {/* Immatricolato Bar */}
                  <rect
                    x={cx + gap / 2}
                    y={iY}
                    width={barW}
                    height={Math.max(iVal > 0 ? 2 : 0, iH)}
                    rx={3}
                    fill="#B00014"
                    opacity={isHovered || !hoveredMonth ? 1 : 0.65}
                  />
                  {iVal > 0 && (
                    <text
                      x={cx + barW / 2 + gap / 2}
                      y={Math.max(11, iY - 4)}
                      textAnchor="middle"
                      className="fill-[#B00014] text-[10px] font-mono font-bold"
                    >
                      {iVal}
                    </text>
                  )}

                  <text
                    x={cx}
                    y={chartHeight - 10}
                    textAnchor="middle"
                    className={`text-[10px] font-mono ${
                      isHovered ? 'fill-[#0B1F42] font-bold' : 'fill-slate-500'
                    }`}
                  >
                    {pt.label}
                  </text>
                </g>
              );
            }

            // Stacked registration bar (Nuovo + KM0 Az + Demo Az)
            const barW = Math.min(28, Math.floor(slotWidth * 0.45));
            const nH = (pt.immatricolatoNuovo / yMax) * plotHeight;
            const kH = (pt.immatricolatoKm0Az / yMax) * plotHeight;
            const dH = (pt.immatricolatoDemoAz / yMax) * plotHeight;
            const nY = padTop + plotHeight - nH;
            const kY = nY - kH;
            const dY = kY - dH;
            const topY = dY;

            return (
              <g
                key={pt.month}
                onMouseEnter={() => setHoveredMonth(pt.month)}
                onMouseLeave={() => setHoveredMonth(null)}
                className="cursor-pointer"
              >
                <rect
                  x={padLeft + idx * slotWidth + 2}
                  y={padTop}
                  width={slotWidth - 4}
                  height={plotHeight}
                  rx={6}
                  fill={isHovered ? '#F8FAFC' : 'transparent'}
                />
                {pt.immatricolatoNuovo > 0 && (
                  <rect
                    x={cx - barW / 2}
                    y={nY}
                    width={barW}
                    height={nH}
                    rx={2}
                    fill="#0B1F42"
                  />
                )}
                {pt.immatricolatoKm0Az > 0 && (
                  <rect
                    x={cx - barW / 2}
                    y={kY}
                    width={barW}
                    height={kH}
                    rx={2}
                    fill="#B00014"
                  />
                )}
                {pt.immatricolatoDemoAz > 0 && (
                  <rect
                    x={cx - barW / 2}
                    y={dY}
                    width={barW}
                    height={dH}
                    rx={2}
                    fill="#D97706"
                  />
                )}
                {pt.immatricolatoTotale > 0 && (
                  <text
                    x={cx}
                    y={Math.max(11, topY - 4)}
                    textAnchor="middle"
                    className="fill-[#0B1F42] text-[10px] font-mono font-bold"
                  >
                    {pt.immatricolatoTotale}
                  </text>
                )}
                <text
                  x={cx}
                  y={chartHeight - 10}
                  textAnchor="middle"
                  className={`text-[10px] font-mono ${
                    isHovered ? 'fill-[#0B1F42] font-bold' : 'fill-slate-500'
                  }`}
                >
                  {pt.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
};

// ============================================================================
// Main Workspace: d) Report & Statistiche
// ============================================================================
export const BackOfficeReportsWorkspace: React.FC<BackOfficeReportsWorkspaceProps> = ({
  userProfile,
}) => {
  const allowedCompanies = useMemo(
    () => getAllowedBackOfficeSaleCompanies(userProfile),
    [userProfile]
  );
  const [activeCompany, setActiveCompany] = useState<BackOfficeSaleCompany>(
    allowedCompanies[0] || 'PALMUCCI SPA'
  );
  const [sales, setSales] = useState<BackOfficeSaleDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [reportSection, setReportSection] = useState<ReportSectionMode>('direzionale');
  const [activeTab, setActiveTab] = useState<AnalyticsTab>('panoramica');
  const [filters, setFilters] = useState<BackOfficeAnalyticsFilters>({
    year: 'ALL',
    month: 'ALL',
    sede: 'ALL',
  });

  useEffect(() => {
    if (allowedCompanies.length > 0 && !allowedCompanies.includes(activeCompany)) {
      setActiveCompany(allowedCompanies[0]);
    }
  }, [allowedCompanies, activeCompany]);

  useEffect(() => {
    if (activeCompany !== 'PALMUCCI SPA' && reportSection !== 'direzionale') {
      setReportSection('direzionale');
    }
  }, [activeCompany, reportSection]);

  useEffect(() => {
    if (!allowedCompanies.includes(activeCompany)) {
      setSales([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    const unsub = subscribeBackOfficeSales(
      activeCompany,
      (items) => {
        setSales(items);
        setLoading(false);
      },
      (err) => {
        setLoadError(err.message || 'Errore nel caricamento dei dati statistici.');
        setLoading(false);
      }
    );
    return () => unsub();
  }, [activeCompany, allowedCompanies]);

  const allowedChannels = useMemo(
    () => getAllowedBackOfficeSaleChannels(userProfile),
    [userProfile]
  );
  const scopedSales = useMemo(
    () =>
      allowedChannels
        ? sales.filter((s) => allowedChannels.includes(s.canaleVendita))
        : sales,
    [sales, allowedChannels]
  );

  const companyMeta = BO_SALE_COMPANY_META[activeCompany];

  const filterOptions = useMemo(() => extractAnalyticsFilterOptions(scopedSales), [scopedSales]);

  const monthsForSelectedYear = useMemo(() => {
    if (filters.year === 'ALL') return filterOptions.months;
    return filterOptions.months.filter((m) => m.startsWith(filters.year));
  }, [filterOptions.months, filters.year]);

  const analytics = useMemo(
    () => computeBackOfficeAnalytics(scopedSales, filters),
    [scopedSales, filters]
  );

  const hasActiveFilters =
    filters.year !== 'ALL' || filters.month !== 'ALL' || filters.sede !== 'ALL';

  const filterSummaryText = useMemo(() => {
    const parts: string[] = [];
    if (filters.month !== 'ALL') {
      parts.push(`Mese: ${formatYearMonthShortIT(filters.month)} (${filters.month})`);
    } else if (filters.year !== 'ALL') {
      parts.push(`Anno: ${filters.year}`);
    } else {
      parts.push('Periodo: Storico completo');
    }
    if (filters.sede !== 'ALL') parts.push(`Sede: ${filters.sede}`);
    return parts.join(' · ');
  }, [filters]);

  const handleResetFilters = () => {
    setFilters({ year: 'ALL', month: 'ALL', sede: 'ALL' });
  };

  const hasAnyData =
    analytics.vendutoNetto !== 0 ||
    analytics.immatricolatoTotale > 0 ||
    analytics.nuovoDaImmatricolare > 0 ||
    analytics.campagnePreviste > 0;

  const isPalmucciDailyMode =
    activeCompany === 'PALMUCCI SPA' && reportSection === 'giornaliero_palmucci';

  return (
    <div className="max-w-[1640px] mx-auto space-y-5">
      {/* Dedicated Top Section Switcher for Palmucci S.p.A. (Clearly Separated from Direzionale Reports) */}
      {activeCompany === 'PALMUCCI SPA' && (
        <section
          aria-label="Sezioni Report Palmucci S.p.A."
          className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                1° Gestione Contratti Back Office <span aria-hidden="true">/</span> d) Report &amp;
                Statistiche — Palmucci S.p.A.
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                Seleziona la sezione di reportistica desiderata: le analisi direzionali generali o
                il Report Giornaliero Venduto dedicato.
              </p>
            </div>

            {allowedCompanies.length > 1 && (
              <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200 shrink-0">
                {allowedCompanies.map((comp) => (
                  <button
                    key={comp}
                    type="button"
                    onClick={() => {
                      setActiveCompany(comp);
                      handleResetFilters();
                    }}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      activeCompany === comp
                        ? 'bg-[#0B1F42] text-white'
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
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setReportSection('direzionale')}
              className={`group text-left rounded-xl border p-4 transition-all cursor-pointer flex items-start gap-3.5 ${
                reportSection === 'direzionale'
                  ? 'bg-[#0B1F42] border-[#0B1F42] text-white shadow-sm'
                  : 'bg-slate-50/70 border-slate-200 text-[#0B1F42] hover:bg-white hover:border-[#0B1F42]/50'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  reportSection === 'direzionale'
                    ? 'bg-white/15 text-white'
                    : 'bg-white border border-slate-200 text-[#0B1F42]'
                }`}
              >
                <BarChart3 className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm sm:text-base font-extrabold tracking-tight">
                    Report &amp; Statistiche Direzionali
                  </span>
                  <span
                    className={`text-[11px] font-bold whitespace-nowrap ${
                      reportSection === 'direzionale' ? 'text-slate-200' : 'text-slate-400'
                    }`}
                  >
                    {reportSection === 'direzionale' ? 'Sezione attiva' : 'Apri'}
                  </span>
                </div>
                <p
                  className={`text-xs mt-1 leading-relaxed ${
                    reportSection === 'direzionale' ? 'text-slate-200' : 'text-slate-600'
                  }`}
                >
                  Panoramica storica, Immatricolato Effettivo, Brand &amp; Modelli, Venditori,
                  Servizi Accessori e Campagne.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setReportSection('giornaliero_palmucci')}
              className={`group text-left rounded-xl border p-4 transition-all cursor-pointer flex items-start gap-3.5 ${
                reportSection === 'giornaliero_palmucci'
                  ? 'bg-[#B00014] border-[#B00014] text-white shadow-sm'
                  : 'bg-[#FFF5F6]/70 border-[#B00014]/30 text-[#0B1F42] hover:bg-[#FFF5F6] hover:border-[#B00014]'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  reportSection === 'giornaliero_palmucci'
                    ? 'bg-white/15 text-white'
                    : 'bg-white border border-[#B00014]/25 text-[#B00014]'
                }`}
              >
                <CalendarDays className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm sm:text-base font-extrabold tracking-tight">
                    Report Giornaliero Venduto — Palmucci S.p.A.
                  </span>
                  <span
                    className={`text-[11px] font-bold whitespace-nowrap ${
                      reportSection === 'giornaliero_palmucci' ? 'text-red-100' : 'text-[#B00014]'
                    }`}
                  >
                    {reportSection === 'giornaliero_palmucci' ? 'Sezione attiva' : 'Apri report'}
                  </span>
                </div>
                <p
                  className={`text-xs mt-1 leading-relaxed ${
                    reportSection === 'giornaliero_palmucci' ? 'text-red-50' : 'text-slate-600'
                  }`}
                >
                  Giorni lavorativi, Delta Spese, Vendite VN/VD &amp; Usato (Imperdibili, Stock
                  Locator, Usato) con sottototali, Dettaglio Giornaliero · PDF &amp; Excel.
                </p>
              </div>
            </button>
          </div>
        </section>
      )}

      {isPalmucciDailyMode ? (
        <>
          {loadError && (
            <div className="bg-red-50 border border-red-200 text-[#B00014] rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{loadError}</span>
            </div>
          )}
          <BackOfficePalmucciDailyReportView
            sales={scopedSales}
            loadingSales={loading}
            userProfile={userProfile}
          />
        </>
      ) : (
        <>
          {/* Header & Controls */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-medium text-slate-500">
                  1° Gestione Contratti Back Office <span aria-hidden="true">/</span> d) Report &amp;
                  Statistiche <span aria-hidden="true">·</span> {filterSummaryText}
                </div>
                <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight">
                  Report &amp; Statistiche Direzionali — {companyMeta.shortLabel}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
                  Analisi integrata di <strong>Venduto Netto</strong>,{' '}
                  <strong>Immatricolato Effettivo</strong> (Nuovo + auto-immatricolazioni KM0/Demo,
                  con esclusione automatica di Km Zero vendute e Usato), margini servizi accessori e
                  stato campagne.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {allowedCompanies.length > 1 && activeCompany !== 'PALMUCCI SPA' && (
                  <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
                    {allowedCompanies.map((comp) => (
                      <button
                        key={comp}
                        type="button"
                        onClick={() => {
                          setActiveCompany(comp);
                          handleResetFilters();
                        }}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                          activeCompany === comp
                            ? 'bg-[#0B1F42] text-white'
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
                printBackOfficeExecutiveReport(
                  activeCompany,
                  analytics,
                  filterSummaryText,
                  userProfile.displayName || userProfile.email
                )
              }
              disabled={loading || !hasAnyData}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-bold disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Stampa Report PDF</span>
            </button>

            <button
              type="button"
              onClick={() =>
                exportBackOfficeAnalyticsToExcel(activeCompany, analytics, filterSummaryText)
              }
              disabled={loading || !hasAnyData}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Esporta Excel</span>
            </button>
          </div>
        </div>

        {/* Filter Bar & Tab Switcher */}
        <div className="mt-5 pt-4 border-t border-slate-100 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Analytical Tabs */}
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200 self-start">
            {(
              [
                ['panoramica', 'Panoramica'],
                ['brand', 'Brand & Modelli'],
                ['venditori', 'Venditori & Sedi'],
                ['immatricolazioni', 'Immatricolazioni'],
                ['servizi_campagne', 'Servizi & Campagne'],
              ] as Array<[AnalyticsTab, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === key
                    ? 'bg-white text-[#0B1F42] shadow-xs'
                    : 'text-slate-600 hover:text-[#0B1F42]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Period & Sede Filters */}
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filtra per anno"
              value={filters.year}
              onChange={(e) => {
                const nextYear = e.target.value;
                setFilters((prev) => ({
                  ...prev,
                  year: nextYear,
                  month:
                    nextYear !== 'ALL' && prev.month !== 'ALL' && !prev.month.startsWith(nextYear)
                      ? 'ALL'
                      : prev.month,
                }));
              }}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
            >
              <option value="ALL">Tutti gli anni</option>
              {filterOptions.years.map((y) => (
                <option key={y} value={y}>
                  Anno {y}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtra per mese"
              value={filters.month}
              onChange={(e) => setFilters((prev) => ({ ...prev, month: e.target.value }))}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
            >
              <option value="ALL">Tutti i mesi</option>
              {monthsForSelectedYear.map((m) => (
                <option key={m} value={m}>
                  {formatYearMonthShortIT(m)} ({m})
                </option>
              ))}
            </select>

            <select
              aria-label="Filtra per sede"
              value={filters.sede}
              onChange={(e) => setFilters((prev) => ({ ...prev, sede: e.target.value }))}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
            >
              <option value="ALL">Tutte le sedi</option>
              {filterOptions.sedi.map((sd) => (
                <option key={sd} value={sd}>
                  Sede: {sd}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-600 hover:text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reimposta</span>
              </button>
            )}
          </div>
        </div>

        {/* 4-Column Executive KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 mt-5 pt-5 border-t border-slate-100">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-medium text-slate-500">Venduto Netto Totale</div>
            <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42] mt-1">
              {loading ? '—' : analytics.vendutoNetto}
            </div>
            <div className="text-[11px] text-slate-600 mt-1.5 font-mono tabular-nums">
              Nuovo {analytics.nuovoNetto} · KM0 {analytics.km0VenduteNetto} · Usato{' '}
              {analytics.usatoNetto}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-medium text-slate-500">
              Immatricolato Effettivo
            </div>
            <div className="font-mono tabular-nums text-2xl font-extrabold text-[#B00014] mt-1">
              {loading ? '—' : analytics.immatricolatoTotale}
            </div>
            <div className="text-[11px] text-slate-600 mt-1.5 font-mono tabular-nums">
              Nuovo {analytics.immatricolatoNuovoClienti} · KM0 Az.{' '}
              {analytics.immatricolatoKm0Aziendali} · Demo {analytics.immatricolatoDemoAziendali}
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-medium text-slate-500">
              Fatturato &amp; Delta Netto
            </div>
            <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42] mt-1">
              {loading ? '—' : formatEuroCompact(analytics.fatturatoNetto)}
            </div>
            <div className="text-[11px] mt-1.5 font-mono tabular-nums flex items-center gap-2">
              <span
                className={`font-bold ${
                  analytics.deltaNetto < 0 ? 'text-[#B00014]' : 'text-emerald-700'
                }`}
              >
                Delta {formatEuro(analytics.deltaNetto)}
              </span>
              <span className="text-slate-400">·</span>
              <span className="text-slate-600">
                Servizi +{formatEuroCompact(analytics.serviziMargine)}
              </span>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-medium text-slate-500">
              Campagne &amp; Ratei / Risconti
            </div>
            <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42] mt-1">
              {loading ? '—' : formatEuroCompact(analytics.campagnePreviste)}
            </div>
            <div className="text-[11px] mt-1.5 font-mono tabular-nums flex items-center gap-2">
              <span className="text-emerald-700 font-bold">
                Inc. {formatPct(analytics.campagneIncassatoPct)}
              </span>
              <span className="text-slate-400">·</span>
              <span
                className={
                  analytics.campagneResiduo > 0
                    ? 'text-[#B00014] font-bold'
                    : 'text-emerald-700 font-bold'
                }
              >
                Res. {formatEuroCompact(analytics.campagneResiduo)}
              </span>
            </div>
          </div>
        </div>
      </section>

      {loadError && (
        <div className="bg-red-50 border border-red-200 text-[#B00014] rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading ? (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="h-5 w-56 bg-slate-100 rounded animate-pulse" />
          <div className="h-52 w-full bg-slate-100 rounded-xl animate-pulse" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="h-32 bg-slate-100 rounded-xl animate-pulse" />
            <div className="h-32 bg-slate-100 rounded-xl animate-pulse" />
            <div className="h-32 bg-slate-100 rounded-xl animate-pulse" />
          </div>
        </section>
      ) : !hasAnyData ? (
        <section className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3">
          <BarChart3 className="w-9 h-9 text-slate-300 mx-auto" />
          <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
            Nessun dato disponibile per il filtro selezionato
          </h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Inserisci contratti nel reparto Venduto o auto-immatricolazioni KM0 / Demo nel reparto
            Immatricolato per alimentare le statistiche direzionali.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B1F42] text-white text-xs font-bold hover:bg-[#132E5E] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reimposta filtri</span>
            </button>
          )}
        </section>
      ) : (
        <>
          {/* ================================================================
              TAB 1: PANORAMICA DIREZIONALE
          ================================================================ */}
          {activeTab === 'panoramica' && (
            <div className="space-y-5">
              {/* Monthly Trend Chart */}
              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
                  <div>
                    <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                      Andamento Mensile: Venduto Netto vs Immatricolato Effettivo
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Passa con il mouse sulle colonne per leggere il dettaglio di ogni mese (ultimi
                      12 mesi attivi).
                    </p>
                  </div>
                </div>
                <MonthlyComparisonChart series={analytics.monthlySeries} mode="venduto_vs_imm" />
              </section>

              {/* 3-Column Analytical Breakdown */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Col 1: Ripartizione Venduto & Usato SPA/SRL */}
                <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                  <div>
                    <h3 className="font-display text-sm font-extrabold text-[#0B1F42]">
                      Composizione Venduto Netto
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {activeCompany === 'NUOVA 4M SRL'
                        ? 'Ripartizione per canale (Nuovo, Km Zero e Usato)'
                        : 'Ripartizione per canale e società di carico Usato'}
                    </p>
                  </div>

                  <div className="space-y-3">
                    {(activeCompany === 'NUOVA 4M SRL'
                      ? [
                          {
                            label: 'Nuovo',
                            count: analytics.nuovoNetto,
                            barClass: 'bg-[#0B1F42]',
                          },
                          {
                            label: 'Km Zero vendute',
                            count: analytics.km0VenduteNetto,
                            barClass: 'bg-slate-500',
                          },
                          {
                            label: 'Usato',
                            count: analytics.usatoNetto,
                            barClass: 'bg-sky-700',
                          },
                        ]
                      : [
                          {
                            label: 'Nuovo',
                            count: analytics.nuovoNetto,
                            barClass: 'bg-[#0B1F42]',
                          },
                          {
                            label: 'Km Zero vendute',
                            count: analytics.km0VenduteNetto,
                            barClass: 'bg-slate-500',
                          },
                          {
                            label: 'Usato — DOTT.M.PALMUCCI SPA',
                            count: analytics.usatoPalmucciSpaNetto,
                            barClass: 'bg-sky-700',
                          },
                          {
                            label: 'Usato — PALMUCCI SRL',
                            count: analytics.usatoPalmucciSrlNetto,
                            barClass: 'bg-amber-500',
                          },
                        ]
                    ).map((row) => {
                      const pct =
                        analytics.vendutoNetto > 0
                          ? Math.max(0, (row.count / analytics.vendutoNetto) * 100)
                          : 0;
                      return (
                        <div key={row.label} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span
                              className={
                                row.label.includes('PALMUCCI SRL')
                                  ? 'font-bold text-amber-800'
                                  : 'font-medium text-slate-700'
                              }
                            >
                              {row.label}
                            </span>
                            <span className="font-mono tabular-nums font-bold text-[#0B1F42]">
                              {row.count}{' '}
                              <span className="text-slate-400 font-normal">
                                ({formatPct(pct)})
                              </span>
                            </span>
                          </div>
                          <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${row.barClass}`}
                              style={{ width: `${Math.min(100, pct)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {(analytics.nuovoNetto !== 0 ||
                    analytics.newAvailabilityMix.some((a) => a.count !== 0)) && (
                    <div className="pt-3 border-t border-slate-100 space-y-1.5">
                      <div className="text-[11px] font-bold text-slate-500">
                        Dettaglio Disponibilità Nuovo
                      </div>
                      {analytics.newAvailabilityMix.map((av) => (
                        <div
                          key={av.availability}
                          className="flex items-center justify-between text-xs text-slate-600"
                        >
                          <span>{av.label}</span>
                          <span className="font-mono tabular-nums font-semibold text-[#0B1F42]">
                            {av.count}{' '}
                            <span className="text-slate-400 font-normal">
                              ({formatPct(av.sharePct)})
                            </span>{' '}
                            · {formatEuroCompact(av.fatturato)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeCompany === 'PALMUCCI SPA' && analytics.usatoNetto > 0 && (
                    <div className="pt-3 border-t border-slate-100 space-y-1.5">
                      <div className="text-[11px] font-bold text-slate-500">
                        Dettaglio tipologie Usato
                      </div>
                      {analytics.usedTypeMix.map((ut) => (
                        <div
                          key={ut.type}
                          className="flex items-center justify-between text-xs text-slate-600"
                        >
                          <span>{ut.label}</span>
                          <span className="font-mono tabular-nums font-semibold text-[#0B1F42]">
                            {ut.count} · {formatEuroCompact(ut.fatturato)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Col 2: Perimetro Immatricolato & Portafoglio */}
                <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                  <div>
                    <h3 className="font-display text-sm font-extrabold text-[#0B1F42]">
                      Perimetro Immatricolato
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Solo Nuovo clienti e auto-immatricolazioni KM0 / Demo
                    </p>
                  </div>

                  <div className="divide-y divide-slate-100 text-xs">
                    <div className="py-2.5 flex items-center justify-between">
                      <span className="text-slate-700 font-medium">Nuovo Immatricolato Clienti</span>
                      <span className="font-mono tabular-nums font-extrabold text-[#0B1F42] text-sm">
                        {analytics.immatricolatoNuovoClienti}
                      </span>
                    </div>
                    <div className="py-2.5 flex items-center justify-between">
                      <span className="text-slate-700 font-medium">
                        Auto-immatricolazioni KM0 Aziendali
                      </span>
                      <span className="font-mono tabular-nums font-extrabold text-[#B00014] text-sm">
                        {analytics.immatricolatoKm0Aziendali}
                      </span>
                    </div>
                    <div className="py-2.5 flex items-center justify-between">
                      <span className="text-slate-700 font-medium">
                        Auto-immatricolazioni Demo Aziendali
                      </span>
                      <span className="font-mono tabular-nums font-extrabold text-amber-700 text-sm">
                        {analytics.immatricolatoDemoAziendali}
                      </span>
                    </div>
                    <div className="py-2.5 flex items-center justify-between bg-slate-50 -mx-5 px-5">
                      <span className="text-[#0B1F42] font-bold">Totale Immatricolato</span>
                      <span className="font-mono tabular-nums font-extrabold text-[#0B1F42] text-base">
                        {analytics.immatricolatoTotale}
                      </span>
                    </div>
                    <div className="py-2.5 flex items-center justify-between">
                      <span className="text-slate-600">Nuovo in Portafoglio da Immatricolare</span>
                      <span className="font-mono tabular-nums font-bold text-amber-700">
                        {analytics.nuovoDaImmatricolare}
                      </span>
                    </div>
                    <div className="py-2.5 flex items-center justify-between">
                      <span className="text-slate-600">Pratiche con CCF Registrato</span>
                      <span className="font-mono tabular-nums font-bold text-emerald-700">
                        {analytics.praticheConCcf}
                      </span>
                    </div>
                  </div>
                </section>

                {/* Col 3: Mix Pagamenti, Servizi, Permute & Mediazioni */}
                <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                  <div>
                    <h3 className="font-display text-sm font-extrabold text-[#0B1F42]">
                      Mix Pagamenti &amp; Indicatori Commerciali
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Penetrazione F&amp;I, servizi accessori, permute e mediazioni
                    </p>
                  </div>

                  <div className="space-y-2.5">
                    {analytics.paymentMix.map((pm) => (
                      <div key={pm.method} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-700">{pm.label}</span>
                          <span className="font-mono tabular-nums font-bold text-[#0B1F42]">
                            {pm.count}{' '}
                            <span className="text-slate-400 font-normal">
                              ({formatPct(pm.sharePct)})
                            </span>
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              pm.method === 'CONTANTI' ? 'bg-slate-400' : 'bg-[#0B1F42]'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(0, pm.sharePct))}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-slate-100 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Penetrazione F&amp;I</span>
                      <span className="font-mono tabular-nums font-bold text-[#0B1F42]">
                        {formatPct(analytics.penetrazioneFiPct)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Penetr. Servizi</span>
                      <span className="font-mono tabular-nums font-bold text-emerald-700">
                        {formatPct(analytics.penetrazioneServiziPct)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Permute ritirate</span>
                      <span className="font-mono tabular-nums font-bold text-[#0B1F42]">
                        {analytics.permuteCount}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Rottamazioni</span>
                      <span className="font-mono tabular-nums font-bold text-[#0B1F42]">
                        {analytics.rottamazioniCount}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Mediazioni</span>
                      <span className="font-mono tabular-nums font-bold text-[#B00014]">
                        {analytics.mediazioniCount}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-500">Media Delta</span>
                      <span className="font-mono tabular-nums font-bold text-emerald-700">
                        {formatEuroCompact(analytics.mediaDelta)}
                      </span>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* ================================================================
              TAB 2: PER BRAND & MODELLI
          ================================================================ */}
          {activeTab === 'brand' && (
            <div className="space-y-5">
              <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                      Performance per Brand — Venduto Netto vs Immatricolato
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      L&apos;immatricolato include Nuovo Clienti + Auto-immatricolazioni KM0/Demo
                      (esclude Km Zero vendute e Usato).
                    </p>
                  </div>
                  <div className="text-xs font-mono text-slate-500 tabular-nums">
                    {analytics.byBrand.length} brand attivi
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500">
                        <th className="py-3 px-4 whitespace-nowrap">Brand</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">Vend. Nuovo</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">Vend. KM0</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">Vend. Usato</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">Tot. Venduto</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">Imm. Nuovo</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">Imm. KM0 / Demo</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">Tot. Imm.</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">Da Imm.</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Fatturato Netto</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Delta Netto</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Campagne Prev.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {analytics.byBrand.map((b) => (
                        <tr key={b.marca} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 font-bold text-[#0B1F42] whitespace-nowrap">
                            {b.marca}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                            {b.vendutoNuovo}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                            {b.vendutoKm0}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                            {b.vendutoUsato}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-extrabold text-[#0B1F42]">
                            {b.vendutoTotale}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                            {b.immatricolatoNuovo}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-[#B00014] font-semibold">
                            {b.immatricolatoKm0Az + b.immatricolatoDemoAz}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-extrabold text-[#B00014]">
                            {b.immatricolatoTotale}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-700 font-semibold">
                            {b.daImmatricolare}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#0B1F42]">
                            {formatEuro(b.fatturatoNetto)}
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-mono tabular-nums font-bold ${
                              b.deltaNetto < 0 ? 'text-[#B00014]' : 'text-emerald-700'
                            }`}
                          >
                            {formatEuro(b.deltaNetto)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                            {formatEuro(b.campagnePreviste)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100 border-t border-slate-300 font-bold text-[#0B1F42]">
                        <td className="py-3 px-4">TOTALE GENERALE</td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          {analytics.nuovoNetto}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          {analytics.km0VenduteNetto}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          {analytics.usatoNetto}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-extrabold">
                          {analytics.vendutoNetto}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums">
                          {analytics.immatricolatoNuovoClienti}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-[#B00014]">
                          {analytics.immatricolatoKm0Aziendali + analytics.immatricolatoDemoAziendali}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums font-extrabold text-[#B00014]">
                          {analytics.immatricolatoTotale}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums text-amber-700">
                          {analytics.nuovoDaImmatricolare}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {formatEuro(analytics.fatturatoNetto)}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono tabular-nums ${
                            analytics.deltaNetto < 0 ? 'text-[#B00014]' : 'text-emerald-700'
                          }`}
                        >
                          {formatEuro(analytics.deltaNetto)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {formatEuro(analytics.campagnePreviste)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>

              {/* Top Modelli */}
              <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                    Top Modelli (fino a 20 modelli)
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500">
                        <th className="py-2.5 px-4">Brand</th>
                        <th className="py-2.5 px-4">Modello</th>
                        <th className="py-2.5 px-4 text-right">Venduto Netto</th>
                        <th className="py-2.5 px-4 text-right">Immatricolato</th>
                        <th className="py-2.5 px-4 text-right">Fatturato Netto</th>
                        <th className="py-2.5 px-4 text-right">Delta Netto</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {analytics.byModel.map((m) => (
                        <tr key={m.key} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-4 font-bold text-[#0B1F42]">{m.marca}</td>
                          <td className="py-2.5 px-4 font-medium text-slate-800">{m.modello}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-[#0B1F42]">
                            {m.vendutoNetto}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-[#B00014]">
                            {m.immatricolatoTotale}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                            {formatEuro(m.fatturatoNetto)}
                          </td>
                          <td
                            className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${
                              m.deltaNetto < 0 ? 'text-[#B00014]' : 'text-emerald-700'
                            }`}
                          >
                            {formatEuro(m.deltaNetto)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* ================================================================
              TAB 3: PER VENDITORE & SEDE
          ================================================================ */}
          {activeTab === 'venditori' && (
            <div className="space-y-5">
              <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                      Classifica Venditori — Volumi, Margini, Servizi Accessori &amp; F&amp;I
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {activeCompany === 'NUOVA 4M SRL'
                        ? 'Ripartizione per canale Nuovo, Km Zero e Usato con margini, servizi accessori e penetrazione F&I.'
                        : 'Include la distinzione tra Usato in carico a DOTT.M.PALMUCCI SPA e Usato in carico a PALMUCCI SRL.'}
                    </p>
                  </div>
                  <div className="text-xs font-mono text-slate-500 tabular-nums">
                    {analytics.bySeller.length} venditori attivi
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500">
                        <th className="py-3 px-4 whitespace-nowrap">Venditore</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">Nuovo</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">KM0</th>
                        {activeCompany === 'NUOVA 4M SRL' ? (
                          <th className="py-3 px-3 text-right whitespace-nowrap">Usato</th>
                        ) : (
                          <>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Usato SPA</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap text-amber-800">
                              Usato SRL
                            </th>
                          </>
                        )}
                        <th className="py-3 px-3 text-right whitespace-nowrap">Tot. Vend.</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Fatturato Netto</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Delta Netto</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">Media Delta</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Marg. Servizi</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">F&amp;I %</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">Med.</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {analytics.bySeller.map((v) => (
                        <tr key={v.venditore} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 font-bold text-[#0B1F42] whitespace-nowrap">
                            {v.venditore}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                            {v.nuovo}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                            {v.km0}
                          </td>
                          {activeCompany === 'NUOVA 4M SRL' ? (
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                              {v.usatoTotale}
                            </td>
                          ) : (
                            <>
                              <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                                {v.usatoSpa}
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-amber-800 bg-amber-50/50">
                                {v.usatoSrl}
                              </td>
                            </>
                          )}
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-extrabold text-[#0B1F42]">
                            {v.totaleVenduto}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#0B1F42]">
                            {formatEuro(v.fatturatoNetto)}
                          </td>
                          <td
                            className={`py-3 px-4 text-right font-mono tabular-nums font-bold ${
                              v.deltaNetto < 0 ? 'text-[#B00014]' : 'text-emerald-700'
                            }`}
                          >
                            {formatEuro(v.deltaNetto)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                            {formatEuroCompact(v.mediaDelta)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                            {formatEuro(v.serviziMargine)}
                            {v.serviziCount > 0 && (
                              <span className="text-[10px] text-slate-400 font-normal ml-1">
                                ({v.serviziCount})
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-[#0B1F42]">
                            {formatPct(v.penetrazioneFiPct)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600">
                            {v.mediazioni}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Riepilogo per Sede */}
              <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                    Riepilogo per Sede
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500">
                        <th className="py-2.5 px-4">Sede</th>
                        <th className="py-2.5 px-4 text-right">Nuovo</th>
                        <th className="py-2.5 px-4 text-right">KM0</th>
                        <th className="py-2.5 px-4 text-right">Usato</th>
                        <th className="py-2.5 px-4 text-right">Tot. Venduto</th>
                        <th className="py-2.5 px-4 text-right">Immatricolato</th>
                        <th className="py-2.5 px-4 text-right">Fatturato Netto</th>
                        <th className="py-2.5 px-4 text-right">Delta Netto</th>
                        <th className="py-2.5 px-4 text-right">Marg. Servizi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {analytics.bySede.map((sd) => (
                        <tr key={sd.sede} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-4 font-bold text-[#0B1F42]">{sd.sede}</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {sd.vendutoNuovo}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {sd.vendutoKm0}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {sd.vendutoUsato}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-extrabold text-[#0B1F42]">
                            {sd.vendutoTotale}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-extrabold text-[#B00014]">
                            {sd.immatricolatoTotale}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                            {formatEuro(sd.fatturatoNetto)}
                          </td>
                          <td
                            className={`py-2.5 px-4 text-right font-mono tabular-nums font-bold ${
                              sd.deltaNetto < 0 ? 'text-[#B00014]' : 'text-emerald-700'
                            }`}
                          >
                            {formatEuro(sd.deltaNetto)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700 font-semibold">
                            {formatEuro(sd.serviziMargine)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </div>
          )}

          {/* ================================================================
              TAB 4: IMMATRICOLAZIONI & PORTAFOGLIO
          ================================================================ */}
          {activeTab === 'immatricolazioni' && (
            <div className="space-y-5">
              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
                <div className="mb-4">
                  <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                    Andamento Mensile Immatricolazioni (Nuovo Clienti + KM0 / Demo Aziendali)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Le Km Zero vendute a cliente e i veicoli Usato sono esclusi da tutte le
                    statistiche di immatricolazione.
                  </p>
                </div>
                <MonthlyComparisonChart series={analytics.monthlySeries} mode="imm_split" />
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <section className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                      Immatricolazioni e Portafoglio per Brand
                    </h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500">
                          <th className="py-2.5 px-4">Brand</th>
                          <th className="py-2.5 px-4 text-right">Nuovo Clienti</th>
                          <th className="py-2.5 px-4 text-right">KM0 Aziendali</th>
                          <th className="py-2.5 px-4 text-right">Demo Aziendali</th>
                          <th className="py-2.5 px-4 text-right">Tot. Immatricolato</th>
                          <th className="py-2.5 px-4 text-right">Nuovo da Immatricolare</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {analytics.byBrand
                          .filter((b) => b.immatricolatoTotale > 0 || b.daImmatricolare > 0)
                          .map((b) => (
                            <tr key={b.marca} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-2.5 px-4 font-bold text-[#0B1F42]">{b.marca}</td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                                {b.immatricolatoNuovo}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#B00014] font-semibold">
                                {b.immatricolatoKm0Az}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-700 font-semibold">
                                {b.immatricolatoDemoAz}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums font-extrabold text-[#0B1F42]">
                                {b.immatricolatoTotale}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums text-amber-700 font-bold">
                                {b.daImmatricolare}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* Reconciliation box for non-registration channels */}
                <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 self-start">
                  <div>
                    <h3 className="font-display text-sm font-extrabold text-[#0B1F42]">
                      Riconciliazione Volumi Esclusi
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Passaggi di proprietà gestiti nel Venduto ma esclusi dal conteggio
                      Immatricolato:
                    </p>
                  </div>

                  <div className="divide-y divide-slate-100 text-xs">
                    <div className="py-2.5 flex items-center justify-between">
                      <span className="text-slate-600">Km Zero vendute a cliente</span>
                      <span className="font-mono tabular-nums font-bold text-slate-800">
                        {analytics.km0VenduteNetto}
                      </span>
                    </div>
                    {activeCompany === 'PALMUCCI SPA' ? (
                      <>
                        <div className="py-2.5 flex items-center justify-between">
                          <span className="text-slate-600">Usato — DOTT.M.PALMUCCI SPA</span>
                          <span className="font-mono tabular-nums font-bold text-slate-800">
                            {analytics.usatoPalmucciSpaNetto}
                          </span>
                        </div>
                        <div className="py-2.5 flex items-center justify-between">
                          <span className="text-amber-800 font-semibold">Usato — PALMUCCI SRL</span>
                          <span className="font-mono tabular-nums font-bold text-amber-800">
                            {analytics.usatoPalmucciSrlNetto}
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="py-2.5 flex items-center justify-between">
                        <span className="text-slate-600">Usato</span>
                        <span className="font-mono tabular-nums font-bold text-slate-800">
                          {analytics.usatoNetto}
                        </span>
                      </div>
                    )}
                    <div className="py-2.5 flex items-center justify-between bg-slate-50 -mx-5 px-5 font-bold">
                      <span className="text-slate-700">Totale Passaggi Esclusi</span>
                      <span className="font-mono tabular-nums text-slate-900">
                        {analytics.km0VenduteNetto + analytics.usatoNetto}
                      </span>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* ================================================================
              TAB 5: SERVIZI ACCESSORI & CAMPAGNE
          ================================================================ */}
          {activeTab === 'servizi_campagne' && (
            <div className="space-y-5">
              {/* Servizi Accessori */}
              <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                      Redditività Servizi Accessori
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Estensione Garanzia, Insidea Flexy, Insidea Luxury, Insidea Shield Pack e
                      servizi personalizzati.
                    </p>
                  </div>
                  <div className="font-mono tabular-nums text-xs text-emerald-700 font-bold">
                    Margine totale: {formatEuro(analytics.serviziMargine)}
                  </div>
                </div>

                {analytics.byAccessoryService.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Nessun servizio accessorio registrato nel periodo selezionato.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500">
                          <th className="py-2.5 px-4">Servizio Accessorio</th>
                          <th className="py-2.5 px-4 text-right">Venduti</th>
                          <th className="py-2.5 px-4 text-right">Omaggio</th>
                          <th className="py-2.5 px-4 text-right">Penetrazione su Venduto</th>
                          <th className="py-2.5 px-4 text-right">Fatturato Servizi</th>
                          <th className="py-2.5 px-4 text-right">Margine Netto</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {analytics.byAccessoryService.map((sv) => (
                          <tr key={sv.nome} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-2.5 px-4 font-bold text-[#0B1F42]">{sv.nome}</td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-[#0B1F42]">
                              {sv.vendutiCount}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-500">
                              {sv.omaggioCount}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700">
                              {formatPct(sv.penetrazionePct)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                              {formatEuro(sv.totaleImporto)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums font-extrabold text-emerald-700">
                              {formatEuro(sv.totaleMargine)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-100 border-t border-slate-300 font-bold text-[#0B1F42]">
                          <td className="py-2.5 px-4">TOTALE SERVIZI ACCESSORI</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {analytics.byAccessoryService.reduce((a, b) => a + b.vendutiCount, 0)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {analytics.byAccessoryService.reduce((a, b) => a + b.omaggioCount, 0)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {formatPct(analytics.penetrazioneServiziPct)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {formatEuro(analytics.serviziTotale)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                            {formatEuro(analytics.serviziMargine)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </section>

              {/* Campagne & Ratei/Risconti */}
              <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                      Campagne Casa Madre, Premi &amp; Ratei / Risconti
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Include Nuovo clienti e Auto-immatricolazioni KM0 / Demo (esclude Usato e Km
                      Zero vendute).
                    </p>
                  </div>
                  <div className="font-mono tabular-nums text-xs text-slate-600">
                    Pratiche aperte: <strong>{analytics.contrattiCampagneAperti}</strong> · Saldate:{' '}
                    <strong className="text-emerald-700">{analytics.contrattiCampagneSaldati}</strong>
                  </div>
                </div>

                {analytics.byCampaignType.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Nessuna campagna o premio registrato nel periodo selezionato.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500">
                          <th className="py-2.5 px-4">Tipologia Campagna</th>
                          <th className="py-2.5 px-4 text-right">N° Voci</th>
                          <th className="py-2.5 px-4 text-right">Importo Previsto</th>
                          <th className="py-2.5 px-4 text-right">Incassato</th>
                          <th className="py-2.5 px-4 text-right">Da Incassare (Ratei)</th>
                          <th className="py-2.5 px-4 text-right w-44">Avanzamento Incasso</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {analytics.byCampaignType.map((c) => (
                          <tr key={c.tipologia} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-2.5 px-4 font-bold text-[#0B1F42]">{c.label}</td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                              {c.vociCount}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold">
                              {formatEuro(c.previsto)}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-emerald-700">
                              {formatEuro(c.incassato)}
                            </td>
                            <td
                              className={`py-2.5 px-4 text-right font-mono tabular-nums font-bold ${
                                c.residuo > 0 ? 'text-[#B00014]' : 'text-emerald-700'
                              }`}
                            >
                              {formatEuro(c.residuo)}
                            </td>
                            <td className="py-2.5 px-4">
                              <div className="flex items-center justify-end gap-2">
                                <div className="w-20 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-emerald-600 rounded-full"
                                    style={{
                                      width: `${Math.min(100, Math.max(0, c.incassatoPct))}%`,
                                    }}
                                  />
                                </div>
                                <span className="font-mono tabular-nums text-[11px] font-bold text-slate-700 w-11 text-right">
                                  {formatPct(c.incassatoPct)}
                                </span>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-slate-100 border-t border-slate-300 font-bold text-[#0B1F42]">
                          <td className="py-2.5 px-4">TOTALE CAMPAGNE &amp; PREMI</td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {analytics.byCampaignType.reduce((a, b) => a + b.vociCount, 0)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {formatEuro(analytics.campagnePreviste)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-700">
                            {formatEuro(analytics.campagneIncassate)}
                          </td>
                          <td
                            className={`py-2.5 px-4 text-right font-mono tabular-nums ${
                              analytics.campagneResiduo > 0 ? 'text-[#B00014]' : 'text-emerald-700'
                            }`}
                          >
                            {formatEuro(analytics.campagneResiduo)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                            {formatPct(analytics.campagneIncassatoPct)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}
        </>
      )}
        </>
      )}
    </div>
  );
};
