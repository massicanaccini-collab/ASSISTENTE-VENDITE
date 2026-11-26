import type { DealershipSettingsDoc, FormulaCode, InsurancePackage } from '../types';

export const DEALERSHIP_ID = 'gruppo-palmucci' as const;
export const BOOTSTRAPPED_ADMIN_EMAIL = 'massi.canaccini@gmail.com';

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
  dealershipName: 'Gruppo Palmucci Spa',
  stellantisUrl: 'https://it-dealer-finance.stellantis.com/',
  deutscheBankUrl: 'https://dbeasy.it',
  insideaUrl: 'https://preventivatore.insidea.it/login',
  insuranceDriveUrl:
    'https://drive.google.com/drive/folders/1Lk4F0paH0tgMyQi8nrxjA1oVP1rlp-lP?usp=drive_link',
};

export const BRAND_PRESETS: Array<{ id: string; name: string; accentColor: string }> = [
  { id: 'fiat', name: 'FIAT', accentColor: '#B00014' },
  { id: 'jeep', name: 'JEEP', accentColor: '#3F6212' },
  { id: 'alfa-romeo', name: 'ALFA ROMEO', accentColor: '#991B1B' },
  { id: 'lancia', name: 'LANCIA', accentColor: '#1E3A8A' },
  { id: 'abarth', name: 'ABARTH', accentColor: '#DC2626' },
  { id: 'opel', name: 'OPEL', accentColor: '#A16207' },
  { id: 'peugeot', name: 'PEUGEOT', accentColor: '#0F172A' },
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
    provider: 'Deutsche Bank · Insidea',
    tier: 'platinum',
    swatchBg: '#1E3A8A',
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
    provider: 'Deutsche Bank · Insidea',
    tier: 'gold',
    swatchBg: '#B45309',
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
    provider: 'Deutsche Bank · Insidea',
    tier: 'silver',
    swatchBg: '#475569',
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
    provider: 'Deutsche Bank · Insidea',
    tier: 'bronze',
    swatchBg: '#78350F',
    coverages: [
      'FURTO & INCENDIO INSIDEA CLASSIC',
      'VALORE A NUOVO (DURATA F/I)',
      'DRIVE ASSIST PNEUMATICI',
    ],
  },
];
