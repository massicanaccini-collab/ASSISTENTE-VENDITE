import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import type {
  BackOfficeAccessoryServiceItem,
  BackOfficeInsideaOriginType,
  BackOfficeInsideaPolicyLine,
  BackOfficeInsideaPolicyMode,
  BackOfficeInsideaPolicyType,
  BackOfficeInsideaPracticeDoc,
  BackOfficeInsideaPracticeDraft,
  BackOfficeSaleCompany,
  BackOfficeSaleDoc,
  UserProfileDoc,
} from '../types';
import {
  BO_SALE_COMPANY_META,
  isBackOfficeOwnerAdmin,
  isFiManagerUser,
  resolveFiAssicurazioneKind,
} from './backOfficeSalesService';
import { canonicalizeSellerName } from '../utils/sellerGrouping';

export const BO_INSIDEA_COLLECTION = 'backoffice_insidea_practices';
const BO_SALES_COUNTERS_COLLECTION = 'backoffice_sales_counters';

export const INSIDEA_FLEX_FREE_RENEWALS_LIMIT = 4;
export const INSIDEA_STANDARD_COMMISSION_PERC = 45;
export const MAX_INSIDEA_POLICIES_PER_PRACTICE = 15;

export const INSIDEA_POLICY_TYPE_OPTIONS: {
  value: BackOfficeInsideaPolicyType;
  label: string;
  defaultPerc: number;
  supportsRenewals: boolean;
}[] = [
  { value: 'FLEXY', label: 'Insidea Flexy', defaultPerc: 45, supportsRenewals: true },
  { value: 'SHIELD_PACK', label: 'Insidea Shield Pack', defaultPerc: 45, supportsRenewals: false },
  { value: 'LUXURY', label: 'Insidea Luxury', defaultPerc: 45, supportsRenewals: false },
  { value: 'ONE_SHOT', label: 'Insidea One Shot', defaultPerc: 45, supportsRenewals: false },
  { value: 'FURTO_INCENDIO', label: 'Furto & Incendio (Insidea)', defaultPerc: 45, supportsRenewals: false },
  { value: 'COLLISIONE', label: 'Collisione (Insidea)', defaultPerc: 45, supportsRenewals: false },
  { value: 'KASKO', label: 'Kasko (Insidea)', defaultPerc: 40, supportsRenewals: false },
  { value: 'DRIVE_ASSIST', label: 'Drive Assist (Insidea)', defaultPerc: 50, supportsRenewals: false },
  { value: 'ALTRO_INSIDEA', label: 'Altra Polizza Insidea', defaultPerc: 45, supportsRenewals: false },
];

export const INSIDEA_ORIGIN_LABELS: Record<BackOfficeInsideaOriginType, string> = {
  VENDUTO_RATEALE: 'Venduto Rateale',
  VENDUTO_CONTANTI: 'Venduto Contanti',
  RINNOVO_MANUALE: 'Rinnovo Manuale',
  PRATICA_VECCHIA: 'Pratica Vecchia / Pregressa',
};

function roundCurrency(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

function cleanDateString(raw: string | undefined | null): string {
  const s = (raw || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
  return s;
}

function generateInsideaPracticeId(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds()),
  ].join('');
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let rand = '';
  for (let i = 0; i < 6; i++) {
    rand += chars[Math.floor(Math.random() * chars.length)];
  }
  return `ins_${stamp}_${rand}`;
}

export function createInsideaPolicyLineId(prefix = 'pol'): string {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let rand = '';
  for (let i = 0; i < 6; i++) {
    rand += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}_${rand}`;
}

function companySlug(company: BackOfficeSaleCompany): string {
  return company === 'NUOVA 4M SRL' ? 'nuova_4m_srl' : 'palmucci_spa';
}

export function getInsideaProtocolPreview(dataAttivazione?: string): string {
  const cleaned = cleanDateString(dataAttivazione);
  const year = cleaned ? cleaned.slice(0, 4) : String(new Date().getFullYear());
  return `${year}/INS00001+`;
}

/**
 * Calcola la provvigione e l'aliquota effettiva di una singola riga polizza Insidea
 * secondo le regole operative Gruppo Palmucci:
 * - SHIELD_PACK, LUXURY, ONE_SHOT: SEMPRE 45% di provvigione
 * - FLEXY VENDITA: SEMPRE 45% su attivazione e su ogni rinnovo
 * - FLEXY OMAGGIO: i primi 4 rinnovi (numeroRinnovo 1..4, o 0 se attivazione omaggio iniziale)
 *   si considerano nel FATTURATO Insidea ma NON generano provvigione (€ 0,00);
 *   dal 5° rinnovo in poi (numeroRinnovo >= 5) generano provvigione al 45%.
 * - Polizze Insidea da finanziamento (Furto & Incendio, Collisione, Kasko, Drive Assist, Altro):
 *   applicano la percentuale di provvigione configurata (default 45/40/50%).
 */
export function computeInsideaPolicyLine(line: {
  id: string;
  tipoPolizza: BackOfficeInsideaPolicyType;
  nome: string;
  modalita: BackOfficeInsideaPolicyMode;
  numeroRinnovo: number;
  durataMesi: number;
  importoFatturato: number;
  provvigionePerc?: number;
}): BackOfficeInsideaPolicyLine & {
  isFlexyOmaggioNoCommission: boolean;
  commissionRuleLabel: string;
} {
  const tipo = line.tipoPolizza || 'FLEXY';
  const modalita: BackOfficeInsideaPolicyMode =
    line.modalita === 'OMAGGIO' ? 'OMAGGIO' : 'VENDITA';
  const importoFatturato = roundCurrency(
    Math.max(0, Math.min(1000000, Number(line.importoFatturato) || 0))
  );
  const durataMesi = Math.max(0, Math.min(120, Math.floor(Number(line.durataMesi) || 0)));

  let numeroRinnovo = Math.max(0, Math.min(99, Math.floor(Number(line.numeroRinnovo) || 0)));
  if (tipo !== 'FLEXY') {
    numeroRinnovo = 0;
  }

  const presetMeta = INSIDEA_POLICY_TYPE_OPTIONS.find((o) => o.value === tipo);
  const isFixed45Type =
    tipo === 'FLEXY' || tipo === 'SHIELD_PACK' || tipo === 'LUXURY' || tipo === 'ONE_SHOT';

  const rawPerc = Number(line.provvigionePerc);
  const basePerc = isFixed45Type
    ? INSIDEA_STANDARD_COMMISSION_PERC
    : Number.isFinite(rawPerc) && rawPerc >= 0 && rawPerc <= 100
      ? roundCurrency(rawPerc)
      : presetMeta?.defaultPerc ?? INSIDEA_STANDARD_COMMISSION_PERC;

  const isFlexyOmaggioNoCommission =
    tipo === 'FLEXY' &&
    modalita === 'OMAGGIO' &&
    numeroRinnovo <= INSIDEA_FLEX_FREE_RENEWALS_LIMIT;

  const provvigionePerc = isFlexyOmaggioNoCommission ? 0 : basePerc;
  const provvigioneImporto = isFlexyOmaggioNoCommission
    ? 0
    : roundCurrency((importoFatturato * provvigionePerc) / 100);

  let commissionRuleLabel = `Provvigione ${provvigionePerc}%`;
  if (tipo === 'FLEXY') {
    if (modalita === 'OMAGGIO') {
      if (isFlexyOmaggioNoCommission) {
        const rinLabel = numeroRinnovo > 0 ? `Rinnovo #${numeroRinnovo}/4` : 'Attivazione / Primi 4 rinnovi';
        commissionRuleLabel = `Flexy Omaggio (${rinLabel}): nel Fatturato, Provv. € 0,00`;
      } else {
        commissionRuleLabel = `Flexy Omaggio (Rinnovo #${numeroRinnovo} ≥ 5): Provv. 45%`;
      }
    } else {
      commissionRuleLabel =
        numeroRinnovo > 0
          ? `Flexy Venduta (Rinnovo #${numeroRinnovo}): Provv. 45%`
          : 'Flexy Venduta: Provv. 45%';
    }
  } else if (tipo === 'SHIELD_PACK' || tipo === 'LUXURY' || tipo === 'ONE_SHOT') {
    commissionRuleLabel = `${presetMeta?.label || tipo}: Provv. fissa 45%`;
  }

  return {
    id: (line.id || createInsideaPolicyLineId()).trim().slice(0, 60),
    tipoPolizza: tipo,
    nome: (line.nome || presetMeta?.label || 'Polizza Insidea').trim().slice(0, 120),
    modalita,
    numeroRinnovo,
    durataMesi,
    importoFatturato,
    provvigionePerc,
    provvigioneImporto,
    isFlexyOmaggioNoCommission,
    commissionRuleLabel,
  };
}

export function computeInsideaPracticeTotals(polizze: BackOfficeInsideaPolicyLine[]): {
  totaleFatturato: number;
  totaleProvvigioni: number;
  polizzeNormalized: BackOfficeInsideaPolicyLine[];
} {
  let totaleFatturato = 0;
  let totaleProvvigioni = 0;
  const polizzeNormalized: BackOfficeInsideaPolicyLine[] = [];

  for (const raw of (polizze || []).slice(0, MAX_INSIDEA_POLICIES_PER_PRACTICE)) {
    const calc = computeInsideaPolicyLine(raw);
    totaleFatturato += calc.importoFatturato;
    totaleProvvigioni += calc.provvigioneImporto;
    polizzeNormalized.push({
      id: calc.id,
      tipoPolizza: calc.tipoPolizza,
      nome: calc.nome,
      modalita: calc.modalita,
      numeroRinnovo: calc.numeroRinnovo,
      durataMesi: calc.durataMesi,
      importoFatturato: calc.importoFatturato,
      provvigionePerc: calc.provvigionePerc,
      provvigioneImporto: calc.provvigioneImporto,
    });
  }

  return {
    totaleFatturato: roundCurrency(totaleFatturato),
    totaleProvvigioni: roundCurrency(totaleProvvigioni),
    polizzeNormalized,
  };
}

/**
 * Riconosce se un servizio accessorio registrato nel Venduto (Contanti o Rateale)
 * è una polizza Insidea (Flexy, Shield Pack, Luxury, One Shot o menzione "Insidea").
 */
export function isAccessoryServiceInsidea(srv: BackOfficeAccessoryServiceItem): boolean {
  const code = (srv.code || '').toUpperCase();
  const nome = (srv.nome || '').toUpperCase();
  const desc = (srv.descrizione || '').toUpperCase();
  const joined = `${code} ${nome} ${desc}`;
  return (
    code.startsWith('INSIDEA_') ||
    joined.includes('INSIDEA') ||
    joined.includes('FLEXY') ||
    joined.includes('SHIELD PACK') ||
    joined.includes('SHIELD_PACK') ||
    joined.includes('ONE SHOT') ||
    joined.includes('ONE_SHOT') ||
    (joined.includes('LUXURY') && !joined.includes('GARANZIA'))
  );
}

function mapAccessoryServiceToPolicyType(srv: BackOfficeAccessoryServiceItem): BackOfficeInsideaPolicyType {
  const joined = `${srv.code || ''} ${srv.nome || ''} ${srv.descrizione || ''}`.toUpperCase();
  if (joined.includes('FLEXY')) return 'FLEXY';
  if (joined.includes('SHIELD')) return 'SHIELD_PACK';
  if (joined.includes('LUXURY')) return 'LUXURY';
  if (joined.includes('ONE SHOT') || joined.includes('ONE_SHOT') || joined.includes('ONESHOT')) {
    return 'ONE_SHOT';
  }
  return 'ALTRO_INSIDEA';
}

function mapFiServizioToPolicyType(name: string): BackOfficeInsideaPolicyType {
  const up = (name || '').toUpperCase();
  if (up.includes('FLEXY')) return 'FLEXY';
  if (up.includes('SHIELD')) return 'SHIELD_PACK';
  if (up.includes('LUXURY')) return 'LUXURY';
  if (up.includes('ONE SHOT') || up.includes('ONESHOT')) return 'ONE_SHOT';
  if (up.includes('FURTO') || up.includes('INCENDIO')) return 'FURTO_INCENDIO';
  if (up.includes('COLLISION')) return 'COLLISIONE';
  if (up.includes('KASKO')) return 'KASKO';
  if (up.includes('DRIVE') || up.includes('ASSIST')) return 'DRIVE_ASSIST';
  return 'ALTRO_INSIDEA';
}

/**
 * Estrae tutte le polizze Insidea vendute su un contratto del Venduto
 * (sia da `serviziAccessori` su Contanti/Rateale sia da `fiServiziDettaglio`
 * quando la compagnia assicurativa del finanziamento è `INSIDEA`).
 */
export function extractSaleInsideaPolicies(sale: BackOfficeSaleDoc): BackOfficeInsideaPolicyLine[] {
  const lines: BackOfficeInsideaPolicyLine[] = [];

  // 1) Polizze Insidea da Servizi Accessori del contratto (Contanti e Rateale)
  const accessoryList = Array.isArray(sale.serviziAccessori) ? sale.serviziAccessori : [];
  for (const srv of accessoryList) {
    if (!isAccessoryServiceInsidea(srv)) continue;
    const tipo = mapAccessoryServiceToPolicyType(srv);
    const modalita: BackOfficeInsideaPolicyMode = srv.modalita === 'OMAGGIO' ? 'OMAGGIO' : 'VENDITA';
    const importo = roundCurrency(Number(srv.importo) || 0);
    const calc = computeInsideaPolicyLine({
      id: createInsideaPolicyLineId('acc'),
      tipoPolizza: tipo,
      nome: srv.nome || INSIDEA_POLICY_TYPE_OPTIONS.find((o) => o.value === tipo)?.label || 'Polizza Insidea',
      modalita,
      numeroRinnovo: tipo === 'FLEXY' ? (modalita === 'OMAGGIO' ? 1 : 0) : 0,
      durataMesi: 0,
      importoFatturato: importo,
      provvigionePerc: 45,
    });
    lines.push({
      id: calc.id,
      tipoPolizza: calc.tipoPolizza,
      nome: calc.nome,
      modalita: calc.modalita,
      numeroRinnovo: calc.numeroRinnovo,
      durataMesi: calc.durataMesi,
      importoFatturato: calc.importoFatturato,
      provvigionePerc: calc.provvigionePerc,
      provvigioneImporto: calc.provvigioneImporto,
    });
  }

  // 2) Polizze Insidea abbinate al finanziamento (fiAssicurazione === INSIDEA)
  const isFiInsidea = resolveFiAssicurazioneKind(sale.fiAssicurazione || '') === 'INSIDEA';
  if (isFiInsidea) {
    const fiItems = Array.isArray(sale.fiServiziDettaglio) ? sale.fiServiziDettaglio : [];
    const activeFiItems = fiItems.filter(
      (item) =>
        Boolean(item.attivo) &&
        ((Number(item.importo) || 0) > 0 || (Number(item.durataMesi) || 0) > 0)
    );
    for (const item of activeFiItems) {
      // Ignora VN e CPI se non hanno importo (VN è flag valore a nuovo)
      if ((Number(item.importo) || 0) <= 0 && (item.nome || '').toUpperCase() === 'VN') continue;
      const tipo = mapFiServizioToPolicyType(item.nome);
      const importo = roundCurrency(Number(item.importo) || 0);
      const perc =
        tipo === 'FLEXY' || tipo === 'SHIELD_PACK' || tipo === 'LUXURY' || tipo === 'ONE_SHOT'
          ? 45
          : Number.isFinite(Number(item.provvPerc)) && Number(item.provvPerc) > 0
            ? Number(item.provvPerc)
            : 45;

      const calc = computeInsideaPolicyLine({
        id: createInsideaPolicyLineId('fi'),
        tipoPolizza: tipo,
        nome: item.nome || 'Polizza Insidea',
        modalita: 'VENDITA',
        numeroRinnovo: 0,
        durataMesi: Number(item.durataMesi) || 0,
        importoFatturato: importo,
        provvigionePerc: perc,
      });
      lines.push({
        id: calc.id,
        tipoPolizza: calc.tipoPolizza,
        nome: calc.nome,
        modalita: calc.modalita,
        numeroRinnovo: calc.numeroRinnovo,
        durataMesi: calc.durataMesi,
        importoFatturato: calc.importoFatturato,
        provvigionePerc: calc.provvigionePerc,
        provvigioneImporto: calc.provvigioneImporto,
      });
    }

    // Caso in cui l'operatore ha selezionato assicurazione INSIDEA ma non ha ancora compilato importi nel dettaglio
    if (lines.length === 0) {
      const fallback = computeInsideaPolicyLine({
        id: createInsideaPolicyLineId('fi'),
        tipoPolizza: 'FURTO_INCENDIO',
        nome: 'Polizza Insidea (da Finanziamento)',
        modalita: 'VENDITA',
        numeroRinnovo: 0,
        durataMesi: Number(sale.fiDurataMesi) || 0,
        importoFatturato: roundCurrency(Number(sale.fiTotaleImportoServizi) || 0),
        provvigionePerc: 45,
      });
      lines.push({
        id: fallback.id,
        tipoPolizza: fallback.tipoPolizza,
        nome: fallback.nome,
        modalita: fallback.modalita,
        numeroRinnovo: fallback.numeroRinnovo,
        durataMesi: fallback.durataMesi,
        importoFatturato: fallback.importoFatturato,
        provvigionePerc: fallback.provvigionePerc,
        provvigioneImporto: fallback.provvigioneImporto,
      });
    }
  }

  return lines;
}

export function saleHasInsideaPolicies(sale: BackOfficeSaleDoc): boolean {
  if (sale.statoPratica === 'ANNULLATA') return false;
  const hasAccessoryInsidea = (Array.isArray(sale.serviziAccessori) ? sale.serviziAccessori : []).some(
    isAccessoryServiceInsidea
  );
  if (hasAccessoryInsidea) return true;
  if (resolveFiAssicurazioneKind(sale.fiAssicurazione || '') === 'INSIDEA') {
    const activeFi = (Array.isArray(sale.fiServiziDettaglio) ? sale.fiServiziDettaglio : []).some(
      (it) =>
        Boolean(it.attivo) &&
        ((Number(it.importo) || 0) > 0 || (Number(it.durataMesi) || 0) > 0)
    );
    return (
      activeFi ||
      (Number(sale.fiTotaleImportoServizi) || 0) > 0 ||
      (Number(sale.fiTotaleRemunerazioneServizi) || 0) > 0
    );
  }
  return false;
}

export function buildInsideaDraftFromSale(
  sale: BackOfficeSaleDoc,
  todayIso: string
): BackOfficeInsideaPracticeDraft {
  const isContanti = sale.modalitaPagamento === 'CONTANTI';
  const polizze = extractSaleInsideaPolicies(sale);
  return {
    company: sale.company,
    originType: isContanti ? 'VENDUTO_CONTANTI' : 'VENDUTO_RATEALE',
    sourceSaleId: sale.id,
    numeroContratto: sale.numeroContratto || '',
    modalitaPagamentoOrigine: sale.modalitaPagamento || '',
    dataAttivazione: todayIso,
    codiceCliente: sale.codiceCliente || '',
    clienteNome: sale.clienteNome || '',
    venditoreNome: canonicalizeSellerName(sale.venditoreNome),
    sede: sale.sede || BO_SALE_COMPANY_META[sale.company].defaultSede,
    marca: sale.marca || '',
    modello: sale.modello || '',
    targa: sale.targa || '',
    telaio: sale.telaio || '',
    polizze:
      polizze.length > 0
        ? polizze
        : [
            computeInsideaPolicyLine({
              id: createInsideaPolicyLineId(),
              tipoPolizza: 'FLEXY',
              nome: 'Insidea Flexy',
              modalita: 'VENDITA',
              numeroRinnovo: 0,
              durataMesi: 0,
              importoFatturato: 0,
              provvigionePerc: 45,
            }),
          ],
    note: '',
  };
}

export function buildRenewalDraftFromPractice(
  practice: BackOfficeInsideaPracticeDoc,
  todayIso: string
): BackOfficeInsideaPracticeDraft {
  const flexyLines = practice.polizze.filter((p) => p.tipoPolizza === 'FLEXY');
  const sourceLines = flexyLines.length > 0 ? flexyLines : practice.polizze.slice(0, 1);

  const nextPolizze: BackOfficeInsideaPolicyLine[] = sourceLines.map((p) => {
    const nextRinnovo =
      p.tipoPolizza === 'FLEXY' ? Math.min(99, (Number(p.numeroRinnovo) || 0) + 1) : 0;
    const calc = computeInsideaPolicyLine({
      id: createInsideaPolicyLineId('rin'),
      tipoPolizza: p.tipoPolizza,
      nome: p.nome,
      modalita: p.modalita,
      numeroRinnovo: nextRinnovo,
      durataMesi: p.durataMesi,
      importoFatturato: p.importoFatturato,
      provvigionePerc: p.provvigionePerc,
    });
    return {
      id: calc.id,
      tipoPolizza: calc.tipoPolizza,
      nome: calc.nome,
      modalita: calc.modalita,
      numeroRinnovo: calc.numeroRinnovo,
      durataMesi: calc.durataMesi,
      importoFatturato: calc.importoFatturato,
      provvigionePerc: calc.provvigionePerc,
      provvigioneImporto: calc.provvigioneImporto,
    };
  });

  return {
    company: practice.company,
    originType: 'RINNOVO_MANUALE',
    sourceSaleId: practice.sourceSaleId || '',
    numeroContratto: practice.numeroContratto || '',
    modalitaPagamentoOrigine: practice.modalitaPagamentoOrigine || '',
    dataAttivazione: todayIso,
    codiceCliente: practice.codiceCliente || '',
    clienteNome: practice.clienteNome || '',
    venditoreNome: canonicalizeSellerName(practice.venditoreNome),
    sede: practice.sede || BO_SALE_COMPANY_META[practice.company].defaultSede,
    marca: practice.marca || '',
    modello: practice.modello || '',
    targa: practice.targa || '',
    telaio: practice.telaio || '',
    polizze: nextPolizze,
    note: practice.protocollo ? `Rinnovo collegato a prot. ${practice.protocollo}` : '',
  };
}

/**
 * Alloca atomicamente il protocollo progressivo Insidea nel formato
 * `{ANNO}/INS{5_CIFRE}` (es. `2026/INS00001`).
 */
async function allocateInsideaProtocol(
  company: BackOfficeSaleCompany,
  dataAttivazione: string,
  actorUid: string
): Promise<{ protocollo: string; year: string; seq: number }> {
  const year = dataAttivazione.slice(0, 4);
  const prefix = `INS_${year}`;
  const counterId = `${companySlug(company)}_${prefix}`;
  const counterPath = `${BO_SALES_COUNTERS_COLLECTION}/${counterId}`;
  const counterRef = doc(db, BO_SALES_COUNTERS_COLLECTION, counterId);

  try {
    const nextSeq = await runTransaction(db, async (tx) => {
      const snap = await tx.get(counterRef);
      const rawSeq = snap.exists() ? Number(snap.data()?.lastSeq ?? 0) : 0;
      const prevSeq = Number.isFinite(rawSeq) && rawSeq >= 0 ? Math.floor(rawSeq) : 0;
      const seq = prevSeq + 1;

      if (snap.exists()) {
        tx.update(counterRef, {
          lastSeq: seq,
          updatedByUid: actorUid,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(counterRef, {
          id: counterId,
          company,
          prefix,
          lastSeq: seq,
          updatedByUid: actorUid,
          updatedAt: serverTimestamp(),
        });
      }
      return seq;
    });

    const protocollo = `${year}/INS${String(nextSeq).padStart(5, '0')}`;
    return { protocollo, year, seq: nextSeq };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, counterPath);
    throw err;
  }
}

function normalizeInsideaDoc(id: string, raw: Record<string, any>): BackOfficeInsideaPracticeDoc {
  const company: BackOfficeSaleCompany =
    raw.company === 'NUOVA 4M SRL' ? 'NUOVA 4M SRL' : 'PALMUCCI SPA';
  const rawPolizze = Array.isArray(raw.polizze) ? raw.polizze : [];
  const { totaleFatturato, totaleProvvigioni, polizzeNormalized } =
    computeInsideaPracticeTotals(rawPolizze);

  return {
    id,
    company,
    societa:
      raw.societa === 'Nuova 4M S.r.l.' ? 'Nuova 4M S.r.l.' : 'Dott. M. Palmucci S.p.A.',
    originType:
      raw.originType === 'VENDUTO_RATEALE' ||
      raw.originType === 'VENDUTO_CONTANTI' ||
      raw.originType === 'RINNOVO_MANUALE' ||
      raw.originType === 'PRATICA_VECCHIA'
        ? raw.originType
        : 'PRATICA_VECCHIA',
    sourceSaleId: typeof raw.sourceSaleId === 'string' ? raw.sourceSaleId : '',
    numeroContratto: typeof raw.numeroContratto === 'string' ? raw.numeroContratto : '',
    modalitaPagamentoOrigine:
      raw.modalitaPagamentoOrigine === 'CONTANTI' ||
      raw.modalitaPagamentoOrigine === 'FINANZIAMENTO' ||
      raw.modalitaPagamentoOrigine === 'LEASING' ||
      raw.modalitaPagamentoOrigine === 'NOLEGGIO'
        ? raw.modalitaPagamentoOrigine
        : '',
    protocollo: typeof raw.protocollo === 'string' ? raw.protocollo : '',
    dataAttivazione: typeof raw.dataAttivazione === 'string' ? raw.dataAttivazione : '',
    meseCompetenza: typeof raw.meseCompetenza === 'string' ? raw.meseCompetenza : '',
    codiceCliente: typeof raw.codiceCliente === 'string' ? raw.codiceCliente : '',
    clienteNome: typeof raw.clienteNome === 'string' ? raw.clienteNome : '',
    venditoreNome:
      typeof raw.venditoreNome === 'string' ? canonicalizeSellerName(raw.venditoreNome) : '',
    sede: typeof raw.sede === 'string' ? raw.sede : '',
    marca: typeof raw.marca === 'string' ? raw.marca : '',
    modello: typeof raw.modello === 'string' ? raw.modello : '',
    targa: typeof raw.targa === 'string' ? raw.targa : '',
    telaio: typeof raw.telaio === 'string' ? raw.telaio : '',
    polizze: polizzeNormalized,
    totaleFatturato: Number.isFinite(Number(raw.totaleFatturato))
      ? roundCurrency(Number(raw.totaleFatturato))
      : totaleFatturato,
    totaleProvvigioni: Number.isFinite(Number(raw.totaleProvvigioni))
      ? roundCurrency(Number(raw.totaleProvvigioni))
      : totaleProvvigioni,
    note: typeof raw.note === 'string' ? raw.note : '',
    createdByUid: typeof raw.createdByUid === 'string' ? raw.createdByUid : '',
    createdByName: typeof raw.createdByName === 'string' ? raw.createdByName : '',
    updatedByUid: typeof raw.updatedByUid === 'string' ? raw.updatedByUid : '',
    updatedByName: typeof raw.updatedByName === 'string' ? raw.updatedByName : '',
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function subscribeBackOfficeInsideaPractices(
  company: BackOfficeSaleCompany,
  onData: (items: BackOfficeInsideaPracticeDoc[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, BO_INSIDEA_COLLECTION),
    where('company', '==', company),
    limit(1000)
  );

  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) =>
        normalizeInsideaDoc(d.id, (d.data() as Record<string, any>) || {})
      );
      items.sort((a, b) => {
        const dateCmp = (b.dataAttivazione || '').localeCompare(a.dataAttivazione || '');
        if (dateCmp !== 0) return dateCmp;
        return (b.protocollo || '').localeCompare(a.protocollo || '');
      });
      onData(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, BO_INSIDEA_COLLECTION);
      } catch (wrapped) {
        if (onError) onError(wrapped as Error);
      }
    }
  );
}

function validateAndBuildPracticeFields(draft: BackOfficeInsideaPracticeDraft) {
  const dataAttivazione = cleanDateString(draft.dataAttivazione);
  if (!dataAttivazione) {
    throw new Error('Inserisci una Data di Attivazione Insidea valida.');
  }
  const clienteNome = (draft.clienteNome || '').trim().slice(0, 140);
  if (!clienteNome) {
    throw new Error('Inserisci Cognome e Nome / Ragione Sociale del cliente.');
  }
  if (!Array.isArray(draft.polizze) || draft.polizze.length === 0) {
    throw new Error('Aggiungi almeno una polizza Insidea alla pratica.');
  }
  if (draft.polizze.length > MAX_INSIDEA_POLICIES_PER_PRACTICE) {
    throw new Error(`Puoi registrare al massimo ${MAX_INSIDEA_POLICIES_PER_PRACTICE} polizze per pratica.`);
  }

  const { totaleFatturato, totaleProvvigioni, polizzeNormalized } = computeInsideaPracticeTotals(
    draft.polizze
  );
  const hasPositiveValue = polizzeNormalized.some((p) => p.importoFatturato > 0);
  if (!hasPositiveValue) {
    throw new Error('Inserisci un importo Fatturato Insidea maggiore di € 0,00 su almeno una polizza.');
  }

  return {
    originType: draft.originType,
    sourceSaleId: (draft.sourceSaleId || '').trim().slice(0, 60),
    numeroContratto: (draft.numeroContratto || '').trim().toUpperCase().slice(0, 40),
    modalitaPagamentoOrigine: draft.modalitaPagamentoOrigine || '',
    dataAttivazione,
    meseCompetenza: dataAttivazione.slice(0, 7),
    codiceCliente: (draft.codiceCliente || '').trim().slice(0, 40),
    clienteNome,
    venditoreNome: canonicalizeSellerName(draft.venditoreNome).slice(0, 120),
    sede: (draft.sede || '').trim().slice(0, 80),
    marca: (draft.marca || '').trim().slice(0, 60),
    modello: (draft.modello || '').trim().slice(0, 120),
    targa: (draft.targa || '').trim().toUpperCase().slice(0, 20),
    telaio: (draft.telaio || '').trim().toUpperCase().slice(0, 40),
    polizze: polizzeNormalized,
    totaleFatturato,
    totaleProvvigioni,
    note: (draft.note || '').trim().slice(0, 1500),
  };
}

export async function createBackOfficeInsideaPractice(
  draft: BackOfficeInsideaPracticeDraft,
  userProfile: UserProfileDoc
): Promise<{ id: string; protocollo: string }> {
  if (!isFiManagerUser(userProfile)) {
    throw new Error("La registrazione dell'attivazione Insidea è riservata al profilo F&I Manager.");
  }

  const meta = BO_SALE_COMPANY_META[draft.company];
  if (!meta) {
    throw new Error('Società non valida.');
  }

  const fields = validateAndBuildPracticeFields(draft);
  const actorUid = auth.currentUser?.uid || userProfile.uid;
  const actorName =
    (userProfile.displayName || userProfile.email || auth.currentUser?.email || 'F&I Manager')
      .trim()
      .slice(0, 120) || 'F&I Manager';

  const allocated = await allocateInsideaProtocol(draft.company, fields.dataAttivazione, actorUid);
  const id = generateInsideaPracticeId();
  const path = `${BO_INSIDEA_COLLECTION}/${id}`;

  const payload = {
    id,
    company: draft.company,
    societa: meta.societa,
    ...fields,
    protocollo: allocated.protocollo,
    createdByUid: actorUid,
    createdByName: actorName,
    updatedByUid: actorUid,
    updatedByName: actorName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, BO_INSIDEA_COLLECTION, id), payload);
    return { id, protocollo: allocated.protocollo };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
    throw err;
  }
}

export async function updateBackOfficeInsideaPractice(
  practice: BackOfficeInsideaPracticeDoc,
  draft: BackOfficeInsideaPracticeDraft,
  userProfile: UserProfileDoc
): Promise<{ protocollo: string }> {
  if (!isFiManagerUser(userProfile)) {
    throw new Error('La modifica della pratica Insidea è riservata al profilo F&I Manager.');
  }

  const fields = validateAndBuildPracticeFields(draft);
  const actorUid = auth.currentUser?.uid || userProfile.uid;
  const actorName =
    (userProfile.displayName || userProfile.email || auth.currentUser?.email || 'F&I Manager')
      .trim()
      .slice(0, 120) || 'F&I Manager';

  const path = `${BO_INSIDEA_COLLECTION}/${practice.id}`;
  try {
    await updateDoc(doc(db, BO_INSIDEA_COLLECTION, practice.id), {
      ...fields,
      updatedByUid: actorUid,
      updatedByName: actorName,
      updatedAt: serverTimestamp(),
    });
    return { protocollo: practice.protocollo };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}

export async function deleteBackOfficeInsideaPractice(
  practiceId: string,
  userProfile: UserProfileDoc
): Promise<void> {
  if (!isBackOfficeOwnerAdmin(userProfile)) {
    throw new Error("Solo l'amministratore può eliminare una pratica Insidea registrata.");
  }
  const path = `${BO_INSIDEA_COLLECTION}/${practiceId}`;
  try {
    await deleteDoc(doc(db, BO_INSIDEA_COLLECTION, practiceId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    throw err;
  }
}

// ============================================================================
// SCHEDA ARCHIVIO PDF STAMPABILE ATTIVAZIONE / RINNOVO INSIDEA
// ============================================================================

function escapeHtml(raw: string): string {
  return String(raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatEurPrint(n: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(n) || 0);
}

function formatDateItPrint(iso?: string): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function printInsideaPracticeArchivioPdf(practice: BackOfficeInsideaPracticeDoc): void {
  const companyTitle =
    practice.company === 'NUOVA 4M SRL' ? 'NUOVA 4M S.R.L.' : 'PALMUCCI S.P.A.';
  const originLabel = INSIDEA_ORIGIN_LABELS[practice.originType] || practice.originType;

  const rowsHtml = practice.polizze
    .map((p) => {
      const calc = computeInsideaPolicyLine(p);
      const rinnovoText =
        p.tipoPolizza === 'FLEXY'
          ? p.numeroRinnovo > 0
            ? `Rinnovo #${p.numeroRinnovo}`
            : 'Attivazione'
          : '—';
      const modalitaBadge =
        p.modalita === 'OMAGGIO'
          ? '<span style="display:inline-block;padding:2px 6px;border-radius:4px;background:#FEF3C7;color:#92400E;font-weight:700;font-size:10px;">OMAGGIO</span>'
          : '<span style="display:inline-block;padding:2px 6px;border-radius:4px;background:#DCFCE7;color:#166534;font-weight:700;font-size:10px;">VENDITA</span>';

      return `
        <tr>
          <td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;font-weight:700;color:#0B1F42;">${escapeHtml(p.nome)}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;">${modalitaBadge}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;font-family:monospace;">${escapeHtml(rinnovoText)}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;text-align:right;font-family:monospace;font-weight:700;">${escapeHtml(formatEurPrint(p.importoFatturato))}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;text-align:right;font-family:monospace;">${calc.isFlexyOmaggioNoCommission ? '0% (1-4 om.)' : `${p.provvigionePerc}%`}</td>
          <td style="padding:8px 10px;border-bottom:1px solid #E2E8F0;text-align:right;font-family:monospace;font-weight:800;color:${calc.isFlexyOmaggioNoCommission ? '#64748B' : '#047857'};">${escapeHtml(formatEurPrint(p.provvigioneImporto))}</td>
        </tr>
      `;
    })
    .join('');

  const html = `<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="UTF-8" />
  <title>Archivio Polizza Insidea ${escapeHtml(practice.protocollo)}</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; color: #0F172A; margin: 0; padding: 0; font-size: 12px; }
    .header { display: flex; justify-content: space-between; align-items: stretch; border-bottom: 3px solid #0B1F42; padding-bottom: 14px; margin-bottom: 18px; gap: 16px; }
    .brand-title { font-size: 18px; font-weight: 900; color: #0B1F42; letter-spacing: 0.4px; }
    .brand-sub { font-size: 11px; color: #475569; margin-top: 3px; font-weight: 600; }
    .proto-box { border: 2.5px solid #B00014; background: #FFF5F5; border-radius: 10px; padding: 10px 18px; text-align: right; min-width: 230px; }
    .proto-label { font-size: 9px; font-weight: 800; letter-spacing: 1px; text-transform: uppercase; color: #B00014; }
    .proto-num { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 24px; font-weight: 900; color: #0B1F42; margin-top: 2px; letter-spacing: 0.5px; }
    .proto-date { font-size: 10px; color: #475569; margin-top: 2px; font-weight: 600; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-bottom: 16px; }
    .card { border: 1px solid #CBD5E1; border-radius: 8px; padding: 12px 14px; background: #F8FAFC; }
    .card-title { font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.8px; color: #0B1F42; margin-bottom: 8px; border-bottom: 1px solid #E2E8F0; padding-bottom: 4px; }
    .kv { display: flex; justify-content: space-between; padding: 3px 0; gap: 10px; }
    .kv-k { color: #64748B; font-size: 11px; }
    .kv-v { font-weight: 700; color: #0F172A; text-align: right; font-size: 11px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th { background: #0B1F42; color: #FFFFFF; font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; padding: 8px 10px; text-align: left; }
    .totals { display: flex; justify-content: flex-end; gap: 16px; margin-top: 16px; }
    .tot-box { border: 1px solid #CBD5E1; border-radius: 8px; padding: 10px 16px; min-width: 190px; text-align: right; }
    .tot-box.highlight { border-color: #047857; background: #ECFDF5; }
    .tot-label { font-size: 10px; font-weight: 800; text-transform: uppercase; color: #475569; }
    .tot-val { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 18px; font-weight: 900; color: #0B1F42; margin-top: 2px; }
    .tot-box.highlight .tot-val { color: #047857; }
    .footer { margin-top: 26px; padding-top: 10px; border-top: 1px solid #E2E8F0; display: flex; justify-content: space-between; font-size: 10px; color: #64748B; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand-title">${escapeHtml(companyTitle)} — REPARTO F.&amp;I. MANAGER</div>
      <div class="brand-sub">SCHEDA ARCHIVIAZIONE ATTIVAZIONE / RINNOVO POLIZZE INSIDEA</div>
      <div class="brand-sub">Origine pratica: ${escapeHtml(originLabel)}${practice.modalitaPagamentoOrigine ? ` · Pagamento veicolo: ${escapeHtml(practice.modalitaPagamentoOrigine)}` : ''}</div>
    </div>
    <div class="proto-box">
      <div class="proto-label">PROTOCOLLO INSIDEA</div>
      <div class="proto-num">${escapeHtml(practice.protocollo || '—')}</div>
      <div class="proto-date">Data Attivazione: ${escapeHtml(formatDateItPrint(practice.dataAttivazione))}</div>
    </div>
  </div>

  <div class="grid-2">
    <div class="card">
      <div class="card-title">Dati Cliente &amp; Contratto</div>
      <div class="kv"><span class="kv-k">Cliente</span><span class="kv-v">${escapeHtml(practice.clienteNome || '—')}</span></div>
      <div class="kv"><span class="kv-k">Codice Cliente</span><span class="kv-v">${escapeHtml(practice.codiceCliente || '—')}</span></div>
      <div class="kv"><span class="kv-k">Nr. Contratto Vendita</span><span class="kv-v">${escapeHtml(practice.numeroContratto || 'Pratica autonoma / manuale')}</span></div>
      <div class="kv"><span class="kv-k">Venditore / Sede</span><span class="kv-v">${escapeHtml([practice.venditoreNome, practice.sede].filter(Boolean).join(' · ') || '—')}</span></div>
    </div>
    <div class="card">
      <div class="card-title">Dati Veicolo</div>
      <div class="kv"><span class="kv-k">Marca / Modello</span><span class="kv-v">${escapeHtml([practice.marca, practice.modello].filter(Boolean).join(' ') || '—')}</span></div>
      <div class="kv"><span class="kv-k">Targa</span><span class="kv-v">${escapeHtml(practice.targa || '—')}</span></div>
      <div class="kv"><span class="kv-k">Telaio</span><span class="kv-v">${escapeHtml(practice.telaio || '—')}</span></div>
      <div class="kv"><span class="kv-k">Mese Competenza</span><span class="kv-v">${escapeHtml(practice.meseCompetenza || '—')}</span></div>
    </div>
  </div>

  <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:#0B1F42;margin-bottom:4px;">Dettaglio Polizze Insidea Registrate</div>
  <table>
    <thead>
      <tr>
        <th>Polizza Insidea</th>
        <th>Modalità</th>
        <th>Rinnovo</th>
        <th style="text-align:right;">Fatturato</th>
        <th style="text-align:right;">% Provv.</th>
        <th style="text-align:right;">Provvigione</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>

  <div class="totals">
    <div class="tot-box">
      <div class="tot-label">Totale Fatturato Insidea</div>
      <div class="tot-val">${escapeHtml(formatEurPrint(practice.totaleFatturato))}</div>
    </div>
    <div class="tot-box highlight">
      <div class="tot-label">Totale Provvigioni Insidea</div>
      <div class="tot-val">${escapeHtml(formatEurPrint(practice.totaleProvvigioni))}</div>
    </div>
  </div>

  ${
    practice.note
      ? `<div class="card" style="margin-top:16px;"><div class="card-title">Note Pratica</div><div style="white-space:pre-wrap;font-size:11px;color:#334155;">${escapeHtml(practice.note)}</div></div>`
      : ''
  }

  <div class="footer">
    <span>Registrato da: ${escapeHtml(practice.updatedByName || practice.createdByName || 'F&I Manager')}</span>
    <span>Documento generato da Suite Operativa Gruppo Palmucci</span>
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const docObj = iframe.contentWindow?.document;
  if (!docObj) {
    document.body.removeChild(iframe);
    return;
  }
  docObj.open();
  docObj.write(html);
  docObj.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    }
  }, 250);
}
