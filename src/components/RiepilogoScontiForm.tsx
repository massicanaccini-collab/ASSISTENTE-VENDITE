import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calculator,
  Car,
  Check,
  CheckCircle2,
  CreditCard,
  FileCheck2,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { ClientTypeSelector } from './ClientTypeSelector';
import { getCompanyFinanziarie } from '../constants/riepilogoScontiCatalog';
import { createDiscountSummary } from '../services/riepilogoScontiService';
import type {
  DiscountSummaryDoc,
  PalmucciSpaModelDiscountItem,
  PalmucciSpaModelsCatalogDoc,
  RiepilogoFinanziamentoType,
  RiepilogoFonteQuotazione,
  RiepilogoKmZeroStrisciataItem,
  RiepilogoKmZeroStrisciataType,
  RiepilogoPagamentoType,
  RiepilogoScontiCatalogDoc,
  RiepilogoScontiCompany,
  RiepilogoScontiData,
  RiepilogoVetturaType,
  UserProfileDoc,
} from '../types';
import { formatEuro } from '../utils/currency';
import {
  KM_ZERO_STRISCIATA_OPTIONS,
  RIEPILOGO_PRESENTAZIONE_FIXED_COST,
  computeRiepilogoScontiTotals,
  FINANZIAMENTO_TYPE_LABELS,
  hasRiepilogoUsatoOrRottamazione,
  hasRiepilogoValuedTradeIn,
  isKmZeroStrisciataNegative,
  kmZeroStrisciataNeedsDescription,
} from '../utils/riepilogoScontiPdfGenerator';
import {
  RIEPILOGO_USED_BACKUP_CERTIFIER_EMAIL,
  RIEPILOGO_USED_PRIMARY_CERTIFIER_EMAIL,
  canBackOfficeRoleHandleCompany,
} from '../constants/packages';
import {
  formatRiepilogoTimestamp,
  getBackOfficeTeamLabel,
  isDigitalCertificationEnabledForCompany,
  societaToCompany,
} from '../services/riepilogoScontiService';

interface RiepilogoScontiFormProps {
  userProfile: UserProfileDoc;
  catalog: RiepilogoScontiCatalogDoc;
  palmucciModels?: PalmucciSpaModelsCatalogDoc;
  onBack: () => void;
  onOpenCatalogManager?: () => void;
  onOpenPalmucciModelsManager?: () => void;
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
    subtitle: 'Fiat · Jeep · Lancia · Alfa · Abarth · Peugeot · Leapmotor',
  },
  {
    value: 'Nuova 4M S.r.l.',
    shortLabel: 'Nuova 4M S.r.l.',
    subtitle: 'Volvo · Mazda · DR · EVO',
  },
  {
    value: 'Palmucci S.r.l.',
    shortLabel: 'Palmucci S.r.l.',
    subtitle: 'Altra società Gruppo Palmucci',
  },
];

const PALMUCCI_BRANDS = [
  'FIAT',
  'JEEP',
  'LANCIA',
  'ALFA ROMEO',
  'ABARTH',
  'FIAT PROFESSIONAL',
  'LEAPMOTOR',
  'PEUGEOT',
  'PEUGEOT PROFESSIONAL',
  'MITSUBISHI',
  'DFSK',
];

const NUOVA_4M_BRANDS = ['VOLVO', 'MAZDA', 'DR', 'EVO'];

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
  showZeroWhenDisabled?: boolean;
  forceNegative?: boolean;
  placeholder?: string;
  className?: string;
  ariaLabel?: string;
}

const CurrencyInput: React.FC<CurrencyInputProps> = ({
  value,
  onChange,
  disabled,
  showZeroWhenDisabled = false,
  forceNegative = false,
  placeholder = '€ 0,00',
  className = '',
  ariaLabel,
}) => {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState('');

  const absVal = Math.abs(Number.isFinite(value) ? value : 0);
  const displayValue = focused
    ? draft
    : disabled && showZeroWhenDisabled && absVal === 0
      ? formatEuro(0)
      : forceNegative
        ? absVal === 0
          ? ''
          : `- ${formatEuro(absVal)}`
        : formatEuroInput(value);

  const inputEl = (
    <input
      type="text"
      inputMode="decimal"
      aria-label={ariaLabel}
      disabled={disabled}
      placeholder={forceNegative ? '- € 0,00' : placeholder}
      value={displayValue}
      onFocus={() => {
        setFocused(true);
        const baseVal = forceNegative ? absVal : value;
        setDraft(baseVal === 0 ? '' : String(baseVal).replace('.', ','));
      }}
      onChange={(e) => {
        const nextText = e.target.value;
        setDraft(nextText);
        const parsed = parseItalianCurrency(nextText);
        onChange(forceNegative ? Math.abs(parsed) : parsed);
      }}
      onBlur={() => setFocused(false)}
      className={`w-full rounded-lg border ${forceNegative ? 'pl-7 pr-3' : 'px-3'} py-2 text-right font-mono tabular-nums font-semibold text-sm transition-colors outline-none ${
        disabled
          ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed'
          : forceNegative
            ? 'bg-red-50/40 border-red-300 text-[#B00014] placeholder:text-red-300 focus:border-[#B00014] focus:ring-2 focus:ring-[#B00014]/15'
            : 'bg-white border-slate-300 text-slate-900 focus:border-[#0B1F42] focus:ring-2 focus:ring-[#0B1F42]/15'
      } ${className}`}
    />
  );

  if (!forceNegative) return inputEl;

  return (
    <div className="relative">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-sm font-extrabold text-[#B00014]"
      >
        −
      </span>
      {inputEl}
    </div>
  );
};

function createInitialData(
  sellerName: string,
  societa: RiepilogoScontiCompany = 'Dott. M. Palmucci S.p.A.'
): RiepilogoScontiData {
  return {
    societa,
    tipoVettura: '',
    tipoPagamento: '',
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
    kmZeroAltriCosti: [],
    kmZeroStrisciata: [],
    kmZeroStrisciataPrezzoPattuito: 0,
    rottamazione: false,
    fonteQuotazione: '',
    usatoVgf: false,
    permutaLordo: 0,
    detrIva40: false,
    permutaNetto: 0,
    codiceScontoConcessionaria: '',
    percScontoStandard: 0,
    scontiExtra: [],
    incentivi: [],
    moparDescrizione: '',
    moparDurataMesi: '',
    moparImporto: 0,
    officinaDescrizione: '',
    officinaDurataMesi: '',
    officinaImporto: 0,
    polizzeInsidea: [{ id: makeId(), pacchetto: '', durataMesi: '', importo: 0 }],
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
  };
}

export const RiepilogoScontiForm: React.FC<RiepilogoScontiFormProps> = ({
  userProfile,
  catalog,
  palmucciModels,
  onBack,
  onOpenCatalogManager,
  onOpenPalmucciModelsManager,
  mode = 'create',
  initialSummary = null,
  backLabel = 'Torna alle Pratiche',
  onCreated,
  onBackOfficeSave,
  onSellerFixSave,
}) => {
  const isBackOfficeEdit = mode === 'back_office_edit' && Boolean(initialSummary);
  const isSellerFix = mode === 'seller_fix' && Boolean(initialSummary);
  const isEditingExisting = isBackOfficeEdit || isSellerFix;
  const loggedSellerName = (userProfile.displayName || userProfile.email || '').trim();
  const lockedSellerName =
    isEditingExisting && initialSummary ? initialSummary.sellerName : loggedSellerName;

  const [data, setData] = useState<RiepilogoScontiData>(() =>
    isEditingExisting && initialSummary
      ? {
          ...initialSummary.payload,
          codiceScontoConcessionaria:
            initialSummary.payload.tipoVettura === 'KMZERO'
              ? ''
              : (initialSummary.payload.codiceScontoConcessionaria ?? ''),
          percScontoStandard:
            initialSummary.payload.tipoVettura === 'KMZERO'
              ? 0
              : (initialSummary.payload.percScontoStandard ?? 0),
          incentivi:
            initialSummary.payload.tipoVettura === 'KMZERO'
              ? []
              : (initialSummary.payload.incentivi ?? []),
          tipoCliente:
            initialSummary.payload.tipoCliente ?? initialSummary.tipoCliente ?? 'PRIVATO',
          clienteCognome:
            initialSummary.payload.clienteCognome ?? initialSummary.clienteCognome ?? '',
          clienteNome: initialSummary.payload.clienteNome ?? initialSummary.clienteNome ?? '',
          kmZeroAltriCosti: [],
          kmZeroStrisciata: Array.isArray(initialSummary.payload.kmZeroStrisciata)
            ? initialSummary.payload.kmZeroStrisciata
            : [],
          kmZeroStrisciataPrezzoPattuito:
            Number(initialSummary.payload.kmZeroStrisciataPrezzoPattuito) || 0,
          venditore: initialSummary.sellerName,
          moparDescrizione: initialSummary.payload.moparDescrizione ?? '',
          moparDurataMesi: initialSummary.payload.moparDurataMesi ?? '',
          moparImporto: Number(initialSummary.payload.moparImporto) || 0,
          officinaDescrizione: initialSummary.payload.officinaDescrizione ?? '',
          officinaDurataMesi: initialSummary.payload.officinaDurataMesi ?? '',
          officinaImporto: Number(initialSummary.payload.officinaImporto) || 0,
          polizzeInsidea:
            Array.isArray(initialSummary.payload.polizzeInsidea) &&
            initialSummary.payload.polizzeInsidea.length > 0
              ? initialSummary.payload.polizzeInsidea
              : [{ id: makeId(), pacchetto: '', durataMesi: '', importo: 0 }],
          flexyPrimoCanoneOmaggio: Boolean(initialSummary.payload.flexyPrimoCanoneOmaggio),
          hasMediazione: Boolean(initialSummary.payload.hasMediazione),
          mediazioneNomeSalonista: initialSummary.payload.mediazioneNomeSalonista ?? '',
          mediazioneCosto: Number(initialSummary.payload.mediazioneCosto) || 0,
          hasPresentazione: Boolean(initialSummary.payload.hasPresentazione),
          presentazioneNome: initialSummary.payload.presentazioneNome ?? '',
          presentazioneCosto: initialSummary.payload.hasPresentazione
            ? RIEPILOGO_PRESENTAZIONE_FIXED_COST
            : 0,
        }
      : createInitialData(loggedSellerName)
  );
  const [isStrisciataOpen, setIsStrisciataOpen] = useState<boolean>(() =>
    Boolean(
      isEditingExisting &&
        initialSummary &&
        ((Array.isArray(initialSummary.payload.kmZeroStrisciata) &&
          initialSummary.payload.kmZeroStrisciata.length > 0) ||
          (Number(initialSummary.payload.kmZeroStrisciataPrezzoPattuito) || 0) > 0)
    )
  );
  const [backOfficeNotes, setBackOfficeNotes] = useState<string>(
    isBackOfficeEdit && initialSummary ? initialSummary.backOfficeEditNotes || '' : ''
  );
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formNotice, setFormNotice] = useState<string | null>(null);

  useEffect(() => {
    if (lockedSellerName && data.venditore !== lockedSellerName) {
      setData((prev) => ({ ...prev, venditore: lockedSellerName }));
    }
  }, [lockedSellerName, data.venditore]);

  const isUnlocked = data.tipoVettura !== '' && data.tipoPagamento !== '';
  const isNuova = data.tipoVettura === 'NUOVA';
  const isKmZero = data.tipoVettura === 'KMZERO';
  const isContanti = data.tipoPagamento === 'CONTANTI';
  const isFinanziato = data.tipoPagamento === 'FINANZIATO';
  const isFidelizzante = isFinanziato && data.tipoFinanziamento === 'FIDELIZZANTE';

  const fidelizzanteComplete =
    data.fidMarca.trim() !== '' &&
    data.fidModello.trim() !== '' &&
    data.fidMotore.trim() !== '' &&
    data.fidDurata.trim() !== '' &&
    data.fidKm.trim() !== '' &&
    data.fidVgf > 0;

  const finanziariaUnlocked =
    data.tipoFinanziamento !== '' && (!isFidelizzante || fidelizzanteComplete);
  const gruppoServiziUnlocked = finanziariaUnlocked && data.societaFinanziaria !== '';

  const totals = useMemo(() => computeRiepilogoScontiTotals(data), [data]);
  const showRespUsatoSignature = useMemo(() => hasRiepilogoUsatoOrRottamazione(data), [data]);
  const digitalCertEnabled = isDigitalCertificationEnabledForCompany(
    societaToCompany(data.societa)
  );
  const requiresUsedCert = useMemo(
    () => digitalCertEnabled && hasRiepilogoValuedTradeIn(data),
    [digitalCertEnabled, data]
  );

  const companyBrands =
    data.societa === 'Nuova 4M S.r.l.' ? NUOVA_4M_BRANDS : PALMUCCI_BRANDS;

  const isPalmucciSpa = data.societa === 'Dott. M. Palmucci S.p.A.';
  const allPalmucciModels = useMemo(
    () => (isPalmucciSpa ? palmucciModels?.models ?? [] : []),
    [isPalmucciSpa, palmucciModels]
  );

  const palmucciModelOptions = useMemo<PalmucciSpaModelDiscountItem[]>(() => {
    if (!isPalmucciSpa || allPalmucciModels.length === 0) return [];
    const selectedBrand = data.marca.trim().toUpperCase();
    if (!selectedBrand) return allPalmucciModels;
    const brandMatches = allPalmucciModels.filter(
      (m) => m.marca === selectedBrand || m.marca === ''
    );
    return brandMatches.length > 0 ? brandMatches : allPalmucciModels;
  }, [isPalmucciSpa, allPalmucciModels, data.marca]);

  const matchedPalmucciModel = useMemo(() => {
    if (!isPalmucciSpa || !data.modello.trim()) return null;
    const targetMod = data.modello.trim().toUpperCase();
    const targetBrand = data.marca.trim().toUpperCase();
    return (
      allPalmucciModels.find(
        (m) => m.modello === targetMod && (!targetBrand || !m.marca || m.marca === targetBrand)
      ) ??
      allPalmucciModels.find((m) => m.modello === targetMod) ??
      null
    );
  }, [isPalmucciSpa, allPalmucciModels, data.modello, data.marca]);

  const finanziariaOptions = useMemo(
    () => getCompanyFinanziarie(catalog, data.societa),
    [catalog, data.societa]
  );

  const activeServiceGroup = useMemo(
    () => catalog.serviceGroups.find((g) => g.id === data.gruppoServizi) ?? null,
    [catalog.serviceGroups, data.gruppoServizi]
  );

  const selectedServiziSet = useMemo(
    () => new Set(data.serviziCompresi.map((s) => s.servizio).filter(Boolean)),
    [data.serviziCompresi]
  );

  // Dynamic sequential section numbering (never skips when KM Zero is omitted for NUOVA)
  const secNum = {
    veicolo: '01',
    kmZero: '02',
    permuta: isKmZero ? '03' : '02',
    sconti: isKmZero ? '04' : '03',
    finanziamento: isKmZero ? '05' : '04',
    serviziOpzionali: isFinanziato
      ? isKmZero
        ? '06'
        : '05'
      : isKmZero
        ? '05'
        : '04',
  };

  const updateField = <K extends keyof RiepilogoScontiData>(
    key: K,
    value: RiepilogoScontiData[K]
  ) => {
    setData((prev) => ({ ...prev, [key]: value }));
  };

  const handleSelectCompany = (nextCompany: RiepilogoScontiCompany) => {
    const allowedFin = new Set(getCompanyFinanziarie(catalog, nextCompany));
    const allowedBrands = new Set(
      nextCompany === 'Nuova 4M S.r.l.' ? NUOVA_4M_BRANDS : PALMUCCI_BRANDS
    );
    setData((prev) => ({
      ...prev,
      societa: nextCompany,
      marca: prev.marca && !allowedBrands.has(prev.marca) ? '' : prev.marca,
      codiceScontoConcessionaria:
        prev.tipoVettura !== 'KMZERO' && nextCompany === 'Dott. M. Palmucci S.p.A.'
          ? prev.codiceScontoConcessionaria ?? ''
          : '',
      societaFinanziaria:
        prev.societaFinanziaria && !allowedFin.has(prev.societaFinanziaria)
          ? ''
          : prev.societaFinanziaria,
    }));
  };

  const handleSelectMarca = (nextBrand: string) => {
    setData((prev) => {
      if (prev.societa !== 'Dott. M. Palmucci S.p.A.' || !prev.modello.trim()) {
        return { ...prev, marca: nextBrand };
      }
      const currentEntry = allPalmucciModels.find((m) => m.modello === prev.modello.trim().toUpperCase());
      if (currentEntry && currentEntry.marca && nextBrand && currentEntry.marca !== nextBrand) {
        return {
          ...prev,
          marca: nextBrand,
          modello: '',
          codiceScontoConcessionaria: '',
          percScontoStandard: 0,
        };
      }
      return { ...prev, marca: nextBrand };
    });
  };

  const handleSelectPalmucciModel = (selectedId: string) => {
    if (!selectedId) {
      setData((prev) => ({
        ...prev,
        modello: '',
        codiceScontoConcessionaria: '',
        percScontoStandard: 0,
      }));
      return;
    }
    const found = allPalmucciModels.find((m) => m.id === selectedId);
    if (!found) return;
    setData((prev) => ({
      ...prev,
      marca: found.marca || prev.marca,
      modello: found.modello,
      codiceScontoConcessionaria: prev.tipoVettura === 'KMZERO' ? '' : found.codiceSconto,
      percScontoStandard: prev.tipoVettura === 'KMZERO' ? 0 : found.scontoPerc,
    }));
  };

  const handleToggleRottamazione = (checked: boolean) => {
    setData((prev) => ({
      ...prev,
      rottamazione: checked,
      ...(checked
        ? {
            fonteQuotazione: '',
            usatoVgf: false,
            permutaLordo: 0,
            detrIva40: false,
            permutaNetto: 0,
          }
        : {}),
    }));
  };

  const handleSelectVettura = (next: RiepilogoVetturaType) => {
    if (next === 'NUOVA') {
      setIsStrisciataOpen(false);
    }
    setData((prev) => ({
      ...prev,
      tipoVettura: next,
      ...(next === 'NUOVA'
        ? {
            listinoKmZero: 0,
            scontoKmZero: 0,
            kmZeroAltriCosti: [],
            kmZeroStrisciata: [],
            kmZeroStrisciataPrezzoPattuito: 0,
          }
        : {}),
      ...(next === 'KMZERO'
        ? {
            prezzoLinkFiat: 0,
            percScontoStandard: 0,
            codiceScontoConcessionaria: '',
            incentivi: [],
          }
        : {}),
    }));
  };

  const handleToggleStrisciata = () => {
    setIsStrisciataOpen((prevOpen) => !prevOpen);
  };

  const handleAddKmZeroStrisciataRow = (tipo: RiepilogoKmZeroStrisciataType) => {
    setData((prev) => ({
      ...prev,
      kmZeroStrisciata: [
        ...(prev.kmZeroStrisciata ?? []),
        { id: makeId(), tipo, descrizione: '', importo: 0 },
      ],
    }));
  };

  const handleDuplicateKmZeroStrisciataRow = (
    afterId: string,
    tipo: RiepilogoKmZeroStrisciataType
  ) => {
    setData((prev) => {
      const rows = prev.kmZeroStrisciata ?? [];
      const idx = rows.findIndex((r) => r.id === afterId);
      const newRow: RiepilogoKmZeroStrisciataItem = {
        id: makeId(),
        tipo,
        descrizione: '',
        importo: 0,
      };
      if (idx === -1) {
        return { ...prev, kmZeroStrisciata: [...rows, newRow] };
      }
      const nextRows = [...rows];
      nextRows.splice(idx + 1, 0, newRow);
      return { ...prev, kmZeroStrisciata: nextRows };
    });
  };

  const handleUpdateKmZeroStrisciataRow = (
    id: string,
    patch: Partial<RiepilogoKmZeroStrisciataItem>
  ) => {
    setData((prev) => ({
      ...prev,
      kmZeroStrisciata: (prev.kmZeroStrisciata ?? []).map((row) => {
        if (row.id !== id) return row;
        const nextTipo = patch.tipo ?? row.tipo;
        const keepDesc = kmZeroStrisciataNeedsDescription(nextTipo);
        const nextImporto =
          patch.importo !== undefined
            ? Math.abs(Number.isFinite(patch.importo) ? patch.importo : 0)
            : row.importo;
        return {
          ...row,
          ...patch,
          tipo: nextTipo,
          importo: nextImporto,
          descrizione: keepDesc ? (patch.descrizione ?? row.descrizione) : '',
        };
      }),
    }));
  };

  const handleRemoveKmZeroStrisciataRow = (id: string) => {
    setData((prev) => ({
      ...prev,
      kmZeroStrisciata: (prev.kmZeroStrisciata ?? []).filter((row) => row.id !== id),
    }));
  };

  const handleClearKmZeroStrisciataRows = () => {
    setData((prev) => ({
      ...prev,
      kmZeroStrisciata: [],
    }));
  };

  const handleSelectPagamento = (next: RiepilogoPagamentoType) => {
    setData((prev) => ({
      ...prev,
      tipoPagamento: next,
      polizzeInsidea:
        prev.polizzeInsidea && prev.polizzeInsidea.length > 0
          ? prev.polizzeInsidea
          : [{ id: makeId(), pacchetto: '', durataMesi: '', importo: 0 }],
      ...(next === 'CONTANTI'
        ? {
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
          }
        : {}),
    }));
  };

  const handleToggleDetrIva = (checked: boolean) => {
    setData((prev) => ({
      ...prev,
      detrIva40: checked,
      permutaNetto: checked ? prev.permutaNetto : 0,
    }));
  };

  const handleChangeTipoFinanziamento = (next: RiepilogoFinanziamentoType) => {
    setData((prev) => ({
      ...prev,
      tipoFinanziamento: next,
      ...(next !== 'FIDELIZZANTE'
        ? {
            fidMarca: '',
            fidModello: '',
            fidMotore: '',
            fidDurata: '',
            fidKm: '',
            fidVgf: 0,
          }
        : {}),
      ...(next === ''
        ? { societaFinanziaria: '', gruppoServizi: '', serviziCompresi: [] }
        : {}),
    }));
  };

  const handleChangeFinanziaria = (next: string) => {
    setData((prev) => ({
      ...prev,
      societaFinanziaria: next,
      ...(next === '' ? { gruppoServizi: '', serviziCompresi: [] } : {}),
    }));
  };

  const handleChangeGruppoServizi = (nextGroupId: string) => {
    const grp = catalog.serviceGroups.find((g) => g.id === nextGroupId);
    const validSet = new Set(grp ? grp.services : []);
    setData((prev) => ({
      ...prev,
      gruppoServizi: nextGroupId,
      serviziCompresi: prev.serviziCompresi.filter((item) => validSet.has(item.servizio)),
    }));
  };

  const toggleServizioCompreso = (serviceName: string) => {
    setData((prev) => {
      const exists = prev.serviziCompresi.some((s) => s.servizio === serviceName);
      if (exists) {
        return {
          ...prev,
          serviziCompresi: prev.serviziCompresi.filter((s) => s.servizio !== serviceName),
        };
      }
      return {
        ...prev,
        serviziCompresi: [...prev.serviziCompresi, { id: makeId(), servizio: serviceName }],
      };
    });
  };

  const addScontoExtra = () => {
    setData((prev) => ({
      ...prev,
      scontiExtra: [...prev.scontiExtra, { id: makeId(), descrizione: '', importo: 0 }],
    }));
  };

  const removeScontoExtra = (id: string) => {
    setData((prev) => ({
      ...prev,
      scontiExtra: prev.scontiExtra.filter((item) => item.id !== id),
    }));
  };

  const addIncentivo = () => {
    setData((prev) => ({
      ...prev,
      incentivi: [...prev.incentivi, { id: makeId(), descrizione: '', codice: '', importo: 0 }],
    }));
  };

  const removeIncentivo = (id: string) => {
    setData((prev) => ({
      ...prev,
      incentivi: prev.incentivi.filter((item) => item.id !== id),
    }));
  };

  const addCashPolicyRow = () => {
    setData((prev) => ({
      ...prev,
      polizzeInsidea: [
        ...prev.polizzeInsidea,
        { id: makeId(), pacchetto: '', durataMesi: '', importo: 0 },
      ],
    }));
  };

  const removeCashPolicyRow = (id: string) => {
    setData((prev) => ({
      ...prev,
      polizzeInsidea: prev.polizzeInsidea.filter((item) => item.id !== id),
    }));
  };

  const handleReset = () => {
    if (isEditingExisting && initialSummary) {
      setData({
        ...initialSummary.payload,
        tipoCliente:
          initialSummary.payload.tipoCliente ?? initialSummary.tipoCliente ?? 'PRIVATO',
        clienteCognome:
          initialSummary.payload.clienteCognome ?? initialSummary.clienteCognome ?? '',
        clienteNome: initialSummary.payload.clienteNome ?? initialSummary.clienteNome ?? '',
        venditore: initialSummary.sellerName,
        moparDescrizione: initialSummary.payload.moparDescrizione ?? '',
        moparDurataMesi: initialSummary.payload.moparDurataMesi ?? '',
        moparImporto: Number(initialSummary.payload.moparImporto) || 0,
        officinaDescrizione: initialSummary.payload.officinaDescrizione ?? '',
        officinaDurataMesi: initialSummary.payload.officinaDurataMesi ?? '',
        officinaImporto: Number(initialSummary.payload.officinaImporto) || 0,
        polizzeInsidea:
          Array.isArray(initialSummary.payload.polizzeInsidea) &&
          initialSummary.payload.polizzeInsidea.length > 0
            ? initialSummary.payload.polizzeInsidea
            : [{ id: makeId(), pacchetto: '', durataMesi: '', importo: 0 }],
        kmZeroAltriCosti: [],
        kmZeroStrisciata: Array.isArray(initialSummary.payload.kmZeroStrisciata)
          ? initialSummary.payload.kmZeroStrisciata
          : [],
        kmZeroStrisciataPrezzoPattuito:
          Number(initialSummary.payload.kmZeroStrisciataPrezzoPattuito) || 0,
        flexyPrimoCanoneOmaggio: Boolean(initialSummary.payload.flexyPrimoCanoneOmaggio),
      });
      setIsStrisciataOpen(
        Boolean(
          (Array.isArray(initialSummary.payload.kmZeroStrisciata) &&
            initialSummary.payload.kmZeroStrisciata.length > 0) ||
            (Number(initialSummary.payload.kmZeroStrisciataPrezzoPattuito) || 0) > 0
        )
      );
      if (isBackOfficeEdit) {
        setBackOfficeNotes(initialSummary.backOfficeEditNotes || '');
      }
    } else {
      setData(createInitialData(loggedSellerName, data.societa));
      setIsStrisciataOpen(false);
    }
    setFormError(null);
    setFormNotice(null);
  };

  const handleSubmitForm = async (sendDirectlyToCertifier = false) => {
    setFormError(null);
    setFormNotice(null);

    if (!isUnlocked) {
      setFormError('Seleziona prima Tipologia Vettura (Nuova / Km Zero) e Modalità di Pagamento.');
      return;
    }
    if ((data.tipoCliente || 'PRIVATO') === 'AZIENDA') {
      if (!data.clienteCognome.trim()) {
        setFormError('Inserisci la Ragione Sociale del cliente azienda prima di salvare.');
        return;
      }
    } else if (!data.clienteCognome.trim() || !data.clienteNome.trim()) {
      setFormError('Inserisci Cognome e Nome del cliente prima di salvare.');
      return;
    }
    if (!data.marca.trim() || !data.modello.trim()) {
      setFormError('Compila almeno Marca e Modello del veicolo prima di salvare.');
      return;
    }
    if (data.hasMediazione && !(data.mediazioneNomeSalonista || '').trim()) {
      setFormError('Inserisci il Nome del Salonista per la Mediazione selezionata.');
      return;
    }
    if (data.hasPresentazione && !(data.presentazioneNome || '').trim()) {
      setFormError('Inserisci il Nome del Presentatore per la Presentazione selezionata.');
      return;
    }

    setSubmitting(true);
    try {
      if (isBackOfficeEdit && onBackOfficeSave) {
        await onBackOfficeSave(data, backOfficeNotes, sendDirectlyToCertifier);
        return;
      }
      if (isSellerFix && onSellerFixSave) {
        await onSellerFixSave(data);
        return;
      }
      const created = await createDiscountSummary(data, userProfile);
      const boTeam = getBackOfficeTeamLabel(created.company);
      setFormNotice(
        `Riepilogo Sconti ${created.protocollo} salvato e inviato direttamente a ${boTeam} per verifica e inoltro al Resp. Vendite Nuovo.`
      );
      if (onCreated) {
        onCreated(created);
      }
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Errore durante il salvataggio del Riepilogo Sconti.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 outline-none focus:border-[#0B1F42] focus:ring-2 focus:ring-[#0B1F42]/15 transition-colors';
  const selectCls =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-[#0B1F42] focus:ring-2 focus:ring-[#0B1F42]/15 transition-colors cursor-pointer';
  const labelCls = 'block text-xs font-semibold text-slate-600 mb-1.5';

  const deltaMeta =
    totals.delta > 0.005
      ? {
          textCls: 'text-[#B00014]',
          boxCls: 'bg-red-50/75 border-red-200',
          label: 'Sforamento / Extra Sconto',
          formatted: `+${formatEuro(totals.delta)}`,
        }
      : totals.delta < -0.005
        ? {
            textCls: 'text-emerald-700',
            boxCls: 'bg-emerald-50/75 border-emerald-200',
            label: 'Margine Favorevole',
            formatted: `-${formatEuro(Math.abs(totals.delta))}`,
          }
        : {
            textCls: 'text-[#0B1F42]',
            boxCls: 'bg-slate-50 border-slate-200',
            label: 'Quadratura Esatta',
            formatted: formatEuro(0),
          };

  const showLeftStrisciataRail = isUnlocked && isKmZero && isStrisciataOpen;

  return (
    <div
      className={`${
        showLeftStrisciataRail ? 'max-w-[1680px]' : 'max-w-7xl'
      } mx-auto py-3 sm:py-5 space-y-5`}
    >
      {/* Executive Header Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:border-[#0B1F42] text-xs font-semibold text-slate-700 hover:text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{backLabel}</span>
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 truncate">
              <span>
                {isBackOfficeEdit
                  ? `Modifica Back Office · ${initialSummary?.protocollo}`
                  : isSellerFix
                    ? `Correzione Richiesta dal Back Office · ${initialSummary?.protocollo}`
                    : 'Nuova Pratica da Certificare'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="text-[#0B1F42] font-bold">{data.societa}</span>
            </div>
            <h1 className="font-display text-lg sm:text-xl font-extrabold text-[#0B1F42] tracking-tight truncate">
              {isBackOfficeEdit
                ? 'Modifica Back Office — Riepilogo Sconti Nuovo Km Zero'
                : isSellerFix
                  ? 'Correggi e Reinvia Riepilogo Sconti Nuovo Km Zero'
                  : 'Compila Riepilogo Sconti Nuovo Km Zero'}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onOpenPalmucciModelsManager && !isEditingExisting && isPalmucciSpa && (
            <button
              type="button"
              onClick={onOpenPalmucciModelsManager}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-700 text-emerald-900 hover:text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Car className="w-3.5 h-3.5" />
              <span>Modelli Palmucci S.p.A. ({allPalmucciModels.length})</span>
            </button>
          )}
          {onOpenCatalogManager && !isEditingExisting && (
            <button
              type="button"
              onClick={onOpenCatalogManager}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#0B1F42]/25 bg-[#0B1F42]/5 hover:bg-[#0B1F42] text-[#0B1F42] hover:text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Gestisci Finanziarie & Servizi</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleReset}
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isEditingExisting ? 'Ripristina Valori' : 'Azzera Campi'}</span>
          </button>
          {isBackOfficeEdit ? (
            <>
              <button
                type="button"
                disabled={!isUnlocked || submitting}
                onClick={() => handleSubmitForm(false)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  isUnlocked && !submitting
                    ? digitalCertEnabled
                      ? 'bg-amber-600 hover:bg-amber-700 text-white cursor-pointer shadow-sm'
                      : 'bg-[#B00014] hover:bg-[#8E0010] text-white cursor-pointer shadow-sm'
                    : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                }`}
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>{submitting ? 'Salvataggio...' : 'Salva Modifiche'}</span>
              </button>
              {digitalCertEnabled && (
                <button
                  type="button"
                  disabled={!isUnlocked || submitting}
                  onClick={() => handleSubmitForm(true)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                    isUnlocked && !submitting
                      ? 'bg-[#B00014] hover:bg-[#8E0010] text-white cursor-pointer shadow-sm'
                      : 'bg-slate-200 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>
                    {requiresUsedCert
                      ? 'Salva e Invia a Certificazione (Nuovo + Usato)'
                      : 'Salva e Invia a Resp. Vendite Nuovo'}
                  </span>
                </button>
              )}
            </>
          ) : isSellerFix ? (
            <button
              type="button"
              disabled={!isUnlocked || submitting}
              onClick={() => handleSubmitForm(false)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                isUnlocked && !submitting
                  ? 'bg-[#B00014] hover:bg-[#8E0010] text-white cursor-pointer shadow-sm'
                  : 'bg-slate-200 text-slate-500 cursor-not-allowed'
              }`}
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>
                {submitting ? 'Salvataggio...' : 'Salva Correzioni e Reinvia al Back Office'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              disabled={!isUnlocked || submitting}
              onClick={() => handleSubmitForm(false)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                isUnlocked && !submitting
                  ? 'bg-[#B00014] hover:bg-[#8E0010] text-white cursor-pointer shadow-sm'
                  : 'bg-slate-200 text-slate-500 cursor-not-allowed'
              }`}
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>
                {submitting
                  ? 'Salvataggio...'
                  : `Salva e Invia a ${
                      data.societa === 'Nuova 4M S.r.l.'
                        ? 'Back Office Nuova 4M'
                        : 'Back Office Palmucci'
                    }`}
              </span>
            </button>
          )}
        </div>
      </div>

      {formError && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-[#B00014] text-xs font-semibold">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      {formNotice && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{formNotice}</span>
        </div>
      )}

      {isSellerFix && initialSummary?.reopenRequest && (
        <div className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-4 sm:p-5 space-y-2 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1 text-xs text-amber-950 flex-1">
              <div className="font-display font-extrabold text-sm text-amber-900">
                File riaperto dal Back Office per correzione · {initialSummary.protocollo}
              </div>
              <p className="text-[11px] text-amber-800">
                Riaperto da <strong>{initialSummary.reopenRequest.reopenedByName}</strong> il{' '}
                <strong>{formatRiepilogoTimestamp(initialSummary.reopenRequest.reopenedAt)}</strong>
              </p>
              {initialSummary.reopenRequest.note && (
                <div className="mt-2 bg-white border border-amber-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 font-semibold leading-relaxed">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-700 block mb-0.5">
                    Indicazioni Back Office su cosa sistemare:
                  </span>
                  {initialSummary.reopenRequest.note}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {isBackOfficeEdit && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-950 leading-relaxed">
              {digitalCertEnabled ? (
                <>
                  <strong>Area Verifica e Modifica Back Office:</strong> puoi correggere i dati e
                  scegliere <strong>“Salva Modifiche”</strong> oppure{' '}
                  <strong>
                    {requiresUsedCert
                      ? '“Salva e Invia a Certificazione (Nuovo + Usato)”'
                      : '“Salva e Invia a Resp. Vendite Nuovo”'}
                  </strong>{' '}
                  per trasmettere subito la pratica alla certificazione. Se il documento era già
                  certificato, la modifica annulla le firme precedenti e richiede una nuova
                  certificazione prima della stampa PDF.
                </>
              ) : (
                <>
                  <strong>Area Verifica e Modifica Back Office Palmucci:</strong> puoi correggere i
                  dati e salvare direttamente con <strong>“Salva Modifiche”</strong>. La
                  certificazione digitale è disattivata per {data.societa} e il PDF rimane subito
                  stampabile dal Back Office.
                </>
              )}
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-amber-900 mb-1">
              Nota / Motivazione Modifica Back Office (opzionale)
            </label>
            <input
              type="text"
              maxLength={1000}
              value={backOfficeNotes}
              onChange={(e) => setBackOfficeNotes(e.target.value)}
              placeholder="Es. Verificato importo incentivo / rata finanziamento su contratto..."
              className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-amber-600"
            />
          </div>
        </div>
      )}

      {/* Executive Deal Configuration Strip */}
      <section className="bg-[#0B1F42] text-white rounded-2xl p-5 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-sky-300 uppercase tracking-wider">
              Impostazione Pratica &amp; Iter Operativo
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              {digitalCertEnabled
                ? 'Iter Nuova 4M S.r.l.: Venditore → Controllo & Verifica Massimiliano Parenti (+ Maurizio Muffi se con usato) → Back Office Nuova 4M abilita stampa PDF certificato.'
                : 'Iter Palmucci: Venditore → Back Office Palmucci (verifica, modifica, riapertura e stampa PDF diretta · certificazione digitale non attiva).'}
            </p>
          </div>
          <div className="text-xs text-slate-300 whitespace-nowrap">
            Venditore: <strong className="text-white">{lockedSellerName}</strong>
          </div>
        </div>

        {/* Company Selector */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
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

      {/* Guided 2-Step Configuration Panel: Tipo di Vettura + Tipologia di Pagamento */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-bold text-[#0B1F42]">
              Configurazione Pratica
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {!isUnlocked
                ? 'Seleziona 1 opzione nel Passaggio 1 e 1 opzione nel Passaggio 2 per aprire la scheda.'
                : 'Configurazione attiva: puoi cambiare tipo vettura o pagamento in qualsiasi momento.'}
            </p>
          </div>
          {isUnlocked ? (
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 whitespace-nowrap">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {isNuova ? 'Vettura Nuova' : 'Vettura Km Zero'} ·{' '}
                {isFinanziato ? 'Rateale / Leasing / Noleggio' : 'Contanti'}
              </span>
            </div>
          ) : (
            <div className="text-xs font-semibold text-[#B00014] tabular-nums whitespace-nowrap">
              {(data.tipoVettura ? 1 : 0) + (data.tipoPagamento ? 1 : 0)} di 2 passaggi completati
            </div>
          )}
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* PASSAGGIO 1: Tipo di Vettura */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${
                    data.tipoVettura
                      ? 'bg-emerald-600 text-white'
                      : 'bg-[#0B1F42] text-white'
                  }`}
                >
                  {data.tipoVettura ? <Check className="w-3.5 h-3.5" /> : '1'}
                </span>
                <span className="font-display text-sm font-bold text-[#0B1F42]">
                  Tipo di Vettura
                </span>
              </div>
              {data.tipoVettura ? (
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
                    value: 'NUOVA',
                    label: 'Vettura Nuova',
                    description: 'Auto nuova da immatricolare',
                  },
                  {
                    value: 'KMZERO',
                    label: 'Vettura Km Zero',
                    description: 'Auto già immatricolata / Km 0',
                  },
                ] as Array<{
                  value: Exclude<RiepilogoVetturaType, ''>;
                  label: string;
                  description: string;
                }>
              ).map((item) => {
                const active = data.tipoVettura === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSelectVettura(item.value)}
                    className={`group text-left flex items-center gap-3 p-3.5 min-h-[68px] rounded-xl border-2 transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0B1F42] focus-visible:ring-offset-2 ${
                      active
                        ? 'bg-[#FFF5F5] border-[#B00014] shadow-xs'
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
                      <Car className="w-4 h-4" />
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

          {/* PASSAGGIO 2: Tipologia di Pagamento */}
          <div className="space-y-3 lg:border-l lg:border-slate-200 lg:pl-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 tabular-nums ${
                    data.tipoPagamento
                      ? 'bg-emerald-600 text-white'
                      : data.tipoVettura
                        ? 'bg-[#B00014] text-white'
                        : 'bg-[#0B1F42] text-white'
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
                  {data.tipoVettura ? 'Ora scegli il pagamento' : 'Clicca 1 opzione'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(
                [
                  {
                    value: 'CONTANTI',
                    label: 'Contanti',
                    description: 'Saldo diretto o bonifico',
                    icon: Wallet,
                  },
                  {
                    value: 'FINANZIATO',
                    label: 'Rateale / Leasing / Noleggio',
                    description: 'Finanziaria, leasing o noleggio',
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
                        : data.tipoVettura && !data.tipoPagamento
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
              {!data.tipoVettura && !data.tipoPagamento ? (
                <>
                  Per iniziare, clicca su una scelta nel <strong>Passaggio 1 (Tipo di Vettura)</strong>{' '}
                  e una nel <strong>Passaggio 2 (Tipologia di Pagamento)</strong>.
                </>
              ) : data.tipoVettura ? (
                <>
                  Passaggio 1 completato. Ora clicca su <strong>Contanti</strong> oppure{' '}
                  <strong>Rateale / Leasing / Noleggio</strong> nel Passaggio 2 per aprire la scheda.
                </>
              ) : (
                <>
                  Passaggio 2 completato. Ora clicca su <strong>Vettura Nuova</strong> oppure{' '}
                  <strong>Vettura Km Zero</strong> nel Passaggio 1 per aprire la scheda.
                </>
              )}
            </span>
          </div>
        )}
      </section>

      {/* Progressive Gate: Show Executive Deal Desk Workspace once unlocked (with Left Strisciata Rail on KM0) */}
      {!isUnlocked ? null : (
        <div
          className={
            showLeftStrisciataRail
              ? 'grid grid-cols-1 xl:grid-cols-[340px_minmax(0,1fr)_310px] 2xl:grid-cols-[370px_minmax(0,1fr)_330px] gap-5 items-start'
              : 'grid grid-cols-1 xl:grid-cols-12 gap-6 items-start'
          }
        >
          {/* LEFT STICKY STRISCIATA DI CONTROLLO RAIL (solo KM Zero quando aperta) */}
          {showLeftStrisciataRail && (
            <aside className="xl:sticky xl:top-20">
              <div className="rounded-2xl border-2 border-[#0B1F42]/25 bg-white shadow-[0_2px_12px_rgba(11,31,66,0.08)] overflow-hidden">
                {/* Rail Header */}
                <div className="px-3.5 py-3 bg-[#0B1F42] text-white flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Calculator className="w-4 h-4 text-sky-300 shrink-0" />
                    <span className="font-display text-xs font-extrabold uppercase tracking-wide truncate">
                      Strisciata di Controllo KM0
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {(data.kmZeroStrisciata?.length ?? 0) > 0 && (
                      <button
                        type="button"
                        onClick={handleClearKmZeroStrisciataRows}
                        title="Svuota tutte le voci aggiunte"
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-[10px] font-semibold text-white transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Svuota</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsStrisciataOpen(false)}
                      title="Chiudi pannello Strisciata"
                      className="p-1 rounded-md bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="p-3.5 space-y-2.5 bg-slate-50/50">
                  {/* Fixed Automatic First Row: Prezzo Auto KM Zero */}
                  <div className="px-3 py-2.5 rounded-xl bg-blue-50/90 border border-blue-200 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] font-extrabold uppercase tracking-wide text-[#0B1F42] leading-tight">
                        Prezzo Auto KM Zero
                      </div>
                      <div className="text-[10px] font-semibold text-blue-800/80">
                        Automatico = Prezzo KM0
                      </div>
                    </div>
                    <div className="font-mono tabular-nums text-sm font-extrabold text-[#0B1F42] shrink-0">
                      {formatEuro(totals.prezzoKmZero)}
                    </div>
                  </div>

                  {/* Dropdown Menu to add voci */}
                  <div>
                    <select
                      aria-label="Scegli voce da aggiungere alla strisciata di controllo"
                      value=""
                      onChange={(e) => {
                        const val = e.target.value as RiepilogoKmZeroStrisciataType | '';
                        if (val) {
                          handleAddKmZeroStrisciataRow(val);
                        }
                      }}
                      className="w-full rounded-lg border border-[#0B1F42]/35 bg-white px-2.5 py-2 text-xs font-semibold text-[#0B1F42] focus:border-[#0B1F42] focus:ring-2 focus:ring-[#0B1F42]/15 outline-none cursor-pointer"
                    >
                      <option value="">+ Aggiungi voce alla strisciata...</option>
                      {KM_ZERO_STRISCIATA_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.isNegative ? '(−) ' : '(+) '}
                          {opt.label}
                          {opt.requiresDescription ? ' (desc.)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Added Rows List */}
                  {(data.kmZeroStrisciata?.length ?? 0) === 0 ? (
                    <div className="px-3 py-2.5 rounded-xl border border-dashed border-slate-300 bg-white/80 text-[11px] text-slate-500 text-center">
                      Scegli dal menu sopra solo le voci da inserire.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[38vh] overflow-y-auto pr-0.5">
                      {(data.kmZeroStrisciata ?? []).map((row) => {
                        const optMeta = KM_ZERO_STRISCIATA_OPTIONS.find(
                          (o) => o.value === row.tipo
                        );
                        const needsDesc = Boolean(optMeta?.requiresDescription);
                        const isNeg = isKmZeroStrisciataNegative(row.tipo);
                        return (
                          <div
                            key={row.id}
                            className={`p-2.5 rounded-xl border space-y-2 transition-colors ${
                              isNeg
                                ? 'bg-red-50/60 border-red-200'
                                : 'bg-white border-slate-200'
                            }`}
                          >
                            <div className="flex items-center gap-1.5">
                              <select
                                aria-label="Voce strisciata di controllo"
                                value={row.tipo}
                                onChange={(e) =>
                                  handleUpdateKmZeroStrisciataRow(row.id, {
                                    tipo: e.target.value as RiepilogoKmZeroStrisciataType,
                                  })
                                }
                                className={`flex-1 min-w-0 rounded-lg border px-2 py-1.5 text-xs font-bold outline-none ${
                                  isNeg
                                    ? 'text-[#B00014] border-red-300 bg-white focus:border-[#B00014]'
                                    : 'text-[#0B1F42] border-slate-300 bg-white focus:border-[#0B1F42]'
                                }`}
                              >
                                {KM_ZERO_STRISCIATA_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.isNegative ? '(−) ' : '(+) '}
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                onClick={() =>
                                  handleDuplicateKmZeroStrisciataRow(row.id, row.tipo)
                                }
                                title={`Duplica "${optMeta?.label || 'voce'}"`}
                                className="p-1.5 rounded-lg text-[#0B1F42] hover:bg-blue-50 transition-colors cursor-pointer shrink-0"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveKmZeroStrisciataRow(row.id)}
                                title="Rimuovi riga"
                                className="p-1.5 rounded-lg text-slate-400 hover:text-[#B00014] hover:bg-red-50 transition-colors cursor-pointer shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {needsDesc && (
                              <input
                                type="text"
                                maxLength={140}
                                value={row.descrizione}
                                onChange={(e) =>
                                  handleUpdateKmZeroStrisciataRow(row.id, {
                                    descrizione: e.target.value,
                                  })
                                }
                                placeholder={optMeta?.placeholder || 'Descrizione voce...'}
                                className={`w-full rounded-lg border bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none ${
                                  isNeg
                                    ? 'border-red-200 focus:border-[#B00014]'
                                    : 'border-slate-300 focus:border-[#0B1F42]'
                                }`}
                              />
                            )}

                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                                  isNeg ? 'text-[#B00014]' : 'text-slate-500'
                                }`}
                              >
                                {isNeg ? 'Importo (− €)' : 'Importo (+ €)'}
                              </span>
                              <div className="w-36">
                                <CurrencyInput
                                  ariaLabel={`Importo ${optMeta?.label || 'voce strisciata'}`}
                                  value={row.importo}
                                  forceNegative={isNeg}
                                  onChange={(val) =>
                                    handleUpdateKmZeroStrisciataRow(row.id, { importo: val })
                                  }
                                  className="py-1.5 text-xs"
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Subtotal: Totale Voci Strisciata */}
                  <div className="px-3 py-2 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-600">
                        Totale Voci
                      </div>
                      <div className="text-[10px] font-mono tabular-nums text-slate-400">
                        +{formatEuro(totals.totaleStrisciataPositivi)} / −
                        {formatEuro(totals.totaleStrisciataNegativi)}
                      </div>
                    </div>
                    <span className="font-mono tabular-nums text-sm font-extrabold text-[#0B1F42] shrink-0">
                      {formatEuro(totals.totaleStrisciataKmZero)}
                    </span>
                  </div>

                  {/* Fixed Bottom Row: Prezzo Pattuito */}
                  <div className="p-3 rounded-xl bg-amber-50/90 border-2 border-amber-300 space-y-1.5">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-[11px] font-extrabold uppercase tracking-wide text-[#0B1F42]">
                        Prezzo Pattuito
                      </span>
                      <span className="text-[10px] font-bold text-amber-900">
                        Richiesto cliente
                      </span>
                    </div>
                    <CurrencyInput
                      ariaLabel="Prezzo Pattuito"
                      value={data.kmZeroStrisciataPrezzoPattuito ?? 0}
                      onChange={(val) =>
                        updateField('kmZeroStrisciataPrezzoPattuito', Math.max(0, val))
                      }
                      className="border-amber-400 bg-white text-sm font-extrabold text-[#0B1F42] py-1.5"
                    />
                  </div>

                  {/* Compact Live Verification Box */}
                  <div
                    className={`rounded-xl border p-3 space-y-2 ${
                      totals.strisciataQuadraConDelta
                        ? 'bg-emerald-50 border-emerald-300'
                        : 'bg-red-50 border-red-300'
                    }`}
                  >
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-white/90 rounded-lg px-2.5 py-1.5 border border-slate-200/80">
                        <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                          Delta Strisciata
                        </div>
                        <div className="font-mono tabular-nums text-xs font-extrabold text-[#0B1F42] mt-0.5">
                          {totals.deltaStrisciataKmZero > 0.005
                            ? `+${formatEuro(totals.deltaStrisciataKmZero)}`
                            : totals.deltaStrisciataKmZero < -0.005
                              ? `-${formatEuro(Math.abs(totals.deltaStrisciataKmZero))}`
                              : formatEuro(0)}
                        </div>
                      </div>
                      <div className="bg-white/90 rounded-lg px-2.5 py-1.5 border border-slate-200/80">
                        <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                          Delta Contratto
                        </div>
                        <div
                          className={`font-mono tabular-nums text-xs font-extrabold mt-0.5 ${deltaMeta.textCls}`}
                        >
                          {deltaMeta.formatted}
                        </div>
                      </div>
                    </div>

                    <div
                      className={`flex items-center justify-between gap-1.5 text-[11px] font-extrabold ${
                        totals.strisciataQuadraConDelta ? 'text-emerald-800' : 'text-[#B00014]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1 min-w-0">
                        {totals.strisciataQuadraConDelta ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span className="truncate">
                          {totals.strisciataQuadraConDelta
                            ? 'Verifica OK (= Delta)'
                            : 'Scostamento vs Delta'}
                        </span>
                      </span>
                      <span className="font-mono tabular-nums shrink-0">
                        {totals.strisciataQuadraConDelta
                          ? '€ 0,00'
                          : `${totals.scostamentoStrisciataDelta > 0 ? '+' : '-'}${formatEuro(
                              Math.abs(totals.scostamentoStrisciataDelta)
                            )}`}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </aside>
          )}

          {/* MAIN WORKSPACE */}
          <div className={showLeftStrisciataRail ? 'min-w-0 space-y-5' : 'xl:col-span-8 space-y-5'}>
            {/* SECTION 01: IDENTIFICAZIONE CLIENTE E VEICOLO */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-extrabold text-[#B00014]">
                    {secNum.veicolo}
                  </span>
                  <h2 className="font-display text-sm font-bold text-[#0B1F42]">
                    Identificazione Cliente e Veicolo
                  </h2>
                </div>
                <span className="text-xs font-semibold text-slate-500">
                  {isNuova ? 'Vettura Nuova' : 'Vettura Km Zero'}
                </span>
              </div>

              <div className="p-5 space-y-4">
                {/* Tipologia Cliente + Dati Cliente */}
                <div className="space-y-3 pb-3 border-b border-slate-100">
                  <ClientTypeSelector
                    value={data.tipoCliente || 'PRIVATO'}
                    onChange={(next) =>
                      setData((prev) => ({
                        ...prev,
                        tipoCliente: next,
                        clienteNome: next === 'AZIENDA' ? '' : prev.clienteNome,
                      }))
                    }
                  />
                  {(data.tipoCliente || 'PRIVATO') === 'AZIENDA' ? (
                    <div>
                      <label className={labelCls}>
                        Ragione Sociale <span className="text-[#B00014]">*</span>
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={data.clienteCognome}
                        onChange={(e) => updateField('clienteCognome', e.target.value.toUpperCase())}
                        placeholder="Es. ROSSI IMPIANTI S.R.L."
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
                          onChange={(e) => updateField('clienteCognome', e.target.value.toUpperCase())}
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

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    <label className={labelCls}>Marca Veicolo</label>
                    <select
                      value={data.marca}
                      onChange={(e) => handleSelectMarca(e.target.value)}
                      className={`${selectCls} uppercase`}
                    >
                      <option value="">-- Seleziona marca --</option>
                      {companyBrands.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={labelCls}>
                      Modello
                      {isPalmucciSpa && palmucciModelOptions.length > 0 && (
                        <span className="ml-1.5 text-[10px] font-bold text-emerald-700">
                          (Listino Palmucci)
                        </span>
                      )}
                    </label>
                    {isPalmucciSpa && palmucciModelOptions.length > 0 ? (
                      <div className="space-y-1">
                        <select
                          value={
                            matchedPalmucciModel
                              ? matchedPalmucciModel.id
                              : data.modello.trim()
                                ? '__LEGACY__'
                                : ''
                          }
                          onChange={(e) => {
                            if (e.target.value === '__LEGACY__') return;
                            handleSelectPalmucciModel(e.target.value);
                          }}
                          className={`${selectCls} uppercase font-semibold`}
                        >
                          <option value="">-- Seleziona modello Palmucci --</option>
                          {!matchedPalmucciModel && data.modello.trim() && (
                            <option value="__LEGACY__">{data.modello} (valore precedente)</option>
                          )}
                          {palmucciModelOptions.map((item) => (
                            <option key={item.id} value={item.id}>
                              {!data.marca && item.marca
                                ? `${item.marca} · ${item.modello}`
                                : item.modello}
                              {!isKmZero && item.codiceSconto ? ` [${item.codiceSconto}]` : ''}
                            </option>
                          ))}
                        </select>
                        {!isKmZero && data.codiceScontoConcessionaria && (
                          <div className="text-[10px] font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2 py-0.5 truncate">
                            Cod. Sconto Auto: {data.codiceScontoConcessionaria}
                            {data.percScontoStandard > 0
                              ? ` (${data.percScontoStandard.toFixed(1).replace('.', ',')}%)`
                              : ''}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <input
                          type="text"
                          value={data.modello}
                          onChange={(e) => updateField('modello', e.target.value.toUpperCase())}
                          placeholder="Es. Grande Panda, XC40..."
                          className={`${inputCls} uppercase font-semibold`}
                        />
                        {isPalmucciSpa && (
                          <p className="text-[10px] text-slate-500">
                            Nessun modello caricato in listino: Back Office Palmucci può caricare
                            l’elenco.
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className={labelCls}>Allestimento</label>
                    <input
                      type="text"
                      value={data.allestimento}
                      onChange={(e) => updateField('allestimento', e.target.value.toUpperCase())}
                      placeholder="Es. La Prima, Plus..."
                      className={`${inputCls} uppercase font-semibold`}
                    />
                  </div>

                  <div>
                    <label className={labelCls}>Data Contratto</label>
                    <input
                      type="date"
                      value={data.dataContratto}
                      onChange={(e) => updateField('dataContratto', e.target.value)}
                      className={`${inputCls} font-mono tabular-nums`}
                    />
                  </div>
                </div>

                {/* Second row strictly adapts: Prezzo Link Fiat shown ONLY for NUOVA */}
                <div
                  className={`grid grid-cols-1 ${
                    isNuova ? 'sm:grid-cols-3' : 'sm:grid-cols-2'
                  } gap-4 pt-3 border-t border-slate-100 items-end`}
                >
                  <div>
                    <label className={labelCls}>Numero Telaio (VIN)</label>
                    <input
                      type="text"
                      value={data.telaio}
                      onChange={(e) => updateField('telaio', e.target.value.toUpperCase())}
                      placeholder="Inserisci numero telaio..."
                      className={`${inputCls} font-mono uppercase tracking-wider`}
                    />
                  </div>

                  <div>
                    <label className={labelCls}>
                      Venditore <span className="text-slate-400 font-normal">(Automatico)</span>
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={data.venditore}
                      className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-[#0B1F42] uppercase cursor-default outline-none"
                    />
                  </div>

                  {isNuova && (
                    <div className="rounded-xl px-3.5 py-2.5 bg-blue-50/70 border border-blue-200">
                      <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                        {data.societa === 'Nuova 4M S.r.l.'
                          ? 'Prezzo Listino / Link Casa Madre'
                          : 'Prezzo Link Fiat'}
                      </label>
                      <CurrencyInput
                        ariaLabel="Prezzo Link Fiat"
                        value={data.prezzoLinkFiat}
                        onChange={(val) => updateField('prezzoLinkFiat', val)}
                        className="border-blue-300 text-blue-900"
                      />
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* SECTION 02 (ONLY WHEN KM ZERO): CONFIGURAZIONE KM ZERO */}
            {isKmZero && (
              <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-extrabold text-[#B00014]">
                      {secNum.kmZero}
                    </span>
                    <h2 className="font-display text-sm font-bold text-[#0B1F42]">
                      Configurazione KM Zero
                    </h2>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-bold text-[#0B1F42]">
                    Netto KM0: {formatEuro(totals.prezzoKmZero)}
                  </span>
                </div>

                <div className="p-5 space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                    <div>
                      <label className={labelCls}>Prezzo Listino KM Zero</label>
                      <CurrencyInput
                        ariaLabel="Prezzo Listino KM Zero"
                        value={data.listinoKmZero}
                        onChange={(val) => updateField('listinoKmZero', val)}
                      />
                    </div>
                    <div>
                      <label className={labelCls}>Sconto KM Zero</label>
                      <CurrencyInput
                        ariaLabel="Sconto KM Zero"
                        value={data.scontoKmZero}
                        onChange={(val) => updateField('scontoKmZero', val)}
                      />
                    </div>
                    <div className="rounded-xl px-4 py-2.5 bg-slate-50 border border-slate-200 flex flex-col justify-center">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                          Prezzo KM Zero
                        </span>
                        <span className="font-mono tabular-nums text-base font-extrabold text-[#0B1F42]">
                          {formatEuro(totals.prezzoKmZero)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Access Bar: Crea Strisciata di Controllo (opens on the Left Side) */}
                  <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                        Strisciata di Controllo KM Zero
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {isStrisciataOpen
                          ? 'Aperta nella colonna a sinistra dello schermo e posizionata sul lato sinistro in stampa PDF.'
                          : 'Apri il pannello sul lato sinistro per inserire le voci, il Prezzo Pattuito e verificare il Delta.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {totals.hasKmZeroStrisciata && (
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border font-mono tabular-nums text-xs font-extrabold ${
                            totals.strisciataQuadraConDelta
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                              : 'bg-red-50 border-red-200 text-[#B00014]'
                          }`}
                        >
                          {totals.strisciataQuadraConDelta ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5" />
                          )}
                          <span>
                            Delta:{' '}
                            {totals.deltaStrisciataKmZero > 0.005
                              ? `+${formatEuro(totals.deltaStrisciataKmZero)}`
                              : totals.deltaStrisciataKmZero < -0.005
                                ? `-${formatEuro(Math.abs(totals.deltaStrisciataKmZero))}`
                                : formatEuro(0)}
                          </span>
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={handleToggleStrisciata}
                        className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shadow-xs ${
                          isStrisciataOpen
                            ? 'bg-slate-200 hover:bg-slate-300 text-[#0B1F42]'
                            : 'bg-[#0B1F42] hover:bg-[#16356B] text-white'
                        }`}
                      >
                        <Calculator className="w-4 h-4" />
                        <span>
                          {isStrisciataOpen
                            ? 'Chiudi Strisciata (Sinistra)'
                            : totals.hasKmZeroStrisciata
                              ? 'Apri Strisciata di Controllo'
                              : 'Crea Strisciata di Controllo'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* SECTION 02/03: PERMUTA / VALUTAZIONE USATO */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-extrabold text-[#B00014]">
                    {secNum.permuta}
                  </span>
                  <h2 className="font-display text-sm font-bold text-[#0B1F42]">
                    Permuta / Valutazione Usato
                  </h2>
                </div>
                <div className="flex items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-[#B00014] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={data.rottamazione}
                      onChange={(e) => handleToggleRottamazione(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-[#B00014] focus:ring-[#B00014]"
                    />
                    <span>ROTTAMAZIONE</span>
                  </label>
                  <label
                    className={`inline-flex items-center gap-2 text-xs font-bold select-none ${
                      data.rottamazione
                        ? 'text-slate-400 cursor-not-allowed'
                        : 'text-slate-700 cursor-pointer'
                    }`}
                  >
                    <input
                      type="checkbox"
                      disabled={data.rottamazione}
                      checked={data.usatoVgf}
                      onChange={(e) => updateField('usatoVgf', e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-[#0B1F42] focus:ring-[#0B1F42] disabled:opacity-40"
                    />
                    <span>USATO VGF</span>
                  </label>
                </div>
              </div>

              <div className="p-5 space-y-4">
                {data.rottamazione && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-red-50/75 border border-red-200 text-xs font-semibold text-[#B00014]">
                    Rottamazione selezionata: il valore usato è fissato di default a{' '}
                    <span className="font-mono tabular-nums font-bold">€ 0,00</span> senza
                    possibilità di modifica.
                    {digitalCertEnabled
                      ? ' (Certificazione richiesta solo al Resp. Vendite Nuovo).'
                      : ''}
                  </div>
                )}

                {requiresUsedCert && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-indigo-50 border border-indigo-200 text-xs text-indigo-950 flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
                    <span>
                      <strong>Usato di valore rilevato:</strong> la certificazione del Riepilogo
                      Sconti richiederà la <strong>doppia firma digitale</strong> sia del{' '}
                      <strong>Resp. Vendite Nuovo</strong> sia del{' '}
                      <strong>
                        Referente Usato (Stefano Palmucci · {RIEPILOGO_USED_PRIMARY_CERTIFIER_EMAIL}{' '}
                        o in alternativa Christian Mendola · {RIEPILOGO_USED_BACKUP_CERTIFIER_EMAIL})
                      </strong>
                      .
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                  <div>
                    <label className={labelCls}>Fonte Quotazione</label>
                    <select
                      disabled={data.rottamazione}
                      value={
                        data.fonteQuotazione === 'EUROTAX' ||
                        data.fonteQuotazione === 'QUATTRORUOTE'
                          ? 'Responsabile Usato'
                          : data.fonteQuotazione
                      }
                      onChange={(e) =>
                        updateField('fonteQuotazione', e.target.value as RiepilogoFonteQuotazione)
                      }
                      className={`${selectCls} ${
                        data.rottamazione ? 'bg-slate-100 text-slate-400 cursor-not-allowed' : ''
                      }`}
                    >
                      <option value="">
                        {data.rottamazione ? 'Rottamazione' : '-- Nessuna permuta --'}
                      </option>
                      <option value="Responsabile Usato">Responsabile Usato</option>
                    </select>
                  </div>

                  <div>
                    <label className={labelCls}>
                      {data.rottamazione ? 'Valore Usato (Rottamazione)' : 'Valore Lordo Usato'}
                    </label>
                    <CurrencyInput
                      ariaLabel="Valore Lordo Usato"
                      value={data.rottamazione ? 0 : data.permutaLordo}
                      onChange={(val) => updateField('permutaLordo', val)}
                      disabled={data.rottamazione}
                      showZeroWhenDisabled={data.rottamazione}
                    />
                  </div>

                  <div
                    className={`rounded-xl px-3.5 py-2.5 border transition-colors ${
                      data.rottamazione
                        ? 'bg-slate-50 border-slate-200 opacity-60'
                        : data.detrIva40
                          ? 'bg-amber-50/70 border-amber-200'
                          : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <label
                      className={`inline-flex items-center gap-2 text-xs font-bold select-none mb-1.5 ${
                        data.rottamazione
                          ? 'text-slate-400 cursor-not-allowed'
                          : 'text-slate-800 cursor-pointer'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={data.rottamazione}
                        checked={data.detrIva40}
                        onChange={(e) => handleToggleDetrIva(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 text-[#B00014] focus:ring-[#B00014] disabled:opacity-40"
                      />
                      <span>DETR. IVA 40% NETTO</span>
                    </label>
                    <CurrencyInput
                      ariaLabel="Valore Netto Usato IVA 40%"
                      value={data.rottamazione ? 0 : data.permutaNetto}
                      onChange={(val) => updateField('permutaNetto', val)}
                      disabled={data.rottamazione || !data.detrIva40}
                    />
                  </div>
                </div>
              </div>
            </section>

            {/* SECTION 03/04: SCONTI CONCESSIONARIA (& INCENTIVI CASA MADRE solo NUOVA) */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-extrabold text-[#B00014]">
                    {secNum.sconti}
                  </span>
                  <h2 className="font-display text-sm font-bold text-[#0B1F42]">
                    {isKmZero
                      ? 'Sconti Concessionaria'
                      : 'Sconti Concessionaria & Incentivi Casa Madre'}
                  </h2>
                </div>
                {!isKmZero && (
                  <span className="font-mono tabular-nums text-xs text-slate-600">
                    Base calcolo (Rif. − € 750):{' '}
                    <strong className="text-[#0B1F42]">
                      {formatEuro(Math.max(0, totals.baseCalcoloSconto))}
                    </strong>
                  </span>
                )}
              </div>

              <div className="divide-y divide-slate-200">
                {/* Sconti Concessionaria */}
                <div className="p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      {isKmZero
                        ? 'Sconti Concessionaria (Importo €)'
                        : 'A · Sconti Concessionaria'}
                    </h3>
                    <button
                      type="button"
                      onClick={addScontoExtra}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B1F42] hover:bg-[#16356B] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Sconto Extra</span>
                    </button>
                  </div>

                  {/* Standard Percentage Row (solo NUOVA) */}
                  {!isKmZero && (
                    <div className="grid grid-cols-12 gap-3 items-center p-3 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="col-span-12 sm:col-span-5 space-y-1">
                        <div className="text-xs font-bold text-slate-800">
                          Sconto Concessionaria Standard (%)
                        </div>
                        {isPalmucciSpa && data.codiceScontoConcessionaria && (
                          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#0B1F42]/10 border border-[#0B1F42]/20 text-[11px] font-mono font-bold text-[#0B1F42]">
                            <span>Cod. Sconto: {data.codiceScontoConcessionaria}</span>
                            <span className="font-sans text-[10px] font-semibold text-slate-600">
                              (Auto da modello)
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="col-span-6 sm:col-span-3">
                        <div className="relative">
                          <input
                            type="number"
                            step="0.1"
                            min="0"
                            value={data.percScontoStandard === 0 ? '' : data.percScontoStandard}
                            onChange={(e) =>
                              updateField('percScontoStandard', parseFloat(e.target.value) || 0)
                            }
                            placeholder="0.0"
                            className="w-full rounded-lg border border-slate-300 bg-white pl-2.5 pr-7 py-2 text-right font-mono tabular-nums text-sm font-bold text-[#0B1F42] outline-none focus:border-[#0B1F42] focus:ring-2 focus:ring-[#0B1F42]/15"
                          />
                          <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                            %
                          </span>
                        </div>
                      </div>
                      <div className="col-span-6 sm:col-span-4 text-right font-mono tabular-nums text-sm font-extrabold text-[#0B1F42]">
                        {formatEuro(totals.valoreScontoStandard)}
                      </div>
                    </div>
                  )}

                  {isKmZero && data.scontiExtra.length === 0 && (
                    <div className="py-4 px-4 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                      Nessuno sconto concessionaria inserito. Clicca{' '}
                      <strong>+ Sconto Extra</strong> per aggiungere un importo in €.
                    </div>
                  )}

                  {/* Extra Discounts */}
                  {data.scontiExtra.map((item) => (
                    <div key={item.id} className="grid grid-cols-12 gap-2.5 items-center">
                      <div className="col-span-7 sm:col-span-7">
                        <input
                          type="text"
                          value={item.descrizione}
                          onChange={(e) =>
                            setData((prev) => ({
                              ...prev,
                              scontiExtra: prev.scontiExtra.map((s) =>
                                s.id === item.id ? { ...s, descrizione: e.target.value } : s
                              ),
                            }))
                          }
                          placeholder="Descrizione sconto extra..."
                          className={inputCls}
                        />
                      </div>
                      <div className="col-span-4 sm:col-span-4">
                        <CurrencyInput
                          ariaLabel="Importo sconto extra"
                          value={item.importo}
                          onChange={(val) =>
                            setData((prev) => ({
                              ...prev,
                              scontiExtra: prev.scontiExtra.map((s) =>
                                s.id === item.id ? { ...s, importo: val } : s
                              ),
                            }))
                          }
                        />
                      </div>
                      <div className="col-span-1 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removeScontoExtra(item.id)}
                          title="Rimuovi riga"
                          className="p-2 rounded-lg text-slate-400 hover:text-[#B00014] hover:bg-red-50 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                    <span className="text-xs font-bold text-slate-600">
                      Subtotale Sconti Concessionaria
                    </span>
                    <span className="font-mono tabular-nums text-sm font-extrabold text-[#0B1F42]">
                      {formatEuro(totals.totaleScontiConcessionaria)}
                    </span>
                  </div>
                </div>

                {/* Incentivi Casa Madre (solo NUOVA) */}
                {!isKmZero && (
                  <div className="p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                        B · Incentivi & Campagne Casa Madre
                      </h3>
                      <button
                        type="button"
                        onClick={addIncentivo}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B1F42] hover:bg-[#16356B] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Aggiungi Incentivo</span>
                      </button>
                    </div>

                    {data.incentivi.length === 0 ? (
                      <div className="py-4 px-4 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                        Nessuna campagna o incentivo Casa Madre inserito. Clicca{' '}
                        <strong>+ Aggiungi Incentivo</strong> se applicabile.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {data.incentivi.map((item) => (
                          <div key={item.id} className="grid grid-cols-12 gap-2.5 items-center">
                            <div className="col-span-5">
                              <input
                                type="text"
                                value={item.descrizione}
                                onChange={(e) =>
                                  setData((prev) => ({
                                    ...prev,
                                    incentivi: prev.incentivi.map((inc) =>
                                      inc.id === item.id
                                        ? { ...inc, descrizione: e.target.value }
                                        : inc
                                    ),
                                  }))
                                }
                                placeholder="Descrizione iniziativa..."
                                className={inputCls}
                              />
                            </div>
                            <div className="col-span-3">
                              <input
                                type="text"
                                value={item.codice}
                                onChange={(e) =>
                                  setData((prev) => ({
                                    ...prev,
                                    incentivi: prev.incentivi.map((inc) =>
                                      inc.id === item.id
                                        ? { ...inc, codice: e.target.value.toUpperCase() }
                                        : inc
                                    ),
                                  }))
                                }
                                placeholder="Codice"
                                className={`${inputCls} font-mono uppercase text-center`}
                              />
                            </div>
                            <div className="col-span-3">
                              <CurrencyInput
                                ariaLabel="Importo incentivo"
                                value={item.importo}
                                onChange={(val) =>
                                  setData((prev) => ({
                                    ...prev,
                                    incentivi: prev.incentivi.map((inc) =>
                                      inc.id === item.id ? { ...inc, importo: val } : inc
                                    ),
                                  }))
                                }
                              />
                            </div>
                            <div className="col-span-1 flex justify-end">
                              <button
                                type="button"
                                onClick={() => removeIncentivo(item.id)}
                                title="Rimuovi incentivo"
                                className="p-2 rounded-lg text-slate-400 hover:text-[#B00014] hover:bg-red-50 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                      <span className="text-xs font-bold text-slate-600">
                        Subtotale Incentivi Casa Madre
                      </span>
                      <span className="font-mono tabular-nums text-sm font-extrabold text-[#0B1F42]">
                        {formatEuro(totals.totaleIncentivi)}
                      </span>
                    </div>
                  </div>
                )}

                {/* Mediazione & Presentazione */}
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                      Mediazione &amp; Presentazione (sommati al DELTA)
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
                                updateField('mediazioneNomeSalonista', e.target.value)
                              }
                              placeholder="Es. Auto Rossi S.r.l."
                              className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/20 focus:border-[#0B1F42]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">
                              Costo Mediazione (€)
                            </label>
                            <CurrencyInput
                              ariaLabel="Costo Mediazione"
                              value={data.mediazioneCosto || 0}
                              onChange={(val) => updateField('mediazioneCosto', val)}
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
                              onChange={(e) => updateField('presentazioneNome', e.target.value)}
                              placeholder="Cognome e Nome presentatore"
                              className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/20 focus:border-[#0B1F42]"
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
              </div>
            </section>

            {/* SECTION 04/05 (FINANZIATO): SVILUPPO FINANZIAMENTO, LEASING O NOLEGGIO & COPERTURE */}
            {isFinanziato && (
              <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono text-xs font-extrabold text-[#B00014]">
                      {secNum.finanziamento}
                    </span>
                    <h2 className="font-display text-sm font-bold text-[#0B1F42]">
                      Sviluppo Finanziamento, Leasing o Noleggio &amp; Coperture
                    </h2>
                  </div>
                  <span className="text-xs font-semibold text-slate-500">
                    {data.societaFinanziaria || 'Piano Finanziario'}
                  </span>
                </div>

                <div className="p-5 space-y-5">
                  {/* Formula + Finanziaria + Gruppo Servizi */}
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

                  {/* Fidelizzante Sub-Panel (only if FIDELIZZANTE selected) */}
                  {isFidelizzante && (
                    <div className="rounded-xl p-4 bg-blue-50/70 border border-blue-200 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                          Parametri Obbligatori Formula Fidelizzante (VGF)
                        </div>
                        <span
                          className={`text-xs font-bold ${
                            fidelizzanteComplete ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          {fidelizzanteComplete
                            ? 'Completi · Finanziaria sbloccata'
                            : 'Compila tutti i 6 campi per procedere'}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className={labelCls}>Marca</label>
                          <input
                            type="text"
                            value={data.fidMarca}
                            onChange={(e) => updateField('fidMarca', e.target.value.toUpperCase())}
                            placeholder="Es. FIAT, VOLVO..."
                            className={`${inputCls} uppercase`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Modello</label>
                          <input
                            type="text"
                            value={data.fidModello}
                            onChange={(e) =>
                              updateField('fidModello', e.target.value.toUpperCase())
                            }
                            placeholder="Modello veicolo..."
                            className={`${inputCls} uppercase`}
                          />
                        </div>
                        <div>
                          <label className={labelCls}>Motorizzazione</label>
                          <input
                            type="text"
                            value={data.fidMotore}
                            onChange={(e) => updateField('fidMotore', e.target.value.toUpperCase())}
                            placeholder="Es. Hybrid 1.2 100cv..."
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
                          <label className={labelCls}>Valore Garantito (VGF)</label>
                          <CurrencyInput
                            ariaLabel="Valore Garantito Futuro"
                            value={data.fidVgf}
                            onChange={(val) => updateField('fidVgf', val)}
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Interactive One-Click Services Checklist for Active Group */}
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

                      {activeServiceGroup.services.length === 0 ? (
                        <div className="text-xs text-slate-500">
                          Nessun servizio configurato in questo gruppo.
                        </div>
                      ) : (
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
                      )}
                    </div>
                  )}

                  {/* Dati Economici Finanziamento */}
                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Dati Economici Pratica Finanziaria
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                      <div>
                        <label className={labelCls}>Importo Finanziato</label>
                        <CurrencyInput
                          ariaLabel="Importo Finanziato"
                          value={data.finImporto}
                          onChange={(val) => updateField('finImporto', val)}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Numero Rate</label>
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
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* SECTION 04/05/06 (CONTANTI & RATEALE/LEASING/NOLEGGIO): SERVIZI OPZIONALI, MOPAR, NOSTRA OFFICINA & POLIZZE A PACCHETTI */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs font-extrabold text-[#B00014]">
                    {secNum.serviziOpzionali}
                  </span>
                  <h2 className="font-display text-sm font-bold text-[#0B1F42]">
                    Servizi Opzionali, Mopar, Nostra Officina &amp; Polizze Assicurative a Pacchetti
                  </h2>
                </div>
                <span className="text-xs font-semibold text-slate-500">
                  {isContanti ? 'Pagamento Contanti' : 'Vendita Rateale / Leasing / Noleggio'}
                </span>
              </div>

              <div className="p-5 space-y-5">
                {/* Servizi Mopar & Officina */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                      Servizi Mopar / Casa Madre
                    </div>
                    <input
                      type="text"
                      value={data.moparDescrizione}
                      onChange={(e) => updateField('moparDescrizione', e.target.value)}
                      placeholder="Descrizione estensione garanzia o manutenzione..."
                      className={inputCls}
                    />
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className={labelCls}>Durata</label>
                        <select
                          value={data.moparDurataMesi}
                          onChange={(e) => updateField('moparDurataMesi', e.target.value)}
                          className={selectCls}
                        >
                          <option value="">-- Mesi --</option>
                          {DURATA_MESI_OPTIONS.map((m) => (
                            <option key={m} value={m}>
                              {m} Mesi
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className={labelCls}>Importo</label>
                        <CurrencyInput
                          ariaLabel="Importo Servizi Mopar"
                          value={data.moparImporto}
                          onChange={(val) => updateField('moparImporto', val)}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                      Servizi Nostra Officina
                    </div>
                    <input
                      type="text"
                      value={data.officinaDescrizione}
                      onChange={(e) => updateField('officinaDescrizione', e.target.value)}
                      placeholder="Descrizione tagliandi, gomme, accessori..."
                      className={inputCls}
                    />
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className={labelCls}>Durata</label>
                        <select
                          value={data.officinaDurataMesi}
                          onChange={(e) => updateField('officinaDurataMesi', e.target.value)}
                          className={selectCls}
                        >
                          <option value="">-- Mesi --</option>
                          {DURATA_MESI_OPTIONS.map((m) => (
                            <option key={m} value={m}>
                              {m} Mesi
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className={labelCls}>Importo</label>
                        <CurrencyInput
                          ariaLabel="Importo Servizi Officina"
                          value={data.officinaImporto}
                          onChange={(val) => updateField('officinaImporto', val)}
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Polizze Assicurative a Pacchetti (from dynamic Firestore catalog) */}
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                        Polizze Assicurative a Pacchetti
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Elenco sincronizzato dal catalogo centrale Gruppo Palmucci (disponibile sia su Contanti che su Rateale / Leasing).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={addCashPolicyRow}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B1F42] hover:bg-[#16356B] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Aggiungi Polizza</span>
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {data.polizzeInsidea.map((row) => (
                      <div key={row.id} className="grid grid-cols-12 gap-2.5 items-center">
                        <div className="col-span-12 sm:col-span-5">
                          <select
                            value={row.pacchetto}
                            onChange={(e) =>
                              setData((prev) => ({
                                ...prev,
                                polizzeInsidea: prev.polizzeInsidea.map((p) =>
                                  p.id === row.id ? { ...p, pacchetto: e.target.value } : p
                                ),
                              }))
                            }
                            className={selectCls}
                          >
                            <option value="">-- Seleziona pacchetto / polizza --</option>
                            {catalog.cashPackages.map((pkg) => (
                              <option key={pkg.id} value={pkg.id}>
                                {pkg.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="col-span-5 sm:col-span-3">
                          <select
                            value={row.durataMesi}
                            onChange={(e) =>
                              setData((prev) => ({
                                ...prev,
                                polizzeInsidea: prev.polizzeInsidea.map((p) =>
                                  p.id === row.id ? { ...p, durataMesi: e.target.value } : p
                                ),
                              }))
                            }
                            className={selectCls}
                          >
                            <option value="">-- Durata --</option>
                            {DURATA_MESI_OPTIONS.map((m) => (
                              <option key={m} value={m}>
                                {m} Mesi
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="col-span-5 sm:col-span-3">
                          <CurrencyInput
                            ariaLabel="Importo polizza assicurativa a pacchetto"
                            value={row.importo}
                            onChange={(val) =>
                              setData((prev) => ({
                                ...prev,
                                polizzeInsidea: prev.polizzeInsidea.map((p) =>
                                  p.id === row.id ? { ...p, importo: val } : p
                                ),
                              }))
                            }
                          />
                        </div>
                        <div className="col-span-2 sm:col-span-1 flex justify-end">
                          <button
                            type="button"
                            disabled={data.polizzeInsidea.length <= 1}
                            onClick={() => removeCashPolicyRow(row.id)}
                            title="Rimuovi polizza"
                            className="p-2 rounded-lg text-slate-400 hover:text-[#B00014] hover:bg-red-50 disabled:opacity-30 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-slate-100">
                    <label className="inline-flex items-center gap-2.5 text-xs font-bold text-[#0B1F42] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={data.flexyPrimoCanoneOmaggio}
                        onChange={(e) =>
                          updateField('flexyPrimoCanoneOmaggio', e.target.checked)
                        }
                        className="w-4 h-4 rounded border-slate-300 text-[#0B1F42] focus:ring-[#0B1F42]"
                      />
                      <span>Opzione 1° Canone Flexy Omaggio Inclusa</span>
                    </label>
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* RIGHT STICKY EXECUTIVE QUADRATURA RAIL */}
          <aside
            className={
              showLeftStrisciataRail
                ? 'xl:sticky xl:top-20 space-y-4'
                : 'xl:col-span-4 xl:sticky xl:top-20 space-y-4'
            }
          >
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-[0_2px_10px_rgba(11,31,66,0.06)]">
              <div className="px-5 py-4 bg-[#0B1F42] text-white">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                    Quadratura Economica
                  </span>
                  <FileCheck2 className="w-4 h-4 text-sky-300" />
                </div>
                <div className="font-display text-base font-extrabold mt-1 truncate">
                  {data.marca || data.modello
                    ? `${data.marca} ${data.modello}`.trim()
                    : 'Riepilogo Live Contratto'}
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5 truncate">
                  {isNuova ? 'Vettura Nuova' : 'Vettura Km Zero'} ·{' '}
                  {isContanti ? 'Contanti' : data.societaFinanziaria || 'Finanziato'}
                </div>
              </div>

              {/* Itemized Breakdown */}
              <div className="p-5 space-y-3">
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>
                      Quota Usato{' '}
                      {data.rottamazione
                        ? '(Rottamazione)'
                        : data.detrIva40
                          ? '(Netto IVA 40%)'
                          : '(Valore Lordo)'}
                    </span>
                    <span className="font-mono tabular-nums font-bold text-slate-900">
                      {formatEuro(totals.quotaUsatoRiferimento)}
                    </span>
                  </div>

                  {isKmZero && (
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Sconto KM Zero</span>
                      <span className="font-mono tabular-nums font-bold text-slate-900">
                        {formatEuro(data.scontoKmZero)}
                      </span>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-slate-600">
                    <span>Sconti Concessionaria</span>
                    <span className="font-mono tabular-nums font-bold text-slate-900">
                      {formatEuro(totals.totaleScontiConcessionaria)}
                    </span>
                  </div>

                  {!isKmZero && (
                    <div className="flex items-center justify-between text-slate-600">
                      <span>Incentivi Casa Madre</span>
                      <span className="font-mono tabular-nums font-bold text-slate-900">
                        {formatEuro(totals.totaleIncentivi)}
                      </span>
                    </div>
                  )}

                </div>

                {/* Totale Teorico */}
                <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Totale Teorico
                    </div>
                    <div className="text-[11px] text-slate-400">Calcolato automaticamente</div>
                  </div>
                  <div className="font-mono tabular-nums text-xl font-extrabold text-[#0B1F42]">
                    {formatEuro(totals.totaleTeorico)}
                  </div>
                </div>

                {/* Totale Effettivo Input */}
                <div className="pt-3 border-t border-slate-200 space-y-1.5">
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                    Totale Effettivo Contratto
                  </label>
                  <CurrencyInput
                    ariaLabel="Totale Effettivo Contratto"
                    value={data.totaleEffettivo}
                    onChange={(val) => updateField('totaleEffettivo', val)}
                    className="text-base py-2.5 border-slate-300 font-extrabold text-slate-950"
                  />
                </div>

                {/* DELTA Box */}
                <div className={`rounded-xl border p-4 text-center space-y-1.5 ${deltaMeta.boxCls}`}>
                  {(data.hasMediazione || data.hasPresentazione) && (
                    <div className="rounded-lg bg-white/80 border border-amber-200/90 px-2.5 py-2 space-y-1 text-[11px] text-left mb-1">
                      <div className="flex items-center justify-between text-slate-600">
                        <span className="font-semibold">Delta base (Eff. − Teor.)</span>
                        <span className="font-mono tabular-nums font-bold text-slate-900">
                          {totals.deltaBase > 0.005
                            ? `+${formatEuro(totals.deltaBase)}`
                            : totals.deltaBase < -0.005
                              ? `-${formatEuro(Math.abs(totals.deltaBase))}`
                              : formatEuro(0)}
                        </span>
                      </div>
                      {data.hasMediazione && (
                        <div className="flex items-center justify-between text-amber-900">
                          <span className="truncate pr-2">
                            Mediazione
                            {data.mediazioneNomeSalonista?.trim()
                              ? ` (${data.mediazioneNomeSalonista.trim()})`
                              : ''}
                          </span>
                          <span className="font-mono tabular-nums font-bold shrink-0">
                            + {formatEuro(totals.costoMediazione)}
                          </span>
                        </div>
                      )}
                      {data.hasPresentazione && (
                        <div className="flex items-center justify-between text-amber-900">
                          <span className="truncate pr-2">
                            Presentazione
                            {data.presentazioneNome?.trim()
                              ? ` (${data.presentazioneNome.trim()})`
                              : ''}
                          </span>
                          <span className="font-mono tabular-nums font-bold shrink-0">
                            + {formatEuro(totals.costoPresentazione)}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {data.hasMediazione || data.hasPresentazione
                      ? 'DELTA (+ Med./Pres.)'
                      : 'DELTA (Effettivo − Teorico)'}
                  </div>
                  <div
                    className={`font-mono tabular-nums text-2xl font-extrabold ${deltaMeta.textCls}`}
                  >
                    {deltaMeta.formatted}
                  </div>
                  <div className={`text-xs font-bold ${deltaMeta.textCls}`}>{deltaMeta.label}</div>
                </div>

                {/* Live Strisciata di Controllo Verification in Sticky Rail */}
                {isKmZero && (totals.hasKmZeroStrisciata || isStrisciataOpen) && (
                  <div
                    className={`rounded-xl border p-3.5 space-y-1.5 ${
                      totals.strisciataQuadraConDelta
                        ? 'bg-emerald-50/80 border-emerald-200'
                        : 'bg-red-50/80 border-red-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-bold uppercase tracking-wider text-slate-600">
                        Delta Strisciata
                      </span>
                      <span className="font-mono tabular-nums font-extrabold text-[#0B1F42]">
                        {totals.deltaStrisciataKmZero > 0.005
                          ? `+${formatEuro(totals.deltaStrisciataKmZero)}`
                          : totals.deltaStrisciataKmZero < -0.005
                            ? `-${formatEuro(Math.abs(totals.deltaStrisciataKmZero))}`
                            : formatEuro(0)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-slate-500">
                      <span>Tot. {formatEuro(totals.totaleStrisciataKmZero)}</span>
                      <span>Pattuito {formatEuro(totals.prezzoPattuitoStrisciataKmZero)}</span>
                    </div>
                    <div
                      className={`flex items-center justify-between gap-2 text-xs font-bold ${
                        totals.strisciataQuadraConDelta ? 'text-emerald-700' : 'text-[#B00014]'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1">
                        {totals.strisciataQuadraConDelta ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>
                          {totals.strisciataQuadraConDelta
                            ? 'Uguale al Delta'
                            : 'Scostamento vs Delta'}
                        </span>
                      </span>
                      {!totals.strisciataQuadraConDelta && (
                        <span className="font-mono tabular-nums">
                          {totals.scostamentoStrisciataDelta > 0 ? '+' : '-'}
                          {formatEuro(Math.abs(totals.scostamentoStrisciataDelta))}
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Primary CTA(s) */}
                {isBackOfficeEdit ? (
                  <div className="space-y-2.5">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleSubmitForm(false)}
                      className={`w-full inline-flex items-center justify-center gap-2 px-4 rounded-xl text-white font-bold transition-colors cursor-pointer shadow-sm disabled:opacity-50 ${
                        digitalCertEnabled
                          ? 'py-2.5 bg-amber-600 hover:bg-amber-700 text-xs'
                          : 'py-3 bg-[#B00014] hover:bg-[#8E0010] text-sm'
                      }`}
                    >
                      {submitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      <span>{submitting ? 'Salvataggio...' : 'Salva Modifiche'}</span>
                    </button>
                    {digitalCertEnabled && (
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => handleSubmitForm(true)}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#B00014] hover:bg-[#8E0010] text-white text-sm font-bold transition-colors cursor-pointer shadow-sm disabled:opacity-50"
                      >
                        {submitting ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Send className="w-4 h-4" />
                        )}
                        <span>
                          {submitting
                            ? 'Invio in corso...'
                            : requiresUsedCert
                              ? 'Salva e Invia a Certificazione (Nuovo + Usato)'
                              : 'Salva e Invia a Resp. Vendite Nuovo'}
                        </span>
                      </button>
                    )}
                  </div>
                ) : isSellerFix ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleSubmitForm(false)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#B00014] hover:bg-[#8E0010] text-white text-sm font-bold transition-colors cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>
                      {submitting
                        ? 'Invio correzioni...'
                        : 'Salva Correzioni e Reinvia al Back Office'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleSubmitForm(false)}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#B00014] hover:bg-[#8E0010] text-white text-sm font-bold transition-colors cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    {submitting ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>
                      {submitting
                        ? 'Salvataggio in corso...'
                        : `Salva e Invia a ${
                            data.societa === 'Nuova 4M S.r.l.'
                              ? 'Back Office Nuova 4M'
                              : 'Back Office Palmucci'
                          }`}
                    </span>
                  </button>
                )}

                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-[11px] text-slate-600 leading-relaxed flex items-start gap-2">
                  <Lock className="w-3.5 h-3.5 text-[#0B1F42] shrink-0 mt-0.5" />
                  {isBackOfficeEdit ? (
                    digitalCertEnabled ? (
                      <span>
                        Puoi salvare le modifiche oppure inviare subito la pratica al{' '}
                        <strong className="text-[#0B1F42]">
                          {requiresUsedCert
                            ? 'Resp. Vendite Nuovo e Referente Usato'
                            : 'Resp. Vendite Nuovo'}
                        </strong>{' '}
                        per la certificazione con firma digitale. La stampa PDF si abilita solo dopo
                        la certificazione.
                      </span>
                    ) : (
                      <span>
                        Salva le modifiche Back Office. Per{' '}
                        <strong className="text-[#0B1F42]">{data.societa}</strong> la certificazione
                        digitale è disattivata e il PDF è subito stampabile dal Back Office.
                      </span>
                    )
                  ) : isSellerFix ? (
                    <span>
                      Al salvataggio delle correzioni il Riepilogo Sconti tornerà in carico a{' '}
                      <strong className="text-[#0B1F42]">
                        {data.societa === 'Nuova 4M S.r.l.'
                          ? 'Back Office Nuova 4M'
                          : 'Back Office Palmucci'}
                      </strong>{' '}
                      e sarà nuovamente bloccato per il venditore.
                    </span>
                  ) : (
                    <span>
                      Dopo il salvataggio il documento passa direttamente a{' '}
                      <strong className="text-[#0B1F42]">
                        {data.societa === 'Nuova 4M S.r.l.'
                          ? 'Nuova 4M S.r.l. (controllo e certificazione)'
                          : 'Back Office Palmucci (verifica e stampa PDF)'}
                      </strong>{' '}
                      e{' '}
                      <strong className="text-[#0B1F42]">
                        non potrà più essere riaperto dal venditore
                      </strong>{' '}
                      (salvo eventuale riapertura per correzione richiesta dal Back Office).
                      {requiresUsedCert ? (
                        <>
                          {' '}
                          Con usato di valore, il documento Nuova 4M richiederà la doppia firma
                          digitale (Massimiliano Parenti + Maurizio Muffi).
                        </>
                      ) : showRespUsatoSignature ? (
                        <> Il PDF includerà anche lo spazio visto Rottamazione/Usato.</>
                      ) : null}
                    </span>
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
