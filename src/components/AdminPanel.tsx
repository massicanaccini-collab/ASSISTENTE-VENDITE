import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  Cloud,
  CloudOff,
  Download,
  FileSpreadsheet,
  Link2,
  LogOut,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  BRAND_PRESETS,
  DEALERSHIP_ID,
  FORMULA_META,
  FORMULA_ORDER,
} from '../constants/packages';
import {
  deleteBrandAndTables,
  listTeamUsers,
  saveDealershipSettings,
  saveFormulaTables,
  seedFiatNovember2026,
  setTeamUserRole,
  slugifyBrandId,
  syncLocalStoreToCloud,
  upsertBrand,
} from '../services/firestoreService';
import {
  clearLocalStore,
  getBuiltinFiatBundle,
  hasLocalChanges,
  type LocalPortalStore,
} from '../services/localStore';
import type {
  BrandDoc,
  DealershipSettingsDoc,
  FinancingTableDoc,
  FormulaCode,
  ParsedSheetData,
  RowCounts,
  TableRowMap,
  UserProfileDoc,
} from '../types';
import { exportBrandToExcel, parseExcelFile, parsePastedTsv } from '../utils/excelParser';

type AdminTab = 'import' | 'brands' | 'settings';
type ImportSourceMode = 'excel' | 'paste';

interface AdminPanelProps {
  brands: BrandDoc[];
  initialBrandId: string;
  currentBrandTables: Partial<Record<FormulaCode, FinancingTableDoc>>;
  settings: DealershipSettingsDoc;
  isCloudAdmin: boolean;
  currentUserEmail: string;
  localStore: LocalPortalStore;
  onUpdateLocalStore: (updater: (prev: LocalPortalStore) => LocalPortalStore) => void;
  onOpenCloudAuth: () => void;
  onCloudSignOut: () => void;
  onSelectBrand: (brandId: string) => void;
  onDoneNavigateToWorkspace: (brandId: string) => void;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({
  brands,
  initialBrandId,
  currentBrandTables,
  settings,
  isCloudAdmin,
  currentUserEmail,
  localStore,
  onUpdateLocalStore,
  onOpenCloudAuth,
  onCloudSignOut,
  onSelectBrand,
  onDoneNavigateToWorkspace,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('import');
  const [importMode, setImportMode] = useState<ImportSourceMode>('excel');

  // Import state
  const [targetBrandId, setTargetBrandId] = useState<string>(initialBrandId || brands[0]?.id || '');
  const [periodLabel, setPeriodLabel] = useState<string>('Dicembre 2026');
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [parsedSheets, setParsedSheets] = useState<ParsedSheetData[]>([]);
  const [sheetMappings, setSheetMappings] = useState<Record<number, FormulaCode | ''>>({});

  // Paste TSV state
  const [pasteFormula, setPasteFormula] = useState<FormulaCode>('L');
  const [pasteRawText, setPasteRawText] = useState<string>('');
  const [pastePreview, setPastePreview] = useState<{ headers: string[]; rows: TableRowMap[] } | null>(
    null
  );

  // Brand management state
  const [newBrandName, setNewBrandName] = useState('');
  const [newBrandColor, setNewBrandColor] = useState('#B00014');
  const [newBrandPeriod, setNewBrandPeriod] = useState('Novembre 2026');
  const [newBrandSort, setNewBrandSort] = useState<number>(brands.length);

  // Settings & Team state
  const [settingsForm, setSettingsForm] = useState<DealershipSettingsDoc>(settings);
  const [teamUsers, setTeamUsers] = useState<UserProfileDoc[]>([]);
  const [loadingTeam, setLoadingTeam] = useState(false);

  // Feedback state
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const isBootstrappedAdmin =
    isCloudAdmin && currentUserEmail.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
  const pendingLocalSync = hasLocalChanges(localStore);

  useEffect(() => {
    if (initialBrandId && brands.some((b) => b.id === initialBrandId)) {
      setTargetBrandId(initialBrandId);
    } else if (!targetBrandId && brands.length > 0) {
      setTargetBrandId(brands[0].id);
    }
  }, [initialBrandId, brands, targetBrandId]);

  useEffect(() => {
    const selected = brands.find((b) => b.id === targetBrandId);
    if (selected?.periodLabel) {
      setPeriodLabel(selected.periodLabel);
    }
  }, [targetBrandId, brands]);

  useEffect(() => {
    setSettingsForm(settings);
  }, [settings]);

  useEffect(() => {
    if (activeTab === 'settings' && isBootstrappedAdmin) {
      setLoadingTeam(true);
      listTeamUsers()
        .then(setTeamUsers)
        .catch(() => {})
        .finally(() => setLoadingTeam(false));
    }
  }, [activeTab, isBootstrappedAdmin]);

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

  const applyTablesLocally = (
    brandId: string,
    nextPeriod: string,
    sourceFileName: string,
    tablesToSave: Partial<Record<FormulaCode, { headers: string[]; rows: TableRowMap[] }>>
  ): RowCounts => {
    const existingBrand = brands.find((b) => b.id === brandId);
    const nextCounts: RowCounts = {
      L: existingBrand?.rowCounts?.L ?? 0,
      V: existingBrand?.rowCounts?.V ?? 0,
      D: existingBrand?.rowCounts?.D ?? 0,
      E: existingBrand?.rowCounts?.E ?? 0,
    };

    const nextTableDocs: Partial<Record<FormulaCode, FinancingTableDoc>> = {};
    (Object.keys(tablesToSave) as FormulaCode[]).forEach((formula) => {
      const entry = tablesToSave[formula];
      if (!entry) return;
      nextCounts[formula] = entry.rows.length;
      nextTableDocs[formula] = {
        brandId,
        formula,
        dealershipId: DEALERSHIP_ID,
        periodLabel: nextPeriod,
        headers: entry.headers,
        rows: entry.rows,
        rowCount: entry.rows.length,
        sourceFileName,
        updatedBy: 'local',
      };
    });

    onUpdateLocalStore((prev) => ({
      ...prev,
      deletedBrandIds: prev.deletedBrandIds.filter((id) => id !== brandId),
      brands: {
        ...prev.brands,
        [brandId]: {
          id: brandId,
          name: existingBrand?.name || brandId.toUpperCase(),
          accentColor: existingBrand?.accentColor || '#B00014',
          periodLabel: nextPeriod,
          dealershipId: DEALERSHIP_ID,
          sortOrder: existingBrand?.sortOrder ?? brands.length,
          active: true,
          rowCounts: nextCounts,
          updatedBy: 'local',
        },
      },
      tables: {
        ...prev.tables,
        [brandId]: {
          ...(prev.tables[brandId] ?? {}),
          ...nextTableDocs,
        },
      },
    }));

    return nextCounts;
  };

  const handlePublishExcel = async () => {
    if (!targetBrandId) {
      setFeedback({ type: 'error', text: 'Seleziona o crea prima un brand.' });
      return;
    }

    const tablesToSave: Partial<Record<FormulaCode, { headers: string[]; rows: TableRowMap[] }>> = {};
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
      const brandName = brands.find((b) => b.id === targetBrandId)?.name || targetBrandId;
      let nextCounts: RowCounts;

      if (isCloudAdmin) {
        nextCounts = await saveFormulaTables({
          brandId: targetBrandId,
          periodLabel,
          sourceFileName: uploadedFileName || 'Importazione Excel',
          tables: tablesToSave,
        });
      } else {
        nextCounts = applyTablesLocally(
          targetBrandId,
          periodLabel,
          uploadedFileName || 'Importazione Excel',
          tablesToSave
        );
      }

      setFeedback({
        type: 'success',
        text: `Listino ${brandName} (${periodLabel}) salvato ${isCloudAdmin ? 'sul Cloud' : 'in modalità libera'} (${mappedCount} formule · Lineare ${nextCounts.L}, VGF ${nextCounts.V}, Flex ${nextCounts.D}, Leasing ${nextCounts.E}).`,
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

  const handlePublishPaste = async () => {
    if (!targetBrandId || !pastePreview) return;
    setBusy(true);
    setFeedback(null);
    try {
      const src = `Incolla Excel (${FORMULA_META[pasteFormula].shortLabel})`;
      if (isCloudAdmin) {
        await saveFormulaTables({
          brandId: targetBrandId,
          periodLabel,
          sourceFileName: src,
          tables: {
            [pasteFormula]: pastePreview,
          },
        });
      } else {
        applyTablesLocally(targetBrandId, periodLabel, src, { [pasteFormula]: pastePreview });
      }
      const brandName = brands.find((b) => b.id === targetBrandId)?.name || targetBrandId;
      setFeedback({
        type: 'success',
        text: `Formula ${FORMULA_META[pasteFormula].label} aggiornata per ${brandName} (${pastePreview.rows.length} righe).`,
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

  const handleCreateBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBrandName.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      let newId: string;
      if (isCloudAdmin) {
        newId = await upsertBrand({
          name: newBrandName,
          accentColor: newBrandColor,
          periodLabel: newBrandPeriod,
          sortOrder: newBrandSort,
        });
      } else {
        newId = slugifyBrandId(newBrandName);
        onUpdateLocalStore((prev) => ({
          ...prev,
          deletedBrandIds: prev.deletedBrandIds.filter((id) => id !== newId),
          brands: {
            ...prev.brands,
            [newId]: {
              id: newId,
              name: newBrandName.trim().toUpperCase().slice(0, 60),
              accentColor: newBrandColor,
              periodLabel: newBrandPeriod.trim().slice(0, 60) || 'Listino Attivo',
              dealershipId: DEALERSHIP_ID,
              sortOrder: newBrandSort,
              active: true,
              rowCounts: prev.brands[newId]?.rowCounts ?? { L: 0, V: 0, D: 0, E: 0 },
              updatedBy: 'local',
            },
          },
        }));
      }

      setFeedback({
        type: 'success',
        text: `Brand ${newBrandName.toUpperCase()} salvato. Ora puoi caricare il relativo file Excel mensile.`,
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
      if (isCloudAdmin) {
        await seedFiatNovember2026();
      } else {
        const builtin = getBuiltinFiatBundle();
        onUpdateLocalStore((prev) => ({
          ...prev,
          deletedBrandIds: prev.deletedBrandIds.filter((id) => id !== 'fiat'),
          brands: {
            ...prev.brands,
            fiat: builtin.brand,
          },
          tables: {
            ...prev.tables,
            fiat: builtin.tables,
          },
        }));
      }
      setFeedback({
        type: 'success',
        text: 'Listino completo FIAT Novembre 2026 caricato (1.025 righe su Lineare, VGF, Flex e Leasing).',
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

  const handleDeleteBrand = async (brand: BrandDoc) => {
    setBusy(true);
    setFeedback(null);
    try {
      if (isCloudAdmin) {
        await deleteBrandAndTables(brand.id);
      } else {
        onUpdateLocalStore((prev) => {
          const nextBrands = { ...prev.brands };
          delete nextBrands[brand.id];
          const nextTables = { ...prev.tables };
          delete nextTables[brand.id];
          return {
            ...prev,
            brands: nextBrands,
            tables: nextTables,
            deletedBrandIds: Array.from(new Set([...prev.deletedBrandIds, brand.id])),
          };
        });
      }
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
      const clean = {
        dealershipName: settingsForm.dealershipName,
        stellantisUrl: settingsForm.stellantisUrl,
        deutscheBankUrl: settingsForm.deutscheBankUrl,
        insideaUrl: settingsForm.insideaUrl,
        insuranceDriveUrl: settingsForm.insuranceDriveUrl,
      };
      if (isCloudAdmin) {
        await saveDealershipSettings(clean);
      } else {
        onUpdateLocalStore((prev) => ({
          ...prev,
          settings: clean,
        }));
      }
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

  const handleSyncLocalToCloud = async () => {
    if (!isCloudAdmin) return;
    setBusy(true);
    setFeedback(null);
    try {
      await syncLocalStoreToCloud(localStore);
      onUpdateLocalStore(() => clearLocalStore());
      setFeedback({
        type: 'success',
        text: 'Tutte le modifiche locali sono state sincronizzate sul Cloud e sono ora visibili a tutti i venditori.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Errore durante la sincronizzazione cloud.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleRole = async (target: UserProfileDoc) => {
    const makeManager = target.role !== 'manager';
    setBusy(true);
    setFeedback(null);
    try {
      await setTeamUserRole(target, makeManager);
      const updated = await listTeamUsers();
      setTeamUsers(updated);
      setFeedback({
        type: 'success',
        text: `${target.displayName} ora ha ruolo ${makeManager ? 'F&I Manager' : 'Venditore'}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Errore aggiornamento permessi.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleExportTemplate = () => {
    const targetBrand = brands.find((b) => b.id === targetBrandId);
    const label = targetBrand?.name || 'BRAND';
    const period = periodLabel || 'LISTINO';
    const exportTables =
      targetBrandId === initialBrandId ? currentBrandTables : {};
    exportBrandToExcel(label, period, exportTables);
  };

  return (
    <div className="space-y-6">
      {/* Header + Sub-tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
              Gestione F&amp;I · Importazione Excel e Brand
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Aggiorna i listini mensili caricando direttamente il tuo file Excel (.xlsx) oppure gestisci marchi, quotatori e utenti.
            </p>
          </div>

          {targetBrandId && (
            <button
              type="button"
              onClick={() => onDoneNavigateToWorkspace(targetBrandId)}
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap self-start md:self-auto"
            >
              Torna ai listini venditori
            </button>
          )}
        </div>

        {/* Optional Cloud Sync Bar (Portal works freely without login) */}
        <div className="mt-4 p-3.5 rounded-lg border border-slate-200 bg-[#F8FAFC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5 text-xs text-slate-700">
            {isCloudAdmin ? (
              <Cloud className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5 sm:mt-0" />
            ) : (
              <CloudOff className="w-4 h-4 text-slate-500 shrink-0 mt-0.5 sm:mt-0" />
            )}
            <span>
              {isCloudAdmin ? (
                <>
                  <strong>Sincronizzazione Cloud attiva</strong> ({currentUserEmail}) — ogni
                  caricamento Excel aggiorna istantaneamente il link condiviso per tutti i venditori.
                </>
              ) : (
                <>
                  <strong>Accesso libero attivo:</strong> puoi caricare file Excel e gestire i brand
                  su questo browser senza login. Per pubblicare i nuovi listini sul database cloud
                  per tutti i venditori, collega opzionalmente il profilo F&amp;I Manager.
                </>
              )}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isCloudAdmin && pendingLocalSync && (
              <button
                type="button"
                disabled={busy}
                onClick={handleSyncLocalToCloud}
                className="px-3 py-1.5 bg-[#B00014] hover:bg-[#930011] text-white text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap"
              >
                Sincronizza modifiche locali sul Cloud
              </button>
            )}
            {isCloudAdmin ? (
              <button
                type="button"
                onClick={onCloudSignOut}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                Disconnetti Cloud
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenCloudAuth}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 text-xs font-semibold rounded-md cursor-pointer whitespace-nowrap"
              >
                <Cloud className="w-3.5 h-3.5 text-[#B00014]" />
                Collega Cloud F&amp;I (opzionale)
              </button>
            )}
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
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            Importa Excel Mensile
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('brands');
              setFeedback(null);
            }}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
              activeTab === 'brands'
                ? 'bg-white text-slate-900 shadow-xs'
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
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            Quotatori &amp; Team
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
              <div className="p-8 text-center border border-dashed border-slate-300 rounded-lg bg-[#F8FAFC]">
                <p className="text-sm font-semibold text-slate-800">
                  Nessun brand ancora configurato nel database.
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Carica subito il listino FIAT Novembre 2026 dal tuo file allegato oppure crea un nuovo brand.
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
                {/* Brand & Period Selector */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end p-4 rounded-lg border border-slate-200 bg-[#F8FAFC]">
                  <div className="md:col-span-4">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Brand da aggiornare
                    </label>
                    <select
                      value={targetBrandId}
                      onChange={(e) => {
                        setTargetBrandId(e.target.value);
                        onSelectBrand(e.target.value);
                      }}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
                    >
                      {brands.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.periodLabel})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-4">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Mese / Periodo di validità
                    </label>
                    <input
                      type="text"
                      value={periodLabel}
                      onChange={(e) => setPeriodLabel(e.target.value)}
                      maxLength={60}
                      placeholder="Es. Dicembre 2026"
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-slate-900"
                    />
                  </div>

                  <div className="md:col-span-4 flex justify-start md:justify-end">
                    <button
                      type="button"
                      onClick={handleExportTemplate}
                      className="inline-flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Scarica Excel Template (.xlsx)
                    </button>
                  </div>
                </div>

                {/* Mode Switch: Upload Excel File vs Paste TSV */}
                <div className="flex items-center gap-4 border-b border-slate-200">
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
                    {/* Dropzone */}
                    <label
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        const file = e.dataTransfer.files?.[0] ?? null;
                        void handleFileChange(file);
                      }}
                      className="block border-2 border-dashed border-slate-300 hover:border-slate-500 rounded-xl p-8 text-center bg-[#F8FAFC] cursor-pointer transition-colors"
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
                      <FileSpreadsheet className="w-9 h-9 text-slate-500 mx-auto mb-3" />
                      <p className="font-display font-bold text-sm text-slate-900">
                        Trascina qui il file Excel mensile oppure clicca per selezionarlo
                      </p>
                      <p className="text-xs text-slate-500 mt-1 max-w-lg mx-auto">
                        Supporta file <span className="font-mono">.xlsx</span>,{' '}
                        <span className="font-mono">.xls</span> e <span className="font-mono">.csv</span>.
                        I fogli chiamati <strong>LINEARE</strong>, <strong>VGF / VALORE</strong>,{' '}
                        <strong>FLEX / STEPS</strong> e <strong>LEASING</strong> vengono associati in automatico;
                        puoi comunque scegliere manualmente l’associazione qui sotto. Le prime 4 colonne devono essere
                        Modello, Range, Tipo e Durata.
                      </p>
                    </label>

                    {/* Parsed Sheet Mapping & Preview */}
                    {parsedSheets.length > 0 && (
                      <div className="space-y-4">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div>
                            <h3 className="font-display font-bold text-sm text-slate-900">
                              Anteprima fogli rilevati · {uploadedFileName}
                            </h3>
                            <p className="text-xs text-slate-500">
                              Verifica l’associazione tra ciascun foglio del file Excel e la formula sul portale.
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={handlePublishExcel}
                            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#B00014] hover:bg-[#930011] disabled:opacity-60 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Upload className="w-3.5 h-3.5" />
                            {busy ? 'Pubblicazione in corso...' : 'Pubblica Listino sul Portale'}
                          </button>
                        </div>

                        <div className="space-y-3">
                          {parsedSheets.map((sheet, idx) => (
                            <div
                              key={`${sheet.sheetName}-${idx}`}
                              className="border border-slate-200 rounded-lg p-4 bg-white"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                                <div>
                                  <span className="font-display font-bold text-sm text-slate-900">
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
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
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
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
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
                        className="w-full p-3 font-mono text-xs bg-white border border-slate-300 rounded-lg text-slate-800 focus:outline-none focus:border-slate-900"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={handleAnalyzePaste}
                        className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg cursor-pointer"
                      >
                        Verifica dati incollati
                      </button>

                      {pastePreview && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handlePublishPaste}
                          className="px-4 py-2 bg-[#B00014] hover:bg-[#930011] disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          {busy
                            ? 'Salvataggio...'
                            : `Pubblica ${pastePreview.rows.length} righe su ${FORMULA_META[pasteFormula].shortLabel}`}
                        </button>
                      )}
                    </div>

                    {pastePreview && (
                      <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                        Rilevate <strong>{pastePreview.rows.length}</strong> righe valide e{' '}
                        <strong>{pastePreview.headers.length}</strong> colonne ({pastePreview.headers.slice(0, 5).join(', ')}
                        {pastePreview.headers.length > 5 ? '…' : ''}).
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* TAB 2: BRAND MANAGEMENT */}
        {activeTab === 'brands' && (
          <div className="mt-6 space-y-6">
            {/* Quick Presets */}
            <div className="p-4 rounded-lg border border-slate-200 bg-[#F8FAFC]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                <div>
                  <h3 className="font-display font-bold text-sm text-slate-900">
                    Aggiungi Brand del Gruppo
                  </h3>
                  <p className="text-xs text-slate-500">
                    Clicca un marchio rapido oppure inserisci manualmente nome e colore aziendale.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSeedFiat}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Ripristina FIAT Novembre 2026 (file allegato)
                </button>
              </div>

              <div className="flex flex-wrap gap-2 mb-4">
                {BRAND_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setNewBrandName(preset.name);
                      setNewBrandColor(preset.accentColor);
                    }}
                    className="px-2.5 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 rounded-md text-xs font-semibold text-slate-800 cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: preset.accentColor }}
                      aria-hidden="true"
                    />
                    {preset.name}
                  </button>
                ))}
              </div>

              <form onSubmit={handleCreateBrand} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                <div className="sm:col-span-4">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Nome Brand</label>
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
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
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
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Colore</label>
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
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-xs border-collapse text-left">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2.5 px-3 font-semibold">Brand</th>
                    <th className="py-2.5 px-3 font-semibold">Periodo Attivo</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Lineare</th>
                    <th className="py-2.5 px-3 font-semibold text-right">VGF</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Flex</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Leasing</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Azioni</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {brands.map((b) => (
                    <tr key={b.id} className="hover:bg-slate-50">
                      <td className="py-3 px-3 font-display font-bold text-slate-900">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{ backgroundColor: b.accentColor }}
                            aria-hidden="true"
                          />
                          {b.name}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-slate-600">{b.periodLabel}</td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                        {b.rowCounts?.L ?? 0}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                        {b.rowCounts?.V ?? 0}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                        {b.rowCounts?.D ?? 0}
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                        {b.rowCounts?.E ?? 0}
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setTargetBrandId(b.id);
                              onSelectBrand(b.id);
                              setActiveTab('import');
                            }}
                            className="px-2.5 py-1 bg-slate-900 text-white rounded text-[11px] font-semibold hover:bg-slate-800 cursor-pointer"
                          >
                            Carica Excel
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDeleteBrand(b)}
                            title={`Elimina ${b.name}`}
                            className="p-1.5 text-slate-400 hover:text-[#B00014] rounded cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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

        {/* TAB 3: SETTINGS & TEAM */}
        {activeTab === 'settings' && (
          <div className="mt-6 space-y-8">
            <form onSubmit={handleSaveSettings} className="space-y-4 max-w-2xl">
              <h3 className="font-display font-bold text-sm text-slate-900">
                Collegamenti Quotatori e Documenti Assicurativi
              </h3>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nome Concessionaria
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
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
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
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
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
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Quotatore Insidea
                  </label>
                  <input
                    type="url"
                    maxLength={300}
                    value={settingsForm.insideaUrl}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, insideaUrl: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Cartella Drive Schede Assicurative
                  </label>
                  <input
                    type="url"
                    maxLength={400}
                    value={settingsForm.insuranceDriveUrl}
                    onChange={(e) =>
                      setSettingsForm((s) => ({ ...s, insuranceDriveUrl: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Salva Collegamenti
              </button>
            </form>

            {isBootstrappedAdmin && (
              <div className="pt-6 border-t border-slate-200 space-y-3">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-slate-700" />
                  <h3 className="font-display font-bold text-sm text-slate-900">
                    Utenti Registrati e Ruoli F&amp;I
                  </h3>
                </div>
                <p className="text-xs text-slate-500">
                  I venditori possono consultare e stampare tutti i listini. I profili abilitati come F&amp;I Manager possono anche caricare file Excel e gestire i brand.
                </p>

                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <th className="py-2.5 px-3 font-semibold">Nome</th>
                        <th className="py-2.5 px-3 font-semibold">Email</th>
                        <th className="py-2.5 px-3 font-semibold">Ruolo</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Permessi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {loadingTeam ? (
                        <tr>
                          <td colSpan={4} className="py-4 px-3 text-slate-500">
                            Caricamento utenti...
                          </td>
                        </tr>
                      ) : teamUsers.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-4 px-3 text-slate-500">
                            Nessun utente registrato al momento.
                          </td>
                        </tr>
                      ) : (
                        teamUsers.map((u) => {
                          const isOwnerAdmin =
                            u.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();
                          return (
                            <tr key={u.uid}>
                              <td className="py-2.5 px-3 font-semibold text-slate-900">
                                {u.displayName}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-slate-600">{u.email}</td>
                              <td className="py-2.5 px-3">
                                <span
                                  className={`font-semibold ${
                                    u.role === 'manager' || isOwnerAdmin
                                      ? 'text-[#B00014]'
                                      : 'text-slate-600'
                                  }`}
                                >
                                  {isOwnerAdmin
                                    ? 'F&I Manager (Principale)'
                                    : u.role === 'manager'
                                    ? 'F&I Manager'
                                    : 'Venditore'}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                {!isOwnerAdmin && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => handleToggleRole(u)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 rounded text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                                  >
                                    <Shield className="w-3 h-3" />
                                    {u.role === 'manager'
                                      ? 'Imposta Venditore'
                                      : 'Promuovi a F&I Manager'}
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
