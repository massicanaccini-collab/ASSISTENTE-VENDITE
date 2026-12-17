import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, Car, Plus, Save, Trash2 } from 'lucide-react';
import {
  BO_CAMPAIGN_MANAGEMENT_LABELS,
  BO_CAMPAIGN_TYPE_LABELS,
  BO_SALE_COMPANY_META,
  MAX_CAMPAIGNS_PER_SALE,
  createEmptyCampaignItem,
  createManualAutoImmatricolazione,
  getAutoImmatricolazioneDefaultOwner,
  getAutoImmatricolazionePrefix,
  type BackOfficeAutoRegistrationKind,
} from '../../services/backOfficeSalesService';
import type {
  BackOfficeCampaignManagementMode,
  BackOfficeCampaignType,
  BackOfficeCatalogModelItem,
  BackOfficeSaleCampaignItem,
  BackOfficeSaleCompany,
  BackOfficeSalesCatalogDoc,
  UserProfileDoc,
} from '../../types';

interface BackOfficeManualAutoRegModalProps {
  open: boolean;
  company: BackOfficeSaleCompany;
  catalog: BackOfficeSalesCatalogDoc;
  userProfile: UserProfileDoc;
  onClose: () => void;
  onCreated: (result: { id: string; numeroContratto: string; kind: BackOfficeAutoRegistrationKind }) => void;
}

function formatEuro(value: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

export const BackOfficeManualAutoRegModal: React.FC<BackOfficeManualAutoRegModalProps> = ({
  open,
  company,
  catalog,
  userProfile,
  onClose,
  onCreated,
}) => {
  const companyMeta = BO_SALE_COMPANY_META[company];
  const today = new Date().toISOString().slice(0, 10);

  const [kind, setKind] = useState<BackOfficeAutoRegistrationKind>('KM0');
  const [intestatario, setIntestatario] = useState<string>(() =>
    getAutoImmatricolazioneDefaultOwner(company)
  );
  const [numeroContrattoManuale, setNumeroContrattoManuale] = useState('');
  const [marca, setMarca] = useState<string>(companyMeta.brands[0] || '');
  const [codiceMvs, setCodiceMvs] = useState('');
  const [modello, setModello] = useState('');
  const [codiceModello, setCodiceModello] = useState('');
  const [allestimento, setAllestimento] = useState('');
  const [codiceAllestimento, setCodiceAllestimento] = useState('');

  const [dataImmatricolazione, setDataImmatricolazione] = useState(today);
  const [targa, setTarga] = useState('');
  const [telaio, setTelaio] = useState('');
  const [numeroCcf, setNumeroCcf] = useState('');
  const [dataCcf, setDataCcf] = useState('');
  const [dataOcf, setDataOcf] = useState('');
  const [numeroOcf, setNumeroOcf] = useState('');

  const [campagne, setCampagne] = useState<BackOfficeSaleCampaignItem[]>(() => [
    createEmptyCampaignItem(),
  ]);
  const [noteBackOffice, setNoteBackOffice] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const nowStr = new Date().toISOString().slice(0, 10);
    setKind('KM0');
    setIntestatario(getAutoImmatricolazioneDefaultOwner(company));
    setNumeroContrattoManuale('');
    setMarca(BO_SALE_COMPANY_META[company].brands[0] || '');
    setCodiceMvs('');
    setModello('');
    setCodiceModello('');
    setAllestimento('');
    setCodiceAllestimento('');
    setDataImmatricolazione(nowStr);
    setTarga('');
    setTelaio('');
    setNumeroCcf('');
    setDataCcf('');
    setDataOcf('');
    setNumeroOcf('');
    setCampagne([createEmptyCampaignItem()]);
    setNoteBackOffice('');
    setErrorMsg(null);
  }, [open, company]);

  const matchingCatalogModels = useMemo(() => {
    if (!catalog.modelli || catalog.modelli.length === 0) return [];
    const upperBrand = marca.trim().toUpperCase();
    const byBrand = catalog.modelli.filter(
      (m) => !m.marca || m.marca.trim().toUpperCase() === upperBrand
    );
    return byBrand.length > 0 ? byBrand : catalog.modelli;
  }, [catalog.modelli, marca]);

  const autoPrefixPreview = useMemo(
    () => `${getAutoImmatricolazionePrefix(kind, marca || companyMeta.brands[0] || 'FIAT', dataImmatricolazione)}0001`,
    [kind, marca, companyMeta.brands, dataImmatricolazione]
  );

  const totaleCampagneAtteso = useMemo(
    () =>
      campagne.reduce((acc, c) => {
        const val = Number(c.importoAtteso);
        return acc + (Number.isFinite(val) && val > 0 ? val : 0);
      }, 0),
    [campagne]
  );

  if (!open) return null;

  const handleApplyCatalogModel = (item: BackOfficeCatalogModelItem) => {
    if (item.marca) setMarca(item.marca.toUpperCase());
    if (item.codiceMvs) setCodiceMvs(item.codiceMvs.toUpperCase());
    if (item.modello) setModello(item.modello);
    if (item.codiceModello) setCodiceModello(item.codiceModello.toUpperCase());
    if (item.allestimento) setAllestimento(item.allestimento);
    if (item.codiceAllestimento) setCodiceAllestimento(item.codiceAllestimento.toUpperCase());
  };

  const handleUpdateCampaign = (
    campaignId: string,
    patch: Partial<BackOfficeSaleCampaignItem>
  ) => {
    setCampagne((prev) => prev.map((c) => (c.id === campaignId ? { ...c, ...patch } : c)));
  };

  const handleAddCampaign = () => {
    if (campagne.length >= MAX_CAMPAIGNS_PER_SALE) return;
    setCampagne((prev) => [...prev, createEmptyCampaignItem()]);
  };

  const handleRemoveCampaign = (campaignId: string) => {
    setCampagne((prev) => prev.filter((c) => c.id !== campaignId));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!marca.trim() || !modello.trim()) {
      setErrorMsg('Inserisci Marca e Modello del veicolo.');
      return;
    }
    if (!dataImmatricolazione) {
      setErrorMsg('Inserisci la Data Immatricolazione.');
      return;
    }

    setSaving(true);
    try {
      const result = await createManualAutoImmatricolazione(
        {
          company,
          kind,
          numeroContrattoManuale: numeroContrattoManuale.trim(),
          intestatario: intestatario.trim() || getAutoImmatricolazioneDefaultOwner(company),
          marca: marca.trim(),
          codiceMvs: codiceMvs.trim(),
          modello: modello.trim(),
          codiceModello: codiceModello.trim(),
          allestimento: allestimento.trim(),
          codiceAllestimento: codiceAllestimento.trim(),
          dataImmatricolazione,
          targa: targa.trim(),
          telaio: telaio.trim(),
          numeroCcf: numeroCcf.trim(),
          dataCcf,
          dataOcf,
          numeroOcf: numeroOcf.trim().toUpperCase(),
          importoFatturaAcquisto: 0,
          campagne,
          noteBackOffice: noteBackOffice.trim(),
        },
        userProfile
      );
      onCreated({ ...result, kind });
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Errore durante il salvataggio dell’immatricolazione KM0 / Demo.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-50 flex flex-col overflow-hidden">
      <div className="w-full h-full flex flex-col overflow-hidden">
        {/* Full-Screen Header */}
        <header className="bg-[#0B1F42] text-white px-4 sm:px-8 py-3.5 border-b border-white/10 shrink-0">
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
              <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 hidden sm:flex items-center justify-center shrink-0">
                <Car className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-slate-300 uppercase tracking-wider truncate">
                  Immatricolazione Manuale Aziendale · {companyMeta.shortLabel}
                </div>
                <h2 className="font-display text-base sm:text-lg font-extrabold text-white truncate">
                  Inserisci Immatricolazione KM0 / Demo
                </h2>
              </div>
            </div>
          </div>
        </header>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto bg-slate-50 px-4 sm:px-8 py-6 sm:py-8">
            <div className="max-w-7xl mx-auto w-full bg-white border border-slate-200 rounded-xl p-5 sm:p-8 space-y-6">
            {errorMsg && (
              <div className="bg-red-50 border border-red-200 text-[#B00014] rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* 01. Tipologia & Intestatario */}
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                  01 · Tipologia &amp; Intestatario
                </h3>
                <span className="text-[11px] text-slate-500">
                  Non altera il registro Venduto clienti; entra in Immatricolato e Incasso Campagne
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">
                    Tipologia Auto-Immatricolazione *
                  </label>
                  <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-xl border border-slate-200 gap-1">
                    <button
                      type="button"
                      onClick={() => setKind('KM0')}
                      className={`py-2 px-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        kind === 'KM0'
                          ? 'bg-[#0B1F42] text-white shadow-sm'
                          : 'text-slate-600 hover:text-[#0B1F42]'
                      }`}
                    >
                      Km Zero (KM0)
                    </button>
                    <button
                      type="button"
                      onClick={() => setKind('DEMO')}
                      className={`py-2 px-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        kind === 'DEMO'
                          ? 'bg-[#B00014] text-white shadow-sm'
                          : 'text-slate-600 hover:text-[#0B1F42]'
                      }`}
                    >
                      Demo
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">
                    Intestatario Immatricolazione *
                  </label>
                  <input
                    type="text"
                    required
                    value={intestatario}
                    onChange={(e) => setIntestatario(e.target.value.toUpperCase())}
                    placeholder="DOTT.M.PALMUCCI SPA"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    N° Riferimento / Pratica (opzionale)
                  </label>
                  <input
                    type="text"
                    value={numeroContrattoManuale}
                    onChange={(e) => setNumeroContrattoManuale(e.target.value.toUpperCase())}
                    placeholder={`Auto: ${autoPrefixPreview}`}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs font-bold uppercase text-[#0B1F42] placeholder:font-normal focus:border-[#0B1F42] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* 02. Veicolo */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                  02 · Dati Veicolo
                </h3>
                {matchingCatalogModels.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      const picked = matchingCatalogModels.find((m) => m.id === e.target.value);
                      if (picked) handleApplyCatalogModel(picked);
                      e.target.value = '';
                    }}
                    className="px-2.5 py-1 rounded-lg border border-slate-300 bg-slate-50 text-[11px] font-semibold text-[#0B1F42] max-w-xs"
                  >
                    <option value="">Seleziona da catalogo codici MVS / Modello...</option>
                    {matchingCatalogModels.slice(0, 120).map((m) => (
                      <option key={m.id} value={m.id}>
                        {[m.marca, m.codiceMvs, m.modello, m.allestimento]
                          .filter(Boolean)
                          .join(' · ')}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">Brand *</label>
                  <select
                    value={marca}
                    onChange={(e) => setMarca(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  >
                    {companyMeta.brands.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Codice MVS
                  </label>
                  <input
                    type="text"
                    value={codiceMvs}
                    onChange={(e) => setCodiceMvs(e.target.value.toUpperCase())}
                    placeholder="es. 3191A23"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">
                    Modello *
                  </label>
                  <input
                    type="text"
                    required
                    value={modello}
                    onChange={(e) => setModello(e.target.value)}
                    placeholder="es. Panda / Avenger / 208"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  />
                </div>

                {company !== 'NUOVA 4M SRL' && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Codice Modello
                    </label>
                    <input
                      type="text"
                      value={codiceModello}
                      onChange={(e) => setCodiceModello(e.target.value.toUpperCase())}
                      placeholder="es. 319"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Allestimento
                  </label>
                  <input
                    type="text"
                    value={allestimento}
                    onChange={(e) => setAllestimento(e.target.value)}
                    placeholder="es. Pandina 1.0 Hybrid"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  />
                </div>

                {company !== 'NUOVA 4M SRL' && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Codice Allestimento
                    </label>
                    <input
                      type="text"
                      value={codiceAllestimento}
                      onChange={(e) => setCodiceAllestimento(e.target.value.toUpperCase())}
                      placeholder="es. 1A2"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* 03. Dati Immatricolazione, CCF & OCF */}
            <div className="space-y-3">
              <div className="border-b border-slate-200 pb-2">
                <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                  03 · Dati Immatricolazione, CCF, Targa, Telaio &amp; OCF
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">
                    Data Immatricolazione *
                  </label>
                  <input
                    type="date"
                    required
                    value={dataImmatricolazione}
                    onChange={(e) => setDataImmatricolazione(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">TARGA</label>
                  <input
                    type="text"
                    value={targa}
                    onChange={(e) => setTarga(e.target.value.toUpperCase())}
                    placeholder="es. GX123AB"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs font-bold uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">TELAIO</label>
                  <input
                    type="text"
                    value={telaio}
                    onChange={(e) => setTelaio(e.target.value.toUpperCase())}
                    placeholder="es. ZFA3120000J123456"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#B00014] mb-1">CCF</label>
                  <input
                    type="text"
                    value={numeroCcf}
                    onChange={(e) => setNumeroCcf(e.target.value.toUpperCase())}
                    placeholder="es. CCF-2026/0145"
                    className="w-full px-3 py-2 rounded-xl border border-[#B00014]/45 bg-white font-mono text-xs font-bold uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#B00014] mb-1">
                    DATA CCF
                  </label>
                  <input
                    type="date"
                    value={dataCcf}
                    onChange={(e) => setDataCcf(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#B00014]/45 bg-white text-xs font-semibold text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Data OCF (opz.)
                  </label>
                  <input
                    type="date"
                    value={dataOcf}
                    onChange={(e) => setDataOcf(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Numero OCF (opz.)
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={numeroOcf}
                    onChange={(e) => setNumeroOcf(e.target.value.toUpperCase())}
                    placeholder="es. OCF-2026/00145"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs font-bold uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* 04. Campagne & Premi da Incassare */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2">
                <div>
                  <h3 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                    04 · Campagne &amp; Premi da Incassare ({campagne.length})
                  </h3>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Le campagne inserite qui saranno subito pronte in{' '}
                    <strong>c) Incasso Campagne e Premi</strong> per caricare gli incassi.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                    <span className="text-slate-500">Totale previsto: </span>
                    <strong className="font-mono tabular-nums text-[#0B1F42]">
                      {formatEuro(totaleCampagneAtteso)}
                    </strong>
                  </div>

                  {campagne.length < MAX_CAMPAIGNS_PER_SALE && (
                    <button
                      type="button"
                      onClick={handleAddCampaign}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#0B1F42] text-[#0B1F42] hover:bg-[#0B1F42] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Aggiungi Campagna</span>
                    </button>
                  )}
                </div>
              </div>

              {campagne.length === 0 ? (
                <div className="border border-dashed border-slate-200 rounded-xl px-4 py-5 text-center text-xs text-slate-500">
                  Nessuna campagna inserita. Clicca <strong>Aggiungi Campagna</strong> se ci sono
                  campagne Casa Madre o premi da incassare su questa {kind === 'DEMO' ? 'Demo' : 'KM0'}.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {campagne.map((c, idx) => (
                    <div
                      key={c.id}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] font-extrabold text-[#0B1F42]">
                            Campagna #{idx + 1}
                          </span>
                          <div
                            className="inline-flex items-center p-0.5 bg-white rounded-lg border border-slate-300"
                            role="group"
                            aria-label="Modalità gestione campagna"
                          >
                            {(
                              ['AUTOMATICA', 'A_RICHIESTA'] as BackOfficeCampaignManagementMode[]
                            ).map((mode) => {
                              const currentMode: BackOfficeCampaignManagementMode =
                                c.modalitaGestione === 'AUTOMATICA' ? 'AUTOMATICA' : 'A_RICHIESTA';
                              const active = currentMode === mode;
                              return (
                                <button
                                  key={mode}
                                  type="button"
                                  onClick={() =>
                                    handleUpdateCampaign(c.id, { modalitaGestione: mode })
                                  }
                                  className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer ${
                                    active
                                      ? mode === 'AUTOMATICA'
                                        ? 'bg-emerald-700 text-white'
                                        : 'bg-[#0B1F42] text-white'
                                      : 'text-slate-600 hover:text-[#0B1F42]'
                                  }`}
                                >
                                  {BO_CAMPAIGN_MANAGEMENT_LABELS[mode]}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveCampaign(c.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#B00014] hover:underline cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Rimuovi</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                            Tipologia
                          </label>
                          <select
                            value={c.tipologia}
                            onChange={(e) =>
                              handleUpdateCampaign(c.id, {
                                tipologia: e.target.value as BackOfficeCampaignType,
                              })
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#0B1F42]"
                          >
                            {(Object.keys(BO_CAMPAIGN_TYPE_LABELS) as BackOfficeCampaignType[]).map(
                              (tp) => (
                                <option key={tp} value={tp}>
                                  {BO_CAMPAIGN_TYPE_LABELS[tp]}
                                </option>
                              )
                            )}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                            Codice Campagna
                          </label>
                          <input
                            type="text"
                            value={c.codiceCampagna}
                            onChange={(e) =>
                              handleUpdateCampaign(c.id, {
                                codiceCampagna: e.target.value.toUpperCase(),
                              })
                            }
                            placeholder={kind === 'DEMO' ? 'es. DEMO-2026-12' : 'es. KM0-2026-12'}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs uppercase text-[#0B1F42]"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                            Descrizione
                          </label>
                          <input
                            type="text"
                            value={c.descrizione}
                            onChange={(e) =>
                              handleUpdateCampaign(c.id, { descrizione: e.target.value })
                            }
                            placeholder="es. Contributo Auto-Immatricolazione"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-[#0B1F42]"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                            Importo Previsto (€)
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            value={c.importoAtteso || ''}
                            onChange={(e) =>
                              handleUpdateCampaign(c.id, {
                                importoAtteso: parseFloat(e.target.value) || 0,
                              })
                            }
                            placeholder="0.00"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs text-right font-bold text-[#0B1F42]"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 05. Note */}
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                Note Back Office (opzionale)
              </label>
              <textarea
                rows={2}
                value={noteBackOffice}
                onChange={(e) => setNoteBackOffice(e.target.value)}
                placeholder="Note interne su targatura KM0 / Demo, vincoli di tenuta o scadenze campagne..."
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
              />
            </div>
            </div>
          </div>

          {/* Sticky Full-Screen Footer */}
          <footer className="px-4 sm:px-8 py-3.5 bg-white border-t border-slate-200 shrink-0">
            <div className="max-w-7xl mx-auto w-full flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 flex-wrap">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Torna indietro</span>
                </button>
                <div className="text-xs text-slate-500">
                  Intestatario: <strong className="text-[#0B1F42]">{intestatario || '—'}</strong>
                  <span aria-hidden="true"> · </span>
                  Campagne previste:{' '}
                  <strong className="font-mono tabular-nums text-[#0B1F42]">
                    {formatEuro(totaleCampagneAtteso)}
                  </strong>
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#B00014] hover:bg-[#8E0010] text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer shadow-sm whitespace-nowrap shrink-0"
              >
                <Save className="w-4 h-4" />
                <span>
                  {saving
                    ? 'Salvataggio...'
                    : `Salva Immatricolazione ${kind === 'DEMO' ? 'Demo' : 'KM0'}`}
                </span>
              </button>
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
};
