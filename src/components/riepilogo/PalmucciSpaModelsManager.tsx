import React, { useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowLeft,
  Car,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Plus,
  Save,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  PALMUCCI_SPA_BRAND_OPTIONS,
  sanitizePalmucciSpaModelsList,
  slugifyCatalogId,
} from '../../constants/riepilogoScontiCatalog';
import {
  formatRiepilogoTimestamp,
  savePalmucciSpaModelsCatalog,
} from '../../services/riepilogoScontiService';
import type {
  PalmucciSpaModelDiscountItem,
  PalmucciSpaModelsCatalogDoc,
  UserProfileDoc,
} from '../../types';

interface PalmucciSpaModelsManagerProps {
  userProfile: UserProfileDoc;
  catalog: PalmucciSpaModelsCatalogDoc;
  onClose: () => void;
}

function normalizeHeaderKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9%]+/g, ' ')
    .trim();
}

function parsePercentValue(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    // Excel percentage cells like 0.05 (5%) vs plain number 5
    const normalized = raw > 0 && raw < 1 ? raw * 100 : raw;
    return Math.round(Math.max(0, Math.min(100, normalized)) * 100) / 100;
  }
  const str = String(raw ?? '').trim();
  if (!str) return 0;
  const cleaned = str.replace('%', '').replace(',', '.').replace(/[^0-9.-]/g, '');
  const num = parseFloat(cleaned);
  if (!Number.isFinite(num)) return 0;
  return Math.round(Math.max(0, Math.min(100, num)) * 100) / 100;
}

function extractPercentFromTextIfNumericOnly(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return 0;
  if (/^\d+([.,]\d+)?\s*%?$/.test(trimmed)) {
    return parsePercentValue(trimmed);
  }
  return 0;
}

export const PalmucciSpaModelsManager: React.FC<PalmucciSpaModelsManagerProps> = ({
  userProfile,
  catalog,
  onClose,
}) => {
  const [models, setModels] = useState<PalmucciSpaModelDiscountItem[]>(() =>
    catalog.models.map((m) => ({ ...m }))
  );
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Manual Add Bar
  const [newMarca, setNewMarca] = useState('FIAT');
  const [newModello, setNewModello] = useState('');
  const [newCodiceSconto, setNewCodiceSconto] = useState('');
  const [newScontoPerc, setNewScontoPerc] = useState('');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [brandFilter, setBrandFilter] = useState<string>('ALL');

  // Bulk Upload Options
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const availableBrands = useMemo(() => {
    const set = new Set<string>(PALMUCCI_SPA_BRAND_OPTIONS);
    models.forEach((m) => {
      if (m.marca) set.add(m.marca);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'it'));
  }, [models]);

  const filteredModels = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return models.filter((item) => {
      if (brandFilter !== 'ALL' && item.marca !== brandFilter) return false;
      if (!q) return true;
      return `${item.marca} ${item.modello} ${item.codiceSconto} ${item.scontoPerc}`
        .toLowerCase()
        .includes(q);
    });
  }, [models, searchQuery, brandFilter]);

  const handleAddManual = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    const cleanMarca = newMarca.trim().toUpperCase().slice(0, 60);
    const cleanModello = newModello.trim().toUpperCase().slice(0, 120);
    const cleanCodice = newCodiceSconto.trim().toUpperCase().slice(0, 60);
    const parsedPerc = parsePercentValue(newScontoPerc);

    if (!cleanModello) {
      setError('Inserisci almeno il nome del Modello prima di aggiungerlo.');
      return;
    }
    if (!cleanCodice && parsedPerc <= 0) {
      setError('Inserisci il Codice Sconto Concessionaria oppure la percentuale di sconto.');
      return;
    }

    const dedupeKey = `${cleanMarca}||${cleanModello}`;
    const existingIndex = models.findIndex((m) => `${m.marca}||${m.modello}` === dedupeKey);

    const nextItem: PalmucciSpaModelDiscountItem = {
      id:
        existingIndex >= 0
          ? models[existingIndex].id
          : slugifyCatalogId(`${cleanMarca || 'GEN'}_${cleanModello}`, 'MOD'),
      marca: cleanMarca,
      modello: cleanModello,
      codiceSconto: cleanCodice,
      scontoPerc: parsedPerc,
    };

    const nextList =
      existingIndex >= 0
        ? models.map((m, idx) => (idx === existingIndex ? nextItem : m))
        : [...models, nextItem];

    setModels(sanitizePalmucciSpaModelsList(nextList));
    setHasUnsavedChanges(true);
    setNewModello('');
    setNewCodiceSconto('');
    setNewScontoPerc('');
    setNotice(
      existingIndex >= 0
        ? `Modello ${cleanModello} aggiornato nella bozza. Premi "Salva Listino nel Cloud" per pubblicarlo.`
        : `Modello ${cleanModello} aggiunto alla bozza. Premi "Salva Listino nel Cloud" per pubblicarlo.`
    );
  };

  const handleInlineChange = <K extends keyof PalmucciSpaModelDiscountItem>(
    id: string,
    field: K,
    value: PalmucciSpaModelDiscountItem[K]
  ) => {
    setModels((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
    setHasUnsavedChanges(true);
    setNotice(null);
  };

  const handleDeleteRow = (id: string) => {
    setModels((prev) => prev.filter((item) => item.id !== id));
    setHasUnsavedChanges(true);
    setNotice(null);
  };

  const handleDownloadTemplate = () => {
    const sampleRows = [
      {
        Marca: 'FIAT',
        Modello: 'GRANDE PANDA HYBRID',
        'Codice Sconto Concessionaria': 'SC-GP-05',
        'Sconto Standard %': 5.0,
      },
      {
        Marca: 'JEEP',
        Modello: 'AVENGER 1.2 E-HYBRID',
        'Codice Sconto Concessionaria': 'SC-AV-06',
        'Sconto Standard %': 6.0,
      },
      {
        Marca: 'ALFA ROMEO',
        Modello: 'JUNIOR IBRIDA',
        'Codice Sconto Concessionaria': 'SC-JR-04',
        'Sconto Standard %': 4.5,
      },
    ];
    const worksheet = XLSX.utils.json_to_sheet(sampleRows);
    worksheet['!cols'] = [{ wch: 18 }, { wch: 30 }, { wch: 28 }, { wch: 18 }];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Modelli Palmucci SpA');
    XLSX.writeFile(workbook, 'Modello_Listino_Sconti_Palmucci_SpA.xlsx');
  };

  const handleExportCurrentList = () => {
    const rows = models.map((m) => ({
      Marca: m.marca,
      Modello: m.modello,
      'Codice Sconto Concessionaria': m.codiceSconto,
      'Sconto Standard %': m.scontoPerc,
    }));
    const worksheet = XLSX.utils.json_to_sheet(rows);
    worksheet['!cols'] = [{ wch: 18 }, { wch: 30 }, { wch: 28 }, { wch: 18 }];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Modelli Palmucci SpA');
    XLSX.writeFile(workbook, 'Listino_Modelli_Sconti_Palmucci_SpA.xlsx');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setNotice(null);

    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) {
        throw new Error('Il file selezionato non contiene fogli leggibili.');
      }
      const sheet = workbook.Sheets[firstSheetName];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
      if (rawRows.length === 0) {
        throw new Error('Il file selezionato è vuoto. Verifica le intestazioni delle colonne.');
      }

      const parsedItems: PalmucciSpaModelDiscountItem[] = [];
      for (let i = 0; i < rawRows.length; i += 1) {
        const row = rawRows[i];
        let marca = '';
        let modello = '';
        let codiceSconto = '';
        let scontoPerc = 0;
        let hasExplicitPercCol = false;

        for (const [rawKey, rawVal] of Object.entries(row)) {
          const normKey = normalizeHeaderKey(rawKey);
          const strVal = String(rawVal ?? '').trim();

          if (!marca && (normKey === 'marca' || normKey === 'brand' || normKey.includes('marchio'))) {
            marca = strVal.toUpperCase();
          } else if (
            !modello &&
            (normKey === 'modello' ||
              normKey === 'model' ||
              normKey.includes('modello') ||
              normKey.includes('vettura'))
          ) {
            modello = strVal.toUpperCase();
          } else if (
            normKey.includes('%') ||
            normKey.includes('perc') ||
            normKey === 'sconto %' ||
            normKey === 'sconto standard %' ||
            normKey === 'sconto standard'
          ) {
            scontoPerc = parsePercentValue(rawVal);
            hasExplicitPercCol = true;
          } else if (
            !codiceSconto &&
            (normKey.includes('codice') ||
              normKey === 'cod' ||
              normKey === 'cod sconto' ||
              normKey === 'sconto')
          ) {
            codiceSconto = strVal.toUpperCase();
          }
        }

        // If user put a numeric % directly in the discount column without a separate % column
        if (!hasExplicitPercCol && codiceSconto) {
          const inferredPerc = extractPercentFromTextIfNumericOnly(codiceSconto);
          if (inferredPerc > 0) {
            scontoPerc = inferredPerc;
          }
        }

        if (!modello) continue;
        parsedItems.push({
          id: slugifyCatalogId(`${marca || 'GEN'}_${modello}`, `IMP_${i + 1}`),
          marca,
          modello,
          codiceSconto,
          scontoPerc,
        });
      }

      if (parsedItems.length === 0) {
        throw new Error(
          'Nessuna riga valida trovata. Assicurati che il file contenga almeno la colonna "Modello" e la colonna "Codice Sconto Concessionaria" (o "Codice Sconto").'
        );
      }

      let combined: PalmucciSpaModelDiscountItem[];
      if (importMode === 'replace') {
        combined = sanitizePalmucciSpaModelsList(parsedItems);
      } else {
        const map = new Map<string, PalmucciSpaModelDiscountItem>();
        models.forEach((m) => map.set(`${m.marca}||${m.modello}`, m));
        parsedItems.forEach((m) => map.set(`${m.marca}||${m.modello}`, m));
        combined = sanitizePalmucciSpaModelsList(Array.from(map.values()));
      }

      setModels(combined);
      setHasUnsavedChanges(true);
      setNotice(
        `Importati ${parsedItems.length} modelli da "${file.name}" (${
          importMode === 'replace' ? 'sostituzione completa' : 'unione/aggiornamento'
        }). Controlla la tabella e premi "Salva Listino nel Cloud".`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Errore lettura file Excel/CSV.');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleSaveCloud = async () => {
    setError(null);
    setNotice(null);
    setSaving(true);
    try {
      const cleaned = sanitizePalmucciSpaModelsList(models);
      await savePalmucciSpaModelsCatalog(cleaned, userProfile);
      setModels(cleaned);
      setHasUnsavedChanges(false);
      setNotice(
        `Listino Palmucci S.p.A. salvato nel cloud (${cleaned.length} modelli attivi nel menu a tendina del Riepilogo Sconti).`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Errore salvataggio listino modelli Palmucci S.p.A.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto py-3 sm:py-6 space-y-5">
      {/* Top Action Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:border-[#0B1F42] text-xs font-semibold text-slate-700 hover:text-[#0B1F42] transition-colors cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Torna al Riepilogo Sconti</span>
          </button>
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#B00014]">
              <Car className="w-3.5 h-3.5" />
              <span>Solo Dott. M. Palmucci S.p.A. · Accesso Riservato Titolare &amp; Back Office Palmucci</span>
            </div>
            <h1 className="font-display text-lg sm:text-xl font-extrabold text-[#0B1F42] tracking-tight">
              Modelli &amp; Codice Sconto Concessionaria — Palmucci S.p.A.
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              I modelli caricati qui popolano automaticamente il menu a tendina “Modello” e
              compilano in automatico il codice sconto concessionaria (e l’eventuale %) nei Riepiloghi
              Sconti di Palmucci S.p.A.
              {Boolean(catalog.updatedAt) && (
                <span className="ml-1.5 text-slate-400">
                  · Ultimo salvataggio: {formatRiepilogoTimestamp(catalog.updatedAt)}
                  {catalog.updatedByName ? ` (${catalog.updatedByName})` : ''}
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {models.length > 0 && (
            <button
              type="button"
              onClick={handleExportCurrentList}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Esporta Excel</span>
            </button>
          )}
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveCloud}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-sm ${
              hasUnsavedChanges
                ? 'bg-[#B00014] hover:bg-[#8E0010] text-white'
                : 'bg-[#0B1F42] hover:bg-[#16356B] text-white'
            } disabled:opacity-50`}
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>
              {saving
                ? 'Salvataggio...'
                : hasUnsavedChanges
                  ? 'Salva Listino nel Cloud *'
                  : 'Salva Listino nel Cloud'}
            </span>
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-red-50 border border-red-200 text-[#B00014] text-xs font-semibold">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
          <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-700" />
          <span>{notice}</span>
        </div>
      )}

      {/* Bulk Excel / CSV Upload Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-sm font-bold text-[#0B1F42]">
                Caricamento Massivo da Excel / CSV
              </h2>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                Carica un file <span className="font-mono font-semibold">.xlsx</span>,{' '}
                <span className="font-mono font-semibold">.xls</span> o{' '}
                <span className="font-mono font-semibold">.csv</span> con colonne:{' '}
                <strong>Marca</strong>, <strong>Modello</strong>,{' '}
                <strong>Codice Sconto Concessionaria</strong> e (opzionale){' '}
                <strong>Sconto Standard %</strong>.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-emerald-300 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-900 text-xs font-bold transition-colors cursor-pointer shrink-0 self-start md:self-center"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Scarica Modello Excel</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <span className="font-bold text-slate-600">Modalità importazione:</span>
            <label className="inline-flex items-center gap-1.5 font-semibold text-slate-800 cursor-pointer">
              <input
                type="radio"
                name="importMode"
                checked={importMode === 'merge'}
                onChange={() => setImportMode('merge')}
                className="text-[#0B1F42] focus:ring-[#0B1F42]"
              />
              <span>Unisci / Aggiorna esistenti</span>
            </label>
            <label className="inline-flex items-center gap-1.5 font-semibold text-slate-800 cursor-pointer">
              <input
                type="radio"
                name="importMode"
                checked={importMode === 'replace'}
                onChange={() => setImportMode('replace')}
                className="text-[#B00014] focus:ring-[#B00014]"
              />
              <span>Sostituisci intero listino</span>
            </label>
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#16356B] text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Carica File Excel / CSV</span>
            </button>
          </div>
        </div>
      </section>

      {/* Manual Add Row Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
        <h2 className="font-display text-sm font-bold text-[#0B1F42]">
          Aggiungi Singolo Modello Manualmente
        </h2>
        <form onSubmit={handleAddManual} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
          <div className="sm:col-span-3">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Marca
            </label>
            <select
              value={newMarca}
              onChange={(e) => setNewMarca(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 uppercase outline-none focus:border-[#0B1F42]"
            >
              <option value="">(Tutte le marche)</option>
              {availableBrands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-4">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Modello <span className="text-[#B00014]">*</span>
            </label>
            <input
              type="text"
              value={newModello}
              onChange={(e) => setNewModello(e.target.value.toUpperCase())}
              placeholder="Es. GRANDE PANDA HYBRID"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-900 uppercase outline-none focus:border-[#0B1F42]"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Codice Sconto
            </label>
            <input
              type="text"
              value={newCodiceSconto}
              onChange={(e) => setNewCodiceSconto(e.target.value.toUpperCase())}
              placeholder="Es. SC-GP-05"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-mono font-bold text-[#0B1F42] uppercase outline-none focus:border-[#0B1F42]"
            />
          </div>

          <div className="sm:col-span-1">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Sconto %
            </label>
            <input
              type="number"
              step="0.1"
              min="0"
              max="100"
              value={newScontoPerc}
              onChange={(e) => setNewScontoPerc(e.target.value)}
              placeholder="0.0"
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-right font-mono tabular-nums text-xs font-bold text-[#0B1F42] outline-none focus:border-[#0B1F42]"
            />
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#B00014] hover:bg-[#8E0010] text-white text-xs font-bold transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Aggiungi</span>
            </button>
          </div>
        </form>
      </section>

      {/* Filter & Inline-Editable Table */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0B1F42]">
            <span>Modelli Caricati ({models.length})</span>
            {hasUnsavedChanges && (
              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[11px] font-bold">
                Modifiche non salvate
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cerca modello o codice..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 outline-none focus:border-[#0B1F42] w-52"
              />
            </div>

            <select
              aria-label="Filtra per marca"
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 outline-none focus:border-[#0B1F42]"
            >
              <option value="ALL">Tutte le Marche</option>
              {availableBrands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>
        </div>

        {filteredModels.length === 0 ? (
          <div className="py-12 px-6 text-center space-y-1.5">
            <Car className="w-7 h-7 text-slate-300 mx-auto" />
            <p className="font-display font-bold text-sm text-[#0B1F42]">
              {models.length === 0
                ? 'Nessun modello Palmucci S.p.A. ancora caricato'
                : 'Nessun modello corrisponde ai filtri'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Usa il pulsante <strong>Carica File Excel / CSV</strong> oppure aggiungi i modelli
              manualmente qui sopra, poi premi <strong>Salva Listino nel Cloud</strong>.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/70 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4 w-44">Marca</th>
                  <th className="py-2.5 px-4">Modello (Menu a Tendina)</th>
                  <th className="py-2.5 px-4 w-52">Codice Sconto Concessionaria</th>
                  <th className="py-2.5 px-4 w-32 text-right">Sconto Std %</th>
                  <th className="py-2.5 px-4 w-16 text-right">Azioni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredModels.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/60">
                    <td className="py-2 px-4">
                      <select
                        value={item.marca}
                        onChange={(e) => handleInlineChange(item.id, 'marca', e.target.value)}
                        className="w-full rounded-md border border-slate-200 bg-white px-2 py-1.5 text-xs font-bold text-slate-800 uppercase outline-none focus:border-[#0B1F42]"
                      >
                        <option value="">(Tutte)</option>
                        {availableBrands.map((b) => (
                          <option key={b} value={b}>
                            {b}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-2 px-4">
                      <input
                        type="text"
                        value={item.modello}
                        onChange={(e) =>
                          handleInlineChange(item.id, 'modello', e.target.value.toUpperCase())
                        }
                        className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-900 uppercase outline-none focus:border-[#0B1F42]"
                      />
                    </td>
                    <td className="py-2 px-4">
                      <input
                        type="text"
                        value={item.codiceSconto}
                        onChange={(e) =>
                          handleInlineChange(item.id, 'codiceSconto', e.target.value.toUpperCase())
                        }
                        placeholder="Es. SC-GP-05"
                        className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-[#0B1F42] uppercase outline-none focus:border-[#0B1F42]"
                      />
                    </td>
                    <td className="py-2 px-4">
                      <div className="relative">
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="100"
                          value={item.scontoPerc === 0 ? '' : item.scontoPerc}
                          onChange={(e) =>
                            handleInlineChange(
                              item.id,
                              'scontoPerc',
                              parsePercentValue(e.target.value)
                            )
                          }
                          placeholder="0.0"
                          className="w-full rounded-md border border-slate-200 bg-white pl-2 pr-6 py-1.5 text-right font-mono tabular-nums text-xs font-bold text-[#0B1F42] outline-none focus:border-[#0B1F42]"
                        />
                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-400">
                          %
                        </span>
                      </div>
                    </td>
                    <td className="py-2 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteRow(item.id)}
                        title="Elimina modello"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#B00014] hover:bg-red-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
