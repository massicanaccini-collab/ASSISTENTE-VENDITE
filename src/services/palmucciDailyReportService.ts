import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import type {
  BackOfficeDailyReportBrandManualEntry,
  BackOfficeDailyReportMonthConfig,
  BackOfficeDailyReportWorkWeekMode,
  BackOfficeSaleDoc,
  BackOfficeSalePaymentMethod,
} from '../types';
import {
  BO_PALMUCCI_NEW_BRANDS,
  BO_SHARED_SPECIAL_BRANDS,
  BO_VEHICLE_AVAILABILITY_LABELS,
  isAutoImmatricolazione,
  isManualFiLiquidazione,
  isManualImmatricolazione,
  isStornoContract,
} from './backOfficeSalesService';

// ============================================================================
// Constants & Types
// ============================================================================

export type PalmucciDailyDepartment = 'VN_VD' | 'USATO';

export const PALMUCCI_DAILY_USED_CATEGORIES = [
  'IMPERDIBILI',
  'STOCK LOCATOR',
  'USATO',
] as const;

export type PalmucciDailyUsedCategory = (typeof PALMUCCI_DAILY_USED_CATEGORIES)[number];

export interface ItalianHolidayInfo {
  date: string; // YYYY-MM-DD
  name: string;
}

export interface WorkingDaysSummary {
  refDate: string; // YYYY-MM-DD
  refMonth: string; // YYYY-MM
  workWeekMode: BackOfficeDailyReportWorkWeekMode;
  autoTotalWorkingDays: number;
  autoCurrentWorkingDays: number;
  totalWorkingDays: number;
  currentWorkingDays: number;
  remainingWorkingDays: number;
  isManualOverride: boolean;
  progressPct: number;
  holidaysInMonth: ItalianHolidayInfo[];
}

export interface PalmucciDailyDeltaRow {
  brand: string;
  department: PalmucciDailyDepartment;
  deltaPrevYear: number;
  deltaCurrentYear: number;
  deltaDiff: number;
}

export interface PalmucciDailyDeltaSubtotal {
  deltaPrevYear: number;
  deltaCurrentYear: number;
  deltaDiff: number;
}

export interface PalmucciDailySalesRow {
  brand: string;
  department: PalmucciDailyDepartment;
  // Vendite Giornaliere (refDate)
  dailyTotal: number;
  dailyNuovo: number;
  dailyKm0: number;
  dailyMediatore: number;
  // Progressivo del Mese al Giorno (refMonth, dataContratto <= refDate)
  mtdTotal: number;
  mtdNuovo: number;
  mtdKm0: number;
  mtdMediatore: number;
  // Totale Mese Anno Precedente (manuale, senza di cui)
  prevYearMonthTotal: number;
  // Differenza vs Anno Precedente
  diffUnits: number;
  diffPct: number | null;
  // Consuntivo Fine Mese Precedente
  prevMonthClosingCurrentYearAuto: number;
  prevMonthClosingCurrentYearManual: number | null;
  prevMonthClosingCurrentYear: number;
  prevMonthClosingPrevYear: number;
  prevMonthClosingDiffUnits: number;
}

export interface PalmucciDailySalesSubtotal {
  dailyTotal: number;
  dailyNuovo: number;
  dailyKm0: number;
  dailyMediatore: number;
  mtdTotal: number;
  mtdNuovo: number;
  mtdKm0: number;
  mtdMediatore: number;
  prevYearMonthTotal: number;
  diffUnits: number;
  diffPct: number | null;
  prevMonthClosingCurrentYear: number;
  prevMonthClosingPrevYear: number;
  prevMonthClosingDiffUnits: number;
}

export interface PalmucciDailySaleDetailRow {
  id: string;
  numeroContratto: string;
  department: PalmucciDailyDepartment;
  brand: string;
  modello: string;
  allestimento: string;
  tipoLabel: string;
  isStorno: boolean;
  hasMediazione: boolean;
  statoDisponibilita: string;
  comuneResidenza: string;
  delta: number;
  tipoPagamento: string;
  venditoreNome: string;
  permutaBrandModello: string;
}

export interface PalmucciDailyReportData {
  refDate: string; // YYYY-MM-DD
  refDateIT: string; // DD/MM/YYYY
  refMonth: string; // YYYY-MM
  refMonthName: string; // e.g. 'Dicembre'
  refYear: number;
  prevYear: number;
  prevMonthLabelCurrentYear: string; // e.g. 'al 30/11/2026'
  prevMonthLabelPrevYear: string; // e.g. 'al 30/11/2025'
  isJanuary: boolean;
  workingDays: WorkingDaysSummary;
  // 2° Conteggio Delta Spese (solo voci != 0)
  vnDeltaRows: PalmucciDailyDeltaRow[];
  vnDeltaSubtotal: PalmucciDailyDeltaSubtotal;
  usedDeltaRows: PalmucciDailyDeltaRow[];
  usedDeltaSubtotal: PalmucciDailyDeltaSubtotal;
  deltaRows: PalmucciDailyDeltaRow[];
  allVnDeltaRows: PalmucciDailyDeltaRow[];
  allUsedDeltaRows: PalmucciDailyDeltaRow[];
  allBrandDeltaRows: PalmucciDailyDeltaRow[];
  deltaTotals: PalmucciDailyDeltaSubtotal;
  // 3° Vendite Giornaliere & Progressivo Mese (VN/VD + Usato)
  vnSalesRows: PalmucciDailySalesRow[];
  vnSalesSubtotal: PalmucciDailySalesSubtotal;
  usedSalesRows: PalmucciDailySalesRow[];
  usedSalesSubtotal: PalmucciDailySalesSubtotal;
  salesRows: PalmucciDailySalesRow[];
  allVnSalesRows: PalmucciDailySalesRow[];
  allUsedSalesRows: PalmucciDailySalesRow[];
  allBrandSalesRows: PalmucciDailySalesRow[];
  salesTotals: PalmucciDailySalesSubtotal;
  // 4° Dettaglio Vendite Giornaliero (divise per Brand, Modello e Allestimento)
  dailySaleDetails: PalmucciDailySaleDetailRow[];
  dailyDetailNetCount: number;
  dailyDetailTotalDelta: number;
  allBrandsOrdered: string[];
}

// ============================================================================
// Date & Italian Working Days Helpers
// ============================================================================

const IT_MONTHS_FULL = [
  'Gennaio',
  'Febbraio',
  'Marzo',
  'Aprile',
  'Maggio',
  'Giugno',
  'Luglio',
  'Agosto',
  'Settembre',
  'Ottobre',
  'Novembre',
  'Dicembre',
];

const IT_MONTHS_SHORT = [
  'Gen',
  'Feb',
  'Mar',
  'Apr',
  'Mag',
  'Giu',
  'Lug',
  'Ago',
  'Set',
  'Ott',
  'Nov',
  'Dic',
];

export function getLocalTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatIsoDateIT(isoDate: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate;
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function computeEasterSunday(year: number): { month: number; day: number } {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { month, day };
}

export function getItalianPublicHolidays(year: number): ItalianHolidayInfo[] {
  const easter = computeEasterSunday(year);
  const easterDate = new Date(year, easter.month - 1, easter.day);
  const pasquetta = new Date(easterDate.getTime() + 86400000);
  const pasquettaIso = `${pasquetta.getFullYear()}-${pad2(pasquetta.getMonth() + 1)}-${pad2(pasquetta.getDate())}`;

  return [
    { date: `${year}-01-01`, name: 'Capodanno' },
    { date: `${year}-01-06`, name: 'Epifania' },
    { date: pasquettaIso, name: 'Lunedì dell’Angelo (Pasquetta)' },
    { date: `${year}-04-25`, name: 'Festa della Liberazione' },
    { date: `${year}-05-01`, name: 'Festa dei Lavoratori' },
    { date: `${year}-06-02`, name: 'Festa della Repubblica' },
    { date: `${year}-08-15`, name: 'Ferragosto' },
    { date: `${year}-11-01`, name: 'Tutti i Santi' },
    { date: `${year}-12-08`, name: 'Immacolata Concezione' },
    { date: `${year}-12-25`, name: 'Natale' },
    { date: `${year}-12-26`, name: 'Santo Stefano' },
  ];
}

export function computeWorkingDaysForDate(
  refDate: string,
  workWeekMode: BackOfficeDailyReportWorkWeekMode,
  overrideTotalWorkingDays: number | null = null,
  overrideCurrentWorkingDays: number | null = null
): WorkingDaysSummary {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(refDate) ? refDate : getLocalTodayIso();
  const [yStr, mStr, dStr] = safeDate.split('-');
  const year = parseInt(yStr, 10);
  const month = parseInt(mStr, 10);
  const refDay = parseInt(dStr, 10);
  const refMonth = `${yStr}-${mStr}`;

  const daysInMonth = new Date(year, month, 0).getDate();
  const holidaysYear = getItalianPublicHolidays(year);
  const holidaysInMonth = holidaysYear.filter((h) => h.date.startsWith(`${refMonth}-`));
  const holidaySet = new Set(holidaysInMonth.map((h) => h.date));

  let autoTotalWorkingDays = 0;
  let autoCurrentWorkingDays = 0;

  for (let day = 1; day <= daysInMonth; day += 1) {
    const dt = new Date(year, month - 1, day);
    const dow = dt.getDay();
    const iso = `${refMonth}-${pad2(day)}`;
    const isSunday = dow === 0;
    const isSaturdayExcluded = workWeekMode === 'MON_FRI' && dow === 6;
    const isHoliday = holidaySet.has(iso);

    if (!isSunday && !isSaturdayExcluded && !isHoliday) {
      autoTotalWorkingDays += 1;
      if (day <= refDay) {
        autoCurrentWorkingDays += 1;
      }
    }
  }

  const hasTotalOverride =
    overrideTotalWorkingDays !== null &&
    Number.isFinite(overrideTotalWorkingDays) &&
    overrideTotalWorkingDays >= 1;
  const hasCurrentOverride =
    overrideCurrentWorkingDays !== null &&
    Number.isFinite(overrideCurrentWorkingDays) &&
    overrideCurrentWorkingDays >= 0;

  const totalWorkingDays = hasTotalOverride
    ? Math.round(overrideTotalWorkingDays!)
    : autoTotalWorkingDays;
  const currentWorkingDays = Math.min(
    totalWorkingDays,
    hasCurrentOverride ? Math.round(overrideCurrentWorkingDays!) : autoCurrentWorkingDays
  );
  const remainingWorkingDays = Math.max(0, totalWorkingDays - currentWorkingDays);
  const progressPct =
    totalWorkingDays > 0 ? Math.min(100, (currentWorkingDays / totalWorkingDays) * 100) : 0;

  return {
    refDate: safeDate,
    refMonth,
    workWeekMode,
    autoTotalWorkingDays,
    autoCurrentWorkingDays,
    totalWorkingDays,
    currentWorkingDays,
    remainingWorkingDays,
    isManualOverride: hasTotalOverride || hasCurrentOverride,
    progressPct,
    holidaysInMonth,
  };
}

// ============================================================================
// Core Report Computation (Palmucci S.p.A. — VN/VD + Usato + Dettaglio Giorno)
// ============================================================================

export function normalizePalmucciBrand(raw: string | undefined | null): string {
  const cleaned = (raw || '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (!cleaned) return 'ALTRO';
  if (cleaned === 'CITROËN') return 'CITROEN';
  return cleaned;
}

export function resolvePalmucciUsedCategory(sale: BackOfficeSaleDoc): PalmucciDailyUsedCategory {
  if (sale.tipoUsato === 'IMPERDIBILI') return 'IMPERDIBILI';
  if (sale.tipoUsato === 'STOCK_LOCATOR') return 'STOCK LOCATOR';
  return 'USATO';
}

function isUsedCategoryKey(key: string): boolean {
  return (PALMUCCI_DAILY_USED_CATEGORIES as readonly string[]).includes(key);
}

function formatPaymentMethodDailyLabel(method: BackOfficeSalePaymentMethod | string): string {
  switch (method) {
    case 'CONTANTI':
      return 'Contanti';
    case 'FINANZIAMENTO':
      return 'Rateale';
    case 'LEASING':
      return 'Leasing';
    case 'NOLEGGIO':
      return 'Noleggio';
    default:
      return method ? String(method) : '—';
  }
}

function formatDailySaleTypeLabel(sale: BackOfficeSaleDoc, isStorno: boolean): string {
  let base = '';
  if (sale.canaleVendita === 'NUOVO') {
    base = 'Nuovo';
  } else if (sale.canaleVendita === 'KM0') {
    base = 'Km Zero';
  } else if (sale.canaleVendita === 'USATO') {
    if (sale.tipoUsato === 'IMPERDIBILI') base = 'Imperdibili';
    else if (sale.tipoUsato === 'STOCK_LOCATOR') base = 'Stock Locator';
    else base = 'Usato';
  } else {
    base = sale.canaleVendita;
  }
  return isStorno ? `${base} (Storno)` : base;
}

function formatDailySaleAvailabilityLabel(sale: BackOfficeSaleDoc): string {
  if (sale.canaleVendita === 'NUOVO') {
    if (sale.disponibilitaVeicolo && sale.disponibilitaVeicolo in BO_VEHICLE_AVAILABILITY_LABELS) {
      return BO_VEHICLE_AVAILABILITY_LABELS[sale.disponibilitaVeicolo];
    }
    return 'Vettura in Stock';
  }
  if (sale.disponibilitaVeicolo && sale.disponibilitaVeicolo in BO_VEHICLE_AVAILABILITY_LABELS) {
    return BO_VEHICLE_AVAILABILITY_LABELS[sale.disponibilitaVeicolo];
  }
  if (sale.canaleVendita === 'KM0') return 'In Stock (Km0)';
  if (sale.canaleVendita === 'USATO') {
    if (sale.tipoUsato === 'STOCK_LOCATOR') return 'Stock Locator';
    return 'In Stock';
  }
  return '—';
}

function formatTradeInBrandModelOnly(sale: BackOfficeSaleDoc): string {
  const brand = (sale.permutaMarca || '').trim();
  const model = (sale.permutaModello || '').trim();
  const combined = [brand, model].filter(Boolean).join(' ').trim();
  if (combined) return combined.toUpperCase();
  if (sale.hasRottamazione) return 'ROTTAMAZIONE';
  if (sale.hasPermuta) return 'PERMUTA (N.D.)';
  return '—';
}

function formatComuneResidenza(sale: BackOfficeSaleDoc): string {
  const comune = (sale.comuneResidenza || '').trim();
  const prov = (sale.provinciaResidenza || '').trim().toUpperCase();
  if (!comune) return '—';
  return prov ? `${comune} (${prov})` : comune;
}

function roundCurrency(val: number): number {
  return Math.round((Number.isFinite(val) ? val : 0) * 100) / 100;
}

export function createDefaultMonthConfig(month: string): BackOfficeDailyReportMonthConfig {
  return {
    month,
    workWeekMode: 'MON_SAT',
    overrideTotalWorkingDays: null,
    overrideCurrentWorkingDays: null,
    brandEntries: [],
  };
}

function reduceDeltaSubtotal(rows: PalmucciDailyDeltaRow[]): PalmucciDailyDeltaSubtotal {
  return rows.reduce(
    (tot, r) => ({
      deltaPrevYear: roundCurrency(tot.deltaPrevYear + r.deltaPrevYear),
      deltaCurrentYear: roundCurrency(tot.deltaCurrentYear + r.deltaCurrentYear),
      deltaDiff: roundCurrency(tot.deltaDiff + r.deltaDiff),
    }),
    { deltaPrevYear: 0, deltaCurrentYear: 0, deltaDiff: 0 }
  );
}

function reduceSalesSubtotal(rows: PalmucciDailySalesRow[]): PalmucciDailySalesSubtotal {
  const raw = rows.reduce(
    (tot, r) => ({
      dailyTotal: tot.dailyTotal + r.dailyTotal,
      dailyNuovo: tot.dailyNuovo + r.dailyNuovo,
      dailyKm0: tot.dailyKm0 + r.dailyKm0,
      dailyMediatore: tot.dailyMediatore + r.dailyMediatore,
      mtdTotal: tot.mtdTotal + r.mtdTotal,
      mtdNuovo: tot.mtdNuovo + r.mtdNuovo,
      mtdKm0: tot.mtdKm0 + r.mtdKm0,
      mtdMediatore: tot.mtdMediatore + r.mtdMediatore,
      prevYearMonthTotal: tot.prevYearMonthTotal + r.prevYearMonthTotal,
      prevMonthClosingCurrentYear:
        tot.prevMonthClosingCurrentYear + r.prevMonthClosingCurrentYear,
      prevMonthClosingPrevYear: tot.prevMonthClosingPrevYear + r.prevMonthClosingPrevYear,
    }),
    {
      dailyTotal: 0,
      dailyNuovo: 0,
      dailyKm0: 0,
      dailyMediatore: 0,
      mtdTotal: 0,
      mtdNuovo: 0,
      mtdKm0: 0,
      mtdMediatore: 0,
      prevYearMonthTotal: 0,
      prevMonthClosingCurrentYear: 0,
      prevMonthClosingPrevYear: 0,
    }
  );
  const diffUnits = raw.mtdTotal - raw.prevYearMonthTotal;
  const diffPct =
    raw.prevYearMonthTotal > 0
      ? ((raw.mtdTotal - raw.prevYearMonthTotal) / raw.prevYearMonthTotal) * 100
      : null;

  return {
    ...raw,
    diffUnits,
    diffPct,
    prevMonthClosingDiffUnits: raw.prevMonthClosingCurrentYear - raw.prevMonthClosingPrevYear,
  };
}

export function computePalmucciDailyReport(
  sales: BackOfficeSaleDoc[],
  refDate: string,
  monthConfig?: BackOfficeDailyReportMonthConfig | null
): PalmucciDailyReportData {
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(refDate) ? refDate : getLocalTodayIso();
  const [yStr, mStr] = safeDate.split('-');
  const refYear = parseInt(yStr, 10);
  const refMonthNum = parseInt(mStr, 10);
  const refMonth = `${yStr}-${mStr}`;
  const prevYear = refYear - 1;
  const refMonthName = IT_MONTHS_FULL[refMonthNum - 1] || mStr;
  const isJanuary = refMonthNum === 1;

  let prevMonthEndIso = '';
  let prevMonthLabelCurrentYear = '';
  let prevMonthLabelPrevYear = '';
  let prevMonthYmLimit = '';
  if (isJanuary) {
    prevMonthLabelCurrentYear = `al 31/12/${prevYear}`;
    prevMonthLabelPrevYear = `al 31/12/${prevYear - 1}`;
  } else {
    const prevMonthNum = refMonthNum - 1;
    const lastDayCurr = new Date(refYear, prevMonthNum, 0).getDate();
    const lastDayPrev = new Date(prevYear, prevMonthNum, 0).getDate();
    prevMonthEndIso = `${refYear}-${pad2(prevMonthNum)}-${pad2(lastDayCurr)}`;
    prevMonthYmLimit = `${refYear}-${pad2(prevMonthNum)}`;
    prevMonthLabelCurrentYear = `al ${pad2(lastDayCurr)}/${pad2(prevMonthNum)}/${refYear}`;
    prevMonthLabelPrevYear = `al ${pad2(lastDayPrev)}/${pad2(prevMonthNum)}/${prevYear}`;
  }

  const activeConfig = monthConfig || createDefaultMonthConfig(refMonth);
  const workingDays = computeWorkingDaysForDate(
    safeDate,
    activeConfig.workWeekMode,
    activeConfig.overrideTotalWorkingDays,
    activeConfig.overrideCurrentWorkingDays
  );

  // Manual benchmark map by normalized key (both VN/VD brands and Usato categories)
  const manualByKey = new Map<string, BackOfficeDailyReportBrandManualEntry>();
  for (const entry of activeConfig.brandEntries || []) {
    const key = normalizePalmucciBrand(entry.brand);
    manualByKey.set(key, { ...entry, brand: key });
  }

  // Ordered VN/VD brand universe
  const baseVnBrands = [...BO_PALMUCCI_NEW_BRANDS, ...BO_SHARED_SPECIAL_BRANDS].map(
    normalizePalmucciBrand
  );
  const extraVnBrands = new Set<string>();
  for (const key of manualByKey.keys()) {
    if (!baseVnBrands.includes(key) && !isUsedCategoryKey(key)) {
      extraVnBrands.add(key);
    }
  }

  interface RowAccum {
    deltaCurrentYear: number;
    dailyTotal: number;
    dailyNuovo: number;
    dailyKm0: number;
    dailyMediatore: number;
    mtdTotal: number;
    mtdNuovo: number;
    mtdKm0: number;
    mtdMediatore: number;
    prevMonthClosingCurrentYearAuto: number;
  }

  const accMap = new Map<string, RowAccum>();
  const ensureAcc = (key: string): RowAccum => {
    let acc = accMap.get(key);
    if (!acc) {
      acc = {
        deltaCurrentYear: 0,
        dailyTotal: 0,
        dailyNuovo: 0,
        dailyKm0: 0,
        dailyMediatore: 0,
        mtdTotal: 0,
        mtdNuovo: 0,
        mtdKm0: 0,
        mtdMediatore: 0,
        prevMonthClosingCurrentYearAuto: 0,
      };
      accMap.set(key, acc);
    }
    return acc;
  };

  const dailySaleDetailsRaw: Array<{
    detail: PalmucciDailySaleDetailRow;
    usedCategory: PalmucciDailyUsedCategory | null;
    channelRank: number;
  }> = [];
  let dailyDetailNetCount = 0;
  let dailyDetailTotalDelta = 0;

  for (const s of sales) {
    if (s.company !== 'PALMUCCI SPA') continue;
    if (
      isAutoImmatricolazione(s) ||
      isManualImmatricolazione(s) ||
      isManualFiLiquidazione(s)
    ) {
      continue;
    }

    const isVnVd = s.canaleVendita === 'NUOVO' || s.canaleVendita === 'KM0';
    const isUsato = s.canaleVendita === 'USATO';
    if (!isVnVd && !isUsato) continue;

    const storno = isStornoContract(s);
    const isLegacyCancelledWithoutStorno =
      !storno && s.statoPratica === 'ANNULLATA' && !s.stornoSaleId && !s.stornoNumeroContratto;
    if (isLegacyCancelledWithoutStorno) continue;

    const sign = storno ? -1 : 1;
    const usedCategory = isUsato ? resolvePalmucciUsedCategory(s) : null;
    const rowKey = usedCategory ?? normalizePalmucciBrand(s.marca);

    if (isVnVd && !baseVnBrands.includes(rowKey) && !isUsedCategoryKey(rowKey)) {
      extraVnBrands.add(rowKey);
    }

    const acc = ensureAcc(rowKey);
    const saleDate = (s.dataContratto || '').trim();
    const saleMonth = (s.meseCompetenza || saleDate.slice(0, 7) || '').trim();
    const deltaVal = Number(s.delta) || 0;
    const isMed = Boolean(s.hasMediazione);

    // 1) Daily sales (exact refDate)
    if (saleDate === safeDate) {
      acc.dailyTotal += sign;
      if (s.canaleVendita === 'NUOVO') acc.dailyNuovo += sign;
      else if (s.canaleVendita === 'KM0') acc.dailyKm0 += sign;
      if (isMed) acc.dailyMediatore += sign;

      dailyDetailNetCount += sign;
      dailyDetailTotalDelta = roundCurrency(dailyDetailTotalDelta + deltaVal);
      dailySaleDetailsRaw.push({
        usedCategory,
        channelRank: s.canaleVendita === 'NUOVO' ? 0 : s.canaleVendita === 'KM0' ? 1 : 2,
        detail: {
          id: s.id,
          numeroContratto: s.numeroContratto || '',
          department: isUsato ? 'USATO' : 'VN_VD',
          brand: normalizePalmucciBrand(s.marca),
          modello: (s.modello || '').trim() || '—',
          allestimento: (s.allestimento || '').trim() || '—',
          tipoLabel: formatDailySaleTypeLabel(s, storno),
          isStorno: storno,
          hasMediazione: isMed,
          statoDisponibilita: formatDailySaleAvailabilityLabel(s),
          comuneResidenza: formatComuneResidenza(s),
          delta: roundCurrency(deltaVal),
          tipoPagamento: formatPaymentMethodDailyLabel(s.modalitaPagamento),
          venditoreNome: (s.venditoreNome || '').trim() || '—',
          permutaBrandModello: formatTradeInBrandModelOnly(s),
        },
      });
    }

    // 2) Month-to-date (refMonth up to refDate inclusive)
    if (saleMonth === refMonth && (!saleDate || saleDate <= safeDate)) {
      acc.deltaCurrentYear = roundCurrency(acc.deltaCurrentYear + deltaVal);
      acc.mtdTotal += sign;
      if (s.canaleVendita === 'NUOVO') acc.mtdNuovo += sign;
      else if (s.canaleVendita === 'KM0') acc.mtdKm0 += sign;
      if (isMed) acc.mtdMediatore += sign;
    }

    // 3) Consuntivo fine mese precedente anno in essere (YTD Jan .. prevMonth of refYear)
    if (!isJanuary && prevMonthYmLimit) {
      const inCurrentYearPriorMonths =
        saleMonth >= `${refYear}-01` &&
        saleMonth <= prevMonthYmLimit &&
        (!saleDate || !prevMonthEndIso || saleDate <= prevMonthEndIso);
      if (inCurrentYearPriorMonths) {
        acc.prevMonthClosingCurrentYearAuto += sign;
      }
    }
  }

  const vnBrandsOrdered = [
    ...baseVnBrands,
    ...Array.from(extraVnBrands).sort((a, b) => a.localeCompare(b, 'it')),
  ];
  const usedKeysOrdered = [...PALMUCCI_DAILY_USED_CATEGORIES];
  const allBrandsOrdered = [...vnBrandsOrdered, ...usedKeysOrdered];

  const vnBrandOrderMap = new Map<string, number>(vnBrandsOrdered.map((b, idx) => [b, idx]));
  const usedCategoryOrderMap = new Map<PalmucciDailyUsedCategory, number>(
    usedKeysOrdered.map((cat, idx) => [cat, idx])
  );

  // Sort Daily Detail matching Section 2 order:
  // 1) VN/VD (Nuovo & Km Zero) first, in exact Section 2 brand order, then by Modello -> Allestimento
  // 2) USATO last, in exact order: Imperdibili -> Stock Locator -> Usato (then Brand -> Modello -> Allestimento)
  const dailySaleDetails: PalmucciDailySaleDetailRow[] = [...dailySaleDetailsRaw]
    .sort((a, b) => {
      const deptA = a.detail.department === 'VN_VD' ? 0 : 1;
      const deptB = b.detail.department === 'VN_VD' ? 0 : 1;
      if (deptA !== deptB) return deptA - deptB;

      if (deptA === 0) {
        const brandIdxA = vnBrandOrderMap.get(a.detail.brand) ?? Number.MAX_SAFE_INTEGER;
        const brandIdxB = vnBrandOrderMap.get(b.detail.brand) ?? Number.MAX_SAFE_INTEGER;
        if (brandIdxA !== brandIdxB) return brandIdxA - brandIdxB;
        const byBrand = a.detail.brand.localeCompare(b.detail.brand, 'it', { sensitivity: 'base' });
        if (byBrand !== 0) return byBrand;
      } else {
        const usedIdxA = a.usedCategory
          ? (usedCategoryOrderMap.get(a.usedCategory) ?? Number.MAX_SAFE_INTEGER)
          : Number.MAX_SAFE_INTEGER;
        const usedIdxB = b.usedCategory
          ? (usedCategoryOrderMap.get(b.usedCategory) ?? Number.MAX_SAFE_INTEGER)
          : Number.MAX_SAFE_INTEGER;
        if (usedIdxA !== usedIdxB) return usedIdxA - usedIdxB;
        const byBrand = a.detail.brand.localeCompare(b.detail.brand, 'it', { sensitivity: 'base' });
        if (byBrand !== 0) return byBrand;
      }

      const byModel = a.detail.modello.localeCompare(b.detail.modello, 'it', { sensitivity: 'base' });
      if (byModel !== 0) return byModel;
      const byTrim = a.detail.allestimento.localeCompare(b.detail.allestimento, 'it', {
        sensitivity: 'base',
      });
      if (byTrim !== 0) return byTrim;
      if (a.channelRank !== b.channelRank) return a.channelRank - b.channelRank;
      return a.detail.numeroContratto.localeCompare(b.detail.numeroContratto, 'it');
    })
    .map((entry) => entry.detail);

  const buildDeltaRow = (
    key: string,
    department: PalmucciDailyDepartment
  ): PalmucciDailyDeltaRow => {
    const manual = manualByKey.get(key);
    const acc = accMap.get(key);
    const deltaPrevYear = roundCurrency(manual?.deltaPrevYear || 0);
    const deltaCurrentYear = roundCurrency(acc?.deltaCurrentYear || 0);
    return {
      brand: key,
      department,
      deltaPrevYear,
      deltaCurrentYear,
      deltaDiff: roundCurrency(deltaCurrentYear - deltaPrevYear),
    };
  };

  const allVnDeltaRows = vnBrandsOrdered.map((b) => buildDeltaRow(b, 'VN_VD'));
  const allUsedDeltaRows = usedKeysOrdered.map((u) => buildDeltaRow(u, 'USATO'));
  const allBrandDeltaRows = [...allVnDeltaRows, ...allUsedDeltaRows];

  const isDeltaNonZero = (r: PalmucciDailyDeltaRow) =>
    Math.abs(r.deltaPrevYear) > 0.004 || Math.abs(r.deltaCurrentYear) > 0.004;

  const vnDeltaRows = allVnDeltaRows.filter(isDeltaNonZero);
  const usedDeltaRows = allUsedDeltaRows.filter(isDeltaNonZero);
  const deltaRows = [...vnDeltaRows, ...usedDeltaRows];

  const vnDeltaSubtotal = reduceDeltaSubtotal(vnDeltaRows);
  const usedDeltaSubtotal = reduceDeltaSubtotal(usedDeltaRows);
  const deltaTotals = reduceDeltaSubtotal(deltaRows);

  const buildSalesRow = (
    key: string,
    department: PalmucciDailyDepartment
  ): PalmucciDailySalesRow => {
    const manual = manualByKey.get(key);
    const acc = accMap.get(key);

    const dailyTotal = acc?.dailyTotal || 0;
    const dailyNuovo = department === 'VN_VD' ? acc?.dailyNuovo || 0 : 0;
    const dailyKm0 = department === 'VN_VD' ? acc?.dailyKm0 || 0 : 0;
    const dailyMediatore = acc?.dailyMediatore || 0;

    const mtdTotal = acc?.mtdTotal || 0;
    const mtdNuovo = department === 'VN_VD' ? acc?.mtdNuovo || 0 : 0;
    const mtdKm0 = department === 'VN_VD' ? acc?.mtdKm0 || 0 : 0;
    const mtdMediatore = acc?.mtdMediatore || 0;

    const prevYearMonthTotal = manual?.monthSalesPrevYear || 0;
    const diffUnits = mtdTotal - prevYearMonthTotal;
    const diffPct =
      prevYearMonthTotal > 0 ? ((mtdTotal - prevYearMonthTotal) / prevYearMonthTotal) * 100 : null;

    const prevMonthClosingCurrentYearAuto = acc?.prevMonthClosingCurrentYearAuto || 0;
    const prevMonthClosingCurrentYearManual =
      manual?.prevMonthClosingCurrentYearManual !== undefined &&
      manual?.prevMonthClosingCurrentYearManual !== null
        ? manual.prevMonthClosingCurrentYearManual
        : null;
    const prevMonthClosingCurrentYear =
      prevMonthClosingCurrentYearManual !== null
        ? prevMonthClosingCurrentYearManual
        : prevMonthClosingCurrentYearAuto;
    const prevMonthClosingPrevYear = manual?.prevMonthClosingPrevYear || 0;

    return {
      brand: key,
      department,
      dailyTotal,
      dailyNuovo,
      dailyKm0,
      dailyMediatore,
      mtdTotal,
      mtdNuovo,
      mtdKm0,
      mtdMediatore,
      prevYearMonthTotal,
      diffUnits,
      diffPct,
      prevMonthClosingCurrentYearAuto,
      prevMonthClosingCurrentYearManual,
      prevMonthClosingCurrentYear,
      prevMonthClosingPrevYear,
      prevMonthClosingDiffUnits: prevMonthClosingCurrentYear - prevMonthClosingPrevYear,
    };
  };

  const allVnSalesRows = vnBrandsOrdered.map((b) => buildSalesRow(b, 'VN_VD'));
  const allUsedSalesRows = usedKeysOrdered.map((u) => buildSalesRow(u, 'USATO'));
  const allBrandSalesRows = [...allVnSalesRows, ...allUsedSalesRows];

  const isSalesNonZero = (r: PalmucciDailySalesRow) =>
    r.dailyTotal !== 0 ||
    r.dailyNuovo !== 0 ||
    r.dailyKm0 !== 0 ||
    r.dailyMediatore !== 0 ||
    r.mtdTotal !== 0 ||
    r.mtdNuovo !== 0 ||
    r.mtdKm0 !== 0 ||
    r.mtdMediatore !== 0 ||
    r.prevYearMonthTotal !== 0 ||
    r.prevMonthClosingCurrentYear !== 0 ||
    r.prevMonthClosingPrevYear !== 0;

  const vnSalesRows = allVnSalesRows.filter(isSalesNonZero);
  const usedSalesRows = allUsedSalesRows.filter(isSalesNonZero);
  const salesRows = [...vnSalesRows, ...usedSalesRows];

  const vnSalesSubtotal = reduceSalesSubtotal(vnSalesRows);
  const usedSalesSubtotal = reduceSalesSubtotal(usedSalesRows);
  const salesTotals = reduceSalesSubtotal(salesRows);

  return {
    refDate: safeDate,
    refDateIT: formatIsoDateIT(safeDate),
    refMonth,
    refMonthName,
    refYear,
    prevYear,
    prevMonthLabelCurrentYear,
    prevMonthLabelPrevYear,
    isJanuary,
    workingDays,
    vnDeltaRows,
    vnDeltaSubtotal,
    usedDeltaRows,
    usedDeltaSubtotal,
    deltaRows,
    allVnDeltaRows,
    allUsedDeltaRows,
    allBrandDeltaRows,
    deltaTotals,
    vnSalesRows,
    vnSalesSubtotal,
    usedSalesRows,
    usedSalesSubtotal,
    salesRows,
    allVnSalesRows,
    allUsedSalesRows,
    allBrandSalesRows,
    salesTotals,
    dailySaleDetails,
    dailyDetailNetCount,
    dailyDetailTotalDelta,
    allBrandsOrdered,
  };
}

// ============================================================================
// Formatting Helpers for PDF & Excel
// ============================================================================

function fmtEuroPdf(val: number): string {
  const num = Number.isFinite(val) ? val : 0;
  const formatted = new Intl.NumberFormat('it-IT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
  return `€ ${formatted}`;
}

function fmtSignedEuroPdf(val: number): string {
  const num = Number.isFinite(val) ? val : 0;
  const formatted = new Intl.NumberFormat('it-IT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
  return num > 0 ? `€ +${formatted}` : `€ ${formatted}`;
}

function fmtSignedInt(val: number): string {
  if (val > 0) return `+${val}`;
  return String(val);
}

function fmtSignedPct(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return '-';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(1).replace('.', ',')}%`;
}

function safePdfText(input: unknown): string {
  if (input === null || input === undefined) return '-';
  return (
    String(input)
      .replace(/[’‘]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/[–—]/g, '-')
      .replace(/·/g, '|')
      .replace(/[^\x20-\x7E\xA0-\xFF\u20AC]/g, '')
      .trim() || '-'
  );
}

function clampPdfText(doc: jsPDF, input: unknown, maxWidth: number): string {
  const clean = safePdfText(input);
  if (maxWidth <= 2) return '';
  if (doc.getTextWidth(clean) <= maxWidth) return clean;
  let out = clean;
  while (out.length > 1 && doc.getTextWidth(`${out}...`) > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}...`;
}

// ============================================================================
// Executive A4 Portrait PDF Generator (All 3 Sections + Subtotals on 1 Page)
// ============================================================================

export function buildPalmucciDailyReportPdfDoc(
  report: PalmucciDailyReportData,
  operatorName: string
): jsPDF {
  const NAVY: [number, number, number] = [11, 31, 66];
  const CRIMSON: [number, number, number] = [176, 0, 20];
  const EMERALD: [number, number, number] = [4, 120, 87];
  const AMBER: [number, number, number] = [180, 83, 9];
  const SLATE_TEXT: [number, number, number] = [15, 23, 42];
  const SLATE_MUTED: [number, number, number] = [100, 116, 139];
  const SLATE_BORDER: [number, number, number] = [203, 213, 225];
  const ROW_HAIRLINE: [number, number, number] = [230, 235, 241];
  const WHITE: [number, number, number] = [255, 255, 255];
  const SLATE_LIGHT: [number, number, number] = [248, 250, 252];
  const SLATE_HEAD: [number, number, number] = [241, 245, 249];
  const SUB_HEAD_NAVY: [number, number, number] = [26, 54, 102];
  const SUB_VN_BG: [number, number, number] = [238, 242, 250];
  const SUB_USED_BG: [number, number, number] = [254, 247, 237];

  // Delta polarity: negative = less discount than allowed (good -> green), positive = extra discount (bad -> red)
  const getDeltaPdfColor = (
    val: number,
    zeroColor: [number, number, number] = SLATE_MUTED
  ): [number, number, number] => (val < 0 ? EMERALD : val > 0 ? CRIMSON : zeroColor);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth(); // 210mm
  const pageH = doc.internal.pageSize.getHeight(); // 297mm
  const margin = 4.0;
  const usableW = pageW - margin * 2; // 202mm
  const startY = 17.0;
  const bottomLimit = pageH - 5.2; // 291.8mm
  const targetContentH = bottomLimit - startY - 0.6; // 274.2mm exact net vertical budget

  const nowStr = new Intl.DateTimeFormat('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());

  const monthShort = IT_MONTHS_SHORT[parseInt(report.refMonth.slice(5, 7), 10) - 1] || '';
  const prevMonthShortLabel = report.prevMonthLabelCurrentYear.replace(`/${report.refYear}`, '');

  // Exact row counts across all 3 sections for guaranteed single-page vertical fit
  const deltaDataRows =
    report.deltaRows.length === 0
      ? 1
      : report.vnDeltaRows.length + report.usedDeltaRows.length;
  const deltaSubRows =
    report.deltaRows.length === 0
      ? 0
      : (report.vnDeltaRows.length > 0 ? 1 : 0) + (report.usedDeltaRows.length > 0 ? 1 : 0);
  const deltaTotRows = 1;

  const salesDataRows =
    report.salesRows.length === 0
      ? 1
      : report.vnSalesRows.length + report.usedSalesRows.length;
  const salesSubRows =
    report.salesRows.length === 0
      ? 0
      : (report.vnSalesRows.length > 0 ? 1 : 0) + (report.usedSalesRows.length > 0 ? 1 : 0);
  const salesTotRows = 1;

  const detailDataRows =
    report.dailySaleDetails.length === 0 ? 1 : report.dailySaleDetails.length;
  const detailTotRows = report.dailySaleDetails.length === 0 ? 0 : 1;

  // Generous readable row heights when space allows; vScale still guarantees 100% single-page fit even with 30-50+ contracts
  const idealTitleStep = 2.1;
  const idealSecGap = detailDataRows >= 20 ? 4.4 : 5.4;
  const idealHeadH = detailDataRows >= 20 ? 4.8 : 5.6;
  const idealSalesH1 = detailDataRows >= 20 ? 4.3 : 5.0;
  const idealSalesH2 = detailDataRows >= 20 ? 4.1 : 4.8;
  const idealSummaryRowH = detailDataRows >= 25 ? 3.7 : detailDataRows >= 15 ? 4.2 : 4.9;
  const idealSubRowH = idealSummaryRowH + 0.35;
  const idealTotRowH = idealSummaryRowH + 0.55;
  const idealDetailRowH = detailDataRows >= 25 ? 4.5 : 5.2;

  const idealTotalH =
    3 * idealTitleStep +
    2 * idealSecGap +
    2 * idealHeadH +
    idealSalesH1 +
    idealSalesH2 +
    (deltaDataRows + salesDataRows) * idealSummaryRowH +
    (deltaSubRows + salesSubRows) * idealSubRowH +
    (deltaTotRows + salesTotRows + detailTotRows) * idealTotRowH +
    detailDataRows * idealDetailRowH;

  // Mathematically guarantee single-page print regardless of contract volume (even 30-50+ contracts)
  const vScale = idealTotalH > targetContentH ? targetContentH / idealTotalH : 1;

  const titleStep = idealTitleStep * vScale;
  const secGap = idealSecGap * vScale;
  const headH = idealHeadH * vScale;
  const salesH1 = idealSalesH1 * vScale;
  const salesH2 = idealSalesH2 * vScale;
  const summaryRowH = idealSummaryRowH * vScale;
  const subRowH = idealSubRowH * vScale;
  const totRowH = idealTotRowH * vScale;
  const detailRowH = idealDetailRowH * vScale;

  // Maximized readable font sizes scaled strictly to row height & single-page budget
  const sectionTitleFontSize = Math.min(8.8, Math.max(6.2, Number((8.6 * Math.pow(vScale, 0.45)).toFixed(2))));
  const headFontSize = Math.min(7.2, Math.max(5.0, Number((headH * 1.4).toFixed(2))));
  const salesGroupFontSize = Math.min(6.6, Math.max(4.7, Number((salesH1 * 1.38).toFixed(2))));
  const salesSubHeadFontSize = Math.min(6.5, Math.max(4.6, Number((salesH2 * 1.4).toFixed(2))));
  const summaryFontSize = Math.min(8.0, Math.max(5.2, Number((summaryRowH * 1.7).toFixed(2))));
  const summaryBoldFontSize = Math.min(8.2, Math.max(5.4, Number((summaryFontSize + 0.2).toFixed(2))));
  const detailFontSize = Math.min(7.6, Math.max(5.0, Number((detailRowH * 1.62).toFixed(2))));
  const detailBoldFontSize = Math.min(7.8, Math.max(5.2, Number((detailFontSize + 0.2).toFixed(2))));

  // Ultra-Compact Top Header Bar + Inline Box for Giorni Lavorativi
  doc.setFillColor(...NAVY);
  doc.rect(margin, 3.2, usableW, 1.0, 'F');
  doc.setFillColor(...CRIMSON);
  doc.rect(margin, 3.2, 32, 1.0, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.3);
  doc.setTextColor(...CRIMSON);
  doc.text('GRUPPO PALMUCCI | DOTT. M. PALMUCCI S.P.A. | SUITE BACK OFFICE', margin, 6.7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.6);
  doc.setTextColor(...NAVY);
  doc.text(
    safePdfText(`REPORT GIORNALIERO VENDUTO - ${report.refDateIT}`),
    margin,
    10.8
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(
    clampPdfText(
      doc,
      `Mese: ${report.refMonthName} ${report.refYear} | VN/VD + Usato | Stampa: ${nowStr} | Op.: ${operatorName}`,
      131
    ),
    margin,
    13.8
  );

  // Compact Box for Working Days tucked into top-right of header
  const wdBoxW = 67;
  const wdBoxH = 9.4;
  const wdBoxX = pageW - margin - wdBoxW;
  const wdBoxY = 4.8;
  doc.setFillColor(...SLATE_LIGHT);
  doc.setDrawColor(...SLATE_BORDER);
  doc.setLineWidth(0.22);
  doc.roundedRect(wdBoxX, wdBoxY, wdBoxW, wdBoxH, 1.0, 1.0, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.3);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(
    clampPdfText(
      doc,
      `GG LAV. ${monthShort.toUpperCase()} ${report.refYear} (${
        report.workingDays.workWeekMode === 'MON_SAT' ? 'Lun-Sab' : 'Lun-Ven'
      }${report.workingDays.isManualOverride ? ' · Man.' : ''}) | ${report.workingDays.progressPct
        .toFixed(0)}%`,
      wdBoxW - 2.4
    ),
    wdBoxX + wdBoxW / 2,
    wdBoxY + 2.8,
    { align: 'center' }
  );

  doc.setDrawColor(...SLATE_BORDER);
  doc.setLineWidth(0.16);
  doc.line(wdBoxX + 1.2, wdBoxY + 3.7, wdBoxX + wdBoxW - 1.2, wdBoxY + 3.7);

  const wdColW = wdBoxW / 3;
  const wdCells: Array<{ label: string; value: string; color: [number, number, number] }> = [
    { label: 'TOTALE', value: `${report.workingDays.totalWorkingDays} gg`, color: NAVY },
    { label: 'CORRENTI', value: `${report.workingDays.currentWorkingDays} gg`, color: EMERALD },
    { label: 'RIMANENTI', value: `${report.workingDays.remainingWorkingDays} gg`, color: CRIMSON },
  ];
  wdCells.forEach((item, idx) => {
    const cx = wdBoxX + idx * wdColW;
    if (idx > 0) {
      doc.setDrawColor(...SLATE_BORDER);
      doc.line(cx, wdBoxY + 3.7, cx, wdBoxY + wdBoxH);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.0);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(item.label, cx + wdColW / 2, wdBoxY + 5.8, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(...item.color);
    doc.text(item.value, cx + wdColW / 2, wdBoxY + 8.6, { align: 'center' });
  });

  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.35);
  doc.line(margin, 14.8, pageW - margin, 14.8);

  let y = startY;

  // ==========================================================================
  // 1. CONTEGGIO DELTA SPESE (VN/VD + USATO + SOTTOTOTALI + TOTALE GENERALE)
  // ==========================================================================
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(sectionTitleFontSize);
  doc.setTextColor(...NAVY);
  doc.text(
    clampPdfText(
      doc,
      `1. CONTEGGIO DELTA SPESE PER MARCHIO E USATO (${report.refMonthName.toUpperCase()} ${report.refYear} AL ${report.refDateIT} vs ${report.refMonthName.toUpperCase()} ${report.prevYear})`,
      usableW
    ),
    margin,
    y
  );
  y += titleStep;

  // 4 columns = 202mm exact (Current year FIRST, Previous year SECOND)
  const deltaCols = [
    { label: 'MARCHIO / REPARTO', width: 70, align: 'left' as const },
    {
      label: `DELTA ${monthShort.toUpperCase()} ${report.refYear} (${report.refDateIT})`,
      width: 45,
      align: 'right' as const,
    },
    {
      label: `DELTA ${monthShort.toUpperCase()} ${report.prevYear} (A. PREC.)`,
      width: 44,
      align: 'right' as const,
    },
    {
      label: `SCOST. VS ${report.prevYear}`,
      width: 43,
      align: 'right' as const,
    },
  ];

  const drawDeltaHeader = () => {
    let x = margin;
    doc.setFillColor(...NAVY);
    doc.setDrawColor(...NAVY);
    doc.rect(margin, y, usableW, headH, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(headFontSize);
    doc.setTextColor(255, 255, 255);
    for (const col of deltaCols) {
      const tx = col.align === 'right' ? x + col.width - 1.4 : x + 1.4;
      doc.text(clampPdfText(doc, col.label, col.width - 2.4), tx, y + headH * 0.72, {
        align: col.align,
      });
      x += col.width;
    }
    y += headH;
  };

  const drawDeltaRowPdf = (
    label: string,
    currVal: number,
    prevVal: number,
    diffVal: number,
    style: {
      bg: [number, number, number];
      border?: [number, number, number];
      bold?: boolean;
      labelColor?: [number, number, number];
      rowH?: number;
    }
  ) => {
    const rowH = style.rowH || summaryRowH;
    const isTotalOrSubtotal = Boolean(style.border);
    doc.setFillColor(...style.bg);
    doc.setDrawColor(...(style.border || ROW_HAIRLINE));
    doc.setLineWidth(isTotalOrSubtotal ? 0.22 : 0.09);
    doc.rect(margin, y, usableW, rowH, 'FD');

    const vals = [
      { text: label, bold: true, color: style.labelColor || NAVY },
      {
        text: fmtEuroPdf(currVal),
        bold: true,
        color: getDeltaPdfColor(currVal, SLATE_MUTED),
      },
      {
        text: fmtEuroPdf(prevVal),
        bold: Boolean(style.bold),
        color: getDeltaPdfColor(prevVal, SLATE_TEXT),
      },
      {
        text: fmtSignedEuroPdf(diffVal),
        bold: true,
        color: getDeltaPdfColor(diffVal, SLATE_MUTED),
      },
    ];
    let x = margin;
    deltaCols.forEach((col, cIdx) => {
      if (cIdx > 0) {
        doc.setDrawColor(...(isTotalOrSubtotal ? SLATE_BORDER : ROW_HAIRLINE));
        doc.setLineWidth(isTotalOrSubtotal ? 0.14 : 0.09);
        doc.line(x, y, x, y + rowH);
      }
      const cell = vals[cIdx];
      const tx = col.align === 'right' ? x + col.width - 1.4 : x + 1.4;
      doc.setFont('helvetica', cell.bold ? 'bold' : 'normal');
      doc.setFontSize(style.bold ? summaryBoldFontSize : summaryFontSize);
      doc.setTextColor(...cell.color);
      doc.text(clampPdfText(doc, cell.text, col.width - 2.6), tx, y + rowH * 0.72, {
        align: col.align,
      });
      x += col.width;
    });
    y += rowH;
  };

  drawDeltaHeader();

  if (report.deltaRows.length === 0) {
    doc.setFillColor(...WHITE);
    doc.setDrawColor(...ROW_HAIRLINE);
    doc.setLineWidth(0.09);
    doc.rect(margin, y, usableW, summaryRowH, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(summaryFontSize);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(
      'Nessun marchio o categoria Usato con Delta Spese diverso da zero nel periodo selezionato.',
      margin + usableW / 2,
      y + summaryRowH * 0.7,
      { align: 'center' }
    );
    y += summaryRowH;
  } else {
    if (report.vnDeltaRows.length > 0) {
      report.vnDeltaRows.forEach((row) => {
        drawDeltaRowPdf(row.brand, row.deltaCurrentYear, row.deltaPrevYear, row.deltaDiff, {
          bg: WHITE,
        });
      });
      drawDeltaRowPdf(
        `SOTTOTOTALE VN / VD (${report.vnDeltaRows.length} brand)`,
        report.vnDeltaSubtotal.deltaCurrentYear,
        report.vnDeltaSubtotal.deltaPrevYear,
        report.vnDeltaSubtotal.deltaDiff,
        { bg: SUB_VN_BG, border: NAVY, bold: true, labelColor: NAVY, rowH: subRowH }
      );
    }

    if (report.usedDeltaRows.length > 0) {
      report.usedDeltaRows.forEach((row) => {
        drawDeltaRowPdf(row.brand, row.deltaCurrentYear, row.deltaPrevYear, row.deltaDiff, {
          bg: WHITE,
          labelColor: AMBER,
        });
      });
      drawDeltaRowPdf(
        'SOTTOTOTALE USATO (IMPERDIBILI, STOCK LOC., USATO)',
        report.usedDeltaSubtotal.deltaCurrentYear,
        report.usedDeltaSubtotal.deltaPrevYear,
        report.usedDeltaSubtotal.deltaDiff,
        { bg: SUB_USED_BG, border: AMBER, bold: true, labelColor: AMBER, rowH: subRowH }
      );
    }
  }

  drawDeltaRowPdf(
    'TOTALE GENERALE PALMUCCI S.P.A. (VN/VD + USATO)',
    report.deltaTotals.deltaCurrentYear,
    report.deltaTotals.deltaPrevYear,
    report.deltaTotals.deltaDiff,
    { bg: SLATE_HEAD, border: NAVY, bold: true, labelColor: NAVY, rowH: totRowH }
  );
  y += secGap;

  // ==========================================================================
  // 2. VENDITE GIORNALIERE & PROGRESSIVO MESE (VN/VD + USATO + SOTTOTOTALI)
  // ==========================================================================
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(sectionTitleFontSize);
  doc.setTextColor(...NAVY);
  doc.text(
    clampPdfText(
      doc,
      `2. VENDITE GIORNALIERE E PROGRESSIVO MESE (VN/VD & USATO) - AL ${report.refDateIT}`,
      usableW
    ),
    margin,
    y
  );
  y += titleStep;

  // 14 columns = 202mm exact
  const sCols = [
    { label: 'BRAND / CAT.', width: 39, align: 'left' as const },
    { label: 'TOT', width: 11, align: 'right' as const },
    { label: 'NUO', width: 10.5, align: 'right' as const },
    { label: 'KM0', width: 10, align: 'right' as const },
    { label: 'MED', width: 10.5, align: 'right' as const },
    { label: 'TOT', width: 11.5, align: 'right' as const },
    { label: 'NUO', width: 10.5, align: 'right' as const },
    { label: 'KM0', width: 10.5, align: 'right' as const },
    { label: 'MED', width: 10.5, align: 'right' as const },
    { label: `${monthShort.toUpperCase()} ${String(report.prevYear).slice(-2)}`, width: 15.5, align: 'right' as const },
    { label: 'NR.', width: 12, align: 'right' as const },
    { label: '%', width: 15.5, align: 'right' as const },
    { label: `${report.refYear}`, width: 17.5, align: 'right' as const },
    { label: `${report.prevYear}`, width: 17.5, align: 'right' as const },
  ];

  const drawSalesHeader = () => {
    const groups = [
      { label: 'MARCHIO / USATO', width: 39, bg: NAVY },
      { label: `GIORNO (${report.refDateIT})`, width: 42, bg: SUB_HEAD_NAVY },
      { label: `PROG. MESE (${report.refDateIT})`, width: 43, bg: NAVY },
      { label: 'A. PR.', width: 15.5, bg: SUB_HEAD_NAVY },
      { label: `DIFF. ${report.prevYear}`, width: 27.5, bg: CRIMSON },
      {
        label: `FINE MESE (${prevMonthShortLabel})`,
        width: 35,
        bg: NAVY,
      },
    ];

    let gx = margin;
    groups.forEach((g) => {
      doc.setFillColor(...g.bg);
      doc.setDrawColor(255, 255, 255);
      doc.setLineWidth(0.15);
      doc.rect(gx, y, g.width, salesH1, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(salesGroupFontSize);
      doc.setTextColor(255, 255, 255);
      doc.text(clampPdfText(doc, g.label, g.width - 1.4), gx + g.width / 2, y + salesH1 * 0.72, {
        align: 'center',
      });
      gx += g.width;
    });
    y += salesH1;

    let cx = margin;
    doc.setFillColor(...SLATE_HEAD);
    doc.setDrawColor(...SLATE_BORDER);
    doc.setLineWidth(0.15);
    doc.rect(margin, y, usableW, salesH2, 'FD');
    sCols.forEach((col, idx) => {
      if (idx > 0) {
        doc.setDrawColor(...SLATE_BORDER);
        doc.line(cx, y, cx, y + salesH2);
      }
      const tx = col.align === 'right' ? cx + col.width - 0.9 : cx + 1.1;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(salesSubHeadFontSize);
      doc.setTextColor(...NAVY);
      doc.text(clampPdfText(doc, col.label, col.width - 1.4), tx, y + salesH2 * 0.72, {
        align: col.align,
      });
      cx += col.width;
    });
    y += salesH2;
  };

  const drawSalesRowPdf = (
    label: string,
    data: PalmucciDailySalesSubtotal,
    opts: {
      isUsedRow?: boolean;
      bg: [number, number, number];
      border?: [number, number, number];
      bold?: boolean;
      labelColor?: [number, number, number];
      rowH?: number;
    }
  ) => {
    const rowH = opts.rowH || summaryRowH;
    const isTotalOrSubtotal = Boolean(opts.border);
    doc.setFillColor(...opts.bg);
    doc.setDrawColor(...(opts.border || ROW_HAIRLINE));
    doc.setLineWidth(isTotalOrSubtotal ? 0.22 : 0.09);
    doc.rect(margin, y, usableW, rowH, 'FD');

    const diffColor: [number, number, number] =
      data.diffUnits < 0 ? CRIMSON : data.diffUnits > 0 ? EMERALD : SLATE_MUTED;

    const cells: Array<{ text: string; bold?: boolean; color?: [number, number, number] }> = [
      { text: label, bold: true, color: opts.labelColor || NAVY },
      { text: String(data.dailyTotal), bold: true, color: data.dailyTotal > 0 ? NAVY : SLATE_MUTED },
      { text: opts.isUsedRow ? '-' : String(data.dailyNuovo), color: opts.isUsedRow ? SLATE_MUTED : SLATE_TEXT },
      { text: opts.isUsedRow ? '-' : String(data.dailyKm0), color: opts.isUsedRow ? SLATE_MUTED : SLATE_TEXT },
      { text: String(data.dailyMediatore), color: data.dailyMediatore > 0 ? CRIMSON : SLATE_MUTED },
      { text: String(data.mtdTotal), bold: true, color: NAVY },
      { text: opts.isUsedRow ? '-' : String(data.mtdNuovo), color: opts.isUsedRow ? SLATE_MUTED : SLATE_TEXT },
      { text: opts.isUsedRow ? '-' : String(data.mtdKm0), color: opts.isUsedRow ? SLATE_MUTED : SLATE_TEXT },
      { text: String(data.mtdMediatore), color: data.mtdMediatore > 0 ? CRIMSON : SLATE_MUTED },
      { text: String(data.prevYearMonthTotal), bold: true, color: SLATE_TEXT },
      { text: fmtSignedInt(data.diffUnits), bold: true, color: diffColor },
      { text: fmtSignedPct(data.diffPct), bold: true, color: diffColor },
      { text: String(data.prevMonthClosingCurrentYear), bold: true, color: NAVY },
      { text: String(data.prevMonthClosingPrevYear), color: SLATE_TEXT },
    ];

    let cx = margin;
    sCols.forEach((col, cIdx) => {
      if (cIdx > 0) {
        doc.setDrawColor(...(isTotalOrSubtotal ? SLATE_BORDER : ROW_HAIRLINE));
        doc.setLineWidth(isTotalOrSubtotal ? 0.14 : 0.09);
        doc.line(cx, y, cx, y + rowH);
      }
      const cell = cells[cIdx];
      const tx = col.align === 'right' ? cx + col.width - 0.9 : cx + 1.1;
      doc.setFont('helvetica', opts.bold || cell.bold ? 'bold' : 'normal');
      doc.setFontSize(
        opts.bold ? Math.min(7.4, summaryBoldFontSize) : Math.min(7.2, summaryFontSize)
      );
      doc.setTextColor(...(cell.color || SLATE_TEXT));
      doc.text(clampPdfText(doc, cell.text, col.width - 1.4), tx, y + rowH * 0.72, {
        align: col.align,
      });
      cx += col.width;
    });
    y += rowH;
  };

  drawSalesHeader();

  if (report.salesRows.length === 0) {
    doc.setFillColor(...WHITE);
    doc.setDrawColor(...ROW_HAIRLINE);
    doc.setLineWidth(0.09);
    doc.rect(margin, y, usableW, summaryRowH, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(summaryFontSize);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(
      'Nessun marchio VN/VD o categoria Usato con vendite o consuntivi registrati nel periodo.',
      margin + usableW / 2,
      y + summaryRowH * 0.7,
      { align: 'center' }
    );
    y += summaryRowH;
  } else {
    if (report.vnSalesRows.length > 0) {
      report.vnSalesRows.forEach((row) => {
        drawSalesRowPdf(row.brand, row, {
          bg: WHITE,
        });
      });
      drawSalesRowPdf('SOTTOTOTALE VN / VD', report.vnSalesSubtotal, {
        bg: SUB_VN_BG,
        border: NAVY,
        bold: true,
        labelColor: NAVY,
        rowH: subRowH,
      });
    }

    if (report.usedSalesRows.length > 0) {
      report.usedSalesRows.forEach((row) => {
        drawSalesRowPdf(row.brand, row, {
          isUsedRow: true,
          bg: WHITE,
          labelColor: AMBER,
        });
      });
      drawSalesRowPdf('SOTTOTOTALE USATO', report.usedSalesSubtotal, {
        isUsedRow: true,
        bg: SUB_USED_BG,
        border: AMBER,
        bold: true,
        labelColor: AMBER,
        rowH: subRowH,
      });
    }
  }

  drawSalesRowPdf('TOTALE GENERALE', report.salesTotals, {
    bg: SLATE_HEAD,
    border: NAVY,
    bold: true,
    labelColor: NAVY,
    rowH: totRowH,
  });
  y += secGap;

  // ==========================================================================
  // 3. DETTAGLIO VENDITE GIORNALIERO (BRAND, MODELLO, ALLESTIMENTO)
  // ==========================================================================
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(sectionTitleFontSize);
  doc.setTextColor(...NAVY);
  doc.text(
    clampPdfText(
      doc,
      `3. DETTAGLIO VENDITE GIORNALIERO DEL ${report.refDateIT} (BRAND, MODELLO E ALLESTIMENTO)`,
      usableW
    ),
    margin,
    y
  );
  y += titleStep;

  // 10 columns = 202mm exact (STATO widened to 25.5mm so full availability text is always clearly visible)
  const detCols = [
    { label: 'BRAND', width: 16.5, align: 'left' as const },
    { label: 'MODELLO', width: 22.5, align: 'left' as const },
    { label: 'ALLESTIMENTO', width: 26, align: 'left' as const },
    { label: 'TIPO', width: 15, align: 'left' as const },
    { label: 'STATO', width: 25.5, align: 'left' as const },
    { label: 'COMUNE', width: 19.5, align: 'left' as const },
    { label: 'DELTA', width: 17.5, align: 'right' as const },
    { label: 'PAGAM.', width: 13, align: 'left' as const },
    { label: 'VENDITORE', width: 22, align: 'left' as const },
    { label: 'PERMUTA', width: 24.5, align: 'left' as const },
  ];

  const drawDetailHeader = () => {
    let x = margin;
    doc.setFillColor(...NAVY);
    doc.setDrawColor(...NAVY);
    doc.rect(margin, y, usableW, headH, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.min(6.8, headFontSize));
    doc.setTextColor(255, 255, 255);
    for (const col of detCols) {
      const tx = col.align === 'right' ? x + col.width - 0.9 : x + 0.9;
      doc.text(clampPdfText(doc, col.label, col.width - 1.4), tx, y + headH * 0.72, {
        align: col.align,
      });
      x += col.width;
    }
    y += headH;
  };

  drawDetailHeader();

  if (report.dailySaleDetails.length === 0) {
    doc.setFillColor(...WHITE);
    doc.setDrawColor(...ROW_HAIRLINE);
    doc.setLineWidth(0.09);
    doc.rect(margin, y, usableW, detailRowH, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(detailFontSize);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(
      `Nessun contratto registrato in data ${report.refDateIT}.`,
      margin + usableW / 2,
      y + detailRowH * 0.7,
      { align: 'center' }
    );
    y += detailRowH;
  } else {
    report.dailySaleDetails.forEach((row) => {
      const rowH = detailRowH;
      doc.setFillColor(...WHITE);
      doc.setDrawColor(...ROW_HAIRLINE);
      doc.setLineWidth(0.09);
      doc.rect(margin, y, usableW, rowH, 'FD');

      const cells: Array<{ text: string; bold?: boolean; color?: [number, number, number] }> = [
        { text: row.brand, bold: true, color: row.department === 'USATO' ? AMBER : NAVY },
        { text: row.modello, bold: true, color: SLATE_TEXT },
        { text: row.allestimento, color: SLATE_MUTED },
        {
          text: row.tipoLabel,
          bold: true,
          color: row.isStorno ? CRIMSON : row.department === 'USATO' ? AMBER : NAVY,
        },
        { text: row.statoDisponibilita, color: SLATE_TEXT },
        { text: row.comuneResidenza, color: SLATE_TEXT },
        {
          text: fmtEuroPdf(row.delta),
          bold: true,
          color: getDeltaPdfColor(row.delta, SLATE_MUTED),
        },
        { text: row.tipoPagamento, color: SLATE_TEXT },
        {
          text: row.hasMediazione ? `${row.venditoreNome} (Med)` : row.venditoreNome,
          color: SLATE_TEXT,
        },
        {
          text: row.permutaBrandModello,
          color: row.permutaBrandModello === '—' ? SLATE_MUTED : NAVY,
        },
      ];

      let x = margin;
      detCols.forEach((col, cIdx) => {
        if (cIdx > 0) {
          doc.setDrawColor(...ROW_HAIRLINE);
          doc.setLineWidth(0.09);
          doc.line(x, y, x, y + rowH);
        }
        const cell = cells[cIdx];
        const tx = col.align === 'right' ? x + col.width - 0.9 : x + 0.9;
        doc.setFont('helvetica', cell.bold ? 'bold' : 'normal');
        doc.setFontSize(detailFontSize);
        doc.setTextColor(...(cell.color || SLATE_TEXT));
        doc.text(clampPdfText(doc, cell.text, col.width - 1.4), tx, y + rowH * 0.71, {
          align: col.align,
        });
        x += col.width;
      });
      y += rowH;
    });

    // Footer Total for Daily Details
    doc.setFillColor(...SLATE_HEAD);
    doc.setDrawColor(...NAVY);
    doc.setLineWidth(0.22);
    doc.rect(margin, y, usableW, totRowH, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(detailBoldFontSize);
    doc.setTextColor(...NAVY);
    const labelMaxW = detCols.slice(0, 6).reduce((sum, c) => sum + c.width, 0) - 2.0;
    doc.text(
      clampPdfText(
        doc,
        `TOTALE DETTAGLIO GIORNALIERO (${report.dailyDetailNetCount} vendite nette | ${report.dailySaleDetails.length} movimenti)`,
        labelMaxW
      ),
      margin + 1.2,
      y + totRowH * 0.71
    );
    const deltaColEndX =
      margin + detCols.slice(0, 7).reduce((sum, c) => sum + c.width, 0) - 0.9;
    doc.setTextColor(...getDeltaPdfColor(report.dailyDetailTotalDelta, NAVY));
    doc.text(safePdfText(fmtEuroPdf(report.dailyDetailTotalDelta)), deltaColEndX, y + totRowH * 0.71, {
      align: 'right',
    });
  }

  // Stamp compact single-page footer
  doc.setDrawColor(...SLATE_BORDER);
  doc.setLineWidth(0.18);
  doc.line(margin, pageH - 4.7, pageW - margin, pageH - 4.7);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.2);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(
    safePdfText(
      `Dott. M. Palmucci S.p.A. - Report Giornaliero Venduto (VN/VD & Usato) | Rif. ${report.refDateIT}`
    ),
    margin,
    pageH - 2.2
  );
  doc.text('Pagina 1 di 1', pageW - margin, pageH - 2.2, { align: 'right' });

  return doc;
}

export function generatePalmucciDailyReportPdfArtifact(
  report: PalmucciDailyReportData,
  operatorName: string
): { pdfBytes: Uint8Array; blobUrl: string; fileName: string } {
  const doc = buildPalmucciDailyReportPdfDoc(report, operatorName);
  const arrayBuffer = doc.output('arraybuffer');
  const pdfBytes = new Uint8Array(arrayBuffer);
  const blob = new Blob([pdfBytes], { type: 'application/pdf' });
  const blobUrl = URL.createObjectURL(blob);
  const fileName = `Report_Giornaliero_Palmucci_SpA_${report.refDate}.pdf`;
  return { pdfBytes, blobUrl, fileName };
}

export function downloadPalmucciDailyReportPdf(
  report: PalmucciDailyReportData,
  operatorName: string
): void {
  const doc = buildPalmucciDailyReportPdfDoc(report, operatorName);
  doc.save(`Report_Giornaliero_Palmucci_SpA_${report.refDate}.pdf`);
}

// ============================================================================
// Excel (.xlsx) Export — 4 Structured Sheets
// ============================================================================

export function exportPalmucciDailyReportToExcel(report: PalmucciDailyReportData): void {
  const wb = XLSX.utils.book_new();
  const monthLabelCurr = `${report.refMonthName} ${report.refYear}`;
  const monthLabelPrev = `${report.refMonthName} ${report.prevYear}`;

  const toSalesAoaRow = (label: string, r: PalmucciDailySalesSubtotal, isUsed: boolean) => [
    label,
    r.dailyTotal,
    isUsed ? '-' : r.dailyNuovo,
    isUsed ? '-' : r.dailyKm0,
    r.dailyMediatore,
    r.mtdTotal,
    isUsed ? '-' : r.mtdNuovo,
    isUsed ? '-' : r.mtdKm0,
    r.mtdMediatore,
    r.prevYearMonthTotal,
    r.diffUnits,
    r.diffPct !== null ? Number(r.diffPct.toFixed(1)) : '-',
    r.prevMonthClosingCurrentYear,
    r.prevMonthClosingPrevYear,
  ];

  // --------------------------------------------------------------------------
  // Sheet 1: Report Giornaliero Completo
  // --------------------------------------------------------------------------
  const aoa: Array<Array<string | number>> = [
    ['REPORT GIORNALIERO VENDUTO - DOTT. M. PALMUCCI S.P.A.'],
    [
      `Data di riferimento: ${report.refDateIT}`,
      '',
      `Mese: ${monthLabelCurr}`,
      '',
      'Perimetro: VN/VD (Nuovo & Km Zero) + Usato (Imperdibili, Stock Locator, Usato)',
    ],
    [
      'Giorni lavorativi mese:',
      `Totale ${report.workingDays.totalWorkingDays} gg`,
      `Correnti ${report.workingDays.currentWorkingDays} gg`,
      `Rimanenti ${report.workingDays.remainingWorkingDays} gg`,
      `${report.workingDays.progressPct.toFixed(1)}% (${
        report.workingDays.workWeekMode === 'MON_SAT' ? 'Lun-Sab' : 'Lun-Ven'
      })`,
    ],
    [],
    ['1. CONTEGGIO DELTA SPESE PER MARCHIO E USATO'],
    [
      'Brand / Categoria',
      `Delta Prog. ${monthLabelCurr} al ${report.refDateIT} (€)`,
      `Delta Prog. ${monthLabelPrev} (€)`,
      'Scostamento vs Anno Prec. (€)',
    ],
    ...report.vnDeltaRows.map((r) => [r.brand, r.deltaCurrentYear, r.deltaPrevYear, r.deltaDiff]),
    [
      'SOTTOTOTALE REPARTO VN / VD',
      report.vnDeltaSubtotal.deltaCurrentYear,
      report.vnDeltaSubtotal.deltaPrevYear,
      report.vnDeltaSubtotal.deltaDiff,
    ],
    ...report.usedDeltaRows.map((r) => [r.brand, r.deltaCurrentYear, r.deltaPrevYear, r.deltaDiff]),
    [
      'SOTTOTOTALE USATO (IMPERDIBILI, STOCK LOCATOR, USATO)',
      report.usedDeltaSubtotal.deltaCurrentYear,
      report.usedDeltaSubtotal.deltaPrevYear,
      report.usedDeltaSubtotal.deltaDiff,
    ],
    [
      'TOTALE GENERALE PALMUCCI S.P.A.',
      report.deltaTotals.deltaCurrentYear,
      report.deltaTotals.deltaPrevYear,
      report.deltaTotals.deltaDiff,
    ],
    [],
    [`2. VENDITE GIORNALIERE E PROGRESSIVO MESE (VN/VD & USATO) AL ${report.refDateIT}`],
    [
      'Brand / Categoria',
      `Giorno ${report.refDateIT} - Totale`,
      'Giorno - di cui Nuovo',
      'Giorno - di cui Km Zero',
      'Giorno - di cui Mediatore',
      `Prog. Mese al ${report.refDateIT} - Totale`,
      'Prog. Mese - di cui Nuovo',
      'Prog. Mese - di cui Km Zero',
      'Prog. Mese - di cui Mediatore',
      `Totale ${monthLabelPrev} (Anno Prec.)`,
      'Diff. vs Anno Prec. (Nr.)',
      'Diff. vs Anno Prec. (%)',
      `Consuntivo Fine Mese Prec. ${report.refYear} (${report.prevMonthLabelCurrentYear})`,
      `Consuntivo Fine Mese Prec. ${report.prevYear} (${report.prevMonthLabelPrevYear})`,
    ],
    ...report.vnSalesRows.map((r) => toSalesAoaRow(r.brand, r, false)),
    toSalesAoaRow('SOTTOTOTALE REPARTO VN / VD', report.vnSalesSubtotal, false),
    ...report.usedSalesRows.map((r) => toSalesAoaRow(r.brand, r, true)),
    toSalesAoaRow('SOTTOTOTALE USATO (IMPERDIBILI, STOCK LOCATOR, USATO)', report.usedSalesSubtotal, true),
    toSalesAoaRow('TOTALE GENERALE PALMUCCI S.P.A.', report.salesTotals, false),
    [],
    [`3. DETTAGLIO VENDITE GIORNALIERO DEL ${report.refDateIT} (BRAND, MODELLO, ALLESTIMENTO)`],
    [
      'Brand',
      'Modello',
      'Allestimento',
      'Tipo',
      'Stato (Disponibilità Vettura)',
      'Comune di Residenza',
      'Delta (€)',
      'Tipo di Pagamento',
      'Nome Venditore',
      'Permuta (Brand e Modello)',
    ],
    ...report.dailySaleDetails.map((d) => [
      d.brand,
      d.modello,
      d.allestimento,
      d.tipoLabel,
      d.statoDisponibilita,
      d.comuneResidenza,
      d.delta,
      d.tipoPagamento,
      d.hasMediazione ? `${d.venditoreNome} (Mediatore)` : d.venditoreNome,
      d.permutaBrandModello,
    ]),
    [
      `TOTALE GIORNO (${report.dailyDetailNetCount} vendite nette)`,
      '',
      '',
      '',
      '',
      '',
      report.dailyDetailTotalDelta,
      '',
      '',
      '',
    ],
  ];

  const mainSheet = XLSX.utils.aoa_to_sheet(aoa);
  mainSheet['!cols'] = [
    { wch: 28 },
    { wch: 18 },
    { wch: 22 },
    { wch: 16 },
    { wch: 22 },
    { wch: 22 },
    { wch: 16 },
    { wch: 16 },
    { wch: 20 },
    { wch: 24 },
    { wch: 16 },
    { wch: 15 },
    { wch: 26 },
    { wch: 26 },
  ];
  XLSX.utils.book_append_sheet(wb, mainSheet, 'Report Giornaliero');

  // --------------------------------------------------------------------------
  // Sheet 2: Conteggio Delta Spese
  // --------------------------------------------------------------------------
  const deltaSheet = XLSX.utils.json_to_sheet([
    ...report.vnDeltaRows.map((r) => ({
      Reparto: 'VN / VD',
      'Brand / Categoria': r.brand,
      [`Delta Prog. ${monthLabelCurr} (€)`]: r.deltaCurrentYear,
      [`Delta Prog. ${monthLabelPrev} (€)`]: r.deltaPrevYear,
      'Scostamento (€)': r.deltaDiff,
    })),
    {
      Reparto: 'SOTTOTOTALE',
      'Brand / Categoria': 'SOTTOTOTALE REPARTO VN / VD',
      [`Delta Prog. ${monthLabelCurr} (€)`]: report.vnDeltaSubtotal.deltaCurrentYear,
      [`Delta Prog. ${monthLabelPrev} (€)`]: report.vnDeltaSubtotal.deltaPrevYear,
      'Scostamento (€)': report.vnDeltaSubtotal.deltaDiff,
    },
    ...report.usedDeltaRows.map((r) => ({
      Reparto: 'USATO',
      'Brand / Categoria': r.brand,
      [`Delta Prog. ${monthLabelCurr} (€)`]: r.deltaCurrentYear,
      [`Delta Prog. ${monthLabelPrev} (€)`]: r.deltaPrevYear,
      'Scostamento (€)': r.deltaDiff,
    })),
    {
      Reparto: 'SOTTOTOTALE',
      'Brand / Categoria': 'SOTTOTOTALE USATO (IMPERDIBILI, STOCK LOCATOR, USATO)',
      [`Delta Prog. ${monthLabelCurr} (€)`]: report.usedDeltaSubtotal.deltaCurrentYear,
      [`Delta Prog. ${monthLabelPrev} (€)`]: report.usedDeltaSubtotal.deltaPrevYear,
      'Scostamento (€)': report.usedDeltaSubtotal.deltaDiff,
    },
    {
      Reparto: 'TOTALE',
      'Brand / Categoria': 'TOTALE GENERALE PALMUCCI S.P.A.',
      [`Delta Prog. ${monthLabelCurr} (€)`]: report.deltaTotals.deltaCurrentYear,
      [`Delta Prog. ${monthLabelPrev} (€)`]: report.deltaTotals.deltaPrevYear,
      'Scostamento (€)': report.deltaTotals.deltaDiff,
    },
  ]);
  deltaSheet['!cols'] = [{ wch: 14 }, { wch: 36 }, { wch: 24 }, { wch: 24 }, { wch: 20 }];
  XLSX.utils.book_append_sheet(wb, deltaSheet, 'Conteggio Delta Spese');

  // --------------------------------------------------------------------------
  // Sheet 3: Vendite VN/VD e Usato
  // --------------------------------------------------------------------------
  const toSalesJsonRow = (
    reparto: string,
    label: string,
    r: PalmucciDailySalesSubtotal,
    isUsed: boolean
  ) => ({
    Reparto: reparto,
    'Brand / Categoria': label,
    'Giorno Totale': r.dailyTotal,
    'Giorno Nuovo': isUsed ? '-' : r.dailyNuovo,
    'Giorno Km Zero': isUsed ? '-' : r.dailyKm0,
    'Giorno Mediatore': r.dailyMediatore,
    'Prog. Mese Totale': r.mtdTotal,
    'Prog. Mese Nuovo': isUsed ? '-' : r.mtdNuovo,
    'Prog. Mese Km Zero': isUsed ? '-' : r.mtdKm0,
    'Prog. Mese Mediatore': r.mtdMediatore,
    [`Tot. ${monthLabelPrev}`]: r.prevYearMonthTotal,
    'Diff. Nr.': r.diffUnits,
    'Diff. %': r.diffPct !== null ? Number(r.diffPct.toFixed(1)) : '-',
    [`Consuntivo Fine Mese Prec. ${report.refYear}`]: r.prevMonthClosingCurrentYear,
    [`Consuntivo Fine Mese Prec. ${report.prevYear}`]: r.prevMonthClosingPrevYear,
  });

  const salesSheet = XLSX.utils.json_to_sheet([
    ...report.vnSalesRows.map((r) => toSalesJsonRow('VN / VD', r.brand, r, false)),
    toSalesJsonRow('SOTTOTOTALE', 'SOTTOTOTALE REPARTO VN / VD', report.vnSalesSubtotal, false),
    ...report.usedSalesRows.map((r) => toSalesJsonRow('USATO', r.brand, r, true)),
    toSalesJsonRow(
      'SOTTOTOTALE',
      'SOTTOTOTALE USATO (IMPERDIBILI, STOCK LOCATOR, USATO)',
      report.usedSalesSubtotal,
      true
    ),
    toSalesJsonRow('TOTALE', 'TOTALE GENERALE PALMUCCI S.P.A.', report.salesTotals, false),
  ]);
  salesSheet['!cols'] = [
    { wch: 14 },
    { wch: 36 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 18 },
    { wch: 16 },
    { wch: 12 },
    { wch: 12 },
    { wch: 24 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, salesSheet, 'Vendite VN-VD e Usato');

  // --------------------------------------------------------------------------
  // Sheet 4: Dettaglio Vendite Giornaliero
  // --------------------------------------------------------------------------
  const detailSheet = XLSX.utils.json_to_sheet([
    ...report.dailySaleDetails.map((d) => ({
      Brand: d.brand,
      Modello: d.modello,
      Allestimento: d.allestimento,
      Tipo: d.tipoLabel,
      'Stato (Disponibilità Vettura)': d.statoDisponibilita,
      'Comune di Residenza': d.comuneResidenza,
      'Delta (€)': d.delta,
      'Tipo di Pagamento': d.tipoPagamento,
      'Nome Venditore': d.hasMediazione ? `${d.venditoreNome} (Mediatore)` : d.venditoreNome,
      'Permuta (Brand e Modello)': d.permutaBrandModello,
    })),
    {
      Brand: `TOTALE (${report.dailyDetailNetCount} vendite nette)`,
      Modello: '',
      Allestimento: '',
      Tipo: '',
      'Stato (Disponibilità Vettura)': '',
      'Comune di Residenza': '',
      'Delta (€)': report.dailyDetailTotalDelta,
      'Tipo di Pagamento': '',
      'Nome Venditore': '',
      'Permuta (Brand e Modello)': '',
    },
  ]);
  detailSheet['!cols'] = [
    { wch: 18 },
    { wch: 22 },
    { wch: 28 },
    { wch: 16 },
    { wch: 22 },
    { wch: 22 },
    { wch: 16 },
    { wch: 16 },
    { wch: 24 },
    { wch: 24 },
  ];
  XLSX.utils.book_append_sheet(wb, detailSheet, 'Dettaglio Giornaliero');

  XLSX.writeFile(wb, `Report_Giornaliero_Palmucci_SpA_${report.refDate}.xlsx`);
}
