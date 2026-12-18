import type { FinanziariaKey } from '../components/BrandLogos';
import type {
  PrivacyClientScope,
  PrivacyCompanyScope,
  PrivacyFinanziariaProviderId,
} from '../types';

export interface PrivacyProviderConfig {
  id: PrivacyFinanziariaProviderId;
  name: string;
  shortName: string;
  subtitle: string;
  logoKey: FinanziariaKey;
  accentHex: string;
  mandatoryForIstruttoria: boolean;
  requirementNote: string;
  description: string;
}

export const ALL_PRIVACY_PROVIDER_IDS: PrivacyFinanziariaProviderId[] = [
  'deutsche_bank',
  'avvera',
  'findomestic',
  'santander',
  'ca_autobank',
  'agos',
  'compass',
  'stellantis_fs',
];

export const PRIVACY_CLIENT_SCOPE_LABELS: Record<PrivacyClientScope, string> = {
  TUTTI: 'Privati & Aziende',
  PRIVATO: 'Solo Privato',
  AZIENDA: 'Solo Azienda / P.IVA',
};

export const PRIVACY_COMPANY_SCOPE_LABELS: Record<PrivacyCompanyScope, string> = {
  TUTTE: 'Tutte le Aziende (Palmucci & Nuova 4M)',
  PALMUCCI_SPA: 'Dott. M. Palmucci S.p.A.',
  NUOVA_4M_SRL: 'Nuova 4M S.r.l.',
};

export const PRIVACY_PROVIDERS_CATALOG: PrivacyProviderConfig[] = [
  {
    id: 'deutsche_bank',
    name: 'Deutsche Bank · db easy',
    shortName: 'Deutsche Bank',
    subtitle: 'Informativa Privacy & Consensi Finanziamento Auto db easy',
    logoKey: 'deutsche-bank',
    accentHex: '#0018A8',
    mandatoryForIstruttoria: true,
    requirementNote: 'Privacy obbligatoria da far firmare al cliente e allegare in Gestione Finanziamenti.',
    description:
      'Moduli informativa e consenso al trattamento dei dati personali per pratiche di finanziamento finalizzato auto Deutsche Bank (db easy).',
  },
  {
    id: 'avvera',
    name: 'Avvera · Gruppo Credem',
    shortName: 'Avvera',
    subtitle: 'Informativa Privacy & Consensi Finanziamenti Auto Avvera',
    logoKey: 'avvera',
    accentHex: '#006847',
    mandatoryForIstruttoria: true,
    requirementNote: 'Privacy obbligatoria da far firmare al cliente e allegare in Gestione Finanziamenti.',
    description:
      'Moduli informativa privacy e consensi obbligatori per istruttorie di finanziamento auto Avvera (Gruppo Credem).',
  },
  {
    id: 'findomestic',
    name: 'Findomestic · Gruppo BNP Paribas',
    shortName: 'Findomestic',
    subtitle: 'Informativa Privacy & Consensi Findomestic Banca',
    logoKey: 'findomestic',
    accentHex: '#008B5E',
    mandatoryForIstruttoria: true,
    requirementNote: 'Privacy obbligatoria da far firmare al cliente e allegare in Gestione Finanziamenti.',
    description:
      'Moduli privacy e consensi trattamento dati aggiornati per pratiche Findomestic Banca (Privati, Ditte Individuali e Società).',
  },
  {
    id: 'santander',
    name: 'Santander Consumer Bank',
    shortName: 'Santander',
    subtitle: 'Informativa Privacy & Consensi Santander Consumer Bank',
    logoKey: 'santander',
    accentHex: '#EC0000',
    mandatoryForIstruttoria: true,
    requirementNote: 'Privacy obbligatoria da far firmare al cliente e allegare in Gestione Finanziamenti.',
    description:
      'Moduli privacy aggiornati per finanziamenti auto Santander Consumer Bank su Dott. M. Palmucci S.p.A. e Nuova 4M S.r.l.',
  },
  {
    id: 'ca_autobank',
    name: 'CA Auto Bank',
    shortName: 'CA Auto Bank',
    subtitle: 'Informativa Privacy & Consensi CA Auto Bank (ex FCA Bank)',
    logoKey: 'ca-autobank',
    accentHex: '#006E7F',
    mandatoryForIstruttoria: true,
    requirementNote: 'Privacy obbligatoria da far firmare al cliente e allegare in Gestione Finanziamenti.',
    description:
      'Moduli informativa privacy aggiornati per finanziamenti e leasing CA Auto Bank (Nuova 4M S.r.l. e Gruppo Palmucci).',
  },
  {
    id: 'agos',
    name: 'Agos',
    shortName: 'Agos',
    subtitle: 'Informativa Privacy & Consensi Agos Ducato',
    logoKey: 'agos',
    accentHex: '#007A3D',
    mandatoryForIstruttoria: true,
    requirementNote: 'Privacy obbligatoria da far firmare al cliente e allegare in Gestione Finanziamenti.',
    description:
      'Moduli informativa privacy e consensi al trattamento dati aggiornati per pratiche di finanziamento Agos.',
  },
  {
    id: 'compass',
    name: 'Compass',
    shortName: 'Compass',
    subtitle: 'Informativa Privacy & Consensi Compass Banca',
    logoKey: 'compass',
    accentHex: '#E37222',
    mandatoryForIstruttoria: true,
    requirementNote: 'Privacy obbligatoria da far firmare al cliente e allegare in Gestione Finanziamenti.',
    description:
      'Moduli informativa privacy e consensi trattamento dati aggiornati per finanziamenti Compass Banca.',
  },
  {
    id: 'stellantis_fs',
    name: 'Stellantis Financial Services',
    shortName: 'Stellantis F.S.',
    subtitle: 'Moduli Privacy & Integrativi Stellantis Financial Services',
    logoKey: 'stellantis',
    accentHex: '#1D428A',
    mandatoryForIstruttoria: false,
    requirementNote:
      'Per Stellantis la privacy standard è normalmente inclusa nella contrattualistica; sezione disponibile per eventuali moduli aggiornati o integrativi.',
    description:
      'Spazio dedicato a eventuali informative privacy o moduli integrativi Stellantis Financial Services da consegnare al cliente.',
  },
];
