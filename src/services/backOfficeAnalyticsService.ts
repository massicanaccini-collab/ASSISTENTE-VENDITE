import * as XLSX from 'xlsx';
import type {
  BackOfficeCampaignType,
  BackOfficeSaleCompany,
  BackOfficeSaleDoc,
  BackOfficeSalePaymentMethod,
  BackOfficeUsedType,
  BackOfficeVehicleAvailability,
} from '../types';
import {
  BO_CAMPAIGN_TYPE_LABELS,
  BO_SALE_COMPANY_META,
  BO_SALE_PAYMENT_LABELS,
  BO_USED_TYPE_META,
  BO_VEHICLE_AVAILABILITY_LABELS,
  BO_VEHICLE_AVAILABILITY_ORDER,
  isAutoImmatricolazione,
  isContractReversed,
  isCountedAsImmatricolata,
  isEligibleForCampaignsCollection,
  isEligibleForImmatricolatoStats,
  isFiPaymentMethod,
  isManualFiLiquidazione,
  isManualImmatricolazione,
  isStornoContract,
} from './backOfficeSalesService';

export interface BackOfficeAnalyticsFilters {
  year: string; // 'ALL' | 'YYYY'
  month: string; // 'ALL' | 'YYYY-MM'
  sede: string; // 'ALL' | string
}

export interface MonthlyAnalyticsPoint {
  month: string; // YYYY-MM
  label: string; // e.g. 'Dic 26'
  vendutoNetto: number;
  vendutoNuovo: number;
  vendutoKm0: number;
  vendutoUsato: number;
  immatricolatoTotale: number;
  immatricolatoNuovo: number;
  immatricolatoKm0Az: number;
  immatricolatoDemoAz: number;
  fatturatoNetto: number;
  deltaNetto: number;
}

export interface BrandAnalyticsRow {
  marca: string;
  vendutoNuovo: number;
  vendutoKm0: number;
  vendutoUsato: number;
  vendutoTotale: number;
  immatricolatoNuovo: number;
  immatricolatoKm0Az: number;
  immatricolatoDemoAz: number;
  immatricolatoTotale: number;
  daImmatricolare: number;
  fatturatoNetto: number;
  deltaNetto: number;
  mediaDelta: number;
  campagnePreviste: number;
}

export interface ModelAnalyticsRow {
  key: string;
  marca: string;
  modello: string;
  vendutoNetto: number;
  immatricolatoTotale: number;
  fatturatoNetto: number;
  deltaNetto: number;
}

export interface SellerAnalyticsRow {
  venditore: string;
  nuovo: number;
  km0: number;
  usatoSpa: number;
  usatoSrl: number;
  usatoTotale: number;
  totaleVenduto: number;
  fatturatoNetto: number;
  deltaNetto: number;
  mediaDelta: number;
  serviziCount: number;
  serviziTotale: number;
  serviziMargine: number;
  contrattiFi: number;
  penetrazioneFiPct: number;
  mediazioni: number;
}

export interface SedeAnalyticsRow {
  sede: string;
  vendutoNuovo: number;
  vendutoKm0: number;
  vendutoUsato: number;
  vendutoTotale: number;
  immatricolatoTotale: number;
  fatturatoNetto: number;
  deltaNetto: number;
  serviziMargine: number;
}

export interface AccessoryServiceAnalyticsRow {
  nome: string;
  vendutiCount: number;
  omaggioCount: number;
  totaleImporto: number;
  totaleMargine: number;
  penetrazionePct: number;
}

export interface CampaignTypeAnalyticsRow {
  tipologia: BackOfficeCampaignType;
  label: string;
  vociCount: number;
  previsto: number;
  incassato: number;
  residuo: number;
  incassatoPct: number;
}

export interface PaymentMixRow {
  method: BackOfficeSalePaymentMethod;
  label: string;
  count: number;
  sharePct: number;
  fatturato: number;
}

export interface UsedTypeMixRow {
  type: BackOfficeUsedType;
  label: string;
  count: number;
  fatturato: number;
}

export interface VehicleAvailabilityMixRow {
  availability: BackOfficeVehicleAvailability;
  label: string;
  count: number;
  sharePct: number;
  fatturato: number;
}

export interface BackOfficeAnalyticsSummary {
  // Venduto Netto (clienti — esclude auto-immatricolazioni KM0/Demo)
  vendutoNetto: number;
  storniCount: number;
  nuovoNetto: number;
  km0VenduteNetto: number;
  usatoNetto: number;
  usatoPalmucciSpaNetto: number;
  usatoPalmucciSrlNetto: number;
  fatturatoNetto: number;
  deltaNetto: number;
  mediaDelta: number;
  serviziTotale: number;
  serviziMargine: number;
  contrattiConServizi: number;
  penetrazioneServiziPct: number;
  contrattiFi: number;
  penetrazioneFiPct: number;
  mediazioniCount: number;
  permuteCount: number;
  rottamazioniCount: number;
  // Immatricolato Effettivo (esclude KM0 vendute e Usato; include Nuovo + Auto-imm. KM0/Demo)
  immatricolatoTotale: number;
  immatricolatoNuovoClienti: number;
  immatricolatoKm0Aziendali: number;
  immatricolatoDemoAziendali: number;
  nuovoDaImmatricolare: number;
  praticheConCcf: number;
  // Campagne, Premi & Ratei/Risconti (esclude Usato e KM0 vendute; include Nuovo + Auto-imm. KM0/Demo)
  campagnePreviste: number;
  campagneIncassate: number;
  campagneResiduo: number;
  campagneIncassatoPct: number;
  contrattiCampagneAperti: number;
  contrattiCampagneSaldati: number;
  // Breakdowns
  monthlySeries: MonthlyAnalyticsPoint[];
  byBrand: BrandAnalyticsRow[];
  byModel: ModelAnalyticsRow[];
  bySeller: SellerAnalyticsRow[];
  bySede: SedeAnalyticsRow[];
  byAccessoryService: AccessoryServiceAnalyticsRow[];
  byCampaignType: CampaignTypeAnalyticsRow[];
  paymentMix: PaymentMixRow[];
  usedTypeMix: UsedTypeMixRow[];
  newAvailabilityMix: VehicleAvailabilityMixRow[];
}

const IT_MONTHS_SHORT = [
  'Gen',
  'Feb',
  'Mar',
  'Apr',
  'Mag',
  'Giu',
  'Lug',
  'Ago',
  'Set',
  'Ott',
  'Nov',
  'Dic',
];

export function formatYearMonthShortIT(ym: string): string {
  if (!/^\d{4}-\d{2}$/.test(ym)) return ym;
  const [y, m] = ym.split('-');
  const idx = parseInt(m, 10) - 1;
  const label = IT_MONTHS_SHORT[idx] || m;
  return `${label} ${y.slice(2)}`;
}

function getRegistrationRefMonth(sale: BackOfficeSaleDoc): string {
  return (
    sale.dataCcf?.slice(0, 7) ||
    sale.dataImmatricolazione?.slice(0, 7) ||
    sale.meseCompetenza ||
    sale.dataContratto?.slice(0, 7) ||
    ''
  );
}

function matchesPeriod(refMonth: string, filters: BackOfficeAnalyticsFilters): boolean {
  if (filters.year !== 'ALL' && !refMonth.startsWith(filters.year)) return false;
  if (filters.month !== 'ALL' && refMonth !== filters.month) return false;
  return true;
}

function matchesSede(sale: BackOfficeSaleDoc, filters: BackOfficeAnalyticsFilters): boolean {
  if (filters.sede === 'ALL') return true;
  return (sale.sede || '').trim().toUpperCase() === filters.sede.trim().toUpperCase();
}

export function extractAnalyticsFilterOptions(sales: BackOfficeSaleDoc[]): {
  years: string[];
  months: string[];
  sedi: string[];
} {
  const yearsSet = new Set<string>();
  const monthsSet = new Set<string>();
  const sediSet = new Set<string>();

  for (const s of sales) {
    const saleMonth = s.meseCompetenza || s.dataContratto?.slice(0, 7) || '';
    const regMonth = getRegistrationRefMonth(s);
    if (saleMonth && /^\d{4}-\d{2}$/.test(saleMonth)) {
      monthsSet.add(saleMonth);
      yearsSet.add(saleMonth.slice(0, 4));
    }
    if (regMonth && /^\d{4}-\d{2}$/.test(regMonth)) {
      monthsSet.add(regMonth);
      yearsSet.add(regMonth.slice(0, 4));
    }
    if (s.sede?.trim()) {
      sediSet.add(s.sede.trim());
    }
  }

  return {
    years: Array.from(yearsSet).sort((a, b) => b.localeCompare(a)),
    months: Array.from(monthsSet).sort((a, b) => b.localeCompare(a)),
    sedi: Array.from(sediSet).sort((a, b) => a.localeCompare(b, 'it')),
  };
}

export function computeBackOfficeAnalytics(
  sales: BackOfficeSaleDoc[],
  filters: BackOfficeAnalyticsFilters
): BackOfficeAnalyticsSummary {
  let vendutoNetto = 0;
  let storniCount = 0;
  let nuovoNetto = 0;
  let km0VenduteNetto = 0;
  let usatoNetto = 0;
  let usatoPalmucciSpaNetto = 0;
  let usatoPalmucciSrlNetto = 0;
  let fatturatoNetto = 0;
  let deltaNetto = 0;
  let serviziTotale = 0;
  let serviziMargine = 0;
  let contrattiConServizi = 0;
  let contrattiFi = 0;
  let mediazioniCount = 0;
  let permuteCount = 0;
  let rottamazioniCount = 0;

  let immatricolatoTotale = 0;
  let immatricolatoNuovoClienti = 0;
  let immatricolatoKm0Aziendali = 0;
  let immatricolatoDemoAziendali = 0;
  let nuovoDaImmatricolare = 0;
  let praticheConCcf = 0;

  let campagnePreviste = 0;
  let campagneIncassate = 0;
  let campagneResiduo = 0;
  let contrattiCampagneAperti = 0;
  let contrattiCampagneSaldati = 0;

  const monthlyMap = new Map<string, MonthlyAnalyticsPoint>();
  const ensureMonth = (ym: string): MonthlyAnalyticsPoint => {
    const existing = monthlyMap.get(ym);
    if (existing) return existing;
    const created: MonthlyAnalyticsPoint = {
      month: ym,
      label: formatYearMonthShortIT(ym),
      vendutoNetto: 0,
      vendutoNuovo: 0,
      vendutoKm0: 0,
      vendutoUsato: 0,
      immatricolatoTotale: 0,
      immatricolatoNuovo: 0,
      immatricolatoKm0Az: 0,
      immatricolatoDemoAz: 0,
      fatturatoNetto: 0,
      deltaNetto: 0,
    };
    monthlyMap.set(ym, created);
    return created;
  };

  const brandMap = new Map<string, BrandAnalyticsRow>();
  const ensureBrand = (rawBrand: string): BrandAnalyticsRow => {
    const key = (rawBrand || 'ALTRO').trim().toUpperCase();
    const existing = brandMap.get(key);
    if (existing) return existing;
    const created: BrandAnalyticsRow = {
      marca: key,
      vendutoNuovo: 0,
      vendutoKm0: 0,
      vendutoUsato: 0,
      vendutoTotale: 0,
      immatricolatoNuovo: 0,
      immatricolatoKm0Az: 0,
      immatricolatoDemoAz: 0,
      immatricolatoTotale: 0,
      daImmatricolare: 0,
      fatturatoNetto: 0,
      deltaNetto: 0,
      mediaDelta: 0,
      campagnePreviste: 0,
    };
    brandMap.set(key, created);
    return created;
  };

  const modelMap = new Map<string, ModelAnalyticsRow>();
  const ensureModel = (marca: string, modello: string): ModelAnalyticsRow => {
    const m = (marca || 'ALTRO').trim().toUpperCase();
    const mod = (modello || 'N.D.').trim();
    const key = `${m}__${mod.toUpperCase()}`;
    const existing = modelMap.get(key);
    if (existing) return existing;
    const created: ModelAnalyticsRow = {
      key,
      marca: m,
      modello: mod,
      vendutoNetto: 0,
      immatricolatoTotale: 0,
      fatturatoNetto: 0,
      deltaNetto: 0,
    };
    modelMap.set(key, created);
    return created;
  };

  const sellerMap = new Map<string, SellerAnalyticsRow>();
  const ensureSeller = (rawName: string): SellerAnalyticsRow => {
    const name = (rawName || 'Non indicato').trim();
    const key = name.toUpperCase();
    const existing = sellerMap.get(key);
    if (existing) return existing;
    const created: SellerAnalyticsRow = {
      venditore: name,
      nuovo: 0,
      km0: 0,
      usatoSpa: 0,
      usatoSrl: 0,
      usatoTotale: 0,
      totaleVenduto: 0,
      fatturatoNetto: 0,
      deltaNetto: 0,
      mediaDelta: 0,
      serviziCount: 0,
      serviziTotale: 0,
      serviziMargine: 0,
      contrattiFi: 0,
      penetrazioneFiPct: 0,
      mediazioni: 0,
    };
    sellerMap.set(key, created);
    return created;
  };

  const sedeMap = new Map<string, SedeAnalyticsRow>();
  const ensureSede = (rawSede: string): SedeAnalyticsRow => {
    const name = (rawSede || 'Non indicata').trim();
    const key = name.toUpperCase();
    const existing = sedeMap.get(key);
    if (existing) return existing;
    const created: SedeAnalyticsRow = {
      sede: name,
      vendutoNuovo: 0,
      vendutoKm0: 0,
      vendutoUsato: 0,
      vendutoTotale: 0,
      immatricolatoTotale: 0,
      fatturatoNetto: 0,
      deltaNetto: 0,
      serviziMargine: 0,
    };
    sedeMap.set(key, created);
    return created;
  };

  const serviceMap = new Map<string, AccessoryServiceAnalyticsRow>();
  const ensureService = (rawName: string): AccessoryServiceAnalyticsRow => {
    const name = (rawName || 'Servizio Accessorio').trim();
    const key = name.toUpperCase();
    const existing = serviceMap.get(key);
    if (existing) return existing;
    const created: AccessoryServiceAnalyticsRow = {
      nome: name,
      vendutiCount: 0,
      omaggioCount: 0,
      totaleImporto: 0,
      totaleMargine: 0,
      penetrazionePct: 0,
    };
    serviceMap.set(key, created);
    return created;
  };

  const paymentOrder: BackOfficeSalePaymentMethod[] = [
    'FINANZIAMENTO',
    'CONTANTI',
    'LEASING',
    'NOLEGGIO',
  ];
  const paymentMap = new Map<BackOfficeSalePaymentMethod, PaymentMixRow>();
  for (const m of paymentOrder) {
    paymentMap.set(m, {
      method: m,
      label: BO_SALE_PAYMENT_LABELS[m],
      count: 0,
      sharePct: 0,
      fatturato: 0,
    });
  }

  const usedTypeOrder: BackOfficeUsedType[] = [
    'IMPERDIBILI',
    'STOCK_LOCATOR',
    'USATO_IN_PERMUTA',
  ];
  const usedTypeMap = new Map<BackOfficeUsedType, UsedTypeMixRow>();
  for (const ut of usedTypeOrder) {
    usedTypeMap.set(ut, {
      type: ut,
      label: BO_USED_TYPE_META[ut].label,
      count: 0,
      fatturato: 0,
    });
  }

  const newAvailabilityMap = new Map<BackOfficeVehicleAvailability, VehicleAvailabilityMixRow>();
  for (const av of BO_VEHICLE_AVAILABILITY_ORDER) {
    newAvailabilityMap.set(av, {
      availability: av,
      label: BO_VEHICLE_AVAILABILITY_LABELS[av],
      count: 0,
      sharePct: 0,
      fatturato: 0,
    });
  }

  const campaignTypeMap = new Map<BackOfficeCampaignType, CampaignTypeAnalyticsRow>();
  for (const tp of Object.keys(BO_CAMPAIGN_TYPE_LABELS) as BackOfficeCampaignType[]) {
    campaignTypeMap.set(tp, {
      tipologia: tp,
      label: BO_CAMPAIGN_TYPE_LABELS[tp],
      vociCount: 0,
      previsto: 0,
      incassato: 0,
      residuo: 0,
      incassatoPct: 0,
    });
  }

  // --------------------------------------------------------------------------
  // 1. PASSATA VENDUTO NETTO (contratti clienti — esclude auto-immatricolazioni)
  // --------------------------------------------------------------------------
  for (const s of sales) {
    if (
      isAutoImmatricolazione(s) ||
      isManualImmatricolazione(s) ||
      isManualFiLiquidazione(s)
    ) {
      continue;
    }
    if (!matchesSede(s, filters)) continue;

    const saleMonth = s.meseCompetenza || s.dataContratto?.slice(0, 7) || '';
    if (!matchesPeriod(saleMonth, filters)) continue;

    const storno = isStornoContract(s);
    const isLegacyCancelledWithoutStorno =
      !storno && s.statoPratica === 'ANNULLATA' && !s.stornoSaleId && !s.stornoNumeroContratto;
    if (isLegacyCancelledWithoutStorno) continue;

    const sign = storno ? -1 : 1;
    if (storno) storniCount += 1;

    const fatt = s.fatturato ?? s.prezzoVendita ?? 0;
    const delta = s.delta ?? 0;
    const srvTot = s.totaleServiziAccessori ?? 0;
    const srvMargine = s.totaleMargineServiziAccessori ?? 0;
    const srvList = Array.isArray(s.serviziAccessori) ? s.serviziAccessori : [];

    vendutoNetto += sign;
    fatturatoNetto += fatt;
    deltaNetto += delta;
    serviziTotale += srvTot;
    serviziMargine += srvMargine;
    if (srvList.length > 0) contrattiConServizi += sign;
    if (isFiPaymentMethod(s.modalitaPagamento)) contrattiFi += sign;
    if (s.hasMediazione) mediazioniCount += sign;
    if (s.hasPermuta) permuteCount += sign;
    if (s.hasRottamazione) rottamazioniCount += sign;

    if (s.canaleVendita === 'NUOVO') {
      nuovoNetto += sign;
      const availKey: BackOfficeVehicleAvailability =
        s.disponibilitaVeicolo && newAvailabilityMap.has(s.disponibilitaVeicolo)
          ? s.disponibilitaVeicolo
          : 'STOCK';
      const avRow = newAvailabilityMap.get(availKey)!;
      avRow.count += sign;
      avRow.fatturato += fatt;
    } else if (s.canaleVendita === 'KM0') km0VenduteNetto += sign;
    else if (s.canaleVendita === 'USATO') {
      usatoNetto += sign;
      if (s.usatoInCaricoA === 'PALMUCCI SRL') usatoPalmucciSrlNetto += sign;
      else usatoPalmucciSpaNetto += sign;

      if (s.tipoUsato && usedTypeMap.has(s.tipoUsato)) {
        const utRow = usedTypeMap.get(s.tipoUsato)!;
        utRow.count += sign;
        utRow.fatturato += fatt;
      }
    }

    // Payment mix
    const pRow = paymentMap.get(s.modalitaPagamento);
    if (pRow) {
      pRow.count += sign;
      pRow.fatturato += fatt;
    }

    // Monthly series (Venduto)
    if (saleMonth) {
      const mRow = ensureMonth(saleMonth);
      mRow.vendutoNetto += sign;
      if (s.canaleVendita === 'NUOVO') mRow.vendutoNuovo += sign;
      else if (s.canaleVendita === 'KM0') mRow.vendutoKm0 += sign;
      else if (s.canaleVendita === 'USATO') mRow.vendutoUsato += sign;
      mRow.fatturatoNetto += fatt;
      mRow.deltaNetto += delta;
    }

    // Brand
    const bRow = ensureBrand(s.marca);
    bRow.vendutoTotale += sign;
    if (s.canaleVendita === 'NUOVO') bRow.vendutoNuovo += sign;
    else if (s.canaleVendita === 'KM0') bRow.vendutoKm0 += sign;
    else if (s.canaleVendita === 'USATO') bRow.vendutoUsato += sign;
    bRow.fatturatoNetto += fatt;
    bRow.deltaNetto += delta;

    // Model
    const modRow = ensureModel(s.marca, s.modello);
    modRow.vendutoNetto += sign;
    modRow.fatturatoNetto += fatt;
    modRow.deltaNetto += delta;

    // Seller
    const selRow = ensureSeller(s.venditoreNome);
    selRow.totaleVenduto += sign;
    if (s.canaleVendita === 'NUOVO') selRow.nuovo += sign;
    else if (s.canaleVendita === 'KM0') selRow.km0 += sign;
    else if (s.canaleVendita === 'USATO') {
      selRow.usatoTotale += sign;
      if (s.usatoInCaricoA === 'PALMUCCI SRL') selRow.usatoSrl += sign;
      else selRow.usatoSpa += sign;
    }
    selRow.fatturatoNetto += fatt;
    selRow.deltaNetto += delta;
    selRow.serviziCount += sign * srvList.length;
    selRow.serviziTotale += srvTot;
    selRow.serviziMargine += srvMargine;
    if (isFiPaymentMethod(s.modalitaPagamento)) selRow.contrattiFi += sign;
    if (s.hasMediazione) selRow.mediazioni += sign;

    // Sede
    const sdRow = ensureSede(s.sede);
    sdRow.vendutoTotale += sign;
    if (s.canaleVendita === 'NUOVO') sdRow.vendutoNuovo += sign;
    else if (s.canaleVendita === 'KM0') sdRow.vendutoKm0 += sign;
    else if (s.canaleVendita === 'USATO') sdRow.vendutoUsato += sign;
    sdRow.fatturatoNetto += fatt;
    sdRow.deltaNetto += delta;
    sdRow.serviziMargine += srvMargine;

    // Accessory services breakdown
    for (const srv of srvList) {
      const svRow = ensureService(srv.nome);
      if (srv.modalita === 'OMAGGIO') svRow.omaggioCount += sign;
      else svRow.vendutiCount += sign;
      svRow.totaleImporto += srv.importo || 0;
      svRow.totaleMargine += srv.margineImporto || 0;
    }
  }

  // --------------------------------------------------------------------------
  // 2. PASSATA IMMATRICOLATO (esclude KM0 vendute e Usato; include Nuovo + KM0/Demo Az.)
  // --------------------------------------------------------------------------
  for (const s of sales) {
    if (!isEligibleForImmatricolatoStats(s)) continue;
    if (!matchesSede(s, filters)) continue;

    const regMonth = getRegistrationRefMonth(s);
    if (!matchesPeriod(regMonth, filters)) continue;

    const countedImm = isCountedAsImmatricolata(s);
    const isKm0Az = s.tipoMovimento === 'AUTO_IMMATRICOLAZIONE_KM0';
    const isDemoAz = s.tipoMovimento === 'AUTO_IMMATRICOLAZIONE_DEMO';
    const hasCcf = Boolean(s.numeroCcf?.trim() || s.dataCcf?.trim());

    if (hasCcf) praticheConCcf += 1;

    const bRow = ensureBrand(s.marca);
    const sdRow = ensureSede(s.sede);

    if (countedImm) {
      immatricolatoTotale += 1;
      bRow.immatricolatoTotale += 1;
      sdRow.immatricolatoTotale += 1;

      const modRow = ensureModel(s.marca, s.modello);
      modRow.immatricolatoTotale += 1;

      if (isKm0Az) {
        immatricolatoKm0Aziendali += 1;
        bRow.immatricolatoKm0Az += 1;
      } else if (isDemoAz) {
        immatricolatoDemoAziendali += 1;
        bRow.immatricolatoDemoAz += 1;
      } else {
        immatricolatoNuovoClienti += 1;
        bRow.immatricolatoNuovo += 1;
      }

      if (regMonth) {
        const mRow = ensureMonth(regMonth);
        mRow.immatricolatoTotale += 1;
        if (isKm0Az) mRow.immatricolatoKm0Az += 1;
        else if (isDemoAz) mRow.immatricolatoDemoAz += 1;
        else mRow.immatricolatoNuovo += 1;
      }
    } else {
      nuovoDaImmatricolare += 1;
      bRow.daImmatricolare += 1;
    }
  }

  // --------------------------------------------------------------------------
  // 3. PASSATA CAMPAGNE & PREMI (esclude Usato e KM0 vendute; include Nuovo + KM0/Demo Az.)
  // --------------------------------------------------------------------------
  for (const s of sales) {
    if (!isEligibleForCampaignsCollection(s)) continue;
    if (!matchesSede(s, filters)) continue;

    const refMonth = s.meseCompetenza || s.dataContratto?.slice(0, 7) || '';
    if (!matchesPeriod(refMonth, filters)) continue;

    const prev = s.totaleCampagneAtteso || 0;
    const inc = s.totaleCampagneIncassato || 0;
    const res = s.totaleRipianamentoResiduo || 0;

    campagnePreviste += prev;
    campagneIncassate += inc;
    campagneResiduo += res;

    if (res > 0) contrattiCampagneAperti += 1;
    else if (s.campagne.length > 0) contrattiCampagneSaldati += 1;

    if (prev !== 0) {
      const bRow = ensureBrand(s.marca);
      bRow.campagnePreviste += prev;
    }

    for (const c of s.campagne || []) {
      const cRow = campaignTypeMap.get(c.tipologia);
      if (cRow) {
        cRow.vociCount += 1;
        cRow.previsto += c.importoAtteso || 0;
        cRow.incassato += c.importoIncassato || 0;
        cRow.residuo += Math.max(0, (c.importoAtteso || 0) - (c.importoIncassato || 0));
      }
    }
  }

  // Finalize derived ratios & sorting
  const safeBaseVenduto = Math.max(0, vendutoNetto);

  const byBrand = Array.from(brandMap.values())
    .map((r) => ({
      ...r,
      mediaDelta: r.vendutoTotale > 0 ? r.deltaNetto / r.vendutoTotale : 0,
    }))
    .filter((r) => r.vendutoTotale !== 0 || r.immatricolatoTotale > 0 || r.daImmatricolare > 0)
    .sort((a, b) => b.vendutoTotale - a.vendutoTotale || b.immatricolatoTotale - a.immatricolatoTotale);

  const byModel = Array.from(modelMap.values())
    .filter((r) => r.vendutoNetto !== 0 || r.immatricolatoTotale > 0)
    .sort((a, b) => b.vendutoNetto - a.vendutoNetto || b.immatricolatoTotale - a.immatricolatoTotale)
    .slice(0, 20);

  const bySeller = Array.from(sellerMap.values())
    .map((r) => ({
      ...r,
      mediaDelta: r.totaleVenduto > 0 ? r.deltaNetto / r.totaleVenduto : 0,
      penetrazioneFiPct: r.totaleVenduto > 0 ? (r.contrattiFi / r.totaleVenduto) * 100 : 0,
    }))
    .filter((r) => r.totaleVenduto !== 0 || r.fatturatoNetto !== 0)
    .sort((a, b) => b.totaleVenduto - a.totaleVenduto || b.fatturatoNetto - a.fatturatoNetto);

  const bySede = Array.from(sedeMap.values())
    .filter((r) => r.vendutoTotale !== 0 || r.immatricolatoTotale > 0)
    .sort((a, b) => b.vendutoTotale - a.vendutoTotale || b.immatricolatoTotale - a.immatricolatoTotale);

  const byAccessoryService = Array.from(serviceMap.values())
    .map((r) => ({
      ...r,
      penetrazionePct:
        safeBaseVenduto > 0 ? ((r.vendutiCount + r.omaggioCount) / safeBaseVenduto) * 100 : 0,
    }))
    .filter((r) => r.vendutiCount !== 0 || r.omaggioCount !== 0 || r.totaleImporto !== 0)
    .sort((a, b) => b.totaleMargine - a.totaleMargine || b.vendutiCount - a.vendutiCount);

  const byCampaignType = Array.from(campaignTypeMap.values())
    .map((r) => ({
      ...r,
      incassatoPct: r.previsto > 0 ? (r.incassato / r.previsto) * 100 : 0,
    }))
    .filter((r) => r.vociCount > 0 || r.previsto > 0 || r.incassato > 0);

  const paymentMix = Array.from(paymentMap.values()).map((r) => ({
    ...r,
    sharePct: safeBaseVenduto > 0 ? (r.count / safeBaseVenduto) * 100 : 0,
  }));

  const usedTypeMix = Array.from(usedTypeMap.values());

  const safeBaseNuovo = Math.max(0, nuovoNetto);
  const newAvailabilityMix = Array.from(newAvailabilityMap.values()).map((r) => ({
    ...r,
    sharePct: safeBaseNuovo > 0 ? (r.count / safeBaseNuovo) * 100 : 0,
  }));

  const monthlySeries = Array.from(monthlyMap.values()).sort((a, b) =>
    a.month.localeCompare(b.month)
  );

  return {
    vendutoNetto,
    storniCount,
    nuovoNetto,
    km0VenduteNetto,
    usatoNetto,
    usatoPalmucciSpaNetto,
    usatoPalmucciSrlNetto,
    fatturatoNetto,
    deltaNetto,
    mediaDelta: safeBaseVenduto > 0 ? deltaNetto / safeBaseVenduto : 0,
    serviziTotale,
    serviziMargine,
    contrattiConServizi,
    penetrazioneServiziPct:
      safeBaseVenduto > 0 ? (contrattiConServizi / safeBaseVenduto) * 100 : 0,
    contrattiFi,
    penetrazioneFiPct: safeBaseVenduto > 0 ? (contrattiFi / safeBaseVenduto) * 100 : 0,
    mediazioniCount,
    permuteCount,
    rottamazioniCount,
    immatricolatoTotale,
    immatricolatoNuovoClienti,
    immatricolatoKm0Aziendali,
    immatricolatoDemoAziendali,
    nuovoDaImmatricolare,
    praticheConCcf,
    campagnePreviste,
    campagneIncassate,
    campagneResiduo,
    campagneIncassatoPct:
      campagnePreviste > 0 ? (campagneIncassate / campagnePreviste) * 100 : 0,
    contrattiCampagneAperti,
    contrattiCampagneSaldati,
    monthlySeries,
    byBrand,
    byModel,
    bySeller,
    bySede,
    byAccessoryService,
    byCampaignType,
    paymentMix,
    usedTypeMix,
    newAvailabilityMix,
  };
}

export function exportBackOfficeAnalyticsToExcel(
  company: BackOfficeSaleCompany,
  analytics: BackOfficeAnalyticsSummary,
  filterLabel: string
): void {
  const meta = BO_SALE_COMPANY_META[company];
  const wb = XLSX.utils.book_new();

  // Sheet 1: Sintesi KPI
  const kpiSheet = XLSX.utils.json_to_sheet([
    { Indicatore: 'Società', Valore: meta.societa, Dettaglio: filterLabel },
    { Indicatore: 'Venduto Netto Totale', Valore: analytics.vendutoNetto, Dettaglio: `Storni: ${analytics.storniCount}` },
    {
      Indicatore: 'Venduto Nuovo',
      Valore: analytics.nuovoNetto,
      Dettaglio: analytics.newAvailabilityMix.map((a) => `${a.label}: ${a.count}`).join(' · '),
    },
    ...analytics.newAvailabilityMix.map((a) => ({
      Indicatore: `  - Nuovo: ${a.label}`,
      Valore: a.count,
      Dettaglio: `${a.sharePct.toFixed(1)}% su Nuovo · Fatturato € ${a.fatturato.toFixed(2)}`,
    })),
    { Indicatore: 'Venduto Km Zero (escluse da immatricolato)', Valore: analytics.km0VenduteNetto, Dettaglio: '' },
    {
      Indicatore: 'Venduto Usato Totale (escluso da immatricolato)',
      Valore: analytics.usatoNetto,
      Dettaglio:
        company === 'NUOVA 4M SRL'
          ? ''
          : `SPA: ${analytics.usatoPalmucciSpaNetto} · SRL: ${analytics.usatoPalmucciSrlNetto}`,
    },
    { Indicatore: 'Immatricolato Effettivo Totale', Valore: analytics.immatricolatoTotale, Dettaglio: `Nuovo Clienti: ${analytics.immatricolatoNuovoClienti} · KM0 Az.: ${analytics.immatricolatoKm0Aziendali} · Demo Az.: ${analytics.immatricolatoDemoAziendali}` },
    { Indicatore: 'Nuovo in Portafoglio da Immatricolare', Valore: analytics.nuovoDaImmatricolare, Dettaglio: `Pratiche con CCF: ${analytics.praticheConCcf}` },
    { Indicatore: 'Fatturato Netto (€)', Valore: Number(analytics.fatturatoNetto.toFixed(2)), Dettaglio: '' },
    { Indicatore: 'Delta / Margine Netto (€)', Valore: Number(analytics.deltaNetto.toFixed(2)), Dettaglio: `Media/auto: € ${analytics.mediaDelta.toFixed(2)}` },
    { Indicatore: 'Servizi Accessori Fatturato (€)', Valore: Number(analytics.serviziTotale.toFixed(2)), Dettaglio: `Margine Netto: € ${analytics.serviziMargine.toFixed(2)}` },
    { Indicatore: 'Penetrazione F&I (%)', Valore: Number(analytics.penetrazioneFiPct.toFixed(1)), Dettaglio: `${analytics.contrattiFi} pratiche` },
    { Indicatore: 'Campagne Previste (€)', Valore: Number(analytics.campagnePreviste.toFixed(2)), Dettaglio: `Incassate: € ${analytics.campagneIncassate.toFixed(2)} (${analytics.campagneIncassatoPct.toFixed(1)}%)` },
    { Indicatore: 'Campagne Da Incassare / Ratei (€)', Valore: Number(analytics.campagneResiduo.toFixed(2)), Dettaglio: `Aperti: ${analytics.contrattiCampagneAperti} · Saldati: ${analytics.contrattiCampagneSaldati}` },
  ]);
  XLSX.utils.book_append_sheet(wb, kpiSheet, 'Sintesi KPI');

  // Sheet 1-bis: Disponibilità Nuovo
  const availabilitySheet = XLSX.utils.json_to_sheet([
    ...analytics.newAvailabilityMix.map((a) => ({
      'Disponibilità Vettura': a.label,
      'Contratti Netti': a.count,
      'Quota su Nuovo (%)': Number(a.sharePct.toFixed(1)),
      'Fatturato Netto (€)': Number(a.fatturato.toFixed(2)),
    })),
    {
      'Disponibilità Vettura': 'TOTALE NUOVO',
      'Contratti Netti': analytics.nuovoNetto,
      'Quota su Nuovo (%)': analytics.nuovoNetto > 0 ? 100 : 0,
      'Fatturato Netto (€)': Number(
        analytics.newAvailabilityMix.reduce((acc, a) => acc + a.fatturato, 0).toFixed(2)
      ),
    },
  ]);
  XLSX.utils.book_append_sheet(wb, availabilitySheet, 'Disponibilita Nuovo');

  // Sheet 2: Per Brand
  const brandSheet = XLSX.utils.json_to_sheet(
    analytics.byBrand.map((b) => ({
      Brand: b.marca,
      'Venduto Nuovo': b.vendutoNuovo,
      'Venduto KM0': b.vendutoKm0,
      'Venduto Usato': b.vendutoUsato,
      'Venduto Totale': b.vendutoTotale,
      'Imm. Nuovo Clienti': b.immatricolatoNuovo,
      'Imm. KM0 Aziendali': b.immatricolatoKm0Az,
      'Imm. Demo Aziendali': b.immatricolatoDemoAz,
      'Immatricolato Totale': b.immatricolatoTotale,
      'Nuovo Da Immatricolare': b.daImmatricolare,
      'Fatturato Netto (€)': Number(b.fatturatoNetto.toFixed(2)),
      'Delta Netto (€)': Number(b.deltaNetto.toFixed(2)),
      'Media Delta (€)': Number(b.mediaDelta.toFixed(2)),
      'Campagne Previste (€)': Number(b.campagnePreviste.toFixed(2)),
    }))
  );
  XLSX.utils.book_append_sheet(wb, brandSheet, 'Per Brand');

  // Sheet 3: Per Venditore
  const sellerSheet = XLSX.utils.json_to_sheet(
    analytics.bySeller.map((v) => ({
      Venditore: v.venditore,
      Nuovo: v.nuovo,
      'Km Zero': v.km0,
      ...(company === 'NUOVA 4M SRL'
        ? { Usato: v.usatoTotale }
        : {
            'Usato Palmucci SPA': v.usatoSpa,
            'Usato Palmucci SRL': v.usatoSrl,
          }),
      'Totale Venduto': v.totaleVenduto,
      'Fatturato Netto (€)': Number(v.fatturatoNetto.toFixed(2)),
      'Delta Netto (€)': Number(v.deltaNetto.toFixed(2)),
      'Media Delta (€)': Number(v.mediaDelta.toFixed(2)),
      'N° Servizi Accessori': v.serviziCount,
      'Fatturato Servizi (€)': Number(v.serviziTotale.toFixed(2)),
      'Margine Servizi (€)': Number(v.serviziMargine.toFixed(2)),
      'Pratiche F&I': v.contrattiFi,
      'Penetrazione F&I (%)': Number(v.penetrazioneFiPct.toFixed(1)),
      Mediazioni: v.mediazioni,
    }))
  );
  XLSX.utils.book_append_sheet(wb, sellerSheet, 'Per Venditore');

  // Sheet 4: Andamento Mensile
  const monthlySheet = XLSX.utils.json_to_sheet(
    analytics.monthlySeries.map((m) => ({
      Mese: m.month,
      'Venduto Netto': m.vendutoNetto,
      'Venduto Nuovo': m.vendutoNuovo,
      'Venduto KM0': m.vendutoKm0,
      'Venduto Usato': m.vendutoUsato,
      'Immatricolato Totale': m.immatricolatoTotale,
      'Imm. Nuovo Clienti': m.immatricolatoNuovo,
      'Imm. KM0 Aziendali': m.immatricolatoKm0Az,
      'Imm. Demo Aziendali': m.immatricolatoDemoAz,
      'Fatturato Netto (€)': Number(m.fatturatoNetto.toFixed(2)),
      'Delta Netto (€)': Number(m.deltaNetto.toFixed(2)),
    }))
  );
  XLSX.utils.book_append_sheet(wb, monthlySheet, 'Andamento Mensile');

  // Sheet 5: Servizi Accessori & Campagne
  const servicesAndCampaignsRows: Array<Record<string, string | number>> = [
    ...analytics.byAccessoryService.map((sv) => ({
      Area: 'Servizio Accessorio',
      Voce: sv.nome,
      'Q.tà / Voci': sv.vendutiCount + sv.omaggioCount,
      'Dettaglio Q.tà': `Venduti: ${sv.vendutiCount} · Omaggio: ${sv.omaggioCount}`,
      'Importo / Previsto (€)': Number(sv.totaleImporto.toFixed(2)),
      'Margine / Incassato (€)': Number(sv.totaleMargine.toFixed(2)),
      'Residuo / Penetr. %': `${sv.penetrazionePct.toFixed(1)}%`,
    })),
    ...analytics.byCampaignType.map((c) => ({
      Area: 'Campagne & Premi',
      Voce: c.label,
      'Q.tà / Voci': c.vociCount,
      'Dettaglio Q.tà': `${c.incassatoPct.toFixed(1)}% incassato`,
      'Importo / Previsto (€)': Number(c.previsto.toFixed(2)),
      'Margine / Incassato (€)': Number(c.incassato.toFixed(2)),
      'Residuo / Penetr. %': Number(c.residuo.toFixed(2)),
    })),
  ];
  const srvCampSheet = XLSX.utils.json_to_sheet(
    servicesAndCampaignsRows.length > 0
      ? servicesAndCampaignsRows
      : [{ Area: 'Nessun dato', Voce: '-', 'Q.tà / Voci': 0, 'Dettaglio Q.tà': '', 'Importo / Previsto (€)': 0, 'Margine / Incassato (€)': 0, 'Residuo / Penetr. %': 0 }]
  );
  XLSX.utils.book_append_sheet(wb, srvCampSheet, 'Servizi e Campagne');

  const today = new Date().toISOString().slice(0, 10);
  const slug = company === 'PALMUCCI SPA' ? 'Palmucci_SpA' : 'Nuova_4M_Srl';
  XLSX.writeFile(wb, `Report_Statistiche_BackOffice_${slug}_${today}.xlsx`);
}
