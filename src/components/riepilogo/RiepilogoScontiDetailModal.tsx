import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Building2,
  CheckCircle2,
  Download,
  Edit3,
  FileCheck2,
  Loader2,
  Lock,
  MessageCircle,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  Trash2,
  Unlock,
  X,
  XCircle,
} from 'lucide-react';
import {
  RIEPILOGO_NUOVA_4M_CERTIFIER_EMAIL,
  RIEPILOGO_PALMUCCI_BACKUP_CERTIFIER_EMAIL,
  RIEPILOGO_PALMUCCI_PRIMARY_CERTIFIER_EMAIL,
} from '../../constants/packages';
import { isBootstrappedAdminEmail } from '../../services/firestoreService';
import {
  buildRiepilogoWhatsAppUrl,
  canUserCertifyDiscountSummary,
  canUserEditDiscountSummary,
  canUserFreezeDiscountSummary,
  canUserPrintCertifiedDiscountSummary,
  certifyDiscountSummary,
  formatRiepilogoTimestamp,
  getBackOfficeTeamLabel,
  getRiepilogoWhatsAppRecipient,
  rejectDiscountSummary,
  resubmitDiscountSummaryForCertification,
  setDiscountSummaryFrozenState,
} from '../../services/riepilogoScontiService';
import type {
  DiscountSummaryDoc,
  RiepilogoScontiCatalogDoc,
  RiepilogoScontiWhatsAppConfigDoc,
  UserProfileDoc,
} from '../../types';
import { formatEuro } from '../../utils/currency';
import {
  computeRiepilogoScontiTotals,
  downloadRiepilogoScontiPdf,
  FINANZIAMENTO_TYPE_LABELS,
  hasRiepilogoUsatoOrRottamazione,
} from '../../utils/riepilogoScontiPdfGenerator';

interface RiepilogoScontiDetailModalProps {
  summary: DiscountSummaryDoc;
  userProfile: UserProfileDoc;
  catalog: RiepilogoScontiCatalogDoc;
  whatsAppConfig: RiepilogoScontiWhatsAppConfigDoc;
  onClose: () => void;
  onRequestBackOfficeEdit: (summary: DiscountSummaryDoc) => void;
  onRequestOwnerDelete?: (summary: DiscountSummaryDoc) => void;
}

export const RiepilogoScontiDetailModal: React.FC<RiepilogoScontiDetailModalProps> = ({
  summary,
  userProfile,
  catalog,
  whatsAppConfig,
  onClose,
  onRequestBackOfficeEdit,
  onRequestOwnerDelete,
}) => {
  const [certifierNotes, setCertifierNotes] = useState('');
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [freezeNote, setFreezeNote] = useState(summary.frozenNote || '');
  const [showFreezeForm, setShowFreezeForm] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [justResubmitted, setJustResubmitted] = useState(false);

  const data = summary.payload;
  const totals = useMemo(() => computeRiepilogoScontiTotals(data), [data]);
  const showRespUsato = useMemo(() => hasRiepilogoUsatoOrRottamazione(data), [data]);

  const canCertify = canUserCertifyDiscountSummary(userProfile, summary.company);
  const canEditBO = canUserEditDiscountSummary(userProfile, summary.company);
  const canPrintPdf = canUserPrintCertifiedDiscountSummary(userProfile, summary);
  const canFreeze = canUserFreezeDiscountSummary(userProfile);
  const isOwnerAdmin = isBootstrappedAdminEmail(userProfile.email);
  const boTeamLabel = getBackOfficeTeamLabel(summary.company);

  const cashPkgLabelMap = useMemo(
    () => new Map(catalog.cashPackages.map((p) => [p.id, p.label])),
    [catalog.cashPackages]
  );
  const groupLabelMap = useMemo(
    () => new Map(catalog.serviceGroups.map((g) => [g.id, g.label])),
    [catalog.serviceGroups]
  );

  const waRecipient = getRiepilogoWhatsAppRecipient(summary.company, whatsAppConfig);
  const waSollecitoUrl = buildRiepilogoWhatsAppUrl(
    summary,
    whatsAppConfig,
    justResubmitted ? 'REINVIO_BO' : 'SOLLECITO'
  );

  const handleCertify = async () => {
    setActionError(null);
    setActionSuccess(null);
    setBusyAction('certify');
    try {
      const res = await certifyDiscountSummary(summary, userProfile, certifierNotes);
      setActionSuccess(
        `Documento certificato con firma digitale (${res.certificateCode} · ${res.digitalSignatureCode}). Ora il Back Office può stampare il PDF ufficiale.`
      );
      setCertifierNotes('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Errore durante la certificazione.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReject = async () => {
    setActionError(null);
    setActionSuccess(null);
    if (rejectionReason.trim().length < 3) {
      setActionError('Inserisci una motivazione valida del rifiuto (almeno 3 caratteri).');
      return;
    }
    setBusyAction('reject');
    try {
      await rejectDiscountSummary(summary, userProfile, rejectionReason);
      setActionSuccess('Riepilogo Sconti rifiutato e registrato a sistema.');
      setRejectMode(false);
      setRejectionReason('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Errore durante il rifiuto.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleResubmitBO = async () => {
    setActionError(null);
    setActionSuccess(null);
    setBusyAction('resubmit');
    try {
      const wasInitialBoVerify = summary.status === 'IN_VERIFICA_BO';
      await resubmitDiscountSummaryForCertification(summary, userProfile);
      setJustResubmitted(true);
      setActionSuccess(
        wasInitialBoVerify
          ? `Documento inviato al Resp. Vendite Nuovo (${waRecipient.name}) per certificazione. La stampa PDF sarà abilitata solo dopo la firma digitale.`
          : `Documento reinviato a ${waRecipient.name} per nuova certificazione. La stampa PDF sarà riabilitata dopo la nuova firma digitale.`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Errore durante l’invio.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleFreeze = async (freeze: boolean) => {
    setActionError(null);
    setActionSuccess(null);
    setBusyAction('freeze');
    try {
      await setDiscountSummaryFrozenState(summary, freeze, freeze ? freezeNote : '', userProfile);
      setActionSuccess(
        freeze
          ? 'Pratica bloccata e congelata dalla Direzione.'
          : 'Pratica sbloccata dalla Direzione.'
      );
      setShowFreezeForm(false);
      if (!freeze) setFreezeNote('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Errore durante il cambio blocco.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDownloadCertifiedPdf = () => {
    if (!canPrintPdf || !summary.certificateCode || !summary.certifiedByName) return;
    downloadRiepilogoScontiPdf(data, catalog, {
      protocollo: summary.protocollo,
      certificateCode: summary.certificateCode,
      digitalSignatureCode: summary.digitalSignatureCode || 'DIG-VERIFIED',
      certifiedByName: summary.certifiedByName,
      certifiedByEmail: summary.certifiedByEmail || '',
      certifiedAtLabel: formatRiepilogoTimestamp(summary.certifiedAt),
      revisionCount: summary.revisionCount,
      certifierNotes: summary.certifierNotes,
    });
    setActionSuccess(
      `PDF certificato ${summary.certificateCode} (con firma digitale di ${summary.certifiedByName}) scaricato.`
    );
  };

  const deltaColor =
    totals.delta > 0.005
      ? 'text-[#B00014]'
      : totals.delta < -0.005
        ? 'text-emerald-700'
        : 'text-[#0B1F42]';

  const statusLabel =
    summary.status === 'CERTIFICATO'
      ? 'Certificato Ufficiale'
      : summary.status === 'IN_VERIFICA_BO'
        ? `In Verifica ${boTeamLabel}`
        : summary.status === 'MODIFICATO_BO'
          ? 'Modificato Back Office · Da Inviare'
          : summary.status === 'RESPINTO'
            ? 'Respinto dal Responsabile'
            : 'In Attesa Firma Resp. Vendite Nuovo';

  const statusTone =
    summary.status === 'CERTIFICATO'
      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
      : summary.status === 'IN_VERIFICA_BO'
        ? 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40'
        : summary.status === 'MODIFICATO_BO'
          ? 'bg-amber-500/20 text-amber-200 border-amber-400/40'
          : summary.status === 'RESPINTO'
            ? 'bg-red-500/20 text-red-200 border-red-400/40'
            : 'bg-sky-500/20 text-sky-200 border-sky-400/40';

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white w-full max-w-5xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[93vh] flex flex-col">
        {/* Top Navy Header */}
        <div className="bg-[#0B1F42] text-white px-6 py-4 flex items-start justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono font-bold text-sky-300">{summary.protocollo}</span>
              <span className="text-slate-500">·</span>
              <span className="font-semibold text-slate-200">{summary.societa}</span>
              <span className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${statusTone}`}>
                {statusLabel}
              </span>
              {summary.isFrozen && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-600 text-white text-[11px] font-bold">
                  <Snowflake className="w-3 h-3" />
                  CONGELATA DIREZIONE
                </span>
              )}
              {summary.revisionCount > 0 && (
                <span className="px-2 py-0.5 rounded-md bg-white/10 text-slate-200 text-[11px] font-mono">
                  Rev. BO #{summary.revisionCount}
                </span>
              )}
            </div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight mt-1 truncate">
              {summary.marca} {summary.modello}{' '}
              <span className="text-sm font-semibold text-slate-300">
                ({summary.tipoVettura === 'KMZERO' ? 'Km Zero' : 'Vettura Nuova'} ·{' '}
                {summary.tipoPagamento === 'FINANZIATO' ? 'Finanziato' : 'Contanti'})
              </span>
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              {(summary.clienteCognome || data.clienteCognome || summary.clienteNome || data.clienteNome) && (
                <>
                  Cliente:{' '}
                  <strong className="text-white uppercase">
                    {`${summary.clienteCognome ?? data.clienteCognome ?? ''} ${summary.clienteNome ?? data.clienteNome ?? ''}`.trim()}
                  </strong>{' '}
                  ·{' '}
                </>
              )}
              Venditore: <strong className="text-white">{summary.sellerName}</strong> · Data
              contratto: <strong className="text-white">{summary.dataContratto || '—'}</strong> ·
              Creata il: <strong className="text-white">{formatRiepilogoTimestamp(summary.createdAt)}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi scheda"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-5 sm:p-6 overflow-y-auto space-y-5 flex-1 bg-[#F8FAFC]">
          {/* Feedback Banners */}
          {actionError && (
            <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-[#B00014] text-xs font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{actionError}</span>
            </div>
          )}
          {actionSuccess && (
            <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{actionSuccess}</span>
            </div>
          )}

          {/* Frozen Alert */}
          {summary.isFrozen && (
            <div className="bg-red-50 border-2 border-[#B00014] rounded-xl p-4 flex items-start gap-3">
              <Snowflake className="w-5 h-5 text-[#B00014] shrink-0 mt-0.5" />
              <div className="text-xs text-red-950 space-y-1">
                <div className="font-display font-extrabold text-sm text-[#B00014]">
                  PRATICA BLOCCATA E CONGELATA DALLA DIREZIONE
                </div>
                <p>
                  Congelata da <strong>{summary.frozenByName || 'Titolare'}</strong> il{' '}
                  <strong>{formatRiepilogoTimestamp(summary.frozenAt)}</strong>. Ogni operazione di
                  certificazione, modifica Back Office o stampa PDF è sospesa fino a sblocco.
                </p>
                {summary.frozenNote && (
                  <p className="font-semibold text-[#B00014]">Motivo blocco: {summary.frozenNote}</p>
                )}
              </div>
            </div>
          )}

          {/* Certified Digital Signature Plate */}
          {summary.status === 'CERTIFICATO' && summary.certificateCode && (
            <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Award className="w-5 h-5" />
                </div>
                <div className="text-xs text-emerald-950 space-y-0.5">
                  <div className="font-display font-extrabold text-sm text-emerald-900 uppercase tracking-tight">
                    Documento Certificato con Firma Digitale
                  </div>
                  <p>
                    Firmato digitalmente da{' '}
                    <strong className="text-[#0B1F42]">{summary.certifiedByName}</strong> (
                    {summary.certifiedByEmail}) il{' '}
                    <strong>{formatRiepilogoTimestamp(summary.certifiedAt)}</strong>
                  </p>
                  <p className="font-mono text-[11px] font-bold text-emerald-800">
                    CERTIFICATO: {summary.certificateCode} · FIRMA DIGITALE:{' '}
                    {summary.digitalSignatureCode}
                  </p>
                  {summary.certifierNotes && (
                    <p className="text-emerald-900 pt-0.5">
                      <strong>Note certificatore:</strong> {summary.certifierNotes}
                    </p>
                  )}
                </div>
              </div>

              {canPrintPdf ? (
                <button
                  type="button"
                  onClick={handleDownloadCertifiedPdf}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors cursor-pointer shrink-0 shadow-sm"
                >
                  <Download className="w-4 h-4" />
                  <span>Stampa / Scarica PDF Certificato</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-emerald-200 text-[11px] font-semibold text-slate-600 shrink-0">
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                  <span>
                    {summary.isFrozen
                      ? 'Stampa bloccata (pratica congelata)'
                      : 'Stampa PDF riservata al Back Office'}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Back Office Initial Verification Banner (Seller -> Back Office Palmucci / Nuova 4M) */}
          {summary.status === 'IN_VERIFICA_BO' && (
            <div className="bg-indigo-50 border-2 border-indigo-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-indigo-700 shrink-0 mt-0.5" />
                <div className="text-xs text-indigo-950 space-y-1">
                  <div className="font-display font-extrabold text-sm text-indigo-900">
                    Pratica in Verifica presso {boTeamLabel}
                  </div>
                  <p>
                    Compilata e salvata dal venditore <strong>{summary.sellerName}</strong>.{' '}
                    <strong>{boTeamLabel}</strong> può verificarla, modificarla e salvarla, poi
                    inviarla al <strong>Resp. Vendite Nuovo ({waRecipient.name})</strong> per la
                    certificazione con firma digitale.
                  </p>
                </div>
              </div>

              {canEditBO && !summary.isFrozen && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => onRequestBackOfficeEdit(summary)}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#0B1F42] hover:bg-[#16356B] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>Modifica</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleResubmitBO}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#B00014] hover:bg-[#8E0010] text-white text-xs font-bold transition-colors cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    {busyAction === 'resubmit' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>Invia a Resp. Vendite Nuovo</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Back Office Modification Pending Resubmit Banner */}
          {summary.status === 'MODIFICATO_BO' && (
            <div className="bg-amber-50 border-2 border-amber-400 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-950 space-y-1">
                  <div className="font-display font-extrabold text-sm text-amber-900">
                    Documento modificato da {boTeamLabel} — Invio a Certificazione Richiesto
                  </div>
                  <p>
                    Modificato da{' '}
                    <strong>{summary.lastModifiedByBackOfficeName || boTeamLabel}</strong> il{' '}
                    <strong>{formatRiepilogoTimestamp(summary.lastModifiedByBackOfficeAt)}</strong>.
                    La stampa PDF è disabilitata finché il Responsabile Vendite Nuovo non certifica
                    la versione aggiornata.
                  </p>
                  {summary.backOfficeEditNotes && (
                    <p className="font-semibold">Nota modifica: {summary.backOfficeEditNotes}</p>
                  )}
                </div>
              </div>

              {canEditBO && !summary.isFrozen && (
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleResubmitBO}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#B00014] hover:bg-[#8E0010] text-white text-xs font-bold transition-colors cursor-pointer shrink-0 shadow-sm disabled:opacity-50"
                >
                  {busyAction === 'resubmit' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>Reinvia a responsabile per nuova certificazione</span>
                </button>
              )}
            </div>
          )}

          {/* Rejected Banner */}
          {summary.status === 'RESPINTO' && (
            <div className="bg-red-50 border border-red-300 rounded-xl p-4 flex items-start gap-3">
              <XCircle className="w-5 h-5 text-[#B00014] shrink-0 mt-0.5" />
              <div className="text-xs text-red-950 space-y-1">
                <div className="font-display font-extrabold text-sm text-[#B00014]">
                  Riepilogo Sconti Respinto
                </div>
                <p>
                  Respinto da <strong>{summary.rejectedByName || 'Responsabile'}</strong> il{' '}
                  <strong>{formatRiepilogoTimestamp(summary.rejectedAt)}</strong>.
                </p>
                <p className="font-semibold">Motivazione: {summary.rejectionReason}</p>
              </div>
            </div>
          )}

          {/* Quadratura Summary Strip */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Totale Teorico (Calcolato)
              </div>
              <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42] mt-1">
                {formatEuro(totals.totaleTeorico)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Usato + {summary.tipoVettura === 'KMZERO' ? 'Sconto Km0 + ' : ''}Sconti + Incentivi
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Totale Effettivo Contratto
              </div>
              <div className="font-mono tabular-nums text-2xl font-extrabold text-slate-900 mt-1">
                {formatEuro(data.totaleEffettivo)}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">Importo applicato su contratto</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-xl p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                DELTA (Effettivo − Teorico)
              </div>
              <div className={`font-mono tabular-nums text-2xl font-extrabold mt-1 ${deltaColor}`}>
                {totals.delta > 0.005
                  ? `+${formatEuro(totals.delta)}`
                  : totals.delta < -0.005
                    ? `-${formatEuro(Math.abs(totals.delta))}`
                    : formatEuro(0)}
              </div>
              <div className={`text-[11px] font-bold mt-0.5 ${deltaColor}`}>
                {totals.delta > 0.005
                  ? 'Sforamento / Extra Sconto'
                  : totals.delta < -0.005
                    ? 'Margine Favorevole'
                    : 'Quadratura Esatta'}
              </div>
            </div>
          </div>

          {/* Vehicle & Trade-in Details */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0B1F42] border-b border-slate-100 pb-2">
                <Building2 className="w-4 h-4 text-[#B00014]" />
                <span>Identificazione Cliente e Veicolo</span>
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                <div>
                  <dt className="text-slate-500 font-semibold">Cognome Cliente</dt>
                  <dd className="font-bold text-[#0B1F42] uppercase">
                    {(summary.clienteCognome ?? data.clienteCognome) || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 font-semibold">Nome Cliente</dt>
                  <dd className="font-bold text-[#0B1F42] uppercase">
                    {(summary.clienteNome ?? data.clienteNome) || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 font-semibold">Società</dt>
                  <dd className="font-bold text-[#0B1F42]">{data.societa}</dd>
                </div>
                <div>
                  <dt className="text-slate-500 font-semibold">Venditore</dt>
                  <dd className="font-bold text-slate-900">{summary.sellerName}</dd>
                </div>
                <div>
                  <dt className="text-slate-500 font-semibold">Marca / Modello</dt>
                  <dd className="font-bold text-slate-900">
                    {data.marca || '—'} {data.modello || ''}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 font-semibold">Allestimento</dt>
                  <dd className="font-semibold text-slate-800">{data.allestimento || '—'}</dd>
                </div>
                <div>
                  <dt className="text-slate-500 font-semibold">Telaio (VIN)</dt>
                  <dd className="font-mono font-bold text-slate-800">{data.telaio || '—'}</dd>
                </div>
                {data.tipoVettura === 'NUOVA' ? (
                  <div>
                    <dt className="text-slate-500 font-semibold">
                      {data.societa === 'Nuova 4M S.r.l.' ? 'Prezzo Listino / Link' : 'Prezzo Link Fiat'}
                    </dt>
                    <dd className="font-mono font-bold text-[#0B1F42]">
                      {formatEuro(data.prezzoLinkFiat)}
                    </dd>
                  </div>
                ) : (
                  <div>
                    <dt className="text-slate-500 font-semibold">Listino / Sconto Km0</dt>
                    <dd className="font-mono font-bold text-[#0B1F42]">
                      {formatEuro(data.listinoKmZero)} − {formatEuro(data.scontoKmZero)}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                  Permuta / Rottamazione
                </span>
                <span className="text-[11px] font-semibold text-slate-500">
                  {showRespUsato ? 'Con visto Resp. Usato su PDF' : 'Senza visto Resp. Usato'}
                </span>
              </div>
              {data.rottamazione ? (
                <div className="text-xs space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-red-50 text-[#B00014] font-bold">
                    ROTTAMAZIONE ATTIVA (Valore Usato € 0,00)
                  </div>
                  <p className="text-slate-600">
                    Quota Usato in Quadratura: <strong className="font-mono">€ 0,00</strong>
                  </p>
                </div>
              ) : (
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2.5 text-xs">
                  <div>
                    <dt className="text-slate-500 font-semibold">Fonte Quotazione</dt>
                    <dd className="font-bold text-slate-900">{data.fonteQuotazione || 'Nessuna'}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Usato VGF</dt>
                    <dd className="font-bold text-slate-900">{data.usatoVgf ? 'Sì' : 'No'}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Valore Lordo</dt>
                    <dd className="font-mono font-bold text-slate-900">
                      {formatEuro(data.permutaLordo)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Detr. IVA 40% Netto</dt>
                    <dd className="font-mono font-bold text-slate-900">
                      {data.detrIva40 ? formatEuro(data.permutaNetto) : 'Non applicata'}
                    </dd>
                  </div>
                </dl>
              )}
            </div>
          </div>

          {/* Sconti Concessionaria & Incentivi Casa Madre */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                  Sconti Concessionaria
                </span>
                <span className="font-mono text-xs font-extrabold text-[#0B1F42]">
                  {formatEuro(totals.totaleScontiConcessionaria)}
                </span>
              </div>
              <div className="space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-700 font-semibold">
                    Sconto Standard ({(data.percScontoStandard || 0).toFixed(1).replace('.', ',')}%)
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {formatEuro(totals.valoreScontoStandard)}
                  </span>
                </div>
                {data.scontiExtra
                  .filter((s) => s.descrizione.trim() || s.importo > 0)
                  .map((item) => (
                    <div key={item.id} className="flex items-center justify-between text-slate-600">
                      <span>{item.descrizione || 'Sconto Extra'}</span>
                      <span className="font-mono font-bold text-slate-900">
                        {formatEuro(item.importo)}
                      </span>
                    </div>
                  ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                  Incentivi Casa Madre
                </span>
                <span className="font-mono text-xs font-extrabold text-[#0B1F42]">
                  {formatEuro(totals.totaleIncentivi)}
                </span>
              </div>
              <div className="space-y-1.5 text-xs">
                {data.incentivi.filter((i) => i.descrizione.trim() || i.codice.trim() || i.importo > 0)
                  .length === 0 ? (
                  <p className="text-slate-400 italic">Nessun incentivo inserito.</p>
                ) : (
                  data.incentivi
                    .filter((i) => i.descrizione.trim() || i.codice.trim() || i.importo > 0)
                    .map((item) => (
                      <div key={item.id} className="flex items-center justify-between text-slate-700">
                        <span>
                          {item.descrizione || 'Incentivo'}{' '}
                          {item.codice && (
                            <span className="font-mono text-[11px] text-slate-500">
                              ({item.codice})
                            </span>
                          )}
                        </span>
                        <span className="font-mono font-bold text-slate-900">
                          {formatEuro(item.importo)}
                        </span>
                      </div>
                    ))
                )}
              </div>
            </div>
          </div>

          {/* Servizi Contanti OR Finanziamento */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42] border-b border-slate-100 pb-2">
              {data.tipoPagamento === 'CONTANTI'
                ? 'Servizi Opzionali & Polizze Contanti'
                : 'Sviluppo Finanziamenti e Noleggi'}
            </div>

            {data.tipoPagamento === 'CONTANTI' ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="bg-slate-50 rounded-lg p-3">
                  <div className="text-[11px] font-bold text-slate-500">Servizi Mopar</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {data.moparDescrizione || '—'} {data.moparDurataMesi ? `(${data.moparDurataMesi}m)` : ''}
                  </div>
                  <div className="font-mono font-bold text-[#0B1F42] mt-1">
                    {formatEuro(data.moparImporto)}
                  </div>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <div className="text-[11px] font-bold text-slate-500">Ns. Officina</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {data.officinaDescrizione || '—'}{' '}
                    {data.officinaDurataMesi ? `(${data.officinaDurataMesi}m)` : ''}
                  </div>
                  <div className="font-mono font-bold text-[#0B1F42] mt-1">
                    {formatEuro(data.officinaImporto)}
                  </div>
                </div>
                <div className="bg-slate-50 rounded-lg p-3">
                  <div className="text-[11px] font-bold text-slate-500">Polizze / Flexy</div>
                  <div className="space-y-1 mt-0.5">
                    {data.polizzeInsidea
                      .filter((p) => p.pacchetto || p.importo > 0)
                      .map((p) => (
                        <div key={p.id} className="flex justify-between gap-2">
                          <span className="truncate font-semibold text-slate-800">
                            {cashPkgLabelMap.get(p.pacchetto) || p.pacchetto || 'Polizza'}{' '}
                            {p.durataMesi ? `(${p.durataMesi}m)` : ''}
                          </span>
                          <span className="font-mono font-bold">{formatEuro(p.importo)}</span>
                        </div>
                      ))}
                    <div className="text-[11px] font-bold text-emerald-700 pt-1">
                      1° Canone Flexy Omaggio: {data.flexyPrimoCanoneOmaggio ? 'SI' : 'NO'}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <span className="text-slate-500 font-semibold block">Tipo Finanziamento</span>
                    <span className="font-bold text-[#0B1F42]">
                      {data.tipoFinanziamento
                        ? FINANZIAMENTO_TYPE_LABELS[data.tipoFinanziamento]
                        : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 font-semibold block">Società Finanziaria</span>
                    <span className="font-bold text-[#0B1F42]">
                      {data.societaFinanziaria || '—'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 font-semibold block">Gruppo Servizi</span>
                    <span className="font-bold text-slate-800">
                      {data.gruppoServizi
                        ? groupLabelMap.get(data.gruppoServizi) || data.gruppoServizi
                        : '—'}
                    </span>
                  </div>
                </div>
                {data.serviziCompresi.length > 0 && (
                  <div className="bg-slate-50 rounded-lg p-2.5 text-xs">
                    <span className="font-bold text-slate-600">Servizi compresi: </span>
                    <span className="font-semibold text-[#0B1F42]">
                      {data.serviziCompresi.map((s) => s.servizio).filter(Boolean).join(' · ')}
                    </span>
                  </div>
                )}
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                  <div className="bg-slate-50 rounded-lg p-2.5">
                    <div className="text-[10px] font-bold text-slate-500">IMP. FINANZIATO</div>
                    <div className="font-mono font-bold text-slate-900 mt-0.5">
                      {formatEuro(data.finImporto)}
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-2.5">
                    <div className="text-[10px] font-bold text-slate-500">NR. RATE</div>
                    <div className="font-mono font-bold text-slate-900 mt-0.5">
                      {data.finRate || '—'}
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-2.5">
                    <div className="text-[10px] font-bold text-slate-500">RATA</div>
                    <div className="font-mono font-bold text-[#0B1F42] mt-0.5">
                      {formatEuro(data.finImportoRata)}
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-2.5">
                    <div className="text-[10px] font-bold text-slate-500">TASSO</div>
                    <div className="font-mono font-bold text-slate-900 mt-0.5">
                      {data.finTasso > 0 ? `${data.finTasso.toFixed(2).replace('.', ',')}%` : '—'}
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-2.5">
                    <div className="text-[10px] font-bold text-slate-500">MONTE INT.</div>
                    <div className="font-mono font-bold text-slate-900 mt-0.5">
                      {formatEuro(data.finMonteInteressi)}
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-2.5">
                    <div className="text-[10px] font-bold text-slate-500">UTILE FIN.</div>
                    <div className="font-mono font-bold text-[#0B1F42] mt-0.5">
                      {formatEuro(data.finUtile)}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ================================================================= */}
          {/* ROLE ACTION PANELS */}
          {/* ================================================================= */}

          {/* 1. Certifier Decision Panel (ONLY Simone Petroni / Maurizio Meoni for Palmucci; Massimiliano Parenti for Nuova 4M) */}
          {canCertify && summary.status === 'IN_ATTESA' && !summary.isFrozen && (
            <div className="bg-white border-2 border-[#0B1F42] rounded-2xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Area Certificazione Responsabile Vendite (Sola Lettura Dati)</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    Verifica i valori della quadratura. Puoi <strong>Confermare / Certificare</strong>{' '}
                    (verrà apposta la tua firma digitale con nominativo{' '}
                    <strong className="text-[#0B1F42]">{userProfile.displayName}</strong> sul PDF)
                    oppure <strong>Rifiutare</strong> il Riepilogo Sconti.
                  </p>
                </div>
              </div>

              {!rejectMode ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                      Note Certificazione (opzionali)
                    </label>
                    <input
                      type="text"
                      maxLength={1000}
                      value={certifierNotes}
                      onChange={(e) => setCertifierNotes(e.target.value)}
                      placeholder="Eventuale nota per il Back Office..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-[#0B1F42]"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleCertify}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors cursor-pointer shadow-sm disabled:opacity-50"
                    >
                      {busyAction === 'certify' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <FileCheck2 className="w-4 h-4" />
                      )}
                      <span>Conferma / Certifica Riepilogo Sconti</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => {
                        setRejectMode(true);
                        setActionError(null);
                      }}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-red-300 bg-red-50 hover:bg-red-100 text-[#B00014] text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>Rifiuta Riepilogo Sconti</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3 bg-red-50 border border-red-200 rounded-xl p-4">
                  <label className="block text-xs font-bold text-[#B00014]">
                    Motivazione del Rifiuto (obbligatoria)
                  </label>
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Indica il motivo del rifiuto (es. extra sconto non autorizzato, incentivo errato)..."
                    className="w-full rounded-lg border border-red-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#B00014]"
                  />
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleReject}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#B00014] hover:bg-[#8E0010] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {busyAction === 'reject' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5" />
                      )}
                      <span>Conferma Rifiuto</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => setRejectMode(false)}
                      className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Annulla
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 1b. Certifier Waiting on Back Office Notice */}
          {canCertify &&
            (summary.status === 'IN_VERIFICA_BO' || summary.status === 'MODIFICATO_BO') &&
            !summary.isFrozen && (
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-slate-700">
                <Lock className="w-4 h-4 text-[#0B1F42] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-[#0B1F42]">
                    In attesa di inoltro da parte di {boTeamLabel}
                  </div>
                  <p className="mt-0.5 leading-relaxed">
                    Potrai confermare e certificare il Riepilogo Sconti non appena{' '}
                    <strong>{boTeamLabel}</strong> avrà completato la verifica e premuto{' '}
                    <strong>“Invia a Resp. Vendite Nuovo”</strong>.
                  </p>
                </div>
              </div>
            )}

          {/* 2. Back Office Operational Panel (Company-scoped Back Office ONLY: Modify, Save, Send to Resp. Vendite Nuovo, Print Certified PDF) */}
          {canEditBO && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                    Operazioni Riservate · {boTeamLabel}
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Puoi modificare i dati del documento, salvare le rettifiche, inviare la pratica
                    al Resp. Vendite Nuovo ({waRecipient.name}) e stampare il PDF ufficiale solo
                    dopo la certificazione con firma digitale.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={summary.isFrozen || busyAction !== null}
                  onClick={() => onRequestBackOfficeEdit(summary)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B1F42] hover:bg-[#16356B] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Edit3 className="w-4 h-4" />
                  <span>Modifica Documento</span>
                </button>

                {summary.status === 'IN_VERIFICA_BO' && !summary.isFrozen && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleResubmitBO}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#B00014] hover:bg-[#8E0010] text-white text-xs font-bold transition-colors cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    {busyAction === 'resubmit' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                    <span>Invia a Resp. Vendite Nuovo</span>
                  </button>
                )}

                {summary.status === 'MODIFICATO_BO' && !summary.isFrozen && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleResubmitBO}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#B00014] hover:bg-[#8E0010] text-white text-xs font-bold transition-colors cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    {busyAction === 'resubmit' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <RotateCcw className="w-4 h-4" />
                    )}
                    <span>Reinvia a responsabile per nuova certificazione</span>
                  </button>
                )}

                {canPrintPdf ? (
                  <button
                    type="button"
                    onClick={handleDownloadCertifiedPdf}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors cursor-pointer shadow-sm"
                  >
                    <Download className="w-4 h-4" />
                    <span>Stampa PDF Certificato</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 text-[11px] font-semibold text-slate-500">
                    <Lock className="w-3.5 h-3.5" />
                    <span>
                      {summary.isFrozen
                        ? 'Stampa disabilitata: pratica congelata'
                        : 'Stampa PDF abilitata solo dopo certificazione'}
                    </span>
                  </span>
                )}

                {summary.status === 'IN_ATTESA' && !summary.isFrozen && waSollecitoUrl && (
                  <a
                    href={waSollecitoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-800 text-xs font-bold transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>
                      {justResubmitted ? 'Notifica su WhatsApp' : 'Sollecita su WhatsApp'} (
                      {waRecipient.name})
                    </span>
                  </a>
                )}
              </div>
            </div>
          )}

          {/* 3. Titolare Direction Panel (Read-Only + RED Freeze/Block Button) */}
          {canFreeze && (
            <div className="bg-white border border-red-200 rounded-2xl p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#B00014]">
                    <ShieldAlert className="w-4 h-4" />
                    <span>Controllo Direzione / Titolari</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Accesso in consultazione con potere esclusivo di blocco e congelamento immediato
                    della pratica.
                  </p>
                </div>

                {!summary.isFrozen ? (
                  !showFreezeForm && (
                    <button
                      type="button"
                      onClick={() => setShowFreezeForm(true)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#B00014] hover:bg-[#8E0010] text-white text-xs font-bold transition-colors cursor-pointer shadow-sm shrink-0"
                    >
                      <Snowflake className="w-4 h-4" />
                      <span>Blocca e Congela Pratica</span>
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => handleToggleFreeze(false)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold transition-colors cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {busyAction === 'freeze' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Unlock className="w-4 h-4" />
                    )}
                    <span>Sblocca Pratica</span>
                  </button>
                )}
              </div>

              {showFreezeForm && !summary.isFrozen && (
                <div className="bg-red-50 border border-red-200 rounded-xl p-4 space-y-3">
                  <label className="block text-xs font-bold text-[#B00014]">
                    Motivo blocco / congelamento (opzionale)
                  </label>
                  <input
                    type="text"
                    maxLength={500}
                    value={freezeNote}
                    onChange={(e) => setFreezeNote(e.target.value)}
                    placeholder="Es. Verifica margine con Direzione Generale..."
                    className="w-full rounded-lg border border-red-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#B00014]"
                  />
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => handleToggleFreeze(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#B00014] hover:bg-[#8E0010] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {busyAction === 'freeze' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Snowflake className="w-3.5 h-3.5" />
                      )}
                      <span>Conferma Blocco e Congelamento</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowFreezeForm(false)}
                      className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Annulla
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Routing Governance Footer Note */}
          <div className="bg-slate-100/80 border border-slate-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-600">
            <div>
              {summary.company === 'NUOVA 4M SRL' ? (
                <span>
                  Certificatore autorizzato Nuova 4M S.r.l.:{' '}
                  <strong className="text-[#0B1F42]">{RIEPILOGO_NUOVA_4M_CERTIFIER_EMAIL}</strong>
                </span>
              ) : (
                <span>
                  Certificatori autorizzati {summary.societa}:{' '}
                  <strong className="text-[#0B1F42]">
                    {RIEPILOGO_PALMUCCI_PRIMARY_CERTIFIER_EMAIL}
                  </strong>{' '}
                  (alternativa: <strong>{RIEPILOGO_PALMUCCI_BACKUP_CERTIFIER_EMAIL}</strong>) ·
                  WhatsApp solo a Simone Petroni
                </span>
              )}
            </div>
            {isOwnerAdmin && onRequestOwnerDelete && (
              <button
                type="button"
                onClick={() => onRequestOwnerDelete(summary)}
                className="inline-flex items-center gap-1 text-[#B00014] hover:underline font-bold cursor-pointer shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Elimina riga prova</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
