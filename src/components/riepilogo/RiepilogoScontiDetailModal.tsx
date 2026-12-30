import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Building2,
  CheckCircle2,
  Download,
  Edit3,
  FileCheck2,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  Trash2,
  Unlock,
  XCircle,
} from 'lucide-react';
import {
  RIEPILOGO_NUOVA_4M_CERTIFIER_EMAIL,
  RIEPILOGO_PALMUCCI_BACKUP_CERTIFIER_EMAIL,
  RIEPILOGO_PALMUCCI_PRIMARY_CERTIFIER_EMAIL,
  RIEPILOGO_USATO_NUOVA_4M_BACKUP_CERTIFIER_EMAIL,
  RIEPILOGO_USATO_NUOVA_4M_PRIMARY_CERTIFIER_EMAIL,
  RIEPILOGO_USATO_PALMUCCI_CERTIFIER_EMAIL,
  RIEPILOGO_USED_BACKUP_CERTIFIER_EMAIL,
  RIEPILOGO_USED_PRIMARY_CERTIFIER_EMAIL,
  canBackOfficeRoleHandleCompany,
  isPalmucciCommercialBrand,
} from '../../constants/packages';
import { canUserManageBackOfficeMessages } from '../../services/backOfficeMessageService';
import { BackOfficeMessageComposerModal } from '../backoffice/BackOfficeMessageComposerModal';
import { isBootstrappedAdminEmail } from '../../services/firestoreService';
import {
  approveDiscountSummaryPrintableByBackOffice,
  buildRiepilogoCertificationPdfMeta,
  buildRiepilogoNuova4mUsatoSollecitoUrl,
  buildRiepilogoPalmucciUsatoSollecitoUrls,
  buildRiepilogoWhatsAppUrl,
  canUserApprovePrintableDiscountSummary,
  canUserCertifyDiscountSummary,
  canUserCertifyUsedDiscountSummary,
  canUserEditDiscountSummary,
  canUserFreezeDiscountSummary,
  canUserPrintCertifiedDiscountSummary,
  canUserReopenDiscountSummaryForSeller,
  canUserValidateDiscountSummary,
  certifyDiscountSummary,
  certifyDiscountSummaryUsed,
  computeRiepilogoUsatoTotals,
  computeUsatoPolicyMargin,
  createDefaultUsatoDetails,
  doesSummaryRequireUsedCert,
  formatRiepilogoTimestamp,
  getBackOfficeTeamLabel,
  getEffectiveUsatoAltreSpese,
  getEffectiveUsatoPolicies,
  getRiepilogoWhatsAppRecipient,
  hasNuovoSignature,
  hasUsedSignature,
  isDigitalCertificationEnabledForCompany,
  isNuova4mBackOfficeReferentProfile,
  isNuova4mValidatorProfile,
  isSummaryValidatedWithoutDigitalCert,
  rejectDiscountSummary,
  reopenDiscountSummaryForSeller,
  resubmitDiscountSummaryForCertification,
  setDiscountSummaryFrozenState,
  validateDiscountSummary,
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
  getKmZeroStrisciataLabel,
  getPopulatedKmZeroStrisciataRows,
  hasRiepilogoUsatoOrRottamazione,
  isKmZeroStrisciataNegative,
} from '../../utils/riepilogoScontiPdfGenerator';
import { downloadRiepilogoScontiUsatoPdf } from '../../utils/riepilogoScontiUsatoPdfGenerator';
import { getClientEntityLabel } from '../ClientTypeSelector';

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
  const [usedCertNotes, setUsedCertNotes] = useState('');
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [confirmReopen, setConfirmReopen] = useState(false);
  const [showMessageComposer, setShowMessageComposer] = useState(false);
  const [freezeNote, setFreezeNote] = useState(summary.frozenNote || '');
  const [showFreezeForm, setShowFreezeForm] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [justResubmitted, setJustResubmitted] = useState(false);

  const data = summary.payload;
  const effectiveTipoCliente = summary.tipoCliente ?? data.tipoCliente ?? 'PRIVATO';
  const isAziendaCliente = effectiveTipoCliente === 'AZIENDA';
  const isUsatoSummary = summary.tipoVettura === 'USATO';
  const usatoDetails = useMemo(
    () => data.usatoDetails ?? createDefaultUsatoDetails(),
    [data.usatoDetails]
  );
  const usatoPolicies = useMemo(
    () => getEffectiveUsatoPolicies(usatoDetails),
    [usatoDetails]
  );
  const usatoAltreSpese = useMemo(
    () =>
      getEffectiveUsatoAltreSpese(usatoDetails).filter(
        (item) => (Number(item.importo) || 0) > 0 || String(item.descrizione || '').trim() !== ''
      ),
    [usatoDetails]
  );
  const usatoTotals = useMemo(
    () => (isUsatoSummary ? computeRiepilogoUsatoTotals(data) : null),
    [isUsatoSummary, data]
  );
  const totals = useMemo(() => computeRiepilogoScontiTotals(data), [data]);
  const showRespUsato = useMemo(
    () => (isUsatoSummary ? false : hasRiepilogoUsatoOrRottamazione(data)),
    [isUsatoSummary, data]
  );

  const requiresUsedCert = doesSummaryRequireUsedCert(summary);
  const nuovoSigned = hasNuovoSignature(summary);
  const usedSigned = hasUsedSignature(summary);

  const effectiveMarca = summary.marca || summary.payload?.marca;
  const isPalmucciCompany =
    summary.company === 'PALMUCCI SPA' || summary.company === 'PALMUCCI SRL';
  const isPalmucciCommercialSummary =
    isPalmucciCompany && isPalmucciCommercialBrand(effectiveMarca);

  const canCertify = canUserCertifyDiscountSummary(
    userProfile,
    summary.company,
    summary.tipoVettura,
    effectiveMarca
  );
  const canCertifyUsed = canUserCertifyUsedDiscountSummary(userProfile, summary);
  const canEditBO = canUserEditDiscountSummary(userProfile, summary.company);
  const isStrictBoUser =
    canBackOfficeRoleHandleCompany(userProfile.role, summary.company) ||
    (summary.company === 'NUOVA 4M SRL' && isNuova4mBackOfficeReferentProfile(userProfile));
  const canValidate = canUserValidateDiscountSummary(userProfile, summary);
  const isNuova4mValidator = isNuova4mValidatorProfile(userProfile);
  const isValidatedDoc = isSummaryValidatedWithoutDigitalCert(summary);
  const canRejectNuova4m =
    summary.company === 'NUOVA 4M SRL' &&
    summary.status === 'IN_ATTESA' &&
    !summary.isFrozen &&
    isNuova4mValidator;
  const canReopenForSeller = canUserReopenDiscountSummaryForSeller(userProfile, summary);
  const canSendBoMessage = canUserManageBackOfficeMessages(userProfile);
  const canApprovePrintable = canUserApprovePrintableDiscountSummary(userProfile, summary);
  const canPrintPdf = canUserPrintCertifiedDiscountSummary(userProfile, summary);
  const canFreeze = canUserFreezeDiscountSummary(userProfile);
  const isOwnerAdmin = isBootstrappedAdminEmail(userProfile.email);
  const isNuova4mCompany = summary.company === 'NUOVA 4M SRL';
  const digitalCertEnabled = isDigitalCertificationEnabledForCompany(summary.company);
  const awaitingNuova4mBoPrintUnlock =
    isNuova4mCompany &&
    summary.status === 'CERTIFICATO' &&
    !summary.isFrozen &&
    summary.printableApprovedByBackOffice !== true;
  const boTeamLabel = getBackOfficeTeamLabel(summary.company);
  const certifierRoleLabel = isNuova4mCompany
    ? 'Resp. Vendite Nuova 4M (M. Parenti)'
    : isPalmucciCommercialSummary
      ? 'Resp. Veicoli Commerciali (A. Alongi / alt. S. Petroni)'
      : isUsatoSummary
        ? 'Certificatore Usato'
        : 'Resp. Vendite Nuovo';
  const usedCertifierFullLabel = isNuova4mCompany
    ? `Maurizio Muffi (${RIEPILOGO_USATO_NUOVA_4M_PRIMARY_CERTIFIER_EMAIL}) o in assenza Massimiliano Parenti (${RIEPILOGO_USATO_NUOVA_4M_BACKUP_CERTIFIER_EMAIL})`
    : `Stefano Palmucci (${RIEPILOGO_USED_PRIMARY_CERTIFIER_EMAIL}) o in alternativa Christian Mendola (${RIEPILOGO_USED_BACKUP_CERTIFIER_EMAIL})`;

  const cashPkgLabelMap = useMemo(
    () => new Map(catalog.cashPackages.map((p) => [p.id, p.label])),
    [catalog.cashPackages]
  );
  const groupLabelMap = useMemo(
    () => new Map(catalog.serviceGroups.map((g) => [g.id, g.label])),
    [catalog.serviceGroups]
  );

  const waRecipient = getRiepilogoWhatsAppRecipient(
    summary.company,
    whatsAppConfig,
    summary.tipoVettura,
    effectiveMarca
  );
  const waSollecitoUrl =
    digitalCertEnabled || (isNuova4mCompany && summary.status === 'IN_ATTESA')
      ? buildRiepilogoWhatsAppUrl(
          summary,
          whatsAppConfig,
          justResubmitted ? 'REINVIO_BO' : 'SOLLECITO'
        )
      : null;
  const waCommercialBackupPetroniUrl =
    digitalCertEnabled &&
    isPalmucciCommercialSummary &&
    whatsAppConfig.palmucciCertifierWhatsappNumber
      ? buildRiepilogoWhatsAppUrl(
          summary,
          whatsAppConfig,
          justResubmitted ? 'REINVIO_BO' : 'SOLLECITO',
          whatsAppConfig.palmucciCertifierWhatsappNumber
        )
      : null;
  const palmucciUsatoSollecito = buildRiepilogoPalmucciUsatoSollecitoUrls(
    summary,
    whatsAppConfig,
    justResubmitted ? 'REINVIO_BO' : 'SOLLECITO'
  );
  const showPalmucciUsatoSollecito =
    digitalCertEnabled &&
    (canEditBO || isOwnerAdmin) &&
    isPalmucciCompany &&
    summary.status === 'IN_ATTESA' &&
    !summary.isFrozen &&
    ((isUsatoSummary && !isPalmucciCommercialSummary && !nuovoSigned) ||
      (requiresUsedCert && !usedSigned));
  const nuova4mUsatoSollecitoUrl = buildRiepilogoNuova4mUsatoSollecitoUrl(
    summary,
    whatsAppConfig,
    justResubmitted ? 'REINVIO_BO' : 'SOLLECITO'
  );
  const showNuova4mUsatoSollecito =
    canEditBO &&
    isNuova4mCompany &&
    summary.status === 'IN_ATTESA' &&
    !summary.isFrozen &&
    requiresUsedCert &&
    !usedSigned;

  const handleValidate = async () => {
    setActionError(null);
    setActionSuccess(null);
    setBusyAction('validate');
    try {
      const res = await validateDiscountSummary(summary, userProfile, certifierNotes);
      setActionSuccess(
        isNuova4mCompany
          ? `Riepilogo Sconti validato e congelato (${res.validationCode}) in Certificate / Validate. Il Back Office Nuova 4M può ora stampare il PDF.`
          : `Riepilogo Sconti validato e congelato (${res.validationCode}) in Certificate / Validate. Documento bloccato in sola lettura e pronto per la stampa PDF.`
      );
      setCertifierNotes('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Errore durante la validazione.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCertify = async () => {
    setActionError(null);
    setActionSuccess(null);
    setBusyAction('certify');
    try {
      const res = await certifyDiscountSummary(summary, userProfile, certifierNotes);
      setActionSuccess(
        res.completed
          ? isNuova4mCompany
            ? `Documento certificato con firma digitale (${res.certificateCode} · ${res.digitalSignatureCode}). Ora il Back Office Nuova 4M può abilitarlo alla stampa PDF.`
            : `Documento certificato con firma digitale (${res.certificateCode} · ${res.digitalSignatureCode}). Ora il Back Office può stampare il PDF ufficiale.`
          : `Firma digitale Resp. Vendite Nuovo apposta (${res.digitalSignatureCode}). In attesa della firma del Referente Usato (${usedCertifierFullLabel}) per completare la certificazione.`
      );
      setCertifierNotes('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Errore durante la certificazione.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleCertifyUsed = async () => {
    setActionError(null);
    setActionSuccess(null);
    setBusyAction('certify_used');
    try {
      const res = await certifyDiscountSummaryUsed(summary, userProfile, usedCertNotes);
      setActionSuccess(
        res.completed
          ? isNuova4mCompany
            ? `Doppia certificazione completata con firma Referente Usato (${res.certificateCode} · ${res.digitalSignatureCode}). Ora il Back Office Nuova 4M può abilitarlo alla stampa PDF.`
            : `Doppia certificazione completata con firma Referente Usato (${res.certificateCode} · ${res.digitalSignatureCode}). Ora il Back Office può stampare il PDF ufficiale.`
          : `Firma digitale Referente Usato apposta (${res.digitalSignatureCode}). In attesa della firma del Resp. Vendite Nuovo (${waRecipient.name}) per completare la certificazione.`
      );
      setUsedCertNotes('');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Errore durante la certificazione lato Usato.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleApprovePrintable = async () => {
    setActionError(null);
    setActionSuccess(null);
    setBusyAction('approve_print');
    try {
      await approveDiscountSummaryPrintableByBackOffice(summary, userProfile);
      setActionSuccess(
        'Documento reso ufficialmente stampabile dal Back Office Nuova 4M. Ora è possibile scaricare e stampare il PDF certificato.'
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Errore durante l’abilitazione alla stampa.'
      );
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
      const targetsText = requiresUsedCert
        ? `Resp. Vendite Nuovo (${waRecipient.name}) e Referente Usato (${usedCertifierFullLabel})`
        : `${certifierRoleLabel} (${waRecipient.name})`;
      setActionSuccess(
        wasInitialBoVerify
          ? `Documento inviato a ${targetsText} per certificazione. La stampa PDF sarà abilitata solo al completamento della certificazione digitale.`
          : `Documento reinviato a ${targetsText} per nuova certificazione. La stampa PDF sarà riabilitata dopo la nuova firma digitale.`
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Errore durante l’invio.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleReopenForSeller = async () => {
    setActionError(null);
    setActionSuccess(null);
    setBusyAction('reopen');
    try {
      await reopenDiscountSummaryForSeller(summary, userProfile);
      setActionSuccess(
        `Riepilogo Sconti riaperto per il venditore ${summary.sellerName}. Se vuoi spiegare cosa sistemare o richiedere documenti, puoi usare il pulsante “Invia Messaggio al Venditore”.`
      );
      setConfirmReopen(false);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Errore durante la riapertura per il venditore.'
      );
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
    const certMeta = buildRiepilogoCertificationPdfMeta(summary);
    if (!canPrintPdf) return;
    if (digitalCertEnabled && !certMeta) return;
    const effectiveCertMeta = digitalCertEnabled ? certMeta : certMeta ?? undefined;
    if (isUsatoSummary) {
      downloadRiepilogoScontiUsatoPdf(data, catalog, effectiveCertMeta);
    } else {
      downloadRiepilogoScontiPdf(data, catalog, effectiveCertMeta);
    }
    setActionSuccess(
      effectiveCertMeta
        ? effectiveCertMeta.usedCertification
          ? `PDF certificato ${effectiveCertMeta.certificateCode} (con doppia firma digitale: ${effectiveCertMeta.certifiedByName} + ${effectiveCertMeta.usedCertification.certifiedByName}) scaricato.`
          : `PDF certificato ${effectiveCertMeta.certificateCode} (con firma digitale di ${effectiveCertMeta.certifiedByName}) scaricato.`
        : `PDF Riepilogo Sconti ${summary.protocollo} scaricato.`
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
      ? isValidatedDoc
        ? 'Validato e Congelato'
        : 'Certificato Ufficiale'
      : summary.status === 'IN_VERIFICA_BO'
        ? `In Verifica ${boTeamLabel}`
        : summary.status === 'RIAPERTO_VENDITORE'
          ? 'Riaperto per Correzione Venditore'
          : summary.status === 'MODIFICATO_BO'
            ? `Modificato ${boTeamLabel} · Da Validare`
            : summary.status === 'RESPINTO'
              ? 'Respinto dal Responsabile'
              : isNuova4mCompany
                ? 'In Attesa Validazione (M. Parenti / BO Nuova 4M)'
                : `In Gestione ${boTeamLabel}`;

  const statusTone =
    summary.status === 'CERTIFICATO'
      ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
      : summary.status === 'IN_VERIFICA_BO'
        ? 'bg-indigo-500/20 text-indigo-200 border-indigo-400/40'
        : summary.status === 'RIAPERTO_VENDITORE'
          ? 'bg-orange-500/25 text-orange-200 border-orange-400/50'
          : summary.status === 'MODIFICATO_BO'
            ? 'bg-amber-500/20 text-amber-200 border-amber-400/40'
            : summary.status === 'RESPINTO'
              ? 'bg-red-500/20 text-red-200 border-red-400/40'
              : 'bg-sky-500/20 text-sky-200 border-sky-400/40';

  return (
    <div className="fixed inset-0 z-50 bg-slate-50 flex flex-col overflow-hidden">
      <div className="w-full h-full flex flex-col overflow-hidden">
        {/* Full-Screen Top Navy Header */}
        <header className="bg-[#0B1F42] text-white px-4 sm:px-8 py-3.5 border-b border-white/10 shrink-0">
          <div className="max-w-7xl mx-auto w-full flex items-center justify-between gap-4">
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
                <h2 className="font-display text-lg sm:text-xl font-extrabold tracking-tight mt-0.5 truncate">
                  {summary.marca} {summary.modello}{' '}
                  <span className="text-sm font-semibold text-slate-300">
                    (
                    {isUsatoSummary
                      ? `Usato${usatoDetails.targa ? ` · ${usatoDetails.targa}` : ''}`
                      : summary.tipoVettura === 'KMZERO'
                        ? 'Km Zero'
                        : 'Vettura Nuova'}{' '}
                    · {summary.tipoPagamento === 'FINANZIATO' ? 'Finanziato' : 'Contanti'})
                  </span>
                </h2>
                <p className="text-xs text-slate-300 mt-0.5 truncate">
                  {(summary.clienteCognome || data.clienteCognome || summary.clienteNome || data.clienteNome) && (
                    <>
                      {isAziendaCliente ? 'Azienda:' : 'Cliente:'}{' '}
                      <strong className="text-white uppercase">
                        {`${summary.clienteCognome ?? data.clienteCognome ?? ''} ${summary.clienteNome ?? data.clienteNome ?? ''}`.trim()}
                      </strong>{' '}
                      {effectiveTipoCliente !== 'PRIVATO' && (
                        <span className="text-sky-200 font-semibold">
                          ({getClientEntityLabel(effectiveTipoCliente)})
                        </span>
                      )}{' '}
                      ·{' '}
                    </>
                  )}
                  Venditore: <strong className="text-white">{summary.sellerName}</strong> · Data
                  contratto: <strong className="text-white">{summary.dataContratto || '—'}</strong> ·
                  Creata il: <strong className="text-white">{formatRiepilogoTimestamp(summary.createdAt)}</strong>
                </p>
              </div>
            </div>
          </div>
        </header>

        {/* Full-Screen Scrollable Content */}
        <div className="flex-1 overflow-y-auto bg-[#F8FAFC] px-4 sm:px-8 py-6 sm:py-8">
          <div
            className={`${
              summary.tipoVettura === 'KMZERO' && totals.hasKmZeroStrisciata
                ? 'max-w-[1620px]'
                : 'max-w-7xl'
            } mx-auto w-full space-y-5`}
          >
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

          {/* Certified / Validated Plate */}
          {summary.status === 'CERTIFICATO' && summary.certificateCode && (
            <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  {isValidatedDoc ? (
                    <CheckCircle2 className="w-5 h-5" />
                  ) : (
                    <Award className="w-5 h-5" />
                  )}
                </div>
                <div className="text-xs text-emerald-950 space-y-1">
                  <div className="font-display font-extrabold text-sm text-emerald-900 uppercase tracking-tight">
                    {isValidatedDoc
                      ? 'Documento Validato e Congelato'
                      : summary.usedCertification
                        ? 'Documento Certificato con Doppia Firma Digitale (Nuovo + Usato)'
                        : 'Documento Certificato con Firma Digitale'}
                  </div>
                  {isValidatedDoc ? (
                    <>
                      <p>
                        <strong>Validato da:</strong>{' '}
                        <strong className="text-[#0B1F42]">{summary.certifiedByName}</strong> (
                        {summary.certifiedByEmail}) il{' '}
                        <strong>{formatRiepilogoTimestamp(summary.certifiedAt)}</strong>
                      </p>
                      <p className="font-mono text-[11px] font-bold text-emerald-800">
                        CODICE VALIDAZIONE: {summary.certificateCode} · STATO: VALIDATO / CONGELATO
                      </p>
                      {summary.certifierNotes && (
                        <p className="text-emerald-900 pt-0.5">
                          <strong>Note Validazione:</strong> {summary.certifierNotes}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <p>
                        <strong>{certifierRoleLabel}:</strong>{' '}
                        <strong className="text-[#0B1F42]">{summary.certifiedByName}</strong> (
                        {summary.certifiedByEmail}) il{' '}
                        <strong>{formatRiepilogoTimestamp(summary.certifiedAt)}</strong>
                      </p>
                      {summary.usedCertification && (
                        <p>
                          <strong>Referente Usato:</strong>{' '}
                          <strong className="text-[#0B1F42]">
                            {summary.usedCertification.certifiedByName}
                          </strong>{' '}
                          ({summary.usedCertification.certifiedByEmail}) il{' '}
                          <strong>
                            {formatRiepilogoTimestamp(summary.usedCertification.certifiedAt)}
                          </strong>
                        </p>
                      )}
                      <p className="font-mono text-[11px] font-bold text-emerald-800">
                        CERTIFICATO: {summary.certificateCode} ·{' '}
                        {isUsatoSummary ? 'FIRMA USATO' : 'FIRMA NUOVO'}:{' '}
                        {summary.digitalSignatureCode}
                        {summary.usedCertification
                          ? ` · FIRMA USATO: ${summary.usedCertification.digitalSignatureCode}`
                          : ''}
                      </p>
                      {summary.certifierNotes && (
                        <p className="text-emerald-900 pt-0.5">
                          <strong>Note {certifierRoleLabel}:</strong> {summary.certifierNotes}
                        </p>
                      )}
                      {summary.usedCertification?.notes && (
                        <p className="text-emerald-900">
                          <strong>Note Ref. Usato:</strong> {summary.usedCertification.notes}
                        </p>
                      )}
                    </>
                  )}
                  <p className="text-emerald-900 pt-0.5 flex items-center gap-1.5 font-semibold">
                    <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span>
                      {canEditBO
                        ? 'Documento archiviato in Certificate / Validate: congelato in sola lettura per i venditori (modificabile o riapribile solo dal Back Office).'
                        : 'Documento validato e congelato in sola lettura (archiviato in Certificate / Validate).'}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {canApprovePrintable && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleApprovePrintable}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B1F42] hover:bg-[#16356B] text-white text-xs font-bold transition-colors cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    {busyAction === 'approve_print' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <FileCheck2 className="w-4 h-4" />
                    )}
                    <span>Rendi Stampabile PDF (BO Nuova 4M)</span>
                  </button>
                )}

                {canPrintPdf ? (
                  <button
                    type="button"
                    onClick={handleDownloadCertifiedPdf}
                    className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors cursor-pointer shadow-sm"
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      {isValidatedDoc ? 'Stampa / Scarica PDF' : 'Stampa / Scarica PDF Certificato'}
                    </span>
                  </button>
                ) : !canApprovePrintable ? (
                  <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-emerald-200 text-[11px] font-semibold text-slate-600">
                    <Lock className="w-3.5 h-3.5 text-slate-500" />
                    <span>
                      {summary.isFrozen
                        ? 'Stampa bloccata (pratica congelata)'
                        : awaitingNuova4mBoPrintUnlock
                          ? 'In attesa abilitazione stampa dal Back Office Nuova 4M'
                          : 'Sola lettura · Stampa PDF riservata al Back Office'}
                    </span>
                  </div>
                ) : null}
              </div>
            </div>
          )}

          {/* Dual Certification Progress Banner (when Valued Trade-In requires both Nuovo & Usato signatures) */}
          {requiresUsedCert && summary.status === 'IN_ATTESA' && (
            <div className="bg-white border-2 border-indigo-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-indigo-800">
                  <ShieldCheck className="w-4 h-4" />
                  <span>Doppia Certificazione Obbligatoria (Usato di Valore)</span>
                </div>
                <span className="text-[11px] font-bold text-slate-500">
                  {[nuovoSigned, usedSigned].filter(Boolean).length} / 2 firme apposte
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div
                  className={`rounded-xl border p-3 ${
                    nuovoSigned
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="font-bold flex items-center justify-between gap-2">
                    <span>1. Resp. Vendite Nuovo</span>
                    <span
                      className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded ${
                        nuovoSigned
                          ? 'bg-emerald-600 text-white'
                          : 'bg-sky-100 text-sky-800'
                      }`}
                    >
                      {nuovoSigned ? 'Firmato' : 'In Attesa'}
                    </span>
                  </div>
                  {nuovoSigned ? (
                    <div className="text-[11px] mt-1">
                      <strong>{summary.certifiedByName}</strong> ·{' '}
                      {formatRiepilogoTimestamp(summary.certifiedAt)}
                      <div className="font-mono text-[10px] text-emerald-800 mt-0.5">
                        SIG: {summary.digitalSignatureCode}
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-500 mt-1">
                      In attesa di {waRecipient.name}
                    </div>
                  )}
                </div>

                <div
                  className={`rounded-xl border p-3 ${
                    usedSigned
                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="font-bold flex items-center justify-between gap-2">
                    <span>2. Referente Usato</span>
                    <span
                      className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded ${
                        usedSigned
                          ? 'bg-emerald-600 text-white'
                          : 'bg-sky-100 text-sky-800'
                      }`}
                    >
                      {usedSigned ? 'Firmato' : 'In Attesa'}
                    </span>
                  </div>
                  {usedSigned && summary.usedCertification ? (
                    <div className="text-[11px] mt-1">
                      <strong>{summary.usedCertification.certifiedByName}</strong> ·{' '}
                      {formatRiepilogoTimestamp(summary.usedCertification.certifiedAt)}
                      <div className="font-mono text-[10px] text-emerald-800 mt-0.5">
                        SIG: {summary.usedCertification.digitalSignatureCode}
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-500 mt-1">
                      In attesa di {usedCertifierFullLabel}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Reopened for Seller Correction Banner */}
          {summary.status === 'RIAPERTO_VENDITORE' && summary.reopenRequest && (
            <div className="bg-orange-50 border-2 border-orange-400 rounded-xl p-4 space-y-1.5 text-xs text-orange-950">
              <div className="font-display font-extrabold text-sm text-orange-900 flex items-center gap-2">
                <RotateCcw className="w-4 h-4 text-orange-700" />
                <span>Pratica Riaperta per Correzione dal Venditore ({summary.sellerName})</span>
              </div>
              <p className="text-[11px] text-orange-800">
                Riaperto da <strong>{summary.reopenRequest.reopenedByName}</strong> il{' '}
                <strong>{formatRiepilogoTimestamp(summary.reopenRequest.reopenedAt)}</strong>
              </p>
              {summary.reopenRequest.note && (
                <div className="bg-white border border-orange-200 rounded-lg px-3 py-2 font-semibold text-slate-900">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-orange-700 block mb-0.5">
                    Nota collegata alla riapertura:
                  </span>
                  {summary.reopenRequest.note}
                </div>
              )}
            </div>
          )}

          {/* Nuova 4M Waiting Validation Banner (Seller -> Massimiliano Parenti / Back Office Nuova 4M) */}
          {isNuova4mCompany && summary.status === 'IN_ATTESA' && !summary.isFrozen && (
            <div className="bg-sky-50 border-2 border-sky-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-sky-700 shrink-0 mt-0.5" />
                <div className="text-xs text-sky-950 space-y-1">
                  <div className="font-display font-extrabold text-sm text-sky-900">
                    In Attesa di Validazione · Nuova 4M S.r.l.
                  </div>
                  <p>
                    Inviata dal venditore <strong>{summary.sellerName}</strong> al responsabile{' '}
                    <strong>Massimiliano Parenti</strong> per controllo e validazione (validabile
                    anche dal <strong>Back Office Nuova 4M</strong>). Dopo la validazione il
                    documento passerà in <strong>Certificate / Validate</strong> e il Back Office
                    Nuova 4M potrà stampare il PDF.
                  </p>
                </div>
              </div>
              {(canEditBO || canValidate) && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {canEditBO && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => onRequestBackOfficeEdit(summary)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#0B1F42] hover:bg-[#16356B] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Edit3 className="w-4 h-4" />
                      <span>Modifica</span>
                    </button>
                  )}
                  {canValidate && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleValidate}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors cursor-pointer shrink-0 shadow-sm disabled:opacity-50"
                    >
                      {busyAction === 'validate' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      <span>
                        {isStrictBoUser ? 'Valida e Congela Riepilogo Sconti' : 'Valida Riepilogo Sconti'}
                      </span>
                    </button>
                  )}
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
                    <strong>{boTeamLabel}</strong> può controllarla, modificarla, riaprirla per il
                    venditore e, una volta verificata, <strong>validarla e congelarla</strong> per
                    archiviarla in <strong>Certificate / Validate</strong>.
                  </p>
                  {summary.reopenRequest?.note && (
                    <p className="text-[11px] text-indigo-900 bg-white/80 border border-indigo-200 rounded-lg px-2.5 py-1.5 mt-1">
                      <strong>Precedente richiesta correzione BO:</strong>{' '}
                      {summary.reopenRequest.note} (corretta e reinviata dal venditore)
                    </p>
                  )}
                </div>
              </div>

              {(canEditBO || canValidate || canPrintPdf) && !summary.isFrozen && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {canEditBO && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => onRequestBackOfficeEdit(summary)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#0B1F42] hover:bg-[#16356B] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Edit3 className="w-4 h-4" />
                      <span>Modifica</span>
                    </button>
                  )}
                  {canValidate && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleValidate}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors cursor-pointer shadow-sm disabled:opacity-50"
                    >
                      {busyAction === 'validate' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      <span>Valida e Congela</span>
                    </button>
                  )}
                  {canPrintPdf && (
                    <button
                      type="button"
                      onClick={handleDownloadCertifiedPdf}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>PDF</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Back Office Modification Banner */}
          {summary.status === 'MODIFICATO_BO' && (
            <div className="bg-amber-50 border-2 border-amber-400 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div className="text-xs text-amber-950 space-y-1">
                  <div className="font-display font-extrabold text-sm text-amber-900">
                    Documento modificato da {summary.lastModifiedByBackOfficeName || boTeamLabel} — In Attesa di Validazione
                  </div>
                  <p>
                    Modificato da{' '}
                    <strong>{summary.lastModifiedByBackOfficeName || boTeamLabel}</strong> il{' '}
                    <strong>{formatRiepilogoTimestamp(summary.lastModifiedByBackOfficeAt)}</strong>.{' '}
                    {isNuova4mCompany
                      ? 'Valida e congela la versione aggiornata per abilitare la stampa PDF al Back Office Nuova 4M.'
                      : 'Dopo il controllo finale, premi “Valida e Congela” per spostarlo in Certificate / Validate.'}
                  </p>
                  {summary.backOfficeEditNotes && (
                    <p className="font-semibold">Nota modifica: {summary.backOfficeEditNotes}</p>
                  )}
                </div>
              </div>

              {!summary.isFrozen && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {canEditBO && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => onRequestBackOfficeEdit(summary)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#0B1F42] hover:bg-[#16356B] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Edit3 className="w-4 h-4" />
                      <span>Modifica</span>
                    </button>
                  )}
                  {canValidate && (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleValidate}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors cursor-pointer shrink-0 shadow-sm disabled:opacity-50"
                    >
                      {busyAction === 'validate' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      <span>Valida e Congela</span>
                    </button>
                  )}
                  {canPrintPdf && (
                    <button
                      type="button"
                      onClick={handleDownloadCertifiedPdf}
                      className="inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-xl border border-emerald-300 bg-white hover:bg-emerald-50 text-emerald-800 text-xs font-bold transition-colors cursor-pointer shrink-0"
                    >
                      <Download className="w-4 h-4" />
                      <span>Stampa / Scarica PDF</span>
                    </button>
                  )}
                </div>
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

          {isUsatoSummary && usatoTotals ? (
            <>
              {/* USATO KPI Strip */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Totale Prezzo di Vendita
                  </div>
                  <div className="font-mono tabular-nums text-2xl font-extrabold text-[#0B1F42] mt-1">
                    {formatEuro(usatoTotals.totalePrezzoVendita)}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Pattuito ({formatEuro(usatoDetails.prezzoPattuito)}) + Permuta (
                    {formatEuro(usatoDetails.usatoResoPermuta)})
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Margine Lordo Vettura
                  </div>
                  <div
                    className={`font-mono tabular-nums text-2xl font-extrabold mt-1 ${
                      usatoTotals.margineLordoVettura >= 0 ? 'text-emerald-700' : 'text-[#B00014]'
                    }`}
                  >
                    {usatoTotals.margineLordoVettura < 0 ? '-' : ''}
                    {formatEuro(Math.abs(usatoTotals.margineLordoVettura))}
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Costi totali vettura: {formatEuro(usatoTotals.totaleCostiVettura)}
                  </div>
                </div>
                <div className="bg-[#0B1F42] text-white rounded-xl p-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                    Margine Totale Netto
                  </div>
                  <div
                    className={`font-mono tabular-nums text-2xl font-extrabold mt-1 ${
                      usatoTotals.margineTotaleNetto >= 0 ? 'text-emerald-300' : 'text-red-300'
                    }`}
                  >
                    {usatoTotals.margineTotaleNetto < 0 ? '-' : ''}
                    {formatEuro(Math.abs(usatoTotals.margineTotaleNetto))}
                  </div>
                  <div className="text-[11px] text-slate-300 mt-0.5">
                    Vettura + Servizi ({formatEuro(usatoTotals.margineServiziAggiuntivi)}) + Fin. (
                    {formatEuro(usatoTotals.utileFinanziamento)})
                  </div>
                </div>
              </div>

              {/* USATO Cliente & Vettura */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#0B1F42] border-b border-slate-100 pb-2">
                  <Building2 className="w-4 h-4 text-[#B00014]" />
                  <span>Identificazione Cliente e Vettura Usata</span>
                </div>
                <dl className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2.5 text-xs">
                  <div>
                    <dt className="text-slate-500 font-semibold">
                      {isAziendaCliente ? 'Ragione Sociale' : 'Cliente'}{' '}
                      <span className="text-[10px] font-bold text-slate-400">
                        ({getClientEntityLabel(effectiveTipoCliente)})
                      </span>
                    </dt>
                    <dd className="font-bold text-[#0B1F42] uppercase">
                      {`${summary.clienteCognome ?? data.clienteCognome ?? ''} ${summary.clienteNome ?? data.clienteNome ?? ''}`.trim() ||
                        '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Marca / Modello</dt>
                    <dd className="font-bold text-slate-900">
                      {data.marca || '—'} {data.modello || ''}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Targa</dt>
                    <dd className="font-mono font-bold text-[#0B1F42] uppercase">
                      {usatoDetails.targa || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Immatricolazione</dt>
                    <dd className="font-mono font-semibold text-slate-800">
                      {usatoDetails.dataImmatricolazione || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Tipo Usato</dt>
                    <dd className="font-bold text-slate-900 uppercase">
                      {usatoDetails.tipoUsato || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Chilometri</dt>
                    <dd className="font-mono font-semibold text-slate-800">
                      {usatoDetails.kmAttuali > 0
                        ? `${usatoDetails.kmAttuali.toLocaleString('it-IT')} km`
                        : '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Telaio (VIN)</dt>
                    <dd className="font-mono font-semibold text-slate-800">{data.telaio || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 font-semibold">Sconto Push (Figurativo)</dt>
                    <dd className="font-mono font-semibold text-slate-700">
                      {formatEuro(usatoTotals.scontoPushFigurativo)}
                    </dd>
                  </div>
                </dl>
              </div>

              {/* USATO Costi & Marginalità Table */}
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                  <span className="font-extrabold uppercase tracking-wider text-[#0B1F42]">
                    Riepilogo Costi e Marginalità di Vendita
                  </span>
                  <span className="font-mono font-bold text-slate-600">
                    Costi Totali: {formatEuro(usatoTotals.totaleCostiVettura)}
                  </span>
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {(
                    [
                      ['prezzo_pattuito', 'Prezzo Pattuito (al netto permuta)', usatoDetails.prezzoPattuito, usatoDetails.prezzoPattuitoDesc, false],
                      ['usato_permuta', 'Usato Reso in Permuta', usatoDetails.usatoResoPermuta, usatoDetails.usatoResoPermutaDesc, false],
                      ['totale_vendita', 'TOTALE PREZZO DI VENDITA', usatoTotals.totalePrezzoVendita, '', true],
                      ...(
                        [
                          ['volture', 'Volture', usatoDetails.volture, usatoDetails.voltureDesc, false],
                          ['ripristino_carrozzeria', 'Ripristino Carrozzeria', usatoDetails.ripristinoCarrozzeria, usatoDetails.ripristinoCarrozzeriaDesc, false],
                          ['ripristino_officina', 'Ripristino Officina', usatoDetails.ripristinoOfficina, usatoDetails.ripristinoOfficinaDesc, false],
                          ['revisione', 'Revisione', usatoDetails.revisione, usatoDetails.revisioneDesc, false],
                          ['kit_preconsegna', 'Kit Preconsegna', usatoDetails.kitPreconsegna, usatoDetails.kitPreconsegnaDesc, false],
                          ['spese_trasporto', 'Spese Trasporto', usatoDetails.speseTrasporto, usatoDetails.speseTrasportoDesc, false],
                          ...usatoAltreSpese.map(
                            (item, idx): [string, string, number, string, boolean] => [
                              `altre_spese_${item.id || idx}`,
                              usatoAltreSpese.length > 1
                                ? `Altre Spese Varie #${idx + 1}`
                                : 'Altre Spese Varie',
                              item.importo,
                              item.descrizione,
                              false,
                            ]
                          ),
                          ['minivolture', 'Minivolture / Rottamazione', usatoDetails.minivoltureRottamazione, usatoDetails.minivoltureRottamazioneDesc, false],
                          ['costo_acquisto', 'Costo Acquisto Vettura Venduta', usatoDetails.costoAcquistoVettura, usatoDetails.costoAcquistoVetturaDesc, false],
                        ] as Array<[string, string, number, string, boolean]>
                      ).filter(([, , val, desc]) => (Number(val) || 0) > 0 || String(desc || '').trim() !== ''),
                      ...(data.hasMediazione
                        ? ([
                            [
                              'mediazione',
                              'Mediazione',
                              usatoTotals.costoMediazione,
                              `Salonista: ${(data.mediazioneNomeSalonista || '').trim() || 'Non indicato'}`,
                              false,
                            ],
                          ] as Array<[string, string, number, string, boolean]>)
                        : []),
                      ...(data.hasPresentazione
                        ? ([
                            [
                              'presentazione',
                              'Presentazione (Costo Automatico)',
                              usatoTotals.costoPresentazione,
                              `Presentatore: ${(data.presentazioneNome || '').trim() || 'Non indicato'}`,
                              false,
                            ],
                          ] as Array<[string, string, number, string, boolean]>)
                        : []),
                    ] as Array<[string, string, number, string, boolean]>
                  ).map(([rowKey, lbl, val, desc, isSub]) => (
                    <div
                      key={rowKey}
                      className={`px-4 py-2 grid grid-cols-12 gap-2 items-center ${
                        isSub ? 'bg-blue-50/70 font-bold text-[#0B1F42]' : ''
                      }`}
                    >
                      <div className="col-span-5 text-slate-800">{lbl}</div>
                      <div className="col-span-3 text-right font-mono font-bold text-slate-900">
                        {formatEuro(Number(val) || 0)}
                      </div>
                      <div className="col-span-4 text-[11px] text-slate-500 truncate">
                        {desc || ''}
                      </div>
                    </div>
                  ))}
                  <div className="px-4 py-2.5 bg-emerald-50/80 grid grid-cols-12 gap-2 items-center font-extrabold">
                    <div className="col-span-5 text-[#0B1F42]">MARGINE LORDO VETTURA</div>
                    <div
                      className={`col-span-3 text-right font-mono ${
                        usatoTotals.margineLordoVettura >= 0 ? 'text-emerald-700' : 'text-[#B00014]'
                      }`}
                    >
                      {usatoTotals.margineLordoVettura < 0 ? '-' : ''}
                      {formatEuro(Math.abs(usatoTotals.margineLordoVettura))}
                    </div>
                    <div className="col-span-4 text-[11px] font-medium text-slate-600">
                      Vendita − Costi Totali
                    </div>
                  </div>
                </div>
              </div>

              {/* USATO Servizi Aggiuntivi */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2 text-xs">
                  <span className="font-extrabold uppercase tracking-wider text-[#0B1F42]">
                    Servizi Aggiuntivi
                  </span>
                  <span className="font-mono font-extrabold text-emerald-700">
                    Margine: {formatEuro(usatoTotals.margineServiziAggiuntivi)}
                  </span>
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  {/* Estensione Garanzia */}
                  {(() => {
                    const row = usatoDetails.estensioneGaranzia;
                    const rowMargin = row.attivo ? row.vendita - row.costo : 0;
                    return (
                      <div className="py-2 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-slate-900">Estensione Garanzia</span>
                          {row.attivo ? (
                            <span className="ml-2 text-slate-600">
                              {row.tipo || 'Attivo'} · {row.modalita}
                              {row.durataMesi ? ` · ${row.durataMesi}m` : ''}
                            </span>
                          ) : (
                            <span className="ml-2 text-slate-400 italic">Non previsto</span>
                          )}
                        </div>
                        {row.attivo && (
                          <div className="font-mono text-[11px] text-slate-700">
                            Costo {formatEuro(row.costo)} · Vend. {formatEuro(row.vendita)} ·{' '}
                            <strong
                              className={rowMargin >= 0 ? 'text-emerald-700' : 'text-[#B00014]'}
                            >
                              Marg. {rowMargin < 0 ? '-' : ''}
                              {formatEuro(Math.abs(rowMargin))}
                            </strong>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Polizze Assicurative a Pacchetti */}
                  {usatoPolicies.length === 0 ? (
                    <div className="py-2 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-slate-900">
                          Polizze Assicurative a Pacchetti
                        </span>
                        <span className="ml-2 text-slate-400 italic">Non previste</span>
                      </div>
                    </div>
                  ) : (
                    usatoPolicies.map((pol, idx) => {
                      const rowMargin = computeUsatoPolicyMargin(pol);
                      const isFlexy = pol.pacchetto.toUpperCase().includes('FLEXY');
                      return (
                        <div
                          key={pol.id || idx}
                          className="py-2 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div>
                            <span className="font-bold text-slate-900">
                              Polizza Pacchetto{usatoPolicies.length > 1 ? ` #${idx + 1}` : ''}
                            </span>
                            <span className="ml-2 text-slate-600">
                              {pol.pacchetto || 'Attiva'}
                              {pol.durataMesi ? ` · ${pol.durataMesi}m` : ''}
                              {isFlexy ? ' · (Canone mensile)' : ''}
                            </span>
                          </div>
                          <div className="font-mono text-[11px] text-slate-700">
                            {isFlexy ? 'Canone Costo ' : 'Costo '}
                            {formatEuro(pol.costo)} · {isFlexy ? 'Canone Vend. ' : 'Vend. '}
                            {formatEuro(pol.vendita)} ·{' '}
                            <strong
                              className={rowMargin >= 0 ? 'text-emerald-700' : 'text-[#B00014]'}
                            >
                              Marg. {rowMargin < 0 ? '-' : ''}
                              {formatEuro(Math.abs(rowMargin))}
                            </strong>
                            <span className="ml-1 font-sans text-[10px] text-slate-500">
                              (+45% costo)
                            </span>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* USATO Finanziamento (when FINANZIATO) */}
              {data.tipoPagamento === 'FINANZIATO' && (
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="font-extrabold uppercase tracking-wider text-[#0B1F42]">
                      Riepilogo Finanziamento
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500">
                      Pagamento Rateale
                    </span>
                  </div>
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
                      <div className="text-[10px] font-bold text-slate-500">VAL. FINANZIATO</div>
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
                    <div className="bg-emerald-50 rounded-lg p-2.5">
                      <div className="text-[10px] font-bold text-emerald-700">UTILE FIN.</div>
                      <div className="font-mono font-bold text-emerald-800 mt-0.5">
                        {formatEuro(data.finUtile)}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          ) : (
            <div
              className={
                summary.tipoVettura === 'KMZERO' && totals.hasKmZeroStrisciata
                  ? 'grid grid-cols-1 xl:grid-cols-[340px_minmax(0,1fr)] gap-5 items-start'
                  : 'space-y-5'
              }
            >
              {/* LEFT SIDE: Strisciata di Controllo KM Zero (se compilata) */}
              {summary.tipoVettura === 'KMZERO' && totals.hasKmZeroStrisciata && (
                <aside className="xl:sticky xl:top-0">
                  <div className="bg-white border-2 border-[#0B1F42]/20 rounded-xl overflow-hidden shadow-xs">
                    <div className="px-3.5 py-2.5 bg-[#0B1F42] text-white space-y-1.5">
                      <div className="text-xs font-extrabold uppercase tracking-wider">
                        Strisciata di Controllo KM Zero
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[10px] font-bold ${
                          totals.strisciataQuadraConDelta
                            ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                            : 'bg-red-500/25 text-red-100 border border-red-400/40'
                        }`}
                      >
                        {totals.strisciataQuadraConDelta ? (
                          <CheckCircle2 className="w-3 h-3 shrink-0" />
                        ) : (
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                        )}
                        <span>
                          {totals.strisciataQuadraConDelta
                            ? 'Verifica OK · Uguale al Delta'
                            : `Scostamento: ${
                                totals.scostamentoStrisciataDelta > 0 ? '+' : '-'
                              }${formatEuro(Math.abs(totals.scostamentoStrisciataDelta))}`}
                        </span>
                      </span>
                    </div>

                    <div className="p-3 space-y-1.5 text-xs">
                      {/* Auto row: Prezzo auto km zero */}
                      <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-blue-50/90 border border-blue-200">
                        <div className="min-w-0">
                          <div className="font-extrabold text-[#0B1F42] leading-tight">
                            Prezzo Auto KM Zero
                          </div>
                          <div className="text-[10px] font-semibold text-blue-800/80">
                            Automatico = Prezzo KM0
                          </div>
                        </div>
                        <span className="font-mono tabular-nums font-extrabold text-[#0B1F42] shrink-0">
                          {formatEuro(totals.prezzoKmZero)}
                        </span>
                      </div>

                      {/* Compiled rows */}
                      {getPopulatedKmZeroStrisciataRows(data.kmZeroStrisciata).map((row) => {
                        const isNeg = isKmZeroStrisciataNegative(row.tipo);
                        const mag = Math.abs(Number(row.importo) || 0);
                        return (
                          <div
                            key={row.id}
                            className={`flex items-start justify-between gap-2 px-2.5 py-1.5 rounded-lg border ${
                              isNeg
                                ? 'bg-red-50/60 border-red-200 text-[#B00014]'
                                : 'bg-slate-50/70 border-slate-200 text-slate-800'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-bold leading-snug">
                                {getKmZeroStrisciataLabel(row.tipo)}
                              </div>
                              {row.descrizione.trim() && (
                                <div
                                  className={`text-[10px] leading-snug mt-0.5 ${
                                    isNeg ? 'text-red-800' : 'text-slate-500'
                                  }`}
                                >
                                  {row.descrizione.trim()}
                                </div>
                              )}
                            </div>
                            <span
                              className={`font-mono tabular-nums font-extrabold shrink-0 ${
                                isNeg ? 'text-[#B00014]' : 'text-slate-900'
                              }`}
                            >
                              {isNeg ? `- ${formatEuro(mag)}` : `+ ${formatEuro(mag)}`}
                            </span>
                          </div>
                        );
                      })}

                      {/* Subtotal: Totale Voci Strisciata */}
                      <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-slate-100/90 border border-slate-200 text-[#0B1F42]">
                        <span className="font-extrabold uppercase tracking-wide text-[10px]">
                          Totale Voci Strisciata
                        </span>
                        <span className="font-mono tabular-nums font-extrabold shrink-0">
                          {formatEuro(totals.totaleStrisciataKmZero)}
                        </span>
                      </div>

                      {/* Fixed last row: Prezzo Pattuito */}
                      <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-amber-50/90 border border-amber-300 text-[#0B1F42]">
                        <div className="min-w-0">
                          <div className="font-extrabold leading-tight">Prezzo Pattuito</div>
                          <div className="text-[10px] font-semibold text-amber-900">
                            Importo richiesto al cliente
                          </div>
                        </div>
                        <span className="font-mono tabular-nums font-extrabold text-amber-950 shrink-0">
                          − {formatEuro(totals.prezzoPattuitoStrisciataKmZero)}
                        </span>
                      </div>

                      {/* Compact Verification Footer */}
                      <div
                        className={`mt-2 rounded-xl p-2.5 border space-y-1.5 ${
                          totals.strisciataQuadraConDelta
                            ? 'bg-emerald-50/80 border-emerald-200'
                            : 'bg-red-50/80 border-red-200'
                        }`}
                      >
                        <div className="grid grid-cols-2 gap-2">
                          <div className="bg-white/90 rounded-lg px-2 py-1.5 border border-slate-200/80">
                            <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                              Delta Strisciata
                            </div>
                            <div className="font-mono tabular-nums text-xs font-extrabold text-[#0B1F42]">
                              {totals.deltaStrisciataKmZero > 0.005
                                ? `+${formatEuro(totals.deltaStrisciataKmZero)}`
                                : totals.deltaStrisciataKmZero < -0.005
                                  ? `-${formatEuro(Math.abs(totals.deltaStrisciataKmZero))}`
                                  : formatEuro(0)}
                            </div>
                          </div>
                          <div className="bg-white/90 rounded-lg px-2 py-1.5 border border-slate-200/80">
                            <div className="text-[9px] font-bold uppercase tracking-wider text-slate-500">
                              Delta Contratto
                            </div>
                            <div className={`font-mono tabular-nums text-xs font-extrabold ${deltaColor}`}>
                              {totals.delta > 0.005
                                ? `+${formatEuro(totals.delta)}`
                                : totals.delta < -0.005
                                  ? `-${formatEuro(Math.abs(totals.delta))}`
                                  : formatEuro(0)}
                            </div>
                          </div>
                        </div>
                        <div
                          className={`text-[11px] font-extrabold text-center pt-0.5 ${
                            totals.strisciataQuadraConDelta ? 'text-emerald-700' : 'text-[#B00014]'
                          }`}
                        >
                          {totals.strisciataQuadraConDelta
                            ? 'Quadratura Esatta (= Delta)'
                            : `Scostamento: ${
                                totals.scostamentoStrisciataDelta > 0 ? '+' : '-'
                              }${formatEuro(Math.abs(totals.scostamentoStrisciataDelta))}`}
                        </div>
                      </div>
                    </div>
                  </div>
                </aside>
              )}

              {/* MAIN CONTENT COLUMN */}
              <div className="space-y-5 min-w-0">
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
                    {summary.tipoVettura === 'KMZERO'
                      ? 'Usato + Sconto Km0 + Sconti Conc.'
                      : 'Usato + Sconti + Incentivi'}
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
                    {totals.costoMediazione > 0 || totals.costoPresentazione > 0
                      ? 'DELTA (+ Med./Pres.)'
                      : 'DELTA (Effettivo − Teorico)'}
                  </div>
                  <div className={`font-mono tabular-nums text-2xl font-extrabold mt-1 ${deltaColor}`}>
                    {totals.delta > 0.005
                      ? `+${formatEuro(totals.delta)}`
                      : totals.delta < -0.005
                        ? `-${formatEuro(Math.abs(totals.delta))}`
                        : formatEuro(0)}
                  </div>
                  {(totals.costoMediazione > 0 || totals.costoPresentazione > 0) && (
                    <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                      Base{' '}
                      {totals.deltaBase > 0.005
                        ? `+${formatEuro(totals.deltaBase)}`
                        : totals.deltaBase < -0.005
                          ? `-${formatEuro(Math.abs(totals.deltaBase))}`
                          : formatEuro(0)}{' '}
                      + Med./Pres. {formatEuro(totals.costoMediazione + totals.costoPresentazione)}
                    </div>
                  )}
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
                    {isAziendaCliente ? (
                      <div className="col-span-2">
                        <dt className="text-slate-500 font-semibold">
                          Ragione Sociale{' '}
                          <span className="text-[10px] font-bold text-slate-400">(Azienda)</span>
                        </dt>
                        <dd className="font-bold text-[#0B1F42] uppercase">
                          {(summary.clienteCognome ?? data.clienteCognome) || '—'}
                        </dd>
                      </div>
                    ) : (
                      <>
                        <div>
                          <dt className="text-slate-500 font-semibold">
                            Cognome Cliente{' '}
                            {effectiveTipoCliente === 'DITTA_INDIVIDUALE' && (
                              <span className="text-[10px] font-bold text-slate-400">
                                (Ditta Ind.)
                              </span>
                            )}
                          </dt>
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
                      </>
                    )}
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
                      <div className="col-span-2 space-y-1.5 pt-1 border-t border-slate-100">
                        <div className="flex items-center justify-between gap-2">
                          <dt className="text-slate-500 font-semibold">Listino / Sconto Km0</dt>
                          <dd className="font-mono font-bold text-[#0B1F42]">
                            {formatEuro(data.listinoKmZero)} − {formatEuro(data.scontoKmZero)}
                          </dd>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                          <dt className="text-[#0B1F42] font-extrabold uppercase tracking-wide text-[11px]">
                            Prezzo KM Zero
                          </dt>
                          <dd className="font-mono font-extrabold text-[#0B1F42]">
                            {formatEuro(totals.prezzoKmZero)}
                          </dd>
                        </div>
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

              {/* Sconti Concessionaria (& Incentivi Casa Madre solo NUOVA) */}
              <div
                className={`grid grid-cols-1 ${
                  summary.tipoVettura === 'KMZERO' ? '' : 'lg:grid-cols-2'
                } gap-4`}
              >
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
                    {summary.tipoVettura !== 'KMZERO' && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-700 font-semibold">
                          Sconto Standard ({(data.percScontoStandard || 0).toFixed(1).replace('.', ',')}%)
                          {data.codiceScontoConcessionaria && (
                            <span className="ml-1.5 font-mono text-[11px] font-bold text-[#0B1F42]">
                              · Cod. {data.codiceScontoConcessionaria}
                            </span>
                          )}
                        </span>
                        <span className="font-mono font-bold text-slate-900">
                          {formatEuro(totals.valoreScontoStandard)}
                        </span>
                      </div>
                    )}
                    {summary.tipoVettura === 'KMZERO' &&
                    data.scontiExtra.filter((s) => s.descrizione.trim() || s.importo > 0).length ===
                      0 ? (
                      <p className="text-slate-400 italic">
                        Nessuno sconto concessionaria inserito.
                      </p>
                    ) : (
                      data.scontiExtra
                        .filter((s) => s.descrizione.trim() || s.importo > 0)
                        .map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between text-slate-600"
                          >
                            <span>{item.descrizione || 'Sconto Extra'}</span>
                            <span className="font-mono font-bold text-slate-900">
                              {formatEuro(item.importo)}
                            </span>
                          </div>
                        ))
                    )}
                  </div>
                </div>

                {summary.tipoVettura !== 'KMZERO' && (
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
                      {data.incentivi.filter(
                        (i) => i.descrizione.trim() || i.codice.trim() || i.importo > 0
                      ).length === 0 ? (
                        <p className="text-slate-400 italic">Nessun incentivo inserito.</p>
                      ) : (
                        data.incentivi
                          .filter((i) => i.descrizione.trim() || i.codice.trim() || i.importo > 0)
                          .map((item) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between text-slate-700"
                            >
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
                )}
              </div>

              {(data.hasMediazione || data.hasPresentazione) && (
                <div className="bg-amber-50/75 border border-amber-200 rounded-xl p-4 space-y-2">
                  <div className="flex items-center justify-between border-b border-amber-200/80 pb-2 text-xs">
                    <span className="font-extrabold uppercase tracking-wider text-amber-950">
                      Mediazione &amp; Presentazione (sommati al DELTA)
                    </span>
                    <span className="font-mono font-extrabold text-amber-900">
                      + {formatEuro(totals.costoMediazione + totals.costoPresentazione)}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-xs">
                    {data.hasMediazione && (
                      <div className="bg-white border border-amber-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-bold text-amber-900">Mediazione</div>
                          <div className="text-slate-700 font-semibold">
                            Salonista: {(data.mediazioneNomeSalonista || '').trim() || 'Non indicato'}
                          </div>
                        </div>
                        <span className="font-mono font-extrabold text-[#0B1F42]">
                          {formatEuro(totals.costoMediazione)}
                        </span>
                      </div>
                    )}
                    {data.hasPresentazione && (
                      <div className="bg-white border border-amber-200 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                        <div>
                          <div className="text-[11px] font-bold text-amber-900">
                            Presentazione (Costo Automatico)
                          </div>
                          <div className="text-slate-700 font-semibold">
                            Presentatore: {(data.presentazioneNome || '').trim() || 'Non indicato'}
                          </div>
                        </div>
                        <span className="font-mono font-extrabold text-[#0B1F42]">
                          {formatEuro(totals.costoPresentazione)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Sviluppo Finanziamenti e Noleggi (when FINANZIATO) */}
              {data.tipoPagamento === 'FINANZIATO' && (
                <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42] border-b border-slate-100 pb-2">
                    Sviluppo Finanziamenti e Noleggi
                  </div>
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
                </div>
              )}

              {/* Servizi Opzionali, Mopar, Nostra Officina & Polizze Assicurative a Pacchetti (CONTANTI e RATEALE/LEASING) */}
              <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                    Servizi Opzionali, Mopar, Nostra Officina &amp; Polizze a Pacchetti
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {data.tipoPagamento === 'CONTANTI'
                      ? 'Pagamento Contanti'
                      : 'Vendita Rateale / Leasing / Noleggio'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div className="bg-slate-50 rounded-lg p-3">
                    <div className="text-[11px] font-bold text-slate-500">Servizi Mopar</div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      {data.moparDescrizione || '—'} {data.moparDurataMesi ? `(${data.moparDurataMesi}m)` : ''}
                    </div>
                    <div className="font-mono font-bold text-[#0B1F42] mt-1">
                      {formatEuro(data.moparImporto || 0)}
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-3">
                    <div className="text-[11px] font-bold text-slate-500">Ns. Officina</div>
                    <div className="font-semibold text-slate-900 mt-0.5">
                      {data.officinaDescrizione || '—'}{' '}
                      {data.officinaDurataMesi ? `(${data.officinaDurataMesi}m)` : ''}
                    </div>
                    <div className="font-mono font-bold text-[#0B1F42] mt-1">
                      {formatEuro(data.officinaImporto || 0)}
                    </div>
                  </div>
                  <div className="bg-slate-50 rounded-lg p-3">
                    <div className="text-[11px] font-bold text-slate-500">Polizze a Pacchetti / Flexy</div>
                    <div className="space-y-1 mt-0.5">
                      {(data.polizzeInsidea || []).filter((p) => p.pacchetto || p.importo > 0).length ===
                      0 ? (
                        <div className="text-slate-400 italic">Nessuna polizza inserita</div>
                      ) : (
                        (data.polizzeInsidea || [])
                          .filter((p) => p.pacchetto || p.importo > 0)
                          .map((p) => (
                            <div key={p.id} className="flex justify-between gap-2">
                              <span className="truncate font-semibold text-slate-800">
                                {cashPkgLabelMap.get(p.pacchetto) || p.pacchetto || 'Polizza'}{' '}
                                {p.durataMesi ? `(${p.durataMesi}m)` : ''}
                              </span>
                              <span className="font-mono font-bold">{formatEuro(p.importo)}</span>
                            </div>
                          ))
                      )}
                      <div className="text-[11px] font-bold text-emerald-700 pt-1">
                        1° Canone Flexy Omaggio: {data.flexyPrimoCanoneOmaggio ? 'SI' : 'NO'}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              </div>
            </div>
          )}

          {/* ================================================================= */}
          {/* ROLE ACTION PANELS */}
          {/* ================================================================= */}

          {/* 0. Unified Validation & Freeze Panel (Back Office Palmucci, Back Office Nuova 4M, Massimiliano Parenti) */}
          {canValidate && !summary.isFrozen && (
            <div className="bg-white border-2 border-emerald-700 rounded-2xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      {isNuova4mCompany && !isStrictBoUser
                        ? 'Area Validazione Nuova 4M · Massimiliano Parenti'
                        : `Validazione e Congelamento · ${boTeamLabel}`}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    {isNuova4mCompany && !isStrictBoUser ? (
                      <>
                        Verifica (o modifica) i dati {isUsatoSummary ? 'della marginalità Usato' : 'della quadratura'}{' '}
                        e premi <strong>Valida Riepilogo Sconti</strong> (senza firma digitale): la
                        pratica passerà in <strong>Certificate / Validate</strong> e il{' '}
                        <strong>Back Office Nuova 4M</strong> potrà stampare il PDF.
                      </>
                    ) : isNuova4mCompany ? (
                      <>
                        Dopo il controllo, puoi <strong>validare e congelare</strong> direttamente
                        questo Riepilogo Sconti Nuova 4M: la pratica passerà in{' '}
                        <strong>Certificate / Validate</strong> e il PDF sarà subito stampabile.
                      </>
                    ) : (
                      <>
                        Dopo il controllo dei dati, premi{' '}
                        <strong>Valida e Congela Riepilogo Sconti</strong> per bloccare il documento
                        in sola lettura e spostarlo definitivamente in{' '}
                        <strong>Certificate / Validate</strong>.
                      </>
                    )}
                  </p>
                </div>
              </div>

              {!rejectMode ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                      Note di Validazione (opzionali)
                    </label>
                    <input
                      type="text"
                      maxLength={1000}
                      value={certifierNotes}
                      onChange={(e) => setCertifierNotes(e.target.value)}
                      placeholder="Eventuale nota di controllo / validazione..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-emerald-700"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleValidate}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors cursor-pointer shadow-sm disabled:opacity-50"
                    >
                      {busyAction === 'validate' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      <span>
                        {isNuova4mCompany && !isStrictBoUser
                          ? 'Valida Riepilogo Sconti'
                          : 'Valida e Congela Riepilogo Sconti'}
                      </span>
                    </button>
                    {canRejectNuova4m && (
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
                    )}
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

          {/* 1a. Nuovo Certifier Decision Panel (Legacy digital cert — hidden while disabled) */}
          {canCertify && summary.status === 'IN_ATTESA' && !summary.isFrozen && !nuovoSigned && (
            <div className="bg-white border-2 border-[#0B1F42] rounded-2xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                    <ShieldCheck className="w-4 h-4" />
                    <span>Area Certificazione {certifierRoleLabel} (Sola Lettura Dati)</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    Verifica i valori {isUsatoSummary ? 'della marginalità Usato' : 'della quadratura'}. Puoi{' '}
                    <strong>Confermare / Certificare</strong> (verrà apposta la tua firma digitale
                    con nominativo{' '}
                    <strong className="text-[#0B1F42]">{userProfile.displayName}</strong> sul PDF)
                    oppure <strong>Rifiutare</strong> il Riepilogo Sconti.
                    {requiresUsedCert && !usedSigned && (
                      <>
                        {' '}
                        Essendo presente un <strong>usato di valore</strong>, per completare la
                        certificazione servirà anche la firma di{' '}
                        <strong>{usedCertifierFullLabel}</strong>.
                      </>
                    )}
                  </p>
                </div>
              </div>

              {!rejectMode ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                      Note Certificazione {certifierRoleLabel} (opzionali)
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
                      <span>
                        {requiresUsedCert && !usedSigned
                          ? 'Conferma / Firma Digitale Lato Nuovo'
                          : 'Conferma / Certifica Riepilogo Sconti'}
                      </span>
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

          {canCertify && summary.status === 'IN_ATTESA' && nuovoSigned && requiresUsedCert && !usedSigned && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-emerald-950">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-emerald-900">
                  Firma Resp. Vendite Nuovo già apposta ({summary.certifiedByName})
                </div>
                <p className="mt-0.5">
                  In attesa della certificazione lato Usato da parte di{' '}
                  <strong>{usedCertifierFullLabel}</strong> per
                  completare la pratica e abilitare la stampa PDF al Back Office.
                  {canCertifyUsed && (
                    <>
                      {' '}
                      In assenza di Maurizio Muffi puoi apporre anche la firma lato Usato dal riquadro qui sotto.
                    </>
                  )}
                </p>
              </div>
            </div>
          )}

          {/* 1b. Referente Usato Certifier Decision Panel (Palmucci: Stefano Palmucci / Christian Mendola; Nuova 4M: Maurizio Muffi o in assenza Massimiliano Parenti) */}
          {canCertifyUsed && summary.status === 'IN_ATTESA' && !summary.isFrozen && !usedSigned && (
            <div className="bg-white border-2 border-indigo-700 rounded-2xl p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-indigo-800">
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {isUsatoSummary && isNuova4mCompany
                        ? 'Area Certificazione Lato Usato Nuova 4M (M. Muffi · in assenza M. Parenti)'
                        : isNuova4mCompany
                          ? 'Area Certificazione Lato Usato Nuova 4M (M. Muffi · in assenza M. Parenti)'
                          : 'Area Certificazione Referente Usato (Usato di Valore · Sola Lettura)'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    {isUsatoSummary && isNuova4mCompany ? (
                      <>
                        Pratica <strong>Usato Nuova 4M S.r.l.</strong> a doppia certificazione
                        (Massimiliano Parenti + Maurizio Muffi; in assenza di Maurizio Muffi può
                        certificare anche Massimiliano Parenti). Verifica i valori e premi{' '}
                        <strong>Conferma / Certifica Lato Usato</strong> per apporre la tua firma
                        digitale (<strong className="text-[#0B1F42]">{userProfile.displayName}</strong>)
                        oppure <strong>Rifiuta</strong> la pratica.
                      </>
                    ) : (
                      <>
                        Questa pratica include un <strong>usato di valore</strong> (non rottamazione).
                        Verifica la valutazione permuta e premi{' '}
                        <strong>Conferma / Certifica Lato Usato</strong> per apporre la tua firma
                        digitale (<strong className="text-[#0B1F42]">{userProfile.displayName}</strong>)
                        oppure <strong>Rifiuta</strong> la pratica.
                      </>
                    )}
                  </p>
                </div>
              </div>

              {!rejectMode ? (
                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                      Note Referente Usato (opzionali)
                    </label>
                    <input
                      type="text"
                      maxLength={1000}
                      value={usedCertNotes}
                      onChange={(e) => setUsedCertNotes(e.target.value)}
                      placeholder="Eventuale nota sulla valutazione permuta..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 outline-none focus:border-indigo-700"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleCertifyUsed}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors cursor-pointer shadow-sm disabled:opacity-50"
                    >
                      {busyAction === 'certify_used' ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <FileCheck2 className="w-4 h-4" />
                      )}
                      <span>
                        {nuovoSigned
                          ? 'Conferma / Completa Doppia Certificazione (Lato Usato)'
                          : 'Conferma / Certifica Lato Usato'}
                      </span>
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
                    placeholder="Indica il motivo del rifiuto sulla permuta/valutazione usato..."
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

          {canCertifyUsed && summary.status === 'IN_ATTESA' && usedSigned && !nuovoSigned && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-emerald-950">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-emerald-900">
                  Firma Referente Usato già apposta ({summary.usedCertification?.certifiedByName})
                </div>
                <p className="mt-0.5">
                  In attesa della firma digitale del Resp. Vendite Nuovo ({waRecipient.name}) per
                  completare la certificazione.
                </p>
              </div>
            </div>
          )}

          {/* 1c. Certifier Waiting on Back Office / Seller Notice */}
          {(canCertify || canCertifyUsed) &&
            (summary.status === 'IN_VERIFICA_BO' ||
              summary.status === 'MODIFICATO_BO' ||
              summary.status === 'RIAPERTO_VENDITORE') &&
            !summary.isFrozen && (
              <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex items-start gap-3 text-xs text-slate-700">
                <Lock className="w-4 h-4 text-[#0B1F42] shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-[#0B1F42]">
                    {summary.status === 'RIAPERTO_VENDITORE'
                      ? 'Pratica riaperta al venditore per correzione'
                      : `In attesa di inoltro da parte di ${boTeamLabel}`}
                  </div>
                  <p className="mt-0.5 leading-relaxed">
                    Potrai confermare e certificare il Riepilogo Sconti non appena{' '}
                    <strong>{boTeamLabel}</strong> avrà completato la verifica e trasmesso la
                    pratica alla certificazione.
                  </p>
                </div>
              </div>
            )}

          {/* 2. Back Office / Owner / Nuova 4M Certifier Reopen Operational Panel */}
          {(canEditBO || canSendBoMessage || canReopenForSeller || canApprovePrintable) && (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                    Operazioni Riservate ·{' '}
                    {isStrictBoUser
                      ? boTeamLabel
                      : canEditBO && isNuova4mCompany
                        ? 'Resp. Vendite Nuova 4M · Massimiliano Parenti'
                        : canReopenForSeller && isNuova4mCompany
                          ? 'Controllo & Verifica Nuova 4M'
                          : 'Direzione / Admin'}
                  </div>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {canEditBO ? (
                      isNuova4mCompany ? (
                        <>
                          Puoi verificare, <strong>modificare</strong>,{' '}
                          <strong>validare e congelare</strong> il Riepilogo Sconti Nuova 4M,
                          riaprirlo al venditore oppure inviare un messaggio separato al venditore.
                          La stampa PDF si abilita dopo la validazione (Massimiliano Parenti o Back
                          Office Nuova 4M).
                        </>
                      ) : (
                        <>
                          Puoi verificare e modificare i dati, <strong>validare e congelare</strong>{' '}
                          il Riepilogo Sconti in Certificate / Validate, stampare il PDF, riaprirlo
                          al venditore oppure inviare un messaggio separato al venditore.
                        </>
                      )
                    ) : summary.status === 'CERTIFICATO' ? (
                      <>
                        Documento validato/certificato in sola lettura (modificabile o riapribile
                        esclusivamente dal Back Office). Puoi comunque inviare un messaggio
                        operativo separato al venditore.
                      </>
                    ) : (
                      <>
                        Puoi riaprire il Riepilogo Sconti al venditore oppure inviare un messaggio
                        operativo separato al venditore.
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {canEditBO && (
                  <button
                    type="button"
                    disabled={summary.isFrozen || busyAction !== null}
                    onClick={() => onRequestBackOfficeEdit(summary)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B1F42] hover:bg-[#16356B] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>Modifica Documento</span>
                  </button>
                )}

                {canReopenForSeller && !summary.isFrozen && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => {
                      setConfirmReopen((prev) => !prev);
                      setActionError(null);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-orange-400 bg-orange-50 hover:bg-orange-100 text-orange-900 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <RotateCcw className="w-4 h-4 text-orange-700" />
                    <span>Riapri Riepilogo Sconti</span>
                  </button>
                )}

                {canSendBoMessage && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => setShowMessageComposer(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-indigo-300 bg-indigo-50 hover:bg-indigo-100 text-indigo-900 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Mail className="w-4 h-4 text-indigo-700" />
                    <span>Invia Messaggio al Venditore</span>
                  </button>
                )}

                {digitalCertEnabled &&
                  canEditBO &&
                  summary.status === 'IN_VERIFICA_BO' &&
                  !summary.isFrozen && (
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
                      <span>
                        {requiresUsedCert
                          ? 'Invia a Certificazione (Nuovo + Usato)'
                          : `Invia a ${certifierRoleLabel}`}
                      </span>
                    </button>
                  )}

                {digitalCertEnabled &&
                  canEditBO &&
                  summary.status === 'MODIFICATO_BO' &&
                  !summary.isFrozen && (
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

                {canApprovePrintable && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleApprovePrintable}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0B1F42] hover:bg-[#16356B] text-white text-xs font-bold transition-colors cursor-pointer shadow-sm disabled:opacity-50"
                  >
                    {busyAction === 'approve_print' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <FileCheck2 className="w-4 h-4" />
                    )}
                    <span>Rendi Stampabile PDF (BO Nuova 4M)</span>
                  </button>
                )}

                {(canEditBO || canPrintPdf) &&
                  (canPrintPdf ? (
                    <button
                      type="button"
                      onClick={handleDownloadCertifiedPdf}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors cursor-pointer shadow-sm"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {summary.status === 'CERTIFICATO' && !isValidatedDoc
                          ? 'Stampa PDF Certificato'
                          : 'Stampa / Scarica PDF'}
                      </span>
                    </button>
                  ) : !canApprovePrintable ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 text-[11px] font-semibold text-slate-500">
                      <Lock className="w-3.5 h-3.5" />
                      <span>
                        {summary.isFrozen
                          ? 'Stampa disabilitata: pratica congelata'
                          : awaitingNuova4mBoPrintUnlock
                            ? 'In attesa abilitazione stampa BO Nuova 4M'
                            : isNuova4mCompany
                              ? 'Stampa PDF abilitata dopo validazione (M. Parenti o BO Nuova 4M)'
                              : 'Stampa PDF non disponibile in questo stato'}
                      </span>
                    </span>
                  ) : null)}

                {(canEditBO || isOwnerAdmin || isPalmucciCommercialSummary) &&
                  summary.status === 'IN_ATTESA' &&
                  !summary.isFrozen &&
                  waSollecitoUrl &&
                  !(isPalmucciCompany && isUsatoSummary && !isPalmucciCommercialSummary) &&
                  !nuovoSigned && (
                    <>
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
                      {waCommercialBackupPetroniUrl && (
                        <a
                          href={waCommercialBackupPetroniUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-300 text-slate-800 text-xs font-bold transition-colors"
                        >
                          <MessageCircle className="w-4 h-4 text-emerald-700" />
                          <span>Sollecita alt. Simone Petroni</span>
                        </a>
                      )}
                    </>
                  )}

                {showPalmucciUsatoSollecito && (
                  <>
                    {palmucciUsatoSollecito.stefanoUrl && (
                      <a
                        href={palmucciUsatoSollecito.stefanoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors shadow-sm"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>Sollecita WhatsApp Resp. Usato (Stefano Palmucci)</span>
                      </a>
                    )}
                    {palmucciUsatoSollecito.christianUrl && (
                      <a
                        href={palmucciUsatoSollecito.christianUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-400 text-emerald-900 text-xs font-bold transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>Sollecita WhatsApp Alternativa (Christian Mendola)</span>
                      </a>
                    )}
                    {!palmucciUsatoSollecito.stefanoUrl && !palmucciUsatoSollecito.christianUrl && (
                      <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900">
                        <MessageCircle className="w-3.5 h-3.5 text-amber-700" />
                        <span>
                          Imposta i numeri WhatsApp di Stefano Palmucci o Christian Mendola dal tasto
                          “WhatsApp Certificatori” per inviare il sollecito.
                        </span>
                      </span>
                    )}
                  </>
                )}

                {showNuova4mUsatoSollecito && (
                  <>
                    {nuova4mUsatoSollecitoUrl ? (
                      <a
                        href={nuova4mUsatoSollecitoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors shadow-sm"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>Sollecita WhatsApp Resp. Usato (Maurizio Muffi)</span>
                      </a>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-900">
                        <MessageCircle className="w-3.5 h-3.5 text-amber-700" />
                        <span>
                          Imposta il numero WhatsApp di Maurizio Muffi dal tasto “WhatsApp
                          Certificatori” per inviare il sollecito lato Usato.
                        </span>
                      </span>
                    )}
                  </>
                )}
              </div>

              {/* Clean Reopen Confirmation (Decoupled from Messaging — No Mandatory Note) */}
              {confirmReopen && !summary.isFrozen && (
                <div className="bg-orange-50 border border-orange-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-2">
                  <div className="text-xs text-orange-950 space-y-0.5">
                    <div className="font-bold text-orange-900">
                      Confermi la riapertura del Riepilogo Sconti per {summary.sellerName}?
                    </div>
                    <p className="text-[11px] text-orange-800">
                      Il documento tornerà modificabile dal venditore (eventuali firme precedenti
                      verranno azzerate). Per inviare comunicazioni o richiedere documenti usa il
                      pulsante “Invia Messaggio al Venditore”.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleReopenForSeller}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      {busyAction === 'reopen' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <RotateCcw className="w-3.5 h-3.5" />
                      )}
                      <span>Conferma Riapertura</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => setConfirmReopen(false)}
                      className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                    >
                      Annulla
                    </button>
                  </div>
                </div>
              )}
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
              {isNuova4mCompany ? (
                <span>
                  <strong className="text-[#0B1F42]">Nuova 4M S.r.l.</strong>: il venditore invia a{' '}
                  <strong className="text-[#0B1F42]">Massimiliano Parenti</strong> per validazione
                  (validabile anche dal <strong className="text-[#0B1F42]">Back Office Nuova 4M</strong>
                  ); dopo la validazione il documento passa in{' '}
                  <strong className="text-emerald-800">Certificate / Validate</strong> e il Back
                  Office Nuova 4M può stampare il PDF.
                </span>
              ) : (
                <span>
                  <strong className="text-[#0B1F42]">{summary.societa}</strong>: controllo,
                  modifica, <strong>validazione / congelamento</strong> (in{' '}
                  <strong className="text-emerald-800">Certificate / Validate</strong>) e stampa PDF
                  gestite direttamente da <strong className="text-[#0B1F42]">{boTeamLabel}</strong>.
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

      {/* Independent Back Office -> Seller Message Composer Modal */}
      {showMessageComposer && canSendBoMessage && (
        <BackOfficeMessageComposerModal
          userProfile={userProfile}
          prefill={{
            company: summary.company,
            reparto: isUsatoSummary ? 'USATO' : 'NUOVO_KM0',
            categoria: 'RIEPILOGO_SCONTI',
            recipientUid: summary.sellerUid,
            recipientName: summary.sellerName,
            clienteRiferimento: `${summary.clienteCognome ?? data.clienteCognome ?? ''} ${summary.clienteNome ?? data.clienteNome ?? ''}`.trim(),
            veicoloRiferimento: `${summary.marca} ${summary.modello}${isUsatoSummary && usatoDetails.targa ? ` · ${usatoDetails.targa}` : ''}`.trim(),
            praticaRiferimento: summary.protocollo,
            oggetto: `Segnalazione pratica ${summary.protocollo}`,
          }}
          onClose={() => setShowMessageComposer(false)}
          onSent={(created) => {
            setActionSuccess(
              `Messaggio “${created.oggetto}” inviato al venditore ${created.recipientName} con notifica immediata.`
            );
          }}
        />
      )}
    </div>
  );
};
