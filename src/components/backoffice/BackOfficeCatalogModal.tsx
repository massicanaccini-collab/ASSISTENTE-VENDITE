import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowLeft, CheckCircle2, Download, Plus, Sparkles, Trash2, Upload } from 'lucide-react';
import {
  BO_DEFAULT_ACCESSORY_SERVICES,
  BO_SALE_COMPANY_META,
  downloadModelsImportTemplateExcel,
  parseModelsFromExcel,
  parseSimpleNamesFromExcel,
  saveBackOfficeSalesCatalog,
} from '../../services/backOfficeSalesService';
import type {
  BackOfficeAccessoryServiceMode,
  BackOfficeCatalogAccessoryServiceItem,
  BackOfficeCatalogModelItem,
  BackOfficeSaleCompany,
  BackOfficeSalesCatalogDoc,
  UserProfileDoc,
} from '../../types';

export type BackOfficeCatalogTab = 'venditori' | 'salonisti' | 'modelli' | 'servizi';

interface BackOfficeCatalogModalProps {
  open: boolean;
  company: BackOfficeSaleCompany;
  catalog: BackOfficeSalesCatalogDoc;
  userProfile: UserProfileDoc;
  initialTab?: BackOfficeCatalogTab;
  onClose: () => void;
  onSaved: (message: string) => void;
}

export const BackOfficeCatalogModal: React.FC<BackOfficeCatalogModalProps> = ({
  open,
  company,
  catalog,
  userProfile,
  initialTab = 'venditori',
  onClose,
  onSaved,
}) => {
  const [tab, setTab] = useState<BackOfficeCatalogTab>(initialTab);
  const [venditori, setVenditori] = useState<string[]>([]);
  const [salonisti, setSalonisti] = useState<string[]>([]);
  const [modelli, setModelli] = useState<BackOfficeCatalogModelItem[]>([]);
  const [serviziCatalog, setServiziCatalog] = useState<BackOfficeCatalogAccessoryServiceItem[]>([]);

  const [newVenditore, setNewVenditore] = useState('');
  const [newSalonista, setNewSalonista] = useState('');
  const [newModello, setNewModello] = useState({
    marca: BO_SALE_COMPANY_META[company].brands[0] || '',
    codiceMvs: '',
    modello: '',
    codiceModello: '',
    allestimento: '',
    codiceAllestimento: '',
  });
  const [newServizio, setNewServizio] = useState({
    nome: '',
    descrizioneDefault: '',
    modalitaDefault: 'VENDITA' as BackOfficeAccessoryServiceMode,
    marginePercentualeDefault: 0,
  });

  const [saving, setSaving] = useState(false);
  const [importNote, setImportNote] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(initialTab);
    setVenditori([...catalog.venditori]);
    setSalonisti([...catalog.salonisti]);
    setModelli(catalog.modelli.map((m) => ({ ...m })));
    setServiziCatalog((catalog.serviziAccessoriCatalog || []).map((s) => ({ ...s })));
    setNewModello({
      marca: BO_SALE_COMPANY_META[company].brands[0] || '',
      codiceMvs: '',
      modello: '',
      codiceModello: '',
      allestimento: '',
      codiceAllestimento: '',
    });
    setNewServizio({
      nome: '',
      descrizioneDefault: '',
      modalitaDefault: 'VENDITA',
      marginePercentualeDefault: 0,
    });
    setImportNote(null);
    setErrorMsg(null);
  }, [open, catalog, company, initialTab]);

  if (!open) return null;

  const companyMeta = BO_SALE_COMPANY_META[company];

  const mergeUniqueNames = (current: string[], incoming: string[]) => {
    const seen = new Set(current.map((s) => s.toLowerCase()));
    const next = [...current];
    let added = 0;
    for (const raw of incoming) {
      const cleaned = raw.trim();
      if (!cleaned) continue;
      if (seen.has(cleaned.toLowerCase())) continue;
      seen.add(cleaned.toLowerCase());
      next.push(cleaned);
      added += 1;
    }
    return { next: next.sort((a, b) => a.localeCompare(b, 'it')), added };
  };

  const handleImportVenditoriFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setImportNote(null);
    try {
      const parsed = await parseSimpleNamesFromExcel(file);
      const { next, added } = mergeUniqueNames(venditori, parsed);
      setVenditori(next);
      setImportNote(
        `Letti ${parsed.length} nominativi dal file (${added} nuovi aggiunti). Premi Salva Elenchi per confermare.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Errore nella lettura del file.');
    }
  };

  const handleImportSalonistiFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setImportNote(null);
    try {
      const parsed = await parseSimpleNamesFromExcel(file);
      const { next, added } = mergeUniqueNames(salonisti, parsed);
      setSalonisti(next);
      setImportNote(
        `Letti ${parsed.length} salonisti dal file (${added} nuovi aggiunti). Premi Salva Elenchi per confermare.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Errore nella lettura del file.');
    }
  };

  const handleImportModelliFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setImportNote(null);
    try {
      const parsed = await parseModelsFromExcel(file);
      const existingKeys = new Set(
        modelli.map(
          (m) =>
            `${m.marca}|${m.codiceMvs || ''}|${m.modello.toLowerCase()}|${m.codiceModello}|${m.allestimento.toLowerCase()}|${m.codiceAllestimento}`
        )
      );
      const next = [...modelli];
      let added = 0;
      for (const item of parsed) {
        const key = `${item.marca}|${item.codiceMvs || ''}|${item.modello.toLowerCase()}|${item.codiceModello}|${item.allestimento.toLowerCase()}|${item.codiceAllestimento}`;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);
        next.push(item);
        added += 1;
      }
      setModelli(next);
      setImportNote(
        `Lette ${parsed.length} righe dal file (${added} nuove aggiunte). Premi Salva Elenchi per confermare.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Errore nella lettura del file modelli.');
    }
  };

  const handleAddVenditoreManual = () => {
    const cleaned = newVenditore.trim();
    if (!cleaned) return;
    const { next } = mergeUniqueNames(venditori, [cleaned]);
    setVenditori(next);
    setNewVenditore('');
  };

  const handleAddSalonistaManual = () => {
    const cleaned = newSalonista.trim();
    if (!cleaned) return;
    const { next } = mergeUniqueNames(salonisti, [cleaned]);
    setSalonisti(next);
    setNewSalonista('');
  };

  const handleAddModelloManual = () => {
    if (
      !newModello.codiceMvs.trim() &&
      !newModello.modello.trim() &&
      !newModello.codiceModello.trim() &&
      !newModello.allestimento.trim() &&
      !newModello.codiceAllestimento.trim()
    ) {
      return;
    }
    setModelli((prev) => [
      ...prev,
      {
        id: `man_${Date.now().toString(36)}`,
        marca: newModello.marca.trim().toUpperCase(),
        codiceMvs: newModello.codiceMvs.trim().toUpperCase(),
        modello: newModello.modello.trim(),
        codiceModello: newModello.codiceModello.trim().toUpperCase(),
        allestimento: newModello.allestimento.trim(),
        codiceAllestimento: newModello.codiceAllestimento.trim().toUpperCase(),
      },
    ]);
    setNewModello((prev) => ({
      ...prev,
      codiceMvs: '',
      modello: '',
      codiceModello: '',
      allestimento: '',
      codiceAllestimento: '',
    }));
  };

  const handleAddServizioManual = () => {
    const nome = newServizio.nome.trim();
    if (!nome) return;
    if (serviziCatalog.some((s) => s.nome.trim().toLowerCase() === nome.toLowerCase())) {
      setErrorMsg(`Il servizio "${nome}" è già presente nell'elenco.`);
      return;
    }
    setErrorMsg(null);
    setServiziCatalog((prev) => [
      ...prev,
      {
        id: `catsrv_${Date.now().toString(36)}`,
        nome,
        descrizioneDefault: newServizio.descrizioneDefault.trim(),
        modalitaDefault: newServizio.modalitaDefault,
        consentiOmaggio: true,
        marginePercentualeDefault: Math.max(
          0,
          Math.min(100, Number(newServizio.marginePercentualeDefault) || 0)
        ),
      },
    ]);
    setNewServizio({
      nome: '',
      descrizioneDefault: '',
      modalitaDefault: 'VENDITA',
      marginePercentualeDefault: 0,
    });
  };

  const handleSave = async () => {
    setSaving(true);
    setErrorMsg(null);
    try {
      await saveBackOfficeSalesCatalog(
        company,
        {
          venditori,
          salonisti,
          modelli,
          serviziAccessoriCatalog: serviziCatalog,
        },
        userProfile
      );
      onSaved(`Elenchi e cataloghi aggiornati per ${companyMeta.societa}.`);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Errore nel salvataggio degli elenchi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-50 flex flex-col overflow-hidden">
      <div className="w-full h-full flex flex-col overflow-hidden">
        {/* Full-Screen Header */}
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
                <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-300 truncate">
                  {companyMeta.societa} · Anagrafiche &amp; Cataloghi Importabili
                </div>
                <h2 className="font-display text-lg font-extrabold text-white truncate">
                  Importa Venditori, Salonisti, Codici Modello/Allestimento &amp; Servizi Accessori
                </h2>
              </div>
            </div>
          </div>
        </header>

        {/* Tab Bar */}
        <div className="px-4 sm:px-8 pt-3 bg-white border-b border-slate-200 shrink-0">
          <div className="max-w-7xl mx-auto w-full flex flex-wrap gap-2">
          {(
            [
              ['venditori', `Venditori (${venditori.length})`],
              ['salonisti', `Salonisti / Mediatori (${salonisti.length})`],
              ['modelli', `Codici Modello & Allestimento (${modelli.length})`],
              ['servizi', `Servizi Accessori (${4 + serviziCatalog.length})`],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setTab(key);
                setImportNote(null);
              }}
              className={`px-3.5 py-2.5 text-xs font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                tab === key
                  ? 'border-[#0B1F42] text-[#0B1F42]'
                  : 'border-transparent text-slate-500 hover:text-[#0B1F42]'
              }`}
            >
              {label}
            </button>
          ))}
          </div>
        </div>

        {/* Full-Screen Scrollable Body */}
        <div className="flex-1 overflow-y-auto bg-slate-50 px-4 sm:px-8 py-6">
          <div className="max-w-7xl mx-auto w-full bg-white border border-slate-200 rounded-xl p-5 sm:p-8 space-y-5">
          {importNote && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-xs text-emerald-900 flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{importNote}</span>
            </div>
          )}

          {errorMsg && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs text-red-900 flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-[#B00014] shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {tab === 'venditori' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-600">
                  Importa un file <strong>Excel (.xlsx / .xls)</strong> o <strong>CSV</strong> con i
                  nominativi nella prima colonna, oppure aggiungi singolarmente. I venditori attivi
                  della Suite sono già inclusi automaticamente.
                </div>
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#B00014] text-white text-xs font-bold cursor-pointer shrink-0 transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Importa Excel / CSV</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleImportVenditoriFile}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newVenditore}
                  onChange={(e) => setNewVenditore(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddVenditoreManual();
                    }
                  }}
                  placeholder="Aggiungi venditore manualmente (es. Luca Rossi)"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddVenditoreManual}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-[#0B1F42] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Aggiungi</span>
                </button>
              </div>

              {venditori.length === 0 ? (
                <div className="text-xs text-slate-500 text-center py-6 border border-dashed border-slate-200 rounded-xl">
                  Nessun venditore importato. Carica un file Excel o aggiungine uno manualmente.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {venditori.map((name) => (
                    <div
                      key={name}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      <span className="font-semibold text-[#0B1F42] truncate">{name}</span>
                      <button
                        type="button"
                        onClick={() => setVenditori((prev) => prev.filter((v) => v !== name))}
                        className="text-slate-400 hover:text-[#B00014] cursor-pointer shrink-0"
                        aria-label={`Rimuovi ${name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'salonisti' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-600">
                  Importa l’elenco dei <strong>Salonisti / Mediatori</strong> (Excel o CSV, prima
                  colonna). Saranno selezionabili automaticamente quando <em>Mediazione = SÌ</em>.
                </div>
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#B00014] text-white text-xs font-bold cursor-pointer shrink-0 transition-colors">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Importa Excel / CSV</span>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    onChange={handleImportSalonistiFile}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newSalonista}
                  onChange={(e) => setNewSalonista(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddSalonistaManual();
                    }
                  }}
                  placeholder="Aggiungi salonista / autosalone (es. Autosalone Bianchi S.r.l.)"
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddSalonistaManual}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-[#0B1F42] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Aggiungi</span>
                </button>
              </div>

              {salonisti.length === 0 ? (
                <div className="text-xs text-slate-500 text-center py-6 border border-dashed border-slate-200 rounded-xl">
                  Nessun salonista importato. Carica un file Excel o aggiungine uno manualmente.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                  {salonisti.map((name) => (
                    <div
                      key={name}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs"
                    >
                      <span className="font-semibold text-[#0B1F42] truncate">{name}</span>
                      <button
                        type="button"
                        onClick={() => setSalonisti((prev) => prev.filter((v) => v !== name))}
                        className="text-slate-400 hover:text-[#B00014] cursor-pointer shrink-0"
                        aria-label={`Rimuovi ${name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'modelli' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div className="text-xs text-slate-600">
                  Importa file <strong>Excel / CSV</strong> con colonne intestate:{' '}
                  <span className="font-mono font-semibold">
                    Brand, Codice MVS, Modello, Codice Modello, Allestimento, Codice Allestimento
                  </span>
                  . Anche file con soli codici modello o codici allestimento sono accettati.
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => downloadModelsImportTemplateExcel(company)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-[#0B1F42] text-xs font-bold cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Modello Excel</span>
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#B00014] text-white text-xs font-bold cursor-pointer transition-colors">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Importa Excel / CSV</span>
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleImportModelliFile}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-7 gap-2 items-end bg-white border border-slate-200 rounded-xl p-3">
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Brand
                  </label>
                  <select
                    value={newModello.marca}
                    onChange={(e) => setNewModello((p) => ({ ...p, marca: e.target.value }))}
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs text-[#0B1F42]"
                  >
                    {companyMeta.brands.map((b) => (
                      <option key={b} value={b}>
                        {b}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-[#0B1F42] mb-1">
                    Cod. MVS
                  </label>
                  <input
                    type="text"
                    value={newModello.codiceMvs}
                    onChange={(e) =>
                      setNewModello((p) => ({ ...p, codiceMvs: e.target.value.toUpperCase() }))
                    }
                    placeholder="es. 3191A23"
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-mono text-xs text-[#0B1F42]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Modello
                  </label>
                  <input
                    type="text"
                    value={newModello.modello}
                    onChange={(e) => setNewModello((p) => ({ ...p, modello: e.target.value }))}
                    placeholder="es. Panda"
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs text-[#0B1F42]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Cod. Modello
                  </label>
                  <input
                    type="text"
                    value={newModello.codiceModello}
                    onChange={(e) =>
                      setNewModello((p) => ({ ...p, codiceModello: e.target.value.toUpperCase() }))
                    }
                    placeholder="es. 319"
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-mono text-xs text-[#0B1F42]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Allestimento
                  </label>
                  <input
                    type="text"
                    value={newModello.allestimento}
                    onChange={(e) => setNewModello((p) => ({ ...p, allestimento: e.target.value }))}
                    placeholder="es. Pandina"
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 text-xs text-[#0B1F42]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Cod. Allest.
                  </label>
                  <input
                    type="text"
                    value={newModello.codiceAllestimento}
                    onChange={(e) =>
                      setNewModello((p) => ({
                        ...p,
                        codiceAllestimento: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder="es. 1.0H-PND"
                    className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-mono text-xs text-[#0B1F42]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddModelloManual}
                  className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B1F42] hover:bg-[#B00014] text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Aggiungi</span>
                </button>
              </div>

              {modelli.length === 0 ? (
                <div className="text-xs text-slate-500 text-center py-6 border border-dashed border-slate-200 rounded-xl">
                  Nessun codice modello/allestimento in catalogo. Importa un file Excel/CSV o aggiungi voci sopra.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase font-bold text-slate-500">
                        <th className="py-2 px-3">Brand</th>
                        <th className="py-2 px-3">Cod. MVS</th>
                        <th className="py-2 px-3">Modello</th>
                        <th className="py-2 px-3">Cod. Modello</th>
                        <th className="py-2 px-3">Allestimento</th>
                        <th className="py-2 px-3">Cod. Allest.</th>
                        <th className="py-2 px-3 text-right">Rimuovi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {modelli.map((m) => (
                        <tr key={m.id}>
                          <td className="py-2 px-3 font-bold text-[#0B1F42]">{m.marca || '—'}</td>
                          <td className="py-2 px-3 font-mono font-bold text-[#0B1F42]">
                            {m.codiceMvs || '—'}
                          </td>
                          <td className="py-2 px-3 text-[#0B1F42]">{m.modello || '—'}</td>
                          <td className="py-2 px-3 font-mono text-slate-600">
                            {m.codiceModello || '—'}
                          </td>
                          <td className="py-2 px-3 text-slate-700">{m.allestimento || '—'}</td>
                          <td className="py-2 px-3 font-mono text-slate-600">
                            {m.codiceAllestimento || '—'}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setModelli((prev) => prev.filter((item) => item.id !== m.id))
                              }
                              className="text-slate-400 hover:text-[#B00014] cursor-pointer"
                              aria-label="Rimuovi modello"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'servizi' && (
            <div className="space-y-4">
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-extrabold text-[#0B1F42]">
                  <Sparkles className="w-4 h-4 text-[#B00014]" />
                  <span>Servizi Accessori Predefiniti (sempre disponibili)</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs">
                  {BO_DEFAULT_ACCESSORY_SERVICES.map((srv) => (
                    <div
                      key={srv.code}
                      className="bg-white border border-slate-200 rounded-lg px-3 py-2"
                    >
                      <div className="font-bold text-[#0B1F42]">{srv.nome}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {srv.code === 'ESTENSIONE_GARANZIA'
                          ? 'Descrizione e importo editabili'
                          : srv.code === 'INSIDEA_FLEXY'
                            ? 'Vendita / Omaggio · Margine 45%'
                            : 'Default Venduta · Margine 45%'}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 items-end bg-white border border-slate-200 rounded-xl p-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Nome Nuovo Servizio Accessorio *
                  </label>
                  <input
                    type="text"
                    value={newServizio.nome}
                    onChange={(e) => setNewServizio((p) => ({ ...p, nome: e.target.value }))}
                    placeholder="es. Manutenzione 36 Mesi, Antifurto Satellitare..."
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-[#0B1F42]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Modalità Predefinita
                  </label>
                  <select
                    value={newServizio.modalitaDefault}
                    onChange={(e) =>
                      setNewServizio((p) => ({
                        ...p,
                        modalitaDefault: e.target.value as BackOfficeAccessoryServiceMode,
                      }))
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs text-[#0B1F42]"
                  >
                    <option value="VENDITA">Vendita</option>
                    <option value="OMAGGIO">Omaggio</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                    Margine Default (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step="0.5"
                    value={newServizio.marginePercentualeDefault || ''}
                    onChange={(e) =>
                      setNewServizio((p) => ({
                        ...p,
                        marginePercentualeDefault: parseFloat(e.target.value) || 0,
                      }))
                    }
                    placeholder="es. 45"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono text-xs text-right text-[#0B1F42]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddServizioManual}
                  className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B1F42] hover:bg-[#B00014] text-white text-xs font-bold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Aggiungi</span>
                </button>
              </div>

              {serviziCatalog.length === 0 ? (
                <div className="text-xs text-slate-500 text-center py-6 border border-dashed border-slate-200 rounded-xl">
                  Nessun servizio accessorio aggiuntivo salvato. Aggiungi nuovi servizi qui sopra per
                  averli sempre pronti nella Sezione 03 dei contratti.
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase font-bold text-slate-500">
                        <th className="py-2 px-3">Servizio Accessorio</th>
                        <th className="py-2 px-3">Modalità Default</th>
                        <th className="py-2 px-3 text-right">Margine %</th>
                        <th className="py-2 px-3 text-right">Rimuovi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {serviziCatalog.map((s) => (
                        <tr key={s.id}>
                          <td className="py-2 px-3 font-bold text-[#0B1F42]">{s.nome}</td>
                          <td className="py-2 px-3 text-slate-600">
                            {s.modalitaDefault === 'OMAGGIO' ? 'Omaggio' : 'Vendita'}
                          </td>
                          <td className="py-2 px-3 font-mono text-right font-semibold text-emerald-700">
                            {s.marginePercentualeDefault}%
                          </td>
                          <td className="py-2 px-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setServiziCatalog((prev) => prev.filter((item) => item.id !== s.id))
                              }
                              className="text-slate-400 hover:text-[#B00014] cursor-pointer"
                              aria-label="Rimuovi servizio"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
          </div>
        </div>

        {/* Sticky Full-Screen Footer */}
        <footer className="px-4 sm:px-8 py-3.5 border-t border-slate-200 bg-white shrink-0">
          <div className="max-w-7xl mx-auto w-full flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:border-[#0B1F42] hover:text-[#0B1F42] cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Torna indietro</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="px-6 py-2.5 rounded-xl bg-[#0B1F42] hover:bg-[#B00014] text-white text-xs font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {saving ? 'Salvataggio...' : 'Salva Elenchi'}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
