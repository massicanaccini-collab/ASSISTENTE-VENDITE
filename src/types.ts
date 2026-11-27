export type FormulaCode = 'L' | 'V' | 'D' | 'E';

export type UserRole = 'seller' | 'manager';

export interface RowCounts {
  L: number;
  V: number;
  D: number;
  E: number;
}

export interface BrandDoc {
  id: string;
  name: string;
  accentColor: string;
  periodLabel: string;
  dealershipId: 'gruppo-palmucci';
  sortOrder: number;
  active: boolean;
  rowCounts: RowCounts;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type TableRowMap = Record<string, string>;

export interface FinancingTableDoc {
  brandId: string;
  formula: FormulaCode;
  dealershipId: 'gruppo-palmucci';
  periodLabel: string;
  headers: string[];
  rows: TableRowMap[];
  rowCount: number;
  sourceFileName: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DealershipSettingsDoc {
  dealershipName: string;
  stellantisUrl: string;
  deutscheBankUrl: string;
  insideaUrl: string;
  avveraUrl?: string;
  insuranceDriveUrl: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface UserProfileDoc {
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  dealershipId: 'gruppo-palmucci';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ParsedSheetData {
  sheetName: string;
  headers: string[];
  rows: TableRowMap[];
  detectedFormula: FormulaCode | '';
}

export type DepartmentMode = 'new' | 'used';

export type UsedAgeTier = 'EVOLUTION' | 'SMART' | 'VINTAGE';

export type UsedMacroFormula = 'STANDARD' | 'PROMO';

export interface InsurancePackage {
  id: string;
  name: string;
  provider: 'Stellantis F.S.' | 'Deutsche Bank · Avvera · Insidea';
  tier: 'platinum' | 'gold' | 'silver' | 'bronze';
  swatchBg: string;
  voucherReward?: number;
  coverages: string[];
}

export interface UsedInsurancePackage {
  id: string;
  name: string;
  tier: 'platinum' | 'gold' | 'silver' | 'bronze' | 'basic';
  swatchBg: string;
  voucherReward?: number;
  stellantisCoverage: string;
  insideaCoverage: string;
  note?: string;
}
