import { DEALERSHIP_ID, DEFAULT_SETTINGS, FORMULA_ORDER, USED_BRAND_IDS } from '../constants/packages';
import fiatSeedData from '../data/fiatNovember2026.json';
import usedSeedData from '../data/usedNovember2026.json';
import type {
  BrandDoc,
  DealershipSettingsDoc,
  FinancingTableDoc,
  FormulaCode,
  RowCounts,
  TableRowMap,
  UsedMacroFormula,
} from '../types';

const STORAGE_KEY = 'gruppo_palmucci_fi_local_v1';

export interface LocalPortalStore {
  brands: Record<string, BrandDoc>;
  deletedBrandIds: string[];
  tables: Record<string, Partial<Record<FormulaCode, FinancingTableDoc>>>;
  settings: DealershipSettingsDoc | null;
}

const EMPTY_STORE: LocalPortalStore = {
  brands: {},
  deletedBrandIds: [],
  tables: {},
  settings: null,
};

export function getBuiltinFiatBundle(): {
  brand: BrandDoc;
  tables: Record<FormulaCode, FinancingTableDoc>;
} {
  const seed = fiatSeedData as Record<FormulaCode, { headers: string[]; rows: TableRowMap[] }>;
  const rowCounts: RowCounts = {
    L: seed.L.rows.length,
    V: seed.V.rows.length,
    D: seed.D.rows.length,
    E: seed.E.rows.length,
  };

  const brand: BrandDoc = {
    id: 'fiat',
    name: 'FIAT',
    accentColor: '#B00014',
    periodLabel: 'Novembre 2026',
    dealershipId: DEALERSHIP_ID,
    sortOrder: 0,
    active: true,
    rowCounts,
    updatedBy: 'builtin',
  };

  const tables = {} as Record<FormulaCode, FinancingTableDoc>;
  for (const formula of FORMULA_ORDER) {
    tables[formula] = {
      brandId: 'fiat',
      formula,
      dealershipId: DEALERSHIP_ID,
      periodLabel: 'Novembre 2026',
      headers: seed[formula].headers,
      rows: seed[formula].rows,
      rowCount: seed[formula].rows.length,
      sourceFileName: '11_TABELLE_FIAT_NOVEMBRE_2026.html',
      updatedBy: 'builtin',
    };
  }

  return { brand, tables };
}

export function getBuiltinUsedBundle(): {
  standard: { brand: BrandDoc; tables: Record<FormulaCode, FinancingTableDoc> };
  promo: { brand: BrandDoc; tables: Record<FormulaCode, FinancingTableDoc> };
} {
  const seed = usedSeedData as Record<
    UsedMacroFormula,
    Record<FormulaCode, { headers: string[]; rows: TableRowMap[] }>
  >;

  const buildOne = (
    macro: UsedMacroFormula,
    id: string,
    name: string,
    accentColor: string,
    sortOrder: number
  ) => {
    const formulaSeed = seed[macro];
    const rowCounts: RowCounts = {
      L: formulaSeed.L.rows.length,
      V: formulaSeed.V.rows.length,
      D: formulaSeed.D.rows.length,
      E: formulaSeed.E.rows.length,
    };

    const brand: BrandDoc = {
      id,
      name,
      accentColor,
      periodLabel: 'Novembre 2026',
      dealershipId: DEALERSHIP_ID,
      sortOrder,
      active: true,
      rowCounts,
      updatedBy: 'builtin',
    };

    const tables = {} as Record<FormulaCode, FinancingTableDoc>;
    for (const formula of FORMULA_ORDER) {
      tables[formula] = {
        brandId: id,
        formula,
        dealershipId: DEALERSHIP_ID,
        periodLabel: 'Novembre 2026',
        headers: formulaSeed[formula].headers,
        rows: formulaSeed[formula].rows,
        rowCount: formulaSeed[formula].rows.length,
        sourceFileName: 'ASSISTENTE_VENDITE_USATO_NOVEMBRE_2026.html',
        updatedBy: 'builtin',
      };
    }

    return { brand, tables };
  };

  return {
    standard: buildOne(
      'STANDARD',
      USED_BRAND_IDS.STANDARD,
      'USATO · FORMULA STANDARD',
      '#0B1F42',
      901
    ),
    promo: buildOne(
      'PROMO',
      USED_BRAND_IDS.PROMO,
      'USATO · FORMULA PROMO PALMUCCI',
      '#B00014',
      902
    ),
  };
}

export function loadLocalStore(): LocalPortalStore {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...EMPTY_STORE, brands: {}, deletedBrandIds: [], tables: {} };
    const parsed = JSON.parse(raw) as Partial<LocalPortalStore>;
    return {
      brands: parsed.brands ?? {},
      deletedBrandIds: Array.isArray(parsed.deletedBrandIds) ? parsed.deletedBrandIds : [],
      tables: parsed.tables ?? {},
      settings: parsed.settings ?? null,
    };
  } catch {
    return { ...EMPTY_STORE, brands: {}, deletedBrandIds: [], tables: {} };
  }
}

export function persistLocalStore(store: LocalPortalStore): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearLocalStore(): LocalPortalStore {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
  return { ...EMPTY_STORE, brands: {}, deletedBrandIds: [], tables: {} };
}

export function hasLocalChanges(store: LocalPortalStore): boolean {
  return (
    Object.keys(store.brands).length > 0 ||
    Object.keys(store.tables).length > 0 ||
    store.deletedBrandIds.length > 0 ||
    store.settings !== null
  );
}

export function mergeBrands(cloudBrands: BrandDoc[], local: LocalPortalStore): BrandDoc[] {
  const map = new Map<string, BrandDoc>();
  const deletedSet = new Set(local.deletedBrandIds);

  if (cloudBrands.length > 0) {
    cloudBrands.forEach((b) => {
      if (!deletedSet.has(b.id)) {
        map.set(b.id, b);
      }
    });
  } else if (!deletedSet.has('fiat')) {
    map.set('fiat', getBuiltinFiatBundle().brand);
  }

  Object.values(local.brands).forEach((b) => {
    if (!deletedSet.has(b.id)) {
      map.set(b.id, b);
    }
  });

  return Array.from(map.values()).sort(
    (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999) || a.name.localeCompare(b.name)
  );
}

export function mergeBrandTables(
  brandId: string,
  cloudTables: Partial<Record<FormulaCode, FinancingTableDoc>>,
  local: LocalPortalStore,
  cloudHasBrands: boolean
): Partial<Record<FormulaCode, FinancingTableDoc>> {
  const base: Partial<Record<FormulaCode, FinancingTableDoc>> = {};

  if (!cloudHasBrands && brandId === 'fiat') {
    Object.assign(base, getBuiltinFiatBundle().tables);
  }

  Object.assign(base, cloudTables);

  const localBrandTables = local.tables[brandId];
  if (localBrandTables) {
    Object.assign(base, localBrandTables);
  }

  return base;
}

export function mergeSettings(
  cloudSettings: DealershipSettingsDoc,
  local: LocalPortalStore
): DealershipSettingsDoc {
  return local.settings ?? cloudSettings ?? DEFAULT_SETTINGS;
}
