import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Edit3,
  History,
  Lock,
  MessageCircle,
  PenTool,
  ShieldAlert,
  Unlock,
  X,
  XCircle,
} from 'lucide-react';
import { SUITE_ROLE_META, VGF_STATUS_META, VGF_TYPE_META } from '../../constants/packages';
import {
  formatTimestamp,
  submitVgfApproval,
  subscribeVgfAuditLogs,
  toggleVgfFreeze,
} from '../../services/vgfService';
import type {
  ApprovalSignatureDoc,
  ApproverWhatsAppContactDoc,
  SignatureMode,
  UserProfileDoc,
  VgfAuditLogDoc,
  VgfRequestDoc,
} from '../../types';
import { downloadVgfCertificatePdf } from '../../utils/pdfGenerator';
import { SignaturePad } from './SignaturePad';

interface VgfDetailModalProps {
  request: VgfRequestDoc;
  userProfile: UserProfileDoc;
  whatsAppContacts: {
    nuovo: ApproverWhatsAppContactDoc | null;
    usato: ApproverWhatsAppContactDoc | null;
  };
  onClose: () => void;
  onEditRequest: (req: VgfRequestDoc) => void;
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
}) => {
  const [auditLogs, setAuditLogs] = useState<VgfAuditLogDoc[]>([]);

  // Approval panel state
  const [signingSide, setSigningSide] = useState<'nuovo' | 'usato' | null>(null);
  const [decision, setDecision] = useState<'APPROVATO' | 'RETTIFICATO' | 'RESPINTO'>('APPROVATO');
  const [vgfAmount, setVgfAmount] = useState<string>(String(request.vgfProposto));
  const [sigMode, setSigMode] = useState<SignatureMode>('FIRMA_DIGITALE');
  const [firmaSvgPath, setFirmaSvgPath] = useState('');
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
  const isRespNuovo = userProfile.role === 'resp_nuovo';
  const isRespUsato = userProfile.role === 'resp_usato';
  const isBackOffice = userProfile.role === 'back_office';

  const isFrozen = Boolean(request.congelato);
  const isFinalized = request.stato === 'CERTIFICATO' || request.stato === 'RESPINTO';

  const canSignNuovo =
    !isFrozen &&
    !isFinalized &&
    (isAdmin || (isRespNuovo && request.reviewerUids.includes(userProfile.uid)));
  const canSignUsato =
    !isFrozen &&
    !isFinalized &&
    (isAdmin || (isRespUsato && request.reviewerUids.includes(userProfile.uid)));

  const canFreeze = isAdmin || isTitolare;

  const canEdit =
    !isFrozen &&
    !isFinalized &&
    (isAdmin ||
      isRespNuovo ||
      isRespUsato ||
      (!isTitolare &&
        !isBackOffice &&
        request.venditoreUid === userProfile.uid &&
        (request.stato === 'IN_ATTESA' || request.stato === 'RETTIFICA_RICHIESTA')));

  const openSignPanel = (side: 'nuovo' | 'usato') => {
    const otherSig = side === 'nuovo' ? request.approvazioneUsato : request.approvazioneNuovo;
    const suggested =
      otherSig.validazioneFlag && otherSig.vgfCertificato > 0
        ? otherSig.vgfCertificato
        : request.vgfProposto;
    setSigningSide(side);
    setDecision('APPROVATO');
    setVgfAmount(String(suggested));
    setSigMode('FIRMA_DIGITALE');
    setFirmaSvgPath('');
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
      if (Number(vgfAmount) <= 0) {
        setErrorMsg('Inserisci un importo VGF valido maggiore di zero.');
        return;
      }
      if (sigMode === 'FIRMA_DIGITALE' && firmaSvgPath.trim().length < 4) {
        setErrorMsg('Traccia la firma digitale nel riquadro oppure seleziona "Validazione rapida".');
        return;
      }
    }

    setBusy(true);
    try {
      await submitVgfApproval({
        request,
        side: signingSide,
        decision,
        vgfAmount: Number(vgfAmount) || 0,
        signatureMode: sigMode,
        firmaSvgPath,
        note: sigNote,
        actor: userProfile,
      });
      setSigningSide(null);
      setInfoMsg('Validazione registrata e salvata nel registro di controllo.');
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
    const tipoLabel = VGF_TYPE_META[request.tipoVgf]?.label || request.tipoVgf;
    await downloadVgfCertificatePdf(request, tipoLabel);
  };

  const renderSignatureCard = (
    title: string,
    side: 'nuovo' | 'usato',
    sig: ApprovalSignatureDoc,
    canSign: boolean
  ) => {
    const isApproved =
      sig.validazioneFlag && (sig.stato === 'APPROVATO' || sig.stato === 'RETTIFICATO');
    const waContact = whatsAppContacts[side];
    const waMessage = `Gruppo Palmucci - Richiesta firma VGF (${request.protocollo}): Cliente ${request.clienteNome}, ${request.marca} ${request.modello}, VGF proposto € ${request.vgfProposto.toLocaleString('it-IT')}.`;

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
              {sig.vgfCertificato > 0 ? `€ ${sig.vgfCertificato.toLocaleString('it-IT')}` : '-'}
            </span>
          </div>
          <div>
            <span className="text-slate-500 block text-[11px]">Codice Firma</span>
            <span className="font-mono font-semibold text-slate-700">{sig.codiceFirma || '-'}</span>
          </div>
        </div>

        {sig.modalitaFirma === 'FIRMA_DIGITALE' && sig.firmaSvgPath && (
          <div className="rounded-lg border border-slate-200 bg-white p-2">
            <svg viewBox="0 0 320 110" className="w-full h-16">
              <path
                d={sig.firmaSvgPath}
                fill="none"
                stroke="#0B1F42"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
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

          {!isApproved && !isFinalized && waContact?.telefono && (
            <a
              href={buildWhatsAppUrl(waContact.telefono, waMessage)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Sollecita WhatsApp
            </a>
          )}
        </div>
      </div>
    );
  };

  const statusMeta = VGF_STATUS_META[request.stato];

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
        {/* Modal Header */}
        <div className="bg-[#0B1F42] px-6 py-4 flex flex-wrap items-center justify-between gap-4 text-white shrink-0">
          <div>
            <div className="flex items-center gap-2.5 text-xs text-slate-300">
              <span className="font-mono font-bold text-white">{request.protocollo}</span>
              <span>·</span>
              <span>{VGF_TYPE_META[request.tipoVgf]?.label || request.tipoVgf}</span>
              <span>·</span>
              <span>
                {request.venditoreNome} ({request.sede})
              </span>
            </div>
            <h2 className="font-display font-bold text-xl mt-0.5">
              {request.clienteNome} — {request.marca} {request.modello}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#B00014] hover:bg-[#930011] text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              {request.isUfficiale ? 'Scarica Certificato PDF' : 'Scarica Bozza PDF'}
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
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-300 hover:text-white rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-6">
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

          {/* Value & Status Summary Row */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {request.isUfficiale ? 'VGF Ufficiale Certificato' : 'VGF Proposto'}
              </span>
              <div className="font-display text-2xl font-extrabold text-[#0B1F42] tabular-nums mt-1">
                € {(request.isUfficiale ? request.vgfFinaleCertificato : request.vgfProposto).toLocaleString('it-IT')}
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                {request.durataMesi} mesi · {request.kmAnnui.toLocaleString('it-IT')} km/anno
                {request.vgfPercentualeListino ? ` · ${request.vgfPercentualeListino}% listino` : ''}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Stato Certificazione
              </span>
              <div className={`font-display text-lg font-extrabold mt-1 flex items-center gap-2 ${statusMeta.textClass}`}>
                <span className={`w-2.5 h-2.5 rounded-full ${statusMeta.dotClass}`} />
                {statusMeta.label}
              </div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                {request.dataCertificazioneFinale
                  ? `Emesso il ${formatTimestamp(request.dataCertificazioneFinale)}`
                  : `Aggiornato il ${formatTimestamp(request.updatedAt)}`}
              </div>
            </div>

            <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 flex flex-col justify-between">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Prezzi Veicolo
                </span>
                <div className="text-sm font-bold text-[#0B1F42] mt-1 tabular-nums">
                  Vendita: € {request.prezzoVendita.toLocaleString('it-IT')}
                </div>
                <div className="text-xs text-slate-500 tabular-nums">
                  Listino:{' '}
                  {request.prezzoListino ? `€ ${request.prezzoListino.toLocaleString('it-IT')}` : '-'}{' '}
                  · Eurotax:{' '}
                  {request.valoreRiferimentoEurotax
                    ? `€ ${request.valoreRiferimentoEurotax.toLocaleString('it-IT')}`
                    : '-'}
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

          {/* Dual Approval Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {renderSignatureCard(
              'Validazione Responsabile Nuovo',
              'nuovo',
              request.approvazioneNuovo,
              canSignNuovo
            )}
            {renderSignatureCard(
              'Validazione Responsabile Usato',
              'usato',
              request.approvazioneUsato,
              canSignUsato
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
                  {signingSide === 'nuovo' ? 'Responsabile Nuovo' : 'Responsabile Usato'}
                </h3>
                <button
                  type="button"
                  onClick={() => setSigningSide(null)}
                  className="text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                        Importo VGF Certificato (€)
                      </label>
                      <input
                        type="number"
                        required
                        min={1}
                        max={1000000}
                        value={vgfAmount}
                        onChange={(e) => setVgfAmount(e.target.value)}
                        className="w-full px-3 py-2 text-xs font-mono font-bold tabular-nums bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                        Modalità Conferma
                      </label>
                      <select
                        value={sigMode}
                        onChange={(e) => setSigMode(e.target.value as SignatureMode)}
                        className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg"
                      >
                        <option value="FIRMA_DIGITALE">Firma digitale a tratto</option>
                        <option value="FLAG_VALIDAZIONE">Validazione rapida con codice</option>
                      </select>
                    </div>
                  </>
                )}
              </div>

              {decision !== 'RESPINTO' && sigMode === 'FIRMA_DIGITALE' && (
                <SignaturePad value={firmaSvgPath} onChange={setFirmaSvgPath} disabled={busy} />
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
                <span className="text-slate-500 block text-[11px]">Anticipo / Rata</span>
                <span className="font-mono font-semibold text-[#0B1F42] tabular-nums">
                  {request.anticipo ? `€ ${request.anticipo.toLocaleString('it-IT')}` : '-'} /{' '}
                  {request.rataMensile ? `€ ${request.rataMensile.toLocaleString('it-IT')}` : '-'}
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
  );
};
