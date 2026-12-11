import {
  deleteDoc,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import * as XLSX from 'xlsx';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  BackOfficeFiHistoricalMonthEntry,
  BackOfficeFiHistoricalVendutoDoc,
  BackOfficeSaleCompany,
  BackOfficeSaleDoc,
  FiVendutoSegmentKey,
  UserProfileDoc,
} from '../types';
import { BO_SALE_COMPANY_META, isFiManagerUser } from './backOfficeSalesService';

export const BO_FI_HISTORICAL_COLLECTION = 'backoffice_fi_historical_venduto';

export const FI_MONTH_CODES = [
  '01',
  '02',
  '03',
  '04',
  '05',
  '06',
  '07',
  '08',
  '09',
  '10',
  '11',
  '12',
] as const;

export const FI_MONTH_NAMES_IT: Record<string, string> = {
  '01': 'Gennaio',
  '02': 'Febbraio',
  '03': 'Marzo',
  '04': 'Aprile',
  '05': 'Maggio',
  '06': 'Giugno',
  '07': 'Luglio',
  '08': 'Agosto',
  '09': 'Settembre',
  '10': 'Ottobre',
  '11': 'Novembre',
  '12': 'Dicembre',
};

export const FI_MONTH_SHORT_IT: Record<string, string> = {
  '01': 'Gen',
  '02': 'Feb',
  '03': 'Mar',
  '04': 'Apr',
  '05': 'Mag',
  '06': 'Giu',
  '07': 'Lug',
  '08': 'Ago',
  '09': 'Set',
  '10': 'Ott',
  '11': 'Nov',
  '12': 'Dic',
};

export interface FiVendutoSegmentMeta {
  key: FiVendutoSegmentKey;
  label: string;
  shortLabel: string;
  praticheField: keyof BackOfficeFiHistoricalMonthEntry;
  margineField: keyof BackOfficeFiHistoricalMonthEntry;
}

export const FI_VENDUTO_PRIMARY_SEGMENTS: FiVendutoSegmentMeta[] = [
  {
    key: 'NUOVO',
    label: 'Nuovo',
    shortLabel: 'Nuovo',
    praticheField: 'nuovoPratiche',
    margineField: 'nuovoMargine',
  },
  {
    key: 'KM0',
    label: 'Km Zero',
    shortLabel: 'Km Zero',
    praticheField: 'km0Pratiche',
    margineField: 'km0Margine',
  },
  {
    key: 'IMPERDIBILI',
    label: 'Imperdibili',
    shortLabel: 'Imperdibili',
    praticheField: 'imperdibiliPratiche',
    margineField: 'imperdibiliMargine',
  },
  {
    key: 'STOCK_LOCATOR',
    label: 'Stock Locator',
    shortLabel: 'Stock Locator',
    praticheField: 'stockLocatorPratiche',
    margineField: 'stockLocatorMargine',
  },
  {
    key: 'USATO',
    label: 'Usato',
    shortLabel: 'Usato',
    praticheField: 'usatoPratiche',
    margineField: 'usatoMargine',
  },
];

export const FI_VENDUTO_ALL_SEGMENTS: FiVendutoSegmentMeta[] = [
  ...FI_VENDUTO_PRIMARY_SEGMENTS,
  {
    key: 'NOLEGGIO_LT',
    label: 'Noleggio LT',
    shortLabel: 'Nol. LT',
    praticheField: 'noleggioLtPratiche',
    margineField: 'noleggioLtMargine',
  },
];

export function getFiPrimarySegmentsForCompany(
  company?: BackOfficeSaleCompany
): FiVendutoSegmentMeta[] {
  if (company === 'NUOVA 4M SRL') {
    return FI_VENDUTO_PRIMARY_SEGMENTS.filter(
      (s) => s.key !== 'IMPERDIBILI' && s.key !== 'STOCK_LOCATOR'
    );
  }
  return FI_VENDUTO_PRIMARY_SEGMENTS;
}

export function getFiAllSegmentsForCompany(
  company?: BackOfficeSaleCompany
): FiVendutoSegmentMeta[] {
  if (company === 'NUOVA 4M SRL') {
    return FI_VENDUTO_ALL_SEGMENTS.filter(
      (s) => s.key !== 'IMPERDIBILI' && s.key !== 'STOCK_LOCATOR'
    );
  }
  return FI_VENDUTO_ALL_SEGMENTS;
}

export function classifyFiSaleSegment(sale: BackOfficeSaleDoc): FiVendutoSegmentKey {
  if (sale.canaleVendita === 'NUOVO') return 'NUOVO';
  if (sale.canaleVendita === 'KM0') return 'KM0';
  if (sale.canaleVendita === 'NOLEGGIO_LT') return 'NOLEGGIO_LT';
  if (sale.company === 'NUOVA 4M SRL') return 'USATO';
  if (sale.tipoUsato === 'IMPERDIBILI') return 'IMPERDIBILI';
  if (sale.tipoUsato === 'STOCK_LOCATOR') return 'STOCK_LOCATOR';
  return 'USATO';
}

function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

function clampPratiche(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.min(100000, Math.round(n));
}

function clampMargine(value: unknown): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return roundCurrency(Math.max(-10000000, Math.min(100000000, n)));
}

export function buildFiHistoricalDocId(company: BackOfficeSaleCompany, year: number): string {
  const slug = company === 'NUOVA 4M SRL' ? 'nuova_4m_srl' : 'palmucci_spa';
  const safeYear = Math.max(2015, Math.min(2100, Math.floor(Number(year) || new Date().getFullYear() - 1)));
  return `${slug}_${safeYear}`;
}

export function createEmptyFiHistoricalMonths(): BackOfficeFiHistoricalMonthEntry[] {
  return FI_MONTH_CODES.map((month) => ({
    month,
    nuovoPratiche: 0,
    nuovoMargine: 0,
    km0Pratiche: 0,
    km0Margine: 0,
    imperdibiliPratiche: 0,
    imperdibiliMargine: 0,
    stockLocatorPratiche: 0,
    stockLocatorMargine: 0,
    usatoPratiche: 0,
    usatoMargine: 0,
    noleggioLtPratiche: 0,
    noleggioLtMargine: 0,
  }));
}

export function normalizeFiHistoricalMonths(
  raw?: Partial<BackOfficeFiHistoricalMonthEntry>[] | null
): BackOfficeFiHistoricalMonthEntry[] {
  const byMonth = new Map<string, Partial<BackOfficeFiHistoricalMonthEntry>>();
  for (const item of raw || []) {
    const code = String(item?.month || '').padStart(2, '0');
    if (FI_MONTH_CODES.includes(code as (typeof FI_MONTH_CODES)[number])) {
      byMonth.set(code, item);
    }
  }

  return FI_MONTH_CODES.map((month) => {
    const src = byMonth.get(month) || {};
    return {
      month,
      nuovoPratiche: clampPratiche(src.nuovoPratiche),
      nuovoMargine: clampMargine(src.nuovoMargine),
      km0Pratiche: clampPratiche(src.km0Pratiche),
      km0Margine: clampMargine(src.km0Margine),
      imperdibiliPratiche: clampPratiche(src.imperdibiliPratiche),
      imperdibiliMargine: clampMargine(src.imperdibiliMargine),
      stockLocatorPratiche: clampPratiche(src.stockLocatorPratiche),
      stockLocatorMargine: clampMargine(src.stockLocatorMargine),
      usatoPratiche: clampPratiche(src.usatoPratiche),
      usatoMargine: clampMargine(src.usatoMargine),
      noleggioLtPratiche: clampPratiche(src.noleggioLtPratiche),
      noleggioLtMargine: clampMargine(src.noleggioLtMargine),
    };
  });
}

export function subscribeBackOfficeFiHistoricalYear(
  company: BackOfficeSaleCompany,
  year: number,
  onData: (docData: BackOfficeFiHistoricalVendutoDoc | null) => void,
  onError?: (err: Error) => void
): () => void {
  if (!auth.currentUser?.uid) {
    onData(null);
    return () => {};
  }
  const docId = buildFiHistoricalDocId(company, year);
  const path = `${BO_FI_HISTORICAL_COLLECTION}/${docId}`;
  const ref = doc(db, BO_FI_HISTORICAL_COLLECTION, docId);

  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data() as Partial<BackOfficeFiHistoricalVendutoDoc>;
      onData({
        id: snap.id,
        company: data.company === 'NUOVA 4M SRL' ? 'NUOVA 4M SRL' : 'PALMUCCI SPA',
        year: Number(data.year) || year,
        sourceMode: data.sourceMode === 'EXCEL' ? 'EXCEL' : 'MANUAL',
        sourceFileName: String(data.sourceFileName || ''),
        note: String(data.note || ''),
        months: normalizeFiHistoricalMonths(data.months),
        updatedByUid: String(data.updatedByUid || ''),
        updatedByName: String(data.updatedByName || ''),
        updatedAt: data.updatedAt,
      });
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.GET, path);
      } catch (wrapped) {
        if (onError) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    }
  );
}

export async function saveBackOfficeFiHistoricalYear(params: {
  company: BackOfficeSaleCompany;
  year: number;
  sourceMode: 'MANUAL' | 'EXCEL';
  sourceFileName: string;
  note: string;
  months: BackOfficeFiHistoricalMonthEntry[];
  userProfile: UserProfileDoc;
}): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !isFiManagerUser(params.userProfile)) {
    throw new Error('Solo F&I Manager / Admin può salvare i dati storici dell’anno precedente.');
  }

  const safeYear = Math.max(2015, Math.min(2100, Math.floor(Number(params.year))));
  const docId = buildFiHistoricalDocId(params.company, safeYear);
  const path = `${BO_FI_HISTORICAL_COLLECTION}/${docId}`;
  const ref = doc(db, BO_FI_HISTORICAL_COLLECTION, docId);

  const payload = {
    id: docId,
    company: params.company,
    year: safeYear,
    sourceMode: params.sourceMode === 'EXCEL' ? 'EXCEL' : 'MANUAL',
    sourceFileName: (params.sourceFileName || '').trim().slice(0, 160),
    note: (params.note || '').trim().slice(0, 500),
    months: normalizeFiHistoricalMonths(params.months),
    updatedByUid: uid,
    updatedByName: (
      params.userProfile.displayName ||
      params.userProfile.email ||
      'F&I Manager'
    )
      .trim()
      .slice(0, 120),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(ref, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteBackOfficeFiHistoricalYear(
  company: BackOfficeSaleCompany,
  year: number,
  userProfile: UserProfileDoc
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid || !isFiManagerUser(userProfile)) {
    throw new Error('Solo F&I Manager / Admin può rimuovere i dati storici salvati.');
  }
  const docId = buildFiHistoricalDocId(company, year);
  const path = `${BO_FI_HISTORICAL_COLLECTION}/${docId}`;
  try {
    await deleteDoc(doc(db, BO_FI_HISTORICAL_COLLECTION, docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ============================================================================
// Excel Template Export & Smart Excel Importer
// ============================================================================

export function downloadFiHistoricalExcelTemplate(
  company: BackOfficeSaleCompany,
  year: number
): void {
  const wb = XLSX.utils.book_new();
  const isNuova4m = company === 'NUOVA 4M SRL';
  const rows = FI_MONTH_CODES.map((code) =>
    isNuova4m
      ? {
          Mese: `${code} - ${FI_MONTH_NAMES_IT[code]}`,
          'Nuovo Pratiche': 0,
          'Nuovo Margine Netto (€)': 0,
          'Km Zero Pratiche': 0,
          'Km Zero Margine Netto (€)': 0,
          'Usato Pratiche': 0,
          'Usato Margine Netto (€)': 0,
          'Noleggio LT Pratiche': 0,
          'Noleggio LT Margine Netto (€)': 0,
        }
      : {
          Mese: `${code} - ${FI_MONTH_NAMES_IT[code]}`,
          'Nuovo Pratiche': 0,
          'Nuovo Margine Netto (€)': 0,
          'Km Zero Pratiche': 0,
          'Km Zero Margine Netto (€)': 0,
          'Imperdibili Pratiche': 0,
          'Imperdibili Margine Netto (€)': 0,
          'Stock Locator Pratiche': 0,
          'Stock Locator Margine Netto (€)': 0,
          'Usato Pratiche': 0,
          'Usato Margine Netto (€)': 0,
          'Noleggio LT Pratiche': 0,
          'Noleggio LT Margine Netto (€)': 0,
        }
  );

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = isNuova4m
    ? [
        { wch: 18 },
        { wch: 15 },
        { wch: 24 },
        { wch: 16 },
        { wch: 24 },
        { wch: 15 },
        { wch: 24 },
        { wch: 19 },
        { wch: 26 },
      ]
    : [
        { wch: 18 },
        { wch: 15 },
        { wch: 24 },
        { wch: 16 },
        { wch: 24 },
        { wch: 19 },
        { wch: 26 },
        { wch: 21 },
        { wch: 28 },
        { wch: 15 },
        { wch: 24 },
        { wch: 19 },
        { wch: 26 },
      ];

  XLSX.utils.book_append_sheet(wb, ws, `Storico_${year}`);
  const compSlug = BO_SALE_COMPANY_META[company].shortLabel
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  XLSX.writeFile(wb, `Modello_Storico_FI_Venduto_${compSlug}_${year}.xlsx`);
}

function parseLocaleNumber(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : 0;
  }
  const str = String(raw ?? '')
    .trim()
    .replace(/[€$£%\s]/g, '');
  if (!str) return 0;

  // Italian format: 1.234,56 -> 1234.56
  if (str.includes(',') && str.includes('.')) {
    const lastComma = str.lastIndexOf(',');
    const lastDot = str.lastIndexOf('.');
    if (lastComma > lastDot) {
      const normalized = str.replace(/\./g, '').replace(',', '.');
      const n = Number(normalized);
      return Number.isFinite(n) ? n : 0;
    }
    const normalized = str.replace(/,/g, '');
    const n = Number(normalized);
    return Number.isFinite(n) ? n : 0;
  }

  if (str.includes(',')) {
    const normalized = str.replace(',', '.');
    const n = Number(normalized);
    return Number.isFinite(n) ? n : 0;
  }

  const n = Number(str);
  return Number.isFinite(n) ? n : 0;
}

function parseMonthCodeFromCell(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const intVal = Math.round(raw);
    if (intVal >= 1 && intVal <= 12) return String(intVal).padStart(2, '0');
    return null;
  }

  const txt = String(raw).trim().toLowerCase();
  if (!txt || txt.includes('totale') || txt.includes('media')) return null;

  // Patterns like '2025-03', '03/2025', '03 - Marzo', '03'
  const isoMatch = txt.match(/\b(?:19|20)\d{2}[-/](0?[1-9]|1[0-2])\b/);
  if (isoMatch) return isoMatch[1].padStart(2, '0');

  const slashMatch = txt.match(/\b(0?[1-9]|1[0-2])[-/](?:19|20)\d{2}\b/);
  if (slashMatch) return slashMatch[1].padStart(2, '0');

  const leadingNum = txt.match(/^(0?[1-9]|1[0-2])(?:\s*[-./:]|\s|$)/);
  if (leadingNum) return leadingNum[1].padStart(2, '0');

  const monthPatterns: [RegExp, string][] = [
    [/\bgen(?:naio)?\b|\bjan(?:uary)?\b/, '01'],
    [/\bfeb(?:braio|ruary)?\b/, '02'],
    [/\bmar(?:zo|ch)?\b/, '03'],
    [/\bapr(?:ile|il)?\b/, '04'],
    [/\bmag(?:gio)?\b|\bmay\b/, '05'],
    [/\bgiu(?:gno)?\b|\bjun(?:e)?\b/, '06'],
    [/\blug(?:lio)?\b|\bjul(?:y)?\b/, '07'],
    [/\bago(?:sto)?\b|\baug(?:ust)?\b/, '08'],
    [/\bset(?:tembre)?\b|\bsep(?:tember)?\b/, '09'],
    [/\bott(?:obre)?\b|\boct(?:ober)?\b/, '10'],
    [/\bnov(?:embre|ember)?\b/, '11'],
    [/\bdic(?:embre)?\b|\bdec(?:ember)?\b/, '12'],
  ];

  for (const [re, code] of monthPatterns) {
    if (re.test(txt)) return code;
  }
  return null;
}

function normalizeHeaderKey(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9€]+/g, ' ')
    .trim();
}

function detectSegmentFromHeader(normHeader: string): FiVendutoSegmentKey | null {
  if (normHeader.includes('imperdibil')) return 'IMPERDIBILI';
  if (normHeader.includes('stock') && normHeader.includes('locator')) return 'STOCK_LOCATOR';
  if (normHeader.includes('stocklocator') || normHeader.includes('locator')) return 'STOCK_LOCATOR';
  if (normHeader.includes('km 0') || normHeader.includes('km0') || normHeader.includes('km zero') || normHeader.includes('kmzero')) {
    return 'KM0';
  }
  if (normHeader.includes('noleggio') || normHeader.includes('nlt')) return 'NOLEGGIO_LT';
  if (normHeader.includes('nuov')) return 'NUOVO';
  if (normHeader.includes('usat')) return 'USATO';
  return null;
}

function detectMetricFromHeader(
  normHeader: string,
  fallbackMode: 'MARGINE' | 'PRATICHE'
): 'PRATICHE' | 'MARGINE' {
  if (
    normHeader.includes('pratic') ||
    normHeader.includes('contratt') ||
    normHeader.includes('nr') ||
    normHeader.includes('num') ||
    normHeader.includes('qta') ||
    normHeader.includes('pezzi') ||
    normHeader.includes('unita') ||
    normHeader.includes('count')
  ) {
    return 'PRATICHE';
  }
  if (
    normHeader.includes('margin') ||
    normHeader.includes('€') ||
    normHeader.includes('euro') ||
    normHeader.includes('eur') ||
    normHeader.includes('import') ||
    normHeader.includes('netto') ||
    normHeader.includes('remun') ||
    normHeader.includes('valore')
  ) {
    return 'MARGINE';
  }
  return fallbackMode;
}

export interface FiHistoricalExcelParseResult {
  months: BackOfficeFiHistoricalMonthEntry[];
  matchedMonthsCount: number;
  detectedColumns: string[];
  warnings: string[];
}

export async function parseFiHistoricalExcelFile(
  file: File,
  singleColumnValueMode: 'MARGINE' | 'PRATICHE' = 'MARGINE'
): Promise<FiHistoricalExcelParseResult> {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('Il file Excel non contiene alcun foglio di lavoro.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (rawMatrix.length < 2) {
    throw new Error('Il foglio Excel non contiene abbastanza righe (intestazione + mesi).');
  }

  // Locate header row (first row containing at least 2 recognizable segment headers or "mese")
  let headerRowIdx = 0;
  let bestScore = -1;
  for (let r = 0; r < Math.min(8, rawMatrix.length); r++) {
    const row = rawMatrix[r] || [];
    let score = 0;
    for (const cell of row) {
      const norm = normalizeHeaderKey(String(cell ?? ''));
      if (norm === 'mese' || norm.includes('mese') || norm === 'month') score += 2;
      if (detectSegmentFromHeader(norm)) score += 2;
    }
    if (score > bestScore) {
      bestScore = score;
      headerRowIdx = r;
    }
  }

  const headerRow = (rawMatrix[headerRowIdx] || []).map((c) => String(c ?? '').trim());
  let monthColIdx = -1;
  const columnTargets: {
    colIdx: number;
    headerLabel: string;
    field: keyof BackOfficeFiHistoricalMonthEntry;
  }[] = [];

  for (let c = 0; c < headerRow.length; c++) {
    const rawHeader = headerRow[c];
    const norm = normalizeHeaderKey(rawHeader);
    if (!norm) continue;
    if (monthColIdx === -1 && (norm === 'mese' || norm.includes('mese') || norm === 'month' || norm.includes('periodo'))) {
      monthColIdx = c;
      continue;
    }
    const segKey = detectSegmentFromHeader(norm);
    if (!segKey) continue;
    const segMeta = FI_VENDUTO_ALL_SEGMENTS.find((s) => s.key === segKey);
    if (!segMeta) continue;
    const metric = detectMetricFromHeader(norm, singleColumnValueMode);
    columnTargets.push({
      colIdx: c,
      headerLabel: `${rawHeader} → ${segMeta.label} (${metric === 'MARGINE' ? 'Margine €' : 'Pratiche'})`,
      field: metric === 'MARGINE' ? segMeta.margineField : segMeta.praticheField,
    });
  }

  if (monthColIdx === -1) {
    monthColIdx = 0;
  }

  if (columnTargets.length === 0) {
    throw new Error(
      'Nessuna colonna riconosciuta (Nuovo, Km Zero, Imperdibili, Stock Locator, Usato). Scarica il Modello Excel per vedere la struttura corretta.'
    );
  }

  const months = createEmptyFiHistoricalMonths();
  const byMonth = new Map<string, BackOfficeFiHistoricalMonthEntry>();
  for (const m of months) byMonth.set(m.month, m);

  const matchedMonths = new Set<string>();
  const warnings: string[] = [];

  for (let r = headerRowIdx + 1; r < rawMatrix.length; r++) {
    const row = rawMatrix[r] || [];
    const monthCode = parseMonthCodeFromCell(row[monthColIdx]);
    if (!monthCode) continue;
    const target = byMonth.get(monthCode);
    if (!target) continue;
    matchedMonths.add(monthCode);

    for (const col of columnTargets) {
      const val = parseLocaleNumber(row[col.colIdx]);
      const isPraticheField = String(col.field).endsWith('Pratiche');
      (target as unknown as Record<string, number | string>)[col.field] = isPraticheField
        ? clampPratiche(val)
        : clampMargine(val);
    }
  }

  if (matchedMonths.size === 0) {
    throw new Error(
      'Nessun mese riconosciuto nella prima colonna. Usa i nomi dei mesi (Gennaio..Dicembre) oppure i codici 01..12.'
    );
  }

  if (matchedMonths.size < 12) {
    warnings.push(
      `Rilevati ${matchedMonths.size} mesi su 12 nel file; i mesi mancanti restano a 0 e possono essere compilati a mano.`
    );
  }

  return {
    months: normalizeFiHistoricalMonths(months),
    matchedMonthsCount: matchedMonths.size,
    detectedColumns: columnTargets.map((c) => c.headerLabel),
    warnings,
  };
}
