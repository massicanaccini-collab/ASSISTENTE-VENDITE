import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  PALMUCCI_COMMERCIAL_CERTIFIER_EMAIL,
  PALMUCCI_COMMERCIAL_CERTIFIER_NAME,
  PALMUCCI_COMMERCIAL_DEFAULT_WHATSAPP,
  RIEPILOGO_NUOVA_4M_CERTIFIER_EMAIL,
  RIEPILOGO_PALMUCCI_PRIMARY_CERTIFIER_EMAIL,
  RIEPILOGO_USATO_NUOVA_4M_PRIMARY_CERTIFIER_EMAIL,
  RIEPILOGO_USATO_PALMUCCI_CERTIFIER_EMAIL,
  RIEPILOGO_USED_BACKUP_CERTIFIER_EMAIL,
  canBackOfficeRoleHandleCompany,
  canEmailCertifyRiepilogoForCompany,
  canEmailCertifyRiepilogoUsedForCompany,
  isAnyBackOfficeRole,
  isGlobalCrossCompanyProfile,
  isNuova4mOnlyProfile,
  isPalmucciCommercialBrand,
  isPalmucciCommercialCertifierEmail,
  isPalmucciCommercialCertifierProfile,
  isPalmucciOnlyProfile,
  isRespNuovoNuova4mRole,
  isRespNuovoPalmucciRole,
  isRespUsatoNuova4mRole,
  isRespUsatoPalmucciRole,
  isRespVeicoliCommercialiPalmucciRole,
  isRiepilogoNuova4mCertifierEmail,
  isRiepilogoPalmucciCertifierEmail,
  isRiepilogoPalmucciPrimaryCertifierEmail,
  isRiepilogoUsatoNuova4mCertifierEmail,
  isRiepilogoUsatoPalmucciCertifierEmail,
  isRiepilogoUsedCertifierEmail,
} from '../constants/packages';
import {
  DEFAULT_PALMUCCI_SPA_MODELS_CATALOG,
  DEFAULT_RIEPILOGO_SCONTI_CATALOG,
  sanitizePalmucciSpaModelsList,
  sanitizeRiepilogoScontiCatalog,
} from '../constants/riepilogoScontiCatalog';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { isBootstrappedAdminEmail } from './firestoreService';
import type {
  ClientEntityType,
  DiscountSummaryDoc,
  DiscountSummaryStatus,
  PalmucciSpaModelDiscountItem,
  PalmucciSpaModelsCatalogDoc,
  RiepilogoScontiCatalogDoc,
  RiepilogoScontiCompany,
  RiepilogoScontiData,
  RiepilogoScontiUsatoDetails,
  RiepilogoScontiWhatsAppConfigDoc,
  RiepilogoUsatoExtraCostItem,
  RiepilogoUsatoPolicyItem,
  RiepilogoKmZeroStrisciataItem,
  RiepilogoKmZeroStrisciataType,
  RiepilogoUsatoServiceRow,
  RiepilogoVetturaType,
  TradeInCompany,
  UserProfileDoc,
} from '../types';
import { formatEuro } from '../utils/currency';
import { buildCertificationDeepLink } from '../utils/deepLink';
import {
  KM_ZERO_STRISCIATA_OPTIONS,
  RIEPILOGO_PRESENTAZIONE_FIXED_COST,
  computeRiepilogoScontiTotals,
  hasRiepilogoValuedTradeIn,
  kmZeroStrisciataNeedsDescription,
  type RiepilogoScontiCertificationMeta,
} from '../utils/riepilogoScontiPdfGenerator';

export { RIEPILOGO_PRESENTAZIONE_FIXED_COST };

const CATALOG_COLLECTION = 'riepilogo_sconti_settings';
const CATALOG_DOC_ID = 'default';
const PALMUCCI_MODELS_DOC_ID = 'palmucci_spa_models';
const SUMMARIES_COLLECTION = 'discount_summaries';
const WHATSAPP_CONFIG_DOC_ID = 'riepilogo_sconti_whatsapp';

const ALL_STATUSES: DiscountSummaryStatus[] = [
  'IN_VERIFICA_BO',
  'RIAPERTO_VENDITORE',
  'IN_ATTESA',
  'CERTIFICATO',
  'MODIFICATO_BO',
  'RESPINTO',
];

export function societaToCompany(societa: RiepilogoScontiCompany): TradeInCompany {
  if (societa === 'Nuova 4M S.r.l.') return 'NUOVA 4M SRL';
  if (societa === 'Palmucci S.r.l.') return 'PALMUCCI SRL';
  return 'PALMUCCI SPA';
}

export function companyToSocieta(company: TradeInCompany): RiepilogoScontiCompany {
  if (company === 'NUOVA 4M SRL') return 'Nuova 4M S.r.l.';
  if (company === 'PALMUCCI SRL') return 'Palmucci S.r.l.';
  return 'Dott. M. Palmucci S.p.A.';
}

export function getBackOfficeTeamLabel(company: TradeInCompany): string {
  return company === 'NUOVA 4M SRL' ? 'Back Office Nuova 4M' : 'Back Office Palmucci';
}

export function createDefaultUsatoServiceRow(
  defaultModalita: 'CONTANTI' | 'RATEALE' = 'RATEALE'
): RiepilogoUsatoServiceRow {
  return {
    attivo: false,
    tipo: '',
    modalita: defaultModalita,
    durataMesi: '',
    costo: 0,
    vendita: 0,
  };
}

export function createDefaultUsatoDetails(): RiepilogoScontiUsatoDetails {
  return {
    targa: '',
    dataImmatricolazione: '',
    tipoUsato: 'STOCK LOCATOR',
    kmAttuali: 0,
    prezzoPattuito: 0,
    prezzoPattuitoDesc: '',
    usatoResoPermuta: 0,
    usatoResoPermutaDesc: '',
    volture: 0,
    voltureDesc: '',
    ripristinoCarrozzeria: 0,
    ripristinoCarrozzeriaDesc: '',
    ripristinoOfficina: 0,
    ripristinoOfficinaDesc: '',
    revisione: 0,
    revisioneDesc: '',
    kitPreconsegna: 0,
    kitPreconsegnaDesc: '',
    speseTrasporto: 0,
    speseTrasportoDesc: '',
    altreSpeseVarie: 0,
    altreSpeseVarieDesc: '',
    altreSpeseList: [],
    minivoltureRottamazione: 0,
    minivoltureRottamazioneDesc: '',
    costoAcquistoVettura: 0,
    costoAcquistoVetturaDesc: '',
    estensioneGaranzia: createDefaultUsatoServiceRow('RATEALE'),
    pacchettiInsidea: createDefaultUsatoServiceRow('RATEALE'),
    polizzePacchetti: [],
    polizzaInsidea: createDefaultUsatoServiceRow('RATEALE'),
    valoreVgfCheck: false,
    certificazioneTiVale: false,
    scontoPushFigurativo: 0,
  };
}

export interface RiepilogoUsatoTotals {
  totalePrezzoVendita: number;
  costoMediazione: number;
  costoPresentazione: number;
  totaleCostiVettura: number;
  margineLordoVettura: number;
  margineEstensione: number;
  marginePacchetti: number;
  marginePolizza: number;
  margineServiziAggiuntivi: number;
  margineServiziContantisti: number;
  utileFinanziamento: number;
  scontoPushFigurativo: number;
  margineTotaleNetto: number;
}

export function computePacchettoInsideaMargin(row?: RiepilogoUsatoServiceRow): number {
  if (!row || !row.attivo) return 0;
  const vendita = Math.max(0, typeof row.vendita === 'number' && Number.isFinite(row.vendita) ? row.vendita : 0);
  const costo = Math.max(0, typeof row.costo === 'number' && Number.isFinite(row.costo) ? row.costo : 0);
  if (vendita === 0 && costo === 0) return 0;
  return Math.round((vendita - costo + costo * 0.45) * 100) / 100;
}

export function computeUsatoPolicyMargin(
  item?: Pick<RiepilogoUsatoPolicyItem, 'costo' | 'vendita'>
): number {
  if (!item) return 0;
  const vendita = Math.max(
    0,
    typeof item.vendita === 'number' && Number.isFinite(item.vendita) ? item.vendita : 0
  );
  const costo = Math.max(
    0,
    typeof item.costo === 'number' && Number.isFinite(item.costo) ? item.costo : 0
  );
  if (vendita === 0 && costo === 0) return 0;
  return Math.round((vendita - costo + costo * 0.45) * 100) / 100;
}

export function getEffectiveUsatoPolicies(
  u?: Partial<RiepilogoScontiUsatoDetails>
): RiepilogoUsatoPolicyItem[] {
  if (!u) return [];
  if (Array.isArray(u.polizzePacchetti)) {
    return u.polizzePacchetti;
  }
  if (u.pacchettiInsidea?.attivo) {
    return [
      {
        id: 'legacy_insidea_1',
        pacchetto: u.pacchettiInsidea.tipo || '',
        durataMesi: u.pacchettiInsidea.durataMesi || '',
        costo: Number(u.pacchettiInsidea.costo) || 0,
        vendita: Number(u.pacchettiInsidea.vendita) || 0,
      },
    ];
  }
  return [];
}

export function getEffectiveUsatoAltreSpese(
  u?: Partial<RiepilogoScontiUsatoDetails>
): RiepilogoUsatoExtraCostItem[] {
  if (!u) return [];
  if (Array.isArray(u.altreSpeseList)) {
    return u.altreSpeseList;
  }
  const legacyAmount =
    typeof u.altreSpeseVarie === 'number' && Number.isFinite(u.altreSpeseVarie)
      ? Math.max(0, u.altreSpeseVarie)
      : 0;
  const legacyDesc = String(u.altreSpeseVarieDesc || '').trim();
  if (legacyAmount > 0 || legacyDesc !== '') {
    return [
      {
        id: 'legacy_altre_spese_1',
        descrizione: String(u.altreSpeseVarieDesc || ''),
        importo: legacyAmount,
      },
    ];
  }
  return [];
}

export function computeRiepilogoUsatoTotals(data: RiepilogoScontiData): RiepilogoUsatoTotals {
  const u = data.usatoDetails ?? createDefaultUsatoDetails();
  const safe = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

  const totalePrezzoVendita = Math.max(0, safe(u.prezzoPattuito)) + Math.max(0, safe(u.usatoResoPermuta));
  const costoMediazione = data.hasMediazione ? Math.max(0, safe(data.mediazioneCosto)) : 0;
  const costoPresentazione = data.hasPresentazione ? RIEPILOGO_PRESENTAZIONE_FIXED_COST : 0;
  const effectiveAltreSpese = getEffectiveUsatoAltreSpese(u);
  const totaleAltreSpese =
    Math.round(
      effectiveAltreSpese.reduce((acc, item) => acc + Math.max(0, safe(item.importo)), 0) * 100
    ) / 100;
  const totaleCostiVettura =
    Math.max(0, safe(u.volture)) +
    Math.max(0, safe(u.ripristinoCarrozzeria)) +
    Math.max(0, safe(u.ripristinoOfficina)) +
    Math.max(0, safe(u.revisione)) +
    Math.max(0, safe(u.kitPreconsegna)) +
    Math.max(0, safe(u.speseTrasporto)) +
    totaleAltreSpese +
    Math.max(0, safe(u.minivoltureRottamazione)) +
    Math.max(0, safe(u.costoAcquistoVettura)) +
    costoMediazione +
    costoPresentazione;

  const margineLordoVettura = totalePrezzoVendita - totaleCostiVettura;

  const calcStandardMargin = (row?: RiepilogoUsatoServiceRow) =>
    row && row.attivo ? Math.max(0, safe(row.vendita)) - Math.max(0, safe(row.costo)) : 0;

  const margineEstensione = calcStandardMargin(u.estensioneGaranzia);
  const effectivePolicies = getEffectiveUsatoPolicies(u);
  const marginePacchetti =
    Math.round(
      effectivePolicies.reduce((acc, item) => acc + computeUsatoPolicyMargin(item), 0) * 100
    ) / 100;
  const marginePolizza = 0;
  const margineServiziAggiuntivi = margineEstensione + marginePacchetti;

  const margineServiziContantisti =
    u.estensioneGaranzia?.attivo && u.estensioneGaranzia.modalita === 'CONTANTI'
      ? margineEstensione
      : 0;

  const utileFinanziamento =
    data.tipoPagamento === 'FINANZIATO' ? Math.max(0, safe(data.finUtile)) : 0;
  const scontoPushFigurativo = Math.max(0, safe(u.scontoPushFigurativo));
  const margineTotaleNetto =
    margineLordoVettura + margineServiziAggiuntivi + utileFinanziamento;

  return {
    totalePrezzoVendita,
    costoMediazione,
    costoPresentazione,
    totaleCostiVettura,
    margineLordoVettura,
    margineEstensione,
    marginePacchetti,
    marginePolizza,
    margineServiziAggiuntivi,
    margineServiziContantisti,
    utileFinanziamento,
    scontoPushFigurativo,
    margineTotaleNetto,
  };
}

// ============================================================================
// Role & Permission Helpers (1-to-1 mirror of Firestore Security Rules)
// ============================================================================

/**
 * Digital certification for Riepilogo Sconti (Nuovo/Km0 & Usato) is disabled across
 * Palmucci S.p.A., Palmucci S.r.l., and Nuova 4M S.r.l. — replaced by operational Validation.
 */
export function isDigitalCertificationEnabledForCompany(
  _company?: TradeInCompany | null
): boolean {
  return false;
}

export function isSummaryValidatedWithoutDigitalCert(
  summary: Pick<DiscountSummaryDoc, 'status' | 'digitalSignatureCode'>
): boolean {
  return summary.status === 'CERTIFICATO' && summary.digitalSignatureCode === 'VALIDATO';
}

export function isNuova4mValidatorProfile(
  userProfile: Pick<UserProfileDoc, 'email'> & { role?: UserProfileDoc['role'] }
): boolean {
  const email = (userProfile.email || '').trim().toLowerCase();
  return (
    isRespNuovoNuova4mRole(userProfile.role) ||
    isRiepilogoNuova4mCertifierEmail(email) ||
    email === 'massimiliano.parenti@nuova4m.it'
  );
}

export function canUserValidateDiscountSummary(
  userProfile: Pick<UserProfileDoc, 'role' | 'email'>,
  summary: Pick<DiscountSummaryDoc, 'company' | 'status' | 'isFrozen'>
): boolean {
  if (summary.isFrozen) return false;
  if (
    summary.status !== 'IN_VERIFICA_BO' &&
    summary.status !== 'MODIFICATO_BO' &&
    summary.status !== 'IN_ATTESA'
  ) {
    return false;
  }
  if (
    canBackOfficeRoleHandleCompany(userProfile.role, summary.company) ||
    isBootstrappedAdminEmail(userProfile.email)
  ) {
    return true;
  }
  if (summary.company === 'NUOVA 4M SRL' && isNuova4mValidatorProfile(userProfile)) {
    return true;
  }
  return false;
}

export function doesSummaryRequireUsedCert(
  summary: Pick<DiscountSummaryDoc, 'requiresUsedCertification' | 'payload'> & {
    tipoVettura?: RiepilogoVetturaType;
    company?: TradeInCompany;
    marca?: string;
  }
): boolean {
  const effectiveTipo = summary.tipoVettura || summary.payload?.tipoVettura;
  const effectiveCompany =
    summary.company || (summary.payload?.societa ? societaToCompany(summary.payload.societa) : undefined);

  if (!isDigitalCertificationEnabledForCompany(effectiveCompany)) {
    return false;
  }

  if (effectiveTipo === 'USATO') {
    // Per Nuova 4M S.r.l., Usato richiede sempre doppia certificazione (Parenti + Muffi).
    return effectiveCompany === 'NUOVA 4M SRL';
  }
  if (typeof summary.requiresUsedCertification === 'boolean') {
    return summary.requiresUsedCertification;
  }
  return summary.payload ? hasRiepilogoValuedTradeIn(summary.payload) : false;
}

export function hasNuovoSignature(
  summary: Pick<DiscountSummaryDoc, 'certifiedAt' | 'certifiedByUid'>
): boolean {
  return Boolean(summary.certifiedAt && summary.certifiedByUid);
}

export function hasUsedSignature(
  summary: Pick<DiscountSummaryDoc, 'usedCertification'>
): boolean {
  return Boolean(
    summary.usedCertification?.certifiedAt && summary.usedCertification?.certifiedByUid
  );
}

export function canUserCertifyDiscountSummary(
  userProfile: Pick<UserProfileDoc, 'email'> & { role?: UserProfileDoc['role'] },
  company: TradeInCompany,
  tipoVettura?: RiepilogoVetturaType,
  marca?: string
): boolean {
  if (!isDigitalCertificationEnabledForCompany(company)) {
    return false;
  }
  if (
    company === 'NUOVA 4M SRL' &&
    isRespNuovoNuova4mRole(userProfile.role)
  ) {
    return true;
  }
  return canEmailCertifyRiepilogoForCompany(userProfile.email, company, tipoVettura, marca);
}

export function canUserCertifyUsedDiscountSummary(
  userProfile: Pick<UserProfileDoc, 'email'> & { role?: UserProfileDoc['role'] },
  summary: Pick<DiscountSummaryDoc, 'requiresUsedCertification' | 'payload'> & {
    tipoVettura?: RiepilogoVetturaType;
    company?: TradeInCompany;
    marca?: string;
  }
): boolean {
  const effectiveCompany =
    summary.company ||
    (summary.payload?.societa ? societaToCompany(summary.payload.societa) : 'PALMUCCI SPA');
  if (!isDigitalCertificationEnabledForCompany(effectiveCompany)) {
    return false;
  }
  const effectiveTipo = summary.tipoVettura || summary.payload?.tipoVettura;
  const effectiveMarca = summary.marca || summary.payload?.marca;
  const emailAllowed = canEmailCertifyRiepilogoUsedForCompany(
    userProfile.email,
    effectiveCompany,
    effectiveTipo,
    effectiveMarca
  );
  const roleAllowed =
    effectiveCompany === 'NUOVA 4M SRL' &&
    (isRespUsatoNuova4mRole(userProfile.role) || isRespNuovoNuova4mRole(userProfile.role));
  return (emailAllowed || roleAllowed) && doesSummaryRequireUsedCert(summary);
}

export function canUserCreateDiscountSummary(
  userProfile: Pick<UserProfileDoc, 'role'>
): boolean {
  return (
    userProfile.role !== 'titolare' &&
    userProfile.role !== 'direttore_amministrativo' &&
    userProfile.role !== 'direttore_amministrativo_nuova4m' &&
    userProfile.role !== 'referente_bdc' &&
    userProfile.role !== 'addetto_ritiro_permute' &&
    !isAnyBackOfficeRole(userProfile.role)
  );
}

export function canUserEditDiscountSummary(
  userProfile: Pick<UserProfileDoc, 'role'>,
  company?: TradeInCompany
): boolean {
  if (company) {
    return canBackOfficeRoleHandleCompany(userProfile.role, company);
  }
  return isAnyBackOfficeRole(userProfile.role);
}

export function canUserReopenDiscountSummaryForSeller(
  userProfile: Pick<UserProfileDoc, 'role' | 'email'>,
  summary: Pick<DiscountSummaryDoc, 'company' | 'isFrozen' | 'status'> & {
    tipoVettura?: RiepilogoVetturaType;
    requiresUsedCertification?: boolean;
    payload?: RiepilogoScontiData;
  }
): boolean {
  if (summary.isFrozen) return false;
  if (summary.status === 'CERTIFICATO') {
    return canBackOfficeRoleHandleCompany(userProfile.role, summary.company);
  }
  if (
    summary.company === 'NUOVA 4M SRL' &&
    summary.status === 'IN_ATTESA' &&
    isNuova4mValidatorProfile(userProfile)
  ) {
    return true;
  }
  return (
    canBackOfficeRoleHandleCompany(userProfile.role, summary.company) ||
    isBootstrappedAdminEmail(userProfile.email)
  );
}

export function canSellerEditReopenedDiscountSummary(
  userProfile: Pick<UserProfileDoc, 'uid'>,
  summary: Pick<DiscountSummaryDoc, 'sellerUid' | 'status' | 'isFrozen'>
): boolean {
  return (
    summary.status === 'RIAPERTO_VENDITORE' &&
    !summary.isFrozen &&
    summary.sellerUid === userProfile.uid
  );
}

export function canUserApprovePrintableDiscountSummary(
  userProfile: Pick<UserProfileDoc, 'role' | 'email'>,
  summary: Pick<
    DiscountSummaryDoc,
    'company' | 'status' | 'isFrozen' | 'printableApprovedByBackOffice'
  >
): boolean {
  if (summary.company !== 'NUOVA 4M SRL') return false;
  if (summary.status !== 'CERTIFICATO' || summary.isFrozen) return false;
  if (summary.printableApprovedByBackOffice === true) return false;
  return (
    canBackOfficeRoleHandleCompany(userProfile.role, 'NUOVA 4M SRL') ||
    isBootstrappedAdminEmail(userProfile.email)
  );
}

export function canUserPrintCertifiedDiscountSummary(
  userProfile: Pick<UserProfileDoc, 'uid' | 'role' | 'email'>,
  summary: Pick<
    DiscountSummaryDoc,
    | 'company'
    | 'status'
    | 'isFrozen'
    | 'printableApprovedByBackOffice'
    | 'requiresUsedCertification'
    | 'payload'
    | 'sellerUid'
  > & { tipoVettura?: RiepilogoVetturaType }
): boolean {
  if (summary.isFrozen) return false;
  if (summary.company === 'NUOVA 4M SRL') {
    // Per Nuova 4M S.r.l. la stampa PDF è abilitata SOLO dopo la validazione (Massimiliano Parenti o Back Office Nuova 4M).
    if (summary.status !== 'CERTIFICATO') return false;
    if (summary.printableApprovedByBackOffice !== true) return false;
    return (
      canBackOfficeRoleHandleCompany(userProfile.role, 'NUOVA 4M SRL') ||
      isBootstrappedAdminEmail(userProfile.email)
    );
  }
  // Per Palmucci S.p.A. / Palmucci S.r.l. il Back Office Palmucci può stampare il PDF
  // (sia in fase di verifica che dopo validazione e congelamento).
  if (summary.status === 'RIAPERTO_VENDITORE' || summary.status === 'RESPINTO') {
    return false;
  }
  return (
    canBackOfficeRoleHandleCompany(userProfile.role, summary.company) ||
    isBootstrappedAdminEmail(userProfile.email)
  );
}

export function canUserFreezeDiscountSummary(
  userProfile: Pick<UserProfileDoc, 'role'>
): boolean {
  return userProfile.role === 'titolare';
}

export function canUserManageRiepilogoWhatsApp(
  userProfile: Pick<UserProfileDoc, 'role' | 'email'>
): boolean {
  return (
    userProfile.role === 'admin' ||
    userProfile.role === 'back_office' ||
    userProfile.role === 'back_office_palmucci' ||
    userProfile.role === 'back_office_nuova4m' ||
    isRespVeicoliCommercialiPalmucciRole(userProfile.role) ||
    isPalmucciCommercialCertifierEmail(userProfile.email) ||
    isRiepilogoPalmucciPrimaryCertifierEmail(userProfile.email) ||
    isRiepilogoNuova4mCertifierEmail(userProfile.email) ||
    isRiepilogoUsatoPalmucciCertifierEmail(userProfile.email) ||
    isRiepilogoUsatoNuova4mCertifierEmail(userProfile.email) ||
    isRiepilogoUsedCertifierEmail(userProfile.email)
  );
}

/**
 * STRICT PERMISSION (mirrors Firestore rules):
 * ONLY Owner (massi.canaccini@gmail.com) and Back Office Palmucci operators
 * (back_office_palmucci or general back_office) can upload/edit the Palmucci S.p.A.
 * model & automatic dealer discount catalog.
 */
export function canUserManagePalmucciSpaModels(
  userProfile: Pick<UserProfileDoc, 'role' | 'email'>
): boolean {
  return (
    isBootstrappedAdminEmail(userProfile.email) ||
    userProfile.role === 'back_office_palmucci' ||
    userProfile.role === 'back_office'
  );
}

/**
 * STRICT BUSINESS RULE:
 * - After saving, a seller CANNOT reopen/edit their Riepilogo Sconti document UNLESS Back Office
 *   explicitly reopens it for correction (status === 'RIAPERTO_VENDITORE').
 * - Once CERTIFICATO, the summary becomes VISIBLE in read-only mode (including to the seller),
 *   and is NEVER modifiable or reopenable except by Back Office.
 * - Detail view is accessible to Back Office (scoped to Palmucci or Nuova 4M), Titolari, Admin,
 *   Direttore Amministrativo Palmucci (all companies), Direttore Amministrativo Nuova 4M (Nuova 4M only),
 *   designated Certifiers, Referente Usato (for valued trade-in), and the original seller when CERTIFICATO.
 */
export function canUserViewDiscountSummaryDetail(
  userProfile: Pick<UserProfileDoc, 'uid' | 'role' | 'email'>,
  summary: Pick<
    DiscountSummaryDoc,
    'company' | 'requiresUsedCertification' | 'payload' | 'status' | 'sellerUid'
  > & {
    tipoVettura?: RiepilogoVetturaType;
    marca?: string;
  }
): boolean {
  if (isGlobalCrossCompanyProfile(userProfile)) {
    return true;
  }
  const isNuova4mDoc = summary.company === 'NUOVA 4M SRL';
  const isPalmucciDoc =
    summary.company === 'PALMUCCI SPA' || summary.company === 'PALMUCCI SRL';

  if (userProfile.role === 'direttore_amministrativo_nuova4m') {
    return isNuova4mDoc;
  }
  if (userProfile.role === 'back_office_nuova4m') {
    return isNuova4mDoc;
  }
  if (userProfile.role === 'back_office_palmucci') {
    return isPalmucciDoc;
  }
  if (summary.status === 'CERTIFICATO' && summary.sellerUid === userProfile.uid) {
    return true;
  }
  const effectiveTipo = summary.tipoVettura ?? summary.payload?.tipoVettura;
  const effectiveMarca = summary.marca ?? summary.payload?.marca;
  if (isNuova4mDoc && isNuova4mValidatorProfile(userProfile)) {
    return true;
  }
  if (
    canUserCertifyDiscountSummary(userProfile, summary.company, effectiveTipo, effectiveMarca) ||
    canUserCertifyUsedDiscountSummary(userProfile, summary)
  ) {
    return true;
  }
  if (isNuova4mOnlyProfile(userProfile)) {
    if (!isNuova4mDoc) return false;
    if (isRespNuovoNuova4mRole(userProfile.role)) return true;
    if (isRespUsatoNuova4mRole(userProfile.role)) {
      return effectiveTipo === 'USATO' || doesSummaryRequireUsedCert(summary);
    }
    return false;
  }
  if (isPalmucciOnlyProfile(userProfile)) {
    if (!isPalmucciDoc) return false;
    if (isRespVeicoliCommercialiPalmucciRole(userProfile.role)) {
      return isPalmucciCommercialBrand(effectiveMarca);
    }
    if (isRespNuovoPalmucciRole(userProfile.role)) {
      return effectiveTipo !== 'USATO' || isPalmucciCommercialBrand(effectiveMarca);
    }
    if (isRespUsatoPalmucciRole(userProfile.role)) {
      return effectiveTipo === 'USATO' || doesSummaryRequireUsedCert(summary);
    }
    return false;
  }
  return false;
}

export function buildRiepilogoCertificationPdfMeta(
  summary: DiscountSummaryDoc
): RiepilogoScontiCertificationMeta | undefined {
  if (
    summary.status !== 'CERTIFICATO' ||
    !summary.certificateCode ||
    !summary.certifiedByName ||
    summary.digitalSignatureCode === 'VALIDATO'
  ) {
    return undefined;
  }
  const used = summary.usedCertification;
  return {
    protocollo: summary.protocollo,
    certificateCode: summary.certificateCode,
    digitalSignatureCode: summary.digitalSignatureCode || 'DIG-VERIFIED',
    certifiedByName: summary.certifiedByName,
    certifiedByEmail: summary.certifiedByEmail || '',
    certifiedAtLabel: formatRiepilogoTimestamp(summary.certifiedAt),
    revisionCount: summary.revisionCount,
    certifierNotes: summary.certifierNotes,
    usedCertification:
      used && used.certifiedByName
        ? {
            certifiedByName: used.certifiedByName,
            certifiedByEmail: used.certifiedByEmail || '',
            certifiedAtLabel: formatRiepilogoTimestamp(used.certifiedAt),
            digitalSignatureCode: used.digitalSignatureCode || 'DIG-USED',
            notes: used.notes || '',
          }
        : null,
  };
}

// ============================================================================
// ID & Code Generators
// ============================================================================

function generateRandomCode(length: number): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

function generateDiscountSummaryId(): string {
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
    String(now.getHours()).padStart(2, '0'),
    String(now.getMinutes()).padStart(2, '0'),
    String(now.getSeconds()).padStart(2, '0'),
  ].join('');
  return `rs_${stamp}_${generateRandomCode(6).toLowerCase()}`;
}

function generateProtocolCode(): string {
  const year = new Date().getFullYear();
  return `RS-${year}-${generateRandomCode(6)}`;
}

function generateDigitalSignatureCode(): string {
  return `DIG-${generateRandomCode(8)}`;
}

function toEpochMs(value: unknown): number {
  if (!value) return 0;
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'object' && value !== null && 'toMillis' in value) {
    const fn = (value as { toMillis?: unknown }).toMillis;
    if (typeof fn === 'function') {
      try {
        return Number(fn.call(value)) || 0;
      } catch {
        return 0;
      }
    }
  }
  if (typeof value === 'object' && value !== null && 'seconds' in value) {
    const secs = Number((value as { seconds?: unknown }).seconds);
    if (Number.isFinite(secs)) return secs * 1000;
  }
  if (value instanceof Date) return value.getTime();
  return 0;
}

export function formatRiepilogoTimestamp(value: unknown): string {
  const ms = toEpochMs(value);
  if (!ms) return '—';
  const d = new Date(ms);
  return d.toLocaleString('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function sanitizeUsatoServiceRow(
  raw?: Partial<RiepilogoUsatoServiceRow>,
  fallbackModalita: 'CONTANTI' | 'RATEALE' = 'RATEALE'
): RiepilogoUsatoServiceRow {
  const attivo = Boolean(raw?.attivo);
  const modalita: 'CONTANTI' | 'RATEALE' =
    raw?.modalita === 'CONTANTI' || raw?.modalita === 'RATEALE'
      ? raw.modalita
      : fallbackModalita;
  return {
    attivo,
    tipo: attivo ? String(raw?.tipo || '').trim().slice(0, 120) : '',
    modalita,
    durataMesi: attivo ? String(raw?.durataMesi || '').trim().slice(0, 20) : '',
    costo: attivo && Number.isFinite(raw?.costo) ? Math.max(0, Math.min(1000000, Number(raw?.costo))) : 0,
    vendita:
      attivo && Number.isFinite(raw?.vendita)
        ? Math.max(0, Math.min(1000000, Number(raw?.vendita)))
        : 0,
  };
}

function sanitizeUsatoDetails(raw?: Partial<RiepilogoScontiUsatoDetails>): RiepilogoScontiUsatoDetails {
  const d = raw ?? {};
  const cleanNum = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(10000000, v)) : 0;
  const cleanStr = (v: unknown, max = 140) => String(v || '').trim().slice(0, max);

  const rawPolicies = Array.isArray(d.polizzePacchetti)
    ? d.polizzePacchetti
    : d.pacchettiInsidea?.attivo
      ? [
          {
            id: 'pol_1',
            pacchetto: d.pacchettiInsidea.tipo || '',
            durataMesi: d.pacchettiInsidea.durataMesi || '',
            costo: Number(d.pacchettiInsidea.costo) || 0,
            vendita: Number(d.pacchettiInsidea.vendita) || 0,
          },
        ]
      : [];

  const cleanPolicies: RiepilogoUsatoPolicyItem[] = rawPolicies
    .slice(0, 15)
    .map((p, idx) => ({
      id: String(p?.id || `pol_${idx + 1}`).slice(0, 48),
      pacchetto: cleanStr(p?.pacchetto, 120),
      durataMesi: cleanStr(p?.durataMesi, 20),
      costo:
        typeof p?.costo === 'number' && Number.isFinite(p.costo)
          ? Math.max(0, Math.min(1000000, p.costo))
          : 0,
      vendita:
        typeof p?.vendita === 'number' && Number.isFinite(p.vendita)
          ? Math.max(0, Math.min(1000000, p.vendita))
          : 0,
    }))
    .filter((p) => p.pacchetto !== '' || p.costo > 0 || p.vendita > 0);

  const firstPolicy = cleanPolicies[0];
  const syncedPacchettoInsidea: RiepilogoUsatoServiceRow = firstPolicy
    ? {
        attivo: true,
        tipo: firstPolicy.pacchetto,
        modalita: 'CONTANTI',
        durataMesi: firstPolicy.durataMesi,
        costo: firstPolicy.costo,
        vendita: firstPolicy.vendita,
      }
    : createDefaultUsatoServiceRow('CONTANTI');

  const rawAltreSpese = Array.isArray(d.altreSpeseList)
    ? d.altreSpeseList
    : cleanNum(d.altreSpeseVarie) > 0 || cleanStr(d.altreSpeseVarieDesc) !== ''
      ? [
          {
            id: 'altre_1',
            descrizione: cleanStr(d.altreSpeseVarieDesc),
            importo: cleanNum(d.altreSpeseVarie),
          },
        ]
      : [];

  const cleanAltreSpese: RiepilogoUsatoExtraCostItem[] = rawAltreSpese
    .slice(0, 20)
    .map((item, idx) => ({
      id: String(item?.id || `altre_${idx + 1}`).slice(0, 48),
      descrizione: cleanStr(item?.descrizione, 140),
      importo: cleanNum(item?.importo),
    }))
    .filter((item) => item.importo > 0 || item.descrizione !== '');

  const syncedAltreSpeseTotal =
    Math.round(cleanAltreSpese.reduce((acc, item) => acc + item.importo, 0) * 100) / 100;
  const syncedAltreSpeseDesc = cleanAltreSpese
    .map((item) => item.descrizione)
    .filter(Boolean)
    .join(' · ')
    .slice(0, 140);

  return {
    targa: cleanStr(d.targa, 20).toUpperCase(),
    dataImmatricolazione: cleanStr(d.dataImmatricolazione, 20),
    tipoUsato: cleanStr(d.tipoUsato || 'STOCK LOCATOR', 60),
    kmAttuali:
      typeof d.kmAttuali === 'number' && Number.isFinite(d.kmAttuali)
        ? Math.max(0, Math.min(2000000, Math.round(d.kmAttuali)))
        : 0,
    prezzoPattuito: cleanNum(d.prezzoPattuito),
    prezzoPattuitoDesc: cleanStr(d.prezzoPattuitoDesc),
    usatoResoPermuta: cleanNum(d.usatoResoPermuta),
    usatoResoPermutaDesc: cleanStr(d.usatoResoPermutaDesc),
    volture: cleanNum(d.volture),
    voltureDesc: cleanStr(d.voltureDesc),
    ripristinoCarrozzeria: cleanNum(d.ripristinoCarrozzeria),
    ripristinoCarrozzeriaDesc: cleanStr(d.ripristinoCarrozzeriaDesc),
    ripristinoOfficina: cleanNum(d.ripristinoOfficina),
    ripristinoOfficinaDesc: cleanStr(d.ripristinoOfficinaDesc),
    revisione: cleanNum(d.revisione),
    revisioneDesc: cleanStr(d.revisioneDesc),
    kitPreconsegna: cleanNum(d.kitPreconsegna),
    kitPreconsegnaDesc: cleanStr(d.kitPreconsegnaDesc),
    speseTrasporto: cleanNum(d.speseTrasporto),
    speseTrasportoDesc: cleanStr(d.speseTrasportoDesc),
    altreSpeseVarie: syncedAltreSpeseTotal,
    altreSpeseVarieDesc: syncedAltreSpeseDesc,
    altreSpeseList: cleanAltreSpese,
    minivoltureRottamazione: cleanNum(d.minivoltureRottamazione),
    minivoltureRottamazioneDesc: cleanStr(d.minivoltureRottamazioneDesc),
    costoAcquistoVettura: cleanNum(d.costoAcquistoVettura),
    costoAcquistoVetturaDesc: cleanStr(d.costoAcquistoVetturaDesc),
    estensioneGaranzia: sanitizeUsatoServiceRow(d.estensioneGaranzia, 'RATEALE'),
    pacchettiInsidea: syncedPacchettoInsidea,
    polizzePacchetti: cleanPolicies,
    polizzaInsidea: createDefaultUsatoServiceRow('RATEALE'),
    valoreVgfCheck: false,
    certificazioneTiVale: false,
    scontoPushFigurativo: cleanNum(d.scontoPushFigurativo),
  };
}

function sanitizeClientEntityType(raw?: unknown): ClientEntityType {
  if (raw === 'DITTA_INDIVIDUALE' || raw === 'AZIENDA') return raw;
  return 'PRIVATO';
}

function sanitizePayloadForStorage(
  raw: RiepilogoScontiData,
  preservedSellerName: string
): RiepilogoScontiData {
  const isUsato = raw.tipoVettura === 'USATO';
  const isNuova = raw.tipoVettura === 'NUOVA';
  const isKmZero = raw.tipoVettura === 'KMZERO';
  const isContanti = raw.tipoPagamento === 'CONTANTI';
  const tipoCliente = sanitizeClientEntityType(raw.tipoCliente);
  const cleanUsatoDetails = isUsato ? sanitizeUsatoDetails(raw.usatoDetails) : undefined;

  const base: RiepilogoScontiData = {
    societa: raw.societa,
    tipoVettura: isUsato ? 'USATO' : isNuova ? 'NUOVA' : 'KMZERO',
    tipoPagamento: isContanti ? 'CONTANTI' : 'FINANZIATO',
    tipoCliente,
    clienteCognome: (raw.clienteCognome || '').trim().slice(0, 80),
    clienteNome: tipoCliente === 'AZIENDA' ? '' : (raw.clienteNome || '').trim().slice(0, 80),
    marca: (raw.marca || '').trim().slice(0, 80),
    dataContratto: (raw.dataContratto || new Date().toISOString().slice(0, 10))
      .trim()
      .slice(0, 20),
    modello: (raw.modello || '').trim().slice(0, 120),
    allestimento: (raw.allestimento || '').trim().slice(0, 140),
    telaio: (raw.telaio || '').trim().slice(0, 60),
    venditore: preservedSellerName.trim().slice(0, 120),
    prezzoLinkFiat: isNuova && Number.isFinite(raw.prezzoLinkFiat) ? Math.max(0, raw.prezzoLinkFiat) : 0,
    listinoKmZero: isKmZero && Number.isFinite(raw.listinoKmZero) ? Math.max(0, raw.listinoKmZero) : 0,
    scontoKmZero: isKmZero && Number.isFinite(raw.scontoKmZero) ? Math.max(0, raw.scontoKmZero) : 0,
    kmZeroAltriCosti: [],
    kmZeroStrisciata: isKmZero
      ? (Array.isArray(raw.kmZeroStrisciata) ? raw.kmZeroStrisciata : [])
          .slice(0, 60)
          .filter((item): item is RiepilogoKmZeroStrisciataItem => {
            if (!item || typeof item !== 'object') return false;
            const validTypes = KM_ZERO_STRISCIATA_OPTIONS.map((o) => o.value) as RiepilogoKmZeroStrisciataType[];
            return validTypes.includes(item.tipo);
          })
          .map((item, idx) => {
            const needsDesc = kmZeroStrisciataNeedsDescription(item.tipo);
            return {
              id: String(item.id || `kms_${idx + 1}`).slice(0, 48),
              tipo: item.tipo,
              descrizione: needsDesc ? String(item.descrizione || '').trim().slice(0, 140) : '',
              importo: Number.isFinite(item.importo)
                ? clampMoney(Math.abs(item.importo), 0, 10000000)
                : 0,
            };
          })
          .filter((item) => item.importo > 0 || item.descrizione !== '')
      : [],
    kmZeroStrisciataPrezzoPattuito:
      isKmZero && Number.isFinite(raw.kmZeroStrisciataPrezzoPattuito)
        ? clampMoney(Math.max(0, Number(raw.kmZeroStrisciataPrezzoPattuito)), 0, 10000000)
        : 0,
    rottamazione: isUsato ? false : Boolean(raw.rottamazione),
    fonteQuotazione: isUsato || raw.rottamazione ? '' : raw.fonteQuotazione,
    usatoVgf: isUsato || raw.rottamazione ? false : Boolean(raw.usatoVgf),
    permutaLordo:
      isUsato || raw.rottamazione
        ? 0
        : Number.isFinite(raw.permutaLordo)
          ? Math.max(0, raw.permutaLordo)
          : 0,
    detrIva40: isUsato || raw.rottamazione ? false : Boolean(raw.detrIva40),
    permutaNetto:
      isUsato || raw.rottamazione || !raw.detrIva40
        ? 0
        : Number.isFinite(raw.permutaNetto)
          ? Math.max(0, raw.permutaNetto)
          : 0,
    percScontoStandard:
      isNuova && Number.isFinite(raw.percScontoStandard)
        ? Math.max(0, Math.min(100, raw.percScontoStandard))
        : 0,
    codiceScontoConcessionaria:
      isNuova && raw.societa === 'Dott. M. Palmucci S.p.A.'
        ? String(raw.codiceScontoConcessionaria || '')
            .trim()
            .toUpperCase()
            .slice(0, 60)
        : '',
    scontiExtra: isUsato
      ? []
      : (raw.scontiExtra || []).slice(0, 20).map((item, idx) => ({
          id: String(item.id || `ex_${idx + 1}`).slice(0, 48),
          descrizione: String(item.descrizione || '').trim().slice(0, 120),
          importo: Number.isFinite(item.importo) ? Math.max(0, item.importo) : 0,
        })),
    incentivi: !isNuova
      ? []
      : (raw.incentivi || []).slice(0, 20).map((item, idx) => ({
          id: String(item.id || `inc_${idx + 1}`).slice(0, 48),
          descrizione: String(item.descrizione || '').trim().slice(0, 120),
          codice: String(item.codice || '').trim().slice(0, 40),
          importo: Number.isFinite(item.importo) ? Math.max(0, item.importo) : 0,
        })),
    moparDescrizione: !isUsato ? (raw.moparDescrizione || '').trim().slice(0, 140) : '',
    moparDurataMesi: !isUsato ? (raw.moparDurataMesi || '').trim().slice(0, 20) : '',
    moparImporto:
      !isUsato && Number.isFinite(raw.moparImporto) ? Math.max(0, raw.moparImporto) : 0,
    officinaDescrizione: !isUsato ? (raw.officinaDescrizione || '').trim().slice(0, 140) : '',
    officinaDurataMesi: !isUsato ? (raw.officinaDurataMesi || '').trim().slice(0, 20) : '',
    officinaImporto:
      !isUsato && Number.isFinite(raw.officinaImporto) ? Math.max(0, raw.officinaImporto) : 0,
    polizzeInsidea: !isUsato
      ? (raw.polizzeInsidea || []).slice(0, 10).map((p, idx) => ({
          id: String(p.id || `pol_${idx + 1}`).slice(0, 48),
          pacchetto: String(p.pacchetto || '').trim().slice(0, 100),
          durataMesi: String(p.durataMesi || '').trim().slice(0, 20),
          importo: Number.isFinite(p.importo) ? Math.max(0, p.importo) : 0,
        }))
      : [],
    flexyPrimoCanoneOmaggio: !isUsato ? Boolean(raw.flexyPrimoCanoneOmaggio) : false,
    tipoFinanziamento: isContanti ? '' : raw.tipoFinanziamento,
    fidMarca: !isContanti && raw.tipoFinanziamento === 'FIDELIZZANTE' ? (raw.fidMarca || '').trim().slice(0, 80) : '',
    fidModello: !isContanti && raw.tipoFinanziamento === 'FIDELIZZANTE' ? (raw.fidModello || '').trim().slice(0, 100) : '',
    fidMotore: !isContanti && raw.tipoFinanziamento === 'FIDELIZZANTE' ? (raw.fidMotore || '').trim().slice(0, 80) : '',
    fidDurata: !isContanti && raw.tipoFinanziamento === 'FIDELIZZANTE' ? (raw.fidDurata || '').trim().slice(0, 30) : '',
    fidKm: !isContanti && raw.tipoFinanziamento === 'FIDELIZZANTE' ? (raw.fidKm || '').trim().slice(0, 30) : '',
    fidVgf:
      !isContanti &&
      (raw.tipoFinanziamento === 'FIDELIZZANTE' || isUsato) &&
      Number.isFinite(raw.fidVgf)
        ? Math.max(0, raw.fidVgf)
        : 0,
    societaFinanziaria: isContanti ? '' : (raw.societaFinanziaria || '').trim().slice(0, 100),
    gruppoServizi: isContanti ? '' : (raw.gruppoServizi || '').trim().slice(0, 80),
    serviziCompresi: isContanti
      ? []
      : (raw.serviziCompresi || []).slice(0, 25).map((s, idx) => ({
          id: String(s.id || `srv_${idx + 1}`).slice(0, 48),
          servizio: String(s.servizio || '').trim().slice(0, 120),
        })),
    finImporto: !isContanti && Number.isFinite(raw.finImporto) ? Math.max(0, raw.finImporto) : 0,
    finRate: isContanti ? '' : (raw.finRate || '').trim().slice(0, 20),
    finImportoRata:
      !isContanti && Number.isFinite(raw.finImportoRata) ? Math.max(0, raw.finImportoRata) : 0,
    finTasso: !isContanti && Number.isFinite(raw.finTasso) ? Math.max(0, raw.finTasso) : 0,
    finMonteInteressi:
      !isContanti && Number.isFinite(raw.finMonteInteressi)
        ? Math.max(0, raw.finMonteInteressi)
        : 0,
    finUtile: !isContanti && Number.isFinite(raw.finUtile) ? Math.max(0, raw.finUtile) : 0,
    totaleEffettivo: isUsato && cleanUsatoDetails
      ? clampMoney(cleanUsatoDetails.prezzoPattuito + cleanUsatoDetails.usatoResoPermuta, 0, 10000000)
      : Number.isFinite(raw.totaleEffettivo)
        ? Math.max(0, Math.min(10000000, raw.totaleEffettivo))
        : 0,
    hasMediazione: Boolean(raw.hasMediazione),
    mediazioneNomeSalonista: raw.hasMediazione
      ? String(raw.mediazioneNomeSalonista || '').trim().slice(0, 120)
      : '',
    mediazioneCosto:
      raw.hasMediazione && Number.isFinite(raw.mediazioneCosto)
        ? clampMoney(Number(raw.mediazioneCosto), 0, 1000000)
        : 0,
    hasPresentazione: Boolean(raw.hasPresentazione),
    presentazioneNome: raw.hasPresentazione
      ? String(raw.presentazioneNome || '').trim().slice(0, 120)
      : '',
    presentazioneCosto: raw.hasPresentazione ? RIEPILOGO_PRESENTAZIONE_FIXED_COST : 0,
  };

  if (isUsato && cleanUsatoDetails) {
    base.usatoDetails = cleanUsatoDetails;
  }

  return base;
}

function clampMoney(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(Math.max(min, Math.min(max, value)) * 100) / 100;
}

// ============================================================================
// Catalog Settings (Owner-Only)
// ============================================================================

export function subscribeRiepilogoScontiCatalog(
  onUpdate: (catalog: RiepilogoScontiCatalogDoc) => void
): Unsubscribe {
  const ref = doc(db, CATALOG_COLLECTION, CATALOG_DOC_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(DEFAULT_RIEPILOGO_SCONTI_CATALOG);
        return;
      }
      const raw = snap.data() as Partial<RiepilogoScontiCatalogDoc>;
      const sanitized = sanitizeRiepilogoScontiCatalog(raw);
      onUpdate({
        ...sanitized,
        updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
        updatedAt: raw.updatedAt,
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, `${CATALOG_COLLECTION}/${CATALOG_DOC_ID}`);
      } catch {
        // Fallback to defaults gracefully
      }
      onUpdate(DEFAULT_RIEPILOGO_SCONTI_CATALOG);
    }
  );
}

export async function saveRiepilogoScontiCatalog(
  catalog: Omit<RiepilogoScontiCatalogDoc, 'updatedBy' | 'updatedAt'>,
  actorUid: string
): Promise<void> {
  const ref = doc(db, CATALOG_COLLECTION, CATALOG_DOC_ID);
  const sanitized = sanitizeRiepilogoScontiCatalog(catalog);
  try {
    await setDoc(ref, {
      ...sanitized,
      updatedBy: actorUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${CATALOG_COLLECTION}/${CATALOG_DOC_ID}`);
  }
}

// ============================================================================
// Palmucci S.p.A. Models & Automatic Dealer Discount Catalog
// (Editable ONLY by Owner & Back Office Palmucci; readable by all active users)
// ============================================================================

export function subscribePalmucciSpaModelsCatalog(
  onUpdate: (catalog: PalmucciSpaModelsCatalogDoc) => void
): Unsubscribe {
  const ref = doc(db, CATALOG_COLLECTION, PALMUCCI_MODELS_DOC_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(DEFAULT_PALMUCCI_SPA_MODELS_CATALOG);
        return;
      }
      const raw = snap.data() as Partial<PalmucciSpaModelsCatalogDoc>;
      onUpdate({
        models: sanitizePalmucciSpaModelsList(raw.models),
        updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : undefined,
        updatedByName: typeof raw.updatedByName === 'string' ? raw.updatedByName : undefined,
        updatedAt: raw.updatedAt,
      });
    },
    () => {
      onUpdate(DEFAULT_PALMUCCI_SPA_MODELS_CATALOG);
    }
  );
}

export async function savePalmucciSpaModelsCatalog(
  models: PalmucciSpaModelDiscountItem[],
  userProfile: UserProfileDoc
): Promise<PalmucciSpaModelDiscountItem[]> {
  if (!canUserManagePalmucciSpaModels(userProfile)) {
    throw new Error(
      'Solo il Titolare Utenza e gli operatori Back Office Palmucci possono modificare il listino modelli Palmucci S.p.A.'
    );
  }
  const actorUid = auth.currentUser?.uid || userProfile.uid;
  const actorName = (
    userProfile.displayName?.trim() ||
    userProfile.email?.trim() ||
    'Back Office Palmucci'
  ).slice(0, 120);
  const sanitized = sanitizePalmucciSpaModelsList(models);
  const path = `${CATALOG_COLLECTION}/${PALMUCCI_MODELS_DOC_ID}`;

  try {
    await setDoc(doc(db, CATALOG_COLLECTION, PALMUCCI_MODELS_DOC_ID), {
      models: sanitized,
      updatedBy: actorUid,
      updatedByName: actorName,
      updatedAt: serverTimestamp(),
    });
    return sanitized;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ============================================================================
// Discount Summaries CRUD & Workflow Operations
// ============================================================================

export async function createDiscountSummary(
  formData: RiepilogoScontiData,
  userProfile: UserProfileDoc
): Promise<DiscountSummaryDoc> {
  if (!formData.tipoVettura || !formData.tipoPagamento) {
    throw new Error('Seleziona Tipologia Vettura e Modalità Pagamento prima di salvare.');
  }
  const tipoCliente = sanitizeClientEntityType(formData.tipoCliente);
  if (tipoCliente === 'AZIENDA') {
    if (!formData.clienteCognome?.trim()) {
      throw new Error('Inserisci la Ragione Sociale dell’azienda prima di salvare.');
    }
  } else if (!formData.clienteCognome?.trim() || !formData.clienteNome?.trim()) {
    throw new Error('Inserisci Cognome e Nome del cliente prima di salvare.');
  }

  const id = generateDiscountSummaryId();
  const protocollo = generateProtocolCode();
  const sellerUid = auth.currentUser?.uid || userProfile.uid;
  const sellerName = (
    userProfile.displayName?.trim() ||
    userProfile.email?.trim() ||
    auth.currentUser?.email?.trim() ||
    'Venditore'
  ).slice(0, 120);
  const payload = sanitizePayloadForStorage(formData, sellerName);
  const isUsato = payload.tipoVettura === 'USATO';
  const company = societaToCompany(payload.societa);
  const usatoTotals = isUsato ? computeRiepilogoUsatoTotals(payload) : null;
  const nuovoTotals = isUsato ? null : computeRiepilogoScontiTotals(payload);
  const certEnabled = isDigitalCertificationEnabledForCompany(company);
  const requiresUsedCertification = certEnabled
    ? isUsato
      ? true
      : hasRiepilogoValuedTradeIn(payload)
    : false;

  const isNuova4m = company === 'NUOVA 4M SRL';
  const record: Omit<DiscountSummaryDoc, 'createdAt' | 'updatedAt'> = {
    id,
    protocollo,
    // SOLO per Nuova 4M S.r.l.: il riepilogo sconti va subito in controllo/verifica da Massimiliano Parenti (IN_ATTESA).
    // Per Palmucci S.p.A. / Palmucci S.r.l. passa al Back Office Palmucci (IN_VERIFICA_BO) senza certificazione digitale.
    status: isNuova4m ? 'IN_ATTESA' : 'IN_VERIFICA_BO',
    company,
    societa: payload.societa,
    sellerUid,
    sellerName,
    tipoCliente: payload.tipoCliente,
    clienteCognome: payload.clienteCognome,
    clienteNome: payload.clienteNome,
    marca: payload.marca,
    modello: payload.modello,
    tipoVettura: payload.tipoVettura as 'NUOVA' | 'KMZERO' | 'USATO',
    tipoPagamento: payload.tipoPagamento as 'CONTANTI' | 'FINANZIATO',
    dataContratto: payload.dataContratto,
    totaleTeorico: clampMoney(
      isUsato ? usatoTotals!.margineLordoVettura : nuovoTotals!.totaleTeorico,
      -5000000,
      10000000
    ),
    totaleEffettivo: clampMoney(
      isUsato ? usatoTotals!.totalePrezzoVendita : payload.totaleEffettivo,
      0,
      10000000
    ),
    delta: clampMoney(
      isUsato ? usatoTotals!.margineTotaleNetto : nuovoTotals!.delta,
      -10000000,
      10000000
    ),
    payload,
    requiresUsedCertification,
    usedCertification: null,
    reopenRequest: null,
    certificateCode: null,
    digitalSignatureCode: null,
    certifiedAt: null,
    certifiedByUid: null,
    certifiedByName: null,
    certifiedByEmail: null,
    certifierNotes: '',
    rejectionReason: '',
    rejectedAt: null,
    rejectedByUid: null,
    rejectedByName: null,
    revisionCount: 0,
    lastModifiedByBackOfficeUid: null,
    lastModifiedByBackOfficeName: null,
    lastModifiedByBackOfficeAt: null,
    backOfficeEditNotes: '',
    resubmittedAt: null,
    resubmittedByUid: null,
    resubmittedByName: null,
    printableApprovedByBackOffice: !isNuova4m,
    printableApprovedAt: null,
    printableApprovedByUid: null,
    printableApprovedByName: null,
    isFrozen: false,
    frozenNote: '',
    frozenAt: null,
    frozenByUid: null,
    frozenByName: null,
  };

  const path = `${SUMMARIES_COLLECTION}/${id}`;
  try {
    await setDoc(doc(db, SUMMARIES_COLLECTION, id), {
      ...record,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      ...record,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeDiscountSummaries(
  userProfile: UserProfileDoc,
  onUpdate: (items: DiscountSummaryDoc[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colRef = collection(db, SUMMARIES_COLLECTION);

  const currentUid = auth.currentUser?.uid || userProfile.uid;
  const isGlobalReader = isGlobalCrossCompanyProfile(userProfile);
  const isDirAmmNuova4m =
    !isGlobalReader && userProfile.role === 'direttore_amministrativo_nuova4m';
  const isBoNuova4m = !isGlobalReader && userProfile.role === 'back_office_nuova4m';
  const isBoPalmucci = !isGlobalReader && userProfile.role === 'back_office_palmucci';

  const isNuova4mManagerAll =
    !isGlobalReader &&
    !isDirAmmNuova4m &&
    !isBoNuova4m &&
    (isRespNuovoNuova4mRole(userProfile.role) ||
      isRiepilogoNuova4mCertifierEmail(userProfile.email));
  const isNuova4mUsatoOnly =
    !isGlobalReader &&
    !isDirAmmNuova4m &&
    !isBoNuova4m &&
    !isNuova4mManagerAll &&
    (isRespUsatoNuova4mRole(userProfile.role) ||
      isRiepilogoUsatoNuova4mCertifierEmail(userProfile.email));

  const isPalmucciCommercialManager =
    !isGlobalReader &&
    !isNuova4mOnlyProfile(userProfile) &&
    !isBoPalmucci &&
    isPalmucciCommercialCertifierProfile(userProfile);

  const isPalmucciNuovoOnly =
    !isGlobalReader &&
    !isNuova4mOnlyProfile(userProfile) &&
    !isBoPalmucci &&
    !isPalmucciCommercialManager &&
    (isRespNuovoPalmucciRole(userProfile.role) ||
      isRiepilogoPalmucciCertifierEmail(userProfile.email));
  const isPalmucciUsatoOnly =
    !isGlobalReader &&
    !isNuova4mOnlyProfile(userProfile) &&
    !isBoPalmucci &&
    !isPalmucciCommercialManager &&
    !isPalmucciNuovoOnly &&
    (isRespUsatoPalmucciRole(userProfile.role) ||
      isRiepilogoUsatoPalmucciCertifierEmail(userProfile.email) ||
      isRiepilogoUsedCertifierEmail(userProfile.email));

  const watchNuova4m =
    isDirAmmNuova4m || isBoNuova4m || isNuova4mManagerAll || isNuova4mUsatoOnly;
  const watchPalmucci =
    isBoPalmucci || isPalmucciCommercialManager || isPalmucciNuovoOnly || isPalmucciUsatoOnly;
  const includeOwn = !isDirAmmNuova4m && !isBoNuova4m && !isBoPalmucci;

  const queriesToWatch = isGlobalReader
    ? [query(colRef, where('status', 'in', ALL_STATUSES))]
    : [
        ...(watchNuova4m ? [query(colRef, where('company', '==', 'NUOVA 4M SRL'))] : []),
        ...(watchPalmucci
          ? [query(colRef, where('company', 'in', ['PALMUCCI SPA', 'PALMUCCI SRL']))]
          : []),
        ...(includeOwn ? [query(colRef, where('sellerUid', '==', currentUid))] : []),
      ];

  const buckets: Array<Map<string, DiscountSummaryDoc>> = queriesToWatch.map(() => new Map());

  const emitMerged = () => {
    const merged = new Map<string, DiscountSummaryDoc>();
    buckets.forEach((bucket) => {
      bucket.forEach((item, id) => {
        if (!isGlobalReader) {
          const isOwn = item.sellerUid === currentUid;
          const isCommItem = isPalmucciCommercialBrand(item.marca || item.payload?.marca);
          if (isDirAmmNuova4m || isBoNuova4m) {
            if (item.company !== 'NUOVA 4M SRL') return;
          } else if (isBoPalmucci) {
            if (item.company !== 'PALMUCCI SPA' && item.company !== 'PALMUCCI SRL') return;
          } else if (isNuova4mManagerAll) {
            if (!isOwn && item.company !== 'NUOVA 4M SRL') return;
          } else if (isNuova4mUsatoOnly) {
            if (
              !isOwn &&
              (item.company !== 'NUOVA 4M SRL' ||
                (item.tipoVettura !== 'USATO' && !doesSummaryRequireUsedCert(item)))
            ) {
              return;
            }
          } else if (isPalmucciCommercialManager) {
            if (
              !isOwn &&
              ((item.company !== 'PALMUCCI SPA' && item.company !== 'PALMUCCI SRL') || !isCommItem)
            ) {
              return;
            }
          } else if (isPalmucciNuovoOnly) {
            if (
              !isOwn &&
              ((item.company !== 'PALMUCCI SPA' && item.company !== 'PALMUCCI SRL') ||
                (item.tipoVettura === 'USATO' && !isCommItem))
            ) {
              return;
            }
          } else if (isPalmucciUsatoOnly) {
            if (
              !isOwn &&
              ((item.company !== 'PALMUCCI SPA' && item.company !== 'PALMUCCI SRL') ||
                (item.tipoVettura !== 'USATO' && !doesSummaryRequireUsedCert(item)))
            ) {
              return;
            }
          } else if (!isOwn) {
            return;
          }
        }
        merged.set(id, item);
      });
    });
    const list = Array.from(merged.values()).sort(
      (a, b) => toEpochMs(b.createdAt) - toEpochMs(a.createdAt)
    );
    onUpdate(list);
  };

  const unsubs = queriesToWatch.map((q, index) =>
    onSnapshot(
      q,
      (snap) => {
        const nextMap = new Map<string, DiscountSummaryDoc>();
        snap.docs.forEach((d) => {
          nextMap.set(d.id, d.data() as DiscountSummaryDoc);
        });
        buckets[index] = nextMap;
        emitMerged();
      },
      (error) => {
        if (onError) {
          onError(error instanceof Error ? error : new Error(String(error)));
        }
        try {
          handleFirestoreError(error, OperationType.LIST, SUMMARIES_COLLECTION);
        } catch {
          // Handled via onError callback
        }
      }
    )
  );

  return () => {
    unsubs.forEach((u) => u());
  };
}

/**
 * Lightweight subscription used in Suite Hub / top header to alert a seller whenever
 * Back Office has reopened one or more Riepilogo Sconti documents for correction.
 */
export function subscribeSellerReopenedDiscountSummaries(
  sellerUid: string,
  onUpdate: (items: DiscountSummaryDoc[]) => void
): Unsubscribe {
  const colRef = collection(db, SUMMARIES_COLLECTION);
  const q = query(colRef, where('sellerUid', '==', sellerUid));
  return onSnapshot(
    q,
    (snap) => {
      const reopened = snap.docs
        .map((d) => d.data() as DiscountSummaryDoc)
        .filter((item) => item.status === 'RIAPERTO_VENDITORE' && !item.isFrozen)
        .sort((a, b) => toEpochMs(b.updatedAt) - toEpochMs(a.updatedAt));
      onUpdate(reopened);
    },
    () => {
      onUpdate([]);
    }
  );
}

export async function certifyDiscountSummary(
  summary: DiscountSummaryDoc,
  userProfile: UserProfileDoc,
  certifierNotes = ''
): Promise<{
  certificateCode: string | null;
  digitalSignatureCode: string;
  completed: boolean;
}> {
  if (
    !canUserCertifyDiscountSummary(
      userProfile,
      summary.company,
      summary.tipoVettura,
      summary.marca || summary.payload?.marca
    )
  ) {
    throw new Error('Non sei autorizzato a certificare questo Riepilogo Sconti.');
  }
  if (summary.isFrozen) {
    throw new Error('Pratica congelata dalla Direzione: impossibile certificare.');
  }
  if (summary.status !== 'IN_ATTESA') {
    throw new Error('La pratica non è in stato IN ATTESA di certificazione.');
  }
  if (hasNuovoSignature(summary)) {
    throw new Error(
      summary.tipoVettura === 'USATO'
        ? 'La certificazione Usato risulta già apposta.'
        : 'La certificazione lato Resp. Vendite Nuovo risulta già apposta.'
    );
  }

  const needsUsed = doesSummaryRequireUsedCert(summary);
  const alreadyHasUsed = hasUsedSignature(summary);
  const willComplete = !needsUsed || alreadyHasUsed;

  const certificateCode = willComplete ? generateProtocolCode() : null;
  const digitalSignatureCode = generateDigitalSignatureCode();
  const signerUid = auth.currentUser?.uid || userProfile.uid;
  const signerName = (
    userProfile.displayName?.trim() ||
    userProfile.email?.trim() ||
    auth.currentUser?.email?.trim() ||
    'Responsabile Vendite'
  ).slice(0, 120);
  const signerEmail = (userProfile.email || auth.currentUser?.email || '')
    .trim()
    .toLowerCase()
    .slice(0, 254);
  const path = `${SUMMARIES_COLLECTION}/${summary.id}`;

  try {
    await updateDoc(doc(db, SUMMARIES_COLLECTION, summary.id), {
      status: willComplete ? 'CERTIFICATO' : 'IN_ATTESA',
      requiresUsedCertification: needsUsed,
      certificateCode,
      digitalSignatureCode,
      certifiedAt: serverTimestamp(),
      certifiedByUid: signerUid,
      certifiedByName: signerName,
      certifiedByEmail: signerEmail,
      certifierNotes: certifierNotes.trim().slice(0, 1000),
      rejectionReason: '',
      updatedAt: serverTimestamp(),
    });
    return { certificateCode, digitalSignatureCode, completed: willComplete };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function certifyDiscountSummaryUsed(
  summary: DiscountSummaryDoc,
  userProfile: UserProfileDoc,
  usedNotes = ''
): Promise<{
  certificateCode: string | null;
  digitalSignatureCode: string;
  completed: boolean;
}> {
  if (!canUserCertifyUsedDiscountSummary(userProfile, summary)) {
    throw new Error(
      summary.company === 'NUOVA 4M SRL'
        ? 'Non sei autorizzato alla certificazione lato Usato Nuova 4M S.r.l. (riservata a maurizio.muffi@nuova4m.it o in assenza a massimiliano.parenti@palmucci.it).'
        : 'Non sei autorizzato alla certificazione lato Usato (riservata a stefano.palmucci@palmucci.it o in alternativa christian.mendola@palmucci.it per pratiche con usato di valore).'
    );
  }
  if (summary.isFrozen) {
    throw new Error('Pratica congelata dalla Direzione: impossibile certificare.');
  }
  if (summary.status !== 'IN_ATTESA') {
    throw new Error('La pratica non è in stato IN ATTESA di certificazione.');
  }
  if (hasUsedSignature(summary)) {
    throw new Error('La certificazione lato Referente Usato risulta già apposta.');
  }

  const alreadyHasNuovo = hasNuovoSignature(summary);
  const willComplete = alreadyHasNuovo;

  const certificateCode = willComplete ? generateProtocolCode() : null;
  const digitalSignatureCode = generateDigitalSignatureCode();
  const signerUid = auth.currentUser?.uid || userProfile.uid;
  const signerName = (
    userProfile.displayName?.trim() ||
    userProfile.email?.trim() ||
    auth.currentUser?.email?.trim() ||
    'Referente Usato'
  ).slice(0, 120);
  const signerEmail = (userProfile.email || auth.currentUser?.email || '')
    .trim()
    .toLowerCase()
    .slice(0, 254);
  const path = `${SUMMARIES_COLLECTION}/${summary.id}`;

  try {
    await updateDoc(doc(db, SUMMARIES_COLLECTION, summary.id), {
      status: willComplete ? 'CERTIFICATO' : 'IN_ATTESA',
      requiresUsedCertification: true,
      certificateCode,
      usedCertification: {
        certifiedAt: serverTimestamp(),
        certifiedByUid: signerUid,
        certifiedByName: signerName,
        certifiedByEmail: signerEmail,
        digitalSignatureCode,
        notes: usedNotes.trim().slice(0, 1000),
      },
      rejectionReason: '',
      updatedAt: serverTimestamp(),
    });
    return { certificateCode, digitalSignatureCode, completed: willComplete };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function validateDiscountSummary(
  summary: DiscountSummaryDoc,
  userProfile: UserProfileDoc,
  validationNotes = ''
): Promise<{ validationCode: string }> {
  if (!canUserValidateDiscountSummary(userProfile, summary)) {
    throw new Error(
      summary.company === 'NUOVA 4M SRL'
        ? 'Solo Massimiliano Parenti o il Back Office Nuova 4M possono validare questo Riepilogo Sconti.'
        : `Solo il personale di ${getBackOfficeTeamLabel(summary.company)} può validare e congelare questo Riepilogo Sconti.`
    );
  }
  if (summary.isFrozen) {
    throw new Error('Pratica bloccata dalla Direzione: impossibile validare.');
  }

  const validationCode = generateProtocolCode();
  const validatorUid = auth.currentUser?.uid || userProfile.uid;
  const validatorName = (
    userProfile.displayName?.trim() ||
    userProfile.email?.trim() ||
    auth.currentUser?.email?.trim() ||
    getBackOfficeTeamLabel(summary.company)
  ).slice(0, 120);
  const validatorEmail = (
    userProfile.email ||
    auth.currentUser?.email ||
    'validazione@palmucci.it'
  )
    .trim()
    .toLowerCase()
    .slice(0, 254);
  const path = `${SUMMARIES_COLLECTION}/${summary.id}`;

  try {
    await updateDoc(doc(db, SUMMARIES_COLLECTION, summary.id), {
      status: 'CERTIFICATO',
      requiresUsedCertification: false,
      certificateCode: validationCode,
      digitalSignatureCode: 'VALIDATO',
      certifiedAt: serverTimestamp(),
      certifiedByUid: validatorUid,
      certifiedByName: validatorName,
      certifiedByEmail: validatorEmail,
      certifierNotes: validationNotes.trim().slice(0, 1000),
      rejectionReason: '',
      reopenRequest: null,
      printableApprovedByBackOffice: true,
      printableApprovedAt: serverTimestamp(),
      printableApprovedByUid: validatorUid,
      printableApprovedByName: validatorName,
      updatedAt: serverTimestamp(),
    });
    return { validationCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rejectDiscountSummary(
  summary: DiscountSummaryDoc,
  userProfile: UserProfileDoc,
  rejectionReason: string
): Promise<void> {
  const allowed =
    (summary.company === 'NUOVA 4M SRL' && isNuova4mValidatorProfile(userProfile)) ||
    canUserCertifyDiscountSummary(
      userProfile,
      summary.company,
      summary.tipoVettura,
      summary.marca || summary.payload?.marca
    ) ||
    canUserCertifyUsedDiscountSummary(userProfile, summary);
  if (!allowed) {
    throw new Error('Non sei autorizzato a rifiutare questo Riepilogo Sconti.');
  }
  if (summary.isFrozen) {
    throw new Error('Pratica congelata dalla Direzione: impossibile rifiutare.');
  }
  if (summary.status !== 'IN_ATTESA') {
    throw new Error('La pratica non è in stato IN ATTESA di validazione.');
  }
  const cleanReason = rejectionReason.trim().slice(0, 1000);
  if (cleanReason.length < 3) {
    throw new Error('Inserisci una motivazione valida del rifiuto (almeno 3 caratteri).');
  }

  const signerUid = auth.currentUser?.uid || userProfile.uid;
  const signerName = (
    userProfile.displayName?.trim() ||
    userProfile.email?.trim() ||
    auth.currentUser?.email?.trim() ||
    'Responsabile Vendite'
  ).slice(0, 120);
  const path = `${SUMMARIES_COLLECTION}/${summary.id}`;

  try {
    await updateDoc(doc(db, SUMMARIES_COLLECTION, summary.id), {
      status: 'RESPINTO',
      rejectionReason: cleanReason,
      certifierNotes: cleanReason,
      rejectedAt: serverTimestamp(),
      rejectedByUid: signerUid,
      rejectedByName: signerName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function modifyDiscountSummaryAsBackOffice(
  summary: DiscountSummaryDoc,
  updatedFormData: RiepilogoScontiData,
  backOfficeEditNotes: string,
  userProfile: UserProfileDoc,
  sendDirectlyToCertifier = false
): Promise<void> {
  if (!canBackOfficeRoleHandleCompany(userProfile.role, summary.company)) {
    throw new Error(
      `Solo il personale di ${getBackOfficeTeamLabel(summary.company)} può modificare questo documento.`
    );
  }
  if (summary.isFrozen) {
    throw new Error('Pratica congelata dalla Direzione: impossibile modificare.');
  }

  const payload = sanitizePayloadForStorage(updatedFormData, summary.sellerName);
  const isUsato = payload.tipoVettura === 'USATO';
  const usatoTotals = isUsato ? computeRiepilogoUsatoTotals(payload) : null;
  const nuovoTotals = isUsato ? null : computeRiepilogoScontiTotals(payload);
  const company = societaToCompany(payload.societa);
  const certEnabled = isDigitalCertificationEnabledForCompany(company);
  const effectiveSendToCertifier = certEnabled && sendDirectlyToCertifier;
  const requiresUsedCertification = certEnabled
    ? isUsato
      ? true
      : hasRiepilogoValuedTradeIn(payload)
    : false;
  if (!canBackOfficeRoleHandleCompany(userProfile.role, company)) {
    throw new Error(
      'Non puoi spostare il documento su una società fuori dal tuo perimetro Back Office.'
    );
  }

  const boUid = auth.currentUser?.uid || userProfile.uid;
  const boName = (
    userProfile.displayName?.trim() ||
    userProfile.email?.trim() ||
    auth.currentUser?.email?.trim() ||
    'Back Office'
  ).slice(0, 120);
  const path = `${SUMMARIES_COLLECTION}/${summary.id}`;

  const updatePayload: Record<string, unknown> = {
    status: effectiveSendToCertifier ? 'IN_ATTESA' : 'MODIFICATO_BO',
    company,
    societa: payload.societa,
    tipoCliente: payload.tipoCliente,
    clienteCognome: payload.clienteCognome,
    clienteNome: payload.clienteNome,
    marca: payload.marca,
    modello: payload.modello,
    tipoVettura: payload.tipoVettura as 'NUOVA' | 'KMZERO' | 'USATO',
    tipoPagamento: payload.tipoPagamento as 'CONTANTI' | 'FINANZIATO',
    dataContratto: payload.dataContratto,
    totaleTeorico: clampMoney(
      isUsato ? usatoTotals!.margineLordoVettura : nuovoTotals!.totaleTeorico,
      -5000000,
      10000000
    ),
    totaleEffettivo: clampMoney(
      isUsato ? usatoTotals!.totalePrezzoVendita : payload.totaleEffettivo,
      0,
      10000000
    ),
    delta: clampMoney(
      isUsato ? usatoTotals!.margineTotaleNetto : nuovoTotals!.delta,
      -10000000,
      10000000
    ),
    payload,
    requiresUsedCertification,
    usedCertification: null,
    reopenRequest: null,
    // Invalidate any previous certification/rejection
    certificateCode: null,
    digitalSignatureCode: null,
    certifiedAt: null,
    certifiedByUid: null,
    certifiedByName: null,
    certifiedByEmail: null,
    certifierNotes: '',
    rejectionReason: '',
    rejectedAt: null,
    rejectedByUid: null,
    rejectedByName: null,
    revisionCount: Math.min(1000, Math.max(1, (Number(summary.revisionCount) || 0) + 1)),
    lastModifiedByBackOfficeUid: boUid,
    lastModifiedByBackOfficeName: boName,
    lastModifiedByBackOfficeAt: serverTimestamp(),
    backOfficeEditNotes: backOfficeEditNotes.trim().slice(0, 1000),
    printableApprovedByBackOffice: company !== 'NUOVA 4M SRL',
    printableApprovedAt: null,
    printableApprovedByUid: null,
    printableApprovedByName: null,
    updatedAt: serverTimestamp(),
  };

  if (effectiveSendToCertifier) {
    updatePayload.resubmittedAt = serverTimestamp();
    updatePayload.resubmittedByUid = boUid;
    updatePayload.resubmittedByName = boName;
  }

  try {
    await updateDoc(doc(db, SUMMARIES_COLLECTION, summary.id), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function resubmitDiscountSummaryForCertification(
  summary: DiscountSummaryDoc,
  userProfile: UserProfileDoc
): Promise<void> {
  if (!isDigitalCertificationEnabledForCompany(summary.company)) {
    throw new Error(
      'La certificazione digitale dei Riepiloghi Sconti non è attiva per Palmucci S.p.A. e Palmucci S.r.l.: il Back Office Palmucci può verificare, modificare e stampare direttamente il PDF.'
    );
  }
  if (!canBackOfficeRoleHandleCompany(userProfile.role, summary.company)) {
    throw new Error(
      `Solo il personale di ${getBackOfficeTeamLabel(summary.company)} può inviare il documento al Responsabile Vendite Nuovo.`
    );
  }
  if (summary.isFrozen) {
    throw new Error('Pratica congelata dalla Direzione: impossibile inviare.');
  }
  if (summary.status !== 'IN_VERIFICA_BO' && summary.status !== 'MODIFICATO_BO') {
    throw new Error(
      'La pratica deve essere in verifica o modificata dal Back Office per poter essere inviata al Responsabile.'
    );
  }

  const boUid = auth.currentUser?.uid || userProfile.uid;
  const boName = (
    userProfile.displayName?.trim() ||
    userProfile.email?.trim() ||
    auth.currentUser?.email?.trim() ||
    'Back Office'
  ).slice(0, 120);
  const path = `${SUMMARIES_COLLECTION}/${summary.id}`;

  try {
    await updateDoc(doc(db, SUMMARIES_COLLECTION, summary.id), {
      status: 'IN_ATTESA',
      requiresUsedCertification: doesSummaryRequireUsedCert(summary),
      reopenRequest: null,
      resubmittedAt: serverTimestamp(),
      resubmittedByUid: boUid,
      resubmittedByName: boName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reopenDiscountSummaryForSeller(
  summary: DiscountSummaryDoc,
  userProfile: UserProfileDoc,
  reopenNote = ''
): Promise<void> {
  if (!canUserReopenDiscountSummaryForSeller(userProfile, summary)) {
    throw new Error(
      summary.status === 'CERTIFICATO'
        ? `Dopo la certificazione il Riepilogo Sconti può essere modificato o riaperto esclusivamente dal personale di ${getBackOfficeTeamLabel(summary.company)}.`
        : `Solo il personale di ${getBackOfficeTeamLabel(summary.company)} può riaprire il documento per il venditore.`
    );
  }
  if (summary.isFrozen) {
    throw new Error('Pratica congelata dalla Direzione: impossibile riaprire.');
  }
  const cleanNote = reopenNote.trim().slice(0, 1000);

  const boUid = auth.currentUser?.uid || userProfile.uid;
  const boName = (
    userProfile.displayName?.trim() ||
    userProfile.email?.trim() ||
    auth.currentUser?.email?.trim() ||
    'Back Office'
  ).slice(0, 120);
  const path = `${SUMMARIES_COLLECTION}/${summary.id}`;

  try {
    await updateDoc(doc(db, SUMMARIES_COLLECTION, summary.id), {
      status: 'RIAPERTO_VENDITORE',
      reopenRequest: {
        note: cleanNote,
        reopenedAt: serverTimestamp(),
        reopenedByUid: boUid,
        reopenedByName: boName,
      },
      // Invalidate any previous signatures or rejection so the corrected summary goes through fresh verification
      certificateCode: null,
      digitalSignatureCode: null,
      certifiedAt: null,
      certifiedByUid: null,
      certifiedByName: null,
      certifiedByEmail: null,
      certifierNotes: '',
      usedCertification: null,
      rejectionReason: '',
      rejectedAt: null,
      rejectedByUid: null,
      rejectedByName: null,
      printableApprovedByBackOffice: summary.company !== 'NUOVA 4M SRL',
      printableApprovedAt: null,
      printableApprovedByUid: null,
      printableApprovedByName: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * SOLO per Nuova 4M S.r.l.: dopo la certificazione di Massimiliano Parenti (e Maurizio Muffi se usato),
 * il Back Office Nuova 4M abilita ufficialmente il documento alla stampa PDF.
 */
export async function approveDiscountSummaryPrintableByBackOffice(
  summary: DiscountSummaryDoc,
  userProfile: UserProfileDoc
): Promise<void> {
  if (!canUserApprovePrintableDiscountSummary(userProfile, summary)) {
    throw new Error(
      'Solo il Back Office Nuova 4M può rendere stampabile un Riepilogo Sconti Nuova 4M già certificato.'
    );
  }
  const boUid = auth.currentUser?.uid || userProfile.uid;
  const boName = (
    userProfile.displayName?.trim() ||
    userProfile.email?.trim() ||
    auth.currentUser?.email?.trim() ||
    'Back Office Nuova 4M'
  ).slice(0, 120);
  const path = `${SUMMARIES_COLLECTION}/${summary.id}`;

  try {
    await updateDoc(doc(db, SUMMARIES_COLLECTION, summary.id), {
      printableApprovedByBackOffice: true,
      printableApprovedAt: serverTimestamp(),
      printableApprovedByUid: boUid,
      printableApprovedByName: boName,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveSellerCorrectedDiscountSummary(
  summary: DiscountSummaryDoc,
  updatedFormData: RiepilogoScontiData,
  userProfile: UserProfileDoc
): Promise<void> {
  if (!canSellerEditReopenedDiscountSummary(userProfile, summary)) {
    throw new Error(
      'Non puoi modificare questo Riepilogo Sconti: il documento non risulta riaperto a tuo nome dal Back Office.'
    );
  }
  if (!updatedFormData.tipoVettura || !updatedFormData.tipoPagamento) {
    throw new Error('Seleziona Tipologia Vettura e Modalità Pagamento prima di salvare.');
  }
  const tipoCliente = sanitizeClientEntityType(updatedFormData.tipoCliente);
  if (tipoCliente === 'AZIENDA') {
    if (!updatedFormData.clienteCognome?.trim()) {
      throw new Error('Inserisci la Ragione Sociale dell’azienda prima di salvare.');
    }
  } else if (!updatedFormData.clienteCognome?.trim() || !updatedFormData.clienteNome?.trim()) {
    throw new Error('Inserisci Cognome e Nome del cliente prima di salvare.');
  }

  const payload = sanitizePayloadForStorage(updatedFormData, summary.sellerName);
  const isUsato = payload.tipoVettura === 'USATO';
  const usatoTotals = isUsato ? computeRiepilogoUsatoTotals(payload) : null;
  const nuovoTotals = isUsato ? null : computeRiepilogoScontiTotals(payload);
  const company = societaToCompany(payload.societa);
  const certEnabled = isDigitalCertificationEnabledForCompany(company);
  const requiresUsedCertification = certEnabled
    ? isUsato
      ? true
      : hasRiepilogoValuedTradeIn(payload)
    : false;
  const path = `${SUMMARIES_COLLECTION}/${summary.id}`;

  try {
    const isNuova4m = company === 'NUOVA 4M SRL';
    await updateDoc(doc(db, SUMMARIES_COLLECTION, summary.id), {
      status: isNuova4m ? 'IN_ATTESA' : 'IN_VERIFICA_BO',
      company,
      societa: payload.societa,
      tipoCliente: payload.tipoCliente,
      clienteCognome: payload.clienteCognome,
      clienteNome: payload.clienteNome,
      marca: payload.marca,
      modello: payload.modello,
      tipoVettura: payload.tipoVettura as 'NUOVA' | 'KMZERO' | 'USATO',
      tipoPagamento: payload.tipoPagamento as 'CONTANTI' | 'FINANZIATO',
      dataContratto: payload.dataContratto,
      totaleTeorico: clampMoney(
        isUsato ? usatoTotals!.margineLordoVettura : nuovoTotals!.totaleTeorico,
        -5000000,
        10000000
      ),
      totaleEffettivo: clampMoney(
        isUsato ? usatoTotals!.totalePrezzoVendita : payload.totaleEffettivo,
        0,
        10000000
      ),
      delta: clampMoney(
        isUsato ? usatoTotals!.margineTotaleNetto : nuovoTotals!.delta,
        -10000000,
        10000000
      ),
      payload,
      requiresUsedCertification,
      printableApprovedByBackOffice: !isNuova4m,
      printableApprovedAt: null,
      printableApprovedByUid: null,
      printableApprovedByName: null,
      revisionCount: Math.min(1000, Math.max(1, (Number(summary.revisionCount) || 0) + 1)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setDiscountSummaryFrozenState(
  summary: DiscountSummaryDoc,
  freeze: boolean,
  frozenNote: string,
  userProfile: UserProfileDoc
): Promise<void> {
  if (userProfile.role !== 'titolare') {
    throw new Error('Solo i Titolari possono bloccare o sbloccare la pratica.');
  }
  const titolareUid = auth.currentUser?.uid || userProfile.uid;
  const titolareName = (
    userProfile.displayName?.trim() ||
    userProfile.email?.trim() ||
    auth.currentUser?.email?.trim() ||
    'Titolare'
  ).slice(0, 120);
  const path = `${SUMMARIES_COLLECTION}/${summary.id}`;

  try {
    await updateDoc(doc(db, SUMMARIES_COLLECTION, summary.id), {
      isFrozen: freeze,
      frozenNote: freeze ? frozenNote.trim().slice(0, 500) : '',
      frozenAt: freeze ? serverTimestamp() : null,
      frozenByUid: freeze ? titolareUid : null,
      frozenByName: freeze ? titolareName : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteDiscountSummaryAdmin(summaryId: string): Promise<void> {
  const path = `${SUMMARIES_COLLECTION}/${summaryId}`;
  try {
    await deleteDoc(doc(db, SUMMARIES_COLLECTION, summaryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// WhatsApp Dispatch (STRICTLY Simone Petroni for Palmucci, Massimiliano Parenti for Nuova 4M)
// ============================================================================

function normalizeWhatsAppDigits(raw: string): string {
  const digits = raw.replace(/\D+/g, '').slice(0, 15);
  if (!digits) return '';
  if (digits.length >= 9 && digits.length <= 10 && digits.startsWith('3')) {
    return `39${digits}`;
  }
  return digits;
}

export function subscribeRiepilogoWhatsAppConfig(
  onUpdate: (config: RiepilogoScontiWhatsAppConfigDoc) => void
): Unsubscribe {
  const ref = doc(db, 'appSettings', WHATSAPP_CONFIG_DOC_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate({
          palmucciCertifierWhatsappNumber: '',
          palmucciCommercialCertifierWhatsappNumber: PALMUCCI_COMMERCIAL_DEFAULT_WHATSAPP,
          nuova4mCertifierWhatsappNumber: '',
          palmucciUsatoCertifierWhatsappNumber: '',
          palmucciUsatoBackupWhatsappNumber: '',
          nuova4mUsatoCertifierWhatsappNumber: '',
        });
        return;
      }
      const raw = snap.data() as Partial<RiepilogoScontiWhatsAppConfigDoc>;
      onUpdate({
        palmucciCertifierWhatsappNumber:
          typeof raw.palmucciCertifierWhatsappNumber === 'string'
            ? raw.palmucciCertifierWhatsappNumber
            : '',
        palmucciCommercialCertifierWhatsappNumber:
          typeof raw.palmucciCommercialCertifierWhatsappNumber === 'string' &&
          raw.palmucciCommercialCertifierWhatsappNumber.trim()
            ? raw.palmucciCommercialCertifierWhatsappNumber
            : PALMUCCI_COMMERCIAL_DEFAULT_WHATSAPP,
        nuova4mCertifierWhatsappNumber:
          typeof raw.nuova4mCertifierWhatsappNumber === 'string'
            ? raw.nuova4mCertifierWhatsappNumber
            : '',
        palmucciUsatoCertifierWhatsappNumber:
          typeof raw.palmucciUsatoCertifierWhatsappNumber === 'string'
            ? raw.palmucciUsatoCertifierWhatsappNumber
            : '',
        palmucciUsatoBackupWhatsappNumber:
          typeof raw.palmucciUsatoBackupWhatsappNumber === 'string'
            ? raw.palmucciUsatoBackupWhatsappNumber
            : '',
        nuova4mUsatoCertifierWhatsappNumber:
          typeof raw.nuova4mUsatoCertifierWhatsappNumber === 'string'
            ? raw.nuova4mUsatoCertifierWhatsappNumber
            : '',
        updatedAt: raw.updatedAt,
      });
    },
    () => {
      onUpdate({
        palmucciCertifierWhatsappNumber: '',
        palmucciCommercialCertifierWhatsappNumber: PALMUCCI_COMMERCIAL_DEFAULT_WHATSAPP,
        nuova4mCertifierWhatsappNumber: '',
        palmucciUsatoCertifierWhatsappNumber: '',
        palmucciUsatoBackupWhatsappNumber: '',
        nuova4mUsatoCertifierWhatsappNumber: '',
      });
    }
  );
}

export async function saveRiepilogoWhatsAppConfig(input: {
  palmucciCertifierWhatsappNumber: string;
  palmucciCommercialCertifierWhatsappNumber?: string;
  nuova4mCertifierWhatsappNumber: string;
  palmucciUsatoCertifierWhatsappNumber?: string;
  palmucciUsatoBackupWhatsappNumber?: string;
  nuova4mUsatoCertifierWhatsappNumber?: string;
}): Promise<RiepilogoScontiWhatsAppConfigDoc> {
  const palmucciNum = normalizeWhatsAppDigits(input.palmucciCertifierWhatsappNumber || '');
  const palmucciCommercialNum = normalizeWhatsAppDigits(
    input.palmucciCommercialCertifierWhatsappNumber ?? PALMUCCI_COMMERCIAL_DEFAULT_WHATSAPP
  );
  const nuova4mNum = normalizeWhatsAppDigits(input.nuova4mCertifierWhatsappNumber || '');
  const palmucciUsatoNum = normalizeWhatsAppDigits(
    input.palmucciUsatoCertifierWhatsappNumber || ''
  );
  const palmucciUsatoBackupNum = normalizeWhatsAppDigits(
    input.palmucciUsatoBackupWhatsappNumber || ''
  );
  const nuova4mUsatoNum = normalizeWhatsAppDigits(
    input.nuova4mUsatoCertifierWhatsappNumber || ''
  );

  if (palmucciNum && (palmucciNum.length < 8 || palmucciNum.length > 15)) {
    throw new Error(
      'Numero WhatsApp Simone Petroni non valido (8-15 cifre, es. 393331234567).'
    );
  }
  if (
    palmucciCommercialNum &&
    (palmucciCommercialNum.length < 8 || palmucciCommercialNum.length > 15)
  ) {
    throw new Error(
      'Numero WhatsApp Andrea Alongi (Veicoli Commerciali) non valido (8-15 cifre, es. 393349930097).'
    );
  }
  if (nuova4mNum && (nuova4mNum.length < 8 || nuova4mNum.length > 15)) {
    throw new Error(
      'Numero WhatsApp Massimiliano Parenti non valido (8-15 cifre, es. 393331234567).'
    );
  }
  if (palmucciUsatoNum && (palmucciUsatoNum.length < 8 || palmucciUsatoNum.length > 15)) {
    throw new Error(
      'Numero WhatsApp Stefano Palmucci non valido (8-15 cifre, es. 393331234567).'
    );
  }
  if (
    palmucciUsatoBackupNum &&
    (palmucciUsatoBackupNum.length < 8 || palmucciUsatoBackupNum.length > 15)
  ) {
    throw new Error(
      'Numero WhatsApp Christian Mendola non valido (8-15 cifre, es. 393331234567).'
    );
  }
  if (nuova4mUsatoNum && (nuova4mUsatoNum.length < 8 || nuova4mUsatoNum.length > 15)) {
    throw new Error(
      'Numero WhatsApp Maurizio Muffi non valido (8-15 cifre, es. 393331234567).'
    );
  }

  const path = `appSettings/${WHATSAPP_CONFIG_DOC_ID}`;
  try {
    await setDoc(doc(db, 'appSettings', WHATSAPP_CONFIG_DOC_ID), {
      palmucciCertifierWhatsappNumber: palmucciNum,
      palmucciCommercialCertifierWhatsappNumber: palmucciCommercialNum,
      nuova4mCertifierWhatsappNumber: nuova4mNum,
      palmucciUsatoCertifierWhatsappNumber: palmucciUsatoNum,
      palmucciUsatoBackupWhatsappNumber: palmucciUsatoBackupNum,
      nuova4mUsatoCertifierWhatsappNumber: nuova4mUsatoNum,
      updatedAt: serverTimestamp(),
    });
    return {
      palmucciCertifierWhatsappNumber: palmucciNum,
      palmucciCommercialCertifierWhatsappNumber: palmucciCommercialNum,
      nuova4mCertifierWhatsappNumber: nuova4mNum,
      palmucciUsatoCertifierWhatsappNumber: palmucciUsatoNum,
      palmucciUsatoBackupWhatsappNumber: palmucciUsatoBackupNum,
      nuova4mUsatoCertifierWhatsappNumber: nuova4mUsatoNum,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface RiepilogoWhatsAppRecipient {
  name: string;
  email: string;
  companyLabel: string;
  phone: string;
}

/**
 * STRICT WHATSAPP ROUTING:
 * - Palmucci S.p.A. / S.r.l. Veicoli Commerciali (Fiat Professional / Peugeot Professional):
 *   Andrea Alongi (default 393349930097); alternativa in assenza Simone Petroni
 * - Palmucci S.p.A. / Palmucci S.r.l. Nuovo / Km Zero (altri brand): ONLY simone.petroni@palmucci.it
 * - Palmucci S.p.A. / Palmucci S.r.l. Usato (altri brand): stefano.palmucci@palmucci.it
 * - Nuova 4M S.r.l. (Nuovo / Km Zero e Usato lato Direzione): massimiliano.parenti@palmucci.it
 */
export function getRiepilogoWhatsAppRecipient(
  company: TradeInCompany,
  config: RiepilogoScontiWhatsAppConfigDoc,
  tipoVettura?: RiepilogoVetturaType,
  marca?: string
): RiepilogoWhatsAppRecipient {
  if (company === 'NUOVA 4M SRL') {
    return {
      name: 'Massimiliano Parenti',
      email: RIEPILOGO_NUOVA_4M_CERTIFIER_EMAIL,
      companyLabel: 'Nuova 4M S.r.l.',
      phone: config.nuova4mCertifierWhatsappNumber || '',
    };
  }
  if (isPalmucciCommercialBrand(marca)) {
    return {
      name: `${PALMUCCI_COMMERCIAL_CERTIFIER_NAME} (Veicoli Commerciali)`,
      email: PALMUCCI_COMMERCIAL_CERTIFIER_EMAIL,
      companyLabel: company === 'PALMUCCI SRL' ? 'Palmucci S.r.l.' : 'Dott. M. Palmucci S.p.A.',
      phone:
        config.palmucciCommercialCertifierWhatsappNumber || PALMUCCI_COMMERCIAL_DEFAULT_WHATSAPP,
    };
  }
  if (tipoVettura === 'USATO') {
    return {
      name: 'Stefano Palmucci',
      email: RIEPILOGO_USATO_PALMUCCI_CERTIFIER_EMAIL,
      companyLabel: company === 'PALMUCCI SRL' ? 'Palmucci S.r.l.' : 'Dott. M. Palmucci S.p.A.',
      phone: config.palmucciUsatoCertifierWhatsappNumber || '',
    };
  }
  return {
    name: 'Simone Petroni',
    email: RIEPILOGO_PALMUCCI_PRIMARY_CERTIFIER_EMAIL,
    companyLabel: company === 'PALMUCCI SRL' ? 'Palmucci S.r.l.' : 'Dott. M. Palmucci S.p.A.',
    phone: config.palmucciCertifierWhatsappNumber || '',
  };
}

export function buildRiepilogoWhatsAppUrl(
  summary: DiscountSummaryDoc,
  config: RiepilogoScontiWhatsAppConfigDoc,
  kind: 'INVIO' | 'SOLLECITO' | 'REINVIO_BO',
  overridePhone?: string
): string | null {
  const effectiveMarca = summary.marca || summary.payload?.marca;
  const recipient = getRiepilogoWhatsAppRecipient(
    summary.company,
    config,
    summary.tipoVettura,
    effectiveMarca
  );
  const digits = normalizeWhatsAppDigits(overridePhone || recipient.phone);
  if (!digits) return null;

  const isUsato = summary.tipoVettura === 'USATO';
  const isNuova4m = summary.company === 'NUOVA 4M SRL';
  const isCommercial =
    !isNuova4m && isPalmucciCommercialBrand(effectiveMarca);
  const heading = isNuova4m
    ? isUsato
      ? kind === 'SOLLECITO'
        ? '*SOLLECITO VALIDAZIONE RIEPILOGO USATO (NUOVA 4M)*'
        : '*RIEPILOGO SCONTI USATO DA VALIDARE (NUOVA 4M)*'
      : kind === 'SOLLECITO'
        ? '*SOLLECITO VALIDAZIONE RIEPILOGO SCONTI (NUOVA 4M)*'
        : '*RIEPILOGO SCONTI DA VALIDARE (NUOVA 4M)*'
    : isCommercial
      ? kind === 'SOLLECITO'
        ? '*SOLLECITO CERTIFICAZIONE VEICOLI COMMERCIALI - RIEPILOGO SCONTI*'
        : kind === 'REINVIO_BO'
          ? '*REINVIO BACK OFFICE - VEICOLI COMMERCIALI RIEPILOGO SCONTI*'
          : '*NUOVO RIEPILOGO SCONTI VEICOLI COMMERCIALI DA CERTIFICARE*'
      : isUsato
        ? kind === 'SOLLECITO'
          ? '*SOLLECITO CERTIFICAZIONE RIEPILOGO USATO*'
          : kind === 'REINVIO_BO'
            ? '*REINVIO BACK OFFICE - NUOVA CERTIFICAZIONE RIEPILOGO USATO*'
            : '*NUOVO RIEPILOGO SCONTI USATO DA CERTIFICARE*'
        : kind === 'SOLLECITO'
          ? '*SOLLECITO CERTIFICAZIONE RIEPILOGO SCONTI*'
          : kind === 'REINVIO_BO'
            ? '*REINVIO BACK OFFICE - NUOVA CERTIFICAZIONE RIEPILOGO SCONTI*'
            : '*NUOVO RIEPILOGO SCONTI DA CERTIFICARE*';

  const vehicle = `${summary.marca || '-'} ${summary.modello || ''}`.trim();
  const targa = summary.payload?.usatoDetails?.targa?.trim();
  const clienteCognome = (summary.clienteCognome ?? summary.payload?.clienteCognome ?? '').trim();
  const clienteNome = (summary.clienteNome ?? summary.payload?.clienteNome ?? '').trim();
  const clienteFull = `${clienteCognome} ${clienteNome}`.trim();
  const deltaSign = summary.delta > 0.005 ? '+' : summary.delta < -0.005 ? '-' : '';
  const deltaStr = `${deltaSign}${formatEuro(Math.abs(summary.delta))}`;

  const deepLink = buildCertificationDeepLink('riepilogo_sconti', summary.id);

  const lines = isUsato
    ? [
        heading,
        `Protocollo: ${summary.protocollo}`,
        `Società: ${summary.societa}`,
        ...(clienteFull ? [`Cliente: ${clienteFull}`] : []),
        `Venditore: ${summary.sellerName}`,
        `Vettura Usata: ${vehicle}${targa ? ` · Targa ${targa}` : ''} (${summary.tipoPagamento === 'FINANZIATO' ? 'Finanziato' : 'Contanti'})`,
        `Totale Prezzo di Vendita: ${formatEuro(summary.totaleEffettivo)}`,
        `Margine Lordo Vettura: ${formatEuro(summary.totaleTeorico)}`,
        `Margine Totale Netto: ${deltaStr}`,
        ...(kind === 'REINVIO_BO' && summary.backOfficeEditNotes
          ? [`Nota modifica Back Office: ${summary.backOfficeEditNotes}`]
          : []),
        '',
        isNuova4m ? 'Apri e valida direttamente da telefono:' : 'Apri direttamente da telefono:',
        deepLink,
      ]
    : [
        heading,
        `Protocollo: ${summary.protocollo}`,
        `Società: ${summary.societa}`,
        ...(clienteFull ? [`Cliente: ${clienteFull}`] : []),
        `Venditore: ${summary.sellerName}`,
        `Veicolo: ${vehicle} (${summary.tipoVettura === 'KMZERO' ? 'Km Zero' : 'Nuovo'} · ${summary.tipoPagamento === 'FINANZIATO' ? 'Finanziato' : 'Contanti'})`,
        `Totale Teorico: ${formatEuro(summary.totaleTeorico)}`,
        `Totale Effettivo: ${formatEuro(summary.totaleEffettivo)}`,
        ...((() => {
          const mp =
            (summary.payload?.hasMediazione
              ? Math.max(0, Number(summary.payload.mediazioneCosto) || 0)
              : 0) +
            (summary.payload?.hasPresentazione ? RIEPILOGO_PRESENTAZIONE_FIXED_COST : 0);
          return mp > 0 ? [`Mediazione / Presentazione (su Delta): +${formatEuro(mp)}`] : [];
        })()),
        `Delta: ${deltaStr}`,
        ...(kind === 'REINVIO_BO' && summary.backOfficeEditNotes
          ? [`Nota modifica Back Office: ${summary.backOfficeEditNotes}`]
          : []),
        '',
        isNuova4m ? 'Apri e valida direttamente da telefono:' : 'Apri direttamente da telefono:',
        deepLink,
      ];

  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join('\n'))}`;
}

/**
 * Sollecito WhatsApp dedicato per Nuova 4M S.r.l. verso Maurizio Muffi (Resp. Usato):
 * valido per Riepiloghi Sconti Usato Nuova 4M e Nuovo/Km0 Nuova 4M con usato di valore.
 */
export function buildRiepilogoNuova4mUsatoSollecitoUrl(
  summary: DiscountSummaryDoc,
  config: RiepilogoScontiWhatsAppConfigDoc,
  kind: 'SOLLECITO' | 'REINVIO_BO' = 'SOLLECITO'
): string | null {
  const digits = normalizeWhatsAppDigits(config.nuova4mUsatoCertifierWhatsappNumber || '');
  if (!digits) return null;

  const isUsato = summary.tipoVettura === 'USATO';
  const vehicle = `${summary.marca || '-'} ${summary.modello || ''}`.trim();
  const targa = summary.payload?.usatoDetails?.targa?.trim();
  const clienteCognome = (summary.clienteCognome ?? summary.payload?.clienteCognome ?? '').trim();
  const clienteNome = (summary.clienteNome ?? summary.payload?.clienteNome ?? '').trim();
  const clienteFull = `${clienteCognome} ${clienteNome}`.trim();
  const deepLink = buildCertificationDeepLink('riepilogo_sconti', summary.id);

  const heading = isUsato
    ? kind === 'REINVIO_BO'
      ? '*SOLLECITO BACK OFFICE NUOVA 4M - NUOVA CERTIFICAZIONE RIEPILOGO USATO*'
      : '*SOLLECITO BACK OFFICE NUOVA 4M - CERTIFICAZIONE RIEPILOGO USATO*'
    : '*SOLLECITO BACK OFFICE NUOVA 4M - CERTIFICAZIONE USATO IN PERMUTA*';

  const lines = [
    heading,
    'Destinatario: Maurizio Muffi (Resp. Usato Nuova 4M)',
    `Protocollo: ${summary.protocollo}`,
    `Società: ${summary.societa}`,
    ...(clienteFull ? [`Cliente: ${clienteFull}`] : []),
    `Venditore: ${summary.sellerName}`,
    isUsato
      ? `Vettura Usata: ${vehicle}${targa ? ` · Targa ${targa}` : ''} (${summary.tipoPagamento === 'FINANZIATO' ? 'Finanziato' : 'Contanti'})`
      : `Veicolo: ${vehicle} (${summary.tipoVettura === 'KMZERO' ? 'Km Zero' : 'Nuovo'} · Permuta da certificare)`,
    'Doppia certificazione Nuova 4M: Maurizio Muffi + Massimiliano Parenti',
    '',
    'Apri e certifica il Riepilogo Sconti:',
    deepLink,
  ];

  return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export interface PalmucciUsatoSollecitoLinks {
  stefanoUrl: string | null;
  christianUrl: string | null;
  stefanoEmail: string;
  christianEmail: string;
}

/**
 * Sollecito WhatsApp dedicato da Back Office Palmucci verso Responsabile Usato:
 * - Primario: Stefano Palmucci (stefano.palmucci@palmucci.it)
 * - Alternativa: Christian Mendola (christian.mendola@palmucci.it)
 * Valido sia per Riepiloghi Sconti Usato Palmucci sia per Riepiloghi Nuovo/Km0 con usato da certificare.
 */
export function buildRiepilogoPalmucciUsatoSollecitoUrls(
  summary: DiscountSummaryDoc,
  config: RiepilogoScontiWhatsAppConfigDoc,
  kind: 'SOLLECITO' | 'REINVIO_BO' = 'SOLLECITO'
): PalmucciUsatoSollecitoLinks {
  const stefanoDigits = normalizeWhatsAppDigits(config.palmucciUsatoCertifierWhatsappNumber || '');
  const christianDigits = normalizeWhatsAppDigits(config.palmucciUsatoBackupWhatsappNumber || '');

  const isUsato = summary.tipoVettura === 'USATO';
  const vehicle = `${summary.marca || '-'} ${summary.modello || ''}`.trim();
  const targa = summary.payload?.usatoDetails?.targa?.trim();
  const clienteCognome = (summary.clienteCognome ?? summary.payload?.clienteCognome ?? '').trim();
  const clienteNome = (summary.clienteNome ?? summary.payload?.clienteNome ?? '').trim();
  const clienteFull = `${clienteCognome} ${clienteNome}`.trim();
  const deepLink = buildCertificationDeepLink('riepilogo_sconti', summary.id);

  const buildUrlFor = (digits: string, recipientName: string): string | null => {
    if (!digits) return null;
    const heading = isUsato
      ? kind === 'REINVIO_BO'
        ? '*SOLLECITO BACK OFFICE PALMUCCI - NUOVA CERTIFICAZIONE RIEPILOGO USATO*'
        : '*SOLLECITO BACK OFFICE PALMUCCI - CERTIFICAZIONE RIEPILOGO USATO*'
      : '*SOLLECITO BACK OFFICE PALMUCCI - CERTIFICAZIONE USATO IN PERMUTA*';

    const lines = [
      heading,
      `Destinatario: ${recipientName}`,
      `Protocollo: ${summary.protocollo}`,
      `Società: ${summary.societa}`,
      ...(clienteFull ? [`Cliente: ${clienteFull}`] : []),
      `Venditore: ${summary.sellerName}`,
      isUsato
        ? `Vettura Usata: ${vehicle}${targa ? ` · Targa ${targa}` : ''} (${summary.tipoPagamento === 'FINANZIATO' ? 'Finanziato' : 'Contanti'})`
        : `Veicolo: ${vehicle} (${summary.tipoVettura === 'KMZERO' ? 'Km Zero' : 'Nuovo'} · Permuta da certificare)`,
      ...(isUsato
        ? [
            `Prezzo Vendita: ${formatEuro(summary.totaleEffettivo)}`,
            `Margine Lordo Vettura: ${formatEuro(summary.totaleTeorico)}`,
          ]
        : [
            `Valore Permuta Riferimento: ${formatEuro(
              summary.payload?.detrIva40
                ? summary.payload?.permutaNetto || 0
                : summary.payload?.permutaLordo || 0
            )}`,
            `Totale Effettivo Contratto: ${formatEuro(summary.totaleEffettivo)}`,
          ]),
      '',
      'Apri e certifica il Riepilogo Sconti:',
      deepLink,
    ];
    return `https://wa.me/${digits}?text=${encodeURIComponent(lines.join('\n'))}`;
  };

  return {
    stefanoUrl: buildUrlFor(stefanoDigits, 'Stefano Palmucci'),
    christianUrl: buildUrlFor(christianDigits, 'Christian Mendola'),
    stefanoEmail: RIEPILOGO_USATO_PALMUCCI_CERTIFIER_EMAIL,
    christianEmail: RIEPILOGO_USED_BACKUP_CERTIFIER_EMAIL,
  };
}

