import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  Check,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BO_SALE_COMPANY_META,
  DEFAULT_FI_STELLANTIS_MULTIPLIERS,
  buildPresetFiTariffeItems,
  downloadFiTariffeImportTemplateExcel,
  exportFiTariffeToExcel,
  getActiveStellantisMultipliers,
  getCurrentYearMonth,
  isStellantisFinanziaria,
  mergeFiTariffeCatalog,
  parseFiTariffeFromExcel,
  saveBackOfficeFiFinanziarie,
  saveBackOfficeFiStellantisMultipliers,
  saveBackOfficeFiTariffe,
  saveBackOfficeFiTariffeAndFinanziarie,
  type FiTariffeMergeMode,
  type ParsedFiTariffeExcelSheetSummary,
} from '../../services/backOfficeSalesService';
import type {
  BackOfficeCatalogFiTariffaItem,
  BackOfficeFiRemunerazioneBase,
  BackOfficeFiStellantisMultiplierItem,
  BackOfficeSaleCompany,
  BackOfficeSalesCatalogDoc,
  UserProfileDoc,
} from '../../types';

interface BackOfficeFiTariffeImportModalProps {
  open: boolean;
  company: BackOfficeSaleCompany;
  catalog: BackOfficeSalesCatalogDoc;
  userProfile: UserProfileDoc;
  initialTab?: 'tariffe' | 'multipliers';
  initialFinanziaria?: string;
  onClose: () => void;
  onSaved: (message: string) => void;
}

function formatBaseShort(
  base?: BackOfficeFiRemunerazioneBase,
  finanziaria?: string
): string {
  if (base === 'CAPITALE_FINANZIATO') return 'Cap. Finanziato';
  if (base === 'MONTE_INTERESSI') return 'Monte Interessi';
  if (finanziaria && isStellantisFinanziaria(finanziaria)) return 'Cap. Finanziato';
  return 'Monte Interessi';
}

export const BackOfficeFiTariffeImportModal: React.FC<BackOfficeFiTariffeImportModalProps> = ({
  open,
  company,
  catalog,
  userProfile,
  initialTab = 'tariffe',
  initialFinanziaria = '',
  onClose,
  onSaved,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<'tariffe' | 'multipliers'>(initialTab);
  const [selectedFinanziaria, setSelectedFinanziaria] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [monthFilter, setMonthFilter] = useState<string>('ALL');
  const [importDefaultMonth, setImportDefaultMonth] = useState<string>(() => getCurrentYearMonth());

  // Inline create new Finanziaria listino
  const [showAddFin, setShowAddFin] = useState(false);
  const [newFinName, setNewFinName] = useState('');

  // Quick load preset FS target Finanziaria prompt
  const [showFsPrompt, setShowFsPrompt] = useState(false);
  const [fsTargetFinanziaria, setFsTargetFinanziaria] = useState('');

  // Pending Excel import state
  const [pendingImport, setPendingImport] = useState<BackOfficeCatalogFiTariffaItem[] | null>(null);
  const [pendingSheets, setPendingSheets] = useState<ParsedFiTariffeExcelSheetSummary[]>([]);
  const [pendingFileName, setPendingFileName] = useState('');
  const [importMode, setImportMode] = useState<FiTariffeMergeMode>('merge');
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [localSuccess, setLocalSuccess] = useState<string | null>(null);
  const [confirmClearScope, setConfirmClearScope] = useState(false);

  // Quick manual add row
  const [manualTariffa, setManualTariffa] = useState('');
  const [manualFinanziaria, setManualFinanziaria] = useState('');
  const [manualTasso, setManualTasso] = useState('');
  const [manualRemPerc, setManualRemPerc] = useState('');
  const [manualBase, setManualBase] = useState<BackOfficeFiRemunerazioneBase>('AUTO');
  const [manualMese, setManualMese] = useState<string>(() => getCurrentYearMonth());

  // Inline row edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    tariffa: string;
    finanziaria: string;
    tasso: string;
    remunerazionePerc: string;
    baseCalcolo: BackOfficeFiRemunerazioneBase;
    meseValidita: string;
  } | null>(null);

  // Stellantis duration multipliers state
  const [multiplierRows, setMultiplierRows] = useState<BackOfficeFiStellantisMultiplierItem[]>([]);
  const [newMultMesi, setNewMultMesi] = useState('');
  const [newMultVal, setNewMultVal] = useState('');

  const savedTariffe = useMemo(
    () => (Array.isArray(catalog.fiTariffe) ? catalog.fiTariffe : []),
    [catalog.fiTariffe]
  );

  // Unified list of Finanziarie (manual catalog + any finanziaria referenced in saved tariffe)
  const finanziarieList = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of Array.isArray(catalog.fiFinanziarie) ? catalog.fiFinanziarie : []) {
      const clean = f.trim();
      if (clean && !map.has(clean.toLowerCase())) {
        map.set(clean.toLowerCase(), clean);
      }
    }
    for (const t of savedTariffe) {
      const clean = (t.finanziaria || '').trim();
      if (clean && !map.has(clean.toLowerCase())) {
        map.set(clean.toLowerCase(), clean);
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      const aSt = isStellantisFinanziaria(a) ? 0 : 1;
      const bSt = isStellantisFinanziaria(b) ? 0 : 1;
      if (aSt !== bSt) return aSt - bSt;
      return a.localeCompare(b, 'it');
    });
  }, [catalog.fiFinanziarie, savedTariffe]);

  const countsByFinanziaria = useMemo(() => {
    const map = new Map<string, number>();
    let unassigned = 0;
    for (const t of savedTariffe) {
      const fin = (t.finanziaria || '').trim().toLowerCase();
      if (!fin) {
        unassigned += 1;
      } else {
        map.set(fin, (map.get(fin) || 0) + 1);
      }
    }
    return { map, unassigned };
  }, [savedTariffe]);

  useEffect(() => {
    if (open) {
      setActiveTab(initialTab);
      setErrorMsg(null);
      setLocalSuccess(null);
      setEditingId(null);
      setEditDraft(null);
      setConfirmClearScope(false);
      setShowAddFin(false);
      setShowFsPrompt(false);
      setPendingImport(null);
      setPendingSheets([]);
      setPendingFileName('');
      setMultiplierRows(getActiveStellantisMultipliers(catalog.fiStellantisMultipliers));

      if (initialFinanziaria && initialFinanziaria.trim()) {
        const match = finanziarieList.find(
          (f) => f.toLowerCase() === initialFinanziaria.trim().toLowerCase()
        );
        setSelectedFinanziaria(match || initialFinanziaria.trim());
      } else {
        setSelectedFinanziaria('ALL');
      }
    }
  }, [open, initialTab, initialFinanziaria, catalog.fiStellantisMultipliers]);

  // Keep manual add fields synced with active Finanziaria
  useEffect(() => {
    if (selectedFinanziaria !== 'ALL' && selectedFinanziaria !== '__UNASSIGNED__') {
      setManualFinanziaria(selectedFinanziaria);
      setManualBase(
        isStellantisFinanziaria(selectedFinanziaria) ? 'CAPITALE_FINANZIATO' : 'MONTE_INTERESSI'
      );
    } else {
      setManualFinanziaria('');
      setManualBase('AUTO');
    }
    setConfirmClearScope(false);
  }, [selectedFinanziaria]);

  const activeFinName =
    selectedFinanziaria !== 'ALL' && selectedFinanziaria !== '__UNASSIGNED__'
      ? selectedFinanziaria
      : '';
  const activeFinIsStellantis = activeFinName ? isStellantisFinanziaria(activeFinName) : false;

  const scopeTariffe = useMemo(() => {
    if (selectedFinanziaria === 'ALL') return savedTariffe;
    if (selectedFinanziaria === '__UNASSIGNED__') {
      return savedTariffe.filter((t) => !(t.finanziaria || '').trim());
    }
    const target = selectedFinanziaria.trim().toLowerCase();
    return savedTariffe.filter((t) => (t.finanziaria || '').trim().toLowerCase() === target);
  }, [savedTariffe, selectedFinanziaria]);

  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    for (const t of scopeTariffe) {
      if (t.meseValidita) set.add(t.meseValidita);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [scopeTariffe]);

  const filteredSaved = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopeTariffe.filter((t) => {
      if (monthFilter === 'ALWAYS' && t.meseValidita) return false;
      if (monthFilter !== 'ALL' && monthFilter !== 'ALWAYS' && t.meseValidita !== monthFilter) {
        return false;
      }
      if (!q) return true;
      return [t.tariffa, t.finanziaria, t.struttura, t.prodotto, t.tipoFinanziamento, t.meseValidita]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [scopeTariffe, searchQuery, monthFilter]);

  if (!open) return null;

  const companyMeta = BO_SALE_COMPANY_META[company];

  const parseRate = (raw: string): number => {
    const n = Number(raw.replace(',', '.').trim());
    if (!Number.isFinite(n) || n <= 0) return 0;
    return Math.round(Math.min(100, n) * 100) / 100;
  };

  const handleCreateFinanziariaListino = async () => {
    const cleaned = newFinName.trim().slice(0, 80);
    if (!cleaned) return;
    setSaving(true);
    setErrorMsg(null);
    setLocalSuccess(null);
    try {
      const existing = Array.isArray(catalog.fiFinanziarie) ? catalog.fiFinanziarie : [];
      const found = existing.find((f) => f.toLowerCase() === cleaned.toLowerCase());
      if (!found) {
        await saveBackOfficeFiFinanziarie(company, catalog, [...existing, cleaned], userProfile);
      }
      const target = found || cleaned;
      setSelectedFinanziaria(target);
      setNewFinName('');
      setShowAddFin(false);
      setLocalSuccess(`Listino "${target}" pronto: puoi caricare l'Excel o inserire tariffe a mano.`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Errore durante la creazione della finanziaria.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setLocalSuccess(null);
    setParsing(true);
    try {
      const result = await parseFiTariffeFromExcel(file, {
        defaultMeseValidita: importDefaultMonth,
        forceFinanziaria: activeFinName || undefined,
        useSheetNamesAsFinanziaria: !activeFinName,
      });
      if (result.items.length === 0) {
        setErrorMsg(
          'Nessuna tariffa trovata nel file selezionato. Verifica che la prima colonna contenga TARIFFA / TARIFFE e la seconda le % provvigioni.'
        );
        setPendingImport(null);
        setPendingSheets([]);
        setPendingFileName('');
      } else {
        setPendingImport(result.items);
        setPendingSheets(result.sheets);
        setPendingFileName(file.name);
        setImportMode(activeFinName ? 'replace_finanziaria' : 'merge');
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Errore durante la lettura del file Excel.'
      );
      setPendingImport(null);
      setPendingSheets([]);
      setPendingFileName('');
    } finally {
      setParsing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleConfirmImport = async () => {
    if (!pendingImport || pendingImport.length === 0) return;
    setSaving(true);
    setErrorMsg(null);
    setLocalSuccess(null);
    try {
      const nextList = mergeFiTariffeCatalog(
        savedTariffe,
        pendingImport,
        importMode,
        importDefaultMonth,
        activeFinName
      );
      const detectedFins = Array.from(
        new Set(pendingImport.map((i) => (i.finanziaria || '').trim()).filter(Boolean))
      );
      await saveBackOfficeFiTariffeAndFinanziarie(
        company,
        catalog,
        nextList,
        activeFinName ? [activeFinName, ...detectedFins] : detectedFins,
        userProfile
      );
      const msg = activeFinName
        ? `Listino ${activeFinName} aggiornato (${pendingImport.length} tariffe importate).`
        : `Import completato: ${pendingImport.length} tariffe caricate${detectedFins.length > 0 ? ` (${detectedFins.join(', ')})` : ''}.`;
      onSaved(msg);
      setPendingImport(null);
      setPendingSheets([]);
      setPendingFileName('');
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Errore durante il salvataggio delle tariffe.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleLoadPreset = async (
    preset: 'STELLANTIS' | 'AGOS' | 'FS',
    customFinName?: string
  ) => {
    const targetFin = (
      customFinName ||
      (preset === 'STELLANTIS'
        ? activeFinIsStellantis
          ? activeFinName
          : 'STELLANTIS'
        : preset === 'AGOS'
          ? 'AGOS'
          : activeFinName)
    )
      .trim()
      .slice(0, 80);

    if (!targetFin) {
      setFsTargetFinanziaria('');
      setShowFsPrompt(true);
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    setLocalSuccess(null);
    try {
      const presetItems = buildPresetFiTariffeItems(preset, targetFin, importDefaultMonth);
      const nextList = mergeFiTariffeCatalog(
        savedTariffe,
        presetItems,
        importDefaultMonth ? 'replace_finanziaria_month' : 'replace_finanziaria',
        importDefaultMonth,
        targetFin
      );
      await saveBackOfficeFiTariffeAndFinanziarie(
        company,
        catalog,
        nextList,
        [targetFin],
        userProfile
      );
      setSelectedFinanziaria(targetFin);
      setShowFsPrompt(false);
      setFsTargetFinanziaria('');
      const msg = `Listino ${targetFin} caricato (${presetItems.length} tariffe${importDefaultMonth ? ` · ${importDefaultMonth}` : ''}).`;
      onSaved(msg);
      setLocalSuccess(msg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Errore durante il caricamento del listino.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAddManualTariffa = async () => {
    const cleaned = manualTariffa.trim().slice(0, 80);
    if (!cleaned) return;
    setSaving(true);
    setErrorMsg(null);
    setLocalSuccess(null);
    try {
      const fin = (activeFinName || manualFinanziaria).trim().slice(0, 80);
      const newItem: BackOfficeCatalogFiTariffaItem = {
        id: `tar_man_${Date.now().toString(36)}`,
        tariffa: cleaned,
        finanziaria: fin,
        tipoFinanziamento: '',
        struttura: '',
        prodotto: '',
        tasso: parseRate(manualTasso),
        remunerazionePerc: parseRate(manualRemPerc),
        baseCalcolo:
          manualBase !== 'AUTO'
            ? manualBase
            : fin && isStellantisFinanziaria(fin)
              ? 'CAPITALE_FINANZIATO'
              : fin
                ? 'MONTE_INTERESSI'
                : 'AUTO',
        meseValidita: /^\d{4}-\d{2}$/.test(manualMese.trim()) ? manualMese.trim() : '',
      };
      const merged = mergeFiTariffeCatalog(savedTariffe, [newItem], 'merge');
      await saveBackOfficeFiTariffeAndFinanziarie(
        company,
        catalog,
        merged,
        fin ? [fin] : [],
        userProfile
      );
      setManualTariffa('');
      setManualTasso('');
      setManualRemPerc('');
      const msg = `Tariffa "${cleaned}" aggiunta${fin ? ` al listino ${fin}` : ''}.`;
      onSaved(msg);
      setLocalSuccess(msg);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Errore durante il salvataggio della tariffa.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleStartEditRow = (item: BackOfficeCatalogFiTariffaItem) => {
    setEditingId(item.id);
    setEditDraft({
      tariffa: item.tariffa,
      finanziaria: item.finanziaria || '',
      tasso: item.tasso && item.tasso > 0 ? String(item.tasso) : '',
      remunerazionePerc:
        item.remunerazionePerc && item.remunerazionePerc > 0 ? String(item.remunerazionePerc) : '',
      baseCalcolo: item.baseCalcolo || 'AUTO',
      meseValidita: item.meseValidita || '',
    });
  };

  const handleSaveEditRow = async (idToSave: string) => {
    if (!editDraft || !editDraft.tariffa.trim()) return;
    setSaving(true);
    setErrorMsg(null);
    setLocalSuccess(null);
    try {
      const cleanedFin = editDraft.finanziaria.trim().slice(0, 80);
      const nextList = savedTariffe.map((item) =>
        item.id === idToSave
          ? {
              ...item,
              tariffa: editDraft.tariffa.trim().slice(0, 80),
              finanziaria: cleanedFin,
              tasso: parseRate(editDraft.tasso),
              remunerazionePerc: parseRate(editDraft.remunerazionePerc),
              baseCalcolo: editDraft.baseCalcolo,
              meseValidita: /^\d{4}-\d{2}$/.test(editDraft.meseValidita.trim())
                ? editDraft.meseValidita.trim()
                : '',
            }
          : item
      );
      await saveBackOfficeFiTariffeAndFinanziarie(
        company,
        catalog,
        nextList,
        cleanedFin ? [cleanedFin] : [],
        userProfile
      );
      setEditingId(null);
      setEditDraft(null);
      const msg = `Tariffa "${editDraft.tariffa.trim()}" aggiornata.`;
      onSaved(msg);
      setLocalSuccess(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Errore durante la modifica della tariffa.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveSingle = async (idToRemove: string) => {
    setSaving(true);
    setErrorMsg(null);
    setLocalSuccess(null);
    try {
      const nextList = savedTariffe.filter((t) => t.id !== idToRemove);
      await saveBackOfficeFiTariffe(company, catalog, nextList, userProfile);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Errore durante la rimozione.');
    } finally {
      setSaving(false);
    }
  };

  const handleClearCurrentScope = async () => {
    setSaving(true);
    setErrorMsg(null);
    setLocalSuccess(null);
    try {
      let nextList: BackOfficeCatalogFiTariffaItem[] = [];
      if (activeFinName) {
        const target = activeFinName.toLowerCase();
        nextList = savedTariffe.filter((t) => (t.finanziaria || '').trim().toLowerCase() !== target);
      } else if (selectedFinanziaria === '__UNASSIGNED__') {
        nextList = savedTariffe.filter((t) => Boolean((t.finanziaria || '').trim()));
      } else {
        nextList = [];
      }
      await saveBackOfficeFiTariffe(company, catalog, nextList, userProfile);
      setConfirmClearScope(false);
      const msg = activeFinName
        ? `Listino tariffe di ${activeFinName} svuotato.`
        : 'Archivio tariffe F&I svuotato.';
      onSaved(msg);
      setLocalSuccess(msg);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Errore durante lo svuotamento.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddMultiplierRow = () => {
    const mesi = Math.round(Number(newMultMesi) || 0);
    const val = Number(newMultVal.replace(',', '.').trim());
    if (mesi < 1 || mesi > 240 || !Number.isFinite(val) || val < 0 || val > 10) return;
    setMultiplierRows((prev) => {
      const without = prev.filter((r) => r.mesi !== mesi);
      return [...without, { mesi, moltiplicatore: Math.round(val * 1000) / 1000 }].sort(
        (a, b) => a.mesi - b.mesi
      );
    });
    setNewMultMesi('');
    setNewMultVal('');
  };

  const handleSaveMultipliers = async () => {
    setSaving(true);
    setErrorMsg(null);
    setLocalSuccess(null);
    try {
      await saveBackOfficeFiStellantisMultipliers(company, catalog, multiplierRows, userProfile);
      const msg = 'Moltiplicatori durata Stellantis salvati correttamente.';
      onSaved(msg);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Errore durante il salvataggio dei moltiplicatori.'
      );
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:border-[#0B1F42]';

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-50 flex flex-col overflow-hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="fi-tariffe-import-title"
    >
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
              <div className="space-y-0.5 min-w-0">
                <div className="text-[11px] text-slate-300 truncate">
                  2° Gestione Finanziamenti F.&amp;I. Manager <span aria-hidden="true">·</span>{' '}
                  {companyMeta.shortLabel}
                </div>
                <h2
                  id="fi-tariffe-import-title"
                  className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-white truncate"
                >
                  Listini Tariffe per Finanziaria &amp; Moltiplicatori Stellantis
                </h2>
              </div>
            </div>
          </div>
        </header>

        {/* Top Mode Tabs */}
        <div className="px-4 sm:px-8 pt-3 bg-white border-b border-slate-200 shrink-0">
          <div className="max-w-7xl mx-auto w-full flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setActiveTab('tariffe');
              setErrorMsg(null);
            }}
            className={`px-4 py-2.5 text-xs font-extrabold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'tariffe'
                ? 'border-[#B00014] text-[#0B1F42]'
                : 'border-transparent text-slate-500 hover:text-[#0B1F42]'
            }`}
          >
            Listini per Finanziaria ({savedTariffe.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('multipliers');
              setErrorMsg(null);
            }}
            className={`px-4 py-2.5 text-xs font-extrabold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'multipliers'
                ? 'border-[#B00014] text-[#0B1F42]'
                : 'border-transparent text-slate-500 hover:text-[#0B1F42]'
            }`}
          >
            Moltiplicatori Durata Stellantis ({multiplierRows.length})
          </button>
          </div>
        </div>

        {/* Full-Screen Scrollable Body */}
        <div className="flex-1 overflow-y-auto bg-slate-50 px-4 sm:px-8 py-6">
          <div className="max-w-7xl mx-auto w-full bg-white border border-slate-200 rounded-xl p-5 sm:p-8 space-y-5">
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-[#B00014] rounded-xl px-4 py-3 text-xs font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {localSuccess && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-3 text-xs font-medium flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{localSuccess}</span>
              </div>
              <button
                type="button"
                onClick={() => setLocalSuccess(null)}
                className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {activeTab === 'tariffe' ? (
            <>
              {/* 01. Selettore Listini per Finanziaria */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#0B1F42]" />
                    <span className="text-xs font-extrabold text-[#0B1F42]">
                      Seleziona Listino Finanziaria
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddFin((v) => !v)}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#B00014] hover:text-red-800 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Nuova Finanziaria / Listino</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFinanziaria('ALL');
                      setMonthFilter('ALL');
                    }}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                      selectedFinanziaria === 'ALL'
                        ? 'bg-[#0B1F42] border-[#0B1F42] text-white'
                        : 'bg-white border-slate-300 text-slate-700 hover:border-[#0B1F42]'
                    }`}
                  >
                    Tutte ({savedTariffe.length})
                  </button>

                  {finanziarieList.map((fin) => {
                    const count = countsByFinanziaria.map.get(fin.toLowerCase()) || 0;
                    const active = selectedFinanziaria.toLowerCase() === fin.toLowerCase();
                    return (
                      <button
                        key={fin}
                        type="button"
                        onClick={() => {
                          setSelectedFinanziaria(fin);
                          setMonthFilter('ALL');
                        }}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#0B1F42] border-[#0B1F42] text-white'
                            : 'bg-white border-slate-300 text-slate-700 hover:border-[#0B1F42]'
                        }`}
                      >
                        {fin}{' '}
                        <span className={active ? 'text-slate-300 font-mono' : 'text-slate-400 font-mono'}>
                          ({count})
                        </span>
                      </button>
                    );
                  })}

                  {countsByFinanziaria.unassigned > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFinanziaria('__UNASSIGNED__');
                        setMonthFilter('ALL');
                      }}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                        selectedFinanziaria === '__UNASSIGNED__'
                          ? 'bg-[#0B1F42] border-[#0B1F42] text-white'
                          : 'bg-white border-slate-300 text-slate-600 hover:border-[#0B1F42]'
                      }`}
                    >
                      Senza finanziaria ({countsByFinanziaria.unassigned})
                    </button>
                  )}
                </div>

                {showAddFin && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="text"
                      maxLength={80}
                      value={newFinName}
                      onChange={(e) => setNewFinName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleCreateFinanziariaListino();
                        }
                      }}
                      placeholder="Nome finanziaria (es. STELLANTIS, AGOS, FINDOMESTIC, SANTANDER...)"
                      className={`${inputClass} flex-1 min-w-[260px]`}
                    />
                    <button
                      type="button"
                      disabled={saving || !newFinName.trim()}
                      onClick={() => void handleCreateFinanziariaListino()}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Crea Listino</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowAddFin(false);
                        setNewFinName('');
                      }}
                      className="p-1.5 rounded-lg border border-slate-300 text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* 02. Box Import / Export Scoped al Listino */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3.5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 max-w-2xl">
                    <div className="text-xs font-extrabold text-[#0B1F42]">
                      {activeFinName
                        ? `Listino ${activeFinName} — Caricamento Excel Mensile`
                        : 'Caricamento Excel Multi-Foglio o Singolo Listino'}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {activeFinName ? (
                        activeFinIsStellantis ? (
                          <>
                            Regola Stellantis: colonne{' '}
                            <strong className="font-mono">TARIFFA</strong> e{' '}
                            <strong className="font-mono">
                              PROVVIGIONI SU CAPITALE FINANZIATO
                            </strong>{' '}
                            (calcolo su Capitale Finanziato × moltiplicatore durata, solo Standard).
                          </>
                        ) : (
                          <>
                            Regola Altra Finanziaria: colonne{' '}
                            <strong className="font-mono">TARIFFE</strong>,{' '}
                            <strong className="font-mono">PROVVIGIONI SU MONTE INTERESSI</strong> e{' '}
                            <strong className="font-mono">TASSO</strong>. Nelle pratiche potrai
                            comunque inserire o variare la % a mano.
                          </>
                        )
                      ) : (
                        <>
                          Carica un file Excel con <strong>un foglio per finanziaria</strong> (es.
                          foglio <strong className="font-mono">STELLANTIS</strong>, foglio{' '}
                          <strong className="font-mono">AGOS</strong>, ecc.): il nome di ogni foglio
                          crea e aggiorna automaticamente il relativo listino.
                        </>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => downloadFiTariffeImportTemplateExcel(company, activeFinName)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Modello Excel</span>
                    </button>

                    <button
                      type="button"
                      disabled={scopeTariffe.length === 0}
                      onClick={() =>
                        exportFiTariffeToExcel(company, savedTariffe, activeFinName || undefined)
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-[#0B1F42] disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                      <span>{activeFinName ? `Esporta ${activeFinName}` : 'Esporta Tutti'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={parsing || saving}
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>
                        {parsing
                          ? 'Lettura file...'
                          : activeFinName
                            ? `Carica Excel ${activeFinName}`
                            : 'Carica Excel Listini'}
                      </span>
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      onChange={handleFileSelected}
                      className="hidden"
                    />
                  </div>
                </div>

                {/* Mese di validità predefinito + Caricamento rapido tabelle dalle immagini */}
                <div className="pt-2.5 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="font-bold text-slate-700 whitespace-nowrap">
                      Mese validità (AAAA-MM):
                    </label>
                    <input
                      type="month"
                      value={importDefaultMonth}
                      onChange={(e) => setImportDefaultMonth(e.target.value)}
                      className={`${inputClass} font-mono`}
                    />
                    {importDefaultMonth && (
                      <button
                        type="button"
                        onClick={() => setImportDefaultMonth('')}
                        className="text-slate-500 hover:text-[#0B1F42] font-semibold cursor-pointer"
                      >
                        Sempre valide
                      </button>
                    )}
                  </div>

                  {/* Quick-load exact tariff tables provided by the user */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 mr-1">
                      <Sparkles className="w-3 h-3 text-[#B00014]" />
                      <span>Carica tabelle inviate:</span>
                    </span>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleLoadPreset('STELLANTIS')}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] text-[11px] font-bold text-[#0B1F42] cursor-pointer disabled:opacity-50"
                    >
                      Stellantis (22)
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleLoadPreset('AGOS')}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] text-[11px] font-bold text-[#0B1F42] cursor-pointer disabled:opacity-50"
                    >
                      AGOS (18)
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => {
                        setFsTargetFinanziaria(
                          activeFinName && !activeFinIsStellantis ? activeFinName : ''
                        );
                        setShowFsPrompt((v) => !v);
                      }}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] text-[11px] font-bold text-[#0B1F42] cursor-pointer disabled:opacity-50"
                    >
                      Tariffe FS (25)
                    </button>
                  </div>
                </div>

                {showFsPrompt && (
                  <div className="pt-2.5 border-t border-slate-200 flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-slate-700">
                      A quale finanziaria vuoi assegnare le 25 tariffe FS (su Monte Interessi)?
                    </span>
                    <input
                      type="text"
                      maxLength={80}
                      value={fsTargetFinanziaria}
                      onChange={(e) => setFsTargetFinanziaria(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && fsTargetFinanziaria.trim()) {
                          e.preventDefault();
                          void handleLoadPreset('FS', fsTargetFinanziaria);
                        }
                      }}
                      placeholder="es. FINDOMESTIC, SANTANDER, FIDITALIA..."
                      className={`${inputClass} min-w-[230px]`}
                    />
                    <button
                      type="button"
                      disabled={saving || !fsTargetFinanziaria.trim()}
                      onClick={() => void handleLoadPreset('FS', fsTargetFinanziaria)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Carica 25 Tariffe FS</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowFsPrompt(false)}
                      className="p-1.5 rounded-lg border border-slate-300 text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Pending Import Preview */}
              {pendingImport && pendingImport.length > 0 && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-extrabold text-[#0B1F42]">
                        Anteprima importazione: {pendingFileName} ({pendingImport.length} righe)
                      </div>
                      {pendingSheets.length > 0 && (
                        <div className="text-[11px] text-slate-600 mt-0.5">
                          Fogli letti:{' '}
                          {pendingSheets
                            .map(
                              (s) =>
                                `${s.sheetName}${s.finanziariaAssigned ? ` → ${s.finanziariaAssigned}` : ''} (${s.count} · ${formatBaseShort(s.detectedBase, s.finanziariaAssigned)})`
                            )
                            .join(' · ')}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={importMode}
                        onChange={(e) => setImportMode(e.target.value as FiTariffeMergeMode)}
                        className={inputClass}
                      >
                        <option value="merge">Aggiorna / Aggiungi senza cancellare</option>
                        {activeFinName && (
                          <option value="replace_finanziaria">
                            Sostituisci intero listino {activeFinName}
                          </option>
                        )}
                        {activeFinName && importDefaultMonth && (
                          <option value="replace_finanziaria_month">
                            Sostituisci {activeFinName} · mese {importDefaultMonth}
                          </option>
                        )}
                        {!activeFinName && importDefaultMonth && (
                          <option value="replace_month">
                            Sostituisci tutte le tariffe del mese {importDefaultMonth}
                          </option>
                        )}
                        <option value="replace">Sostituisci tutto l&apos;archivio</option>
                      </select>

                      <button
                        type="button"
                        onClick={() => {
                          setPendingImport(null);
                          setPendingSheets([]);
                          setPendingFileName('');
                        }}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        Annulla
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleConfirmImport()}
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{saving ? 'Salvataggio...' : 'Conferma Importazione'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="max-h-44 overflow-y-auto rounded-lg border border-slate-200 bg-white">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                          <th className="py-2 px-3">Tariffa</th>
                          <th className="py-2 px-3">Finanziaria</th>
                          <th className="py-2 px-3 text-right">% Provvigione</th>
                          <th className="py-2 px-3">Base Calcolo</th>
                          <th className="py-2 px-3 text-right">Tasso %</th>
                          <th className="py-2 px-3">Mese</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {pendingImport.slice(0, 60).map((row) => (
                          <tr key={row.id}>
                            <td className="py-1.5 px-3 font-mono font-bold text-[#0B1F42]">
                              {row.tariffa}
                            </td>
                            <td className="py-1.5 px-3 text-slate-700">{row.finanziaria || '—'}</td>
                            <td className="py-1.5 px-3 text-right font-mono tabular-nums font-bold text-emerald-700">
                              {row.remunerazionePerc ? `${row.remunerazionePerc.toFixed(2)}%` : '—'}
                            </td>
                            <td className="py-1.5 px-3 text-slate-600">
                              {formatBaseShort(row.baseCalcolo, row.finanziaria)}
                            </td>
                            <td className="py-1.5 px-3 text-right font-mono tabular-nums text-slate-800">
                              {row.tasso ? `${row.tasso.toFixed(2)}%` : '—'}
                            </td>
                            <td className="py-1.5 px-3 font-mono text-slate-600">
                              {row.meseValidita || 'Sempre'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {pendingImport.length > 60 && (
                      <div className="px-3 py-2 text-[11px] text-slate-500 bg-slate-50 border-t border-slate-100">
                        Visualizzate prime 60 righe su {pendingImport.length}.
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Quick Manual Single Tariff Add */}
              <div className="rounded-xl border border-slate-200 p-4 space-y-3">
                <div className="text-xs font-extrabold text-[#0B1F42]">
                  {activeFinName
                    ? `Aggiungi singola tariffa a ${activeFinName}`
                    : 'Aggiungi singola tariffa a mano'}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-3 space-y-1">
                    <label className="text-[11px] font-bold text-slate-600 block">
                      Codice Tariffa
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={manualTariffa}
                      onChange={(e) => setManualTariffa(e.target.value)}
                      placeholder={activeFinIsStellantis ? 'es. BV-NCL00' : 'es. U9< / FS10795'}
                      className={`${inputClass} w-full font-mono`}
                    />
                  </div>
                  {!activeFinName && (
                    <div className="sm:col-span-3 space-y-1">
                      <label className="text-[11px] font-bold text-slate-600 block">
                        Finanziaria
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={manualFinanziaria}
                        onChange={(e) => setManualFinanziaria(e.target.value)}
                        placeholder="es. STELLANTIS, AGOS..."
                        className={`${inputClass} w-full`}
                      />
                    </div>
                  )}
                  <div className={activeFinName ? 'sm:col-span-3 space-y-1' : 'sm:col-span-2 space-y-1'}>
                    <label className="text-[11px] font-bold text-slate-600 block">
                      {activeFinIsStellantis
                        ? '% su Cap. Finanziato'
                        : activeFinName
                          ? '% su Monte Interessi'
                          : '% Provvigione'}
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={manualRemPerc}
                      onChange={(e) => setManualRemPerc(e.target.value)}
                      placeholder={activeFinIsStellantis ? '7,70' : '25,00'}
                      className={`${inputClass} w-full font-mono tabular-nums`}
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-[11px] font-bold text-slate-600 block">Tasso %</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      value={manualTasso}
                      onChange={(e) => setManualTasso(e.target.value)}
                      placeholder="7,95"
                      className={`${inputClass} w-full font-mono tabular-nums`}
                    />
                  </div>
                  <div className={activeFinName ? 'sm:col-span-2 space-y-1' : 'sm:col-span-2 space-y-1'}>
                    <label className="text-[11px] font-bold text-slate-600 block">Mese</label>
                    <input
                      type="month"
                      value={manualMese}
                      onChange={(e) => setManualMese(e.target.value)}
                      className={`${inputClass} w-full font-mono`}
                    />
                  </div>
                  <div className={activeFinName ? 'sm:col-span-2 flex justify-end' : 'sm:col-span-12 flex justify-end'}>
                    <button
                      type="button"
                      disabled={saving || !manualTariffa.trim()}
                      onClick={() => void handleAddManualTariffa()}
                      className="inline-flex items-center justify-center gap-1 px-3.5 py-1.5 rounded-lg bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-bold cursor-pointer disabled:opacity-50 w-full sm:w-auto"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Aggiungi</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Saved Tariffs Archive Table */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="text-xs font-extrabold text-[#0B1F42]">
                      {activeFinName
                        ? `Tariffe Listino ${activeFinName} (${filteredSaved.length})`
                        : `Tutte le Tariffe in Archivio (${filteredSaved.length})`}
                    </div>
                    {availableMonths.length > 0 && (
                      <select
                        value={monthFilter}
                        onChange={(e) => setMonthFilter(e.target.value)}
                        className={`${inputClass} font-mono`}
                      >
                        <option value="ALL">Tutti i mesi</option>
                        <option value="ALWAYS">Sempre valide</option>
                        {availableMonths.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Filtra codice tariffa..."
                        className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 text-xs text-slate-800 focus:outline-none focus:border-[#0B1F42]"
                      />
                    </div>

                    {scopeTariffe.length > 0 && !confirmClearScope && (
                      <button
                        type="button"
                        onClick={() => setConfirmClearScope(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-xs font-bold text-[#B00014] hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{activeFinName ? `Svuota ${activeFinName}` : 'Svuota tutto'}</span>
                      </button>
                    )}

                    {confirmClearScope && (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void handleClearCurrentScope()}
                          className="px-2.5 py-1.5 rounded-lg bg-[#B00014] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                        >
                          Conferma
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearScope(false)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-600 cursor-pointer"
                        >
                          Annulla
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {filteredSaved.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center space-y-1.5">
                    <FileSpreadsheet className="w-7 h-7 text-slate-300 mx-auto" />
                    <div className="text-xs font-bold text-slate-700">
                      {activeFinName
                        ? `Nessuna tariffa caricata per ${activeFinName}`
                        : 'Nessuna tariffa presente in archivio'}
                    </div>
                    <p className="text-xs text-slate-500 max-w-md mx-auto">
                      {activeFinName
                        ? `Carica il foglio Excel di ${activeFinName}, usa i pulsanti "Carica tabelle inviate" oppure inserisci le tariffe a mano. Nelle pratiche di ${activeFinName} puoi comunque digitare liberamente la % provvigioni sul Monte Interessi.`
                        : 'Crea una finanziaria, carica un file Excel multi-foglio oppure usa i pulsanti rapidi "Carica tabelle inviate" qui sopra.'}
                    </p>
                  </div>
                ) : (
                  <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                          <th className="py-2.5 px-3">Tariffa</th>
                          {!activeFinName && <th className="py-2.5 px-3">Finanziaria</th>}
                          <th className="py-2.5 px-3 text-right">
                            {activeFinIsStellantis
                              ? 'Provv. su Cap. Fin.'
                              : activeFinName
                                ? 'Provv. su Monte Int.'
                                : '% Provvigione'}
                          </th>
                          <th className="py-2.5 px-3">Base</th>
                          <th className="py-2.5 px-3 text-right">Tasso %</th>
                          <th className="py-2.5 px-3">Mese</th>
                          <th className="py-2.5 px-3 text-right">Azioni</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredSaved.map((item) => {
                          const isEditing = editingId === item.id && editDraft !== null;
                          if (isEditing && editDraft) {
                            return (
                              <tr key={item.id} className="bg-slate-50/90">
                                <td className="py-2 px-2">
                                  <input
                                    type="text"
                                    value={editDraft.tariffa}
                                    onChange={(e) =>
                                      setEditDraft({ ...editDraft, tariffa: e.target.value })
                                    }
                                    className={`${inputClass} w-full font-mono`}
                                  />
                                </td>
                                {!activeFinName && (
                                  <td className="py-2 px-2">
                                    <input
                                      type="text"
                                      value={editDraft.finanziaria}
                                      onChange={(e) =>
                                        setEditDraft({ ...editDraft, finanziaria: e.target.value })
                                      }
                                      className={`${inputClass} w-full`}
                                    />
                                  </td>
                                )}
                                <td className="py-2 px-2">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    max="100"
                                    value={editDraft.remunerazionePerc}
                                    onChange={(e) =>
                                      setEditDraft({
                                        ...editDraft,
                                        remunerazionePerc: e.target.value,
                                      })
                                    }
                                    className={`${inputClass} w-20 text-right font-mono tabular-nums`}
                                  />
                                </td>
                                <td className="py-2 px-2">
                                  <select
                                    value={editDraft.baseCalcolo}
                                    onChange={(e) =>
                                      setEditDraft({
                                        ...editDraft,
                                        baseCalcolo: e.target
                                          .value as BackOfficeFiRemunerazioneBase,
                                      })
                                    }
                                    className={inputClass}
                                  >
                                    <option value="AUTO">Auto</option>
                                    <option value="CAPITALE_FINANZIATO">Cap. Finanziato</option>
                                    <option value="MONTE_INTERESSI">Monte Interessi</option>
                                  </select>
                                </td>
                                <td className="py-2 px-2">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    max="100"
                                    value={editDraft.tasso}
                                    onChange={(e) =>
                                      setEditDraft({ ...editDraft, tasso: e.target.value })
                                    }
                                    className={`${inputClass} w-20 text-right font-mono tabular-nums`}
                                  />
                                </td>
                                <td className="py-2 px-2">
                                  <input
                                    type="month"
                                    value={editDraft.meseValidita}
                                    onChange={(e) =>
                                      setEditDraft({ ...editDraft, meseValidita: e.target.value })
                                    }
                                    className={`${inputClass} font-mono`}
                                  />
                                </td>
                                <td className="py-2 px-2 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={saving}
                                      onClick={() => void handleSaveEditRow(item.id)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#0B1F42] text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                                    >
                                      <Check className="w-3 h-3" />
                                      <span>Salva</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingId(null);
                                        setEditDraft(null);
                                      }}
                                      className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          }

                          return (
                            <tr key={item.id} className="hover:bg-slate-50/70">
                              <td className="py-2 px-3 font-mono font-bold text-[#0B1F42]">
                                {item.tariffa}
                              </td>
                              {!activeFinName && (
                                <td className="py-2 px-3 font-semibold text-slate-700">
                                  {item.finanziaria || '—'}
                                </td>
                              )}
                              <td className="py-2 px-3 text-right font-mono tabular-nums font-bold text-emerald-700">
                                {item.remunerazionePerc
                                  ? `${item.remunerazionePerc.toFixed(2)}%`
                                  : '—'}
                              </td>
                              <td className="py-2 px-3 text-slate-600">
                                {formatBaseShort(item.baseCalcolo, item.finanziaria)}
                              </td>
                              <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-800">
                                {item.tasso ? `${item.tasso.toFixed(2)}%` : '—'}
                              </td>
                              <td className="py-2 px-3 font-mono text-slate-600">
                                {item.meseValidita || 'Sempre'}
                              </td>
                              <td className="py-2 px-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => handleStartEditRow(item)}
                                    className="inline-flex items-center gap-1 text-slate-500 hover:text-[#0B1F42] font-semibold cursor-pointer disabled:opacity-40"
                                    title="Modifica tariffa e % provvigione"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={saving}
                                    onClick={() => void handleRemoveSingle(item.id)}
                                    className="inline-flex items-center gap-1 text-slate-400 hover:text-[#B00014] font-semibold cursor-pointer disabled:opacity-40"
                                    title="Elimina tariffa"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          ) : (
            /* TAB 2: Moltiplicatori Durata Stellantis */
            <div className="space-y-5">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 max-w-2xl">
                  <div className="text-xs font-extrabold text-[#0B1F42]">
                    Tabella Moltiplicatori per Durata — Finanziamenti Stellantis Standard
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Per ogni tariffa Stellantis Standard la percentuale base (riferita a 48 mesi =
                    ×1,00) viene moltiplicata per il coefficiente della durata effettiva in mesi.
                    Puoi aggiornare qualsiasi moltiplicatore o aggiungere nuove durate.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setMultiplierRows([...DEFAULT_FI_STELLANTIS_MULTIPLIERS])}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Ripristina Standard</span>
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                      <th className="py-2.5 px-4">Durata (Mesi)</th>
                      <th className="py-2.5 px-4">Moltiplicatore</th>
                      <th className="py-2.5 px-4 text-right">Esempio BV-NCL00 (7,70%)</th>
                      <th className="py-2.5 px-4 text-right">Rimuovi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {multiplierRows.map((row) => (
                      <tr key={row.mesi} className="hover:bg-slate-50/70">
                        <td className="py-2 px-4 font-mono tabular-nums font-bold text-[#0B1F42]">
                          {row.mesi} mesi
                        </td>
                        <td className="py-2 px-4">
                          <input
                            type="number"
                            step="0.05"
                            min="0"
                            max="10"
                            value={row.moltiplicatore}
                            onChange={(e) => {
                              const nextVal = Number(e.target.value.replace(',', '.'));
                              setMultiplierRows((prev) =>
                                prev.map((r) =>
                                  r.mesi === row.mesi
                                    ? {
                                        ...r,
                                        moltiplicatore:
                                          Number.isFinite(nextVal) && nextVal >= 0
                                            ? Math.min(10, nextVal)
                                            : 0,
                                      }
                                    : r
                                )
                              );
                            }}
                            className={`${inputClass} w-28 font-mono tabular-nums`}
                          />
                        </td>
                        <td className="py-2 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700">
                          {(7.7 * row.moltiplicatore).toFixed(2)}%
                        </td>
                        <td className="py-2 px-4 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setMultiplierRows((prev) => prev.filter((r) => r.mesi !== row.mesi))
                            }
                            className="text-slate-400 hover:text-[#B00014] cursor-pointer"
                            title={`Rimuovi scaglione ${row.mesi} mesi`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-end gap-2">
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-600 block">
                      Nuova Durata (mesi)
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="1"
                      max="240"
                      value={newMultMesi}
                      onChange={(e) => setNewMultMesi(e.target.value)}
                      placeholder="es. 34"
                      className={`${inputClass} w-28 font-mono tabular-nums`}
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-slate-600 block">
                      Moltiplicatore
                    </label>
                    <input
                      type="number"
                      step="0.05"
                      min="0"
                      max="10"
                      value={newMultVal}
                      onChange={(e) => setNewMultVal(e.target.value)}
                      placeholder="es. 0.50"
                      className={`${inputClass} w-28 font-mono tabular-nums`}
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!newMultMesi || !newMultVal}
                    onClick={handleAddMultiplierRow}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-[#0B1F42] cursor-pointer disabled:opacity-40"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Aggiungi scaglione</span>
                  </button>
                </div>

                <button
                  type="button"
                  disabled={saving || multiplierRows.length === 0}
                  onClick={() => void handleSaveMultipliers()}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'Salvataggio...' : 'Salva Moltiplicatori Stellantis'}</span>
                </button>
              </div>
            </div>
          )}
          </div>
        </div>

        {/* Sticky Full-Screen Footer */}
        <footer className="px-4 sm:px-8 py-3.5 bg-white border-t border-slate-200 shrink-0">
          <div className="max-w-7xl mx-auto w-full flex items-center justify-start">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Torna indietro</span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
