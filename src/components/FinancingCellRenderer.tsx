import React from 'react';
import { resolveInsurancePackageDetails } from '../constants/packages';
import { FinanziariaLogo, type FinanziariaKey } from './BrandLogos';
import { InsurancePackageTooltip } from './InsurancePackageTooltip';

const PRESERVED_ACRONYMS = new Set([
  'TAN',
  'TAEG',
  'VGF',
  'IVA',
  'RCA',
  'GAP',
  'CPI',
  'CV',
  'KM',
  'KM0',
  'F&I',
  'DB',
  'S.P.A.',
  'SPA',
  'F.S.',
  'FS',
  'BNP',
  'EVOLUTION',
  'SMART',
  'VINTAGE',
  'PLATINUM',
  'GOLD',
  'SILVER',
  'BRONZE',
  'BASIC',
  'AVVERA',
  'INSIDEA',
  'FREE-VALUE',
  'FREE',
  'VALUE',
  'PROMO',
  'FIAT',
  'JEEP',
  'DFSK',
  'FAW',
  'BEV',
  'PHEV',
  'MHEV',
  'ICE',
  'GPL',
  'SUV',
  'LCV',
  'MY',
  'XL',
  'XXL',
  'XS',
  'GT',
  'RS',
  'S',
  'E',
  'V',
  'L',
  'D',
  'NO',
  'SI',
  'SÌ',
]);

const LOWERCASE_ITALIAN_CONNECTORS = new Set([
  'di',
  'del',
  'della',
  'dello',
  'dei',
  'degli',
  'delle',
  'da',
  'a',
  'al',
  'alla',
  'allo',
  'ai',
  'agli',
  'alle',
  'in',
  'con',
  'su',
  'per',
  'tra',
  'fra',
  'e',
  'ed',
  'o',
  'od',
]);

/**
 * Formats raw ALL-CAPS Excel headers or descriptive strings into crisp, executive Italian typography
 * while strictly preserving financial acronyms, numeric codes, and brand designations.
 */
export function formatExecutiveText(raw: string): string {
  const trimmed = raw.replace(/\s+/g, ' ').trim();
  if (!trimmed || trimmed === '-') return '—';

  // Detect if text is predominantly ALL CAPS (raw spreadsheet export)
  const letters = trimmed.replace(/[^a-zA-ZÀ-ÿ]/g, '');
  if (letters.length === 0) return trimmed;

  const upperCount = (trimmed.match(/[A-ZÀ-Ý]/g) || []).length;
  const isMostlyUpper = upperCount / letters.length > 0.72 && letters.length >= 4;

  if (!isMostlyUpper) {
    return trimmed;
  }

  return trimmed
    .split(' ')
    .map((token, idx) => {
      // Keep technical codes containing digits (e.g. 432A, T01, 500X, 2008) intact
      if (/\d/.test(token)) return token;

      const cleanCore = token.replace(/^[^a-zA-ZÀ-ÿ0-9.&/-]+|[^a-zA-ZÀ-ÿ0-9.&/-]+$/g, '');
      const upperCore = cleanCore.toUpperCase();

      if (PRESERVED_ACRONYMS.has(upperCore)) {
        return token.toUpperCase();
      }

      // Preserve compound hyphenated terms part-by-part
      if (token.includes('-')) {
        return token
          .split('-')
          .map((part, pIdx) => {
            const pUpper = part.toUpperCase();
            if (PRESERVED_ACRONYMS.has(pUpper) || /\d/.test(part)) return pUpper;
            if (!part) return '';
            const lower = part.toLowerCase();
            if (pIdx > 0 && LOWERCASE_ITALIAN_CONNECTORS.has(lower)) return lower;
            return lower.charAt(0).toUpperCase() + lower.slice(1);
          })
          .join('-');
      }

      const lower = token.toLowerCase();
      if (idx > 0 && LOWERCASE_ITALIAN_CONNECTORS.has(lower)) {
        return lower;
      }

      // Handle apostrophes like D'OCCASIONE or L'IMPORTO
      if (lower.includes("'")) {
        const [prefix, rest] = lower.split("'", 2);
        return `${idx === 0 ? prefix.charAt(0).toUpperCase() + prefix.slice(1) : prefix}'${
          rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : ''
        }`;
      }

      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(' ');
}

/**
 * Formats Excel column header labels into clean banking-grade header copy.
 */
export function formatColumnHeader(header: string): string {
  const cleaned = header.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  return formatExecutiveText(cleaned);
}

function detectFinanziariaKey(value: string): FinanziariaKey | null {
  const upper = value.toUpperCase();
  if (upper.includes('STELLANTIS') || upper.includes('FCA') || upper.includes('PSA')) {
    return 'stellantis';
  }
  if (upper.includes('DEUTSCHE') || upper.includes('DB ')) {
    return 'deutsche-bank';
  }
  if (upper.includes('AVVERA') || upper.includes('CREDEM')) {
    return 'avvera';
  }
  if (upper.includes('AGOS')) {
    return 'agos';
  }
  if (upper.includes('COMPASS')) {
    return 'compass';
  }
  if (upper.includes('FINDOMESTIC')) {
    return 'findomestic';
  }
  if (upper.includes('INSIDEA')) {
    return 'insidea';
  }
  return null;
}

export function isNumericColumn(header: string): boolean {
  const upper = header.toUpperCase();
  return (
    upper.includes('TASSO') ||
    upper.includes('TAN') ||
    upper.includes('TAEG') ||
    upper.includes('SPESE') ||
    upper.includes('ISTRUTTORIA') ||
    upper.includes('INCASSO') ||
    upper.includes('ANTICIPO') ||
    upper.includes('IMPORTO') ||
    upper.includes('RATA')
  );
}

export function getHeaderAlignmentClass(header: string): string {
  return isNumericColumn(header) ? 'text-right' : 'text-left';
}

interface FinancingCellContentProps {
  header: string;
  rawValue: string;
  colIdx: number;
  mode: 'new' | 'used';
  isRowSelected: boolean;
  finanziariaValue?: string;
}

/**
 * Renders an individual Excel financing cell with institutional automotive F&I typography:
 * - Financial institutions show crisp inline partner logo + formatted institution name
 * - Rates & fees use right-aligned tabular monospace figures
 * - Codes / Push identifiers use refined technical code styling
 * - Insurance packages highlight tier & seller reward subtly without garish pill clutter
 * - Long descriptive text wraps cleanly with refined readability
 */
export const FinancingCellContent: React.FC<FinancingCellContentProps> = ({
  header,
  rawValue,
  colIdx,
  mode,
  isRowSelected,
  finanziariaValue,
}) => {
  const val = (rawValue || '').trim();
  if (!val || val === '-') {
    return <span className="text-slate-400 font-normal">—</span>;
  }

  const upperHeader = header.toUpperCase();
  const upperVal = val.toUpperCase();

  // 1. Finanziaria / Banca / Istituto column — crisp compact partner logo (wordmark already shows institution name)
  if (
    upperHeader.includes('FINANZIARIA') ||
    upperHeader.includes('BANCA') ||
    upperHeader.includes('ISTITUTO')
  ) {
    const providerKey = detectFinanziariaKey(val);
    if (providerKey) {
      return (
        <div className="inline-flex items-center" title={formatExecutiveText(val)}>
          <FinanziariaLogo provider={providerKey} size="xs" />
        </div>
      );
    }
    return (
      <span
        className={`font-display text-[11.5px] tracking-[-0.01em] leading-tight block max-w-[115px] whitespace-normal ${
          isRowSelected ? 'font-bold text-[#0B1F42]' : 'font-semibold text-[#0B1F42]'
        }`}
      >
        {formatExecutiveText(val)}
      </span>
    );
  }

  // 2. Codice / Push / Campagna code column
  if (upperHeader.includes('CODICE') || upperHeader.includes('PUSH')) {
    return (
      <span
        className={`inline-block font-mono text-[11px] font-semibold tracking-tight px-1.5 py-0.5 rounded border whitespace-nowrap ${
          isRowSelected
            ? 'bg-white border-slate-400 text-[#0B1F42]'
            : 'bg-slate-100/90 border-slate-200/90 text-[#0B1F42]'
        }`}
      >
        {val}
      </span>
    );
  }

  // 3. Rates, Fees & Financial Figures (TAN, TAEG, Tasso, Spese, Importi)
  if (isNumericColumn(header)) {
    const isRate =
      upperHeader.includes('TASSO') ||
      upperHeader.includes('TAN') ||
      upperHeader.includes('TAEG') ||
      val.includes('%');
    return (
      <span
        className={`font-mono tabular-nums whitespace-nowrap block text-right ${
          isRate
            ? 'text-[12px] font-bold text-[#0B1F42] tracking-[-0.02em]'
            : 'text-[11.5px] font-semibold text-slate-800'
        }`}
      >
        {val}
      </span>
    );
  }

  // 4. Durata column
  if (
    upperHeader.includes('DURATA') ||
    (mode === 'new' && colIdx === 3) ||
    (mode === 'used' && colIdx === 2)
  ) {
    const formattedDuration = val.toLowerCase().includes('mesi') ? formatExecutiveText(val) : `${val} m.`;
    return (
      <span className="font-sans text-[11.5px] font-semibold text-slate-800 tabular-nums whitespace-nowrap">
        {formattedDuration}
      </span>
    );
  }

  // 5. Pacchetto / Servizi Assicurativi / Obbligatori / Minimi
  if (
    upperHeader.includes('SERVIZI') ||
    upperHeader.includes('PACCHETTO') ||
    upperHeader.includes('OBBLIGATORI') ||
    upperHeader.includes('MINIMI') ||
    upperHeader.includes('MINIMO')
  ) {
    const hasPlatinum = upperVal.includes('PLATINUM');
    const hasGold = upperVal.includes('GOLD');
    const hasSilver = upperVal.includes('SILVER');

    const tierAccent = hasPlatinum
      ? 'text-[#0B1F42] font-bold'
      : hasGold
      ? 'text-[#92400E] font-bold'
      : hasSilver
      ? 'text-slate-700 font-semibold'
      : 'text-emerald-900 font-medium';

    const rewardText = hasPlatinum
      ? 'Premio € 150'
      : hasGold
      ? 'Premio € 100'
      : hasSilver
      ? 'Premio € 50'
      : null;

    const resolvedPkg = resolveInsurancePackageDetails(val, mode, finanziariaValue);
    const formattedLabel = formatExecutiveText(val);

    return (
      <div className="max-w-[165px] whitespace-normal leading-tight">
        <div className={`text-[11.5px] tracking-[-0.005em] ${tierAccent}`}>
          {resolvedPkg ? (
            <InsurancePackageTooltip pkg={resolvedPkg}>{formattedLabel}</InsurancePackageTooltip>
          ) : (
            formattedLabel
          )}
        </div>
        {rewardText && (
          <div className="text-[10px] font-semibold text-amber-800/90 tabular-nums leading-tight mt-0.5">
            {rewardText}
          </div>
        )}
      </div>
    );
  }

  // 6a. Tariffa — highlighted prominently so salespeople identify the exact tariff immediately
  if (upperHeader.includes('TARIFFA')) {
    return (
      <div className="max-w-[155px] whitespace-normal leading-tight">
        <span
          className={`inline-block font-display text-[11.5px] font-extrabold tracking-[-0.01em] px-2 py-0.5 rounded border transition-colors leading-tight ${
            isRowSelected
              ? 'bg-[#B00014] border-[#B00014] text-white shadow-xs'
              : 'bg-[#FEF2F2] border-[#B00014]/35 text-[#9B0012] shadow-[0_1px_1px_rgba(176,0,20,0.06)]'
          }`}
        >
          {formatExecutiveText(val)}
        </span>
      </div>
    );
  }

  // 6b. Famiglia / Prodotto
  if (upperHeader.includes('FAMIGLIA') || upperHeader.includes('PRODOTTO')) {
    const isBuyback = upperVal.includes('FREE-VALUE');
    return (
      <div className="max-w-[140px] whitespace-normal leading-tight">
        <span
          className={`font-display text-[11.5px] tracking-[-0.01em] ${
            isBuyback
              ? 'font-extrabold text-[#9B0012]'
              : isRowSelected
              ? 'font-bold text-[#0B1F42]'
              : 'font-semibold text-[#0B1F42]'
          }`}
        >
          {formatExecutiveText(val)}
        </span>
      </div>
    );
  }

  // 7. Primary vehicle / model / age tier columns
  if (
    (mode === 'new' && (colIdx === 0 || colIdx === 2)) ||
    (mode === 'used' && (colIdx === 1 || upperHeader.includes('ANZIANIT')))
  ) {
    return (
      <div className="max-w-[130px] whitespace-normal leading-tight font-display text-[11.5px] font-bold text-[#0B1F42] tracking-[-0.01em]">
        {formatExecutiveText(val)}
      </div>
    );
  }

  // 8. Fascia finanziata / range / generic structured columns
  if (upperHeader.includes('FASCIA') || upperHeader.includes('FINANZIAT') || val.includes('€')) {
    return (
      <div className="max-w-[125px] whitespace-normal leading-tight font-sans text-[11.5px] font-medium text-slate-800 tabular-nums">
        {formatExecutiveText(val)}
      </div>
    );
  }

  // 9. Default refined executive prose (allows tidy wrapping for notes/descriptions)
  return (
    <div className="max-w-[155px] whitespace-normal leading-tight text-[11.5px] font-medium text-slate-700">
      {formatExecutiveText(val)}
    </div>
  );
};
