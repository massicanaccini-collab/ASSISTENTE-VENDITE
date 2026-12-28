import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Archive,
  ArrowRight,
  Calendar,
  CheckCircle2,
  ClipboardPaste,
  Download,
  Eye,
  FileSpreadsheet,
  Link2,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  BRAND_PRESETS,
  DEALERSHIP_COMPANIES,
  DEALERSHIP_COMPANY_ORDER,
  FORMULA_META,
  FORMULA_ORDER,
  NUOVA_4M_BRAND_PRESETS,
  USED_BRAND_IDS,
  isUsedBrandId,
} from '../constants/packages';
import {
  activateBrandPeriod,
  deleteBrandAndTables,
  deleteBrandPeriod,
  fetchBrandPeriodTables,
  saveDealershipSettings,
  saveFormulaTables,
  seedFiatNovember2026,
  seedUsedNovember2026,
  slugifyBrandId,
  slugifyPeriodId,
  upsertBrand,
} from '../services/firestoreService';
import type {
  BrandDoc,
  BrandPeriodSummary,
  DealershipCompanyId,
  DealershipSettingsDoc,
  FinancingTableDoc,
  FormulaCode,
  ParsedSheetData,
  TableRowMap,
} from '../types';
import { exportBrandToExcel, parseExcelFile, parsePastedTsv } from '../utils/excelParser';
import { BrandLogo, DealershipCompanyLogo } from './BrandLogos';

type AdminTab = 'import' | 'brands' | 'settings';
type ImportSourceMode = 'excel' | 'paste';

interface AdminPanelProps {
  activeCompany: DealershipCompanyId;
  onSelectCompany: (company: DealershipCompanyId) => void;
  brands: BrandDoc[];
  initialBrandId: string;
  currentBrandTables: Partial<Record<FormulaCode, FinancingTableDoc>>;
  settings: DealershipSettingsDoc;
  currentUserEmail: string;
  isSuiteAdmin: boolean;
  onOpenUserManagement?: () => void;
  onSelectBrand: (brandId: string) => void;
  onDoneNavigateToWorkspace: (brandId: string) => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  activeCompany,
  onSelectCompany,
  brands,
  initialBrandId,
  currentBrandTables,
  settings,
  currentUserEmail,
  isSuiteAdmin,
  onOpenUserManagement,
  onSelectBrand,
  onDoneNavigateToWorkspace,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('import');
  const [importMode, setImportMode] = useState<ImportSourceMode>('excel');

  // Import state
  const [targetBrandId, setTargetBrandId] = useState<string>(initialBrandId || brands[0]?.id || '');
  const [periodLabel, setPeriodLabel] = useState<string>('');
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [parsedSheets, setParsedSheets] = useState<ParsedSheetData[]>([]);
  const [sheetMappings, setSheetMappings] = useState<Record<number, FormulaCode | ''>>({});

  // Paste TSV state
  const [pasteFormula, setPasteFormula] = useState<FormulaCode>('L');
  const [pasteRawText, setPasteRawText] = useState<string>('');
  const [pastePreview, setPastePreview] = useState<{
    headers: string[];
    rows: TableRowMap[];
  } | null>(null);

  // Brand management state
  const [newBrandName, setNewBrandName] = useState('');
  const [newBrandColor, setNewBrandColor] = useState('#B00014');
  const [newBrandPeriod, setNewBrandPeriod] = useState('Novembre 2026');
  const [newBrandSort, setNewBrandSort] = useState<number>(brands.length);

  // Settings state
  const [settingsForm, setSettingsForm] = useState<DealershipSettingsDoc>(settings);

  // Feedback state
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Saved periods management state
  const [confirmActivatePeriodId, setConfirmActivatePeriodId] = useState<string | null>(null);
  const [confirmDeletePeriodId, setConfirmDeletePeriodId] = useState<string | null>(null);
  const [previewPeriodId, setPreviewPeriodId] = useState<string | null>(null);
  const [previewPeriodLabel, setPreviewPeriodLabel] = useState<string>('');
  const [previewTables, setPreviewTables] = useState<
    Partial<Record<FormulaCode, FinancingTableDoc>>
  >({});
  const [previewFormula, setPreviewFormula] = useState<FormulaCode>('L');
  const [previewLoading, setPreviewLoading] = useState(false);

  const lastSyncedBrandIdRef = useRef<string>('');

  const selectedBrand = useMemo(
    () => brands.find((b) => b.id === targetBrandId) ?? null,
    [brands, targetBrandId]
  );

  const selectedActivePeriodId = useMemo(() => {
    if (!selectedBrand) return '';
    return selectedBrand.activePeriodId?.trim() || slugifyPeriodId(selectedBrand.periodLabel || '');
  }, [selectedBrand]);

  const brandPeriods = useMemo(() => {
    if (!selectedBrand) return [];
    const saved = Array.isArray(selectedBrand.savedPeriods) ? [...selectedBrand.savedPeriods] : [];
    const hasActiveInSaved = saved.some((p) => p.id === selectedActivePeriodId);
    const liveTotal =
      (selectedBrand.rowCounts?.L ?? 0) +
      (selectedBrand.rowCounts?.V ?? 0) +
      (selectedBrand.rowCounts?.D ?? 0) +
      (selectedBrand.rowCounts?.E ?? 0);

    const list: Array<BrandPeriodSummary & { isActive: boolean; isVirtualLive?: boolean }> =
      saved.map((p) => ({
        ...p,
        isActive: p.id === selectedActivePeriodId,
      }));

    if (!hasActiveInSaved && liveTotal > 0 && selectedBrand.periodLabel) {
      list.unshift({
        id: selectedActivePeriodId,
        periodLabel: selectedBrand.periodLabel,
        rowCounts: {
          L: selectedBrand.rowCounts?.L ?? 0,
          V: selectedBrand.rowCounts?.V ?? 0,
          D: selectedBrand.rowCounts?.D ?? 0,
          E: selectedBrand.rowCounts?.E ?? 0,
        },
        sourceFileName: 'Listino operativo corrente',
        updatedAtIso: '',
        isActive: true,
        isVirtualLive: true,
      });
    }

    return list.sort((a, b) => {
      if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
      return (b.updatedAtIso || '').localeCompare(a.updatedAtIso || '');
    });
  }, [selectedBrand, selectedActivePeriodId]);

  const typedPeriodId = useMemo(() => slugifyPeriodId(periodLabel || ''), [periodLabel]);
  const typedMatchesExistingPeriod = useMemo(() => {
    if (!periodLabel.trim()) return null;
    return brandPeriods.find((p) => p.id === typedPeriodId) ?? null;
  }, [brandPeriods, periodLabel, typedPeriodId]);

  useEffect(() => {
    if (initialBrandId && brands.some((b) => b.id === initialBrandId)) {
      setTargetBrandId(initialBrandId);
    } else if ((!targetBrandId || !brands.some((b) => b.id === targetBrandId)) && brands.length > 0) {
      setTargetBrandId(brands[0].id);
    }
  }, [initialBrandId, brands, targetBrandId]);

  useEffect(() => {
    if (!targetBrandId || lastSyncedBrandIdRef.current === targetBrandId) return;
    const selected = brands.find((b) => b.id === targetBrandId);
    if (selected?.periodLabel) {
      lastSyncedBrandIdRef.current = targetBrandId;
      setPreviewPeriodId(null);
      setPreviewTables({});
      setConfirmActivatePeriodId(null);
      setConfirmDeletePeriodId(null);
    }
  }, [targetBrandId, brands]);

  useEffect(() => {
    setSettingsForm(settings);
  }, [settings]);

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setFeedback(null);
    try {
      const sheets = await parseExcelFile(file);
      if (sheets.length === 0) {
        setFeedback({
          type: 'error',
          text: 'Il file selezionato non contiene fogli validi con intestazioni.',
        });
        return;
      }
      const initialMap: Record<number, FormulaCode | ''> = {};
      sheets.forEach((s, i) => {
        initialMap[i] = s.detectedFormula;
      });
      setUploadedFileName(file.name);
      setParsedSheets(sheets);
      setSheetMappings(initialMap);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Errore nella lettura del file Excel.',
      });
    }
  };

  const handlePublishExcel = async (activateImmediately: boolean) => {
    if (!targetBrandId) {
      setFeedback({ type: 'error', text: 'Seleziona o crea prima un brand.' });
      return;
    }

    const cleanPeriod = periodLabel.trim();
    if (!cleanPeriod) {
      setFeedback({
        type: 'error',
        text: 'Inserisci il nome del listino da caricare (es. Gennaio 2027 oppure Update Gennaio 2027).',
      });
      return;
    }

    const tablesToSave: Partial<Record<FormulaCode, { headers: string[]; rows: TableRowMap[] }>> =
      {};
    parsedSheets.forEach((sheet, idx) => {
      const target = sheetMappings[idx];
      if (target) {
        tablesToSave[target] = { headers: sheet.headers, rows: sheet.rows };
      }
    });

    const mappedCount = Object.keys(tablesToSave).length;
    if (mappedCount === 0) {
      setFeedback({
        type: 'error',
        text: 'Associa almeno un foglio Excel a una formula (Lineare, Valore VGF, Flex o Leasing).',
      });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const nextCounts = await saveFormulaTables({
        brandId: targetBrandId,
        periodLabel: cleanPeriod,
        sourceFileName: uploadedFileName || 'Importazione Excel',
        tables: tablesToSave,
        activateImmediately,
      });
      const brandName = brands.find((b) => b.id === targetBrandId)?.name || targetBrandId;
      setFeedback({
        type: 'success',
        text: activateImmediately
          ? `Listino ${brandName} (${cleanPeriod}) attivato e pubblicato per tutti i venditori (${mappedCount} formule · Lineare ${nextCounts.L}, VGF ${nextCounts.V}, Flex ${nextCounts.D}, Leasing ${nextCounts.E}). Il mese precedente è stato salvato in archivio.`
          : `Listino ${brandName} (${cleanPeriod}) pre-caricato in archivio senza modificare il listino attivo (${mappedCount} formule · Lineare ${nextCounts.L}, VGF ${nextCounts.V}, Flex ${nextCounts.D}, Leasing ${nextCounts.E}). Potrai attivarlo con un clic quando vuoi.`,
      });
      setParsedSheets([]);
      setUploadedFileName('');
      onSelectBrand(targetBrandId);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Impossibile salvare il listino.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAnalyzePaste = () => {
    setFeedback(null);
    const parsed = parsePastedTsv(pasteRawText);
    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      setFeedback({
        type: 'error',
        text: 'Incolla almeno la riga di intestazione e una riga di dati copiati da Excel.',
      });
      setPastePreview(null);
      return;
    }
    setPastePreview(parsed);
  };

  const handlePublishPaste = async (activateImmediately: boolean) => {
    if (!targetBrandId || !pastePreview) return;
    const cleanPeriod = periodLabel.trim();
    if (!cleanPeriod) {
      setFeedback({
        type: 'error',
        text: 'Inserisci il nome del listino da caricare (es. Gennaio 2027 oppure Update Gennaio 2027).',
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await saveFormulaTables({
        brandId: targetBrandId,
        periodLabel: cleanPeriod,
        sourceFileName: `Incolla Excel (${FORMULA_META[pasteFormula].shortLabel})`,
        tables: {
          [pasteFormula]: pastePreview,
        },
        activateImmediately,
      });
      const brandName = brands.find((b) => b.id === targetBrandId)?.name || targetBrandId;
      setFeedback({
        type: 'success',
        text: activateImmediately
          ? `Formula ${FORMULA_META[pasteFormula].label} aggiornata per ${brandName} (${cleanPeriod}, ${pastePreview.rows.length} righe) e pubblicata per tutti i venditori.`
          : `Formula ${FORMULA_META[pasteFormula].label} salvata in archivio per ${brandName} (${cleanPeriod}, ${pastePreview.rows.length} righe) senza modificare il listino operativo.`,
      });
      setPasteRawText('');
      setPastePreview(null);
      onSelectBrand(targetBrandId);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Errore nel salvataggio.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleActivateSavedPeriod = async (period: BrandPeriodSummary) => {
    if (!targetBrandId) return;
    setBusy(true);
    setFeedback(null);
    try {
      const res = await activateBrandPeriod(targetBrandId, period.id);
      const brandName = brands.find((b) => b.id === targetBrandId)?.name || targetBrandId;
      setConfirmActivatePeriodId(null);
      setFeedback({
        type: 'success',
        text: `Listino ${brandName} — "${res.periodLabel}" ora è ATTIVO per tutti i venditori (Lineare ${res.rowCounts.L}, VGF ${res.rowCounts.V}, Flex ${res.rowCounts.D}, Leasing ${res.rowCounts.E}). I listini precedenti restano salvati in archivio e ai venditori è stata inviata la notifica di ricarica pagina.`,
      });
      onSelectBrand(targetBrandId);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Errore durante l’attivazione del listino.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteSavedPeriod = async (period: BrandPeriodSummary) => {
    if (!targetBrandId) return;
    setBusy(true);
    setFeedback(null);
    try {
      await deleteBrandPeriod(targetBrandId, period.id);
      setConfirmDeletePeriodId(null);
      if (previewPeriodId === period.id) {
        setPreviewPeriodId(null);
        setPreviewTables({});
      }
      setFeedback({
        type: 'success',
        text: `Listino archiviato "${period.periodLabel}" eliminato definitivamente.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Errore durante l’eliminazione del periodo.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePreviewPeriod = async (
    period: BrandPeriodSummary & { isActive: boolean; isVirtualLive?: boolean }
  ) => {
    if (!targetBrandId) return;
    if (previewPeriodId === period.id) {
      setPreviewPeriodId(null);
      setPreviewTables({});
      return;
    }
    setPreviewLoading(true);
    setPreviewPeriodId(period.id);
    setPreviewPeriodLabel(period.periodLabel);
    setFeedback(null);
    try {
      let loaded: Partial<Record<FormulaCode, FinancingTableDoc>> = {};
      if (period.isActive && targetBrandId === initialBrandId && Object.keys(currentBrandTables).length > 0) {
        loaded = currentBrandTables;
      } else {
        loaded = await fetchBrandPeriodTables(targetBrandId, period.id);
      }
      setPreviewTables(loaded);
      const firstFormula = FORMULA_ORDER.find((code) => (loaded[code]?.rows?.length ?? 0) > 0) || 'L';
      setPreviewFormula(firstFormula);
    } catch (err) {
      setPreviewPeriodId(null);
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Impossibile caricare l’anteprima del periodo.',
      });
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleExportSavedPeriod = async (
    period: BrandPeriodSummary & { isActive: boolean; isVirtualLive?: boolean }
  ) => {
    if (!targetBrandId) return;
    const brandName = selectedBrand?.name || targetBrandId;
    try {
      let tables: Partial<Record<FormulaCode, FinancingTableDoc>> = {};
      if (period.isActive && targetBrandId === initialBrandId && Object.keys(currentBrandTables).length > 0) {
        tables = currentBrandTables;
      } else {
        tables = await fetchBrandPeriodTables(targetBrandId, period.id);
      }
      exportBrandToExcel(brandName, period.periodLabel, tables);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Impossibile esportare il file Excel del periodo.',
      });
    }
  };

  const handleCreateBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBrandName.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const baseSlug = slugifyBrandId(newBrandName);
      const prefixedId =
        activeCompany === 'nuova-4m'
          ? baseSlug.startsWith('4m-')
            ? baseSlug
            : `4m-${baseSlug}`
          : undefined;
      const newId = await upsertBrand({
        id: prefixedId,
        name: newBrandName,
        accentColor: newBrandColor,
        periodLabel: newBrandPeriod,
        sortOrder: newBrandSort,
      });
      setFeedback({
        type: 'success',
        text: `Brand ${newBrandName.toUpperCase()} salvato per ${DEALERSHIP_COMPANIES[activeCompany].name}. Ora puoi caricare il file Excel mensile.`,
      });
      setNewBrandName('');
      setNewBrandSort(brands.length + 1);
      setTargetBrandId(newId);
      onSelectBrand(newId);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Errore nella creazione del brand.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSeedFiat = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await seedFiatNovember2026();
      setFeedback({
        type: 'success',
        text: 'Listino completo FIAT Novembre 2026 caricato sul cloud (1.025 righe su Lineare, VGF, Flex e Leasing).',
      });
      setTargetBrandId('fiat');
      onSelectBrand('fiat');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Errore durante il caricamento FIAT.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSeedUsed = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      await seedUsedNovember2026();
      setFeedback({
        type: 'success',
        text: 'Listini completi Veicoli d’Occasione Novembre 2026 (Formula Standard + Formula Promo Palmucci) salvati sul cloud.',
      });
      setTargetBrandId(USED_BRAND_IDS.PROMO);
      onSelectBrand(USED_BRAND_IDS.PROMO);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Errore durante il caricamento listini Usato.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteBrand = async (brand: BrandDoc) => {
    setBusy(true);
    setFeedback(null);
    try {
      await deleteBrandAndTables(brand.id);
      setFeedback({ type: 'success', text: `Brand ${brand.name} rimosso dal portale.` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Errore durante l’eliminazione del brand.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await saveDealershipSettings({
        dealershipName: settingsForm.dealershipName,
        stellantisUrl: settingsForm.stellantisUrl,
        deutscheBankUrl: settingsForm.deutscheBankUrl,
        insideaUrl: settingsForm.insideaUrl,
        avveraUrl: settingsForm.avveraUrl || '',
        insuranceDriveUrl: settingsForm.insuranceDriveUrl,
      });
      setFeedback({ type: 'success', text: 'Impostazioni e collegamenti quotatori salvati.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Errore nel salvataggio impostazioni.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExportTemplate = () => {
    const targetBrand = brands.find((b) => b.id === targetBrandId);
    const label = targetBrand?.name || 'BRAND';
    const period = periodLabel || 'LISTINO';
    const exportTables = targetBrandId === initialBrandId ? currentBrandTables : {};
    exportBrandToExcel(label, period, exportTables);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200/90 rounded-xl shadow-[0_1px_3px_rgba(11,31,66,0.06)] p-6 sm:p-7">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200/90">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-700 mb-1">
              <ShieldCheck className="w-4 h-4" />
              <span>Assistente Vendite · {currentUserEmail}</span>
            </div>
            <h1 className="font-display text-2xl font-extrabold text-[#0B1F42] tracking-tight">
              Caricamento Listini
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Seleziona un brand per caricare un nuovo listino mensile o un aggiornamento
              inframensile (es. Gennaio 2027, Update Gennaio 2027) e cambiarlo anche per un singolo
              brand senza sostituire i listini precedenti.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 self-start md:self-auto shrink-0">
            {targetBrandId && (
              <button
                type="button"
                onClick={() => onDoneNavigateToWorkspace(targetBrandId)}
                className="px-4 py-2 bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                Torna ai listini
              </button>
            )}
          </div>
        </div>

        {/* Dealership Selector Bar */}
        <div className="mt-5 p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Concessionaria in gestione
            </div>
            <div className="font-display font-extrabold text-sm text-[#0B1F42]">
              {DEALERSHIP_COMPANIES[activeCompany].name}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {DEALERSHIP_COMPANY_ORDER.map((companyId) => {
              const meta = DEALERSHIP_COMPANIES[companyId];
              const isSelected = activeCompany === companyId;
              return (
                <button
                  key={companyId}
                  type="button"
                  onClick={() => {
                    onSelectCompany(companyId);
                    setParsedSheets([]);
                    setUploadedFileName('');
                    setFeedback(null);
                  }}
                  className={`inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-white border-[#0B1F42] ring-1 ring-[#0B1F42] shadow-xs'
                      : 'bg-white/70 border-slate-200 hover:border-slate-400 opacity-80 hover:opacity-100'
                  }`}
                >
                  <DealershipCompanyLogo companyId={companyId} size="sm" />
                  <span className="font-display font-bold text-xs text-[#0B1F42] whitespace-nowrap">
                    {meta.shortName}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sub-navigation */}
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg mt-5 w-full sm:w-fit">
          <button
            type="button"
            onClick={() => {
              setActiveTab('import');
              setFeedback(null);
            }}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
              activeTab === 'import'
                ? 'bg-white text-[#0B1F42] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Caricamento Listini
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('brands');
              setFeedback(null);
            }}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
              activeTab === 'brands'
                ? 'bg-white text-[#0B1F42] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            Brand ({brands.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('settings');
              setFeedback(null);
            }}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
              activeTab === 'settings'
                ? 'bg-white text-[#0B1F42] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            Quotatori &amp; Accessi
          </button>
        </div>

        {feedback && (
          <div
            className={`mt-5 p-3.5 rounded-lg border text-xs leading-relaxed flex items-start gap-2.5 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
            )}
            <span className="font-medium">{feedback.text}</span>
          </div>
        )}

        {/* TAB 1: MONTHLY EXCEL IMPORT */}
        {activeTab === 'import' && (
          <div className="mt-6 space-y-6">
            {brands.length === 0 ? (
              <div className="p-8 text-center border border-dashed border-slate-300 rounded-xl bg-[#F8FAFC]">
                <p className="text-sm font-semibold text-[#0B1F42]">
                  Nessun brand ancora configurato sul cloud.
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Carica subito il listino FIAT Novembre 2026 oppure crea un nuovo brand.
                </p>
                <div className="mt-4 flex flex-wrap justify-center gap-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSeedFiat}
                    className="px-4 py-2 bg-[#B00014] hover:bg-[#930011] text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Carica FIAT Novembre 2026 (1.025 righe)
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('brands')}
                    className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Crea nuovo brand
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* 1. SELEZIONE BRAND (singolo brand per caricamento mensile o inframensile) */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-xs font-extrabold uppercase tracking-wider text-[#0B1F42]">
                      1. Scegli il Brand
                    </h2>
                    <span className="text-[11px] text-slate-500">
                      Clicca un brand per caricare un nuovo listino o cambiare quello attivo solo per quel marchio
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5">
                    {brands.map((b) => {
                      const isSelected = b.id === targetBrandId;
                      const savedCount = Array.isArray(b.savedPeriods) ? b.savedPeriods.length : 0;
                      const liveRows =
                        (b.rowCounts?.L ?? 0) +
                        (b.rowCounts?.V ?? 0) +
                        (b.rowCounts?.D ?? 0) +
                        (b.rowCounts?.E ?? 0);
                      const countBadge = Math.max(savedCount, liveRows > 0 ? 1 : 0);

                      return (
                        <button
                          key={b.id}
                          type="button"
                          onClick={() => {
                            setTargetBrandId(b.id);
                            onSelectBrand(b.id);
                            setParsedSheets([]);
                            setUploadedFileName('');
                            setFeedback(null);
                          }}
                          className={`text-left p-3 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                            isSelected
                              ? 'bg-[#0B1F42]/[0.04] border-[#0B1F42] ring-2 ring-[#0B1F42]/20 shadow-xs'
                              : 'bg-white border-slate-200 hover:border-slate-400 hover:bg-slate-50/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <BrandLogo
                              brandId={b.id}
                              brandName={b.name}
                              accentColor={b.accentColor}
                              size="sm"
                            />
                            {countBadge > 0 && (
                              <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600 shrink-0">
                                {countBadge} {countBadge === 1 ? 'listino' : 'listini'}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-display font-extrabold text-xs text-[#0B1F42] truncate">
                              {b.name}
                            </div>
                            <div className="text-[11px] font-semibold text-emerald-800 truncate mt-0.5">
                              Attivo: {b.periodLabel}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. UNICO CAMPO CARICAMENTO LISTINI PER IL BRAND SELEZIONATO */}
                {selectedBrand && (
                  <div className="border border-slate-200 rounded-xl bg-white overflow-hidden shadow-xs">
                    <div className="px-4 py-3.5 bg-[#0B1F42] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="bg-white rounded-lg p-1 shrink-0">
                          <BrandLogo
                            brandId={selectedBrand.id}
                            brandName={selectedBrand.name}
                            accentColor={selectedBrand.accentColor}
                            size="sm"
                          />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-display font-extrabold text-sm sm:text-base tracking-tight truncate">
                            Caricamento Listini · {selectedBrand.name}
                          </h3>
                          <div className="text-[11px] text-emerald-300 font-semibold mt-0.5">
                            Listino attivo ora ai venditori: {selectedBrand.periodLabel}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={handleExportTemplate}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Template (.xlsx)
                      </button>
                    </div>

                    <div className="p-4 sm:p-5 space-y-4 bg-[#F8FAFC] border-b border-slate-200">
                      <div>
                        <label className="block text-xs font-extrabold uppercase tracking-wider text-[#0B1F42] mb-1.5">
                          Caricamento Listini — Nome del nuovo listino per {selectedBrand.name}
                        </label>
                        <div className="relative max-w-xl">
                          <input
                            type="text"
                            value={periodLabel}
                            onChange={(e) => setPeriodLabel(e.target.value)}
                            maxLength={60}
                            placeholder="Es. Gennaio 2027 oppure Update Gennaio 2027"
                            className="w-full px-3.5 py-2.5 pr-9 text-sm font-semibold bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0B1F42] focus:ring-2 focus:ring-[#0B1F42]/15"
                          />
                          {periodLabel && (
                            <button
                              type="button"
                              onClick={() => setPeriodLabel('')}
                              title="Pulisci nome"
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        <div className="mt-2 text-[11px]">
                          {!periodLabel.trim() ? (
                            <span className="text-slate-600">
                              Puoi caricare un nuovo mese oppure un aggiornamento a metà mese (es.{' '}
                              <strong>Gennaio 2027</strong>, <strong>Update Gennaio 2027</strong>,{' '}
                              <strong>Update 15 Gennaio 2027</strong>). I listini precedenti di{' '}
                              <strong>{selectedBrand.name}</strong> non vengono mai cancellati.
                            </span>
                          ) : typedMatchesExistingPeriod ? (
                            <span className="text-amber-900 font-semibold flex items-center gap-1.5">
                              <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                              Esiste già &ldquo;{typedMatchesExistingPeriod.periodLabel}&rdquo; per{' '}
                              {selectedBrand.name}: se vuoi tenere il vecchio listino intatto e
                              aggiungere un aggiornamento, usa un nome nuovo (es. Update{' '}
                              {typedMatchesExistingPeriod.periodLabel}).
                            </span>
                          ) : (
                            <span className="text-emerald-800 font-semibold flex items-center gap-1.5">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                              Nuovo listino &ldquo;{periodLabel.trim()}&rdquo; per{' '}
                              {selectedBrand.name}: verrà salvato senza sostituire &ldquo;
                              {selectedBrand.periodLabel}&rdquo; né gli altri listini in archivio.
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Caricamento File Excel o Incolla da Excel direttamente dentro il riquadro Caricamento Listini */}
                    <div className="p-4 sm:p-5 space-y-5 bg-white">
                      <div className="flex items-center gap-5 border-b border-slate-200">
                        <button
                          type="button"
                          onClick={() => setImportMode('excel')}
                          className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                            importMode === 'excel'
                              ? 'border-[#B00014] text-[#B00014]'
                              : 'border-transparent text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Carica File Excel (.xlsx / .xls / .csv)
                        </button>
                        <button
                          type="button"
                          onClick={() => setImportMode('paste')}
                          className={`pb-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                            importMode === 'paste'
                              ? 'border-[#B00014] text-[#B00014]'
                              : 'border-transparent text-slate-500 hover:text-slate-900'
                          }`}
                        >
                          <ClipboardPaste className="w-3.5 h-3.5" />
                          Incolla direttamente da Excel (singola formula)
                        </button>
                      </div>

                      {importMode === 'excel' ? (
                        <div className="space-y-5">
                          <label
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                              e.preventDefault();
                              const file = e.dataTransfer.files?.[0] ?? null;
                              void handleFileChange(file);
                            }}
                            className="block border-2 border-dashed border-slate-300 hover:border-[#0B1F42] rounded-xl p-7 text-center bg-[#F8FAFC] cursor-pointer transition-colors"
                          >
                            <input
                              type="file"
                              accept=".xlsx,.xls,.csv"
                              className="sr-only"
                              onChange={(e) => {
                                const file = e.target.files?.[0] ?? null;
                                void handleFileChange(file);
                                e.target.value = '';
                              }}
                            />
                            <FileSpreadsheet className="w-9 h-9 text-[#0B1F42]/70 mx-auto mb-2.5" />
                            <p className="font-display font-bold text-sm text-[#0B1F42]">
                              Trascina qui il file Excel di {selectedBrand.name} oppure clicca per selezionarlo
                            </p>
                            <p className="text-xs text-slate-500 mt-1 max-w-lg mx-auto">
                              Supporta <span className="font-mono">.xlsx</span>,{' '}
                              <span className="font-mono">.xls</span> e{' '}
                              <span className="font-mono">.csv</span>. I fogli chiamati{' '}
                              <strong>LINEARE</strong>, <strong>VGF / VALORE</strong>,{' '}
                              <strong>FLEX / STEPS</strong> e <strong>LEASING</strong> vengono
                              associati automaticamente.
                            </p>
                          </label>

                          {parsedSheets.length > 0 && (
                            <div className="space-y-4">
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                  <h4 className="font-display font-bold text-sm text-[#0B1F42]">
                                    Anteprima fogli rilevati · {uploadedFileName}
                                  </h4>
                                  <p className="text-xs text-slate-500">
                                    Verifica l’associazione tra ciascun foglio e la formula sul portale.
                                  </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handlePublishExcel(false)}
                                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0B1F42] hover:bg-[#132E5E] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    <Archive className="w-3.5 h-3.5" />
                                    {busy ? 'Salvataggio...' : 'Salva in Archivio (Non ancora attivo)'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handlePublishExcel(true)}
                                    className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#B00014] hover:bg-[#930011] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    <Upload className="w-3.5 h-3.5" />
                                    {busy
                                      ? 'Pubblicazione...'
                                      : `Pubblica e Attiva Subito per ${selectedBrand.name}`}
                                  </button>
                                </div>
                              </div>

                              <div className="space-y-3">
                                {parsedSheets.map((sheet, idx) => (
                                  <div
                                    key={`${sheet.sheetName}-${idx}`}
                                    className="border border-slate-200 rounded-xl p-4 bg-white"
                                  >
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                                      <div>
                                        <span className="font-display font-bold text-sm text-[#0B1F42]">
                                          Foglio: {sheet.sheetName}
                                        </span>
                                        <span className="text-xs text-slate-500 ml-3 tabular-nums">
                                          {sheet.rows.length} righe · {sheet.headers.length} colonne
                                        </span>
                                      </div>

                                      <div className="flex items-center gap-2">
                                        <label className="text-xs font-medium text-slate-600 whitespace-nowrap">
                                          Destinazione:
                                        </label>
                                        <select
                                          value={sheetMappings[idx] ?? ''}
                                          onChange={(e) =>
                                            setSheetMappings((prev) => ({
                                              ...prev,
                                              [idx]: e.target.value as FormulaCode | '',
                                            }))
                                          }
                                          className="px-2.5 py-1.5 text-xs font-semibold bg-[#F8FAFC] border border-slate-300 rounded-md text-slate-900"
                                        >
                                          <option value="">-- Ignora questo foglio --</option>
                                          {FORMULA_ORDER.map((code) => (
                                            <option key={code} value={code}>
                                              {FORMULA_META[code].label}
                                            </option>
                                          ))}
                                        </select>
                                      </div>
                                    </div>

                                    {sheet.rows.length > 0 && (
                                      <div className="mt-3 overflow-x-auto">
                                        <table className="w-full text-[11px] border-collapse">
                                          <thead>
                                            <tr className="bg-slate-100 text-slate-700">
                                              {sheet.headers.slice(0, 8).map((h, i) => (
                                                <th
                                                  key={i}
                                                  className="py-1.5 px-2 text-left font-semibold whitespace-nowrap border-b border-slate-200"
                                                >
                                                  {h}
                                                </th>
                                              ))}
                                              {sheet.headers.length > 8 && (
                                                <th className="py-1.5 px-2 text-left text-slate-400 border-b border-slate-200">
                                                  +{sheet.headers.length - 8} colonne
                                                </th>
                                              )}
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-slate-100">
                                            {sheet.rows.slice(0, 3).map((r, rIdx) => (
                                              <tr key={rIdx}>
                                                {sheet.headers.slice(0, 8).map((_, cIdx) => (
                                                  <td
                                                    key={cIdx}
                                                    className="py-1.5 px-2 text-slate-700 whitespace-nowrap"
                                                  >
                                                    {r[String(cIdx)] || '-'}
                                                  </td>
                                                ))}
                                                {sheet.headers.length > 8 && (
                                                  <td className="py-1.5 px-2 text-slate-400">…</td>
                                                )}
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-4">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-xs font-semibold text-[#0B1F42] mb-1.5">
                                Formula di destinazione
                              </label>
                              <select
                                value={pasteFormula}
                                onChange={(e) => setPasteFormula(e.target.value as FormulaCode)}
                                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900"
                              >
                                {FORMULA_ORDER.map((code) => (
                                  <option key={code} value={code}>
                                    {FORMULA_META[code].label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div>
                            <label className="block text-xs font-semibold text-[#0B1F42] mb-1.5">
                              Copia le celle da Excel (inclusa riga intestazione) e incollale qui
                            </label>
                            <textarea
                              rows={7}
                              value={pasteRawText}
                              onChange={(e) => {
                                setPasteRawText(e.target.value);
                                setPastePreview(null);
                              }}
                              placeholder="MODELLO	RANGE	TIPO	DURATA	FINANZIARIA	..."
                              className="w-full p-3 font-mono text-xs bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-[#0B1F42]"
                            />
                          </div>

                          <div className="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              onClick={handleAnalyzePaste}
                              className="px-4 py-2 bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-semibold rounded-lg cursor-pointer"
                            >
                              Verifica dati incollati
                            </button>

                            {pastePreview && (
                              <>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handlePublishPaste(false)}
                                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0B1F42] hover:bg-[#132E5E] disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer"
                                >
                                  <Archive className="w-3.5 h-3.5" />
                                  {busy
                                    ? 'Salvataggio...'
                                    : `Salva in Archivio (${pastePreview.rows.length} righe)`}
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handlePublishPaste(true)}
                                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#B00014] hover:bg-[#930011] disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer"
                                >
                                  <Upload className="w-3.5 h-3.5" />
                                  {busy
                                    ? 'Salvataggio...'
                                    : `Pubblica e Attiva Subito (${FORMULA_META[pasteFormula].shortLabel})`}
                                </button>
                              </>
                            )}
                          </div>

                          {pastePreview && (
                            <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                              Rilevate <strong>{pastePreview.rows.length}</strong> righe valide e{' '}
                              <strong>{pastePreview.headers.length}</strong> colonne (
                              {pastePreview.headers.slice(0, 5).join(', ')}
                              {pastePreview.headers.length > 5 ? '…' : ''}).
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* 3. STORICO LISTINI SALVATI DEL SINGOLO BRAND (cambio rapido senza perdere i vecchi) */}
                {selectedBrand && brandPeriods.length > 0 && (
                  <div className="border border-slate-200 rounded-xl bg-white overflow-hidden">
                    <div className="px-4 py-3 bg-[#F8FAFC] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-[#0B1F42]" />
                        <h3 className="font-display font-bold text-xs uppercase tracking-wider text-[#0B1F42]">
                          Listini Salvati · {selectedBrand.name}
                        </h3>
                        <span className="font-mono text-[11px] font-bold text-slate-500">
                          ({brandPeriods.length} {brandPeriods.length === 1 ? 'listino' : 'listini'})
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-500">
                        Puoi attivare qualsiasi listino per <strong>{selectedBrand.name}</strong> in qualsiasi momento
                      </span>
                    </div>

                    <div className="divide-y divide-slate-200">
                      {brandPeriods.map((period) => {
                        const isConfirmingActivate = confirmActivatePeriodId === period.id;
                        const isConfirmingDelete = confirmDeletePeriodId === period.id;
                        const isPreviewing = previewPeriodId === period.id;
                        const totalRows =
                          (period.rowCounts?.L ?? 0) +
                          (period.rowCounts?.V ?? 0) +
                          (period.rowCounts?.D ?? 0) +
                          (period.rowCounts?.E ?? 0);
                        const updatedLabel = period.updatedAtIso
                          ? new Date(period.updatedAtIso).toLocaleDateString('it-IT', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                            })
                          : '';

                        return (
                          <div key={period.id} className="p-3.5 sm:px-4 space-y-3">
                            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-display font-extrabold text-sm text-[#0B1F42]">
                                    {period.periodLabel}
                                  </span>
                                  {period.isActive ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-extrabold uppercase tracking-wider text-emerald-800">
                                      <CheckCircle2 className="w-3 h-3" />
                                      Attivo ai venditori
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-[10px] font-extrabold uppercase tracking-wider text-amber-900">
                                      <Archive className="w-3 h-3" />
                                      In archivio · Pronto
                                    </span>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 font-mono tabular-nums">
                                  <span>
                                    Tot. <strong className="text-slate-900">{totalRows}</strong> righe
                                  </span>
                                  <span>L: {period.rowCounts?.L ?? 0}</span>
                                  <span>VGF: {period.rowCounts?.V ?? 0}</span>
                                  <span>Flex: {period.rowCounts?.D ?? 0}</span>
                                  <span>Leasing: {period.rowCounts?.E ?? 0}</span>
                                  {period.sourceFileName && (
                                    <span className="font-sans text-slate-400 truncate max-w-[240px]">
                                      · {period.sourceFileName}
                                    </span>
                                  )}
                                  {updatedLabel && (
                                    <span className="font-sans text-slate-400">
                                      · Agg. {updatedLabel}
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleTogglePreviewPeriod(period)}
                                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                                    isPreviewing
                                      ? 'bg-[#0B1F42] text-white border-[#0B1F42]'
                                      : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-300'
                                  }`}
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  {isPreviewing ? 'Chiudi Anteprima' : 'Anteprima'}
                                </button>

                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleExportSavedPeriod(period)}
                                  title="Scarica Excel di questo listino"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-semibold transition-colors cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  Excel
                                </button>

                                {!period.isActive && (
                                  <>
                                    {isConfirmingActivate ? (
                                      <div className="inline-flex items-center gap-1.5 bg-emerald-50 border border-emerald-300 rounded-lg px-2 py-1">
                                        <span className="text-[11px] font-bold text-emerald-900">
                                          Attivare?
                                        </span>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => void handleActivateSavedPeriod(period)}
                                          className="px-2 py-1 rounded bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer"
                                        >
                                          Sì, Attiva
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => setConfirmActivatePeriodId(null)}
                                          className="px-2 py-1 rounded bg-white border border-slate-300 text-slate-700 text-[11px] font-semibold cursor-pointer"
                                        >
                                          Annulla
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => {
                                          setConfirmDeletePeriodId(null);
                                          setConfirmActivatePeriodId(period.id);
                                        }}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-[11px] font-bold transition-colors cursor-pointer"
                                      >
                                        <Play className="w-3 h-3" />
                                        Attiva per {selectedBrand.name}
                                      </button>
                                    )}

                                    {isConfirmingDelete ? (
                                      <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2 py-1">
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => void handleDeleteSavedPeriod(period)}
                                          className="px-2 py-1 rounded bg-[#B00014] hover:bg-[#930011] text-white text-[11px] font-bold cursor-pointer"
                                        >
                                          Conferma Elimina
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() => setConfirmDeletePeriodId(null)}
                                          className="p-1 text-slate-500 hover:text-slate-800 cursor-pointer"
                                          title="Annulla"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => {
                                          setConfirmActivatePeriodId(null);
                                          setConfirmDeletePeriodId(period.id);
                                        }}
                                        title={`Elimina ${period.periodLabel}`}
                                        className="p-1.5 text-slate-400 hover:text-[#B00014] rounded-lg border border-transparent hover:border-red-200 hover:bg-red-50 transition-colors cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>

                            {isPreviewing && (
                              <div className="rounded-lg border border-slate-200 bg-[#F8FAFC] p-3 space-y-2.5">
                                {previewLoading ? (
                                  <div className="text-xs text-slate-500 py-3 text-center">
                                    Caricamento anteprima {previewPeriodLabel}...
                                  </div>
                                ) : (
                                  <>
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        {FORMULA_ORDER.map((code) => {
                                          const tbl = previewTables[code];
                                          const count = tbl?.rows?.length ?? 0;
                                          return (
                                            <button
                                              key={code}
                                              type="button"
                                              onClick={() => setPreviewFormula(code)}
                                              className={`px-2.5 py-1 rounded-md text-[11px] font-semibold cursor-pointer border transition-colors ${
                                                previewFormula === code
                                                  ? 'bg-[#0B1F42] text-white border-[#0B1F42]'
                                                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                                              }`}
                                            >
                                              {FORMULA_META[code].shortLabel} ({count})
                                            </button>
                                          );
                                        })}
                                      </div>
                                      <span className="text-[11px] text-slate-500">
                                        Prime 6 righe di anteprima
                                      </span>
                                    </div>

                                    {previewTables[previewFormula] &&
                                    previewTables[previewFormula]!.rows.length > 0 ? (
                                      <div className="overflow-x-auto bg-white border border-slate-200 rounded-lg">
                                        <table className="w-full text-[11px] border-collapse">
                                          <thead>
                                            <tr className="bg-slate-100 text-slate-700">
                                              {previewTables[previewFormula]!.headers
                                                .slice(0, 8)
                                                .map((h, i) => (
                                                  <th
                                                    key={i}
                                                    className="py-1.5 px-2 text-left font-semibold whitespace-nowrap border-b border-slate-200"
                                                  >
                                                    {h}
                                                  </th>
                                                ))}
                                              {previewTables[previewFormula]!.headers.length > 8 && (
                                                <th className="py-1.5 px-2 text-left text-slate-400 border-b border-slate-200">
                                                  +{previewTables[previewFormula]!.headers.length - 8}
                                                </th>
                                              )}
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-slate-100">
                                            {previewTables[previewFormula]!.rows
                                              .slice(0, 6)
                                              .map((r, rIdx) => (
                                                <tr key={rIdx}>
                                                  {previewTables[previewFormula]!.headers
                                                    .slice(0, 8)
                                                    .map((_, cIdx) => (
                                                      <td
                                                        key={cIdx}
                                                        className="py-1.5 px-2 text-slate-700 whitespace-nowrap"
                                                      >
                                                        {r[String(cIdx)] || '-'}
                                                      </td>
                                                    ))}
                                                  {previewTables[previewFormula]!.headers.length >
                                                    8 && (
                                                    <td className="py-1.5 px-2 text-slate-400">
                                                      …
                                                    </td>
                                                  )}
                                                </tr>
                                              ))}
                                          </tbody>
                                        </table>
                                      </div>
                                    ) : (
                                      <div className="text-xs text-slate-500 py-2">
                                        Nessuna riga presente per {FORMULA_META[previewFormula].label} in questo listino.
                                      </div>
                                    )}
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB 2: BRAND MANAGEMENT WITH OFFICIAL LOGOS */}
        {activeTab === 'brands' && (
          <div className="mt-6 space-y-6">
            <div className="p-5 rounded-xl border border-slate-200 bg-[#F8FAFC]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div>
                  <h3 className="font-display font-bold text-sm text-[#0B1F42]">
                    Aggiungi Brand · {DEALERSHIP_COMPANIES[activeCompany].name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Seleziona un marchio ufficiale per precompilare logo e colore, poi salva.
                  </p>
                </div>
                {activeCompany === 'palmucci' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSeedFiat}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Ripristina FIAT Novembre 2026
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSeedUsed}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Ripristina Usato Novembre 2026
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5 mb-5">
                {(activeCompany === 'nuova-4m' ? NUOVA_4M_BRAND_PRESETS : BRAND_PRESETS).map(
                  (preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setNewBrandName(preset.name);
                        setNewBrandColor(preset.accentColor);
                      }}
                      className={`p-2 bg-white hover:border-[#0B1F42] border rounded-lg cursor-pointer flex items-center justify-center transition-colors ${
                        newBrandName.toUpperCase() === preset.name
                          ? 'border-[#B00014] ring-1 ring-[#B00014]'
                          : 'border-slate-200'
                      }`}
                      title={preset.name}
                    >
                      <BrandLogo
                        brandId={preset.id}
                        brandName={preset.name}
                        accentColor={preset.accentColor}
                        size="sm"
                      />
                    </button>
                  )
                )}
              </div>

              <form
                onSubmit={handleCreateBrand}
                className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
              >
                <div className="sm:col-span-4">
                  <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                    Nome Brand
                  </label>
                  <input
                    type="text"
                    required
                    value={newBrandName}
                    onChange={(e) => setNewBrandName(e.target.value)}
                    placeholder="Es. JEEP, ALFA ROMEO..."
                    maxLength={60}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                    Periodo iniziale
                  </label>
                  <input
                    type="text"
                    required
                    value={newBrandPeriod}
                    onChange={(e) => setNewBrandPeriod(e.target.value)}
                    placeholder="Novembre 2026"
                    maxLength={60}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#0B1F42] mb-1">Colore</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={newBrandColor}
                      onChange={(e) => setNewBrandColor(e.target.value)}
                      className="w-10 h-9 p-0.5 bg-white border border-slate-300 rounded cursor-pointer"
                    />
                    <span className="font-mono text-xs text-slate-600">{newBrandColor}</span>
                  </div>
                </div>
                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full py-2 px-4 bg-[#B00014] hover:bg-[#930011] disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Salva Brand
                  </button>
                </div>
              </form>
            </div>

            {/* Existing Brands Table */}
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs border-collapse text-left">
                <thead>
                  <tr className="bg-[#0B1F42] text-slate-50">
                    <th className="py-2.5 px-3.5 font-semibold">Brand</th>
                    <th className="py-2.5 px-3 font-semibold">Periodo Attivo</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Lineare</th>
                    <th className="py-2.5 px-3 font-semibold text-right">VGF</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Flex</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Leasing</th>
                    <th className="py-2.5 px-3.5 font-semibold text-right">Azioni</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {brands.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3.5">
                        <BrandLogo
                          brandId={b.id}
                          brandName={b.name}
                          accentColor={b.accentColor}
                          size="sm"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 font-medium">
                        <div>{b.periodLabel}</div>
                        {Array.isArray(b.savedPeriods) && b.savedPeriods.length > 1 && (
                          <div className="text-[10px] font-semibold text-amber-800 mt-0.5">
                            +{b.savedPeriods.length - 1}{' '}
                            {b.savedPeriods.length - 1 === 1 ? 'mese' : 'mesi'} in archivio
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {b.rowCounts?.L ?? 0}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {b.rowCounts?.V ?? 0}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {b.rowCounts?.D ?? 0}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {b.rowCounts?.E ?? 0}
                      </td>
                      <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setTargetBrandId(b.id);
                              onSelectBrand(b.id);
                              setActiveTab('import');
                            }}
                            className="px-2.5 py-1.5 bg-[#0B1F42] text-white rounded-md text-[11px] font-semibold hover:bg-[#132E5E] cursor-pointer"
                          >
                            Caricamento Listini
                          </button>
                          {!isUsedBrandId(b.id) && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleDeleteBrand(b)}
                              title={`Elimina ${b.name}`}
                              className="p-1.5 text-slate-400 hover:text-[#B00014] rounded cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {brands.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-500">
                        Nessun brand presente.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: SETTINGS & ACCESS */}
        {activeTab === 'settings' && (
          <div className="mt-6 space-y-8">
            <form onSubmit={handleSaveSettings} className="space-y-4 max-w-2xl">
              <h3 className="font-display font-bold text-sm text-[#0B1F42]">
                Collegamenti Quotatori Finanziarie
              </h3>

              <div>
                <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                  Ragione Sociale Concessionaria
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={settingsForm.dealershipName}
                  onChange={(e) =>
                    setSettingsForm((s) => ({ ...s, dealershipName: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                    Quotatore Stellantis F.S.
                  </label>
                  <input
                    type="url"
                    maxLength={300}
                    value={settingsForm.stellantisUrl}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, stellantisUrl: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                    Quotatore Deutsche Bank
                  </label>
                  <input
                    type="url"
                    maxLength={300}
                    value={settingsForm.deutscheBankUrl}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, deutscheBankUrl: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                    Quotatore Insidea
                  </label>
                  <input
                    type="url"
                    maxLength={300}
                    value={settingsForm.insideaUrl}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, insideaUrl: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#0B1F42] mb-1">
                    Quotatore Avvera
                  </label>
                  <input
                    type="url"
                    maxLength={300}
                    value={settingsForm.avveraUrl || ''}
                    onChange={(e) => setSettingsForm((s) => ({ ...s, avveraUrl: e.target.value }))}
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 bg-[#0B1F42] hover:bg-[#132E5E] disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Salva Collegamenti
              </button>
            </form>

            {isSuiteAdmin && onOpenUserManagement && (
              <div className="pt-6 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 max-w-2xl">
                <div>
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-[#0B1F42]" />
                    <h3 className="font-display font-bold text-sm text-[#0B1F42]">
                      Gestione Utenze, Ruoli e Permessi Excel
                    </h3>
                  </div>
                  <p className="text-xs text-slate-500 mt-1">
                    Tutti gli account, i ruoli aziendali e i permessi di caricamento Excel vengono
                    gestiti centralmente dalla sezione Utenze &amp; Ruoli della Suite Madre.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenUserManagement}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#0B1F42] hover:bg-[#132E5E] text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  Apri Gestione Utenze
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
