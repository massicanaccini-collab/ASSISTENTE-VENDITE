import { jsPDF } from 'jspdf';
import {
  TRADE_IN_COMPANIES,
  TRADE_IN_PHOTO_SLOTS,
  TRADE_IN_VAT_DECLARATION_META,
  TRADE_IN_WORKSHOP_TEST_THRESHOLD,
} from '../constants/packages';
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
  doc.rect(0, 0, pageWidth, 21.5, 'F');
  doc.setFillColor(176, 0, 20);
  doc.rect(0, 21.5, pageWidth, 1.5, 'F');

  doc.setFillColor(22, 53, 107);
  doc.roundedRect(margin, 4.0, 13.5, 13.5, 2.2, 2.2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  if (isNuova4m) {
    doc.setFontSize(8.8);
    doc.text('4M', margin + 6.75, 12.8, { align: 'center' });
  } else {
    doc.setFontSize(10.2);
    doc.text('P', margin + 3.8, 13.2);
    doc.setFillColor(200, 16, 46);
    doc.rect(margin + 9.4, 7.0, 1.6, 7.6, 'F');
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.6);
  doc.text(safePdfText(companyTitle), margin + 17, 10.4);

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.text('Gruppo Palmucci | Prato - Pistoia - Firenze', margin + 17, 15.4);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.4);
  doc.text('CERTIFICATO UFFICIALE VALORE PERMUTA', pageWidth - margin, 10.4, { align: 'right' });

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.text(safePdfText(subtitleRight), pageWidth - margin, 15.4, { align: 'right' });

  return 25.5;
}

function drawFooter(doc: jsPDF, printDate: string, pageNum: number, totalPages: number): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(margin, pageHeight - 13.5, pageWidth - margin, pageHeight - 13.5);

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('Gruppo Palmucci - Gestione e Certificazione Permuta', margin, pageHeight - 9.4);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(6.7);
  doc.text(
    'Documento certificato dal Responsabile Usato. Valido solo con firma autografa del cliente e codice anti-manomissione integro.',
    margin,
    pageHeight - 5.8
  );

  doc.text(
    `Stampato il ${safePdfText(printDate)} | Pagina ${pageNum} di ${totalPages}`,
    pageWidth - margin,
    pageHeight - 9.4,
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

  // Car body matching SVG 600x260 proportions: front = left, rear = right, top = DX (Pass.), bottom = SX (Guida)
  const padX = 3.5;
  const padY = 4.5;
  const mapW = boxW - padX * 2;
  const mapH = boxH - padY * 2;
  const cx = boxX + padX;
  const cy = boxY + padY;

  // Wheels (4 dark bars)
  doc.setFillColor(51, 65, 85);
  doc.roundedRect(cx + mapW * 0.175, cy + mapH * 0.055, mapW * 0.145, mapH * 0.08, 1, 1, 'F');
  doc.roundedRect(cx + mapW * 0.695, cy + mapH * 0.055, mapW * 0.145, mapH * 0.08, 1, 1, 'F');
  doc.roundedRect(cx + mapW * 0.175, cy + mapH * 0.865, mapW * 0.145, mapH * 0.08, 1, 1, 'F');
  doc.roundedRect(cx + mapW * 0.695, cy + mapH * 0.865, mapW * 0.145, mapH * 0.08, 1, 1, 'F');

  // Outer vehicle body (matches SVG x=24..576 => 4%..96%, y=36..224 => 14%..86%)
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(71, 85, 105);
  doc.setLineWidth(0.45);
  doc.roundedRect(cx + mapW * 0.04, cy + mapH * 0.14, mapW * 0.92, mapH * 0.72, 5.5, 5.5, 'FD');

  // Cabin / Roof (matches SVG x=248..416 => 41%..69%, y=70..190 => 27%..73%)
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.roundedRect(cx + mapW * 0.41, cy + mapH * 0.27, mapW * 0.28, mapH * 0.46, 2.2, 2.2, 'FD');

  // Windshield & rear window seams
  doc.line(cx + mapW * 0.41, cy + mapH * 0.27, cx + mapW * 0.31, cy + mapH * 0.25);
  doc.line(cx + mapW * 0.41, cy + mapH * 0.73, cx + mapW * 0.31, cy + mapH * 0.75);
  doc.line(cx + mapW * 0.69, cy + mapH * 0.27, cx + mapW * 0.78, cy + mapH * 0.25);
  doc.line(cx + mapW * 0.69, cy + mapH * 0.73, cx + mapW * 0.78, cy + mapH * 0.75);

  // Bumper seams (front x=12%, rear x=88.5%)
  doc.setDrawColor(203, 213, 225);
  doc.line(cx + mapW * 0.12, cy + mapH * 0.26, cx + mapW * 0.12, cy + mapH * 0.74);
  doc.line(cx + mapW * 0.885, cy + mapH * 0.26, cx + mapW * 0.885, cy + mapH * 0.74);

  // Steering wheel marker on Front-Left (SX / bottom-left of cabin)
  doc.setDrawColor(11, 31, 66);
  doc.setLineWidth(0.35);
  doc.circle(cx + mapW * 0.445, cy + mapH * 0.615, 1.4, 'S');

  // Labels ANT / POST / DX / SX
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(5.2);
  doc.text('ANT', cx + 0.5, cy + mapH / 2 + 1.2);
  doc.text('POST', cx + mapW - 0.5, cy + mapH / 2 + 1.2, { align: 'right' });
  doc.text('DX (PASS.)', cx + mapW / 2, boxY + 3.2, { align: 'center' });
  doc.setTextColor(11, 31, 66);
  doc.text('SX (LATO GUIDA)', cx + mapW / 2, boxY + boxH - 1.3, { align: 'center' });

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
  includePhotos = false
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
  const isNuova4m = tradeIn.company === 'NUOVA 4M SRL';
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

  // License Plate & Certified Value Hero Plate (compact for guaranteed 1-page A4 fit with declarations & single signature)
  const heroBoxH = 23.0;
  doc.setFillColor(236, 253, 245);
  doc.setDrawColor(5, 150, 105);
  doc.setLineWidth(0.7);
  doc.roundedRect(margin, y, contentWidth, heroBoxH, 2.2, 2.2, 'FD');
  doc.setFillColor(5, 150, 105);
  doc.rect(margin, y, 3.5, heroBoxH, 'F');

  doc.setTextColor(6, 95, 70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.text(
    isNuova4m
      ? 'TARGA VEICOLO IN PERMUTA - CERTIFICAZIONE UFFICIALE NUOVA 4M S.R.L.'
      : 'TARGA VEICOLO IN PERMUTA - CERTIFICAZIONE UFFICIALE RESPONSABILE USATO',
    margin + 7.5,
    y + 4.8
  );

  const plateText = safePdfText((tradeIn.licensePlate || '-').trim().toUpperCase());
  doc.setTextColor(11, 31, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18.5);
  doc.text(plateText, margin + 7.5, y + 12.2);

  if (tradeIn.isForScrapping) {
    const plateWidth = doc.getTextWidth(plateText);
    const badgeX = Math.min(margin + 7.5 + plateWidth + 4.5, margin + contentWidth - 88);
    const badgeW = 36;
    const badgeH = 6.8;
    doc.setFillColor(176, 0, 20);
    doc.roundedRect(badgeX, y + 6.4, badgeW, badgeH, 1.4, 1.4, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.text('ROTTAMAZIONE', badgeX + badgeW / 2, y + 11.1, { align: 'center' });
  }

  doc.setTextColor(6, 95, 70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(`Valore certificato: ${formatEuro(tradeIn.certifiedValue)}`, margin + 7.5, y + 17.3);

  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.text(
    `Proposto venditore: ${formatEuro(tradeIn.proposedValue)} | Certificato da: ${safePdfText(tradeIn.certifiedByName || 'Responsabile Usato')}`,
    margin + 7.5,
    y + 21.1
  );

  // Anti-tamper code box on right
  doc.setTextColor(6, 95, 70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.2);
  doc.text('CODICE ANTI-MANOMISSIONE', margin + contentWidth - 4, y + 6.2, { align: 'right' });

  doc.setTextColor(11, 31, 66);
  doc.setFont('courier', 'bold');
  doc.setFontSize(11);
  doc.text(safePdfText(tradeIn.certificateCode), margin + contentWidth - 4, y + 12.2, {
    align: 'right',
  });

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.setFontSize(6.8);
  doc.text(formatDateTime(tradeIn.certifiedAt), margin + contentWidth - 4, y + 17.5, {
    align: 'right',
  });

  y += 25.0;

  // Section 1: Vehicle & Trade-In Details Grid (9 compact rows = 18 fields)
  doc.setFillColor(11, 31, 66);
  doc.rect(margin, y, contentWidth, 5.4, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text('01. DATI TRATTATIVA E SCHEDA TECNICA VEICOLO IN PERMUTA', margin + 3.2, y + 3.8);
  y += 5.4;

  const companyMeta = TRADE_IN_COMPANIES.find((c) => c.value === tradeIn.company);
  const specFlags = [
    tradeIn.isVgfReturn ? 'Rientro VGF' : null,
    tradeIn.isForScrapping ? 'ROTTAMAZIONE' : null,
  ]
    .filter(Boolean)
    .join(' | ');

  const effectiveEvalValue = tradeIn.certifiedValue ?? tradeIn.proposedValue;
  const logisticAndWorkshopParts = [
    `Carroattrezzi: ${tradeIn.requiresTowTruck ? 'SI' : 'NO'}`,
    effectiveEvalValue >= TRADE_IN_WORKSHOP_TEST_THRESHOLD || tradeIn.testedByWorkshopManager
      ? `Provata Resp. Officina: ${tradeIn.testedByWorkshopManager ? 'SI' : 'NO'}`
      : null,
  ].filter(Boolean);

  const floodedLabel =
    tradeIn.isFloodedVehicle === true
      ? 'SI - Veicolo alluvionato'
      : tradeIn.isFloodedVehicle === false
        ? 'NO - Dichiarazione integrata sotto'
        : 'Non specificato';

  const fields: Array<{ label: string; value: string; accent?: boolean }> = [
    { label: 'AZIENDA DEL GRUPPO', value: companyMeta?.label || tradeIn.company },
    { label: 'CONSULENTE VENDITE', value: tradeIn.sellerName },
    {
      label:
        tradeIn.customerType === 'AZIENDA'
          ? 'RAGIONE SOCIALE (AZIENDA)'
          : tradeIn.customerType === 'DITTA_INDIVIDUALE'
            ? 'CLIENTE (DITTA IND.)'
            : 'CLIENTE',
      value: tradeIn.customerName,
    },
    { label: 'VEICOLO ACQUISTATO', value: `${tradeIn.purchaseType} - ${tradeIn.purchasedModel}` },
    { label: 'MARCA E MODELLO PERMUTA', value: tradeIn.tradeInBrandModel, accent: true },
    {
      label: isNuova4m ? 'TARGA / COLORE VEICOLO' : 'TARGA VEICOLO',
      value: isNuova4m
        ? `${tradeIn.licensePlate.toUpperCase()} | Colore: ${tradeIn.tradeInColor || '-'}`
        : tradeIn.licensePlate.toUpperCase(),
      accent: true,
    },
    {
      label: 'IMMATRICOLAZIONE / SCAD. REVISIONE',
      value: `${formatItalianDate(tradeIn.registrationDate)} | Rev.: ${tradeIn.revisionExpiryDate ? formatItalianDate(tradeIn.revisionExpiryDate) : '-'}`,
    },
    { label: 'CHILOMETRAGGIO', value: `${formatItalianNumber(tradeIn.mileageKm, 0)} km` },
    { label: 'ALIMENTAZIONE E CAMBIO', value: tradeIn.fuelAndGearbox },
    { label: 'REGIME FISCALE IVA', value: tradeIn.vatRegime, accent: true },
    {
      label: 'INTESTATARIO PERMUTA',
      value:
        tradeIn.tradeInOwner.trim().toLowerCase() !== tradeIn.customerName.trim().toLowerCase()
          ? `${tradeIn.tradeInOwner} (diverso da acquirente)`
          : tradeIn.tradeInOwner,
    },
    {
      label: 'PNEUMATICI / DOPPIA CHIAVE',
      value: `Gomme ${tradeIn.tireConditionPercent}% | Doppia chiave: ${tradeIn.hasSpareKey ? 'SI' : 'NO'}`,
    },
    {
      label: 'VETTURA DA RIVENDERE A',
      value: tradeIn.resaleChannel || '-',
    },
    {
      label: 'DATA RIENTRO PREVISTO',
      value: tradeIn.expectedReturnDate ? formatItalianDate(tradeIn.expectedReturnDate) : '-',
    },
    {
      label: 'VETTURA ALLUVIONATA',
      value: floodedLabel,
      accent: tradeIn.isFloodedVehicle === true,
    },
    {
      label: 'RITIRO & VERIFICA OFFICINA',
      value: logisticAndWorkshopParts.join(' | '),
    },
    {
      label: 'CARATTERISTICHE SPECIALI',
      value: specFlags || 'Ritiro ordinario standard',
      accent: Boolean(tradeIn.isForScrapping),
    },
    { label: 'DOSSIER FOTOGRAFICO', value: `${tradeIn.photoCount} foto allegate` },
  ];

  const colW = contentWidth / 2;
  for (let i = 0; i < fields.length; i += 2) {
    const left = fields[i];
    const right = fields[i + 1];
    const rowH = 7.2;

    if (Math.floor(i / 2) % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowH, 'F');
    }
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.22);
    doc.rect(margin, y, colW, rowH, 'S');
    doc.rect(margin + colW, y, colW, rowH, 'S');

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(5.5);
    doc.text(safePdfText(left.label), margin + 2.5, y + 2.6);
    doc.setTextColor(left.accent ? 176 : 11, left.accent ? 0 : 31, left.accent ? 20 : 66);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.text(safePdfText(left.value).slice(0, 52), margin + 2.5, y + 5.8);

    if (right) {
      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.5);
      doc.text(safePdfText(right.label), margin + colW + 2.5, y + 2.6);
      doc.setTextColor(right.accent ? 176 : 11, right.accent ? 0 : 31, right.accent ? 20 : 66);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.4);
      doc.text(safePdfText(right.value).slice(0, 52), margin + colW + 2.5, y + 5.8);
    }
    y += rowH;
  }

  y += 2.4;

  // Section 2: Damage Map + Damage List (2 compact columns)
  doc.setFillColor(11, 31, 66);
  doc.rect(margin, y, contentWidth, 5.4, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text(
    `02. STATO CARROZZERIA E MAPPA DANNI (${tradeIn.damageMarkers.length} SEGNALAZIONI)`,
    margin + 3.2,
    y + 3.8
  );
  y += 6.4;

  const mapW = 68;
  const mapH = 30.5;
  drawVectorDamageMap(doc, tradeIn, margin, y, mapW, mapH);

  // Right side: Damage list + condition notes
  const rightX = margin + mapW + 4;
  const rightW = contentWidth - mapW - 4;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.28);
  doc.roundedRect(rightX, y, rightW, mapH, 1.8, 1.8, 'FD');

  doc.setTextColor(11, 31, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.text("ELENCO DANNI E NOTE STATO D'USO", rightX + 2.8, y + 4.1);

  let textY = y + 7.6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.5);
  doc.setTextColor(51, 65, 85);

  if (tradeIn.damageMarkers.length === 0) {
    doc.text('Nessun danno estetico marcato sulla sagoma veicolo.', rightX + 2.8, textY);
    textY += 3.6;
  } else {
    const shown = tradeIn.damageMarkers.slice(0, 4);
    shown.forEach((m, idx) => {
      doc.text(
        `${idx + 1}. [${safePdfText(m.type)}] ${safePdfText(m.zone)}`,
        rightX + 2.8,
        textY
      );
      textY += 3.2;
    });
    if (tradeIn.damageMarkers.length > 4) {
      doc.setFont('helvetica', 'italic');
      doc.text(`+ altri ${tradeIn.damageMarkers.length - 4} punti segnalati`, rightX + 2.8, textY);
      doc.setFont('helvetica', 'normal');
      textY += 3.2;
    }
  }

  if (tradeIn.conditionNotes) {
    const noteText = `Note perizia: ${safePdfText(tradeIn.conditionNotes)}`;
    const wrapped = doc.splitTextToSize(noteText, rightW - 5.6).slice(0, 2);
    doc.setTextColor(15, 23, 42);
    doc.text(wrapped, rightX + 2.8, Math.min(y + mapH - 6.8, textY + 0.8));
  }

  y += mapH + 2.2;

  // Manager Notes Strip (compact)
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.4);
  const managerNotesText =
    tradeIn.managerNotes.trim() ||
    'Valutazione confermata dal Responsabile Usato subordinata alla conformita del veicolo al momento del ritiro.';
  const managerLines = doc
    .splitTextToSize(safePdfText(managerNotesText), contentWidth - 6)
    .slice(0, 2);
  const managerBoxH = Math.max(10.5, 5.6 + managerLines.length * 3.0);
  doc.roundedRect(margin, y, contentWidth, managerBoxH, 1.8, 1.8, 'FD');

  doc.setTextColor(6, 95, 70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.text('NOTE E CONDIZIONI DI RITIRO - RESPONSABILE USATO', margin + 3, y + 3.9);

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.9);
  doc.text(managerLines, margin + 3, y + 7.6);

  y += managerBoxH + 2.4;

  // Section 3: Integrated Declarations (VAT Regime + Non-Flooded Vehicle when NO)
  const includeNonFloodedDeclaration = tradeIn.isFloodedVehicle === false;
  const vatMeta = TRADE_IN_VAT_DECLARATION_META[tradeIn.vatRegime];

  doc.setFillColor(11, 31, 66);
  doc.rect(margin, y, contentWidth, 5.4, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text(
    includeNonFloodedDeclaration
      ? '03. DICHIARAZIONI ALLEGATE: REGIME FISCALE IVA E VEICOLO NON ALLUVIONATO'
      : '03. DICHIARAZIONE ALLEGATA: REGIME FISCALE IVA',
    margin + 3.2,
    y + 3.8
  );
  y += 6.4;

  // 3A. VAT Regime Declaration Box
  const vatDeclText = safePdfText(
    `${vatMeta.declarationText} Veicolo oggetto di dichiarazione: ${tradeIn.tradeInBrandModel} - Targa ${tradeIn.licensePlate.toUpperCase()}.`
  );
  const vatLines = doc.splitTextToSize(vatDeclText, contentWidth - 6.5).slice(0, 4);
  const vatBoxH = Math.max(13.5, 6.2 + vatLines.length * 2.8);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, y, contentWidth, vatBoxH, 1.8, 1.8, 'FD');

  doc.setTextColor(11, 31, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.text(safePdfText(`[X] ALLEGATO A - DICHIARAZIONE IVA: ${vatMeta.boxLabel}`), margin + 3, y + 4.1);

  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.4);
  doc.text(vatLines, margin + 3, y + 7.5);
  y += vatBoxH + 1.8;

  // 3B. Non-Flooded Vehicle Declaration Box (ONLY when isFloodedVehicle === false)
  if (includeNonFloodedDeclaration) {
    const nonFloodedText = safePdfText(
      `Il sottoscritto cedente dichiara sotto la propria personale responsabilita che il veicolo ${tradeIn.tradeInBrandModel} targato ${tradeIn.licensePlate.toUpperCase()} NON e mai stato coinvolto in eventi alluvionali, esondazioni, allagamenti o immersioni in acqua e non presenta danni occulti o pregressi derivanti da acqua o umidita a organi meccanici, impianti elettrici/elettronici, interni o parti strutturali, manlevando la Concessionaria e assumendosi ogni responsabilita in caso di dichiarazione non veritiera.`
    );
    const floodLines = doc.splitTextToSize(nonFloodedText, contentWidth - 6.5).slice(0, 4);
    const floodBoxH = Math.max(13.5, 6.2 + floodLines.length * 2.8);

    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(16, 185, 129);
    doc.setLineWidth(0.32);
    doc.roundedRect(margin, y, contentWidth, floodBoxH, 1.8, 1.8, 'FD');

    doc.setTextColor(6, 95, 70);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text(
      '[X] ALLEGATO B - DICHIARAZIONE DI VEICOLO NON ALLUVIONATO (SCELTA: NO)',
      margin + 3,
      y + 4.1
    );

    doc.setTextColor(30, 41, 59);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.text(floodLines, margin + 3, y + 7.5);
    y += floodBoxH + 2.0;
  }

  // Section 4: Unified Legal Acceptance + Single Handwritten Customer Signature + Official Seal
  doc.setFillColor(11, 31, 66);
  doc.rect(margin, y, contentWidth, 5.4, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text(
    '04. ACCETTAZIONE UNIFICATA E FIRMA UNICA DEL CLIENTE (CERTIFICATO + DICHIARAZIONI)',
    margin + 3.2,
    y + 3.8
  );
  y += 6.4;

  const signedAttachmentsList = includeNonFloodedDeclaration
    ? `(1) il presente Certificato di Valutazione e Perizia Permuta (Cod. ${tradeIn.certificateCode}) con valore certificato e condizioni di ritiro; (2) l'Allegato A - Dichiarazione Regime Fiscale IVA (${tradeIn.vatRegime}); (3) l'Allegato B - Dichiarazione di Veicolo Non Alluvionato`
    : `(1) il presente Certificato di Valutazione e Perizia Permuta (Cod. ${tradeIn.certificateCode}) con valore certificato e condizioni di ritiro; (2) l'Allegato A - Dichiarazione Regime Fiscale IVA (${tradeIn.vatRegime})`;

  const acceptanceText =
    `Con l'unica firma autografa apposta in calce, il Cliente conferma la veridicita dei dati tecnici, del chilometraggio e dei danni indicati e sottoscrive integralmente, per presa visione e accettazione: ${signedAttachmentsList}, impegnandosi a consegnare il veicolo nelle medesime condizioni e dotazioni alla data prevista (salvo rivalutazione in caso di difformita, sinistri sopravvenuti o percorrenza eccedente).`;
  const acceptanceLines = doc.splitTextToSize(safePdfText(acceptanceText), contentWidth - 6.5).slice(0, 4);
  const acceptanceBoxH = Math.max(12.5, 3.8 + acceptanceLines.length * 2.85);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.28);
  doc.roundedRect(margin, y, contentWidth, acceptanceBoxH, 1.8, 1.8, 'FD');
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.4);
  doc.text(acceptanceLines, margin + 3, y + 3.9);

  y += acceptanceBoxH + 2.2;

  // Signatures Row (Left: Unified Single Handwritten Customer Signature | Right: Official Certification Seal)
  const sigBoxGap = 5;
  const sigBoxW = (contentWidth - sigBoxGap) / 2;
  const maxAvailableBottom = 281.5;
  const sigBoxH = Math.max(29, Math.min(36, maxAvailableBottom - y));

  const isDifferentOwner =
    tradeIn.tradeInOwner.trim().toLowerCase() !== tradeIn.customerName.trim().toLowerCase();

  // Left: Paper Handwritten Customer Signature (Single Unified Signature)
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.4);
  doc.roundedRect(margin, y, sigBoxW, sigBoxH, 2, 2, 'FD');

  doc.setTextColor(11, 31, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.text('FIRMA UNICA CLIENTE (CERTIFICATO + ALLEGATI)', margin + 3.2, y + 4.6);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(51, 65, 85);
  doc.setFontSize(6.8);
  doc.text(`Cliente: ${safePdfText(tradeIn.customerName).slice(0, 44)}`, margin + 3.2, y + 8.8);
  if (isDifferentOwner) {
    doc.text(
      `Intest. permuta: ${safePdfText(tradeIn.tradeInOwner).slice(0, 38)}`,
      margin + 3.2,
      y + 12.2
    );
  }

  doc.setTextColor(71, 85, 105);
  doc.setFontSize(6.7);
  doc.text(
    'Luogo e Data: ______________________________',
    margin + 3.2,
    y + (isDifferentOwner ? 16.0 : 13.8)
  );

  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  doc.line(margin + 5, y + sigBoxH - 5.8, margin + sigBoxW - 5, y + sigBoxH - 5.8);
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(6.2);
  doc.text(
    includeNonFloodedDeclaration
      ? 'Firma autografa unica (Certificato + IVA + Non Alluvionata)'
      : 'Firma autografa unica (Certificato + Dichiarazione IVA)',
    margin + sigBoxW / 2,
    y + sigBoxH - 2.3,
    { align: 'center' }
  );

  // Right: Responsabile Usato Official Certification Seal
  const rightSigX = margin + sigBoxW + sigBoxGap;
  doc.setFillColor(248, 253, 250);
  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.5);
  doc.roundedRect(rightSigX, y, sigBoxW, sigBoxH, 2, 2, 'FD');

  doc.setTextColor(6, 95, 70);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.text(
    isNuova4m
      ? 'CERTIFICAZIONE UFFICIALE NUOVA 4M S.R.L.'
      : 'CERTIFICAZIONE UFFICIALE RESPONSABILE USATO',
    rightSigX + 3.2,
    y + 4.6
  );

  doc.setTextColor(11, 31, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.text(safePdfText(tradeIn.certifiedByName || 'Responsabile Usato'), rightSigX + 3.2, y + 9.8);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(51, 65, 85);
  doc.setFontSize(6.9);
  doc.text(`Valore certificato: ${formatEuro(tradeIn.certifiedValue)}`, rightSigX + 3.2, y + 14.2);
  doc.text(`Data/Ora rilascio: ${formatDateTime(tradeIn.certifiedAt)}`, rightSigX + 3.2, y + 18.0);

  doc.setFillColor(11, 31, 66);
  doc.roundedRect(rightSigX + 3.2, y + sigBoxH - 8.2, sigBoxW - 6.4, 5.8, 1.5, 1.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('courier', 'bold');
  doc.setFontSize(7.6);
  doc.text(
    `CODICE VALIDATO: ${safePdfText(tradeIn.certificateCode)}`,
    rightSigX + sigBoxW / 2,
    y + sigBoxH - 4.3,
    { align: 'center' }
  );

  // Page 2: Photographic Dossier (if requested and photos exist)
  const photoItems = includePhotos && photos
    ? TRADE_IN_PHOTO_SLOTS.filter((slot) => Boolean(photos[slot.key])).map((slot) => ({
        slot,
        dataUrl: photos[slot.key] as string,
      }))
    : [];

  if (photoItems.length > 0) {
    const cols = 3;
    const rowsPerPage = 3;
    const perPage = cols * rowsPerPage;
    const gapX = 5;
    const gapY = 6;
    const cellW = (contentWidth - gapX * (cols - 1)) / cols;
    const imgH = 44;
    const cellH = imgH + 9;

    for (let offset = 0; offset < photoItems.length; offset += perPage) {
      const pageChunk = photoItems.slice(offset, offset + perPage);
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

      pageChunk.forEach((item, idx) => {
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
