import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCheck2,
  Pencil,
  Plus,
  Printer,
  Receipt,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  printBackOfficeCampaignsRegistry,
  printBackOfficeSingleContract,
} from '../../services/backOfficePrintService';
import {
  BO_CAMPAIGN_MANAGEMENT_LABELS,
  BO_CAMPAIGN_STATUS_LABELS,
  BO_CAMPAIGN_TYPE_LABELS,
  BO_RIPIANAMENTO_SUMMARY_LABELS,
  BO_SALE_CHANNEL_LABELS,
  BO_SALE_COMPANY_META,
  MAX_CAMPAIGNS_PER_SALE,
  MAX_TRANCHES_PER_CAMPAIGN,
  canEditBackOfficeSaleForCompany,
  computeCampaignAmountFromInvoice,
  computeCampaignSummary,
  createEmptyCampaignItem,
  deleteBackOfficeSale,
  exportBackOfficeSalesToExcel,
  getAllowedBackOfficeSaleChannels,
  getAllowedBackOfficeSaleCompanies,
  getAutoImmatricolazioneLabel,
  getCampaignIncassiList,
  isAutoImmatricolazione,
  isBackOfficeOwnerAdmin,
  isContractReversed,
  isEligibleForCampaignsCollection,
  isManualImmatricolazione,
  isSoldKm0Contract,
  isStornoContract,
  matchesBackOfficeSaleSearch,
  subscribeBackOfficeSales,
  updateBackOfficeSaleCampaigns,
} from '../../services/backOfficeSalesService';
import type {
  BackOfficeCampaignCalcMode,
  BackOfficeCampaignManagementMode,
  BackOfficeCampaignPaymentItem,
  BackOfficeCampaignType,
  BackOfficeSaleCampaignItem,
  BackOfficeSaleCompany,
  BackOfficeSaleDoc,
  UserProfileDoc,
} from '../../types';
import { DealershipCompanyLogo } from '../BrandLogos';

interface BackOfficeCampaignsCollectionWorkspaceProps {
  userProfile: UserProfileDoc;
}

type CollectionViewFilter = 'DA_INCASSARE' | 'SALDATI' | 'TUTTI';
type CampaignManagementFilter = 'TUTTE' | 'AUTOMATICA' | 'A_RICHIESTA';

interface NewTrancheDraft {
  dataIncasso: string;
  importo: string;
  documentoFiscale: string;
  note: string;
}

function formatEuro(value: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

function formatDateIT(isoDate?: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '—';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

function createTrancheId(): string {
  return `tr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

export const BackOfficeCampaignsCollectionWorkspace: React.FC<
  BackOfficeCampaignsCollectionWorkspaceProps
> = ({ userProfile }) => {
  const allowedCompanies = useMemo(
    () => getAllowedBackOfficeSaleCompanies(userProfile),
    [userProfile]
  );
  const allowedChannels = useMemo(
    () => getAllowedBackOfficeSaleChannels(userProfile),
    [userProfile]
  );
  const [activeCompany, setActiveCompany] = useState<BackOfficeSaleCompany>(
    allowedCompanies[0] || 'PALMUCCI SPA'
  );
  const [sales, setSales] = useState<BackOfficeSaleDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Contract search / recall state
  const [recallInput, setRecallInput] = useState('');
  const [recallError, setRecallError] = useState<string | null>(null);
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);
  const [workingCampaigns, setWorkingCampaigns] = useState<BackOfficeSaleCampaignItem[]>([]);
  const [hasUnsavedMetaChanges, setHasUnsavedMetaChanges] = useState(false);

  // Per-campaign inline "Carica Incasso" form state
  const [openTrancheCampaignId, setOpenTrancheCampaignId] = useState<string | null>(null);
  const [trancheDraft, setTrancheDraft] = useState<NewTrancheDraft>({
    dataIncasso: new Date().toISOString().slice(0, 10),
    importo: '',
    documentoFiscale: '',
    note: '',
  });

  // Inline edit state for an already-recorded tranche
  const [editingTranche, setEditingTranche] = useState<{
    campaignId: string;
    trancheId: string;
  } | null>(null);
  const [editTrancheDraft, setEditTrancheDraft] = useState<NewTrancheDraft>({
    dataIncasso: '',
    importo: '',
    documentoFiscale: '',
    note: '',
  });

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  // Table filters
  const [viewFilter, setViewFilter] = useState<CollectionViewFilter>('DA_INCASSARE');
  const [managementFilter, setManagementFilter] = useState<CampaignManagementFilter>('TUTTE');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  useEffect(() => {
    if (allowedCompanies.length > 0 && !allowedCompanies.includes(activeCompany)) {
      setActiveCompany(allowedCompanies[0]);
    }
  }, [allowedCompanies, activeCompany]);

  useEffect(() => {
    if (!allowedCompanies.includes(activeCompany)) {
      setSales([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    setSelectedSaleId(null);
    setWorkingCampaigns([]);
    setRecallInput('');
    setRecallError(null);
    setOpenTrancheCampaignId(null);
    setEditingTranche(null);
    setHasUnsavedMetaChanges(false);
    const unsub = subscribeBackOfficeSales(
      activeCompany,
      (items) => {
        setSales(items);
        setLoading(false);
      },
      (err) => {
        setLoadError(err.message || 'Errore nel caricamento campagne e premi.');
        setLoading(false);
      }
    );
    return () => unsub();
  }, [activeCompany, allowedCompanies]);

  const canEditActiveCompany = canEditBackOfficeSaleForCompany(userProfile, activeCompany);
  const isOwnerAdmin = useMemo(() => isBackOfficeOwnerAdmin(userProfile), [userProfile]);
  const [ownerDeleteTarget, setOwnerDeleteTarget] = useState<BackOfficeSaleDoc | null>(null);
  const [ownerDeleting, setOwnerDeleting] = useState(false);
  const companyMeta = BO_SALE_COMPANY_META[activeCompany];

  const handleConfirmOwnerDelete = async () => {
    if (!ownerDeleteTarget || !isOwnerAdmin) return;
    setOwnerDeleting(true);
    setSaveError(null);
    try {
      await deleteBackOfficeSale(ownerDeleteTarget.id, ownerDeleteTarget.company, userProfile);
      if (selectedSaleId === ownerDeleteTarget.id) {
        setSelectedSaleId(null);
        setWorkingCampaigns([]);
      }
      setFeedbackMsg(
        `Scrittura ${ownerDeleteTarget.numeroContratto} eliminata definitivamente dal database.`
      );
      setOwnerDeleteTarget(null);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Errore durante l’eliminazione definitiva.'
      );
      setOwnerDeleteTarget(null);
    } finally {
      setOwnerDeleting(false);
    }
  };

  // Exclude storni negativi, reversed contracts, Usato sales, and sold KM0 contracts
  // (keeps Nuovo contracts and KM0/Demo auto-registrations)
  const activeSales = useMemo(
    () =>
      sales.filter(
        (s) =>
          isEligibleForCampaignsCollection(s) &&
          (!allowedChannels || allowedChannels.includes(s.canaleVendita))
      ),
    [sales, allowedChannels]
  );

  const selectedSale = useMemo(
    () => activeSales.find((s) => s.id === selectedSaleId) || null,
    [activeSales, selectedSaleId]
  );

  // Keep workingCampaigns synced when Firestore pushes updates (if no local unsaved meta edits)
  useEffect(() => {
    if (selectedSale && !hasUnsavedMetaChanges) {
      setWorkingCampaigns(
        selectedSale.campagne.map((c) => ({
          ...c,
          incassi: getCampaignIncassiList(c),
        }))
      );
    }
  }, [selectedSale, hasUnsavedMetaChanges]);

  const recallSuggestions = useMemo(() => {
    if (!recallInput.trim()) return [];
    return activeSales
      .filter((s) => matchesBackOfficeSaleSearch(s, recallInput))
      .slice(0, 8);
  }, [activeSales, recallInput]);

  const handleSelectSale = (sale: BackOfficeSaleDoc, shouldScroll = true) => {
    setSelectedSaleId(sale.id);
    setWorkingCampaigns(
      sale.campagne.map((c) => ({
        ...c,
        incassi: getCampaignIncassiList(c),
      }))
    );
    setHasUnsavedMetaChanges(false);
    setRecallInput(sale.numeroContratto);
    setRecallError(null);
    setSaveError(null);
    setOpenTrancheCampaignId(null);
    setEditingTranche(null);
    if (shouldScroll) {
      window.setTimeout(() => {
        panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    }
  };

  const handleRecallByNumber = (e: React.FormEvent) => {
    e.preventDefault();
    setRecallError(null);
    const needle = recallInput.trim().toUpperCase();
    if (!needle) {
      setRecallError('Inserisci il numero di contratto da cercare (es. 2026VNFI0001).');
      return;
    }

    const exact = activeSales.find((s) => s.numeroContratto.trim().toUpperCase() === needle);
    if (exact) {
      handleSelectSale(exact, false);
      return;
    }

    const partial = activeSales.filter((s) => matchesBackOfficeSaleSearch(s, recallInput));
    if (partial.length === 1) {
      handleSelectSale(partial[0], false);
      return;
    }
    if (partial.length > 1) {
      setRecallError(
        `Trovati ${partial.length} contratti per "${needle}": seleziona quello desiderato dall'elenco.`
      );
      return;
    }

    const excludedMatch = sales.find(
      (s) =>
        !isStornoContract(s) &&
        !isContractReversed(s) &&
        (s.canaleVendita === 'USATO' || isSoldKm0Contract(s)) &&
        s.numeroContratto.trim().toUpperCase() === needle
    );
    if (excludedMatch) {
      setRecallError(
        excludedMatch.canaleVendita === 'USATO'
          ? `Il contratto ${excludedMatch.numeroContratto} è una vendita Usato: sui veicoli Usato non sono previste campagne o ripianamenti.`
          : `Il contratto ${excludedMatch.numeroContratto} è una vendita Km Zero: le campagne vanno incassate sulla relativa pratica di auto-immatricolazione KM0.`
      );
      return;
    }

    setRecallError(
      `Nessun contratto attivo trovato per "${needle}" in ${companyMeta.shortLabel}.`
    );
  };

  const persistCampaigns = async (
    nextList: BackOfficeSaleCampaignItem[],
    successText: string
  ) => {
    if (!selectedSale || !canEditActiveCompany) return;
    setSaving(true);
    setSaveError(null);
    setFeedbackMsg(null);
    try {
      await updateBackOfficeSaleCampaigns(selectedSale, nextList, userProfile);
      setHasUnsavedMetaChanges(false);
      setFeedbackMsg(successText);
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : 'Errore nel salvataggio incassi campagne/premi.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAddNewCampaignOrPrize = () => {
    if (!canEditActiveCompany || workingCampaigns.length >= MAX_CAMPAIGNS_PER_SALE) return;
    const item: BackOfficeSaleCampaignItem = {
      ...createEmptyCampaignItem(),
      incassi: [],
    };
    setWorkingCampaigns((prev) => [...prev, item]);
    setHasUnsavedMetaChanges(true);
  };

  const handleUpdateCampaignField = (
    campaignId: string,
    patch: Partial<BackOfficeSaleCampaignItem>
  ) => {
    const invoiceBase = selectedSale?.importoFatturaAcquisto ?? 0;
    setWorkingCampaigns((prev) =>
      prev.map((c) => {
        if (c.id !== campaignId) return c;
        const next: BackOfficeSaleCampaignItem = { ...c, ...patch };
        if (next.modalitaCalcolo === 'PERCENTUALE') {
          next.importoAtteso = computeCampaignAmountFromInvoice(
            invoiceBase,
            next.percentualeSuFattura ?? 0
          );
        }
        return next;
      })
    );
    setHasUnsavedMetaChanges(true);
  };

  const handleRemoveCampaign = async (campaignId: string) => {
    const nextList = workingCampaigns.filter((c) => c.id !== campaignId);
    setWorkingCampaigns(nextList);
    await persistCampaigns(nextList, 'Voce campagna/premio rimossa dal contratto.');
  };

  const handleOpenAddTranche = (campaign: BackOfficeSaleCampaignItem) => {
    const tranches = getCampaignIncassiList(campaign);
    const alreadyCollected = tranches.reduce((acc, t) => acc + (Number(t.importo) || 0), 0);
    const residuo = Math.max(
      0,
      Math.round(((Number(campaign.importoAtteso) || 0) - alreadyCollected) * 100) / 100
    );
    setEditingTranche(null);
    setOpenTrancheCampaignId(campaign.id);
    setTrancheDraft({
      dataIncasso: new Date().toISOString().slice(0, 10),
      importo: residuo > 0 ? String(residuo) : '',
      documentoFiscale: '',
      note: '',
    });
    setSaveError(null);
  };

  const handleConfirmAddTranche = async (campaignId: string) => {
    const parsedImporto = parseFloat(trancheDraft.importo.replace(',', '.'));
    if (!Number.isFinite(parsedImporto) || parsedImporto <= 0) {
      setSaveError('Inserisci un importo incassato maggiore di zero.');
      return;
    }

    const newEntry: BackOfficeCampaignPaymentItem = {
      id: createTrancheId(),
      dataIncasso: trancheDraft.dataIncasso || new Date().toISOString().slice(0, 10),
      importo: Math.round(parsedImporto * 100) / 100,
      documentoFiscale: trancheDraft.documentoFiscale.trim(),
      note: trancheDraft.note.trim(),
    };

    const nextList = workingCampaigns.map((c) => {
      if (c.id !== campaignId) return c;
      const existingTranches = getCampaignIncassiList(c);
      if (existingTranches.length >= MAX_TRANCHES_PER_CAMPAIGN) return c;
      const updatedTranches = [...existingTranches, newEntry];
      const totalCollected =
        Math.round(updatedTranches.reduce((acc, t) => acc + t.importo, 0) * 100) / 100;
      const atteso = Number(c.importoAtteso) || 0;
      const nextStato =
        atteso <= 0 || totalCollected >= atteso ? ('INCASSATA' as const) : ('PARZIALE' as const);
      return {
        ...c,
        incassi: updatedTranches,
        importoIncassato: totalCollected,
        dataIncasso: newEntry.dataIncasso,
        riferimentoNotaCredito: updatedTranches
          .map((t) => t.documentoFiscale)
          .filter(Boolean)
          .join(' · ')
          .slice(0, 140),
        stato: nextStato,
      };
    });

    setWorkingCampaigns(nextList);
    setOpenTrancheCampaignId(null);
    await persistCampaigns(
      nextList,
      `Incasso di ${formatEuro(newEntry.importo)} registrato sul contratto ${selectedSale?.numeroContratto || ''}.`
    );
  };

  const handleOpenEditTranche = (
    campaignId: string,
    tranche: BackOfficeCampaignPaymentItem
  ) => {
    setOpenTrancheCampaignId(null);
    setEditingTranche({ campaignId, trancheId: tranche.id });
    setEditTrancheDraft({
      dataIncasso: tranche.dataIncasso || new Date().toISOString().slice(0, 10),
      importo: String(tranche.importo ?? ''),
      documentoFiscale: tranche.documentoFiscale || '',
      note: tranche.note || '',
    });
    setSaveError(null);
  };

  const handleConfirmEditTranche = async (campaignId: string, trancheId: string) => {
    const parsedImporto = parseFloat(editTrancheDraft.importo.replace(',', '.'));
    if (!Number.isFinite(parsedImporto) || parsedImporto <= 0) {
      setSaveError('Inserisci un importo incassato maggiore di zero.');
      return;
    }

    const updatedAmount = Math.round(parsedImporto * 100) / 100;
    const updatedDate = editTrancheDraft.dataIncasso || new Date().toISOString().slice(0, 10);

    const nextList = workingCampaigns.map((c) => {
      if (c.id !== campaignId) return c;
      const updatedTranches = getCampaignIncassiList(c).map((t) =>
        t.id === trancheId
          ? {
              ...t,
              dataIncasso: updatedDate,
              importo: updatedAmount,
              documentoFiscale: editTrancheDraft.documentoFiscale.trim(),
              note: editTrancheDraft.note.trim(),
            }
          : t
      );
      const totalCollected =
        Math.round(updatedTranches.reduce((acc, t) => acc + t.importo, 0) * 100) / 100;
      const atteso = Number(c.importoAtteso) || 0;
      const nextStato =
        totalCollected === 0
          ? ('DA_RICHIEDERE' as const)
          : atteso <= 0 || totalCollected >= atteso
            ? ('INCASSATA' as const)
            : ('PARZIALE' as const);
      return {
        ...c,
        incassi: updatedTranches,
        importoIncassato: totalCollected,
        dataIncasso: updatedTranches[updatedTranches.length - 1]?.dataIncasso || updatedDate,
        riferimentoNotaCredito: updatedTranches
          .map((t) => t.documentoFiscale)
          .filter(Boolean)
          .join(' · ')
          .slice(0, 140),
        stato: nextStato,
      };
    });

    setWorkingCampaigns(nextList);
    setEditingTranche(null);
    await persistCampaigns(
      nextList,
      `Incasso aggiornato a ${formatEuro(updatedAmount)} e residuo ricalcolato sul contratto ${selectedSale?.numeroContratto || ''}.`
    );
  };

  const handleRemoveTranche = async (campaignId: string, trancheId: string) => {
    if (editingTranche?.campaignId === campaignId && editingTranche?.trancheId === trancheId) {
      setEditingTranche(null);
    }
    const nextList = workingCampaigns.map((c) => {
      if (c.id !== campaignId) return c;
      const updatedTranches = getCampaignIncassiList(c).filter((t) => t.id !== trancheId);
      const totalCollected =
        Math.round(updatedTranches.reduce((acc, t) => acc + t.importo, 0) * 100) / 100;
      const atteso = Number(c.importoAtteso) || 0;
      const nextStato =
        totalCollected === 0
          ? ('DA_RICHIEDERE' as const)
          : atteso <= 0 || totalCollected >= atteso
            ? ('INCASSATA' as const)
            : ('PARZIALE' as const);
      return {
        ...c,
        incassi: updatedTranches,
        importoIncassato: totalCollected,
        dataIncasso: updatedTranches[updatedTranches.length - 1]?.dataIncasso || '',
        riferimentoNotaCredito: updatedTranches
          .map((t) => t.documentoFiscale)
          .filter(Boolean)
          .join(' · ')
          .slice(0, 140),
        stato: nextStato,
      };
    });

    setWorkingCampaigns(nextList);
    await persistCampaigns(nextList, 'Tranche di incasso rimossa e totali ricalcolati.');
  };

  const workingSummary = useMemo(
    () => computeCampaignSummary(workingCampaigns),
    [workingCampaigns]
  );

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const s of activeSales) {
      if (s.meseCompetenza) set.add(s.meseCompetenza);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [activeSales]);

  const kpis = useMemo(() => {
    let previstoTot = 0;
    let incassatoTot = 0;
    let residuoTot = 0;
    let contrattiAperti = 0;
    let contrattiSaldati = 0;

    for (const s of activeSales) {
      previstoTot += s.totaleCampagneAtteso || 0;
      incassatoTot += s.totaleCampagneIncassato || 0;
      residuoTot += s.totaleRipianamentoResiduo || 0;
      if ((s.totaleRipianamentoResiduo || 0) > 0) contrattiAperti += 1;
      else if (s.campagne.length > 0) contrattiSaldati += 1;
    }

    return { previstoTot, incassatoTot, residuoTot, contrattiAperti, contrattiSaldati };
  }, [activeSales]);

  const filteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return activeSales.filter((s) => {
      const hasOpen = (s.totaleRipianamentoResiduo || 0) > 0;
      const isSettled = s.campagne.length > 0 && !hasOpen;
      if (viewFilter === 'DA_INCASSARE' && !hasOpen) return false;
      if (viewFilter === 'SALDATI' && !isSettled) return false;

      if (managementFilter !== 'TUTTE') {
        const hasMatchingMode = s.campagne.some((c) => {
          const mode: BackOfficeCampaignManagementMode =
            c.modalitaGestione === 'AUTOMATICA' ? 'AUTOMATICA' : 'A_RICHIESTA';
          return mode === managementFilter;
        });
        if (!hasMatchingMode) return false;
      }

      if (monthFilter !== 'ALL' && s.meseCompetenza !== monthFilter) return false;

      if (!q) return true;
      if (matchesBackOfficeSaleSearch(s, searchQuery)) return true;
      const cmpText = s.campagne
        .map((c) => {
          const trancheDocs = getCampaignIncassiList(c)
            .map((t) => `${t.documentoFiscale} ${t.note}`)
            .join(' ');
          const modeLabel =
            BO_CAMPAIGN_MANAGEMENT_LABELS[
              c.modalitaGestione === 'AUTOMATICA' ? 'AUTOMATICA' : 'A_RICHIESTA'
            ];
          return `${c.codiceCampagna} ${c.descrizione} ${modeLabel} ${c.riferimentoNotaCredito} ${trancheDocs}`;
        })
        .join(' ');

      return [
        getAutoImmatricolazioneLabel(s),
        isManualImmatricolazione(s) ? 'Immatricolato Manuale Fuori Venduto' : '',
        cmpText,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [activeSales, viewFilter, managementFilter, monthFilter, searchQuery]);

  return (
    <div className="max-w-[1640px] mx-auto space-y-5">
      {/* Header & Company Switcher */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-slate-500">
              1° Gestione Contratti Back Office <span aria-hidden="true">/</span> c) Incasso
              Campagne e Premi
              <span aria-hidden="true"> · </span>
              {canEditActiveCompany ? 'Operatività completa' : 'Solo visione'}
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight">
              Incasso Campagne e Premi — {companyMeta.shortLabel}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
              Cerca il contratto per numero, cliente o targa e carica — anche in più tranche — gli
              incassi delle campagne Casa Madre, ripianamenti e premi con dettaglio del documento
              fiscale e calcolo automatico dei residui (ratei e risconti).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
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

            <button
              type="button"
              onClick={() =>
                printBackOfficeCampaignsRegistry(
                  activeCompany,
                  filteredSales,
                  `Filtro: ${viewFilter === 'TUTTI' ? 'Tutti' : viewFilter === 'DA_INCASSARE' ? 'Da Incassare / Parziali' : 'Saldati'}${monthFilter !== 'ALL' ? ` · Mese ${monthFilter}` : ''}${searchQuery.trim() ? ` · Ricerca "${searchQuery.trim()}"` : ''}`,
                  userProfile.displayName || userProfile.email
                )
              }
              disabled={filteredSales.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-[#0B1F42]" />
              <span>Stampa</span>
            </button>

            <button
              type="button"
              onClick={() => exportBackOfficeSalesToExcel(activeCompany, filteredSales)}
              disabled={filteredSales.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Esporta Excel</span>
            </button>
          </div>
        </div>

        {/* 4-Card Interactive Clickable KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5 pt-5 border-t border-slate-100">
          {(
            [
              {
                id: 'previsti',
                target: 'TUTTI' as CollectionViewFilter,
                title: 'Campagne & Premi Previsti',
                valueNode: formatEuro(kpis.previstoTot),
                subtitle: 'Tutti i contratti con campagne',
                baseCls: 'bg-white border-slate-200/90 hover:border-[#0B1F42]/50',
                activeCls: 'bg-slate-100/90 border-[#0B1F42] ring-2 ring-[#0B1F42]/20 shadow-sm',
                titleCls: 'text-slate-600',
                valueCls: 'text-[#0B1F42]',
                subCls: 'text-slate-500',
              },
              {
                id: 'incassato',
                target: 'SALDATI' as CollectionViewFilter,
                title: 'Totale Incassato',
                valueNode: formatEuro(kpis.incassatoTot),
                subtitle: `Contratti saldati (${kpis.contrattiSaldati})`,
                baseCls: 'bg-white border-emerald-200 hover:border-emerald-400',
                activeCls: 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-400/30 shadow-sm',
                titleCls: 'text-emerald-800',
                valueCls: 'text-emerald-700',
                subCls: 'text-emerald-700/80',
              },
              {
                id: 'residuo',
                target: 'DA_INCASSARE' as CollectionViewFilter,
                title: 'Da Incassare (Ratei/Risconti)',
                valueNode: formatEuro(kpis.residuoTot),
                subtitle: 'Contratti con residuo aperto',
                baseCls: 'bg-white border-red-200 hover:border-[#B00014]/60',
                activeCls: 'bg-red-50 border-[#B00014] ring-2 ring-[#B00014]/25 shadow-sm',
                titleCls: 'text-[#B00014]',
                valueCls: kpis.residuoTot > 0 ? 'text-[#B00014]' : 'text-emerald-700',
                subCls: 'text-red-700/80',
              },
              {
                id: 'aperti',
                target: 'DA_INCASSARE' as CollectionViewFilter,
                title: 'Contratti con Incasso Aperto',
                valueNode: (
                  <>
                    {kpis.contrattiAperti}
                    <span className="text-xs font-sans font-semibold text-slate-500 ml-1.5">
                      ({kpis.contrattiSaldati} saldati)
                    </span>
                  </>
                ),
                subtitle: 'Da incassare o parziali',
                baseCls: 'bg-white border-amber-200 hover:border-amber-400',
                activeCls: 'bg-amber-50 border-amber-500 ring-2 ring-amber-400/30 shadow-sm',
                titleCls: 'text-amber-800',
                valueCls: 'text-amber-700',
                subCls: 'text-amber-700/80',
              },
            ] as const
          ).map((card) => {
            const isActive = viewFilter === card.target;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => {
                  setViewFilter((prev) =>
                    card.target === 'TUTTI'
                      ? 'TUTTI'
                      : prev === card.target
                        ? 'TUTTI'
                        : card.target
                  );
                  window.setTimeout(() => {
                    document
                      .getElementById('bo-campaigns-registry-table')
                      ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                  }, 40);
                }}
                aria-pressed={isActive}
                className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                  isActive ? card.activeCls : card.baseCls
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-[11px] font-bold uppercase tracking-wider ${card.titleCls}`}
                  >
                    {card.title}
                  </span>
                  {isActive && card.target !== 'TUTTI' && (
                    <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#0B1F42] text-white shrink-0">
                      Attivo
                    </span>
                  )}
                </div>
                <div className={`font-mono tabular-nums text-xl font-extrabold mt-1 ${card.valueCls}`}>
                  {card.valueNode}
                </div>
                <div className={`text-[11px] mt-0.5 ${card.subCls}`}>
                  {isActive && card.target !== 'TUTTI'
                    ? 'Clicca di nuovo per mostrare tutti'
                    : card.subtitle}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Contract Search & Multi-Tranche Collection Panel */}
      <section
        ref={panelRef}
        className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4"
      >
        <form onSubmit={handleRecallByNumber} className="space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1">
              <label className="block text-xs font-display font-extrabold text-[#0B1F42] mb-1.5">
                Cerca Contratto per Caricare Incasso Campagne e Premi
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={recallInput}
                  onChange={(e) => {
                    setRecallInput(e.target.value.toUpperCase());
                    setRecallError(null);
                  }}
                  placeholder="Cerca n° contratto, cognome/nome, telaio, targa, cod. fiscale, P.IVA o codice campagna..."
                  className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-300 bg-white font-mono text-sm font-bold uppercase text-[#0B1F42] placeholder:font-sans placeholder:normal-case placeholder:font-normal focus:outline-none focus:border-[#0B1F42]"
                />
                {recallInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setRecallInput('');
                      setRecallError(null);
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-bold transition-colors cursor-pointer shrink-0"
            >
              <Receipt className="w-4 h-4" />
              <span>Apri Contratto</span>
            </button>
          </div>

          {/* Instant Suggestions */}
          {recallInput.trim().length > 0 &&
            recallSuggestions.length > 0 &&
            (!selectedSale ||
              selectedSale.numeroContratto.toUpperCase() !== recallInput.trim().toUpperCase()) && (
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 bg-slate-50/70 overflow-hidden">
                {recallSuggestions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelectSale(s, false)}
                    className="w-full px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-white transition-colors cursor-pointer text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-extrabold text-[#0B1F42]">
                        {s.numeroContratto}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-semibold text-slate-900">{s.clienteNome}</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-600">
                        {s.marca} {s.modello}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] tabular-nums">
                      <span className="text-slate-500">
                        Prev {formatEuro(s.totaleCampagneAtteso || 0)}
                      </span>
                      <span className="text-slate-300 mx-1.5">·</span>
                      <span
                        className={
                          (s.totaleRipianamentoResiduo || 0) > 0
                            ? 'font-bold text-[#B00014]'
                            : 'font-bold text-emerald-700'
                        }
                      >
                        Res {formatEuro(s.totaleRipianamentoResiduo || 0)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}

          {recallError && (
            <div className="bg-red-50 border border-red-200 text-[#B00014] rounded-xl px-4 py-2.5 text-xs font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{recallError}</span>
            </div>
          )}
        </form>

        {/* Feedback & Error Banners */}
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

        {saveError && (
          <div className="bg-red-50 border border-red-200 text-[#B00014] rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{saveError}</span>
          </div>
        )}

        {/* Recalled Contract Campaigns & Multi-Tranche Collections Editor */}
        {selectedSale && (
          <div className="border border-slate-300 rounded-2xl overflow-hidden bg-white">
            {/* Dark Header Strip */}
            <div className="bg-[#0B1F42] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                  <span className="font-mono text-sm font-extrabold text-white">
                    {selectedSale.numeroContratto}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Data {formatDateIT(selectedSale.dataContratto)}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {isAutoImmatricolazione(selectedSale)
                      ? getAutoImmatricolazioneLabel(selectedSale)
                      : isManualImmatricolazione(selectedSale)
                        ? 'Immatricolato Manuale (Fuori Venduto)'
                        : BO_SALE_CHANNEL_LABELS[selectedSale.canaleVendita]}
                  </span>
                  {selectedSale.targa && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-bold text-emerald-300">
                        Targa {selectedSale.targa}
                      </span>
                    </>
                  )}
                  {selectedSale.numeroCcf && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-200">
                        CCF {selectedSale.numeroCcf}
                      </span>
                    </>
                  )}
                </div>
                <div className="text-sm font-bold text-white">
                  {selectedSale.clienteNome}{' '}
                  <span className="font-normal text-slate-300">
                    — {selectedSale.marca} {selectedSale.modello}
                    {selectedSale.allestimento ? ` ${selectedSale.allestimento}` : ''}
                  </span>
                </div>
                <div className="text-[11px] text-slate-300">
                  Venditore: <strong className="text-white">{selectedSale.venditoreNome}</strong>
                  {selectedSale.telaio ? (
                    <>
                      <span aria-hidden="true"> · </span>
                      Telaio: <strong className="font-mono text-white">{selectedSale.telaio}</strong>
                    </>
                  ) : null}
                  {(selectedSale.importoFatturaAcquisto ?? 0) > 0 ? (
                    <>
                      <span aria-hidden="true"> · </span>
                      Fattura Acquisto:{' '}
                      <strong className="font-mono text-emerald-300">
                        {formatEuro(selectedSale.importoFatturaAcquisto ?? 0)}
                      </strong>
                    </>
                  ) : null}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    printBackOfficeSingleContract(
                      { ...selectedSale, campagne: workingCampaigns },
                      userProfile.displayName || userProfile.email,
                      '1° Gestione Contratti Back Office · c) Incasso Campagne e Premi'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-[#0B1F42] hover:bg-slate-100 text-xs font-bold transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Stampa Scheda</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSaleId(null);
                    setWorkingCampaigns([]);
                    setHasUnsavedMetaChanges(false);
                    setOpenTrancheCampaignId(null);
                    setEditingTranche(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Chiudi Contratto</span>
                </button>
              </div>
            </div>

            <div className="p-5 space-y-5">
              {/* Contract Summary Bar */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
                  <div className="text-[11px] text-slate-500">Previsto Totale Contratto</div>
                  <div className="font-mono tabular-nums text-lg font-extrabold text-[#0B1F42] mt-0.5">
                    {formatEuro(workingSummary.totaleCampagneAtteso)}
                  </div>
                </div>
                <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl px-4 py-3">
                  <div className="text-[11px] text-emerald-800">Incassato Cumulato</div>
                  <div className="font-mono tabular-nums text-lg font-extrabold text-emerald-700 mt-0.5">
                    {formatEuro(workingSummary.totaleCampagneIncassato)}
                  </div>
                </div>
                <div
                  className={`border rounded-xl px-4 py-3 ${
                    workingSummary.totaleRipianamentoResiduo > 0
                      ? 'bg-red-50/70 border-red-200'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="text-[11px] text-slate-600">
                    Residuo da Incassare (Ratei/Risconti)
                  </div>
                  <div
                    className={`font-mono tabular-nums text-lg font-extrabold mt-0.5 ${
                      workingSummary.totaleRipianamentoResiduo > 0
                        ? 'text-[#B00014]'
                        : 'text-emerald-700'
                    }`}
                  >
                    {formatEuro(workingSummary.totaleRipianamentoResiduo)}
                  </div>
                </div>
              </div>

              {/* Action Header */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-sm font-extrabold text-[#0B1F42]">
                    Elenco Campagne &amp; Premi sul Contratto ({workingCampaigns.length})
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Puoi caricare uno o più incassi parziali/successivi su ogni campagna o premio.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {canEditActiveCompany && hasUnsavedMetaChanges && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        persistCampaigns(
                          workingCampaigns,
                          `Modifiche campagne/premi salvate sul contratto ${selectedSale.numeroContratto}.`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#B00014] hover:bg-red-800 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{saving ? 'Salvataggio...' : 'Salva Modifiche Campagne'}</span>
                    </button>
                  )}

                  {canEditActiveCompany && workingCampaigns.length < MAX_CAMPAIGNS_PER_SALE && (
                    <button
                      type="button"
                      onClick={handleAddNewCampaignOrPrize}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#0B1F42] text-[#0B1F42] hover:bg-[#0B1F42] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Aggiungi Campagna / Premio</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Campaign / Prize Cards */}
              {workingCampaigns.length === 0 ? (
                <div className="border border-dashed border-slate-200 rounded-xl px-4 py-6 text-center text-xs text-slate-500">
                  Nessuna campagna o premio ancora presente su questo contratto. Premi{' '}
                  <strong>Aggiungi Campagna / Premio</strong> per inserirne uno e registrare gli
                  incassi.
                </div>
              ) : (
                <div className="space-y-4">
                  {workingCampaigns.map((c, idx) => {
                    const tranches = getCampaignIncassiList(c);
                    const totalIncassato =
                      Math.round(
                        tranches.reduce((acc, t) => acc + (Number(t.importo) || 0), 0) * 100
                      ) / 100;
                    const residuo = Math.max(
                      0,
                      Math.round(((Number(c.importoAtteso) || 0) - totalIncassato) * 100) / 100
                    );
                    const isAddingTranche = openTrancheCampaignId === c.id;

                    return (
                      <div
                        key={c.id}
                        className="border border-slate-200 rounded-xl bg-slate-50/60 overflow-hidden"
                      >
                        {/* Campaign Header & Metadata */}
                        <div className="p-4 space-y-3 bg-white border-b border-slate-200">
                          {(() => {
                            const gestione: BackOfficeCampaignManagementMode =
                              c.modalitaGestione === 'AUTOMATICA' ? 'AUTOMATICA' : 'A_RICHIESTA';
                            const calcMode: BackOfficeCampaignCalcMode =
                              c.modalitaCalcolo === 'PERCENTUALE' ? 'PERCENTUALE' : 'IMPORTO_FISSO';
                            const invoiceBase = selectedSale.importoFatturaAcquisto ?? 0;
                            const computedFromPct =
                              calcMode === 'PERCENTUALE'
                                ? computeCampaignAmountFromInvoice(
                                    invoiceBase,
                                    c.percentualeSuFattura ?? 0
                                  )
                                : Number(c.importoAtteso) || 0;

                            return (
                              <>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-mono text-xs font-extrabold text-[#0B1F42]">
                                      #{idx + 1} · {c.codiceCampagna || 'SENZA CODICE'}
                                    </span>
                                    <span className="text-xs font-semibold text-slate-500">
                                      {BO_CAMPAIGN_TYPE_LABELS[c.tipologia]}
                                    </span>
                                    <div
                                      className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200"
                                      role="group"
                                      aria-label="Modalità gestione campagna"
                                    >
                                      {(
                                        [
                                          'AUTOMATICA',
                                          'A_RICHIESTA',
                                        ] as BackOfficeCampaignManagementMode[]
                                      ).map((mode) => {
                                        const active = gestione === mode;
                                        return (
                                          <button
                                            key={mode}
                                            type="button"
                                            disabled={!canEditActiveCompany}
                                            onClick={() =>
                                              handleUpdateCampaignField(c.id, {
                                                modalitaGestione: mode,
                                              })
                                            }
                                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                                              active
                                                ? mode === 'AUTOMATICA'
                                                  ? 'bg-emerald-700 text-white'
                                                  : 'bg-[#0B1F42] text-white'
                                                : 'text-slate-600 hover:text-[#0B1F42]'
                                            }`}
                                          >
                                            {BO_CAMPAIGN_MANAGEMENT_LABELS[mode]}
                                          </button>
                                        );
                                      })}
                                    </div>

                                    <div
                                      className="inline-flex items-center p-0.5 bg-slate-100 rounded-lg border border-slate-200"
                                      role="group"
                                      aria-label="Modalità calcolo campagna"
                                    >
                                      <button
                                        type="button"
                                        disabled={!canEditActiveCompany}
                                        onClick={() =>
                                          handleUpdateCampaignField(c.id, {
                                            modalitaCalcolo: 'IMPORTO_FISSO',
                                            percentualeSuFattura: 0,
                                          })
                                        }
                                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                                          calcMode === 'IMPORTO_FISSO'
                                            ? 'bg-[#0B1F42] text-white'
                                            : 'text-slate-600 hover:text-[#0B1F42]'
                                        }`}
                                      >
                                        € Fisso
                                      </button>
                                      <button
                                        type="button"
                                        disabled={!canEditActiveCompany}
                                        onClick={() =>
                                          handleUpdateCampaignField(c.id, {
                                            modalitaCalcolo: 'PERCENTUALE',
                                            percentualeSuFattura: c.percentualeSuFattura || 0,
                                          })
                                        }
                                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                                          calcMode === 'PERCENTUALE'
                                            ? 'bg-[#B00014] text-white'
                                            : 'text-slate-600 hover:text-[#0B1F42]'
                                        }`}
                                      >
                                        % Fatt. Acq.
                                      </button>
                                    </div>

                                    <span
                                      className={`text-[11px] font-bold ${
                                        residuo === 0 && totalIncassato > 0
                                          ? 'text-emerald-700'
                                          : totalIncassato > 0
                                            ? 'text-amber-700'
                                            : 'text-slate-500'
                                      }`}
                                    >
                                      [{BO_CAMPAIGN_STATUS_LABELS[c.stato]}]
                                    </span>
                                  </div>

                                  {canEditActiveCompany && (
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveCampaign(c.id)}
                                      className="inline-flex items-center gap-1 text-[11px] font-bold text-[#B00014] hover:underline cursor-pointer"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      <span>Rimuovi</span>
                                    </button>
                                  )}
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                                  <div>
                                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                      Tipo Campagna / Premio
                                    </label>
                                    <select
                                      disabled={!canEditActiveCompany}
                                      value={c.tipologia}
                                      onChange={(e) =>
                                        handleUpdateCampaignField(c.id, {
                                          tipologia: e.target.value as BackOfficeCampaignType,
                                        })
                                      }
                                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#0B1F42]"
                                    >
                                      {(
                                        Object.keys(
                                          BO_CAMPAIGN_TYPE_LABELS
                                        ) as BackOfficeCampaignType[]
                                      ).map((tp) => (
                                        <option key={tp} value={tp}>
                                          {BO_CAMPAIGN_TYPE_LABELS[tp]}
                                        </option>
                                      ))}
                                    </select>
                                  </div>

                                  <div>
                                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                      Codice Campagna / Premio
                                    </label>
                                    <input
                                      type="text"
                                      disabled={!canEditActiveCompany}
                                      value={c.codiceCampagna}
                                      onChange={(e) =>
                                        handleUpdateCampaignField(c.id, {
                                          codiceCampagna: e.target.value.toUpperCase(),
                                        })
                                      }
                                      placeholder="es. CM-2026-04 / PREMIO-Q4"
                                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs uppercase text-[#0B1F42]"
                                    />
                                  </div>

                                  <div>
                                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                      Descrizione
                                    </label>
                                    <input
                                      type="text"
                                      disabled={!canEditActiveCompany}
                                      value={c.descrizione}
                                      onChange={(e) =>
                                        handleUpdateCampaignField(c.id, {
                                          descrizione: e.target.value,
                                        })
                                      }
                                      placeholder="es. Campagna Stellantis / Premio Trimestrale"
                                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-[#0B1F42]"
                                    />
                                  </div>

                                  {calcMode === 'PERCENTUALE' ? (
                                    <div>
                                      <label className="block text-[10px] font-bold uppercase text-[#B00014] mb-1">
                                        % su Fattura Acquisto
                                      </label>
                                      <div className="flex items-center gap-1.5">
                                        <div className="relative flex-1">
                                          <input
                                            type="number"
                                            min={0}
                                            max={100}
                                            step="0.01"
                                            disabled={!canEditActiveCompany}
                                            value={c.percentualeSuFattura || ''}
                                            onChange={(e) =>
                                              handleUpdateCampaignField(c.id, {
                                                percentualeSuFattura:
                                                  parseFloat(e.target.value) || 0,
                                              })
                                            }
                                            placeholder="0.00"
                                            className="w-full pl-2 pr-5 py-1.5 rounded-lg border border-[#B00014]/50 bg-white font-mono text-xs text-right font-bold text-[#0B1F42]"
                                          />
                                          <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-500">
                                            %
                                          </span>
                                        </div>
                                        <span className="font-mono text-xs font-extrabold text-[#0B1F42] whitespace-nowrap tabular-nums">
                                          = {formatEuro(computedFromPct)}
                                        </span>
                                      </div>
                                      {invoiceBase <= 0 && (
                                        <p className="text-[10px] font-semibold text-amber-700 mt-1">
                                          Fattura Acquisto non inserita in Sez. 05 (Venduto).
                                        </p>
                                      )}
                                    </div>
                                  ) : (
                                    <div>
                                      <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                        Importo Previsto (€)
                                      </label>
                                      <input
                                        type="number"
                                        min={0}
                                        step="0.01"
                                        disabled={!canEditActiveCompany}
                                        value={c.importoAtteso || ''}
                                        onChange={(e) =>
                                          handleUpdateCampaignField(c.id, {
                                            importoAtteso: parseFloat(e.target.value) || 0,
                                          })
                                        }
                                        placeholder="0.00"
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs text-right font-bold text-[#0B1F42]"
                                      />
                                    </div>
                                  )}

                                  <div>
                                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                      Incassato / Residuo
                                    </label>
                                    <div className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 font-mono text-xs flex items-center justify-between gap-2 tabular-nums">
                                      <span className="font-bold text-emerald-700">
                                        {formatEuro(totalIncassato)}
                                      </span>
                                      <span
                                        className={`font-extrabold ${
                                          residuo > 0 ? 'text-[#B00014]' : 'text-emerald-700'
                                        }`}
                                      >
                                        Res {formatEuro(residuo)}
                                      </span>
                                    </div>
                                  </div>
                                </div>
                              </>
                            );
                          })()}
                        </div>

                        {/* Multi-Tranche Collection History */}
                        <div className="p-4 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                              Incassi Caricati ({tranches.length})
                            </div>

                            {canEditActiveCompany &&
                              !isAddingTranche &&
                              tranches.length < MAX_TRANCHES_PER_CAMPAIGN && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenAddTranche(c)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold transition-colors cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                  <span>Carica Incasso</span>
                                </button>
                              )}
                          </div>

                          {/* Recorded Tranches List */}
                          {tranches.length > 0 ? (
                            <div className="border border-slate-200 rounded-xl bg-white divide-y divide-slate-100 overflow-hidden">
                              {tranches.map((tr, tIdx) => {
                                const isEditingThis =
                                  editingTranche?.campaignId === c.id &&
                                  editingTranche?.trancheId === tr.id;

                                if (isEditingThis && canEditActiveCompany) {
                                  return (
                                    <div
                                      key={tr.id}
                                      className="p-3.5 bg-amber-50/70 space-y-3"
                                    >
                                      <div className="text-xs font-extrabold text-[#0B1F42]">
                                        Modifica Incasso #{tIdx + 1}
                                      </div>
                                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                                        <div>
                                          <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                                            Data Incasso *
                                          </label>
                                          <input
                                            type="date"
                                            value={editTrancheDraft.dataIncasso}
                                            onChange={(e) =>
                                              setEditTrancheDraft((p) => ({
                                                ...p,
                                                dataIncasso: e.target.value,
                                              }))
                                            }
                                            className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs text-[#0B1F42]"
                                          />
                                        </div>

                                        <div>
                                          <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                                            Importo Incassato (€) *
                                          </label>
                                          <input
                                            type="number"
                                            min="0.01"
                                            step="0.01"
                                            value={editTrancheDraft.importo}
                                            onChange={(e) =>
                                              setEditTrancheDraft((p) => ({
                                                ...p,
                                                importo: e.target.value,
                                              }))
                                            }
                                            placeholder="0.00"
                                            className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white font-mono text-xs text-right font-bold text-[#0B1F42]"
                                          />
                                        </div>

                                        <div>
                                          <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                                            Documento Fiscale (NC / Fattura / Bonifico)
                                          </label>
                                          <input
                                            type="text"
                                            value={editTrancheDraft.documentoFiscale}
                                            onChange={(e) =>
                                              setEditTrancheDraft((p) => ({
                                                ...p,
                                                documentoFiscale: e.target.value,
                                              }))
                                            }
                                            placeholder="es. NC Stellantis 2026/114"
                                            className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs text-[#0B1F42]"
                                          />
                                        </div>

                                        <div>
                                          <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                                            Note (opzionale)
                                          </label>
                                          <input
                                            type="text"
                                            value={editTrancheDraft.note}
                                            onChange={(e) =>
                                              setEditTrancheDraft((p) => ({
                                                ...p,
                                                note: e.target.value,
                                              }))
                                            }
                                            placeholder="es. 1° acconto / saldo premio"
                                            className="w-full px-2.5 py-1.5 rounded-lg border border-amber-300 bg-white text-xs text-[#0B1F42]"
                                          />
                                        </div>
                                      </div>

                                      <div className="flex items-center justify-end gap-2">
                                        <button
                                          type="button"
                                          onClick={() => setEditingTranche(null)}
                                          className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-600 cursor-pointer"
                                        >
                                          Annulla
                                        </button>
                                        <button
                                          type="button"
                                          disabled={saving}
                                          onClick={() => handleConfirmEditTranche(c.id, tr.id)}
                                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                                        >
                                          <Save className="w-3.5 h-3.5" />
                                          <span>{saving ? 'Salvataggio...' : 'Salva Modifica'}</span>
                                        </button>
                                      </div>
                                    </div>
                                  );
                                }

                                return (
                                  <div
                                    key={tr.id}
                                    className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                                  >
                                    <div className="flex flex-wrap items-center gap-2.5">
                                      <span className="font-mono text-[11px] font-bold text-slate-400">
                                        Incasso #{tIdx + 1}
                                      </span>
                                      <span className="font-mono text-slate-600 tabular-nums">
                                        {formatDateIT(tr.dataIncasso)}
                                      </span>
                                      <span className="font-mono font-extrabold text-emerald-700 tabular-nums">
                                        {formatEuro(tr.importo)}
                                      </span>
                                      {tr.documentoFiscale && (
                                        <span className="font-semibold text-[#0B1F42]">
                                          · Doc: {tr.documentoFiscale}
                                        </span>
                                      )}
                                      {tr.note && (
                                        <span className="text-slate-500">· {tr.note}</span>
                                      )}
                                    </div>

                                    {canEditActiveCompany && (
                                      <div className="inline-flex items-center gap-3">
                                        <button
                                          type="button"
                                          disabled={saving}
                                          onClick={() => handleOpenEditTranche(c.id, tr)}
                                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0B1F42] hover:underline cursor-pointer disabled:opacity-50"
                                        >
                                          <Pencil className="w-3 h-3" />
                                          <span>Modifica</span>
                                        </button>
                                        <button
                                          type="button"
                                          disabled={saving}
                                          onClick={() => handleRemoveTranche(c.id, tr.id)}
                                          className="text-[11px] font-bold text-[#B00014] hover:underline cursor-pointer disabled:opacity-50"
                                        >
                                          Elimina
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-500 italic">
                              Nessun incasso ancora caricato per questa voce.
                            </div>
                          )}

                          {/* Inline New Tranche Form */}
                          {isAddingTranche && canEditActiveCompany && (
                            <div className="bg-emerald-50/70 border border-emerald-300 rounded-xl p-3.5 space-y-3">
                              <div className="text-xs font-extrabold text-emerald-950">
                                Registra Nuovo Incasso (anche parziale)
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                                <div>
                                  <label className="block text-[10px] font-bold uppercase text-emerald-900 mb-1">
                                    Data Incasso *
                                  </label>
                                  <input
                                    type="date"
                                    value={trancheDraft.dataIncasso}
                                    onChange={(e) =>
                                      setTrancheDraft((p) => ({
                                        ...p,
                                        dataIncasso: e.target.value,
                                      }))
                                    }
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs text-[#0B1F42]"
                                  />
                                </div>

                                <div>
                                  <label className="block text-[10px] font-bold uppercase text-emerald-900 mb-1">
                                    Importo Incassato (€) *
                                  </label>
                                  <input
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    value={trancheDraft.importo}
                                    onChange={(e) =>
                                      setTrancheDraft((p) => ({
                                        ...p,
                                        importo: e.target.value,
                                      }))
                                    }
                                    placeholder="0.00"
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white font-mono text-xs text-right font-bold text-emerald-800"
                                  />
                                </div>

                                <div>
                                  <label className="block text-[10px] font-bold uppercase text-emerald-900 mb-1">
                                    Documento Fiscale (NC / Fattura / Bonifico)
                                  </label>
                                  <input
                                    type="text"
                                    value={trancheDraft.documentoFiscale}
                                    onChange={(e) =>
                                      setTrancheDraft((p) => ({
                                        ...p,
                                        documentoFiscale: e.target.value,
                                      }))
                                    }
                                    placeholder="es. NC Stellantis 2026/114"
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs text-[#0B1F42]"
                                  />
                                </div>

                                <div>
                                  <label className="block text-[10px] font-bold uppercase text-emerald-900 mb-1">
                                    Note (opzionale)
                                  </label>
                                  <input
                                    type="text"
                                    value={trancheDraft.note}
                                    onChange={(e) =>
                                      setTrancheDraft((p) => ({ ...p, note: e.target.value }))
                                    }
                                    placeholder="es. 1° acconto / saldo premio"
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs text-[#0B1F42]"
                                  />
                                </div>
                              </div>

                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setOpenTrancheCampaignId(null)}
                                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-600 cursor-pointer"
                                >
                                  Annulla
                                </button>
                                <button
                                  type="button"
                                  disabled={saving}
                                  onClick={() => handleConfirmAddTranche(c.id)}
                                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                                >
                                  <Save className="w-3.5 h-3.5" />
                                  <span>{saving ? 'Salvataggio...' : 'Salva Incasso'}</span>
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {loadError && (
        <div className="bg-red-50 border border-red-200 text-[#B00014] rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Contracts Registry Table for Campaigns & Prizes */}
      <section
        id="bo-campaigns-registry-table"
        className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden"
      >
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200 self-start">
            {(
              [
                ['DA_INCASSARE', `Da incassare / Parziali (${kpis.contrattiAperti})`],
                ['SALDATI', `Saldati (${kpis.contrattiSaldati})`],
                ['TUTTI', `Tutti i contratti (${activeSales.length})`],
              ] as Array<[CollectionViewFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setViewFilter(key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  viewFilter === key
                    ? 'bg-white text-[#0B1F42] shadow-sm'
                    : 'text-slate-600 hover:text-[#0B1F42]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={managementFilter}
              onChange={(e) => setManagementFilter(e.target.value as CampaignManagementFilter)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#0B1F42]"
            >
              <option value="TUTTE">Tutte le campagne (Auto + Rich.)</option>
              <option value="AUTOMATICA">Solo Campagne Automatiche</option>
              <option value="A_RICHIESTA">Solo Campagne A richiesta</option>
            </select>

            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#0B1F42]"
            >
              <option value="ALL">Tutti i mesi</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>

            <div className="relative min-w-[230px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cerca n° contratto, cognome/nome, telaio, targa, CF o P.IVA..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-[#0B1F42]"
              />
            </div>
          </div>
        </div>

        {loading ? (
          <div className="p-10 text-center text-xs text-slate-500">
            Caricamento campagne e premi in corso...
          </div>
        ) : filteredSales.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Receipt className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-bold text-[#0B1F42]">
              Nessun contratto presente nel filtro selezionato
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Usa la barra di ricerca qui sopra per aprire qualsiasi contratto e caricare incassi
              di campagne e premi, anche in più volte.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <th className="py-3 px-4">N° Contratto</th>
                  <th className="py-3 px-4">Cliente &amp; Veicolo</th>
                  <th className="py-3 px-4">Campagne / Premi &amp; Incassi</th>
                  <th className="py-3 px-4 text-right">Previsto</th>
                  <th className="py-3 px-4 text-right">Incassato</th>
                  <th className="py-3 px-4 text-right">Residuo (Ratei/Risconti)</th>
                  <th className="py-3 px-4 text-right">Azione</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSales.map((sale) => {
                  const isSelected = sale.id === selectedSaleId;
                  const totalTranches = sale.campagne.reduce(
                    (acc, c) => acc + getCampaignIncassiList(c).length,
                    0
                  );
                  const docsSummary = sale.campagne
                    .flatMap((c) => getCampaignIncassiList(c).map((t) => t.documentoFiscale))
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <tr
                      key={sale.id}
                      className={`transition-colors ${
                        isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 px-4 align-top">
                        <div className="font-mono font-extrabold text-[#0B1F42]">
                          {sale.numeroContratto}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {formatDateIT(sale.dataContratto)} ·{' '}
                          {isAutoImmatricolazione(sale) ? (
                            <span className="font-bold text-[#B00014]">
                              {getAutoImmatricolazioneLabel(sale)}
                            </span>
                          ) : isManualImmatricolazione(sale) ? (
                            <span className="font-bold text-[#0B1F42]">
                              Immatricolato Manuale
                            </span>
                          ) : (
                            BO_SALE_CHANNEL_LABELS[sale.canaleVendita]
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 align-top">
                        <div className="font-semibold text-slate-900">{sale.clienteNome}</div>
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          {sale.marca} {sale.modello}
                          {sale.targa ? ` · ${sale.targa}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 align-top max-w-[280px]">
                        {sale.campagne.length === 0 ? (
                          <span className="text-slate-400">Nessuna voce</span>
                        ) : (
                          (() => {
                            const autoCount = sale.campagne.filter(
                              (c) => c.modalitaGestione === 'AUTOMATICA'
                            ).length;
                            const reqCount = sale.campagne.length - autoCount;
                            const modeSummary = [
                              autoCount > 0 ? `${autoCount} Auto` : '',
                              reqCount > 0 ? `${reqCount} A rich.` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ');
                            return (
                              <div className="space-y-0.5">
                                <div className="font-semibold text-slate-800">
                                  {sale.campagne.length}{' '}
                                  {sale.campagne.length === 1 ? 'voce' : 'voci'} ({modeSummary}) ·{' '}
                                  {totalTranches} {totalTranches === 1 ? 'incasso' : 'incassi'} ·{' '}
                                  {BO_RIPIANAMENTO_SUMMARY_LABELS[sale.statoRipianamento]}
                                </div>
                                <div
                                  className="text-[11px] text-slate-500 truncate"
                                  title={docsSummary || 'Nessun documento fiscale registrato'}
                                >
                                  {docsSummary || 'Doc. fiscale non inserito'}
                                </div>
                              </div>
                            );
                          })()
                        )}
                      </td>
                      <td className="py-3 px-4 align-top text-right font-mono font-bold text-[#0B1F42] tabular-nums">
                        {formatEuro(sale.totaleCampagneAtteso || 0)}
                      </td>
                      <td className="py-3 px-4 align-top text-right font-mono font-bold text-emerald-700 tabular-nums">
                        {formatEuro(sale.totaleCampagneIncassato || 0)}
                      </td>
                      <td
                        className={`py-3 px-4 align-top text-right font-mono font-bold tabular-nums ${
                          (sale.totaleRipianamentoResiduo || 0) > 0
                            ? 'text-[#B00014]'
                            : 'text-emerald-700'
                        }`}
                      >
                        {formatEuro(sale.totaleRipianamentoResiduo || 0)}
                      </td>
                      <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              printBackOfficeSingleContract(
                                sale,
                                userProfile.displayName || userProfile.email,
                                '1° Gestione Contratti Back Office · c) Incasso Campagne e Premi'
                              )
                            }
                            title="Stampa scheda campagne e incassi"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-600 hover:text-[#0B1F42] transition-colors cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Stampa</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectSale(sale, true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] transition-colors cursor-pointer"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" />
                            <span>{canEditActiveCompany ? 'Carica Incassi' : 'Dettaglio'}</span>
                          </button>
                          {isOwnerAdmin && (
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
                onClick={handleConfirmOwnerDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B00014] hover:bg-red-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{ownerDeleting ? 'Eliminazione...' : 'Conferma Eliminazione'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
