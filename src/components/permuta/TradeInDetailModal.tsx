import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  FileDown,
  Lock,
  MessageCircle,
  Pencil,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  Unlock,
  X,
} from 'lucide-react';
import {
  NUOVA_4M_BACKUP_CERTIFIER_EMAIL,
  NUOVA_4M_PRIMARY_CERTIFIER_EMAIL,
  PALMUCCI_TRADEIN_BACKUP_CERTIFIER_EMAIL,
  PALMUCCI_TRADEIN_PRIMARY_CERTIFIER_EMAIL,
  TRADE_IN_COMPANIES,
  TRADE_IN_PHOTO_SLOTS,
  TRADE_IN_WORKSHOP_TEST_THRESHOLD,
} from '../../constants/packages';
import {
  buildTradeInWhatsAppUrl,
  canUserCertifyTradeIn,
  canUserEditTradeIn,
  canUserReopenTradeIn,
  certifyTradeIn,
  getTradeInWhatsAppRecipients,
  loadTradeInPhotos,
  reopenTradeInCertification,
  toggleFreezeTradeIn,
} from '../../services/tradeInService';
import type {
  TradeInDoc,
  TradeInPhotoSlotKey,
  TradeInWhatsAppConfigDoc,
  UserProfileDoc,
} from '../../types';
import { formatEuro, formatItalianNumber } from '../../utils/currency';
import { downloadTradeInCertificatePdf } from '../../utils/tradeInPdfGenerator';
import { getClientEntityLabel } from '../ClientTypeSelector';
import { CarDamageMap } from './CarDamageMap';

interface TradeInDetailModalProps {
  tradeIn: TradeInDoc;
  userProfile: UserProfileDoc;
  whatsAppConfig: TradeInWhatsAppConfigDoc;
  onClose: () => void;
  onEdit?: (tradeIn: TradeInDoc) => void;
}

function formatTs(ts: unknown): string {
  if (!ts) return '-';
  try {
    if (typeof (ts as { toDate?: () => Date }).toDate === 'function') {
      return (ts as { toDate: () => Date }).toDate().toLocaleString('it-IT', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
    if (typeof ts === 'string' || typeof ts === 'number') {
      const d = new Date(ts);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleString('it-IT', {
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
      }
    }
  } catch {
    return '-';
  }
  return '-';
}

function formatItalianDate(iso: string): string {
  if (!iso || iso.length !== 10) return iso || '-';
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

export const TradeInDetailModal: React.FC<TradeInDetailModalProps> = ({
  tradeIn,
  userProfile,
  whatsAppConfig,
  onClose,
  onEdit,
}) => {
  // STRICT BUSINESS RULES (mirrored 1-to-1 in Firestore rules):
  // 1. NUOVA 4M SRL: ONLY maurizio.muffi@nuova4m.it OR massimiliano.parenti@palmucci.it can certify.
  //    PALMUCCI SPA / PALMUCCI SRL: ONLY Responsabile Usato (role === 'resp_usato') can certify.
  //    Admin / Titolare / Back Office / Sellers are strictly denied for all 3 companies!
  const isNuova4m = tradeIn.company === 'NUOVA 4M SRL';
  const isPalmucciSpa = tradeIn.company === 'PALMUCCI SPA';
  const isAddettoRitiroPermute = userProfile.role === 'addetto_ritiro_permute';
  const canCertify = canUserCertifyTradeIn(userProfile, tradeIn.company);
  const canReopen = canUserReopenTradeIn(userProfile, tradeIn.company);
  const canEdit = canUserEditTradeIn(userProfile, tradeIn);
  // 2. ONLY Titolare (role === 'titolare') can freeze / unfreeze!
  const canFreeze = userProfile.role === 'titolare';
  // 3. Certificate PDF print/download ONLY AFTER official certification AND NOT frozen!
  const isCertified =
    tradeIn.status === 'CERTIFICATO' &&
    Boolean(tradeIn.certificateCode) &&
    tradeIn.certifiedValue !== null;
  const canPrintCertificate = isCertified && !tradeIn.isFrozen;

  const [photos, setPhotos] = useState<Partial<Record<TradeInPhotoSlotKey, string>>>({});
  const [loadingPhotos, setLoadingPhotos] = useState(tradeIn.photoCount > 0);
  const [lightboxPhoto, setLightboxPhoto] = useState<{ label: string; src: string } | null>(null);

  // Certification state (Resp. Usato ONLY)
  const [certValueInput, setCertValueInput] = useState<string>(
    String(tradeIn.previousCertifiedValue ?? tradeIn.proposedValue ?? 0)
  );
  const [managerNotesInput, setManagerNotesInput] = useState<string>(tradeIn.managerNotes || '');
  const [testedByWorkshopInput, setTestedByWorkshopInput] = useState<boolean>(
    Boolean(tradeIn.testedByWorkshopManager)
  );
  const [confirmCertStep, setConfirmCertStep] = useState(false);

  // Reopen certified trade-in state (Stefano Palmucci for Palmucci SPA/SRL; Maurizio Muffi / Massimiliano Parenti for Nuova 4M SRL)
  const [showReopenBox, setShowReopenBox] = useState(false);
  const [reopenNoteInput, setReopenNoteInput] = useState('');

  // Freeze state (Titolare ONLY)
  const [freezeNoteInput, setFreezeNoteInput] = useState<string>(tradeIn.frozenNote || '');
  const [showFreezeBox, setShowFreezeBox] = useState(false);

  // PDF options (default single-page A4 certificate ready for handwritten customer signature)
  const [includePhotosInPdf, setIncludePhotosInPdf] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    if (tradeIn.status === 'IN ATTESA') {
      setCertValueInput(String(tradeIn.previousCertifiedValue ?? tradeIn.proposedValue ?? 0));
      setManagerNotesInput(tradeIn.managerNotes || '');
      setTestedByWorkshopInput(Boolean(tradeIn.testedByWorkshopManager));
      setConfirmCertStep(false);
    }
  }, [
    tradeIn.id,
    tradeIn.status,
    tradeIn.previousCertifiedValue,
    tradeIn.proposedValue,
    tradeIn.managerNotes,
    tradeIn.testedByWorkshopManager,
  ]);

  useEffect(() => {
    let active = true;
    if (tradeIn.photoCount === 0) {
      setPhotos({});
      setLoadingPhotos(false);
      return;
    }
    setLoadingPhotos(true);
    loadTradeInPhotos(tradeIn.id)
      .then((loaded) => {
        if (active) setPhotos(loaded);
      })
      .catch(() => {
        if (active) setPhotos({});
      })
      .finally(() => {
        if (active) setLoadingPhotos(false);
      });
    return () => {
      active = false;
    };
  }, [tradeIn.id, tradeIn.photoCount, tradeIn.updatedAt]);

  const companyMeta = TRADE_IN_COMPANIES.find((c) => c.value === tradeIn.company);
  const waRecipients = getTradeInWhatsAppRecipients(tradeIn.company, whatsAppConfig);

  const handleCertifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canCertify || tradeIn.status !== 'IN ATTESA' || tradeIn.isFrozen) return;

    const val = Number.parseInt(certValueInput.replace(/\D+/g, ''), 10);
    if (Number.isNaN(val) || val < 0 || val > 10000000) {
      setFeedback({ type: 'error', text: 'Inserisci un valore certificato valido in euro.' });
      return;
    }

    if (!confirmCertStep) {
      setConfirmCertStep(true);
      setFeedback(null);
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const code = await certifyTradeIn({
        tradeInId: tradeIn.id,
        certifiedValue: val,
        managerNotes: managerNotesInput,
        certifiedByUid: userProfile.uid,
        certifiedByName: userProfile.displayName,
        testedByWorkshopManager:
          val >= TRADE_IN_WORKSHOP_TEST_THRESHOLD ? testedByWorkshopInput : false,
      });
      setConfirmCertStep(false);
      setFeedback({
        type: 'success',
        text: `Certificato ufficiale rilasciato con codice ${code}. La stampa PDF è ora sbloccata.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Errore durante la certificazione.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleReopenCertificate = async () => {
    if (!canReopen || !isCertified || tradeIn.isFrozen) return;
    setBusy(true);
    setFeedback(null);
    try {
      await reopenTradeInCertification({
        tradeIn,
        userProfile,
        reopenNote: reopenNoteInput,
      });
      setShowReopenBox(false);
      setReopenNoteInput('');
      setConfirmCertStep(false);
      setFeedback({
        type: 'success',
        text: 'Certificato riaperto correttamente: modifica ora l’importo certificato nel riquadro sottostante e rilascia il nuovo certificato ufficiale.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Errore durante la riapertura del certificato.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleFreeze = async (targetFrozen: boolean) => {
    if (!canFreeze) return;
    setBusy(true);
    setFeedback(null);
    try {
      await toggleFreezeTradeIn({
        tradeInId: tradeIn.id,
        isFrozen: targetFrozen,
        frozenNote: targetFrozen ? freezeNoteInput : '',
        frozenByName: userProfile.displayName,
      });
      setShowFreezeBox(false);
      setFeedback({
        type: 'success',
        text: targetFrozen
          ? 'Pratica congelata dalla Direzione: certificazione e stampa PDF sono bloccate.'
          : 'Pratica sbloccata dalla Direzione.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Errore nel cambio stato congelamento.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (!canPrintCertificate) return;
    setPdfBusy(true);
    setFeedback(null);
    try {
      await downloadTradeInCertificatePdf(tradeIn, photos, includePhotosInPdf);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Impossibile generare il PDF del certificato.',
      });
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-50 flex flex-col overflow-hidden">
      <div className="w-full h-full flex flex-col overflow-hidden">
        {/* Full-Screen Top Bar */}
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
                  <span className="font-semibold text-white">{companyMeta?.label || tradeIn.company}</span>
                  <span>·</span>
                  <span>Inserita il {formatTs(tradeIn.createdAt)}</span>
                  {tradeIn.certificateCode && (
                    <>
                      <span>·</span>
                      <span className="font-mono font-bold text-emerald-300">
                        {tradeIn.certificateCode}
                      </span>
                    </>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2.5 mt-0.5">
                  <h2 className="font-display font-extrabold text-lg sm:text-xl tracking-tight truncate">
                    {tradeIn.tradeInBrandModel} — {tradeIn.licensePlate}
                  </h2>
                  {tradeIn.isForScrapping && (
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded bg-[#B00014] border border-red-300/50 text-white text-xs font-extrabold uppercase tracking-wider shrink-0">
                      ROTTAMAZIONE
                    </span>
                  )}
                </div>
              </div>
            </div>

            {!isAddettoRitiroPermute && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {canEdit && onEdit && (
                  <button
                    type="button"
                    onClick={() => onEdit(tradeIn)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-amber-400 hover:bg-amber-300 text-[#0B1F42] text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Modifica Scheda</span>
                  </button>
                )}
                {waRecipients.map((rec) => (
                  <a
                    key={rec.key}
                    href={buildTradeInWhatsAppUrl(tradeIn, rec.phone)}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={rec.label}
                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">{rec.shortLabel}</span>
                  </a>
                ))}
              </div>
            )}
          </div>
        </header>

        {/* Full-Screen Scrollable Content */}
        <div className="flex-1 overflow-y-auto bg-slate-50 px-4 sm:px-8 py-6 sm:py-8">
          <div className="max-w-7xl mx-auto w-full bg-white border border-slate-200 rounded-xl p-5 sm:p-8 space-y-6">
          {/* Feedback Banner */}
          {feedback && (
            <div
              className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
              )}
              <span className="font-medium">{feedback.text}</span>
            </div>
          )}

          {/* Frozen Banner */}
          {tradeIn.isFrozen && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-300 text-red-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <Snowflake className="w-5 h-5 text-[#B00014] shrink-0 mt-0.5" />
                <div>
                  <div className="font-display font-bold text-sm text-[#B00014]">
                    PRATICA CONGELATA / BLOCCATA DALLA DIREZIONE
                  </div>
                  <p className="text-xs text-red-900 mt-0.5">
                    {tradeIn.frozenByName ? `Bloccata da ${tradeIn.frozenByName}` : 'Blocco Direzione'}
                    {tradeIn.frozenAt ? ` il ${formatTs(tradeIn.frozenAt)}` : ''}
                    {tradeIn.frozenNote ? ` · Motivo: ${tradeIn.frozenNote}` : ''}
                  </p>
                </div>
              </div>
              {canFreeze && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleToggleFreeze(false)}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Unlock className="w-3.5 h-3.5" />
                  Sblocca Pratica
                </button>
              )}
            </div>
          )}

          {/* Scrapping Banner */}
          {tradeIn.isForScrapping && (
            <div className="px-4 py-3.5 rounded-xl bg-red-50 border-2 border-[#B00014] flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center px-3 py-1 rounded-md bg-[#B00014] text-white font-display font-extrabold text-sm tracking-widest uppercase shrink-0">
                ROTTAMAZIONE
              </span>
              <span className="text-xs sm:text-sm font-bold text-[#B00014]">
                Veicolo destinato a rottamazione — valore permuta proposto bloccato a € 0,00.
              </span>
            </div>
          )}

          {/* Valuation Summary Strip */}
          <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div
              className={`p-4 rounded-xl border ${
                tradeIn.isForScrapping
                  ? 'bg-red-50/60 border-[#B00014]/50'
                  : 'bg-[#F8FAFC] border-slate-200'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Valore Proposto Venditore
                </div>
                {tradeIn.isForScrapping && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#B00014] text-white text-[10px] font-extrabold uppercase tracking-wider">
                    ROTTAMAZIONE
                  </span>
                )}
              </div>
              <div className="font-display text-2xl font-extrabold text-[#0B1F42] tabular-nums mt-1">
                {formatEuro(tradeIn.proposedValue)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Proposto da {tradeIn.sellerName}
                {tradeIn.isForScrapping && (
                  <>
                    {' · '}
                    <span className="font-extrabold text-[#B00014] uppercase">ROTTAMAZIONE</span>
                  </>
                )}
              </div>
            </div>

            <div
              className={`p-4 rounded-xl border ${
                isCertified
                  ? 'bg-emerald-50 border-emerald-300'
                  : 'bg-amber-50/70 border-amber-200'
              }`}
            >
              <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                {isNuova4m ? 'Valore Certificato Nuova 4M' : 'Valore Certificato Resp. Usato'}
              </div>
              <div
                className={`font-display text-2xl font-extrabold tabular-nums mt-1 ${
                  isCertified ? 'text-emerald-900' : 'text-amber-900'
                }`}
              >
                {isCertified && tradeIn.certifiedValue !== null
                  ? formatEuro(tradeIn.certifiedValue)
                  : 'In attesa'}
              </div>
              <div className="text-xs text-slate-600 mt-1">
                {isCertified
                  ? `Certificato da ${tradeIn.certifiedByName || 'Certificatore'} · ${formatTs(tradeIn.certifiedAt)}`
                  : isNuova4m
                    ? 'Riservato a M. Muffi o, in alternativa, M. Parenti'
                    : isPalmucciSpa
                      ? 'Riservato a S. Palmucci o, in alternativa, C. Mendola'
                      : 'Certificazione riservata al Responsabile Usato'}
              </div>
              {isCertified && (tradeIn.revisionCount ?? 0) > 0 && tradeIn.previousCertifiedValue != null && (
                <div className="mt-1.5 text-[11px] font-semibold text-emerald-800/90">
                  Rev. #{tradeIn.revisionCount} · Importo precedente:{' '}
                  <span className="font-mono">{formatEuro(tradeIn.previousCertifiedValue)}</span>
                </div>
              )}
            </div>

            {/* Print Certificate Card — STRICTLY ONLY AFTER CERTIFICATION */}
            <div className="p-4 rounded-xl bg-white border border-slate-200 flex flex-col justify-between gap-2.5">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Certificato Ufficiale PDF
                </div>
                {canPrintCertificate ? (
                  <p className="text-xs text-emerald-800 font-semibold mt-1">
                    Pronto per la stampa · Cod. {tradeIn.certificateCode}
                  </p>
                ) : tradeIn.isFrozen ? (
                  <p className="text-xs text-[#B00014] font-semibold mt-1 flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5 shrink-0" />
                    Stampa sospesa (pratica congelata)
                  </p>
                ) : (
                  <p className="text-xs text-slate-500 mt-1 flex items-start gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                    <span>
                      {isNuova4m
                        ? 'Stampa abilitata esclusivamente dopo la certificazione di Maurizio Muffi o Massimiliano Parenti.'
                        : isPalmucciSpa
                          ? 'Stampa abilitata esclusivamente dopo la certificazione di Stefano Palmucci o Christian Mendola.'
                          : 'Stampa abilitata esclusivamente dopo la certificazione del Responsabile Usato.'}
                    </span>
                  </p>
                )}
              </div>

              {canPrintCertificate && (
                <div className="space-y-2">
                  <div className="text-[11px] text-slate-600 leading-snug">
                    Include in pagina unica con firma unica cliente:{' '}
                    <strong className="text-[#0B1F42]">Dichiarazione IVA ({tradeIn.vatRegime})</strong>
                    {tradeIn.isFloodedVehicle === false && (
                      <>
                        {' '}
                        + <strong className="text-emerald-800">Dichiarazione Non Alluvionata</strong>
                      </>
                    )}
                    .
                  </div>
                  {tradeIn.photoCount > 0 && (
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includePhotosInPdf}
                        onChange={(e) => setIncludePhotosInPdf(e.target.checked)}
                        className="w-3.5 h-3.5 rounded border-slate-300 text-[#0B1F42]"
                      />
                      <span>Allega anche foglio foto separato ({tradeIn.photoCount} foto)</span>
                    </label>
                  )}
                  <button
                    type="button"
                    disabled={pdfBusy || loadingPhotos}
                    onClick={handleDownloadPdf}
                    className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 bg-[#0B1F42] hover:bg-[#B00014] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                  >
                    <FileDown className="w-4 h-4" />
                    {pdfBusy ? 'Generazione PDF...' : 'Stampa / Scarica Certificato PDF'}
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Reopen Certificate Controls — STRICTLY Stefano Palmucci (Palmucci SPA/SRL) & Maurizio Muffi (Nuova 4M SRL) */}
          {isCertified && !tradeIn.isFrozen && canReopen && (
            <section className="p-4 rounded-xl bg-amber-50/80 border border-amber-300 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <RotateCcw className="w-4 h-4 text-amber-800 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-xs font-bold text-[#0B1F42]">
                      Riapertura Certificato Permuta — Variazione Importo Certificato
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Riporta la pratica in stato <strong>IN ATTESA</strong> per variare l&apos;importo
                      certificato ({formatEuro(tradeIn.certifiedValue ?? 0)}) ed emettere un nuovo
                      certificato ufficiale aggiornato.
                    </p>
                  </div>
                </div>
                {!showReopenBox && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setShowReopenBox(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Riapri Certificato per Variare Importo
                  </button>
                )}
              </div>

              {showReopenBox && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2.5 border-t border-amber-200">
                  <input
                    type="text"
                    maxLength={500}
                    value={reopenNoteInput}
                    onChange={(e) => setReopenNoteInput(e.target.value)}
                    placeholder="Motivo variazione importo (opzionale, es. Nuova verifica stato d'uso o mercato)..."
                    className="flex-1 px-3 py-2 text-xs bg-white border border-amber-300 rounded-lg"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setShowReopenBox(false);
                        setReopenNoteInput('');
                      }}
                      className="px-3 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg cursor-pointer"
                    >
                      Annulla
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleReopenCertificate}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-amber-700 hover:bg-amber-800 disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      {busy ? 'Riapertura in corso...' : 'Conferma Riapertura Certificato'}
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Certification Action Panel (STRICTLY Resp. Usato ONLY when IN ATTESA) */}
          {tradeIn.status === 'IN ATTESA' && (
            <section className="rounded-xl border border-slate-200 bg-[#F8FAFC] p-5 space-y-4">
              {(tradeIn.revisionCount ?? 0) > 0 && tradeIn.previousCertifiedValue != null && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-start gap-2.5">
                  <RotateCcw className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <div className="font-bold">
                      Certificato riaperto per variazione importo (Rev. #{tradeIn.revisionCount})
                    </div>
                    <p className="text-amber-900">
                      Riaperto da <strong>{tradeIn.reopenedByName || 'Responsabile Usato'}</strong>
                      {tradeIn.reopenedAt ? ` il ${formatTs(tradeIn.reopenedAt)}` : ''} · Valore
                      certificato precedente:{' '}
                      <strong className="font-mono">
                        {formatEuro(tradeIn.previousCertifiedValue)}
                      </strong>
                      {tradeIn.previousCertificateCode
                        ? ` (Cod. annullato: ${tradeIn.previousCertificateCode})`
                        : ''}
                      {tradeIn.reopenNote ? ` · Nota: ${tradeIn.reopenNote}` : ''}
                    </p>
                  </div>
                </div>
              )}

              {canCertify && !tradeIn.isFrozen ? (
                <form onSubmit={handleCertifySubmit} className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-700" />
                      <h3 className="font-display font-bold text-sm text-[#0B1F42]">
                        {isNuova4m
                          ? 'Rilascio Certificato Ufficiale — Area Certificatore Nuova 4M S.r.l.'
                          : 'Rilascio Certificato Ufficiale — Area Responsabile Usato'}
                      </h3>
                    </div>
                    <span className="text-xs text-slate-500">
                      Firmatario: {userProfile.displayName}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                        Valore Certificato Ufficiale (€) *
                      </label>
                      <input
                        type="number"
                        required
                        min={0}
                        max={10000000}
                        value={certValueInput}
                        onChange={(e) => {
                          setCertValueInput(e.target.value);
                          setConfirmCertStep(false);
                        }}
                        className="w-full px-3 py-2 text-sm font-mono font-bold tabular-nums bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div className="md:col-span-2">
                      <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                        Note e Condizioni di Ritiro del Responsabile Usato
                      </label>
                      <input
                        type="text"
                        maxLength={1500}
                        value={managerNotesInput}
                        onChange={(e) => setManagerNotesInput(e.target.value)}
                        placeholder="Eventuali condizioni di ritiro, ripristini o scadenza validità..."
                        className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                      />
                    </div>
                  </div>

                  {(Number.parseInt(certValueInput.replace(/\D+/g, ''), 10) || 0) >=
                    TRADE_IN_WORKSHOP_TEST_THRESHOLD && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-bold text-amber-950 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={testedByWorkshopInput}
                          onChange={(e) => setTestedByWorkshopInput(e.target.checked)}
                          className="w-4 h-4 rounded border-amber-400 text-[#0B1F42]"
                        />
                        <span>Vettura provata da resp.Officina</span>
                      </label>
                      <span className="text-[11px] font-semibold text-amber-900">
                        Valore &ge; € 9.500
                      </span>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    {confirmCertStep ? (
                      <div className="text-xs font-semibold text-[#B00014] flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>
                          Confermi il rilascio irreversibile del certificato per{' '}
                          {formatEuro(Number.parseInt(certValueInput || '0', 10))}?
                        </span>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500">
                        Al rilascio verrà generato il codice univoco anti-manomissione e sbloccata la
                        stampa del certificato PDF.
                      </p>
                    )}

                    <div className="flex items-center gap-2">
                      {confirmCertStep && (
                        <button
                          type="button"
                          onClick={() => setConfirmCertStep(false)}
                          className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg cursor-pointer"
                        >
                          Modifica importo
                        </button>
                      )}
                      <button
                        type="submit"
                        disabled={busy}
                        className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        {busy
                          ? 'Certificazione in corso...'
                          : confirmCertStep
                            ? 'Conferma e Rilascia Certificato'
                            : 'Certifica Valore Permuta'}
                      </button>
                    </div>
                  </div>
                </form>
              ) : canCertify && tradeIn.isFrozen ? (
                <div className="flex items-start gap-2.5 text-xs text-red-900">
                  <Lock className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
                  <span>
                    Certificazione temporaneamente bloccata perché la pratica è stata congelata dal
                    Titolare.
                  </span>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 text-xs text-slate-600">
                  <ShieldAlert className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <span>
                    <strong>Modalità sola consultazione certificazione:</strong>{' '}
                    {isNuova4m ? (
                      <>
                        per <strong>Nuova 4M S.r.l.</strong> il rilascio del certificato ufficiale di
                        permuta è consentito esclusivamente a{' '}
                        <strong className="font-mono">{NUOVA_4M_PRIMARY_CERTIFIER_EMAIL}</strong> o,
                        in alternativa, a{' '}
                        <strong className="font-mono">{NUOVA_4M_BACKUP_CERTIFIER_EMAIL}</strong>.
                      </>
                    ) : isPalmucciSpa ? (
                      <>
                        per <strong>Dott. M. Palmucci S.p.A.</strong> il rilascio del certificato
                        ufficiale di permuta è consentito esclusivamente a{' '}
                        <strong className="font-mono">{PALMUCCI_TRADEIN_PRIMARY_CERTIFIER_EMAIL}</strong>{' '}
                        (Responsabile Usato) o, in alternativa, a{' '}
                        <strong className="font-mono">{PALMUCCI_TRADEIN_BACKUP_CERTIFIER_EMAIL}</strong>.
                      </>
                    ) : (
                      <>
                        il rilascio del certificato ufficiale di permuta è consentito{' '}
                        <strong>esclusivamente al Responsabile Usato</strong> (non abilitato per il
                        profilo corrente).
                      </>
                    )}
                  </span>
                </div>
              )}
            </section>
          )}

          {/* Certified Manager Notes */}
          {isCertified && tradeIn.managerNotes && (
            <section className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-1">
              <div className="text-xs font-bold text-emerald-900">
                Note e Condizioni del Responsabile Usato
              </div>
              <p className="text-sm text-slate-800 whitespace-pre-wrap">{tradeIn.managerNotes}</p>
            </section>
          )}

          {/* Titolare-ONLY Freeze Controls */}
          {canFreeze && !tradeIn.isFrozen && (
            <section className="p-4 rounded-xl bg-white border border-slate-200 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#0B1F42]">
                  <Snowflake className="w-4 h-4 text-[#B00014]" />
                  <span>Controllo Direzione (Titolare) — Congelamento / Blocco Pratica</span>
                </div>
                {!showFreezeBox && (
                  <button
                    type="button"
                    onClick={() => setShowFreezeBox(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#B00014] bg-red-50 hover:bg-red-100 border border-red-200 rounded-lg cursor-pointer"
                  >
                    <Snowflake className="w-3.5 h-3.5" />
                    Congela / Blocca Pratica
                  </button>
                )}
              </div>

              {showFreezeBox && (
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2 border-t border-slate-200">
                  <input
                    type="text"
                    maxLength={500}
                    value={freezeNoteInput}
                    onChange={(e) => setFreezeNoteInput(e.target.value)}
                    placeholder="Motivo del blocco/congelamento (es. Verifica quotazione / controllo sinistri)..."
                    className="flex-1 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowFreezeBox(false)}
                      className="px-3 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg cursor-pointer"
                    >
                      Annulla
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleToggleFreeze(true)}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-[#B00014] hover:bg-[#930011] disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      Conferma Blocco
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}

          {/* Complete Technical Details Table */}
          <section className="space-y-3">
            <h3 className="font-display font-bold text-sm text-[#0B1F42] pb-1.5 border-b border-slate-200">
              Dati Trattativa e Scheda Tecnica Permuta
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-3 text-xs">
              <div>
                <div className="text-slate-500">
                  {tradeIn.customerType === 'AZIENDA' ? 'Ragione Sociale' : 'Cliente Acquirente'}{' '}
                  <span className="text-[10px] font-semibold text-slate-400">
                    ({getClientEntityLabel(tradeIn.customerType)})
                  </span>
                </div>
                <div className="font-semibold text-[#0B1F42] mt-0.5">{tradeIn.customerName}</div>
              </div>
              <div>
                <div className="text-slate-500">Acquisto</div>
                <div className="font-semibold text-[#0B1F42] mt-0.5">
                  {tradeIn.purchaseType} · {tradeIn.purchasedModel}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Consulente Vendite</div>
                <div className="font-semibold text-[#0B1F42] mt-0.5">{tradeIn.sellerName}</div>
              </div>
              <div>
                <div className="text-slate-500">Targa</div>
                <div className="font-mono font-bold text-[#0B1F42] mt-0.5">
                  {tradeIn.licensePlate}
                </div>
              </div>
              {(tradeIn.company === 'NUOVA 4M SRL' || tradeIn.tradeInColor) && (
                <div>
                  <div className="text-slate-500">Colore Vettura</div>
                  <div className="font-semibold text-[#0B1F42] mt-0.5">
                    {tradeIn.tradeInColor || '—'}
                  </div>
                </div>
              )}
              <div>
                <div className="text-slate-500">Immatricolazione</div>
                <div className="font-semibold text-[#0B1F42] mt-0.5 tabular-nums">
                  {formatItalianDate(tradeIn.registrationDate)} (Anno {tradeIn.registrationYear})
                </div>
              </div>
              <div>
                <div className="text-slate-500">Scadenza Revisione</div>
                <div className="font-semibold text-[#0B1F42] mt-0.5 tabular-nums">
                  {tradeIn.revisionExpiryDate ? formatItalianDate(tradeIn.revisionExpiryDate) : '—'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Chilometraggio</div>
                <div className="font-mono font-semibold text-[#0B1F42] mt-0.5 tabular-nums">
                  {formatItalianNumber(tradeIn.mileageKm, 0)} km
                </div>
              </div>
              <div>
                <div className="text-slate-500">Alimentazione e Cambio</div>
                <div className="font-semibold text-[#0B1F42] mt-0.5">{tradeIn.fuelAndGearbox}</div>
              </div>
              <div>
                <div className="text-slate-500">Regime IVA</div>
                <div className="font-semibold text-[#0B1F42] mt-0.5">{tradeIn.vatRegime}</div>
              </div>
              <div>
                <div className="text-slate-500">Intestatario Permuta</div>
                <div className="font-semibold text-[#0B1F42] mt-0.5 flex flex-wrap items-center gap-1.5">
                  <span>{tradeIn.tradeInOwner}</span>
                  {tradeIn.tradeInOwner.trim().toLowerCase() !==
                    tradeIn.customerName.trim().toLowerCase() && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-bold">
                      Diverso da acquirente
                    </span>
                  )}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Pneumatici Residui</div>
                <div className="font-mono font-semibold text-[#0B1F42] mt-0.5 tabular-nums">
                  {tradeIn.tireConditionPercent}%
                </div>
              </div>
              <div>
                <div className="text-slate-500">Doppia Chiave</div>
                <div className="font-semibold text-[#0B1F42] mt-0.5">
                  {tradeIn.hasSpareKey ? 'Presente' : 'Assente'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Vettura da Rivendere a</div>
                <div className="font-semibold text-[#0B1F42] mt-0.5">
                  {tradeIn.resaleChannel || '—'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Data Rientro Previsto</div>
                <div className="font-semibold text-[#0B1F42] mt-0.5 tabular-nums">
                  {tradeIn.expectedReturnDate ? formatItalianDate(tradeIn.expectedReturnDate) : '—'}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Vettura Alluvionata</div>
                <div className="font-semibold mt-0.5">
                  {tradeIn.isFloodedVehicle === true ? (
                    <span className="text-[#B00014] font-bold">Sì (veicolo alluvionato)</span>
                  ) : tradeIn.isFloodedVehicle === false ? (
                    <span className="text-emerald-700 font-bold">
                      No (dichiarazione inclusa nel PDF)
                    </span>
                  ) : (
                    <span className="text-slate-500">—</span>
                  )}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Ritiro con Carroattrezzi</div>
                <div className="font-semibold text-[#0B1F42] mt-0.5">
                  {tradeIn.requiresTowTruck ? 'Sì — Richiesto' : 'No'}
                </div>
              </div>
              {((tradeIn.certifiedValue ?? tradeIn.proposedValue) >=
                TRADE_IN_WORKSHOP_TEST_THRESHOLD ||
                tradeIn.testedByWorkshopManager) && (
                <div>
                  <div className="text-slate-500">Prova Officina (&ge; € 9.500)</div>
                  <div className="font-semibold mt-0.5">
                    {tradeIn.testedByWorkshopManager ? (
                      <span className="text-emerald-700 font-bold">
                        Vettura provata da resp.Officina (Sì)
                      </span>
                    ) : (
                      <span className="text-amber-700 font-bold">Non ancora spuntata</span>
                    )}
                  </div>
                </div>
              )}
              <div>
                <div className="text-slate-500">Flags Operativi</div>
                <div className="font-semibold text-[#0B1F42] mt-0.5 flex flex-wrap items-center gap-1.5">
                  {tradeIn.isForScrapping && (
                    <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#B00014] text-white text-[11px] font-extrabold uppercase tracking-wider">
                      ROTTAMAZIONE
                    </span>
                  )}
                  {tradeIn.isVgfReturn && <span>Rientro VGF</span>}
                  {!tradeIn.isForScrapping && !tradeIn.isVgfReturn && <span>Ritiro ordinario</span>}
                </div>
              </div>
            </div>

            {tradeIn.conditionNotes && (
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200 text-xs">
                <div className="font-semibold text-[#0B1F42] mb-1">Note Stato d&apos;Uso</div>
                <p className="text-slate-700 whitespace-pre-wrap leading-relaxed">
                  {tradeIn.conditionNotes}
                </p>
              </div>
            )}
          </section>

          {/* Damage Map (Read-Only) */}
          <section className="space-y-3">
            <h3 className="font-display font-bold text-sm text-[#0B1F42] pb-1.5 border-b border-slate-200">
              Mappa Danni Carrozzeria ({tradeIn.damageMarkers.length})
            </h3>
            <CarDamageMap markers={tradeIn.damageMarkers} readOnly />
          </section>

          {/* Photo Dossier Gallery */}
          <section className="space-y-3">
            <div className="flex items-center justify-between pb-1.5 border-b border-slate-200">
              <h3 className="font-display font-bold text-sm text-[#0B1F42] flex items-center gap-2">
                <Camera className="w-4 h-4 text-[#B00014]" />
                Dossier Fotografico ({tradeIn.photoCount} foto)
              </h3>
            </div>

            {loadingPhotos ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {Array.from({ length: Math.min(tradeIn.photoCount || 3, 6) }).map((_, i) => (
                  <div
                    key={i}
                    className="aspect-[4/3] rounded-xl bg-slate-100 animate-pulse border border-slate-200"
                  />
                ))}
              </div>
            ) : tradeIn.photoCount === 0 ? (
              <p className="text-xs text-slate-500">Nessuna fotografia allegata a questa pratica.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {TRADE_IN_PHOTO_SLOTS.filter((slot) => Boolean(photos[slot.key])).map((slot) => {
                  const src = photos[slot.key] as string;
                  return (
                    <button
                      key={slot.key}
                      type="button"
                      onClick={() => setLightboxPhoto({ label: slot.label, src })}
                      className="group text-left border border-slate-200 rounded-xl overflow-hidden bg-white hover:border-[#0B1F42] transition-colors cursor-pointer"
                    >
                      <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                        <img
                          src={src}
                          alt={slot.label}
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                        />
                      </div>
                      <div className="px-2.5 py-1.5 text-xs font-semibold text-[#0B1F42]">
                        {slot.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          </div>
        </div>
      </div>

      {/* Lightbox Photo Preview */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/85 flex items-center justify-center p-4"
          onClick={() => setLightboxPhoto(null)}
        >
          <div
            className="max-w-3xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-[#0B1F42] px-4 py-3 flex items-center justify-between text-white">
              <span className="font-display font-bold text-sm">{lightboxPhoto.label}</span>
              <button
                type="button"
                onClick={() => setLightboxPhoto(null)}
                className="p-1 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="bg-slate-900 flex items-center justify-center p-2">
              <img
                src={lightboxPhoto.src}
                alt={lightboxPhoto.label}
                className="max-h-[75vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
