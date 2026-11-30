/**
 * Deterministic Italian number and Euro currency formatting & parsing utilities.
 * Ensures consistent output like "€ 15.000,00" across all browsers and locales.
 */

export function formatItalianNumber(
  value: number | undefined | null,
  decimals = 2
): string {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return decimals > 0 ? `0,${'0'.repeat(decimals)}` : '0';
  }
  const fixed = Math.abs(num).toFixed(decimals);
  const [intPart, decPart] = fixed.split('.');
  const groupedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const sign = num < 0 ? '-' : '';
  return decimals > 0 ? `${sign}${groupedInt},${decPart}` : `${sign}${groupedInt}`;
}

export function formatEuro(value: number | undefined | null): string {
  return `€ ${formatItalianNumber(value, 2)}`;
}

export function formatKm(value: number | undefined | null): string {
  return `${formatItalianNumber(Math.round(Number(value) || 0), 0)} km`;
}

/**
 * Parses Italian-formatted currency strings such as:
 * "€ 15.000,00", "15.000,50", "15000", "15000,5", "15000.50"
 */
export function parseItalianCurrency(raw: string): number {
  const cleaned = raw.replace(/[€\s]/g, '').replace(/[^0-9.,]/g, '');
  if (!cleaned) return 0;

  let normalized = cleaned;
  if (cleaned.includes(',')) {
    // Italian decimal comma: strip thousand dots, convert last comma to dot
    const lastComma = cleaned.lastIndexOf(',');
    const intPart = cleaned.slice(0, lastComma).replace(/[.,]/g, '');
    const decPart = cleaned.slice(lastComma + 1).replace(/[^0-9]/g, '').slice(0, 2);
    normalized = decPart ? `${intPart}.${decPart}` : intPart;
  } else if (cleaned.includes('.')) {
    const dotCount = (cleaned.match(/\./g) || []).length;
    const lastDot = cleaned.lastIndexOf('.');
    const afterLastDot = cleaned.slice(lastDot + 1);
    // Treat as decimal separator only when single dot with 1-2 trailing digits (e.g. 15000.50)
    if (dotCount === 1 && afterLastDot.length > 0 && afterLastDot.length <= 2) {
      normalized = cleaned;
    } else {
      // Thousand separator dots (e.g. 15.000 or 1.250.000)
      normalized = cleaned.replace(/\./g, '');
    }
  }

  const parsed = Number.parseFloat(normalized);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.round(parsed * 100) / 100;
}

export function computeVgfKmTotali(
  kmAnnui: number | undefined | null,
  durataMesi: number | undefined | null,
  savedKmTotali?: number | null
): number {
  if (typeof savedKmTotali === 'number' && Number.isFinite(savedKmTotali) && savedKmTotali > 0) {
    return Math.round(savedKmTotali);
  }
  const annual = Number(kmAnnui) || 0;
  const months = Number(durataMesi) || 36;
  return Math.max(0, Math.round(annual * (months / 12)));
}
