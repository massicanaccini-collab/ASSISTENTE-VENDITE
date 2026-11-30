export type FormulaCode = 'L' | 'V' | 'D' | 'E';

export type SuiteRole =
  | 'admin'
  | 'titolare'
  | 'resp_nuovo'
  | 'resp_usato'
  | 'venditore_nuovo'
  | 'venditore_usato'
  | 'venditore'
  | 'back_office';

export type SuiteAppId = 'assistente_nuovo' | 'assistente_usato' | 'certificazione_vgf';

export type SuiteModuleView = 'hub' | 'assistente' | 'vgf' | 'documents' | 'users';

export interface RowCounts {
  L: number;
  V: number;
  D: number;
  E: number;
}

export interface BrandDoc {
  id: string;
  name: string;
  accentColor: string;
  periodLabel: string;
  dealershipId: 'gruppo-palmucci';
  sortOrder: number;
  active: boolean;
  rowCounts: RowCounts;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type TableRowMap = Record<string, string>;

export interface FinancingTableDoc {
  brandId: string;
  formula: FormulaCode;
  dealershipId: 'gruppo-palmucci';
  periodLabel: string;
  headers: string[];
  rows: TableRowMap[];
  rowCount: number;
  sourceFileName: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DealershipSettingsDoc {
  dealershipName: string;
  stellantisUrl: string;
  deutscheBankUrl: string;
  insideaUrl: string;
  avveraUrl?: string;
  insuranceDriveUrl: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface UserProfileDoc {
  uid: string;
  email: string;
  displayName: string;
  role: SuiteRole;
  sede: string;
  dealershipId: 'gruppo-palmucci';
  allowedApps: SuiteAppId[];
  canManageExcel: boolean;
  active: boolean;
  inviteId: string;
  telefono?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StaffDirectoryEntryDoc {
  uid: string;
  displayName: string;
  role: SuiteRole;
  sede: string;
  inviteId: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RoleInviteDoc {
  id: string;
  email: string;
  displayName: string;
  role: SuiteRole;
  sede: string;
  allowedApps: SuiteAppId[];
  canManageExcel: boolean;
  telefono?: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ParsedSheetData {
  sheetName: string;
  headers: string[];
  rows: TableRowMap[];
  detectedFormula: FormulaCode | '';
}

export type DepartmentMode = 'new' | 'used';

export type UsedAgeTier = 'EVOLUTION' | 'SMART' | 'VINTAGE';

export type UsedMacroFormula = 'STANDARD' | 'PROMO';

export interface InsurancePackage {
  id: string;
  name: string;
  provider: 'Stellantis F.S.' | 'Deutsche Bank · Avvera · Insidea';
  tier: 'platinum' | 'gold' | 'silver' | 'bronze';
  swatchBg: string;
  voucherReward?: number;
  coverages: string[];
}

export interface UsedInsurancePackage {
  id: string;
  name: string;
  tier: 'platinum' | 'gold' | 'silver' | 'bronze' | 'basic';
  swatchBg: string;
  voucherReward?: number;
  stellantisCoverage: string;
  insideaCoverage: string;
  note?: string;
}

// ============================================================================
// Certificazione Valore VGF Types
// ============================================================================

export type VgfType =
  | 'FREE_VALUE'
  | 'RATEALE_FIDELIZZANTE'
  | 'FIAT_PIU_PROMO'
  | 'LANCIA_PIU_PROMO'
  | 'JEEP_EXCELLENCE_PROMO'
  | 'LIBERAMENTE_ALFA_PROMO'
  | 'LEAP_VALUE_PROMO'
  | 'SAFE_AND_FREE';

export type VgfSaleType = 'NUOVO' | 'USATO' | 'KM0';

export type VgfFuelType =
  | 'Benzina'
  | 'Diesel'
  | 'Mild Hybrid'
  | 'Full Hybrid'
  | 'Plug-in Hybrid'
  | 'Elettrica'
  | 'GPL/Metano';

export type VgfGearboxType = 'Manuale' | 'Automatico';

export type VgfDurationMonths = 24 | 36 | 48 | 60;

export type VgfStatus =
  | 'IN_ATTESA'
  | 'PARZIALE'
  | 'CERTIFICATO'
  | 'RETTIFICA_RICHIESTA'
  | 'RESPINTO';

export type ApprovalDecision = 'IN_ATTESA' | 'APPROVATO' | 'RETTIFICATO' | 'RESPINTO';

export type SignatureMode = 'NONE' | 'FLAG_VALIDAZIONE' | 'FIRMA_DIGITALE';

export interface ApprovalSignatureDoc {
  stato: ApprovalDecision;
  validazioneFlag: boolean;
  modalitaFirma: SignatureMode;
  firmaSvgPath: string;
  codiceFirma: string;
  responsabileUid: string;
  responsabileNome: string;
  vgfCertificato: number;
  note: string;
  dataFirma: unknown | null;
}

export interface VgfRequestDoc {
  id: string;
  protocollo: string;
  venditoreUid: string;
  venditoreNome: string;
  sede: string;
  reviewerUids: string[];
  clienteNome: string;
  clienteNomeProp?: string;
  clienteCognome?: string;
  tipoVgf: VgfType;
  riferimentoPratica?: string;
  tipoVendita: VgfSaleType;
  marca: string;
  modello: string;
  allestimento: string;
  alimentazione: VgfFuelType;
  cambio: VgfGearboxType;
  targaOTelaio: string;
  kmAttuali: number;
  prezzoListino?: number;
  prezzoVendita: number;
  durataMesi: VgfDurationMonths;
  kmAnnui: number;
  kmTotali?: number;
  anticipo?: number;
  rataMensile?: number;
  codiceCampagna?: string;
  vgfProposto: number;
  vgfPercentualeListino?: number;
  valoreRiferimentoEurotax?: number;
  noteVenditore: string;
  stato: VgfStatus;
  isUfficiale: boolean;
  approvazioneNuovo: ApprovalSignatureDoc;
  approvazioneUsato: ApprovalSignatureDoc;
  vgfFinaleCertificato: number;
  dataCertificazioneFinale: unknown | null;
  congelato?: boolean;
  motivoBlocco?: string;
  congelatoDaUid?: string;
  congelatoDaNome?: string;
  congelatoIl?: unknown | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type VgfAuditAction =
  | 'RICHIESTA_CREATA'
  | 'RICHIESTA_AGGIORNATA'
  | 'FIRMA_RESP_NUOVO'
  | 'FIRMA_RESP_USATO'
  | 'RETTIFICA_PROPOSTA'
  | 'CERTIFICATO_EMESSO'
  | 'PRATICA_RESPINTA'
  | 'CERTIFICATO_CONGELATO'
  | 'CERTIFICATO_SCONGELATO';

export interface VgfAuditLogDoc {
  id: string;
  requestId: string;
  actorUid: string;
  actorNome: string;
  actorRole: SuiteRole;
  azione: VgfAuditAction;
  vgfValore: number;
  dettagli: string;
  visibleToUids: string[];
  createdAt?: unknown;
}

export interface ApproverWhatsAppContactDoc {
  side: 'nuovo' | 'usato';
  responsabileUid: string;
  responsabileNome: string;
  telefono: string;
  updatedByUid: string;
  updatedAt?: unknown;
}

// ============================================================================
// Patto di Riacquisto (Free-Value) Types
// ============================================================================

export type BuybackCustomerKind = 'PRIVATO' | 'AZIENDA';

export interface BuybackClausesSettingsDoc {
  costoEccedenzaKm: number; // €/km IVA inclusa (default 0.20)
  tolleranzaKm: number; // km di franchigia tollerata (default 0)
  sogliaDecadenzaKmPercent: number; // % eccedenza massima (default 10)
  giorniPreavviso: number; // giorni preavviso scritto (default 60)
  speseVolturaACarico: 'CLIENTE' | 'CONCESSIONARIA';
  franchigiaDanni: number; // € franchigia massima normale usura / danni (default 250)
  penaleMancataManutenzione: number; // € penale forfettaria per tagliando mancante (default 500)
  battistradaMinMm: number; // mm minimi pneumatici (default 3)
  manutenzioneReteUfficiale: boolean; // default true
  foroCompetente: string; // default 'Prato'
  clausoleAggiuntive: string;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface BuybackPactData {
  // Documento & Concessionaria
  numeroPatto: string;
  dataStipula: string; // YYYY-MM-DD
  concessionariaRagioneSociale: string;
  concessionariaSede: string;
  concessionariaIndirizzo: string;
  concessionariaPiva: string;
  consulenteNome: string;
  protocolloVgf: string;

  // Cliente
  clienteTipo: BuybackCustomerKind;
  clienteNome: string;
  clienteCodiceFiscale: string;
  clienteLuogoDataNascita: string;
  clienteIndirizzo: string;
  clienteDocumento: string;
  clienteTelefono: string;
  clienteEmail: string;

  // Veicolo & Piano Free-Value
  tipoVendita: VgfSaleType;
  marca: string;
  modello: string;
  allestimento: string;
  alimentazione: string;
  cambio: string;
  targa: string;
  telaio: string;
  kmConsegna: number;
  durataMesi: VgfDurationMonths;
  prezzoVendita: number;
  valoreRiacquistoGarantito: number;
  kmAnnui: number;
  kmTotali: number;

  // Clausole Economiche & Legali (Admin-only editable)
  costoEccedenzaKm: number;
  tolleranzaKm: number;
  sogliaDecadenzaKmPercent: number;
  speseVolturaACarico: 'CLIENTE' | 'CONCESSIONARIA';
  franchigiaDanni: number;
  battistradaMinMm: number;
  giorniPreavviso: number;
  manutenzioneReteUfficiale: boolean;
  penaleMancataManutenzione: number;
  foroCompetente: string;
  clausoleAggiuntive: string;
}


