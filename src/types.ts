export type FormulaCode = 'L' | 'V' | 'D' | 'E';

export type SuiteRole =
  | 'admin'
  | 'titolare'
  | 'direttore_amministrativo'
  | 'direttore_amministrativo_nuova4m'
  | 'referente_bdc'
  | 'addetto_ritiro_permute'
  | 'resp_vendite_palmucci'
  | 'resp_veicoli_commerciali_palmucci'
  | 'resp_vendite_nuova4m'
  | 'resp_nuovo'
  | 'resp_usato'
  | 'resp_nuovo_nuova4m'
  | 'resp_usato_nuova4m'
  | 'venditore_palmucci'
  | 'venditore_nuova4m'
  | 'venditore_nuovo'
  | 'venditore_usato'
  | 'venditore'
  | 'back_office'
  | 'back_office_palmucci'
  | 'back_office_nuova4m';

export type ClientEntityType = 'PRIVATO' | 'DITTA_INDIVIDUALE' | 'AZIENDA';

export type SuiteAppId =
  | 'assistente_nuovo'
  | 'assistente_usato'
  | 'certificazione_vgf'
  | 'certificazione_permuta';

export type SuiteModuleView =
  | 'hub'
  | 'assistente'
  | 'gestione_finanziamenti'
  | 'fi_performance'
  | 'vgf'
  | 'permuta'
  | 'riepilogo_sconti'
  | 'bo_messages'
  | 'bo_sales'
  | 'dip_assicurativi'
  | 'privacy_finanziarie'
  | 'manuale'
  | 'users';

export type DealershipCompanyId = 'palmucci' | 'nuova-4m';

export interface RowCounts {
  L: number;
  V: number;
  D: number;
  E: number;
}

export interface BrandPeriodSummary {
  id: string;
  periodLabel: string;
  rowCounts: RowCounts;
  sourceFileName: string;
  updatedAtIso: string;
}

export interface BrandDoc {
  id: string;
  name: string;
  accentColor: string;
  periodLabel: string;
  activePeriodId?: string;
  savedPeriods?: BrandPeriodSummary[];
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
  listinoRevision?: string;
  listinoPublishedLabel?: string;
  listinoPublishedAtIso?: string;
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
  provider: 'Stellantis F.S.' | 'Avvera' | 'Deutsche Bank · Insidea';
  tier: 'platinum' | 'gold' | 'silver' | 'bronze' | 'basic';
  swatchBg: string;
  voucherReward?: number;
  coverages: string[];
  note?: string;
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
  azienda?: TradeInCompany;
  venditoreUid: string;
  venditoreNome: string;
  sede: string;
  reviewerUids: string[];
  tipoCliente?: ClientEntityType;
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
  azienda?: TradeInCompany;
  actorUid: string;
  actorNome: string;
  actorRole: SuiteRole;
  azione: VgfAuditAction;
  vgfValore: number;
  dettagli: string;
  visibleToUids: string[];
  createdAt?: unknown;
}

export type ApproverWhatsAppSide =
  | 'nuovo'
  | 'usato'
  | 'palmucci_commerciali'
  | 'nuova4m_muffi'
  | 'nuova4m_parenti';

export interface ApproverWhatsAppContactDoc {
  side: ApproverWhatsAppSide;
  responsabileUid: string;
  responsabileNome: string;
  telefono: string;
  updatedByUid: string;
  updatedAt?: unknown;
}

// ============================================================================
// Patto di Riacquisto (Free-Value) Types
// ============================================================================

export type BuybackCustomerKind = 'PRIVATO' | 'DITTA_INDIVIDUALE' | 'AZIENDA';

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

// ============================================================================
// Istruttoria Finanziamento Types (Format Documenti Vendita)
// ============================================================================

export type IstruttoriaClientType = 'Privato' | 'Ditta Individuale' | 'Società';

export type IstruttoriaCompanyType =
  | 'S.r.l.'
  | 'S.r.l.s.'
  | 'S.p.A.'
  | 'S.a.s.'
  | 'S.n.c.'
  | 'S.a.p.a.'
  | 'Società Cooperativa'
  | 'Società Semplice (S.s.)'
  | 'Consorzio / Associazione'
  | 'Altro';

export type IstruttoriaSignatoryRole =
  | 'Amministratore Unico'
  | 'Legale Rappresentante'
  | 'Presidente CdA'
  | 'Amministratore Delegato'
  | 'Socio Amministratore'
  | 'Procuratore Speciale';

export type IstruttoriaDocumentType =
  | 'PATENTE DI GUIDA'
  | "CARTA D'IDENTITA'"
  | "CARTA D'IDENTITA' ELETTRONICA"
  | 'PASSAPORTO'
  | 'ALTRO';

export type IstruttoriaDocumentIssuer =
  | 'MOTORIZZAZIONE'
  | 'COMUNE'
  | "MINISTERO DELL'INTERNO"
  | 'PREFETTURA'
  | 'QUESTURA'
  | 'MIT - UCO'
  | 'ALTRO';

export type IstruttoriaCitizenship = 'Italiana' | 'Altro';

export type IstruttoriaMaritalStatus =
  | 'Coniugato/a'
  | 'Celibe/Nubile'
  | 'Separato/a'
  | 'Convivente'
  | 'Divorziato/a'
  | 'Vedovo/a';

export type IstruttoriaHousingType = 'Proprietà' | 'Affitto' | 'Parenti' | 'Altro';

export type IstruttoriaActivityType =
  | 'Dipendente Privato'
  | 'Dipendente Pubblico'
  | 'Casalinga'
  | 'Militare'
  | 'Autonomo'
  | 'Pensionato'
  | 'Artigiano'
  | 'Studente'
  | 'Libero Profess.'
  | 'Altro';

export type IstruttoriaGuarantorRelation =
  | 'Figlio/a'
  | 'Genitore'
  | 'Coniuge'
  | 'Convivente'
  | 'Altro';

export type IstruttoriaVehicleBrand =
  | 'FIAT'
  | 'LANCIA'
  | 'JEEP'
  | 'ALFA'
  | 'ABARTH'
  | 'LCV'
  | 'PEUGEOT'
  | 'CITROEN'
  | 'OPEL'
  | 'DS'
  | 'LEAPMOTOR'
  | 'FAW'
  | 'VOLVO'
  | 'MAZDA'
  | 'DR'
  | 'EVO'
  | 'ALTRO';

export type IstruttoriaVehicleType = 'NUOVO' | 'KM ZERO' | 'USATO';

export type IstruttoriaPaymentMethod = 'Sepa Rid Banca' | 'Bollettini Postali';

export interface IstruttoriaPersonData {
  cognomeNome: string;
  residenzaVia: string;
  residenzaLocalita: string;
  residenzaProv: string;
  residenzaCap: string;
  domicilioUgualeResidenza: boolean;
  domicilioVia: string;
  domicilioLocalita: string;
  domicilioProv: string;
  domicilioCap: string;
  natoA: string;
  natoProv: string;
  natoIl: string; // YYYY-MM-DD
  codiceFiscale: string;
  partitaIva: string;
  telefonoResidenza: string;
  cellulare: string;
  email?: string;
  tipoDocumento: IstruttoriaDocumentType;
  numeroDocumento: string;
  documentoRilasciatoIl: string; // YYYY-MM-DD
  documentoEnteRilascio: IstruttoriaDocumentIssuer;
  documentoEnteAltro: string;
  documentoScadenza: string; // YYYY-MM-DD
  cittadinanza: IstruttoriaCitizenship;
  cittadinanzaAltro: string;
  statoCivile: IstruttoriaMaritalStatus;
  abitazione: IstruttoriaHousingType;
  abitazioneDal: string;
  attivita: IstruttoriaActivityType;
  datoreLavoro: string;
  datoreIndirizzo: string;
  datoreTelefono: string;
  dataInizioRapporto: string; // YYYY-MM-DD
  redditoAnnuo: string;
}

export interface IstruttoriaCompanyData {
  ragioneSociale: string;
  tipoSocieta: IstruttoriaCompanyType;
  tipoSocietaAltro: string;
  partitaIva: string;
  codiceFiscale: string;
  dataCostituzione: string; // YYYY-MM-DD
  provinciaCciaa: string;
  numeroRea: string;
  codiceAteco: string;
  telefonoAziendale: string;
  email?: string;
}

export interface IstruttoriaSignatoryData {
  qualifica: IstruttoriaSignatoryRole;
  cognomeNome: string;
  codiceFiscale: string;
  natoA: string;
  natoProv: string;
  natoIl: string; // YYYY-MM-DD
  residenzaVia: string;
  residenzaLocalita: string;
  residenzaProv: string;
  residenzaCap: string;
  cellulare: string;
  email?: string;
  cittadinanza: IstruttoriaCitizenship;
  cittadinanzaAltro: string;
  tipoDocumento: IstruttoriaDocumentType;
  numeroDocumento: string;
  documentoRilasciatoIl: string; // YYYY-MM-DD
  documentoEnteRilascio: IstruttoriaDocumentIssuer;
  documentoEnteAltro: string;
  documentoScadenza: string; // YYYY-MM-DD
}

export interface FinancingIstruttoriaData {
  concessionaria: 'Dott. M. Palmucci S.p.A.' | 'Nuova 4M S.r.l.' | 'Palmucci S.r.l.';
  tipologiaCliente: IstruttoriaClientType;
  dataPratica: string; // YYYY-MM-DD
  venditore: string;

  richiedente: IstruttoriaPersonData;
  societa: IstruttoriaCompanyData;
  firmatario: IstruttoriaSignatoryData;

  hasGarante: boolean;
  gradoParentelaGarante: IstruttoriaGuarantorRelation | '';
  garante: IstruttoriaPersonData;

  veicoloMarca: IstruttoriaVehicleBrand;
  veicoloMarcaAltro: string;
  veicoloTipo: IstruttoriaVehicleType;
  veicoloModelloVersione: string;
  veicoloCodiceMvs: string;
  veicoloTelaio?: string;
  veicoloTarga: string;
  veicoloDataImm: string; // YYYY-MM-DD

  modalitaPagamento: IstruttoriaPaymentMethod;
  banca: string;
  intestatarioConto: string;
  iban: string;

  societaFinanziaria: string;
  societaFinanziariaAltro: string;
  prezzoVendita: number;
  importoDaFinanziare: number;
  speseIstruttoria: number;
  numeroRate: string;
  importoRata: number;
  tanPercent: number;
  codiceTariffa: string;
}

// ============================================================================
// Riepilogo Sconti Types (Format Documenti Vendita)
// ============================================================================

export type RiepilogoScontiCompany =
  | 'Dott. M. Palmucci S.p.A.'
  | 'Nuova 4M S.r.l.'
  | 'Palmucci S.r.l.';

export type RiepilogoVetturaType = '' | 'NUOVA' | 'KMZERO' | 'USATO';

export type RiepilogoPagamentoType = '' | 'CONTANTI' | 'FINANZIATO';

export type RiepilogoFonteQuotazione =
  | ''
  | 'Responsabile Usato'
  | 'EUROTAX'
  | 'QUATTRORUOTE';

export type RiepilogoInsideaPackage = string;

export type RiepilogoFinanziamentoType =
  | ''
  | 'LINEARE'
  | 'DOPPIO_PERIODO'
  | 'FIDELIZZANTE'
  | 'LEASING'
  | 'NOLEGGIO';

export type RiepilogoGruppoServiziType = string;

export interface RiepilogoServiceGroupConfig {
  id: string;
  label: string;
  services: string[];
}

export interface RiepilogoCashPackageConfig {
  id: string;
  label: string;
}

export interface RiepilogoScontiCatalogDoc {
  finanziariePalmucciSpa: string[];
  finanziarieNuova4m: string[];
  finanziariePalmucciSrl: string[];
  serviceGroups: RiepilogoServiceGroupConfig[];
  cashPackages: RiepilogoCashPackageConfig[];
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface PalmucciSpaModelDiscountItem {
  id: string;
  marca: string;
  modello: string;
  codiceSconto: string;
  scontoPerc: number;
}

export interface PalmucciSpaModelsCatalogDoc {
  models: PalmucciSpaModelDiscountItem[];
  updatedBy?: string;
  updatedByName?: string;
  updatedAt?: unknown;
}

export interface RiepilogoScontoExtraItem {
  id: string;
  descrizione: string;
  importo: number;
}

export interface RiepilogoIncentivoItem {
  id: string;
  descrizione: string;
  codice: string;
  importo: number;
}

export interface RiepilogoInsideaItem {
  id: string;
  pacchetto: RiepilogoInsideaPackage;
  durataMesi: string;
  importo: number;
}

export interface RiepilogoServizioFinItem {
  id: string;
  servizio: string;
}

export interface RiepilogoUsatoServiceRow {
  attivo: boolean;
  tipo: string;
  modalita: 'CONTANTI' | 'RATEALE';
  durataMesi: string;
  costo: number;
  vendita: number;
}

export interface RiepilogoUsatoPolicyItem {
  id: string;
  pacchetto: string;
  durataMesi: string;
  costo: number;
  vendita: number;
}

export interface RiepilogoUsatoExtraCostItem {
  id: string;
  descrizione: string;
  importo: number;
}

export interface RiepilogoScontiUsatoDetails {
  targa: string;
  dataImmatricolazione: string; // YYYY-MM-DD
  tipoUsato: string; // e.g. STOCK LOCATOR, PERMUTA, ACQUISTO DIRETTO...
  kmAttuali: number;

  // Sezione 1 — Riepilogo Costi e Marginalità di Vendita
  prezzoPattuito: number;
  prezzoPattuitoDesc: string;
  usatoResoPermuta: number;
  usatoResoPermutaDesc: string;

  volture: number;
  voltureDesc: string;
  ripristinoCarrozzeria: number;
  ripristinoCarrozzeriaDesc: string;
  ripristinoOfficina: number;
  ripristinoOfficinaDesc: string;
  revisione: number;
  revisioneDesc: string;
  kitPreconsegna: number;
  kitPreconsegnaDesc: string;
  speseTrasporto: number;
  speseTrasportoDesc: string;
  altreSpeseVarie: number;
  altreSpeseVarieDesc: string;
  altreSpeseList?: RiepilogoUsatoExtraCostItem[];
  minivoltureRottamazione: number;
  minivoltureRottamazioneDesc: string;
  costoAcquistoVettura: number;
  costoAcquistoVetturaDesc: string;

  // Sezione 2 — Servizi Aggiuntivi
  estensioneGaranzia: RiepilogoUsatoServiceRow;
  pacchettiInsidea: RiepilogoUsatoServiceRow;
  polizzaInsidea: RiepilogoUsatoServiceRow;
  polizzePacchetti?: RiepilogoUsatoPolicyItem[];

  // Sezione 3 — Extra flag Finanziamento
  valoreVgfCheck: boolean;
  certificazioneTiVale: boolean;

  // Sezione 4 — Sconto Push Figurativo (non altera il margine netto)
  scontoPushFigurativo: number;
}

export type RiepilogoKmZeroExtraCostType =
  | 'SPESE_VOLTURE_KM_ZERO'
  | 'SPESE_VOLTURE_PERMUTA'
  | 'KIT_PRECONSEGNA'
  | 'ACCESSORI_AFTER_MARKET'
  | 'ALTRE_SPESE_VARIE';

export interface RiepilogoKmZeroExtraCostItem {
  id: string;
  tipo: RiepilogoKmZeroExtraCostType;
  descrizione: string;
  importo: number;
}

export type RiepilogoKmZeroStrisciataType =
  | 'VOLTURE_KM_ZERO'
  | 'VOLTURINO_PERMUTA'
  | 'SPESE_ROTTAMAZIONE'
  | 'KIT_PRECONSEGNA'
  | 'OPTIONAL'
  | 'POLIZZE_ASSICURATIVE'
  | 'SERVIZI_OFFICINA'
  | 'ESTENSIONE_GARANZIA'
  | 'ACCESSORI_AFTER_MARKET'
  | 'ALTRE_SPESE_VARIE'
  | 'SCONTI_PUSH'
  | 'SCONTI_EXTRA'
  | 'VALORE_USATO_PERMUTA'
  | 'ALTRI_IMPORTI_NEGATIVI';

export interface RiepilogoKmZeroStrisciataItem {
  id: string;
  tipo: RiepilogoKmZeroStrisciataType;
  descrizione: string;
  importo: number;
}

export interface RiepilogoScontiData {
  societa: RiepilogoScontiCompany;
  tipoVettura: RiepilogoVetturaType;
  tipoPagamento: RiepilogoPagamentoType;

  // 01. Identificazione Cliente e Veicolo
  tipoCliente?: ClientEntityType;
  clienteCognome: string;
  clienteNome: string;
  marca: string;
  dataContratto: string; // YYYY-MM-DD
  modello: string;
  allestimento: string;
  telaio: string;
  venditore: string;
  prezzoLinkFiat: number;

  // 02. Configurazione KM Zero
  listinoKmZero: number;
  scontoKmZero: number;
  kmZeroAltriCosti?: RiepilogoKmZeroExtraCostItem[];
  kmZeroStrisciata?: RiepilogoKmZeroStrisciataItem[];
  kmZeroStrisciataPrezzoPattuito?: number;

  // 03. Permuta / Valutazione Usato
  rottamazione: boolean;
  fonteQuotazione: RiepilogoFonteQuotazione;
  usatoVgf: boolean;
  permutaLordo: number;
  detrIva40: boolean;
  permutaNetto: number;

  // 04. Sconti Concessionaria
  percScontoStandard: number;
  codiceScontoConcessionaria?: string;
  scontiExtra: RiepilogoScontoExtraItem[];

  // 05. Incentivi Casa Madre
  incentivi: RiepilogoIncentivoItem[];

  // 06. Servizi Opzionali per Contanti
  moparDescrizione: string;
  moparDurataMesi: string;
  moparImporto: number;
  officinaDescrizione: string;
  officinaDurataMesi: string;
  officinaImporto: number;
  polizzeInsidea: RiepilogoInsideaItem[];
  flexyPrimoCanoneOmaggio: boolean;

  // 07. Sviluppo Finanziamenti e Noleggi
  tipoFinanziamento: RiepilogoFinanziamentoType;
  fidMarca: string;
  fidModello: string;
  fidMotore: string;
  fidDurata: string;
  fidKm: string;
  fidVgf: number;
  societaFinanziaria: string;
  gruppoServizi: RiepilogoGruppoServiziType;
  serviziCompresi: RiepilogoServizioFinItem[];
  finImporto: number;
  finRate: string;
  finImportoRata: number;
  finTasso: number;
  finMonteInteressi: number;
  finUtile: number;

  // 08. Chiusura & Quadratura
  totaleEffettivo: number;

  // 08b. Mediazione & Presentazione (costi aggiunti al totale)
  hasMediazione?: boolean;
  mediazioneNomeSalonista?: string;
  mediazioneCosto?: number;
  hasPresentazione?: boolean;
  presentazioneNome?: string;
  presentazioneCosto?: number;

  // 09. Dettagli specifici Riepilogo Sconti Usato (valorizzato quando tipoVettura === 'USATO')
  usatoDetails?: RiepilogoScontiUsatoDetails;
}

export type DiscountSummaryStatus =
  | 'IN_VERIFICA_BO'
  | 'RIAPERTO_VENDITORE'
  | 'IN_ATTESA'
  | 'CERTIFICATO'
  | 'MODIFICATO_BO'
  | 'RESPINTO';

export interface DiscountSummaryUsedCertification {
  certifiedAt: unknown;
  certifiedByUid: string;
  certifiedByName: string;
  certifiedByEmail: string;
  digitalSignatureCode: string;
  notes: string;
}

export interface DiscountSummaryReopenRequest {
  note: string;
  reopenedAt: unknown;
  reopenedByUid: string;
  reopenedByName: string;
}

export interface DiscountSummaryDoc {
  id: string;
  protocollo: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  status: DiscountSummaryStatus;
  company: TradeInCompany;
  societa: RiepilogoScontiCompany;
  sellerUid: string;
  sellerName: string;
  tipoCliente?: ClientEntityType;
  clienteCognome?: string;
  clienteNome?: string;
  marca: string;
  modello: string;
  tipoVettura: Exclude<RiepilogoVetturaType, ''>;
  tipoPagamento: Exclude<RiepilogoPagamentoType, ''>;
  dataContratto: string; // YYYY-MM-DD
  totaleTeorico: number;
  totaleEffettivo: number;
  delta: number;
  payload: RiepilogoScontiData;

  // Doppia certificazione quando presente Usato di valore (NON rottamazione) -> Referente Usato stefano.palmucci@palmucci.it (alternativa christian.mendola@palmucci.it)
  requiresUsedCertification?: boolean;
  usedCertification?: DiscountSummaryUsedCertification | null;

  // Riapertura richiesta dal Back Office per correzione da parte del Venditore
  reopenRequest?: DiscountSummaryReopenRequest | null;

  // Certificazione digitale Resp. Vendite Nuovo (solo Petroni / Meoni per Palmucci; Parenti per Nuova 4M)
  certificateCode: string | null;
  digitalSignatureCode: string | null;
  certifiedAt: unknown | null;
  certifiedByUid: string | null;
  certifiedByName: string | null;
  certifiedByEmail: string | null;
  certifierNotes: string;

  // Eventuale rifiuto da parte del certificatore (Resp. Nuovo o Ref. Usato)
  rejectionReason: string;
  rejectedAt: unknown | null;
  rejectedByUid: string | null;
  rejectedByName: string | null;

  // Revisioni Back Office (solo Back Office può modificare e reinviare)
  revisionCount: number;
  lastModifiedByBackOfficeUid: string | null;
  lastModifiedByBackOfficeName: string | null;
  lastModifiedByBackOfficeAt: unknown | null;
  backOfficeEditNotes: string;
  resubmittedAt: unknown | null;
  resubmittedByUid: string | null;
  resubmittedByName: string | null;

  // Abilitazione Stampa PDF da Back Office (obbligatoria per Nuova 4M S.r.l. dopo certificazione Parenti)
  printableApprovedByBackOffice?: boolean;
  printableApprovedAt?: unknown | null;
  printableApprovedByUid?: string | null;
  printableApprovedByName?: string | null;

  // Blocco / Congelamento Direzione (solo Titolare)
  isFrozen: boolean;
  frozenNote: string;
  frozenAt: unknown | null;
  frozenByUid: string | null;
  frozenByName: string | null;
}

export interface RiepilogoScontiWhatsAppConfigDoc {
  palmucciCertifierWhatsappNumber: string; // SOLO simone.petroni@palmucci.it (Nuovo / Km0)
  palmucciCommercialCertifierWhatsappNumber?: string; // Andrea Alongi (Veicoli Commerciali Fiat Prof. / Peugeot Prof.)
  nuova4mCertifierWhatsappNumber: string; // massimiliano.parenti@palmucci.it (Nuovo / Km0 & backup Usato)
  palmucciUsatoCertifierWhatsappNumber?: string; // stefano.palmucci@palmucci.it (Usato Palmucci S.p.A. / S.r.l.)
  palmucciUsatoBackupWhatsappNumber?: string; // christian.mendola@palmucci.it (Alternativa Responsabile Usato Palmucci)
  nuova4mUsatoCertifierWhatsappNumber?: string; // maurizio.muffi@nuova4m.it (Usato Nuova 4M)
  updatedAt?: unknown;
}

// ============================================================================
// Gestione e Certificazione Permuta Types
// ============================================================================

export type TradeInStatus = 'IN ATTESA' | 'CERTIFICATO';

export type TradeInCompany = 'PALMUCCI SPA' | 'NUOVA 4M SRL' | 'PALMUCCI SRL';

export type TradeInPurchaseType = 'Nuovo' | 'Km Zero' | 'Usato';

export type TradeInVatRegime = 'IVA del Margine' | 'IVA 22%' | 'IVA Detr. 40%';

export type TradeInResaleChannel = 'Commerciante' | 'Privato';

export type TradeInDamageType = 'Ammaccatura' | 'Graffio' | 'Danno';

export type TradeInPhotoSlotKey =
  | 'frontale'
  | 'retro'
  | 'lato_sx'
  | 'lato_dx'
  | 'interni'
  | 'targa'
  | 'cruscotto'
  | 'chilometri'
  | 'libretto'
  | 'libretto_retro'
  | 'libretto_3'
  | 'libretto_4';

export interface TradeInDamageMarker {
  id: string;
  x: number; // 0..100 percentage on top-down car SVG
  y: number; // 0..100 percentage on top-down car SVG
  zone: string;
  type: TradeInDamageType;
}

export interface TradeInDoc {
  id: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  status: TradeInStatus;
  company: TradeInCompany;
  sellerUid: string;
  sellerName: string;
  customerType?: ClientEntityType;
  customerName: string;
  purchaseType: TradeInPurchaseType;
  purchasedModel: string;
  tradeInBrandModel: string;
  licensePlate: string;
  tradeInColor?: string;
  registrationDate: string; // YYYY-MM-DD
  registrationYear: number;
  revisionExpiryDate?: string; // YYYY-MM-DD
  mileageKm: number;
  fuelAndGearbox: string;
  vatRegime: TradeInVatRegime;
  resaleChannel?: TradeInResaleChannel;
  expectedReturnDate?: string; // YYYY-MM-DD
  requiresTowTruck?: boolean;
  testedByWorkshopManager?: boolean;
  isFloodedVehicle?: boolean;
  isVgfReturn: boolean;
  isForScrapping: boolean;
  tireConditionPercent: number;
  hasSpareKey: boolean;
  tradeInOwner: string;
  damageMarkers: TradeInDamageMarker[];
  conditionNotes: string;
  proposedValue: number;
  customerSignature?: string | null;
  photoSlots: TradeInPhotoSlotKey[];
  photoCount: number;
  certifiedValue: number | null;
  managerNotes: string;
  certificateCode: string | null;
  certifiedAt: unknown | null;
  certifiedByUid?: string | null;
  certifiedByName?: string | null;
  isFrozen: boolean;
  frozenNote: string;
  frozenAt: unknown | null;
  frozenByName?: string | null;
  reopenedAt?: unknown | null;
  reopenedByUid?: string | null;
  reopenedByName?: string | null;
  reopenNote?: string;
  previousCertifiedValue?: number | null;
  previousCertificateCode?: string | null;
  revisionCount?: number;
}

export interface TradeInPhotoDoc {
  slot: TradeInPhotoSlotKey;
  gcsPath?: string;
  dataUrl: string;
  updatedAt?: unknown;
}

export interface TradeInWhatsAppConfigDoc {
  managerWhatsappNumber: string;
  palmucciBackupWhatsappNumber?: string;
  nuova4mPrimaryWhatsappNumber?: string;
  nuova4mBackupWhatsappNumber?: string;
  updatedAt?: unknown;
}

// ============================================================================
// Comunicazioni Back Office -> Venditori Types
// ============================================================================

export type BackOfficeMessageStatus = 'APERTO' | 'LETTO' | 'RISPOSTO' | 'RISOLTO';

export type BackOfficeMessageDepartment = 'NUOVO_KM0' | 'USATO' | 'GENERALE';

export type BackOfficeMessageCategory =
  | 'DOCUMENTAZIONE_MANCANTE'
  | 'CORREZIONE_CONTRATTO'
  | 'RIEPILOGO_SCONTI'
  | 'FINANZIAMENTO'
  | 'PERMUTA_VOLTURA'
  | 'GENERICO';

export type BackOfficeMessagePriority = 'NORMALE' | 'URGENTE';

export interface BackOfficeMessageDoc {
  id: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  status: BackOfficeMessageStatus;
  company: TradeInCompany;
  societa: RiepilogoScontiCompany;
  reparto: BackOfficeMessageDepartment;
  categoria: BackOfficeMessageCategory;
  priorita: BackOfficeMessagePriority;
  senderUid: string;
  senderName: string;
  senderRoleLabel: string;
  recipientUid: string;
  recipientName: string;
  clienteRiferimento: string;
  veicoloRiferimento: string;
  praticaRiferimento: string;
  oggetto: string;
  messaggio: string;
  readAt: unknown | null;
  sellerReply: string;
  sellerRepliedAt: unknown | null;
  resolvedAt: unknown | null;
  resolvedByUid: string | null;
  resolvedByName: string | null;
  backOfficeFollowUp: string;
  backOfficeFollowUpAt: unknown | null;
}

export interface BackOfficeMessageDraft {
  company: TradeInCompany;
  reparto: BackOfficeMessageDepartment;
  categoria: BackOfficeMessageCategory;
  priorita: BackOfficeMessagePriority;
  recipientUid: string;
  recipientName: string;
  clienteRiferimento?: string;
  veicoloRiferimento?: string;
  praticaRiferimento?: string;
  oggetto: string;
  messaggio: string;
}

// ============================================================================
// Gestione Finanziamenti (Pratiche Salvate + Documenti + Valutazione)
// ============================================================================

export type FinancingApplicationStatus =
  | 'BOZZA'
  | 'IN_VALUTAZIONE'
  | 'IN_LAVORAZIONE'
  | 'APPROVATA'
  | 'LIQUIDATA'
  | 'INTEGRAZIONE_RICHIESTA'
  | 'RESPINTA'
  | 'ANNULLATA';

export type FinancingStepCode =
  | 'PRATICA_CREATA'
  | 'INVIATA_VALUTAZIONE'
  | 'PRESA_IN_CARICO'
  | 'IN_ISTRUTTORIA_FINANZIARIA'
  | 'INTEGRAZIONE_DOCUMENTI'
  | 'APPROVATA_DELIBERATA'
  | 'CONTRATTO_INVIATO_FIRMA'
  | 'LIQUIDATA'
  | 'RESPINTA'
  | 'ANNULLATA'
  | 'CONTRATTO_AGGIORNATO'
  | 'RIAPERTA'
  | 'NOTA_AGGIORNAMENTO';

export type FinancingDocumentCategory =
  | 'DOCUMENTI_ANAGRAFICI'
  | 'DOCUMENTI_DI_REDDITO'
  | 'SECCI'
  | 'PRIVACY'
  | 'ALTRI_DOCUMENTI';

export interface FinancingDocumentCounts {
  DOCUMENTI_ANAGRAFICI: number;
  DOCUMENTI_DI_REDDITO: number;
  SECCI: number;
  PRIVACY: number;
  ALTRI_DOCUMENTI: number;
}

export interface FinancingApplicationDoc {
  id: string;
  protocollo: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  status: FinancingApplicationStatus;
  company: TradeInCompany;
  societa: FinancingIstruttoriaData['concessionaria'];
  sellerUid: string;
  sellerName: string;
  sellerEmail?: string;
  clienteLabel: string;
  clienteEmail?: string;
  tipologiaCliente: IstruttoriaClientType;
  veicoloLabel: string;
  societaFinanziaria: string;
  importoDaFinanziare: number;
  numeroRate: string;
  importoRata: number;
  numeroContrattoFinanziamento?: string;
  payload: FinancingIstruttoriaData;
  docCounts: FinancingDocumentCounts;
  totalDocsCount: number;
  assignedEvaluatorEmails: string[];
  submittedAt: unknown | null;
  evaluatedAt: unknown | null;
  evaluatedByUid: string | null;
  evaluatedByName: string | null;
  evaluatedByEmail: string | null;
  evaluatorNotes: string;
  lastStepCode?: FinancingStepCode | '';
  lastStepLabel?: string;
  lastStepAt?: unknown | null;
  lastStepComment?: string;
}

export interface FinancingTimelineEventDoc {
  id: string;
  applicationId: string;
  stepCode: FinancingStepCode;
  stepLabel: string;
  previousStatus: FinancingApplicationStatus | '';
  newStatus: FinancingApplicationStatus;
  comment: string;
  numeroContrattoFinanziamento?: string;
  actorUid: string;
  actorName: string;
  actorEmail: string;
  emailRecipient?: string;
  emailDeliveryMode?: 'AUTO_SERVER' | 'MAILTO_CLIENT' | 'NONE';
  createdAt?: unknown;
}

export type FinancingCommunicationStatus = 'NON_LETTA' | 'LETTA' | 'RISPOSTO';

export type FinancingCommunicationStepCode = FinancingStepCode | 'COMUNICAZIONE_MANUALE';

export interface FinancingCommunicationDoc {
  id: string;
  applicationId: string;
  protocollo: string;
  company: TradeInCompany;
  societa: string;
  clienteLabel: string;
  veicoloLabel: string;
  societaFinanziaria: string;
  numeroContrattoFinanziamento: string;
  stepCode: FinancingCommunicationStepCode;
  stepLabel: string;
  previousStatus: FinancingApplicationStatus | '';
  newStatus: FinancingApplicationStatus;
  comment: string;
  sellerUid: string;
  sellerName: string;
  sellerEmail: string;
  notifyBackOffice: boolean;
  backOfficeTargetCompany: '' | 'PALMUCCI' | 'NUOVA_4M';
  senderUid: string;
  senderName: string;
  senderEmail: string;
  status: FinancingCommunicationStatus;
  readBySellerAt: unknown | null;
  readByBackOfficeAt: unknown | null;
  readByBackOfficeName: string;
  sellerReply: string;
  sellerRepliedAt: unknown | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FinancingApplicationDocumentDoc {
  id: string;
  applicationId: string;
  category: FinancingDocumentCategory;
  fileName: string;
  mimeType: 'application/pdf' | 'image/jpeg' | 'image/png' | 'image/webp';
  sizeBytes: number;
  gcsPath?: string;
  dataUrl: string;
  uploadedByUid: string;
  uploadedByName: string;
  createdAt?: unknown;
}

// ============================================================================
// D.I.P. Assicurativi (Consultazione Polizze & Archivio PDF Concessionaria)
// ============================================================================

export type DipProviderId =
  | 'inside_2_0'
  | 'stellantis_fs'
  | 'avvera'
  | 'deutsche_bank'
  | 'santander'
  | 'findomestic'
  | 'ca_autobank';

export type DipPolicyCategory =
  | 'CVT'
  | 'CREDITO_PROTETTO'
  | 'KASKO_COLLISIONE'
  | 'SERVIZI_ACCESSORI'
  | 'SET_COMPLETO';

export type DipSourceType = 'PDF_UPLOAD' | 'EXTERNAL_URL';

export interface DipDocumentDoc {
  id: string;
  provider: DipProviderId;
  category: DipPolicyCategory;
  title: string;
  insurer: string;
  editionLabel: string;
  notes: string;
  sourceType: DipSourceType;
  externalUrl: string;
  fileName: string;
  mimeType: '' | 'application/pdf';
  sizeBytes: number;
  gcsPath?: string;
  dataUrl: string;
  uploadedByUid: string;
  uploadedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

// ============================================================================
// Privacy Finanziarie (Archivio PDF Aggiornati per Firma Cliente)
// ============================================================================

export type PrivacyFinanziariaProviderId =
  | 'stellantis_fs'
  | 'deutsche_bank'
  | 'avvera'
  | 'findomestic'
  | 'santander'
  | 'ca_autobank'
  | 'agos'
  | 'compass';

export type PrivacyClientScope = 'TUTTI' | 'PRIVATO' | 'AZIENDA';

export type PrivacyCompanyScope = 'TUTTE' | 'PALMUCCI_SPA' | 'NUOVA_4M_SRL';

export type PrivacySourceType = 'PDF_UPLOAD' | 'EXTERNAL_URL';

export interface PrivacyDocumentDoc {
  id: string;
  provider: PrivacyFinanziariaProviderId;
  clientScope: PrivacyClientScope;
  companyScope: PrivacyCompanyScope;
  title: string;
  editionLabel: string;
  notes: string;
  sourceType: PrivacySourceType;
  externalUrl: string;
  fileName: string;
  mimeType: '' | 'application/pdf';
  sizeBytes: number;
  gcsPath?: string;
  dataUrl: string;
  uploadedByUid: string;
  uploadedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

// ============================================================================
// Back Office — Registro Vendite, Campagne & Ripianamenti Casa Madre
// (Riservato esclusivamente a PALMUCCI SPA e NUOVA 4M SRL)
// ============================================================================

export type BackOfficeSaleCompany = 'PALMUCCI SPA' | 'NUOVA 4M SRL';

export type BackOfficeSaleSocieta = 'Dott. M. Palmucci S.p.A.' | 'Nuova 4M S.r.l.';

export type BackOfficeSaleChannel = 'NUOVO' | 'KM0' | 'USATO' | 'NOLEGGIO_LT';

export type BackOfficeUsedType = 'IMPERDIBILI' | 'STOCK_LOCATOR' | 'USATO_IN_PERMUTA';

export type BackOfficeUsedOwnerCompany = 'DOTT.M.PALMUCCI SPA' | 'PALMUCCI SRL';

export type BackOfficeNuova4mSaleType = 'VENDITA_DIRETTA' | 'DOTT_M_PALMUCCI_SPA';

export type BackOfficeVehicleAvailability =
  | 'STOCK'
  | 'DA_ORDINARE'
  | 'VETTURA_VIRTUALE'
  | 'VETTURA_ASSEGNATA';

export type BackOfficeTradeInDestination = 'VENDITA' | 'ROTTAMAZIONE';

export type BackOfficeSalePracticeStatus =
  | 'CONTRATTO'
  | 'IMMATRICOLATA'
  | 'CONSEGNATA'
  | 'FATTURATA'
  | 'ANNULLATA';

export type BackOfficeSalePaymentMethod =
  | 'CONTANTI'
  | 'FINANZIAMENTO'
  | 'LEASING'
  | 'NOLEGGIO';

export type BackOfficeCampaignType =
  | 'CAMPAGNA_CASA_MADRE'
  | 'RIPIANAMENTO'
  | 'BONUS_FINANZIARIA'
  | 'INCENTIVO_ROTTAMAZIONE'
  | 'EXTRA_CONCESSIONARIA';

export type BackOfficeCampaignStatus =
  | 'DA_RICHIEDERE'
  | 'INVIATA_CASA_MADRE'
  | 'APPROVATA'
  | 'INCASSATA'
  | 'PARZIALE'
  | 'RESPINTA';

export type BackOfficeRipianamentoSummaryStatus =
  | 'NESSUNA'
  | 'DA_GESTIRE'
  | 'IN_ATTESA_CASA_MADRE'
  | 'PARZIALE'
  | 'SALDATO'
  | 'CONTESTATO';

export type BackOfficeContractMovementType =
  | 'NORMALE'
  | 'STORNO_VARIAZIONE'
  | 'STORNO_ANNULLAMENTO'
  | 'VARIAZIONE'
  | 'AUTO_IMMATRICOLAZIONE_KM0'
  | 'AUTO_IMMATRICOLAZIONE_DEMO'
  | 'IMMATRICOLAZIONE_MANUALE'
  | 'LIQUIDAZIONE_MANUALE_FI';

export interface BackOfficeCampaignPaymentItem {
  id: string;
  dataIncasso: string; // YYYY-MM-DD o ''
  importo: number;
  documentoFiscale: string;
  note: string;
}

export type BackOfficeCampaignManagementMode = 'AUTOMATICA' | 'A_RICHIESTA';

export type BackOfficeCampaignCalcMode = 'IMPORTO_FISSO' | 'PERCENTUALE';

export interface BackOfficeSaleCampaignItem {
  id: string;
  codiceCampagna: string;
  descrizione: string;
  tipologia: BackOfficeCampaignType;
  modalitaGestione?: BackOfficeCampaignManagementMode;
  modalitaCalcolo?: BackOfficeCampaignCalcMode;
  percentualeSuFattura?: number;
  importoAtteso: number;
  importoIncassato: number;
  stato: BackOfficeCampaignStatus;
  dataInvio: string; // YYYY-MM-DD o ''
  dataIncasso: string; // YYYY-MM-DD o ''
  riferimentoNotaCredito: string;
  note: string;
  incassi?: BackOfficeCampaignPaymentItem[];
}

export type BackOfficeAccessoryServiceMode = 'VENDITA' | 'OMAGGIO';

export interface BackOfficeAccessoryServiceItem {
  id: string;
  code: string;
  nome: string;
  descrizione: string;
  modalita: BackOfficeAccessoryServiceMode;
  importo: number;
  marginePercentuale: number;
  margineImporto: number;
}

export interface BackOfficeCatalogAccessoryServiceItem {
  id: string;
  nome: string;
  descrizioneDefault: string;
  modalitaDefault: BackOfficeAccessoryServiceMode;
  consentiOmaggio: boolean;
  marginePercentualeDefault: number;
}

export interface BackOfficeCatalogModelItem {
  id: string;
  marca: string;
  codiceMvs?: string;
  modello: string;
  codiceModello: string;
  allestimento: string;
  codiceAllestimento: string;
}

export type BackOfficeFiTipoFinanziamento = '' | 'CAMPAGNA' | 'STANDARD';

export type BackOfficeFiStruttura =
  | ''
  | 'LINEARE'
  | 'DOPPIO_PERIODO'
  | 'FIDELIZZANTE'
  | 'LEASING'
  | 'NOLEGGIO';

export type BackOfficeFiRemunerazioneBase =
  | 'AUTO'
  | 'CAPITALE_FINANZIATO'
  | 'MONTE_INTERESSI';

export interface BackOfficeFiStellantisMultiplierItem {
  mesi: number;
  moltiplicatore: number;
}

export type BackOfficeFiServizioCode =
  | 'FURTO_INCENDIO'
  | 'VN'
  | 'COLLISIONE'
  | 'KASKO'
  | 'DRIVE_ASSIST'
  | 'CPI'
  | 'GAP'
  | 'FRANCHIGIA_RIMBORSATA'
  | 'MARCHIATURA'
  | 'PNEUMATICI'
  | 'GRANDINE'
  | 'RCA'
  | 'CUSTOM';

export interface BackOfficeFiServizioItem {
  id: string;
  code: BackOfficeFiServizioCode;
  nome: string;
  attivo: boolean;
  tipo?: string;
  importo: number;
  durataMesi: number;
  provvPerc: number;
  provvFissa?: number;
  isCustom?: boolean;
}

export interface BackOfficeFiAnagraficaDraft {
  fiFinanziaria: string;
  fiImportoDaLiquidare: number;
  fiTipoFinanziamento: BackOfficeFiTipoFinanziamento;
  fiStruttura: BackOfficeFiStruttura;
  fiProdotto: string;
  fiTariffa: string;
  fiTasso: number;
  fiRataUnica: number;
  fiRataPrimoPeriodo: number;
  fiValoreMaxirata: number;
  fiValoreVgf: number;
  fiRataSecondoPeriodo: number;
  fiCanonePrimoPeriodo: number;
  fiValoreRiscatto: number;
  fiDurataMesi: number;
  fiDurataPrimoPeriodo: number;
  fiDurataSecondoPeriodo: number;
  // Remunerazione Finanziamento
  fiCapitaleFinanziato: number;
  fiMonteInteressi: number;
  fiRistornoSpese: number;
  fiGettoniExtra: number;
  fiRemunerazionePercApplicata: number;
  fiBaseCalcoloApplicata: BackOfficeFiRemunerazioneBase;
  fiMoltiplicatoreDurataApplicato: number;
  fiProvvigioneFinanziamento: number;
  fiTotaleRemunerazione: number;
  // Remunerazione Servizi su Finanziamento
  fiAssicurazione: string;
  fiServiziDettaglio: BackOfficeFiServizioItem[];
  fiTotaleImportoServizi: number;
  fiTotaleRemunerazioneServizi: number;
  // Riepilogo & Sconto Push
  fiScontoPush: number;
  fiMargineNettoPratica: number;
}

export interface BackOfficeFiLiquidazioneDraft {
  fiNumeroContrattoFinanziamento: string;
  fiDataLiquidazione: string; // YYYY-MM-DD
  fiImportoLiquidato: number;
  fiLiquidazioneNote: string;
}

export interface BackOfficeFiManualLiquidazioneInput {
  company: BackOfficeSaleCompany;
  numeroContratto: string; // opzionale; se vuoto viene generato automaticamente
  dataContratto: string; // YYYY-MM-DD
  canaleVendita: BackOfficeSaleChannel;
  modalitaPagamento: Extract<BackOfficeSalePaymentMethod, 'FINANZIAMENTO' | 'LEASING' | 'NOLEGGIO'>;
  codiceCliente: string;
  clienteNome: string;
  comuneResidenza: string;
  provinciaResidenza: string;
  clienteTelefono: string;
  clienteEmail: string;
  venditoreNome: string;
  sede: string;
  marca: string;
  modello: string;
  allestimento: string;
  targa: string;
  telaio: string;
  dataImmatricolazione: string;
  fiDraft: BackOfficeFiAnagraficaDraft;
  liquidazioneDraft: BackOfficeFiLiquidazioneDraft;
}

export interface BackOfficeCatalogFiTariffaItem {
  id: string;
  tariffa: string;
  finanziaria?: string;
  tipoFinanziamento?: BackOfficeFiTipoFinanziamento;
  struttura?: BackOfficeFiStruttura;
  prodotto?: string;
  tasso?: number;
  remunerazionePerc?: number;
  baseCalcolo?: BackOfficeFiRemunerazioneBase;
  meseValidita?: string; // YYYY-MM o '' (sempre valida)
}

export type BackOfficeDailyReportWorkWeekMode = 'MON_SAT' | 'MON_FRI';

export interface BackOfficeDailyReportBrandManualEntry {
  brand: string;
  deltaPrevYear: number; // Delta progressivo mese in essere anno precedente (€)
  monthSalesPrevYear: number; // Totale vendite (Nuovo + KM0) mese anno precedente
  prevMonthClosingPrevYear: number; // Consuntivo fine mese precedente anno scorso
  prevMonthClosingCurrentYearManual?: number | null; // Override manuale opzionale consuntivo fine mese prec. anno in essere
}

export interface BackOfficeDailyReportMonthConfig {
  month: string; // YYYY-MM
  workWeekMode: BackOfficeDailyReportWorkWeekMode;
  overrideTotalWorkingDays: number | null;
  overrideCurrentWorkingDays: number | null;
  brandEntries: BackOfficeDailyReportBrandManualEntry[];
  updatedAtIso?: string;
}

export interface BackOfficeSalesCatalogDoc {
  id: string; // 'palmucci_spa' | 'nuova_4m_srl'
  company: BackOfficeSaleCompany;
  venditori: string[];
  salonisti: string[];
  modelli: BackOfficeCatalogModelItem[];
  serviziAccessoriCatalog: BackOfficeCatalogAccessoryServiceItem[];
  fiFinanziarie: string[];
  fiAssicurazioni: string[];
  fiTariffe: BackOfficeCatalogFiTariffaItem[];
  fiStellantisMultipliers: BackOfficeFiStellantisMultiplierItem[];
  dailyReportConfigs?: BackOfficeDailyReportMonthConfig[];
  updatedByUid: string;
  updatedByName: string;
  updatedAt?: unknown;
}

export interface BackOfficeSaleDoc {
  id: string;
  company: BackOfficeSaleCompany;
  societa: BackOfficeSaleSocieta;
  numeroContratto: string;
  dataContratto: string; // YYYY-MM-DD
  meseCompetenza: string; // YYYY-MM
  canaleVendita: BackOfficeSaleChannel;
  tipoUsato?: BackOfficeUsedType | '';
  usatoInCaricoA?: BackOfficeUsedOwnerCompany | '';
  tipoVendita?: BackOfficeNuova4mSaleType | '';
  statoPratica: BackOfficeSalePracticeStatus;
  // Gestione Storni, Variazioni & Annullamenti
  tipoMovimento?: BackOfficeContractMovementType;
  contrattoOrigineId?: string;
  contrattoOrigineNumero?: string;
  stornoSaleId?: string;
  stornoNumeroContratto?: string;
  nuovoContrattoNumero?: string;
  motivoStorno?: string;
  // Anagrafica Cliente
  tipoCliente?: ClientEntityType;
  codiceCliente?: string;
  clienteNome: string;
  clienteCodiceFiscale?: string;
  clientePartitaIva?: string;
  comuneResidenza?: string;
  provinciaResidenza?: string;
  clienteTelefono?: string;
  clienteEmail?: string;
  // Venditore & Mediazione
  venditoreNome: string;
  hasMediazione?: boolean;
  salonistaNome?: string;
  sede: string;
  // Veicolo
  marca: string;
  codiceMvs?: string;
  modello: string;
  codiceModello?: string;
  allestimento?: string;
  codiceAllestimento?: string;
  disponibilitaVeicolo?: BackOfficeVehicleAvailability | '';
  telaio: string;
  targa: string;
  dataImmatricolazione: string; // YYYY-MM-DD o ''
  numeroCcf?: string; // Codice / Numero CCF
  dataCcf?: string; // YYYY-MM-DD o ''
  dataConsegna: string; // YYYY-MM-DD o ''
  // Servizi Accessori
  serviziAccessori?: BackOfficeAccessoryServiceItem[];
  totaleServiziAccessori?: number;
  totaleMargineServiziAccessori?: number;
  // Pagamento & Economici
  modalitaPagamento: BackOfficeSalePaymentMethod;
  finanziaria: string;
  prezzoListino: number;
  prezzoVendita: number;
  fatturato?: number;
  delta?: number;
  scontoApplicato: number;
  // Permuta / Reso
  hasPermuta?: boolean;
  valorePermuta: number;
  hasRottamazione: boolean;
  permutaMarca?: string;
  permutaModello?: string;
  permutaTarga?: string;
  permutaDataImmatricolazione?: string; // YYYY-MM-DD o ''
  permutaDestinazione?: BackOfficeTradeInDestination | '';
  permutaIntestatarioDiverso?: boolean;
  permutaGradoParentela?: string;
  permutaIntestatarioNome?: string;
  // Sezione OCF & Fattura Acquisto
  dataOcf?: string; // YYYY-MM-DD o ''
  numeroOcf?: string;
  importoFatturaAcquisto?: number;
  // Sezione Riservata F&I Manager (Rateale / Leasing / Noleggio)
  fiFinanziaria?: string;
  fiImportoDaLiquidare?: number;
  fiTipoFinanziamento?: BackOfficeFiTipoFinanziamento;
  fiStruttura?: BackOfficeFiStruttura;
  fiProdotto?: string;
  fiTariffa?: string;
  fiTasso?: number;
  fiRataUnica?: number;
  fiRataPrimoPeriodo?: number;
  fiValoreMaxirata?: number;
  fiValoreVgf?: number;
  fiRataSecondoPeriodo?: number;
  fiCanonePrimoPeriodo?: number;
  fiValoreRiscatto?: number;
  fiDurataPrimoPeriodo?: number;
  fiDurataSecondoPeriodo?: number;
  // Remunerazione Finanziamento (F&I Manager)
  fiCapitaleFinanziato?: number;
  fiMonteInteressi?: number;
  fiRistornoSpese?: number;
  fiGettoniExtra?: number;
  fiRemunerazionePercApplicata?: number;
  fiBaseCalcoloApplicata?: BackOfficeFiRemunerazioneBase;
  fiMoltiplicatoreDurataApplicato?: number;
  fiProvvigioneFinanziamento?: number;
  fiTotaleRemunerazione?: number;
  // Remunerazione Servizi su Finanziamento (F&I Manager)
  fiAssicurazione?: string;
  fiServiziDettaglio?: BackOfficeFiServizioItem[];
  fiTotaleImportoServizi?: number;
  fiTotaleRemunerazioneServizi?: number;
  // Riepilogo & Sconto Push (F&I Manager)
  fiScontoPush?: number;
  fiMargineNettoPratica?: number;
  fiImportoFinanziato?: number;
  fiDurataMesi?: number;
  fiServizi?: string;
  fiRemunerativita?: number;
  fiNote?: string;
  fiUpdatedByUid?: string;
  fiUpdatedByName?: string;
  // Sezione Fatturato / Liquidazione F&I Manager
  fiNumeroContrattoFinanziamento?: string;
  fiDataLiquidazione?: string; // YYYY-MM-DD o ''
  fiImportoLiquidato?: number;
  fiProtocolloLiquidazione?: string; // es. 2026/SFS00001
  fiLiquidazioneRegistrata?: boolean;
  fiLiquidazioneByUid?: string;
  fiLiquidazioneByName?: string;
  fiLiquidazioneNote?: string;
  // Campagne & Ripianamenti Casa Madre
  campagne: BackOfficeSaleCampaignItem[];
  campagneCount: number;
  totaleCampagneAtteso: number;
  totaleCampagneIncassato: number;
  totaleRipianamentoResiduo: number;
  statoRipianamento: BackOfficeRipianamentoSummaryStatus;
  noteBackOffice: string;
  createdByUid: string;
  createdByName: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface BackOfficeSaleDraft {
  company: BackOfficeSaleCompany;
  numeroContratto: string;
  dataContratto: string;
  canaleVendita: BackOfficeSaleChannel;
  tipoUsato: BackOfficeUsedType | '';
  usatoInCaricoA: BackOfficeUsedOwnerCompany | '';
  tipoVendita?: BackOfficeNuova4mSaleType | '';
  statoPratica: BackOfficeSalePracticeStatus;
  // Anagrafica Cliente
  tipoCliente?: ClientEntityType;
  codiceCliente: string;
  clienteNome: string;
  clienteCodiceFiscale: string;
  clientePartitaIva: string;
  comuneResidenza: string;
  provinciaResidenza: string;
  clienteTelefono: string;
  clienteEmail: string;
  // Venditore & Mediazione
  venditoreNome: string;
  hasMediazione: boolean;
  salonistaNome: string;
  sede: string;
  // Veicolo
  marca: string;
  codiceMvs: string;
  modello: string;
  codiceModello: string;
  allestimento: string;
  codiceAllestimento: string;
  disponibilitaVeicolo: BackOfficeVehicleAvailability | '';
  telaio: string;
  targa: string;
  dataImmatricolazione: string;
  numeroCcf: string;
  dataCcf: string;
  dataConsegna: string;
  // Servizi Accessori
  serviziAccessori: BackOfficeAccessoryServiceItem[];
  // Pagamento & Economici
  modalitaPagamento: BackOfficeSalePaymentMethod;
  finanziaria: string;
  prezzoListino: number;
  prezzoVendita: number;
  fatturato: number;
  delta: number;
  scontoApplicato: number;
  // Permuta / Reso
  hasPermuta: boolean;
  valorePermuta: number;
  hasRottamazione: boolean;
  permutaMarca: string;
  permutaModello: string;
  permutaTarga: string;
  permutaDataImmatricolazione: string;
  permutaDestinazione: BackOfficeTradeInDestination | '';
  permutaIntestatarioDiverso: boolean;
  permutaGradoParentela: string;
  permutaIntestatarioNome: string;
  // Sezione OCF & Fattura Acquisto
  dataOcf: string;
  numeroOcf: string;
  importoFatturaAcquisto: number;
  // Sezione Riservata F&I Manager
  fiFinanziaria: string;
  fiImportoFinanziato: number;
  fiDurataMesi: number;
  fiServizi: string;
  fiRemunerativita: number;
  fiNote: string;
  fiUpdatedByUid: string;
  fiUpdatedByName: string;
  // Campagne & Ripianamenti
  campagne: BackOfficeSaleCampaignItem[];
  noteBackOffice: string;
}

// ============================================================================
// GESTIONE POLIZZE & FATTURATO INSIDEA (F&I MANAGER)
// ============================================================================

export type BackOfficeInsideaOriginType =
  | 'VENDUTO_RATEALE'
  | 'VENDUTO_CONTANTI'
  | 'RINNOVO_MANUALE'
  | 'PRATICA_VECCHIA';

export type BackOfficeInsideaPolicyType =
  | 'FLEXY'
  | 'SHIELD_PACK'
  | 'LUXURY'
  | 'ONE_SHOT'
  | 'FURTO_INCENDIO'
  | 'COLLISIONE'
  | 'KASKO'
  | 'DRIVE_ASSIST'
  | 'ALTRO_INSIDEA';

export type BackOfficeInsideaPolicyMode = 'VENDITA' | 'OMAGGIO';

export interface BackOfficeInsideaPolicyLine {
  id: string;
  tipoPolizza: BackOfficeInsideaPolicyType;
  nome: string;
  modalita: BackOfficeInsideaPolicyMode;
  numeroRinnovo: number;
  durataMesi: number;
  importoFatturato: number;
  provvigionePerc: number;
  provvigioneImporto: number;
}

export interface BackOfficeInsideaPracticeDoc {
  id: string;
  company: BackOfficeSaleCompany;
  societa: BackOfficeSaleSocieta;
  originType: BackOfficeInsideaOriginType;
  sourceSaleId: string;
  numeroContratto: string;
  modalitaPagamentoOrigine: BackOfficeSalePaymentMethod | '';
  protocollo: string;
  dataAttivazione: string;
  meseCompetenza: string;
  codiceCliente: string;
  clienteNome: string;
  venditoreNome: string;
  sede: string;
  marca: string;
  modello: string;
  targa: string;
  telaio: string;
  polizze: BackOfficeInsideaPolicyLine[];
  totaleFatturato: number;
  totaleProvvigioni: number;
  note: string;
  createdByUid: string;
  createdByName: string;
  updatedByUid: string;
  updatedByName: string;
  createdAt?: any;
  updatedAt?: any;
}

export interface BackOfficeInsideaPracticeDraft {
  company: BackOfficeSaleCompany;
  originType: BackOfficeInsideaOriginType;
  sourceSaleId: string;
  numeroContratto: string;
  modalitaPagamentoOrigine: BackOfficeSalePaymentMethod | '';
  dataAttivazione: string;
  codiceCliente: string;
  clienteNome: string;
  venditoreNome: string;
  sede: string;
  marca: string;
  modello: string;
  targa: string;
  telaio: string;
  polizze: BackOfficeInsideaPolicyLine[];
  note: string;
}

export type FiVendutoSegmentKey =
  | 'NUOVO'
  | 'KM0'
  | 'IMPERDIBILI'
  | 'STOCK_LOCATOR'
  | 'USATO'
  | 'NOLEGGIO_LT';

export interface BackOfficeFiHistoricalMonthEntry {
  month: string; // '01'..'12'
  nuovoPratiche: number;
  nuovoMargine: number;
  km0Pratiche: number;
  km0Margine: number;
  imperdibiliPratiche: number;
  imperdibiliMargine: number;
  stockLocatorPratiche: number;
  stockLocatorMargine: number;
  usatoPratiche: number;
  usatoMargine: number;
  noleggioLtPratiche: number;
  noleggioLtMargine: number;
}

export interface BackOfficeFiHistoricalVendutoDoc {
  id: string; // 'palmucci_spa_2025' | 'nuova_4m_srl_2025'
  company: BackOfficeSaleCompany;
  year: number;
  sourceMode: 'MANUAL' | 'EXCEL';
  sourceFileName: string;
  note: string;
  months: BackOfficeFiHistoricalMonthEntry[];
  updatedByUid: string;
  updatedByName: string;
  updatedAt?: unknown;
}

export type FiAccessKeyCode =
  | 'FPR'
  | 'IPP'
  | 'PVR'
  | 'INSIDEA_FLEXY'
  | 'SHIELD_PACK';

export interface BackOfficeFiObjectiveStep {
  step: 1 | 2 | 3;
  nrFinanziamenti: number; // Es. 5 finanziamenti (calcolatore opzionale)
  mediaFinanziamentoEuro: number; // Es. € 1.000 margine medio per pratica
  sogliaMargineEuro: number; // Es. € 5.000 (5 x € 1.000 oppure inserito a mano)
  provvigionePct: number; // % provvigione sul Margine Netto cumulativo del venditore
}

export interface BackOfficeFiAccessKeyConfig {
  code: FiAccessKeyCode;
  enabled: boolean;
  sogliaMinima: number;
}

export interface BackOfficeFiSellerMonthPlan {
  venditore: string;
  brandLabel: string; // Es. Brand / reparto seguito dal venditore
  steps: BackOfficeFiObjectiveStep[]; // 3 step personalizzati in Euro per il venditore
  accessKeys: BackOfficeFiAccessKeyConfig[]; // 5 chiavi di accesso personalizzate per il venditore
  guaranteedStep?: 0 | 1 | 2 | 3; // 0 = normale; 1|2|3 = esonero obiettivi con step garantito a prescindere dal margine
  exemptKeys?: boolean; // true = esonero dalle chiavi di accesso (provvigione sbloccata a prescindere)
  note: string;
}

export interface BackOfficeFiMonthPlan {
  month: string; // '01'..'12'
  defaultSteps: BackOfficeFiObjectiveStep[]; // Modello base opzionale del mese (3 step in €)
  defaultAccessKeys: BackOfficeFiAccessKeyConfig[]; // Modello base opzionale del mese (5 chiavi)
  sellerPlans: BackOfficeFiSellerMonthPlan[]; // Configurazione personalizzata per singolo venditore
  note: string;
}

export interface BackOfficeFiSellerTargetsDoc {
  id: string; // 'gruppo_2026'
  year: number;
  note: string;
  months: BackOfficeFiMonthPlan[]; // 12 mesi '01'..'12'
  updatedByUid: string;
  updatedByName: string;
  updatedAt?: unknown;
}

export interface BackOfficeFiSellerPrivateMonthPlan {
  month: string; // '01'..'12'
  monthNote: string;
  plan: BackOfficeFiSellerMonthPlan | null;
}

export interface BackOfficeFiSellerPrivateTargetsDoc {
  id: string; // 'seller_{uid}_{YYYY}'
  sellerUid: string;
  venditore: string;
  year: number;
  note: string;
  months: BackOfficeFiSellerPrivateMonthPlan[]; // 12 mesi '01'..'12'
  updatedByUid: string;
  updatedByName: string;
  updatedAt?: unknown;
}

export type BackOfficeMonthClosureSection =
  | 'contratti_venduto'
  | 'contratti_immatricolato'
  | 'fi_venduto'
  | 'fi_fatturato';

export interface BackOfficeMonthClosureDoc {
  id: string; // '{companySlug}__{section}__{YYYY-MM}'
  company: BackOfficeSaleCompany;
  section: BackOfficeMonthClosureSection;
  month: string; // 'YYYY-MM'
  closed: boolean;
  note: string;
  closedByUid: string;
  closedByName: string;
  closedAt?: unknown;
  reopenedByUid: string;
  reopenedByName: string;
  reopenedAt?: unknown;
  updatedByUid: string;
  updatedByName: string;
  updatedAt?: unknown;
}







