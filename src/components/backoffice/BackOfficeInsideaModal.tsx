import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Car,
  CheckCircle2,
  FileText,
  Plus,
  Printer,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import {
  BO_SALE_COMPANY_META,
  isFiManagerUser,
} from '../../services/backOfficeSalesService';
import {
  buildInsideaDraftFromSale,
  buildRenewalDraftFromPractice,
  computeInsideaPolicyLine,
  computeInsideaPracticeTotals,
  createBackOfficeInsideaPractice,
  createInsideaPolicyLineId,
  getInsideaProtocolPreview,
  INSIDEA_FLEX_FREE_RENEWALS_LIMIT,
  INSIDEA_ORIGIN_LABELS,
  INSIDEA_POLICY_TYPE_OPTIONS,
  MAX_INSIDEA_POLICIES_PER_PRACTICE,
  printInsideaPracticeArchivioPdf,
  updateBackOfficeInsideaPractice,
} from '../../services/backOfficeInsideaService';
import {
  PISTOIA_SALONE_GROUP_NAME,
  PISTOIA_SALONE_MEMBERS_LABEL,
  isPistoiaSaloneIndividualName,
  isPistoiaSaloneMemberName,
} from '../../utils/sellerGrouping';
import type {
  BackOfficeInsideaOriginType,
  BackOfficeInsideaPolicyLine,
  BackOfficeInsideaPolicyMode,
  BackOfficeInsideaPolicyType,
  BackOfficeInsideaPracticeDoc,
  BackOfficeInsideaPracticeDraft,
  BackOfficeSaleCompany,
  BackOfficeSaleDoc,
  UserProfileDoc,
} from '../../types';

export type BackOfficeInsideaModalContext =
  | { kind: 'from_sale'; sale: BackOfficeSaleDoc }
  | { kind: 'manual'; defaultOrigin: 'RINNOVO_MANUALE' | 'PRATICA_VECCHIA' }
  | { kind: 'renewal_from_practice'; practice: BackOfficeInsideaPracticeDoc }
  | { kind: 'edit'; practice: BackOfficeInsideaPracticeDoc };

interface BackOfficeInsideaModalProps {
  open: boolean;
  context: BackOfficeInsideaModalContext | null;
  company: BackOfficeSaleCompany;
  userProfile: UserProfileDoc;
  onClose: () => void;
  onSaved?: (result: { protocollo: string; action: 'created' | 'updated' }) => void;
}

function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatEur(n: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(n) || 0);
}

function createEmptyManualDraft(
  company: BackOfficeSaleCompany,
  originType: 'RINNOVO_MANUALE' | 'PRATICA_VECCHIA'
): BackOfficeInsideaPracticeDraft {
  const today = getTodayIso();
  const isRinnovo = originType === 'RINNOVO_MANUALE';
  const defaultLine = computeInsideaPolicyLine({
    id: createInsideaPolicyLineId(),
    tipoPolizza: 'FLEXY',
    nome: 'Insidea Flexy',
    modalita: 'VENDITA',
    numeroRinnovo: isRinnovo ? 1 : 0,
    durataMesi: 12,
    importoFatturato: 0,
    provvigionePerc: 45,
  });

  return {
    company,
    originType,
    sourceSaleId: '',
    numeroContratto: '',
    modalitaPagamentoOrigine: '',
    dataAttivazione: today,
    codiceCliente: '',
    clienteNome: '',
    venditoreNome: '',
    sede: BO_SALE_COMPANY_META[company]?.defaultSede || '',
    marca: '',
    modello: '',
    targa: '',
    telaio: '',
    polizze: [
      {
        id: defaultLine.id,
        tipoPolizza: defaultLine.tipoPolizza,
        nome: defaultLine.nome,
        modalita: defaultLine.modalita,
        numeroRinnovo: defaultLine.numeroRinnovo,
        durataMesi: defaultLine.durataMesi,
        importoFatturato: defaultLine.importoFatturato,
        provvigionePerc: defaultLine.provvigionePerc,
        provvigioneImporto: defaultLine.provvigioneImporto,
      },
    ],
    note: '',
  };
}

export const BackOfficeInsideaModal: React.FC<BackOfficeInsideaModalProps> = ({
  open,
  context,
  company,
  userProfile,
  onClose,
  onSaved,
}) => {
  const canEdit = useMemo(() => isFiManagerUser(userProfile), [userProfile]);
  const [draft, setDraft] = useState<BackOfficeInsideaPracticeDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !context) {
      setDraft(null);
      setErrorMsg(null);
      setSaving(false);
      return;
    }

    const today = getTodayIso();
    if (context.kind === 'from_sale') {
      setDraft(buildInsideaDraftFromSale(context.sale, today));
    } else if (context.kind === 'renewal_from_practice') {
      setDraft(buildRenewalDraftFromPractice(context.practice, today));
    } else if (context.kind === 'edit') {
      const p = context.practice;
      setDraft({
        company: p.company,
        originType: p.originType,
        sourceSaleId: p.sourceSaleId || '',
        numeroContratto: p.numeroContratto || '',
        modalitaPagamentoOrigine: p.modalitaPagamentoOrigine || '',
        dataAttivazione: p.dataAttivazione || today,
        codiceCliente: p.codiceCliente || '',
        clienteNome: p.clienteNome || '',
        venditoreNome: p.venditoreNome || '',
        sede: p.sede || '',
        marca: p.marca || '',
        modello: p.modello || '',
        targa: p.targa || '',
        telaio: p.telaio || '',
        polizze: p.polizze.map((line) => ({ ...line })),
        note: p.note || '',
      });
    } else {
      setDraft(createEmptyManualDraft(company, context.defaultOrigin));
    }
    setErrorMsg(null);
    setSaving(false);
  }, [open, context, company]);

  const totals = useMemo(() => {
    if (!draft) {
      return { totaleFatturato: 0, totaleProvvigioni: 0, polizzeNormalized: [] as BackOfficeInsideaPolicyLine[] };
    }
    return computeInsideaPracticeTotals(draft.polizze);
  }, [draft]);

  if (!open || !context || !draft) return null;

  const isEditMode = context.kind === 'edit';
  const isFromSale = context.kind === 'from_sale';
  const isManual = context.kind === 'manual';
  const isRenewalClone = context.kind === 'renewal_from_practice';
  const existingProtocollo = isEditMode ? context.practice.protocollo : '';
  const protocolPreview = existingProtocollo || getInsideaProtocolPreview(draft.dataAttivazione);

  const companyMeta = BO_SALE_COMPANY_META[draft.company];
  const modalTitle = isEditMode
    ? `Modifica Pratica Insidea · ${existingProtocollo}`
    : isFromSale
      ? 'Registra Attivazione Polizze Insidea'
      : isRenewalClone
        ? 'Registra Rinnovo Polizza Insidea'
        : draft.originType === 'RINNOVO_MANUALE'
          ? 'Nuovo Rinnovo Manuale Insidea'
          : 'Inserimento Pratica Vecchia / Pregressa Insidea';

  const updateField = <K extends keyof BackOfficeInsideaPracticeDraft>(
    key: K,
    value: BackOfficeInsideaPracticeDraft[K]
  ) => {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const updatePolicyLine = (
    lineId: string,
    patch: Partial<BackOfficeInsideaPolicyLine>
  ) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const nextPolizze = prev.polizze.map((item) => {
        if (item.id !== lineId) return item;
        const merged = { ...item, ...patch };
        if (patch.tipoPolizza && patch.tipoPolizza !== item.tipoPolizza) {
          const preset = INSIDEA_POLICY_TYPE_OPTIONS.find((o) => o.value === patch.tipoPolizza);
          merged.nome = preset?.label || merged.nome;
          merged.provvigionePerc = preset?.defaultPerc ?? 45;
          if (patch.tipoPolizza !== 'FLEXY') {
            merged.numeroRinnovo = 0;
          } else if (merged.modalita === 'OMAGGIO' && merged.numeroRinnovo === 0) {
            merged.numeroRinnovo = 1;
          }
        }
        if (
          patch.modalita === 'OMAGGIO' &&
          merged.tipoPolizza === 'FLEXY' &&
          merged.numeroRinnovo === 0
        ) {
          merged.numeroRinnovo = 1;
        }
        const calc = computeInsideaPolicyLine(merged);
        return {
          id: calc.id,
          tipoPolizza: calc.tipoPolizza,
          nome: calc.nome,
          modalita: calc.modalita,
          numeroRinnovo: calc.numeroRinnovo,
          durataMesi: calc.durataMesi,
          importoFatturato: calc.importoFatturato,
          provvigionePerc: calc.provvigionePerc,
          provvigioneImporto: calc.provvigioneImporto,
        };
      });
      return { ...prev, polizze: nextPolizze };
    });
  };

  const addPolicyLine = (tipoPolizza: BackOfficeInsideaPolicyType = 'FLEXY') => {
    setDraft((prev) => {
      if (!prev || prev.polizze.length >= MAX_INSIDEA_POLICIES_PER_PRACTICE) return prev;
      const preset = INSIDEA_POLICY_TYPE_OPTIONS.find((o) => o.value === tipoPolizza);
      const calc = computeInsideaPolicyLine({
        id: createInsideaPolicyLineId(),
        tipoPolizza,
        nome: preset?.label || 'Polizza Insidea',
        modalita: 'VENDITA',
        numeroRinnovo: tipoPolizza === 'FLEXY' && prev.originType === 'RINNOVO_MANUALE' ? 1 : 0,
        durataMesi: 12,
        importoFatturato: 0,
        provvigionePerc: preset?.defaultPerc ?? 45,
      });
      return {
        ...prev,
        polizze: [
          ...prev.polizze,
          {
            id: calc.id,
            tipoPolizza: calc.tipoPolizza,
            nome: calc.nome,
            modalita: calc.modalita,
            numeroRinnovo: calc.numeroRinnovo,
            durataMesi: calc.durataMesi,
            importoFatturato: calc.importoFatturato,
            provvigionePerc: calc.provvigionePerc,
            provvigioneImporto: calc.provvigioneImporto,
          },
        ],
      };
    });
  };

  const removePolicyLine = (lineId: string) => {
    setDraft((prev) => {
      if (!prev || prev.polizze.length <= 1) return prev;
      return {
        ...prev,
        polizze: prev.polizze.filter((it) => it.id !== lineId),
      };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEdit || saving) return;

    setSaving(true);
    setErrorMsg(null);
    try {
      if (isEditMode) {
        const res = await updateBackOfficeInsideaPractice(context.practice, draft, userProfile);
        onSaved?.({ protocollo: res.protocollo, action: 'updated' });
        onClose();
      } else {
        const res = await createBackOfficeInsideaPractice(draft, userProfile);
        onSaved?.({ protocollo: res.protocollo, action: 'created' });
        onClose();
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Errore durante il salvataggio della pratica Insidea.');
      setSaving(false);
    }
  };

  const canEditIdentity = !isFromSale;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-100 flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-label={modalTitle}
    >
      {/* Top Full-Screen Sticky Bar */}
      <header className="bg-[#0B1F42] text-white border-b border-slate-800 px-4 sm:px-6 py-3.5 shrink-0">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Torna indietro</span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-bold text-slate-300 uppercase tracking-wider">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span>{companyMeta.shortLabel}</span>
                <span>·</span>
                <span>{INSIDEA_ORIGIN_LABELS[draft.originType]}</span>
              </div>
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-white truncate">
                {modalTitle}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="px-3.5 py-1.5 rounded-xl bg-white/10 border border-white/15 text-right">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-300">
                {isEditMode ? 'Protocollo Insidea' : 'Protocollo assegnato al salvataggio'}
              </div>
              <div className="font-mono text-sm font-black text-emerald-300 tabular-nums">
                {protocolPreview}
              </div>
            </div>

            {isEditMode && (
              <button
                type="button"
                onClick={() => printInsideaPracticeArchivioPdf(context.practice)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Stampa PDF</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Scrollable Form */}
      <form
        id="insidea-practice-form"
        onSubmit={handleSave}
        className="flex-1 overflow-y-auto px-4 sm:px-6 py-6"
      >
        <div className="max-w-6xl mx-auto space-y-6 pb-8">
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3 text-sm text-red-900">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div className="font-semibold">{errorMsg}</div>
            </div>
          )}

          {/* Section 01: Tipo Pratica & Data Attivazione */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#B00014]">
                  Sezione 01 · Attivazione e Protocollo Insidea
                </div>
                <h3 className="text-base font-extrabold text-[#0B1F42]">
                  Data di Attivazione &amp; Tipo Pratica
                </h3>
              </div>
              {isFromSale && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                  <span>
                    Dati cliente e polizze caricati dal Venduto ({draft.modalitaPagamentoOrigine || 'Contratto'})
                  </span>
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Data di Attivazione Insidea *
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    required
                    value={draft.dataAttivazione}
                    onChange={(e) => updateField('dataAttivazione', e.target.value)}
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border-2 border-[#0B1F42] bg-white text-sm font-bold text-[#0B1F42] font-mono focus:outline-none focus:ring-2 focus:ring-[#0B1F42]/20"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Determina l’anno del protocollo (<span className="font-mono font-bold">{protocolPreview}</span>) e il mese di fatturato.
                </p>
              </div>

              {isManual ? (
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Tipologia Inserimento Manuale *
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(
                      [
                        {
                          value: 'RINNOVO_MANUALE' as BackOfficeInsideaOriginType,
                          title: 'Rinnovo Polizza (es. Flexy)',
                          sub: 'Registra il rinnovo con numero progressivo (1-4 omaggio o 5+ / venduta)',
                        },
                        {
                          value: 'PRATICA_VECCHIA' as BackOfficeInsideaOriginType,
                          title: 'Pratica Vecchia / Pregressa',
                          sub: 'Attivazione non presente nel registro Venduto',
                        },
                      ]
                    ).map((opt) => {
                      const active = draft.originType === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => updateField('originType', opt.value)}
                          className={`p-3 rounded-xl border-2 text-left transition-all cursor-pointer ${
                            active
                              ? 'border-[#0B1F42] bg-[#0B1F42]/5'
                              : 'border-slate-200 bg-slate-50 hover:border-slate-300'
                          }`}
                        >
                          <div className="text-xs font-extrabold text-[#0B1F42]">{opt.title}</div>
                          <div className="text-[11px] text-slate-600 mt-0.5">{opt.sub}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="md:col-span-2 bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Origine Pratica
                    </div>
                    <div className="text-sm font-extrabold text-[#0B1F42] mt-0.5">
                      {INSIDEA_ORIGIN_LABELS[draft.originType]}
                      {draft.numeroContratto ? ` · Contratto ${draft.numeroContratto}` : ''}
                    </div>
                  </div>
                  {draft.modalitaPagamentoOrigine && (
                    <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-bold text-[#0B1F42]">
                      Pagamento veicolo: {draft.modalitaPagamentoOrigine}
                    </span>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* Section 02: Anagrafica Cliente & Veicolo */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#B00014]">
                  Sezione 02 · Anagrafica Cliente &amp; Veicolo
                </div>
                <h3 className="text-base font-extrabold text-[#0B1F42]">
                  {isFromSale
                    ? 'Riepilogo Dati Cliente e Veicolo dal Contratto'
                    : 'Dati Cliente, Contratto e Veicolo'}
                </h3>
              </div>
              {isFromSale && (
                <span className="text-[11px] font-semibold text-slate-500">
                  Pre-compilati dal Venduto
                </span>
              )}
            </div>

            {isFromSale ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
                    <User className="w-3 h-3" /> Cliente
                  </div>
                  <div className="text-sm font-extrabold text-[#0B1F42] mt-0.5">
                    {draft.clienteNome || '—'}
                  </div>
                  {draft.codiceCliente && (
                    <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                      Cod. {draft.codiceCliente}
                    </div>
                  )}
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
                    <FileText className="w-3 h-3" /> Contratto / Venditore
                  </div>
                  <div className="text-sm font-mono font-extrabold text-[#0B1F42] mt-0.5">
                    {draft.numeroContratto || '—'}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-0.5">
                    {[draft.venditoreNome, draft.sede].filter(Boolean).join(' · ') || '—'}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500 flex items-center gap-1">
                    <Car className="w-3 h-3" /> Veicolo
                  </div>
                  <div className="text-sm font-extrabold text-[#0B1F42] mt-0.5">
                    {[draft.marca, draft.modello].filter(Boolean).join(' ') || '—'}
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
                  <div className="text-[10px] font-bold uppercase text-slate-500">
                    Targa / Telaio
                  </div>
                  <div className="text-sm font-mono font-extrabold text-[#0B1F42] mt-0.5">
                    {draft.targa || 'Da targare'}
                  </div>
                  <div className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">
                    {draft.telaio || '—'}
                  </div>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Cognome e Nome / Ragione Sociale *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!canEditIdentity}
                    value={draft.clienteNome}
                    onChange={(e) => updateField('clienteNome', e.target.value)}
                    placeholder="Es. ROSSI MARIO"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-900 focus:outline-none focus:border-[#0B1F42]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Nr. Contratto (facoltativo)
                  </label>
                  <input
                    type="text"
                    disabled={!canEditIdentity}
                    value={draft.numeroContratto}
                    onChange={(e) => updateField('numeroContratto', e.target.value.toUpperCase())}
                    placeholder="Es. 2025/FI/00123"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono text-slate-900 focus:outline-none focus:border-[#0B1F42]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Codice Cliente
                  </label>
                  <input
                    type="text"
                    disabled={!canEditIdentity}
                    value={draft.codiceCliente}
                    onChange={(e) => updateField('codiceCliente', e.target.value)}
                    placeholder="Opzionale"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono text-slate-900 focus:outline-none focus:border-[#0B1F42]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Marca</label>
                  <input
                    type="text"
                    disabled={!canEditIdentity}
                    value={draft.marca}
                    onChange={(e) => updateField('marca', e.target.value)}
                    placeholder="Es. FIAT, JEEP..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#0B1F42]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Modello</label>
                  <input
                    type="text"
                    disabled={!canEditIdentity}
                    value={draft.modello}
                    onChange={(e) => updateField('modello', e.target.value)}
                    placeholder="Es. PANDA, AVENGER..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#0B1F42]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Targa</label>
                  <input
                    type="text"
                    disabled={!canEditIdentity}
                    value={draft.targa}
                    onChange={(e) => updateField('targa', e.target.value.toUpperCase())}
                    placeholder="Es. GT123AB"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono uppercase text-slate-900 focus:outline-none focus:border-[#0B1F42]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Telaio</label>
                  <input
                    type="text"
                    disabled={!canEditIdentity}
                    value={draft.telaio}
                    onChange={(e) => updateField('telaio', e.target.value.toUpperCase())}
                    placeholder="Opzionale"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono uppercase text-slate-900 focus:outline-none focus:border-[#0B1F42]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Venditore</label>
                  <input
                    type="text"
                    disabled={!canEditIdentity}
                    value={draft.venditoreNome}
                    onChange={(e) => updateField('venditoreNome', e.target.value)}
                    placeholder="Nome venditore o F&I Manager"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#0B1F42]"
                  />
                  {isPistoiaSaloneMemberName(draft.venditoreNome) && (
                    <p className="mt-1 text-[10px] font-semibold text-[#0B1F42]">
                      {isPistoiaSaloneIndividualName(draft.venditoreNome)
                        ? `Accorpato automaticamente a: ${PISTOIA_SALONE_GROUP_NAME}`
                        : `Raggruppamento cumulativo: ${PISTOIA_SALONE_MEMBERS_LABEL}`}
                    </p>
                  )}
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 mb-1">Sede</label>
                  <input
                    type="text"
                    disabled={!canEditIdentity}
                    value={draft.sede}
                    onChange={(e) => updateField('sede', e.target.value)}
                    placeholder={companyMeta.defaultSede}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:border-[#0B1F42]"
                  />
                </div>
              </div>
            )}
          </section>

          {/* Section 03: Polizze Insidea & Regole Provvigioni */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#B00014]">
                  Sezione 03 · Polizze Insidea, Rinnovi &amp; Provvigioni
                </div>
                <h3 className="text-base font-extrabold text-[#0B1F42]">
                  Dettaglio Polizze da Attivare / Rinnovare
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => addPolicyLine('FLEXY')}
                  disabled={draft.polizze.length >= MAX_INSIDEA_POLICIES_PER_PRACTICE}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Flexy</span>
                </button>
                <button
                  type="button"
                  onClick={() => addPolicyLine('SHIELD_PACK')}
                  disabled={draft.polizze.length >= MAX_INSIDEA_POLICIES_PER_PRACTICE}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#0B1F42] text-xs font-bold transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Shield Pack</span>
                </button>
                <button
                  type="button"
                  onClick={() => addPolicyLine('LUXURY')}
                  disabled={draft.polizze.length >= MAX_INSIDEA_POLICIES_PER_PRACTICE}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#0B1F42] text-xs font-bold transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ Luxury</span>
                </button>
                <button
                  type="button"
                  onClick={() => addPolicyLine('ONE_SHOT')}
                  disabled={draft.polizze.length >= MAX_INSIDEA_POLICIES_PER_PRACTICE}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#0B1F42] text-xs font-bold transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>+ One Shot</span>
                </button>
              </div>
            </div>

            {/* Commission Rules Summary Banner */}
            <div className="bg-blue-50/70 border border-blue-200 rounded-xl px-4 py-3 text-xs text-slate-700 leading-relaxed">
              <strong className="text-[#0B1F42]">Regole Provvigioni Insidea:</strong>{' '}
              <strong>Flexy Venduta</strong> = sempre <strong>45%</strong> su ogni rinnovo ·{' '}
              <strong>Flexy Omaggio</strong> = primi <strong>{INSIDEA_FLEX_FREE_RENEWALS_LIMIT} rinnovi</strong> nel Fatturato ma <strong>Provvigione € 0,00</strong> (dal 5° rinnovo <strong>45%</strong>) ·{' '}
              <strong>Shield Pack, Luxury e One Shot</strong> = sempre <strong>45%</strong>.
            </div>

            <div className="space-y-3">
              {draft.polizze.map((line, idx) => {
                const calc = computeInsideaPolicyLine(line);
                const isFlexy = line.tipoPolizza === 'FLEXY';
                const isFixed45 =
                  line.tipoPolizza === 'FLEXY' ||
                  line.tipoPolizza === 'SHIELD_PACK' ||
                  line.tipoPolizza === 'LUXURY' ||
                  line.tipoPolizza === 'ONE_SHOT';

                return (
                  <div
                    key={line.id}
                    className={`rounded-xl border p-4 space-y-3 ${
                      calc.isFlexyOmaggioNoCommission
                        ? 'border-amber-300 bg-amber-50/40'
                        : 'border-slate-200 bg-slate-50/60'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-extrabold text-slate-500">
                          #{idx + 1}
                        </span>
                        <span
                          className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold ${
                            calc.isFlexyOmaggioNoCommission
                              ? 'bg-amber-100 text-amber-900 border border-amber-300'
                              : 'bg-emerald-100 text-emerald-900 border border-emerald-200'
                          }`}
                        >
                          {calc.commissionRuleLabel}
                        </span>
                      </div>

                      {draft.polizze.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removePolicyLine(line.id)}
                          className="inline-flex items-center gap-1 text-xs font-bold text-red-600 hover:text-red-800 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Rimuovi</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                      <div className="lg:col-span-3">
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Tipo Polizza Insidea
                        </label>
                        <select
                          value={line.tipoPolizza}
                          onChange={(e) =>
                            updatePolicyLine(line.id, {
                              tipoPolizza: e.target.value as BackOfficeInsideaPolicyType,
                            })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
                        >
                          {INSIDEA_POLICY_TYPE_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="lg:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Modalità
                        </label>
                        <select
                          value={line.modalita}
                          onChange={(e) =>
                            updatePolicyLine(line.id, {
                              modalita: e.target.value as BackOfficeInsideaPolicyMode,
                            })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:outline-none focus:border-[#0B1F42]"
                        >
                          <option value="VENDITA">Vendita</option>
                          <option value="OMAGGIO">Omaggio</option>
                        </select>
                      </div>

                      <div className="lg:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          {isFlexy ? 'N° Rinnovo Flexy' : 'Durata (mesi)'}
                        </label>
                        {isFlexy ? (
                          <div className="relative">
                            <RefreshCw className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="number"
                              min={0}
                              max={99}
                              step={1}
                              value={line.numeroRinnovo}
                              onChange={(e) =>
                                updatePolicyLine(line.id, {
                                  numeroRinnovo: Math.max(0, parseInt(e.target.value || '0', 10) || 0),
                                })
                              }
                              className="w-full pl-8 pr-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono font-extrabold text-[#0B1F42] focus:outline-none focus:border-[#0B1F42]"
                            />
                          </div>
                        ) : (
                          <input
                            type="number"
                            min={0}
                            max={120}
                            step={1}
                            value={line.durataMesi}
                            onChange={(e) =>
                              updatePolicyLine(line.id, {
                                durataMesi: Math.max(0, parseInt(e.target.value || '0', 10) || 0),
                              })
                            }
                            placeholder="Mesi"
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono text-slate-800 focus:outline-none focus:border-[#0B1F42]"
                          />
                        )}
                      </div>

                      <div className="lg:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Importo Fatturato (€) *
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={1000000}
                          step="0.01"
                          required
                          value={line.importoFatturato === 0 ? '' : line.importoFatturato}
                          onChange={(e) =>
                            updatePolicyLine(line.id, {
                              importoFatturato: parseFloat(e.target.value) || 0,
                            })
                          }
                          placeholder="0,00"
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-900 text-right tabular-nums focus:outline-none focus:border-[#0B1F42]"
                        />
                      </div>

                      <div className="lg:col-span-1">
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          % Provv.
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step="0.5"
                          disabled={isFixed45}
                          value={calc.provvigionePerc}
                          onChange={(e) =>
                            updatePolicyLine(line.id, {
                              provvigionePerc: parseFloat(e.target.value) || 0,
                            })
                          }
                          className="w-full px-2 py-2 rounded-lg border border-slate-300 bg-slate-100 disabled:text-slate-600 text-xs font-mono font-bold text-right tabular-nums"
                        />
                      </div>

                      <div className="lg:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Provvigione (€)
                        </label>
                        <div
                          className={`px-3 py-2 rounded-lg border text-right font-mono text-xs font-black tabular-nums ${
                            calc.isFlexyOmaggioNoCommission
                              ? 'bg-amber-100/70 border-amber-300 text-amber-900'
                              : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          }`}
                        >
                          {formatEur(calc.provvigioneImporto)}
                        </div>
                      </div>
                    </div>

                    {isFlexy && line.modalita === 'OMAGGIO' && (
                      <div className="text-[11px] text-amber-900 font-medium">
                        {line.numeroRinnovo <= INSIDEA_FLEX_FREE_RENEWALS_LIMIT
                          ? `Flexy Omaggio — Rinnovo #${line.numeroRinnovo || 1} (primi 4 rinnovi): l'importo entra nel Fatturato Insidea ma non genera provvigione (€ 0,00).`
                          : `Flexy Omaggio — Rinnovo #${line.numeroRinnovo}: superati i 4 rinnovi omaggio, genera regolarmente provvigione al 45%.`}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Totals Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Totale Fatturato Insidea
                  </div>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Include tutti i premi/rinnovi (anche Flexy Omaggio 1–4)
                  </div>
                </div>
                <div className="font-mono text-xl font-black text-[#0B1F42] tabular-nums">
                  {formatEur(totals.totaleFatturato)}
                </div>
              </div>

              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-center justify-between">
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
                    Totale Provvigioni Insidea
                  </div>
                  <div className="text-[11px] text-emerald-700 mt-0.5">
                    Alimenta il registro Provvigioni Fatturato Insidea
                  </div>
                </div>
                <div className="font-mono text-xl font-black text-emerald-800 tabular-nums">
                  {formatEur(totals.totaleProvvigioni)}
                </div>
              </div>
            </div>
          </section>

          {/* Section 04: Note */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 shadow-xs">
            <label className="block text-xs font-extrabold uppercase tracking-wider text-[#0B1F42] mb-2">
              Note Operative Insidea (facoltativo)
            </label>
            <textarea
              rows={2}
              value={draft.note}
              onChange={(e) => updateField('note', e.target.value)}
              placeholder="Annotazioni su polizza, numero certificato Insidea, rinnovo..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-800 focus:outline-none focus:border-[#0B1F42]"
            />
          </section>
        </div>
      </form>

      {/* Bottom Sticky Action Footer */}
      <footer className="bg-white border-t border-slate-200 px-4 sm:px-6 py-3.5 shrink-0">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-slate-600">
            Al salvataggio verrai riportato automaticamente alla pagina precedente.
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors cursor-pointer"
            >
              Annulla
            </button>

            <button
              type="submit"
              form="insidea-practice-form"
              disabled={!canEdit || saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold tracking-wide shadow-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>
                {saving
                  ? 'Registrazione in corso...'
                  : isEditMode
                    ? 'Salva Modifiche Pratica Insidea'
                    : 'Convalida e Registra Attivazione Insidea'}
              </span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
