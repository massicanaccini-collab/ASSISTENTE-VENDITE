import { jsPDF } from 'jspdf';
import { DEFAULT_RIEPILOGO_SCONTI_CATALOG } from '../constants/riepilogoScontiCatalog';
import type {
  RiepilogoFinanziamentoType,
  RiepilogoKmZeroExtraCostType,
  RiepilogoKmZeroStrisciataItem,
  RiepilogoKmZeroStrisciataType,
  RiepilogoScontiCatalogDoc,
  RiepilogoScontiData,
} from '../types';
import { formatEuro } from './currency';

const NAVY: [number, number, number] = [11, 31, 66];
const NAVY_MID: [number, number, number] = [22, 53, 107];
const CRIMSON: [number, number, number] = [176, 0, 20];
const EMERALD: [number, number, number] = [22, 163, 74];
const INK: [number, number, number] = [15, 23, 42];
const SLATE_700: [number, number, number] = [38, 50, 68];
const SLATE_500: [number, number, number] = [71, 85, 105];
const BORDER_LIGHT: [number, number, number] = [194, 206, 220];
const SURFACE_SOFT: [number, number, number] = [248, 250, 252];
const SURFACE_STRIP: [number, number, number] = [238, 243, 249];
const AMBER_BG: [number, number, number] = [254, 243, 199];
const AMBER_TEXT: [number, number, number] = [146, 64, 14];
const BLUE_TINT: [number, number, number] = [239, 246, 255];
const BLUE_BORDER: [number, number, number] = [173, 209, 252];
const BLUE_TEXT: [number, number, number] = [23, 52, 128];

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 6.5;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 197mm
const COL_GAP = 3.2;
const HALF_W = (CONTENT_W - COL_GAP) / 2; // 96.9mm

export const RIEPILOGO_PRESENTAZIONE_FIXED_COST = 60;

export const KM_ZERO_STRISCIATA_OPTIONS: ReadonlyArray<{
  value: RiepilogoKmZeroStrisciataType;
  label: string;
  requiresDescription: boolean;
  isNegative: boolean;
  placeholder?: string;
}> = [
  {
    value: 'VOLTURE_KM_ZERO',
    label: 'Volture KM Zero',
    requiresDescription: false,
    isNegative: false,
  },
  {
    value: 'VOLTURINO_PERMUTA',
    label: 'Volturino Permuta',
    requiresDescription: false,
    isNegative: false,
  },
  {
    value: 'SPESE_ROTTAMAZIONE',
    label: 'Spese Rottamazione',
    requiresDescription: false,
    isNegative: false,
  },
  {
    value: 'KIT_PRECONSEGNA',
    label: 'Kit Preconsegna',
    requiresDescription: false,
    isNegative: false,
  },
  {
    value: 'OPTIONAL',
    label: 'Optional',
    requiresDescription: true,
    isNegative: false,
    placeholder: 'Es. Vernice metallizzata, Pack Tech, Tetto panoramico...',
  },
  {
    value: 'POLIZZE_ASSICURATIVE',
    label: 'Polizze Assicurative',
    requiresDescription: true,
    isNegative: false,
    placeholder: 'Es. Furto/Incendio, Kasko, CPI...',
  },
  {
    value: 'SERVIZI_OFFICINA',
    label: 'Servizi Officina',
    requiresDescription: true,
    isNegative: false,
    placeholder: 'Es. Tagliandi, manutenzione programmata...',
  },
  {
    value: 'ESTENSIONE_GARANZIA',
    label: 'Estensione Garanzia',
    requiresDescription: true,
    isNegative: false,
    placeholder: 'Es. Estensione +24/+36 mesi...',
  },
  {
    value: 'ACCESSORI_AFTER_MARKET',
    label: 'Accessori After Market',
    requiresDescription: true,
    isNegative: false,
    placeholder: 'Es. Sensori parcheggio, pellicole, antifurto...',
  },
  {
    value: 'ALTRE_SPESE_VARIE',
    label: 'Altre Spese Varie',
    requiresDescription: true,
    isNegative: false,
    placeholder: 'Descrivi la spesa aggiuntiva...',
  },
  {
    value: 'SCONTI_PUSH',
    label: 'Sconti Push',
    requiresDescription: false,
    isNegative: true,
  },
  {
    value: 'SCONTI_EXTRA',
    label: 'Sconti Extra',
    requiresDescription: true,
    isNegative: true,
    placeholder: 'Descrivi lo sconto extra applicato...',
  },
  {
    value: 'VALORE_USATO_PERMUTA',
    label: 'Valore Usato in Permuta',
    requiresDescription: true,
    isNegative: true,
    placeholder: 'Es. Modello / targa vettura in permuta...',
  },
  {
    value: 'ALTRI_IMPORTI_NEGATIVI',
    label: 'Altri Importi Negativi',
    requiresDescription: true,
    isNegative: true,
    placeholder: 'Descrivi la detrazione / importo negativo...',
  },
];

export function getKmZeroStrisciataOption(tipo: RiepilogoKmZeroStrisciataType) {
  return KM_ZERO_STRISCIATA_OPTIONS.find((opt) => opt.value === tipo);
}

export function getKmZeroStrisciataLabel(tipo: RiepilogoKmZeroStrisciataType): string {
  return getKmZeroStrisciataOption(tipo)?.label ?? tipo;
}

export function kmZeroStrisciataNeedsDescription(tipo: RiepilogoKmZeroStrisciataType): boolean {
  return Boolean(getKmZeroStrisciataOption(tipo)?.requiresDescription);
}

export function isKmZeroStrisciataNegative(tipo: RiepilogoKmZeroStrisciataType): boolean {
  return Boolean(getKmZeroStrisciataOption(tipo)?.isNegative);
}

export function getPopulatedKmZeroStrisciataRows(
  rows?: RiepilogoKmZeroStrisciataItem[]
): RiepilogoKmZeroStrisciataItem[] {
  if (!Array.isArray(rows)) return [];
  return rows.filter((item) => {
    if (!item || typeof item !== 'object') return false;
    const amt = Number.isFinite(item.importo) ? Math.abs(item.importo) : 0;
    const desc = typeof item.descrizione === 'string' ? item.descrizione.trim() : '';
    return amt > 0 || desc !== '';
  });
}

// Legacy helper kept for backward compatibility if old records are inspected
export function getKmZeroExtraCostLabel(tipo: RiepilogoKmZeroExtraCostType): string {
  const map: Record<RiepilogoKmZeroExtraCostType, string> = {
    SPESE_VOLTURE_KM_ZERO: 'Spese Volture KM Zero',
    SPESE_VOLTURE_PERMUTA: 'Spese Volture Permuta',
    KIT_PRECONSEGNA: 'Kit Preconsegna',
    ACCESSORI_AFTER_MARKET: 'Accessori After Market',
    ALTRE_SPESE_VARIE: 'Altre Spese Varie',
  };
  return map[tipo] ?? tipo;
}

export interface RiepilogoScontiTotals {
  totaleAltriCostiKmZero: number;
  prezzoKmZero: number;
  quotaUsatoRiferimento: number;
  prezzoRiferimento: number;
  baseCalcoloSconto: number;
  valoreScontoStandard: number;
  totaleScontiExtra: number;
  totaleScontiConcessionaria: number;
  totaleIncentivi: number;
  costoMediazione: number;
  costoPresentazione: number;
  totaleTeorico: number;
  deltaBase: number;
  delta: number;
  hasKmZeroStrisciata: boolean;
  totaleStrisciataPositivi: number;
  totaleStrisciataNegativi: number;
  totaleStrisciataKmZero: number;
  prezzoPattuitoStrisciataKmZero: number;
  deltaStrisciataKmZero: number;
  scostamentoStrisciataDelta: number;
  strisciataQuadraConDelta: boolean;
}

export interface RiepilogoScontiUsedCertificationMeta {
  certifiedByName: string;
  certifiedByEmail: string;
  certifiedAtLabel: string;
  digitalSignatureCode: string;
  notes?: string;
}

export interface RiepilogoScontiCertificationMeta {
  protocollo: string;
  certificateCode: string;
  digitalSignatureCode: string;
  certifiedByName: string;
  certifiedByEmail: string;
  certifiedAtLabel: string;
  revisionCount?: number;
  certifierNotes?: string;
  usedCertification?: RiepilogoScontiUsedCertificationMeta | null;
}

export function computeRiepilogoScontiTotals(data: RiepilogoScontiData): RiepilogoScontiTotals {
  const listino = Number.isFinite(data.listinoKmZero) ? data.listinoKmZero : 0;
  const scontoKm =
    data.tipoVettura === 'KMZERO' && Number.isFinite(data.scontoKmZero) ? data.scontoKmZero : 0;
  const totaleAltriCostiKmZero = 0;
  const prezzoKmZero = data.tipoVettura === 'KMZERO' ? listino - scontoKm : 0;

  const permutaLordo = Number.isFinite(data.permutaLordo) ? data.permutaLordo : 0;
  const permutaNetto = Number.isFinite(data.permutaNetto) ? data.permutaNetto : 0;
  const quotaUsatoRiferimento = data.rottamazione
    ? 0
    : data.detrIva40
      ? permutaNetto
      : permutaLordo;

  const isNuova = data.tipoVettura === 'NUOVA';
  const prezzoLinkFiat =
    isNuova && Number.isFinite(data.prezzoLinkFiat) ? data.prezzoLinkFiat : 0;
  const prezzoRiferimento = isNuova ? prezzoLinkFiat : prezzoKmZero;
  const baseCalcoloSconto = isNuova ? prezzoRiferimento - 750 : 0;

  const perc = isNuova && Number.isFinite(data.percScontoStandard) ? data.percScontoStandard : 0;
  const valoreScontoStandard =
    isNuova && baseCalcoloSconto > 0 ? baseCalcoloSconto * (perc / 100) : 0;

  const totaleScontiExtra = data.scontiExtra.reduce(
    (sum, item) => sum + (Number.isFinite(item.importo) ? item.importo : 0),
    0
  );
  const totaleScontiConcessionaria = valoreScontoStandard + totaleScontiExtra;

  const totaleIncentivi = isNuova
    ? data.incentivi.reduce(
        (sum, item) => sum + (Number.isFinite(item.importo) ? item.importo : 0),
        0
      )
    : 0;

  const costoMediazione =
    data.hasMediazione && Number.isFinite(data.mediazioneCosto)
      ? Math.max(0, Number(data.mediazioneCosto))
      : 0;
  const costoPresentazione = data.hasPresentazione ? RIEPILOGO_PRESENTAZIONE_FIXED_COST : 0;

  const totaleTeorico =
    quotaUsatoRiferimento +
    scontoKm +
    totaleScontiConcessionaria +
    totaleIncentivi;
  const totaleEffettivo = Number.isFinite(data.totaleEffettivo) ? data.totaleEffettivo : 0;
  const deltaBase = totaleEffettivo - totaleTeorico;
  const delta = deltaBase - costoMediazione - costoPresentazione;

  const populatedStrisciata =
    data.tipoVettura === 'KMZERO' ? getPopulatedKmZeroStrisciataRows(data.kmZeroStrisciata) : [];
  let totaleStrisciataPositivi = 0;
  let totaleStrisciataNegativi = 0;
  for (const row of populatedStrisciata) {
    const mag = Number.isFinite(row.importo) ? Math.abs(row.importo) : 0;
    if (isKmZeroStrisciataNegative(row.tipo)) {
      totaleStrisciataNegativi += mag;
    } else {
      totaleStrisciataPositivi += mag;
    }
  }
  const prezzoPattuitoStrisciataKmZero =
    data.tipoVettura === 'KMZERO' && Number.isFinite(data.kmZeroStrisciataPrezzoPattuito)
      ? Math.max(0, Number(data.kmZeroStrisciataPrezzoPattuito))
      : 0;
  const hasKmZeroStrisciata =
    data.tipoVettura === 'KMZERO' &&
    (populatedStrisciata.length > 0 || prezzoPattuitoStrisciataKmZero > 0);
  const totaleStrisciataKmZero =
    data.tipoVettura === 'KMZERO'
      ? Math.round((prezzoKmZero + totaleStrisciataPositivi - totaleStrisciataNegativi) * 100) /
        100
      : 0;
  const deltaStrisciataKmZero =
    data.tipoVettura === 'KMZERO'
      ? Math.round((totaleStrisciataKmZero - prezzoPattuitoStrisciataKmZero) * 100) / 100
      : 0;
  const scostamentoStrisciataDelta =
    Math.round((deltaStrisciataKmZero - delta) * 100) / 100;
  const strisciataQuadraConDelta = Math.abs(scostamentoStrisciataDelta) <= 0.005;

  return {
    totaleAltriCostiKmZero,
    prezzoKmZero,
    quotaUsatoRiferimento,
    prezzoRiferimento,
    baseCalcoloSconto,
    valoreScontoStandard,
    totaleScontiExtra,
    totaleScontiConcessionaria,
    totaleIncentivi,
    costoMediazione,
    costoPresentazione,
    totaleTeorico,
    deltaBase,
    delta,
    hasKmZeroStrisciata,
    totaleStrisciataPositivi,
    totaleStrisciataNegativi,
    totaleStrisciataKmZero,
    prezzoPattuitoStrisciataKmZero,
    deltaStrisciataKmZero,
    scostamentoStrisciataDelta,
    strisciataQuadraConDelta,
  };
}

export function hasRiepilogoValuedTradeIn(data: RiepilogoScontiData): boolean {
  if (data.rottamazione) return false;
  return Boolean(
    data.usatoVgf ||
      data.fonteQuotazione !== '' ||
      (Number.isFinite(data.permutaLordo) && data.permutaLordo > 0) ||
      (data.detrIva40 && Number.isFinite(data.permutaNetto) && data.permutaNetto > 0)
  );
}

export function hasRiepilogoUsatoOrRottamazione(data: RiepilogoScontiData): boolean {
  return Boolean(data.rottamazione || hasRiepilogoValuedTradeIn(data));
}

export const FINANZIAMENTO_TYPE_LABELS: Record<Exclude<RiepilogoFinanziamentoType, ''>, string> = {
  LINEARE: 'LINEARE',
  DOPPIO_PERIODO: 'DOPPIO PERIODO',
  FIDELIZZANTE: 'FIDELIZZANTE',
  LEASING: 'LEASING',
  NOLEGGIO: 'NOLEGGIO',
};

function safeText(value: unknown): string {
  return String(value ?? '')
    .replace(/\u2014|\u2013/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u00A0/g, ' ')
    .replace(/\u2022/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF€]/g, '')
    .trim();
}

function formatDateIt(iso: string): string {
  const raw = (iso || '').trim();
  if (!raw) return '-';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-');
    return `${d}/${m}/${y}`;
  }
  return safeText(raw) || '-';
}

function formatEuroSafe(amount: number, showZero = true): string {
  const num = Number.isFinite(amount) ? amount : 0;
  if (!showZero && num === 0) return '-';
  const sign = num < 0 ? '-' : '';
  return `${sign}${formatEuro(Math.abs(num))}`;
}

function clampText(doc: jsPDF, text: string, maxW: number): string {
  const clean = safeText(text);
  if (!clean) return '-';
  if (doc.getTextWidth(clean) <= maxW) return clean;
  let out = clean;
  while (out.length > 1 && doc.getTextWidth(`${out}...`) > maxW) {
    out = out.slice(0, -1);
  }
  return `${out.trim()}...`;
}

function drawCardBox(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  num: string,
  title: string,
  rightBadge?: string
): number {
  const headerH = 6.8;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.34);
  doc.roundedRect(x, y, w, h, 1.6, 1.6, 'FD');

  doc.setFillColor(...SURFACE_SOFT);
  doc.roundedRect(x + 0.16, y + 0.16, w - 0.32, headerH, 1.4, 1.4, 'F');
  doc.rect(x + 0.16, y + headerH - 1.8, w - 0.32, 2.0, 'F');

  doc.setFillColor(...CRIMSON);
  doc.rect(x, y + 1.0, 1.7, headerH - 2.0, 'F');

  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.24);
  doc.line(x, y + headerH, x + w, y + headerH);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(...CRIMSON);
  doc.text(num, x + 3.2, y + 4.7);

  let badgeW = 0;
  if (rightBadge) {
    const cleanBadge = safeText(rightBadge).toUpperCase();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    doc.setTextColor(...SLATE_500);
    badgeW = doc.getTextWidth(cleanBadge) + 3.5;
    doc.text(cleanBadge, x + w - 2.6, y + 4.7, { align: 'right' });
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.3);
  doc.setTextColor(...NAVY);
  const titleMaxW = Math.max(18, w - 11.4 - badgeW);
  doc.text(clampText(doc, safeText(title).toUpperCase(), titleMaxW), x + 8.8, y + 4.7);

  return y + headerH;
}

function drawField(
  doc: jsPDF,
  x: number,
  y: number,
  maxW: number,
  label: string,
  value: string,
  opts?: { mono?: boolean; highlight?: boolean; size?: number; align?: 'left' | 'right' }
) {
  const align = opts?.align ?? 'left';
  const anchorX = align === 'right' ? x + maxW : x;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.setTextColor(...SLATE_500);
  doc.text(safeText(label).toUpperCase(), anchorX, y, { align });

  doc.setFont(opts?.mono ? 'courier' : 'helvetica', 'bold');
  doc.setFontSize(opts?.size ?? (opts?.mono ? 8.5 : 8.7));
  doc.setTextColor(...(opts?.highlight ? NAVY : INK));
  doc.text(clampText(doc, value || '-', maxW), anchorX, y + 3.9, { align });
}

function drawHeader(
  doc: jsPDF,
  data: RiepilogoScontiData,
  certification?: RiepilogoScontiCertificationMeta
): number {
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, PAGE_W, 20.5, 'F');
  doc.setFillColor(...(certification ? EMERALD : CRIMSON));
  doc.rect(0, 20.5, PAGE_W, 1.3, 'F');

  // Monogram P/
  doc.setFillColor(...NAVY_MID);
  doc.roundedRect(MARGIN_X, 4.1, 12.2, 12.2, 1.8, 1.8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.6);
  doc.text('P', MARGIN_X + 3.2, 12.9);
  doc.setFillColor(200, 16, 46);
  doc.rect(MARGIN_X + 8.4, 6.9, 1.6, 7.0, 'F');

  // Company Title
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.6);
  doc.text(safeText(data.societa).toUpperCase(), MARGIN_X + 15.4, 9.9);

  doc.setTextColor(215, 224, 236);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.text(
    certification
      ? `GRUPPO PALMUCCI  |  CERTIFICATO UFFICIALE ${safeText(certification.certificateCode)}`
      : 'GRUPPO PALMUCCI  |  SCHEDA CONFIGURAZIONE VENDITA & QUADRATURA',
    MARGIN_X + 15.4,
    14.9
  );

  // Right Document Title
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.3);
  doc.text('RIEPILOGO SCONTI NUOVO KM ZERO', PAGE_W - MARGIN_X, 9.9, { align: 'right' });

  const tipoVettLabel = data.tipoVettura === 'KMZERO' ? 'VETTURA KM ZERO' : 'VETTURA NUOVA';
  const tipoPagLabel =
    data.tipoPagamento === 'FINANZIATO' ? 'RATEALE / LEASING / NOLEGGIO' : 'CONTANTI';
  doc.setTextColor(certification ? 134 : 252, certification ? 239 : 165, certification ? 172 : 165);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.text(
    certification
      ? `CERTIFICATO DIGITALMENTE  -  ${tipoVettLabel} / ${tipoPagLabel}`
      : `${tipoVettLabel}  -  ${tipoPagLabel}`,
    PAGE_W - MARGIN_X,
    14.9,
    { align: 'right' }
  );

  // Metadata Strip
  const stripY = 21.8;
  const stripH = 9.0;
  doc.setFillColor(...SURFACE_STRIP);
  doc.rect(0, stripY, PAGE_W, stripH, 'F');
  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.28);
  doc.line(0, stripY + stripH, PAGE_W, stripY + stripH);

  const drawMeta = (
    x: number,
    label: string,
    val: string,
    maxW: number,
    align: 'left' | 'right' = 'left'
  ) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.1);
    doc.setTextColor(...SLATE_500);
    doc.text(label, x, stripY + 3.3, { align });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(...NAVY);
    doc.text(clampText(doc, val, maxW), x, stripY + 7.4, { align });
  };

  drawMeta(MARGIN_X, 'SOCIETA / CONCESSIONARIA', data.societa, 60);
  drawMeta(MARGIN_X + 64, 'VENDITORE', (data.venditore || '-').toUpperCase(), 56);
  drawMeta(
    MARGIN_X + 124,
    certification ? 'PROTOCOLLO / CERTIFICATO' : 'CONFIGURAZIONE',
    certification
      ? `${certification.protocollo} / ${certification.certificateCode}`
      : `${tipoVettLabel} / ${data.tipoPagamento === 'FINANZIATO' ? 'FINANZIATO' : 'CONTANTI'}`,
    47
  );
  drawMeta(PAGE_W - MARGIN_X, 'DATA CONTRATTO', formatDateIt(data.dataContratto), 26, 'right');

  return stripY + stripH + 2.8;
}

export function downloadRiepilogoScontiPdf(
  data: RiepilogoScontiData,
  catalog: RiepilogoScontiCatalogDoc = DEFAULT_RIEPILOGO_SCONTI_CATALOG,
  certification?: RiepilogoScontiCertificationMeta
): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const totals = computeRiepilogoScontiTotals(data);
  const isNuova = data.tipoVettura === 'NUOVA';
  const isContanti = data.tipoPagamento === 'CONTANTI';
  const isFidelizzante = !isContanti && data.tipoFinanziamento === 'FIDELIZZANTE';

  let secCounter = 1;
  const nextSec = () => String(secCounter++).padStart(2, '0');

  const populatedExtraSconti = data.scontiExtra.filter(
    (s) => s.descrizione.trim() !== '' || s.importo > 0
  );
  const populatedIncentivi = isNuova
    ? data.incentivi.filter(
        (i) => i.descrizione.trim() !== '' || i.codice.trim() !== '' || i.importo > 0
      )
    : [];
  const populatedInsidea = (data.polizzeInsidea || []).filter(
    (p) => p.pacchetto !== '' || p.durataMesi !== '' || p.importo > 0
  );
  const populatedServiziFin = data.serviziCompresi
    .map((s) => s.servizio.trim())
    .filter(Boolean);

  const hasMopar = Boolean(
    (data.moparDescrizione || '').trim() || data.moparDurataMesi || (data.moparImporto || 0) > 0
  );
  const hasOfficina = Boolean(
    (data.officinaDescrizione || '').trim() ||
      data.officinaDurataMesi ||
      (data.officinaImporto || 0) > 0
  );
  const hasOptionalServices =
    hasMopar ||
    hasOfficina ||
    populatedInsidea.length > 0 ||
    Boolean(data.flexyPrimoCanoneOmaggio);
  const showCompactOptionalOnFin = !isContanti && hasOptionalServices;

  const cashPkgLabelMap = new Map(catalog.cashPackages.map((p) => [p.id, p.label]));
  const groupLabelMap = new Map(catalog.serviceGroups.map((g) => [g.id, g.label]));

  const maxScontiRows = Math.min(populatedExtraSconti.length, 5);
  const maxIncentiviRows = isNuova ? Math.min(populatedIncentivi.length, 6) : 0;
  const maxSideRows = isNuova
    ? Math.max(1 + maxScontiRows, Math.max(1, maxIncentiviRows))
    : Math.max(1, maxScontiRows);
  const hasLeftStrisciata = !isNuova && totals.hasKmZeroStrisciata;
  const STR_X = MARGIN_X;
  const STR_W = 60.5;
  const STR_GAP = 2.8;
  const MAIN_X = hasLeftStrisciata ? STR_X + STR_W + STR_GAP : MARGIN_X;
  const MAIN_W = hasLeftStrisciata ? CONTENT_W - STR_W - STR_GAP : CONTENT_W;
  const MAIN_COL_GAP = hasLeftStrisciata ? 2.6 : COL_GAP;
  const MAIN_HALF_W = (MAIN_W - MAIN_COL_GAP) / 2;

  const denseMode =
    maxSideRows >= 5 ||
    isFidelizzante ||
    populatedInsidea.length >= 3 ||
    showCompactOptionalOnFin;
  const ultraDense =
    showCompactOptionalOnFin &&
    (isFidelizzante ||
      maxSideRows >= 4 ||
      Boolean(data.hasMediazione) ||
      Boolean(data.hasPresentazione));
  const GAP = ultraDense ? 2.2 : denseMode ? 2.8 : 3.2;
  const TABLE_ROW_H = ultraDense ? 4.8 : denseMode ? 5.2 : 5.8;

  const bodyStartY = drawHeader(doc, data, certification);
  let y = bodyStartY;

  // =========================================================================
  // 01. IDENTIFICAZIONE CLIENTE E VEICOLO (Cleanly adapts to NUOVA vs KMZERO)
  // =========================================================================
  const clienteFull = `${data.clienteCognome || ''} ${data.clienteNome || ''}`.trim().toUpperCase();
  const card1H = 26.8;
  const c1Body = drawCardBox(
    doc,
    MAIN_X,
    y,
    MAIN_W,
    card1H,
    nextSec(),
    'Identificazione Cliente e Veicolo',
    data.marca ? `${data.marca}${data.modello ? ` - ${data.modello}` : ''}` : undefined
  );

  const p1X = MAIN_X + (hasLeftStrisciata ? 3.0 : 3.4);
  const clienteLabel =
    data.tipoCliente === 'AZIENDA'
      ? 'Ragione Sociale (Azienda)'
      : data.tipoCliente === 'DITTA_INDIVIDUALE'
        ? 'Cliente (Ditta Individuale)'
        : 'Cliente (Cognome e Nome)';

  if (hasLeftStrisciata) {
    drawField(doc, p1X, c1Body + 3.8, 54, clienteLabel, clienteFull || '-', {
      highlight: true,
      size: 8.5,
    });
    drawField(doc, p1X + 56, c1Body + 3.8, 28, 'Marca', (data.marca || '-').toUpperCase(), {
      highlight: true,
      size: 8.5,
    });
    drawField(doc, p1X + 86, c1Body + 3.8, 41.7, 'Modello', (data.modello || '-').toUpperCase(), {
      highlight: true,
      size: 8.5,
    });

    doc.setDrawColor(225, 232, 240);
    doc.setLineWidth(0.22);
    doc.line(p1X, c1Body + 10.2, MAIN_X + MAIN_W - 3.0, c1Body + 10.2);

    drawField(doc, p1X, c1Body + 13.8, 38, 'Allestimento', (data.allestimento || '-').toUpperCase(), {
      size: 8.2,
    });
    drawField(doc, p1X + 40, c1Body + 13.8, 44, 'Telaio (VIN)', (data.telaio || '-').toUpperCase(), {
      mono: true,
      size: 8.2,
    });
    drawField(doc, p1X + 86, c1Body + 13.8, 41.7, 'Venditore', (data.venditore || '-').toUpperCase(), {
      size: 8.2,
    });
  } else {
    drawField(doc, p1X, c1Body + 3.8, 64, clienteLabel, clienteFull || '-', {
      highlight: true,
      size: 9.0,
    });
    drawField(doc, p1X + 67, c1Body + 3.8, 32, 'Marca Veicolo', (data.marca || '-').toUpperCase(), {
      highlight: true,
      size: 8.8,
    });
    drawField(doc, p1X + 102, c1Body + 3.8, 42, 'Modello Veicolo', (data.modello || '-').toUpperCase(), {
      highlight: true,
      size: 8.8,
    });
    drawField(doc, p1X + 147, c1Body + 3.8, 43, 'Allestimento', (data.allestimento || '-').toUpperCase(), {
      size: 8.6,
    });

    doc.setDrawColor(225, 232, 240);
    doc.setLineWidth(0.22);
    doc.line(p1X, c1Body + 10.2, MAIN_X + MAIN_W - 3.4, c1Body + 10.2);

    if (isNuova) {
      drawField(doc, p1X, c1Body + 13.8, 62, 'Numero Telaio (VIN)', (data.telaio || '-').toUpperCase(), {
        mono: true,
        size: 8.6,
      });
      drawField(doc, p1X + 65, c1Body + 13.8, 64, 'Venditore', (data.venditore || '-').toUpperCase(), {
        size: 8.6,
      });

      const linkX = p1X + 133;
      const linkW = 57.2;
      const linkY = c1Body + 11.0;
      const linkH = 8.0;
      doc.setFillColor(...BLUE_TINT);
      doc.setDrawColor(...BLUE_BORDER);
      doc.setLineWidth(0.28);
      doc.roundedRect(linkX, linkY, linkW, linkH, 1.2, 1.2, 'FD');

      const linkLabel =
        data.societa === 'Nuova 4M S.r.l.' ? 'PREZZO LISTINO / LINK' : 'PREZZO LINK FIAT';
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.0);
      doc.setTextColor(...BLUE_TEXT);
      doc.text(linkLabel, linkX + 2.4, linkY + 3.0);

      doc.setFont('courier', 'bold');
      doc.setFontSize(9.6);
      doc.setTextColor(...BLUE_TEXT);
      doc.text(formatEuroSafe(data.prezzoLinkFiat), linkX + linkW - 2.4, linkY + 6.3, {
        align: 'right',
      });
    } else {
      // KM ZERO: NO Prezzo Link Fiat shown at all
      drawField(doc, p1X, c1Body + 13.8, 76, 'Numero Telaio (VIN)', (data.telaio || '-').toUpperCase(), {
        mono: true,
        size: 8.8,
      });
      drawField(doc, p1X + 80, c1Body + 13.8, 72, 'Venditore', (data.venditore || '-').toUpperCase(), {
        size: 8.8,
      });
      drawField(doc, p1X + 155, c1Body + 13.8, 35, 'Data Contratto', formatDateIt(data.dataContratto), {
        align: 'right',
        size: 8.8,
      });
    }
  }

  y += card1H + GAP;

  // =========================================================================
  // CONDITIONAL PRICING / TRADE-IN ROW
  // - If NUOVA: ONLY Permuta / Valutazione Usato (Full-Width, NO KM Zero block!)
  // - If KMZERO: Configurazione KM Zero (Left) + Permuta / Valutazione Usato (Right)
  // =========================================================================
  const rightColX = MAIN_X + MAIN_HALF_W + MAIN_COL_GAP;

  if (isNuova) {
    const cardPermH = 21.0;
    const cPermBody = drawCardBox(
      doc,
      MARGIN_X,
      y,
      CONTENT_W,
      cardPermH,
      nextSec(),
      'Permuta / Valutazione Usato',
      data.rottamazione ? 'ROTTAMAZIONE' : data.usatoVgf ? 'USATO VGF ATTIVO' : undefined
    );

    const px = MARGIN_X + 3.4;
    if (data.rottamazione) {
      drawField(doc, px, cPermBody + 4.6, 56, 'Modalita Ritiro', 'ROTTAMAZIONE', {
        highlight: true,
        size: 9.0,
      });
      drawField(doc, px + 60, cPermBody + 4.6, 74, 'Valore Usato', '€ 0,00 (Rottamazione)', {
        mono: true,
        size: 8.8,
      });
      drawField(
        doc,
        px + 138,
        cPermBody + 4.6,
        52,
        'Quota Usato in Quadratura',
        formatEuroSafe(0),
        { mono: true, highlight: true, align: 'right', size: 9.2 }
      );
    } else {
      drawField(doc, px, cPermBody + 4.6, 44, 'Fonte Quotazione', data.fonteQuotazione || '-', {
        highlight: true,
        size: 8.8,
      });
      drawField(
        doc,
        px + 48,
        cPermBody + 4.6,
        38,
        data.usatoVgf ? 'Valore Lordo (VGF)' : 'Valore Lordo Usato',
        formatEuroSafe(data.permutaLordo),
        { mono: true, size: 8.8 }
      );

      // Detr IVA 40% tile
      const ivaX = px + 90;
      const ivaW = 56;
      const ivaY = cPermBody + 2.5;
      const ivaH = 9.0;
      doc.setFillColor(...(data.detrIva40 ? AMBER_BG : SURFACE_SOFT));
      doc.setDrawColor(...BORDER_LIGHT);
      doc.setLineWidth(0.26);
      doc.roundedRect(ivaX, ivaY, ivaW, ivaH, 1.1, 1.1, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.0);
      doc.setTextColor(...(data.detrIva40 ? AMBER_TEXT : SLATE_500));
      doc.text(
        data.detrIva40 ? '[X] DETR. IVA 40% NETTO' : '[ ] DETR. IVA 40% NETTO',
        ivaX + 2.4,
        ivaY + 3.4
      );
      doc.setFont('courier', 'bold');
      doc.setFontSize(8.8);
      doc.setTextColor(...(data.detrIva40 ? AMBER_TEXT : SLATE_500));
      doc.text(
        data.detrIva40 ? formatEuroSafe(data.permutaNetto) : 'Non applicata',
        ivaX + 2.4,
        ivaY + 7.4
      );

      // Right: Quota Usato Applicata in Formula
      drawField(
        doc,
        px + 150,
        cPermBody + 4.6,
        40,
        'Quota Usato in Quadratura',
        formatEuroSafe(totals.quotaUsatoRiferimento),
        { mono: true, highlight: true, align: 'right', size: 9.2 }
      );
    }

    y += cardPermH + GAP;
  } else {
    // KM ZERO: Side-by-side 02 KM Zero + 03 Permuta Usato
    const card23H = 29.0;
    const c2Body = drawCardBox(
      doc,
      MAIN_X,
      y,
      MAIN_HALF_W,
      card23H,
      nextSec(),
      hasLeftStrisciata ? 'Config. KM Zero' : 'Configurazione KM Zero',
      hasLeftStrisciata ? 'KM0' : 'Listino & Sconto KM0'
    );
    {
      const lx = MAIN_X + (hasLeftStrisciata ? 2.6 : 3.2);
      const lw = MAIN_HALF_W - (hasLeftStrisciata ? 5.2 : 6.4);
      const drawKvRow = (ry: number, lbl: string, val: string, boldBg?: boolean) => {
        if (boldBg) {
          doc.setFillColor(...SURFACE_STRIP);
          doc.roundedRect(lx - 1, ry - 3.8, lw + 2, 6.0, 0.9, 0.9, 'F');
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(hasLeftStrisciata ? 7.0 : 7.8);
        doc.setTextColor(...(boldBg ? NAVY : SLATE_700));
        doc.text(clampText(doc, lbl, lw - (hasLeftStrisciata ? 22 : 26)), lx, ry);
        doc.setFont('courier', 'bold');
        doc.setFontSize(hasLeftStrisciata ? (boldBg ? 8.4 : 8.0) : boldBg ? 9.2 : 8.8);
        doc.setTextColor(...(boldBg ? NAVY : INK));
        doc.text(val, lx + lw, ry, { align: 'right' });
      };

      drawKvRow(c2Body + 5.4, 'Prezzo Listino', formatEuroSafe(data.listinoKmZero));
      doc.setDrawColor(225, 232, 240);
      doc.line(lx, c2Body + 7.6, lx + lw, c2Body + 7.6);
      drawKvRow(c2Body + 12.0, 'Sconto KM Zero', formatEuroSafe(data.scontoKmZero));
      drawKvRow(c2Body + 19.0, 'TOTALE KM ZERO', formatEuroSafe(totals.prezzoKmZero), true);
    }

    const c3Body = drawCardBox(
      doc,
      rightColX,
      y,
      MAIN_HALF_W,
      card23H,
      nextSec(),
      hasLeftStrisciata ? 'Permuta / Usato' : 'Permuta / Valutazione Usato',
      data.rottamazione ? 'ROTTAM.' : data.usatoVgf ? 'VGF' : undefined
    );
    {
      const rx = rightColX + (hasLeftStrisciata ? 2.6 : 3.2);
      const rw = MAIN_HALF_W - (hasLeftStrisciata ? 5.2 : 6.4);

      if (data.rottamazione) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(hasLeftStrisciata ? 7.0 : 7.8);
        doc.setTextColor(...SLATE_700);
        doc.text('Tipologia Ritiro', rx, c3Body + 5.4);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(hasLeftStrisciata ? 7.8 : 8.6);
        doc.setTextColor(...CRIMSON);
        doc.text('ROTTAMAZIONE', rx + rw, c3Body + 5.4, { align: 'right' });

        doc.setDrawColor(225, 232, 240);
        doc.line(rx, c3Body + 7.6, rx + rw, c3Body + 7.6);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(hasLeftStrisciata ? 7.0 : 7.8);
        doc.setTextColor(...SLATE_700);
        doc.text('Valore Usato', rx, c3Body + 12.0);
        doc.setFont('courier', 'bold');
        doc.setFontSize(hasLeftStrisciata ? 8.0 : 8.8);
        doc.setTextColor(...INK);
        doc.text(formatEuroSafe(0), rx + rw, c3Body + 12.0, { align: 'right' });

        doc.setFillColor(...SURFACE_STRIP);
        doc.roundedRect(rx - 1, c3Body + 15.2, rw + 2, 6.0, 0.9, 0.9, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(hasLeftStrisciata ? 6.8 : 7.5);
        doc.setTextColor(...NAVY);
        doc.text(hasLeftStrisciata ? 'QUOTA USATO' : 'QUOTA USATO IN QUADRATURA', rx, c3Body + 19.0);
        doc.setFont('courier', 'bold');
        doc.setFontSize(hasLeftStrisciata ? 8.2 : 9.0);
        doc.setTextColor(...NAVY);
        doc.text(formatEuroSafe(0), rx + rw, c3Body + 19.0, { align: 'right' });
      } else {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(hasLeftStrisciata ? 7.0 : 7.8);
        doc.setTextColor(...SLATE_700);
        doc.text(hasLeftStrisciata ? 'Fonte Quot.' : 'Fonte Quotazione', rx, c3Body + 5.4);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(hasLeftStrisciata ? 7.8 : 8.6);
        doc.setTextColor(...NAVY);
        doc.text(clampText(doc, data.fonteQuotazione || '-', rw - 24), rx + rw, c3Body + 5.4, {
          align: 'right',
        });

        doc.setDrawColor(225, 232, 240);
        doc.line(rx, c3Body + 7.6, rx + rw, c3Body + 7.6);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(hasLeftStrisciata ? 7.0 : 7.8);
        doc.setTextColor(...SLATE_700);
        doc.text(
          hasLeftStrisciata
            ? data.usatoVgf
              ? 'Lordo (VGF)'
              : 'Valore Lordo'
            : data.usatoVgf
              ? 'Valore Lordo Usato (USATO VGF)'
              : 'Valore Lordo Usato',
          rx,
          c3Body + 12.0
        );
        doc.setFont('courier', 'bold');
        doc.setFontSize(hasLeftStrisciata ? 8.0 : 8.8);
        doc.setTextColor(...(data.detrIva40 ? SLATE_500 : INK));
        doc.text(formatEuroSafe(data.permutaLordo), rx + rw, c3Body + 12.0, { align: 'right' });

        doc.setFillColor(...(data.detrIva40 ? AMBER_BG : SURFACE_SOFT));
        doc.roundedRect(rx - 1, c3Body + 15.2, rw + 2, 6.0, 0.9, 0.9, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(hasLeftStrisciata ? 6.6 : 7.4);
        doc.setTextColor(...(data.detrIva40 ? AMBER_TEXT : SLATE_500));
        doc.text(
          hasLeftStrisciata
            ? data.detrIva40
              ? '[X] IVA 40% NETTO'
              : '[ ] IVA 40% NETTO'
            : data.detrIva40
              ? '[X] DETR. IVA 40% NETTO (ATTIVA)'
              : '[ ] DETR. IVA 40% NETTO',
          rx,
          c3Body + 19.0
        );
        doc.setFont('courier', 'bold');
        doc.setFontSize(hasLeftStrisciata ? 8.2 : 9.0);
        doc.setTextColor(...(data.detrIva40 ? AMBER_TEXT : SLATE_500));
        doc.text(
          data.detrIva40 ? formatEuroSafe(data.permutaNetto) : '-',
          rx + rw,
          c3Body + 19.0,
          { align: 'right' }
        );
      }
    }

    y += card23H + GAP;
  }

  // =========================================================================
  // SCONTI CONCESSIONARIA  (|  INCENTIVI CASA MADRE solo per NUOVA)
  // =========================================================================
  if (isNuova) {
    const extraVisible = populatedExtraSconti.slice(0, 4);
    const extraOverflow = populatedExtraSconti.slice(4);
    const extraRowsCount = extraVisible.length + (extraOverflow.length > 0 ? 1 : 0);

    const incVisible = populatedIncentivi.slice(0, 5);
    const incOverflow = populatedIncentivi.slice(5);
    const incRowsCount = Math.max(1, incVisible.length + (incOverflow.length > 0 ? 1 : 0));

    const sharedRows = Math.max(1 + extraRowsCount, incRowsCount);
    const card45H = 6.8 + 4.8 + sharedRows * TABLE_ROW_H + 7.0 + 1.5;

    const c4Body = drawCardBox(
      doc,
      MARGIN_X,
      y,
      HALF_W,
      card45H,
      nextSec(),
      'Sconti Concessionaria',
      `Base: ${formatEuroSafe(Math.max(0, totals.baseCalcoloSconto))}`
    );
    {
      const lx = MARGIN_X + 3.0;
      const lw = HALF_W - 6.0;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(...SLATE_500);
      doc.text('VOCE SCONTO', lx, c4Body + 3.4);
      doc.text('VAL. %', lx + lw - 25, c4Body + 3.4, { align: 'right' });
      doc.text('IMPORTO', lx + lw, c4Body + 3.4, { align: 'right' });
      doc.setDrawColor(...BORDER_LIGHT);
      doc.line(lx, c4Body + 4.5, lx + lw, c4Body + 4.5);

      let ry = c4Body + 4.8 + TABLE_ROW_H - 1.4;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(...INK);
      const stdDiscountLabel = data.codiceScontoConcessionaria?.trim()
        ? `Sconto Concessionaria Std (Cod. ${data.codiceScontoConcessionaria.trim()})`
        : 'Sconto Concessionaria Standard';
      doc.text(clampText(doc, stdDiscountLabel, lw - 38), lx, ry);
      doc.setFont('courier', 'bold');
      doc.setFontSize(8.0);
      doc.setTextColor(...NAVY);
      doc.text(`${(data.percScontoStandard || 0).toFixed(1).replace('.', ',')}%`, lx + lw - 25, ry, {
        align: 'right',
      });
      doc.text(formatEuroSafe(totals.valoreScontoStandard), lx + lw, ry, { align: 'right' });

      extraVisible.forEach((item) => {
        ry += TABLE_ROW_H;
        doc.setDrawColor(232, 238, 245);
        doc.line(lx, ry - TABLE_ROW_H + 1.6, lx + lw, ry - TABLE_ROW_H + 1.6);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.8);
        doc.setTextColor(...SLATE_700);
        doc.text(clampText(doc, item.descrizione || 'Sconto Extra', lw - 38), lx, ry);
        doc.setFont('courier', 'normal');
        doc.setFontSize(7.2);
        doc.setTextColor(...SLATE_500);
        doc.text('Extra', lx + lw - 25, ry, { align: 'right' });
        doc.setFont('courier', 'bold');
        doc.setFontSize(8.0);
        doc.setTextColor(...INK);
        doc.text(formatEuroSafe(item.importo), lx + lw, ry, { align: 'right' });
      });

      if (extraOverflow.length > 0) {
        ry += TABLE_ROW_H;
        const ovSum = extraOverflow.reduce((s, it) => s + (it.importo || 0), 0);
        doc.setDrawColor(232, 238, 245);
        doc.line(lx, ry - TABLE_ROW_H + 1.6, lx + lw, ry - TABLE_ROW_H + 1.6);
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.4);
        doc.setTextColor(...SLATE_500);
        doc.text(`+ altre ${extraOverflow.length} voci sconto extra`, lx, ry);
        doc.setFont('courier', 'bold');
        doc.setFontSize(8.0);
        doc.setTextColor(...INK);
        doc.text(formatEuroSafe(ovSum), lx + lw, ry, { align: 'right' });
      }

      const totY = y + card45H - 7.2;
      doc.setFillColor(...SURFACE_STRIP);
      doc.rect(MARGIN_X + 0.2, totY, HALF_W - 0.4, 7.0, 'F');
      doc.setDrawColor(...BORDER_LIGHT);
      doc.line(MARGIN_X, totY, MARGIN_X + HALF_W, totY);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(...NAVY);
      doc.text('TOTALE SCONTI CONCESSIONARIA', lx, totY + 4.8);
      doc.setFont('courier', 'bold');
      doc.setFontSize(9.1);
      doc.setTextColor(...NAVY);
      doc.text(formatEuroSafe(totals.totaleScontiConcessionaria), lx + lw, totY + 4.8, {
        align: 'right',
      });
    }

    const c5Body = drawCardBox(
      doc,
      rightColX,
      y,
      HALF_W,
      card45H,
      nextSec(),
      'Incentivi Casa Madre',
      `${populatedIncentivi.length} ${populatedIncentivi.length === 1 ? 'voce' : 'voci'}`
    );
    {
      const rx = rightColX + 3.0;
      const rw = HALF_W - 6.0;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(...SLATE_500);
      doc.text('INIZIATIVA', rx, c5Body + 3.4);
      doc.text('CODICE', rx + rw - 25, c5Body + 3.4, { align: 'right' });
      doc.text('IMPORTO', rx + rw, c5Body + 3.4, { align: 'right' });
      doc.setDrawColor(...BORDER_LIGHT);
      doc.line(rx, c5Body + 4.5, rx + rw, c5Body + 4.5);

      let ry = c5Body + 4.8 + TABLE_ROW_H - 1.4;
      if (populatedIncentivi.length === 0) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.8);
        doc.setTextColor(...SLATE_500);
        doc.text('Nessun incentivo Casa Madre inserito', rx, ry);
      } else {
        incVisible.forEach((item, idx) => {
          if (idx > 0) {
            ry += TABLE_ROW_H;
            doc.setDrawColor(232, 238, 245);
            doc.line(rx, ry - TABLE_ROW_H + 1.6, rx + rw, ry - TABLE_ROW_H + 1.6);
          }
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.8);
          doc.setTextColor(...INK);
          doc.text(clampText(doc, item.descrizione || 'Incentivo', rw - 44), rx, ry);
          doc.setFont('courier', 'bold');
          doc.setFontSize(7.4);
          doc.setTextColor(...SLATE_700);
          doc.text(clampText(doc, (item.codice || '-').toUpperCase(), 17), rx + rw - 25, ry, {
            align: 'right',
          });
          doc.setFont('courier', 'bold');
          doc.setFontSize(8.0);
          doc.setTextColor(...INK);
          doc.text(formatEuroSafe(item.importo), rx + rw, ry, { align: 'right' });
        });

        if (incOverflow.length > 0) {
          ry += TABLE_ROW_H;
          const ovSum = incOverflow.reduce((s, it) => s + (it.importo || 0), 0);
          doc.setDrawColor(232, 238, 245);
          doc.line(rx, ry - TABLE_ROW_H + 1.6, rx + rw, ry - TABLE_ROW_H + 1.6);
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(7.4);
          doc.setTextColor(...SLATE_500);
          doc.text(`+ altri ${incOverflow.length} incentivi`, rx, ry);
          doc.setFont('courier', 'bold');
          doc.setFontSize(8.0);
          doc.setTextColor(...INK);
          doc.text(formatEuroSafe(ovSum), rx + rw, ry, { align: 'right' });
        }
      }

      const totY = y + card45H - 7.2;
      doc.setFillColor(...SURFACE_STRIP);
      doc.rect(rightColX + 0.2, totY, HALF_W - 0.4, 7.0, 'F');
      doc.setDrawColor(...BORDER_LIGHT);
      doc.line(rightColX, totY, rightColX + HALF_W, totY);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(...NAVY);
      doc.text('TOTALE INCENTIVI CASA MADRE', rx, totY + 4.8);
      doc.setFont('courier', 'bold');
      doc.setFontSize(9.1);
      doc.setTextColor(...NAVY);
      doc.text(formatEuroSafe(totals.totaleIncentivi), rx + rw, totY + 4.8, { align: 'right' });
    }

    y += card45H + GAP;
  } else {
    const extraVisible = populatedExtraSconti.slice(0, 5);
    const extraOverflow = populatedExtraSconti.slice(5);
    const rowsCount = Math.max(1, extraVisible.length + (extraOverflow.length > 0 ? 1 : 0));
    const cardKm0ScontiH = 6.8 + 4.8 + rowsCount * TABLE_ROW_H + 7.0 + 1.5;

    const c4Body = drawCardBox(
      doc,
      MAIN_X,
      y,
      MAIN_W,
      cardKm0ScontiH,
      nextSec(),
      'Sconti Concessionaria',
      `${populatedExtraSconti.length} ${populatedExtraSconti.length === 1 ? 'voce' : 'voci'}`
    );
    {
      const lx = MAIN_X + 3.0;
      const lw = MAIN_W - 6.0;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(...SLATE_500);
      doc.text('VOCE SCONTO CONCESSIONARIA', lx, c4Body + 3.4);
      doc.text('IMPORTO', lx + lw, c4Body + 3.4, { align: 'right' });
      doc.setDrawColor(...BORDER_LIGHT);
      doc.line(lx, c4Body + 4.5, lx + lw, c4Body + 4.5);

      let ry = c4Body + 4.8 + TABLE_ROW_H - 1.4;
      if (populatedExtraSconti.length === 0) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.8);
        doc.setTextColor(...SLATE_500);
        doc.text('Nessuno sconto concessionaria inserito', lx, ry);
      } else {
        extraVisible.forEach((item, idx) => {
          if (idx > 0) {
            ry += TABLE_ROW_H;
            doc.setDrawColor(232, 238, 245);
            doc.line(lx, ry - TABLE_ROW_H + 1.6, lx + lw, ry - TABLE_ROW_H + 1.6);
          }
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.8);
          doc.setTextColor(...INK);
          doc.text(clampText(doc, item.descrizione || 'Sconto Extra', lw - 32), lx, ry);
          doc.setFont('courier', 'bold');
          doc.setFontSize(8.2);
          doc.setTextColor(...INK);
          doc.text(formatEuroSafe(item.importo), lx + lw, ry, { align: 'right' });
        });

        if (extraOverflow.length > 0) {
          ry += TABLE_ROW_H;
          const ovSum = extraOverflow.reduce((s, it) => s + (it.importo || 0), 0);
          doc.setDrawColor(232, 238, 245);
          doc.line(lx, ry - TABLE_ROW_H + 1.6, lx + lw, ry - TABLE_ROW_H + 1.6);
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(7.4);
          doc.setTextColor(...SLATE_500);
          doc.text(`+ altre ${extraOverflow.length} voci sconto concessionaria`, lx, ry);
          doc.setFont('courier', 'bold');
          doc.setFontSize(8.2);
          doc.setTextColor(...INK);
          doc.text(formatEuroSafe(ovSum), lx + lw, ry, { align: 'right' });
        }
      }

      const totY = y + cardKm0ScontiH - 7.2;
      doc.setFillColor(...SURFACE_STRIP);
      doc.rect(MAIN_X + 0.2, totY, MAIN_W - 0.4, 7.0, 'F');
      doc.setDrawColor(...BORDER_LIGHT);
      doc.line(MAIN_X, totY, MAIN_X + MAIN_W, totY);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.setTextColor(...NAVY);
      doc.text('TOTALE SCONTI CONCESSIONARIA', lx, totY + 4.8);
      doc.setFont('courier', 'bold');
      doc.setFontSize(9.0);
      doc.setTextColor(...NAVY);
      doc.text(formatEuroSafe(totals.totaleScontiConcessionaria), lx + lw, totY + 4.8, {
        align: 'right',
      });
    }

    y += cardKm0ScontiH + GAP;
  }

  // =========================================================================
  // SERVIZI OPZIONALI & POLIZZE (CONTANTI)   OR   SVILUPPO FINANZIAMENTI + SERVIZI OPZIONALI
  // =========================================================================
  if (isContanti) {
    const insRows = populatedInsidea.length > 0 ? populatedInsidea.slice(0, 4) : [null];
    const rowH6 = denseMode ? 5.6 : 6.2;
    const card6H = 6.8 + 4.6 + (2 + insRows.length) * rowH6 + 6.8;

    const c6Body = drawCardBox(
      doc,
      MAIN_X,
      y,
      MAIN_W,
      card6H,
      nextSec(),
      hasLeftStrisciata
        ? 'Servizi Opzionali & Polizze'
        : 'Servizi Opzionali, Mopar, Officina & Polizze a Pacchetti',
      data.flexyPrimoCanoneOmaggio
        ? hasLeftStrisciata
          ? 'Flexy: SI'
          : '1° Canone Flexy Omaggio: SI'
        : 'Contanti'
    );

    const sx = MAIN_X + 3.0;
    const sw = MAIN_W - 6.0;
    const descOffset = hasLeftStrisciata ? 31 : 43;
    const durRightOffset = hasLeftStrisciata ? 22 : 35;
    const descMaxW = sw - descOffset - durRightOffset - 12;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.1);
    doc.setTextColor(...SLATE_500);
    doc.text(hasLeftStrisciata ? 'SERVIZIO' : 'TIPOLOGIA SERVIZIO', sx, c6Body + 3.4);
    doc.text('DESCRIZIONE / PACCHETTO', sx + descOffset, c6Body + 3.4);
    doc.text('DURATA', sx + sw - durRightOffset, c6Body + 3.4, { align: 'right' });
    doc.text('IMPORTO', sx + sw, c6Body + 3.4, { align: 'right' });
    doc.setDrawColor(...BORDER_LIGHT);
    doc.line(sx, c6Body + 4.4, sx + sw, c6Body + 4.4);

    const drawServiceRow = (
      ry: number,
      cat: string,
      desc: string,
      dur: string,
      amt: number,
      first?: boolean
    ) => {
      if (!first) {
        doc.setDrawColor(232, 238, 245);
        doc.line(sx, ry - rowH6 + 1.6, sx + sw, ry - rowH6 + 1.6);
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(hasLeftStrisciata ? 7.3 : 8.0);
      doc.setTextColor(...NAVY);
      doc.text(clampText(doc, cat, descOffset - 2), sx, ry);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(hasLeftStrisciata ? 7.4 : 8.0);
      doc.setTextColor(...INK);
      doc.text(clampText(doc, desc || '-', descMaxW), sx + descOffset, ry);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(hasLeftStrisciata ? 7.2 : 7.8);
      doc.setTextColor(...SLATE_700);
      doc.text(
        dur ? (hasLeftStrisciata ? `${dur}m` : `${dur} MESI`) : '-',
        sx + sw - durRightOffset,
        ry,
        { align: 'right' }
      );

      doc.setFont('courier', 'bold');
      doc.setFontSize(hasLeftStrisciata ? 7.9 : 8.4);
      doc.setTextColor(...INK);
      doc.text(amt > 0 ? formatEuroSafe(amt) : '-', sx + sw, ry, { align: 'right' });
    };

    let ry = c6Body + 4.6 + rowH6 - 1.6;
    drawServiceRow(
      ry,
      'SERVIZI MOPAR',
      data.moparDescrizione,
      data.moparDurataMesi,
      data.moparImporto,
      true
    );
    ry += rowH6;
    drawServiceRow(
      ry,
      'NS. OFFICINA',
      data.officinaDescrizione,
      data.officinaDurataMesi,
      data.officinaImporto
    );

    insRows.forEach((ins, idx) => {
      ry += rowH6;
      const label = idx === 0 ? 'POLIZZA PACCHETTO' : `POLIZZA #${idx + 1}`;
      if (!ins) {
        drawServiceRow(ry, label, 'Nessuna polizza selezionata', '', 0);
      } else {
        const pkgName = ins.pacchetto
          ? cashPkgLabelMap.get(ins.pacchetto) || ins.pacchetto
          : '-';
        drawServiceRow(ry, label, pkgName, ins.durataMesi, ins.importo);
      }
    });

    const barY = y + card6H - 6.2;
    doc.setFillColor(...SURFACE_STRIP);
    doc.rect(MAIN_X + 0.2, barY, MAIN_W - 0.4, 6.0, 'F');
    doc.setDrawColor(...BORDER_LIGHT);
    doc.line(MAIN_X, barY, MAIN_X + MAIN_W, barY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(hasLeftStrisciata ? 6.8 : 7.4);
    doc.setTextColor(...SLATE_700);
    doc.text(hasLeftStrisciata ? 'CANONE FLEXY:' : 'OPZIONE AGEVOLATA CANONE FLEXY:', sx, barY + 4.1);
    doc.setTextColor(...(data.flexyPrimoCanoneOmaggio ? EMERALD : SLATE_500));
    doc.text(
      data.flexyPrimoCanoneOmaggio
        ? '[X] 1° CANONE FLEXY OMAGGIO INCLUSO'
        : '[ ] NON ATTIVATA',
      sx + sw,
      barY + 4.1,
      { align: 'right' }
    );

    y += card6H + GAP;
  } else {
    const fidH = isFidelizzante
      ? hasLeftStrisciata
        ? 18.8
        : ultraDense
          ? 13.6
          : 15.2
      : 0;
    const serviziLineText =
      populatedServiziFin.length > 0 ? populatedServiziFin.join('  |  ') : 'Nessun servizio selezionato';
    const fx = MAIN_X + 3.0;
    const fw = MAIN_W - 6.0;
    const srvLabelW = hasLeftStrisciata ? 29 : 36;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(hasLeftStrisciata ? 7.3 : 7.8);
    const wrappedServizi: string[] = doc.splitTextToSize(
      safeText(serviziLineText),
      fw - srvLabelW - 3
    );
    const serviziLines = wrappedServizi.slice(0, ultraDense ? 2 : 3);
    const serviziBoxH = Math.max(ultraDense ? 7.8 : 8.8, 3.8 + serviziLines.length * 3.4);
    const econH = hasLeftStrisciata ? 18.6 : ultraDense ? 11.2 : 12.6;
    const card6H =
      6.8 + (ultraDense ? 9.2 : 10.0) + fidH + serviziBoxH + econH + (ultraDense ? 4.8 : 5.8);
    const finTypeStr = data.tipoFinanziamento
      ? FINANZIAMENTO_TYPE_LABELS[data.tipoFinanziamento]
      : 'NON SELEZIONATO';

    const c6Body = drawCardBox(
      doc,
      MAIN_X,
      y,
      MAIN_W,
      card6H,
      nextSec(),
      hasLeftStrisciata ? 'Finanziamenti e Noleggi' : 'Sviluppo Finanziamenti e Noleggi',
      `Formula: ${finTypeStr}`
    );

    let fy = c6Body + 3.8;

    if (hasLeftStrisciata) {
      drawField(doc, fx, fy, 36, 'Tipo Finanziamento', finTypeStr, { highlight: true, size: 8.2 });
      drawField(
        doc,
        fx + 38,
        fy,
        44,
        'Societa Finanziaria',
        (data.societaFinanziaria || '-').toUpperCase(),
        { highlight: true, size: 8.2 }
      );
      const grpLabel = data.gruppoServizi
        ? groupLabelMap.get(data.gruppoServizi) || data.gruppoServizi
        : '-';
      drawField(doc, fx + 84, fy, 43.7, 'Gruppo Servizi', grpLabel, { size: 7.9 });
    } else {
      drawField(doc, fx, fy, 56, 'Tipo Finanziamento', finTypeStr, { highlight: true, size: 8.8 });
      drawField(
        doc,
        fx + 60,
        fy,
        66,
        'Societa Finanziaria',
        (data.societaFinanziaria || '-').toUpperCase(),
        { highlight: true, size: 8.8 }
      );
      const grpLabel = data.gruppoServizi
        ? groupLabelMap.get(data.gruppoServizi) || data.gruppoServizi
        : '-';
      drawField(doc, fx + 130, fy, 61, 'Gruppo Servizi', grpLabel, { size: 8.5 });
    }

    fy += ultraDense ? 6.2 : 6.8;

    if (isFidelizzante) {
      const boxY = fy + 0.5;
      const boxH = hasLeftStrisciata ? 17.6 : ultraDense ? 12.4 : 13.8;
      doc.setFillColor(...BLUE_TINT);
      doc.setDrawColor(...BLUE_BORDER);
      doc.setLineWidth(0.26);
      doc.roundedRect(fx, boxY, fw, boxH, 1.2, 1.2, 'FD');

      const fidFields: Array<[string, string, boolean?]> = [
        ['MARCA FID.', (data.fidMarca || '-').toUpperCase()],
        ['MODELLO FID.', (data.fidModello || '-').toUpperCase()],
        ['MOTORIZZ.', (data.fidMotore || '-').toUpperCase()],
        ['DURATA', (data.fidDurata || '-').toUpperCase()],
        ['KM PREVISTI', (data.fidKm || '-').toUpperCase()],
        ['VALORE VGF', formatEuroSafe(data.fidVgf), true],
      ];

      if (hasLeftStrisciata) {
        const colW = (fw - 8) / 3;
        fidFields.forEach(([lbl, val, isMono], idx) => {
          const col = idx % 3;
          const row = Math.floor(idx / 3);
          const cx = fx + 2.4 + col * (colW + 1.4);
          const cy = boxY + row * 8.2;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(5.6);
          doc.setTextColor(...BLUE_TEXT);
          doc.text(lbl, cx, cy + 3.4);
          doc.setFont(isMono ? 'courier' : 'helvetica', 'bold');
          doc.setFontSize(7.6);
          doc.setTextColor(...BLUE_TEXT);
          doc.text(clampText(doc, val, colW), cx, cy + 7.2);
        });
      } else {
        const colW = (fw - 8) / 6;
        fidFields.forEach(([lbl, val, isMono], idx) => {
          const cx = fx + 2.4 + idx * (colW + 0.8);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(5.8);
          doc.setTextColor(...BLUE_TEXT);
          doc.text(lbl, cx, boxY + (ultraDense ? 3.9 : 4.3));
          doc.setFont(isMono ? 'courier' : 'helvetica', 'bold');
          doc.setFontSize(8.1);
          doc.setTextColor(...BLUE_TEXT);
          doc.text(clampText(doc, val, colW), cx, boxY + (ultraDense ? 9.0 : 9.8));
        });
      }

      fy += fidH;
    }

    const srvY = fy + 0.8;
    doc.setFillColor(...SURFACE_SOFT);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.setLineWidth(0.24);
    doc.roundedRect(fx, srvY, fw, serviziBoxH, 1.2, 1.2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(hasLeftStrisciata ? 5.9 : 6.4);
    doc.setTextColor(...SLATE_500);
    doc.text('SERVIZI COMPRESI', fx + 2.2, srvY + 4.4);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(hasLeftStrisciata ? 7.3 : 7.8);
    doc.setTextColor(...(populatedServiziFin.length > 0 ? NAVY : SLATE_500));
    serviziLines.forEach((line, idx) => {
      doc.text(line, fx + srvLabelW, srvY + 4.4 + idx * 3.4);
    });

    const econY = srvY + serviziBoxH + (ultraDense ? 1.8 : 2.2);
    const econMetrics: Array<{ label: string; value: string; accent?: boolean }> = [
      { label: 'IMP. FINANZIATO', value: formatEuroSafe(data.finImporto, false) },
      { label: 'NR. RATE', value: data.finRate ? `${data.finRate}` : '-' },
      { label: 'IMPORTO RATA', value: formatEuroSafe(data.finImportoRata, false), accent: true },
      {
        label: 'TASSO (%)',
        value: data.finTasso > 0 ? `${data.finTasso.toFixed(2).replace('.', ',')}%` : '-',
      },
      { label: 'MONTE INTERESSI', value: formatEuroSafe(data.finMonteInteressi, false) },
      { label: 'UTILE FINANZ.', value: formatEuroSafe(data.finUtile, false), accent: true },
    ];

    if (hasLeftStrisciata) {
      const tileGap = 1.8;
      const tileW = (fw - tileGap * 2) / 3;
      const tileH = (econH - 1.6) / 2;
      econMetrics.forEach((m, i) => {
        const col = i % 3;
        const row = Math.floor(i / 3);
        const tx = fx + col * (tileW + tileGap);
        const ty = econY + row * (tileH + 1.6);
        doc.setFillColor(...(m.accent ? SURFACE_STRIP : SURFACE_SOFT));
        doc.setDrawColor(...BORDER_LIGHT);
        doc.setLineWidth(0.24);
        doc.roundedRect(tx, ty, tileW, tileH, 1.0, 1.0, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.6);
        doc.setTextColor(...SLATE_500);
        doc.text(m.label, tx + tileW / 2, ty + 3.1, { align: 'center' });

        doc.setFont('courier', 'bold');
        doc.setFontSize(8.4);
        doc.setTextColor(...(m.accent ? NAVY : INK));
        doc.text(clampText(doc, m.value, tileW - 2), tx + tileW / 2, ty + 7.1, {
          align: 'center',
        });
      });
    } else {
      const tileGap = 2.0;
      const tileW = (fw - tileGap * 5) / 6;
      econMetrics.forEach((m, i) => {
        const tx = fx + i * (tileW + tileGap);
        doc.setFillColor(...(m.accent ? SURFACE_STRIP : SURFACE_SOFT));
        doc.setDrawColor(...BORDER_LIGHT);
        doc.setLineWidth(0.24);
        doc.roundedRect(tx, econY, tileW, econH, 1.1, 1.1, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.8);
        doc.setTextColor(...SLATE_500);
        doc.text(m.label, tx + tileW / 2, econY + (ultraDense ? 3.8 : 4.2), { align: 'center' });

        doc.setFont('courier', 'bold');
        doc.setFontSize(8.8);
        doc.setTextColor(...(m.accent ? NAVY : INK));
        doc.text(clampText(doc, m.value, tileW - 2), tx + tileW / 2, econY + (ultraDense ? 9.0 : 9.9), {
          align: 'center',
        });
      });
    }

    y += card6H + GAP;

    // Compact Servizi Opzionali, Mopar, Officina & Polizze a Pacchetti card on FINANZIATO when populated
    if (hasOptionalServices) {
      const optRows: Array<{ cat: string; desc: string; dur: string; amt: number }> = [];
      if (hasMopar) {
        optRows.push({
          cat: 'SERVIZI MOPAR',
          desc: data.moparDescrizione || '-',
          dur: data.moparDurataMesi || '',
          amt: data.moparImporto || 0,
        });
      }
      if (hasOfficina) {
        optRows.push({
          cat: 'NS. OFFICINA',
          desc: data.officinaDescrizione || '-',
          dur: data.officinaDurataMesi || '',
          amt: data.officinaImporto || 0,
        });
      }
      populatedInsidea.slice(0, 4).forEach((ins, idx) => {
        const pkgName = ins.pacchetto
          ? cashPkgLabelMap.get(ins.pacchetto) || ins.pacchetto
          : '-';
        optRows.push({
          cat: idx === 0 ? 'POLIZZA PACCHETTO' : `POLIZZA #${idx + 1}`,
          desc: pkgName,
          dur: ins.durataMesi || '',
          amt: ins.importo || 0,
        });
      });
      if (optRows.length === 0 && data.flexyPrimoCanoneOmaggio) {
        optRows.push({
          cat: 'OPZIONE FLEXY',
          desc: '1° Canone Flexy Omaggio Incluso',
          dur: '',
          amt: 0,
        });
      }

      const optRowH = ultraDense ? 4.7 : 5.3;
      const cardOptH = 6.8 + 4.2 + optRows.length * optRowH + 1.5;
      const cOptBody = drawCardBox(
        doc,
        MAIN_X,
        y,
        MAIN_W,
        cardOptH,
        nextSec(),
        hasLeftStrisciata
          ? 'Servizi Opzionali & Polizze'
          : 'Servizi Opzionali, Mopar, Officina & Polizze a Pacchetti',
        data.flexyPrimoCanoneOmaggio
          ? hasLeftStrisciata
            ? 'Flexy: SI'
            : '1° Canone Flexy Omaggio: SI'
          : hasLeftStrisciata
            ? 'Finanziato'
            : 'Rateale / Leasing / Noleggio'
      );

      const sx = MAIN_X + 3.0;
      const sw = MAIN_W - 6.0;
      const descOffset = hasLeftStrisciata ? 31 : 43;
      const durRightOffset = hasLeftStrisciata ? 22 : 35;
      const descMaxW = sw - descOffset - durRightOffset - 12;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.0);
      doc.setTextColor(...SLATE_500);
      doc.text(hasLeftStrisciata ? 'SERVIZIO' : 'TIPOLOGIA SERVIZIO', sx, cOptBody + 3.0);
      doc.text('DESCRIZIONE / PACCHETTO', sx + descOffset, cOptBody + 3.0);
      doc.text('DURATA', sx + sw - durRightOffset, cOptBody + 3.0, { align: 'right' });
      doc.text('IMPORTO', sx + sw, cOptBody + 3.0, { align: 'right' });
      doc.setDrawColor(...BORDER_LIGHT);
      doc.line(sx, cOptBody + 4.0, sx + sw, cOptBody + 4.0);

      let ry = cOptBody + 4.0 + optRowH - 1.3;
      optRows.forEach((row, idx) => {
        if (idx > 0) {
          doc.setDrawColor(232, 238, 245);
          doc.line(sx, ry - optRowH + 1.4, sx + sw, ry - optRowH + 1.4);
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(hasLeftStrisciata ? 7.2 : 7.8);
        doc.setTextColor(...NAVY);
        doc.text(clampText(doc, row.cat, descOffset - 2), sx, ry);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(hasLeftStrisciata ? 7.3 : 7.8);
        doc.setTextColor(...INK);
        doc.text(clampText(doc, row.desc || '-', descMaxW), sx + descOffset, ry);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(hasLeftStrisciata ? 7.1 : 7.6);
        doc.setTextColor(...SLATE_700);
        doc.text(
          row.dur ? (hasLeftStrisciata ? `${row.dur}m` : `${row.dur} MESI`) : '-',
          sx + sw - durRightOffset,
          ry,
          { align: 'right' }
        );

        doc.setFont('courier', 'bold');
        doc.setFontSize(hasLeftStrisciata ? 7.8 : 8.2);
        doc.setTextColor(...INK);
        doc.text(row.amt > 0 ? formatEuroSafe(row.amt) : '-', sx + sw, ry, { align: 'right' });

        ry += optRowH;
      });

      y += cardOptH + GAP;
    }
  }

  // =========================================================================
  // MEDIAZIONE & PRESENTAZIONE (se presenti, sottratti direttamente dal DELTA)
  // =========================================================================
  if (data.hasMediazione || data.hasPresentazione) {
    const mpParts: string[] = [];
    if (data.hasMediazione) {
      const salonista = (data.mediazioneNomeSalonista || '').trim() || 'Non indicato';
      mpParts.push(
        `MEDIAZIONE — Salonista: ${salonista} (-${formatEuroSafe(totals.costoMediazione)})`
      );
    }
    if (data.hasPresentazione) {
      const presentatore = (data.presentazioneNome || '').trim() || 'Non indicato';
      mpParts.push(
        `PRESENTAZIONE — Presentatore: ${presentatore} (-${formatEuroSafe(totals.costoPresentazione)} auto)`
      );
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(hasLeftStrisciata ? 7.3 : 7.8);
    const mpWrapped: string[] = doc.splitTextToSize(
      safeText(mpParts.join('   |   ')),
      MAIN_W - 6
    );
    const mpLines = mpWrapped.slice(0, 2);
    const mpH = 6.8 + mpLines.length * 3.8;

    doc.setFillColor(...AMBER_BG);
    doc.setDrawColor(245, 158, 11);
    doc.setLineWidth(0.36);
    doc.roundedRect(MAIN_X, y, MAIN_W, mpH, 1.4, 1.4, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(hasLeftStrisciata ? 6.2 : 6.7);
    doc.setTextColor(...AMBER_TEXT);
    doc.text(
      'MEDIAZIONE / PRESENTAZIONE (SOTTRATTI DAL DELTA)',
      MAIN_X + 2.8,
      y + 4.1
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(hasLeftStrisciata ? 7.3 : 7.8);
    doc.setTextColor(...INK);
    mpLines.forEach((line, idx) => {
      doc.text(line, MAIN_X + 2.8, y + 8.2 + idx * 3.7);
    });

    y += mpH + 2.2;
  }

  // =========================================================================
  // CHIUSURA & QUADRATURA ECONOMICA
  // =========================================================================
  const card7H = ultraDense ? 27.6 : 29.4;
  const maxFooterSafeY = PAGE_H - 11.5; // 285.5mm
  if (y + card7H + GAP + 24.0 > maxFooterSafeY) {
    doc.addPage();
    y = drawHeader(doc, data, certification);
  }
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.45);
  doc.roundedRect(MAIN_X, y, MAIN_W, card7H, 1.8, 1.8, 'FD');

  const kpiAreaH = ultraDense ? 20.6 : 22.0;
  const colW3 = MAIN_W / 3;

  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.28);
  doc.line(MAIN_X + colW3, y, MAIN_X + colW3, y + kpiAreaH);
  doc.line(MAIN_X + colW3 * 2, y, MAIN_X + colW3 * 2, y + kpiAreaH);

  // Col 1: Totale Teorico
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(hasLeftStrisciata ? 6.3 : 7.0);
  doc.setTextColor(...SLATE_500);
  doc.text(
    hasLeftStrisciata ? 'TOTALE TEORICO' : 'TOTALE TEORICO (CALCOLATO)',
    MAIN_X + colW3 / 2,
    y + 6.0,
    { align: 'center' }
  );
  doc.setFont('courier', 'bold');
  doc.setFontSize(hasLeftStrisciata ? 12.0 : 14.2);
  doc.setTextColor(...BLUE_TEXT);
  doc.text(formatEuroSafe(totals.totaleTeorico), MAIN_X + colW3 / 2, y + 14.5, {
    align: 'center',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(hasLeftStrisciata ? 5.5 : 6.0);
  doc.setTextColor(...SLATE_500);
  const hasExtraMp = totals.costoMediazione > 0 || totals.costoPresentazione > 0;
  doc.text(
    clampText(
      doc,
      isNuova ? 'Usato + Sconti Conc. + Incentivi' : 'Usato + Sconto Km0 + Sconti Conc.',
      colW3 - 3
    ),
    MAIN_X + colW3 / 2,
    y + 19.0,
    { align: 'center' }
  );

  // Col 2: Totale Effettivo
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(hasLeftStrisciata ? 6.3 : 7.0);
  doc.setTextColor(...SLATE_500);
  doc.text('TOTALE EFFETTIVO', MAIN_X + colW3 + colW3 / 2, y + 6.0, { align: 'center' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(hasLeftStrisciata ? 12.0 : 14.2);
  doc.setTextColor(...INK);
  doc.text(formatEuroSafe(data.totaleEffettivo), MAIN_X + colW3 + colW3 / 2, y + 14.5, {
    align: 'center',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(hasLeftStrisciata ? 5.6 : 6.1);
  doc.setTextColor(...SLATE_500);
  doc.text('Importo su contratto', MAIN_X + colW3 + colW3 / 2, y + 19.0, {
    align: 'center',
  });

  // Col 3: DELTA
  const deltaColor = totals.delta > 0.005 ? CRIMSON : totals.delta < -0.005 ? EMERALD : NAVY;
  const deltaFormatted =
    totals.delta > 0.005
      ? `+${formatEuroSafe(totals.delta)}`
      : totals.delta < -0.005
        ? `-${formatEuroSafe(Math.abs(totals.delta))}`
        : formatEuroSafe(0);
  const deltaBaseFormatted =
    totals.deltaBase > 0.005
      ? `+${formatEuroSafe(totals.deltaBase)}`
      : totals.deltaBase < -0.005
        ? `-${formatEuroSafe(Math.abs(totals.deltaBase))}`
        : formatEuroSafe(0);
  const deltaSub =
    totals.delta > 0.005
      ? 'Sforamento / Extra Sconto'
      : totals.delta < -0.005
        ? 'Margine Favorevole'
        : 'Quadratura Esatta';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(hasLeftStrisciata ? 6.0 : 6.8);
  doc.setTextColor(...SLATE_500);
  doc.text(
    hasExtraMp
      ? hasLeftStrisciata
        ? 'DELTA (NETTO MED./PRES.)'
        : 'DELTA (EFF. - TEOR. - MED./PRES.)'
      : hasLeftStrisciata
        ? 'DELTA (EFF. - TEOR.)'
        : 'DELTA (EFFETTIVO - TEORICO)',
    MAIN_X + colW3 * 2 + colW3 / 2,
    y + (hasExtraMp ? 5.2 : 6.0),
    { align: 'center' }
  );
  doc.setFont('courier', 'bold');
  doc.setFontSize(hasLeftStrisciata ? 11.8 : 13.8);
  doc.setTextColor(...deltaColor);
  doc.text(deltaFormatted, MAIN_X + colW3 * 2 + colW3 / 2, y + (hasExtraMp ? 12.6 : 14.5), {
    align: 'center',
  });
  if (hasExtraMp) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(hasLeftStrisciata ? 5.2 : 5.6);
    doc.setTextColor(...SLATE_500);
    doc.text(
      clampText(
        doc,
        `Base ${deltaBaseFormatted} - Med./Pres. ${formatEuroSafe(totals.costoMediazione + totals.costoPresentazione)}`,
        colW3 - 3
      ),
      MAIN_X + colW3 * 2 + colW3 / 2,
      y + 16.4,
      { align: 'center' }
    );
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(hasLeftStrisciata ? 5.5 : 6.1);
  doc.setTextColor(...deltaColor);
  doc.text(
    clampText(doc, deltaSub.toUpperCase(), colW3 - 3),
    MAIN_X + colW3 * 2 + colW3 / 2,
    y + (hasExtraMp ? 19.7 : 19.0),
    {
      align: 'center',
    }
  );

  // Bottom Navy Ribbon
  doc.setFillColor(...(certification ? EMERALD : NAVY));
  doc.rect(MAIN_X + 0.2, y + kpiAreaH, MAIN_W - 0.4, card7H - kpiAreaH - 0.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(hasLeftStrisciata ? 6.5 : 7.1);
  doc.setTextColor(255, 255, 255);
  const usedCertMeta = certification?.usedCertification ?? null;
  const ribbonText = certification
    ? safeText(
        usedCertMeta
          ? `DOPPIA CERTIFICAZIONE: ${certification.certifiedByName.toUpperCase()} + ${usedCertMeta.certifiedByName.toUpperCase()}  |  COD. ${certification.certificateCode}`
          : `CERTIFICATO DA ${certification.certifiedByName.toUpperCase()}  |  COD. ${certification.certificateCode}`
      )
    : 'QUADRATURA VERIFICATA  |  PRONTA PER APPROVAZIONE RESPONSABILI';
  doc.text(clampText(doc, ribbonText, MAIN_W - 6), MAIN_X + MAIN_W / 2, y + kpiAreaH + 4.9, {
    align: 'center',
  });

  y += card7H + GAP;

  const rightEndPage = doc.getNumberOfPages();
  const rightEndY = y;

  // =========================================================================
  // LEFT-SIDE STRISCIATA DI CONTROLLO KM ZERO (lato sinistro del foglio)
  // =========================================================================
  let leftEndPage = 1;
  let leftEndY = bodyStartY;

  const populatedStrisciataPdf = hasLeftStrisciata
    ? getPopulatedKmZeroStrisciataRows(data.kmZeroStrisciata)
    : [];

  if (hasLeftStrisciata) {
    type LeftStrisciataRow = {
      label: string;
      desc: string;
      amountText: string;
      rowH: number;
      isAuto?: boolean;
      isNegative?: boolean;
      isSubtotal?: boolean;
      isPattuito?: boolean;
    };

    const allLeftRows: LeftStrisciataRow[] = [
      {
        label: 'Prezzo Auto KM Zero',
        desc: 'Automatico (= Prezzo KM0)',
        amountText: formatEuroSafe(totals.prezzoKmZero),
        rowH: 8.4,
        isAuto: true,
      },
      ...populatedStrisciataPdf.map((row) => {
        const neg = isKmZeroStrisciataNegative(row.tipo);
        const mag = Number.isFinite(row.importo) ? Math.abs(row.importo) : 0;
        const cleanDesc = row.descrizione.trim();
        return {
          label: getKmZeroStrisciataLabel(row.tipo),
          desc: cleanDesc,
          amountText: neg ? `- ${formatEuroSafe(mag)}` : `+ ${formatEuroSafe(mag)}`,
          rowH: cleanDesc ? 8.4 : 5.7,
          isNegative: neg,
        };
      }),
      {
        label: 'TOTALE VOCI',
        desc: '',
        amountText: formatEuroSafe(totals.totaleStrisciataKmZero),
        rowH: 6.4,
        isSubtotal: true,
      },
      {
        label: 'Prezzo Pattuito',
        desc: 'Importo richiesto al cliente',
        amountText: `- ${formatEuroSafe(totals.prezzoPattuitoStrisciataKmZero)}`,
        rowH: 8.6,
        isPattuito: true,
      },
    ];

    const deltaStrisciataFormatted =
      totals.deltaStrisciataKmZero > 0.005
        ? `+${formatEuroSafe(totals.deltaStrisciataKmZero)}`
        : totals.deltaStrisciataKmZero < -0.005
          ? `-${formatEuroSafe(Math.abs(totals.deltaStrisciataKmZero))}`
          : formatEuroSafe(0);

    const strHeaderH = 10.8; // navy header (6.8) + column strip (4.0)
    const strFooterBoxH = 20.4; // delta strisciata + delta contratto + verification badge
    const sx = STR_X + 2.2;
    const sw = STR_W - 4.4;

    let currentStrPage = 1;
    doc.setPage(currentStrPage);
    let strY = bodyStartY;
    let rowIdx = 0;
    let partIndex = 0;

    while (rowIdx < allLeftRows.length) {
      const availH = maxFooterSafeY - strY;
      // Pack as many rows as fit cleanly on this page
      let consumedRowsH = 0;
      let countHere = 0;
      while (rowIdx + countHere < allLeftRows.length) {
        const candidateH = allLeftRows[rowIdx + countHere].rowH;
        const isLastIfAdded = rowIdx + countHere + 1 === allLeftRows.length;
        const reserveBottom = isLastIfAdded ? strFooterBoxH + 1.8 : 2.2;
        if (strHeaderH + consumedRowsH + candidateH + reserveBottom <= availH || countHere === 0) {
          consumedRowsH += candidateH;
          countHere += 1;
        } else {
          break;
        }
      }

      const isLastChunk = rowIdx + countHere >= allLeftRows.length;
      const chunk = allLeftRows.slice(rowIdx, rowIdx + countHere);
      const chunkCardH = strHeaderH + consumedRowsH + (isLastChunk ? strFooterBoxH + 1.8 : 2.2);

      // Card outer frame
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(...NAVY);
      doc.setLineWidth(0.42);
      doc.roundedRect(STR_X, strY, STR_W, chunkCardH, 1.6, 1.6, 'FD');

      // Navy Header bar
      doc.setFillColor(...NAVY);
      doc.roundedRect(STR_X + 0.16, strY + 0.16, STR_W - 0.32, 6.8, 1.4, 1.4, 'F');
      doc.rect(STR_X + 0.16, strY + 4.8, STR_W - 0.32, 2.2, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(255, 255, 255);
      doc.text(
        partIndex === 0 ? 'STRISCIATA CONTROLLO' : 'STRISCIATA (SEGUE)',
        sx,
        strY + 4.7
      );
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.3);
      doc.setTextColor(125, 211, 252);
      doc.text('KM0', STR_X + STR_W - 2.2, strY + 4.7, { align: 'right' });

      // Sub-header strip
      const subTop = strY + 6.8;
      doc.setFillColor(...SURFACE_SOFT);
      doc.rect(STR_X + 0.2, subTop, STR_W - 0.4, 4.0, 'F');
      doc.setDrawColor(...BORDER_LIGHT);
      doc.setLineWidth(0.24);
      doc.line(STR_X, subTop + 4.0, STR_X + STR_W, subTop + 4.0);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.7);
      doc.setTextColor(...SLATE_500);
      doc.text('VOCE', sx, subTop + 2.8);
      doc.text('IMPORTO', sx + sw, subTop + 2.8, { align: 'right' });

      // Rows
      let ry = subTop + 4.0;
      chunk.forEach((r, idx) => {
        if (r.isAuto) {
          doc.setFillColor(...BLUE_TINT);
          doc.rect(STR_X + 0.25, ry + 0.1, STR_W - 0.5, r.rowH - 0.2, 'F');
        } else if (r.isSubtotal) {
          doc.setFillColor(...SURFACE_STRIP);
          doc.rect(STR_X + 0.25, ry + 0.1, STR_W - 0.5, r.rowH - 0.2, 'F');
        } else if (r.isPattuito) {
          doc.setFillColor(...AMBER_BG);
          doc.rect(STR_X + 0.25, ry + 0.1, STR_W - 0.5, r.rowH - 0.2, 'F');
        } else if (r.isNegative) {
          doc.setFillColor(254, 242, 242);
          doc.rect(STR_X + 0.25, ry + 0.1, STR_W - 0.5, r.rowH - 0.2, 'F');
        } else if (idx % 2 === 1) {
          doc.setFillColor(...SURFACE_SOFT);
          doc.rect(STR_X + 0.25, ry + 0.1, STR_W - 0.5, r.rowH - 0.2, 'F');
        }

        const line1Y = ry + 4.0;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(r.isSubtotal || r.isPattuito ? 7.3 : 7.0);
        const lblColor: [number, number, number] = r.isNegative
          ? CRIMSON
          : r.isAuto
            ? BLUE_TEXT
            : r.isPattuito
              ? AMBER_TEXT
              : NAVY;
        doc.setTextColor(...lblColor);
        doc.text(clampText(doc, r.label, sw - 20.5), sx, line1Y);

        doc.setFont('courier', 'bold');
        doc.setFontSize(r.isSubtotal || r.isPattuito ? 7.9 : 7.5);
        const amtColor: [number, number, number] = r.isNegative
          ? CRIMSON
          : r.isAuto
            ? BLUE_TEXT
            : r.isPattuito
              ? AMBER_TEXT
              : r.isSubtotal
                ? NAVY
                : INK;
        doc.setTextColor(...amtColor);
        doc.text(r.amountText, sx + sw, line1Y, { align: 'right' });

        if (r.desc) {
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(6.0);
          const dColor: [number, number, number] = r.isNegative
            ? [153, 27, 27]
            : r.isAuto
              ? BLUE_TEXT
              : r.isPattuito
                ? AMBER_TEXT
                : SLATE_500;
          doc.setTextColor(...dColor);
          doc.text(clampText(doc, r.desc, sw), sx, line1Y + 3.2);
        }

        doc.setDrawColor(220, 228, 238);
        doc.setLineWidth(0.2);
        doc.line(STR_X + 0.3, ry + r.rowH, STR_X + STR_W - 0.3, ry + r.rowH);
        ry += r.rowH;
      });

      // Verification Footer Box on final chunk
      if (isLastChunk) {
        const boxY = ry + 1.1;
        const boxH = strFooterBoxH - 1.3;
        const okMatch = totals.strisciataQuadraConDelta;
        const sumBg: [number, number, number] = okMatch ? [236, 253, 245] : [254, 242, 242];
        const sumBorder: [number, number, number] = okMatch ? EMERALD : CRIMSON;
        const sumText: [number, number, number] = okMatch ? [6, 95, 70] : CRIMSON;

        doc.setFillColor(...sumBg);
        doc.setDrawColor(...sumBorder);
        doc.setLineWidth(0.38);
        doc.roundedRect(sx - 0.8, boxY, sw + 1.6, boxH, 1.2, 1.2, 'FD');

        // Row 1: Delta Strisciata
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.9);
        doc.setTextColor(...SLATE_700);
        doc.text('DELTA STRISCIATA', sx + 0.5, boxY + 4.4);
        doc.setFont('courier', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(...NAVY);
        doc.text(deltaStrisciataFormatted, sx + sw - 0.5, boxY + 4.4, { align: 'right' });

        // Row 2: Delta Contratto
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.9);
        doc.setTextColor(...SLATE_700);
        doc.text('DELTA CONTRATTO', sx + 0.5, boxY + 9.4);
        doc.setFont('courier', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(...deltaColor);
        doc.text(deltaFormatted, sx + sw - 0.5, boxY + 9.4, { align: 'right' });

        // Divider
        const divColor: [number, number, number] = okMatch ? [167, 243, 208] : [254, 202, 202];
        doc.setDrawColor(...divColor);
        doc.setLineWidth(0.26);
        doc.line(sx + 0.4, boxY + 11.7, sx + sw - 0.4, boxY + 11.7);

        // Status line
        const diffSign =
          totals.scostamentoStrisciataDelta > 0.005
            ? '+'
            : totals.scostamentoStrisciataDelta < -0.005
              ? '-'
              : '';
        const diffFormatted = `${diffSign}${formatEuroSafe(
          Math.abs(totals.scostamentoStrisciataDelta)
        )}`;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.1);
        doc.setTextColor(...sumText);
        doc.text(
          okMatch ? 'VERIFICA OK (= DELTA)' : `SCOST.: ${diffFormatted}`,
          STR_X + STR_W / 2,
          boxY + 16.5,
          { align: 'center' }
        );
      }

      strY += chunkCardH + GAP;
      rowIdx += countHere;
      partIndex += 1;

      leftEndPage = currentStrPage;
      leftEndY = strY;

      if (rowIdx < allLeftRows.length) {
        currentStrPage += 1;
        if (currentStrPage <= doc.getNumberOfPages()) {
          doc.setPage(currentStrPage);
          strY = bodyStartY;
        } else {
          doc.addPage();
          strY = drawHeader(doc, data, certification);
        }
      }
    }
  }

  // Sync cursor to the lowest point across left & right columns before drawing full-width signatures
  const finalPage = Math.max(rightEndPage, leftEndPage);
  doc.setPage(finalPage);
  if (rightEndPage === leftEndPage) {
    y = Math.max(rightEndY, leftEndY);
  } else if (rightEndPage > leftEndPage) {
    y = rightEndY;
  } else {
    y = leftEndY;
  }

  // =========================================================================
  // AUTORIZZAZIONI & FIRME (Con Firma Digitale Certificata + Firma Digitale Referente Usato se Usato di Valore)
  // =========================================================================
  const showRespUsato = hasRiepilogoUsatoOrRottamazione(data) || Boolean(usedCertMeta);
  if (y + 24.0 > maxFooterSafeY) {
    doc.addPage();
    y = drawHeader(doc, data, certification);
  }
  const sigCardH = Math.min(31.0, Math.max(24.0, maxFooterSafeY - y));

  const leftW = CONTENT_W * 0.34;
  const rightW = CONTENT_W - leftW - COL_GAP;
  const rightX = MARGIN_X + leftW + COL_GAP;

  doc.setFillColor(...SURFACE_SOFT);
  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.3);
  doc.roundedRect(MARGIN_X, y, leftW, sigCardH, 1.6, 1.6, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...NAVY);
  doc.text('CONTROLLI INTERNI', MARGIN_X + 3.4, y + 5.6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...SLATE_700);
  if (certification) {
    doc.setTextColor(...EMERALD);
    doc.setFont('helvetica', 'bold');
    doc.text('[X] Certificazione Dir. Vendite Emessa', MARGIN_X + 3.4, y + 10.4);
    if (usedCertMeta) {
      doc.text('[X] Certificazione Ref. Usato Emessa', MARGIN_X + 3.4, y + 14.7);
      doc.setTextColor(...SLATE_700);
      doc.setFont('helvetica', 'normal');
      doc.text('[  ] Sblocco Logistica Direzione Gen.', MARGIN_X + 3.4, y + 18.8);
    } else if (showRespUsato) {
      doc.setTextColor(...SLATE_700);
      doc.setFont('helvetica', 'normal');
      doc.text(
        data.rottamazione ? '[  ] Verifica Resp. Usato / Rottamazione' : '[  ] Verifica Resp. Usato / Permuta',
        MARGIN_X + 3.4,
        y + 14.7
      );
      doc.text('[  ] Sblocco Logistica Direzione Gen.', MARGIN_X + 3.4, y + 18.8);
    } else {
      doc.setTextColor(...SLATE_700);
      doc.setFont('helvetica', 'normal');
      doc.text('[  ] Sblocco Logistica Direzione Gen.', MARGIN_X + 3.4, y + 15.0);
      if (certification.revisionCount && certification.revisionCount > 0) {
        doc.text(`Revisione Back Office n. ${certification.revisionCount}`, MARGIN_X + 3.4, y + 19.0);
      }
    }
  } else if (showRespUsato) {
    doc.text(
      data.rottamazione ? '[  ] Verifica Resp. Usato / Rottamazione' : '[  ] Verifica Resp. Usato / Permuta',
      MARGIN_X + 3.4,
      y + 11.2
    );
    doc.text('[  ] Sblocco Logistica Direzione Gen.', MARGIN_X + 3.4, y + 16.0);
  } else {
    doc.text('[  ] Sblocco Logistica Direzione Gen.', MARGIN_X + 3.4, y + 12.4);
  }
  doc.setTextColor(...SLATE_700);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.7);
  doc.text(
    `Venditore: ${clampText(doc, (data.venditore || '-').toUpperCase(), leftW - 18)}`,
    MARGIN_X + 3.4,
    y + sigCardH - 3.2
  );

  doc.setFillColor(...SURFACE_SOFT);
  doc.setDrawColor(...(certification ? EMERALD : SLATE_700));
  doc.setLineWidth(certification ? 0.48 : 0.38);
  doc.roundedRect(rightX, y, rightW, sigCardH, 1.8, 1.8, 'FD');

  const drawCertifiedStampCard = (
    bx: number,
    bw: number,
    headerLabel: string,
    signerName: string,
    signerEmail: string,
    signedAtLabel: string,
    footerCodeLine: string
  ) => {
    doc.setFillColor(236, 253, 245); // emerald-50
    doc.setDrawColor(...EMERALD);
    doc.setLineWidth(0.36);
    doc.roundedRect(bx, y + 2.2, bw, sigCardH - 4.4, 1.4, 1.4, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(bw < 64 ? 5.6 : 6.1);
    doc.setTextColor(6, 95, 70);
    doc.text(clampText(doc, headerLabel, bw - 3), bx + bw / 2, y + 5.7, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(bw < 64 ? 8.8 : 10.0);
    doc.setTextColor(...NAVY);
    doc.text(clampText(doc, signerName.toUpperCase(), bw - 4), bx + bw / 2, y + 11.4, {
      align: 'center',
    });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(bw < 64 ? 5.7 : 6.3);
    doc.setTextColor(...SLATE_700);
    doc.text(
      clampText(doc, `${signerEmail}  |  ${signedAtLabel}`, bw - 4),
      bx + bw / 2,
      y + 15.5,
      { align: 'center' }
    );

    doc.setDrawColor(167, 243, 208);
    doc.setLineWidth(0.26);
    doc.line(bx + 3, y + 17.5, bx + bw - 3, y + 17.5);

    doc.setFont('courier', 'bold');
    doc.setFontSize(bw < 64 ? 5.9 : 6.8);
    doc.setTextColor(6, 95, 70);
    doc.text(clampText(doc, footerCodeLine, bw - 4), bx + bw / 2, y + sigCardH - 3.6, {
      align: 'center',
    });
  };

  const drawDigitalSignatureBlock = (bx: number, bw: number) => {
    if (!certification) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.0);
      doc.setTextColor(...NAVY);
      doc.text('FIRMA DIR. VENDITE', bx + bw / 2, y + 6.0, { align: 'center' });

      doc.setDrawColor(...SLATE_700);
      doc.setLineWidth(0.36);
      doc.line(bx, y + sigCardH - 6.4, bx + bw, y + sigCardH - 6.4);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.3);
      doc.setTextColor(...SLATE_500);
      doc.text('Autorizzazione sconto e quadratura', bx + bw / 2, y + sigCardH - 2.8, {
        align: 'center',
      });
      return;
    }

    drawCertifiedStampCard(
      bx,
      bw,
      'FIRMA DIGITALE CERTIFICATA - DIR. VENDITE',
      certification.certifiedByName,
      certification.certifiedByEmail,
      certification.certifiedAtLabel,
      `CERT: ${certification.certificateCode}  |  SIG: ${certification.digitalSignatureCode}`
    );
  };

  if (showRespUsato) {
    const sigInnerPad = 3.2;
    const sigGap = 3.6;
    const sigColW = (rightW - sigInnerPad * 2 - sigGap) / 2;

    // Col 0: Referente Usato (Digital Signature Stamp when certified, otherwise signature line)
    const sx0 = rightX + sigInnerPad;
    if (usedCertMeta && certification) {
      drawCertifiedStampCard(
        sx0,
        sigColW,
        'FIRMA DIGITALE CERTIFICATA - REF. USATO',
        usedCertMeta.certifiedByName,
        usedCertMeta.certifiedByEmail,
        usedCertMeta.certifiedAtLabel,
        `CERT: ${certification.certificateCode}  |  SIG: ${usedCertMeta.digitalSignatureCode}`
      );
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.0);
      doc.setTextColor(...NAVY);
      doc.text('FIRMA RESP. USATO', sx0 + sigColW / 2, y + 6.0, { align: 'center' });

      doc.setDrawColor(...SLATE_700);
      doc.setLineWidth(0.36);
      doc.line(sx0, y + sigCardH - 6.4, sx0 + sigColW, y + sigCardH - 6.4);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.3);
      doc.setTextColor(...SLATE_500);
      doc.text(
        data.rottamazione ? 'Visto pratica rottamazione' : 'Approvazione valutazione permuta',
        sx0 + sigColW / 2,
        y + sigCardH - 2.8,
        { align: 'center' }
      );
    }

    // Col 1: Dir. Vendite (with Digital Signature Stamp when certified)
    const sx1 = rightX + sigInnerPad + sigColW + sigGap;
    drawDigitalSignatureBlock(sx1, sigColW);
  } else {
    // Nessun usato o rottamazione: solo Dir. Vendite centrata
    const singleW = certification ? rightW - 8 : Math.min(76, rightW - 22);
    const sx = rightX + (rightW - singleW) / 2;
    drawDigitalSignatureBlock(sx, singleW);
  }

  // =========================================================================
  // FOOTER (su tutte le pagine: Pag. X di N)
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  const footerLeftText = safeText(
    certification
      ? usedCertMeta
        ? `${data.societa}  |  Cert. ${certification.certificateCode}  |  Firme: ${certification.certifiedByName} & ${usedCertMeta.certifiedByName}`
        : `${data.societa}  |  Certificato ${certification.certificateCode}  |  Firmato digitalmente da ${certification.certifiedByName}`
      : `${data.societa}  |  Riepilogo Sconti Nuovo Km Zero  |  Venditore: ${data.venditore || '-'}`
  );
  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    doc.setPage(pageNum);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.setLineWidth(0.28);
    doc.line(MARGIN_X, PAGE_H - 9.2, PAGE_W - MARGIN_X, PAGE_H - 9.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.0);
    doc.setTextColor(...SLATE_500);
    doc.text(footerLeftText, MARGIN_X, PAGE_H - 5.3);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    doc.setTextColor(...NAVY);
    doc.text(
      `Data ${formatDateIt(data.dataContratto)}  |  Pag. ${pageNum} di ${totalPages}`,
      PAGE_W - MARGIN_X,
      PAGE_H - 5.3,
      { align: 'right' }
    );
  }

  const safeCompany = safeText(data.societa)
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const safeVehicle = safeText(`${data.marca}_${data.modello}`)
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 26);
  const safeDate = (data.dataContratto || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
  const certPart = certification ? `_${safeText(certification.certificateCode)}` : '';
  doc.save(
    `Riepilogo_Sconti_Nuovo_Km_Zero${certPart}_${safeCompany}${safeVehicle ? `_${safeVehicle}` : ''}_${safeDate}.pdf`
  );
}
