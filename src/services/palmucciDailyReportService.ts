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

  const dailySaleDetailsRaw: PalmucciDailySaleDetailRow[] = [];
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
    const rowKey = isUsato
      ? resolvePalmucciUsedCategory(s)
      : normalizePalmucciBrand(s.marca);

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

  // Sort Daily Detail by Brand -> Modello -> Allestimento -> Numero Contratto
  const dailySaleDetails = [...dailySaleDetailsRaw].sort((a, b) => {
    const byBrand = a.brand.localeCompare(b.brand, 'it', { sensitivity: 'base' });
    if (byBrand !== 0) return byBrand;
    const byModel = a.modello.localeCompare(b.modello, 'it', { sensitivity: 'base' });
    if (byModel !== 0) return byModel;
    const byTrim = a.allestimento.localeCompare(b.allestimento, 'it', { sensitivity: 'base' });
    if (byTrim !== 0) return byTrim;
    return a.numeroContratto.localeCompare(b.numeroContratto, 'it');
  });

  const vnBrandsOrdered = [
    ...baseVnBrands,
    ...Array.from(extraVnBrands).sort((a, b) => a.localeCompare(b, 'it')),
  ];
  const usedKeysOrdered = [...PALMUCCI_DAILY_USED_CATEGORIES];
  const allBrandsOrdered = [...vnBrandsOrdered, ...usedKeysOrdered];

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
  return `EUR ${formatted}`;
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
      .replace(/€/g, 'EUR')
      .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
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
// Executive A4 Landscape PDF Generator (All 4 Sections + Subtotals)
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
  const SLATE_LIGHT: [number, number, number] = [248, 250, 252];
  const SLATE_HEAD: [number, number, number] = [241, 245, 249];
  const SUB_HEAD_NAVY: [number, number, number] = [26, 54, 102];
  const SUB_VN_BG: [number, number, number] = [238, 242, 250];
  const SUB_USED_BG: [number, number, number] = [254, 247, 237];

  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth(); // 297mm
  const pageH = doc.internal.pageSize.getHeight(); // 210mm
  const margin = 8;
  const usableW = pageW - margin * 2; // 281mm
  const bottomLimit = pageH - 10; // 200mm

  const nowStr = new Intl.DateTimeFormat('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());

  const monthShort = IT_MONTHS_SHORT[parseInt(report.refMonth.slice(5, 7), 10) - 1] || '';

  // Estimate total rows across the 3 tables to adapt vertical rhythm and fit on 1 single page
  const deltaRowCount =
    report.deltaRows.length === 0
      ? 2
      : report.vnDeltaRows.length +
        (report.vnDeltaRows.length > 0 ? 1 : 0) +
        report.usedDeltaRows.length +
        (report.usedDeltaRows.length > 0 ? 1 : 0) +
        1;
  const salesRowCount =
    report.salesRows.length === 0
      ? 2
      : report.vnSalesRows.length +
        (report.vnSalesRows.length > 0 ? 1 : 0) +
        report.usedSalesRows.length +
        (report.usedSalesRows.length > 0 ? 1 : 0) +
        1;
  const detailRowCount =
    report.dailySaleDetails.length === 0 ? 1 : report.dailySaleDetails.length + 1;
  const estimatedRows = deltaRowCount + salesRowCount + detailRowCount;

  const baseRowH = Math.min(5.5, Math.max(3.9, Math.floor((138 / Math.max(estimatedRows, 1)) * 10) / 10));
  const subRowH = Math.min(5.9, Number((baseRowH + 0.35).toFixed(2)));
  const totRowH = Math.min(6.3, Number((baseRowH + 0.6).toFixed(2)));
  const headH = baseRowH < 4.5 ? 5.2 : 5.8;
  const secGap = estimatedRows > 24 ? 3.2 : estimatedRows > 18 ? 4.2 : 5.5;
  const bodyFontSize = baseRowH < 4.4 ? 6.0 : baseRowH < 4.9 ? 6.4 : 6.9;
  const boldFontSize = Math.min(7.2, Number((bodyFontSize + 0.2).toFixed(1)));
  const detailFontSize = baseRowH < 4.4 ? 5.8 : baseRowH < 4.9 ? 6.1 : 6.4;

  // Compact Top Header Bar + Inline Small Box for Giorni Lavorativi
  doc.setFillColor(...NAVY);
  doc.rect(margin, 6, usableW, 1.2, 'F');
  doc.setFillColor(...CRIMSON);
  doc.rect(margin, 6, 38, 1.2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(...CRIMSON);
  doc.text('GRUPPO PALMUCCI | DOTT. M. PALMUCCI S.P.A. | SUITE BACK OFFICE', margin, 10.6);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.2);
  doc.setTextColor(...NAVY);
  doc.text(
    safePdfText(`REPORT GIORNALIERO VENDUTO PALMUCCI S.P.A. - ${report.refDateIT}`),
    margin,
    15.5
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(
    safePdfText(
      `Mese: ${report.refMonthName} ${report.refYear} | Perimetro: VN/VD + Usato | Stampa: ${nowStr} | Op.: ${operatorName}`
    ),
    margin,
    19.3
  );

  // Small Compact Box for Working Days tucked into top-right of header (not a numbered section)
  const wdBoxW = 92;
  const wdBoxH = 11.2;
  const wdBoxX = pageW - margin - wdBoxW;
  const wdBoxY = 8.4;
  doc.setFillColor(...SLATE_LIGHT);
  doc.setDrawColor(...SLATE_BORDER);
  doc.setLineWidth(0.25);
  doc.roundedRect(wdBoxX, wdBoxY, wdBoxW, wdBoxH, 1.2, 1.2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.7);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(
    safePdfText(
      `GIORNI LAVORATIVI ${monthShort.toUpperCase()} ${report.refYear} (${
        report.workingDays.workWeekMode === 'MON_SAT' ? 'Lun-Sab' : 'Lun-Ven'
      }${report.workingDays.isManualOverride ? ' · Man.' : ''})  |  AVANZ. ${report.workingDays.progressPct
        .toFixed(0)}%`
    ),
    wdBoxX + wdBoxW / 2,
    wdBoxY + 3.4,
    { align: 'center' }
  );

  doc.setDrawColor(...SLATE_BORDER);
  doc.setLineWidth(0.18);
  doc.line(wdBoxX + 1.5, wdBoxY + 4.4, wdBoxX + wdBoxW - 1.5, wdBoxY + 4.4);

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
      doc.line(cx, wdBoxY + 4.4, cx, wdBoxY + wdBoxH);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.4);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(item.label, cx + wdColW / 2, wdBoxY + 7.1, { align: 'center' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...item.color);
    doc.text(item.value, cx + wdColW / 2, wdBoxY + 10.3, { align: 'center' });
  });

  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.4);
  doc.line(margin, 21.0, pageW - margin, 21.0);

  let y = 24.0;

  const ensureSpace = (neededH: number) => {
    if (y + neededH > bottomLimit) {
      doc.addPage();
      y = 11;
    }
  };

  // ==========================================================================
  // 1. CONTEGGIO DELTA SPESE (VN/VD + USATO + SOTTOTOTALI + TOTALE GENERALE)
  // ==========================================================================
  ensureSpace(16);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...NAVY);
  doc.text(
    safePdfText(
      `1. CONTEGGIO DELTA SPESE PER MARCHIO E USATO (${report.refMonthName.toUpperCase()} ${report.prevYear} vs ${report.refMonthName.toUpperCase()} ${report.refYear} AL ${report.refDateIT})`
    ),
    margin,
    y
  );
  y += 2.0;

  // 4 columns = 281mm exact
  const deltaCols = [
    { label: 'MARCHIO / REPARTO', width: 89, align: 'left' as const },
    {
      label: `DELTA PROG. ${monthShort.toUpperCase()} ${report.prevYear} (ANNO PREC.)`,
      width: 64,
      align: 'right' as const,
    },
    {
      label: `DELTA PROG. ${monthShort.toUpperCase()} ${report.refYear} (AL ${report.refDateIT})`,
      width: 64,
      align: 'right' as const,
    },
    {
      label: 'SCOSTAMENTO VS ANNO PREC.',
      width: 64,
      align: 'right' as const,
    },
  ];

  const drawDeltaHeader = () => {
    let x = margin;
    doc.setFillColor(...NAVY);
    doc.setDrawColor(...NAVY);
    doc.rect(margin, y, usableW, headH, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(255, 255, 255);
    for (const col of deltaCols) {
      const tx = col.align === 'right' ? x + col.width - 2.0 : x + 2.0;
      doc.text(safePdfText(col.label), tx, y + headH * 0.68, { align: col.align });
      x += col.width;
    }
    y += headH;
  };

  const drawDeltaRowPdf = (
    label: string,
    prevVal: number,
    currVal: number,
    diffVal: number,
    style: {
      bg: [number, number, number];
      border?: [number, number, number];
      bold?: boolean;
      labelColor?: [number, number, number];
      rowH?: number;
    }
  ) => {
    const rowH = style.rowH || baseRowH;
    if (y + rowH > bottomLimit) {
      doc.addPage();
      y = 11;
      drawDeltaHeader();
    }
    doc.setFillColor(...style.bg);
    doc.setDrawColor(...(style.border || SLATE_BORDER));
    doc.setLineWidth(style.border ? 0.26 : 0.14);
    doc.rect(margin, y, usableW, rowH, 'FD');

    const vals = [
      { text: label, bold: true, color: style.labelColor || NAVY },
      {
        text: fmtEuroPdf(prevVal),
        bold: Boolean(style.bold),
        color: prevVal < 0 ? CRIMSON : SLATE_TEXT,
      },
      {
        text: fmtEuroPdf(currVal),
        bold: true,
        color: currVal < 0 ? CRIMSON : EMERALD,
      },
      {
        text: `${diffVal > 0 ? '+' : ''}${fmtEuroPdf(diffVal)}`,
        bold: true,
        color: diffVal < 0 ? CRIMSON : diffVal > 0 ? EMERALD : SLATE_MUTED,
      },
    ];
    let x = margin;
    deltaCols.forEach((col, cIdx) => {
      if (cIdx > 0) {
        doc.setDrawColor(...SLATE_BORDER);
        doc.line(x, y, x, y + rowH);
      }
      const cell = vals[cIdx];
      const tx = col.align === 'right' ? x + col.width - 2.0 : x + 2.0;
      doc.setFont('helvetica', cell.bold ? 'bold' : 'normal');
      doc.setFontSize(style.bold ? boldFontSize : bodyFontSize);
      doc.setTextColor(...cell.color);
      doc.text(clampPdfText(doc, cell.text, col.width - 3.6), tx, y + rowH * 0.69, {
        align: col.align,
      });
      x += col.width;
    });
    y += rowH;
  };

  drawDeltaHeader();

  if (report.deltaRows.length === 0) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...SLATE_BORDER);
    doc.rect(margin, y, usableW, baseRowH + 0.8, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(bodyFontSize);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(
      'Nessun marchio o categoria Usato con Delta Spese diverso da zero nel periodo selezionato.',
      margin + usableW / 2,
      y + (baseRowH + 0.8) * 0.68,
      { align: 'center' }
    );
    y += baseRowH + 0.8;
  } else {
    if (report.vnDeltaRows.length > 0) {
      report.vnDeltaRows.forEach((row, idx) => {
        drawDeltaRowPdf(row.brand, row.deltaPrevYear, row.deltaCurrentYear, row.deltaDiff, {
          bg: idx % 2 === 1 ? SLATE_LIGHT : [255, 255, 255],
        });
      });
      drawDeltaRowPdf(
        `SOTTOTOTALE REPARTO VN / VD (${report.vnDeltaRows.length} brand)`,
        report.vnDeltaSubtotal.deltaPrevYear,
        report.vnDeltaSubtotal.deltaCurrentYear,
        report.vnDeltaSubtotal.deltaDiff,
        { bg: SUB_VN_BG, border: NAVY, bold: true, labelColor: NAVY, rowH: subRowH }
      );
    }

    if (report.usedDeltaRows.length > 0) {
      report.usedDeltaRows.forEach((row, idx) => {
        drawDeltaRowPdf(row.brand, row.deltaPrevYear, row.deltaCurrentYear, row.deltaDiff, {
          bg: idx % 2 === 1 ? SLATE_LIGHT : [255, 255, 255],
          labelColor: AMBER,
        });
      });
      drawDeltaRowPdf(
        'SOTTOTOTALE USATO (IMPERDIBILI, STOCK LOCATOR, USATO)',
        report.usedDeltaSubtotal.deltaPrevYear,
        report.usedDeltaSubtotal.deltaCurrentYear,
        report.usedDeltaSubtotal.deltaDiff,
        { bg: SUB_USED_BG, border: AMBER, bold: true, labelColor: AMBER, rowH: subRowH }
      );
    }
  }

  drawDeltaRowPdf(
    'TOTALE GENERALE PALMUCCI S.P.A. (VN/VD + USATO)',
    report.deltaTotals.deltaPrevYear,
    report.deltaTotals.deltaCurrentYear,
    report.deltaTotals.deltaDiff,
    { bg: SLATE_HEAD, border: NAVY, bold: true, labelColor: NAVY, rowH: totRowH }
  );
  y += secGap;

  // ==========================================================================
  // 2. VENDITE GIORNALIERE & PROGRESSIVO MESE (VN/VD + USATO + SOTTOTOTALI)
  // ==========================================================================
  ensureSpace(22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...NAVY);
  doc.text(
    safePdfText(
      `2. VENDITE GIORNALIERE E PROGRESSIVO MESE (VN/VD & USATO) - AL ${report.refDateIT}`
    ),
    margin,
    y
  );
  y += 2.0;

  // 14 columns = 281mm exact
  const sCols = [
    { label: 'BRAND / CATEGORIA', width: 49, align: 'left' as const },
    { label: 'TOT', width: 15, align: 'right' as const },
    { label: 'NUOVO', width: 14, align: 'right' as const },
    { label: 'KM0', width: 14, align: 'right' as const },
    { label: 'MED.', width: 14, align: 'right' as const },
    { label: 'TOT', width: 16, align: 'right' as const },
    { label: 'NUOVO', width: 14, align: 'right' as const },
    { label: 'KM0', width: 14, align: 'right' as const },
    { label: 'MED.', width: 14, align: 'right' as const },
    { label: `${monthShort.toUpperCase()} ${report.prevYear}`, width: 21, align: 'right' as const },
    { label: 'NR.', width: 16, align: 'right' as const },
    { label: '%', width: 18, align: 'right' as const },
    { label: `ANNO ${report.refYear}`, width: 31, align: 'right' as const },
    { label: `ANNO ${report.prevYear}`, width: 31, align: 'right' as const },
  ];

  const drawSalesHeader = () => {
    const groups = [
      { label: 'MARCHIO / USATO', width: 49, bg: NAVY },
      { label: `VENDITE DEL GIORNO (${report.refDateIT})`, width: 57, bg: SUB_HEAD_NAVY },
      { label: `PROGRESSIVO MESE AL ${report.refDateIT}`, width: 58, bg: NAVY },
      { label: 'ANNO PREC.', width: 21, bg: SUB_HEAD_NAVY },
      { label: `DIFF. VS ${report.prevYear}`, width: 34, bg: CRIMSON },
      {
        label: `CONSUNTIVO FINE MESE PREC. (${report.prevMonthLabelCurrentYear.replace(`/${report.refYear}`, '')})`,
        width: 62,
        bg: NAVY,
      },
    ];

    let gx = margin;
    const h1 = baseRowH < 4.5 ? 4.8 : 5.3;
    const h2 = baseRowH < 4.5 ? 4.6 : 5.0;
    groups.forEach((g) => {
      doc.setFillColor(...g.bg);
      doc.setDrawColor(255, 255, 255);
      doc.setLineWidth(0.18);
      doc.rect(gx, y, g.width, h1, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.9);
      doc.setTextColor(255, 255, 255);
      doc.text(safePdfText(g.label), gx + g.width / 2, y + h1 * 0.69, { align: 'center' });
      gx += g.width;
    });
    y += h1;

    let cx = margin;
    doc.setFillColor(...SLATE_HEAD);
    doc.setDrawColor(...SLATE_BORDER);
    doc.setLineWidth(0.18);
    doc.rect(margin, y, usableW, h2, 'FD');
    sCols.forEach((col, idx) => {
      if (idx > 0) {
        doc.setDrawColor(...SLATE_BORDER);
        doc.line(cx, y, cx, y + h2);
      }
      const tx = col.align === 'right' ? cx + col.width - 1.4 : cx + 1.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.0);
      doc.setTextColor(...NAVY);
      doc.text(safePdfText(col.label), tx, y + h2 * 0.69, { align: col.align });
      cx += col.width;
    });
    y += h2;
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
    const rowH = opts.rowH || baseRowH;
    if (y + rowH > bottomLimit) {
      doc.addPage();
      y = 11;
      drawSalesHeader();
    }
    doc.setFillColor(...opts.bg);
    doc.setDrawColor(...(opts.border || SLATE_BORDER));
    doc.setLineWidth(opts.border ? 0.26 : 0.14);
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
        doc.setDrawColor(...SLATE_BORDER);
        doc.line(cx, y, cx, y + rowH);
      }
      const cell = cells[cIdx];
      const tx = col.align === 'right' ? cx + col.width - 1.4 : cx + 1.5;
      doc.setFont('helvetica', opts.bold || cell.bold ? 'bold' : 'normal');
      doc.setFontSize(opts.bold ? Math.min(6.9, boldFontSize) : Math.min(6.7, bodyFontSize));
      doc.setTextColor(...(cell.color || SLATE_TEXT));
      doc.text(clampPdfText(doc, cell.text, col.width - 2.4), tx, y + rowH * 0.69, {
        align: col.align,
      });
      cx += col.width;
    });
    y += rowH;
  };

  drawSalesHeader();

  if (report.salesRows.length === 0) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...SLATE_BORDER);
    doc.rect(margin, y, usableW, baseRowH + 0.8, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(bodyFontSize);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(
      'Nessun marchio VN/VD o categoria Usato con vendite o consuntivi registrati nel periodo.',
      margin + usableW / 2,
      y + (baseRowH + 0.8) * 0.68,
      { align: 'center' }
    );
    y += baseRowH + 0.8;
  } else {
    if (report.vnSalesRows.length > 0) {
      report.vnSalesRows.forEach((row, idx) => {
        drawSalesRowPdf(row.brand, row, {
          bg: idx % 2 === 1 ? SLATE_LIGHT : [255, 255, 255],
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
      report.usedSalesRows.forEach((row, idx) => {
        drawSalesRowPdf(row.brand, row, {
          isUsedRow: true,
          bg: idx % 2 === 1 ? SLATE_LIGHT : [255, 255, 255],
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
  ensureSpace(16);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...NAVY);
  doc.text(
    safePdfText(
      `3. DETTAGLIO VENDITE GIORNALIERO DEL ${report.refDateIT} (DIVISE PER BRAND, MODELLO E ALLESTIMENTO)`
    ),
    margin,
    y
  );
  y += 2.0;

  // 10 columns = 281mm exact
  const detCols = [
    { label: 'BRAND', width: 24, align: 'left' as const },
    { label: 'MODELLO', width: 32, align: 'left' as const },
    { label: 'ALLESTIMENTO', width: 39, align: 'left' as const },
    { label: 'TIPO', width: 20, align: 'left' as const },
    { label: 'STATO (DISP.)', width: 27, align: 'left' as const },
    { label: 'COMUNE RESID.', width: 30, align: 'left' as const },
    { label: 'DELTA', width: 25, align: 'right' as const },
    { label: 'PAGAMENTO', width: 20, align: 'left' as const },
    { label: 'VENDITORE', width: 30, align: 'left' as const },
    { label: 'PERMUTA (BRAND / MOD.)', width: 34, align: 'left' as const },
  ];

  const drawDetailHeader = () => {
    let x = margin;
    doc.setFillColor(...NAVY);
    doc.setDrawColor(...NAVY);
    doc.rect(margin, y, usableW, headH, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.1);
    doc.setTextColor(255, 255, 255);
    for (const col of detCols) {
      const tx = col.align === 'right' ? x + col.width - 1.4 : x + 1.4;
      doc.text(safePdfText(col.label), tx, y + headH * 0.68, { align: col.align });
      x += col.width;
    }
    y += headH;
  };

  drawDetailHeader();

  if (report.dailySaleDetails.length === 0) {
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...SLATE_BORDER);
    doc.rect(margin, y, usableW, baseRowH + 0.8, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(bodyFontSize);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(
      `Nessun contratto registrato in data ${report.refDateIT}.`,
      margin + usableW / 2,
      y + (baseRowH + 0.8) * 0.68,
      { align: 'center' }
    );
    y += baseRowH + 0.8;
  } else {
    report.dailySaleDetails.forEach((row, idx) => {
      const rowH = baseRowH;
      if (y + rowH > bottomLimit) {
        doc.addPage();
        y = 11;
        drawDetailHeader();
      }
      doc.setFillColor(
        ...(idx % 2 === 1 ? SLATE_LIGHT : ([255, 255, 255] as [number, number, number]))
      );
      doc.setDrawColor(...SLATE_BORDER);
      doc.setLineWidth(0.14);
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
          color: row.delta < 0 ? CRIMSON : EMERALD,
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
          doc.setDrawColor(...SLATE_BORDER);
          doc.line(x, y, x, y + rowH);
        }
        const cell = cells[cIdx];
        const tx = col.align === 'right' ? x + col.width - 1.4 : x + 1.4;
        doc.setFont('helvetica', cell.bold ? 'bold' : 'normal');
        doc.setFontSize(detailFontSize);
        doc.setTextColor(...(cell.color || SLATE_TEXT));
        doc.text(clampPdfText(doc, cell.text, col.width - 2.4), tx, y + rowH * 0.69, {
          align: col.align,
        });
        x += col.width;
      });
      y += rowH;
    });

    // Footer Total for Daily Details
    ensureSpace(totRowH);
    doc.setFillColor(...SLATE_HEAD);
    doc.setDrawColor(...NAVY);
    doc.setLineWidth(0.26);
    doc.rect(margin, y, usableW, totRowH, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(Math.min(6.9, boldFontSize));
    doc.setTextColor(...NAVY);
    doc.text(
      safePdfText(
        `TOTALE DETTAGLIO GIORNALIERO (${report.dailyDetailNetCount} vendite nette | ${report.dailySaleDetails.length} movimenti)`
      ),
      margin + 1.8,
      y + totRowH * 0.69
    );
    const deltaColEndX =
      margin + detCols.slice(0, 7).reduce((sum, c) => sum + c.width, 0) - 1.4;
    doc.setTextColor(...(report.dailyDetailTotalDelta < 0 ? CRIMSON : EMERALD));
    doc.text(safePdfText(fmtEuroPdf(report.dailyDetailTotalDelta)), deltaColEndX, y + totRowH * 0.69, {
      align: 'right',
    });
  }

  // Stamp compact page footers
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(...SLATE_BORDER);
    doc.setLineWidth(0.2);
    doc.line(margin, pageH - 7.5, pageW - margin, pageH - 7.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(
      safePdfText(
        `Dott. M. Palmucci S.p.A. - Report Giornaliero Venduto (VN/VD & Usato) | Rif. ${report.refDateIT}`
      ),
      margin,
      pageH - 4.2
    );
    doc.text(`Pagina ${p} di ${totalPages}`, pageW - margin, pageH - 4.2, { align: 'right' });
  }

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
      `Delta Prog. ${monthLabelPrev} (€)`,
      `Delta Prog. ${monthLabelCurr} al ${report.refDateIT} (€)`,
      'Scostamento vs Anno Prec. (€)',
    ],
    ...report.vnDeltaRows.map((r) => [r.brand, r.deltaPrevYear, r.deltaCurrentYear, r.deltaDiff]),
    [
      'SOTTOTOTALE REPARTO VN / VD',
      report.vnDeltaSubtotal.deltaPrevYear,
      report.vnDeltaSubtotal.deltaCurrentYear,
      report.vnDeltaSubtotal.deltaDiff,
    ],
    ...report.usedDeltaRows.map((r) => [r.brand, r.deltaPrevYear, r.deltaCurrentYear, r.deltaDiff]),
    [
      'SOTTOTOTALE USATO (IMPERDIBILI, STOCK LOCATOR, USATO)',
      report.usedDeltaSubtotal.deltaPrevYear,
      report.usedDeltaSubtotal.deltaCurrentYear,
      report.usedDeltaSubtotal.deltaDiff,
    ],
    [
      'TOTALE GENERALE PALMUCCI S.P.A.',
      report.deltaTotals.deltaPrevYear,
      report.deltaTotals.deltaCurrentYear,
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
      [`Delta Prog. ${monthLabelPrev} (€)`]: r.deltaPrevYear,
      [`Delta Prog. ${monthLabelCurr} (€)`]: r.deltaCurrentYear,
      'Scostamento (€)': r.deltaDiff,
    })),
    {
      Reparto: 'SOTTOTOTALE',
      'Brand / Categoria': 'SOTTOTOTALE REPARTO VN / VD',
      [`Delta Prog. ${monthLabelPrev} (€)`]: report.vnDeltaSubtotal.deltaPrevYear,
      [`Delta Prog. ${monthLabelCurr} (€)`]: report.vnDeltaSubtotal.deltaCurrentYear,
      'Scostamento (€)': report.vnDeltaSubtotal.deltaDiff,
    },
    ...report.usedDeltaRows.map((r) => ({
      Reparto: 'USATO',
      'Brand / Categoria': r.brand,
      [`Delta Prog. ${monthLabelPrev} (€)`]: r.deltaPrevYear,
      [`Delta Prog. ${monthLabelCurr} (€)`]: r.deltaCurrentYear,
      'Scostamento (€)': r.deltaDiff,
    })),
    {
      Reparto: 'SOTTOTOTALE',
      'Brand / Categoria': 'SOTTOTOTALE USATO (IMPERDIBILI, STOCK LOCATOR, USATO)',
      [`Delta Prog. ${monthLabelPrev} (€)`]: report.usedDeltaSubtotal.deltaPrevYear,
      [`Delta Prog. ${monthLabelCurr} (€)`]: report.usedDeltaSubtotal.deltaCurrentYear,
      'Scostamento (€)': report.usedDeltaSubtotal.deltaDiff,
    },
    {
      Reparto: 'TOTALE',
      'Brand / Categoria': 'TOTALE GENERALE PALMUCCI S.P.A.',
      [`Delta Prog. ${monthLabelPrev} (€)`]: report.deltaTotals.deltaPrevYear,
      [`Delta Prog. ${monthLabelCurr} (€)`]: report.deltaTotals.deltaCurrentYear,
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
