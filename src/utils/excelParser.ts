import * as XLSX from 'xlsx';
import { FORMULA_META, FORMULA_ORDER } from '../constants/packages';
import type { FormulaCode, ParsedSheetData, TableRowMap } from '../types';

const MAX_HEADERS = 30;
const MAX_ROWS = 1500;

export function detectFormulaFromSheetName(sheetName: string): FormulaCode | '' {
  const normalized = sheetName.trim().toUpperCase();
  if (
    normalized === 'L' ||
    normalized.includes('LINEARE') ||
    normalized.includes('CLASSICO') ||
    normalized.includes('STANDARD')
  ) {
    return 'L';
  }
  if (
    normalized === 'V' ||
    normalized.includes('VGF') ||
    normalized.includes('VALORE') ||
    normalized.includes('PIU') ||
    normalized.includes('PIÙ')
  ) {
    return 'V';
  }
  if (
    normalized === 'D' ||
    normalized.includes('FLEX') ||
    normalized.includes('STEP') ||
    normalized.includes('DOPPIO')
  ) {
    return 'D';
  }
  if (normalized === 'E' || normalized.includes('LEAS')) {
    return 'E';
  }
  return '';
}

function normalizeCellValue(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val).replace(/\r?\n/g, ' ').trim();
}

function sanitizeMatrix(matrix: unknown[][]): { headers: string[]; rows: TableRowMap[] } {
  const nonEmptyRows = matrix.filter(
    (row) => Array.isArray(row) && row.some((cell) => normalizeCellValue(cell) !== '')
  );

  if (nonEmptyRows.length === 0) {
    return { headers: [], rows: [] };
  }

  const rawHeaders = nonEmptyRows[0].map((cell) => normalizeCellValue(cell));
  let lastValidHeaderIdx = rawHeaders.length - 1;
  while (lastValidHeaderIdx >= 0 && rawHeaders[lastValidHeaderIdx] === '') {
    lastValidHeaderIdx--;
  }

  const headers = rawHeaders
    .slice(0, Math.min(lastValidHeaderIdx + 1, MAX_HEADERS))
    .map((h, idx) => h || `COLONNA ${idx + 1}`);

  if (headers.length === 0) {
    return { headers: [], rows: [] };
  }

  const rows: TableRowMap[] = [];
  for (let i = 1; i < nonEmptyRows.length && rows.length < MAX_ROWS; i++) {
    const rawRow = nonEmptyRows[i];
    const rowObj: TableRowMap = {};
    let hasAnyValue = false;
    for (let colIdx = 0; colIdx < headers.length; colIdx++) {
      const cellText = normalizeCellValue(rawRow[colIdx]);
      rowObj[String(colIdx)] = cellText;
      if (cellText !== '') hasAnyValue = true;
    }
    if (hasAnyValue) {
      rows.push(rowObj);
    }
  }

  return { headers, rows };
}

export async function parseExcelFile(file: File): Promise<ParsedSheetData[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', raw: false });

  const sheets: ParsedSheetData[] = [];
  const usedFormulas = new Set<FormulaCode>();

  workbook.SheetNames.forEach((sheetName, idx) => {
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) return;

    const matrix = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
      header: 1,
      defval: '',
      raw: false,
      blankrows: false,
    });

    const { headers, rows } = sanitizeMatrix(matrix);
    if (headers.length === 0) return;

    let detectedFormula = detectFormulaFromSheetName(sheetName);
    if (!detectedFormula && workbook.SheetNames.length === 4) {
      const positional = FORMULA_ORDER[idx];
      if (positional && !usedFormulas.has(positional)) {
        detectedFormula = positional;
      }
    }
    if (detectedFormula && usedFormulas.has(detectedFormula)) {
      detectedFormula = '';
    }
    if (detectedFormula) {
      usedFormulas.add(detectedFormula);
    }

    sheets.push({
      sheetName,
      headers,
      rows,
      detectedFormula,
    });
  });

  return sheets;
}

export function parsePastedTsv(rawText: string): { headers: string[]; rows: TableRowMap[] } {
  const lines = rawText
    .trim()
    .split(/\r?\n/)
    .map((line) => line.replace(/\r$/, ''))
    .filter((line) => line.trim() !== '');

  if (lines.length === 0) {
    return { headers: [], rows: [] };
  }

  const delimiter = lines[0].includes('\t') ? '\t' : ';';
  const matrix = lines.map((line) => line.split(delimiter));
  return sanitizeMatrix(matrix);
}

export function exportBrandToExcel(
  brandName: string,
  periodLabel: string,
  tables: Partial<Record<FormulaCode, { headers: string[]; rows: TableRowMap[] }>>
): void {
  const workbook = XLSX.utils.book_new();

  FORMULA_ORDER.forEach((code) => {
    const table = tables[code];
    const defaultHeaders =
      code === 'L'
        ? [
            'MODELLO',
            'RANGE',
            'TIPO',
            'DURATA',
            'FINANZIARIA',
            'TIPO 2',
            'FAMIGLIA PRODOTTO',
            'TARIFFA',
            'TASSO',
            'STRUTTURA',
            'SPESE ISTR.',
            'PACCHETTO SERVIZI MINIMO',
            'CODICE PUSH',
          ]
        : [
            'MODELLO',
            'RANGE',
            'TIPO',
            'DURATA',
            'FINANZIARIA',
            'STRUTTURA',
            'FAMIGLIA PRODOTTO',
            'PRODOTTO',
            'TARIFFA',
            'CANALE',
            'DURATA 1° PERIODO',
            'TASSO 1°PERIODO',
            'PACCHETTO SERVIZI MINIMI',
            'CODICE PUSH',
          ];

    const headers = table && table.headers.length > 0 ? table.headers : defaultHeaders;
    const rows = table ? table.rows : [];

    const aoa: string[][] = [
      headers,
      ...rows.map((row) => headers.map((_, idx) => row[String(idx)] ?? '')),
    ];

    const worksheet = XLSX.utils.aoa_to_sheet(aoa);
    worksheet['!cols'] = headers.map((h) => ({ wch: Math.max(h.length + 4, 16) }));
    XLSX.utils.book_append_sheet(workbook, worksheet, FORMULA_META[code].sheetExportName);
  });

  const safeBrand = brandName.replace(/[^a-zA-Z0-9]+/g, '_').toUpperCase();
  const safePeriod = periodLabel.replace(/[^a-zA-Z0-9]+/g, '_').toUpperCase();
  XLSX.writeFile(workbook, `TABELLE_${safeBrand}_${safePeriod || 'LISTINO'}.xlsx`);
}
