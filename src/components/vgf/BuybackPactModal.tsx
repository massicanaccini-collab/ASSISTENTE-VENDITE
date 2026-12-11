import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Eye,
  FileSignature,
  FileText,
  Lock,
  Save,
  Scale,
} from 'lucide-react';
import {
  VGF_DURATION_OPTIONS,
  VGF_FUEL_OPTIONS,
  VGF_GEARBOX_OPTIONS,
  VGF_SALE_TYPES,
  VGF_TYPE_META,
} from '../../constants/packages';
import {
  DEFAULT_BUYBACK_CLAUSES,
  saveBuybackClausesSettings,
  subscribeBuybackClausesSettings,
} from '../../services/vgfService';
import type {
  BuybackCustomerKind,
  BuybackPactData,
  UserProfileDoc,
  VgfDurationMonths,
  VgfRequestDoc,
  VgfSaleType,
} from '../../types';
import {
  buildBuybackLegalArticles,
  downloadBuybackPactPdf,
  parseBoldSegments,
} from '../../utils/buybackPdfGenerator';
import { computeVgfKmTotali, formatEuro, formatItalianNumber } from '../../utils/currency';
import { downloadCombinedVgfAndBuybackPdf } from '../../utils/pdfGenerator';
import { CurrencyInput } from './CurrencyInput';

interface BuybackPactModalProps {
  userProfile: UserProfileDoc;
  sourceRequest?: VgfRequestDoc | null;
  onClose: () => void;
}

const DEALERSHIP_ENTITIES = [
  {
    company: 'PALMUCCI SPA' as const,
    name: 'Dott. M. Palmucci S.p.A.',
    sede: 'Prato',
    indirizzo: 'Viale Montegrappa 264, 59100 Prato',
    piva: '00257630970',
  },
  {
    company: 'NUOVA 4M SRL' as const,
    name: 'Nuova 4M S.r.l.',
    sede: 'Prato',
    indirizzo: 'Viale Montegrappa 264, 59100 Prato',
    piva: '',
  },
  {
    company: 'PALMUCCI SRL' as const,
    name: 'Palmucci S.r.l.',
    sede: 'Pistoia',
    indirizzo: 'Via Mariotti 19, 51100 Pistoia',
    piva: '00285920971',
  },
] as const;

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function generatePactNumber(source?: VgfRequestDoc | null): string {
  if (source?.protocollo) {
    return source.protocollo.replace(/^VGF-/, 'PR-');
  }
  const year = new Date().getFullYear();
  const suffix = Math.random()
    .toString(36)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 5)
    .padEnd(5, 'X');
  return `PR-${year}-${suffix}`;
}

function pickInitialEntity(azienda?: VgfRequestDoc['azienda'], sedeHint?: string) {
  if (azienda) {
    const matched = DEALERSHIP_ENTITIES.find((e) => e.company === azienda);
    if (matched) return matched;
  }
  if (sedeHint && /pistoia/i.test(sedeHint)) {
    return DEALERSHIP_ENTITIES[2];
  }
  return DEALERSHIP_ENTITIES[0];
}

function renderRichText(text: string): React.ReactNode {
  const segments = parseBoldSegments(text);
  return segments.map((seg, idx) =>
    seg.bold ? (
      <strong key={idx} className="font-bold text-[#0B1F42]">
        {seg.text}
      </strong>
    ) : (
      <React.Fragment key={idx}>{seg.text}</React.Fragment>
    )
  );
}

export const BuybackPactModal: React.FC<BuybackPactModalProps> = ({
  userProfile,
  sourceRequest,
  onClose,
}) => {
  const isAdmin = userProfile.role === 'admin';
  const initialDate = todayIso();
  const initialEntity = pickInitialEntity(
    sourceRequest?.azienda,
    sourceRequest?.sede || userProfile.sede
  );
  const initialDuration: VgfDurationMonths = sourceRequest?.durataMesi || 36;
  const initialKmAnnui = sourceRequest?.kmAnnui || 15000;
  const initialKmTotali = computeVgfKmTotali(
    initialKmAnnui,
    initialDuration,
    sourceRequest?.kmTotali
  );
  const initialVgf =
    sourceRequest?.isUfficiale && sourceRequest.vgfFinaleCertificato > 0
      ? sourceRequest.vgfFinaleCertificato
      : sourceRequest?.vgfProposto || 0;

  const [activeTab, setActiveTab] = useState<'form' | 'preview'>('form');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savingDefaults, setSavingDefaults] = useState(false);
  const [defaultsSavedMsg, setDefaultsSavedMsg] = useState<string | null>(null);
  const [kmConsegnaText, setKmConsegnaText] = useState<string>(
    sourceRequest !== undefined && sourceRequest !== null
      ? String(sourceRequest.kmAttuali ?? 0)
      : '0'
  );

  const [form, setForm] = useState<BuybackPactData>({
    numeroPatto: generatePactNumber(sourceRequest),
    dataStipula: initialDate,
    concessionariaRagioneSociale: initialEntity.name,
    concessionariaSede: initialEntity.sede,
    concessionariaIndirizzo: initialEntity.indirizzo,
    concessionariaPiva: initialEntity.piva,
    consulenteNome:
      (userProfile.displayName || userProfile.email || sourceRequest?.venditoreNome || '').trim(),
    protocolloVgf: sourceRequest?.protocollo || '',

    clienteTipo: 'PRIVATO',
    clienteNome: sourceRequest?.clienteNome || '',
    clienteCodiceFiscale: '',
    clienteLuogoDataNascita: '',
    clienteIndirizzo: '',
    clienteDocumento: '',
    clienteTelefono: '',
    clienteEmail: '',

    tipoVendita: sourceRequest?.tipoVendita || 'NUOVO',
    marca: sourceRequest?.marca || 'FIAT',
    modello: sourceRequest?.modello || '',
    allestimento: sourceRequest?.allestimento || '',
    alimentazione: sourceRequest?.alimentazione || 'Mild Hybrid',
    cambio: sourceRequest?.cambio || 'Automatico',
    targa:
      sourceRequest?.targaOTelaio && sourceRequest.targaOTelaio.length <= 10
        ? sourceRequest.targaOTelaio
        : '',
    telaio:
      sourceRequest?.targaOTelaio && sourceRequest.targaOTelaio.length > 10
        ? sourceRequest.targaOTelaio
        : '',
    kmConsegna: sourceRequest?.kmAttuali ?? 0,
    durataMesi: initialDuration,
    prezzoVendita: sourceRequest?.prezzoVendita || 0,
    valoreRiacquistoGarantito: initialVgf,
    kmAnnui: initialKmAnnui,
    kmTotali: initialKmTotali,

    ...DEFAULT_BUYBACK_CLAUSES,
  });

  // Sync official dealership-wide legal clauses saved by Admin in Firestore
  useEffect(() => {
    const unsub = subscribeBuybackClausesSettings((clauses) => {
      setForm((prev) => ({
        ...prev,
        costoEccedenzaKm: clauses.costoEccedenzaKm,
        tolleranzaKm: clauses.tolleranzaKm,
        sogliaDecadenzaKmPercent: clauses.sogliaDecadenzaKmPercent,
        giorniPreavviso: clauses.giorniPreavviso,
        speseVolturaACarico: clauses.speseVolturaACarico,
        franchigiaDanni: clauses.franchigiaDanni,
        penaleMancataManutenzione: clauses.penaleMancataManutenzione,
        battistradaMinMm: clauses.battistradaMinMm,
        manutenzioneReteUfficiale: clauses.manutenzioneReteUfficiale,
        foroCompetente: clauses.foroCompetente,
        clausoleAggiuntive: clauses.clausoleAggiuntive,
      }));
    });
    return () => unsub();
  }, []);

  const updateField = <K extends keyof BuybackPactData>(key: K, value: BuybackPactData[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleDurataChange = (nextMonths: VgfDurationMonths) => {
    setForm((prev) => ({
      ...prev,
      durataMesi: nextMonths,
      kmTotali: Math.round((prev.kmAnnui || 0) * (nextMonths / 12)),
    }));
  };

  const handleKmAnnuiChange = (nextAnnual: number) => {
    setForm((prev) => ({
      ...prev,
      kmAnnui: nextAnnual,
      kmTotali: Math.round(nextAnnual * (prev.durataMesi / 12)),
    }));
  };

  const handleSaveAdminClauses = async () => {
    if (!isAdmin) return;
    setSavingDefaults(true);
    setDefaultsSavedMsg(null);
    setErrorMsg(null);
    try {
      await saveBuybackClausesSettings(
        {
          costoEccedenzaKm: form.costoEccedenzaKm,
          tolleranzaKm: form.tolleranzaKm,
          sogliaDecadenzaKmPercent: form.sogliaDecadenzaKmPercent,
          giorniPreavviso: form.giorniPreavviso,
          speseVolturaACarico: form.speseVolturaACarico,
          franchigiaDanni: form.franchigiaDanni,
          penaleMancataManutenzione: form.penaleMancataManutenzione,
          battistradaMinMm: form.battistradaMinMm,
          manutenzioneReteUfficiale: form.manutenzioneReteUfficiale,
          foroCompetente: form.foroCompetente,
          clausoleAggiuntive: form.clausoleAggiuntive,
        },
        userProfile.uid
      );
      setDefaultsSavedMsg('Clausole salvate come predefinite aziendali per tutti gli operatori.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Errore nel salvataggio delle clausole predefinite.'
      );
    } finally {
      setSavingDefaults(false);
    }
  };

  // Strict all-fields-compiled check before printing is allowed
  const missingFields = useMemo(() => {
    const missing: string[] = [];
    if (!form.concessionariaRagioneSociale.trim()) missing.push('Società del Gruppo');
    if (!form.concessionariaSede.trim()) missing.push('Sede Operativa');
    if (!form.concessionariaIndirizzo.trim()) missing.push('Indirizzo Sede');
    if (!form.concessionariaPiva.trim()) missing.push('P.IVA Concessionaria');
    if (!form.numeroPatto.trim()) missing.push('Numero Patto');
    if (!form.dataStipula.trim()) missing.push('Data Stipula');
    if (!form.consulenteNome.trim()) missing.push('Nome Venditore / Consulente');

    if (!form.clienteNome.trim()) missing.push('Nome / Ragione Sociale Cliente');
    if (!form.clienteCodiceFiscale.trim()) missing.push('Codice Fiscale / P.IVA Cliente');
    if (!form.clienteLuogoDataNascita.trim()) missing.push('Luogo e Data di Nascita');
    if (!form.clienteIndirizzo.trim()) missing.push('Indirizzo Residenza / Sede');
    if (!form.clienteDocumento.trim()) missing.push('Documento di Identità');
    if (!form.clienteTelefono.trim()) missing.push('Telefono Cliente');
    if (!form.clienteEmail.trim()) missing.push('Email Cliente');

    if (!form.marca.trim()) missing.push('Marca');
    if (!form.modello.trim()) missing.push('Modello');
    if (!form.allestimento.trim()) missing.push('Allestimento');
    if (!form.targa.trim()) missing.push('Targa');
    if (!form.telaio.trim()) missing.push('Telaio (VIN)');
    if (form.prezzoVendita <= 0) missing.push('Prezzo Vendita (€)');
    if (form.valoreRiacquistoGarantito <= 0) missing.push('Valore Futuro Garantito (€)');
    if (kmConsegnaText.trim() === '' || Number.isNaN(Number(kmConsegnaText)) || Number(kmConsegnaText) < 0) {
      missing.push('Km Iniziali');
    }
    if (form.kmAnnui <= 0) missing.push('Km Annui Contrattuali');
    if (form.kmTotali <= 0) missing.push('Kilometri Totali');
    return missing;
  }, [form, kmConsegnaText]);

  const isComplete = missingFields.length === 0;
  const articles = useMemo(() => buildBuybackLegalArticles(form), [form]);

  const fieldRing = (isMissing: boolean) =>
    isMissing
      ? 'border-amber-400 bg-amber-50/40 focus:border-[#B00014]'
      : 'border-slate-300 bg-white focus:border-[#0B1F42]';

  const handlePrintPdf = async (combinedWithVgf: boolean) => {
    setErrorMsg(null);
    if (!isComplete) {
      setErrorMsg(
        `Impossibile stampare: compila tutti i campi obbligatori (${missingFields.join(', ')}).`
      );
      setActiveTab('form');
      return;
    }

    if (combinedWithVgf && sourceRequest) {
      const tipoLabel = VGF_TYPE_META[sourceRequest.tipoVgf]?.label || sourceRequest.tipoVgf;
      await downloadCombinedVgfAndBuybackPdf(sourceRequest, tipoLabel, form);
    } else {
      downloadBuybackPactPdf(form);
    }
  };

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
                <div className="flex items-center gap-2 text-xs text-amber-300 font-semibold">
                  <FileSignature className="w-4 h-4 shrink-0" />
                  <span>
                    {sourceRequest
                      ? `Patto di Riacquisto da Certificazione VGF (${sourceRequest.tipoVendita})`
                      : 'Scrittura Privata · Formula Free-Value'}
                  </span>
                  {form.protocolloVgf && (
                    <>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono text-white">{form.protocolloVgf}</span>
                    </>
                  )}
                </div>
                <h2 className="font-display font-bold text-lg sm:text-xl mt-0.5 truncate">
                  Patto di Riacquisto Veicolo — {form.concessionariaRagioneSociale}
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Form / Preview Segmented Switch */}
              <div className="flex items-center p-0.5 bg-white/10 rounded-lg">
                <button
                  type="button"
                  onClick={() => setActiveTab('form')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'form'
                      ? 'bg-white text-[#0B1F42]'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  Compilazione
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('preview')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    activeTab === 'preview'
                      ? 'bg-white text-[#0B1F42]'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  Anteprima Contratto
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* Full-Screen Scrollable Body */}
        <div className="flex-1 overflow-y-auto bg-[#F8FAFC] px-4 sm:px-8 py-6 sm:py-8">
          <div className="max-w-7xl mx-auto w-full space-y-5">
          {sourceRequest && (
            <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-slate-800 text-xs flex items-start gap-2.5">
              <FileSignature className="w-4 h-4 text-[#0B1F42] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[#0B1F42]">
                  Dati importati automaticamente dalla Certificazione VGF {sourceRequest.protocollo} ({sourceRequest.tipoVendita})
                </p>
                <p className="text-slate-600 mt-0.5">
                  Veicolo, durata, chilometri totali e Valore Futuro Garantito certificato sono già
                  precompilati. Completa i dati anagrafici del cliente e gli estremi mancanti del
                  veicolo per abilitare la stampa in PDF del Patto di Riacquisto.
                </p>
              </div>
            </div>
          )}

          {/* Completeness Status Bar */}
          {!isComplete ? (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-bold">
                  Stampa bloccata — Mancano {missingFields.length} campi obbligatori da compilare:
                </p>
                <p className="mt-0.5 text-amber-900 leading-relaxed">
                  {missingFields.join(' · ')}
                </p>
              </div>
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span className="font-semibold">
                Tutti i campi obbligatori sono compilati. Puoi procedere alla stampa del PDF ufficiale.
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
              <span className="font-medium">{errorMsg}</span>
            </div>
          )}

          {activeTab === 'form' ? (
            <div className="space-y-5">
              {/* High-Contrast VGF Buyback Value Summary Strip */}
              <div className="bg-[#0B1F42] text-white rounded-xl p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                <div className="lg:col-span-5">
                  <label className="block text-xs font-bold text-amber-300 mb-1.5">
                    Valore Futuro Garantito / Prezzo di Riacquisto (€) *
                  </label>
                  <CurrencyInput
                    required
                    variant="hero"
                    value={form.valoreRiacquistoGarantito}
                    onChange={(v) => updateField('valoreRiacquistoGarantito', v)}
                    placeholder="15.000,00"
                  />
                </div>
                <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                  <div>
                    <span className="text-slate-300 block">Importo Garantito</span>
                    <strong className="font-display text-base text-white mt-0.5 block">
                      {formatEuro(form.valoreRiacquistoGarantito)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-300 block">Durata VGF</span>
                    <strong className="font-mono text-base text-white mt-0.5 block">
                      {form.durataMesi} mesi
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-300 block">Kilometri Totali</span>
                    <strong className="font-mono text-base text-white mt-0.5 block">
                      {formatItalianNumber(form.kmTotali, 0)} km
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-300 block">Eccedenza Km</span>
                    <strong className="font-mono text-base text-amber-300 mt-0.5 block">
                      {formatEuro(form.costoEccedenzaKm)}/km
                    </strong>
                  </div>
                </div>
              </div>

              {/* Section 1: Concessionaria & Dati Atto */}
              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h3 className="font-display font-bold text-sm text-[#0B1F42] border-b border-slate-200 pb-2">
                  1. Dati Concessionaria &amp; Venditore Incaricato
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Società del Gruppo *
                    </label>
                    <select
                      value={form.concessionariaRagioneSociale}
                      onChange={(e) => {
                        const selected = DEALERSHIP_ENTITIES.find(
                          (ent) => ent.name === e.target.value
                        );
                        if (!selected) return;
                        setForm((prev) => ({
                          ...prev,
                          concessionariaRagioneSociale: selected.name,
                          concessionariaSede: selected.sede,
                          concessionariaIndirizzo: selected.indirizzo,
                          concessionariaPiva: selected.piva,
                        }));
                      }}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-semibold text-[#0B1F42]"
                    >
                      {DEALERSHIP_ENTITIES.map((ent) => (
                        <option key={ent.name} value={ent.name}>
                          {ent.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Sede Operativa *
                    </label>
                    <input
                      type="text"
                      value={form.concessionariaSede}
                      readOnly={!isAdmin}
                      onChange={(e) => updateField('concessionariaSede', e.target.value)}
                      className={`w-full px-3 py-2 text-sm border rounded-lg ${
                        !isAdmin
                          ? 'bg-slate-50 text-slate-700 border-slate-200'
                          : fieldRing(!form.concessionariaSede.trim())
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Indirizzo Sede Legale *
                    </label>
                    <input
                      type="text"
                      value={form.concessionariaIndirizzo}
                      readOnly={!isAdmin}
                      onChange={(e) => updateField('concessionariaIndirizzo', e.target.value)}
                      className={`w-full px-3 py-2 text-sm border rounded-lg ${
                        !isAdmin
                          ? 'bg-slate-50 text-slate-700 border-slate-200'
                          : fieldRing(!form.concessionariaIndirizzo.trim())
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      P.IVA Concessionaria *
                    </label>
                    <input
                      type="text"
                      value={form.concessionariaPiva}
                      readOnly={!isAdmin}
                      onChange={(e) => updateField('concessionariaPiva', e.target.value)}
                      className={`w-full px-3 py-2 text-sm font-mono border rounded-lg ${
                        !isAdmin
                          ? 'bg-slate-50 text-slate-700 border-slate-200'
                          : fieldRing(!form.concessionariaPiva.trim())
                      }`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Numero Patto / Rif. *
                    </label>
                    <input
                      type="text"
                      value={form.numeroPatto}
                      onChange={(e) => updateField('numeroPatto', e.target.value)}
                      className={`w-full px-3 py-2 text-sm font-mono border rounded-lg ${fieldRing(
                        !form.numeroPatto.trim()
                      )}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Data Stipula *
                    </label>
                    <input
                      type="date"
                      value={form.dataStipula}
                      onChange={(e) => updateField('dataStipula', e.target.value)}
                      className={`w-full px-3 py-2 text-sm font-mono border rounded-lg ${fieldRing(
                        !form.dataStipula.trim()
                      )}`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nome Venditore / Consulente (Automatico dall&apos;account loggato)
                    </label>
                    <input
                      type="text"
                      readOnly
                      value={form.consulenteNome}
                      className="w-full px-3 py-2 text-sm font-semibold text-[#0B1F42] bg-slate-50 border border-slate-200 rounded-lg cursor-default outline-none"
                    />
                  </div>
                </div>
              </section>

              {/* Section 2: Dati Cliente */}
              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-2">
                  <h3 className="font-display font-bold text-sm text-[#0B1F42]">
                    2. Dati Anagrafici Cliente (tutti obbligatori)
                  </h3>
                  <div className="flex items-center p-0.5 bg-slate-100 rounded-lg">
                    {(['PRIVATO', 'AZIENDA'] as BuybackCustomerKind[]).map((kind) => (
                      <button
                        key={kind}
                        type="button"
                        onClick={() => updateField('clienteTipo', kind)}
                        className={`px-3 py-1 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                          form.clienteTipo === kind
                            ? 'bg-white text-[#0B1F42] shadow-xs'
                            : 'text-slate-600 hover:text-[#0B1F42]'
                        }`}
                      >
                        {kind === 'PRIVATO' ? 'Cliente Privato' : 'Azienda / P.IVA'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {form.clienteTipo === 'AZIENDA'
                        ? 'Ragione Sociale e Legale Rappresentante *'
                        : 'Nome e Cognome Cliente *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={form.clienteNome}
                      onChange={(e) => updateField('clienteNome', e.target.value)}
                      placeholder="Es. Mario Rossi"
                      className={`w-full px-3 py-2 text-sm border rounded-lg ${fieldRing(
                        !form.clienteNome.trim()
                      )}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Codice Fiscale / P.IVA *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.clienteCodiceFiscale}
                      onChange={(e) =>
                        updateField('clienteCodiceFiscale', e.target.value.toUpperCase())
                      }
                      placeholder="RSSMRA80A01G999Z"
                      className={`w-full px-3 py-2 text-sm font-mono uppercase border rounded-lg ${fieldRing(
                        !form.clienteCodiceFiscale.trim()
                      )}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {form.clienteTipo === 'AZIENDA'
                        ? 'Luogo/Data Nascita Leg. Rapp. *'
                        : 'Luogo e Data di Nascita *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={form.clienteLuogoDataNascita}
                      onChange={(e) => updateField('clienteLuogoDataNascita', e.target.value)}
                      placeholder="Prato, 01/01/1980"
                      className={`w-full px-3 py-2 text-sm border rounded-lg ${fieldRing(
                        !form.clienteLuogoDataNascita.trim()
                      )}`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Indirizzo di Residenza / Sede Legale *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.clienteIndirizzo}
                      onChange={(e) => updateField('clienteIndirizzo', e.target.value)}
                      placeholder="Via Roma 10, 59100 Prato (PO)"
                      className={`w-full px-3 py-2 text-sm border rounded-lg ${fieldRing(
                        !form.clienteIndirizzo.trim()
                      )}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Documento Identità (Tipo e N°) *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.clienteDocumento}
                      onChange={(e) => updateField('clienteDocumento', e.target.value)}
                      placeholder="C.I. CA12345AB"
                      className={`w-full px-3 py-2 text-sm border rounded-lg ${fieldRing(
                        !form.clienteDocumento.trim()
                      )}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Telefono * / Email *
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="tel"
                        required
                        value={form.clienteTelefono}
                        onChange={(e) => updateField('clienteTelefono', e.target.value)}
                        placeholder="Cellulare"
                        className={`w-full px-2.5 py-2 text-xs border rounded-lg ${fieldRing(
                          !form.clienteTelefono.trim()
                        )}`}
                      />
                      <input
                        type="email"
                        required
                        value={form.clienteEmail}
                        onChange={(e) => updateField('clienteEmail', e.target.value)}
                        placeholder="Email"
                        className={`w-full px-2.5 py-2 text-xs border rounded-lg ${fieldRing(
                          !form.clienteEmail.trim()
                        )}`}
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* Section 3: Veicolo & Piano Free-Value (NO Società Finanziaria / NO N° Contratto) */}
              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <h3 className="font-display font-bold text-sm text-[#0B1F42] border-b border-slate-200 pb-2">
                  3. Identificazione Veicolo &amp; Piano Free-Value
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tipologia *
                    </label>
                    <select
                      value={form.tipoVendita}
                      onChange={(e) => updateField('tipoVendita', e.target.value as VgfSaleType)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    >
                      {VGF_SALE_TYPES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Marca *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.marca}
                      onChange={(e) => updateField('marca', e.target.value.toUpperCase())}
                      className={`w-full px-3 py-2 text-sm uppercase border rounded-lg ${fieldRing(
                        !form.marca.trim()
                      )}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Modello *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.modello}
                      onChange={(e) => updateField('modello', e.target.value)}
                      placeholder="Es. Grande Panda, Avenger..."
                      className={`w-full px-3 py-2 text-sm border rounded-lg ${fieldRing(
                        !form.modello.trim()
                      )}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Allestimento *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.allestimento}
                      onChange={(e) => updateField('allestimento', e.target.value)}
                      placeholder="Es. La Prima 1.2 100cv"
                      className={`w-full px-3 py-2 text-sm border rounded-lg ${fieldRing(
                        !form.allestimento.trim()
                      )}`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Alimentazione *
                    </label>
                    <select
                      value={form.alimentazione}
                      onChange={(e) => updateField('alimentazione', e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    >
                      {VGF_FUEL_OPTIONS.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Cambio *
                    </label>
                    <select
                      value={form.cambio}
                      onChange={(e) => updateField('cambio', e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    >
                      {VGF_GEARBOX_OPTIONS.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Targa *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.targa}
                      onChange={(e) => updateField('targa', e.target.value.toUpperCase())}
                      placeholder="Es. GR123AB"
                      className={`w-full px-3 py-2 text-sm font-mono uppercase border rounded-lg ${fieldRing(
                        !form.targa.trim()
                      )}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Telaio (VIN) *
                    </label>
                    <input
                      type="text"
                      required
                      value={form.telaio}
                      onChange={(e) => updateField('telaio', e.target.value.toUpperCase())}
                      placeholder="17 caratteri"
                      className={`w-full px-3 py-2 text-sm font-mono uppercase border rounded-lg ${fieldRing(
                        !form.telaio.trim()
                      )}`}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Prezzo Vendita (€) *
                    </label>
                    <CurrencyInput
                      required
                      value={form.prezzoVendita}
                      onChange={(v) => updateField('prezzoVendita', v)}
                      placeholder="21.900,00"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Durata VGF (Mesi) *
                    </label>
                    <select
                      value={form.durataMesi}
                      onChange={(e) =>
                        handleDurataChange(Number(e.target.value) as VgfDurationMonths)
                      }
                      className="w-full px-3 py-2 text-sm font-mono font-bold bg-white border border-slate-300 rounded-lg text-[#0B1F42]"
                    >
                      {VGF_DURATION_OPTIONS.map((m) => (
                        <option key={m} value={m}>
                          {m} mesi
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Km Iniziali Veicolo *
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={500000}
                      value={kmConsegnaText}
                      onChange={(e) => {
                        setKmConsegnaText(e.target.value);
                        updateField('kmConsegna', Math.max(0, Number(e.target.value) || 0));
                      }}
                      className={`w-full px-3 py-2 text-sm font-mono tabular-nums border rounded-lg ${fieldRing(
                        kmConsegnaText.trim() === '' || Number(kmConsegnaText) < 0
                      )}`}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Km Annui Contrattuali *
                    </label>
                    <input
                      type="number"
                      min={5000}
                      max={100000}
                      step={1000}
                      value={form.kmAnnui}
                      onChange={(e) => handleKmAnnuiChange(Number(e.target.value) || 0)}
                      className={`w-full px-3 py-2 text-sm font-mono tabular-nums border rounded-lg ${fieldRing(
                        form.kmAnnui <= 0
                      )}`}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Kilometri Totali Contrattuali *
                    </label>
                    <input
                      type="number"
                      min={1000}
                      max={1000000}
                      step={1000}
                      value={form.kmTotali}
                      onChange={(e) => updateField('kmTotali', Number(e.target.value) || 0)}
                      className={`w-full px-3 py-2 text-sm font-mono font-bold tabular-nums border rounded-lg text-[#0B1F42] ${fieldRing(
                        form.kmTotali <= 0
                      )}`}
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-end">
                    <div className="w-full px-3 py-2 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600">
                      Nessuna data di scadenza fissa: il cliente dovrà comunicare la propria scelta
                      almeno <strong className="text-[#0B1F42]">{form.giorniPreavviso} giorni</strong>{' '}
                      prima della scadenza della maxirata finale del finanziamento.
                    </div>
                  </div>
                </div>
              </section>

              {/* Section 4: Clausole Economiche & Legali (Admin-Only Editable!) */}
              <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <h3 className="font-display font-bold text-sm text-[#0B1F42] flex items-center gap-2">
                    <Scale className="w-4 h-4 text-[#B00014]" />
                    <span>4. Clausole Economiche &amp; Legali del Riacquisto</span>
                  </h3>
                  {isAdmin ? (
                    <button
                      type="button"
                      disabled={savingDefaults}
                      onClick={handleSaveAdminClauses}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-white bg-[#0B1F42] hover:bg-[#132E5E] disabled:opacity-60 rounded-lg cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5 text-amber-300" />
                      {savingDefaults
                        ? 'Salvataggio...'
                        : 'Salva come predefinite per tutti'}
                    </button>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
                      <Lock className="w-3.5 h-3.5 text-[#B00014]" />
                      Parametri aziendali fissi — Modificabili solo dall&apos;F&amp;I Manager
                    </span>
                  )}
                </div>

                {defaultsSavedMsg && (
                  <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span className="font-medium">{defaultsSavedMsg}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Costo Eccedenza Km (€/km)
                    </label>
                    {isAdmin ? (
                      <CurrencyInput
                        value={form.costoEccedenzaKm}
                        onChange={(v) => updateField('costoEccedenzaKm', v)}
                        placeholder="0,20"
                      />
                    ) : (
                      <div className="w-full px-3 py-2 text-sm font-mono font-bold bg-slate-50 border border-slate-200 rounded-lg text-[#0B1F42]">
                        {formatEuro(form.costoEccedenzaKm)}
                      </div>
                    )}
                    <span className="text-[11px] text-slate-500">IVA inclusa per ogni km extra</span>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Tolleranza Km Gratuita
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={20000}
                      step={100}
                      disabled={!isAdmin}
                      value={form.tolleranzaKm}
                      onChange={(e) => updateField('tolleranzaKm', Number(e.target.value) || 0)}
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white disabled:bg-slate-50 disabled:text-slate-700 border border-slate-300 disabled:border-slate-200 rounded-lg"
                    />
                    <span className="text-[11px] text-slate-500">0 km = nessuna franchigia km</span>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Soglia Decadenza Km (+%)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      step={1}
                      disabled={!isAdmin}
                      value={form.sogliaDecadenzaKmPercent}
                      onChange={(e) =>
                        updateField('sogliaDecadenzaKmPercent', Number(e.target.value) || 10)
                      }
                      className="w-full px-3 py-2 text-sm font-mono font-bold tabular-nums bg-white disabled:bg-slate-50 disabled:text-[#0B1F42] border border-slate-300 disabled:border-slate-200 rounded-lg"
                    />
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      Decade oltre{' '}
                      {formatItalianNumber(
                        Math.round(form.kmTotali * (1 + form.sogliaDecadenzaKmPercent / 100)),
                        0
                      )}{' '}
                      km
                    </span>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Preavviso Scritto (Giorni)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={180}
                      step={5}
                      disabled={!isAdmin}
                      value={form.giorniPreavviso}
                      onChange={(e) => updateField('giorniPreavviso', Number(e.target.value) || 60)}
                      className="w-full px-3 py-2 text-sm font-mono font-bold tabular-nums bg-white disabled:bg-slate-50 disabled:text-[#0B1F42] border border-slate-300 disabled:border-slate-200 rounded-lg"
                    />
                    <span className="text-[11px] text-slate-500">
                      Giorni prima scadenza maxirata finale
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Spese Voltura / PRA
                    </label>
                    <select
                      disabled={!isAdmin}
                      value={form.speseVolturaACarico}
                      onChange={(e) =>
                        updateField(
                          'speseVolturaACarico',
                          e.target.value as 'CLIENTE' | 'CONCESSIONARIA'
                        )
                      }
                      className="w-full px-3 py-2 text-sm font-semibold bg-white disabled:bg-slate-50 disabled:text-[#0B1F42] border border-slate-300 disabled:border-slate-200 rounded-lg"
                    >
                      <option value="CLIENTE">A carico del Cliente (senza importo)</option>
                      <option value="CONCESSIONARIA">A carico della Concessionaria</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Franchigia Danni Usura (€)
                    </label>
                    {isAdmin ? (
                      <CurrencyInput
                        value={form.franchigiaDanni}
                        onChange={(v) => updateField('franchigiaDanni', v)}
                        placeholder="250,00"
                      />
                    ) : (
                      <div className="w-full px-3 py-2 text-sm font-mono font-bold bg-slate-50 border border-slate-200 rounded-lg text-[#0B1F42]">
                        {formatEuro(form.franchigiaDanni)}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Penale Tagliando Mancante (€)
                    </label>
                    {isAdmin ? (
                      <CurrencyInput
                        value={form.penaleMancataManutenzione}
                        onChange={(v) => updateField('penaleMancataManutenzione', v)}
                        placeholder="500,00"
                      />
                    ) : (
                      <div className="w-full px-3 py-2 text-sm font-mono font-bold bg-slate-50 border border-slate-200 rounded-lg text-[#0B1F42]">
                        {formatEuro(form.penaleMancataManutenzione)}
                      </div>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Battistrada Min. Pneumatici (mm)
                    </label>
                    <input
                      type="number"
                      min={1.6}
                      max={10}
                      step={0.5}
                      disabled={!isAdmin}
                      value={form.battistradaMinMm}
                      onChange={(e) =>
                        updateField('battistradaMinMm', Number(e.target.value) || 3)
                      }
                      className="w-full px-3 py-2 text-sm font-mono font-bold tabular-nums bg-white disabled:bg-slate-50 disabled:text-[#0B1F42] border border-slate-300 disabled:border-slate-200 rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Foro Competente
                    </label>
                    <input
                      type="text"
                      disabled={!isAdmin}
                      value={form.foroCompetente}
                      onChange={(e) => updateField('foroCompetente', e.target.value)}
                      className="w-full px-3 py-2 text-sm font-semibold bg-white disabled:bg-slate-50 disabled:text-[#0B1F42] border border-slate-300 disabled:border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-3 flex items-center pt-5">
                    <label className="inline-flex items-center gap-2.5 text-xs font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        disabled={!isAdmin}
                        checked={form.manutenzioneReteUfficiale}
                        onChange={(e) =>
                          updateField('manutenzioneReteUfficiale', e.target.checked)
                        }
                        className="w-4 h-4 accent-[#0B1F42]"
                      />
                      <span>
                        Vincola manutenzione programmata presso officine Gruppo Palmucci / Rete
                        Ufficiale
                      </span>
                    </label>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Clausole Aggiuntive / Accordi Particolari (opzionale{isAdmin ? '' : ' · sola lettura'})
                  </label>
                  <textarea
                    rows={2}
                    maxLength={800}
                    disabled={!isAdmin}
                    value={form.clausoleAggiuntive}
                    onChange={(e) => updateField('clausoleAggiuntive', e.target.value)}
                    placeholder={
                      isAdmin
                        ? 'Eventuali condizioni particolari valide per il patto...'
                        : 'Nessuna clausola aggiuntiva inserita dalla Direzione F&I'
                    }
                    className="w-full px-3 py-2 text-sm bg-white disabled:bg-slate-50 disabled:text-slate-600 border border-slate-300 disabled:border-slate-200 rounded-lg"
                  />
                </div>
              </section>
            </div>
          ) : (
            /* Live Contract Preview */
            <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-4xl mx-auto space-y-6 text-slate-800 shadow-xs">
              <div className="text-center border-b border-slate-200 pb-4">
                <div className="text-xs font-bold text-[#B00014] tracking-wider uppercase">
                  {form.concessionariaRagioneSociale} · P.IVA {form.concessionariaPiva} · Rif.{' '}
                  {form.numeroPatto}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {form.concessionariaIndirizzo}
                </div>
                <h3 className="font-display text-xl font-extrabold text-[#0B1F42] mt-1.5">
                  Scrittura Privata — Patto di Riacquisto Veicolo (Formula Free-Value)
                </h3>
                <p className="text-xs text-slate-600 mt-1.5">
                  Valore Garantito:{' '}
                  <strong className="text-[#0B1F42]">
                    {formatEuro(form.valoreRiacquistoGarantito)}
                  </strong>{' '}
                  · Kilometri Totali:{' '}
                  <strong className="text-[#0B1F42]">
                    {formatItalianNumber(form.kmTotali, 0)} km
                  </strong>{' '}
                  · Eccedenza:{' '}
                  <strong className="text-[#0B1F42]">
                    {formatEuro(form.costoEccedenzaKm)}/km
                  </strong>{' '}
                  · Franchigia:{' '}
                  <strong className="text-[#0B1F42]">{formatEuro(form.franchigiaDanni)}</strong>
                </p>
              </div>

              <div className="space-y-4">
                {articles.map((art) => (
                  <div key={art.number} className="space-y-1.5">
                    <h4 className="font-display font-bold text-sm text-[#0B1F42]">
                      {art.number} — {art.title}
                    </h4>
                    {art.paragraphs.map((p, idx) => (
                      <p key={idx} className="text-xs text-slate-700 leading-relaxed">
                        {renderRichText(p)}
                      </p>
                    ))}
                  </div>
                ))}
              </div>

              {/* Signature Preview with Printed Vendor Name */}
              <div className="pt-5 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase text-slate-500">
                    La Concessionaria ({form.concessionariaRagioneSociale})
                  </div>
                  <div className="font-bold text-[#0B1F42] text-sm">
                    Consulente Vendite: {form.consulenteNome || '—'}
                  </div>
                  <div className="pt-8 border-b border-slate-400" />
                  <div className="text-[11px] text-slate-500">
                    Firma {form.consulenteNome || 'Venditore'} / Timbro Concessionaria
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase text-slate-500">Il Cliente</div>
                  <div className="font-bold text-[#0B1F42] text-sm">
                    {form.clienteNome || '—'}
                  </div>
                  <div className="pt-8 border-b border-slate-400" />
                  <div className="text-[11px] text-slate-500">Firma per esteso del Cliente</div>
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-[#0B1F42]/30 space-y-2">
                <div className="text-xs font-bold text-[#B00014] uppercase">
                  Approvazione Specifica ai sensi degli Artt. 1341 e 1342 c.c.
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">
                  Il Cliente <strong className="text-[#0B1F42]">{form.clienteNome || '___'}</strong>{' '}
                  dichiara di approvare specificamente per iscritto le clausole degli Artt. 2, 3 (
                  <strong className="text-[#0B1F42]">
                    {formatEuro(form.costoEccedenzaKm)}/km, soglia +{form.sogliaDecadenzaKmPercent}%
                  </strong>
                  ), 4 (
                  <strong className="text-[#0B1F42]">
                    spese di voltura a carico{' '}
                    {form.speseVolturaACarico === 'CLIENTE' ? 'del Cliente' : 'della Concessionaria'}
                  </strong>
                  ), 5 (
                  <strong className="text-[#0B1F42]">
                    franchigia {formatEuro(form.franchigiaDanni)}, battistrada{' '}
                    {formatItalianNumber(form.battistradaMinMm, 1)} mm
                  </strong>
                  ), 6 (
                  <strong className="text-[#0B1F42]">
                    manutenzione programmata, penale {formatEuro(form.penaleMancataManutenzione)}
                  </strong>
                  ), 7 (
                  <strong className="text-[#0B1F42]">
                    preavviso {form.giorniPreavviso} giorni prima della scadenza della maxirata finale
                  </strong>
                  ), 8, 9 e 10 (
                  <strong className="text-[#0B1F42]">Foro di {form.foroCompetente}</strong>).
                </p>
              </div>
            </div>
          )}
          </div>
        </div>

        {/* Sticky Full-Screen Footer Actions */}
        <footer className="px-4 sm:px-8 py-3.5 bg-white border-t border-slate-200 shrink-0">
          <div className="max-w-7xl mx-auto w-full flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 flex-wrap">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:border-[#0B1F42] hover:text-[#0B1F42] rounded-xl cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Torna indietro</span>
              </button>
              <div className="text-xs text-slate-600">
                {isComplete ? (
                  <span className="font-semibold text-emerald-700">
                    Pronto per la stampa · Dati chiave in grassetto + firma venditore ({form.consulenteNome})
                  </span>
                ) : (
                  <span className="font-semibold text-amber-800">
                    Compila tutti i {missingFields.length} campi mancanti per abilitare la stampa PDF
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              {sourceRequest ? (
                <>
                  <button
                    type="button"
                    disabled={!isComplete}
                    onClick={() => handlePrintPdf(true)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-[#0B1F42] bg-slate-100 hover:bg-slate-200 disabled:opacity-45 disabled:cursor-not-allowed rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" />
                    Certificato + Patto (PDF Unico)
                  </button>
                  <button
                    type="button"
                    disabled={!isComplete}
                    onClick={() => handlePrintPdf(false)}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#B00014] hover:bg-[#930011] disabled:opacity-45 disabled:cursor-not-allowed rounded-xl cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" />
                    Stampa Patto di Riacquisto PDF
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={!isComplete}
                  onClick={() => handlePrintPdf(false)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#B00014] hover:bg-[#930011] disabled:opacity-45 disabled:cursor-not-allowed rounded-xl cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-4 h-4" />
                  Scarica Patto di Riacquisto PDF
                </button>
              )}
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};
