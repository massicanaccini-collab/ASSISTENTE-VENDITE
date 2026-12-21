import { jsPDF } from 'jspdf';
import { DEFAULT_RIEPILOGO_SCONTI_CATALOG } from '../constants/riepilogoScontiCatalog';
import {
  computeRiepilogoUsatoTotals,
  computeUsatoPolicyMargin,
  createDefaultUsatoDetails,
  getEffectiveUsatoAltreSpese,
  getEffectiveUsatoPolicies,
} from '../services/riepilogoScontiService';
import type {
  RiepilogoScontiCatalogDoc,
  RiepilogoScontiData,
} from '../types';
import { formatEuro } from './currency';
import {
  FINANZIAMENTO_TYPE_LABELS,
  type RiepilogoScontiCertificationMeta,
} from './riepilogoScontiPdfGenerator';

const NAVY: [number, number, number] = [11, 31, 66];
const CRIMSON: [number, number, number] = [176, 0, 20];
const EMERALD: [number, number, number] = [22, 163, 74];
const INK: [number, number, number] = [15, 23, 42];
const SLATE_700: [number, number, number] = [51, 65, 85];
const SLATE_500: [number, number, number] = [100, 116, 139];
const BORDER_LIGHT: [number, number, number] = [216, 224, 234];
const SURFACE_SOFT: [number, number, number] = [248, 250, 252];
const SURFACE_STRIP: [number, number, number] = [241, 245, 249];
const BLUE_TINT: [number, number, number] = [239, 246, 255];
const BLUE_BORDER: [number, number, number] = [191, 219, 254];
const EMERALD_BG: [number, number, number] = [236, 253, 245];
const EMERALD_BORDER: [number, number, number] = [167, 243, 208];

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 11;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 188mm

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

function formatMoneySigned(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  const sign = safe < -0.005 ? '-' : '';
  return `${sign}${formatEuro(Math.abs(safe))}`;
}

function drawSectionHeader(doc: jsPDF, y: number, numberLabel: string, title: string): number {
  doc.setFillColor(...NAVY);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 6.2, 1.2, 1.2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(255, 255, 255);
  doc.text(`${numberLabel}  ${title}`, MARGIN_X + 3, y + 4.2);
  return y + 7.2;
}

export function downloadRiepilogoScontiUsatoPdf(
  data: RiepilogoScontiData,
  catalog: RiepilogoScontiCatalogDoc = DEFAULT_RIEPILOGO_SCONTI_CATALOG,
  certMeta?: RiepilogoScontiCertificationMeta
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const u = data.usatoDetails ?? createDefaultUsatoDetails();
  const totals = computeRiepilogoUsatoTotals(data);
  const isFinanziato = data.tipoPagamento === 'FINANZIATO';

  // --------------------------------------------------------------------------
  // 1. HEADER BANNER
  // --------------------------------------------------------------------------
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, PAGE_W, 24, 'F');
  doc.setFillColor(...CRIMSON);
  doc.rect(0, 24, PAGE_W, 1.4, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(203, 213, 225);
  doc.text(safeText(data.societa || 'GRUPPO PALMUCCI').toUpperCase(), MARGIN_X, 6.8);

  doc.setFontSize(14.5);
  doc.setTextColor(255, 255, 255);
  doc.text('RIEPILOGO SCONTI & MARGINALITA VETTURA USATA', MARGIN_X, 13.8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(226, 232, 240);
  const metaLine = [
    certMeta?.protocollo ? `Prot. ${safeText(certMeta.protocollo)}` : null,
    `Data Contratto: ${formatDateIt(data.dataContratto)}`,
    `Pagamento: ${isFinanziato ? 'RATEALE' : 'CONTANTI'}`,
    u.tipoUsato ? `Tipo Usato: ${safeText(u.tipoUsato).toUpperCase()}` : null,
  ]
    .filter(Boolean)
    .join('   |   ');
  doc.text(metaLine, MARGIN_X, 19.8);

  // Right status pill inside header
  if (certMeta) {
    doc.setFillColor(...EMERALD);
    doc.roundedRect(PAGE_W - MARGIN_X - 44, 6.5, 44, 9.5, 1.6, 1.6, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(255, 255, 255);
    doc.text('CERTIFICATO USATO', PAGE_W - MARGIN_X - 22, 10.6, { align: 'center' });
    doc.setFontSize(6.6);
    doc.text(safeText(certMeta.certificateCode), PAGE_W - MARGIN_X - 22, 14.3, {
      align: 'center',
    });
  }

  let y = 28.2;

  // --------------------------------------------------------------------------
  // 2. ANAGRAFICA CLIENTE & VETTURA USATA
  // --------------------------------------------------------------------------
  doc.setFillColor(...SURFACE_SOFT);
  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.25);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 20.5, 1.5, 1.5, 'FD');

  const clienteFull = `${safeText(data.clienteCognome)} ${safeText(data.clienteNome)}`.trim() || '-';
  const colW = CONTENT_W / 4;

  const drawInfoCell = (colIdx: number, rowIdx: number, label: string, val: string, boldVal = true) => {
    const cx = MARGIN_X + 3 + colIdx * colW;
    const cy = y + 4.3 + rowIdx * 9.5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(...SLATE_500);
    doc.text(label.toUpperCase(), cx, cy);

    doc.setFont('helvetica', boldVal ? 'bold' : 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...INK);
    const maxW = colW - 5;
    const clipped = doc.splitTextToSize(safeText(val) || '-', maxW)[0] || '-';
    doc.text(clipped, cx, cy + 4);
  };

  const clienteLabel =
    data.tipoCliente === 'AZIENDA'
      ? 'Ragione Sociale (Azienda)'
      : data.tipoCliente === 'DITTA_INDIVIDUALE'
        ? 'Cliente (Ditta Ind.)'
        : 'Cliente (Cognome Nome)';
  drawInfoCell(0, 0, clienteLabel, clienteFull);
  drawInfoCell(1, 0, 'Venditore', data.venditore || '-');
  drawInfoCell(2, 0, 'Tipo Usato', (u.tipoUsato || '-').toUpperCase());
  drawInfoCell(3, 0, 'Data Contratto', formatDateIt(data.dataContratto));

  // Mid divider
  doc.setDrawColor(...BORDER_LIGHT);
  doc.line(MARGIN_X + 2, y + 10.2, MARGIN_X + CONTENT_W - 2, y + 10.2);

  drawInfoCell(0, 1, 'Marca e Modello', `${data.marca || ''} ${data.modello || ''}`.trim() || '-');
  drawInfoCell(1, 1, 'Targa', (u.targa || '-').toUpperCase());
  drawInfoCell(2, 1, 'Data Immatricolazione', formatDateIt(u.dataImmatricolazione));
  drawInfoCell(
    3,
    1,
    'Km / Telaio',
    [
      u.kmAttuali > 0 ? `${u.kmAttuali.toLocaleString('it-IT')} km` : null,
      data.telaio ? safeText(data.telaio).toUpperCase() : null,
    ]
      .filter(Boolean)
      .join(' · ') || '-'
  );

  y += 23.2;

  // --------------------------------------------------------------------------
  // 3. RIEPILOGO COSTI E MARGINALITA DI VENDITA
  // --------------------------------------------------------------------------
  y = drawSectionHeader(doc, y, '01', 'RIEPILOGO COSTI E MARGINALITA DI VENDITA');

  // Table header
  const colVoiceW = 68;
  const colValW = 30;
  const colDescW = CONTENT_W - colVoiceW - colValW;

  doc.setFillColor(...SURFACE_STRIP);
  doc.setDrawColor(...BORDER_LIGHT);
  doc.rect(MARGIN_X, y, CONTENT_W, 5.2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(...SLATE_700);
  doc.text('VOCE ECONOMICA', MARGIN_X + 2.5, y + 3.6);
  doc.text('IMPORTO', MARGIN_X + colVoiceW + colValW - 2.5, y + 3.6, { align: 'right' });
  doc.text('DESCRIZIONE AGGIUNTIVA', MARGIN_X + colVoiceW + colValW + 3, y + 3.6);
  y += 5.2;

  const drawCostRow = (
    label: string,
    amount: number,
    desc: string,
    options?: {
      highlight?: 'subtotal' | 'margin';
      striped?: boolean;
    }
  ) => {
    const rowH = options?.highlight ? 6.0 : 5.1;
    if (y + rowH > PAGE_H - 18) {
      doc.addPage();
      y = 14;
    }
    if (options?.highlight === 'subtotal') {
      doc.setFillColor(...BLUE_TINT);
      doc.setDrawColor(...BLUE_BORDER);
    } else if (options?.highlight === 'margin') {
      doc.setFillColor(
        ...(totals.margineLordoVettura >= 0 ? EMERALD_BG : ([254, 242, 242] as [number, number, number]))
      );
      doc.setDrawColor(
        ...(totals.margineLordoVettura >= 0
          ? EMERALD_BORDER
          : ([254, 202, 202] as [number, number, number]))
      );
    } else {
      doc.setFillColor(...(options?.striped ? SURFACE_SOFT : ([255, 255, 255] as [number, number, number])));
      doc.setDrawColor(...BORDER_LIGHT);
    }
    doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'FD');

    doc.setFont('helvetica', options?.highlight ? 'bold' : 'normal');
    doc.setFontSize(options?.highlight ? 7.6 : 7.1);
    doc.setTextColor(...(options?.highlight ? NAVY : INK));
    doc.text(label, MARGIN_X + 2.5, y + rowH - 1.7);

    doc.setFont('courier', 'bold');
    doc.setFontSize(options?.highlight ? 8.1 : 7.4);
    if (options?.highlight === 'margin') {
      doc.setTextColor(...(totals.margineLordoVettura >= 0 ? EMERALD : CRIMSON));
    } else {
      doc.setTextColor(...INK);
    }
    doc.text(formatMoneySigned(amount), MARGIN_X + colVoiceW + colValW - 2.5, y + rowH - 1.7, {
      align: 'right',
    });

    if (desc) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.7);
      doc.setTextColor(...SLATE_700);
      const clippedDesc = doc.splitTextToSize(safeText(desc), colDescW - 5)[0] || '';
      doc.text(clippedDesc, MARGIN_X + colVoiceW + colValW + 3, y + rowH - 1.7);
    }

    y += rowH;
  };

  drawCostRow('Prezzo Pattuito (al netto del valore permuta)', u.prezzoPattuito, u.prezzoPattuitoDesc, {
    striped: false,
  });
  drawCostRow('Usato Reso in Permuta', u.usatoResoPermuta, u.usatoResoPermutaDesc, {
    striped: true,
  });
  drawCostRow('TOTALE PREZZO DI VENDITA', totals.totalePrezzoVendita, '', {
    highlight: 'subtotal',
  });

  const effectiveAltreSpese = getEffectiveUsatoAltreSpese(u).filter(
    (item) => (Number(item.importo) || 0) > 0 || String(item.descrizione || '').trim() !== ''
  );

  const costRows: Array<[string, number, string]> = (
    [
      ['Volture', u.volture, u.voltureDesc],
      ['Ripristino Carrozzeria', u.ripristinoCarrozzeria, u.ripristinoCarrozzeriaDesc],
      ['Ripristino Officina', u.ripristinoOfficina, u.ripristinoOfficinaDesc],
      ['Revisione', u.revisione, u.revisioneDesc],
      ['Kit Preconsegna', u.kitPreconsegna, u.kitPreconsegnaDesc],
      ['Spese Trasporto', u.speseTrasporto, u.speseTrasportoDesc],
      ...effectiveAltreSpese.map((item, idx): [string, number, string] => [
        effectiveAltreSpese.length > 1 ? `Altre Spese Varie #${idx + 1}` : 'Altre Spese Varie',
        item.importo,
        item.descrizione,
      ]),
      ['Minivolture / Rottamazione', u.minivoltureRottamazione, u.minivoltureRottamazioneDesc],
      ['Costo Acquisto Vettura Venduta', u.costoAcquistoVettura, u.costoAcquistoVetturaDesc],
    ] as Array<[string, number, string]>
  ).filter(([, val, desc]) => (Number(val) || 0) > 0 || String(desc || '').trim() !== '');

  if (data.hasMediazione) {
    costRows.push([
      'Mediazione',
      totals.costoMediazione,
      `Salonista: ${(data.mediazioneNomeSalonista || '').trim() || 'Non indicato'}`,
    ]);
  }
  if (data.hasPresentazione) {
    costRows.push([
      'Presentazione (Costo Fisso)',
      totals.costoPresentazione,
      `Presentatore: ${(data.presentazioneNome || '').trim() || 'Non indicato'}`,
    ]);
  }

  costRows.forEach(([lbl, val, desc], idx) => {
    drawCostRow(lbl, val, desc, { striped: idx % 2 === 1 });
  });

  drawCostRow(
    'MARGINE LORDO VETTURA',
    totals.margineLordoVettura,
    `Totale costi vettura: ${formatEuro(totals.totaleCostiVettura)}`,
    { highlight: 'margin' }
  );

  y += 3.2;

  // --------------------------------------------------------------------------
  // 4. SERVIZI AGGIUNTIVI
  // --------------------------------------------------------------------------
  y = drawSectionHeader(doc, y, '02', 'SERVIZI AGGIUNTIVI');

  const srvCols = {
    name: 38,
    tipo: 58,
    mod: 20,
    dur: 16,
    costo: 18,
    vend: 19,
    marg: 19,
  };
  doc.setFillColor(...SURFACE_STRIP);
  doc.setDrawColor(...BORDER_LIGHT);
  doc.rect(MARGIN_X, y, CONTENT_W, 5.1, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(...SLATE_700);

  let sx = MARGIN_X + 2;
  doc.text('SERVIZIO', sx, y + 3.5);
  sx += srvCols.name;
  doc.text('TIPO / PACCHETTO', sx, y + 3.5);
  sx += srvCols.tipo;
  doc.text('MOD.', sx, y + 3.5);
  sx += srvCols.mod;
  doc.text('DURATA', sx, y + 3.5);
  sx += srvCols.dur;
  doc.text('COSTO', sx + srvCols.costo - 2, y + 3.5, { align: 'right' });
  sx += srvCols.costo;
  doc.text('VENDITA', sx + srvCols.vend - 2, y + 3.5, { align: 'right' });
  sx += srvCols.vend;
  doc.text('MARGINE', sx + srvCols.marg - 2, y + 3.5, { align: 'right' });
  y += 5.1;

  const effectivePolicies = getEffectiveUsatoPolicies(u);
  const serviceDisplayRows: Array<{
    label: string;
    active: boolean;
    tipo: string;
    modalita: string;
    durataMesi: string;
    costo: number;
    vendita: number;
    margin: number;
    isFlexy: boolean;
  }> = [
    {
      label: 'Estensione Garanzia',
      active: Boolean(u.estensioneGaranzia?.attivo),
      tipo: u.estensioneGaranzia?.tipo || '',
      modalita: u.estensioneGaranzia?.attivo ? u.estensioneGaranzia.modalita : '-',
      durataMesi: u.estensioneGaranzia?.durataMesi || '',
      costo: u.estensioneGaranzia?.costo || 0,
      vendita: u.estensioneGaranzia?.vendita || 0,
      margin: u.estensioneGaranzia?.attivo
        ? (u.estensioneGaranzia.vendita || 0) - (u.estensioneGaranzia.costo || 0)
        : 0,
      isFlexy: false,
    },
    ...(effectivePolicies.length === 0
      ? [
          {
            label: 'Polizze Pacchetti',
            active: false,
            tipo: '',
            modalita: '-',
            durataMesi: '',
            costo: 0,
            vendita: 0,
            margin: 0,
            isFlexy: false,
          },
        ]
      : effectivePolicies.map((pol, pIdx) => ({
          label:
            effectivePolicies.length > 1
              ? `Polizza Pacchetto #${pIdx + 1}`
              : 'Polizza Pacchetto',
          active: true,
          tipo: pol.pacchetto || 'ATTIVA',
          modalita: '-',
          durataMesi: pol.durataMesi || '',
          costo: pol.costo || 0,
          vendita: pol.vendita || 0,
          margin: computeUsatoPolicyMargin(pol),
          isFlexy: (pol.pacchetto || '').toUpperCase().includes('FLEXY'),
        }))),
  ];

  serviceDisplayRows.forEach((entry, idx) => {
    const rowH = 5.0;
    if (y + rowH > PAGE_H - 18) {
      doc.addPage();
      y = 14;
    }
    doc.setFillColor(...(idx % 2 === 1 ? SURFACE_SOFT : ([255, 255, 255] as [number, number, number])));
    doc.setDrawColor(...BORDER_LIGHT);
    doc.rect(MARGIN_X, y, CONTENT_W, rowH, 'FD');

    let rx = MARGIN_X + 2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(...(entry.active ? INK : SLATE_500));
    doc.text(entry.label, rx, y + 3.5);
    rx += srvCols.name;

    doc.setFont('helvetica', 'normal');
    const tipoStr = entry.active
      ? `${safeText(entry.tipo) || 'ATTIVO'}${entry.isFlexy ? ' (Canone mensile)' : ''}`
      : 'Non previsto';
    doc.text(doc.splitTextToSize(tipoStr, srvCols.tipo - 3)[0] || '', rx, y + 3.5);
    rx += srvCols.tipo;

    doc.text(entry.active ? entry.modalita : '-', rx, y + 3.5);
    rx += srvCols.mod;

    doc.text(entry.active && entry.durataMesi ? `${safeText(entry.durataMesi)} m.` : '-', rx, y + 3.5);
    rx += srvCols.dur;

    doc.setFont('courier', entry.active ? 'bold' : 'normal');
    doc.setFontSize(7.1);
    doc.text(entry.active ? formatEuro(entry.costo) : '-', rx + srvCols.costo - 2, y + 3.5, {
      align: 'right',
    });
    rx += srvCols.costo;

    doc.text(entry.active ? formatEuro(entry.vendita) : '-', rx + srvCols.vend - 2, y + 3.5, {
      align: 'right',
    });
    rx += srvCols.vend;

    doc.setTextColor(...(entry.active ? (entry.margin >= 0 ? EMERALD : CRIMSON) : SLATE_500));
    doc.text(
      entry.active ? formatMoneySigned(entry.margin) : '-',
      rx + srvCols.marg - 2,
      y + 3.5,
      { align: 'right' }
    );

    y += rowH;
  });

  // Services Margin total row
  doc.setFillColor(...BLUE_TINT);
  doc.setDrawColor(...BLUE_BORDER);
  doc.rect(MARGIN_X, y, CONTENT_W, 5.6, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(...NAVY);
  const contantistiHint =
    totals.margineServiziContantisti !== 0
      ? `  (di cui Servizi a Contantisti: ${formatMoneySigned(totals.margineServiziContantisti)})`
      : '';
  doc.text(`MARGINE SERVIZI AGGIUNTIVI${contantistiHint}`, MARGIN_X + 2.5, y + 3.9);
  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...(totals.margineServiziAggiuntivi >= 0 ? EMERALD : CRIMSON));
  doc.text(formatMoneySigned(totals.margineServiziAggiuntivi), MARGIN_X + CONTENT_W - 2.5, y + 3.9, {
    align: 'right',
  });
  y += 8.4;

  // --------------------------------------------------------------------------
  // 5. RIEPILOGO FINANZIAMENTO (quando Rateale / Finanziato)
  // --------------------------------------------------------------------------
  if (isFinanziato) {
    y = drawSectionHeader(doc, y, '03', 'RIEPILOGO FINANZIAMENTO');

    const finLabel = data.tipoFinanziamento
      ? FINANZIAMENTO_TYPE_LABELS[data.tipoFinanziamento] || data.tipoFinanziamento
      : '-';
    const activeGroup = catalog.serviceGroups.find((g) => g.id === data.gruppoServizi);
    const serviziList = (data.serviziCompresi || [])
      .map((s) => safeText(s.servizio))
      .filter(Boolean);

    const hasFidDetails =
      data.tipoFinanziamento === 'FIDELIZZANTE' &&
      Boolean(data.fidMarca || data.fidModello || data.fidDurata || data.fidKm || data.fidVgf > 0);
    const boxH = 19 + (serviziList.length > 0 ? 5.5 : 0) + (hasFidDetails ? 5.5 : 0);

    doc.setFillColor(...SURFACE_SOFT);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, boxH, 1.4, 1.4, 'FD');

    const fColW = CONTENT_W / 4;
    const drawFinCell = (colIdx: number, rowIdx: number, label: string, val: string) => {
      const cx = MARGIN_X + 3 + colIdx * fColW;
      const cy = y + 4 + rowIdx * 8.5;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.1);
      doc.setTextColor(...SLATE_500);
      doc.text(label.toUpperCase(), cx, cy);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.setTextColor(...INK);
      doc.text(doc.splitTextToSize(safeText(val) || '-', fColW - 4)[0] || '-', cx, cy + 3.7);
    };

    drawFinCell(0, 0, 'Formula / Tipo', finLabel);
    drawFinCell(1, 0, 'Societa Finanziaria', data.societaFinanziaria || '-');
    drawFinCell(
      2,
      0,
      'Tasso / Rate',
      `${data.finTasso > 0 ? `${data.finTasso.toFixed(2).replace('.', ',')}%` : '-'} · ${data.finRate ? `${data.finRate} rate` : '-'}`
    );
    drawFinCell(
      3,
      0,
      'Valore Finanziato / Rata',
      `${formatEuro(data.finImporto || 0)} · ${formatEuro(data.finImportoRata || 0)}/m`
    );

    drawFinCell(0, 1, 'Monte Interessi', formatEuro(data.finMonteInteressi || 0));
    drawFinCell(1, 1, 'Utile Finanziamento', formatEuro(data.finUtile || 0));
    drawFinCell(2, 1, 'Gruppo Servizi', activeGroup?.label || '-');
    drawFinCell(
      3,
      1,
      'Servizi Compresi',
      serviziList.length > 0 ? `${serviziList.length} selezionati` : 'Nessuno'
    );

    let extraY = y + 18.8;
    if (hasFidDetails) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.6);
      doc.setTextColor(...SLATE_700);
      const fidLine = `Fidelizzante: ${[data.fidMarca, data.fidModello, data.fidMotore, data.fidDurata, data.fidKm]
        .filter(Boolean)
        .join(' · ')}`;
      doc.text(doc.splitTextToSize(safeText(fidLine), CONTENT_W - 6)[0] || '', MARGIN_X + 3, extraY);
      extraY += 5.2;
    }

    if (serviziList.length > 0) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.setTextColor(...NAVY);
      const srvText = `Servizi Compresi${activeGroup ? ` (${activeGroup.label})` : ''}: ${serviziList.join(', ')}`;
      doc.text(doc.splitTextToSize(safeText(srvText), CONTENT_W - 6)[0] || '', MARGIN_X + 3, extraY);
    }

    y += boxH + 3.2;
  }

  // --------------------------------------------------------------------------
  // 6. RIEPILOGO MARGINE FINALE
  // --------------------------------------------------------------------------
  const closingSectionNum = isFinanziato ? '04' : '03';
  y = drawSectionHeader(doc, y, closingSectionNum, 'RIEPILOGO MARGINE FINALE');

  const summaryBoxH = 27.5;
  doc.setFillColor(...NAVY);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, summaryBoxH, 1.8, 1.8, 'F');

  const leftRows: Array<[string, string, boolean]> = [
    ['Margine Lordo Vettura', formatMoneySigned(totals.margineLordoVettura), false],
    ['Margine Servizi Aggiuntivi', formatMoneySigned(totals.margineServiziAggiuntivi), false],
    ['Utile Finanziamento', formatMoneySigned(totals.utileFinanziamento), false],
    [
      'Eventuale Sconto Push (Solo Figurativo - non incide sul netto)',
      formatEuro(totals.scontoPushFigurativo),
      true,
    ],
  ];

  const leftW = CONTENT_W - 62;
  leftRows.forEach(([lbl, val, isMuted], idx) => {
    const ry = y + 5.6 + idx * 5.6;
    doc.setFont('helvetica', isMuted ? 'italic' : 'normal');
    doc.setFontSize(isMuted ? 6.8 : 7.4);
    doc.setTextColor(...(isMuted ? ([203, 213, 225] as [number, number, number]) : ([241, 245, 249] as [number, number, number])));
    doc.text(lbl, MARGIN_X + 4, ry);

    doc.setFont('courier', 'bold');
    doc.setFontSize(7.9);
    doc.setTextColor(255, 255, 255);
    doc.text(val, MARGIN_X + leftW - 3, ry, { align: 'right' });
  });

  // Right highlighted Net Margin callout
  const rightX = MARGIN_X + leftW + 2;
  const rightW = CONTENT_W - leftW - 5;
  doc.setFillColor(...(totals.margineTotaleNetto >= 0 ? EMERALD : CRIMSON));
  doc.roundedRect(rightX, y + 3, rightW, summaryBoxH - 6, 1.5, 1.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(255, 255, 255);
  doc.text('MARGINE TOTALE NETTO', rightX + rightW / 2, y + 10.5, { align: 'center' });

  doc.setFont('courier', 'bold');
  doc.setFontSize(13);
  doc.text(formatMoneySigned(totals.margineTotaleNetto), rightX + rightW / 2, y + 18.2, {
    align: 'center',
  });

  y += summaryBoxH + 3.5;

  // --------------------------------------------------------------------------
  // 7. CERTIFICAZIONE DIGITALE UFFICIALE / FIRMA
  // --------------------------------------------------------------------------
  if (certMeta) {
    const hasSecondSig = Boolean(certMeta.usedCertification);
    const certBoxH =
      (certMeta.certifierNotes ? 21.5 : 17.5) +
      (hasSecondSig ? (certMeta.usedCertification?.notes ? 14 : 10) : 0);
    if (y + certBoxH > PAGE_H - 12) {
      doc.addPage();
      y = 14;
    }
    doc.setFillColor(...EMERALD_BG);
    doc.setDrawColor(...EMERALD_BORDER);
    doc.setLineWidth(0.35);
    doc.roundedRect(MARGIN_X, y, CONTENT_W, certBoxH, 1.6, 1.6, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.setTextColor(6, 95, 70);
    doc.text(
      hasSecondSig
        ? 'DOCUMENTO CERTIFICATO DIGITALMENTE — DOPPIA APPROVAZIONE (DIREZIONE + USATO)'
        : 'DOCUMENTO CERTIFICATO DIGITALMENTE — APPROVAZIONE USATO',
      MARGIN_X + 3.5,
      y + 5.2
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(...INK);
    doc.text(
      `${hasSecondSig ? '1ª Firma Digitale (Direzione/Nuovo):' : 'Firmato digitalmente da:'} ${safeText(certMeta.certifiedByName)}${
        certMeta.certifiedByEmail ? ` (${safeText(certMeta.certifiedByEmail)})` : ''
      }`,
      MARGIN_X + 3.5,
      y + 10.2
    );

    doc.setFont('courier', 'bold');
    doc.setFontSize(7.1);
    doc.setTextColor(6, 95, 70);
    doc.text(
      `Certificato: ${safeText(certMeta.certificateCode)}   |   Firma Digitale: ${safeText(certMeta.digitalSignatureCode)}   |   Data/Ora: ${safeText(certMeta.certifiedAtLabel)}`,
      MARGIN_X + 3.5,
      y + 14.8
    );

    let extraY = y + 19.2;
    if (certMeta.certifierNotes) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(6.8);
      doc.setTextColor(...SLATE_700);
      const noteLine = doc.splitTextToSize(
        `Note Certificatore: ${safeText(certMeta.certifierNotes)}`,
        CONTENT_W - 7
      )[0];
      if (noteLine) {
        doc.text(noteLine, MARGIN_X + 3.5, extraY);
      }
      extraY += 4.2;
    }

    if (certMeta.usedCertification) {
      const uc = certMeta.usedCertification;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(...INK);
      doc.text(
        `2ª Firma Digitale (Resp. Usato): ${safeText(uc.certifiedByName)}${
          uc.certifiedByEmail ? ` (${safeText(uc.certifiedByEmail)})` : ''
        }`,
        MARGIN_X + 3.5,
        extraY
      );
      extraY += 4.4;
      doc.setFont('courier', 'bold');
      doc.setFontSize(7.0);
      doc.setTextColor(6, 95, 70);
      doc.text(
        `Firma Digitale Usato: ${safeText(uc.digitalSignatureCode)}   |   Data/Ora: ${safeText(uc.certifiedAtLabel)}`,
        MARGIN_X + 3.5,
        extraY
      );
      if (uc.notes) {
        extraY += 4.0;
        doc.setFont('helvetica', 'italic');
        doc.setFontSize(6.8);
        doc.setTextColor(...SLATE_700);
        const uNoteLine = doc.splitTextToSize(
          `Note Usato: ${safeText(uc.notes)}`,
          CONTENT_W - 7
        )[0];
        if (uNoteLine) {
          doc.text(uNoteLine, MARGIN_X + 3.5, extraY);
        }
      }
    }
  } else {
    // Uncertified signature line placeholder
    if (y + 14 <= PAGE_H - 10) {
      doc.setDrawColor(...BORDER_LIGHT);
      doc.line(MARGIN_X, y + 9, MARGIN_X + 70, y + 9);
      doc.line(PAGE_W - MARGIN_X - 70, y + 9, PAGE_W - MARGIN_X, y + 9);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(...SLATE_500);
      doc.text('Firma Venditore', MARGIN_X, y + 12.8);
      doc.text('Firma Responsabile Usato', PAGE_W - MARGIN_X - 70, y + 12.8);
    }
  }

  // Footer
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.4);
  doc.setTextColor(...SLATE_500);
  doc.text(
    `${safeText(data.societa)} — Suite Operativa Gruppo Palmucci · Riepilogo Sconti Usato`,
    MARGIN_X,
    PAGE_H - 5.5
  );
  doc.text(`Generato il ${new Date().toLocaleDateString('it-IT')}`, PAGE_W - MARGIN_X, PAGE_H - 5.5, {
    align: 'right',
  });

  const safeSlug = [
    'Riepilogo_Usato',
    safeText(certMeta?.protocollo || ''),
    safeText(u.targa || `${data.marca}_${data.modello}`),
    safeText(data.clienteCognome || ''),
  ]
    .filter(Boolean)
    .join('_')
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .slice(0, 72);

  doc.save(`${safeSlug || 'Riepilogo_Sconti_Usato'}.pdf`);
}
