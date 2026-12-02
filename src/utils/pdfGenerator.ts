import { jsPDF } from 'jspdf';
import type { FinanziariaKey } from '../components/BrandLogos';
import { getSuiteCompanyMeta } from '../constants/packages';
import type { BuybackPactData, UsedAgeTier, VgfRequestDoc } from '../types';
import { appendBuybackPactPagesToDoc, stampBuybackFooters } from './buybackPdfGenerator';
import { computeVgfKmTotali, formatEuro, formatItalianNumber } from './currency';

const PARTNER_LOGO_PATHS: Partial<Record<FinanziariaKey, string>> = {
  stellantis: '/assets/aistudio/image_51023467.png',
  'deutsche-bank': '/assets/aistudio/image_7dcf456d.png',
  avvera: '/assets/aistudio/image_131a2980.png',
  insidea: '/assets/aistudio/image_3d8fa1ef.png',
  agos: '/assets/aistudio/image_9a16ad53.png',
  compass: '/assets/aistudio/image_946c8f5a.png',
  findomestic: '/assets/aistudio/image_ca16f6a5.png',
};

function safePdfText(input: string | undefined | null): string {
  if (!input) return '-';
  return String(input)
    .replace(/\s{2,}/g, ' ')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/·/g, '|')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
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

function loadImageAsPngDataUrl(
  src: string
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        if (!ctx || canvas.width === 0 || canvas.height === 0) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          width: canvas.width,
          height: canvas.height,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawCorporateHeader(
  doc: jsPDF,
  documentTitle: string,
  subtitleRight: string,
  dealershipName?: string
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const resolvedCompany = (dealershipName || 'Dott. M. Palmucci S.p.A.').trim();
  const isNuova4m = resolvedCompany.toUpperCase().includes('4M');

  // Navy header plate
  doc.setFillColor(11, 31, 66);
  doc.rect(0, 0, pageWidth, 28, 'F');

  // Crimson bottom rule
  doc.setFillColor(176, 0, 20);
  doc.rect(0, 28, pageWidth, 1.8, 'F');

  // Crisp corporate emblem box on left
  doc.setFillColor(22, 53, 107);
  doc.roundedRect(margin, 6, 15, 15, 2.5, 2.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  if (isNuova4m) {
    doc.setFontSize(9.5);
    doc.text('4M', margin + 7.5, 15.8, { align: 'center' });
  } else {
    doc.setFontSize(11);
    doc.text('P', margin + 4.3, 16.2);
    doc.setFillColor(200, 16, 46);
    doc.rect(margin + 10.5, 9.2, 1.8, 8.6, 'F');
  }

  // Corporate name
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(
    safePdfText(isNuova4m ? 'NUOVA 4M S.R.L.' : resolvedCompany.toUpperCase()),
    margin + 19,
    13.2
  );

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(
    isNuova4m
      ? 'Gruppo Palmucci | Portale Finanziamenti'
      : 'Gruppo Palmucci | Prato - Pistoia - Firenze',
    margin + 19,
    18.8
  );

  // Right document title & date
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(safePdfText(documentTitle), pageWidth - margin, 12.8, { align: 'right' });

  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.text(safePdfText(subtitleRight), pageWidth - margin, 18.8, { align: 'right' });

  return 37;
}

function drawFooter(doc: jsPDF, printDate: string) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(margin, pageHeight - 17, pageWidth - margin, pageHeight - 17);

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.text(
    'Created by Massimiliano Canaccini - F&I Manager Gruppo Palmucci',
    margin,
    pageHeight - 12.2
  );
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(7.2);
  doc.text(
    'Ad uso esclusivamente interno - Materiale riservato, vietata la riproduzione e la divulgazione a terzi.',
    margin,
    pageHeight - 8.2
  );
  doc.text(`Generato il ${safePdfText(printDate)}`, pageWidth - margin, pageHeight - 12.2, {
    align: 'right',
  });
}

export interface UsedVehicleTypePdfParams {
  dealershipName?: string;
  tier: UsedAgeTier;
  tierRuleShort: string;
  tierRuleLong: string;
  plate: string;
  registrationDateFormatted: string;
  referenceDateFormatted: string;
  ageLabel: string;
  periodLabel: string;
  printDate: string;
}

export async function downloadUsedVehicleTypePdf(params: UsedVehicleTypePdfParams): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  let y = drawCorporateHeader(
    doc,
    "SCHEDA TIPO VEICOLO D'OCCASIONE",
    `Data: ${params.printDate} | Listino ${params.periodLabel}`,
    params.dealershipName
  );

  // Prominent Assigned Tier Card
  doc.setFillColor(241, 245, 249);
  doc.setDrawColor(11, 31, 66);
  doc.setLineWidth(0.8);
  doc.roundedRect(margin, y, contentWidth, 38, 3, 3, 'FD');

  // Left vertical accent stripe
  doc.setFillColor(176, 0, 20);
  doc.rect(margin, y, 3, 38, 'F');

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text("TIPOLOGIA USATO ASSEGNATA (OBBLIGATORIA)", margin + 8, y + 9);

  doc.setTextColor(11, 31, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(24);
  doc.text(safePdfText(params.tier), margin + 8, y + 21);

  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const ruleLines = doc.splitTextToSize(safePdfText(params.tierRuleLong), contentWidth - 65);
  doc.text(ruleLines, margin + 8, y + 28.5);

  // Plate box on right
  if (params.plate) {
    const plateBoxW = 48;
    const plateBoxX = margin + contentWidth - plateBoxW - 6;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(11, 31, 66);
    doc.setLineWidth(0.6);
    doc.roundedRect(plateBoxX, y + 7, plateBoxW, 24, 2.5, 2.5, 'FD');

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('TARGA VEICOLO', plateBoxX + plateBoxW / 2, y + 13.5, { align: 'center' });

    doc.setTextColor(11, 31, 66);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text(safePdfText(params.plate), plateBoxX + plateBoxW / 2, y + 23.5, { align: 'center' });
  }

  y += 46;

  // 2x2 Vehicle Verification Details
  const cardGap = 5;
  const cardW = (contentWidth - cardGap) / 2;
  const cardH = 22;

  const infoItems: Array<{ label: string; value: string }> = [
    { label: 'TARGA VEICOLO', value: params.plate || 'Non indicata' },
    { label: 'DATA DI IMMATRICOLAZIONE', value: params.registrationDateFormatted || 'Non indicata' },
    { label: 'DATA VERIFICA / CALCOLO', value: params.referenceDateFormatted || params.printDate },
    { label: "ANZIANITA' CALCOLATA", value: params.ageLabel || params.tierRuleShort },
  ];

  infoItems.forEach((item, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = margin + col * (cardW + cardGap);
    const cy = y + row * (cardH + cardGap);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.roundedRect(x, cy, cardW, cardH, 2.5, 2.5, 'FD');

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(safePdfText(item.label), x + 5, cy + 7.5);

    doc.setTextColor(11, 31, 66);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.text(safePdfText(item.value), x + 5, cy + 16);
  });

  y += 2 * (cardH + cardGap) + 6;

  // Mandatory Dealership Rule Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.4);
  doc.roundedRect(margin, y, contentWidth, 24, 2.5, 2.5, 'FD');

  doc.setTextColor(11, 31, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('REGOLA OPERATIVA CONCESSIONARIA', margin + 5, y + 8);

  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  const complianceText = safePdfText(
    `In base alla data di immatricolazione rilevata rispetto alla data odierna (${params.referenceDateFormatted || params.printDate}), la presente vettura deve essere gestita esclusivamente nella fascia ${params.tier} (${params.tierRuleShort}).`
  );
  doc.text(doc.splitTextToSize(complianceText, contentWidth - 10), margin + 5, y + 14.2);

  y += 38;

  // Signature lines
  const sigW = (contentWidth - 16) / 2;
  doc.setDrawColor(148, 163, 184);
  doc.setLineWidth(0.35);
  doc.line(margin, y + 14, margin + sigW, y + 14);
  doc.line(margin + sigW + 16, y + 14, margin + contentWidth, y + 14);

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text('Firma Consulente Vendite', margin, y + 19);
  doc.text('Visto Direzione F&I', margin + sigW + 16, y + 19);

  drawFooter(doc, params.printDate);

  const plateSlug = params.plate ? `_${sanitizeFilenamePart(params.plate)}` : '';
  doc.save(`Tipo_Veicolo_${params.tier}${plateSlug}.pdf`);
}

export interface TariffPdfParams {
  dealershipName?: string;
  departmentLabel: string;
  headline: string;
  subheadline: string;
  extraMeta?: string;
  periodLabel: string;
  printDate: string;
  contractBadge: string;
  providerKey: FinanziariaKey;
  providerLabel: string;
  voucher: { amount: number; label: string } | null;
  requiresBuybackPact?: boolean;
  fields: Array<{ label: string; value: string }>;
  fileNameBase: string;
}

export async function downloadTariffPdf(params: TariffPdfParams): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  let y = drawCorporateHeader(
    doc,
    'SCHEDA TARIFFA FINANZIAMENTO',
    `Data: ${params.printDate} | Periodo: ${params.periodLabel}`,
    params.dealershipName
  );

  // Vehicle & Partner Summary Card
  const summaryH = params.extraMeta ? 30 : 25;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.45);
  doc.roundedRect(margin, y, contentWidth, summaryH, 2.5, 2.5, 'FD');

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text(safePdfText(params.departmentLabel.toUpperCase()), margin + 5, y + 6.5);

  doc.setTextColor(11, 31, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.text(safePdfText(params.headline), margin + 5, y + 13.5);

  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(safePdfText(params.subheadline), margin + 5, y + 19.5);

  if (params.extraMeta) {
    doc.setTextColor(71, 85, 105);
    doc.setFontSize(8.2);
    doc.text(safePdfText(params.extraMeta), margin + 5, y + 25.5);
  }

  // Partner official logo box on right
  const logoBoxW = 46;
  const logoBoxH = 17;
  const logoBoxX = margin + contentWidth - logoBoxW - 5;
  const logoBoxY = y + (summaryH - logoBoxH) / 2;

  const isStellantis = params.providerKey === 'stellantis';
  if (isStellantis) {
    doc.setFillColor(35, 58, 126);
  } else {
    doc.setFillColor(255, 255, 255);
  }
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(logoBoxX, logoBoxY, logoBoxW, logoBoxH, 2, 2, 'FD');

  const logoPath = PARTNER_LOGO_PATHS[params.providerKey];
  const loadedLogo = logoPath ? await loadImageAsPngDataUrl(logoPath) : null;
  if (loadedLogo) {
    const padX = isStellantis ? 2 : 3;
    const padY = isStellantis ? 1.5 : 2.5;
    const maxW = logoBoxW - padX * 2;
    const maxH = logoBoxH - padY * 2;
    const ratio = loadedLogo.width / loadedLogo.height;
    let drawW = maxW;
    let drawH = drawW / ratio;
    if (drawH > maxH) {
      drawH = maxH;
      drawW = drawH * ratio;
    }
    const drawX = logoBoxX + (logoBoxW - drawW) / 2;
    const drawY = logoBoxY + (logoBoxH - drawH) / 2;
    doc.addImage(loadedLogo.dataUrl, 'PNG', drawX, drawY, drawW, drawH);
  } else {
    doc.setTextColor(isStellantis ? 255 : 11, isStellantis ? 255 : 31, isStellantis ? 255 : 66);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(safePdfText(params.providerLabel), logoBoxX + logoBoxW / 2, logoBoxY + 10.2, {
      align: 'center',
    });
  }

  y += summaryH + 6;

  // HIGHLIGHTED SALESPERSON FUEL VOUCHER BANNER
  if (params.voucher) {
    const tier = params.voucher.label.toUpperCase();
    const isPlat = tier.includes('PLATINUM');
    const isGold = tier.includes('GOLD');

    if (isPlat) {
      doc.setFillColor(11, 31, 66);
      doc.setDrawColor(11, 31, 66);
    } else if (isGold) {
      doc.setFillColor(254, 243, 199);
      doc.setDrawColor(217, 119, 6);
    } else {
      doc.setFillColor(236, 253, 245);
      doc.setDrawColor(5, 150, 105);
    }

    doc.setLineWidth(0.8);
    doc.roundedRect(margin, y, contentWidth, 24, 3, 3, 'FD');

    // Strong left accent bar
    if (isPlat) {
      doc.setFillColor(176, 0, 20);
    } else if (isGold) {
      doc.setFillColor(217, 119, 6);
    } else {
      doc.setFillColor(5, 150, 105);
    }
    doc.rect(margin, y, 4, 24, 'F');

    // Eyebrow
    if (isPlat) {
      doc.setTextColor(252, 211, 77);
    } else if (isGold) {
      doc.setTextColor(146, 64, 14);
    } else {
      doc.setTextColor(6, 95, 70);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(
      `PREMIO VENDITORE IN EVIDENZA  |  PACCHETTO ${safePdfText(params.voucher.label)}`,
      margin + 9,
      y + 8.5
    );

    // Main Reward Value
    if (isPlat) {
      doc.setTextColor(255, 255, 255);
    } else if (isGold) {
      doc.setTextColor(120, 53, 15);
    } else {
      doc.setTextColor(6, 78, 59);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.text(`EUR ${params.voucher.amount},00 in buoni benzina`, margin + 9, y + 18.2);

    y += 30;
  } else {
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(148, 163, 184);
    doc.setLineWidth(0.5);
    doc.roundedRect(margin, y, contentWidth, 18, 2.5, 2.5, 'FD');

    doc.setTextColor(11, 31, 66);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('PREMIO VENDITORE: Non previsto su pacchetto base', margin + 6, y + 7.5);

    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.text(
      'Premi in buoni benzina riconosciuti su: SILVER EUR 50,00 | GOLD EUR 100,00 | PLATINUM EUR 150,00',
      margin + 6,
      y + 13.5
    );

    y += 24;
  }

  // Mandatory Buyback Alert (FREE-VALUE)
  if (params.requiresBuybackPact) {
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(176, 0, 20);
    doc.setLineWidth(0.8);
    doc.roundedRect(margin, y, contentWidth, 13, 2.5, 2.5, 'FD');

    doc.setTextColor(155, 0, 18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(
      'ATTENZIONE: PATTO DI RIACQUISTO CONCESSIONARIA OBBLIGATORIO',
      pageWidth / 2,
      y + 8.2,
      { align: 'center' }
    );

    y += 18;
  }

  // Table Section Header
  doc.setFillColor(11, 31, 66);
  doc.rect(margin, y, contentWidth, 8.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text('DETTAGLIO CONDIZIONI FINANZIARIE SELEZIONATE', margin + 4, y + 5.7);
  y += 8.5;

  // All tariff fields in a clean 2-column grid
  const allFields: Array<{ label: string; value: string }> = [
    { label: 'CONTRATTO', value: params.contractBadge },
    ...params.fields,
  ];

  const colW = contentWidth / 2;

  for (let i = 0; i < allFields.length; i += 2) {
    const left = allFields[i];
    const right = allFields[i + 1];

    const leftValLines = doc.splitTextToSize(safePdfText(left.value), colW - 8);
    const rightValLines = right ? doc.splitTextToSize(safePdfText(right.value), colW - 8) : [];
    const maxLines = Math.max(leftValLines.length, rightValLines.length, 1);
    const rowH = Math.max(13, 7 + maxLines * 4.4);

    if (y + rowH > pageHeight - 24) {
      drawFooter(doc, params.printDate);
      doc.addPage();
      y = 18;
    }

    // Subtle alternating shade
    const rowIndex = Math.floor(i / 2);
    if (rowIndex % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowH, 'F');
    }

    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.rect(margin, y, colW, rowH, 'S');
    doc.rect(margin + colW, y, colW, rowH, 'S');

    // Left cell
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.text(safePdfText(left.label).toUpperCase(), margin + 4, y + 4.8);

    const isLeftHighlight =
      /finanziaria|codice|push|contratto/i.test(left.label);
    if (isLeftHighlight) {
      doc.setTextColor(176, 0, 20);
    } else {
      doc.setTextColor(11, 31, 66);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(leftValLines, margin + 4, y + 9.8);

    // Right cell
    if (right) {
      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.text(safePdfText(right.label).toUpperCase(), margin + colW + 4, y + 4.8);

      const isRightHighlight =
        /finanziaria|codice|push|contratto/i.test(right.label);
      const isRightGreen = /servizi|pacchetto/i.test(right.label);
      if (isRightHighlight) {
        doc.setTextColor(176, 0, 20);
      } else if (isRightGreen) {
        doc.setTextColor(21, 128, 61);
      } else {
        doc.setTextColor(11, 31, 66);
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text(rightValLines, margin + colW + 4, y + 9.8);
    }

    y += rowH;
  }

  drawFooter(doc, params.printDate);

  const fileSlug = sanitizeFilenamePart(params.fileNameBase) || 'Tariffa';
  doc.save(`${fileSlug}.pdf`);
}

function formatPdfCurrency(val: number | undefined | null): string {
  return formatEuro(val);
}

function formatPdfTimestamp(ts: unknown): string {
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

function drawSvgSignatureInBox(
  doc: jsPDF,
  svgPath: string,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number
) {
  if (!svgPath || svgPath.length < 4) return;
  // Parse simple M x y L x y polylines emitted by SignaturePad (320x110 canvas)
  const strokes = svgPath.split('M').filter((s) => s.trim().length > 0);
  const scaleX = boxW / 320;
  const scaleY = boxH / 110;
  doc.setDrawColor(11, 31, 66);
  doc.setLineWidth(0.45);
  for (const stroke of strokes) {
    const tokens = stroke
      .trim()
      .split(/[L\s]+/)
      .map(Number)
      .filter((n) => !Number.isNaN(n));
    for (let i = 0; i + 3 < tokens.length; i += 2) {
      const x1 = boxX + Math.max(0, Math.min(320, tokens[i])) * scaleX;
      const y1 = boxY + Math.max(0, Math.min(110, tokens[i + 1])) * scaleY;
      const x2 = boxX + Math.max(0, Math.min(320, tokens[i + 2])) * scaleX;
      const y2 = boxY + Math.max(0, Math.min(110, tokens[i + 3])) * scaleY;
      doc.line(x1, y1, x2, y2);
    }
  }
}

function renderVgfCertificateOnDoc(
  doc: jsPDF,
  req: VgfRequestDoc,
  tipoVgfLabel: string
): void {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const todayStr = new Date().toLocaleDateString('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });

  const companyMeta = getSuiteCompanyMeta(req.azienda);
  const isNuova4m = req.azienda === 'NUOVA 4M SRL';
  const docTitle = req.isUfficiale
    ? 'CERTIFICATO UFFICIALE VALORE VGF'
    : 'SCHEDA RICHIESTA VALORE VGF (BOZZA)';

  let y = drawCorporateHeader(
    doc,
    docTitle,
    `Protocollo: ${req.protocollo} | Data: ${todayStr}`,
    companyMeta.label
  );

  // Frozen Alert Banner
  if (req.congelato) {
    doc.setFillColor(254, 242, 242);
    doc.setDrawColor(176, 0, 20);
    doc.setLineWidth(0.8);
    doc.roundedRect(margin, y, contentWidth, 16, 2.5, 2.5, 'FD');
    doc.setTextColor(155, 0, 18);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(
      `CERTIFICATO CONGELATO DALLA DIREZIONE (${safePdfText(req.congelatoDaNome || 'Direzione')})`,
      margin + 5,
      y + 6.5
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.text(`Motivo: ${safePdfText(req.motivoBlocco || 'Blocco amministrativo')}`, margin + 5, y + 12.2);
    y += 20;
  }

  // Certified / Proposed Value Hero Plate (High-Visibility)
  const kmTotali = computeVgfKmTotali(req.kmAnnui, req.durataMesi, req.kmTotali);
  const isOfficial = req.isUfficiale && !req.congelato;
  if (isOfficial) {
    doc.setFillColor(236, 253, 245);
    doc.setDrawColor(5, 150, 105);
  } else {
    doc.setFillColor(11, 31, 66);
    doc.setDrawColor(11, 31, 66);
  }
  doc.setLineWidth(0.85);
  doc.roundedRect(margin, y, contentWidth, 33, 3, 3, 'FD');

  doc.setFillColor(isOfficial ? 5 : 176, isOfficial ? 150 : 0, isOfficial ? 105 : 20);
  doc.rect(margin, y, 4, 33, 'F');

  doc.setTextColor(isOfficial ? 6 : 252, isOfficial ? 95 : 211, isOfficial ? 70 : 77);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text(
    isOfficial
      ? 'VALORE FUTURO GARANTITO CERTIFICATO (DOPPIA FIRMA CONFERMATA)'
      : 'VALORE VGF PROPOSTO DA CERTIFICARE',
    margin + 9,
    y + 8.2
  );

  const heroAmount = req.isUfficiale ? req.vgfFinaleCertificato : req.vgfProposto;
  doc.setTextColor(isOfficial ? 11 : 255, isOfficial ? 31 : 255, isOfficial ? 66 : 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(25);
  doc.text(formatPdfCurrency(heroAmount), margin + 9, y + 20.8);

  doc.setTextColor(isOfficial ? 51 : 226, isOfficial ? 65 : 232, isOfficial ? 85 : 240);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.3);
  doc.text(
    `Formula: ${safePdfText(tipoVgfLabel)} | ${req.durataMesi} mesi | ${formatItalianNumber(kmTotali, 0)} km totali (${formatItalianNumber(req.kmAnnui, 0)} km/anno)`,
    margin + 9,
    y + 28.5
  );

  // Protocol box on right
  doc.setTextColor(isOfficial ? 100 : 203, isOfficial ? 116 : 213, isOfficial ? 139 : 225);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text('PROTOCOLLO', margin + contentWidth - 6, y + 9, { align: 'right' });
  doc.setTextColor(isOfficial ? 11 : 255, isOfficial ? 31 : 255, isOfficial ? 66 : 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text(safePdfText(req.protocollo), margin + contentWidth - 6, y + 15.5, { align: 'right' });
  doc.setTextColor(isOfficial ? 71 : 203, isOfficial ? 85 : 213, isOfficial ? 105 : 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.text(`Stato: ${safePdfText(req.stato)}`, margin + contentWidth - 6, y + 22, { align: 'right' });

  y += 37;

  // Mandatory Formula VGF Notice Banner
  const isFreeValue = req.tipoVgf === 'FREE_VALUE';
  const isSafeAndFree = req.tipoVgf === 'SAFE_AND_FREE';
  if (isFreeValue || !isSafeAndFree) {
    if (isFreeValue) {
      doc.setFillColor(254, 242, 242);
      doc.setDrawColor(176, 0, 20);
      doc.setTextColor(155, 0, 18);
    } else {
      doc.setFillColor(255, 251, 235);
      doc.setDrawColor(217, 119, 6);
      doc.setTextColor(146, 64, 14);
    }
    doc.setLineWidth(0.75);
    doc.roundedRect(margin, y, contentWidth, 11, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    const noticeText = isFreeValue
      ? 'NOTA OBBLIGATORIA: PATTO DI RIACQUISTO OBBLIGATORIO'
      : 'NOTA OPERATIVA: POSSIBILE RESTITUZIONE A STELLANTIS PENALE 5%';
    doc.text(noticeText, pageWidth / 2, y + 6.9, { align: 'center' });
    y += 15;
  }

  // Section 1: Client & Vehicle Grid
  doc.setFillColor(11, 31, 66);
  doc.rect(margin, y, contentWidth, 7.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text('DATI CLIENTE, VEICOLO E PIANO VGF', margin + 4, y + 5.1);
  y += 7.5;

  const fields: Array<{ label: string; value: string; highlight?: boolean }> = [
    { label: 'CLIENTE', value: req.clienteNome },
    { label: 'CONSULENTE / SEDE', value: `${req.venditoreNome} (${req.sede})` },
    { label: 'VEICOLO', value: `${req.marca} ${req.modello}` },
    { label: 'ALLESTIMENTO', value: req.allestimento },
    { label: 'TIPOLOGIA VENDITA', value: req.tipoVendita },
    { label: 'TARGA / TELAIO', value: req.targaOTelaio || 'Non indicato' },
    { label: 'ALIMENTAZIONE / CAMBIO', value: `${req.alimentazione} | ${req.cambio}` },
    { label: 'KM ATTUALI', value: `${formatItalianNumber(req.kmAttuali || 0, 0)} km` },
    { label: 'PREZZO VENDITA', value: formatPdfCurrency(req.prezzoVendita) },
    {
      label: 'VGF PROPOSTO (% VENDITA)',
      value: `${formatPdfCurrency(req.vgfProposto)} (${formatItalianNumber(req.vgfPercentualeListino ?? 0, 1)}%)`,
      highlight: true,
    },
    { label: 'KILOMETRI TOTALI', value: `${formatItalianNumber(kmTotali, 0)} km` },
    { label: 'RIF. PRATICA', value: req.riferimentoPratica || '-' },
  ];

  const colW = contentWidth / 2;
  for (let i = 0; i < fields.length; i += 2) {
    const left = fields[i];
    const right = fields[i + 1];
    const rowH = 11.5;

    if (Math.floor(i / 2) % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowH, 'F');
    }
    if (right?.highlight) {
      doc.setFillColor(254, 242, 242);
      doc.rect(margin + colW, y, colW, rowH, 'F');
    }
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.28);
    doc.rect(margin, y, colW, rowH, 'S');
    doc.rect(margin + colW, y, colW, rowH, 'S');

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.text(safePdfText(left.label), margin + 3.5, y + 4.1);
    doc.setTextColor(11, 31, 66);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.text(safePdfText(left.value).slice(0, 48), margin + 3.5, y + 8.9);

    if (right) {
      doc.setTextColor(right.highlight ? 176 : 100, right.highlight ? 0 : 116, right.highlight ? 20 : 139);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.8);
      doc.text(safePdfText(right.label), margin + colW + 3.5, y + 4.1);
      doc.setTextColor(right.highlight ? 155 : 11, right.highlight ? 0 : 31, right.highlight ? 18 : 66);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(right.highlight ? 9.8 : 8.8);
      doc.text(safePdfText(right.value).slice(0, 48), margin + colW + 3.5, y + 8.9);
    }

    y += rowH;
  }

  if (req.noteVenditore) {
    y += 3;
    const noteLines = doc.splitTextToSize(`Note consulente: ${safePdfText(req.noteVenditore)}`, contentWidth - 8);
    const noteH = Math.max(10, 5 + noteLines.length * 4);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(margin, y, contentWidth, noteH, 2, 2, 'FD');
    doc.setTextColor(51, 65, 85);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(noteLines, margin + 4, y + 5.2);
    y += noteH + 4;
  } else {
    y += 5;
  }

  // Dual Approval Signatures Section
  doc.setFillColor(11, 31, 66);
  doc.rect(margin, y, contentWidth, 7.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.2);
  doc.text(
    isNuova4m
      ? 'DOPPIA VALIDAZIONE E FIRME NUOVA 4M S.R.L. (M. MUFFI + M. PARENTI)'
      : 'DOPPIA VALIDAZIONE E FIRME RESPONSABILI (NUOVO + USATO)',
    margin + 4,
    y + 5.1
  );
  y += 10.5;

  const sigBoxGap = 6;
  const sigBoxW = (contentWidth - sigBoxGap) / 2;
  const sigBoxH = 54;

  const signatures = [
    {
      title: isNuova4m ? 'DIREZIONE NUOVA 4M (M. MUFFI)' : 'RESPONSABILE NUOVO',
      sig: req.approvazioneNuovo,
      x: margin,
    },
    {
      title: isNuova4m ? 'RESPONSABILE USATO (M. PARENTI)' : 'RESPONSABILE USATO',
      sig: req.approvazioneUsato,
      x: margin + sigBoxW + sigBoxGap,
    },
  ];

  signatures.forEach(({ title, sig, x }) => {
    const isApproved = sig.validazioneFlag && (sig.stato === 'APPROVATO' || sig.stato === 'RETTIFICATO');
    doc.setFillColor(isApproved ? 248 : 255, isApproved ? 253 : 255, isApproved ? 250 : 255);
    doc.setDrawColor(isApproved ? 16 : 203, isApproved ? 185 : 213, isApproved ? 129 : 225);
    doc.setLineWidth(0.45);
    doc.roundedRect(x, y, sigBoxW, sigBoxH, 2.5, 2.5, 'FD');

    doc.setTextColor(11, 31, 66);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.text(title, x + 4, y + 6.5);

    doc.setTextColor(isApproved ? 6 : 100, isApproved ? 95 : 116, isApproved ? 70 : 139);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(safePdfText(sig.stato), x + sigBoxW - 4, y + 6.5, { align: 'right' });

    doc.setTextColor(51, 65, 85);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.text(`Firmatario: ${safePdfText(sig.responsabileNome || 'In attesa')}`, x + 4, y + 12.5);
    doc.text(
      `VGF confermato: ${sig.vgfCertificato > 0 ? formatPdfCurrency(sig.vgfCertificato) : '-'}`,
      x + 4,
      y + 17.5
    );
    doc.text(`Codice firma: ${safePdfText(sig.codiceFirma || '-')}`, x + 4, y + 22.5);
    doc.text(`Data/Ora: ${formatPdfTimestamp(sig.dataFirma)}`, x + 4, y + 27.5);

    // Signature drawing area
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x + 4, y + 30.5, sigBoxW - 8, 16, 1.5, 1.5, 'FD');

    if (sig.modalitaFirma === 'FIRMA_DIGITALE' && sig.firmaSvgPath) {
      drawSvgSignatureInBox(doc, sig.firmaSvgPath, x + 6, y + 31.5, sigBoxW - 12, 14);
    } else if (isApproved) {
      doc.setTextColor(6, 95, 70);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.text('VALIDAZIONE DIGITALE CONFERMATA', x + sigBoxW / 2, y + 39.5, { align: 'center' });
    } else {
      doc.setTextColor(148, 163, 184);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.5);
      doc.text('Firma in attesa', x + sigBoxW / 2, y + 39.5, { align: 'center' });
    }

    if (sig.note) {
      doc.setTextColor(71, 85, 105);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      doc.text(`Note: ${safePdfText(sig.note).slice(0, 52)}`, x + 4, y + 51.2);
    }
  });

  drawFooter(doc, todayStr);
}

export async function downloadVgfCertificatePdf(
  req: VgfRequestDoc,
  tipoVgfLabel: string
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  renderVgfCertificateOnDoc(doc, req, tipoVgfLabel);

  const slug = sanitizeFilenamePart(`${req.protocollo}_${req.clienteNome}`) || req.protocollo;
  doc.save(`Certificato_VGF_${slug}.pdf`);
}

export async function downloadCombinedVgfAndBuybackPdf(
  req: VgfRequestDoc,
  tipoVgfLabel: string,
  buybackData: BuybackPactData
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  renderVgfCertificateOnDoc(doc, req, tipoVgfLabel);

  const { startPage, endPage } = appendBuybackPactPagesToDoc(doc, buybackData, true);
  stampBuybackFooters(doc, buybackData, startPage, endPage);

  // Also stamp page counter on Page 1 (Certificato VGF)
  const totalPages = doc.getNumberOfPages();
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setPage(1);
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.text(`Pagina 1 di ${totalPages}`, pageWidth - 14, pageHeight - 8.2, { align: 'right' });

  const slug =
    sanitizeFilenamePart(`${req.protocollo}_${buybackData.clienteNome}_${buybackData.marca}_${buybackData.modello}`) ||
    req.protocollo;
  doc.save(`Certificato_VGF_e_Patto_Riacquisto_${slug}.pdf`);
}

