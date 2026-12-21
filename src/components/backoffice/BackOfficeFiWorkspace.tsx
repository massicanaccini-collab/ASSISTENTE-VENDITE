import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  FileCheck2,
  FileSpreadsheet,
  Landmark,
  Lock,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildFiLiquidazioneArchivioPdfInputFromSale,
  printBackOfficeFiLiquidazioneArchivioPdf,
  printBackOfficeFiRegistry,
  printBackOfficeSingleContract,
} from '../../services/backOfficePrintService';
import {
  BO_FI_STRUTTURA_LABELS,
  BO_SALE_CHANNEL_LABELS,
  BO_SALE_COMPANY_META,
  BO_SALE_PAYMENT_LABELS,
  BO_SALE_PRACTICE_STATUS_LABELS,
  computeFiMargineNettoPratica,
  computeFiScadenzaFinanziamento,
  createEmptySalesCatalog,
  deleteBackOfficeSale,
  getAllowedBackOfficeSaleCompanies,
  isAutoImmatricolazione,
  isBackOfficeOwnerAdmin,
  isContractReversed,
  isFiFinancingRegistered,
  isFiManagerUser,
  isFiPaymentMethod,
  isManualFiLiquidazione,
  isManualImmatricolazione,
  isStornoContract,
  subscribeBackOfficeSales,
  subscribeBackOfficeSalesCatalog,
  updateBackOfficeSale,
} from '../../services/backOfficeSalesService';
import {
  saleHasInsideaPolicies,
  subscribeBackOfficeInsideaPractices,
} from '../../services/backOfficeInsideaService';
import {
  formatBackOfficeMonthLabel,
  subscribeBackOfficeMonthClosures,
} from '../../services/backOfficeMonthClosureService';
import { subscribeActiveStaffDirectory } from '../../services/vgfService';
import type {
  BackOfficeInsideaPracticeDoc,
  BackOfficeMonthClosureDoc,
  BackOfficeSaleCompany,
  BackOfficeSaleDoc,
  BackOfficeSaleDraft,
  BackOfficeSalesCatalogDoc,
  StaffDirectoryEntryDoc,
  UserProfileDoc,
} from '../../types';
import { DealershipCompanyLogo } from '../BrandLogos';
import { BackOfficeFiLiquidazioneModal } from './BackOfficeFiLiquidazioneModal';
import {
  BackOfficeFiPracticeModal,
  type ManualLiquidazioneModalConfig,
} from './BackOfficeFiPracticeModal';
import { BackOfficeFiTariffeImportModal } from './BackOfficeFiTariffeImportModal';
import {
  BackOfficeInsideaModal,
  type BackOfficeInsideaModalContext,
} from './BackOfficeInsideaModal';
import { BackOfficeInsideaTabView } from './BackOfficeInsideaTabView';
import {
  BackOfficeMonthClosedBanner,
  BackOfficeMonthClosureButton,
} from './BackOfficeMonthClosureControl';
import { BackOfficeSaleFormModal } from './BackOfficeSaleFormModal';

export type BackOfficeFiSectionMode = 'venduto' | 'fatturato' | 'insidea' | 'report' | 'obiettivi';

interface BackOfficeFiWorkspaceProps {
  userProfile: UserProfileDoc;
  mode: BackOfficeFiSectionMode;
  onChangeMode: (next: BackOfficeFiSectionMode) => void;
}

function formatEuro(value: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

function formatDateIT(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '—';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

function saleDocToDraft(sale: BackOfficeSaleDoc): BackOfficeSaleDraft {
  return {
    company: sale.company,
    numeroContratto: sale.numeroContratto,
    dataContratto: sale.dataContratto,
    canaleVendita: sale.canaleVendita,
    tipoUsato: sale.company === 'PALMUCCI SPA' ? sale.tipoUsato || '' : '',
    usatoInCaricoA:
      sale.company === 'PALMUCCI SPA' && sale.canaleVendita === 'USATO'
        ? sale.usatoInCaricoA || 'DOTT.M.PALMUCCI SPA'
        : '',
    tipoVendita:
      sale.company === 'NUOVA 4M SRL' ? sale.tipoVendita || 'VENDITA_DIRETTA' : '',
    statoPratica: sale.statoPratica,
    tipoCliente: sale.tipoCliente || 'PRIVATO',
    codiceCliente: sale.codiceCliente || '',
    clienteNome: sale.clienteNome,
    clienteCodiceFiscale: sale.clienteCodiceFiscale || '',
    clientePartitaIva: sale.clientePartitaIva || '',
    comuneResidenza: sale.comuneResidenza || '',
    provinciaResidenza: sale.provinciaResidenza || '',
    clienteTelefono: sale.clienteTelefono || '',
    clienteEmail: sale.clienteEmail || '',
    venditoreNome: sale.venditoreNome,
    hasMediazione: Boolean(sale.hasMediazione),
    salonistaNome: sale.salonistaNome || '',
    sede: sale.sede,
    marca: sale.marca,
    codiceMvs: sale.codiceMvs || '',
    modello: sale.modello,
    codiceModello: sale.codiceModello || '',
    allestimento: sale.allestimento || '',
    codiceAllestimento: sale.codiceAllestimento || '',
    disponibilitaVeicolo:
      sale.canaleVendita === 'NUOVO' ? sale.disponibilitaVeicolo || 'STOCK' : '',
    telaio: sale.telaio,
    targa: sale.targa,
    dataImmatricolazione: sale.dataImmatricolazione,
    numeroCcf: sale.numeroCcf || '',
    dataCcf: sale.dataCcf || '',
    dataConsegna: '',
    serviziAccessori: Array.isArray(sale.serviziAccessori)
      ? sale.serviziAccessori.map((s) => ({ ...s }))
      : [],
    modalitaPagamento: sale.modalitaPagamento,
    finanziaria: sale.finanziaria,
    prezzoListino: sale.prezzoListino,
    prezzoVendita: sale.prezzoVendita,
    fatturato: sale.fatturato ?? sale.prezzoVendita,
    delta: sale.delta ?? 0,
    scontoApplicato: sale.scontoApplicato,
    hasPermuta: Boolean(sale.hasPermuta ?? (sale.valorePermuta > 0 || sale.permutaMarca)),
    valorePermuta: sale.valorePermuta,
    hasRottamazione: sale.hasRottamazione,
    permutaMarca: sale.permutaMarca || '',
    permutaModello: sale.permutaModello || '',
    permutaTarga: sale.permutaTarga || '',
    permutaDataImmatricolazione: sale.permutaDataImmatricolazione || '',
    permutaDestinazione: sale.permutaDestinazione || (sale.hasRottamazione ? 'ROTTAMAZIONE' : ''),
    permutaIntestatarioDiverso: Boolean(sale.permutaIntestatarioDiverso),
    permutaGradoParentela: sale.permutaGradoParentela || '',
    permutaIntestatarioNome: sale.permutaIntestatarioNome || '',
    dataOcf: sale.dataOcf || '',
    numeroOcf: sale.numeroOcf || '',
    importoFatturaAcquisto: sale.importoFatturaAcquisto ?? 0,
    fiFinanziaria: sale.fiFinanziaria || sale.finanziaria || '',
    fiImportoFinanziato: sale.fiImportoFinanziato ?? 0,
    fiDurataMesi: sale.fiDurataMesi ?? 0,
    fiServizi: sale.fiServizi || '',
    fiRemunerativita: sale.fiRemunerativita ?? 0,
    fiNote: sale.fiNote || '',
    fiUpdatedByUid: sale.fiUpdatedByUid || '',
    fiUpdatedByName: sale.fiUpdatedByName || '',
    campagne: sale.campagne.map((c) => ({ ...c })),
    noteBackOffice: sale.noteBackOffice,
  };
}

export const BackOfficeFiWorkspace: React.FC<BackOfficeFiWorkspaceProps> = ({
  userProfile,
  mode,
  onChangeMode,
}) => {
  const allowedCompanies = useMemo(
    () => getAllowedBackOfficeSaleCompanies(userProfile),
    [userProfile]
  );
  const isFiManager = useMemo(() => isFiManagerUser(userProfile), [userProfile]);
  const isOwnerAdmin = useMemo(() => isBackOfficeOwnerAdmin(userProfile), [userProfile]);
  const [ownerDeleteTarget, setOwnerDeleteTarget] = useState<BackOfficeSaleDoc | null>(null);
  const [ownerDeleting, setOwnerDeleting] = useState(false);

  // Owner-only direct contract edit modal on Finanziamenti Venduto
  const [staffList, setStaffList] = useState<StaffDirectoryEntryDoc[]>([]);
  const [ownerEditSaleId, setOwnerEditSaleId] = useState<string | null>(null);
  const [ownerEditDraft, setOwnerEditDraft] = useState<BackOfficeSaleDraft | null>(null);
  const [ownerEditSaving, setOwnerEditSaving] = useState(false);
  const [ownerEditDeleting, setOwnerEditDeleting] = useState(false);
  const [ownerEditError, setOwnerEditError] = useState<string | null>(null);
  const [ownerEditConfirmDelete, setOwnerEditConfirmDelete] = useState(false);

  const [activeCompany, setActiveCompany] = useState<BackOfficeSaleCompany>(
    allowedCompanies[0] || 'PALMUCCI SPA'
  );
  const [sales, setSales] = useState<BackOfficeSaleDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [catalog, setCatalog] = useState<BackOfficeSalesCatalogDoc>(() =>
    createEmptySalesCatalog(allowedCompanies[0] || 'PALMUCCI SPA')
  );
  const [vendutoClosures, setVendutoClosures] = useState<BackOfficeMonthClosureDoc[]>([]);
  const [fatturatoClosures, setFatturatoClosures] = useState<BackOfficeMonthClosureDoc[]>([]);

  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [paymentFilter, setPaymentFilter] = useState<string>('ALL');
  const [liqStatusFilter, setLiqStatusFilter] = useState<'ALL' | 'DA_LIQUIDARE' | 'LIQUIDATA'>(
    'ALL'
  );
  const [vendutoFiFilter, setVendutoFiFilter] = useState<'ALL' | 'COMPILATE'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Full-screen operational sheets
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);
  const [selectedLiqSaleId, setSelectedLiqSaleId] = useState<string | null>(null);
  const [manualLiqModal, setManualLiqModal] = useState<ManualLiquidazioneModalConfig | null>(null);
  const [insideaPractices, setInsideaPractices] = useState<BackOfficeInsideaPracticeDoc[]>([]);
  const [insideaModalCtx, setInsideaModalCtx] = useState<BackOfficeInsideaModalContext | null>(
    null
  );

  const [tariffeImportOpen, setTariffeImportOpen] = useState(false);
  const [tariffeInitialTab, setTariffeInitialTab] = useState<'tariffe' | 'multipliers'>('tariffe');
  const [tariffeInitialFinanziaria, setTariffeInitialFinanziaria] = useState<string>('');
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  const openTariffeModal = (
    tab: 'tariffe' | 'multipliers' = 'tariffe',
    finanziaria?: string
  ) => {
    setTariffeInitialTab(tab);
    setTariffeInitialFinanziaria(finanziaria || '');
    setTariffeImportOpen(true);
  };

  useEffect(() => {
    if (allowedCompanies.length > 0 && !allowedCompanies.includes(activeCompany)) {
      setActiveCompany(allowedCompanies[0]);
    }
  }, [allowedCompanies, activeCompany]);

  useEffect(() => {
    setMonthFilter('ALL');
    setLiqStatusFilter('ALL');
  }, [mode, activeCompany]);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    const unsub = subscribeBackOfficeSales(
      activeCompany,
      (items) => {
        setSales(items);
        setLoading(false);
      },
      (err) => {
        setLoadError(err.message || 'Errore nel caricamento pratiche finanziarie.');
        setLoading(false);
      }
    );
    return () => unsub();
  }, [activeCompany]);

  useEffect(() => {
    const unsub = subscribeBackOfficeSalesCatalog(activeCompany, (cat) => setCatalog(cat));
    const unsubVendutoClosures = subscribeBackOfficeMonthClosures(
      activeCompany,
      'fi_venduto',
      (items) => setVendutoClosures(items),
      () => setVendutoClosures([])
    );
    const unsubFatturatoClosures = subscribeBackOfficeMonthClosures(
      activeCompany,
      'fi_fatturato',
      (items) => setFatturatoClosures(items),
      () => setFatturatoClosures([])
    );
    return () => {
      unsub();
      unsubVendutoClosures();
      unsubFatturatoClosures();
    };
  }, [activeCompany]);

  useEffect(() => {
    const unsub = subscribeBackOfficeInsideaPractices(
      activeCompany,
      (items) => setInsideaPractices(items),
      (err) => setLoadError(err.message || 'Errore nel caricamento pratiche Insidea.')
    );
    return () => unsub();
  }, [activeCompany]);

  useEffect(() => {
    if (!isOwnerAdmin) {
      setStaffList([]);
      return;
    }
    const unsub = subscribeActiveStaffDirectory((items) => setStaffList(items));
    return () => unsub();
  }, [isOwnerAdmin]);

  const insideaBySaleId = useMemo(() => {
    const map: Record<string, BackOfficeInsideaPracticeDoc[]> = {};
    for (const p of insideaPractices) {
      if (!p.sourceSaleId) continue;
      if (!map[p.sourceSaleId]) map[p.sourceSaleId] = [];
      map[p.sourceSaleId].push(p);
    }
    return map;
  }, [insideaPractices]);

  const companyMeta = BO_SALE_COMPANY_META[activeCompany];

  const activeNonCancelled = useMemo(
    () =>
      sales.filter(
        (s) =>
          s.statoPratica !== 'ANNULLATA' &&
          !isStornoContract(s) &&
          !isContractReversed(s) &&
          !isAutoImmatricolazione(s) &&
          !isManualImmatricolazione(s)
      ),
    [sales]
  );

  const fiEligibleSales = useMemo(
    () => activeNonCancelled.filter((s) => isFiPaymentMethod(s.modalitaPagamento)),
    [activeNonCancelled]
  );

  // a) Venduto: contratti normali Rateale/Leasing/Noleggio (escluse liquidazioni manuali fuori venduto)
  // b) Fatturato: RICERCA SOLO SUI FINANZIAMENTI REGISTRATI (inclusi manuali 2027)
  const modeScopedSales = useMemo(
    () =>
      mode === 'fatturato'
        ? fiEligibleSales.filter((s) => isFiFinancingRegistered(s))
        : fiEligibleSales.filter((s) => !isManualFiLiquidazione(s)),
    [fiEligibleSales, mode]
  );

  const closedVendutoSet = useMemo(() => {
    const set = new Set<string>();
    for (const c of vendutoClosures) {
      if (c.closed) set.add(c.month);
    }
    return set;
  }, [vendutoClosures]);

  const closedFatturatoSet = useMemo(() => {
    const set = new Set<string>();
    for (const c of fatturatoClosures) {
      if (c.closed) set.add(c.month);
    }
    return set;
  }, [fatturatoClosures]);

  const activeSectionClosures = mode === 'fatturato' ? fatturatoClosures : vendutoClosures;
  const activeClosedSet = mode === 'fatturato' ? closedFatturatoSet : closedVendutoSet;
  const isSelectedMonthClosed =
    (mode === 'venduto' || mode === 'fatturato') &&
    monthFilter !== 'ALL' &&
    activeClosedSet.has(monthFilter);

  const isRowMonthClosed = (sale: BackOfficeSaleDoc): boolean => {
    if (mode === 'fatturato') {
      return Boolean(
        sale.fiLiquidazioneRegistrata &&
          sale.fiDataLiquidazione &&
          sale.fiDataLiquidazione.length >= 7 &&
          closedFatturatoSet.has(sale.fiDataLiquidazione.slice(0, 7))
      );
    }
    if (mode === 'venduto') {
      return Boolean(sale.meseCompetenza && closedVendutoSet.has(sale.meseCompetenza));
    }
    return false;
  };

  const getRowMonth = (s: BackOfficeSaleDoc): string => {
    if (mode === 'fatturato' && s.fiDataLiquidazione && s.fiDataLiquidazione.length >= 7) {
      return s.fiDataLiquidazione.slice(0, 7);
    }
    return s.meseCompetenza || '';
  };

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const s of modeScopedSales) {
      const m = getRowMonth(s);
      if (m) set.add(m);
    }
    for (const c of activeSectionClosures) {
      if (c.closed && c.month) set.add(c.month);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [modeScopedSales, mode, activeSectionClosures]);

  const baseFilteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return modeScopedSales.filter((s) => {
      if (monthFilter !== 'ALL' && getRowMonth(s) !== monthFilter) return false;
      if (paymentFilter !== 'ALL' && s.modalitaPagamento !== paymentFilter) return false;
      if (!q) return true;
      const tokens = q.split(/\s+/).filter(Boolean);
      const haystack = [
        s.numeroContratto,
        s.fiProtocolloLiquidazione,
        s.fiNumeroContrattoFinanziamento,
        s.fiDataLiquidazione,
        s.codiceCliente,
        s.clienteNome,
        s.clienteCodiceFiscale,
        s.clientePartitaIva,
        s.comuneResidenza,
        s.provinciaResidenza,
        s.clienteTelefono,
        s.clienteEmail,
        s.venditoreNome,
        s.marca,
        s.modello,
        s.targa,
        s.permutaTarga,
        s.telaio,
        s.fiFinanziaria,
        s.fiProdotto,
        s.fiTariffa,
        s.finanziaria,
        s.fiServizi,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return tokens.every((t) => haystack.includes(t));
    });
  }, [modeScopedSales, monthFilter, paymentFilter, searchQuery, mode]);

  const filteredRows = useMemo(() => {
    return baseFilteredRows.filter((s) => {
      if (mode === 'fatturato') {
        if (liqStatusFilter === 'LIQUIDATA' && !s.fiLiquidazioneRegistrata) return false;
        if (liqStatusFilter === 'DA_LIQUIDARE' && s.fiLiquidazioneRegistrata) return false;
      } else if (mode === 'venduto') {
        if (vendutoFiFilter === 'COMPILATE' && !isFiFinancingRegistered(s)) return false;
      }
      return true;
    });
  }, [baseFilteredRows, liqStatusFilter, vendutoFiFilter, mode]);

  const kpis = useMemo(() => {
    let volumeFinanziato = 0;
    let totaleLiquidato = 0;
    let remunerativitaTot = 0;
    let compilateFi = 0;
    let liquidateCount = 0;

    for (const s of baseFilteredRows) {
      const importo = s.fiCapitaleFinanziato || s.fiImportoDaLiquidare || s.fiImportoFinanziato || 0;
      const mn = computeFiMargineNettoPratica(s, {
        excludeInsideaServices: mode === 'fatturato',
      });
      volumeFinanziato += importo;
      remunerativitaTot += mn.margineNetto;
      if (isFiFinancingRegistered(s)) {
        compilateFi += 1;
      }
      if (s.fiLiquidazioneRegistrata) {
        liquidateCount += 1;
        totaleLiquidato += s.fiImportoLiquidato ?? 0;
      }
    }

    const vendutoBaseCount = activeNonCancelled.filter((s) => !isManualFiLiquidazione(s)).length;
    const penetrationPct =
      vendutoBaseCount > 0
        ? Math.round((modeScopedSales.length / vendutoBaseCount) * 1000) / 10
        : 0;

    return {
      pratiche: baseFilteredRows.length,
      compilateFi,
      liquidateCount,
      daLiquidareCount: Math.max(0, baseFilteredRows.length - liquidateCount),
      volumeFinanziato,
      totaleLiquidato,
      remunerativitaTot,
      penetrationPct,
    };
  }, [baseFilteredRows, activeNonCancelled, modeScopedSales.length, mode]);

  const pendingInsideaCount = useMemo(
    () =>
      activeNonCancelled.filter(
        (s) => saleHasInsideaPolicies(s) && !(insideaBySaleId[s.id]?.length > 0)
      ).length,
    [activeNonCancelled, insideaBySaleId]
  );

  const selectedSale = useMemo(
    () => (selectedSaleId ? sales.find((s) => s.id === selectedSaleId) || null : null),
    [sales, selectedSaleId]
  );

  const selectedLiqSale = useMemo(
    () => (selectedLiqSaleId ? sales.find((s) => s.id === selectedLiqSaleId) || null : null),
    [sales, selectedLiqSaleId]
  );

  const handleOpenVendutoPractice = (sale: BackOfficeSaleDoc) => {
    setSelectedSaleId(sale.id);
  };

  const handleOpenLiquidazioneForSale = (sale: BackOfficeSaleDoc) => {
    if (isManualFiLiquidazione(sale)) {
      setManualLiqModal({ company: sale.company, editingSale: sale });
    } else {
      setSelectedLiqSaleId(sale.id);
    }
  };

  const handleOpenOwnerEdit = (sale: BackOfficeSaleDoc) => {
    if (!isOwnerAdmin || mode !== 'venduto') return;
    setOwnerEditSaleId(sale.id);
    setOwnerEditDraft(saleDocToDraft(sale));
    setOwnerEditError(null);
    setOwnerEditConfirmDelete(false);
  };

  const handleCloseOwnerEdit = () => {
    if (ownerEditSaving || ownerEditDeleting) return;
    setOwnerEditSaleId(null);
    setOwnerEditDraft(null);
    setOwnerEditError(null);
    setOwnerEditConfirmDelete(false);
  };

  const handleSubmitOwnerEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOwnerAdmin || !ownerEditSaleId || !ownerEditDraft) return;
    setOwnerEditSaving(true);
    setOwnerEditError(null);
    try {
      await updateBackOfficeSale(ownerEditSaleId, ownerEditDraft, userProfile, {
        allowOwnerFiVendutoEdit: true,
        preserveExistingFiFields: true,
      });
      setFeedbackMsg(
        `Contratto ${ownerEditDraft.numeroContratto} aggiornato correttamente (dati F&I preservati).`
      );
      setOwnerEditSaleId(null);
      setOwnerEditDraft(null);
      setOwnerEditConfirmDelete(false);
    } catch (err) {
      setOwnerEditError(
        err instanceof Error ? err.message : 'Errore durante il salvataggio delle modifiche.'
      );
    } finally {
      setOwnerEditSaving(false);
    }
  };

  const handleDeleteFromOwnerEdit = async () => {
    if (!isOwnerAdmin || !ownerEditSaleId || !ownerEditDraft) return;
    setOwnerEditDeleting(true);
    setOwnerEditError(null);
    try {
      await deleteBackOfficeSale(ownerEditSaleId, ownerEditDraft.company, userProfile);
      setFeedbackMsg(
        `Scrittura ${ownerEditDraft.numeroContratto} eliminata definitivamente dal database.`
      );
      setOwnerEditSaleId(null);
      setOwnerEditDraft(null);
      setOwnerEditConfirmDelete(false);
    } catch (err) {
      setOwnerEditError(
        err instanceof Error ? err.message : 'Errore durante eliminazione definitiva.'
      );
    } finally {
      setOwnerEditDeleting(false);
    }
  };

  const handleConfirmOwnerDeleteRow = async () => {
    if (!ownerDeleteTarget || !isOwnerAdmin) return;
    setOwnerDeleting(true);
    setLoadError(null);
    try {
      await deleteBackOfficeSale(ownerDeleteTarget.id, ownerDeleteTarget.company, userProfile);
      setFeedbackMsg(
        `Scrittura ${ownerDeleteTarget.numeroContratto} eliminata definitivamente dal database.`
      );
      setOwnerDeleteTarget(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Errore durante eliminazione definitiva.');
      setOwnerDeleteTarget(null);
    } finally {
      setOwnerDeleting(false);
    }
  };

  return (
    <div className="w-full max-w-none space-y-5">
      {/* Header */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-slate-500">
              2° Gestione Finanziamenti F.&amp;I. Manager <span aria-hidden="true">/</span>{' '}
              {mode === 'venduto'
                ? 'a) Venduto'
                : mode === 'fatturato'
                  ? 'b) Fatturato'
                  : 'c) Polizze Insidea'}
              <span aria-hidden="true"> · </span>
              {isFiManager
                ? 'Modifica F&I abilitata'
                : 'Solo lettura (modifica riservata F&I Manager)'}
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight">
              {mode === 'venduto'
                ? `Finanziamenti Venduto — ${companyMeta.shortLabel}`
                : mode === 'fatturato'
                  ? `Finanziamenti Fatturato & Liquidazioni — ${companyMeta.shortLabel}`
                  : `Polizze & Fatturato Insidea — ${companyMeta.shortLabel}`}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
              {mode === 'venduto'
                ? 'Tutti i contratti con pagamento Rateale, Leasing o Noleggio inseriti dal Back Office, con finanziaria, importo finanziato, servizi e remuneratività F&I.'
                : mode === 'fatturato'
                  ? 'Ricerca esclusiva sui finanziamenti registrati per convalida liquidazione (solo margini finanziamento; polizze Insidea gestite separatamente) e rilascio protocollo automatico.'
                  : 'Attivazioni polizze Insidea da Venduto Rateale e Contanti, gestione rinnovi Flexy (primi 4 rinnovi omaggio nel fatturato senza provvigione; 45% dal 5° o su vendute/Shield/Luxury/One Shot) e pratiche manuali.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Sub-section Switcher: a) Venduto | b) Fatturato | c) Polizze Insidea */}
            <div className="inline-flex flex-wrap items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => onChangeMode('venduto')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'venduto'
                    ? 'bg-white text-[#0B1F42] shadow-sm'
                    : 'text-slate-600 hover:text-[#0B1F42]'
                }`}
              >
                a) Venduto
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('fatturato')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'fatturato'
                    ? 'bg-white text-[#0B1F42] shadow-sm'
                    : 'text-slate-600 hover:text-[#0B1F42]'
                }`}
              >
                b) Fatturato
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('insidea')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  mode === 'insidea'
                    ? 'bg-emerald-700 text-white shadow-sm'
                    : 'text-slate-600 hover:text-[#0B1F42]'
                }`}
              >
                <span>c) Polizze Insidea</span>
                {pendingInsideaCount > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded-md font-mono text-[10px] font-black ${
                      mode === 'insidea'
                        ? 'bg-white/20 text-white'
                        : 'bg-[#B00014] text-white'
                    }`}
                  >
                    {pendingInsideaCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('report')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'report'
                    ? 'bg-white text-[#0B1F42] shadow-sm'
                    : 'text-slate-600 hover:text-[#0B1F42]'
                }`}
              >
                d) Report &amp; Statistiche
              </button>
              <button
                type="button"
                onClick={() => onChangeMode('obiettivi')}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'obiettivi'
                    ? 'bg-[#B00014] text-white shadow-sm'
                    : 'text-slate-600 hover:text-[#B00014]'
                }`}
              >
                e) Obiettivi Venditori
              </button>
            </div>

            {allowedCompanies.length > 1 && (
              <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
                {allowedCompanies.map((comp) => (
                  <button
                    key={comp}
                    type="button"
                    onClick={() => setActiveCompany(comp)}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      activeCompany === comp
                        ? 'bg-[#0B1F42] text-white shadow-sm'
                        : 'text-slate-600 hover:text-[#0B1F42]'
                    }`}
                  >
                    <DealershipCompanyLogo
                      companyId={comp === 'PALMUCCI SPA' ? 'palmucci' : 'nuova-4m'}
                      size="sm"
                      className="h-3.5"
                    />
                    <span>{BO_SALE_COMPANY_META[comp].shortLabel}</span>
                  </button>
                ))}
              </div>
            )}

            {(mode === 'venduto' || mode === 'fatturato') && (
              <BackOfficeMonthClosureButton
                company={activeCompany}
                section={mode === 'fatturato' ? 'fi_fatturato' : 'fi_venduto'}
                selectedMonth={monthFilter}
                availableMonths={availableMonths}
                closures={activeSectionClosures}
                userProfile={userProfile}
                onChanged={(msg) => setFeedbackMsg(msg)}
                onSelectMonth={(ym) => setMonthFilter(ym)}
              />
            )}

            {mode === 'fatturato' && isFiManager && (
              <button
                type="button"
                disabled={isSelectedMonthClosed}
                onClick={() => setManualLiqModal({ company: activeCompany, editingSale: null })}
                title={
                  isSelectedMonthClosed
                    ? 'Mese chiuso: impossibile inserire nuove liquidazioni in questo mese'
                    : 'Inserisci una nuova liquidazione manuale'
                }
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#16346B] text-white text-xs font-extrabold shadow-sm transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Plus className="w-3.5 h-3.5 text-amber-300" />
                <span>Nuova Liquidazione Manuale</span>
              </button>
            )}

            {mode !== 'insidea' && isFiManager && (
              <button
                type="button"
                onClick={() => openTariffeModal('tariffe')}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#B00014]" />
                <span>
                  Tariffe &amp; Remunerazione
                  {(catalog.fiTariffe || []).length > 0
                    ? ` (${(catalog.fiTariffe || []).length})`
                    : ''}
                </span>
              </button>
            )}

            {(mode === 'venduto' || mode === 'fatturato') && (
              <button
                type="button"
                onClick={() =>
                  printBackOfficeFiRegistry(
                    activeCompany,
                    mode,
                    filteredRows,
                    kpis.penetrationPct,
                    `Mese: ${monthFilter === 'ALL' ? 'Tutti' : monthFilter} · Pagamento: ${paymentFilter === 'ALL' ? 'Tutti' : paymentFilter}${searchQuery.trim() ? ` · Ricerca "${searchQuery.trim()}"` : ''}`,
                    userProfile.displayName || userProfile.email
                  )
                }
                disabled={filteredRows.length === 0}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] disabled:opacity-40 transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-[#0B1F42]" />
                <span>Stampa</span>
              </button>
            )}
          </div>
        </div>

        {/* Interactive Clickable KPI Strip (only for Venduto & Fatturato) */}
        {mode !== 'insidea' &&
          (mode === 'fatturato' ? (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mt-5 pt-5 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setLiqStatusFilter('ALL')}
                aria-pressed={liqStatusFilter === 'ALL'}
                className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                  liqStatusFilter === 'ALL'
                    ? 'bg-slate-100/90 border-[#0B1F42] ring-2 ring-[#0B1F42]/20 shadow-sm'
                    : 'bg-white border-slate-200/90 hover:border-[#0B1F42]/50'
                }`}
              >
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Finanziamenti Registrati
                </div>
                <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42] mt-1">
                  {kpis.pratiche}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Tutte le pratiche</div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setLiqStatusFilter((prev) => (prev === 'LIQUIDATA' ? 'ALL' : 'LIQUIDATA'))
                }
                aria-pressed={liqStatusFilter === 'LIQUIDATA'}
                className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                  liqStatusFilter === 'LIQUIDATA'
                    ? 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-400/30 shadow-sm'
                    : 'bg-white border-emerald-200 hover:border-emerald-400'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                    Liquidazioni Registrate
                  </span>
                  {liqStatusFilter === 'LIQUIDATA' && (
                    <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#0B1F42] text-white shrink-0">
                      Attivo
                    </span>
                  )}
                </div>
                <div className="font-mono tabular-nums text-2xl font-extrabold text-emerald-700 mt-1">
                  {kpis.liquidateCount}
                </div>
                <div className="text-[11px] text-emerald-700/80 mt-0.5">
                  {liqStatusFilter === 'LIQUIDATA'
                    ? 'Clicca di nuovo per tutte'
                    : 'Filtra solo liquidate'}
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setLiqStatusFilter((prev) => (prev === 'DA_LIQUIDARE' ? 'ALL' : 'DA_LIQUIDARE'))
                }
                aria-pressed={liqStatusFilter === 'DA_LIQUIDARE'}
                className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                  liqStatusFilter === 'DA_LIQUIDARE'
                    ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-400/30 shadow-sm'
                    : 'bg-white border-amber-200 hover:border-amber-400'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
                    In Attesa Liquidazione
                  </span>
                  {liqStatusFilter === 'DA_LIQUIDARE' && (
                    <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#0B1F42] text-white shrink-0">
                      Attivo
                    </span>
                  )}
                </div>
                <div className="font-mono tabular-nums text-2xl font-extrabold text-amber-700 mt-1">
                  {kpis.daLiquidareCount}
                </div>
                <div className="text-[11px] text-amber-700/80 mt-0.5">
                  {liqStatusFilter === 'DA_LIQUIDARE'
                    ? 'Clicca di nuovo per tutte'
                    : 'Filtra da liquidare'}
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setLiqStatusFilter((prev) => (prev === 'LIQUIDATA' ? 'ALL' : 'LIQUIDATA'))
                }
                aria-pressed={liqStatusFilter === 'LIQUIDATA'}
                className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                  liqStatusFilter === 'LIQUIDATA'
                    ? 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-400/30 shadow-sm'
                    : 'bg-white border-slate-200/90 hover:border-emerald-400'
                }`}
              >
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Totale Liquidato
                </div>
                <div className="font-mono tabular-nums text-lg font-extrabold text-[#0B1F42] mt-1.5">
                  {formatEuro(kpis.totaleLiquidato)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Clicca per dettaglio</div>
              </button>

              <button
                type="button"
                onClick={() => setLiqStatusFilter('ALL')}
                className="text-left p-3.5 rounded-2xl bg-white border border-slate-200/90 hover:border-[#0B1F42]/50 transition-all cursor-pointer col-span-2 lg:col-span-1"
              >
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Margine Netto F&amp;I
                </div>
                <div
                  className={`font-mono tabular-nums text-lg font-extrabold mt-1.5 ${
                    kpis.remunerativitaTot < 0 ? 'text-[#B00014]' : 'text-emerald-700'
                  }`}
                >
                  {formatEuro(kpis.remunerativitaTot)}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Tutte le pratiche</div>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mt-5 pt-5 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setVendutoFiFilter('ALL')}
                aria-pressed={vendutoFiFilter === 'ALL'}
                className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                  vendutoFiFilter === 'ALL'
                    ? 'bg-slate-100/90 border-[#0B1F42] ring-2 ring-[#0B1F42]/20 shadow-sm'
                    : 'bg-white border-slate-200/90 hover:border-[#0B1F42]/50'
                }`}
              >
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
                  Pratiche Venduto
                </div>
                <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42] mt-1">
                  {kpis.pratiche}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">Tutte le pratiche F&amp;I</div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setVendutoFiFilter((prev) => (prev === 'COMPILATE' ? 'ALL' : 'COMPILATE'))
                }
                aria-pressed={vendutoFiFilter === 'COMPILATE'}
                className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                  vendutoFiFilter === 'COMPILATE'
                    ? 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-400/30 shadow-sm'
                    : 'bg-white border-emerald-200 hover:border-emerald-400'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                    Finanziamenti Registrati
                  </span>
                  {vendutoFiFilter === 'COMPILATE' && (
                    <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#0B1F42] text-white shrink-0">
                      Attivo
                    </span>
                  )}
                </div>
                <div className="font-mono tabular-nums text-2xl font-extrabold text-emerald-700 mt-1">
                  {kpis.compilateFi}
                </div>
                <div className="text-[11px] text-emerald-700/80 mt-0.5">
                  {vendutoFiFilter === 'COMPILATE'
                    ? 'Clicca di nuovo per tutte'
                    : 'Filtra schede compilate'}
                </div>
              </button>

              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Penetrazione Finanziaria
                </div>
                <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42] mt-1">
                  {kpis.penetrationPct.toFixed(1)}%
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Volume Finanziato
                </div>
                <div className="font-mono tabular-nums text-lg font-extrabold text-[#0B1F42] mt-1.5">
                  {formatEuro(kpis.volumeFinanziato)}
                </div>
              </div>
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 col-span-2 lg:col-span-1">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Margine Netto F&amp;I
                </div>
                <div
                  className={`font-mono tabular-nums text-lg font-extrabold mt-1.5 ${
                    kpis.remunerativitaTot < 0 ? 'text-[#B00014]' : 'text-emerald-700'
                  }`}
                >
                  {formatEuro(kpis.remunerativitaTot)}
                </div>
              </div>
            </div>
          ))}
      </section>

      {(mode === 'venduto' || mode === 'fatturato') && (
        <BackOfficeMonthClosedBanner
          company={activeCompany}
          section={mode === 'fatturato' ? 'fi_fatturato' : 'fi_venduto'}
          selectedMonth={monthFilter}
          closures={activeSectionClosures}
          userProfile={userProfile}
          onChanged={(msg) => setFeedbackMsg(msg)}
          onSelectMonth={(ym) => setMonthFilter(ym)}
        />
      )}

      {!isFiManager && (
        <div className="bg-slate-50 border border-slate-200 text-slate-700 rounded-xl px-4 py-3 text-xs flex items-center gap-2">
          <Lock className="w-4 h-4 text-slate-500 shrink-0" />
          <span>
            La modifica dei dati finanziari, servizi, remuneratività e liquidazioni è riservata
            esclusivamente al profilo <strong>F&amp;I Manager</strong>.
          </span>
        </div>
      )}

      {feedbackMsg && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {loadError && (
        <div className="bg-red-50 border border-red-200 text-[#B00014] rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Dedicated c) Polizze Insidea Tab OR Standard Venduto/Fatturato Table */}
      {mode === 'insidea' ? (
        <BackOfficeInsideaTabView
          sales={activeNonCancelled}
          insideaPractices={insideaPractices}
          insideaBySaleId={insideaBySaleId}
          isFiManager={isFiManager}
          userProfile={userProfile}
          onActivateFromSale={(sale) => setInsideaModalCtx({ kind: 'from_sale', sale })}
          onOpenManualModal={(defaultOrigin) =>
            setInsideaModalCtx({ kind: 'manual', defaultOrigin })
          }
          onOpenRenewalFromPractice={(practice) =>
            setInsideaModalCtx({ kind: 'renewal_from_practice', practice })
          }
          onEditPractice={(practice) => setInsideaModalCtx({ kind: 'edit', practice })}
          onStatusMessage={(msg) => setFeedbackMsg(msg)}
        />
      ) : (
      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#0B1F42]"
            >
              <option value="ALL">Tutte le formule (Rateale / Leasing / Noleggio)</option>
              <option value="FINANZIAMENTO">Rateale</option>
              <option value="LEASING">Leasing</option>
              <option value="NOLEGGIO">Noleggio</option>
            </select>

            {mode === 'fatturato' && (
              <select
                value={liqStatusFilter}
                onChange={(e) =>
                  setLiqStatusFilter(e.target.value as 'ALL' | 'DA_LIQUIDARE' | 'LIQUIDATA')
                }
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#0B1F42]"
              >
                <option value="ALL">Tutti gli stati liquidazione</option>
                <option value="DA_LIQUIDARE">Solo da liquidare</option>
                <option value="LIQUIDATA">Solo Liquidazione Registrata</option>
              </select>
            )}

            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#0B1F42]"
            >
              <option value="ALL">
                {mode === 'fatturato' ? 'Tutti i mesi (liq. / comp.)' : 'Tutti i mesi'}
              </option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatBackOfficeMonthLabel(m)}
                  {activeClosedSet.has(m) ? ' (CHIUSO)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="relative min-w-[260px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                mode === 'fatturato'
                  ? 'Cerca contratto, protocollo, cliente, targa, telaio, CF o P.IVA...'
                  : 'Cerca n° contratto, cognome/nome, telaio, targa, CF o P.IVA...'
              }
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-[#0B1F42]"
            />
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Caricamento pratiche F&amp;I in corso...
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <Landmark className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-bold text-[#0B1F42]">
              {mode === 'venduto'
                ? 'Nessun contratto Rateale, Leasing o Noleggio nel periodo selezionato'
                : 'Nessun finanziamento registrato nel filtro selezionato'}
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {mode === 'venduto'
                ? 'I contratti inseriti dal Back Office con pagamento Rateale, Leasing o Noleggio confluiscono automaticamente qui per la gestione F&I Manager.'
                : 'In questa sezione compaiono esclusivamente i finanziamenti già registrati in Venduto e le liquidazioni inserite manualmente.'}
            </p>
            {mode === 'fatturato' && isFiManager && !isSelectedMonthClosed && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setManualLiqModal({ company: activeCompany, editingSale: null })}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#16346B] text-white text-xs font-extrabold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-amber-300" />
                  <span>Inserisci Nuova Liquidazione Manuale</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <th className="py-3 px-4">
                    {mode === 'fatturato' ? 'Contratto / Protocollo' : 'Contratto / Data'}
                  </th>
                  <th className="py-3 px-4">Cliente &amp; Venditore</th>
                  <th className="py-3 px-4">
                    {mode === 'fatturato' ? 'Veicolo / Targa / Telaio' : 'Veicolo / Targa'}
                  </th>
                  <th className="py-3 px-4">Formula / Finanziaria</th>
                  <th className="py-3 px-4 text-right">
                    {mode === 'fatturato' ? 'Venduto / Liquidato' : 'Finanziato / Mesi'}
                  </th>
                  {mode === 'fatturato' && (
                    <th className="py-3 px-4">Scadenza &amp; Valore Finale</th>
                  )}
                  <th className="py-3 px-4">Servizi F&amp;I</th>
                  <th className="py-3 px-4 text-right">Margine Netto</th>
                  <th className="py-3 px-4 text-right">Gestione</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((sale) => {
                  const isLiqRegistered = Boolean(sale.fiLiquidazioneRegistrata);
                  const isManualLiq = isManualFiLiquidazione(sale);
                  const rowMonthClosed = isRowMonthClosed(sale);
                  const isRowLocked = mode === 'fatturato' && isLiqRegistered;
                  const expectedVenduto =
                    sale.fiImportoDaLiquidare ||
                    sale.fiCapitaleFinanziato ||
                    sale.fiImportoFinanziato ||
                    0;
                  const liqImporto = sale.fiImportoLiquidato ?? 0;
                  const liqDelta = Math.round((liqImporto - expectedVenduto) * 100) / 100;
                  const hasLiqMismatch =
                    isLiqRegistered && expectedVenduto > 0 && Math.abs(liqDelta) >= 0.01;

                  return (
                    <tr
                      key={sale.id}
                      onClick={
                        isRowLocked
                          ? undefined
                          : () =>
                              mode === 'fatturato'
                                ? handleOpenLiquidazioneForSale(sale)
                                : handleOpenVendutoPractice(sale)
                      }
                      className={
                        isRowLocked
                          ? 'bg-emerald-50/20 cursor-default'
                          : 'hover:bg-slate-50/80 transition-colors cursor-pointer'
                      }
                    >
                      <td className="py-3 px-4 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-bold text-[#0B1F42]">
                            {sale.numeroContratto}
                          </span>
                          {isManualLiq && (
                            <span className="text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded bg-slate-200 text-slate-700">
                              Manuale
                            </span>
                          )}
                          {rowMonthClosed && (
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-100 border border-red-200 text-[#B00014] text-[10px] font-extrabold uppercase"
                              title="Mese chiuso: sola lettura"
                            >
                              <Lock className="w-2.5 h-2.5" />
                              Chiuso
                            </span>
                          )}
                        </div>
                        {mode === 'fatturato' && sale.fiProtocolloLiquidazione ? (
                          <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100/80 border border-emerald-300 font-mono text-[11px] font-extrabold text-emerald-900">
                            <FileCheck2 className="w-3 h-3 text-emerald-700 shrink-0" />
                            <span>{sale.fiProtocolloLiquidazione}</span>
                          </div>
                        ) : null}
                        <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                          {formatDateIT(sale.dataContratto)} ·{' '}
                          {BO_SALE_PRACTICE_STATUS_LABELS[sale.statoPratica]}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top">
                        <div className="font-semibold text-slate-900">{sale.clienteNome}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {sale.venditoreNome}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top">
                        <div className="font-semibold text-slate-900">
                          {sale.marca} {sale.modello}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {BO_SALE_CHANNEL_LABELS[sale.canaleVendita]}
                          {sale.targa ? ` · Targa ${sale.targa}` : ' · In attesa targa'}
                        </div>
                        {mode === 'fatturato' && sale.telaio ? (
                          <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                            Telaio {sale.telaio}
                          </div>
                        ) : null}
                      </td>

                      <td className="py-3 px-4 align-top">
                        <div className="font-semibold text-[#0B1F42]">
                          {sale.fiStruttura
                            ? BO_FI_STRUTTURA_LABELS[sale.fiStruttura]
                            : BO_SALE_PAYMENT_LABELS[sale.modalitaPagamento]}
                          {sale.fiProdotto ? ` · ${sale.fiProdotto}` : ''}
                        </div>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {sale.fiFinanziaria || 'Da definire'}
                          {sale.fiTipoFinanziamento
                            ? ` · ${sale.fiTipoFinanziamento === 'CAMPAGNA' ? 'Campagna' : 'Standard'}`
                            : ''}
                        </div>
                        {mode === 'fatturato' && sale.fiNumeroContrattoFinanziamento ? (
                          <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                            Contr. Fin.: {sale.fiNumeroContrattoFinanziamento}
                          </div>
                        ) : null}
                      </td>

                      <td className="py-3 px-4 align-top text-right font-mono tabular-nums">
                        {mode === 'fatturato' ? (
                          <div className="space-y-0.5">
                            {isLiqRegistered ? (
                              <>
                                <div className="font-extrabold text-emerald-800">
                                  {formatEuro(liqImporto)}
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  Liq. {formatDateIT(sale.fiDataLiquidazione || '')}
                                </div>
                                {expectedVenduto > 0 && (
                                  <div
                                    className={`text-[10px] font-bold ${
                                      hasLiqMismatch ? 'text-amber-700' : 'text-emerald-700'
                                    }`}
                                  >
                                    {hasLiqMismatch
                                      ? `Delta ${liqDelta > 0 ? '+' : ''}${formatEuro(liqDelta)}`
                                      : 'Check OK'}
                                  </div>
                                )}
                              </>
                            ) : (
                              <>
                                <div className="font-bold text-slate-900">
                                  {formatEuro(expectedVenduto)}
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  Previsto in Venduto
                                </div>
                              </>
                            )}
                          </div>
                        ) : (
                          <>
                            <div className="font-bold text-slate-900">
                              {formatEuro(
                                sale.fiCapitaleFinanziato ||
                                  sale.fiImportoDaLiquidare ||
                                  sale.fiImportoFinanziato ||
                                  0
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {sale.fiStruttura === 'DOPPIO_PERIODO' &&
                              ((sale.fiDurataPrimoPeriodo ?? 0) > 0 ||
                                (sale.fiDurataSecondoPeriodo ?? 0) > 0)
                                ? `${sale.fiDurataPrimoPeriodo || 0}+${sale.fiDurataSecondoPeriodo || 0} mesi`
                                : (sale.fiStruttura === 'FIDELIZZANTE' ||
                                      sale.fiStruttura === 'LEASING') &&
                                    (sale.fiDurataPrimoPeriodo ?? 0) > 0
                                  ? `${sale.fiDurataPrimoPeriodo} mesi (1° per.)`
                                  : sale.fiDurataMesi
                                    ? `${sale.fiDurataMesi} mesi`
                                    : '—'}
                            </div>
                          </>
                        )}
                      </td>

                      {mode === 'fatturato' && (
                        <td className="py-3 px-4 align-top whitespace-nowrap">
                          {(() => {
                            const scad = computeFiScadenzaFinanziamento({
                              fiDataLiquidazione: sale.fiDataLiquidazione,
                              fiStruttura: sale.fiStruttura,
                              modalitaPagamento: sale.modalitaPagamento,
                              fiDurataMesi: sale.fiDurataMesi,
                              fiDurataPrimoPeriodo: sale.fiDurataPrimoPeriodo,
                              fiDurataSecondoPeriodo: sale.fiDurataSecondoPeriodo,
                              fiValoreVgf: sale.fiValoreVgf,
                              fiValoreMaxirata: sale.fiValoreMaxirata,
                              fiValoreRiscatto: sale.fiValoreRiscatto,
                            });
                            if (!isLiqRegistered || !scad.hasDataLiquidazione) {
                              return (
                                <div className="space-y-0.5 text-[11px] text-slate-400">
                                  <div>Calcolo alla liquidazione</div>
                                  {scad.highlights.some((h) => h.amount > 0) && (
                                    <div className="font-mono text-[10px] font-bold text-amber-800">
                                      {scad.highlights
                                        .filter((h) => h.amount > 0)
                                        .map((h) => `${h.shortLabel} ${formatEuro(h.amount)}`)
                                        .join(' · ')}
                                    </div>
                                  )}
                                </div>
                              );
                            }
                            return (
                              <div className="space-y-1 font-mono tabular-nums">
                                <div className="font-extrabold text-[#0B1F42]">
                                  {scad.dataScadenza ? (
                                    <>
                                      {scad.struttura === 'DOPPIO_PERIODO' ? '1° Per. ' : 'Scad. '}
                                      {formatDateIT(scad.dataScadenza)}
                                    </>
                                  ) : (
                                    <span className="text-slate-400 font-sans font-semibold">
                                      Durata n.d.
                                    </span>
                                  )}
                                </div>
                                {scad.struttura === 'DOPPIO_PERIODO' &&
                                  scad.dataScadenzaSecondoPeriodo && (
                                    <div className="text-[11px] font-bold text-indigo-800">
                                      2° Per. {formatDateIT(scad.dataScadenzaSecondoPeriodo)}
                                    </div>
                                  )}
                                {scad.highlights.length > 0 && (
                                  <div className="flex flex-wrap gap-1">
                                    {scad.highlights.map((h) => (
                                      <span
                                        key={h.shortLabel}
                                        className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-100 border border-amber-300 text-[10px] font-extrabold text-amber-950"
                                      >
                                        <span>{h.shortLabel}:</span>
                                        <span>
                                          {h.amount > 0 ? formatEuro(h.amount) : 'Da indicare'}
                                        </span>
                                      </span>
                                    ))}
                                  </div>
                                )}
                                <div className="text-[10px] text-slate-500">
                                  {scad.struttura === 'LEASING' ? '1° can. ' : '1ª rata '}
                                  {formatDateIT(scad.dataPrimaRata)}
                                  {scad.durataPrimoPeriodoMesi > 0
                                    ? ` · ${scad.durataPrimoPeriodoMesi}m`
                                    : ''}
                                  {scad.struttura === 'DOPPIO_PERIODO' &&
                                  scad.durataSecondoPeriodoMesi > 0
                                    ? `+${scad.durataSecondoPeriodoMesi}m`
                                    : ''}
                                </div>
                              </div>
                            );
                          })()}
                        </td>
                      )}

                      <td className="py-3 px-4 align-top max-w-[220px]">
                        <div className="text-slate-700 truncate" title={sale.fiServizi || ''}>
                          {sale.fiServizi || '—'}
                        </div>
                      </td>

                      <td className="py-3 px-4 align-top text-right font-mono tabular-nums">
                        {(() => {
                          const mn = computeFiMargineNettoPratica(sale, {
                            excludeInsideaServices: mode === 'fatturato',
                          });
                          const hasBreakdown =
                            mn.remunerazioneServizi > 0 ||
                            mn.scontoPush > 0 ||
                            mn.hasInsideaServicesExcluded;
                          return (
                            <div>
                              <div
                                className={`font-bold ${
                                  mn.margineNetto < 0
                                    ? 'text-[#B00014]'
                                    : mn.margineNetto > 0
                                      ? 'text-emerald-700'
                                      : 'text-slate-400'
                                }`}
                              >
                                {formatEuro(mn.margineNetto)}
                              </div>
                              {hasBreakdown && (
                                <div className="text-[10px] text-slate-500 mt-0.5 space-y-0.5">
                                  <div>
                                    Fin. {formatEuro(mn.remunerazioneFinanziamento)}
                                    {mn.remunerazioneServizi > 0
                                      ? ` · Serv. ${formatEuro(mn.remunerazioneServizi)}`
                                      : ''}
                                  </div>
                                  {mn.hasInsideaServicesExcluded && (
                                    <div className="text-amber-700 font-sans font-semibold">
                                      Solo Fin. · Insidea separata
                                    </div>
                                  )}
                                  {mn.scontoPush > 0 && (
                                    <div className="text-[#B00014]">
                                      Push -{formatEuro(mn.scontoPush)}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                      </td>

                      <td
                        className="py-3 px-4 align-top text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const opName =
                                userProfile.displayName || userProfile.email || 'F&I Manager';
                              if (
                                mode === 'fatturato' &&
                                isLiqRegistered &&
                                sale.fiProtocolloLiquidazione
                              ) {
                                printBackOfficeFiLiquidazioneArchivioPdf(
                                  buildFiLiquidazioneArchivioPdfInputFromSale(sale, opName)
                                );
                              } else {
                                printBackOfficeSingleContract(
                                  sale,
                                  opName,
                                  `2° Gestione Finanziamenti F.&I. Manager · ${mode === 'venduto' ? 'a) Venduto' : 'b) Fatturato'}`
                                );
                              }
                            }}
                            title={
                              mode === 'fatturato' && isLiqRegistered
                                ? 'Scarica PDF archiviazione cartacea con protocollo in evidenza'
                                : 'Stampa scheda pratica F&I'
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-600 hover:text-[#0B1F42] transition-colors cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>
                              {mode === 'fatturato' && isLiqRegistered ? 'PDF Archivio' : 'Stampa'}
                            </span>
                          </button>

                          {mode === 'fatturato' ? (
                            <>
                              {isLiqRegistered ? (
                                <>
                                  {/* Stato statico non cliccabile: non apre niente, si apre SOLO da Modifica */}
                                  <span
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-xs font-extrabold select-none whitespace-nowrap"
                                    title="Pratica bloccata: per consultare o modificare usa il tasto Modifica"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    <span>Liquidazione Registrata</span>
                                  </span>
                                  {isFiManager && !rowMonthClosed ? (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenLiquidazioneForSale(sale)}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#0B1F42]/40 bg-[#0B1F42]/5 hover:bg-[#0B1F42] hover:border-[#0B1F42] hover:text-white text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                      <span>Modifica</span>
                                    </button>
                                  ) : rowMonthClosed ? (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenLiquidazioneForSale(sale)}
                                      title="Mese chiuso: sola lettura"
                                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-600 hover:text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap"
                                    >
                                      <Lock className="w-3.5 h-3.5 text-[#B00014]" />
                                      <span>Dettaglio</span>
                                    </button>
                                  ) : null}
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleOpenLiquidazioneForSale(sale)}
                                  className={
                                    isFiManager
                                      ? 'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#0B1F42] bg-[#0B1F42] hover:bg-[#16346B] text-white text-xs font-extrabold shadow-sm hover:shadow transition-all cursor-pointer whitespace-nowrap'
                                      : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap'
                                  }
                                >
                                  {isFiManager ? (
                                    <>
                                      <FileCheck2 className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                      <span>Registra Liquidazione</span>
                                    </>
                                  ) : (
                                    <>
                                      <Edit3 className="w-3.5 h-3.5 shrink-0" />
                                      <span>Visualizza</span>
                                    </>
                                  )}
                                </button>
                              )}

                              {saleHasInsideaPolicies(sale) &&
                                (() => {
                                  const linked = insideaBySaleId[sale.id] || [];
                                  if (linked.length > 0) {
                                    return (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setInsideaModalCtx({
                                            kind: 'edit',
                                            practice: linked[0],
                                          })
                                        }
                                        title={`Polizza Insidea attivata (${linked[0].protocollo}) — clicca per aprire`}
                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-900 text-xs font-extrabold font-mono transition-colors cursor-pointer whitespace-nowrap"
                                      >
                                        <ShieldCheck className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                                        <span>Insidea · {linked[0].protocollo}</span>
                                      </button>
                                    );
                                  }
                                  if (!isFiManager) return null;
                                  return (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setInsideaModalCtx({ kind: 'from_sale', sale })
                                      }
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-700 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold shadow-xs transition-colors cursor-pointer whitespace-nowrap"
                                    >
                                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-200 shrink-0" />
                                      <span>Registra Attivazione Insidea</span>
                                    </button>
                                  );
                                })()}
                            </>
                          ) : (
                            <>
                              {(() => {
                                const isFiRegistered = isFiFinancingRegistered(sale);
                                if (isFiRegistered) {
                                  return (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenVendutoPractice(sale)}
                                      title={
                                        sale.fiUpdatedByName
                                          ? `Finanziamento registrato da ${sale.fiUpdatedByName} — clicca per consultare o modificare`
                                          : 'Finanziamento registrato — clicca per consultare o modificare'
                                      }
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-300 bg-emerald-50 hover:bg-emerald-100/80 text-emerald-800 text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                      <span>Finanziamento Registrato</span>
                                    </button>
                                  );
                                }
                                return (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenVendutoPractice(sale)}
                                    className={
                                      isFiManager && !rowMonthClosed
                                        ? 'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#0B1F42] bg-[#0B1F42] hover:bg-[#16346B] text-white text-xs font-extrabold shadow-sm hover:shadow transition-all cursor-pointer whitespace-nowrap'
                                        : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap'
                                    }
                                  >
                                    {isFiManager && !rowMonthClosed ? (
                                      <>
                                        <ShieldCheck className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                        <span>Registra Finanziamento Venduto</span>
                                      </>
                                    ) : (
                                      <>
                                        {rowMonthClosed ? (
                                          <Lock className="w-3.5 h-3.5 text-[#B00014] shrink-0" />
                                        ) : (
                                          <Edit3 className="w-3.5 h-3.5 shrink-0" />
                                        )}
                                        <span>{rowMonthClosed ? 'Dettaglio (Chiuso)' : 'Visualizza'}</span>
                                      </>
                                    )}
                                  </button>
                                );
                              })()}
                              {isOwnerAdmin && !rowMonthClosed && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenOwnerEdit(sale)}
                                  title="Riservato esclusivamente al tuo account: modifica i dati del contratto venduto"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#0B1F42]/35 bg-[#0B1F42]/5 hover:bg-[#0B1F42] hover:border-[#0B1F42] hover:text-white text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span>Modifica</span>
                                </button>
                              )}
                            </>
                          )}

                          {isOwnerAdmin && !rowMonthClosed && (
                            <button
                              type="button"
                              onClick={() => setOwnerDeleteTarget(sale)}
                              title="Riservato al titolare: elimina definitivamente questa scrittura"
                              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-red-300 bg-white hover:bg-[#B00014] hover:border-[#B00014] hover:text-white text-xs font-bold text-[#B00014] transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Elimina</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      )}

      {isOwnerAdmin && ownerDeleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-red-200 shadow-2xl w-full max-w-md p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-extrabold text-[#0B1F42]">
                Elimina Scrittura {ownerDeleteTarget.numeroContratto}
              </h3>
              <button
                type="button"
                onClick={() => setOwnerDeleteTarget(null)}
                className="p-1 text-slate-500 hover:text-[#B00014] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              Confermi la cancellazione definitiva della scrittura{' '}
              <strong className="font-mono">{ownerDeleteTarget.numeroContratto}</strong> (
              {ownerDeleteTarget.clienteNome})? Azione riservata esclusivamente al tuo account.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setOwnerDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="button"
                disabled={ownerDeleting}
                onClick={handleConfirmOwnerDeleteRow}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B00014] hover:bg-red-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{ownerDeleting ? 'Eliminazione...' : 'Conferma Eliminazione'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Screen Venduto Practice Modal OR Manual 2027 Liquidation Modal */}
      <BackOfficeFiPracticeModal
        sale={manualLiqModal ? null : selectedSale}
        manualLiquidazione={manualLiqModal}
        mode={mode === 'insidea' ? 'fatturato' : mode}
        isFiManager={isFiManager}
        userProfile={userProfile}
        catalog={catalog}
        monthClosedNotice={(() => {
          if (manualLiqModal?.editingSale) {
            const ym = manualLiqModal.editingSale.fiDataLiquidazione?.slice(0, 7) || '';
            if (ym && closedFatturatoSet.has(ym)) {
              return `Il mese ${formatBackOfficeMonthLabel(ym)} (Finanziamenti Fatturato) è CHIUSO: la pratica è in sola lettura. Solo Massimiliano Canaccini può riaprire il mese.`;
            }
          }
          if (!manualLiqModal && selectedSale) {
            const ym = selectedSale.meseCompetenza || '';
            if (ym && closedVendutoSet.has(ym)) {
              return `Il mese ${formatBackOfficeMonthLabel(ym)} (Finanziamenti Venduto) è CHIUSO: la pratica è in sola lettura. Solo Massimiliano Canaccini può riaprire il mese.`;
            }
          }
          return null;
        })()}
        onClose={() => {
          setSelectedSaleId(null);
          setManualLiqModal(null);
        }}
        onSaved={(msg) => setFeedbackMsg(msg)}
        onOpenTariffeImport={isFiManager ? openTariffeModal : undefined}
      />

      {/* Full-Screen Liquidation Validation Modal (for Venduto-registered financings) */}
      <BackOfficeFiLiquidazioneModal
        sale={selectedLiqSale}
        isFiManager={isFiManager}
        userProfile={userProfile}
        monthClosedNotice={(() => {
          if (
            selectedLiqSale?.fiLiquidazioneRegistrata &&
            selectedLiqSale.fiDataLiquidazione &&
            selectedLiqSale.fiDataLiquidazione.length >= 7
          ) {
            const ym = selectedLiqSale.fiDataLiquidazione.slice(0, 7);
            if (closedFatturatoSet.has(ym)) {
              return `Il mese ${formatBackOfficeMonthLabel(ym)} (Finanziamenti Fatturato) è CHIUSO: la liquidazione è bloccata in sola lettura. Solo Massimiliano Canaccini può riaprire il mese.`;
            }
          }
          return null;
        })()}
        existingInsideaPractice={
          selectedLiqSale ? insideaBySaleId[selectedLiqSale.id]?.[0] || null : null
        }
        onOpenInsideaActivation={(sale) => {
          setSelectedLiqSaleId(null);
          setInsideaModalCtx({ kind: 'from_sale', sale });
        }}
        onClose={() => setSelectedLiqSaleId(null)}
        onSaved={(msg) => setFeedbackMsg(msg)}
      />

      {/* Full-Screen Insidea Activation / Renewal / Manual Practice Modal */}
      <BackOfficeInsideaModal
        open={Boolean(insideaModalCtx)}
        context={insideaModalCtx}
        company={activeCompany}
        userProfile={userProfile}
        onClose={() => setInsideaModalCtx(null)}
        onSaved={({ protocollo, action }) =>
          setFeedbackMsg(
            action === 'created'
              ? `Attivazione Polizza Insidea registrata con successo · Protocollo ${protocollo}.`
              : `Pratica Insidea ${protocollo} aggiornata correttamente.`
          )
        }
      />

      {isOwnerAdmin && mode === 'venduto' && ownerEditSaleId && ownerEditDraft && (
        <BackOfficeSaleFormModal
          open={true}
          editingSaleId={ownerEditSaleId}
          draft={ownerEditDraft}
          setDraft={(updater) => {
            setOwnerEditDraft((prev) => {
              if (!prev) return prev;
              return typeof updater === 'function' ? updater(prev) : updater;
            });
          }}
          canEdit={true}
          userProfile={userProfile}
          catalog={catalog}
          staffList={staffList}
          saving={ownerEditSaving}
          deleting={ownerEditDeleting}
          formError={ownerEditError}
          confirmDeleteInModal={ownerEditConfirmDelete}
          setConfirmDeleteInModal={setOwnerEditConfirmDelete}
          onClose={handleCloseOwnerEdit}
          onSubmit={handleSubmitOwnerEdit}
          onDelete={handleDeleteFromOwnerEdit}
          formMode="venduto"
        />
      )}

      {isFiManager && (
        <BackOfficeFiTariffeImportModal
          open={tariffeImportOpen}
          company={activeCompany}
          catalog={catalog}
          userProfile={userProfile}
          initialTab={tariffeInitialTab}
          initialFinanziaria={tariffeInitialFinanziaria}
          onClose={() => setTariffeImportOpen(false)}
          onSaved={(msg) => setFeedbackMsg(msg)}
        />
      )}
    </div>
  );
};
