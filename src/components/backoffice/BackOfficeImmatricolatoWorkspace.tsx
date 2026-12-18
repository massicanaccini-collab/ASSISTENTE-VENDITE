import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  Download,
  FileCheck2,
  Lock,
  Pencil,
  Plus,
  Printer,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  printBackOfficeImmatricolatoRegistry,
  printBackOfficeSingleContract,
} from '../../services/backOfficePrintService';
import {
  BO_CAMPAIGN_MANAGEMENT_LABELS,
  BO_CAMPAIGN_TYPE_LABELS,
  BO_SALE_CHANNEL_LABELS,
  BO_SALE_COMPANY_META,
  MAX_CAMPAIGNS_PER_SALE,
  canCreateManualImmatricolazioneForCompany,
  canEditBackOfficeSaleForCompany,
  canModifyBackOfficeVendutoForCompany,
  createEmptyCampaignItem,
  createEmptySalesCatalog,
  createManualImmatricolazione,
  deleteBackOfficeSale,
  exportBackOfficeSalesToExcel,
  getAllowedBackOfficeSaleChannels,
  getAllowedBackOfficeSaleCompanies,
  getAutoImmatricolazioneLabel,
  isAutoImmatricolazione,
  isBackOfficeOwnerAdmin,
  isContractReversed,
  isCountedAsImmatricolata,
  isEligibleForImmatricolatoStats,
  isManualImmatricolazione,
  isSoldKm0Contract,
  isStornoContract,
  matchesBackOfficeSaleSearch,
  subscribeBackOfficeSales,
  subscribeBackOfficeSalesCatalog,
  updateBackOfficeSale,
} from '../../services/backOfficeSalesService';
import {
  formatBackOfficeMonthLabel,
  subscribeBackOfficeMonthClosures,
} from '../../services/backOfficeMonthClosureService';
import { subscribeActiveStaffDirectory } from '../../services/vgfService';
import type {
  BackOfficeCampaignManagementMode,
  BackOfficeCampaignType,
  BackOfficeMonthClosureDoc,
  BackOfficeSaleCampaignItem,
  BackOfficeSaleCompany,
  BackOfficeSaleDoc,
  BackOfficeSaleDraft,
  BackOfficeSalePracticeStatus,
  BackOfficeSalesCatalogDoc,
  StaffDirectoryEntryDoc,
  UserProfileDoc,
} from '../../types';
import { DealershipCompanyLogo } from '../BrandLogos';
import { BackOfficeCatalogModal } from './BackOfficeCatalogModal';
import { BackOfficeManualAutoRegModal } from './BackOfficeManualAutoRegModal';
import {
  BackOfficeMonthClosedBanner,
  BackOfficeMonthClosureButton,
} from './BackOfficeMonthClosureControl';
import { BackOfficeSaleFormModal } from './BackOfficeSaleFormModal';

interface BackOfficeImmatricolatoWorkspaceProps {
  userProfile: UserProfileDoc;
}

type RegistrationViewFilter =
  | 'IMMATRICOLATE'
  | 'MANUALI'
  | 'KM0_DEMO'
  | 'IN_ATTESA'
  | 'CON_CCF'
  | 'TUTTE';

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

function isSaleImmatricolata(sale: BackOfficeSaleDoc): boolean {
  return isCountedAsImmatricolata(sale);
}

function saleDocToDraft(sale: BackOfficeSaleDoc): BackOfficeSaleDraft {
  return {
    company: sale.company,
    numeroContratto: sale.numeroContratto,
    dataContratto: sale.dataContratto,
    canaleVendita: sale.canaleVendita,
    tipoUsato: sale.company === 'PALMUCCI SPA' ? sale.tipoUsato || '' : '',
    usatoInCaricoA: sale.company === 'PALMUCCI SPA' ? sale.usatoInCaricoA || '' : '',
    tipoVendita: sale.company === 'NUOVA 4M SRL' ? sale.tipoVendita || '' : '',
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
    telaio: sale.telaio || '',
    targa: sale.targa || '',
    dataImmatricolazione: sale.dataImmatricolazione || '',
    numeroCcf: sale.numeroCcf || '',
    dataCcf: sale.dataCcf || '',
    dataConsegna: '',
    serviziAccessori: Array.isArray(sale.serviziAccessori)
      ? sale.serviziAccessori.map((s) => ({ ...s }))
      : [],
    modalitaPagamento: sale.modalitaPagamento,
    finanziaria: sale.finanziaria || '',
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
    noteBackOffice: sale.noteBackOffice || '',
  };
}

function createInitialManualImmatricolatoDraft(
  company: BackOfficeSaleCompany
): BackOfficeSaleDraft {
  const meta = BO_SALE_COMPANY_META[company];
  const today = new Date().toISOString().slice(0, 10);
  return {
    company,
    numeroContratto: '',
    dataContratto: today,
    canaleVendita: 'NUOVO',
    tipoUsato: '',
    usatoInCaricoA: '',
    tipoVendita: company === 'NUOVA 4M SRL' ? 'VENDITA_DIRETTA' : '',
    statoPratica: 'IMMATRICOLATA',
    tipoCliente: 'PRIVATO',
    codiceCliente: '',
    clienteNome: '',
    clienteCodiceFiscale: '',
    clientePartitaIva: '',
    comuneResidenza: '',
    provinciaResidenza: '',
    clienteTelefono: '',
    clienteEmail: '',
    venditoreNome: '',
    hasMediazione: false,
    salonistaNome: '',
    sede: meta.defaultSede,
    marca: meta.brands[0] || '',
    codiceMvs: '',
    modello: '',
    codiceModello: '',
    allestimento: '',
    codiceAllestimento: '',
    disponibilitaVeicolo: 'STOCK',
    telaio: '',
    targa: '',
    dataImmatricolazione: today,
    numeroCcf: '',
    dataCcf: '',
    dataConsegna: '',
    serviziAccessori: [],
    modalitaPagamento: 'CONTANTI',
    finanziaria: '',
    prezzoListino: 0,
    prezzoVendita: 0,
    fatturato: 0,
    delta: 0,
    scontoApplicato: 0,
    hasPermuta: false,
    valorePermuta: 0,
    hasRottamazione: false,
    permutaMarca: '',
    permutaModello: '',
    permutaTarga: '',
    permutaDataImmatricolazione: '',
    permutaDestinazione: '',
    permutaIntestatarioDiverso: false,
    permutaGradoParentela: '',
    permutaIntestatarioNome: '',
    dataOcf: '',
    numeroOcf: '',
    importoFatturaAcquisto: 0,
    fiFinanziaria: '',
    fiImportoFinanziato: 0,
    fiDurataMesi: 0,
    fiServizi: '',
    fiRemunerativita: 0,
    fiNote: '',
    fiUpdatedByUid: '',
    fiUpdatedByName: '',
    campagne: [createEmptyCampaignItem()],
    noteBackOffice: '',
  };
}

export const BackOfficeImmatricolatoWorkspace: React.FC<BackOfficeImmatricolatoWorkspaceProps> = ({
  userProfile,
}) => {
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
  const [catalog, setCatalog] = useState<BackOfficeSalesCatalogDoc>(() =>
    createEmptySalesCatalog(allowedCompanies[0] || 'PALMUCCI SPA')
  );
  const [staffList, setStaffList] = useState<StaffDirectoryEntryDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [manualModalOpen, setManualModalOpen] = useState(false);
  const [monthClosures, setMonthClosures] = useState<BackOfficeMonthClosureDoc[]>([]);

  // Full manual immatricolazione (fuori Venduto, diverso da KM0/Demo) modal state
  const [manualImmModalOpen, setManualImmModalOpen] = useState(false);
  const [manualImmEditingId, setManualImmEditingId] = useState<string | null>(null);
  const [manualImmDraft, setManualImmDraft] = useState<BackOfficeSaleDraft>(() =>
    createInitialManualImmatricolatoDraft(allowedCompanies[0] || 'PALMUCCI SPA')
  );
  const [manualImmSaving, setManualImmSaving] = useState(false);
  const [manualImmDeleting, setManualImmDeleting] = useState(false);
  const [manualImmFormError, setManualImmFormError] = useState<string | null>(null);
  const [manualImmConfirmDelete, setManualImmConfirmDelete] = useState(false);

  // Catalog import modal shortcut from full form
  const [catalogModalOpen, setCatalogModalOpen] = useState(false);
  const [catalogModalTab, setCatalogModalTab] = useState<
    'venditori' | 'salonisti' | 'modelli' | 'servizi'
  >('modelli');

  // Contract number recall state
  const [recallInput, setRecallInput] = useState('');
  const [recallError, setRecallError] = useState<string | null>(null);
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(null);
  const [draft, setDraft] = useState<BackOfficeSaleDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const recallPanelRef = useRef<HTMLDivElement | null>(null);
  const tableSectionRef = useRef<HTMLElement | null>(null);

  // Table filter state
  const [viewFilter, setViewFilter] = useState<RegistrationViewFilter>('IMMATRICOLATE');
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
      setCatalog(createEmptySalesCatalog(activeCompany));
      setMonthClosures([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);
    setSelectedSaleId(null);
    setDraft(null);
    setRecallInput('');
    setRecallError(null);
    const unsub = subscribeBackOfficeSales(
      activeCompany,
      (items) => {
        setSales(items);
        setLoading(false);
      },
      (err) => {
        setLoadError(err.message || 'Errore nel caricamento immatricolazioni.');
        setLoading(false);
      }
    );
    const unsubCatalog = subscribeBackOfficeSalesCatalog(
      activeCompany,
      (docData) => setCatalog(docData),
      () => setCatalog(createEmptySalesCatalog(activeCompany))
    );
    const unsubClosures = subscribeBackOfficeMonthClosures(
      activeCompany,
      'contratti_immatricolato',
      (items) => setMonthClosures(items),
      () => setMonthClosures([])
    );
    return () => {
      unsub();
      unsubCatalog();
      unsubClosures();
    };
  }, [activeCompany, allowedCompanies]);

  useEffect(() => {
    const unsub = subscribeActiveStaffDirectory(
      (list) => setStaffList(list),
      () => {}
    );
    return () => unsub();
  }, []);

  const canEditActiveCompany = canEditBackOfficeSaleForCompany(userProfile, activeCompany);
  const canCreateManualImm = canCreateManualImmatricolazioneForCompany(userProfile, activeCompany);
  const canModifyManualImm = canModifyBackOfficeVendutoForCompany(userProfile, activeCompany);
  const isOwnerAdmin = useMemo(() => isBackOfficeOwnerAdmin(userProfile), [userProfile]);
  const [ownerDeleteTarget, setOwnerDeleteTarget] = useState<BackOfficeSaleDoc | null>(null);
  const [ownerDeleting, setOwnerDeleting] = useState(false);
  const companyMeta = BO_SALE_COMPANY_META[activeCompany];

  const handleOpenCreateManualImm = () => {
    setManualImmEditingId(null);
    setManualImmDraft(createInitialManualImmatricolatoDraft(activeCompany));
    setManualImmFormError(null);
    setManualImmConfirmDelete(false);
    setManualImmModalOpen(true);
  };

  const handleOpenEditManualImm = (sale: BackOfficeSaleDoc) => {
    setManualImmEditingId(sale.id);
    setManualImmDraft(saleDocToDraft(sale));
    setManualImmFormError(null);
    setManualImmConfirmDelete(false);
    setManualImmModalOpen(true);
  };

  const handleSubmitManualImm = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualImmFormError(null);
    if (!manualImmDraft.dataImmatricolazione?.trim()) {
      setManualImmFormError('Inserisci la Data Immatricolazione.');
      return;
    }
    setManualImmSaving(true);
    try {
      if (manualImmEditingId) {
        const updatedDraft: BackOfficeSaleDraft = {
          ...manualImmDraft,
          canaleVendita: 'NUOVO',
          tipoUsato: '',
          usatoInCaricoA: '',
          statoPratica: 'IMMATRICOLATA',
          dataConsegna: '',
        };
        await updateBackOfficeSale(manualImmEditingId, updatedDraft, userProfile, {
          preserveExistingFiFields: true,
        });
        if (selectedSaleId === manualImmEditingId) {
          setDraft(updatedDraft);
        }
        setManualImmModalOpen(false);
        setFeedbackMsg(
          `Immatricolato manuale ${updatedDraft.numeroContratto} aggiornato con successo.`
        );
      } else {
        const result = await createManualImmatricolazione(manualImmDraft, userProfile);
        setManualImmModalOpen(false);
        setViewFilter('IMMATRICOLATE');
        setFeedbackMsg(
          `Immatricolato manuale (${result.numeroContratto}) registrato con successo: visibile in b) Immatricolato e c) Incasso Campagne e Premi (fuori dal registro Venduto).`
        );
      }
    } catch (err) {
      setManualImmFormError(
        err instanceof Error
          ? err.message
          : 'Errore durante il salvataggio dell’immatricolato manuale.'
      );
    } finally {
      setManualImmSaving(false);
    }
  };

  const handleDeleteManualImmFromModal = async () => {
    if (!manualImmEditingId || !isOwnerAdmin) return;
    setManualImmDeleting(true);
    setManualImmFormError(null);
    try {
      await deleteBackOfficeSale(manualImmEditingId, manualImmDraft.company, userProfile);
      if (selectedSaleId === manualImmEditingId) {
        setSelectedSaleId(null);
        setDraft(null);
      }
      setManualImmModalOpen(false);
      setManualImmConfirmDelete(false);
      setFeedbackMsg(
        `Immatricolato manuale ${manualImmDraft.numeroContratto} eliminato definitivamente.`
      );
    } catch (err) {
      setManualImmFormError(
        err instanceof Error ? err.message : 'Errore durante l’eliminazione definitiva.'
      );
    } finally {
      setManualImmDeleting(false);
    }
  };

  const handleConfirmOwnerDelete = async () => {
    if (!ownerDeleteTarget || !isOwnerAdmin) return;
    setOwnerDeleting(true);
    setSaveError(null);
    try {
      await deleteBackOfficeSale(ownerDeleteTarget.id, ownerDeleteTarget.company, userProfile);
      if (selectedSaleId === ownerDeleteTarget.id) {
        setSelectedSaleId(null);
        setDraft(null);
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

  // Exclude storni negativi, cancelled/superseded contracts, AND sold KM0 contracts
  // (sold KM0 vehicles were already registered previously; only manual KM0/Demo auto-registrations and Nuovo/Manual Immatricolazioni count here)
  const activeSales = useMemo(
    () =>
      sales.filter(
        (s) =>
          isEligibleForImmatricolatoStats(s) &&
          (!allowedChannels || allowedChannels.includes(s.canaleVendita))
      ),
    [sales, allowedChannels]
  );

  const closedMonthsSet = useMemo(() => {
    const set = new Set<string>();
    for (const c of monthClosures) {
      if (c.closed) set.add(c.month);
    }
    return set;
  }, [monthClosures]);
  const isSelectedMonthClosed = monthFilter !== 'ALL' && closedMonthsSet.has(monthFilter);

  const isSaleImmMonthClosed = (sale: BackOfficeSaleDoc): boolean => {
    const hasImm =
      isAutoImmatricolazione(sale) ||
      isManualImmatricolazione(sale) ||
      Boolean(
        (sale.dataCcf && sale.dataCcf.length >= 7) ||
          (sale.dataImmatricolazione && sale.dataImmatricolazione.length >= 7) ||
          (sale.targa && sale.targa.trim().length >= 2)
      );
    if (!hasImm) return false;
    const refMonth =
      sale.dataCcf?.slice(0, 7) || sale.dataImmatricolazione?.slice(0, 7) || sale.meseCompetenza;
    return Boolean(refMonth && closedMonthsSet.has(refMonth));
  };

  const selectedSaleDoc = useMemo(
    () => activeSales.find((s) => s.id === selectedSaleId) || null,
    [activeSales, selectedSaleId]
  );
  const selectedSaleIsAutoReg = selectedSaleDoc ? isAutoImmatricolazione(selectedSaleDoc) : false;
  const selectedSaleIsManualImm = selectedSaleDoc
    ? isManualImmatricolazione(selectedSaleDoc)
    : false;
  const selectedSaleImmLocked = selectedSaleDoc ? isSaleImmMonthClosed(selectedSaleDoc) : false;
  const canEditRecalled =
    !selectedSaleImmLocked &&
    (canEditActiveCompany || (selectedSaleIsManualImm && canModifyManualImm));

  // Instant suggestions for contract recall input
  const recallSuggestions = useMemo(() => {
    if (!recallInput.trim()) return [];
    return activeSales
      .filter((s) => matchesBackOfficeSaleSearch(s, recallInput))
      .slice(0, 8);
  }, [activeSales, recallInput]);

  const handleSelectSaleForRecall = (sale: BackOfficeSaleDoc, shouldScroll = true) => {
    setSelectedSaleId(sale.id);
    setDraft(saleDocToDraft(sale));
    setRecallInput(sale.numeroContratto);
    setRecallError(null);
    setSaveError(null);
    if (shouldScroll) {
      window.setTimeout(() => {
        recallPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    }
  };

  const handleRecallByNumber = (e: React.FormEvent) => {
    e.preventDefault();
    setRecallError(null);
    const needle = recallInput.trim().toUpperCase();
    if (!needle) {
      setRecallError('Inserisci il numero di contratto da richiamare (es. 2026VNFI0001).');
      return;
    }

    const exact = activeSales.find((s) => s.numeroContratto.trim().toUpperCase() === needle);
    if (exact) {
      handleSelectSaleForRecall(exact, false);
      return;
    }

    const partialMatches = activeSales.filter((s) => matchesBackOfficeSaleSearch(s, recallInput));
    if (partialMatches.length === 1) {
      handleSelectSaleForRecall(partialMatches[0], false);
      return;
    }
    if (partialMatches.length > 1) {
      setRecallError(
        `Trovati ${partialMatches.length} contratti corrispondenti a "${needle}": seleziona quello esatto dall'elenco suggerito.`
      );
      return;
    }

    const matchedUsato = sales.find(
      (s) =>
        !isStornoContract(s) &&
        !isContractReversed(s) &&
        s.canaleVendita === 'USATO' &&
        s.numeroContratto.trim().toUpperCase() === needle
    );
    if (matchedUsato) {
      setRecallError(
        `Il contratto ${matchedUsato.numeroContratto} è una vendita Usato: i veicoli Usato non rientrano nel reparto Immatricolato né nelle statistiche immatricolazioni.`
      );
      return;
    }

    const matchedSoldKm0 = sales.find(
      (s) =>
        !isStornoContract(s) &&
        !isContractReversed(s) &&
        isSoldKm0Contract(s) &&
        s.numeroContratto.trim().toUpperCase() === needle
    );
    if (matchedSoldKm0) {
      setRecallError(
        `Il contratto ${matchedSoldKm0.numeroContratto} è una vendita Km Zero: le Km Zero vendute non rientrano nel conteggio e nelle statistiche dell'Immatricolato (veicolo già immatricolato in precedenza).`
      );
      return;
    }

    setRecallError(
      `Nessun contratto attivo trovato con numero "${needle}" per ${companyMeta.shortLabel}.`
    );
  };

  const handleSaveRecalledContract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSaleId || !draft || !canEditRecalled) return;
    setSaving(true);
    setSaveError(null);
    setFeedbackMsg(null);
    try {
      const hasImmData = Boolean(
        draft.targa.trim() ||
          draft.numeroCcf.trim() ||
          draft.dataCcf.trim() ||
          draft.dataImmatricolazione.trim()
      );
      const nextStato: BackOfficeSalePracticeStatus =
        hasImmData && draft.statoPratica === 'CONTRATTO' ? 'IMMATRICOLATA' : draft.statoPratica;

      const updatedDraft: BackOfficeSaleDraft = {
        ...draft,
        dataConsegna: '',
        statoPratica: nextStato,
      };

      await updateBackOfficeSale(selectedSaleId, updatedDraft, userProfile, {
        allowKm0Campaigns: selectedSaleIsAutoReg,
        preserveExistingFiFields: true,
        immatricolatoFieldsOnly: !selectedSaleIsAutoReg && !selectedSaleIsManualImm,
      });
      setDraft(updatedDraft);
      setFeedbackMsg(
        `Contratto ${updatedDraft.numeroContratto} aggiornato: dati immatricolazione (CCF, Data CCF, Targa, Telaio) salvati.`
      );
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Errore nel salvataggio immatricolazione.');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateRecalledCampaign = (
    campaignId: string,
    patch: Partial<BackOfficeSaleCampaignItem>
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        campagne: prev.campagne.map((c) => (c.id === campaignId ? { ...c, ...patch } : c)),
      };
    });
  };

  const handleAddRecalledCampaign = () => {
    setDraft((prev) => {
      if (!prev || prev.campagne.length >= MAX_CAMPAIGNS_PER_SALE) return prev;
      return {
        ...prev,
        campagne: [...prev.campagne, createEmptyCampaignItem()],
      };
    });
  };

  const handleRemoveRecalledCampaign = (campaignId: string) => {
    setDraft((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        campagne: prev.campagne.filter((c) => c.id !== campaignId),
      };
    });
  };

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const s of activeSales) {
      const m = s.dataCcf?.slice(0, 7) || s.dataImmatricolazione?.slice(0, 7) || s.meseCompetenza;
      if (m) set.add(m);
    }
    for (const c of monthClosures) {
      if (c.closed && c.month) set.add(c.month);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [activeSales, monthClosures]);

  const filteredRows = useMemo(() => {
    return activeSales
      .filter((s) => {
        const imm = isSaleImmatricolata(s);
        const autoReg = isAutoImmatricolazione(s);
        const manualImm = isManualImmatricolazione(s);
        if (viewFilter === 'IMMATRICOLATE' && !imm) return false;
        if (viewFilter === 'MANUALI' && !manualImm) return false;
        if (viewFilter === 'KM0_DEMO' && !autoReg) return false;
        if (viewFilter === 'IN_ATTESA' && imm) return false;
        if (viewFilter === 'CON_CCF' && !(s.numeroCcf?.trim() || s.dataCcf?.trim())) return false;

        if (monthFilter !== 'ALL') {
          const refMonth =
            s.dataCcf?.slice(0, 7) || s.dataImmatricolazione?.slice(0, 7) || s.meseCompetenza;
          if (refMonth !== monthFilter) return false;
        }

        if (!searchQuery.trim()) return true;
        return (
          matchesBackOfficeSaleSearch(s, searchQuery) ||
          getAutoImmatricolazioneLabel(s).toLowerCase().includes(searchQuery.trim().toLowerCase()) ||
          (manualImm && 'immatricolato manuale fuori venduto'.includes(searchQuery.trim().toLowerCase()))
        );
      })
      .sort((a, b) => {
        const da = a.dataCcf || a.dataImmatricolazione || a.dataContratto || '';
        const dbDate = b.dataCcf || b.dataImmatricolazione || b.dataContratto || '';
        return dbDate.localeCompare(da);
      });
  }, [activeSales, viewFilter, monthFilter, searchQuery]);

  const kpis = useMemo(() => {
    let immatricolate = 0;
    let manuali = 0;
    let km0Demo = 0;
    let inAttesa = 0;
    let conCcf = 0;

    for (const s of activeSales) {
      if (isSaleImmatricolata(s)) immatricolate += 1;
      else inAttesa += 1;
      if (isManualImmatricolazione(s)) manuali += 1;
      if (isAutoImmatricolazione(s)) km0Demo += 1;
      if (s.numeroCcf?.trim() || s.dataCcf?.trim()) conCcf += 1;
    }

    return { immatricolate, manuali, km0Demo, inAttesa, conCcf };
  }, [activeSales]);

  return (
    <div className="max-w-[1640px] mx-auto space-y-5">
      {/* Header & Company Selector */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-slate-500">
              1° Gestione Contratti Back Office <span aria-hidden="true">/</span> b) Immatricolato
              <span aria-hidden="true"> · </span>
              {canEditActiveCompany ? 'Operatività completa' : 'Solo visione'}
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight">
              Immatricolato, CCF, Targa &amp; Telaio — {companyMeta.shortLabel}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
              Richiama un contratto per inserire <strong>CCF</strong>, <strong>Data CCF</strong>,{' '}
              <strong>Targa</strong> e <strong>Telaio</strong>, inserisci un{' '}
              <strong>Immatricolato Manuale</strong> (diverso da KM0, per vendite non in carico sul
              Venduto come l&apos;anno precedente) oppure registra le auto-immatricolazioni{' '}
              <strong>KM0 / Demo</strong> intestate a <strong>{companyMeta.societa}</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {allowedCompanies.length > 1 && (
              <div className="inline-flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
                {allowedCompanies.map((comp) => (
                  <button
                    key={comp}
                    type="button"
                    onClick={() => {
                      setActiveCompany(comp);
                      setMonthFilter('ALL');
                    }}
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

            <BackOfficeMonthClosureButton
              company={activeCompany}
              section="contratti_immatricolato"
              selectedMonth={monthFilter}
              availableMonths={availableMonths}
              closures={monthClosures}
              userProfile={userProfile}
              onChanged={(msg) => setFeedbackMsg(msg)}
              onSelectMonth={(ym) => setMonthFilter(ym)}
            />

            {canCreateManualImm && (
              <button
                type="button"
                disabled={isSelectedMonthClosed}
                onClick={handleOpenCreateManualImm}
                title={
                  isSelectedMonthClosed
                    ? 'Mese chiuso: impossibile inserire nuovi immatricolati in questo mese'
                    : 'Inserisci un immatricolato manuale'
                }
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-bold transition-colors shadow-sm cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Inserisci Immatricolato Manuale</span>
              </button>
            )}

            {canEditActiveCompany && (
              <button
                type="button"
                disabled={isSelectedMonthClosed}
                onClick={() => setManualModalOpen(true)}
                title={
                  isSelectedMonthClosed
                    ? 'Mese chiuso: impossibile inserire KM0 / Demo in questo mese'
                    : 'Inserisci auto-immatricolazione KM0 / Demo'
                }
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#B00014] hover:bg-[#8E0010] text-white text-xs font-bold transition-colors shadow-sm cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Inserisci KM0 / Demo</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                printBackOfficeImmatricolatoRegistry(
                  activeCompany,
                  filteredRows,
                  `Filtro: ${viewFilter === 'TUTTE' ? 'Tutti' : viewFilter === 'IMMATRICOLATE' ? 'Immatricolati / Targati' : viewFilter === 'MANUALI' ? 'Immatricolati Manuali (Fuori Venduto)' : viewFilter === 'KM0_DEMO' ? 'KM0 / Demo Aziendali' : 'Da Immatricolare'}${monthFilter !== 'ALL' ? ` · Mese ${monthFilter}` : ''}${searchQuery.trim() ? ` · Ricerca "${searchQuery.trim()}"` : ''}`,
                  userProfile.displayName || userProfile.email
                )
              }
              disabled={filteredRows.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-[#0B1F42]" />
              <span>Stampa</span>
            </button>

            <button
              type="button"
              onClick={() => exportBackOfficeSalesToExcel(activeCompany, filteredRows)}
              disabled={filteredRows.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Esporta Excel</span>
            </button>
          </div>
        </div>

        {/* 4-Card Interactive Clickable Registration KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5 pt-5 border-t border-slate-100">
          {(
            [
              {
                key: 'IMMATRICOLATE' as RegistrationViewFilter,
                title: 'Veicoli Immatricolati / Targati',
                count: kpis.immatricolate,
                subtitle: 'Con targa o CCF registrato',
                baseCls: 'bg-white border-slate-200/90 hover:border-[#0B1F42]/50',
                activeCls: 'bg-slate-100/90 border-[#0B1F42] ring-2 ring-[#0B1F42]/20 shadow-sm',
                titleCls: 'text-slate-600',
                countCls: 'text-[#0B1F42]',
                subCls: 'text-slate-500',
              },
              {
                key: 'KM0_DEMO' as RegistrationViewFilter,
                title: 'KM0 / Demo Aziendali',
                count: kpis.km0Demo,
                subtitle: 'Auto-immatricolazioni aziendali',
                baseCls: 'bg-white border-red-200 hover:border-[#B00014]/60',
                activeCls: 'bg-red-50 border-[#B00014] ring-2 ring-[#B00014]/25 shadow-sm',
                titleCls: 'text-[#B00014]',
                countCls: 'text-[#B00014]',
                subCls: 'text-red-700/80',
              },
              {
                key: 'IN_ATTESA' as RegistrationViewFilter,
                title: 'Contratti da Immatricolare',
                count: kpis.inAttesa,
                subtitle: 'In attesa di targa / CCF',
                baseCls: 'bg-white border-amber-200 hover:border-amber-400',
                activeCls: 'bg-amber-50 border-amber-500 ring-2 ring-amber-400/30 shadow-sm',
                titleCls: 'text-amber-800',
                countCls: 'text-amber-700',
                subCls: 'text-amber-700/80',
              },
              {
                key: 'CON_CCF' as RegistrationViewFilter,
                title: 'Pratiche con CCF Registrato',
                count: kpis.conCcf,
                subtitle: 'Numero o data CCF inserito',
                baseCls: 'bg-white border-emerald-200 hover:border-emerald-400',
                activeCls: 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-400/30 shadow-sm',
                titleCls: 'text-emerald-800',
                countCls: 'text-emerald-700',
                subCls: 'text-emerald-700/80',
              },
            ] as const
          ).map((card) => {
            const isActive = viewFilter === card.key;
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => {
                  setViewFilter((prev) => (prev === card.key ? 'TUTTE' : card.key));
                  window.setTimeout(() => {
                    tableSectionRef.current?.scrollIntoView({
                      behavior: 'smooth',
                      block: 'nearest',
                    });
                  }, 40);
                }}
                aria-pressed={isActive}
                className={`text-left p-3.5 rounded-2xl border transition-all cursor-pointer ${
                  isActive ? card.activeCls : card.baseCls
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className={`text-[11px] font-bold uppercase tracking-wider ${card.titleCls}`}>
                    {card.title}
                  </span>
                  {isActive && (
                    <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#0B1F42] text-white shrink-0">
                      Attivo
                    </span>
                  )}
                </div>
                <div
                  className={`font-mono tabular-nums text-2xl font-extrabold mt-1 ${card.countCls}`}
                >
                  {card.count}
                </div>
                <div className={`text-[11px] mt-0.5 ${card.subCls}`}>
                  {isActive ? 'Clicca di nuovo per mostrare tutti' : card.subtitle}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <BackOfficeMonthClosedBanner
        company={activeCompany}
        section="contratti_immatricolato"
        selectedMonth={monthFilter}
        closures={monthClosures}
        userProfile={userProfile}
        onChanged={(msg) => setFeedbackMsg(msg)}
        onSelectMonth={(ym) => setMonthFilter(ym)}
      />

      {/* Contract Number Recall Bar */}
      <section
        ref={recallPanelRef}
        className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm space-y-4"
      >
        <form onSubmit={handleRecallByNumber} className="space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1">
              <label className="block text-xs font-display font-extrabold text-[#0B1F42] mb-1.5">
                Richiama Contratto per Numero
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
                  placeholder="Cerca n° contratto, cognome/nome, telaio, targa, cod. fiscale o P.IVA..."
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
              <FileCheck2 className="w-4 h-4" />
              <span>Richiama Contratto</span>
            </button>
          </div>

          {/* Instant Matching Suggestions */}
          {recallInput.trim().length > 0 &&
            recallSuggestions.length > 0 &&
            (!draft || draft.numeroContratto.toUpperCase() !== recallInput.trim().toUpperCase()) && (
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 bg-slate-50/70 overflow-hidden">
                {recallSuggestions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelectSaleForRecall(s, false)}
                    className="w-full px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-white transition-colors cursor-pointer text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2.5">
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
                    <div className="font-mono text-[11px] text-slate-500">
                      {s.targa ? `Targa ${s.targa}` : 'Da targare'}
                      {s.numeroCcf ? ` · CCF ${s.numeroCcf}` : ''}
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

        {/* Feedback / Error banners */}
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

        {/* Active Recalled Contract Registration Form */}
        {draft && selectedSaleId && (
          <form
            onSubmit={handleSaveRecalledContract}
            className="border border-slate-300 rounded-2xl overflow-hidden bg-white"
          >
            {/* Recalled Contract Summary Strip */}
            <div className="bg-[#0B1F42] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                  <span className="font-mono text-sm font-extrabold text-white">
                    {draft.numeroContratto}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Data {formatDateIT(draft.dataContratto)}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {selectedSaleIsAutoReg && selectedSaleDoc
                      ? getAutoImmatricolazioneLabel(selectedSaleDoc)
                      : selectedSaleIsManualImm
                        ? 'Immatricolato Manuale (Fuori Venduto)'
                        : BO_SALE_CHANNEL_LABELS[draft.canaleVendita]}
                  </span>
                </div>
                <div className="text-sm font-bold text-white">
                  {draft.clienteNome}{' '}
                  <span className="font-normal text-slate-300">
                    — {draft.marca} {draft.modello}
                    {draft.allestimento ? ` ${draft.allestimento}` : ''}
                  </span>
                </div>
                <div className="text-[11px] text-slate-300">
                  Venditore: <strong className="text-white">{draft.venditoreNome}</strong>
                  <span aria-hidden="true"> · </span>
                  Fatturato:{' '}
                  <strong className="font-mono text-white">{formatEuro(draft.fatturato)}</strong>
                  <span aria-hidden="true"> · </span>
                  OCF:{' '}
                  <strong className="font-mono text-white">
                    {[
                      draft.numeroOcf ? `N° ${draft.numeroOcf}` : '',
                      draft.dataOcf ? formatDateIT(draft.dataOcf) : '',
                    ]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </strong>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedSaleIsManualImm &&
                  selectedSaleDoc &&
                  canModifyManualImm &&
                  !selectedSaleImmLocked && (
                    <button
                      type="button"
                      onClick={() => handleOpenEditManualImm(selectedSaleDoc)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#B00014] hover:bg-red-800 text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Modifica Scheda Completa</span>
                    </button>
                  )}
                <button
                  type="button"
                  onClick={() =>
                    printBackOfficeSingleContract(
                      draft,
                      userProfile.displayName || userProfile.email,
                      '1° Gestione Contratti Back Office · b) Immatricolato'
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
                    setDraft(null);
                    setSaveError(null);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Chiudi Riga</span>
                </button>
              </div>
            </div>

            <div className="p-5 space-y-5">
              {selectedSaleImmLocked && (
                <div className="bg-red-50 border border-red-300 text-[#B00014] rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2">
                  <Lock className="w-4 h-4 shrink-0" />
                  <span>
                    Il mese di immatricolazione di questa pratica è CHIUSO: i dati sono bloccati in
                    sola lettura. Solo Massimiliano Canaccini può riaprire il mese.
                  </span>
                </div>
              )}

              {/* Dati Immatricolazione: CCF, DATA CCF, TARGA, TELAIO, DATA IMMATRICOLAZIONE */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-extrabold text-[#0B1F42]">
                    Dati Immatricolazione — CCF, Data CCF, Targa e Telaio
                  </h2>
                  <span className="text-[11px] text-slate-500">
                    Compila i campi di targatura e conferma il salvataggio
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#B00014] mb-1">CCF</label>
                    <input
                      type="text"
                      disabled={!canEditRecalled}
                      value={draft.numeroCcf}
                      onChange={(e) =>
                        setDraft((p) =>
                          p ? { ...p, numeroCcf: e.target.value.toUpperCase() } : p
                        )
                      }
                      placeholder="es. CCF-2026/0145"
                      className="w-full px-3 py-2 rounded-xl border border-[#B00014]/45 bg-white font-mono text-xs font-bold uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#B00014] mb-1">
                      DATA CCF
                    </label>
                    <input
                      type="date"
                      disabled={!canEditRecalled}
                      value={draft.dataCcf}
                      onChange={(e) =>
                        setDraft((p) => (p ? { ...p, dataCcf: e.target.value } : p))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-[#B00014]/45 bg-white text-xs font-semibold text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">
                      TARGA
                    </label>
                    <input
                      type="text"
                      disabled={!canEditRecalled}
                      value={draft.targa}
                      onChange={(e) =>
                        setDraft((p) => (p ? { ...p, targa: e.target.value.toUpperCase() } : p))
                      }
                      placeholder="es. GX123AB"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs font-bold uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">
                      TELAIO
                    </label>
                    <input
                      type="text"
                      disabled={!canEditRecalled}
                      value={draft.telaio}
                      onChange={(e) =>
                        setDraft((p) => (p ? { ...p, telaio: e.target.value.toUpperCase() } : p))
                      }
                      placeholder="es. ZFA3120000J123456"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Data Immatricolazione
                    </label>
                    <input
                      type="date"
                      disabled={!canEditRecalled}
                      value={draft.dataImmatricolazione}
                      onChange={(e) =>
                        setDraft((p) =>
                          p ? { ...p, dataImmatricolazione: e.target.value } : p
                        )
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                    />
                  </div>
                </div>
              </div>

              {/* Campagne da Incassare — visibile qui per Auto-Immatricolazioni KM0/Demo e Immatricolati Manuali */}
              {(selectedSaleIsAutoReg || selectedSaleIsManualImm) && (
                <div className="pt-4 border-t border-slate-200 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-extrabold text-[#0B1F42]">
                        Campagne &amp; Premi da Incassare ({draft.campagne.length})
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        Importi previsti per questa{' '}
                        {selectedSaleIsAutoReg
                          ? getAutoImmatricolazioneLabel(selectedSaleDoc!)
                          : 'immatricolazione manuale fuori Venduto'}
                        . Gli incassi effettivi con documento fiscale si caricano in{' '}
                        <strong>c) Incasso Campagne e Premi</strong>.
                      </p>
                    </div>
                    {canEditRecalled && draft.campagne.length < MAX_CAMPAIGNS_PER_SALE && (
                      <button
                        type="button"
                        onClick={handleAddRecalledCampaign}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#0B1F42] text-[#0B1F42] hover:bg-[#0B1F42] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Aggiungi Campagna</span>
                      </button>
                    )}
                  </div>

                  {draft.campagne.length === 0 ? (
                    <div className="text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl px-4 py-4">
                      Nessuna campagna prevista inserita.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {draft.campagne.map((c, idx) => {
                        const gestione: BackOfficeCampaignManagementMode =
                          c.modalitaGestione === 'AUTOMATICA' ? 'AUTOMATICA' : 'A_RICHIESTA';
                        return (
                          <div
                            key={c.id}
                            className="p-3 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-[11px] font-extrabold text-[#0B1F42]">
                                  Campagna #{idx + 1}
                                </span>
                                <div
                                  className="inline-flex items-center p-0.5 bg-white rounded-lg border border-slate-300"
                                  role="group"
                                  aria-label="Modalità gestione campagna"
                                >
                                  {(
                                    ['AUTOMATICA', 'A_RICHIESTA'] as BackOfficeCampaignManagementMode[]
                                  ).map((mode) => {
                                    const active = gestione === mode;
                                    return (
                                      <button
                                        key={mode}
                                        type="button"
                                        disabled={!canEditRecalled}
                                        onClick={() =>
                                          handleUpdateRecalledCampaign(c.id, {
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
                              </div>

                              {canEditRecalled && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveRecalledCampaign(c.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-[#B00014] hover:bg-red-50 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Rimuovi</span>
                                </button>
                              )}
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                              <div>
                                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                  Tipologia
                                </label>
                                <select
                                  disabled={!canEditRecalled}
                                  value={c.tipologia}
                                  onChange={(e) =>
                                    handleUpdateRecalledCampaign(c.id, {
                                      tipologia: e.target.value as BackOfficeCampaignType,
                                    })
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#0B1F42]"
                                >
                                  {(
                                    Object.keys(BO_CAMPAIGN_TYPE_LABELS) as BackOfficeCampaignType[]
                                  ).map((tp) => (
                                    <option key={tp} value={tp}>
                                      {BO_CAMPAIGN_TYPE_LABELS[tp]}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                  Codice Campagna
                                </label>
                                <input
                                  type="text"
                                  disabled={!canEditRecalled}
                                  value={c.codiceCampagna}
                                  onChange={(e) =>
                                    handleUpdateRecalledCampaign(c.id, {
                                      codiceCampagna: e.target.value.toUpperCase(),
                                    })
                                  }
                                  placeholder="es. KM0-2026-12"
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs uppercase text-[#0B1F42]"
                                />
                              </div>

                              <div>
                                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                  Descrizione
                                </label>
                                <input
                                  type="text"
                                  disabled={!canEditRecalled}
                                  value={c.descrizione}
                                  onChange={(e) =>
                                    handleUpdateRecalledCampaign(c.id, {
                                      descrizione: e.target.value,
                                    })
                                  }
                                  placeholder="Descrizione campagna"
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-[#0B1F42]"
                                />
                              </div>

                              <div>
                                <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                  Importo Previsto (€)
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  disabled={!canEditRecalled}
                                  value={c.importoAtteso || ''}
                                  onChange={(e) =>
                                    handleUpdateRecalledCampaign(c.id, {
                                      importoAtteso: parseFloat(e.target.value) || 0,
                                    })
                                  }
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs text-right font-bold text-[#0B1F42]"
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Save Footer */}
              {canEditRecalled && (
                <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSaleId(null);
                      setDraft(null);
                    }}
                    className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    Annulla
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#B00014] hover:bg-[#8E0010] text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer shadow-sm"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Salvataggio...' : 'Salva Dati Immatricolazione'}</span>
                  </button>
                </div>
              )}
            </div>
          </form>
        )}
      </section>

      {loadError && (
        <div className="bg-red-50 border border-red-200 text-[#B00014] rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Registry Table */}
      <section
        ref={tableSectionRef}
        className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden"
      >
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="inline-flex flex-wrap items-center p-1 bg-slate-100 rounded-xl border border-slate-200 self-start">
            {(
              [
                ['IMMATRICOLATE', `Immatricolate / Con CCF (${kpis.immatricolate})`],
                ['MANUALI', `Imm. Manuali (${kpis.manuali})`],
                ['KM0_DEMO', `KM0 / Demo Aziendali (${kpis.km0Demo})`],
                ['IN_ATTESA', `Da immatricolare (${kpis.inAttesa})`],
                ['CON_CCF', `Con CCF (${kpis.conCcf})`],
                ['TUTTE', `Tutti (${activeSales.length})`],
              ] as Array<[RegistrationViewFilter, string]>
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
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 focus:outline-none focus:border-[#0B1F42]"
            >
              <option value="ALL">Tutti i mesi</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {formatBackOfficeMonthLabel(m)}
                  {closedMonthsSet.has(m) ? ' (CHIUSO)' : ''}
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
            Caricamento registro immatricolazioni in corso...
          </div>
        ) : filteredRows.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Car className="w-8 h-8 text-slate-300 mx-auto" />
            <div className="text-sm font-bold text-[#0B1F42]">
              Nessun contratto presente nel filtro selezionato
            </div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Usa il campo <strong>Richiama Contratto per Numero</strong> qui sopra oppure seleziona{' '}
              <strong>Da immatricolare</strong> per inserire CCF, Data CCF, Targa e Telaio.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <th className="py-3 px-4">N° Contratto</th>
                  <th className="py-3 px-4">Cliente &amp; Veicolo</th>
                  <th className="py-3 px-4">CCF &amp; Data CCF</th>
                  <th className="py-3 px-4">Targa &amp; Telaio</th>
                  <th className="py-3 px-4">Data Immatricolazione</th>
                  <th className="py-3 px-4 text-right">Azione</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRows.map((sale) => {
                  const isSelected = sale.id === selectedSaleId;
                  const rowImmLocked = isSaleImmMonthClosed(sale);
                  return (
                    <tr
                      key={sale.id}
                      className={`transition-colors ${
                        isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 px-4 align-top">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-extrabold text-[#0B1F42]">
                            {sale.numeroContratto}
                          </span>
                          {rowImmLocked && (
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-red-100 border border-red-200 text-[#B00014] text-[10px] font-extrabold uppercase"
                              title="Mese chiuso: sola lettura"
                            >
                              <Lock className="w-2.5 h-2.5" />
                              Chiuso
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {formatDateIT(sale.dataContratto)} ·{' '}
                          {isAutoImmatricolazione(sale) ? (
                            <span className="font-bold text-[#B00014]">
                              {getAutoImmatricolazioneLabel(sale)}
                            </span>
                          ) : isManualImmatricolazione(sale) ? (
                            <span className="font-bold text-[#0B1F42]">
                              Immatricolato Manuale (Fuori Venduto)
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
                          {sale.allestimento ? ` ${sale.allestimento}` : ''}
                          {!isAutoImmatricolazione(sale) && sale.venditoreNome
                            ? ` · ${sale.venditoreNome}`
                            : ''}
                        </div>
                        {(isAutoImmatricolazione(sale) || isManualImmatricolazione(sale)) &&
                          (sale.totaleCampagneAtteso || 0) > 0 && (
                            <div className="text-[11px] font-mono text-emerald-700 font-semibold mt-0.5 tabular-nums">
                              Campagne da incassare: {formatEuro(sale.totaleCampagneAtteso)}
                              {(sale.totaleRipianamentoResiduo || 0) > 0
                                ? ` (Res. ${formatEuro(sale.totaleRipianamentoResiduo)})`
                                : ' (Saldate)'}
                            </div>
                          )}
                      </td>
                      <td className="py-3 px-4 align-top font-mono tabular-nums">
                        <div className="font-bold text-[#0B1F42]">{sale.numeroCcf || '—'}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Data CCF: {formatDateIT(sale.dataCcf)}
                        </div>
                      </td>
                      <td className="py-3 px-4 align-top font-mono tabular-nums">
                        <div className="font-bold text-slate-900">
                          {sale.targa || 'Da targare'}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {sale.telaio || '—'}
                        </div>
                      </td>
                      <td className="py-3 px-4 align-top font-mono tabular-nums text-slate-700">
                        {formatDateIT(sale.dataImmatricolazione)}
                      </td>
                      <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {isManualImmatricolazione(sale) &&
                            canModifyManualImm &&
                            !rowImmLocked && (
                              <button
                                type="button"
                                onClick={() => handleOpenEditManualImm(sale)}
                                title="Modifica scheda completa immatricolato manuale"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#0B1F42]/35 bg-white hover:bg-[#0B1F42] hover:text-white text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Modifica</span>
                              </button>
                            )}
                          <button
                            type="button"
                            onClick={() =>
                              printBackOfficeSingleContract(
                                sale,
                                userProfile.displayName || userProfile.email,
                                '1° Gestione Contratti Back Office · b) Immatricolato'
                              )
                            }
                            title="Stampa scheda contratto"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-600 hover:text-[#0B1F42] transition-colors cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Stampa</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectSaleForRecall(sale, true)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] transition-colors cursor-pointer"
                          >
                            <FileCheck2 className="w-3.5 h-3.5" />
                            <span>
                              {!rowImmLocked &&
                              (canEditActiveCompany ||
                                (isManualImmatricolazione(sale) && canModifyManualImm))
                                ? 'Richiama'
                                : 'Dettaglio'}
                            </span>
                          </button>
                          {isOwnerAdmin && !rowImmLocked && (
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
      <BackOfficeManualAutoRegModal
        open={manualModalOpen}
        company={activeCompany}
        catalog={catalog}
        userProfile={userProfile}
        onClose={() => setManualModalOpen(false)}
        onCreated={({ numeroContratto, kind }) => {
          setViewFilter('IMMATRICOLATE');
          setFeedbackMsg(
            `Immatricolazione ${kind === 'DEMO' ? 'Demo' : 'KM0'} (${numeroContratto}) registrata con successo e disponibile anche in Incasso Campagne e Premi.`
          );
        }}
      />

      <BackOfficeSaleFormModal
        open={manualImmModalOpen}
        editingSaleId={manualImmEditingId}
        draft={manualImmDraft}
        setDraft={setManualImmDraft}
        canEdit={manualImmEditingId ? canModifyManualImm : canCreateManualImm}
        userProfile={userProfile}
        catalog={catalog}
        staffList={staffList}
        saving={manualImmSaving}
        deleting={manualImmDeleting}
        formError={manualImmFormError}
        confirmDeleteInModal={manualImmConfirmDelete}
        setConfirmDeleteInModal={setManualImmConfirmDelete}
        onClose={() => {
          setManualImmModalOpen(false);
          setManualImmConfirmDelete(false);
        }}
        onSubmit={handleSubmitManualImm}
        onDelete={handleDeleteManualImmFromModal}
        formMode="immatricolato_manuale"
        onOpenCatalogImport={
          canEditActiveCompany
            ? (targetTab) => {
                setCatalogModalTab(targetTab);
                setCatalogModalOpen(true);
              }
            : undefined
        }
      />

      <BackOfficeCatalogModal
        open={catalogModalOpen}
        company={activeCompany}
        catalog={catalog}
        userProfile={userProfile}
        initialTab={catalogModalTab}
        onClose={() => setCatalogModalOpen(false)}
        onSaved={(msg) => setFeedbackMsg(msg)}
      />
    </div>
  );
};
