import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bell,
  Calculator,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  Loader2,
  Lock,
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
  RIEPILOGO_NUOVA_4M_CERTIFIER_EMAIL,
  RIEPILOGO_PALMUCCI_BACKUP_CERTIFIER_EMAIL,
  RIEPILOGO_PALMUCCI_PRIMARY_CERTIFIER_EMAIL,
  RIEPILOGO_USED_CERTIFIER_EMAIL,
  TRADE_IN_COMPANIES,
  isRiepilogoNuova4mCertifierEmail,
  isRiepilogoPalmucciCertifierEmail,
  isRiepilogoUsedCertifierEmail,
} from '../../constants/packages';
import { DEFAULT_RIEPILOGO_SCONTI_CATALOG } from '../../constants/riepilogoScontiCatalog';
import { isBootstrappedAdminEmail } from '../../services/firestoreService';
import {
  buildRiepilogoCertificationPdfMeta,
  buildRiepilogoWhatsAppUrl,
  canSellerEditReopenedDiscountSummary,
  canUserCertifyDiscountSummary,
  canUserCertifyUsedDiscountSummary,
  canUserCreateDiscountSummary,
  canUserEditDiscountSummary,
  canUserFreezeDiscountSummary,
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
  subscribeRiepilogoScontiCatalog,
  subscribeRiepilogoWhatsAppConfig,
} from '../../services/riepilogoScontiService';
import type {
  DiscountSummaryDoc,
  DiscountSummaryStatus,
  RiepilogoScontiCatalogDoc,
  RiepilogoScontiData,
  RiepilogoScontiWhatsAppConfigDoc,
  TradeInCompany,
  UserProfileDoc,
} from '../../types';
import { formatEuro } from '../../utils/currency';
import { downloadRiepilogoScontiPdf } from '../../utils/riepilogoScontiPdfGenerator';
import { RiepilogoScontiCatalogManager } from '../RiepilogoScontiCatalogManager';
import { RiepilogoScontiForm } from '../RiepilogoScontiForm';
import { RiepilogoScontiDetailModal } from './RiepilogoScontiDetailModal';

interface RiepilogoScontiWorkspaceProps {
  userProfile: UserProfileDoc;
}

type StatusFilter = 'ALL' | DiscountSummaryStatus | 'FROZEN';

export const RiepilogoScontiWorkspace: React.FC<RiepilogoScontiWorkspaceProps> = ({
  userProfile,
}) => {
  const [summaries, setSummaries] = useState<DiscountSummaryDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [catalog, setCatalog] = useState<RiepilogoScontiCatalogDoc>(
    DEFAULT_RIEPILOGO_SCONTI_CATALOG
  );
  const [whatsAppConfig, setWhatsAppConfig] = useState<RiepilogoScontiWhatsAppConfigDoc>({
    palmucciCertifierWhatsappNumber: '',
    nuova4mCertifierWhatsappNumber: '',
  });

  // Sub-views
  const [activeView, setActiveView] = useState<
    'list' | 'create' | 'bo_edit' | 'seller_fix' | 'catalog'
  >('list');
  const [editingSummary, setEditingSummary] = useState<DiscountSummaryDoc | null>(null);
  const [fixingSummary, setFixingSummary] = useState<DiscountSummaryDoc | null>(null);
  const [selectedSummaryId, setSelectedSummaryId] = useState<string | null>(null);
  const [justCreatedSummary, setJustCreatedSummary] = useState<DiscountSummaryDoc | null>(null);
  const [justFixedProtocollo, setJustFixedProtocollo] = useState<string | null>(null);

  // WhatsApp settings modal
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const [waPalmucciInput, setWaPalmucciInput] = useState('');
  const [waNuova4mInput, setWaNuova4mInput] = useState('');
  const [waSaving, setWaSaving] = useState(false);
  const [waError, setWaError] = useState<string | null>(null);

  // Owner-only test row deletion modal
  const [deleteTarget, setDeleteTarget] = useState<DiscountSummaryDoc | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [companyFilter, setCompanyFilter] = useState<'ALL' | TradeInCompany>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');

  const isOwnerAdmin = isBootstrappedAdminEmail(userProfile.email);
  const canCreate = canUserCreateDiscountSummary(userProfile);
  const isBackOffice = canUserEditDiscountSummary(userProfile);
  const isTitolare = canUserFreezeDiscountSummary(userProfile);
  const canManageWhatsApp = canUserManageRiepilogoWhatsApp(userProfile);
  const isPalmucciCert = isRiepilogoPalmucciCertifierEmail(userProfile.email);
  const isNuova4mCert = isRiepilogoNuova4mCertifierEmail(userProfile.email);
  const isUsedCert = isRiepilogoUsedCertifierEmail(userProfile.email);

  useEffect(() => {
    const unsubCatalog = subscribeRiepilogoScontiCatalog((next) => setCatalog(next));
    const unsubWa = subscribeRiepilogoWhatsAppConfig((next) => {
      setWhatsAppConfig(next);
      setWaPalmucciInput(next.palmucciCertifierWhatsappNumber);
      setWaNuova4mInput(next.nuova4mCertifierWhatsappNumber);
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

  const stats = useMemo(() => {
    let boVerify = 0;
    let reopened = 0;
    let pending = 0;
    let certified = 0;
    let boMod = 0;
    let rejected = 0;
    let frozen = 0;
    summaries.forEach((s) => {
      if (s.isFrozen) frozen += 1;
      if (s.status === 'IN_VERIFICA_BO') boVerify += 1;
      else if (s.status === 'RIAPERTO_VENDITORE') reopened += 1;
      else if (s.status === 'IN_ATTESA') pending += 1;
      else if (s.status === 'CERTIFICATO') certified += 1;
      else if (s.status === 'MODIFICATO_BO') boMod += 1;
      else if (s.status === 'RESPINTO') rejected += 1;
    });
    return { total: summaries.length, boVerify, reopened, pending, certified, boMod, rejected, frozen };
  }, [summaries]);

  const filteredSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return summaries.filter((item) => {
      if (companyFilter !== 'ALL' && item.company !== companyFilter) return false;
      if (statusFilter === 'FROZEN') {
        if (!item.isFrozen) return false;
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
        item.certifiedByName || '',
        item.usedCertification?.certifiedByName || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [summaries, searchQuery, companyFilter, statusFilter]);

  const roleSummaryBanner = useMemo(() => {
    if (userProfile.role === 'back_office_palmucci') {
      return 'Profilo Back Office Palmucci: ricevi i Riepiloghi Sconti Palmucci S.p.A. / S.r.l. dai venditori, puoi modificarli, riaprirli al venditore con nota di correzione, inviarli alla certificazione (Resp. Nuovo + Ref. Usato se usato di valore) e stampare il PDF certificato.';
    }
    if (userProfile.role === 'back_office_nuova4m') {
      return 'Profilo Back Office Nuova 4M: ricevi i Riepiloghi Sconti Nuova 4M S.r.l. dai venditori, puoi modificarli, riaprirli al venditore con nota di correzione, inviarli alla certificazione (Massimiliano Parenti + Ref. Usato se usato di valore) e stampare il PDF certificato.';
    }
    if (isBackOffice) {
      return 'Profilo Back Office Generale: ricevi le pratiche dai venditori, puoi modificarle, riaprirle al venditore con nota di correzione, inviarle alla certificazione e stampare il PDF certificato.';
    }
    if (isTitolare) {
      return 'Profilo Titolare / Direzione: puoi consultare tutti i Riepiloghi Sconti e bloccare/congelare le pratiche tramite il pulsante rosso dedicato.';
    }
    if (isUsedCert) {
      return 'Referente Usato (Christian Mendola): visualizzi e certifichi con firma digitale lato Usato tutti i Riepiloghi Sconti con usato di valore (non rottamazione), in affiancamento al Resp. Vendite Nuovo.';
    }
    if (isPalmucciCert) {
      return 'Certificatore Palmucci S.p.A. / Palmucci S.r.l.: controlli le pratiche inviate da Back Office Palmucci in sola lettura per certificarle con firma digitale o rifiutarle (con usato di valore si affianca la firma di Christian Mendola).';
    }
    if (isNuova4mCert) {
      return 'Certificatore Nuova 4M S.r.l.: controlli le pratiche inviate da Back Office Nuova 4M in sola lettura per certificarle con firma digitale o rifiutarle (con usato di valore si affianca la firma di Christian Mendola).';
    }
    if (userProfile.role === 'admin') {
      return 'Profilo Amministratore: visione completa pratiche, configurazione catalogo finanziarie/servizi e numeri WhatsApp. Verifica/modifica BO, certificazione e stampa PDF restano riservate ai ruoli dedicati.';
    }
    return 'Profilo Venditore: visualizzi esclusivamente le tue pratiche. Dopo il salvataggio il documento passa a Back Office e resta bloccato, salvo eventuale riapertura per correzione richiesta dal Back Office.';
  }, [isBackOffice, isTitolare, isUsedCert, isPalmucciCert, isNuova4mCert, userProfile.role]);

  const handleSaveWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaError(null);
    setWaSaving(true);
    try {
      await saveRiepilogoWhatsAppConfig({
        palmucciCertifierWhatsappNumber: waPalmucciInput,
        nuova4mCertifierWhatsappNumber: waNuova4mInput,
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

  // Sub-view: Seller Create New Riepilogo Sconti
  if (activeView === 'create' && canCreate) {
    return (
      <RiepilogoScontiForm
        userProfile={userProfile}
        catalog={catalog}
        mode="create"
        backLabel="Torna alle Pratiche"
        onBack={() => setActiveView('list')}
        onOpenCatalogManager={isOwnerAdmin ? () => setActiveView('catalog') : undefined}
        onCreated={(saved) => {
          setJustCreatedSummary(saved);
          setActiveView('list');
        }}
      />
    );
  }

  // Sub-view: Back Office Edit Existing Riepilogo Sconti
  if (activeView === 'bo_edit' && isBackOffice && editingSummary) {
    return (
      <RiepilogoScontiForm
        userProfile={userProfile}
        catalog={catalog}
        mode="back_office_edit"
        initialSummary={editingSummary}
        backLabel="Annulla Modifica"
        onBack={() => {
          setActiveView('list');
          setSelectedSummaryId(editingSummary.id);
          setEditingSummary(null);
        }}
        onBackOfficeSave={async (
          updatedData: RiepilogoScontiData,
          editNotes: string,
          sendDirectlyToCertifier: boolean
        ) => {
          await modifyDiscountSummaryAsBackOffice(
            editingSummary,
            updatedData,
            editNotes,
            userProfile,
            sendDirectlyToCertifier
          );
          const reopenedId = editingSummary.id;
          setEditingSummary(null);
          setActiveView('list');
          setSelectedSummaryId(reopenedId);
        }}
      />
    );
  }

  // Sub-view: Seller Fix Reopened Riepilogo Sconti
  if (
    activeView === 'seller_fix' &&
    fixingSummary &&
    canSellerEditReopenedDiscountSummary(userProfile, fixingSummary)
  ) {
    return (
      <RiepilogoScontiForm
        userProfile={userProfile}
        catalog={catalog}
        mode="seller_fix"
        initialSummary={fixingSummary}
        backLabel="Torna alle Pratiche"
        onBack={() => {
          setActiveView('list');
          setFixingSummary(null);
        }}
        onSellerFixSave={async (updatedData: RiepilogoScontiData) => {
          const proto = fixingSummary.protocollo;
          await saveSellerCorrectedDiscountSummary(fixingSummary, updatedData, userProfile);
          setFixingSummary(null);
          setActiveView('list');
          setJustFixedProtocollo(proto);
        }}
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
              Riepilogo Sconti Nuovo Km Zero
            </h1>
            <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">{roleSummaryBanner}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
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
                <span>Nuovo Riepilogo Sconti</span>
              </button>
            )}
          </div>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 pt-2 border-t border-slate-100">
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Totale Pratiche
            </div>
            <div className="font-mono text-xl font-extrabold text-[#0B1F42] mt-0.5 tabular-nums">
              {stats.total}
            </div>
          </div>
          <div className="bg-indigo-50/70 border border-indigo-200/80 rounded-xl px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-700">
              In Verifica BO
            </div>
            <div className="font-mono text-xl font-extrabold text-indigo-900 mt-0.5 tabular-nums">
              {stats.boVerify}
            </div>
          </div>
          <div className="bg-sky-50/70 border border-sky-200/80 rounded-xl px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-sky-700">
              In Attesa Firma
            </div>
            <div className="font-mono text-xl font-extrabold text-sky-900 mt-0.5 tabular-nums">
              {stats.pending}
            </div>
          </div>
          <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-xl px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
              Certificate
            </div>
            <div className="font-mono text-xl font-extrabold text-emerald-900 mt-0.5 tabular-nums">
              {stats.certified}
            </div>
          </div>
          <div className="bg-amber-50/70 border border-amber-200/80 rounded-xl px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-700">
              Riaperti / Modif. / Resp.
            </div>
            <div className="font-mono text-xl font-extrabold text-amber-900 mt-0.5 tabular-nums">
              {stats.reopened + stats.boMod + stats.rejected}
            </div>
          </div>
          <div className="bg-red-50/70 border border-red-200/80 rounded-xl px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#B00014]">
              Congelate Direz.
            </div>
            <div className="font-mono text-xl font-extrabold text-[#B00014] mt-0.5 tabular-nums">
              {stats.frozen}
            </div>
          </div>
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
                Riepilogo Sconti {justCreatedSummary.protocollo} salvato e inviato a{' '}
                {getBackOfficeTeamLabel(justCreatedSummary.company)}!
              </div>
              <p className="leading-relaxed">
                La pratica per{' '}
                <strong>
                  {justCreatedSummary.marca} {justCreatedSummary.modello}
                </strong>{' '}
                ({justCreatedSummary.societa}) è ora in carico a{' '}
                <strong>{getBackOfficeTeamLabel(justCreatedSummary.company)}</strong>, che provvederà
                al controllo e all’invio alla certificazione
                {doesSummaryRequireUsedCert(justCreatedSummary)
                  ? ` (doppia firma: Resp. Vendite Nuovo + Referente Usato ${RIEPILOGO_USED_CERTIFIER_EMAIL})`
                  : ' (Resp. Vendite Nuovo)'}
                . Il documento salvato{' '}
                <strong>non può più essere riaperto dal venditore</strong> (salvo eventuale
                riapertura per correzione dal Back Office).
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
          <select
            aria-label="Filtra per società"
            value={companyFilter}
            onChange={(e) => setCompanyFilter(e.target.value as 'ALL' | TradeInCompany)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 outline-none focus:border-[#0B1F42] cursor-pointer"
          >
            <option value="ALL">Tutte le Aziende</option>
            {TRADE_IN_COMPANIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filtra per stato"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 outline-none focus:border-[#0B1F42] cursor-pointer"
          >
            <option value="ALL">Tutti gli Stati</option>
            <option value="IN_VERIFICA_BO">In Verifica Back Office</option>
            <option value="RIAPERTO_VENDITORE">Riaperti per Correzione Venditore</option>
            <option value="IN_ATTESA">In Attesa Certificazione</option>
            <option value="CERTIFICATO">Certificate</option>
            <option value="MODIFICATO_BO">Modificate BO (Da Inviare)</option>
            <option value="RESPINTO">Respinte</option>
            <option value="FROZEN">Congelate Direzione</option>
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
                ? 'Compila un nuovo Riepilogo Sconti Nuovo Km Zero per inviarlo al Back Office di competenza.'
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
                  <th className="py-3 px-4 text-right">Quadratura / Delta</th>
                  <th className="py-3 px-4">Stato &amp; Firma</th>
                  <th className="py-3 px-4 text-right">Azioni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredSummaries.map((item) => {
                  const canOpenDetail = canUserViewDiscountSummaryDetail(userProfile, item);
                  const canSellerFixRow = canSellerEditReopenedDiscountSummary(userProfile, item);
                  const canPrintRow = canUserPrintCertifiedDiscountSummary(userProfile, item);
                  const needsUsed = doesSummaryRequireUsedCert(item);
                  const nuovoSigned = hasNuovoSignature(item);
                  const usedSigned = hasUsedSignature(item);
                  const canSignNuovoRow =
                    canUserCertifyDiscountSummary(userProfile, item.company) &&
                    item.status === 'IN_ATTESA' &&
                    !item.isFrozen &&
                    !nuovoSigned;
                  const canSignUsedRow =
                    canUserCertifyUsedDiscountSummary(userProfile, item) &&
                    item.status === 'IN_ATTESA' &&
                    !item.isFrozen &&
                    !usedSigned;
                  const waRecipient = getRiepilogoWhatsAppRecipient(item.company, whatsAppConfig);
                  const waSollecito = buildRiepilogoWhatsAppUrl(item, whatsAppConfig, 'SOLLECITO');
                  const clienteCognome = (
                    item.clienteCognome ??
                    item.payload?.clienteCognome ??
                    ''
                  ).trim();
                  const clienteNome = (item.clienteNome ?? item.payload?.clienteNome ?? '').trim();
                  const clienteFull = `${clienteCognome} ${clienteNome}`.trim();
                  const deltaCls =
                    item.delta > 0.005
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
                          <div className="font-bold text-slate-900 uppercase">{clienteFull}</div>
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
                          {item.tipoVettura === 'KMZERO' ? 'Km Zero' : 'Nuovo'} ·{' '}
                          {item.tipoPagamento === 'FINANZIATO' ? 'Finanziato' : 'Contanti'}
                        </div>
                        {needsUsed && (
                          <div className="text-[10px] font-bold text-indigo-700 mt-0.5">
                            Usato di valore · Doppia firma (Nuovo + Ref. Usato)
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 align-top text-right whitespace-nowrap">
                        <div className="font-mono font-bold text-slate-900">
                          Eff. {formatEuro(item.totaleEffettivo)}
                        </div>
                        <div className={`font-mono text-[11px] font-bold mt-0.5 ${deltaCls}`}>
                          Δ{' '}
                          {item.delta > 0.005
                            ? `+${formatEuro(item.delta)}`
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
                            <span className="inline-flex items-center gap-1.5 text-emerald-700 font-bold">
                              <Award className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                Certificato · {item.certifiedByName}
                                {item.usedCertification?.certifiedByName
                                  ? ` + ${item.usedCertification.certifiedByName}`
                                  : ''}
                              </span>
                            </span>
                          )}
                          {item.status === 'IN_ATTESA' && (
                            <span className="inline-flex items-center gap-1.5 text-sky-700 font-bold">
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {needsUsed
                                  ? nuovoSigned && !usedSigned
                                    ? 'Firma Nuovo OK · Attesa Ref. Usato'
                                    : usedSigned && !nuovoSigned
                                      ? 'Firma Usato OK · Attesa Resp. Nuovo'
                                      : `Attesa doppia firma (${waRecipient.name} + C. Mendola)`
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
                              {canPrintRow && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const certMeta = buildRiepilogoCertificationPdfMeta(item);
                                    if (certMeta) {
                                      downloadRiepilogoScontiPdf(item.payload, catalog, certMeta);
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
              Iter: Venditore → <strong>Back Office Nuova 4M</strong> (modifica/riapri/invia) →
              Certificazione &amp; WhatsApp{' '}
              <strong>{RIEPILOGO_NUOVA_4M_CERTIFIER_EMAIL}</strong> (Massimiliano Parenti).
            </p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-indigo-700 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-[#0B1F42]">Usato di Valore (No Rottamazione)</div>
            <p className="mt-0.5 leading-relaxed">
              Quando è presente un <strong>usato di valore</strong>, oltre al Resp. Vendite Nuovo è
              obbligatoria la certificazione del <strong>Referente Usato</strong>:{' '}
              <strong>{RIEPILOGO_USED_CERTIFIER_EMAIL}</strong> (Christian Mendola).
            </p>
          </div>
        </div>
      </section>

      {/* Detail Modal (STRICTLY guarded: never opens for sellers) */}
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
                  Palmucci S.p.A. / S.r.l. — SOLO Simone Petroni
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
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900 outline-none focus:border-[#0B1F42]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                  Nuova 4M S.r.l. — Massimiliano Parenti
                </label>
                <p className="text-[11px] text-slate-500 mb-1.5">
                  {RIEPILOGO_NUOVA_4M_CERTIFIER_EMAIL} (invio e sollecito WhatsApp Nuova 4M).
                </p>
                <input
                  type="text"
                  value={waNuova4mInput}
                  onChange={(e) => setWaNuova4mInput(e.target.value)}
                  placeholder="Es. 393337654321"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900 outline-none focus:border-[#0B1F42]"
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
