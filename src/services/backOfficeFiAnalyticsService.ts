import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import type {
  BackOfficeFiHistoricalMonthEntry,
  BackOfficeFiHistoricalVendutoDoc,
  BackOfficeFiStruttura,
  BackOfficeInsideaOriginType,
  BackOfficeInsideaPolicyType,
  BackOfficeInsideaPracticeDoc,
  BackOfficeSaleChannel,
  BackOfficeSaleCompany,
  BackOfficeSaleDoc,
  FiVendutoSegmentKey,
} from '../types';
import {
  FI_MONTH_CODES,
  FI_MONTH_NAMES_IT,
  FI_MONTH_SHORT_IT,
  FI_VENDUTO_ALL_SEGMENTS,
  FI_VENDUTO_PRIMARY_SEGMENTS,
  classifyFiSaleSegment,
  getFiAllSegmentsForCompany,
  getFiPrimarySegmentsForCompany,
} from './backOfficeFiHistoricalService';
import {
  INSIDEA_ORIGIN_LABELS,
  INSIDEA_POLICY_TYPE_OPTIONS,
} from './backOfficeInsideaService';
import {
  BO_FI_STRUTTURA_LABELS,
  BO_SALE_CHANNEL_LABELS,
  BO_SALE_COMPANY_META,
  BO_SALE_PAYMENT_LABELS,
  computeFiMargineNettoPratica,
  computeFiScadenzaFinanziamento,
  isAutoImmatricolazione,
  isContractReversed,
  isFiFinancingRegistered,
  isFiPaymentMethod,
  isManualFiLiquidazione,
  isManualImmatricolazione,
  isStornoContract,
  resolveFiAssicurazioneKind,
} from './backOfficeSalesService';

export type FiReportPeriodMode = 'ALL' | 'YEAR' | 'MONTH' | 'RANGE';

export interface FiAnalyticsFilters {
  periodMode: FiReportPeriodMode;
  year: string; // 'ALL' | 'YYYY'
  month: string; // 'ALL' | 'YYYY-MM'
  dateFrom: string; // 'YYYY-MM-DD' | ''
  dateTo: string; // 'YYYY-MM-DD' | ''
  canale: 'ALL' | FiVendutoSegmentKey;
  finanziaria: string; // 'ALL' | name
  struttura: 'ALL' | Exclude<BackOfficeFiStruttura, ''>;
  venditore: string; // 'ALL' | name
  sede: string; // 'ALL' | name
  statoRegistrazioneVenduto: 'ALL' | 'REGISTRATO' | 'DA_REGISTRARE';
  soloConScostamento: boolean;
  search: string;
}

export function getFiSaleSegmentLabel(sale: BackOfficeSaleDoc): string {
  const seg = classifyFiSaleSegment(sale);
  return FI_VENDUTO_ALL_SEGMENTS.find((x) => x.key === seg)?.label || BO_SALE_CHANNEL_LABELS[sale.canaleVendita];
}

export function matchesFiCanaleFilter(
  sale: BackOfficeSaleDoc,
  canale: FiAnalyticsFilters['canale']
): boolean {
  if (canale === 'ALL') return true;
  return classifyFiSaleSegment(sale) === canale;
}

export const DEFAULT_FI_ANALYTICS_FILTERS: FiAnalyticsFilters = {
  periodMode: 'ALL',
  year: 'ALL',
  month: 'ALL',
  dateFrom: '',
  dateTo: '',
  canale: 'ALL',
  finanziaria: 'ALL',
  struttura: 'ALL',
  venditore: 'ALL',
  sede: 'ALL',
  statoRegistrazioneVenduto: 'ALL',
  soloConScostamento: false,
  search: '',
};

export interface FiAnalyticsFilterOptions {
  years: string[];
  months: string[];
  finanziarie: string[];
  venditori: string[];
  sedi: string[];
}

export interface FiVendutoReportRow {
  sale: BackOfficeSaleDoc;
  dataContratto: string;
  meseCompetenza: string;
  finanziaria: string;
  struttura: string;
  strutturaKey: string;
  tipoFinanziamento: string;
  prodottoTariffa: string;
  importoFinanziato: number;
  tasso: number;
  durataMesi: number;
  remunerazioneFinanziamento: number;
  remunerazioneServizi: number;
  scontoPush: number;
  margineNetto: number;
  serviziAttiviCount: number;
  serviziSummary: string;
  isRegistrato: boolean;
  isLiquidato: boolean;
  hasInsidea: boolean;
}

export interface FiFatturatoLiquidazioneRow {
  sale: BackOfficeSaleDoc;
  protocollo: string;
  numeroContrattoFinanziamento: string;
  dataLiquidazione: string;
  meseLiquidazione: string;
  finanziaria: string;
  struttura: string;
  strutturaKey: string;
  tipoFinanziamento: string;
  prodottoTariffa: string;
  importoAttesoVenduto: number;
  importoLiquidato: number;
  scostamentoImporto: number;
  remunerazioneFinanziamento: number;
  remunerazioneServizi: number;
  remunerazioneInsideaEsclusa: number;
  scontoPush: number;
  margineNettoFinanziamento: number;
  isManuale: boolean;
  scadenzaLabel: string;
  scadenzaPrimaIso: string;
  valoreFinaleLabel: string;
  valoreFinaleImporto: number;
  scadenzaSecondaIso: string;
}

export interface FiFatturatoInsideaRow {
  practice: BackOfficeInsideaPracticeDoc;
  protocollo: string;
  dataAttivazione: string;
  meseCompetenza: string;
  originLabel: string;
  polizzeSummary: string;
  polizzeCount: number;
  hasFlexyOmaggioNoComm: boolean;
  totaleFatturato: number;
  totaleProvvigioni: number;
}

export interface FiFinanziariaBreakdownRow {
  finanziaria: string;
  pratiche: number;
  registrate: number;
  volume: number;
  margineFinanziamento: number;
  margineServizi: number;
  scontoPush: number;
  margineNetto: number;
  margineMedio: number;
  quotaPratichePct: number;
  quotaVolumePct: number;
  tassoMedio: number;
}

export interface FiStrutturaBreakdownRow {
  strutturaKey: string;
  label: string;
  pratiche: number;
  volume: number;
  margineNetto: number;
  quotaPratichePct: number;
  durataMediaMesi: number;
}

export interface FiChannelBreakdownRow {
  canale: FiVendutoSegmentKey;
  label: string;
  totaleContrattiVenduto: number;
  praticheFi: number;
  penetrazionePct: number;
  volume: number;
  margineNetto: number;
}

export interface FiSellerStatRow {
  venditore: string;
  contrattiTotaliVenduto: number;
  praticheFi: number;
  penetrazionePct: number;
  volume: number;
  margineNetto: number;
  margineMedio: number;
  praticheConServizi: number;
  penetrazioneServiziPct: number;
  insideaFatturato: number;
  insideaProvvigioni: number;
}

export interface FiServicePenetrationRow {
  nome: string;
  pratiche: number;
  penetrazionePct: number;
  importoTotale: number;
  remunerazioneTotale: number;
}

export interface FiMonthlyVendutoPoint {
  month: string;
  label: string;
  contrattiTotaliVenduto: number;
  praticheFi: number;
  registrateFi: number;
  penetrazionePct: number;
  volumeFinanziato: number;
  margineNetto: number;
}

export interface FiMonthlyFatturatoPoint {
  month: string;
  label: string;
  praticheLiquidate: number;
  volumeLiquidato: number;
  margineFinanziamenti: number;
  praticheInsidea: number;
  fatturatoInsidea: number;
  provvigioniInsidea: number;
  totaleConsolidatoFi: number;
}

export interface FiInsideaPolicyBreakdownRow {
  tipo: BackOfficeInsideaPolicyType;
  label: string;
  righeCount: number;
  righeOmaggioSenzaProvv: number;
  fatturato: number;
  provvigioni: number;
}

export interface FiInsideaOriginBreakdownRow {
  origin: BackOfficeInsideaOriginType;
  label: string;
  pratiche: number;
  fatturato: number;
  provvigioni: number;
}

export interface FiScadenzaYearSummary {
  anno: string;
  pratiche: number;
  valoreFinaleTotale: number;
  fidelizzanteVgfCount: number;
  doppioPeriodoMaxirataCount: number;
  leasingRiscattoCount: number;
  lineareCount: number;
}

export interface FiVendutoAnalytics {
  rows: FiVendutoReportRow[];
  kpis: {
    contrattiTotaliVenduto: number;
    praticheFiTotali: number;
    praticheRegistrate: number;
    praticheDaRegistrare: number;
    praticheGiaLiquidate: number;
    penetrazioneFiPct: number;
    volumeFinanziatoTotale: number;
    ticketMedioFinanziato: number;
    remunerazioneFinanziamentoTot: number;
    remunerazioneServiziTot: number;
    scontoPushTot: number;
    margineNettoTotale: number;
    margineMedioPratica: number;
    tassoMedioPonderato: number;
    durataMediaMesi: number;
    praticheConServizi: number;
    penetrazioneServiziPct: number;
    campagnaCount: number;
    standardCount: number;
  };
  monthlySeries: FiMonthlyVendutoPoint[];
  byFinanziaria: FiFinanziariaBreakdownRow[];
  byStruttura: FiStrutturaBreakdownRow[];
  byCanale: FiChannelBreakdownRow[];
  byVenditore: FiSellerStatRow[];
  byServizio: FiServicePenetrationRow[];
}

export interface FiFatturatoAnalytics {
  liquidazioniRows: FiFatturatoLiquidazioneRow[];
  insideaRows: FiFatturatoInsideaRow[];
  backlogDaLiquidareCount: number;
  backlogVolumeAtteso: number;
  kpis: {
    praticheLiquidate: number;
    praticheManualiCount: number;
    volumeAttesoTotale: number;
    volumeLiquidatoTotale: number;
    scostamentoTotale: number;
    praticheConScostamento: number;
    ticketMedioLiquidato: number;
    remunerazioneFinanziamentoTot: number;
    remunerazioneServiziFinanziariaTot: number;
    scontoPushTot: number;
    margineNettoFinanziamentiTot: number;
    margineMedioLiquidata: number;
    praticheInsideaCount: number;
    fatturatoInsideaTot: number;
    provvigioniInsideaTot: number;
    righeFlexyOmaggioNoCommCount: number;
    fatturatoFlexyOmaggioNoComm: number;
    totaleConsolidatoFi: number;
  };
  monthlySeries: FiMonthlyFatturatoPoint[];
  byFinanziaria: FiFinanziariaBreakdownRow[];
  byStruttura: FiStrutturaBreakdownRow[];
  byVenditore: FiSellerStatRow[];
  insideaByPolicyType: FiInsideaPolicyBreakdownRow[];
  insideaByOrigin: FiInsideaOriginBreakdownRow[];
  scadenzeByYear: FiScadenzaYearSummary[];
}

export interface FiFullAnalyticsResult {
  venduto: FiVendutoAnalytics;
  fatturato: FiFatturatoAnalytics;
}

const MONTH_SHORT_IT = [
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

function roundCurrency(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 100) / 100;
}

function roundPct(num: number, den: number): number {
  if (!Number.isFinite(num) || !Number.isFinite(den) || den <= 0) return 0;
  return Math.round((num / den) * 1000) / 10;
}

export function formatFiMonthShortIT(ym: string): string {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || '—';
  const [year, mStr] = ym.split('-');
  const idx = Number.parseInt(mStr, 10) - 1;
  const label = MONTH_SHORT_IT[idx] || mStr;
  return `${label} ${year.slice(2)}`;
}

export function formatFiMonthLongIT(ym: string): string {
  if (!ym || !/^\d{4}-\d{2}$/.test(ym)) return ym || '—';
  const [year, mStr] = ym.split('-');
  const idx = Number.parseInt(mStr, 10) - 1;
  const label = MONTH_SHORT_IT[idx] || mStr;
  return `${label} ${year}`;
}

export function formatFiDateIT(iso: string | undefined | null): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

function matchesPeriod(
  isoDate: string,
  monthKey: string,
  filters: FiAnalyticsFilters
): boolean {
  if (filters.periodMode === 'ALL') return true;
  if (filters.periodMode === 'YEAR') {
    if (filters.year === 'ALL') return true;
    const y = (isoDate || monthKey || '').slice(0, 4);
    return y === filters.year;
  }
  if (filters.periodMode === 'MONTH') {
    if (filters.month === 'ALL') return true;
    const ym = monthKey || (isoDate ? isoDate.slice(0, 7) : '');
    return ym === filters.month;
  }
  if (filters.periodMode === 'RANGE') {
    if (!isoDate) return false;
    if (filters.dateFrom && isoDate < filters.dateFrom) return false;
    if (filters.dateTo && isoDate > filters.dateTo) return false;
    return true;
  }
  return true;
}

function normalizeLabel(raw: string | undefined | null, fallback: string): string {
  const s = (raw || '').trim();
  return s || fallback;
}

function getSaleFinanziariaLabel(s: BackOfficeSaleDoc): string {
  return normalizeLabel(s.fiFinanziaria || s.finanziaria, 'Non indicata');
}

function getSaleStrutturaKey(s: BackOfficeSaleDoc): string {
  if (s.fiStruttura) return s.fiStruttura;
  if (s.modalitaPagamento === 'LEASING') return 'LEASING';
  if (s.modalitaPagamento === 'NOLEGGIO') return 'NOLEGGIO';
  return 'NON_DEFINITA';
}

function getSaleStrutturaLabel(key: string): string {
  if (key in BO_FI_STRUTTURA_LABELS) {
    return BO_FI_STRUTTURA_LABELS[key as Exclude<BackOfficeFiStruttura, ''>];
  }
  return 'Non definita';
}

function getSaleDurataMesi(s: BackOfficeSaleDoc): number {
  const d1 = Number(s.fiDurataPrimoPeriodo) || 0;
  const d2 = Number(s.fiDurataSecondoPeriodo) || 0;
  const dMain = Number(s.fiDurataMesi) || 0;
  if (s.fiStruttura === 'DOPPIO_PERIODO') {
    return d1 + d2 || dMain;
  }
  return dMain || d1 || 0;
}

function getSaleImportoBase(s: BackOfficeSaleDoc): number {
  return roundCurrency(
    Number(s.fiCapitaleFinanziato) ||
      Number(s.fiImportoDaLiquidare) ||
      Number(s.fiImportoFinanziato) ||
      0
  );
}

function getActiveServices(s: BackOfficeSaleDoc) {
  return Array.isArray(s.fiServiziDettaglio)
    ? s.fiServiziDettaglio.filter((item) => item && item.attivo)
    : [];
}

function computeServiceProvvigione(item: {
  importo?: number;
  provvPerc?: number;
  provvFissa?: number;
}): number {
  if (typeof item.provvFissa === 'number' && item.provvFissa > 0) {
    return roundCurrency(item.provvFissa);
  }
  return roundCurrency(((Number(item.importo) || 0) * (Number(item.provvPerc) || 0)) / 100);
}

function isActiveNonCancelledSale(s: BackOfficeSaleDoc): boolean {
  return (
    s.statoPratica !== 'ANNULLATA' &&
    !isStornoContract(s) &&
    !isContractReversed(s) &&
    !isManualImmatricolazione(s)
  );
}

export function extractFiAnalyticsFilterOptions(
  sales: BackOfficeSaleDoc[],
  insideaPractices: BackOfficeInsideaPracticeDoc[]
): FiAnalyticsFilterOptions {
  const years = new Set<string>();
  const months = new Set<string>();
  const finanziarie = new Set<string>();
  const venditori = new Set<string>();
  const sedi = new Set<string>();

  for (const s of sales) {
    if (!isActiveNonCancelledSale(s)) continue;
    const contractMonth = s.meseCompetenza || (s.dataContratto ? s.dataContratto.slice(0, 7) : '');
    if (contractMonth && /^\d{4}-\d{2}$/.test(contractMonth)) {
      months.add(contractMonth);
      years.add(contractMonth.slice(0, 4));
    }
    if (s.fiDataLiquidazione && /^\d{4}-\d{2}-\d{2}$/.test(s.fiDataLiquidazione)) {
      const lm = s.fiDataLiquidazione.slice(0, 7);
      months.add(lm);
      years.add(lm.slice(0, 4));
    }
    if (isFiPaymentMethod(s.modalitaPagamento)) {
      const fin = (s.fiFinanziaria || s.finanziaria || '').trim();
      if (fin) finanziarie.add(fin);
    }
    if (s.venditoreNome?.trim()) venditori.add(s.venditoreNome.trim());
    if (s.sede?.trim()) sedi.add(s.sede.trim());
  }

  for (const p of insideaPractices) {
    const ym = p.meseCompetenza || (p.dataAttivazione ? p.dataAttivazione.slice(0, 7) : '');
    if (ym && /^\d{4}-\d{2}$/.test(ym)) {
      months.add(ym);
      years.add(ym.slice(0, 4));
    }
    if (p.venditoreNome?.trim()) venditori.add(p.venditoreNome.trim());
    if (p.sede?.trim()) sedi.add(p.sede.trim());
  }

  return {
    years: Array.from(years).sort((a, b) => b.localeCompare(a)),
    months: Array.from(months).sort((a, b) => b.localeCompare(a)),
    finanziarie: Array.from(finanziarie).sort((a, b) => a.localeCompare(b, 'it')),
    venditori: Array.from(venditori).sort((a, b) => a.localeCompare(b, 'it')),
    sedi: Array.from(sedi).sort((a, b) => a.localeCompare(b, 'it')),
  };
}

export function computeFiFullAnalytics(
  sales: BackOfficeSaleDoc[],
  insideaPractices: BackOfficeInsideaPracticeDoc[],
  filters: FiAnalyticsFilters
): FiFullAnalyticsResult {
  const q = filters.search.trim().toLowerCase();

  const activeSales = sales.filter(isActiveNonCancelledSale);

  // =========================================================================
  // 1. AREA VENDUTO (Competenza Data Contratto / meseCompetenza)
  // =========================================================================
  const normalVendutoBase = activeSales.filter(
    (s) =>
      !isAutoImmatricolazione(s) &&
      !isManualImmatricolazione(s) &&
      !isManualFiLiquidazione(s)
  );

  // Base contratti totali venduto filtrati per periodo, canale, venditore, sede
  // (serve per calcolare la Penetrazione Finanziaria % reale)
  const scopedBaseVenduto = normalVendutoBase.filter((s) => {
    const ym = s.meseCompetenza || (s.dataContratto ? s.dataContratto.slice(0, 7) : '');
    if (!matchesPeriod(s.dataContratto || '', ym, filters)) return false;
    if (!matchesFiCanaleFilter(s, filters.canale)) return false;
    if (filters.venditore !== 'ALL' && (s.venditoreNome || '').trim() !== filters.venditore) {
      return false;
    }
    if (filters.sede !== 'ALL' && (s.sede || '').trim() !== filters.sede) return false;
    return true;
  });

  const vendutoFiFiltered = scopedBaseVenduto.filter((s) => {
    if (!isFiPaymentMethod(s.modalitaPagamento)) return false;
    if (filters.finanziaria !== 'ALL' && getSaleFinanziariaLabel(s) !== filters.finanziaria) {
      return false;
    }
    if (filters.struttura !== 'ALL' && getSaleStrutturaKey(s) !== filters.struttura) {
      return false;
    }
    const registrato = isFiFinancingRegistered(s);
    if (filters.statoRegistrazioneVenduto === 'REGISTRATO' && !registrato) return false;
    if (filters.statoRegistrazioneVenduto === 'DA_REGISTRARE' && registrato) return false;
    if (q) {
      const hay = [
        s.numeroContratto,
        s.clienteNome,
        s.venditoreNome,
        s.marca,
        s.modello,
        s.targa,
        s.telaio,
        s.fiFinanziaria,
        s.finanziaria,
        s.fiProdotto,
        s.fiTariffa,
        s.fiServizi,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const vendutoRows: FiVendutoReportRow[] = vendutoFiFiltered
    .map((s) => {
      const mn = computeFiMargineNettoPratica(s, { excludeInsideaServices: false });
      const activeSvcs = getActiveServices(s);
      const serviziSummary =
        activeSvcs.length > 0
          ? activeSvcs.map((x) => x.nome).join(', ')
          : (s.fiServizi || '').trim();
      const strutturaKey = getSaleStrutturaKey(s);
      const prodTar = [s.fiProdotto, s.fiTariffa].filter(Boolean).join(' · ');

      return {
        sale: s,
        dataContratto: s.dataContratto || '',
        meseCompetenza: s.meseCompetenza || (s.dataContratto ? s.dataContratto.slice(0, 7) : ''),
        finanziaria: getSaleFinanziariaLabel(s),
        struttura: getSaleStrutturaLabel(strutturaKey),
        strutturaKey,
        tipoFinanziamento: s.fiTipoFinanziamento || '—',
        prodottoTariffa: prodTar || '—',
        importoFinanziato: getSaleImportoBase(s),
        tasso: Number(s.fiTasso) || 0,
        durataMesi: getSaleDurataMesi(s),
        remunerazioneFinanziamento: mn.remunerazioneFinanziamento,
        remunerazioneServizi: mn.remunerazioneServizi,
        scontoPush: mn.scontoPush,
        margineNetto: mn.margineNetto,
        serviziAttiviCount: activeSvcs.length,
        serviziSummary,
        isRegistrato: isFiFinancingRegistered(s),
        isLiquidato: Boolean(s.fiLiquidazioneRegistrata),
        hasInsidea: resolveFiAssicurazioneKind(s.fiAssicurazione || '') === 'INSIDEA',
      };
    })
    .sort((a, b) => b.dataContratto.localeCompare(a.dataContratto));

  // KPI Venduto + aggregazioni
  let vRegistrate = 0;
  let vLiquidate = 0;
  let vVolume = 0;
  let vRemFin = 0;
  let vRemServ = 0;
  let vPush = 0;
  let vMargine = 0;
  let vTassoWeightedNum = 0;
  let vTassoWeightedDen = 0;
  let vDurataSum = 0;
  let vDurataCount = 0;
  let vConServizi = 0;
  let vCampagna = 0;
  let vStandard = 0;

  const vFinMap = new Map<
    string,
    {
      pratiche: number;
      registrate: number;
      volume: number;
      remFin: number;
      remServ: number;
      push: number;
      margine: number;
      tassoSum: number;
      tassoCount: number;
    }
  >();
  const vStrutturaMap = new Map<
    string,
    { pratiche: number; volume: number; margine: number; durataSum: number; durataCount: number }
  >();
  const vMonthMap = new Map<string, FiMonthlyVendutoPoint>();
  const vChannelMap = new Map<
    FiVendutoSegmentKey,
    { totContratti: number; praticheFi: number; volume: number; margine: number }
  >();
  const vSellerMap = new Map<
    string,
    {
      contrattiTot: number;
      praticheFi: number;
      volume: number;
      margine: number;
      conServizi: number;
    }
  >();
  const vServizioMap = new Map<string, { pratiche: number; importo: number; rem: number }>();

  // Popola base contratti totali per mese, canale e venditore
  for (const s of scopedBaseVenduto) {
    const ym = s.meseCompetenza || (s.dataContratto ? s.dataContratto.slice(0, 7) : '');
    if (ym && /^\d{4}-\d{2}$/.test(ym)) {
      const mEntry = vMonthMap.get(ym) || {
        month: ym,
        label: formatFiMonthShortIT(ym),
        contrattiTotaliVenduto: 0,
        praticheFi: 0,
        registrateFi: 0,
        penetrazionePct: 0,
        volumeFinanziato: 0,
        margineNetto: 0,
      };
      mEntry.contrattiTotaliVenduto += 1;
      vMonthMap.set(ym, mEntry);
    }

    const segKey = classifyFiSaleSegment(s);
    const ch = vChannelMap.get(segKey) || {
      totContratti: 0,
      praticheFi: 0,
      volume: 0,
      margine: 0,
    };
    ch.totContratti += 1;
    vChannelMap.set(segKey, ch);

    const seller = normalizeLabel(s.venditoreNome, 'Non assegnato');
    const sel = vSellerMap.get(seller) || {
      contrattiTot: 0,
      praticheFi: 0,
      volume: 0,
      margine: 0,
      conServizi: 0,
    };
    sel.contrattiTot += 1;
    vSellerMap.set(seller, sel);
  }

  for (const row of vendutoRows) {
    if (row.isRegistrato) vRegistrate += 1;
    if (row.isLiquidato) vLiquidate += 1;
    vVolume += row.importoFinanziato;
    vRemFin += row.remunerazioneFinanziamento;
    vRemServ += row.remunerazioneServizi;
    vPush += row.scontoPush;
    vMargine += row.margineNetto;

    if (row.tasso > 0) {
      const weight = row.importoFinanziato > 0 ? row.importoFinanziato : 1;
      vTassoWeightedNum += row.tasso * weight;
      vTassoWeightedDen += weight;
    }
    if (row.durataMesi > 0) {
      vDurataSum += row.durataMesi;
      vDurataCount += 1;
    }
    if (row.serviziAttiviCount > 0 || row.remunerazioneServizi > 0) {
      vConServizi += 1;
    }
    if (row.sale.fiTipoFinanziamento === 'CAMPAGNA') vCampagna += 1;
    if (row.sale.fiTipoFinanziamento === 'STANDARD') vStandard += 1;

    // Finanziaria
    const fEntry = vFinMap.get(row.finanziaria) || {
      pratiche: 0,
      registrate: 0,
      volume: 0,
      remFin: 0,
      remServ: 0,
      push: 0,
      margine: 0,
      tassoSum: 0,
      tassoCount: 0,
    };
    fEntry.pratiche += 1;
    if (row.isRegistrato) fEntry.registrate += 1;
    fEntry.volume += row.importoFinanziato;
    fEntry.remFin += row.remunerazioneFinanziamento;
    fEntry.remServ += row.remunerazioneServizi;
    fEntry.push += row.scontoPush;
    fEntry.margine += row.margineNetto;
    if (row.tasso > 0) {
      fEntry.tassoSum += row.tasso;
      fEntry.tassoCount += 1;
    }
    vFinMap.set(row.finanziaria, fEntry);

    // Struttura
    const sEntry = vStrutturaMap.get(row.strutturaKey) || {
      pratiche: 0,
      volume: 0,
      margine: 0,
      durataSum: 0,
      durataCount: 0,
    };
    sEntry.pratiche += 1;
    sEntry.volume += row.importoFinanziato;
    sEntry.margine += row.margineNetto;
    if (row.durataMesi > 0) {
      sEntry.durataSum += row.durataMesi;
      sEntry.durataCount += 1;
    }
    vStrutturaMap.set(row.strutturaKey, sEntry);

    // Mese
    if (row.meseCompetenza && /^\d{4}-\d{2}$/.test(row.meseCompetenza)) {
      const mEntry = vMonthMap.get(row.meseCompetenza) || {
        month: row.meseCompetenza,
        label: formatFiMonthShortIT(row.meseCompetenza),
        contrattiTotaliVenduto: 0,
        praticheFi: 0,
        registrateFi: 0,
        penetrazionePct: 0,
        volumeFinanziato: 0,
        margineNetto: 0,
      };
      mEntry.praticheFi += 1;
      if (row.isRegistrato) mEntry.registrateFi += 1;
      mEntry.volumeFinanziato = roundCurrency(mEntry.volumeFinanziato + row.importoFinanziato);
      mEntry.margineNetto = roundCurrency(mEntry.margineNetto + row.margineNetto);
      vMonthMap.set(row.meseCompetenza, mEntry);
    }

    // Canale (segmento commerciale: Nuovo, Km Zero, Imperdibili, Stock Locator, Usato, Noleggio LT)
    const segKey = classifyFiSaleSegment(row.sale);
    const chEntry = vChannelMap.get(segKey) || {
      totContratti: 0,
      praticheFi: 0,
      volume: 0,
      margine: 0,
    };
    chEntry.praticheFi += 1;
    chEntry.volume += row.importoFinanziato;
    chEntry.margine += row.margineNetto;
    vChannelMap.set(segKey, chEntry);

    // Venditore
    const seller = normalizeLabel(row.sale.venditoreNome, 'Non assegnato');
    const selEntry = vSellerMap.get(seller) || {
      contrattiTot: 0,
      praticheFi: 0,
      volume: 0,
      margine: 0,
      conServizi: 0,
    };
    selEntry.praticheFi += 1;
    selEntry.volume += row.importoFinanziato;
    selEntry.margine += row.margineNetto;
    if (row.serviziAttiviCount > 0 || row.remunerazioneServizi > 0) {
      selEntry.conServizi += 1;
    }
    vSellerMap.set(seller, selEntry);

    // Servizi abbinati
    const activeSvcs = getActiveServices(row.sale);
    for (const svc of activeSvcs) {
      const svcName = normalizeLabel(svc.nome, svc.code);
      const entry = vServizioMap.get(svcName) || { pratiche: 0, importo: 0, rem: 0 };
      entry.pratiche += 1;
      entry.importo += Number(svc.importo) || 0;
      entry.rem += computeServiceProvvigione(svc);
      vServizioMap.set(svcName, entry);
    }
  }

  const vTotalPratiche = vendutoRows.length;
  const vendutoMonthlySeries = Array.from(vMonthMap.values())
    .map((pt) => ({
      ...pt,
      penetrazionePct: roundPct(pt.praticheFi, pt.contrattiTotaliVenduto),
    }))
    .sort((a, b) => a.month.localeCompare(b.month));

  const vendutoByFinanziaria: FiFinanziariaBreakdownRow[] = Array.from(vFinMap.entries())
    .map(([finanziaria, v]) => ({
      finanziaria,
      pratiche: v.pratiche,
      registrate: v.registrate,
      volume: roundCurrency(v.volume),
      margineFinanziamento: roundCurrency(v.remFin),
      margineServizi: roundCurrency(v.remServ),
      scontoPush: roundCurrency(v.push),
      margineNetto: roundCurrency(v.margine),
      margineMedio: v.pratiche > 0 ? roundCurrency(v.margine / v.pratiche) : 0,
      quotaPratichePct: roundPct(v.pratiche, vTotalPratiche),
      quotaVolumePct: roundPct(v.volume, vVolume),
      tassoMedio: v.tassoCount > 0 ? Math.round((v.tassoSum / v.tassoCount) * 100) / 100 : 0,
    }))
    .sort((a, b) => b.margineNetto - a.margineNetto || b.pratiche - a.pratiche);

  const vendutoByStruttura: FiStrutturaBreakdownRow[] = Array.from(vStrutturaMap.entries())
    .map(([strutturaKey, v]) => ({
      strutturaKey,
      label: getSaleStrutturaLabel(strutturaKey),
      pratiche: v.pratiche,
      volume: roundCurrency(v.volume),
      margineNetto: roundCurrency(v.margine),
      quotaPratichePct: roundPct(v.pratiche, vTotalPratiche),
      durataMediaMesi: v.durataCount > 0 ? Math.round(v.durataSum / v.durataCount) : 0,
    }))
    .sort((a, b) => b.pratiche - a.pratiche);

  const channelOrder: FiVendutoSegmentKey[] = FI_VENDUTO_ALL_SEGMENTS.map((s) => s.key);
  const vendutoByCanale: FiChannelBreakdownRow[] = channelOrder
    .map((canale) => {
      const meta = FI_VENDUTO_ALL_SEGMENTS.find((s) => s.key === canale)!;
      const v = vChannelMap.get(canale) || {
        totContratti: 0,
        praticheFi: 0,
        volume: 0,
        margine: 0,
      };
      return {
        canale,
        label: meta.label,
        totaleContrattiVenduto: v.totContratti,
        praticheFi: v.praticheFi,
        penetrazionePct: roundPct(v.praticheFi, v.totContratti),
        volume: roundCurrency(v.volume),
        margineNetto: roundCurrency(v.margine),
      };
    })
    .filter((c) => c.totaleContrattiVenduto > 0 || c.praticheFi > 0);

  const vendutoByVenditore: FiSellerStatRow[] = Array.from(vSellerMap.entries())
    .map(([venditore, v]) => ({
      venditore,
      contrattiTotaliVenduto: v.contrattiTot,
      praticheFi: v.praticheFi,
      penetrazionePct: roundPct(v.praticheFi, v.contrattiTot),
      volume: roundCurrency(v.volume),
      margineNetto: roundCurrency(v.margine),
      margineMedio: v.praticheFi > 0 ? roundCurrency(v.margine / v.praticheFi) : 0,
      praticheConServizi: v.conServizi,
      penetrazioneServiziPct: roundPct(v.conServizi, v.praticheFi),
      insideaFatturato: 0,
      insideaProvvigioni: 0,
    }))
    .filter((v) => v.contrattiTotaliVenduto > 0 || v.praticheFi > 0)
    .sort((a, b) => b.margineNetto - a.margineNetto || b.penetrazionePct - a.penetrazionePct);

  const vendutoByServizio: FiServicePenetrationRow[] = Array.from(vServizioMap.entries())
    .map(([nome, v]) => ({
      nome,
      pratiche: v.pratiche,
      penetrazionePct: roundPct(v.pratiche, vRegistrate || vTotalPratiche),
      importoTotale: roundCurrency(v.importo),
      remunerazioneTotale: roundCurrency(v.rem),
    }))
    .sort((a, b) => b.pratiche - a.pratiche || b.remunerazioneTotale - a.remunerazioneTotale);

  // =========================================================================
  // 2. AREA FATTURATO (Liquidazioni Finanziamenti + Polizze Insidea)
  // =========================================================================
  const allRegisteredFi = activeSales.filter(
    (s) => isFiPaymentMethod(s.modalitaPagamento) && isFiFinancingRegistered(s)
  );

  // Backlog in attesa di liquidazione (rispetta filtri anagrafici/struttura/finanziaria)
  const backlogSales = allRegisteredFi.filter((s) => {
    if (s.fiLiquidazioneRegistrata) return false;
    if (!matchesFiCanaleFilter(s, filters.canale)) return false;
    if (filters.finanziaria !== 'ALL' && getSaleFinanziariaLabel(s) !== filters.finanziaria) {
      return false;
    }
    if (filters.struttura !== 'ALL' && getSaleStrutturaKey(s) !== filters.struttura) {
      return false;
    }
    if (filters.venditore !== 'ALL' && (s.venditoreNome || '').trim() !== filters.venditore) {
      return false;
    }
    if (filters.sede !== 'ALL' && (s.sede || '').trim() !== filters.sede) return false;
    return true;
  });

  const backlogVolumeAtteso = roundCurrency(
    backlogSales.reduce((acc, s) => acc + (Number(s.fiImportoDaLiquidare) || getSaleImportoBase(s)), 0)
  );

  const liquidatedFiltered = allRegisteredFi.filter((s) => {
    if (!s.fiLiquidazioneRegistrata) return false;
    const dataLiq = s.fiDataLiquidazione || '';
    const meseLiq = dataLiq.length >= 7 ? dataLiq.slice(0, 7) : s.meseCompetenza || '';
    if (!matchesPeriod(dataLiq, meseLiq, filters)) return false;
    if (!matchesFiCanaleFilter(s, filters.canale)) return false;
    if (filters.finanziaria !== 'ALL' && getSaleFinanziariaLabel(s) !== filters.finanziaria) {
      return false;
    }
    if (filters.struttura !== 'ALL' && getSaleStrutturaKey(s) !== filters.struttura) {
      return false;
    }
    if (filters.venditore !== 'ALL' && (s.venditoreNome || '').trim() !== filters.venditore) {
      return false;
    }
    if (filters.sede !== 'ALL' && (s.sede || '').trim() !== filters.sede) return false;
    if (filters.soloConScostamento) {
      const atteso = Number(s.fiImportoDaLiquidare) || getSaleImportoBase(s);
      const liq = Number(s.fiImportoLiquidato) || 0;
      if (Math.abs(roundCurrency(liq - atteso)) < 0.01) return false;
    }
    if (q) {
      const hay = [
        s.fiProtocolloLiquidazione,
        s.fiNumeroContrattoFinanziamento,
        s.numeroContratto,
        s.clienteNome,
        s.venditoreNome,
        s.marca,
        s.modello,
        s.targa,
        s.telaio,
        s.fiFinanziaria,
        s.finanziaria,
        s.fiProdotto,
        s.fiTariffa,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const liquidazioniRows: FiFatturatoLiquidazioneRow[] = liquidatedFiltered
    .map((s) => {
      // Regola ufficiale: in Fatturato Finanziamenti escludiamo i servizi Insidea
      // perché vengono contabilizzati separatamente nel Fatturato Insidea!
      const mn = computeFiMargineNettoPratica(s, { excludeInsideaServices: true });
      const importoAtteso = roundCurrency(
        Number(s.fiImportoDaLiquidare) || getSaleImportoBase(s)
      );
      const importoLiquidato = roundCurrency(Number(s.fiImportoLiquidato) || 0);
      const scostamento = roundCurrency(importoLiquidato - importoAtteso);
      const strutturaKey = getSaleStrutturaKey(s);
      const prodTar = [s.fiProdotto, s.fiTariffa].filter(Boolean).join(' · ');

      const scad = computeFiScadenzaFinanziamento({
        fiDataLiquidazione: s.fiDataLiquidazione,
        fiStruttura: s.fiStruttura,
        fiDurataMesi: s.fiDurataMesi,
        fiDurataPrimoPeriodo: s.fiDurataPrimoPeriodo,
        fiDurataSecondoPeriodo: s.fiDurataSecondoPeriodo,
        fiValoreVgf: s.fiValoreVgf,
        fiValoreMaxirata: s.fiValoreMaxirata,
        fiValoreRiscatto: s.fiValoreRiscatto,
      });

      const dataLiq = s.fiDataLiquidazione || '';
      const meseLiq = dataLiq.length >= 7 ? dataLiq.slice(0, 7) : s.meseCompetenza || '';
      const primaryHighlight = scad.highlights[0] || null;

      return {
        sale: s,
        protocollo: s.fiProtocolloLiquidazione || '—',
        numeroContrattoFinanziamento: s.fiNumeroContrattoFinanziamento || '—',
        dataLiquidazione: dataLiq,
        meseLiquidazione: meseLiq,
        finanziaria: getSaleFinanziariaLabel(s),
        struttura: getSaleStrutturaLabel(strutturaKey),
        strutturaKey,
        tipoFinanziamento: s.fiTipoFinanziamento || '—',
        prodottoTariffa: prodTar || '—',
        importoAttesoVenduto: importoAtteso,
        importoLiquidato,
        scostamentoImporto: scostamento,
        remunerazioneFinanziamento: mn.remunerazioneFinanziamento,
        remunerazioneServizi: mn.remunerazioneServizi,
        remunerazioneInsideaEsclusa: mn.remunerazioneServiziInsideaEsclusa,
        scontoPush: mn.scontoPush,
        margineNettoFinanziamento: mn.margineNetto,
        isManuale: isManualFiLiquidazione(s),
        scadenzaLabel: scad.dataScadenza ? scad.scadenzaLabel : '—',
        scadenzaPrimaIso: scad.dataScadenza || '',
        valoreFinaleLabel: primaryHighlight
          ? primaryHighlight.shortLabel || primaryHighlight.label
          : '',
        valoreFinaleImporto: primaryHighlight ? primaryHighlight.amount : 0,
        scadenzaSecondaIso: scad.dataScadenzaSecondoPeriodo || '',
      };
    })
    .sort((a, b) => b.dataLiquidazione.localeCompare(a.dataLiquidazione));

  // Polizze Insidea filtrate (competenza dataAttivazione / meseCompetenza)
  const insideaFiltered = insideaPractices.filter((p) => {
    const ym = p.meseCompetenza || (p.dataAttivazione ? p.dataAttivazione.slice(0, 7) : '');
    if (!matchesPeriod(p.dataAttivazione || '', ym, filters)) return false;
    if (filters.venditore !== 'ALL' && (p.venditoreNome || '').trim() !== filters.venditore) {
      return false;
    }
    if (filters.sede !== 'ALL' && (p.sede || '').trim() !== filters.sede) return false;
    if (q) {
      const hay = [
        p.protocollo,
        p.numeroContratto,
        p.clienteNome,
        p.venditoreNome,
        p.marca,
        p.modello,
        p.targa,
        p.telaio,
        ...(p.polizze || []).map((l) => l.nome),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const insideaRows: FiFatturatoInsideaRow[] = insideaFiltered
    .map((p) => {
      const lines = Array.isArray(p.polizze) ? p.polizze : [];
      const hasFlexyOmaggioNoComm = lines.some(
        (l) => l.tipoPolizza === 'FLEXY' && l.modalita === 'OMAGGIO' && l.provvigioneImporto === 0
      );
      return {
        practice: p,
        protocollo: p.protocollo || '—',
        dataAttivazione: p.dataAttivazione || '',
        meseCompetenza: p.meseCompetenza || (p.dataAttivazione ? p.dataAttivazione.slice(0, 7) : ''),
        originLabel: INSIDEA_ORIGIN_LABELS[p.originType] || p.originType,
        polizzeSummary: lines
          .map((l) =>
            l.tipoPolizza === 'FLEXY' && l.numeroRinnovo > 0
              ? `${l.nome} (Rinn. #${l.numeroRinnovo}${l.modalita === 'OMAGGIO' ? ' Omaggio' : ''})`
              : l.nome
          )
          .join(', '),
        polizzeCount: lines.length,
        hasFlexyOmaggioNoComm,
        totaleFatturato: roundCurrency(Number(p.totaleFatturato) || 0),
        totaleProvvigioni: roundCurrency(Number(p.totaleProvvigioni) || 0),
      };
    })
    .sort((a, b) => b.dataAttivazione.localeCompare(a.dataAttivazione));

  // Aggregazioni Fatturato
  let fManuali = 0;
  let fVolAtteso = 0;
  let fVolLiquidato = 0;
  let fScostamentoTot = 0;
  let fConScostamento = 0;
  let fRemFin = 0;
  let fRemServ = 0;
  let fPush = 0;
  let fMargineFin = 0;

  const fMonthMap = new Map<string, FiMonthlyFatturatoPoint>();
  const fFinMap = new Map<
    string,
    {
      pratiche: number;
      volume: number;
      remFin: number;
      remServ: number;
      push: number;
      margine: number;
      tassoSum: number;
      tassoCount: number;
    }
  >();
  const fStrutturaMap = new Map<
    string,
    { pratiche: number; volume: number; margine: number; durataSum: number; durataCount: number }
  >();
  const fSellerMap = new Map<
    string,
    {
      praticheFi: number;
      volume: number;
      margine: number;
      conServizi: number;
      insideaFatturato: number;
      insideaProvvigioni: number;
    }
  >();
  const fScadenzeMap = new Map<string, FiScadenzaYearSummary>();

  for (const row of liquidazioniRows) {
    if (row.isManuale) fManuali += 1;
    fVolAtteso += row.importoAttesoVenduto;
    fVolLiquidato += row.importoLiquidato;
    fScostamentoTot += row.scostamentoImporto;
    if (Math.abs(row.scostamentoImporto) >= 0.01) fConScostamento += 1;
    fRemFin += row.remunerazioneFinanziamento;
    fRemServ += row.remunerazioneServizi;
    fPush += row.scontoPush;
    fMargineFin += row.margineNettoFinanziamento;

    // Mese
    if (row.meseLiquidazione && /^\d{4}-\d{2}$/.test(row.meseLiquidazione)) {
      const mEntry = fMonthMap.get(row.meseLiquidazione) || {
        month: row.meseLiquidazione,
        label: formatFiMonthShortIT(row.meseLiquidazione),
        praticheLiquidate: 0,
        volumeLiquidato: 0,
        margineFinanziamenti: 0,
        praticheInsidea: 0,
        fatturatoInsidea: 0,
        provvigioniInsidea: 0,
        totaleConsolidatoFi: 0,
      };
      mEntry.praticheLiquidate += 1;
      mEntry.volumeLiquidato = roundCurrency(mEntry.volumeLiquidato + row.importoLiquidato);
      mEntry.margineFinanziamenti = roundCurrency(
        mEntry.margineFinanziamenti + row.margineNettoFinanziamento
      );
      mEntry.totaleConsolidatoFi = roundCurrency(
        mEntry.margineFinanziamenti + mEntry.provvigioniInsidea
      );
      fMonthMap.set(row.meseLiquidazione, mEntry);
    }

    // Finanziaria
    const fEntry = fFinMap.get(row.finanziaria) || {
      pratiche: 0,
      volume: 0,
      remFin: 0,
      remServ: 0,
      push: 0,
      margine: 0,
      tassoSum: 0,
      tassoCount: 0,
    };
    fEntry.pratiche += 1;
    fEntry.volume += row.importoLiquidato;
    fEntry.remFin += row.remunerazioneFinanziamento;
    fEntry.remServ += row.remunerazioneServizi;
    fEntry.push += row.scontoPush;
    fEntry.margine += row.margineNettoFinanziamento;
    const tasso = Number(row.sale.fiTasso) || 0;
    if (tasso > 0) {
      fEntry.tassoSum += tasso;
      fEntry.tassoCount += 1;
    }
    fFinMap.set(row.finanziaria, fEntry);

    // Struttura
    const sEntry = fStrutturaMap.get(row.strutturaKey) || {
      pratiche: 0,
      volume: 0,
      margine: 0,
      durataSum: 0,
      durataCount: 0,
    };
    sEntry.pratiche += 1;
    sEntry.volume += row.importoLiquidato;
    sEntry.margine += row.margineNettoFinanziamento;
    const dur = getSaleDurataMesi(row.sale);
    if (dur > 0) {
      sEntry.durataSum += dur;
      sEntry.durataCount += 1;
    }
    fStrutturaMap.set(row.strutturaKey, sEntry);

    // Venditore
    const seller = normalizeLabel(row.sale.venditoreNome, 'Non assegnato');
    const sel = fSellerMap.get(seller) || {
      praticheFi: 0,
      volume: 0,
      margine: 0,
      conServizi: 0,
      insideaFatturato: 0,
      insideaProvvigioni: 0,
    };
    sel.praticheFi += 1;
    sel.volume += row.importoLiquidato;
    sel.margine += row.margineNettoFinanziamento;
    if (row.remunerazioneServizi > 0 || getActiveServices(row.sale).length > 0) {
      sel.conServizi += 1;
    }
    fSellerMap.set(seller, sel);

    // Scadenze Portafoglio per anno
    if (row.scadenzaPrimaIso && /^\d{4}-\d{2}-\d{2}$/.test(row.scadenzaPrimaIso)) {
      const anno = row.scadenzaPrimaIso.slice(0, 4);
      const scadEntry = fScadenzeMap.get(anno) || {
        anno,
        pratiche: 0,
        valoreFinaleTotale: 0,
        fidelizzanteVgfCount: 0,
        doppioPeriodoMaxirataCount: 0,
        leasingRiscattoCount: 0,
        lineareCount: 0,
      };
      scadEntry.pratiche += 1;
      scadEntry.valoreFinaleTotale = roundCurrency(
        scadEntry.valoreFinaleTotale + (row.valoreFinaleImporto || 0)
      );
      if (row.strutturaKey === 'FIDELIZZANTE') scadEntry.fidelizzanteVgfCount += 1;
      else if (row.strutturaKey === 'DOPPIO_PERIODO') scadEntry.doppioPeriodoMaxirataCount += 1;
      else if (row.strutturaKey === 'LEASING') scadEntry.leasingRiscattoCount += 1;
      else if (row.strutturaKey === 'LINEARE') scadEntry.lineareCount += 1;
      fScadenzeMap.set(anno, scadEntry);
    }
  }

  // Aggregazioni Polizze Insidea
  let fInsideaFatturato = 0;
  let fInsideaProvvigioni = 0;
  let fFlexyOmaggioNoCommCount = 0;
  let fFlexyOmaggioNoCommFatturato = 0;

  const insideaPolicyMap = new Map<
    BackOfficeInsideaPolicyType,
    { righeCount: number; omaggioNoComm: number; fatturato: number; provvigioni: number }
  >();
  const insideaOriginMap = new Map<
    BackOfficeInsideaOriginType,
    { pratiche: number; fatturato: number; provvigioni: number }
  >();

  for (const row of insideaRows) {
    fInsideaFatturato += row.totaleFatturato;
    fInsideaProvvigioni += row.totaleProvvigioni;

    if (row.meseCompetenza && /^\d{4}-\d{2}$/.test(row.meseCompetenza)) {
      const mEntry = fMonthMap.get(row.meseCompetenza) || {
        month: row.meseCompetenza,
        label: formatFiMonthShortIT(row.meseCompetenza),
        praticheLiquidate: 0,
        volumeLiquidato: 0,
        margineFinanziamenti: 0,
        praticheInsidea: 0,
        fatturatoInsidea: 0,
        provvigioniInsidea: 0,
        totaleConsolidatoFi: 0,
      };
      mEntry.praticheInsidea += 1;
      mEntry.fatturatoInsidea = roundCurrency(mEntry.fatturatoInsidea + row.totaleFatturato);
      mEntry.provvigioniInsidea = roundCurrency(
        mEntry.provvigioniInsidea + row.totaleProvvigioni
      );
      mEntry.totaleConsolidatoFi = roundCurrency(
        mEntry.margineFinanziamenti + mEntry.provvigioniInsidea
      );
      fMonthMap.set(row.meseCompetenza, mEntry);
    }

    const seller = normalizeLabel(row.practice.venditoreNome, 'Non assegnato');
    const sel = fSellerMap.get(seller) || {
      praticheFi: 0,
      volume: 0,
      margine: 0,
      conServizi: 0,
      insideaFatturato: 0,
      insideaProvvigioni: 0,
    };
    sel.insideaFatturato += row.totaleFatturato;
    sel.insideaProvvigioni += row.totaleProvvigioni;
    fSellerMap.set(seller, sel);

    const oEntry = insideaOriginMap.get(row.practice.originType) || {
      pratiche: 0,
      fatturato: 0,
      provvigioni: 0,
    };
    oEntry.pratiche += 1;
    oEntry.fatturato += row.totaleFatturato;
    oEntry.provvigioni += row.totaleProvvigioni;
    insideaOriginMap.set(row.practice.originType, oEntry);

    for (const line of row.practice.polizze || []) {
      const pEntry = insideaPolicyMap.get(line.tipoPolizza) || {
        righeCount: 0,
        omaggioNoComm: 0,
        fatturato: 0,
        provvigioni: 0,
      };
      pEntry.righeCount += 1;
      pEntry.fatturato += Number(line.importoFatturato) || 0;
      pEntry.provvigioni += Number(line.provvigioneImporto) || 0;
      if (
        line.tipoPolizza === 'FLEXY' &&
        line.modalita === 'OMAGGIO' &&
        (Number(line.provvigioneImporto) || 0) === 0
      ) {
        pEntry.omaggioNoComm += 1;
        fFlexyOmaggioNoCommCount += 1;
        fFlexyOmaggioNoCommFatturato += Number(line.importoFatturato) || 0;
      }
      insideaPolicyMap.set(line.tipoPolizza, pEntry);
    }
  }

  const fTotalLiquidate = liquidazioniRows.length;
  const fatturatoMonthlySeries = Array.from(fMonthMap.values()).sort((a, b) =>
    a.month.localeCompare(b.month)
  );

  const fatturatoByFinanziaria: FiFinanziariaBreakdownRow[] = Array.from(fFinMap.entries())
    .map(([finanziaria, v]) => ({
      finanziaria,
      pratiche: v.pratiche,
      registrate: v.pratiche,
      volume: roundCurrency(v.volume),
      margineFinanziamento: roundCurrency(v.remFin),
      margineServizi: roundCurrency(v.remServ),
      scontoPush: roundCurrency(v.push),
      margineNetto: roundCurrency(v.margine),
      margineMedio: v.pratiche > 0 ? roundCurrency(v.margine / v.pratiche) : 0,
      quotaPratichePct: roundPct(v.pratiche, fTotalLiquidate),
      quotaVolumePct: roundPct(v.volume, fVolLiquidato),
      tassoMedio: v.tassoCount > 0 ? Math.round((v.tassoSum / v.tassoCount) * 100) / 100 : 0,
    }))
    .sort((a, b) => b.margineNetto - a.margineNetto || b.volume - a.volume);

  const fatturatoByStruttura: FiStrutturaBreakdownRow[] = Array.from(fStrutturaMap.entries())
    .map(([strutturaKey, v]) => ({
      strutturaKey,
      label: getSaleStrutturaLabel(strutturaKey),
      pratiche: v.pratiche,
      volume: roundCurrency(v.volume),
      margineNetto: roundCurrency(v.margine),
      quotaPratichePct: roundPct(v.pratiche, fTotalLiquidate),
      durataMediaMesi: v.durataCount > 0 ? Math.round(v.durataSum / v.durataCount) : 0,
    }))
    .sort((a, b) => b.pratiche - a.pratiche);

  const fatturatoByVenditore: FiSellerStatRow[] = Array.from(fSellerMap.entries())
    .map(([venditore, v]) => ({
      venditore,
      contrattiTotaliVenduto: 0,
      praticheFi: v.praticheFi,
      penetrazionePct: 0,
      volume: roundCurrency(v.volume),
      margineNetto: roundCurrency(v.margine),
      margineMedio: v.praticheFi > 0 ? roundCurrency(v.margine / v.praticheFi) : 0,
      praticheConServizi: v.conServizi,
      penetrazioneServiziPct: roundPct(v.conServizi, v.praticheFi),
      insideaFatturato: roundCurrency(v.insideaFatturato),
      insideaProvvigioni: roundCurrency(v.insideaProvvigioni),
    }))
    .sort(
      (a, b) =>
        b.margineNetto + b.insideaProvvigioni - (a.margineNetto + a.insideaProvvigioni) ||
        b.praticheFi - a.praticheFi
    );

  const insideaByPolicyType: FiInsideaPolicyBreakdownRow[] = Array.from(insideaPolicyMap.entries())
    .map(([tipo, v]) => {
      const meta = INSIDEA_POLICY_TYPE_OPTIONS.find((o) => o.value === tipo);
      return {
        tipo,
        label: meta?.label || tipo,
        righeCount: v.righeCount,
        righeOmaggioSenzaProvv: v.omaggioNoComm,
        fatturato: roundCurrency(v.fatturato),
        provvigioni: roundCurrency(v.provvigioni),
      };
    })
    .sort((a, b) => b.fatturato - a.fatturato || b.righeCount - a.righeCount);

  const insideaByOrigin: FiInsideaOriginBreakdownRow[] = Array.from(insideaOriginMap.entries())
    .map(([origin, v]) => ({
      origin,
      label: INSIDEA_ORIGIN_LABELS[origin] || origin,
      pratiche: v.pratiche,
      fatturato: roundCurrency(v.fatturato),
      provvigioni: roundCurrency(v.provvigioni),
    }))
    .sort((a, b) => b.fatturato - a.fatturato);

  const scadenzeByYear = Array.from(fScadenzeMap.values()).sort((a, b) =>
    a.anno.localeCompare(b.anno)
  );

  return {
    venduto: {
      rows: vendutoRows,
      kpis: {
        contrattiTotaliVenduto: scopedBaseVenduto.length,
        praticheFiTotali: vTotalPratiche,
        praticheRegistrate: vRegistrate,
        praticheDaRegistrare: Math.max(0, vTotalPratiche - vRegistrate),
        praticheGiaLiquidate: vLiquidate,
        penetrazioneFiPct: roundPct(vTotalPratiche, scopedBaseVenduto.length),
        volumeFinanziatoTotale: roundCurrency(vVolume),
        ticketMedioFinanziato: vTotalPratiche > 0 ? roundCurrency(vVolume / vTotalPratiche) : 0,
        remunerazioneFinanziamentoTot: roundCurrency(vRemFin),
        remunerazioneServiziTot: roundCurrency(vRemServ),
        scontoPushTot: roundCurrency(vPush),
        margineNettoTotale: roundCurrency(vMargine),
        margineMedioPratica: vTotalPratiche > 0 ? roundCurrency(vMargine / vTotalPratiche) : 0,
        tassoMedioPonderato:
          vTassoWeightedDen > 0
            ? Math.round((vTassoWeightedNum / vTassoWeightedDen) * 100) / 100
            : 0,
        durataMediaMesi: vDurataCount > 0 ? Math.round(vDurataSum / vDurataCount) : 0,
        praticheConServizi: vConServizi,
        penetrazioneServiziPct: roundPct(vConServizi, vRegistrate || vTotalPratiche),
        campagnaCount: vCampagna,
        standardCount: vStandard,
      },
      monthlySeries: vendutoMonthlySeries,
      byFinanziaria: vendutoByFinanziaria,
      byStruttura: vendutoByStruttura,
      byCanale: vendutoByCanale,
      byVenditore: vendutoByVenditore,
      byServizio: vendutoByServizio,
    },
    fatturato: {
      liquidazioniRows,
      insideaRows,
      backlogDaLiquidareCount: backlogSales.length,
      backlogVolumeAtteso,
      kpis: {
        praticheLiquidate: fTotalLiquidate,
        praticheManualiCount: fManuali,
        volumeAttesoTotale: roundCurrency(fVolAtteso),
        volumeLiquidatoTotale: roundCurrency(fVolLiquidato),
        scostamentoTotale: roundCurrency(fScostamentoTot),
        praticheConScostamento: fConScostamento,
        ticketMedioLiquidato:
          fTotalLiquidate > 0 ? roundCurrency(fVolLiquidato / fTotalLiquidate) : 0,
        remunerazioneFinanziamentoTot: roundCurrency(fRemFin),
        remunerazioneServiziFinanziariaTot: roundCurrency(fRemServ),
        scontoPushTot: roundCurrency(fPush),
        margineNettoFinanziamentiTot: roundCurrency(fMargineFin),
        margineMedioLiquidata:
          fTotalLiquidate > 0 ? roundCurrency(fMargineFin / fTotalLiquidate) : 0,
        praticheInsideaCount: insideaRows.length,
        fatturatoInsideaTot: roundCurrency(fInsideaFatturato),
        provvigioniInsideaTot: roundCurrency(fInsideaProvvigioni),
        righeFlexyOmaggioNoCommCount: fFlexyOmaggioNoCommCount,
        fatturatoFlexyOmaggioNoComm: roundCurrency(fFlexyOmaggioNoCommFatturato),
        totaleConsolidatoFi: roundCurrency(fMargineFin + fInsideaProvvigioni),
      },
      monthlySeries: fatturatoMonthlySeries,
      byFinanziaria: fatturatoByFinanziaria,
      byStruttura: fatturatoByStruttura,
      byVenditore: fatturatoByVenditore,
      insideaByPolicyType,
      insideaByOrigin,
      scadenzeByYear,
    },
  };
}

// ============================================================================
// Export Excel (.xlsx) — Separati per Venduto F&I e Fatturato F&I
// ============================================================================

export function exportFiVendutoToExcel(
  company: BackOfficeSaleCompany,
  analytics: FiVendutoAnalytics,
  periodLabel: string
): void {
  const wb = XLSX.utils.book_new();
  const shortComp = BO_SALE_COMPANY_META[company].shortLabel;

  const dettaglioRows = analytics.rows.map((r) => ({
    'Data Contratto': formatFiDateIT(r.dataContratto),
    'Nr. Contratto': r.sale.numeroContratto,
    'Stato F&I': r.isLiquidato
      ? 'Liquidata'
      : r.isRegistrato
        ? 'Finanziamento Registrato'
        : 'Da Registrare',
    Cliente: r.sale.clienteNome,
    Venditore: r.sale.venditoreNome,
    Sede: r.sale.sede,
    Canale: getFiSaleSegmentLabel(r.sale),
    Pagamento: BO_SALE_PAYMENT_LABELS[r.sale.modalitaPagamento],
    Veicolo: `${r.sale.marca} ${r.sale.modello}`.trim(),
    Targa: r.sale.targa || '',
    Finanziaria: r.finanziaria,
    Tipo: r.tipoFinanziamento,
    Struttura: r.struttura,
    'Prodotto / Tariffa': r.prodottoTariffa,
    'Durata (mesi)': r.durataMesi,
    'Tasso (%)': r.tasso,
    'Importo Finanziato (€)': r.importoFinanziato,
    'Rem. Finanziamento (€)': r.remunerazioneFinanziamento,
    'Rem. Servizi (€)': r.remunerazioneServizi,
    'Sconto Push (€)': r.scontoPush,
    'Margine Netto (€)': r.margineNetto,
    'Servizi Abbinati': r.serviziSummary,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      dettaglioRows.length > 0 ? dettaglioRows : [{ Messaggio: 'Nessuna pratica Venduto F&I' }]
    ),
    'Report Venduto FI'
  );

  const strutturaRows = analytics.byStruttura.map((s) => ({
    Struttura: s.label,
    'Pratiche F&I (Nr.)': s.pratiche,
    'Quota Pratiche (%)': s.quotaPratichePct,
    'Volume Finanziato (€)': s.volume,
    'Margine Netto (€)': s.margineNetto,
    'Durata Media (mesi)': s.durataMediaMesi,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(
      strutturaRows.length > 0 ? strutturaRows : [{ Messaggio: 'Nessun dato' }]
    ),
    'Per Struttura'
  );

  const finRows = analytics.byFinanziaria.map((f) => ({
    Finanziaria: f.finanziaria,
    'Pratiche Totali': f.pratiche,
    Registrate: f.registrate,
    'Quota Pratiche (%)': f.quotaPratichePct,
    'Volume Finanziato (€)': f.volume,
    'Tasso Medio (%)': f.tassoMedio,
    'Rem. Finanziamento (€)': f.margineFinanziamento,
    'Rem. Servizi (€)': f.margineServizi,
    'Sconto Push (€)': f.scontoPush,
    'Margine Netto (€)': f.margineNetto,
    'Margine Medio (€)': f.margineMedio,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(finRows.length > 0 ? finRows : [{ Messaggio: 'Nessun dato' }]),
    'Per Finanziaria'
  );

  const sellerRows = analytics.byVenditore.map((v) => ({
    Venditore: v.venditore,
    'Contratti Totali Venduto': v.contrattiTotaliVenduto,
    'Pratiche F&I': v.praticheFi,
    'Penetrazione F&I (%)': v.penetrazionePct,
    'Volume Finanziato (€)': v.volume,
    'Margine Netto (€)': v.margineNetto,
    'Margine Medio (€)': v.margineMedio,
    'Penetrazione Servizi (%)': v.penetrazioneServiziPct,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(sellerRows.length > 0 ? sellerRows : [{ Messaggio: 'Nessun dato' }]),
    'Per Venditore'
  );

  const monthRows = analytics.monthlySeries.map((m) => ({
    Mese: m.label,
    'Contratti Venduto': m.contrattiTotaliVenduto,
    'Pratiche F&I': m.praticheFi,
    'Finanziamenti Registrati': m.registrateFi,
    'Penetrazione (%)': m.penetrazionePct,
    'Volume Finanziato (€)': m.volumeFinanziato,
    'Margine Netto (€)': m.margineNetto,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(monthRows.length > 0 ? monthRows : [{ Messaggio: 'Nessun dato' }]),
    'Andamento Mensile'
  );

  const safePeriod = periodLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32);
  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `Report_FI_Venduto_${shortComp.replace(/\s+/g, '_')}_${safePeriod}_${stamp}.xlsx`);
}

export function exportFiFatturatoToExcel(
  company: BackOfficeSaleCompany,
  analytics: FiFatturatoAnalytics,
  periodLabel: string,
  subset: 'combinato' | 'finanziamenti' | 'insidea' = 'combinato'
): void {
  const wb = XLSX.utils.book_new();
  const shortComp = BO_SALE_COMPANY_META[company].shortLabel;

  if (subset === 'combinato' || subset === 'finanziamenti') {
    const liqRows = analytics.liquidazioniRows.map((r) => ({
      Protocollo: r.protocollo,
      'Data Liquidazione': formatFiDateIT(r.dataLiquidazione),
      'Nr. Contratto Finanziaria': r.numeroContrattoFinanziamento,
      'Nr. Contratto Vendita': r.sale.numeroContratto,
      Origine: r.isManuale ? 'Manuale fuori venduto' : 'Da Venduto',
      Cliente: r.sale.clienteNome,
      Venditore: r.sale.venditoreNome,
      Canale: getFiSaleSegmentLabel(r.sale),
      Veicolo: `${r.sale.marca} ${r.sale.modello}`.trim(),
      Targa: r.sale.targa || '',
      Telaio: r.sale.telaio || '',
      Finanziaria: r.finanziaria,
      Struttura: r.struttura,
      'Importo Atteso (€)': r.importoAttesoVenduto,
      'Importo Liquidato (€)': r.importoLiquidato,
      'Scostamento (€)': r.scostamentoImporto,
      'Rem. Finanziamento (€)': r.remunerazioneFinanziamento,
      'Rem. Servizi Finanziaria (€)': r.remunerazioneServizi,
      'Sconto Push (€)': r.scontoPush,
      'Margine Netto Finanziamento (€)': r.margineNettoFinanziamento,
      'Scadenza Principale': formatFiDateIT(r.scadenzaPrimaIso),
      'Tipo Valore Finale': r.valoreFinaleLabel || '',
      'Valore Finale (€)': r.valoreFinaleImporto || 0,
      'Scadenza 2° Periodo': formatFiDateIT(r.scadenzaSecondaIso),
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        liqRows.length > 0 ? liqRows : [{ Messaggio: 'Nessuna liquidazione registrata' }]
      ),
      'Liquidazioni Finanziamenti'
    );
  }

  if (subset === 'combinato' || subset === 'insidea') {
    const insideaRows = analytics.insideaRows.map((r) => ({
      Protocollo: r.protocollo,
      'Data Attivazione': formatFiDateIT(r.dataAttivazione),
      Origine: r.originLabel,
      'Nr. Contratto': r.practice.numeroContratto || '',
      Cliente: r.practice.clienteNome,
      Venditore: r.practice.venditoreNome,
      Veicolo: `${r.practice.marca} ${r.practice.modello}`.trim(),
      Targa: r.practice.targa || '',
      Polizze: r.polizzeSummary,
      'Fatturato Insidea (€)': r.totaleFatturato,
      'Provvigioni Nette Insidea (€)': r.totaleProvvigioni,
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(
        insideaRows.length > 0 ? insideaRows : [{ Messaggio: 'Nessuna pratica Insidea' }]
      ),
      'Fatturato Insidea'
    );
  }

  if (subset === 'combinato' || subset === 'finanziamenti') {
    const finRows = analytics.byFinanziaria.map((f) => ({
      Finanziaria: f.finanziaria,
      'Pratiche Liquidate': f.pratiche,
      'Quota Pratiche (%)': f.quotaPratichePct,
      'Volume Liquidato (€)': f.volume,
      'Rem. Finanziamento (€)': f.margineFinanziamento,
      'Rem. Servizi Finanziaria (€)': f.margineServizi,
      'Sconto Push (€)': f.scontoPush,
      'Margine Netto Finanziamenti (€)': f.margineNetto,
      'Margine Medio (€)': f.margineMedio,
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(finRows.length > 0 ? finRows : [{ Messaggio: 'Nessun dato' }]),
      'Riepilogo Finanziarie'
    );
  }

  if (subset === 'combinato') {
    const monthRows = analytics.monthlySeries.map((m) => ({
      Mese: m.label,
      'Pratiche Liquidate': m.praticheLiquidate,
      'Volume Liquidato (€)': m.volumeLiquidato,
      'Margine Finanziamenti (€)': m.margineFinanziamenti,
      'Pratiche Insidea': m.praticheInsidea,
      'Fatturato Insidea (€)': m.fatturatoInsidea,
      'Provvigioni Insidea (€)': m.provvigioniInsidea,
      'Totale Consolidato F&I (€)': m.totaleConsolidatoFi,
    }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(monthRows.length > 0 ? monthRows : [{ Messaggio: 'Nessun dato' }]),
      'Andamento Mensile'
    );
  }

  const safePeriod = periodLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32);
  const stamp = new Date().toISOString().slice(0, 10);
  const subsetTag =
    subset === 'finanziamenti' ? '_Liquidazioni' : subset === 'insidea' ? '_Insidea' : '';
  XLSX.writeFile(
    wb,
    `Report_FI_Fatturato${subsetTag}_${shortComp.replace(/\s+/g, '_')}_${safePeriod}_${stamp}.xlsx`
  );
}

// ============================================================================
// Stampa Executive PDF (A4 Orizzontale) — Venduto o Fatturato F&I
// ============================================================================

function safePdfText(v: unknown): string {
  if (v === null || v === undefined) return '-';
  return (
    String(v)
      .replace(/\s{2,}/g, ' ')
      .replace(/[’‘]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/[–—]/g, '-')
      .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
      .trim() || '-'
  );
}

function fmtEuroPdf(v: number): string {
  return `EUR ${new Intl.NumberFormat('it-IT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(v) ? v : 0)}`;
}

export function printFiAnalyticsPdf(params: {
  company: BackOfficeSaleCompany;
  scope: 'venduto' | 'fatturato';
  viewKind: 'report' | 'statistiche';
  periodLabel: string;
  analytics: FiFullAnalyticsResult;
  fatturatoSubset?: 'combinato' | 'finanziamenti' | 'insidea';
}): void {
  const { company, scope, viewKind, periodLabel, analytics, fatturatoSubset = 'combinato' } = params;
  const companyMeta = BO_SALE_COMPANY_META[company];
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 12;

  const drawHeader = (pageNum: number) => {
    doc.setFillColor(11, 31, 66);
    doc.rect(0, 0, pageW, 20, 'F');
    doc.setFillColor(176, 0, 20);
    doc.rect(0, 20, pageW, 1.2, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    const title =
      scope === 'venduto'
        ? `2a PIATTAFORMA F&I — ${viewKind === 'report' ? 'REPORT' : 'STATISTICHE'} VENDUTO`
        : `2a PIATTAFORMA F&I — ${viewKind === 'report' ? 'REPORT' : 'STATISTICHE'} FATTURATO & LIQUIDAZIONI`;
    doc.text(safePdfText(`${title} (${companyMeta.shortLabel})`), margin, 10);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(
      safePdfText(`Periodo: ${periodLabel}  |  Generato il ${new Date().toLocaleDateString('it-IT')}  |  Pag. ${pageNum}`),
      margin,
      16
    );
  };

  let pageNum = 1;
  drawHeader(pageNum);
  let y = 27;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > pageH - 12) {
      doc.addPage();
      pageNum += 1;
      drawHeader(pageNum);
      y = 27;
    }
  };

  // KPI Summary Strip
  const kpiBoxes =
    scope === 'venduto'
      ? [
          {
            label: 'Pratiche F&I / Penetrazione',
            value: `${analytics.venduto.kpis.praticheFiTotali} (${analytics.venduto.kpis.penetrazioneFiPct.toFixed(1)}%)`,
          },
          {
            label: 'Registrate / Da Registrare',
            value: `${analytics.venduto.kpis.praticheRegistrate} / ${analytics.venduto.kpis.praticheDaRegistrare}`,
          },
          {
            label: 'Volume Finanziato',
            value: fmtEuroPdf(analytics.venduto.kpis.volumeFinanziatoTotale),
          },
          {
            label: 'Margine Netto Stimato',
            value: fmtEuroPdf(analytics.venduto.kpis.margineNettoTotale),
          },
        ]
      : [
          {
            label: 'Pratiche Liquidate',
            value: `${analytics.fatturato.kpis.praticheLiquidate} (Backlog: ${analytics.fatturato.backlogDaLiquidareCount})`,
          },
          {
            label: 'Capitale Liquidato',
            value: fmtEuroPdf(analytics.fatturato.kpis.volumeLiquidatoTotale),
          },
          {
            label: 'Margine Finanziamenti',
            value: fmtEuroPdf(analytics.fatturato.kpis.margineNettoFinanziamentiTot),
          },
          {
            label: 'Consolidato F&I + Insidea',
            value: fmtEuroPdf(analytics.fatturato.kpis.totaleConsolidatoFi),
          },
        ];

  const boxW = (pageW - margin * 2 - 9) / 4;
  kpiBoxes.forEach((box, idx) => {
    const bx = margin + idx * (boxW + 3);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(bx, y, boxW, 14, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(safePdfText(box.label), bx + 3, y + 5);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(11, 31, 66);
    doc.text(safePdfText(box.value), bx + 3, y + 11.2);
  });
  y += 20;

  // Table Helper
  const drawTable = (
    sectionTitle: string,
    headers: { label: string; width: number; align?: 'left' | 'right' }[],
    rows: string[][]
  ) => {
    ensureSpace(18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(11, 31, 66);
    doc.text(safePdfText(sectionTitle), margin, y);
    y += 4;

    const drawHeadRow = () => {
      doc.setFillColor(241, 245, 249);
      doc.rect(margin, y, pageW - margin * 2, 6.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.3);
      doc.setTextColor(15, 23, 42);
      let cx = margin + 1.5;
      headers.forEach((h) => {
        const tx = h.align === 'right' ? cx + h.width - 3 : cx;
        doc.text(safePdfText(h.label), tx, y + 4.4, { align: h.align || 'left' });
        cx += h.width;
      });
      y += 6.5;
    };

    drawHeadRow();
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);

    if (rows.length === 0) {
      doc.setTextColor(100, 116, 139);
      doc.text('Nessun dato presente nel periodo selezionato.', margin + 2, y + 5);
      y += 9;
      return;
    }

    rows.forEach((cells, rIdx) => {
      if (y + 6 > pageH - 12) {
        doc.addPage();
        pageNum += 1;
        drawHeader(pageNum);
        y = 27;
        drawHeadRow();
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.2);
      }
      if (rIdx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y, pageW - margin * 2, 5.8, 'F');
      }
      doc.setTextColor(15, 23, 42);
      let cx = margin + 1.5;
      headers.forEach((h, cIdx) => {
        const raw = safePdfText(cells[cIdx] ?? '-');
        const trimmed = raw.length > 34 ? `${raw.slice(0, 32)}..` : raw;
        const tx = h.align === 'right' ? cx + h.width - 3 : cx;
        doc.text(trimmed, tx, y + 4.1, { align: h.align || 'left' });
        cx += h.width;
      });
      y += 5.8;
    });
    y += 6;
  };

  if (scope === 'venduto') {
    if (viewKind === 'report') {
      drawTable(
        `Elenco Pratiche Venduto F&I (${analytics.venduto.rows.length})`,
        [
          { label: 'Data', width: 20 },
          { label: 'Contratto', width: 24 },
          { label: 'Cliente', width: 42 },
          { label: 'Venditore', width: 28 },
          { label: 'Veicolo', width: 38 },
          { label: 'Finanziaria', width: 30 },
          { label: 'Struttura', width: 24 },
          { label: 'Importo', width: 24, align: 'right' },
          { label: 'Margine Netto', width: 24, align: 'right' },
          { label: 'Stato', width: 19 },
        ],
        analytics.venduto.rows.map((r) => [
          formatFiDateIT(r.dataContratto),
          r.sale.numeroContratto,
          r.sale.clienteNome,
          r.sale.venditoreNome,
          `${r.sale.marca} ${r.sale.modello}`,
          r.finanziaria,
          r.struttura,
          fmtEuroPdf(r.importoFinanziato),
          fmtEuroPdf(r.margineNetto),
          r.isLiquidato ? 'Liquidata' : r.isRegistrato ? 'Registrato' : 'Da reg.',
        ])
      );
    } else {
      drawTable(
        'Statistiche Venduto per Finanziaria',
        [
          { label: 'Finanziaria', width: 58 },
          { label: 'Pratiche', width: 22, align: 'right' },
          { label: 'Quota %', width: 22, align: 'right' },
          { label: 'Volume Finanziato', width: 40, align: 'right' },
          { label: 'Rem. Finanziamento', width: 38, align: 'right' },
          { label: 'Rem. Servizi', width: 33, align: 'right' },
          { label: 'Margine Netto', width: 32, align: 'right' },
          { label: 'Margine Medio', width: 28, align: 'right' },
        ],
        analytics.venduto.byFinanziaria.map((f) => [
          f.finanziaria,
          String(f.pratiche),
          `${f.quotaPratichePct.toFixed(1)}%`,
          fmtEuroPdf(f.volume),
          fmtEuroPdf(f.margineFinanziamento),
          fmtEuroPdf(f.margineServizi),
          fmtEuroPdf(f.margineNetto),
          fmtEuroPdf(f.margineMedio),
        ])
      );
      drawTable(
        'Classifica Venditori — Penetrazione F&I su Venduto',
        [
          { label: 'Venditore', width: 64 },
          { label: 'Contr. Tot.', width: 24, align: 'right' },
          { label: 'Pratiche F&I', width: 24, align: 'right' },
          { label: 'Penetr. %', width: 24, align: 'right' },
          { label: 'Volume Finanziato', width: 42, align: 'right' },
          { label: 'Margine Netto', width: 38, align: 'right' },
          { label: 'Margine Medio', width: 32, align: 'right' },
          { label: 'Servizi %', width: 25, align: 'right' },
        ],
        analytics.venduto.byVenditore.map((v) => [
          v.venditore,
          String(v.contrattiTotaliVenduto),
          String(v.praticheFi),
          `${v.penetrazionePct.toFixed(1)}%`,
          fmtEuroPdf(v.volume),
          fmtEuroPdf(v.margineNetto),
          fmtEuroPdf(v.margineMedio),
          `${v.penetrazioneServiziPct.toFixed(1)}%`,
        ])
      );
    }
  } else {
    if (viewKind === 'report') {
      if (fatturatoSubset === 'combinato' || fatturatoSubset === 'finanziamenti') {
        drawTable(
          `Elenco Liquidazioni Finanziamenti (${analytics.fatturato.liquidazioniRows.length})`,
          [
            { label: 'Protocollo', width: 26 },
            { label: 'Data Liq.', width: 20 },
            { label: 'Cliente', width: 42 },
            { label: 'Finanziaria', width: 30 },
            { label: 'Struttura', width: 24 },
            { label: 'Atteso', width: 25, align: 'right' },
            { label: 'Liquidato', width: 25, align: 'right' },
            { label: 'Delta', width: 22, align: 'right' },
            { label: 'Margine Fin.', width: 27, align: 'right' },
            { label: 'Scadenza', width: 32 },
          ],
          analytics.fatturato.liquidazioniRows.map((r) => [
            r.protocollo,
            formatFiDateIT(r.dataLiquidazione),
            r.sale.clienteNome,
            r.finanziaria,
            r.struttura,
            fmtEuroPdf(r.importoAttesoVenduto),
            fmtEuroPdf(r.importoLiquidato),
            fmtEuroPdf(r.scostamentoImporto),
            fmtEuroPdf(r.margineNettoFinanziamento),
            r.scadenzaPrimaIso ? formatFiDateIT(r.scadenzaPrimaIso) : '-',
          ])
        );
      }

      if (
        (fatturatoSubset === 'combinato' || fatturatoSubset === 'insidea') &&
        (analytics.fatturato.insideaRows.length > 0 || fatturatoSubset === 'insidea')
      ) {
        drawTable(
          `Registro Attivazioni & Provvigioni Insidea (${analytics.fatturato.insideaRows.length})`,
          [
            { label: 'Protocollo', width: 28 },
            { label: 'Data Attiv.', width: 22 },
            { label: 'Origine', width: 34 },
            { label: 'Cliente', width: 48 },
            { label: 'Polizze', width: 77 },
            { label: 'Fatturato', width: 32, align: 'right' },
            { label: 'Provvigioni', width: 32, align: 'right' },
          ],
          analytics.fatturato.insideaRows.map((r) => [
            r.protocollo,
            formatFiDateIT(r.dataAttivazione),
            r.originLabel,
            r.practice.clienteNome,
            r.polizzeSummary,
            fmtEuroPdf(r.totaleFatturato),
            fmtEuroPdf(r.totaleProvvigioni),
          ])
        );
      }
    } else {
      drawTable(
        'Statistiche Fatturato Liquidazioni per Finanziaria',
        [
          { label: 'Finanziaria', width: 58 },
          { label: 'Liquidate', width: 22, align: 'right' },
          { label: 'Quota %', width: 22, align: 'right' },
          { label: 'Capitale Liquidato', width: 40, align: 'right' },
          { label: 'Rem. Finanziamento', width: 38, align: 'right' },
          { label: 'Servizi Fin.', width: 33, align: 'right' },
          { label: 'Margine Netto', width: 32, align: 'right' },
          { label: 'Margine Medio', width: 28, align: 'right' },
        ],
        analytics.fatturato.byFinanziaria.map((f) => [
          f.finanziaria,
          String(f.pratiche),
          `${f.quotaPratichePct.toFixed(1)}%`,
          fmtEuroPdf(f.volume),
          fmtEuroPdf(f.margineFinanziamento),
          fmtEuroPdf(f.margineServizi),
          fmtEuroPdf(f.margineNetto),
          fmtEuroPdf(f.margineMedio),
        ])
      );

      if (analytics.fatturato.insideaByPolicyType.length > 0) {
        drawTable(
          'Statistiche Polizze Insidea per Tipologia',
          [
            { label: 'Tipologia Polizza', width: 85 },
            { label: 'Righe Attive', width: 35, align: 'right' },
            { label: 'Omaggio 1-4 (0% provv.)', width: 45, align: 'right' },
            { label: 'Fatturato Insidea', width: 54, align: 'right' },
            { label: 'Provvigioni Nette', width: 54, align: 'right' },
          ],
          analytics.fatturato.insideaByPolicyType.map((p) => [
            p.label,
            String(p.righeCount),
            String(p.righeOmaggioSenzaProvv),
            fmtEuroPdf(p.fatturato),
            fmtEuroPdf(p.provvigioni),
          ])
        );
      }
    }
  }

  const stamp = new Date().toISOString().slice(0, 10);
  const subSuffix =
    scope === 'fatturato' && viewKind === 'report' && fatturatoSubset !== 'combinato'
      ? `_${fatturatoSubset === 'finanziamenti' ? 'Liquidazioni' : 'Insidea'}`
      : '';
  doc.save(
    `FI_${viewKind === 'report' ? 'Report' : 'Statistiche'}_${scope === 'venduto' ? 'Venduto' : 'Fatturato'}${subSuffix}_${companyMeta.shortLabel.replace(/\s+/g, '_')}_${stamp}.pdf`
  );
}

// ============================================================================
// REPORT SPECIALE 1 — VENDUTO PER VENDITORE DIVISO PER MESE
// (MARGINE NETTO GIÀ DETRATTI SCONTI PUSH — NO CONTANTISTI, SOLO RATEALE/LEASING/NOLEGGIO)
// ============================================================================

export interface FiSellerMonthCell {
  pratiche: number;
  volume: number;
  scontoPush: number;
  margineNetto: number;
}

export interface FiSellerMonthlyMatrixRow {
  venditore: string;
  months: Record<string, FiSellerMonthCell>; // '01'..'12'
  ytdPratiche: number;
  ytdVolume: number;
  ytdScontoPush: number;
  ytdMargineNetto: number;
  totalePratiche: number;
  totaleVolume: number;
  totaleScontoPush: number;
  totaleMargineNetto: number;
  margineMedio: number;
}

export interface FiSellerMonthlyReport {
  year: number;
  ytdCutoffMonth: string; // '01'..'12'
  ytdCutoffLabel: string; // e.g. 'Gen–Apr'
  rows: FiSellerMonthlyMatrixRow[];
  monthlyTotals: Record<string, FiSellerMonthCell>;
  grandTotal: {
    ytdPratiche: number;
    ytdVolume: number;
    ytdScontoPush: number;
    ytdMargineNetto: number;
    pratiche: number;
    volume: number;
    scontoPush: number;
    margineNetto: number;
    margineMedio: number;
  };
}

function normalizeCutoffMonth(month?: string): string {
  if (month && /^(0[1-9]|1[0-2])$/.test(month)) return month;
  return '12';
}

function formatYtdRangeLabel(cutoffMonth: string): string {
  if (cutoffMonth === '01') return 'Gen';
  return `Gen–${FI_MONTH_SHORT_IT[cutoffMonth] || 'Dic'}`;
}

function createEmptyMonthCell(): FiSellerMonthCell {
  return { pratiche: 0, volume: 0, scontoPush: 0, margineNetto: 0 };
}

function getSaleYearMonth(s: BackOfficeSaleDoc): { year: number; month: string } | null {
  const ym =
    s.meseCompetenza && /^\d{4}-\d{2}$/.test(s.meseCompetenza)
      ? s.meseCompetenza
      : s.dataContratto && /^\d{4}-\d{2}/.test(s.dataContratto)
        ? s.dataContratto.slice(0, 7)
        : '';
  if (!ym) return null;
  const year = Number(ym.slice(0, 4));
  const month = ym.slice(5, 7);
  if (!Number.isFinite(year) || !/^(0[1-9]|1[0-2])$/.test(month)) return null;
  return { year, month };
}

function matchesNonPeriodFiFilters(
  s: BackOfficeSaleDoc,
  filters: FiAnalyticsFilters,
  includeChannelFilter = true
): boolean {
  if (includeChannelFilter && !matchesFiCanaleFilter(s, filters.canale)) {
    return false;
  }
  if (filters.finanziaria !== 'ALL' && getSaleFinanziariaLabel(s) !== filters.finanziaria) {
    return false;
  }
  if (filters.struttura !== 'ALL' && getSaleStrutturaKey(s) !== filters.struttura) {
    return false;
  }
  if (filters.venditore !== 'ALL' && (s.venditoreNome || '').trim() !== filters.venditore) {
    return false;
  }
  if (filters.sede !== 'ALL' && (s.sede || '').trim() !== filters.sede) {
    return false;
  }
  if (filters.statoRegistrazioneVenduto === 'REGISTRATO' && !isFiFinancingRegistered(s)) {
    return false;
  }
  if (filters.statoRegistrazioneVenduto === 'DA_REGISTRARE' && isFiFinancingRegistered(s)) {
    return false;
  }
  const q = filters.search.trim().toLowerCase();
  if (q) {
    const hay = [
      s.numeroContratto,
      s.clienteNome,
      s.venditoreNome,
      s.marca,
      s.modello,
      s.targa,
      s.telaio,
      s.fiFinanziaria,
      s.finanziaria,
      s.fiProdotto,
      s.fiTariffa,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

function matchesBaseVehicleFilters(s: BackOfficeSaleDoc, filters: FiAnalyticsFilters): boolean {
  if (!matchesFiCanaleFilter(s, filters.canale)) return false;
  if (filters.venditore !== 'ALL' && (s.venditoreNome || '').trim() !== filters.venditore) {
    return false;
  }
  if (filters.sede !== 'ALL' && (s.sede || '').trim() !== filters.sede) return false;
  const q = filters.search.trim().toLowerCase();
  if (q) {
    const hay = [
      s.numeroContratto,
      s.clienteNome,
      s.venditoreNome,
      s.marca,
      s.modello,
      s.targa,
      s.telaio,
      s.fiFinanziaria,
      s.finanziaria,
      s.fiProdotto,
      s.fiTariffa,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

export function computeFiSellerMonthlyReport(
  sales: BackOfficeSaleDoc[],
  year: number,
  filters: FiAnalyticsFilters,
  ytdCutoffMonth = '12'
): FiSellerMonthlyReport {
  const cutoff = normalizeCutoffMonth(ytdCutoffMonth);
  const cutoffNum = Number(cutoff);
  const ytdCutoffLabel = formatYtdRangeLabel(cutoff);

  const sellerMap = new Map<
    string,
    {
      months: Record<string, FiSellerMonthCell>;
      ytdPratiche: number;
      ytdVolume: number;
      ytdScontoPush: number;
      ytdMargineNetto: number;
      totalePratiche: number;
      totaleVolume: number;
      totaleScontoPush: number;
      totaleMargineNetto: number;
    }
  >();

  const monthlyTotals: Record<string, FiSellerMonthCell> = {};
  for (const m of FI_MONTH_CODES) {
    monthlyTotals[m] = createEmptyMonthCell();
  }

  let grandYtdPratiche = 0;
  let grandYtdVolume = 0;
  let grandYtdPush = 0;
  let grandYtdMargine = 0;
  let grandPratiche = 0;
  let grandVolume = 0;
  let grandPush = 0;
  let grandMargine = 0;

  for (const s of sales) {
    // Escludi annullate, storni, auto-immatricolazioni, liquidazioni manuali fuori venduto e CONTANTI
    if (
      s.statoPratica === 'ANNULLATA' ||
      isStornoContract(s) ||
      isContractReversed(s) ||
      isAutoImmatricolazione(s) ||
      isManualImmatricolazione(s) ||
      isManualFiLiquidazione(s) ||
      !isFiPaymentMethod(s.modalitaPagamento)
    ) {
      continue;
    }

    const ym = getSaleYearMonth(s);
    if (!ym || ym.year !== year) continue;
    if (!matchesNonPeriodFiFilters(s, filters, true)) continue;

    const venditore = (s.venditoreNome || '').trim() || 'Non assegnato';
    let entry = sellerMap.get(venditore);
    if (!entry) {
      const months: Record<string, FiSellerMonthCell> = {};
      for (const m of FI_MONTH_CODES) months[m] = createEmptyMonthCell();
      entry = {
        months,
        ytdPratiche: 0,
        ytdVolume: 0,
        ytdScontoPush: 0,
        ytdMargineNetto: 0,
        totalePratiche: 0,
        totaleVolume: 0,
        totaleScontoPush: 0,
        totaleMargineNetto: 0,
      };
      sellerMap.set(venditore, entry);
    }

    const mn = computeFiMargineNettoPratica(s);
    const volume = s.fiCapitaleFinanziato || s.fiImportoDaLiquidare || s.fiImportoFinanziato || 0;
    const isInYtd = Number(ym.month) <= cutoffNum;

    const cell = entry.months[ym.month];
    cell.pratiche += 1;
    cell.volume = roundCurrency(cell.volume + volume);
    cell.scontoPush = roundCurrency(cell.scontoPush + mn.scontoPush);
    cell.margineNetto = roundCurrency(cell.margineNetto + mn.margineNetto);

    if (isInYtd) {
      entry.ytdPratiche += 1;
      entry.ytdVolume = roundCurrency(entry.ytdVolume + volume);
      entry.ytdScontoPush = roundCurrency(entry.ytdScontoPush + mn.scontoPush);
      entry.ytdMargineNetto = roundCurrency(entry.ytdMargineNetto + mn.margineNetto);

      grandYtdPratiche += 1;
      grandYtdVolume = roundCurrency(grandYtdVolume + volume);
      grandYtdPush = roundCurrency(grandYtdPush + mn.scontoPush);
      grandYtdMargine = roundCurrency(grandYtdMargine + mn.margineNetto);
    }

    entry.totalePratiche += 1;
    entry.totaleVolume = roundCurrency(entry.totaleVolume + volume);
    entry.totaleScontoPush = roundCurrency(entry.totaleScontoPush + mn.scontoPush);
    entry.totaleMargineNetto = roundCurrency(entry.totaleMargineNetto + mn.margineNetto);

    const mt = monthlyTotals[ym.month];
    mt.pratiche += 1;
    mt.volume = roundCurrency(mt.volume + volume);
    mt.scontoPush = roundCurrency(mt.scontoPush + mn.scontoPush);
    mt.margineNetto = roundCurrency(mt.margineNetto + mn.margineNetto);

    grandPratiche += 1;
    grandVolume = roundCurrency(grandVolume + volume);
    grandPush = roundCurrency(grandPush + mn.scontoPush);
    grandMargine = roundCurrency(grandMargine + mn.margineNetto);
  }

  const rows: FiSellerMonthlyMatrixRow[] = Array.from(sellerMap.entries())
    .map(([venditore, v]) => ({
      venditore,
      months: v.months,
      ytdPratiche: v.ytdPratiche,
      ytdVolume: v.ytdVolume,
      ytdScontoPush: v.ytdScontoPush,
      ytdMargineNetto: v.ytdMargineNetto,
      totalePratiche: v.totalePratiche,
      totaleVolume: v.totaleVolume,
      totaleScontoPush: v.totaleScontoPush,
      totaleMargineNetto: v.totaleMargineNetto,
      margineMedio: v.totalePratiche > 0 ? roundCurrency(v.totaleMargineNetto / v.totalePratiche) : 0,
    }))
    .sort((a, b) => b.totaleMargineNetto - a.totaleMargineNetto || b.totalePratiche - a.totalePratiche);

  return {
    year,
    ytdCutoffMonth: cutoff,
    ytdCutoffLabel,
    rows,
    monthlyTotals,
    grandTotal: {
      ytdPratiche: grandYtdPratiche,
      ytdVolume: grandYtdVolume,
      ytdScontoPush: grandYtdPush,
      ytdMargineNetto: grandYtdMargine,
      pratiche: grandPratiche,
      volume: grandVolume,
      scontoPush: grandPush,
      margineNetto: grandMargine,
      margineMedio: grandPratiche > 0 ? roundCurrency(grandMargine / grandPratiche) : 0,
    },
  };
}

export function exportFiSellerMonthlyToExcel(
  company: BackOfficeSaleCompany,
  report: FiSellerMonthlyReport
): void {
  const wb = XLSX.utils.book_new();
  const compMeta = BO_SALE_COMPANY_META[company];
  const ytdCol = `Prog. ${report.ytdCutoffLabel} (€)`;
  const ytdPratCol = `Prog. ${report.ytdCutoffLabel} Prat.`;

  const marginRows = report.rows.map((r) => {
    const out: Record<string, string | number> = { Venditore: r.venditore };
    for (const m of FI_MONTH_CODES) {
      out[FI_MONTH_SHORT_IT[m]] = roundCurrency(r.months[m].margineNetto);
    }
    out[ytdCol] = roundCurrency(r.ytdMargineNetto);
    out['Pratiche F&I'] = r.totalePratiche;
    out['Sconti Push Detratti (€)'] = roundCurrency(r.totaleScontoPush);
    out['Totale Margine Netto (€)'] = roundCurrency(r.totaleMargineNetto);
    out['Margine Medio (€)'] = roundCurrency(r.margineMedio);
    return out;
  });

  const totMarginRow: Record<string, string | number> = { Venditore: 'TOTALE MENSILE' };
  for (const m of FI_MONTH_CODES) {
    totMarginRow[FI_MONTH_SHORT_IT[m]] = roundCurrency(report.monthlyTotals[m].margineNetto);
  }
  totMarginRow[ytdCol] = roundCurrency(report.grandTotal.ytdMargineNetto);
  totMarginRow['Pratiche F&I'] = report.grandTotal.pratiche;
  totMarginRow['Sconti Push Detratti (€)'] = roundCurrency(report.grandTotal.scontoPush);
  totMarginRow['Totale Margine Netto (€)'] = roundCurrency(report.grandTotal.margineNetto);
  totMarginRow['Margine Medio (€)'] = roundCurrency(report.grandTotal.margineMedio);
  marginRows.push(totMarginRow);

  const wsMarg = XLSX.utils.json_to_sheet(marginRows);
  XLSX.utils.book_append_sheet(wb, wsMarg, `Margine_Netto_${report.year}`);

  const pratRows = report.rows.map((r) => {
    const out: Record<string, string | number> = { Venditore: r.venditore };
    for (const m of FI_MONTH_CODES) {
      out[FI_MONTH_SHORT_IT[m]] = r.months[m].pratiche;
    }
    out[ytdPratCol] = r.ytdPratiche;
    out['Totale Pratiche F&I'] = r.totalePratiche;
    out['Volume Finanziato (€)'] = roundCurrency(r.totaleVolume);
    out['Totale Margine Netto (€)'] = roundCurrency(r.totaleMargineNetto);
    return out;
  });
  const totPratRow: Record<string, string | number> = { Venditore: 'TOTALE MENSILE' };
  for (const m of FI_MONTH_CODES) {
    totPratRow[FI_MONTH_SHORT_IT[m]] = report.monthlyTotals[m].pratiche;
  }
  totPratRow[ytdPratCol] = report.grandTotal.ytdPratiche;
  totPratRow['Totale Pratiche F&I'] = report.grandTotal.pratiche;
  totPratRow['Volume Finanziato (€)'] = roundCurrency(report.grandTotal.volume);
  totPratRow['Totale Margine Netto (€)'] = roundCurrency(report.grandTotal.margineNetto);
  pratRows.push(totPratRow);

  const wsPrat = XLSX.utils.json_to_sheet(pratRows);
  XLSX.utils.book_append_sheet(wb, wsPrat, `Pratiche_FI_${report.year}`);

  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(
    wb,
    `FI_Venduto_Venditore_Mese_${report.year}_${compMeta.shortLabel.replace(/\s+/g, '_')}_${stamp}.xlsx`
  );
}

export function printFiSellerMonthlyPdf(
  company: BackOfficeSaleCompany,
  report: FiSellerMonthlyReport,
  operatorName: string
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const compMeta = BO_SALE_COMPANY_META[company];
  const marginX = 8;
  const pageW = 297;
  const contentW = pageW - marginX * 2;
  let y = 12;

  const drawHeader = () => {
    doc.setFillColor(11, 31, 66);
    doc.rect(0, 0, pageW, 20, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.text(
      `VENDUTO F&I PER VENDITORE / MESE (${report.year}) — ${compMeta.shortLabel.toUpperCase()}`,
      marginX,
      9
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.text(
      `Margine Netto F&I già detratti Sconti Push · Progressivo: ${report.ytdCutoffLabel} · Solo Rateale / Leasing / Noleggio · Operatore: ${operatorName}`,
      marginX,
      15.5
    );
    y = 26;
  };

  drawHeader();

  // Columns: Venditore (34) + 12 mesi * 15 (180) + Prog (19) + Prat (11) + Push (16) + Totale (21) = 281mm
  const cols: { label: string; width: number; align: 'left' | 'right' }[] = [
    { label: 'Venditore', width: 34, align: 'left' },
    ...FI_MONTH_CODES.map((m) => ({
      label: FI_MONTH_SHORT_IT[m],
      width: 15,
      align: 'right' as const,
    })),
    { label: `Prog. ${report.ytdCutoffLabel}`, width: 19, align: 'right' },
    { label: 'Pr.', width: 11, align: 'right' },
    { label: 'Push', width: 16, align: 'right' },
    { label: 'Tot. Netto', width: 21, align: 'right' },
  ];

  const drawTableHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(marginX, y, contentW, 6.5, 'F');
    doc.setTextColor(51, 65, 85);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    let x = marginX;
    for (const c of cols) {
      const tx = c.align === 'right' ? x + c.width - 1.1 : x + 1.1;
      doc.text(c.label, tx, y + 4.3, { align: c.align });
      x += c.width;
    }
    y += 7;
  };

  const fmtCompact = (v: number) =>
    v === 0
      ? '-'
      : new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 }).format(Math.round(v));

  drawTableHeader();

  report.rows.forEach((row, idx) => {
    if (y > 192) {
      doc.addPage();
      drawHeader();
      drawTableHeader();
    }
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, y - 0.3, contentW, 6, 'F');
    }
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    const values = [
      row.venditore,
      ...FI_MONTH_CODES.map((m) => fmtCompact(row.months[m].margineNetto)),
      fmtCompact(row.ytdMargineNetto),
      String(row.totalePratiche),
      fmtCompact(row.totaleScontoPush),
      fmtCompact(row.totaleMargineNetto),
    ];
    let x = marginX;
    values.forEach((val, ci) => {
      const c = cols[ci];
      if (ci === 0 || ci === values.length - 1 || ci === values.length - 4) {
        doc.setFont('helvetica', 'bold');
      } else {
        doc.setFont('helvetica', 'normal');
      }
      const tx = c.align === 'right' ? x + c.width - 1.1 : x + 1.1;
      doc.text(doc.splitTextToSize(val, c.width - 1.8)[0] || '', tx, y + 3.8, { align: c.align });
      x += c.width;
    });
    y += 6;
  });

  // Grand Total row
  if (y > 192) {
    doc.addPage();
    drawHeader();
    drawTableHeader();
  }
  doc.setFillColor(11, 31, 66);
  doc.rect(marginX, y, contentW, 7, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  const totValues = [
    'TOTALE MENSILE (€)',
    ...FI_MONTH_CODES.map((m) => fmtCompact(report.monthlyTotals[m].margineNetto)),
    fmtCompact(report.grandTotal.ytdMargineNetto),
    String(report.grandTotal.pratiche),
    fmtCompact(report.grandTotal.scontoPush),
    fmtCompact(report.grandTotal.margineNetto),
  ];
  let x = marginX;
  totValues.forEach((val, ci) => {
    const c = cols[ci];
    const tx = c.align === 'right' ? x + c.width - 1.1 : x + 1.1;
    doc.text(val, tx, y + 4.6, { align: c.align });
    x += c.width;
  });

  const stamp = new Date().toISOString().slice(0, 10);
  doc.save(`FI_Venduto_Venditore_Mese_${report.year}_${compMeta.shortLabel.replace(/\s+/g, '_')}_${stamp}.pdf`);
}

// ============================================================================
// REPORT SPECIALE 2 — VENDUTO TOTALE MESE PER SEGMENTO VS ANNO PRECEDENTE
// (NUOVO / KM ZERO / IMPERDIBILI / STOCK LOCATOR / USATO + PROGRESSIVO ALLA DATA YTD)
// ============================================================================

export interface FiSegmentComparisonCell {
  curPratiche: number;
  prevPratiche: number;
  deltaPratiche: number;
  deltaPratichePct: number | null;
  curMargine: number;
  prevMargine: number;
  deltaMargine: number;
  deltaMarginePct: number | null;
}

export interface FiMonthlyChannelComparisonRow {
  month: string; // '01'..'12'
  label: string; // 'Gennaio'..'Dicembre'
  shortLabel: string; // 'Gen'..'Dic'
  segments: Record<FiVendutoSegmentKey, FiSegmentComparisonCell>;
  total: FiSegmentComparisonCell;
  cumulative: FiSegmentComparisonCell; // Progressivo cumulato Gen..mese vs Gen..mese anno prec.
}

export interface FiSegmentAnnualSummaryRow {
  key: FiVendutoSegmentKey;
  label: string;
  cell: FiSegmentComparisonCell;
}

export type FiPrevYearSourceKind = 'MANUAL' | 'EXCEL' | 'LIVE_ARCHIVE' | 'EMPTY';

export interface FiMonthlyChannelComparisonReport {
  year: number;
  prevYear: number;
  ytdCutoffMonth: string; // '01'..'12'
  ytdCutoffLabel: string; // e.g. 'Gen–Apr'
  prevYearSource: FiPrevYearSourceKind;
  prevYearSourceLabel: string;
  prevYearFileName: string;
  prevYearNote: string;
  includeNoleggioLt: boolean;
  visibleSegments: FiVendutoSegmentKey[];
  months: FiMonthlyChannelComparisonRow[];
  ytdSegmentSummary: FiSegmentAnnualSummaryRow[];
  ytdGrandTotal: FiSegmentComparisonCell;
  segmentSummary: FiSegmentAnnualSummaryRow[];
  grandTotal: FiSegmentComparisonCell;
}

function buildComparisonCell(
  curPratiche: number,
  prevPratiche: number,
  curMargine: number,
  prevMargine: number
): FiSegmentComparisonCell {
  const deltaPratiche = curPratiche - prevPratiche;
  const deltaPratichePct =
    prevPratiche > 0 ? Math.round((deltaPratiche / prevPratiche) * 1000) / 10 : null;
  const deltaMargine = roundCurrency(curMargine - prevMargine);
  const deltaMarginePct =
    Math.abs(prevMargine) > 0.01
      ? Math.round((deltaMargine / Math.abs(prevMargine)) * 1000) / 10
      : null;

  return {
    curPratiche,
    prevPratiche,
    deltaPratiche,
    deltaPratichePct,
    curMargine: roundCurrency(curMargine),
    prevMargine: roundCurrency(prevMargine),
    deltaMargine,
    deltaMarginePct,
  };
}

function readHistoricalEntryMetric(
  entry: BackOfficeFiHistoricalMonthEntry,
  seg: FiVendutoSegmentKey
): { pratiche: number; margine: number } {
  switch (seg) {
    case 'NUOVO':
      return { pratiche: entry.nuovoPratiche, margine: entry.nuovoMargine };
    case 'KM0':
      return { pratiche: entry.km0Pratiche, margine: entry.km0Margine };
    case 'IMPERDIBILI':
      return { pratiche: entry.imperdibiliPratiche, margine: entry.imperdibiliMargine };
    case 'STOCK_LOCATOR':
      return { pratiche: entry.stockLocatorPratiche, margine: entry.stockLocatorMargine };
    case 'USATO':
      return { pratiche: entry.usatoPratiche, margine: entry.usatoMargine };
    case 'NOLEGGIO_LT':
      return { pratiche: entry.noleggioLtPratiche, margine: entry.noleggioLtMargine };
  }
}

export function computeFiMonthlyChannelComparison(
  sales: BackOfficeSaleDoc[],
  year: number,
  prevYearHistoricalDoc: BackOfficeFiHistoricalVendutoDoc | null,
  filters: FiAnalyticsFilters,
  ytdCutoffMonth = '12',
  company?: BackOfficeSaleCompany
): FiMonthlyChannelComparisonReport {
  const prevYear = year - 1;
  const cutoff = normalizeCutoffMonth(ytdCutoffMonth);
  const cutoffNum = Number(cutoff);
  const ytdCutoffLabel = formatYtdRangeLabel(cutoff);
  const resolvedCompany: BackOfficeSaleCompany =
    company || prevYearHistoricalDoc?.company || sales[0]?.company || 'PALMUCCI SPA';
  const isNuova4m = resolvedCompany === 'NUOVA 4M SRL';
  const allSegKeys = FI_VENDUTO_ALL_SEGMENTS.map((s) => s.key);

  const curBuckets: Record<string, Record<FiVendutoSegmentKey, { pratiche: number; margine: number }>> = {};
  const prevLiveBuckets: Record<string, Record<FiVendutoSegmentKey, { pratiche: number; margine: number }>> = {};

  for (const m of FI_MONTH_CODES) {
    curBuckets[m] = {} as Record<FiVendutoSegmentKey, { pratiche: number; margine: number }>;
    prevLiveBuckets[m] = {} as Record<FiVendutoSegmentKey, { pratiche: number; margine: number }>;
    for (const seg of allSegKeys) {
      curBuckets[m][seg] = { pratiche: 0, margine: 0 };
      prevLiveBuckets[m][seg] = { pratiche: 0, margine: 0 };
    }
  }

  let hasLivePrevData = false;

  for (const s of sales) {
    if (
      s.statoPratica === 'ANNULLATA' ||
      isStornoContract(s) ||
      isContractReversed(s) ||
      isAutoImmatricolazione(s) ||
      isManualImmatricolazione(s) ||
      isManualFiLiquidazione(s) ||
      !isFiPaymentMethod(s.modalitaPagamento)
    ) {
      continue;
    }

    const ym = getSaleYearMonth(s);
    if (!ym) continue;
    if (ym.year !== year && ym.year !== prevYear) continue;
    if (!matchesNonPeriodFiFilters(s, filters, false)) continue;

    const seg = classifyFiSaleSegment(s);
    const mn = computeFiMargineNettoPratica(s);

    if (ym.year === year) {
      curBuckets[ym.month][seg].pratiche += 1;
      curBuckets[ym.month][seg].margine = roundCurrency(
        curBuckets[ym.month][seg].margine + mn.margineNetto
      );
    } else if (ym.year === prevYear) {
      hasLivePrevData = true;
      prevLiveBuckets[ym.month][seg].pratiche += 1;
      prevLiveBuckets[ym.month][seg].margine = roundCurrency(
        prevLiveBuckets[ym.month][seg].margine + mn.margineNetto
      );
    }
  }

  // Decide source for prevYear: saved Firestore manual/Excel doc overrides live archive
  const useSavedDoc = Boolean(prevYearHistoricalDoc && prevYearHistoricalDoc.year === prevYear);
  const prevByMonth = new Map<string, BackOfficeFiHistoricalMonthEntry>();
  if (useSavedDoc && prevYearHistoricalDoc) {
    for (const entry of prevYearHistoricalDoc.months) {
      prevByMonth.set(entry.month, entry);
    }
  }

  let prevYearSource: FiPrevYearSourceKind = 'EMPTY';
  let prevYearSourceLabel = `Nessun dato ${prevYear} caricato (inserisci a mano o importa Excel)`;
  if (useSavedDoc && prevYearHistoricalDoc) {
    prevYearSource = prevYearHistoricalDoc.sourceMode === 'EXCEL' ? 'EXCEL' : 'MANUAL';
    prevYearSourceLabel =
      prevYearSource === 'EXCEL'
        ? `Storico ${prevYear} importato da Excel${prevYearHistoricalDoc.sourceFileName ? ` (${prevYearHistoricalDoc.sourceFileName})` : ''}`
        : `Storico ${prevYear} inserito manualmente`;
  } else if (hasLivePrevData) {
    prevYearSource = 'LIVE_ARCHIVE';
    prevYearSourceLabel = `Calcolato automaticamente da archivio contratti ${prevYear}`;
  }

  let includeNoleggioLt = false;
  const createEmptySegAcc = () =>
    ({
      NUOVO: { curP: 0, prevP: 0, curM: 0, prevM: 0 },
      KM0: { curP: 0, prevP: 0, curM: 0, prevM: 0 },
      IMPERDIBILI: { curP: 0, prevP: 0, curM: 0, prevM: 0 },
      STOCK_LOCATOR: { curP: 0, prevP: 0, curM: 0, prevM: 0 },
      USATO: { curP: 0, prevP: 0, curM: 0, prevM: 0 },
      NOLEGGIO_LT: { curP: 0, prevP: 0, curM: 0, prevM: 0 },
    }) as Record<FiVendutoSegmentKey, { curP: number; prevP: number; curM: number; prevM: number }>;

  const annualSegAcc = createEmptySegAcc();
  const ytdSegAcc = createEmptySegAcc();

  let grandCurP = 0;
  let grandPrevP = 0;
  let grandCurM = 0;
  let grandPrevM = 0;

  let ytdCurP = 0;
  let ytdPrevP = 0;
  let ytdCurM = 0;
  let ytdPrevM = 0;

  let runningCurP = 0;
  let runningPrevP = 0;
  let runningCurM = 0;
  let runningPrevM = 0;

  const months: FiMonthlyChannelComparisonRow[] = FI_MONTH_CODES.map((m) => {
    const segments = {} as Record<FiVendutoSegmentKey, FiSegmentComparisonCell>;
    let mCurP = 0;
    let mPrevP = 0;
    let mCurM = 0;
    let mPrevM = 0;

    const savedMonth = prevByMonth.get(m);
    const isInYtd = Number(m) <= cutoffNum;

    for (const seg of allSegKeys) {
      const curP = curBuckets[m][seg].pratiche;
      const curM = curBuckets[m][seg].margine;
      let prevPair: { pratiche: number; margine: number };
      if (useSavedDoc && savedMonth) {
        if (isNuova4m && (seg === 'IMPERDIBILI' || seg === 'STOCK_LOCATOR')) {
          prevPair = { pratiche: 0, margine: 0 };
        } else if (isNuova4m && seg === 'USATO') {
          const baseUsed = readHistoricalEntryMetric(savedMonth, 'USATO');
          const imp = readHistoricalEntryMetric(savedMonth, 'IMPERDIBILI');
          const sl = readHistoricalEntryMetric(savedMonth, 'STOCK_LOCATOR');
          prevPair = {
            pratiche: baseUsed.pratiche + imp.pratiche + sl.pratiche,
            margine: roundCurrency(baseUsed.margine + imp.margine + sl.margine),
          };
        } else {
          prevPair = readHistoricalEntryMetric(savedMonth, seg);
        }
      } else {
        prevPair = prevLiveBuckets[m][seg];
      }
      const prevP = prevPair.pratiche;
      const prevM = prevPair.margine;

      if (
        seg === 'NOLEGGIO_LT' &&
        (curP > 0 || prevP > 0 || Math.abs(curM) > 0 || Math.abs(prevM) > 0)
      ) {
        includeNoleggioLt = true;
      }

      segments[seg] = buildComparisonCell(curP, prevP, curM, prevM);

      mCurP += curP;
      mPrevP += prevP;
      mCurM = roundCurrency(mCurM + curM);
      mPrevM = roundCurrency(mPrevM + prevM);

      annualSegAcc[seg].curP += curP;
      annualSegAcc[seg].prevP += prevP;
      annualSegAcc[seg].curM = roundCurrency(annualSegAcc[seg].curM + curM);
      annualSegAcc[seg].prevM = roundCurrency(annualSegAcc[seg].prevM + prevM);

      if (isInYtd) {
        ytdSegAcc[seg].curP += curP;
        ytdSegAcc[seg].prevP += prevP;
        ytdSegAcc[seg].curM = roundCurrency(ytdSegAcc[seg].curM + curM);
        ytdSegAcc[seg].prevM = roundCurrency(ytdSegAcc[seg].prevM + prevM);
      }
    }

    runningCurP += mCurP;
    runningPrevP += mPrevP;
    runningCurM = roundCurrency(runningCurM + mCurM);
    runningPrevM = roundCurrency(runningPrevM + mPrevM);

    grandCurP += mCurP;
    grandPrevP += mPrevP;
    grandCurM = roundCurrency(grandCurM + mCurM);
    grandPrevM = roundCurrency(grandPrevM + mPrevM);

    if (isInYtd) {
      ytdCurP += mCurP;
      ytdPrevP += mPrevP;
      ytdCurM = roundCurrency(ytdCurM + mCurM);
      ytdPrevM = roundCurrency(ytdPrevM + mPrevM);
    }

    return {
      month: m,
      label: FI_MONTH_NAMES_IT[m],
      shortLabel: FI_MONTH_SHORT_IT[m],
      segments,
      total: buildComparisonCell(mCurP, mPrevP, mCurM, mPrevM),
      cumulative: buildComparisonCell(runningCurP, runningPrevP, runningCurM, runningPrevM),
    };
  });

  const visibleSegments: FiVendutoSegmentKey[] = includeNoleggioLt
    ? getFiAllSegmentsForCompany(resolvedCompany).map((s) => s.key)
    : getFiPrimarySegmentsForCompany(resolvedCompany).map((s) => s.key);

  const segmentSummary: FiSegmentAnnualSummaryRow[] = visibleSegments.map((key) => {
    const meta = FI_VENDUTO_ALL_SEGMENTS.find((s) => s.key === key)!;
    const acc = annualSegAcc[key];
    return {
      key,
      label: meta.label,
      cell: buildComparisonCell(acc.curP, acc.prevP, acc.curM, acc.prevM),
    };
  });

  const ytdSegmentSummary: FiSegmentAnnualSummaryRow[] = visibleSegments.map((key) => {
    const meta = FI_VENDUTO_ALL_SEGMENTS.find((s) => s.key === key)!;
    const acc = ytdSegAcc[key];
    return {
      key,
      label: meta.label,
      cell: buildComparisonCell(acc.curP, acc.prevP, acc.curM, acc.prevM),
    };
  });

  return {
    year,
    prevYear,
    ytdCutoffMonth: cutoff,
    ytdCutoffLabel,
    prevYearSource,
    prevYearSourceLabel,
    prevYearFileName: useSavedDoc && prevYearHistoricalDoc ? prevYearHistoricalDoc.sourceFileName : '',
    prevYearNote: useSavedDoc && prevYearHistoricalDoc ? prevYearHistoricalDoc.note : '',
    includeNoleggioLt,
    visibleSegments,
    months,
    ytdSegmentSummary,
    ytdGrandTotal: buildComparisonCell(ytdCurP, ytdPrevP, ytdCurM, ytdPrevM),
    segmentSummary,
    grandTotal: buildComparisonCell(grandCurP, grandPrevP, grandCurM, grandPrevM),
  };
}

export function exportFiMonthlyChannelComparisonToExcel(
  company: BackOfficeSaleCompany,
  report: FiMonthlyChannelComparisonReport
): void {
  const wb = XLSX.utils.book_new();
  const compMeta = BO_SALE_COMPANY_META[company];
  const segMetas = report.visibleSegments.map(
    (k) => FI_VENDUTO_ALL_SEGMENTS.find((s) => s.key === k)!
  );

  // Sheet 1: Margine Netto € YoY + Progressivo Cumulato
  const marginSheetRows = report.months.map((m) => {
    const out: Record<string, string | number> = { Mese: m.label };
    for (const seg of segMetas) {
      const c = m.segments[seg.key];
      out[`${seg.label} ${report.year} (€)`] = c.curMargine;
      out[`${seg.label} ${report.prevYear} (€)`] = c.prevMargine;
    }
    out[`TOT. MESE ${report.year} (€)`] = m.total.curMargine;
    out[`TOT. MESE ${report.prevYear} (€)`] = m.total.prevMargine;
    out['Delta Mese (€)'] = m.total.deltaMargine;
    out['Delta Mese %'] = m.total.deltaMarginePct !== null ? `${m.total.deltaMarginePct}%` : '—';
    out[`PROG. ${report.year} (€)`] = m.cumulative.curMargine;
    out[`PROG. ${report.prevYear} (€)`] = m.cumulative.prevMargine;
    out['Delta Prog. (€)'] = m.cumulative.deltaMargine;
    out['Delta Prog. %'] =
      m.cumulative.deltaMarginePct !== null ? `${m.cumulative.deltaMarginePct}%` : '—';
    return out;
  });

  const marginYtd: Record<string, string | number> = {
    Mese: `PROGRESSIVO ALLA DATA (${report.ytdCutoffLabel})`,
  };
  for (const seg of report.ytdSegmentSummary) {
    marginYtd[`${seg.label} ${report.year} (€)`] = seg.cell.curMargine;
    marginYtd[`${seg.label} ${report.prevYear} (€)`] = seg.cell.prevMargine;
  }
  marginYtd[`TOT. MESE ${report.year} (€)`] = report.ytdGrandTotal.curMargine;
  marginYtd[`TOT. MESE ${report.prevYear} (€)`] = report.ytdGrandTotal.prevMargine;
  marginYtd['Delta Mese (€)'] = report.ytdGrandTotal.deltaMargine;
  marginYtd['Delta Mese %'] =
    report.ytdGrandTotal.deltaMarginePct !== null ? `${report.ytdGrandTotal.deltaMarginePct}%` : '—';
  marginYtd[`PROG. ${report.year} (€)`] = report.ytdGrandTotal.curMargine;
  marginYtd[`PROG. ${report.prevYear} (€)`] = report.ytdGrandTotal.prevMargine;
  marginYtd['Delta Prog. (€)'] = report.ytdGrandTotal.deltaMargine;
  marginYtd['Delta Prog. %'] =
    report.ytdGrandTotal.deltaMarginePct !== null ? `${report.ytdGrandTotal.deltaMarginePct}%` : '—';
  marginSheetRows.push(marginYtd);

  const marginTot: Record<string, string | number> = { Mese: 'TOTALE ANNO' };
  for (const seg of report.segmentSummary) {
    marginTot[`${seg.label} ${report.year} (€)`] = seg.cell.curMargine;
    marginTot[`${seg.label} ${report.prevYear} (€)`] = seg.cell.prevMargine;
  }
  marginTot[`TOT. MESE ${report.year} (€)`] = report.grandTotal.curMargine;
  marginTot[`TOT. MESE ${report.prevYear} (€)`] = report.grandTotal.prevMargine;
  marginTot['Delta Mese (€)'] = report.grandTotal.deltaMargine;
  marginTot['Delta Mese %'] =
    report.grandTotal.deltaMarginePct !== null ? `${report.grandTotal.deltaMarginePct}%` : '—';
  marginTot[`PROG. ${report.year} (€)`] = report.grandTotal.curMargine;
  marginTot[`PROG. ${report.prevYear} (€)`] = report.grandTotal.prevMargine;
  marginTot['Delta Prog. (€)'] = report.grandTotal.deltaMargine;
  marginTot['Delta Prog. %'] =
    report.grandTotal.deltaMarginePct !== null ? `${report.grandTotal.deltaMarginePct}%` : '—';
  marginSheetRows.push(marginTot);

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(marginSheetRows),
    `Margine_${report.year}_vs_${report.prevYear}`
  );

  // Sheet 2: Pratiche Nr YoY + Progressivo Cumulato
  const pratSheetRows = report.months.map((m) => {
    const out: Record<string, string | number> = { Mese: m.label };
    for (const seg of segMetas) {
      const c = m.segments[seg.key];
      out[`${seg.label} ${report.year}`] = c.curPratiche;
      out[`${seg.label} ${report.prevYear}`] = c.prevPratiche;
    }
    out[`TOT. MESE ${report.year}`] = m.total.curPratiche;
    out[`TOT. MESE ${report.prevYear}`] = m.total.prevPratiche;
    out['Delta Mese'] = m.total.deltaPratiche;
    out['Delta Mese %'] = m.total.deltaPratichePct !== null ? `${m.total.deltaPratichePct}%` : '—';
    out[`PROG. ${report.year}`] = m.cumulative.curPratiche;
    out[`PROG. ${report.prevYear}`] = m.cumulative.prevPratiche;
    out['Delta Prog.'] = m.cumulative.deltaPratiche;
    out['Delta Prog. %'] =
      m.cumulative.deltaPratichePct !== null ? `${m.cumulative.deltaPratichePct}%` : '—';
    return out;
  });

  const pratYtd: Record<string, string | number> = {
    Mese: `PROGRESSIVO ALLA DATA (${report.ytdCutoffLabel})`,
  };
  for (const seg of report.ytdSegmentSummary) {
    pratYtd[`${seg.label} ${report.year}`] = seg.cell.curPratiche;
    pratYtd[`${seg.label} ${report.prevYear}`] = seg.cell.prevPratiche;
  }
  pratYtd[`TOT. MESE ${report.year}`] = report.ytdGrandTotal.curPratiche;
  pratYtd[`TOT. MESE ${report.prevYear}`] = report.ytdGrandTotal.prevPratiche;
  pratYtd['Delta Mese'] = report.ytdGrandTotal.deltaPratiche;
  pratYtd['Delta Mese %'] =
    report.ytdGrandTotal.deltaPratichePct !== null ? `${report.ytdGrandTotal.deltaPratichePct}%` : '—';
  pratYtd[`PROG. ${report.year}`] = report.ytdGrandTotal.curPratiche;
  pratYtd[`PROG. ${report.prevYear}`] = report.ytdGrandTotal.prevPratiche;
  pratYtd['Delta Prog.'] = report.ytdGrandTotal.deltaPratiche;
  pratYtd['Delta Prog. %'] =
    report.ytdGrandTotal.deltaPratichePct !== null ? `${report.ytdGrandTotal.deltaPratichePct}%` : '—';
  pratSheetRows.push(pratYtd);

  const pratTot: Record<string, string | number> = { Mese: 'TOTALE ANNO' };
  for (const seg of report.segmentSummary) {
    pratTot[`${seg.label} ${report.year}`] = seg.cell.curPratiche;
    pratTot[`${seg.label} ${report.prevYear}`] = seg.cell.prevPratiche;
  }
  pratTot[`TOT. MESE ${report.year}`] = report.grandTotal.curPratiche;
  pratTot[`TOT. MESE ${report.prevYear}`] = report.grandTotal.prevPratiche;
  pratTot['Delta Mese'] = report.grandTotal.deltaPratiche;
  pratTot['Delta Mese %'] =
    report.grandTotal.deltaPratichePct !== null ? `${report.grandTotal.deltaPratichePct}%` : '—';
  pratTot[`PROG. ${report.year}`] = report.grandTotal.curPratiche;
  pratTot[`PROG. ${report.prevYear}`] = report.grandTotal.prevPratiche;
  pratTot['Delta Prog.'] = report.grandTotal.deltaPratiche;
  pratTot['Delta Prog. %'] =
    report.grandTotal.deltaPratichePct !== null ? `${report.grandTotal.deltaPratichePct}%` : '—';
  pratSheetRows.push(pratTot);

  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(pratSheetRows),
    `Pratiche_${report.year}_vs_${report.prevYear}`
  );

  // Sheet 3: Riepilogo per Segmento (Progressivo YTD + Intero Anno)
  const summaryRows = report.segmentSummary.map((s, i) => {
    const ytd = report.ytdSegmentSummary[i]?.cell || s.cell;
    return {
      Segmento: s.label,
      [`Prog. ${report.ytdCutoffLabel} Prat. ${report.year}`]: ytd.curPratiche,
      [`Prog. ${report.ytdCutoffLabel} Prat. ${report.prevYear}`]: ytd.prevPratiche,
      [`Delta Prog. Prat.`]: ytd.deltaPratiche,
      [`Prog. ${report.ytdCutoffLabel} Marg. ${report.year} (€)`]: ytd.curMargine,
      [`Prog. ${report.ytdCutoffLabel} Marg. ${report.prevYear} (€)`]: ytd.prevMargine,
      [`Delta Prog. Marg. (€)`]: ytd.deltaMargine,
      [`Anno Prat. ${report.year}`]: s.cell.curPratiche,
      [`Anno Prat. ${report.prevYear}`]: s.cell.prevPratiche,
      [`Anno Marg. ${report.year} (€)`]: s.cell.curMargine,
      [`Anno Marg. ${report.prevYear} (€)`]: s.cell.prevMargine,
      'Delta Anno Marg. (€)': s.cell.deltaMargine,
    };
  });
  summaryRows.push({
    Segmento: 'TOTALE GENERALE',
    [`Prog. ${report.ytdCutoffLabel} Prat. ${report.year}`]: report.ytdGrandTotal.curPratiche,
    [`Prog. ${report.ytdCutoffLabel} Prat. ${report.prevYear}`]: report.ytdGrandTotal.prevPratiche,
    [`Delta Prog. Prat.`]: report.ytdGrandTotal.deltaPratiche,
    [`Prog. ${report.ytdCutoffLabel} Marg. ${report.year} (€)`]: report.ytdGrandTotal.curMargine,
    [`Prog. ${report.ytdCutoffLabel} Marg. ${report.prevYear} (€)`]: report.ytdGrandTotal.prevMargine,
    [`Delta Prog. Marg. (€)`]: report.ytdGrandTotal.deltaMargine,
    [`Anno Prat. ${report.year}`]: report.grandTotal.curPratiche,
    [`Anno Prat. ${report.prevYear}`]: report.grandTotal.prevPratiche,
    [`Anno Marg. ${report.year} (€)`]: report.grandTotal.curMargine,
    [`Anno Marg. ${report.prevYear} (€)`]: report.grandTotal.prevMargine,
    'Delta Anno Marg. (€)': report.grandTotal.deltaMargine,
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Riepilogo_Segmenti');

  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(
    wb,
    `FI_Venduto_Canali_${report.year}_vs_${report.prevYear}_${compMeta.shortLabel.replace(/\s+/g, '_')}_${stamp}.xlsx`
  );
}

export function printFiMonthlyChannelComparisonPdf(
  company: BackOfficeSaleCompany,
  report: FiMonthlyChannelComparisonReport,
  metricMode: 'MARGINE' | 'PRATICHE',
  operatorName: string
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const compMeta = BO_SALE_COMPANY_META[company];
  const marginX = 8;
  const pageW = 297;
  const contentW = pageW - marginX * 2;
  let y = 12;

  const isMargine = metricMode === 'MARGINE';
  const fmtVal = (v: number) =>
    isMargine
      ? new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 }).format(Math.round(v))
      : String(Math.round(v));

  doc.setFillColor(11, 31, 66);
  doc.rect(0, 0, pageW, 20, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(
    `VENDUTO F&I MESE PER SEGMENTO + PROGRESSIVO (${report.year} vs ${report.prevYear}) — ${compMeta.shortLabel.toUpperCase()}`,
    marginX,
    9
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.text(
    `Metrica: ${isMargine ? 'Margine Netto (€)' : 'Numero Pratiche F&I'} · Progressivo alla data: ${report.ytdCutoffLabel} · Fonte ${report.prevYear}: ${report.prevYearSourceLabel} · Operatore: ${operatorName}`,
    marginX,
    15.5
  );
  y = 25;

  const segMetas = report.visibleSegments.map(
    (k) => FI_VENDUTO_ALL_SEGMENTS.find((s) => s.key === k)!
  );
  // Reserve: Mese (20) + TotMese(24) + DeltaMese(22) + Prog(25) + DeltaProg(23) = 114 -> 167mm for segments
  const segColW = Math.floor((contentW - 114) / segMetas.length);
  const cols: { label: string; width: number; align: 'left' | 'right' }[] = [
    { label: 'Mese', width: 20, align: 'left' },
    ...segMetas.map((s) => ({
      label: `${s.shortLabel} (${report.year}/${report.prevYear})`,
      width: segColW,
      align: 'right' as const,
    })),
    { label: `Mese ${report.year}/${report.prevYear}`, width: 24, align: 'right' },
    { label: 'Delta Mese', width: 22, align: 'right' },
    { label: `Prog. ${report.year}/${report.prevYear}`, width: 25, align: 'right' },
    { label: 'Delta Prog.', width: 23, align: 'right' },
  ];

  // Header
  doc.setFillColor(241, 245, 249);
  doc.rect(marginX, y, contentW, 7, 'F');
  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  let x = marginX;
  for (const c of cols) {
    const tx = c.align === 'right' ? x + c.width - 1.2 : x + 1.2;
    doc.text(c.label, tx, y + 4.7, { align: c.align });
    x += c.width;
  }
  y += 7.5;

  report.months.forEach((m, idx) => {
    const isCutoffRow = m.month === report.ytdCutoffMonth;
    if (isCutoffRow) {
      doc.setFillColor(239, 246, 255);
      doc.rect(marginX, y - 0.3, contentW, 8, 'F');
    } else if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, y - 0.3, contentW, 8, 'F');
    }
    const totCur = isMargine ? m.total.curMargine : m.total.curPratiche;
    const totPrev = isMargine ? m.total.prevMargine : m.total.prevPratiche;
    const totDelta = isMargine ? m.total.deltaMargine : m.total.deltaPratiche;
    const totDeltaPct = isMargine ? m.total.deltaMarginePct : m.total.deltaPratichePct;

    const cumCur = isMargine ? m.cumulative.curMargine : m.cumulative.curPratiche;
    const cumPrev = isMargine ? m.cumulative.prevMargine : m.cumulative.prevPratiche;
    const cumDelta = isMargine ? m.cumulative.deltaMargine : m.cumulative.deltaPratiche;
    const cumDeltaPct = isMargine ? m.cumulative.deltaMarginePct : m.cumulative.deltaPratichePct;

    let cx = marginX;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(15, 23, 42);
    doc.text(m.label, cx + 1.2, y + 5);
    cx += cols[0].width;

    segMetas.forEach((s, si) => {
      const cell = m.segments[s.key];
      const cv = isMargine ? cell.curMargine : cell.curPratiche;
      const pv = isMargine ? cell.prevMargine : cell.prevPratiche;
      const w = cols[si + 1].width;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.6);
      doc.setTextColor(11, 31, 66);
      doc.text(fmtVal(cv), cx + w - 1.2, y + 3.4, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.9);
      doc.setTextColor(100, 116, 139);
      doc.text(`vs ${fmtVal(pv)}`, cx + w - 1.2, y + 6.7, { align: 'right' });
      cx += w;
    });

    const wMese = cols[cols.length - 4].width;
    const wDMese = cols[cols.length - 3].width;
    const wProg = cols[cols.length - 2].width;
    const wDProg = cols[cols.length - 1].width;

    // Mese cur/prev
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(11, 31, 66);
    doc.text(fmtVal(totCur), cx + wMese - 1.2, y + 3.4, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.9);
    doc.setTextColor(100, 116, 139);
    doc.text(`vs ${fmtVal(totPrev)}`, cx + wMese - 1.2, y + 6.7, { align: 'right' });
    cx += wMese;

    // Delta Mese
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    if (totDelta > 0) doc.setTextColor(5, 150, 105);
    else if (totDelta < 0) doc.setTextColor(176, 0, 20);
    else doc.setTextColor(100, 116, 139);
    doc.text(`${totDelta > 0 ? '+' : ''}${fmtVal(totDelta)}`, cx + wDMese - 1.2, y + 3.5, {
      align: 'right',
    });
    if (totDeltaPct !== null) {
      doc.setFontSize(5.8);
      doc.text(`${totDeltaPct > 0 ? '+' : ''}${totDeltaPct}%`, cx + wDMese - 1.2, y + 6.7, {
        align: 'right',
      });
    }
    cx += wDMese;

    // Prog cur/prev
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(11, 31, 66);
    doc.text(fmtVal(cumCur), cx + wProg - 1.2, y + 3.4, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.9);
    doc.setTextColor(100, 116, 139);
    doc.text(`vs ${fmtVal(cumPrev)}`, cx + wProg - 1.2, y + 6.7, { align: 'right' });
    cx += wProg;

    // Delta Prog
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    if (cumDelta > 0) doc.setTextColor(5, 150, 105);
    else if (cumDelta < 0) doc.setTextColor(176, 0, 20);
    else doc.setTextColor(100, 116, 139);
    doc.text(`${cumDelta > 0 ? '+' : ''}${fmtVal(cumDelta)}`, cx + wDProg - 1.2, y + 3.5, {
      align: 'right',
    });
    if (cumDeltaPct !== null) {
      doc.setFontSize(5.8);
      doc.text(`${cumDeltaPct > 0 ? '+' : ''}${cumDeltaPct}%`, cx + wDProg - 1.2, y + 6.7, {
        align: 'right',
      });
    }

    y += 8.2;
  });

  const drawSummaryFooter = (
    title: string,
    summarySegs: FiSegmentAnnualSummaryRow[],
    totCell: FiSegmentComparisonCell,
    bgRgb: [number, number, number]
  ) => {
    doc.setFillColor(bgRgb[0], bgRgb[1], bgRgb[2]);
    doc.rect(marginX, y, contentW, 8.8, 'F');
    let gx = marginX;
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.text(title, gx + 1.2, y + 5.5);
    gx += cols[0].width;

    summarySegs.forEach((s, si) => {
      const w = cols[si + 1].width;
      const cv = isMargine ? s.cell.curMargine : s.cell.curPratiche;
      const pv = isMargine ? s.cell.prevMargine : s.cell.prevPratiche;
      doc.setFontSize(6.8);
      doc.text(fmtVal(cv), gx + w - 1.2, y + 3.9, { align: 'right' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.9);
      doc.text(`vs ${fmtVal(pv)}`, gx + w - 1.2, y + 7.2, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      gx += w;
    });

    const gCur = isMargine ? totCell.curMargine : totCell.curPratiche;
    const gPrev = isMargine ? totCell.prevMargine : totCell.prevPratiche;
    const gDelta = isMargine ? totCell.deltaMargine : totCell.deltaPratiche;
    const gPct = isMargine ? totCell.deltaMarginePct : totCell.deltaPratichePct;

    const wMese = cols[cols.length - 4].width;
    const wDMese = cols[cols.length - 3].width;
    const wProg = cols[cols.length - 2].width;
    const wDProg = cols[cols.length - 1].width;

    doc.setFontSize(6.8);
    doc.text(fmtVal(gCur), gx + wMese - 1.2, y + 3.9, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.9);
    doc.text(`vs ${fmtVal(gPrev)}`, gx + wMese - 1.2, y + 7.2, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    gx += wMese;

    doc.setFontSize(6.6);
    doc.text(`${gDelta > 0 ? '+' : ''}${fmtVal(gDelta)}`, gx + wDMese - 1.2, y + 3.9, {
      align: 'right',
    });
    if (gPct !== null) {
      doc.setFontSize(5.8);
      doc.text(`${gPct > 0 ? '+' : ''}${gPct}%`, gx + wDMese - 1.2, y + 7.2, { align: 'right' });
    }
    gx += wDMese;

    doc.setFontSize(6.8);
    doc.text(fmtVal(gCur), gx + wProg - 1.2, y + 3.9, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.9);
    doc.text(`vs ${fmtVal(gPrev)}`, gx + wProg - 1.2, y + 7.2, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    gx += wProg;

    doc.setFontSize(6.6);
    doc.text(`${gDelta > 0 ? '+' : ''}${fmtVal(gDelta)}`, gx + wDProg - 1.2, y + 3.9, {
      align: 'right',
    });
    if (gPct !== null) {
      doc.setFontSize(5.8);
      doc.text(`${gPct > 0 ? '+' : ''}${gPct}%`, gx + wDProg - 1.2, y + 7.2, { align: 'right' });
    }
    y += 9.4;
  };

  // Row 1: Progressivo alla data (YTD)
  drawSummaryFooter(
    `PROG. ${report.ytdCutoffLabel}`,
    report.ytdSegmentSummary,
    report.ytdGrandTotal,
    [30, 58, 138]
  );

  // Row 2: Totale Intero Anno
  drawSummaryFooter('TOTALE ANNO', report.segmentSummary, report.grandTotal, [11, 31, 66]);

  const stamp = new Date().toISOString().slice(0, 10);
  doc.save(
    `FI_Venduto_Canali_${report.year}_vs_${report.prevYear}_${compMeta.shortLabel.replace(/\s+/g, '_')}_${stamp}.pdf`
  );
}

// ============================================================================
// REPORT SPECIALE 3 — INDICI P.V.R. / F.P.R. / I.P.P. (MENSILE + VENDITORE × MESE)
// ============================================================================

export type FiIppPolicyRuleKey =
  | 'FURTO_INCENDIO_36_PLUS'
  | 'FURTO_INCENDIO_LT_36'
  | 'COLLISIONE'
  | 'KASKO'
  | 'GAP'
  | 'VN_PARI_FI'
  | 'FRANCHIGIA_RIMBORSATA'
  | 'PNEUMATICI'
  | 'GRANDINE'
  | 'RCA'
  | 'DRIVE_ASSIST'
  | 'CPI';

export interface FiIppPolicyWeightRule {
  key: FiIppPolicyRuleKey;
  label: string;
  criterio: string;
  peso: number;
}

export const FI_IPP_POLICY_WEIGHT_RULES: FiIppPolicyWeightRule[] = [
  {
    key: 'FURTO_INCENDIO_36_PLUS',
    label: 'Furto e Incendio (≥ 36 mesi)',
    criterio: 'Durata ≥ 36 mesi (o durata standard)',
    peso: 1.0,
  },
  {
    key: 'FURTO_INCENDIO_LT_36',
    label: 'Furto e Incendio (< 36 mesi)',
    criterio: 'Durata inferiore a 36 mesi',
    peso: 0.5,
  },
  { key: 'COLLISIONE', label: 'Collisione', criterio: 'Garanzia Collisione attiva', peso: 1.0 },
  { key: 'KASKO', label: 'Kasko', criterio: 'Garanzia Kasko attiva', peso: 1.0 },
  { key: 'GAP', label: 'GAP', criterio: 'Garanzia GAP attiva', peso: 0.5 },
  {
    key: 'VN_PARI_FI',
    label: 'Valore a Nuovo (= durata Furto & Incendio)',
    criterio: 'VN attivo con durata pari a Furto & Incendio',
    peso: 0.5,
  },
  {
    key: 'FRANCHIGIA_RIMBORSATA',
    label: 'Franchigia Rimborsata',
    criterio: 'Garanzia Franchigia Rimborsata attiva',
    peso: 0.2,
  },
  {
    key: 'PNEUMATICI',
    label: 'Polizza Pneumatici',
    criterio: 'Garanzia Pneumatici attiva',
    peso: 0.1,
  },
  {
    key: 'GRANDINE',
    label: 'Polizza Grandine',
    criterio: 'Garanzia Grandine / Eventi Naturali attiva',
    peso: 0.2,
  },
  { key: 'RCA', label: 'RCA', criterio: 'Polizza RCA attiva', peso: 0.2 },
  { key: 'DRIVE_ASSIST', label: 'Drive Assist', criterio: 'Servizio Drive Assist attivo', peso: 0.2 },
  { key: 'CPI', label: 'CPI', criterio: 'Polizza CPI (Credito Protetto) attiva', peso: 1.0 },
];

const FI_IPP_WEIGHT_MAP: Record<FiIppPolicyRuleKey, number> = FI_IPP_POLICY_WEIGHT_RULES.reduce(
  (acc, r) => {
    acc[r.key] = r.peso;
    return acc;
  },
  {} as Record<FiIppPolicyRuleKey, number>
);

export interface FiKpiIndicesMetricsCell {
  vettureVendute: number;
  praticheFi: number;
  margineNettoFi: number;
  puntiIpp: number;
  pvr: number; // Margine Netto Finanziamenti / Vetture Totali Vendute (€/vett.)
  fpr: number; // Penetrazione Finanziaria % (Pratiche F&I / Vetture Totali Vendute * 100)
  ippSuFinanziato: number; // Punti I.P.P. / Pratiche F&I
  ippSuVenduto: number; // Punti I.P.P. / Vetture Totali Vendute
}

export interface FiKpiIndicesMonthRow {
  month: string; // '01'..'12'
  label: string;
  shortLabel: string;
  metrics: FiKpiIndicesMetricsCell;
  cumulative: FiKpiIndicesMetricsCell;
}

export interface FiKpiIndicesSellerRow {
  venditore: string;
  months: Record<string, FiKpiIndicesMetricsCell>; // '01'..'12'
  ytd: FiKpiIndicesMetricsCell;
  annual: FiKpiIndicesMetricsCell;
}

export interface FiIppPolicyBreakdownRow {
  key: FiIppPolicyRuleKey;
  label: string;
  criterio: string;
  peso: number;
  praticheAttiveYtd: number;
  puntiTotaliYtd: number;
  penetrazioneFiYtdPct: number;
  praticheAttiveAnno: number;
  puntiTotaliAnno: number;
  penetrazioneFiAnnoPct: number;
}

export interface FiKpiIndicesReport {
  year: number;
  ytdCutoffMonth: string;
  ytdCutoffLabel: string;
  months: FiKpiIndicesMonthRow[];
  ytdTotal: FiKpiIndicesMetricsCell;
  annualTotal: FiKpiIndicesMetricsCell;
  sellerRows: FiKpiIndicesSellerRow[];
  policyBreakdown: FiIppPolicyBreakdownRow[];
}

function roundTwoDecimals(v: number): number {
  return Math.round((Number.isFinite(v) ? v : 0) * 100) / 100;
}

function buildIndicesMetricsCell(
  vettureVendute: number,
  praticheFi: number,
  margineNettoFi: number,
  puntiIpp: number
): FiKpiIndicesMetricsCell {
  const mNet = roundCurrency(margineNettoFi);
  const pts = roundTwoDecimals(puntiIpp);
  return {
    vettureVendute,
    praticheFi,
    margineNettoFi: mNet,
    puntiIpp: pts,
    pvr: vettureVendute > 0 ? roundCurrency(mNet / vettureVendute) : 0,
    fpr: vettureVendute > 0 ? Math.round((praticheFi / vettureVendute) * 1000) / 10 : 0,
    ippSuFinanziato: praticheFi > 0 ? roundTwoDecimals(pts / praticheFi) : 0,
    ippSuVenduto: vettureVendute > 0 ? roundTwoDecimals(pts / vettureVendute) : 0,
  };
}

export function computeSaleIppScore(sale: BackOfficeSaleDoc): {
  points: number;
  matchedRules: FiIppPolicyRuleKey[];
} {
  const list = Array.isArray(sale.fiServiziDettaglio) ? sale.fiServiziDettaglio : [];
  const activeItems = list.filter((item) => item && item.attivo);
  if (activeItems.length === 0) {
    return { points: 0, matchedRules: [] };
  }

  const matched = new Set<FiIppPolicyRuleKey>();
  const fiItem = activeItems.find((it) => it.code === 'FURTO_INCENDIO');
  const fiDurataMesi = fiItem ? Number(fiItem.durataMesi || 0) : 0;

  for (const item of activeItems) {
    const durata = Number(item.durataMesi || 0);
    switch (item.code) {
      case 'FURTO_INCENDIO':
        if (durata > 0 && durata < 36) {
          matched.add('FURTO_INCENDIO_LT_36');
        } else {
          matched.add('FURTO_INCENDIO_36_PLUS');
        }
        break;
      case 'COLLISIONE':
        matched.add('COLLISIONE');
        break;
      case 'KASKO':
        matched.add('KASKO');
        break;
      case 'GAP':
        matched.add('GAP');
        break;
      case 'VN':
        // Peso 0.5 solo se VN ha durata pari (o superiore) alla durata del Furto & Incendio attivo
        if (fiItem && fiDurataMesi > 0 && durata > 0 && durata >= fiDurataMesi) {
          matched.add('VN_PARI_FI');
        }
        break;
      case 'FRANCHIGIA_RIMBORSATA':
        matched.add('FRANCHIGIA_RIMBORSATA');
        break;
      case 'PNEUMATICI':
        matched.add('PNEUMATICI');
        break;
      case 'GRANDINE':
        matched.add('GRANDINE');
        break;
      case 'RCA':
        matched.add('RCA');
        break;
      case 'DRIVE_ASSIST':
        matched.add('DRIVE_ASSIST');
        break;
      case 'CPI':
        matched.add('CPI');
        break;
      case 'CUSTOM': {
        const name = (item.nome || '').toLowerCase();
        if (name.includes('kasko')) matched.add('KASKO');
        else if (name.includes('collision')) matched.add('COLLISIONE');
        else if (name.includes('cpi') || name.includes('credito protetto')) matched.add('CPI');
        else if (name.includes('gap')) matched.add('GAP');
        else if (name.includes('franchigia')) matched.add('FRANCHIGIA_RIMBORSATA');
        else if (name.includes('pneumatic') || name.includes('gomme')) matched.add('PNEUMATICI');
        else if (name.includes('grandine')) matched.add('GRANDINE');
        else if (name.includes('rca') || name.includes('rc auto')) matched.add('RCA');
        else if (name.includes('drive assist')) matched.add('DRIVE_ASSIST');
        else if (name.includes('furto')) {
          if (durata > 0 && durata < 36) matched.add('FURTO_INCENDIO_LT_36');
          else matched.add('FURTO_INCENDIO_36_PLUS');
        }
        break;
      }
      default:
        break;
    }
  }

  // Evita doppio conteggio se per anomalia un custom e lo standard F&I fossero entrambi presenti
  if (matched.has('FURTO_INCENDIO_36_PLUS') && matched.has('FURTO_INCENDIO_LT_36')) {
    matched.delete('FURTO_INCENDIO_LT_36');
  }

  let points = 0;
  matched.forEach((ruleKey) => {
    points += FI_IPP_WEIGHT_MAP[ruleKey];
  });

  return {
    points: roundTwoDecimals(points),
    matchedRules: Array.from(matched),
  };
}

export function computeFiKpiIndicesReport(
  sales: BackOfficeSaleDoc[],
  year: number,
  filters: FiAnalyticsFilters,
  ytdCutoffMonth = '12'
): FiKpiIndicesReport {
  const cutoff = normalizeCutoffMonth(ytdCutoffMonth);
  const cutoffNum = Number(cutoff);
  const ytdCutoffLabel = formatYtdRangeLabel(cutoff);

  interface RawIdxBucket {
    vetture: number;
    praticheFi: number;
    margineFi: number;
    puntiIpp: number;
  }
  const createBucket = (): RawIdxBucket => ({
    vetture: 0,
    praticheFi: 0,
    margineFi: 0,
    puntiIpp: 0,
  });

  const monthBuckets: Record<string, RawIdxBucket> = {};
  for (const m of FI_MONTH_CODES) monthBuckets[m] = createBucket();

  const sellerMap = new Map<
    string,
    {
      months: Record<string, RawIdxBucket>;
      ytd: RawIdxBucket;
      annual: RawIdxBucket;
    }
  >();

  const policyCountsYtd: Record<FiIppPolicyRuleKey, number> = {} as Record<FiIppPolicyRuleKey, number>;
  const policyCountsAnno: Record<FiIppPolicyRuleKey, number> = {} as Record<FiIppPolicyRuleKey, number>;
  for (const r of FI_IPP_POLICY_WEIGHT_RULES) {
    policyCountsYtd[r.key] = 0;
    policyCountsAnno[r.key] = 0;
  }

  const ytdAcc = createBucket();
  const annualAcc = createBucket();

  for (const s of sales) {
    if (
      s.statoPratica === 'ANNULLATA' ||
      isStornoContract(s) ||
      isContractReversed(s) ||
      isAutoImmatricolazione(s) ||
      isManualImmatricolazione(s) ||
      isManualFiLiquidazione(s)
    ) {
      continue;
    }

    const ym = getSaleYearMonth(s);
    if (!ym || ym.year !== year) continue;
    if (!matchesBaseVehicleFilters(s, filters)) continue;

    const isInYtd = Number(ym.month) <= cutoffNum;
    const venditore = (s.venditoreNome || '').trim() || 'Non assegnato';

    let sEntry = sellerMap.get(venditore);
    if (!sEntry) {
      const mRec: Record<string, RawIdxBucket> = {};
      for (const m of FI_MONTH_CODES) mRec[m] = createBucket();
      sEntry = { months: mRec, ytd: createBucket(), annual: createBucket() };
      sellerMap.set(venditore, sEntry);
    }

    // 1) Conta la vettura venduta nel denominatore (include Contanti + Finanziamenti)
    monthBuckets[ym.month].vetture += 1;
    annualAcc.vetture += 1;
    sEntry.months[ym.month].vetture += 1;
    sEntry.annual.vetture += 1;
    if (isInYtd) {
      ytdAcc.vetture += 1;
      sEntry.ytd.vetture += 1;
    }

    // 2) Se è una pratica finanziaria (Rateale/Leasing/Noleggio) che rispetta i filtri F&I
    if (isFiPaymentMethod(s.modalitaPagamento) && matchesNonPeriodFiFilters(s, filters, true)) {
      const mn = computeFiMargineNettoPratica(s);
      const ipp = computeSaleIppScore(s);

      monthBuckets[ym.month].praticheFi += 1;
      monthBuckets[ym.month].margineFi = roundCurrency(
        monthBuckets[ym.month].margineFi + mn.margineNetto
      );
      monthBuckets[ym.month].puntiIpp = roundTwoDecimals(
        monthBuckets[ym.month].puntiIpp + ipp.points
      );

      annualAcc.praticheFi += 1;
      annualAcc.margineFi = roundCurrency(annualAcc.margineFi + mn.margineNetto);
      annualAcc.puntiIpp = roundTwoDecimals(annualAcc.puntiIpp + ipp.points);

      sEntry.months[ym.month].praticheFi += 1;
      sEntry.months[ym.month].margineFi = roundCurrency(
        sEntry.months[ym.month].margineFi + mn.margineNetto
      );
      sEntry.months[ym.month].puntiIpp = roundTwoDecimals(
        sEntry.months[ym.month].puntiIpp + ipp.points
      );

      sEntry.annual.praticheFi += 1;
      sEntry.annual.margineFi = roundCurrency(sEntry.annual.margineFi + mn.margineNetto);
      sEntry.annual.puntiIpp = roundTwoDecimals(sEntry.annual.puntiIpp + ipp.points);

      for (const rk of ipp.matchedRules) {
        policyCountsAnno[rk] += 1;
      }

      if (isInYtd) {
        ytdAcc.praticheFi += 1;
        ytdAcc.margineFi = roundCurrency(ytdAcc.margineFi + mn.margineNetto);
        ytdAcc.puntiIpp = roundTwoDecimals(ytdAcc.puntiIpp + ipp.points);

        sEntry.ytd.praticheFi += 1;
        sEntry.ytd.margineFi = roundCurrency(sEntry.ytd.margineFi + mn.margineNetto);
        sEntry.ytd.puntiIpp = roundTwoDecimals(sEntry.ytd.puntiIpp + ipp.points);

        for (const rk of ipp.matchedRules) {
          policyCountsYtd[rk] += 1;
        }
      }
    }
  }

  let runVett = 0;
  let runFi = 0;
  let runMarg = 0;
  let runIpp = 0;

  const months: FiKpiIndicesMonthRow[] = FI_MONTH_CODES.map((m) => {
    const b = monthBuckets[m];
    runVett += b.vetture;
    runFi += b.praticheFi;
    runMarg = roundCurrency(runMarg + b.margineFi);
    runIpp = roundTwoDecimals(runIpp + b.puntiIpp);

    return {
      month: m,
      label: FI_MONTH_NAMES_IT[m],
      shortLabel: FI_MONTH_SHORT_IT[m],
      metrics: buildIndicesMetricsCell(b.vetture, b.praticheFi, b.margineFi, b.puntiIpp),
      cumulative: buildIndicesMetricsCell(runVett, runFi, runMarg, runIpp),
    };
  });

  const ytdTotal = buildIndicesMetricsCell(
    ytdAcc.vetture,
    ytdAcc.praticheFi,
    ytdAcc.margineFi,
    ytdAcc.puntiIpp
  );
  const annualTotal = buildIndicesMetricsCell(
    annualAcc.vetture,
    annualAcc.praticheFi,
    annualAcc.margineFi,
    annualAcc.puntiIpp
  );

  const sellerRows: FiKpiIndicesSellerRow[] = Array.from(sellerMap.entries())
    .map(([venditore, v]) => {
      const mOut: Record<string, FiKpiIndicesMetricsCell> = {};
      for (const m of FI_MONTH_CODES) {
        const b = v.months[m];
        mOut[m] = buildIndicesMetricsCell(b.vetture, b.praticheFi, b.margineFi, b.puntiIpp);
      }
      return {
        venditore,
        months: mOut,
        ytd: buildIndicesMetricsCell(
          v.ytd.vetture,
          v.ytd.praticheFi,
          v.ytd.margineFi,
          v.ytd.puntiIpp
        ),
        annual: buildIndicesMetricsCell(
          v.annual.vetture,
          v.annual.praticheFi,
          v.annual.margineFi,
          v.annual.puntiIpp
        ),
      };
    })
    .sort((a, b) => b.annual.pvr - a.annual.pvr || b.annual.vettureVendute - a.annual.vettureVendute);

  const policyBreakdown: FiIppPolicyBreakdownRow[] = FI_IPP_POLICY_WEIGHT_RULES.map((rule) => {
    const cntYtd = policyCountsYtd[rule.key];
    const cntAnno = policyCountsAnno[rule.key];
    return {
      key: rule.key,
      label: rule.label,
      criterio: rule.criterio,
      peso: rule.peso,
      praticheAttiveYtd: cntYtd,
      puntiTotaliYtd: roundTwoDecimals(cntYtd * rule.peso),
      penetrazioneFiYtdPct:
        ytdAcc.praticheFi > 0 ? Math.round((cntYtd / ytdAcc.praticheFi) * 1000) / 10 : 0,
      praticheAttiveAnno: cntAnno,
      puntiTotaliAnno: roundTwoDecimals(cntAnno * rule.peso),
      penetrazioneFiAnnoPct:
        annualAcc.praticheFi > 0 ? Math.round((cntAnno / annualAcc.praticheFi) * 1000) / 10 : 0,
    };
  });

  return {
    year,
    ytdCutoffMonth: cutoff,
    ytdCutoffLabel,
    months,
    ytdTotal,
    annualTotal,
    sellerRows,
    policyBreakdown,
  };
}

export function exportFiKpiIndicesToExcel(
  company: BackOfficeSaleCompany,
  report: FiKpiIndicesReport
): void {
  const wb = XLSX.utils.book_new();
  const compMeta = BO_SALE_COMPANY_META[company];

  // Sheet 1: Indici Mensili + Progressivo
  const monthlyRows = report.months.map((m) => ({
    Mese: m.label,
    'Vetture Vendute': m.metrics.vettureVendute,
    'Pratiche F&I': m.metrics.praticheFi,
    'Margine Netto F&I (€)': m.metrics.margineNettoFi,
    'P.V.R. Mese (€/vett.)': m.metrics.pvr,
    'F.P.R. Mese (%)': m.metrics.fpr,
    'Punti I.P.P. Mese': m.metrics.puntiIpp,
    'I.P.P. Mese (pt/F&I)': m.metrics.ippSuFinanziato,
    'I.P.P. Mese (pt/Vett.)': m.metrics.ippSuVenduto,
    'P.V.R. Prog. (€/vett.)': m.cumulative.pvr,
    'F.P.R. Prog. (%)': m.cumulative.fpr,
    'I.P.P. Prog. (pt/F&I)': m.cumulative.ippSuFinanziato,
  }));
  monthlyRows.push({
    Mese: `PROGRESSIVO ALLA DATA (${report.ytdCutoffLabel})`,
    'Vetture Vendute': report.ytdTotal.vettureVendute,
    'Pratiche F&I': report.ytdTotal.praticheFi,
    'Margine Netto F&I (€)': report.ytdTotal.margineNettoFi,
    'P.V.R. Mese (€/vett.)': report.ytdTotal.pvr,
    'F.P.R. Mese (%)': report.ytdTotal.fpr,
    'Punti I.P.P. Mese': report.ytdTotal.puntiIpp,
    'I.P.P. Mese (pt/F&I)': report.ytdTotal.ippSuFinanziato,
    'I.P.P. Mese (pt/Vett.)': report.ytdTotal.ippSuVenduto,
    'P.V.R. Prog. (€/vett.)': report.ytdTotal.pvr,
    'F.P.R. Prog. (%)': report.ytdTotal.fpr,
    'I.P.P. Prog. (pt/F&I)': report.ytdTotal.ippSuFinanziato,
  });
  monthlyRows.push({
    Mese: `TOTALE ANNO ${report.year}`,
    'Vetture Vendute': report.annualTotal.vettureVendute,
    'Pratiche F&I': report.annualTotal.praticheFi,
    'Margine Netto F&I (€)': report.annualTotal.margineNettoFi,
    'P.V.R. Mese (€/vett.)': report.annualTotal.pvr,
    'F.P.R. Mese (%)': report.annualTotal.fpr,
    'Punti I.P.P. Mese': report.annualTotal.puntiIpp,
    'I.P.P. Mese (pt/F&I)': report.annualTotal.ippSuFinanziato,
    'I.P.P. Mese (pt/Vett.)': report.annualTotal.ippSuVenduto,
    'P.V.R. Prog. (€/vett.)': report.annualTotal.pvr,
    'F.P.R. Prog. (%)': report.annualTotal.fpr,
    'I.P.P. Prog. (pt/F&I)': report.annualTotal.ippSuFinanziato,
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(monthlyRows), `Indici_${report.year}`);

  // Sheet 2..4: Venditore x Mese per PVR, FPR, IPP
  const buildSellerMetricSheet = (
    metricGetter: (c: FiKpiIndicesMetricsCell) => number,
    unitLabel: string
  ) => {
    const out = report.sellerRows.map((row) => {
      const rec: Record<string, string | number> = { Venditore: row.venditore };
      for (const m of FI_MONTH_CODES) {
        rec[FI_MONTH_SHORT_IT[m]] = metricGetter(row.months[m]);
      }
      rec[`Prog. ${report.ytdCutoffLabel} (${unitLabel})`] = metricGetter(row.ytd);
      rec[`Anno ${report.year} (${unitLabel})`] = metricGetter(row.annual);
      rec['Vetture Anno'] = row.annual.vettureVendute;
      rec['Pratiche F&I Anno'] = row.annual.praticheFi;
      return rec;
    });
    const totRec: Record<string, string | number> = { Venditore: 'TOTALE AZIENDA' };
    for (const m of FI_MONTH_CODES) {
      const mRow = report.months.find((x) => x.month === m)!;
      totRec[FI_MONTH_SHORT_IT[m]] = metricGetter(mRow.metrics);
    }
    totRec[`Prog. ${report.ytdCutoffLabel} (${unitLabel})`] = metricGetter(report.ytdTotal);
    totRec[`Anno ${report.year} (${unitLabel})`] = metricGetter(report.annualTotal);
    totRec['Vetture Anno'] = report.annualTotal.vettureVendute;
    totRec['Pratiche F&I Anno'] = report.annualTotal.praticheFi;
    out.push(totRec);
    return XLSX.utils.json_to_sheet(out);
  };

  XLSX.utils.book_append_sheet(
    wb,
    buildSellerMetricSheet((c) => c.pvr, '€/vett.'),
    'PVR_Venditore_Mese'
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildSellerMetricSheet((c) => c.fpr, '%'),
    'FPR_Venditore_Mese'
  );
  XLSX.utils.book_append_sheet(
    wb,
    buildSellerMetricSheet((c) => c.ippSuFinanziato, 'pt/F&I'),
    'IPP_Venditore_Mese'
  );

  // Sheet 5: Pesi Polizze I.P.P.
  const policyRows = report.policyBreakdown.map((p) => ({
    'Polizza / Garanzia': p.label,
    Criterio: p.criterio,
    'Peso Unitario': p.peso,
    [`Attive (${report.ytdCutoffLabel})`]: p.praticheAttiveYtd,
    [`Penetr. F&I % (${report.ytdCutoffLabel})`]: p.penetrazioneFiYtdPct,
    [`Punti I.P.P. (${report.ytdCutoffLabel})`]: p.puntiTotaliYtd,
    [`Attive Anno ${report.year}`]: p.praticheAttiveAnno,
    [`Penetr. F&I % Anno`]: p.penetrazioneFiAnnoPct,
    [`Punti I.P.P. Anno`]: p.puntiTotaliAnno,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(policyRows), 'Pesi_Polizze_IPP');

  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(
    wb,
    `FI_Indici_PVR_FPR_IPP_${report.year}_${compMeta.shortLabel.replace(/\s+/g, '_')}_${stamp}.xlsx`
  );
}

export function printFiKpiIndicesPdf(
  company: BackOfficeSaleCompany,
  report: FiKpiIndicesReport,
  operatorName: string
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const compMeta = BO_SALE_COMPANY_META[company];
  const marginX = 8;
  const pageW = 297;
  const contentW = pageW - marginX * 2;
  let y = 12;

  const fmtEuroInt = (v: number) =>
    `€ ${new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 }).format(Math.round(v))}`;

  const drawHeader = (subtitle: string) => {
    doc.setFillColor(11, 31, 66);
    doc.rect(0, 0, pageW, 20, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(
      `INDICI F&I — P.V.R. · F.P.R. · I.P.P. (${report.year}) — ${compMeta.shortLabel.toUpperCase()}`,
      marginX,
      9
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.text(`${subtitle} · Progressivo: ${report.ytdCutoffLabel} · Operatore: ${operatorName}`, marginX, 15.5);
    y = 25;
  };

  drawHeader('P.V.R. (Margine F&I / Vetture Vendute) · F.P.R. (Penetrazione Finanziaria) · I.P.P. (Penetrazione Assicurativa Ponderata)');

  // 3 Executive KPI Boxes
  const boxW = (contentW - 8) / 3;
  const kpiCards = [
    {
      title: `INDICE P.V.R. (${report.ytdCutoffLabel} / Anno)`,
      main: `${fmtEuroInt(report.ytdTotal.pvr)}  |  ${fmtEuroInt(report.annualTotal.pvr)}`,
      sub: `Margine F&I ${fmtEuroInt(report.ytdTotal.margineNettoFi)} / ${report.ytdTotal.vettureVendute} vetture`,
    },
    {
      title: `INDICE F.P.R. (${report.ytdCutoffLabel} / Anno)`,
      main: `${report.ytdTotal.fpr.toFixed(1)}%  |  ${report.annualTotal.fpr.toFixed(1)}%`,
      sub: `${report.ytdTotal.praticheFi} pratiche F&I su ${report.ytdTotal.vettureVendute} vetture vendute`,
    },
    {
      title: `INDICE I.P.P. (${report.ytdCutoffLabel} / Anno)`,
      main: `${report.ytdTotal.ippSuFinanziato.toFixed(2)} pt  |  ${report.annualTotal.ippSuFinanziato.toFixed(2)} pt`,
      sub: `${report.ytdTotal.puntiIpp.toFixed(1)} pt ponderati (${report.ytdTotal.ippSuVenduto.toFixed(2)} pt/vett.)`,
    },
  ];
  kpiCards.forEach((c, idx) => {
    const bx = marginX + idx * (boxW + 4);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(bx, y, boxW, 17, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text(c.title, bx + 3, y + 5);
    doc.setFontSize(10.5);
    doc.setTextColor(11, 31, 66);
    doc.text(c.main, bx + 3, y + 11);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(100, 116, 139);
    doc.text(c.sub, bx + 3, y + 15);
  });
  y += 21;

  // Monthly Table
  const mCols: { label: string; width: number; align: 'left' | 'right' }[] = [
    { label: 'Mese', width: 27, align: 'left' },
    { label: 'Vett. Vend.', width: 20, align: 'right' },
    { label: 'Prat. F&I', width: 20, align: 'right' },
    { label: 'Margine F&I', width: 28, align: 'right' },
    { label: 'P.V.R. Mese', width: 24, align: 'right' },
    { label: 'F.P.R. Mese', width: 22, align: 'right' },
    { label: 'Punti I.P.P.', width: 22, align: 'right' },
    { label: 'I.P.P. (pt/F&I)', width: 24, align: 'right' },
    { label: 'P.V.R. Prog.', width: 32, align: 'right' },
    { label: 'F.P.R. Prog.', width: 30, align: 'right' },
    { label: 'I.P.P. Prog.', width: 32, align: 'right' },
  ];

  doc.setFillColor(241, 245, 249);
  doc.rect(marginX, y, contentW, 6.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(51, 65, 85);
  let x = marginX;
  for (const c of mCols) {
    const tx = c.align === 'right' ? x + c.width - 1.5 : x + 1.5;
    doc.text(c.label, tx, y + 4.4, { align: c.align });
    x += c.width;
  }
  y += 7;

  report.months.forEach((m, idx) => {
    if (m.month === report.ytdCutoffMonth) {
      doc.setFillColor(239, 246, 255);
      doc.rect(marginX, y - 0.3, contentW, 6.2, 'F');
    } else if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, y - 0.3, contentW, 6.2, 'F');
    }
    const vals = [
      m.label,
      String(m.metrics.vettureVendute),
      String(m.metrics.praticheFi),
      fmtEuroInt(m.metrics.margineNettoFi),
      fmtEuroInt(m.metrics.pvr),
      `${m.metrics.fpr.toFixed(1)}%`,
      m.metrics.puntiIpp.toFixed(1),
      m.metrics.ippSuFinanziato.toFixed(2),
      fmtEuroInt(m.cumulative.pvr),
      `${m.cumulative.fpr.toFixed(1)}%`,
      m.cumulative.ippSuFinanziato.toFixed(2),
    ];
    let cx = marginX;
    doc.setFontSize(6.8);
    doc.setTextColor(15, 23, 42);
    vals.forEach((v, ci) => {
      doc.setFont('helvetica', ci === 0 || ci >= 8 ? 'bold' : 'normal');
      const c = mCols[ci];
      const tx = c.align === 'right' ? cx + c.width - 1.5 : cx + 1.5;
      doc.text(v, tx, y + 4.1, { align: c.align });
      cx += c.width;
    });
    y += 6.2;
  });

  // Footer rows: YTD & Annual
  const drawIdxFooter = (label: string, cell: FiKpiIndicesMetricsCell, rgb: [number, number, number]) => {
    doc.setFillColor(rgb[0], rgb[1], rgb[2]);
    doc.rect(marginX, y, contentW, 7, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.9);
    const vals = [
      label,
      String(cell.vettureVendute),
      String(cell.praticheFi),
      fmtEuroInt(cell.margineNettoFi),
      fmtEuroInt(cell.pvr),
      `${cell.fpr.toFixed(1)}%`,
      cell.puntiIpp.toFixed(1),
      cell.ippSuFinanziato.toFixed(2),
      fmtEuroInt(cell.pvr),
      `${cell.fpr.toFixed(1)}%`,
      cell.ippSuFinanziato.toFixed(2),
    ];
    let cx = marginX;
    vals.forEach((v, ci) => {
      const c = mCols[ci];
      const tx = c.align === 'right' ? cx + c.width - 1.5 : cx + 1.5;
      doc.text(v, tx, y + 4.6, { align: c.align });
      cx += c.width;
    });
    y += 7.4;
  };

  drawIdxFooter(`PROG. ${report.ytdCutoffLabel}`, report.ytdTotal, [30, 58, 138]);
  drawIdxFooter(`TOTALE ANNO ${report.year}`, report.annualTotal, [11, 31, 66]);

  // Page 2: Riepilogo Venditori + Tabella Pesi I.P.P.
  doc.addPage();
  drawHeader('Riepilogo Indici per Venditore & Tabella Pesi Polizze I.P.P.');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 31, 66);
  doc.text(`Riepilogo Indici per Venditore (Progressivo ${report.ytdCutoffLabel} e Anno ${report.year})`, marginX, y);
  y += 4;

  const sCols: { label: string; width: number; align: 'left' | 'right' }[] = [
    { label: 'Venditore', width: 49, align: 'left' },
    { label: `Vett. (${report.ytdCutoffLabel})`, width: 22, align: 'right' },
    { label: `F&I (${report.ytdCutoffLabel})`, width: 22, align: 'right' },
    { label: `P.V.R. Prog.`, width: 28, align: 'right' },
    { label: `F.P.R. Prog.`, width: 26, align: 'right' },
    { label: `I.P.P. Prog.`, width: 26, align: 'right' },
    { label: 'Vett. Anno', width: 24, align: 'right' },
    { label: 'P.V.R. Anno', width: 28, align: 'right' },
    { label: 'F.P.R. Anno', width: 28, align: 'right' },
    { label: 'I.P.P. Anno', width: 28, align: 'right' },
  ];

  doc.setFillColor(241, 245, 249);
  doc.rect(marginX, y, contentW, 6.2, 'F');
  doc.setFontSize(6.7);
  doc.setTextColor(51, 65, 85);
  let sx = marginX;
  for (const c of sCols) {
    doc.text(c.label, c.align === 'right' ? sx + c.width - 1.4 : sx + 1.4, y + 4.2, { align: c.align });
    sx += c.width;
  }
  y += 6.6;

  report.sellerRows.slice(0, 14).forEach((sr, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, y - 0.3, contentW, 5.8, 'F');
    }
    const vals = [
      sr.venditore,
      String(sr.ytd.vettureVendute),
      String(sr.ytd.praticheFi),
      fmtEuroInt(sr.ytd.pvr),
      `${sr.ytd.fpr.toFixed(1)}%`,
      sr.ytd.ippSuFinanziato.toFixed(2),
      String(sr.annual.vettureVendute),
      fmtEuroInt(sr.annual.pvr),
      `${sr.annual.fpr.toFixed(1)}%`,
      sr.annual.ippSuFinanziato.toFixed(2),
    ];
    let cx = marginX;
    doc.setFontSize(6.6);
    doc.setTextColor(15, 23, 42);
    vals.forEach((v, ci) => {
      doc.setFont('helvetica', ci === 0 ? 'bold' : 'normal');
      const c = sCols[ci];
      doc.text(doc.splitTextToSize(v, c.width - 2)[0] || '', c.align === 'right' ? cx + c.width - 1.4 : cx + 1.4, y + 3.9, {
        align: c.align,
      });
      cx += c.width;
    });
    y += 5.8;
  });

  y += 5;
  if (y > 140) {
    doc.addPage();
    drawHeader('Tabella Pesi & Incidenza Polizze I.P.P.');
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 31, 66);
  doc.text('Griglia Pesi Polizze I.P.P. & Incidenza', marginX, y);
  y += 4;

  const pCols: { label: string; width: number; align: 'left' | 'right' }[] = [
    { label: 'Polizza / Garanzia', width: 75, align: 'left' },
    { label: 'Criterio Applicazione', width: 82, align: 'left' },
    { label: 'Peso', width: 18, align: 'right' },
    { label: `Attive (${report.ytdCutoffLabel})`, width: 26, align: 'right' },
    { label: `Punti (${report.ytdCutoffLabel})`, width: 26, align: 'right' },
    { label: 'Attive Anno', width: 26, align: 'right' },
    { label: 'Punti Anno', width: 28, align: 'right' },
  ];

  doc.setFillColor(241, 245, 249);
  doc.rect(marginX, y, contentW, 6.2, 'F');
  doc.setFontSize(6.7);
  doc.setTextColor(51, 65, 85);
  let px = marginX;
  for (const c of pCols) {
    doc.text(c.label, c.align === 'right' ? px + c.width - 1.4 : px + 1.4, y + 4.2, { align: c.align });
    px += c.width;
  }
  y += 6.6;

  report.policyBreakdown.forEach((p, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, y - 0.3, contentW, 5.4, 'F');
    }
    const vals = [
      p.label,
      p.criterio,
      p.peso.toFixed(1),
      String(p.praticheAttiveYtd),
      p.puntiTotaliYtd.toFixed(1),
      String(p.praticheAttiveAnno),
      p.puntiTotaliAnno.toFixed(1),
    ];
    let cx = marginX;
    doc.setFontSize(6.5);
    doc.setTextColor(15, 23, 42);
    vals.forEach((v, ci) => {
      doc.setFont('helvetica', ci === 0 || ci === 2 ? 'bold' : 'normal');
      const c = pCols[ci];
      doc.text(doc.splitTextToSize(v, c.width - 2)[0] || '', c.align === 'right' ? cx + c.width - 1.4 : cx + 1.4, y + 3.6, {
        align: c.align,
      });
      cx += c.width;
    });
    y += 5.4;
  });

  const stamp = new Date().toISOString().slice(0, 10);
  doc.save(`FI_Indici_PVR_FPR_IPP_${report.year}_${compMeta.shortLabel.replace(/\s+/g, '_')}_${stamp}.pdf`);
}

// ============================================================================
// REPORT SPECIALE 4 — VENDUTO PER STRUTTURA (NUMERO, PERCENTUALE, MARGINE NETTO)
// ============================================================================

export interface FiStrutturaMonthCell {
  pratiche: number;
  quotaPratichePct: number;
  volume: number;
  scontoPush: number;
  margineNetto: number;
  quotaMarginePct: number;
}

export interface FiStrutturaPeriodSummary {
  pratiche: number;
  quotaPratichePct: number;
  volume: number;
  scontoPush: number;
  margineNetto: number;
  quotaMarginePct: number;
  margineMedio: number;
}

export interface FiStrutturaMonthlyRow {
  strutturaKey: string;
  label: string;
  months: Record<string, FiStrutturaMonthCell>; // '01'..'12'
  ytd: FiStrutturaPeriodSummary;
  annual: FiStrutturaPeriodSummary;
}

export interface FiStrutturaMonthlyReport {
  year: number;
  ytdCutoffMonth: string;
  ytdCutoffLabel: string;
  rows: FiStrutturaMonthlyRow[];
  monthlyTotals: Record<string, FiStrutturaMonthCell>;
  grandTotalYtd: FiStrutturaPeriodSummary;
  grandTotalAnnual: FiStrutturaPeriodSummary;
}

const ORDERED_STRUTTURA_KEYS: string[] = [
  'LINEARE',
  'FIDELIZZANTE',
  'DOPPIO_PERIODO',
  'LEASING',
  'NOLEGGIO',
];

export function computeFiStrutturaMonthlyReport(
  sales: BackOfficeSaleDoc[],
  year: number,
  filters: FiAnalyticsFilters,
  ytdCutoffMonth = '12'
): FiStrutturaMonthlyReport {
  const cutoff = normalizeCutoffMonth(ytdCutoffMonth);
  const cutoffNum = Number(cutoff);
  const ytdCutoffLabel = formatYtdRangeLabel(cutoff);

  interface RawStrAcc {
    pratiche: number;
    volume: number;
    scontoPush: number;
    margineNetto: number;
  }
  const emptyAcc = (): RawStrAcc => ({
    pratiche: 0,
    volume: 0,
    scontoPush: 0,
    margineNetto: 0,
  });

  const strMap = new Map<
    string,
    { months: Record<string, RawStrAcc>; ytd: RawStrAcc; annual: RawStrAcc }
  >();

  const ensureStr = (key: string) => {
    let entry = strMap.get(key);
    if (!entry) {
      const mRec: Record<string, RawStrAcc> = {};
      for (const m of FI_MONTH_CODES) mRec[m] = emptyAcc();
      entry = { months: mRec, ytd: emptyAcc(), annual: emptyAcc() };
      strMap.set(key, entry);
    }
    return entry;
  };

  for (const key of ORDERED_STRUTTURA_KEYS) {
    ensureStr(key);
  }

  const mTotRaw: Record<string, RawStrAcc> = {};
  for (const m of FI_MONTH_CODES) mTotRaw[m] = emptyAcc();
  const ytdTotRaw = emptyAcc();
  const annTotRaw = emptyAcc();

  for (const s of sales) {
    if (
      s.statoPratica === 'ANNULLATA' ||
      isStornoContract(s) ||
      isContractReversed(s) ||
      isAutoImmatricolazione(s) ||
      isManualImmatricolazione(s) ||
      isManualFiLiquidazione(s) ||
      !isFiPaymentMethod(s.modalitaPagamento)
    ) {
      continue;
    }

    const ym = getSaleYearMonth(s);
    if (!ym || ym.year !== year) continue;
    if (!matchesNonPeriodFiFilters(s, filters, true)) continue;

    const strKey = getSaleStrutturaKey(s);
    const entry = ensureStr(strKey);
    const mn = computeFiMargineNettoPratica(s);
    const volume = s.fiCapitaleFinanziato || s.fiImportoDaLiquidare || s.fiImportoFinanziato || 0;
    const isInYtd = Number(ym.month) <= cutoffNum;

    const add = (acc: RawStrAcc) => {
      acc.pratiche += 1;
      acc.volume = roundCurrency(acc.volume + volume);
      acc.scontoPush = roundCurrency(acc.scontoPush + mn.scontoPush);
      acc.margineNetto = roundCurrency(acc.margineNetto + mn.margineNetto);
    };

    add(entry.months[ym.month]);
    add(entry.annual);
    add(mTotRaw[ym.month]);
    add(annTotRaw);

    if (isInYtd) {
      add(entry.ytd);
      add(ytdTotRaw);
    }
  }

  const calcSharePct = (num: number, den: number): number =>
    Math.abs(den) > 0.001 ? Math.round((num / den) * 1000) / 10 : 0;

  const buildSummary = (
    acc: RawStrAcc,
    totPratiche: number,
    totMargine: number
  ): FiStrutturaPeriodSummary => ({
    pratiche: acc.pratiche,
    quotaPratichePct: totPratiche > 0 ? Math.round((acc.pratiche / totPratiche) * 1000) / 10 : 0,
    volume: roundCurrency(acc.volume),
    scontoPush: roundCurrency(acc.scontoPush),
    margineNetto: roundCurrency(acc.margineNetto),
    quotaMarginePct: calcSharePct(acc.margineNetto, totMargine),
    margineMedio: acc.pratiche > 0 ? roundCurrency(acc.margineNetto / acc.pratiche) : 0,
  });

  const allKeys = Array.from(strMap.keys()).filter((k) => {
    if (ORDERED_STRUTTURA_KEYS.includes(k)) return true;
    return (strMap.get(k)?.annual.pratiche || 0) > 0;
  });

  const rows: FiStrutturaMonthlyRow[] = allKeys.map((strutturaKey) => {
    const raw = strMap.get(strutturaKey)!;
    const months: Record<string, FiStrutturaMonthCell> = {};
    for (const m of FI_MONTH_CODES) {
      const cell = raw.months[m];
      const mt = mTotRaw[m];
      months[m] = {
        pratiche: cell.pratiche,
        quotaPratichePct:
          mt.pratiche > 0 ? Math.round((cell.pratiche / mt.pratiche) * 1000) / 10 : 0,
        volume: roundCurrency(cell.volume),
        scontoPush: roundCurrency(cell.scontoPush),
        margineNetto: roundCurrency(cell.margineNetto),
        quotaMarginePct: calcSharePct(cell.margineNetto, mt.margineNetto),
      };
    }

    return {
      strutturaKey,
      label: getSaleStrutturaLabel(strutturaKey),
      months,
      ytd: buildSummary(raw.ytd, ytdTotRaw.pratiche, ytdTotRaw.margineNetto),
      annual: buildSummary(raw.annual, annTotRaw.pratiche, annTotRaw.margineNetto),
    };
  });

  const monthlyTotals: Record<string, FiStrutturaMonthCell> = {};
  for (const m of FI_MONTH_CODES) {
    const mt = mTotRaw[m];
    monthlyTotals[m] = {
      pratiche: mt.pratiche,
      quotaPratichePct: mt.pratiche > 0 ? 100 : 0,
      volume: roundCurrency(mt.volume),
      scontoPush: roundCurrency(mt.scontoPush),
      margineNetto: roundCurrency(mt.margineNetto),
      quotaMarginePct: Math.abs(mt.margineNetto) > 0.001 ? 100 : 0,
    };
  }

  return {
    year,
    ytdCutoffMonth: cutoff,
    ytdCutoffLabel,
    rows,
    monthlyTotals,
    grandTotalYtd: buildSummary(ytdTotRaw, ytdTotRaw.pratiche, ytdTotRaw.margineNetto),
    grandTotalAnnual: buildSummary(annTotRaw, annTotRaw.pratiche, annTotRaw.margineNetto),
  };
}

export function exportFiStrutturaMonthlyToExcel(
  company: BackOfficeSaleCompany,
  report: FiStrutturaMonthlyReport
): void {
  const wb = XLSX.utils.book_new();
  const compMeta = BO_SALE_COMPANY_META[company];

  // Sheet 1: Riepilogo per Struttura (Nr, %, Margine Netto, % Margine — Prog. + Anno)
  const summaryRows = report.rows.map((r) => ({
    Struttura: r.label,
    [`Pratiche ${report.ytdCutoffLabel} (Nr.)`]: r.ytd.pratiche,
    [`Mix ${report.ytdCutoffLabel} (%)`]: r.ytd.quotaPratichePct,
    [`Margine Netto ${report.ytdCutoffLabel} (€)`]: r.ytd.margineNetto,
    [`Quota Marg. ${report.ytdCutoffLabel} (%)`]: r.ytd.quotaMarginePct,
    [`Pratiche Anno ${report.year} (Nr.)`]: r.annual.pratiche,
    [`Mix Anno (%)`]: r.annual.quotaPratichePct,
    [`Volume Finanziato Anno (€)`]: r.annual.volume,
    [`Sconti Push Detratti (€)`]: r.annual.scontoPush,
    [`Margine Netto Anno (€)`]: r.annual.margineNetto,
    [`Quota Marg. Anno (%)`]: r.annual.quotaMarginePct,
    [`Margine Medio (€)`]: r.annual.margineMedio,
  }));
  summaryRows.push({
    Struttura: 'TOTALE GENERALE',
    [`Pratiche ${report.ytdCutoffLabel} (Nr.)`]: report.grandTotalYtd.pratiche,
    [`Mix ${report.ytdCutoffLabel} (%)`]: report.grandTotalYtd.quotaPratichePct,
    [`Margine Netto ${report.ytdCutoffLabel} (€)`]: report.grandTotalYtd.margineNetto,
    [`Quota Marg. ${report.ytdCutoffLabel} (%)`]: report.grandTotalYtd.quotaMarginePct,
    [`Pratiche Anno ${report.year} (Nr.)`]: report.grandTotalAnnual.pratiche,
    [`Mix Anno (%)`]: report.grandTotalAnnual.quotaPratichePct,
    [`Volume Finanziato Anno (€)`]: report.grandTotalAnnual.volume,
    [`Sconti Push Detratti (€)`]: report.grandTotalAnnual.scontoPush,
    [`Margine Netto Anno (€)`]: report.grandTotalAnnual.margineNetto,
    [`Quota Marg. Anno (%)`]: report.grandTotalAnnual.quotaMarginePct,
    [`Margine Medio (€)`]: report.grandTotalAnnual.margineMedio,
  });
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(summaryRows), 'Riepilogo_Strutture');

  // Sheet 2: Margine Netto per Struttura / Mese
  const marginRows = report.rows.map((r) => {
    const rec: Record<string, string | number> = { Struttura: r.label };
    for (const m of FI_MONTH_CODES) {
      rec[FI_MONTH_SHORT_IT[m]] = r.months[m].margineNetto;
    }
    rec[`Prog. ${report.ytdCutoffLabel} (€)`] = r.ytd.margineNetto;
    rec[`Totale Anno (€)`] = r.annual.margineNetto;
    rec['Quota Marg. (%)'] = r.annual.quotaMarginePct;
    return rec;
  });
  const totMarg: Record<string, string | number> = { Struttura: 'TOTALE MENSILE' };
  for (const m of FI_MONTH_CODES) {
    totMarg[FI_MONTH_SHORT_IT[m]] = report.monthlyTotals[m].margineNetto;
  }
  totMarg[`Prog. ${report.ytdCutoffLabel} (€)`] = report.grandTotalYtd.margineNetto;
  totMarg[`Totale Anno (€)`] = report.grandTotalAnnual.margineNetto;
  totMarg['Quota Marg. (%)'] = report.grandTotalAnnual.quotaMarginePct;
  marginRows.push(totMarg);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(marginRows), 'Margine_Netto_Mese');

  // Sheet 3: Pratiche Nr e % per Struttura / Mese
  const countRows = report.rows.map((r) => {
    const rec: Record<string, string | number> = { Struttura: r.label };
    for (const m of FI_MONTH_CODES) {
      rec[`${FI_MONTH_SHORT_IT[m]} Nr.`] = r.months[m].pratiche;
      rec[`${FI_MONTH_SHORT_IT[m]} %`] = r.months[m].quotaPratichePct;
    }
    rec[`Prog. ${report.ytdCutoffLabel} Nr.`] = r.ytd.pratiche;
    rec[`Prog. ${report.ytdCutoffLabel} %`] = r.ytd.quotaPratichePct;
    rec['Totale Anno Nr.'] = r.annual.pratiche;
    rec['Mix Anno %'] = r.annual.quotaPratichePct;
    return rec;
  });
  const totCnt: Record<string, string | number> = { Struttura: 'TOTALE MENSILE' };
  for (const m of FI_MONTH_CODES) {
    totCnt[`${FI_MONTH_SHORT_IT[m]} Nr.`] = report.monthlyTotals[m].pratiche;
    totCnt[`${FI_MONTH_SHORT_IT[m]} %`] = report.monthlyTotals[m].quotaPratichePct;
  }
  totCnt[`Prog. ${report.ytdCutoffLabel} Nr.`] = report.grandTotalYtd.pratiche;
  totCnt[`Prog. ${report.ytdCutoffLabel} %`] = report.grandTotalYtd.quotaPratichePct;
  totCnt['Totale Anno Nr.'] = report.grandTotalAnnual.pratiche;
  totCnt['Mix Anno %'] = report.grandTotalAnnual.quotaPratichePct;
  countRows.push(totCnt);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(countRows), 'Pratiche_Mix_Mese');

  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(
    wb,
    `FI_Venduto_Strutture_${report.year}_${compMeta.shortLabel.replace(/\s+/g, '_')}_${stamp}.xlsx`
  );
}

export function printFiStrutturaMonthlyPdf(
  company: BackOfficeSaleCompany,
  report: FiStrutturaMonthlyReport,
  operatorName: string
): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const compMeta = BO_SALE_COMPANY_META[company];
  const marginX = 8;
  const pageW = 297;
  const contentW = pageW - marginX * 2;
  let y = 12;

  const fmtEuroInt = (v: number) =>
    v === 0
      ? '-'
      : new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 }).format(Math.round(v));

  doc.setFillColor(11, 31, 66);
  doc.rect(0, 0, pageW, 20, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(
    `VENDUTO F&I PER STRUTTURA (NR · % · MARGINE NETTO) — ANNO ${report.year} — ${compMeta.shortLabel.toUpperCase()}`,
    marginX,
    9
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.text(
    `Progressivo alla data: ${report.ytdCutoffLabel} · Margine Netto Finanziamenti (detratti Sconti Push) · Operatore: ${operatorName}`,
    marginX,
    15.5
  );
  y = 25;

  // Table 1: Riepilogo per Struttura (YTD + Anno)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 31, 66);
  doc.text(`Riepilogo per Struttura Venduta (Progressivo ${report.ytdCutoffLabel} e Totale Anno ${report.year})`, marginX, y);
  y += 4;

  const sCols: { label: string; width: number; align: 'left' | 'right' }[] = [
    { label: 'Struttura', width: 53, align: 'left' },
    { label: `Nr. (${report.ytdCutoffLabel})`, width: 20, align: 'right' },
    { label: `Mix % (${report.ytdCutoffLabel})`, width: 22, align: 'right' },
    { label: `Marg. Netto (${report.ytdCutoffLabel})`, width: 32, align: 'right' },
    { label: 'Nr. Anno', width: 20, align: 'right' },
    { label: 'Mix % Anno', width: 22, align: 'right' },
    { label: 'Volume Anno', width: 30, align: 'right' },
    { label: 'Push Detr.', width: 24, align: 'right' },
    { label: 'Marg. Netto Anno', width: 32, align: 'right' },
    { label: 'Media/Pr.', width: 26, align: 'right' },
  ];

  doc.setFillColor(241, 245, 249);
  doc.rect(marginX, y, contentW, 6.5, 'F');
  doc.setFontSize(6.6);
  doc.setTextColor(51, 65, 85);
  let x = marginX;
  for (const c of sCols) {
    doc.text(c.label, c.align === 'right' ? x + c.width - 1.3 : x + 1.3, y + 4.4, { align: c.align });
    x += c.width;
  }
  y += 7;

  report.rows.forEach((row, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, y - 0.3, contentW, 6.4, 'F');
    }
    const vals = [
      row.label,
      String(row.ytd.pratiche),
      `${row.ytd.quotaPratichePct.toFixed(1)}%`,
      `€ ${fmtEuroInt(row.ytd.margineNetto)}`,
      String(row.annual.pratiche),
      `${row.annual.quotaPratichePct.toFixed(1)}%`,
      `€ ${fmtEuroInt(row.annual.volume)}`,
      row.annual.scontoPush > 0 ? `-€ ${fmtEuroInt(row.annual.scontoPush)}` : '€ 0',
      `€ ${fmtEuroInt(row.annual.margineNetto)}`,
      `€ ${fmtEuroInt(row.annual.margineMedio)}`,
    ];
    let cx = marginX;
    doc.setFontSize(6.8);
    doc.setTextColor(15, 23, 42);
    vals.forEach((v, ci) => {
      doc.setFont('helvetica', ci === 0 || ci === 3 || ci === 8 ? 'bold' : 'normal');
      const c = sCols[ci];
      doc.text(v, c.align === 'right' ? cx + c.width - 1.3 : cx + 1.3, y + 4.2, { align: c.align });
      cx += c.width;
    });
    y += 6.4;
  });

  // Grand total row for Table 1
  doc.setFillColor(11, 31, 66);
  doc.rect(marginX, y, contentW, 7, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.9);
  const totS = [
    'TOTALE GENERALE',
    String(report.grandTotalYtd.pratiche),
    `${report.grandTotalYtd.quotaPratichePct.toFixed(1)}%`,
    `€ ${fmtEuroInt(report.grandTotalYtd.margineNetto)}`,
    String(report.grandTotalAnnual.pratiche),
    `${report.grandTotalAnnual.quotaPratichePct.toFixed(1)}%`,
    `€ ${fmtEuroInt(report.grandTotalAnnual.volume)}`,
    `-€ ${fmtEuroInt(report.grandTotalAnnual.scontoPush)}`,
    `€ ${fmtEuroInt(report.grandTotalAnnual.margineNetto)}`,
    `€ ${fmtEuroInt(report.grandTotalAnnual.margineMedio)}`,
  ];
  let tx = marginX;
  totS.forEach((v, ci) => {
    const c = sCols[ci];
    doc.text(v, c.align === 'right' ? tx + c.width - 1.3 : tx + 1.3, y + 4.7, { align: c.align });
    tx += c.width;
  });
  y += 12;

  // Table 2: Dettaglio Mensile Margine Netto (€) & Nr. Pratiche per Struttura
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(11, 31, 66);
  doc.text(`Dettaglio Mensile per Struttura (Margine Netto € e Nr. Pratiche) — ${report.year}`, marginX, y);
  y += 4;

  // Cols: Struttura (41) + 12 * 16 (192) + Prog (24) + Anno (24) = 281mm
  const mCols: { label: string; width: number; align: 'left' | 'right' }[] = [
    { label: 'Struttura', width: 41, align: 'left' },
    ...FI_MONTH_CODES.map((m) => ({ label: FI_MONTH_SHORT_IT[m], width: 16, align: 'right' as const })),
    { label: `Prog. ${report.ytdCutoffLabel}`, width: 24, align: 'right' },
    { label: `Anno ${report.year}`, width: 24, align: 'right' },
  ];

  doc.setFillColor(241, 245, 249);
  doc.rect(marginX, y, contentW, 6.5, 'F');
  doc.setFontSize(6.5);
  doc.setTextColor(51, 65, 85);
  let mx = marginX;
  for (const c of mCols) {
    doc.text(c.label, c.align === 'right' ? mx + c.width - 1.1 : mx + 1.1, y + 4.3, { align: c.align });
    mx += c.width;
  }
  y += 7;

  report.rows.forEach((row, idx) => {
    if (idx % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(marginX, y - 0.3, contentW, 8, 'F');
    }
    let cx = marginX;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(15, 23, 42);
    doc.text(doc.splitTextToSize(row.label, mCols[0].width - 2)[0] || '', cx + 1.1, y + 4.6);
    cx += mCols[0].width;

    FI_MONTH_CODES.forEach((m, mi) => {
      const cell = row.months[m];
      const w = mCols[mi + 1].width;
      if (cell.pratiche === 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.4);
        doc.setTextColor(148, 163, 184);
        doc.text('-', cx + w - 1.1, y + 4.6, { align: 'right' });
      } else {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.4);
        doc.setTextColor(11, 31, 66);
        doc.text(fmtEuroInt(cell.margineNetto), cx + w - 1.1, y + 3.4, { align: 'right' });
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.6);
        doc.setTextColor(100, 116, 139);
        doc.text(`${cell.pratiche} (${cell.quotaPratichePct.toFixed(0)}%)`, cx + w - 1.1, y + 6.6, {
          align: 'right',
        });
      }
      cx += w;
    });

    const wP = mCols[mCols.length - 2].width;
    const wA = mCols[mCols.length - 1].width;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(30, 58, 138);
    doc.text(fmtEuroInt(row.ytd.margineNetto), cx + wP - 1.1, y + 3.4, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.7);
    doc.text(`${row.ytd.pratiche} (${row.ytd.quotaPratichePct.toFixed(1)}%)`, cx + wP - 1.1, y + 6.6, {
      align: 'right',
    });
    cx += wP;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(5, 150, 105);
    doc.text(fmtEuroInt(row.annual.margineNetto), cx + wA - 1.1, y + 3.4, { align: 'right' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(5.7);
    doc.setTextColor(71, 85, 105);
    doc.text(`${row.annual.pratiche} (${row.annual.quotaPratichePct.toFixed(1)}%)`, cx + wA - 1.1, y + 6.6, {
      align: 'right',
    });

    y += 8.2;
  });

  // Footer monthly totals
  doc.setFillColor(11, 31, 66);
  doc.rect(marginX, y, contentW, 8, 'F');
  let fx = marginX;
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.7);
  doc.text('TOTALE MENSILE (€)', fx + 1.1, y + 4.9);
  fx += mCols[0].width;
  FI_MONTH_CODES.forEach((m, mi) => {
    const mt = report.monthlyTotals[m];
    const w = mCols[mi + 1].width;
    doc.setFontSize(6.4);
    doc.text(mt.pratiche > 0 ? fmtEuroInt(mt.margineNetto) : '-', fx + w - 1.1, y + 3.5, { align: 'right' });
    if (mt.pratiche > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.6);
      doc.text(`${mt.pratiche} pr.`, fx + w - 1.1, y + 6.7, { align: 'right' });
      doc.setFont('helvetica', 'bold');
    }
    fx += w;
  });
  const wP = mCols[mCols.length - 2].width;
  const wA = mCols[mCols.length - 1].width;
  doc.setFontSize(6.6);
  doc.text(fmtEuroInt(report.grandTotalYtd.margineNetto), fx + wP - 1.1, y + 3.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.7);
  doc.text(`${report.grandTotalYtd.pratiche} pr.`, fx + wP - 1.1, y + 6.7, { align: 'right' });
  fx += wP;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.text(fmtEuroInt(report.grandTotalAnnual.margineNetto), fx + wA - 1.1, y + 3.5, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.7);
  doc.text(`${report.grandTotalAnnual.pratiche} pr.`, fx + wA - 1.1, y + 6.7, { align: 'right' });

  const stamp = new Date().toISOString().slice(0, 10);
  doc.save(`FI_Venduto_Strutture_${report.year}_${compMeta.shortLabel.replace(/\s+/g, '_')}_${stamp}.pdf`);
}



