import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Edit3,
  FileSignature,
  History,
  Lock,
  MessageCircle,
  PenTool,
  ShieldAlert,
  Unlock,
  X,
  XCircle,
} from 'lucide-react';
import {
  NUOVA_4M_BACKUP_CERTIFIER_EMAIL,
  NUOVA_4M_PRIMARY_CERTIFIER_EMAIL,
  PALMUCCI_COMMERCIAL_CERTIFIER_EMAIL,
  PALMUCCI_COMMERCIAL_DEFAULT_WHATSAPP,
  SUITE_ROLE_META,
  VGF_STATUS_META,
  VGF_TYPE_META,
  getSuiteCompanyMeta,
  getVgfFormulaAlert,
  isNuova4mBackupCertifierEmail,
  isNuova4mCertifierEmail,
  isNuova4mOnlyProfile,
  isNuova4mPrimaryCertifierEmail,
  isPalmucciCommercialBrand,
  isPalmucciCommercialCertifierProfile,
  isPalmucciTradeInPrimaryCertifierEmail,
  isRiepilogoPalmucciPrimaryCertifierEmail,
} from '../../constants/packages';
import {
  formatTimestamp,
  submitVgfApproval,
  subscribeVgfAuditLogs,
  toggleVgfFreeze,
  type VgfWhatsAppContactsMap,
} from '../../services/vgfService';
import type {
  ApprovalSignatureDoc,
  UserProfileDoc,
  VgfAuditLogDoc,
  VgfRequestDoc,
} from '../../types';
import { computeVgfKmTotali, formatEuro, formatItalianNumber } from '../../utils/currency';
import { buildCertificationDeepLink } from '../../utils/deepLink';
import { downloadVgfCertificatePdf } from '../../utils/pdfGenerator';
import { CurrencyInput } from './CurrencyInput';

interface VgfDetailModalProps {
  request: VgfRequestDoc;
  userProfile: UserProfileDoc;
  whatsAppContacts: VgfWhatsAppContactsMap;
  onClose: () => void;
  onEditRequest: (req: VgfRequestDoc) => void;
  onOpenBuybackPact?: (req: VgfRequestDoc) => void;
}

function buildWhatsAppUrl(phone: string, text: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  const normalized = digits.startsWith('39') || digits.length > 10 ? digits : `39${digits}`;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export const VgfDetailModal: React.FC<VgfDetailModalProps> = ({
  request,
  userProfile,
  whatsAppContacts,
  onClose,
  onEditRequest,
  onOpenBuybackPact,
}) => {
  const [auditLogs, setAuditLogs] = useState<VgfAuditLogDoc[]>([]);

  // Approval panel state
  const [signingSide, setSigningSide] = useState<'nuovo' | 'usato' | null>(null);
  const [decision, setDecision] = useState<'APPROVATO' | 'RETTIFICATO' | 'RESPINTO'>('APPROVATO');
  const [vgfAmount, setVgfAmount] = useState<number>(request.vgfProposto);
  const [sigNote, setSigNote] = useState('');

  // Freeze panel state (Titolare / Admin)
  const [freezeBoxOpen, setFreezeBoxOpen] = useState(false);
  const [motivoBlocco, setMotivoBlocco] = useState(request.motivoBlocco || '');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeVgfAuditLogs(request.id, userProfile, setAuditLogs);
    return () => unsub();
  }, [request.id, userProfile]);

  const isAdmin = userProfile.role === 'admin';
  const isTitolare = userProfile.role === 'titolare';
  const isReadOnlyRole =
    userProfile.role === 'direttore_amministrativo' ||
    userProfile.role === 'direttore_amministrativo_nuova4m' ||
    userProfile.role === 'referente_bdc' ||
    userProfile.role === 'addetto_ritiro_permute';
  const isNuova4mUser = isNuova4mOnlyProfile(userProfile);
  const isRespNuovo = userProfile.role === 'resp_nuovo' && !isNuova4mUser;
  const isRespCommerciali = !isNuova4mUser && isPalmucciCommercialCertifierProfile(userProfile);
  const isSimonePetroni = isRiepilogoPalmucciPrimaryCertifierEmail(userProfile.email);
  const isRespUsato =
    (userProfile.role === 'resp_usato' && !isNuova4mUser) ||
    isPalmucciTradeInPrimaryCertifierEmail(userProfile.email);
  const isBackOffice =
    userProfile.role === 'back_office' ||
    userProfile.role === 'back_office_palmucci' ||
    userProfile.role === 'back_office_nuova4m';

  const companyMeta = getSuiteCompanyMeta(request.azienda);
  const isNuova4m = request.azienda === 'NUOVA 4M SRL';
  const isPalmucciCommercialVgf = !isNuova4m && isPalmucciCommercialBrand(request.marca);
  const isNuova4mPrimary =
    !isReadOnlyRole &&
    (isNuova4mPrimaryCertifierEmail(userProfile.email) ||
      userProfile.role === 'resp_usato_nuova4m');
  const isNuova4mBackup =
    !isReadOnlyRole &&
    (isNuova4mBackupCertifierEmail(userProfile.email) ||
      userProfile.role === 'resp_nuovo_nuova4m');
  const isNuova4mCert =
    !isReadOnlyRole &&
    (isNuova4mCertifierEmail(userProfile.email) ||
      userProfile.role === 'resp_nuovo_nuova4m' ||
      userProfile.role === 'resp_usato_nuova4m');

  const isFrozen = Boolean(request.congelato);
  const isFinalized = request.stato === 'CERTIFICATO' || request.stato === 'RESPINTO';
  const isCertifiedReady = Boolean(request.isUfficiale && !isFrozen);

  const canSignNuovo =
    !isReadOnlyRole &&
    !isFrozen &&
    !isFinalized &&
    (isNuova4m
      ? isNuova4mBackup
      : isPalmucciCommercialVgf
        ? isAdmin || isRespCommerciali || isSimonePetroni || isRespNuovo
        : isAdmin || isRespNuovo);

  const canSignUsato =
    !isReadOnlyRole &&
    !isFrozen &&
    !isFinalized &&
    (isNuova4m ? isNuova4mPrimary : isAdmin || isRespUsato);

  const canFreeze = !isReadOnlyRole && (isAdmin || isTitolare);

  const canEdit =
    !isReadOnlyRole &&
    !isFrozen &&
    !isFinalized &&
    (isAdmin ||
      (isNuova4m
        ? isNuova4mCert
        : isRespNuovo ||
          isRespUsato ||
          (isPalmucciCommercialVgf && (isRespCommerciali || isSimonePetroni))) ||
      (!isTitolare &&
        !isBackOffice &&
        request.venditoreUid === userProfile.uid &&
        (request.stato === 'IN_ATTESA' || request.stato === 'RETTIFICA_RICHIESTA')));

  const openSignPanel = (side: 'nuovo' | 'usato') => {
    const otherSig = side === 'nuovo' ? request.approvazioneUsato : request.approvazioneNuovo;
    const suggested =
      otherSig?.validazioneFlag && (otherSig?.vgfCertificato || 0) > 0
        ? otherSig.vgfCertificato
        : request.vgfProposto;
    setSigningSide(side);
    setDecision('APPROVATO');
    setVgfAmount(suggested);
    setSigNote('');
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const handleConfirmSignature = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signingSide) return;
    setErrorMsg(null);
    setInfoMsg(null);

    if (decision !== 'RESPINTO') {
      if (vgfAmount <= 0) {
        setErrorMsg('Inserisci un importo VGF valido maggiore di zero.');
        return;
      }
    }

    setBusy(true);
    try {
      await submitVgfApproval({
        request,
        side: signingSide,
        decision,
        vgfAmount,
        signatureMode: 'FLAG_VALIDAZIONE',
        firmaSvgPath: '',
        note: sigNote,
        actor: userProfile,
      });
      setSigningSide(null);
      setInfoMsg('Validazione digitale con codice registrata nel registro di controllo.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Errore nel salvataggio firma.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleFreeze = async (freeze: boolean) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await toggleVgfFreeze({
        request,
        freeze,
        motivoBlocco,
        actor: userProfile,
      });
      setFreezeBoxOpen(false);
      setInfoMsg(
        freeze
          ? 'Certificato congelato dalla Direzione.'
          : 'Certificato sbloccato e nuovamente operativo.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Errore aggiornamento stato blocco.');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!isCertifiedReady) return;
    const tipoLabel = VGF_TYPE_META[request.tipoVgf]?.label || request.tipoVgf;
    await downloadVgfCertificatePdf(request, tipoLabel);
  };

  const renderSignatureCard = (
    title: string,
    side: 'nuovo' | 'usato',
    sig: ApprovalSignatureDoc,
    canSign: boolean,
    assignedEmailHint?: string
  ) => {
    const isApproved =
      sig.validazioneFlag && (sig.stato === 'APPROVATO' || sig.stato === 'RETTIFICATO');
    const isCommercialNuovoCard = isPalmucciCommercialVgf && side === 'nuovo';
    const waContact = isNuova4m
      ? side === 'nuovo'
        ? whatsAppContacts.nuova4m_parenti
        : whatsAppContacts.nuova4m_muffi
      : isCommercialNuovoCard
        ? whatsAppContacts.palmucci_commerciali
        : whatsAppContacts[side];
    const effectiveWaPhone = isCommercialNuovoCard
      ? waContact?.telefono || PALMUCCI_COMMERCIAL_DEFAULT_WHATSAPP
      : waContact?.telefono || '';
    const backupPetroniPhone = isCommercialNuovoCard ? whatsAppContacts.nuovo?.telefono || '' : '';
    const vgfCertLink = buildCertificationDeepLink('vgf', request.id);
    const waMessage = [
      `${companyMeta.label} - Richiesta firma VGF${isCommercialNuovoCard ? ' Veicoli Commerciali' : ''} (${request.protocollo}):`,
      `Cliente: ${request.clienteNome}`,
      `Veicolo: ${request.marca} ${request.modello}`,
      `VGF proposto: ${formatEuro(request.vgfProposto)}`,
      '',
      'Apri e certifica direttamente da telefono:',
      vgfCertLink,
    ].join('\n');

    return (
      <div
        className={`rounded-xl border p-4 space-y-3 ${
          isApproved
            ? 'bg-emerald-50/40 border-emerald-200'
            : sig.stato === 'RESPINTO'
              ? 'bg-red-50/50 border-red-200'
              : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {title}
            </div>
            <div className="font-display font-bold text-sm text-[#0B1F42] mt-0.5">
              {sig.responsabileNome || 'In attesa di firma'}
            </div>
            {assignedEmailHint && !sig.responsabileNome && (
              <div className="text-[11px] font-mono text-slate-500 mt-0.5">{assignedEmailHint}</div>
            )}
          </div>
          <span
            className={`text-xs font-bold ${
              isApproved
                ? 'text-emerald-700'
                : sig.stato === 'RESPINTO'
                  ? 'text-[#B00014]'
                  : 'text-amber-700'
            }`}
          >
            {sig.stato}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <div>
            <span className="text-slate-500 block text-[11px]">VGF Validato</span>
            <span className="font-mono font-bold text-[#0B1F42] tabular-nums">
              {sig.vgfCertificato > 0 ? formatEuro(sig.vgfCertificato) : '-'}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block text-[11px]">Codice Firma</span>
            <span className="font-mono font-semibold text-slate-700">{sig.codiceFirma || '-'}</span>
          </div>
        </div>

        {isApproved && sig.codiceFirma && (
          <div className="rounded-lg border border-emerald-200 bg-white px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-emerald-800">Firma digitale con codice</span>
            <span className="font-mono font-bold text-[#0B1F42]">{sig.codiceFirma}</span>
          </div>
        )}

        {Boolean(sig.dataFirma) && (
          <div className="text-[11px] text-slate-500 tabular-nums">
            Firmato il {formatTimestamp(sig.dataFirma)}
          </div>
        )}

        {sig.note && (
          <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200/80 rounded-lg px-3 py-2">
            {sig.note}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {canSign && (
            <button
              type="button"
              onClick={() => openSignPanel(side)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-semibold rounded-lg cursor-pointer"
            >
              <PenTool className="w-3.5 h-3.5" />
              {isApproved ? 'Aggiorna firma' : 'Firma / Valida'}
            </button>
          )}

          {!isApproved && !isFinalized && effectiveWaPhone && (
            <a
              href={buildWhatsAppUrl(effectiveWaPhone, waMessage)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              {isCommercialNuovoCard ? 'Sollecita WhatsApp (Andrea Alongi)' : 'Sollecita WhatsApp'}
            </a>
          )}

          {!isApproved && !isFinalized && isCommercialNuovoCard && backupPetroniPhone && (
            <a
              href={buildWhatsAppUrl(backupPetroniPhone, waMessage)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg"
            >
              <MessageCircle className="w-3.5 h-3.5 text-emerald-700" />
              Sollecita alt. Simone Petroni
            </a>
          )}
        </div>
      </div>
    );
  };

  const statusMeta = VGF_STATUS_META[request.stato];
  const kmTotali = computeVgfKmTotali(request.kmAnnui, request.durataMesi, request.kmTotali);

  return (
    <div className="fixed inset-0 z-50 bg-slate-50 flex flex-col overflow-hidden">
      <div className="w-full h-full flex flex-col overflow-hidden">
        {/* Full-Screen Header */}
        <header className="bg-[#0B1F42] px-4 sm:px-8 py-3.5 border-b border-white/10 text-white shrink-0">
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
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                  <span className="font-mono font-bold text-white">{request.protocollo}</span>
                  <span>·</span>
                  <span className="font-bold text-amber-300">{companyMeta.label}</span>
                  <span>·</span>
                  <span>{VGF_TYPE_META[request.tipoVgf]?.label || request.tipoVgf}</span>
                  <span>·</span>
                  <span>
                    {request.venditoreNome} ({request.sede})
                  </span>
                </div>
                <h2 className="font-display font-bold text-lg sm:text-xl mt-0.5 truncate">
                  {request.clienteNome} — {request.marca} {request.modello}
                </h2>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onOpenBuybackPact && (
                <button
                  type="button"
                  disabled={!isCertifiedReady}
                  onClick={() => onOpenBuybackPact(request)}
                  title={
                    isCertifiedReady
                      ? 'Compila e stampa il Patto di Riacquisto con i dati della certificazione VGF'
                      : 'Abilitato non appena la Certificazione VGF è stata emessa'
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-400 hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed text-[#0B1F42] text-xs font-bold rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <FileSignature className="w-3.5 h-3.5" />
                  Compila Patto di Riacquisto
                </button>
              )}
              <button
                type="button"
                disabled={!isCertifiedReady}
                onClick={handleDownloadPdf}
                title={
                  isCertifiedReady
                    ? 'Stampa Certificato Ufficiale VGF in PDF'
                    : 'Stampa abilitata solo al ricevimento della doppia firma VGF'
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#B00014] hover:bg-[#930011] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                {isCertifiedReady ? 'Stampa Certificato VGF PDF' : 'Certificato in attesa firme'}
              </button>
              {canEdit && (
                <button
                  type="button"
                  onClick={() => onEditRequest(request)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 bg-white/10 hover:bg-white/20 text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Modifica
                </button>
              )}
            </div>
          </div>
        </header>

        {/* Full-Screen Scrollable Body */}
        <div className="flex-1 overflow-y-auto bg-slate-50 px-4 sm:px-8 py-6 sm:py-8">
          <div className="max-w-7xl mx-auto w-full bg-white border border-slate-200 rounded-xl p-5 sm:p-8 space-y-6">
          {errorMsg && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-900 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
              <span className="font-medium">{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <span className="font-medium">{infoMsg}</span>
            </div>
          )}

          {/* Frozen Banner */}
          {isFrozen && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-red-900">
                <ShieldAlert className="w-5 h-5 text-[#B00014] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-sm text-[#B00014]">
                    Pratica congelata da {request.congelatoDaNome || 'Direzione'}
                  </p>
                  <p className="mt-0.5">
                    Motivo: <strong>{request.motivoBlocco || 'Blocco amministrativo'}</strong>{' '}
                    {request.congelatoIl ? `(${formatTimestamp(request.congelatoIl)})` : ''}
                  </p>
                </div>
              </div>
              {canFreeze && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleToggleFreeze(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-semibold rounded-lg cursor-pointer shrink-0"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  Sblocca Pratica
                </button>
              )}
            </div>
          )}

          {/* Mandatory Formula Notice */}
          {(() => {
            const formulaAlert = getVgfFormulaAlert(request.tipoVgf);
            if (!formulaAlert) return null;
            return (
              <div
                className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs font-bold tracking-wide ${
                  formulaAlert.severity === 'critical'
                    ? 'bg-red-50 border-[#B00014]/40 text-[#9B0012]'
                    : 'bg-amber-50 border-amber-300 text-amber-950'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 ${
                      formulaAlert.severity === 'critical' ? 'text-[#B00014]' : 'text-amber-700'
                    }`}
                  />
                  <span>
                    NOTA FORMULA ({VGF_TYPE_META[request.tipoVgf]?.label}): {formulaAlert.text}
                  </span>
                </div>
                {request.tipoVgf === 'FREE_VALUE' && onOpenBuybackPact && (
                  <button
                    type="button"
                    disabled={!isCertifiedReady}
                    onClick={() => onOpenBuybackPact(request)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#0B1F42] hover:bg-[#132E5E] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap tracking-normal"
                  >
                    <FileSignature className="w-3.5 h-3.5" />
                    {isCertifiedReady
                      ? 'Compila e Stampa Patto di Riacquisto'
                      : 'Abilitato a Certificazione Emessa'}
                  </button>
                )}
              </div>
            );
          })()}

          {/* Official Certified Documents Ready Bar */}
          {isCertifiedReady && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-emerald-950">
                <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-sm text-emerald-950">
                    Certificazione VGF Ufficiale Emessa ({request.tipoVendita}) — Documenti Abilitati
                  </p>
                  <p className="text-emerald-900 mt-0.5">
                    Puoi stampare il <strong>Certificato VGF</strong> e compilare il{' '}
                    <strong>Patto di Riacquisto</strong> con tutti i dati veicolo e valore già
                    precompilati dalla certificazione.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  1. Stampa Certificato VGF
                </button>
                {onOpenBuybackPact && (
                  <button
                    type="button"
                    onClick={() => onOpenBuybackPact(request)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#B00014] hover:bg-[#930011] text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <FileSignature className="w-3.5 h-3.5" />
                    2. Compila Patto di Riacquisto
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Value & Status Summary Row */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            {/* High-Contrast Prominent VGF Hero Card */}
            <div
              className={`md:col-span-5 p-5 rounded-xl shadow-md border-l-4 flex flex-col justify-between ${
                request.isUfficiale && !isFrozen
                  ? 'bg-emerald-950 text-white border-emerald-400'
                  : 'bg-[#0B1F42] text-white border-[#B00014]'
              }`}
            >
              <div>
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                  {request.isUfficiale
                    ? 'Valore VGF Ufficiale Certificato'
                    : 'Valore VGF Proposto da Certificare'}
                </span>
                <div className="font-display text-3xl font-extrabold text-white tabular-nums tracking-tight mt-1">
                  {formatEuro(
                    request.isUfficiale ? request.vgfFinaleCertificato : request.vgfProposto
                  )}
                </div>
                {request.isUfficiale && request.vgfFinaleCertificato !== request.vgfProposto && (
                  <div className="text-xs text-slate-300 mt-0.5 tabular-nums">
                    VGF Proposto iniziale:{' '}
                    <strong className="text-white">{formatEuro(request.vgfProposto)}</strong>
                  </div>
                )}
              </div>
              <div className="text-xs text-slate-200 mt-3 pt-2.5 border-t border-white/15 tabular-nums">
                {request.durataMesi} mesi ·{' '}
                <strong className="text-white">{formatItalianNumber(kmTotali, 0)} km totali</strong>{' '}
                ({formatItalianNumber(request.kmAnnui, 0)} km/anno)
                {request.vgfPercentualeListino
                  ? ` · ${formatItalianNumber(request.vgfPercentualeListino, 1)}% vendita`
                  : ''}
              </div>
            </div>

            <div className="md:col-span-3 p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 flex flex-col justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Stato Certificazione
                </span>
                <div
                  className={`font-display text-lg font-extrabold mt-1 flex items-center gap-2 ${statusMeta.textClass}`}
                >
                  <span className={`w-2.5 h-2.5 rounded-full ${statusMeta.dotClass}`} />
                  {statusMeta.label}
                </div>
              </div>
              <div className="text-xs text-slate-500 mt-2 tabular-nums">
                {request.dataCertificazioneFinale
                  ? `Emesso il ${formatTimestamp(request.dataCertificazioneFinale)}`
                  : `Aggiornato il ${formatTimestamp(request.updatedAt)}`}
              </div>
            </div>

            <div className="md:col-span-4 p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 flex flex-col justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Prezzo Vendita
                </span>
                <div className="font-display text-2xl font-extrabold text-[#0B1F42] mt-1 tabular-nums">
                  {formatEuro(request.prezzoVendita)}
                </div>
                <div className="text-xs text-slate-600 mt-1.5 tabular-nums">
                  Kilometri totali:{' '}
                  <strong className="text-[#0B1F42]">
                    {formatItalianNumber(kmTotali, 0)} km
                  </strong>
                </div>
              </div>
              {canFreeze && !isFrozen && (
                <button
                  type="button"
                  onClick={() => setFreezeBoxOpen((v) => !v)}
                  className="mt-2 self-start inline-flex items-center gap-1 text-[11px] font-bold text-[#B00014] hover:underline cursor-pointer"
                >
                  <Lock className="w-3 h-3" />
                  Congela pratica (Direzione)
                </button>
              )}
            </div>
          </div>

          {/* Titolare Freeze Input */}
          {freezeBoxOpen && canFreeze && !isFrozen && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
              <label className="block text-xs font-bold text-amber-950">
                Motivo del congelamento (visibile sul certificato e nel registro di controllo)
              </label>
              <input
                type="text"
                value={motivoBlocco}
                onChange={(e) => setMotivoBlocco(e.target.value)}
                maxLength={600}
                placeholder="Es. Verifica condizioni di ritiro / revisione valore residuo"
                className="w-full px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg"
              />
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleToggleFreeze(true)}
                  className="px-3.5 py-1.5 bg-[#B00014] hover:bg-[#930011] text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Conferma Congelamento
                </button>
                <button
                  type="button"
                  onClick={() => setFreezeBoxOpen(false)}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-600 cursor-pointer"
                >
                  Annulla
                </button>
              </div>
            </div>
          )}

          {/* Nuova 4M Routing Notice */}
          {isNuova4m && (
            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-[#0B1F42]">
              <strong>Certificazione dedicata Nuova 4M S.r.l.:</strong> doppia validazione VGF
              riservata a <strong>Massimiliano Parenti</strong> (Resp. Nuovo,{' '}
              <strong className="font-mono">{NUOVA_4M_BACKUP_CERTIFIER_EMAIL}</strong>) e{' '}
              <strong>Maurizio Muffi</strong> (Resp. Usato,{' '}
              <strong className="font-mono">{NUOVA_4M_PRIMARY_CERTIFIER_EMAIL}</strong>).
            </div>
          )}

          {/* Palmucci Veicoli Commerciali Routing Notice */}
          {isPalmucciCommercialVgf && (
            <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-[#0B1F42]">
              <strong>Certificazione Veicoli Commerciali Palmucci S.p.A. (Fiat / Peugeot Professional):</strong>{' '}
              doppia validazione VGF riservata ad <strong>Andrea Alongi</strong> (Resp. Veicoli
              Commerciali, <strong className="font-mono">{PALMUCCI_COMMERCIAL_CERTIFIER_EMAIL}</strong>
              ; in assenza certifica <strong>Simone Petroni</strong>) +{' '}
              <strong>Responsabile Usato Palmucci S.p.A.</strong>
            </div>
          )}

          {/* Dual Approval Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {renderSignatureCard(
              isNuova4m
                ? 'Validazione Resp. Nuovo · Massimiliano Parenti'
                : isPalmucciCommercialVgf
                  ? 'Validazione Resp. Veicoli Commerciali · Andrea Alongi (alt. S. Petroni)'
                  : 'Validazione Responsabile Nuovo',
              'nuovo',
              request.approvazioneNuovo,
              canSignNuovo,
              isNuova4m
                ? NUOVA_4M_BACKUP_CERTIFIER_EMAIL
                : isPalmucciCommercialVgf
                  ? PALMUCCI_COMMERCIAL_CERTIFIER_EMAIL
                  : undefined
            )}
            {renderSignatureCard(
              isNuova4m
                ? 'Validazione Resp. Usato · Maurizio Muffi'
                : 'Validazione Responsabile Usato',
              'usato',
              request.approvazioneUsato,
              canSignUsato,
              isNuova4m ? NUOVA_4M_PRIMARY_CERTIFIER_EMAIL : undefined
            )}
          </div>

          {/* Interactive Signing Form */}
          {signingSide && (
            <form
              onSubmit={handleConfirmSignature}
              className="p-5 rounded-xl bg-[#F8FAFC] border-2 border-[#0B1F42] space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-sm text-[#0B1F42]">
                  Registrazione Firma —{' '}
                  {isNuova4m
                    ? signingSide === 'nuovo'
                      ? 'Resp. Nuovo · Massimiliano Parenti'
                      : 'Resp. Usato · Maurizio Muffi'
                    : signingSide === 'nuovo'
                      ? isPalmucciCommercialVgf
                        ? 'Resp. Veicoli Commerciali · Andrea Alongi (alt. Simone Petroni)'
                        : 'Responsabile Nuovo'
                      : 'Responsabile Usato'}
                </h3>
                <button
                  type="button"
                  onClick={() => setSigningSide(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-3.5 py-2.5 rounded-lg bg-[#0B1F42] text-white flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-200">
                  Valore VGF Proposto dal Consulente:
                </span>
                <span className="font-display text-base font-extrabold text-amber-300 tabular-nums">
                  {formatEuro(request.vgfProposto)}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F42] mb-1">Esito</label>
                  <select
                    value={decision}
                    onChange={(e) =>
                      setDecision(e.target.value as 'APPROVATO' | 'RETTIFICATO' | 'RESPINTO')
                    }
                    className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="APPROVATO">Approva Valore VGF</option>
                    <option value="RETTIFICATO">Rettifica Importo VGF</option>
                    <option value="RESPINTO">Respingi Pratica</option>
                  </select>
                </div>

                {decision !== 'RESPINTO' && (
                  <div>
                    <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                      Importo VGF Certificato (€)
                    </label>
                    <CurrencyInput
                      required
                      variant="compact"
                      value={vgfAmount}
                      onChange={setVgfAmount}
                      placeholder="15.000,00"
                    />
                  </div>
                )}
              </div>

              {decision !== 'RESPINTO' && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-900">
                  <strong>Validazione digitale con codice:</strong> verrà registrata a nome di{' '}
                  <strong>{userProfile.displayName || userProfile.email}</strong> con generazione
                  automatica del codice univoco di firma stampato sul Certificato Ufficiale PDF.
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                  Note Responsabile {decision === 'RESPINTO' ? '(consigliate)' : '(opzionali)'}
                </label>
                <input
                  type="text"
                  maxLength={600}
                  value={sigNote}
                  onChange={(e) => setSigNote(e.target.value)}
                  placeholder="Eventuale annotazione o motivazione rettifica..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setSigningSide(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-lg cursor-pointer ${
                    decision === 'RESPINTO'
                      ? 'bg-[#B00014] hover:bg-[#930011]'
                      : 'bg-emerald-700 hover:bg-emerald-800'
                  }`}
                >
                  {decision === 'RESPINTO' ? (
                    <XCircle className="w-4 h-4" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  {busy ? 'Salvataggio...' : 'Conferma e Registra'}
                </button>
              </div>
            </form>
          )}

          {/* Technical Details Grid */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-slate-100 px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-600 border-b border-slate-200">
              Dettaglio Veicolo &amp; Piano Finanziario
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 text-xs">
              <div className="p-3">
                <span className="text-slate-500 block text-[11px]">Allestimento</span>
                <span className="font-semibold text-[#0B1F42]">{request.allestimento}</span>
              </div>
              <div className="p-3">
                <span className="text-slate-500 block text-[11px]">Tipologia / Targa</span>
                <span className="font-semibold text-[#0B1F42]">
                  {request.tipoVendita} · {request.targaOTelaio || '-'}
                </span>
              </div>
              <div className="p-3">
                <span className="text-slate-500 block text-[11px]">Motore &amp; Cambio</span>
                <span className="font-semibold text-[#0B1F42]">
                  {request.alimentazione} · {request.cambio}
                </span>
              </div>
              <div className="p-3">
                <span className="text-slate-500 block text-[11px]">Km Attuali / Totali Piano</span>
                <span className="font-mono font-semibold text-[#0B1F42] tabular-nums">
                  {formatItalianNumber(request.kmAttuali || 0, 0)} km ·{' '}
                  <strong>{formatItalianNumber(kmTotali, 0)} km tot</strong>
                </span>
              </div>
            </div>
            {request.noteVenditore && (
              <div className="px-4 py-3 border-t border-slate-200 bg-slate-50/70 text-xs text-slate-700">
                <strong className="text-[#0B1F42]">Note consulente:</strong> {request.noteVenditore}
              </div>
            )}
          </div>

          {/* Audit Log */}
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0B1F42]">
              <History className="w-4 h-4 text-slate-500" />
              <span>Registro Storico Immutabile ({auditLogs.length})</span>
            </div>
            <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 bg-white">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                >
                  <div>
                    <span className="font-semibold text-[#0B1F42]">{log.actorNome}</span>{' '}
                    <span className="text-slate-400">
                      ({SUITE_ROLE_META[log.actorRole]?.shortLabel || log.actorRole})
                    </span>{' '}
                    <span className="text-slate-700">— {log.dettagli}</span>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 shrink-0 tabular-nums">
                    {formatTimestamp(log.createdAt)}
                  </span>
                </div>
              ))}
              {auditLogs.length === 0 && (
                <div className="px-4 py-4 text-xs text-slate-500 text-center">
                  Nessun evento registrato.
                </div>
              )}
            </div>
          </div>
          </div>
        </div>
      </div>
    </div>
  );
};
