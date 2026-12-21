import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Building2,
  Clock,
  FileSignature,
  Loader2,
  MessageSquare,
  Send,
  UserCheck,
  X,
} from 'lucide-react';
import {
  FINANCING_STATUS_META,
  FINANCING_WORKFLOW_STEPS,
  formatStepDateTimeIt,
  getBackOfficeTargetForCompany,
  getEffectiveFinancingStatus,
  getFinancingWorkflowStepDefinition,
  updateFinancingApplicationStep,
  type UpdateFinancingStepResult,
} from '../../services/financingApplicationService';
import type {
  FinancingApplicationDoc,
  FinancingStepCode,
  UserProfileDoc,
} from '../../types';

interface FinancingStepUpdateModalProps {
  application: FinancingApplicationDoc;
  userProfile: UserProfileDoc;
  onClose: () => void;
  onStepSaved?: (result: UpdateFinancingStepResult) => void;
}

function getDefaultStepForApplication(app: FinancingApplicationDoc): FinancingStepCode {
  const effectiveStatus = getEffectiveFinancingStatus(app);
  if (effectiveStatus === 'IN_VALUTAZIONE') return 'IN_ISTRUTTORIA_FINANZIARIA';
  if (effectiveStatus === 'IN_LAVORAZIONE') return 'APPROVATA_DELIBERATA';
  if (effectiveStatus === 'INTEGRAZIONE_RICHIESTA') return 'IN_ISTRUTTORIA_FINANZIARIA';
  if (effectiveStatus === 'APPROVATA') {
    return app.lastStepCode === 'CONTRATTO_INVIATO_FIRMA'
      ? 'LIQUIDATA'
      : 'CONTRATTO_INVIATO_FIRMA';
  }
  return 'NOTA_AGGIORNAMENTO';
}

export const FinancingStepUpdateModal: React.FC<FinancingStepUpdateModalProps> = ({
  application,
  userProfile,
  onClose,
  onStepSaved,
}) => {
  const [stepCode, setStepCode] = useState<FinancingStepCode>(() =>
    getDefaultStepForApplication(application)
  );
  const [numeroContratto, setNumeroContratto] = useState<string>(
    application.numeroContrattoFinanziamento || ''
  );
  const [comment, setComment] = useState<string>('');
  const [notifyBackOffice, setNotifyBackOffice] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const selectedStep = useMemo(
    () => getFinancingWorkflowStepDefinition(stepCode) ?? FINANCING_WORKFLOW_STEPS[0],
    [stepCode]
  );

  const boTarget = useMemo(
    () => getBackOfficeTargetForCompany(application.company),
    [application.company]
  );

  const resultingStatus =
    selectedStep.targetStatus === 'KEEP_CURRENT'
      ? getEffectiveFinancingStatus(application)
      : selectedStep.targetStatus;
  const resultingStatusMeta = FINANCING_STATUS_META[resultingStatus];
  const nowPreview = useMemo(() => formatStepDateTimeIt(new Date()), []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (selectedStep.requireComment && !comment.trim()) {
      setError(`Inserisci un commento operativo per lo step "${selectedStep.label}".`);
      return;
    }

    setSaving(true);
    try {
      const result = await updateFinancingApplicationStep(
        application,
        {
          stepCode,
          comment,
          numeroContrattoFinanziamento: numeroContratto,
          notifyBackOffice,
        },
        userProfile
      );

      onStepSaved?.(result);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Errore durante il salvataggio della variazione step.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] bg-slate-900/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Aggiorna Step Pratica Finanziamento"
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden my-auto">
        {/* Header */}
        <header className="px-5 py-4 bg-[#0B1F42] text-white flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs font-bold bg-white/15 px-2 py-0.5 rounded">
                {application.protocollo}
              </span>
              <span className="text-[11px] text-slate-300">{application.societa}</span>
            </div>
            <h2 className="font-display text-base sm:text-lg font-extrabold mt-1 truncate">
              Aggiorna Step Pratica · {application.clienteLabel}
            </h2>
            <p className="text-[11px] text-slate-300 truncate">
              {application.veicoloLabel} · Venditore:{' '}
              <strong className="text-white">{application.sellerName}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0"
            aria-label="Chiudi"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        <form onSubmit={handleSave} className="p-5 sm:p-6 space-y-4">
          {/* Auto date & resulting status preview */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div className="inline-flex items-center gap-1.5 text-slate-600">
              <Clock className="w-3.5 h-3.5 text-[#B00014]" />
              <span>
                Data variazione registrata automaticamente:{' '}
                <strong className="font-mono text-[#0B1F42]">{nowPreview}</strong>
              </span>
            </div>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold border ${resultingStatusMeta.badgeCls}`}
            >
              Stato: {resultingStatusMeta.label}
            </span>
          </div>

          {/* Step selection */}
          <div>
            <label className="block text-xs font-bold text-[#0B1F42] mb-1.5">
              Tipo di Variazione / Step Richiesta <span className="text-[#B00014]">*</span>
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
            <p className="text-[11px] text-slate-500 mt-1">{selectedStep.description}</p>
          </div>

          {/* Back Office Financing Contract Number */}
          <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200/80 space-y-1.5">
            <label className="flex items-center justify-between text-xs font-bold text-[#0B1F42]">
              <span className="inline-flex items-center gap-1.5">
                <FileSignature className="w-3.5 h-3.5 text-[#B00014]" />
                <span>Numero Contratto Finanziamento</span>
              </span>
              <span className="text-[10px] font-semibold text-blue-800 uppercase">
                Riservato Back Office
              </span>
            </label>
            <input
              type="text"
              value={numeroContratto}
              onChange={(e) => setNumeroContratto(e.target.value.toUpperCase().slice(0, 80))}
              placeholder="Es. 2026/FIN-0048192 (inserito dal Back Office dopo invio)"
              maxLength={80}
              className="w-full px-3 py-2 text-sm font-mono uppercase border border-slate-300 rounded-lg bg-white text-[#0B1F42] focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/20 focus:border-[#0B1F42]"
            />
          </div>

          {/* Comment */}
          <div>
            <label className="block text-xs font-bold text-[#0B1F42] mb-1">
              Commento / Dettaglio Variazione{' '}
              {selectedStep.requireComment ? (
                <span className="text-[#B00014]">*</span>
              ) : (
                <span className="text-slate-400 font-normal">(opzionale)</span>
              )}
            </label>
            <textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              rows={3}
              maxLength={1500}
              placeholder="Es. Pratica deliberata con codice contratto..., oppure indicare documenti mancanti o motivo annullamento..."
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/20 focus:border-[#0B1F42]"
            />
          </div>

          {/* Automatic In-App Communication Routing */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-extrabold text-[#0B1F42]">
              <MessageSquare className="w-4 h-4 text-[#B00014] shrink-0" />
              <span>Invio automatico in sezione “Comunicazione Finanziamenti”</span>
            </div>

            <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-950">
              <UserCheck className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                Destinatario automatico: <strong>{application.sellerName}</strong> (venditore che ha
                creato il finanziamento)
              </span>
            </div>

            <label className="flex items-start gap-2.5 px-3 py-2.5 rounded-lg bg-white border border-slate-200 hover:border-[#0B1F42]/40 text-xs text-[#0B1F42] cursor-pointer transition-colors">
              <input
                type="checkbox"
                checked={notifyBackOffice}
                onChange={(e) => setNotifyBackOffice(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded border-slate-300 text-[#B00014] focus:ring-[#B00014]"
              />
              <span className="space-y-0.5">
                <span className="font-bold flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-[#B00014] shrink-0" />
                  <span>Invia comunicazione anche ai {boTarget.label}</span>
                </span>
                <span className="block text-[11px] text-slate-500">
                  Opzionale: seleziona per indirizzare questa variazione anche ai referenti Back
                  Office di {application.societa}.
                </span>
              </span>
            </label>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#B00014] hover:bg-[#930011] disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer shadow-sm"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>Salva Step e Invia Comunicazione</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
