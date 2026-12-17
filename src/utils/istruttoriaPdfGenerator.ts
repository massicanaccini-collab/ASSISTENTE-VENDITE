import { jsPDF } from 'jspdf';
import type {
  FinancingIstruttoriaData,
  IstruttoriaCompanyData,
  IstruttoriaPersonData,
  IstruttoriaSignatoryData,
} from '../types';
import { formatEuro } from './currency';

const NAVY: [number, number, number] = [11, 31, 66];
const NAVY_MID: [number, number, number] = [22, 53, 107];
const CRIMSON: [number, number, number] = [176, 0, 20];
const INK: [number, number, number] = [15, 23, 42];
const SLATE_700: [number, number, number] = [51, 65, 85];
const SLATE_500: [number, number, number] = [100, 116, 139];
const BORDER_LIGHT: [number, number, number] = [220, 227, 236];
const SURFACE_SOFT: [number, number, number] = [248, 250, 252];
const SURFACE_STRIP: [number, number, number] = [241, 245, 249];

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 13;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 184mm
const FOOTER_SAFE_Y = 282;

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

function formatDateIt(isoOrStr: string): string {
  const raw = (isoOrStr || '').trim();
  if (!raw) return '-';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-');
    return `${d}/${m}/${y}`;
  }
  return safeText(raw) || '-';
}

function formatEuroPdf(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '-';
  return formatEuro(amount);
}

function formatPercentPdf(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '-';
  return `${value.toFixed(2).replace('.', ',')}%`;
}

function formatAmountStringPdf(raw: string): string {
  const clean = (raw || '').trim();
  if (!clean) return '-';
  const numeric = Number(clean.replace(/[^\d,.-]/g, '').replace(/\./g, '').replace(',', '.'));
  if (Number.isFinite(numeric) && numeric > 0) {
    return formatEuro(numeric);
  }
  return safeText(clean) || '-';
}

function formatIbanSpaced(iban: string): string {
  const clean = safeText(iban).replace(/\s+/g, '').toUpperCase();
  if (!clean) return '-';
  return clean.replace(/(.{4})/g, '$1 ').trim();
}

function clampToWidth(doc: jsPDF, text: string, maxWidth: number): string {
  const cleaned = safeText(text);
  if (!cleaned) return '-';
  if (doc.getTextWidth(cleaned) <= maxWidth) return cleaned;
  let out = cleaned;
  while (out.length > 1 && doc.getTextWidth(`${out}...`) > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out.trim()}...`;
}

export interface FinancingIstruttoriaPdfMeta {
  protocollo?: string;
  numeroContrattoFinanziamento?: string;
}

function drawExecutiveHeader(
  doc: jsPDF,
  data: FinancingIstruttoriaData,
  isContinuation: boolean,
  meta?: FinancingIstruttoriaPdfMeta
): number {
  if (!isContinuation) {
    // Full-bleed Navy Executive Banner
    doc.setFillColor(...NAVY);
    doc.rect(0, 0, PAGE_W, 25, 'F');
    // Crimson brand accent stripe
    doc.setFillColor(...CRIMSON);
    doc.rect(0, 25, PAGE_W, 1.5, 'F');

    // Palmucci Monogram Emblem
    doc.setFillColor(...NAVY_MID);
    doc.roundedRect(MARGIN_X, 5.8, 13, 13, 2, 2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text('P', MARGIN_X + 3.6, 14.9);
    doc.setFillColor(200, 16, 46);
    doc.rect(MARGIN_X + 9.0, 8.8, 1.6, 7.4, 'F');

    // Left: Company Name + Subtitle
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12.2);
    doc.text(safeText(data.concessionaria).toUpperCase(), MARGIN_X + 16.5, 11.8);

    doc.setTextColor(203, 213, 225);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.text('GRUPPO PALMUCCI  |  CONCESSIONARIA UFFICIALE DAL 1956', MARGIN_X + 16.5, 17.2);

    // Right: Document Title + Client Category
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.8);
    doc.text('ISTRUTTORIA FINANZIAMENTO', PAGE_W - MARGIN_X, 11.8, { align: 'right' });

    const clientBadge =
      data.tipologiaCliente === 'Società'
        ? 'PRATICA SOCIETA (PERSONA GIURIDICA)'
        : data.tipologiaCliente === 'Ditta Individuale'
          ? 'PRATICA DITTA INDIVIDUALE'
          : 'PRATICA CLIENTE PRIVATO';
    const badgeWithProto = meta?.protocollo
      ? `${clientBadge}  |  ${safeText(meta.protocollo)}`
      : clientBadge;
    doc.setTextColor(252, 165, 165);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.1);
    doc.text(badgeWithProto, PAGE_W - MARGIN_X, 17.2, { align: 'right' });

    // Metadata Info Strip (Azienda | Venditore | Contratto Fin. / Tipologia | Data)
    const stripY = 26.5;
    const stripH = 10.5;
    doc.setFillColor(...SURFACE_STRIP);
    doc.rect(0, stripY, PAGE_W, stripH, 'F');
    doc.setDrawColor(...BORDER_LIGHT);
    doc.setLineWidth(0.3);
    doc.line(0, stripY + stripH, PAGE_W, stripY + stripH);

    const drawMetaCol = (x: number, label: string, value: string, maxW: number, align: 'left' | 'right' = 'left') => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.2);
      doc.setTextColor(...SLATE_500);
      doc.text(label, x, stripY + 3.9, { align });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(...NAVY);
      const valText = clampToWidth(doc, value, maxW);
      doc.text(valText, x, stripY + 8.3, { align });
    };

    const contractNum = (meta?.numeroContrattoFinanziamento || '').trim();
    drawMetaCol(MARGIN_X, 'AZIENDA / CONCESSIONARIA', data.concessionaria, 54);
    drawMetaCol(MARGIN_X + 58, 'CONSULENTE DI VENDITA', (data.venditore || '-').toUpperCase(), 54);
    if (contractNum) {
      drawMetaCol(MARGIN_X + 116, 'N. CONTRATTO FINANZIAMENTO', contractNum.toUpperCase(), 44);
    } else {
      drawMetaCol(MARGIN_X + 116, 'TIPOLOGIA CLIENTE', data.tipologiaCliente.toUpperCase(), 44);
    }
    drawMetaCol(PAGE_W - MARGIN_X, 'DATA PRATICA', formatDateIt(data.dataPratica), 24, 'right');

    return stripY + stripH + 4.5;
  }

  // Slim Continuation Header for Page 2+
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, PAGE_W, 12.5, 'F');
  doc.setFillColor(...CRIMSON);
  doc.rect(0, 12.5, PAGE_W, 1.0, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(255, 255, 255);
  doc.text(
    `ISTRUTTORIA FINANZIAMENTO  |  ${safeText(data.concessionaria).toUpperCase()}`,
    MARGIN_X,
    8.1
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(226, 232, 240);
  doc.text(
    `Venditore: ${safeText(data.venditore).toUpperCase()}  |  Data: ${formatDateIt(data.dataPratica)}`,
    PAGE_W - MARGIN_X,
    8.1,
    { align: 'right' }
  );

  return 18;
}

function drawCardFrame(
  doc: jsPDF,
  y: number,
  height: number,
  sectionNum: string,
  title: string,
  rightBadge?: string
): number {
  const headerH = 7.2;

  // Outer card background + border
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.32);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, height, 2, 2, 'FD');

  // Header tint fill
  doc.setFillColor(...SURFACE_SOFT);
  doc.roundedRect(MARGIN_X + 0.16, y + 0.16, CONTENT_W - 0.32, headerH, 1.8, 1.8, 'F');
  // Square off bottom corners of header band
  doc.rect(MARGIN_X + 0.16, y + headerH - 2, CONTENT_W - 0.32, 2.2, 'F');

  // Left vertical crimson accent bar
  doc.setFillColor(...CRIMSON);
  doc.rect(MARGIN_X, y + 1.1, 1.8, headerH - 2.2, 'F');

  // Header bottom hairline
  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.24);
  doc.line(MARGIN_X, y + headerH, MARGIN_X + CONTENT_W, y + headerH);

  // Section number + Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...CRIMSON);
  doc.text(sectionNum, MARGIN_X + 4.2, y + 4.9);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.setTextColor(...NAVY);
  doc.text(safeText(title).toUpperCase(), MARGIN_X + 10.2, y + 4.9);

  if (rightBadge) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...SLATE_700);
    doc.text(safeText(rightBadge).toUpperCase(), MARGIN_X + CONTENT_W - 3.5, y + 4.9, {
      align: 'right',
    });
  }

  return y + headerH;
}

function drawFieldCell(
  doc: jsPDF,
  x: number,
  y: number,
  maxW: number,
  label: string,
  value: string,
  options?: { mono?: boolean; highlight?: boolean; size?: number }
) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.0);
  doc.setTextColor(...SLATE_500);
  doc.text(safeText(label).toUpperCase(), x, y);

  const fontName = options?.mono ? 'courier' : 'helvetica';
  const fontSize = options?.size ?? (options?.mono ? 8.1 : 8.2);
  doc.setFont(fontName, 'bold');
  doc.setFontSize(fontSize);
  doc.setTextColor(...(options?.highlight ? NAVY : INK));

  const val = clampToWidth(doc, value || '-', maxW);
  doc.text(val, x, y + 3.9);
}

function drawSubDivider(doc: jsPDF, y: number) {
  doc.setDrawColor(236, 240, 245);
  doc.setLineWidth(0.22);
  doc.line(MARGIN_X + 3.5, y, MARGIN_X + CONTENT_W - 3.5, y);
}

function formatAddress(via: string, localita: string, prov: string, cap: string): string {
  const parts: string[] = [];
  if (via.trim()) parts.push(via.trim().toUpperCase());
  const cityParts = [cap.trim(), localita.trim().toUpperCase(), prov.trim() ? `(${prov.trim().toUpperCase()})` : '']
    .filter(Boolean)
    .join(' ');
  if (cityParts) parts.push(cityParts);
  return parts.join(' - ') || '-';
}

function drawPersonCard(
  doc: jsPDF,
  startY: number,
  options: {
    sectionNum: string;
    title: string;
    badge?: string;
    person: IstruttoriaPersonData;
  }
): number {
  const p = options.person;
  const hasEmployerInfo = Boolean(
    p.datoreLavoro.trim() || p.datoreIndirizzo.trim() || p.datoreTelefono.trim() || p.dataInizioRapporto.trim()
  );

  const rowH = 9.6;
  const numRows = hasEmployerInfo ? 6 : 5;
  const cardH = 7.2 + numRows * rowH + 3.0;

  const bodyStart = drawCardFrame(doc, startY, cardH, options.sectionNum, options.title, options.badge);

  const padX = MARGIN_X + 4.0;
  const innerW = CONTENT_W - 8.0; // 176mm
  let y = bodyStart + 4.6;

  // Row 1: Cognome e Nome | Codice Fiscale | Partita IVA
  drawFieldCell(doc, padX, y, 88, 'Cognome e Nome', p.cognomeNome.toUpperCase(), {
    highlight: true,
    size: 9.0,
  });
  drawFieldCell(doc, padX + 92, y, 48, 'Codice Fiscale', p.codiceFiscale.toUpperCase(), { mono: true });
  drawFieldCell(doc, padX + 144, y, 32, 'Partita IVA', p.partitaIva || '-', { mono: true });

  y += rowH;
  drawSubDivider(doc, y - 3.3);

  // Row 2: Nascita | Cittadinanza | Cellulare | Tel. Fisso
  const nascitaStr = [
    p.natoA.trim().toUpperCase(),
    p.natoProv.trim() ? `(${p.natoProv.trim().toUpperCase()})` : '',
    p.natoIl.trim() ? `il ${formatDateIt(p.natoIl)}` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const citStr =
    p.cittadinanza === 'Altro'
      ? safeText(p.cittadinanzaAltro || 'Altro').toUpperCase()
      : 'ITALIANA';

  drawFieldCell(doc, padX, y, 56, 'Luogo e Data di Nascita', nascitaStr, { size: 7.8 });
  drawFieldCell(doc, padX + 59, y, 22, 'Cittadinanza', citStr, { size: 7.8 });
  drawFieldCell(doc, padX + 83, y, 28, 'Cellulare', p.cellulare, { mono: true, size: 7.8 });
  drawFieldCell(
    doc,
    padX + 113,
    y,
    40,
    'E-mail Cliente',
    (p.email || '').trim().toLowerCase() || '-',
    { size: 7.6 }
  );
  drawFieldCell(doc, padX + 155, y, 21, 'Tel. Fisso', p.telefonoResidenza || '-', {
    mono: true,
    size: 7.6,
  });

  y += rowH;
  drawSubDivider(doc, y - 3.3);

  // Row 3: Residenza | Domicilio
  const resStr = formatAddress(p.residenzaVia, p.residenzaLocalita, p.residenzaProv, p.residenzaCap);
  const domStr = p.domicilioUgualeResidenza
    ? 'Coincide con la residenza'
    : formatAddress(p.domicilioVia, p.domicilioLocalita, p.domicilioProv, p.domicilioCap);
  drawFieldCell(doc, padX, y, 90, 'Indirizzo di Residenza', resStr, { size: 7.9 });
  drawFieldCell(doc, padX + 94, y, 82, 'Domicilio', domStr, { size: 7.9 });

  y += rowH;
  drawSubDivider(doc, y - 3.3);

  // Row 4: Documento d'Identità
  const enteStr =
    p.documentoEnteRilascio === 'ALTRO'
      ? safeText(p.documentoEnteAltro || 'ALTRO').toUpperCase()
      : p.documentoEnteRilascio;
  drawFieldCell(doc, padX, y, 48, "Documento d'Identita", p.tipoDocumento, { size: 7.8 });
  drawFieldCell(doc, padX + 51, y, 34, 'Numero Documento', p.numeroDocumento.toUpperCase(), { mono: true });
  drawFieldCell(doc, padX + 88, y, 24, 'Rilasciato il', formatDateIt(p.documentoRilasciatoIl));
  drawFieldCell(doc, padX + 115, y, 36, 'Ente di Rilascio', enteStr, { size: 7.7 });
  drawFieldCell(doc, padX + 154, y, 22, 'Scadenza', formatDateIt(p.documentoScadenza));

  y += rowH;
  drawSubDivider(doc, y - 3.3);

  // Row 5: Profilo Personale & Reddituale
  const abitStr = `${safeText(p.abitazione)}${p.abitazioneDal.trim() ? ` (dal ${formatDateIt(p.abitazioneDal)})` : ''}`;
  drawFieldCell(doc, padX, y, 34, 'Stato Civile', p.statoCivile);
  drawFieldCell(doc, padX + 38, y, 48, 'Situazione Abitativa', abitStr);
  drawFieldCell(doc, padX + 90, y, 48, 'Attivita Lavorativa', p.attivita);
  drawFieldCell(doc, padX + 142, y, 34, 'Reddito Annuo', formatAmountStringPdf(p.redditoAnnuo), {
    highlight: true,
  });

  if (hasEmployerInfo) {
    y += rowH;
    drawSubDivider(doc, y - 3.3);

    // Row 6: Datore di Lavoro
    drawFieldCell(doc, padX, y, 58, 'Datore di Lavoro / Azienda', p.datoreLavoro.toUpperCase() || '-', {
      size: 7.9,
    });
    drawFieldCell(doc, padX + 61, y, 56, 'Indirizzo Lavoro', p.datoreIndirizzo.toUpperCase() || '-', {
      size: 7.8,
    });
    drawFieldCell(doc, padX + 120, y, 28, 'Tel. Lavoro', p.datoreTelefono || '-', { mono: true });
    drawFieldCell(doc, padX + 150, y, innerW - 150, 'Inizio Rapporto', formatDateIt(p.dataInizioRapporto));
  }

  return startY + cardH + 4.2;
}

function drawCompanyCards(
  doc: jsPDF,
  startY: number,
  company: IstruttoriaCompanyData,
  signatory: IstruttoriaSignatoryData
): number {
  const padX = MARGIN_X + 4.0;
  const rowH = 9.4;

  // --- CARD 01A: ANAGRAFICA SOCIETA' ---
  const hasOptionalChamber = Boolean(
    company.provinciaCciaa.trim() || company.numeroRea.trim() || company.codiceAteco.trim()
  );
  const compRows = hasOptionalChamber ? 3 : 2;
  const compCardH = 7.2 + compRows * rowH + 2.8;
  const tipoSocLabel =
    company.tipoSocieta === 'Altro'
      ? safeText(company.tipoSocietaAltro || 'ALTRO').toUpperCase()
      : safeText(company.tipoSocieta).toUpperCase();

  const compBodyStart = drawCardFrame(
    doc,
    startY,
    compCardH,
    '01',
    'Anagrafica Societa',
    `Forma Giuridica: ${tipoSocLabel}`
  );

  let y = compBodyStart + 4.6;
  drawFieldCell(doc, padX, y, 102, 'Ragione Sociale / Denominazione', company.ragioneSociale.toUpperCase(), {
    highlight: true,
    size: 9.2,
  });
  drawFieldCell(doc, padX + 106, y, 36, 'Tipo di Societa', tipoSocLabel);
  drawFieldCell(doc, padX + 144, y, 32, 'Data Costituzione', formatDateIt(company.dataCostituzione));

  y += rowH;
  drawSubDivider(doc, y - 3.2);

  drawFieldCell(doc, padX, y, 38, 'Partita IVA', company.partitaIva, { mono: true });
  drawFieldCell(doc, padX + 41, y, 42, 'Codice Fiscale Societa', company.codiceFiscale.toUpperCase(), {
    mono: true,
  });
  drawFieldCell(doc, padX + 86, y, 34, 'Telefono Aziendale', company.telefonoAziendale, {
    mono: true,
    size: 7.8,
  });
  drawFieldCell(
    doc,
    padX + 123,
    y,
    53,
    'E-mail Aziendale / PEC',
    (company.email || '').trim().toLowerCase() || '-',
    { size: 7.7 }
  );

  if (hasOptionalChamber) {
    y += rowH;
    drawSubDivider(doc, y - 3.2);
    const reaStr = [
      company.provinciaCciaa.trim().toUpperCase(),
      company.numeroRea.trim().toUpperCase(),
    ]
      .filter(Boolean)
      .join(' - ');
    drawFieldCell(doc, padX, y, 66, 'CCIAA / Numero Iscrizione REA', reaStr || '-', { mono: true });
    drawFieldCell(
      doc,
      padX + 70,
      y,
      106,
      'Codice ATECO / Settore Attivita',
      company.codiceAteco.toUpperCase() || '-'
    );
  }

  let cursorY = startY + compCardH + 3.8;

  // --- CARD 01B: DATI DEL FIRMATARIO ---
  const sigCardH = 7.2 + 4 * rowH + 2.8;
  const sigBodyStart = drawCardFrame(
    doc,
    cursorY,
    sigCardH,
    '02',
    'Dati del Firmatario (Legale Rappresentante)',
    `Qualifica: ${signatory.qualifica}`
  );

  let sy = sigBodyStart + 4.6;
  drawFieldCell(doc, padX, sy, 84, 'Cognome e Nome Firmatario', signatory.cognomeNome.toUpperCase(), {
    highlight: true,
    size: 8.8,
  });
  drawFieldCell(doc, padX + 88, sy, 48, 'Codice Fiscale', signatory.codiceFiscale.toUpperCase(), {
    mono: true,
  });
  drawFieldCell(doc, padX + 140, sy, 36, 'Cellulare', signatory.cellulare, { mono: true });

  sy += rowH;
  drawSubDivider(doc, sy - 3.2);

  const sigNascita = [
    signatory.natoA.trim().toUpperCase(),
    signatory.natoProv.trim() ? `(${signatory.natoProv.trim().toUpperCase()})` : '',
    signatory.natoIl.trim() ? `il ${formatDateIt(signatory.natoIl)}` : '',
  ]
    .filter(Boolean)
    .join(' ');
  const sigCit =
    signatory.cittadinanza === 'Altro'
      ? safeText(signatory.cittadinanzaAltro || 'Altro').toUpperCase()
      : 'ITALIANA';

  drawFieldCell(doc, padX, sy, 68, 'Luogo e Data di Nascita', sigNascita, { size: 7.8 });
  drawFieldCell(doc, padX + 71, sy, 26, 'Cittadinanza', sigCit, { size: 7.8 });
  drawFieldCell(doc, padX + 100, sy, 32, 'Qualifica / Carica', signatory.qualifica, { size: 7.6 });
  drawFieldCell(
    doc,
    padX + 135,
    sy,
    41,
    'E-mail Firmatario',
    (signatory.email || '').trim().toLowerCase() || '-',
    { size: 7.6 }
  );

  sy += rowH;
  drawSubDivider(doc, sy - 3.2);

  const sigRes = formatAddress(
    signatory.residenzaVia,
    signatory.residenzaLocalita,
    signatory.residenzaProv,
    signatory.residenzaCap
  );
  drawFieldCell(doc, padX, sy, 176, 'Indirizzo di Residenza Firmatario', sigRes, { size: 8.0 });

  sy += rowH;
  drawSubDivider(doc, sy - 3.2);

  const enteSig =
    signatory.documentoEnteRilascio === 'ALTRO'
      ? safeText(signatory.documentoEnteAltro || 'ALTRO').toUpperCase()
      : signatory.documentoEnteRilascio;
  drawFieldCell(doc, padX, sy, 48, "Documento d'Identita", signatory.tipoDocumento, { size: 7.8 });
  drawFieldCell(doc, padX + 51, sy, 34, 'Numero Documento', signatory.numeroDocumento.toUpperCase(), {
    mono: true,
  });
  drawFieldCell(doc, padX + 88, sy, 24, 'Rilasciato il', formatDateIt(signatory.documentoRilasciatoIl));
  drawFieldCell(doc, padX + 115, sy, 36, 'Ente di Rilascio', enteSig, { size: 7.7 });
  drawFieldCell(doc, padX + 154, sy, 22, 'Scadenza', formatDateIt(signatory.documentoScadenza));

  cursorY += sigCardH + 4.2;
  return cursorY;
}

function drawVehicleCard(doc: jsPDF, startY: number, sectionNum: string, data: FinancingIstruttoriaData): number {
  const cardH = 22.5;
  const brandLabel =
    data.veicoloMarca === 'ALTRO'
      ? safeText(data.veicoloMarcaAltro || 'ALTRO').toUpperCase()
      : data.veicoloMarca;

  const bodyStart = drawCardFrame(
    doc,
    startY,
    cardH,
    sectionNum,
    'Veicolo Oggetto del Finanziamento',
    `${brandLabel}  -  ${data.veicoloTipo}`
  );

  const padX = MARGIN_X + 4.0;
  const y = bodyStart + 5.2;

  drawFieldCell(doc, padX, y, 26, 'Marca', brandLabel, { highlight: true });
  drawFieldCell(doc, padX + 28, y, 24, 'Tipologia', data.veicoloTipo, { highlight: true });

  const hasMvs = Boolean((data.veicoloCodiceMvs || '').trim());
  const hasTelaio = Boolean((data.veicoloTelaio || '').trim());

  if (data.veicoloTipo === 'NUOVO') {
    if (hasMvs && hasTelaio) {
      drawFieldCell(
        doc,
        padX + 55,
        y,
        56,
        'Modello e Versione',
        data.veicoloModelloVersione.toUpperCase(),
        { highlight: true }
      );
      drawFieldCell(doc, padX + 113, y, 27, 'Codice MVS', data.veicoloCodiceMvs.toUpperCase(), {
        mono: true,
      });
      drawFieldCell(
        doc,
        padX + 142,
        y,
        34,
        'Telaio',
        (data.veicoloTelaio || '').toUpperCase(),
        { mono: true }
      );
    } else if (hasMvs || hasTelaio) {
      drawFieldCell(
        doc,
        padX + 55,
        y,
        80,
        'Modello e Versione',
        data.veicoloModelloVersione.toUpperCase(),
        { highlight: true }
      );
      drawFieldCell(
        doc,
        padX + 138,
        y,
        38,
        hasTelaio ? 'Telaio' : 'Codice MVS',
        (hasTelaio ? data.veicoloTelaio || '' : data.veicoloCodiceMvs).toUpperCase(),
        { mono: true }
      );
    } else {
      drawFieldCell(
        doc,
        padX + 55,
        y,
        120,
        'Modello e Versione',
        data.veicoloModelloVersione.toUpperCase(),
        { highlight: true }
      );
    }
  } else {
    drawFieldCell(
      doc,
      padX + 55,
      y,
      hasTelaio ? 50 : 72,
      'Modello e Versione',
      data.veicoloModelloVersione.toUpperCase(),
      { highlight: true }
    );
    drawFieldCell(
      doc,
      padX + (hasTelaio ? 107 : 130),
      y,
      20,
      'Targa',
      data.veicoloTarga.toUpperCase(),
      { mono: true }
    );
    drawFieldCell(
      doc,
      padX + (hasTelaio ? 129 : 154),
      y,
      20,
      'Data Imm.',
      formatDateIt(data.veicoloDataImm)
    );
    if (hasTelaio) {
      drawFieldCell(
        doc,
        padX + 151,
        y,
        25,
        'Telaio',
        (data.veicoloTelaio || '').toUpperCase(),
        { mono: true, size: 7.4 }
      );
    }
  }

  return startY + cardH + 4.2;
}

function drawPaymentCard(doc: jsPDF, startY: number, sectionNum: string, data: FinancingIstruttoriaData): number {
  const isSepa = data.modalitaPagamento === 'Sepa Rid Banca';
  const cardH = isSepa ? 29.5 : 19.5;

  const bodyStart = drawCardFrame(
    doc,
    startY,
    cardH,
    sectionNum,
    'Modalita di Pagamento & Coordinate Bancarie',
    data.modalitaPagamento
  );

  const padX = MARGIN_X + 4.0;
  const y = bodyStart + 4.8;

  if (!isSepa) {
    drawFieldCell(doc, padX, y, 60, 'Modalita Selezionata', data.modalitaPagamento, { highlight: true });
    drawFieldCell(
      doc,
      padX + 64,
      y,
      112,
      'Note Addebito',
      'Pagamento tramite Bollettini Postali — coordinate IBAN non richieste.'
    );
    return startY + cardH + 4.2;
  }

  drawFieldCell(doc, padX, y, 42, 'Modalita Addebito', data.modalitaPagamento, { highlight: true });
  drawFieldCell(doc, padX + 46, y, 60, 'Istituto Bancario', data.banca.toUpperCase());
  drawFieldCell(doc, padX + 110, y, 66, 'Intestatario Conto Corrente', data.intestatarioConto.toUpperCase());

  // Highlighted IBAN Box
  const ibanBoxY = y + 6.4;
  doc.setFillColor(...SURFACE_SOFT);
  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.25);
  doc.roundedRect(padX, ibanBoxY, CONTENT_W - 8.0, 8.2, 1.4, 1.4, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.4);
  doc.setTextColor(...SLATE_500);
  doc.text('CODICE IBAN (27 CARATTERI)', padX + 3.0, ibanBoxY + 5.1);

  doc.setFont('courier', 'bold');
  doc.setFontSize(9.4);
  doc.setTextColor(...NAVY);
  doc.text(formatIbanSpaced(data.iban), padX + 48, ibanBoxY + 5.3);

  return startY + cardH + 4.2;
}

function drawFinancialSummaryCard(
  doc: jsPDF,
  startY: number,
  sectionNum: string,
  data: FinancingIstruttoriaData
): number {
  const cardH = 40.5;
  const finanziariaLabel =
    data.societaFinanziaria === 'Altro'
      ? data.societaFinanziariaAltro.trim() || 'Altra Finanziaria'
      : data.societaFinanziaria.trim() || '-';

  const bodyStart = drawCardFrame(
    doc,
    startY,
    cardH,
    sectionNum,
    'Prospetto Finanziario & Codice Tariffa',
    `${safeText(finanziariaLabel)}  |  Piano ${safeText(data.numeroRate)} rate`
  );

  const padX = MARGIN_X + 4.0;
  const innerW = CONTENT_W - 8.0; // 176mm
  const tariffW = 44;
  const metricsW = innerW - tariffW - 4.0; // 128mm

  // Top KPI Row: 3 sleek tiles (Prezzo Vendita | Importo da Finanziare | Importo Rata)
  const tileGap = 3.0;
  const tileW = (metricsW - tileGap * 2) / 3;
  const tileY = bodyStart + 3.4;
  const tileH = 13.5;

  const kpis: Array<{ label: string; value: string; accent?: boolean }> = [
    { label: 'PREZZO DI VENDITA', value: formatEuroPdf(data.prezzoVendita) },
    { label: 'IMPORTO DA FINANZIARE', value: formatEuroPdf(data.importoDaFinanziare) },
    { label: 'IMPORTO RATA MENSILE', value: formatEuroPdf(data.importoRata), accent: true },
  ];

  kpis.forEach((kpi, i) => {
    const tx = padX + i * (tileW + tileGap);
    if (kpi.accent) {
      doc.setFillColor(253, 242, 244);
      doc.setDrawColor(244, 194, 200);
    } else {
      doc.setFillColor(...SURFACE_SOFT);
      doc.setDrawColor(...BORDER_LIGHT);
    }
    doc.setLineWidth(0.28);
    doc.roundedRect(tx, tileY, tileW, tileH, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.9);
    doc.setTextColor(...(kpi.accent ? CRIMSON : SLATE_500));
    doc.text(kpi.label, tx + 2.8, tileY + 4.3);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.0);
    doc.setTextColor(...(kpi.accent ? CRIMSON : NAVY));
    doc.text(kpi.value, tx + 2.8, tileY + 10.6);
  });

  // Secondary Metrics Row (Società Finanziaria | Spese Istruttoria | Nr. Rate | T.A.N. %)
  const secY = tileY + tileH + 5.0;
  drawFieldCell(doc, padX + 1, secY, 44, 'Societa Finanziaria', safeText(finanziariaLabel), {
    highlight: true,
    size: 8.1,
  });
  drawFieldCell(doc, padX + 47, secY, 27, 'Spese Istruttoria', formatEuroPdf(data.speseIstruttoria));
  drawFieldCell(doc, padX + 76, secY, 25, 'Nr. Rate', safeText(data.numeroRate), {
    highlight: true,
    size: 8.6,
  });
  drawFieldCell(doc, padX + 103, secY, 24, 'T.A.N. %', formatPercentPdf(data.tanPercent), {
    highlight: true,
    size: 8.6,
  });

  // Right Executive Dark Navy CODICE TARIFFA Card
  const tariffX = padX + metricsW + 4.0;
  const tariffH = 26.2;
  doc.setFillColor(...NAVY);
  doc.roundedRect(tariffX, tileY, tariffW, tariffH, 1.8, 1.8, 'F');
  doc.setFillColor(...CRIMSON);
  doc.rect(tariffX, tileY, tariffW, 1.4, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(203, 213, 225);
  doc.text('CODICE TARIFFA', tariffX + tariffW / 2, tileY + 7.5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(255, 255, 255);
  const tariffTxt = clampToWidth(doc, (data.codiceTariffa || '-').toUpperCase(), tariffW - 4);
  doc.text(tariffTxt, tariffX + tariffW / 2, tileY + 17.5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.8);
  doc.setTextColor(203, 213, 225);
  const finShort = clampToWidth(doc, safeText(finanziariaLabel).toUpperCase(), tariffW - 4);
  doc.text(finShort, tariffX + tariffW / 2, tileY + 23.0, { align: 'center' });

  return startY + cardH + 4.2;
}

function drawSignaturesCard(doc: jsPDF, startY: number, data: FinancingIstruttoriaData): number {
  const isSocieta = data.tipologiaCliente === 'Società';
  const showGaranteCol = data.hasGarante;
  const cardH = 30.5;

  doc.setFillColor(...SURFACE_SOFT);
  doc.setDrawColor(...BORDER_LIGHT);
  doc.setLineWidth(0.32);
  doc.roundedRect(MARGIN_X, startY, CONTENT_W, cardH, 2, 2, 'FD');

  const cols = showGaranteCol ? 3 : 2;
  const padX = MARGIN_X + 5.0;
  const gap = 8.0;
  const colW = (CONTENT_W - 10.0 - gap * (cols - 1)) / cols;

  const drawSigBox = (index: number, heading: string, sublabel: string) => {
    const x = padX + index * (colW + gap);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(...NAVY);
    doc.text(safeText(heading).toUpperCase(), x, startY + 6.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(...SLATE_500);
    doc.text(clampToWidth(doc, sublabel, colW), x, startY + 10.2);

    // Signature line
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.3);
    doc.line(x, startY + 23.8, x + colW, startY + 23.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.0);
    doc.setTextColor(...SLATE_500);
    doc.text('Firma leggibile per conferma e veridicita dati', x, startY + 27.3);
  };

  if (isSocieta) {
    drawSigBox(
      0,
      'Timbro Societa e Firma Firmatario',
      `${data.firmatario.qualifica}: ${data.firmatario.cognomeNome.toUpperCase()}`
    );
  } else {
    drawSigBox(0, 'Firma del Richiedente', data.richiedente.cognomeNome.toUpperCase());
  }

  if (showGaranteCol) {
    drawSigBox(
      1,
      'Firma Fidejussore / Garante',
      `${data.garante.cognomeNome.toUpperCase()}${data.gradoParentelaGarante ? ` (${data.gradoParentelaGarante})` : ''}`
    );
    drawSigBox(
      2,
      'Consulente Vendita / E.D.V.',
      `${data.venditore.toUpperCase()} - ${data.concessionaria}`
    );
  } else {
    drawSigBox(
      1,
      'Consulente Vendita / E.D.V.',
      `${data.venditore.toUpperCase()} - ${data.concessionaria}`
    );
  }

  return startY + cardH;
}

function drawAllPageFooters(doc: jsPDF, data: FinancingIstruttoriaData) {
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...BORDER_LIGHT);
    doc.setLineWidth(0.25);
    doc.line(MARGIN_X, PAGE_H - 12, PAGE_W - MARGIN_X, PAGE_H - 12);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(...SLATE_500);
    doc.text(
      safeText(
        `${data.concessionaria}  |  Scheda Istruttoria Finanziamento  |  Venditore: ${data.venditore}`
      ),
      MARGIN_X,
      PAGE_H - 7.5
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...NAVY);
    doc.text(
      `Data ${formatDateIt(data.dataPratica)}  |  Pag. ${p} di ${totalPages}`,
      PAGE_W - MARGIN_X,
      PAGE_H - 7.5,
      { align: 'right' }
    );
  }
}

export function downloadFinancingIstruttoriaPdf(
  data: FinancingIstruttoriaData,
  meta?: FinancingIstruttoriaPdfMeta
): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const isSocieta = data.tipologiaCliente === 'Società';
  let cursorY = drawExecutiveHeader(doc, data, false, meta);

  const ensureSpace = (requiredH: number) => {
    if (cursorY + requiredH > FOOTER_SAFE_Y) {
      doc.addPage();
      cursorY = drawExecutiveHeader(doc, data, true, meta);
    }
  };

  let nextSection = 1;
  const nextSecStr = () => String(nextSection++).padStart(2, '0');

  // 1. Richiedente OR Società + Firmatario
  if (isSocieta) {
    cursorY = drawCompanyCards(doc, cursorY, data.societa, data.firmatario);
    nextSection = 3; // 01 & 02 already used by Società + Firmatario
  } else {
    cursorY = drawPersonCard(doc, cursorY, {
      sectionNum: nextSecStr(),
      title:
        data.tipologiaCliente === 'Ditta Individuale'
          ? 'Dati del Richiedente (Ditta Individuale)'
          : 'Dati del Richiedente',
      badge: data.tipologiaCliente,
      person: data.richiedente,
    });
  }

  // 2. Garante (only when present)
  if (data.hasGarante) {
    const hasGaranteEmp = Boolean(
      data.garante.datoreLavoro.trim() ||
        data.garante.datoreIndirizzo.trim() ||
        data.garante.datoreTelefono.trim()
    );
    ensureSpace(hasGaranteEmp ? 72 : 62);
    cursorY = drawPersonCard(doc, cursorY, {
      sectionNum: nextSecStr(),
      title: 'Dati Fidejussore / Garante',
      badge: data.gradoParentelaGarante ? `Grado Parentela: ${data.gradoParentelaGarante}` : undefined,
      person: data.garante,
    });
  }

  // 3. Veicolo Acquistato
  ensureSpace(27);
  cursorY = drawVehicleCard(doc, cursorY, nextSecStr(), data);

  // 4. Modalità Pagamento
  ensureSpace(data.modalitaPagamento === 'Sepa Rid Banca' ? 34 : 24);
  cursorY = drawPaymentCard(doc, cursorY, nextSecStr(), data);

  // 5. Prospetto Finanziario
  ensureSpace(45);
  cursorY = drawFinancialSummaryCard(doc, cursorY, nextSecStr(), data);

  // 6. Spazio Firme
  ensureSpace(32);
  drawSignaturesCard(doc, cursorY, data);

  // Page Footers with Page Count
  drawAllPageFooters(doc, data);

  // Download Filename
  const subjectName = isSocieta
    ? data.societa.ragioneSociale || 'Societa'
    : data.richiedente.cognomeNome || 'Cliente';
  const safeClient = safeText(subjectName)
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28);
  const safeDate = (data.dataPratica || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
  doc.save(`Istruttoria_Finanziamento_${safeClient}_${safeDate}.pdf`);
}
