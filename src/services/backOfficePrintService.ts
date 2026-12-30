import { jsPDF } from 'jspdf';
import type {
  BackOfficeFiServizioItem,
  BackOfficeFiStruttura,
  BackOfficeFiTipoFinanziamento,
  BackOfficeSaleChannel,
  BackOfficeSaleCompany,
  BackOfficeSaleDoc,
  BackOfficeSaleDraft,
  BackOfficeSalePaymentMethod,
} from '../types';
import type { BackOfficeAnalyticsSummary } from './backOfficeAnalyticsService';
import {
  BO_CAMPAIGN_MANAGEMENT_LABELS,
  BO_CAMPAIGN_TYPE_LABELS,
  BO_FI_STRUTTURA_LABELS,
  BO_NUOVA_4M_SALE_TYPE_LABELS,
  BO_RIPIANAMENTO_SUMMARY_LABELS,
  BO_SALE_CHANNEL_LABELS,
  BO_SALE_COMPANY_META,
  BO_SALE_PAYMENT_LABELS,
  BO_VEHICLE_AVAILABILITY_LABELS,
  computeFiScadenzaFinanziamento,
  computeFiServiziSummary,
  getAutoImmatricolazioneLabel,
  getCampaignIncassiList,
  isAutoImmatricolazione,
  isContractReversed,
  isCountedAsImmatricolata,
  isEligibleForCampaignsCollection,
  isEligibleForImmatricolatoStats,
  isFiPaymentMethod,
  isManualImmatricolazione,
  isStornoContract,
} from './backOfficeSalesService';

const NAVY: [number, number, number] = [11, 31, 66];
const CRIMSON: [number, number, number] = [176, 0, 20];
const EMERALD: [number, number, number] = [4, 120, 87];
const SLATE_TEXT: [number, number, number] = [15, 23, 42];
const SLATE_MUTED: [number, number, number] = [100, 116, 139];
const SLATE_BORDER: [number, number, number] = [203, 213, 225];
const SLATE_LIGHT: [number, number, number] = [248, 250, 252];
const SLATE_HEAD: [number, number, number] = [241, 245, 249];
const ROSE_BG: [number, number, number] = [254, 242, 242];
const AMBER_BG: [number, number, number] = [254, 243, 199];

function safeText(input: unknown): string {
  if (input === null || input === undefined) return '-';
  const raw = String(input)
    .replace(/\s{2,}/g, ' ')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/·/g, '|')
    .replace(/→/g, '->')
    .replace(/Δ/g, 'Delta ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
    .trim();
  return raw || '-';
}

function sanitizeFilename(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

function fmtEuro(value: number | undefined | null): string {
  const num = Number.isFinite(Number(value)) ? Number(value) : 0;
  const formatted = new Intl.NumberFormat('it-IT', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
  return `EUR ${formatted}`;
}

function fmtDateIT(isoDate: string | undefined | null): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '-';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

function fmtNowIT(): string {
  return new Intl.DateTimeFormat('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
}

function todayStamp(): string {
  return new Date().toISOString().slice(0, 10);
}

function clampText(doc: jsPDF, text: string, maxWidth: number): string {
  const clean = safeText(text);
  if (maxWidth <= 2) return '';
  if (doc.getTextWidth(clean) <= maxWidth) return clean;
  let out = clean;
  while (out.length > 1 && doc.getTextWidth(`${out}...`) > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}...`;
}

function drawExecutiveHeader(
  doc: jsPDF,
  params: {
    eyebrow: string;
    title: string;
    subtitle: string;
    companySocieta: string;
    operatorName: string;
    extraMeta?: string;
  }
): number {
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 10;

  // Top crimson accent bar
  doc.setFillColor(...NAVY);
  doc.rect(margin, 8, pageW - margin * 2, 1.4, 'F');
  doc.setFillColor(...CRIMSON);
  doc.rect(margin, 8, 36, 1.4, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...CRIMSON);
  doc.text(
    safeText(`GRUPPO PALMUCCI | ${params.companySocieta} | ${params.eyebrow}`).toUpperCase(),
    margin,
    14
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(...NAVY);
  doc.text(clampText(doc, params.title, pageW - margin * 2 - 65), margin, 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(clampText(doc, params.subtitle, pageW - margin * 2 - 65), margin, 24.5);

  // Right metadata block
  const rightX = pageW - margin;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(safeText(`Data stampa: ${fmtNowIT()}`), rightX, 14, { align: 'right' });
  doc.text(safeText(`Operatore: ${params.operatorName}`), rightX, 18.5, { align: 'right' });
  if (params.extraMeta) {
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...NAVY);
    doc.text(safeText(params.extraMeta), rightX, 23, { align: 'right' });
  }

  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.45);
  doc.line(margin, 27, pageW - margin, 27);

  return 31;
}

function drawKpiRow(
  doc: jsPDF,
  startY: number,
  cards: Array<{ label: string; value: string; sub?: string; color?: [number, number, number] }>
): number {
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 10;
  const gap = 3;
  const usableW = pageW - margin * 2;
  const cardW = (usableW - gap * (cards.length - 1)) / cards.length;
  const cardH = 14.5;

  cards.forEach((card, idx) => {
    const x = margin + idx * (cardW + gap);
    doc.setFillColor(...SLATE_LIGHT);
    doc.setDrawColor(...SLATE_BORDER);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, startY, cardW, cardH, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(clampText(doc, card.label.toUpperCase(), cardW - 4), x + 2.5, startY + 4.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(...(card.color || NAVY));
    doc.text(clampText(doc, card.value, cardW - 4), x + 2.5, startY + 9.8);

    if (card.sub) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      doc.setTextColor(...SLATE_MUTED);
      doc.text(clampText(doc, card.sub, cardW - 4), x + 2.5, startY + 13.2);
    }
  });

  return startY + cardH + 4;
}

function stampAllFooters(doc: jsPDF, companySocieta: string, sectionLabel: string): void {
  const totalPages = doc.getNumberOfPages();
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;

  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setDrawColor(...SLATE_BORDER);
    doc.setLineWidth(0.25);
    doc.line(margin, pageH - 10, pageW - margin, pageH - 10);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(
      safeText(`${companySocieta} - Suite Operativa Back Office | ${sectionLabel}`),
      margin,
      pageH - 6
    );
    doc.text(`Pagina ${p} di ${totalPages}`, pageW - margin, pageH - 6, { align: 'right' });
  }
}

interface PdfTableColumn {
  header: string;
  width: number;
  align?: 'left' | 'right';
}

interface PdfTableCell {
  text: string;
  sub?: string;
  bold?: boolean;
  color?: [number, number, number];
}

interface PdfTableRow {
  cells: PdfTableCell[];
  bg?: [number, number, number];
  textColor?: [number, number, number];
}

function drawPaginatedTable(
  doc: jsPDF,
  startY: number,
  columns: PdfTableColumn[],
  rows: PdfTableRow[],
  footerRow?: PdfTableCell[]
): number {
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;
  const bottomLimit = pageH - 14;
  const headerH = 7;

  const drawHeader = (yPos: number): number => {
    let x = margin;
    doc.setFillColor(...NAVY);
    doc.setDrawColor(...NAVY);
    doc.setLineWidth(0.2);
    const totalW = columns.reduce((acc, c) => acc + c.width, 0);
    doc.rect(margin, yPos, totalW, headerH, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(255, 255, 255);
    columns.forEach((col) => {
      const tx = col.align === 'right' ? x + col.width - 1.8 : x + 1.8;
      doc.text(clampText(doc, col.header, col.width - 3.2), tx, yPos + 4.7, {
        align: col.align || 'left',
      });
      x += col.width;
    });
    return yPos + headerH;
  };

  let y = drawHeader(startY);

  if (rows.length === 0) {
    const totalW = columns.reduce((acc, c) => acc + c.width, 0);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...SLATE_BORDER);
    doc.rect(margin, y, totalW, 10, 'FD');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_MUTED);
    doc.text('Nessuna riga trovata con i filtri selezionati.', margin + totalW / 2, y + 6.3, {
      align: 'center',
    });
    return y + 10;
  }

  for (let rIdx = 0; rIdx < rows.length; rIdx += 1) {
    const row = rows[rIdx];
    const hasSub = row.cells.some((c) => Boolean(c.sub));
    const rowH = hasSub ? 9.5 : 6.8;

    if (y + rowH > bottomLimit) {
      doc.addPage();
      y = drawHeader(12);
    }

    const totalW = columns.reduce((acc, c) => acc + c.width, 0);
    const fillBg = row.bg || (rIdx % 2 === 1 ? SLATE_LIGHT : ([255, 255, 255] as [number, number, number]));
    doc.setFillColor(...fillBg);
    doc.setDrawColor(...SLATE_BORDER);
    doc.setLineWidth(0.18);
    doc.rect(margin, y, totalW, rowH, 'FD');

    let x = margin;
    columns.forEach((col, cIdx) => {
      const cell = row.cells[cIdx] || { text: '-' };
      if (cIdx > 0) {
        doc.setDrawColor(...SLATE_BORDER);
        doc.line(x, y, x, y + rowH);
      }

      const tx = col.align === 'right' ? x + col.width - 1.8 : x + 1.8;
      doc.setFont('helvetica', cell.bold ? 'bold' : 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...(cell.color || row.textColor || SLATE_TEXT));
      doc.text(clampText(doc, cell.text, col.width - 3.2), tx, y + (hasSub ? 4 : 4.5), {
        align: col.align || 'left',
      });

      if (cell.sub) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.2);
        doc.setTextColor(...(row.bg ? CRIMSON : SLATE_MUTED));
        doc.text(clampText(doc, cell.sub, col.width - 3.2), tx, y + 7.8, {
          align: col.align || 'left',
        });
      }

      x += col.width;
    });

    y += rowH;
  }

  if (footerRow) {
    const footH = 7.5;
    if (y + footH > bottomLimit) {
      doc.addPage();
      y = drawHeader(12);
    }
    const totalW = columns.reduce((acc, c) => acc + c.width, 0);
    doc.setFillColor(...SLATE_HEAD);
    doc.setDrawColor(...NAVY);
    doc.setLineWidth(0.3);
    doc.rect(margin, y, totalW, footH, 'FD');

    let x = margin;
    columns.forEach((col, cIdx) => {
      const cell = footerRow[cIdx];
      if (cell && cell.text) {
        const tx = col.align === 'right' ? x + col.width - 1.8 : x + 1.8;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.3);
        doc.setTextColor(...(cell.color || NAVY));
        doc.text(clampText(doc, cell.text, col.width - 3.2), tx, y + 5, {
          align: col.align || 'left',
        });
      }
      x += col.width;
    });
    y += footH;
  }

  return y;
}

// ============================================================================
// 1. Stampa PDF Registro Venduto (1° Contratti — a) Venduto)
// ============================================================================

export function printBackOfficeVendutoRegistry(
  company: BackOfficeSaleCompany,
  sales: BackOfficeSaleDoc[],
  filterSummary: string,
  operatorName: string
): void {
  const meta = BO_SALE_COMPANY_META[company];
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  let netCount = 0;
  let storniCount = 0;
  let fatturatoTot = 0;
  let deltaTot = 0;
  let serviziTot = 0;
  let campagnePrevTot = 0;

  for (const s of sales) {
    const storno = isStornoContract(s);
    const sign = storno ? -1 : 1;
    const isLegacyCancelledWithoutStorno =
      !storno && s.statoPratica === 'ANNULLATA' && !s.stornoSaleId && !s.stornoNumeroContratto;
    if (isLegacyCancelledWithoutStorno) continue;
    if (storno) storniCount += 1;
    netCount += sign;
    fatturatoTot += s.fatturato ?? s.prezzoVendita ?? 0;
    deltaTot += s.delta ?? 0;
    serviziTot += s.totaleServiziAccessori ?? 0;
    campagnePrevTot += s.totaleCampagneAtteso ?? 0;
  }

  let y = drawExecutiveHeader(doc, {
    eyebrow: '1 Gestione Contratti Back Office - a) Venduto',
    title: `Registro Contratti Venduto - ${meta.shortLabel}`,
    subtitle: filterSummary,
    companySocieta: meta.societa,
    operatorName,
    extraMeta: `Righe: ${sales.length} | Netti: ${netCount}`,
  });

  y = drawKpiRow(doc, y, [
    {
      label: 'Contratti Netti',
      value: String(netCount),
      sub: storniCount > 0 ? `${storniCount} storni negativi` : 'Nessuno storno',
    },
    { label: 'Fatturato Netto', value: fmtEuro(fatturatoTot) },
    {
      label: 'Delta Netto',
      value: fmtEuro(deltaTot),
      color: deltaTot < 0 ? CRIMSON : EMERALD,
    },
    { label: 'Servizi Accessori', value: fmtEuro(serviziTot) },
    { label: 'Campagne Previste', value: fmtEuro(campagnePrevTot) },
  ]);

  // Landscape A4 usable width = 297 - 20 = 277 mm
  const columns: PdfTableColumn[] = [
    { header: 'N. Contratto / Tipo', width: 38 },
    { header: 'Cliente', width: 42 },
    { header: 'Venditore', width: 29 },
    { header: 'Veicolo / MVS / Telaio', width: 49 },
    { header: 'Pagamento / OCF', width: 28 },
    { header: 'Servizi Acc.', width: 23, align: 'right' },
    { header: 'Fatturato', width: 25, align: 'right' },
    { header: 'Delta', width: 20, align: 'right' },
    { header: 'Camp. Prev.', width: 23, align: 'right' },
  ];

  const rows: PdfTableRow[] = sales.map((s) => {
    const storno = isStornoContract(s);
    const reversed = isContractReversed(s);
    const movTag =
      s.tipoMovimento === 'STORNO_ANNULLAMENTO'
        ? 'STORNO ANNULLAMENTO'
        : s.tipoMovimento === 'STORNO_VARIAZIONE'
          ? 'STORNO VARIAZIONE'
          : s.tipoMovimento === 'VARIAZIONE'
            ? `VAR. DA ${s.contrattoOrigineNumero || ''}`
            : reversed
              ? s.nuovoContrattoNumero
                ? `VARIATO -> ${s.nuovoContrattoNumero}`
                : 'ANNULLATO'
              : `${fmtDateIT(s.dataContratto)} | ${BO_SALE_CHANNEL_LABELS[s.canaleVendita]}${s.canaleVendita === 'NUOVO' && s.disponibilitaVeicolo && s.disponibilitaVeicolo in BO_VEHICLE_AVAILABILITY_LABELS ? ` | ${BO_VEHICLE_AVAILABILITY_LABELS[s.disponibilitaVeicolo]}` : ''}${s.company === 'NUOVA 4M SRL' && s.tipoVendita && s.tipoVendita in BO_NUOVA_4M_SALE_TYPE_LABELS ? ` | ${BO_NUOVA_4M_SALE_TYPE_LABELS[s.tipoVendita]}` : s.company === 'PALMUCCI SPA' && s.canaleVendita === 'USATO' && s.usatoInCaricoA ? ` | ${s.usatoInCaricoA}` : ''}`;
    const fatt = s.fatturato ?? s.prezzoVendita ?? 0;
    const delta = s.delta ?? 0;
    const srvTot = s.totaleServiziAccessori ?? 0;
    const isPalmucciSrlUsed =
      !storno && !reversed && s.company === 'PALMUCCI SPA' && s.canaleVendita === 'USATO' && s.usatoInCaricoA === 'PALMUCCI SRL';

    return {
      bg: storno ? ROSE_BG : isPalmucciSrlUsed ? AMBER_BG : undefined,
      textColor: storno ? CRIMSON : reversed ? SLATE_MUTED : SLATE_TEXT,
      cells: [
        { text: s.numeroContratto, sub: movTag, bold: true, color: storno ? CRIMSON : NAVY },
        {
          text: s.clienteNome,
          sub: [
            s.codiceCliente ? `Cod ${s.codiceCliente}` : '',
            s.comuneResidenza
              ? `${s.comuneResidenza}${s.provinciaResidenza ? ` (${s.provinciaResidenza})` : ''}`
              : '',
          ]
            .filter(Boolean)
            .join(' | '),
          bold: true,
        },
        {
          text: s.venditoreNome,
          sub: s.hasMediazione ? `Med: ${s.salonistaNome || 'Si'}` : '',
        },
        {
          text: `${s.marca} ${s.modello}${s.allestimento ? ` ${s.allestimento}` : ''}`,
          sub: [s.codiceMvs ? `MVS ${s.codiceMvs}` : '', s.telaio ? `VIN ${s.telaio}` : '']
            .filter(Boolean)
            .join(' | '),
        },
        {
          text: BO_SALE_PAYMENT_LABELS[s.modalitaPagamento],
          sub:
            s.numeroOcf || s.dataOcf
              ? `OCF: ${[s.numeroOcf ? `N. ${s.numeroOcf}` : '', s.dataOcf ? fmtDateIT(s.dataOcf) : ''].filter(Boolean).join(' - ')}`
              : '',
        },
        {
          text: fmtEuro(srvTot),
          sub: (s.serviziAccessori?.length || 0) > 0 ? `${s.serviziAccessori?.length} voci` : '',
          color: srvTot < 0 ? CRIMSON : undefined,
        },
        {
          text: fmtEuro(fatt),
          bold: true,
          color: storno || fatt < 0 ? CRIMSON : NAVY,
        },
        {
          text: fmtEuro(delta),
          color: delta < 0 ? CRIMSON : delta > 0 ? EMERALD : SLATE_MUTED,
        },
        {
          text:
            (s.canaleVendita === 'USATO' || s.canaleVendita === 'KM0') &&
            s.campagneCount === 0 &&
            !storno
              ? '-'
              : fmtEuro(s.totaleCampagneAtteso),
          sub: s.campagneCount > 0 ? `${s.campagneCount} camp.` : '',
          color: storno || s.totaleCampagneAtteso < 0 ? CRIMSON : undefined,
        },
      ],
    };
  });

  drawPaginatedTable(doc, y, columns, rows, [
    { text: `TOTALE NETTO (${netCount} contratti)` },
    { text: '' },
    { text: '' },
    { text: '' },
    { text: '' },
    { text: fmtEuro(serviziTot) },
    { text: fmtEuro(fatturatoTot) },
    { text: fmtEuro(deltaTot), color: deltaTot < 0 ? CRIMSON : EMERALD },
    { text: fmtEuro(campagnePrevTot) },
  ]);

  stampAllFooters(doc, meta.societa, '1 Gestione Contratti Back Office - a) Venduto');
  doc.save(`Registro_Venduto_${sanitizeFilename(meta.shortLabel)}_${todayStamp()}.pdf`);
}

// ============================================================================
// 2. Stampa PDF Scheda Singolo Contratto (A4 Portrait)
// ============================================================================

export function printBackOfficeSingleContract(
  sale: BackOfficeSaleDoc | BackOfficeSaleDraft,
  operatorName: string,
  sectionLabel = 'Scheda Contratto Back Office'
): void {
  const meta = BO_SALE_COMPANY_META[sale.company];
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;
  const contentW = pageW - margin * 2;
  const bottomLimit = pageH - 16;

  const docLike = sale as Partial<BackOfficeSaleDoc>;
  const storno = docLike.tipoMovimento
    ? isStornoContract({ tipoMovimento: docLike.tipoMovimento })
    : false;
  const reversed = isContractReversed({
    stornoSaleId: docLike.stornoSaleId,
    stornoNumeroContratto: docLike.stornoNumeroContratto,
    statoPratica: sale.statoPratica,
    tipoMovimento: docLike.tipoMovimento,
  });

  let y = drawExecutiveHeader(doc, {
    eyebrow: sectionLabel,
    title: `Contratto N. ${sale.numeroContratto || 'Bozza'} - ${sale.clienteNome || 'Cliente'}`,
    subtitle: `${BO_SALE_CHANNEL_LABELS[sale.canaleVendita]} | ${sale.marca || ''} ${sale.modello || ''} ${sale.allestimento || ''}`,
    companySocieta: meta.societa,
    operatorName,
    extraMeta: `Data contratto: ${fmtDateIT(sale.dataContratto)}`,
  });

  const ensureSpace = (neededH: number) => {
    if (y + neededH > bottomLimit) {
      doc.addPage();
      y = 14;
    }
  };

  const movBanner =
    docLike.tipoMovimento === 'STORNO_ANNULLAMENTO'
      ? `CONTRATTO IN NEGATIVO - STORNO ANNULLAMENTO DEL CONTRATTO ${docLike.contrattoOrigineNumero || ''}`
      : docLike.tipoMovimento === 'STORNO_VARIAZIONE'
        ? `CONTRATTO IN NEGATIVO - STORNO VARIAZIONE DEL CONTRATTO ${docLike.contrattoOrigineNumero || ''}${docLike.nuovoContrattoNumero ? ` (NUOVO: ${docLike.nuovoContrattoNumero})` : ''}`
        : docLike.tipoMovimento === 'VARIAZIONE'
          ? `CONTRATTO EMESSO IN VARIAZIONE DAL CONTRATTO ${docLike.contrattoOrigineNumero || ''}`
          : docLike.tipoMovimento === 'IMMATRICOLAZIONE_MANUALE'
            ? 'IMMATRICOLATO MANUALE (FUORI REGISTRO VENDUTO — CONTEGGIATO IN IMMATRICOLATO E CAMPAGNE)'
            : reversed
              ? docLike.nuovoContrattoNumero
                ? `CONTRATTO VARIATO E STORNATO (${docLike.stornoNumeroContratto || ''}) -> SOSTITUITO DA ${docLike.nuovoContrattoNumero}`
                : `CONTRATTO ANNULLATO CON STORNO ${docLike.stornoNumeroContratto || ''}`
              : '';

  if (movBanner) {
    const h = docLike.motivoStorno ? 11.5 : 8;
    ensureSpace(h + 2);
    doc.setFillColor(...(storno ? ROSE_BG : SLATE_HEAD));
    doc.setDrawColor(...(storno ? CRIMSON : NAVY));
    doc.setLineWidth(0.4);
    doc.roundedRect(margin, y, contentW, h, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...(storno ? CRIMSON : NAVY));
    doc.text(clampText(doc, movBanner, contentW - 6), margin + 3, y + 5);
    if (docLike.motivoStorno) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.text(clampText(doc, `Motivo: ${docLike.motivoStorno}`, contentW - 6), margin + 3, y + 9.2);
    }
    y += h + 3.5;
  }

  const drawKeyValueSection = (
    title: string,
    fields: Array<{ label: string; value: string; accent?: [number, number, number] }>
  ) => {
    const rowsCount = Math.ceil(fields.length / 2);
    const totalH = 6.5 + rowsCount * 7.2;
    ensureSpace(totalH + 3);

    // Section Header
    doc.setFillColor(...SLATE_HEAD);
    doc.setDrawColor(...SLATE_BORDER);
    doc.setLineWidth(0.25);
    doc.rect(margin, y, contentW, 6.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...NAVY);
    doc.text(safeText(title).toUpperCase(), margin + 2.5, y + 4.4);
    y += 6.5;

    const colW = contentW / 2;
    for (let i = 0; i < fields.length; i += 2) {
      const left = fields[i];
      const right = fields[i + 1];
      const rowH = 7.2;
      const isAlt = Math.floor(i / 2) % 2 === 1;
      doc.setFillColor(...(isAlt ? SLATE_LIGHT : ([255, 255, 255] as [number, number, number])));
      doc.setDrawColor(...SLATE_BORDER);
      doc.setLineWidth(0.18);
      doc.rect(margin, y, colW, rowH, 'FD');
      doc.rect(margin + colW, y, colW, rowH, 'FD');

      const drawCell = (item: { label: string; value: string; accent?: [number, number, number] }, cx: number) => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.2);
        doc.setTextColor(...SLATE_MUTED);
        doc.text(safeText(item.label).toUpperCase(), cx + 2.2, y + 2.7);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.8);
        doc.setTextColor(...(item.accent || SLATE_TEXT));
        doc.text(clampText(doc, item.value, colW - 4.4), cx + 2.2, y + 6);
      };

      drawCell(left, margin);
      if (right) drawCell(right, margin + colW);
      y += rowH;
    }

    y += 3.5;
  };

  // 01. Anagrafica Cliente & Venditore
  drawKeyValueSection('01. Anagrafica Cliente, Venditore e Mediazione', [
    { label: 'N. Contratto', value: sale.numeroContratto || '-', accent: NAVY },
    { label: 'Data Contratto', value: fmtDateIT(sale.dataContratto) },
    { label: 'Codice Cliente Infinity', value: sale.codiceCliente || '-' },
    { label: 'Cliente', value: sale.clienteNome || '-' },
    ...(sale.clienteCodiceFiscale || sale.clientePartitaIva
      ? [
          {
            label: 'Cod. Fiscale / P.IVA',
            value: [sale.clienteCodiceFiscale, sale.clientePartitaIva].filter(Boolean).join(' | '),
          },
        ]
      : []),
    {
      label: 'Comune / Provincia Residenza',
      value: sale.comuneResidenza
        ? `${sale.comuneResidenza}${sale.provinciaResidenza ? ` (${sale.provinciaResidenza})` : ''}`
        : '-',
    },
    { label: 'Telefono / Email', value: [sale.clienteTelefono, sale.clienteEmail].filter(Boolean).join(' | ') || '-' },
    { label: 'Venditore', value: sale.venditoreNome || '-' },
    {
      label: 'Mediazione / Salonista',
      value: sale.hasMediazione ? sale.salonistaNome || 'Si' : 'Nessuna mediazione',
    },
  ]);

  // 02. Veicolo & Immatricolazione
  drawKeyValueSection('02. Dati Veicolo, OCF e Immatricolazione', [
    {
      label: 'Tipologia / Canale',
      value: `${BO_SALE_CHANNEL_LABELS[sale.canaleVendita]}${sale.company === 'PALMUCCI SPA' && sale.tipoUsato ? ` (${sale.tipoUsato})` : ''}`,
    },
    ...(sale.company === 'NUOVA 4M SRL' && sale.tipoVendita && sale.tipoVendita in BO_NUOVA_4M_SALE_TYPE_LABELS
      ? [{ label: 'Tipo Vendita', value: BO_NUOVA_4M_SALE_TYPE_LABELS[sale.tipoVendita], accent: NAVY }]
      : []),
    { label: 'Brand / Codice MVS', value: `${sale.marca || '-'}${sale.codiceMvs ? ` | MVS ${sale.codiceMvs}` : ''}` },
    {
      label: sale.company === 'NUOVA 4M SRL' ? 'Modello' : 'Modello / Codice Modello',
      value: `${sale.modello || '-'}${sale.company !== 'NUOVA 4M SRL' && sale.codiceModello ? ` [${sale.codiceModello}]` : ''}`,
    },
    {
      label: sale.company === 'NUOVA 4M SRL' ? 'Allestimento' : 'Allestimento / Cod. Allestimento',
      value: `${sale.allestimento || '-'}${sale.company !== 'NUOVA 4M SRL' && sale.codiceAllestimento ? ` [${sale.codiceAllestimento}]` : ''}`,
    },
    ...(sale.company === 'PALMUCCI SPA' && sale.canaleVendita === 'USATO' && sale.usatoInCaricoA
      ? [{ label: 'Usato in carico a', value: sale.usatoInCaricoA, accent: NAVY }]
      : []),
    ...(sale.canaleVendita === 'NUOVO'
      ? [
          {
            label: 'Disponibilita Veicolo',
            value:
              sale.disponibilitaVeicolo &&
              sale.disponibilitaVeicolo in BO_VEHICLE_AVAILABILITY_LABELS
                ? BO_VEHICLE_AVAILABILITY_LABELS[sale.disponibilitaVeicolo]
                : '-',
          },
        ]
      : []),
    { label: 'Telaio (VIN)', value: sale.telaio || '-' },
    { label: 'Targa', value: sale.targa || '-', accent: NAVY },
    { label: 'CCF / Data CCF', value: `${sale.numeroCcf || '-'} | ${fmtDateIT(sale.dataCcf)}` },
    { label: 'Data Immatricolazione', value: fmtDateIT(sale.dataImmatricolazione) },
    ...(sale.dataOcf || sale.numeroOcf || sale.importoFatturaAcquisto
      ? [
          {
            label: 'Data / N. OCF',
            value:
              [
                sale.dataOcf ? fmtDateIT(sale.dataOcf) : '',
                sale.numeroOcf ? `N. ${sale.numeroOcf}` : '',
              ]
                .filter(Boolean)
                .join(' | ') || '-',
          },
          ...(sale.importoFatturaAcquisto
            ? [
                {
                  label: 'Fattura Acquisto',
                  value: fmtEuro(sale.importoFatturaAcquisto),
                },
              ]
            : []),
        ]
      : []),
  ]);

  // 02-bis. Servizi Accessori
  const accessoryItems = Array.isArray(sale.serviziAccessori) ? sale.serviziAccessori : [];
  if (accessoryItems.length > 0) {
    ensureSpace(24);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...NAVY);
    doc.text('SERVIZI ACCESSORI ABBINATI', margin, y + 3);
    y += 4.5;

    const totImp = accessoryItems.reduce((a, s) => a + (Number(s.importo) || 0), 0);
    const totMarg = accessoryItems.reduce((a, s) => a + (Number(s.margineImporto) || 0), 0);

    y = drawPaginatedTable(
      doc,
      y,
      [
        { header: 'Servizio', width: 46 },
        { header: 'Descrizione', width: 58 },
        { header: 'Modalita', width: 22 },
        { header: 'Importo', width: 24, align: 'right' },
        { header: 'Marg. %', width: 16, align: 'right' },
        { header: 'Marg. EUR', width: 24, align: 'right' },
      ],
      accessoryItems.map((srv) => ({
        cells: [
          { text: srv.nome, bold: true },
          { text: srv.descrizione || '-' },
          { text: srv.modalita },
          { text: fmtEuro(srv.importo) },
          { text: `${srv.marginePercentuale}%` },
          { text: fmtEuro(srv.margineImporto), color: EMERALD },
        ],
      })),
      [
        { text: `TOTALE (${accessoryItems.length} servizi)` },
        { text: '' },
        { text: '' },
        { text: fmtEuro(totImp) },
        { text: '' },
        { text: fmtEuro(totMarg), color: EMERALD },
      ]
    );
    y += 4;
  }

  // 03. Economia, Pagamento & Permuta
  const econFields: Array<{ label: string; value: string; accent?: [number, number, number] }> = [
    { label: 'Modalita Pagamento', value: BO_SALE_PAYMENT_LABELS[sale.modalitaPagamento] },
    {
      label: 'Fatturato',
      value: fmtEuro(sale.fatturato ?? sale.prezzoVendita),
      accent: storno || (sale.fatturato ?? 0) < 0 ? CRIMSON : NAVY,
    },
    {
      label: 'Delta',
      value: fmtEuro(sale.delta),
      accent: (sale.delta ?? 0) < 0 ? CRIMSON : EMERALD,
    },
    {
      label: 'Vettura in Permuta',
      value: sale.hasPermuta
        ? `${sale.permutaMarca} ${sale.permutaModello} (${sale.permutaTarga || 'n.d.'})`
        : 'Nessuna permuta',
    },
  ];
  if (sale.hasPermuta) {
    econFields.push(
      { label: 'Data Imm. Permuta', value: fmtDateIT(sale.permutaDataImmatricolazione) },
      { label: 'Destinazione Permuta', value: sale.permutaDestinazione || '-' },
      { label: 'Valore Permuta', value: fmtEuro(sale.valorePermuta) },
      {
        label: 'Intestatario Permuta',
        value: sale.permutaIntestatarioDiverso
          ? `${sale.permutaIntestatarioNome} (${sale.permutaGradoParentela || 'Diverso'})`
          : 'Stesso intestatario',
      }
    );
  }
  drawKeyValueSection('03. Dati Economici, Pagamento e Permuta', econFields);

  // 04. Campagne Casa Madre, Premi & Incassi
  const campaigns = Array.isArray(sale.campagne) ? sale.campagne : [];
  ensureSpace(22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...NAVY);
  doc.text('04. CAMPAGNE CASA MADRE, PREMI E INCASSI', margin, y + 3);
  y += 4.5;

  let totPrev = 0;
  let totInc = 0;
  const cmpRows: PdfTableRow[] = campaigns.map((c) => {
    const tranches = getCampaignIncassiList(c);
    const inc =
      tranches.length > 0
        ? tranches.reduce((acc, t) => acc + (Number(t.importo) || 0), 0)
        : Number(c.importoIncassato) || 0;
    const prev = Number(c.importoAtteso) || 0;
    const res = storno ? 0 : Math.max(0, Math.round((prev - inc) * 100) / 100);
    totPrev += prev;
    totInc += inc;

    const detail =
      tranches.length > 0
        ? tranches
            .map(
              (t, idx) =>
                `#${idx + 1} ${fmtDateIT(t.dataIncasso)} ${fmtEuro(t.importo)}${t.documentoFiscale ? ` Doc:${t.documentoFiscale}` : ''}`
            )
            .join(' | ')
        : c.riferimentoNotaCredito
          ? `${fmtDateIT(c.dataIncasso)} Doc:${c.riferimentoNotaCredito}`
          : 'Nessun incasso';

    const gestioneLabel =
      BO_CAMPAIGN_MANAGEMENT_LABELS[
        c.modalitaGestione === 'AUTOMATICA' ? 'AUTOMATICA' : 'A_RICHIESTA'
      ];
    const pctSub =
      c.modalitaCalcolo === 'PERCENTUALE' && (c.percentualeSuFattura || 0) > 0
        ? `${c.percentualeSuFattura}% su fatt.`
        : '';

    return {
      cells: [
        {
          text: BO_CAMPAIGN_TYPE_LABELS[c.tipologia] || c.tipologia,
          sub: [c.codiceCampagna || '', gestioneLabel].filter(Boolean).join(' · '),
          bold: true,
        },
        { text: c.descrizione || '-', sub: detail },
        { text: fmtEuro(prev), sub: pctSub },
        { text: fmtEuro(inc), color: EMERALD },
        { text: fmtEuro(res), color: res > 0 ? CRIMSON : EMERALD, bold: true },
      ],
    };
  });
  const totRes = storno ? 0 : Math.max(0, Math.round((totPrev - totInc) * 100) / 100);

  y = drawPaginatedTable(
    doc,
    y,
    [
      { header: 'Tipo / Codice', width: 38 },
      { header: 'Descrizione e Dettaglio Incassi / Doc. Fiscali', width: 80 },
      { header: 'Previsto', width: 24, align: 'right' },
      { header: 'Incassato', width: 24, align: 'right' },
      { header: 'Residuo', width: 24, align: 'right' },
    ],
    cmpRows,
    campaigns.length > 0
      ? [
          { text: 'TOTALI CAMPAGNE' },
          { text: '' },
          { text: fmtEuro(totPrev) },
          { text: fmtEuro(totInc), color: EMERALD },
          { text: fmtEuro(totRes), color: totRes > 0 ? CRIMSON : EMERALD },
        ]
      : undefined
  );
  y += 4;

  // 05. F&I Manager (if applicable)
  const showFi =
    isFiPaymentMethod(sale.modalitaPagamento) ||
    Boolean(sale.fiFinanziaria) ||
    Number(sale.fiImportoFinanziato || 0) !== 0 ||
    Number(sale.fiRemunerativita || 0) !== 0;

  if (showFi) {
    drawKeyValueSection('05. Gestione Finanziamento - F.&I. Manager', [
      { label: 'Finanziaria / Istituto', value: sale.fiFinanziaria || sale.finanziaria || '-' },
      { label: 'Importo Finanziato', value: fmtEuro(sale.fiImportoFinanziato) },
      { label: 'Durata (Mesi)', value: sale.fiDurataMesi ? `${sale.fiDurataMesi} mesi` : '-' },
      { label: 'Remunerativita F&I', value: fmtEuro(sale.fiRemunerativita), accent: EMERALD },
      { label: 'Servizi F&I Abbinati', value: sale.fiServizi || '-' },
      { label: 'Note F&I', value: sale.fiNote || '-' },
    ]);
  }

  // Note Back Office
  if (sale.noteBackOffice) {
    const lines = doc.splitTextToSize(safeText(sale.noteBackOffice), contentW - 6) as string[];
    const boxH = 8 + lines.length * 4;
    ensureSpace(boxH + 4);
    doc.setFillColor(...SLATE_LIGHT);
    doc.setDrawColor(...SLATE_BORDER);
    doc.rect(margin, y, contentW, boxH, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...NAVY);
    doc.text('NOTE BACK OFFICE', margin + 2.5, y + 4.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE_TEXT);
    doc.text(lines, margin + 2.5, y + 8.5);
    y += boxH + 4;
  }

  // Signatures
  ensureSpace(18);
  y += 6;
  doc.setDrawColor(...SLATE_MUTED);
  doc.setLineWidth(0.3);
  doc.line(margin + 5, y + 6, margin + 80, y + 6);
  doc.line(pageW - margin - 80, y + 6, pageW - margin - 5, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_MUTED);
  doc.text('Firma Operatore Back Office', margin + 42.5, y + 10, { align: 'center' });
  doc.text('Visto Direzione / Responsabile', pageW - margin - 42.5, y + 10, { align: 'center' });

  stampAllFooters(doc, meta.societa, `${sectionLabel} | N. ${sale.numeroContratto || 'Bozza'}`);
  doc.save(
    `Scheda_Contratto_${sanitizeFilename(sale.numeroContratto || 'Bozza')}_${sanitizeFilename(meta.shortLabel)}.pdf`
  );
}

// ============================================================================
// 3. Stampa PDF Registro Immatricolato (1° Contratti — b) Immatricolato)
// ============================================================================

export function printBackOfficeImmatricolatoRegistry(
  company: BackOfficeSaleCompany,
  sales: BackOfficeSaleDoc[],
  filterSummary: string,
  operatorName: string
): void {
  const meta = BO_SALE_COMPANY_META[company];
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const eligibleSales = sales.filter((s) => isEligibleForImmatricolatoStats(s));

  let immatricolate = 0;
  let km0Demo = 0;
  let inAttesa = 0;
  let conCcf = 0;
  for (const s of eligibleSales) {
    if (isCountedAsImmatricolata(s)) {
      immatricolate += 1;
    } else {
      inAttesa += 1;
    }
    if (isAutoImmatricolazione(s)) km0Demo += 1;
    if (s.numeroCcf?.trim() || s.dataCcf?.trim()) conCcf += 1;
  }

  let y = drawExecutiveHeader(doc, {
    eyebrow: '1 Gestione Contratti Back Office - b) Immatricolato',
    title: `Registro Immatricolato (CCF, Targa e Telaio) - ${meta.shortLabel}`,
    subtitle: filterSummary,
    companySocieta: meta.societa,
    operatorName,
    extraMeta: `Pratiche: ${eligibleSales.length}`,
  });

  y = drawKpiRow(doc, y, [
    { label: 'Veicoli Immatricolati / Targati', value: String(immatricolate) },
    { label: 'KM0 / Demo Aziendali', value: String(km0Demo), color: CRIMSON },
    { label: 'Contratti da Immatricolare', value: String(inAttesa), color: [180, 83, 9] },
    { label: 'Pratiche con CCF Registrato', value: String(conCcf), color: EMERALD },
  ]);

  // 277mm landscape
  drawPaginatedTable(
    doc,
    y,
    [
      { header: 'N. Pratica', width: 32 },
      { header: 'Intestatario / Venditore', width: 46 },
      { header: 'Veicolo', width: 49 },
      { header: 'Tipo', width: 22 },
      { header: 'CCF', width: 26 },
      { header: 'Data CCF', width: 23 },
      { header: 'Targa', width: 24 },
      { header: 'Telaio (VIN)', width: 34 },
      { header: 'Data Imm.', width: 21 },
    ],
    eligibleSales.map((s) => ({
      cells: [
        { text: s.numeroContratto, sub: fmtDateIT(s.dataContratto), bold: true, color: NAVY },
        { text: s.clienteNome, sub: s.venditoreNome, bold: true },
        { text: `${s.marca} ${s.modello}`, sub: s.allestimento || '' },
        {
          text: isAutoImmatricolazione(s)
            ? getAutoImmatricolazioneLabel(s)
            : isManualImmatricolazione(s)
              ? 'Imm. Manuale'
              : BO_SALE_CHANNEL_LABELS[s.canaleVendita],
          color: isAutoImmatricolazione(s)
            ? CRIMSON
            : isManualImmatricolazione(s)
              ? NAVY
              : SLATE_TEXT,
          bold: isAutoImmatricolazione(s) || isManualImmatricolazione(s),
        },
        { text: s.numeroCcf || '-', bold: true, color: NAVY },
        { text: fmtDateIT(s.dataCcf) },
        { text: s.targa || 'Da targare', bold: true },
        { text: s.telaio || '-' },
        { text: fmtDateIT(s.dataImmatricolazione) },
      ],
    }))
  );

  stampAllFooters(doc, meta.societa, '1 Gestione Contratti Back Office - b) Immatricolato');
  doc.save(`Registro_Immatricolato_${sanitizeFilename(meta.shortLabel)}_${todayStamp()}.pdf`);
}

// ============================================================================
// 4. Stampa PDF Registro Incasso Campagne e Premi (1° Contratti — c) Campagne)
// ============================================================================

export function printBackOfficeCampaignsRegistry(
  company: BackOfficeSaleCompany,
  sales: BackOfficeSaleDoc[],
  filterSummary: string,
  operatorName: string
): void {
  const meta = BO_SALE_COMPANY_META[company];
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const eligibleSales = sales.filter((s) => isEligibleForCampaignsCollection(s));

  let prevTot = 0;
  let incTot = 0;
  let resTot = 0;
  let aperti = 0;
  let saldati = 0;

  for (const s of eligibleSales) {
    prevTot += s.totaleCampagneAtteso || 0;
    incTot += s.totaleCampagneIncassato || 0;
    resTot += s.totaleRipianamentoResiduo || 0;
    if ((s.totaleRipianamentoResiduo || 0) > 0) aperti += 1;
    else if (s.campagne.length > 0) saldati += 1;
  }

  let y = drawExecutiveHeader(doc, {
    eyebrow: '1 Gestione Contratti Back Office - c) Incasso Campagne e Premi',
    title: `Riepilogo Incasso Campagne, Premi e Ratei/Risconti - ${meta.shortLabel}`,
    subtitle: filterSummary,
    companySocieta: meta.societa,
    operatorName,
    extraMeta: `Contratti: ${eligibleSales.length}`,
  });

  y = drawKpiRow(doc, y, [
    { label: 'Campagne e Premi Previsti', value: fmtEuro(prevTot) },
    { label: 'Totale Incassato', value: fmtEuro(incTot), color: EMERALD },
    {
      label: 'Da Incassare (Ratei/Risconti)',
      value: fmtEuro(resTot),
      color: resTot > 0 ? CRIMSON : EMERALD,
    },
    { label: 'Contratti Aperti / Saldati', value: `${aperti} / ${saldati}` },
  ]);

  drawPaginatedTable(
    doc,
    y,
    [
      { header: 'N. Contratto', width: 32 },
      { header: 'Cliente / Veicolo', width: 52 },
      { header: 'Campagne / Premi e Tranche', width: 78 },
      { header: 'Previsto', width: 28, align: 'right' },
      { header: 'Incassato', width: 28, align: 'right' },
      { header: 'Da Incassare', width: 29, align: 'right' },
      { header: 'Stato', width: 30 },
    ],
    eligibleSales.map((s) => {
      const cmpSummary =
        s.campagne.length === 0
          ? 'Nessuna voce'
          : s.campagne
              .map((c) => {
                const tr = getCampaignIncassiList(c);
                const label = c.codiceCampagna || c.descrizione || BO_CAMPAIGN_TYPE_LABELS[c.tipologia];
                const modeShort = c.modalitaGestione === 'AUTOMATICA' ? 'Auto' : 'Rich.';
                const pctTag =
                  c.modalitaCalcolo === 'PERCENTUALE' && (c.percentualeSuFattura || 0) > 0
                    ? ` ${c.percentualeSuFattura}%`
                    : '';
                return `${label} [${modeShort}${pctTag}]${tr.length > 0 ? ` (${tr.length} inc.)` : ''}`;
              })
              .join(' | ');
      const docs = s.campagne
        .flatMap((c) => getCampaignIncassiList(c).map((t) => t.documentoFiscale))
        .filter(Boolean)
        .join(', ');

      return {
        cells: [
          { text: s.numeroContratto, sub: fmtDateIT(s.dataContratto), bold: true, color: NAVY },
          {
            text: s.clienteNome,
            sub: `${s.marca} ${s.modello}${s.targa ? ` | ${s.targa}` : ''}`,
            bold: true,
          },
          { text: cmpSummary, sub: docs ? `Doc: ${docs}` : '' },
          { text: fmtEuro(s.totaleCampagneAtteso) },
          { text: fmtEuro(s.totaleCampagneIncassato), color: EMERALD, bold: true },
          {
            text: fmtEuro(s.totaleRipianamentoResiduo),
            color: (s.totaleRipianamentoResiduo || 0) > 0 ? CRIMSON : EMERALD,
            bold: true,
          },
          { text: BO_RIPIANAMENTO_SUMMARY_LABELS[s.statoRipianamento] },
        ],
      };
    }),
    [
      { text: `TOTALI (${sales.length} contratti)` },
      { text: '' },
      { text: '' },
      { text: fmtEuro(prevTot) },
      { text: fmtEuro(incTot), color: EMERALD },
      { text: fmtEuro(resTot), color: resTot > 0 ? CRIMSON : EMERALD },
      { text: '' },
    ]
  );

  stampAllFooters(doc, meta.societa, '1 Gestione Contratti Back Office - c) Incasso Campagne e Premi');
  doc.save(`Incasso_Campagne_Premi_${sanitizeFilename(meta.shortLabel)}_${todayStamp()}.pdf`);
}

// ============================================================================
// 5. Stampa PDF Report Finanziamenti F&I (2° F.&I. Manager — Venduto & Fatturato)
// ============================================================================

export function printBackOfficeFiRegistry(
  company: BackOfficeSaleCompany,
  mode: 'venduto' | 'fatturato',
  sales: BackOfficeSaleDoc[],
  penetrationPct: number,
  filterSummary: string,
  operatorName: string
): void {
  const meta = BO_SALE_COMPANY_META[company];
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  let volFin = 0;
  let remTot = 0;
  let compilate = 0;
  for (const s of sales) {
    volFin += s.fiImportoFinanziato || 0;
    remTot += s.fiRemunerativita || 0;
    if (s.fiFinanziaria || (s.fiImportoFinanziato ?? 0) > 0 || (s.fiRemunerativita ?? 0) !== 0 || s.fiServizi) {
      compilate += 1;
    }
  }

  const modeLabel = mode === 'venduto' ? 'a) Venduto' : 'b) Fatturato';

  let y = drawExecutiveHeader(doc, {
    eyebrow: `2 Gestione Finanziamenti F.&I. Manager - ${modeLabel}`,
    title: `Report Finanziamenti ${mode === 'venduto' ? 'Venduto' : 'Fatturato'} - ${meta.shortLabel}`,
    subtitle: filterSummary,
    companySocieta: meta.societa,
    operatorName,
    extraMeta: `Pratiche: ${sales.length}`,
  });

  y = drawKpiRow(doc, y, [
    { label: 'Pratiche F&I', value: String(sales.length), sub: `${compilate} compilate F&I` },
    { label: 'Penetrazione Finanziaria', value: `${penetrationPct}%` },
    { label: 'Volume Finanziato', value: fmtEuro(volFin) },
    {
      label: 'Remunerativita F&I',
      value: fmtEuro(remTot),
      color: remTot < 0 ? CRIMSON : EMERALD,
    },
  ]);

  drawPaginatedTable(
    doc,
    y,
    [
      { header: 'N. Contratto', width: 32 },
      { header: 'Cliente / Venditore', width: 42 },
      { header: 'Veicolo / Targa', width: 44 },
      { header: 'Tipo / Finanziaria', width: 40 },
      { header: 'Finanziato', width: 28, align: 'right' },
      { header: 'Mesi', width: 15, align: 'right' },
      { header: 'Servizi F&I', width: 48 },
      { header: 'Remunerativita', width: 28, align: 'right' },
    ],
    sales.map((s) => ({
      cells: [
        { text: s.numeroContratto, sub: fmtDateIT(s.dataContratto), bold: true, color: NAVY },
        { text: s.clienteNome, sub: s.venditoreNome, bold: true },
        {
          text: `${s.marca} ${s.modello}`,
          sub: `${BO_SALE_CHANNEL_LABELS[s.canaleVendita]}${s.targa ? ` | ${s.targa}` : ' | Da targare'}`,
        },
        {
          text: BO_SALE_PAYMENT_LABELS[s.modalitaPagamento],
          sub: s.fiFinanziaria || s.finanziaria || 'Da definire',
          bold: true,
        },
        { text: fmtEuro(s.fiImportoFinanziato || 0), bold: true },
        { text: s.fiDurataMesi ? `${s.fiDurataMesi} m` : '-' },
        { text: s.fiServizi || '-' },
        {
          text: fmtEuro(s.fiRemunerativita || 0),
          bold: true,
          color: (s.fiRemunerativita || 0) < 0 ? CRIMSON : (s.fiRemunerativita || 0) > 0 ? EMERALD : SLATE_MUTED,
        },
      ],
    })),
    [
      { text: `TOTALI F&I (${sales.length})` },
      { text: '' },
      { text: '' },
      { text: '' },
      { text: fmtEuro(volFin) },
      { text: '' },
      { text: '' },
      { text: fmtEuro(remTot), color: remTot < 0 ? CRIMSON : EMERALD },
    ]
  );

  stampAllFooters(doc, meta.societa, `2 Gestione Finanziamenti F.&I. Manager - ${modeLabel}`);
  doc.save(`Finanziamenti_FI_${mode}_${sanitizeFilename(meta.shortLabel)}_${todayStamp()}.pdf`);
}

// ============================================================================
// 6. Stampa PDF Riepilogo BDC (3° Gestione BDC — A4 Portrait)
// ============================================================================

export function printBackOfficeBdcSummary(
  company: BackOfficeSaleCompany,
  currentMonth: string,
  summary: {
    monthContracts: number;
    withPhone: number;
    withEmail: number;
    withMediazione: number;
    bySeller: Array<{ name: string; nuovo: number; km0: number; usato: number; total: number }>;
  },
  operatorName: string
): void {
  const meta = BO_SALE_COMPANY_META[company];
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const totals = summary.bySeller.reduce(
    (acc, r) => ({
      nuovo: acc.nuovo + r.nuovo,
      km0: acc.km0 + r.km0,
      usato: acc.usato + r.usato,
      total: acc.total + r.total,
    }),
    { nuovo: 0, km0: 0, usato: 0, total: 0 }
  );

  let y = drawExecutiveHeader(doc, {
    eyebrow: '3 Gestione BDC',
    title: `Riepilogo Operativo BDC - ${meta.shortLabel}`,
    subtitle: `Mese corrente di riferimento: ${currentMonth}`,
    companySocieta: meta.societa,
    operatorName,
  });

  y = drawKpiRow(doc, y, [
    { label: `Contratti ${currentMonth}`, value: String(summary.monthContracts) },
    { label: 'Con Telefono', value: String(summary.withPhone) },
    { label: 'Con Email', value: String(summary.withEmail) },
    { label: 'Con Mediazione', value: String(summary.withMediazione) },
  ]);

  // Portrait A4 usable width = 210 - 20 = 190 mm
  drawPaginatedTable(
    doc,
    y,
    [
      { header: 'Venditore', width: 90 },
      { header: 'Nuovo', width: 25, align: 'right' },
      { header: 'Km Zero', width: 25, align: 'right' },
      { header: 'Usato', width: 25, align: 'right' },
      { header: 'Totale', width: 25, align: 'right' },
    ],
    summary.bySeller.map((r) => ({
      cells: [
        { text: r.name, bold: true },
        { text: String(r.nuovo) },
        { text: String(r.km0) },
        { text: String(r.usato) },
        { text: String(r.total), bold: true, color: NAVY },
      ],
    })),
    [
      { text: 'TOTALE GENERALE' },
      { text: String(totals.nuovo) },
      { text: String(totals.km0) },
      { text: String(totals.usato) },
      { text: String(totals.total) },
    ]
  );

  stampAllFooters(doc, meta.societa, `3 Gestione BDC - ${currentMonth}`);
  doc.save(`Riepilogo_BDC_${sanitizeFilename(meta.shortLabel)}_${sanitizeFilename(currentMonth)}.pdf`);
}

// ============================================================================
// 7. Stampa PDF Report Direzionale & Statistiche (1° Contratti — d) Report)
// ============================================================================

export function printBackOfficeExecutiveReport(
  company: BackOfficeSaleCompany,
  analytics: BackOfficeAnalyticsSummary,
  filterSummary: string,
  operatorName: string
): void {
  const meta = BO_SALE_COMPANY_META[company];
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 10;

  let y = drawExecutiveHeader(doc, {
    eyebrow: '1 Gestione Contratti Back Office - d) Report & Statistiche',
    title: `Report Direzionale Venduto, Immatricolato & Margini - ${meta.shortLabel}`,
    subtitle: filterSummary,
    companySocieta: meta.societa,
    operatorName,
    extraMeta: `Venduto Netto: ${analytics.vendutoNetto} | Immatricolato: ${analytics.immatricolatoTotale}`,
  });

  // 1. Primary Executive KPI Row
  y = drawKpiRow(doc, y, [
    {
      label: 'Venduto Netto (Nuovo / KM0 / Usato)',
      value: `${analytics.vendutoNetto} (${analytics.nuovoNetto} / ${analytics.km0VenduteNetto} / ${analytics.usatoNetto})`,
      color: NAVY,
    },
    {
      label: 'Immatricolato (Nuovo + KM0/Demo Az.)',
      value: `${analytics.immatricolatoTotale} (${analytics.immatricolatoNuovoClienti} + ${analytics.immatricolatoKm0Aziendali + analytics.immatricolatoDemoAziendali})`,
      color: CRIMSON,
    },
    {
      label: 'Fatturato Netto / Delta Netto',
      value: `${fmtEuro(analytics.fatturatoNetto)}`,
      color: NAVY,
    },
    {
      label: 'Delta Netto / Servizi Margine',
      value: `${fmtEuro(analytics.deltaNetto)} | ${fmtEuro(analytics.serviziMargine)}`,
      color: analytics.deltaNetto < 0 ? CRIMSON : EMERALD,
    },
  ]);

  // 2. Secondary Executive KPI Row (Usato, Portafoglio, F&I, Campagne)
  const isNuova4m = company === 'NUOVA 4M SRL';
  y = drawKpiRow(doc, y, [
    isNuova4m
      ? {
          label: 'Venduto Usato (escluso da imm.)',
          value: `${analytics.usatoNetto} vetture`,
          color: NAVY,
        }
      : {
          label: 'Usato per Carico (SPA / Palmucci SRL)',
          value: `SPA: ${analytics.usatoPalmucciSpaNetto} | SRL: ${analytics.usatoPalmucciSrlNetto}`,
          color: NAVY,
        },
    {
      label: 'Nuovo da Immatricolare / Con CCF',
      value: `${analytics.nuovoDaImmatricolare} | CCF: ${analytics.praticheConCcf}`,
      color: [180, 83, 9],
    },
    {
      label: 'Penetrazione F&I / Servizi Acc.',
      value: `${analytics.penetrazioneFiPct.toFixed(1)}% | ${analytics.penetrazioneServiziPct.toFixed(1)}%`,
      color: NAVY,
    },
    {
      label: 'Campagne Previste / Residuo Ratei',
      value: `${fmtEuro(analytics.campagnePreviste)} | ${fmtEuro(analytics.campagneResiduo)}`,
      color: analytics.campagneResiduo > 0 ? CRIMSON : EMERALD,
    },
  ]);

  const drawSectionHeading = (title: string) => {
    if (y > pageH - 42) {
      doc.addPage();
      y = 14;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...NAVY);
    doc.text(safeText(title), margin, y + 3);
    y += 5.5;
  };

  // 3. Brand Performance Table (277mm landscape)
  drawSectionHeading('RIEPILOGO PER BRAND (VENDUTO NETTO VS IMMATRICOLATO EFFETTIVO)');
  y = drawPaginatedTable(
    doc,
    y,
    [
      { header: 'Brand', width: 34 },
      { header: 'Vend. Nuovo', width: 20, align: 'right' },
      { header: 'Vend. KM0', width: 19, align: 'right' },
      { header: 'Vend. Usato', width: 20, align: 'right' },
      { header: 'Tot. Vend.', width: 20, align: 'right' },
      { header: 'Imm. Nuovo', width: 20, align: 'right' },
      { header: 'Imm. KM0/Demo', width: 24, align: 'right' },
      { header: 'Tot. Imm.', width: 20, align: 'right' },
      { header: 'Da Imm.', width: 17, align: 'right' },
      { header: 'Fatturato Netto', width: 30, align: 'right' },
      { header: 'Delta Netto', width: 27, align: 'right' },
      { header: 'Campagne Prev.', width: 26, align: 'right' },
    ],
    analytics.byBrand.map((b) => ({
      cells: [
        { text: b.marca, bold: true, color: NAVY },
        { text: String(b.vendutoNuovo) },
        { text: String(b.vendutoKm0) },
        { text: String(b.vendutoUsato) },
        { text: String(b.vendutoTotale), bold: true, color: NAVY },
        { text: String(b.immatricolatoNuovo) },
        { text: String(b.immatricolatoKm0Az + b.immatricolatoDemoAz), color: CRIMSON },
        { text: String(b.immatricolatoTotale), bold: true, color: NAVY },
        { text: String(b.daImmatricolare), color: b.daImmatricolare > 0 ? [180, 83, 9] : SLATE_MUTED },
        { text: fmtEuro(b.fatturatoNetto) },
        { text: fmtEuro(b.deltaNetto), color: b.deltaNetto < 0 ? CRIMSON : EMERALD },
        { text: fmtEuro(b.campagnePreviste) },
      ],
    })),
    [
      { text: 'TOTALE' },
      { text: String(analytics.nuovoNetto) },
      { text: String(analytics.km0VenduteNetto) },
      { text: String(analytics.usatoNetto) },
      { text: String(analytics.vendutoNetto) },
      { text: String(analytics.immatricolatoNuovoClienti) },
      { text: String(analytics.immatricolatoKm0Aziendali + analytics.immatricolatoDemoAziendali) },
      { text: String(analytics.immatricolatoTotale) },
      { text: String(analytics.nuovoDaImmatricolare) },
      { text: fmtEuro(analytics.fatturatoNetto) },
      { text: fmtEuro(analytics.deltaNetto), color: analytics.deltaNetto < 0 ? CRIMSON : EMERALD },
      { text: fmtEuro(analytics.campagnePreviste) },
    ]
  );

  // 3-bis. Disponibilita Vettura Nuovo Breakdown (277mm landscape)
  if (analytics.nuovoNetto !== 0 || analytics.newAvailabilityMix.some((a) => a.count !== 0)) {
    const totAvailFatturato = analytics.newAvailabilityMix.reduce((acc, a) => acc + a.fatturato, 0);
    y += 4;
    drawSectionHeading('DETTAGLIO DISPONIBILITA VETTURA — VENDUTO NUOVO');
    y = drawPaginatedTable(
      doc,
      y,
      [
        { header: 'Disponibilita Vettura', width: 127 },
        { header: 'Contratti Netti', width: 45, align: 'right' },
        { header: 'Quota su Nuovo %', width: 45, align: 'right' },
        { header: 'Fatturato Netto', width: 60, align: 'right' },
      ],
      analytics.newAvailabilityMix.map((av) => ({
        cells: [
          { text: av.label, bold: true, color: NAVY },
          { text: String(av.count), bold: true, color: NAVY },
          { text: `${av.sharePct.toFixed(1)}%` },
          { text: fmtEuro(av.fatturato) },
        ],
      })),
      [
        { text: 'TOTALE VENDUTO NUOVO' },
        { text: String(analytics.nuovoNetto) },
        { text: analytics.nuovoNetto > 0 ? '100.0%' : '0.0%' },
        { text: fmtEuro(totAvailFatturato) },
      ]
    );
  }

  // 4. Seller Performance Table (277mm landscape)
  y += 4;
  drawSectionHeading('CLASSIFICA PER VENDITORE (VOLUMI, MARGINI, SERVIZI ACCESSORI & F&I)');
  y = drawPaginatedTable(
    doc,
    y,
    isNuova4m
      ? [
          { header: 'Venditore', width: 54 },
          { header: 'Nuovo', width: 17, align: 'right' },
          { header: 'KM0', width: 17, align: 'right' },
          { header: 'Usato', width: 22, align: 'right' },
          { header: 'Totale', width: 19, align: 'right' },
          { header: 'Fatturato Netto', width: 32, align: 'right' },
          { header: 'Delta Netto', width: 28, align: 'right' },
          { header: 'Media Delta', width: 24, align: 'right' },
          { header: 'Marg. Servizi', width: 26, align: 'right' },
          { header: 'F&I %', width: 18, align: 'right' },
          { header: 'Med.', width: 20, align: 'right' },
        ]
      : [
          { header: 'Venditore', width: 46 },
          { header: 'Nuovo', width: 15, align: 'right' },
          { header: 'KM0', width: 15, align: 'right' },
          { header: 'Usato SPA', width: 18, align: 'right' },
          { header: 'Usato SRL', width: 18, align: 'right' },
          { header: 'Totale', width: 17, align: 'right' },
          { header: 'Fatturato Netto', width: 32, align: 'right' },
          { header: 'Delta Netto', width: 28, align: 'right' },
          { header: 'Media Delta', width: 24, align: 'right' },
          { header: 'Marg. Servizi', width: 26, align: 'right' },
          { header: 'F&I %', width: 18, align: 'right' },
          { header: 'Med.', width: 20, align: 'right' },
        ],
    analytics.bySeller.map((v) => ({
      cells: isNuova4m
        ? [
            { text: v.venditore, bold: true, color: NAVY },
            { text: String(v.nuovo) },
            { text: String(v.km0) },
            { text: String(v.usatoTotale) },
            { text: String(v.totaleVenduto), bold: true, color: NAVY },
            { text: fmtEuro(v.fatturatoNetto) },
            { text: fmtEuro(v.deltaNetto), color: v.deltaNetto < 0 ? CRIMSON : EMERALD },
            { text: fmtEuro(v.mediaDelta) },
            { text: fmtEuro(v.serviziMargine), color: EMERALD },
            { text: `${v.penetrazioneFiPct.toFixed(0)}%` },
            { text: String(v.mediazioni) },
          ]
        : [
            { text: v.venditore, bold: true, color: NAVY },
            { text: String(v.nuovo) },
            { text: String(v.km0) },
            { text: String(v.usatoSpa) },
            { text: String(v.usatoSrl), color: v.usatoSrl > 0 ? [180, 83, 9] : SLATE_MUTED },
            { text: String(v.totaleVenduto), bold: true, color: NAVY },
            { text: fmtEuro(v.fatturatoNetto) },
            { text: fmtEuro(v.deltaNetto), color: v.deltaNetto < 0 ? CRIMSON : EMERALD },
            { text: fmtEuro(v.mediaDelta) },
            { text: fmtEuro(v.serviziMargine), color: EMERALD },
            { text: `${v.penetrazioneFiPct.toFixed(0)}%` },
            { text: String(v.mediazioni) },
          ],
    }))
  );

  // 5. Accessory Services & Campaigns Summary if populated
  if (analytics.byAccessoryService.length > 0) {
    y += 4;
    drawSectionHeading('SERVIZI ACCESSORI VENDUTI & MARGINI NETTI');
    y = drawPaginatedTable(
      doc,
      y,
      [
        { header: 'Servizio Accessorio', width: 92 },
        { header: 'Venduti', width: 28, align: 'right' },
        { header: 'Omaggio', width: 28, align: 'right' },
        { header: 'Penetrazione', width: 35, align: 'right' },
        { header: 'Totale Fatturato', width: 47, align: 'right' },
        { header: 'Margine Netto', width: 47, align: 'right' },
      ],
      analytics.byAccessoryService.map((sv) => ({
        cells: [
          { text: sv.nome, bold: true, color: NAVY },
          { text: String(sv.vendutiCount) },
          { text: String(sv.omaggioCount) },
          { text: `${sv.penetrazionePct.toFixed(1)}%` },
          { text: fmtEuro(sv.totaleImporto) },
          { text: fmtEuro(sv.totaleMargine), bold: true, color: EMERALD },
        ],
      }))
    );
  }

  if (analytics.byCampaignType.length > 0) {
    y += 4;
    drawSectionHeading('CAMPAGNE CASA MADRE, PREMI & RATEI/RISCONTI (NUOVO + KM0/DEMO AZIENDALI)');
    drawPaginatedTable(
      doc,
      y,
      [
        { header: 'Tipologia Campagna', width: 92 },
        { header: 'N. Voci', width: 25, align: 'right' },
        { header: 'Previsto', width: 42, align: 'right' },
        { header: 'Incassato', width: 42, align: 'right' },
        { header: 'Da Incassare (Ratei)', width: 46, align: 'right' },
        { header: '% Incassato', width: 30, align: 'right' },
      ],
      analytics.byCampaignType.map((c) => ({
        cells: [
          { text: c.label, bold: true, color: NAVY },
          { text: String(c.vociCount) },
          { text: fmtEuro(c.previsto) },
          { text: fmtEuro(c.incassato), color: EMERALD, bold: true },
          { text: fmtEuro(c.residuo), color: c.residuo > 0 ? CRIMSON : EMERALD, bold: true },
          { text: `${c.incassatoPct.toFixed(1)}%` },
        ],
      }))
    );
  }

  stampAllFooters(doc, meta.societa, '1 Gestione Contratti Back Office - d) Report & Statistiche');
  doc.save(`Report_Statistiche_${sanitizeFilename(meta.shortLabel)}_${todayStamp()}.pdf`);
}

// ============================================================================
// Scheda Archiviazione Cartacea — Liquidazione Finanziamento F&I (A4 Portrait)
// ============================================================================

export interface BackOfficeFiLiquidazioneArchivioPdfInput {
  company: BackOfficeSaleCompany;
  protocollo: string;
  numeroContratto: string;
  dataContratto: string;
  canaleVendita: BackOfficeSaleChannel;
  clienteNome: string;
  codiceCliente?: string;
  comuneResidenza?: string;
  provinciaResidenza?: string;
  clienteTelefono?: string;
  venditoreNome: string;
  sede?: string;
  marca: string;
  modello: string;
  allestimento?: string;
  targa?: string;
  telaio?: string;
  dataImmatricolazione?: string;
  modalitaPagamento: BackOfficeSalePaymentMethod;
  fiFinanziaria: string;
  fiTipoFinanziamento?: BackOfficeFiTipoFinanziamento;
  fiStruttura?: BackOfficeFiStruttura;
  fiProdotto?: string;
  fiTariffa?: string;
  fiTasso?: number;
  fiDurataMesi?: number;
  fiDurataPrimoPeriodo?: number;
  fiDurataSecondoPeriodo?: number;
  fiValoreVgf?: number;
  fiValoreMaxirata?: number;
  fiValoreRiscatto?: number;
  fiImportoVendutoPrevisto?: number;
  fiCapitaleFinanziato?: number;
  fiAssicurazione?: string;
  fiServizi?: string;
  fiServiziDettaglio?: BackOfficeFiServizioItem[];
  fiNumeroContrattoFinanziamento: string;
  fiDataLiquidazione: string;
  fiImportoLiquidato: number;
  fiLiquidazioneNote?: string;
  isManuale?: boolean;
  operatorName: string;
}

export function buildFiLiquidazioneArchivioPdfInputFromSale(
  sale: BackOfficeSaleDoc,
  operatorName: string
): BackOfficeFiLiquidazioneArchivioPdfInput {
  return {
    company: sale.company,
    protocollo: sale.fiProtocolloLiquidazione || '-',
    numeroContratto: sale.numeroContratto,
    dataContratto: sale.dataContratto,
    canaleVendita: sale.canaleVendita,
    clienteNome: sale.clienteNome,
    codiceCliente: sale.codiceCliente,
    comuneResidenza: sale.comuneResidenza,
    provinciaResidenza: sale.provinciaResidenza,
    clienteTelefono: sale.clienteTelefono,
    venditoreNome: sale.venditoreNome,
    sede: sale.sede,
    marca: sale.marca,
    modello: sale.modello,
    allestimento: sale.allestimento,
    targa: sale.targa,
    telaio: sale.telaio,
    dataImmatricolazione: sale.dataImmatricolazione,
    modalitaPagamento: sale.modalitaPagamento,
    fiFinanziaria: sale.fiFinanziaria || sale.finanziaria || '',
    fiTipoFinanziamento: sale.fiTipoFinanziamento,
    fiStruttura: sale.fiStruttura,
    fiProdotto: sale.fiProdotto,
    fiTariffa: sale.fiTariffa,
    fiTasso: sale.fiTasso,
    fiDurataMesi: sale.fiDurataMesi,
    fiDurataPrimoPeriodo: sale.fiDurataPrimoPeriodo,
    fiDurataSecondoPeriodo: sale.fiDurataSecondoPeriodo,
    fiValoreVgf: sale.fiValoreVgf,
    fiValoreMaxirata: sale.fiValoreMaxirata,
    fiValoreRiscatto: sale.fiValoreRiscatto,
    fiImportoVendutoPrevisto:
      sale.fiImportoDaLiquidare || sale.fiCapitaleFinanziato || sale.fiImportoFinanziato || 0,
    fiCapitaleFinanziato: sale.fiCapitaleFinanziato,
    fiAssicurazione: sale.fiAssicurazione,
    fiServizi: sale.fiServizi,
    fiServiziDettaglio: sale.fiServiziDettaglio,
    fiNumeroContrattoFinanziamento: sale.fiNumeroContrattoFinanziamento || '',
    fiDataLiquidazione: sale.fiDataLiquidazione || '',
    fiImportoLiquidato: sale.fiImportoLiquidato ?? 0,
    fiLiquidazioneNote: sale.fiLiquidazioneNote,
    isManuale: sale.tipoMovimento === 'LIQUIDAZIONE_MANUALE_FI',
    operatorName: sale.fiLiquidazioneByName || operatorName,
  };
}

/**
 * Genera e scarica una scheda A4 verticale stampabile dedicata all'archiviazione cartacea
 * della pratica di liquidazione F&I, con il Protocollo di Liquidazione in massima evidenza.
 */
export function printBackOfficeFiLiquidazioneArchivioPdf(
  data: BackOfficeFiLiquidazioneArchivioPdfInput
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const meta = BO_SALE_COMPANY_META[data.company];
  const pageW = doc.internal.pageSize.getWidth(); // 210mm
  const pageH = doc.internal.pageSize.getHeight(); // 297mm
  const margin = 14;
  const contentW = pageW - margin * 2; // 182mm

  // Top brand rule
  doc.setFillColor(...NAVY);
  doc.rect(margin, 10, contentW, 1.6, 'F');
  doc.setFillColor(...CRIMSON);
  doc.rect(margin, 10, 40, 1.6, 'F');

  // Top Header: Company + Document Title + Quick Corner Protocol Tag (for physical binder flipping)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...CRIMSON);
  doc.text(
    safeText(`GRUPPO PALMUCCI | ${meta.societa} | UFFICIO F&I MANAGER`).toUpperCase(),
    margin,
    17
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...NAVY);
  doc.text('SCHEDA ARCHIVIO LIQUIDAZIONE FINANZIAMENTO', margin, 24);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(
    safeText(
      `Documento di riepilogo essenziale per archiviazione cartacea pratica${data.isManuale ? ' (Inserimento Manuale)' : ''}`
    ),
    margin,
    29
  );

  // Corner reference (top-right, immediately visible when leafing through paper binders)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...SLATE_MUTED);
  doc.text('RIF. PROTOCOLLO ARCHIVIO', pageW - margin, 16.5, { align: 'right' });

  doc.setFont('courier', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...NAVY);
  doc.text(safeText(data.protocollo), pageW - margin, 22.5, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(safeText(`Emessa il ${fmtNowIT()}`), pageW - margin, 27.5, { align: 'right' });

  doc.setDrawColor(...NAVY);
  doc.setLineWidth(0.45);
  doc.line(margin, 32, pageW - margin, 32);

  // ============================================================================
  // HERO FOCAL ANCHOR: PROTOCOLLO IN MASSIMA EVIDENZA (printer-friendly high contrast)
  // ============================================================================
  let y = 37;
  const heroH = 31;

  doc.setFillColor(...SLATE_LIGHT);
  doc.setDrawColor(...NAVY);
  doc.setLineWidth(1.1);
  doc.roundedRect(margin, y, contentW, heroH, 2.5, 2.5, 'FD');

  // Subtle top stripe inside hero box
  doc.setFillColor(...NAVY);
  doc.rect(margin, y, contentW, 6.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  doc.text('PROTOCOLLO UFFICIALE DI REGISTRAZIONE / LIQUIDAZIONE', margin + 4, y + 4.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(167, 243, 208); // soft emerald on navy
  doc.text('STATO: LIQUIDAZIONE REGISTRATA', pageW - margin - 4, y + 4.5, { align: 'right' });

  // Huge bold protocol number — unmistakably legible even from a distance / on B&W prints
  doc.setFont('courier', 'bold');
  doc.setFontSize(28);
  doc.setTextColor(...NAVY);
  doc.text(safeText(data.protocollo), margin + 5, y + 20.5);

  // Key metadata stacked cleanly on right side of hero box
  const heroRightX = pageW - margin - 5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_MUTED);
  doc.text('FINANZIARIA', heroRightX, y + 12, { align: 'right' });
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...NAVY);
  doc.text(clampText(doc, data.fiFinanziaria || 'Non indicata', 70), heroRightX, y + 17, {
    align: 'right',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE_TEXT);
  doc.text(
    safeText(`Data Liquidazione: ${fmtDateIT(data.fiDataLiquidazione)}`),
    heroRightX,
    y + 23.5,
    { align: 'right' }
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...EMERALD);
  doc.text(
    safeText(`N. Contratto Finanziamento: ${data.fiNumeroContrattoFinanziamento || '-'}`),
    margin + 5,
    y + 27.5
  );

  y += heroH + 8;

  // Helper for clean section title & key-value grid
  const drawSectionTitle = (num: string, title: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...NAVY);
    doc.text(safeText(`${num}. ${title}`).toUpperCase(), margin, y);
    doc.setDrawColor(...SLATE_BORDER);
    doc.setLineWidth(0.35);
    doc.line(margin, y + 2, pageW - margin, y + 2);
    y += 7;
  };

  const drawFieldGrid = (
    rows: Array<
      Array<{
        label: string;
        value: string;
        span?: number;
        bold?: boolean;
        large?: boolean;
        color?: [number, number, number];
        mono?: boolean;
      }>
    >
  ) => {
    const colCount = 4;
    const colGap = 4;
    const singleColW = (contentW - colGap * (colCount - 1)) / colCount;

    for (const row of rows) {
      let colCursor = 0;
      const rowH = row.some((c) => c.large) ? 14 : 11.5;

      for (const cell of row) {
        const span = Math.min(colCount - colCursor, cell.span || 1);
        const x = margin + colCursor * (singleColW + colGap);
        const w = singleColW * span + colGap * (span - 1);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.8);
        doc.setTextColor(...SLATE_MUTED);
        doc.text(clampText(doc, cell.label.toUpperCase(), w), x, y);

        doc.setFont(cell.mono ? 'courier' : 'helvetica', cell.bold || cell.large ? 'bold' : 'normal');
        doc.setFontSize(cell.large ? 11.5 : 9.5);
        doc.setTextColor(...(cell.color || SLATE_TEXT));
        doc.text(clampText(doc, cell.value, w), x, y + (cell.large ? 5.6 : 4.8));

        colCursor += span;
      }

      y += rowH;
    }
  };

  // ============================================================================
  // 01. CLIENTE & CONTRATTO DI VENDITA VETTURA
  // ============================================================================
  drawSectionTitle('01', 'Cliente e Contratto di Vendita Vettura');

  const residenzaStr = [
    data.comuneResidenza || '',
    data.provinciaResidenza ? `(${data.provinciaResidenza})` : '',
  ]
    .filter(Boolean)
    .join(' ');

  drawFieldGrid([
    [
      {
        label: 'Cognome e Nome / Ragione Sociale',
        value: data.clienteNome,
        span: 2,
        bold: true,
        large: true,
        color: NAVY,
      },
      {
        label: 'N. Contratto Vendita Vettura',
        value: data.numeroContratto,
        span: 1,
        bold: true,
        large: true,
        color: NAVY,
        mono: true,
      },
      {
        label: 'Data Contratto',
        value: fmtDateIT(data.dataContratto),
        span: 1,
        bold: true,
        mono: true,
      },
    ],
    [
      {
        label: 'Vettura (Marca / Modello / Allestimento)',
        value: [data.marca, data.modello, data.allestimento].filter(Boolean).join(' '),
        span: 2,
        bold: true,
      },
      {
        label: 'Targa',
        value: data.targa || 'In attesa targa',
        span: 1,
        bold: true,
        color: NAVY,
        mono: true,
      },
      {
        label: 'Canale / Data Imm.',
        value: `${BO_SALE_CHANNEL_LABELS[data.canaleVendita]} | ${fmtDateIT(data.dataImmatricolazione)}`,
        span: 1,
      },
    ],
    [
      {
        label: 'Telaio (VIN)',
        value: data.telaio || '-',
        span: 2,
        mono: true,
        bold: Boolean(data.telaio),
      },
      {
        label: 'Venditore / Sede',
        value: [data.venditoreNome, data.sede].filter(Boolean).join(' - '),
        span: 1,
      },
      {
        label: 'Residenza / Tel.',
        value: [residenzaStr, data.clienteTelefono].filter(Boolean).join(' | ') || '-',
        span: 1,
      },
    ],
  ]);

  y += 3;

  // ============================================================================
  // 02. DATI ESSENZIALI FINANZIAMENTO & LIQUIDAZIONE
  // ============================================================================
  drawSectionTitle('02', 'Dati Essenziali del Finanziamento e Liquidazione');

  const expectedVenduto = Number(data.fiImportoVendutoPrevisto) || 0;
  const liquidato = Number(data.fiImportoLiquidato) || 0;
  const diff = Math.round((liquidato - expectedVenduto) * 100) / 100;
  const checkText =
    expectedVenduto > 0
      ? Math.abs(diff) < 0.01
        ? 'CHECK OK (coincidente con Venduto)'
        : `SCOSTAMENTO ${diff > 0 ? '+' : ''}${fmtEuro(diff)} vs Venduto`
      : 'Importo Venduto non indicato';
  const checkColor: [number, number, number] =
    expectedVenduto > 0
      ? Math.abs(diff) < 0.01
        ? EMERALD
        : CRIMSON
      : SLATE_MUTED;

  const strutturaLabel = data.fiStruttura
    ? BO_FI_STRUTTURA_LABELS[data.fiStruttura]
    : BO_SALE_PAYMENT_LABELS[data.modalitaPagamento];
  const tipoLabel =
    data.fiTipoFinanziamento === 'CAMPAGNA'
      ? 'Campagna'
      : data.fiTipoFinanziamento === 'STANDARD'
        ? 'Standard'
        : '-';

  // Highlighted financial strip for Importo Liquidato & Check
  const finBoxH = 19;
  doc.setFillColor(...SLATE_HEAD);
  doc.setDrawColor(...SLATE_BORDER);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, contentW, finBoxH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...SLATE_MUTED);
  doc.text('IMPORTO LIQUIDATO', margin + 4, y + 5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(...EMERALD);
  doc.text(fmtEuro(liquidato), margin + 4, y + 12.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...SLATE_MUTED);
  doc.text('IMPORTO PREVISTO IN VENDUTO', margin + 62, y + 5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...NAVY);
  doc.text(expectedVenduto > 0 ? fmtEuro(expectedVenduto) : '-', margin + 62, y + 12);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...SLATE_MUTED);
  doc.text('VERIFICA IMPORTO', margin + 120, y + 5);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...checkColor);
  doc.text(clampText(doc, checkText, 58), margin + 120, y + 11.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...SLATE_MUTED);
  doc.text(
    safeText(
      `Data Liquidazione: ${fmtDateIT(data.fiDataLiquidazione)}  |  N. Contratto Finanziaria: ${data.fiNumeroContrattoFinanziamento || '-'}`
    ),
    margin + 4,
    y + 17
  );

  y += finBoxH + 6;

  drawFieldGrid([
    [
      {
        label: 'Finanziaria',
        value: data.fiFinanziaria || '-',
        span: 1,
        bold: true,
        color: NAVY,
      },
      {
        label: 'Tipo Finanziamento',
        value: tipoLabel,
        span: 1,
        bold: true,
      },
      {
        label: 'Struttura / Prodotto',
        value: [strutturaLabel, data.fiProdotto].filter(Boolean).join(' - '),
        span: 2,
        bold: true,
      },
    ],
    [
      {
        label: 'Tariffa',
        value: data.fiTariffa || '-',
        span: 1,
        mono: true,
      },
      {
        label: 'Tasso TAN (%)',
        value: data.fiTasso && data.fiTasso > 0 ? `${data.fiTasso.toFixed(2)}%` : '-',
        span: 1,
        mono: true,
      },
      {
        label: 'Durata (Mesi)',
        value: data.fiDurataMesi && data.fiDurataMesi > 0 ? `${data.fiDurataMesi} mesi` : '-',
        span: 1,
        mono: true,
      },
      {
        label: 'Capitale Finanziato',
        value:
          data.fiCapitaleFinanziato && data.fiCapitaleFinanziato > 0
            ? fmtEuro(data.fiCapitaleFinanziato)
            : '-',
        span: 1,
        mono: true,
      },
    ],
  ]);

  // Scadenza Finanziamento & Valori Finali (VGF / Maxirata / Riscatto / 2° Periodo)
  const scadenzaInfo = computeFiScadenzaFinanziamento({
    fiDataLiquidazione: data.fiDataLiquidazione,
    fiStruttura: data.fiStruttura,
    modalitaPagamento: data.modalitaPagamento,
    fiDurataMesi: data.fiDurataMesi,
    fiDurataPrimoPeriodo: data.fiDurataPrimoPeriodo,
    fiDurataSecondoPeriodo: data.fiDurataSecondoPeriodo,
    fiValoreVgf: data.fiValoreVgf,
    fiValoreMaxirata: data.fiValoreMaxirata,
    fiValoreRiscatto: data.fiValoreRiscatto,
  });

  if (scadenzaInfo.hasDataLiquidazione) {
    const scadBoxH = 15.5;
    doc.setFillColor(...AMBER_BG);
    doc.setDrawColor(...NAVY);
    doc.setLineWidth(0.35);
    doc.roundedRect(margin, y, contentW, scadBoxH, 1.8, 1.8, 'FD');

    // Col 1: 1a Rata / 1o Canone (+30gg)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(safeText(scadenzaInfo.primaRataLabel).toUpperCase(), margin + 3.5, y + 4.8);
    doc.setFont('courier', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...NAVY);
    doc.text(fmtDateIT(scadenzaInfo.dataPrimaRata), margin + 3.5, y + 10.6);

    // Col 2: Scadenza 1o Periodo / Finanziamento
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.setTextColor(...SLATE_MUTED);
    doc.text(safeText(scadenzaInfo.scadenzaLabel).toUpperCase(), margin + 45, y + 4.8);
    doc.setFont('courier', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...CRIMSON);
    doc.text(
      scadenzaInfo.dataScadenza
        ? `${fmtDateIT(scadenzaInfo.dataScadenza)} (${scadenzaInfo.durataPrimoPeriodoMesi}m)`
        : 'Durata n.d.',
      margin + 45,
      y + 10.8
    );

    // Col 3: Scadenza 2o Periodo (se Doppio Periodo) oppure Struttura
    if (scadenzaInfo.struttura === 'DOPPIO_PERIODO') {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.4);
      doc.setTextColor(...SLATE_MUTED);
      doc.text('SCADENZA 2° PERIODO', margin + 98, y + 4.8);
      doc.setFont('courier', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(...NAVY);
      doc.text(
        scadenzaInfo.dataScadenzaSecondoPeriodo
          ? `${fmtDateIT(scadenzaInfo.dataScadenzaSecondoPeriodo)} (+${scadenzaInfo.durataSecondoPeriodoMesi}m)`
          : 'Da definire',
        margin + 98,
        y + 10.8
      );
    }

    // Right highlight: VGF / Maxirata / Riscatto
    if (scadenzaInfo.highlights.length > 0) {
      const hlText = scadenzaInfo.highlights
        .map((h) => `${h.shortLabel}: ${fmtEuro(h.amount)}`)
        .join(' | ');
      const hlTitle = scadenzaInfo.highlights.map((h) => h.shortLabel).join(' / ').toUpperCase();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.4);
      doc.setTextColor(...CRIMSON);
      doc.text(safeText(`EVIDENZA ${hlTitle}`), pageW - margin - 3.5, y + 4.8, { align: 'right' });
      doc.setFont('courier', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...NAVY);
      doc.text(clampText(doc, hlText, 58), pageW - margin - 3.5, y + 10.8, { align: 'right' });
    }

    y += scadBoxH + 4;
  } else {
    y += 2;
  }

  // ============================================================================
  // 03. SERVIZI ASSICURATIVI E ACCESSORI SU FINANZIAMENTO
  // ============================================================================
  drawSectionTitle(
    '03',
    `Servizi Caricati sul Finanziamento${data.fiAssicurazione ? ` (${data.fiAssicurazione})` : ''}`
  );

  const serviziSummary = computeFiServiziSummary({
    fiAssicurazione: data.fiAssicurazione || '',
    fiServiziDettaglio: Array.isArray(data.fiServiziDettaglio) ? data.fiServiziDettaglio : [],
    fiFinanziaria: data.fiFinanziaria || '',
    fiImportoDaLiquidare: expectedVenduto || liquidato,
  });
  const activeServizi = serviziSummary.items.filter((row) => row.item.attivo);

  if (activeServizi.length > 0) {
    // Compact single-page services table (cap to keep everything on 1 crisp A4 sheet)
    const maxRows = 10;
    const shown = activeServizi.slice(0, maxRows);
    const cols = [
      { header: 'Servizio', w: 72, align: 'left' as const },
      { header: 'Tipo / Opzione', w: 46, align: 'left' as const },
      { header: 'Durata', w: 26, align: 'right' as const },
      { header: 'Importo', w: 38, align: 'right' as const },
    ];

    // Header row
    doc.setFillColor(...NAVY);
    doc.rect(margin, y, contentW, 6.5, 'F');
    let cx = margin;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);
    for (const c of cols) {
      doc.text(
        c.header,
        c.align === 'right' ? cx + c.w - 2.5 : cx + 2.5,
        y + 4.4,
        { align: c.align }
      );
      cx += c.w;
    }
    y += 6.5;

    shown.forEach((row, idx) => {
      const rh = 6.2;
      if (idx % 2 === 1) {
        doc.setFillColor(...SLATE_LIGHT);
        doc.rect(margin, y, contentW, rh, 'F');
      }
      doc.setDrawColor(...SLATE_BORDER);
      doc.setLineWidth(0.2);
      doc.line(margin, y + rh, pageW - margin, y + rh);

      let rx = margin;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...SLATE_TEXT);
      doc.text(clampText(doc, row.item.nome, cols[0].w - 4), rx + 2.5, y + 4.2);
      rx += cols[0].w;

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...SLATE_MUTED);
      doc.text(clampText(doc, row.item.tipo || '-', cols[1].w - 4), rx + 2.5, y + 4.2);
      rx += cols[1].w;

      doc.setTextColor(...SLATE_TEXT);
      doc.text(
        row.item.durataMesi > 0 ? `${row.item.durataMesi} mesi` : '-',
        rx + cols[2].w - 2.5,
        y + 4.2,
        { align: 'right' }
      );
      rx += cols[2].w;

      doc.setFont('helvetica', 'bold');
      doc.text(
        row.isDurationOnly ? 'Solo durata' : fmtEuro(row.item.importo),
        rx + cols[3].w - 2.5,
        y + 4.2,
        { align: 'right' }
      );

      y += rh;
    });

    if (activeServizi.length > maxRows) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.5);
      doc.setTextColor(...SLATE_MUTED);
      doc.text(
        `+ altri ${activeServizi.length - maxRows} servizi registrati a sistema.`,
        margin,
        y + 4.5
      );
      y += 6;
    }

    // Total services strip
    doc.setFillColor(...SLATE_HEAD);
    doc.rect(margin, y, contentW, 6.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...NAVY);
    doc.text(
      `Totale servizi caricati (${activeServizi.length})`,
      margin + 2.5,
      y + 4.4
    );
    doc.text(fmtEuro(serviziSummary.totaleImportoServizi), pageW - margin - 2.5, y + 4.4, {
      align: 'right',
    });
    y += 10;
  } else if (data.fiServizi?.trim()) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE_TEXT);
    const lines = doc.splitTextToSize(safeText(data.fiServizi), contentW - 4);
    doc.text(lines.slice(0, 4), margin + 2, y + 1);
    y += Math.min(lines.length, 4) * 4.5 + 4;
  } else {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE_MUTED);
    doc.text('Nessun servizio assicurativo o accessorio caricato su questo finanziamento.', margin, y + 1);
    y += 8;
  }

  // Optional liquidation notes
  if (data.fiLiquidazioneNote?.trim() && y < pageH - 52) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...NAVY);
    doc.text('NOTE LIQUIDAZIONE:', margin, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...SLATE_TEXT);
    const noteLines = doc.splitTextToSize(safeText(data.fiLiquidazioneNote), contentW);
    doc.text(noteLines.slice(0, 3), margin, y + 4.2);
  }

  // ============================================================================
  // BOTTOM PAPER ARCHIVE SIGN-OFF BOX (pinned cleanly above footer)
  // ============================================================================
  const signBoxY = pageH - 42;
  doc.setFillColor(...SLATE_LIGHT);
  doc.setDrawColor(...SLATE_BORDER);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, signBoxY, contentW, 24, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...NAVY);
  doc.text('ARCHIVIAZIONE CARTACEA PRATICA F&I', margin + 4, signBoxY + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...SLATE_TEXT);
  doc.text(
    safeText(`Convalidata da: ${data.operatorName || 'F&I Manager'}`),
    margin + 4,
    signBoxY + 11.5
  );
  doc.text(
    safeText(`Protocollo: ${data.protocollo}  |  Contratto: ${data.numeroContratto}`),
    margin + 4,
    signBoxY + 17
  );

  // Signature line on the right
  const sigStartX = pageW - margin - 66;
  const sigEndX = pageW - margin - 5;
  doc.setDrawColor(...SLATE_MUTED);
  doc.setLineWidth(0.3);
  doc.line(sigStartX, signBoxY + 16, sigEndX, signBoxY + 16);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...SLATE_MUTED);
  doc.text('Timbro / Firma Archiviazione Ufficio F&I', (sigStartX + sigEndX) / 2, signBoxY + 20, {
    align: 'center',
  });

  // Footer
  stampAllFooters(doc, meta.societa, '2 Gestione Finanziamenti F&I Manager - Scheda Archivio Liquidazione');

  const protoFile = sanitizeFilename(data.protocollo || 'PROTOCOLLO');
  const clientFile = sanitizeFilename(data.clienteNome || 'CLIENTE');
  doc.save(`Scheda_Liquidazione_${protoFile}_${clientFile}.pdf`);
}


