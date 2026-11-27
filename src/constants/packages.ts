import type {
  DealershipSettingsDoc,
  FormulaCode,
  InsurancePackage,
  UsedAgeTier,
  UsedInsurancePackage,
} from '../types';

export const DEALERSHIP_ID = 'gruppo-palmucci' as const;
export const BOOTSTRAPPED_ADMIN_EMAIL = 'massi.canaccini@gmail.com';

export const USED_BRAND_IDS = {
  STANDARD: 'usato-standard',
  PROMO: 'usato-promo',
} as const;

export function isUsedBrandId(brandId: string): boolean {
  return brandId === USED_BRAND_IDS.STANDARD || brandId === USED_BRAND_IDS.PROMO;
}

export const USED_PARTNER_URLS = {
  agos: 'https://agosweb.it',
  compass: 'https://ari-ocp.compassonline.it/dealer-iam/app/login',
  findomestic: 'https://incommerce.ecredit.it/grafica/accesso_tel/findonline/findonline.html',
} as const;

export const USED_TIER_ORDER: UsedAgeTier[] = ['EVOLUTION', 'SMART', 'VINTAGE'];

export const USED_TIER_META: Record<
  UsedAgeTier,
  {
    code: UsedAgeTier;
    label: string;
    ruleShort: string;
    ruleLong: string;
    accentColor: string;
  }
> = {
  EVOLUTION: {
    code: 'EVOLUTION',
    label: 'EVOLUTION',
    ruleShort: 'Anzianità ≤ 4 anni',
    ruleLong: 'Veicoli usati con anzianità immatricolativa massima di 4 anni',
    accentColor: '#0B1F42',
  },
  SMART: {
    code: 'SMART',
    label: 'SMART',
    ruleShort: 'Anzianità > 4 e ≤ 5 anni',
    ruleLong: 'Veicoli usati con anzianità superiore a 4 anni fino a 5 anni inclusi',
    accentColor: '#334155',
  },
  VINTAGE: {
    code: 'VINTAGE',
    label: 'VINTAGE',
    ruleShort: 'Anzianità oltre 5 anni',
    ruleLong: 'Veicoli usati con anzianità immatricolativa superiore a 5 anni',
    accentColor: '#B00014',
  },
};

export const USED_INSURANCE_PACKAGES: UsedInsurancePackage[] = [
  {
    id: 'used-plat',
    name: 'PLATINUM',
    tier: 'platinum',
    swatchBg: '#0F172A',
    voucherReward: 150,
    stellantisCoverage: 'SET 3 TOP + KASKO + FRANCHIGIA RIMBORSATA',
    insideaCoverage:
      'FURTO E INCENDIO CLASSIC, VALORE A NUOVO = DURATA F/I, COLLISIONE E CREDITO PROTETTO',
  },
  {
    id: 'used-gold',
    name: 'GOLD',
    tier: 'gold',
    swatchBg: '#D97706',
    voucherReward: 100,
    stellantisCoverage: 'SET 3 TOP + FRANCHIGIA RIMBORSATA',
    insideaCoverage: 'FURTO E INCENDIO CLASSIC, VALORE A NUOVO = DURATA F/I E CREDITO PROTETTO',
  },
  {
    id: 'used-silv',
    name: 'SILVER',
    tier: 'silver',
    swatchBg: '#64748B',
    voucherReward: 50,
    stellantisCoverage: 'SET 1 TOP + FRANCHIGIA RIMBORSATA',
    insideaCoverage: 'FURTO E INCENDIO CLASSIC E VALORE A NUOVO = DURATA F/I',
  },
  {
    id: 'used-bronze',
    name: 'BRONZE',
    tier: 'bronze',
    swatchBg: '#92400E',
    stellantisCoverage: 'FURTO E INCENDIO TOP E FRANCHIGIA RIMBORSATA',
    insideaCoverage: 'FURTO E INCENDIO CLASSIC 3VN',
  },
  {
    id: 'used-basic',
    name: 'BASIC',
    tier: 'basic',
    swatchBg: '#475569',
    stellantisCoverage: 'Nessuna polizza inclusa',
    insideaCoverage: 'Nessuna polizza inclusa',
    note: 'Il pacchetto BASIC non prevede polizze assicurative abbinate.',
  },
];

export const FORMULA_META: Record<
  FormulaCode,
  {
    code: FormulaCode;
    label: string;
    shortLabel: string;
    contractBadge: string;
    description: string;
    sheetExportName: string;
  }
> = {
  L: {
    code: 'L',
    label: 'Formula Lineare',
    shortLabel: 'Lineare',
    contractBadge: 'LINEARE',
    description: 'Finanziamento rateale classico a rate costanti',
    sheetExportName: 'LINEARE',
  },
  V: {
    code: 'V',
    label: 'Formula Valore (VGF)',
    shortLabel: 'Valore (VGF)',
    contractBadge: 'VGF',
    description: 'Valore Futuro Garantito con maxi-rata finale',
    sheetExportName: 'VALORE_VGF',
  },
  D: {
    code: 'D',
    label: 'Formula Flex (Rateale Steps)',
    shortLabel: 'Flex Steps',
    contractBadge: 'DOPPIO PERIODO',
    description: 'Rateale doppio periodo con step programmato',
    sheetExportName: 'FLEX_STEPS',
  },
  E: {
    code: 'E',
    label: 'Formula Leasing',
    shortLabel: 'Leasing',
    contractBadge: 'LEASING',
    description: 'Soluzioni leasing B2B e B2C con riscatto',
    sheetExportName: 'LEASING',
  },
};

export const FORMULA_ORDER: FormulaCode[] = ['L', 'V', 'D', 'E'];

export const DEFAULT_SETTINGS: DealershipSettingsDoc = {
  dealershipName: 'Dott. M. Palmucci S.p.A.',
  stellantisUrl: 'https://it-dealer-finance.stellantis.com/',
  deutscheBankUrl: 'https://dbeasy.it',
  insideaUrl: 'https://preventivatore.insidea.it/login',
  avveraUrl: 'https://crea.avverafinanziamenti.it/sales-network-fe/dashboard',
  insuranceDriveUrl:
    'https://drive.google.com/drive/folders/1Lk4F0paH0tgMyQi8nrxjA1oVP1rlp-lP?usp=drive_link',
};

export const BRAND_PRESETS: Array<{ id: string; name: string; accentColor: string }> = [
  { id: 'fiat', name: 'FIAT', accentColor: '#B00014' },
  { id: 'jeep', name: 'JEEP', accentColor: '#3F6212' },
  { id: 'alfa-romeo', name: 'ALFA ROMEO', accentColor: '#991B1B' },
  { id: 'lancia', name: 'LANCIA', accentColor: '#1E3A8A' },
  { id: 'fiat-professional', name: 'FIAT PROFESSIONAL', accentColor: '#0F172A' },
  { id: 'peugeot', name: 'PEUGEOT', accentColor: '#0F172A' },
  { id: 'mitsubishi', name: 'MITSUBISHI', accentColor: '#DC2626' },
  { id: 'leapmotor', name: 'LEAPMOTOR', accentColor: '#0369A1' },
  { id: 'dfsk', name: 'DFSK', accentColor: '#DC2626' },
  { id: 'faw', name: 'FAW', accentColor: '#1E293B' },
  { id: 'abarth', name: 'ABARTH', accentColor: '#DC2626' },
  { id: 'opel', name: 'OPEL', accentColor: '#A16207' },
  { id: 'citroen', name: 'CITROËN', accentColor: '#B91C1C' },
  { id: 'usato', name: 'USATO', accentColor: '#334155' },
];

export const INSURANCE_PACKAGES: InsurancePackage[] = [
  {
    id: 'plat',
    name: 'PLATINUM',
    provider: 'Stellantis F.S.',
    tier: 'platinum',
    swatchBg: '#0F172A',
    voucherReward: 150,
    coverages: [
      'SET 3 TOP',
      'FRANCHIGIA RIMBORSATA',
      'KASKO',
      'ESTENSIONE GARANZIA E MANUTENZIONE',
      'POLIZZA PNEUMATICI',
    ],
  },
  {
    id: 'gold',
    name: 'GOLD',
    provider: 'Stellantis F.S.',
    tier: 'gold',
    swatchBg: '#D97706',
    voucherReward: 100,
    coverages: [
      'SET 3 TOP',
      'FRANCHIGIA RIMBORSATA',
      'KASKO',
      'POLIZZA PNEUMATICI',
    ],
  },
  {
    id: 'silv',
    name: 'SILVER',
    provider: 'Stellantis F.S.',
    tier: 'silver',
    swatchBg: '#64748B',
    voucherReward: 50,
    coverages: [
      'SET 3 TOP',
      'FRANCHIGIA RIMBORSATA',
      'POLIZZA PNEUMATICI',
    ],
  },
  {
    id: 'bron',
    name: 'BRONZE',
    provider: 'Stellantis F.S.',
    tier: 'bronze',
    swatchBg: '#92400E',
    coverages: [
      'SET 1 PLUS',
      'FRANCHIGIA RIMBORSATA',
      'POLIZZA PNEUMATICI',
    ],
  },
  {
    id: 'plat-in',
    name: 'PLATINUM INSIDEA',
    provider: 'Deutsche Bank · Avvera · Insidea',
    tier: 'platinum',
    swatchBg: '#1E3A8A',
    voucherReward: 150,
    coverages: [
      'FURTO & INCENDIO INSIDEA CLASSIC',
      'COLLISIONE INSIDEA',
      'VALORE A NUOVO (DURATA F/I)',
      'CREDITO PROTETTO',
      'DRIVE ASSIST PNEUMATICI',
      'PACCHETTO MANUTENZIONE',
    ],
  },
  {
    id: 'gold-in',
    name: 'GOLD INSIDEA',
    provider: 'Deutsche Bank · Avvera · Insidea',
    tier: 'gold',
    swatchBg: '#B45309',
    voucherReward: 100,
    coverages: [
      'FURTO & INCENDIO INSIDEA CLASSIC',
      'COLLISIONE INSIDEA',
      'VALORE A NUOVO (DURATA F/I)',
      'CREDITO PROTETTO',
      'DRIVE ASSIST PNEUMATICI',
    ],
  },
  {
    id: 'silv-in',
    name: 'SILVER INSIDEA',
    provider: 'Deutsche Bank · Avvera · Insidea',
    tier: 'silver',
    swatchBg: '#475569',
    voucherReward: 50,
    coverages: [
      'FURTO & INCENDIO INSIDEA CLASSIC',
      'VALORE A NUOVO (DURATA F/I)',
      'CREDITO PROTETTO',
      'DRIVE ASSIST PNEUMATICI',
    ],
  },
  {
    id: 'bron-in',
    name: 'BRONZE INSIDEA',
    provider: 'Deutsche Bank · Avvera · Insidea',
    tier: 'bronze',
    swatchBg: '#78350F',
    coverages: [
      'FURTO & INCENDIO INSIDEA CLASSIC',
      'VALORE A NUOVO (DURATA F/I)',
      'DRIVE ASSIST PNEUMATICI',
    ],
  },
];
