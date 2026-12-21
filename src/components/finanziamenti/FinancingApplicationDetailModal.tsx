import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Car,
  CheckCircle2,
  Clock,
  CreditCard,
  Edit3,
  FileCheck2,
  FileSignature,
  FolderOpen,
  History,
  ListChecks,
  Loader2,
  Mail,
  MessageSquare,
  Printer,
  Send,
  ShieldCheck,
  Unlock,
  User,
  UserCheck,
} from 'lucide-react';
import { getFinancingEvaluatorLabelsForCompany } from '../../constants/packages';
import {
  FINANCING_STATUS_META,
  FINANCING_WORKFLOW_STEPS,
  buildDisplayTimelineEvents,
  canUserEditFinancingApplication,
  canUserEvaluateFinancingApplication,
  canUserReopenFinancingApplication,
  getBackOfficeTargetForCompany,
  getEffectiveFinancingStatus,
  getFinancingWorkflowStepDefinition,
  reopenFinancingApplication,
  subscribeFinancingApplicationDocuments,
  subscribeFinancingApplicationTimeline,
  updateFinancingApplicationStep,
} from '../../services/financingApplicationService';
import { timestampToMillis } from '../../services/vgfService';
import type {
  FinancingApplicationDoc,
  FinancingApplicationDocumentDoc,
  FinancingStepCode,
  FinancingTimelineEventDoc,
  UserProfileDoc,
} from '../../types';
import { formatEuro } from '../../utils/currency';
import { downloadFinancingIstruttoriaPdf } from '../../utils/istruttoriaPdfGenerator';
import { FinancingDocumentUploadPanel } from './FinancingDocumentUploadPanel';
import { FinancingStepUpdateModal } from './FinancingStepUpdateModal';

interface FinancingApplicationDetailModalProps {
  application: FinancingApplicationDoc;
  userProfile: UserProfileDoc;
  onClose: () => void;
  onEditApplication?: (app: FinancingApplicationDoc) => void;
}

function formatDateTime(ts: unknown): string {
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

function getTimelineDotColor(stepCode: FinancingStepCode, newStatus: string): string {
  if (stepCode === 'LIQUIDATA' || newStatus === 'LIQUIDATA') {
    return 'bg-teal-600 ring-teal-100';
  }
  if (stepCode === 'APPROVATA_DELIBERATA' || stepCode === 'CONTRATTO_INVIATO_FIRMA' || newStatus === 'APPROVATA') {
    return 'bg-emerald-600 ring-emerald-100';
  }
  if (stepCode === 'RESPINTA' || stepCode === 'ANNULLATA' || newStatus === 'RESPINTA' || newStatus === 'ANNULLATA') {
    return 'bg-[#B00014] ring-red-100';
  }
  if (stepCode === 'INTEGRAZIONE_DOCUMENTI' || newStatus === 'INTEGRAZIONE_RICHIESTA') {
    return 'bg-orange-500 ring-orange-100';
  }
  if (stepCode === 'PRESA_IN_CARICO' || stepCode === 'IN_ISTRUTTORIA_FINANZIARIA' || newStatus === 'IN_LAVORAZIONE') {
    return 'bg-sky-600 ring-sky-100';
  }
  if (stepCode === 'INVIATA_VALUTAZIONE' || stepCode === 'RIAPERTA') {
    return 'bg-amber-500 ring-amber-100';
  }
  return 'bg-[#0B1F42] ring-slate-200';
}

export const FinancingApplicationDetailModal: React.FC<FinancingApplicationDetailModalProps> = ({
  application,
  userProfile,
  onClose,
  onEditApplication,
}) => {
  const [documents, setDocuments] = useState<FinancingApplicationDocumentDoc[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [rawTimelineEvents, setRawTimelineEvents] = useState<FinancingTimelineEventDoc[]>([]);
  const [loadingTimeline, setLoadingTimeline] = useState(true);

  const effectiveStatus = getEffectiveFinancingStatus(application);

  // Inline Step / Evaluation panel state
  const [stepCode, setStepCode] = useState<FinancingStepCode>(() =>
    effectiveStatus === 'IN_VALUTAZIONE'
      ? 'IN_ISTRUTTORIA_FINANZIARIA'
      : effectiveStatus === 'IN_LAVORAZIONE'
        ? 'APPROVATA_DELIBERATA'
        : effectiveStatus === 'INTEGRAZIONE_RICHIESTA'
          ? 'IN_ISTRUTTORIA_FINANZIARIA'
          : effectiveStatus === 'APPROVATA'
            ? application.lastStepCode === 'CONTRATTO_INVIATO_FIRMA'
              ? 'LIQUIDATA'
              : 'CONTRATTO_INVIATO_FIRMA'
            : 'NOTA_AGGIORNAMENTO'
  );
  const [numeroContratto, setNumeroContratto] = useState<string>(
    application.numeroContrattoFinanziamento || ''
  );
  const [stepComment, setStepComment] = useState<string>('');
  const [notifyBackOffice, setNotifyBackOffice] = useState<boolean>(false);
  const [savingStep, setSavingStep] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [decisionSuccess, setDecisionSuccess] = useState<string | null>(null);
  const [showStepModal, setShowStepModal] = useState(false);

  const canEvaluate =
    application.status !== 'BOZZA' &&
    canUserEvaluateFinancingApplication(userProfile, application.company);
  const canEdit = canUserEditFinancingApplication(userProfile, application);
  const canReopen = canUserReopenFinancingApplication(userProfile, application);
  const statusMeta = FINANCING_STATUS_META[effectiveStatus];
  const evaluatorsLabel = getFinancingEvaluatorLabelsForCompany(application.company);
  const boTarget = useMemo(
    () => getBackOfficeTargetForCompany(application.company),
    [application.company]
  );
  const p = application.payload;

  const clientPrimaryEmail = (
    application.clienteEmail ||
    (p.tipologiaCliente === 'Società'
      ? p.societa?.email || p.firmatario?.email || ''
      : p.richiedente?.email || '')
  )
    .trim()
    .toLowerCase();

  const selectedStepDef = useMemo(
    () => getFinancingWorkflowStepDefinition(stepCode) ?? FINANCING_WORKFLOW_STEPS[0],
    [stepCode]
  );

  useEffect(() => {
    setNumeroContratto(application.numeroContrattoFinanziamento || '');
  }, [application.numeroContrattoFinanziamento]);

  useEffect(() => {
    setLoadingDocs(true);
    const unsubDocs = subscribeFinancingApplicationDocuments(
      application.id,
      (docs) => {
        setDocuments(docs);
        setLoadingDocs(false);
      },
      () => {
        setLoadingDocs(false);
      }
    );
    setLoadingTimeline(true);
    const unsubTimeline = subscribeFinancingApplicationTimeline(
      application.id,
      (events) => {
        setRawTimelineEvents(events);
        setLoadingTimeline(false);
      },
      () => {
        setLoadingTimeline(false);
      }
    );
    return () => {
      unsubDocs();
      unsubTimeline();
    };
  }, [application.id]);

  const timelineEvents = useMemo(
    () => buildDisplayTimelineEvents(application, rawTimelineEvents),
    [application, rawTimelineEvents]
  );

  const handleSaveInlineStep = async () => {
    if (!canEvaluate) return;
    if (selectedStepDef.requireComment && !stepComment.trim()) {
      setDecisionError(
        `Inserisci un commento operativo per lo step "${selectedStepDef.label}".`
      );
      return;
    }

    setDecisionError(null);
    setDecisionSuccess(null);
    setSavingStep(true);
    try {
      const result = await updateFinancingApplicationStep(
        application,
        {
          stepCode,
          comment: stepComment,
          numeroContrattoFinanziamento: numeroContratto,
          notifyBackOffice,
        },
        userProfile
      );
      setStepComment('');
      setDecisionSuccess(
        `Step "${selectedStepDef.label}" salvato nella timeline. ${result.summaryMessage}`
      );
    } catch (err) {
      setDecisionError(
        err instanceof Error ? err.message : 'Errore nel salvataggio della variazione step.'
      );
    } finally {
      setSavingStep(false);
    }
  };

  const handleReopen = async () => {
    if (!canReopen) return;
    setDecisionError(null);
    setDecisionSuccess(null);
    setReopening(true);
    try {
      await reopenFinancingApplication(application, userProfile);
      setDecisionSuccess(
        'Istruttoria riaperta in stato "Inviata a Ufficio Finanziamenti (Da Lavorare)": ora può essere modificata.'
      );
    } catch (err) {
      setDecisionError(
        err instanceof Error ? err.message : 'Errore durante la riapertura della pratica.'
      );
    } finally {
      setReopening(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-50 flex flex-col overflow-hidden">
      <div className="w-full h-full flex flex-col overflow-hidden">
        {/* Full-Screen Header */}
        <header className="px-4 sm:px-6 py-3.5 bg-[#0B1F42] text-white border-b border-white/10 shrink-0">
          <div className="w-full max-w-none flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 sm:gap-4 min-w-0">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Torna indietro</span>
              </button>
              <div className="h-7 w-px bg-white/15 hidden sm:block shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold tracking-wider bg-white/15 px-2.5 py-0.5 rounded">
                    {application.protocollo}
                  </span>
                  {application.numeroContrattoFinanziamento && (
                    <span className="font-mono text-xs font-bold bg-emerald-500/25 border border-emerald-400/50 text-emerald-100 px-2.5 py-0.5 rounded">
                      Contr. Fin.: {application.numeroContrattoFinanziamento}
                    </span>
                  )}
                  <span
                    className={`px-2.5 py-0.5 rounded text-[11px] font-bold border ${statusMeta.badgeCls}`}
                  >
                    {statusMeta.label}
                  </span>
                  <span className="text-xs text-slate-300">{application.societa}</span>
                </div>
                <h2 className="font-display text-lg sm:text-xl font-extrabold mt-0.5 truncate">
                  {application.clienteLabel} · {application.veicoloLabel}
                </h2>
                <p className="text-[11px] text-slate-300 mt-0.5 truncate">
                  Venditore: <strong className="text-white">{application.sellerName}</strong>
                  {application.sellerEmail ? ` (${application.sellerEmail})` : ''} · Destinatario
                  valutazione: <strong className="text-white">{evaluatorsLabel}</strong>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canEvaluate && (
                <button
                  type="button"
                  onClick={() => setShowStepModal(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#B00014] hover:bg-[#930011] text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shadow-sm"
                >
                  <ListChecks className="w-3.5 h-3.5" />
                  <span>Aggiorna Step</span>
                </button>
              )}
              {canReopen && (
                <button
                  type="button"
                  disabled={reopening}
                  onClick={handleReopen}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  {reopening ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Unlock className="w-3.5 h-3.5" />
                  )}
                  <span>Riapri Istruttoria</span>
                </button>
              )}
              {canEdit && onEditApplication && (
                <button
                  type="button"
                  onClick={() => onEditApplication(application)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>
                    {application.status === 'BOZZA' ? 'Compila / Invia' : 'Modifica Istruttoria'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  downloadFinancingIstruttoriaPdf(application.payload, {
                    protocollo: application.protocollo,
                    numeroContrattoFinanziamento: application.numeroContrattoFinanziamento,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
                title="Stampa / Scarica scheda Istruttoria in PDF"
              >
                <Printer className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Stampa Istruttoria</span>
              </button>
            </div>
          </div>
        </header>

        {/* Full-Screen Scrollable Content */}
        <div className="flex-1 overflow-y-auto bg-[#F3F5F9] px-4 sm:px-6 py-5 sm:py-6">
          <div className="w-full max-w-none space-y-5">
            {/* Latest Evaluator Step / Feedback Banner */}
            {Boolean(application.evaluatedAt || application.lastStepLabel) && (
              <section className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="inline-flex flex-wrap items-center gap-1.5 text-xs font-extrabold text-[#0B1F42]">
                    <ShieldCheck className="w-4 h-4 text-[#B00014]" />
                    <span>
                      Ultimo Aggiornamento:{' '}
                      {application.lastStepLabel || statusMeta.label}
                      {application.evaluatedByName ? ` — ${application.evaluatedByName}` : ''}
                    </span>
                  </div>
                  {application.lastStepComment || application.evaluatorNotes ? (
                    <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                      {application.lastStepComment || application.evaluatorNotes}
                    </p>
                  ) : (
                    <p className="text-xs text-slate-500 italic">
                      Nessun commento aggiuntivo inserito.
                    </p>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 font-mono shrink-0">
                  {formatDateTime(application.lastStepAt || application.evaluatedAt)}
                </div>
              </section>
            )}

            {/* Key Summary Grid */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Client Card */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                  {p.tipologiaCliente === 'Società' ? (
                    <Building2 className="w-4 h-4 text-[#B00014]" />
                  ) : (
                    <User className="w-4 h-4 text-[#B00014]" />
                  )}
                  <span>Cliente ({p.tipologiaCliente})</span>
                </div>
                {p.tipologiaCliente === 'Società' ? (
                  <div className="text-xs text-slate-700 space-y-1">
                    <div className="font-bold text-[#0B1F42]">
                      {p.societa.ragioneSociale || '—'} ({p.societa.tipoSocieta})
                    </div>
                    <div>
                      P.IVA: <span className="font-mono">{p.societa.partitaIva || '—'}</span>
                    </div>
                    <div>
                      CF: <span className="font-mono">{p.societa.codiceFiscale || '—'}</span>
                    </div>
                    <div>
                      Firmatario: <strong>{p.firmatario.cognomeNome || '—'}</strong> (
                      {p.firmatario.qualifica})
                    </div>
                    <div>
                      Cell:{' '}
                      <span className="font-mono">
                        {p.firmatario.cellulare || p.societa.telefonoAziendale || '—'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>E-mail:</span>
                      {clientPrimaryEmail ? (
                        <a
                          href={`mailto:${clientPrimaryEmail}`}
                          className="font-semibold text-[#0B1F42] hover:text-[#B00014] underline break-all"
                        >
                          {clientPrimaryEmail}
                        </a>
                      ) : (
                        <span className="text-slate-400 italic">Non inserita</span>
                      )}
                    </div>
                    {p.societa?.email &&
                      p.firmatario?.email &&
                      p.societa.email.toLowerCase() !== p.firmatario.email.toLowerCase() && (
                        <div className="text-[11px] text-slate-500">
                          E-mail Firmatario:{' '}
                          <a
                            href={`mailto:${p.firmatario.email}`}
                            className="text-[#0B1F42] hover:underline"
                          >
                            {p.firmatario.email}
                          </a>
                        </div>
                      )}
                  </div>
                ) : (
                  <div className="text-xs text-slate-700 space-y-1">
                    <div className="font-bold text-[#0B1F42]">
                      {p.richiedente.cognomeNome || '—'}
                    </div>
                    <div>
                      CF: <span className="font-mono">{p.richiedente.codiceFiscale || '—'}</span>
                    </div>
                    <div>
                      Cell: <span className="font-mono">{p.richiedente.cellulare || '—'}</span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>E-mail:</span>
                      {clientPrimaryEmail ? (
                        <a
                          href={`mailto:${clientPrimaryEmail}`}
                          className="font-semibold text-[#0B1F42] hover:text-[#B00014] underline break-all"
                        >
                          {clientPrimaryEmail}
                        </a>
                      ) : (
                        <span className="text-slate-400 italic">Non inserita</span>
                      )}
                    </div>
                    <div>
                      Attività: <strong>{p.richiedente.attivita}</strong>
                      {p.richiedente.redditoAnnuo ? ` · Reddito: ${p.richiedente.redditoAnnuo}` : ''}
                    </div>
                    <div>
                      Residenza: {p.richiedente.residenzaVia}, {p.richiedente.residenzaLocalita} (
                      {p.richiedente.residenzaProv})
                    </div>
                  </div>
                )}
                {p.hasGarante && (
                  <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-600">
                    <strong>Garante ({p.gradoParentelaGarante || '—'}):</strong>{' '}
                    {p.garante.cognomeNome || '—'} · CF {p.garante.codiceFiscale || '—'}
                    {p.garante.email ? ` · ${p.garante.email}` : ''}
                  </div>
                )}
              </div>

              {/* Vehicle & Payment Card */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                  <Car className="w-4 h-4 text-[#B00014]" />
                  <span>Veicolo &amp; Pagamento</span>
                </div>
                <div className="text-xs text-slate-700 space-y-1">
                  <div className="font-bold text-[#0B1F42]">{application.veicoloLabel}</div>
                  {p.veicoloTarga && (
                    <div>
                      Targa: <span className="font-mono font-bold">{p.veicoloTarga}</span>
                      {p.veicoloDataImm ? ` · Imm. ${p.veicoloDataImm}` : ''}
                    </div>
                  )}
                  {(p.veicoloCodiceMvs || p.veicoloTelaio) && (
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5">
                      {p.veicoloCodiceMvs && (
                        <span>
                          MVS: <span className="font-mono">{p.veicoloCodiceMvs}</span>
                        </span>
                      )}
                      {p.veicoloTelaio && (
                        <span>
                          Telaio: <span className="font-mono">{p.veicoloTelaio}</span>
                        </span>
                      )}
                    </div>
                  )}
                  <div className="pt-1.5 border-t border-slate-100">
                    Pagamento: <strong>{p.modalitaPagamento}</strong>
                  </div>
                  {p.modalitaPagamento === 'Sepa Rid Banca' && (
                    <>
                      <div>Banca: {p.banca || '—'}</div>
                      <div className="font-mono text-[11px] break-all">IBAN: {p.iban || '—'}</div>
                    </>
                  )}
                </div>
              </div>

              {/* Financial Plan Card + Back Office Contract Number */}
              <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                  <CreditCard className="w-4 h-4 text-[#B00014]" />
                  <span>Prospetto Finanziario</span>
                </div>
                <div className="text-xs text-slate-700 space-y-1">
                  <div className="font-bold text-[#0B1F42]">
                    {application.societaFinanziaria || '—'}
                  </div>

                  {/* Back Office Financing Contract Number Box */}
                  <div className="my-1.5 p-2 rounded-lg bg-slate-50 border border-slate-200 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-600">
                      <FileSignature className="w-3.5 h-3.5 text-[#B00014]" />
                      <span>N° Contratto Fin.:</span>
                    </span>
                    {application.numeroContrattoFinanziamento ? (
                      <span className="font-mono text-xs font-extrabold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                        {application.numeroContrattoFinanziamento}
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400 italic">
                        In attesa Back Office
                      </span>
                    )}
                  </div>

                  <div className="flex justify-between">
                    <span>Prezzo Vendita:</span>
                    <strong className="font-mono tabular-nums">
                      {formatEuro(p.prezzoVendita || 0)}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Importo Finanziato:</span>
                    <strong className="font-mono tabular-nums text-[#0B1F42]">
                      {formatEuro(application.importoDaFinanziare || 0)}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Piano Rate:</span>
                    <strong className="font-mono tabular-nums">
                      {application.numeroRate || '—'} × {formatEuro(application.importoRata || 0)}
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span>T.A.N. / Tariffa:</span>
                    <strong className="font-mono tabular-nums">
                      {p.tanPercent ? `${p.tanPercent.toFixed(2).replace('.', ',')}%` : '—'} ·{' '}
                      {p.codiceTariffa || '—'}
                    </strong>
                  </div>
                  <div className="pt-1.5 border-t border-slate-100 text-[11px] text-slate-500 flex justify-between">
                    <span>Inviata il:</span>
                    <span className="font-mono">{formatDateTime(application.submittedAt)}</span>
                  </div>
                </div>
              </div>
            </section>

            {/* Timeline Pratica Section */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-[#B00014]" />
                  <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#0B1F42]">
                    Timeline Pratica ({timelineEvents.length}{' '}
                    {timelineEvents.length === 1 ? 'evento' : 'eventi'})
                  </h3>
                </div>
                {canEvaluate && (
                  <button
                    type="button"
                    onClick={() => setShowStepModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B1F42] hover:bg-[#B00014] text-white text-[11px] font-bold transition-colors cursor-pointer"
                  >
                    <ListChecks className="w-3.5 h-3.5" />
                    <span>Registra Nuovo Step</span>
                  </button>
                )}
              </div>

              {loadingTimeline ? (
                <div className="py-6 flex items-center justify-center gap-2 text-xs text-slate-500">
                  <Loader2 className="w-4 h-4 animate-spin text-[#B00014]" />
                  <span>Caricamento cronologia pratica...</span>
                </div>
              ) : timelineEvents.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                  Nessun evento registrato nella timeline di questa pratica.
                </div>
              ) : (
                <ol className="relative border-l-2 border-slate-200 ml-3 space-y-4">
                  {timelineEvents.map((ev) => {
                    const evNewStatusMeta = FINANCING_STATUS_META[ev.newStatus];
                    const evPrevStatusMeta = ev.previousStatus
                      ? FINANCING_STATUS_META[ev.previousStatus]
                      : null;
                    const dotColor = getTimelineDotColor(ev.stepCode, ev.newStatus);

                    return (
                      <li key={ev.id} className="ml-5 relative">
                        <span
                          className={`absolute -left-[27px] top-1.5 w-3 h-3 rounded-full ring-4 ${dotColor}`}
                          aria-hidden="true"
                        />
                        <div className="bg-slate-50/80 border border-slate-200/90 rounded-xl p-3.5 space-y-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-display text-xs sm:text-sm font-extrabold text-[#0B1F42]">
                                {ev.stepLabel}
                              </span>
                              {evNewStatusMeta && (
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold border ${evNewStatusMeta.badgeCls}`}
                                >
                                  {evPrevStatusMeta && ev.previousStatus !== ev.newStatus
                                    ? `${evPrevStatusMeta.label} → ${evNewStatusMeta.label}`
                                    : evNewStatusMeta.label}
                                </span>
                              )}
                              {ev.numeroContrattoFinanziamento && (
                                <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                                  Contr.: {ev.numeroContrattoFinanziamento}
                                </span>
                              )}
                            </div>
                            <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-500">
                              <Clock className="w-3 h-3" />
                              {formatDateTime(ev.createdAt)}
                            </span>
                          </div>

                          {ev.comment && (
                            <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap bg-white border border-slate-200/70 rounded-lg px-3 py-2">
                              {ev.comment}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 pt-0.5">
                            <span>
                              Operatore:{' '}
                              <strong className="text-slate-700">{ev.actorName || '—'}</strong>
                              {ev.actorEmail ? ` (${ev.actorEmail})` : ''}
                            </span>
                            {ev.emailRecipient && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0B1F42] bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
                                <MessageSquare className="w-3 h-3 text-[#B00014] shrink-0" />
                                <span>Comunicazione → {ev.emailRecipient}</span>
                              </span>
                            )}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>

            {/* Uploaded Documents Section (5 Categories) */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <FolderOpen className="w-4 h-4 text-[#B00014]" />
                  <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#0B1F42]">
                    Documenti Allegati alla Pratica ({documents.length})
                  </h3>
                </div>
                <span className="text-[11px] text-slate-500">
                  Clicca l’occhio per l’anteprima o la freccia per scaricare
                </span>
              </div>

              <FinancingDocumentUploadPanel
                documents={documents}
                loadingDocs={loadingDocs}
                societaFinanziaria={application.societaFinanziaria}
                readOnly
              />
            </section>

            {/* Inline Back Office Step & Contract Number Panel */}
            {canEvaluate && (
              <section className="bg-white border-2 border-[#0B1F42] rounded-2xl p-5 space-y-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#0B1F42] flex items-center gap-2">
                      <FileCheck2 className="w-4 h-4 text-[#B00014]" />
                      <span>Aggiornamento Step, N° Contratto &amp; Esito Back Office</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Registra la variazione step con data automatica nella timeline, inserisci il
                      numero contratto del finanziamento e invia automaticamente la comunicazione al
                      venditore {application.sellerName} nella sezione Comunicazione Finanziamenti.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                  <div className="md:col-span-6">
                    <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                      Tipo di Variazione / Step <span className="text-[#B00014]">*</span>
                    </label>
                    <select
                      value={stepCode}
                      onChange={(e) => setStepCode(e.target.value as FinancingStepCode)}
                      className="w-full px-3.5 py-2.5 text-sm font-semibold border border-slate-300 rounded-xl bg-white text-[#0B1F42] focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/20 focus:border-[#0B1F42]"
                    >
                      {FINANCING_WORKFLOW_STEPS.map((s) => (
                        <option key={s.code} value={s.code}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                    <p className="text-[11px] text-slate-500 mt-1">{selectedStepDef.description}</p>
                  </div>

                  <div className="md:col-span-6">
                    <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                      Numero Contratto Finanziamento{' '}
                      <span className="text-blue-700 font-semibold">(solo Back Office)</span>
                    </label>
                    <input
                      type="text"
                      value={numeroContratto}
                      onChange={(e) =>
                        setNumeroContratto(e.target.value.toUpperCase().slice(0, 80))
                      }
                      placeholder="Es. 2026/FIN-0048192"
                      maxLength={80}
                      className="w-full px-3.5 py-2.5 text-sm font-mono uppercase border border-slate-300 rounded-xl bg-white text-[#0B1F42] focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/20 focus:border-[#0B1F42]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                    Commento / Note Operative{' '}
                    {selectedStepDef.requireComment && <span className="text-[#B00014]">*</span>}
                  </label>
                  <textarea
                    value={stepComment}
                    onChange={(e) => setStepComment(e.target.value)}
                    rows={3}
                    maxLength={1500}
                    placeholder="Es. Esito delibera finanziaria, documenti da integrare, numero pratica finanziaria o motivo annullamento..."
                    className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/20 focus:border-[#0B1F42]"
                  />
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-2 text-xs text-emerald-950 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                    <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>
                      Comunicazione automatica a: <strong>{application.sellerName}</strong>
                    </span>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0B1F42] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notifyBackOffice}
                      onChange={(e) => setNotifyBackOffice(e.target.checked)}
                      className="w-4 h-4 rounded border-slate-300 text-[#B00014]"
                    />
                    <Building2 className="w-3.5 h-3.5 text-[#B00014]" />
                    <span>Invia anche ai {boTarget.label}</span>
                  </label>
                </div>

                {decisionError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0" />
                    <span>{decisionError}</span>
                  </div>
                )}

                {decisionSuccess && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-950 flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>{decisionSuccess}</span>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingStep}
                    onClick={handleSaveInlineStep}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B1F42] hover:bg-[#B00014] disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer"
                  >
                    {savingStep ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>Salva Step e Invia Comunicazione</span>
                  </button>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>

      {showStepModal && (
        <FinancingStepUpdateModal
          application={application}
          userProfile={userProfile}
          onClose={() => setShowStepModal(false)}
          onStepSaved={(res) => {
            setDecisionSuccess(
              `Step "${res.timelineEvent.stepLabel}" salvato. ${res.summaryMessage}`
            );
          }}
        />
      )}
    </div>
  );
};
