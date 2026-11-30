import { jsPDF } from 'jspdf';
import { TRADE_IN_COMPANIES, TRADE_IN_PHOTO_SLOTS } from '../constants/packages';
import type { TradeInDoc, TradeInPhotoSlotKey } from '../types';
import { formatEuro, formatItalianNumber } from './currency';

function safePdfText(input: string | undefined | null): string {
  if (!input) return '-';
  return String(input)
    .replace(/\s{2,}/g, ' ')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/·/g, '|')
    .replace(/[^\x20-\x7E\xA0-\xFF€]/g, '')
    .trim();
}

function sanitizeFilenamePart(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
}

function formatDateTime(ts: unknown): string {
  if (!ts) return '-';
  try {
    if (typeof (ts as { toDate?: () => Date }).toDate === 'function') {
      return (ts as { toDate: () => Date }).toDate().toLocaleString('it-IT', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    if (typeof ts === 'string' || typeof ts === 'number') {
      const d = new Date(ts);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleString('it-IT', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
      }
    }
  } catch {
    return '-';
  }
  return '-';
}

function formatItalianDate(iso: string): string {
  if (!iso || iso.length !== 10) return iso || '-';
  const [y, m, d] = iso.split('-');
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}

function drawHeader(doc: jsPDF, tradeIn: TradeInDoc, subtitleRight: string): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const companyMeta = TRADE_IN_COMPANIES.find((c) => c.value === tradeIn.company);
  const companyTitle = (companyMeta?.label || tradeIn.company).toUpperCase();
  const isNuova4m = tradeIn.company === 'NUOVA 4M SRL';

  doc.setFillColor(11, 31, 66);
  doc.rect(0, 0, pageWidth, 27, 'F');
  doc.setFillColor(176, 0, 20);
  doc.rect(0, 27, pageWidth, 1.8, 'F');

  doc.setFillColor(22, 53, 107);
  doc.roundedRect(margin, 5.5, 15, 15, 2.5, 2.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  if (isNuova4m) {
    doc.setFontSize(9.5);
    doc.text('4M', margin + 7.5, 15.2, { align: 'center' });
  } else {
    doc.setFontSize(11);
    doc.text('P', margin + 4.3, 15.7);
    doc.setFillColor(200, 16, 46);
    doc.rect(margin + 10.5, 8.7, 1.8, 8.6, 'F');
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.text(safePdfText(companyTitle), margin + 19, 12.6);

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text('Gruppo Palmucci | Prato - Pistoia - Firenze', margin + 19, 18.2);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('CERTIFICATO UFFICIALE VALORE PERMUTA', pageWidth - margin, 12.5, { align: 'right' });

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text(safePdfText(subtitleRight), pageWidth - margin, 18.2, { align: 'right' });

  return 34;
}

function drawFooter(doc: jsPDF, printDate: string, pageNum: number, totalPages: number): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(margin, pageHeight - 16, pageWidth - margin, pageHeight - 16);

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text('Gruppo Palmucci - Gestione e Certificazione Permuta', margin, pageHeight - 11.4);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(7);
  doc.text(
    'Documento interno certificato dal Responsabile Usato. Vietata la manomissione o la modifica manuale.',
    margin,
    pageHeight - 7.5
  );

  doc.text(
    `Stampato il ${safePdfText(printDate)} | Pagina ${pageNum} di ${totalPages}`,
    pageWidth - margin,
    pageHeight - 11.4,
    { align: 'right' }
  );
}

/**
 * Draws a crisp vectorial top-down car silhouette inside the given box and plots all damage markers.
 */
function drawVectorDamageMap(
  doc: jsPDF,
  tradeIn: TradeInDoc,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number
): void {
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(boxX, boxY, boxW, boxH, 2, 2, 'FD');

  // Car body centered inside the box (horizontal orientation matching SVG: front = left, rear = right)
  const padX = 5;
  const padY = 5;
  const mapW = boxW - padX * 2;
  const mapH = boxH - padY * 2;
  const cx = boxX + padX;
  const cy = boxY + padY;

  // Outer vehicle body
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.45);
  doc.roundedRect(cx + mapW * 0.06, cy + mapH * 0.14, mapW * 0.88, mapH * 0.72, 6, 6, 'FD');

  // Cabin / Roof
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.roundedRect(cx + mapW * 0.30, cy + mapH * 0.24, mapW * 0.42, mapH * 0.52, 3, 3, 'FD');

  // Windshield & rear window guide lines
  doc.line(cx + mapW * 0.30, cy + mapH * 0.24, cx + mapW * 0.22, cy + mapH * 0.19);
  doc.line(cx + mapW * 0.30, cy + mapH * 0.76, cx + mapW * 0.22, cy + mapH * 0.81);
  doc.line(cx + mapW * 0.72, cy + mapH * 0.24, cx + mapW * 0.80, cy + mapH * 0.20);
  doc.line(cx + mapW * 0.72, cy + mapH * 0.76, cx + mapW * 0.80, cy + mapH * 0.80);

  // Wheels (4 dark bars)
  doc.setFillColor(51, 65, 85);
  doc.roundedRect(cx + mapW * 0.18, cy + mapH * 0.08, mapW * 0.15, mapH * 0.07, 1, 1, 'F');
  doc.roundedRect(cx + mapW * 0.67, cy + mapH * 0.08, mapW * 0.15, mapH * 0.07, 1, 1, 'F');
  doc.roundedRect(cx + mapW * 0.18, cy + mapH * 0.85, mapW * 0.15, mapH * 0.07, 1, 1, 'F');
  doc.roundedRect(cx + mapW * 0.67, cy + mapH * 0.85, mapW * 0.15, mapH * 0.07, 1, 1, 'F');

  // Labels ANT / POST
  doc.setTextColor(148, 163, 184);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6);
  doc.text('ANT', cx + 1.5, cy + mapH / 2 + 1.5);
  doc.text('POST', cx + mapW - 1.5, cy + mapH / 2 + 1.5, { align: 'right' });

  // Plot damage markers
  tradeIn.damageMarkers.forEach((marker, idx) => {
    const mx = cx + (Math.max(0, Math.min(100, marker.x)) / 100) * mapW;
    const my = cy + (Math.max(0, Math.min(100, marker.y)) / 100) * mapH;
    if (marker.type === 'Ammaccatura') {
      doc.setFillColor(217, 119, 6);
    } else if (marker.type === 'Graffio') {
      doc.setFillColor(37, 99, 235);
    } else {
      doc.setFillColor(176, 0, 20);
    }
    doc.setDrawColor(255, 255, 255);
    doc.setLineWidth(0.35);
    doc.circle(mx, my, 2.2, 'FD');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.5);
    doc.text(String(idx + 1), mx, my + 1.1, { align: 'center' });
  });
}

export async function downloadTradeInCertificatePdf(
  tradeIn: TradeInDoc,
  photos?: Partial<Record<TradeInPhotoSlotKey, string>>,
  includePhotos = true
): Promise<void> {
  // STRICT COMPLIANCE GUARD: PDF certificate can ONLY be generated after official Resp. Usato certification and while NOT frozen.
  if (tradeIn.status !== 'CERTIFICATO' || !tradeIn.certificateCode || tradeIn.certifiedValue === null) {
    throw new Error(
      'Stampa bloccata: il certificato di permuta può essere stampato solo ed esclusivamente dopo la certificazione del Responsabile Usato.'
    );
  }
  if (tradeIn.isFrozen) {
    throw new Error(
      'Pratica congelata dalla Direzione: impossibile stampare il certificato fino allo sblocco da parte del Titolare.'
    );
  }

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const printDate = new Date().toLocaleDateString('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  let y = drawHeader(
    doc,
    tradeIn,
    `Codice: ${tradeIn.certificateCode} | Certificato il ${formatDateTime(tradeIn.certifiedAt)}`
  );

  // Certified Value Hero Plate
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(5, 150, 105);
  doc.setLineWidth(0.8);
  doc.roundedRect(margin, y, contentWidth, 31, 3, 3, 'FD');
  doc.setFillColor(5, 150, 105);
  doc.rect(margin, y, 4, 31, 'F');

  doc.setTextColor(6, 95, 70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('VALORE PERMUTA CERTIFICATO UFFICIALMENTE DAL RESPONSABILE USATO', margin + 9, y + 7.5);

  doc.setTextColor(11, 31, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(23);
  doc.text(formatEuro(tradeIn.certifiedValue), margin + 9, y + 19.2);

  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(
    `Valore proposto venditore: ${formatEuro(tradeIn.proposedValue)} | Certificato da: ${safePdfText(tradeIn.certifiedByName || 'Responsabile Usato')}`,
    margin + 9,
    y + 26.8
  );

  // Anti-tamper code box on right
  doc.setTextColor(6, 95, 70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('CODICE ANTI-MANOMISSIONE', margin + contentWidth - 5, y + 8.5, { align: 'right' });

  doc.setTextColor(11, 31, 66);
  doc.setFont('courier', 'bold');
  doc.setFontSize(12);
  doc.text(safePdfText(tradeIn.certificateCode), margin + contentWidth - 5, y + 15.5, {
    align: 'right',
  });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.setFontSize(7.5);
  doc.text(formatDateTime(tradeIn.certifiedAt), margin + contentWidth - 5, y + 22, {
    align: 'right',
  });

  y += 35;

  // Section 1: Vehicle & Trade-In Details Grid
  doc.setFillColor(11, 31, 66);
  doc.rect(margin, y, contentWidth, 7, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('01. DATI TRATTATIVA E SCHEDA TECNICA VEICOLO IN PERMUTA', margin + 4, y + 4.8);
  y += 7;

  const companyMeta = TRADE_IN_COMPANIES.find((c) => c.value === tradeIn.company);
  const specFlags = [
    tradeIn.isVgfReturn ? 'Rientro VGF' : null,
    tradeIn.isForScrapping ? 'ROTTAMAZIONE' : null,
  ]
    .filter(Boolean)
    .join(' | ');

  const fields: Array<{ label: string; value: string; accent?: boolean }> = [
    { label: 'AZIENDA DEL GRUPPO', value: companyMeta?.label || tradeIn.company },
    { label: 'CONSULENTE VENDITE', value: tradeIn.sellerName },
    { label: 'CLIENTE', value: tradeIn.customerName },
    { label: 'VEICOLO ACQUISTATO', value: `${tradeIn.purchaseType} - ${tradeIn.purchasedModel}` },
    { label: 'MARCA E MODELLO PERMUTA', value: tradeIn.tradeInBrandModel, accent: true },
    { label: 'TARGA VEICOLO', value: tradeIn.licensePlate.toUpperCase(), accent: true },
    {
      label: 'DATA IMMATRICOLAZIONE',
      value: `${formatItalianDate(tradeIn.registrationDate)} (Anno ${tradeIn.registrationYear})`,
    },
    { label: 'CHILOMETRAGGIO', value: `${formatItalianNumber(tradeIn.mileageKm, 0)} km` },
    { label: 'ALIMENTAZIONE E CAMBIO', value: tradeIn.fuelAndGearbox },
    { label: 'REGIME FISCALE IVA', value: tradeIn.vatRegime },
    { label: 'INTESTATARIO PERMUTA', value: tradeIn.tradeInOwner },
    {
      label: 'PNEUMATICI / DOPPIA CHIAVE',
      value: `Stato gomme ${tradeIn.tireConditionPercent}% | Doppia chiave: ${tradeIn.hasSpareKey ? 'SI' : 'NO'}`,
    },
    { label: 'CARATTERISTICHE SPECIALI', value: specFlags || 'Ritiro ordinario standard' },
    { label: 'DOSSIER FOTOGRAFICO', value: `${tradeIn.photoCount} / 9 foto allegate` },
  ];

  const colW = contentWidth / 2;
  for (let i = 0; i < fields.length; i += 2) {
    const left = fields[i];
    const right = fields[i + 1];
    const rowH = 10.6;

    if (Math.floor(i / 2) % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowH, 'F');
    }
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.rect(margin, y, colW, rowH, 'S');
    doc.rect(margin + colW, y, colW, rowH, 'S');

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text(safePdfText(left.label), margin + 3, y + 3.8);
    doc.setTextColor(left.accent ? 176 : 11, left.accent ? 0 : 31, left.accent ? 20 : 66);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(safePdfText(left.value).slice(0, 48), margin + 3, y + 8.4);

    if (right) {
      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.text(safePdfText(right.label), margin + colW + 3, y + 3.8);
      doc.setTextColor(right.accent ? 176 : 11, right.accent ? 0 : 31, right.accent ? 20 : 66);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text(safePdfText(right.value).slice(0, 48), margin + colW + 3, y + 8.4);
    }
    y += rowH;
  }

  y += 4;

  // Section 2: Damage Map + Damage List (2 columns)
  doc.setFillColor(11, 31, 66);
  doc.rect(margin, y, contentWidth, 7, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(
    `02. STATO CARROZZERIA E MAPPA DANNI (${tradeIn.damageMarkers.length} SEGNALAZIONI)`,
    margin + 4,
    y + 4.8
  );
  y += 9;

  const mapW = 76;
  const mapH = 44;
  drawVectorDamageMap(doc, tradeIn, margin, y, mapW, mapH);

  // Right side: Damage list + condition notes
  const rightX = margin + mapW + 5;
  const rightW = contentWidth - mapW - 5;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(rightX, y, rightW, mapH, 2, 2, 'FD');

  doc.setTextColor(11, 31, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.text('ELENCO DANNI E NOTE STATO D\'USO', rightX + 3.5, y + 5.2);

  let textY = y + 9.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(51, 65, 85);

  if (tradeIn.damageMarkers.length === 0) {
    doc.text('Nessun danno estetico marcato sulla sagoma veicolo.', rightX + 3.5, textY);
    textY += 5;
  } else {
    const shown = tradeIn.damageMarkers.slice(0, 6);
    shown.forEach((m, idx) => {
      doc.text(
        `${idx + 1}. [${safePdfText(m.type)}] ${safePdfText(m.zone)}`,
        rightX + 3.5,
        textY
      );
      textY += 3.9;
    });
    if (tradeIn.damageMarkers.length > 6) {
      doc.setFont('helvetica', 'italic');
      doc.text(`+ altri ${tradeIn.damageMarkers.length - 6} punti segnalati`, rightX + 3.5, textY);
      doc.setFont('helvetica', 'normal');
      textY += 3.9;
    }
  }

  if (tradeIn.conditionNotes) {
    const noteText = `Note perizia: ${safePdfText(tradeIn.conditionNotes)}`;
    const wrapped = doc.splitTextToSize(noteText, rightW - 7).slice(0, 4);
    doc.setTextColor(15, 23, 42);
    doc.text(wrapped, rightX + 3.5, Math.min(y + mapH - 12, textY + 1.5));
  }

  y += mapH + 5;

  // Section 3: Manager Notes (Responsabile Usato)
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.45);
  const managerNotesText =
    tradeIn.managerNotes.trim() ||
    'Valutazione confermata dal Responsabile Usato subordinata alla conformità del veicolo al momento del ritiro.';
  const managerLines = doc.splitTextToSize(safePdfText(managerNotesText), contentWidth - 8).slice(0, 4);
  const managerBoxH = Math.max(17, 9 + managerLines.length * 4);
  doc.roundedRect(margin, y, contentWidth, managerBoxH, 2, 2, 'FD');

  doc.setTextColor(6, 95, 70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text('NOTE E CONDIZIONI DI RITIRO — RESPONSABILE USATO', margin + 4, y + 5.5);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(managerLines, margin + 4, y + 10.5);

  y += managerBoxH + 5;

  // Section 4: Signatures (Customer + Official Certification Seal)
  const sigBoxGap = 6;
  const sigBoxW = (contentWidth - sigBoxGap) / 2;
  const sigBoxH = 34;

  // Left: Customer Signature
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, sigBoxW, sigBoxH, 2, 2, 'FD');
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('FIRMA CLIENTE PER PRESA VISIONE STATO D\'USO', margin + 3.5, y + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(51, 65, 85);
  doc.setFontSize(7.5);
  doc.text(`Cliente: ${safePdfText(tradeIn.customerName)}`, margin + 3.5, y + 10.2);

  if (tradeIn.customerSignature) {
    try {
      const imgType = tradeIn.customerSignature.includes('image/jpeg') ? 'JPEG' : 'PNG';
      doc.addImage(tradeIn.customerSignature, imgType, margin + 6, y + 12.5, sigBoxW - 12, 18);
    } catch {
      doc.setTextColor(148, 163, 184);
      doc.text('Firma acquisita digitalmente', margin + sigBoxW / 2, y + 22, { align: 'center' });
    }
  } else {
    doc.setDrawColor(203, 213, 225);
    doc.line(margin + 6, y + 28, margin + sigBoxW - 6, y + 28);
    doc.setTextColor(148, 163, 184);
    doc.setFontSize(7);
    doc.text('Firma autografa cliente', margin + sigBoxW / 2, y + 31.8, { align: 'center' });
  }

  // Right: Responsabile Usato Official Certification Seal
  const rightSigX = margin + sigBoxW + sigBoxGap;
  doc.setFillColor(248, 253, 250);
  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.5);
  doc.roundedRect(rightSigX, y, sigBoxW, sigBoxH, 2, 2, 'FD');

  doc.setTextColor(6, 95, 70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text('CERTIFICAZIONE UFFICIALE RESPONSABILE USATO', rightSigX + 3.5, y + 5.5);

  doc.setTextColor(11, 31, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(safePdfText(tradeIn.certifiedByName || 'Responsabile Usato'), rightSigX + 3.5, y + 12.2);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(51, 65, 85);
  doc.setFontSize(7.6);
  doc.text(`Valore certificato: ${formatEuro(tradeIn.certifiedValue)}`, rightSigX + 3.5, y + 17.5);
  doc.text(`Data/Ora rilascio: ${formatDateTime(tradeIn.certifiedAt)}`, rightSigX + 3.5, y + 22.3);

  doc.setFillColor(11, 31, 66);
  doc.roundedRect(rightSigX + 3.5, y + 25.2, sigBoxW - 7, 6.2, 1.5, 1.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('courier', 'bold');
  doc.setFontSize(8.2);
  doc.text(`CODICE VALIDATO: ${safePdfText(tradeIn.certificateCode)}`, rightSigX + sigBoxW / 2, y + 29.4, {
    align: 'center',
  });

  // Page 2: Photographic Dossier (if requested and photos exist)
  const photoItems = includePhotos && photos
    ? TRADE_IN_PHOTO_SLOTS.filter((slot) => Boolean(photos[slot.key])).map((slot) => ({
        slot,
        dataUrl: photos[slot.key] as string,
      }))
    : [];

  if (photoItems.length > 0) {
    doc.addPage();
    let py = drawHeader(
      doc,
      tradeIn,
      `Allegato Fotografico (${photoItems.length} foto) | ${tradeIn.certificateCode}`
    );

    doc.setFillColor(11, 31, 66);
    doc.rect(margin, py, contentWidth, 7, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(
      `ALLEGATO FOTOGRAFICO PERIZIA — ${safePdfText(tradeIn.tradeInBrandModel)} (${safePdfText(tradeIn.licensePlate.toUpperCase())})`,
      margin + 4,
      py + 4.8
    );
    py += 11;

    const cols = 3;
    const gapX = 5;
    const gapY = 6;
    const cellW = (contentWidth - gapX * (cols - 1)) / cols;
    const imgH = 44;
    const cellH = imgH + 9;

    photoItems.forEach((item, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = margin + col * (cellW + gapX);
      const cy = py + row * (cellH + gapY);

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.35);
      doc.roundedRect(x, cy, cellW, cellH, 2, 2, 'FD');

      try {
        const format = item.dataUrl.includes('image/png') ? 'PNG' : 'JPEG';
        doc.addImage(item.dataUrl, format, x + 1.5, cy + 1.5, cellW - 3, imgH - 2);
      } catch {
        doc.setTextColor(148, 163, 184);
        doc.setFontSize(7);
        doc.text('Anteprima non disponibile', x + cellW / 2, cy + imgH / 2, { align: 'center' });
      }

      doc.setTextColor(11, 31, 66);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.text(safePdfText(item.slot.label.toUpperCase()), x + cellW / 2, cy + imgH + 5.2, {
        align: 'center',
      });
    });
  }

  // Stamp footers on all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    drawFooter(doc, printDate, p, totalPages);
  }

  const slug = sanitizeFilenamePart(`${tradeIn.certificateCode}_${tradeIn.licensePlate}`);
  doc.save(`Certificato_Permuta_${slug}.pdf`);
}
