import type { UsedAgeTier } from '../types';

export interface UsedVehicleAgeClassification {
  tier: UsedAgeTier;
  years: number;
  months: number;
  days: number;
  ageLabel: string;
  registrationDateFormatted: string;
  referenceDateFormatted: string;
  ruleExplanation: string;
  isFutureDate: boolean;
}

function formatItalianDate(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

export function formatItalianPlate(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9\s-]/g, '')
    .slice(0, 12);
}

/**
 * Classifies a used vehicle into EVOLUTION, SMART, or VINTAGE based on exact calendar anniversaries
 * between the registration date (YYYY-MM-DD) and today's insertion date:
 *  - EVOLUTION: age <= 4 years (exact 4-year anniversary inclusive)
 *  - SMART:     4 years < age <= 5 years (exact 5-year anniversary inclusive)
 *  - VINTAGE:   age > 5 years
 */
export function classifyUsedVehicleAge(
  registrationDateStr: string,
  referenceDate: Date = new Date()
): UsedVehicleAgeClassification | null {
  if (!registrationDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(registrationDateStr)) {
    return null;
  }

  const [yStr, mStr, dStr] = registrationDateStr.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!y || !m || !d || y < 1950 || y > 2100) return null;

  const reg = new Date(y, m - 1, d);
  if (reg.getFullYear() !== y || reg.getMonth() !== m - 1 || reg.getDate() !== d) {
    return null;
  }

  const ref = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  const isFutureDate = reg.getTime() > ref.getTime();

  // Compute exact calendar years, months, days
  let years = ref.getFullYear() - reg.getFullYear();
  let months = ref.getMonth() - reg.getMonth();
  let days = ref.getDate() - reg.getDate();

  if (days < 0) {
    const prevMonthLastDay = new Date(ref.getFullYear(), ref.getMonth(), 0).getDate();
    days += prevMonthLastDay;
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }

  if (isFutureDate) {
    years = 0;
    months = 0;
    days = 0;
  }

  const plus4 = new Date(y + 4, m - 1, d);
  const plus5 = new Date(y + 5, m - 1, d);

  let tier: UsedAgeTier;
  let ruleExplanation: string;

  if (ref.getTime() <= plus4.getTime()) {
    tier = 'EVOLUTION';
    ruleExplanation = 'Anzianità massima 4 anni (≤ 4 anni)';
  } else if (ref.getTime() <= plus5.getTime()) {
    tier = 'SMART';
    ruleExplanation = 'Anzianità superiore a 4 anni fino a 5 anni inclusi (> 4 e ≤ 5 anni)';
  } else {
    tier = 'VINTAGE';
    ruleExplanation = 'Anzianità superiore a 5 anni (> 5 anni)';
  }

  const parts: string[] = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? 'anno' : 'anni'}`);
  if (months > 0) parts.push(`${months} ${months === 1 ? 'mese' : 'mesi'}`);
  if (parts.length === 0) {
    parts.push(`${days} ${days === 1 ? 'giorno' : 'giorni'}`);
  } else if (years === 0 && days > 0) {
    parts.push(`${days} ${days === 1 ? 'giorno' : 'giorni'}`);
  }

  return {
    tier,
    years,
    months,
    days,
    ageLabel: isFutureDate ? 'Immatricolazione futura / Nuova' : parts.join(' e '),
    registrationDateFormatted: formatItalianDate(reg),
    referenceDateFormatted: formatItalianDate(ref),
    ruleExplanation,
    isFutureDate,
  };
}
