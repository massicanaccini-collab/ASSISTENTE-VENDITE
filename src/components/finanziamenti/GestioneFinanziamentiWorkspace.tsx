import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Edit3,
  FileSignature,
  FileText,
  Filter,
  History,
  ListChecks,
  Loader2,
  MessageSquare,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  FINANCING_NUOVA4M_EVALUATOR_EMAILS,
  FINANCING_PALMUCCI_EVALUATOR_EMAIL,
  TRADE_IN_COMPANIES,
  getFinancingEvaluatorLabelsForCompany,
  getScopedTradeInCompanies,
  isFinancingNuova4mEvaluatorEmail,
  isFinancingPalmucciEvaluatorEmail,
} from '../../constants/packages';
import {
  FINANCING_STATUS_META,
  canUserCreateFinancingApplication,
  canUserEditFinancingApplication,
  canUserEvaluateFinancingApplication,
  canUserReopenFinancingApplication,
  deleteFinancingApplication,
  getEffectiveFinancingStatus,
  reopenFinancingApplication,
  subscribeFinancingApplications,
  subscribeFinancingCommunications,
} from '../../services/financingApplicationService';
import { isBootstrappedAdminEmail } from '../../services/firestoreService';
import { timestampToMillis } from '../../services/vgfService';
import type {
  FinancingApplicationDoc,
  FinancingApplicationStatus,
  FinancingCommunicationDoc,
  TradeInCompany,
  UserProfileDoc,
} from '../../types';
import { formatEuro } from '../../utils/currency';
import { downloadFinancingIstruttoriaPdf } from '../../utils/istruttoriaPdfGenerator';
import { FinancingIstruttoriaForm } from '../FinancingIstruttoriaForm';
import { FinancingApplicationDetailModal } from './FinancingApplicationDetailModal';
import { FinancingCommunicationsSection } from './FinancingCommunicationsSection';
import { FinancingStepUpdateModal } from './FinancingStepUpdateModal';

interface GestioneFinanziamentiWorkspaceProps {
  userProfile: UserProfileDoc;
}

type WorkspaceTab = 'pratiche' | 'comunicazioni';

type StatusFilterValue =
  | 'ALL'
  | FinancingApplicationStatus
  | 'ANNULLATA_RESPINTA';

function formatDateShort(ts: unknown): string {
  const ms = timestampToMillis(ts);
  if (!ms) return '—';
  return new Date(ms).toLocaleDateString('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function formatDateTimeCompact(ts: unknown): string {
  const ms = timestampToMillis(ts);
  if (!ms) return '';
  return new Date(ms).toLocaleString('it-IT', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getShortCompanyLabel(societa: string): string {
  if (societa.includes('Palmucci S.p.A.')) return 'Palmucci S.p.A.';
  if (societa.includes('Nuova 4M')) return 'Nuova 4M S.r.l.';
  if (societa.includes('Palmucci S.r.l.')) return 'Palmucci S.r.l.';
  return societa;
}

function matchesStatusFilter(
  status: FinancingApplicationStatus,
  filter: StatusFilterValue
): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'ANNULLATA_RESPINTA') {
    return status === 'ANNULLATA' || status === 'RESPINTA';
  }
  return status === filter;
}

export const GestioneFinanziamentiWorkspace: React.FC<GestioneFinanziamentiWorkspaceProps> = ({
  userProfile,
}) => {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('pratiche');
  const [applications, setApplications] = useState<FinancingApplicationDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [communications, setCommunications] = useState<FinancingCommunicationDoc[]>([]);
  const [loadingComms, setLoadingComms] = useState(true);

  const [mode, setMode] = useState<'list' | 'new' | 'edit'>('list');
  const [editingApp, setEditingApp] = useState<FinancingApplicationDoc | null>(null);
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [stepModalAppId, setStepModalAppId] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [bannerShowCommLink, setBannerShowCommLink] = useState<boolean>(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [reopeningId, setReopeningId] = useState<string | null>(null);

  // Filters (synchronized between clickable KPI cards and right-hand official filter controls)
  const [statusFilter, setStatusFilter] = useState<StatusFilterValue>('ALL');
  const [companyFilter, setCompanyFilter] = useState<'ALL' | TradeInCompany>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  const isOwnerAdmin = isBootstrappedAdminEmail(userProfile.email);
  const isDirAmmNuova4m = userProfile.role === 'direttore_amministrativo_nuova4m';
  const isReadOnlyDirector =
    userProfile.role === 'direttore_amministrativo' || isDirAmmNuova4m;
  const canCreate = canUserCreateFinancingApplication(userProfile);
  const isPalmucciEvaluator =
    !isReadOnlyDirector &&
    (isFinancingPalmucciEvaluatorEmail(userProfile.email) ||
      userProfile.role === 'back_office_palmucci');
  const isNuova4mEvaluator =
    !isReadOnlyDirector &&
    (isFinancingNuova4mEvaluatorEmail(userProfile.email) ||
      userProfile.role === 'back_office_nuova4m');
  const scopedCompanies = useMemo(() => {
    const allowed = new Set(getScopedTradeInCompanies(userProfile));
    return TRADE_IN_COMPANIES.filter((c) => allowed.has(c.value));
  }, [userProfile]);
  const showsPalmucci = scopedCompanies.some(
    (c) => c.value === 'PALMUCCI SPA' || c.value === 'PALMUCCI SRL'
  );
  const showsNuova4m = scopedCompanies.some((c) => c.value === 'NUOVA 4M SRL');

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    const unsubApps = subscribeFinancingApplications(
      userProfile,
      (items) => {
        setApplications(items);
        setLoading(false);
      },
      (err) => {
        setLoadError(err.message || 'Errore nel caricamento delle pratiche di finanziamento.');
        setLoading(false);
      }
    );

    setLoadingComms(true);
    const unsubComms = subscribeFinancingCommunications(
      userProfile,
      (items) => {
        setCommunications(items);
        setLoadingComms(false);
      },
      () => {
        setLoadingComms(false);
      }
    );

    return () => {
      unsubApps();
      unsubComms();
    };
  }, [userProfile]);

  const unreadCommsCount = useMemo(() => {
    if (isOwnerAdmin) return 0;
    return communications.filter((c) => {
      if (c.sellerUid === userProfile.uid && c.status === 'NON_LETTA') return true;
      if (
        c.notifyBackOffice &&
        c.senderUid !== userProfile.uid &&
        !c.readByBackOfficeAt &&
        canUserEvaluateFinancingApplication(userProfile, c.company)
      ) {
        return true;
      }
      return false;
    }).length;
  }, [communications, userProfile, isOwnerAdmin]);

  const selectedApplication = useMemo(
    () => applications.find((a) => a.id === selectedAppId) || null,
    [applications, selectedAppId]
  );

  const stepModalApplication = useMemo(
    () => applications.find((a) => a.id === stepModalAppId) || null,
    [applications, stepModalAppId]
  );

  // KPI counts respect the selected companyFilter
  const companyScopedApps = useMemo(() => {
    if (companyFilter === 'ALL') return applications;
    return applications.filter((a) => a.company === companyFilter);
  }, [applications, companyFilter]);

  const kpis = useMemo(() => {
    let inviateDaLavorare = 0;
    let inValutazione = 0;
    let richiestaIntegrazione = 0;
    let approvate = 0;
    let liquidate = 0;
    let annullateRespinte = 0;
    let ownDrafts = 0;
    companyScopedApps.forEach((a) => {
      const effectiveStatus = getEffectiveFinancingStatus(a);
      if (effectiveStatus === 'BOZZA') {
        if (a.sellerUid === userProfile.uid) ownDrafts += 1;
      } else if (effectiveStatus === 'IN_VALUTAZIONE') inviateDaLavorare += 1;
      else if (effectiveStatus === 'IN_LAVORAZIONE') inValutazione += 1;
      else if (effectiveStatus === 'INTEGRAZIONE_RICHIESTA') richiestaIntegrazione += 1;
      else if (effectiveStatus === 'APPROVATA') approvate += 1;
      else if (effectiveStatus === 'LIQUIDATA') liquidate += 1;
      else if (effectiveStatus === 'ANNULLATA' || effectiveStatus === 'RESPINTA') {
        annullateRespinte += 1;
      }
    });
    return {
      inviateDaLavorare,
      inValutazione,
      richiestaIntegrazione,
      approvate,
      liquidate,
      annullateRespinte,
      ownDrafts,
    };
  }, [companyScopedApps, userProfile.uid]);

  const filteredApplications = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return applications.filter((app) => {
      const effectiveStatus = getEffectiveFinancingStatus(app);
      if (!matchesStatusFilter(effectiveStatus, statusFilter)) return false;
      if (companyFilter !== 'ALL' && app.company !== companyFilter) return false;
      if (!q) return true;
      const clientEmail =
        app.clienteEmail ||
        app.payload?.richiedente?.email ||
        app.payload?.societa?.email ||
        app.payload?.firmatario?.email ||
        '';
      const haystack = [
        app.protocollo,
        app.numeroContrattoFinanziamento || '',
        app.clienteLabel,
        clientEmail,
        app.veicoloLabel,
        app.sellerName,
        app.societaFinanziaria,
        app.societa,
        app.lastStepLabel || '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [applications, statusFilter, companyFilter, searchTerm]);

  const toggleKpiFilter = (target: StatusFilterValue) => {
    setStatusFilter((prev) => (prev === target ? 'ALL' : target));
  };

  const hasActiveFilters =
    statusFilter !== 'ALL' || companyFilter !== 'ALL' || Boolean(searchTerm.trim());

  const handleDeletePractice = async (app: FinancingApplicationDoc) => {
    setDeletingId(app.id);
    try {
      await deleteFinancingApplication(app.id);
      if (selectedAppId === app.id) setSelectedAppId(null);
      if (stepModalAppId === app.id) setStepModalAppId(null);
      setBannerShowCommLink(false);
      setBannerMessage(`Pratica ${app.protocollo} eliminata correttamente.`);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Impossibile eliminare la pratica.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleReopenPractice = async (app: FinancingApplicationDoc) => {
    setReopeningId(app.id);
    setLoadError(null);
    try {
      await reopenFinancingApplication(app, userProfile);
      setBannerShowCommLink(false);
      setBannerMessage(
        `Istruttoria ${app.protocollo} riaperta in stato "Inviata a Ufficio Finanziamenti (Da Lavorare)": ora può essere modificata.`
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Impossibile riaprire la pratica.');
    } finally {
      setReopeningId(null);
    }
  };

  if ((mode === 'new' && canCreate) || (mode === 'edit' && editingApp && canCreate)) {
    return (
      <FinancingIstruttoriaForm
        key={editingApp?.id || 'new-financing-app'}
        userProfile={userProfile}
        existingApplication={mode === 'edit' ? editingApp : null}
        backLabel="Torna a Gestione Finanziamenti"
        onBack={() => {
          setMode('list');
          setEditingApp(null);
        }}
        onApplicationSubmitted={(submitted) => {
          const wasEdit = mode === 'edit' && Boolean(editingApp && editingApp.status !== 'BOZZA');
          setMode('list');
          setEditingApp(null);
          setBannerShowCommLink(false);
          setBannerMessage(
            wasEdit
              ? `Istruttoria ${submitted.protocollo} modificata e reinviata automaticamente per valutazione a ${getFinancingEvaluatorLabelsForCompany(
                  submitted.company
                )}.`
              : `Pratica ${submitted.protocollo} inviata con successo per valutazione a ${getFinancingEvaluatorLabelsForCompany(
                  submitted.company
                )}.`
          );
        }}
      />
    );
  }

  return (
    <div className="w-full max-w-none space-y-3.5">
      {/* Executive Header + Full-Width Section Tabs */}
      <section className="w-full bg-white border border-slate-200/90 rounded-2xl p-4 shadow-[0_1px_4px_rgba(11,31,66,0.05)] space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#B00014]">
              <ClipboardList className="w-4 h-4" />
              <span>Gestione Finanziamenti · Gruppo Palmucci</span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight">
              {activeTab === 'comunicazioni'
                ? 'Comunicazione Finanziamenti'
                : 'Gestione Finanziamenti'}
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              {activeTab === 'comunicazioni'
                ? 'Tutte le variazioni step inviate automaticamente al venditore che ha creato il finanziamento e, quando selezionato, ai referenti Back Office Palmucci S.p.A. o Nuova 4M S.r.l.'
                : 'Compila l’istruttoria, salva la pratica, carica le scansioni e monitora in tempo reale avanzamento step, numero contratto finanziamento, timeline e comunicazioni.'}
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-[11px] text-slate-500">
              {showsPalmucci && (
                <span>
                  <strong>Palmucci S.p.A. / S.r.l.:</strong> {FINANCING_PALMUCCI_EVALUATOR_EMAIL} ·
                  Referenti Back Office Palmucci
                </span>
              )}
              {showsNuova4m && (
                <span>
                  <strong>Nuova 4M S.r.l.:</strong> {FINANCING_NUOVA4M_EVALUATOR_EMAILS.join(' · ')}{' '}
                  · Referenti Back Office Nuova 4M
                </span>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {(isPalmucciEvaluator || isNuova4mEvaluator || isOwnerAdmin || isReadOnlyDirector) && (
              <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 border border-slate-200 text-xs font-bold text-[#0B1F42]">
                <ShieldCheck className="w-4 h-4 text-[#B00014]" />
                <span>
                  {isOwnerAdmin
                    ? 'Supervisione Admin'
                    : isReadOnlyDirector
                      ? 'Sola Visione · Dir. Amministrativo'
                      : isPalmucciEvaluator
                        ? 'Referente Valutazione Palmucci'
                        : 'Referente Valutazione Nuova 4M'}
                </span>
              </span>
            )}
            {canCreate && (
              <button
                type="button"
                onClick={() => {
                  setBannerMessage(null);
                  setBannerShowCommLink(false);
                  setEditingApp(null);
                  setMode('new');
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#B00014] hover:bg-[#930011] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Nuova Pratica Finanziamento</span>
              </button>
            )}
          </div>
        </div>

        {/* Dedicated Section Tabs: Pratiche Finanziamento | Comunicazione Finanziamenti */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('pratiche')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'pratiche'
                ? 'bg-[#0B1F42] text-white shadow-sm'
                : 'bg-slate-100 hover:bg-slate-200 text-[#0B1F42]'
            }`}
          >
            <ClipboardList className="w-4 h-4" />
            <span>Pratiche Finanziamento</span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums ${
                activeTab === 'pratiche'
                  ? 'bg-white/20 text-white'
                  : 'bg-white text-[#0B1F42] border border-slate-200'
              }`}
            >
              {applications.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('comunicazioni')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'comunicazioni'
                ? 'bg-[#B00014] text-white shadow-sm'
                : 'bg-slate-100 hover:bg-slate-200 text-[#0B1F42]'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            <span>Comunicazione Finanziamenti</span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono tabular-nums ${
                activeTab === 'comunicazioni'
                  ? 'bg-white/20 text-white'
                  : unreadCommsCount > 0
                    ? 'bg-[#B00014] text-white'
                    : 'bg-white text-[#0B1F42] border border-slate-200'
              }`}
            >
              {unreadCommsCount > 0 ? `${unreadCommsCount} nuove` : communications.length}
            </span>
          </button>
        </div>
      </section>

      {bannerMessage && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-xs font-semibold text-emerald-900 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{bannerMessage}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {bannerShowCommLink && activeTab !== 'comunicazioni' && (
              <button
                type="button"
                onClick={() => setActiveTab('comunicazioni')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0B1F42] hover:bg-[#B00014] text-white text-[11px] font-bold cursor-pointer"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Apri Comunicazione Finanziamenti</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setBannerMessage(null);
                setBannerShowCommLink(false);
              }}
              className="text-emerald-700 hover:text-emerald-950 font-bold cursor-pointer"
            >
              Chiudi
            </button>
          </div>
        </div>
      )}

      {loadError && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {activeTab === 'comunicazioni' ? (
        <FinancingCommunicationsSection
          communications={communications}
          applications={applications}
          loading={loadingComms}
          userProfile={userProfile}
          onOpenApplication={(appId) => setSelectedAppId(appId)}
        />
      ) : (
        <>
          {/* 6 Interactive Clickable KPI Filter Cards */}
          <section className="w-full grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
            {(
              [
                {
                  key: 'IN_VALUTAZIONE' as StatusFilterValue,
                  title: 'Inviate a Uff. Finanziamenti',
                  count: kpis.inviateDaLavorare,
                  subtitle: 'Da lavorare · attesa portale finanziaria',
                  baseCls: 'bg-white border-amber-200 hover:border-amber-400',
                  activeCls: 'bg-amber-50 border-amber-500 ring-2 ring-amber-400/30 shadow-sm',
                  titleCls: 'text-amber-800',
                  countCls: 'text-amber-700',
                  subCls: 'text-amber-700/80',
                },
                {
                  key: 'IN_LAVORAZIONE' as StatusFilterValue,
                  title: 'In Valutazione',
                  count: kpis.inValutazione,
                  subtitle: 'Inserite nel portale finanziaria',
                  baseCls: 'bg-white border-sky-200 hover:border-sky-400',
                  activeCls: 'bg-sky-50 border-sky-600 ring-2 ring-sky-400/30 shadow-sm',
                  titleCls: 'text-sky-800',
                  countCls: 'text-sky-800',
                  subCls: 'text-sky-700/80',
                },
                {
                  key: 'INTEGRAZIONE_RICHIESTA' as StatusFilterValue,
                  title: 'Richiesta di Integrazione',
                  count: kpis.richiestaIntegrazione,
                  subtitle: 'Integrazione doc. o variazione',
                  baseCls: 'bg-white border-orange-200 hover:border-orange-400',
                  activeCls: 'bg-orange-50 border-orange-500 ring-2 ring-orange-400/30 shadow-sm',
                  titleCls: 'text-orange-800',
                  countCls: 'text-orange-700',
                  subCls: 'text-orange-700/80',
                },
                {
                  key: 'APPROVATA' as StatusFilterValue,
                  title: 'Approvate / Deliberate',
                  count: kpis.approvate,
                  subtitle: 'Esito positivo / in firma',
                  baseCls: 'bg-white border-emerald-200 hover:border-emerald-400',
                  activeCls: 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-400/30 shadow-sm',
                  titleCls: 'text-emerald-800',
                  countCls: 'text-emerald-700',
                  subCls: 'text-emerald-700/80',
                },
                {
                  key: 'LIQUIDATA' as StatusFilterValue,
                  title: 'Liquidate',
                  count: kpis.liquidate,
                  subtitle: 'Perfezionate e liquidate',
                  baseCls: 'bg-white border-teal-200 hover:border-teal-400',
                  activeCls: 'bg-teal-50 border-teal-600 ring-2 ring-teal-400/30 shadow-sm',
                  titleCls: 'text-teal-800',
                  countCls: 'text-teal-700',
                  subCls: 'text-teal-700/80',
                },
                {
                  key: 'ANNULLATA_RESPINTA' as StatusFilterValue,
                  title: 'Annullate / Respinte',
                  count: kpis.annullateRespinte,
                  subtitle: 'Non andate a buon fine',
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
                  className={`text-left rounded-2xl border p-3.5 transition-all cursor-pointer ${
                    isActive ? card.activeCls : card.baseCls
                  }`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <span className={`text-[11px] font-bold uppercase tracking-wider leading-snug ${card.titleCls}`}>
                      {card.title}
                    </span>
                    {isActive && (
                      <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#0B1F42] text-white shrink-0">
                        Attivo
                      </span>
                    )}
                  </div>
                  <div className={`font-display text-2xl font-extrabold mt-1 tabular-nums ${card.countCls}`}>
                    {card.count}
                  </div>
                  <div className={`text-[11px] mt-0.5 leading-snug ${card.subCls}`}>
                    {isActive ? 'Clicca di nuovo per mostrare tutte' : card.subtitle}
                  </div>
                </button>
              );
            })}
          </section>

          {/* Personal Seller Drafts Bar (ONLY shown to the seller who owns unsent drafts; never visible to Ufficio Finanziamenti) */}
          {kpis.ownDrafts > 0 && (
            <section className="w-full rounded-2xl border border-slate-300 bg-slate-50 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-slate-700">
                <FileText className="w-4 h-4 text-[#0B1F42] shrink-0" />
                <span>
                  Hai <strong className="text-[#0B1F42]">{kpis.ownDrafts}</strong>{' '}
                  {kpis.ownDrafts === 1
                    ? 'pratica personale salvata in bozza'
                    : 'pratiche personali salvate in bozza'}{' '}
                  (visibile solo a te fino all’invio all’Ufficio Finanziamenti).
                </span>
              </div>
              <button
                type="button"
                onClick={() => toggleKpiFilter('BOZZA')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                  statusFilter === 'BOZZA'
                    ? 'bg-[#0B1F42] text-white'
                    : 'bg-white border border-slate-300 text-[#0B1F42] hover:bg-slate-100'
                }`}
              >
                <span>
                  {statusFilter === 'BOZZA'
                    ? 'Mostra tutte le pratiche'
                    : `Mostra le mie Bozze (${kpis.ownDrafts})`}
                </span>
              </button>
            </section>
          )}

          {/* Search & Official Right-Side Filters Bar */}
          <section className="w-full bg-white border border-slate-200/90 rounded-2xl p-3 flex flex-col md:flex-row md:items-center gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cerca per protocollo, n° contratto, cliente, e-mail, veicolo, venditore o finanziaria..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/20 focus:border-[#0B1F42]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('ALL');
                    setCompanyFilter('ALL');
                    setSearchTerm('');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-[11px] font-bold rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[#0B1F42] cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Mostra tutte ({applications.length})</span>
                </button>
              )}

              <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Filter className="w-3.5 h-3.5" />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilterValue)}
                className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-xl bg-white text-[#0B1F42]"
              >
                <option value="ALL">Tutti gli stati ({companyScopedApps.length})</option>
                <option value="IN_VALUTAZIONE">Inviate a Uff. Finanziamenti (Da Lavorare)</option>
                <option value="IN_LAVORAZIONE">In Valutazione (Portale Finanziaria)</option>
                <option value="INTEGRAZIONE_RICHIESTA">Richiesta di Integrazione</option>
                <option value="APPROVATA">Approvate / Deliberate</option>
                <option value="LIQUIDATA">Liquidate</option>
                <option value="ANNULLATA_RESPINTA">Annullate / Respinte</option>
                <option value="ANNULLATA">— Solo Annullate</option>
                <option value="RESPINTA">— Solo Respinte</option>
                {kpis.ownDrafts > 0 && (
                  <option value="BOZZA">Le mie Bozze personali ({kpis.ownDrafts})</option>
                )}
              </select>

              {scopedCompanies.length === 1 ? (
                <div className="px-3 py-2 text-xs font-bold border border-blue-200 rounded-xl bg-blue-50 text-[#0B1F42]">
                  {scopedCompanies[0].label} (esclusivo)
                </div>
              ) : (
                <select
                  value={companyFilter}
                  onChange={(e) => setCompanyFilter(e.target.value as 'ALL' | TradeInCompany)}
                  className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-xl bg-white text-[#0B1F42]"
                >
                  <option value="ALL">Tutte le società ({scopedCompanies.length})</option>
                  {scopedCompanies.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.shortLabel}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </section>

          {/* Full-Screen Fixed-Width Practices Table (Zero Horizontal Scrollbar on Desktop) */}
          <section className="w-full bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-[0_1px_4px_rgba(11,31,66,0.05)]">
            {loading ? (
              <div className="py-14 flex items-center justify-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-5 h-5 animate-spin text-[#B00014]" />
                <span>Caricamento pratiche di finanziamento...</span>
              </div>
            ) : filteredApplications.length === 0 ? (
              <div className="py-14 px-6 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <FileText className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
                    Nessuna pratica trovata
                  </h2>
                  <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                    {hasActiveFilters
                      ? 'Non sono presenti pratiche corrispondenti al filtro selezionato.'
                      : canCreate
                        ? 'Avvia una nuova pratica di finanziamento, salvala e carica i documenti del cliente per inviarla in valutazione.'
                        : 'Non sono presenti pratiche di finanziamento al momento.'}
                  </p>
                </div>
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('ALL');
                      setCompanyFilter('ALL');
                      setSearchTerm('');
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#B00014] text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Ripristina Filtri</span>
                  </button>
                ) : canCreate ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingApp(null);
                      setMode('new');
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B1F42] hover:bg-[#B00014] text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Crea Prima Pratica</span>
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="w-full overflow-x-auto lg:overflow-x-hidden">
                <table className="w-full lg:table-fixed text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-2.5 lg:w-[13%]">Protocollo / N° Contr.</th>
                      <th className="py-2.5 px-2.5 lg:w-[12%]">Azienda / Venditore</th>
                      <th className="py-2.5 px-2.5 lg:w-[22%]">Cliente &amp; Veicolo</th>
                      <th className="py-2.5 px-2.5 lg:w-[14%]">Finanziamento</th>
                      <th className="py-2.5 px-1.5 text-center lg:w-[5%]">Doc</th>
                      <th className="py-2.5 px-2.5 lg:w-[16%]">Stato &amp; Ultimo Step</th>
                      <th className="py-2.5 px-2.5 text-right lg:w-[18%]">Azioni</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredApplications.map((app) => {
                      const effectiveStatus = getEffectiveFinancingStatus(app);
                      const statusMeta = FINANCING_STATUS_META[effectiveStatus];
                      const editable = canUserEditFinancingApplication(userProfile, app);
                      const canReopen = canUserReopenFinancingApplication(userProfile, app);
                      const evaluable =
                        app.status !== 'BOZZA' &&
                        canUserEvaluateFinancingApplication(userProfile, app.company);
                      const canDelete =
                        isOwnerAdmin ||
                        (app.sellerUid === userProfile.uid && app.status === 'BOZZA');
                      const clientEmail = (
                        app.clienteEmail ||
                        (app.payload?.tipologiaCliente === 'Società'
                          ? app.payload?.societa?.email || app.payload?.firmatario?.email || ''
                          : app.payload?.richiedente?.email || '')
                      ).trim();
                      const docsBreakdownTitle = `Anagrafici: ${app.docCounts?.DOCUMENTI_ANAGRAFICI ?? 0} · Reddito: ${
                        app.docCounts?.DOCUMENTI_DI_REDDITO ?? 0
                      } · SECCI: ${app.docCounts?.SECCI ?? 0} · Privacy: ${
                        app.docCounts?.PRIVACY ?? 0
                      } · Altri: ${app.docCounts?.ALTRI_DOCUMENTI ?? 0}`;

                      return (
                        <tr
                          key={app.id}
                          className="hover:bg-slate-50/85 transition-colors align-middle"
                        >
                          {/* Protocollo + Date + Back Office Contract # */}
                          <td className="py-2.5 px-2.5 min-w-0">
                            <div className="font-mono font-bold text-[#0B1F42] text-[11px] leading-tight truncate">
                              {app.protocollo}
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              {formatDateShort(app.submittedAt || app.createdAt)}
                            </div>
                            {app.numeroContrattoFinanziamento && (
                              <div
                                className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 font-mono text-[10px] font-bold text-emerald-800 max-w-full truncate"
                                title={`N° Contratto Finanziamento: ${app.numeroContrattoFinanziamento}`}
                              >
                                <FileSignature className="w-2.5 h-2.5 shrink-0" />
                                <span className="truncate">{app.numeroContrattoFinanziamento}</span>
                              </div>
                            )}
                          </td>

                          {/* Azienda / Venditore */}
                          <td className="py-2.5 px-2.5 min-w-0">
                            <div className="font-bold text-[#0B1F42] text-[11px] leading-tight truncate">
                              {getShortCompanyLabel(app.societa)}
                            </div>
                            <div
                              className="text-[11px] text-slate-500 truncate mt-0.5"
                              title={app.sellerName}
                            >
                              {app.sellerName}
                            </div>
                          </td>

                          {/* Cliente + Email + Veicolo */}
                          <td className="py-2.5 px-2.5 min-w-0">
                            <div
                              className="font-bold text-[#0B1F42] leading-tight truncate"
                              title={app.clienteLabel}
                            >
                              {app.clienteLabel}
                            </div>
                            {clientEmail && (
                              <div
                                className="text-[10px] text-slate-500 truncate"
                                title={clientEmail}
                              >
                                {clientEmail}
                              </div>
                            )}
                            <div
                              className="text-[11px] text-slate-600 leading-tight mt-0.5 truncate"
                              title={app.veicoloLabel}
                            >
                              {app.veicoloLabel}
                            </div>
                          </td>

                          {/* Finanziamento */}
                          <td className="py-2.5 px-2.5 min-w-0">
                            <div
                              className="font-semibold text-[#0B1F42] text-[11px] leading-tight truncate"
                              title={app.societaFinanziaria || '—'}
                            >
                              {app.societaFinanziaria || '—'}
                            </div>
                            <div className="text-[11px] font-mono text-slate-600 tabular-nums mt-0.5 truncate">
                              {formatEuro(app.importoDaFinanziare || 0)}
                              {app.numeroRate ? ` · ${app.numeroRate}r` : ''}
                            </div>
                          </td>

                          {/* Compact Documents Count */}
                          <td className="py-2.5 px-1.5 text-center">
                            <span
                              title={docsBreakdownTitle}
                              className="inline-flex items-center justify-center px-2 py-1 rounded-lg bg-slate-100 border border-slate-200 font-mono text-[11px] font-bold text-[#0B1F42] tabular-nums"
                            >
                              {app.totalDocsCount}
                            </span>
                          </td>

                          {/* Status + Last Step */}
                          <td className="py-2.5 px-2.5 min-w-0">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border max-w-full truncate ${statusMeta.badgeCls}`}
                            >
                              {statusMeta.label}
                            </span>
                            {app.lastStepLabel && (
                              <div
                                className="text-[10px] text-slate-600 mt-1 truncate font-medium"
                                title={`${app.lastStepLabel}${
                                  app.lastStepComment ? ` — ${app.lastStepComment}` : ''
                                }`}
                              >
                                {app.lastStepLabel}
                                {app.lastStepAt ? ` · ${formatDateTimeCompact(app.lastStepAt)}` : ''}
                              </div>
                            )}
                            {(app.lastStepComment || app.evaluatorNotes) && (
                              <div
                                className="text-[10px] text-slate-500 truncate"
                                title={app.lastStepComment || app.evaluatorNotes}
                              >
                                {app.lastStepComment || app.evaluatorNotes}
                              </div>
                            )}
                          </td>

                          {/* Compact Full-Fit Actions */}
                          <td className="py-2.5 px-2.5 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1">
                              {evaluable && (
                                <button
                                  type="button"
                                  onClick={() => setStepModalAppId(app.id)}
                                  title="Aggiorna step pratica, inserisci n° contratto, commento e invia comunicazione automatica"
                                  className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
                                    app.status === 'IN_VALUTAZIONE'
                                      ? 'bg-[#B00014] hover:bg-[#930011] text-white'
                                      : 'bg-[#0B1F42] hover:bg-[#B00014] text-white'
                                  }`}
                                >
                                  <ListChecks className="w-3 h-3 shrink-0" />
                                  <span>Step</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => setSelectedAppId(app.id)}
                                title="Apri scheda completa, allegati e timeline pratica"
                                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-[#0B1F42] text-[#0B1F42] hover:text-white text-[10px] font-bold transition-colors cursor-pointer"
                              >
                                <History className="w-3 h-3 shrink-0" />
                                <span>Timeline</span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  downloadFinancingIstruttoriaPdf(app.payload, {
                                    protocollo: app.protocollo,
                                    numeroContrattoFinanziamento: app.numeroContrattoFinanziamento,
                                  })
                                }
                                title="Stampa / Scarica scheda Istruttoria in PDF"
                                className="p-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] hover:bg-slate-50 text-[#0B1F42] transition-colors cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>

                              {editable && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingApp(app);
                                    setMode('edit');
                                  }}
                                  title={
                                    app.status === 'BOZZA'
                                      ? 'Completa bozza, carica documenti e invia per valutazione'
                                      : 'Modifica istruttoria: al salvataggio parte automaticamente il reinvio in valutazione'
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold transition-colors cursor-pointer"
                                >
                                  <Edit3 className="w-3 h-3 shrink-0" />
                                  <span>{app.status === 'BOZZA' ? 'Invia' : 'Modifica'}</span>
                                </button>
                              )}

                              {canReopen && (
                                <button
                                  type="button"
                                  disabled={reopeningId === app.id}
                                  onClick={() => handleReopenPractice(app)}
                                  title="Riapri istruttoria in stato 'Inviata a Ufficio Finanziamenti (Da Lavorare)' per consentire nuove modifiche"
                                  className="p-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white transition-colors cursor-pointer"
                                >
                                  {reopeningId === app.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Unlock className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              )}

                              {canDelete && (
                                <button
                                  type="button"
                                  disabled={deletingId === app.id}
                                  onClick={() => handleDeletePractice(app)}
                                  title="Elimina pratica"
                                  className="p-1.5 rounded-lg bg-red-50 hover:bg-[#B00014] text-[#B00014] hover:text-white disabled:opacity-50 transition-colors cursor-pointer"
                                >
                                  {deletingId === app.id ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <Trash2 className="w-3.5 h-3.5" />
                                  )}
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
        </>
      )}

      {selectedApplication && (
        <FinancingApplicationDetailModal
          application={selectedApplication}
          userProfile={userProfile}
          onClose={() => setSelectedAppId(null)}
          onEditApplication={(app) => {
            setSelectedAppId(null);
            setEditingApp(app);
            setMode('edit');
          }}
        />
      )}

      {stepModalApplication && (
        <FinancingStepUpdateModal
          application={stepModalApplication}
          userProfile={userProfile}
          onClose={() => setStepModalAppId(null)}
          onStepSaved={(res) => {
            setBannerMessage(
              `Pratica ${res.updatedApplication.protocollo}: registrato step "${res.timelineEvent.stepLabel}". ${res.summaryMessage}`
            );
            setBannerShowCommLink(true);
          }}
        />
      )}
    </div>
  );
};
