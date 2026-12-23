import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CarFront,
  CheckCircle2,
  Eye,
  FileDown,
  Lock,
  MessageCircle,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Snowflake,
  Trash2,
  X,
} from 'lucide-react';
import {
  NUOVA_4M_BACKUP_CERTIFIER_EMAIL,
  NUOVA_4M_PRIMARY_CERTIFIER_EMAIL,
  PALMUCCI_TRADEIN_BACKUP_CERTIFIER_EMAIL,
  PALMUCCI_TRADEIN_PRIMARY_CERTIFIER_EMAIL,
  SUITE_ROLE_META,
  TRADE_IN_COMPANIES,
  getScopedTradeInCompanies,
  isNuova4mCertifierEmail,
  isNuova4mOnlyProfile,
  isPalmucciOnlyProfile,
  isPalmucciTradeInCertifierEmail,
  isRespNuovoNuova4mRole,
  isRespUsatoNuova4mRole,
} from '../../constants/packages';
import { isBootstrappedAdminEmail } from '../../services/firestoreService';
import {
  canUserCertifyTradeIn,
  canUserEditTradeIn,
  canUserViewAllTradeIns,
  deleteTradeInWithPhotos,
  saveTradeInWhatsAppConfig,
  subscribeTradeIns,
  subscribeTradeInWhatsAppConfig,
} from '../../services/tradeInService';
import type {
  TradeInCompany,
  TradeInDoc,
  TradeInWhatsAppConfigDoc,
  UserProfileDoc,
} from '../../types';
import { formatEuro, formatItalianNumber } from '../../utils/currency';
import { downloadTradeInCertificatePdf } from '../../utils/tradeInPdfGenerator';
import { TradeInDetailModal } from './TradeInDetailModal';
import { TradeInFormModal } from './TradeInFormModal';

interface TradeInWorkspaceProps {
  userProfile: UserProfileDoc;
  initialTradeInId?: string | null;
  onDeepLinkConsumed?: () => void;
}

type StatusFilter = 'ALL' | 'IN ATTESA' | 'CERTIFICATO' | 'FROZEN';

function formatShortDate(ts: unknown): string {
  if (!ts) return '-';
  try {
    if (typeof (ts as { toDate?: () => Date }).toDate === 'function') {
      return (ts as { toDate: () => Date }).toDate().toLocaleDateString('it-IT', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      });
    }
    if (typeof ts === 'string' || typeof ts === 'number') {
      const d = new Date(ts);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleDateString('it-IT', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
        });
      }
    }
  } catch {
    return '-';
  }
  return '-';
}

export const TradeInWorkspace: React.FC<TradeInWorkspaceProps> = ({
  userProfile,
  initialTradeInId,
  onDeepLinkConsumed,
}) => {
  const [tradeIns, setTradeIns] = useState<TradeInDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [whatsAppConfig, setWhatsAppConfig] = useState<TradeInWhatsAppConfigDoc>({
    managerWhatsappNumber: '',
    palmucciBackupWhatsappNumber: '',
    nuova4mPrimaryWhatsappNumber: '',
    nuova4mBackupWhatsappNumber: '',
  });
  const [showWaSettings, setShowWaSettings] = useState(false);
  const [waDraftPalmucci, setWaDraftPalmucci] = useState('');
  const [waDraftPalmucciBackup, setWaDraftPalmucciBackup] = useState('');
  const [waDraftNuova4mPrimary, setWaDraftNuova4mPrimary] = useState('');
  const [waDraftNuova4mBackup, setWaDraftNuova4mBackup] = useState('');
  const [waSaving, setWaSaving] = useState(false);
  const [waFeedback, setWaFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [companyFilter, setCompanyFilter] = useState<'ALL' | TradeInCompany>('ALL');
  const [onlyMine, setOnlyMine] = useState(false);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingTradeIn, setEditingTradeIn] = useState<TradeInDoc | null>(null);
  const [selectedTradeInId, setSelectedTradeInId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<TradeInDoc | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Role capabilities (aligned 1-to-1 with Firestore security rules)
  const isAnyBackOffice =
    userProfile.role === 'back_office' ||
    userProfile.role === 'back_office_palmucci' ||
    userProfile.role === 'back_office_nuova4m';
  const isDirAmmNuova4m = userProfile.role === 'direttore_amministrativo_nuova4m';
  const isDirettoreAmministrativo =
    userProfile.role === 'direttore_amministrativo' || isDirAmmNuova4m;
  const isAddettoRitiroPermute = userProfile.role === 'addetto_ritiro_permute';
  const canCreate =
    userProfile.role !== 'titolare' &&
    !isDirettoreAmministrativo &&
    userProfile.role !== 'referente_bdc' &&
    !isAddettoRitiroPermute &&
    !isAnyBackOffice;
  const isNuova4mUser = isNuova4mOnlyProfile(userProfile);
  const scopedCompanies = useMemo(() => {
    const allowed = new Set(getScopedTradeInCompanies(userProfile));
    return TRADE_IN_COMPANIES.filter((c) => allowed.has(c.value));
  }, [userProfile]);
  const isRespUsato = userProfile.role === 'resp_usato' && !isNuova4mUser;
  const isPalmucciCertifier =
    !isDirettoreAmministrativo &&
    !isAddettoRitiroPermute &&
    isPalmucciTradeInCertifierEmail(userProfile.email);
  const isNuova4mCertifier =
    !isDirettoreAmministrativo &&
    !isAddettoRitiroPermute &&
    (isNuova4mCertifierEmail(userProfile.email) ||
      isRespUsatoNuova4mRole(userProfile.role) ||
      isRespNuovoNuova4mRole(userProfile.role));
  const canFreeze = userProfile.role === 'titolare';
  const canManageWhatsApp =
    !isDirettoreAmministrativo &&
    !isAddettoRitiroPermute &&
    (isRespUsato || isPalmucciCertifier || userProfile.role === 'admin' || isNuova4mCertifier);
  const canDeleteTestRows = isBootstrappedAdminEmail(userProfile.email);
  const canViewAllTradeIns = canUserViewAllTradeIns(userProfile);
  const canToggleOnlyMine =
    canCreate && (canViewAllTradeIns || isNuova4mUser || isPalmucciOnlyProfile(userProfile));

  const roleCapabilityNote = useMemo(() => {
    if (isAddettoRitiroPermute) {
      return 'Addetto Ritiro Permute · Consultazione in sola lettura riservata esclusivamente alle permute certificate, con download PDF del certificato.';
    }
    if (isDirAmmNuova4m) {
      return 'Direttore Amministrativo Nuova 4M S.r.l. · Consultazione in sola lettura riservata esclusivamente alle permute Nuova 4M S.r.l.';
    }
    if (isDirettoreAmministrativo) {
      return 'Direttore Amministrativo Palmucci S.p.A. · Consultazione completa in sola lettura su tutte le aziende senza possibilità di modifica o inserimento.';
    }
    if (isNuova4mCertifier && (isRespUsato || isPalmucciCertifier)) {
      return 'Certificatore Abilitato · Puoi rilasciare certificati ufficiali per Dott. M. Palmucci S.p.A., Palmucci S.r.l. e Nuova 4M S.r.l.';
    }
    if (isNuova4mCertifier) {
      return 'Certificatore Dedicato Nuova 4M S.r.l. · Abilitato al rilascio dei certificati ufficiali di permuta per Nuova 4M S.r.l.';
    }
    if (isRespUsato) {
      return 'Responsabile Usato · Abilitato al rilascio dei certificati ufficiali per Dott. M. Palmucci S.p.A. (con alternativa C. Mendola) e Palmucci S.r.l. (Nuova 4M riservata a M. Muffi / M. Parenti).';
    }
    if (isPalmucciCertifier) {
      return 'Certificatore Abilitato Dott. M. Palmucci S.p.A. · Puoi rilasciare i certificati ufficiali di permuta per Dott. M. Palmucci S.p.A. in alternativa a Stefano Palmucci.';
    }
    if (canFreeze) {
      return 'Titolare / Direzione · Consultazione in sola lettura con potere di congelamento e blocco pratiche.';
    }
    if (isAnyBackOffice) {
      return 'Back Office · Consultazione in sola lettura e stampa certificati già approvati.';
    }
    if (userProfile.role === 'admin') {
      return 'Amministratore Suite · Gestione impostazioni e inserimento schede; rilascio certificato riservato ai certificatori aziendali.';
    }
    return 'Consulente Vendite · Inserimento e modifica schede permuta fino alla certificazione, invio WhatsApp e stampa certificati post-approvazione.';
  }, [
    isAddettoRitiroPermute,
    isDirAmmNuova4m,
    isDirettoreAmministrativo,
    isNuova4mCertifier,
    isRespUsato,
    isPalmucciCertifier,
    canFreeze,
    isAnyBackOffice,
    userProfile.role,
  ]);

  useEffect(() => {
    setLoading(true);
    const unsubList = subscribeTradeIns(
      userProfile,
      (items) => {
        setTradeIns(items);
        setLoading(false);
        setLoadError(null);
      },
      (err) => {
        setLoadError(err.message);
        setLoading(false);
      }
    );

    const unsubWa = isAddettoRitiroPermute
      ? () => {}
      : subscribeTradeInWhatsAppConfig(
          (cfg) => {
            setWhatsAppConfig(cfg);
          },
          () => {}
        );

    return () => {
      unsubList();
      unsubWa();
    };
  }, [userProfile, isAddettoRitiroPermute]);

  useEffect(() => {
    if (!initialTradeInId || loading) return;
    const found = tradeIns.find((t) => t.id === initialTradeInId);
    if (found) {
      setSelectedTradeInId(found.id);
      onDeepLinkConsumed?.();
    }
  }, [initialTradeInId, loading, tradeIns, onDeepLinkConsumed]);

  const selectedTradeIn = useMemo(
    () => (selectedTradeInId ? tradeIns.find((t) => t.id === selectedTradeInId) ?? null : null),
    [tradeIns, selectedTradeInId]
  );

  const scopedTradeIns = useMemo(() => {
    return tradeIns.filter((item) => {
      if (onlyMine && item.sellerUid !== userProfile.uid) return false;
      if (companyFilter !== 'ALL' && item.company !== companyFilter) return false;
      return true;
    });
  }, [tradeIns, companyFilter, onlyMine, userProfile.uid]);

  const stats = useMemo(() => {
    const total = scopedTradeIns.length;
    const pending = scopedTradeIns.filter((t) => t.status === 'IN ATTESA' && !t.isFrozen).length;
    const certified = scopedTradeIns.filter(
      (t) => t.status === 'CERTIFICATO' && !t.isFrozen
    ).length;
    const frozen = scopedTradeIns.filter((t) => t.isFrozen).length;
    return { total, pending, certified, frozen };
  }, [scopedTradeIns]);

  const filteredTradeIns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedTradeIns.filter((item) => {
      if (statusFilter === 'FROZEN' && !item.isFrozen) return false;
      if (statusFilter === 'IN ATTESA' && (item.status !== 'IN ATTESA' || item.isFrozen))
        return false;
      if (statusFilter === 'CERTIFICATO' && (item.status !== 'CERTIFICATO' || item.isFrozen))
        return false;
      if (!q) return true;
      return (
        item.licensePlate.toLowerCase().includes(q) ||
        item.tradeInBrandModel.toLowerCase().includes(q) ||
        item.customerName.toLowerCase().includes(q) ||
        item.sellerName.toLowerCase().includes(q) ||
        item.purchasedModel.toLowerCase().includes(q) ||
        (item.certificateCode || '').toLowerCase().includes(q) ||
        (item.isForScrapping && 'rottamazione'.includes(q))
      );
    });
  }, [scopedTradeIns, searchQuery, statusFilter]);

  const toggleKpiFilter = (target: StatusFilter) => {
    if (target === 'ALL') {
      setStatusFilter('ALL');
      return;
    }
    setStatusFilter((prev) => (prev === target ? 'ALL' : target));
  };

  const hasActiveFilters =
    statusFilter !== 'ALL' ||
    companyFilter !== 'ALL' ||
    onlyMine ||
    Boolean(searchQuery.trim());

  const handleSaveWhatsApp = async (e: React.FormEvent) => {
    e.preventDefault();
    setWaSaving(true);
    setWaFeedback(null);
    try {
      const saved = await saveTradeInWhatsAppConfig({
        managerWhatsappNumber: waDraftPalmucci,
        palmucciBackupWhatsappNumber: waDraftPalmucciBackup,
        nuova4mPrimaryWhatsappNumber: waDraftNuova4mPrimary,
        nuova4mBackupWhatsappNumber: waDraftNuova4mBackup,
      });
      setWhatsAppConfig(saved);
      setWaFeedback({
        type: 'success',
        text: 'Numeri WhatsApp certificatori aggiornati correttamente.',
      });
    } catch (err) {
      setWaFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Errore nel salvataggio dei numeri WhatsApp.',
      });
    } finally {
      setWaSaving(false);
    }
  };

  const handleQuickDownloadPdf = async (item: TradeInDoc) => {
    if (item.status !== 'CERTIFICATO' || item.isFrozen) return;
    setDownloadingId(item.id);
    try {
      await downloadTradeInCertificatePdf(item, undefined, false);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Errore generazione PDF.');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* Executive Header Plate */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_3px_rgba(11,31,66,0.06)] p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200/90">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="font-semibold text-[#0B1F42]">Gruppo Palmucci</span>
              <span aria-hidden="true">·</span>
              <span>{SUITE_ROLE_META[userProfile.role]?.label || userProfile.role}</span>
              <span aria-hidden="true">·</span>
              <span>{userProfile.sede}</span>
            </div>
            <h1 className="font-display text-2xl font-extrabold text-[#0B1F42] tracking-tight">
              Gestione e Certificazione Permuta
            </h1>
            <p className="text-xs text-slate-600 max-w-3xl">{roleCapabilityNote}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {canManageWhatsApp && (
              <button
                type="button"
                onClick={() => {
                  setWaDraftPalmucci(whatsAppConfig.managerWhatsappNumber || '');
                  setWaDraftPalmucciBackup(whatsAppConfig.palmucciBackupWhatsappNumber || '');
                  setWaDraftNuova4mPrimary(whatsAppConfig.nuova4mPrimaryWhatsappNumber || '');
                  setWaDraftNuova4mBackup(whatsAppConfig.nuova4mBackupWhatsappNumber || '');
                  setWaFeedback(null);
                  setShowWaSettings(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-[#0B1F42] bg-[#F8FAFC] hover:bg-slate-100 border border-slate-300 rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Settings className="w-3.5 h-3.5 text-slate-500" />
                Contatti WhatsApp
              </button>
            )}

            {canCreate && (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#B00014] hover:bg-[#930011] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Nuova Scheda Permuta
              </button>
            )}
          </div>
        </div>

        {/* Interactive Clickable KPI Filter Cards */}
        <div
          className={`grid gap-3 ${
            isAddettoRitiroPermute ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2 lg:grid-cols-4'
          }`}
        >
          {(
            [
              {
                key: 'ALL' as StatusFilter,
                title: isAddettoRitiroPermute ? 'Permute Certificate' : 'Pratiche Totali',
                count: stats.total,
                subtitle: isAddettoRitiroPermute
                  ? 'Tutte le permute certificate'
                  : 'Tutte le schede permuta',
                baseCls: 'bg-white border-slate-200/90 hover:border-[#0B1F42]/50',
                activeCls: 'bg-slate-100/90 border-[#0B1F42] ring-2 ring-[#0B1F42]/20 shadow-sm',
                titleCls: 'text-slate-600',
                countCls: 'text-[#0B1F42]',
                subCls: 'text-slate-500',
                visible: true,
              },
              {
                key: 'IN ATTESA' as StatusFilter,
                title: 'In Attesa Resp. Usato',
                count: stats.pending,
                subtitle: 'In attesa di valutazione',
                baseCls: 'bg-white border-amber-200 hover:border-amber-400',
                activeCls: 'bg-amber-50 border-amber-500 ring-2 ring-amber-400/30 shadow-sm',
                titleCls: 'text-amber-800',
                countCls: 'text-amber-700',
                subCls: 'text-amber-700/80',
                visible: !isAddettoRitiroPermute,
              },
              {
                key: 'CERTIFICATO' as StatusFilter,
                title: isAddettoRitiroPermute ? 'Stampabili PDF' : 'Certificate (Stampabili)',
                count: stats.certified,
                subtitle: 'Valore certificato e stampabile',
                baseCls: 'bg-white border-emerald-200 hover:border-emerald-400',
                activeCls: 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-400/30 shadow-sm',
                titleCls: 'text-emerald-800',
                countCls: 'text-emerald-700',
                subCls: 'text-emerald-700/80',
                visible: true,
              },
              {
                key: 'FROZEN' as StatusFilter,
                title: 'Congelate Direzione',
                count: stats.frozen,
                subtitle: 'Bloccate dalla Direzione',
                baseCls: 'bg-white border-red-200 hover:border-[#B00014]/60',
                activeCls: 'bg-red-50 border-[#B00014] ring-2 ring-[#B00014]/25 shadow-sm',
                titleCls: 'text-[#B00014]',
                countCls: 'text-[#B00014]',
                subCls: 'text-red-700/80',
                visible: true,
              },
            ] as const
          )
            .filter((card) => card.visible)
            .map((card) => {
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
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-[11px] font-bold uppercase tracking-wider ${card.titleCls}`}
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
                    className={`font-display text-2xl font-extrabold mt-1 tabular-nums ${card.countCls}`}
                  >
                    {card.count}
                  </div>
                  <div className={`text-[11px] mt-0.5 ${card.subCls}`}>
                    {isActive && card.key !== 'ALL'
                      ? 'Clicca di nuovo per mostrare tutte'
                      : card.subtitle}
                  </div>
                </button>
              );
            })}
        </div>
      </section>

      {loadError && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
          <span className="break-words">{loadError}</span>
        </div>
      )}

      {/* Filter & Data Grid Container */}
      <section className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_3px_rgba(11,31,66,0.06)] overflow-hidden">
        {/* Toolbar */}
        <div className="p-4 sm:p-5 border-b border-slate-200/90 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Status Filter Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
              {(isAddettoRitiroPermute
                ? ([
                    { id: 'ALL', label: `Tutte Certificate (${stats.total})` },
                    { id: 'CERTIFICATO', label: `Stampabili (${stats.certified})` },
                    { id: 'FROZEN', label: `Congelate (${stats.frozen})` },
                  ] as Array<{ id: StatusFilter; label: string }>)
                : ([
                    { id: 'ALL', label: `Tutte (${stats.total})` },
                    { id: 'IN ATTESA', label: `In Attesa (${stats.pending})` },
                    { id: 'CERTIFICATO', label: `Certificate (${stats.certified})` },
                    { id: 'FROZEN', label: `Congelate (${stats.frozen})` },
                  ] as Array<{ id: StatusFilter; label: string }>)
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-white text-[#0B1F42] shadow-xs'
                      : 'text-slate-600 hover:text-[#0B1F42]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {canToggleOnlyMine && (
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 cursor-pointer px-2">
                <input
                  type="checkbox"
                  checked={onlyMine}
                  onChange={(e) => setOnlyMine(e.target.checked)}
                  className="w-3.5 h-3.5 rounded border-slate-300 text-[#0B1F42]"
                />
                <span>Solo le mie</span>
              </label>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('ALL');
                  setCompanyFilter('ALL');
                  setOnlyMine(false);
                  setSearchQuery('');
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-[#0B1F42] cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Mostra tutte ({tradeIns.length})</span>
              </button>
            )}
          </div>

          {/* Search & Company Dropdown */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            {scopedCompanies.length === 1 ? (
              <div className="px-3 py-2 text-xs font-bold bg-blue-50 border border-blue-200 rounded-lg text-[#0B1F42]">
                {scopedCompanies[0].label} (esclusivo)
              </div>
            ) : (
              <select
                value={companyFilter}
                onChange={(e) => setCompanyFilter(e.target.value as 'ALL' | TradeInCompany)}
                className="px-3 py-2 text-xs font-semibold bg-[#F8FAFC] border border-slate-300 rounded-lg text-slate-700"
              >
                <option value="ALL">Tutte le aziende ({scopedCompanies.length})</option>
                {scopedCompanies.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.shortLabel}
                  </option>
                ))}
              </select>
            )}

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cerca targa, cliente, modello, cod..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-[#F8FAFC] border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B1F42]"
              />
            </div>
          </div>
        </div>

        {/* Data Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse text-left">
            <thead>
              <tr className="bg-[#0B1F42] text-slate-50">
                <th className="py-3 px-4 font-semibold">Data / Azienda</th>
                <th className="py-3 px-3 font-semibold">Vettura in Permuta</th>
                <th className="py-3 px-3 font-semibold">Cliente &amp; Acquisto</th>
                <th className="py-3 px-3 font-semibold">Venditore</th>
                <th className="py-3 px-3 font-semibold text-right">Proposto</th>
                <th className="py-3 px-3 font-semibold text-right">Certificato</th>
                <th className="py-3 px-3 font-semibold">Stato</th>
                <th className="py-3 px-4 font-semibold text-right">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 bg-white">
              {loading ? (
                Array.from({ length: 4 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={8} className="py-4 px-4">
                      <div className="h-5 bg-slate-100 rounded animate-pulse w-full" />
                    </td>
                  </tr>
                ))
              ) : filteredTradeIns.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 px-4 text-center">
                    <CarFront className="w-9 h-9 text-slate-300 mx-auto mb-2.5" />
                    <p className="font-display font-bold text-sm text-[#0B1F42]">
                      Nessuna pratica permuta trovata
                    </p>
                    <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                      {tradeIns.length === 0
                        ? isAddettoRitiroPermute
                          ? 'Non sono ancora presenti permute certificate disponibili per la consultazione.'
                          : canCreate
                            ? 'Inserisci la prima scheda di valutazione permuta per avviare il flusso di certificazione con il Responsabile Usato.'
                            : 'Non sono ancora presenti pratiche di permuta archiviate.'
                        : 'Prova a modificare i filtri di ricerca o lo stato selezionato.'}
                    </p>
                    {tradeIns.length === 0 && canCreate && (
                      <button
                        type="button"
                        onClick={() => setShowCreateModal(true)}
                        className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-[#B00014] hover:bg-[#930011] text-white text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Crea Prima Scheda Permuta
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                filteredTradeIns.map((item) => {
                  const companyShort =
                    TRADE_IN_COMPANIES.find((c) => c.value === item.company)?.shortLabel ||
                    item.company;
                  const canQuickPrint = item.status === 'CERTIFICATO' && !item.isFrozen;

                  return (
                    <tr
                      key={item.id}
                      onClick={() => setSelectedTradeInId(item.id)}
                      className={`transition-colors cursor-pointer ${
                        item.isFrozen
                          ? 'bg-red-50/35 hover:bg-red-50/60'
                          : item.isForScrapping
                            ? 'bg-red-50/25 hover:bg-red-50/55 border-l-4 border-l-[#B00014]'
                            : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono text-[11px] font-semibold text-[#0B1F42] tabular-nums">
                          {formatShortDate(item.createdAt)}
                        </div>
                        <div className="text-[11px] text-slate-500">{companyShort}</div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-[#0B1F42] leading-snug">
                            {item.tradeInBrandModel}
                          </span>
                          {item.isForScrapping && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#B00014] text-white text-[10px] font-extrabold uppercase tracking-wider">
                              ROTTAMAZIONE
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                          <span className="font-mono font-bold text-slate-700">
                            {item.licensePlate}
                          </span>
                          {' · '}
                          {item.registrationYear}
                          {' · '}
                          {formatItalianNumber(item.mileageKm, 0)} km
                          {' · '}
                          {item.photoCount} foto
                        </div>
                      </td>

                      <td className="py-3 px-3">
                        <div className="font-semibold text-slate-800">{item.customerName}</div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                          {item.purchaseType} · {item.purchasedModel}
                        </div>
                      </td>

                      <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                        {item.sellerName}
                      </td>

                      <td className="py-3 px-3 text-right font-mono font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                        <div>{formatEuro(item.proposedValue)}</div>
                        {item.isForScrapping && (
                          <div className="font-sans text-[10px] font-extrabold uppercase tracking-wider text-[#B00014] mt-0.5">
                            ROTTAMAZIONE
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap">
                        {item.status === 'CERTIFICATO' && item.certifiedValue !== null ? (
                          <span className="text-emerald-800">{formatEuro(item.certifiedValue)}</span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {item.isFrozen ? (
                          <span className="inline-flex items-center gap-1.5 font-bold text-[#B00014]">
                            <Snowflake className="w-3.5 h-3.5 shrink-0" />
                            Congelata
                          </span>
                        ) : item.status === 'CERTIFICATO' ? (
                          <div>
                            <div className="inline-flex items-center gap-1.5 font-bold text-emerald-800">
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              Certificato
                            </div>
                            {item.certificateCode && (
                              <div className="font-mono text-[10px] text-slate-500">
                                {item.certificateCode}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 font-semibold text-amber-800">
                            <Lock className="w-3.5 h-3.5 shrink-0" />
                            {item.company === 'NUOVA 4M SRL'
                              ? 'In attesa Nuova 4M'
                              : 'In attesa Resp. Usato'}
                          </span>
                        )}
                      </td>

                      <td
                        className="py-3 px-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          {canUserEditTradeIn(userProfile, item) && (
                            <button
                              type="button"
                              onClick={() => setEditingTradeIn(item)}
                              title="Modifica scheda permuta (consentito solo prima della certificazione)"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-amber-950 bg-amber-50 border border-amber-300 hover:bg-amber-100 rounded-md cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              Modifica
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setSelectedTradeInId(item.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#0B1F42] bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            {canUserCertifyTradeIn(userProfile, item.company) &&
                            item.status === 'IN ATTESA' &&
                            !item.isFrozen
                              ? 'Certifica'
                              : 'Apri'}
                          </button>

                          {canQuickPrint && (
                            <button
                              type="button"
                              disabled={downloadingId === item.id}
                              onClick={() => handleQuickDownloadPdf(item)}
                              title="Scarica Certificato Ufficiale PDF"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-white bg-[#0B1F42] hover:bg-[#B00014] disabled:opacity-60 rounded-md cursor-pointer"
                            >
                              <FileDown className="w-3.5 h-3.5" />
                              PDF
                            </button>
                          )}

                          {canDeleteTestRows && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteItem(item)}
                              title="Elimina riga di prova (solo titolare utenza)"
                              className="p-1.5 text-red-700 bg-red-50 border border-red-200 hover:bg-[#B00014] hover:text-white hover:border-[#B00014] rounded-md transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Create Trade-In Modal */}
      {showCreateModal && canCreate && (
        <TradeInFormModal
          userProfile={userProfile}
          whatsAppConfig={whatsAppConfig}
          onClose={() => setShowCreateModal(false)}
          onCreated={() => {}}
        />
      )}

      {/* Edit Pending Trade-In Modal (Seller own practice, strictly before certification) */}
      {editingTradeIn && (
        <TradeInFormModal
          key={editingTradeIn.id}
          userProfile={userProfile}
          whatsAppConfig={whatsAppConfig}
          initialTradeIn={editingTradeIn}
          onClose={() => setEditingTradeIn(null)}
          onUpdated={() => {}}
        />
      )}

      {/* Detail / Certification / Freeze Modal */}
      {selectedTradeIn && (
        <TradeInDetailModal
          tradeIn={selectedTradeIn}
          userProfile={userProfile}
          whatsAppConfig={whatsAppConfig}
          onClose={() => setSelectedTradeInId(null)}
          onEdit={(item) => {
            setSelectedTradeInId(null);
            setEditingTradeIn(item);
          }}
        />
      )}

      {/* WhatsApp Config Modal (Resp. Usato, Nuova 4M Certifiers & Admin ONLY) */}
      {showWaSettings && canManageWhatsApp && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden my-auto">
            <div className="bg-[#0B1F42] px-5 py-4 flex items-center justify-between text-white">
              <div className="flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-emerald-400" />
                <h3 className="font-display font-bold text-sm">
                  Numeri WhatsApp Certificatori Permuta
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowWaSettings(false)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveWhatsApp} className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">
                Imposta i recapiti WhatsApp (con prefisso internazionale, es.{' '}
                <span className="font-mono font-semibold">393331234567</span>) a cui i venditori
                invieranno le notifiche di certificazione permuta per ciascuna azienda del gruppo.
              </p>

              {waFeedback && (
                <div
                  className={`p-3 rounded-lg border text-xs ${
                    waFeedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-red-50 border-red-200 text-red-900'
                  }`}
                >
                  {waFeedback.text}
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200 space-y-3">
                <div className="text-xs font-bold text-[#0B1F42]">
                  Dott. M. Palmucci S.p.A. / Palmucci S.r.l. — Responsabili Usato
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Stefano Palmucci · Certificatore Principale ({PALMUCCI_TRADEIN_PRIMARY_CERTIFIER_EMAIL})
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    value={waDraftPalmucci}
                    onChange={(e) => setWaDraftPalmucci(e.target.value)}
                    placeholder="Es. 393331234567"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Christian Mendola · Alternativa Palmucci S.p.A. ({PALMUCCI_TRADEIN_BACKUP_CERTIFIER_EMAIL})
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    value={waDraftPalmucciBackup}
                    onChange={(e) => setWaDraftPalmucciBackup(e.target.value)}
                    placeholder="Es. 393330000000"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-3">
                <div className="text-xs font-bold text-[#0B1F42]">Nuova 4M S.r.l.</div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Maurizio Muffi · Certificatore Principale ({NUOVA_4M_PRIMARY_CERTIFIER_EMAIL})
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    value={waDraftNuova4mPrimary}
                    onChange={(e) => setWaDraftNuova4mPrimary(e.target.value)}
                    placeholder="Es. 393330000000"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Massimiliano Parenti · Alternativa ({NUOVA_4M_BACKUP_CERTIFIER_EMAIL})
                  </label>
                  <input
                    type="text"
                    maxLength={20}
                    value={waDraftNuova4mBackup}
                    onChange={(e) => setWaDraftNuova4mBackup(e.target.value)}
                    placeholder="Es. 393330000000"
                    className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowWaSettings(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg cursor-pointer"
                >
                  Chiudi
                </button>
                <button
                  type="submit"
                  disabled={waSaving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#0B1F42] hover:bg-[#132E5E] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {waSaving ? 'Salvataggio...' : 'Salva Numeri'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Owner-Only Confirm Delete Modal (massi.canaccini@gmail.com ONLY) */}
      {confirmDeleteItem && canDeleteTestRows && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-2xl w-full max-w-md p-6 space-y-4">
            <h3 className="font-display font-bold text-base text-[#0B1F42]">
              Elimina Pratica Permuta
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Confermi di voler eliminare definitivamente la pratica permuta di{' '}
              <strong>{confirmDeleteItem.customerName}</strong> ({confirmDeleteItem.tradeInBrandModel}{' '}
              · targa <span className="font-mono font-bold">{confirmDeleteItem.licensePlate}</span>)
              comprese tutte le foto allegate?
            </p>
            <div className="flex items-center justify-end gap-2.5 pt-1">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteItem(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg cursor-pointer disabled:opacity-60"
              >
                Annulla
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  setDeleting(true);
                  try {
                    await deleteTradeInWithPhotos(confirmDeleteItem.id);
                    if (selectedTradeInId === confirmDeleteItem.id) {
                      setSelectedTradeInId(null);
                    }
                    setConfirmDeleteItem(null);
                  } catch (err) {
                    setLoadError(
                      err instanceof Error ? err.message : 'Errore eliminazione pratica permuta.'
                    );
                  } finally {
                    setDeleting(false);
                  }
                }}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#B00014] hover:bg-[#930011] rounded-lg cursor-pointer disabled:opacity-60"
              >
                {deleting ? 'Eliminazione...' : 'Elimina Definitivamente'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
