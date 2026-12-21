import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calculator,
  CalendarClock,
  Check,
  CheckCircle2,
  FileCheck2,
  FileSpreadsheet,
  Lock,
  Plus,
  Printer,
  Save,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildFiLiquidazioneArchivioPdfInputFromSale,
  printBackOfficeFiLiquidazioneArchivioPdf,
  printBackOfficeSingleContract,
} from '../../services/backOfficePrintService';
import {
  BO_FI_BUILTIN_ASSICURAZIONI,
  BO_FI_DRIVE_ASSIST_TIPI,
  BO_FI_INSIDEA_FI_TIPI,
  BO_FI_PRODOTTI_BY_STRUTTURA,
  BO_FI_STELLANTIS_FI_TIPI,
  BO_FI_STRUTTURA_LABELS,
  BO_FI_STRUTTURA_OPTIONS,
  BO_FI_TIPO_FINANZIAMENTO_OPTIONS,
  BO_SALE_CHANNEL_LABELS,
  BO_SALE_COMPANY_META,
  BO_SALE_PAYMENT_LABELS,
  computeFiMargineNettoPratica,
  computeFiRemunerazione,
  computeFiScadenzaFinanziamento,
  computeFiServiziSummary,
  createDefaultFiServiziForProvider,
  createManualBackOfficeFiLiquidazione,
  findBestMatchingFiTariffa,
  getFiLiquidazioneProtocolPreview,
  isAvveraOrAgosFinanziaria,
  isStellantisFinanziaria,
  MAX_FI_SERVIZI_PER_SALE,
  resolveFiAssicurazioneKind,
  saveBackOfficeFiAssicurazioni,
  saveBackOfficeFiFinanziarie,
  STELLANTIS_MARCHIATURA_FIXED_COMMISSION,
  updateBackOfficeSaleFiAnagrafica,
  updateManualBackOfficeFiLiquidazione,
} from '../../services/backOfficeSalesService';
import {
  PISTOIA_SALONE_GROUP_NAME,
  PISTOIA_SALONE_MEMBERS_LABEL,
  isPistoiaSaloneIndividualName,
  isPistoiaSaloneMemberName,
} from '../../utils/sellerGrouping';
import type {
  BackOfficeCatalogFiTariffaItem,
  BackOfficeFiAnagraficaDraft,
  BackOfficeFiLiquidazioneDraft,
  BackOfficeFiManualLiquidazioneInput,
  BackOfficeFiRemunerazioneBase,
  BackOfficeFiServizioItem,
  BackOfficeFiStruttura,
  BackOfficeSaleChannel,
  BackOfficeSaleCompany,
  BackOfficeSaleDoc,
  BackOfficeSalesCatalogDoc,
  UserProfileDoc,
} from '../../types';
import type { BackOfficeFiSectionMode } from './BackOfficeFiWorkspace';

export interface ManualLiquidazioneModalConfig {
  company: BackOfficeSaleCompany;
  editingSale?: BackOfficeSaleDoc | null;
}

interface BackOfficeFiPracticeModalProps {
  sale: BackOfficeSaleDoc | null;
  manualLiquidazione?: ManualLiquidazioneModalConfig | null;
  mode: BackOfficeFiSectionMode;
  isFiManager: boolean;
  userProfile: UserProfileDoc;
  catalog: BackOfficeSalesCatalogDoc;
  onClose: () => void;
  onSaved: (message: string) => void;
  onOpenTariffeImport?: (tab?: 'tariffe' | 'multipliers', finanziaria?: string) => void;
  monthClosedNotice?: string | null;
}

function formatDateIT(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '—';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

function formatEuro(value: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

function matchesSelectedFinanziaria(tariffaFin: string, selectedFin: string): boolean {
  const tNorm = (tariffaFin || '').trim().toLowerCase().replace(/\s+/g, ' ');
  const sNorm = (selectedFin || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!tNorm || !sNorm) return false;
  if (tNorm === sNorm) return true;
  if (isStellantisFinanziaria(tNorm) && isStellantisFinanziaria(sNorm)) return true;
  const shorter = tNorm.length <= sNorm.length ? tNorm : sNorm;
  const longer = tNorm.length <= sNorm.length ? sNorm : tNorm;
  if (shorter.length >= 3 && (longer.startsWith(`${shorter} `) || longer.startsWith(`${shorter}-`))) {
    return true;
  }
  return false;
}

function hydrateServiziForProvider(
  provider: string,
  savedItems?: BackOfficeFiServizioItem[]
): BackOfficeFiServizioItem[] {
  const existing = Array.isArray(savedItems) ? savedItems : [];
  const customRows = existing.filter((it) => it.isCustom || it.code === 'CUSTOM');
  if (!provider.trim()) {
    return customRows.map((it) => ({ ...it }));
  }
  const template = createDefaultFiServiziForProvider(provider);
  const byCode = new Map<string, BackOfficeFiServizioItem>();
  for (const it of existing) {
    if (!it.isCustom && it.code !== 'CUSTOM' && !byCode.has(it.code)) {
      byCode.set(it.code, it);
    }
  }
  const merged = template.map((tpl) => {
    const match = byCode.get(tpl.code);
    if (!match) return tpl;
    return {
      ...tpl,
      id: match.id || tpl.id,
      attivo: Boolean(match.attivo),
      tipo: match.tipo ?? tpl.tipo ?? '',
      importo: match.importo ?? 0,
      durataMesi: match.durataMesi ?? 0,
      provvPerc: match.provvPerc ?? tpl.provvPerc,
      provvFissa:
        tpl.code === 'MARCHIATURA'
          ? (match.provvFissa ?? tpl.provvFissa ?? STELLANTIS_MARCHIATURA_FIXED_COMMISSION)
          : match.provvFissa,
    };
  });
  return [...merged, ...customRows.map((it) => ({ ...it }))];
}

function buildInitialFiDraft(sale: BackOfficeSaleDoc): BackOfficeFiAnagraficaDraft {
  const struttura: BackOfficeFiStruttura = sale.fiStruttura || '';
  const prodotto =
    struttura === 'LINEARE'
      ? 'CLASSICO'
      : sale.fiProdotto || '';
  const fiAssicurazione = sale.fiAssicurazione || '';
  const fiServiziDettaglio = hydrateServiziForProvider(
    fiAssicurazione,
    sale.fiServiziDettaglio
  );

  return {
    fiFinanziaria: sale.fiFinanziaria || '',
    fiImportoDaLiquidare: sale.fiImportoDaLiquidare ?? sale.fiImportoFinanziato ?? 0,
    fiTipoFinanziamento: sale.fiTipoFinanziamento || '',
    fiStruttura: struttura,
    fiProdotto: prodotto,
    fiTariffa: sale.fiTariffa || '',
    fiTasso: sale.fiTasso ?? 0,
    fiRataUnica: sale.fiRataUnica ?? 0,
    fiRataPrimoPeriodo: sale.fiRataPrimoPeriodo ?? 0,
    fiValoreMaxirata: sale.fiValoreMaxirata ?? 0,
    fiValoreVgf: sale.fiValoreVgf ?? 0,
    fiRataSecondoPeriodo: sale.fiRataSecondoPeriodo ?? 0,
    fiCanonePrimoPeriodo: sale.fiCanonePrimoPeriodo ?? 0,
    fiValoreRiscatto: sale.fiValoreRiscatto ?? 0,
    fiDurataMesi: sale.fiDurataMesi ?? 0,
    fiDurataPrimoPeriodo: sale.fiDurataPrimoPeriodo ?? 0,
    fiDurataSecondoPeriodo: sale.fiDurataSecondoPeriodo ?? 0,
    fiCapitaleFinanziato: sale.fiCapitaleFinanziato ?? 0,
    fiMonteInteressi: sale.fiMonteInteressi ?? 0,
    fiRistornoSpese: sale.fiRistornoSpese ?? 0,
    fiGettoniExtra: sale.fiGettoniExtra ?? 0,
    fiRemunerazionePercApplicata: sale.fiRemunerazionePercApplicata ?? 0,
    fiBaseCalcoloApplicata: sale.fiBaseCalcoloApplicata || 'AUTO',
    fiMoltiplicatoreDurataApplicato: sale.fiMoltiplicatoreDurataApplicato ?? 0,
    fiProvvigioneFinanziamento: sale.fiProvvigioneFinanziamento ?? 0,
    fiTotaleRemunerazione: sale.fiTotaleRemunerazione ?? 0,
    fiAssicurazione,
    fiServiziDettaglio,
    fiTotaleImportoServizi: sale.fiTotaleImportoServizi ?? 0,
    fiTotaleRemunerazioneServizi: sale.fiTotaleRemunerazioneServizi ?? 0,
    fiScontoPush: sale.fiScontoPush ?? 0,
    fiMargineNettoPratica: sale.fiMargineNettoPratica ?? 0,
  };
}

function buildEmptyFiDraft(): BackOfficeFiAnagraficaDraft {
  return {
    fiFinanziaria: '',
    fiImportoDaLiquidare: 0,
    fiTipoFinanziamento: '',
    fiStruttura: '',
    fiProdotto: '',
    fiTariffa: '',
    fiTasso: 0,
    fiRataUnica: 0,
    fiRataPrimoPeriodo: 0,
    fiValoreMaxirata: 0,
    fiValoreVgf: 0,
    fiRataSecondoPeriodo: 0,
    fiCanonePrimoPeriodo: 0,
    fiValoreRiscatto: 0,
    fiDurataMesi: 0,
    fiDurataPrimoPeriodo: 0,
    fiDurataSecondoPeriodo: 0,
    fiCapitaleFinanziato: 0,
    fiMonteInteressi: 0,
    fiRistornoSpese: 0,
    fiGettoniExtra: 0,
    fiRemunerazionePercApplicata: 0,
    fiBaseCalcoloApplicata: 'AUTO',
    fiMoltiplicatoreDurataApplicato: 0,
    fiProvvigioneFinanziamento: 0,
    fiTotaleRemunerazione: 0,
    fiAssicurazione: '',
    fiServiziDettaglio: [],
    fiTotaleImportoServizi: 0,
    fiTotaleRemunerazioneServizi: 0,
    fiScontoPush: 0,
    fiMargineNettoPratica: 0,
  };
}

interface ManualAnagraficaState {
  numeroContratto: string;
  dataContratto: string;
  canaleVendita: BackOfficeSaleChannel;
  modalitaPagamento: 'FINANZIAMENTO' | 'LEASING' | 'NOLEGGIO';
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
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function buildManualAnagraficaState(existing?: BackOfficeSaleDoc | null): ManualAnagraficaState {
  if (existing) {
    const pay =
      existing.modalitaPagamento === 'LEASING' || existing.modalitaPagamento === 'NOLEGGIO'
        ? existing.modalitaPagamento
        : 'FINANZIAMENTO';
    return {
      numeroContratto: existing.numeroContratto || '',
      dataContratto: existing.dataContratto || getTodayIso(),
      canaleVendita: existing.canaleVendita || 'NUOVO',
      modalitaPagamento: pay,
      codiceCliente: existing.codiceCliente || '',
      clienteNome: existing.clienteNome || '',
      comuneResidenza: existing.comuneResidenza || '',
      provinciaResidenza: existing.provinciaResidenza || '',
      clienteTelefono: existing.clienteTelefono || '',
      clienteEmail: existing.clienteEmail || '',
      venditoreNome: existing.venditoreNome || '',
      sede: existing.sede || 'Prato',
      marca: existing.marca || '',
      modello: existing.modello || '',
      allestimento: existing.allestimento || '',
      targa: existing.targa || '',
      telaio: existing.telaio || '',
      dataImmatricolazione: existing.dataImmatricolazione || '',
    };
  }
  return {
    numeroContratto: '',
    dataContratto: getTodayIso(),
    canaleVendita: 'NUOVO',
    modalitaPagamento: 'FINANZIAMENTO',
    codiceCliente: '',
    clienteNome: '',
    comuneResidenza: '',
    provinciaResidenza: '',
    clienteTelefono: '',
    clienteEmail: '',
    venditoreNome: '',
    sede: 'Prato',
    marca: '',
    modello: '',
    allestimento: '',
    targa: '',
    telaio: '',
    dataImmatricolazione: '',
  };
}

function parseNumericInput(raw: string): number {
  const normalized = raw.replace(',', '.').trim();
  if (!normalized) return 0;
  const n = Number(normalized);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export const BackOfficeFiPracticeModal: React.FC<BackOfficeFiPracticeModalProps> = ({
  sale,
  manualLiquidazione = null,
  mode,
  isFiManager,
  userProfile,
  catalog,
  onClose,
  onSaved,
  onOpenTariffeImport,
  monthClosedNotice = null,
}) => {
  const isMonthLocked = Boolean(monthClosedNotice);
  const isManualMode = Boolean(manualLiquidazione);
  const effectiveSale = manualLiquidazione ? manualLiquidazione.editingSale || null : sale;
  const activeCompany: BackOfficeSaleCompany | null = manualLiquidazione
    ? manualLiquidazione.company
    : sale?.company || null;

  const [draft, setDraft] = useState<BackOfficeFiAnagraficaDraft | null>(null);
  const [manualAnagrafica, setManualAnagrafica] = useState<ManualAnagraficaState>(() =>
    buildManualAnagraficaState(null)
  );
  const [liqDraft, setLiqDraft] = useState<BackOfficeFiLiquidazioneDraft>({
    fiNumeroContrattoFinanziamento: '',
    fiDataLiquidazione: getTodayIso(),
    fiImportoLiquidato: 0,
    fiLiquidazioneNote: '',
  });
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Manual Finanziaria management state (strictly NO default suggestions)
  const [showAddFinanziaria, setShowAddFinanziaria] = useState(false);
  const [showManageFinanziarie, setShowManageFinanziarie] = useState(false);
  const [newFinanziariaName, setNewFinanziariaName] = useState('');
  const [savingFinanziaria, setSavingFinanziaria] = useState(false);
  const [manualTariffaMode, setManualTariffaMode] = useState(false);
  const [selectedTariffaId, setSelectedTariffaId] = useState<string | null>(null);

  // Manual Assicurazione management state
  const [showAddAssicurazione, setShowAddAssicurazione] = useState(false);
  const [showManageAssicurazioni, setShowManageAssicurazioni] = useState(false);
  const [newAssicurazioneName, setNewAssicurazioneName] = useState('');
  const [savingAssicurazione, setSavingAssicurazione] = useState(false);

  const modalResetKey = manualLiquidazione
    ? `manual:${manualLiquidazione.company}:${manualLiquidazione.editingSale?.id || 'new'}`
    : sale
      ? `sale:${sale.id}`
      : 'closed';

  useEffect(() => {
    if (manualLiquidazione) {
      const editing = manualLiquidazione.editingSale || null;
      setDraft(editing ? buildInitialFiDraft(editing) : buildEmptyFiDraft());
      setManualAnagrafica(buildManualAnagraficaState(editing));
      setLiqDraft({
        fiNumeroContrattoFinanziamento: editing?.fiNumeroContrattoFinanziamento || '',
        fiDataLiquidazione: editing?.fiDataLiquidazione || getTodayIso(),
        fiImportoLiquidato: editing?.fiImportoLiquidato ?? 0,
        fiLiquidazioneNote: editing?.fiLiquidazioneNote || '',
      });
      setErrorMsg(null);
      setShowAddFinanziaria(false);
      setShowManageFinanziarie(false);
      setNewFinanziariaName('');
      setShowAddAssicurazione(false);
      setShowManageAssicurazioni(false);
      setNewAssicurazioneName('');
      setManualTariffaMode(false);
      setSelectedTariffaId(null);
    } else if (sale) {
      setDraft(buildInitialFiDraft(sale));
      setErrorMsg(null);
      setShowAddFinanziaria(false);
      setShowManageFinanziarie(false);
      setNewFinanziariaName('');
      setShowAddAssicurazione(false);
      setShowManageAssicurazioni(false);
      setNewAssicurazioneName('');
      setManualTariffaMode(false);
      setSelectedTariffaId(null);
    } else {
      setDraft(null);
      setSelectedTariffaId(null);
    }
  }, [modalResetKey]);

  // Dropdown options come EXCLUSIVELY from manually added finanziarie + listini finanziarie (+ saved value if legacy)
  const finanziarieOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of Array.isArray(catalog.fiFinanziarie) ? catalog.fiFinanziarie : []) {
      const clean = f.trim();
      if (clean && !map.has(clean.toLowerCase())) map.set(clean.toLowerCase(), clean);
    }
    for (const t of Array.isArray(catalog.fiTariffe) ? catalog.fiTariffe : []) {
      const clean = (t.finanziaria || '').trim();
      if (clean && !map.has(clean.toLowerCase())) map.set(clean.toLowerCase(), clean);
    }
    const current = draft?.fiFinanziaria?.trim() || '';
    if (current && !map.has(current.toLowerCase())) {
      map.set(current.toLowerCase(), current);
    }
    return Array.from(map.values()).sort((a, b) => a.localeCompare(b, 'it'));
  }, [catalog.fiFinanziarie, catalog.fiTariffe, draft?.fiFinanziaria]);

  const importedTariffe = useMemo(
    () => (Array.isArray(catalog.fiTariffe) ? catalog.fiTariffe : []),
    [catalog.fiTariffe]
  );

  const targetMeseCompetenza = isManualMode
    ? (liqDraft.fiDataLiquidazione || manualAnagrafica.dataContratto || '').slice(0, 7)
    : effectiveSale?.meseCompetenza || '';

  const finanziariaTariffe = useMemo(() => {
    if (importedTariffe.length === 0 || !draft?.fiFinanziaria?.trim()) {
      return [] as BackOfficeCatalogFiTariffaItem[];
    }
    const targetMonth = targetMeseCompetenza;
    const onlySelected = importedTariffe.filter((t) =>
      matchesSelectedFinanziaria(t.finanziaria || '', draft.fiFinanziaria)
    );
    return [...onlySelected].sort((a, b) => {
      const aExact = targetMonth && a.meseValidita === targetMonth ? 1 : 0;
      const bExact = targetMonth && b.meseValidita === targetMonth ? 1 : 0;
      if (bExact !== aExact) return bExact - aExact;
      const mCmp = (b.meseValidita || '').localeCompare(a.meseValidita || '');
      if (mCmp !== 0) return mCmp;
      const tCmp = a.tariffa.localeCompare(b.tariffa, 'it');
      if (tCmp !== 0) return tCmp;
      return (a.remunerazionePerc || 0) - (b.remunerazionePerc || 0);
    });
  }, [importedTariffe, draft?.fiFinanziaria, targetMeseCompetenza]);

  const hasDedicatedListinoForSelectedFin =
    Boolean(draft?.fiFinanziaria?.trim()) && finanziariaTariffe.length > 0;

  const catalogTariffaMatch = useMemo(() => {
    if (!draft?.fiTariffa || finanziariaTariffe.length === 0) return null;
    if (selectedTariffaId) {
      const exactById = finanziariaTariffe.find((t) => t.id === selectedTariffaId);
      if (exactById && exactById.tariffa === draft.fiTariffa) return exactById;
    }
    return findBestMatchingFiTariffa(finanziariaTariffe, {
      tariffa: draft.fiTariffa,
      finanziaria: draft.fiFinanziaria,
      meseCompetenza: targetMeseCompetenza,
      remunerazionePerc: draft.fiRemunerazionePercApplicata,
      tasso: draft.fiTasso,
    });
  }, [
    finanziariaTariffe,
    selectedTariffaId,
    draft?.fiTariffa,
    draft?.fiFinanziaria,
    draft?.fiRemunerazionePercApplicata,
    draft?.fiTasso,
    targetMeseCompetenza,
  ]);

  const selectedTariffaSelectValue = useMemo(() => {
    if (!draft?.fiTariffa) return '';
    if (catalogTariffaMatch) return `id:${catalogTariffaMatch.id}`;
    return `raw:${draft.fiTariffa}`;
  }, [draft?.fiTariffa, catalogTariffaMatch]);

  const remCalc = useMemo(() => {
    if (!draft) return null;
    return computeFiRemunerazione({
      fiFinanziaria: draft.fiFinanziaria,
      fiTipoFinanziamento: draft.fiTipoFinanziamento,
      fiStruttura: draft.fiStruttura,
      fiDurataMesi: draft.fiDurataMesi,
      fiDurataPrimoPeriodo: draft.fiDurataPrimoPeriodo,
      fiDurataSecondoPeriodo: draft.fiDurataSecondoPeriodo,
      fiCapitaleFinanziato: draft.fiCapitaleFinanziato,
      fiMonteInteressi: draft.fiMonteInteressi,
      fiRistornoSpese: draft.fiRistornoSpese,
      fiGettoniExtra: draft.fiGettoniExtra,
      fiRemunerazionePercApplicata: draft.fiRemunerazionePercApplicata,
      fiBaseCalcoloApplicata: draft.fiBaseCalcoloApplicata,
      stellantisMultipliers: catalog.fiStellantisMultipliers,
    });
  }, [draft, catalog.fiStellantisMultipliers]);

  const assicurazioniOptions = useMemo(() => {
    const out: string[] = [...BO_FI_BUILTIN_ASSICURAZIONI];
    const seen = new Set(out.map((a) => a.toLowerCase()));
    const customList = Array.isArray(catalog.fiAssicurazioni) ? catalog.fiAssicurazioni : [];
    const sortedCustom = [...customList]
      .map((a) => a.trim())
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, 'it'));
    for (const a of sortedCustom) {
      if (!seen.has(a.toLowerCase())) {
        seen.add(a.toLowerCase());
        out.push(a);
      }
    }
    const current = draft?.fiAssicurazione?.trim() || '';
    if (current && !seen.has(current.toLowerCase())) {
      out.push(current);
    }
    return out;
  }, [catalog.fiAssicurazioni, draft?.fiAssicurazione]);

  const serviziSummary = useMemo(() => {
    if (!draft) return null;
    return computeFiServiziSummary({
      fiAssicurazione: draft.fiAssicurazione,
      fiServiziDettaglio: draft.fiServiziDettaglio,
      fiFinanziaria: draft.fiFinanziaria,
      fiImportoDaLiquidare: draft.fiImportoDaLiquidare,
    });
  }, [
    draft?.fiAssicurazione,
    draft?.fiServiziDettaglio,
    draft?.fiFinanziaria,
    draft?.fiImportoDaLiquidare,
  ]);

  const handleSelectImportedTariffa = (selectedValue: string) => {
    if (!selectedValue) {
      setSelectedTariffaId(null);
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              fiTariffa: '',
              fiRemunerazionePercApplicata: 0,
              fiBaseCalcoloApplicata: 'AUTO',
            }
          : prev
      );
      return;
    }

    let match: BackOfficeCatalogFiTariffaItem | undefined;
    if (selectedValue.startsWith('id:')) {
      const targetId = selectedValue.slice(3);
      match = finanziariaTariffe.find((t) => t.id === targetId);
    } else if (selectedValue.startsWith('raw:')) {
      const rawName = selectedValue.slice(4);
      setSelectedTariffaId(null);
      setDraft((prev) => (prev ? { ...prev, fiTariffa: rawName } : prev));
      return;
    } else {
      match = finanziariaTariffe.find((t) => t.tariffa === selectedValue);
    }

    setSelectedTariffaId(match ? match.id : null);
    setDraft((prev) => {
      if (!prev) return prev;
      if (!match) return { ...prev, fiTariffa: selectedValue };
      const next: BackOfficeFiAnagraficaDraft = {
        ...prev,
        fiTariffa: match.tariffa,
        fiRemunerazionePercApplicata: match.remunerazionePerc ?? 0,
        fiBaseCalcoloApplicata: match.baseCalcolo || 'AUTO',
      };
      if (match.tasso && match.tasso > 0) {
        next.fiTasso = match.tasso;
      }
      if (!prev.fiFinanziaria && match.finanziaria) {
        next.fiFinanziaria = match.finanziaria;
      }
      if (!prev.fiTipoFinanziamento && match.tipoFinanziamento) {
        next.fiTipoFinanziamento = match.tipoFinanziamento;
      }
      if (!prev.fiStruttura && match.struttura) {
        next.fiStruttura = match.struttura;
        next.fiProdotto =
          match.struttura === 'LINEARE' ? 'CLASSICO' : match.prodotto || prev.fiProdotto;
      } else if (!prev.fiProdotto && match.prodotto) {
        next.fiProdotto = match.prodotto;
      }
      return next;
    });
  };

  if ((!effectiveSale && !isManualMode) || !activeCompany || !draft || !remCalc || !serviziSummary) {
    return null;
  }

  const companyMeta = BO_SALE_COMPANY_META[activeCompany];
  const modeLabel = isManualMode
    ? 'b) Fatturato · Inserimento Manuale Liquidazione'
    : mode === 'venduto'
      ? 'a) Venduto'
      : 'b) Fatturato';
  const structureProducts =
    draft.fiStruttura && draft.fiStruttura !== 'NOLEGGIO'
      ? BO_FI_PRODOTTI_BY_STRUTTURA[draft.fiStruttura]
      : [];
  const isFreeValueFidelizzante =
    draft.fiStruttura === 'FIDELIZZANTE' && draft.fiProdotto === 'FREE-VALUE';

  const handlePrint = () => {
    if (!effectiveSale) return;
    const opName = userProfile.displayName || userProfile.email || 'F&I Manager';
    if (isManualMode && effectiveSale.fiProtocolloLiquidazione) {
      printBackOfficeFiLiquidazioneArchivioPdf(
        buildFiLiquidazioneArchivioPdfInputFromSale(effectiveSale, opName)
      );
      return;
    }
    printBackOfficeSingleContract(
      effectiveSale,
      opName,
      `2° Gestione Finanziamenti F.&I. Manager · ${modeLabel}`
    );
  };

  const handleStructureChange = (nextStruttura: BackOfficeFiStruttura) => {
    setDraft((prev) => {
      if (!prev) return prev;
      let nextProdotto = prev.fiProdotto;
      if (nextStruttura === 'LINEARE') {
        nextProdotto = 'CLASSICO';
      } else if (nextStruttura === '' || nextStruttura === 'NOLEGGIO') {
        const allKnown = [
          ...BO_FI_PRODOTTI_BY_STRUTTURA.LINEARE,
          ...BO_FI_PRODOTTI_BY_STRUTTURA.FIDELIZZANTE,
          ...BO_FI_PRODOTTI_BY_STRUTTURA.DOPPIO_PERIODO,
          ...BO_FI_PRODOTTI_BY_STRUTTURA.LEASING,
        ];
        if (nextStruttura === '' || allKnown.includes(prev.fiProdotto)) {
          nextProdotto = '';
        }
      } else {
        const allowed = BO_FI_PRODOTTI_BY_STRUTTURA[nextStruttura];
        if (!allowed.includes(prev.fiProdotto)) {
          nextProdotto = '';
        }
      }

      return {
        ...prev,
        fiStruttura: nextStruttura,
        fiProdotto: nextProdotto,
      };
    });
  };

  const handleAddFinanziaria = async () => {
    const cleaned = newFinanziariaName.trim().slice(0, 80);
    if (!cleaned) return;
    setSavingFinanziaria(true);
    setErrorMsg(null);
    try {
      const existing = Array.isArray(catalog.fiFinanziarie) ? catalog.fiFinanziarie : [];
      const alreadyExists = existing.find((f) => f.toLowerCase() === cleaned.toLowerCase());
      if (!alreadyExists) {
        await saveBackOfficeFiFinanziarie(
          activeCompany,
          catalog,
          [...existing, cleaned],
          userProfile
        );
      }
      setDraft((prev) => (prev ? { ...prev, fiFinanziaria: alreadyExists || cleaned } : prev));
      setNewFinanziariaName('');
      setShowAddFinanziaria(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Errore durante l’aggiunta della finanziaria.'
      );
    } finally {
      setSavingFinanziaria(false);
    }
  };

  const handleRemoveFinanziariaFromList = async (nameToRemove: string) => {
    setSavingFinanziaria(true);
    setErrorMsg(null);
    try {
      const existing = Array.isArray(catalog.fiFinanziarie) ? catalog.fiFinanziarie : [];
      const next = existing.filter((f) => f.toLowerCase() !== nameToRemove.toLowerCase());
      await saveBackOfficeFiFinanziarie(activeCompany, catalog, next, userProfile);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Errore durante la rimozione della finanziaria.'
      );
    } finally {
      setSavingFinanziaria(false);
    }
  };

  const handleAssicurazioneChange = (nextAssicurazione: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const customRows = prev.fiServiziDettaglio.filter(
        (it) => it.isCustom || it.code === 'CUSTOM'
      );
      if (!nextAssicurazione.trim()) {
        return {
          ...prev,
          fiAssicurazione: '',
          fiServiziDettaglio: customRows,
        };
      }
      const nextTemplate = createDefaultFiServiziForProvider(nextAssicurazione);
      return {
        ...prev,
        fiAssicurazione: nextAssicurazione,
        fiServiziDettaglio: [...nextTemplate, ...customRows],
      };
    });
  };

  const handleAddAssicurazione = async () => {
    const cleaned = newAssicurazioneName.trim().slice(0, 80);
    if (!cleaned) return;
    setSavingAssicurazione(true);
    setErrorMsg(null);
    try {
      const builtinMatch = BO_FI_BUILTIN_ASSICURAZIONI.find(
        (b) => b.toLowerCase() === cleaned.toLowerCase()
      );
      const existing = Array.isArray(catalog.fiAssicurazioni) ? catalog.fiAssicurazioni : [];
      const existingMatch = existing.find((a) => a.toLowerCase() === cleaned.toLowerCase());
      const resolvedName = builtinMatch || existingMatch || cleaned;
      if (!builtinMatch && !existingMatch) {
        await saveBackOfficeFiAssicurazioni(
          activeCompany,
          catalog,
          [...existing, cleaned],
          userProfile
        );
      }
      handleAssicurazioneChange(resolvedName);
      setNewAssicurazioneName('');
      setShowAddAssicurazione(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Errore durante l’aggiunta dell’assicurazione.'
      );
    } finally {
      setSavingAssicurazione(false);
    }
  };

  const handleRemoveAssicurazioneFromList = async (nameToRemove: string) => {
    setSavingAssicurazione(true);
    setErrorMsg(null);
    try {
      const existing = Array.isArray(catalog.fiAssicurazioni) ? catalog.fiAssicurazioni : [];
      const next = existing.filter((a) => a.toLowerCase() !== nameToRemove.toLowerCase());
      await saveBackOfficeFiAssicurazioni(activeCompany, catalog, next, userProfile);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Errore durante la rimozione dell’assicurazione.'
      );
    } finally {
      setSavingAssicurazione(false);
    }
  };

  const handleUpdateServizioItem = (
    itemId: string,
    patch: Partial<BackOfficeFiServizioItem>,
    autoActivate = false
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        fiServiziDettaglio: prev.fiServiziDettaglio.map((item) => {
          if (item.id !== itemId) return item;
          const next = { ...item, ...patch };
          if (autoActivate && !item.attivo) {
            next.attivo = true;
          }
          return next;
        }),
      };
    });
  };

  const handleAddCustomServizio = () => {
    setDraft((prev) => {
      if (!prev || prev.fiServiziDettaglio.length >= MAX_FI_SERVIZI_PER_SALE) return prev;
      const newItem: BackOfficeFiServizioItem = {
        id: `custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        code: 'CUSTOM',
        nome: '',
        attivo: true,
        tipo: '',
        importo: 0,
        durataMesi: 0,
        provvPerc: 0,
        isCustom: true,
      };
      return {
        ...prev,
        fiServiziDettaglio: [...prev.fiServiziDettaglio, newItem],
      };
    });
  };

  const handleRemoveCustomServizio = (itemId: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        fiServiziDettaglio: prev.fiServiziDettaglio.filter((it) => it.id !== itemId),
      };
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFiManager || isMonthLocked) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      if (isManualMode && manualLiquidazione) {
        const manualInput: BackOfficeFiManualLiquidazioneInput = {
          company: manualLiquidazione.company,
          numeroContratto: manualAnagrafica.numeroContratto,
          dataContratto: manualAnagrafica.dataContratto,
          canaleVendita: manualAnagrafica.canaleVendita,
          codiceCliente: manualAnagrafica.codiceCliente,
          clienteNome: manualAnagrafica.clienteNome,
          comuneResidenza: manualAnagrafica.comuneResidenza,
          provinciaResidenza: manualAnagrafica.provinciaResidenza,
          clienteTelefono: manualAnagrafica.clienteTelefono,
          clienteEmail: manualAnagrafica.clienteEmail,
          venditoreNome: manualAnagrafica.venditoreNome,
          sede: manualAnagrafica.sede,
          marca: manualAnagrafica.marca,
          modello: manualAnagrafica.modello,
          allestimento: manualAnagrafica.allestimento,
          targa: manualAnagrafica.targa,
          telaio: manualAnagrafica.telaio,
          dataImmatricolazione: manualAnagrafica.dataImmatricolazione,
          modalitaPagamento: manualAnagrafica.modalitaPagamento,
          fiDraft: draft,
          liquidazioneDraft: liqDraft,
        };
        const opName = userProfile.displayName || userProfile.email || 'F&I Manager';
        if (manualLiquidazione.editingSale) {
          const res = await updateManualBackOfficeFiLiquidazione(
            manualLiquidazione.editingSale,
            manualInput,
            userProfile,
            catalog.fiStellantisMultipliers
          );
          const finalNumeroContratto =
            manualInput.numeroContratto.trim().toUpperCase().length >= 6
              ? manualInput.numeroContratto.trim().toUpperCase()
              : manualLiquidazione.editingSale.numeroContratto;
          printBackOfficeFiLiquidazioneArchivioPdf({
            company: manualInput.company,
            protocollo: res.protocollo,
            numeroContratto: finalNumeroContratto,
            dataContratto: manualInput.dataContratto || liqDraft.fiDataLiquidazione,
            canaleVendita: manualInput.canaleVendita,
            clienteNome: manualInput.clienteNome,
            codiceCliente: manualInput.codiceCliente,
            comuneResidenza: manualInput.comuneResidenza,
            provinciaResidenza: manualInput.provinciaResidenza,
            clienteTelefono: manualInput.clienteTelefono,
            venditoreNome: manualInput.venditoreNome || 'F&I Manager',
            sede: manualInput.sede,
            marca: manualInput.marca,
            modello: manualInput.modello,
            allestimento: manualInput.allestimento,
            targa: manualInput.targa,
            telaio: manualInput.telaio,
            dataImmatricolazione: manualInput.dataImmatricolazione,
            modalitaPagamento: manualInput.modalitaPagamento,
            fiFinanziaria: draft.fiFinanziaria,
            fiTipoFinanziamento: draft.fiTipoFinanziamento,
            fiStruttura: draft.fiStruttura,
            fiProdotto: draft.fiProdotto,
            fiTariffa: draft.fiTariffa,
            fiTasso: draft.fiTasso,
            fiDurataMesi: draft.fiDurataMesi || draft.fiDurataPrimoPeriodo,
            fiDurataPrimoPeriodo: draft.fiDurataPrimoPeriodo,
            fiDurataSecondoPeriodo: draft.fiDurataSecondoPeriodo,
            fiValoreVgf: draft.fiValoreVgf,
            fiValoreMaxirata: draft.fiValoreMaxirata,
            fiValoreRiscatto: draft.fiValoreRiscatto,
            fiImportoVendutoPrevisto: draft.fiImportoDaLiquidare || draft.fiCapitaleFinanziato,
            fiCapitaleFinanziato: draft.fiCapitaleFinanziato,
            fiAssicurazione: draft.fiAssicurazione,
            fiServiziDettaglio: draft.fiServiziDettaglio,
            fiNumeroContrattoFinanziamento: liqDraft.fiNumeroContrattoFinanziamento.trim(),
            fiDataLiquidazione: liqDraft.fiDataLiquidazione,
            fiImportoLiquidato: Number(liqDraft.fiImportoLiquidato) || 0,
            fiLiquidazioneNote: liqDraft.fiLiquidazioneNote,
            isManuale: true,
            operatorName: opName,
          });
          onSaved(
            `Liquidazione manuale aggiornata (${manualInput.clienteNome}) · Protocollo ${res.protocollo} · PDF archivio scaricato.`
          );
        } else {
          const res = await createManualBackOfficeFiLiquidazione(
            manualInput,
            userProfile,
            catalog.fiStellantisMultipliers
          );
          printBackOfficeFiLiquidazioneArchivioPdf({
            company: manualInput.company,
            protocollo: res.protocollo,
            numeroContratto: res.numeroContratto,
            dataContratto: manualInput.dataContratto || liqDraft.fiDataLiquidazione,
            canaleVendita: manualInput.canaleVendita,
            clienteNome: manualInput.clienteNome,
            codiceCliente: manualInput.codiceCliente,
            comuneResidenza: manualInput.comuneResidenza,
            provinciaResidenza: manualInput.provinciaResidenza,
            clienteTelefono: manualInput.clienteTelefono,
            venditoreNome: manualInput.venditoreNome || 'F&I Manager',
            sede: manualInput.sede,
            marca: manualInput.marca,
            modello: manualInput.modello,
            allestimento: manualInput.allestimento,
            targa: manualInput.targa,
            telaio: manualInput.telaio,
            dataImmatricolazione: manualInput.dataImmatricolazione,
            modalitaPagamento: manualInput.modalitaPagamento,
            fiFinanziaria: draft.fiFinanziaria,
            fiTipoFinanziamento: draft.fiTipoFinanziamento,
            fiStruttura: draft.fiStruttura,
            fiProdotto: draft.fiProdotto,
            fiTariffa: draft.fiTariffa,
            fiTasso: draft.fiTasso,
            fiDurataMesi: draft.fiDurataMesi || draft.fiDurataPrimoPeriodo,
            fiDurataPrimoPeriodo: draft.fiDurataPrimoPeriodo,
            fiDurataSecondoPeriodo: draft.fiDurataSecondoPeriodo,
            fiValoreVgf: draft.fiValoreVgf,
            fiValoreMaxirata: draft.fiValoreMaxirata,
            fiValoreRiscatto: draft.fiValoreRiscatto,
            fiImportoVendutoPrevisto: draft.fiImportoDaLiquidare || draft.fiCapitaleFinanziato,
            fiCapitaleFinanziato: draft.fiCapitaleFinanziato,
            fiAssicurazione: draft.fiAssicurazione,
            fiServiziDettaglio: draft.fiServiziDettaglio,
            fiNumeroContrattoFinanziamento: liqDraft.fiNumeroContrattoFinanziamento.trim(),
            fiDataLiquidazione: liqDraft.fiDataLiquidazione,
            fiImportoLiquidato: Number(liqDraft.fiImportoLiquidato) || 0,
            fiLiquidazioneNote: liqDraft.fiLiquidazioneNote,
            isManuale: true,
            operatorName: opName,
          });
          onSaved(
            `Liquidazione manuale registrata e convalidata (${manualInput.clienteNome}) · Protocollo assegnato: ${res.protocollo} · PDF archivio scaricato.`
          );
        }
        onClose();
        return;
      }

      if (!effectiveSale) return;
      await updateBackOfficeSaleFiAnagrafica(
        effectiveSale,
        draft,
        userProfile,
        catalog.fiStellantisMultipliers
      );
      onSaved(
        `Dati finanziamento e remunerazione salvati per contratto ${effectiveSale.numeroContratto}.`
      );
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Errore durante il salvataggio dei dati F&I.'
      );
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0B1F42] disabled:bg-slate-100 disabled:text-slate-500';
  const monoInputClass = `${inputClass} font-mono tabular-nums`;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-50 flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fi-practice-modal-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full h-full flex flex-col overflow-hidden"
      >
        {/* Top Full-Screen Operational Bar */}
        <header className="px-4 sm:px-8 py-3.5 bg-[#0B1F42] text-white border-b border-white/10 shrink-0">
          <div className="max-w-7xl mx-auto w-full flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Torna indietro</span>
              </button>
              <div className="h-7 w-px bg-white/15 hidden sm:block shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="text-[11px] text-slate-300 truncate">
                  2° Gestione Finanziamenti F.&amp;I. Manager <span aria-hidden="true">·</span>{' '}
                  {modeLabel} <span aria-hidden="true">·</span> {companyMeta.shortLabel}
                </div>
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                  <h2
                    id="fi-practice-modal-title"
                    className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-white truncate"
                  >
                    {isManualMode
                      ? effectiveSale
                        ? `Modifica Liquidazione Manuale · ${effectiveSale.fiProtocolloLiquidazione || effectiveSale.numeroContratto}`
                        : 'Nuova Liquidazione Manuale (Fuori Venduto)'
                      : `Pratica ${effectiveSale?.numeroContratto || ''}`}
                  </h2>
                  {isManualMode ? (
                    effectiveSale?.fiProtocolloLiquidazione ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-300/40 text-emerald-200 font-mono text-xs font-bold whitespace-nowrap">
                        <FileCheck2 className="w-3.5 h-3.5" />
                        <span>Prot. {effectiveSale.fiProtocolloLiquidazione}</span>
                      </span>
                    ) : (
                      <span className="text-xs text-amber-200 whitespace-nowrap">
                        Inserimento completo anagrafica + finanziamento + liquidazione
                      </span>
                    )
                  ) : effectiveSale ? (
                    <span className="text-xs text-slate-300 font-mono tabular-nums whitespace-nowrap">
                      Contratto del {formatDateIT(effectiveSale.dataContratto)}{' '}
                      <span aria-hidden="true">·</span>{' '}
                      <span className="font-sans">
                        {BO_SALE_PAYMENT_LABELS[effectiveSale.modalitaPagamento]}
                      </span>
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {effectiveSale && (
                <button
                  type="button"
                  onClick={handlePrint}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Stampa</span>
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Full-Screen Scrollable Body — Customer Anagrafica + Reserved F&I Manager Section (+ Manual Liquidation) */}
        <div className="flex-1 overflow-y-auto bg-slate-50 px-4 sm:px-8 py-6 sm:py-8">
          <div className="max-w-7xl mx-auto w-full bg-white border border-slate-200 rounded-xl p-5 sm:p-8 space-y-7">
          {monthClosedNotice && (
            <div className="bg-red-50 border border-red-300 text-[#B00014] rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" />
              <span>{monthClosedNotice}</span>
            </div>
          )}
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-[#B00014] rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          <fieldset disabled={isMonthLocked} className="space-y-7 min-w-0 border-0 p-0 m-0">

          {/* 01. Dati Anagrafici Cliente & Veicolo */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-slate-200">
              <h3 className="font-display text-sm font-extrabold text-[#0B1F42]">
                {isManualMode
                  ? '01. Registrazione Anagrafica Contratto & Veicolo (senza campagne / OCF / CCF)'
                  : '01. Dati Anagrafici Cliente'}
              </h3>
              <span className="text-xs font-medium text-slate-500">
                {isManualMode ? 'Compilazione manuale F&I' : 'Sola visione'}
              </span>
            </div>

            {isManualMode ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">
                    N° Contratto di Reg. (facoltativo)
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={manualAnagrafica.numeroContratto}
                    onChange={(e) =>
                      setManualAnagrafica((prev) => ({
                        ...prev,
                        numeroContratto: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder="Es. 2026VNP00123 (auto se vuoto)"
                    className={monoInputClass}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">Data Contratto</label>
                  <input
                    type="date"
                    value={manualAnagrafica.dataContratto}
                    onChange={(e) =>
                      setManualAnagrafica((prev) => ({
                        ...prev,
                        dataContratto: e.target.value,
                      }))
                    }
                    className={monoInputClass}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">Canale Veicolo *</label>
                  <select
                    value={manualAnagrafica.canaleVendita}
                    onChange={(e) =>
                      setManualAnagrafica((prev) => ({
                        ...prev,
                        canaleVendita: e.target.value as BackOfficeSaleChannel,
                      }))
                    }
                    className={inputClass}
                  >
                    <option value="NUOVO">{BO_SALE_CHANNEL_LABELS.NUOVO}</option>
                    <option value="KM0">{BO_SALE_CHANNEL_LABELS.KM0}</option>
                    <option value="USATO">{BO_SALE_CHANNEL_LABELS.USATO}</option>
                    <option value="NOLEGGIO_LT">{BO_SALE_CHANNEL_LABELS.NOLEGGIO_LT}</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">
                    Formula Pagamento *
                  </label>
                  <select
                    value={manualAnagrafica.modalitaPagamento}
                    onChange={(e) =>
                      setManualAnagrafica((prev) => ({
                        ...prev,
                        modalitaPagamento: e.target.value as
                          | 'FINANZIAMENTO'
                          | 'LEASING'
                          | 'NOLEGGIO',
                      }))
                    }
                    className={inputClass}
                  >
                    <option value="FINANZIAMENTO">Rateale</option>
                    <option value="LEASING">Leasing</option>
                    <option value="NOLEGGIO">Noleggio</option>
                  </select>
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-extrabold text-[#0B1F42] block">
                    Cognome e Nome / Ragione Sociale *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={140}
                    value={manualAnagrafica.clienteNome}
                    onChange={(e) =>
                      setManualAnagrafica((prev) => ({
                        ...prev,
                        clienteNome: e.target.value,
                      }))
                    }
                    placeholder="Es. ROSSI MARIO"
                    className={inputClass}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">Codice Cliente</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={manualAnagrafica.codiceCliente}
                    onChange={(e) =>
                      setManualAnagrafica((prev) => ({
                        ...prev,
                        codiceCliente: e.target.value,
                      }))
                    }
                    placeholder="Codice Infinity"
                    className={monoInputClass}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">Venditore *</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    list="manual-liq-venditori-list"
                    value={manualAnagrafica.venditoreNome}
                    onChange={(e) =>
                      setManualAnagrafica((prev) => ({
                        ...prev,
                        venditoreNome: e.target.value,
                      }))
                    }
                    placeholder="Nome e Cognome venditore"
                    className={inputClass}
                  />
                  <datalist id="manual-liq-venditori-list">
                    <option value={PISTOIA_SALONE_GROUP_NAME} />
                    {(catalog.venditori || [])
                      .filter((v) => v !== PISTOIA_SALONE_GROUP_NAME)
                      .map((v) => (
                        <option key={v} value={v} />
                      ))}
                  </datalist>
                  {isPistoiaSaloneMemberName(manualAnagrafica.venditoreNome) && (
                    <p className="text-[10px] font-semibold text-[#0B1F42]">
                      {isPistoiaSaloneIndividualName(manualAnagrafica.venditoreNome)
                        ? `Accorpato automaticamente a: ${PISTOIA_SALONE_GROUP_NAME}`
                        : `Raggruppamento cumulativo: ${PISTOIA_SALONE_MEMBERS_LABEL}`}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">Comune Residenza</label>
                  <input
                    type="text"
                    maxLength={80}
                    value={manualAnagrafica.comuneResidenza}
                    onChange={(e) =>
                      setManualAnagrafica((prev) => ({
                        ...prev,
                        comuneResidenza: e.target.value,
                      }))
                    }
                    placeholder="Es. Prato"
                    className={inputClass}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">Provincia</label>
                  <input
                    type="text"
                    maxLength={10}
                    value={manualAnagrafica.provinciaResidenza}
                    onChange={(e) =>
                      setManualAnagrafica((prev) => ({
                        ...prev,
                        provinciaResidenza: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder="PO"
                    className={monoInputClass}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">Telefono</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={manualAnagrafica.clienteTelefono}
                    onChange={(e) =>
                      setManualAnagrafica((prev) => ({
                        ...prev,
                        clienteTelefono: e.target.value,
                      }))
                    }
                    placeholder="Cellulare / Telefono"
                    className={monoInputClass}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">Email</label>
                  <input
                    type="email"
                    maxLength={120}
                    value={manualAnagrafica.clienteEmail}
                    onChange={(e) =>
                      setManualAnagrafica((prev) => ({
                        ...prev,
                        clienteEmail: e.target.value,
                      }))
                    }
                    placeholder="cliente@email.it"
                    className={inputClass}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-extrabold text-[#0B1F42] block">Marca *</label>
                  <input
                    type="text"
                    required
                    maxLength={60}
                    value={manualAnagrafica.marca}
                    onChange={(e) =>
                      setManualAnagrafica((prev) => ({
                        ...prev,
                        marca: e.target.value,
                      }))
                    }
                    placeholder="Es. PEUGEOT / FIAT / JEEP"
                    className={inputClass}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-extrabold text-[#0B1F42] block">Modello *</label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={manualAnagrafica.modello}
                    onChange={(e) =>
                      setManualAnagrafica((prev) => ({
                        ...prev,
                        modello: e.target.value,
                      }))
                    }
                    placeholder="Es. 208 / PANDA / AVENGER"
                    className={inputClass}
                  />
                </div>

                <div className="sm:col-span-2 space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">Allestimento</label>
                  <input
                    type="text"
                    maxLength={140}
                    value={manualAnagrafica.allestimento}
                    onChange={(e) =>
                      setManualAnagrafica((prev) => ({
                        ...prev,
                        allestimento: e.target.value,
                      }))
                    }
                    placeholder="Versione / Motorizzazione"
                    className={inputClass}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">Targa</label>
                  <input
                    type="text"
                    maxLength={20}
                    value={manualAnagrafica.targa}
                    onChange={(e) =>
                      setManualAnagrafica((prev) => ({
                        ...prev,
                        targa: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder="AA000AA"
                    className={monoInputClass}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">Telaio (VIN)</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={manualAnagrafica.telaio}
                    onChange={(e) =>
                      setManualAnagrafica((prev) => ({
                        ...prev,
                        telaio: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder="Numero telaio"
                    className={monoInputClass}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">
                    Data Immatricolazione
                  </label>
                  <input
                    type="date"
                    value={manualAnagrafica.dataImmatricolazione}
                    onChange={(e) =>
                      setManualAnagrafica((prev) => ({
                        ...prev,
                        dataImmatricolazione: e.target.value,
                      }))
                    }
                    className={monoInputClass}
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-700 block">Sede</label>
                  <input
                    type="text"
                    maxLength={60}
                    value={manualAnagrafica.sede}
                    onChange={(e) =>
                      setManualAnagrafica((prev) => ({
                        ...prev,
                        sede: e.target.value,
                      }))
                    }
                    placeholder="Prato"
                    className={inputClass}
                  />
                </div>
              </div>
            ) : (
              <dl className="grid grid-cols-1 sm:grid-cols-3 gap-x-6 gap-y-4 text-sm">
                <div className="sm:col-span-2">
                  <dt className="text-xs font-medium text-slate-500">Cliente / Ragione Sociale</dt>
                  <dd className="mt-1 font-bold text-[#0B1F42] break-words">
                    {effectiveSale?.clienteNome || '—'}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-slate-500">Codice Cliente</dt>
                  <dd className="mt-1 font-mono tabular-nums font-semibold text-slate-900">
                    {effectiveSale?.codiceCliente || '—'}
                  </dd>
                </div>

                <div className="sm:col-span-2">
                  <dt className="text-xs font-medium text-slate-500">Comune di Residenza</dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {effectiveSale?.comuneResidenza || '—'}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-slate-500">Provincia</dt>
                  <dd className="mt-1 font-mono font-semibold text-slate-900">
                    {effectiveSale?.provinciaResidenza || '—'}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-slate-500">Telefono</dt>
                  <dd className="mt-1 font-mono tabular-nums font-semibold text-slate-900">
                    {effectiveSale?.clienteTelefono || '—'}
                  </dd>
                </div>

                <div className="sm:col-span-2">
                  <dt className="text-xs font-medium text-slate-500">Email</dt>
                  <dd className="mt-1 font-semibold text-slate-900 break-all">
                    {effectiveSale?.clienteEmail || '—'}
                  </dd>
                </div>
              </dl>
            )}
          </section>

          {/* 02. Sezione Riservata F&I Manager — Anagrafica del Finanziamento */}
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-slate-200">
              <div>
                <h3 className="font-display text-sm font-extrabold text-[#0B1F42]">
                  02. Sezione Riservata F&amp;I Manager — Anagrafica del Finanziamento
                </h3>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B00014]">
                {isFiManager ? (
                  <>
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Area Riservata F&amp;I Manager</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5 text-slate-500" />
                    <span className="text-slate-500">Accesso riservato</span>
                  </>
                )}
              </span>
            </div>

            {!isFiManager ? (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-5 py-6 flex items-start gap-3">
                <Lock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="text-sm font-bold text-slate-800">
                    Sezione riservata al profilo F&amp;I Manager
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    I dati anagrafici del finanziamento sono visibili e modificabili
                    esclusivamente dal reparto F&amp;I Manager.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Blocco A: Finanziaria, Importo da Liquidare, Tipo Finanziamento */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Finanziaria — Dropdown senza suggerimenti + Aggiungi a mano */}
                  <div className="sm:col-span-2 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold text-slate-700">Finanziaria</label>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddFinanziaria((v) => !v);
                            setShowManageFinanziarie(false);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#B00014] hover:text-red-800 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Aggiungi finanziaria</span>
                        </button>
                        {(catalog.fiFinanziarie || []).length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowManageFinanziarie((v) => !v);
                              setShowAddFinanziaria(false);
                            }}
                            className="text-xs font-semibold text-slate-500 hover:text-[#0B1F42] cursor-pointer"
                          >
                            {showManageFinanziarie ? 'Chiudi elenco' : 'Gestisci elenco'}
                          </button>
                        )}
                      </div>
                    </div>

                    <select
                      value={draft.fiFinanziaria}
                      onChange={(e) => {
                        const nextFin = e.target.value;
                        setSelectedTariffaId(null);
                        setManualTariffaMode(false);
                        setDraft((prev) => {
                          if (!prev) return prev;
                          const prevTariffaBelongsToNextFin =
                            prev.fiTariffa &&
                            nextFin.trim() &&
                            importedTariffe.some(
                              (t) =>
                                t.tariffa.toLowerCase() === prev.fiTariffa.trim().toLowerCase() &&
                                matchesSelectedFinanziaria(t.finanziaria || '', nextFin)
                            );
                          const prevTariffaWasFromAnotherListino =
                            prev.fiTariffa &&
                            !prevTariffaBelongsToNextFin &&
                            importedTariffe.some(
                              (t) =>
                                t.tariffa.toLowerCase() === prev.fiTariffa.trim().toLowerCase()
                            );
                          return {
                            ...prev,
                            fiFinanziaria: nextFin,
                            fiBaseCalcoloApplicata: 'AUTO',
                            ...(prevTariffaWasFromAnotherListino
                              ? { fiTariffa: '', fiRemunerazionePercApplicata: 0 }
                              : {}),
                          };
                        });
                      }}
                      className={inputClass}
                    >
                      <option value="">
                        {finanziarieOptions.length === 0
                          ? 'Nessuna finanziaria in elenco — aggiungine una a mano'
                          : 'Seleziona finanziaria...'}
                      </option>
                      {finanziarieOptions.map((fin) => (
                        <option key={fin} value={fin}>
                          {fin}
                        </option>
                      ))}
                    </select>

                    {showAddFinanziaria && (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={newFinanziariaName}
                          onChange={(e) => setNewFinanziariaName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleAddFinanziaria();
                            }
                          }}
                          maxLength={80}
                          placeholder="Scrivi nome finanziaria da aggiungere..."
                          className={inputClass}
                        />
                        <button
                          type="button"
                          disabled={savingFinanziaria || !newFinanziariaName.trim()}
                          onClick={() => void handleAddFinanziaria()}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>{savingFinanziaria ? 'Salvo...' : 'Aggiungi'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddFinanziaria(false);
                            setNewFinanziariaName('');
                          }}
                          className="p-2 rounded-xl border border-slate-300 text-slate-500 hover:text-slate-800 cursor-pointer"
                          aria-label="Annulla aggiunta finanziaria"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {showManageFinanziarie && (catalog.fiFinanziarie || []).length > 0 && (
                      <div className="pt-1.5 border-t border-slate-200 space-y-1">
                        <div className="text-[11px] font-medium text-slate-500">
                          Finanziarie salvate per {companyMeta.shortLabel}
                        </div>
                        <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl bg-slate-50 overflow-hidden">
                          {(catalog.fiFinanziarie || []).map((fin) => (
                            <li
                              key={fin}
                              className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs"
                            >
                              <span className="font-semibold text-slate-800 truncate">{fin}</span>
                              <button
                                type="button"
                                disabled={savingFinanziaria}
                                onClick={() => void handleRemoveFinanziariaFromList(fin)}
                                className="inline-flex items-center gap-1 text-slate-500 hover:text-[#B00014] font-semibold cursor-pointer disabled:opacity-40"
                                title={`Rimuovi ${fin} dall'elenco`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Rimuovi</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>

                  {/* Importo da Liquidare */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">
                      Importo da Liquidare (€)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="10000000"
                      value={draft.fiImportoDaLiquidare || ''}
                      onChange={(e) =>
                        setDraft((prev) =>
                          prev
                            ? {
                                ...prev,
                                fiImportoDaLiquidare: parseNumericInput(e.target.value),
                              }
                            : prev
                        )
                      }
                      placeholder="0,00"
                      className={monoInputClass}
                    />
                  </div>
                </div>

                {/* Blocco B: Tipo Finanziamento, Struttura, Prodotto */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Tipo Finanziamento: Campagna o Standard */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">
                      Tipo Finanziamento
                    </label>
                    <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl border border-slate-200">
                      {BO_FI_TIPO_FINANZIAMENTO_OPTIONS.map((opt) => {
                        const active = draft.fiTipoFinanziamento === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiTipoFinanziamento: active ? '' : opt.value,
                                    }
                                  : prev
                              )
                            }
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                              active
                                ? 'bg-[#0B1F42] text-white shadow-xs'
                                : 'text-slate-600 hover:text-[#0B1F42]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Struttura */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">Struttura</label>
                    <select
                      value={draft.fiStruttura}
                      onChange={(e) =>
                        handleStructureChange(e.target.value as BackOfficeFiStruttura)
                      }
                      className={inputClass}
                    >
                      <option value="">Seleziona struttura...</option>
                      {BO_FI_STRUTTURA_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Prodotto (dinamico in base alla Struttura) */}
                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">Prodotto</label>
                    {!draft.fiStruttura ? (
                      <select disabled value="" className={inputClass}>
                        <option value="">Seleziona prima la struttura</option>
                      </select>
                    ) : draft.fiStruttura === 'NOLEGGIO' ? (
                      <input
                        type="text"
                        maxLength={80}
                        value={draft.fiProdotto}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev ? { ...prev, fiProdotto: e.target.value } : prev
                          )
                        }
                        placeholder="Prodotto / Formula Noleggio (opzionale)"
                        className={inputClass}
                      />
                    ) : (
                      <select
                        value={draft.fiProdotto}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev ? { ...prev, fiProdotto: e.target.value } : prev
                          )
                        }
                        className={inputClass}
                      >
                        {structureProducts.length > 1 && (
                          <option value="">Seleziona prodotto...</option>
                        )}
                        {structureProducts.map((prod) => (
                          <option key={prod} value={prod}>
                            {prod}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>

                {/* Blocco C: Tariffa & Tasso (%) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold text-slate-700">
                        Tariffa
                        {hasDedicatedListinoForSelectedFin && (
                          <span className="font-normal text-slate-500">
                            {' '}
                            · Listino {draft.fiFinanziaria} ({finanziariaTariffe.length})
                          </span>
                        )}
                      </label>
                      <div className="flex items-center gap-3">
                        {hasDedicatedListinoForSelectedFin && (
                          <button
                            type="button"
                            onClick={() => setManualTariffaMode((v) => !v)}
                            className="text-xs font-semibold text-slate-500 hover:text-[#0B1F42] cursor-pointer"
                          >
                            {manualTariffaMode ? 'Scegli da listino' : 'Scrivi a mano'}
                          </button>
                        )}
                        {onOpenTariffeImport && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenTariffeImport('tariffe', draft.fiFinanziaria || undefined)
                            }
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#0B1F42] hover:text-[#B00014] cursor-pointer"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5" />
                            <span>
                              {draft.fiFinanziaria
                                ? `Listino ${draft.fiFinanziaria}`
                                : `Listini Finanziarie (${importedTariffe.length})`}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>

                    {!draft.fiFinanziaria.trim() ? (
                      <select disabled value="" className={inputClass}>
                        <option value="">Seleziona prima la finanziaria...</option>
                      </select>
                    ) : hasDedicatedListinoForSelectedFin && !manualTariffaMode ? (
                      <select
                        value={selectedTariffaSelectValue}
                        onChange={(e) => handleSelectImportedTariffa(e.target.value)}
                        className={inputClass}
                      >
                        <option value="">
                          Seleziona tariffa {draft.fiFinanziaria}...
                        </option>
                        {draft.fiTariffa && !catalogTariffaMatch && (
                          <option value={`raw:${draft.fiTariffa}`}>
                            {draft.fiTariffa} (manuale)
                          </option>
                        )}
                        {finanziariaTariffe.map((t) => (
                          <option key={t.id} value={`id:${t.id}`}>
                            {t.tariffa}
                            {t.remunerazionePerc && t.remunerazionePerc > 0
                              ? ` · Provv ${t.remunerazionePerc.toFixed(2)}%`
                              : ''}
                            {t.tasso && t.tasso > 0 ? ` · TAN ${t.tasso.toFixed(2)}%` : ''}
                            {t.meseValidita ? ` · ${t.meseValidita}` : ''}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="space-y-1">
                        <input
                          type="text"
                          maxLength={80}
                          value={draft.fiTariffa}
                          onChange={(e) => {
                            setSelectedTariffaId(null);
                            setDraft((prev) =>
                              prev ? { ...prev, fiTariffa: e.target.value } : prev
                            );
                          }}
                          placeholder="Inserisci codice o descrizione tariffa a mano..."
                          className={inputClass}
                        />
                        {!hasDedicatedListinoForSelectedFin && (
                          <div className="text-[11px] text-slate-500">
                            Nessun listino caricato per{' '}
                            <span className="font-semibold text-slate-700">
                              {draft.fiFinanziaria}
                            </span>
                            : puoi inserire tariffa e % provvigioni sul Monte Interessi a mano qui
                            sotto.
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-bold text-slate-700 block">Tasso (%)</label>
                    <div className="relative">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="100"
                        value={draft.fiTasso || ''}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev
                              ? { ...prev, fiTasso: Math.min(100, parseNumericInput(e.target.value)) }
                              : prev
                          )
                        }
                        placeholder="0,00"
                        className={`${monoInputClass} pr-8`}
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 pointer-events-none">
                        %
                      </span>
                    </div>
                  </div>
                </div>

                {/* Blocco D: Valori Rata (dinamici in base a Struttura & Prodotto; nascosti per Noleggio) */}
                {draft.fiStruttura && draft.fiStruttura !== 'NOLEGGIO' && (
                  <div className="pt-4 border-t border-slate-200 space-y-3">
                    <div className="text-xs font-extrabold text-[#0B1F42]">
                      {draft.fiStruttura === 'LEASING'
                        ? 'Canone e Valore di Riscatto'
                        : 'Valore Rate'}
                    </div>

                    {draft.fiStruttura === 'LINEARE' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Valore Rata Unica (€)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="1000000"
                            value={draft.fiRataUnica || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? { ...prev, fiRataUnica: parseNumericInput(e.target.value) }
                                  : prev
                              )
                            }
                            placeholder="0,00"
                            className={monoInputClass}
                          />
                        </div>
                      </div>
                    )}

                    {draft.fiStruttura === 'DOPPIO_PERIODO' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Valore Rata 1° Periodo (€)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="1000000"
                            value={draft.fiRataPrimoPeriodo || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiRataPrimoPeriodo: parseNumericInput(e.target.value),
                                    }
                                  : prev
                              )
                            }
                            placeholder="0,00"
                            className={monoInputClass}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Valore Maxirata / Uscita Garantita (€)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="10000000"
                            value={draft.fiValoreMaxirata || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiValoreMaxirata: parseNumericInput(e.target.value),
                                    }
                                  : prev
                              )
                            }
                            placeholder="0,00"
                            className={monoInputClass}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Valore Rate 2° Periodo (€)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="1000000"
                            value={draft.fiRataSecondoPeriodo || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiRataSecondoPeriodo: parseNumericInput(e.target.value),
                                    }
                                  : prev
                              )
                            }
                            placeholder="0,00"
                            className={monoInputClass}
                          />
                        </div>
                      </div>
                    )}

                    {draft.fiStruttura === 'FIDELIZZANTE' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Valore Rate 1° Periodo (€)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="1000000"
                            value={draft.fiRataPrimoPeriodo || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiRataPrimoPeriodo: parseNumericInput(e.target.value),
                                    }
                                  : prev
                              )
                            }
                            placeholder="0,00"
                            className={monoInputClass}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Valore VGF (€)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="10000000"
                            value={draft.fiValoreVgf || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? { ...prev, fiValoreVgf: parseNumericInput(e.target.value) }
                                  : prev
                              )
                            }
                            placeholder="0,00"
                            className={monoInputClass}
                          />
                        </div>

                        {isFreeValueFidelizzante && (
                          <div className="space-y-1.5">
                            <label className="text-xs font-bold text-slate-700 block">
                              Valore Rata 2° Periodo (€) — Free-Value
                            </label>
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              max="1000000"
                              value={draft.fiRataSecondoPeriodo || ''}
                              onChange={(e) =>
                                setDraft((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        fiRataSecondoPeriodo: parseNumericInput(e.target.value),
                                      }
                                    : prev
                                )
                              }
                              placeholder="0,00"
                              className={monoInputClass}
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {draft.fiStruttura === 'LEASING' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Valore Canone 1° Periodo (€)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="1000000"
                            value={draft.fiCanonePrimoPeriodo || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiCanonePrimoPeriodo: parseNumericInput(e.target.value),
                                    }
                                  : prev
                              )
                            }
                            placeholder="0,00"
                            className={monoInputClass}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Valore Riscatto (€)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min="0"
                            max="10000000"
                            value={draft.fiValoreRiscatto || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiValoreRiscatto: parseNumericInput(e.target.value),
                                    }
                                  : prev
                              )
                            }
                            placeholder="0,00"
                            className={monoInputClass}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Blocco E: Durata in Mesi (dinamica in base alla Struttura) */}
                {draft.fiStruttura && (
                  <div className="pt-4 border-t border-slate-200 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs font-extrabold text-[#0B1F42]">Durata in Mesi</div>
                      {draft.fiStruttura === 'DOPPIO_PERIODO' &&
                        (draft.fiDurataPrimoPeriodo > 0 || draft.fiDurataSecondoPeriodo > 0) && (
                          <span className="text-xs font-mono tabular-nums font-semibold text-slate-600">
                            Totale: {draft.fiDurataPrimoPeriodo + draft.fiDurataSecondoPeriodo} mesi
                          </span>
                        )}
                    </div>

                    {(draft.fiStruttura === 'LINEARE' || draft.fiStruttura === 'NOLEGGIO') && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            {draft.fiStruttura === 'LINEARE'
                              ? 'Durata Generale (mesi)'
                              : 'Durata Noleggio (mesi)'}
                          </label>
                          <input
                            type="number"
                            step="1"
                            min="0"
                            max="240"
                            value={draft.fiDurataMesi || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiDurataMesi: Math.min(
                                        240,
                                        Math.round(parseNumericInput(e.target.value))
                                      ),
                                    }
                                  : prev
                              )
                            }
                            placeholder="es. 60"
                            className={monoInputClass}
                          />
                        </div>
                      </div>
                    )}

                    {draft.fiStruttura === 'DOPPIO_PERIODO' && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Durata 1° Periodo (mesi)
                          </label>
                          <input
                            type="number"
                            step="1"
                            min="0"
                            max="240"
                            value={draft.fiDurataPrimoPeriodo || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiDurataPrimoPeriodo: Math.min(
                                        240,
                                        Math.round(parseNumericInput(e.target.value))
                                      ),
                                    }
                                  : prev
                              )
                            }
                            placeholder="es. 36"
                            className={monoInputClass}
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Durata 2° Periodo (mesi)
                          </label>
                          <input
                            type="number"
                            step="1"
                            min="0"
                            max="240"
                            value={draft.fiDurataSecondoPeriodo || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiDurataSecondoPeriodo: Math.min(
                                        240,
                                        Math.round(parseNumericInput(e.target.value))
                                      ),
                                    }
                                  : prev
                              )
                            }
                            placeholder="es. 48"
                            className={monoInputClass}
                          />
                        </div>
                      </div>
                    )}

                    {(draft.fiStruttura === 'FIDELIZZANTE' || draft.fiStruttura === 'LEASING') && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-xs font-bold text-slate-700 block">
                            Durata 1° Periodo (mesi)
                          </label>
                          <input
                            type="number"
                            step="1"
                            min="0"
                            max="240"
                            value={draft.fiDurataPrimoPeriodo || ''}
                            onChange={(e) =>
                              setDraft((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      fiDurataPrimoPeriodo: Math.min(
                                        240,
                                        Math.round(parseNumericInput(e.target.value))
                                      ),
                                    }
                                  : prev
                              )
                            }
                            placeholder="es. 36"
                            className={monoInputClass}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 03. Remunerazione Finanziamento */}
                <div className="pt-6 border-t border-slate-200 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-slate-200">
                    <div className="flex items-center gap-2">
                      <Calculator className="w-4 h-4 text-[#0B1F42]" />
                      <h4 className="font-display text-sm font-extrabold text-[#0B1F42]">
                        03. Remunerazione Finanziamento
                      </h4>
                    </div>
                    {onOpenTariffeImport && (
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            onOpenTariffeImport('tariffe', draft.fiFinanziaria || undefined)
                          }
                          className="inline-flex items-center gap-1 text-xs font-bold text-[#0B1F42] hover:text-[#B00014] cursor-pointer"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                          <span>Listini per Finanziaria</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenTariffeImport('multipliers')}
                          className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 hover:text-[#0B1F42] cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>Moltiplicatori Stellantis</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Riga 1: Capitale Finanziato, Monte Interessi, % Provvigione (da listino o manuale) */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-bold text-slate-700">
                          Capitale Finanziato (€)
                        </label>
                        {draft.fiImportoDaLiquidare > 0 &&
                          draft.fiCapitaleFinanziato !== draft.fiImportoDaLiquidare && (
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        fiCapitaleFinanziato: prev.fiImportoDaLiquidare,
                                      }
                                    : prev
                                )
                              }
                              className="text-[11px] font-semibold text-[#B00014] hover:text-red-800 cursor-pointer whitespace-nowrap"
                            >
                              Copia da liquidare
                            </button>
                          )}
                      </div>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="10000000"
                        value={draft.fiCapitaleFinanziato || ''}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  fiCapitaleFinanziato: parseNumericInput(e.target.value),
                                }
                              : prev
                          )
                        }
                        placeholder="0,00"
                        className={monoInputClass}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 block">
                        Monte Interessi (€)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="10000000"
                        value={draft.fiMonteInteressi || ''}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  fiMonteInteressi: parseNumericInput(e.target.value),
                                }
                              : prev
                          )
                        }
                        placeholder="0,00"
                        className={monoInputClass}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-xs font-bold text-slate-700">
                          {remCalc.isStellantis
                            ? '% Provv. su Cap. Finanziato'
                            : '% Provv. su Monte Interessi'}
                        </label>
                        {catalogTariffaMatch &&
                          (catalogTariffaMatch.remunerazionePerc || 0) > 0 &&
                          Math.abs(
                            (catalogTariffaMatch.remunerazionePerc || 0) -
                              draft.fiRemunerazionePercApplicata
                          ) > 0.001 && (
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((prev) =>
                                  prev
                                    ? {
                                        ...prev,
                                        fiRemunerazionePercApplicata:
                                          catalogTariffaMatch.remunerazionePerc || 0,
                                        fiBaseCalcoloApplicata:
                                          catalogTariffaMatch.baseCalcolo || prev.fiBaseCalcoloApplicata,
                                      }
                                    : prev
                                )
                              }
                              className="text-[11px] font-semibold text-[#B00014] hover:text-red-800 cursor-pointer whitespace-nowrap"
                              title={`Applica aliquota del listino${catalogTariffaMatch.meseValidita ? ` (${catalogTariffaMatch.meseValidita})` : ''}`}
                            >
                              Listino {(catalogTariffaMatch.remunerazionePerc || 0).toFixed(2)}%
                            </button>
                          )}
                      </div>
                      <div className="relative">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          max="100"
                          value={draft.fiRemunerazionePercApplicata || ''}
                          onChange={(e) =>
                            setDraft((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    fiRemunerazionePercApplicata: Math.min(
                                      100,
                                      parseNumericInput(e.target.value)
                                    ),
                                  }
                                : prev
                            )
                          }
                          placeholder={remCalc.isStellantis ? 'es. 7,70' : 'Inserisci % manuale (es. 25,00)'}
                          className={`${monoInputClass} pr-8`}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500 pointer-events-none">
                          %
                        </span>
                      </div>
                      {!remCalc.isStellantis && (
                        <div className="text-[11px] text-slate-500">
                          Da listino o inseribile liberamente a mano sul Monte Interessi
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Riga 2: Ristorno Spese, Gettoni Extra, Base di Calcolo */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 block">
                        Ristorno Spese (€)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="1000000"
                        value={draft.fiRistornoSpese || ''}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  fiRistornoSpese: parseNumericInput(e.target.value),
                                }
                              : prev
                          )
                        }
                        placeholder="0,00"
                        className={monoInputClass}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 block">
                        Gettoni Extra (€)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="1000000"
                        value={draft.fiGettoniExtra || ''}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  fiGettoniExtra: parseNumericInput(e.target.value),
                                }
                              : prev
                          )
                        }
                        placeholder="0,00"
                        className={monoInputClass}
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-bold text-slate-700 block">
                        Regola / Base di Calcolo
                      </label>
                      <select
                        value={draft.fiBaseCalcoloApplicata}
                        onChange={(e) =>
                          setDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  fiBaseCalcoloApplicata: e.target
                                    .value as BackOfficeFiRemunerazioneBase,
                                }
                              : prev
                          )
                        }
                        className={inputClass}
                      >
                        <option value="AUTO">
                          Automatico ({remCalc.isStellantis ? 'Stellantis · Cap. Fin.' : 'Altre · Monte Int.'})
                        </option>
                        <option value="CAPITALE_FINANZIATO">
                          Stellantis — Su Capitale Finanziato (× moltiplicatore durata)
                        </option>
                        <option value="MONTE_INTERESSI">
                          Altre Finanziarie — Su Monte Interessi
                        </option>
                      </select>
                    </div>
                  </div>

                  {/* Riepilogo Calcolo Remunerazione */}
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-200 text-xs">
                      <div className="text-slate-700 font-medium">{remCalc.motivoCalcolo}</div>
                      {remCalc.isStellantis &&
                        draft.fiTipoFinanziamento === 'STANDARD' &&
                        remCalc.durataEffettivaMesi > 0 &&
                        !remCalc.multiplierMatched && (
                          <button
                            type="button"
                            onClick={() => onOpenTariffeImport?.('multipliers')}
                            className="text-[#B00014] font-bold hover:underline cursor-pointer whitespace-nowrap"
                          >
                            Durata {remCalc.durataEffettivaMesi} mesi non in tabella (applicato ×1) · Configura
                          </button>
                        )}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                      <div>
                        <div className="text-[11px] font-medium text-slate-500">
                          Provvigione Finanziamento
                        </div>
                        <div className="font-mono tabular-nums text-base font-extrabold text-[#0B1F42] mt-0.5">
                          {formatEuro(remCalc.provvigioneFinanziamento)}
                        </div>
                        <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                          {draft.fiTipoFinanziamento === 'CAMPAGNA'
                            ? 'Campagna · € 0,00'
                            : remCalc.isStellantis
                              ? `${remCalc.percentualeBase.toFixed(2)}% × ${remCalc.moltiplicatoreDurata.toFixed(2)} = ${remCalc.percentualeEffettiva.toFixed(2)}%`
                              : `${remCalc.percentualeBase.toFixed(2)}% su Monte Int.`}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-medium text-slate-500">Ristorno Spese</div>
                        <div className="font-mono tabular-nums text-base font-bold text-slate-900 mt-0.5">
                          {formatEuro(remCalc.ristornoSpese)}
                        </div>
                      </div>

                      <div>
                        <div className="text-[11px] font-medium text-slate-500">Gettoni Extra</div>
                        <div className="font-mono tabular-nums text-base font-bold text-slate-900 mt-0.5">
                          {formatEuro(remCalc.gettoniExtra)}
                        </div>
                      </div>

                      <div className="sm:text-right">
                        <div className="text-[11px] font-bold text-slate-600">
                          Totale Remunerazione Finanziamento
                        </div>
                        <div
                          className={`font-mono tabular-nums text-xl font-extrabold mt-0.5 ${
                            remCalc.totaleRemunerazione > 0
                              ? 'text-emerald-700'
                              : 'text-[#0B1F42]'
                          }`}
                        >
                          {formatEuro(remCalc.totaleRemunerazione)}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 04. Remunerazione Servizi su Finanziamento */}
                {(() => {
                  const providerKind = resolveFiAssicurazioneKind(draft.fiAssicurazione);
                  const cpiOnLiquidato = isAvveraOrAgosFinanziaria(draft.fiFinanziaria);

                  return (
                    <div className="pt-6 border-t border-slate-200 space-y-5">
                      <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-slate-200">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-[#0B1F42]" />
                          <h4 className="font-display text-sm font-extrabold text-[#0B1F42]">
                            04. Remunerazione Servizi su Finanziamento
                          </h4>
                        </div>
                        <div className="text-xs font-semibold text-slate-600">
                          {serviziSummary.activeCount > 0 ? (
                            <span>
                              {serviziSummary.activeCount}{' '}
                              {serviziSummary.activeCount === 1
                                ? 'servizio attivo'
                                : 'servizi attivi'}
                            </span>
                          ) : (
                            <span className="text-slate-400">Nessun servizio attivo</span>
                          )}
                        </div>
                      </div>

                      {/* Scelta Assicurazione + Aggiungi altre a mano */}
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-xs font-bold text-slate-700">Assicurazione</label>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                setShowAddAssicurazione((v) => !v);
                                setShowManageAssicurazioni(false);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-bold text-[#B00014] hover:text-red-800 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Aggiungi assicurazione</span>
                            </button>
                            {(catalog.fiAssicurazioni || []).length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setShowManageAssicurazioni((v) => !v);
                                  setShowAddAssicurazione(false);
                                }}
                                className="text-xs font-semibold text-slate-500 hover:text-[#0B1F42] cursor-pointer"
                              >
                                {showManageAssicurazioni ? 'Chiudi elenco' : 'Gestisci elenco'}
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
                          <div className="sm:col-span-2">
                            <select
                              value={draft.fiAssicurazione}
                              onChange={(e) => handleAssicurazioneChange(e.target.value)}
                              className={inputClass}
                            >
                              <option value="">— Seleziona assicurazione —</option>
                              {assicurazioniOptions.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="text-[11px] text-slate-500 leading-snug">
                            {providerKind === 'STELLANTIS' && draft.fiAssicurazione ? (
                              <span>
                                Polizza F&amp;I Stellantis: importo lordo convertito in netto{' '}
                                <strong className="font-mono text-slate-700">(÷ 1,135)</strong>.
                              </span>
                            ) : draft.fiAssicurazione ? (
                              <span>
                                CPI:{' '}
                                <strong className="text-slate-700">
                                  {cpiOnLiquidato
                                    ? `su liquidato (${draft.fiFinanziaria})`
                                    : 'su importo CPI'}
                                </strong>
                                .
                              </span>
                            ) : (
                              <span>Scegli INSIDEA, STELLANTIS F.S., CAPTIVE o aggiungine altre.</span>
                            )}
                          </div>
                        </div>

                        {showAddAssicurazione && (
                          <div className="flex items-center gap-2 pt-1">
                            <input
                              type="text"
                              maxLength={80}
                              value={newAssicurazioneName}
                              onChange={(e) => setNewAssicurazioneName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void handleAddAssicurazione();
                                }
                              }}
                              placeholder="Nome nuova compagnia assicurativa..."
                              className={inputClass}
                            />
                            <button
                              type="button"
                              disabled={savingAssicurazione || !newAssicurazioneName.trim()}
                              onClick={() => void handleAddAssicurazione()}
                              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>{savingAssicurazione ? 'Salvo...' : 'Aggiungi'}</span>
                            </button>
                          </div>
                        )}

                        {showManageAssicurazioni && (catalog.fiAssicurazioni || []).length > 0 && (
                          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                            <div className="text-[11px] font-bold text-slate-600">
                              Assicurazioni aggiunte manualmente ({catalog.fiAssicurazioni.length})
                            </div>
                            <div className="flex flex-wrap gap-2">
                              {catalog.fiAssicurazioni.map((name) => (
                                <span
                                  key={name}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700"
                                >
                                  <span>{name}</span>
                                  <button
                                    type="button"
                                    disabled={savingAssicurazione}
                                    onClick={() => void handleRemoveAssicurazioneFromList(name)}
                                    title={`Rimuovi ${name}`}
                                    className="text-slate-400 hover:text-[#B00014] cursor-pointer"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Tabella Servizi della Compagnia Selezionata + Servizi Extra */}
                      {(draft.fiAssicurazione || draft.fiServiziDettaglio.length > 0) && (
                        <div className="space-y-3">
                          <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                            <div className="hidden md:grid md:grid-cols-12 gap-2 px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                              <div className="col-span-4">Servizio / Tipo</div>
                              <div className="col-span-3">Importo (€)</div>
                              <div className="col-span-1">Mesi</div>
                              <div className="col-span-2">% Provv.</div>
                              <div className="col-span-2 text-right">Provvigione (€)</div>
                            </div>

                            <div className="divide-y divide-slate-100">
                              {serviziSummary.items.map((row) => {
                                const { item } = row;
                                const isCustom = Boolean(item.isCustom || item.code === 'CUSTOM');
                                const isInsideaFi =
                                  providerKind === 'INSIDEA' && item.code === 'FURTO_INCENDIO';
                                const isStellantisFi =
                                  providerKind === 'STELLANTIS' && item.code === 'FURTO_INCENDIO';
                                const isDriveAssist =
                                  providerKind === 'INSIDEA' && item.code === 'DRIVE_ASSIST';
                                const isVn = item.code === 'VN';
                                const isMarchiatura =
                                  providerKind === 'STELLANTIS' && item.code === 'MARCHIATURA';
                                const isCpi = item.code === 'CPI';

                                const compactInput =
                                  'w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0B1F42]';
                                const compactMono = `${compactInput} font-mono tabular-nums`;

                                return (
                                  <div
                                    key={item.id}
                                    className={`px-3.5 py-2.5 grid grid-cols-1 md:grid-cols-12 gap-2.5 md:items-center transition-colors ${
                                      item.attivo ? 'bg-white' : 'bg-slate-50/40'
                                    }`}
                                  >
                                    {/* Col 1: Checkbox + Nome + eventuale Tipo */}
                                    <div className="md:col-span-4 space-y-1.5">
                                      <div className="flex items-center gap-2">
                                        <input
                                          type="checkbox"
                                          checked={item.attivo}
                                          onChange={(e) =>
                                            handleUpdateServizioItem(item.id, {
                                              attivo: e.target.checked,
                                            })
                                          }
                                          className="w-4 h-4 rounded border-slate-300 text-[#0B1F42] focus:ring-[#0B1F42] cursor-pointer shrink-0"
                                        />
                                        {isCustom ? (
                                          <div className="flex items-center gap-1.5 flex-1 min-w-0">
                                            <input
                                              type="text"
                                              maxLength={80}
                                              value={item.nome}
                                              onChange={(e) =>
                                                handleUpdateServizioItem(
                                                  item.id,
                                                  { nome: e.target.value },
                                                  true
                                                )
                                              }
                                              placeholder="Nome servizio extra..."
                                              className={compactInput}
                                            />
                                            <button
                                              type="button"
                                              onClick={() => handleRemoveCustomServizio(item.id)}
                                              title="Rimuovi servizio"
                                              className="p-1.5 text-slate-400 hover:text-[#B00014] cursor-pointer shrink-0"
                                            >
                                              <Trash2 className="w-3.5 h-3.5" />
                                            </button>
                                          </div>
                                        ) : (
                                          <span
                                            className={`text-xs font-bold ${
                                              item.attivo ? 'text-[#0B1F42]' : 'text-slate-600'
                                            }`}
                                          >
                                            {item.nome}
                                          </span>
                                        )}
                                      </div>

                                      {/* Sub-dropdown TIPO per Insidea F&I, Stellantis F&I, Drive Assist */}
                                      {isInsideaFi && (
                                        <div className="pl-6">
                                          <select
                                            value={item.tipo || ''}
                                            onChange={(e) =>
                                              handleUpdateServizioItem(
                                                item.id,
                                                { tipo: e.target.value },
                                                Boolean(e.target.value)
                                              )
                                            }
                                            className={compactInput}
                                          >
                                            <option value="">Tipo: seleziona...</option>
                                            {BO_FI_INSIDEA_FI_TIPI.map((t) => (
                                              <option key={t} value={t}>
                                                {t}
                                              </option>
                                            ))}
                                          </select>
                                        </div>
                                      )}

                                      {isStellantisFi && (
                                        <div className="pl-6">
                                          <select
                                            value={item.tipo || ''}
                                            onChange={(e) =>
                                              handleUpdateServizioItem(
                                                item.id,
                                                { tipo: e.target.value },
                                                Boolean(e.target.value)
                                              )
                                            }
                                            className={compactInput}
                                          >
                                            <option value="">Tipo: seleziona...</option>
                                            {BO_FI_STELLANTIS_FI_TIPI.map((t) => (
                                              <option key={t} value={t}>
                                                {t}
                                              </option>
                                            ))}
                                          </select>
                                        </div>
                                      )}

                                      {isDriveAssist && (
                                        <div className="pl-6">
                                          <select
                                            value={item.tipo || ''}
                                            onChange={(e) =>
                                              handleUpdateServizioItem(
                                                item.id,
                                                { tipo: e.target.value },
                                                Boolean(e.target.value)
                                              )
                                            }
                                            className={compactInput}
                                          >
                                            <option value="">Tipo assistenza...</option>
                                            {BO_FI_DRIVE_ASSIST_TIPI.map((t) => (
                                              <option key={t} value={t}>
                                                {t}
                                              </option>
                                            ))}
                                          </select>
                                        </div>
                                      )}
                                    </div>

                                    {/* Col 2: Importo (€) */}
                                    <div className="md:col-span-3 space-y-1">
                                      <label className="md:hidden text-[11px] font-bold text-slate-500 block">
                                        {isStellantisFi ? 'Importo Lordo (€)' : 'Importo (€)'}
                                      </label>
                                      {isVn ? (
                                        <div className="text-[11px] text-slate-400 italic py-1">
                                          Solo durata
                                        </div>
                                      ) : (
                                        <>
                                          <input
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            max="1000000"
                                            value={item.importo || ''}
                                            onChange={(e) => {
                                              const val = parseNumericInput(e.target.value);
                                              handleUpdateServizioItem(
                                                item.id,
                                                { importo: val },
                                                val > 0
                                              );
                                            }}
                                            placeholder={
                                              isStellantisFi ? 'Premio lordo €' : '0,00'
                                            }
                                            className={compactMono}
                                          />
                                          {isStellantisFi && (
                                            <div className="text-[11px] font-mono tabular-nums text-slate-500">
                                              {item.importo > 0 && row.premioNetto !== null
                                                ? `Netto: ${formatEuro(row.premioNetto)} (÷ 1,135)`
                                                : 'Calcolo su netto (÷ 1,135)'}
                                            </div>
                                          )}
                                          {isCpi && (
                                            <div
                                              className={`text-[11px] ${
                                                row.usesLiquidatoForCpi
                                                  ? 'text-[#0B1F42] font-semibold'
                                                  : 'text-slate-500'
                                              }`}
                                            >
                                              {row.usesLiquidatoForCpi
                                                ? `Su liquidato ${formatEuro(draft.fiImportoDaLiquidare)} (${draft.fiFinanziaria})`
                                                : 'Calcolo su importo CPI'}
                                            </div>
                                          )}
                                        </>
                                      )}
                                    </div>

                                    {/* Col 3: Durata (mesi) */}
                                    <div className="md:col-span-1">
                                      <label className="md:hidden text-[11px] font-bold text-slate-500 block mb-1">
                                        Durata (mesi)
                                      </label>
                                      {isMarchiatura ? (
                                        <div className="text-[11px] text-slate-400 py-1">—</div>
                                      ) : (
                                        <input
                                          type="number"
                                          step="1"
                                          min="0"
                                          max="240"
                                          value={item.durataMesi || ''}
                                          onChange={(e) => {
                                            const val = Math.min(
                                              240,
                                              Math.round(parseNumericInput(e.target.value))
                                            );
                                            handleUpdateServizioItem(
                                              item.id,
                                              { durataMesi: val },
                                              val > 0
                                            );
                                          }}
                                          placeholder="mesi"
                                          className={compactMono}
                                        />
                                      )}
                                    </div>

                                    {/* Col 4: % Provv. (o Fissa € 100 per Marchiatura) */}
                                    <div className="md:col-span-2">
                                      <label className="md:hidden text-[11px] font-bold text-slate-500 block mb-1">
                                        % Provv.
                                      </label>
                                      {isVn ? (
                                        <div className="text-[11px] text-slate-400 py-1">—</div>
                                      ) : isMarchiatura ? (
                                        <div className="text-xs font-mono tabular-nums font-bold text-[#0B1F42] py-1">
                                          Fissa € 100,00
                                        </div>
                                      ) : (
                                        <div className="relative">
                                          <input
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            max="100"
                                            value={item.provvPerc || ''}
                                            onChange={(e) => {
                                              const val = Math.min(
                                                100,
                                                parseNumericInput(e.target.value)
                                              );
                                              handleUpdateServizioItem(
                                                item.id,
                                                { provvPerc: val },
                                                isCpi && row.usesLiquidatoForCpi && val > 0
                                              );
                                            }}
                                            placeholder="0,00"
                                            className={`${compactMono} pr-6`}
                                          />
                                          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400 pointer-events-none">
                                            %
                                          </span>
                                        </div>
                                      )}
                                    </div>

                                    {/* Col 5: Provvigione Calcolata (€) */}
                                    <div className="md:col-span-2 md:text-right">
                                      <label className="md:hidden text-[11px] font-bold text-slate-500 block">
                                        Provvigione (€)
                                      </label>
                                      <div
                                        className={`font-mono tabular-nums text-xs font-extrabold ${
                                          item.attivo && row.provvigione > 0
                                            ? 'text-emerald-700'
                                            : 'text-slate-400'
                                        }`}
                                      >
                                        {isVn ? '—' : formatEuro(row.provvigione)}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </div>

                          {/* Aggiungi altro servizio a mano */}
                          <div className="flex items-center justify-between gap-2">
                            <button
                              type="button"
                              disabled={draft.fiServiziDettaglio.length >= MAX_FI_SERVIZI_PER_SALE}
                              onClick={handleAddCustomServizio}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer disabled:opacity-40"
                            >
                              <Plus className="w-3.5 h-3.5 text-[#B00014]" />
                              <span>Aggiungi altro servizio (manuale)</span>
                            </button>
                            <span className="text-[11px] text-slate-500">
                              Spunta i servizi presenti nella pratica per includerli nel calcolo.
                            </span>
                          </div>
                        </div>
                      )}

                      {!draft.fiAssicurazione && draft.fiServiziDettaglio.length === 0 && (
                        <div className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3 text-xs text-slate-600">
                          <span>
                            Seleziona un&apos;assicurazione dal menu sopra oppure aggiungi un
                            servizio manualmente.
                          </span>
                          <button
                            type="button"
                            onClick={handleAddCustomServizio}
                            className="inline-flex items-center gap-1 font-bold text-[#B00014] hover:text-red-800 whitespace-nowrap cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Aggiungi servizio</span>
                          </button>
                        </div>
                      )}

                      {/* Riepilogo Remunerazione Servizi */}
                      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                          <div>
                            <div className="text-[11px] font-medium text-slate-500">
                              Totale Importo Servizi
                            </div>
                            <div className="font-mono tabular-nums text-base font-bold text-slate-900 mt-0.5">
                              {formatEuro(serviziSummary.totaleImportoServizi)}
                            </div>
                          </div>

                          <div className="sm:text-right">
                            <div className="text-[11px] font-bold text-slate-600">
                              Totale Remunerazione Servizi
                            </div>
                            <div
                              className={`font-mono tabular-nums text-xl font-extrabold mt-0.5 ${
                                serviziSummary.totaleRemunerazioneServizi > 0
                                  ? 'text-emerald-700'
                                  : 'text-[#0B1F42]'
                              }`}
                            >
                              {formatEuro(serviziSummary.totaleRemunerazioneServizi)}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* 05. Riepilogo Finale & Margine Netto Pratica Finanziata */}
                      {(() => {
                        const margineNettoCalc = computeFiMargineNettoPratica({
                          fiTotaleRemunerazione: remCalc.totaleRemunerazione,
                          fiTotaleRemunerazioneServizi: serviziSummary.totaleRemunerazioneServizi,
                          fiScontoPush: draft.fiScontoPush,
                        });

                        return (
                          <div className="pt-6 border-t border-slate-200 space-y-5">
                            <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-slate-200">
                              <div className="flex items-center gap-2">
                                <Calculator className="w-4 h-4 text-[#0B1F42]" />
                                <h4 className="font-display text-sm font-extrabold text-[#0B1F42]">
                                  05. Riepilogo &amp; Margine Netto Pratica Finanziata
                                </h4>
                              </div>
                            </div>

                            {/* Campo Editabile SCONTO PUSH */}
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                              <div className="space-y-1.5">
                                <label className="text-xs font-extrabold uppercase tracking-wide text-[#0B1F42] block">
                                  Sconto Push (€)
                                </label>
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  max="10000000"
                                  value={draft.fiScontoPush || ''}
                                  onChange={(e) =>
                                    setDraft((prev) =>
                                      prev
                                        ? {
                                            ...prev,
                                            fiScontoPush: parseNumericInput(e.target.value),
                                          }
                                        : prev
                                    )
                                  }
                                  placeholder="0,00"
                                  className={monoInputClass}
                                />
                              </div>
                              <div className="sm:col-span-2 text-xs text-slate-500 pb-2">
                                Sconto praticato dalla concessionaria al cliente in base al tipo di
                                finanziamento (viene detratto dal margine netto della pratica).
                              </div>
                            </div>

                            {/* Prospetto Riepilogo Margine Netto */}
                            <div className="rounded-xl border border-slate-300 bg-slate-50 p-4 sm:p-5 space-y-4">
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div>
                                  <div className="text-[11px] font-medium text-slate-500">
                                    + Margine Remunerazione Finanziamenti
                                  </div>
                                  <div className="font-mono tabular-nums text-base font-bold text-[#0B1F42] mt-0.5">
                                    {formatEuro(margineNettoCalc.remunerazioneFinanziamento)}
                                  </div>
                                </div>

                                <div>
                                  <div className="text-[11px] font-medium text-slate-500">
                                    + Margine Remunerazione Servizi
                                  </div>
                                  <div className="font-mono tabular-nums text-base font-bold text-[#0B1F42] mt-0.5">
                                    {formatEuro(margineNettoCalc.remunerazioneServizi)}
                                  </div>
                                </div>

                                <div>
                                  <div className="text-[11px] font-medium text-slate-500">
                                    − Sconto Push
                                  </div>
                                  <div
                                    className={`font-mono tabular-nums text-base font-bold mt-0.5 ${
                                      margineNettoCalc.scontoPush > 0
                                        ? 'text-[#B00014]'
                                        : 'text-slate-500'
                                    }`}
                                  >
                                    {margineNettoCalc.scontoPush > 0
                                      ? `-${formatEuro(margineNettoCalc.scontoPush)}`
                                      : formatEuro(0)}
                                  </div>
                                </div>
                              </div>

                              <div className="pt-3.5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div>
                                  <div className="text-xs font-extrabold uppercase tracking-wide text-[#0B1F42]">
                                    Margine Netto Pratica Finanziata
                                  </div>
                                  <div className="text-[11px] text-slate-500">
                                    Remunerazione Finanziamenti + Remunerazione Servizi − Sconto
                                    Push
                                  </div>
                                </div>
                                <div
                                  className={`font-mono tabular-nums text-2xl font-extrabold ${
                                    margineNettoCalc.margineNetto < 0
                                      ? 'text-[#B00014]'
                                      : margineNettoCalc.margineNetto > 0
                                        ? 'text-emerald-700'
                                        : 'text-[#0B1F42]'
                                  }`}
                                >
                                  {formatEuro(margineNettoCalc.margineNetto)}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  );
                })()}

                {effectiveSale?.fiUpdatedByName && (
                  <div className="pt-2 text-xs text-slate-500">
                    Ultimo salvataggio F&amp;I effettuato da{' '}
                    <span className="font-semibold text-slate-700">
                      {effectiveSale.fiUpdatedByName}
                    </span>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 06. Dati Liquidazione & Convalida (solo in modalità Liquidazione Manuale) */}
          {isManualMode && isFiManager && (() => {
            const expectedVenduto =
              draft.fiImportoDaLiquidare || draft.fiCapitaleFinanziato || 0;
            const liqVal = Number(liqDraft.fiImportoLiquidato) || 0;
            const diff = Math.round((liqVal - expectedVenduto) * 100) / 100;
            const isExact = liqVal > 0 && expectedVenduto > 0 && Math.abs(diff) < 0.01;
            const hasDiff = liqVal > 0 && expectedVenduto > 0 && Math.abs(diff) >= 0.01;
            const protocolPreview = effectiveSale?.fiProtocolloLiquidazione?.trim()
              ? effectiveSale.fiProtocolloLiquidazione.trim()
              : getFiLiquidazioneProtocolPreview(
                  draft.fiFinanziaria,
                  liqDraft.fiDataLiquidazione
                );

            return (
              <section className="pt-6 border-t-2 border-slate-200 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-slate-200">
                  <div className="flex items-center gap-2">
                    <FileCheck2 className="w-4 h-4 text-[#B00014]" />
                    <h3 className="font-display text-sm font-extrabold text-[#0B1F42]">
                      06. Dati Liquidazione &amp; Rilascio Protocollo
                    </h3>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-500">
                      {effectiveSale?.fiProtocolloLiquidazione
                        ? 'Protocollo rilasciato:'
                        : 'Protocollo previsto alla convalida:'}
                    </span>
                    <span className="font-mono font-extrabold px-2.5 py-1 rounded-lg bg-[#0B1F42]/5 border border-[#0B1F42]/20 text-[#0B1F42]">
                      {protocolPreview}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold uppercase tracking-wide text-[#0B1F42] block">
                      Numero Contratto Finanziamento *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={60}
                      value={liqDraft.fiNumeroContrattoFinanziamento}
                      onChange={(e) =>
                        setLiqDraft((prev) => ({
                          ...prev,
                          fiNumeroContrattoFinanziamento: e.target.value,
                        }))
                      }
                      placeholder="Es. 2027-9845123"
                      className={monoInputClass}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold uppercase tracking-wide text-[#0B1F42] block">
                      Data di Liquidazione *
                    </label>
                    <input
                      type="date"
                      required
                      value={liqDraft.fiDataLiquidazione}
                      onChange={(e) =>
                        setLiqDraft((prev) => ({
                          ...prev,
                          fiDataLiquidazione: e.target.value,
                        }))
                      }
                      className={monoInputClass}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-extrabold uppercase tracking-wide text-[#0B1F42] block">
                        Importo Liquidato (€) *
                      </label>
                      {expectedVenduto > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setLiqDraft((prev) => ({
                              ...prev,
                              fiImportoLiquidato: expectedVenduto,
                            }))
                          }
                          className="text-[11px] font-bold text-[#0B1F42] underline hover:text-[#B00014] cursor-pointer"
                        >
                          Copia da Finanziamento
                        </button>
                      )}
                    </div>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      max="10000000"
                      required
                      value={liqDraft.fiImportoLiquidato || ''}
                      onChange={(e) =>
                        setLiqDraft((prev) => ({
                          ...prev,
                          fiImportoLiquidato: parseNumericInput(e.target.value),
                        }))
                      }
                      placeholder="0,00"
                      className={monoInputClass}
                    />
                  </div>
                </div>

                {/* Live Check Importo Liquidato vs Venduto */}
                <div
                  className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    isExact
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                      : hasDiff
                        ? 'bg-amber-50 border-amber-300 text-amber-950'
                        : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {isExact ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : hasDiff ? (
                      <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                    ) : (
                      <ShieldCheck className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-0.5">
                      <div className="text-xs font-extrabold uppercase tracking-wide">
                        {isExact
                          ? 'Check Importo OK — Coincidente con Importo da Liquidare'
                          : hasDiff
                            ? 'Attenzione: Differenza tra Importo Liquidato e Importo da Liquidare'
                            : 'Controllo Incrociato Importo Finanziamento / Liquidato'}
                      </div>
                      <p className="text-xs opacity-90">
                        {isExact
                          ? `L'importo liquidato (${formatEuro(liqVal)}) coincide esattamente con l'importo previsto.`
                          : hasDiff
                            ? `Scostamento di ${diff > 0 ? '+' : ''}${formatEuro(diff)} rispetto all'importo da liquidare (${formatEuro(expectedVenduto)}).`
                            : 'Compila l’importo da liquidare nella sezione 02 e l’importo liquidato per eseguire il check automatico.'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-5 shrink-0 font-mono tabular-nums text-xs">
                    <div className="text-right">
                      <div className="text-[10px] uppercase opacity-75">Previsto</div>
                      <div className="font-bold text-sm">{formatEuro(expectedVenduto)}</div>
                    </div>
                    <div className="text-right">
                      <div className="text-[10px] uppercase opacity-75">Liquidato</div>
                      <div className="font-bold text-sm">{formatEuro(liqVal)}</div>
                    </div>
                  </div>
                </div>

                {/* Live Calcolo Scadenza Finanziamento & Valori Finali */}
                {(() => {
                  const scad = computeFiScadenzaFinanziamento({
                    fiDataLiquidazione: liqDraft.fiDataLiquidazione,
                    fiStruttura: draft.fiStruttura,
                    modalitaPagamento: manualAnagrafica.modalitaPagamento,
                    fiDurataMesi: draft.fiDurataMesi,
                    fiDurataPrimoPeriodo: draft.fiDurataPrimoPeriodo,
                    fiDurataSecondoPeriodo: draft.fiDurataSecondoPeriodo,
                    fiValoreVgf: draft.fiValoreVgf,
                    fiValoreMaxirata: draft.fiValoreMaxirata,
                    fiValoreRiscatto: draft.fiValoreRiscatto,
                  });
                  return (
                    <div className="rounded-xl border border-[#0B1F42]/20 bg-[#0B1F42]/[0.03] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CalendarClock className="w-4 h-4 text-[#0B1F42]" />
                          <span className="text-xs font-extrabold uppercase tracking-wide text-[#0B1F42]">
                            Calcolo Automatico Scadenza Finanziamento —{' '}
                            {scad.struttura
                              ? BO_FI_STRUTTURA_LABELS[scad.struttura]
                              : 'Lineare'}
                          </span>
                        </div>
                        <span className="text-[11px] text-slate-500">
                          Data Liquidazione + 30gg ({scad.struttura === 'LEASING' ? '1° canone' : '1ª rata'}) + durata
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono tabular-nums">
                        <div className="rounded-lg bg-white border border-slate-200 px-3.5 py-2.5">
                          <div className="font-sans text-[10px] font-bold uppercase tracking-wide text-slate-500">
                            {scad.primaRataLabel}
                          </div>
                          <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                            {scad.dataPrimaRata ? formatDateIT(scad.dataPrimaRata) : '—'}
                          </div>
                        </div>

                        <div className="rounded-lg bg-white border border-[#0B1F42]/25 px-3.5 py-2.5">
                          <div className="font-sans text-[10px] font-bold uppercase tracking-wide text-[#0B1F42]">
                            {scad.scadenzaLabel}
                          </div>
                          <div className="text-sm font-extrabold text-[#B00014] mt-0.5">
                            {scad.dataScadenza
                              ? formatDateIT(scad.dataScadenza)
                              : 'Imposta durata in sez. 02'}
                          </div>
                          {scad.durataPrimoPeriodoMesi > 0 && (
                            <div className="font-sans text-[10px] text-slate-500 mt-0.5">
                              +{scad.durataPrimoPeriodoMesi} mesi
                            </div>
                          )}
                        </div>

                        {scad.struttura === 'DOPPIO_PERIODO' && (
                          <div className="rounded-lg bg-indigo-50/80 border border-indigo-200 px-3.5 py-2.5">
                            <div className="font-sans text-[10px] font-bold uppercase tracking-wide text-indigo-800">
                              Scadenza 2° Periodo
                            </div>
                            <div className="text-sm font-extrabold text-indigo-950 mt-0.5">
                              {scad.dataScadenzaSecondoPeriodo
                                ? formatDateIT(scad.dataScadenzaSecondoPeriodo)
                                : 'Imposta 2° per. in sez. 02'}
                            </div>
                            {scad.durataSecondoPeriodoMesi > 0 && (
                              <div className="font-sans text-[10px] text-indigo-700 mt-0.5">
                                +{scad.durataSecondoPeriodoMesi} mesi dal 1° periodo
                              </div>
                            )}
                          </div>
                        )}

                        {scad.highlights.map((hl) => (
                          <div
                            key={hl.shortLabel}
                            className="rounded-lg bg-amber-50 border-2 border-amber-300 px-3.5 py-2.5"
                          >
                            <div className="font-sans text-[10px] font-extrabold uppercase tracking-wide text-amber-900">
                              Evidenza · {hl.label}
                            </div>
                            <div className="text-base font-extrabold text-amber-950 mt-0.5">
                              {hl.amount > 0 ? formatEuro(hl.amount) : '€ 0,00 (da indicare)'}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })()}

                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-700 block">
                    Note Liquidazione (facoltative)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={1500}
                    value={liqDraft.fiLiquidazioneNote}
                    onChange={(e) =>
                      setLiqDraft((prev) => ({
                        ...prev,
                        fiLiquidazioneNote: e.target.value,
                      }))
                    }
                    placeholder="Note su pratica pregressa / liquidazione 2027..."
                    className={inputClass}
                  />
                </div>
              </section>
            );
          })()}
          </fieldset>
          </div>
        </div>

        {/* Sticky Full-Screen Footer */}
        <footer className="px-4 sm:px-8 py-3.5 bg-white border-t border-slate-200 shrink-0">
          <div className="max-w-7xl mx-auto w-full flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Torna indietro</span>
            </button>
            {isFiManager && !isMonthLocked && (
              <button
                type="submit"
                disabled={saving}
                className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-white text-xs font-extrabold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 ${
                  isManualMode
                    ? 'bg-emerald-700 hover:bg-emerald-800 shadow-sm'
                    : 'bg-[#0B1F42] hover:bg-[#132E5E]'
                }`}
              >
                {isManualMode ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <Save className="w-4 h-4" />
                )}
                <span>
                  {saving
                    ? isManualMode
                      ? 'Convalida in corso...'
                      : 'Salvataggio...'
                    : isManualMode
                      ? effectiveSale
                        ? 'Salva Modifiche Liquidazione Manuale'
                        : 'Convalida Registrazione Liquidazione'
                      : 'Salva Dati F&I e Torna alla Lista'}
                </span>
              </button>
            )}
          </div>
        </footer>
      </form>
    </div>
  );
};
