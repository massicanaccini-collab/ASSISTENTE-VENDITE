import { jsPDF } from 'jspdf';
import { DEFAULT_RIEPILOGO_SCONTI_CATALOG } from '../constants/riepilogoScontiCatalog';
import type {
  RiepilogoFinanziamentoType,
  RiepilogoKmZeroExtraCostType,
  RiepilogoScontiCatalogDoc,
  RiepilogoScontiData,
} from '../types';
import { formatEuro } from './currency';

const NAVY: [number, number, number] = [11, 31, 66];
const NAVY_MID: [number, number, number] = [22, 53, 107];
const CRIMSON: [number, number, number] = [176, 0, 20];
const EMERALD: [number, number, number] = [22, 163, 74];
const INK: [number, number, number] = [15, 23, 42];
const SLATE_700: [number, number, number] = [51, 65, 85];
const SLATE_500: [number, number, number] = [100, 116, 139];
const BORDER_LIGHT: [number, number, number] = [216, 224, 234];
const SURFACE_SOFT: [number, number, number] = [248, 250, 252];
const SURFACE_STRIP: [number, number, number] = [241, 245, 249];
const AMBER_BG: [number, number, number] = [254, 243, 199];
const AMBER_TEXT: [number, number, number] = [146, 64, 14];
const BLUE_TINT: [number, number, number] = [239, 246, 255];
const BLUE_BORDER: [number, number, number] = [191, 219, 254];
const BLUE_TEXT: [number, number, number] = [30, 58, 138];

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 11;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 188mm
const COL_GAP = 3.5;
const HALF_W = (CONTENT_W - COL_GAP) / 2; // 92.25mm

export const RIEPILOGO_PRESENTAZIONE_FIXED_COST = 60;

export const KM_ZERO_EXTRA_COST_OPTIONS: ReadonlyArray<{
  value: RiepilogoKmZeroExtraCostType;
  label: string;
  requiresDescription: boolean;
  placeholder?: string;
}> = [
  {
    value: 'SPESE_VOLTURE_KM_ZERO',
    label: 'Spese Volture KM Zero',
    requiresDescription: false,
  },
  {
    value: 'SPESE_VOLTURE_PERMUTA',
    label: 'Spese Volture Permuta',
    requiresDescription: false,
  },
  {
    value: 'KIT_PRECONSEGNA',
    label: 'Kit Preconsegna',
    requiresDescription: false,
  },
  {
    value: 'ACCESSORI_AFTER_MARKET',
    label: 'Accessori After Market',
    requiresDescription: true,
    placeholder: 'Es. Sensori parcheggio, pellicole, antifurto...',
  },
  {
    value: 'ALTRE_SPESE_VARIE',
    label: 'Altre Spese Varie',
    requiresDescription: true,
    placeholder: 'Descrivi la spesa aggiuntiva...',
  },
];

export function getKmZeroExtraCostLabel(tipo: RiepilogoKmZeroExtraCostType): string {
  return KM_ZERO_EXTRA_COST_OPTIONS.find((opt) => opt.value === tipo)?.label ?? tipo;
}

export function kmZeroExtraCostNeedsDescription(tipo: RiepilogoKmZeroExtraCostType): boolean {
  return Boolean(
    KM_ZERO_EXTRA_COST_OPTIONS.find((opt) => opt.value === tipo)?.requiresDescription
  );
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
  delta: number;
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
  const totaleAltriCostiKmZero =
    data.tipoVettura === 'KMZERO' && Array.isArray(data.kmZeroAltriCosti)
      ? data.kmZeroAltriCosti.reduce(
          (sum, item) => sum + (Number.isFinite(item.importo) ? Math.max(0, item.importo) : 0),
          0
        )
      : 0;
  const prezzoKmZero =
    data.tipoVettura === 'KMZERO' ? listino - scontoKm + totaleAltriCostiKmZero : 0;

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
    totaleIncentivi +
    costoMediazione +
    costoPresentazione;
  const totaleEffettivo = Number.isFinite(data.totaleEffettivo) ? data.totaleEffettivo : 0;
  const delta = totaleEffettivo - totaleTeorico;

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
    delta,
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
  const headerH = 6.2;

  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.28);
  doc.roundedRect(x, y, w, h, 1.6, 1.6, 'FD');

  doc.setFillColor(...SURFACE_SOFT);
  doc.roundedRect(x + 0.14, y + 0.14, w - 0.28, headerH, 1.4, 1.4, 'F');
  doc.rect(x + 0.14, y + headerH - 1.8, w - 0.28, 2.0, 'F');

  doc.setFillColor(...CRIMSON);
  doc.rect(x, y + 1.0, 1.5, headerH - 2.0, 'F');

  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.2);
  doc.line(x, y + headerH, x + w, y + headerH);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.0);
  doc.setTextColor(...CRIMSON);
  doc.text(num, x + 3.4, y + 4.3);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(...NAVY);
  doc.text(safeText(title).toUpperCase(), x + 8.6, y + 4.3);

  if (rightBadge) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.6);
    doc.setTextColor(...SLATE_500);
    doc.text(safeText(rightBadge).toUpperCase(), x + w - 2.8, y + 4.3, { align: 'right' });
  }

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
  doc.setFontSize(5.7);
  doc.setTextColor(...SLATE_500);
  doc.text(safeText(label).toUpperCase(), anchorX, y, { align });

  doc.setFont(opts?.mono ? 'courier' : 'helvetica', 'bold');
  doc.setFontSize(opts?.size ?? (opts?.mono ? 7.9 : 8.0));
  doc.setTextColor(...(opts?.highlight ? NAVY : INK));
  doc.text(clampText(doc, value || '-', maxW), anchorX, y + 3.5, { align });
}

function drawHeader(
  doc: jsPDF,
  data: RiepilogoScontiData,
  certification?: RiepilogoScontiCertificationMeta
): number {
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, PAGE_W, 21.5, 'F');
  doc.setFillColor(...(certification ? EMERALD : CRIMSON));
  doc.rect(0, 21.5, PAGE_W, 1.3, 'F');

  // Monogram P/
  doc.setFillColor(...NAVY_MID);
  doc.roundedRect(MARGIN_X, 4.6, 12, 12, 1.8, 1.8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.0);
  doc.text('P', MARGIN_X + 3.3, 13.1);
  doc.setFillColor(200, 16, 46);
  doc.rect(MARGIN_X + 8.3, 7.3, 1.5, 6.8, 'F');

  // Company Title
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.8);
  doc.text(safeText(data.societa).toUpperCase(), MARGIN_X + 15.2, 10.2);

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.9);
  doc.text(
    certification
      ? `GRUPPO PALMUCCI  |  CERTIFICATO UFFICIALE ${safeText(certification.certificateCode)}`
      : 'GRUPPO PALMUCCI  |  SCHEDA CONFIGURAZIONE VENDITA & QUADRATURA',
    MARGIN_X + 15.2,
    15.0
  );

  // Right Document Title
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('RIEPILOGO SCONTI NUOVO KM ZERO', PAGE_W - MARGIN_X, 10.2, { align: 'right' });

  const tipoVettLabel = data.tipoVettura === 'KMZERO' ? 'VETTURA KM ZERO' : 'VETTURA NUOVA';
  const tipoPagLabel =
    data.tipoPagamento === 'FINANZIATO' ? 'RATEALE / LEASING / NOLEGGIO' : 'CONTANTI';
  doc.setTextColor(certification ? 134 : 252, certification ? 239 : 165, certification ? 172 : 165);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.9);
  doc.text(
    certification
      ? `CERTIFICATO DIGITALMENTE  -  ${tipoVettLabel} / ${tipoPagLabel}`
      : `${tipoVettLabel}  -  ${tipoPagLabel}`,
    PAGE_W - MARGIN_X,
    15.0,
    { align: 'right' }
  );

  // Metadata Strip
  const stripY = 22.8;
  const stripH = 9.2;
  doc.setFillColor(...SURFACE_STRIP);
  doc.rect(0, stripY, PAGE_W, stripH, 'F');
  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.26);
  doc.line(0, stripY + stripH, PAGE_W, stripY + stripH);

  const drawMeta = (
    x: number,
    label: string,
    val: string,
    maxW: number,
    align: 'left' | 'right' = 'left'
  ) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.7);
    doc.setTextColor(...SLATE_500);
    doc.text(label, x, stripY + 3.4, { align });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...NAVY);
    doc.text(clampText(doc, val, maxW), x, stripY + 7.4, { align });
  };

  drawMeta(MARGIN_X, 'SOCIETA / CONCESSIONARIA', data.societa, 56);
  drawMeta(MARGIN_X + 61, 'VENDITORE', (data.venditore || '-').toUpperCase(), 54);
  drawMeta(
    MARGIN_X + 119,
    certification ? 'PROTOCOLLO / CERTIFICATO' : 'CONFIGURAZIONE',
    certification
      ? `${certification.protocollo} / ${certification.certificateCode}`
      : `${tipoVettLabel} / ${data.tipoPagamento === 'FINANZIATO' ? 'FINANZIATO' : 'CONTANTI'}`,
    47
  );
  drawMeta(PAGE_W - MARGIN_X, 'DATA CONTRATTO', formatDateIt(data.dataContratto), 24, 'right');

  return stripY + stripH + 3.4;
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
  const denseMode =
    maxSideRows >= 5 || isFidelizzante || populatedInsidea.length >= 3 || showCompactOptionalOnFin;
  const ultraDense =
    showCompactOptionalOnFin &&
    (isFidelizzante ||
      !isNuova ||
      maxSideRows >= 4 ||
      Boolean(data.hasMediazione) ||
      Boolean(data.hasPresentazione));
  const GAP = ultraDense ? 2.0 : denseMode ? 2.6 : 3.2;
  const TABLE_ROW_H = ultraDense ? 4.3 : denseMode ? 4.7 : 5.3;

  let y = drawHeader(doc, data, certification);

  // =========================================================================
  // 01. IDENTIFICAZIONE CLIENTE E VEICOLO (Cleanly adapts to NUOVA vs KMZERO)
  // =========================================================================
  const clienteFull = `${data.clienteCognome || ''} ${data.clienteNome || ''}`.trim().toUpperCase();
  const card1H = 25.0;
  const c1Body = drawCardBox(
    doc,
    MARGIN_X,
    y,
    CONTENT_W,
    card1H,
    nextSec(),
    'Identificazione Cliente e Veicolo',
    data.marca ? `${data.marca}${data.modello ? ` - ${data.modello}` : ''}` : undefined
  );

  const p1X = MARGIN_X + 3.4;
  const clienteLabel =
    data.tipoCliente === 'AZIENDA'
      ? 'Ragione Sociale (Azienda)'
      : data.tipoCliente === 'DITTA_INDIVIDUALE'
        ? 'Cliente (Ditta Individuale)'
        : 'Cliente (Cognome e Nome)';
  drawField(doc, p1X, c1Body + 3.6, 58, clienteLabel, clienteFull || '-', {
    highlight: true,
    size: 8.3,
  });
  drawField(doc, p1X + 61, c1Body + 3.6, 30, 'Marca Veicolo', (data.marca || '-').toUpperCase(), {
    highlight: true,
    size: 8.2,
  });
  drawField(doc, p1X + 94, c1Body + 3.6, 40, 'Modello Veicolo', (data.modello || '-').toUpperCase(), {
    highlight: true,
    size: 8.2,
  });
  drawField(doc, p1X + 137, c1Body + 3.6, 44, 'Allestimento', (data.allestimento || '-').toUpperCase());

  doc.setDrawColor(235, 240, 246);
  doc.setLineWidth(0.2);
  doc.line(p1X, c1Body + 9.4, MARGIN_X + CONTENT_W - 3.4, c1Body + 9.4);

  if (isNuova) {
    drawField(doc, p1X, c1Body + 12.8, 58, 'Numero Telaio (VIN)', (data.telaio || '-').toUpperCase(), {
      mono: true,
      size: 8.0,
    });
    drawField(doc, p1X + 62, c1Body + 12.8, 62, 'Venditore', (data.venditore || '-').toUpperCase());

    const linkX = p1X + 128;
    const linkW = 53.2;
    const linkY = c1Body + 10.4;
    const linkH = 7.4;
    doc.setFillColor(...BLUE_TINT);
    doc.setDrawColor(...BLUE_BORDER);
    doc.setLineWidth(0.24);
    doc.roundedRect(linkX, linkY, linkW, linkH, 1.2, 1.2, 'FD');

    const linkLabel =
      data.societa === 'Nuova 4M S.r.l.' ? 'PREZZO LISTINO / LINK' : 'PREZZO LINK FIAT';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.5);
    doc.setTextColor(...BLUE_TEXT);
    doc.text(linkLabel, linkX + 2.4, linkY + 2.8);

    doc.setFont('courier', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(...BLUE_TEXT);
    doc.text(formatEuroSafe(data.prezzoLinkFiat), linkX + linkW - 2.4, linkY + 5.7, {
      align: 'right',
    });
  } else {
    // KM ZERO: NO Prezzo Link Fiat shown at all
    drawField(doc, p1X, c1Body + 12.8, 72, 'Numero Telaio (VIN)', (data.telaio || '-').toUpperCase(), {
      mono: true,
      size: 8.2,
    });
    drawField(doc, p1X + 76, c1Body + 12.8, 68, 'Venditore', (data.venditore || '-').toUpperCase());
    drawField(doc, p1X + 148, c1Body + 12.8, 33, 'Data Contratto', formatDateIt(data.dataContratto), {
      align: 'right',
    });
  }

  y += card1H + GAP;

  // =========================================================================
  // CONDITIONAL PRICING / TRADE-IN ROW
  // - If NUOVA: ONLY Permuta / Valutazione Usato (Full-Width, NO KM Zero block!)
  // - If KMZERO: Configurazione KM Zero (Left) + Permuta / Valutazione Usato (Right)
  // =========================================================================
  const rightColX = MARGIN_X + HALF_W + COL_GAP;

  if (isNuova) {
    const cardPermH = 19.5;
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
      drawField(doc, px, cPermBody + 4.4, 52, 'Modalita Ritiro', 'ROTTAMAZIONE', {
        highlight: true,
        size: 8.4,
      });
      drawField(doc, px + 56, cPermBody + 4.4, 72, 'Valore Usato', '€ 0,00 (Rottamazione)', {
        mono: true,
      });
      drawField(
        doc,
        px + 132,
        cPermBody + 4.4,
        49,
        'Quota Usato in Quadratura',
        formatEuroSafe(0),
        { mono: true, highlight: true, align: 'right', size: 8.6 }
      );
    } else {
      drawField(doc, px, cPermBody + 4.4, 42, 'Fonte Quotazione', data.fonteQuotazione || '-', {
        highlight: true,
      });
      drawField(
        doc,
        px + 46,
        cPermBody + 4.4,
        36,
        data.usatoVgf ? 'Valore Lordo (VGF)' : 'Valore Lordo Usato',
        formatEuroSafe(data.permutaLordo),
        { mono: true }
      );

      // Detr IVA 40% tile
      const ivaX = px + 86;
      const ivaW = 54;
      const ivaY = cPermBody + 2.4;
      const ivaH = 8.4;
      doc.setFillColor(...(data.detrIva40 ? AMBER_BG : SURFACE_SOFT));
      doc.setDrawColor(...BORDER_LIGHT);
      doc.setLineWidth(0.22);
      doc.roundedRect(ivaX, ivaY, ivaW, ivaH, 1.1, 1.1, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.5);
      doc.setTextColor(...(data.detrIva40 ? AMBER_TEXT : SLATE_500));
      doc.text(
        data.detrIva40 ? '[X] DETR. IVA 40% NETTO' : '[ ] DETR. IVA 40% NETTO',
        ivaX + 2.4,
        ivaY + 3.2
      );
      doc.setFont('courier', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(...(data.detrIva40 ? AMBER_TEXT : SLATE_500));
      doc.text(
        data.detrIva40 ? formatEuroSafe(data.permutaNetto) : 'Non applicata',
        ivaX + 2.4,
        ivaY + 6.8
      );

      // Right: Quota Usato Applicata in Formula
      drawField(
        doc,
        px + 144,
        cPermBody + 4.4,
        37,
        'Quota Usato in Quadratura',
        formatEuroSafe(totals.quotaUsatoRiferimento),
        { mono: true, highlight: true, align: 'right', size: 8.6 }
      );
    }

    y += cardPermH + GAP;
  } else {
    // KM ZERO: Side-by-side 02 KM Zero + 03 Permuta Usato
    const kmZeroExtraItems = (data.kmZeroAltriCosti || []).filter(
      (item) => (Number.isFinite(item.importo) && item.importo > 0) || item.descrizione.trim() !== ''
    );
    const extraStepH = 4.3;
    const card23H = Math.max(26.5, 26.5 + kmZeroExtraItems.length * extraStepH);
    const c2Body = drawCardBox(
      doc,
      MARGIN_X,
      y,
      HALF_W,
      card23H,
      nextSec(),
      'Configurazione KM Zero',
      kmZeroExtraItems.length > 0 ? 'Listino, Sconto & Costi' : 'Listino & Sconto KM0'
    );
    {
      const lx = MARGIN_X + 3.2;
      const lw = HALF_W - 6.4;
      const drawKvRow = (ry: number, lbl: string, val: string, boldBg?: boolean, muted?: boolean) => {
        if (boldBg) {
          doc.setFillColor(...SURFACE_STRIP);
          doc.roundedRect(lx - 1, ry - 3.3, lw + 2, 5.4, 0.8, 0.8, 'F');
        }
        doc.setFont('helvetica', boldBg ? 'bold' : muted ? 'normal' : 'bold');
        doc.setFontSize(muted ? 6.3 : 6.9);
        doc.setTextColor(...(boldBg ? NAVY : SLATE_700));
        doc.text(clampText(doc, lbl, lw - 24), lx, ry);
        doc.setFont('courier', 'bold');
        doc.setFontSize(boldBg ? 8.3 : muted ? 7.2 : 7.9);
        doc.setTextColor(...(boldBg ? NAVY : INK));
        doc.text(val, lx + lw, ry, { align: 'right' });
      };

      drawKvRow(c2Body + 5.0, 'Prezzo Listino', formatEuroSafe(data.listinoKmZero));
      doc.setDrawColor(235, 240, 246);
      doc.line(lx, c2Body + 6.9, lx + lw, c2Body + 6.9);
      drawKvRow(c2Body + 11.1, 'Sconto KM Zero', formatEuroSafe(data.scontoKmZero));

      let rowY = c2Body + 11.1;
      for (const extra of kmZeroExtraItems) {
        doc.setDrawColor(235, 240, 246);
        doc.line(lx, rowY + 1.6, lx + lw, rowY + 1.6);
        rowY += extraStepH;
        const baseLbl = getKmZeroExtraCostLabel(extra.tipo);
        const desc = extra.descrizione.trim();
        const fullLbl = desc ? `+ ${baseLbl} (${desc})` : `+ ${baseLbl}`;
        drawKvRow(rowY, fullLbl, `+ ${formatEuroSafe(extra.importo)}`, false, true);
      }

      drawKvRow(rowY + 6.1, 'TOTALE KM ZERO', formatEuroSafe(totals.prezzoKmZero), true);
    }

    const c3Body = drawCardBox(
      doc,
      rightColX,
      y,
      HALF_W,
      card23H,
      nextSec(),
      'Permuta / Valutazione Usato',
      data.rottamazione ? 'ROTTAMAZIONE' : data.usatoVgf ? 'USATO VGF' : undefined
    );
    {
      const rx = rightColX + 3.2;
      const rw = HALF_W - 6.4;

      if (data.rottamazione) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.9);
        doc.setTextColor(...SLATE_700);
        doc.text('Tipologia Ritiro', rx, c3Body + 5.0);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.setTextColor(...CRIMSON);
        doc.text('ROTTAMAZIONE', rx + rw, c3Body + 5.0, { align: 'right' });

        doc.setDrawColor(235, 240, 246);
        doc.line(rx, c3Body + 6.9, rx + rw, c3Body + 6.9);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.9);
        doc.setTextColor(...SLATE_700);
        doc.text('Valore Usato (Fisso)', rx, c3Body + 11.1);
        doc.setFont('courier', 'bold');
        doc.setFontSize(7.9);
        doc.setTextColor(...INK);
        doc.text(formatEuroSafe(0), rx + rw, c3Body + 11.1, { align: 'right' });

        doc.setFillColor(...SURFACE_STRIP);
        doc.roundedRect(rx - 1, c3Body + 13.9, rw + 2, 5.4, 0.8, 0.8, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.7);
        doc.setTextColor(...NAVY);
        doc.text('QUOTA USATO IN QUADRATURA', rx, c3Body + 17.2);
        doc.setFont('courier', 'bold');
        doc.setFontSize(8.1);
        doc.setTextColor(...NAVY);
        doc.text(formatEuroSafe(0), rx + rw, c3Body + 17.2, { align: 'right' });
      } else {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.9);
        doc.setTextColor(...SLATE_700);
        doc.text('Fonte Quotazione', rx, c3Body + 5.0);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.setTextColor(...NAVY);
        doc.text(data.fonteQuotazione || '-', rx + rw, c3Body + 5.0, { align: 'right' });

        doc.setDrawColor(235, 240, 246);
        doc.line(rx, c3Body + 6.9, rx + rw, c3Body + 6.9);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.9);
        doc.setTextColor(...SLATE_700);
        doc.text(
          data.usatoVgf ? 'Valore Lordo Usato (USATO VGF)' : 'Valore Lordo Usato',
          rx,
          c3Body + 11.1
        );
        doc.setFont('courier', 'bold');
        doc.setFontSize(7.9);
        doc.setTextColor(...(data.detrIva40 ? SLATE_500 : INK));
        doc.text(formatEuroSafe(data.permutaLordo), rx + rw, c3Body + 11.1, { align: 'right' });

        doc.setFillColor(...(data.detrIva40 ? AMBER_BG : SURFACE_SOFT));
        doc.roundedRect(rx - 1, c3Body + 13.9, rw + 2, 5.4, 0.8, 0.8, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.7);
        doc.setTextColor(...(data.detrIva40 ? AMBER_TEXT : SLATE_500));
        doc.text(
          data.detrIva40 ? '[X] DETR. IVA 40% NETTO (ATTIVA)' : '[ ] DETR. IVA 40% NETTO',
          rx,
          c3Body + 17.2
        );
        doc.setFont('courier', 'bold');
        doc.setFontSize(8.1);
        doc.setTextColor(...(data.detrIva40 ? AMBER_TEXT : SLATE_500));
        doc.text(
          data.detrIva40 ? formatEuroSafe(data.permutaNetto) : '-',
          rx + rw,
          c3Body + 17.2,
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
    const card45H = 6.2 + 4.4 + sharedRows * TABLE_ROW_H + 6.4 + 1.5;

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
      doc.setFontSize(5.7);
      doc.setTextColor(...SLATE_500);
      doc.text('VOCE SCONTO', lx, c4Body + 3.2);
      doc.text('VAL. %', lx + lw - 24, c4Body + 3.2, { align: 'right' });
      doc.text('IMPORTO', lx + lw, c4Body + 3.2, { align: 'right' });
      doc.setDrawColor(...BORDER_LIGHT);
      doc.line(lx, c4Body + 4.2, lx + lw, c4Body + 4.2);

      let ry = c4Body + 4.4 + TABLE_ROW_H - 1.3;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(...INK);
      const stdDiscountLabel = data.codiceScontoConcessionaria?.trim()
        ? `Sconto Concessionaria Std (Cod. ${data.codiceScontoConcessionaria.trim()})`
        : 'Sconto Concessionaria Standard';
      doc.text(clampText(doc, stdDiscountLabel, lw - 35), lx, ry);
      doc.setFont('courier', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(...NAVY);
      doc.text(`${(data.percScontoStandard || 0).toFixed(1).replace('.', ',')}%`, lx + lw - 24, ry, {
        align: 'right',
      });
      doc.text(formatEuroSafe(totals.valoreScontoStandard), lx + lw, ry, { align: 'right' });

      extraVisible.forEach((item) => {
        ry += TABLE_ROW_H;
        doc.setDrawColor(238, 242, 246);
        doc.line(lx, ry - TABLE_ROW_H + 1.5, lx + lw, ry - TABLE_ROW_H + 1.5);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.0);
        doc.setTextColor(...SLATE_700);
        doc.text(clampText(doc, item.descrizione || 'Sconto Extra', lw - 35), lx, ry);
        doc.setFont('courier', 'normal');
        doc.setFontSize(6.6);
        doc.setTextColor(...SLATE_500);
        doc.text('Extra', lx + lw - 24, ry, { align: 'right' });
        doc.setFont('courier', 'bold');
        doc.setFontSize(7.2);
        doc.setTextColor(...INK);
        doc.text(formatEuroSafe(item.importo), lx + lw, ry, { align: 'right' });
      });

      if (extraOverflow.length > 0) {
        ry += TABLE_ROW_H;
        const ovSum = extraOverflow.reduce((s, it) => s + (it.importo || 0), 0);
        doc.setDrawColor(238, 242, 246);
        doc.line(lx, ry - TABLE_ROW_H + 1.5, lx + lw, ry - TABLE_ROW_H + 1.5);
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(6.8);
        doc.setTextColor(...SLATE_500);
        doc.text(`+ altre ${extraOverflow.length} voci sconto extra`, lx, ry);
        doc.setFont('courier', 'bold');
        doc.setFontSize(7.2);
        doc.setTextColor(...INK);
        doc.text(formatEuroSafe(ovSum), lx + lw, ry, { align: 'right' });
      }

      const totY = y + card45H - 6.6;
      doc.setFillColor(...SURFACE_STRIP);
      doc.rect(MARGIN_X + 0.2, totY, HALF_W - 0.4, 6.4, 'F');
      doc.setDrawColor(...BORDER_LIGHT);
      doc.line(MARGIN_X, totY, MARGIN_X + HALF_W, totY);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.7);
      doc.setTextColor(...NAVY);
      doc.text('TOTALE SCONTI CONCESSIONARIA', lx, totY + 4.3);
      doc.setFont('courier', 'bold');
      doc.setFontSize(8.3);
      doc.setTextColor(...NAVY);
      doc.text(formatEuroSafe(totals.totaleScontiConcessionaria), lx + lw, totY + 4.3, {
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
      doc.setFontSize(5.7);
      doc.setTextColor(...SLATE_500);
      doc.text('INIZIATIVA', rx, c5Body + 3.2);
      doc.text('CODICE', rx + rw - 24, c5Body + 3.2, { align: 'right' });
      doc.text('IMPORTO', rx + rw, c5Body + 3.2, { align: 'right' });
      doc.setDrawColor(...BORDER_LIGHT);
      doc.line(rx, c5Body + 4.2, rx + rw, c5Body + 4.2);

      let ry = c5Body + 4.4 + TABLE_ROW_H - 1.3;
      if (populatedIncentivi.length === 0) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.1);
        doc.setTextColor(...SLATE_500);
        doc.text('Nessun incentivo Casa Madre inserito', rx, ry);
      } else {
        incVisible.forEach((item, idx) => {
          if (idx > 0) {
            ry += TABLE_ROW_H;
            doc.setDrawColor(238, 242, 246);
            doc.line(rx, ry - TABLE_ROW_H + 1.5, rx + rw, ry - TABLE_ROW_H + 1.5);
          }
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.0);
          doc.setTextColor(...INK);
          doc.text(clampText(doc, item.descrizione || 'Incentivo', rw - 42), rx, ry);
          doc.setFont('courier', 'bold');
          doc.setFontSize(6.8);
          doc.setTextColor(...SLATE_700);
          doc.text(clampText(doc, (item.codice || '-').toUpperCase(), 16), rx + rw - 24, ry, {
            align: 'right',
          });
          doc.setFont('courier', 'bold');
          doc.setFontSize(7.2);
          doc.setTextColor(...INK);
          doc.text(formatEuroSafe(item.importo), rx + rw, ry, { align: 'right' });
        });

        if (incOverflow.length > 0) {
          ry += TABLE_ROW_H;
          const ovSum = incOverflow.reduce((s, it) => s + (it.importo || 0), 0);
          doc.setDrawColor(238, 242, 246);
          doc.line(rx, ry - TABLE_ROW_H + 1.5, rx + rw, ry - TABLE_ROW_H + 1.5);
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(6.8);
          doc.setTextColor(...SLATE_500);
          doc.text(`+ altri ${incOverflow.length} incentivi`, rx, ry);
          doc.setFont('courier', 'bold');
          doc.setFontSize(7.2);
          doc.setTextColor(...INK);
          doc.text(formatEuroSafe(ovSum), rx + rw, ry, { align: 'right' });
        }
      }

      const totY = y + card45H - 6.6;
      doc.setFillColor(...SURFACE_STRIP);
      doc.rect(rightColX + 0.2, totY, HALF_W - 0.4, 6.4, 'F');
      doc.setDrawColor(...BORDER_LIGHT);
      doc.line(rightColX, totY, rightColX + HALF_W, totY);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.7);
      doc.setTextColor(...NAVY);
      doc.text('TOTALE INCENTIVI CASA MADRE', rx, totY + 4.3);
      doc.setFont('courier', 'bold');
      doc.setFontSize(8.3);
      doc.setTextColor(...NAVY);
      doc.text(formatEuroSafe(totals.totaleIncentivi), rx + rw, totY + 4.3, { align: 'right' });
    }

    y += card45H + GAP;
  } else {
    const extraVisible = populatedExtraSconti.slice(0, 5);
    const extraOverflow = populatedExtraSconti.slice(5);
    const rowsCount = Math.max(1, extraVisible.length + (extraOverflow.length > 0 ? 1 : 0));
    const cardKm0ScontiH = 6.2 + 4.4 + rowsCount * TABLE_ROW_H + 6.4 + 1.5;

    const c4Body = drawCardBox(
      doc,
      MARGIN_X,
      y,
      CONTENT_W,
      cardKm0ScontiH,
      nextSec(),
      'Sconti Concessionaria',
      `${populatedExtraSconti.length} ${populatedExtraSconti.length === 1 ? 'voce' : 'voci'}`
    );
    {
      const lx = MARGIN_X + 3.4;
      const lw = CONTENT_W - 6.8;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.7);
      doc.setTextColor(...SLATE_500);
      doc.text('VOCE SCONTO CONCESSIONARIA', lx, c4Body + 3.2);
      doc.text('IMPORTO', lx + lw, c4Body + 3.2, { align: 'right' });
      doc.setDrawColor(...BORDER_LIGHT);
      doc.line(lx, c4Body + 4.2, lx + lw, c4Body + 4.2);

      let ry = c4Body + 4.4 + TABLE_ROW_H - 1.3;
      if (populatedExtraSconti.length === 0) {
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(7.1);
        doc.setTextColor(...SLATE_500);
        doc.text('Nessuno sconto concessionaria inserito', lx, ry);
      } else {
        extraVisible.forEach((item, idx) => {
          if (idx > 0) {
            ry += TABLE_ROW_H;
            doc.setDrawColor(238, 242, 246);
            doc.line(lx, ry - TABLE_ROW_H + 1.5, lx + lw, ry - TABLE_ROW_H + 1.5);
          }
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.0);
          doc.setTextColor(...INK);
          doc.text(clampText(doc, item.descrizione || 'Sconto Extra', lw - 34), lx, ry);
          doc.setFont('courier', 'bold');
          doc.setFontSize(7.2);
          doc.setTextColor(...INK);
          doc.text(formatEuroSafe(item.importo), lx + lw, ry, { align: 'right' });
        });

        if (extraOverflow.length > 0) {
          ry += TABLE_ROW_H;
          const ovSum = extraOverflow.reduce((s, it) => s + (it.importo || 0), 0);
          doc.setDrawColor(238, 242, 246);
          doc.line(lx, ry - TABLE_ROW_H + 1.5, lx + lw, ry - TABLE_ROW_H + 1.5);
          doc.setFont('helvetica', 'italic');
          doc.setFontSize(6.8);
          doc.setTextColor(...SLATE_500);
          doc.text(`+ altre ${extraOverflow.length} voci sconto concessionaria`, lx, ry);
          doc.setFont('courier', 'bold');
          doc.setFontSize(7.2);
          doc.setTextColor(...INK);
          doc.text(formatEuroSafe(ovSum), lx + lw, ry, { align: 'right' });
        }
      }

      const totY = y + cardKm0ScontiH - 6.6;
      doc.setFillColor(...SURFACE_STRIP);
      doc.rect(MARGIN_X + 0.2, totY, CONTENT_W - 0.4, 6.4, 'F');
      doc.setDrawColor(...BORDER_LIGHT);
      doc.line(MARGIN_X, totY, MARGIN_X + CONTENT_W, totY);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.7);
      doc.setTextColor(...NAVY);
      doc.text('TOTALE SCONTI CONCESSIONARIA', lx, totY + 4.3);
      doc.setFont('courier', 'bold');
      doc.setFontSize(8.3);
      doc.setTextColor(...NAVY);
      doc.text(formatEuroSafe(totals.totaleScontiConcessionaria), lx + lw, totY + 4.3, {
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
    const rowH6 = denseMode ? 5.2 : 5.8;
    const card6H = 6.2 + 4.2 + (2 + insRows.length) * rowH6 + 6.4;

    const c6Body = drawCardBox(
      doc,
      MARGIN_X,
      y,
      CONTENT_W,
      card6H,
      nextSec(),
      'Servizi Opzionali, Mopar, Officina & Polizze a Pacchetti',
      data.flexyPrimoCanoneOmaggio ? '1° Canone Flexy Omaggio: SI' : 'Pagamento Contanti'
    );

    const sx = MARGIN_X + 3.4;
    const sw = CONTENT_W - 6.8;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.7);
    doc.setTextColor(...SLATE_500);
    doc.text('TIPOLOGIA SERVIZIO', sx, c6Body + 3.1);
    doc.text('DESCRIZIONE / PACCHETTO', sx + 40, c6Body + 3.1);
    doc.text('DURATA', sx + sw - 34, c6Body + 3.1, { align: 'right' });
    doc.text('IMPORTO', sx + sw, c6Body + 3.1, { align: 'right' });
    doc.setDrawColor(...BORDER_LIGHT);
    doc.line(sx, c6Body + 4.0, sx + sw, c6Body + 4.0);

    const drawServiceRow = (
      ry: number,
      cat: string,
      desc: string,
      dur: string,
      amt: number,
      first?: boolean
    ) => {
      if (!first) {
        doc.setDrawColor(238, 242, 246);
        doc.line(sx, ry - rowH6 + 1.5, sx + sw, ry - rowH6 + 1.5);
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(...NAVY);
      doc.text(cat, sx, ry);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...INK);
      doc.text(clampText(doc, desc || '-', sw - 86), sx + 40, ry);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.1);
      doc.setTextColor(...SLATE_700);
      doc.text(dur ? `${dur} MESI` : '-', sx + sw - 34, ry, { align: 'right' });

      doc.setFont('courier', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(...INK);
      doc.text(amt > 0 ? formatEuroSafe(amt) : '-', sx + sw, ry, { align: 'right' });
    };

    let ry = c6Body + 4.2 + rowH6 - 1.5;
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
      const label = idx === 0 ? 'POLIZZA PACCHETTO' : `POLIZZA PACCHETTO #${idx + 1}`;
      if (!ins) {
        drawServiceRow(ry, label, 'Nessuna polizza selezionata', '', 0);
      } else {
        const pkgName = ins.pacchetto
          ? cashPkgLabelMap.get(ins.pacchetto) || ins.pacchetto
          : '-';
        drawServiceRow(ry, label, pkgName, ins.durataMesi, ins.importo);
      }
    });

    const barY = y + card6H - 5.6;
    doc.setFillColor(...SURFACE_STRIP);
    doc.rect(MARGIN_X + 0.2, barY, CONTENT_W - 0.4, 5.4, 'F');
    doc.setDrawColor(...BORDER_LIGHT);
    doc.line(MARGIN_X, barY, MARGIN_X + CONTENT_W, barY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.7);
    doc.setTextColor(...SLATE_700);
    doc.text('OPZIONE AGEVOLATA CANONE FLEXY:', sx, barY + 3.7);
    doc.setTextColor(...(data.flexyPrimoCanoneOmaggio ? EMERALD : SLATE_500));
    doc.text(
      data.flexyPrimoCanoneOmaggio
        ? '[X] 1° CANONE FLEXY OMAGGIO INCLUSO'
        : '[ ] NON ATTIVATA',
      sx + sw,
      barY + 3.7,
      { align: 'right' }
    );

    y += card6H + GAP;
  } else {
    const fidH = isFidelizzante ? (ultraDense ? 12.6 : 14.2) : 0;
    const serviziLineText =
      populatedServiziFin.length > 0 ? populatedServiziFin.join('  |  ') : 'Nessun servizio selezionato';
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    const wrappedServizi: string[] = doc.splitTextToSize(safeText(serviziLineText), CONTENT_W - 44);
    const serviziLines = wrappedServizi.slice(0, ultraDense ? 2 : 3);
    const serviziBoxH = Math.max(ultraDense ? 7.4 : 8.2, 3.4 + serviziLines.length * 3.3);
    const econH = ultraDense ? 10.2 : 11.4;
    const card6H = 6.2 + (ultraDense ? 8.8 : 9.4) + fidH + serviziBoxH + econH + (ultraDense ? 4.4 : 5.6);
    const finTypeStr = data.tipoFinanziamento
      ? FINANZIAMENTO_TYPE_LABELS[data.tipoFinanziamento]
      : 'NON SELEZIONATO';

    const c6Body = drawCardBox(
      doc,
      MARGIN_X,
      y,
      CONTENT_W,
      card6H,
      nextSec(),
      'Sviluppo Finanziamenti e Noleggi',
      `Formula: ${finTypeStr}`
    );

    const fx = MARGIN_X + 3.4;
    const fw = CONTENT_W - 6.8;
    let fy = c6Body + 3.4;

    drawField(doc, fx, fy, 52, 'Tipo Finanziamento', finTypeStr, { highlight: true, size: 8.2 });
    drawField(
      doc,
      fx + 56,
      fy,
      62,
      'Societa Finanziaria',
      (data.societaFinanziaria || '-').toUpperCase(),
      { highlight: true, size: 8.2 }
    );
    const grpLabel = data.gruppoServizi
      ? groupLabelMap.get(data.gruppoServizi) || data.gruppoServizi
      : '-';
    drawField(doc, fx + 122, fy, 59, 'Gruppo Servizi', grpLabel, { size: 7.8 });

    fy += ultraDense ? 5.8 : 6.2;

    if (isFidelizzante) {
      const boxY = fy + 0.5;
      const boxH = ultraDense ? 11.4 : 12.6;
      doc.setFillColor(...BLUE_TINT);
      doc.setDrawColor(...BLUE_BORDER);
      doc.setLineWidth(0.24);
      doc.roundedRect(fx, boxY, fw, boxH, 1.2, 1.2, 'FD');

      const colW = (fw - 8) / 6;
      const fidFields: Array<[string, string, boolean?]> = [
        ['MARCA FID.', (data.fidMarca || '-').toUpperCase()],
        ['MODELLO FID.', (data.fidModello || '-').toUpperCase()],
        ['MOTORIZZ.', (data.fidMotore || '-').toUpperCase()],
        ['DURATA', (data.fidDurata || '-').toUpperCase()],
        ['KM PREVISTI', (data.fidKm || '-').toUpperCase()],
        ['VALORE VGF', formatEuroSafe(data.fidVgf), true],
      ];

      fidFields.forEach(([lbl, val, isMono], idx) => {
        const cx = fx + 2.4 + idx * (colW + 0.8);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(5.3);
        doc.setTextColor(...BLUE_TEXT);
        doc.text(lbl, cx, boxY + (ultraDense ? 3.6 : 4.0));
        doc.setFont(isMono ? 'courier' : 'helvetica', 'bold');
        doc.setFontSize(7.4);
        doc.setTextColor(...BLUE_TEXT);
        doc.text(clampText(doc, val, colW), cx, boxY + (ultraDense ? 8.3 : 9.0));
      });

      fy += fidH;
    }

    const srvY = fy + 0.8;
    doc.setFillColor(...SURFACE_SOFT);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.setLineWidth(0.22);
    doc.roundedRect(fx, srvY, fw, serviziBoxH, 1.2, 1.2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.8);
    doc.setTextColor(...SLATE_500);
    doc.text('SERVIZI COMPRESI', fx + 2.4, srvY + 4.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.0);
    doc.setTextColor(...(populatedServiziFin.length > 0 ? NAVY : SLATE_500));
    serviziLines.forEach((line, idx) => {
      doc.text(line, fx + 34, srvY + 4.2 + idx * 3.3);
    });

    const econY = srvY + serviziBoxH + (ultraDense ? 1.8 : 2.2);
    const tileGap = 2.0;
    const tileW = (fw - tileGap * 5) / 6;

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

    econMetrics.forEach((m, i) => {
      const tx = fx + i * (tileW + tileGap);
      doc.setFillColor(...(m.accent ? SURFACE_STRIP : SURFACE_SOFT));
      doc.setDrawColor(...BORDER_LIGHT);
      doc.setLineWidth(0.22);
      doc.roundedRect(tx, econY, tileW, econH, 1.1, 1.1, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.2);
      doc.setTextColor(...SLATE_500);
      doc.text(m.label, tx + tileW / 2, econY + (ultraDense ? 3.5 : 3.8), { align: 'center' });

      doc.setFont('courier', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(...(m.accent ? NAVY : INK));
      doc.text(clampText(doc, m.value, tileW - 2), tx + tileW / 2, econY + (ultraDense ? 8.1 : 8.9), {
        align: 'center',
      });
    });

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
          cat: idx === 0 ? 'POLIZZA PACCHETTO' : `POLIZZA PACCH. #${idx + 1}`,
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

      const optRowH = ultraDense ? 4.3 : 4.8;
      const cardOptH = 6.2 + 3.8 + optRows.length * optRowH + 1.4;
      const cOptBody = drawCardBox(
        doc,
        MARGIN_X,
        y,
        CONTENT_W,
        cardOptH,
        nextSec(),
        'Servizi Opzionali, Mopar, Officina & Polizze a Pacchetti',
        data.flexyPrimoCanoneOmaggio
          ? '1° Canone Flexy Omaggio: SI'
          : 'Rateale / Leasing / Noleggio'
      );

      const sx = MARGIN_X + 3.4;
      const sw = CONTENT_W - 6.8;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.5);
      doc.setTextColor(...SLATE_500);
      doc.text('TIPOLOGIA SERVIZIO', sx, cOptBody + 2.8);
      doc.text('DESCRIZIONE / PACCHETTO', sx + 40, cOptBody + 2.8);
      doc.text('DURATA', sx + sw - 34, cOptBody + 2.8, { align: 'right' });
      doc.text('IMPORTO', sx + sw, cOptBody + 2.8, { align: 'right' });
      doc.setDrawColor(...BORDER_LIGHT);
      doc.line(sx, cOptBody + 3.6, sx + sw, cOptBody + 3.6);

      let ry = cOptBody + 3.6 + optRowH - 1.2;
      optRows.forEach((row, idx) => {
        if (idx > 0) {
          doc.setDrawColor(238, 242, 246);
          doc.line(sx, ry - optRowH + 1.3, sx + sw, ry - optRowH + 1.3);
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.0);
        doc.setTextColor(...NAVY);
        doc.text(row.cat, sx, ry);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.0);
        doc.setTextColor(...INK);
        doc.text(clampText(doc, row.desc || '-', sw - 86), sx + 40, ry);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.9);
        doc.setTextColor(...SLATE_700);
        doc.text(row.dur ? `${row.dur} MESI` : '-', sx + sw - 34, ry, { align: 'right' });

        doc.setFont('courier', 'bold');
        doc.setFontSize(7.4);
        doc.setTextColor(...INK);
        doc.text(row.amt > 0 ? formatEuroSafe(row.amt) : '-', sx + sw, ry, { align: 'right' });

        ry += optRowH;
      });

      y += cardOptH + GAP;
    }
  }

  // =========================================================================
  // MEDIAZIONE & PRESENTAZIONE (se presenti, sommati al Totale Teorico)
  // =========================================================================
  if (data.hasMediazione || data.hasPresentazione) {
    const mpH = 10.2;
    doc.setFillColor(...AMBER_BG);
    doc.setDrawColor(245, 158, 11);
    doc.setLineWidth(0.32);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, mpH, 1.4, 1.4, 'FD');

    const mpParts: string[] = [];
    if (data.hasMediazione) {
      const salonista = (data.mediazioneNomeSalonista || '').trim() || 'Non indicato';
      mpParts.push(
        `MEDIAZIONE — Salonista: ${salonista} (${formatEuroSafe(totals.costoMediazione)})`
      );
    }
    if (data.hasPresentazione) {
      const presentatore = (data.presentazioneNome || '').trim() || 'Non indicato';
      mpParts.push(
        `PRESENTAZIONE — Presentatore: ${presentatore} (${formatEuroSafe(totals.costoPresentazione)} auto)`
      );
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(...AMBER_TEXT);
    doc.text('COSTI AGGIUNTIVI AL TOTALE (MEDIAZIONE / PRESENTAZIONE)', MARGIN_X + 3, y + 4.1);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    doc.setTextColor(...INK);
    doc.text(clampText(doc, safeText(mpParts.join('   |   ')), CONTENT_W - 6), MARGIN_X + 3, y + 8.1);

    y += mpH + 2.2;
  }

  // =========================================================================
  // CHIUSURA & QUADRATURA ECONOMICA
  // =========================================================================
  const card7H = ultraDense ? 25.4 : 26.8;
  const maxFooterSafeY = PAGE_H - 13.5; // 283.5mm
  if (y + card7H + GAP + 24.0 > maxFooterSafeY) {
    doc.addPage();
    y = drawHeader(doc, data, certification);
  }
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.45);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, card7H, 1.8, 1.8, 'FD');

  const kpiAreaH = ultraDense ? 18.8 : 20.0;
  const colW3 = CONTENT_W / 3;

  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.26);
  doc.line(MARGIN_X + colW3, y, MARGIN_X + colW3, y + kpiAreaH);
  doc.line(MARGIN_X + colW3 * 2, y, MARGIN_X + colW3 * 2, y + kpiAreaH);

  // Col 1: Totale Teorico
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...SLATE_500);
  doc.text('TOTALE TEORICO (CALCOLATO)', MARGIN_X + colW3 / 2, y + 5.8, { align: 'center' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(13.2);
  doc.setTextColor(...BLUE_TEXT);
  doc.text(formatEuroSafe(totals.totaleTeorico), MARGIN_X + colW3 / 2, y + 13.8, {
    align: 'center',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.3);
  doc.setTextColor(...SLATE_500);
  const extraMpSuffix =
    totals.costoMediazione > 0 || totals.costoPresentazione > 0 ? ' + Med./Pres.' : '';
  doc.text(
    (isNuova ? 'Usato + Sconti Conc. + Incentivi' : 'Usato + Sconto Km0 + Sconti Conc.') +
      extraMpSuffix,
    MARGIN_X + colW3 / 2,
    y + 17.8,
    { align: 'center' }
  );

  // Col 2: Totale Effettivo
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...SLATE_500);
  doc.text('TOTALE EFFETTIVO', MARGIN_X + colW3 + colW3 / 2, y + 5.8, { align: 'center' });
  doc.setFont('courier', 'bold');
  doc.setFontSize(13.2);
  doc.setTextColor(...INK);
  doc.text(formatEuroSafe(data.totaleEffettivo), MARGIN_X + colW3 + colW3 / 2, y + 13.8, {
    align: 'center',
  });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(5.5);
  doc.setTextColor(...SLATE_500);
  doc.text('Importo applicato su contratto', MARGIN_X + colW3 + colW3 / 2, y + 17.8, {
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
  const deltaSub =
    totals.delta > 0.005
      ? 'Sforamento / Extra Sconto'
      : totals.delta < -0.005
        ? 'Margine Favorevole'
        : 'Quadratura Esatta';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...SLATE_500);
  doc.text('DELTA (EFFETTIVO - TEORICO)', MARGIN_X + colW3 * 2 + colW3 / 2, y + 5.8, {
    align: 'center',
  });
  doc.setFont('courier', 'bold');
  doc.setFontSize(13.2);
  doc.setTextColor(...deltaColor);
  doc.text(deltaFormatted, MARGIN_X + colW3 * 2 + colW3 / 2, y + 13.8, { align: 'center' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.8);
  doc.setTextColor(...deltaColor);
  doc.text(deltaSub.toUpperCase(), MARGIN_X + colW3 * 2 + colW3 / 2, y + 17.8, {
    align: 'center',
  });

  // Bottom Navy Ribbon
  doc.setFillColor(...(certification ? EMERALD : NAVY));
  doc.rect(MARGIN_X + 0.2, y + kpiAreaH, CONTENT_W - 0.4, card7H - kpiAreaH - 0.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(255, 255, 255);
  const usedCertMeta = certification?.usedCertification ?? null;
  doc.text(
    certification
      ? safeText(
          usedCertMeta
            ? `DOPPIA CERTIFICAZIONE DIGITALE: ${certification.certifiedByName.toUpperCase()} + ${usedCertMeta.certifiedByName.toUpperCase()}  |  COD. ${certification.certificateCode}`
            : `DOCUMENTO CERTIFICATO DIGITALMENTE DA ${certification.certifiedByName.toUpperCase()}  |  COD. ${certification.certificateCode}`
        )
      : 'QUADRATURA VERIFICATA  |  SCHEDA PRONTA PER APPROVAZIONE RESPONSABILI',
    MARGIN_X + CONTENT_W / 2,
    y + kpiAreaH + 4.4,
    { align: 'center' }
  );

  y += card7H + GAP;

  // =========================================================================
  // AUTORIZZAZIONI & FIRME (Con Firma Digitale Certificata + Firma Digitale Referente Usato se Usato di Valore)
  // =========================================================================
  const showRespUsato = hasRiepilogoUsatoOrRottamazione(data) || Boolean(usedCertMeta);
  const sigCardH = Math.min(31.0, Math.max(24.0, maxFooterSafeY - y));

  const leftW = CONTENT_W * 0.34;
  const rightW = CONTENT_W - leftW - COL_GAP;
  const rightX = MARGIN_X + leftW + COL_GAP;

  doc.setFillColor(...SURFACE_SOFT);
  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.26);
  doc.roundedRect(MARGIN_X, y, leftW, sigCardH, 1.6, 1.6, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(...NAVY);
  doc.text('CONTROLLI INTERNI', MARGIN_X + 3.4, y + 5.4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.1);
  doc.setTextColor(...SLATE_700);
  if (certification) {
    doc.setTextColor(...EMERALD);
    doc.setFont('helvetica', 'bold');
    doc.text('[X] Certificazione Dir. Vendite Emessa', MARGIN_X + 3.4, y + 10.2);
    if (usedCertMeta) {
      doc.text('[X] Certificazione Ref. Usato Emessa', MARGIN_X + 3.4, y + 14.5);
      doc.setTextColor(...SLATE_700);
      doc.setFont('helvetica', 'normal');
      doc.text('[  ] Sblocco Logistica Direzione Gen.', MARGIN_X + 3.4, y + 18.6);
    } else if (showRespUsato) {
      doc.setTextColor(...SLATE_700);
      doc.setFont('helvetica', 'normal');
      doc.text(
        data.rottamazione ? '[  ] Verifica Resp. Usato / Rottamazione' : '[  ] Verifica Resp. Usato / Permuta',
        MARGIN_X + 3.4,
        y + 14.5
      );
      doc.text('[  ] Sblocco Logistica Direzione Gen.', MARGIN_X + 3.4, y + 18.6);
    } else {
      doc.setTextColor(...SLATE_700);
      doc.setFont('helvetica', 'normal');
      doc.text('[  ] Sblocco Logistica Direzione Gen.', MARGIN_X + 3.4, y + 14.8);
      if (certification.revisionCount && certification.revisionCount > 0) {
        doc.text(`Revisione Back Office n. ${certification.revisionCount}`, MARGIN_X + 3.4, y + 18.8);
      }
    }
  } else if (showRespUsato) {
    doc.text(
      data.rottamazione ? '[  ] Verifica Resp. Usato / Rottamazione' : '[  ] Verifica Resp. Usato / Permuta',
      MARGIN_X + 3.4,
      y + 11.0
    );
    doc.text('[  ] Sblocco Logistica Direzione Gen.', MARGIN_X + 3.4, y + 15.8);
  } else {
    doc.text('[  ] Sblocco Logistica Direzione Gen.', MARGIN_X + 3.4, y + 12.2);
  }
  doc.setTextColor(...SLATE_700);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Venditore: ${clampText(doc, (data.venditore || '-').toUpperCase(), leftW - 18)}`,
    MARGIN_X + 3.4,
    y + sigCardH - 3.2
  );

  doc.setFillColor(...SURFACE_SOFT);
  doc.setDrawColor(...(certification ? EMERALD : SLATE_700));
  doc.setLineWidth(certification ? 0.45 : 0.35);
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
    doc.setLineWidth(0.32);
    doc.roundedRect(bx, y + 2.2, bw, sigCardH - 4.4, 1.4, 1.4, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(bw < 64 ? 5.1 : 5.6);
    doc.setTextColor(6, 95, 70);
    doc.text(clampText(doc, headerLabel, bw - 3), bx + bw / 2, y + 5.6, { align: 'center' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(bw < 64 ? 8.2 : 9.4);
    doc.setTextColor(...NAVY);
    doc.text(clampText(doc, signerName.toUpperCase(), bw - 4), bx + bw / 2, y + 11.2, {
      align: 'center',
    });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(bw < 64 ? 5.2 : 5.8);
    doc.setTextColor(...SLATE_700);
    doc.text(
      clampText(doc, `${signerEmail}  |  ${signedAtLabel}`, bw - 4),
      bx + bw / 2,
      y + 15.2,
      { align: 'center' }
    );

    doc.setDrawColor(167, 243, 208);
    doc.setLineWidth(0.24);
    doc.line(bx + 3, y + 17.2, bx + bw - 3, y + 17.2);

    doc.setFont('courier', 'bold');
    doc.setFontSize(bw < 64 ? 5.4 : 6.2);
    doc.setTextColor(6, 95, 70);
    doc.text(clampText(doc, footerCodeLine, bw - 4), bx + bw / 2, y + sigCardH - 3.8, {
      align: 'center',
    });
  };

  const drawDigitalSignatureBlock = (bx: number, bw: number) => {
    if (!certification) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(...NAVY);
      doc.text('FIRMA DIR. VENDITE', bx + bw / 2, y + 5.8, { align: 'center' });

      doc.setDrawColor(...SLATE_700);
      doc.setLineWidth(0.32);
      doc.line(bx, y + sigCardH - 6.2, bx + bw, y + sigCardH - 6.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.7);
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
      doc.setFontSize(7.2);
      doc.setTextColor(...NAVY);
      doc.text('FIRMA RESP. USATO', sx0 + sigColW / 2, y + 5.8, { align: 'center' });

      doc.setDrawColor(...SLATE_700);
      doc.setLineWidth(0.32);
      doc.line(sx0, y + sigCardH - 6.2, sx0 + sigColW, y + sigCardH - 6.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.7);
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
    const singleW = certification ? rightW - 8 : Math.min(72, rightW - 24);
    const sx = rightX + (rightW - singleW) / 2;
    drawDigitalSignatureBlock(sx, singleW);
  }

  // =========================================================================
  // FOOTER (Pag. 1 di 1)
  // =========================================================================
  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.24);
  doc.line(MARGIN_X, PAGE_H - 10.5, PAGE_W - MARGIN_X, PAGE_H - 10.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(...SLATE_500);
  doc.text(
    safeText(
      certification
        ? usedCertMeta
          ? `${data.societa}  |  Cert. ${certification.certificateCode}  |  Firme: ${certification.certifiedByName} & ${usedCertMeta.certifiedByName}`
          : `${data.societa}  |  Certificato ${certification.certificateCode}  |  Firmato digitalmente da ${certification.certifiedByName}`
        : `${data.societa}  |  Riepilogo Sconti Nuovo Km Zero  |  Venditore: ${data.venditore || '-'}`
    ),
    MARGIN_X,
    PAGE_H - 6.2
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...NAVY);
  doc.text(`Data ${formatDateIt(data.dataContratto)}  |  Pag. 1 di 1`, PAGE_W - MARGIN_X, PAGE_H - 6.2, {
    align: 'right',
  });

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
