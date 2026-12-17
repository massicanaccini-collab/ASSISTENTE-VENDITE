import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileSignature,
  Filter,
  Loader2,
  MessageSquare,
  MessageSquareReply,
  Plus,
  RotateCcw,
  Search,
  Send,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  TRADE_IN_COMPANIES,
  getScopedTradeInCompanies,
} from '../../constants/packages';
import {
  FINANCING_STATUS_META,
  canUserEvaluateFinancingApplication,
  createManualFinancingCommunication,
  deleteFinancingCommunicationAdmin,
  getBackOfficeTargetForCompany,
  markFinancingCommunicationReadByBackOffice,
  markFinancingCommunicationReadBySeller,
  replyToFinancingCommunicationAsSeller,
} from '../../services/financingApplicationService';
import { isBootstrappedAdminEmail } from '../../services/firestoreService';
import { timestampToMillis } from '../../services/vgfService';
import type {
  FinancingApplicationDoc,
  FinancingCommunicationDoc,
  TradeInCompany,
  UserProfileDoc,
} from '../../types';

interface FinancingCommunicationsSectionProps {
  communications: FinancingCommunicationDoc[];
  applications: FinancingApplicationDoc[];
  loading: boolean;
  userProfile: UserProfileDoc;
  onOpenApplication: (applicationId: string) => void;
}

type CommQuickFilter = 'ALL' | 'UNREAD' | 'BACK_OFFICE' | 'REPLIED';

const QUICK_SELLER_REPLIES = [
  'Preso visione, grazie',
  'Documenti integrativi caricati nella pratica',
  'Contatto subito il cliente e aggiorno',
];

function formatDateTimeIt(ts: unknown): string {
  const ms = timestampToMillis(ts);
  if (!ms) return '—';
  return new Date(ms).toLocaleString('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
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

export const FinancingCommunicationsSection: React.FC<FinancingCommunicationsSectionProps> = ({
  communications,
  applications,
  loading,
  userProfile,
  onOpenApplication,
}) => {
  const [quickFilter, setQuickFilter] = useState<CommQuickFilter>('ALL');
  const [companyFilter, setCompanyFilter] = useState<'ALL' | TradeInCompany>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  const [openReplyId, setOpenReplyId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [busyCommId, setBusyCommId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Manual composer state (for evaluators / Back Office / Admin)
  const [showComposer, setShowComposer] = useState(false);
  const [composerAppId, setComposerAppId] = useState('');
  const [composerMessage, setComposerMessage] = useState('');
  const [composerNotifyBo, setComposerNotifyBo] = useState(false);
  const [sendingManual, setSendingManual] = useState(false);

  const isOwnerAdmin = isBootstrappedAdminEmail(userProfile.email);

  const scopedCompanies = useMemo(() => {
    const allowed = new Set(getScopedTradeInCompanies(userProfile));
    return TRADE_IN_COMPANIES.filter((c) => allowed.has(c.value));
  }, [userProfile]);

  const evaluableApps = useMemo(
    () =>
      applications.filter(
        (app) =>
          app.status !== 'BOZZA' &&
          canUserEvaluateFinancingApplication(userProfile, app.company)
      ),
    [applications, userProfile]
  );

  const canSendManual = evaluableApps.length > 0;
  const selectedComposerApp = useMemo(
    () => evaluableApps.find((a) => a.id === composerAppId) || null,
    [evaluableApps, composerAppId]
  );

  const isUnreadForCurrentUser = (comm: FinancingCommunicationDoc): boolean => {
    if (comm.sellerUid === userProfile.uid && comm.status === 'NON_LETTA') return true;
    if (
      comm.notifyBackOffice &&
      comm.senderUid !== userProfile.uid &&
      !comm.readByBackOfficeAt &&
      canUserEvaluateFinancingApplication(userProfile, comm.company)
    ) {
      return true;
    }
    return false;
  };

  const companyScopedComms = useMemo(() => {
    if (companyFilter === 'ALL') return communications;
    return communications.filter((c) => c.company === companyFilter);
  }, [communications, companyFilter]);

  const kpis = useMemo(() => {
    let unread = 0;
    let backOffice = 0;
    let replied = 0;
    companyScopedComms.forEach((c) => {
      if (isUnreadForCurrentUser(c)) unread += 1;
      if (c.notifyBackOffice) backOffice += 1;
      if (c.status === 'RISPOSTO') replied += 1;
    });
    return {
      total: companyScopedComms.length,
      unread,
      backOffice,
      replied,
    };
  }, [companyScopedComms, userProfile]);

  const filteredComms = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return companyScopedComms.filter((c) => {
      if (quickFilter === 'UNREAD' && !isUnreadForCurrentUser(c)) return false;
      if (quickFilter === 'BACK_OFFICE' && !c.notifyBackOffice) return false;
      if (quickFilter === 'REPLIED' && c.status !== 'RISPOSTO') return false;
      if (!q) return true;
      const haystack = [
        c.protocollo,
        c.numeroContrattoFinanziamento,
        c.clienteLabel,
        c.veicoloLabel,
        c.societaFinanziaria,
        c.societa,
        c.sellerName,
        c.senderName,
        c.stepLabel,
        c.comment,
        c.sellerReply,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [companyScopedComms, quickFilter, searchTerm, userProfile]);

  const hasActiveFilters =
    quickFilter !== 'ALL' || companyFilter !== 'ALL' || Boolean(searchTerm.trim());

  const handleToggleKpi = (target: CommQuickFilter) => {
    setQuickFilter((prev) => (prev === target ? 'ALL' : target));
  };

  const handleSellerMarkRead = async (comm: FinancingCommunicationDoc) => {
    setBusyCommId(comm.id);
    setActionError(null);
    try {
      await markFinancingCommunicationReadBySeller(comm, userProfile);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Errore aggiornamento stato lettura.');
    } finally {
      setBusyCommId(null);
    }
  };

  const handleBackOfficeMarkRead = async (comm: FinancingCommunicationDoc) => {
    setBusyCommId(comm.id);
    setActionError(null);
    try {
      await markFinancingCommunicationReadByBackOffice(comm, userProfile);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Errore conferma presa visione.');
    } finally {
      setBusyCommId(null);
    }
  };

  const handleSellerReply = async (comm: FinancingCommunicationDoc) => {
    const text = (replyDrafts[comm.id] || '').trim();
    if (!text) return;
    setBusyCommId(comm.id);
    setActionError(null);
    setActionSuccess(null);
    try {
      await replyToFinancingCommunicationAsSeller(comm, text, userProfile);
      setReplyDrafts((prev) => ({ ...prev, [comm.id]: '' }));
      setOpenReplyId(null);
      setActionSuccess(`Risposta inviata per la pratica ${comm.protocollo}.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Errore invio risposta.');
    } finally {
      setBusyCommId(null);
    }
  };

  const handleDeleteAdmin = async (comm: FinancingCommunicationDoc) => {
    if (!isOwnerAdmin) return;
    setBusyCommId(comm.id);
    setActionError(null);
    try {
      await deleteFinancingCommunicationAdmin(comm.id);
      setActionSuccess(`Comunicazione su ${comm.protocollo} eliminata.`);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Errore eliminazione comunicazione.');
    } finally {
      setBusyCommId(null);
    }
  };

  const handleSendManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedComposerApp) {
      setActionError('Seleziona una pratica di finanziamento.');
      return;
    }
    if (!composerMessage.trim()) {
      setActionError('Inserisci il testo della comunicazione.');
      return;
    }
    setSendingManual(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      await createManualFinancingCommunication(
        selectedComposerApp,
        composerMessage,
        composerNotifyBo,
        userProfile
      );
      const boTarget = getBackOfficeTargetForCompany(selectedComposerApp.company);
      setActionSuccess(
        composerNotifyBo
          ? `Comunicazione inviata a ${selectedComposerApp.sellerName} e ai ${boTarget.label} (${selectedComposerApp.protocollo}).`
          : `Comunicazione inviata al venditore ${selectedComposerApp.sellerName} (${selectedComposerApp.protocollo}).`
      );
      setComposerMessage('');
      setComposerNotifyBo(false);
      setShowComposer(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Errore durante l’invio.');
    } finally {
      setSendingManual(false);
    }
  };

  return (
    <div className="w-full max-w-none space-y-3.5">
      {/* KPI Clickable Filter Cards */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {(
          [
            {
              key: 'ALL' as CommQuickFilter,
              title: 'Tutte le Comunicazioni',
              count: kpis.total,
              subtitle: 'Variazioni step e aggiornamenti',
              baseCls: 'bg-white border-slate-200/90 hover:border-[#0B1F42]/50',
              activeCls: 'bg-slate-100/90 border-[#0B1F42] ring-2 ring-[#0B1F42]/20 shadow-sm',
              titleCls: 'text-slate-600',
              countCls: 'text-[#0B1F42]',
            },
            {
              key: 'UNREAD' as CommQuickFilter,
              title: 'Da Leggere',
              count: kpis.unread,
              subtitle: 'Nuove comunicazioni per te',
              baseCls: 'bg-white border-red-200 hover:border-[#B00014]/60',
              activeCls: 'bg-red-50 border-[#B00014] ring-2 ring-[#B00014]/25 shadow-sm',
              titleCls: 'text-[#B00014]',
              countCls: 'text-[#B00014]',
            },
            {
              key: 'BACK_OFFICE' as CommQuickFilter,
              title: 'Indirizzate al Back Office',
              count: kpis.backOffice,
              subtitle: 'Inviate anche a BO Palmucci / 4M',
              baseCls: 'bg-white border-sky-200 hover:border-sky-400',
              activeCls: 'bg-sky-50 border-sky-600 ring-2 ring-sky-400/30 shadow-sm',
              titleCls: 'text-sky-800',
              countCls: 'text-sky-800',
            },
            {
              key: 'REPLIED' as CommQuickFilter,
              title: 'Con Risposta Venditore',
              count: kpis.replied,
              subtitle: 'Riscontri ricevuti dai venditori',
              baseCls: 'bg-white border-emerald-200 hover:border-emerald-400',
              activeCls: 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-400/30 shadow-sm',
              titleCls: 'text-emerald-800',
              countCls: 'text-emerald-700',
            },
          ] as const
        ).map((card) => {
          const isActive = quickFilter === card.key;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => handleToggleKpi(card.key)}
              aria-pressed={isActive}
              className={`text-left rounded-2xl border p-3.5 transition-all cursor-pointer ${
                isActive ? card.activeCls : card.baseCls
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className={`text-[11px] font-bold uppercase tracking-wider ${card.titleCls}`}>
                  {card.title}
                </span>
                {isActive && card.key !== 'ALL' && (
                  <span className="text-[9px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#0B1F42] text-white shrink-0">
                    Attivo
                  </span>
                )}
              </div>
              <div className={`font-display text-2xl font-extrabold mt-1 tabular-nums ${card.countCls}`}>
                {card.count}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">{card.subtitle}</div>
            </button>
          );
        })}
      </section>

      {/* Search, Filters & New Manual Communication Trigger */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-3.5 flex flex-col md:flex-row md:items-center gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cerca per protocollo, n° contratto, cliente, venditore, step o testo comunicazione..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/20 focus:border-[#0B1F42]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setQuickFilter('ALL');
                setCompanyFilter('ALL');
                setSearchTerm('');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-[11px] font-bold rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[#0B1F42] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Ripristina</span>
            </button>
          )}

          <Filter className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
          <select
            value={quickFilter}
            onChange={(e) => setQuickFilter(e.target.value as CommQuickFilter)}
            className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-xl bg-white text-[#0B1F42]"
          >
            <option value="ALL">Tutte ({kpis.total})</option>
            <option value="UNREAD">Da Leggere ({kpis.unread})</option>
            <option value="BACK_OFFICE">Indirizzate a Back Office ({kpis.backOffice})</option>
            <option value="REPLIED">Con Risposta Venditore ({kpis.replied})</option>
          </select>

          {scopedCompanies.length > 1 && (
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

          {canSendManual && (
            <button
              type="button"
              onClick={() => {
                setActionError(null);
                setActionSuccess(null);
                if (!composerAppId && evaluableApps[0]) {
                  setComposerAppId(evaluableApps[0].id);
                }
                setShowComposer((v) => !v);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#B00014] text-white text-xs font-bold transition-colors cursor-pointer"
            >
              {showComposer ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{showComposer ? 'Chiudi Compositore' : 'Nuova Comunicazione'}</span>
            </button>
          )}
        </div>
      </section>

      {actionError && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {actionSuccess && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-xs font-semibold text-emerald-950 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{actionSuccess}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionSuccess(null)}
            className="text-emerald-700 hover:text-emerald-950 font-bold cursor-pointer"
          >
            Chiudi
          </button>
        </div>
      )}

      {/* Optional Manual Communication Composer */}
      {showComposer && canSendManual && (
        <form
          onSubmit={handleSendManual}
          className="bg-white border-2 border-[#0B1F42] rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <h3 className="font-display text-sm font-extrabold text-[#0B1F42] flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#B00014]" />
              <span>Nuova Comunicazione Operativa su Pratica Finanziamento</span>
            </h3>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
            <div className="lg:col-span-6">
              <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                Pratica Finanziamento <span className="text-[#B00014]">*</span>
              </label>
              <select
                value={composerAppId}
                onChange={(e) => setComposerAppId(e.target.value)}
                className="w-full px-3 py-2 text-xs font-semibold border border-slate-300 rounded-xl bg-white text-[#0B1F42]"
              >
                {evaluableApps.map((app) => (
                  <option key={app.id} value={app.id}>
                    {app.protocollo} · {app.clienteLabel} ({getShortCompanyLabel(app.societa)} — Vend:{' '}
                    {app.sellerName})
                  </option>
                ))}
              </select>
            </div>

            {selectedComposerApp && (
              <div className="lg:col-span-6 flex flex-col justify-end gap-2">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950">
                  <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>
                    Venditore destinatario automatico:{' '}
                    <strong>{selectedComposerApp.sellerName}</strong>
                  </span>
                </div>
                <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs font-bold text-[#0B1F42] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={composerNotifyBo}
                    onChange={(e) => setComposerNotifyBo(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-[#B00014]"
                  />
                  <Building2 className="w-3.5 h-3.5 text-[#B00014]" />
                  <span>
                    Invia anche ai {getBackOfficeTargetForCompany(selectedComposerApp.company).label}
                  </span>
                </label>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-[#0B1F42] mb-1">
              Testo Comunicazione <span className="text-[#B00014]">*</span>
            </label>
            <textarea
              value={composerMessage}
              onChange={(e) => setComposerMessage(e.target.value)}
              rows={3}
              maxLength={1500}
              placeholder="Scrivi l'aggiornamento operativo per il venditore (e per il Back Office se selezionato)..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/20 focus:border-[#0B1F42]"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowComposer(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={sendingManual || !selectedComposerApp}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B00014] hover:bg-[#930011] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              {sendingManual ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>Invia Comunicazione</span>
            </button>
          </div>
        </form>
      )}

      {/* Communications Feed */}
      <section className="space-y-3">
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-2xl py-14 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-5 h-5 animate-spin text-[#B00014]" />
            <span>Caricamento comunicazioni finanziamenti...</span>
          </div>
        ) : filteredComms.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl py-14 px-6 text-center space-y-2">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <MessageSquare className="w-6 h-6" />
            </div>
            <h2 className="font-display text-base font-extrabold text-[#0B1F42]">
              Nessuna comunicazione finanziamenti trovata
            </h2>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {hasActiveFilters
                ? 'Prova a modificare o ripristinare i filtri selezionati.'
                : 'Ogni variazione step salvata su una pratica di finanziamento apparirà automaticamente qui per il venditore titolare e, se selezionato, per il Back Office della società.'}
            </p>
          </div>
        ) : (
          filteredComms.map((comm) => {
            const statusMeta = FINANCING_STATUS_META[comm.newStatus];
            const prevStatusMeta = comm.previousStatus
              ? FINANCING_STATUS_META[comm.previousStatus]
              : null;
            const isSellerRecipient = comm.sellerUid === userProfile.uid;
            const isBoRecipient =
              comm.notifyBackOffice &&
              comm.senderUid !== userProfile.uid &&
              canUserEvaluateFinancingApplication(userProfile, comm.company);
            const unread = isUnreadForCurrentUser(comm);
            const isBusy = busyCommId === comm.id;
            const boLabel =
              comm.backOfficeTargetCompany === 'NUOVA_4M'
                ? 'Back Office Nuova 4M S.r.l.'
                : 'Back Office Palmucci S.p.A. / S.r.l.';

            return (
              <article
                key={comm.id}
                className={`bg-white rounded-2xl border p-4 sm:p-5 space-y-3 transition-shadow ${
                  unread
                    ? 'border-[#B00014]/50 ring-1 ring-[#B00014]/15 shadow-sm'
                    : 'border-slate-200/90 shadow-[0_1px_3px_rgba(11,31,66,0.04)]'
                }`}
              >
                {/* Top Header Row */}
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-2.5">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      {unread && (
                        <span className="px-2 py-0.5 rounded bg-[#B00014] text-white text-[10px] font-extrabold uppercase tracking-wider">
                          Nuova
                        </span>
                      )}
                      <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#0B1F42] text-white">
                        {comm.protocollo}
                      </span>
                      {comm.numeroContrattoFinanziamento && (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                          <FileSignature className="w-3 h-3" />
                          <span>Contr.: {comm.numeroContrattoFinanziamento}</span>
                        </span>
                      )}
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-slate-100 text-[#0B1F42] border border-slate-200">
                        {getShortCompanyLabel(comm.societa)}
                      </span>
                      {statusMeta && (
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded border ${statusMeta.badgeCls}`}
                        >
                          {prevStatusMeta && comm.previousStatus !== comm.newStatus
                            ? `${prevStatusMeta.label} → ${statusMeta.label}`
                            : statusMeta.label}
                        </span>
                      )}
                    </div>

                    <h3 className="font-display text-sm sm:text-base font-extrabold text-[#0B1F42]">
                      {comm.stepLabel} · {comm.clienteLabel}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {comm.veicoloLabel}
                      {comm.societaFinanziaria ? ` · ${comm.societaFinanziaria}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500">
                      <Clock className="w-3.5 h-3.5" />
                      {formatDateTimeIt(comm.createdAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenApplication(comm.applicationId)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-[#0B1F42] text-[#0B1F42] hover:text-white text-[11px] font-bold transition-colors cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Apri Pratica</span>
                    </button>
                    {isOwnerAdmin && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleDeleteAdmin(comm)}
                        title="Elimina comunicazione"
                        className="p-1.5 rounded-lg bg-red-50 hover:bg-[#B00014] text-[#B00014] hover:text-white transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Comment / Body */}
                {comm.comment && (
                  <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                    {comm.comment}
                  </div>
                )}

                {/* Recipients & Sender Metadata */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-slate-500">
                      Da: <strong className="text-slate-700">{comm.senderName}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 font-semibold">
                      <UserCheck className="w-3 h-3 text-emerald-700" />
                      <span>Venditore: {comm.sellerName}</span>
                    </span>
                    {comm.notifyBackOffice && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-900 font-semibold">
                        <Building2 className="w-3 h-3 text-sky-700" />
                        <span>{boLabel}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500">
                    {comm.readBySellerAt ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Letta dal venditore ({formatDateTimeIt(comm.readBySellerAt)})</span>
                      </span>
                    ) : (
                      <span className="text-amber-700 font-semibold">In attesa lettura venditore</span>
                    )}
                    {comm.notifyBackOffice && comm.readByBackOfficeAt ? (
                      <span className="inline-flex items-center gap-1 text-sky-700 font-semibold">
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>
                          Presa visione BO: {comm.readByBackOfficeName || 'Back Office'}
                        </span>
                      </span>
                    ) : null}
                  </div>
                </div>

                {/* Seller Reply Display */}
                {comm.sellerReply && (
                  <div className="p-3 rounded-xl bg-sky-50/80 border border-sky-200 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-sky-900">
                      <span className="inline-flex items-center gap-1.5">
                        <MessageSquareReply className="w-3.5 h-3.5" />
                        <span>Risposta di {comm.sellerName}</span>
                      </span>
                      <span className="font-mono text-[10px] text-sky-700">
                        {formatDateTimeIt(comm.sellerRepliedAt)}
                      </span>
                    </div>
                    <p className="text-slate-800 whitespace-pre-wrap leading-relaxed">
                      {comm.sellerReply}
                    </p>
                  </div>
                )}

                {/* Action Footer for Seller & Back Office Recipients */}
                {(isSellerRecipient || isBoRecipient) && (
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2">
                    {isSellerRecipient && comm.status === 'NON_LETTA' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSellerMarkRead(comm)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Segna come Letta</span>
                      </button>
                    )}

                    {isSellerRecipient && (
                      <button
                        type="button"
                        onClick={() =>
                          setOpenReplyId((prev) => (prev === comm.id ? null : comm.id))
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#0B1F42] text-[11px] font-bold cursor-pointer"
                      >
                        <MessageSquareReply className="w-3.5 h-3.5" />
                        <span>{comm.sellerReply ? 'Aggiorna Risposta' : 'Rispondi'}</span>
                      </button>
                    )}

                    {isBoRecipient && !comm.readByBackOfficeAt && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleBackOfficeMarkRead(comm)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-[11px] font-bold cursor-pointer"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Conferma Presa Visione Back Office</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Inline Seller Reply Box */}
                {isSellerRecipient && openReplyId === comm.id && (
                  <div className="pt-2 space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_SELLER_REPLIES.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() =>
                            setReplyDrafts((prev) => ({ ...prev, [comm.id]: preset }))
                          }
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={replyDrafts[comm.id] || ''}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({
                            ...prev,
                            [comm.id]: e.target.value.slice(0, 1000),
                          }))
                        }
                        placeholder="Scrivi una risposta per il Reparto Finanziamenti / Back Office..."
                        className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                      />
                      <button
                        type="button"
                        disabled={isBusy || !(replyDrafts[comm.id] || '').trim()}
                        onClick={() => handleSellerReply(comm)}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#B00014] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>Invia Risposta</span>
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>
    </div>
  );
};
