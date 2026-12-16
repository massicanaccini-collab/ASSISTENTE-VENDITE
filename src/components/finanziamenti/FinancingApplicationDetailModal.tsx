import React, { useEffect, useState } from 'react';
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
  FolderOpen,
  Loader2,
  Printer,
  ShieldCheck,
  Unlock,
  User,
  XCircle,
} from 'lucide-react';
import { getFinancingEvaluatorLabelsForCompany } from '../../constants/packages';
import {
  FINANCING_STATUS_META,
  canUserEditFinancingApplication,
  canUserEvaluateFinancingApplication,
  canUserReopenFinancingApplication,
  reopenFinancingApplication,
  subscribeFinancingApplicationDocuments,
  updateFinancingApplicationEvaluation,
} from '../../services/financingApplicationService';
import { timestampToMillis } from '../../services/vgfService';
import type {
  FinancingApplicationDoc,
  FinancingApplicationDocumentDoc,
  FinancingApplicationStatus,
  UserProfileDoc,
} from '../../types';
import { formatEuro } from '../../utils/currency';
import { downloadFinancingIstruttoriaPdf } from '../../utils/istruttoriaPdfGenerator';
import { FinancingDocumentUploadPanel } from './FinancingDocumentUploadPanel';

interface FinancingApplicationDetailModalProps {
  application: FinancingApplicationDoc;
  userProfile: UserProfileDoc;
  onClose: () => void;
  onEditApplication?: (app: FinancingApplicationDoc) => void;
}

type EvaluatorDecisionStatus = Exclude<FinancingApplicationStatus, 'BOZZA' | 'IN_VALUTAZIONE'>;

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

export const FinancingApplicationDetailModal: React.FC<FinancingApplicationDetailModalProps> = ({
  application,
  userProfile,
  onClose,
  onEditApplication,
}) => {
  const [documents, setDocuments] = useState<FinancingApplicationDocumentDoc[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [decisionStatus, setDecisionStatus] = useState<EvaluatorDecisionStatus>(
    application.status === 'APPROVATA' ||
      application.status === 'RESPINTA' ||
      application.status === 'INTEGRAZIONE_RICHIESTA' ||
      application.status === 'IN_LAVORAZIONE'
      ? application.status
      : 'IN_LAVORAZIONE'
  );
  const [evaluatorNotes, setEvaluatorNotes] = useState<string>(application.evaluatorNotes || '');
  const [savingDecision, setSavingDecision] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [decisionSuccess, setDecisionSuccess] = useState<string | null>(null);

  const canEvaluate =
    application.status !== 'BOZZA' &&
    canUserEvaluateFinancingApplication(userProfile, application.company);
  const canEdit = canUserEditFinancingApplication(userProfile, application);
  const canReopen = canUserReopenFinancingApplication(userProfile, application);
  const statusMeta = FINANCING_STATUS_META[application.status];
  const evaluatorsLabel = getFinancingEvaluatorLabelsForCompany(application.company);
  const p = application.payload;

  useEffect(() => {
    setLoadingDocs(true);
    const unsub = subscribeFinancingApplicationDocuments(
      application.id,
      (docs) => {
        setDocuments(docs);
        setLoadingDocs(false);
      },
      () => {
        setLoadingDocs(false);
      }
    );
    return () => unsub();
  }, [application.id]);

  const handleSaveEvaluation = async () => {
    if (!canEvaluate) return;
    if (
      (decisionStatus === 'INTEGRAZIONE_RICHIESTA' || decisionStatus === 'RESPINTA') &&
      !evaluatorNotes.trim()
    ) {
      setDecisionError(
        'Inserisci una nota esplicativa per il venditore quando richiedi integrazione o respingi la pratica.'
      );
      return;
    }

    setDecisionError(null);
    setDecisionSuccess(null);
    setSavingDecision(true);
    try {
      await updateFinancingApplicationEvaluation(
        application.id,
        decisionStatus,
        evaluatorNotes,
        userProfile
      );
      setDecisionSuccess(
        `Valutazione salvata: stato aggiornato a "${FINANCING_STATUS_META[decisionStatus].label}".`
      );
      onClose();
    } catch (err) {
      setDecisionError(
        err instanceof Error ? err.message : 'Errore nel salvataggio della valutazione.'
      );
    } finally {
      setSavingDecision(false);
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
        'Istruttoria riaperta in stato "Inviata per Valutazione": ora può essere modificata.'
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
        <header className="px-4 sm:px-8 py-3.5 bg-[#0B1F42] text-white border-b border-white/10 shrink-0">
          <div className="max-w-7xl mx-auto w-full flex flex-wrap items-center justify-between gap-4">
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
                  Venditore: <strong className="text-white">{application.sellerName}</strong> ·
                  Destinatario valutazione: <strong className="text-white">{evaluatorsLabel}</strong>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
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
                onClick={() => downloadFinancingIstruttoriaPdf(application.payload)}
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
        <div className="flex-1 overflow-y-auto bg-[#F3F5F9] px-4 sm:px-8 py-6 sm:py-8">
          <div className="max-w-7xl mx-auto w-full space-y-5">
          {/* Evaluator Feedback Banner (if already evaluated) */}
          {Boolean(application.evaluatedAt) && (
            <section className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0B1F42]">
                  <ShieldCheck className="w-4 h-4 text-[#B00014]" />
                  <span>
                    Esito Valutazione ({statusMeta.label}) — {application.evaluatedByName || 'Referente'}
                  </span>
                </div>
                {application.evaluatorNotes ? (
                  <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-wrap">
                    {application.evaluatorNotes}
                  </p>
                ) : (
                  <p className="text-xs text-slate-500 italic">Nessuna nota aggiuntiva inserita.</p>
                )}
              </div>
              <div className="text-[11px] text-slate-500 font-mono shrink-0">
                {formatDateTime(application.evaluatedAt)}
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
                  <div>P.IVA: <span className="font-mono">{p.societa.partitaIva || '—'}</span></div>
                  <div>CF: <span className="font-mono">{p.societa.codiceFiscale || '—'}</span></div>
                  <div>Firmatario: <strong>{p.firmatario.cognomeNome || '—'}</strong> ({p.firmatario.qualifica})</div>
                  <div>Cell: <span className="font-mono">{p.firmatario.cellulare || p.societa.telefonoAziendale || '—'}</span></div>
                </div>
              ) : (
                <div className="text-xs text-slate-700 space-y-1">
                  <div className="font-bold text-[#0B1F42]">{p.richiedente.cognomeNome || '—'}</div>
                  <div>CF: <span className="font-mono">{p.richiedente.codiceFiscale || '—'}</span></div>
                  <div>Cell: <span className="font-mono">{p.richiedente.cellulare || '—'}</span></div>
                  <div>
                    Attività: <strong>{p.richiedente.attivita}</strong>
                    {p.richiedente.redditoAnnuo ? ` · Reddito: ${p.richiedente.redditoAnnuo}` : ''}
                  </div>
                  <div>
                    Residenza: {p.richiedente.residenzaVia}, {p.richiedente.residenzaLocalita} ({p.richiedente.residenzaProv})
                  </div>
                </div>
              )}
              {p.hasGarante && (
                <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-600">
                  <strong>Garante ({p.gradoParentelaGarante || '—'}):</strong>{' '}
                  {p.garante.cognomeNome || '—'} · CF {p.garante.codiceFiscale || '—'}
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

            {/* Financial Plan Card */}
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                <CreditCard className="w-4 h-4 text-[#B00014]" />
                <span>Prospetto Finanziario</span>
              </div>
              <div className="text-xs text-slate-700 space-y-1">
                <div className="font-bold text-[#0B1F42]">
                  {application.societaFinanziaria || '—'}
                </div>
                <div className="flex justify-between">
                  <span>Prezzo Vendita:</span>
                  <strong className="font-mono tabular-nums">{formatEuro(p.prezzoVendita || 0)}</strong>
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

          {/* Evaluator Decision Panel */}
          {canEvaluate && (
            <section className="bg-white border-2 border-[#0B1F42] rounded-2xl p-5 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-[#0B1F42] flex items-center gap-2">
                    <FileCheck2 className="w-4 h-4 text-[#B00014]" />
                    <span>Valutazione Pratica · Area Referente Finanziamenti</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Aggiorna l’esito della pratica e invia eventuali comunicazioni o richieste di
                    integrazione al venditore {application.sellerName}.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {(
                  [
                    {
                      status: 'IN_LAVORAZIONE',
                      label: 'In Lavorazione',
                      icon: Clock,
                      activeCls: 'bg-sky-700 text-white border-sky-700',
                    },
                    {
                      status: 'APPROVATA',
                      label: 'Approva Pratica',
                      icon: CheckCircle2,
                      activeCls: 'bg-emerald-700 text-white border-emerald-700',
                    },
                    {
                      status: 'INTEGRAZIONE_RICHIESTA',
                      label: 'Richiedi Integrazione',
                      icon: AlertCircle,
                      activeCls: 'bg-orange-600 text-white border-orange-600',
                    },
                    {
                      status: 'RESPINTA',
                      label: 'Respingi Pratica',
                      icon: XCircle,
                      activeCls: 'bg-[#B00014] text-white border-[#B00014]',
                    },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = decisionStatus === opt.status;
                  return (
                    <button
                      key={opt.status}
                      type="button"
                      onClick={() => setDecisionStatus(opt.status)}
                      className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                        active
                          ? opt.activeCls
                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-[#0B1F42]'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                  Note Valutazione / Documenti da Integrare{' '}
                  {(decisionStatus === 'INTEGRAZIONE_RICHIESTA' ||
                    decisionStatus === 'RESPINTA') && <span className="text-[#B00014]">*</span>}
                </label>
                <textarea
                  value={evaluatorNotes}
                  onChange={(e) => setEvaluatorNotes(e.target.value)}
                  rows={3}
                  maxLength={1500}
                  placeholder="Es. Esito delibera finanziaria, documenti mancanti o illeggibili da ricaricare..."
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/20 focus:border-[#0B1F42]"
                />
              </div>

              {decisionError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0" />
                  <span>{decisionError}</span>
                </div>
              )}

              {decisionSuccess && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center gap-2 font-semibold">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>{decisionSuccess}</span>
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={savingDecision}
                  onClick={handleSaveEvaluation}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0B1F42] hover:bg-[#B00014] disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  {savingDecision ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>Conferma Esito Valutazione</span>
                </button>
              </div>
            </section>
          )}
          </div>
        </div>
      </div>
    </div>
  );
};
