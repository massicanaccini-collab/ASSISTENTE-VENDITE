import React, { useMemo, useState } from 'react';
import { AlertCircle, AlertTriangle, ArrowLeft, Building2, Save } from 'lucide-react';
import {
  NUOVA_4M_BACKUP_CERTIFIER_EMAIL,
  NUOVA_4M_PRIMARY_CERTIFIER_EMAIL,
  TRADE_IN_COMPANIES,
  VGF_DURATION_OPTIONS,
  VGF_FUEL_OPTIONS,
  VGF_GEARBOX_OPTIONS,
  VGF_SALE_TYPES,
  VGF_TYPE_META,
  VGF_TYPE_ORDER,
  getVgfFormulaAlert,
} from '../../constants/packages';
import type { VgfRequestFormInput } from '../../services/vgfService';
import type {
  ClientEntityType,
  TradeInCompany,
  UserProfileDoc,
  VgfDurationMonths,
  VgfFuelType,
  VgfGearboxType,
  VgfRequestDoc,
  VgfSaleType,
  VgfType,
} from '../../types';
import { computeVgfKmTotali, formatEuro, formatItalianNumber } from '../../utils/currency';
import { ClientTypeSelector } from '../ClientTypeSelector';
import { CurrencyInput } from './CurrencyInput';

interface VgfFormModalProps {
  userProfile: UserProfileDoc;
  initialRequest?: VgfRequestDoc | null;
  onClose: () => void;
  onSubmit: (input: VgfRequestFormInput) => Promise<void>;
}

export const VgfFormModal: React.FC<VgfFormModalProps> = ({
  userProfile,
  initialRequest,
  onClose,
  onSubmit,
}) => {
  const splitName = useMemo(() => {
    if (!initialRequest) return { nome: '', cognome: '' };
    if (initialRequest.clienteNomeProp || initialRequest.clienteCognome) {
      return {
        nome: initialRequest.clienteNomeProp || '',
        cognome: initialRequest.clienteCognome || '',
      };
    }
    const parts = initialRequest.clienteNome.split(' ');
    return {
      nome: parts[0] || '',
      cognome: parts.slice(1).join(' '),
    };
  }, [initialRequest]);

  const [azienda, setAzienda] = useState<TradeInCompany>(
    initialRequest?.azienda || 'PALMUCCI SPA'
  );
  const [tipoCliente, setTipoCliente] = useState<ClientEntityType>(
    initialRequest?.tipoCliente || 'PRIVATO'
  );
  const [clienteNomeProp, setClienteNomeProp] = useState(
    initialRequest?.tipoCliente === 'AZIENDA' ? '' : splitName.nome
  );
  const [clienteCognome, setClienteCognome] = useState(
    initialRequest?.tipoCliente === 'AZIENDA'
      ? initialRequest.clienteNome || splitName.cognome
      : splitName.cognome
  );
  const [tipoVgf, setTipoVgf] = useState<VgfType>(initialRequest?.tipoVgf || 'FREE_VALUE');
  const [tipoVendita, setTipoVendita] = useState<VgfSaleType>(
    initialRequest?.tipoVendita || 'NUOVO'
  );
  const [marca, setMarca] = useState(initialRequest?.marca || 'FIAT');
  const [modello, setModello] = useState(initialRequest?.modello || '');
  const [allestimento, setAllestimento] = useState(initialRequest?.allestimento || '');
  const [alimentazione, setAlimentazione] = useState<VgfFuelType>(
    initialRequest?.alimentazione || 'Mild Hybrid'
  );
  const [cambio, setCambio] = useState<VgfGearboxType>(initialRequest?.cambio || 'Automatico');
  const [targaOTelaio, setTargaOTelaio] = useState(initialRequest?.targaOTelaio || '');
  const [kmAttuali, setKmAttuali] = useState<string>(String(initialRequest?.kmAttuali ?? 0));
  const [prezzoVendita, setPrezzoVendita] = useState<number>(initialRequest?.prezzoVendita ?? 0);
  const [durataMesi, setDurataMesi] = useState<VgfDurationMonths>(
    initialRequest?.durataMesi || 36
  );
  const [kmAnnui, setKmAnnui] = useState<string>(String(initialRequest?.kmAnnui ?? 15000));
  const [kmTotali, setKmTotali] = useState<string>(
    String(
      computeVgfKmTotali(
        initialRequest?.kmAnnui ?? 15000,
        initialRequest?.durataMesi ?? 36,
        initialRequest?.kmTotali
      )
    )
  );
  const [vgfProposto, setVgfProposto] = useState<number>(initialRequest?.vgfProposto ?? 0);
  const [noteVenditore, setNoteVenditore] = useState(initialRequest?.noteVenditore || '');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const formulaAlert = useMemo(() => getVgfFormulaAlert(tipoVgf), [tipoVgf]);

  const vgfPctPreview = useMemo(() => {
    const base = Number(prezzoVendita) || 0;
    const vgf = Number(vgfProposto) || 0;
    if (base <= 0 || vgf <= 0) return null;
    return Math.round((vgf / base) * 1000) / 10;
  }, [prezzoVendita, vgfProposto]);

  const handleDurataChange = (nextDurata: VgfDurationMonths) => {
    setDurataMesi(nextDurata);
    const annual = Number(kmAnnui) || 0;
    setKmTotali(String(Math.round(annual * (nextDurata / 12))));
  };

  const handleKmAnnuiChange = (nextValue: string) => {
    setKmAnnui(nextValue);
    const annual = Number(nextValue) || 0;
    setKmTotali(String(Math.round(annual * (durataMesi / 12))));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (tipoCliente === 'AZIENDA') {
      if (!clienteCognome.trim()) {
        setErrorMsg('Inserisci la Ragione Sociale del cliente azienda.');
        return;
      }
    } else if (!clienteNomeProp.trim() || !clienteCognome.trim()) {
      setErrorMsg('Inserisci Nome e Cognome del cliente.');
      return;
    }
    if (prezzoVendita <= 0) {
      setErrorMsg('Inserisci un prezzo di vendita valido maggiore di zero.');
      return;
    }
    if (vgfProposto <= 0) {
      setErrorMsg('Inserisci un valore VGF proposto maggiore di zero.');
      return;
    }
    if ((Number(kmTotali) || 0) <= 0) {
      setErrorMsg('Inserisci i kilometri totali del piano VGF.');
      return;
    }

    setBusy(true);
    try {
      await onSubmit({
        azienda,
        tipoCliente,
        clienteNomeProp: tipoCliente === 'AZIENDA' ? '' : clienteNomeProp,
        clienteCognome,
        tipoVgf,
        riferimentoPratica: '',
        tipoVendita,
        marca,
        modello,
        allestimento,
        alimentazione,
        cambio,
        targaOTelaio,
        kmAttuali: Number(kmAttuali) || 0,
        prezzoVendita,
        durataMesi,
        kmAnnui: Number(kmAnnui) || 15000,
        kmTotali: Number(kmTotali) || Math.round((Number(kmAnnui) || 15000) * (durataMesi / 12)),
        vgfProposto,
        noteVenditore,
      });
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Errore nel salvataggio della pratica.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-50 flex flex-col overflow-hidden">
      <div className="w-full h-full flex flex-col overflow-hidden">
        <header className="bg-[#0B1F42] px-4 sm:px-8 py-3.5 border-b border-white/10 text-white shrink-0">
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
                <h2 className="font-display font-bold text-lg truncate">
                  {initialRequest
                    ? `Modifica Pratica ${initialRequest.protocollo}`
                    : 'Nuova Richiesta di Certificazione VGF'}
                </h2>
                <p className="text-xs text-slate-300 mt-0.5 truncate">
                  Operatore: <strong>{userProfile.displayName}</strong> · Sede: {userProfile.sede}
                </p>
              </div>
            </div>
          </div>
        </header>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto bg-slate-50 px-4 sm:px-8 py-6 sm:py-8">
            <div className="max-w-7xl mx-auto w-full bg-white border border-slate-200 rounded-xl p-5 sm:p-8 space-y-6">
          {errorMsg && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-900 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
              <span className="font-medium">{errorMsg}</span>
            </div>
          )}

          {/* Section 0: Intestazione Azienda & Instradamento Certificazione */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B1F42] border-b border-slate-200 pb-1.5 flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5 text-[#B00014]" />
              Intestazione Azienda &amp; Flusso Certificazione *
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {TRADE_IN_COMPANIES.map((comp) => {
                const selected = azienda === comp.value;
                return (
                  <button
                    key={comp.value}
                    type="button"
                    onClick={() => setAzienda(comp.value)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#0B1F42] border-[#0B1F42] text-white shadow-sm'
                        : 'bg-white border-slate-300 text-slate-700 hover:border-[#0B1F42]'
                    }`}
                  >
                    <div className="text-xs font-extrabold tracking-tight">{comp.label}</div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        selected ? 'text-amber-300' : 'text-slate-500'
                      }`}
                    >
                      {comp.value === 'NUOVA 4M SRL'
                        ? 'Certificazione dedicata Nuova 4M'
                        : 'Flusso standard Gruppo Palmucci'}
                    </div>
                  </button>
                );
              })}
            </div>

            {azienda === 'NUOVA 4M SRL' ? (
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-[#0B1F42]">
                <strong>Instradamento Nuova 4M S.r.l.:</strong> doppia certificazione VGF riservata
                a <strong>Massimiliano Parenti</strong> (Resp. Nuovo,{' '}
                <strong className="font-mono">{NUOVA_4M_BACKUP_CERTIFIER_EMAIL}</strong>) e{' '}
                <strong>Maurizio Muffi</strong> (Resp. Usato,{' '}
                <strong className="font-mono">{NUOVA_4M_PRIMARY_CERTIFIER_EMAIL}</strong>).
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                <strong>Instradamento {azienda === 'PALMUCCI SRL' ? 'Palmucci S.r.l.' : 'Dott. M. Palmucci S.p.A.'}:</strong>{' '}
                doppia validazione standard Responsabile Nuovo + Responsabile Usato.
              </div>
            )}
          </div>

          {/* Section 1: Cliente & Formula VGF */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B1F42] border-b border-slate-200 pb-1.5">
              1. Dati Cliente &amp; Formula VGF
            </h3>
            <ClientTypeSelector
              value={tipoCliente}
              onChange={(next) => {
                setTipoCliente(next);
                if (next === 'AZIENDA') {
                  setClienteNomeProp('');
                }
              }}
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {tipoCliente === 'AZIENDA' ? (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ragione Sociale *
                  </label>
                  <input
                    type="text"
                    required
                    value={clienteCognome}
                    onChange={(e) => setClienteCognome(e.target.value)}
                    maxLength={120}
                    placeholder="Es. Rossi Impianti S.r.l."
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Nome Cliente *
                    </label>
                    <input
                      type="text"
                      required
                      value={clienteNomeProp}
                      onChange={(e) => setClienteNomeProp(e.target.value)}
                      maxLength={80}
                      placeholder="Es. Mario"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Cognome Cliente *
                    </label>
                    <input
                      type="text"
                      required
                      value={clienteCognome}
                      onChange={(e) => setClienteCognome(e.target.value)}
                      maxLength={80}
                      placeholder="Es. Rossi"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    />
                  </div>
                </>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Formula VGF *
                </label>
                <select
                  value={tipoVgf}
                  onChange={(e) => setTipoVgf(e.target.value as VgfType)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg font-semibold text-[#0B1F42]"
                >
                  {VGF_TYPE_ORDER.map((t) => (
                    <option key={t} value={t}>
                      {VGF_TYPE_META[t].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Dynamic Mandatory Formula Notice */}
            {formulaAlert && (
              <div
                className={`p-3.5 rounded-xl border flex items-center gap-2.5 text-xs font-bold tracking-wide ${
                  formulaAlert.severity === 'critical'
                    ? 'bg-red-50 border-[#B00014]/40 text-[#9B0012]'
                    : 'bg-amber-50 border-amber-300 text-amber-950'
                }`}
              >
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 ${
                    formulaAlert.severity === 'critical' ? 'text-[#B00014]' : 'text-amber-700'
                  }`}
                />
                <span>NOTA: {formulaAlert.text}</span>
              </div>
            )}
          </div>

          {/* Section 2: Dati Veicolo */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B1F42] border-b border-slate-200 pb-1.5">
              2. Scheda Veicolo
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tipologia Vendita *
                </label>
                <select
                  value={tipoVendita}
                  onChange={(e) => setTipoVendita(e.target.value as VgfSaleType)}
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
                <label className="block text-xs font-semibold text-slate-700 mb-1">Marca *</label>
                <input
                  type="text"
                  required
                  list="vgf-brand-options"
                  value={marca}
                  onChange={(e) => setMarca(e.target.value)}
                  maxLength={60}
                  placeholder="FIAT, FIAT PROFESSIONAL, PEUGEOT PROFESSIONAL..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg uppercase"
                />
                <datalist id="vgf-brand-options">
                  <option value="FIAT" />
                  <option value="FIAT PROFESSIONAL" />
                  <option value="PEUGEOT" />
                  <option value="PEUGEOT PROFESSIONAL" />
                  <option value="JEEP" />
                  <option value="ALFA ROMEO" />
                  <option value="LANCIA" />
                  <option value="ABARTH" />
                  <option value="OPEL" />
                  <option value="CITROEN" />
                  <option value="LEAPMOTOR" />
                  <option value="FAW" />
                  <option value="EVO" />
                  <option value="ICH-X" />
                  <option value="SPORT EQUIPE" />
                  <option value="TIGER" />
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Modello *
                </label>
                <input
                  type="text"
                  required
                  value={modello}
                  onChange={(e) => setModello(e.target.value)}
                  maxLength={80}
                  placeholder="Es. Grande Panda, Avenger..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Allestimento / Versione *
                </label>
                <input
                  type="text"
                  required
                  value={allestimento}
                  onChange={(e) => setAllestimento(e.target.value)}
                  maxLength={120}
                  placeholder="Es. La Prima 1.2 100cv"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Alimentazione *
                </label>
                <select
                  value={alimentazione}
                  onChange={(e) => setAlimentazione(e.target.value as VgfFuelType)}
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
                <label className="block text-xs font-semibold text-slate-700 mb-1">Cambio *</label>
                <select
                  value={cambio}
                  onChange={(e) => setCambio(e.target.value as VgfGearboxType)}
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
                  Targa o Telaio (VIN)
                </label>
                <input
                  type="text"
                  value={targaOTelaio}
                  onChange={(e) => setTargaOTelaio(e.target.value)}
                  maxLength={40}
                  placeholder="Es. GR123AB"
                  className="w-full px-3 py-2 text-sm font-mono uppercase bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Km Attuali
                </label>
                <input
                  type="number"
                  min={0}
                  max={500000}
                  value={kmAttuali}
                  onChange={(e) => setKmAttuali(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* Section 3: Parametri Economici e VGF */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B1F42] border-b border-slate-200 pb-1.5">
              3. Parametri Economici e VGF Proposto
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Prezzo Vendita (€) *
                </label>
                <CurrencyInput
                  required
                  value={prezzoVendita}
                  onChange={setPrezzoVendita}
                  placeholder="21.900,00"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Durata Piano (Mesi) *
                </label>
                <select
                  value={durataMesi}
                  onChange={(e) => handleDurataChange(Number(e.target.value) as VgfDurationMonths)}
                  className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-lg"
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
                  Km Annui Previsti *
                </label>
                <input
                  type="number"
                  required
                  min={5000}
                  max={100000}
                  step={1000}
                  value={kmAnnui}
                  onChange={(e) => handleKmAnnuiChange(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Kilometri Totali *
                </label>
                <input
                  type="number"
                  required
                  min={1000}
                  max={1000000}
                  step={1000}
                  value={kmTotali}
                  onChange={(e) => setKmTotali(e.target.value)}
                  placeholder="45000"
                  className="w-full px-3 py-2 text-sm font-mono font-bold tabular-nums bg-white border border-slate-300 rounded-lg text-[#0B1F42]"
                />
                <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                  {formatItalianNumber(Number(kmTotali) || 0, 0)} km nel piano
                </div>
              </div>
            </div>

            {/* Highly Visible VGF Proposto Hero Box */}
            <div className="p-5 rounded-xl bg-[#0B1F42] text-white border-l-4 border-[#B00014] shadow-md grid grid-cols-1 sm:grid-cols-12 gap-5 items-center">
              <div className="sm:col-span-6">
                <label className="block text-xs font-extrabold text-amber-300 uppercase tracking-wider mb-1.5">
                  Valore VGF Proposto da Certificare *
                </label>
                <CurrencyInput
                  required
                  variant="hero"
                  value={vgfProposto}
                  onChange={setVgfProposto}
                  placeholder="15.000,00"
                />
              </div>
              <div className="sm:col-span-6 sm:border-l sm:border-white/15 sm:pl-5 space-y-1.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                  Importo VGF in Certificazione
                </div>
                <div className="font-display text-2xl sm:text-3xl font-extrabold text-white tabular-nums tracking-tight">
                  {vgfProposto > 0 ? formatEuro(vgfProposto) : '€ 0,00'}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-200 pt-0.5 tabular-nums">
                  <span>
                    Incidenza vendita:{' '}
                    <strong className="text-amber-300 font-mono">
                      {vgfPctPreview !== null ? `${formatItalianNumber(vgfPctPreview, 1)}%` : '-'}
                    </strong>
                  </span>
                  <span>
                    Km totali:{' '}
                    <strong className="text-white font-mono">
                      {formatItalianNumber(Number(kmTotali) || 0, 0)} km
                    </strong>
                  </span>
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Note per i Responsabili (optional, permute, condizioni particolari)
              </label>
              <textarea
                rows={3}
                maxLength={1000}
                value={noteVenditore}
                onChange={(e) => setNoteVenditore(e.target.value)}
                placeholder="Inserisci eventuali dettagli utili per la valutazione del VGF..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>
          </div>

            </div>
          </div>

          <footer className="px-4 sm:px-8 py-3.5 bg-white border-t border-slate-200 shrink-0">
            <div className="max-w-7xl mx-auto w-full flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:border-[#0B1F42] hover:text-[#0B1F42] rounded-xl cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Torna indietro</span>
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 px-6 py-2.5 text-xs font-semibold text-white bg-[#B00014] hover:bg-[#930011] disabled:opacity-60 rounded-xl cursor-pointer whitespace-nowrap shrink-0"
              >
                <Save className="w-4 h-4" />
                {busy
                  ? 'Salvataggio in corso...'
                  : initialRequest
                    ? 'Aggiorna e Re-invia per Firme'
                    : 'Invia Richiesta VGF'}
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
};
