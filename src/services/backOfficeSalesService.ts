import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import * as XLSX from 'xlsx';
import {
  isAnyBackOfficeRole,
  isGlobalCrossCompanyProfile,
  isNuova4mCertifierEmail,
  isNuova4mOnlyProfile,
  isNuova4mPrimaryCertifierEmail,
  isPalmucciOnlyProfile,
  isPalmucciTradeInCertifierEmail,
  isRespNuovoNuova4mRole,
  isRespNuovoPalmucciRole,
  isRespUsatoNuova4mRole,
  isRespUsatoPalmucciRole,
  isRiepilogoPalmucciCertifierEmail,
} from '../constants/packages';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { isBootstrappedAdminEmail } from './firestoreService';
import { assertBackOfficeMonthOpen } from './backOfficeMonthClosureService';
import { canonicalizeSellerName } from '../utils/sellerGrouping';
import type {
  BackOfficeAccessoryServiceItem,
  BackOfficeAccessoryServiceMode,
  BackOfficeCampaignCalcMode,
  BackOfficeCampaignManagementMode,
  BackOfficeCampaignPaymentItem,
  BackOfficeCampaignStatus,
  BackOfficeCampaignType,
  BackOfficeCatalogAccessoryServiceItem,
  BackOfficeCatalogFiTariffaItem,
  BackOfficeCatalogModelItem,
  BackOfficeContractMovementType,
  BackOfficeDailyReportBrandManualEntry,
  BackOfficeDailyReportMonthConfig,
  BackOfficeFiAnagraficaDraft,
  BackOfficeFiLiquidazioneDraft,
  BackOfficeFiManualLiquidazioneInput,
  BackOfficeFiRemunerazioneBase,
  BackOfficeFiServizioCode,
  BackOfficeFiServizioItem,
  BackOfficeFiStellantisMultiplierItem,
  BackOfficeFiStruttura,
  BackOfficeFiTipoFinanziamento,
  BackOfficeNuova4mSaleType,
  BackOfficeRipianamentoSummaryStatus,
  BackOfficeSaleCampaignItem,
  BackOfficeSaleChannel,
  BackOfficeSaleCompany,
  BackOfficeSaleDoc,
  BackOfficeSaleDraft,
  BackOfficeSalePaymentMethod,
  BackOfficeSalePracticeStatus,
  BackOfficeSalesCatalogDoc,
  BackOfficeSaleSocieta,
  BackOfficeTradeInDestination,
  BackOfficeUsedOwnerCompany,
  BackOfficeUsedType,
  BackOfficeVehicleAvailability,
  UserProfileDoc,
} from '../types';

const BO_SALES_COLLECTION = 'backoffice_sales';
const BO_SALES_COUNTERS_COLLECTION = 'backoffice_sales_counters';
const BO_SALES_CATALOGS_COLLECTION = 'backoffice_sales_catalogs';
export const MAX_CAMPAIGNS_PER_SALE = 12;
export const MAX_TRANCHES_PER_CAMPAIGN = 25;
export const MAX_ACCESSORY_SERVICES_PER_SALE = 20;

export interface BackOfficeDefaultAccessoryPreset {
  code: string;
  nome: string;
  descrizioneDefault: string;
  modalitaDefault: BackOfficeAccessoryServiceMode;
  consentiOmaggio: boolean;
  hasDescrizioneEditable: boolean;
  marginePercentualeDefault: number;
  margineFisso: boolean;
}

export const BO_DEFAULT_ACCESSORY_SERVICES: BackOfficeDefaultAccessoryPreset[] = [
  {
    code: 'ESTENSIONE_GARANZIA',
    nome: 'Estensione Garanzia',
    descrizioneDefault: '',
    modalitaDefault: 'VENDITA',
    consentiOmaggio: false,
    hasDescrizioneEditable: true,
    marginePercentualeDefault: 0,
    margineFisso: false,
  },
  {
    code: 'INSIDEA_FLEXY',
    nome: 'Insidea Flexy',
    descrizioneDefault: '',
    modalitaDefault: 'VENDITA',
    consentiOmaggio: true,
    hasDescrizioneEditable: false,
    marginePercentualeDefault: 45,
    margineFisso: true,
  },
  {
    code: 'INSIDEA_LUXURY',
    nome: 'Insidea Luxury',
    descrizioneDefault: '',
    modalitaDefault: 'VENDITA',
    consentiOmaggio: true,
    hasDescrizioneEditable: false,
    marginePercentualeDefault: 45,
    margineFisso: true,
  },
  {
    code: 'INSIDEA_SHIELD_PACK',
    nome: 'Insidea Shield Pack',
    descrizioneDefault: '',
    modalitaDefault: 'VENDITA',
    consentiOmaggio: true,
    hasDescrizioneEditable: false,
    marginePercentualeDefault: 45,
    margineFisso: true,
  },
  {
    code: 'INSIDEA_ONE_SHOT',
    nome: 'Insidea One Shot',
    descrizioneDefault: '',
    modalitaDefault: 'VENDITA',
    consentiOmaggio: true,
    hasDescrizioneEditable: false,
    marginePercentualeDefault: 45,
    margineFisso: true,
  },
];

export const BO_SALE_COMPANIES: BackOfficeSaleCompany[] = ['PALMUCCI SPA', 'NUOVA 4M SRL'];

export const BO_PALMUCCI_NEW_BRANDS: string[] = [
  'FIAT',
  'FIAT PROFESSIONAL',
  'JEEP',
  'ALFA ROMEO',
  'ABARTH',
  'LANCIA',
  'PEUGEOT',
  'PEUGEOT PROFESSIONAL',
  'LEAPMOTOR',
  'CITROEN',
  'OPEL',
  'MITSUBISHI',
  'DFSK',
  'FAWCAR',
];

export const BO_NUOVA_4M_OWN_BRANDS: string[] = ['VOLVO', 'MAZDA', 'DR', 'EVO'];

export const BO_SHARED_SPECIAL_BRANDS: string[] = ['STOCK NOLEGGIO'];

export function isPalmucciBrandForNuova4m(marca?: string | null): boolean {
  const norm = (marca || '').trim().toUpperCase();
  if (!norm) return false;
  return BO_PALMUCCI_NEW_BRANDS.includes(norm) || norm === 'CITROËN';
}

export const BO_SALE_COMPANY_META: Record<
  BackOfficeSaleCompany,
  {
    company: BackOfficeSaleCompany;
    societa: BackOfficeSaleSocieta;
    shortLabel: string;
    brands: string[];
    defaultSede: string;
  }
> = {
  'PALMUCCI SPA': {
    company: 'PALMUCCI SPA',
    societa: 'Dott. M. Palmucci S.p.A.',
    shortLabel: 'Palmucci S.p.A.',
    brands: [...BO_PALMUCCI_NEW_BRANDS, ...BO_SHARED_SPECIAL_BRANDS],
    defaultSede: 'Sede Centrale · Prato',
  },
  'NUOVA 4M SRL': {
    company: 'NUOVA 4M SRL',
    societa: 'Nuova 4M S.r.l.',
    shortLabel: 'Nuova 4M S.r.l.',
    brands: [...BO_NUOVA_4M_OWN_BRANDS, ...BO_PALMUCCI_NEW_BRANDS, ...BO_SHARED_SPECIAL_BRANDS],
    defaultSede: 'Sede Nuova 4M · Prato',
  },
};

export const BO_BRAND_CONTRACT_CODES: Record<string, string> = {
  // Palmucci S.p.A. — 14 marchi ufficiali
  FIAT: 'FI',
  'FIAT PROFESSIONAL': 'FP',
  JEEP: 'JE',
  'ALFA ROMEO': 'AR',
  ABARTH: 'AB',
  LANCIA: 'LA',
  PEUGEOT: 'PE',
  'PEUGEOT PROFESSIONAL': 'PP',
  LEAPMOTOR: 'LM',
  CITROEN: 'CI',
  'CITROËN': 'CI',
  OPEL: 'OP',
  MITSUBISHI: 'MI',
  DFSK: 'DF',
  FAWCAR: 'FA',
  // Nuova 4M S.r.l.
  VOLVO: 'VL',
  MAZDA: 'MZ',
  DR: 'DR',
  EVO: 'EV',
  // Stock / Noleggio condiviso
  'STOCK NOLEGGIO': 'SN',
  ALTRO: 'AL',
};

export const BO_USED_TYPE_ORDER: BackOfficeUsedType[] = [
  'IMPERDIBILI',
  'STOCK_LOCATOR',
  'USATO_IN_PERMUTA',
];

export const BO_USED_OWNER_COMPANIES: BackOfficeUsedOwnerCompany[] = [
  'DOTT.M.PALMUCCI SPA',
  'PALMUCCI SRL',
];

export const BO_USED_TYPE_META: Record<
  BackOfficeUsedType,
  { label: string; code: string }
> = {
  IMPERDIBILI: { label: 'Imperdibili', code: 'IM' },
  STOCK_LOCATOR: { label: 'Stock Locator', code: 'SL' },
  USATO_IN_PERMUTA: { label: 'Usato in Permuta', code: 'UP' },
};

export const BO_NUOVA_4M_SALE_TYPE_ORDER: BackOfficeNuova4mSaleType[] = [
  'VENDITA_DIRETTA',
  'DOTT_M_PALMUCCI_SPA',
];

export const BO_NUOVA_4M_SALE_TYPE_LABELS: Record<BackOfficeNuova4mSaleType, string> = {
  VENDITA_DIRETTA: 'Vendita Diretta',
  DOTT_M_PALMUCCI_SPA: 'Dott. M. Palmucci S.p.A.',
};

export const BO_VEHICLE_AVAILABILITY_ORDER: BackOfficeVehicleAvailability[] = [
  'STOCK',
  'DA_ORDINARE',
  'VETTURA_VIRTUALE',
  'VETTURA_ASSEGNATA',
];

export const BO_VEHICLE_AVAILABILITY_LABELS: Record<BackOfficeVehicleAvailability, string> = {
  STOCK: 'Vettura in Stock',
  DA_ORDINARE: 'Vettura da Ordinare',
  VETTURA_VIRTUALE: 'Vettura Virtuale',
  VETTURA_ASSEGNATA: 'Vettura Assegnata',
};

export const BO_TRADEIN_DESTINATION_LABELS: Record<BackOfficeTradeInDestination, string> = {
  VENDITA: 'Vendita',
  ROTTAMAZIONE: 'Rottamazione',
};

export const BO_GRADO_PARENTELA_OPTIONS: string[] = [
  'Coniuge',
  'Figlio / Figlia',
  'Genitore',
  'Fratello / Sorella',
  'Convivente',
  'Socio / Amministratore',
  'Società / Azienda collegata',
  'Altro',
];

export const BO_FI_TIPO_FINANZIAMENTO_OPTIONS: {
  value: Exclude<BackOfficeFiTipoFinanziamento, ''>;
  label: string;
}[] = [
  { value: 'CAMPAGNA', label: 'Campagna' },
  { value: 'STANDARD', label: 'Standard' },
];

export const BO_FI_STRUTTURA_OPTIONS: {
  value: Exclude<BackOfficeFiStruttura, ''>;
  label: string;
}[] = [
  { value: 'LINEARE', label: 'Lineare' },
  { value: 'DOPPIO_PERIODO', label: 'Doppio Periodo' },
  { value: 'FIDELIZZANTE', label: 'Fidelizzante' },
  { value: 'LEASING', label: 'Leasing' },
  { value: 'NOLEGGIO', label: 'Noleggio' },
];

export const BO_FI_STRUTTURA_LABELS: Record<Exclude<BackOfficeFiStruttura, ''>, string> = {
  LINEARE: 'Lineare',
  DOPPIO_PERIODO: 'Doppio Periodo',
  FIDELIZZANTE: 'Fidelizzante',
  LEASING: 'Leasing',
  NOLEGGIO: 'Noleggio',
};

export const BO_FI_PRODOTTI_BY_STRUTTURA: Record<
  Exclude<BackOfficeFiStruttura, ''>,
  string[]
> = {
  LINEARE: ['CLASSICO'],
  FIDELIZZANTE: [
    'JEEP EXCELLENCE',
    "FIATPIU'",
    "LANCIAPIU'",
    'LIBERAMENTE ALFA',
    'LEAPVALUE',
    'I-MOVE',
    'FREE-VALUE',
    'RATEALE FIDELIZZANTE',
    'SAFE&FREE',
    'DESTOCKING FIDELIZZANTE',
  ],
  DOPPIO_PERIODO: ['RATEALE-STEPS', 'MAXIRATA CLASSICA', 'EVOLUTO'],
  LEASING: ['LEASING PROMO', 'LEASING STANDARD', 'SAFE&FREE LEASING'],
  NOLEGGIO: [],
};

export const DEFAULT_FI_STELLANTIS_MULTIPLIERS: BackOfficeFiStellantisMultiplierItem[] = [
  { mesi: 24, moltiplicatore: 0.5 },
  { mesi: 36, moltiplicatore: 1.0 },
  { mesi: 48, moltiplicatore: 1.0 },
  { mesi: 60, moltiplicatore: 1.25 },
  { mesi: 72, moltiplicatore: 1.5 },
  { mesi: 84, moltiplicatore: 1.65 },
  { mesi: 96, moltiplicatore: 1.8 },
];

export const BO_FI_REMUNERAZIONE_BASE_LABELS: Record<BackOfficeFiRemunerazioneBase, string> = {
  AUTO: 'Automatico (Stellantis → Cap. Finanziato · Altre → Monte Interessi)',
  CAPITALE_FINANZIATO: 'Su Capitale Finanziato (regola Stellantis con moltiplicatore durata)',
  MONTE_INTERESSI: 'Su Monte Interessi (Altre Finanziarie)',
};

export function isStellantisFinanziaria(finanziaria: string): boolean {
  const norm = (finanziaria || '').trim().toLowerCase();
  if (!norm) return false;
  return (
    norm.includes('stellantis') ||
    norm.includes('fca bank') ||
    norm.includes('psa') ||
    norm === 'sfs'
  );
}

export function getEffectiveFiDurationMonths(input: {
  fiStruttura: BackOfficeFiStruttura;
  fiDurataMesi: number;
  fiDurataPrimoPeriodo: number;
  fiDurataSecondoPeriodo: number;
}): number {
  const clean = (n: number) => (Number.isFinite(n) && n > 0 ? Math.round(n) : 0);
  if (input.fiStruttura === 'DOPPIO_PERIODO') {
    const sum = clean(input.fiDurataPrimoPeriodo) + clean(input.fiDurataSecondoPeriodo);
    return sum > 0 ? sum : clean(input.fiDurataMesi);
  }
  if (input.fiStruttura === 'FIDELIZZANTE' || input.fiStruttura === 'LEASING') {
    return clean(input.fiDurataPrimoPeriodo) || clean(input.fiDurataMesi);
  }
  return clean(input.fiDurataMesi) || clean(input.fiDurataPrimoPeriodo);
}

export function getActiveStellantisMultipliers(
  custom?: BackOfficeFiStellantisMultiplierItem[]
): BackOfficeFiStellantisMultiplierItem[] {
  if (!Array.isArray(custom) || custom.length === 0) {
    return DEFAULT_FI_STELLANTIS_MULTIPLIERS;
  }
  const cleaned = custom
    .filter(
      (m) =>
        m &&
        typeof m.mesi === 'number' &&
        Number.isFinite(m.mesi) &&
        m.mesi >= 1 &&
        m.mesi <= 240 &&
        typeof m.moltiplicatore === 'number' &&
        Number.isFinite(m.moltiplicatore) &&
        m.moltiplicatore >= 0 &&
        m.moltiplicatore <= 10
    )
    .map((m) => ({
      mesi: Math.round(m.mesi),
      moltiplicatore: Math.round(m.moltiplicatore * 1000) / 1000,
    }))
    .sort((a, b) => a.mesi - b.mesi);
  return cleaned.length > 0 ? cleaned : DEFAULT_FI_STELLANTIS_MULTIPLIERS;
}

export function resolveStellantisMultiplier(
  durataMesi: number,
  customMultipliers?: BackOfficeFiStellantisMultiplierItem[]
): { multiplier: number; matched: boolean; sourceMesi: number } {
  const table = getActiveStellantisMultipliers(customMultipliers);
  if (!durataMesi || durataMesi <= 0) {
    return { multiplier: 1, matched: false, sourceMesi: 0 };
  }
  const exact = table.find((row) => row.mesi === durataMesi);
  if (exact) {
    return { multiplier: exact.moltiplicatore, matched: true, sourceMesi: exact.mesi };
  }
  return { multiplier: 1, matched: false, sourceMesi: durataMesi };
}

export function findBestMatchingFiTariffa(
  tariffe: BackOfficeCatalogFiTariffaItem[],
  params: {
    tariffa: string;
    finanziaria?: string;
    meseCompetenza?: string;
    remunerazionePerc?: number;
    tasso?: number;
  }
): BackOfficeCatalogFiTariffaItem | null {
  const code = (params.tariffa || '').trim().toLowerCase();
  if (!code || !Array.isArray(tariffe) || tariffe.length === 0) return null;

  const fin = (params.finanziaria || '').trim().toLowerCase();
  const mese = (params.meseCompetenza || '').trim();
  const targetRem = params.remunerazionePerc;
  const targetTasso = params.tasso;
  const candidates = tariffe.filter((t) => t.tariffa.trim().toLowerCase() === code);
  if (candidates.length === 0) return null;

  const scored = candidates.map((t) => {
    let score = 0;
    const tFin = (t.finanziaria || '').trim().toLowerCase();
    const tMese = (t.meseValidita || '').trim();
    if (fin && tFin && tFin === fin) score += 30;
    else if (!tFin) score += 5;
    else if (fin && tFin && tFin !== fin) score -= 20;

    if (mese && tMese === mese) score += 40;
    else if (!tMese) score += 10;
    else if (mese && tMese < mese) score += 15;

    if (
      typeof targetRem === 'number' &&
      targetRem > 0 &&
      Math.abs((t.remunerazionePerc || 0) - targetRem) < 0.01
    ) {
      score += 25;
    }
    if (
      typeof targetTasso === 'number' &&
      targetTasso > 0 &&
      Math.abs((t.tasso || 0) - targetTasso) < 0.01
    ) {
      score += 10;
    }
    if ((t.remunerazionePerc || 0) > 0) score += 2;
    return { item: t, score, tMese };
  });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.tMese.localeCompare(a.tMese);
  });
  return scored[0]?.item || null;
}

export interface FiRemunerazioneComputationResult {
  resolvedBase: 'CAPITALE_FINANZIATO' | 'MONTE_INTERESSI';
  isStellantis: boolean;
  durataEffettivaMesi: number;
  moltiplicatoreDurata: number;
  multiplierMatched: boolean;
  percentualeBase: number;
  percentualeEffettiva: number;
  provvigioneFinanziamento: number;
  ristornoSpese: number;
  gettoniExtra: number;
  totaleRemunerazione: number;
  motivoCalcolo: string;
}

export function computeFiRemunerazione(input: {
  fiFinanziaria: string;
  fiTipoFinanziamento: BackOfficeFiTipoFinanziamento;
  fiStruttura: BackOfficeFiStruttura;
  fiDurataMesi: number;
  fiDurataPrimoPeriodo: number;
  fiDurataSecondoPeriodo: number;
  fiCapitaleFinanziato: number;
  fiMonteInteressi: number;
  fiRistornoSpese: number;
  fiGettoniExtra: number;
  fiRemunerazionePercApplicata: number;
  fiBaseCalcoloApplicata?: BackOfficeFiRemunerazioneBase;
  stellantisMultipliers?: BackOfficeFiStellantisMultiplierItem[];
}): FiRemunerazioneComputationResult {
  const capitale = roundCurrency(Number(input.fiCapitaleFinanziato) || 0);
  const monteInteressi = roundCurrency(Number(input.fiMonteInteressi) || 0);
  const ristornoSpese = roundCurrency(Number(input.fiRistornoSpese) || 0);
  const gettoniExtra = roundCurrency(Number(input.fiGettoniExtra) || 0);
  const percBase =
    Math.round(Math.max(0, Math.min(100, Number(input.fiRemunerazionePercApplicata) || 0)) * 100) /
    100;

  const basePref: BackOfficeFiRemunerazioneBase =
    input.fiBaseCalcoloApplicata === 'CAPITALE_FINANZIATO' ||
    input.fiBaseCalcoloApplicata === 'MONTE_INTERESSI'
      ? input.fiBaseCalcoloApplicata
      : 'AUTO';

  const isStellantis =
    basePref === 'CAPITALE_FINANZIATO'
      ? true
      : basePref === 'MONTE_INTERESSI'
        ? false
        : isStellantisFinanziaria(input.fiFinanziaria);

  const resolvedBase: 'CAPITALE_FINANZIATO' | 'MONTE_INTERESSI' = isStellantis
    ? 'CAPITALE_FINANZIATO'
    : 'MONTE_INTERESSI';

  const durataEffettivaMesi = getEffectiveFiDurationMonths({
    fiStruttura: input.fiStruttura,
    fiDurataMesi: input.fiDurataMesi,
    fiDurataPrimoPeriodo: input.fiDurataPrimoPeriodo,
    fiDurataSecondoPeriodo: input.fiDurataSecondoPeriodo,
  });

  // CAMPAGNA: nessuna provvigione sul finanziamento — solo eventuali Gettoni Extra e Ristorno Spese
  if (input.fiTipoFinanziamento === 'CAMPAGNA') {
    const totaleRemunerazione = roundCurrency(ristornoSpese + gettoniExtra);
    return {
      resolvedBase,
      isStellantis,
      durataEffettivaMesi,
      moltiplicatoreDurata: 0,
      multiplierMatched: true,
      percentualeBase: percBase,
      percentualeEffettiva: 0,
      provvigioneFinanziamento: 0,
      ristornoSpese,
      gettoniExtra,
      totaleRemunerazione,
      motivoCalcolo:
        'Tipo Campagna: nessuna provvigione sul finanziamento (totale = Ristorno Spese + Gettoni Extra).',
    };
  }

  if (resolvedBase === 'CAPITALE_FINANZIATO') {
    if (input.fiTipoFinanziamento !== 'STANDARD') {
      const totaleRemunerazione = roundCurrency(ristornoSpese + gettoniExtra);
      return {
        resolvedBase,
        isStellantis: true,
        durataEffettivaMesi,
        moltiplicatoreDurata: 1,
        multiplierMatched: false,
        percentualeBase: percBase,
        percentualeEffettiva: 0,
        provvigioneFinanziamento: 0,
        ristornoSpese,
        gettoniExtra,
        totaleRemunerazione,
        motivoCalcolo:
          'Regola Stellantis: seleziona Tipo Finanziamento "Standard" per attivare la provvigione sul Capitale Finanziato.',
      };
    }

    const multInfo = resolveStellantisMultiplier(durataEffettivaMesi, input.stellantisMultipliers);
    const percentualeEffettiva = Math.round(percBase * multInfo.multiplier * 1000) / 1000;
    const provvigioneFinanziamento = roundCurrency(
      (capitale * percBase * multInfo.multiplier) / 100
    );
    const totaleRemunerazione = roundCurrency(
      provvigioneFinanziamento + ristornoSpese + gettoniExtra
    );
    const motivoCalcolo =
      durataEffettivaMesi <= 0
        ? `Stellantis Standard · Inserisci la durata in mesi (moltiplicatore provvisorio ×1,00)`
        : multInfo.matched
          ? `Stellantis Standard · ${percBase.toFixed(2)}% × ${multInfo.multiplier.toFixed(2)} (${durataEffettivaMesi} mesi) = ${percentualeEffettiva.toFixed(3)}% sul Capitale Finanziato`
          : `Stellantis Standard · Durata ${durataEffettivaMesi} mesi non in tabella (applicato ×1,00 — modificabile in Tariffe & Moltiplicatori)`;

    return {
      resolvedBase,
      isStellantis: true,
      durataEffettivaMesi,
      moltiplicatoreDurata: multInfo.multiplier,
      multiplierMatched: multInfo.matched,
      percentualeBase: percBase,
      percentualeEffettiva,
      provvigioneFinanziamento,
      ristornoSpese,
      gettoniExtra,
      totaleRemunerazione,
      motivoCalcolo,
    };
  }

  // Altre Finanziarie: % tariffa calcolata sul Monte Interessi
  const provvigioneFinanziamento = roundCurrency((monteInteressi * percBase) / 100);
  const totaleRemunerazione = roundCurrency(
    provvigioneFinanziamento + ristornoSpese + gettoniExtra
  );
  const motivoCalcolo = `Altra Finanziaria · ${percBase.toFixed(2)}% sul Monte Interessi`;

  return {
    resolvedBase,
    isStellantis: false,
    durataEffettivaMesi,
    moltiplicatoreDurata: 1,
    multiplierMatched: true,
    percentualeBase: percBase,
    percentualeEffettiva: percBase,
    provvigioneFinanziamento,
    ristornoSpese,
    gettoniExtra,
    totaleRemunerazione,
    motivoCalcolo,
  };
}

// ============================================================================
// Remunerazione Servizi su Finanziamento (INSIDEA / STELLANTIS F.S. / CAPTIVE / Altre)
// ============================================================================

export const BO_FI_BUILTIN_ASSICURAZIONI = [
  'INSIDEA',
  'STELLANTIS F.S.',
  'CAPTIVE',
] as const;

export const BO_FI_INSIDEA_FI_TIPI = ['EASY', 'CLASSIC', 'PREMIUM'] as const;
export const BO_FI_STELLANTIS_FI_TIPI = ['TOP', 'PLUS', 'EASY'] as const;
export const BO_FI_DRIVE_ASSIST_TIPI = [
  'Assistenza Stradale',
  'Assistenza Pneumatici',
] as const;

export const STELLANTIS_FI_TAX_DIVISOR = 1.135;
export const STELLANTIS_MARCHIATURA_FIXED_COMMISSION = 100;
export const MAX_FI_SERVIZI_PER_SALE = 30;

export type FiAssicurazioneKind = 'INSIDEA' | 'STELLANTIS' | 'CAPTIVE' | 'OTHER';

export function resolveFiAssicurazioneKind(provider: string): FiAssicurazioneKind {
  const norm = (provider || '').trim().toUpperCase();
  if (!norm) return 'OTHER';
  if (norm.includes('INSIDEA')) return 'INSIDEA';
  if (norm.includes('STELLANTIS')) return 'STELLANTIS';
  if (norm.includes('CAPTIVE')) return 'CAPTIVE';
  return 'OTHER';
}

export function isAvveraOrAgosFinanziaria(fiFinanziaria: string): boolean {
  const norm = (fiFinanziaria || '').trim().toLowerCase();
  if (!norm) return false;
  return norm.includes('avvera') || norm.includes('agos');
}

export function createDefaultFiServiziForProvider(provider: string): BackOfficeFiServizioItem[] {
  const kind = resolveFiAssicurazioneKind(provider);
  if (kind === 'INSIDEA') {
    return [
      {
        id: 'ins_fi',
        code: 'FURTO_INCENDIO',
        nome: 'Furto & Incendio',
        attivo: false,
        tipo: '',
        importo: 0,
        durataMesi: 0,
        provvPerc: 45,
      },
      {
        id: 'ins_vn',
        code: 'VN',
        nome: 'VN',
        attivo: false,
        tipo: '',
        importo: 0,
        durataMesi: 0,
        provvPerc: 0,
      },
      {
        id: 'ins_col',
        code: 'COLLISIONE',
        nome: 'Collisione',
        attivo: false,
        tipo: '',
        importo: 0,
        durataMesi: 0,
        provvPerc: 45,
      },
      {
        id: 'ins_kas',
        code: 'KASKO',
        nome: 'Kasko',
        attivo: false,
        tipo: '',
        importo: 0,
        durataMesi: 0,
        provvPerc: 40,
      },
      {
        id: 'ins_da',
        code: 'DRIVE_ASSIST',
        nome: 'Drive Assist',
        attivo: false,
        tipo: '',
        importo: 0,
        durataMesi: 0,
        provvPerc: 50,
      },
      {
        id: 'ins_cpi',
        code: 'CPI',
        nome: 'CPI',
        attivo: false,
        tipo: '',
        importo: 0,
        durataMesi: 0,
        provvPerc: 0,
      },
    ];
  }

  if (kind === 'STELLANTIS') {
    return [
      {
        id: 'st_fi',
        code: 'FURTO_INCENDIO',
        nome: 'Furto & Incendio',
        attivo: false,
        tipo: '',
        importo: 0,
        durataMesi: 0,
        provvPerc: 51.4,
      },
      {
        id: 'st_gap',
        code: 'GAP',
        nome: 'GAP',
        attivo: false,
        tipo: '',
        importo: 0,
        durataMesi: 0,
        provvPerc: 29,
      },
      {
        id: 'st_col',
        code: 'COLLISIONE',
        nome: 'Collisione',
        attivo: false,
        tipo: '',
        importo: 0,
        durataMesi: 0,
        provvPerc: 48,
      },
      {
        id: 'st_kas',
        code: 'KASKO',
        nome: 'Kasko',
        attivo: false,
        tipo: '',
        importo: 0,
        durataMesi: 0,
        provvPerc: 48,
      },
      {
        id: 'st_fr',
        code: 'FRANCHIGIA_RIMBORSATA',
        nome: 'Franchigia Rimborsata',
        attivo: false,
        tipo: '',
        importo: 0,
        durataMesi: 0,
        provvPerc: 27,
      },
      {
        id: 'st_mar',
        code: 'MARCHIATURA',
        nome: 'Marchiatura',
        attivo: false,
        tipo: '',
        importo: 0,
        durataMesi: 0,
        provvPerc: 0,
        provvFissa: STELLANTIS_MARCHIATURA_FIXED_COMMISSION,
      },
      {
        id: 'st_pne',
        code: 'PNEUMATICI',
        nome: 'Polizza Pneumatici',
        attivo: false,
        tipo: '',
        importo: 0,
        durataMesi: 0,
        provvPerc: 5,
      },
      {
        id: 'st_gra',
        code: 'GRANDINE',
        nome: 'Polizza Grandine',
        attivo: false,
        tipo: '',
        importo: 0,
        durataMesi: 0,
        provvPerc: 10,
      },
      {
        id: 'st_rca',
        code: 'RCA',
        nome: 'RCA',
        attivo: false,
        tipo: '',
        importo: 0,
        durataMesi: 0,
        provvPerc: 0,
      },
      {
        id: 'st_cpi',
        code: 'CPI',
        nome: 'CPI',
        attivo: false,
        tipo: '',
        importo: 0,
        durataMesi: 0,
        provvPerc: 29.5,
      },
    ];
  }

  // CAPTIVE o altra assicurazione inserita a mano
  return [
    {
      id: 'cap_fi',
      code: 'FURTO_INCENDIO',
      nome: 'Furto & Incendio',
      attivo: false,
      tipo: '',
      importo: 0,
      durataMesi: 0,
      provvPerc: 0,
    },
    {
      id: 'cap_kas',
      code: 'KASKO',
      nome: 'Kasko',
      attivo: false,
      tipo: '',
      importo: 0,
      durataMesi: 0,
      provvPerc: 0,
    },
    {
      id: 'cap_col',
      code: 'COLLISIONE',
      nome: 'Collisione',
      attivo: false,
      tipo: '',
      importo: 0,
      durataMesi: 0,
      provvPerc: 0,
    },
    {
      id: 'cap_cpi',
      code: 'CPI',
      nome: 'CPI',
      attivo: false,
      tipo: '',
      importo: 0,
      durataMesi: 0,
      provvPerc: 0,
    },
  ];
}

export interface FiServizioItemCalcResult {
  item: BackOfficeFiServizioItem;
  baseCalcolo: number;
  premioNetto: number | null;
  provvigione: number;
  usesLiquidatoForCpi: boolean;
  isFixedCommission: boolean;
  isDurationOnly: boolean;
  notaCalcolo: string;
}

export function computeFiServizioItemCalc(
  item: BackOfficeFiServizioItem,
  params: {
    fiAssicurazione: string;
    fiFinanziaria: string;
    fiImportoDaLiquidare: number;
  }
): FiServizioItemCalcResult {
  const providerKind = resolveFiAssicurazioneKind(params.fiAssicurazione);
  const importo = roundCurrency(Math.max(0, Number(item.importo) || 0));
  const perc =
    Math.round(Math.max(0, Math.min(100, Number(item.provvPerc) || 0)) * 100) / 100;

  if (item.code === 'VN') {
    return {
      item,
      baseCalcolo: 0,
      premioNetto: null,
      provvigione: 0,
      usesLiquidatoForCpi: false,
      isFixedCommission: false,
      isDurationOnly: true,
      notaCalcolo: 'Solo durata (nessuna provvigione dedicata)',
    };
  }

  if (providerKind === 'STELLANTIS' && item.code === 'MARCHIATURA') {
    const fixed = roundCurrency(
      Math.max(0, Number(item.provvFissa ?? STELLANTIS_MARCHIATURA_FIXED_COMMISSION) || 0)
    );
    return {
      item,
      baseCalcolo: importo,
      premioNetto: null,
      provvigione: item.attivo ? fixed : 0,
      usesLiquidatoForCpi: false,
      isFixedCommission: true,
      isDurationOnly: false,
      notaCalcolo: `Provvigione fissa € ${fixed.toFixed(2).replace('.', ',')} se presente`,
    };
  }

  if (providerKind === 'STELLANTIS' && item.code === 'FURTO_INCENDIO') {
    const premioNetto = importo > 0 ? roundCurrency(importo / STELLANTIS_FI_TAX_DIVISOR) : 0;
    const provvigione = item.attivo ? roundCurrency((premioNetto * perc) / 100) : 0;
    return {
      item,
      baseCalcolo: premioNetto,
      premioNetto,
      provvigione,
      usesLiquidatoForCpi: false,
      isFixedCommission: false,
      isDurationOnly: false,
      notaCalcolo:
        importo > 0
          ? `Premio netto € ${premioNetto.toFixed(2).replace('.', ',')} (lordo ÷ 1,135)`
          : 'Calcolo su premio netto (lordo ÷ 1,135 tasse)',
    };
  }

  if (item.code === 'CPI') {
    const usesLiquidato = isAvveraOrAgosFinanziaria(params.fiFinanziaria);
    const liquidato = roundCurrency(Math.max(0, Number(params.fiImportoDaLiquidare) || 0));
    const base = usesLiquidato ? liquidato : importo;
    const provvigione = item.attivo ? roundCurrency((base * perc) / 100) : 0;
    return {
      item,
      baseCalcolo: base,
      premioNetto: null,
      provvigione,
      usesLiquidatoForCpi: usesLiquidato,
      isFixedCommission: false,
      isDurationOnly: false,
      notaCalcolo: usesLiquidato
        ? `Su Importo da Liquidare (${params.fiFinanziaria || 'Avvera/Agos'})`
        : 'Su Importo CPI',
    };
  }

  const provvigione = item.attivo ? roundCurrency((importo * perc) / 100) : 0;
  return {
    item,
    baseCalcolo: importo,
    premioNetto: null,
    provvigione,
    usesLiquidatoForCpi: false,
    isFixedCommission: false,
    isDurationOnly: false,
    notaCalcolo: '',
  };
}

export interface FiServiziSummaryResult {
  items: FiServizioItemCalcResult[];
  activeCount: number;
  totaleImportoServizi: number;
  totaleRemunerazioneServizi: number;
  summaryText: string;
}

export function computeFiServiziSummary(params: {
  fiAssicurazione: string;
  fiServiziDettaglio: BackOfficeFiServizioItem[];
  fiFinanziaria: string;
  fiImportoDaLiquidare: number;
}): FiServiziSummaryResult {
  const list = Array.isArray(params.fiServiziDettaglio) ? params.fiServiziDettaglio : [];
  const items = list.map((item) =>
    computeFiServizioItemCalc(item, {
      fiAssicurazione: params.fiAssicurazione,
      fiFinanziaria: params.fiFinanziaria,
      fiImportoDaLiquidare: params.fiImportoDaLiquidare,
    })
  );

  let activeCount = 0;
  let totaleImportoServizi = 0;
  let totaleRemunerazioneServizi = 0;
  const activeLabels: string[] = [];

  for (const row of items) {
    if (!row.item.attivo) continue;
    activeCount += 1;
    if (row.item.code !== 'VN') {
      totaleImportoServizi += roundCurrency(Math.max(0, Number(row.item.importo) || 0));
    }
    totaleRemunerazioneServizi += row.provvigione;

    const parts: string[] = [row.item.nome || 'Servizio'];
    if (row.item.tipo?.trim()) parts.push(row.item.tipo.trim());
    if (row.item.durataMesi > 0) parts.push(`${row.item.durataMesi}m`);
    activeLabels.push(parts.join(' '));
  }

  totaleImportoServizi = roundCurrency(totaleImportoServizi);
  totaleRemunerazioneServizi = roundCurrency(totaleRemunerazioneServizi);

  const providerClean = (params.fiAssicurazione || '').trim();
  let summaryText = '';
  if (activeLabels.length > 0) {
    summaryText = providerClean
      ? `${providerClean}: ${activeLabels.join(', ')}`
      : activeLabels.join(', ');
  } else if (providerClean) {
    summaryText = providerClean;
  }
  summaryText = summaryText.slice(0, 400);

  return {
    items,
    activeCount,
    totaleImportoServizi,
    totaleRemunerazioneServizi,
    summaryText,
  };
}

const VALID_FI_SERVIZIO_CODES: BackOfficeFiServizioCode[] = [
  'FURTO_INCENDIO',
  'VN',
  'COLLISIONE',
  'KASKO',
  'DRIVE_ASSIST',
  'CPI',
  'GAP',
  'FRANCHIGIA_RIMBORSATA',
  'MARCHIATURA',
  'PNEUMATICI',
  'GRANDINE',
  'RCA',
  'CUSTOM',
];

export function sanitizeFiServiziDettaglio(
  items: BackOfficeFiServizioItem[] | undefined | null
): BackOfficeFiServizioItem[] {
  if (!Array.isArray(items)) return [];
  const out: BackOfficeFiServizioItem[] = [];
  for (let i = 0; i < Math.min(items.length, MAX_FI_SERVIZI_PER_SALE); i += 1) {
    const raw = items[i];
    if (!raw || typeof raw !== 'object') continue;
    const code: BackOfficeFiServizioCode = VALID_FI_SERVIZIO_CODES.includes(raw.code)
      ? raw.code
      : 'CUSTOM';
    const nome = (raw.nome || '').trim().slice(0, 80) || (code === 'CUSTOM' ? 'Servizio Extra' : code);
    const id = (raw.id || `fisrv_${i}_${generateRandomAlnum(4)}`).trim().slice(0, 40);
    const tipo = (raw.tipo || '').trim().slice(0, 60);
    const importo =
      code === 'VN'
        ? 0
        : roundCurrency(Math.max(0, Math.min(1000000, Number(raw.importo) || 0)));
    const durataMesi = Math.max(0, Math.min(240, Math.round(Number(raw.durataMesi) || 0)));
    const provvPerc =
      code === 'VN' || code === 'MARCHIATURA'
        ? 0
        : Math.round(Math.max(0, Math.min(100, Number(raw.provvPerc) || 0)) * 100) / 100;
    const cleaned: BackOfficeFiServizioItem = {
      id,
      code,
      nome,
      attivo: Boolean(raw.attivo),
      tipo,
      importo,
      durataMesi,
      provvPerc,
      isCustom: Boolean(raw.isCustom || code === 'CUSTOM'),
    };
    if (code === 'MARCHIATURA') {
      cleaned.provvFissa = roundCurrency(
        Math.max(
          0,
          Math.min(
            100000,
            Number(raw.provvFissa ?? STELLANTIS_MARCHIATURA_FIXED_COMMISSION) || 0
          )
        )
      );
    }
    out.push(cleaned);
  }
  return out;
}

export interface FiMargineNettoPraticaResult {
  remunerazioneFinanziamento: number;
  remunerazioneServizi: number;
  remunerazioneServiziInsideaEsclusa: number;
  hasInsideaServicesExcluded: boolean;
  scontoPush: number;
  margineNetto: number;
}

export function computeFiMargineNettoPratica(
  sale: {
    fiTotaleRemunerazione?: number;
    fiTotaleRemunerazioneServizi?: number;
    fiScontoPush?: number;
    fiRemunerativita?: number;
    fiAssicurazione?: string;
  },
  options?: { excludeInsideaServices?: boolean }
): FiMargineNettoPraticaResult {
  const hasStructuredFi =
    sale.fiTotaleRemunerazione !== undefined ||
    sale.fiTotaleRemunerazioneServizi !== undefined ||
    sale.fiScontoPush !== undefined;
  const remunerazioneFinanziamento = roundCurrency(
    hasStructuredFi ? Number(sale.fiTotaleRemunerazione) || 0 : Number(sale.fiRemunerativita) || 0
  );
  const rawServizi = roundCurrency(Number(sale.fiTotaleRemunerazioneServizi) || 0);
  const isInsideaFi = resolveFiAssicurazioneKind(sale.fiAssicurazione || '') === 'INSIDEA';
  const shouldExcludeInsidea = Boolean(options?.excludeInsideaServices && isInsideaFi);

  const remunerazioneServizi = shouldExcludeInsidea ? 0 : rawServizi;
  const remunerazioneServiziInsideaEsclusa = shouldExcludeInsidea ? rawServizi : 0;
  const scontoPush = roundCurrency(Math.max(0, Number(sale.fiScontoPush) || 0));
  const margineNetto = roundSignedCurrency(
    remunerazioneFinanziamento + remunerazioneServizi - scontoPush
  );

  return {
    remunerazioneFinanziamento,
    remunerazioneServizi,
    remunerazioneServiziInsideaEsclusa,
    hasInsideaServicesExcluded: shouldExcludeInsidea && rawServizi > 0,
    scontoPush,
    margineNetto,
  };
}

export function getBrandContractCode(marca: string): string {
  const normalized = marca
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
  if (BO_BRAND_CONTRACT_CODES[normalized]) {
    return BO_BRAND_CONTRACT_CODES[normalized];
  }
  const letters = normalized.replace(/[^A-Z]/g, '');
  if (letters.length >= 2) return letters.slice(0, 2);
  if (letters.length === 1) return `${letters}X`;
  return 'XX';
}

export function getContractNumberPrefix(
  canaleVendita: BackOfficeSaleChannel,
  marca: string,
  tipoUsato?: BackOfficeUsedType | '',
  dataContratto?: string,
  company?: BackOfficeSaleCompany
): {
  prefix: string;
  year: string;
  baseCode: string;
  channelCode: string;
  detailCode: string;
  detailLabel: string;
} {
  const year =
    dataContratto && /^\d{4}/.test(dataContratto.trim())
      ? dataContratto.trim().slice(0, 4)
      : String(new Date().getFullYear());

  if (canaleVendita === 'USATO') {
    if (company === 'NUOVA 4M SRL') {
      const baseCode = 'VOUS';
      return {
        prefix: `${year}${baseCode}`,
        year,
        baseCode,
        channelCode: 'VO',
        detailCode: 'US',
        detailLabel: 'Usato',
      };
    }
    const validUsedType: BackOfficeUsedType =
      tipoUsato && tipoUsato in BO_USED_TYPE_META ? tipoUsato : 'IMPERDIBILI';
    const meta = BO_USED_TYPE_META[validUsedType];
    const baseCode = `VO${meta.code}`;
    return {
      prefix: `${year}${baseCode}`,
      year,
      baseCode,
      channelCode: 'VO',
      detailCode: meta.code,
      detailLabel: meta.label,
    };
  }
  const brandCode = getBrandContractCode(marca);
  const channelCode =
    canaleVendita === 'NUOVO' ? 'VN' : canaleVendita === 'KM0' ? 'VD' : 'NL';
  const baseCode = `${channelCode}${brandCode}`;
  return {
    prefix: `${year}${baseCode}`,
    year,
    baseCode,
    channelCode,
    detailCode: brandCode,
    detailLabel: marca.trim().toUpperCase() || 'MARCA',
  };
}

function getCompanySlug(company: BackOfficeSaleCompany): 'palmucci_spa' | 'nuova_4m_srl' {
  return company === 'PALMUCCI SPA' ? 'palmucci_spa' : 'nuova_4m_srl';
}

function buildCounterDocId(company: BackOfficeSaleCompany, prefix: string): string {
  return `${getCompanySlug(company)}_${prefix}`;
}

export const BO_SALE_CHANNEL_LABELS: Record<BackOfficeSaleChannel, string> = {
  NUOVO: 'Nuovo',
  KM0: 'Km Zero',
  USATO: 'Usato',
  NOLEGGIO_LT: 'Noleggio LT',
};

export const BO_PRIMARY_CHANNELS: BackOfficeSaleChannel[] = ['NUOVO', 'KM0', 'USATO'];

export const BO_SALE_PRACTICE_STATUS_LABELS: Record<BackOfficeSalePracticeStatus, string> = {
  CONTRATTO: 'Contratto',
  IMMATRICOLATA: 'Immatricolata',
  CONSEGNATA: 'Consegnata',
  FATTURATA: 'Fatturata / Chiusa',
  ANNULLATA: 'Annullata',
};

export const BO_SALE_PAYMENT_LABELS: Record<BackOfficeSalePaymentMethod, string> = {
  CONTANTI: 'Contanti',
  FINANZIAMENTO: 'Rateale',
  LEASING: 'Leasing',
  NOLEGGIO: 'Noleggio',
};

export function isFiPaymentMethod(method: BackOfficeSalePaymentMethod): boolean {
  return method === 'FINANZIAMENTO' || method === 'LEASING' || method === 'NOLEGGIO';
}

export const BO_CAMPAIGN_TYPE_LABELS: Record<BackOfficeCampaignType, string> = {
  CAMPAGNA_CASA_MADRE: 'Campagna Casa Madre',
  RIPIANAMENTO: 'Ripianamento Casa Madre',
  BONUS_FINANZIARIA: 'Bonus / Contributo Finanziaria',
  INCENTIVO_ROTTAMAZIONE: 'Incentivo Statale / Rottamazione',
  EXTRA_CONCESSIONARIA: 'Premio Obiettivo / Extra',
};

export const BO_CAMPAIGN_MANAGEMENT_LABELS: Record<BackOfficeCampaignManagementMode, string> = {
  AUTOMATICA: 'Automatica',
  A_RICHIESTA: 'A richiesta',
};

export const BO_CAMPAIGN_CALC_MODE_LABELS: Record<BackOfficeCampaignCalcMode, string> = {
  IMPORTO_FISSO: 'Importo fisso (€)',
  PERCENTUALE: 'Percentuale (% su Fattura Acquisto)',
};

export function computeCampaignAmountFromInvoice(
  importoFatturaAcquisto: number,
  percentuale: number
): number {
  const base = Number(importoFatturaAcquisto);
  const pct = Number(percentuale);
  if (!Number.isFinite(base) || base <= 0 || !Number.isFinite(pct) || pct <= 0) return 0;
  const clampedPct = Math.max(0, Math.min(100, pct));
  return Math.round(((base * clampedPct) / 100) * 100) / 100;
}

export const BO_CAMPAIGN_STATUS_LABELS: Record<BackOfficeCampaignStatus, string> = {
  DA_RICHIEDERE: 'Da richiedere',
  INVIATA_CASA_MADRE: 'Inviata a Casa Madre',
  APPROVATA: 'Approvata',
  PARZIALE: 'Incasso parziale',
  INCASSATA: 'Incassata / Saldata',
  RESPINTA: 'Respinta / Contestata',
};

export const BO_RIPIANAMENTO_SUMMARY_LABELS: Record<BackOfficeRipianamentoSummaryStatus, string> = {
  NESSUNA: 'Nessuna campagna',
  DA_GESTIRE: 'Da richiedere',
  IN_ATTESA_CASA_MADRE: 'In attesa Casa Madre',
  PARZIALE: 'Incasso parziale',
  SALDATO: 'Ripianamento saldato',
  CONTESTATO: 'Contestata / Respinta',
};

export const BO_FINANZIARIA_OPTIONS = [
  'Stellantis Financial Services',
  'Avvera (Gruppo Credem)',
  'Deutsche Bank (db easy)',
  'Santander Consumer Bank',
  'Findomestic',
  'CA Auto Bank',
  'Agos',
  'Compass',
  'Volvo Car Financial Services',
  'Altra Finanziaria',
];

// ============================================================================
// RBAC Helpers (STRICTLY PALMUCCI SPA & NUOVA 4M SRL ONLY)
// ============================================================================

export function isFiManagerUser(
  userProfile?: Pick<UserProfileDoc, 'role' | 'email' | 'active'> | null
): boolean {
  if (!userProfile || !userProfile.active) return false;
  return isBootstrappedAdminEmail(userProfile.email) || userProfile.role === 'admin';
}

export function canAccessBackOfficeSales(
  userProfile?: Pick<UserProfileDoc, 'role' | 'email' | 'active'> | null
): boolean {
  if (!userProfile || !userProfile.active) return false;
  if (isBootstrappedAdminEmail(userProfile.email)) return true;
  return (
    userProfile.role === 'admin' ||
    userProfile.role === 'titolare' ||
    userProfile.role === 'direttore_amministrativo' ||
    userProfile.role === 'direttore_amministrativo_nuova4m' ||
    userProfile.role === 'referente_bdc' ||
    userProfile.role === 'resp_vendite_palmucci' ||
    userProfile.role === 'resp_veicoli_commerciali_palmucci' ||
    userProfile.role === 'resp_vendite_nuova4m' ||
    userProfile.role === 'resp_nuovo' ||
    userProfile.role === 'resp_usato' ||
    userProfile.role === 'resp_nuovo_nuova4m' ||
    userProfile.role === 'resp_usato_nuova4m' ||
    isAnyBackOfficeRole(userProfile.role) ||
    isNuova4mCertifierEmail(userProfile.email) ||
    isRiepilogoPalmucciCertifierEmail(userProfile.email) ||
    isPalmucciTradeInCertifierEmail(userProfile.email)
  );
}

/**
 * STRICT PLATFORM 1 RULE (mirrors firestore.rules 1-to-1):
 * 1° Gestione Contratti Back Office can be managed/modified EXCLUSIVELY by:
 * - PALMUCCI SPA: role === 'back_office_palmucci' (non vincolato Nuova 4M)
 * - NUOVA 4M SRL: role === 'back_office_nuova4m'
 */
export function canManageBackOfficeContractsPlatform(
  userProfile?: Pick<UserProfileDoc, 'role' | 'email' | 'active'> | null,
  company?: BackOfficeSaleCompany
): boolean {
  if (!userProfile || !userProfile.active) return false;
  const isPalmucciAllowed =
    userProfile.role === 'back_office_palmucci' && !isNuova4mOnlyProfile(userProfile);
  const isNuova4mAllowed = userProfile.role === 'back_office_nuova4m';

  if (company === 'PALMUCCI SPA') return isPalmucciAllowed;
  if (company === 'NUOVA 4M SRL') return isNuova4mAllowed;
  return isPalmucciAllowed || isNuova4mAllowed;
}

export function canEditBackOfficeSales(
  userProfile?: Pick<UserProfileDoc, 'role' | 'email' | 'active'> | null
): boolean {
  return canManageBackOfficeContractsPlatform(userProfile);
}

export function getAllowedBackOfficeSaleCompanies(
  userProfile?: Pick<UserProfileDoc, 'role' | 'email' | 'active'> | null
): BackOfficeSaleCompany[] {
  if (!userProfile || !userProfile.active) return [];
  if (
    isGlobalCrossCompanyProfile(userProfile) ||
    userProfile.role === 'referente_bdc' ||
    userProfile.role === 'back_office'
  ) {
    return ['PALMUCCI SPA', 'NUOVA 4M SRL'];
  }
  if (isNuova4mOnlyProfile(userProfile)) {
    return ['NUOVA 4M SRL'];
  }
  if (isPalmucciOnlyProfile(userProfile)) {
    return ['PALMUCCI SPA'];
  }
  return [];
}

/**
 * Restituisce i canali vendita visibili nel Back Office per il profilo utente,
 * oppure null se l'utente può vedere tutti i canali della società consentita.
 */
export function getAllowedBackOfficeSaleChannels(
  userProfile?: Pick<UserProfileDoc, 'role' | 'email' | 'active'> | null
): BackOfficeSaleChannel[] | null {
  if (!userProfile || !userProfile.active) return [];
  if (
    isGlobalCrossCompanyProfile(userProfile) ||
    userProfile.role === 'referente_bdc' ||
    isAnyBackOfficeRole(userProfile.role) ||
    userProfile.role === 'direttore_amministrativo_nuova4m'
  ) {
    return null;
  }
  if (
    isRespUsatoNuova4mRole(userProfile.role) ||
    isNuova4mPrimaryCertifierEmail(userProfile.email)
  ) {
    return ['USATO'];
  }
  if (
    isRespNuovoNuova4mRole(userProfile.role) ||
    isNuova4mCertifierEmail(userProfile.email)
  ) {
    return ['NUOVO', 'KM0'];
  }
  if (
    isRespUsatoPalmucciRole(userProfile.role) ||
    isPalmucciTradeInCertifierEmail(userProfile.email)
  ) {
    return ['USATO'];
  }
  if (
    isRespNuovoPalmucciRole(userProfile.role) ||
    isRiepilogoPalmucciCertifierEmail(userProfile.email)
  ) {
    return ['NUOVO', 'KM0'];
  }
  return null;
}

/**
 * Ricerca multi-token sui contratti Back Office (Venduto, Immatricolato, Campagne, F&I):
 * numero contratto, cognome/nome cliente, codice fiscale, partita IVA, telaio, targa (e targa permuta),
 * modello/brand, venditore, OCF, CCF, finanziaria e campagne.
 */
export function matchesBackOfficeSaleSearch(
  sale: BackOfficeSaleDoc,
  rawQuery: string
): boolean {
  const tokens = rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return true;

  const haystack = [
    sale.numeroContratto,
    sale.contrattoOrigineNumero,
    sale.stornoNumeroContratto,
    sale.nuovoContrattoNumero,
    sale.clienteNome,
    sale.clienteCodiceFiscale,
    sale.clientePartitaIva,
    sale.codiceCliente,
    sale.telaio,
    sale.targa,
    sale.permutaTarga,
    sale.permutaMarca,
    sale.permutaModello,
    sale.marca,
    sale.modello,
    sale.allestimento,
    sale.codiceMvs,
    sale.disponibilitaVeicolo && sale.disponibilitaVeicolo in BO_VEHICLE_AVAILABILITY_LABELS
      ? BO_VEHICLE_AVAILABILITY_LABELS[sale.disponibilitaVeicolo]
      : '',
    sale.venditoreNome,
    sale.salonistaNome,
    sale.numeroOcf,
    sale.numeroCcf,
    sale.finanziaria,
    sale.fiFinanziaria,
    sale.fiNumeroContrattoFinanziamento,
    sale.fiProtocolloLiquidazione,
    ...(sale.campagne || []).flatMap((c) => [
      c.codiceCampagna,
      c.descrizione,
      c.riferimentoNotaCredito,
    ]),
    ...(sale.serviziAccessori || []).map((srv) => srv.nome),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return tokens.every((token) => haystack.includes(token));
}

export function canEditBackOfficeSaleForCompany(
  userProfile: Pick<UserProfileDoc, 'role' | 'email' | 'active'>,
  company: BackOfficeSaleCompany
): boolean {
  return canManageBackOfficeContractsPlatform(userProfile, company);
}

/**
 * Permesso di inserimento nuovi contratti Venduto:
 * - Ruolo Back Office abilitato sulla società (Palmucci / Nuova 4M)
 * - Oppure amministratore proprietario (massi.canaccini@gmail.com) su Palmucci S.p.A. e Nuova 4M S.r.l.
 */
export function canCreateBackOfficeVendutoForCompany(
  userProfile: UserProfileDoc | null | undefined,
  company: BackOfficeSaleCompany
): boolean {
  if (!userProfile || !userProfile.active) return false;
  return (
    canManageBackOfficeContractsPlatform(userProfile, company) ||
    isBackOfficeOwnerAdmin(userProfile)
  );
}

/**
 * Permesso di modifica dei contratti Venduto esistenti:
 * - Ruolo Back Office abilitato sulla società (Palmucci / Nuova 4M)
 * - Oppure amministratore proprietario (massi.canaccini@gmail.com)
 */
export function canModifyBackOfficeVendutoForCompany(
  userProfile: UserProfileDoc | null | undefined,
  company: BackOfficeSaleCompany
): boolean {
  if (!userProfile || !userProfile.active) return false;
  return (
    canManageBackOfficeContractsPlatform(userProfile, company) ||
    isBackOfficeOwnerAdmin(userProfile)
  );
}

/**
 * Permesso di inserimento Immatricolato Manuale (fuori Venduto, es. vendite anno precedente):
 * - Ruolo Back Office abilitato sulla società (Palmucci / Nuova 4M)
 * - Oppure amministratore proprietario (massi.canaccini@gmail.com)
 */
export function canCreateManualImmatricolazioneForCompany(
  userProfile: UserProfileDoc | null | undefined,
  company: BackOfficeSaleCompany
): boolean {
  if (!userProfile || !userProfile.active) return false;
  return (
    canManageBackOfficeContractsPlatform(userProfile, company) ||
    isBackOfficeOwnerAdmin(userProfile)
  );
}

export function canOwnerEditSaleFromFiVenduto(
  userProfile?: UserProfileDoc | null
): boolean {
  return isBackOfficeOwnerAdmin(userProfile);
}

// ============================================================================
// Helpers & Campaign Calculation
// ============================================================================

function generateRandomAlnum(length: number): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}

function generateSaleId(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}${pad(
    now.getHours()
  )}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `bos_${stamp}_${generateRandomAlnum(6)}`;
}

export function createEmptyCampaignItem(): BackOfficeSaleCampaignItem {
  return {
    id: `cmp_${Date.now().toString(36)}_${generateRandomAlnum(4)}`,
    codiceCampagna: '',
    descrizione: '',
    tipologia: 'CAMPAGNA_CASA_MADRE',
    modalitaGestione: 'A_RICHIESTA',
    modalitaCalcolo: 'IMPORTO_FISSO',
    percentualeSuFattura: 0,
    importoAtteso: 0,
    importoIncassato: 0,
    stato: 'DA_RICHIEDERE',
    dataInvio: '',
    dataIncasso: '',
    riferimentoNotaCredito: '',
    note: '',
  };
}

function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.max(0, Math.min(10_000_000, value)) * 100) / 100;
}

function roundSignedCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.max(-10_000_000, Math.min(10_000_000, value)) * 100) / 100;
}

function cleanDateString(raw: string): string {
  const trimmed = (raw || '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : '';
}

export function computeAccessoryServiceMargin(
  importo: number,
  marginePercentuale: number,
  modalita: BackOfficeAccessoryServiceMode
): number {
  if (modalita === 'OMAGGIO') return 0;
  const safeImporto = roundCurrency(Number(importo) || 0);
  const safePct = Math.max(0, Math.min(100, Number(marginePercentuale) || 0));
  return roundCurrency((safeImporto * safePct) / 100);
}

export function createAccessoryServiceFromPreset(
  preset: Pick<
    BackOfficeDefaultAccessoryPreset,
    'code' | 'nome' | 'descrizioneDefault' | 'modalitaDefault' | 'marginePercentualeDefault'
  >
): BackOfficeAccessoryServiceItem {
  return {
    id: `srv_${Date.now().toString(36)}_${generateRandomAlnum(4)}`,
    code: preset.code,
    nome: preset.nome,
    descrizione: preset.descrizioneDefault || '',
    modalita: preset.modalitaDefault,
    importo: 0,
    marginePercentuale: preset.marginePercentualeDefault,
    margineImporto: 0,
  };
}

export function createCustomAccessoryServiceItem(
  nome = '',
  marginePercentuale = 0,
  modalita: BackOfficeAccessoryServiceMode = 'VENDITA',
  descrizione = ''
): BackOfficeAccessoryServiceItem {
  return {
    id: `srv_${Date.now().toString(36)}_${generateRandomAlnum(4)}`,
    code: `CUSTOM_${generateRandomAlnum(6).toUpperCase()}`,
    nome,
    descrizione,
    modalita,
    importo: 0,
    marginePercentuale,
    margineImporto: 0,
  };
}

function sanitizeAccessoryServices(
  items: BackOfficeAccessoryServiceItem[] | undefined
): BackOfficeAccessoryServiceItem[] {
  const safe = Array.isArray(items) ? items.slice(0, MAX_ACCESSORY_SERVICES_PER_SALE) : [];
  return safe
    .map((item, idx) => {
      const modalita: BackOfficeAccessoryServiceMode =
        item.modalita === 'OMAGGIO' ? 'OMAGGIO' : 'VENDITA';
      const importo = roundCurrency(Number(item.importo) || 0);
      const marginePercentuale = Math.round(
        Math.max(0, Math.min(100, Number(item.marginePercentuale) || 0)) * 100
      ) / 100;
      const margineImporto = computeAccessoryServiceMargin(importo, marginePercentuale, modalita);
      return {
        id: (item.id || `srv_${idx}_${generateRandomAlnum(4)}`).trim().slice(0, 40),
        code: (item.code || `CUSTOM_${idx}`).trim().toUpperCase().slice(0, 40),
        nome: (item.nome || '').trim().slice(0, 120),
        descrizione: (item.descrizione || '').trim().slice(0, 240),
        modalita,
        importo,
        marginePercentuale,
        margineImporto,
      };
    })
    .filter((item) => item.nome.length > 0);
}

export function computeAccessoryServicesSummary(
  items: BackOfficeAccessoryServiceItem[] | undefined
): {
  count: number;
  totaleServiziAccessori: number;
  totaleMargineServiziAccessori: number;
} {
  const safe = Array.isArray(items) ? items : [];
  let totImporto = 0;
  let totMargine = 0;
  for (const s of safe) {
    const imp = roundCurrency(Number(s.importo) || 0);
    const marg = computeAccessoryServiceMargin(
      imp,
      Number(s.marginePercentuale) || 0,
      s.modalita === 'OMAGGIO' ? 'OMAGGIO' : 'VENDITA'
    );
    if (s.modalita !== 'OMAGGIO') {
      totImporto += imp;
    }
    totMargine += marg;
  }
  return {
    count: safe.length,
    totaleServiziAccessori: roundCurrency(totImporto),
    totaleMargineServiziAccessori: roundCurrency(totMargine),
  };
}

export function getCurrentYearMonth(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function isStornoContract(sale: Pick<BackOfficeSaleDoc, 'tipoMovimento'>): boolean {
  return (
    sale.tipoMovimento === 'STORNO_VARIAZIONE' || sale.tipoMovimento === 'STORNO_ANNULLAMENTO'
  );
}

export function isContractReversed(
  sale: Pick<BackOfficeSaleDoc, 'stornoSaleId' | 'stornoNumeroContratto' | 'statoPratica' | 'tipoMovimento'>
): boolean {
  if (isStornoContract(sale)) return false;
  return Boolean(sale.stornoSaleId || sale.stornoNumeroContratto || sale.statoPratica === 'ANNULLATA');
}

export type BackOfficeAutoRegistrationKind = 'KM0' | 'DEMO';

export function isAutoImmatricolazione(
  sale: Pick<BackOfficeSaleDoc, 'tipoMovimento'>
): boolean {
  return (
    sale.tipoMovimento === 'AUTO_IMMATRICOLAZIONE_KM0' ||
    sale.tipoMovimento === 'AUTO_IMMATRICOLAZIONE_DEMO'
  );
}

export function isManualImmatricolazione(
  sale: Pick<BackOfficeSaleDoc, 'tipoMovimento'>
): boolean {
  return sale.tipoMovimento === 'IMMATRICOLAZIONE_MANUALE';
}

export function isManualFiLiquidazione(
  sale: Pick<BackOfficeSaleDoc, 'tipoMovimento'>
): boolean {
  return sale.tipoMovimento === 'LIQUIDAZIONE_MANUALE_FI';
}

export function isFiFinancingRegistered(
  sale: Pick<BackOfficeSaleDoc, 'fiUpdatedByName' | 'fiUpdatedByUid' | 'fiLiquidazioneRegistrata'>
): boolean {
  return Boolean(
    sale.fiUpdatedByName?.trim() ||
      sale.fiUpdatedByUid?.trim() ||
      sale.fiLiquidazioneRegistrata
  );
}

/**
 * Restituisce il codice a 3 caratteri della finanziaria per il protocollo liquidazione
 * (es. Stellantis -> SFS, Agos -> AGO, Avvera -> AVV).
 */
export function getFiFinanziariaProtocolCode(finanziaria?: string): string {
  const norm = (finanziaria || '')
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  if (!norm) return 'FIN';
  if (
    norm.includes('STELLANTIS') ||
    norm.includes('SFS') ||
    norm.includes('PSA') ||
    norm.includes('FCA')
  ) {
    return 'SFS';
  }
  if (norm.includes('AGOS')) return 'AGO';
  if (norm.includes('AVVERA')) return 'AVV';
  if (norm.includes('FINDOMESTIC')) return 'FIN';
  if (norm.includes('SANTANDER')) return 'SAN';
  if (norm.includes('COMPASS')) return 'COM';
  if (norm.includes('DEUTSCHE') || norm.includes('PRESTITEMPO')) return 'DBE';
  if (norm.includes('FIDITALIA')) return 'FID';
  if (norm.includes('CA AUTO') || norm.includes('CREDIT AGRICOLE')) return 'CAA';
  if (norm.includes('MOBILIZE') || norm.includes('RCI')) return 'MOB';
  if (norm.includes('VOLKSWAGEN') || norm.includes('VWFS')) return 'VWF';
  if (norm.includes('BMW')) return 'BMW';
  if (norm.includes('MERCEDES')) return 'MBF';
  if (norm.includes('CAPTIVE')) return 'CAP';
  if (norm.includes('LEASYS')) return 'LEA';
  if (norm.includes('AYVENS') || norm.includes('ALD')) return 'AYV';
  if (norm.includes('ARVAL')) return 'ARV';

  const letters = norm.replace(/[^A-Z0-9]/g, '');
  if (letters.length >= 3) return letters.slice(0, 3);
  return (letters + 'XXX').slice(0, 3);
}

export function getFiLiquidazioneProtocolPreview(
  finanziaria?: string,
  dataLiquidazione?: string
): string {
  const year =
    dataLiquidazione && /^\d{4}-\d{2}-\d{2}$/.test(dataLiquidazione.trim())
      ? dataLiquidazione.trim().slice(0, 4)
      : String(new Date().getFullYear());
  const code = getFiFinanziariaProtocolCode(finanziaria);
  return `${year}/${code}00001+`;
}

export interface FiScadenzaHighlight {
  label: string;
  shortLabel: string;
  amount: number;
}

export interface FiScadenzaCalcResult {
  hasDataLiquidazione: boolean;
  struttura: BackOfficeFiStruttura;
  dataLiquidazione: string;
  primaRataLabel: string;
  dataPrimaRata: string;
  durataPrimoPeriodoMesi: number;
  scadenzaLabel: string;
  dataScadenza: string;
  durataSecondoPeriodoMesi: number;
  dataScadenzaSecondoPeriodo: string;
  highlights: FiScadenzaHighlight[];
}

function parseIsoDateUtc(iso: string): Date | null {
  const trimmed = (iso || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const [yStr, mStr, dStr] = trimmed.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return dt;
}

function formatIsoDateUtc(dt: Date): string {
  const y = String(dt.getUTCFullYear()).padStart(4, '0');
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDaysIsoUtc(iso: string, days: number): string {
  const dt = parseIsoDateUtc(iso);
  if (!dt) return '';
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatIsoDateUtc(dt);
}

function addMonthsIsoUtc(iso: string, months: number): string {
  const dt = parseIsoDateUtc(iso);
  if (!dt || !Number.isFinite(months) || months <= 0) return '';
  const startYear = dt.getUTCFullYear();
  const startMonth = dt.getUTCMonth();
  const startDay = dt.getUTCDate();
  const totalMonths = startMonth + Math.round(months);
  const targetYear = startYear + Math.floor(totalMonths / 12);
  const targetMonth = ((totalMonths % 12) + 12) % 12;
  const daysInTargetMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const clampedDay = Math.min(startDay, daysInTargetMonth);
  return formatIsoDateUtc(new Date(Date.UTC(targetYear, targetMonth, clampedDay)));
}

/**
 * Calcola la scadenza del finanziamento sul Fatturato secondo le regole F&I:
 * - LINEARE: Data Liquidazione + 30gg (1ª rata) + durata finanziamento
 * - FIDELIZZANTE: Data Liquidazione + 30gg (1ª rata) + durata 1° periodo + evidenzia VGF
 * - DOPPIO_PERIODO: Data Liquidazione + 30gg (1ª rata) + durata 1° periodo, evidenzia VGF / Maxirata + scadenza 2° periodo
 * - LEASING: Data Liquidazione + 30gg (1° canone) + durata 1° periodo + evidenzia Riscatto
 */
export function computeFiScadenzaFinanziamento(input: {
  fiDataLiquidazione?: string;
  fiStruttura?: BackOfficeFiStruttura;
  modalitaPagamento?: BackOfficeSalePaymentMethod;
  fiDurataMesi?: number;
  fiDurataPrimoPeriodo?: number;
  fiDurataSecondoPeriodo?: number;
  fiValoreVgf?: number;
  fiValoreMaxirata?: number;
  fiValoreRiscatto?: number;
}): FiScadenzaCalcResult {
  const rawStruttura = input.fiStruttura || '';
  const struttura: BackOfficeFiStruttura =
    rawStruttura ||
    (input.modalitaPagamento === 'LEASING'
      ? 'LEASING'
      : input.modalitaPagamento === 'NOLEGGIO'
        ? 'NOLEGGIO'
        : 'LINEARE');

  const dataLiquidazione = (input.fiDataLiquidazione || '').trim();
  const validLiq = parseIsoDateUtc(dataLiquidazione) !== null;
  const dataPrimaRata = validLiq ? addDaysIsoUtc(dataLiquidazione, 30) : '';
  const primaRataLabel = struttura === 'LEASING' ? '1° Canone (+30gg)' : '1ª Rata (+30gg)';

  const durataMesi = Math.max(0, Math.round(Number(input.fiDurataMesi) || 0));
  const durata1Raw = Math.max(0, Math.round(Number(input.fiDurataPrimoPeriodo) || 0));
  const durata2Raw = Math.max(0, Math.round(Number(input.fiDurataSecondoPeriodo) || 0));

  const vgf = Math.max(0, Number(input.fiValoreVgf) || 0);
  const maxirata = Math.max(0, Number(input.fiValoreMaxirata) || 0);
  const riscatto = Math.max(0, Number(input.fiValoreRiscatto) || 0);

  let durataPrimoPeriodoMesi = 0;
  let durataSecondoPeriodoMesi = 0;
  let scadenzaLabel = 'Scadenza Finanziamento';
  const highlights: FiScadenzaHighlight[] = [];

  if (struttura === 'FIDELIZZANTE') {
    durataPrimoPeriodoMesi = durata1Raw > 0 ? durata1Raw : durataMesi;
    scadenzaLabel = 'Scadenza 1° Periodo (VGF)';
    highlights.push({
      label: 'Valore Garantito Futuro (VGF)',
      shortLabel: 'VGF',
      amount: vgf,
    });
  } else if (struttura === 'DOPPIO_PERIODO') {
    durataPrimoPeriodoMesi = durata1Raw > 0 ? durata1Raw : durataMesi;
    durataSecondoPeriodoMesi = durata2Raw;
    scadenzaLabel = 'Scadenza 1° Periodo';
    if (vgf > 0 && maxirata > 0) {
      highlights.push(
        { label: 'Valore Uscita Garantita (VGF)', shortLabel: 'VGF', amount: vgf },
        { label: 'Maxirata', shortLabel: 'Maxirata', amount: maxirata }
      );
    } else if (vgf > 0) {
      highlights.push({
        label: 'Valore Uscita Garantita (VGF)',
        shortLabel: 'VGF',
        amount: vgf,
      });
    } else if (maxirata > 0) {
      highlights.push({
        label: 'Maxirata',
        shortLabel: 'Maxirata',
        amount: maxirata,
      });
    } else {
      highlights.push({
        label: 'VGF / Maxirata',
        shortLabel: 'VGF / Maxirata',
        amount: 0,
      });
    }
  } else if (struttura === 'LEASING') {
    durataPrimoPeriodoMesi = durata1Raw > 0 ? durata1Raw : durataMesi;
    scadenzaLabel = 'Scadenza 1° Periodo Leasing';
    highlights.push({
      label: 'Valore di Riscatto',
      shortLabel: 'Riscatto',
      amount: riscatto,
    });
  } else if (struttura === 'NOLEGGIO') {
    durataPrimoPeriodoMesi = durata1Raw > 0 ? durata1Raw : durataMesi;
    scadenzaLabel = 'Scadenza Noleggio';
  } else {
    // LINEARE
    durataPrimoPeriodoMesi = durataMesi > 0 ? durataMesi : durata1Raw;
    scadenzaLabel = 'Scadenza Finanziamento';
  }

  const dataScadenza =
    dataPrimaRata && durataPrimoPeriodoMesi > 0
      ? addMonthsIsoUtc(dataPrimaRata, durataPrimoPeriodoMesi)
      : '';

  const dataScadenzaSecondoPeriodo =
    struttura === 'DOPPIO_PERIODO' && dataScadenza && durataSecondoPeriodoMesi > 0
      ? addMonthsIsoUtc(dataScadenza, durataSecondoPeriodoMesi)
      : '';

  return {
    hasDataLiquidazione: validLiq,
    struttura,
    dataLiquidazione: validLiq ? dataLiquidazione : '',
    primaRataLabel,
    dataPrimaRata,
    durataPrimoPeriodoMesi,
    scadenzaLabel,
    dataScadenza,
    durataSecondoPeriodoMesi,
    dataScadenzaSecondoPeriodo,
    highlights,
  };
}

/**
 * Determina se il contratto è una Km Zero venduta a cliente (passaggio di proprietà,
 * NON una nuova immatricolazione: la vettura era già stata immatricolata in precedenza).
 */
export function isSoldKm0Contract(
  sale: Pick<BackOfficeSaleDoc, 'canaleVendita' | 'tipoMovimento'>
): boolean {
  return sale.canaleVendita === 'KM0' && !isAutoImmatricolazione(sale);
}

/**
 * Perimetro unico di riferimento per il reparto b) Immatricolato e tutte le statistiche
 * sulle immatricolazioni:
 * - Esclude storni negativi e contratti annullati/stornati
 * - Esclude le liquidazioni manuali F&I (solo registro Fatturato F&I)
 * - Esclude le Km Zero vendute a cliente (già immatricolate in precedenza)
 * - Esclude le vendite Usato (non sono immatricolazioni)
 * - Include le auto-immatricolazioni KM0 / Demo aziendali e i contratti Nuovo.
 */
export function isEligibleForImmatricolatoStats(
  sale: Pick<
    BackOfficeSaleDoc,
    'canaleVendita' | 'tipoMovimento' | 'stornoSaleId' | 'stornoNumeroContratto' | 'statoPratica'
  >
): boolean {
  if (isStornoContract(sale) || isContractReversed(sale)) return false;
  if (isManualFiLiquidazione(sale)) return false;
  if (sale.canaleVendita === 'USATO') return false;
  if (isSoldKm0Contract(sale)) return false;
  return true;
}

/**
 * Perimetro unico di riferimento per il reparto c) Incasso Campagne e Premi:
 * - Esclude storni negativi e contratti annullati/stornati
 * - Esclude le liquidazioni manuali F&I
 * - Esclude le vendite Usato (nessuna campagna / ripianamento)
 * - Esclude le Km Zero vendute a cliente (le campagne sono gestite sull'auto-immatricolazione in b) Immatricolato)
 * - Include i contratti Nuovo e le auto-immatricolazioni KM0 / Demo aziendali.
 */
export function isEligibleForCampaignsCollection(
  sale: Pick<
    BackOfficeSaleDoc,
    'canaleVendita' | 'tipoMovimento' | 'stornoSaleId' | 'stornoNumeroContratto' | 'statoPratica'
  >
): boolean {
  if (isStornoContract(sale) || isContractReversed(sale)) return false;
  if (isManualFiLiquidazione(sale)) return false;
  if (sale.canaleVendita === 'USATO') return false;
  if (isSoldKm0Contract(sale)) return false;
  return true;
}

/**
 * Verifica se la pratica va conteggiata come veicolo immatricolato/targato
 * nei KPI e nelle statistiche di immatricolazione (esclude sempre le Km Zero vendute).
 */
export function isCountedAsImmatricolata(
  sale: Pick<
    BackOfficeSaleDoc,
    | 'canaleVendita'
    | 'tipoMovimento'
    | 'stornoSaleId'
    | 'stornoNumeroContratto'
    | 'statoPratica'
    | 'targa'
    | 'numeroCcf'
    | 'dataCcf'
    | 'dataImmatricolazione'
  >
): boolean {
  if (!isEligibleForImmatricolatoStats(sale)) return false;
  return Boolean(
    sale.targa?.trim() ||
      sale.numeroCcf?.trim() ||
      sale.dataCcf?.trim() ||
      sale.dataImmatricolazione?.trim() ||
      sale.statoPratica === 'IMMATRICOLATA' ||
      sale.statoPratica === 'FATTURATA'
  );
}

export function getAutoImmatricolazioneLabel(
  sale: Pick<BackOfficeSaleDoc, 'tipoMovimento'>
): string {
  if (sale.tipoMovimento === 'AUTO_IMMATRICOLAZIONE_KM0') return 'KM0 Aziendale';
  if (sale.tipoMovimento === 'AUTO_IMMATRICOLAZIONE_DEMO') return 'Demo Aziendale';
  return '';
}

export function getAutoImmatricolazioneDefaultOwner(company: BackOfficeSaleCompany): string {
  return company === 'PALMUCCI SPA' ? 'DOTT.M.PALMUCCI SPA' : 'NUOVA 4M SRL';
}

export function getAutoImmatricolazionePrefix(
  kind: BackOfficeAutoRegistrationKind,
  marca: string,
  dataImmatricolazione?: string
): string {
  const year =
    dataImmatricolazione && /^\d{4}/.test(dataImmatricolazione.trim())
      ? dataImmatricolazione.trim().slice(0, 4)
      : String(new Date().getFullYear());
  const brandCode = getBrandContractCode(marca);
  const kindCode = kind === 'DEMO' ? 'DM' : 'KM';
  return `${year}${kindCode}${brandCode}`;
}

export function getManualImmatricolazionePrefix(
  marca: string,
  dataImmatricolazione?: string
): string {
  const year =
    dataImmatricolazione && /^\d{4}/.test(dataImmatricolazione.trim())
      ? dataImmatricolazione.trim().slice(0, 4)
      : String(new Date().getFullYear());
  const brandCode = getBrandContractCode(marca);
  return `${year}IM${brandCode}`;
}

export function isSameRegistrationMonth(
  sale: Pick<BackOfficeSaleDoc, 'meseCompetenza' | 'dataContratto'>,
  referenceYearMonth: string = getCurrentYearMonth()
): boolean {
  const regMonth = sale.meseCompetenza || (sale.dataContratto ? sale.dataContratto.slice(0, 7) : '');
  return Boolean(regMonth && regMonth === referenceYearMonth);
}

export function getCampaignIncassiList(
  campaign: BackOfficeSaleCampaignItem
): BackOfficeCampaignPaymentItem[] {
  if (Array.isArray(campaign.incassi) && campaign.incassi.length > 0) {
    return campaign.incassi;
  }
  const legacyAmount = roundCurrency(Number(campaign.importoIncassato) || 0);
  if (legacyAmount > 0) {
    return [
      {
        id: `tr_legacy_${campaign.id}`,
        dataIncasso: cleanDateString(campaign.dataIncasso),
        importo: legacyAmount,
        documentoFiscale: (campaign.riferimentoNotaCredito || '').trim(),
        note: '',
      },
    ];
  }
  return [];
}

function sanitizeCampaignTranches(
  incassi: BackOfficeCampaignPaymentItem[] | undefined
): BackOfficeCampaignPaymentItem[] {
  if (!Array.isArray(incassi)) return [];
  return incassi
    .slice(0, MAX_TRANCHES_PER_CAMPAIGN)
    .map((tr, idx) => ({
      id: (tr.id || `tr_${idx}_${generateRandomAlnum(4)}`).trim().slice(0, 40),
      dataIncasso: cleanDateString(tr.dataIncasso),
      importo: roundCurrency(Number(tr.importo) || 0),
      documentoFiscale: (tr.documentoFiscale || '').trim().slice(0, 140),
      note: (tr.note || '').trim().slice(0, 240),
    }))
    .filter((tr) => tr.importo > 0 || tr.documentoFiscale.length > 0);
}

function sanitizeCampaignItems(
  items: BackOfficeSaleCampaignItem[],
  importoFatturaAcquisto = 0
): BackOfficeSaleCampaignItem[] {
  const safe = Array.isArray(items) ? items.slice(0, MAX_CAMPAIGNS_PER_SALE) : [];
  const invoiceBase = roundCurrency(Number(importoFatturaAcquisto) || 0);
  return safe.map((c, idx) => {
    const modalitaGestione: BackOfficeCampaignManagementMode =
      c.modalitaGestione === 'AUTOMATICA' ? 'AUTOMATICA' : 'A_RICHIESTA';
    const modalitaCalcolo: BackOfficeCampaignCalcMode =
      c.modalitaCalcolo === 'PERCENTUALE' ? 'PERCENTUALE' : 'IMPORTO_FISSO';
    const rawPct = Number(c.percentualeSuFattura);
    const percentualeSuFattura =
      modalitaCalcolo === 'PERCENTUALE' && Number.isFinite(rawPct)
        ? Math.round(Math.max(0, Math.min(100, rawPct)) * 1000) / 1000
        : 0;
    const atteso =
      modalitaCalcolo === 'PERCENTUALE'
        ? computeCampaignAmountFromInvoice(invoiceBase, percentualeSuFattura)
        : roundCurrency(Number(c.importoAtteso) || 0);
    const hasExplicitTranches = Array.isArray(c.incassi);
    const cleanedTranches = hasExplicitTranches ? sanitizeCampaignTranches(c.incassi) : [];

    let incassato: number;
    let dataIncasso: string;
    let riferimentoNotaCredito: string;
    let stato: BackOfficeCampaignStatus =
      c.stato in BO_CAMPAIGN_STATUS_LABELS ? c.stato : 'DA_RICHIEDERE';

    if (hasExplicitTranches) {
      incassato = roundCurrency(cleanedTranches.reduce((acc, tr) => acc + tr.importo, 0));
      const latestWithDate = [...cleanedTranches]
        .filter((tr) => tr.dataIncasso)
        .sort((a, b) => b.dataIncasso.localeCompare(a.dataIncasso))[0];
      dataIncasso = latestWithDate?.dataIncasso || cleanDateString(c.dataIncasso);
      const docs = cleanedTranches
        .map((tr) => tr.documentoFiscale)
        .filter(Boolean)
        .join(' · ')
        .slice(0, 140);
      riferimentoNotaCredito = docs || (c.riferimentoNotaCredito || '').trim().slice(0, 140);

      if (stato !== 'RESPINTA') {
        if (incassato > 0 && (atteso <= 0 || incassato >= atteso)) {
          stato = 'INCASSATA';
        } else if (incassato > 0 && atteso > 0 && incassato < atteso) {
          stato = 'PARZIALE';
        } else if (incassato === 0 && (stato === 'INCASSATA' || stato === 'PARZIALE')) {
          stato = 'DA_RICHIEDERE';
        }
      }
    } else {
      incassato = roundCurrency(Number(c.importoIncassato) || 0);
      dataIncasso = cleanDateString(c.dataIncasso);
      riferimentoNotaCredito = (c.riferimentoNotaCredito || '').trim().slice(0, 140);
    }

    return {
      id: (c.id || `cmp_${idx}_${generateRandomAlnum(4)}`).trim().slice(0, 40),
      codiceCampagna: (c.codiceCampagna || '').trim().toUpperCase().slice(0, 40),
      descrizione: (c.descrizione || '').trim().slice(0, 140),
      tipologia: c.tipologia in BO_CAMPAIGN_TYPE_LABELS ? c.tipologia : 'CAMPAGNA_CASA_MADRE',
      modalitaGestione,
      modalitaCalcolo,
      percentualeSuFattura,
      importoAtteso: atteso,
      importoIncassato: incassato,
      stato,
      dataInvio: cleanDateString(c.dataInvio),
      dataIncasso,
      riferimentoNotaCredito,
      note: (c.note || '').trim().slice(0, 300),
      ...(hasExplicitTranches ? { incassi: cleanedTranches } : {}),
    };
  });
}

export function computeCampaignSummary(campagne: BackOfficeSaleCampaignItem[]): {
  campagneCount: number;
  totaleCampagneAtteso: number;
  totaleCampagneIncassato: number;
  totaleRipianamentoResiduo: number;
  statoRipianamento: BackOfficeRipianamentoSummaryStatus;
} {
  if (!campagne || campagne.length === 0) {
    return {
      campagneCount: 0,
      totaleCampagneAtteso: 0,
      totaleCampagneIncassato: 0,
      totaleRipianamentoResiduo: 0,
      statoRipianamento: 'NESSUNA',
    };
  }

  let atteso = 0;
  let incassato = 0;
  let hasContestata = false;
  let hasDaRichiedere = false;
  let hasInAttesa = false;
  let hasParziale = false;
  let allIncassate = true;

  for (const c of campagne) {
    atteso += roundSignedCurrency(c.importoAtteso);
    incassato += roundSignedCurrency(c.importoIncassato);
    if (c.stato === 'RESPINTA') hasContestata = true;
    if (c.stato === 'DA_RICHIEDERE') hasDaRichiedere = true;
    if (c.stato === 'INVIATA_CASA_MADRE' || c.stato === 'APPROVATA') hasInAttesa = true;
    if (c.stato === 'PARZIALE') hasParziale = true;
    if (c.stato !== 'INCASSATA') allIncassate = false;
  }

  const totaleCampagneAtteso = roundSignedCurrency(atteso);
  const totaleCampagneIncassato = roundSignedCurrency(incassato);
  const totaleRipianamentoResiduo =
    totaleCampagneAtteso < 0
      ? 0
      : roundCurrency(Math.max(0, totaleCampagneAtteso - totaleCampagneIncassato));

  let statoRipianamento: BackOfficeRipianamentoSummaryStatus;
  if (hasContestata) {
    statoRipianamento = 'CONTESTATO';
  } else if (allIncassate && totaleRipianamentoResiduo === 0) {
    statoRipianamento = 'SALDATO';
  } else if (hasParziale || (totaleCampagneIncassato > 0 && totaleRipianamentoResiduo > 0)) {
    statoRipianamento = 'PARZIALE';
  } else if (hasDaRichiedere) {
    statoRipianamento = 'DA_GESTIRE';
  } else if (hasInAttesa) {
    statoRipianamento = 'IN_ATTESA_CASA_MADRE';
  } else {
    statoRipianamento = 'SALDATO';
  }

  return {
    campagneCount: campagne.length,
    totaleCampagneAtteso,
    totaleCampagneIncassato,
    totaleRipianamentoResiduo,
    statoRipianamento,
  };
}

function getTimestampMillis(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'object' && value !== null && 'toMillis' in value) {
    const fn = (value as { toMillis?: unknown }).toMillis;
    if (typeof fn === 'function') {
      try {
        return Number(fn.call(value)) || 0;
      } catch {
        return 0;
      }
    }
  }
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    const secs = Number((value as { seconds?: unknown }).seconds);
    if (Number.isFinite(secs)) return secs * 1000;
  }
  if (value instanceof Date) return value.getTime();
  return 0;
}

// ============================================================================
// Imported Catalogs (Venditori, Salonisti, Modelli & Codici Modello/Allestimento)
// ============================================================================

export function createEmptySalesCatalog(company: BackOfficeSaleCompany): BackOfficeSalesCatalogDoc {
  return {
    id: getCompanySlug(company),
    company,
    venditori: [],
    salonisti: [],
    modelli: [],
    serviziAccessoriCatalog: [],
    fiFinanziarie: [],
    fiAssicurazioni: [],
    fiTariffe: [],
    fiStellantisMultipliers: [...DEFAULT_FI_STELLANTIS_MULTIPLIERS],
    dailyReportConfigs: [],
    updatedByUid: '',
    updatedByName: '',
  };
}

function sanitizeDailyReportConfigs(raw: unknown): BackOfficeDailyReportMonthConfig[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: BackOfficeDailyReportMonthConfig[] = [];
  for (const item of raw.slice(0, 48)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<BackOfficeDailyReportMonthConfig>;
    const month = typeof rec.month === 'string' ? rec.month.trim() : '';
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || seen.has(month)) continue;
    seen.add(month);

    const workWeekMode = rec.workWeekMode === 'MON_FRI' ? 'MON_FRI' : 'MON_SAT';
    const overrideTotalWorkingDays =
      typeof rec.overrideTotalWorkingDays === 'number' &&
      Number.isFinite(rec.overrideTotalWorkingDays) &&
      rec.overrideTotalWorkingDays >= 1 &&
      rec.overrideTotalWorkingDays <= 31
        ? Math.round(rec.overrideTotalWorkingDays)
        : null;
    const overrideCurrentWorkingDays =
      typeof rec.overrideCurrentWorkingDays === 'number' &&
      Number.isFinite(rec.overrideCurrentWorkingDays) &&
      rec.overrideCurrentWorkingDays >= 0 &&
      rec.overrideCurrentWorkingDays <= 31
        ? Math.round(rec.overrideCurrentWorkingDays)
        : null;

    const brandSeen = new Set<string>();
    const brandEntries: BackOfficeDailyReportBrandManualEntry[] = [];
    if (Array.isArray(rec.brandEntries)) {
      for (const bRaw of rec.brandEntries.slice(0, 35)) {
        if (!bRaw || typeof bRaw !== 'object') continue;
        const b = bRaw as Partial<BackOfficeDailyReportBrandManualEntry>;
        const brand = (typeof b.brand === 'string' ? b.brand : '')
          .trim()
          .toUpperCase()
          .replace(/^CITROËN$/, 'CITROEN')
          .slice(0, 60);
        if (!brand || brandSeen.has(brand)) continue;
        brandSeen.add(brand);

        const deltaPrevYear = roundSignedCurrency(
          Math.max(-100000000, Math.min(100000000, Number(b.deltaPrevYear) || 0))
        );
        const monthSalesPrevYear = Math.max(
          0,
          Math.min(100000, Math.round(Number(b.monthSalesPrevYear) || 0))
        );
        const prevMonthClosingPrevYear = Math.max(
          0,
          Math.min(1000000, Math.round(Number(b.prevMonthClosingPrevYear) || 0))
        );
        const prevMonthClosingCurrentYearManual =
          b.prevMonthClosingCurrentYearManual !== null &&
          b.prevMonthClosingCurrentYearManual !== undefined &&
          Number.isFinite(Number(b.prevMonthClosingCurrentYearManual))
            ? Math.max(
                0,
                Math.min(1000000, Math.round(Number(b.prevMonthClosingCurrentYearManual)))
              )
            : null;

        brandEntries.push({
          brand,
          deltaPrevYear,
          monthSalesPrevYear,
          prevMonthClosingPrevYear,
          prevMonthClosingCurrentYearManual,
        });
      }
    }

    out.push({
      month,
      workWeekMode,
      overrideTotalWorkingDays,
      overrideCurrentWorkingDays,
      brandEntries,
      updatedAtIso:
        typeof rec.updatedAtIso === 'string' ? rec.updatedAtIso.slice(0, 40) : undefined,
    });
  }
  return out.sort((a, b) => b.month.localeCompare(a.month));
}

export function canEditBackOfficeDailyReportConfig(
  userProfile?: Pick<UserProfileDoc, 'role' | 'email' | 'active'> | null,
  company: BackOfficeSaleCompany = 'PALMUCCI SPA'
): boolean {
  if (!userProfile || !userProfile.active) return false;
  if (isBootstrappedAdminEmail(userProfile.email)) return true;
  if (userProfile.role === 'admin' || userProfile.role === 'titolare') return true;
  return canManageBackOfficeContractsPlatform(userProfile, company);
}

export async function saveBackOfficeDailyReportMonthConfig(
  company: BackOfficeSaleCompany,
  currentCatalog: BackOfficeSalesCatalogDoc,
  monthConfig: BackOfficeDailyReportMonthConfig,
  userProfile: UserProfileDoc
): Promise<void> {
  if (!canEditBackOfficeDailyReportConfig(userProfile, company)) {
    throw new Error(
      'Non hai i permessi per modificare i dati di riferimento del Report Giornaliero.'
    );
  }
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthConfig.month)) {
    throw new Error('Mese di riferimento non valido.');
  }

  const catalogId = getCompanySlug(company);
  const path = `${BO_SALES_CATALOGS_COLLECTION}/${catalogId}`;
  const actorUid = auth.currentUser?.uid || userProfile.uid;
  const actorName =
    (userProfile.displayName || userProfile.email || auth.currentUser?.email || 'Operatore')
      .trim()
      .slice(0, 120) || 'Operatore';

  const existingConfigs = sanitizeDailyReportConfigs(currentCatalog.dailyReportConfigs || []);
  const sanitizedNext = sanitizeDailyReportConfigs([
    { ...monthConfig, updatedAtIso: new Date().toISOString() },
    ...existingConfigs.filter((c) => c.month !== monthConfig.month),
  ]).slice(0, 48);

  const ref = doc(db, BO_SALES_CATALOGS_COLLECTION, catalogId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        dailyReportConfigs: sanitizedNext,
        updatedByUid: actorUid,
        updatedByName: actorName,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        id: catalogId,
        company,
        venditori: [],
        salonisti: [],
        modelli: [],
        dailyReportConfigs: sanitizedNext,
        updatedByUid: actorUid,
        updatedByName: actorName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

export function subscribeBackOfficeSalesCatalog(
  company: BackOfficeSaleCompany,
  onData: (catalog: BackOfficeSalesCatalogDoc) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const catalogId = getCompanySlug(company);
  const ref = doc(db, BO_SALES_CATALOGS_COLLECTION, catalogId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onData(createEmptySalesCatalog(company));
        return;
      }
      const raw = snap.data() as Partial<BackOfficeSalesCatalogDoc>;
      onData({
        id: catalogId,
        company,
        venditori: Array.isArray(raw.venditori)
          ? raw.venditori.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
          : [],
        salonisti: Array.isArray(raw.salonisti)
          ? raw.salonisti.filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
          : [],
        modelli: Array.isArray(raw.modelli) ? raw.modelli : [],
        serviziAccessoriCatalog: Array.isArray(raw.serviziAccessoriCatalog)
          ? raw.serviziAccessoriCatalog
          : [],
        fiFinanziarie: Array.isArray(raw.fiFinanziarie)
          ? raw.fiFinanziarie.filter(
              (v): v is string => typeof v === 'string' && v.trim().length > 0
            )
          : [],
        fiAssicurazioni: Array.isArray(raw.fiAssicurazioni)
          ? raw.fiAssicurazioni.filter(
              (v): v is string => typeof v === 'string' && v.trim().length > 0
            )
          : [],
        fiTariffe: Array.isArray(raw.fiTariffe)
          ? raw.fiTariffe.filter(
              (t): t is BackOfficeCatalogFiTariffaItem =>
                Boolean(
                  t &&
                    typeof t === 'object' &&
                    typeof t.tariffa === 'string' &&
                    t.tariffa.trim().length > 0
                )
            )
          : [],
        fiStellantisMultipliers: getActiveStellantisMultipliers(raw.fiStellantisMultipliers),
        dailyReportConfigs: sanitizeDailyReportConfigs(raw.dailyReportConfigs),
        updatedByUid: raw.updatedByUid || '',
        updatedByName: raw.updatedByName || '',
        updatedAt: raw.updatedAt,
      });
    },
    (err) => {
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.GET, `${BO_SALES_CATALOGS_COLLECTION}/${catalogId}`);
    }
  );
}

export async function saveBackOfficeSalesCatalog(
  company: BackOfficeSaleCompany,
  input: {
    venditori: string[];
    salonisti: string[];
    modelli: BackOfficeCatalogModelItem[];
    serviziAccessoriCatalog?: BackOfficeCatalogAccessoryServiceItem[];
    fiFinanziarie?: string[];
    fiAssicurazioni?: string[];
    fiTariffe?: BackOfficeCatalogFiTariffaItem[];
    fiStellantisMultipliers?: BackOfficeFiStellantisMultiplierItem[];
  },
  userProfile: UserProfileDoc,
  options?: { isFiCatalogUpdate?: boolean }
): Promise<void> {
  const allowed = options?.isFiCatalogUpdate
    ? isFiManagerUser(userProfile)
    : canCreateBackOfficeVendutoForCompany(userProfile, company);
  if (!allowed) {
    throw new Error('Non hai i permessi per aggiornare gli elenchi importati di questa società.');
  }

  const catalogId = getCompanySlug(company);
  const path = `${BO_SALES_CATALOGS_COLLECTION}/${catalogId}`;
  const actorUid = auth.currentUser?.uid || userProfile.uid;
  const actorName =
    (userProfile.displayName || userProfile.email || auth.currentUser?.email || 'Operatore')
      .trim()
      .slice(0, 120) || 'Operatore';

  const uniqueTrimmed = (arr: string[], cap: number) => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of arr) {
      const cleaned = raw.trim().slice(0, 120);
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(cleaned);
      if (out.length >= cap) break;
    }
    return out.sort((a, b) => a.localeCompare(b, 'it'));
  };

  const cleanedModels: BackOfficeCatalogModelItem[] = [];
  const seenModels = new Set<string>();
  for (const m of input.modelli.slice(0, 400)) {
    const marca = (m.marca || '').trim().toUpperCase().slice(0, 60);
    const codiceMvs = (m.codiceMvs || '').trim().toUpperCase().slice(0, 40);
    const modello = (m.modello || '').trim().slice(0, 120);
    const codiceModello = (m.codiceModello || '').trim().toUpperCase().slice(0, 40);
    const allestimento = (m.allestimento || '').trim().slice(0, 120);
    const codiceAllestimento = (m.codiceAllestimento || '').trim().toUpperCase().slice(0, 40);
    if (!codiceMvs && !modello && !codiceModello && !allestimento && !codiceAllestimento) continue;
    const key = `${marca}|${codiceMvs}|${modello.toLowerCase()}|${codiceModello}|${allestimento.toLowerCase()}|${codiceAllestimento}`;
    if (seenModels.has(key)) continue;
    seenModels.add(key);
    cleanedModels.push({
      id: (m.id || `mod_${cleanedModels.length}_${generateRandomAlnum(4)}`).slice(0, 40),
      marca,
      codiceMvs,
      modello,
      codiceModello,
      allestimento,
      codiceAllestimento,
    });
  }

  const cleanedCustomServices: BackOfficeCatalogAccessoryServiceItem[] = [];
  const seenServices = new Set<string>();
  for (const s of (input.serviziAccessoriCatalog || []).slice(0, 100)) {
    const nome = (s.nome || '').trim().slice(0, 120);
    if (!nome) continue;
    const key = nome.toLowerCase();
    if (seenServices.has(key)) continue;
    seenServices.add(key);
    cleanedCustomServices.push({
      id: (s.id || `catsrv_${cleanedCustomServices.length}_${generateRandomAlnum(4)}`).slice(0, 40),
      nome,
      descrizioneDefault: (s.descrizioneDefault || '').trim().slice(0, 200),
      modalitaDefault: s.modalitaDefault === 'OMAGGIO' ? 'OMAGGIO' : 'VENDITA',
      consentiOmaggio: Boolean(s.consentiOmaggio),
      marginePercentualeDefault:
        Math.round(Math.max(0, Math.min(100, Number(s.marginePercentualeDefault) || 0)) * 100) /
        100,
    });
  }

  try {
    const payload: Record<string, unknown> = {
      id: catalogId,
      company,
      venditori: uniqueTrimmed(input.venditori, 200),
      salonisti: uniqueTrimmed(input.salonisti, 200),
      modelli: cleanedModels,
      serviziAccessoriCatalog: cleanedCustomServices,
      updatedByUid: actorUid,
      updatedByName: actorName,
      updatedAt: serverTimestamp(),
    };
    if (input.fiFinanziarie !== undefined) {
      payload.fiFinanziarie = uniqueTrimmed(input.fiFinanziarie, 100).map((f) => f.slice(0, 80));
    }
    if (input.fiAssicurazioni !== undefined) {
      payload.fiAssicurazioni = uniqueTrimmed(input.fiAssicurazioni, 50).map((a) => a.slice(0, 80));
    }
    if (input.fiTariffe !== undefined) {
      const validStrutture: BackOfficeFiStruttura[] = [
        '',
        'LINEARE',
        'DOPPIO_PERIODO',
        'FIDELIZZANTE',
        'LEASING',
        'NOLEGGIO',
      ];
      const cleanedTariffe: BackOfficeCatalogFiTariffaItem[] = [];
      const seenTariffe = new Set<string>();
      for (const item of input.fiTariffe.slice(0, 500)) {
        const tariffa = (item.tariffa || '').trim().slice(0, 80);
        if (!tariffa) continue;
        const finanziaria = (item.finanziaria || '').trim().slice(0, 80);
        const tipoFinanziamento: BackOfficeFiTipoFinanziamento =
          item.tipoFinanziamento === 'CAMPAGNA' || item.tipoFinanziamento === 'STANDARD'
            ? item.tipoFinanziamento
            : '';
        const struttura: BackOfficeFiStruttura =
          item.struttura && validStrutture.includes(item.struttura) ? item.struttura : '';
        const prodotto = (item.prodotto || '').trim().slice(0, 80);
        const rawTasso = Number(item.tasso);
        const tasso =
          Number.isFinite(rawTasso) && rawTasso > 0
            ? Math.round(Math.min(100, rawTasso) * 100) / 100
            : 0;
        const rawRem = Number(item.remunerazionePerc);
        const remunerazionePerc =
          Number.isFinite(rawRem) && rawRem > 0
            ? Math.round(Math.min(100, rawRem) * 100) / 100
            : 0;
        const baseCalcolo: BackOfficeFiRemunerazioneBase =
          item.baseCalcolo === 'CAPITALE_FINANZIATO' || item.baseCalcolo === 'MONTE_INTERESSI'
            ? item.baseCalcolo
            : 'AUTO';
        const rawMese = (item.meseValidita || '').trim();
        const meseValidita = /^\d{4}-\d{2}$/.test(rawMese) ? rawMese : '';

        const key = `${tariffa.toLowerCase()}|${finanziaria.toLowerCase()}|${meseValidita}|${struttura}|${prodotto.toLowerCase()}|${tasso.toFixed(2)}|${remunerazionePerc.toFixed(2)}`;
        if (seenTariffe.has(key)) continue;
        seenTariffe.add(key);
        cleanedTariffe.push({
          id: (item.id || `tar_${cleanedTariffe.length}_${generateRandomAlnum(4)}`).slice(0, 40),
          tariffa,
          finanziaria,
          tipoFinanziamento,
          struttura,
          prodotto,
          tasso,
          remunerazionePerc,
          baseCalcolo,
          meseValidita,
        });
      }
      payload.fiTariffe = cleanedTariffe.sort((a, b) => {
        const fCmp = (a.finanziaria || '').localeCompare(b.finanziaria || '', 'it');
        if (fCmp !== 0) return fCmp;
        const mCmp = (b.meseValidita || '').localeCompare(a.meseValidita || '');
        if (mCmp !== 0) return mCmp;
        const tCmp = a.tariffa.localeCompare(b.tariffa, 'it');
        if (tCmp !== 0) return tCmp;
        return (a.tasso || 0) - (b.tasso || 0);
      });
    }
    if (input.fiStellantisMultipliers !== undefined) {
      const seenMesi = new Set<number>();
      const cleanedMult: BackOfficeFiStellantisMultiplierItem[] = [];
      for (const m of input.fiStellantisMultipliers.slice(0, 24)) {
        const mesi = Math.round(Number(m.mesi) || 0);
        const moltiplicatore = Math.round(Math.max(0, Math.min(10, Number(m.moltiplicatore) || 0)) * 1000) / 1000;
        if (mesi < 1 || mesi > 240 || seenMesi.has(mesi)) continue;
        seenMesi.add(mesi);
        cleanedMult.push({ mesi, moltiplicatore });
      }
      payload.fiStellantisMultipliers =
        cleanedMult.length > 0
          ? cleanedMult.sort((a, b) => a.mesi - b.mesi)
          : [...DEFAULT_FI_STELLANTIS_MULTIPLIERS];
    }
    await setDoc(doc(db, BO_SALES_CATALOGS_COLLECTION, catalogId), payload, { merge: true });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

export async function saveBackOfficeFiFinanziarie(
  company: BackOfficeSaleCompany,
  currentCatalog: BackOfficeSalesCatalogDoc,
  nextFiFinanziarie: string[],
  userProfile: UserProfileDoc
): Promise<void> {
  if (!isFiManagerUser(userProfile)) {
    throw new Error('Solo il profilo F&I Manager può gestire l’elenco delle finanziarie.');
  }
  await saveBackOfficeSalesCatalog(
    company,
    {
      venditori: currentCatalog.venditori || [],
      salonisti: currentCatalog.salonisti || [],
      modelli: currentCatalog.modelli || [],
      serviziAccessoriCatalog: currentCatalog.serviziAccessoriCatalog || [],
      fiFinanziarie: nextFiFinanziarie,
    },
    userProfile,
    { isFiCatalogUpdate: true }
  );
}

export async function saveBackOfficeFiAssicurazioni(
  company: BackOfficeSaleCompany,
  currentCatalog: BackOfficeSalesCatalogDoc,
  nextFiAssicurazioni: string[],
  userProfile: UserProfileDoc
): Promise<void> {
  if (!isFiManagerUser(userProfile)) {
    throw new Error('Solo il profilo F&I Manager può gestire l’elenco delle assicurazioni.');
  }
  await saveBackOfficeSalesCatalog(
    company,
    {
      venditori: currentCatalog.venditori || [],
      salonisti: currentCatalog.salonisti || [],
      modelli: currentCatalog.modelli || [],
      serviziAccessoriCatalog: currentCatalog.serviziAccessoriCatalog || [],
      fiAssicurazioni: nextFiAssicurazioni,
    },
    userProfile,
    { isFiCatalogUpdate: true }
  );
}

export async function saveBackOfficeFiTariffe(
  company: BackOfficeSaleCompany,
  currentCatalog: BackOfficeSalesCatalogDoc,
  nextFiTariffe: BackOfficeCatalogFiTariffaItem[],
  userProfile: UserProfileDoc
): Promise<void> {
  if (!isFiManagerUser(userProfile)) {
    throw new Error('Solo il profilo F&I Manager può importare o gestire le tariffe finanziarie.');
  }
  await saveBackOfficeSalesCatalog(
    company,
    {
      venditori: currentCatalog.venditori || [],
      salonisti: currentCatalog.salonisti || [],
      modelli: currentCatalog.modelli || [],
      serviziAccessoriCatalog: currentCatalog.serviziAccessoriCatalog || [],
      fiTariffe: nextFiTariffe,
    },
    userProfile,
    { isFiCatalogUpdate: true }
  );
}

export async function saveBackOfficeFiTariffeAndFinanziarie(
  company: BackOfficeSaleCompany,
  currentCatalog: BackOfficeSalesCatalogDoc,
  nextFiTariffe: BackOfficeCatalogFiTariffaItem[],
  additionalFinanziarie: string[],
  userProfile: UserProfileDoc
): Promise<void> {
  if (!isFiManagerUser(userProfile)) {
    throw new Error('Solo il profilo F&I Manager può importare o gestire listini e finanziarie.');
  }
  const existingFin = Array.isArray(currentCatalog.fiFinanziarie)
    ? [...currentCatalog.fiFinanziarie]
    : [];
  const seen = new Set(existingFin.map((f) => f.trim().toLowerCase()));
  for (const candidate of [
    ...additionalFinanziarie,
    ...nextFiTariffe.map((t) => t.finanziaria || ''),
  ]) {
    const clean = candidate.trim().slice(0, 80);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      existingFin.push(clean);
    }
  }
  await saveBackOfficeSalesCatalog(
    company,
    {
      venditori: currentCatalog.venditori || [],
      salonisti: currentCatalog.salonisti || [],
      modelli: currentCatalog.modelli || [],
      serviziAccessoriCatalog: currentCatalog.serviziAccessoriCatalog || [],
      fiFinanziarie: existingFin,
      fiTariffe: nextFiTariffe,
    },
    userProfile,
    { isFiCatalogUpdate: true }
  );
}

export async function saveBackOfficeFiStellantisMultipliers(
  company: BackOfficeSaleCompany,
  currentCatalog: BackOfficeSalesCatalogDoc,
  nextMultipliers: BackOfficeFiStellantisMultiplierItem[],
  userProfile: UserProfileDoc
): Promise<void> {
  if (!isFiManagerUser(userProfile)) {
    throw new Error(
      'Solo il profilo F&I Manager può modificare i moltiplicatori durata Stellantis.'
    );
  }
  await saveBackOfficeSalesCatalog(
    company,
    {
      venditori: currentCatalog.venditori || [],
      salonisti: currentCatalog.salonisti || [],
      modelli: currentCatalog.modelli || [],
      serviziAccessoriCatalog: currentCatalog.serviziAccessoriCatalog || [],
      fiStellantisMultipliers: nextMultipliers,
    },
    userProfile,
    { isFiCatalogUpdate: true }
  );
}

export type FiTariffeMergeMode =
  | 'merge'
  | 'replace_finanziaria'
  | 'replace_finanziaria_month'
  | 'replace_month'
  | 'replace';

export function mergeFiTariffeCatalog(
  existing: BackOfficeCatalogFiTariffaItem[],
  incoming: BackOfficeCatalogFiTariffaItem[],
  mode: FiTariffeMergeMode,
  targetMonth = '',
  targetFinanziaria = ''
): BackOfficeCatalogFiTariffaItem[] {
  if (mode === 'replace') {
    return incoming;
  }
  const cleanTargetMonth = /^\d{4}-\d{2}$/.test(targetMonth.trim()) ? targetMonth.trim() : '';
  const cleanTargetFin = targetFinanziaria.trim().toLowerCase();

  if (mode === 'replace_finanziaria' && cleanTargetFin) {
    const kept = existing.filter(
      (item) => (item.finanziaria || '').trim().toLowerCase() !== cleanTargetFin
    );
    return [...kept, ...incoming];
  }

  if (mode === 'replace_finanziaria_month' && cleanTargetFin && cleanTargetMonth) {
    const kept = existing.filter(
      (item) =>
        !(
          (item.finanziaria || '').trim().toLowerCase() === cleanTargetFin &&
          (item.meseValidita || '').trim() === cleanTargetMonth
        )
    );
    const taggedIncoming = incoming.map((item) => ({
      ...item,
      meseValidita: item.meseValidita || cleanTargetMonth,
    }));
    return [...kept, ...taggedIncoming];
  }

  if (mode === 'replace_month' && cleanTargetMonth) {
    const kept = existing.filter((item) => (item.meseValidita || '').trim() !== cleanTargetMonth);
    const taggedIncoming = incoming.map((item) => ({
      ...item,
      meseValidita: item.meseValidita || cleanTargetMonth,
    }));
    return [...kept, ...taggedIncoming];
  }

  // Smart upsert: preserves rows that share tariffa code with distinct % or tasso
  const keyOf = (item: BackOfficeCatalogFiTariffaItem) =>
    `${item.tariffa.trim().toLowerCase()}|${(item.finanziaria || '').trim().toLowerCase()}|${(item.meseValidita || '').trim()}|${item.struttura || ''}|${(item.prodotto || '').trim().toLowerCase()}|${(item.tasso || 0).toFixed(2)}|${(item.remunerazionePerc || 0).toFixed(2)}`;

  const byKey = new Map<string, BackOfficeCatalogFiTariffaItem>();
  for (const item of existing) {
    byKey.set(keyOf(item), item);
  }
  for (const item of incoming) {
    const k = keyOf(item);
    const prev = byKey.get(k);
    byKey.set(k, prev ? { ...prev, ...item, id: prev.id } : item);
  }
  return Array.from(byKey.values());
}

// Verified starter lists matching the user's uploaded tariff tables
export const BO_FI_PRESET_STELLANTIS_ROWS: { tariffa: string; remunerazionePerc: number }[] = [
  { tariffa: 'BV-NCL00', remunerazionePerc: 7.7 },
  { tariffa: 'BB-NCL01', remunerazionePerc: 8.7 },
  { tariffa: 'BH-NCL02', remunerazionePerc: 9.7 },
  { tariffa: 'BI-NCL03', remunerazionePerc: 10.7 },
  { tariffa: 'BJ-NCL04', remunerazionePerc: 11.7 },
  { tariffa: 'BS-NCL00S', remunerazionePerc: 8.7 },
  { tariffa: 'BK-NCL05', remunerazionePerc: 12.7 },
  { tariffa: 'BL-NCL06', remunerazionePerc: 13.7 },
  { tariffa: 'BM-NCL07', remunerazionePerc: 14.7 },
  { tariffa: 'BN-NCL08', remunerazionePerc: 15.7 },
  { tariffa: 'RF-NCL00', remunerazionePerc: 7.7 },
  { tariffa: 'RF-NCL01', remunerazionePerc: 8.7 },
  { tariffa: 'RF-NCL02', remunerazionePerc: 9.7 },
  { tariffa: 'RF-NCL03', remunerazionePerc: 10.7 },
  { tariffa: 'RF-NCL04', remunerazionePerc: 11.7 },
  { tariffa: 'RF-NCL00S', remunerazionePerc: 8.7 },
  { tariffa: 'CO-NCL00', remunerazionePerc: 7.7 },
  { tariffa: 'UY-NCL00', remunerazionePerc: 7.7 },
  { tariffa: 'UY-NCL01', remunerazionePerc: 8.7 },
  { tariffa: 'U4-NCL04', remunerazionePerc: 11.7 },
  { tariffa: 'RH-NCL00S', remunerazionePerc: 8.7 },
  { tariffa: 'BO-NCL09', remunerazionePerc: 16.7 },
];

export const BO_FI_PRESET_AGOS_ROWS: {
  tariffa: string;
  remunerazionePerc: number;
  tasso: number;
}[] = [
  { tariffa: 'U9<', remunerazionePerc: 15.0, tasso: 7.75 },
  { tariffa: 'U9/', remunerazionePerc: 17.0, tasso: 8.25 },
  { tariffa: 'U9I', remunerazionePerc: 23.0, tasso: 8.75 },
  { tariffa: 'U9K', remunerazionePerc: 26.0, tasso: 9.25 },
  { tariffa: 'U9O', remunerazionePerc: 30.0, tasso: 9.75 },
  { tariffa: 'U9Q', remunerazionePerc: 33.0, tasso: 10.25 },
  { tariffa: 'U9W', remunerazionePerc: 36.0, tasso: 10.75 },
  { tariffa: 'M 2', remunerazionePerc: 39.0, tasso: 11.45 },
  { tariffa: 'M 0', remunerazionePerc: 40.0, tasso: 11.95 },
  { tariffa: 'K.J', remunerazionePerc: 36.0, tasso: 11.95 },
  { tariffa: 'XWR', remunerazionePerc: 25.0, tasso: 9.95 },
  { tariffa: 'XWT', remunerazionePerc: 30.0, tasso: 10.95 },
  { tariffa: 'XWX', remunerazionePerc: 40.0, tasso: 12.95 },
  { tariffa: 'B.<', remunerazionePerc: 25.0, tasso: 10.45 },
  { tariffa: '<.Z', remunerazionePerc: 30.0, tasso: 11.45 },
  { tariffa: '.GZ', remunerazionePerc: 35.0, tasso: 12.5 },
  { tariffa: '.AF', remunerazionePerc: 38.0, tasso: 12.95 },
  { tariffa: '.GY', remunerazionePerc: 40.0, tasso: 13.5 },
];

export const BO_FI_PRESET_FS_ROWS: {
  tariffa: string;
  remunerazionePerc: number;
  tasso: number;
}[] = [
  { tariffa: 'FS10645', remunerazionePerc: 11.0, tasso: 6.45 },
  { tariffa: 'FS10695', remunerazionePerc: 17.0, tasso: 6.95 },
  { tariffa: 'FS10745', remunerazionePerc: 22.0, tasso: 7.45 },
  { tariffa: 'FS10795', remunerazionePerc: 25.5, tasso: 7.95 },
  { tariffa: 'FS10845', remunerazionePerc: 29.5, tasso: 8.45 },
  { tariffa: 'FS10895', remunerazionePerc: 33.0, tasso: 8.95 },
  { tariffa: 'FS10945', remunerazionePerc: 35.5, tasso: 9.45 },
  { tariffa: 'FS10995', remunerazionePerc: 38.5, tasso: 9.95 },
  { tariffa: 'FS11015', remunerazionePerc: 39.5, tasso: 10.15 },
  { tariffa: 'FS10745', remunerazionePerc: 13.0, tasso: 7.45 },
  { tariffa: 'FS10795', remunerazionePerc: 18.0, tasso: 7.95 },
  { tariffa: 'FS10845', remunerazionePerc: 22.0, tasso: 8.45 },
  { tariffa: 'FS10895', remunerazionePerc: 26.0, tasso: 8.95 },
  { tariffa: 'FS10945', remunerazionePerc: 29.5, tasso: 9.45 },
  { tariffa: 'FS10995', remunerazionePerc: 32.5, tasso: 9.95 },
  { tariffa: 'FS11045', remunerazionePerc: 35.0, tasso: 10.45 },
  { tariffa: 'FS11090', remunerazionePerc: 37.5, tasso: 10.9 },
  { tariffa: 'FS10650', remunerazionePerc: 11.0, tasso: 6.5 },
  { tariffa: 'FS10700', remunerazionePerc: 17.0, tasso: 7.0 },
  { tariffa: 'FS10750', remunerazionePerc: 22.0, tasso: 7.5 },
  { tariffa: 'FS10800', remunerazionePerc: 25.5, tasso: 8.0 },
  { tariffa: 'FS10850', remunerazionePerc: 29.5, tasso: 8.5 },
  { tariffa: 'FS10900', remunerazionePerc: 33.0, tasso: 9.0 },
  { tariffa: 'FS10950', remunerazionePerc: 35.5, tasso: 9.5 },
  { tariffa: 'FS11000', remunerazionePerc: 38.5, tasso: 10.0 },
];

export function buildPresetFiTariffeItems(
  preset: 'STELLANTIS' | 'AGOS' | 'FS',
  finanziariaName: string,
  meseValidita = ''
): BackOfficeCatalogFiTariffaItem[] {
  const cleanFin = finanziariaName.trim().slice(0, 80);
  const cleanMese = /^\d{4}-\d{2}$/.test(meseValidita.trim()) ? meseValidita.trim() : '';

  if (preset === 'STELLANTIS') {
    return BO_FI_PRESET_STELLANTIS_ROWS.map((r, idx) => ({
      id: `tar_st_${idx}_${generateRandomAlnum(4)}`,
      tariffa: r.tariffa,
      finanziaria: cleanFin || 'STELLANTIS',
      tipoFinanziamento: 'STANDARD',
      struttura: '',
      prodotto: '',
      tasso: 0,
      remunerazionePerc: r.remunerazionePerc,
      baseCalcolo: 'CAPITALE_FINANZIATO',
      meseValidita: cleanMese,
    }));
  }

  const source = preset === 'AGOS' ? BO_FI_PRESET_AGOS_ROWS : BO_FI_PRESET_FS_ROWS;
  return source.map((r, idx) => ({
    id: `tar_${preset.toLowerCase()}_${idx}_${generateRandomAlnum(4)}`,
    tariffa: r.tariffa,
    finanziaria: cleanFin || (preset === 'AGOS' ? 'AGOS' : 'FINDOMESTIC'),
    tipoFinanziamento: 'STANDARD',
    struttura: '',
    prodotto: '',
    tasso: r.tasso,
    remunerazionePerc: r.remunerazionePerc,
    baseCalcolo: 'MONTE_INTERESSI',
    meseValidita: cleanMese,
  }));
}

function sanitizeExcelSheetName(raw: string, usedNames: Set<string>): string {
  const base = raw
    .replace(/[\\/?*[\]:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 28) || 'Listino';
  let name = base;
  let n = 2;
  while (usedNames.has(name.toLowerCase())) {
    name = `${base.slice(0, 24)} ${n}`;
    n += 1;
  }
  usedNames.add(name.toLowerCase());
  return name;
}

export function downloadFiTariffeImportTemplateExcel(
  company: BackOfficeSaleCompany,
  finanziariaName?: string
): void {
  const wb = XLSX.utils.book_new();
  const usedNames = new Set<string>();

  if (finanziariaName && finanziariaName.trim()) {
    const cleanFin = finanziariaName.trim();
    const stellantis = isStellantisFinanziaria(cleanFin);
    const rows = stellantis
      ? BO_FI_PRESET_STELLANTIS_ROWS.slice(0, 6).map((r) => ({
          TARIFFA: r.tariffa,
          'PROVVIGIONI SU CAPITALE FINANZIATO': r.remunerazionePerc,
        }))
      : BO_FI_PRESET_AGOS_ROWS.slice(0, 6).map((r) => ({
          TARIFFE: r.tariffa,
          'PROVVIGIONI SU MONTE INTERESSI': r.remunerazionePerc,
          TASSO: r.tasso,
        }));
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, sanitizeExcelSheetName(cleanFin, usedNames));
    const finSlug = cleanFin.replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '') || 'Finanziaria';
    XLSX.writeFile(wb, `Modello_Listino_${finSlug}_${getCompanySlug(company)}.xlsx`);
    return;
  }

  // Multi-sheet workbook matching the user's exact spreadsheets (1 sheet per Finanziaria)
  const wsStellantis = XLSX.utils.json_to_sheet(
    BO_FI_PRESET_STELLANTIS_ROWS.slice(0, 8).map((r) => ({
      TARIFFA: r.tariffa,
      'PROVVIGIONI SU CAPITALE FINANZIATO': r.remunerazionePerc,
    }))
  );
  XLSX.utils.book_append_sheet(wb, wsStellantis, sanitizeExcelSheetName('STELLANTIS', usedNames));

  const wsAgos = XLSX.utils.json_to_sheet(
    BO_FI_PRESET_AGOS_ROWS.slice(0, 8).map((r) => ({
      TARIFFE: r.tariffa,
      'PROVVIGIONI SU MONTE INTERESSI': r.remunerazionePerc,
      TASSO: r.tasso,
    }))
  );
  XLSX.utils.book_append_sheet(wb, wsAgos, sanitizeExcelSheetName('AGOS', usedNames));

  XLSX.writeFile(wb, `Modello_Listini_Finanziarie_${getCompanySlug(company)}.xlsx`);
}

export function exportFiTariffeToExcel(
  company: BackOfficeSaleCompany,
  tariffe: BackOfficeCatalogFiTariffaItem[],
  filterFinanziaria?: string
): void {
  const wb = XLSX.utils.book_new();
  const usedNames = new Set<string>();
  const scoped =
    filterFinanziaria && filterFinanziaria.trim()
      ? tariffe.filter(
          (t) => (t.finanziaria || '').trim().toLowerCase() === filterFinanziaria.trim().toLowerCase()
        )
      : tariffe;

  if (scoped.length === 0) {
    const ws = XLSX.utils.json_to_sheet([{ Messaggio: 'Nessuna tariffa in archivio' }]);
    XLSX.utils.book_append_sheet(wb, ws, 'Listini FI');
  } else {
    // Group by Finanziaria -> one Excel sheet per Finanziaria using exact matching columns
    const byFin = new Map<string, BackOfficeCatalogFiTariffaItem[]>();
    for (const t of scoped) {
      const finLabel = (t.finanziaria || '').trim() || 'Generiche';
      const arr = byFin.get(finLabel) || [];
      arr.push(t);
      byFin.set(finLabel, arr);
    }

    for (const [finLabel, list] of byFin.entries()) {
      const isCapFin =
        isStellantisFinanziaria(finLabel) ||
        list.every((i) => i.baseCalcolo === 'CAPITALE_FINANZIATO');
      const rows = list.map((t) =>
        isCapFin
          ? {
              TARIFFA: t.tariffa,
              'PROVVIGIONI SU CAPITALE FINANZIATO': t.remunerazionePerc ?? 0,
              TASSO: t.tasso ?? 0,
              'Mese Validità (AAAA-MM)': t.meseValidita || '',
            }
          : {
              TARIFFE: t.tariffa,
              'PROVVIGIONI SU MONTE INTERESSI': t.remunerazionePerc ?? 0,
              TASSO: t.tasso ?? 0,
              'Mese Validità (AAAA-MM)': t.meseValidita || '',
            }
      );
      const ws = XLSX.utils.json_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, sanitizeExcelSheetName(finLabel, usedNames));
    }
  }

  const today = new Date().toISOString().slice(0, 10);
  const finSlug =
    filterFinanziaria && filterFinanziaria.trim()
      ? `_${filterFinanziaria.trim().replace(/[^a-zA-Z0-9]+/g, '_')}`
      : '';
  XLSX.writeFile(wb, `Listini_FI${finSlug}_${getCompanySlug(company)}_${today}.xlsx`);
}

function normalizeFiStrutturaFromImport(raw: string): BackOfficeFiStruttura {
  const clean = raw
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
  if (!clean) return '';
  if (clean.includes('LINEAR')) return 'LINEARE';
  if (clean.includes('DOPPIO') || clean.includes('STEP') || clean.includes('MAXIRATA')) {
    return 'DOPPIO_PERIODO';
  }
  if (clean.includes('FIDEL')) return 'FIDELIZZANTE';
  if (clean.includes('LEAS')) return 'LEASING';
  if (clean.includes('NOLEG') || clean.includes('NLT')) return 'NOLEGGIO';
  return '';
}

function normalizeFiTipoFromImport(raw: string): BackOfficeFiTipoFinanziamento {
  const clean = raw.trim().toUpperCase();
  if (!clean) return '';
  if (clean.includes('CAMP') || clean.includes('PROMO')) return 'CAMPAGNA';
  if (clean.includes('STAND') || clean.includes('ORD')) return 'STANDARD';
  return '';
}

function normalizeFiBaseCalcoloFromImport(raw: string): BackOfficeFiRemunerazioneBase {
  const clean = raw
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_-]+/g, ' ');
  if (!clean) return 'AUTO';
  if (clean.includes('CAPITAL') || clean.includes('STELLANTIS') || clean.includes('FINANZIAT')) {
    return 'CAPITALE_FINANZIATO';
  }
  if (clean.includes('MONTE') || clean.includes('INTERESS')) {
    return 'MONTE_INTERESSI';
  }
  return 'AUTO';
}

function normalizeMonthFromImport(raw: unknown): string {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}`;
  }
  const str = String(raw ?? '').trim();
  if (!str) return '';
  const ym = str.match(/^(\d{4})[-/](\d{1,2})/);
  if (ym) {
    const monthNum = Number(ym[2]);
    if (monthNum >= 1 && monthNum <= 12) {
      return `${ym[1]}-${String(monthNum).padStart(2, '0')}`;
    }
  }
  const my = str.match(/^(\d{1,2})[-/](\d{4})$/);
  if (my) {
    const monthNum = Number(my[1]);
    if (monthNum >= 1 && monthNum <= 12) {
      return `${my[2]}-${String(monthNum).padStart(2, '0')}`;
    }
  }
  return '';
}

function parseExcelTassoPercent(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    if (raw <= 0) return 0;
    // Excel percentage formatted cells (e.g. 11,00% or 6,45%) arrive as decimals < 1 (0.11, 0.0645)
    const val = raw > 0 && raw < 1 ? raw * 100 : raw;
    return Math.round(Math.min(100, val) * 100) / 100;
  }
  const str = String(raw ?? '')
    .trim()
    .replace('%', '')
    .replace(',', '.')
    .trim();
  if (!str) return 0;
  const n = Number(str);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(Math.min(100, n) * 100) / 100;
}

function isGenericSheetName(name: string): boolean {
  const norm = name.trim().toLowerCase();
  return (
    !norm ||
    /^foglio\s*\d*$/.test(norm) ||
    /^sheet\s*\d*$/.test(norm) ||
    norm === 'tariffe' ||
    norm === 'tariffe fi' ||
    norm === 'listino' ||
    norm === 'listini' ||
    norm === 'listini fi'
  );
}

export interface ParsedFiTariffeExcelSheetSummary {
  sheetName: string;
  finanziariaAssigned: string;
  count: number;
  detectedBase: BackOfficeFiRemunerazioneBase;
}

export interface ParsedFiTariffeExcelResult {
  items: BackOfficeCatalogFiTariffaItem[];
  sheets: ParsedFiTariffeExcelSheetSummary[];
}

export async function parseFiTariffeFromExcel(
  file: File,
  options:
    | string
    | {
        defaultMeseValidita?: string;
        forceFinanziaria?: string;
        useSheetNamesAsFinanziaria?: boolean;
      } = {}
): Promise<ParsedFiTariffeExcelResult> {
  const opts =
    typeof options === 'string' ? { defaultMeseValidita: options } : options || {};
  const cleanDefaultMonth =
    opts.defaultMeseValidita && /^\d{4}-\d{2}$/.test(opts.defaultMeseValidita.trim())
      ? opts.defaultMeseValidita.trim()
      : '';
  const forcedFin = (opts.forceFinanziaria || '').trim().slice(0, 80);
  const useSheetNames = Boolean(opts.useSheetNamesAsFinanziaria);

  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheetNamesToParse =
    forcedFin && !useSheetNames ? wb.SheetNames.slice(0, 1) : wb.SheetNames;

  const allItems: BackOfficeCatalogFiTariffaItem[] = [];
  const sheetsSummary: ParsedFiTariffeExcelSheetSummary[] = [];

  for (let sIdx = 0; sIdx < sheetNamesToParse.length; sIdx += 1) {
    const sheetName = sheetNamesToParse[sIdx];
    const sheet = wb.Sheets[sheetName];
    if (!sheet) continue;

    const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '' });
    if (matrix.length === 0) continue;

    const firstRowIdx = matrix.findIndex(
      (r) => Array.isArray(r) && r.some((cell) => String(cell ?? '').trim().length > 0)
    );
    if (firstRowIdx < 0) continue;

    const headerCells = (matrix[firstRowIdx] || []).map((c) =>
      String(c ?? '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
    );

    const knownHeaderWords = [
      'tariffa',
      'tariffe',
      'codice tariffa',
      'cod tariffa',
      'cod. tariffa',
      'nome tariffa',
      'codice',
      'descrizione',
      'finanziaria',
      'tipo',
      'tipo finanziamento',
      'struttura',
      'prodotto',
      'tasso',
      'tasso (%)',
      'tasso %',
      'tan',
      'remunerazione',
      'remunerazione (%)',
      'remunerativita',
      'provvigione',
      'provvigioni',
      'provvigione (%)',
    ];

    const hasRecognizedHeaders = headerCells.some((h) =>
      knownHeaderWords.some(
        (kw) =>
          h === kw ||
          h.includes('tariff') ||
          h.includes('tasso') ||
          h.includes('remuner') ||
          h.includes('provvig') ||
          h === 'tan'
      )
    );

    const sheetFinName =
      forcedFin ||
      (useSheetNames && !isGenericSheetName(sheetName) ? sheetName.trim().slice(0, 80) : '');

    let sheetCount = 0;
    let sheetDetectedBase: BackOfficeFiRemunerazioneBase =
      sheetFinName && isStellantisFinanziaria(sheetFinName)
        ? 'CAPITALE_FINANZIATO'
        : sheetFinName
          ? 'MONTE_INTERESSI'
          : 'AUTO';

    if (!hasRecognizedHeaders) {
      for (let i = firstRowIdx; i < matrix.length; i += 1) {
        const row = matrix[i];
        if (!Array.isArray(row)) continue;
        const tariffa = String(row[0] ?? '').trim().slice(0, 80);
        if (!tariffa) continue;
        const colB = row.length > 1 ? parseExcelTassoPercent(row[1]) : 0;
        const colC = row.length > 2 ? parseExcelTassoPercent(row[2]) : 0;
        allItems.push({
          id: `tar_imp_${sIdx}_${i}_${generateRandomAlnum(4)}`,
          tariffa,
          finanziaria: sheetFinName,
          tipoFinanziamento: '',
          struttura: '',
          prodotto: '',
          tasso: colC,
          remunerazionePerc: colB,
          baseCalcolo: sheetDetectedBase,
          meseValidita: cleanDefaultMonth,
        });
        sheetCount += 1;
      }
      if (sheetCount > 0) {
        sheetsSummary.push({
          sheetName,
          finanziariaAssigned: sheetFinName,
          count: sheetCount,
          detectedBase: sheetDetectedBase,
        });
      }
      continue;
    }

    const findColIdx = (exactCandidates: string[], partialCandidates: string[]): number => {
      for (const cand of exactCandidates) {
        const idx = headerCells.findIndex((h) => h === cand);
        if (idx >= 0) return idx;
      }
      for (const cand of partialCandidates) {
        const idx = headerCells.findIndex((h) => h.includes(cand));
        if (idx >= 0) return idx;
      }
      return -1;
    };

    const tariffaCol = findColIdx(
      [
        'tariffa',
        'tariffe',
        'codice tariffa',
        'cod. tariffa',
        'cod tariffa',
        'nome tariffa',
        'codice',
        'descrizione',
      ],
      ['tariff', 'codice', 'descriz']
    );
    const finCol = findColIdx(['finanziaria', 'istituto', 'banca'], ['finanziar', 'istitut']);
    const tipoCol = findColIdx(['tipo finanziamento', 'tipo'], ['tipo']);
    const strutturaCol = findColIdx(['struttura', 'formula'], ['struttur', 'formul']);
    const prodottoCol = findColIdx(['prodotto', 'nome prodotto', 'piano'], ['prodott']);
    const tassoCol = findColIdx(
      ['tasso (%)', 'tasso %', 'tasso', 'tan', 'tan %', 'tan (%)'],
      ['tasso', 'tan']
    );
    const remCol = findColIdx(
      [
        'provvigioni su capitale finanziato',
        'provvigioni su monte interessi',
        'provvigione su capitale finanziato',
        'provvigione su monte interessi',
        'remunerazione (%)',
        'remunerazione %',
        'remunerazione',
        'remunerativita (%)',
        'remunerativita %',
        'remunerativita',
        'provvigione (%)',
        'provvigione %',
        'provvigione',
        'provvigioni',
        '% remunerazione',
        '% provvigione',
      ],
      ['provvig', 'remuner', 'commiss']
    );
    const baseCol = findColIdx(['base calcolo', 'base', 'calcolo', 'regola'], ['base', 'calcol']);
    const meseCol = findColIdx(
      ['mese validita (aaaa-mm)', 'mese validita', 'mese', 'validita', 'periodo'],
      ['mese', 'validit', 'period']
    );

    // Infer calculation rule directly from the commission column header (matches the user's exact spreadsheets)
    const remHeaderText = remCol >= 0 ? headerCells[remCol] || '' : '';
    let headerInferredBase: BackOfficeFiRemunerazioneBase = sheetDetectedBase;
    if (remHeaderText.includes('capitale') || remHeaderText.includes('finanziat')) {
      headerInferredBase = 'CAPITALE_FINANZIATO';
    } else if (remHeaderText.includes('monte') || remHeaderText.includes('interess')) {
      headerInferredBase = 'MONTE_INTERESSI';
    }
    sheetDetectedBase = headerInferredBase;

    const effectiveTariffaCol = tariffaCol >= 0 ? tariffaCol : 0;

    for (let i = firstRowIdx + 1; i < matrix.length; i += 1) {
      const row = matrix[i];
      if (!Array.isArray(row)) continue;
      const tariffa = String(row[effectiveTariffaCol] ?? '').trim().slice(0, 80);
      if (!tariffa) continue;

      const rowFin = finCol >= 0 ? String(row[finCol] ?? '').trim().slice(0, 80) : '';
      const finanziaria = forcedFin || rowFin || sheetFinName;
      const tipoFinanziamento =
        tipoCol >= 0 ? normalizeFiTipoFromImport(String(row[tipoCol] ?? '')) : '';
      const struttura =
        strutturaCol >= 0 ? normalizeFiStrutturaFromImport(String(row[strutturaCol] ?? '')) : '';
      let prodotto =
        prodottoCol >= 0 ? String(row[prodottoCol] ?? '').trim().toUpperCase().slice(0, 80) : '';
      if (struttura === 'LINEARE' && !prodotto) {
        prodotto = 'CLASSICO';
      }
      const tasso = tassoCol >= 0 ? parseExcelTassoPercent(row[tassoCol]) : 0;
      const remunerazionePerc = remCol >= 0 ? parseExcelTassoPercent(row[remCol]) : 0;
      const rowBase =
        baseCol >= 0 ? normalizeFiBaseCalcoloFromImport(String(row[baseCol] ?? '')) : 'AUTO';
      const baseCalcolo: BackOfficeFiRemunerazioneBase =
        rowBase !== 'AUTO' ? rowBase : headerInferredBase;
      const parsedMonth = meseCol >= 0 ? normalizeMonthFromImport(row[meseCol]) : '';

      allItems.push({
        id: `tar_imp_${sIdx}_${i}_${generateRandomAlnum(4)}`,
        tariffa,
        finanziaria,
        tipoFinanziamento,
        struttura,
        prodotto,
        tasso,
        remunerazionePerc,
        baseCalcolo,
        meseValidita: parsedMonth || cleanDefaultMonth,
      });
      sheetCount += 1;
    }

    if (sheetCount > 0) {
      sheetsSummary.push({
        sheetName,
        finanziariaAssigned: sheetFinName || (finCol >= 0 ? 'Da colonna Excel' : ''),
        count: sheetCount,
        detectedBase: sheetDetectedBase,
      });
    }
  }

  return {
    items: allItems.slice(0, 500),
    sheets: sheetsSummary,
  };
}

export function downloadModelsImportTemplateExcel(company: BackOfficeSaleCompany): void {
  const sampleRows = [
    {
      Brand: company === 'PALMUCCI SPA' ? 'FIAT' : 'VOLVO',
      'Codice MVS': '3191A23',
      Modello: company === 'PALMUCCI SPA' ? 'Panda' : 'EX30',
      'Codice Modello': '319',
      Allestimento: company === 'PALMUCCI SPA' ? 'Pandina 1.0 Hybrid' : 'Ultra Single Motor',
      'Codice Allestimento': '1A2',
    },
  ];
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(sampleRows);
  XLSX.utils.book_append_sheet(wb, ws, 'Modelli e Codici');
  XLSX.writeFile(wb, `Modello_Import_Codici_Veicoli_${getCompanySlug(company)}.xlsx`);
}

export async function parseSimpleNamesFromExcel(file: File): Promise<string[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });
  const out: string[] = [];
  const headerKeywords = new Set([
    'nome',
    'venditore',
    'venditori',
    'salonista',
    'salonisti',
    'mediatore',
    'ragione sociale',
    'nominativo',
  ]);
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (!Array.isArray(row) || row.length === 0) continue;
    const first = String(row[0] ?? '').trim();
    if (!first) continue;
    if (i === 0 && headerKeywords.has(first.toLowerCase())) continue;
    out.push(first.slice(0, 120));
  }
  return out;
}

export async function parseModelsFromExcel(file: File): Promise<BackOfficeCatalogModelItem[]> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return [];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  const out: BackOfficeCatalogModelItem[] = [];

  const pick = (row: Record<string, unknown>, candidates: string[]): string => {
    const keys = Object.keys(row);
    for (const cand of candidates) {
      const found = keys.find((k) => k.trim().toLowerCase() === cand);
      if (found && String(row[found] ?? '').trim()) {
        return String(row[found]).trim();
      }
    }
    for (const cand of candidates) {
      const found = keys.find((k) => k.trim().toLowerCase().includes(cand));
      if (found && String(row[found] ?? '').trim()) {
        return String(row[found]).trim();
      }
    }
    return '';
  };

  rows.forEach((row, idx) => {
    const marca = pick(row, ['marca', 'brand']).toUpperCase().slice(0, 60);
    const codiceMvs = pick(row, ['codice mvs', 'cod. mvs', 'codice_mvs', 'codmvs', 'mvs'])
      .toUpperCase()
      .slice(0, 40);
    const modello = pick(row, ['modello', 'nome modello', 'descrizione modello', 'model']).slice(
      0,
      120
    );
    const codiceModello = pick(row, [
      'codice modello',
      'cod. modello',
      'codice_modello',
      'codmodello',
      'codice',
    ])
      .toUpperCase()
      .slice(0, 40);
    const allestimento = pick(row, ['allestimento', 'versione', 'trim']).slice(0, 120);
    const codiceAllestimento = pick(row, [
      'codice allestimento',
      'cod. allestimento',
      'codice_allestimento',
      'codallestimento',
      'cod. allest.',
      'codice versione',
    ])
      .toUpperCase()
      .slice(0, 40);

    if (!codiceMvs && !modello && !codiceModello && !allestimento && !codiceAllestimento) return;
    out.push({
      id: `imp_${idx}_${generateRandomAlnum(4)}`,
      marca,
      codiceMvs,
      modello,
      codiceModello,
      allestimento,
      codiceAllestimento,
    });
  });

  return out;
}

// ============================================================================
// Firestore CRUD — Back Office Sales
// ============================================================================

export function subscribeBackOfficeSales(
  company: BackOfficeSaleCompany,
  onData: (sales: BackOfficeSaleDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, BO_SALES_COLLECTION),
    where('company', '==', company),
    limit(300)
  );

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => {
          const data = d.data() as BackOfficeSaleDoc;
          return {
            ...data,
            venditoreNome: canonicalizeSellerName(data.venditoreNome),
          };
        })
        .sort((a, b) => {
          const dateCmp = (b.dataContratto || '').localeCompare(a.dataContratto || '');
          if (dateCmp !== 0) return dateCmp;
          return getTimestampMillis(b.createdAt) - getTimestampMillis(a.createdAt);
        });
      onData(items);
    },
    (err) => {
      if (onError) onError(err);
      handleFirestoreError(err, OperationType.LIST, BO_SALES_COLLECTION);
    }
  );
}

function buildValidatedPayload(
  draft: BackOfficeSaleDraft,
  options?: { allowKm0Campaigns?: boolean }
) {
  const meta = BO_SALE_COMPANY_META[draft.company];
  if (!meta) {
    throw new Error('Società non valida: sono consentite solo PALMUCCI SPA e NUOVA 4M SRL.');
  }

  const dataContratto = cleanDateString(draft.dataContratto);
  if (!dataContratto) {
    throw new Error('Inserisci una data contratto valida (YYYY-MM-DD).');
  }

  const clienteNome = draft.clienteNome.trim().slice(0, 140);
  if (!clienteNome) {
    throw new Error('Inserisci Cognome e Nome del cliente.');
  }

  const venditoreNome = canonicalizeSellerName(draft.venditoreNome).slice(0, 120);
  if (!venditoreNome) {
    throw new Error('Inserisci o seleziona il venditore.');
  }

  const marca = draft.marca.trim().toUpperCase().slice(0, 60);
  const modello = draft.modello.trim().slice(0, 120);
  if (!marca || !modello) {
    throw new Error('Inserisci marca e modello del veicolo.');
  }

  let tipoVendita: BackOfficeNuova4mSaleType | '' = '';
  if (draft.company === 'NUOVA 4M SRL' && !options?.allowKm0Campaigns) {
    if (draft.canaleVendita === 'NUOVO' && isPalmucciBrandForNuova4m(marca)) {
      tipoVendita = 'DOTT_M_PALMUCCI_SPA';
    } else {
      if (
        draft.tipoVendita !== 'VENDITA_DIRETTA' &&
        draft.tipoVendita !== 'DOTT_M_PALMUCCI_SPA'
      ) {
        throw new Error(
          'Per i contratti Nuova 4M S.r.l. seleziona il Tipo Vendita: Vendita Diretta oppure Dott. M. Palmucci S.p.A.'
        );
      }
      tipoVendita = draft.tipoVendita;
    }
  }

  let tipoUsato: BackOfficeUsedType | '' = '';
  let usatoInCaricoA: BackOfficeUsedOwnerCompany | '' = '';
  if (draft.canaleVendita === 'USATO' && draft.company === 'PALMUCCI SPA') {
    if (!draft.tipoUsato || !(draft.tipoUsato in BO_USED_TYPE_META)) {
      throw new Error(
        'Per le vendite Usato seleziona la tipologia: Imperdibili, Stock Locator o Usato in Permuta.'
      );
    }
    tipoUsato = draft.tipoUsato;
    usatoInCaricoA =
      draft.usatoInCaricoA === 'PALMUCCI SRL' ? 'PALMUCCI SRL' : 'DOTT.M.PALMUCCI SPA';
  }

  const hasMediazione = Boolean(draft.hasMediazione);
  const salonistaNome = hasMediazione ? draft.salonistaNome.trim().slice(0, 120) : '';
  if (hasMediazione && !salonistaNome) {
    throw new Error('Hai selezionato Mediazione = SÌ: inserisci o seleziona il salonista.');
  }

  const disponibilitaVeicolo: BackOfficeVehicleAvailability | '' =
    draft.canaleVendita === 'NUOVO'
      ? draft.disponibilitaVeicolo === 'DA_ORDINARE'
        ? 'DA_ORDINARE'
        : draft.disponibilitaVeicolo === 'VETTURA_VIRTUALE'
          ? 'VETTURA_VIRTUALE'
          : draft.disponibilitaVeicolo === 'VETTURA_ASSEGNATA'
            ? 'VETTURA_ASSEGNATA'
            : 'STOCK'
      : '';

  const hasPermuta = Boolean(draft.hasPermuta);
  const permutaDestinazione: BackOfficeTradeInDestination | '' = hasPermuta
    ? draft.permutaDestinazione === 'ROTTAMAZIONE'
      ? 'ROTTAMAZIONE'
      : 'VENDITA'
    : '';
  const permutaIntestatarioDiverso = hasPermuta && Boolean(draft.permutaIntestatarioDiverso);
  const permutaGradoParentela = permutaIntestatarioDiverso
    ? (draft.permutaGradoParentela || '').trim().slice(0, 80)
    : '';
  const permutaIntestatarioNome = permutaIntestatarioDiverso
    ? (draft.permutaIntestatarioNome || '').trim().slice(0, 140)
    : '';

  if (permutaIntestatarioDiverso && (!permutaGradoParentela || !permutaIntestatarioNome)) {
    throw new Error(
      'Hai indicato intestatario vettura in permuta diverso: inserisci grado di parentela e nome intestatario.'
    );
  }

  const fatturato = roundCurrency(Number(draft.fatturato) || Number(draft.prezzoVendita) || 0);
  const delta = roundSignedCurrency(Number(draft.delta) || 0);
  const targa = draft.targa.trim().toUpperCase().slice(0, 30);
  const numeroCcf = (draft.numeroCcf || '').trim().toUpperCase().slice(0, 60);

  const importoFatturaAcquisto = roundCurrency(Number(draft.importoFatturaAcquisto) || 0);

  const cleanedCampaigns =
    draft.canaleVendita === 'USATO' ||
    (draft.canaleVendita === 'KM0' && !options?.allowKm0Campaigns)
      ? []
      : sanitizeCampaignItems(draft.campagne, importoFatturaAcquisto).filter(
          (c) =>
            c.codiceCampagna ||
            c.descrizione ||
            c.importoAtteso > 0 ||
            c.importoIncassato > 0 ||
            (c.percentualeSuFattura || 0) > 0
        );
  const summary = computeCampaignSummary(cleanedCampaigns);
  const cleanedAccessoryServices = sanitizeAccessoryServices(draft.serviziAccessori);
  const accessorySummary = computeAccessoryServicesSummary(cleanedAccessoryServices);

  return {
    company: draft.company,
    societa: meta.societa,
    numeroContratto: draft.numeroContratto.trim().slice(0, 40),
    dataContratto,
    meseCompetenza: dataContratto.slice(0, 7),
    canaleVendita: draft.canaleVendita,
    tipoUsato,
    usatoInCaricoA,
    tipoVendita,
    statoPratica: draft.statoPratica || 'CONTRATTO',
    // Anagrafica Cliente
    tipoCliente:
      draft.tipoCliente === 'AZIENDA' || draft.tipoCliente === 'DITTA_INDIVIDUALE'
        ? draft.tipoCliente
        : 'PRIVATO',
    codiceCliente: draft.codiceCliente.trim().slice(0, 40),
    clienteNome,
    clienteCodiceFiscale: (draft.clienteCodiceFiscale || '').trim().toUpperCase().slice(0, 32),
    clientePartitaIva: (draft.clientePartitaIva || '').trim().toUpperCase().slice(0, 32),
    comuneResidenza: draft.comuneResidenza.trim().slice(0, 100),
    provinciaResidenza: draft.provinciaResidenza.trim().toUpperCase().slice(0, 4),
    clienteTelefono: draft.clienteTelefono.trim().slice(0, 32),
    clienteEmail: draft.clienteEmail.trim().slice(0, 120),
    // Venditore & Mediazione
    venditoreNome,
    hasMediazione,
    salonistaNome,
    sede: draft.sede.trim().slice(0, 80) || meta.defaultSede,
    // Veicolo
    marca,
    codiceMvs: (draft.codiceMvs || '').trim().toUpperCase().slice(0, 40),
    modello,
    codiceModello: draft.codiceModello.trim().toUpperCase().slice(0, 40),
    allestimento: draft.allestimento.trim().slice(0, 120),
    codiceAllestimento: draft.codiceAllestimento.trim().toUpperCase().slice(0, 40),
    disponibilitaVeicolo,
    telaio: draft.telaio.trim().toUpperCase().slice(0, 50),
    targa,
    dataImmatricolazione: cleanDateString(draft.dataImmatricolazione),
    numeroCcf,
    dataCcf: cleanDateString(draft.dataCcf),
    dataConsegna: cleanDateString(draft.dataConsegna),
    // Servizi Accessori
    serviziAccessori: cleanedAccessoryServices,
    totaleServiziAccessori: accessorySummary.totaleServiziAccessori,
    totaleMargineServiziAccessori: accessorySummary.totaleMargineServiziAccessori,
    // Pagamento & Economici
    modalitaPagamento: draft.modalitaPagamento,
    finanziaria:
      draft.modalitaPagamento === 'CONTANTI'
        ? ''
        : draft.finanziaria.trim().slice(0, 80),
    prezzoListino: roundCurrency(Number(draft.prezzoListino) || 0),
    prezzoVendita: fatturato,
    fatturato,
    delta,
    scontoApplicato: roundCurrency(Number(draft.scontoApplicato) || 0),
    // Permuta / Reso
    hasPermuta,
    valorePermuta: hasPermuta ? roundCurrency(Number(draft.valorePermuta) || 0) : 0,
    hasRottamazione: hasPermuta && permutaDestinazione === 'ROTTAMAZIONE',
    permutaMarca: hasPermuta ? draft.permutaMarca.trim().toUpperCase().slice(0, 60) : '',
    permutaModello: hasPermuta ? draft.permutaModello.trim().slice(0, 120) : '',
    permutaTarga: hasPermuta ? draft.permutaTarga.trim().toUpperCase().slice(0, 20) : '',
    permutaDataImmatricolazione: hasPermuta
      ? cleanDateString(draft.permutaDataImmatricolazione)
      : '',
    permutaDestinazione,
    permutaIntestatarioDiverso,
    permutaGradoParentela,
    permutaIntestatarioNome,
    // Sezione OCF & Fattura Acquisto
    dataOcf: cleanDateString(draft.dataOcf),
    numeroOcf: (draft.numeroOcf || '').trim().toUpperCase().slice(0, 60),
    importoFatturaAcquisto: roundCurrency(Number(draft.importoFatturaAcquisto) || 0),
    // Campagne & Ripianamenti
    campagne: cleanedCampaigns,
    campagneCount: summary.campagneCount,
    totaleCampagneAtteso: summary.totaleCampagneAtteso,
    totaleCampagneIncassato: summary.totaleCampagneIncassato,
    totaleRipianamentoResiduo: summary.totaleRipianamentoResiduo,
    statoRipianamento: summary.statoRipianamento,
    noteBackOffice: draft.noteBackOffice.trim().slice(0, 1500),
  };
}

function buildFiFields(draft: BackOfficeSaleDraft, userProfile: UserProfileDoc) {
  const isFi = isFiManagerUser(userProfile);
  const paymentSupportsFi = isFiPaymentMethod(draft.modalitaPagamento);
  if (!isFi || !paymentSupportsFi) {
    return {
      fiFinanziaria: '',
      fiImportoFinanziato: 0,
      fiDurataMesi: 0,
      fiServizi: '',
      fiRemunerativita: 0,
      fiNote: '',
      fiUpdatedByUid: '',
      fiUpdatedByName: '',
    };
  }
  const actorUid = auth.currentUser?.uid || userProfile.uid;
  const actorName =
    (userProfile.displayName || userProfile.email || auth.currentUser?.email || 'Operatore')
      .trim()
      .slice(0, 120) || 'Operatore';
  const fiFinanziaria = draft.fiFinanziaria.trim().slice(0, 80);
  const fiImportoFinanziato = roundCurrency(Number(draft.fiImportoFinanziato) || 0);
  const fiDurataMesi = Math.max(0, Math.min(180, Math.round(Number(draft.fiDurataMesi) || 0)));
  const fiServizi = draft.fiServizi.trim().slice(0, 400);
  const fiRemunerativita = roundSignedCurrency(Number(draft.fiRemunerativita) || 0);
  const fiNote = draft.fiNote.trim().slice(0, 800);
  const hasAnyFiData = Boolean(
    fiFinanziaria || fiImportoFinanziato > 0 || fiDurataMesi > 0 || fiServizi || fiRemunerativita !== 0 || fiNote
  );
  return {
    fiFinanziaria,
    fiImportoFinanziato,
    fiDurataMesi,
    fiServizi,
    fiRemunerativita,
    fiNote,
    fiUpdatedByUid: hasAnyFiData ? actorUid : '',
    fiUpdatedByName: hasAnyFiData ? actorName : '',
  };
}

export async function createBackOfficeSale(
  draft: BackOfficeSaleDraft,
  userProfile: UserProfileDoc
): Promise<{ id: string; numeroContratto: string }> {
  if (!canCreateBackOfficeVendutoForCompany(userProfile, draft.company)) {
    throw new Error('Non hai i permessi Back Office per registrare vendite per questa società.');
  }

  const id = generateSaleId();
  const salePath = `${BO_SALES_COLLECTION}/${id}`;
  const base = buildValidatedPayload(draft);
  await assertBackOfficeMonthOpen(base.company, 'contratti_venduto', base.meseCompetenza);
  const fiFields = buildFiFields(draft, userProfile);
  const actorUid = auth.currentUser?.uid || userProfile.uid;
  const actorName =
    (userProfile.displayName || userProfile.email || auth.currentUser?.email || 'Operatore')
      .trim()
      .slice(0, 120) || 'Operatore';

  const { prefix } = getContractNumberPrefix(
    base.canaleVendita,
    base.marca,
    base.tipoUsato,
    base.dataContratto,
    base.company
  );
  const counterId = buildCounterDocId(base.company, prefix);
  const counterPath = `${BO_SALES_COUNTERS_COLLECTION}/${counterId}`;
  const counterRef = doc(db, BO_SALES_COUNTERS_COLLECTION, counterId);
  const saleRef = doc(db, BO_SALES_COLLECTION, id);

  let numeroContratto: string;
  try {
    numeroContratto = await runTransaction(db, async (tx) => {
      const counterSnap = await tx.get(counterRef);
      const rawSeq = counterSnap.exists() ? Number(counterSnap.data()?.lastSeq ?? 0) : 0;
      const prevSeq = Number.isFinite(rawSeq) && rawSeq >= 0 ? Math.floor(rawSeq) : 0;
      const nextSeq = prevSeq + 1;
      const generatedCode = `${prefix}${String(nextSeq).padStart(4, '0')}`;

      if (counterSnap.exists()) {
        tx.update(counterRef, {
          lastSeq: nextSeq,
          updatedByUid: actorUid,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(counterRef, {
          id: counterId,
          company: base.company,
          prefix,
          lastSeq: nextSeq,
          updatedByUid: actorUid,
          updatedAt: serverTimestamp(),
        });
      }

      return generatedCode;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, counterPath);
    throw err;
  }

  const payload = {
    id,
    ...base,
    ...fiFields,
    numeroContratto,
    createdByUid: actorUid,
    createdByName: actorName,
    updatedByUid: actorUid,
    updatedByName: actorName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(saleRef, payload);
    return { id, numeroContratto };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, salePath);
    throw err;
  }
}

export interface ManualAutoImmatricolazioneInput {
  company: BackOfficeSaleCompany;
  kind: BackOfficeAutoRegistrationKind;
  numeroContrattoManuale?: string;
  intestatario: string;
  marca: string;
  codiceMvs?: string;
  modello: string;
  codiceModello?: string;
  allestimento?: string;
  codiceAllestimento?: string;
  dataImmatricolazione: string;
  targa: string;
  telaio: string;
  numeroCcf: string;
  dataCcf: string;
  dataOcf?: string;
  numeroOcf?: string;
  importoFatturaAcquisto?: number;
  campagne: BackOfficeSaleCampaignItem[];
  noteBackOffice?: string;
}

export async function createManualAutoImmatricolazione(
  input: ManualAutoImmatricolazioneInput,
  userProfile: UserProfileDoc
): Promise<{ id: string; numeroContratto: string }> {
  if (!canEditBackOfficeSaleForCompany(userProfile, input.company)) {
    throw new Error(
      'Non hai i permessi Back Office per inserire immatricolazioni KM0 / Demo per questa società.'
    );
  }

  const meta = BO_SALE_COMPANY_META[input.company];
  if (!meta) {
    throw new Error('Società non valida.');
  }

  const dataImmatricolazione = cleanDateString(input.dataImmatricolazione);
  if (!dataImmatricolazione) {
    throw new Error('Inserisci una data di immatricolazione valida.');
  }

  const marca = input.marca.trim().toUpperCase().slice(0, 60);
  const modello = input.modello.trim().slice(0, 120);
  if (!marca || !modello) {
    throw new Error('Inserisci Marca e Modello del veicolo.');
  }

  const intestatario =
    input.intestatario.trim().slice(0, 140) || getAutoImmatricolazioneDefaultOwner(input.company);

  const manualRef = (input.numeroContrattoManuale || '').trim().toUpperCase().slice(0, 40);
  if (manualRef && manualRef.length < 6) {
    throw new Error(
      'Il numero riferimento manuale deve avere almeno 6 caratteri (oppure lascialo vuoto per la numerazione automatica).'
    );
  }

  const draft: BackOfficeSaleDraft = {
    company: input.company,
    numeroContratto: manualRef,
    dataContratto: dataImmatricolazione,
    canaleVendita: 'KM0',
    tipoUsato: '',
    usatoInCaricoA: '',
    statoPratica: 'IMMATRICOLATA',
    codiceCliente: '',
    clienteNome: intestatario,
    clienteCodiceFiscale: '',
    clientePartitaIva: '',
    comuneResidenza: '',
    provinciaResidenza: '',
    clienteTelefono: '',
    clienteEmail: '',
    venditoreNome:
      input.kind === 'DEMO' ? 'AUTO-IMMATRICOLAZIONE DEMO' : 'AUTO-IMMATRICOLAZIONE KM0',
    hasMediazione: false,
    salonistaNome: '',
    sede: meta.defaultSede,
    marca,
    codiceMvs: input.codiceMvs || '',
    modello,
    codiceModello: input.codiceModello || '',
    allestimento: input.allestimento || '',
    codiceAllestimento: input.codiceAllestimento || '',
    disponibilitaVeicolo: '',
    telaio: input.telaio || '',
    targa: input.targa || '',
    dataImmatricolazione,
    numeroCcf: input.numeroCcf || '',
    dataCcf: input.dataCcf || '',
    dataConsegna: '',
    serviziAccessori: [],
    modalitaPagamento: 'CONTANTI',
    finanziaria: '',
    prezzoListino: 0,
    prezzoVendita: 0,
    fatturato: 0,
    delta: 0,
    scontoApplicato: 0,
    hasPermuta: false,
    valorePermuta: 0,
    hasRottamazione: false,
    permutaMarca: '',
    permutaModello: '',
    permutaTarga: '',
    permutaDataImmatricolazione: '',
    permutaDestinazione: '',
    permutaIntestatarioDiverso: false,
    permutaGradoParentela: '',
    permutaIntestatarioNome: '',
    dataOcf: input.dataOcf || '',
    numeroOcf: input.numeroOcf || '',
    importoFatturaAcquisto: Number(input.importoFatturaAcquisto) || 0,
    fiFinanziaria: '',
    fiImportoFinanziato: 0,
    fiDurataMesi: 0,
    fiServizi: '',
    fiRemunerativita: 0,
    fiNote: '',
    fiUpdatedByUid: '',
    fiUpdatedByName: '',
    campagne: input.campagne || [],
    noteBackOffice: input.noteBackOffice || '',
  };

  const base = buildValidatedPayload(draft, { allowKm0Campaigns: true });
  const immMonth = (base.dataCcf || base.dataImmatricolazione || base.meseCompetenza).slice(0, 7);
  await assertBackOfficeMonthOpen(base.company, 'contratti_immatricolato', immMonth);
  const id = generateSaleId();
  const salePath = `${BO_SALES_COLLECTION}/${id}`;
  const saleRef = doc(db, BO_SALES_COLLECTION, id);
  const actorUid = auth.currentUser?.uid || userProfile.uid;
  const actorName =
    (userProfile.displayName || userProfile.email || auth.currentUser?.email || 'Operatore')
      .trim()
      .slice(0, 120) || 'Operatore';

  let numeroContratto = manualRef;
  if (!numeroContratto) {
    const prefix = getAutoImmatricolazionePrefix(input.kind, base.marca, dataImmatricolazione);
    const counterId = buildCounterDocId(base.company, prefix);
    const counterPath = `${BO_SALES_COUNTERS_COLLECTION}/${counterId}`;
    const counterRef = doc(db, BO_SALES_COUNTERS_COLLECTION, counterId);

    try {
      numeroContratto = await runTransaction(db, async (tx) => {
        const counterSnap = await tx.get(counterRef);
        const rawSeq = counterSnap.exists() ? Number(counterSnap.data()?.lastSeq ?? 0) : 0;
        const prevSeq = Number.isFinite(rawSeq) && rawSeq >= 0 ? Math.floor(rawSeq) : 0;
        const nextSeq = prevSeq + 1;
        const generatedCode = `${prefix}${String(nextSeq).padStart(4, '0')}`;

        if (counterSnap.exists()) {
          tx.update(counterRef, {
            lastSeq: nextSeq,
            updatedByUid: actorUid,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(counterRef, {
            id: counterId,
            company: base.company,
            prefix,
            lastSeq: nextSeq,
            updatedByUid: actorUid,
            updatedAt: serverTimestamp(),
          });
        }

        return generatedCode;
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, counterPath);
      throw err;
    }
  }

  const tipoMovimento: BackOfficeContractMovementType =
    input.kind === 'DEMO' ? 'AUTO_IMMATRICOLAZIONE_DEMO' : 'AUTO_IMMATRICOLAZIONE_KM0';

  const payload = {
    id,
    ...base,
    numeroContratto,
    tipoMovimento,
    fiFinanziaria: '',
    fiImportoFinanziato: 0,
    fiDurataMesi: 0,
    fiServizi: '',
    fiRemunerativita: 0,
    fiNote: '',
    fiUpdatedByUid: '',
    fiUpdatedByName: '',
    createdByUid: actorUid,
    createdByName: actorName,
    updatedByUid: actorUid,
    updatedByName: actorName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(saleRef, payload);
    return { id, numeroContratto };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, salePath);
    throw err;
  }
}

/**
 * Registra un Immatricolato Manuale (fuori registro Venduto, diverso da KM0 / Demo)
 * con gli stessi dati anagrafici, commerciali, veicolo, permuta e servizi del Venduto,
 * più dati di immatricolazione (Data Immatricolazione, Targa, CCF, Data CCF, OCF) e Campagne.
 * Entra in b) Immatricolato, nelle statistiche Immatricolato e in c) Incasso Campagne e Premi,
 * senza alterare il registro o i report del Venduto né F&I Venduto.
 */
export async function createManualImmatricolazione(
  draft: BackOfficeSaleDraft,
  userProfile: UserProfileDoc
): Promise<{ id: string; numeroContratto: string }> {
  if (!canCreateManualImmatricolazioneForCompany(userProfile, draft.company)) {
    throw new Error(
      'Non hai i permessi Back Office per inserire un immatricolato manuale per questa società.'
    );
  }

  const dataImmatricolazione = cleanDateString(draft.dataImmatricolazione);
  if (!dataImmatricolazione) {
    throw new Error('Inserisci una Data Immatricolazione valida.');
  }

  const manualRef = (draft.numeroContratto || '').trim().toUpperCase().slice(0, 40);
  if (manualRef && manualRef.length < 6) {
    throw new Error(
      'Il numero contratto manuale deve avere almeno 6 caratteri (oppure lascialo vuoto per la numerazione automatica).'
    );
  }

  const normalizedDraft: BackOfficeSaleDraft = {
    ...draft,
    numeroContratto: manualRef,
    canaleVendita: 'NUOVO',
    tipoUsato: '',
    usatoInCaricoA: '',
    statoPratica: 'IMMATRICOLATA',
    dataImmatricolazione,
    dataConsegna: '',
  };

  const base = buildValidatedPayload(normalizedDraft);
  const immMonth = (base.dataCcf || base.dataImmatricolazione || base.meseCompetenza).slice(0, 7);
  await assertBackOfficeMonthOpen(base.company, 'contratti_immatricolato', immMonth);
  const id = generateSaleId();
  const salePath = `${BO_SALES_COLLECTION}/${id}`;
  const saleRef = doc(db, BO_SALES_COLLECTION, id);
  const actorUid = auth.currentUser?.uid || userProfile.uid;
  const actorName =
    (userProfile.displayName || userProfile.email || auth.currentUser?.email || 'Operatore')
      .trim()
      .slice(0, 120) || 'Operatore';

  let numeroContratto = manualRef;
  if (!numeroContratto) {
    const prefix = getManualImmatricolazionePrefix(base.marca, dataImmatricolazione);
    const counterId = buildCounterDocId(base.company, prefix);
    const counterPath = `${BO_SALES_COUNTERS_COLLECTION}/${counterId}`;
    const counterRef = doc(db, BO_SALES_COUNTERS_COLLECTION, counterId);

    try {
      numeroContratto = await runTransaction(db, async (tx) => {
        const counterSnap = await tx.get(counterRef);
        const rawSeq = counterSnap.exists() ? Number(counterSnap.data()?.lastSeq ?? 0) : 0;
        const prevSeq = Number.isFinite(rawSeq) && rawSeq >= 0 ? Math.floor(rawSeq) : 0;
        const nextSeq = prevSeq + 1;
        const generatedCode = `${prefix}${String(nextSeq).padStart(4, '0')}`;

        if (counterSnap.exists()) {
          tx.update(counterRef, {
            lastSeq: nextSeq,
            updatedByUid: actorUid,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(counterRef, {
            id: counterId,
            company: base.company,
            prefix,
            lastSeq: nextSeq,
            updatedByUid: actorUid,
            updatedAt: serverTimestamp(),
          });
        }

        return generatedCode;
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, counterPath);
      throw err;
    }
  }

  const payload = {
    id,
    ...base,
    numeroContratto,
    tipoMovimento: 'IMMATRICOLAZIONE_MANUALE' as BackOfficeContractMovementType,
    fiFinanziaria: '',
    fiImportoFinanziato: 0,
    fiDurataMesi: 0,
    fiServizi: '',
    fiRemunerativita: 0,
    fiNote: '',
    fiUpdatedByUid: '',
    fiUpdatedByName: '',
    createdByUid: actorUid,
    createdByName: actorName,
    updatedByUid: actorUid,
    updatedByName: actorName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(saleRef, payload);
    return { id, numeroContratto };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, salePath);
    throw err;
  }
}

function resolveImmMonthFromFields(fields: {
  dataCcf?: string;
  dataImmatricolazione?: string;
  meseCompetenza?: string;
}): string {
  if (fields.dataCcf && fields.dataCcf.length >= 7) return fields.dataCcf.slice(0, 7);
  if (fields.dataImmatricolazione && fields.dataImmatricolazione.length >= 7) {
    return fields.dataImmatricolazione.slice(0, 7);
  }
  return fields.meseCompetenza || '';
}

function hasImmDataFields(fields: {
  dataCcf?: string;
  dataImmatricolazione?: string;
  targa?: string;
}): boolean {
  return Boolean(
    (fields.dataCcf && fields.dataCcf.length >= 7) ||
      (fields.dataImmatricolazione && fields.dataImmatricolazione.length >= 7) ||
      (fields.targa && fields.targa.trim().length >= 2)
  );
}

export async function updateBackOfficeSale(
  saleId: string,
  draft: BackOfficeSaleDraft,
  userProfile: UserProfileDoc,
  options?: {
    allowKm0Campaigns?: boolean;
    allowOwnerFiVendutoEdit?: boolean;
    preserveExistingFiFields?: boolean;
    immatricolatoFieldsOnly?: boolean;
  }
): Promise<void> {
  const canEdit =
    canModifyBackOfficeVendutoForCompany(userProfile, draft.company) ||
    Boolean(
      options?.immatricolatoFieldsOnly &&
        canEditBackOfficeSaleForCompany(userProfile, draft.company)
    ) ||
    Boolean(options?.allowOwnerFiVendutoEdit && isBackOfficeOwnerAdmin(userProfile));
  if (!canEdit) {
    throw new Error('Non hai i permessi Back Office per modificare vendite di questa società.');
  }

  const path = `${BO_SALES_COLLECTION}/${saleId}`;
  const saleRef = doc(db, BO_SALES_COLLECTION, saleId);
  const base = buildValidatedPayload(draft, options);
  const actorUid = auth.currentUser?.uid || userProfile.uid;
  const actorName =
    (userProfile.displayName || userProfile.email || auth.currentUser?.email || 'Operatore')
      .trim()
      .slice(0, 120) || 'Operatore';

  const existingSnap = await getDoc(saleRef);
  const existingData = existingSnap.exists()
    ? (existingSnap.data() as Partial<BackOfficeSaleDoc>)
    : null;
  const targetCompany = existingData?.company || base.company;

  if (options?.immatricolatoFieldsOnly) {
    if (existingData && hasImmDataFields(existingData)) {
      await assertBackOfficeMonthOpen(
        targetCompany,
        'contratti_immatricolato',
        resolveImmMonthFromFields(existingData)
      );
    }
    if (hasImmDataFields(base)) {
      await assertBackOfficeMonthOpen(
        targetCompany,
        'contratti_immatricolato',
        resolveImmMonthFromFields(base)
      );
    }

    try {
      await updateDoc(saleRef, {
        numeroCcf: base.numeroCcf,
        dataCcf: base.dataCcf,
        targa: base.targa,
        telaio: base.telaio,
        dataImmatricolazione: base.dataImmatricolazione,
        statoPratica: base.statoPratica,
        dataConsegna: '',
        updatedByUid: actorUid,
        updatedByName: actorName,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
      throw err;
    }
    return;
  }

  const existingMov = existingData?.tipoMovimento || 'NORMALE';
  const isStandaloneImm =
    existingMov === 'AUTO_IMMATRICOLAZIONE_KM0' ||
    existingMov === 'AUTO_IMMATRICOLAZIONE_DEMO' ||
    existingMov === 'IMMATRICOLAZIONE_MANUALE';

  if (isStandaloneImm) {
    if (existingData) {
      await assertBackOfficeMonthOpen(
        targetCompany,
        'contratti_immatricolato',
        resolveImmMonthFromFields(existingData)
      );
    }
    await assertBackOfficeMonthOpen(
      targetCompany,
      'contratti_immatricolato',
      resolveImmMonthFromFields(base)
    );
  } else {
    if (existingData?.meseCompetenza) {
      await assertBackOfficeMonthOpen(
        targetCompany,
        'contratti_venduto',
        existingData.meseCompetenza
      );
    }
    await assertBackOfficeMonthOpen(targetCompany, 'contratti_venduto', base.meseCompetenza);
  }

  // Exclude immutable company/societa from update diff
  const {
    company: _company,
    societa: _societa,
    ...editableFields
  } = base;

  // ONLY F&I Manager (admin) can write F&I Manager fields, unless preserving existing F&I data
  const fiUpdate =
    isFiManagerUser(userProfile) && !options?.preserveExistingFiFields
      ? buildFiFields(draft, userProfile)
      : {};

  const updatePayload = {
    ...editableFields,
    ...fiUpdate,
    updatedByUid: actorUid,
    updatedByName: actorName,
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(saleRef, updatePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}

export async function quickMarkCampaignSettled(
  sale: BackOfficeSaleDoc,
  campaignId: string,
  documentoFiscale: string,
  userProfile: UserProfileDoc,
  importoIncassatoOverride?: number
): Promise<void> {
  const today = new Date().toISOString().slice(0, 10);
  const updatedCampaigns = sale.campagne.map((c) => {
    if (c.id !== campaignId) return c;
    const nextIncassato =
      typeof importoIncassatoOverride === 'number' && Number.isFinite(importoIncassatoOverride)
        ? roundCurrency(importoIncassatoOverride)
        : c.importoAtteso > 0
          ? c.importoAtteso
          : c.importoIncassato;
    const nextStato: BackOfficeCampaignStatus =
      c.importoAtteso > 0 && nextIncassato > 0 && nextIncassato < c.importoAtteso
        ? 'PARZIALE'
        : 'INCASSATA';
    return {
      ...c,
      stato: nextStato,
      importoIncassato: nextIncassato,
      dataIncasso: c.dataIncasso || today,
      riferimentoNotaCredito: documentoFiscale.trim() || c.riferimentoNotaCredito,
    };
  });

  await updateBackOfficeSaleCampaigns(sale, updatedCampaigns, userProfile);
}

function negateAmount(val: number | undefined): number {
  const n = Number(val) || 0;
  if (n === 0) return 0;
  return roundSignedCurrency(-n);
}

function buildNegativeStornoPayload(
  original: BackOfficeSaleDoc,
  stornoId: string,
  tipoMovimento: Extract<BackOfficeContractMovementType, 'STORNO_VARIAZIONE' | 'STORNO_ANNULLAMENTO'>,
  dataStornoIso: string,
  motivo: string,
  actorUid: string,
  actorName: string,
  nuovoContrattoNumero = ''
) {
  const cleanDate = cleanDateString(dataStornoIso) || new Date().toISOString().slice(0, 10);
  const stornoNumero = `ST-${original.numeroContratto}`.slice(0, 40);
  const negatedServices: BackOfficeAccessoryServiceItem[] = (original.serviziAccessori || []).map(
    (s) => ({
      ...s,
      importo: negateAmount(s.importo),
      margineImporto: negateAmount(s.margineImporto),
    })
  );
  const negatedCampaigns: BackOfficeSaleCampaignItem[] = (original.campagne || []).map((c) => ({
    ...c,
    importoAtteso: negateAmount(c.importoAtteso),
    importoIncassato: negateAmount(c.importoIncassato),
    incassi: Array.isArray(c.incassi)
      ? c.incassi.map((tr) => ({ ...tr, importo: negateAmount(tr.importo) }))
      : undefined,
  }));
  const cleanCampaignsForFirestore = negatedCampaigns.map((c) => {
    const out: Record<string, unknown> = { ...c };
    if (out.incassi === undefined) delete out.incassi;
    return out;
  });

  const baseNote =
    tipoMovimento === 'STORNO_VARIAZIONE'
      ? `STORNO TOTALE PER VARIAZIONE MESE DIVERSO del contratto ${original.numeroContratto}${nuovoContrattoNumero ? ` (sostituito da ${nuovoContrattoNumero})` : ''}`
      : `STORNO TOTALE PER ANNULLAMENTO del contratto ${original.numeroContratto}`;
  const fullNote = [baseNote, motivo.trim()].filter(Boolean).join(' — ').slice(0, 1500);

  return {
    id: stornoId,
    company: original.company,
    societa: original.societa,
    numeroContratto: stornoNumero,
    dataContratto: cleanDate,
    meseCompetenza: cleanDate.slice(0, 7),
    canaleVendita: original.canaleVendita,
    tipoUsato: original.tipoUsato || '',
    usatoInCaricoA: original.usatoInCaricoA || '',
    tipoVendita: original.tipoVendita || '',
    statoPratica: 'ANNULLATA' as BackOfficeSalePracticeStatus,
    tipoMovimento,
    contrattoOrigineId: original.id,
    contrattoOrigineNumero: original.numeroContratto.slice(0, 40),
    stornoSaleId: '',
    stornoNumeroContratto: '',
    nuovoContrattoNumero: nuovoContrattoNumero.slice(0, 40),
    motivoStorno: motivo.trim().slice(0, 300),
    // Anagrafica Cliente
    tipoCliente:
      original.tipoCliente === 'AZIENDA' || original.tipoCliente === 'DITTA_INDIVIDUALE'
        ? original.tipoCliente
        : 'PRIVATO',
    codiceCliente: original.codiceCliente || '',
    clienteNome: original.clienteNome,
    clienteCodiceFiscale: original.clienteCodiceFiscale || '',
    clientePartitaIva: original.clientePartitaIva || '',
    comuneResidenza: original.comuneResidenza || '',
    provinciaResidenza: original.provinciaResidenza || '',
    clienteTelefono: original.clienteTelefono || '',
    clienteEmail: original.clienteEmail || '',
    // Venditore & Mediazione
    venditoreNome: canonicalizeSellerName(original.venditoreNome).slice(0, 120),
    hasMediazione: Boolean(original.hasMediazione),
    salonistaNome: original.salonistaNome || '',
    sede: original.sede,
    // Veicolo
    marca: original.marca,
    codiceMvs: original.codiceMvs || '',
    modello: original.modello,
    codiceModello: original.codiceModello || '',
    allestimento: original.allestimento || '',
    codiceAllestimento: original.codiceAllestimento || '',
    disponibilitaVeicolo: original.disponibilitaVeicolo || '',
    telaio: original.telaio || '',
    targa: original.targa || '',
    dataImmatricolazione: original.dataImmatricolazione || '',
    numeroCcf: original.numeroCcf || '',
    dataCcf: original.dataCcf || '',
    dataConsegna: '',
    // Servizi Accessori in negativo
    serviziAccessori: negatedServices,
    totaleServiziAccessori: negateAmount(original.totaleServiziAccessori),
    totaleMargineServiziAccessori: negateAmount(original.totaleMargineServiziAccessori),
    // Pagamento & Economici in negativo
    modalitaPagamento: original.modalitaPagamento,
    finanziaria: original.finanziaria || '',
    prezzoListino: negateAmount(original.prezzoListino),
    prezzoVendita: negateAmount(original.prezzoVendita),
    fatturato: negateAmount(original.fatturato ?? original.prezzoVendita),
    delta: negateAmount(original.delta),
    scontoApplicato: negateAmount(original.scontoApplicato),
    // Permuta / Reso in negativo
    hasPermuta: Boolean(original.hasPermuta),
    valorePermuta: negateAmount(original.valorePermuta),
    hasRottamazione: Boolean(original.hasRottamazione),
    permutaMarca: original.permutaMarca || '',
    permutaModello: original.permutaModello || '',
    permutaTarga: original.permutaTarga || '',
    permutaDataImmatricolazione: original.permutaDataImmatricolazione || '',
    permutaDestinazione: original.permutaDestinazione || '',
    permutaIntestatarioDiverso: Boolean(original.permutaIntestatarioDiverso),
    permutaGradoParentela: original.permutaGradoParentela || '',
    permutaIntestatarioNome: original.permutaIntestatarioNome || '',
    // OCF & Fattura Acquisto in negativo
    dataOcf: original.dataOcf || '',
    numeroOcf: original.numeroOcf || '',
    importoFatturaAcquisto: negateAmount(original.importoFatturaAcquisto),
    // Campagne in negativo
    campagne: cleanCampaignsForFirestore,
    campagneCount: cleanCampaignsForFirestore.length,
    totaleCampagneAtteso: negateAmount(original.totaleCampagneAtteso),
    totaleCampagneIncassato: negateAmount(original.totaleCampagneIncassato),
    totaleRipianamentoResiduo: 0,
    statoRipianamento: 'NESSUNA' as BackOfficeRipianamentoSummaryStatus,
    noteBackOffice: fullNote,
    // F&I in negativo
    fiFinanziaria: original.fiFinanziaria || '',
    fiImportoFinanziato: negateAmount(original.fiImportoFinanziato),
    fiDurataMesi: original.fiDurataMesi ?? 0,
    fiServizi: original.fiServizi || '',
    fiRemunerativita: negateAmount(original.fiRemunerativita),
    fiNote: original.fiNote || '',
    fiUpdatedByUid: original.fiUpdatedByUid || '',
    fiUpdatedByName: original.fiUpdatedByName || '',
    createdByUid: actorUid,
    createdByName: actorName,
    updatedByUid: actorUid,
    updatedByName: actorName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export async function cancelBackOfficeSaleWithStorno(
  originalSale: BackOfficeSaleDoc,
  motivo: string,
  dataStorno: string,
  userProfile: UserProfileDoc
): Promise<{ stornoId: string; stornoNumeroContratto: string }> {
  if (!canModifyBackOfficeVendutoForCompany(userProfile, originalSale.company)) {
    throw new Error('Non hai i permessi Back Office per annullare contratti di questa società.');
  }
  if (isStornoContract(originalSale)) {
    throw new Error('Non è possibile annullare una riga di storno.');
  }
  if (isContractReversed(originalSale)) {
    throw new Error('Questo contratto risulta già annullato o stornato.');
  }

  const actorUid = auth.currentUser?.uid || userProfile.uid;
  const actorName =
    (userProfile.displayName || userProfile.email || auth.currentUser?.email || 'Operatore')
      .trim()
      .slice(0, 120) || 'Operatore';

  const stornoId = generateSaleId();
  const stornoPayload = buildNegativeStornoPayload(
    originalSale,
    stornoId,
    'STORNO_ANNULLAMENTO',
    dataStorno,
    motivo,
    actorUid,
    actorName
  );

  await assertBackOfficeMonthOpen(
    originalSale.company,
    'contratti_venduto',
    originalSale.meseCompetenza
  );
  await assertBackOfficeMonthOpen(
    originalSale.company,
    'contratti_venduto',
    stornoPayload.meseCompetenza
  );

  const stornoPath = `${BO_SALES_COLLECTION}/${stornoId}`;
  try {
    await setDoc(doc(db, BO_SALES_COLLECTION, stornoId), stornoPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, stornoPath);
    throw err;
  }

  const origPath = `${BO_SALES_COLLECTION}/${originalSale.id}`;
  try {
    await updateDoc(doc(db, BO_SALES_COLLECTION, originalSale.id), {
      statoPratica: 'ANNULLATA',
      stornoSaleId: stornoId,
      stornoNumeroContratto: stornoPayload.numeroContratto,
      motivoStorno: motivo.trim().slice(0, 300),
      updatedByUid: actorUid,
      updatedByName: actorName,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, origPath);
    throw err;
  }

  return { stornoId, stornoNumeroContratto: stornoPayload.numeroContratto };
}

export async function varyBackOfficeSaleDifferentMonth(
  originalSale: BackOfficeSaleDoc,
  modifiedDraft: BackOfficeSaleDraft,
  motivo: string,
  userProfile: UserProfileDoc
): Promise<{
  stornoId: string;
  stornoNumeroContratto: string;
  newSaleId: string;
  newNumeroContratto: string;
}> {
  if (!canModifyBackOfficeVendutoForCompany(userProfile, originalSale.company)) {
    throw new Error('Non hai i permessi Back Office per variare contratti di questa società.');
  }
  if (isStornoContract(originalSale)) {
    throw new Error('Non è possibile variare una riga di storno.');
  }
  if (isContractReversed(originalSale)) {
    throw new Error('Questo contratto risulta già stornato o annullato.');
  }

  const actorUid = auth.currentUser?.uid || userProfile.uid;
  const actorName =
    (userProfile.displayName || userProfile.email || auth.currentUser?.email || 'Operatore')
      .trim()
      .slice(0, 120) || 'Operatore';

  const base = buildValidatedPayload(modifiedDraft);
  await assertBackOfficeMonthOpen(
    originalSale.company,
    'contratti_venduto',
    originalSale.meseCompetenza
  );
  await assertBackOfficeMonthOpen(base.company, 'contratti_venduto', base.meseCompetenza);
  const fiFields = buildFiFields(modifiedDraft, userProfile);

  // 1. Allocate new progressive contract number
  const { prefix } = getContractNumberPrefix(
    base.canaleVendita,
    base.marca,
    base.tipoUsato,
    base.dataContratto,
    base.company
  );
  const counterId = buildCounterDocId(base.company, prefix);
  const counterPath = `${BO_SALES_COUNTERS_COLLECTION}/${counterId}`;
  const counterRef = doc(db, BO_SALES_COUNTERS_COLLECTION, counterId);

  let newNumeroContratto: string;
  try {
    newNumeroContratto = await runTransaction(db, async (tx) => {
      const counterSnap = await tx.get(counterRef);
      const rawSeq = counterSnap.exists() ? Number(counterSnap.data()?.lastSeq ?? 0) : 0;
      const prevSeq = Number.isFinite(rawSeq) && rawSeq >= 0 ? Math.floor(rawSeq) : 0;
      const nextSeq = prevSeq + 1;
      const generatedCode = `${prefix}${String(nextSeq).padStart(4, '0')}`;

      if (counterSnap.exists()) {
        tx.update(counterRef, {
          lastSeq: nextSeq,
          updatedByUid: actorUid,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(counterRef, {
          id: counterId,
          company: base.company,
          prefix,
          lastSeq: nextSeq,
          updatedByUid: actorUid,
          updatedAt: serverTimestamp(),
        });
      }

      return generatedCode;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, counterPath);
    throw err;
  }

  // 2. Create negative storno contract in the variation date/month
  const stornoId = generateSaleId();
  const stornoPayload = buildNegativeStornoPayload(
    originalSale,
    stornoId,
    'STORNO_VARIAZIONE',
    base.dataContratto,
    motivo,
    actorUid,
    actorName,
    newNumeroContratto
  );

  try {
    await setDoc(doc(db, BO_SALES_COLLECTION, stornoId), stornoPayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${BO_SALES_COLLECTION}/${stornoId}`);
    throw err;
  }

  // 3. Create new modified contract with fresh progressive contract number
  const newSaleId = generateSaleId();
  const newSalePayload = {
    id: newSaleId,
    ...base,
    ...fiFields,
    numeroContratto: newNumeroContratto,
    tipoMovimento: 'VARIAZIONE' as BackOfficeContractMovementType,
    contrattoOrigineId: originalSale.id,
    contrattoOrigineNumero: originalSale.numeroContratto.slice(0, 40),
    stornoSaleId: '',
    stornoNumeroContratto: '',
    nuovoContrattoNumero: '',
    motivoStorno: motivo.trim().slice(0, 300),
    createdByUid: actorUid,
    createdByName: actorName,
    updatedByUid: actorUid,
    updatedByName: actorName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, BO_SALES_COLLECTION, newSaleId), newSalePayload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `${BO_SALES_COLLECTION}/${newSaleId}`);
    throw err;
  }

  // 4. Mark original contract as superseded/stornato
  try {
    await updateDoc(doc(db, BO_SALES_COLLECTION, originalSale.id), {
      stornoSaleId: stornoId,
      stornoNumeroContratto: stornoPayload.numeroContratto,
      nuovoContrattoNumero: newNumeroContratto,
      motivoStorno: motivo.trim().slice(0, 300),
      updatedByUid: actorUid,
      updatedByName: actorName,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${BO_SALES_COLLECTION}/${originalSale.id}`);
    throw err;
  }

  return {
    stornoId,
    stornoNumeroContratto: stornoPayload.numeroContratto,
    newSaleId,
    newNumeroContratto,
  };
}

export async function updateBackOfficeSaleCampaigns(
  sale: BackOfficeSaleDoc,
  nextCampaigns: BackOfficeSaleCampaignItem[],
  userProfile: UserProfileDoc
): Promise<void> {
  if (!canEditBackOfficeSaleForCompany(userProfile, sale.company)) {
    throw new Error('Non hai i permessi Back Office per aggiornare gli incassi campagne/premi.');
  }
  const actorUid = auth.currentUser?.uid || userProfile.uid;
  const actorName =
    (userProfile.displayName || userProfile.email || auth.currentUser?.email || 'Operatore')
      .trim()
      .slice(0, 120) || 'Operatore';

  const cleanedCampaigns = sanitizeCampaignItems(
    nextCampaigns,
    sale.importoFatturaAcquisto ?? 0
  ).filter(
    (c) =>
      c.codiceCampagna ||
      c.descrizione ||
      c.importoAtteso > 0 ||
      c.importoIncassato > 0 ||
      (c.percentualeSuFattura || 0) > 0 ||
      (c.incassi && c.incassi.length > 0)
  );
  const summary = computeCampaignSummary(cleanedCampaigns);
  const path = `${BO_SALES_COLLECTION}/${sale.id}`;
  try {
    await updateDoc(doc(db, BO_SALES_COLLECTION, sale.id), {
      campagne: cleanedCampaigns,
      campagneCount: summary.campagneCount,
      totaleCampagneAtteso: summary.totaleCampagneAtteso,
      totaleCampagneIncassato: summary.totaleCampagneIncassato,
      totaleRipianamentoResiduo: summary.totaleRipianamentoResiduo,
      statoRipianamento: summary.statoRipianamento,
      updatedByUid: actorUid,
      updatedByName: actorName,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}

export async function updateBackOfficeSaleFiAnagrafica(
  sale: BackOfficeSaleDoc,
  draft: BackOfficeFiAnagraficaDraft,
  userProfile: UserProfileDoc,
  stellantisMultipliers?: BackOfficeFiStellantisMultiplierItem[]
): Promise<void> {
  if (!isFiManagerUser(userProfile)) {
    throw new Error('La compilazione della sezione F&I è riservata esclusivamente al profilo F&I Manager.');
  }
  await assertBackOfficeMonthOpen(sale.company, 'fi_venduto', sale.meseCompetenza);
  const actorUid = auth.currentUser?.uid || userProfile.uid;
  const actorName =
    (userProfile.displayName || userProfile.email || auth.currentUser?.email || 'F&I Manager')
      .trim()
      .slice(0, 120) || 'F&I Manager';

  const cleanEuro = (v: number, max = 10000000) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.round(Math.max(0, Math.min(max, n)) * 100) / 100;
  };
  const cleanRate = (v: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.round(Math.max(0, Math.min(100, n)) * 100) / 100;
  };
  const cleanMonths = (v: number) => {
    const n = Math.round(Number(v) || 0);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(240, n));
  };

  const validStrutture: BackOfficeFiStruttura[] = [
    '',
    'LINEARE',
    'DOPPIO_PERIODO',
    'FIDELIZZANTE',
    'LEASING',
    'NOLEGGIO',
  ];
  const fiStruttura: BackOfficeFiStruttura = validStrutture.includes(draft.fiStruttura)
    ? draft.fiStruttura
    : '';
  const fiTipoFinanziamento: BackOfficeFiTipoFinanziamento =
    draft.fiTipoFinanziamento === 'CAMPAGNA' || draft.fiTipoFinanziamento === 'STANDARD'
      ? draft.fiTipoFinanziamento
      : '';

  let fiProdotto = (draft.fiProdotto || '').trim().slice(0, 80);
  if (fiStruttura === 'LINEARE') {
    fiProdotto = 'CLASSICO';
  } else if (fiStruttura && BO_FI_PRODOTTI_BY_STRUTTURA[fiStruttura].length > 0) {
    if (!BO_FI_PRODOTTI_BY_STRUTTURA[fiStruttura].includes(fiProdotto)) {
      fiProdotto = '';
    }
  }

  const fiFinanziaria = (draft.fiFinanziaria || '').trim().slice(0, 80);
  const fiImportoDaLiquidare = cleanEuro(draft.fiImportoDaLiquidare, 10000000);
  const fiTariffa = (draft.fiTariffa || '').trim().slice(0, 80);
  const fiTasso = cleanRate(draft.fiTasso);

  // Strictly normalize rate & duration fields according to Struttura (and Prodotto === 'FREE-VALUE')
  const fiRataUnica = fiStruttura === 'LINEARE' ? cleanEuro(draft.fiRataUnica, 1000000) : 0;
  const fiRataPrimoPeriodo =
    fiStruttura === 'DOPPIO_PERIODO' || fiStruttura === 'FIDELIZZANTE'
      ? cleanEuro(draft.fiRataPrimoPeriodo, 1000000)
      : 0;
  const fiValoreMaxirata =
    fiStruttura === 'DOPPIO_PERIODO' ? cleanEuro(draft.fiValoreMaxirata, 10000000) : 0;
  const fiValoreVgf =
    fiStruttura === 'FIDELIZZANTE' ? cleanEuro(draft.fiValoreVgf, 10000000) : 0;
  const fiRataSecondoPeriodo =
    fiStruttura === 'DOPPIO_PERIODO' ||
    (fiStruttura === 'FIDELIZZANTE' && fiProdotto === 'FREE-VALUE')
      ? cleanEuro(draft.fiRataSecondoPeriodo, 1000000)
      : 0;
  const fiCanonePrimoPeriodo =
    fiStruttura === 'LEASING' ? cleanEuro(draft.fiCanonePrimoPeriodo, 1000000) : 0;
  const fiValoreRiscatto =
    fiStruttura === 'LEASING' ? cleanEuro(draft.fiValoreRiscatto, 10000000) : 0;

  let fiDurataMesi = 0;
  let fiDurataPrimoPeriodo = 0;
  let fiDurataSecondoPeriodo = 0;

  if (fiStruttura === 'LINEARE' || fiStruttura === 'NOLEGGIO') {
    fiDurataMesi = cleanMonths(draft.fiDurataMesi);
  } else if (fiStruttura === 'DOPPIO_PERIODO') {
    fiDurataPrimoPeriodo = cleanMonths(draft.fiDurataPrimoPeriodo);
    fiDurataSecondoPeriodo = cleanMonths(draft.fiDurataSecondoPeriodo);
    fiDurataMesi = Math.min(240, fiDurataPrimoPeriodo + fiDurataSecondoPeriodo);
  } else if (fiStruttura === 'FIDELIZZANTE' || fiStruttura === 'LEASING') {
    fiDurataPrimoPeriodo = cleanMonths(draft.fiDurataPrimoPeriodo);
    fiDurataMesi = fiDurataPrimoPeriodo;
  } else {
    fiDurataMesi = cleanMonths(draft.fiDurataMesi);
  }

  // Remunerazione Finanziamento — server-aligned clean & recompute
  const fiCapitaleFinanziato = cleanEuro(draft.fiCapitaleFinanziato, 10000000);
  const fiMonteInteressi = cleanEuro(draft.fiMonteInteressi, 10000000);
  const fiRistornoSpese = cleanEuro(draft.fiRistornoSpese, 1000000);
  const fiGettoniExtra = cleanEuro(draft.fiGettoniExtra, 1000000);
  const fiRemunerazionePercApplicata = cleanRate(draft.fiRemunerazionePercApplicata);
  const fiBaseCalcoloApplicata: BackOfficeFiRemunerazioneBase =
    draft.fiBaseCalcoloApplicata === 'CAPITALE_FINANZIATO' ||
    draft.fiBaseCalcoloApplicata === 'MONTE_INTERESSI'
      ? draft.fiBaseCalcoloApplicata
      : 'AUTO';

  const calc = computeFiRemunerazione({
    fiFinanziaria,
    fiTipoFinanziamento,
    fiStruttura,
    fiDurataMesi,
    fiDurataPrimoPeriodo,
    fiDurataSecondoPeriodo,
    fiCapitaleFinanziato,
    fiMonteInteressi,
    fiRistornoSpese,
    fiGettoniExtra,
    fiRemunerazionePercApplicata,
    fiBaseCalcoloApplicata,
    stellantisMultipliers,
  });

  const fiAssicurazione = (draft.fiAssicurazione || '').trim().slice(0, 80);
  const fiServiziDettaglio = sanitizeFiServiziDettaglio(draft.fiServiziDettaglio);
  const serviziSummary = computeFiServiziSummary({
    fiAssicurazione,
    fiServiziDettaglio,
    fiFinanziaria,
    fiImportoDaLiquidare,
  });
  const fiScontoPush = cleanEuro(draft.fiScontoPush, 10000000);
  const margineNettoCalc = computeFiMargineNettoPratica({
    fiTotaleRemunerazione: calc.totaleRemunerazione,
    fiTotaleRemunerazioneServizi: serviziSummary.totaleRemunerazioneServizi,
    fiScontoPush,
  });

  const path = `${BO_SALES_COLLECTION}/${sale.id}`;
  try {
    await updateDoc(doc(db, BO_SALES_COLLECTION, sale.id), {
      fiFinanziaria,
      fiImportoDaLiquidare,
      fiImportoFinanziato: fiCapitaleFinanziato > 0 ? fiCapitaleFinanziato : fiImportoDaLiquidare,
      fiTipoFinanziamento,
      fiStruttura,
      fiProdotto,
      fiTariffa,
      fiTasso,
      fiRataUnica,
      fiRataPrimoPeriodo,
      fiValoreMaxirata,
      fiValoreVgf,
      fiRataSecondoPeriodo,
      fiCanonePrimoPeriodo,
      fiValoreRiscatto,
      fiDurataMesi,
      fiDurataPrimoPeriodo,
      fiDurataSecondoPeriodo,
      fiCapitaleFinanziato,
      fiMonteInteressi,
      fiRistornoSpese,
      fiGettoniExtra,
      fiRemunerazionePercApplicata,
      fiBaseCalcoloApplicata,
      fiMoltiplicatoreDurataApplicato: calc.moltiplicatoreDurata,
      fiProvvigioneFinanziamento: calc.provvigioneFinanziamento,
      fiTotaleRemunerazione: calc.totaleRemunerazione,
      fiAssicurazione,
      fiServiziDettaglio,
      fiTotaleImportoServizi: serviziSummary.totaleImportoServizi,
      fiTotaleRemunerazioneServizi: serviziSummary.totaleRemunerazioneServizi,
      fiScontoPush,
      fiMargineNettoPratica: margineNettoCalc.margineNetto,
      fiServizi: serviziSummary.summaryText,
      fiRemunerativita: margineNettoCalc.margineNetto,
      fiUpdatedByUid: actorUid,
      fiUpdatedByName: actorName,
      updatedByUid: actorUid,
      updatedByName: actorName,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}

function buildSanitizedFiAnagraficaFields(
  draft: BackOfficeFiAnagraficaDraft,
  stellantisMultipliers?: BackOfficeFiStellantisMultiplierItem[]
) {
  const cleanEuro = (v: number, max = 10000000) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.round(Math.max(0, Math.min(max, n)) * 100) / 100;
  };
  const cleanRate = (v: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return 0;
    return Math.round(Math.max(0, Math.min(100, n)) * 100) / 100;
  };
  const cleanMonths = (v: number) => {
    const n = Math.round(Number(v) || 0);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, Math.min(240, n));
  };

  const validStrutture: BackOfficeFiStruttura[] = [
    '',
    'LINEARE',
    'DOPPIO_PERIODO',
    'FIDELIZZANTE',
    'LEASING',
    'NOLEGGIO',
  ];
  const fiStruttura: BackOfficeFiStruttura = validStrutture.includes(draft.fiStruttura)
    ? draft.fiStruttura
    : '';
  const fiTipoFinanziamento: BackOfficeFiTipoFinanziamento =
    draft.fiTipoFinanziamento === 'CAMPAGNA' || draft.fiTipoFinanziamento === 'STANDARD'
      ? draft.fiTipoFinanziamento
      : '';

  const fiFinanziaria = (draft.fiFinanziaria || '').trim().slice(0, 80);
  const fiImportoDaLiquidare = cleanEuro(draft.fiImportoDaLiquidare);
  const fiProdotto = (draft.fiProdotto || '').trim().slice(0, 80);
  const fiTariffa = (draft.fiTariffa || '').trim().slice(0, 80);
  const fiTasso = cleanRate(draft.fiTasso);
  const fiRataUnica = cleanEuro(draft.fiRataUnica, 1000000);
  const fiRataPrimoPeriodo = cleanEuro(draft.fiRataPrimoPeriodo, 1000000);
  const fiValoreMaxirata = cleanEuro(draft.fiValoreMaxirata);
  const fiValoreVgf = cleanEuro(draft.fiValoreVgf);
  const fiRataSecondoPeriodo = cleanEuro(draft.fiRataSecondoPeriodo, 1000000);
  const fiCanonePrimoPeriodo = cleanEuro(draft.fiCanonePrimoPeriodo, 1000000);
  const fiValoreRiscatto = cleanEuro(draft.fiValoreRiscatto);
  const fiDurataPrimoPeriodo = cleanMonths(draft.fiDurataPrimoPeriodo);
  const fiDurataSecondoPeriodo = cleanMonths(draft.fiDurataSecondoPeriodo);
  const fiDurataMesi =
    fiStruttura === 'DOPPIO_PERIODO'
      ? cleanMonths(fiDurataPrimoPeriodo + fiDurataSecondoPeriodo)
      : fiStruttura === 'FIDELIZZANTE' || fiStruttura === 'LEASING'
        ? fiDurataPrimoPeriodo
        : cleanMonths(draft.fiDurataMesi);

  const fiCapitaleFinanziato = cleanEuro(draft.fiCapitaleFinanziato);
  const fiMonteInteressi = cleanEuro(draft.fiMonteInteressi);
  const fiRistornoSpese = cleanEuro(draft.fiRistornoSpese, 1000000);
  const fiGettoniExtra = cleanEuro(draft.fiGettoniExtra, 1000000);
  const fiRemunerazionePercApplicata = cleanRate(draft.fiRemunerazionePercApplicata);
  const fiBaseCalcoloApplicata: BackOfficeFiRemunerazioneBase =
    draft.fiBaseCalcoloApplicata === 'CAPITALE_FINANZIATO' ||
    draft.fiBaseCalcoloApplicata === 'MONTE_INTERESSI'
      ? draft.fiBaseCalcoloApplicata
      : 'AUTO';

  const calc = computeFiRemunerazione({
    fiFinanziaria,
    fiTipoFinanziamento,
    fiStruttura,
    fiDurataMesi,
    fiDurataPrimoPeriodo,
    fiDurataSecondoPeriodo,
    fiCapitaleFinanziato,
    fiMonteInteressi,
    fiRistornoSpese,
    fiGettoniExtra,
    fiRemunerazionePercApplicata,
    fiBaseCalcoloApplicata,
    stellantisMultipliers,
  });

  const fiAssicurazione = (draft.fiAssicurazione || '').trim().slice(0, 80);
  const fiServiziDettaglio = sanitizeFiServiziDettaglio(draft.fiServiziDettaglio);
  const serviziSummary = computeFiServiziSummary({
    fiAssicurazione,
    fiServiziDettaglio,
    fiFinanziaria,
    fiImportoDaLiquidare,
  });
  const fiScontoPush = cleanEuro(draft.fiScontoPush, 10000000);
  const margineNettoCalc = computeFiMargineNettoPratica({
    fiTotaleRemunerazione: calc.totaleRemunerazione,
    fiTotaleRemunerazioneServizi: serviziSummary.totaleRemunerazioneServizi,
    fiScontoPush,
  });

  return {
    fiFinanziaria,
    fiImportoDaLiquidare,
    fiImportoFinanziato: fiCapitaleFinanziato > 0 ? fiCapitaleFinanziato : fiImportoDaLiquidare,
    fiTipoFinanziamento,
    fiStruttura,
    fiProdotto,
    fiTariffa,
    fiTasso,
    fiRataUnica,
    fiRataPrimoPeriodo,
    fiValoreMaxirata,
    fiValoreVgf,
    fiRataSecondoPeriodo,
    fiCanonePrimoPeriodo,
    fiValoreRiscatto,
    fiDurataMesi,
    fiDurataPrimoPeriodo,
    fiDurataSecondoPeriodo,
    fiCapitaleFinanziato,
    fiMonteInteressi,
    fiRistornoSpese,
    fiGettoniExtra,
    fiRemunerazionePercApplicata,
    fiBaseCalcoloApplicata,
    fiMoltiplicatoreDurataApplicato: calc.moltiplicatoreDurata,
    fiProvvigioneFinanziamento: calc.provvigioneFinanziamento,
    fiTotaleRemunerazione: calc.totaleRemunerazione,
    fiAssicurazione,
    fiServiziDettaglio,
    fiTotaleImportoServizi: serviziSummary.totaleImportoServizi,
    fiTotaleRemunerazioneServizi: serviziSummary.totaleRemunerazioneServizi,
    fiScontoPush,
    fiMargineNettoPratica: margineNettoCalc.margineNetto,
    fiServizi: serviziSummary.summaryText,
    fiRemunerativita: margineNettoCalc.margineNetto,
  };
}

/**
 * Alloca atomicamente il protocollo progressivo di liquidazione nel formato
 * `{ANNO}/{CODICE_FINANZIARIA}{5_CIFRE}` (es. `2026/SFS00001`).
 */
async function allocateFiLiquidazioneProtocol(
  company: BackOfficeSaleCompany,
  finanziaria: string,
  dataLiquidazione: string,
  actorUid: string
): Promise<{ protocollo: string; year: string; code: string; seq: number }> {
  const year = dataLiquidazione.slice(0, 4);
  const code = getFiFinanziariaProtocolCode(finanziaria);
  const prefix = `LIQ_${year}_${code}`;
  const counterId = buildCounterDocId(company, prefix);
  const counterPath = `${BO_SALES_COUNTERS_COLLECTION}/${counterId}`;
  const counterRef = doc(db, BO_SALES_COUNTERS_COLLECTION, counterId);

  try {
    const nextSeq = await runTransaction(db, async (tx) => {
      const snap = await tx.get(counterRef);
      const rawSeq = snap.exists() ? Number(snap.data()?.lastSeq ?? 0) : 0;
      const prevSeq = Number.isFinite(rawSeq) && rawSeq >= 0 ? Math.floor(rawSeq) : 0;
      const seq = prevSeq + 1;

      if (snap.exists()) {
        tx.update(counterRef, {
          lastSeq: seq,
          updatedByUid: actorUid,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(counterRef, {
          id: counterId,
          company,
          prefix,
          lastSeq: seq,
          updatedByUid: actorUid,
          updatedAt: serverTimestamp(),
        });
      }
      return seq;
    });

    const protocollo = `${year}/${code}${String(nextSeq).padStart(5, '0')}`;
    return { protocollo, year, code, seq: nextSeq };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, counterPath);
    throw err;
  }
}

/**
 * Convalida e registra la liquidazione di un finanziamento già presente nel Venduto.
 * Rilascia automaticamente il protocollo numerico (es. 2026/SFS00001) alla prima convalida
 * e lo preserva nelle eventuali modifiche successive.
 */
export async function registerBackOfficeFiLiquidazione(
  sale: BackOfficeSaleDoc,
  draft: BackOfficeFiLiquidazioneDraft,
  userProfile: UserProfileDoc
): Promise<{ protocollo: string }> {
  if (!isFiManagerUser(userProfile)) {
    throw new Error('La registrazione della liquidazione è riservata esclusivamente al profilo F&I Manager.');
  }

  const fiNumeroContrattoFinanziamento = (draft.fiNumeroContrattoFinanziamento || '')
    .trim()
    .slice(0, 60);
  if (!fiNumeroContrattoFinanziamento) {
    throw new Error('Inserisci il Numero Contratto Finanziamento.');
  }

  const fiDataLiquidazione = cleanDateString(draft.fiDataLiquidazione);
  if (!fiDataLiquidazione) {
    throw new Error('Inserisci una Data di Liquidazione valida.');
  }

  const rawImporto = Number(draft.fiImportoLiquidato);
  const fiImportoLiquidato =
    Number.isFinite(rawImporto) && rawImporto >= 0
      ? Math.round(Math.min(10000000, rawImporto) * 100) / 100
      : 0;
  if (fiImportoLiquidato <= 0) {
    throw new Error('Inserisci un Importo Liquidato maggiore di zero.');
  }

  const fiLiquidazioneNote = (draft.fiLiquidazioneNote || '').trim().slice(0, 1500);
  const actorUid = auth.currentUser?.uid || userProfile.uid;
  const actorName =
    (userProfile.displayName || userProfile.email || auth.currentUser?.email || 'F&I Manager')
      .trim()
      .slice(0, 120) || 'F&I Manager';

  if (sale.fiDataLiquidazione && sale.fiDataLiquidazione.length >= 7) {
    await assertBackOfficeMonthOpen(
      sale.company,
      'fi_fatturato',
      sale.fiDataLiquidazione.slice(0, 7)
    );
  }
  await assertBackOfficeMonthOpen(sale.company, 'fi_fatturato', fiDataLiquidazione.slice(0, 7));

  let protocollo = (sale.fiProtocolloLiquidazione || '').trim();
  if (!protocollo) {
    const allocated = await allocateFiLiquidazioneProtocol(
      sale.company,
      sale.fiFinanziaria || sale.finanziaria || '',
      fiDataLiquidazione,
      actorUid
    );
    protocollo = allocated.protocollo;
  }

  const path = `${BO_SALES_COLLECTION}/${sale.id}`;
  try {
    await updateDoc(doc(db, BO_SALES_COLLECTION, sale.id), {
      fiNumeroContrattoFinanziamento,
      fiDataLiquidazione,
      fiImportoLiquidato,
      fiProtocolloLiquidazione: protocollo,
      fiLiquidazioneRegistrata: true,
      fiLiquidazioneByUid: actorUid,
      fiLiquidazioneByName: actorName,
      fiLiquidazioneNote,
      updatedByUid: actorUid,
      updatedByName: actorName,
      updatedAt: serverTimestamp(),
    });
    return { protocollo };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}

/**
 * Inserimento manuale completo di una liquidazione F&I (pensato per pratiche 2027 / pregresse
 * non presenti nel registro Venduto): anagrafica contratto + tutta la sezione Finanziamento Venduto
 * + sezione Liquidazione con rilascio automatico del protocollo numerico.
 */
export async function createManualBackOfficeFiLiquidazione(
  input: BackOfficeFiManualLiquidazioneInput,
  userProfile: UserProfileDoc,
  stellantisMultipliers?: BackOfficeFiStellantisMultiplierItem[]
): Promise<{ id: string; numeroContratto: string; protocollo: string }> {
  if (!isFiManagerUser(userProfile)) {
    throw new Error('L’inserimento manuale della liquidazione è riservato al profilo F&I Manager.');
  }

  const meta = BO_SALE_COMPANY_META[input.company];
  if (!meta) {
    throw new Error('Società non valida.');
  }

  const clienteNome = (input.clienteNome || '').trim().slice(0, 140);
  if (!clienteNome) {
    throw new Error('Inserisci Cognome e Nome / Ragione Sociale del cliente.');
  }
  const venditoreNome =
    canonicalizeSellerName(input.venditoreNome).slice(0, 120) || 'F&I Manager';
  const marca = (input.marca || '').trim().slice(0, 60);
  if (!marca) {
    throw new Error('Inserisci la Marca del veicolo.');
  }
  const modello = (input.modello || '').trim().slice(0, 120);
  if (!modello) {
    throw new Error('Inserisci il Modello del veicolo.');
  }

  const fiNumeroContrattoFinanziamento = (
    input.liquidazioneDraft.fiNumeroContrattoFinanziamento || ''
  )
    .trim()
    .slice(0, 60);
  if (!fiNumeroContrattoFinanziamento) {
    throw new Error('Inserisci il Numero Contratto Finanziamento.');
  }

  const fiDataLiquidazione = cleanDateString(input.liquidazioneDraft.fiDataLiquidazione);
  if (!fiDataLiquidazione) {
    throw new Error('Inserisci una Data di Liquidazione valida.');
  }

  const rawImporto = Number(input.liquidazioneDraft.fiImportoLiquidato);
  const fiImportoLiquidato =
    Number.isFinite(rawImporto) && rawImporto >= 0
      ? Math.round(Math.min(10000000, rawImporto) * 100) / 100
      : 0;
  if (fiImportoLiquidato <= 0) {
    throw new Error('Inserisci un Importo Liquidato maggiore di zero.');
  }

  const dataContratto = cleanDateString(input.dataContratto) || fiDataLiquidazione;
  const meseCompetenza = fiDataLiquidazione.slice(0, 7);
  const fiLiquidazioneNote = (input.liquidazioneDraft.fiLiquidazioneNote || '').trim().slice(0, 1500);
  const actorUid = auth.currentUser?.uid || userProfile.uid;
  const actorName =
    (userProfile.displayName || userProfile.email || auth.currentUser?.email || 'F&I Manager')
      .trim()
      .slice(0, 120) || 'F&I Manager';

  await assertBackOfficeMonthOpen(input.company, 'fi_fatturato', fiDataLiquidazione.slice(0, 7));

  const fiFields = buildSanitizedFiAnagraficaFields(input.fiDraft, stellantisMultipliers);
  const allocated = await allocateFiLiquidazioneProtocol(
    input.company,
    fiFields.fiFinanziaria,
    fiDataLiquidazione,
    actorUid
  );

  const manualContractRef = (input.numeroContratto || '').trim().toUpperCase().slice(0, 40);
  const numeroContratto =
    manualContractRef.length >= 6
      ? manualContractRef
      : `LIQ-${allocated.year}-${allocated.code}${String(allocated.seq).padStart(5, '0')}`;

  const id = generateSaleId();
  const salePath = `${BO_SALES_COLLECTION}/${id}`;
  const saleRef = doc(db, BO_SALES_COLLECTION, id);

  const payload = {
    id,
    company: input.company,
    societa: meta.societa,
    numeroContratto,
    dataContratto,
    meseCompetenza,
    canaleVendita: input.canaleVendita,
    tipoUsato: '',
    usatoInCaricoA: '',
    statoPratica: 'FATTURATA' as const,
    codiceCliente: (input.codiceCliente || '').trim().slice(0, 40),
    clienteNome,
    clienteCodiceFiscale: '',
    clientePartitaIva: '',
    comuneResidenza: (input.comuneResidenza || '').trim().slice(0, 80),
    provinciaResidenza: (input.provinciaResidenza || '').trim().toUpperCase().slice(0, 10),
    clienteTelefono: (input.clienteTelefono || '').trim().slice(0, 40),
    clienteEmail: (input.clienteEmail || '').trim().slice(0, 120),
    venditoreNome,
    hasMediazione: false,
    salonistaNome: '',
    sede: (input.sede || 'Prato').trim().slice(0, 60) || 'Prato',
    marca,
    codiceMvs: '',
    modello,
    codiceModello: '',
    allestimento: (input.allestimento || '').trim().slice(0, 140),
    codiceAllestimento: '',
    disponibilitaVeicolo: '',
    telaio: (input.telaio || '').trim().toUpperCase().slice(0, 40),
    targa: (input.targa || '').trim().toUpperCase().slice(0, 20),
    dataImmatricolazione: cleanDateString(input.dataImmatricolazione),
    numeroCcf: '',
    dataCcf: '',
    dataConsegna: '',
    serviziAccessori: [],
    totaleServiziAccessori: 0,
    totaleMargineServiziAccessori: 0,
    modalitaPagamento: input.modalitaPagamento,
    finanziaria: fiFields.fiFinanziaria,
    prezzoListino: 0,
    prezzoVendita: 0,
    fatturato: 0,
    delta: 0,
    scontoApplicato: 0,
    hasPermuta: false,
    valorePermuta: 0,
    hasRottamazione: false,
    permutaMarca: '',
    permutaModello: '',
    permutaTarga: '',
    permutaDataImmatricolazione: '',
    permutaDestinazione: '',
    permutaIntestatarioDiverso: false,
    permutaGradoParentela: '',
    permutaIntestatarioNome: '',
    dataOcf: '',
    numeroOcf: '',
    importoFatturaAcquisto: 0,
    tipoMovimento: 'LIQUIDAZIONE_MANUALE_FI' as BackOfficeContractMovementType,
    ...fiFields,
    fiUpdatedByUid: actorUid,
    fiUpdatedByName: actorName,
    fiNumeroContrattoFinanziamento,
    fiDataLiquidazione,
    fiImportoLiquidato,
    fiProtocolloLiquidazione: allocated.protocollo,
    fiLiquidazioneRegistrata: true,
    fiLiquidazioneByUid: actorUid,
    fiLiquidazioneByName: actorName,
    fiLiquidazioneNote,
    campagne: [],
    campagneCount: 0,
    totaleCampagneAtteso: 0,
    totaleCampagneIncassato: 0,
    totaleRipianamentoResiduo: 0,
    statoRipianamento: 'NESSUNA' as const,
    noteBackOffice: '',
    createdByUid: actorUid,
    createdByName: actorName,
    updatedByUid: actorUid,
    updatedByName: actorName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(saleRef, payload);
    return { id, numeroContratto, protocollo: allocated.protocollo };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, salePath);
    throw err;
  }
}

/**
 * Aggiorna una liquidazione manuale F&I già registrata (anagrafica + F&I venduto + liquidazione),
 * preservando il protocollo già rilasciato.
 */
export async function updateManualBackOfficeFiLiquidazione(
  sale: BackOfficeSaleDoc,
  input: BackOfficeFiManualLiquidazioneInput,
  userProfile: UserProfileDoc,
  stellantisMultipliers?: BackOfficeFiStellantisMultiplierItem[]
): Promise<{ protocollo: string }> {
  if (!isFiManagerUser(userProfile)) {
    throw new Error('La modifica della liquidazione manuale è riservata al profilo F&I Manager.');
  }

  const clienteNome = (input.clienteNome || '').trim().slice(0, 140);
  if (!clienteNome) {
    throw new Error('Inserisci Cognome e Nome / Ragione Sociale del cliente.');
  }
  const venditoreNome =
    canonicalizeSellerName(input.venditoreNome).slice(0, 120) || 'F&I Manager';
  const marca = (input.marca || '').trim().slice(0, 60);
  const modello = (input.modello || '').trim().slice(0, 120);
  if (!marca || !modello) {
    throw new Error('Inserisci Marca e Modello del veicolo.');
  }

  const fiNumeroContrattoFinanziamento = (
    input.liquidazioneDraft.fiNumeroContrattoFinanziamento || ''
  )
    .trim()
    .slice(0, 60);
  if (!fiNumeroContrattoFinanziamento) {
    throw new Error('Inserisci il Numero Contratto Finanziamento.');
  }

  const fiDataLiquidazione = cleanDateString(input.liquidazioneDraft.fiDataLiquidazione);
  if (!fiDataLiquidazione) {
    throw new Error('Inserisci una Data di Liquidazione valida.');
  }

  const rawImporto = Number(input.liquidazioneDraft.fiImportoLiquidato);
  const fiImportoLiquidato =
    Number.isFinite(rawImporto) && rawImporto >= 0
      ? Math.round(Math.min(10000000, rawImporto) * 100) / 100
      : 0;
  if (fiImportoLiquidato <= 0) {
    throw new Error('Inserisci un Importo Liquidato maggiore di zero.');
  }

  const dataContratto = cleanDateString(input.dataContratto) || fiDataLiquidazione;
  const meseCompetenza = fiDataLiquidazione.slice(0, 7);
  const fiLiquidazioneNote = (input.liquidazioneDraft.fiLiquidazioneNote || '').trim().slice(0, 1500);
  const actorUid = auth.currentUser?.uid || userProfile.uid;
  const actorName =
    (userProfile.displayName || userProfile.email || auth.currentUser?.email || 'F&I Manager')
      .trim()
      .slice(0, 120) || 'F&I Manager';

  if (sale.fiDataLiquidazione && sale.fiDataLiquidazione.length >= 7) {
    await assertBackOfficeMonthOpen(
      sale.company,
      'fi_fatturato',
      sale.fiDataLiquidazione.slice(0, 7)
    );
  }
  await assertBackOfficeMonthOpen(sale.company, 'fi_fatturato', fiDataLiquidazione.slice(0, 7));

  const fiFields = buildSanitizedFiAnagraficaFields(input.fiDraft, stellantisMultipliers);

  let protocollo = (sale.fiProtocolloLiquidazione || '').trim();
  if (!protocollo) {
    const allocated = await allocateFiLiquidazioneProtocol(
      sale.company,
      fiFields.fiFinanziaria,
      fiDataLiquidazione,
      actorUid
    );
    protocollo = allocated.protocollo;
  }

  const manualContractRef = (input.numeroContratto || '').trim().toUpperCase().slice(0, 40);
  const numeroContratto =
    manualContractRef.length >= 6 ? manualContractRef : sale.numeroContratto;

  const path = `${BO_SALES_COLLECTION}/${sale.id}`;
  try {
    await updateDoc(doc(db, BO_SALES_COLLECTION, sale.id), {
      numeroContratto,
      dataContratto,
      meseCompetenza,
      canaleVendita: input.canaleVendita,
      codiceCliente: (input.codiceCliente || '').trim().slice(0, 40),
      clienteNome,
      comuneResidenza: (input.comuneResidenza || '').trim().slice(0, 80),
      provinciaResidenza: (input.provinciaResidenza || '').trim().toUpperCase().slice(0, 10),
      clienteTelefono: (input.clienteTelefono || '').trim().slice(0, 40),
      clienteEmail: (input.clienteEmail || '').trim().slice(0, 120),
      venditoreNome,
      sede: (input.sede || 'Prato').trim().slice(0, 60) || 'Prato',
      marca,
      modello,
      allestimento: (input.allestimento || '').trim().slice(0, 140),
      telaio: (input.telaio || '').trim().toUpperCase().slice(0, 40),
      targa: (input.targa || '').trim().toUpperCase().slice(0, 20),
      dataImmatricolazione: cleanDateString(input.dataImmatricolazione),
      modalitaPagamento: input.modalitaPagamento,
      finanziaria: fiFields.fiFinanziaria,
      ...fiFields,
      fiUpdatedByUid: actorUid,
      fiUpdatedByName: actorName,
      fiNumeroContrattoFinanziamento,
      fiDataLiquidazione,
      fiImportoLiquidato,
      fiProtocolloLiquidazione: protocollo,
      fiLiquidazioneRegistrata: true,
      fiLiquidazioneByUid: actorUid,
      fiLiquidazioneByName: actorName,
      fiLiquidazioneNote,
      updatedByUid: actorUid,
      updatedByName: actorName,
      updatedAt: serverTimestamp(),
    });
    return { protocollo };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}

export function isBackOfficeOwnerAdmin(
  userProfile: UserProfileDoc | null | undefined
): boolean {
  return (
    isBootstrappedAdminEmail(userProfile?.email) ||
    isBootstrappedAdminEmail(auth.currentUser?.email)
  );
}

async function assertSaleCanBeDeletedByMonthClosure(
  sale: Partial<BackOfficeSaleDoc>
): Promise<void> {
  if (!sale.company) return;
  const mov = sale.tipoMovimento || 'NORMALE';
  if (
    mov === 'AUTO_IMMATRICOLAZIONE_KM0' ||
    mov === 'AUTO_IMMATRICOLAZIONE_DEMO' ||
    mov === 'IMMATRICOLAZIONE_MANUALE'
  ) {
    await assertBackOfficeMonthOpen(
      sale.company,
      'contratti_immatricolato',
      resolveImmMonthFromFields(sale)
    );
    return;
  }
  if (mov === 'LIQUIDAZIONE_MANUALE_FI') {
    if (sale.fiDataLiquidazione && sale.fiDataLiquidazione.length >= 7) {
      await assertBackOfficeMonthOpen(
        sale.company,
        'fi_fatturato',
        sale.fiDataLiquidazione.slice(0, 7)
      );
    }
    return;
  }
  if (sale.meseCompetenza) {
    await assertBackOfficeMonthOpen(sale.company, 'contratti_venduto', sale.meseCompetenza);
    await assertBackOfficeMonthOpen(sale.company, 'fi_venduto', sale.meseCompetenza);
  }
  if (hasImmDataFields(sale)) {
    await assertBackOfficeMonthOpen(
      sale.company,
      'contratti_immatricolato',
      resolveImmMonthFromFields(sale)
    );
  }
  if (sale.fiDataLiquidazione && sale.fiDataLiquidazione.length >= 7) {
    await assertBackOfficeMonthOpen(
      sale.company,
      'fi_fatturato',
      sale.fiDataLiquidazione.slice(0, 7)
    );
  }
}

export async function deleteBackOfficeSale(
  saleId: string,
  _company: BackOfficeSaleCompany,
  userProfile: UserProfileDoc
): Promise<void> {
  if (!isBackOfficeOwnerAdmin(userProfile)) {
    throw new Error(
      'Eliminazione definitiva riservata esclusivamente all’amministratore proprietario.'
    );
  }
  const path = `${BO_SALES_COLLECTION}/${saleId}`;
  const saleRef = doc(db, BO_SALES_COLLECTION, saleId);
  const snap = await getDoc(saleRef);
  if (snap.exists()) {
    await assertSaleCanBeDeletedByMonthClosure(snap.data() as Partial<BackOfficeSaleDoc>);
  }
  try {
    await deleteDoc(saleRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    throw err;
  }
}

export async function purgeBackOfficeSalesAndCounters(
  company: BackOfficeSaleCompany,
  salesToDelete: BackOfficeSaleDoc[],
  resetCounters: boolean,
  userProfile: UserProfileDoc
): Promise<{ deletedSales: number; resetCountersCount: number }> {
  if (!isBackOfficeOwnerAdmin(userProfile)) {
    throw new Error(
      'Eliminazione scritture riservata esclusivamente all’amministratore proprietario.'
    );
  }

  for (const sale of salesToDelete) {
    if (sale.company !== company) continue;
    await assertSaleCanBeDeletedByMonthClosure(sale);
  }

  const counterIds = new Set<string>();
  let deletedSales = 0;

  for (const sale of salesToDelete) {
    if (sale.company !== company) continue;
    if (resetCounters) {
      const { prefix } = getContractNumberPrefix(
        sale.canaleVendita,
        sale.marca,
        sale.tipoUsato,
        sale.dataContratto,
        sale.company
      );
      if (/^([0-9]{4})?[A-Z]{4}$/.test(prefix)) {
        counterIds.add(buildCounterDocId(company, prefix));
      }
      const cleanNum = (sale.numeroContratto || '').replace(/^ST-/i, '').trim().toUpperCase();
      const match = cleanNum.match(/^([0-9]{4}[A-Z]{4}|[A-Z]{4})/);
      if (match?.[1]) {
        counterIds.add(buildCounterDocId(company, match[1]));
      }
    }

    const path = `${BO_SALES_COLLECTION}/${sale.id}`;
    try {
      await deleteDoc(doc(db, BO_SALES_COLLECTION, sale.id));
      deletedSales += 1;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
      throw err;
    }
  }

  let resetCountersCount = 0;
  if (resetCounters && counterIds.size > 0) {
    for (const counterId of counterIds) {
      const path = `${BO_SALES_COUNTERS_COLLECTION}/${counterId}`;
      try {
        await deleteDoc(doc(db, BO_SALES_COUNTERS_COLLECTION, counterId));
        resetCountersCount += 1;
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, path);
        throw err;
      }
    }
  }

  return { deletedSales, resetCountersCount };
}

// ============================================================================
// Excel Export (2-Sheet Workbook: Registro Vendite + Dettaglio Campagne)
// ============================================================================

export function exportBackOfficeSalesToExcel(
  company: BackOfficeSaleCompany,
  sales: BackOfficeSaleDoc[]
): void {
  const salesRows = sales.map((s) => ({
    Società: s.societa,
    'N° Contratto': s.numeroContratto || '-',
    'Tipo Movimento':
      s.tipoMovimento === 'STORNO_VARIAZIONE'
        ? 'STORNO VARIAZIONE'
        : s.tipoMovimento === 'STORNO_ANNULLAMENTO'
          ? 'STORNO ANNULLAMENTO'
          : s.tipoMovimento === 'VARIAZIONE'
            ? 'VARIAZIONE'
            : s.tipoMovimento === 'AUTO_IMMATRICOLAZIONE_KM0'
              ? 'AUTO-IMMATRICOLAZIONE KM0'
              : s.tipoMovimento === 'AUTO_IMMATRICOLAZIONE_DEMO'
                ? 'AUTO-IMMATRICOLAZIONE DEMO'
                : s.tipoMovimento === 'IMMATRICOLAZIONE_MANUALE'
                  ? 'IMMATRICOLATO MANUALE (FUORI VENDUTO)'
                  : 'CONTRATTO',
    'Rif. Origine / Storno':
      s.contrattoOrigineNumero || s.stornoNumeroContratto || s.nuovoContrattoNumero || '',
    'Data Contratto': s.dataContratto,
    'Mese Competenza': s.meseCompetenza,
    'Codice Cliente Infinity': s.codiceCliente || '',
    Cliente: s.clienteNome,
    'Codice Fiscale': s.clienteCodiceFiscale || '',
    'Partita IVA': s.clientePartitaIva || '',
    Comune: s.comuneResidenza || '',
    Provincia: s.provinciaResidenza || '',
    Telefono: s.clienteTelefono || '',
    Email: s.clienteEmail || '',
    Venditore: s.venditoreNome,
    Mediazione: s.hasMediazione ? 'SI' : 'NO',
    Salonista: s.hasMediazione ? s.salonistaNome || '' : '',
    Tipo: BO_SALE_CHANNEL_LABELS[s.canaleVendita],
    ...(company === 'NUOVA 4M SRL'
      ? {
          'Tipo Vendita':
            s.tipoVendita && s.tipoVendita in BO_NUOVA_4M_SALE_TYPE_LABELS
              ? BO_NUOVA_4M_SALE_TYPE_LABELS[s.tipoVendita]
              : '',
        }
      : {
          'Tipo Usato':
            s.canaleVendita === 'USATO' && s.tipoUsato && s.tipoUsato in BO_USED_TYPE_META
              ? BO_USED_TYPE_META[s.tipoUsato].label
              : '',
          'Usato in carico a': s.canaleVendita === 'USATO' ? s.usatoInCaricoA || '' : '',
        }),
    Brand: s.marca,
    'Codice MVS': s.codiceMvs || '',
    Modello: s.modello,
    ...(company === 'NUOVA 4M SRL' ? {} : { 'Codice Modello': s.codiceModello || '' }),
    Allestimento: s.allestimento || '',
    ...(company === 'NUOVA 4M SRL' ? {} : { 'Codice Allestimento': s.codiceAllestimento || '' }),
    Disponibilità:
      s.disponibilitaVeicolo && s.disponibilitaVeicolo in BO_VEHICLE_AVAILABILITY_LABELS
        ? BO_VEHICLE_AVAILABILITY_LABELS[s.disponibilitaVeicolo]
        : '',
    Telaio: s.telaio || '',
    Targa: s.targa || '',
    'Servizi Accessori': (s.serviziAccessori || [])
      .map(
        (srv) =>
          `${srv.nome}${srv.descrizione ? ` (${srv.descrizione})` : ''} [${srv.modalita === 'OMAGGIO' ? 'OMAGGIO' : `€${srv.importo}`}${srv.margineImporto !== 0 ? ` / Marg €${srv.margineImporto}` : ''}]`
      )
      .join('; '),
    'Totale Servizi Accessori (€)': s.totaleServiziAccessori ?? 0,
    'Margine Servizi Accessori (€)': s.totaleMargineServiziAccessori ?? 0,
    'Tipo Pagamento': BO_SALE_PAYMENT_LABELS[s.modalitaPagamento],
    'Fatturato (€)': s.fatturato ?? s.prezzoVendita,
    'Delta (€)': s.delta ?? 0,
    Permuta: s.hasPermuta ? 'SI' : 'NO',
    'Valore Permuta (€)': s.valorePermuta,
    'Brand Vettura in Permuta': s.permutaMarca || '',
    'Modello Vettura in Permuta': s.permutaModello || '',
    'Targa Vettura in Permuta': s.permutaTarga || '',
    'Data Imm. Vettura in Permuta': s.permutaDataImmatricolazione || '',
    'Destinazione Vettura in Permuta':
      s.permutaDestinazione && s.permutaDestinazione in BO_TRADEIN_DESTINATION_LABELS
        ? BO_TRADEIN_DESTINATION_LABELS[s.permutaDestinazione]
        : '',
    'Intestatario Vettura in Permuta Diverso': s.permutaIntestatarioDiverso ? 'SI' : 'NO',
    'Grado Parentela': s.permutaGradoParentela || '',
    'Intestatario Vettura in Permuta': s.permutaIntestatarioNome || '',
    'Data OCF': s.dataOcf || '',
    'Numero OCF': s.numeroOcf || '',
    'Fattura Acquisto (€)': s.importoFatturaAcquisto ?? 0,
    'Data Immatricolazione': s.dataImmatricolazione || '',
    CCF: s.numeroCcf || '',
    'Data CCF': s.dataCcf || '',
    'F&I Finanziaria': s.fiFinanziaria || '',
    'F&I Importo Finanziato (€)': s.fiImportoFinanziato ?? 0,
    'F&I Capitale Finanziato (€)': s.fiCapitaleFinanziato ?? 0,
    'F&I Monte Interessi (€)': s.fiMonteInteressi ?? 0,
    'F&I Ristorno Spese (€)': s.fiRistornoSpese ?? 0,
    'F&I Gettoni Extra (€)': s.fiGettoniExtra ?? 0,
    'F&I Provvigione Finanziamento (€)': s.fiProvvigioneFinanziamento ?? 0,
    'F&I Durata (mesi)': s.fiDurataMesi ?? 0,
    'F&I Assicurazione': s.fiAssicurazione || '',
    'F&I Servizi': s.fiServizi || '',
    'F&I Importo Servizi (€)': s.fiTotaleImportoServizi ?? 0,
    'F&I Remunerazione Finanziamento (€)': s.fiTotaleRemunerazione ?? 0,
    'F&I Remunerazione Servizi (€)': s.fiTotaleRemunerazioneServizi ?? 0,
    'F&I Sconto Push (€)': s.fiScontoPush ?? 0,
    'F&I Margine Netto Pratica (€)': computeFiMargineNettoPratica(s).margineNetto,
    'N° Campagne': s.campagneCount,
    'Campagne Previste (€)': s.totaleCampagneAtteso,
    'Incassato Casa Madre (€)': s.totaleCampagneIncassato,
    'Da Incassare / Ratei-Risconti (€)': s.totaleRipianamentoResiduo,
    'Stato Ripianamento': BO_RIPIANAMENTO_SUMMARY_LABELS[s.statoRipianamento],
    'Note Back Office': s.noteBackOffice,
  }));

  const campaignRows: Record<string, string | number>[] = [];
  for (const s of sales) {
    for (const c of s.campagne) {
      const residuo = Math.max(0, roundCurrency(c.importoAtteso - c.importoIncassato));
      campaignRows.push({
        Società: s.societa,
        'N° Contratto': s.numeroContratto || '-',
        'Data Contratto': s.dataContratto,
        Cliente: s.clienteNome,
        Venditore: s.venditoreNome,
        Veicolo: `${s.marca} ${s.modello}`.trim(),
        Telaio: s.telaio || '',
        Targa: s.targa || '',
        'Tipo Campagna': BO_CAMPAIGN_TYPE_LABELS[c.tipologia],
        Gestione:
          BO_CAMPAIGN_MANAGEMENT_LABELS[
            c.modalitaGestione === 'AUTOMATICA' ? 'AUTOMATICA' : 'A_RICHIESTA'
          ],
        'Modalità Calcolo':
          c.modalitaCalcolo === 'PERCENTUALE'
            ? `${c.percentualeSuFattura || 0}% su Fattura Acquisto`
            : 'Importo fisso',
        'Fattura Acquisto (€)': s.importoFatturaAcquisto ?? 0,
        'Codice Campagna': c.codiceCampagna || '-',
        Descrizione: c.descrizione,
        'Stato Campagna': BO_CAMPAIGN_STATUS_LABELS[c.stato],
        'Importo Previsto (€)': c.importoAtteso,
        'Importo Incassato (€)': c.importoIncassato,
        'Da Incassare / Ratei-Risconti (€)': residuo,
        'Documento Fiscale Relativo': c.riferimentoNotaCredito || '',
        'Data Incasso': c.dataIncasso || '',
        'Data Invio': c.dataInvio || '',
        Note: c.note || '',
      });
    }
  }

  const wb = XLSX.utils.book_new();
  const wsSales = XLSX.utils.json_to_sheet(
    salesRows.length > 0 ? salesRows : [{ Messaggio: 'Nessuna vendita nel filtro selezionato' }]
  );
  XLSX.utils.book_append_sheet(wb, wsSales, 'Registro Vendite');

  const wsCampaigns = XLSX.utils.json_to_sheet(
    campaignRows.length > 0
      ? campaignRows
      : [{ Messaggio: 'Nessuna campagna / ripianamento nel filtro selezionato' }]
  );
  XLSX.utils.book_append_sheet(wb, wsCampaigns, 'Campagne e Ripianamenti');

  const slug = company === 'PALMUCCI SPA' ? 'Palmucci_SpA' : 'Nuova_4M_Srl';
  const today = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Suite_Reparto_BackOffice_${slug}_${today}.xlsx`);
}
