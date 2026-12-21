import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Mail,
  Send,
  UserCheck,
  X,
} from 'lucide-react';
import { SUITE_ROLE_META } from '../../constants/packages';
import {
  BACKOFFICE_MESSAGE_CATEGORY_LABELS,
  BACKOFFICE_MESSAGE_DEPARTMENT_LABELS,
  canUserManageBackOfficeMessages,
  createBackOfficeMessage,
  getAllowedMessageCompanies,
} from '../../services/backOfficeMessageService';
import { companyToSocieta } from '../../services/riepilogoScontiService';
import { subscribeActiveStaffDirectory } from '../../services/vgfService';
import type {
  BackOfficeMessageCategory,
  BackOfficeMessageDepartment,
  BackOfficeMessageDoc,
  BackOfficeMessagePriority,
  StaffDirectoryEntryDoc,
  TradeInCompany,
  UserProfileDoc,
} from '../../types';

export interface BackOfficeMessagePrefill {
  company?: TradeInCompany;
  reparto?: BackOfficeMessageDepartment;
  categoria?: BackOfficeMessageCategory;
  priorita?: BackOfficeMessagePriority;
  recipientUid?: string;
  recipientName?: string;
  clienteRiferimento?: string;
  veicoloRiferimento?: string;
  praticaRiferimento?: string;
  oggetto?: string;
  messaggio?: string;
}

interface BackOfficeMessageComposerModalProps {
  userProfile: UserProfileDoc;
  prefill?: BackOfficeMessagePrefill;
  onClose: () => void;
  onSent?: (created: BackOfficeMessageDoc) => void;
}

const QUICK_TEMPLATES: Array<{
  label: string;
  categoria: BackOfficeMessageCategory;
  oggetto: string;
  messaggio: string;
}> = [
  {
    label: 'Documenti mancanti',
    categoria: 'DOCUMENTAZIONE_MANCANTE',
    oggetto: 'Documentazione mancante su contratto di vendita',
    messaggio:
      'Ciao, sulla pratica indicata manca della documentazione necessaria per completare l’istruttoria (es. documento di identità / codice fiscale / firma cliente / allegati). Puoi integrarla appena possibile?',
  },
  {
    label: 'Contratto da correggere',
    categoria: 'CORREZIONE_CONTRATTO',
    oggetto: 'Contratto di vendita da verificare e correggere',
    messaggio:
      'Ciao, controllando il contratto di vendita indicato abbiamo rilevato una discrepanza da sistemare. Ti chiediamo di verificare e aggiornare la pratica.',
  },
  {
    label: 'Riepilogo Sconti',
    categoria: 'RIEPILOGO_SCONTI',
    oggetto: 'Segnalazione su Riepilogo Sconti',
    messaggio:
      'Ciao, riguardo al Riepilogo Sconti indicato ti segnaliamo la seguente rettifica da verificare:',
  },
  {
    label: 'Finanziamento / Permuta',
    categoria: 'FINANZIAMENTO',
    oggetto: 'Verifica dati finanziamento / permuta',
    messaggio:
      'Ciao, sulla pratica in oggetto servono i seguenti chiarimenti/documenti relativi al finanziamento o alla permuta:',
  },
];

const SELLER_PRIORITY_ROLES = new Set([
  'venditore_palmucci',
  'venditore_nuova4m',
  'venditore',
  'venditore_nuovo',
  'venditore_usato',
  'resp_vendite_palmucci',
  'resp_vendite_nuova4m',
  'resp_veicoli_commerciali_palmucci',
  'resp_nuovo',
  'resp_usato',
  'resp_nuovo_nuova4m',
  'resp_usato_nuova4m',
]);

export const BackOfficeMessageComposerModal: React.FC<BackOfficeMessageComposerModalProps> = ({
  userProfile,
  prefill,
  onClose,
  onSent,
}) => {
  const allowedCompanies = useMemo(
    () => getAllowedMessageCompanies(userProfile),
    [userProfile]
  );

  const defaultCompany: TradeInCompany = useMemo(() => {
    if (prefill?.company && allowedCompanies.includes(prefill.company)) {
      return prefill.company;
    }
    return allowedCompanies[0] || 'PALMUCCI SPA';
  }, [prefill?.company, allowedCompanies]);

  const [staffList, setStaffList] = useState<StaffDirectoryEntryDoc[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(true);
  const [recipientFilter, setRecipientFilter] = useState('');

  const [company, setCompany] = useState<TradeInCompany>(defaultCompany);
  const [reparto, setReparto] = useState<BackOfficeMessageDepartment>(
    prefill?.reparto ?? 'NUOVO_KM0'
  );
  const [categoria, setCategoria] = useState<BackOfficeMessageCategory>(
    prefill?.categoria ?? 'DOCUMENTAZIONE_MANCANTE'
  );
  const [priorita, setPriorita] = useState<BackOfficeMessagePriority>(
    prefill?.priorita ?? 'NORMALE'
  );
  const [recipientUid, setRecipientUid] = useState<string>(prefill?.recipientUid ?? '');
  const [recipientNameFallback, setRecipientNameFallback] = useState<string>(
    prefill?.recipientName ?? ''
  );
  const [clienteRiferimento, setClienteRiferimento] = useState<string>(
    prefill?.clienteRiferimento ?? ''
  );
  const [veicoloRiferimento, setVeicoloRiferimento] = useState<string>(
    prefill?.veicoloRiferimento ?? ''
  );
  const [praticaRiferimento, setPraticaRiferimento] = useState<string>(
    prefill?.praticaRiferimento ?? ''
  );
  const [oggetto, setOggetto] = useState<string>(prefill?.oggetto ?? '');
  const [messaggio, setMessaggio] = useState<string>(prefill?.messaggio ?? '');

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribeActiveStaffDirectory(
      (list) => {
        setStaffList(list);
        setLoadingStaff(false);
      },
      () => {
        setLoadingStaff(false);
      }
    );
    return () => unsub();
  }, []);

  const selectableRecipients = useMemo(() => {
    const q = recipientFilter.trim().toLowerCase();
    const sorted = [...staffList].sort((a, b) => {
      const aSeller = SELLER_PRIORITY_ROLES.has(a.role) ? 0 : 1;
      const bSeller = SELLER_PRIORITY_ROLES.has(b.role) ? 0 : 1;
      if (aSeller !== bSeller) return aSeller - bSeller;
      return a.displayName.localeCompare(b.displayName);
    });
    if (!q) return sorted;
    return sorted.filter((s) =>
      `${s.displayName} ${s.sede} ${SUITE_ROLE_META[s.role]?.label || s.role}`
        .toLowerCase()
        .includes(q)
    );
  }, [staffList, recipientFilter]);

  const selectedStaff = useMemo(
    () => staffList.find((s) => s.uid === recipientUid) ?? null,
    [staffList, recipientUid]
  );

  if (!canUserManageBackOfficeMessages(userProfile)) {
    return null;
  }

  const handleApplyTemplate = (tpl: (typeof QUICK_TEMPLATES)[number]) => {
    setCategoria(tpl.categoria);
    if (!oggetto.trim()) setOggetto(tpl.oggetto);
    if (!messaggio.trim()) setMessaggio(tpl.messaggio);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    const targetUid = recipientUid.trim();
    const targetName = selectedStaff?.displayName || recipientNameFallback.trim();
    if (!targetUid || !targetName) {
      setErrorMsg('Seleziona il venditore destinatario del messaggio.');
      return;
    }
    if (!oggetto.trim()) {
      setErrorMsg('Inserisci un oggetto chiaro per la segnalazione.');
      return;
    }
    if (!messaggio.trim()) {
      setErrorMsg('Scrivi il testo del messaggio per il venditore.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createBackOfficeMessage(
        {
          company,
          reparto,
          categoria,
          priorita,
          recipientUid: targetUid,
          recipientName: targetName,
          clienteRiferimento,
          veicoloRiferimento,
          praticaRiferimento,
          oggetto,
          messaggio,
        },
        userProfile
      );
      setSuccessMsg(`Messaggio inviato a ${targetName}. Il venditore riceverà subito la notifica nella Suite.`);
      if (onSent) onSent(created);
      window.setTimeout(() => {
        onClose();
      }, 650);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Errore durante l’invio del messaggio al venditore.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-auto max-h-[93vh] flex flex-col">
        {/* Header */}
        <div className="bg-[#0B1F42] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#B00014] text-white flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-extrabold tracking-tight truncate">
                Invia Messaggio / Segnalazione a Venditore
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                Notifica immediata nella Suite · Gestione esclusiva Back Office &amp; Direzione
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Chiudi finestra messaggio"
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4 flex-1 bg-[#F8FAFC]">
          {errorMsg && (
            <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-red-50 border border-red-200 text-[#B00014] text-xs font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}
          {successMsg && (
            <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Destinatario Venditore */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-extrabold uppercase tracking-wider text-[#0B1F42] flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-[#B00014]" />
                <span>
                  Venditore Destinatario <span className="text-[#B00014]">*</span>
                </span>
              </label>
              {!prefill?.recipientUid && staffList.length > 6 && (
                <input
                  type="text"
                  value={recipientFilter}
                  onChange={(e) => setRecipientFilter(e.target.value)}
                  placeholder="Cerca venditore..."
                  className="text-xs px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-[#0B1F42] outline-none w-44"
                />
              )}
            </div>

            {loadingStaff ? (
              <div className="text-xs text-slate-500 flex items-center gap-2 py-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Caricamento elenco venditori attivi...</span>
              </div>
            ) : (
              <select
                required
                value={recipientUid}
                onChange={(e) => {
                  const uid = e.target.value;
                  setRecipientUid(uid);
                  const found = staffList.find((s) => s.uid === uid);
                  if (found) setRecipientNameFallback(found.displayName);
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-900 outline-none focus:border-[#0B1F42]"
              >
                <option value="">— Seleziona il venditore destinatario —</option>
                {prefill?.recipientUid &&
                  !staffList.some((s) => s.uid === prefill.recipientUid) && (
                    <option value={prefill.recipientUid}>
                      {prefill.recipientName || 'Venditore pratica'} (pratica selezionata)
                    </option>
                  )}
                {selectableRecipients.map((person) => (
                  <option key={person.uid} value={person.uid}>
                    {person.displayName} · {SUITE_ROLE_META[person.role]?.shortLabel || person.role} ·{' '}
                    {person.sede}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Contesto: Società, Reparto, Categoria, Priorità */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                Società
              </label>
              <select
                value={company}
                onChange={(e) => setCompany(e.target.value as TradeInCompany)}
                disabled={allowedCompanies.length <= 1}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-[#0B1F42] disabled:bg-slate-100"
              >
                {allowedCompanies.map((c) => (
                  <option key={c} value={c}>
                    {companyToSocieta(c)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                Reparto Contratto
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['NUOVO_KM0', 'USATO', 'GENERALE'] as BackOfficeMessageDepartment[]).map((dep) => (
                  <button
                    key={dep}
                    type="button"
                    onClick={() => setReparto(dep)}
                    className={`px-2 py-2 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                      reparto === dep
                        ? dep === 'USATO'
                          ? 'bg-[#B00014] border-[#B00014] text-white'
                          : 'bg-[#0B1F42] border-[#0B1F42] text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-400'
                    }`}
                  >
                    {dep === 'NUOVO_KM0' ? 'Nuovo/Km0' : dep === 'USATO' ? 'Usato' : 'Generale'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                Motivo / Categoria
              </label>
              <select
                value={categoria}
                onChange={(e) => setCategoria(e.target.value as BackOfficeMessageCategory)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-[#0B1F42]"
              >
                {(
                  Object.keys(BACKOFFICE_MESSAGE_CATEGORY_LABELS) as BackOfficeMessageCategory[]
                ).map((cat) => (
                  <option key={cat} value={cat}>
                    {BACKOFFICE_MESSAGE_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 mb-1">
                Priorità
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setPriorita('NORMALE')}
                  className={`px-3 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    priorita === 'NORMALE'
                      ? 'bg-[#0B1F42] border-[#0B1F42] text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-400'
                  }`}
                >
                  Normale
                </button>
                <button
                  type="button"
                  onClick={() => setPriorita('URGENTE')}
                  className={`px-3 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    priorita === 'URGENTE'
                      ? 'bg-[#B00014] border-[#B00014] text-white'
                      : 'bg-red-50/50 border-red-200 text-[#B00014] hover:bg-red-50'
                  }`}
                >
                  Urgente
                </button>
              </div>
            </div>
          </div>

          {/* Riferimenti Pratica (Opzionali) */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
              Riferimenti Pratica / Contratto (tutti opzionali)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Cliente (Cognome Nome)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={clienteRiferimento}
                  onChange={(e) => setClienteRiferimento(e.target.value)}
                  placeholder="Es. Rossi Mario"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 outline-none focus:border-[#0B1F42]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Veicolo / Targa
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={veicoloRiferimento}
                  onChange={(e) => setVeicoloRiferimento(e.target.value)}
                  placeholder="Es. Fiat Panda · AB123CD"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 outline-none focus:border-[#0B1F42]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  N. Contratto / Protocollo
                </label>
                <input
                  type="text"
                  maxLength={60}
                  value={praticaRiferimento}
                  onChange={(e) => setPraticaRiferimento(e.target.value)}
                  placeholder="Es. RS-2026-... o Contr. 412"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-mono text-slate-900 outline-none focus:border-[#0B1F42]"
                />
              </div>
            </div>
          </div>

          {/* Messaggio */}
          <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#0B1F42]">
                Testo Messaggio ({BACKOFFICE_MESSAGE_DEPARTMENT_LABELS[reparto]})
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => handleApplyTemplate(tpl)}
                    className="px-2 py-1 rounded-md bg-slate-100 hover:bg-[#0B1F42] text-[10px] font-bold text-slate-700 hover:text-white transition-colors cursor-pointer"
                  >
                    + {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Oggetto <span className="text-[#B00014]">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={oggetto}
                onChange={(e) => setOggetto(e.target.value)}
                placeholder="Es. Manca carta identità / contratto da rettificare..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 outline-none focus:border-[#0B1F42]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                Messaggio per il Venditore <span className="text-[#B00014]">*</span>
              </label>
              <textarea
                required
                rows={4}
                maxLength={2000}
                value={messaggio}
                onChange={(e) => setMessaggio(e.target.value)}
                placeholder="Specifica chiaramente quali documenti mancano, cosa correggere sul contratto di vendita o qualsiasi altra comunicazione utile..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-[#0B1F42] leading-relaxed"
              />
              <div className="text-[10px] text-slate-400 text-right font-mono mt-0.5">
                {messaggio.length} / 2000
              </div>
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer disabled:opacity-50"
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#B00014] hover:bg-[#8E0010] text-white text-xs font-bold transition-colors cursor-pointer shadow-sm disabled:opacity-50"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              <span>Invia Messaggio al Venditore</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
