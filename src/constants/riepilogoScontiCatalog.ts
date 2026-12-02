import type {
  RiepilogoCashPackageConfig,
  RiepilogoScontiCatalogDoc,
  RiepilogoScontiCompany,
  RiepilogoServiceGroupConfig,
} from '../types';

export const DEFAULT_RIEPILOGO_SCONTI_CATALOG: RiepilogoScontiCatalogDoc = {
  finanziariePalmucciSpa: [
    'STELLANTIS F.S.',
    'DEUTSCHE BANK',
    'AVVERA',
    'FINDOMESTIC',
    'AGOS',
    'SANTANDER C.B.',
    'COMPASS',
    'CA AUTO BANK',
  ],
  finanziarieNuova4m: [
    'CA AUTO BANK',
    'SANTANDER C.B.',
    'DEUTSCHE BANK',
    'AVVERA',
    'FINDOMESTIC',
    'AGOS',
    'COMPASS',
    'STELLANTIS F.S.',
  ],
  finanziariePalmucciSrl: [
    'STELLANTIS F.S.',
    'DEUTSCHE BANK',
    'AVVERA',
    'FINDOMESTIC',
    'AGOS',
    'SANTANDER C.B.',
    'COMPASS',
    'CA AUTO BANK',
  ],
  serviceGroups: [
    {
      id: 'STELLANTIS',
      label: 'SERVIZI STELLANTIS F.S.',
      services: [
        'SET 1 TOP',
        'SET 2 TOP',
        'SET 3 TOP',
        'SET 1 PLUS',
        'SET 2 PLUS',
        'SET 3 PLUS',
        'FURTO & INCENDIO TOP',
        'FURTO & INCENDIO PLUS',
        'FURTO & INCENDIO EASY',
        'GAP (Ass. perdita valore veicolo)',
        'CPI',
        'KASKO',
        'COLLISIONE',
        'FRANCHIGIA RIMBORSATA',
        'PROTEZIONE GRANDINE',
        'PROTEZIONE PNEUMATICI',
        'MARCHIATURA',
        'SEMPRE NUOVA',
        'RCA',
      ],
    },
    {
      id: 'INSIDEA',
      label: 'SERVIZI INSIDEA',
      services: [
        'FURTO & INCENDIO PREMIUM',
        'FURTO & INCENDIO CLASSIC',
        'FURTO & INCENDIO EASY',
        'KASKO',
        'COLLISIONE',
        'DRIVE ASSIST',
        'VALORE A NUOVO = MESI F&I',
      ],
    },
    {
      id: 'AVVERA',
      label: 'SERVIZI AVVERA',
      services: [
        'FURTO & INCENDIO ZURICH',
        'CREDITO PROTETTO LIGHT',
        'CREDITO PROTETTO PLUS',
      ],
    },
    {
      id: 'DEUTSCHE_BANK',
      label: 'SERVIZI DEUTSCHE BANK',
      services: [
        'FURTO & INCENDIO NET INSURANCE',
        'FURTO & INCENDIO UNIPOL TOP',
        'KASKO NET INSURANCE',
        'COLLISIONE NET INSURANCE',
        'KASKO UNIPOL',
        'CREDITO PROTETTO',
      ],
    },
    {
      id: 'AGOS',
      label: 'SERVIZI AGOS',
      services: ['FURTO & INCENDIO AGOS', 'CREDITO PROTETTO AGOS'],
    },
    {
      id: 'FINDOMESTIC',
      label: 'SERVIZI FINDOMESTIC',
      services: ['FURTO & INCENDIO FINDOMESTIC', 'CREDITO PROTETTO FINDOMESTIC'],
    },
    {
      id: 'SANTANDER',
      label: 'SERVIZI SANTANDER',
      services: ['FURTO & INCENDIO SANTANDER', 'CREDITO PROTETTO SANTANDER'],
    },
    {
      id: 'CA_AUTO_BANK',
      label: 'SERVIZI CA AUTO BANK',
      services: [
        'FURTO & INCENDIO CA AUTO BANK',
        'KASKO CA AUTO BANK',
        'CREDITO PROTETTO CA AUTO BANK',
      ],
    },
  ],
  cashPackages: [
    { id: 'FLEXY', label: 'FLEXY (Abbonamento Trimestrale)' },
    { id: 'ONESHOT', label: 'ONE SHOT (Versamento Unico)' },
    { id: 'SHIELDPACK', label: 'SHIELD PACK' },
    { id: 'INSIDEALUXURY', label: 'INSIDEA LUXURY' },
  ],
};

export function getCompanyFinanziarie(
  catalog: RiepilogoScontiCatalogDoc,
  societa: RiepilogoScontiCompany
): string[] {
  if (societa === 'Nuova 4M S.r.l.') return catalog.finanziarieNuova4m;
  if (societa === 'Palmucci S.r.l.') return catalog.finanziariePalmucciSrl;
  return catalog.finanziariePalmucciSpa;
}

export function slugifyCatalogId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return cleaned || `${fallbackPrefix}_${Date.now().toString(36).toUpperCase()}`;
}

function cleanStringList(raw: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    const str = String(entry ?? '').trim().slice(0, maxLen);
    if (!str) continue;
    const key = str.toUpperCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(str);
    if (out.length >= maxItems) break;
  }
  return out;
}

export function sanitizeRiepilogoScontiCatalog(
  input: Partial<RiepilogoScontiCatalogDoc> | null | undefined
): Omit<RiepilogoScontiCatalogDoc, 'updatedBy' | 'updatedAt'> {
  if (!input) {
    return {
      finanziariePalmucciSpa: [...DEFAULT_RIEPILOGO_SCONTI_CATALOG.finanziariePalmucciSpa],
      finanziarieNuova4m: [...DEFAULT_RIEPILOGO_SCONTI_CATALOG.finanziarieNuova4m],
      finanziariePalmucciSrl: [...DEFAULT_RIEPILOGO_SCONTI_CATALOG.finanziariePalmucciSrl],
      serviceGroups: DEFAULT_RIEPILOGO_SCONTI_CATALOG.serviceGroups.map((g) => ({
        ...g,
        services: [...g.services],
      })),
      cashPackages: DEFAULT_RIEPILOGO_SCONTI_CATALOG.cashPackages.map((p) => ({ ...p })),
    };
  }

  const finanziariePalmucciSpa = Array.isArray(input.finanziariePalmucciSpa)
    ? cleanStringList(input.finanziariePalmucciSpa, 30, 80)
    : [...DEFAULT_RIEPILOGO_SCONTI_CATALOG.finanziariePalmucciSpa];

  const finanziarieNuova4m = Array.isArray(input.finanziarieNuova4m)
    ? cleanStringList(input.finanziarieNuova4m, 30, 80)
    : [...DEFAULT_RIEPILOGO_SCONTI_CATALOG.finanziarieNuova4m];

  const finanziariePalmucciSrl = Array.isArray(input.finanziariePalmucciSrl)
    ? cleanStringList(input.finanziariePalmucciSrl, 30, 80)
    : [...DEFAULT_RIEPILOGO_SCONTI_CATALOG.finanziariePalmucciSrl];

  const rawGroups = Array.isArray(input.serviceGroups)
    ? input.serviceGroups
    : DEFAULT_RIEPILOGO_SCONTI_CATALOG.serviceGroups;

  const seenGroupIds = new Set<string>();
  const serviceGroups: RiepilogoServiceGroupConfig[] = [];
  for (const g of rawGroups) {
    if (!g || typeof g !== 'object') continue;
    const label = String((g as RiepilogoServiceGroupConfig).label ?? '').trim().slice(0, 80);
    if (!label) continue;
    const id = slugifyCatalogId(String((g as RiepilogoServiceGroupConfig).id ?? label), 'GRP');
    if (seenGroupIds.has(id)) continue;
    seenGroupIds.add(id);
    serviceGroups.push({
      id,
      label,
      services: cleanStringList((g as RiepilogoServiceGroupConfig).services, 40, 100),
    });
    if (serviceGroups.length >= 25) break;
  }

  const rawPackages = Array.isArray(input.cashPackages)
    ? input.cashPackages
    : DEFAULT_RIEPILOGO_SCONTI_CATALOG.cashPackages;

  const seenPkgIds = new Set<string>();
  const cashPackages: RiepilogoCashPackageConfig[] = [];
  for (const p of rawPackages) {
    if (!p || typeof p !== 'object') continue;
    const label = String((p as RiepilogoCashPackageConfig).label ?? '').trim().slice(0, 80);
    if (!label) continue;
    const id = slugifyCatalogId(String((p as RiepilogoCashPackageConfig).id ?? label), 'PKG');
    if (seenPkgIds.has(id)) continue;
    seenPkgIds.add(id);
    cashPackages.push({ id, label });
    if (cashPackages.length >= 30) break;
  }

  return {
    finanziariePalmucciSpa,
    finanziarieNuova4m,
    finanziariePalmucciSrl,
    serviceGroups,
    cashPackages,
  };
}

export const PALMUCCI_SPA_BRAND_OPTIONS = [
  'FIAT',
  'JEEP',
  'LANCIA',
  'ALFA ROMEO',
  'ABARTH',
  'FIAT PROFESSIONAL',
  'LEAPMOTOR',
  'PEUGEOT',
  'PEUGEOT PROFESSIONAL',
  'MITSUBISHI',
  'DFSK',
];

export const DEFAULT_PALMUCCI_SPA_MODELS_CATALOG: import('../types').PalmucciSpaModelsCatalogDoc = {
  models: [],
};

export function sanitizePalmucciSpaModelsList(
  raw: unknown
): import('../types').PalmucciSpaModelDiscountItem[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: import('../types').PalmucciSpaModelDiscountItem[] = [];

  for (let i = 0; i < raw.length; i += 1) {
    const entry = raw[i];
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Partial<import('../types').PalmucciSpaModelDiscountItem>;
    const marca = String(obj.marca ?? '').trim().toUpperCase().slice(0, 60);
    const modello = String(obj.modello ?? '').trim().toUpperCase().slice(0, 120);
    if (!modello) continue;
    const codiceSconto = String(obj.codiceSconto ?? '').trim().toUpperCase().slice(0, 60);
    const rawPerc = Number(obj.scontoPerc);
    const scontoPerc = Number.isFinite(rawPerc)
      ? Math.round(Math.max(0, Math.min(100, rawPerc)) * 100) / 100
      : 0;

    const dedupeKey = `${marca}||${modello}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const id = slugifyCatalogId(
      String(obj.id ?? `${marca || 'GEN'}_${modello}`),
      `MOD_${i + 1}`
    ).slice(0, 64);

    out.push({
      id,
      marca,
      modello,
      codiceSconto,
      scontoPerc,
    });
    if (out.length >= 500) break;
  }

  return out.sort((a, b) => {
    const brandCmp = a.marca.localeCompare(b.marca, 'it');
    if (brandCmp !== 0) return brandCmp;
    return a.modello.localeCompare(b.modello, 'it');
  });
}

