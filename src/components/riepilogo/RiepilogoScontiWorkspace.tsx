import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bell,
  Calculator,
  Car,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Plus,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Snowflake,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  PALMUCCI_COMMERCIAL_CERTIFIER_EMAIL,
  PALMUCCI_COMMERCIAL_DEFAULT_WHATSAPP,
  RIEPILOGO_NUOVA_4M_CERTIFIER_EMAIL,
  RIEPILOGO_PALMUCCI_BACKUP_CERTIFIER_EMAIL,
  RIEPILOGO_PALMUCCI_PRIMARY_CERTIFIER_EMAIL,
  RIEPILOGO_USATO_NUOVA_4M_BACKUP_CERTIFIER_EMAIL,
  RIEPILOGO_USATO_NUOVA_4M_PRIMARY_CERTIFIER_EMAIL,
  RIEPILOGO_USATO_PALMUCCI_CERTIFIER_EMAIL,
  RIEPILOGO_USED_BACKUP_CERTIFIER_EMAIL,
  RIEPILOGO_USED_PRIMARY_CERTIFIER_EMAIL,
  TRADE_IN_COMPANIES,
  getScopedTradeInCompanies,
  isPalmucciCommercialBrand,
  isRiepilogoNuova4mCertifierEmail,
  isRiepilogoPalmucciCertifierEmail,
  isRiepilogoUsatoNuova4mCertifierEmail,
  isRiepilogoUsatoPalmucciCertifierEmail,
  isRiepilogoUsedCertifierEmail,
  isStrictlyUsatoCertifierEmail,
} from '../../constants/packages';
import { canUserManageBackOfficeMessages } from '../../services/backOfficeMessageService';
import { BackOfficeMessageComposerModal } from '../backoffice/BackOfficeMessageComposerModal';
import {
  DEFAULT_PALMUCCI_SPA_MODELS_CATALOG,
  DEFAULT_RIEPILOGO_SCONTI_CATALOG,
} from '../../constants/riepilogoScontiCatalog';
import { isBootstrappedAdminEmail } from '../../services/firestoreService';
import {
  buildRiepilogoCertificationPdfMeta,
  buildRiepilogoNuova4mUsatoSollecitoUrl,
  buildRiepilogoPalmucciUsatoSollecitoUrls,
  buildRiepilogoWhatsAppUrl,
  canSellerEditReopenedDiscountSummary,
  canUserCertifyDiscountSummary,
  canUserCertifyUsedDiscountSummary,
  canUserCreateDiscountSummary,
  canUserEditDiscountSummary,
  canUserFreezeDiscountSummary,
  canUserManagePalmucciSpaModels,
  canUserManageRiepilogoWhatsApp,
  canUserPrintCertifiedDiscountSummary,
  canUserViewDiscountSummaryDetail,
  deleteDiscountSummaryAdmin,
  doesSummaryRequireUsedCert,
  formatRiepilogoTimestamp,
  getBackOfficeTeamLabel,
  getRiepilogoWhatsAppRecipient,
  hasNuovoSignature,
  hasUsedSignature,
  modifyDiscountSummaryAsBackOffice,
  saveRiepilogoWhatsAppConfig,
  saveSellerCorrectedDiscountSummary,
  subscribeDiscountSummaries,
  subscribePalmucciSpaModelsCatalog,
  subscribeRiepilogoScontiCatalog,
  subscribeRiepilogoWhatsAppConfig,
} from '../../services/riepilogoScontiService';
import type {
  DiscountSummaryDoc,
  DiscountSummaryStatus,
  PalmucciSpaModelsCatalogDoc,
  RiepilogoScontiCatalogDoc,
  RiepilogoScontiData,
  RiepilogoScontiWhatsAppConfigDoc,
  TradeInCompany,
  UserProfileDoc,
} from '../../types';
import { formatEuro } from '../../utils/currency';
import { downloadRiepilogoScontiPdf } from '../../utils/riepilogoScontiPdfGenerator';
import { downloadRiepilogoScontiUsatoPdf } from '../../utils/riepilogoScontiUsatoPdfGenerator';
import { RiepilogoScontiCatalogManager } from '../RiepilogoScontiCatalogManager';
import { RiepilogoScontiForm } from '../RiepilogoScontiForm';
import { getClientEntityLabel } from '../ClientTypeSelector';
import { PalmucciSpaModelsManager } from './PalmucciSpaModelsManager';
import { RiepilogoScontiDetailModal } from './RiepilogoScontiDetailModal';
import { RiepilogoScontiUsatoForm } from './RiepilogoScontiUsatoForm';

interface RiepilogoScontiWorkspaceProps {
  userProfile: UserProfileDoc;
  initialSummaryId?: string | null;
  onDeepLinkConsumed?: () => void;
}

type StatusFilter = 'ALL' | DiscountSummaryStatus | 'RIAPERTI_MOD_RESP' | 'FROZEN';
type RiepilogoSection = 'nuovo_km0' | 'usato';

export const RiepilogoScontiWorkspace: React.FC<RiepilogoScontiWorkspaceProps> = ({
  userProfile,
  initialSummaryId,
  onDeepLinkConsumed,
}) => {
  const [summaries, setSummaries] = useState<DiscountSummaryDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [catalog, setCatalog] = useState<RiepilogoScontiCatalogDoc>(
    DEFAULT_RIEPILOGO_SCONTI_CATALOG
  );
  const [palmucciModels, setPalmucciModels] = useState<PalmucciSpaModelsCatalogDoc>(
    DEFAULT_PALMUCCI_SPA_MODELS_CATALOG
  );
  const [whatsAppConfig, setWhatsAppConfig] = useState<RiepilogoScontiWhatsAppConfigDoc>({
    palmucciCertifierWhatsappNumber: '',
    palmucciCommercialCertifierWhatsappNumber: PALMUCCI_COMMERCIAL_DEFAULT_WHATSAPP,
    nuova4mCertifierWhatsappNumber: '',
    palmucciUsatoCertifierWhatsappNumber: '',
    palmucciUsatoBackupWhatsappNumber: '',
    nuova4mUsatoCertifierWhatsappNumber: '',
  });

  // 2 Sections: Nuovo / Km Zero vs Usato
  const [activeSection, setActiveSection] = useState<RiepilogoSection>(() =>
    isStrictlyUsatoCertifierEmail(userProfile.email) ? 'usato' : 'nuovo_km0'
  );

  // Sub-views
  const [activeView, setActiveView] = useState<
    'list' | 'create' | 'bo_edit' | 'seller_fix' | 'catalog' | 'palmucci_models'
  >('list');
  const [editingSummary, setEditingSummary] = useState<DiscountSummaryDoc | null>(null);
  const [fixingSummary, setFixingSummary] = useState<DiscountSummaryDoc | null>(null);
  const [selectedSummaryId, setSelectedSummaryId] = useState<string | null>(null);
  const [justCreatedSummary, setJustCreatedSummary] = useState<DiscountSummaryDoc | null>(null);
  const [justFixedProtocollo, setJustFixedProtocollo] = useState<string | null>(null);

  useEffect(() => {
    if (!initialSummaryId || loading) return;
    const found = summaries.find((s) => s.id === initialSummaryId);
    if (found) {
      setActiveSection(found.tipoVettura === 'USATO' ? 'usato' : 'nuovo_km0');
      setActiveView('list');
      setSelectedSummaryId(found.id);
      onDeepLinkConsumed?.();
    }
  }, [initialSummaryId, loading, summaries, onDeepLinkConsumed]);

  // WhatsApp settings modal
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [waPalmucciInput, setWaPalmucciInput] = useState('');
  const [waPalmucciCommercialInput, setWaPalmucciCommercialInput] = useState(
    PALMUCCI_COMMERCIAL_DEFAULT_WHATSAPP
  );
  const [waNuova4mInput, setWaNuova4mInput] = useState('');
  const [waPalmucciUsatoInput, setWaPalmucciUsatoInput] = useState('');
  const [waPalmucciUsatoBackupInput, setWaPalmucciUsatoBackupInput] = useState('');
  const [waNuova4mUsatoInput, setWaNuova4mUsatoInput] = useState('');
  const [waSaving, setWaSaving] = useState(false);
  const [waError, setWaError] = useState<string | null>(null);

  // Owner-only test row deletion modal
  const [deleteTarget, setDeleteTarget] = useState<DiscountSummaryDoc | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Back Office / Owner standalone message composer modal
  const [showMessageComposer, setShowMessageComposer] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState<'ALL' | TradeInCompany>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');

  const isOwnerAdmin = isBootstrappedAdminEmail(userProfile.email);
  const isDirAmmNuova4m = userProfile.role === 'direttore_amministrativo_nuova4m';
  const isDirAmmPalmucci = userProfile.role === 'direttore_amministrativo';
  const canCreate = canUserCreateDiscountSummary(userProfile);
  const isBackOffice = canUserEditDiscountSummary(userProfile);
  const canSendBoMessage = canUserManageBackOfficeMessages(userProfile);
  const isTitolare = canUserFreezeDiscountSummary(userProfile);
  const canManageWhatsApp = canUserManageRiepilogoWhatsApp(userProfile);
  const canManagePalmucciModels = canUserManagePalmucciSpaModels(userProfile);
  const isPalmucciCert = isRiepilogoPalmucciCertifierEmail(userProfile.email);
  const isNuova4mCert = isRiepilogoNuova4mCertifierEmail(userProfile.email);
  const isUsedCert = isRiepilogoUsedCertifierEmail(userProfile.email);
  const isUsatoPalmucciCert = isRiepilogoUsatoPalmucciCertifierEmail(userProfile.email);
  const isUsatoNuova4mCert = isRiepilogoUsatoNuova4mCertifierEmail(userProfile.email);

  useEffect(() => {
    const unsubCatalog = subscribeRiepilogoScontiCatalog((next) => setCatalog(next));
    const unsubPalmucciModels = subscribePalmucciSpaModelsCatalog((next) =>
      setPalmucciModels(next)
    );
    const unsubWa = subscribeRiepilogoWhatsAppConfig((next) => {
      setWhatsAppConfig(next);
      setWaPalmucciInput(next.palmucciCertifierWhatsappNumber);
      setWaPalmucciCommercialInput(
        next.palmucciCommercialCertifierWhatsappNumber || PALMUCCI_COMMERCIAL_DEFAULT_WHATSAPP
      );
      setWaNuova4mInput(next.nuova4mCertifierWhatsappNumber);
      setWaPalmucciUsatoInput(next.palmucciUsatoCertifierWhatsappNumber || '');
      setWaPalmucciUsatoBackupInput(next.palmucciUsatoBackupWhatsappNumber || '');
      setWaNuova4mUsatoInput(next.nuova4mUsatoCertifierWhatsappNumber || '');
    });
    const unsubList = subscribeDiscountSummaries(
      userProfile,
      (items) => {
        setSummaries(items);
        setLoading(false);
        setLoadError(null);
      },
      (err) => {
        setLoadError(err.message);
        setLoading(false);
      }
    );

    return () => {
      unsubCatalog();
      unsubPalmucciModels();
      unsubWa();
      unsubList();
    };
  }, [userProfile]);

  const selectedSummary = useMemo(
    () => (selectedSummaryId ? summaries.find((s) => s.id === selectedSummaryId) ?? null : null),
    [summaries, selectedSummaryId]
  );

  const myReopenedSummaries = useMemo(
    () => summaries.filter((s) => canSellerEditReopenedDiscountSummary(userProfile, s)),
    [summaries, userProfile]
  );

  const nuovoSummaries = useMemo(
    () => summaries.filter((s) => s.tipoVettura !== 'USATO'),
    [summaries]
  );
  const usatoSummaries = useMemo(
    () => summaries.filter((s) => s.tipoVettura === 'USATO'),
    [summaries]
  );
  const sectionSummaries = activeSection === 'usato' ? usatoSummaries : nuovoSummaries;

  const companyScopedSummaries = useMemo(() => {
    if (companyFilter === 'ALL') return sectionSummaries;
    return sectionSummaries.filter((s) => s.company === companyFilter);
  }, [sectionSummaries, companyFilter]);

  const stats = useMemo(() => {
    let boVerify = 0;
    let reopened = 0;
    let pending = 0;
    let certified = 0;
    let boMod = 0;
    let rejected = 0;
    let frozen = 0;
    companyScopedSummaries.forEach((s) => {
      if (s.isFrozen) frozen += 1;
      if (s.status === 'IN_VERIFICA_BO') boVerify += 1;
      else if (s.status === 'RIAPERTO_VENDITORE') reopened += 1;
      else if (s.status === 'IN_ATTESA') pending += 1;
      else if (s.status === 'CERTIFICATO') certified += 1;
      else if (s.status === 'MODIFICATO_BO') boMod += 1;
      else if (s.status === 'RESPINTO') rejected += 1;
    });
    return {
      total: companyScopedSummaries.length,
      boVerify,
      reopened,
      pending,
      certified,
      boMod,
      rejected,
      frozen,
    };
  }, [companyScopedSummaries]);

  const filteredSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return companyScopedSummaries.filter((item) => {
      if (statusFilter === 'FROZEN') {
        if (!item.isFrozen) return false;
      } else if (statusFilter === 'RIAPERTI_MOD_RESP') {
        if (
          item.status !== 'RIAPERTO_VENDITORE' &&
          item.status !== 'MODIFICATO_BO' &&
          item.status !== 'RESPINTO'
        ) {
          return false;
        }
      } else if (statusFilter !== 'ALL' && item.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        item.protocollo,
        item.certificateCode || '',
        item.societa,
        item.clienteCognome || item.payload?.clienteCognome || '',
        item.clienteNome || item.payload?.clienteNome || '',
        item.sellerName,
        item.marca,
        item.modello,
        item.payload?.telaio || '',
        item.payload?.usatoDetails?.targa || '',
        item.payload?.usatoDetails?.tipoUsato || '',
        item.certifiedByName || '',
        item.usedCertification?.certifiedByName || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [companyScopedSummaries, searchQuery, statusFilter]);

  const toggleKpiFilter = (target: StatusFilter) => {
    if (target === 'ALL') {
      setStatusFilter('ALL');
      return;
    }
    setStatusFilter((prev) => (prev === target ? 'ALL' : target));
  };

  const hasActiveFilters =
    statusFilter !== 'ALL' || companyFilter !== 'ALL' || Boolean(searchQuery.trim());

  const roleSummaryBanner = useMemo(() => {
    if (isDirAmmNuova4m) {
      return 'Direttore Amministrativo Nuova 4M S.r.l.: consultazione in sola lettura riservata esclusivamente alle pratiche di Nuova 4M S.r.l.';
    }
    if (isDirAmmPalmucci) {
      return 'Direttore Amministrativo Palmucci S.p.A.: consultazione completa in sola lettura su Palmucci S.p.A., Palmucci S.r.l. e Nuova 4M S.r.l.';
    }
    if (userProfile.role === 'back_office_palmucci') {
      return 'Profilo Back Office Palmucci: ricevi i Riepiloghi Sconti Nuovo/Km0 e Usato di Palmucci S.p.A. / S.r.l., puoi modificarli, riaprirli al venditore, inviarli alla certificazione e stampare il PDF certificato.';
    }
    if (userProfile.role === 'back_office_nuova4m') {
      return 'Profilo Back Office Nuova 4M: ricevi esclusivamente le pratiche di Nuova 4M S.r.l.; dopo la certificazione di Massimiliano Parenti (e Maurizio Muffi se usato) rendi il Riepilogo Sconti stampabile in PDF.';
    }
    if (isBackOffice) {
      return 'Profilo Back Office Generale: ricevi le pratiche Nuovo/Km0 e Usato dai venditori, puoi modificarle, riaprirle al venditore, inviare messaggi operativi ai venditori, trasmetterle alla certificazione e stampare il PDF certificato.';
    }
    if (isTitolare) {
      return 'Profilo Titolare / Direzione: puoi consultare tutti i Riepiloghi Sconti (Nuovo / Km Zero e Usato) e bloccare/congelare le pratiche tramite il pulsante rosso dedicato.';
    }
    if (isUsatoPalmucciCert) {
      return 'Certificatore Usato & Permute (Stefano Palmucci): certifichi con firma digitale i Riepiloghi Sconti Usato Palmucci S.p.A./S.r.l. e, come certificatore principale (alternativa Christian Mendola), i Riepiloghi Nuovo/Km0 con usato di valore.';
    }
    if (isUsatoNuova4mCert && !isNuova4mCert) {
      return 'Certificatore Usato Nuova 4M S.r.l. (Maurizio Muffi): firmi lato Usato, insieme a Massimiliano Parenti, tutti i Riepiloghi Sconti Nuova 4M con usato (Usato e Nuovo/Km0 con permuta di valore).';
    }
    if (isUsedCert) {
      return 'Referente Usato Alternativo (Christian Mendola): visualizzi e certifichi con firma digitale lato Usato, in alternativa a Stefano Palmucci, i Riepiloghi Sconti Nuovo/Km0 con usato di valore (non rottamazione).';
    }
    if (isPalmucciCert) {
      return 'Certificatore Nuovo/Km0 Palmucci S.p.A. / S.r.l.: controlli le pratiche inviate da Back Office Palmucci in sola lettura per certificarle con firma digitale o rifiutarle.';
    }
    if (isNuova4mCert) {
      return 'Certificatore Nuova 4M S.r.l. (Massimiliano Parenti): certifichi in autonomia le pratiche Nuovo/Km0 senza usato e in doppia firma con Maurizio Muffi tutte le pratiche Nuova 4M con usato.';
    }
    if (userProfile.role === 'admin') {
      return 'Profilo Amministratore: visione completa pratiche Nuovo/Km0 e Usato, invio messaggi ai venditori, configurazione catalogo finanziarie/servizi e numeri WhatsApp.';
    }
    return 'Profilo Venditore: compila Riepiloghi Sconti Nuovo/Km0 e Usato. Dopo il salvataggio il documento passa a Back Office; una volta certificato resta consultabile in sola lettura e modificabile esclusivamente dal Back Office.';
  }, [
    isDirAmmNuova4m,
    isDirAmmPalmucci,
    isBackOffice,
    isTitolare,
    isUsatoPalmucciCert,
    isUsatoNuova4mCert,
    isUsedCert,
    isPalmucciCert,
    isNuova4mCert,
    userProfile.role,
  ]);

  const handleSaveWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaError(null);
    setWaSaving(true);
    try {
      await saveRiepilogoWhatsAppConfig({
        palmucciCertifierWhatsappNumber: waPalmucciInput,
        palmucciCommercialCertifierWhatsappNumber: waPalmucciCommercialInput,
        nuova4mCertifierWhatsappNumber: waNuova4mInput,
        palmucciUsatoCertifierWhatsappNumber: waPalmucciUsatoInput,
        palmucciUsatoBackupWhatsappNumber: waPalmucciUsatoBackupInput,
        nuova4mUsatoCertifierWhatsappNumber: waNuova4mUsatoInput,
      });
      setShowWhatsAppModal(false);
    } catch (err) {
      setWaError(err instanceof Error ? err.message : 'Errore salvataggio numeri WhatsApp.');
    } finally {
      setWaSaving(false);
    }
  };

  const handleConfirmOwnerDelete = async () => {
    if (!deleteTarget || !isOwnerAdmin) return;
    setDeleting(true);
    try {
      await deleteDiscountSummaryAdmin(deleteTarget.id);
      if (selectedSummaryId === deleteTarget.id) {
        setSelectedSummaryId(null);
      }
      setDeleteTarget(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Errore eliminazione riga di prova.');
    } finally {
      setDeleting(false);
    }
  };

  // Sub-view: Palmucci S.p.A. Models & Auto Dealer Discount Manager (Owner + Back Office Palmucci ONLY)
  if (activeView === 'palmucci_models' && canManagePalmucciModels) {
    return (
      <PalmucciSpaModelsManager
        userProfile={userProfile}
        catalog={palmucciModels}
        onClose={() => setActiveView('list')}
      />
    );
  }

  // Sub-view: Catalog Manager (Owner-only)
  if (activeView === 'catalog' && isOwnerAdmin) {
    return (
      <RiepilogoScontiCatalogManager
        userProfile={userProfile}
        catalog={catalog}
        onClose={() => setActiveView('list')}
      />
    );
  }

  // Sub-view: Seller Create New Riepilogo Sconti (Nuovo / Km0 OR Usato based on activeSection)
  if (activeView === 'create' && canCreate) {
    if (activeSection === 'usato') {
      return (
        <RiepilogoScontiUsatoForm
          userProfile={userProfile}
          catalog={catalog}
          mode="create"
          backLabel="Torna ai Riepiloghi Sconti"
          onBack={() => setActiveView('list')}
          onCreated={(saved) => {
            setJustCreatedSummary(saved);
            setActiveSection('usato');
            setActiveView('list');
          }}
        />
      );
    }
    return (
      <RiepilogoScontiForm
        userProfile={userProfile}
        catalog={catalog}
        palmucciModels={palmucciModels}
        mode="create"
        backLabel="Torna ai Riepiloghi Sconti"
        onBack={() => setActiveView('list')}
        onOpenCatalogManager={isOwnerAdmin ? () => setActiveView('catalog') : undefined}
        onOpenPalmucciModelsManager={
          canManagePalmucciModels ? () => setActiveView('palmucci_models') : undefined
        }
        onCreated={(saved) => {
          setJustCreatedSummary(saved);
          setActiveSection('nuovo_km0');
          setActiveView('list');
        }}
      />
    );
  }

  // Sub-view: Back Office Edit Existing Riepilogo Sconti
  if (activeView === 'bo_edit' && isBackOffice && editingSummary) {
    const handleBoSave = async (
      updatedData: RiepilogoScontiData,
      editNotes: string,
      sendDirectlyToCertifier: boolean
    ) => {
      const latestEditing = summaries.find((s) => s.id === editingSummary.id) ?? editingSummary;
      await modifyDiscountSummaryAsBackOffice(
        latestEditing,
        updatedData,
        editNotes,
        userProfile,
        sendDirectlyToCertifier
      );
      const reopenedId = latestEditing.id;
      setEditingSummary(null);
      setActiveView('list');
      setSelectedSummaryId(reopenedId);
    };
    const handleBoCancel = () => {
      setActiveView('list');
      setSelectedSummaryId(editingSummary.id);
      setEditingSummary(null);
    };

    if (editingSummary.tipoVettura === 'USATO') {
      return (
        <RiepilogoScontiUsatoForm
          userProfile={userProfile}
          catalog={catalog}
          mode="back_office_edit"
          initialSummary={editingSummary}
          backLabel="Annulla Modifica"
          onBack={handleBoCancel}
          onBackOfficeSave={handleBoSave}
        />
      );
    }
    return (
      <RiepilogoScontiForm
        userProfile={userProfile}
        catalog={catalog}
        palmucciModels={palmucciModels}
        mode="back_office_edit"
        initialSummary={editingSummary}
        backLabel="Annulla Modifica"
        onBack={handleBoCancel}
        onBackOfficeSave={handleBoSave}
      />
    );
  }

  // Sub-view: Seller Fix Reopened Riepilogo Sconti
  if (
    activeView === 'seller_fix' &&
    fixingSummary &&
    canSellerEditReopenedDiscountSummary(userProfile, fixingSummary)
  ) {
    const handleSellerFixSave = async (updatedData: RiepilogoScontiData) => {
      const latestFixing = summaries.find((s) => s.id === fixingSummary.id) ?? fixingSummary;
      const proto = latestFixing.protocollo;
      await saveSellerCorrectedDiscountSummary(latestFixing, updatedData, userProfile);
      setFixingSummary(null);
      setActiveView('list');
      setJustFixedProtocollo(proto);
    };
    const handleSellerFixCancel = () => {
      setActiveView('list');
      setFixingSummary(null);
    };

    if (fixingSummary.tipoVettura === 'USATO') {
      return (
        <RiepilogoScontiUsatoForm
          userProfile={userProfile}
          catalog={catalog}
          mode="seller_fix"
          initialSummary={fixingSummary}
          backLabel="Torna ai Riepiloghi Sconti"
          onBack={handleSellerFixCancel}
          onSellerFixSave={handleSellerFixSave}
        />
      );
    }
    return (
      <RiepilogoScontiForm
        userProfile={userProfile}
        catalog={catalog}
        palmucciModels={palmucciModels}
        mode="seller_fix"
        initialSummary={fixingSummary}
        backLabel="Torna ai Riepiloghi Sconti"
        onBack={handleSellerFixCancel}
        onSellerFixSave={handleSellerFixSave}
      />
    );
  }

  return (
    <div className="max-w-7xl mx-auto py-3 sm:py-6 space-y-5">
      {/* Executive Header Card */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-[0_1px_4px_rgba(11,31,66,0.05)] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#B00014]">
              <Calculator className="w-4 h-4" />
              <span>Certificazione Quadratura · Gruppo Palmucci</span>
            </div>
            <h1 className="font-display text-2xl font-extrabold text-[#0B1F42] tracking-tight">
              Riepiloghi Sconti
            </h1>
            <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">{roleSummaryBanner}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {canSendBoMessage && (
              <button
                type="button"
                onClick={() => setShowMessageComposer(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-[#0B1F42] text-xs font-bold text-indigo-900 hover:text-white transition-colors cursor-pointer"
              >
                <Mail className="w-4 h-4" />
                <span>Messaggio a Venditore</span>
              </button>
            )}
            {canManagePalmucciModels && activeSection === 'nuovo_km0' && (
              <button
                type="button"
                onClick={() => setActiveView('palmucci_models')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50/70 hover:bg-emerald-700 text-xs font-bold text-emerald-900 hover:text-white transition-colors cursor-pointer"
              >
                <Car className="w-4 h-4" />
                <span>Modelli &amp; Sconti Palmucci ({palmucciModels.models.length})</span>
              </button>
            )}
            {isOwnerAdmin && (
              <button
                type="button"
                onClick={() => setActiveView('catalog')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:border-[#0B1F42] text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer"
              >
                <SlidersHorizontal className="w-4 h-4 text-[#B00014]" />
                <span>Finanziarie & Servizi</span>
              </button>
            )}
            {canManageWhatsApp && (
              <button
                type="button"
                onClick={() => {
                  setWaError(null);
                  setShowWhatsAppModal(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:border-emerald-600 text-xs font-bold text-slate-700 hover:text-emerald-700 transition-colors cursor-pointer"
              >
                <Settings className="w-4 h-4 text-emerald-600" />
                <span>WhatsApp Certificatori</span>
              </button>
            )}
            {canCreate && (
              <button
                type="button"
                onClick={() => setActiveView('create')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#B00014] hover:bg-[#8E0010] text-white text-xs font-bold transition-colors cursor-pointer shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {activeSection === 'usato'
                    ? 'Nuovo Riepilogo Usato'
                    : 'Nuovo Riepilogo Nuovo / Km Zero'}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* 2-Section Switcher: Nuovo / Km Zero | Usato */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
            <button
              type="button"
              onClick={() => setActiveSection('nuovo_km0')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeSection === 'nuovo_km0'
                  ? 'bg-[#0B1F42] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#0B1F42]'
              }`}
            >
              <Car className="w-4 h-4" />
              <span>Nuovo / Km Zero</span>
              <span
                className={`font-mono text-[11px] px-1.5 py-0.5 rounded-md ${
                  activeSection === 'nuovo_km0'
                    ? 'bg-white/20 text-white'
                    : 'bg-white text-slate-700'
                }`}
              >
                {nuovoSummaries.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('usato')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                activeSection === 'usato'
                  ? 'bg-[#B00014] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#0B1F42]'
              }`}
            >
              <Calculator className="w-4 h-4" />
              <span>Usato</span>
              <span
                className={`font-mono text-[11px] px-1.5 py-0.5 rounded-md ${
                  activeSection === 'usato'
                    ? 'bg-white/20 text-white'
                    : 'bg-white text-slate-700'
                }`}
              >
                {usatoSummaries.length}
              </span>
            </button>
          </div>
          <div className="text-[11px] text-slate-500 font-semibold">
            {activeSection === 'usato'
              ? 'Certificazione Usato: Stefano Palmucci (Palmucci S.p.A./S.r.l.) · Doppia firma Maurizio Muffi + Massimiliano Parenti (Nuova 4M)'
              : 'Certificazione Nuovo/Km0: Simone Petroni / Maurizio Meoni (Palmucci) · Massimiliano Parenti (+ Maurizio Muffi se con usato) per Nuova 4M'}
          </div>
        </div>

        {/* Interactive Clickable KPI Filter Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 border-t border-slate-100">
          {(
            [
              {
                key: 'ALL' as StatusFilter,
                title: 'Totale Pratiche',
                count: stats.total,
                subtitle: 'Tutti i riepiloghi',
                baseCls: 'bg-white border-slate-200/90 hover:border-[#0B1F42]/50',
                activeCls: 'bg-slate-100/90 border-[#0B1F42] ring-2 ring-[#0B1F42]/20 shadow-sm',
                titleCls: 'text-slate-600',
                countCls: 'text-[#0B1F42]',
                subCls: 'text-slate-500',
              },
              {
                key: 'IN_VERIFICA_BO' as StatusFilter,
                title: 'In Verifica BO',
                count: stats.boVerify,
                subtitle: 'In controllo Back Office',
                baseCls: 'bg-white border-indigo-200 hover:border-indigo-400',
                activeCls: 'bg-indigo-50 border-indigo-600 ring-2 ring-indigo-400/30 shadow-sm',
                titleCls: 'text-indigo-700',
                countCls: 'text-indigo-900',
                subCls: 'text-indigo-700/80',
              },
              {
                key: 'IN_ATTESA' as StatusFilter,
                title: 'In Attesa Firma',
                count: stats.pending,
                subtitle: 'In attesa certificazione',
                baseCls: 'bg-white border-sky-200 hover:border-sky-400',
                activeCls: 'bg-sky-50 border-sky-600 ring-2 ring-sky-400/30 shadow-sm',
                titleCls: 'text-sky-700',
                countCls: 'text-sky-900',
                subCls: 'text-sky-700/80',
              },
              {
                key: 'CERTIFICATO' as StatusFilter,
                title: 'Certificate',
                count: stats.certified,
                subtitle: 'Certificazione completata',
                baseCls: 'bg-white border-emerald-200 hover:border-emerald-400',
                activeCls: 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-400/30 shadow-sm',
                titleCls: 'text-emerald-700',
                countCls: 'text-emerald-900',
                subCls: 'text-emerald-700/80',
              },
              {
                key: 'RIAPERTI_MOD_RESP' as StatusFilter,
                title: 'Riaperti / Modif. / Resp.',
                count: stats.reopened + stats.boMod + stats.rejected,
                subtitle: 'Da rivedere o respinte',
                baseCls: 'bg-white border-amber-200 hover:border-amber-400',
                activeCls: 'bg-amber-50 border-amber-500 ring-2 ring-amber-400/30 shadow-sm',
                titleCls: 'text-amber-700',
                countCls: 'text-amber-900',
                subCls: 'text-amber-700/80',
              },
              {
                key: 'FROZEN' as StatusFilter,
                title: 'Congelate Direz.',
                count: stats.frozen,
                subtitle: 'Bloccate Direzione',
                baseCls: 'bg-white border-red-200 hover:border-[#B00014]/60',
                activeCls: 'bg-red-50 border-[#B00014] ring-2 ring-[#B00014]/25 shadow-sm',
                titleCls: 'text-[#B00014]',
                countCls: 'text-[#B00014]',
                subCls: 'text-red-700/80',
              },
            ] as const
          ).map((card) => {
            const isActive = statusFilter === card.key;
            return (
              <button
                key={card.key}
                type="button"
                onClick={() => toggleKpiFilter(card.key)}
                aria-pressed={isActive}
                className={`text-left rounded-2xl border px-3.5 py-3 transition-all cursor-pointer ${
                  isActive ? card.activeCls : card.baseCls
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider leading-tight ${card.titleCls}`}
                  >
                    {card.title}
                  </span>
                  {isActive && card.key !== 'ALL' && (
                    <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#0B1F42] text-white shrink-0">
                      Attivo
                    </span>
                  )}
                </div>
                <div
                  className={`font-mono text-2xl font-extrabold mt-1 tabular-nums ${card.countCls}`}
                >
                  {card.count}
                </div>
                <div className={`text-[10px] mt-0.5 leading-tight ${card.subCls}`}>
                  {isActive && card.key !== 'ALL'
                    ? 'Clicca di nuovo per tutte'
                    : card.subtitle}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Prominent Seller Notification Alert for Reopened Riepiloghi */}
      {myReopenedSummaries.length > 0 && (
        <section className="bg-orange-50 border-2 border-orange-400 rounded-2xl p-5 shadow-sm space-y-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-display font-extrabold text-sm sm:text-base text-orange-950">
                {myReopenedSummaries.length === 1
                  ? 'Hai 1 Riepilogo Sconti riaperto dal Back Office per correzione'
                  : `Hai ${myReopenedSummaries.length} Riepiloghi Sconti riaperti dal Back Office per correzione`}
              </div>
              <p className="text-xs text-orange-900 mt-0.5">
                Apri il file riaperto, applica le correzioni indicate dal Back Office e premi{' '}
                <strong>“Salva Correzioni e Reinvia al Back Office”</strong>.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {myReopenedSummaries.map((reopened) => (
              <div
                key={reopened.id}
                className="bg-white border border-orange-200 rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-[#0B1F42]">
                      {reopened.protocollo}
                    </span>
                    <span className="font-bold text-slate-900">
                      {reopened.marca} {reopened.modello}
                    </span>
                    <span className="text-slate-500">· {reopened.societa}</span>
                  </div>
                  {reopened.reopenRequest?.note && (
                    <div className="text-xs text-slate-800 bg-orange-50/70 border border-orange-200/80 rounded-lg px-2.5 py-1.5">
                      <span className="font-bold text-orange-900">
                        Nota Back Office ({reopened.reopenRequest.reopenedByName}):
                      </span>{' '}
                      {reopened.reopenRequest.note}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFixingSummary(reopened);
                    setActiveView('seller_fix');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold transition-colors cursor-pointer shrink-0 shadow-sm"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Apri e Correggi Ora</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Post-Correction Confirmation Banner */}
      {justFixedProtocollo && (
        <section className="bg-emerald-50 border-2 border-emerald-400 rounded-2xl p-4 flex items-center justify-between gap-4 shadow-sm">
          <div className="flex items-start gap-3 text-xs text-emerald-950">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            <div>
              <div className="font-display font-extrabold text-sm text-emerald-900">
                Correzioni salvate per {justFixedProtocollo}!
              </div>
              <p className="mt-0.5">
                Il Riepilogo Sconti corretto è stato reinviato al Back Office per la verifica ed è
                nuovamente bloccato per il venditore.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setJustFixedProtocollo(null)}
            className="p-1.5 rounded-lg text-emerald-800 hover:bg-emerald-100 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </section>
      )}

      {/* Post-Save Confirmation Banner (Routed to Back Office Palmucci / Nuova 4M) */}
      {justCreatedSummary && (
        <section className="bg-emerald-50 border-2 border-emerald-400 rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="text-xs text-emerald-950 space-y-1">
              <div className="font-display font-extrabold text-sm text-emerald-900">
                {justCreatedSummary.company === 'NUOVA 4M SRL'
                  ? `Riepilogo Sconti ${justCreatedSummary.protocollo} salvato e inviato a Massimiliano Parenti per controllo e verifica!`
                  : `Riepilogo Sconti ${justCreatedSummary.protocollo} salvato e inviato a ${getBackOfficeTeamLabel(justCreatedSummary.company)}!`}
              </div>
              <p className="leading-relaxed">
                {justCreatedSummary.company === 'NUOVA 4M SRL' ? (
                  <>
                    La pratica per{' '}
                    <strong>
                      {justCreatedSummary.marca} {justCreatedSummary.modello}
                    </strong>{' '}
                    (Nuova 4M S.r.l.) è stata inviata direttamente in controllo e verifica a{' '}
                    <strong>Massimiliano Parenti</strong>
                    {doesSummaryRequireUsedCert(justCreatedSummary)
                      ? ' (doppia certificazione con Maurizio Muffi per presenza usato)'
                      : ''}
                    . Dopo la certificazione potrà essere resa stampabile dal{' '}
                    <strong>Back Office Nuova 4M</strong>.
                  </>
                ) : (
                  <>
                    La pratica per{' '}
                    <strong>
                      {justCreatedSummary.marca} {justCreatedSummary.modello}
                    </strong>{' '}
                    ({justCreatedSummary.societa}) è ora in carico a{' '}
                    <strong>{getBackOfficeTeamLabel(justCreatedSummary.company)}</strong>, che
                    provvederà al controllo e all’invio alla certificazione
                    {justCreatedSummary.tipoVettura === 'USATO'
                      ? ` (Certificatore Usato: ${RIEPILOGO_USATO_PALMUCCI_CERTIFIER_EMAIL})`
                      : doesSummaryRequireUsedCert(justCreatedSummary)
                        ? ` (doppia firma: Resp. Vendite Nuovo + Referente Usato ${RIEPILOGO_USED_PRIMARY_CERTIFIER_EMAIL} / alt. ${RIEPILOGO_USED_BACKUP_CERTIFIER_EMAIL})`
                        : ' (Resp. Vendite Nuovo)'}
                    . Il documento salvato{' '}
                    <strong>non può più essere riaperto dal venditore</strong> (salvo eventuale
                    riapertura per correzione dal Back Office).
                  </>
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setJustCreatedSummary(null)}
            className="p-2 rounded-lg text-emerald-800 hover:bg-emerald-100 cursor-pointer self-start md:self-center shrink-0"
            aria-label="Chiudi avviso"
          >
            <X className="w-4 h-4" />
          </button>
        </section>
      )}

      {loadError && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-[#B00014] text-xs font-semibold">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* Filter Bar */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cerca per cognome/nome cliente, protocollo, marca, modello, telaio o venditore..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 focus:bg-white text-xs font-medium text-slate-900 outline-none focus:border-[#0B1F42]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(() => {
            const scopedCompanies = getScopedTradeInCompanies(userProfile);
            if (scopedCompanies.length === 1 && scopedCompanies[0] === 'NUOVA 4M SRL') {
              return (
                <div className="px-3 py-2 rounded-xl border border-blue-200 bg-blue-50 text-xs font-bold text-[#0B1F42]">
                  Nuova 4M S.r.l. (esclusivo)
                </div>
              );
            }
            const allowedOptions = TRADE_IN_COMPANIES.filter((c) =>
              scopedCompanies.includes(c.value)
            );
            return (
              <select
                aria-label="Filtra per società"
                value={companyFilter}
                onChange={(e) => setCompanyFilter(e.target.value as 'ALL' | TradeInCompany)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 outline-none focus:border-[#0B1F42] cursor-pointer"
              >
                <option value="ALL">
                  {allowedOptions.length === TRADE_IN_COMPANIES.length
                    ? 'Tutte le Aziende'
                    : 'Tutte le Aziende Palmucci'}
                </option>
                {allowedOptions.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            );
          })()}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('ALL');
                setCompanyFilter('ALL');
                setSearchQuery('');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-[11px] font-bold rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[#0B1F42] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Mostra tutte ({sectionSummaries.length})</span>
            </button>
          )}

          <select
            aria-label="Filtra per stato"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 outline-none focus:border-[#0B1F42] cursor-pointer"
          >
            <option value="ALL">Tutti gli Stati ({companyScopedSummaries.length})</option>
            <option value="IN_VERIFICA_BO">In Verifica Back Office ({stats.boVerify})</option>
            <option value="IN_ATTESA">In Attesa Certificazione ({stats.pending})</option>
            <option value="CERTIFICATO">Certificate ({stats.certified})</option>
            <option value="RIAPERTI_MOD_RESP">
              Riaperti / Modificate BO / Respinte ({stats.reopened + stats.boMod + stats.rejected})
            </option>
            <option value="RIAPERTO_VENDITORE">— Solo Riaperti per Correzione Venditore</option>
            <option value="MODIFICATO_BO">— Solo Modificate BO (Da Inviare)</option>
            <option value="RESPINTO">— Solo Respinte</option>
            <option value="FROZEN">Congelate Direzione ({stats.frozen})</option>
          </select>
        </div>
      </section>

      {/* Main Practices Table */}
      <section className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-[0_1px_4px_rgba(11,31,66,0.05)]">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
            <Loader2 className="w-6 h-6 animate-spin text-[#0B1F42]" />
            <span>Caricamento pratiche Riepilogo Sconti...</span>
          </div>
        ) : filteredSummaries.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-2">
            <Calculator className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="font-display font-bold text-sm text-[#0B1F42]">
              Nessun Riepilogo Sconti trovato
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {canCreate
                ? activeSection === 'usato'
                  ? 'Compila un nuovo Riepilogo Sconti Usato per inviarlo al Back Office di competenza.'
                  : 'Compila un nuovo Riepilogo Sconti Nuovo / Km Zero per inviarlo al Back Office di competenza.'
                : 'Non ci sono ancora pratiche corrispondenti ai filtri selezionati.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Protocollo / Data</th>
                  <th className="py-3 px-4">Cliente &amp; Società</th>
                  <th className="py-3 px-4">Veicolo &amp; Pagamento</th>
                  <th className="py-3 px-4 text-right">
                    {activeSection === 'usato' ? 'Vendita / Margine Netto' : 'Quadratura / Delta'}
                  </th>
                  <th className="py-3 px-4">Stato &amp; Firma</th>
                  <th className="py-3 px-4 text-right">Azioni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredSummaries.map((item) => {
                  const isUsatoRow = item.tipoVettura === 'USATO';
                  const canOpenDetail = canUserViewDiscountSummaryDetail(userProfile, item);
                  const canSellerFixRow = canSellerEditReopenedDiscountSummary(userProfile, item);
                  const canPrintRow = canUserPrintCertifiedDiscountSummary(userProfile, item);
                  const needsUsed = doesSummaryRequireUsedCert(item);
                  const nuovoSigned = hasNuovoSignature(item);
                  const usedSigned = hasUsedSignature(item);
                  const canSignNuovoRow =
                    canUserCertifyDiscountSummary(
                      userProfile,
                      item.company,
                      item.tipoVettura,
                      item.marca
                    ) &&
                    item.status === 'IN_ATTESA' &&
                    !item.isFrozen &&
                    !nuovoSigned;
                  const canSignUsedRow =
                    canUserCertifyUsedDiscountSummary(userProfile, item) &&
                    item.status === 'IN_ATTESA' &&
                    !item.isFrozen &&
                    !usedSigned;
                  const waRecipient = getRiepilogoWhatsAppRecipient(
                    item.company,
                    whatsAppConfig,
                    item.tipoVettura,
                    item.marca
                  );
                  const waSollecito = buildRiepilogoWhatsAppUrl(item, whatsAppConfig, 'SOLLECITO');
                  const canEditBoRow = canUserEditDiscountSummary(userProfile, item.company);
                  const isPalmucciRow =
                    item.company === 'PALMUCCI SPA' || item.company === 'PALMUCCI SRL';
                  const isPalmucciCommercialRow =
                    isPalmucciRow && isPalmucciCommercialBrand(item.marca);
                  const isNuova4mRow = item.company === 'NUOVA 4M SRL';
                  const palmucciUsatoWa = buildRiepilogoPalmucciUsatoSollecitoUrls(
                    item,
                    whatsAppConfig,
                    'SOLLECITO'
                  );
                  const showPalmucciCommercialWaRow =
                    isPalmucciCommercialRow &&
                    item.status === 'IN_ATTESA' &&
                    !item.isFrozen &&
                    !nuovoSigned &&
                    Boolean(waSollecito);
                  const showPalmucciUsatoWaRow =
                    canEditBoRow &&
                    isPalmucciRow &&
                    item.status === 'IN_ATTESA' &&
                    !item.isFrozen &&
                    ((isUsatoRow && !isPalmucciCommercialRow && !nuovoSigned) ||
                      (needsUsed && !usedSigned));
                  const nuova4mUsatoWaUrl = buildRiepilogoNuova4mUsatoSollecitoUrl(
                    item,
                    whatsAppConfig,
                    'SOLLECITO'
                  );
                  const showNuova4mUsatoWaRow =
                    canEditBoRow &&
                    isNuova4mRow &&
                    item.status === 'IN_ATTESA' &&
                    !item.isFrozen &&
                    needsUsed &&
                    !usedSigned;
                  const clienteCognome = (
                    item.clienteCognome ??
                    item.payload?.clienteCognome ??
                    ''
                  ).trim();
                  const clienteNome = (item.clienteNome ?? item.payload?.clienteNome ?? '').trim();
                  const clienteFull = `${clienteCognome} ${clienteNome}`.trim();
                  const deltaCls = isUsatoRow
                    ? item.delta >= 0
                      ? 'text-emerald-700'
                      : 'text-[#B00014]'
                    : item.delta > 0.005
                      ? 'text-[#B00014]'
                      : item.delta < -0.005
                        ? 'text-emerald-700'
                        : 'text-[#0B1F42]';

                  return (
                    <tr
                      key={item.id}
                      onClick={() => {
                        if (canOpenDetail) {
                          setSelectedSummaryId(item.id);
                        } else if (canSellerFixRow) {
                          setFixingSummary(item);
                          setActiveView('seller_fix');
                        }
                      }}
                      className={`transition-colors ${
                        canOpenDetail || canSellerFixRow
                          ? 'hover:bg-slate-50/90 cursor-pointer'
                          : 'bg-white'
                      }`}
                    >
                      <td className="py-3.5 px-4 align-top whitespace-nowrap">
                        <div className="font-mono font-bold text-[#0B1F42]">{item.protocollo}</div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {formatRiepilogoTimestamp(item.createdAt)}
                        </div>
                        {item.revisionCount > 0 && (
                          <div className="text-[10px] font-mono font-bold text-amber-700 mt-0.5">
                            Rev. #{item.revisionCount}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        {clienteFull && (
                          <div className="font-bold text-slate-900 uppercase flex flex-wrap items-center gap-1.5">
                            <span>{clienteFull}</span>
                            {(item.tipoCliente ?? item.payload?.tipoCliente) &&
                              (item.tipoCliente ?? item.payload?.tipoCliente) !== 'PRIVATO' && (
                                <span className="normal-case font-semibold text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 border border-slate-200">
                                  {getClientEntityLabel(
                                    item.tipoCliente ?? item.payload?.tipoCliente
                                  )}
                                </span>
                              )}
                          </div>
                        )}
                        <div className="font-semibold text-[#0B1F42] text-[11px] mt-0.5">
                          {item.societa}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          Vend.: {item.sellerName}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="font-bold text-slate-900">
                          {item.marca} {item.modello}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {isUsatoRow ? (
                            <>
                              Usato
                              {item.payload?.usatoDetails?.targa
                                ? ` · ${item.payload.usatoDetails.targa}`
                                : ''}
                              {item.payload?.usatoDetails?.tipoUsato
                                ? ` · ${item.payload.usatoDetails.tipoUsato}`
                                : ''}
                            </>
                          ) : item.tipoVettura === 'KMZERO' ? (
                            'Km Zero'
                          ) : (
                            'Nuovo'
                          )}{' '}
                          · {item.tipoPagamento === 'FINANZIATO' ? 'Finanziato' : 'Contanti'}
                        </div>
                        {needsUsed && (
                          <div className="text-[10px] font-bold text-indigo-700 mt-0.5">
                            Usato di valore · Doppia firma (Nuovo + Ref. Usato)
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                        <div className="font-mono font-bold text-slate-900">
                          {isUsatoRow ? 'Vend. ' : 'Eff. '}
                          {formatEuro(item.totaleEffettivo)}
                        </div>
                        <div className={`font-mono text-[11px] font-bold mt-0.5 ${deltaCls}`}>
                          {isUsatoRow ? 'Netto ' : 'Δ '}
                          {item.delta > 0.005
                            ? isUsatoRow
                              ? formatEuro(item.delta)
                              : `+${formatEuro(item.delta)}`
                            : item.delta < -0.005
                              ? `-${formatEuro(Math.abs(item.delta))}`
                              : formatEuro(0)}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 align-top">
                        <div className="flex flex-col gap-1">
                          {item.status === 'IN_VERIFICA_BO' && (
                            <span className="inline-flex items-center gap-1.5 text-indigo-700 font-bold">
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>In verifica {getBackOfficeTeamLabel(item.company)}</span>
                            </span>
                          )}
                          {item.status === 'RIAPERTO_VENDITORE' && (
                            <>
                              <span className="inline-flex items-center gap-1.5 text-orange-700 font-bold">
                                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                                <span>Riaperto per correzione venditore</span>
                              </span>
                              {item.reopenRequest?.note && (
                                <span className="text-[11px] text-orange-900 bg-orange-50 border border-orange-200 rounded px-2 py-0.5 max-w-[260px] truncate">
                                  {item.reopenRequest.note}
                                </span>
                              )}
                            </>
                          )}
                          {item.status === 'CERTIFICATO' && (
                            <>
                              <span className="inline-flex items-center gap-1.5 text-emerald-700 font-bold">
                                <Award className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  Certificato · {item.certifiedByName}
                                  {item.usedCertification?.certifiedByName
                                    ? ` + ${item.usedCertification.certifiedByName}`
                                    : ''}
                                </span>
                              </span>
                              {isNuova4mRow && item.printableApprovedByBackOffice !== true && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-0.5 w-fit">
                                  <Clock className="w-3 h-3 shrink-0" />
                                  <span>In attesa abilitazione stampa BO Nuova 4M</span>
                                </span>
                              )}
                              {isNuova4mRow && item.printableApprovedByBackOffice === true && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-2 py-0.5 w-fit">
                                  <CheckCircle2 className="w-3 h-3 shrink-0" />
                                  <span>Stampabile (abilitato BO Nuova 4M)</span>
                                </span>
                              )}
                            </>
                          )}
                          {item.status === 'IN_ATTESA' && (
                            <span className="inline-flex items-center gap-1.5 text-sky-700 font-bold">
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {needsUsed
                                  ? nuovoSigned && !usedSigned
                                    ? isNuova4mRow
                                      ? 'Firma Parenti OK · Attesa M. Muffi'
                                      : 'Firma Nuovo OK · Attesa Ref. Usato'
                                    : usedSigned && !nuovoSigned
                                      ? isNuova4mRow
                                        ? 'Firma Muffi OK · Attesa M. Parenti'
                                        : 'Firma Usato OK · Attesa Resp. Nuovo'
                                      : isNuova4mRow
                                        ? 'Attesa doppia firma (M. Parenti + M. Muffi)'
                                        : `Attesa doppia firma (${waRecipient.name} + S. Palmucci / C. Mendola)`
                                  : `In attesa firma (${waRecipient.name})`}
                              </span>
                            </span>
                          )}
                          {item.status === 'MODIFICATO_BO' && (
                            <span className="inline-flex items-center gap-1.5 text-amber-700 font-bold">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>Modificato BO · Da inviare</span>
                            </span>
                          )}
                          {item.status === 'RESPINTO' && (
                            <span className="inline-flex items-center gap-1.5 text-[#B00014] font-bold">
                              <XCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>Respinto ({item.rejectedByName})</span>
                            </span>
                          )}
                          {item.isFrozen && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#B00014]">
                              <Snowflake className="w-3 h-3 shrink-0" />
                              <span>CONGELATA DIREZIONE</span>
                            </span>
                          )}
                        </div>
                      </td>

                      <td
                        className="py-3.5 px-4 align-top text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {/* Seller reopened action OR strict seller lock */}
                          {canSellerFixRow && !canOpenDetail ? (
                            <button
                              type="button"
                              onClick={() => {
                                setFixingSummary(item);
                                setActiveView('seller_fix');
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold transition-colors cursor-pointer shadow-xs"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Correggi e Reinvia</span>
                            </button>
                          ) : !canOpenDetail ? (
                            <div className="inline-flex items-center gap-2">
                              {item.status === 'IN_ATTESA' && !item.isFrozen && waSollecito && (
                                <a
                                  href={waSollecito}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={`Sollecita ${waRecipient.name} su WhatsApp`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-800 text-[11px] font-bold transition-colors"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>Sollecita</span>
                                </a>
                              )}
                              <span
                                title="Dopo il salvataggio il documento non può più essere riaperto dal venditore salvo riapertura Back Office"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-500 text-[11px] font-semibold"
                              >
                                <Lock className="w-3 h-3" />
                                <span>Salvato · Non riapribile</span>
                              </span>
                            </div>
                          ) : (
                            <>
                              {canSellerFixRow && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setFixingSummary(item);
                                    setActiveView('seller_fix');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span>Correggi</span>
                                </button>
                              )}
                              {showPalmucciCommercialWaRow && waSollecito && (
                                <a
                                  href={waSollecito}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  title="Sollecita Andrea Alongi (Resp. Veicoli Commerciali) su WhatsApp"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>WA Alongi</span>
                                </a>
                              )}
                              {showPalmucciUsatoWaRow && palmucciUsatoWa.stefanoUrl && (
                                <a
                                  href={palmucciUsatoWa.stefanoUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  title={`Sollecita Resp. Usato Stefano Palmucci (${palmucciUsatoWa.stefanoEmail}) su WhatsApp`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>WA Stefano</span>
                                </a>
                              )}
                              {showPalmucciUsatoWaRow && palmucciUsatoWa.christianUrl && (
                                <a
                                  href={palmucciUsatoWa.christianUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  title={`Sollecita in alternativa Christian Mendola (${palmucciUsatoWa.christianEmail}) su WhatsApp`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-400 text-emerald-900 text-[11px] font-bold transition-colors"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>WA Christian</span>
                                </a>
                              )}
                              {showNuova4mUsatoWaRow && nuova4mUsatoWaUrl && (
                                <a
                                  href={nuova4mUsatoWaUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  title={`Sollecita Resp. Usato Maurizio Muffi (${RIEPILOGO_USATO_NUOVA_4M_PRIMARY_CERTIFIER_EMAIL}) su WhatsApp`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold transition-colors"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  <span>WA Muffi</span>
                                </a>
                              )}
                                {canPrintRow && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const certMeta = buildRiepilogoCertificationPdfMeta(item);
                                      if (certMeta) {
                                        if (isUsatoRow) {
                                          downloadRiepilogoScontiUsatoPdf(
                                            item.payload,
                                            catalog,
                                            certMeta
                                          );
                                        } else {
                                          downloadRiepilogoScontiPdf(
                                            item.payload,
                                            catalog,
                                            certMeta
                                          );
                                        }
                                      }
                                    }}
                                    title="Stampa PDF Certificato (Solo Back Office)"
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold transition-colors cursor-pointer"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>PDF</span>
                                  </button>
                                )}
                              <button
                                type="button"
                                onClick={() => setSelectedSummaryId(item.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:border-[#0B1F42] text-[#0B1F42] text-[11px] font-bold transition-colors cursor-pointer"
                              >
                                {canSignUsedRow ? (
                                  <>
                                    <FileCheck2 className="w-3.5 h-3.5 text-indigo-700" />
                                    <span>Certifica Usato</span>
                                  </>
                                ) : canSignNuovoRow ? (
                                  <>
                                    <FileCheck2 className="w-3.5 h-3.5 text-emerald-700" />
                                    <span>Certifica</span>
                                  </>
                                ) : isBackOffice &&
                                  (item.status === 'IN_VERIFICA_BO' ||
                                    item.status === 'MODIFICATO_BO') &&
                                  !item.isFrozen ? (
                                  <>
                                    <FileCheck2 className="w-3.5 h-3.5 text-indigo-700" />
                                    <span>Verifica / Invia</span>
                                  </>
                                ) : item.status === 'CERTIFICATO' && !canEditBoRow ? (
                                  <>
                                    <Eye className="w-3.5 h-3.5 text-emerald-700" />
                                    <span>Visualizza</span>
                                  </>
                                ) : (
                                  <>
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>Apri</span>
                                  </>
                                )}
                              </button>
                            </>
                          )}

                          {isOwnerAdmin && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(item)}
                              title="Elimina riga (solo titolare utenza)"
                              className="p-1.5 text-red-700 bg-red-50 border border-red-200 hover:bg-[#B00014] hover:text-white hover:border-[#B00014] rounded-md transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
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

      {/* Governance Summary Card */}
      <section className="bg-slate-50 border border-slate-200 rounded-2xl p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600">
        {activeSection === 'usato' ? (
          <>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#0B1F42] shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-[#0B1F42]">
                  Usato Palmucci S.p.A. &amp; Palmucci S.r.l.
                </div>
                <p className="mt-0.5 leading-relaxed">
                  Iter: Venditore → <strong>Back Office Palmucci</strong> (modifica/riapri/invia) →
                  Certificazione Usato{' '}
                  <strong>{RIEPILOGO_USATO_PALMUCCI_CERTIFIER_EMAIL}</strong> (Stefano Palmucci).
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-[#0B1F42]">Usato Nuova 4M S.r.l.</div>
                <p className="mt-0.5 leading-relaxed">
                  Iter: Venditore → Controllo &amp; Verifica{' '}
                  <strong>Massimiliano Parenti</strong> +{' '}
                  <strong>Maurizio Muffi</strong> (doppia certificazione) →{' '}
                  <strong>Back Office Nuova 4M</strong> abilita stampa PDF.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-[#0B1F42]">Stampa &amp; Blocco Direzione</div>
                <p className="mt-0.5 leading-relaxed">
                  Stampa PDF certificato abilitata dal <strong>Back Office</strong> competente. I{' '}
                  <strong>Titolari</strong> possono consultare e congelare le pratiche.
                </p>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#0B1F42] shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-[#0B1F42]">
                  Palmucci S.p.A. &amp; Palmucci S.r.l.
                </div>
                <p className="mt-0.5 leading-relaxed">
                  Iter: Venditore → <strong>Back Office Palmucci</strong> (modifica/riapri/invia) →
                  Certificazione <strong>{RIEPILOGO_PALMUCCI_PRIMARY_CERTIFIER_EMAIL}</strong> (o{' '}
                  <strong>{RIEPILOGO_PALMUCCI_BACKUP_CERTIFIER_EMAIL}</strong>). WhatsApp solo a{' '}
                  <strong>Simone Petroni</strong>.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-[#0B1F42]">Nuova 4M S.r.l.</div>
                <p className="mt-0.5 leading-relaxed">
                  Iter: Venditore → Controllo &amp; Verifica{' '}
                  <strong>{RIEPILOGO_NUOVA_4M_CERTIFIER_EMAIL}</strong> (Massimiliano Parenti; con
                  usato doppia firma + <strong>Maurizio Muffi</strong>) →{' '}
                  <strong>Back Office Nuova 4M</strong> abilita stampa PDF.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-[#0B1F42]">Usato di Valore (No Rottamazione)</div>
                <p className="mt-0.5 leading-relaxed">
                  Quando è presente un <strong>usato di valore</strong> è obbligatoria la doppia
                  firma lato Usato: per Palmucci{' '}
                  <strong>{RIEPILOGO_USED_PRIMARY_CERTIFIER_EMAIL}</strong> (Stefano Palmucci) o{' '}
                  <strong>{RIEPILOGO_USED_BACKUP_CERTIFIER_EMAIL}</strong> (Christian Mendola); per
                  Nuova 4M <strong>{RIEPILOGO_USATO_NUOVA_4M_PRIMARY_CERTIFIER_EMAIL}</strong>{' '}
                  (Maurizio Muffi).
                </p>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Standalone Back Office / Owner Message Composer Modal */}
      {showMessageComposer && canSendBoMessage && (
        <BackOfficeMessageComposerModal
          userProfile={userProfile}
          prefill={{
            reparto: activeSection === 'usato' ? 'USATO' : 'NUOVO_KM0',
          }}
          onClose={() => setShowMessageComposer(false)}
        />
      )}

      {/* Detail Modal (guarded: sellers can view their own CERTIFICATO summaries in read-only mode) */}
      {selectedSummary && canUserViewDiscountSummaryDetail(userProfile, selectedSummary) && (
        <RiepilogoScontiDetailModal
          summary={selectedSummary}
          userProfile={userProfile}
          catalog={catalog}
          whatsAppConfig={whatsAppConfig}
          onClose={() => setSelectedSummaryId(null)}
          onRequestBackOfficeEdit={(target) => {
            setSelectedSummaryId(null);
            setEditingSummary(target);
            setActiveView('bo_edit');
          }}
          onRequestOwnerDelete={
            isOwnerAdmin
              ? (target) => {
                  setDeleteTarget(target);
                }
              : undefined
          }
        />
      )}

      {/* WhatsApp Config Modal */}
      {showWhatsAppModal && canManageWhatsApp && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
            <div className="bg-[#0B1F42] text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-emerald-400" />
                <h3 className="font-display font-bold text-sm">
                  Numeri WhatsApp Certificatori Riepilogo Sconti
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowWhatsAppModal(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveWhatsApp} className="p-5 space-y-4">
              {waError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-[#B00014]">
                  {waError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                  Nuovo / Km0 · Palmucci S.p.A. / S.r.l. — SOLO Simone Petroni
                </label>
                <p className="text-[11px] text-slate-500 mb-1.5">
                  {RIEPILOGO_PALMUCCI_PRIMARY_CERTIFIER_EMAIL} (Maurizio Meoni resta certificatore
                  alternativo senza invio WhatsApp).
                </p>
                <input
                  type="text"
                  value={waPalmucciInput}
                  onChange={(e) => setWaPalmucciInput(e.target.value)}
                  placeholder="Es. 393331234567"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900 outline-none focus:border-[#0B1F42]"
                />
              </div>

              <div className="pt-2 border-t border-slate-100">
                <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                  Veicoli Commerciali (Fiat / Peugeot Professional) · Palmucci S.p.A. — Andrea Alongi
                </label>
                <p className="text-[11px] text-slate-500 mb-1.5">
                  {PALMUCCI_COMMERCIAL_CERTIFIER_EMAIL} (sollecito WhatsApp Veicoli Commerciali; in
                  assenza di Andrea Alongi certifica Simone Petroni).
                </p>
                <input
                  type="text"
                  value={waPalmucciCommercialInput}
                  onChange={(e) => setWaPalmucciCommercialInput(e.target.value)}
                  placeholder="393349930097"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900 outline-none focus:border-[#0B1F42]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                  Nuova 4M S.r.l. (Nuovo/Km0 e Doppia Firma Usato) — Massimiliano Parenti
                </label>
                <p className="text-[11px] text-slate-500 mb-1.5">
                  {RIEPILOGO_NUOVA_4M_CERTIFIER_EMAIL} (invio e sollecito WhatsApp Nuova 4M lato
                  Nuovo / Direzione).
                </p>
                <input
                  type="text"
                  value={waNuova4mInput}
                  onChange={(e) => setWaNuova4mInput(e.target.value)}
                  placeholder="Es. 393337654321"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900 outline-none focus:border-[#0B1F42]"
                />
              </div>

              <div className="pt-2 border-t border-slate-100">
                <label className="block text-xs font-bold text-[#B00014] mb-1">
                  Usato · Palmucci S.p.A. / S.r.l. — Stefano Palmucci (Responsabile Usato)
                </label>
                <p className="text-[11px] text-slate-500 mb-1.5">
                  {RIEPILOGO_USATO_PALMUCCI_CERTIFIER_EMAIL} (sollecito WhatsApp da Back Office
                  Palmucci a Responsabile Usato).
                </p>
                <input
                  type="text"
                  value={waPalmucciUsatoInput}
                  onChange={(e) => setWaPalmucciUsatoInput(e.target.value)}
                  placeholder="Es. 393331112233"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900 outline-none focus:border-[#0B1F42]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#B00014] mb-1">
                  Usato · Palmucci S.p.A. / S.r.l. (Alternativa) — Christian Mendola
                </label>
                <p className="text-[11px] text-slate-500 mb-1.5">
                  {RIEPILOGO_USED_BACKUP_CERTIFIER_EMAIL} (sollecito WhatsApp alternativo da Back
                  Office Palmucci).
                </p>
                <input
                  type="text"
                  value={waPalmucciUsatoBackupInput}
                  onChange={(e) => setWaPalmucciUsatoBackupInput(e.target.value)}
                  placeholder="Es. 393339998877"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900 outline-none focus:border-[#0B1F42]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#B00014] mb-1">
                  Usato &amp; Permute · Nuova 4M S.r.l. — Maurizio Muffi (Resp. Usato)
                </label>
                <p className="text-[11px] text-slate-500 mb-1.5">
                  {RIEPILOGO_USATO_NUOVA_4M_PRIMARY_CERTIFIER_EMAIL} (sollecito WhatsApp lato Usato
                  Nuova 4M per doppia certificazione con Massimiliano Parenti).
                </p>
                <input
                  type="text"
                  value={waNuova4mUsatoInput}
                  onChange={(e) => setWaNuova4mUsatoInput(e.target.value)}
                  placeholder="Es. 393334445566"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900 outline-none focus:border-[#0B1F42]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowWhatsAppModal(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  disabled={waSaving}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {waSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Salva Numeri WhatsApp</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Owner-Only Test Row Delete Confirm Modal */}
      {deleteTarget && isOwnerAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 text-[#B00014] flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display font-extrabold text-sm text-[#0B1F42]">
                  Elimina riga di prova {deleteTarget.protocollo}?
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Stai eliminando definitivamente la pratica{' '}
                  <strong>
                    {deleteTarget.marca} {deleteTarget.modello}
                  </strong>{' '}
                  ({deleteTarget.sellerName}). Azione riservata esclusivamente al tuo account.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Annulla
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmOwnerDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B00014] hover:bg-[#8E0010] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Elimina Definitivamente</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
