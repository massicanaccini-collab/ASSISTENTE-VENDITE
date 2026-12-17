import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Building2,
  CheckCircle2,
  Download,
  Eye,
  FileSpreadsheet,
  FolderUp,
  Lock,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  printBackOfficeSingleContract,
  printBackOfficeVendutoRegistry,
} from '../../services/backOfficePrintService';
import {
  BO_NUOVA_4M_SALE_TYPE_LABELS,
  BO_RIPIANAMENTO_SUMMARY_LABELS,
  BO_SALE_CHANNEL_LABELS,
  BO_SALE_COMPANY_META,
  BO_SALE_PAYMENT_LABELS,
  BO_USED_TYPE_META,
  BO_VEHICLE_AVAILABILITY_LABELS,
  cancelBackOfficeSaleWithStorno,
  canCreateBackOfficeVendutoForCompany,
  canEditBackOfficeSaleForCompany,
  canModifyBackOfficeVendutoForCompany,
  createBackOfficeSale,
  createEmptySalesCatalog,
  deleteBackOfficeSale,
  exportBackOfficeSalesToExcel,
  getAllowedBackOfficeSaleChannels,
  getAllowedBackOfficeSaleCompanies,
  isAutoImmatricolazione,
  isBackOfficeOwnerAdmin,
  isContractReversed,
  isFiPaymentMethod,
  isManualFiLiquidazione,
  isManualImmatricolazione,
  isSameRegistrationMonth,
  isStornoContract,
  matchesBackOfficeSaleSearch,
  purgeBackOfficeSalesAndCounters,
  subscribeBackOfficeSales,
  subscribeBackOfficeSalesCatalog,
  updateBackOfficeSale,
  varyBackOfficeSaleDifferentMonth,
} from '../../services/backOfficeSalesService';
import { subscribeBackOfficeMonthClosures } from '../../services/backOfficeMonthClosureService';
import { subscribeActiveStaffDirectory } from '../../services/vgfService';
import type {
  BackOfficeMonthClosureDoc,
  BackOfficeSaleChannel,
  BackOfficeSaleCompany,
  BackOfficeSaleDoc,
  BackOfficeSaleDraft,
  BackOfficeSalesCatalogDoc,
  StaffDirectoryEntryDoc,
  UserProfileDoc,
} from '../../types';
import { DealershipCompanyLogo } from '../BrandLogos';
import { BackOfficeCatalogModal, type BackOfficeCatalogTab } from './BackOfficeCatalogModal';
import {
  BackOfficeMonthClosedBanner,
  BackOfficeMonthClosureButton,
} from './BackOfficeMonthClosureControl';
import { BackOfficeSaleFormModal } from './BackOfficeSaleFormModal';

interface BackOfficeSalesWorkspaceProps {
  userProfile: UserProfileDoc;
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

function formatMonthLabel(ym: string): string {
  if (!/^\d{4}-\d{2}$/.test(ym)) return ym;
  const [y, m] = ym.split('-');
  const months = [
    'Gennaio',
    'Febbraio',
    'Marzo',
    'Aprile',
    'Maggio',
    'Giugno',
    'Luglio',
    'Agosto',
    'Settembre',
    'Ottobre',
    'Novembre',
    'Dicembre',
  ];
  const idx = Number(m) - 1;
  return `${months[idx] || m} ${y}`;
}

function createInitialDraft(company: BackOfficeSaleCompany): BackOfficeSaleDraft {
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
    statoPratica: 'CONTRATTO',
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
    dataImmatricolazione: '',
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
    campagne: [],
    noteBackOffice: '',
  };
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
    dataConsegna: sale.dataConsegna || '',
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

export const BackOfficeSalesWorkspace: React.FC<BackOfficeSalesWorkspaceProps> = ({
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
    () => allowedCompanies[0] ?? 'PALMUCCI SPA'
  );
  const [sales, setSales] = useState<BackOfficeSaleDoc[]>([]);
  const [catalog, setCatalog] = useState<BackOfficeSalesCatalogDoc>(() =>
    createEmptySalesCatalog(allowedCompanies[0] ?? 'PALMUCCI SPA')
  );
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [monthClosures, setMonthClosures] = useState<BackOfficeMonthClosureDoc[]>([]);

  // Active staff directory for seller autocomplete
  const [staffList, setStaffList] = useState<StaffDirectoryEntryDoc[]>([]);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [channelFilter, setChannelFilter] = useState<'ALL' | BackOfficeSaleChannel>('ALL');

  // Create / Variation / Read-only Detail Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSaleId, setEditingSaleId] = useState<string | null>(null);
  const [modalReadOnly, setModalReadOnly] = useState(false);
  const [variationMode, setVariationMode] = useState<'none' | 'same_month' | 'cross_month'>('none');
  const [variationSourceSale, setVariationSourceSale] = useState<BackOfficeSaleDoc | null>(null);
  const [variationReason, setVariationReason] = useState('');
  const [draft, setDraft] = useState<BackOfficeSaleDraft>(() =>
    createInitialDraft(allowedCompanies[0] ?? 'PALMUCCI SPA')
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteInModal, setConfirmDeleteInModal] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Annullamento Modal
  const [cancelTargetSale, setCancelTargetSale] = useState<BackOfficeSaleDoc | null>(null);
  const [cancelDate, setCancelDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [cancelReason, setCancelReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  // Owner-only (massi.canaccini@gmail.com) Permanent Delete / Test Wipe State
  const isOwnerAdmin = useMemo(() => isBackOfficeOwnerAdmin(userProfile), [userProfile]);
  const [ownerDeleteTarget, setOwnerDeleteTarget] = useState<BackOfficeSaleDoc | null>(null);
  const [ownerDeletingSingle, setOwnerDeletingSingle] = useState(false);
  const [ownerDeleteError, setOwnerDeleteError] = useState<string | null>(null);

  const [purgeModalOpen, setPurgeModalOpen] = useState(false);
  const [purgeScope, setPurgeScope] = useState<'FILTERED' | 'ALL_COMPANY'>('ALL_COMPANY');
  const [purgeResetCounters, setPurgeResetCounters] = useState(true);
  const [purging, setPurging] = useState(false);
  const [purgeError, setPurgeError] = useState<string | null>(null);

  // Import Catalogs Modal (Venditori, Salonisti, Codici Modello/Allestimento, Servizi Accessori)
  const [catalogModalOpen, setCatalogModalOpen] = useState(false);
  const [catalogModalTab, setCatalogModalTab] = useState<BackOfficeCatalogTab>('venditori');

  useEffect(() => {
    if (allowedCompanies.length > 0 && !allowedCompanies.includes(activeCompany)) {
      setActiveCompany(allowedCompanies[0]);
    }
  }, [allowedCompanies, activeCompany]);

  // Subscribe to sales for activeCompany
  useEffect(() => {
    if (!allowedCompanies.includes(activeCompany)) {
      setSales([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    const unsub = subscribeBackOfficeSales(
      activeCompany,
      (items) => {
        setSales(items);
        setLoading(false);
      },
      (err) => {
        setErrorMsg(err.message || 'Errore nel caricamento del registro vendite.');
        setLoading(false);
      }
    );
    return () => unsub();
  }, [activeCompany, allowedCompanies]);

  // Subscribe to imported catalogs for activeCompany
  useEffect(() => {
    if (!allowedCompanies.includes(activeCompany)) {
      setCatalog(createEmptySalesCatalog(activeCompany));
      return;
    }
    const unsub = subscribeBackOfficeSalesCatalog(
      activeCompany,
      (docData) => setCatalog(docData),
      () => setCatalog(createEmptySalesCatalog(activeCompany))
    );
    return () => unsub();
  }, [activeCompany, allowedCompanies]);

  // Subscribe to active staff directory
  useEffect(() => {
    const unsub = subscribeActiveStaffDirectory(
      (list) => setStaffList(list),
      () => {}
    );
    return () => unsub();
  }, []);

  // Subscribe to monthly closures for contratti_venduto
  useEffect(() => {
    if (!allowedCompanies.includes(activeCompany)) {
      setMonthClosures([]);
      return;
    }
    const unsub = subscribeBackOfficeMonthClosures(
      activeCompany,
      'contratti_venduto',
      (items) => setMonthClosures(items),
      () => setMonthClosures([])
    );
    return () => unsub();
  }, [activeCompany, allowedCompanies]);

  const closedMonthsSet = useMemo(() => {
    const set = new Set<string>();
    for (const c of monthClosures) {
      if (c.closed) set.add(c.month);
    }
    return set;
  }, [monthClosures]);
  const isSelectedMonthClosed = monthFilter !== 'ALL' && closedMonthsSet.has(monthFilter);

  const canEditActiveCompany = canEditBackOfficeSaleForCompany(userProfile, activeCompany);
  const canCreateVenduto = canCreateBackOfficeVendutoForCompany(userProfile, activeCompany);
  const canModifyVenduto = canModifyBackOfficeVendutoForCompany(userProfile, activeCompany);
  const companyMeta = BO_SALE_COMPANY_META[activeCompany];

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const s of sales) {
      if (
        isAutoImmatricolazione(s) ||
        isManualImmatricolazione(s) ||
        isManualFiLiquidazione(s)
      ) {
        continue;
      }
      if (s.meseCompetenza) set.add(s.meseCompetenza);
    }
    for (const c of monthClosures) {
      if (c.closed && c.month) set.add(c.month);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [sales, monthClosures]);

  const filteredSales = useMemo(() => {
    return sales.filter((s) => {
      if (
        isAutoImmatricolazione(s) ||
        isManualImmatricolazione(s) ||
        isManualFiLiquidazione(s)
      ) {
        return false;
      }
      if (allowedChannels && !allowedChannels.includes(s.canaleVendita)) return false;
      if (monthFilter !== 'ALL' && s.meseCompetenza !== monthFilter) return false;
      if (channelFilter !== 'ALL' && s.canaleVendita !== channelFilter) return false;
      return matchesBackOfficeSaleSearch(s, searchQuery);
    });
  }, [sales, allowedChannels, searchQuery, monthFilter, channelFilter]);

  // Net algebraic KPIs: positive contracts (+1) + negative storno contracts (-1) net out cleanly!
  const kpis = useMemo(() => {
    let netCount = 0;
    let storniCount = 0;
    let nuovoCount = 0;
    let km0Count = 0;
    let usatoCount = 0;
    let fatturatoTot = 0;
    let deltaTot = 0;
    let serviziTot = 0;
    let serviziMargineTot = 0;
    let attesoTot = 0;

    for (const s of filteredSales) {
      const storno = isStornoContract(s);
      const sign = storno ? -1 : 1;
      // Exclude legacy cancelled contracts that have no storno row; include those WITH storno so +old + (-storno) = 0
      const isLegacyCancelledWithoutStorno =
        !storno && s.statoPratica === 'ANNULLATA' && !s.stornoSaleId && !s.stornoNumeroContratto;
      if (isLegacyCancelledWithoutStorno) continue;

      if (storno) storniCount += 1;
      netCount += sign;
      if (s.canaleVendita === 'NUOVO') nuovoCount += sign;
      else if (s.canaleVendita === 'KM0') km0Count += sign;
      else if (s.canaleVendita === 'USATO') usatoCount += sign;

      fatturatoTot += s.fatturato ?? s.prezzoVendita ?? 0;
      deltaTot += s.delta ?? 0;
      serviziTot += s.totaleServiziAccessori ?? 0;
      serviziMargineTot += s.totaleMargineServiziAccessori ?? 0;
      attesoTot += s.totaleCampagneAtteso || 0;
    }

    return {
      netCount,
      storniCount,
      nuovoCount,
      km0Count,
      usatoCount,
      fatturatoTot,
      deltaTot,
      serviziTot,
      serviziMargineTot,
      attesoTot,
    };
  }, [filteredSales]);

  const handleOpenCreateModal = () => {
    setEditingSaleId(null);
    setModalReadOnly(false);
    setVariationMode('none');
    setVariationSourceSale(null);
    setVariationReason('');
    setDraft(createInitialDraft(activeCompany));
    setFormError(null);
    setConfirmDeleteInModal(false);
    setModalOpen(true);
  };

  const handleOpenReadOnlyModal = (sale: BackOfficeSaleDoc) => {
    setEditingSaleId(sale.id);
    setModalReadOnly(true);
    setVariationMode('none');
    setVariationSourceSale(null);
    setVariationReason('');
    setDraft(saleDocToDraft(sale));
    setFormError(null);
    setConfirmDeleteInModal(false);
    setModalOpen(true);
  };

  const handleOpenDirectEditModal = (sale: BackOfficeSaleDoc) => {
    setEditingSaleId(sale.id);
    setModalReadOnly(false);
    setVariationMode('none');
    setVariationSourceSale(null);
    setVariationReason('');
    setDraft(saleDocToDraft(sale));
    setFormError(null);
    setConfirmDeleteInModal(false);
    setModalOpen(true);
  };

  const handleStartVariazione = (sale: BackOfficeSaleDoc) => {
    setFormError(null);
    setConfirmDeleteInModal(false);
    setModalReadOnly(false);
    setVariationReason('');

    if (isSameRegistrationMonth(sale)) {
      // Stesso mese di registrazione: riapre il contratto in modifica diretta
      setEditingSaleId(sale.id);
      setVariationMode('same_month');
      setVariationSourceSale(sale);
      setDraft(saleDocToDraft(sale));
      setModalOpen(true);
    } else {
      // Mese diverso: prepara il nuovo contratto copiato dal vecchio (al salvataggio crea storno negativo + nuovo contratto)
      const today = new Date().toISOString().slice(0, 10);
      const cloned = saleDocToDraft(sale);
      setEditingSaleId(null);
      setVariationMode('cross_month');
      setVariationSourceSale(sale);
      setDraft({
        ...cloned,
        numeroContratto: '',
        dataContratto: today,
        statoPratica: 'CONTRATTO',
      });
      setModalOpen(true);
    }
  };

  const handleOpenAnnullamento = (sale: BackOfficeSaleDoc) => {
    setCancelTargetSale(sale);
    setCancelDate(new Date().toISOString().slice(0, 10));
    setCancelReason('');
    setCancelError(null);
  };

  const handleConfirmAnnullamento = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTargetSale) return;
    setCancelling(true);
    setCancelError(null);
    try {
      const res = await cancelBackOfficeSaleWithStorno(
        cancelTargetSale,
        cancelReason,
        cancelDate,
        userProfile
      );
      setCancelTargetSale(null);
      setFeedbackMsg(
        `Contratto ${cancelTargetSale.numeroContratto} annullato: creato contratto in negativo ${res.stornoNumeroContratto} a storno totale.`
      );
    } catch (err) {
      setCancelError(
        err instanceof Error ? err.message : 'Errore durante l’annullamento del contratto.'
      );
    } finally {
      setCancelling(false);
    }
  };

  const handleSaveSale = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      if (variationMode === 'cross_month' && variationSourceSale) {
        const res = await varyBackOfficeSaleDifferentMonth(
          variationSourceSale,
          draft,
          variationReason,
          userProfile
        );
        setFeedbackMsg(
          `Variazione mese diverso completata: creato storno negativo ${res.stornoNumeroContratto} e generato nuovo contratto ${res.newNumeroContratto}.`
        );
      } else if (editingSaleId) {
        await updateBackOfficeSale(editingSaleId, draft, userProfile, {
          preserveExistingFiFields: true,
        });
        setFeedbackMsg(
          variationMode === 'same_month'
            ? `Variazione nel mese salvata sul contratto ${draft.numeroContratto}.`
            : `Contratto ${draft.numeroContratto ? `${draft.numeroContratto} ` : ''}aggiornato correttamente.`
        );
      } else {
        const created = await createBackOfficeSale(draft, userProfile);
        setFeedbackMsg(
          `Nuova vendita registrata in ${BO_SALE_COMPANY_META[draft.company].societa} — Contratto N° ${created.numeroContratto}.`
        );
      }
      setModalOpen(false);
      setVariationMode('none');
      setVariationSourceSale(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Errore nel salvataggio della vendita.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSale = async () => {
    if (!editingSaleId) return;
    setDeleting(true);
    setFormError(null);
    try {
      await deleteBackOfficeSale(editingSaleId, draft.company, userProfile);
      setModalOpen(false);
      setFeedbackMsg('Registrazione vendita eliminata dal registro Back Office.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Errore durante l’eliminazione.');
    } finally {
      setDeleting(false);
    }
  };

  const handleConfirmOwnerDeleteSingle = async () => {
    if (!ownerDeleteTarget || !isOwnerAdmin) return;
    setOwnerDeletingSingle(true);
    setOwnerDeleteError(null);
    try {
      await deleteBackOfficeSale(ownerDeleteTarget.id, ownerDeleteTarget.company, userProfile);
      setFeedbackMsg(
        `Scrittura ${ownerDeleteTarget.numeroContratto} (${ownerDeleteTarget.clienteNome}) cancellata definitivamente dal database.`
      );
      setOwnerDeleteTarget(null);
    } catch (err) {
      setOwnerDeleteError(
        err instanceof Error ? err.message : 'Errore durante la cancellazione definitiva.'
      );
    } finally {
      setOwnerDeletingSingle(false);
    }
  };

  const handleConfirmOwnerPurge = async () => {
    if (!isOwnerAdmin) return;
    const targets = purgeScope === 'FILTERED' ? filteredSales : sales;
    if (targets.length === 0) return;
    setPurging(true);
    setPurgeError(null);
    try {
      const res = await purgeBackOfficeSalesAndCounters(
        activeCompany,
        targets,
        purgeResetCounters,
        userProfile
      );
      setPurgeModalOpen(false);
      setFeedbackMsg(
        `Cancellate definitivamente ${res.deletedSales} scritture di prova per ${companyMeta.shortLabel}${
          res.resetCountersCount > 0
            ? ` e azzerati ${res.resetCountersCount} contatori numerazione contratti`
            : ''
        }.`
      );
    } catch (err) {
      setPurgeError(
        err instanceof Error ? err.message : 'Errore durante la cancellazione delle scritture.'
      );
    } finally {
      setPurging(false);
    }
  };

  if (allowedCompanies.length === 0) {
    return (
      <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-2">
        <Building2 className="w-8 h-8 text-slate-400 mx-auto" />
        <h2 className="font-display text-lg font-extrabold text-[#0B1F42]">
          SUITE REPARTO BACK OFFICE — Accesso Riservato
        </h2>
        <p className="text-xs text-slate-500">
          Questa area è accessibile esclusivamente ai Referenti Back Office, all’F&amp;I Manager
          (operatività piena) e in sola visione ai Responsabili Vendite Nuovo/Usato e ai Titolari.
        </p>
      </div>
    );
  }

  return (
    <div className="max-w-[1680px] mx-auto space-y-6">
      {/* Top Header & Exclusive 2-Company Switcher (PALMUCCI SPA vs NUOVA 4M SRL) */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(11,31,66,0.05)] space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500">
              1° Gestione Contratti Back Office · a) Venduto · {companyMeta.societa} ·{' '}
              {canEditActiveCompany
                ? 'Operatività Piena'
                : canCreateVenduto
                  ? 'Inserimento e Modifica Venduto Abilitati'
                  : isOwnerAdmin
                    ? 'Modifica Venduto Abilitata'
                    : 'Solo Visione'}
            </div>
            <h1 className="font-display text-2xl sm:text-[26px] font-extrabold text-[#0B1F42] tracking-tight">
              Registro Contratti Venduto — {companyMeta.shortLabel}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed">
              Registrazione vendite con numerazione automatica, servizi accessori, OCF e gestione{' '}
              <strong>Variazioni</strong> (modifica diretta nel mese o storno negativo + nuovo
              contratto su mese diverso) e <strong>Annullamenti</strong> a storno totale.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {canEditActiveCompany && (
              <button
                type="button"
                onClick={() => {
                  setCatalogModalTab('venditori');
                  setCatalogModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap"
              >
                <FolderUp className="w-4 h-4 text-[#0B1F42]" />
                <span>Importa Anagrafiche &amp; Codici</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                printBackOfficeVendutoRegistry(
                  activeCompany,
                  filteredSales,
                  `Mese: ${monthFilter === 'ALL' ? 'Tutti' : monthFilter} · Canale: ${channelFilter === 'ALL' ? 'Tutti' : BO_SALE_CHANNEL_LABELS[channelFilter]}${searchQuery.trim() ? ` · Ricerca "${searchQuery.trim()}"` : ''}`,
                  userProfile.displayName || userProfile.email
                )
              }
              disabled={filteredSales.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Printer className="w-4 h-4 text-[#0B1F42]" />
              <span>Stampa</span>
            </button>

            <button
              type="button"
              onClick={() => exportBackOfficeSalesToExcel(activeCompany, filteredSales)}
              disabled={filteredSales.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="w-4 h-4 text-emerald-700" />
              <span>Esporta Excel (.xlsx)</span>
            </button>

            {isOwnerAdmin && (
              <button
                type="button"
                onClick={() => {
                  setPurgeScope(sales.length === filteredSales.length ? 'ALL_COMPANY' : 'FILTERED');
                  setPurgeResetCounters(true);
                  setPurgeError(null);
                  setPurgeModalOpen(true);
                }}
                disabled={sales.length === 0}
                title="Riservato al titolare: cancella scritture di prova e azzera i contatori"
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-[#B00014]/50 bg-red-50/70 hover:bg-[#B00014] hover:text-white text-xs font-bold text-[#B00014] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
              >
                <Trash2 className="w-4 h-4" />
                <span>Cancella Scritture</span>
              </button>
            )}

            <BackOfficeMonthClosureButton
              company={activeCompany}
              section="contratti_venduto"
              selectedMonth={monthFilter}
              availableMonths={availableMonths}
              closures={monthClosures}
              userProfile={userProfile}
              onChanged={(msg) => setFeedbackMsg(msg)}
              onSelectMonth={(ym) => setMonthFilter(ym)}
            />

            {canCreateVenduto && (
              <button
                type="button"
                disabled={isSelectedMonthClosed}
                onClick={handleOpenCreateModal}
                title={
                  isSelectedMonthClosed
                    ? 'Mese chiuso: impossibile registrare nuove vendite in questo mese'
                    : 'Registra una nuova vendita'
                }
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0B1F42] hover:bg-[#B00014] text-white text-xs font-bold transition-colors cursor-pointer shadow-xs whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed"
              >
                <Plus className="w-4 h-4" />
                <span>Registra Vendita</span>
              </button>
            )}
          </div>
        </div>

        {/* Dedicated Company Selector (only multi-company roles see both; company referents see only their own company) */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5">
            {allowedCompanies.length > 1 ? (
              allowedCompanies.map((comp) => {
                const selected = comp === activeCompany;
                const logoKey = comp === 'PALMUCCI SPA' ? 'palmucci' : 'nuova-4m';
                return (
                  <button
                    key={comp}
                    type="button"
                    onClick={() => {
                      setActiveCompany(comp);
                      setMonthFilter('ALL');
                    }}
                    className={`flex items-center gap-3 px-4 py-2.5 rounded-xl border transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#F1F5F9] border-[#0B1F42] ring-1 ring-[#0B1F42]/20'
                        : 'bg-white border-slate-200 hover:border-slate-300 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <DealershipCompanyLogo companyId={logoKey} size="sm" />
                    <div className="text-left">
                      <div className="font-display text-xs font-extrabold text-[#0B1F42] whitespace-nowrap">
                        {BO_SALE_COMPANY_META[comp].societa}
                      </div>
                      <div className="text-[11px] text-slate-500 whitespace-nowrap">
                        {comp === 'PALMUCCI SPA'
                          ? 'Stellantis · Leapmotor · Mitsubishi · DFSK · FAWCAR'
                          : 'Volvo · Mazda · DR · EVO'}
                      </div>
                    </div>
                  </button>
                );
              })
            ) : (
              <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl border bg-[#F1F5F9] border-[#0B1F42]/25">
                <DealershipCompanyLogo
                  companyId={activeCompany === 'PALMUCCI SPA' ? 'palmucci' : 'nuova-4m'}
                  size="sm"
                />
                <div className="text-left">
                  <div className="font-display text-xs font-extrabold text-[#0B1F42] whitespace-nowrap">
                    {companyMeta.societa}
                  </div>
                  <div className="text-[11px] text-slate-500 whitespace-nowrap">
                    {activeCompany === 'PALMUCCI SPA'
                      ? 'Stellantis · Leapmotor · Mitsubishi · DFSK · FAWCAR'
                      : 'Volvo · Mazda · DR · EVO'}
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="text-xs text-slate-500 font-medium">
            {filteredSales.length} righe nel registro
            {kpis.storniCount > 0 ? (
              <span className="text-[#B00014] font-bold">
                {' '}
                · {kpis.storniCount} {kpis.storniCount === 1 ? 'storno negativo' : 'storni negativi'}
              </span>
            ) : null}
          </div>
        </div>
      </section>

      <BackOfficeMonthClosedBanner
        company={activeCompany}
        section="contratti_venduto"
        selectedMonth={monthFilter}
        closures={monthClosures}
        userProfile={userProfile}
        onChanged={(msg) => setFeedbackMsg(msg)}
        onSelectMonth={(ym) => setMonthFilter(ym)}
      />

      {/* Feedback & Error Banners */}
      {feedbackMsg && (
        <div className="bg-emerald-50 border border-emerald-300 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-950">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMsg(null)}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer p-1"
            aria-label="Chiudi avviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs text-red-900">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 text-[#B00014] shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="text-red-700 hover:text-red-950 cursor-pointer p-1"
            aria-label="Chiudi errore"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4-Column Executive KPI Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
          <div className="text-xs font-semibold text-slate-500">Contratti Netti (filtrati)</div>
          <div className="font-display text-2xl font-extrabold text-[#0B1F42] mt-1 tabular-nums">
            {kpis.netCount}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            Nuovo: {kpis.nuovoCount} · Km0: {kpis.km0Count} · Usato: {kpis.usatoCount}
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
          <div className="text-xs font-semibold text-slate-500">Fatturato &amp; Delta Netto</div>
          <div
            className={`font-mono text-2xl font-bold mt-1 tabular-nums ${
              kpis.fatturatoTot < 0 ? 'text-[#B00014]' : 'text-[#0B1F42]'
            }`}
          >
            {formatEuro(kpis.fatturatoTot)}
          </div>
          <div
            className={`text-xs font-mono font-semibold mt-1 tabular-nums ${
              kpis.deltaTot < 0 ? 'text-[#B00014]' : 'text-emerald-700'
            }`}
          >
            Delta cumulato: {formatEuro(kpis.deltaTot)}
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
          <div className="text-xs font-semibold text-slate-500">Servizi Accessori (Netto)</div>
          <div
            className={`font-mono text-2xl font-bold mt-1 tabular-nums ${
              kpis.serviziTot < 0 ? 'text-[#B00014]' : 'text-[#0B1F42]'
            }`}
          >
            {formatEuro(kpis.serviziTot)}
          </div>
          <div className="text-xs font-mono font-semibold text-emerald-700 mt-1 tabular-nums">
            Margine netto: {formatEuro(kpis.serviziMargineTot)}
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-2xl p-5">
          <div className="text-xs font-semibold text-slate-500">Campagne Previste (Netto)</div>
          <div
            className={`font-mono text-2xl font-bold mt-1 tabular-nums ${
              kpis.attesoTot < 0 ? 'text-[#B00014]' : 'text-[#0B1F42]'
            }`}
          >
            {formatEuro(kpis.attesoTot)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Incassi gestiti nella sezione c) Incasso Campagne e Premi
          </div>
        </div>
      </section>

      {/* Filter Toolbar */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cerca n° contratto, cognome/nome, telaio, targa, cod. fiscale o P.IVA..."
            className="w-full pl-10 pr-8 py-2 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white focus:border-[#0B1F42] focus:outline-none text-xs text-[#0B1F42]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Azzera ricerca"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0B1F42] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            aria-label="Filtra per mese"
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
          >
            <option value="ALL">Tutti i mesi</option>
            {availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {formatMonthLabel(ym)}
                {closedMonthsSet.has(ym) ? ' (CHIUSO)' : ''}
              </option>
            ))}
          </select>

          <select
            value={channelFilter}
            onChange={(e) => setChannelFilter(e.target.value as 'ALL' | BackOfficeSaleChannel)}
            aria-label="Filtra per tipo"
            className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
          >
            <option value="ALL">Tutte le tipologie</option>
            {(Object.keys(BO_SALE_CHANNEL_LABELS) as BackOfficeSaleChannel[])
              .filter((ch) => !allowedChannels || allowedChannels.includes(ch))
              .map((ch) => (
                <option key={ch} value={ch}>
                  {BO_SALE_CHANNEL_LABELS[ch]}
                </option>
              ))}
          </select>

          {(searchQuery || monthFilter !== 'ALL' || channelFilter !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setMonthFilter('ALL');
                setChannelFilter('ALL');
              }}
              className="px-3 py-2 rounded-xl text-xs font-bold text-[#B00014] hover:bg-red-50 cursor-pointer"
            >
              Reset filtri
            </button>
          )}
        </div>
      </section>

      {/* Main High-Density Data Table */}
      {loading ? (
        <section className="bg-white border border-slate-200/90 rounded-2xl p-8 space-y-3">
          <div className="h-5 w-48 bg-slate-100 rounded" />
          <div className="h-10 w-full bg-slate-100 rounded" />
          <div className="h-10 w-full bg-slate-100 rounded" />
          <div className="h-10 w-full bg-slate-100 rounded" />
        </section>
      ) : (
        <section className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(11,31,66,0.05)]">
          {filteredSales.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <FileSpreadsheet className="w-9 h-9 text-slate-300 mx-auto" />
              <h3 className="font-display text-base font-extrabold text-[#0B1F42]">
                {sales.length === 0
                  ? `Nessuna vendita registrata per ${companyMeta.societa}`
                  : 'Nessuna vendita corrisponde ai filtri selezionati'}
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                {sales.length === 0
                  ? 'Registra la prima vendita per generare automaticamente il numero di contratto.'
                  : 'Prova a cambiare mese, tipologia o chiave di ricerca.'}
              </p>
              {sales.length === 0 && canEditActiveCompany && (
                <button
                  type="button"
                  onClick={handleOpenCreateModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0B1F42] hover:bg-[#B00014] text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Registra Prima Vendita</span>
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4 whitespace-nowrap">Contratto / Movimento</th>
                    <th className="py-3 px-4 whitespace-nowrap">Cliente &amp; Venditore</th>
                    <th className="py-3 px-4 whitespace-nowrap">Veicolo / MVS / Codici</th>
                    <th className="py-3 px-4 whitespace-nowrap">OCF · Pagamento · Servizi</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Fatturato / Delta</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Campagne Previste</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">Azioni</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredSales.map((sale) => {
                    const storno = isStornoContract(sale);
                    const reversed = isContractReversed(sale);
                    const isVariationReplacement = sale.tipoMovimento === 'VARIAZIONE';
                    const sameMonth = isSameRegistrationMonth(sale);
                    const rowMonthClosed = Boolean(
                      sale.meseCompetenza && closedMonthsSet.has(sale.meseCompetenza)
                    );
                    const fatturatoVal = sale.fatturato ?? sale.prezzoVendita ?? 0;
                    const deltaVal = sale.delta ?? 0;
                    const serviziCount = (sale.serviziAccessori || []).length;
                    const serviziTot = sale.totaleServiziAccessori ?? 0;
                    const serviziMargine = sale.totaleMargineServiziAccessori ?? 0;

                    const isPalmucciSrlUsed =
                      sale.company === 'PALMUCCI SPA' &&
                      sale.canaleVendita === 'USATO' &&
                      sale.usatoInCaricoA === 'PALMUCCI SRL';

                    const rowClass = storno
                      ? 'bg-red-50/80 hover:bg-red-50 border-l-4 border-l-[#B00014] align-top'
                      : reversed
                        ? 'bg-slate-50/80 text-slate-500 hover:bg-slate-100/70 align-top'
                        : isPalmucciSrlUsed
                          ? 'bg-amber-50/85 hover:bg-amber-100/60 border-l-4 border-l-amber-500 align-top transition-colors'
                          : isVariationReplacement
                            ? 'bg-blue-50/35 hover:bg-blue-50/60 border-l-4 border-l-[#0B1F42] align-top'
                            : 'hover:bg-slate-50/80 transition-colors align-top';

                    return (
                      <tr key={sale.id} className={rowClass}>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <span
                              className={`font-mono font-extrabold ${
                                storno
                                  ? 'text-[#B00014]'
                                  : reversed
                                    ? 'text-slate-500 line-through'
                                    : 'text-[#0B1F42]'
                              }`}
                            >
                              {sale.numeroContratto || 'Senza N°'}
                            </span>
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

                          {storno && (
                            <div className="mt-1 inline-block px-2 py-0.5 rounded bg-[#B00014] text-white text-[10px] font-extrabold tracking-wide uppercase">
                              {sale.tipoMovimento === 'STORNO_VARIAZIONE'
                                ? 'STORNO VARIAZIONE (NEGATIVO)'
                                : 'STORNO ANNULLAMENTO (NEGATIVO)'}
                            </div>
                          )}

                          {!storno && reversed && (
                            <div className="mt-1 inline-block px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-extrabold tracking-wide uppercase">
                              {sale.nuovoContrattoNumero
                                ? `VARIATO → ${sale.nuovoContrattoNumero}`
                                : 'ANNULLATO'}
                            </div>
                          )}

                          {isVariationReplacement && !reversed && (
                            <div className="mt-1 inline-block px-2 py-0.5 rounded bg-[#0B1F42] text-white text-[10px] font-bold tracking-wide uppercase">
                              VARIAZIONE DA {sale.contrattoOrigineNumero || 'PREC.'}
                            </div>
                          )}

                          <div className="text-[11px] text-slate-500 mt-1 tabular-nums">
                            {formatDateIT(sale.dataContratto)} ·{' '}
                            {BO_SALE_CHANNEL_LABELS[sale.canaleVendita]}
                            {sale.company === 'PALMUCCI SPA' &&
                            sale.canaleVendita === 'USATO' &&
                            sale.tipoUsato &&
                            sale.tipoUsato in BO_USED_TYPE_META
                              ? ` (${BO_USED_TYPE_META[sale.tipoUsato].label})`
                              : ''}
                          </div>

                          {sale.company === 'NUOVA 4M SRL' &&
                            sale.tipoVendita &&
                            sale.tipoVendita in BO_NUOVA_4M_SALE_TYPE_LABELS && (
                              <div
                                className={`mt-1 text-[10px] font-extrabold tracking-wide uppercase ${
                                  sale.tipoVendita === 'DOTT_M_PALMUCCI_SPA'
                                    ? 'text-[#B00014]'
                                    : 'text-[#0B1F42]'
                                }`}
                              >
                                Tipo vendita: {BO_NUOVA_4M_SALE_TYPE_LABELS[sale.tipoVendita]}
                              </div>
                            )}

                          {sale.company === 'PALMUCCI SPA' &&
                            sale.canaleVendita === 'USATO' &&
                            sale.usatoInCaricoA && (
                              <div
                                className={`mt-1 inline-block px-2 py-0.5 rounded text-[10px] font-extrabold tracking-wide uppercase ${
                                  sale.usatoInCaricoA === 'PALMUCCI SRL'
                                    ? 'bg-amber-200/90 text-amber-950 border border-amber-400'
                                    : 'bg-slate-100 text-slate-700 border border-slate-200'
                                }`}
                              >
                                In carico: {sale.usatoInCaricoA}
                              </div>
                            )}

                          {storno && sale.contrattoOrigineNumero && (
                            <div className="text-[10px] font-mono font-bold text-[#B00014] mt-0.5">
                              Storna {sale.contrattoOrigineNumero}
                              {sale.nuovoContrattoNumero
                                ? ` → Nuovo ${sale.nuovoContrattoNumero}`
                                : ''}
                            </div>
                          )}

                          {!storno && reversed && sale.stornoNumeroContratto && (
                            <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                              Storno: {sale.stornoNumeroContratto}
                            </div>
                          )}

                          {!storno &&
                            sale.canaleVendita === 'NUOVO' &&
                            sale.disponibilitaVeicolo &&
                            sale.disponibilitaVeicolo in BO_VEHICLE_AVAILABILITY_LABELS && (
                              <div className="text-[10px] font-semibold text-slate-500 mt-0.5">
                                {BO_VEHICLE_AVAILABILITY_LABELS[sale.disponibilitaVeicolo]}
                              </div>
                            )}
                        </td>

                        <td className="py-3.5 px-4 min-w-[200px]">
                          <div
                            className={`font-bold ${
                              storno ? 'text-[#B00014]' : reversed ? 'text-slate-600' : 'text-[#0B1F42]'
                            }`}
                          >
                            {sale.clienteNome}
                            {sale.codiceCliente && (
                              <span className="font-mono font-semibold text-slate-400 ml-1.5 text-[11px]">
                                INF {sale.codiceCliente}
                              </span>
                            )}
                          </div>
                          {(sale.clienteCodiceFiscale || sale.clientePartitaIva) && (
                            <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                              {[
                                sale.clienteCodiceFiscale ? `CF ${sale.clienteCodiceFiscale}` : '',
                                sale.clientePartitaIva ? `P.IVA ${sale.clientePartitaIva}` : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                          {(sale.comuneResidenza || sale.provinciaResidenza) && (
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {sale.comuneResidenza}
                              {sale.provinciaResidenza ? ` (${sale.provinciaResidenza})` : ''}
                            </div>
                          )}
                          <div className="text-[11px] text-slate-600 mt-0.5">
                            {sale.venditoreNome}
                            {sale.hasMediazione && sale.salonistaNome ? (
                              <span className="text-[#B00014] font-semibold">
                                {' '}
                                · Med: {sale.salonistaNome}
                              </span>
                            ) : null}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 min-w-[220px]">
                          <div className="font-bold text-[#0B1F42]">
                            {sale.marca} {sale.modello}
                            {sale.allestimento ? ` · ${sale.allestimento}` : ''}
                          </div>
                          {(sale.codiceMvs ||
                            (sale.company !== 'NUOVA 4M SRL' &&
                              (sale.codiceModello || sale.codiceAllestimento))) && (
                            <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                              {[
                                sale.codiceMvs ? `MVS ${sale.codiceMvs}` : '',
                                sale.company !== 'NUOVA 4M SRL' && sale.codiceModello
                                  ? `Mod ${sale.codiceModello}`
                                  : '',
                                sale.company !== 'NUOVA 4M SRL' && sale.codiceAllestimento
                                  ? `All ${sale.codiceAllestimento}`
                                  : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                            {sale.telaio ? `VIN ${sale.telaio}` : 'Telaio n.d.'}
                            {sale.canaleVendita !== 'NUOVO' && sale.targa ? (
                              <span className="font-bold text-emerald-700"> · {sale.targa}</span>
                            ) : null}
                            {sale.canaleVendita === 'USATO' && sale.dataImmatricolazione ? (
                              <span className="text-slate-500">
                                {' '}
                                · Imm. {formatDateIT(sale.dataImmatricolazione)}
                              </span>
                            ) : null}
                          </div>
                          {sale.hasPermuta && (
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              Vettura in permuta: {sale.permutaMarca} {sale.permutaModello}
                              {sale.permutaTarga ? ` (${sale.permutaTarga})` : ''}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="font-bold text-[#0B1F42]">
                            {BO_SALE_PAYMENT_LABELS[sale.modalitaPagamento]}
                            {isFiPaymentMethod(sale.modalitaPagamento) && (
                              <span
                                className={`ml-1.5 text-[10px] font-mono ${
                                  sale.fiUpdatedByName ? 'text-emerald-700' : 'text-amber-700'
                                }`}
                              >
                                {sale.fiUpdatedByName ? '[F&I OK]' : '[F&I Attesa]'}
                              </span>
                            )}
                          </div>
                          {(sale.dataOcf ||
                            sale.numeroOcf ||
                            (sale.importoFatturaAcquisto ?? 0) > 0) && (
                            <div className="text-[11px] text-slate-600 mt-0.5 tabular-nums">
                              OCF:{' '}
                              {[
                                sale.numeroOcf ? `N° ${sale.numeroOcf}` : '',
                                sale.dataOcf ? formatDateIT(sale.dataOcf) : '',
                                (sale.importoFatturaAcquisto ?? 0) > 0
                                  ? `Fatt. Acq. ${formatEuro(sale.importoFatturaAcquisto ?? 0)}`
                                  : '',
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </div>
                          )}
                          {serviziCount > 0 && (
                            <div
                              className={`text-[10px] font-semibold mt-0.5 tabular-nums ${
                                storno ? 'text-[#B00014]' : 'text-emerald-700'
                              }`}
                            >
                              {serviziCount} servizi · {formatEuro(serviziTot)}
                              {serviziMargine !== 0 ? ` (Marg ${formatEuro(serviziMargine)})` : ''}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div
                            className={`font-mono font-bold tabular-nums ${
                              storno || fatturatoVal < 0 ? 'text-[#B00014]' : 'text-[#0B1F42]'
                            }`}
                          >
                            {formatEuro(fatturatoVal)}
                          </div>
                          <div
                            className={`text-[11px] font-mono font-semibold mt-0.5 tabular-nums ${
                              deltaVal < 0
                                ? 'text-[#B00014]'
                                : deltaVal > 0
                                  ? 'text-emerald-700'
                                  : 'text-slate-400'
                            }`}
                          >
                            Δ {formatEuro(deltaVal)}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          {(sale.canaleVendita === 'KM0' || sale.canaleVendita === 'USATO') &&
                          sale.campagneCount === 0 &&
                          !storno ? (
                            <>
                              <div className="font-mono font-bold text-slate-400 tabular-nums">—</div>
                              <div className="text-[11px] text-slate-400 mt-0.5">
                                {sale.canaleVendita === 'USATO'
                                  ? 'Non previste (Usato)'
                                  : 'Caricate in Immatricolato'}
                              </div>
                            </>
                          ) : (
                            <>
                              <div
                                className={`font-mono font-bold tabular-nums ${
                                  storno || sale.totaleCampagneAtteso < 0
                                    ? 'text-[#B00014]'
                                    : 'text-[#0B1F42]'
                                }`}
                              >
                                {formatEuro(sale.totaleCampagneAtteso)}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {storno
                                  ? 'Storno campagne'
                                  : sale.campagneCount > 0
                                    ? `${sale.campagneCount} ${sale.campagneCount === 1 ? 'voce' : 'voci'} · ${BO_RIPIANAMENTO_SUMMARY_LABELS[sale.statoRipianamento]}`
                                    : 'Nessuna campagna'}
                              </div>
                            </>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                printBackOfficeSingleContract(
                                  sale,
                                  userProfile.displayName || userProfile.email,
                                  '1° Gestione Contratti Back Office · a) Venduto'
                                )
                              }
                              title="Stampa scheda contratto"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] text-[11px] font-bold text-slate-600 hover:text-[#0B1F42] transition-colors cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>Stampa</span>
                            </button>
                            {canModifyVenduto && !storno && !reversed && !rowMonthClosed ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenDirectEditModal(sale)}
                                  title="Modifica direttamente i dati della registrazione di vendita"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-700/60 bg-emerald-50/70 hover:bg-emerald-700 hover:text-white text-[11px] font-bold text-emerald-800 transition-colors cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  <span>Modifica</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleStartVariazione(sale)}
                                  title={
                                    sameMonth
                                      ? 'Stesso mese: riapre il contratto per modificarlo'
                                      : 'Mese diverso: crea contratto negativo a storno totale + nuovo contratto modificabile'
                                  }
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#0B1F42] bg-white hover:bg-[#0B1F42] hover:text-white text-[11px] font-bold text-[#0B1F42] transition-colors cursor-pointer"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  <span>Variazione</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenAnnullamento(sale)}
                                  title="Annulla il contratto creando un contratto in negativo a storno totale"
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#B00014]/50 bg-red-50/70 hover:bg-[#B00014] hover:text-white text-[11px] font-bold text-[#B00014] transition-colors cursor-pointer"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  <span>Annullamento</span>
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenReadOnlyModal(sale)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] text-[11px] font-bold text-slate-600 hover:text-[#0B1F42] transition-colors cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Dettaglio</span>
                              </button>
                            )}
                            {isOwnerAdmin && !rowMonthClosed && (
                              <button
                                type="button"
                                onClick={() => {
                                  setOwnerDeleteError(null);
                                  setOwnerDeleteTarget(sale);
                                }}
                                title="Riservato al titolare: elimina definitivamente questa scrittura (senza storno)"
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-red-300 bg-white hover:bg-[#B00014] hover:border-[#B00014] hover:text-white text-[11px] font-bold text-[#B00014] transition-colors cursor-pointer"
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

      {/* Structured Create / Variation / Read-only Sale Modal */}
      <BackOfficeSaleFormModal
        open={modalOpen}
        editingSaleId={editingSaleId}
        draft={draft}
        setDraft={setDraft}
        canEdit={(editingSaleId ? canModifyVenduto : canCreateVenduto || canModifyVenduto) && !modalReadOnly}
        userProfile={userProfile}
        catalog={catalog}
        staffList={staffList}
        saving={saving}
        deleting={deleting}
        formError={formError}
        confirmDeleteInModal={confirmDeleteInModal}
        setConfirmDeleteInModal={setConfirmDeleteInModal}
        onClose={() => {
          setModalOpen(false);
          setVariationMode('none');
          setVariationSourceSale(null);
        }}
        onSubmit={handleSaveSale}
        onDelete={handleDeleteSale}
        variationMode={variationMode}
        variationSourceContractNumber={variationSourceSale?.numeroContratto || ''}
        variationSourceMonth={variationSourceSale?.meseCompetenza || ''}
        variationReason={variationReason}
        onChangeVariationReason={setVariationReason}
        onOpenCatalogImport={
          canEditActiveCompany
            ? (targetTab) => {
                setCatalogModalTab(targetTab);
                setCatalogModalOpen(true);
              }
            : undefined
        }
      />

      {/* Focused Contract Annullamento Confirmation Modal */}
      {cancelTargetSale && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-red-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 bg-red-50 border-b border-red-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Ban className="w-5 h-5 text-[#B00014] shrink-0" />
                <div>
                  <div className="text-[11px] font-mono font-bold uppercase text-[#B00014]">
                    Annullamento Contratto con Storno Totale
                  </div>
                  <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                    Storno di {cancelTargetSale.numeroContratto}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCancelTargetSale(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-red-100 cursor-pointer"
                aria-label="Chiudi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmAnnullamento} className="p-5 space-y-4">
              <p className="text-xs text-slate-700 leading-relaxed">
                Confermando l&apos;annullamento verrà creato un{' '}
                <strong className="text-[#B00014]">contratto in NEGATIVO</strong> (
                <span className="font-mono font-bold text-[#B00014]">
                  ST-{cancelTargetSale.numeroContratto}
                </span>
                ) che storna totalmente in tutte le sue voci il contratto originale di{' '}
                <strong>{cancelTargetSale.clienteNome}</strong> ({cancelTargetSale.marca}{' '}
                {cancelTargetSale.modello}).
              </p>

              <div className="bg-red-50/70 border border-red-200 rounded-xl p-3.5 grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    Storno Fatturato
                  </div>
                  <div className="font-mono font-extrabold text-[#B00014] tabular-nums">
                    {formatEuro(-(cancelTargetSale.fatturato ?? cancelTargetSale.prezzoVendita ?? 0))}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-500">Storno Delta</div>
                  <div className="font-mono font-extrabold text-[#B00014] tabular-nums">
                    {formatEuro(-(cancelTargetSale.delta ?? 0))}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    Storno Servizi Accessori
                  </div>
                  <div className="font-mono font-extrabold text-[#B00014] tabular-nums">
                    {formatEuro(-(cancelTargetSale.totaleServiziAccessori ?? 0))}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    Storno Campagne Previste
                  </div>
                  <div className="font-mono font-extrabold text-[#B00014] tabular-nums">
                    {formatEuro(-(cancelTargetSale.totaleCampagneAtteso ?? 0))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Data Storno *
                  </label>
                  <input
                    type="date"
                    required
                    value={cancelDate}
                    onChange={(e) => setCancelDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Motivo Annullamento (opzionale)
                  </label>
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="es. Rinuncia cliente, pratica non approvata..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  />
                </div>
              </div>

              {cancelError && (
                <div className="bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-[#B00014] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{cancelError}</span>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setCancelTargetSale(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Chiudi
                </button>
                <button
                  type="submit"
                  disabled={cancelling}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B00014] hover:bg-red-800 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>
                    {cancelling
                      ? 'Creazione storno...'
                      : 'Conferma Annullamento (Storno Negativo)'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Owner-Only Single Record Hard-Delete Modal (massi.canaccini@gmail.com ONLY) */}
      {isOwnerAdmin && ownerDeleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-red-200 shadow-2xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 bg-red-50 border-b border-red-200 flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#B00014]">
                  Solo Amministratore Proprietario · Cancellazione Fisica
                </div>
                <h3 className="font-display text-base font-extrabold text-[#0B1F42]">
                  Elimina Scrittura {ownerDeleteTarget.numeroContratto}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setOwnerDeleteTarget(null)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-red-100 hover:text-[#B00014] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-700 leading-relaxed">
                Stai per rimuovere <strong>definitivamente</strong> dal database la scrittura{' '}
                <strong className="font-mono text-[#0B1F42]">
                  {ownerDeleteTarget.numeroContratto}
                </strong>{' '}
                (<strong>{ownerDeleteTarget.clienteNome}</strong> — {ownerDeleteTarget.marca}{' '}
                {ownerDeleteTarget.modello}) senza generare storni contabili. Ideale per pulire
                registrazioni di prova.
              </p>

              {ownerDeleteError && (
                <div className="bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-[#B00014] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{ownerDeleteError}</span>
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOwnerDeleteTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="button"
                  disabled={ownerDeletingSingle}
                  onClick={handleConfirmOwnerDeleteSingle}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B00014] hover:bg-red-800 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{ownerDeletingSingle ? 'Eliminazione...' : 'Conferma Eliminazione'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Owner-Only Bulk Purge Test Entries Modal (massi.canaccini@gmail.com ONLY) */}
      {isOwnerAdmin && purgeModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-red-200 shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="px-5 py-4 bg-red-50 border-b border-red-200 flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#B00014]">
                  Area Riservata Proprietario · Pulizia Prove
                </div>
                <h3 className="font-display text-base font-extrabold text-[#0B1F42]">
                  Cancella Scritture — {companyMeta.shortLabel}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPurgeModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-red-100 hover:text-[#B00014] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-700 leading-relaxed">
                Questa funzione è visibile e utilizzabile <strong>solo dal tuo account</strong> e
                permette di cancellare fisicamente dal database le scritture inserite durante le
                prove.
              </p>

              <div className="space-y-2">
                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer">
                  <input
                    type="radio"
                    name="purgeScope"
                    checked={purgeScope === 'FILTERED'}
                    onChange={() => setPurgeScope('FILTERED')}
                    className="mt-0.5 accent-[#B00014]"
                  />
                  <div className="text-xs">
                    <div className="font-bold text-[#0B1F42]">
                      Cancella solo le scritture attualmente filtrate ({filteredSales.length})
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Elimina esclusivamente le righe visibili con i filtri attivi (mese/canale/ricerca).
                    </div>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-red-200 bg-red-50/40 cursor-pointer">
                  <input
                    type="radio"
                    name="purgeScope"
                    checked={purgeScope === 'ALL_COMPANY'}
                    onChange={() => setPurgeScope('ALL_COMPANY')}
                    className="mt-0.5 accent-[#B00014]"
                  />
                  <div className="text-xs">
                    <div className="font-bold text-[#B00014]">
                      Cancella TUTTE le scritture di {companyMeta.shortLabel} ({sales.length})
                    </div>
                    <div className="text-[11px] text-slate-600">
                      Svuota completamente il registro contratti di prova per questa società.
                    </div>
                  </div>
                </label>
              </div>

              <label className="flex items-center gap-2.5 p-3 rounded-xl border border-slate-200 bg-white cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={purgeResetCounters}
                  onChange={(e) => setPurgeResetCounters(e.target.checked)}
                  className="accent-[#0B1F42] w-4 h-4"
                />
                <span className="font-semibold text-[#0B1F42]">
                  Azzera anche i contatori di numerazione contratti (riparte da 0001)
                </span>
              </label>

              {purgeError && (
                <div className="bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5 text-xs font-semibold text-[#B00014] flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{purgeError}</span>
                </div>
              )}

              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPurgeModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Chiudi
                </button>
                <button
                  type="button"
                  disabled={
                    purging ||
                    (purgeScope === 'FILTERED' ? filteredSales.length === 0 : sales.length === 0)
                  }
                  onClick={handleConfirmOwnerPurge}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B00014] hover:bg-red-800 text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    {purging
                      ? 'Cancellazione in corso...'
                      : `Elimina ${purgeScope === 'FILTERED' ? filteredSales.length : sales.length} Scritture`}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Import Catalogs Modal (Venditori, Salonisti, Codici Modello/Allestimento, Servizi Accessori) */}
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
