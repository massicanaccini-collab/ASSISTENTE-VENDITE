import React, { useMemo, useState } from 'react';
import { AlertCircle, Save, X } from 'lucide-react';
import {
  VGF_DURATION_OPTIONS,
  VGF_FUEL_OPTIONS,
  VGF_GEARBOX_OPTIONS,
  VGF_SALE_TYPES,
  VGF_TYPE_META,
  VGF_TYPE_ORDER,
} from '../../constants/packages';
import type { VgfRequestFormInput } from '../../services/vgfService';
import type {
  UserProfileDoc,
  VgfDurationMonths,
  VgfFuelType,
  VgfGearboxType,
  VgfRequestDoc,
  VgfSaleType,
  VgfType,
} from '../../types';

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

  const [clienteNomeProp, setClienteNomeProp] = useState(splitName.nome);
  const [clienteCognome, setClienteCognome] = useState(splitName.cognome);
  const [tipoVgf, setTipoVgf] = useState<VgfType>(initialRequest?.tipoVgf || 'FREE_VALUE');
  const [riferimentoPratica, setRiferimentoPratica] = useState(
    initialRequest?.riferimentoPratica || ''
  );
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
  const [prezzoListino, setPrezzoListino] = useState<string>(
    initialRequest?.prezzoListino ? String(initialRequest.prezzoListino) : ''
  );
  const [prezzoVendita, setPrezzoVendita] = useState<string>(
    initialRequest?.prezzoVendita ? String(initialRequest.prezzoVendita) : ''
  );
  const [durataMesi, setDurataMesi] = useState<VgfDurationMonths>(
    initialRequest?.durataMesi || 36
  );
  const [kmAnnui, setKmAnnui] = useState<string>(String(initialRequest?.kmAnnui ?? 15000));
  const [anticipo, setAnticipo] = useState<string>(
    initialRequest?.anticipo ? String(initialRequest.anticipo) : ''
  );
  const [rataMensile, setRataMensile] = useState<string>(
    initialRequest?.rataMensile ? String(initialRequest.rataMensile) : ''
  );
  const [codiceCampagna, setCodiceCampagna] = useState(initialRequest?.codiceCampagna || '');
  const [vgfProposto, setVgfProposto] = useState<string>(
    initialRequest?.vgfProposto ? String(initialRequest.vgfProposto) : ''
  );
  const [valoreRiferimentoEurotax, setValoreRiferimentoEurotax] = useState<string>(
    initialRequest?.valoreRiferimentoEurotax ? String(initialRequest.valoreRiferimentoEurotax) : ''
  );
  const [noteVenditore, setNoteVenditore] = useState(initialRequest?.noteVenditore || '');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const vgfPctPreview = useMemo(() => {
    const base = Number(prezzoListino) || Number(prezzoVendita) || 0;
    const vgf = Number(vgfProposto) || 0;
    if (base <= 0 || vgf <= 0) return null;
    return Math.round((vgf / base) * 1000) / 10;
  }, [prezzoListino, prezzoVendita, vgfProposto]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!clienteNomeProp.trim() && !clienteCognome.trim()) {
      setErrorMsg('Inserisci almeno nome o cognome del cliente.');
      return;
    }
    if (Number(prezzoVendita) <= 0) {
      setErrorMsg('Inserisci un prezzo di vendita valido maggiore di zero.');
      return;
    }
    if (Number(vgfProposto) <= 0) {
      setErrorMsg('Inserisci un valore VGF proposto maggiore di zero.');
      return;
    }

    setBusy(true);
    try {
      await onSubmit({
        clienteNomeProp,
        clienteCognome,
        tipoVgf,
        riferimentoPratica,
        tipoVendita,
        marca,
        modello,
        allestimento,
        alimentazione,
        cambio,
        targaOTelaio,
        kmAttuali: Number(kmAttuali) || 0,
        prezzoListino: Number(prezzoListino) || 0,
        prezzoVendita: Number(prezzoVendita) || 0,
        durataMesi,
        kmAnnui: Number(kmAnnui) || 15000,
        anticipo: Number(anticipo) || 0,
        rataMensile: Number(rataMensile) || 0,
        codiceCampagna,
        vgfProposto: Number(vgfProposto) || 0,
        valoreRiferimentoEurotax: Number(valoreRiferimentoEurotax) || 0,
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
    <div className="fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden my-auto">
        <div className="bg-[#0B1F42] px-6 py-4 flex items-center justify-between text-white shrink-0">
          <div>
            <h2 className="font-display font-bold text-lg">
              {initialRequest
                ? `Modifica Pratica ${initialRequest.protocollo}`
                : 'Nuova Richiesta di Certificazione VGF'}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Operatore: <strong>{userProfile.displayName}</strong> · Sede: {userProfile.sede}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-300 hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-6">
          {errorMsg && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-900 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
              <span className="font-medium">{errorMsg}</span>
            </div>
          )}

          {/* Section 1: Cliente & Formula VGF */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B1F42] border-b border-slate-200 pb-1.5">
              1. Dati Cliente &amp; Formula VGF
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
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
                  Cognome / Ragione Sociale *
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
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Formula VGF *
                </label>
                <select
                  value={tipoVgf}
                  onChange={(e) => setTipoVgf(e.target.value as VgfType)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                >
                  {VGF_TYPE_ORDER.map((t) => (
                    <option key={t} value={t}>
                      {VGF_TYPE_META[t].label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Rif. Pratica / Contratto
                </label>
                <input
                  type="text"
                  value={riferimentoPratica}
                  onChange={(e) => setRiferimentoPratica(e.target.value)}
                  maxLength={60}
                  placeholder="Es. PR-2026-0142"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <p className="text-[11px] text-slate-500">{VGF_TYPE_META[tipoVgf].note}</p>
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
                  value={marca}
                  onChange={(e) => setMarca(e.target.value)}
                  maxLength={60}
                  placeholder="FIAT, JEEP, ALFA ROMEO..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg uppercase"
                />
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

          {/* Section 3: Piano Finanziario e VGF */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#0B1F42] border-b border-slate-200 pb-1.5">
              3. Parametri Economici e VGF Proposto
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Prezzo Listino (€)
                </label>
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  step="1"
                  value={prezzoListino}
                  onChange={(e) => setPrezzoListino(e.target.value)}
                  placeholder="24500"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Prezzo Vendita (€) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={1000000}
                  step="1"
                  value={prezzoVendita}
                  onChange={(e) => setPrezzoVendita(e.target.value)}
                  placeholder="21900"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Durata Piano (Mesi) *
                </label>
                <select
                  value={durataMesi}
                  onChange={(e) => setDurataMesi(Number(e.target.value) as VgfDurationMonths)}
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
                  onChange={(e) => setKmAnnui(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Anticipo (€)
                </label>
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  step="1"
                  value={anticipo}
                  onChange={(e) => setAnticipo(e.target.value)}
                  placeholder="3000"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Rata Mensile (€)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50000}
                  step="0.01"
                  value={rataMensile}
                  onChange={(e) => setRataMensile(e.target.value)}
                  placeholder="249"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Valore Rif. Eurotax (€)
                </label>
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  step="1"
                  value={valoreRiferimentoEurotax}
                  onChange={(e) => setValoreRiferimentoEurotax(e.target.value)}
                  placeholder="Opzionale"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Codice Campagna
                </label>
                <input
                  type="text"
                  value={codiceCampagna}
                  onChange={(e) => setCodiceCampagna(e.target.value)}
                  maxLength={60}
                  placeholder="Opzionale"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            {/* Highlighted VGF Proposto Box */}
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-5">
                <label className="block text-xs font-bold text-[#B00014] uppercase tracking-wider mb-1">
                  VGF Proposto da Certificare (€) *
                </label>
                <input
                  type="number"
                  required
                  min={1}
                  max={1000000}
                  step="1"
                  value={vgfProposto}
                  onChange={(e) => setVgfProposto(e.target.value)}
                  placeholder="Es. 12500"
                  className="w-full px-3.5 py-2.5 text-base font-mono font-bold tabular-nums bg-white border-2 border-[#0B1F42] rounded-lg text-[#0B1F42]"
                />
              </div>
              <div className="sm:col-span-7 text-xs text-slate-600 space-y-1">
                <div className="font-semibold text-[#0B1F42]">
                  Incidenza su Listino / Vendita:{' '}
                  <span className="font-mono font-bold text-[#B00014] tabular-nums">
                    {vgfPctPreview !== null ? `${vgfPctPreview}%` : '-'}
                  </span>
                </div>
                <p>
                  Una volta salvata, la richiesta sarà visibile al Responsabile Nuovo e al
                  Responsabile Usato per la doppia validazione ufficiale.
                </p>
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

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer"
            >
              Annulla
            </button>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#B00014] hover:bg-[#930011] disabled:opacity-60 rounded-lg cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {busy
                ? 'Salvataggio in corso...'
                : initialRequest
                  ? 'Aggiorna e Re-invia per Firme'
                  : 'Invia Richiesta VGF'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
