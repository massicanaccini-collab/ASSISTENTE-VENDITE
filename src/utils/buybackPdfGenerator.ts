import { jsPDF } from 'jspdf';
import type { BuybackPactData } from '../types';
import { formatEuro, formatItalianNumber } from './currency';

function safeText(input: string | undefined | null): string {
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

function sanitizeFileSlug(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

export function formatIsoDateIt(iso: string | undefined | null): string {
  if (!iso) return '____/____/________';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export interface LegalArticle {
  number: string;
  title: string;
  /** Paragraphs may include **bold** markers for key contractual data */
  paragraphs: string[];
}

export interface TextSegment {
  text: string;
  bold: boolean;
}

export function parseBoldSegments(input: string): TextSegment[] {
  const parts = input.split(/(\*\*[^*]+\*\*)/g);
  const segments: TextSegment[] = [];
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      segments.push({ text: part.slice(2, -2), bold: true });
    } else {
      segments.push({ text: part, bold: false });
    }
  }
  return segments;
}

export function buildBuybackLegalArticles(data: BuybackPactData): LegalArticle[] {
  const vgfFormatted = formatEuro(data.valoreRiacquistoGarantito);
  const venditaFormatted = formatEuro(data.prezzoVendita);
  const kmTotFormatted = `${formatItalianNumber(data.kmTotali, 0)} km`;
  const kmAnnuiFormatted = `${formatItalianNumber(data.kmAnnui, 0)} km/anno`;
  const kmConsegnaFormatted = `${formatItalianNumber(data.kmConsegna, 0)} km`;
  const eccedenzaFormatted = formatEuro(data.costoEccedenzaKm);
  const franchigiaFormatted = formatEuro(data.franchigiaDanni);
  const penaleTagliandoFormatted = formatEuro(data.penaleMancataManutenzione);
  const kmMaxDecadenza = Math.round(
    data.kmTotali * (1 + Math.max(0, data.sogliaDecadenzaKmPercent) / 100)
  );
  const kmMaxDecadenzaFormatted = `${formatItalianNumber(kmMaxDecadenza, 0)} km`;

  const volturaClause =
    data.speseVolturaACarico === 'CLIENTE'
      ? `In caso di esercizio dell'opzione di restituzione e conseguente riacquisto del veicolo da parte della Concessionaria, tutte le spese relative al trasferimento di proprietà (voltura/minivoltura PRA, imposte di bollo, diritti di agenzia e gestione pratica amministrativa) saranno **integralmente a carico del Cliente** e potranno essere trattenute direttamente in compensazione dal **Valore di Riacquisto Garantito** ovvero corrisposte contestualmente alla firma dell'atto di vendita.`
      : `In caso di esercizio dell'opzione di restituzione e riacquisto del veicolo da parte della Concessionaria, le spese di trasferimento di proprietà (minivoltura/pratica PRA) saranno **a carico della Concessionaria**, restando comunque a carico del Cliente eventuali oneri derivanti da duplicati documenti mancanti, cancellazione di vincoli/fermi o regolarizzazione della posizione PRA.`;

  const manutenzioneClause = data.manutenzioneReteUfficiale
    ? `Il Cliente si obbliga a far eseguire con scrupolosa regolarità tutta la **manutenzione ordinaria, programmata e straordinaria** prevista dal libretto di uso e manutenzione della Casa Madre **esclusivamente presso le officine della Concessionaria ${data.concessionariaRagioneSociale} o presso la Rete Ufficiale autorizzata del Costruttore**, conservando le relative fatture fiscali e attestazioni digitali/cartacee da esibire al momento della riconsegna.`
    : `Il Cliente si obbliga a far eseguire con scrupolosa regolarità tutta la **manutenzione ordinaria e programmata** secondo le scadenze temporali e chilometriche previste dalla Casa Madre, con ricambi originali o di qualità equivalente certificata ai sensi del Reg. UE 461/2010, esibendo alla riconsegna le relative fatture fiscali dettagliate.`;

  const foroClause =
    data.clienteTipo === 'PRIVATO'
      ? `Per qualsiasi controversia relativa alla validità, interpretazione, esecuzione o risoluzione del presente Patto di Riacquisto, qualora il Cliente rivesta la qualifica di Consumatore ai sensi del D.Lgs. 206/2005 (Codice del Consumo), è competente in via esclusiva il **Foro del luogo di residenza o domicilio elettivo del Consumatore**; negli altri casi è competente in via esclusiva il **Foro di ${data.foroCompetente || 'Prato'}**.`
      : `Per qualsiasi controversia relativa alla validità, interpretazione, esecuzione o risoluzione del presente Patto di Riacquisto, trattandosi di contratto stipulato con soggetto professionale/azienda, le Parti convengono la competenza esclusiva ed inderogabile del **Foro di ${data.foroCompetente || 'Prato'}**, con espressa esclusione di ogni altro foro concorrente.`;

  const articles: LegalArticle[] = [
    {
      number: 'Art. 1',
      title: 'Oggetto del Patto e Valore Futuro Garantito (VGF)',
      paragraphs: [
        `Con la presente scrittura privata, abbinata al piano finanziario **"Formula Free-Value"** per l'acquisto del veicolo al prezzo di vendita di **${venditaFormatted}**, la Concessionaria **${data.concessionariaRagioneSociale}** (P.IVA **${data.concessionariaPiva}**, con sede in **${data.concessionariaIndirizzo}**) si impegna irrevocabilmente a riacquistare dal Cliente **${data.clienteNome}** (C.F./P.IVA **${data.clienteCodiceFiscale}**) il veicolo **${data.marca} ${data.modello} ${data.allestimento}** (Tipologia: **${data.tipoVendita}**, Targa: **${data.targa}**, Telaio/VIN: **${data.telaio}**, percorrenza iniziale: **${kmConsegnaFormatted}**) al termine della **durata del piano VGF di ${data.durataMesi} mesi**, in coincidenza con la **scadenza della maxirata finale del finanziamento**.`,
        `Il **Valore Futuro Garantito (Prezzo di Riacquisto Garantito, IVA inclusa)** riconosciuto dalla Concessionaria al Cliente, subordinatamente al puntuale rispetto di tutte le condizioni previste dal presente Patto, è fissato nell'importo di **${vgfFormatted}**${data.protocolloVgf ? ` (come da Certificazione Interna VGF n. **${data.protocolloVgf}**)` : ''}.`,
      ],
    },
    {
      number: 'Art. 2',
      title: 'Facoltà del Cliente alla Scadenza della Maxirata Finale',
      paragraphs: [
        `Al termine della **durata di ${data.durataMesi} mesi**, in corrispondenza della **scadenza della maxirata finale del finanziamento**, il Cliente avrà piena facoltà di scegliere liberamente una delle seguenti tre opzioni: **(a) tenere il veicolo** provvedendo al saldo o al rifinanziamento della maxirata finale; **(b) sostituire il veicolo** con una nuova vettura presso la Concessionaria, utilizzando l'eventuale differenza positiva tra la quotazione di ritiro e la maxirata residua quale anticipo; **(c) esercitare il presente Patto di Riacquisto** restituendo il veicolo alla Concessionaria, la quale provvederà a liquidare il prezzo netto di riacquisto ad estinzione (totale o parziale) della maxirata finale.`,
        `Resta inteso che, qualora dal conteggio finale risultino addebiti a carico del Cliente ai sensi degli articoli seguenti (eccedenza chilometrica, danni eccedenti la normale usura, spese di voltura, manutenzione mancante o oneri non assolti), tali importi saranno detratti dal **Valore di Riacquisto Garantito (${vgfFormatted})** e dovranno essere saldati dal Cliente alla Concessionaria contestualmente alla riconsegna del veicolo, affinché la maxirata finale possa essere integralmente estinta.`,
      ],
    },
    {
      number: 'Art. 3',
      title: 'Percorrenza Chilometrica e Costo Eccedenza Km',
      paragraphs: [
        `Il Valore di Riacquisto Garantito di **${vgfFormatted}** è calcolato sulla base di una **percorrenza contrattuale massima complessiva pari a ${kmTotFormatted}** (corrispondenti a **${kmAnnuiFormatted}** per una durata VGF di **${data.durataMesi} mesi**)${data.tolleranzaKm > 0 ? `, con una franchigia di tolleranza chilometrica gratuita di **${formatItalianNumber(data.tolleranzaKm, 0)} km**` : ''}.`,
        `Qualora al momento della riconsegna il contachilometri del veicolo rilevi una percorrenza superiore alla soglia pattuita${data.tolleranzaKm > 0 ? ` (inclusa la tolleranza di **${formatItalianNumber(data.tolleranzaKm, 0)} km**)` : ''}, verrà applicata una decurtazione sul Valore di Riacquisto Garantito pari a **${eccedenzaFormatted} (IVA inclusa) per ciascun chilometro eccedente**.`,
        `In ogni caso, qualora la percorrenza rilevata alla riconsegna superi il **limite massimo di tollerabilità contrattuale fissato al +${data.sogliaDecadenzaKmPercent}%** rispetto ai kilometri totali pattuiti (ovvero oltre **${kmMaxDecadenzaFormatted}**), il presente Patto di Riacquisto **decadrà automaticamente** e l'eventuale ritiro del veicolo sarà subordinato a una nuova e autonoma valutazione commerciale.`,
      ],
    },
    {
      number: 'Art. 4',
      title: 'Spese di Voltura / Passaggio di Proprietà e Oneri Amministrativi',
      paragraphs: [volturaClause],
    },
    {
      number: 'Art. 5',
      title: 'Stato d’Uso del Veicolo, Perizia di Riconsegna e Franchigia Danni',
      paragraphs: [
        `Il veicolo dovrà essere riconsegnato in buono stato di conservazione, pulizia, efficienza meccanica, elettrica ed elettronica, privo di spie di anomalia accese, in regola con la revisione ministeriale ove dovuta e completo di tutte le dotazioni originali: **documento unico di circolazione (DU) / carta di circolazione, doppie chiavi (o key-card), codice sicurezza, libretto uso e manutenzione, kit gonfiaggio/ruotino, cappelliera ed eventuali cavi di ricarica** per veicoli elettrici o ibridi plug-in.`,
        `Al momento della riconsegna verrà redatto in contraddittorio tra le Parti (o tramite perito fiduciario incaricato) un **Verbale di Riconsegna e Perizia Stato d'Uso**. È prevista una **franchigia / tolleranza complessiva di ${franchigiaFormatted} (IVA inclusa)** a copertura di lievi imperfezioni estetiche rientranti nella normale usura d'impiego. Tutti i danni di carrozzeria (ammaccature, graffi profondi, grandine), cristalli (scheggiature/crepe), interni (bruciature, strappi, macchie permanenti), cerchi, gruppi ottici, meccanica o dotazioni mancanti che eccedano la suddetta franchigia di **${franchigiaFormatted}** saranno quantificati secondo i tempari ufficiali della Casa Madre e integralmente decurtati dal Valore di Riacquisto Garantito.`,
        `Gli pneumatici (tutti e quattro, omologati secondo carta di circolazione e di pari marca/tipologia per asse) dovranno presentare uno **spessore residuo del battistrada non inferiore a ${formatItalianNumber(data.battistradaMinMm, 1)} mm** e non presentare tagli o rigonfiamenti; in difetto, verrà addebitato il costo di sostituzione.`,
      ],
    },
    {
      number: 'Art. 6',
      title: 'Manutenzione Programmata e Assenza di Sinistri Strutturali',
      paragraphs: [
        manutenzioneClause,
        `La mancata esecuzione o mancata documentazione di uno o più tagliandi programmati comporterà una **penale forfettaria di ${penaleTagliandoFormatted} per ciascun intervento omesso**, salvo il maggior danno o la decadenza del Patto qualora l'omissione abbia compromesso l'integrità meccanica o la garanzia del veicolo.`,
        `Il veicolo non dovrà aver subito **sinistri stradali di grave entità con interessamento della scocca/telaio**, alluvioni, incendi, manomissioni del contachilometri o modifiche meccaniche/elettroniche non omologate (es. rimappatura centralina). Eventuali riparazioni pregresse dovranno essere state eseguite a perfetta regola d'arte.`,
      ],
    },
    {
      number: 'Art. 7',
      title: 'Obbligo di Comunicazione e Preavviso Prima della Scadenza della Maxirata',
      paragraphs: [
        `Almeno **${data.giorniPreavviso} (${data.giorniPreavviso}) giorni di calendario prima della scadenza della maxirata finale del finanziamento**, il Cliente si obbliga a inviare alla Concessionaria **formale comunicazione scritta** (mediante PEC, Raccomandata A/R oppure consegna a mano presso la sede della Concessionaria con rilascio di ricevuta timbrata) per comunicare quale delle opzioni previste all'Art. 2 intende esercitare (tenere, sostituire o restituire il veicolo).`,
        `In caso di scelta della restituzione ai sensi del presente Patto, entro i **15 giorni precedenti la scadenza della maxirata finale del finanziamento**, il Cliente si impegna a mettere a disposizione il veicolo presso la sede operativa di **${data.concessionariaSede || 'Prato'}** per l'effettuazione della perizia tecnica preventiva di verifica stato d'uso e chilometraggio. La riconsegna definitiva dovrà avvenire entro e non oltre la data di scadenza della maxirata finale del finanziamento.`,
      ],
    },
    {
      number: 'Art. 8',
      title: 'Libertà da Vincoli, Tassa Automobilistica e Sanzioni',
      paragraphs: [
        `Il Cliente garantisce che alla data della riconsegna il veicolo sarà di sua **piena ed esclusiva proprietà** (fatto salvo il finanziamento in corso da estinguere contestualmente), **libero da ipoteche, privilegi, pignoramenti, sequestri, fermi amministrativi o diritti di terzi** di qualsiasi natura.`,
        `Restano a esclusivo carico del Cliente la **tassa automobilistica (bollo auto)** fino alla data di effettiva riconsegna, nonché tutte le **sanzioni amministrative per violazioni al Codice della Strada**, pedaggi autostradali, accessi ZTL e sinistri verificatisi in data e ora antecedenti alla firma del Verbale di Riconsegna, anche se notificati successivamente alla Concessionaria.`,
      ],
    },
    {
      number: 'Art. 9',
      title: 'Cause di Decadenza dal Patto di Riacquisto',
      paragraphs: [
        `Il presente Patto di Riacquisto si intenderà **automaticamente risolto e privo di efficacia**, liberando la Concessionaria da ogni obbligo di riacquisto al Valore Garantito, nei seguenti casi: **(1)** morosità, decadenza dal beneficio del termine o risoluzione anticipata del contratto di finanziamento; **(2)** mancato invio della comunicazione scritta nel termine perentorio di **${data.giorniPreavviso} giorni prima della scadenza della maxirata finale del finanziamento** di cui all'Art. 7; **(3)** percorrenza chilometrica superiore al limite massimo di **${kmMaxDecadenzaFormatted}** di cui all'Art. 3; **(4)** utilizzo del veicolo per competizioni sportive, noleggio senza conducente, scuola guida, servizio taxi/NCC o uso illecito; **(5)** sinistro grave con danno strutturale, furto totale, manomissione odometrica o presenza di fermi amministrativi/pignoramenti non estinti prima della scadenza.`,
      ],
    },
    {
      number: 'Art. 10',
      title: 'Trattamento Dati Personali (GDPR), Legge Applicabile e Foro Competente',
      paragraphs: [
        `Il presente contratto è regolato dalla **legge italiana**. I dati personali delle Parti sono trattati esclusivamente per l'esecuzione del presente Patto e dei connessi adempimenti amministrativi, fiscali e assicurativi, nel pieno rispetto del Regolamento (UE) 2016/679 (GDPR) e del D.Lgs. 196/2003 come modificato dal D.Lgs. 101/2018.`,
        foroClause,
      ],
    },
  ];

  if (data.clausoleAggiuntive.trim()) {
    articles.push({
      number: 'Art. 11',
      title: 'Condizioni Particolari e Clausole Aggiuntive Concordate',
      paragraphs: [data.clausoleAggiuntive.trim()],
    });
  }

  return articles;
}

function drawPageHeader(doc: jsPDF, data: BuybackPactData, isFirstBuybackPage: boolean) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;

  if (isFirstBuybackPage) {
    doc.setFillColor(11, 31, 66);
    doc.rect(0, 0, pageWidth, 26, 'F');
    doc.setFillColor(176, 0, 20);
    doc.rect(0, 26, pageWidth, 1.6, 'F');

    doc.setFillColor(22, 53, 107);
    doc.roundedRect(margin, 5.5, 14, 14, 2.2, 2.2, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.text('P', margin + 4.0, 15.1);
    doc.setFillColor(200, 16, 46);
    doc.rect(margin + 9.8, 8.6, 1.7, 7.9, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(safeText(data.concessionariaRagioneSociale.toUpperCase()), margin + 18, 12.2);

    doc.setTextColor(203, 213, 225);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.text(
      safeText(
        `${data.concessionariaIndirizzo} | P.IVA ${data.concessionariaPiva}`
      ),
      margin + 18,
      17.8
    );

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('PATTO DI RIACQUISTO FREE-VALUE', pageWidth - margin, 12.2, { align: 'right' });

    doc.setTextColor(203, 213, 225);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.text(
      safeText(`Rif. ${data.numeroPatto} | Data: ${formatIsoDateIt(data.dataStipula)}`),
      pageWidth - margin,
      17.8,
      { align: 'right' }
    );
  } else {
    doc.setFillColor(248, 250, 252);
    doc.rect(0, 0, pageWidth, 14, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(margin, 14, pageWidth - margin, 14);

    doc.setTextColor(11, 31, 66);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.text(
      safeText(`PATTO DI RIACQUISTO FREE-VALUE - ${data.concessionariaRagioneSociale}`),
      margin,
      9
    );

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.6);
    doc.text(
      safeText(`Cliente: ${data.clienteNome} | Rif. ${data.numeroPatto}`),
      pageWidth - margin,
      9,
      { align: 'right' }
    );
  }
}

function drawPageFooter(
  doc: jsPDF,
  data: BuybackPactData,
  pageNum: number,
  totalPages: number
) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(margin, pageHeight - 16, pageWidth - margin, pageHeight - 16);

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text(
    safeText(`${data.concessionariaRagioneSociale} - P.IVA ${data.concessionariaPiva} | Patto di Riacquisto Free-Value`),
    margin,
    pageHeight - 11.2
  );

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(6.9);
  doc.text(
    'Created by Massimiliano Canaccini - F&I Manager Gruppo Palmucci | Documento contrattuale riservato',
    margin,
    pageHeight - 7.4
  );

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text(`Pagina ${pageNum} di ${totalPages}`, pageWidth - margin, pageHeight - 10.5, {
    align: 'right',
  });
}

/**
 * Draws a paragraph with inline **bold** segments, cleanly word-wrapped across lines and pages.
 * Returns the updated vertical cursor y.
 */
function drawRichParagraph(
  doc: jsPDF,
  rawText: string,
  x: number,
  startY: number,
  maxWidth: number,
  lineH: number,
  fontSize: number,
  textColor: [number, number, number],
  boldColor: [number, number, number],
  ensureSpace?: (neededMm: number) => number
): number {
  const segments = parseBoldSegments(safeText(rawText));
  // Split into word tokens preserving trailing spaces
  const tokens: Array<{ text: string; bold: boolean }> = [];
  for (const seg of segments) {
    const pieces = seg.text.match(/\S+\s*|\s+/g);
    if (!pieces) continue;
    for (const piece of pieces) {
      tokens.push({ text: piece, bold: seg.bold });
    }
  }

  // Group tokens into visual lines
  const lines: Array<Array<{ text: string; bold: boolean }>> = [];
  let currentLine: Array<{ text: string; bold: boolean }> = [];
  let currentWidth = 0;

  doc.setFontSize(fontSize);
  for (const tok of tokens) {
    doc.setFont('helvetica', tok.bold ? 'bold' : 'normal');
    const trimmed = tok.text.trimEnd();
    const wFull = doc.getTextWidth(tok.text);
    const wTrim = doc.getTextWidth(trimmed);

    if (currentLine.length > 0 && currentWidth + wTrim > maxWidth) {
      lines.push(currentLine);
      const leadTrimmed = tok.text.trimStart();
      if (leadTrimmed) {
        currentLine = [{ text: leadTrimmed, bold: tok.bold }];
        currentWidth = doc.getTextWidth(leadTrimmed);
      } else {
        currentLine = [];
        currentWidth = 0;
      }
    } else {
      currentLine.push(tok);
      currentWidth += wFull;
    }
  }
  if (currentLine.length > 0) {
    lines.push(currentLine);
  }

  let y = startY;
  for (const lineTokens of lines) {
    if (ensureSpace) {
      y = ensureSpace(lineH + 1);
    }
    let cursorX = x;
    doc.setFontSize(fontSize);
    for (let i = 0; i < lineTokens.length; i += 1) {
      const tok = lineTokens[i];
      const textToDraw = i === lineTokens.length - 1 ? tok.text.trimEnd() : tok.text;
      if (!textToDraw) continue;
      doc.setFont('helvetica', tok.bold ? 'bold' : 'normal');
      const [r, g, b] = tok.bold ? boldColor : textColor;
      doc.setTextColor(r, g, b);
      doc.text(textToDraw, cursorX, y);
      cursorX += doc.getTextWidth(textToDraw);
    }
    y += lineH;
  }

  return y;
}

/**
 * Measures how many lines drawRichParagraph will occupy (without drawing).
 */
function measureRichParagraphLines(
  doc: jsPDF,
  rawText: string,
  maxWidth: number,
  fontSize: number
): number {
  const segments = parseBoldSegments(safeText(rawText));
  const tokens: Array<{ text: string; bold: boolean }> = [];
  for (const seg of segments) {
    const pieces = seg.text.match(/\S+\s*|\s+/g);
    if (!pieces) continue;
    for (const piece of pieces) {
      tokens.push({ text: piece, bold: seg.bold });
    }
  }
  let lineCount = 1;
  let currentWidth = 0;
  let hasItems = false;
  doc.setFontSize(fontSize);
  for (const tok of tokens) {
    doc.setFont('helvetica', tok.bold ? 'bold' : 'normal');
    const wFull = doc.getTextWidth(tok.text);
    const wTrim = doc.getTextWidth(tok.text.trimEnd());
    if (hasItems && currentWidth + wTrim > maxWidth) {
      lineCount += 1;
      const leadTrimmed = tok.text.trimStart();
      currentWidth = leadTrimmed ? doc.getTextWidth(leadTrimmed) : 0;
      hasItems = Boolean(leadTrimmed);
    } else {
      currentWidth += wFull;
      hasItems = true;
    }
  }
  return lineCount;
}

/**
 * Appends the complete Patto di Riacquisto Free-Value pages onto an existing jsPDF instance.
 * When `startOnNewPage` is true, adds a new page first (used when combining with Certificato VGF).
 */
export function appendBuybackPactPagesToDoc(
  doc: jsPDF,
  data: BuybackPactData,
  startOnNewPage = false
): { startPage: number; endPage: number } {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const maxY = pageHeight - 21;

  if (startOnNewPage) {
    doc.addPage();
  }
  const startPage = doc.getNumberOfPages();
  drawPageHeader(doc, data, true);
  let y = 33;

  const ensureSpace = (neededMm: number): number => {
    if (y + neededMm > maxY) {
      doc.addPage();
      drawPageHeader(doc, data, false);
      y = 20;
    }
    return y;
  };

  // Document Headline
  doc.setTextColor(11, 31, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.text('SCRITTURA PRIVATA - PATTO DI RIACQUISTO VEICOLO', pageWidth / 2, y, {
    align: 'center',
  });
  y += 5;
  doc.setTextColor(176, 0, 20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.text(
    'ABBINATO A FINANZIAMENTO FORMULA FREE-VALUE CON VALORE FUTURO GARANTITO',
    pageWidth / 2,
    y,
    { align: 'center' }
  );
  y += 6.5;

  // Parties 2-Column Block (Key fields emphasized in bold)
  const partyGap = 5;
  const partyW = (contentWidth - partyGap) / 2;
  const partyH = 33;

  // Concessionaria Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.roundedRect(margin, y, partyW, partyH, 2, 2, 'FD');

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.9);
  doc.text("LA CONCESSIONARIA (PROMITTENTE L'ACQUISTO)", margin + 3.5, y + 4.8);

  doc.setTextColor(11, 31, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.4);
  doc.text(safeText(data.concessionariaRagioneSociale), margin + 3.5, y + 10.2);

  drawRichParagraph(
    doc,
    `Indirizzo: **${data.concessionariaIndirizzo}**`,
    margin + 3.5,
    y + 15,
    partyW - 7,
    3.7,
    7.4,
    [51, 65, 85],
    [11, 31, 66]
  );
  drawRichParagraph(
    doc,
    `P.IVA: **${data.concessionariaPiva}** | Sede: **${data.concessionariaSede}**`,
    margin + 3.5,
    y + 20.5,
    partyW - 7,
    3.7,
    7.4,
    [51, 65, 85],
    [11, 31, 66]
  );
  drawRichParagraph(
    doc,
    `Venditore: **${data.consulenteNome}**`,
    margin + 3.5,
    y + 25.2,
    partyW - 7,
    3.7,
    7.6,
    [51, 65, 85],
    [11, 31, 66]
  );
  drawRichParagraph(
    doc,
    `Rif. Patto: **${data.numeroPatto}**${data.protocolloVgf ? ` | VGF: **${data.protocolloVgf}**` : ''}`,
    margin + 3.5,
    y + 29.8,
    partyW - 7,
    3.7,
    7.3,
    [51, 65, 85],
    [11, 31, 66]
  );

  // Cliente Box
  const rightX = margin + partyW + partyGap;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(rightX, y, partyW, partyH, 2, 2, 'FD');

  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.9);
  doc.text(
    `IL CLIENTE (${
      data.clienteTipo === 'AZIENDA'
        ? 'AZIENDA'
        : data.clienteTipo === 'DITTA_INDIVIDUALE'
          ? 'DITTA INDIVIDUALE (P.IVA)'
          : 'CONSUMATORE PRIVATO'
    })`,
    rightX + 3.5,
    y + 4.8
  );

  doc.setTextColor(11, 31, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.4);
  doc.text(safeText(data.clienteNome), rightX + 3.5, y + 10.2);

  drawRichParagraph(
    doc,
    `C.F. / P.IVA: **${data.clienteCodiceFiscale}**`,
    rightX + 3.5,
    y + 15,
    partyW - 7,
    3.7,
    7.5,
    [51, 65, 85],
    [11, 31, 66]
  );
  drawRichParagraph(
    doc,
    `Res./Sede: **${data.clienteIndirizzo.slice(0, 48)}**`,
    rightX + 3.5,
    y + 19.8,
    partyW - 7,
    3.7,
    7.3,
    [51, 65, 85],
    [11, 31, 66]
  );
  drawRichParagraph(
    doc,
    `Doc.: **${data.clienteDocumento}** | Nato: **${data.clienteLuogoDataNascita.slice(0, 24)}**`,
    rightX + 3.5,
    y + 24.8,
    partyW - 7,
    3.7,
    7.2,
    [51, 65, 85],
    [11, 31, 66]
  );
  drawRichParagraph(
    doc,
    `Tel: **${data.clienteTelefono}** | Email: **${data.clienteEmail.slice(0, 28)}**`,
    rightX + 3.5,
    y + 29.8,
    partyW - 7,
    3.7,
    7.1,
    [51, 65, 85],
    [11, 31, 66]
  );

  y += partyH + 5;

  // High-Contrast Guaranteed Buyback Value Hero Plate
  doc.setFillColor(11, 31, 66);
  doc.setDrawColor(11, 31, 66);
  doc.roundedRect(margin, y, contentWidth, 25, 2.5, 2.5, 'FD');

  doc.setTextColor(252, 211, 77);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.text('VALORE FUTURO GARANTITO / PREZZO DI RIACQUISTO CONCORDATO (IVA INCLUSA)', margin + 5, y + 6.8);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text(formatEuro(data.valoreRiacquistoGarantito), margin + 5, y + 16.8);

  doc.setTextColor(226, 232, 240);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.text(
    safeText(
      `Durata VGF: ${data.durataMesi} mesi | Kilometri Totali: ${formatItalianNumber(data.kmTotali, 0)} km (${formatItalianNumber(data.kmAnnui, 0)} km/anno)`
    ),
    margin + 5,
    y + 22.3
  );

  // Right quick economic metrics inside hero plate (NO voltura cost!)
  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text('ECCEDENZA KM', pageWidth - margin - 5, y + 6.8, { align: 'right' });
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9.5);
  doc.text(`${formatEuro(data.costoEccedenzaKm)} / km (soglia +${data.sogliaDecadenzaKmPercent}%)`, pageWidth - margin - 5, y + 11.8, {
    align: 'right',
  });
  doc.setTextColor(203, 213, 225);
  doc.setFontSize(7);
  doc.text(
    safeText(
      `VOLTURA: ${data.speseVolturaACarico === 'CLIENTE' ? 'A CARICO CLIENTE' : 'A CARICO CONCESSIONARIA'} | FRANCHIGIA: ${formatEuro(data.franchigiaDanni)}`
    ),
    pageWidth - margin - 5,
    y + 18.0,
    { align: 'right' }
  );
  doc.setTextColor(252, 211, 77);
  doc.text(
    `PREAVVISO: ${data.giorniPreavviso} GG PRIMA MAXIRATA | FORO: ${safeText(data.foroCompetente.toUpperCase())}`,
    pageWidth - margin - 5,
    y + 22.3,
    {
      align: 'right',
    }
  );

  y += 29;

  // Compact Vehicle & Economic Summary Grid (NO Società Finanziaria / NO N° Contratto / NO Data Scadenza)
  const summaryCells: Array<{ label: string; value: string }> = [
    { label: 'VEICOLO (MARCA / MODELLO / ALLESTIMENTO)', value: `${data.marca} ${data.modello} - ${data.allestimento}` },
    { label: 'TARGA / TELAIO (VIN)', value: `${data.targa} / ${data.telaio}` },
    { label: 'ALIMENTAZIONE / CAMBIO / TIPOLOGIA', value: `${data.alimentazione} | ${data.cambio} | ${data.tipoVendita}` },
    { label: 'KM INIZIALI / PERCORRENZA ANNUA', value: `${formatItalianNumber(data.kmConsegna, 0)} km | ${formatItalianNumber(data.kmAnnui, 0)} km/anno` },
    { label: 'PREZZO DI VENDITA VEICOLO', value: formatEuro(data.prezzoVendita) },
    { label: 'DURATA VGF / KILOMETRI TOTALI', value: `${data.durataMesi} mesi | ${formatItalianNumber(data.kmTotali, 0)} km totali` },
  ];

  const cellW = contentWidth / 2;
  for (let i = 0; i < summaryCells.length; i += 2) {
    const left = summaryCells[i];
    const right = summaryCells[i + 1];
    const rowH = 9.8;

    if (Math.floor(i / 2) % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(margin, y, contentWidth, rowH, 'F');
    }
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.rect(margin, y, cellW, rowH, 'S');
    doc.rect(margin + cellW, y, cellW, rowH, 'S');

    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.4);
    doc.text(safeText(left.label), margin + 3, y + 3.4);
    doc.setTextColor(11, 31, 66);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.text(safeText(left.value).slice(0, 50), margin + 3, y + 7.8);

    if (right) {
      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.4);
      doc.text(safeText(right.label), margin + cellW + 3, y + 3.4);
      doc.setTextColor(11, 31, 66);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.4);
      doc.text(safeText(right.value).slice(0, 50), margin + cellW + 3, y + 7.8);
    }

    y += rowH;
  }

  y += 5;

  // Legal Articles Section Header
  doc.setFillColor(11, 31, 66);
  doc.rect(margin, y, contentWidth, 6.8, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('CONDIZIONI GENERALI E CLAUSOLE LEGALI DEL PATTO DI RIACQUISTO', margin + 3.5, y + 4.7);
  y += 10;

  // Render All Articles with rich bold text and automatic pagination
  const articles = buildBuybackLegalArticles(data);
  const lineH = 4.0;

  for (const art of articles) {
    const firstParaLines = measureRichParagraphLines(doc, art.paragraphs[0] || '', contentWidth, 8.1);
    const minBlockHeight = 5.5 + Math.min(firstParaLines, 3) * lineH + 2;
    y = ensureSpace(minBlockHeight);

    doc.setTextColor(11, 31, 66);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.6);
    doc.text(safeText(`${art.number} - ${art.title}`), margin, y);
    y += 4.4;

    for (const para of art.paragraphs) {
      y = drawRichParagraph(
        doc,
        para,
        margin,
        y,
        contentWidth,
        lineH,
        8.1,
        [30, 41, 59],
        [11, 31, 66],
        ensureSpace
      );
      y += 1.4;
    }

    y += 1.8;
  }

  // Signature Block #1 + Doppia Sottoscrizione Artt. 1341-1342 c.c.
  y = ensureSpace(82);
  y += 2;

  y = drawRichParagraph(
    doc,
    `Letto, confermato e sottoscritto in **${data.concessionariaSede || 'Prato'}**, lì **${formatIsoDateIt(data.dataStipula)}**.`,
    margin,
    y,
    contentWidth,
    4.2,
    8.3,
    [51, 65, 85],
    [11, 31, 66]
  );
  y += 4.5;

  const sigW = (contentWidth - 14) / 2;

  // Left: Concessionaria + Printed Vendor Name right above signature line
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.1);
  doc.text(safeText(`LA CONCESSIONARIA (${data.concessionariaRagioneSociale})`), margin, y);

  doc.setTextColor(11, 31, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.text(safeText(`Consulente Vendite: ${data.consulenteNome}`), margin, y + 4.8);

  // Right: Cliente + Printed Client Name right above signature line
  doc.setTextColor(100, 116, 139);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.1);
  doc.text('IL CLIENTE', margin + sigW + 14, y);

  doc.setTextColor(11, 31, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.text(safeText(data.clienteNome), margin + sigW + 14, y + 4.8);

  // Signature lines with clear room for handwritten signature
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  doc.line(margin, y + 17.5, margin + sigW, y + 17.5);
  doc.line(margin + sigW + 14, y + 17.5, margin + contentWidth, y + 17.5);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(7.1);
  doc.text(
    safeText(`Firma ${data.consulenteNome} / Timbro Concessionaria`),
    margin,
    y + 21.5
  );
  doc.text('Firma per esteso del Cliente', margin + sigW + 14, y + 21.5);

  y += 28;

  // Mandatory Double Signature Box ex Artt. 1341 e 1342 c.c.
  const volturaLabel =
    data.speseVolturaACarico === 'CLIENTE'
      ? 'spese di voltura integralmente a carico del Cliente'
      : 'spese di voltura a carico della Concessionaria';
  const vessatorieText = `Ai sensi e per gli effetti degli artt. 1341 e 1342 c.c., il Cliente **${data.clienteNome}** dichiara di aver letto attentamente, compreso e specificamente approvato per iscritto le seguenti clausole del presente Patto di Riacquisto: **Art. 2** (Facoltà alla scadenza della maxirata finale e compensazione addebiti); **Art. 3** (Durata **${data.durataMesi} mesi**, percorrenza **${formatItalianNumber(data.kmTotali, 0)} km**, costo eccedenza **${formatEuro(data.costoEccedenzaKm)}/km** e soglia decadenza **+${data.sogliaDecadenzaKmPercent}%**); **Art. 4** (${volturaLabel}); **Art. 5** (Stato d'uso, perizia, franchigia danni **${formatEuro(data.franchigiaDanni)}** e battistrada **${formatItalianNumber(data.battistradaMinMm, 1)} mm**); **Art. 6** (Obbligo manutenzione programmata e penale **${formatEuro(data.penaleMancataManutenzione)}**); **Art. 7** (Obbligo di comunicazione scritta almeno **${data.giorniPreavviso} giorni prima della scadenza della maxirata finale del finanziamento**); **Art. 8** (Libertà da vincoli, bollo e sanzioni); **Art. 9** (Cause di decadenza); **Art. 10** (Foro competente di **${data.foroCompetente || 'Prato'}**).`;

  const vessLineCount = measureRichParagraphLines(doc, vessatorieText, contentWidth - 8, 7.5);
  const boxH = Math.max(36, 12 + vessLineCount * 3.6 + 15);
  y = ensureSpace(boxH + 2);

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(11, 31, 66);
  doc.setLineWidth(0.5);
  doc.roundedRect(margin, y, contentWidth, boxH, 2, 2, 'FD');

  doc.setTextColor(176, 0, 20);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.1);
  doc.text(
    'APPROVAZIONE SPECIFICA DI CLAUSOLE AI SENSI DEGLI ARTT. 1341 E 1342 DEL CODICE CIVILE',
    margin + 4,
    y + 5.8
  );

  drawRichParagraph(
    doc,
    vessatorieText,
    margin + 4,
    y + 10.6,
    contentWidth - 8,
    3.6,
    7.5,
    [30, 41, 59],
    [11, 31, 66]
  );

  const lineY = y + boxH - 7.5;
  doc.setTextColor(11, 31, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.text(safeText(data.clienteNome), margin + sigW + 14, lineY - 7.5);

  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  doc.line(margin + sigW + 14, lineY, margin + contentWidth - 4, lineY);
  doc.setTextColor(11, 31, 66);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.text('IL CLIENTE (Seconda firma obbligatoria ex artt. 1341-1342 c.c.)', margin + sigW + 14, lineY + 3.8);

  const endPage = doc.getNumberOfPages();
  return { startPage, endPage };
}

export function stampBuybackFooters(
  doc: jsPDF,
  data: BuybackPactData,
  startPage: number,
  endPage: number
): void {
  const totalPages = doc.getNumberOfPages();
  for (let p = startPage; p <= endPage; p += 1) {
    doc.setPage(p);
    drawPageFooter(doc, data, p, totalPages);
  }
}

export function downloadBuybackPactPdf(data: BuybackPactData): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const { startPage, endPage } = appendBuybackPactPagesToDoc(doc, data, false);
  stampBuybackFooters(doc, data, startPage, endPage);

  const slug =
    sanitizeFileSlug(`${data.numeroPatto}_${data.clienteNome}_${data.marca}_${data.modello}`) ||
    'Patto_Riacquisto_FreeValue';
  doc.save(`Patto_Riacquisto_FreeValue_${slug}.pdf`);
}
