import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calculator,
  Car,
  Check,
  CheckCircle2,
  CreditCard,
  Loader2,
  Plus,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  canBackOfficeRoleHandleCompany,
  RIEPILOGO_USATO_NUOVA_4M_BACKUP_CERTIFIER_EMAIL,
  RIEPILOGO_USATO_NUOVA_4M_PRIMARY_CERTIFIER_EMAIL,
  RIEPILOGO_USATO_PALMUCCI_CERTIFIER_EMAIL,
} from '../../constants/packages';
import { getCompanyFinanziarie } from '../../constants/riepilogoScontiCatalog';
import {
  computeRiepilogoUsatoTotals,
  computeUsatoPolicyMargin,
  createDefaultUsatoDetails,
  createDiscountSummary,
  formatRiepilogoTimestamp,
  getBackOfficeTeamLabel,
  getEffectiveUsatoAltreSpese,
  getEffectiveUsatoPolicies,
  isDigitalCertificationEnabledForCompany,
  societaToCompany,
} from '../../services/riepilogoScontiService';
import type {
  ClientEntityType,
  DiscountSummaryDoc,
  RiepilogoFinanziamentoType,
  RiepilogoPagamentoType,
  RiepilogoScontiCatalogDoc,
  RiepilogoScontiCompany,
  RiepilogoScontiData,
  RiepilogoScontiUsatoDetails,
  RiepilogoUsatoExtraCostItem,
  RiepilogoUsatoPolicyItem,
  RiepilogoUsatoServiceRow,
  UserProfileDoc,
} from '../../types';
import { formatEuro } from '../../utils/currency';
import {
  FINANZIAMENTO_TYPE_LABELS,
  RIEPILOGO_PRESENTAZIONE_FIXED_COST,
} from '../../utils/riepilogoScontiPdfGenerator';
import { ClientTypeSelector } from '../ClientTypeSelector';

interface RiepilogoScontiUsatoFormProps {
  userProfile: UserProfileDoc;
  catalog: RiepilogoScontiCatalogDoc;
  onBack: () => void;
  mode?: 'create' | 'back_office_edit' | 'seller_fix';
  initialSummary?: DiscountSummaryDoc | null;
  backLabel?: string;
  onCreated?: (saved: DiscountSummaryDoc) => void;
  onBackOfficeSave?: (
    updatedData: RiepilogoScontiData,
    editNotes: string,
    sendDirectlyToCertifier: boolean
  ) => Promise<void>;
  onSellerFixSave?: (updatedData: RiepilogoScontiData) => Promise<void>;
}

const COMPANY_OPTIONS: Array<{
  value: RiepilogoScontiCompany;
  shortLabel: string;
  subtitle: string;
}> = [
  {
    value: 'Dott. M. Palmucci S.p.A.',
    shortLabel: 'Dott. M. Palmucci S.p.A.',
    subtitle: 'Certificazione Usato: Stefano Palmucci',
  },
  {
    value: 'Nuova 4M S.r.l.',
    shortLabel: 'Nuova 4M S.r.l.',
    subtitle: 'Maurizio Muffi + Massimiliano Parenti (anche in assenza di M. Muffi)',
  },
  {
    value: 'Palmucci S.r.l.',
    shortLabel: 'Palmucci S.r.l.',
    subtitle: 'Certificazione Usato: Stefano Palmucci',
  },
];

const TIPO_USATO_PRESETS = ['STOCK LOCATOR', 'IMPERDIBILE', 'USATO'];

type CostAmountKey =
  | 'volture'
  | 'ripristinoCarrozzeria'
  | 'ripristinoOfficina'
  | 'revisione'
  | 'kitPreconsegna'
  | 'speseTrasporto'
  | 'minivoltureRottamazione'
  | 'costoAcquistoVettura';

type CostDescKey =
  | 'voltureDesc'
  | 'ripristinoCarrozzeriaDesc'
  | 'ripristinoOfficinaDesc'
  | 'revisioneDesc'
  | 'kitPreconsegnaDesc'
  | 'speseTrasportoDesc'
  | 'minivoltureRottamazioneDesc'
  | 'costoAcquistoVetturaDesc';

const COST_ROWS_CONFIG: Array<{
  amountKey: CostAmountKey;
  descKey: CostDescKey;
  label: string;
  placeholderDesc: string;
}> = [
  {
    amountKey: 'costoAcquistoVettura',
    descKey: 'costoAcquistoVetturaDesc',
    label: 'Costo Acquisto Vettura Venduta',
    placeholderDesc: 'Es. Stock locator / ritiro / fattura acquisto...',
  },
  {
    amountKey: 'volture',
    descKey: 'voltureDesc',
    label: 'Volture',
    placeholderDesc: 'Es. Voltura passaggio proprietà...',
  },
  {
    amountKey: 'ripristinoCarrozzeria',
    descKey: 'ripristinoCarrozzeriaDesc',
    label: 'Ripristino Carrozzeria',
    placeholderDesc: 'Es. Paraurti, lucidatura, verniciatura...',
  },
  {
    amountKey: 'ripristinoOfficina',
    descKey: 'ripristinoOfficinaDesc',
    label: 'Ripristino Officina',
    placeholderDesc: 'Es. Tagliando, freni, pneumatici...',
  },
  {
    amountKey: 'revisione',
    descKey: 'revisioneDesc',
    label: 'Revisione',
    placeholderDesc: 'Es. Revisione ministeriale...',
  },
  {
    amountKey: 'kitPreconsegna',
    descKey: 'kitPreconsegnaDesc',
    label: 'Kit Preconsegna',
    placeholderDesc: 'Es. Lavaggio, igienizzazione, tappetini...',
  },
  {
    amountKey: 'speseTrasporto',
    descKey: 'speseTrasportoDesc',
    label: 'Spese Trasporto',
    placeholderDesc: 'Es. Bisarca / trasferimento...',
  },
  {
    amountKey: 'minivoltureRottamazione',
    descKey: 'minivoltureRottamazioneDesc',
    label: 'Minivolture / Rottamazione',
    placeholderDesc: 'Es. Minivoltura permuta o demolizione...',
  },
];

function extractPopulatedCostKeys(details?: RiepilogoScontiUsatoDetails): CostAmountKey[] {
  if (!details) return [];
  return COST_ROWS_CONFIG.filter(
    (row) =>
      (Number(details[row.amountKey]) || 0) > 0 ||
      String(details[row.descKey] || '').trim() !== ''
  ).map((row) => row.amountKey);
}

const DURATA_MESI_OPTIONS = ['12', '24', '36', '48', '60'];

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

function parseItalianCurrency(raw: string): number {
  if (!raw) return 0;
  let cleaned = raw.replace(/[^0-9,.-]/g, '').trim();
  if (!cleaned) return 0;
  if (cleaned.includes('.') && cleaned.includes(',')) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else {
    cleaned = cleaned.replace(',', '.');
  }
  const num = parseFloat(cleaned);
  return Number.isFinite(num) ? num : 0;
}

function formatEuroInput(value: number): string {
  if (!Number.isFinite(value) || value === 0) return '';
  const sign = value < 0 ? '-' : '';
  return `${sign}${formatEuro(Math.abs(value))}`;
}

interface CurrencyInputProps {
  value: number;
  onChange: (next: number) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}

const CurrencyInput: React.FC<CurrencyInputProps> = ({
  value,
  onChange,
  disabled,
  placeholder = '€ 0,00',
  className = '',
  ariaLabel,
}) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState('');

  const displayValue = focused ? draft : formatEuroInput(value);

  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      disabled={disabled}
      value={displayValue}
      placeholder={placeholder}
      onFocus={() => {
        setFocused(true);
        setDraft(value ? String(value).replace('.', ',') : '');
      }}
      onChange={(e) => {
        setDraft(e.target.value);
        onChange(parseItalianCurrency(e.target.value));
      }}
      onBlur={() => {
        setFocused(false);
        onChange(parseItalianCurrency(draft));
      }}
      className={`w-full rounded-lg border px-3 py-2 text-right font-mono tabular-nums text-sm font-semibold transition-colors outline-none ${
        disabled
          ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
          : 'bg-white text-slate-900 border-slate-300 focus:border-[#0B1F42] focus:ring-2 focus:ring-[#0B1F42]/15'
      } ${className}`}
    />
  );
};

function createInitialUsatoFormData(sellerName: string): RiepilogoScontiData {
  return {
    societa: 'Dott. M. Palmucci S.p.A.',
    tipoVettura: 'USATO',
    tipoPagamento: 'CONTANTI',
    tipoCliente: 'PRIVATO',
    clienteCognome: '',
    clienteNome: '',
    marca: '',
    dataContratto: new Date().toISOString().slice(0, 10),
    modello: '',
    allestimento: '',
    telaio: '',
    venditore: sellerName,
    prezzoLinkFiat: 0,
    listinoKmZero: 0,
    scontoKmZero: 0,
    rottamazione: false,
    fonteQuotazione: '',
    usatoVgf: false,
    permutaLordo: 0,
    detrIva40: false,
    permutaNetto: 0,
    percScontoStandard: 0,
    codiceScontoConcessionaria: '',
    scontiExtra: [],
    incentivi: [],
    moparDescrizione: '',
    moparDurataMesi: '',
    moparImporto: 0,
    officinaDescrizione: '',
    officinaDurataMesi: '',
    officinaImporto: 0,
    polizzeInsidea: [],
    flexyPrimoCanoneOmaggio: false,
    tipoFinanziamento: '',
    fidMarca: '',
    fidModello: '',
    fidMotore: '',
    fidDurata: '',
    fidKm: '',
    fidVgf: 0,
    societaFinanziaria: '',
    gruppoServizi: '',
    serviziCompresi: [],
    finImporto: 0,
    finRate: '',
    finImportoRata: 0,
    finTasso: 0,
    finMonteInteressi: 0,
    finUtile: 0,
    totaleEffettivo: 0,
    hasMediazione: false,
    mediazioneNomeSalonista: '',
    mediazioneCosto: 0,
    hasPresentazione: false,
    presentazioneNome: '',
    presentazioneCosto: 0,
    usatoDetails: createDefaultUsatoDetails(),
  };
}

function hydrateInitialSummary(
  summary: DiscountSummaryDoc,
  fallbackSeller: string
): RiepilogoScontiData {
  const base = createInitialUsatoFormData(summary.sellerName || fallbackSeller);
  const p = summary.payload;
  const migratedPolicies = getEffectiveUsatoPolicies(p.usatoDetails);
  const migratedAltreSpese = getEffectiveUsatoAltreSpese(p.usatoDetails);
  const mergedUsato: RiepilogoScontiUsatoDetails = {
    ...createDefaultUsatoDetails(),
    ...(p.usatoDetails || {}),
    altreSpeseList: migratedAltreSpese,
    estensioneGaranzia: {
      ...createDefaultUsatoDetails().estensioneGaranzia,
      ...(p.usatoDetails?.estensioneGaranzia || {}),
    },
    pacchettiInsidea: {
      ...createDefaultUsatoDetails().pacchettiInsidea,
      ...(p.usatoDetails?.pacchettiInsidea || {}),
    },
    polizzePacchetti: migratedPolicies,
    polizzaInsidea: {
      ...createDefaultUsatoDetails().polizzaInsidea,
      ...(p.usatoDetails?.polizzaInsidea || {}),
    },
  };
  return {
    ...base,
    ...p,
    tipoVettura: 'USATO',
    tipoCliente: summary.tipoCliente ?? p.tipoCliente ?? 'PRIVATO',
    venditore: summary.sellerName || p.venditore || fallbackSeller,
    hasMediazione: Boolean(p.hasMediazione),
    mediazioneNomeSalonista: p.mediazioneNomeSalonista ?? '',
    mediazioneCosto: Number(p.mediazioneCosto) || 0,
    hasPresentazione: Boolean(p.hasPresentazione),
    presentazioneNome: p.presentazioneNome ?? '',
    presentazioneCosto: p.hasPresentazione ? RIEPILOGO_PRESENTAZIONE_FIXED_COST : 0,
    usatoDetails: mergedUsato,
  };
}

export const RiepilogoScontiUsatoForm: React.FC<RiepilogoScontiUsatoFormProps> = ({
  userProfile,
  catalog,
  onBack,
  mode = 'create',
  initialSummary = null,
  backLabel,
  onCreated,
  onBackOfficeSave,
  onSellerFixSave,
}) => {
  const isBackOfficeEdit = mode === 'back_office_edit';
  const isSellerFix = mode === 'seller_fix';
  const sellerName =
    initialSummary?.sellerName ||
    userProfile.displayName?.trim() ||
    userProfile.email?.trim() ||
    'Venditore';

  const [data, setData] = useState<RiepilogoScontiData>(() =>
    initialSummary
      ? hydrateInitialSummary(initialSummary, sellerName)
      : createInitialUsatoFormData(sellerName)
  );
  const [backOfficeEditNotes, setBackOfficeEditNotes] = useState(
    initialSummary?.backOfficeEditNotes || ''
  );
  const [visibleCostKeys, setVisibleCostKeys] = useState<CostAmountKey[]>(() =>
    initialSummary ? extractPopulatedCostKeys(initialSummary.payload.usatoDetails) : []
  );
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const u = data.usatoDetails ?? createDefaultUsatoDetails();
  const isUnlocked = data.tipoPagamento !== '';
  const isFinanziato = data.tipoPagamento === 'FINANZIATO';

  const totals = useMemo(() => computeRiepilogoUsatoTotals(data), [data]);
  const finanziariaOptions = useMemo(
    () => getCompanyFinanziarie(catalog, data.societa),
    [catalog, data.societa]
  );

  const isFidelizzante = data.tipoFinanziamento === 'FIDELIZZANTE';
  const fidelizzanteComplete =
    !isFidelizzante ||
    (data.fidMarca.trim() !== '' &&
      data.fidModello.trim() !== '' &&
      data.fidMotore.trim() !== '' &&
      data.fidDurata.trim() !== '' &&
      data.fidKm.trim() !== '');
  const finanziariaUnlocked = data.tipoFinanziamento !== '' && fidelizzanteComplete;
  const gruppoServiziUnlocked = finanziariaUnlocked && data.societaFinanziaria !== '';
  const activeServiceGroup = useMemo(
    () => catalog.serviceGroups.find((g) => g.id === data.gruppoServizi) || null,
    [catalog.serviceGroups, data.gruppoServizi]
  );
  const selectedServiziSet = useMemo(
    () => new Set(data.serviziCompresi.map((s) => s.servizio)),
    [data.serviziCompresi]
  );

  const updateField = <K extends keyof RiepilogoScontiData>(
    key: K,
    value: RiepilogoScontiData[K]
  ) => {
    setData((prev) => ({ ...prev, [key]: value }));
  };

  const updateUsatoField = <K extends keyof RiepilogoScontiUsatoDetails>(
    key: K,
    value: RiepilogoScontiUsatoDetails[K]
  ) => {
    setData((prev) => ({
      ...prev,
      usatoDetails: {
        ...(prev.usatoDetails ?? createDefaultUsatoDetails()),
        [key]: value,
      },
    }));
  };

  const updateServiceRow = (
    key: 'estensioneGaranzia' | 'pacchettiInsidea',
    patch: Partial<RiepilogoUsatoServiceRow>
  ) => {
    setData((prev) => {
      const currentDetails = prev.usatoDetails ?? createDefaultUsatoDetails();
      const nextRow: RiepilogoUsatoServiceRow = {
        ...currentDetails[key],
        ...patch,
      };
      return {
        ...prev,
        usatoDetails: {
          ...currentDetails,
          [key]: nextRow,
        },
      };
    });
  };

  const usatoPolicies: RiepilogoUsatoPolicyItem[] = getEffectiveUsatoPolicies(u);

  const handleAddUsatoPolicy = () => {
    setData((prev) => {
      const currentDetails = prev.usatoDetails ?? createDefaultUsatoDetails();
      const currentList = getEffectiveUsatoPolicies(currentDetails);
      if (currentList.length >= 15) return prev;
      const nextList: RiepilogoUsatoPolicyItem[] = [
        ...currentList,
        {
          id: makeId(),
          pacchetto: '',
          durataMesi: '',
          costo: 0,
          vendita: 0,
        },
      ];
      return {
        ...prev,
        usatoDetails: {
          ...currentDetails,
          polizzePacchetti: nextList,
        },
      };
    });
  };

  const handleUpdateUsatoPolicy = (id: string, patch: Partial<RiepilogoUsatoPolicyItem>) => {
    setData((prev) => {
      const currentDetails = prev.usatoDetails ?? createDefaultUsatoDetails();
      const currentList = getEffectiveUsatoPolicies(currentDetails);
      const nextList = currentList.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      );
      return {
        ...prev,
        usatoDetails: {
          ...currentDetails,
          polizzePacchetti: nextList,
        },
      };
    });
  };

  const handleRemoveUsatoPolicy = (id: string) => {
    setData((prev) => {
      const currentDetails = prev.usatoDetails ?? createDefaultUsatoDetails();
      const currentList = getEffectiveUsatoPolicies(currentDetails);
      const nextList = currentList.filter((item) => item.id !== id);
      return {
        ...prev,
        usatoDetails: {
          ...currentDetails,
          polizzePacchetti: nextList,
        },
      };
    });
  };

  const handleClientTypeChange = (nextType: ClientEntityType) => {
    setData((prev) => ({
      ...prev,
      tipoCliente: nextType,
      clienteNome: nextType === 'AZIENDA' ? '' : prev.clienteNome,
    }));
  };

  const usatoAltreSpese: RiepilogoUsatoExtraCostItem[] = getEffectiveUsatoAltreSpese(u);

  const syncAltreSpeseDetails = (
    currentDetails: RiepilogoScontiUsatoDetails,
    nextList: RiepilogoUsatoExtraCostItem[]
  ): RiepilogoScontiUsatoDetails => {
    const total =
      Math.round(
        nextList.reduce(
          (acc, item) => acc + (Number.isFinite(item.importo) ? Math.max(0, item.importo) : 0),
          0
        ) * 100
      ) / 100;
    const desc = nextList
      .map((item) => item.descrizione.trim())
      .filter(Boolean)
      .join(' · ')
      .slice(0, 140);
    return {
      ...currentDetails,
      altreSpeseList: nextList,
      altreSpeseVarie: total,
      altreSpeseVarieDesc: desc,
    };
  };

  const handleAddAltreSpeseItem = () => {
    setData((prev) => {
      const currentDetails = prev.usatoDetails ?? createDefaultUsatoDetails();
      const currentList = getEffectiveUsatoAltreSpese(currentDetails);
      if (currentList.length >= 20) return prev;
      const nextList: RiepilogoUsatoExtraCostItem[] = [
        ...currentList,
        {
          id: makeId(),
          descrizione: '',
          importo: 0,
        },
      ];
      return {
        ...prev,
        usatoDetails: syncAltreSpeseDetails(currentDetails, nextList),
      };
    });
  };

  const handleUpdateAltreSpeseItem = (
    id: string,
    patch: Partial<RiepilogoUsatoExtraCostItem>
  ) => {
    setData((prev) => {
      const currentDetails = prev.usatoDetails ?? createDefaultUsatoDetails();
      const currentList = getEffectiveUsatoAltreSpese(currentDetails);
      const nextList = currentList.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      );
      return {
        ...prev,
        usatoDetails: syncAltreSpeseDetails(currentDetails, nextList),
      };
    });
  };

  const handleRemoveAltreSpeseItem = (id: string) => {
    setData((prev) => {
      const currentDetails = prev.usatoDetails ?? createDefaultUsatoDetails();
      const currentList = getEffectiveUsatoAltreSpese(currentDetails);
      const nextList = currentList.filter((item) => item.id !== id);
      return {
        ...prev,
        usatoDetails: syncAltreSpeseDetails(currentDetails, nextList),
      };
    });
  };

  const handleAddCostRow = (key: CostAmountKey | 'altreSpeseVarie') => {
    if (!key) return;
    if (key === 'altreSpeseVarie') {
      handleAddAltreSpeseItem();
      return;
    }
    setVisibleCostKeys((prev) => (prev.includes(key) ? prev : [...prev, key]));
  };

  const handleRemoveCostRow = (amountKey: CostAmountKey, descKey: CostDescKey) => {
    setVisibleCostKeys((prev) => prev.filter((k) => k !== amountKey));
    setData((prev) => ({
      ...prev,
      usatoDetails: {
        ...(prev.usatoDetails ?? createDefaultUsatoDetails()),
        [amountKey]: 0,
        [descKey]: '',
      },
    }));
  };

  const handleSelectCompany = (societa: RiepilogoScontiCompany) => {
    setData((prev) => {
      const allowedFin = getCompanyFinanziarie(catalog, societa);
      const nextFin = allowedFin.includes(prev.societaFinanziaria) ? prev.societaFinanziaria : '';
      return {
        ...prev,
        societa,
        societaFinanziaria: nextFin,
        gruppoServizi: nextFin ? prev.gruppoServizi : '',
        serviziCompresi: nextFin ? prev.serviziCompresi : [],
      };
    });
  };

  const handleSelectPagamento = (tipoPagamento: Exclude<RiepilogoPagamentoType, ''>) => {
    setData((prev) => {
      const prevUsato = prev.usatoDetails ?? createDefaultUsatoDetails();
      const defaultMod: 'CONTANTI' | 'RATEALE' =
        tipoPagamento === 'CONTANTI' ? 'CONTANTI' : 'RATEALE';
      return {
        ...prev,
        tipoPagamento,
        usatoDetails: {
          ...prevUsato,
          estensioneGaranzia: prevUsato.estensioneGaranzia.attivo
            ? prevUsato.estensioneGaranzia
            : { ...prevUsato.estensioneGaranzia, modalita: defaultMod },
        },
      };
    });
  };

  const handleChangeTipoFinanziamento = (next: RiepilogoFinanziamentoType) => {
    setData((prev) => ({
      ...prev,
      tipoFinanziamento: next,
      fidMarca: next === 'FIDELIZZANTE' ? prev.fidMarca || prev.marca : '',
      fidModello: next === 'FIDELIZZANTE' ? prev.fidModello || prev.modello : '',
      fidMotore: next === 'FIDELIZZANTE' ? prev.fidMotore : '',
      fidDurata: next === 'FIDELIZZANTE' ? prev.fidDurata : '',
      fidKm: next === 'FIDELIZZANTE' ? prev.fidKm : '',
      fidVgf: next === 'FIDELIZZANTE' ? prev.fidVgf : 0,
      societaFinanziaria: next === '' ? '' : prev.societaFinanziaria,
      gruppoServizi: next === '' ? '' : prev.gruppoServizi,
      serviziCompresi: next === '' ? [] : prev.serviziCompresi,
    }));
  };

  const handleChangeFinanziaria = (next: string) => {
    setData((prev) => ({
      ...prev,
      societaFinanziaria: next,
      gruppoServizi: next ? prev.gruppoServizi : '',
      serviziCompresi: next ? prev.serviziCompresi : [],
    }));
  };

  const handleChangeGruppoServizi = (next: string) => {
    setData((prev) => ({
      ...prev,
      gruppoServizi: next,
      serviziCompresi: [],
    }));
  };

  const toggleServizioCompreso = (servizio: string) => {
    setData((prev) => {
      const exists = prev.serviziCompresi.some((s) => s.servizio === servizio);
      return {
        ...prev,
        serviziCompresi: exists
          ? prev.serviziCompresi.filter((s) => s.servizio !== servizio)
          : [...prev.serviziCompresi, { id: makeId(), servizio }],
      };
    });
  };

  const validateBeforeSave = (): string | null => {
    if (!data.tipoPagamento) {
      return 'Seleziona la Tipologia di Pagamento (Contanti o Rateale / Finanziato).';
    }
    if ((data.tipoCliente || 'PRIVATO') === 'AZIENDA') {
      if (!data.clienteCognome.trim()) {
        return 'Inserisci la Ragione Sociale dell’azienda.';
      }
    } else if (!data.clienteCognome.trim() || !data.clienteNome.trim()) {
      return 'Inserisci sia il Cognome sia il Nome del cliente.';
    }
    if (!data.marca.trim() || !data.modello.trim()) {
      return 'Inserisci Marca e Modello della vettura usata.';
    }
    if (!u.targa.trim()) {
      return 'Inserisci la Targa della vettura usata.';
    }
    if (totals.totalePrezzoVendita <= 0) {
      return 'Inserisci il Prezzo Pattuito o il valore Usato Reso in Permuta.';
    }
    if (data.hasMediazione && !(data.mediazioneNomeSalonista || '').trim()) {
      return 'Inserisci il Nome del Salonista per la Mediazione selezionata.';
    }
    if (data.hasPresentazione && !(data.presentazioneNome || '').trim()) {
      return 'Inserisci il Nome del Presentatore per la Presentazione selezionata.';
    }
    return null;
  };

  const buildSubmissionData = (): RiepilogoScontiData => ({
    ...data,
    tipoVettura: 'USATO',
    totaleEffettivo: totals.totalePrezzoVendita,
    usatoDetails: u,
  });

  const handleSubmit = async (sendDirectlyToCertifier = false) => {
    setErrorMsg(null);
    const validationErr = validateBeforeSave();
    if (validationErr) {
      setErrorMsg(validationErr);
      return;
    }

    setSaving(true);
    try {
      const payloadToSave = buildSubmissionData();
      if (isBackOfficeEdit && onBackOfficeSave) {
        await onBackOfficeSave(payloadToSave, backOfficeEditNotes, sendDirectlyToCertifier);
      } else if (isSellerFix && onSellerFixSave) {
        await onSellerFixSave(payloadToSave);
      } else {
        const created = await createDiscountSummary(payloadToSave, userProfile);
        if (onCreated) onCreated(created);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Errore durante il salvataggio del Riepilogo Usato.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setErrorMsg(null);
    if (initialSummary) {
      setData(hydrateInitialSummary(initialSummary, sellerName));
      setBackOfficeEditNotes(initialSummary.backOfficeEditNotes || '');
      setVisibleCostKeys(extractPopulatedCostKeys(initialSummary.payload.usatoDetails));
    } else {
      setData(createInitialUsatoFormData(sellerName));
      setVisibleCostKeys([]);
    }
  };

  const companyCode = societaToCompany(data.societa);
  const digitalCertEnabled = isDigitalCertificationEnabledForCompany(companyCode);
  const certifierHint =
    companyCode === 'NUOVA 4M SRL'
      ? `Doppia firma: Maurizio Muffi (${RIEPILOGO_USATO_NUOVA_4M_PRIMARY_CERTIFIER_EMAIL}, in assenza M. Parenti) + Massimiliano Parenti (${RIEPILOGO_USATO_NUOVA_4M_BACKUP_CERTIFIER_EMAIL})`
      : 'Certificazione digitale non attiva per Palmucci S.p.A. / Palmucci S.r.l. (gestione diretta Back Office Palmucci)';

  const labelCls = 'block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5';
  const inputCls =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-[#0B1F42] focus:ring-2 focus:ring-[#0B1F42]/15 transition-colors';
  const selectCls =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-[#0B1F42] focus:ring-2 focus:ring-[#0B1F42]/15 transition-colors';

  const visibleCostRows = visibleCostKeys
    .map((key) => COST_ROWS_CONFIG.find((row) => row.amountKey === key))
    .filter((row): row is (typeof COST_ROWS_CONFIG)[number] => Boolean(row));

  const availableCostRows = COST_ROWS_CONFIG.filter(
    (row) => !visibleCostKeys.includes(row.amountKey)
  );

  const insideaPackageOptions = catalog.cashPackages.map((p) => p.label);
  const tipoClienteEffective: ClientEntityType = data.tipoCliente || 'PRIVATO';

  return (
    <div className="space-y-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-bold transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{backLabel || 'Torna ai Riepiloghi Sconti'}</span>
          </button>
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#B00014]">
              {isBackOfficeEdit
                ? `Modifica Back Office · ${initialSummary?.protocollo || ''}`
                : isSellerFix
                  ? `Correzione Venditore · ${initialSummary?.protocollo || ''}`
                  : 'Sezione Usato · Scheda Marginalità e Certificazione'}
            </div>
            <h1 className="font-display text-lg sm:text-xl font-extrabold text-[#0B1F42] truncate">
              {isBackOfficeEdit
                ? 'Modifica Back Office — Riepilogo Sconti Usato'
                : isSellerFix
                  ? 'Correzione Riepilogo Sconti Usato'
                  : 'Nuovo Riepilogo Sconti Usato'}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Ripristina</span>
          </button>

          {isBackOfficeEdit ? (
            <>
              <button
                type="button"
                disabled={saving || !isUnlocked}
                onClick={() => handleSubmit(false)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                  digitalCertEnabled
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-[#B00014] hover:bg-[#930011]'
                }`}
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>Salva Modifiche</span>
              </button>
              {digitalCertEnabled && (
                <button
                  type="button"
                  disabled={saving || !isUnlocked}
                  onClick={() => handleSubmit(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B00014] hover:bg-[#930011] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>Salva e Invia a Certificatore Usato</span>
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              disabled={saving || !isUnlocked}
              onClick={() => handleSubmit(false)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B00014] hover:bg-[#930011] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>
                {isSellerFix
                  ? 'Salva Correzioni e Reinvia a Back Office'
                  : 'Salva e Invia a Back Office'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Error Alert */}
      {errorMsg && (
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#B00014]" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Reopen Notice for Seller Fix */}
      {isSellerFix && initialSummary?.reopenRequest && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs font-extrabold uppercase tracking-wider text-amber-900">
            <span>Pratica Riaperta dal Back Office per Correzione</span>
            <span className="font-mono font-semibold text-[11px] text-amber-800">
              {initialSummary.reopenRequest.reopenedByName} ·{' '}
              {formatRiepilogoTimestamp(initialSummary.reopenRequest.reopenedAt)}
            </span>
          </div>
          {initialSummary.reopenRequest.note && (
            <p className="text-sm font-semibold text-amber-950">
              Nota Back Office: {initialSummary.reopenRequest.note}
            </p>
          )}
        </div>
      )}

      {/* Back Office Edit Notes Banner */}
      {isBackOfficeEdit && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/90 p-4 space-y-2">
          <div className="text-xs font-bold text-amber-950">
            {digitalCertEnabled
              ? 'Area Verifica e Modifica Back Office: puoi correggere il Riepilogo Usato e salvarlo o inviarlo subito alla certificazione Usato. Se era già certificato, la firma precedente verrà annullata fino a nuova certificazione.'
              : `Area Verifica e Modifica Back Office Palmucci: puoi correggere e salvare direttamente il Riepilogo Usato. La certificazione digitale è disattivata per ${data.societa} e il PDF rimane subito stampabile dal Back Office.`}
          </div>
          <div>
            <label className="block text-[10px] font-extrabold uppercase tracking-wider text-amber-900 mb-1">
              Nota / Motivazione Modifica Back Office (opzionale)
            </label>
            <input
              type="text"
              maxLength={1000}
              value={backOfficeEditNotes}
              onChange={(e) => setBackOfficeEditNotes(e.target.value)}
              placeholder="Es. Aggiornato costo ripristino officina e margine servizio..."
              className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-[#0B1F42]"
            />
          </div>
        </div>
      )}

      {/* Top Navy Deal Desk Control Bar */}
      <section className="rounded-2xl bg-[#0B1F42] text-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
              {digitalCertEnabled
                ? 'Impostazione Pratica Usato & Iter Certificazione'
                : 'Impostazione Pratica Usato & Iter Operativo'}
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              {digitalCertEnabled ? (
                <>
                  Iter: Venditore → Controllo &amp; Verifica{' '}
                  <strong className="text-white">{certifierHint}</strong> →{' '}
                  {getBackOfficeTeamLabel(companyCode)} abilita stampa PDF certificato.
                </>
              ) : (
                <>
                  Iter Palmucci: Venditore →{' '}
                  <strong className="text-white">{getBackOfficeTeamLabel(companyCode)}</strong>{' '}
                  (verifica, modifica, riapertura e stampa PDF diretta · certificazione digitale non
                  attiva).
                </>
              )}
            </p>
          </div>
          <div className="text-xs text-slate-300">
            Venditore: <strong className="text-white">{sellerName}</strong>
          </div>
        </div>

        {/* Company selector */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {COMPANY_OPTIONS.map((opt) => {
            const active = data.societa === opt.value;
            const companyAllowed =
              !isBackOfficeEdit ||
              canBackOfficeRoleHandleCompany(userProfile.role, societaToCompany(opt.value));
            return (
              <button
                key={opt.value}
                type="button"
                disabled={!companyAllowed}
                onClick={() => {
                  if (companyAllowed) handleSelectCompany(opt.value);
                }}
                className={`text-left px-4 py-3 rounded-xl border transition-all ${
                  !companyAllowed
                    ? 'bg-white/5 text-slate-500 border-white/10 opacity-45 cursor-not-allowed'
                    : active
                      ? 'bg-white text-[#0B1F42] border-white shadow-sm cursor-pointer'
                      : 'bg-white/5 text-white border-white/15 hover:bg-white/10 cursor-pointer'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-sm truncate">{opt.shortLabel}</span>
                  <Building2
                    className={`w-4 h-4 shrink-0 ${active ? 'text-[#B00014]' : 'text-slate-400'}`}
                  />
                </div>
                <div
                  className={`text-[11px] mt-0.5 truncate ${
                    active ? 'text-slate-600' : 'text-slate-300'
                  }`}
                >
                  {opt.subtitle}
                </div>
              </button>
            );
          })}
        </div>

      </section>

      {/* Guided Configuration Panel: Categoria Vettura + Opzione Pagamento */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-bold text-[#0B1F42]">
              Configurazione Pratica Usato
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {!isUnlocked
                ? 'Seleziona la Tipologia di Pagamento qui sotto per aprire la scheda di calcolo.'
                : 'Configurazione attiva: puoi cambiare modalità di pagamento in qualsiasi momento.'}
            </p>
          </div>
          {isUnlocked ? (
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Vettura Usata · {isFinanziato ? 'Rateale / Finanziamento' : 'Contanti'}
              </span>
            </div>
          ) : (
            <div className="text-xs font-semibold text-[#B00014] tabular-nums whitespace-nowrap">
              1 di 2 passaggi completati
            </div>
          )}
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* PASSAGGIO 1: Categoria Vettura (pre-selezionata Usato) */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5" />
                </span>
                <span className="font-display text-sm font-bold text-[#0B1F42]">
                  Categoria Vettura
                </span>
              </div>
              <span className="text-xs font-semibold text-emerald-700 whitespace-nowrap">
                Impostato
              </span>
            </div>

            <div className="flex items-center gap-3 p-3.5 min-h-[68px] rounded-xl border-2 border-emerald-200 bg-emerald-50/50">
              <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Check className="w-3 h-3 stroke-[3]" />
              </span>
              <span className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                <Car className="w-4 h-4" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="font-display text-sm font-bold text-[#0B1F42] leading-tight">
                  Vettura Usata
                </div>
                <div className="text-xs text-slate-600 mt-0.5 leading-snug">
                  Scheda marginalità, ricondizionamento e servizi
                </div>
              </div>
            </div>
          </div>

          {/* PASSAGGIO 2: Tipologia di Pagamento */}
          <div className="lg:col-span-7 space-y-3 lg:border-l lg:border-slate-200 lg:pl-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${
                    data.tipoPagamento ? 'bg-emerald-600 text-white' : 'bg-[#B00014] text-white'
                  }`}
                >
                  {data.tipoPagamento ? <Check className="w-3.5 h-3.5" /> : '2'}
                </span>
                <span className="font-display text-sm font-bold text-[#0B1F42]">
                  Tipologia di Pagamento
                </span>
              </div>
              {data.tipoPagamento ? (
                <span className="text-xs font-semibold text-emerald-700 whitespace-nowrap">
                  Completato
                </span>
              ) : (
                <span className="text-xs font-semibold text-[#B00014] whitespace-nowrap">
                  Clicca 1 opzione
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  {
                    value: 'CONTANTI',
                    label: 'Contanti',
                    description: 'Saldo diretto senza finanziamento',
                    icon: Wallet,
                  },
                  {
                    value: 'FINANZIATO',
                    label: 'Rateale (Finanziamento)',
                    description: 'Attiva sezione finanziaria e provvigioni',
                    icon: CreditCard,
                  },
                ] as Array<{
                  value: Exclude<RiepilogoPagamentoType, ''>;
                  label: string;
                  description: string;
                  icon: React.FC<{ className?: string }>;
                }>
              ).map((item) => {
                const active = data.tipoPagamento === item.value;
                const Icon = item.icon;
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectPagamento(item.value)}
                    className={`group text-left flex items-center gap-3 p-3.5 min-h-[68px] rounded-xl border-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F42] focus-visible:ring-offset-2 ${
                      active
                        ? 'bg-[#FFF5F5] border-[#B00014] shadow-xs'
                        : !data.tipoPagamento
                          ? 'bg-white border-[#B00014]/50 hover:border-[#B00014] hover:bg-[#FFF5F5]/40'
                          : 'bg-white border-slate-300 hover:border-[#0B1F42] hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                        active
                          ? 'bg-[#B00014] border-[#B00014] text-white'
                          : 'border-slate-300 bg-white group-hover:border-[#0B1F42]'
                      }`}
                    >
                      {active && <Check className="w-3 h-3 stroke-[3]" />}
                    </span>
                    <span
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        active
                          ? 'bg-[#B00014] text-white'
                          : 'bg-slate-100 text-[#0B1F42] group-hover:bg-[#0B1F42] group-hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block font-display text-sm font-bold text-[#0B1F42] leading-tight">
                        {item.label}
                      </span>
                      <span className="block text-xs text-slate-500 mt-0.5 leading-snug">
                        {item.description}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {!isUnlocked && (
          <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center gap-2.5 text-xs sm:text-sm text-slate-700">
            <Calculator className="w-4 h-4 text-[#B00014] shrink-0" />
            <span>
              Clicca su <strong>Contanti</strong> oppure <strong>Rateale (Finanziamento)</strong>{' '}
              nel Passaggio 2 qui sopra per aprire la scheda di calcolo costi, servizi aggiuntivi e
              margine netto.
            </span>
          </div>
        )}
      </section>

      {/* Progressive Gate */}
      {!isUnlocked ? null : (
        /* 2-Column Executive Deal Desk Workspace */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* LEFT WORKSPACE (8 cols) */}
          <div className="xl:col-span-8 space-y-5">
            {/* SECTION 01: CLIENTE & VETTURA USATA */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-extrabold text-[#B00014]">01</span>
                  <h2 className="font-display text-sm font-bold text-[#0B1F42]">
                    Identificazione Cliente e Vettura Usata
                  </h2>
                </div>
                <span className="text-xs font-semibold text-slate-500">Riepilogo Usato</span>
              </div>

              <div className="p-5 space-y-4">
                {/* Tipologia Cliente + Anagrafica */}
                <div className="space-y-3 pb-3 border-b border-slate-100">
                  <ClientTypeSelector
                    value={tipoClienteEffective}
                    onChange={handleClientTypeChange}
                  />
                  {tipoClienteEffective === 'AZIENDA' ? (
                    <div>
                      <label className={labelCls}>
                        Ragione Sociale <span className="text-[#B00014]">*</span>
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={data.clienteCognome}
                        onChange={(e) => updateField('clienteCognome', e.target.value.toUpperCase())}
                        placeholder="Es. ROSSI AUTOTRASPORTI S.R.L."
                        className={`${inputCls} uppercase font-semibold`}
                      />
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className={labelCls}>
                          Cognome Cliente <span className="text-[#B00014]">*</span>
                        </label>
                        <input
                          type="text"
                          maxLength={80}
                          value={data.clienteCognome}
                          onChange={(e) =>
                            updateField('clienteCognome', e.target.value.toUpperCase())
                          }
                          placeholder="Es. ROSSI"
                          className={`${inputCls} uppercase font-semibold`}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>
                          Nome Cliente <span className="text-[#B00014]">*</span>
                        </label>
                        <input
                          type="text"
                          maxLength={80}
                          value={data.clienteNome}
                          onChange={(e) => updateField('clienteNome', e.target.value.toUpperCase())}
                          placeholder="Es. MARIO"
                          className={`${inputCls} uppercase font-semibold`}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Vettura Usata refs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className={labelCls}>
                      Marca <span className="text-[#B00014]">*</span>
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={data.marca}
                      onChange={(e) => updateField('marca', e.target.value.toUpperCase())}
                      placeholder="Es. FIAT, VOLVO, BMW..."
                      className={`${inputCls} uppercase font-semibold`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>
                      Modello <span className="text-[#B00014]">*</span>
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={data.modello}
                      onChange={(e) => updateField('modello', e.target.value.toUpperCase())}
                      placeholder="Es. 500X 1.5 HYBRID..."
                      className={`${inputCls} uppercase font-semibold`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>
                      Targa <span className="text-[#B00014]">*</span>
                    </label>
                    <input
                      type="text"
                      maxLength={20}
                      value={u.targa}
                      onChange={(e) => updateUsatoField('targa', e.target.value.toUpperCase())}
                      placeholder="Es. GH123AB"
                      className={`${inputCls} uppercase font-mono font-bold tracking-wider`}
                    />
                  </div>
                  <div>
                    <label className={labelCls}>Data Immatricolazione</label>
                    <input
                      type="date"
                      value={u.dataImmatricolazione}
                      onChange={(e) => updateUsatoField('dataImmatricolazione', e.target.value)}
                      className={`${inputCls} font-mono font-semibold`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className={labelCls}>Tipo Usato</label>
                    <select
                      value={
                        TIPO_USATO_PRESETS.includes(u.tipoUsato) ? u.tipoUsato : 'STOCK LOCATOR'
                      }
                      onChange={(e) => updateUsatoField('tipoUsato', e.target.value)}
                      className={selectCls}
                    >
                      {TIPO_USATO_PRESETS.map((preset) => (
                        <option key={preset} value={preset}>
                          {preset}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={labelCls}>Data Contratto</label>
                    <input
                      type="date"
                      value={data.dataContratto}
                      onChange={(e) => updateField('dataContratto', e.target.value)}
                      className={`${inputCls} font-mono font-semibold`}
                    />
                  </div>

                  <div>
                    <label className={labelCls}>Chilometri (opz.)</label>
                    <input
                      type="number"
                      min="0"
                      value={u.kmAttuali === 0 ? '' : u.kmAttuali}
                      onChange={(e) =>
                        updateUsatoField('kmAttuali', Math.max(0, parseInt(e.target.value, 10) || 0))
                      }
                      placeholder="Es. 35000"
                      className={`${inputCls} font-mono tabular-nums text-right font-semibold`}
                    />
                  </div>

                  <div>
                    <label className={labelCls}>Telaio / VIN (opz.)</label>
                    <input
                      type="text"
                      maxLength={60}
                      value={data.telaio}
                      onChange={(e) => updateField('telaio', e.target.value.toUpperCase())}
                      placeholder="Opzionale"
                      className={`${inputCls} uppercase font-mono`}
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* SECTION 02: RIEPILOGO COSTI E MARGINALITA DI VENDITA */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-extrabold text-[#B00014]">02</span>
                  <h2 className="font-display text-sm font-bold text-[#0B1F42]">
                    Riepilogo Costi e Marginalità di Vendita
                  </h2>
                </div>
                <span className="font-mono tabular-nums text-xs font-bold text-[#0B1F42]">
                  Margine Lordo: {formatEuro(totals.margineLordoVettura)}
                </span>
              </div>

              <div className="p-5 space-y-3">
                {/* Vendita block */}
                <div className="space-y-2.5">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                    <div className="sm:col-span-4 text-xs font-bold text-slate-800">
                      Prezzo Pattuito{' '}
                      <span className="block text-[10px] font-normal text-slate-500">
                        (al netto del valore permuta)
                      </span>
                    </div>
                    <div className="sm:col-span-3">
                      <CurrencyInput
                        ariaLabel="Prezzo Pattuito"
                        value={u.prezzoPattuito}
                        onChange={(val) => updateUsatoField('prezzoPattuito', val)}
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <input
                        type="text"
                        maxLength={140}
                        value={u.prezzoPattuitoDesc}
                        onChange={(e) => updateUsatoField('prezzoPattuitoDesc', e.target.value)}
                        placeholder="Descrizione aggiuntiva..."
                        className={`${inputCls} text-xs`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
                    <div className="sm:col-span-4 text-xs font-bold text-slate-800">
                      Usato Reso in Permuta
                    </div>
                    <div className="sm:col-span-3">
                      <CurrencyInput
                        ariaLabel="Usato Reso in Permuta"
                        value={u.usatoResoPermuta}
                        onChange={(val) => updateUsatoField('usatoResoPermuta', val)}
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <input
                        type="text"
                        maxLength={140}
                        value={u.usatoResoPermutaDesc}
                        onChange={(e) => updateUsatoField('usatoResoPermutaDesc', e.target.value)}
                        placeholder="Es. Modello / targa permuta ritirata..."
                        className={`${inputCls} text-xs`}
                      />
                    </div>
                  </div>

                  {/* Totale Prezzo di Vendita */}
                  <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-blue-50 border border-blue-200">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                      Totale Prezzo di Vendita
                    </span>
                    <span className="font-mono tabular-nums text-sm font-extrabold text-[#0B1F42]">
                      {formatEuro(totals.totalePrezzoVendita)}
                    </span>
                  </div>
                </div>

                {/* Costi block — Aggiungibili su richiesta */}
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div>
                      <div className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                        Voci di Costo Vettura
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Aggiungi solo le voci di costo effettivamente presenti per questa vettura.
                      </p>
                    </div>

                    {(availableCostRows.length > 0 || usatoAltreSpese.length < 20) && (
                      <div className="flex items-center gap-2">
                        <div className="relative">
                          <select
                            aria-label="Aggiungi voce di costo"
                            value=""
                            onChange={(e) => {
                              if (e.target.value) {
                                handleAddCostRow(
                                  e.target.value as CostAmountKey | 'altreSpeseVarie'
                                );
                              }
                            }}
                            className="rounded-lg border border-[#0B1F42]/30 bg-white pl-3 pr-8 py-1.5 text-xs font-bold text-[#0B1F42] outline-none focus:border-[#0B1F42] cursor-pointer"
                          >
                            <option value="">+ Aggiungi Voce di Costo...</option>
                            {availableCostRows.map((row) => (
                              <option key={row.amountKey} value={row.amountKey}>
                                {row.label}
                              </option>
                            ))}
                            {usatoAltreSpese.length < 20 && (
                              <option value="altreSpeseVarie">
                                {usatoAltreSpese.length > 0
                                  ? 'Altre Spese Varie (+ aggiungi altra voce)'
                                  : 'Altre Spese Varie'}
                              </option>
                            )}
                          </select>
                        </div>
                      </div>
                    )}
                  </div>

                  {visibleCostRows.length === 0 && usatoAltreSpese.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-2">
                        <Plus className="w-4 h-4 text-slate-400 shrink-0" />
                        Nessuna voce di costo inserita. Scegli una voce dal menu &ldquo;+ Aggiungi
                        Voce di Costo&rdquo; qui sopra.
                      </span>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="hidden sm:grid sm:grid-cols-12 gap-2.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400 px-0.5">
                        <div className="col-span-4">Voce di Costo</div>
                        <div className="col-span-3 text-right">Importo (€)</div>
                        <div className="col-span-4">Descrizione Aggiuntiva</div>
                        <div className="col-span-1 text-right">Rimuovi</div>
                      </div>

                      {visibleCostRows.map((row) => (
                        <div
                          key={row.amountKey}
                          className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center rounded-lg bg-slate-50/60 border border-slate-200/80 p-2 sm:p-2"
                        >
                          <div className="sm:col-span-4 text-xs font-bold text-slate-800 flex items-center justify-between sm:block">
                            <span>{row.label}</span>
                            <button
                              type="button"
                              onClick={() => handleRemoveCostRow(row.amountKey, row.descKey)}
                              title={`Rimuovi ${row.label}`}
                              className="sm:hidden p-1.5 rounded-lg text-slate-400 hover:text-[#B00014] hover:bg-red-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                          <div className="sm:col-span-3">
                            <CurrencyInput
                              ariaLabel={row.label}
                              value={Number(u[row.amountKey]) || 0}
                              onChange={(val) => updateUsatoField(row.amountKey, val as never)}
                            />
                          </div>
                          <div className="sm:col-span-4">
                            <input
                              type="text"
                              maxLength={140}
                              value={String(u[row.descKey] || '')}
                              onChange={(e) =>
                                updateUsatoField(row.descKey, e.target.value as never)
                              }
                              placeholder={row.placeholderDesc}
                              className={`${inputCls} text-xs`}
                            />
                          </div>
                          <div className="hidden sm:flex sm:col-span-1 justify-end">
                            <button
                              type="button"
                              onClick={() => handleRemoveCostRow(row.amountKey, row.descKey)}
                              title={`Rimuovi ${row.label}`}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-[#B00014] hover:bg-red-50 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}

                      {usatoAltreSpese.map((item, idx) => {
                        const rowLabel =
                          usatoAltreSpese.length > 1
                            ? `Altre Spese Varie #${idx + 1}`
                            : 'Altre Spese Varie';
                        return (
                          <div
                            key={item.id}
                            className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center rounded-lg bg-slate-50/60 border border-slate-200/80 p-2 sm:p-2"
                          >
                            <div className="sm:col-span-4 text-xs font-bold text-slate-800 flex items-center justify-between sm:block">
                              <span>{rowLabel}</span>
                              <button
                                type="button"
                                onClick={() => handleRemoveAltreSpeseItem(item.id)}
                                title={`Rimuovi ${rowLabel}`}
                                className="sm:hidden p-1.5 rounded-lg text-slate-400 hover:text-[#B00014] hover:bg-red-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                            <div className="sm:col-span-3">
                              <CurrencyInput
                                ariaLabel={rowLabel}
                                value={item.importo}
                                onChange={(val) =>
                                  handleUpdateAltreSpeseItem(item.id, { importo: val })
                                }
                              />
                            </div>
                            <div className="sm:col-span-4">
                              <input
                                type="text"
                                maxLength={140}
                                value={item.descrizione}
                                onChange={(e) =>
                                  handleUpdateAltreSpeseItem(item.id, {
                                    descrizione: e.target.value,
                                  })
                                }
                                placeholder="Es. Accessori, gomme o spese accessorie..."
                                className={`${inputCls} text-xs`}
                              />
                            </div>
                            <div className="hidden sm:flex sm:col-span-1 justify-end">
                              <button
                                type="button"
                                onClick={() => handleRemoveAltreSpeseItem(item.id)}
                                title={`Rimuovi ${rowLabel}`}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-[#B00014] hover:bg-red-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}

                      {usatoAltreSpese.length > 0 && usatoAltreSpese.length < 20 && (
                        <div className="flex justify-end pt-0.5">
                          <button
                            type="button"
                            onClick={handleAddAltreSpeseItem}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-[#0B1F42]/35 bg-white hover:bg-slate-50 text-[#0B1F42] text-xs font-bold transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Aggiungi altra voce &ldquo;Altre Spese Varie&rdquo;</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Mediazione & Presentazione (sommati ai costi totali vettura) */}
                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                      Mediazione &amp; Presentazione (aggiunti ai Costi Totali)
                    </span>
                    <span className="font-mono tabular-nums text-xs font-bold text-amber-800">
                      {formatEuro(totals.costoMediazione + totals.costoPresentazione)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {/* Mediazione */}
                    <div
                      className={`rounded-xl border p-3.5 space-y-3 transition-colors ${
                        data.hasMediazione
                          ? 'bg-amber-50/70 border-amber-300'
                          : 'bg-slate-50/70 border-slate-200'
                      }`}
                    >
                      <label className="flex items-center gap-2.5 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={Boolean(data.hasMediazione)}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setData((prev) => ({
                              ...prev,
                              hasMediazione: checked,
                              ...(checked ? {} : { mediazioneNomeSalonista: '', mediazioneCosto: 0 }),
                            }));
                          }}
                          className="w-4 h-4 rounded border-slate-300 text-[#0B1F42] focus:ring-[#0B1F42]"
                        />
                        <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                          Mediazione (Salonista)
                        </span>
                      </label>

                      {data.hasMediazione && (
                        <div className="space-y-2.5 pt-1">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">
                              Nome Salonista
                            </label>
                            <input
                              type="text"
                              value={data.mediazioneNomeSalonista || ''}
                              onChange={(e) =>
                                setData((prev) => ({
                                  ...prev,
                                  mediazioneNomeSalonista: e.target.value,
                                }))
                              }
                              placeholder="Es. Auto Rossi S.r.l."
                              className={`${inputCls} text-xs border-amber-300`}
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">
                              Costo Mediazione (€)
                            </label>
                            <CurrencyInput
                              ariaLabel="Costo Mediazione"
                              value={data.mediazioneCosto || 0}
                              onChange={(val) =>
                                setData((prev) => ({ ...prev, mediazioneCosto: val }))
                              }
                              className="border-amber-300 bg-white"
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Presentazione */}
                    <div
                      className={`rounded-xl border p-3.5 space-y-3 transition-colors ${
                        data.hasPresentazione
                          ? 'bg-amber-50/70 border-amber-300'
                          : 'bg-slate-50/70 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={Boolean(data.hasPresentazione)}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setData((prev) => ({
                                ...prev,
                                hasPresentazione: checked,
                                presentazioneCosto: checked
                                  ? RIEPILOGO_PRESENTAZIONE_FIXED_COST
                                  : 0,
                                ...(checked ? {} : { presentazioneNome: '' }),
                              }));
                            }}
                            className="w-4 h-4 rounded border-slate-300 text-[#0B1F42] focus:ring-[#0B1F42]"
                          />
                          <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                            Presentazione
                          </span>
                        </label>
                        <span className="font-mono text-[11px] font-extrabold text-amber-900 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-md">
                          + {formatEuro(RIEPILOGO_PRESENTAZIONE_FIXED_COST)} auto
                        </span>
                      </div>

                      {data.hasPresentazione && (
                        <div className="space-y-2.5 pt-1">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">
                              Nome Presentatore
                            </label>
                            <input
                              type="text"
                              value={data.presentazioneNome || ''}
                              onChange={(e) =>
                                setData((prev) => ({ ...prev, presentazioneNome: e.target.value }))
                              }
                              placeholder="Cognome e Nome presentatore"
                              className={`${inputCls} text-xs border-amber-300`}
                            />
                          </div>
                          <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-white border border-amber-200 text-xs">
                            <span className="font-semibold text-slate-600">
                              Costo Presentazione Automatico
                            </span>
                            <span className="font-mono tabular-nums font-extrabold text-[#0B1F42]">
                              {formatEuro(RIEPILOGO_PRESENTAZIONE_FIXED_COST)}
                            </span>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Margine Lordo Vettura */}
                <div
                  className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-xl border ${
                    totals.margineLordoVettura >= 0
                      ? 'bg-emerald-50 border-emerald-200'
                      : 'bg-red-50 border-red-200'
                  }`}
                >
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                      Margine Lordo Vettura
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Vendita ({formatEuro(totals.totalePrezzoVendita)}) − Costi totali (
                      {formatEuro(totals.totaleCostiVettura)})
                    </div>
                  </div>
                  <span
                    className={`font-mono tabular-nums text-base font-extrabold ${
                      totals.margineLordoVettura >= 0 ? 'text-emerald-700' : 'text-[#B00014]'
                    }`}
                  >
                    {totals.margineLordoVettura < 0 ? '-' : ''}
                    {formatEuro(Math.abs(totals.margineLordoVettura))}
                  </span>
                </div>
              </div>
            </section>

            {/* SECTION 03: SERVIZI AGGIUNTIVI */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-extrabold text-[#B00014]">03</span>
                  <h2 className="font-display text-sm font-bold text-[#0B1F42]">
                    Servizi Aggiuntivi
                  </h2>
                </div>
                <span className="font-mono tabular-nums text-xs font-bold text-emerald-700">
                  Margine Servizi: {formatEuro(totals.margineServiziAggiuntivi)}
                </span>
              </div>

              <div className="p-5 space-y-3.5">
                {/* 1. Estensione Garanzia */}
                {(() => {
                  const row = u.estensioneGaranzia;
                  const rowMargin = row.attivo ? row.vendita - row.costo : 0;
                  return (
                    <div
                      className={`rounded-xl border p-4 transition-colors ${
                        row.attivo
                          ? 'bg-slate-50/70 border-slate-300'
                          : 'bg-white border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <label className="inline-flex items-center gap-2.5 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={row.attivo}
                            onChange={(e) =>
                              updateServiceRow('estensioneGaranzia', {
                                attivo: e.target.checked,
                                modalita:
                                  data.tipoPagamento === 'CONTANTI' ? 'CONTANTI' : row.modalita,
                              })
                            }
                            className="w-4 h-4 rounded accent-[#0B1F42]"
                          />
                          <span className="font-display text-sm font-bold text-[#0B1F42]">
                            Estensione Garanzia
                          </span>
                        </label>

                        {row.attivo && (
                          <div className="flex flex-wrap items-center gap-2.5">
                            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                              {(['RATEALE', 'CONTANTI'] as const).map((mod) => (
                                <button
                                  key={mod}
                                  type="button"
                                  onClick={() =>
                                    updateServiceRow('estensioneGaranzia', { modalita: mod })
                                  }
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                    row.modalita === mod
                                      ? 'bg-[#0B1F42] text-white'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  {mod === 'RATEALE' ? 'Rateale' : 'Contanti'}
                                </button>
                              ))}
                            </div>
                            <span
                              className={`font-mono tabular-nums text-xs font-extrabold ${
                                rowMargin >= 0 ? 'text-emerald-700' : 'text-[#B00014]'
                              }`}
                            >
                              Margine: {rowMargin < 0 ? '-' : ''}
                              {formatEuro(Math.abs(rowMargin))}
                            </span>
                          </div>
                        )}
                      </div>

                      {row.attivo && (
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                          <div className="sm:col-span-5">
                            <label className={labelCls}>Tipo / Garanzia</label>
                            <input
                              type="text"
                              maxLength={120}
                              value={row.tipo}
                              onChange={(e) =>
                                updateServiceRow('estensioneGaranzia', { tipo: e.target.value })
                              }
                              placeholder="Es. Garanzia 24 mesi Conformgest / Spoticar..."
                              className={inputCls}
                            />
                          </div>

                          <div className="sm:col-span-2">
                            <label className={labelCls}>Durata</label>
                            <select
                              value={row.durataMesi}
                              onChange={(e) =>
                                updateServiceRow('estensioneGaranzia', {
                                  durataMesi: e.target.value,
                                })
                              }
                              className={selectCls}
                            >
                              <option value="">--</option>
                              {DURATA_MESI_OPTIONS.map((m) => (
                                <option key={m} value={m}>
                                  {m} mesi
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-2">
                            <label className={labelCls}>Costo (€)</label>
                            <CurrencyInput
                              ariaLabel="Costo Estensione Garanzia"
                              value={row.costo}
                              onChange={(val) =>
                                updateServiceRow('estensioneGaranzia', { costo: val })
                              }
                            />
                          </div>

                          <div className="sm:col-span-3">
                            <label className={labelCls}>Prezzo Vendita (€)</label>
                            <CurrencyInput
                              ariaLabel="Vendita Estensione Garanzia"
                              value={row.vendita}
                              onChange={(val) =>
                                updateServiceRow('estensioneGaranzia', { vendita: val })
                              }
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* 2. Polizze Assicurative a Pacchetti (multi-pacchetto con tasto + Aggiungi Polizza) */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-display text-sm font-bold text-[#0B1F42]">
                        Polizze Assicurative a Pacchetti
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Formula margine per pacchetto: Vendita − Costo + 45% Costo. Premi “Aggiungi
                        Polizza” per inserire uno o più pacchetti.
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      {usatoPolicies.length > 0 && (
                        <span
                          className={`font-mono tabular-nums text-xs font-extrabold ${
                            totals.marginePacchetti >= 0 ? 'text-emerald-700' : 'text-[#B00014]'
                          }`}
                        >
                          Tot. Margine: {totals.marginePacchetti < 0 ? '-' : ''}
                          {formatEuro(Math.abs(totals.marginePacchetti))}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={handleAddUsatoPolicy}
                        disabled={usatoPolicies.length >= 15}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B1F42] hover:bg-[#16356B] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Aggiungi Polizza</span>
                      </button>
                    </div>
                  </div>

                  {usatoPolicies.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-slate-300 bg-white px-4 py-3 text-xs text-slate-500 flex items-center justify-between gap-2">
                      <span>Nessuna polizza assicurativa a pacchetto inserita.</span>
                      <button
                        type="button"
                        onClick={handleAddUsatoPolicy}
                        className="text-[#0B1F42] font-bold hover:underline cursor-pointer"
                      >
                        + Aggiungi prima polizza
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {usatoPolicies.map((pol, idx) => {
                        const rowMargin = computeUsatoPolicyMargin(pol);
                        const isFlexy = pol.pacchetto.toUpperCase().includes('FLEXY');
                        return (
                          <div
                            key={pol.id}
                            className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0B1F42]">
                                Polizza Pacchetto #{idx + 1}
                              </span>
                              <div className="flex items-center gap-3">
                                <span
                                  className={`font-mono tabular-nums text-xs font-extrabold ${
                                    rowMargin >= 0 ? 'text-emerald-700' : 'text-[#B00014]'
                                  }`}
                                >
                                  Margine: {rowMargin < 0 ? '-' : ''}
                                  {formatEuro(Math.abs(rowMargin))}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveUsatoPolicy(pol.id)}
                                  title="Rimuovi polizza"
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold text-[#B00014] hover:bg-red-50 transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Rimuovi</span>
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                              <div className="sm:col-span-5">
                                <label className={labelCls}>Pacchetto Assicurativo</label>
                                {insideaPackageOptions.length > 0 ? (
                                  <select
                                    value={
                                      insideaPackageOptions.includes(pol.pacchetto) ||
                                      pol.pacchetto === ''
                                        ? pol.pacchetto
                                        : '__CUSTOM__'
                                    }
                                    onChange={(e) => {
                                      if (e.target.value !== '__CUSTOM__') {
                                        handleUpdateUsatoPolicy(pol.id, {
                                          pacchetto: e.target.value,
                                        });
                                      }
                                    }}
                                    className={selectCls}
                                  >
                                    <option value="">-- Seleziona pacchetto --</option>
                                    {insideaPackageOptions.map((opt) => (
                                      <option key={opt} value={opt}>
                                        {opt}
                                      </option>
                                    ))}
                                    {pol.pacchetto &&
                                      !insideaPackageOptions.includes(pol.pacchetto) && (
                                        <option value="__CUSTOM__">{pol.pacchetto}</option>
                                      )}
                                  </select>
                                ) : (
                                  <input
                                    type="text"
                                    maxLength={120}
                                    value={pol.pacchetto}
                                    onChange={(e) =>
                                      handleUpdateUsatoPolicy(pol.id, {
                                        pacchetto: e.target.value,
                                      })
                                    }
                                    placeholder="Es. Flexy / One Shot / Shield Pack..."
                                    className={inputCls}
                                  />
                                )}
                              </div>

                              <div className="sm:col-span-2">
                                <label className={labelCls}>Durata</label>
                                <select
                                  value={pol.durataMesi}
                                  onChange={(e) =>
                                    handleUpdateUsatoPolicy(pol.id, {
                                      durataMesi: e.target.value,
                                    })
                                  }
                                  className={selectCls}
                                >
                                  <option value="">--</option>
                                  {DURATA_MESI_OPTIONS.map((m) => (
                                    <option key={m} value={m}>
                                      {m} mesi
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div className="sm:col-span-2">
                                <label className={labelCls}>
                                  Costo (€)
                                  {isFlexy && (
                                    <span className="block text-[10px] font-extrabold normal-case tracking-normal text-[#B00014] mt-0.5">
                                      Canone mensile
                                    </span>
                                  )}
                                </label>
                                <CurrencyInput
                                  ariaLabel={`Costo Polizza ${idx + 1}`}
                                  value={pol.costo}
                                  placeholder={isFlexy ? 'Canone mensile €' : '€ 0,00'}
                                  onChange={(val) =>
                                    handleUpdateUsatoPolicy(pol.id, { costo: val })
                                  }
                                />
                              </div>

                              <div className="sm:col-span-3">
                                <label className={labelCls}>
                                  Prezzo Vendita (€)
                                  {isFlexy && (
                                    <span className="block text-[10px] font-extrabold normal-case tracking-normal text-[#B00014] mt-0.5">
                                      Canone mensile
                                    </span>
                                  )}
                                </label>
                                <CurrencyInput
                                  ariaLabel={`Vendita Polizza ${idx + 1}`}
                                  value={pol.vendita}
                                  placeholder={isFlexy ? 'Canone mensile €' : '€ 0,00'}
                                  onChange={(val) =>
                                    handleUpdateUsatoPolicy(pol.id, { vendita: val })
                                  }
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-blue-50 border border-blue-200">
                  <div>
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                      Margine Servizi Aggiuntivi
                    </span>
                    {totals.margineServiziContantisti !== 0 && (
                      <span className="ml-2 text-[11px] font-semibold text-slate-600">
                        (di cui Servizi a Contantisti:{' '}
                        {formatEuro(totals.margineServiziContantisti)})
                      </span>
                    )}
                  </div>
                  <span className="font-mono tabular-nums text-sm font-extrabold text-[#0B1F42]">
                    {totals.margineServiziAggiuntivi < 0 ? '-' : ''}
                    {formatEuro(Math.abs(totals.margineServiziAggiuntivi))}
                  </span>
                </div>
              </div>
            </section>

            {/* Info strip when Contanti (Reparto Finanziamento non attivo) */}
            {!isFinanziato && (
              <section className="rounded-2xl border border-slate-200 bg-slate-50/90 px-5 py-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 text-xs text-slate-600">
                  <Wallet className="w-4 h-4 text-[#0B1F42] shrink-0" />
                  <span>
                    Opzione pagamento <strong>Contanti</strong>: il <strong>Reparto Finanziamento</strong> non è attivo.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleSelectPagamento('FINANZIATO')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-300 hover:border-[#0B1F42] text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer"
                >
                  <CreditCard className="w-3.5 h-3.5 text-[#B00014]" />
                  <span>Passa a Rateale per attivare Finanziamento</span>
                </button>
              </section>
            )}

            {/* SECTION 04: RIEPILOGO FINANZIAMENTO (Identico al Nuovo quando Rateale/Finanziato) */}
            {isFinanziato && (
              <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-extrabold text-[#B00014]">04</span>
                    <h2 className="font-display text-sm font-bold text-[#0B1F42]">
                      Riepilogo Finanziamento, Leasing o Noleggio & Coperture
                    </h2>
                  </div>
                  <span className="text-xs font-semibold text-slate-500">
                    {data.societaFinanziaria || 'Piano Finanziario'}
                  </span>
                </div>

                <div className="p-5 space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className={labelCls}>Tipo Finanziamento</label>
                      <select
                        value={data.tipoFinanziamento}
                        onChange={(e) =>
                          handleChangeTipoFinanziamento(
                            e.target.value as RiepilogoFinanziamentoType
                          )
                        }
                        className={selectCls}
                      >
                        <option value="">-- Seleziona formula --</option>
                        {(
                          Object.keys(FINANZIAMENTO_TYPE_LABELS) as Array<
                            Exclude<RiepilogoFinanziamentoType, ''>
                          >
                        ).map((key) => (
                          <option key={key} value={key}>
                            {FINANZIAMENTO_TYPE_LABELS[key]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className={labelCls}>Società Finanziaria</label>
                      <select
                        value={data.societaFinanziaria}
                        disabled={!finanziariaUnlocked}
                        onChange={(e) => handleChangeFinanziaria(e.target.value)}
                        className={`${selectCls} ${
                          !finanziariaUnlocked ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : ''
                        }`}
                      >
                        <option value="">
                          {finanziariaUnlocked
                            ? '-- Seleziona finanziaria --'
                            : isFidelizzante
                              ? 'Completa prima i dati Fidelizzante'
                              : 'Seleziona prima la formula'}
                        </option>
                        {finanziariaOptions.map((fin) => (
                          <option key={fin} value={fin}>
                            {fin}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className={labelCls}>Gruppo Servizi Assicurativi</label>
                      <select
                        value={data.gruppoServizi}
                        disabled={!gruppoServiziUnlocked}
                        onChange={(e) => handleChangeGruppoServizi(e.target.value)}
                        className={`${selectCls} ${
                          !gruppoServiziUnlocked
                            ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                            : ''
                        }`}
                      >
                        <option value="">
                          {gruppoServiziUnlocked
                            ? '-- Seleziona gruppo servizi --'
                            : 'Seleziona prima la finanziaria'}
                        </option>
                        {catalog.serviceGroups.map((grp) => (
                          <option key={grp.id} value={grp.id}>
                            {grp.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Fidelizzante Sub-Panel */}
                  {isFidelizzante && (
                    <div className="rounded-xl p-4 bg-blue-50/70 border border-blue-200 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                          Parametri Formula Fidelizzante
                        </div>
                        <span
                          className={`text-xs font-bold ${
                            fidelizzanteComplete ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {fidelizzanteComplete
                            ? 'Completi · Finanziaria sbloccata'
                            : 'Compila i 5 campi obbligatori per procedere'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className={labelCls}>Marca</label>
                          <input
                            type="text"
                            value={data.fidMarca}
                            onChange={(e) => updateField('fidMarca', e.target.value.toUpperCase())}
                            className={`${inputCls} uppercase`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Modello</label>
                          <input
                            type="text"
                            value={data.fidModello}
                            onChange={(e) => updateField('fidModello', e.target.value.toUpperCase())}
                            className={`${inputCls} uppercase`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Motorizzazione</label>
                          <input
                            type="text"
                            value={data.fidMotore}
                            onChange={(e) => updateField('fidMotore', e.target.value.toUpperCase())}
                            className={`${inputCls} uppercase`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Durata</label>
                          <input
                            type="text"
                            value={data.fidDurata}
                            onChange={(e) => updateField('fidDurata', e.target.value.toUpperCase())}
                            placeholder="Es. 36 MESI"
                            className={`${inputCls} uppercase`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Chilometraggio Previsto</label>
                          <input
                            type="text"
                            value={data.fidKm}
                            onChange={(e) => updateField('fidKm', e.target.value.toUpperCase())}
                            placeholder="Es. 45.000 KM"
                            className={`${inputCls} uppercase`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Maxirata / Valore Finale (opz.)</label>
                          <CurrencyInput
                            ariaLabel="Maxirata / Valore Finale"
                            value={data.fidVgf}
                            onChange={(val) => updateField('fidVgf', val)}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Services Checklist */}
                  {activeServiceGroup && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-[#0B1F42]" />
                          <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                            Servizi Compresi — {activeServiceGroup.label}
                          </span>
                        </div>
                        <span className="font-mono tabular-nums text-xs font-bold text-slate-600">
                          {selectedServiziSet.size} selezionat
                          {selectedServiziSet.size === 1 ? 'o' : 'i'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {activeServiceGroup.services.map((srv) => {
                          const selected = selectedServiziSet.has(srv);
                          return (
                            <button
                              key={srv}
                              type="button"
                              onClick={() => toggleServizioCompreso(srv)}
                              className={`flex items-center gap-2.5 text-left px-3 py-2 rounded-lg border text-xs font-semibold transition-all cursor-pointer ${
                                selected
                                  ? 'bg-[#0B1F42] text-white border-[#0B1F42] shadow-xs'
                                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                              }`}
                            >
                              <span
                                className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                                  selected
                                    ? 'bg-[#B00014] border-[#B00014] text-white'
                                    : 'bg-white border-slate-300'
                                }`}
                              >
                                {selected && <Check className="w-3 h-3 stroke-[3]" />}
                              </span>
                              <span className="leading-snug">{srv}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Economic Fields */}
                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Dati Economici Pratica Finanziaria
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                      <div>
                        <label className={labelCls}>Valore Finanziato</label>
                        <CurrencyInput
                          ariaLabel="Valore Finanziato"
                          value={data.finImporto}
                          onChange={(val) => updateField('finImporto', val)}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Durata (N° Rate)</label>
                        <input
                          type="number"
                          min="1"
                          value={data.finRate}
                          onChange={(e) => updateField('finRate', e.target.value)}
                          placeholder="Es. 36, 48, 60..."
                          className={`${inputCls} font-mono tabular-nums text-right font-semibold`}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Importo Rata Mensile</label>
                        <CurrencyInput
                          ariaLabel="Importo Rata"
                          value={data.finImportoRata}
                          onChange={(val) => updateField('finImportoRata', val)}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Tasso (TAN %)</label>
                        <div className="relative">
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            value={data.finTasso === 0 ? '' : data.finTasso}
                            onChange={(e) =>
                              updateField('finTasso', parseFloat(e.target.value) || 0)
                            }
                            placeholder="0.00"
                            className="w-full rounded-lg border border-slate-300 bg-white pl-3 pr-7 py-2 text-right font-mono tabular-nums text-sm font-semibold text-slate-900 outline-none focus:border-[#0B1F42] focus:ring-2 focus:ring-[#0B1F42]/15"
                          />
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                            %
                          </span>
                        </div>
                      </div>
                      <div>
                        <label className={labelCls}>Monte Interessi</label>
                        <CurrencyInput
                          ariaLabel="Monte Interessi"
                          value={data.finMonteInteressi}
                          onChange={(val) => updateField('finMonteInteressi', val)}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Utile Finanziamento</label>
                        <CurrencyInput
                          ariaLabel="Utile Finanziamento"
                          value={data.finUtile}
                          onChange={(val) => updateField('finUtile', val)}
                          className="border-emerald-300 bg-emerald-50/30"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}
          </div>

          {/* RIGHT STICKY EXECUTIVE SUMMARY (4 cols) */}
          <aside className="xl:col-span-4 xl:sticky xl:top-20 space-y-4">
            <div className="rounded-2xl bg-[#0B1F42] text-white overflow-hidden shadow-lg">
              <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                    Quadro Economico Usato
                  </div>
                  <h3 className="font-display text-base font-extrabold text-white">
                    Riepilogo Margine Finale
                  </h3>
                </div>
                <Calculator className="w-5 h-5 text-sky-300" />
              </div>

              <div className="p-5 space-y-3 text-sm">
                <div className="flex items-center justify-between gap-2 text-slate-300">
                  <span className="text-xs">Totale Prezzo di Vendita</span>
                  <span className="font-mono tabular-nums font-bold text-white">
                    {formatEuro(totals.totalePrezzoVendita)}
                  </span>
                </div>
                <div className="space-y-1 pb-2.5 border-b border-white/10">
                  <div className="flex items-center justify-between gap-2 text-slate-300">
                    <span className="text-xs">Totale Costi Vettura</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-200">
                      − {formatEuro(totals.totaleCostiVettura)}
                    </span>
                  </div>
                  {data.hasMediazione && (
                    <div className="flex items-center justify-between gap-2 text-[11px] text-amber-200/90 pl-2">
                      <span className="truncate">
                        di cui Mediazione
                        {data.mediazioneNomeSalonista?.trim()
                          ? ` (${data.mediazioneNomeSalonista.trim()})`
                          : ''}
                      </span>
                      <span className="font-mono tabular-nums shrink-0">
                        {formatEuro(totals.costoMediazione)}
                      </span>
                    </div>
                  )}
                  {data.hasPresentazione && (
                    <div className="flex items-center justify-between gap-2 text-[11px] text-amber-200/90 pl-2">
                      <span className="truncate">
                        di cui Presentazione
                        {data.presentazioneNome?.trim()
                          ? ` (${data.presentazioneNome.trim()})`
                          : ''}
                      </span>
                      <span className="font-mono tabular-nums shrink-0">
                        {formatEuro(totals.costoPresentazione)}
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">
                    Margine Lordo Vettura
                  </span>
                  <span
                    className={`font-mono tabular-nums font-bold ${
                      totals.margineLordoVettura >= 0 ? 'text-emerald-300' : 'text-red-300'
                    }`}
                  >
                    {totals.margineLordoVettura < 0 ? '-' : ''}
                    {formatEuro(Math.abs(totals.margineLordoVettura))}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">
                    Margine Servizi Aggiuntivi
                  </span>
                  <span className="font-mono tabular-nums font-bold text-emerald-300">
                    {totals.margineServiziAggiuntivi < 0 ? '-' : ''}
                    {formatEuro(Math.abs(totals.margineServiziAggiuntivi))}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200">
                    Utile Finanziamento
                  </span>
                  <span className="font-mono tabular-nums font-bold text-emerald-300">
                    {formatEuro(totals.utileFinanziamento)}
                  </span>
                </div>

                {/* Sconto Push Figurativo */}
                <div className="pt-2.5 border-t border-white/10 space-y-1.5">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-300">
                    Eventuale Sconto Push (Solo Figurativo)
                  </label>
                  <CurrencyInput
                    ariaLabel="Eventuale Sconto Push Solo Figurativo"
                    value={u.scontoPushFigurativo}
                    onChange={(val) => updateUsatoField('scontoPushFigurativo', val)}
                    className="!bg-white/10 !text-white !border-white/20 placeholder:text-slate-400 focus:!border-sky-300"
                  />
                  <p className="text-[10px] text-slate-400">
                    Valore informativo: non modifica il Margine Totale Netto.
                  </p>
                </div>

                {/* Net Margin Highlight */}
                <div
                  className={`mt-2 rounded-xl p-4 ${
                    totals.margineTotaleNetto >= 0
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#B00014] text-white'
                  }`}
                >
                  <div className="text-[11px] font-bold uppercase tracking-wider opacity-90">
                    Margine Totale Netto
                  </div>
                  <div className="font-mono tabular-nums text-2xl font-extrabold mt-0.5">
                    {totals.margineTotaleNetto < 0 ? '-' : ''}
                    {formatEuro(Math.abs(totals.margineTotaleNetto))}
                  </div>
                </div>

                {/* Primary Submit CTA */}
                <div className="pt-2 space-y-2">
                  {isBackOfficeEdit ? (
                    <>
                      {digitalCertEnabled && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => handleSubmit(true)}
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#B00014] hover:bg-[#930011] text-white text-xs font-extrabold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {saving ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Send className="w-4 h-4" />
                          )}
                          <span>Salva e Invia a Certificatore Usato</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleSubmit(false)}
                        className={`w-full inline-flex items-center justify-center gap-2 px-4 rounded-xl text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                          digitalCertEnabled
                            ? 'py-2.5 bg-white/10 hover:bg-white/15 border border-white/20'
                            : 'py-3 bg-[#B00014] hover:bg-[#930011] font-extrabold uppercase tracking-wider'
                        }`}
                      >
                        {saving ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Save className="w-4 h-4" />
                        )}
                        <span>
                          {digitalCertEnabled
                            ? 'Salva solo Modifiche Back Office'
                            : 'Salva Modifiche Back Office'}
                        </span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => handleSubmit(false)}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#B00014] hover:bg-[#930011] text-white text-xs font-extrabold uppercase tracking-wider transition-colors cursor-pointer disabled:opacity-50"
                    >
                      {saving ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      <span>
                        {isSellerFix
                          ? 'Salva Correzioni e Reinvia a Back Office'
                          : 'Salva e Invia a Back Office'}
                      </span>
                    </button>
                  )}
                </div>

                <div className="text-[11px] text-slate-300 leading-relaxed pt-1 border-t border-white/10">
                  {digitalCertEnabled ? (
                    <>
                      Certificatore designato:{' '}
                      <strong className="text-white">{certifierHint}</strong>. Dopo il salvataggio il
                      documento non è più modificabile dal venditore salvo riapertura Back Office.
                    </>
                  ) : (
                    <>
                      <strong className="text-white">{certifierHint}</strong>. Dopo il salvataggio il
                      documento passa al Back Office Palmucci e non è più modificabile dal venditore
                      salvo riapertura Back Office.
                    </>
                  )}
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
