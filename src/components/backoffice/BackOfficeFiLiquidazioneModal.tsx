import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  FileCheck2,
  Landmark,
  Lock,
  Printer,
  ShieldCheck,
} from 'lucide-react';
import {
  buildFiLiquidazioneArchivioPdfInputFromSale,
  printBackOfficeFiLiquidazioneArchivioPdf,
  printBackOfficeSingleContract,
} from '../../services/backOfficePrintService';
import {
  BO_FI_STRUTTURA_LABELS,
  BO_SALE_CHANNEL_LABELS,
  BO_SALE_COMPANY_META,
  BO_SALE_PAYMENT_LABELS,
  BO_SALE_PRACTICE_STATUS_LABELS,
  computeFiMargineNettoPratica,
  computeFiScadenzaFinanziamento,
  computeFiServiziSummary,
  getFiLiquidazioneProtocolPreview,
  registerBackOfficeFiLiquidazione,
} from '../../services/backOfficeSalesService';
import {
  saleHasInsideaPolicies,
} from '../../services/backOfficeInsideaService';
import type {
  BackOfficeFiLiquidazioneDraft,
  BackOfficeInsideaPracticeDoc,
  BackOfficeSaleDoc,
  UserProfileDoc,
} from '../../types';

interface BackOfficeFiLiquidazioneModalProps {
  sale: BackOfficeSaleDoc | null;
  isFiManager: boolean;
  userProfile: UserProfileDoc;
  existingInsideaPractice?: BackOfficeInsideaPracticeDoc | null;
  onOpenInsideaActivation?: (sale: BackOfficeSaleDoc) => void;
  onClose: () => void;
  onSaved: (message: string) => void;
  monthClosedNotice?: string | null;
}

function formatDateIT(isoDate: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return '—';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

function formatEuro(value: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function parseNumericInput(raw: string): number {
  const normalized = raw.replace(',', '.').trim();
  if (!normalized) return 0;
  const n = Number(normalized);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export const BackOfficeFiLiquidazioneModal: React.FC<BackOfficeFiLiquidazioneModalProps> = ({
  sale,
  isFiManager,
  userProfile,
  existingInsideaPractice,
  onOpenInsideaActivation,
  onClose,
  onSaved,
  monthClosedNotice = null,
}) => {
  const isMonthLocked = Boolean(monthClosedNotice);
  const [draft, setDraft] = useState<BackOfficeFiLiquidazioneDraft>({
    fiNumeroContrattoFinanziamento: '',
    fiDataLiquidazione: getTodayIso(),
    fiImportoLiquidato: 0,
    fiLiquidazioneNote: '',
  });
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!sale) return;
    setDraft({
      fiNumeroContrattoFinanziamento: sale.fiNumeroContrattoFinanziamento || '',
      fiDataLiquidazione: sale.fiDataLiquidazione || getTodayIso(),
      fiImportoLiquidato: sale.fiImportoLiquidato ?? 0,
      fiLiquidazioneNote: sale.fiLiquidazioneNote || '',
    });
    setErrorMsg(null);
  }, [sale?.id]);

  const expectedVendutoImporto = useMemo(() => {
    if (!sale) return 0;
    return (
      sale.fiImportoDaLiquidare ||
      sale.fiCapitaleFinanziato ||
      sale.fiImportoFinanziato ||
      0
    );
  }, [sale]);

  const serviziSummary = useMemo(() => {
    if (!sale) return null;
    return computeFiServiziSummary({
      fiAssicurazione: sale.fiAssicurazione || '',
      fiServiziDettaglio: Array.isArray(sale.fiServiziDettaglio)
        ? sale.fiServiziDettaglio
        : [],
      fiFinanziaria: sale.fiFinanziaria || sale.finanziaria || '',
      fiImportoDaLiquidare: expectedVendutoImporto,
    });
  }, [sale, expectedVendutoImporto]);

  const margineNetto = useMemo(() => {
    if (!sale) return null;
    return computeFiMargineNettoPratica(sale, { excludeInsideaServices: true });
  }, [sale]);

  const hasInsideaPolicies = useMemo(() => {
    if (!sale) return false;
    return saleHasInsideaPolicies(sale);
  }, [sale]);

  const scadenzaInfo = useMemo(() => {
    if (!sale) return null;
    return computeFiScadenzaFinanziamento({
      fiDataLiquidazione: draft.fiDataLiquidazione,
      fiStruttura: sale.fiStruttura,
      modalitaPagamento: sale.modalitaPagamento,
      fiDurataMesi: sale.fiDurataMesi,
      fiDurataPrimoPeriodo: sale.fiDurataPrimoPeriodo,
      fiDurataSecondoPeriodo: sale.fiDurataSecondoPeriodo,
      fiValoreVgf: sale.fiValoreVgf,
      fiValoreMaxirata: sale.fiValoreMaxirata,
      fiValoreRiscatto: sale.fiValoreRiscatto,
    });
  }, [sale, draft.fiDataLiquidazione]);

  if (!sale || !serviziSummary || !margineNetto || !scadenzaInfo) return null;

  const companyMeta = BO_SALE_COMPANY_META[sale.company];
  const finanziariaNome = sale.fiFinanziaria || sale.finanziaria || '';
  const isAlreadyRegistered = Boolean(sale.fiLiquidazioneRegistrata);
  const activeServizi = serviziSummary.items.filter((row) => row.item.attivo);

  const protocolPreview = sale.fiProtocolloLiquidazione?.trim()
    ? sale.fiProtocolloLiquidazione.trim()
    : getFiLiquidazioneProtocolPreview(finanziariaNome, draft.fiDataLiquidazione);

  const importoDiff =
    Math.round(((Number(draft.fiImportoLiquidato) || 0) - expectedVendutoImporto) * 100) / 100;
  const hasEnteredImporto = (Number(draft.fiImportoLiquidato) || 0) > 0;
  const isImportoExactMatch =
    hasEnteredImporto && expectedVendutoImporto > 0 && Math.abs(importoDiff) < 0.01;
  const hasImportoMismatch =
    hasEnteredImporto && expectedVendutoImporto > 0 && Math.abs(importoDiff) >= 0.01;

  const handlePrint = () => {
    const opName = userProfile.displayName || userProfile.email || 'F&I Manager';
    if (sale.fiLiquidazioneRegistrata && sale.fiProtocolloLiquidazione) {
      printBackOfficeFiLiquidazioneArchivioPdf(
        buildFiLiquidazioneArchivioPdfInputFromSale(sale, opName)
      );
      return;
    }
    printBackOfficeSingleContract(
      sale,
      opName,
      '2° Gestione Finanziamenti F.&I. Manager · b) Fatturato / Liquidazione'
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFiManager || isMonthLocked) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      const result = await registerBackOfficeFiLiquidazione(sale, draft, userProfile);
      const opName = userProfile.displayName || userProfile.email || 'F&I Manager';
      // Genera automaticamente il PDF A4 stampabile per archiviazione cartacea
      printBackOfficeFiLiquidazioneArchivioPdf({
        ...buildFiLiquidazioneArchivioPdfInputFromSale(sale, opName),
        protocollo: result.protocollo,
        fiNumeroContrattoFinanziamento: draft.fiNumeroContrattoFinanziamento.trim(),
        fiDataLiquidazione: draft.fiDataLiquidazione,
        fiImportoLiquidato: Number(draft.fiImportoLiquidato) || 0,
        fiLiquidazioneNote: draft.fiLiquidazioneNote,
        operatorName: opName,
      });
      onSaved(
        isAlreadyRegistered
          ? `Liquidazione aggiornata per contratto ${sale.numeroContratto} · Protocollo ${result.protocollo} · PDF archivio scaricato.`
          : `Liquidazione registrata e convalidata per contratto ${sale.numeroContratto} · Protocollo assegnato: ${result.protocollo} · PDF archivio scaricato.`
      );
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Errore durante la convalida della registrazione liquidazione.'
      );
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0B1F42] disabled:bg-slate-100 disabled:text-slate-500';
  const monoInputClass = `${inputClass} font-mono tabular-nums`;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-50 flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fi-liquidazione-modal-title"
    >
      <form onSubmit={handleSubmit} className="w-full h-full flex flex-col overflow-hidden">
        {/* Top Full-Screen Operational Bar */}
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
                <div className="text-[11px] text-slate-300 truncate">
                  2° Gestione Finanziamenti F.&amp;I. Manager <span aria-hidden="true">·</span> b)
                  Fatturato / Liquidazione <span aria-hidden="true">·</span>{' '}
                  {companyMeta.shortLabel}
                </div>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                  <h2
                    id="fi-liquidazione-modal-title"
                    className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-white truncate"
                  >
                    {isAlreadyRegistered
                      ? `Modifica Liquidazione · ${sale.numeroContratto}`
                      : `Registrazione Liquidazione · ${sale.numeroContratto}`}
                  </h2>
                  {sale.fiProtocolloLiquidazione && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-emerald-500/20 border border-emerald-300/40 text-emerald-200 font-mono text-xs font-bold whitespace-nowrap">
                      <FileCheck2 className="w-3.5 h-3.5" />
                      <span>Prot. {sale.fiProtocolloLiquidazione}</span>
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{isAlreadyRegistered ? 'PDF Archivio' : 'Stampa'}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto bg-slate-50 px-4 sm:px-8 py-6 sm:py-8">
          <div className="max-w-7xl mx-auto w-full bg-white border border-slate-200 rounded-xl p-5 sm:p-8 space-y-8">
            {monthClosedNotice && (
              <div className="bg-red-50 border border-red-300 text-[#B00014] rounded-xl px-4 py-3 text-xs font-semibold flex items-center gap-2">
                <Lock className="w-4 h-4 shrink-0" />
                <span>{monthClosedNotice}</span>
              </div>
            )}
            {errorMsg && (
              <div className="bg-red-50 border border-red-200 text-[#B00014] rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}
            <fieldset disabled={isMonthLocked} className="space-y-8 min-w-0 border-0 p-0 m-0">

            {/* 01. Contratto di Registrazione, Cliente & Veicolo */}
            <section className="space-y-4">
              <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-slate-200">
                <h3 className="font-display text-sm font-extrabold text-[#0B1F42]">
                  01. Dati Contratto di Registrazione, Cliente &amp; Veicolo
                </h3>
                <span className="text-xs font-medium text-slate-500">
                  Richiamati dal Venduto (sola visione)
                </span>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-6 gap-y-4 text-sm">
                <div>
                  <dt className="text-xs font-medium text-slate-500">
                    N° Contratto di Registrazione
                  </dt>
                  <dd className="mt-1 font-mono font-extrabold text-[#0B1F42]">
                    {sale.numeroContratto}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-slate-500">Data Contratto / Stato</dt>
                  <dd className="mt-1 font-mono tabular-nums font-semibold text-slate-900">
                    {formatDateIT(sale.dataContratto)}{' '}
                    <span className="font-sans text-xs text-slate-500">
                      · {BO_SALE_PRACTICE_STATUS_LABELS[sale.statoPratica]}
                    </span>
                  </dd>
                </div>

                <div className="sm:col-span-2">
                  <dt className="text-xs font-medium text-slate-500">
                    Cognome e Nome / Ragione Sociale
                  </dt>
                  <dd className="mt-1 font-bold text-[#0B1F42] break-words">
                    {sale.clienteNome || '—'}
                    {sale.codiceCliente ? (
                      <span className="ml-2 font-mono text-xs font-medium text-slate-500">
                        (Cod. {sale.codiceCliente})
                      </span>
                    ) : null}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-slate-500">Venditore / Sede</dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {sale.venditoreNome || '—'}
                    {sale.sede ? (
                      <span className="text-xs font-normal text-slate-500"> · {sale.sede}</span>
                    ) : null}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-slate-500">Contatti / Residenza</dt>
                  <dd className="mt-1 text-xs font-semibold text-slate-800">
                    {[
                      sale.comuneResidenza
                        ? `${sale.comuneResidenza}${sale.provinciaResidenza ? ` (${sale.provinciaResidenza})` : ''}`
                        : '',
                      sale.clienteTelefono || '',
                    ]
                      .filter(Boolean)
                      .join(' · ') || '—'}
                  </dd>
                </div>

                <div className="sm:col-span-2">
                  <dt className="text-xs font-medium text-slate-500">Vettura &amp; Allestimento</dt>
                  <dd className="mt-1 font-bold text-slate-900">
                    {sale.marca} {sale.modello}
                    {sale.allestimento ? (
                      <span className="font-normal text-slate-600"> — {sale.allestimento}</span>
                    ) : null}
                    <span className="ml-2 text-xs font-semibold text-slate-500">
                      ({BO_SALE_CHANNEL_LABELS[sale.canaleVendita]})
                    </span>
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-slate-500">Targa</dt>
                  <dd className="mt-1 font-mono font-bold text-[#0B1F42]">
                    {sale.targa || 'In attesa targa'}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-slate-500">Telaio (VIN)</dt>
                  <dd className="mt-1 font-mono font-semibold text-slate-900 break-all">
                    {sale.telaio || '—'}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-slate-500">Data Immatricolazione</dt>
                  <dd className="mt-1 font-mono tabular-nums font-semibold text-slate-900">
                    {formatDateIT(sale.dataImmatricolazione)}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-slate-500">Modalità Pagamento</dt>
                  <dd className="mt-1 font-semibold text-slate-900">
                    {BO_SALE_PAYMENT_LABELS[sale.modalitaPagamento]}
                  </dd>
                </div>
              </dl>
            </section>

            {/* 02. Finanziamento Registrato & Elenco Servizi Caricati */}
            <section className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <Landmark className="w-4 h-4 text-[#0B1F42]" />
                  <h3 className="font-display text-sm font-extrabold text-[#0B1F42]">
                    02. Finanziamento Registrato nel Venduto &amp; Elenco Servizi Caricati
                  </h3>
                </div>
                {sale.fiUpdatedByName && (
                  <span className="text-xs text-slate-500">
                    Registrato da <strong className="text-slate-700">{sale.fiUpdatedByName}</strong>
                  </span>
                )}
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-sm">
                <div>
                  <dt className="text-xs font-medium text-slate-500">Finanziaria</dt>
                  <dd className="mt-1 font-extrabold text-[#0B1F42]">
                    {finanziariaNome || 'Non specificata'}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-slate-500">Tipo Finanziamento</dt>
                  <dd className="mt-1 font-bold text-slate-900">
                    {sale.fiTipoFinanziamento === 'CAMPAGNA'
                      ? 'Campagna'
                      : sale.fiTipoFinanziamento === 'STANDARD'
                        ? 'Standard'
                        : '—'}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-slate-500">Struttura / Prodotto</dt>
                  <dd className="mt-1 font-bold text-slate-900">
                    {sale.fiStruttura ? BO_FI_STRUTTURA_LABELS[sale.fiStruttura] : '—'}
                    {sale.fiProdotto ? ` · ${sale.fiProdotto}` : ''}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-slate-500">Tariffa / Tasso / Durata</dt>
                  <dd className="mt-1 font-mono tabular-nums text-xs font-bold text-slate-900">
                    {sale.fiTariffa || '—'}
                    {sale.fiTasso ? ` · ${sale.fiTasso}%` : ''}
                    {sale.fiDurataMesi ? ` · ${sale.fiDurataMesi} mesi` : ''}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-slate-500">
                    Importo Previsto in Venduto
                  </dt>
                  <dd className="mt-1 font-mono tabular-nums text-base font-extrabold text-[#0B1F42]">
                    {formatEuro(expectedVendutoImporto)}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-slate-500">Capitale Finanziato</dt>
                  <dd className="mt-1 font-mono tabular-nums font-bold text-slate-900">
                    {formatEuro(sale.fiCapitaleFinanziato ?? 0)}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-slate-500">
                    {margineNetto.hasInsideaServicesExcluded
                      ? 'Remunerazione Solo Finanziamento'
                      : 'Remunerazione Fin. + Servizi'}
                  </dt>
                  <dd className="mt-1 font-mono tabular-nums font-bold text-slate-900">
                    {margineNetto.hasInsideaServicesExcluded ? (
                      <>
                        {formatEuro(margineNetto.remunerazioneFinanziamento)}
                        <span className="text-amber-700 block text-[11px] font-sans font-semibold">
                          Polizze Insidea escluse ({formatEuro(margineNetto.remunerazioneServiziInsideaEsclusa)})
                        </span>
                      </>
                    ) : (
                      <>
                        {formatEuro(margineNetto.remunerazioneFinanziamento)} +{' '}
                        {formatEuro(margineNetto.remunerazioneServizi)}
                      </>
                    )}
                    {margineNetto.scontoPush > 0 ? (
                      <span className="text-[#B00014] block text-[11px]">
                        Sconto Push −{formatEuro(margineNetto.scontoPush)}
                      </span>
                    ) : null}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-slate-500">
                    {margineNetto.hasInsideaServicesExcluded
                      ? 'Margine Liquidazione (Solo Fin.)'
                      : 'Margine Netto Pratica'}
                  </dt>
                  <dd
                    className={`mt-1 font-mono tabular-nums text-base font-extrabold ${
                      margineNetto.margineNetto < 0
                        ? 'text-[#B00014]'
                        : margineNetto.margineNetto > 0
                          ? 'text-emerald-700'
                          : 'text-slate-600'
                    }`}
                  >
                    {formatEuro(margineNetto.margineNetto)}
                  </dd>
                </div>
              </dl>

              {hasInsideaPolicies && (
                <div className="rounded-xl border border-amber-300 bg-amber-50/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-amber-950 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>Polizze Insidea presenti — gestione separata in Fatturato Insidea</span>
                    </div>
                    <p className="text-[11px] text-amber-900/90 mt-0.5">
                      In liquidazione vengono riportati solo i margini del finanziamento. Registra
                      l’attivazione Insidea con la data effettiva per generare il protocollo e le
                      provvigioni Insidea.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {existingInsideaPractice ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-100 border border-emerald-300 text-xs font-extrabold text-emerald-900 font-mono">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Insidea Attivata · {existingInsideaPractice.protocollo}</span>
                      </span>
                    ) : (
                      isFiManager &&
                      onOpenInsideaActivation && (
                        <button
                          type="button"
                          onClick={() => onOpenInsideaActivation(sale)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-extrabold tracking-wide shadow-xs transition-colors cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Registra Attivazione Insidea</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              )}

              {/* Elenco Servizi Caricati */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-extrabold uppercase tracking-wide text-[#0B1F42]">
                    Elenco Servizi Caricati{' '}
                    {sale.fiAssicurazione ? `— ${sale.fiAssicurazione}` : ''}
                  </h4>
                  <span className="text-xs font-mono tabular-nums text-slate-600">
                    {activeServizi.length > 0
                      ? `${activeServizi.length} servizi attivi · Tot. premi ${formatEuro(
                          serviziSummary.totaleImportoServizi
                        )} · Provv. ${formatEuro(serviziSummary.totaleRemunerazioneServizi)}${
                          margineNetto.hasInsideaServicesExcluded ? ' (separate su Insidea)' : ''
                        }`
                      : 'Nessun servizio strutturato attivo'}
                  </span>
                </div>

                {activeServizi.length > 0 ? (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                          <th className="py-2.5 px-3.5">Servizio</th>
                          <th className="py-2.5 px-3.5">Tipo</th>
                          <th className="py-2.5 px-3.5 text-right">Importo (€)</th>
                          <th className="py-2.5 px-3.5 text-right">Durata</th>
                          <th className="py-2.5 px-3.5 text-right">Provv. % / Fissa</th>
                          <th className="py-2.5 px-3.5 text-right">Remunerazione</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeServizi.map((row) => (
                          <tr key={row.item.id}>
                            <td className="py-2.5 px-3.5 font-semibold text-slate-900">
                              {row.item.nome}
                              {row.notaCalcolo ? (
                                <div className="text-[11px] font-normal text-slate-500">
                                  {row.notaCalcolo}
                                </div>
                              ) : null}
                            </td>
                            <td className="py-2.5 px-3.5 text-slate-700">
                              {row.item.tipo || '—'}
                            </td>
                            <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-900">
                              {row.isDurationOnly ? '—' : formatEuro(row.item.importo)}
                            </td>
                            <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-700">
                              {row.item.durataMesi > 0 ? `${row.item.durataMesi} mesi` : '—'}
                            </td>
                            <td className="py-2.5 px-3.5 text-right font-mono tabular-nums text-slate-700">
                              {row.isDurationOnly
                                ? '—'
                                : row.isFixedCommission
                                  ? `Fissa ${formatEuro(row.item.provvFissa ?? 100)}`
                                  : `${row.item.provvPerc}%`}
                            </td>
                            <td className="py-2.5 px-3.5 text-right font-mono tabular-nums font-bold text-emerald-700">
                              {formatEuro(row.provvigione)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : sale.fiServizi ? (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                    {sale.fiServizi}
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-500">
                    Nessun servizio assicurativo o accessorio caricato su questo finanziamento.
                  </div>
                )}
              </div>
            </section>

            {/* 03. Dati Liquidazione & Convalida */}
            <section className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-slate-200">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-[#B00014]" />
                  <h3 className="font-display text-sm font-extrabold text-[#0B1F42]">
                    03. Dati Liquidazione &amp; Rilascio Protocollo
                  </h3>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-500">
                    {sale.fiProtocolloLiquidazione
                      ? 'Protocollo rilasciato:'
                      : 'Protocollo previsto alla convalida:'}
                  </span>
                  <span className="font-mono font-extrabold px-2.5 py-1 rounded-lg bg-[#0B1F42]/5 border border-[#0B1F42]/20 text-[#0B1F42]">
                    {protocolPreview}
                  </span>
                </div>
              </div>

              {!isFiManager && (
                <div className="bg-slate-50 border border-slate-200 text-slate-700 rounded-xl px-4 py-3 text-xs flex items-center gap-2">
                  <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                  <span>
                    La convalida e la modifica dei dati di liquidazione sono riservate al profilo{' '}
                    <strong>F&amp;I Manager</strong>.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold uppercase tracking-wide text-[#0B1F42] block">
                    Numero Contratto Finanziamento *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!isFiManager}
                    maxLength={60}
                    value={draft.fiNumeroContrattoFinanziamento}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        fiNumeroContrattoFinanziamento: e.target.value,
                      }))
                    }
                    placeholder="Es. 2026-9845123"
                    className={monoInputClass}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold uppercase tracking-wide text-[#0B1F42] block">
                    Data di Liquidazione *
                  </label>
                  <input
                    type="date"
                    required
                    disabled={!isFiManager}
                    value={draft.fiDataLiquidazione}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        fiDataLiquidazione: e.target.value,
                      }))
                    }
                    className={monoInputClass}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-extrabold uppercase tracking-wide text-[#0B1F42] block">
                      Importo Liquidato (€) *
                    </label>
                    {isFiManager && expectedVendutoImporto > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            fiImportoLiquidato: expectedVendutoImporto,
                          }))
                        }
                        className="text-[11px] font-bold text-[#0B1F42] underline hover:text-[#B00014] cursor-pointer"
                      >
                        Copia da Venduto
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max="10000000"
                    required
                    disabled={!isFiManager}
                    value={draft.fiImportoLiquidato || ''}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        fiImportoLiquidato: parseNumericInput(e.target.value),
                      }))
                    }
                    placeholder="0,00"
                    className={monoInputClass}
                  />
                </div>
              </div>

              {/* LIVE CHECK IMPORTO LIQUIDATO VS VENDUTO */}
              <div
                className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  isImportoExactMatch
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                    : hasImportoMismatch
                      ? 'bg-amber-50 border-amber-300 text-amber-950'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                <div className="flex items-start gap-3">
                  {isImportoExactMatch ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : hasImportoMismatch ? (
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldCheck className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-0.5">
                    <div className="text-xs font-extrabold uppercase tracking-wide">
                      {isImportoExactMatch
                        ? 'Check Importo OK — Coincidente con il Venduto'
                        : hasImportoMismatch
                          ? 'Attenzione: Differenza tra Importo Liquidato e Importo Venduto'
                          : 'Controllo Incrociato Importo Venduto / Liquidato'}
                    </div>
                    <p className="text-xs opacity-90">
                      {isImportoExactMatch
                        ? `L'importo liquidato (${formatEuro(draft.fiImportoLiquidato)}) corrisponde esattamente all'importo registrato nel Venduto.`
                        : hasImportoMismatch
                          ? `Scostamento rilevato di ${importoDiff > 0 ? '+' : ''}${formatEuro(
                              importoDiff
                            )} rispetto a quanto registrato in Venduto (${formatEuro(
                              expectedVendutoImporto
                            )}). Puoi comunque verificare o convalidare la liquidazione.`
                          : expectedVendutoImporto > 0
                            ? `Inserisci l'importo liquidato dalla finanziaria per confrontarlo automaticamente con il Venduto (${formatEuro(
                                expectedVendutoImporto
                              )}).`
                            : 'Nel Venduto non risulta un importo previsto da confrontare.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-5 shrink-0 font-mono tabular-nums text-xs">
                  <div className="text-right">
                    <div className="text-[10px] uppercase opacity-75">Venduto</div>
                    <div className="font-bold text-sm">{formatEuro(expectedVendutoImporto)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] uppercase opacity-75">Liquidato</div>
                    <div className="font-bold text-sm">
                      {formatEuro(draft.fiImportoLiquidato || 0)}
                    </div>
                  </div>
                  {expectedVendutoImporto > 0 && hasEnteredImporto && (
                    <div className="text-right">
                      <div className="text-[10px] uppercase opacity-75">Delta</div>
                      <div
                        className={`font-extrabold text-sm ${
                          isImportoExactMatch
                            ? 'text-emerald-700'
                            : importoDiff < 0
                              ? 'text-[#B00014]'
                              : 'text-amber-800'
                        }`}
                      >
                        {importoDiff > 0 ? '+' : ''}
                        {formatEuro(importoDiff)}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* CALCOLO SCADENZA FINANZIAMENTO & VALORE FINALE */}
              <div className="rounded-xl border border-[#0B1F42]/20 bg-[#0B1F42]/[0.03] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="w-4 h-4 text-[#0B1F42]" />
                    <span className="text-xs font-extrabold uppercase tracking-wide text-[#0B1F42]">
                      Calcolo Automatico Scadenza Finanziamento —{' '}
                      {scadenzaInfo.struttura
                        ? BO_FI_STRUTTURA_LABELS[scadenzaInfo.struttura]
                        : 'Lineare'}
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Regola: Data Liquidazione + 30gg ({scadenzaInfo.struttura === 'LEASING' ? '1° canone' : '1ª rata'}) + durata
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 font-mono tabular-nums">
                  <div className="rounded-lg bg-white border border-slate-200 px-3.5 py-2.5">
                    <div className="font-sans text-[10px] font-bold uppercase tracking-wide text-slate-500">
                      {scadenzaInfo.primaRataLabel}
                    </div>
                    <div className="text-sm font-extrabold text-slate-900 mt-0.5">
                      {scadenzaInfo.dataPrimaRata ? formatDateIT(scadenzaInfo.dataPrimaRata) : '—'}
                    </div>
                  </div>

                  <div className="rounded-lg bg-white border border-[#0B1F42]/25 px-3.5 py-2.5">
                    <div className="font-sans text-[10px] font-bold uppercase tracking-wide text-[#0B1F42]">
                      {scadenzaInfo.scadenzaLabel}
                    </div>
                    <div className="text-sm font-extrabold text-[#B00014] mt-0.5">
                      {scadenzaInfo.dataScadenza
                        ? formatDateIT(scadenzaInfo.dataScadenza)
                        : 'Durata non impostata'}
                    </div>
                    {scadenzaInfo.durataPrimoPeriodoMesi > 0 && (
                      <div className="font-sans text-[10px] text-slate-500 mt-0.5">
                        +{scadenzaInfo.durataPrimoPeriodoMesi} mesi
                      </div>
                    )}
                  </div>

                  {scadenzaInfo.struttura === 'DOPPIO_PERIODO' && (
                    <div className="rounded-lg bg-indigo-50/80 border border-indigo-200 px-3.5 py-2.5">
                      <div className="font-sans text-[10px] font-bold uppercase tracking-wide text-indigo-800">
                        Scadenza 2° Periodo
                      </div>
                      <div className="text-sm font-extrabold text-indigo-950 mt-0.5">
                        {scadenzaInfo.dataScadenzaSecondoPeriodo
                          ? formatDateIT(scadenzaInfo.dataScadenzaSecondoPeriodo)
                          : 'Durata 2° per. n.d.'}
                      </div>
                      {scadenzaInfo.durataSecondoPeriodoMesi > 0 && (
                        <div className="font-sans text-[10px] text-indigo-700 mt-0.5">
                          +{scadenzaInfo.durataSecondoPeriodoMesi} mesi dal 1° periodo
                        </div>
                      )}
                    </div>
                  )}

                  {scadenzaInfo.highlights.map((hl) => (
                    <div
                      key={hl.shortLabel}
                      className="rounded-lg bg-amber-50 border-2 border-amber-300 px-3.5 py-2.5"
                    >
                      <div className="font-sans text-[10px] font-extrabold uppercase tracking-wide text-amber-900">
                        Evidenza · {hl.label}
                      </div>
                      <div className="text-base font-extrabold text-amber-950 mt-0.5">
                        {hl.amount > 0 ? formatEuro(hl.amount) : '€ 0,00 (non inserito)'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  Note Liquidazione (facoltative)
                </label>
                <textarea
                  rows={2}
                  disabled={!isFiManager}
                  maxLength={1500}
                  value={draft.fiLiquidazioneNote}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, fiLiquidazioneNote: e.target.value }))
                  }
                  placeholder="Eventuali annotazioni su scostamenti, data valuta o riferimento pratica finanziaria..."
                  className={inputClass}
                />
              </div>

              {sale.fiLiquidazioneByName && (
                <div className="text-xs text-slate-500">
                  Liquidazione convalidata da{' '}
                  <strong className="text-slate-700">{sale.fiLiquidazioneByName}</strong>
                </div>
              )}
            </section>
            </fieldset>
          </div>
        </div>

        {/* Sticky Full-Screen Footer */}
        <footer className="px-4 sm:px-8 py-3.5 bg-white border-t border-slate-200 shrink-0">
          <div className="max-w-7xl mx-auto w-full flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Torna indietro</span>
            </button>

            {isFiManager && !isMonthLocked && (
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold shadow-sm transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {saving
                    ? 'Convalida in corso...'
                    : isAlreadyRegistered
                      ? 'Salva Modifiche Liquidazione'
                      : 'Convalida Registrazione Liquidazione'}
                </span>
              </button>
            )}
          </div>
        </footer>
      </form>
    </div>
  );
};
