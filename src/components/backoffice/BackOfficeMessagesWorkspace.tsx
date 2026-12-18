import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Car,
  CheckCheck,
  CheckCircle2,
  Clock,
  FileWarning,
  Loader2,
  Mail,
  MessageSquareReply,
  Plus,
  RotateCcw,
  Search,
  Send,
  Trash2,
  User,
} from 'lucide-react';
import { isBootstrappedAdminEmail } from '../../services/firestoreService';
import {
  BACKOFFICE_MESSAGE_CATEGORY_LABELS,
  BACKOFFICE_MESSAGE_DEPARTMENT_LABELS,
  BACKOFFICE_MESSAGE_STATUS_LABELS,
  canUserManageBackOfficeMessageForCompany,
  canUserManageBackOfficeMessages,
  deleteBackOfficeMessageAdmin,
  formatBackOfficeMessageTime,
  markBackOfficeMessageRead,
  replyToBackOfficeMessage,
  subscribeBackOfficeMessages,
  updateBackOfficeMessageAsManager,
} from '../../services/backOfficeMessageService';
import type {
  BackOfficeMessageCategory,
  BackOfficeMessageDepartment,
  BackOfficeMessageDoc,
  BackOfficeMessageStatus,
  UserProfileDoc,
} from '../../types';
import { BackOfficeMessageComposerModal } from './BackOfficeMessageComposerModal';

interface BackOfficeMessagesWorkspaceProps {
  userProfile: UserProfileDoc;
}

type StatusFilter = 'ACTIVE' | 'ALL' | 'URGENTI_APERTI' | BackOfficeMessageStatus;

const QUICK_SELLER_REPLIES = [
  'Documentazione inviata / caricata',
  'Contratto corretto e aggiornato',
  'Preso in carico, sistemo oggi',
];

export const BackOfficeMessagesWorkspace: React.FC<BackOfficeMessagesWorkspaceProps> = ({
  userProfile,
}) => {
  const [messages, setMessages] = useState<BackOfficeMessageDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  const [showComposer, setShowComposer] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState<'ALL' | BackOfficeMessageDepartment>(
    'ALL'
  );
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ACTIVE');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | BackOfficeMessageCategory>('ALL');

  // Inline reply / follow-up states keyed by message ID
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [openReplyId, setOpenReplyId] = useState<string | null>(null);
  const [followUpDrafts, setFollowUpDrafts] = useState<Record<string, string>>({});
  const [openFollowUpId, setOpenFollowUpId] = useState<string | null>(null);
  const [busyMessageId, setBusyMessageId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BackOfficeMessageDoc | null>(null);
  const [deleting, setDeleting] = useState(false);

  const isManager = canUserManageBackOfficeMessages(userProfile);
  const isOwnerAdmin = isBootstrappedAdminEmail(userProfile.email);
  const isReadOnlyDirector =
    userProfile.role === 'direttore_amministrativo' ||
    userProfile.role === 'direttore_amministrativo_nuova4m';

  useEffect(() => {
    const unsub = subscribeBackOfficeMessages(
      userProfile,
      (items) => {
        setMessages(items);
        setLoading(false);
        setLoadError(null);
      },
      (err) => {
        setLoadError(err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [userProfile]);

  const scopedMessages = useMemo(() => {
    return messages.filter((m) => {
      if (departmentFilter !== 'ALL' && m.reparto !== departmentFilter) return false;
      if (categoryFilter !== 'ALL' && m.categoria !== categoryFilter) return false;
      return true;
    });
  }, [messages, departmentFilter, categoryFilter]);

  const stats = useMemo(() => {
    let open = 0;
    let read = 0;
    let replied = 0;
    let resolved = 0;
    let urgentOpen = 0;
    scopedMessages.forEach((m) => {
      if (m.status === 'APERTO') open += 1;
      else if (m.status === 'LETTO') read += 1;
      else if (m.status === 'RISPOSTO') replied += 1;
      else if (m.status === 'RISOLTO') resolved += 1;
      if (m.status !== 'RISOLTO' && m.priorita === 'URGENTE') urgentOpen += 1;
    });
    return {
      total: scopedMessages.length,
      active: open + read + replied,
      open,
      read,
      replied,
      resolved,
      urgentOpen,
    };
  }, [scopedMessages]);

  const filteredMessages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedMessages.filter((m) => {
      if (statusFilter === 'ACTIVE' && m.status === 'RISOLTO') return false;
      if (statusFilter === 'URGENTI_APERTI' && (m.status === 'RISOLTO' || m.priorita !== 'URGENTE')) {
        return false;
      }
      if (
        statusFilter !== 'ALL' &&
        statusFilter !== 'ACTIVE' &&
        statusFilter !== 'URGENTI_APERTI' &&
        m.status !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        m.oggetto,
        m.messaggio,
        m.recipientName,
        m.senderName,
        m.clienteRiferimento,
        m.veicoloRiferimento,
        m.praticaRiferimento,
        m.societa,
        m.sellerReply,
        m.backOfficeFollowUp,
        BACKOFFICE_MESSAGE_CATEGORY_LABELS[m.categoria],
        BACKOFFICE_MESSAGE_DEPARTMENT_LABELS[m.reparto],
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [scopedMessages, statusFilter, searchQuery]);

  const toggleKpiFilter = (target: StatusFilter) => {
    if (target === 'ACTIVE') {
      setStatusFilter('ACTIVE');
      return;
    }
    setStatusFilter((prev) => (prev === target ? 'ACTIVE' : target));
  };

  const hasActiveFilters =
    statusFilter !== 'ACTIVE' ||
    departmentFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    Boolean(searchQuery.trim());

  const handleMarkRead = async (msg: BackOfficeMessageDoc) => {
    setBusyMessageId(msg.id);
    setLoadError(null);
    try {
      await markBackOfficeMessageRead(msg, userProfile);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Errore aggiornamento stato lettura.');
    } finally {
      setBusyMessageId(null);
    }
  };

  const handleSellerReply = async (msg: BackOfficeMessageDoc) => {
    const text = (replyDrafts[msg.id] || '').trim();
    if (!text) return;
    setBusyMessageId(msg.id);
    setLoadError(null);
    try {
      await replyToBackOfficeMessage(msg, text, userProfile);
      setReplyDrafts((prev) => ({ ...prev, [msg.id]: '' }));
      setOpenReplyId(null);
      setActionBanner(`Risposta inviata al Back Office per “${msg.oggetto}”.`);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Errore invio risposta.');
    } finally {
      setBusyMessageId(null);
    }
  };

  const handleManagerStatusToggle = async (
    msg: BackOfficeMessageDoc,
    targetStatus: BackOfficeMessageStatus
  ) => {
    setBusyMessageId(msg.id);
    setLoadError(null);
    try {
      await updateBackOfficeMessageAsManager(msg, { status: targetStatus }, userProfile);
      setActionBanner(
        targetStatus === 'RISOLTO'
          ? `Segnalazione “${msg.oggetto}” segnata come risolta.`
          : `Segnalazione “${msg.oggetto}” riaperta per il venditore ${msg.recipientName}.`
      );
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Errore aggiornamento segnalazione.');
    } finally {
      setBusyMessageId(null);
    }
  };

  const handleManagerFollowUp = async (msg: BackOfficeMessageDoc) => {
    const text = (followUpDrafts[msg.id] || '').trim();
    if (!text) return;
    setBusyMessageId(msg.id);
    setLoadError(null);
    try {
      await updateBackOfficeMessageAsManager(
        msg,
        {
          status: 'APERTO',
          backOfficeFollowUp: text,
        },
        userProfile
      );
      setFollowUpDrafts((prev) => ({ ...prev, [msg.id]: '' }));
      setOpenFollowUpId(null);
      setActionBanner(`Aggiornamento inviato al venditore ${msg.recipientName}.`);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Errore invio aggiornamento.');
    } finally {
      setBusyMessageId(null);
    }
  };

  const handleConfirmOwnerDelete = async () => {
    if (!deleteTarget || !isOwnerAdmin) return;
    setDeleting(true);
    try {
      await deleteBackOfficeMessageAdmin(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Errore eliminazione messaggio.');
    } finally {
      setDeleting(false);
    }
  };

  const statusBadgeClass = (status: BackOfficeMessageStatus) => {
    if (status === 'APERTO') return 'bg-red-100 text-[#B00014] border-red-200';
    if (status === 'LETTO') return 'bg-amber-100 text-amber-900 border-amber-200';
    if (status === 'RISPOSTO') return 'bg-sky-100 text-sky-900 border-sky-200';
    return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  };

  return (
    <div className="max-w-6xl mx-auto py-3 sm:py-6 space-y-5">
      {/* Header Card */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-[0_1px_4px_rgba(11,31,66,0.05)] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#B00014]">
              <Mail className="w-4 h-4" />
              <span>Canale Operativo Back Office ↔ Venditori</span>
            </div>
            <h1 className="font-display text-2xl font-extrabold text-[#0B1F42] tracking-tight">
              Comunicazioni Back Office
            </h1>
            <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
              {isManager
                ? 'Invia in qualsiasi momento messaggi e segnalazioni ai venditori su pratiche di vendita Nuovo / Km Zero, Usato o generiche (documentazione mancante, correzioni contratti, chiarimenti). Il venditore riceve subito una notifica nella Suite.'
                : 'Qui trovi tutte le comunicazioni e segnalazioni inviate dal Back Office sui tuoi contratti di vendita (Nuovo / Km Zero e Usato). Puoi confermare la lettura e rispondere al Back Office.'}
            </p>
          </div>

          {isManager && (
            <button
              type="button"
              onClick={() => setShowComposer(true)}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#B00014] hover:bg-[#8E0010] text-white text-xs font-bold transition-colors cursor-pointer shadow-sm shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span>Nuovo Messaggio a Venditore</span>
            </button>
          )}
        </div>

        {/* Interactive Clickable KPI Filter Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-2 border-t border-slate-100">
          {(
            [
              {
                key: 'ACTIVE' as StatusFilter,
                title: 'In Corso (Attive)',
                count: stats.active,
                subtitle: 'Segnalazioni non risolte',
                baseCls: 'bg-white border-slate-200/90 hover:border-[#0B1F42]/50',
                activeCls: 'bg-slate-100/90 border-[#0B1F42] ring-2 ring-[#0B1F42]/20 shadow-sm',
                titleCls: 'text-slate-600',
                countCls: 'text-[#0B1F42]',
                subCls: 'text-slate-500',
              },
              {
                key: 'APERTO' as StatusFilter,
                title: 'Da Leggere (Aperti)',
                count: stats.open,
                subtitle: 'In attesa di presa visione',
                baseCls: 'bg-white border-red-200 hover:border-[#B00014]/60',
                activeCls: 'bg-red-50 border-[#B00014] ring-2 ring-[#B00014]/25 shadow-sm',
                titleCls: 'text-[#B00014]',
                countCls: 'text-[#B00014]',
                subCls: 'text-red-700/80',
              },
              {
                key: 'RISPOSTO' as StatusFilter,
                title: 'Risposti dal Venditore',
                count: stats.replied,
                subtitle: 'Con riscontro ricevuto',
                baseCls: 'bg-white border-sky-200 hover:border-sky-400',
                activeCls: 'bg-sky-50 border-sky-600 ring-2 ring-sky-400/30 shadow-sm',
                titleCls: 'text-sky-700',
                countCls: 'text-sky-900',
                subCls: 'text-sky-700/80',
              },
              {
                key: 'URGENTI_APERTI' as StatusFilter,
                title: 'Urgenti Aperti',
                count: stats.urgentOpen,
                subtitle: 'Priorità alta in corso',
                baseCls: 'bg-white border-amber-200 hover:border-amber-400',
                activeCls: 'bg-amber-50 border-amber-500 ring-2 ring-amber-400/30 shadow-sm',
                titleCls: 'text-amber-800',
                countCls: 'text-amber-900',
                subCls: 'text-amber-700/80',
              },
              {
                key: 'RISOLTO' as StatusFilter,
                title: 'Risolti / Chiusi',
                count: stats.resolved,
                subtitle: 'Segnalazioni completate',
                baseCls: 'bg-white border-emerald-200 hover:border-emerald-400',
                activeCls: 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-400/30 shadow-sm',
                titleCls: 'text-emerald-700',
                countCls: 'text-emerald-900',
                subCls: 'text-emerald-700/80',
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
                  {isActive && card.key !== 'ACTIVE' && (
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
                  {isActive && card.key !== 'ACTIVE'
                    ? 'Clicca di nuovo per in corso'
                    : card.subtitle}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Banners */}
      {loadError && (
        <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-[#B00014] text-xs font-semibold">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{loadError}</span>
        </div>
      )}
      {actionBanner && (
        <div className="flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="text-emerald-700 hover:text-emerald-950 font-bold cursor-pointer"
          >
            Chiudi
          </button>
        </div>
      )}

      {/* Filter Bar */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-[0_1px_3px_rgba(11,31,66,0.04)] flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cerca venditore, cliente, targa, protocollo o testo messaggio..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#0B1F42] text-xs outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('ACTIVE');
                setDepartmentFilter('ALL');
                setCategoryFilter('ALL');
                setSearchQuery('');
              }}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-[11px] font-bold rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[#0B1F42] cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Ripristina</span>
            </button>
          )}

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-[#0B1F42]"
          >
            <option value="ACTIVE">In corso (Non risolti · {stats.active})</option>
            <option value="ALL">Tutti gli stati ({stats.total})</option>
            <option value="APERTO">Da Leggere ({stats.open})</option>
            <option value="LETTO">Letti dal Venditore ({stats.read})</option>
            <option value="RISPOSTO">Risposti dal Venditore ({stats.replied})</option>
            <option value="URGENTI_APERTI">Urgenti Aperti ({stats.urgentOpen})</option>
            <option value="RISOLTO">Risolti / Chiusi ({stats.resolved})</option>
          </select>

          <select
            value={departmentFilter}
            onChange={(e) =>
              setDepartmentFilter(e.target.value as 'ALL' | BackOfficeMessageDepartment)
            }
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-[#0B1F42]"
          >
            <option value="ALL">Tutti i reparti</option>
            <option value="NUOVO_KM0">Nuovo / Km Zero</option>
            <option value="USATO">Usato</option>
            <option value="GENERALE">Generale / Altro</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as 'ALL' | BackOfficeMessageCategory)
            }
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-[#0B1F42]"
          >
            <option value="ALL">Tutte le categorie</option>
            {(
              Object.keys(BACKOFFICE_MESSAGE_CATEGORY_LABELS) as BackOfficeMessageCategory[]
            ).map((cat) => (
              <option key={cat} value={cat}>
                {BACKOFFICE_MESSAGE_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Messages List */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-2">
          <Loader2 className="w-6 h-6 animate-spin text-[#0B1F42] mx-auto" />
          <p className="text-xs text-slate-500 font-semibold">
            Caricamento comunicazioni Back Office...
          </p>
        </div>
      ) : filteredMessages.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-2.5">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Mail className="w-6 h-6" />
          </div>
          <h2 className="font-display text-base font-bold text-[#0B1F42]">
            {statusFilter === 'ACTIVE'
              ? 'Nessuna segnalazione aperta in corso'
              : 'Nessun messaggio trovato con i filtri selezionati'}
          </h2>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {isManager
              ? 'Usa il pulsante “Nuovo Messaggio a Venditore” per segnalare documenti mancanti, correzioni contratti Nuovo/Km0/Usato o inviare qualsiasi avviso.'
              : 'Quando il Back Office ti invierà una comunicazione o una richiesta di integrazione documenti, apparirà qui con notifica immediata.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredMessages.map((msg) => {
            const isRecipient = msg.recipientUid === userProfile.uid;
            const canManageThis = canUserManageBackOfficeMessageForCompany(
              userProfile,
              msg.company
            );
            const isBusy = busyMessageId === msg.id;
            const isUrgent = msg.priorita === 'URGENTE' && msg.status !== 'RISOLTO';

            return (
              <article
                key={msg.id}
                className={`bg-white rounded-2xl border p-5 shadow-[0_1px_3px_rgba(11,31,66,0.04)] space-y-3.5 ${
                  isUrgent
                    ? 'border-red-300 ring-1 ring-red-100'
                    : msg.status === 'APERTO' && isRecipient
                      ? 'border-orange-300 ring-1 ring-orange-100'
                      : 'border-slate-200'
                }`}
              >
                {/* Top Meta Row */}
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span
                        className={`px-2 py-0.5 rounded-md border font-extrabold uppercase tracking-wider ${statusBadgeClass(
                          msg.status
                        )}`}
                      >
                        {BACKOFFICE_MESSAGE_STATUS_LABELS[msg.status]}
                      </span>
                      {msg.priorita === 'URGENTE' && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#B00014] text-white font-extrabold uppercase tracking-wider">
                          <Bell className="w-3 h-3" />
                          Urgente
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded-md font-bold ${
                          msg.reparto === 'USATO'
                            ? 'bg-red-50 text-[#B00014] border border-red-200'
                            : msg.reparto === 'NUOVO_KM0'
                              ? 'bg-[#0B1F42]/10 text-[#0B1F42]'
                              : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {BACKOFFICE_MESSAGE_DEPARTMENT_LABELS[msg.reparto]}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                        {BACKOFFICE_MESSAGE_CATEGORY_LABELS[msg.categoria]}
                      </span>
                      <span className="text-slate-400">·</span>
                      <span className="font-semibold text-slate-600">{msg.societa}</span>
                    </div>

                    <h3 className="font-display text-base font-extrabold text-[#0B1F42] leading-snug">
                      {msg.oggetto}
                    </h3>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <User className="w-3.5 h-3.5 text-[#0B1F42]" />
                        <span>
                          Venditore: <strong className="text-[#0B1F42]">{msg.recipientName}</strong>
                        </span>
                      </span>
                      <span>·</span>
                      <span>
                        Da: <strong className="text-slate-800">{msg.senderName}</strong> (
                        {msg.senderRoleLabel})
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-500">
                        <Clock className="w-3 h-3" />
                        {formatBackOfficeMessageTime(msg.createdAt)}
                      </span>
                    </div>
                  </div>

                  {isOwnerAdmin && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(msg)}
                      title="Elimina riga (solo titolare utenza)"
                      className="p-1.5 text-red-700 bg-red-50 border border-red-200 hover:bg-[#B00014] hover:text-white hover:border-[#B00014] rounded-lg transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Optional Practice Reference Chips */}
                {(msg.clienteRiferimento || msg.veicoloRiferimento || msg.praticaRiferimento) && (
                  <div className="flex flex-wrap items-center gap-2 text-[11px]">
                    {msg.clienteRiferimento && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-semibold">
                        <User className="w-3 h-3 text-slate-500" />
                        Cliente: <strong className="uppercase">{msg.clienteRiferimento}</strong>
                      </span>
                    )}
                    {msg.veicoloRiferimento && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-semibold">
                        <Car className="w-3 h-3 text-slate-500" />
                        Veicolo: <strong>{msg.veicoloRiferimento}</strong>
                      </span>
                    )}
                    {msg.praticaRiferimento && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-900 font-mono font-bold">
                        <FileWarning className="w-3 h-3 text-indigo-600" />
                        Rif.: {msg.praticaRiferimento}
                      </span>
                    )}
                  </div>
                )}

                {/* Main Back Office Message Body */}
                <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-4 py-3 text-xs text-slate-800 leading-relaxed whitespace-pre-wrap">
                  {msg.messaggio}
                </div>

                {/* Optional Back Office Follow-up */}
                {msg.backOfficeFollowUp && (
                  <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5 text-xs text-amber-950 space-y-1">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-amber-800">
                      Aggiornamento Back Office
                      {msg.backOfficeFollowUpAt
                        ? ` · ${formatBackOfficeMessageTime(msg.backOfficeFollowUpAt)}`
                        : ''}
                    </div>
                    <p className="whitespace-pre-wrap leading-relaxed">{msg.backOfficeFollowUp}</p>
                  </div>
                )}

                {/* Seller Reply */}
                {msg.sellerReply && (
                  <div className="bg-sky-50 border border-sky-200 rounded-xl px-4 py-2.5 text-xs text-sky-950 space-y-1">
                    <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-800">
                      Risposta Venditore ({msg.recipientName})
                      {msg.sellerRepliedAt
                        ? ` · ${formatBackOfficeMessageTime(msg.sellerRepliedAt)}`
                        : ''}
                    </div>
                    <p className="whitespace-pre-wrap leading-relaxed font-medium">
                      {msg.sellerReply}
                    </p>
                  </div>
                )}

                {/* Resolution Stamp */}
                {msg.status === 'RISOLTO' && (
                  <div className="text-[11px] text-emerald-800 font-semibold flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>
                      Chiusa / Risolta da <strong>{msg.resolvedByName || 'Back Office'}</strong> il{' '}
                      {formatBackOfficeMessageTime(msg.resolvedAt)}
                    </span>
                  </div>
                )}

                {/* Action Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* Recipient Seller Actions */}
                    {!isReadOnlyDirector && isRecipient && msg.status === 'APERTO' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleMarkRead(msg)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-[#0B1F42] cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCheck className="w-3.5 h-3.5 text-emerald-600" />
                        )}
                        <span>Segna Letto</span>
                      </button>
                    )}

                    {!isReadOnlyDirector && isRecipient && msg.status !== 'RISOLTO' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          setOpenReplyId((prev) => (prev === msg.id ? null : msg.id))
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0B1F42] hover:bg-[#16356B] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        <MessageSquareReply className="w-3.5 h-3.5" />
                        <span>
                          {msg.sellerReply ? 'Aggiorna Risposta' : 'Rispondi / Conferma'}
                        </span>
                      </button>
                    )}

                    {/* Manager (Back Office / Owner Admin) Actions */}
                    {canManageThis && (
                      <>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            setOpenFollowUpId((prev) => (prev === msg.id ? null : msg.id))
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          <Send className="w-3.5 h-3.5 text-amber-700" />
                          <span>Aggiungi Nota / Sollecito</span>
                        </button>

                        {msg.status !== 'RISOLTO' ? (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleManagerStatusToggle(msg, 'RISOLTO')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5" />
                            )}
                            <span>Segna Risolto</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleManagerStatusToggle(msg, 'APERTO')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] text-slate-700 hover:text-[#0B1F42] text-xs font-bold cursor-pointer disabled:opacity-50"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Riapri Segnalazione</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>

                  {Boolean(msg.readAt) && msg.status !== 'RISOLTO' && (
                    <span className="text-[11px] text-slate-500">
                      Letto dal venditore il {formatBackOfficeMessageTime(msg.readAt)}
                    </span>
                  )}
                </div>

                {/* Inline Seller Reply Box */}
                {isRecipient && openReplyId === msg.id && msg.status !== 'RISOLTO' && (
                  <div className="bg-sky-50/70 border border-sky-200 rounded-xl p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-extrabold uppercase tracking-wider text-sky-900">
                        Risposta al Back Office
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {QUICK_SELLER_REPLIES.map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() =>
                              setReplyDrafts((prev) => ({ ...prev, [msg.id]: preset }))
                            }
                            className="px-2 py-0.5 rounded bg-white border border-sky-200 hover:border-sky-500 text-[10px] font-bold text-sky-900 cursor-pointer"
                          >
                            {preset}
                          </button>
                        ))}
                      </div>
                    </div>
                    <textarea
                      rows={2}
                      maxLength={1500}
                      value={replyDrafts[msg.id] ?? ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [msg.id]: e.target.value }))
                      }
                      placeholder="Scrivi qui la tua risposta o conferma di integrazione documenti..."
                      className="w-full rounded-lg border border-sky-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#0B1F42]"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy || !(replyDrafts[msg.id] || '').trim()}
                        onClick={() => handleSellerReply(msg)}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0B1F42] hover:bg-[#16356B] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>Invia Risposta</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setOpenReplyId(null)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        Annulla
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline Manager Follow-Up Box */}
                {canManageThis && openFollowUpId === msg.id && (
                  <div className="bg-amber-50/70 border border-amber-300 rounded-xl p-3.5 space-y-2.5">
                    <label className="block text-[11px] font-extrabold uppercase tracking-wider text-amber-900">
                      Aggiornamento / Sollecito per {msg.recipientName} (riapre notifica venditore)
                    </label>
                    <textarea
                      rows={2}
                      maxLength={1500}
                      value={followUpDrafts[msg.id] ?? ''}
                      onChange={(e) =>
                        setFollowUpDrafts((prev) => ({ ...prev, [msg.id]: e.target.value }))
                      }
                      placeholder="Aggiungi dettagli o un sollecito per il venditore..."
                      className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-amber-600"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy || !(followUpDrafts[msg.id] || '').trim()}
                        onClick={() => handleManagerFollowUp(msg)}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Send className="w-3.5 h-3.5" />
                        )}
                        <span>Invia Aggiornamento</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setOpenFollowUpId(null)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        Annulla
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Composer Modal (ONLY Back Office & Owner Admin) */}
      {showComposer && isManager && (
        <BackOfficeMessageComposerModal
          userProfile={userProfile}
          onClose={() => setShowComposer(false)}
          onSent={(created) => {
            setActionBanner(`Messaggio “${created.oggetto}” inviato a ${created.recipientName}.`);
          }}
        />
      )}

      {/* Owner-only delete confirmation modal */}
      {deleteTarget && isOwnerAdmin && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl border border-slate-200 p-6 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 text-[#B00014] flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display font-extrabold text-base text-[#0B1F42]">
                  Eliminare questa comunicazione?
                </h3>
                <p className="text-xs text-slate-600">
                  <strong>{deleteTarget.oggetto}</strong> (destinatario: {deleteTarget.recipientName}
                  ). L’operazione è irreversibile.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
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
