import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Eye,
  FileText,
  Filter,
  Loader2,
  Plus,
  Printer,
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
  reopenFinancingApplication,
  subscribeFinancingApplications,
} from '../../services/financingApplicationService';
import { isBootstrappedAdminEmail } from '../../services/firestoreService';
import { timestampToMillis } from '../../services/vgfService';
import type {
  FinancingApplicationDoc,
  FinancingApplicationStatus,
  TradeInCompany,
  UserProfileDoc,
} from '../../types';
import { formatEuro } from '../../utils/currency';
import { downloadFinancingIstruttoriaPdf } from '../../utils/istruttoriaPdfGenerator';
import { FinancingIstruttoriaForm } from '../FinancingIstruttoriaForm';
import { FinancingApplicationDetailModal } from './FinancingApplicationDetailModal';

interface GestioneFinanziamentiWorkspaceProps {
  userProfile: UserProfileDoc;
}

function formatDateShort(ts: unknown): string {
  const ms = timestampToMillis(ts);
  if (!ms) return '—';
  return new Date(ms).toLocaleDateString('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

export const GestioneFinanziamentiWorkspace: React.FC<GestioneFinanziamentiWorkspaceProps> = ({
  userProfile,
}) => {
  const [applications, setApplications] = useState<FinancingApplicationDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [mode, setMode] = useState<'list' | 'new' | 'edit'>('list');
  const [editingApp, setEditingApp] = useState<FinancingApplicationDoc | null>(null);
  const [selectedAppId, setSelectedAppId] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [reopeningId, setReopeningId] = useState<string | null>(null);

  // Filters
  const [statusFilter, setStatusFilter] = useState<'ALL' | FinancingApplicationStatus>('ALL');
  const [companyFilter, setCompanyFilter] = useState<'ALL' | TradeInCompany>('ALL');
  const [searchTerm, setSearchTerm] = useState('');

  const isOwnerAdmin = isBootstrappedAdminEmail(userProfile.email);
  const isDirAmmNuova4m = userProfile.role === 'direttore_amministrativo_nuova4m';
  const isReadOnlyDirector =
    userProfile.role === 'direttore_amministrativo' || isDirAmmNuova4m;
  const canCreate = canUserCreateFinancingApplication(userProfile);
  const isPalmucciEvaluator = !isReadOnlyDirector && isFinancingPalmucciEvaluatorEmail(userProfile.email);
  const isNuova4mEvaluator = !isReadOnlyDirector && isFinancingNuova4mEvaluatorEmail(userProfile.email);

  useEffect(() => {
    setLoading(true);
    setLoadError(null);
    const unsub = subscribeFinancingApplications(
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
    return () => unsub();
  }, [userProfile]);

  const selectedApplication = useMemo(
    () => applications.find((a) => a.id === selectedAppId) || null,
    [applications, selectedAppId]
  );

  const kpis = useMemo(() => {
    let bozze = 0;
    let inValutazione = 0;
    let integrazioni = 0;
    let approvate = 0;
    applications.forEach((a) => {
      if (a.status === 'BOZZA') bozze += 1;
      else if (a.status === 'IN_VALUTAZIONE') inValutazione += 1;
      else if (a.status === 'INTEGRAZIONE_RICHIESTA' || a.status === 'IN_LAVORAZIONE') {
        integrazioni += 1;
      } else if (a.status === 'APPROVATA') approvate += 1;
    });
    return { bozze, inValutazione, integrazioni, approvate };
  }, [applications]);

  const filteredApplications = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return applications.filter((app) => {
      if (statusFilter !== 'ALL' && app.status !== statusFilter) return false;
      if (companyFilter !== 'ALL' && app.company !== companyFilter) return false;
      if (!q) return true;
      const haystack = [
        app.protocollo,
        app.clienteLabel,
        app.veicoloLabel,
        app.sellerName,
        app.societaFinanziaria,
        app.societa,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [applications, statusFilter, companyFilter, searchTerm]);

  const handleDeletePractice = async (app: FinancingApplicationDoc) => {
    setDeletingId(app.id);
    try {
      await deleteFinancingApplication(app.id);
      if (selectedAppId === app.id) setSelectedAppId(null);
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
      setBannerMessage(
        `Istruttoria ${app.protocollo} riaperta in stato "Inviata per Valutazione": ora può essere modificata.`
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
    <div className="max-w-7xl mx-auto py-3 sm:py-6 space-y-6">
      {/* Executive Header */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-6 shadow-[0_1px_4px_rgba(11,31,66,0.05)]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#B00014]">
              <ClipboardList className="w-4 h-4" />
              <span>Gestione Finanziamenti · Gruppo Palmucci</span>
            </div>
            <h1 className="font-display text-2xl font-extrabold text-[#0B1F42] tracking-tight">
              Gestione Finanziamenti
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed">
              Compila l’istruttoria, salva la pratica, carica le scansioni suddivise in{' '}
              <strong className="text-[#0B1F42]">
                Documenti Anagrafici, Documenti di Reddito, SECCI, Privacy e Altri Documenti
              </strong>{' '}
              e invia per valutazione al referente aziendale.
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-slate-500">
              <span>
                <strong>Palmucci S.p.A. / S.r.l.:</strong> {FINANCING_PALMUCCI_EVALUATOR_EMAIL}
              </span>
              <span>
                <strong>Nuova 4M S.r.l.:</strong> {FINANCING_NUOVA4M_EVALUATOR_EMAILS.join(' · ')}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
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
                  setEditingApp(null);
                  setMode('new');
                }}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#B00014] hover:bg-[#930011] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Nuova Pratica Finanziamento</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {bannerMessage && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-xs font-semibold text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{bannerMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setBannerMessage(null)}
            className="text-emerald-700 hover:text-emerald-950 font-bold cursor-pointer"
          >
            Chiudi
          </button>
        </div>
      )}

      {loadError && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0" />
          <span>{loadError}</span>
        </div>
      )}

      {/* KPI Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Salvate (Bozza)
          </div>
          <div className="font-display text-2xl font-extrabold text-[#0B1F42] mt-1 tabular-nums">
            {kpis.bozze}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">In attesa documenti / invio</div>
        </div>

        <div className="bg-white border border-amber-200 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-amber-800">
            In Valutazione
          </div>
          <div className="font-display text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">
            {kpis.inValutazione}
          </div>
          <div className="text-[11px] text-amber-700/80 mt-0.5">Inviate ai referenti</div>
        </div>

        <div className="bg-white border border-sky-200 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-sky-800">
            Lavorazione / Integraz.
          </div>
          <div className="font-display text-2xl font-extrabold text-sky-800 mt-1 tabular-nums">
            {kpis.integrazioni}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">In verifica o da integrare</div>
        </div>

        <div className="bg-white border border-emerald-200 rounded-2xl p-4">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            Approvate / Deliberate
          </div>
          <div className="font-display text-2xl font-extrabold text-emerald-700 mt-1 tabular-nums">
            {kpis.approvate}
          </div>
          <div className="text-[11px] text-emerald-700/80 mt-0.5">Esito positivo</div>
        </div>
      </section>

      {/* Filters & Search Bar */}
      <section className="bg-white border border-slate-200/90 rounded-2xl p-4 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cerca per protocollo, cliente, veicolo, venditore o finanziaria..."
            className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/20 focus:border-[#0B1F42]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <Filter className="w-3.5 h-3.5" />
          </div>
          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'ALL' | FinancingApplicationStatus)
            }
            className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-xl bg-white text-[#0B1F42]"
          >
            <option value="ALL">Tutti gli stati</option>
            <option value="BOZZA">Salvate (Bozza)</option>
            <option value="IN_VALUTAZIONE">Inviate per Valutazione</option>
            <option value="IN_LAVORAZIONE">In Lavorazione</option>
            <option value="INTEGRAZIONE_RICHIESTA">Integrazione Richiesta</option>
            <option value="APPROVATA">Approvate</option>
            <option value="RESPINTA">Respinte</option>
          </select>

          {isDirAmmNuova4m ? (
            <div className="px-3 py-2 text-xs font-bold border border-blue-200 rounded-xl bg-blue-50 text-[#0B1F42]">
              Nuova 4M S.r.l. (esclusivo)
            </div>
          ) : (
            <select
              value={companyFilter}
              onChange={(e) => setCompanyFilter(e.target.value as 'ALL' | TradeInCompany)}
              className="px-3 py-2 text-xs font-semibold border border-slate-300 rounded-xl bg-white text-[#0B1F42]"
            >
              <option value="ALL">Tutte le società</option>
              {TRADE_IN_COMPANIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.shortLabel}
                </option>
              ))}
            </select>
          )}
        </div>
      </section>

      {/* Practices Table / Empty State */}
      <section className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-[0_1px_4px_rgba(11,31,66,0.05)]">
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
                {canCreate
                  ? 'Avvia una nuova pratica di finanziamento, salvala e carica i documenti del cliente per inviarla in valutazione.'
                  : 'Non sono presenti pratiche di finanziamento corrispondenti ai filtri selezionati.'}
              </p>
            </div>
            {canCreate && (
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
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Protocollo &amp; Data</th>
                  <th className="py-3 px-4">Società / Venditore</th>
                  <th className="py-3 px-4">Cliente &amp; Veicolo</th>
                  <th className="py-3 px-4">Finanziamento</th>
                  <th className="py-3 px-4">Documenti</th>
                  <th className="py-3 px-4">Stato</th>
                  <th className="py-3 px-4 text-right">Azioni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredApplications.map((app) => {
                  const statusMeta = FINANCING_STATUS_META[app.status];
                  const editable = canUserEditFinancingApplication(userProfile, app);
                  const canReopen = canUserReopenFinancingApplication(userProfile, app);
                  const evaluable =
                    app.status !== 'BOZZA' &&
                    canUserEvaluateFinancingApplication(userProfile, app.company);
                  const canDelete =
                    isOwnerAdmin ||
                    (app.sellerUid === userProfile.uid && app.status === 'BOZZA');

                  return (
                    <tr key={app.id} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono font-bold text-[#0B1F42]">{app.protocollo}</div>
                        <div className="text-[11px] text-slate-500">
                          {formatDateShort(app.submittedAt || app.createdAt)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-[#0B1F42]">{app.societa}</div>
                        <div className="text-[11px] text-slate-500">{app.sellerName}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-[#0B1F42]">{app.clienteLabel}</div>
                        <div className="text-[11px] text-slate-600">{app.veicoloLabel}</div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-semibold text-[#0B1F42]">
                          {app.societaFinanziaria || '—'}
                        </div>
                        <div className="text-[11px] font-mono text-slate-600 tabular-nums">
                          {formatEuro(app.importoDaFinanziare || 0)}
                          {app.numeroRate ? ` · ${app.numeroRate} rate` : ''}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono font-bold text-[#0B1F42] tabular-nums">
                          {app.totalDocsCount} allegati
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                          Anag: {app.docCounts?.DOCUMENTI_ANAGRAFICI ?? 0} · Redd:{' '}
                          {app.docCounts?.DOCUMENTI_DI_REDDITO ?? 0} · SECCI:{' '}
                          {app.docCounts?.SECCI ?? 0} · Priv:{' '}
                          {app.docCounts?.PRIVACY ?? 0} · Altri:{' '}
                          {app.docCounts?.ALTRI_DOCUMENTI ?? 0}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-md text-[11px] font-bold border ${statusMeta.badgeCls}`}
                        >
                          {statusMeta.label}
                        </span>
                        {app.status === 'INTEGRAZIONE_RICHIESTA' && app.evaluatorNotes && (
                          <div
                            className="text-[10px] text-orange-800 mt-1 max-w-[200px] truncate"
                            title={app.evaluatorNotes}
                          >
                            Nota: {app.evaluatorNotes}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => downloadFinancingIstruttoriaPdf(app.payload)}
                            title="Stampa / Scarica scheda Istruttoria in PDF"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] hover:bg-slate-50 text-[#0B1F42] text-[11px] font-bold transition-colors cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                            <span>Stampa Istruttoria</span>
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
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold transition-colors cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>
                                {app.status === 'BOZZA' ? 'Compila / Invia' : 'Modifica Istruttoria'}
                              </span>
                            </button>
                          )}
                          {canReopen && (
                            <button
                              type="button"
                              disabled={reopeningId === app.id}
                              onClick={() => handleReopenPractice(app)}
                              title="Riapri istruttoria in stato 'Inviata per Valutazione' per consentire nuove modifiche"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-700 hover:bg-indigo-800 disabled:opacity-50 text-white text-[11px] font-bold transition-colors cursor-pointer"
                            >
                              {reopeningId === app.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Unlock className="w-3.5 h-3.5" />
                              )}
                              <span>Riapri Istruttoria</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedAppId(app.id)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                              evaluable && app.status === 'IN_VALUTAZIONE'
                                ? 'bg-[#B00014] hover:bg-[#930011] text-white'
                                : 'bg-slate-100 hover:bg-[#0B1F42] text-[#0B1F42] hover:text-white'
                            }`}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>
                              {evaluable && app.status === 'IN_VALUTAZIONE'
                                ? 'Valuta'
                                : 'Dettagli'}
                            </span>
                          </button>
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
    </div>
  );
};
