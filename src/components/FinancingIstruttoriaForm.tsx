import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Car,
  CheckCircle2,
  Copy,
  CreditCard,
  FileSignature,
  FileSpreadsheet,
  FolderUp,
  Loader2,
  Lock,
  Printer,
  RotateCcw,
  Save,
  Send,
  User,
  UserPlus,
} from 'lucide-react';
import {
  getFinancingEvaluatorLabelsForCompany,
  getScopedTradeInCompanies,
} from '../constants/packages';
import {
  FINANCING_STATUS_META,
  deleteFinancingApplicationDocument,
  isPrivacyDocumentMandatory,
  isStellantisFinanziaria,
  mapConcessionariaToCompany,
  saveFinancingApplicationDraft,
  submitFinancingApplicationForEvaluation,
  subscribeFinancingApplicationDocuments,
  uploadFinancingApplicationDocument,
} from '../services/financingApplicationService';
import type {
  FinancingApplicationDoc,
  FinancingApplicationDocumentDoc,
  FinancingDocumentCategory,
  FinancingDocumentCounts,
  FinancingIstruttoriaData,
  IstruttoriaActivityType,
  IstruttoriaCitizenship,
  IstruttoriaClientType,
  IstruttoriaCompanyData,
  IstruttoriaCompanyType,
  IstruttoriaDocumentIssuer,
  IstruttoriaDocumentType,
  IstruttoriaGuarantorRelation,
  IstruttoriaHousingType,
  IstruttoriaMaritalStatus,
  IstruttoriaPaymentMethod,
  IstruttoriaPersonData,
  IstruttoriaSignatoryData,
  IstruttoriaSignatoryRole,
  IstruttoriaVehicleBrand,
  IstruttoriaVehicleType,
  UserProfileDoc,
} from '../types';
import { formatEuro } from '../utils/currency';
import { downloadFinancingIstruttoriaPdf } from '../utils/istruttoriaPdfGenerator';
import { ClientTypeSelector } from './ClientTypeSelector';
import { FinancingDocumentUploadPanel } from './finanziamenti/FinancingDocumentUploadPanel';

interface FinancingIstruttoriaFormProps {
  userProfile: UserProfileDoc;
  onBack: () => void;
  backLabel?: string;
  existingApplication?: FinancingApplicationDoc | null;
  onApplicationSaved?: (app: FinancingApplicationDoc) => void;
  onApplicationSubmitted?: (app: FinancingApplicationDoc) => void;
  initialConcessionaria?: FinancingIstruttoriaData['concessionaria'];
  initialVehicleType?: IstruttoriaVehicleType;
}

const DEALERSHIP_OPTIONS: Array<FinancingIstruttoriaData['concessionaria']> = [
  'Dott. M. Palmucci S.p.A.',
  'Nuova 4M S.r.l.',
  'Palmucci S.r.l.',
];

const FINANZIARIA_OPTIONS_BY_COMPANY: Record<
  FinancingIstruttoriaData['concessionaria'],
  string[]
> = {
  'Dott. M. Palmucci S.p.A.': [
    'Stellantis Financial Services',
    'Deutsche Bank (db easy)',
    'Avvera (Gruppo Credem)',
    'Findomestic',
    'Agos',
    'Compass',
    'CA Auto Bank',
    'Santander Consumer Bank',
    'Altro',
  ],
  'Nuova 4M S.r.l.': [
    'CA Auto Bank',
    'Santander Consumer Bank',
    'Deutsche Bank (db easy)',
    'Avvera (Gruppo Credem)',
    'Findomestic',
    'Agos',
    'Compass',
    'Altro',
  ],
  'Palmucci S.r.l.': [
    'Stellantis Financial Services',
    'Deutsche Bank (db easy)',
    'Avvera (Gruppo Credem)',
    'Findomestic',
    'Agos',
    'Compass',
    'CA Auto Bank',
    'Santander Consumer Bank',
    'Altro',
  ],
};

const CLIENT_TYPE_OPTIONS: IstruttoriaClientType[] = [
  'Privato',
  'Ditta Individuale',
  'Società',
];

const COMPANY_TYPE_OPTIONS: IstruttoriaCompanyType[] = [
  'S.r.l.',
  'S.r.l.s.',
  'S.p.A.',
  'S.a.s.',
  'S.n.c.',
  'S.a.p.a.',
  'Società Cooperativa',
  'Società Semplice (S.s.)',
  'Consorzio / Associazione',
  'Altro',
];

const SIGNATORY_ROLE_OPTIONS: IstruttoriaSignatoryRole[] = [
  'Amministratore Unico',
  'Legale Rappresentante',
  'Presidente CdA',
  'Amministratore Delegato',
  'Socio Amministratore',
  'Procuratore Speciale',
];

const DOCUMENT_TYPE_OPTIONS: IstruttoriaDocumentType[] = [
  'PATENTE DI GUIDA',
  "CARTA D'IDENTITA'",
  "CARTA D'IDENTITA' ELETTRONICA",
  'PASSAPORTO',
  'ALTRO',
];

const DOCUMENT_ISSUER_OPTIONS: IstruttoriaDocumentIssuer[] = [
  'MOTORIZZAZIONE',
  'COMUNE',
  "MINISTERO DELL'INTERNO",
  'PREFETTURA',
  'QUESTURA',
  'MIT - UCO',
  'ALTRO',
];

const CITIZENSHIP_OPTIONS: IstruttoriaCitizenship[] = ['Italiana', 'Altro'];

const MARITAL_STATUS_OPTIONS: IstruttoriaMaritalStatus[] = [
  'Celibe/Nubile',
  'Coniugato/a',
  'Convivente',
  'Separato/a',
  'Divorziato/a',
  'Vedovo/a',
];

const HOUSING_OPTIONS: IstruttoriaHousingType[] = ['Proprietà', 'Affitto', 'Parenti', 'Altro'];

const ACTIVITY_OPTIONS: IstruttoriaActivityType[] = [
  'Dipendente Privato',
  'Dipendente Pubblico',
  'Autonomo',
  'Artigiano',
  'Libero Profess.',
  'Pensionato',
  'Militare',
  'Casalinga',
  'Studente',
  'Altro',
];

const NON_EMPLOYER_ACTIVITIES: IstruttoriaActivityType[] = [
  'Pensionato',
  'Casalinga',
  'Studente',
];

const NO_INCOME_REQUIRED_ACTIVITIES: IstruttoriaActivityType[] = ['Casalinga', 'Studente'];

const GUARANTOR_RELATION_OPTIONS: IstruttoriaGuarantorRelation[] = [
  'Genitore',
  'Coniuge',
  'Figlio/a',
  'Convivente',
  'Altro',
];

const PALMUCCI_ISTRUTTORIA_BRANDS: IstruttoriaVehicleBrand[] = [
  'FIAT',
  'LANCIA',
  'JEEP',
  'ALFA',
  'ABARTH',
  'LCV',
  'PEUGEOT',
  'CITROEN',
  'OPEL',
  'DS',
  'LEAPMOTOR',
  'FAW',
];

const NUOVA_4M_ISTRUTTORIA_BRANDS: IstruttoriaVehicleBrand[] = ['VOLVO', 'MAZDA', 'DR', 'EVO'];

const VEHICLE_BRAND_OPTIONS: IstruttoriaVehicleBrand[] = [
  ...PALMUCCI_ISTRUTTORIA_BRANDS,
  ...NUOVA_4M_ISTRUTTORIA_BRANDS,
  'ALTRO',
];

function getAllowedIstruttoriaBrands(
  concessionaria: FinancingIstruttoriaData['concessionaria'],
  veicoloTipo: IstruttoriaVehicleType
): IstruttoriaVehicleBrand[] {
  if (veicoloTipo === 'USATO') return VEHICLE_BRAND_OPTIONS;
  return concessionaria === 'Nuova 4M S.r.l.'
    ? NUOVA_4M_ISTRUTTORIA_BRANDS
    : PALMUCCI_ISTRUTTORIA_BRANDS;
}

const VEHICLE_TYPE_OPTIONS: IstruttoriaVehicleType[] = ['NUOVO', 'KM ZERO', 'USATO'];

const PAYMENT_METHOD_OPTIONS: IstruttoriaPaymentMethod[] = [
  'Sepa Rid Banca',
  'Bollettini Postali',
];

const RATE_PLAN_OPTIONS = [
  '24',
  '36',
  '48',
  '60',
  '72',
  '84',
  '96',
  '24+24',
  '36+36',
  '36+48',
  '48+48',
  'ALTRO',
];

const ITALIAN_PROVINCES = [
  'PO', 'FI', 'PT', 'LU', 'PI', 'LI', 'AR', 'SI', 'GR', 'MS',
  'AG', 'AL', 'AN', 'AO', 'AP', 'AQ', 'AT', 'AV', 'BA', 'BG',
  'BI', 'BL', 'BN', 'BO', 'BR', 'BS', 'BT', 'BZ', 'CA', 'CB',
  'CE', 'CH', 'CL', 'CN', 'CO', 'CR', 'CS', 'CT', 'CZ', 'EN',
  'FC', 'FE', 'FG', 'FM', 'FR', 'GE', 'GO', 'IM', 'IS', 'KR',
  'LC', 'LE', 'LO', 'LT', 'MB', 'MC', 'ME', 'MI', 'MN', 'MO',
  'MT', 'NA', 'NO', 'NU', 'OR', 'PA', 'PC', 'PD', 'PE', 'PG',
  'PN', 'PR', 'PU', 'PV', 'PZ', 'RA', 'RC', 'RE', 'RG', 'RI',
  'RM', 'RN', 'RO', 'SA', 'SO', 'SP', 'SR', 'SS', 'SU', 'SV',
  'TA', 'TE', 'TN', 'TO', 'TP', 'TR', 'TS', 'TV', 'UD', 'VA',
  'VB', 'VC', 'VE', 'VI', 'VR', 'VT', 'VV', 'EE',
];

function createEmptyPerson(): IstruttoriaPersonData {
  return {
    cognomeNome: '',
    residenzaVia: '',
    residenzaLocalita: '',
    residenzaProv: 'PO',
    residenzaCap: '',
    domicilioUgualeResidenza: true,
    domicilioVia: '',
    domicilioLocalita: '',
    domicilioProv: 'PO',
    domicilioCap: '',
    natoA: '',
    natoProv: 'PO',
    natoIl: '',
    codiceFiscale: '',
    partitaIva: '',
    telefonoResidenza: '',
    cellulare: '',
    email: '',
    tipoDocumento: 'PATENTE DI GUIDA',
    numeroDocumento: '',
    documentoRilasciatoIl: '',
    documentoEnteRilascio: 'MOTORIZZAZIONE',
    documentoEnteAltro: '',
    documentoScadenza: '',
    cittadinanza: 'Italiana',
    cittadinanzaAltro: '',
    statoCivile: 'Celibe/Nubile',
    abitazione: 'Proprietà',
    abitazioneDal: '',
    attivita: 'Dipendente Privato',
    datoreLavoro: '',
    datoreIndirizzo: '',
    datoreTelefono: '',
    dataInizioRapporto: '',
    redditoAnnuo: '',
  };
}

function createEmptyCompany(): IstruttoriaCompanyData {
  return {
    ragioneSociale: '',
    tipoSocieta: 'S.r.l.',
    tipoSocietaAltro: '',
    partitaIva: '',
    codiceFiscale: '',
    dataCostituzione: '',
    provinciaCciaa: '',
    numeroRea: '',
    codiceAteco: '',
    telefonoAziendale: '',
    email: '',
  };
}

function createEmptySignatory(): IstruttoriaSignatoryData {
  return {
    qualifica: 'Amministratore Unico',
    cognomeNome: '',
    codiceFiscale: '',
    natoA: '',
    natoProv: 'PO',
    natoIl: '',
    residenzaVia: '',
    residenzaLocalita: '',
    residenzaProv: 'PO',
    residenzaCap: '',
    cellulare: '',
    email: '',
    cittadinanza: 'Italiana',
    cittadinanzaAltro: '',
    tipoDocumento: 'PATENTE DI GUIDA',
    numeroDocumento: '',
    documentoRilasciatoIl: '',
    documentoEnteRilascio: 'MOTORIZZAZIONE',
    documentoEnteAltro: '',
    documentoScadenza: '',
  };
}

function getScopedDealershipOptions(
  userProfile: UserProfileDoc
): Array<FinancingIstruttoriaData['concessionaria']> {
  const allowedCompanies = new Set(getScopedTradeInCompanies(userProfile));
  const scoped = DEALERSHIP_OPTIONS.filter((opt) =>
    allowedCompanies.has(mapConcessionariaToCompany(opt))
  );
  return scoped.length > 0 ? scoped : DEALERSHIP_OPTIONS;
}

function createInitialData(
  userProfile: UserProfileDoc,
  initialConcessionaria?: FinancingIstruttoriaData['concessionaria'],
  initialVehicleType: IstruttoriaVehicleType = 'NUOVO'
): FinancingIstruttoriaData {
  const allowedOptions = getScopedDealershipOptions(userProfile);
  const preferredDefault: FinancingIstruttoriaData['concessionaria'] =
    initialConcessionaria ??
    (userProfile.sede?.toLowerCase().includes('pistoia')
      ? 'Palmucci S.r.l.'
      : 'Dott. M. Palmucci S.p.A.');
  const defaultDealership: FinancingIstruttoriaData['concessionaria'] = allowedOptions.includes(
    preferredDefault
  )
    ? preferredDefault
    : allowedOptions[0];
  const defaultBrand = getAllowedIstruttoriaBrands(defaultDealership, initialVehicleType)[0];

  return {
    concessionaria: defaultDealership,
    tipologiaCliente: 'Privato',
    dataPratica: new Date().toISOString().slice(0, 10),
    venditore: (userProfile.displayName || userProfile.email || '').trim(),
    richiedente: createEmptyPerson(),
    societa: createEmptyCompany(),
    firmatario: createEmptySignatory(),
    hasGarante: false,
    gradoParentelaGarante: 'Genitore',
    garante: createEmptyPerson(),
    veicoloMarca: defaultBrand,
    veicoloMarcaAltro: '',
    veicoloTipo: initialVehicleType,
    veicoloModelloVersione: '',
    veicoloCodiceMvs: '',
    veicoloTelaio: '',
    veicoloTarga: '',
    veicoloDataImm: '',
    modalitaPagamento: 'Sepa Rid Banca',
    banca: '',
    intestatarioConto: '',
    iban: '',
    societaFinanziaria: '',
    societaFinanziariaAltro: '',
    prezzoVendita: 0,
    importoDaFinanziare: 0,
    speseIstruttoria: 420,
    numeroRate: '48+48',
    importoRata: 0,
    tanPercent: 0,
    codiceTariffa: '',
  };
}

function fieldCls(missing: boolean, extra = ''): string {
  const base =
    'w-full px-3 py-2 text-sm bg-white border rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/15 focus:border-[#0B1F42]';
  const border = missing ? 'border-amber-400 bg-amber-50/30' : 'border-slate-300';
  return `${base} ${border} ${extra}`.trim();
}

function validatePersonFields(
  p: IstruttoriaPersonData,
  prefix: string,
  requirePiva: boolean
): string[] {
  const missing: string[] = [];
  if (!p.cognomeNome.trim()) missing.push(`${prefix}: Cognome e Nome`);
  if (!p.codiceFiscale.trim()) missing.push(`${prefix}: Codice Fiscale`);
  if (requirePiva && !p.partitaIva.trim()) missing.push(`${prefix}: Partita IVA`);
  if (!p.natoA.trim()) missing.push(`${prefix}: Luogo di Nascita`);
  if (!p.natoProv.trim()) missing.push(`${prefix}: Prov. Nascita`);
  if (!p.natoIl.trim()) missing.push(`${prefix}: Data di Nascita`);
  if (!p.cellulare.trim()) missing.push(`${prefix}: Cellulare`);
  if (!p.residenzaVia.trim()) missing.push(`${prefix}: Via Residenza`);
  if (!p.residenzaLocalita.trim()) missing.push(`${prefix}: Località Residenza`);
  if (!p.residenzaProv.trim()) missing.push(`${prefix}: Prov. Residenza`);
  if (!p.residenzaCap.trim()) missing.push(`${prefix}: CAP Residenza`);

  if (!p.domicilioUgualeResidenza) {
    if (!p.domicilioVia.trim()) missing.push(`${prefix}: Via Domicilio`);
    if (!p.domicilioLocalita.trim()) missing.push(`${prefix}: Località Domicilio`);
    if (!p.domicilioProv.trim()) missing.push(`${prefix}: Prov. Domicilio`);
    if (!p.domicilioCap.trim()) missing.push(`${prefix}: CAP Domicilio`);
  }

  if (!p.numeroDocumento.trim()) missing.push(`${prefix}: Numero Documento`);
  if (!p.documentoRilasciatoIl.trim()) missing.push(`${prefix}: Data Rilascio Documento`);
  if (p.documentoEnteRilascio === 'ALTRO' && !p.documentoEnteAltro.trim()) {
    missing.push(`${prefix}: Specifica Ente Documento`);
  }
  if (!p.documentoScadenza.trim()) missing.push(`${prefix}: Scadenza Documento`);

  if (p.cittadinanza === 'Altro' && !p.cittadinanzaAltro.trim()) {
    missing.push(`${prefix}: Specifica Cittadinanza`);
  }
  if (!p.abitazioneDal.trim()) missing.push(`${prefix}: Abitazione dal`);

  const needsEmployer = !NON_EMPLOYER_ACTIVITIES.includes(p.attivita);
  if (needsEmployer) {
    if (!p.datoreLavoro.trim()) missing.push(`${prefix}: Datore di Lavoro`);
    if (!p.datoreIndirizzo.trim()) missing.push(`${prefix}: Indirizzo Datore di Lavoro`);
    if (!p.datoreTelefono.trim()) missing.push(`${prefix}: Telefono Lavoro`);
    if (!p.dataInizioRapporto.trim()) missing.push(`${prefix}: Data Inizio Rapporto`);
  }
  if (!NO_INCOME_REQUIRED_ACTIVITIES.includes(p.attivita) && !p.redditoAnnuo.trim()) {
    missing.push(`${prefix}: Reddito Annuo`);
  }

  return missing;
}

interface PersonFieldsSectionProps {
  title: string;
  person: IstruttoriaPersonData;
  requirePiva?: boolean;
  onChange: <K extends keyof IstruttoriaPersonData>(
    key: K,
    value: IstruttoriaPersonData[K]
  ) => void;
}

const PersonFieldsSection: React.FC<PersonFieldsSectionProps> = ({
  title,
  person,
  requirePiva = false,
  onChange,
}) => {
  const labelCls = 'block text-xs font-semibold text-[#0B1F42] mb-1';
  const needsEmployer = !NON_EMPLOYER_ACTIVITIES.includes(person.attivita);
  const needsIncome = !NO_INCOME_REQUIRED_ACTIVITIES.includes(person.attivita);

  return (
    <div className="space-y-5">
      {/* Row 1: Anagrafica */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
        <div className="md:col-span-5">
          <label className={labelCls}>
            Cognome e Nome <span className="text-[#B00014]">*</span>
          </label>
          <input
            type="text"
            value={person.cognomeNome}
            onChange={(e) => onChange('cognomeNome', e.target.value)}
            placeholder="Es. TONIUTTI ANNA"
            className={fieldCls(!person.cognomeNome.trim(), 'uppercase')}
          />
        </div>
        <div className="md:col-span-4">
          <label className={labelCls}>
            Codice Fiscale <span className="text-[#B00014]">*</span>
          </label>
          <input
            type="text"
            value={person.codiceFiscale}
            onChange={(e) => onChange('codiceFiscale', e.target.value.toUpperCase().slice(0, 16))}
            placeholder="16 caratteri"
            maxLength={16}
            className={fieldCls(!person.codiceFiscale.trim(), 'font-mono uppercase')}
          />
        </div>
        <div className="md:col-span-3">
          <label className={labelCls}>
            Partita IVA{' '}
            {requirePiva ? (
              <span className="text-[#B00014]">*</span>
            ) : (
              <span className="text-slate-400 font-normal">(opzionale)</span>
            )}
          </label>
          <input
            type="text"
            value={person.partitaIva}
            onChange={(e) =>
              onChange('partitaIva', e.target.value.replace(/[^\d]/g, '').slice(0, 11))
            }
            placeholder={requirePiva ? '11 cifre obbligatorie' : 'Solo se presente'}
            maxLength={11}
            className={fieldCls(requirePiva && !person.partitaIva.trim(), 'font-mono')}
          />
        </div>
      </div>

      {/* Row 2: Nascita & Contatti */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5">
        <div className="lg:col-span-3">
          <label className={labelCls}>
            Nato a <span className="text-[#B00014]">*</span>
          </label>
          <input
            type="text"
            value={person.natoA}
            onChange={(e) => onChange('natoA', e.target.value)}
            placeholder="Es. FIRENZE"
            className={fieldCls(!person.natoA.trim(), 'uppercase')}
          />
        </div>
        <div className="lg:col-span-2">
          <label className={labelCls}>
            Prov. Nascita <span className="text-[#B00014]">*</span>
          </label>
          <select
            value={person.natoProv}
            onChange={(e) => onChange('natoProv', e.target.value)}
            className={fieldCls(!person.natoProv.trim())}
          >
            <option value="">--</option>
            {ITALIAN_PROVINCES.map((prov) => (
              <option key={prov} value={prov}>
                {prov}
              </option>
            ))}
          </select>
        </div>
        <div className="lg:col-span-2">
          <label className={labelCls}>
            Data di Nascita <span className="text-[#B00014]">*</span>
          </label>
          <input
            type="date"
            value={person.natoIl}
            onChange={(e) => onChange('natoIl', e.target.value)}
            className={fieldCls(!person.natoIl.trim())}
          />
        </div>
        <div className="lg:col-span-2">
          <label className={labelCls}>
            Cellulare <span className="text-[#B00014]">*</span>
          </label>
          <input
            type="tel"
            value={person.cellulare}
            onChange={(e) => onChange('cellulare', e.target.value)}
            placeholder="Es. 3345776473"
            className={fieldCls(!person.cellulare.trim(), 'font-mono')}
          />
        </div>
        <div className="lg:col-span-3">
          <label className={labelCls}>
            E-mail {title.toLowerCase().includes('garante') ? <span className="text-slate-400 font-normal">(opz.)</span> : 'Cliente'}
          </label>
          <input
            type="email"
            value={person.email ?? ''}
            onChange={(e) => onChange('email', e.target.value.slice(0, 120))}
            placeholder="nome.cognome@email.it"
            maxLength={120}
            className={fieldCls(false)}
          />
        </div>
      </div>

      {/* Row 2b: Telefono Fisso (opzionale) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5">
        <div className="lg:col-span-3">
          <label className={labelCls}>
            Tel. Fisso <span className="text-slate-400 font-normal">(opzionale)</span>
          </label>
          <input
            type="tel"
            value={person.telefonoResidenza}
            onChange={(e) => onChange('telefonoResidenza', e.target.value)}
            placeholder="Opzionale"
            className={fieldCls(false, 'font-mono')}
          />
        </div>
      </div>

      {/* Row 3: Residenza & Domicilio */}
      <div className="pt-3 border-t border-slate-100 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5">
          <div className="lg:col-span-5">
            <label className={labelCls}>
              Residenza — Via e Civico <span className="text-[#B00014]">*</span>
            </label>
            <input
              type="text"
              value={person.residenzaVia}
              onChange={(e) => onChange('residenzaVia', e.target.value)}
              placeholder="Es. VIA DEL CAMPOFIORE 12"
              className={fieldCls(!person.residenzaVia.trim(), 'uppercase')}
            />
          </div>
          <div className="lg:col-span-3">
            <label className={labelCls}>
              Località Residenza <span className="text-[#B00014]">*</span>
            </label>
            <input
              type="text"
              value={person.residenzaLocalita}
              onChange={(e) => onChange('residenzaLocalita', e.target.value)}
              placeholder="Es. FIRENZE"
              className={fieldCls(!person.residenzaLocalita.trim(), 'uppercase')}
            />
          </div>
          <div className="lg:col-span-2">
            <label className={labelCls}>
              Prov. <span className="text-[#B00014]">*</span>
            </label>
            <select
              value={person.residenzaProv}
              onChange={(e) => onChange('residenzaProv', e.target.value)}
              className={fieldCls(!person.residenzaProv.trim())}
            >
              <option value="">--</option>
              {ITALIAN_PROVINCES.map((prov) => (
                <option key={prov} value={prov}>
                  {prov}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <label className={labelCls}>
              CAP <span className="text-[#B00014]">*</span>
            </label>
            <input
              type="text"
              value={person.residenzaCap}
              onChange={(e) =>
                onChange('residenzaCap', e.target.value.replace(/[^\d]/g, '').slice(0, 5))
              }
              placeholder="50136"
              maxLength={5}
              className={fieldCls(!person.residenzaCap.trim(), 'font-mono')}
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={person.domicilioUgualeResidenza}
            onChange={(e) => onChange('domicilioUgualeResidenza', e.target.checked)}
            className="w-4 h-4 rounded border-slate-300 text-[#0B1F42]"
          />
          <span>Domicilio uguale alla residenza</span>
        </label>

        {!person.domicilioUgualeResidenza && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5">
            <div className="lg:col-span-5">
              <label className={labelCls}>
                Domicilio — Via e Civico <span className="text-[#B00014]">*</span>
              </label>
              <input
                type="text"
                value={person.domicilioVia}
                onChange={(e) => onChange('domicilioVia', e.target.value)}
                placeholder="Via e numero civico"
                className={fieldCls(!person.domicilioVia.trim(), 'uppercase')}
              />
            </div>
            <div className="lg:col-span-3">
              <label className={labelCls}>
                Località Domicilio <span className="text-[#B00014]">*</span>
              </label>
              <input
                type="text"
                value={person.domicilioLocalita}
                onChange={(e) => onChange('domicilioLocalita', e.target.value)}
                placeholder="Città"
                className={fieldCls(!person.domicilioLocalita.trim(), 'uppercase')}
              />
            </div>
            <div className="lg:col-span-2">
              <label className={labelCls}>
                Prov. <span className="text-[#B00014]">*</span>
              </label>
              <select
                value={person.domicilioProv}
                onChange={(e) => onChange('domicilioProv', e.target.value)}
                className={fieldCls(!person.domicilioProv.trim())}
              >
                <option value="">--</option>
                {ITALIAN_PROVINCES.map((prov) => (
                  <option key={prov} value={prov}>
                    {prov}
                  </option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-2">
              <label className={labelCls}>
                CAP <span className="text-[#B00014]">*</span>
              </label>
              <input
                type="text"
                value={person.domicilioCap}
                onChange={(e) =>
                  onChange('domicilioCap', e.target.value.replace(/[^\d]/g, '').slice(0, 5))
                }
                placeholder="CAP"
                maxLength={5}
                className={fieldCls(!person.domicilioCap.trim(), 'font-mono')}
              />
            </div>
          </div>
        )}
      </div>

      {/* Row 4: Documento d'Identità */}
      <div className="pt-3 border-t border-slate-100">
        <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2.5">
          Documento d&apos;Identità · {title}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5">
          <div className="lg:col-span-3">
            <label className={labelCls}>Tipo Documento</label>
            <select
              value={person.tipoDocumento}
              onChange={(e) => onChange('tipoDocumento', e.target.value as IstruttoriaDocumentType)}
              className={fieldCls(false)}
            >
              {DOCUMENT_TYPE_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <label className={labelCls}>
              Numero Documento <span className="text-[#B00014]">*</span>
            </label>
            <input
              type="text"
              value={person.numeroDocumento}
              onChange={(e) => onChange('numeroDocumento', e.target.value.toUpperCase())}
              placeholder="Es. FI5799330P"
              className={fieldCls(!person.numeroDocumento.trim(), 'font-mono uppercase')}
            />
          </div>
          <div className="lg:col-span-2">
            <label className={labelCls}>
              Rilasciato il <span className="text-[#B00014]">*</span>
            </label>
            <input
              type="date"
              value={person.documentoRilasciatoIl}
              onChange={(e) => onChange('documentoRilasciatoIl', e.target.value)}
              className={fieldCls(!person.documentoRilasciatoIl.trim())}
            />
          </div>
          <div className="lg:col-span-3">
            <label className={labelCls}>Ente di Rilascio</label>
            <select
              value={person.documentoEnteRilascio}
              onChange={(e) =>
                onChange('documentoEnteRilascio', e.target.value as IstruttoriaDocumentIssuer)
              }
              className={fieldCls(false)}
            >
              {DOCUMENT_ISSUER_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          <div className="lg:col-span-2">
            <label className={labelCls}>
              Scadenza <span className="text-[#B00014]">*</span>
            </label>
            <input
              type="date"
              value={person.documentoScadenza}
              onChange={(e) => onChange('documentoScadenza', e.target.value)}
              className={fieldCls(!person.documentoScadenza.trim())}
            />
          </div>
        </div>
        {person.documentoEnteRilascio === 'ALTRO' && (
          <div className="mt-2.5 max-w-sm">
            <label className={labelCls}>
              Specifica Ente di Rilascio <span className="text-[#B00014]">*</span>
            </label>
            <input
              type="text"
              value={person.documentoEnteAltro}
              onChange={(e) => onChange('documentoEnteAltro', e.target.value)}
              placeholder="Inserisci ente di rilascio"
              className={fieldCls(!person.documentoEnteAltro.trim(), 'uppercase')}
            />
          </div>
        )}
      </div>

      {/* Row 5: Profilo Personale, Abitazione & Lavoro */}
      <div className="pt-3 border-t border-slate-100">
        <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2.5">
          Stato Personale, Abitazione &amp; Attività Lavorativa
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          <div>
            <label className={labelCls}>Cittadinanza</label>
            <select
              value={person.cittadinanza}
              onChange={(e) => onChange('cittadinanza', e.target.value as IstruttoriaCitizenship)}
              className={fieldCls(false)}
            >
              {CITIZENSHIP_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Stato Civile</label>
            <select
              value={person.statoCivile}
              onChange={(e) => onChange('statoCivile', e.target.value as IstruttoriaMaritalStatus)}
              className={fieldCls(false)}
            >
              {MARITAL_STATUS_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>Abitazione</label>
            <select
              value={person.abitazione}
              onChange={(e) => onChange('abitazione', e.target.value as IstruttoriaHousingType)}
              className={fieldCls(false)}
            >
              {HOUSING_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelCls}>
              Abitazione dal <span className="text-[#B00014]">*</span>
            </label>
            <input
              type="text"
              value={person.abitazioneDal}
              onChange={(e) => onChange('abitazioneDal', e.target.value)}
              placeholder="Es. 2018 o 01/2018"
              className={fieldCls(!person.abitazioneDal.trim())}
            />
          </div>
          <div>
            <label className={labelCls}>Attività Lavorativa</label>
            <select
              value={person.attivita}
              onChange={(e) => onChange('attivita', e.target.value as IstruttoriaActivityType)}
              className={fieldCls(false)}
            >
              {ACTIVITY_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>
        </div>

        {person.cittadinanza === 'Altro' && (
          <div className="mt-2.5 max-w-xs">
            <label className={labelCls}>
              Specifica Cittadinanza <span className="text-[#B00014]">*</span>
            </label>
            <input
              type="text"
              value={person.cittadinanzaAltro}
              onChange={(e) => onChange('cittadinanzaAltro', e.target.value)}
              placeholder="Es. Francese, Rumena..."
              className={fieldCls(!person.cittadinanzaAltro.trim())}
            />
          </div>
        )}

        {/* Datore di lavoro & Reddito */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 mt-3.5">
          <div className="lg:col-span-4">
            <label className={labelCls}>
              Datore di Lavoro / Azienda{' '}
              {needsEmployer ? (
                <span className="text-[#B00014]">*</span>
              ) : (
                <span className="text-slate-400 font-normal">(opz.)</span>
              )}
            </label>
            <input
              type="text"
              value={person.datoreLavoro}
              onChange={(e) => onChange('datoreLavoro', e.target.value)}
              placeholder={needsEmployer ? 'Es. BURBERRY MANIFATTURA S.R.L.' : 'Non richiesto'}
              className={fieldCls(needsEmployer && !person.datoreLavoro.trim(), 'uppercase')}
            />
          </div>
          <div className="lg:col-span-3">
            <label className={labelCls}>
              Indirizzo Datore{' '}
              {needsEmployer ? (
                <span className="text-[#B00014]">*</span>
              ) : (
                <span className="text-slate-400 font-normal">(opz.)</span>
              )}
            </label>
            <input
              type="text"
              value={person.datoreIndirizzo}
              onChange={(e) => onChange('datoreIndirizzo', e.target.value)}
              placeholder="Via e città"
              className={fieldCls(needsEmployer && !person.datoreIndirizzo.trim(), 'uppercase')}
            />
          </div>
          <div className="lg:col-span-2">
            <label className={labelCls}>
              Tel. Lavoro{' '}
              {needsEmployer ? (
                <span className="text-[#B00014]">*</span>
              ) : (
                <span className="text-slate-400 font-normal">(opz.)</span>
              )}
            </label>
            <input
              type="tel"
              value={person.datoreTelefono}
              onChange={(e) => onChange('datoreTelefono', e.target.value)}
              placeholder="Telefono"
              className={fieldCls(needsEmployer && !person.datoreTelefono.trim(), 'font-mono')}
            />
          </div>
          <div className="lg:col-span-2">
            <label className={labelCls}>
              Data Inizio Rapporto{' '}
              {needsEmployer ? (
                <span className="text-[#B00014]">*</span>
              ) : (
                <span className="text-slate-400 font-normal">(opz.)</span>
              )}
            </label>
            <input
              type="date"
              value={person.dataInizioRapporto}
              onChange={(e) => onChange('dataInizioRapporto', e.target.value)}
              className={fieldCls(needsEmployer && !person.dataInizioRapporto.trim())}
            />
          </div>
          <div className="lg:col-span-1">
            <label className={labelCls}>
              Reddito (€){' '}
              {needsIncome ? <span className="text-[#B00014]">*</span> : null}
            </label>
            <input
              type="text"
              value={person.redditoAnnuo}
              onChange={(e) => onChange('redditoAnnuo', e.target.value)}
              placeholder="Annuo"
              className={fieldCls(needsIncome && !person.redditoAnnuo.trim(), 'font-mono')}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

function formatItalianInputNumber(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '';
  return String(val).replace('.', ',');
}

export const FinancingIstruttoriaForm: React.FC<FinancingIstruttoriaFormProps> = ({
  userProfile,
  onBack,
  backLabel = 'Torna a Gestione Finanziamenti',
  existingApplication = null,
  onApplicationSaved,
  onApplicationSubmitted,
  initialConcessionaria,
  initialVehicleType = 'NUOVO',
}) => {
  const initialPayload: FinancingIstruttoriaData = existingApplication?.payload
    ? {
        ...existingApplication.payload,
        richiedente: {
          ...createEmptyPerson(),
          ...existingApplication.payload.richiedente,
          email: existingApplication.payload.richiedente?.email ?? '',
        },
        societa: {
          ...createEmptyCompany(),
          ...existingApplication.payload.societa,
          email: existingApplication.payload.societa?.email ?? '',
        },
        firmatario: {
          ...createEmptySignatory(),
          ...existingApplication.payload.firmatario,
          email: existingApplication.payload.firmatario?.email ?? '',
        },
        garante: {
          ...createEmptyPerson(),
          ...existingApplication.payload.garante,
          email: existingApplication.payload.garante?.email ?? '',
        },
      }
    : createInitialData(userProfile, initialConcessionaria, initialVehicleType);

  const initialRateIsPreset = RATE_PLAN_OPTIONS.includes(initialPayload.numeroRate);

  const [form, setForm] = useState<FinancingIstruttoriaData>(() => initialPayload);
  const [rateSelect, setRateSelect] = useState<string>(() =>
    initialRateIsPreset ? initialPayload.numeroRate : 'ALTRO'
  );
  const [customRate, setCustomRate] = useState<string>(() =>
    initialRateIsPreset ? '' : initialPayload.numeroRate || ''
  );
  const [prezzoStr, setPrezzoStr] = useState<string>(() =>
    formatItalianInputNumber(initialPayload.prezzoVendita)
  );
  const [finanziatoStr, setFinanziatoStr] = useState<string>(() =>
    formatItalianInputNumber(initialPayload.importoDaFinanziare)
  );
  const [speseStr, setSpeseStr] = useState<string>(() =>
    initialPayload.speseIstruttoria > 0
      ? formatItalianInputNumber(initialPayload.speseIstruttoria)
      : '420'
  );
  const [rataStr, setRataStr] = useState<string>(() =>
    formatItalianInputNumber(initialPayload.importoRata)
  );
  const [tanStr, setTanStr] = useState<string>(() =>
    formatItalianInputNumber(initialPayload.tanPercent)
  );

  // Saved Practice + Documents + Submission workflow state
  const [savedApp, setSavedApp] = useState<FinancingApplicationDoc | null>(existingApplication);
  const [documents, setDocuments] = useState<FinancingApplicationDocumentDoc[]>([]);
  const [loadingDocs, setLoadingDocs] = useState<boolean>(Boolean(existingApplication));
  const [showDocsSection, setShowDocsSection] = useState<boolean>(Boolean(existingApplication));
  const [savingPractice, setSavingPractice] = useState<boolean>(false);
  const [submittingPractice, setSubmittingPractice] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const docsSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!savedApp?.id) {
      setDocuments([]);
      setLoadingDocs(false);
      return;
    }
    setLoadingDocs(true);
    const unsub = subscribeFinancingApplicationDocuments(
      savedApp.id,
      (docs) => {
        setDocuments(docs);
        setLoadingDocs(false);
      },
      () => {
        setLoadingDocs(false);
      }
    );
    return () => unsub();
  }, [savedApp?.id]);

  const liveDocCounts = useMemo<FinancingDocumentCounts>(() => {
    const counts: FinancingDocumentCounts = {
      DOCUMENTI_ANAGRAFICI: 0,
      DOCUMENTI_DI_REDDITO: 0,
      SECCI: 0,
      PRIVACY: 0,
      ALTRI_DOCUMENTI: 0,
    };
    documents.forEach((d) => {
      if (d.category in counts) {
        counts[d.category] += 1;
      }
    });
    return counts;
  }, [documents]);

  const totalUploadedDocs = documents.length;
  const targetCompany = mapConcessionariaToCompany(form.concessionaria);
  const targetEvaluatorsLabel = getFinancingEvaluatorLabelsForCompany(targetCompany);

  const isSocieta = form.tipologiaCliente === 'Società';
  const isDittaIndividuale = form.tipologiaCliente === 'Ditta Individuale';

  const parseItalianNumber = (val: string): number => {
    const cleaned = val.trim().replace(/\s+/g, '');
    if (!cleaned) return 0;
    const normalized =
      cleaned.includes(',') && cleaned.includes('.')
        ? cleaned.replace(/\./g, '').replace(',', '.')
        : cleaned.replace(',', '.');
    const num = Number(normalized);
    return Number.isFinite(num) && num >= 0 ? num : 0;
  };

  const updateRichiedente = <K extends keyof IstruttoriaPersonData>(
    key: K,
    value: IstruttoriaPersonData[K]
  ) => {
    setForm((prev) => ({
      ...prev,
      richiedente: { ...prev.richiedente, [key]: value },
    }));
  };

  const updateSocieta = <K extends keyof IstruttoriaCompanyData>(
    key: K,
    value: IstruttoriaCompanyData[K]
  ) => {
    setForm((prev) => ({
      ...prev,
      societa: { ...prev.societa, [key]: value },
    }));
  };

  const updateFirmatario = <K extends keyof IstruttoriaSignatoryData>(
    key: K,
    value: IstruttoriaSignatoryData[K]
  ) => {
    setForm((prev) => ({
      ...prev,
      firmatario: { ...prev.firmatario, [key]: value },
    }));
  };

  const updateGarante = <K extends keyof IstruttoriaPersonData>(
    key: K,
    value: IstruttoriaPersonData[K]
  ) => {
    setForm((prev) => ({
      ...prev,
      garante: { ...prev.garante, [key]: value },
    }));
  };

  const cleanIban = useMemo(() => form.iban.replace(/\s+/g, '').toUpperCase(), [form.iban]);
  const effectiveRate = rateSelect === 'ALTRO' ? customRate.trim() : rateSelect;
  const loggedSellerName = (userProfile.displayName || userProfile.email || '').trim();
  const visibleDealershipOptions = useMemo(
    () => getScopedDealershipOptions(userProfile),
    [userProfile]
  );
  const visibleBrandOptions = useMemo(
    () => getAllowedIstruttoriaBrands(form.concessionaria, form.veicoloTipo),
    [form.concessionaria, form.veicoloTipo]
  );

  useEffect(() => {
    if (!existingApplication && loggedSellerName && form.venditore !== loggedSellerName) {
      setForm((prev) => ({ ...prev, venditore: loggedSellerName }));
    }
  }, [existingApplication, loggedSellerName, form.venditore]);

  // Strict ALL-FIELDS validation before allowing PDF print
  const missingFields = useMemo(() => {
    const missing: string[] = [];

    // 1. Intestazione
    if (!form.dataPratica.trim()) missing.push('Data Pratica');
    if (!form.venditore.trim()) missing.push('Venditore');

    // 2. Soggetto Richiedente OR Società + Firmatario
    if (isSocieta) {
      const c = form.societa;
      if (!c.ragioneSociale.trim()) missing.push('Società: Ragione Sociale');
      if (c.tipoSocieta === 'Altro' && !c.tipoSocietaAltro.trim()) {
        missing.push('Società: Specifica Tipo Società');
      }
      if (!c.partitaIva.trim()) missing.push('Società: Partita IVA');
      if (!c.codiceFiscale.trim()) missing.push('Società: Codice Fiscale');
      if (!c.dataCostituzione.trim()) missing.push('Società: Data di Costituzione');
      if (!c.telefonoAziendale.trim()) missing.push('Società: Telefono Aziendale');

      const s = form.firmatario;
      if (!s.cognomeNome.trim()) missing.push('Firmatario: Cognome e Nome');
      if (!s.codiceFiscale.trim()) missing.push('Firmatario: Codice Fiscale');
      if (!s.natoA.trim()) missing.push('Firmatario: Luogo di Nascita');
      if (!s.natoProv.trim()) missing.push('Firmatario: Prov. Nascita');
      if (!s.natoIl.trim()) missing.push('Firmatario: Data di Nascita');
      if (!s.cellulare.trim()) missing.push('Firmatario: Cellulare');
      if (!s.residenzaVia.trim()) missing.push('Firmatario: Via Residenza');
      if (!s.residenzaLocalita.trim()) missing.push('Firmatario: Località Residenza');
      if (!s.residenzaProv.trim()) missing.push('Firmatario: Prov. Residenza');
      if (!s.residenzaCap.trim()) missing.push('Firmatario: CAP Residenza');
      if (s.cittadinanza === 'Altro' && !s.cittadinanzaAltro.trim()) {
        missing.push('Firmatario: Specifica Cittadinanza');
      }
      if (!s.numeroDocumento.trim()) missing.push('Firmatario: Numero Documento');
      if (!s.documentoRilasciatoIl.trim()) missing.push('Firmatario: Data Rilascio Documento');
      if (s.documentoEnteRilascio === 'ALTRO' && !s.documentoEnteAltro.trim()) {
        missing.push('Firmatario: Specifica Ente Documento');
      }
      if (!s.documentoScadenza.trim()) missing.push('Firmatario: Scadenza Documento');
    } else {
      missing.push(...validatePersonFields(form.richiedente, 'Richiedente', isDittaIndividuale));
    }

    // 3. Garante (if active)
    if (form.hasGarante) {
      if (!form.gradoParentelaGarante) missing.push('Garante: Grado di Parentela');
      missing.push(...validatePersonFields(form.garante, 'Garante', false));
    }

    // 4. Veicolo Acquistato
    if (form.veicoloMarca === 'ALTRO' && !form.veicoloMarcaAltro.trim()) {
      missing.push('Veicolo: Specifica Marca');
    }
    if (!form.veicoloModelloVersione.trim()) missing.push('Veicolo: Modello e Versione');
    if (form.veicoloTipo !== 'NUOVO') {
      if (!form.veicoloTarga.trim()) missing.push('Veicolo: Targa');
      if (!form.veicoloDataImm.trim()) missing.push('Veicolo: Data Immatricolazione');
    }

    // 5. Modalità Pagamento
    if (form.modalitaPagamento === 'Sepa Rid Banca') {
      if (!form.banca.trim()) missing.push('Pagamento: Banca');
      if (!form.intestatarioConto.trim()) missing.push('Pagamento: Intestatario Conto');
      if (cleanIban.length !== 27) missing.push('Pagamento: IBAN (esattamente 27 caratteri)');
    }

    // 6. Prospetto Finanziario
    if (!form.societaFinanziaria.trim()) missing.push('Prospetto: Società Finanziaria');
    if (form.societaFinanziaria === 'Altro' && !form.societaFinanziariaAltro.trim()) {
      missing.push('Prospetto: Specifica Società Finanziaria');
    }
    if (form.prezzoVendita <= 0) missing.push('Prospetto: Prezzo di Vendita');
    if (form.importoDaFinanziare <= 0) missing.push('Prospetto: Importo da Finanziare');
    if (form.speseIstruttoria <= 0) missing.push('Prospetto: Spese Istruttoria');
    if (!effectiveRate) missing.push('Prospetto: Nr. Rate');
    if (form.importoRata <= 0) missing.push('Prospetto: Importo Rata');
    if (form.tanPercent <= 0) missing.push('Prospetto: T.A.N. %');
    if (!form.codiceTariffa.trim()) missing.push('Prospetto: Codice Tariffa');

    return missing;
  }, [form, isSocieta, isDittaIndividuale, cleanIban, effectiveRate]);

  const isFormComplete = missingFields.length === 0;
  const hasSecciDoc = liveDocCounts.SECCI > 0;
  const hasPrivacyDoc = liveDocCounts.PRIVACY > 0;
  const isStellantis = isStellantisFinanziaria(
    form.societaFinanziaria,
    form.societaFinanziariaAltro
  );
  const privacyMandatoryForFinanziaria = isPrivacyDocumentMandatory(
    form.societaFinanziaria,
    form.societaFinanziariaAltro
  );
  const isAlreadySubmittedEdit = Boolean(savedApp && savedApp.status !== 'BOZZA');
  const requireSecciForSubmit =
    !savedApp || savedApp.status === 'BOZZA' || (savedApp.docCounts?.SECCI ?? 0) > 0;
  const requirePrivacyForSubmit =
    privacyMandatoryForFinanziaria &&
    (!savedApp ||
      savedApp.status === 'BOZZA' ||
      (savedApp.docCounts?.PRIVACY ?? 0) > 0 ||
      isStellantisFinanziaria(savedApp.societaFinanziaria));
  const missingMandatoryDocLabels: string[] = [
    ...(requireSecciForSubmit && !hasSecciDoc ? ['SECCI'] : []),
    ...(requirePrivacyForSubmit && !hasPrivacyDoc ? ['Privacy'] : []),
  ];
  const hasRequiredDocsForSubmit =
    totalUploadedDocs > 0 && missingMandatoryDocLabels.length === 0;
  const canSubmitForEvaluation =
    Boolean(savedApp) && hasRequiredDocsForSubmit && isFormComplete;
  const autoSendOnModify =
    Boolean(savedApp) && (isAlreadySubmittedEdit || canSubmitForEvaluation);

  const buildCurrentPayload = (): FinancingIstruttoriaData => ({
    ...form,
    numeroRate: effectiveRate,
    iban: cleanIban,
  });

  const handleReset = () => {
    if (savedApp) return;
    setForm(createInitialData(userProfile, initialConcessionaria, initialVehicleType));
    setRateSelect('48+48');
    setCustomRate('');
    setPrezzoStr('');
    setFinanziatoStr('');
    setSpeseStr('420');
    setRataStr('');
    setTanStr('');
    setStatusNotice(null);
    setActionError(null);
  };

  const handleSavePractice = async (openDocsAfter = false): Promise<FinancingApplicationDoc | null> => {
    setActionError(null);
    setStatusNotice(null);
    setSavingPractice(true);
    try {
      const payload = buildCurrentPayload();
      const currentSnapshot: FinancingApplicationDoc | null = savedApp
        ? {
            ...savedApp,
            docCounts: liveDocCounts,
            totalDocsCount: totalUploadedDocs,
          }
        : null;
      const persisted = await saveFinancingApplicationDraft(currentSnapshot, payload, userProfile);
      setSavedApp(persisted);
      onApplicationSaved?.(persisted);
      setStatusNotice(
        savedApp
          ? `Pratica ${persisted.protocollo} aggiornata e salvata correttamente.`
          : `Pratica salvata con protocollo ${persisted.protocollo}. Ora puoi caricare i documenti della pratica.`
      );
      if (openDocsAfter) {
        setShowDocsSection(true);
        window.setTimeout(() => {
          docsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
      }
      return persisted;
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Errore durante il salvataggio della pratica.'
      );
      return null;
    } finally {
      setSavingPractice(false);
    }
  };

  const handleOpenDocumentsUpload = async () => {
    if (!savedApp) {
      await handleSavePractice(true);
      return;
    }
    setShowDocsSection(true);
    window.setTimeout(() => {
      docsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
  };

  const handleUploadDocFile = async (category: FinancingDocumentCategory, file: File) => {
    if (!savedApp) return;
    const appWithLiveCounts: FinancingApplicationDoc = {
      ...savedApp,
      docCounts: liveDocCounts,
      totalDocsCount: totalUploadedDocs,
    };
    await uploadFinancingApplicationDocument(appWithLiveCounts, category, file, userProfile);
    setStatusNotice(`Documento "${file.name}" caricato correttamente nella pratica ${savedApp.protocollo}.`);
  };

  const handleDeleteDocFile = async (docItem: FinancingApplicationDocumentDoc) => {
    if (!savedApp) return;
    const appWithLiveCounts: FinancingApplicationDoc = {
      ...savedApp,
      docCounts: liveDocCounts,
      totalDocsCount: totalUploadedDocs,
    };
    await deleteFinancingApplicationDocument(appWithLiveCounts, docItem);
    setStatusNotice(`Documento "${docItem.fileName}" rimosso dalla pratica.`);
  };

  const handleSubmitForEvaluation = async () => {
    if (!savedApp) return;
    if (!isFormComplete) {
      setActionError(
        `Completa i ${missingFields.length} campi obbligatori dell'istruttoria prima di inviare per valutazione.`
      );
      return;
    }
    if (totalUploadedDocs < 1) {
      setActionError('Carica almeno un documento pratica prima di inviare per valutazione.');
      return;
    }
    if (requireSecciForSubmit && !hasSecciDoc && requirePrivacyForSubmit && !hasPrivacyDoc) {
      setActionError(
        'È obbligatorio caricare sia il documento SECCI sia il documento Privacy prima di inviare la pratica per valutazione.'
      );
      return;
    }
    if (requireSecciForSubmit && !hasSecciDoc) {
      setActionError(
        'È obbligatorio caricare il documento SECCI prima di inviare la pratica per valutazione.'
      );
      return;
    }
    if (requirePrivacyForSubmit && !hasPrivacyDoc) {
      setActionError(
        'È obbligatorio caricare il documento Privacy prima di inviare la pratica per valutazione (richiesto per tutte le finanziarie tranne Stellantis).'
      );
      return;
    }

    setActionError(null);
    setStatusNotice(null);
    setSubmittingPractice(true);
    try {
      const payload = buildCurrentPayload();
      const updated = await submitFinancingApplicationForEvaluation(
        savedApp,
        payload,
        liveDocCounts,
        userProfile
      );
      setSavedApp(updated);
      setStatusNotice(
        isAlreadySubmittedEdit
          ? `Istruttoria ${savedApp.protocollo} modificata e reinviata automaticamente per valutazione a ${targetEvaluatorsLabel}.`
          : `Pratica ${savedApp.protocollo} inviata correttamente per valutazione a ${targetEvaluatorsLabel}.`
      );
      onApplicationSubmitted?.(updated);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Errore durante l’invio della pratica per valutazione.'
      );
    } finally {
      setSubmittingPractice(false);
    }
  };

  const labelCls = 'block text-xs font-semibold text-[#0B1F42] mb-1';

  return (
    <div className="max-w-6xl mx-auto py-3 sm:py-5 space-y-5">
      {/* Top Breadcrumb + Action Bar */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-[0_1px_4px_rgba(11,31,66,0.05)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#0B1F42] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{backLabel}</span>
            </button>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl font-extrabold text-[#0B1F42] tracking-tight">
                {savedApp
                  ? `Pratica Finanziamento · ${savedApp.protocollo}`
                  : 'Nuova Pratica di Finanziamento'}
              </h1>
              {savedApp && (
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${
                    FINANCING_STATUS_META[savedApp.status].badgeCls
                  }`}
                >
                  {FINANCING_STATUS_META[savedApp.status].label}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              {isAlreadySubmittedEdit ? (
                <>
                  Modifica i dati dell’istruttoria o gli allegati: al clic su{' '}
                  <strong className="text-[#B00014]">Salva Modifiche e Invia subito</strong> la
                  pratica parte automaticamente in valutazione a{' '}
                  <strong className="text-[#0B1F42]">{targetEvaluatorsLabel}</strong>.
                </>
              ) : (
                <>
                  1. Compila e <strong>Salva</strong> la pratica · 2.{' '}
                  <strong>Carica Documenti Pratica</strong> (Anagrafici, Reddito, SECCI, Privacy, Altri) · 3.{' '}
                  <strong>Invia per Valutazione Pratica</strong> a{' '}
                  <strong className="text-[#0B1F42]">{targetEvaluatorsLabel}</strong>.
                </>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {!savedApp && (
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Svuota Modulo</span>
              </button>
            )}
            {savedApp && (
              <button
                type="button"
                onClick={() =>
                  downloadFinancingIstruttoriaPdf(buildCurrentPayload(), {
                    protocollo: savedApp.protocollo,
                    numeroContrattoFinanziamento: savedApp.numeroContrattoFinanziamento,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white border border-slate-300 hover:border-[#0B1F42] text-[#0B1F42] text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                <span>Stampa Istruttoria</span>
              </button>
            )}
            {!autoSendOnModify && (
              <button
                type="button"
                onClick={() => handleSavePractice(false)}
                disabled={savingPractice || submittingPractice}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0B1F42] hover:bg-[#16356B] disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                {savingPractice ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{savedApp ? 'Salva Bozza' : 'Salva'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenDocumentsUpload}
              disabled={savingPractice || submittingPractice}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <FolderUp className="w-4 h-4" />
              <span>
                Carica Documenti Pratica{totalUploadedDocs > 0 ? ` (${totalUploadedDocs})` : ''}
              </span>
            </button>
            {savedApp && (isAlreadySubmittedEdit || hasRequiredDocsForSubmit) && (
              <button
                type="button"
                onClick={handleSubmitForEvaluation}
                disabled={!canSubmitForEvaluation || submittingPractice || savingPractice}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#B00014] hover:bg-[#930011] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                {submittingPractice ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : canSubmitForEvaluation ? (
                  <Send className="w-4 h-4" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
                <span>
                  {autoSendOnModify
                    ? 'Salva Modifiche e Invia subito'
                    : 'INVIA PER VALUTAZIONE PRATICA'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Auto-Re-Submit Notice when modifying an already submitted practice */}
        {isAlreadySubmittedEdit && savedApp && (
          <div className="mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-start gap-2.5">
            <Send className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-[#0B1F42]">
                Modifica Istruttoria con invio automatico ({savedApp.protocollo})
              </div>
              <p className="mt-0.5 leading-relaxed">
                Appena confermi le modifiche premendo{' '}
                <strong>“Salva Modifiche e Invia subito”</strong>, l’istruttoria aggiornata verrà
                inviata automaticamente per valutazione a{' '}
                <strong className="text-[#0B1F42]">{targetEvaluatorsLabel}</strong>.
              </p>
            </div>
          </div>
        )}

        {/* Evaluator Integration Request Alert */}
        {savedApp?.status === 'INTEGRAZIONE_RICHIESTA' && savedApp.evaluatorNotes && (
          <div className="mt-4 p-3.5 rounded-xl bg-orange-50 border border-orange-300 text-xs text-orange-950 flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">
                Integrazione richiesta da {savedApp.evaluatedByName || 'Referente Finanziamenti'}:
              </div>
              <p className="mt-0.5 leading-relaxed">{savedApp.evaluatorNotes}</p>
            </div>
          </div>
        )}

        {/* Action Feedback / Errors */}
        {actionError && (
          <div className="mt-4 p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
            <span>{actionError}</span>
          </div>
        )}

        {statusNotice && (
          <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center gap-2 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusNotice}</span>
          </div>
        )}

        {/* Completion Status Bar */}
        {!isFormComplete ? (
          <div className="mt-4 pt-4 border-t border-slate-100 flex items-start gap-2.5 text-xs text-amber-900">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold">
                Puoi salvare la pratica e caricare i documenti; per l’invio in valutazione mancano{' '}
                {missingFields.length}{' '}
                {missingFields.length === 1 ? 'campo obbligatorio' : 'campi obbligatori'}:
              </div>
              <div className="text-amber-800 leading-relaxed">
                {missingFields.slice(0, 8).join(' · ')}
                {missingFields.length > 8
                  ? ` · ... (+ altri ${missingFields.length - 8} campi evidenziati in giallo)`
                  : ''}
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center gap-2 text-xs font-semibold text-emerald-700">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {savedApp && hasRequiredDocsForSubmit
                ? `Istruttoria completa e ${totalUploadedDocs} documenti caricati (${
                    requirePrivacyForSubmit ? 'SECCI e Privacy presenti' : 'SECCI presente'
                  }) — pronta per l’invio a ${targetEvaluatorsLabel}.`
                : savedApp && totalUploadedDocs > 0 && missingMandatoryDocLabels.length > 0
                  ? `Istruttoria completa — carica obbligatoriamente ${missingMandatoryDocLabels.join(
                      ' e '
                    )} per attivare l’invio in valutazione.`
                  : savedApp
                    ? `Istruttoria salvata e completa — carica ora i documenti pratica (${
                        isStellantis ? 'SECCI obbligatorio' : 'SECCI e Privacy obbligatori'
                      }) per abilitare l’invio in valutazione.`
                    : `Tutti i campi obbligatori compilati — clicca "Salva" e poi "Carica Documenti Pratica" (${
                        isStellantis ? 'SECCI obbligatorio' : 'SECCI e Privacy obbligatori'
                      }).`}
            </span>
          </div>
        )}
      </section>

      {/* Section 01: Intestazione Pratica */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#0B1F42]">
            01. Intestazione Pratica &amp; Venditore
          </h2>
          <span className="text-xs text-slate-500">Dati di testata del documento</span>
        </div>

        <ClientTypeSelector
          value={
            form.tipologiaCliente === 'Società'
              ? 'AZIENDA'
              : form.tipologiaCliente === 'Ditta Individuale'
                ? 'DITTA_INDIVIDUALE'
                : 'PRIVATO'
          }
          aziendaLabel="Azienda / Società"
          onChange={(next) => {
            const mapped: IstruttoriaClientType =
              next === 'AZIENDA'
                ? 'Società'
                : next === 'DITTA_INDIVIDUALE'
                  ? 'Ditta Individuale'
                  : 'Privato';
            setForm((prev) => ({
              ...prev,
              tipologiaCliente: mapped,
            }));
          }}
        />

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          <div>
            <label className={labelCls}>Concessionaria</label>
            <select
              value={form.concessionaria}
              onChange={(e) => {
                const nextCompany = e.target.value as FinancingIstruttoriaData['concessionaria'];
                const allowedFinanziarie = FINANZIARIA_OPTIONS_BY_COMPANY[nextCompany] || [];
                setForm((prev) => {
                  const allowedBrands = getAllowedIstruttoriaBrands(nextCompany, prev.veicoloTipo);
                  const nextBrand = allowedBrands.includes(prev.veicoloMarca)
                    ? prev.veicoloMarca
                    : allowedBrands[0];
                  return {
                    ...prev,
                    concessionaria: nextCompany,
                    veicoloMarca: nextBrand,
                    veicoloMarcaAltro: nextBrand === 'ALTRO' ? prev.veicoloMarcaAltro : '',
                    societaFinanziaria: allowedFinanziarie.includes(prev.societaFinanziaria)
                      ? prev.societaFinanziaria
                      : '',
                    societaFinanziariaAltro: allowedFinanziarie.includes(prev.societaFinanziaria)
                      ? prev.societaFinanziariaAltro
                      : '',
                  };
                });
              }}
              className={fieldCls(false)}
            >
              {visibleDealershipOptions.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}>
              Data Pratica <span className="text-[#B00014]">*</span>
            </label>
            <input
              type="date"
              value={form.dataPratica}
              onChange={(e) => setForm((prev) => ({ ...prev, dataPratica: e.target.value }))}
              className={fieldCls(!form.dataPratica.trim())}
            />
          </div>

          <div>
            <label className={labelCls}>
              Venditore <span className="text-slate-400 font-normal">(Automatico)</span>
            </label>
            <input
              type="text"
              readOnly
              value={form.venditore}
              className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-[#0B1F42] font-semibold cursor-default outline-none"
            />
          </div>
        </div>
      </section>

      {/* Section 02: ANAGRAFICA SOCIETÀ + FIRMATARIO (if Società) OR RICHIEDENTE (if Privato / Ditta Individuale) */}
      {isSocieta ? (
        <>
          {/* Anagrafica Società */}
          <section className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#B00014]" />
                <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#0B1F42]">
                  02. Anagrafica Società
                </h2>
              </div>
              <span className="text-xs text-slate-500">Dati anagrafici e camerali della società</span>
            </div>

            {/* Row 1: Ragione Sociale + Tipo Società + Data Costituzione */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              <div className="md:col-span-6">
                <label className={labelCls}>
                  Ragione Sociale / Denominazione <span className="text-[#B00014]">*</span>
                </label>
                <input
                  type="text"
                  value={form.societa.ragioneSociale}
                  onChange={(e) => updateSocieta('ragioneSociale', e.target.value)}
                  placeholder="Es. MANIFATTURA TESSILE PRATESE"
                  className={fieldCls(!form.societa.ragioneSociale.trim(), 'uppercase')}
                />
              </div>
              <div className="md:col-span-3">
                <label className={labelCls}>Tipo di Società (Forma Giuridica)</label>
                <select
                  value={form.societa.tipoSocieta}
                  onChange={(e) =>
                    updateSocieta('tipoSocieta', e.target.value as IstruttoriaCompanyType)
                  }
                  className={fieldCls(false)}
                >
                  {COMPANY_TYPE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3">
                <label className={labelCls}>
                  Data di Costituzione <span className="text-[#B00014]">*</span>
                </label>
                <input
                  type="date"
                  value={form.societa.dataCostituzione}
                  onChange={(e) => updateSocieta('dataCostituzione', e.target.value)}
                  className={fieldCls(!form.societa.dataCostituzione.trim())}
                />
              </div>
            </div>

            {form.societa.tipoSocieta === 'Altro' && (
              <div className="max-w-sm">
                <label className={labelCls}>
                  Specifica Forma Giuridica <span className="text-[#B00014]">*</span>
                </label>
                <input
                  type="text"
                  value={form.societa.tipoSocietaAltro}
                  onChange={(e) => updateSocieta('tipoSocietaAltro', e.target.value)}
                  placeholder="Inserisci forma giuridica"
                  className={fieldCls(!form.societa.tipoSocietaAltro.trim(), 'uppercase')}
                />
              </div>
            )}

            {/* Row 2: P.IVA + Codice Fiscale + Telefono Azienda */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5">
              <div className="lg:col-span-4">
                <label className={labelCls}>
                  Partita IVA <span className="text-[#B00014]">*</span>
                </label>
                <input
                  type="text"
                  value={form.societa.partitaIva}
                  onChange={(e) =>
                    updateSocieta('partitaIva', e.target.value.replace(/[^\d]/g, '').slice(0, 11))
                  }
                  placeholder="11 cifre"
                  maxLength={11}
                  className={fieldCls(!form.societa.partitaIva.trim(), 'font-mono')}
                />
              </div>
              <div className="lg:col-span-4">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-[#0B1F42]">
                    Codice Fiscale Società <span className="text-[#B00014]">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => updateSocieta('codiceFiscale', form.societa.partitaIva)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B1F42] hover:text-[#B00014] cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    Copia P.IVA
                  </button>
                </div>
                <input
                  type="text"
                  value={form.societa.codiceFiscale}
                  onChange={(e) =>
                    updateSocieta('codiceFiscale', e.target.value.toUpperCase().slice(0, 16))
                  }
                  placeholder="Codice Fiscale"
                  maxLength={16}
                  className={fieldCls(!form.societa.codiceFiscale.trim(), 'font-mono uppercase')}
                />
              </div>
              <div className="lg:col-span-2">
                <label className={labelCls}>
                  Telefono Azienda <span className="text-[#B00014]">*</span>
                </label>
                <input
                  type="tel"
                  value={form.societa.telefonoAziendale}
                  onChange={(e) => updateSocieta('telefonoAziendale', e.target.value)}
                  placeholder="0574..."
                  className={fieldCls(!form.societa.telefonoAziendale.trim(), 'font-mono')}
                />
              </div>
              <div className="lg:col-span-2">
                <label className={labelCls}>
                  E-mail Aziendale / PEC
                </label>
                <input
                  type="email"
                  value={form.societa.email ?? ''}
                  onChange={(e) => updateSocieta('email', e.target.value.slice(0, 120))}
                  placeholder="info@azienda.it"
                  maxLength={120}
                  className={fieldCls(false)}
                />
              </div>
            </div>

            {/* Row 3: Dati Camerali Facoltativi (CCIAA + REA + ATECO) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 pt-3 border-t border-slate-100">
              <div className="lg:col-span-2">
                <label className={labelCls}>
                  Prov. CCIAA <span className="text-slate-400 font-normal">(opz.)</span>
                </label>
                <select
                  value={form.societa.provinciaCciaa}
                  onChange={(e) => updateSocieta('provinciaCciaa', e.target.value)}
                  className={fieldCls(false)}
                >
                  <option value="">--</option>
                  {ITALIAN_PROVINCES.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-4">
                <label className={labelCls}>
                  Numero Iscrizione REA{' '}
                  <span className="text-slate-400 font-normal">(opzionale)</span>
                </label>
                <input
                  type="text"
                  value={form.societa.numeroRea}
                  onChange={(e) => updateSocieta('numeroRea', e.target.value.toUpperCase())}
                  placeholder="Es. 512345"
                  className={fieldCls(false, 'font-mono uppercase')}
                />
              </div>
              <div className="lg:col-span-6">
                <label className={labelCls}>
                  Codice ATECO / Settore Attività{' '}
                  <span className="text-slate-400 font-normal">(opzionale)</span>
                </label>
                <input
                  type="text"
                  value={form.societa.codiceAteco}
                  onChange={(e) => updateSocieta('codiceAteco', e.target.value)}
                  placeholder="Es. 13.20 - Tessitura"
                  className={fieldCls(false, 'uppercase')}
                />
              </div>
            </div>
          </section>

          {/* Dati del Firmatario */}
          <section className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <FileSignature className="w-4 h-4 text-[#0B1F42]" />
                <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#0B1F42]">
                  02B. Dati del Firmatario (Legale Rappresentante)
                </h2>
              </div>
              <span className="text-xs text-slate-500">
                Soggetto autorizzato alla firma del finanziamento
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              <div className="md:col-span-3">
                <label className={labelCls}>Qualifica / Carica</label>
                <select
                  value={form.firmatario.qualifica}
                  onChange={(e) =>
                    updateFirmatario('qualifica', e.target.value as IstruttoriaSignatoryRole)
                  }
                  className={fieldCls(false)}
                >
                  {SIGNATORY_ROLE_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-4">
                <label className={labelCls}>
                  Cognome e Nome Firmatario <span className="text-[#B00014]">*</span>
                </label>
                <input
                  type="text"
                  value={form.firmatario.cognomeNome}
                  onChange={(e) => updateFirmatario('cognomeNome', e.target.value)}
                  placeholder="Es. ROSSI MARCO"
                  className={fieldCls(!form.firmatario.cognomeNome.trim(), 'uppercase')}
                />
              </div>
              <div className="md:col-span-3">
                <label className={labelCls}>
                  Codice Fiscale <span className="text-[#B00014]">*</span>
                </label>
                <input
                  type="text"
                  value={form.firmatario.codiceFiscale}
                  onChange={(e) =>
                    updateFirmatario('codiceFiscale', e.target.value.toUpperCase().slice(0, 16))
                  }
                  placeholder="16 caratteri"
                  maxLength={16}
                  className={fieldCls(!form.firmatario.codiceFiscale.trim(), 'font-mono uppercase')}
                />
              </div>
              <div className="md:col-span-2">
                <label className={labelCls}>
                  Cellulare <span className="text-[#B00014]">*</span>
                </label>
                <input
                  type="tel"
                  value={form.firmatario.cellulare}
                  onChange={(e) => updateFirmatario('cellulare', e.target.value)}
                  placeholder="Cellulare"
                  className={fieldCls(!form.firmatario.cellulare.trim(), 'font-mono')}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5">
              <div className="lg:col-span-3">
                <label className={labelCls}>
                  Nato a <span className="text-[#B00014]">*</span>
                </label>
                <input
                  type="text"
                  value={form.firmatario.natoA}
                  onChange={(e) => updateFirmatario('natoA', e.target.value)}
                  placeholder="Comune di nascita"
                  className={fieldCls(!form.firmatario.natoA.trim(), 'uppercase')}
                />
              </div>
              <div className="lg:col-span-2">
                <label className={labelCls}>
                  Prov. Nascita <span className="text-[#B00014]">*</span>
                </label>
                <select
                  value={form.firmatario.natoProv}
                  onChange={(e) => updateFirmatario('natoProv', e.target.value)}
                  className={fieldCls(!form.firmatario.natoProv.trim())}
                >
                  <option value="">--</option>
                  {ITALIAN_PROVINCES.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-2">
                <label className={labelCls}>
                  Data di Nascita <span className="text-[#B00014]">*</span>
                </label>
                <input
                  type="date"
                  value={form.firmatario.natoIl}
                  onChange={(e) => updateFirmatario('natoIl', e.target.value)}
                  className={fieldCls(!form.firmatario.natoIl.trim())}
                />
              </div>
              <div className="lg:col-span-2">
                <label className={labelCls}>Cittadinanza</label>
                <select
                  value={form.firmatario.cittadinanza}
                  onChange={(e) =>
                    updateFirmatario('cittadinanza', e.target.value as IstruttoriaCitizenship)
                  }
                  className={fieldCls(false)}
                >
                  {CITIZENSHIP_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
              {form.firmatario.cittadinanza === 'Altro' && (
                <div className="lg:col-span-3">
                  <label className={labelCls}>
                    Specifica Cittadinanza <span className="text-[#B00014]">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.firmatario.cittadinanzaAltro}
                    onChange={(e) => updateFirmatario('cittadinanzaAltro', e.target.value)}
                    placeholder="Paese"
                    className={fieldCls(!form.firmatario.cittadinanzaAltro.trim())}
                  />
                </div>
              )}
              <div className="lg:col-span-3">
                <label className={labelCls}>
                  E-mail Firmatario <span className="text-slate-400 font-normal">(opz.)</span>
                </label>
                <input
                  type="email"
                  value={form.firmatario.email ?? ''}
                  onChange={(e) => updateFirmatario('email', e.target.value.slice(0, 120))}
                  placeholder="firmatario@email.it"
                  maxLength={120}
                  className={fieldCls(false)}
                />
              </div>
            </div>

            {/* Residenza Firmatario */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5 pt-3 border-t border-slate-100">
              <div className="lg:col-span-5">
                <label className={labelCls}>
                  Residenza Firmatario — Via e Civico <span className="text-[#B00014]">*</span>
                </label>
                <input
                  type="text"
                  value={form.firmatario.residenzaVia}
                  onChange={(e) => updateFirmatario('residenzaVia', e.target.value)}
                  placeholder="Via e numero civico"
                  className={fieldCls(!form.firmatario.residenzaVia.trim(), 'uppercase')}
                />
              </div>
              <div className="lg:col-span-3">
                <label className={labelCls}>
                  Località <span className="text-[#B00014]">*</span>
                </label>
                <input
                  type="text"
                  value={form.firmatario.residenzaLocalita}
                  onChange={(e) => updateFirmatario('residenzaLocalita', e.target.value)}
                  placeholder="Città"
                  className={fieldCls(!form.firmatario.residenzaLocalita.trim(), 'uppercase')}
                />
              </div>
              <div className="lg:col-span-2">
                <label className={labelCls}>
                  Prov. <span className="text-[#B00014]">*</span>
                </label>
                <select
                  value={form.firmatario.residenzaProv}
                  onChange={(e) => updateFirmatario('residenzaProv', e.target.value)}
                  className={fieldCls(!form.firmatario.residenzaProv.trim())}
                >
                  <option value="">--</option>
                  {ITALIAN_PROVINCES.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                </select>
              </div>
              <div className="lg:col-span-2">
                <label className={labelCls}>
                  CAP <span className="text-[#B00014]">*</span>
                </label>
                <input
                  type="text"
                  value={form.firmatario.residenzaCap}
                  onChange={(e) =>
                    updateFirmatario(
                      'residenzaCap',
                      e.target.value.replace(/[^\d]/g, '').slice(0, 5)
                    )
                  }
                  placeholder="CAP"
                  maxLength={5}
                  className={fieldCls(!form.firmatario.residenzaCap.trim(), 'font-mono')}
                />
              </div>
            </div>

            {/* Documento Firmatario */}
            <div className="pt-3 border-t border-slate-100">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2.5">
                Documento d&apos;Identità · Firmatario
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5">
                <div className="lg:col-span-3">
                  <label className={labelCls}>Tipo Documento</label>
                  <select
                    value={form.firmatario.tipoDocumento}
                    onChange={(e) =>
                      updateFirmatario('tipoDocumento', e.target.value as IstruttoriaDocumentType)
                    }
                    className={fieldCls(false)}
                  >
                    {DOCUMENT_TYPE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="lg:col-span-2">
                  <label className={labelCls}>
                    Numero Documento <span className="text-[#B00014]">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.firmatario.numeroDocumento}
                    onChange={(e) =>
                      updateFirmatario('numeroDocumento', e.target.value.toUpperCase())
                    }
                    placeholder="Numero"
                    className={fieldCls(
                      !form.firmatario.numeroDocumento.trim(),
                      'font-mono uppercase'
                    )}
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className={labelCls}>
                    Rilasciato il <span className="text-[#B00014]">*</span>
                  </label>
                  <input
                    type="date"
                    value={form.firmatario.documentoRilasciatoIl}
                    onChange={(e) => updateFirmatario('documentoRilasciatoIl', e.target.value)}
                    className={fieldCls(!form.firmatario.documentoRilasciatoIl.trim())}
                  />
                </div>
                <div className="lg:col-span-3">
                  <label className={labelCls}>Ente di Rilascio</label>
                  <select
                    value={form.firmatario.documentoEnteRilascio}
                    onChange={(e) =>
                      updateFirmatario(
                        'documentoEnteRilascio',
                        e.target.value as IstruttoriaDocumentIssuer
                      )
                    }
                    className={fieldCls(false)}
                  >
                    {DOCUMENT_ISSUER_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="lg:col-span-2">
                  <label className={labelCls}>
                    Scadenza <span className="text-[#B00014]">*</span>
                  </label>
                  <input
                    type="date"
                    value={form.firmatario.documentoScadenza}
                    onChange={(e) => updateFirmatario('documentoScadenza', e.target.value)}
                    className={fieldCls(!form.firmatario.documentoScadenza.trim())}
                  />
                </div>
              </div>
              {form.firmatario.documentoEnteRilascio === 'ALTRO' && (
                <div className="mt-2.5 max-w-sm">
                  <label className={labelCls}>
                    Specifica Ente di Rilascio <span className="text-[#B00014]">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.firmatario.documentoEnteAltro}
                    onChange={(e) => updateFirmatario('documentoEnteAltro', e.target.value)}
                    placeholder="Ente di rilascio"
                    className={fieldCls(!form.firmatario.documentoEnteAltro.trim(), 'uppercase')}
                  />
                </div>
              )}
            </div>
          </section>
        </>
      ) : (
        <section className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <User className="w-4 h-4 text-[#B00014]" />
              <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#0B1F42]">
                02. Dati Richiedente ({form.tipologiaCliente})
              </h2>
            </div>
            <span className="text-xs text-slate-500">Intestatario del finanziamento</span>
          </div>

          <PersonFieldsSection
            title="Richiedente"
            person={form.richiedente}
            requirePiva={isDittaIndividuale}
            onChange={updateRichiedente}
          />
        </section>
      )}

      {/* Section 03: FIDEJUSSORE / GARANTE (Optional Toggle) */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-[#0B1F42]" />
            <div>
              <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#0B1F42]">
                03. Fidejussore / Garante
              </h2>
              <p className="text-xs text-slate-500">
                Opzionale — attiva solo se nella pratica è presente un garante.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2.5 text-xs font-bold text-[#0B1F42] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={form.hasGarante}
              onChange={(e) => setForm((prev) => ({ ...prev, hasGarante: e.target.checked }))}
              className="w-4 h-4 rounded border-slate-300 text-[#0B1F42] focus:ring-[#0B1F42]"
            />
            <span>Includi Fidejussore / Garante</span>
          </label>
        </div>

        {form.hasGarante ? (
          <div className="space-y-5">
            <div className="max-w-xs">
              <label className={labelCls}>Grado di Parentela / Rapporto</label>
              <select
                value={form.gradoParentelaGarante}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    gradoParentelaGarante: e.target.value as IstruttoriaGuarantorRelation,
                  }))
                }
                className={fieldCls(!form.gradoParentelaGarante)}
              >
                {GUARANTOR_RELATION_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>

            <PersonFieldsSection title="Garante" person={form.garante} onChange={updateGarante} />
          </div>
        ) : (
          <p className="text-xs text-slate-500">
            Nessun garante inserito: i campi Garante non sono richiesti per la stampa.
          </p>
        )}
      </section>

      {/* Section 04: VEICOLO ACQUISTATO */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <Car className="w-4 h-4 text-[#B00014]" />
            <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#0B1F42]">
              04. Veicolo Acquistato
            </h2>
          </div>
          <span className="text-xs text-slate-500">Marca, stato e dati identificativi</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5">
          <div className="lg:col-span-2">
            <label className={labelCls}>Marca</label>
            <select
              value={form.veicoloMarca}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  veicoloMarca: e.target.value as IstruttoriaVehicleBrand,
                }))
              }
              className={fieldCls(false)}
            >
              {visibleBrandOptions.map((brand) => (
                <option key={brand} value={brand}>
                  {brand}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label className={labelCls}>Tipologia Veicolo</label>
            <select
              value={form.veicoloTipo}
              onChange={(e) => {
                const nextTipo = e.target.value as IstruttoriaVehicleType;
                setForm((prev) => {
                  const allowedBrands = getAllowedIstruttoriaBrands(prev.concessionaria, nextTipo);
                  const nextBrand = allowedBrands.includes(prev.veicoloMarca)
                    ? prev.veicoloMarca
                    : allowedBrands[0];
                  return {
                    ...prev,
                    veicoloTipo: nextTipo,
                    veicoloMarca: nextBrand,
                    veicoloMarcaAltro: nextBrand === 'ALTRO' ? prev.veicoloMarcaAltro : '',
                  };
                });
              }}
              className={fieldCls(false)}
            >
              {VEHICLE_TYPE_OPTIONS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-4">
            <label className={labelCls}>
              Modello e Versione <span className="text-[#B00014]">*</span>
            </label>
            <input
              type="text"
              value={form.veicoloModelloVersione}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, veicoloModelloVersione: e.target.value }))
              }
              placeholder="Es. JEEP AVENGER ALTITUDE 1.2 Turbo 110cv Mhev"
              className={fieldCls(!form.veicoloModelloVersione.trim(), 'uppercase')}
            />
          </div>

          {form.veicoloTipo === 'NUOVO' ? (
            <>
              <div className="lg:col-span-2">
                <label className={labelCls}>
                  Codice MVS <span className="text-slate-400 font-normal">(opz.)</span>
                </label>
                <input
                  type="text"
                  value={form.veicoloCodiceMvs}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      veicoloCodiceMvs: e.target.value.toUpperCase(),
                    }))
                  }
                  placeholder="Codice MVS"
                  className={fieldCls(false, 'font-mono uppercase')}
                />
              </div>
              <div className="lg:col-span-2">
                <label className={labelCls}>
                  Telaio <span className="text-slate-400 font-normal">(opz.)</span>
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={form.veicoloTelaio || ''}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      veicoloTelaio: e.target.value.toUpperCase().replace(/\s+/g, '').slice(0, 20),
                    }))
                  }
                  placeholder="Nr. Telaio (opzionale)"
                  className={fieldCls(false, 'font-mono uppercase')}
                />
              </div>
            </>
          ) : (
            <>
              <div className="lg:col-span-2">
                <label className={labelCls}>
                  Targa <span className="text-[#B00014]">*</span>
                </label>
                <input
                  type="text"
                  value={form.veicoloTarga}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      veicoloTarga: e.target.value.toUpperCase().slice(0, 10),
                    }))
                  }
                  placeholder="HC528NB"
                  className={fieldCls(!form.veicoloTarga.trim(), 'font-mono uppercase')}
                />
              </div>
              <div className="lg:col-span-2">
                <label className={labelCls}>
                  Data Imm. <span className="text-[#B00014]">*</span>
                </label>
                <input
                  type="date"
                  value={form.veicoloDataImm}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, veicoloDataImm: e.target.value }))
                  }
                  className={fieldCls(!form.veicoloDataImm.trim())}
                />
              </div>
              <div className="sm:col-span-1 lg:col-span-6">
                <label className={labelCls}>
                  Codice MVS <span className="text-slate-400 font-normal">(opzionale)</span>
                </label>
                <input
                  type="text"
                  value={form.veicoloCodiceMvs}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      veicoloCodiceMvs: e.target.value.toUpperCase(),
                    }))
                  }
                  placeholder="Codice MVS (opzionale)"
                  className={fieldCls(false, 'font-mono uppercase')}
                />
              </div>
              <div className="sm:col-span-1 lg:col-span-6">
                <label className={labelCls}>
                  Telaio <span className="text-slate-400 font-normal">(opzionale)</span>
                </label>
                <input
                  type="text"
                  maxLength={20}
                  value={form.veicoloTelaio || ''}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      veicoloTelaio: e.target.value.toUpperCase().replace(/\s+/g, '').slice(0, 20),
                    }))
                  }
                  placeholder="Nr. Telaio / VIN (opzionale)"
                  className={fieldCls(false, 'font-mono uppercase')}
                />
              </div>
            </>
          )}
        </div>

        {form.veicoloMarca === 'ALTRO' && (
          <div className="max-w-xs">
            <label className={labelCls}>
              Specifica Marca <span className="text-[#B00014]">*</span>
            </label>
            <input
              type="text"
              value={form.veicoloMarcaAltro}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, veicoloMarcaAltro: e.target.value }))
              }
              placeholder="Es. BMW, Volkswagen..."
              className={fieldCls(!form.veicoloMarcaAltro.trim(), 'uppercase')}
            />
          </div>
        )}
      </section>

      {/* Section 05: MODALITÀ PAGAMENTO */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#0B1F42]" />
            <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#0B1F42]">
              05. Modalità di Pagamento
            </h2>
          </div>
          <span className="text-xs text-slate-500">Coordinate addebito SEPA / Bollettini</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3.5">
          <div className="lg:col-span-3">
            <label className={labelCls}>Modalità Pagamento</label>
            <select
              value={form.modalitaPagamento}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  modalitaPagamento: e.target.value as IstruttoriaPaymentMethod,
                }))
              }
              className={fieldCls(false)}
            >
              {PAYMENT_METHOD_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label className={labelCls}>
              Banca{' '}
              {form.modalitaPagamento === 'Sepa Rid Banca' && (
                <span className="text-[#B00014]">*</span>
              )}
            </label>
            <input
              type="text"
              value={form.banca}
              onChange={(e) => setForm((prev) => ({ ...prev, banca: e.target.value }))}
              placeholder="Es. Intesa Sanpaolo"
              className={fieldCls(
                form.modalitaPagamento === 'Sepa Rid Banca' && !form.banca.trim(),
                'uppercase'
              )}
            />
          </div>

          <div className="lg:col-span-3">
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-[#0B1F42]">
                Intestatario Conto{' '}
                {form.modalitaPagamento === 'Sepa Rid Banca' && (
                  <span className="text-[#B00014]">*</span>
                )}
              </label>
              <button
                type="button"
                onClick={() =>
                  setForm((prev) => ({
                    ...prev,
                    intestatarioConto: isSocieta
                      ? prev.societa.ragioneSociale
                      : prev.richiedente.cognomeNome,
                  }))
                }
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B1F42] hover:text-[#B00014] cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                {isSocieta ? 'Società' : 'Richiedente'}
              </button>
            </div>
            <input
              type="text"
              value={form.intestatarioConto}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, intestatarioConto: e.target.value }))
              }
              placeholder="Intestatario C/C"
              className={fieldCls(
                form.modalitaPagamento === 'Sepa Rid Banca' && !form.intestatarioConto.trim(),
                'uppercase'
              )}
            />
          </div>

          <div className="lg:col-span-3">
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-[#0B1F42]">
                IBAN (27 Caratteri){' '}
                {form.modalitaPagamento === 'Sepa Rid Banca' && (
                  <span className="text-[#B00014]">*</span>
                )}
              </label>
              <span
                className={`font-mono text-[11px] font-bold tabular-nums ${
                  cleanIban.length === 27
                    ? 'text-emerald-700'
                    : form.modalitaPagamento === 'Sepa Rid Banca'
                      ? 'text-amber-700'
                      : 'text-slate-400'
                }`}
              >
                {cleanIban.length}/27
              </span>
            </div>
            <input
              type="text"
              value={form.iban}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  iban: e.target.value.replace(/\s+/g, '').toUpperCase().slice(0, 27),
                }))
              }
              placeholder="IT00X0000000000000000000000"
              maxLength={27}
              className={fieldCls(
                form.modalitaPagamento === 'Sepa Rid Banca' && cleanIban.length !== 27,
                'font-mono uppercase'
              )}
            />
          </div>
        </div>
      </section>

      {/* Section 06: PROSPETTO FINANZIARIO */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#B00014]" />
            <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#0B1F42]">
              06. Prospetto Finanziario &amp; Codice Tariffa
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Società finanziaria e tutti gli importi sono obbligatori
          </span>
        </div>

        {/* Mandatory Financial Partner Selector (filtered by selected dealership) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pb-4 border-b border-slate-100">
          <div className="sm:col-span-2">
            <label className={labelCls}>
              Società Finanziaria ({form.concessionaria}) <span className="text-[#B00014]">*</span>
            </label>
            <select
              value={form.societaFinanziaria}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  societaFinanziaria: e.target.value,
                  societaFinanziariaAltro:
                    e.target.value === 'Altro' ? prev.societaFinanziariaAltro : '',
                }))
              }
              className={fieldCls(!form.societaFinanziaria.trim(), 'font-semibold')}
            >
              <option value="">-- Seleziona società finanziaria --</option>
              {(FINANZIARIA_OPTIONS_BY_COMPANY[form.concessionaria] || []).map((opt) => (
                <option key={opt} value={opt}>
                  {opt === 'Altro' ? 'Altro (specifica manualmente)' : opt}
                </option>
              ))}
            </select>
          </div>

          {form.societaFinanziaria === 'Altro' && (
            <div className="sm:col-span-2">
              <label className={labelCls}>
                Specifica Società Finanziaria <span className="text-[#B00014]">*</span>
              </label>
              <input
                type="text"
                value={form.societaFinanziariaAltro}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, societaFinanziariaAltro: e.target.value }))
                }
                placeholder="Inserisci il nome della società finanziaria"
                className={fieldCls(!form.societaFinanziariaAltro.trim())}
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className={labelCls}>
              Prezzo di Vendita (Tot. Fattura €) <span className="text-[#B00014]">*</span>
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={prezzoStr}
              onChange={(e) => {
                setPrezzoStr(e.target.value);
                setForm((prev) => ({
                  ...prev,
                  prezzoVendita: parseItalianNumber(e.target.value),
                }));
              }}
              placeholder="Es. 21500,00"
              className={fieldCls(form.prezzoVendita <= 0, 'font-mono tabular-nums')}
            />
            {form.prezzoVendita > 0 && (
              <div className="text-[11px] font-bold text-[#0B1F42] font-mono tabular-nums mt-1">
                {formatEuro(form.prezzoVendita)}
              </div>
            )}
          </div>

          <div>
            <label className={labelCls}>
              Importo da Finanziare (€) <span className="text-[#B00014]">*</span>
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={finanziatoStr}
              onChange={(e) => {
                setFinanziatoStr(e.target.value);
                setForm((prev) => ({
                  ...prev,
                  importoDaFinanziare: parseItalianNumber(e.target.value),
                }));
              }}
              placeholder="Es. 17920,00"
              className={fieldCls(form.importoDaFinanziare <= 0, 'font-mono tabular-nums')}
            />
            {form.importoDaFinanziare > 0 && (
              <div className="text-[11px] font-bold text-[#0B1F42] font-mono tabular-nums mt-1">
                {formatEuro(form.importoDaFinanziare)}
              </div>
            )}
          </div>

          <div>
            <label className={labelCls}>
              Spese Istruttoria (€) <span className="text-[#B00014]">*</span>
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={speseStr}
              onChange={(e) => {
                setSpeseStr(e.target.value);
                setForm((prev) => ({
                  ...prev,
                  speseIstruttoria: parseItalianNumber(e.target.value),
                }));
              }}
              placeholder="Es. 420,00"
              className={fieldCls(form.speseIstruttoria <= 0, 'font-mono tabular-nums')}
            />
            {form.speseIstruttoria > 0 && (
              <div className="text-[11px] font-semibold text-slate-600 font-mono tabular-nums mt-1">
                {formatEuro(form.speseIstruttoria)}
              </div>
            )}
          </div>

          <div>
            <label className={labelCls}>
              Nr. Rate <span className="text-[#B00014]">*</span>
            </label>
            <select
              value={rateSelect}
              onChange={(e) => {
                const v = e.target.value;
                setRateSelect(v);
                if (v !== 'ALTRO') {
                  setForm((prev) => ({ ...prev, numeroRate: v }));
                }
              }}
              className={fieldCls(!effectiveRate)}
            >
              {RATE_PLAN_OPTIONS.map((opt) => (
                <option key={opt} value={opt}>
                  {opt === 'ALTRO' ? 'Altro (inserisci manuale)' : opt}
                </option>
              ))}
            </select>
            {rateSelect === 'ALTRO' && (
              <input
                type="text"
                value={customRate}
                onChange={(e) => {
                  setCustomRate(e.target.value);
                  setForm((prev) => ({ ...prev, numeroRate: e.target.value }));
                }}
                placeholder="Es. 36+12 o 60"
                className={fieldCls(!customRate.trim(), 'mt-2 font-mono')}
              />
            )}
          </div>

          <div>
            <label className={labelCls}>
              Importo Rata (€) <span className="text-[#B00014]">*</span>
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={rataStr}
              onChange={(e) => {
                setRataStr(e.target.value);
                setForm((prev) => ({
                  ...prev,
                  importoRata: parseItalianNumber(e.target.value),
                }));
              }}
              placeholder="Es. 239,32"
              className={fieldCls(form.importoRata <= 0, 'font-mono tabular-nums')}
            />
            {form.importoRata > 0 && (
              <div className="text-[11px] font-bold text-[#0B1F42] font-mono tabular-nums mt-1">
                {formatEuro(form.importoRata)} / mese
              </div>
            )}
          </div>

          <div>
            <label className={labelCls}>
              T.A.N. % <span className="text-[#B00014]">*</span>
            </label>
            <input
              type="text"
              inputMode="decimal"
              value={tanStr}
              onChange={(e) => {
                setTanStr(e.target.value);
                setForm((prev) => ({
                  ...prev,
                  tanPercent: parseItalianNumber(e.target.value),
                }));
              }}
              placeholder="Es. 9,50"
              className={fieldCls(form.tanPercent <= 0, 'font-mono tabular-nums')}
            />
            {form.tanPercent > 0 && (
              <div className="text-[11px] font-semibold text-slate-600 font-mono tabular-nums mt-1">
                {form.tanPercent.toFixed(2).replace('.', ',')}%
              </div>
            )}
          </div>

          <div className="sm:col-span-2">
            <label className={labelCls}>
              Codice Tariffa <span className="text-[#B00014]">*</span>
            </label>
            <input
              type="text"
              value={form.codiceTariffa}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, codiceTariffa: e.target.value.toUpperCase() }))
              }
              placeholder="Es. BS-NCL00S"
              className={fieldCls(
                !form.codiceTariffa.trim(),
                'font-mono font-bold text-base tracking-wider uppercase'
              )}
            />
          </div>
        </div>

        {/* Bottom Step Actions: Salva / Salva e Invia + Carica Documenti Pratica */}
        <div className="pt-4 border-t border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="text-xs text-slate-600">
            {autoSendOnModify && savedApp ? (
              <span className="text-[#0B1F42] font-semibold">
                Pratica {savedApp.protocollo} · Salvando le modifiche parte subito l’invio a{' '}
                <strong className="text-[#B00014]">{targetEvaluatorsLabel}</strong>.
              </span>
            ) : savedApp ? (
              <span className="text-emerald-700 font-semibold">
                Pratica salvata ({savedApp.protocollo}) · Destinatario valutazione:{' '}
                <strong className="text-[#0B1F42]">{targetEvaluatorsLabel}</strong>.
              </span>
            ) : (
              <span>
                Salva la pratica per generare il protocollo e caricare le scansioni dei documenti
                richiesti.
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            {autoSendOnModify ? (
              <button
                type="button"
                onClick={handleSubmitForEvaluation}
                disabled={!canSubmitForEvaluation || savingPractice || submittingPractice}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#B00014] hover:bg-[#930011] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-extrabold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                {submittingPractice ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : canSubmitForEvaluation ? (
                  <Send className="w-4 h-4" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
                <span>Salva Modifiche e Invia subito</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleSavePractice(false)}
                disabled={savingPractice || submittingPractice}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#0B1F42] hover:bg-[#16356B] disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                {savingPractice ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{savedApp ? 'Salva Bozza' : 'Salva Pratica'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleOpenDocumentsUpload}
              disabled={savingPractice || submittingPractice}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <FolderUp className="w-4 h-4" />
              <span>
                Carica Documenti Pratica{totalUploadedDocs > 0 ? ` (${totalUploadedDocs})` : ''}
              </span>
            </button>
          </div>
        </div>
      </section>

      {/* Section 07: Caricamento Documenti Pratica (5 Categorie) + INVIA PER VALUTAZIONE PRATICA */}
      {(showDocsSection || savedApp) && (
        <section
          ref={docsSectionRef}
          className="bg-white border-2 border-[#0B1F42]/20 rounded-2xl p-5 sm:p-6 space-y-5 shadow-[0_2px_10px_rgba(11,31,66,0.06)]"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#0B1F42] flex items-center gap-2">
                <FolderUp className="w-4 h-4 text-[#B00014]" />
                <span>07. Carica Documenti Pratica</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Carica le scansioni o foto dei documenti suddivisi nelle 5 sezioni: Documenti
                Anagrafici, Documenti di Reddito, SECCI, Privacy (obbligatoria tranne Stellantis) e
                Altri Documenti.
              </p>
            </div>
            {savedApp && (
              <span className="font-mono text-xs font-bold text-[#0B1F42] bg-slate-100 px-3 py-1 rounded-lg border border-slate-200 self-start sm:self-auto">
                {savedApp.protocollo}
              </span>
            )}
          </div>

          <FinancingDocumentUploadPanel
            documents={documents}
            loadingDocs={loadingDocs}
            readOnly={false}
            societaFinanziaria={form.societaFinanziaria}
            societaFinanziariaAltro={form.societaFinanziariaAltro}
            requirePrivacy={requirePrivacyForSubmit}
            lockedReason={
              !savedApp
                ? 'Salva prima la pratica cliccando su "Salva Pratica" per abilitare il caricamento dei documenti.'
                : undefined
            }
            onUploadFile={handleUploadDocFile}
            onDeleteDocument={handleDeleteDocFile}
          />

          {/* Conditional INVIA PER VALUTAZIONE PRATICA Strip */}
          {savedApp && hasRequiredDocsForSubmit ? (
            <div className="pt-4 border-t border-slate-200 bg-emerald-50/60 -mx-5 sm:-mx-6 -mb-5 sm:-mb-6 px-5 sm:px-6 py-5 rounded-b-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="font-display text-sm font-extrabold text-[#0B1F42]">
                  Pratica {savedApp.protocollo} con {totalUploadedDocs}{' '}
                  {totalUploadedDocs === 1 ? 'documento allegato' : 'documenti allegati'}
                  {hasSecciDoc && hasPrivacyDoc
                    ? ' (SECCI e Privacy caricati)'
                    : hasSecciDoc
                      ? ' (SECCI caricato)'
                      : ''}
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  Destinatario valutazione ({form.concessionaria}):{' '}
                  <strong className="text-[#0B1F42]">{targetEvaluatorsLabel}</strong>.
                  {!isFormComplete && (
                    <span className="block text-amber-800 font-semibold mt-1">
                      Nota: completa i {missingFields.length} campi obbligatori mancanti per
                      sbloccare l’invio.
                    </span>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={handleSubmitForEvaluation}
                disabled={!canSubmitForEvaluation || submittingPractice || savingPractice}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-[#B00014] hover:bg-[#930011] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-extrabold tracking-wide rounded-xl shadow-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                {submittingPractice ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : canSubmitForEvaluation ? (
                  <Send className="w-4 h-4" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
                <span>
                  {autoSendOnModify
                    ? 'SALVA MODIFICHE E INVIA SUBITO'
                    : 'INVIA PER VALUTAZIONE PRATICA'}
                </span>
              </button>
            </div>
          ) : savedApp && totalUploadedDocs > 0 && missingMandatoryDocLabels.length > 0 ? (
            <div className="pt-4 border-t border-amber-200 bg-amber-50/90 -mx-5 sm:-mx-6 -mb-5 sm:-mb-6 px-5 sm:px-6 py-4 rounded-b-2xl flex items-start gap-2.5 text-xs text-amber-950">
              <Lock className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
              <span>
                <strong className="text-[#B00014]">
                  {missingMandatoryDocLabels.length > 1
                    ? 'Documenti obbligatori mancanti (SECCI e Privacy):'
                    : `${missingMandatoryDocLabels[0]} obbligatorio mancante:`}
                </strong>{' '}
                carica{' '}
                {missingMandatoryDocLabels.length > 1
                  ? 'i documenti nelle sezioni '
                  : 'il documento nella sezione '}
                <strong>{missingMandatoryDocLabels.join(' e ')}</strong> per attivare il pulsante{' '}
                <strong>INVIA PER VALUTAZIONE PRATICA</strong>.
              </span>
            </div>
          ) : (
            <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>
                Il pulsante <strong>INVIA PER VALUTAZIONE PRATICA</strong> apparirà automaticamente
                non appena avrai salvato la pratica e caricato i documenti necessari (inclusi{' '}
                <strong className="text-[#B00014]">
                  {isStellantis
                    ? 'SECCI obbligatorio'
                    : 'SECCI e Privacy obbligatori (Privacy non richiesta per Stellantis)'}
                </strong>
                ).
              </span>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
