import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BookmarkPlus,
  Car,
  Check,
  FolderUp,
  Lock,
  Plus,
  Printer,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { printBackOfficeSingleContract } from '../../services/backOfficePrintService';
import {
  BO_CAMPAIGN_MANAGEMENT_LABELS,
  BO_CAMPAIGN_TYPE_LABELS,
  BO_DEFAULT_ACCESSORY_SERVICES,
  BO_FINANZIARIA_OPTIONS,
  BO_GRADO_PARENTELA_OPTIONS,
  BO_NUOVA_4M_OWN_BRANDS,
  BO_NUOVA_4M_SALE_TYPE_LABELS,
  BO_NUOVA_4M_SALE_TYPE_ORDER,
  BO_PALMUCCI_NEW_BRANDS,
  BO_PRIMARY_CHANNELS,
  BO_SALE_CHANNEL_LABELS,
  BO_SALE_COMPANY_META,
  BO_SALE_PAYMENT_LABELS,
  BO_SHARED_SPECIAL_BRANDS,
  BO_TRADEIN_DESTINATION_LABELS,
  BO_USED_OWNER_COMPANIES,
  BO_USED_TYPE_META,
  BO_USED_TYPE_ORDER,
  BO_VEHICLE_AVAILABILITY_LABELS,
  MAX_ACCESSORY_SERVICES_PER_SALE,
  MAX_CAMPAIGNS_PER_SALE,
  computeAccessoryServiceMargin,
  computeAccessoryServicesSummary,
  computeCampaignAmountFromInvoice,
  createAccessoryServiceFromPreset,
  createCustomAccessoryServiceItem,
  createEmptyCampaignItem,
  getBrandContractCode,
  getContractNumberPrefix,
  getManualImmatricolazionePrefix,
  isBackOfficeOwnerAdmin,
  isFiManagerUser,
  isFiPaymentMethod,
  isPalmucciBrandForNuova4m,
  saveBackOfficeSalesCatalog,
} from '../../services/backOfficeSalesService';
import {
  PISTOIA_SALONE_GROUP_NAME,
  PISTOIA_SALONE_MEMBERS_LABEL,
  isPistoiaSaloneIndividualName,
  isPistoiaSaloneMemberName,
} from '../../utils/sellerGrouping';
import type {
  BackOfficeAccessoryServiceItem,
  BackOfficeAccessoryServiceMode,
  BackOfficeCampaignCalcMode,
  BackOfficeCampaignManagementMode,
  BackOfficeCampaignType,
  BackOfficeCatalogAccessoryServiceItem,
  BackOfficeCatalogModelItem,
  BackOfficeNuova4mSaleType,
  BackOfficeSaleCampaignItem,
  BackOfficeSaleChannel,
  BackOfficeSaleDraft,
  BackOfficeSalePaymentMethod,
  BackOfficeSalesCatalogDoc,
  BackOfficeTradeInDestination,
  BackOfficeUsedOwnerCompany,
  BackOfficeUsedType,
  BackOfficeVehicleAvailability,
  StaffDirectoryEntryDoc,
  UserProfileDoc,
} from '../../types';
import { ClientTypeSelector } from '../ClientTypeSelector';
import { ComuneAutocomplete } from './ComuneAutocomplete';

interface BackOfficeSaleFormModalProps {
  open: boolean;
  editingSaleId: string | null;
  draft: BackOfficeSaleDraft;
  setDraft: React.Dispatch<React.SetStateAction<BackOfficeSaleDraft>>;
  canEdit: boolean;
  userProfile: UserProfileDoc;
  catalog: BackOfficeSalesCatalogDoc;
  staffList: StaffDirectoryEntryDoc[];
  saving: boolean;
  deleting: boolean;
  formError: string | null;
  confirmDeleteInModal: boolean;
  setConfirmDeleteInModal: (val: boolean) => void;
  onClose: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onDelete: () => void;
  formMode?: 'venduto' | 'fi' | 'immatricolato_manuale';
  variationMode?: 'none' | 'same_month' | 'cross_month';
  variationSourceContractNumber?: string;
  variationSourceMonth?: string;
  variationReason?: string;
  onChangeVariationReason?: (val: string) => void;
  onOpenCatalogImport?: (initialTab: 'venditori' | 'salonisti' | 'modelli' | 'servizi') => void;
}

function formatEuro(value: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

export const BackOfficeSaleFormModal: React.FC<BackOfficeSaleFormModalProps> = ({
  open,
  editingSaleId,
  draft,
  setDraft,
  canEdit,
  userProfile,
  catalog,
  staffList,
  saving,
  deleting,
  formError,
  confirmDeleteInModal,
  setConfirmDeleteInModal,
  onClose,
  onSubmit,
  onDelete,
  formMode = 'venduto',
  variationMode = 'none',
  variationSourceContractNumber = '',
  variationSourceMonth = '',
  variationReason = '',
  onChangeVariationReason,
  onOpenCatalogImport,
}) => {
  const [savingCustomServiceId, setSavingCustomServiceId] = useState<string | null>(null);
  const [customServiceSavedMsg, setCustomServiceSavedMsg] = useState<string | null>(null);

  const isFiManager = useMemo(() => isFiManagerUser(userProfile), [userProfile]);
  const companyMeta = BO_SALE_COMPANY_META[draft.company];
  const isNuova4m = draft.company === 'NUOVA 4M SRL';
  const isUsed = draft.canaleVendita === 'USATO';
  const isNew = draft.canaleVendita === 'NUOVO';
  const isKm0 = draft.canaleVendita === 'KM0';
  const isManualImmatricolato = formMode === 'immatricolato_manuale';
  const showFiSection = formMode === 'fi' && isFiPaymentMethod(draft.modalitaPagamento);
  const isCrossMonthVariation = variationMode === 'cross_month';
  const isSameMonthVariation = variationMode === 'same_month';
  const forcePalmucciSpaSaleType =
    isNuova4m && isNew && isPalmucciBrandForNuova4m(draft.marca);

  useEffect(() => {
    if (!open) return;
    if (forcePalmucciSpaSaleType && draft.tipoVendita !== 'DOTT_M_PALMUCCI_SPA') {
      setDraft((prev) =>
        prev.tipoVendita === 'DOTT_M_PALMUCCI_SPA'
          ? prev
          : { ...prev, tipoVendita: 'DOTT_M_PALMUCCI_SPA' }
      );
    }
  }, [open, forcePalmucciSpaSaleType, draft.tipoVendita, setDraft]);

  const contractPreview = useMemo(
    () =>
      getContractNumberPrefix(
        draft.canaleVendita,
        draft.marca,
        draft.tipoUsato,
        draft.dataContratto,
        draft.company
      ),
    [draft.canaleVendita, draft.marca, draft.tipoUsato, draft.dataContratto, draft.company]
  );

  const manualImmPrefix = useMemo(
    () =>
      getManualImmatricolazionePrefix(
        draft.marca || companyMeta.brands[0] || 'FIAT',
        draft.dataImmatricolazione || draft.dataContratto
      ),
    [draft.marca, companyMeta.brands, draft.dataImmatricolazione, draft.dataContratto]
  );

  const totaleCampagneAtteso = useMemo(
    () =>
      (draft.campagne || []).reduce((acc, c) => {
        const val = Number(c.importoAtteso);
        return acc + (Number.isFinite(val) && val > 0 ? val : 0);
      }, 0),
    [draft.campagne]
  );

  // Merge imported venditori + active staff directory (deduplicated)
  const venditoriOptions = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    const push = (name: string) => {
      const cleaned = name.trim();
      if (!cleaned) return;
      const key = cleaned.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push(cleaned);
    };
    push(PISTOIA_SALONE_GROUP_NAME);
    catalog.venditori.forEach(push);
    staffList.forEach((s) => push(s.displayName));
    return out.sort((a, b) => a.localeCompare(b, 'it'));
  }, [catalog.venditori, staffList]);

  // Filter imported models by currently selected brand (or show all if brand has none)
  const matchingCatalogModels = useMemo(() => {
    const brandNorm = draft.marca.trim().toUpperCase();
    if (!brandNorm) return catalog.modelli;
    const exact = catalog.modelli.filter((m) => !m.marca || m.marca.toUpperCase() === brandNorm);
    return exact.length > 0 ? exact : catalog.modelli;
  }, [catalog.modelli, draft.marca]);

  const uniqueCatalogMvs = useMemo(
    () =>
      Array.from(
        new Set(matchingCatalogModels.map((m) => (m.codiceMvs || '').trim()).filter(Boolean))
      ),
    [matchingCatalogModels]
  );

  const uniqueCatalogModelCodes = useMemo(
    () =>
      Array.from(
        new Set(matchingCatalogModels.map((m) => (m.codiceModello || '').trim()).filter(Boolean))
      ),
    [matchingCatalogModels]
  );

  const uniqueCatalogTrimCodes = useMemo(
    () =>
      Array.from(
        new Set(
          matchingCatalogModels.map((m) => (m.codiceAllestimento || '').trim()).filter(Boolean)
        )
      ),
    [matchingCatalogModels]
  );

  const accessorySummary = useMemo(
    () => computeAccessoryServicesSummary(draft.serviziAccessori),
    [draft.serviziAccessori]
  );

  const savedCatalogServiceNames = useMemo(
    () => new Set((catalog.serviziAccessoriCatalog || []).map((s) => s.nome.trim().toLowerCase())),
    [catalog.serviziAccessoriCatalog]
  );

  if (!open) return null;

  const handleSelectCatalogModel = (item: BackOfficeCatalogModelItem) => {
    setDraft((prev) => ({
      ...prev,
      marca: item.marca || prev.marca,
      codiceMvs: item.codiceMvs || prev.codiceMvs,
      modello: item.modello || prev.modello,
      codiceModello: item.codiceModello || prev.codiceModello,
      allestimento: item.allestimento || prev.allestimento,
      codiceAllestimento: item.codiceAllestimento || prev.codiceAllestimento,
    }));
  };

  const handleToggleDefaultAccessoryService = (code: string) => {
    if (!canEdit) return;
    const preset = BO_DEFAULT_ACCESSORY_SERVICES.find((p) => p.code === code);
    if (!preset) return;
    setDraft((prev) => {
      const existingIdx = prev.serviziAccessori.findIndex((s) => s.code === code);
      if (existingIdx >= 0) {
        return {
          ...prev,
          serviziAccessori: prev.serviziAccessori.filter((_, i) => i !== existingIdx),
        };
      }
      if (prev.serviziAccessori.length >= MAX_ACCESSORY_SERVICES_PER_SALE) return prev;
      return {
        ...prev,
        serviziAccessori: [...prev.serviziAccessori, createAccessoryServiceFromPreset(preset)],
      };
    });
  };

  const handleToggleCatalogAccessoryService = (catItem: BackOfficeCatalogAccessoryServiceItem) => {
    if (!canEdit) return;
    const code = `CAT_${catItem.id.toUpperCase()}`;
    setDraft((prev) => {
      const existingIdx = prev.serviziAccessori.findIndex(
        (s) => s.code === code || s.nome.trim().toLowerCase() === catItem.nome.trim().toLowerCase()
      );
      if (existingIdx >= 0) {
        return {
          ...prev,
          serviziAccessori: prev.serviziAccessori.filter((_, i) => i !== existingIdx),
        };
      }
      if (prev.serviziAccessori.length >= MAX_ACCESSORY_SERVICES_PER_SALE) return prev;
      return {
        ...prev,
        serviziAccessori: [
          ...prev.serviziAccessori,
          createAccessoryServiceFromPreset({
            code,
            nome: catItem.nome,
            descrizioneDefault: catItem.descrizioneDefault,
            modalitaDefault: catItem.modalitaDefault,
            marginePercentualeDefault: catItem.marginePercentualeDefault,
          }),
        ],
      };
    });
  };

  const handleAddCustomAccessoryService = () => {
    if (!canEdit || draft.serviziAccessori.length >= MAX_ACCESSORY_SERVICES_PER_SALE) return;
    setDraft((prev) => ({
      ...prev,
      serviziAccessori: [...prev.serviziAccessori, createCustomAccessoryServiceItem()],
    }));
  };

  const handleUpdateAccessoryServiceRow = (
    idx: number,
    patch: Partial<BackOfficeAccessoryServiceItem>
  ) => {
    setDraft((prev) => ({
      ...prev,
      serviziAccessori: prev.serviziAccessori.map((item, i) => {
        if (i !== idx) return item;
        const merged = { ...item, ...patch };
        merged.margineImporto = computeAccessoryServiceMargin(
          merged.importo,
          merged.marginePercentuale,
          merged.modalita
        );
        return merged;
      }),
    }));
  };

  const handleRemoveAccessoryServiceRow = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      serviziAccessori: prev.serviziAccessori.filter((_, i) => i !== idx),
    }));
  };

  const handlePurchaseInvoiceChange = (rawValue: string) => {
    const parsed = parseFloat(rawValue);
    const nextInvoice = Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) / 100 : 0;
    setDraft((prev) => ({
      ...prev,
      importoFatturaAcquisto: nextInvoice,
      campagne: (prev.campagne || []).map((c) =>
        c.modalitaCalcolo === 'PERCENTUALE'
          ? {
              ...c,
              importoAtteso: computeCampaignAmountFromInvoice(
                nextInvoice,
                c.percentualeSuFattura ?? 0
              ),
            }
          : c
      ),
    }));
  };

  const handleAddCampaignRow = () => {
    if (!canEdit || (draft.campagne || []).length >= MAX_CAMPAIGNS_PER_SALE) return;
    setDraft((prev) => ({
      ...prev,
      campagne: [...(prev.campagne || []), createEmptyCampaignItem()],
    }));
  };

  const handleUpdateCampaignRow = (
    campaignId: string,
    patch: Partial<BackOfficeSaleCampaignItem>
  ) => {
    setDraft((prev) => ({
      ...prev,
      campagne: (prev.campagne || []).map((c) => {
        if (c.id !== campaignId) return c;
        const next: BackOfficeSaleCampaignItem = { ...c, ...patch };
        if (next.modalitaCalcolo === 'PERCENTUALE') {
          const pct = Number(next.percentualeSuFattura) || 0;
          next.importoAtteso = computeCampaignAmountFromInvoice(
            prev.importoFatturaAcquisto || 0,
            pct
          );
        }
        return next;
      }),
    }));
  };

  const handleRemoveCampaignRow = (campaignId: string) => {
    setDraft((prev) => ({
      ...prev,
      campagne: (prev.campagne || []).filter((c) => c.id !== campaignId),
    }));
  };

  const handleSaveCustomServiceToCatalog = async (item: BackOfficeAccessoryServiceItem) => {
    const nome = item.nome.trim();
    if (!nome) return;
    setSavingCustomServiceId(item.id);
    setCustomServiceSavedMsg(null);
    try {
      const nextList: BackOfficeCatalogAccessoryServiceItem[] = [
        ...(catalog.serviziAccessoriCatalog || []),
        {
          id: `catsrv_${Date.now().toString(36)}`,
          nome,
          descrizioneDefault: item.descrizione.trim(),
          modalitaDefault: item.modalita,
          consentiOmaggio: true,
          marginePercentualeDefault: item.marginePercentuale,
        },
      ];
      await saveBackOfficeSalesCatalog(
        draft.company,
        {
          venditori: catalog.venditori,
          salonisti: catalog.salonisti,
          modelli: catalog.modelli,
          serviziAccessoriCatalog: nextList,
        },
        userProfile
      );
      setCustomServiceSavedMsg(`Servizio "${nome}" salvato nell'elenco per i prossimi contratti.`);
    } catch {
      // ignore inline error if catalog save fails
    } finally {
      setSavingCustomServiceId(null);
    }
  };

  const handleChannelChange = (ch: BackOfficeSaleChannel) => {
    setDraft((prev) => {
      if (ch === 'USATO') {
        const is4m = prev.company === 'NUOVA 4M SRL';
        return {
          ...prev,
          canaleVendita: 'USATO',
          tipoUsato: is4m ? '' : prev.tipoUsato || 'IMPERDIBILI',
          usatoInCaricoA: is4m ? '' : prev.usatoInCaricoA || 'DOTT.M.PALMUCCI SPA',
          disponibilitaVeicolo: '',
          campagne: [],
        };
      }
      const nextMarca =
        prev.marca && companyMeta.brands.includes(prev.marca)
          ? prev.marca
          : companyMeta.brands[0] || prev.marca;
      const shouldForcePalmucci =
        prev.company === 'NUOVA 4M SRL' && ch === 'NUOVO' && isPalmucciBrandForNuova4m(nextMarca);
      return {
        ...prev,
        canaleVendita: ch,
        tipoUsato: '',
        usatoInCaricoA: '',
        marca: nextMarca,
        tipoVendita: shouldForcePalmucci ? 'DOTT_M_PALMUCCI_SPA' : prev.tipoVendita,
        disponibilitaVeicolo: ch === 'NUOVO' ? prev.disponibilitaVeicolo || 'STOCK' : '',
        targa: ch === 'NUOVO' && !editingSaleId ? '' : prev.targa,
        campagne: ch === 'KM0' ? [] : prev.campagne,
      };
    });
  };

  const channelButtons: BackOfficeSaleChannel[] =
    draft.canaleVendita === 'NOLEGGIO_LT'
      ? [...BO_PRIMARY_CHANNELS, 'NOLEGGIO_LT']
      : BO_PRIMARY_CHANNELS;

  return (
    <div className="fixed inset-0 z-50 bg-slate-50 flex flex-col overflow-hidden">
      <div className="w-full h-full flex flex-col overflow-hidden">
        {/* Full-Screen Operational Header */}
        <header
          className={`px-4 sm:px-8 py-3.5 border-b shrink-0 ${
            isCrossMonthVariation
              ? 'bg-amber-950 text-white border-amber-800'
              : 'bg-[#0B1F42] text-white border-white/10'
          }`}
        >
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
                  {companyMeta.societa} ·{' '}
                  {isManualImmatricolato
                    ? editingSaleId
                      ? `Immatricolato Manuale · Pratica ${draft.numeroContratto || 'n.d.'}`
                      : `Immatricolato Manuale (Fuori Venduto) · Serie ${manualImmPrefix}0001+`
                    : isCrossMonthVariation
                      ? `Variazione da ${variationSourceContractNumber} · Nuovo N° ${contractPreview.prefix}•••• + Storno ST-${variationSourceContractNumber}`
                      : editingSaleId
                        ? `Contratto ${draft.numeroContratto || 'n.d.'}`
                        : `Nuovo Contratto · Serie automatica ${contractPreview.prefix}0001+`}
                </div>
                <h2 className="font-display text-lg sm:text-xl font-extrabold text-white truncate">
                  {isManualImmatricolato
                    ? editingSaleId
                      ? canEdit
                        ? 'Modifica Immatricolato Manuale (Fuori Venduto)'
                        : 'Dettaglio Immatricolato Manuale (Solo Visione)'
                      : 'Inserisci Immatricolato Manuale (Fuori Venduto)'
                    : isCrossMonthVariation
                      ? `Variazione Contratto Mese Diverso (Storno + Nuovo)`
                      : isSameMonthVariation
                        ? `Variazione Contratto Stesso Mese — ${draft.numeroContratto}`
                        : editingSaleId
                          ? canEdit
                            ? formMode === 'fi'
                              ? 'Gestione Pratica Finanziamento F&I'
                              : 'Gestione Contratto Venduto'
                            : 'Dettaglio Contratto (Solo Visione)'
                          : 'Inserimento Nuova Vendita Back Office'}
                </h2>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  printBackOfficeSingleContract(
                    draft,
                    userProfile.displayName || userProfile.email,
                    formMode === 'fi'
                      ? '2° Gestione Finanziamenti F.&I. Manager'
                      : isManualImmatricolato
                        ? '1° Gestione Contratti Back Office · b) Immatricolato (Manuale)'
                        : '1° Gestione Contratti Back Office · Scheda Contratto'
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Stampa Scheda</span>
              </button>
            </div>
          </div>
        </header>

        {/* Full-Screen Form (Scrollable Body + Pinned Footer) */}
        <form onSubmit={onSubmit} className="flex-1 flex flex-col min-h-0">
          <div className="flex-1 overflow-y-auto bg-slate-50 px-4 sm:px-8 py-6 sm:py-8">
            <div className="max-w-7xl mx-auto w-full bg-white border border-slate-200 rounded-xl p-5 sm:p-8 space-y-6">
          {isManualImmatricolato && (
            <div className="bg-blue-50/90 border border-blue-200 rounded-xl px-4 py-3 text-xs text-[#0B1F42] leading-relaxed">
              <strong>Immatricolato Manuale (diverso da KM0 / Demo · fuori registro Venduto):</strong>{' '}
              usa questa scheda per registrare immatricolazione e campagne di vendite non in carico
              sul Venduto corrente (es. contratti dell&apos;anno precedente). I campi sono gli stessi
              del Venduto, ma questa pratica <strong>non altera il Venduto né i report Venduto</strong>{' '}
              e sarà visibile in <strong>b) Immatricolato</strong> e{' '}
              <strong>c) Incasso Campagne e Premi</strong>.
            </div>
          )}

          {isSameMonthVariation && canEdit && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl px-4 py-3 text-xs text-[#0B1F42] leading-relaxed">
              <strong>Variazione nel medesimo mese di registrazione:</strong> il contratto{' '}
              <span className="font-mono font-bold">{draft.numeroContratto}</span> viene riaperto in
              modifica diretta senza generare storno contabile.
            </div>
          )}

          {isCrossMonthVariation && canEdit && (
            <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 space-y-2.5 text-xs text-amber-950">
              <div className="font-bold text-[#B00014] flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  Variazione in mese diverso ({variationSourceMonth} → mese corrente) — Storno
                  automatico + Nuovo Contratto
                </span>
              </div>
              <p className="leading-relaxed">
                Al salvataggio il sistema creerà automaticamente un{' '}
                <strong>contratto in NEGATIVO</strong> (<span className="font-mono font-bold">ST-{variationSourceContractNumber}</span>) che storna totalmente in tutte le sue voci il vecchio contratto e registrerà{' '}
                <strong>questo nuovo contratto modificato</strong> con un nuovo numero progressivo (
                <span className="font-mono font-bold">{contractPreview.prefix}••••</span>).
              </p>
              {onChangeVariationReason && (
                <div>
                  <label className="block text-[11px] font-bold text-amber-900 mb-1">
                    Motivo della variazione (opzionale)
                  </label>
                  <input
                    type="text"
                    value={variationReason}
                    onChange={(e) => onChangeVariationReason(e.target.value)}
                    placeholder="es. Cambio allestimento, modifica pagamento, variazione permuta..."
                    className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  />
                </div>
              )}
            </div>
          )}

          {formError && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs text-red-900 flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 text-[#B00014] shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          {/* ================================================================
              SEZIONE 01 — ANAGRAFICA CLIENTE (per tutte le tipologie)
          ================================================================ */}
          <fieldset className="border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <legend className="px-2 text-xs font-display font-extrabold uppercase tracking-wider text-[#0B1F42] flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-[#B00014]" />
              <span>01. Anagrafica Cliente</span>
            </legend>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              {/* N° Contratto (automatico o manuale per Immatricolato Manuale) */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  {isManualImmatricolato && !editingSaleId
                    ? 'N° Contratto Origine (opz. — altrimenti auto)'
                    : 'N° Contratto (automatico)'}
                </label>
                {editingSaleId ? (
                  <input
                    type="text"
                    value={draft.numeroContratto}
                    readOnly
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono text-xs font-bold text-[#0B1F42]"
                  />
                ) : isManualImmatricolato ? (
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={draft.numeroContratto}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        numeroContratto: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder={`Auto: ${manualImmPrefix}0001 (es. 2025VNFI0042)`}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs font-bold uppercase text-[#0B1F42] placeholder:font-normal focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                  />
                ) : (
                  <div className="px-3 py-2 rounded-xl border border-dashed border-[#0B1F42]/35 bg-[#F8FAFC] flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-extrabold text-[#0B1F42]">
                      {contractPreview.prefix}••••
                    </span>
                    <span className="text-[10px] font-semibold text-slate-500">
                      al salvataggio
                    </span>
                  </div>
                )}
              </div>

              {/* Data (in automatico oggi) */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Data Contratto *
                </label>
                <input
                  type="date"
                  required
                  disabled={!canEdit}
                  value={draft.dataContratto}
                  onChange={(e) => setDraft((p) => ({ ...p, dataContratto: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                />
              </div>

              {/* Codice Cliente Infinity (editabile) */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Codice Cliente Infinity
                </label>
                <input
                  type="text"
                  disabled={!canEdit}
                  value={draft.codiceCliente}
                  onChange={(e) => setDraft((p) => ({ ...p, codiceCliente: e.target.value }))}
                  placeholder="es. INF-00482"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                />
              </div>
            </div>

            <div className="pt-1">
              <ClientTypeSelector
                value={draft.tipoCliente || 'PRIVATO'}
                disabled={!canEdit}
                compact
                onChange={(next) => setDraft((p) => ({ ...p, tipoCliente: next }))}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {/* Nome e Cognome / Ragione Sociale */}
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  {(draft.tipoCliente || 'PRIVATO') === 'AZIENDA'
                    ? 'Ragione Sociale *'
                    : 'Nome e Cognome Cliente *'}
                </label>
                <input
                  type="text"
                  required
                  disabled={!canEdit}
                  value={draft.clienteNome}
                  onChange={(e) => setDraft((p) => ({ ...p, clienteNome: e.target.value }))}
                  placeholder={
                    (draft.tipoCliente || 'PRIVATO') === 'AZIENDA'
                      ? 'es. Rossi Impianti S.r.l.'
                      : 'es. Rossi Mario'
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                />
              </div>

              {/* Comune di Residenza (menu a tendina automatico) */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Comune di Residenza
                </label>
                <ComuneAutocomplete
                  value={draft.comuneResidenza}
                  provincia={draft.provinciaResidenza}
                  disabled={!canEdit}
                  onChange={(comune, prov) =>
                    setDraft((p) => ({
                      ...p,
                      comuneResidenza: comune,
                      provinciaResidenza: prov,
                    }))
                  }
                />
              </div>

              {/* Provincia di Residenza (automatico da comune) */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Provincia (auto da Comune)
                </label>
                <input
                  type="text"
                  readOnly
                  value={draft.provinciaResidenza}
                  placeholder="es. PO"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono text-xs font-bold uppercase text-[#0B1F42]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {/* Codice Fiscale */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Codice Fiscale
                </label>
                <input
                  type="text"
                  maxLength={32}
                  disabled={!canEdit}
                  value={draft.clienteCodiceFiscale || ''}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      clienteCodiceFiscale: e.target.value.toUpperCase(),
                    }))
                  }
                  placeholder="es. RSSMRA80A01G999X"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                />
              </div>

              {/* Partita IVA */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Partita IVA
                </label>
                <input
                  type="text"
                  maxLength={32}
                  disabled={!canEdit}
                  value={draft.clientePartitaIva || ''}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      clientePartitaIva: e.target.value.toUpperCase(),
                    }))
                  }
                  placeholder="es. 01234567890"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                />
              </div>

              {/* Telefono editabile */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Telefono Cliente
                </label>
                <input
                  type="tel"
                  disabled={!canEdit}
                  value={draft.clienteTelefono}
                  onChange={(e) => setDraft((p) => ({ ...p, clienteTelefono: e.target.value }))}
                  placeholder="es. 333 1234567"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                />
              </div>

              {/* Email editabile */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Email Cliente
                </label>
                <input
                  type="email"
                  disabled={!canEdit}
                  value={draft.clienteEmail}
                  onChange={(e) => setDraft((p) => ({ ...p, clienteEmail: e.target.value }))}
                  placeholder="es. mario.rossi@email.it"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                />
              </div>
            </div>
          </fieldset>

          {/* ================================================================
              SEZIONE 02 — VENDITORE, MEDIAZIONE & DATI VEICOLO
          ================================================================ */}
          <fieldset className="border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <legend className="px-2 text-xs font-display font-extrabold uppercase tracking-wider text-[#0B1F42] flex items-center gap-1.5">
              <Car className="w-3.5 h-3.5 text-[#B00014]" />
              <span>02. Venditore, Mediazione &amp; Veicolo</span>
            </legend>

            {/* Venditore & Mediazione */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-start">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Venditore (da import / elenco) *
                </label>
                <input
                  type="text"
                  required
                  disabled={!canEdit}
                  list="bo-venditori-datalist"
                  value={draft.venditoreNome}
                  onChange={(e) => setDraft((p) => ({ ...p, venditoreNome: e.target.value }))}
                  placeholder="Seleziona o digita venditore"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                />
                <datalist id="bo-venditori-datalist">
                  {venditoriOptions.map((name) => (
                    <option key={name} value={name} />
                  ))}
                </datalist>
                {isPistoiaSaloneMemberName(draft.venditoreNome) && (
                  <p className="mt-1 text-[10px] font-semibold text-[#0B1F42]">
                    {isPistoiaSaloneIndividualName(draft.venditoreNome)
                      ? `Accorpato automaticamente in registrazione e in tutti i report a: ${PISTOIA_SALONE_GROUP_NAME}`
                      : `Raggruppamento cumulativo: ${PISTOIA_SALONE_MEMBERS_LABEL}`}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Mediazione
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      [false, 'NO'],
                      [true, 'SÌ'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={label}
                      type="button"
                      disabled={!canEdit}
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          hasMediazione: val,
                          salonistaNome: val ? p.salonistaNome : '',
                        }))
                      }
                      className={`py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                        draft.hasMediazione === val
                          ? 'bg-[#0B1F42] text-white border-[#0B1F42]'
                          : 'bg-white text-slate-600 border-slate-300 hover:border-[#0B1F42]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {draft.hasMediazione && (
                <div>
                  <label className="block text-[11px] font-bold text-[#B00014] mb-1">
                    Salonista / Mediatore *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={!canEdit}
                    list="bo-salonisti-datalist"
                    value={draft.salonistaNome}
                    onChange={(e) => setDraft((p) => ({ ...p, salonistaNome: e.target.value }))}
                    placeholder="Digita o scegli da import salonisti"
                    className="w-full px-3 py-2 rounded-xl border border-[#B00014]/50 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                  />
                  <datalist id="bo-salonisti-datalist">
                    {catalog.salonisti.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                </div>
              )}
            </div>

            {/* TIPO VENDITA (solo Nuova 4M S.r.l.) & TIPO VEICOLO (NUOVO / KM ZERO / USATO) */}
            <div className="pt-3 border-t border-slate-100 space-y-3.5">
              {isNuova4m && (
                <div>
                  <label className="block text-[11px] font-bold text-[#0B1F42] mb-1.5">
                    Tipo Vendita *
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-w-xl">
                    {BO_NUOVA_4M_SALE_TYPE_ORDER.map((st: BackOfficeNuova4mSaleType) => {
                      const activeType = draft.tipoVendita === st;
                      const isPalmucciIntercompany = st === 'DOTT_M_PALMUCCI_SPA';
                      const blockedByPalmucciBrand =
                        forcePalmucciSpaSaleType && st === 'VENDITA_DIRETTA';
                      return (
                        <button
                          key={st}
                          type="button"
                          disabled={!canEdit || blockedByPalmucciBrand}
                          onClick={() => {
                            if (blockedByPalmucciBrand) return;
                            setDraft((p) => ({ ...p, tipoVendita: st }));
                          }}
                          className={`px-3.5 py-2.5 rounded-xl border text-xs font-extrabold tracking-wide transition-all flex items-center justify-center gap-2 whitespace-nowrap ${
                            blockedByPalmucciBrand
                              ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed line-through opacity-70'
                              : activeType
                                ? isPalmucciIntercompany
                                  ? 'bg-[#B00014] text-white border-[#B00014] shadow-xs cursor-pointer disabled:opacity-60'
                                  : 'bg-[#0B1F42] text-white border-[#0B1F42] shadow-xs cursor-pointer disabled:opacity-60'
                                : isPalmucciIntercompany
                                  ? 'bg-white text-[#B00014] border-red-200 hover:bg-red-50 cursor-pointer disabled:opacity-60'
                                  : 'bg-white text-[#0B1F42] border-slate-300 hover:border-[#0B1F42] cursor-pointer disabled:opacity-60'
                          }`}
                        >
                          <span>{BO_NUOVA_4M_SALE_TYPE_LABELS[st]}</span>
                        </button>
                      );
                    })}
                  </div>
                  {forcePalmucciSpaSaleType && (
                    <p className="mt-1.5 text-[11px] font-semibold text-[#B00014]">
                      Brand Nuovo Palmucci S.p.A. ({draft.marca}): attiva automaticamente e in via
                      esclusiva <strong>Dott. M. Palmucci S.p.A.</strong> (Vendita Diretta non
                      attivabile).
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1.5">
                  Tipo Veicolo *
                </label>
                {isManualImmatricolato ? (
                  <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0B1F42] text-white text-xs font-bold">
                    <span>Nuovo — Immatricolato Manuale Cliente</span>
                    <span className="font-mono text-[10px] text-slate-300">
                      (diverso da KM0 / Demo)
                    </span>
                  </div>
                ) : (
                  <div className="grid grid-cols-3 gap-2.5 max-w-xl">
                    {channelButtons.map((ch) => {
                      const selected = draft.canaleVendita === ch;
                      const prefixHint = ch === 'NUOVO' ? 'VN' : ch === 'KM0' ? 'VD' : ch === 'USATO' ? 'VO' : 'NL';
                      return (
                        <button
                          key={ch}
                          type="button"
                          disabled={!canEdit}
                          onClick={() => handleChannelChange(ch)}
                          className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-1.5 ${
                            selected
                              ? 'bg-[#0B1F42] text-white border-[#0B1F42] shadow-xs'
                              : 'bg-white text-[#0B1F42] border-slate-300 hover:border-[#0B1F42]'
                          }`}
                        >
                          <span>{BO_SALE_CHANNEL_LABELS[ch]}</span>
                          <span
                            className={`font-mono text-[10px] ${
                              selected ? 'text-slate-300' : 'text-slate-400'
                            }`}
                          >
                            ({prefixHint})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Conditional Block: NUOVO / KM ZERO vs USATO */}
              {isUsed ? (
                <div
                  className={`border rounded-xl p-4 space-y-3.5 transition-colors ${
                    !isNuova4m && draft.usatoInCaricoA === 'PALMUCCI SRL'
                      ? 'bg-amber-50/80 border-amber-300'
                      : 'bg-slate-50/80 border-slate-200'
                  }`}
                >
                  {/* Usato in carico a (solo Palmucci S.p.A.) */}
                  {!isNuova4m && (
                    <div>
                      <label className="block text-[11px] font-bold text-[#0B1F42] mb-1.5">
                        Usato in carico a *
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {BO_USED_OWNER_COMPANIES.map((ownerCo: BackOfficeUsedOwnerCompany) => {
                          const activeOwner =
                            (draft.usatoInCaricoA || 'DOTT.M.PALMUCCI SPA') === ownerCo;
                          const isPalmucciSrl = ownerCo === 'PALMUCCI SRL';
                          return (
                            <button
                              key={ownerCo}
                              type="button"
                              disabled={!canEdit}
                              onClick={() =>
                                setDraft((p) => ({ ...p, usatoInCaricoA: ownerCo }))
                              }
                              className={`px-3.5 py-2.5 rounded-xl border text-xs font-extrabold tracking-wide transition-all cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2 ${
                                activeOwner
                                  ? isPalmucciSrl
                                    ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                                    : 'bg-[#0B1F42] text-white border-[#0B1F42] shadow-xs'
                                  : isPalmucciSrl
                                    ? 'bg-white text-amber-800 border-amber-300 hover:bg-amber-50'
                                    : 'bg-white text-[#0B1F42] border-slate-300 hover:border-[#0B1F42]'
                              }`}
                            >
                              <span
                                className={`w-2 h-2 rounded-full ${
                                  activeOwner
                                    ? 'bg-white'
                                    : isPalmucciSrl
                                      ? 'bg-amber-500'
                                      : 'bg-[#0B1F42]'
                                }`}
                              />
                              <span>{ownerCo}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div
                    className={`grid grid-cols-1 ${
                      isNuova4m ? 'sm:grid-cols-2' : 'sm:grid-cols-3'
                    } gap-3.5`}
                  >
                    {!isNuova4m && (
                      <div>
                        <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">
                          Tipologia Usato (Prefisso VO) *
                        </label>
                        <select
                          required
                          disabled={!canEdit}
                          value={draft.tipoUsato}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              tipoUsato: e.target.value as BackOfficeUsedType,
                            }))
                          }
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                        >
                          {BO_USED_TYPE_ORDER.map((ut) => (
                            <option key={ut} value={ut}>
                              {BO_USED_TYPE_META[ut].label} (VO{BO_USED_TYPE_META[ut].code})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Brand / Marca *
                      </label>
                      <input
                        type="text"
                        required
                        disabled={!canEdit}
                        list="bo-used-brands-list"
                        value={draft.marca}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, marca: e.target.value.toUpperCase() }))
                        }
                        placeholder={
                          isNuova4m
                            ? 'es. VOLVO, MAZDA, DR, EVO...'
                            : 'es. FIAT, AUDI, VOLKSWAGEN...'
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                      />
                      <datalist id="bo-used-brands-list">
                        {companyMeta.brands.map((b) => (
                          <option key={b} value={b} />
                        ))}
                      </datalist>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Modello *
                      </label>
                      <input
                        type="text"
                        required
                        disabled={!canEdit}
                        value={draft.modello}
                        onChange={(e) => setDraft((p) => ({ ...p, modello: e.target.value }))}
                        placeholder={
                          isNuova4m ? 'es. XC40, CX-30, DR 5.0...' : 'es. Panda, 500X, Golf...'
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Allestimento
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={draft.allestimento}
                        onChange={(e) => setDraft((p) => ({ ...p, allestimento: e.target.value }))}
                        placeholder="es. Business, Lounge..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Telaio (VIN)
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={draft.telaio}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, telaio: e.target.value.toUpperCase() }))
                        }
                        placeholder="es. ZFA3120000..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Targa
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={draft.targa}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, targa: e.target.value.toUpperCase() }))
                        }
                        placeholder="es. GX123AB"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Data Immatricolazione
                      </label>
                      <input
                        type="date"
                        disabled={!canEdit}
                        value={draft.dataImmatricolazione}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, dataImmatricolazione: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 items-end">
                    {/* Brand (14 official brands Palmucci / Nuova 4M) */}
                    <div>
                      <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">
                        Brand *
                      </label>
                      <select
                        required
                        disabled={!canEdit}
                        value={draft.marca}
                        onChange={(e) => {
                          const nextMarca = e.target.value;
                          setDraft((p) => ({
                            ...p,
                            marca: nextMarca,
                            tipoVendita:
                              p.company === 'NUOVA 4M SRL' &&
                              p.canaleVendita === 'NUOVO' &&
                              isPalmucciBrandForNuova4m(nextMarca)
                                ? 'DOTT_M_PALMUCCI_SPA'
                                : p.tipoVendita,
                          }));
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                      >
                        {isNuova4m ? (
                          <>
                            <optgroup label="Marchi Nuova 4M S.r.l.">
                              {BO_NUOVA_4M_OWN_BRANDS.map((b) => (
                                <option key={b} value={b}>
                                  {b} ({getBrandContractCode(b)})
                                </option>
                              ))}
                            </optgroup>
                            <optgroup label="Marchi Nuovo Palmucci S.p.A. (solo Dott. M. Palmucci S.p.A.)">
                              {BO_PALMUCCI_NEW_BRANDS.map((b) => (
                                <option key={b} value={b}>
                                  {b} ({getBrandContractCode(b)})
                                </option>
                              ))}
                            </optgroup>
                            <optgroup label="Stock / Noleggio">
                              {BO_SHARED_SPECIAL_BRANDS.map((b) => (
                                <option key={b} value={b}>
                                  {b} ({getBrandContractCode(b)})
                                </option>
                              ))}
                            </optgroup>
                          </>
                        ) : (
                          companyMeta.brands.map((b) => (
                            <option key={b} value={b}>
                              {b} ({getBrandContractCode(b)})
                            </option>
                          ))
                        )}
                        {draft.marca && !companyMeta.brands.includes(draft.marca) && (
                          <option value={draft.marca}>{draft.marca}</option>
                        )}
                      </select>
                    </div>

                    {/* Stock vs Da Ordinare vs Vettura Virtuale (solo Nuovo) */}
                    {isNew && (
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Disponibilità Vettura *
                        </label>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          {(
                            [
                              'STOCK',
                              'DA_ORDINARE',
                              'VETTURA_VIRTUALE',
                            ] as BackOfficeVehicleAvailability[]
                          ).map((opt) => (
                            <button
                              key={opt}
                              type="button"
                              disabled={!canEdit}
                              onClick={() =>
                                setDraft((p) => ({ ...p, disponibilitaVeicolo: opt }))
                              }
                              className={`py-2 px-2 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap ${
                                (draft.disponibilitaVeicolo || 'STOCK') === opt
                                  ? 'bg-[#0B1F42] text-white border-[#0B1F42]'
                                  : 'bg-white text-slate-600 border-slate-300 hover:border-[#0B1F42]'
                              }`}
                            >
                              {BO_VEHICLE_AVAILABILITY_LABELS[opt]}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Quick pick from imported models catalog + direct import shortcut */}
                    {canEdit && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <label className="block text-[11px] font-bold text-slate-600">
                            Catalogo Codici Modello / Allest.
                          </label>
                          {onOpenCatalogImport && (
                            <button
                              type="button"
                              onClick={() => onOpenCatalogImport('modelli')}
                              className="inline-flex items-center gap-1 text-[10px] font-bold text-[#0B1F42] hover:text-[#B00014] cursor-pointer"
                            >
                              <FolderUp className="w-3 h-3" />
                              <span>Importa Codici</span>
                            </button>
                          )}
                        </div>
                        {matchingCatalogModels.length > 0 ? (
                          <select
                            defaultValue=""
                            onChange={(e) => {
                              const found = matchingCatalogModels.find(
                                (m) => m.id === e.target.value
                              );
                              if (found) handleSelectCatalogModel(found);
                              e.target.value = '';
                            }}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                          >
                            <option value="">
                              — Compila da catalogo ({matchingCatalogModels.length}) —
                            </option>
                            {matchingCatalogModels.map((m) => (
                              <option key={m.id} value={m.id}>
                                {[
                                  m.marca,
                                  m.codiceMvs ? `MVS ${m.codiceMvs}` : '',
                                  m.modello,
                                  m.codiceModello,
                                  m.allestimento,
                                  m.codiceAllestimento,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onOpenCatalogImport?.('modelli')}
                            disabled={!onOpenCatalogImport}
                            className="w-full px-3 py-2 rounded-xl border border-dashed border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-semibold text-slate-600 hover:text-[#0B1F42] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            <FolderUp className="w-3.5 h-3.5" />
                            <span>Importa Codici Modello &amp; Allestimento</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Codice MVS, Modello, Allestimento (+ Codice Modello / Allestimento solo Palmucci S.p.A.) */}
                  <div
                    className={`grid grid-cols-1 sm:grid-cols-2 ${
                      isNuova4m ? 'lg:grid-cols-3' : 'lg:grid-cols-5'
                    } gap-3`}
                  >
                    <div>
                      <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">
                        Codice MVS
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        list="bo-catalog-mvs-datalist"
                        value={draft.codiceMvs}
                        onChange={(e) => {
                          const val = e.target.value.toUpperCase();
                          const match = matchingCatalogModels.find(
                            (m) => (m.codiceMvs || '').toUpperCase() === val && val.length > 0
                          );
                          if (match) {
                            handleSelectCatalogModel({ ...match, codiceMvs: val });
                          } else {
                            setDraft((p) => ({ ...p, codiceMvs: val }));
                          }
                        }}
                        placeholder="es. 3191A23"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                      />
                      <datalist id="bo-catalog-mvs-datalist">
                        {uniqueCatalogMvs.map((code) => (
                          <option key={code} value={code} />
                        ))}
                      </datalist>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Modello (nome) *
                      </label>
                      <input
                        type="text"
                        required
                        disabled={!canEdit}
                        value={draft.modello}
                        onChange={(e) => setDraft((p) => ({ ...p, modello: e.target.value }))}
                        placeholder="es. Panda, 600, Avenger"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                      />
                    </div>

                    {!isNuova4m && (
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Codice Modello
                        </label>
                        <input
                          type="text"
                          disabled={!canEdit}
                          list="bo-catalog-model-codes-datalist"
                          value={draft.codiceModello}
                          onChange={(e) => {
                            const val = e.target.value.toUpperCase();
                            const match = matchingCatalogModels.find(
                              (m) => (m.codiceModello || '').toUpperCase() === val && val.length > 0
                            );
                            if (match) {
                              setDraft((p) => ({
                                ...p,
                                codiceModello: val,
                                modello: p.modello || match.modello,
                                codiceMvs: p.codiceMvs || match.codiceMvs || '',
                              }));
                            } else {
                              setDraft((p) => ({ ...p, codiceModello: val }));
                            }
                          }}
                          placeholder="es. 319"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                        />
                        <datalist id="bo-catalog-model-codes-datalist">
                          {uniqueCatalogModelCodes.map((code) => (
                            <option key={code} value={code} />
                          ))}
                        </datalist>
                      </div>
                    )}

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Allestimento (nome)
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={draft.allestimento}
                        onChange={(e) => setDraft((p) => ({ ...p, allestimento: e.target.value }))}
                        placeholder="es. Pandina, La Prima"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                      />
                    </div>

                    {!isNuova4m && (
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Codice Allestimento
                        </label>
                        <input
                          type="text"
                          disabled={!canEdit}
                          list="bo-catalog-trim-codes-datalist"
                          value={draft.codiceAllestimento}
                          onChange={(e) => {
                            const val = e.target.value.toUpperCase();
                            const match = matchingCatalogModels.find(
                              (m) =>
                                (m.codiceAllestimento || '').toUpperCase() === val && val.length > 0
                            );
                            if (match) {
                              setDraft((p) => ({
                                ...p,
                                codiceAllestimento: val,
                                allestimento: p.allestimento || match.allestimento,
                              }));
                            } else {
                              setDraft((p) => ({ ...p, codiceAllestimento: val }));
                            }
                          }}
                          placeholder="es. 1.0H-PND"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                        />
                        <datalist id="bo-catalog-trim-codes-datalist">
                          {uniqueCatalogTrimCodes.map((code) => (
                            <option key={code} value={code} />
                          ))}
                        </datalist>
                      </div>
                    )}
                  </div>

                  {/* Telaio (e Targa solo se NON Nuovo, senza alcun collegamento a CCF) */}
                  <div className={`grid grid-cols-1 ${isNew ? '' : 'sm:grid-cols-2'} gap-3.5`}>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Telaio (VIN)
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={draft.telaio}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, telaio: e.target.value.toUpperCase() }))
                        }
                        placeholder="es. ZFA3120000..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                      />
                    </div>

                    {!isNew && (
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 mb-1">
                          Targa
                        </label>
                        <input
                          type="text"
                          disabled={!canEdit}
                          value={draft.targa}
                          onChange={(e) =>
                            setDraft((p) => ({ ...p, targa: e.target.value.toUpperCase() }))
                          }
                          placeholder="es. GX123AB"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                        />
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </fieldset>

          {/* ================================================================
              SEZIONE 03 — SERVIZI ACCESSORI (tra 02 e 04)
          ================================================================ */}
          <fieldset className="border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <legend className="px-2 text-xs font-display font-extrabold uppercase tracking-wider text-[#0B1F42] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#B00014]" />
              <span>03. Servizi Accessori</span>
            </legend>

            {/* Quick-toggle service selector buttons */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-semibold text-slate-600">
                  Seleziona i servizi accessori inclusi nel contratto oppure aggiungi altri servizi:
                </div>
                {canEdit && onOpenCatalogImport && (
                  <button
                    type="button"
                    onClick={() => onOpenCatalogImport('servizi')}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0B1F42] hover:text-[#B00014] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Gestisci Catalogo Servizi</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {BO_DEFAULT_ACCESSORY_SERVICES.map((preset) => {
                  const active = draft.serviziAccessori.some((s) => s.code === preset.code);
                  return (
                    <button
                      key={preset.code}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => handleToggleDefaultAccessoryService(preset.code)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                        active
                          ? 'bg-[#0B1F42] text-white border-[#0B1F42]'
                          : 'bg-white text-[#0B1F42] border-slate-300 hover:border-[#0B1F42]'
                      }`}
                    >
                      {active ? (
                        <Check className="w-3.5 h-3.5 text-emerald-300" />
                      ) : (
                        <Plus className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      <span>{preset.nome}</span>
                      {preset.margineFisso && (
                        <span
                          className={`font-mono text-[10px] ${
                            active ? 'text-slate-300' : 'text-slate-400'
                          }`}
                        >
                          ({preset.marginePercentualeDefault}%)
                        </span>
                      )}
                    </button>
                  );
                })}

                {(catalog.serviziAccessoriCatalog || []).map((catItem) => {
                  const code = `CAT_${catItem.id.toUpperCase()}`;
                  const active = draft.serviziAccessori.some(
                    (s) =>
                      s.code === code ||
                      s.nome.trim().toLowerCase() === catItem.nome.trim().toLowerCase()
                  );
                  return (
                    <button
                      key={catItem.id}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => handleToggleCatalogAccessoryService(catItem)}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                        active
                          ? 'bg-[#0B1F42] text-white border-[#0B1F42]'
                          : 'bg-slate-50 text-[#0B1F42] border-slate-300 hover:border-[#0B1F42]'
                      }`}
                    >
                      {active ? (
                        <Check className="w-3.5 h-3.5 text-emerald-300" />
                      ) : (
                        <Plus className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      <span>{catItem.nome}</span>
                      {catItem.marginePercentualeDefault > 0 && (
                        <span
                          className={`font-mono text-[10px] ${
                            active ? 'text-slate-300' : 'text-slate-400'
                          }`}
                        >
                          ({catItem.marginePercentualeDefault}%)
                        </span>
                      )}
                    </button>
                  );
                })}

                {canEdit && draft.serviziAccessori.length < MAX_ACCESSORY_SERVICES_PER_SALE && (
                  <button
                    type="button"
                    onClick={handleAddCustomAccessoryService}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-[#0B1F42]/50 bg-white hover:bg-slate-50 text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#B00014]" />
                    <span>Aggiungi Altro Servizio</span>
                  </button>
                )}
              </div>
            </div>

            {customServiceSavedMsg && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2 text-xs font-semibold text-emerald-900">
                {customServiceSavedMsg}
              </div>
            )}

            {/* Selected Services Detailed Rows */}
            {draft.serviziAccessori.length > 0 && (
              <div className="space-y-2.5">
                {draft.serviziAccessori.map((srv, idx) => {
                  const isWarranty = srv.code === 'ESTENSIONE_GARANZIA';
                  const isInsideaFlexy = srv.code === 'INSIDEA_FLEXY';
                  const isInsideaLuxury = srv.code === 'INSIDEA_LUXURY';
                  const isInsideaShield = srv.code === 'INSIDEA_SHIELD_PACK';
                  const isInsidea = isInsideaFlexy || isInsideaLuxury || isInsideaShield;
                  const isCustom = !isWarranty && !isInsidea && !srv.code.startsWith('CAT_');
                  const computedMargin = computeAccessoryServiceMargin(
                    srv.importo,
                    srv.marginePercentuale,
                    srv.modalita
                  );
                  const canSaveToCatalog =
                    canEdit &&
                    isCustom &&
                    srv.nome.trim().length > 0 &&
                    !savedCatalogServiceNames.has(srv.nome.trim().toLowerCase());

                  return (
                    <div
                      key={srv.id}
                      className="bg-slate-50/80 border border-slate-200 rounded-xl p-3.5 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-extrabold text-[#0B1F42]">
                            {isCustom ? `Altro Servizio #${idx + 1}` : srv.nome}
                          </span>
                          {isInsidea && (
                            <span className="font-mono text-[10px] font-bold text-slate-500">
                              · Margine fisso 45%
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          {canSaveToCatalog && (
                            <button
                              type="button"
                              disabled={savingCustomServiceId === srv.id}
                              onClick={() => handleSaveCustomServiceToCatalog(srv)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0B1F42] hover:text-emerald-700 cursor-pointer disabled:opacity-50"
                            >
                              <BookmarkPlus className="w-3.5 h-3.5" />
                              <span>
                                {savingCustomServiceId === srv.id
                                  ? 'Salvataggio...'
                                  : 'Salva in elenco'}
                              </span>
                            </button>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => handleRemoveAccessoryServiceRow(idx)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#B00014] hover:underline cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Rimuovi</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {isWarranty ? (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                              Descrizione Estensione Garanzia (editabile)
                            </label>
                            <input
                              type="text"
                              disabled={!canEdit}
                              value={srv.descrizione}
                              onChange={(e) =>
                                handleUpdateAccessoryServiceRow(idx, {
                                  descrizione: e.target.value,
                                })
                              }
                              placeholder="es. Estensione +24 mesi / 100.000 km"
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                              Importo (€)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              disabled={!canEdit}
                              value={srv.importo || ''}
                              onChange={(e) =>
                                handleUpdateAccessoryServiceRow(idx, {
                                  importo: parseFloat(e.target.value) || 0,
                                })
                              }
                              placeholder="0.00"
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs font-bold text-right text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                            />
                          </div>
                        </div>
                      ) : isInsidea ? (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                              {isInsideaFlexy
                                ? 'Scelta Omaggio o Vendita'
                                : 'Modalità (default Venduta)'}
                            </label>
                            <div className="grid grid-cols-2 gap-1.5">
                              {(
                                [
                                  ['VENDITA', 'Vendita'],
                                  ['OMAGGIO', 'Omaggio'],
                                ] as Array<[BackOfficeAccessoryServiceMode, string]>
                              ).map(([modeVal, label]) => (
                                <button
                                  key={modeVal}
                                  type="button"
                                  disabled={!canEdit}
                                  onClick={() =>
                                    handleUpdateAccessoryServiceRow(idx, { modalita: modeVal })
                                  }
                                  className={`py-2 px-2 rounded-lg border text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                                    srv.modalita === modeVal
                                      ? modeVal === 'OMAGGIO'
                                        ? 'bg-amber-600 text-white border-amber-600'
                                        : 'bg-[#0B1F42] text-white border-[#0B1F42]'
                                      : 'bg-white text-slate-600 border-slate-300 hover:border-[#0B1F42]'
                                  }`}
                                >
                                  {label}
                                </button>
                              ))}
                            </div>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                              Importo (€)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              disabled={!canEdit}
                              value={srv.importo || ''}
                              onChange={(e) =>
                                handleUpdateAccessoryServiceRow(idx, {
                                  importo: parseFloat(e.target.value) || 0,
                                })
                              }
                              placeholder="0.00"
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs font-bold text-right text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold uppercase text-emerald-800 mb-1">
                              Margine 45% dell&apos;importo
                            </label>
                            <div className="px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50/70 font-mono text-xs font-extrabold text-right text-emerald-800 tabular-nums">
                              {srv.modalita === 'OMAGGIO'
                                ? 'Omaggio (€ 0,00)'
                                : formatEuro(computedMargin)}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 items-end">
                          <div className="lg:col-span-2">
                            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                              Nome Servizio *
                            </label>
                            <input
                              type="text"
                              required
                              disabled={!canEdit}
                              value={srv.nome}
                              onChange={(e) =>
                                handleUpdateAccessoryServiceRow(idx, { nome: e.target.value })
                              }
                              placeholder="es. Pacchetto Manutenzione, Antifurto..."
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#0B1F42]"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                              Descrizione
                            </label>
                            <input
                              type="text"
                              disabled={!canEdit}
                              value={srv.descrizione}
                              onChange={(e) =>
                                handleUpdateAccessoryServiceRow(idx, {
                                  descrizione: e.target.value,
                                })
                              }
                              placeholder="Dettaglio..."
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-[#0B1F42]"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                              Modalità
                            </label>
                            <select
                              disabled={!canEdit}
                              value={srv.modalita}
                              onChange={(e) =>
                                handleUpdateAccessoryServiceRow(idx, {
                                  modalita: e.target.value as BackOfficeAccessoryServiceMode,
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#0B1F42]"
                            >
                              <option value="VENDITA">Vendita</option>
                              <option value="OMAGGIO">Omaggio</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-600 mb-1">
                              Importo (€)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              disabled={!canEdit}
                              value={srv.importo || ''}
                              onChange={(e) =>
                                handleUpdateAccessoryServiceRow(idx, {
                                  importo: parseFloat(e.target.value) || 0,
                                })
                              }
                              placeholder="0.00"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs font-bold text-right text-[#0B1F42]"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold uppercase text-emerald-800 mb-1">
                              Marg. % ({formatEuro(computedMargin)})
                            </label>
                            <input
                              type="number"
                              min={0}
                              max={100}
                              step="0.5"
                              disabled={!canEdit}
                              value={srv.marginePercentuale || ''}
                              onChange={(e) =>
                                handleUpdateAccessoryServiceRow(idx, {
                                  marginePercentuale: parseFloat(e.target.value) || 0,
                                })
                              }
                              placeholder="0"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white font-mono text-xs font-bold text-right text-emerald-800"
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Totals Bar for Servizi Accessori */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs">
                  <span className="font-bold text-slate-600">
                    Riepilogo Servizi Accessori ({accessorySummary.count})
                  </span>
                  <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                    <div>
                      <span className="text-slate-500">Totale Venduto: </span>
                      <strong className="text-[#0B1F42]">
                        {formatEuro(accessorySummary.totaleServiziAccessori)}
                      </strong>
                    </div>
                    <div>
                      <span className="text-emerald-800">Totale Margine: </span>
                      <strong className="text-emerald-700">
                        {formatEuro(accessorySummary.totaleMargineServiziAccessori)}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </fieldset>

          {/* ================================================================
              SEZIONE 04 — PAGAMENTO, FATTURATO, DELTA & PERMUTA / RESO
          ================================================================ */}
          <fieldset className="border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <legend className="px-2 text-xs font-display font-extrabold uppercase tracking-wider text-[#0B1F42]">
              04. Pagamento, Fatturato, Delta &amp; Permuta
            </legend>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {/* Tipo Pagamento */}
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Tipo di Pagamento *
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(
                    ['CONTANTI', 'FINANZIAMENTO', 'LEASING', 'NOLEGGIO'] as BackOfficeSalePaymentMethod[]
                  ).map((method) => (
                    <button
                      key={method}
                      type="button"
                      disabled={!canEdit}
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          modalitaPagamento: method,
                          finanziaria: method === 'CONTANTI' ? '' : p.finanziaria,
                        }))
                      }
                      className={`py-2 px-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                        draft.modalitaPagamento === method
                          ? 'bg-[#0B1F42] text-white border-[#0B1F42]'
                          : 'bg-white text-slate-600 border-slate-300 hover:border-[#0B1F42]'
                      }`}
                    >
                      {BO_SALE_PAYMENT_LABELS[method]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Fatturato (€) */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Fatturato (€)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  disabled={!canEdit}
                  value={draft.fatturato || ''}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value) || 0;
                    setDraft((p) => ({ ...p, fatturato: val, prezzoVendita: val }));
                  }}
                  placeholder="0.00"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs text-right text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                />
              </div>

              {/* Delta (€) */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  Delta (€)
                </label>
                <input
                  type="number"
                  step="0.01"
                  disabled={!canEdit}
                  value={draft.delta || ''}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, delta: parseFloat(e.target.value) || 0 }))
                  }
                  placeholder="0.00"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs text-right text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                />
              </div>
            </div>

            {/* Permuta Toggle & Detailed Trade-In Panel */}
            <div className="pt-3 border-t border-slate-100 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-[#0B1F42]">Esiste Vettura in Permuta?</div>
                  <div className="text-[11px] text-slate-500">
                    Attiva per inserire brand, modello, targa, data immatricolazione, destinazione
                    e intestatario della vettura in permuta.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {(
                    [
                      [false, 'NO'],
                      [true, 'SÌ — Inserisci Vettura in Permuta'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={label}
                      type="button"
                      disabled={!canEdit}
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          hasPermuta: val,
                          permutaDestinazione: val ? p.permutaDestinazione || 'VENDITA' : '',
                          valorePermuta: val ? p.valorePermuta : 0,
                          hasRottamazione: val ? p.permutaDestinazione === 'ROTTAMAZIONE' : false,
                          permutaIntestatarioDiverso: val ? p.permutaIntestatarioDiverso : false,
                        }))
                      }
                      className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                        draft.hasPermuta === val
                          ? 'bg-[#0B1F42] text-white border-[#0B1F42]'
                          : 'bg-white text-slate-600 border-slate-300 hover:border-[#0B1F42]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {draft.hasPermuta && (
                <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 space-y-3.5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Brand Vettura in Permuta
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={draft.permutaMarca}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, permutaMarca: e.target.value.toUpperCase() }))
                        }
                        placeholder="es. FIAT"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Modello Vettura in Permuta
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={draft.permutaModello}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, permutaModello: e.target.value }))
                        }
                        placeholder="es. Punto 1.2"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Targa Vettura in Permuta
                      </label>
                      <input
                        type="text"
                        disabled={!canEdit}
                        value={draft.permutaTarga}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, permutaTarga: e.target.value.toUpperCase() }))
                        }
                        placeholder="es. FA987ZZ"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Data Imm. Vettura in Permuta
                      </label>
                      <input
                        type="date"
                        disabled={!canEdit}
                        value={draft.permutaDataImmatricolazione}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            permutaDataImmatricolazione: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-end">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Destinazione Vettura in Permuta
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {(['VENDITA', 'ROTTAMAZIONE'] as BackOfficeTradeInDestination[]).map(
                          (dest) => (
                            <button
                              key={dest}
                              type="button"
                              disabled={!canEdit}
                              onClick={() =>
                                setDraft((p) => ({
                                  ...p,
                                  permutaDestinazione: dest,
                                  hasRottamazione: dest === 'ROTTAMAZIONE',
                                }))
                              }
                              className={`py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                                (draft.permutaDestinazione || 'VENDITA') === dest
                                  ? dest === 'ROTTAMAZIONE'
                                    ? 'bg-[#B00014] text-white border-[#B00014]'
                                    : 'bg-[#0B1F42] text-white border-[#0B1F42]'
                                  : 'bg-white text-slate-600 border-slate-300 hover:border-[#0B1F42]'
                              }`}
                            >
                              {BO_TRADEIN_DESTINATION_LABELS[dest]}
                            </button>
                          )
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Valore Permuta (€)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        disabled={!canEdit}
                        value={draft.valorePermuta || ''}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            valorePermuta: parseFloat(e.target.value) || 0,
                          }))
                        }
                        placeholder="0.00"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs text-right text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Intestatario vettura in permuta diverso?
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        {(
                          [
                            [false, 'NO (Stesso)'],
                            [true, 'SÌ (Diverso)'],
                          ] as const
                        ).map(([val, label]) => (
                          <button
                            key={label}
                            type="button"
                            disabled={!canEdit}
                            onClick={() =>
                              setDraft((p) => ({
                                ...p,
                                permutaIntestatarioDiverso: val,
                                permutaGradoParentela: val ? p.permutaGradoParentela : '',
                                permutaIntestatarioNome: val ? p.permutaIntestatarioNome : '',
                              }))
                            }
                            className={`py-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${
                              draft.permutaIntestatarioDiverso === val
                                ? 'bg-[#0B1F42] text-white border-[#0B1F42]'
                                : 'bg-white text-slate-600 border-slate-300 hover:border-[#0B1F42]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {draft.permutaIntestatarioDiverso && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2 border-t border-slate-200/80">
                      <div>
                        <label className="block text-[11px] font-bold text-[#B00014] mb-1">
                          Grado di Parentela *
                        </label>
                        <input
                          type="text"
                          required
                          disabled={!canEdit}
                          list="bo-parentela-datalist"
                          value={draft.permutaGradoParentela}
                          onChange={(e) =>
                            setDraft((p) => ({ ...p, permutaGradoParentela: e.target.value }))
                          }
                          placeholder="es. Coniuge, Figlio, Genitore..."
                          className="w-full px-3 py-2 rounded-xl border border-[#B00014]/50 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                        />
                        <datalist id="bo-parentela-datalist">
                          {BO_GRADO_PARENTELA_OPTIONS.map((opt) => (
                            <option key={opt} value={opt} />
                          ))}
                        </datalist>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-[#B00014] mb-1">
                          Nome e Cognome Intestatario Vettura in Permuta *
                        </label>
                        <input
                          type="text"
                          required
                          disabled={!canEdit}
                          value={draft.permutaIntestatarioNome}
                          onChange={(e) =>
                            setDraft((p) => ({ ...p, permutaIntestatarioNome: e.target.value }))
                          }
                          placeholder="es. Bianchi Anna"
                          className="w-full px-3 py-2 rounded-xl border border-[#B00014]/50 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </fieldset>

          {/* ================================================================
              AREA RISERVATA F&I MANAGER (visibile solo in Piattaforma 2° F&I)
          ================================================================ */}
          {showFiSection && (
            <fieldset className="border-2 border-[#0B1F42]/25 bg-[#F8FAFC] rounded-2xl p-4 sm:p-5 space-y-3.5">
              <legend className="px-2 text-xs font-display font-extrabold uppercase tracking-wider text-[#0B1F42] flex items-center gap-1.5">
                {isFiManager ? (
                  <ShieldCheck className="w-3.5 h-3.5 text-[#B00014]" />
                ) : (
                  <Lock className="w-3.5 h-3.5 text-slate-500" />
                )}
                <span>
                  Area Riservata F&amp;I Manager ({BO_SALE_PAYMENT_LABELS[draft.modalitaPagamento]})
                </span>
              </legend>

              {isFiManager ? (
                <div className="space-y-3.5">
                  <div className="text-[11px] text-slate-600">
                    Accesso esclusivo <strong>F&amp;I Manager</strong> per inserimento dati
                    finanziamento, servizi abbinati e remuneratività.
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">
                        Società Finanziaria / Locatore
                      </label>
                      <input
                        type="text"
                        list="bo-fi-finanziarie-list"
                        value={draft.fiFinanziaria}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            fiFinanziaria: e.target.value,
                            finanziaria: e.target.value,
                          }))
                        }
                        placeholder="es. Stellantis Financial Services"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                      />
                      <datalist id="bo-fi-finanziarie-list">
                        {BO_FINANZIARIA_OPTIONS.map((opt) => (
                          <option key={opt} value={opt} />
                        ))}
                      </datalist>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">
                        Importo Finanziato (€)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={draft.fiImportoFinanziato || ''}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            fiImportoFinanziato: parseFloat(e.target.value) || 0,
                          }))
                        }
                        placeholder="0.00"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs text-right text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">
                        Durata (mesi)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={180}
                        step={1}
                        value={draft.fiDurataMesi || ''}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            fiDurataMesi: parseInt(e.target.value, 10) || 0,
                          }))
                        }
                        placeholder="es. 36 / 48 / 60"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs text-right text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#B00014] mb-1">
                        Remuneratività F&amp;I (€)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={draft.fiRemunerativita || ''}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            fiRemunerativita: parseFloat(e.target.value) || 0,
                          }))
                        }
                        placeholder="0.00"
                        className="w-full px-3 py-2 rounded-xl border border-[#B00014]/50 bg-white font-mono text-xs font-bold text-right text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">
                        Servizi Abbinati (CVT, CPI, Garanzia, Manutenzione...)
                      </label>
                      <input
                        type="text"
                        value={draft.fiServizi}
                        onChange={(e) => setDraft((p) => ({ ...p, fiServizi: e.target.value }))}
                        placeholder="es. CVT 36m + Credito Protetto + Estensione Garanzia"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">
                        Note Riservate F&amp;I
                      </label>
                      <input
                        type="text"
                        value={draft.fiNote}
                        onChange={(e) => setDraft((p) => ({ ...p, fiNote: e.target.value }))}
                        placeholder="Appunti su provvigioni, campagna finanziaria o liquidazione..."
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 flex items-start gap-3">
                  <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  <div className="space-y-1 text-xs">
                    <div className="font-bold text-[#0B1F42]">
                      Sezione gestita esclusivamente dall’F&amp;I Manager
                    </div>
                    <p className="text-slate-500">
                      Per i contratti{' '}
                      <strong>{BO_SALE_PAYMENT_LABELS[draft.modalitaPagamento]}</strong>, i dati
                      del finanziamento, i servizi abbinati e la remuneratività sono compilabili e
                      modificabili solo dall’F&amp;I Manager.
                    </p>
                  </div>
                </div>
              )}
            </fieldset>
          )}

          {/* ================================================================
              SEZIONE 05 & 06 — REPARTO VENDITE: OCF (DATA & NUMERO) + ACCANTONAMENTO CAMPAGNE
          ================================================================ */}
          {!isManualImmatricolato && (
            <>
              <fieldset className="border-2 border-[#0B1F42]/20 bg-slate-50/60 rounded-2xl p-4 sm:p-5 space-y-3.5">
                <legend className="px-2 text-xs font-display font-extrabold uppercase tracking-wider text-[#0B1F42]">
                  05. OCF — Data, Numero OCF &amp; Importo Fattura Acquisto
                </legend>

                <p className="text-[11px] text-slate-600">
                  Inserisci i riferimenti OCF e l’Importo Fattura Acquisto del veicolo (utilizzato
                  anche come base di calcolo per eventuali campagne in percentuale nella Sezione
                  06).
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">
                      Data OCF
                    </label>
                    <input
                      type="date"
                      disabled={!canEdit}
                      value={draft.dataOcf}
                      onChange={(e) => setDraft((p) => ({ ...p, dataOcf: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">
                      Numero OCF
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      disabled={!canEdit}
                      value={draft.numeroOcf}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, numeroOcf: e.target.value.toUpperCase() }))
                      }
                      placeholder="es. OCF-2026/00145"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs font-bold uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">
                      Importo Fattura Acquisto (€)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      disabled={!canEdit}
                      value={draft.importoFatturaAcquisto || ''}
                      onChange={(e) => handlePurchaseInvoiceChange(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs font-bold text-right text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                    />
                  </div>
                </div>
              </fieldset>

              <fieldset className="border-2 border-[#0B1F42]/20 bg-white rounded-2xl p-4 sm:p-5 space-y-4">
                <legend className="px-2 text-xs font-display font-extrabold uppercase tracking-wider text-[#0B1F42]">
                  06. Accantonamento Campagne &amp; Premi ({(draft.campagne || []).length})
                </legend>

                {draft.canaleVendita === 'USATO' || draft.canaleVendita === 'KM0' ? (
                  <div className="border border-slate-200 bg-slate-50 rounded-xl px-4 py-3 text-xs text-slate-600">
                    {draft.canaleVendita === 'USATO' ? (
                      <span>
                        Per il canale <strong>Usato</strong> non sono previsti accantonamenti
                        campagne Casa Madre.
                      </span>
                    ) : (
                      <span>
                        Per i veicoli <strong>KM Zero</strong> venduti a cliente, le campagne Casa
                        Madre sono accantonate sull’auto-immatricolazione aziendale in{' '}
                        <strong>b) Immatricolato</strong> e gestite in{' '}
                        <strong>c) Incasso Campagne e Premi</strong>.
                      </span>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] text-slate-600">
                        Accantona le campagne distinguendo tra <strong>Automatica</strong> e{' '}
                        <strong>A richiesta</strong>, inserendo un importo fisso (€) oppure una{' '}
                        <strong>percentuale (%)</strong> calcolata sull’Importo Fattura Acquisto.
                      </p>
                      <div className="flex items-center gap-3">
                        <div className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                          <span className="text-slate-500">Totale accantonato: </span>
                          <strong className="font-mono tabular-nums text-[#0B1F42]">
                            {formatEuro(totaleCampagneAtteso)}
                          </strong>
                        </div>
                        {canEdit && (draft.campagne || []).length < MAX_CAMPAIGNS_PER_SALE && (
                          <button
                            type="button"
                            onClick={handleAddCampaignRow}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#0B1F42] text-[#0B1F42] hover:bg-[#0B1F42] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Accantona Campagna</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {(draft.campagne || []).length === 0 ? (
                      <div className="border border-dashed border-slate-300 rounded-xl px-4 py-4 text-center text-xs text-slate-500">
                        Nessuna campagna accantonata. Clicca <strong>Accantona Campagna</strong> per
                        inserire gli importi previsti da incassare.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {(draft.campagne || []).map((c, idx) => {
                          const gestione: BackOfficeCampaignManagementMode =
                            c.modalitaGestione === 'AUTOMATICA' ? 'AUTOMATICA' : 'A_RICHIESTA';
                          const calcMode: BackOfficeCampaignCalcMode =
                            c.modalitaCalcolo === 'PERCENTUALE' ? 'PERCENTUALE' : 'IMPORTO_FISSO';
                          const invoiceAmount = Number(draft.importoFatturaAcquisto) || 0;
                          const calculatedAmount =
                            calcMode === 'PERCENTUALE'
                              ? computeCampaignAmountFromInvoice(
                                  invoiceAmount,
                                  c.percentualeSuFattura ?? 0
                                )
                              : Number(c.importoAtteso) || 0;

                          return (
                            <div
                              key={c.id}
                              className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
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
                                      const active = gestione === mode;
                                      return (
                                        <button
                                          key={mode}
                                          type="button"
                                          disabled={!canEdit}
                                          onClick={() =>
                                            handleUpdateCampaignRow(c.id, {
                                              modalitaGestione: mode,
                                            })
                                          }
                                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer disabled:cursor-not-allowed ${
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

                                  <div
                                    className="inline-flex items-center p-0.5 bg-white rounded-lg border border-slate-300"
                                    role="group"
                                    aria-label="Modalità calcolo campagna"
                                  >
                                    <button
                                      type="button"
                                      disabled={!canEdit}
                                      onClick={() =>
                                        handleUpdateCampaignRow(c.id, {
                                          modalitaCalcolo: 'IMPORTO_FISSO',
                                          percentualeSuFattura: 0,
                                        })
                                      }
                                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                                        calcMode === 'IMPORTO_FISSO'
                                          ? 'bg-[#0B1F42] text-white'
                                          : 'text-slate-600 hover:text-[#0B1F42]'
                                      }`}
                                    >
                                      € Importo fisso
                                    </button>
                                    <button
                                      type="button"
                                      disabled={!canEdit}
                                      onClick={() =>
                                        handleUpdateCampaignRow(c.id, {
                                          modalitaCalcolo: 'PERCENTUALE',
                                          percentualeSuFattura: c.percentualeSuFattura || 0,
                                        })
                                      }
                                      className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors cursor-pointer disabled:cursor-not-allowed ${
                                        calcMode === 'PERCENTUALE'
                                          ? 'bg-[#B00014] text-white'
                                          : 'text-slate-600 hover:text-[#0B1F42]'
                                      }`}
                                    >
                                      % su Fattura Acquisto
                                    </button>
                                  </div>
                                </div>

                                {canEdit && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveCampaignRow(c.id)}
                                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#B00014] hover:underline cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>Rimuovi</span>
                                  </button>
                                )}
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                                <div>
                                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                    Tipologia
                                  </label>
                                  <select
                                    disabled={!canEdit}
                                    value={c.tipologia}
                                    onChange={(e) =>
                                      handleUpdateCampaignRow(c.id, {
                                        tipologia: e.target.value as BackOfficeCampaignType,
                                      })
                                    }
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#0B1F42] disabled:bg-slate-50"
                                  >
                                    {(
                                      Object.keys(BO_CAMPAIGN_TYPE_LABELS) as BackOfficeCampaignType[]
                                    ).map((tp) => (
                                      <option key={tp} value={tp}>
                                        {BO_CAMPAIGN_TYPE_LABELS[tp]}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                <div>
                                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                    Codice Campagna
                                  </label>
                                  <input
                                    type="text"
                                    disabled={!canEdit}
                                    value={c.codiceCampagna}
                                    onChange={(e) =>
                                      handleUpdateCampaignRow(c.id, {
                                        codiceCampagna: e.target.value.toUpperCase(),
                                      })
                                    }
                                    placeholder="es. CMP-2026-04"
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs uppercase text-[#0B1F42] disabled:bg-slate-50"
                                  />
                                </div>

                                <div>
                                  <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                    Descrizione
                                  </label>
                                  <input
                                    type="text"
                                    disabled={!canEdit}
                                    value={c.descrizione}
                                    onChange={(e) =>
                                      handleUpdateCampaignRow(c.id, { descrizione: e.target.value })
                                    }
                                    placeholder="es. Campagna Casa Madre / Permuta"
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-[#0B1F42] disabled:bg-slate-50"
                                  />
                                </div>

                                {calcMode === 'PERCENTUALE' ? (
                                  <div>
                                    <label className="block text-[10px] font-bold uppercase text-[#B00014] mb-1">
                                      % su Fattura Acquisto
                                    </label>
                                    <div className="flex items-center gap-1.5">
                                      <div className="relative flex-1">
                                        <input
                                          type="number"
                                          min={0}
                                          max={100}
                                          step="0.01"
                                          disabled={!canEdit}
                                          value={c.percentualeSuFattura || ''}
                                          onChange={(e) =>
                                            handleUpdateCampaignRow(c.id, {
                                              percentualeSuFattura:
                                                parseFloat(e.target.value) || 0,
                                            })
                                          }
                                          placeholder="0.00"
                                          className="w-full pl-2.5 pr-6 py-1.5 rounded-lg border border-[#B00014]/50 bg-white font-mono text-xs text-right font-bold text-[#0B1F42] disabled:bg-slate-50"
                                        />
                                        <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-500">
                                          %
                                        </span>
                                      </div>
                                      <div
                                        className="px-2 py-1.5 rounded-lg bg-white border border-slate-200 font-mono text-xs font-extrabold text-[#0B1F42] whitespace-nowrap tabular-nums"
                                        title="Importo calcolato su Importo Fattura Acquisto"
                                      >
                                        = {formatEuro(calculatedAmount)}
                                      </div>
                                    </div>
                                    {invoiceAmount <= 0 && (
                                      <p className="text-[10px] font-semibold text-amber-700 mt-1">
                                        Inserisci l’Importo Fattura Acquisto in Sezione 05 per il
                                        calcolo automatico.
                                      </p>
                                    )}
                                  </div>
                                ) : (
                                  <div>
                                    <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                                      Importo Accantonato (€)
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      step="0.01"
                                      disabled={!canEdit}
                                      value={c.importoAtteso || ''}
                                      onChange={(e) =>
                                        handleUpdateCampaignRow(c.id, {
                                          importoAtteso: parseFloat(e.target.value) || 0,
                                        })
                                      }
                                      placeholder="0.00"
                                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs text-right font-bold text-[#0B1F42] disabled:bg-slate-50"
                                    />
                                  </div>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </fieldset>
            </>
          )}

          {/* ================================================================
              SEZIONE 05 & 06 — DATI IMMATRICOLAZIONE & CAMPAGNE (solo Immatricolato Manuale)
          ================================================================ */}
          {isManualImmatricolato && (
            <>
              <fieldset className="border-2 border-[#0B1F42]/25 bg-slate-50/60 rounded-2xl p-4 sm:p-5 space-y-4">
                <legend className="px-2 text-xs font-display font-extrabold uppercase tracking-wider text-[#0B1F42]">
                  05. Dati Immatricolazione, CCF, Targa &amp; OCF
                </legend>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div>
                    <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">
                      Data Immatricolazione *
                    </label>
                    <input
                      type="date"
                      required
                      disabled={!canEdit}
                      value={draft.dataImmatricolazione}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, dataImmatricolazione: e.target.value }))
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#0B1F42] mb-1">
                      TARGA
                    </label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={draft.targa}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, targa: e.target.value.toUpperCase() }))
                      }
                      placeholder="es. GX123AB"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs font-bold uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#B00014] mb-1">CCF</label>
                    <input
                      type="text"
                      disabled={!canEdit}
                      value={draft.numeroCcf}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, numeroCcf: e.target.value.toUpperCase() }))
                      }
                      placeholder="es. CCF-2026/0145"
                      className="w-full px-3 py-2 rounded-xl border border-[#B00014]/45 bg-white font-mono text-xs font-bold uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-[#B00014] mb-1">
                      DATA CCF
                    </label>
                    <input
                      type="date"
                      disabled={!canEdit}
                      value={draft.dataCcf}
                      onChange={(e) => setDraft((p) => ({ ...p, dataCcf: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-[#B00014]/45 bg-white text-xs font-semibold text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Data OCF (opz.)
                    </label>
                    <input
                      type="date"
                      disabled={!canEdit}
                      value={draft.dataOcf}
                      onChange={(e) => setDraft((p) => ({ ...p, dataOcf: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">
                      Numero OCF (opz.)
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      disabled={!canEdit}
                      value={draft.numeroOcf}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, numeroOcf: e.target.value.toUpperCase() }))
                      }
                      placeholder="es. OCF-2026/00145"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-xs font-bold uppercase text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
                    />
                  </div>
                </div>
              </fieldset>

              <fieldset className="border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
                <legend className="px-2 text-xs font-display font-extrabold uppercase tracking-wider text-[#0B1F42]">
                  06. Accantonamento Campagne &amp; Premi da Incassare ({(draft.campagne || []).length})
                </legend>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-slate-600">
                    Inserisci le campagne Casa Madre / ripianamenti previsti (potrai gestire gli
                    incassi con documento fiscale in <strong>c) Incasso Campagne e Premi</strong>).
                  </p>
                  <div className="flex items-center gap-3">
                    <div className="px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                      <span className="text-slate-500">Totale previsto: </span>
                      <strong className="font-mono tabular-nums text-[#0B1F42]">
                        {formatEuro(totaleCampagneAtteso)}
                      </strong>
                    </div>
                    {canEdit && (draft.campagne || []).length < MAX_CAMPAIGNS_PER_SALE && (
                      <button
                        type="button"
                        onClick={handleAddCampaignRow}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#0B1F42] text-[#0B1F42] hover:bg-[#0B1F42] hover:text-white text-xs font-bold transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Aggiungi Campagna</span>
                      </button>
                    )}
                  </div>
                </div>

                {(draft.campagne || []).length === 0 ? (
                  <div className="border border-dashed border-slate-200 rounded-xl px-4 py-4 text-center text-xs text-slate-500">
                    Nessuna campagna inserita. Clicca <strong>Aggiungi Campagna</strong> oppure
                    aggiungila in seguito da <strong>c) Incasso Campagne e Premi</strong>.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {(draft.campagne || []).map((c, idx) => (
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
                                    disabled={!canEdit}
                                    onClick={() =>
                                      handleUpdateCampaignRow(c.id, { modalitaGestione: mode })
                                    }
                                    className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition-colors cursor-pointer disabled:cursor-not-allowed ${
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
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => handleRemoveCampaignRow(c.id)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#B00014] hover:underline cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Rimuovi</span>
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                              Tipologia
                            </label>
                            <select
                              disabled={!canEdit}
                              value={c.tipologia}
                              onChange={(e) =>
                                handleUpdateCampaignRow(c.id, {
                                  tipologia: e.target.value as BackOfficeCampaignType,
                                })
                              }
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-[#0B1F42] disabled:bg-slate-50"
                            >
                              {(
                                Object.keys(BO_CAMPAIGN_TYPE_LABELS) as BackOfficeCampaignType[]
                              ).map((tp) => (
                                <option key={tp} value={tp}>
                                  {BO_CAMPAIGN_TYPE_LABELS[tp]}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                              Codice Campagna
                            </label>
                            <input
                              type="text"
                              disabled={!canEdit}
                              value={c.codiceCampagna}
                              onChange={(e) =>
                                handleUpdateCampaignRow(c.id, {
                                  codiceCampagna: e.target.value.toUpperCase(),
                                })
                              }
                              placeholder="es. CMP-2025-12"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs uppercase text-[#0B1F42] disabled:bg-slate-50"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                              Descrizione
                            </label>
                            <input
                              type="text"
                              disabled={!canEdit}
                              value={c.descrizione}
                              onChange={(e) =>
                                handleUpdateCampaignRow(c.id, { descrizione: e.target.value })
                              }
                              placeholder="es. Campagna Casa Madre / Permuta"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs text-[#0B1F42] disabled:bg-slate-50"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                              Importo Previsto (€)
                            </label>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              disabled={!canEdit}
                              value={c.importoAtteso || ''}
                              onChange={(e) =>
                                handleUpdateCampaignRow(c.id, {
                                  importoAtteso: parseFloat(e.target.value) || 0,
                                })
                              }
                              placeholder="0.00"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono text-xs text-right font-bold text-[#0B1F42] disabled:bg-slate-50"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </fieldset>
            </>
          )}

          {/* Note Back Office (sempre disponibile su tutti i canali) */}
          <div className="border border-slate-200 rounded-2xl p-4 sm:p-5">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">
              Note Back Office
            </label>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={draft.noteBackOffice}
              onChange={(e) => setDraft((p) => ({ ...p, noteBackOffice: e.target.value }))}
              placeholder="Eventuali annotazioni operative..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none disabled:bg-slate-50"
            />
          </div>

            </div>
          </div>

          {/* Sticky Full-Screen Footer Controls */}
          <footer className="px-4 sm:px-8 py-3.5 bg-white border-t border-slate-200 shrink-0">
            <div className="max-w-7xl mx-auto w-full flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{canEdit ? 'Annulla e Torna indietro' : 'Torna indietro'}</span>
                </button>
                {editingSaleId && isBackOfficeOwnerAdmin(userProfile) && (
                  confirmDeleteInModal ? (
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-[#B00014]">
                        Confermi eliminazione definitiva?
                      </span>
                      <button
                        type="button"
                        disabled={deleting}
                        onClick={onDelete}
                        className="px-3 py-1.5 rounded-lg bg-[#B00014] hover:bg-red-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        {deleting ? 'Elimino...' : 'Sì, elimina'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteInModal(false)}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-600 cursor-pointer whitespace-nowrap"
                      >
                        Annulla
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteInModal(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-[#B00014] hover:bg-red-50 cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Elimina Vendita</span>
                    </button>
                  )
                )}
              </div>

              {canEdit && (
                <button
                  type="submit"
                  disabled={saving}
                  className={`px-6 py-2.5 rounded-xl text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 shadow-xs whitespace-nowrap shrink-0 ${
                    isCrossMonthVariation
                      ? 'bg-[#B00014] hover:bg-red-800'
                      : 'bg-[#0B1F42] hover:bg-[#B00014]'
                  }`}
                >
                  {saving
                    ? 'Salvataggio...'
                    : isManualImmatricolato
                      ? editingSaleId
                        ? 'Salva Modifiche Immatricolato'
                        : 'Salva Immatricolato Manuale'
                      : isCrossMonthVariation
                        ? `Conferma Variazione (Storna + Genera ${contractPreview.prefix}••••)`
                        : editingSaleId
                          ? isSameMonthVariation
                            ? 'Salva Variazione Contratto'
                            : 'Salva Modifiche'
                          : `Salva e Genera ${contractPreview.prefix}••••`}
                </button>
              )}
            </div>
          </footer>
        </form>
      </div>
    </div>
  );
};
