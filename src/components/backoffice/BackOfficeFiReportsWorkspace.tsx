import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Printer,
  RotateCcw,
  Search,
  Upload,
} from 'lucide-react';
import {
  DEFAULT_FI_ANALYTICS_FILTERS,
  computeFiFullAnalytics,
  computeFiKpiIndicesReport,
  computeFiMonthlyChannelComparison,
  computeFiSellerMonthlyReport,
  computeFiStrutturaMonthlyReport,
  exportFiFatturatoToExcel,
  exportFiKpiIndicesToExcel,
  exportFiMonthlyChannelComparisonToExcel,
  exportFiSellerMonthlyToExcel,
  exportFiStrutturaMonthlyToExcel,
  exportFiVendutoToExcel,
  extractFiAnalyticsFilterOptions,
  formatFiDateIT,
  formatFiMonthLongIT,
  getFiSaleSegmentLabel,
  printFiAnalyticsPdf,
  printFiKpiIndicesPdf,
  printFiMonthlyChannelComparisonPdf,
  printFiSellerMonthlyPdf,
  printFiStrutturaMonthlyPdf,
  type FiAnalyticsFilters,
  type FiMonthlyFatturatoPoint,
  type FiMonthlyVendutoPoint,
} from '../../services/backOfficeFiAnalyticsService';
import {
  FI_MONTH_CODES,
  FI_MONTH_NAMES_IT,
  FI_MONTH_SHORT_IT,
  FI_VENDUTO_ALL_SEGMENTS,
  subscribeBackOfficeFiHistoricalYear,
} from '../../services/backOfficeFiHistoricalService';
import { subscribeBackOfficeInsideaPractices } from '../../services/backOfficeInsideaService';
import {
  BO_FI_STRUTTURA_LABELS,
  BO_SALE_CHANNEL_LABELS,
  BO_SALE_COMPANY_META,
  BO_SALE_PAYMENT_LABELS,
  getAllowedBackOfficeSaleCompanies,
  isFiManagerUser,
  subscribeBackOfficeSales,
} from '../../services/backOfficeSalesService';
import type {
  BackOfficeFiHistoricalVendutoDoc,
  BackOfficeInsideaPracticeDoc,
  BackOfficeSaleCompany,
  BackOfficeSaleDoc,
  UserProfileDoc,
} from '../../types';
import { DealershipCompanyLogo } from '../BrandLogos';
import { BackOfficeFiHistoricalModal } from './BackOfficeFiHistoricalModal';

interface BackOfficeFiReportsWorkspaceProps {
  userProfile: UserProfileDoc;
}

type FiReportsMacroTab = 'report' | 'statistiche';
type FiReportsScopeTab = 'venduto' | 'fatturato';
type VendutoReportSubView =
  | 'venditore_mese'
  | 'canale_yoy'
  | 'struttura_mese'
  | 'indici_pvr_fpr_ipp'
  | 'analitico';
type FatturatoReportSubView = 'combinato' | 'finanziamenti' | 'insidea';
type IndicesSellerMetricMode = 'PVR' | 'FPR' | 'IPP' | 'COMPLETO';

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

const ReportExportActions: React.FC<{
  onExcel: () => void;
  onPdf: () => void;
}> = ({ onExcel, onPdf }) => (
  <div className="inline-flex items-center gap-1.5 shrink-0">
    <button
      type="button"
      onClick={onExcel}
      title="Esporta report in formato Excel (.xlsx)"
      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap shrink-0"
    >
      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
      <span>Excel</span>
    </button>
    <button
      type="button"
      onClick={onPdf}
      title="Genera e scarica report in formato PDF"
      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 hover:border-slate-300 text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap shrink-0"
    >
      <Printer className="w-3.5 h-3.5 text-[#B00014]" />
      <span>PDF</span>
    </button>
  </div>
);

// ============================================================================
// Responsive SVG Monthly Chart — Statistiche Venduto F&I
// ============================================================================
const FiVendutoMonthlyChart: React.FC<{
  series: FiMonthlyVendutoPoint[];
}> = ({ series }) => {
  const [metric, setMetric] = useState<'pratiche' | 'margini'>('pratiche');
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);
  const visible = series.slice(-12);

  if (visible.length === 0) {
    return (
      <div className="py-12 text-center text-xs text-slate-500">
        Nessun dato mensile Venduto F&amp;I nel periodo selezionato.
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...visible.map((pt) =>
      metric === 'pratiche'
        ? Math.max(pt.contrattiTotaliVenduto, pt.praticheFi, 1)
        : Math.max(pt.margineNetto, 1)
    )
  );
  const rawStep = maxVal / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(Math.max(rawStep, 1))));
  const step = Math.max(1, Math.ceil(rawStep / magnitude) * magnitude);
  const yMax = step * 4;
  const gridTicks = [0, 1, 2, 3, 4].map((i) => step * i);

  const chartH = 224;
  const padT = 18;
  const padB = 34;
  const padL = metric === 'margini' ? 62 : 38;
  const padR = 16;
  const plotH = chartH - padT - padB;
  const slotW = Math.max(60, Math.floor(780 / Math.max(visible.length, 1)));
  const svgW = Math.max(560, padL + padR + visible.length * slotW);

  const activePoint =
    visible.find((p) => p.month === hoveredMonth) || visible[visible.length - 1];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
          {metric === 'pratiche' ? (
            <>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-3 h-2.5 rounded-xs bg-slate-300" aria-hidden="true" />
                Contratti Venduto Totali
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-3 h-2.5 rounded-xs bg-[#0B1F42]" aria-hidden="true" />
                Pratiche F&amp;I
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-3 h-2.5 rounded-xs bg-[#B00014]" aria-hidden="true" />
                Finanziamenti Registrati
              </span>
            </>
          ) : (
            <span className="inline-flex items-center gap-1.5 font-medium">
              <span className="w-3 h-2.5 rounded-xs bg-[#0B1F42]" aria-hidden="true" />
              Margine Netto F&amp;I Venduto (€)
            </span>
          )}
        </div>

        <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
          <button
            type="button"
            onClick={() => setMetric('pratiche')}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              metric === 'pratiche'
                ? 'bg-white text-[#0B1F42] shadow-xs'
                : 'text-slate-600 hover:text-[#0B1F42]'
            }`}
          >
            Pratiche &amp; Penetrazione
          </button>
          <button
            type="button"
            onClick={() => setMetric('margini')}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              metric === 'margini'
                ? 'bg-white text-[#0B1F42] shadow-xs'
                : 'text-slate-600 hover:text-[#0B1F42]'
            }`}
          >
            Margine Netto (€)
          </button>
        </div>
      </div>

      {activePoint && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2">
          <span className="font-bold text-[#0B1F42]">{activePoint.label}</span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span>
            Venduto tot.: <strong>{activePoint.contrattiTotaliVenduto}</strong>
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span>
            F&amp;I: <strong className="text-[#0B1F42]">{activePoint.praticheFi}</strong> (
            <strong className="text-[#B00014]">{formatPct(activePoint.penetrazionePct)}</strong>)
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span>
            Volume: <strong>{formatEuroCompact(activePoint.volumeFinanziato)}</strong>
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span>
            Margine: <strong className="text-emerald-700">{formatEuro(activePoint.margineNetto)}</strong>
          </span>
        </div>
      )}

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgW} ${chartH}`}
          className="w-full min-w-[540px] h-[224px] select-none"
          role="img"
          aria-label="Andamento mensile Venduto F&I"
        >
          {gridTicks.map((tick) => {
            const y = padT + plotH - (tick / yMax) * plotH;
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  x2={svgW - padR}
                  y1={y}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeWidth="1"
                  strokeDasharray={tick === 0 ? undefined : '3 3'}
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono"
                >
                  {metric === 'margini' ? formatEuroCompact(tick) : tick}
                </text>
              </g>
            );
          })}

          {visible.map((pt, idx) => {
            const slotX = padL + idx * slotW;
            const centerX = slotX + slotW / 2;
            const isHovered = activePoint?.month === pt.month;

            if (metric === 'pratiche') {
              const barW = Math.min(14, Math.floor((slotW - 18) / 3));
              const hTot = (pt.contrattiTotaliVenduto / yMax) * plotH;
              const hFi = (pt.praticheFi / yMax) * plotH;
              const hReg = (pt.registrateFi / yMax) * plotH;
              const baseX = centerX - (barW * 3 + 4) / 2;

              return (
                <g
                  key={pt.month}
                  onMouseEnter={() => setHoveredMonth(pt.month)}
                  className="cursor-pointer"
                >
                  {isHovered && (
                    <rect
                      x={slotX + 3}
                      y={padT - 4}
                      width={slotW - 6}
                      height={plotH + 8}
                      rx={6}
                      fill="#F1F5F9"
                    />
                  )}
                  <rect
                    x={baseX}
                    y={padT + plotH - hTot}
                    width={barW}
                    height={Math.max(hTot, 0)}
                    rx={2}
                    fill="#CBD5E1"
                  />
                  <rect
                    x={baseX + barW + 2}
                    y={padT + plotH - hFi}
                    width={barW}
                    height={Math.max(hFi, 0)}
                    rx={2}
                    fill="#0B1F42"
                  />
                  <rect
                    x={baseX + (barW + 2) * 2}
                    y={padT + plotH - hReg}
                    width={barW}
                    height={Math.max(hReg, 0)}
                    rx={2}
                    fill="#B00014"
                  />
                  <text
                    x={centerX}
                    y={chartH - 12}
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

            const barW = Math.min(28, slotW - 22);
            const hMarg = (Math.max(0, pt.margineNetto) / yMax) * plotH;
            return (
              <g
                key={pt.month}
                onMouseEnter={() => setHoveredMonth(pt.month)}
                className="cursor-pointer"
              >
                {isHovered && (
                  <rect
                    x={slotX + 3}
                    y={padT - 4}
                    width={slotW - 6}
                    height={plotH + 8}
                    rx={6}
                    fill="#F1F5F9"
                  />
                )}
                <rect
                  x={centerX - barW / 2}
                  y={padT + plotH - hMarg}
                  width={barW}
                  height={Math.max(hMarg, 0)}
                  rx={3}
                  fill="#0B1F42"
                />
                <text
                  x={centerX}
                  y={chartH - 12}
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
// Responsive SVG Monthly Chart — Statistiche Fatturato F&I + Insidea
// ============================================================================
const FiFatturatoMonthlyChart: React.FC<{
  series: FiMonthlyFatturatoPoint[];
}> = ({ series }) => {
  const [metric, setMetric] = useState<'margini' | 'pratiche'>('margini');
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);
  const visible = series.slice(-12);

  if (visible.length === 0) {
    return (
      <div className="py-12 text-center text-xs text-slate-500">
        Nessuna liquidazione o attivazione Insidea nel periodo selezionato.
      </div>
    );
  }

  const maxVal = Math.max(
    1,
    ...visible.map((pt) =>
      metric === 'margini'
        ? Math.max(pt.totaleConsolidatoFi, pt.margineFinanziamenti, pt.provvigioniInsidea, 1)
        : Math.max(pt.praticheLiquidate, pt.praticheInsidea, 1)
    )
  );
  const rawStep = maxVal / 4;
  const magnitude = Math.pow(10, Math.floor(Math.log10(Math.max(rawStep, 1))));
  const step = Math.max(1, Math.ceil(rawStep / magnitude) * magnitude);
  const yMax = step * 4;
  const gridTicks = [0, 1, 2, 3, 4].map((i) => step * i);

  const chartH = 224;
  const padT = 18;
  const padB = 34;
  const padL = metric === 'margini' ? 62 : 38;
  const padR = 16;
  const plotH = chartH - padT - padB;
  const slotW = Math.max(60, Math.floor(780 / Math.max(visible.length, 1)));
  const svgW = Math.max(560, padL + padR + visible.length * slotW);

  const activePoint =
    visible.find((p) => p.month === hoveredMonth) || visible[visible.length - 1];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
          {metric === 'margini' ? (
            <>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-3 h-2.5 rounded-xs bg-[#0B1F42]" aria-hidden="true" />
                Margine Finanziamenti Liquidati
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-3 h-2.5 rounded-xs bg-emerald-600" aria-hidden="true" />
                Provvigioni Nette Insidea
              </span>
            </>
          ) : (
            <>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-3 h-2.5 rounded-xs bg-[#0B1F42]" aria-hidden="true" />
                Pratiche Liquidate
              </span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                <span className="w-3 h-2.5 rounded-xs bg-emerald-600" aria-hidden="true" />
                Pratiche Insidea Attivate
              </span>
            </>
          )}
        </div>

        <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
          <button
            type="button"
            onClick={() => setMetric('margini')}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              metric === 'margini'
                ? 'bg-white text-[#0B1F42] shadow-xs'
                : 'text-slate-600 hover:text-[#0B1F42]'
            }`}
          >
            Margini F&amp;I + Insidea
          </button>
          <button
            type="button"
            onClick={() => setMetric('pratiche')}
            className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              metric === 'pratiche'
                ? 'bg-white text-[#0B1F42] shadow-xs'
                : 'text-slate-600 hover:text-[#0B1F42]'
            }`}
          >
            Numero Pratiche
          </button>
        </div>
      </div>

      {activePoint && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono tabular-nums text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2">
          <span className="font-bold text-[#0B1F42]">{activePoint.label}</span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span>
            Liquidate: <strong>{activePoint.praticheLiquidate}</strong> ({formatEuroCompact(activePoint.volumeLiquidato)})
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span>
            Margine Fin.: <strong className="text-[#0B1F42]">{formatEuro(activePoint.margineFinanziamenti)}</strong>
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span>
            Provv. Insidea ({activePoint.praticheInsidea}):{' '}
            <strong className="text-emerald-700">{formatEuro(activePoint.provvigioniInsidea)}</strong>
          </span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span>
            Consolidato:{' '}
            <strong className="text-[#B00014]">{formatEuro(activePoint.totaleConsolidatoFi)}</strong>
          </span>
        </div>
      )}

      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${svgW} ${chartH}`}
          className="w-full min-w-[540px] h-[224px] select-none"
          role="img"
          aria-label="Andamento mensile Fatturato F&I e Insidea"
        >
          {gridTicks.map((tick) => {
            const y = padT + plotH - (tick / yMax) * plotH;
            return (
              <g key={tick}>
                <line
                  x1={padL}
                  x2={svgW - padR}
                  y1={y}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeWidth="1"
                  strokeDasharray={tick === 0 ? undefined : '3 3'}
                />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono"
                >
                  {metric === 'margini' ? formatEuroCompact(tick) : tick}
                </text>
              </g>
            );
          })}

          {visible.map((pt, idx) => {
            const slotX = padL + idx * slotW;
            const centerX = slotX + slotW / 2;
            const isHovered = activePoint?.month === pt.month;

            if (metric === 'margini') {
              const barW = Math.min(28, slotW - 22);
              const hFin = (Math.max(0, pt.margineFinanziamenti) / yMax) * plotH;
              const hIns = (Math.max(0, pt.provvigioniInsidea) / yMax) * plotH;
              const yFin = padT + plotH - hFin;
              const yIns = yFin - hIns;

              return (
                <g
                  key={pt.month}
                  onMouseEnter={() => setHoveredMonth(pt.month)}
                  className="cursor-pointer"
                >
                  {isHovered && (
                    <rect
                      x={slotX + 3}
                      y={padT - 4}
                      width={slotW - 6}
                      height={plotH + 8}
                      rx={6}
                      fill="#F1F5F9"
                    />
                  )}
                  <rect
                    x={centerX - barW / 2}
                    y={yFin}
                    width={barW}
                    height={Math.max(hFin, 0)}
                    rx={hIns > 0 ? 0 : 3}
                    fill="#0B1F42"
                  />
                  {hIns > 0 && (
                    <rect
                      x={centerX - barW / 2}
                      y={yIns}
                      width={barW}
                      height={Math.max(hIns, 0)}
                      rx={3}
                      fill="#059669"
                    />
                  )}
                  <text
                    x={centerX}
                    y={chartH - 12}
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

            const barW = Math.min(18, Math.floor((slotW - 18) / 2));
            const hLiq = (pt.praticheLiquidate / yMax) * plotH;
            const hIns = (pt.praticheInsidea / yMax) * plotH;
            const baseX = centerX - (barW * 2 + 3) / 2;

            return (
              <g
                key={pt.month}
                onMouseEnter={() => setHoveredMonth(pt.month)}
                className="cursor-pointer"
              >
                {isHovered && (
                  <rect
                    x={slotX + 3}
                    y={padT - 4}
                    width={slotW - 6}
                    height={plotH + 8}
                    rx={6}
                    fill="#F1F5F9"
                  />
                )}
                <rect
                  x={baseX}
                  y={padT + plotH - hLiq}
                  width={barW}
                  height={Math.max(hLiq, 0)}
                  rx={2}
                  fill="#0B1F42"
                />
                <rect
                  x={baseX + barW + 3}
                  y={padT + plotH - hIns}
                  width={barW}
                  height={Math.max(hIns, 0)}
                  rx={2}
                  fill="#059669"
                />
                <text
                  x={centerX}
                  y={chartH - 12}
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
// Main Workspace Component
// ============================================================================
export const BackOfficeFiReportsWorkspace: React.FC<BackOfficeFiReportsWorkspaceProps> = ({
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
  const [insideaPractices, setInsideaPractices] = useState<BackOfficeInsideaPracticeDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Two-level navigation requested by user:
  // Macro: Report | Statistiche -> each split into Venduto | Fatturato
  const [macroTab, setMacroTab] = useState<FiReportsMacroTab>('report');
  const [scopeTab, setScopeTab] = useState<FiReportsScopeTab>('venduto');
  const [vendutoReportView, setVendutoReportView] =
    useState<VendutoReportSubView>('venditore_mese');
  const [fatturatoReportView, setFatturatoReportView] =
    useState<FatturatoReportSubView>('combinato');
  const [filters, setFilters] = useState<FiAnalyticsFilters>(DEFAULT_FI_ANALYTICS_FILTERS);

  // Annual matrix reports state (Venditore/Mese, Canale/Mese vs Anno Precedente, Indici PVR/FPR/IPP)
  const [matrixYear, setMatrixYear] = useState<number>(() => new Date().getFullYear());
  const [ytdCutoffMonth, setYtdCutoffMonth] = useState<string>(() =>
    String(new Date().getMonth() + 1).padStart(2, '0')
  );
  const [sellerMatrixMode, setSellerMatrixMode] = useState<'MARGINE' | 'PRATICHE'>('MARGINE');
  const [strutturaMatrixMode, setStrutturaMatrixMode] = useState<'MARGINE' | 'PRATICHE'>('MARGINE');
  const [yoyMetricMode, setYoyMetricMode] = useState<'MARGINE' | 'PRATICHE'>('MARGINE');
  const [yoySummaryScope, setYoySummaryScope] = useState<'YTD' | 'ANNO'>('YTD');
  const [indicesSellerMetric, setIndicesSellerMetric] = useState<IndicesSellerMetricMode>('PVR');
  const [prevYearHistoricalDoc, setPrevYearHistoricalDoc] =
    useState<BackOfficeFiHistoricalVendutoDoc | null>(null);
  const [historicalModalOpen, setHistoricalModalOpen] = useState(false);
  const [historicalFeedback, setHistoricalFeedback] = useState<string | null>(null);

  const canManageHistorical = useMemo(() => isFiManagerUser(userProfile), [userProfile]);

  const isNuova4m = activeCompany === 'NUOVA 4M SRL';

  useEffect(() => {
    if (allowedCompanies.length > 0 && !allowedCompanies.includes(activeCompany)) {
      setActiveCompany(allowedCompanies[0]);
    }
  }, [allowedCompanies, activeCompany]);

  useEffect(() => {
    if (
      activeCompany === 'NUOVA 4M SRL' &&
      (filters.canale === 'IMPERDIBILI' || filters.canale === 'STOCK_LOCATOR')
    ) {
      setFilters((p) => ({ ...p, canale: 'ALL' }));
    }
  }, [activeCompany, filters.canale]);

  // Sync matrixYear when user picks a specific year in the global filter bar
  useEffect(() => {
    if (filters.periodMode === 'YEAR' && /^\d{4}$/.test(filters.year)) {
      setMatrixYear(Number(filters.year));
    }
  }, [filters.periodMode, filters.year]);

  // Auto-adjust default YTD cutoff month when switching analysis year
  useEffect(() => {
    const now = new Date();
    if (matrixYear === now.getFullYear()) {
      setYtdCutoffMonth(String(now.getMonth() + 1).padStart(2, '0'));
    } else {
      setYtdCutoffMonth('12');
    }
  }, [matrixYear]);

  // Real-time subscription to saved previous-year historical comparison data
  useEffect(() => {
    const prevYear = matrixYear - 1;
    const unsub = subscribeBackOfficeFiHistoricalYear(
      activeCompany,
      prevYear,
      (docData) => setPrevYearHistoricalDoc(docData),
      (err) => setLoadError(err.message || `Errore caricamento storico ${prevYear}.`)
    );
    return () => unsub();
  }, [activeCompany, matrixYear]);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    let salesReady = false;
    let insideaReady = false;
    const checkDone = () => {
      if (salesReady && insideaReady) setLoading(false);
    };

    const unsubSales = subscribeBackOfficeSales(
      activeCompany,
      (items) => {
        setSales(items);
        salesReady = true;
        checkDone();
      },
      (err) => {
        setLoadError(err.message || 'Errore nel caricamento dati F&I.');
        salesReady = true;
        checkDone();
      }
    );

    const unsubInsidea = subscribeBackOfficeInsideaPractices(
      activeCompany,
      (items) => {
        setInsideaPractices(items);
        insideaReady = true;
        checkDone();
      },
      (err) => {
        setLoadError(err.message || 'Errore nel caricamento pratiche Insidea.');
        insideaReady = true;
        checkDone();
      }
    );

    return () => {
      unsubSales();
      unsubInsidea();
    };
  }, [activeCompany]);

  const filterOptions = useMemo(
    () => extractFiAnalyticsFilterOptions(sales, insideaPractices),
    [sales, insideaPractices]
  );

  const analytics = useMemo(
    () => computeFiFullAnalytics(sales, insideaPractices, filters),
    [sales, insideaPractices, filters]
  );

  const availableMatrixYears = useMemo(() => {
    const curY = new Date().getFullYear();
    const set = new Set<number>([curY - 1, curY, curY + 1]);
    for (const yStr of filterOptions.years) {
      const yNum = Number(yStr);
      if (Number.isFinite(yNum) && yNum >= 2018 && yNum <= 2100) set.add(yNum);
    }
    set.add(matrixYear);
    return Array.from(set).sort((a, b) => b - a);
  }, [filterOptions.years, matrixYear]);

  const sellerMonthlyReport = useMemo(
    () => computeFiSellerMonthlyReport(sales, matrixYear, filters, ytdCutoffMonth),
    [sales, matrixYear, filters, ytdCutoffMonth]
  );

  const channelComparisonReport = useMemo(
    () =>
      computeFiMonthlyChannelComparison(
        sales,
        matrixYear,
        prevYearHistoricalDoc,
        filters,
        ytdCutoffMonth,
        activeCompany
      ),
    [sales, matrixYear, prevYearHistoricalDoc, filters, ytdCutoffMonth, activeCompany]
  );

  const kpiIndicesReport = useMemo(
    () => computeFiKpiIndicesReport(sales, matrixYear, filters, ytdCutoffMonth),
    [sales, matrixYear, filters, ytdCutoffMonth]
  );

  const strutturaMonthlyReport = useMemo(
    () => computeFiStrutturaMonthlyReport(sales, matrixYear, filters, ytdCutoffMonth),
    [sales, matrixYear, filters, ytdCutoffMonth]
  );

  const companyMeta = BO_SALE_COMPANY_META[activeCompany];

  const periodLabel = useMemo(() => {
    if (filters.periodMode === 'YEAR' && filters.year !== 'ALL') {
      return `Anno ${filters.year}`;
    }
    if (filters.periodMode === 'MONTH' && filters.month !== 'ALL') {
      return formatFiMonthLongIT(filters.month);
    }
    if (filters.periodMode === 'RANGE' && (filters.dateFrom || filters.dateTo)) {
      return `${filters.dateFrom ? formatFiDateIT(filters.dateFrom) : 'Inizio'} — ${
        filters.dateTo ? formatFiDateIT(filters.dateTo) : 'Oggi'
      }`;
    }
    return 'Tutti i periodi';
  }, [filters]);

  const hasActiveFilters = useMemo(
    () =>
      filters.periodMode !== 'ALL' ||
      filters.canale !== 'ALL' ||
      filters.finanziaria !== 'ALL' ||
      filters.struttura !== 'ALL' ||
      filters.venditore !== 'ALL' ||
      filters.sede !== 'ALL' ||
      filters.statoRegistrazioneVenduto !== 'ALL' ||
      filters.soloConScostamento ||
      filters.search.trim().length > 0,
    [filters]
  );

  const handleResetFilters = () => {
    setFilters(DEFAULT_FI_ANALYTICS_FILTERS);
  };

  const opName = userProfile.displayName || userProfile.email || 'F&I Manager';

  const handleExportExcel = () => {
    if (macroTab === 'report' && scopeTab === 'venduto') {
      if (vendutoReportView === 'venditore_mese') {
        exportFiSellerMonthlyToExcel(activeCompany, sellerMonthlyReport);
        return;
      }
      if (vendutoReportView === 'canale_yoy') {
        exportFiMonthlyChannelComparisonToExcel(activeCompany, channelComparisonReport);
        return;
      }
      if (vendutoReportView === 'struttura_mese') {
        exportFiStrutturaMonthlyToExcel(activeCompany, strutturaMonthlyReport);
        return;
      }
      if (vendutoReportView === 'indici_pvr_fpr_ipp') {
        exportFiKpiIndicesToExcel(activeCompany, kpiIndicesReport);
        return;
      }
    }
    if (scopeTab === 'venduto') {
      exportFiVendutoToExcel(activeCompany, analytics.venduto, periodLabel);
    } else {
      exportFiFatturatoToExcel(
        activeCompany,
        analytics.fatturato,
        periodLabel,
        macroTab === 'report' ? fatturatoReportView : 'combinato'
      );
    }
  };

  const handlePrintPdf = () => {
    if (macroTab === 'report' && scopeTab === 'venduto') {
      if (vendutoReportView === 'venditore_mese') {
        printFiSellerMonthlyPdf(activeCompany, sellerMonthlyReport, opName);
        return;
      }
      if (vendutoReportView === 'canale_yoy') {
        printFiMonthlyChannelComparisonPdf(
          activeCompany,
          channelComparisonReport,
          yoyMetricMode,
          opName
        );
        return;
      }
      if (vendutoReportView === 'struttura_mese') {
        printFiStrutturaMonthlyPdf(activeCompany, strutturaMonthlyReport, opName);
        return;
      }
      if (vendutoReportView === 'indici_pvr_fpr_ipp') {
        printFiKpiIndicesPdf(activeCompany, kpiIndicesReport, opName);
        return;
      }
    }
    printFiAnalyticsPdf({
      company: activeCompany,
      scope: scopeTab,
      viewKind: macroTab,
      periodLabel,
      analytics,
      fatturatoSubset:
        macroTab === 'report' && scopeTab === 'fatturato' ? fatturatoReportView : 'combinato',
    });
  };

  const currentSectionTitle =
    macroTab === 'report'
      ? scopeTab === 'venduto'
        ? `Report Venduto F&I — ${companyMeta.shortLabel}`
        : `Report Fatturato & Liquidazioni — ${companyMeta.shortLabel}`
      : scopeTab === 'venduto'
        ? `Statistiche Venduto F&I — ${companyMeta.shortLabel}`
        : `Statistiche Fatturato, Liquidazioni & Insidea — ${companyMeta.shortLabel}`;

  const currentSectionDesc =
    macroTab === 'report'
      ? scopeTab === 'venduto'
        ? 'Elenco analitico dei finanziamenti acquisiti nel Venduto per data contratto, con stato registrazione F&I, finanziaria, struttura, importo, servizi e margine netto.'
        : 'Elenco completo delle liquidazioni finanziamenti per data liquidazione (con protocollo, check scostamenti e scadenza VGF/Maxirata/Riscatto) e registro attivazioni & provvigioni Insidea.'
      : scopeTab === 'venduto'
        ? 'Analisi statistica della penetrazione finanziaria sul venduto veicoli, andamento mensile, quote per finanziaria e struttura, classifica venditori e incidenza dei servizi abbinati.'
        : 'Analisi statistica del fatturato consolidato F&I: margini liquidati per finanziaria, andamento mensile Liquidazioni + Insidea, performance venditori, dettaglio Flexy Omaggio e scadenze portafoglio.';

  return (
    <div className="max-w-[1640px] mx-auto space-y-5">
      {/* Executive Header & Two-Level Switcher (Report / Statistiche -> Venduto / Fatturato) */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="text-xs font-medium text-slate-500">
              2° Gestione Finanziamenti F.&amp;I. Manager <span aria-hidden="true">/</span> d)
              Report &amp; Statistiche <span aria-hidden="true">·</span> {periodLabel}
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight">
              {currentSectionTitle}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed">
              {currentSectionDesc}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {allowedCompanies.length > 1 && (
              <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
                {allowedCompanies.map((comp) => (
                  <button
                    key={comp}
                    type="button"
                    onClick={() => setActiveCompany(comp)}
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
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-emerald-700" />
              <span>Esporta Excel</span>
            </button>

            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#B00014] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Stampa PDF</span>
            </button>
          </div>
        </div>

        {/* Dedicated Dual-Axis Selector: [Report | Statistiche] x [Venduto | Fatturato] */}
        <div className="pt-4 border-t border-slate-100 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            {/* Level 1: Report vs Statistiche */}
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setMacroTab('report')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  macroTab === 'report'
                    ? 'bg-[#0B1F42] text-white'
                    : 'text-slate-600 hover:text-[#0B1F42]'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Report</span>
              </button>
              <button
                type="button"
                onClick={() => setMacroTab('statistiche')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  macroTab === 'statistiche'
                    ? 'bg-[#0B1F42] text-white'
                    : 'text-slate-600 hover:text-[#0B1F42]'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Statistiche</span>
              </button>
            </div>

            <span className="hidden sm:inline text-slate-300 text-sm" aria-hidden="true">
              /
            </span>

            {/* Level 2: Venduto vs Fatturato */}
            <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => setScopeTab('venduto')}
                className={`px-4 py-2 rounded-lg text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  scopeTab === 'venduto'
                    ? 'bg-[#B00014] text-white'
                    : 'text-slate-600 hover:text-[#0B1F42]'
                }`}
              >
                {macroTab === 'report' ? 'Report Venduto' : 'Statistiche Venduto'}
              </button>
              <button
                type="button"
                onClick={() => setScopeTab('fatturato')}
                className={`px-4 py-2 rounded-lg text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  scopeTab === 'fatturato'
                    ? 'bg-[#B00014] text-white'
                    : 'text-slate-600 hover:text-[#0B1F42]'
                }`}
              >
                {macroTab === 'report' ? 'Report Fatturato' : 'Statistiche Fatturato'}
              </button>
            </div>
          </div>

          <div className="text-xs font-mono tabular-nums text-slate-500">
            {scopeTab === 'venduto' ? (
              <>
                {analytics.venduto.kpis.praticheFiTotali} pratiche F&amp;I{' '}
                <span aria-hidden="true">·</span> Penetrazione{' '}
                <strong className="text-[#0B1F42]">
                  {formatPct(analytics.venduto.kpis.penetrazioneFiPct)}
                </strong>
              </>
            ) : (
              <>
                {analytics.fatturato.kpis.praticheLiquidate} liquidazioni{' '}
                <span aria-hidden="true">·</span> {analytics.fatturato.kpis.praticheInsideaCount}{' '}
                Insidea <span aria-hidden="true">·</span> Consolidato{' '}
                <strong className="text-[#0B1F42]">
                  {formatEuro(analytics.fatturato.kpis.totaleConsolidatoFi)}
                </strong>
              </>
            )}
          </div>
        </div>
      </section>

      {/* Filters Toolbar */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3">
          {/* Period Mode */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Periodo ({scopeTab === 'venduto' ? 'Data Contratto' : 'Data Liquidazione / Attiv.'})
            </label>
            <select
              value={filters.periodMode}
              onChange={(e) => {
                const nextMode = e.target.value as FiAnalyticsFilters['periodMode'];
                setFilters((prev) => ({
                  ...prev,
                  periodMode: nextMode,
                  year:
                    nextMode === 'YEAR' && prev.year === 'ALL'
                      ? filterOptions.years[0] || 'ALL'
                      : prev.year,
                  month:
                    nextMode === 'MONTH' && prev.month === 'ALL'
                      ? filterOptions.months[0] || 'ALL'
                      : prev.month,
                }));
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-[#0B1F42] focus:bg-white focus:border-[#0B1F42] focus:outline-none"
            >
              <option value="ALL">Tutti i periodi</option>
              <option value="YEAR">Per anno</option>
              <option value="MONTH">Singolo mese</option>
              <option value="RANGE">Intervallo date</option>
            </select>
          </div>

          {filters.periodMode === 'YEAR' && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Anno</label>
              <select
                value={filters.year}
                onChange={(e) => setFilters((p) => ({ ...p, year: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-[#0B1F42] focus:bg-white focus:border-[#0B1F42] focus:outline-none"
              >
                <option value="ALL">Tutti gli anni</option>
                {filterOptions.years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
          )}

          {filters.periodMode === 'MONTH' && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Mese</label>
              <select
                value={filters.month}
                onChange={(e) => setFilters((p) => ({ ...p, month: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-[#0B1F42] focus:bg-white focus:border-[#0B1F42] focus:outline-none"
              >
                <option value="ALL">Tutti i mesi</option>
                {filterOptions.months.map((m) => (
                  <option key={m} value={m}>
                    {formatFiMonthLongIT(m)}
                  </option>
                ))}
              </select>
            </div>
          )}

          {filters.periodMode === 'RANGE' && (
            <>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Dal</label>
                <input
                  type="date"
                  value={filters.dateFrom}
                  onChange={(e) => setFilters((p) => ({ ...p, dateFrom: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-mono text-[#0B1F42] focus:bg-white focus:border-[#0B1F42] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Al</label>
                <input
                  type="date"
                  value={filters.dateTo}
                  onChange={(e) => setFilters((p) => ({ ...p, dateTo: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-mono text-[#0B1F42] focus:bg-white focus:border-[#0B1F42] focus:outline-none"
                />
              </div>
            </>
          )}

          {/* Finanziaria */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Finanziaria
            </label>
            <select
              value={filters.finanziaria}
              onChange={(e) => setFilters((p) => ({ ...p, finanziaria: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-[#0B1F42] focus:bg-white focus:border-[#0B1F42] focus:outline-none"
            >
              <option value="ALL">Tutte le finanziarie</option>
              {filterOptions.finanziarie.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          {/* Struttura */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Struttura</label>
            <select
              value={filters.struttura}
              onChange={(e) =>
                setFilters((p) => ({
                  ...p,
                  struttura: e.target.value as FiAnalyticsFilters['struttura'],
                }))
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-[#0B1F42] focus:bg-white focus:border-[#0B1F42] focus:outline-none"
            >
              <option value="ALL">Tutte le strutture</option>
              {Object.entries(BO_FI_STRUTTURA_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {/* Canale */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Canale Vendita
            </label>
            <select
              value={filters.canale}
              onChange={(e) =>
                setFilters((p) => ({
                  ...p,
                  canale: e.target.value as FiAnalyticsFilters['canale'],
                }))
              }
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-[#0B1F42] focus:bg-white focus:border-[#0B1F42] focus:outline-none"
            >
              <option value="ALL">Tutti i canali</option>
              <option value="NUOVO">Nuovo</option>
              <option value="KM0">Km Zero</option>
              {!isNuova4m && <option value="IMPERDIBILI">Imperdibili</option>}
              {!isNuova4m && <option value="STOCK_LOCATOR">Stock Locator</option>}
              <option value="USATO">Usato</option>
            </select>
          </div>

          {/* Venditore */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">Venditore</label>
            <select
              value={filters.venditore}
              onChange={(e) => setFilters((p) => ({ ...p, venditore: e.target.value }))}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-[#0B1F42] focus:bg-white focus:border-[#0B1F42] focus:outline-none"
            >
              <option value="ALL">Tutti i venditori</option>
              {filterOptions.venditori.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Second Filter Row: Search + Context Filters + Reset */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[240px]">
            <div className="relative flex-1 max-w-md min-w-[220px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value }))}
                placeholder="Cerca cliente, contratto, protocollo, targa, finanziaria..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-[#0B1F42] focus:bg-white focus:border-[#0B1F42] focus:outline-none"
              />
            </div>

            {filterOptions.sedi.length > 1 && (
              <select
                value={filters.sede}
                onChange={(e) => setFilters((p) => ({ ...p, sede: e.target.value }))}
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-[#0B1F42] focus:bg-white focus:border-[#0B1F42] focus:outline-none"
              >
                <option value="ALL">Tutte le sedi</option>
                {filterOptions.sedi.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}

            {scopeTab === 'venduto' ? (
              <select
                value={filters.statoRegistrazioneVenduto}
                onChange={(e) =>
                  setFilters((p) => ({
                    ...p,
                    statoRegistrazioneVenduto: e.target
                      .value as FiAnalyticsFilters['statoRegistrazioneVenduto'],
                  }))
                }
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-[#0B1F42] focus:bg-white focus:border-[#0B1F42] focus:outline-none"
              >
                <option value="ALL">Tutti gli stati F&amp;I</option>
                <option value="REGISTRATO">Solo Finanziamenti Registrati</option>
                <option value="DA_REGISTRARE">Solo Da Registrare</option>
              </select>
            ) : (
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={filters.soloConScostamento}
                  onChange={(e) =>
                    setFilters((p) => ({ ...p, soloConScostamento: e.target.checked }))
                  }
                  className="rounded border-slate-300 text-[#B00014] focus:ring-[#B00014]"
                />
                <span>Solo liquidazioni con scostamento importo</span>
              </label>
            )}
          </div>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:text-[#B00014] hover:border-red-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Azzera filtri</span>
            </button>
          )}
        </div>
      </section>

      {loadError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-[#B00014] shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="bg-white border border-slate-200 rounded-2xl p-5 h-28 animate-pulse"
              >
                <div className="h-3 w-28 bg-slate-200 rounded mb-3" />
                <div className="h-7 w-36 bg-slate-200 rounded mb-2" />
                <div className="h-3 w-44 bg-slate-100 rounded" />
              </div>
            ))}
          </div>
          <div className="bg-white border border-slate-200 rounded-2xl p-6 h-64 animate-pulse" />
        </div>
      ) : (
        <>
          {/* =================================================================
              KPI SUMMARY STRIP (4 Columns — Venduto or Fatturato)
             ================================================================= */}
          {scopeTab === 'venduto' ? (
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1.5">
                <div className="text-xs font-medium text-slate-500">
                  Pratiche F&amp;I &amp; Penetrazione
                </div>
                <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42]">
                  {analytics.venduto.kpis.praticheFiTotali}{' '}
                  <span className="text-base font-bold text-[#B00014]">
                    ({formatPct(analytics.venduto.kpis.penetrazioneFiPct)})
                  </span>
                </div>
                <div className="text-xs text-slate-500 font-mono tabular-nums">
                  Su {analytics.venduto.kpis.contrattiTotaliVenduto} contratti ·{' '}
                  {analytics.venduto.kpis.praticheRegistrate} reg. ·{' '}
                  {analytics.venduto.kpis.praticheDaRegistrare} da reg.
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1.5">
                <div className="text-xs font-medium text-slate-500">Volume Finanziato Venduto</div>
                <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42]">
                  {formatEuroCompact(analytics.venduto.kpis.volumeFinanziatoTotale)}
                </div>
                <div className="text-xs text-slate-500 font-mono tabular-nums">
                  Ticket medio: {formatEuro(analytics.venduto.kpis.ticketMedioFinanziato)}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1.5">
                <div className="text-xs font-medium text-slate-500">Margine Netto F&amp;I Stimato</div>
                <div className="font-mono tabular-nums text-2xl font-extrabold text-emerald-700">
                  {formatEuro(analytics.venduto.kpis.margineNettoTotale)}
                </div>
                <div className="text-xs text-slate-500 font-mono tabular-nums">
                  Medio: {formatEuro(analytics.venduto.kpis.margineMedioPratica)} · Push:{' '}
                  {formatEuroCompact(analytics.venduto.kpis.scontoPushTot)}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1.5">
                <div className="text-xs font-medium text-slate-500">
                  Tasso Medio &amp; Copertura Servizi
                </div>
                <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42]">
                  {analytics.venduto.kpis.tassoMedioPonderato.toFixed(2)}%{' '}
                  <span className="text-sm font-semibold text-slate-500">
                    / {analytics.venduto.kpis.durataMediaMesi}m
                  </span>
                </div>
                <div className="text-xs text-slate-500 font-mono tabular-nums">
                  Servizi su {analytics.venduto.kpis.praticheConServizi} prat. (
                  {formatPct(analytics.venduto.kpis.penetrazioneServiziPct)})
                </div>
              </div>
            </section>
          ) : (
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1.5">
                <div className="text-xs font-medium text-slate-500">
                  Pratiche Liquidate &amp; Backlog
                </div>
                <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42]">
                  {analytics.fatturato.kpis.praticheLiquidate}
                </div>
                <div className="text-xs text-slate-500 font-mono tabular-nums">
                  {analytics.fatturato.kpis.praticheManualiCount} manuali ·{' '}
                  <span className="text-amber-700 font-semibold">
                    {analytics.fatturato.backlogDaLiquidareCount} in attesa (
                    {formatEuroCompact(analytics.fatturato.backlogVolumeAtteso)})
                  </span>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1.5">
                <div className="text-xs font-medium text-slate-500">
                  Capitale Liquidato &amp; Scostamento
                </div>
                <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42]">
                  {formatEuroCompact(analytics.fatturato.kpis.volumeLiquidatoTotale)}
                </div>
                <div className="text-xs font-mono tabular-nums text-slate-500">
                  Delta:{' '}
                  <span
                    className={
                      Math.abs(analytics.fatturato.kpis.scostamentoTotale) >= 0.01
                        ? 'font-bold text-[#B00014]'
                        : 'font-semibold text-emerald-700'
                    }
                  >
                    {analytics.fatturato.kpis.scostamentoTotale > 0 ? '+' : ''}
                    {formatEuro(analytics.fatturato.kpis.scostamentoTotale)}
                  </span>{' '}
                  ({analytics.fatturato.kpis.praticheConScostamento} prat.)
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1.5">
                <div className="text-xs font-medium text-slate-500">
                  Margine Netto Finanziamenti
                </div>
                <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42]">
                  {formatEuro(analytics.fatturato.kpis.margineNettoFinanziamentiTot)}
                </div>
                <div className="text-xs text-slate-500 font-mono tabular-nums">
                  Medio: {formatEuro(analytics.fatturato.kpis.margineMedioLiquidata)} · Escl. Insidea
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-1.5">
                <div className="text-xs font-medium text-slate-500">
                  Fatturato Insidea &amp; Consolidato F&amp;I
                </div>
                <div className="font-mono tabular-nums text-2xl font-extrabold text-emerald-700">
                  {formatEuro(analytics.fatturato.kpis.totaleConsolidatoFi)}
                </div>
                <div className="text-xs text-slate-500 font-mono tabular-nums">
                  Insidea: {formatEuro(analytics.fatturato.kpis.provvigioniInsideaTot)} provv. su{' '}
                  {formatEuroCompact(analytics.fatturato.kpis.fatturatoInsideaTot)} fatt.
                </div>
              </div>
            </section>
          )}

          {/* =================================================================
              VIEW 1A: REPORT -> VENDUTO
             ================================================================= */}
          {macroTab === 'report' && scopeTab === 'venduto' && (
            <div className="space-y-4">
              {/* Sub-Report Switcher + Year & Progressivo Cutoff Selector */}
              <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex flex-wrap items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setVendutoReportView('venditore_mese')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      vendutoReportView === 'venditore_mese'
                        ? 'bg-[#0B1F42] text-white'
                        : 'text-slate-600 hover:text-[#0B1F42]'
                    }`}
                  >
                    Venduto per Venditore / Mese
                  </button>
                  <button
                    type="button"
                    onClick={() => setVendutoReportView('canale_yoy')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      vendutoReportView === 'canale_yoy'
                        ? 'bg-[#0B1F42] text-white'
                        : 'text-slate-600 hover:text-[#0B1F42]'
                    }`}
                  >
                    Venduto Mese / Canale vs Anno Scorso
                  </button>
                  <button
                    type="button"
                    onClick={() => setVendutoReportView('struttura_mese')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      vendutoReportView === 'struttura_mese'
                        ? 'bg-[#0B1F42] text-white'
                        : 'text-slate-600 hover:text-[#0B1F42]'
                    }`}
                  >
                    Venduto per Struttura
                  </button>
                  <button
                    type="button"
                    onClick={() => setVendutoReportView('indici_pvr_fpr_ipp')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      vendutoReportView === 'indici_pvr_fpr_ipp'
                        ? 'bg-[#B00014] text-white'
                        : 'text-slate-600 hover:text-[#0B1F42]'
                    }`}
                  >
                    Indici P.V.R. / F.P.R. / I.P.P.
                  </button>
                  <button
                    type="button"
                    onClick={() => setVendutoReportView('analitico')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      vendutoReportView === 'analitico'
                        ? 'bg-[#0B1F42] text-white'
                        : 'text-slate-600 hover:text-[#0B1F42]'
                    }`}
                  >
                    Elenco Analitico Pratiche ({analytics.venduto.rows.length})
                  </button>
                </div>

                {vendutoReportView !== 'analitico' && (
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="inline-flex items-center gap-1.5">
                      <label className="text-xs font-semibold text-slate-500 whitespace-nowrap">
                        Anno:
                      </label>
                      <select
                        value={matrixYear}
                        onChange={(e) => setMatrixYear(Number(e.target.value))}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-mono font-bold text-[#0B1F42] focus:bg-white focus:border-[#0B1F42] focus:outline-none"
                      >
                        {availableMatrixYears.map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="inline-flex items-center gap-1.5">
                      <label className="text-xs font-semibold text-slate-500 whitespace-nowrap">
                        Progressivo a:
                      </label>
                      <select
                        value={ytdCutoffMonth}
                        onChange={(e) => setYtdCutoffMonth(e.target.value)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-semibold text-[#0B1F42] focus:bg-white focus:border-[#0B1F42] focus:outline-none"
                      >
                        {FI_MONTH_CODES.map((m) => (
                          <option key={m} value={m}>
                            {FI_MONTH_NAMES_IT[m]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>

              {historicalFeedback && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>{historicalFeedback}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setHistoricalFeedback(null)}
                    className="text-xs font-bold text-emerald-800 hover:text-emerald-950 cursor-pointer whitespace-nowrap"
                  >
                    Chiudi
                  </button>
                </div>
              )}

              {/* SUB-REPORT 1: VENDUTO PER VENDITORE DIVISO PER MESE (MARGINE NETTO, NO CONTANTISTI) */}
              {vendutoReportView === 'venditore_mese' && (
                <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                        Venduto per Venditore diviso per Mese — Anno {sellerMonthlyReport.year}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Margine Netto F&amp;I (già detratti Sconti Push) · Esclusi Contantisti: solo
                        Rateale, Leasing e Noleggio · Progressivo{' '}
                        <span className="font-semibold text-[#0B1F42]">
                          {sellerMonthlyReport.ytdCutoffLabel}
                        </span>
                        :{' '}
                        <span className="font-mono tabular-nums font-bold text-blue-800">
                          {formatEuro(sellerMonthlyReport.grandTotal.ytdMargineNetto)}
                        </span>{' '}
                        ({sellerMonthlyReport.grandTotal.ytdPratiche} pr.) · Anno:{' '}
                        <span className="font-mono tabular-nums font-bold text-emerald-700">
                          {formatEuro(sellerMonthlyReport.grandTotal.margineNetto)}
                        </span>{' '}
                        ({sellerMonthlyReport.grandTotal.pratiche} pr.)
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
                        <button
                          type="button"
                          onClick={() => setSellerMatrixMode('MARGINE')}
                          className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            sellerMatrixMode === 'MARGINE'
                              ? 'bg-white text-[#0B1F42] shadow-xs'
                              : 'text-slate-600 hover:text-[#0B1F42]'
                          }`}
                        >
                          Margine Netto (€)
                        </button>
                        <button
                          type="button"
                          onClick={() => setSellerMatrixMode('PRATICHE')}
                          className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            sellerMatrixMode === 'PRATICHE'
                              ? 'bg-white text-[#0B1F42] shadow-xs'
                              : 'text-slate-600 hover:text-[#0B1F42]'
                          }`}
                        >
                          Pratiche F&amp;I (Nr.)
                        </button>
                      </div>
                      <ReportExportActions
                        onExcel={() =>
                          exportFiSellerMonthlyToExcel(activeCompany, sellerMonthlyReport)
                        }
                        onPdf={() =>
                          printFiSellerMonthlyPdf(activeCompany, sellerMonthlyReport, opName)
                        }
                      />
                    </div>
                  </div>

                  {sellerMonthlyReport.rows.length === 0 ? (
                    <div className="py-14 px-6 text-center space-y-2">
                      <p className="text-sm font-bold text-[#0B1F42]">
                        Nessuna pratica Rateale / Leasing / Noleggio trovata per il{' '}
                        {sellerMonthlyReport.year}
                      </p>
                      <p className="text-xs text-slate-500">
                        Seleziona un altro anno oppure azzera i filtri per visualizzare il Margine
                        Netto per venditore mese per mese.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-3 px-4 whitespace-nowrap sticky left-0 bg-slate-50 z-10 min-w-[160px]">
                              Venditore
                            </th>
                            {FI_MONTH_CODES.map((m) => (
                              <th
                                key={m}
                                className={`py-3 px-2.5 text-right whitespace-nowrap ${
                                  m === sellerMonthlyReport.ytdCutoffMonth
                                    ? 'bg-blue-50 text-[#0B1F42]'
                                    : ''
                                }`}
                              >
                                {FI_MONTH_SHORT_IT[m]}
                              </th>
                            ))}
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-blue-50 text-[#1E3A8A]">
                              Prog. {sellerMonthlyReport.ytdCutoffLabel}
                            </th>
                            <th className="py-3 px-2.5 text-right whitespace-nowrap bg-slate-100/70">
                              Prat.
                            </th>
                            <th className="py-3 px-2.5 text-right whitespace-nowrap bg-slate-100/70">
                              Push
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-slate-100">
                              Totale Anno
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-slate-100/70">
                              Media
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {sellerMonthlyReport.rows.map((row) => (
                            <tr
                              key={row.venditore}
                              className="hover:bg-slate-50/80 transition-colors"
                            >
                              <td className="py-2.5 px-4 font-bold text-[#0B1F42] whitespace-nowrap sticky left-0 bg-white z-10">
                                {row.venditore}
                              </td>
                              {FI_MONTH_CODES.map((m) => {
                                const cell = row.months[m];
                                const hasVal = cell.pratiche > 0;
                                const isCutoff = m === sellerMonthlyReport.ytdCutoffMonth;
                                return (
                                  <td
                                    key={m}
                                    className={`py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                                      isCutoff ? 'bg-blue-50/40' : ''
                                    }`}
                                  >
                                    {!hasVal ? (
                                      <span className="text-slate-300">—</span>
                                    ) : sellerMatrixMode === 'MARGINE' ? (
                                      <div>
                                        <div
                                          className={`font-semibold ${
                                            cell.margineNetto < 0
                                              ? 'text-[#B00014]'
                                              : 'text-[#0B1F42]'
                                          }`}
                                        >
                                          {formatEuroCompact(cell.margineNetto)}
                                        </div>
                                        <div className="text-[10px] text-slate-400">
                                          {cell.pratiche} pr.
                                        </div>
                                      </div>
                                    ) : (
                                      <div>
                                        <div className="font-bold text-[#0B1F42]">
                                          {cell.pratiche}
                                        </div>
                                        <div className="text-[10px] text-slate-400">
                                          {formatEuroCompact(cell.margineNetto)}
                                        </div>
                                      </div>
                                    )}
                                  </td>
                                );
                              })}
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums bg-blue-50/60 whitespace-nowrap">
                                {sellerMatrixMode === 'MARGINE' ? (
                                  <div>
                                    <div className="font-extrabold text-[#1E3A8A]">
                                      {formatEuroCompact(row.ytdMargineNetto)}
                                    </div>
                                    <div className="text-[10px] text-slate-500">
                                      {row.ytdPratiche} pr.
                                    </div>
                                  </div>
                                ) : (
                                  <div>
                                    <div className="font-extrabold text-[#1E3A8A]">
                                      {row.ytdPratiche}
                                    </div>
                                    <div className="text-[10px] text-slate-500">
                                      {formatEuroCompact(row.ytdMargineNetto)}
                                    </div>
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-2.5 text-right font-mono tabular-nums font-bold text-[#0B1F42] bg-slate-50/60 whitespace-nowrap">
                                {row.totalePratiche}
                              </td>
                              <td className="py-2.5 px-2.5 text-right font-mono tabular-nums text-[#B00014] bg-slate-50/60 whitespace-nowrap">
                                {row.totaleScontoPush > 0
                                  ? `-${formatEuroCompact(row.totaleScontoPush)}`
                                  : '€ 0'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-extrabold text-emerald-700 bg-slate-50 whitespace-nowrap">
                                {formatEuro(row.totaleMargineNetto)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 bg-slate-50/60 whitespace-nowrap">
                                {formatEuroCompact(row.margineMedio)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="bg-[#0B1F42] text-white font-mono tabular-nums font-bold">
                            <td className="py-3 px-4 font-sans text-xs whitespace-nowrap sticky left-0 bg-[#0B1F42] z-10">
                              TOTALE MENSILE ({sellerMonthlyReport.rows.length} vend.)
                            </td>
                            {FI_MONTH_CODES.map((m) => {
                              const mt = sellerMonthlyReport.monthlyTotals[m];
                              return (
                                <td
                                  key={m}
                                  className="py-3 px-2.5 text-right whitespace-nowrap"
                                >
                                  {mt.pratiche === 0 ? (
                                    <span className="text-slate-400">—</span>
                                  ) : sellerMatrixMode === 'MARGINE' ? (
                                    <div>
                                      <div>{formatEuroCompact(mt.margineNetto)}</div>
                                      <div className="text-[10px] font-normal text-slate-300">
                                        {mt.pratiche} pr.
                                      </div>
                                    </div>
                                  ) : (
                                    <div>
                                      <div>{mt.pratiche}</div>
                                      <div className="text-[10px] font-normal text-slate-300">
                                        {formatEuroCompact(mt.margineNetto)}
                                      </div>
                                    </div>
                                  )}
                                </td>
                              );
                            })}
                            <td className="py-3 px-3 text-right bg-[#1E3A8A] text-white whitespace-nowrap">
                              {sellerMatrixMode === 'MARGINE' ? (
                                <div>
                                  <div>
                                    {formatEuroCompact(
                                      sellerMonthlyReport.grandTotal.ytdMargineNetto
                                    )}
                                  </div>
                                  <div className="text-[10px] font-normal text-blue-200">
                                    {sellerMonthlyReport.grandTotal.ytdPratiche} pr.
                                  </div>
                                </div>
                              ) : (
                                <div>
                                  <div>{sellerMonthlyReport.grandTotal.ytdPratiche}</div>
                                  <div className="text-[10px] font-normal text-blue-200">
                                    {formatEuroCompact(
                                      sellerMonthlyReport.grandTotal.ytdMargineNetto
                                    )}
                                  </div>
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-2.5 text-right whitespace-nowrap">
                              {sellerMonthlyReport.grandTotal.pratiche}
                            </td>
                            <td className="py-3 px-2.5 text-right text-red-200 whitespace-nowrap">
                              -{formatEuroCompact(sellerMonthlyReport.grandTotal.scontoPush)}
                            </td>
                            <td className="py-3 px-3 text-right text-emerald-300 whitespace-nowrap">
                              {formatEuro(sellerMonthlyReport.grandTotal.margineNetto)}
                            </td>
                            <td className="py-3 px-3 text-right text-slate-200 whitespace-nowrap">
                              {formatEuroCompact(sellerMonthlyReport.grandTotal.margineMedio)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </section>
              )}

              {/* SUB-REPORT 2: VENDUTO TOTALE MESE PER SEGMENTO VS ANNO PRECEDENTE + PROGRESSIVO YTD */}
              {vendutoReportView === 'canale_yoy' && (
                <div className="space-y-4">
                  {/* Source & Action Banner */}
                  <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                          Venduto Mese &amp; Progressivo per Segmento — {channelComparisonReport.year}{' '}
                          vs {channelComparisonReport.prevYear}
                        </h2>
                        <p className="text-xs text-slate-500">
                          {isNuova4m
                            ? 'Nuovo · Km Zero · Usato'
                            : 'Nuovo · Km Zero · Imperdibili · Stock Locator · Usato'}
                          {channelComparisonReport.includeNoleggioLt ? ' · Noleggio LT' : ''} ·
                          Progressivo alla data:{' '}
                          <strong className="text-[#0B1F42]">
                            {channelComparisonReport.ytdCutoffLabel}
                          </strong>{' '}
                          ·{' '}
                          <span className="font-semibold text-slate-700">
                            {channelComparisonReport.prevYearSourceLabel}
                          </span>
                        </p>
                        {channelComparisonReport.prevYearNote && (
                          <p className="text-[11px] text-slate-500">
                            Nota storico {channelComparisonReport.prevYear}:{' '}
                            {channelComparisonReport.prevYearNote}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
                          <button
                            type="button"
                            onClick={() => setYoySummaryScope('YTD')}
                            className={`px-2.5 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              yoySummaryScope === 'YTD'
                                ? 'bg-[#1E3A8A] text-white'
                                : 'text-slate-600 hover:text-[#0B1F42]'
                            }`}
                          >
                            Progressivo ({channelComparisonReport.ytdCutoffLabel})
                          </button>
                          <button
                            type="button"
                            onClick={() => setYoySummaryScope('ANNO')}
                            className={`px-2.5 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              yoySummaryScope === 'ANNO'
                                ? 'bg-[#0B1F42] text-white'
                                : 'text-slate-600 hover:text-[#0B1F42]'
                            }`}
                          >
                            Intero Anno
                          </button>
                        </div>

                        <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
                          <button
                            type="button"
                            onClick={() => setYoyMetricMode('MARGINE')}
                            className={`px-2.5 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              yoyMetricMode === 'MARGINE'
                                ? 'bg-white text-[#0B1F42] shadow-xs'
                                : 'text-slate-600 hover:text-[#0B1F42]'
                            }`}
                          >
                            Margine (€)
                          </button>
                          <button
                            type="button"
                            onClick={() => setYoyMetricMode('PRATICHE')}
                            className={`px-2.5 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              yoyMetricMode === 'PRATICHE'
                                ? 'bg-white text-[#0B1F42] shadow-xs'
                                : 'text-slate-600 hover:text-[#0B1F42]'
                            }`}
                          >
                            Pratiche (Nr.)
                          </button>
                        </div>

                        {canManageHistorical && (
                          <button
                            type="button"
                            onClick={() => setHistoricalModalOpen(true)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Upload className="w-3.5 h-3.5 text-emerald-300" />
                            <span>
                              Inserisci / Importa Anno {channelComparisonReport.prevYear}
                            </span>
                          </button>
                        )}

                        <ReportExportActions
                          onExcel={() =>
                            exportFiMonthlyChannelComparisonToExcel(
                              activeCompany,
                              channelComparisonReport
                            )
                          }
                          onPdf={() =>
                            printFiMonthlyChannelComparisonPdf(
                              activeCompany,
                              channelComparisonReport,
                              yoyMetricMode,
                              opName
                            )
                          }
                        />
                      </div>
                    </div>

                    {/* Segment Summary Strip (YTD Progressivo alla Data OR Intero Anno) */}
                    {(() => {
                      const activeSummarySegs =
                        yoySummaryScope === 'YTD'
                          ? channelComparisonReport.ytdSegmentSummary
                          : channelComparisonReport.segmentSummary;
                      const activeGrand =
                        yoySummaryScope === 'YTD'
                          ? channelComparisonReport.ytdGrandTotal
                          : channelComparisonReport.grandTotal;
                      const scopeLabel =
                        yoySummaryScope === 'YTD'
                          ? `Prog. ${channelComparisonReport.ytdCutoffLabel}`
                          : 'Anno';

                      return (
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-3 border-t border-slate-100">
                          {activeSummarySegs.map((seg) => {
                            const cur =
                              yoyMetricMode === 'MARGINE'
                                ? seg.cell.curMargine
                                : seg.cell.curPratiche;
                            const prev =
                              yoyMetricMode === 'MARGINE'
                                ? seg.cell.prevMargine
                                : seg.cell.prevPratiche;
                            const delta =
                              yoyMetricMode === 'MARGINE'
                                ? seg.cell.deltaMargine
                                : seg.cell.deltaPratiche;
                            const deltaPct =
                              yoyMetricMode === 'MARGINE'
                                ? seg.cell.deltaMarginePct
                                : seg.cell.deltaPratichePct;
                            return (
                              <div
                                key={seg.key}
                                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1"
                              >
                                <div className="text-[11px] font-bold text-slate-500">
                                  {seg.label} · {scopeLabel}
                                </div>
                                <div className="font-mono tabular-nums text-base font-extrabold text-[#0B1F42]">
                                  {yoyMetricMode === 'MARGINE' ? formatEuroCompact(cur) : cur}
                                </div>
                                <div className="text-[11px] font-mono tabular-nums text-slate-500">
                                  {channelComparisonReport.prevYear}:{' '}
                                  {yoyMetricMode === 'MARGINE' ? formatEuroCompact(prev) : prev}
                                </div>
                                <div
                                  className={`text-[11px] font-mono tabular-nums font-bold ${
                                    delta > 0
                                      ? 'text-emerald-700'
                                      : delta < 0
                                        ? 'text-[#B00014]'
                                        : 'text-slate-400'
                                  }`}
                                >
                                  {delta > 0 ? '+' : ''}
                                  {yoyMetricMode === 'MARGINE' ? formatEuroCompact(delta) : delta}
                                  {deltaPct !== null
                                    ? ` (${deltaPct > 0 ? '+' : ''}${deltaPct.toFixed(1)}%)`
                                    : ''}
                                </div>
                              </div>
                            );
                          })}

                          {/* Grand Total Card */}
                          <div
                            className={`rounded-xl text-white p-3 space-y-1 ${
                              yoySummaryScope === 'YTD'
                                ? 'border border-[#1E3A8A] bg-[#1E3A8A]'
                                : 'border border-[#0B1F42] bg-[#0B1F42]'
                            }`}
                          >
                            <div className="text-[11px] font-semibold text-blue-100">
                              Totale {scopeLabel} {channelComparisonReport.year}
                            </div>
                            <div className="font-mono tabular-nums text-base font-extrabold">
                              {yoyMetricMode === 'MARGINE'
                                ? formatEuroCompact(activeGrand.curMargine)
                                : activeGrand.curPratiche}
                            </div>
                            <div className="text-[11px] font-mono tabular-nums text-blue-200">
                              {channelComparisonReport.prevYear}:{' '}
                              {yoyMetricMode === 'MARGINE'
                                ? formatEuroCompact(activeGrand.prevMargine)
                                : activeGrand.prevPratiche}
                            </div>
                            {(() => {
                              const d =
                                yoyMetricMode === 'MARGINE'
                                  ? activeGrand.deltaMargine
                                  : activeGrand.deltaPratiche;
                              const dp =
                                yoyMetricMode === 'MARGINE'
                                  ? activeGrand.deltaMarginePct
                                  : activeGrand.deltaPratichePct;
                              return (
                                <div
                                  className={`text-[11px] font-mono tabular-nums font-bold ${
                                    d > 0
                                      ? 'text-emerald-300'
                                      : d < 0
                                        ? 'text-red-300'
                                        : 'text-slate-200'
                                  }`}
                                >
                                  {d > 0 ? '+' : ''}
                                  {yoyMetricMode === 'MARGINE' ? formatEuroCompact(d) : d}
                                  {dp !== null ? ` (${dp > 0 ? '+' : ''}${dp.toFixed(1)}%)` : ''}
                                </div>
                              );
                            })()}
                          </div>
                        </div>
                      );
                    })()}
                  </section>

                  {/* 12-Month Segment YoY Matrix Table + Running Progressivo Cumulato */}
                  <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-3 px-4 whitespace-nowrap sticky left-0 bg-slate-50 z-10">
                              Mese
                            </th>
                            {channelComparisonReport.visibleSegments.map((segKey) => {
                              const meta = FI_VENDUTO_ALL_SEGMENTS.find((s) => s.key === segKey)!;
                              return (
                                <th
                                  key={segKey}
                                  className="py-3 px-3 text-right whitespace-nowrap"
                                >
                                  <div>{meta.label}</div>
                                  <div className="text-[10px] font-normal text-slate-400 font-mono">
                                    {channelComparisonReport.year} vs{' '}
                                    {channelComparisonReport.prevYear}
                                  </div>
                                </th>
                              );
                            })}
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-slate-100">
                              <div>Tot. Mese</div>
                              <div className="text-[10px] font-normal text-slate-500 font-mono">
                                {channelComparisonReport.year} vs {channelComparisonReport.prevYear}
                              </div>
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-slate-100/70">
                              Delta Mese
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-blue-50 text-[#1E3A8A]">
                              <div>Prog. Cumulato</div>
                              <div className="text-[10px] font-normal text-blue-700/80 font-mono">
                                {channelComparisonReport.year} vs {channelComparisonReport.prevYear}
                              </div>
                            </th>
                            <th className="py-3 px-4 text-right whitespace-nowrap bg-blue-50 text-[#1E3A8A]">
                              Delta Prog.
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {channelComparisonReport.months.map((m) => {
                            const isCutoff = m.month === channelComparisonReport.ytdCutoffMonth;
                            const totCur =
                              yoyMetricMode === 'MARGINE'
                                ? m.total.curMargine
                                : m.total.curPratiche;
                            const totPrev =
                              yoyMetricMode === 'MARGINE'
                                ? m.total.prevMargine
                                : m.total.prevPratiche;
                            const totDelta =
                              yoyMetricMode === 'MARGINE'
                                ? m.total.deltaMargine
                                : m.total.deltaPratiche;
                            const totDeltaPct =
                              yoyMetricMode === 'MARGINE'
                                ? m.total.deltaMarginePct
                                : m.total.deltaPratichePct;

                            const cumCur =
                              yoyMetricMode === 'MARGINE'
                                ? m.cumulative.curMargine
                                : m.cumulative.curPratiche;
                            const cumPrev =
                              yoyMetricMode === 'MARGINE'
                                ? m.cumulative.prevMargine
                                : m.cumulative.prevPratiche;
                            const cumDelta =
                              yoyMetricMode === 'MARGINE'
                                ? m.cumulative.deltaMargine
                                : m.cumulative.deltaPratiche;
                            const cumDeltaPct =
                              yoyMetricMode === 'MARGINE'
                                ? m.cumulative.deltaMarginePct
                                : m.cumulative.deltaPratichePct;

                            return (
                              <tr
                                key={m.month}
                                className={`transition-colors ${
                                  isCutoff ? 'bg-blue-50/50 hover:bg-blue-50/70' : 'hover:bg-slate-50/80'
                                }`}
                              >
                                <td
                                  className={`py-2.5 px-4 font-bold text-[#0B1F42] whitespace-nowrap sticky left-0 z-10 ${
                                    isCutoff ? 'bg-blue-50' : 'bg-white'
                                  }`}
                                >
                                  <span className="font-mono text-slate-400 mr-1.5">
                                    {m.month}
                                  </span>
                                  {m.label}
                                  {isCutoff && (
                                    <span className="ml-1.5 text-[10px] font-mono font-bold text-[#1E3A8A]">
                                      · YTD
                                    </span>
                                  )}
                                </td>
                                {channelComparisonReport.visibleSegments.map((segKey) => {
                                  const cell = m.segments[segKey];
                                  const cv =
                                    yoyMetricMode === 'MARGINE'
                                      ? cell.curMargine
                                      : cell.curPratiche;
                                  const pv =
                                    yoyMetricMode === 'MARGINE'
                                      ? cell.prevMargine
                                      : cell.prevPratiche;
                                  const dv =
                                    yoyMetricMode === 'MARGINE'
                                      ? cell.deltaMargine
                                      : cell.deltaPratiche;
                                  const emptyBoth = cv === 0 && pv === 0;
                                  return (
                                    <td
                                      key={segKey}
                                      className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap"
                                    >
                                      {emptyBoth ? (
                                        <span className="text-slate-300">—</span>
                                      ) : (
                                        <div>
                                          <div className="font-bold text-[#0B1F42]">
                                            {yoyMetricMode === 'MARGINE'
                                              ? formatEuroCompact(cv)
                                              : cv}
                                          </div>
                                          <div className="text-[10px] text-slate-400">
                                            vs{' '}
                                            {yoyMetricMode === 'MARGINE'
                                              ? formatEuroCompact(pv)
                                              : pv}
                                            {dv !== 0 && (
                                              <span
                                                className={`ml-1 font-semibold ${
                                                  dv > 0 ? 'text-emerald-700' : 'text-[#B00014]'
                                                }`}
                                              >
                                                ({dv > 0 ? '+' : ''}
                                                {yoyMetricMode === 'MARGINE'
                                                  ? formatEuroCompact(dv)
                                                  : dv}
                                                )
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      )}
                                    </td>
                                  );
                                })}
                                {/* Totale Mese */}
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums bg-slate-50 whitespace-nowrap">
                                  <div className="font-extrabold text-[#0B1F42]">
                                    {yoyMetricMode === 'MARGINE'
                                      ? formatEuroCompact(totCur)
                                      : totCur}
                                  </div>
                                  <div className="text-[10px] text-slate-500">
                                    vs{' '}
                                    {yoyMetricMode === 'MARGINE'
                                      ? formatEuroCompact(totPrev)
                                      : totPrev}
                                  </div>
                                </td>
                                {/* Delta Mese */}
                                <td
                                  className={`py-2.5 px-3 text-right font-mono tabular-nums font-bold bg-slate-50/70 whitespace-nowrap ${
                                    totDelta > 0
                                      ? 'text-emerald-700'
                                      : totDelta < 0
                                        ? 'text-[#B00014]'
                                        : 'text-slate-400'
                                  }`}
                                >
                                  {totCur === 0 && totPrev === 0 ? (
                                    '—'
                                  ) : (
                                    <>
                                      {totDelta > 0 ? '+' : ''}
                                      {yoyMetricMode === 'MARGINE'
                                        ? formatEuroCompact(totDelta)
                                        : totDelta}
                                      {totDeltaPct !== null && (
                                        <div className="text-[10px]">
                                          {totDeltaPct > 0 ? '+' : ''}
                                          {totDeltaPct.toFixed(1)}%
                                        </div>
                                      )}
                                    </>
                                  )}
                                </td>
                                {/* Progressivo Cumulato */}
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums bg-blue-50/40 whitespace-nowrap">
                                  <div className="font-extrabold text-[#1E3A8A]">
                                    {yoyMetricMode === 'MARGINE'
                                      ? formatEuroCompact(cumCur)
                                      : cumCur}
                                  </div>
                                  <div className="text-[10px] text-slate-500">
                                    vs{' '}
                                    {yoyMetricMode === 'MARGINE'
                                      ? formatEuroCompact(cumPrev)
                                      : cumPrev}
                                  </div>
                                </td>
                                {/* Delta Progressivo */}
                                <td
                                  className={`py-2.5 px-4 text-right font-mono tabular-nums font-bold bg-blue-50/60 whitespace-nowrap ${
                                    cumDelta > 0
                                      ? 'text-emerald-700'
                                      : cumDelta < 0
                                        ? 'text-[#B00014]'
                                        : 'text-slate-400'
                                  }`}
                                >
                                  {cumCur === 0 && cumPrev === 0 ? (
                                    '—'
                                  ) : (
                                    <>
                                      {cumDelta > 0 ? '+' : ''}
                                      {yoyMetricMode === 'MARGINE'
                                        ? formatEuroCompact(cumDelta)
                                        : cumDelta}
                                      {cumDeltaPct !== null && (
                                        <div className="text-[10px]">
                                          {cumDeltaPct > 0 ? '+' : ''}
                                          {cumDeltaPct.toFixed(1)}%
                                        </div>
                                      )}
                                    </>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          {/* Footer 1: PROGRESSIVO ALLA DATA (YTD) */}
                          <tr className="bg-[#1E3A8A] text-white font-mono tabular-nums font-bold border-b border-blue-900/60">
                            <td className="py-3 px-4 font-sans text-xs whitespace-nowrap sticky left-0 bg-[#1E3A8A] z-10">
                              PROGRESSIVO {channelComparisonReport.ytdCutoffLabel}
                            </td>
                            {channelComparisonReport.ytdSegmentSummary.map((seg) => {
                              const cv =
                                yoyMetricMode === 'MARGINE'
                                  ? seg.cell.curMargine
                                  : seg.cell.curPratiche;
                              const pv =
                                yoyMetricMode === 'MARGINE'
                                  ? seg.cell.prevMargine
                                  : seg.cell.prevPratiche;
                              return (
                                <td
                                  key={seg.key}
                                  className="py-3 px-3 text-right whitespace-nowrap"
                                >
                                  <div>
                                    {yoyMetricMode === 'MARGINE' ? formatEuroCompact(cv) : cv}
                                  </div>
                                  <div className="text-[10px] font-normal text-blue-200">
                                    vs {yoyMetricMode === 'MARGINE' ? formatEuroCompact(pv) : pv}
                                  </div>
                                </td>
                              );
                            })}
                            {(() => {
                              const yt = channelComparisonReport.ytdGrandTotal;
                              const cur =
                                yoyMetricMode === 'MARGINE' ? yt.curMargine : yt.curPratiche;
                              const prev =
                                yoyMetricMode === 'MARGINE' ? yt.prevMargine : yt.prevPratiche;
                              const d =
                                yoyMetricMode === 'MARGINE' ? yt.deltaMargine : yt.deltaPratiche;
                              const dp =
                                yoyMetricMode === 'MARGINE'
                                  ? yt.deltaMarginePct
                                  : yt.deltaPratichePct;
                              return (
                                <>
                                  <td className="py-3 px-3 text-right whitespace-nowrap">
                                    <div>
                                      {yoyMetricMode === 'MARGINE' ? formatEuroCompact(cur) : cur}
                                    </div>
                                    <div className="text-[10px] font-normal text-blue-200">
                                      vs{' '}
                                      {yoyMetricMode === 'MARGINE' ? formatEuroCompact(prev) : prev}
                                    </div>
                                  </td>
                                  <td
                                    className={`py-3 px-3 text-right whitespace-nowrap ${
                                      d > 0
                                        ? 'text-emerald-300'
                                        : d < 0
                                          ? 'text-red-300'
                                          : 'text-blue-200'
                                    }`}
                                  >
                                    {d > 0 ? '+' : ''}
                                    {yoyMetricMode === 'MARGINE' ? formatEuroCompact(d) : d}
                                    {dp !== null && (
                                      <div className="text-[10px]">
                                        {dp > 0 ? '+' : ''}
                                        {dp.toFixed(1)}%
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-3 px-3 text-right whitespace-nowrap">
                                    <div>
                                      {yoyMetricMode === 'MARGINE' ? formatEuroCompact(cur) : cur}
                                    </div>
                                    <div className="text-[10px] font-normal text-blue-200">
                                      vs{' '}
                                      {yoyMetricMode === 'MARGINE' ? formatEuroCompact(prev) : prev}
                                    </div>
                                  </td>
                                  <td
                                    className={`py-3 px-4 text-right whitespace-nowrap ${
                                      d > 0
                                        ? 'text-emerald-300'
                                        : d < 0
                                          ? 'text-red-300'
                                          : 'text-blue-200'
                                    }`}
                                  >
                                    {d > 0 ? '+' : ''}
                                    {yoyMetricMode === 'MARGINE' ? formatEuroCompact(d) : d}
                                    {dp !== null && (
                                      <div className="text-[10px]">
                                        {dp > 0 ? '+' : ''}
                                        {dp.toFixed(1)}%
                                      </div>
                                    )}
                                  </td>
                                </>
                              );
                            })()}
                          </tr>

                          {/* Footer 2: TOTALE INTERO ANNO */}
                          <tr className="bg-[#0B1F42] text-white font-mono tabular-nums font-bold">
                            <td className="py-3 px-4 font-sans text-xs whitespace-nowrap sticky left-0 bg-[#0B1F42] z-10">
                              TOTALE ANNO {channelComparisonReport.year}
                            </td>
                            {channelComparisonReport.segmentSummary.map((seg) => {
                              const cv =
                                yoyMetricMode === 'MARGINE'
                                  ? seg.cell.curMargine
                                  : seg.cell.curPratiche;
                              const pv =
                                yoyMetricMode === 'MARGINE'
                                  ? seg.cell.prevMargine
                                  : seg.cell.prevPratiche;
                              return (
                                <td
                                  key={seg.key}
                                  className="py-3 px-3 text-right whitespace-nowrap"
                                >
                                  <div>
                                    {yoyMetricMode === 'MARGINE' ? formatEuroCompact(cv) : cv}
                                  </div>
                                  <div className="text-[10px] font-normal text-slate-300">
                                    vs {yoyMetricMode === 'MARGINE' ? formatEuroCompact(pv) : pv}
                                  </div>
                                </td>
                              );
                            })}
                            {(() => {
                              const gt = channelComparisonReport.grandTotal;
                              const cur =
                                yoyMetricMode === 'MARGINE' ? gt.curMargine : gt.curPratiche;
                              const prev =
                                yoyMetricMode === 'MARGINE' ? gt.prevMargine : gt.prevPratiche;
                              const gd =
                                yoyMetricMode === 'MARGINE' ? gt.deltaMargine : gt.deltaPratiche;
                              const gdp =
                                yoyMetricMode === 'MARGINE'
                                  ? gt.deltaMarginePct
                                  : gt.deltaPratichePct;
                              return (
                                <>
                                  <td className="py-3 px-3 text-right whitespace-nowrap">
                                    <div>
                                      {yoyMetricMode === 'MARGINE' ? formatEuroCompact(cur) : cur}
                                    </div>
                                    <div className="text-[10px] font-normal text-slate-300">
                                      vs{' '}
                                      {yoyMetricMode === 'MARGINE' ? formatEuroCompact(prev) : prev}
                                    </div>
                                  </td>
                                  <td
                                    className={`py-3 px-3 text-right whitespace-nowrap ${
                                      gd > 0
                                        ? 'text-emerald-300'
                                        : gd < 0
                                          ? 'text-red-300'
                                          : 'text-slate-300'
                                    }`}
                                  >
                                    {gd > 0 ? '+' : ''}
                                    {yoyMetricMode === 'MARGINE' ? formatEuroCompact(gd) : gd}
                                    {gdp !== null && (
                                      <div className="text-[10px]">
                                        {gdp > 0 ? '+' : ''}
                                        {gdp.toFixed(1)}%
                                      </div>
                                    )}
                                  </td>
                                  <td className="py-3 px-3 text-right whitespace-nowrap">
                                    <div>
                                      {yoyMetricMode === 'MARGINE' ? formatEuroCompact(cur) : cur}
                                    </div>
                                    <div className="text-[10px] font-normal text-slate-300">
                                      vs{' '}
                                      {yoyMetricMode === 'MARGINE' ? formatEuroCompact(prev) : prev}
                                    </div>
                                  </td>
                                  <td
                                    className={`py-3 px-4 text-right whitespace-nowrap ${
                                      gd > 0
                                        ? 'text-emerald-300'
                                        : gd < 0
                                          ? 'text-red-300'
                                          : 'text-slate-300'
                                    }`}
                                  >
                                    {gd > 0 ? '+' : ''}
                                    {yoyMetricMode === 'MARGINE' ? formatEuroCompact(gd) : gd}
                                    {gdp !== null && (
                                      <div className="text-[10px]">
                                        {gdp > 0 ? '+' : ''}
                                        {gdp.toFixed(1)}%
                                      </div>
                                    )}
                                  </td>
                                </>
                              );
                            })()}
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </section>
                </div>
              )}

              {/* SUB-REPORT 2B: VENDUTO PER STRUTTURA (NUMERO · PERCENTUALE · MARGINE NETTO + MENSILE) */}
              {vendutoReportView === 'struttura_mese' && (
                <div className="space-y-4">
                  {/* Card 1: Riepilogo Generale per Struttura Venduta */}
                  <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                          Venduto per Struttura Finanziaria — Anno {strutturaMonthlyReport.year}
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Numero pratiche, quota percentuale (%) e Margine Finanziamenti Netto (già
                          detratti Sconti Push) · Progressivo{' '}
                          <span className="font-semibold text-[#0B1F42]">
                            {strutturaMonthlyReport.ytdCutoffLabel}
                          </span>
                          :{' '}
                          <span className="font-mono tabular-nums font-bold text-[#1E3A8A]">
                            {strutturaMonthlyReport.grandTotalYtd.pratiche} pr. ·{' '}
                            {formatEuro(strutturaMonthlyReport.grandTotalYtd.margineNetto)}
                          </span>{' '}
                          · Anno:{' '}
                          <span className="font-mono tabular-nums font-bold text-emerald-700">
                            {strutturaMonthlyReport.grandTotalAnnual.pratiche} pr. ·{' '}
                            {formatEuro(strutturaMonthlyReport.grandTotalAnnual.margineNetto)}
                          </span>
                        </p>
                      </div>

                      <ReportExportActions
                        onExcel={() =>
                          exportFiStrutturaMonthlyToExcel(activeCompany, strutturaMonthlyReport)
                        }
                        onPdf={() =>
                          printFiStrutturaMonthlyPdf(activeCompany, strutturaMonthlyReport, opName)
                        }
                      />
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-3 px-4 whitespace-nowrap sticky left-0 bg-slate-50 z-10 min-w-[200px]">
                              Struttura Venduta
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-blue-50/70 text-[#1E3A8A]">
                              Nr. ({strutturaMonthlyReport.ytdCutoffLabel})
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-blue-50/70 text-[#1E3A8A]">
                              Mix % ({strutturaMonthlyReport.ytdCutoffLabel})
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-blue-50/70 text-[#1E3A8A]">
                              Margine Netto ({strutturaMonthlyReport.ytdCutoffLabel})
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-blue-50/70 text-[#1E3A8A]">
                              Quota Marg. %
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Nr. Anno</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Mix % Anno</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Volume Anno</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Push Detr.</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-slate-100 text-[#0B1F42]">
                              Margine Netto Anno
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-slate-100 text-[#0B1F42]">
                              Quota Marg. %
                            </th>
                            <th className="py-3 px-4 text-right whitespace-nowrap">Media / Pr.</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                          {strutturaMonthlyReport.rows.map((row) => (
                            <tr
                              key={row.strutturaKey}
                              className="hover:bg-slate-50/80 transition-colors"
                            >
                              <td className="py-3 px-4 font-sans sticky left-0 bg-white z-10 border-r border-slate-100">
                                <div className="font-bold text-[#0B1F42]">{row.label}</div>
                                <div className="mt-1.5 h-1.5 w-full max-w-[160px] bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-[#B00014] rounded-full"
                                    style={{
                                      width: `${Math.min(100, row.annual.quotaPratichePct)}%`,
                                    }}
                                  />
                                </div>
                              </td>
                              <td className="py-3 px-3 text-right font-bold text-[#1E3A8A] bg-blue-50/30 whitespace-nowrap">
                                {row.ytd.pratiche}
                              </td>
                              <td className="py-3 px-3 text-right font-semibold text-[#1E3A8A] bg-blue-50/30 whitespace-nowrap">
                                {formatPct(row.ytd.quotaPratichePct)}
                              </td>
                              <td className="py-3 px-3 text-right font-extrabold text-[#1E3A8A] bg-blue-50/30 whitespace-nowrap">
                                {formatEuro(row.ytd.margineNetto)}
                              </td>
                              <td className="py-3 px-3 text-right text-slate-600 bg-blue-50/30 whitespace-nowrap">
                                {formatPct(row.ytd.quotaMarginePct)}
                              </td>
                              <td className="py-3 px-3 text-right font-bold text-[#0B1F42] whitespace-nowrap">
                                {row.annual.pratiche}
                              </td>
                              <td className="py-3 px-3 text-right font-bold text-[#B00014] whitespace-nowrap">
                                {formatPct(row.annual.quotaPratichePct)}
                              </td>
                              <td className="py-3 px-3 text-right text-slate-700 whitespace-nowrap">
                                {formatEuroCompact(row.annual.volume)}
                              </td>
                              <td className="py-3 px-3 text-right text-[#B00014] whitespace-nowrap">
                                {row.annual.scontoPush > 0
                                  ? `-${formatEuroCompact(row.annual.scontoPush)}`
                                  : '€ 0'}
                              </td>
                              <td className="py-3 px-3 text-right font-extrabold text-emerald-700 bg-slate-50 whitespace-nowrap">
                                {formatEuro(row.annual.margineNetto)}
                              </td>
                              <td className="py-3 px-3 text-right font-semibold text-slate-700 bg-slate-50 whitespace-nowrap">
                                {formatPct(row.annual.quotaMarginePct)}
                              </td>
                              <td className="py-3 px-4 text-right text-slate-600 whitespace-nowrap">
                                {formatEuro(row.annual.margineMedio)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="bg-[#0B1F42] text-white font-mono tabular-nums font-bold">
                            <td className="py-3 px-4 font-sans text-xs whitespace-nowrap sticky left-0 bg-[#0B1F42] z-10">
                              TOTALE GENERALE STRUTTURE
                            </td>
                            <td className="py-3 px-3 text-right bg-[#1E3A8A] whitespace-nowrap">
                              {strutturaMonthlyReport.grandTotalYtd.pratiche}
                            </td>
                            <td className="py-3 px-3 text-right bg-[#1E3A8A] whitespace-nowrap">
                              {formatPct(strutturaMonthlyReport.grandTotalYtd.quotaPratichePct)}
                            </td>
                            <td className="py-3 px-3 text-right bg-[#1E3A8A] text-blue-100 whitespace-nowrap">
                              {formatEuro(strutturaMonthlyReport.grandTotalYtd.margineNetto)}
                            </td>
                            <td className="py-3 px-3 text-right bg-[#1E3A8A] whitespace-nowrap">
                              {formatPct(strutturaMonthlyReport.grandTotalYtd.quotaMarginePct)}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {strutturaMonthlyReport.grandTotalAnnual.pratiche}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {formatPct(strutturaMonthlyReport.grandTotalAnnual.quotaPratichePct)}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {formatEuroCompact(strutturaMonthlyReport.grandTotalAnnual.volume)}
                            </td>
                            <td className="py-3 px-3 text-right text-red-200 whitespace-nowrap">
                              -{formatEuroCompact(strutturaMonthlyReport.grandTotalAnnual.scontoPush)}
                            </td>
                            <td className="py-3 px-3 text-right text-emerald-300 whitespace-nowrap">
                              {formatEuro(strutturaMonthlyReport.grandTotalAnnual.margineNetto)}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {formatPct(strutturaMonthlyReport.grandTotalAnnual.quotaMarginePct)}
                            </td>
                            <td className="py-3 px-4 text-right text-slate-200 whitespace-nowrap">
                              {formatEuro(strutturaMonthlyReport.grandTotalAnnual.margineMedio)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </section>

                  {/* Card 2: Dettaglio Mensile per Struttura (Gen–Dic + Progressivo + Anno) */}
                  <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                          Andamento Mensile per Struttura — {strutturaMonthlyReport.year}
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Ripartizione mese per mese di pratiche, mix percentuale sul mese e margine
                          netto finanziamenti.
                        </p>
                      </div>

                      <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200 shrink-0">
                        <button
                          type="button"
                          onClick={() => setStrutturaMatrixMode('MARGINE')}
                          className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            strutturaMatrixMode === 'MARGINE'
                              ? 'bg-white text-[#0B1F42] shadow-xs'
                              : 'text-slate-600 hover:text-[#0B1F42]'
                          }`}
                        >
                          Margine Netto (€)
                        </button>
                        <button
                          type="button"
                          onClick={() => setStrutturaMatrixMode('PRATICHE')}
                          className={`px-3 py-1 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            strutturaMatrixMode === 'PRATICHE'
                              ? 'bg-white text-[#0B1F42] shadow-xs'
                              : 'text-slate-600 hover:text-[#0B1F42]'
                          }`}
                        >
                          Numero &amp; Mix (%)
                        </button>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-3 px-4 whitespace-nowrap sticky left-0 bg-slate-50 z-10 min-w-[185px]">
                              Struttura
                            </th>
                            {FI_MONTH_CODES.map((m) => (
                              <th
                                key={m}
                                className="py-3 px-2.5 text-right whitespace-nowrap font-mono"
                              >
                                {FI_MONTH_SHORT_IT[m]}
                              </th>
                            ))}
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-blue-50/70 text-[#1E3A8A]">
                              Prog. {strutturaMonthlyReport.ytdCutoffLabel}
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-slate-100 text-[#0B1F42]">
                              Totale Anno
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                          {strutturaMonthlyReport.rows.map((row) => (
                            <tr
                              key={row.strutturaKey}
                              className="hover:bg-slate-50/80 transition-colors"
                            >
                              <td className="py-2.5 px-4 font-sans font-bold text-[#0B1F42] whitespace-nowrap sticky left-0 bg-white z-10 border-r border-slate-100">
                                {row.label}
                              </td>
                              {FI_MONTH_CODES.map((m) => {
                                const cell = row.months[m];
                                const isInYtd = m <= strutturaMonthlyReport.ytdCutoffMonth;
                                return (
                                  <td
                                    key={m}
                                    className={`py-2.5 px-2.5 text-right whitespace-nowrap ${
                                      isInYtd ? '' : 'opacity-65'
                                    }`}
                                  >
                                    {cell.pratiche === 0 ? (
                                      <span className="text-slate-300">—</span>
                                    ) : strutturaMatrixMode === 'MARGINE' ? (
                                      <div>
                                        <div className="font-bold text-[#0B1F42]">
                                          {formatEuroCompact(cell.margineNetto)}
                                        </div>
                                        <div className="text-[10px] text-slate-500">
                                          {cell.pratiche} ({cell.quotaPratichePct.toFixed(0)}%)
                                        </div>
                                      </div>
                                    ) : (
                                      <div>
                                        <div className="font-bold text-[#0B1F42]">
                                          {cell.pratiche}{' '}
                                          <span className="text-[10px] font-semibold text-[#B00014]">
                                            ({cell.quotaPratichePct.toFixed(0)}%)
                                          </span>
                                        </div>
                                        <div className="text-[10px] text-slate-500">
                                          {formatEuroCompact(cell.margineNetto)}
                                        </div>
                                      </div>
                                    )}
                                  </td>
                                );
                              })}
                              <td className="py-2.5 px-3 text-right bg-blue-50/40 whitespace-nowrap">
                                {strutturaMatrixMode === 'MARGINE' ? (
                                  <div>
                                    <div className="font-extrabold text-[#1E3A8A]">
                                      {formatEuroCompact(row.ytd.margineNetto)}
                                    </div>
                                    <div className="text-[10px] text-slate-500">
                                      {row.ytd.pratiche} ({formatPct(row.ytd.quotaPratichePct)})
                                    </div>
                                  </div>
                                ) : (
                                  <div>
                                    <div className="font-extrabold text-[#1E3A8A]">
                                      {row.ytd.pratiche} ({formatPct(row.ytd.quotaPratichePct)})
                                    </div>
                                    <div className="text-[10px] text-slate-500">
                                      {formatEuroCompact(row.ytd.margineNetto)}
                                    </div>
                                  </div>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right bg-slate-50 whitespace-nowrap">
                                {strutturaMatrixMode === 'MARGINE' ? (
                                  <div>
                                    <div className="font-extrabold text-emerald-700">
                                      {formatEuro(row.annual.margineNetto)}
                                    </div>
                                    <div className="text-[10px] text-slate-500">
                                      {row.annual.pratiche} ({formatPct(row.annual.quotaPratichePct)})
                                    </div>
                                  </div>
                                ) : (
                                  <div>
                                    <div className="font-extrabold text-[#0B1F42]">
                                      {row.annual.pratiche} ({formatPct(row.annual.quotaPratichePct)})
                                    </div>
                                    <div className="text-[10px] text-emerald-700 font-semibold">
                                      {formatEuroCompact(row.annual.margineNetto)}
                                    </div>
                                  </div>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="bg-[#0B1F42] text-white font-mono tabular-nums font-bold">
                            <td className="py-3 px-4 font-sans text-xs whitespace-nowrap sticky left-0 bg-[#0B1F42] z-10">
                              TOTALE MENSILE
                            </td>
                            {FI_MONTH_CODES.map((m) => {
                              const mt = strutturaMonthlyReport.monthlyTotals[m];
                              return (
                                <td key={m} className="py-3 px-2.5 text-right whitespace-nowrap">
                                  {mt.pratiche === 0 ? (
                                    <span className="text-slate-400">—</span>
                                  ) : strutturaMatrixMode === 'MARGINE' ? (
                                    <div>
                                      <div>{formatEuroCompact(mt.margineNetto)}</div>
                                      <div className="text-[10px] font-normal text-slate-300">
                                        {mt.pratiche} pr.
                                      </div>
                                    </div>
                                  ) : (
                                    <div>
                                      <div>{mt.pratiche}</div>
                                      <div className="text-[10px] font-normal text-slate-300">
                                        {formatEuroCompact(mt.margineNetto)}
                                      </div>
                                    </div>
                                  )}
                                </td>
                              );
                            })}
                            <td className="py-3 px-3 text-right bg-[#1E3A8A] whitespace-nowrap">
                              {strutturaMatrixMode === 'MARGINE' ? (
                                <div>
                                  <div>
                                    {formatEuroCompact(
                                      strutturaMonthlyReport.grandTotalYtd.margineNetto
                                    )}
                                  </div>
                                  <div className="text-[10px] font-normal text-blue-200">
                                    {strutturaMonthlyReport.grandTotalYtd.pratiche} pr.
                                  </div>
                                </div>
                              ) : (
                                <div>
                                  <div>{strutturaMonthlyReport.grandTotalYtd.pratiche} (100%)</div>
                                  <div className="text-[10px] font-normal text-blue-200">
                                    {formatEuroCompact(
                                      strutturaMonthlyReport.grandTotalYtd.margineNetto
                                    )}
                                  </div>
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right text-emerald-300 whitespace-nowrap">
                              {strutturaMatrixMode === 'MARGINE' ? (
                                <div>
                                  <div>
                                    {formatEuro(strutturaMonthlyReport.grandTotalAnnual.margineNetto)}
                                  </div>
                                  <div className="text-[10px] font-normal text-slate-300">
                                    {strutturaMonthlyReport.grandTotalAnnual.pratiche} pr.
                                  </div>
                                </div>
                              ) : (
                                <div>
                                  <div>
                                    {strutturaMonthlyReport.grandTotalAnnual.pratiche} (100%)
                                  </div>
                                  <div className="text-[10px] font-normal text-slate-300">
                                    {formatEuroCompact(
                                      strutturaMonthlyReport.grandTotalAnnual.margineNetto
                                    )}
                                  </div>
                                </div>
                              )}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </section>
                </div>
              )}

              {/* SUB-REPORT 3: INDICI P.V.R. / F.P.R. / I.P.P. (MENSILE + VENDITORE × MESE + PESI POLIZZE) */}
              {vendutoReportView === 'indici_pvr_fpr_ipp' && (
                <div className="space-y-4">
                  {/* Executive 3-Index Summary Strip */}
                  <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    {/* P.V.R. */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#0B1F42] tracking-wide">
                          INDICE P.V.R.
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          Margine F&amp;I / Vetture Vendute
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-3 pt-1">
                        <div>
                          <div className="text-[11px] font-semibold text-[#1E3A8A]">
                            Progressivo ({kpiIndicesReport.ytdCutoffLabel})
                          </div>
                          <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42]">
                            {formatEuro(kpiIndicesReport.ytdTotal.pvr)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[11px] font-medium text-slate-500">
                            Anno {kpiIndicesReport.year}
                          </div>
                          <div className="font-mono tabular-nums text-lg font-bold text-slate-700">
                            {formatEuro(kpiIndicesReport.annualTotal.pvr)}
                          </div>
                        </div>
                      </div>
                      <div className="pt-2 border-t border-slate-100 text-[11px] font-mono tabular-nums text-slate-500">
                        Prog.: {formatEuroCompact(kpiIndicesReport.ytdTotal.margineNettoFi)} ÷{' '}
                        {kpiIndicesReport.ytdTotal.vettureVendute} vetture totali
                      </div>
                    </div>

                    {/* F.P.R. */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-[#B00014] tracking-wide">
                          INDICE F.P.R.
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          Penetrazione Finanziaria
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-3 pt-1">
                        <div>
                          <div className="text-[11px] font-semibold text-[#1E3A8A]">
                            Progressivo ({kpiIndicesReport.ytdCutoffLabel})
                          </div>
                          <div className="font-mono tabular-nums text-2xl font-extrabold text-[#B00014]">
                            {formatPct(kpiIndicesReport.ytdTotal.fpr)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[11px] font-medium text-slate-500">
                            Anno {kpiIndicesReport.year}
                          </div>
                          <div className="font-mono tabular-nums text-lg font-bold text-slate-700">
                            {formatPct(kpiIndicesReport.annualTotal.fpr)}
                          </div>
                        </div>
                      </div>
                      <div className="pt-2 border-t border-slate-100 text-[11px] font-mono tabular-nums text-slate-500">
                        Prog.: {kpiIndicesReport.ytdTotal.praticheFi} pratiche F&amp;I ÷{' '}
                        {kpiIndicesReport.ytdTotal.vettureVendute} vetture vendute
                      </div>
                    </div>

                    {/* I.P.P. */}
                    <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-emerald-800 tracking-wide">
                          INDICE I.P.P.
                        </span>
                        <span className="text-[11px] font-mono text-slate-500">
                          Penetrazione Assicurativa Ponderata
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-3 pt-1">
                        <div>
                          <div className="text-[11px] font-semibold text-[#1E3A8A]">
                            Progressivo ({kpiIndicesReport.ytdCutoffLabel})
                          </div>
                          <div className="font-mono tabular-nums text-2xl font-extrabold text-emerald-700">
                            {kpiIndicesReport.ytdTotal.ippSuFinanziato.toFixed(2)}{' '}
                            <span className="text-xs font-bold text-slate-500">pt/F&amp;I</span>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-[11px] font-medium text-slate-500">
                            Anno {kpiIndicesReport.year}
                          </div>
                          <div className="font-mono tabular-nums text-lg font-bold text-slate-700">
                            {kpiIndicesReport.annualTotal.ippSuFinanziato.toFixed(2)} pt
                          </div>
                        </div>
                      </div>
                      <div className="pt-2 border-t border-slate-100 text-[11px] font-mono tabular-nums text-slate-500">
                        {kpiIndicesReport.ytdTotal.puntiIpp.toFixed(1)} pt ponderati ·{' '}
                        {kpiIndicesReport.ytdTotal.ippSuVenduto.toFixed(2)} pt/vett. venduta
                      </div>
                    </div>
                  </section>

                  {/* Monthly P.V.R. / F.P.R. / I.P.P. Table + Running Progressivo */}
                  <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                          Andamento Mensile Indici P.V.R. · F.P.R. · I.P.P. — {kpiIndicesReport.year}
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Valori del singolo mese affiancati dal Progressivo Cumulato da Gennaio
                          (cutoff selezionato: {kpiIndicesReport.ytdCutoffLabel})
                        </p>
                      </div>
                      <ReportExportActions
                        onExcel={() => exportFiKpiIndicesToExcel(activeCompany, kpiIndicesReport)}
                        onPdf={() =>
                          printFiKpiIndicesPdf(activeCompany, kpiIndicesReport, opName)
                        }
                      />
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-3 px-4 whitespace-nowrap sticky left-0 bg-slate-50 z-10">
                              Mese
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Vett. Vend.</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Prat. F&amp;I</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">
                              Margine Netto F&amp;I
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-slate-100">
                              P.V.R. Mese
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-slate-100">
                              F.P.R. Mese
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-slate-100/70">
                              Punti I.P.P.
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-slate-100">
                              I.P.P. Mese
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-blue-50 text-[#1E3A8A]">
                              P.V.R. Prog.
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-blue-50 text-[#1E3A8A]">
                              F.P.R. Prog.
                            </th>
                            <th className="py-3 px-4 text-right whitespace-nowrap bg-blue-50 text-[#1E3A8A]">
                              I.P.P. Prog.
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {kpiIndicesReport.months.map((m) => {
                            const isCutoff = m.month === kpiIndicesReport.ytdCutoffMonth;
                            const hasData = m.metrics.vettureVendute > 0;
                            return (
                              <tr
                                key={m.month}
                                className={`transition-colors ${
                                  isCutoff ? 'bg-blue-50/50 hover:bg-blue-50/70' : 'hover:bg-slate-50/80'
                                }`}
                              >
                                <td
                                  className={`py-2.5 px-4 font-bold text-[#0B1F42] whitespace-nowrap sticky left-0 z-10 ${
                                    isCutoff ? 'bg-blue-50' : 'bg-white'
                                  }`}
                                >
                                  <span className="font-mono text-slate-400 mr-1.5">
                                    {m.month}
                                  </span>
                                  {m.label}
                                  {isCutoff && (
                                    <span className="ml-1.5 text-[10px] font-mono font-bold text-[#1E3A8A]">
                                      · YTD
                                    </span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                  {hasData ? m.metrics.vettureVendute : <span className="text-slate-300">—</span>}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-[#0B1F42] whitespace-nowrap">
                                  {hasData ? m.metrics.praticheFi : <span className="text-slate-300">—</span>}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                  {hasData ? (
                                    formatEuroCompact(m.metrics.margineNettoFi)
                                  ) : (
                                    <span className="text-slate-300">—</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#0B1F42] bg-slate-50 whitespace-nowrap">
                                  {hasData ? formatEuroCompact(m.metrics.pvr) : <span className="text-slate-300">—</span>}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#B00014] bg-slate-50 whitespace-nowrap">
                                  {hasData ? formatPct(m.metrics.fpr) : <span className="text-slate-300">—</span>}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 bg-slate-50/50 whitespace-nowrap">
                                  {hasData ? m.metrics.puntiIpp.toFixed(1) : <span className="text-slate-300">—</span>}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-emerald-700 bg-slate-50 whitespace-nowrap">
                                  {hasData ? (
                                    <div>
                                      <div>{m.metrics.ippSuFinanziato.toFixed(2)}</div>
                                      <div className="text-[10px] font-normal text-slate-400">
                                        {m.metrics.ippSuVenduto.toFixed(2)}/v
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="text-slate-300">—</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-extrabold text-[#1E3A8A] bg-blue-50/40 whitespace-nowrap">
                                  {m.cumulative.vettureVendute > 0 ? (
                                    formatEuroCompact(m.cumulative.pvr)
                                  ) : (
                                    <span className="text-slate-300">—</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#1E3A8A] bg-blue-50/40 whitespace-nowrap">
                                  {m.cumulative.vettureVendute > 0 ? (
                                    formatPct(m.cumulative.fpr)
                                  ) : (
                                    <span className="text-slate-300">—</span>
                                  )}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono tabular-nums font-extrabold text-emerald-800 bg-blue-50/60 whitespace-nowrap">
                                  {m.cumulative.vettureVendute > 0 ? (
                                    <div>
                                      <div>{m.cumulative.ippSuFinanziato.toFixed(2)}</div>
                                      <div className="text-[10px] font-normal text-slate-500">
                                        {m.cumulative.ippSuVenduto.toFixed(2)}/v
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="text-slate-300">—</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr className="bg-[#1E3A8A] text-white font-mono tabular-nums font-bold border-b border-blue-900/60">
                            <td className="py-3 px-4 font-sans text-xs whitespace-nowrap sticky left-0 bg-[#1E3A8A] z-10">
                              PROGRESSIVO {kpiIndicesReport.ytdCutoffLabel}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {kpiIndicesReport.ytdTotal.vettureVendute}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {kpiIndicesReport.ytdTotal.praticheFi}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {formatEuroCompact(kpiIndicesReport.ytdTotal.margineNettoFi)}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {formatEuro(kpiIndicesReport.ytdTotal.pvr)}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {formatPct(kpiIndicesReport.ytdTotal.fpr)}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {kpiIndicesReport.ytdTotal.puntiIpp.toFixed(1)}
                            </td>
                            <td className="py-3 px-3 text-right text-emerald-300 whitespace-nowrap">
                              {kpiIndicesReport.ytdTotal.ippSuFinanziato.toFixed(2)}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {formatEuro(kpiIndicesReport.ytdTotal.pvr)}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {formatPct(kpiIndicesReport.ytdTotal.fpr)}
                            </td>
                            <td className="py-3 px-4 text-right text-emerald-300 whitespace-nowrap">
                              {kpiIndicesReport.ytdTotal.ippSuFinanziato.toFixed(2)}
                            </td>
                          </tr>
                          <tr className="bg-[#0B1F42] text-white font-mono tabular-nums font-bold">
                            <td className="py-3 px-4 font-sans text-xs whitespace-nowrap sticky left-0 bg-[#0B1F42] z-10">
                              TOTALE ANNO {kpiIndicesReport.year}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {kpiIndicesReport.annualTotal.vettureVendute}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {kpiIndicesReport.annualTotal.praticheFi}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {formatEuroCompact(kpiIndicesReport.annualTotal.margineNettoFi)}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {formatEuro(kpiIndicesReport.annualTotal.pvr)}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {formatPct(kpiIndicesReport.annualTotal.fpr)}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {kpiIndicesReport.annualTotal.puntiIpp.toFixed(1)}
                            </td>
                            <td className="py-3 px-3 text-right text-emerald-300 whitespace-nowrap">
                              {kpiIndicesReport.annualTotal.ippSuFinanziato.toFixed(2)}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {formatEuro(kpiIndicesReport.annualTotal.pvr)}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {formatPct(kpiIndicesReport.annualTotal.fpr)}
                            </td>
                            <td className="py-3 px-4 text-right text-emerald-300 whitespace-nowrap">
                              {kpiIndicesReport.annualTotal.ippSuFinanziato.toFixed(2)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </section>

                  {/* Venditore diviso per Mese — Indici P.V.R. / F.P.R. / I.P.P. */}
                  <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                          Indici per Venditore divisi per Mese — Anno {kpiIndicesReport.year}
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Confronto mensile (Gen–Dic), Progressivo {kpiIndicesReport.ytdCutoffLabel} e
                          Totale Anno per singolo consulente di vendita
                        </p>
                      </div>

                      <div className="inline-flex flex-wrap items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200">
                        {(
                          [
                            { id: 'PVR', label: 'P.V.R. (€/vett.)' },
                            { id: 'FPR', label: 'F.P.R. (%)' },
                            { id: 'IPP', label: 'I.P.P. (pt/F&I)' },
                            { id: 'COMPLETO', label: 'Riepilogo Completo' },
                          ] as { id: IndicesSellerMetricMode; label: string }[]
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setIndicesSellerMetric(tab.id)}
                            className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              indicesSellerMetric === tab.id
                                ? 'bg-white text-[#0B1F42] shadow-xs'
                                : 'text-slate-600 hover:text-[#0B1F42]'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {kpiIndicesReport.sellerRows.length === 0 ? (
                      <div className="py-12 px-6 text-center text-xs text-slate-500">
                        Nessun contratto venduto trovato per il {kpiIndicesReport.year} con i filtri
                        selezionati.
                      </div>
                    ) : indicesSellerMetric === 'COMPLETO' ? (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                              <th className="py-3 px-4 whitespace-nowrap sticky left-0 bg-slate-50 z-10 min-w-[160px]">
                                Venditore
                              </th>
                              <th className="py-3 px-3 text-right whitespace-nowrap bg-blue-50/70 text-[#1E3A8A]">
                                Vett. ({kpiIndicesReport.ytdCutoffLabel})
                              </th>
                              <th className="py-3 px-3 text-right whitespace-nowrap bg-blue-50/70 text-[#1E3A8A]">
                                F&amp;I ({kpiIndicesReport.ytdCutoffLabel})
                              </th>
                              <th className="py-3 px-3 text-right whitespace-nowrap bg-blue-50 text-[#1E3A8A]">
                                P.V.R. Prog.
                              </th>
                              <th className="py-3 px-3 text-right whitespace-nowrap bg-blue-50 text-[#1E3A8A]">
                                F.P.R. Prog.
                              </th>
                              <th className="py-3 px-3 text-right whitespace-nowrap bg-blue-50 text-[#1E3A8A]">
                                I.P.P. Prog.
                              </th>
                              <th className="py-3 px-3 text-right whitespace-nowrap bg-slate-100/70">
                                Vett. Anno
                              </th>
                              <th className="py-3 px-3 text-right whitespace-nowrap bg-slate-100">
                                P.V.R. Anno
                              </th>
                              <th className="py-3 px-3 text-right whitespace-nowrap bg-slate-100">
                                F.P.R. Anno
                              </th>
                              <th className="py-3 px-4 text-right whitespace-nowrap bg-slate-100">
                                I.P.P. Anno
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {kpiIndicesReport.sellerRows.map((sr) => (
                              <tr key={sr.venditore} className="hover:bg-slate-50/80 transition-colors">
                                <td className="py-2.5 px-4 font-bold text-[#0B1F42] whitespace-nowrap sticky left-0 bg-white z-10">
                                  {sr.venditore}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums bg-blue-50/20 whitespace-nowrap">
                                  {sr.ytd.vettureVendute}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums bg-blue-50/20 whitespace-nowrap">
                                  {sr.ytd.praticheFi}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-extrabold text-[#1E3A8A] bg-blue-50/40 whitespace-nowrap">
                                  {formatEuroCompact(sr.ytd.pvr)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#B00014] bg-blue-50/40 whitespace-nowrap">
                                  {formatPct(sr.ytd.fpr)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-emerald-700 bg-blue-50/40 whitespace-nowrap">
                                  {sr.ytd.ippSuFinanziato.toFixed(2)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 bg-slate-50/50 whitespace-nowrap">
                                  {sr.annual.vettureVendute}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-extrabold text-[#0B1F42] bg-slate-50 whitespace-nowrap">
                                  {formatEuroCompact(sr.annual.pvr)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#B00014] bg-slate-50 whitespace-nowrap">
                                  {formatPct(sr.annual.fpr)}
                                </td>
                                <td className="py-2.5 px-4 text-right font-mono tabular-nums font-extrabold text-emerald-700 bg-slate-50 whitespace-nowrap">
                                  {sr.annual.ippSuFinanziato.toFixed(2)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="bg-[#0B1F42] text-white font-mono tabular-nums font-bold">
                              <td className="py-3 px-4 font-sans text-xs whitespace-nowrap sticky left-0 bg-[#0B1F42] z-10">
                                TOTALE AZIENDA ({kpiIndicesReport.sellerRows.length} vend.)
                              </td>
                              <td className="py-3 px-3 text-right bg-[#1E3A8A] whitespace-nowrap">
                                {kpiIndicesReport.ytdTotal.vettureVendute}
                              </td>
                              <td className="py-3 px-3 text-right bg-[#1E3A8A] whitespace-nowrap">
                                {kpiIndicesReport.ytdTotal.praticheFi}
                              </td>
                              <td className="py-3 px-3 text-right bg-[#1E3A8A] whitespace-nowrap">
                                {formatEuroCompact(kpiIndicesReport.ytdTotal.pvr)}
                              </td>
                              <td className="py-3 px-3 text-right bg-[#1E3A8A] whitespace-nowrap">
                                {formatPct(kpiIndicesReport.ytdTotal.fpr)}
                              </td>
                              <td className="py-3 px-3 text-right bg-[#1E3A8A] text-emerald-300 whitespace-nowrap">
                                {kpiIndicesReport.ytdTotal.ippSuFinanziato.toFixed(2)}
                              </td>
                              <td className="py-3 px-3 text-right whitespace-nowrap">
                                {kpiIndicesReport.annualTotal.vettureVendute}
                              </td>
                              <td className="py-3 px-3 text-right whitespace-nowrap">
                                {formatEuroCompact(kpiIndicesReport.annualTotal.pvr)}
                              </td>
                              <td className="py-3 px-3 text-right whitespace-nowrap">
                                {formatPct(kpiIndicesReport.annualTotal.fpr)}
                              </td>
                              <td className="py-3 px-4 text-right text-emerald-300 whitespace-nowrap">
                                {kpiIndicesReport.annualTotal.ippSuFinanziato.toFixed(2)}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                              <th className="py-3 px-4 whitespace-nowrap sticky left-0 bg-slate-50 z-10 min-w-[160px]">
                                Venditore
                              </th>
                              {FI_MONTH_CODES.map((m) => (
                                <th
                                  key={m}
                                  className={`py-3 px-2.5 text-right whitespace-nowrap ${
                                    m === kpiIndicesReport.ytdCutoffMonth
                                      ? 'bg-blue-50 text-[#0B1F42]'
                                      : ''
                                  }`}
                                >
                                  {FI_MONTH_SHORT_IT[m]}
                                </th>
                              ))}
                              <th className="py-3 px-3 text-right whitespace-nowrap bg-blue-50 text-[#1E3A8A]">
                                Prog. {kpiIndicesReport.ytdCutoffLabel}
                              </th>
                              <th className="py-3 px-3 text-right whitespace-nowrap bg-slate-100">
                                Anno {kpiIndicesReport.year}
                              </th>
                              <th className="py-3 px-3 text-right whitespace-nowrap bg-slate-100/70">
                                F&amp;I / Vett.
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {kpiIndicesReport.sellerRows.map((sr) => (
                              <tr key={sr.venditore} className="hover:bg-slate-50/80 transition-colors">
                                <td className="py-2.5 px-4 font-bold text-[#0B1F42] whitespace-nowrap sticky left-0 bg-white z-10">
                                  {sr.venditore}
                                </td>
                                {FI_MONTH_CODES.map((m) => {
                                  const cell = sr.months[m];
                                  const isCutoff = m === kpiIndicesReport.ytdCutoffMonth;
                                  const empty = cell.vettureVendute === 0;
                                  return (
                                    <td
                                      key={m}
                                      className={`py-2.5 px-2.5 text-right font-mono tabular-nums whitespace-nowrap ${
                                        isCutoff ? 'bg-blue-50/40' : ''
                                      }`}
                                    >
                                      {empty ? (
                                        <span className="text-slate-300">—</span>
                                      ) : indicesSellerMetric === 'PVR' ? (
                                        <div>
                                          <div className="font-semibold text-[#0B1F42]">
                                            {formatEuroCompact(cell.pvr)}
                                          </div>
                                          <div className="text-[10px] text-slate-400">
                                            {cell.vettureVendute}v
                                          </div>
                                        </div>
                                      ) : indicesSellerMetric === 'FPR' ? (
                                        <div>
                                          <div className="font-semibold text-[#B00014]">
                                            {formatPct(cell.fpr)}
                                          </div>
                                          <div className="text-[10px] text-slate-400">
                                            {cell.praticheFi}/{cell.vettureVendute}
                                          </div>
                                        </div>
                                      ) : (
                                        <div>
                                          <div className="font-semibold text-emerald-700">
                                            {cell.praticheFi > 0
                                              ? cell.ippSuFinanziato.toFixed(2)
                                              : '0.00'}
                                          </div>
                                          <div className="text-[10px] text-slate-400">
                                            {cell.puntiIpp.toFixed(1)}pt
                                          </div>
                                        </div>
                                      )}
                                    </td>
                                  );
                                })}
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-extrabold text-[#1E3A8A] bg-blue-50/60 whitespace-nowrap">
                                  {indicesSellerMetric === 'PVR'
                                    ? formatEuroCompact(sr.ytd.pvr)
                                    : indicesSellerMetric === 'FPR'
                                      ? formatPct(sr.ytd.fpr)
                                      : sr.ytd.ippSuFinanziato.toFixed(2)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums font-extrabold text-[#0B1F42] bg-slate-50 whitespace-nowrap">
                                  {indicesSellerMetric === 'PVR'
                                    ? formatEuroCompact(sr.annual.pvr)
                                    : indicesSellerMetric === 'FPR'
                                      ? formatPct(sr.annual.fpr)
                                      : sr.annual.ippSuFinanziato.toFixed(2)}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 bg-slate-50/60 whitespace-nowrap">
                                  {sr.annual.praticheFi}/{sr.annual.vettureVendute}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot>
                            <tr className="bg-[#0B1F42] text-white font-mono tabular-nums font-bold">
                              <td className="py-3 px-4 font-sans text-xs whitespace-nowrap sticky left-0 bg-[#0B1F42] z-10">
                                TOTALE AZIENDA
                              </td>
                              {kpiIndicesReport.months.map((m) => (
                                <td key={m.month} className="py-3 px-2.5 text-right whitespace-nowrap">
                                  {m.metrics.vettureVendute === 0 ? (
                                    <span className="text-slate-400">—</span>
                                  ) : indicesSellerMetric === 'PVR' ? (
                                    formatEuroCompact(m.metrics.pvr)
                                  ) : indicesSellerMetric === 'FPR' ? (
                                    formatPct(m.metrics.fpr)
                                  ) : (
                                    m.metrics.ippSuFinanziato.toFixed(2)
                                  )}
                                </td>
                              ))}
                              <td className="py-3 px-3 text-right bg-[#1E3A8A] whitespace-nowrap">
                                {indicesSellerMetric === 'PVR'
                                  ? formatEuroCompact(kpiIndicesReport.ytdTotal.pvr)
                                  : indicesSellerMetric === 'FPR'
                                    ? formatPct(kpiIndicesReport.ytdTotal.fpr)
                                    : kpiIndicesReport.ytdTotal.ippSuFinanziato.toFixed(2)}
                              </td>
                              <td className="py-3 px-3 text-right text-emerald-300 whitespace-nowrap">
                                {indicesSellerMetric === 'PVR'
                                  ? formatEuroCompact(kpiIndicesReport.annualTotal.pvr)
                                  : indicesSellerMetric === 'FPR'
                                    ? formatPct(kpiIndicesReport.annualTotal.fpr)
                                    : kpiIndicesReport.annualTotal.ippSuFinanziato.toFixed(2)}
                              </td>
                              <td className="py-3 px-3 text-right text-slate-200 whitespace-nowrap">
                                {kpiIndicesReport.annualTotal.praticheFi}/
                                {kpiIndicesReport.annualTotal.vettureVendute}
                              </td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    )}
                  </section>

                  {/* Tabella Griglia Pesi & Incidenza Polizze I.P.P. (12 garanzie esatte) */}
                  <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-200">
                      <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                        Griglia Pesi &amp; Incidenza Polizze I.P.P.
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Ponderazione applicata ad ogni pratica finanziaria con polizze/servizi
                        attivi · Totale punti {kpiIndicesReport.ytdCutoffLabel}:{' '}
                        <strong className="font-mono text-[#0B1F42]">
                          {kpiIndicesReport.ytdTotal.puntiIpp.toFixed(1)} pt
                        </strong>{' '}
                        · Totale anno:{' '}
                        <strong className="font-mono text-[#0B1F42]">
                          {kpiIndicesReport.annualTotal.puntiIpp.toFixed(1)} pt
                        </strong>
                      </p>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-3 px-4 whitespace-nowrap">Polizza / Garanzia</th>
                            <th className="py-3 px-3 whitespace-nowrap">Criterio</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Peso Unit.</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-blue-50/70 text-[#1E3A8A]">
                              Attive ({kpiIndicesReport.ytdCutoffLabel})
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-blue-50/70 text-[#1E3A8A]">
                              % su F&amp;I
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-blue-50 text-[#1E3A8A]">
                              Punti ({kpiIndicesReport.ytdCutoffLabel})
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-slate-100/70">
                              Attive Anno
                            </th>
                            <th className="py-3 px-3 text-right whitespace-nowrap bg-slate-100/70">
                              % su F&amp;I
                            </th>
                            <th className="py-3 px-4 text-right whitespace-nowrap bg-slate-100">
                              Punti Anno
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {kpiIndicesReport.policyBreakdown.map((p) => (
                            <tr key={p.key} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-2.5 px-4 font-bold text-[#0B1F42] whitespace-nowrap">
                                {p.label}
                              </td>
                              <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                                {p.criterio}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-extrabold text-[#B00014] whitespace-nowrap">
                                {p.peso.toFixed(1)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums bg-blue-50/20 whitespace-nowrap">
                                {p.praticheAttiveYtd}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 bg-blue-50/20 whitespace-nowrap">
                                {formatPct(p.penetrazioneFiYtdPct)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums font-bold text-[#1E3A8A] bg-blue-50/40 whitespace-nowrap">
                                {p.puntiTotaliYtd.toFixed(1)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums bg-slate-50/50 whitespace-nowrap">
                                {p.praticheAttiveAnno}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 bg-slate-50/50 whitespace-nowrap">
                                {formatPct(p.penetrazioneFiAnnoPct)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold text-emerald-700 bg-slate-50 whitespace-nowrap">
                                {p.puntiTotaliAnno.toFixed(1)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="bg-[#0B1F42] text-white font-mono tabular-nums font-bold">
                            <td colSpan={3} className="py-3 px-4 font-sans text-xs whitespace-nowrap">
                              TOTALE PUNTI PONDERATI &amp; INDICE I.P.P.
                            </td>
                            <td className="py-3 px-3 text-right bg-[#1E3A8A] whitespace-nowrap">
                              {kpiIndicesReport.ytdTotal.praticheFi} F&amp;I
                            </td>
                            <td className="py-3 px-3 text-right bg-[#1E3A8A] text-emerald-300 whitespace-nowrap">
                              {kpiIndicesReport.ytdTotal.ippSuFinanziato.toFixed(2)} pt/F&amp;I
                            </td>
                            <td className="py-3 px-3 text-right bg-[#1E3A8A] whitespace-nowrap">
                              {kpiIndicesReport.ytdTotal.puntiIpp.toFixed(1)}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {kpiIndicesReport.annualTotal.praticheFi} F&amp;I
                            </td>
                            <td className="py-3 px-3 text-right text-emerald-300 whitespace-nowrap">
                              {kpiIndicesReport.annualTotal.ippSuFinanziato.toFixed(2)} pt/F&amp;I
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              {kpiIndicesReport.annualTotal.puntiIpp.toFixed(1)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </section>
                </div>
              )}

              {/* SUB-REPORT 3: ELENCO ANALITICO PRATICHE */}
              {vendutoReportView === 'analitico' && (
                <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                        Report Analitico Finanziamenti Venduto
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {analytics.venduto.rows.length} pratiche F&amp;I · Remunerazione Finanziamento{' '}
                        <span className="font-mono tabular-nums font-semibold text-slate-700">
                          {formatEuro(analytics.venduto.kpis.remunerazioneFinanziamentoTot)}
                        </span>{' '}
                        · Servizi{' '}
                        <span className="font-mono tabular-nums font-semibold text-slate-700">
                          {formatEuro(analytics.venduto.kpis.remunerazioneServiziTot)}
                        </span>{' '}
                        · Sconto Push{' '}
                        <span className="font-mono tabular-nums font-semibold text-[#B00014]">
                          -{formatEuro(analytics.venduto.kpis.scontoPushTot)}
                        </span>
                      </p>
                    </div>
                    <ReportExportActions
                      onExcel={() =>
                        exportFiVendutoToExcel(activeCompany, analytics.venduto, periodLabel)
                      }
                      onPdf={() =>
                        printFiAnalyticsPdf({
                          company: activeCompany,
                          scope: 'venduto',
                          viewKind: 'report',
                          periodLabel,
                          analytics,
                        })
                      }
                    />
                  </div>

                  {analytics.venduto.rows.length === 0 ? (
                <div className="py-14 px-6 text-center space-y-2">
                  <p className="text-sm font-bold text-[#0B1F42]">
                    Nessuna pratica Venduto F&amp;I trovata
                  </p>
                  <p className="text-xs text-slate-500">
                    Modifica i filtri di periodo, finanziaria o stato per visualizzare i contratti
                    Rateali, Leasing o Noleggio registrati nel Venduto.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <th className="py-3 px-4 whitespace-nowrap">Data / Contratto</th>
                        <th className="py-3 px-3 whitespace-nowrap">Cliente &amp; Venditore</th>
                        <th className="py-3 px-3 whitespace-nowrap">Veicolo / Canale</th>
                        <th className="py-3 px-3 whitespace-nowrap">Finanziaria &amp; Struttura</th>
                        <th className="py-3 px-3 whitespace-nowrap">Stato F&amp;I</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">Importo</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">Tasso / Dur.</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">Rem. Fin.</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">Rem. Servizi</th>
                        <th className="py-3 px-3 text-right whitespace-nowrap">Push</th>
                        <th className="py-3 px-4 text-right whitespace-nowrap">Margine Netto</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {analytics.venduto.rows.map((r) => (
                        <tr
                          key={r.sale.id}
                          className="hover:bg-slate-50/80 transition-colors align-top"
                        >
                          <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                            <div className="font-bold text-[#0B1F42]">{r.sale.numeroContratto}</div>
                            <div className="text-[11px] text-slate-500">
                              {formatFiDateIT(r.dataContratto)}
                            </div>
                          </td>
                          <td className="py-3 px-3 min-w-[160px]">
                            <div className="font-bold text-[#0B1F42]">{r.sale.clienteNome}</div>
                            <div className="text-[11px] text-slate-500">
                              {r.sale.venditoreNome || '—'} · {r.sale.sede || '—'}
                            </div>
                          </td>
                          <td className="py-3 px-3 min-w-[155px]">
                            <div className="font-semibold text-slate-800">
                              {r.sale.marca} {r.sale.modello}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              {getFiSaleSegmentLabel(r.sale)} ·{' '}
                              {BO_SALE_PAYMENT_LABELS[r.sale.modalitaPagamento]}
                              {r.sale.targa ? ` · ${r.sale.targa}` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3 min-w-[165px]">
                            <div className="font-bold text-[#0B1F42]">{r.finanziaria}</div>
                            <div className="text-[11px] text-slate-500">
                              {r.struttura}
                              {r.tipoFinanziamento !== '—' ? ` · ${r.tipoFinanziamento}` : ''}
                            </div>
                            {r.serviziSummary && (
                              <div
                                className="text-[11px] text-slate-500 truncate max-w-[210px] mt-0.5"
                                title={r.serviziSummary}
                              >
                                Servizi: {r.serviziSummary}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`text-xs font-bold ${
                                r.isLiquidato
                                  ? 'text-emerald-700'
                                  : r.isRegistrato
                                    ? 'text-[#0B1F42]'
                                    : 'text-amber-700'
                              }`}
                            >
                              {r.isLiquidato
                                ? 'Liquidata'
                                : r.isRegistrato
                                  ? 'Registrato'
                                  : 'Da registrare'}
                            </span>
                            {r.hasInsidea && (
                              <div className="text-[11px] text-emerald-700 font-medium">
                                Polizza Insidea
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-800 whitespace-nowrap">
                            {formatEuro(r.importoFinanziato)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                            {r.tasso > 0 ? `${r.tasso.toFixed(2)}%` : '—'}
                            <div className="text-[11px] text-slate-400">
                              {r.durataMesi > 0 ? `${r.durataMesi} mesi` : '—'}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {formatEuro(r.remunerazioneFinanziamento)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {formatEuro(r.remunerazioneServizi)}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-[#B00014] whitespace-nowrap">
                            {r.scontoPush > 0 ? `-${formatEuro(r.scontoPush)}` : '€ 0,00'}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-extrabold text-[#0B1F42] whitespace-nowrap">
                            {formatEuro(r.margineNetto)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-slate-100/90 border-t-2 border-slate-300 font-mono tabular-nums font-extrabold text-[#0B1F42]">
                        <td colSpan={5} className="py-3 px-4 font-sans text-xs">
                          TOTALI REPORT VENDUTO ({analytics.venduto.rows.length} pratiche)
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          {formatEuro(analytics.venduto.kpis.volumeFinanziatoTotale)}
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          {analytics.venduto.kpis.tassoMedioPonderato.toFixed(2)}%
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          {formatEuro(analytics.venduto.kpis.remunerazioneFinanziamentoTot)}
                        </td>
                        <td className="py-3 px-3 text-right whitespace-nowrap">
                          {formatEuro(analytics.venduto.kpis.remunerazioneServiziTot)}
                        </td>
                        <td className="py-3 px-3 text-right text-[#B00014] whitespace-nowrap">
                          -{formatEuro(analytics.venduto.kpis.scontoPushTot)}
                        </td>
                        <td className="py-3 px-4 text-right text-emerald-700 whitespace-nowrap">
                          {formatEuro(analytics.venduto.kpis.margineNettoTotale)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </section>
              )}
            </div>
          )}

          {/* =================================================================
              VIEW 1B: REPORT -> FATTURATO (Liquidazioni + Insidea)
             ================================================================= */}
          {macroTab === 'report' && scopeTab === 'fatturato' && (
            <div className="space-y-5">
              {/* Sub-view switcher for Fatturato Report */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center p-1 bg-white rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setFatturatoReportView('combinato')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      fatturatoReportView === 'combinato'
                        ? 'bg-[#0B1F42] text-white'
                        : 'text-slate-600 hover:text-[#0B1F42]'
                    }`}
                  >
                    Vista Completa (Liquidazioni + Insidea)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFatturatoReportView('finanziamenti')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      fatturatoReportView === 'finanziamenti'
                        ? 'bg-[#0B1F42] text-white'
                        : 'text-slate-600 hover:text-[#0B1F42]'
                    }`}
                  >
                    Solo Liquidazioni Finanziamenti ({analytics.fatturato.liquidazioniRows.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFatturatoReportView('insidea')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      fatturatoReportView === 'insidea'
                        ? 'bg-emerald-700 text-white'
                        : 'text-slate-600 hover:text-[#0B1F42]'
                    }`}
                  >
                    Solo Fatturato Insidea ({analytics.fatturato.insideaRows.length})
                  </button>
                </div>

                <div className="text-xs font-mono tabular-nums text-slate-600">
                  Consolidato Fatturato F&amp;I:{' '}
                  <strong className="text-emerald-700">
                    {formatEuro(analytics.fatturato.kpis.totaleConsolidatoFi)}
                  </strong>
                </div>
              </div>

              {/* Table A: Liquidazioni Finanziamenti */}
              {(fatturatoReportView === 'combinato' ||
                fatturatoReportView === 'finanziamenti') && (
                <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                        Report Liquidazioni Finanziamenti
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {analytics.fatturato.liquidazioniRows.length} pratiche liquidate · Solo
                        margini finanziamento e servizi finanziaria (polizze Insidea contabilizzate
                        nel registro dedicato)
                      </p>
                    </div>
                    <ReportExportActions
                      onExcel={() =>
                        exportFiFatturatoToExcel(
                          activeCompany,
                          analytics.fatturato,
                          periodLabel,
                          'finanziamenti'
                        )
                      }
                      onPdf={() =>
                        printFiAnalyticsPdf({
                          company: activeCompany,
                          scope: 'fatturato',
                          viewKind: 'report',
                          periodLabel,
                          analytics,
                          fatturatoSubset: 'finanziamenti',
                        })
                      }
                    />
                  </div>

                  {analytics.fatturato.liquidazioniRows.length === 0 ? (
                    <div className="py-12 px-6 text-center space-y-1.5">
                      <p className="text-sm font-bold text-[#0B1F42]">
                        Nessuna liquidazione finanziaria nel periodo selezionato
                      </p>
                      <p className="text-xs text-slate-500">
                        Convalida una liquidazione dalla sezione b) Fatturato oppure modifica i
                        filtri attivi.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-3 px-4 whitespace-nowrap">Protocollo / Data Liq.</th>
                            <th className="py-3 px-3 whitespace-nowrap">Contr. Fin. / Vendita</th>
                            <th className="py-3 px-3 whitespace-nowrap">Cliente &amp; Veicolo</th>
                            <th className="py-3 px-3 whitespace-nowrap">Finanziaria &amp; Struttura</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Atteso</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Liquidato</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Scostam.</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">Margine Fin.</th>
                            <th className="py-3 px-4 whitespace-nowrap">Scadenza / Valore Finale</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {analytics.fatturato.liquidazioniRows.map((r) => {
                            const hasDelta = Math.abs(r.scostamentoImporto) >= 0.01;
                            return (
                              <tr
                                key={r.sale.id}
                                className="hover:bg-slate-50/80 transition-colors align-top"
                              >
                                <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                                  <div className="font-extrabold text-[#B00014]">{r.protocollo}</div>
                                  <div className="text-[11px] text-slate-500">
                                    {formatFiDateIT(r.dataLiquidazione)}
                                    {r.isManuale ? ' · Manuale' : ''}
                                  </div>
                                </td>
                                <td className="py-3 px-3 font-mono tabular-nums whitespace-nowrap">
                                  <div className="font-semibold text-[#0B1F42]">
                                    {r.numeroContrattoFinanziamento}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    Vend.: {r.sale.numeroContratto}
                                  </div>
                                </td>
                                <td className="py-3 px-3 min-w-[175px]">
                                  <div className="font-bold text-[#0B1F42]">
                                    {r.sale.clienteNome}
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    {r.sale.marca} {r.sale.modello}
                                    {r.sale.targa ? ` · ${r.sale.targa}` : ''}
                                  </div>
                                  <div className="text-[11px] text-slate-400">
                                    {r.sale.venditoreNome || '—'}
                                  </div>
                                </td>
                                <td className="py-3 px-3 min-w-[155px]">
                                  <div className="font-bold text-[#0B1F42]">{r.finanziaria}</div>
                                  <div className="text-[11px] text-slate-500">
                                    {r.struttura}
                                    {r.tipoFinanziamento !== '—' ? ` · ${r.tipoFinanziamento}` : ''}
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                                  {formatEuro(r.importoAttesoVenduto)}
                                </td>
                                <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-[#0B1F42] whitespace-nowrap">
                                  {formatEuro(r.importoLiquidato)}
                                </td>
                                <td
                                  className={`py-3 px-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                                    hasDelta ? 'text-[#B00014]' : 'text-emerald-700'
                                  }`}
                                >
                                  {hasDelta
                                    ? `${r.scostamentoImporto > 0 ? '+' : ''}${formatEuro(r.scostamentoImporto)}`
                                    : '€ 0,00'}
                                </td>
                                <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                                  <div className="font-extrabold text-[#0B1F42]">
                                    {formatEuro(r.margineNettoFinanziamento)}
                                  </div>
                                  {r.remunerazioneInsideaEsclusa > 0 && (
                                    <div className="text-[10px] text-slate-400">
                                      Insidea gestita a parte
                                    </div>
                                  )}
                                </td>
                                <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                                  {r.scadenzaPrimaIso ? (
                                    <>
                                      <div className="font-semibold text-[#0B1F42]">
                                        {formatFiDateIT(r.scadenzaPrimaIso)}
                                      </div>
                                      {r.valoreFinaleLabel && r.valoreFinaleImporto > 0 && (
                                        <div className="text-[11px] text-amber-800 font-semibold">
                                          {r.valoreFinaleLabel}: {formatEuro(r.valoreFinaleImporto)}
                                        </div>
                                      )}
                                      {r.scadenzaSecondaIso && (
                                        <div className="text-[10px] text-slate-500">
                                          2° per.: {formatFiDateIT(r.scadenzaSecondaIso)}
                                        </div>
                                      )}
                                    </>
                                  ) : (
                                    <span className="text-slate-400">—</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                        <tfoot>
                          <tr className="bg-slate-100/90 border-t-2 border-slate-300 font-mono tabular-nums font-extrabold text-[#0B1F42]">
                            <td colSpan={4} className="py-3 px-4 font-sans text-xs">
                              TOTALI LIQUIDAZIONI FINANZIAMENTI (
                              {analytics.fatturato.liquidazioniRows.length} pratiche)
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {formatEuro(analytics.fatturato.kpis.volumeAttesoTotale)}
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {formatEuro(analytics.fatturato.kpis.volumeLiquidatoTotale)}
                            </td>
                            <td
                              className={`py-3 px-3 text-right whitespace-nowrap ${
                                Math.abs(analytics.fatturato.kpis.scostamentoTotale) >= 0.01
                                  ? 'text-[#B00014]'
                                  : 'text-emerald-700'
                              }`}
                            >
                              {analytics.fatturato.kpis.scostamentoTotale > 0 ? '+' : ''}
                              {formatEuro(analytics.fatturato.kpis.scostamentoTotale)}
                            </td>
                            <td className="py-3 px-3 text-right text-emerald-700 whitespace-nowrap">
                              {formatEuro(analytics.fatturato.kpis.margineNettoFinanziamentiTot)}
                            </td>
                            <td className="py-3 px-4" />
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </section>
              )}

              {/* Table B: Registro Fatturato & Provvigioni Polizze Insidea */}
              {(fatturatoReportView === 'combinato' || fatturatoReportView === 'insidea') && (
                <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                        Report Fatturato &amp; Provvigioni Polizze Insidea
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {analytics.fatturato.insideaRows.length} pratiche attivate · Flexy omaggio
                        rinnovi 1–4 nel fatturato senza provvigione (
                        {analytics.fatturato.kpis.righeFlexyOmaggioNoCommCount} righe ·{' '}
                        {formatEuro(analytics.fatturato.kpis.fatturatoFlexyOmaggioNoComm)})
                      </p>
                    </div>
                    <ReportExportActions
                      onExcel={() =>
                        exportFiFatturatoToExcel(
                          activeCompany,
                          analytics.fatturato,
                          periodLabel,
                          'insidea'
                        )
                      }
                      onPdf={() =>
                        printFiAnalyticsPdf({
                          company: activeCompany,
                          scope: 'fatturato',
                          viewKind: 'report',
                          periodLabel,
                          analytics,
                          fatturatoSubset: 'insidea',
                        })
                      }
                    />
                  </div>

                  {analytics.fatturato.insideaRows.length === 0 ? (
                    <div className="py-10 px-6 text-center text-xs text-slate-500">
                      Nessuna pratica Insidea attivata nel periodo selezionato.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-3 px-4 whitespace-nowrap">Protocollo / Attivazione</th>
                            <th className="py-3 px-3 whitespace-nowrap">Origine / Contratto</th>
                            <th className="py-3 px-3 whitespace-nowrap">Cliente &amp; Veicolo</th>
                            <th className="py-3 px-3 whitespace-nowrap">Venditore</th>
                            <th className="py-3 px-3 whitespace-nowrap">Polizze Attivate</th>
                            <th className="py-3 px-3 text-right whitespace-nowrap">
                              Fatturato Insidea
                            </th>
                            <th className="py-3 px-4 text-right whitespace-nowrap">
                              Provvigioni Nette
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {analytics.fatturato.insideaRows.map((r) => (
                            <tr
                              key={r.practice.id}
                              className="hover:bg-slate-50/80 transition-colors align-top"
                            >
                              <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                                <div className="font-extrabold text-emerald-800">
                                  {r.protocollo}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {formatFiDateIT(r.dataAttivazione)}
                                </div>
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap">
                                <div className="font-semibold text-[#0B1F42]">{r.originLabel}</div>
                                <div className="text-[11px] font-mono text-slate-500">
                                  {r.practice.numeroContratto || 'Pratica autonoma'}
                                </div>
                              </td>
                              <td className="py-3 px-3 min-w-[170px]">
                                <div className="font-bold text-[#0B1F42]">
                                  {r.practice.clienteNome}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {r.practice.marca} {r.practice.modello}
                                  {r.practice.targa ? ` · ${r.practice.targa}` : ''}
                                </div>
                              </td>
                              <td className="py-3 px-3 whitespace-nowrap text-slate-700">
                                {r.practice.venditoreNome || '—'}
                              </td>
                              <td className="py-3 px-3 min-w-[220px]">
                                <div className="text-slate-800 font-medium">{r.polizzeSummary}</div>
                                {r.hasFlexyOmaggioNoComm && (
                                  <div className="text-[11px] text-amber-700 font-semibold mt-0.5">
                                    Include rinnovo Flexy Omaggio 1–4 (0% provvigione)
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-slate-800 whitespace-nowrap">
                                {formatEuro(r.totaleFatturato)}
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums font-extrabold text-emerald-700 whitespace-nowrap">
                                {formatEuro(r.totaleProvvigioni)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="bg-slate-100/90 border-t-2 border-slate-300 font-mono tabular-nums font-extrabold text-[#0B1F42]">
                            <td colSpan={5} className="py-3 px-4 font-sans text-xs">
                              TOTALI POLIZZE INSIDEA ({analytics.fatturato.insideaRows.length}{' '}
                              pratiche)
                            </td>
                            <td className="py-3 px-3 text-right whitespace-nowrap">
                              {formatEuro(analytics.fatturato.kpis.fatturatoInsideaTot)}
                            </td>
                            <td className="py-3 px-4 text-right text-emerald-700 whitespace-nowrap">
                              {formatEuro(analytics.fatturato.kpis.provvigioniInsideaTot)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  )}
                </section>
              )}
            </div>
          )}

          {/* =================================================================
              VIEW 2A: STATISTICHE -> VENDUTO
             ================================================================= */}
          {macroTab === 'statistiche' && scopeTab === 'venduto' && (
            <div className="space-y-5">
              {/* Monthly Trend Chart */}
              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                      Andamento Mensile Venduto F&amp;I
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Confronto mensile tra contratti totali venduto, pratiche finanziate, pratiche
                      registrate F&amp;I e margine netto stimato.
                    </p>
                  </div>
                  <ReportExportActions
                    onExcel={() =>
                      exportFiVendutoToExcel(activeCompany, analytics.venduto, periodLabel)
                    }
                    onPdf={() =>
                      printFiAnalyticsPdf({
                        company: activeCompany,
                        scope: 'venduto',
                        viewKind: 'statistiche',
                        periodLabel,
                        analytics,
                      })
                    }
                  />
                </div>
                <FiVendutoMonthlyChart series={analytics.venduto.monthlySeries} />
              </section>

              {/* Row 2: Finanziarie + Strutture & Canali */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                {/* Per Finanziaria (7 cols) */}
                <section className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                      Ripartizione Venduto per Finanziaria
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Quota pratiche, volume finanziato, tasso medio e redditività per istituto.
                    </p>
                  </div>
                  {analytics.venduto.byFinanziaria.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500">
                      Nessuna pratica nel periodo selezionato.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-2.5 px-4">Finanziaria</th>
                            <th className="py-2.5 px-3 text-right">Pratiche</th>
                            <th className="py-2.5 px-3 text-right">Quota</th>
                            <th className="py-2.5 px-3 text-right">Volume</th>
                            <th className="py-2.5 px-3 text-right">Tasso</th>
                            <th className="py-2.5 px-3 text-right">Margine Netto</th>
                            <th className="py-2.5 px-4 text-right">Medio</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                          {analytics.venduto.byFinanziaria.map((f) => (
                            <tr key={f.finanziaria} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-4 font-sans">
                                <div className="font-bold text-[#0B1F42]">{f.finanziaria}</div>
                                <div className="mt-1 h-1.5 w-full max-w-[140px] bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-[#0B1F42] rounded-full"
                                    style={{ width: `${Math.min(100, f.quotaPratichePct)}%` }}
                                  />
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-[#0B1F42]">
                                {f.pratiche}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-600">
                                {formatPct(f.quotaPratichePct)}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                                {formatEuroCompact(f.volume)}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-600">
                                {f.tassoMedio > 0 ? `${f.tassoMedio.toFixed(2)}%` : '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-emerald-700 whitespace-nowrap">
                                {formatEuro(f.margineNetto)}
                              </td>
                              <td className="py-2.5 px-4 text-right text-slate-600 whitespace-nowrap">
                                {formatEuro(f.margineMedio)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                {/* Strutture & Penetrazione per Canale (5 cols) */}
                <section className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-6">
                  <div>
                    <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                      Composizione per Struttura &amp; Tipo
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                      Campagna: <strong>{analytics.venduto.kpis.campagnaCount}</strong> · Standard:{' '}
                      <strong>{analytics.venduto.kpis.standardCount}</strong>
                    </p>
                    <div className="mt-3 space-y-2.5">
                      {analytics.venduto.byStruttura.length === 0 ? (
                        <p className="text-xs text-slate-500">Nessun dato disponibile.</p>
                      ) : (
                        analytics.venduto.byStruttura.map((st) => (
                          <div key={st.strutturaKey} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-bold text-[#0B1F42]">{st.label}</span>
                              <span className="font-mono tabular-nums text-slate-600">
                                <strong>{st.pratiche}</strong> ({formatPct(st.quotaPratichePct)}) ·{' '}
                                {formatEuro(st.margineNetto)}
                              </span>
                            </div>
                            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#B00014] rounded-full"
                                style={{ width: `${Math.min(100, st.quotaPratichePct)}%` }}
                              />
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="pt-5 border-t border-slate-100">
                    <h3 className="font-display text-sm font-extrabold text-[#0B1F42]">
                      Penetrazione F&amp;I per Canale Vendita
                    </h3>
                    <div className="mt-3 space-y-2.5">
                      {analytics.venduto.byCanale.length === 0 ? (
                        <p className="text-xs text-slate-500">Nessun contratto nel periodo.</p>
                      ) : (
                        analytics.venduto.byCanale.map((ch) => (
                          <div key={ch.canale} className="space-y-1">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <span className="font-semibold text-slate-800">{ch.label}</span>
                              <span className="font-mono tabular-nums text-slate-600">
                                {ch.praticheFi} / {ch.totaleContrattiVenduto} ·{' '}
                                <strong className="text-[#0B1F42]">
                                  {formatPct(ch.penetrazionePct)}
                                </strong>
                              </span>
                            </div>
                            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#0B1F42] rounded-full"
                                style={{ width: `${Math.min(100, ch.penetrazionePct)}%` }}
                              />
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </section>
              </div>

              {/* Row 3: Venditori + Servizi Assicurativi */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <section className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                      Classifica Venditori — Penetrazione &amp; Margine Venduto F&amp;I
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Incidenza dei finanziamenti sul totale contratti venduti da ciascun consulente.
                    </p>
                  </div>
                  {analytics.venduto.byVenditore.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500">
                      Nessun venditore nel periodo selezionato.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-2.5 px-4">Venditore</th>
                            <th className="py-2.5 px-3 text-right">Contr. Tot.</th>
                            <th className="py-2.5 px-3 text-right">F&amp;I</th>
                            <th className="py-2.5 px-3 text-right">Penetr. %</th>
                            <th className="py-2.5 px-3 text-right">Servizi %</th>
                            <th className="py-2.5 px-3 text-right">Volume</th>
                            <th className="py-2.5 px-4 text-right">Margine Netto</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                          {analytics.venduto.byVenditore.map((v) => (
                            <tr key={v.venditore} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-4 font-sans font-bold text-[#0B1F42]">
                                {v.venditore}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-600">
                                {v.contrattiTotaliVenduto}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-[#0B1F42]">
                                {v.praticheFi}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-[#B00014]">
                                {formatPct(v.penetrazionePct)}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-600">
                                {formatPct(v.penetrazioneServiziPct)}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                                {formatEuroCompact(v.volume)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-bold text-emerald-700 whitespace-nowrap">
                                {formatEuro(v.margineNetto)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <section className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                      Penetrazione Servizi Abbinati su Finanziamento
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Frequenza e remunerazione generata dai servizi assicurativi nel Venduto.
                    </p>
                  </div>
                  {analytics.venduto.byServizio.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500">
                      Nessun servizio abbinato registrato nel periodo.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-2.5 px-4">Servizio</th>
                            <th className="py-2.5 px-3 text-right">Prat.</th>
                            <th className="py-2.5 px-3 text-right">Penetr.</th>
                            <th className="py-2.5 px-4 text-right">Remuneraz.</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                          {analytics.venduto.byServizio.map((s) => (
                            <tr key={s.nome} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-4 font-sans font-semibold text-[#0B1F42]">
                                {s.nome}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-[#0B1F42]">
                                {s.pratiche}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-600">
                                {formatPct(s.penetrazionePct)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-bold text-emerald-700 whitespace-nowrap">
                                {formatEuro(s.remunerazioneTotale)}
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
          )}

          {/* =================================================================
              VIEW 2B: STATISTICHE -> FATTURATO
             ================================================================= */}
          {macroTab === 'statistiche' && scopeTab === 'fatturato' && (
            <div className="space-y-5">
              {/* Monthly Chart: Finanziamenti Liquidati + Provvigioni Insidea */}
              <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                      Andamento Mensile Fatturato F&amp;I Consolidato
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Evoluzione mensile dei margini netti da liquidazioni finanziamenti sommati alle
                      provvigioni nette Insidea per data di competenza.
                    </p>
                  </div>
                  <ReportExportActions
                    onExcel={() =>
                      exportFiFatturatoToExcel(
                        activeCompany,
                        analytics.fatturato,
                        periodLabel,
                        'combinato'
                      )
                    }
                    onPdf={() =>
                      printFiAnalyticsPdf({
                        company: activeCompany,
                        scope: 'fatturato',
                        viewKind: 'statistiche',
                        periodLabel,
                        analytics,
                        fatturatoSubset: 'combinato',
                      })
                    }
                  />
                </div>
                <FiFatturatoMonthlyChart series={analytics.fatturato.monthlySeries} />
              </section>

              {/* Row 2: Finanziarie Liquidate + Analisi Polizze Insidea */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <section className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                      Performance Liquidazioni per Finanziaria
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Capitale liquidato, remunerazione finanziamento/servizi e margine netto
                      effettivo per istituto.
                    </p>
                  </div>
                  {analytics.fatturato.byFinanziaria.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500">
                      Nessuna liquidazione registrata nel periodo selezionato.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-2.5 px-4">Finanziaria</th>
                            <th className="py-2.5 px-3 text-right">Liq.</th>
                            <th className="py-2.5 px-3 text-right">Quota</th>
                            <th className="py-2.5 px-3 text-right">Cap. Liquidato</th>
                            <th className="py-2.5 px-3 text-right">Margine Netto</th>
                            <th className="py-2.5 px-4 text-right">Medio</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                          {analytics.fatturato.byFinanziaria.map((f) => (
                            <tr key={f.finanziaria} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-4 font-sans">
                                <div className="font-bold text-[#0B1F42]">{f.finanziaria}</div>
                                <div className="mt-1 h-1.5 w-full max-w-[140px] bg-slate-100 rounded-full overflow-hidden">
                                  <div
                                    className="h-full bg-[#0B1F42] rounded-full"
                                    style={{ width: `${Math.min(100, f.quotaPratichePct)}%` }}
                                  />
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-[#0B1F42]">
                                {f.pratiche}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-600">
                                {formatPct(f.quotaPratichePct)}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-700 whitespace-nowrap">
                                {formatEuroCompact(f.volume)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-emerald-700 whitespace-nowrap">
                                {formatEuro(f.margineNetto)}
                              </td>
                              <td className="py-2.5 px-4 text-right text-slate-600 whitespace-nowrap">
                                {formatEuro(f.margineMedio)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <section className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
                  <div>
                    <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                      Statistiche Polizze Insidea
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                      Fatturato:{' '}
                      <strong className="text-[#0B1F42]">
                        {formatEuro(analytics.fatturato.kpis.fatturatoInsideaTot)}
                      </strong>{' '}
                      · Provvigioni:{' '}
                      <strong className="text-emerald-700">
                        {formatEuro(analytics.fatturato.kpis.provvigioniInsideaTot)}
                      </strong>
                    </p>
                  </div>

                  {analytics.fatturato.insideaByPolicyType.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4">
                      Nessuna polizza Insidea registrata nel periodo selezionato.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      <div className="text-xs font-bold text-slate-700">Per Tipologia Polizza</div>
                      <div className="divide-y divide-slate-100 border border-slate-100 rounded-xl overflow-hidden">
                        {analytics.fatturato.insideaByPolicyType.map((p) => (
                          <div
                            key={p.tipo}
                            className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs bg-white"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-[#0B1F42] truncate">{p.label}</div>
                              <div className="text-[11px] text-slate-500 font-mono tabular-nums">
                                {p.righeCount} polizze
                                {p.righeOmaggioSenzaProvv > 0
                                  ? ` · ${p.righeOmaggioSenzaProvv} omaggio 1–4 (0%)`
                                  : ''}
                              </div>
                            </div>
                            <div className="text-right font-mono tabular-nums shrink-0">
                              <div className="font-bold text-emerald-700">
                                {formatEuro(p.provvigioni)}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                Fatt.: {formatEuro(p.fatturato)}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      {analytics.fatturato.insideaByOrigin.length > 0 && (
                        <div className="pt-2 space-y-2">
                          <div className="text-xs font-bold text-slate-700">
                            Per Canale di Origine Insidea
                          </div>
                          {analytics.fatturato.insideaByOrigin.map((o) => (
                            <div
                              key={o.origin}
                              className="flex items-center justify-between gap-2 text-xs"
                            >
                              <span className="text-slate-700 font-medium">{o.label}</span>
                              <span className="font-mono tabular-nums text-slate-600">
                                {o.pratiche} prat. · Fatt. {formatEuroCompact(o.fatturato)} ·{' '}
                                <strong className="text-emerald-700">
                                  {formatEuro(o.provvigioni)}
                                </strong>
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </section>
              </div>

              {/* Row 3: Venditori Consolidato + Scadenze Portafoglio per Anno */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                <section className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                      Performance Venditori su Liquidato &amp; Insidea
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Contributo netto di ciascun consulente su pratiche liquidate e provvigioni
                      polizze Insidea.
                    </p>
                  </div>
                  {analytics.fatturato.byVenditore.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500">
                      Nessun dato venditori nel periodo selezionato.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-2.5 px-4">Venditore</th>
                            <th className="py-2.5 px-3 text-right">Liq.</th>
                            <th className="py-2.5 px-3 text-right">Cap. Liq.</th>
                            <th className="py-2.5 px-3 text-right">Marg. Fin.</th>
                            <th className="py-2.5 px-3 text-right">Provv. Insidea</th>
                            <th className="py-2.5 px-4 text-right">Totale F&amp;I</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                          {analytics.fatturato.byVenditore.map((v) => (
                            <tr key={v.venditore} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-4 font-sans font-bold text-[#0B1F42]">
                                {v.venditore}
                              </td>
                              <td className="py-2.5 px-3 text-right font-bold text-[#0B1F42]">
                                {v.praticheFi}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-600 whitespace-nowrap">
                                {formatEuroCompact(v.volume)}
                              </td>
                              <td className="py-2.5 px-3 text-right text-slate-800 whitespace-nowrap">
                                {formatEuro(v.margineNetto)}
                              </td>
                              <td className="py-2.5 px-3 text-right text-emerald-700 whitespace-nowrap">
                                {formatEuro(v.insideaProvvigioni)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-extrabold text-[#0B1F42] whitespace-nowrap">
                                {formatEuro(v.margineNetto + v.insideaProvvigioni)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>

                <section className="xl:col-span-5 bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200">
                    <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                      Scadenze Portafoglio Liquidato per Anno
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Proiezione annuale di VGF, Maxirate, Riscatti Leasing e fine piano Lineare.
                    </p>
                  </div>
                  {analytics.fatturato.scadenzeByYear.length === 0 ? (
                    <div className="py-10 text-center text-xs text-slate-500">
                      Nessuna scadenza calcolabile sulle liquidazioni filtrate.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                            <th className="py-2.5 px-4">Anno</th>
                            <th className="py-2.5 px-2 text-right">Tot.</th>
                            <th className="py-2.5 px-2 text-right">VGF</th>
                            <th className="py-2.5 px-2 text-right">Maxi</th>
                            <th className="py-2.5 px-2 text-right">Leas.</th>
                            <th className="py-2.5 px-4 text-right">Valore Finale</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                          {analytics.fatturato.scadenzeByYear.map((sc) => (
                            <tr key={sc.anno} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-4 font-bold text-[#0B1F42]">{sc.anno}</td>
                              <td className="py-2.5 px-2 text-right font-bold text-[#0B1F42]">
                                {sc.pratiche}
                              </td>
                              <td className="py-2.5 px-2 text-right text-slate-600">
                                {sc.fidelizzanteVgfCount}
                              </td>
                              <td className="py-2.5 px-2 text-right text-slate-600">
                                {sc.doppioPeriodoMaxirataCount}
                              </td>
                              <td className="py-2.5 px-2 text-right text-slate-600">
                                {sc.leasingRiscattoCount}
                              </td>
                              <td className="py-2.5 px-4 text-right font-bold text-amber-800 whitespace-nowrap">
                                {formatEuroCompact(sc.valoreFinaleTotale)}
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
          )}
        </>
      )}

      {/* Full-Screen Modal: Inserimento Manuale / Import Excel Dati Anno Precedente */}
      {historicalModalOpen && (
        <BackOfficeFiHistoricalModal
          company={activeCompany}
          year={matrixYear - 1}
          existingDoc={prevYearHistoricalDoc}
          userProfile={userProfile}
          onClose={() => setHistoricalModalOpen(false)}
          onSaved={(msg) => {
            setHistoricalModalOpen(false);
            setHistoricalFeedback(msg);
          }}
        />
      )}
    </div>
  );
};
