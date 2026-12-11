import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  Link2,
  Loader2,
  Plus,
  Printer,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  DIP_CATEGORY_META,
  DIP_PROVIDERS_CATALOG,
  type DipPolicyItem,
  type DipProviderConfig,
} from '../../data/dipCatalogData';
import {
  MAX_DIP_PDF_BYTES,
  createDipDocument,
  deleteDipDocument,
  downloadDipPdf,
  resolveDipPdfBlobUrl,
  subscribeDipDocuments,
  validateDipPdfFile,
  type ValidatedDipPdfFile,
} from '../../services/dipDocumentService';
import type {
  DipDocumentDoc,
  DipPolicyCategory,
  DipProviderId,
  DipSourceType,
  UserProfileDoc,
} from '../../types';
import { FinanziariaLogo } from '../BrandLogos';

interface DipAssicurativiWorkspaceProps {
  userProfile: UserProfileDoc;
  canManageDip: boolean;
  insuranceDriveUrl?: string;
}

type CategoryFilter = 'ALL' | DipPolicyCategory;

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(0)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export const DipAssicurativiWorkspace: React.FC<DipAssicurativiWorkspaceProps> = ({
  userProfile,
  canManageDip,
  insuranceDriveUrl,
}) => {
  const [selectedProviderId, setSelectedProviderId] = useState<DipProviderId>('inside_2_0');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL');
  const [expandedPolicyIds, setExpandedPolicyIds] = useState<Record<string, boolean>>({});
  const [allExpanded, setAllExpanded] = useState(false);

  // Cloud uploaded D.I.P. PDFs & external links
  const [cloudDocs, setCloudDocs] = useState<DipDocumentDoc[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [docsError, setDocsError] = useState<string | null>(null);

  // Upload modal state (Admin / Excel Manager)
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadProvider, setUploadProvider] = useState<DipProviderId>('inside_2_0');
  const [uploadCategory, setUploadCategory] = useState<DipPolicyCategory>('CVT');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadInsurer, setUploadInsurer] = useState('');
  const [uploadEdition, setUploadEdition] = useState('Ed. 2026');
  const [uploadNotes, setUploadNotes] = useState('');
  const [uploadSourceType, setUploadSourceType] = useState<DipSourceType>('PDF_UPLOAD');
  const [uploadExternalUrl, setUploadExternalUrl] = useState('');
  const [uploadFileMeta, setUploadFileMeta] = useState<ValidatedDipPdfFile | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  // Delete confirmation & PDF preview modal
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<{
    doc: DipDocumentDoc;
    blobUrl: string;
  } | null>(null);

  // Subscribe to cloud D.I.P. documents
  useEffect(() => {
    setLoadingDocs(true);
    setDocsError(null);
    const unsub = subscribeDipDocuments(
      (items) => {
        setCloudDocs(items);
        setLoadingDocs(false);
      },
      (err) => {
        setDocsError(err.message || 'Errore nel caricamento dell’archivio D.I.P. cloud.');
        setLoadingDocs(false);
      }
    );
    return () => unsub();
  }, []);

  // Revoke preview blob URL on close or unmount
  useEffect(() => {
    return () => {
      if (previewDoc?.blobUrl) {
        URL.revokeObjectURL(previewDoc.blobUrl);
      }
    };
  }, [previewDoc]);

  const activeProvider: DipProviderConfig = useMemo(
    () =>
      DIP_PROVIDERS_CATALOG.find((p) => p.id === selectedProviderId) ?? DIP_PROVIDERS_CATALOG[0],
    [selectedProviderId]
  );

  // Count uploaded docs per provider
  const docCountByProvider = useMemo(() => {
    const counts: Record<DipProviderId, number> = {
      inside_2_0: 0,
      stellantis_fs: 0,
      avvera: 0,
      deutsche_bank: 0,
      santander: 0,
      findomestic: 0,
      ca_autobank: 0,
    };
    for (const d of cloudDocs) {
      if (d.provider in counts) {
        counts[d.provider] += 1;
      }
    }
    return counts;
  }, [cloudDocs]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchesPolicy = (policy: DipPolicyItem): boolean => {
    if (categoryFilter !== 'ALL' && policy.category !== categoryFilter) {
      return false;
    }
    if (!normalizedQuery) return true;
    const haystack = [
      policy.code,
      policy.name,
      policy.insurer,
      policy.appliesTo,
      policy.summary,
      policy.sellerNotes,
      ...policy.coverages,
      ...policy.exclusionsAndDeductibles,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  };

  const matchesCloudDoc = (docItem: DipDocumentDoc): boolean => {
    if (categoryFilter !== 'ALL' && docItem.category !== categoryFilter) {
      return false;
    }
    if (!normalizedQuery) return true;
    const haystack = [
      docItem.title,
      docItem.insurer,
      docItem.editionLabel,
      docItem.notes,
      docItem.fileName,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalizedQuery);
  };

  // When searching across text, also show match counts in sidebar so seller sees hits on other providers
  const searchHitsByProvider = useMemo(() => {
    const map: Record<DipProviderId, number> = {
      inside_2_0: 0,
      stellantis_fs: 0,
      avvera: 0,
      deutsche_bank: 0,
      santander: 0,
      findomestic: 0,
      ca_autobank: 0,
    };
    for (const prov of DIP_PROVIDERS_CATALOG) {
      const policyHits = prov.policies.filter(matchesPolicy).length;
      const docHits = cloudDocs.filter(
        (d) => d.provider === prov.id && matchesCloudDoc(d)
      ).length;
      map[prov.id] = policyHits + docHits;
    }
    return map;
  }, [normalizedQuery, categoryFilter, cloudDocs]);

  const filteredPolicies = useMemo(
    () => activeProvider.policies.filter(matchesPolicy),
    [activeProvider, normalizedQuery, categoryFilter]
  );

  const filteredCloudDocs = useMemo(
    () =>
      cloudDocs.filter((d) => d.provider === activeProvider.id && matchesCloudDoc(d)),
    [cloudDocs, activeProvider.id, normalizedQuery, categoryFilter]
  );

  const totalCatalogPolicies = useMemo(
    () => DIP_PROVIDERS_CATALOG.reduce((sum, p) => sum + p.policies.length, 0),
    []
  );

  const isPolicyExpanded = (policyId: string, index: number): boolean => {
    if (allExpanded || normalizedQuery.length > 0) return true;
    if (policyId in expandedPolicyIds) return expandedPolicyIds[policyId];
    return index === 0;
  };

  const togglePolicyExpanded = (policyId: string, currentlyOpen: boolean) => {
    setExpandedPolicyIds((prev) => ({
      ...prev,
      [policyId]: !currentlyOpen,
    }));
  };

  const handleToggleExpandAll = () => {
    const next = !allExpanded;
    setAllExpanded(next);
    const updated: Record<string, boolean> = {};
    for (const pol of activeProvider.policies) {
      updated[pol.id] = next;
    }
    setExpandedPolicyIds(updated);
  };

  const handleOpenUploadModal = () => {
    setUploadProvider(selectedProviderId);
    setUploadCategory('CVT');
    setUploadTitle('');
    setUploadInsurer('');
    setUploadEdition('Ed. 2026');
    setUploadNotes('');
    setUploadSourceType('PDF_UPLOAD');
    setUploadExternalUrl('');
    setUploadFileMeta(null);
    setUploadError(null);
    setUploadModalOpen(true);
  };

  const handlePdfFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setUploadError(null);
    if (!file) {
      setUploadFileMeta(null);
      return;
    }
    try {
      const validated = validateDipPdfFile(file);
      setUploadFileMeta(validated);
      if (!uploadTitle.trim()) {
        const cleanName = validated.fileName.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
        setUploadTitle(cleanName);
      }
    } catch (err) {
      setUploadFileMeta(null);
      setUploadError(err instanceof Error ? err.message : 'File PDF non valido.');
    }
  };

  const handleSubmitUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    setUploading(true);
    try {
      await createDipDocument(
        {
          provider: uploadProvider,
          category: uploadCategory,
          title: uploadTitle,
          insurer: uploadInsurer,
          editionLabel: uploadEdition,
          notes: uploadNotes,
          sourceType: uploadSourceType,
          externalUrl: uploadSourceType === 'EXTERNAL_URL' ? uploadExternalUrl : '',
          file: uploadSourceType === 'PDF_UPLOAD' ? uploadFileMeta?.file ?? null : null,
          fileName: uploadSourceType === 'PDF_UPLOAD' ? uploadFileMeta?.fileName : '',
        },
        userProfile
      );
      setSelectedProviderId(uploadProvider);
      setUploadModalOpen(false);
      setFeedbackBanner('Documento D.I.P. pubblicato su Google Cloud Storage e subito consultabile da tutti i venditori.');
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Impossibile salvare il documento D.I.P.');
    } finally {
      setUploading(false);
    }
  };

  const handleConfirmDelete = async (docItem: DipDocumentDoc) => {
    setDeletingId(docItem.id);
    setDocsError(null);
    try {
      await deleteDipDocument(docItem);
      setConfirmDeleteId(null);
      setFeedbackBanner('Documento D.I.P. rimosso dall’archivio.');
    } catch (err) {
      setDocsError(err instanceof Error ? err.message : 'Errore durante l’eliminazione.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleOpenPdfPreview = async (docItem: DipDocumentDoc) => {
    setDocsError(null);
    setLoadingPreviewId(docItem.id);
    try {
      const blobUrl = await resolveDipPdfBlobUrl(docItem);
      if (previewDoc?.blobUrl) {
        URL.revokeObjectURL(previewDoc.blobUrl);
      }
      setPreviewDoc({ doc: docItem, blobUrl });
    } catch (err) {
      setDocsError(err instanceof Error ? err.message : 'Impossibile aprire il PDF selezionato.');
    } finally {
      setLoadingPreviewId(null);
    }
  };

  const handleClosePdfPreview = () => {
    if (previewDoc?.blobUrl) {
      URL.revokeObjectURL(previewDoc.blobUrl);
    }
    setPreviewDoc(null);
  };

  const handleDownloadPdf = async (docItem: DipDocumentDoc) => {
    setDocsError(null);
    setDownloadingId(docItem.id);
    try {
      await downloadDipPdf(docItem);
    } catch (err) {
      setDocsError(err instanceof Error ? err.message : 'Impossibile preparare il download del PDF.');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="max-w-[1600px] mx-auto space-y-6">
      {/* Top Executive Title Bar */}
      <section className="no-print bg-white border border-slate-200/90 rounded-2xl p-5 sm:p-6 shadow-[0_1px_3px_rgba(11,31,66,0.05)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500">
            Consultazione Precontrattuale · 7 Partner Assicurativi &amp; Finanziari ·{' '}
            <span className="tabular-nums">{totalCatalogPolicies} polizze censite</span>
            {cloudDocs.length > 0 && (
              <>
                {' '}
                · <span className="tabular-nums text-[#0B1F42]">{cloudDocs.length} PDF/Link concessionaria</span>
              </>
            )}
          </div>
          <h1 className="font-display text-2xl sm:text-[26px] font-extrabold text-[#0B1F42] tracking-tight">
            D.I.P. Assicurativi &amp; Set Informativi
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-3xl leading-relaxed">
            Archivio unico per i venditori con le schede D.I.P., coperture, esclusioni e fascicoli
            informativi di <strong>Inside 2.0 (Bene Assicurazioni)</strong>,{' '}
            <strong>Stellantis F.S.</strong>, <strong>Avvera</strong>,{' '}
            <strong>Deutsche Bank</strong>, <strong>Santander</strong>,{' '}
            <strong>Findomestic</strong> e <strong>CA Auto Bank</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {insuranceDriveUrl && /^https?:\/\//i.test(insuranceDriveUrl) && (
            <a
              href={insuranceDriveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-[#0B1F42] transition-colors"
            >
              <FolderOpen className="w-4 h-4 text-[#B00014]" />
              <span>Archivio Drive D.I.P.</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400" />
            </a>
          )}

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-slate-700 hover:text-[#0B1F42] transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Stampa Scheda Partner</span>
          </button>

          {canManageDip && (
            <button
              type="button"
              onClick={handleOpenUploadModal}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0B1F42] hover:bg-[#B00014] text-white text-xs font-bold transition-colors cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>Carica D.I.P. PDF / Link</span>
            </button>
          )}
        </div>
      </section>

      {/* Live Feedback / Error Banners */}
      {feedbackBanner && (
        <div className="no-print bg-emerald-50 border border-emerald-300 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs text-emerald-950">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{feedbackBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer p-1"
            aria-label="Chiudi avviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {docsError && (
        <div className="no-print bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-center justify-between gap-3 text-xs text-red-900">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="w-4 h-4 text-[#B00014] shrink-0" />
            <span>{docsError}</span>
          </div>
          <button
            type="button"
            onClick={() => setDocsError(null)}
            className="text-red-700 hover:text-red-950 cursor-pointer p-1"
            aria-label="Chiudi errore"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Category Filter Bar */}
      <section className="no-print bg-white border border-slate-200/90 rounded-2xl p-4 shadow-[0_1px_2px_rgba(11,31,66,0.04)] flex flex-col xl:flex-row xl:items-center gap-3.5 justify-between">
        <div className="relative flex-1 max-w-xl">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cerca polizza, garanzia o compagnia (es. Unipol Top, Bene, CPI, Kasko, Identicar, GAP...)"
            className="w-full pl-10 pr-9 py-2.5 rounded-xl border border-slate-300 bg-slate-50/70 focus:bg-white focus:border-[#0B1F42] focus:outline-none text-xs sm:text-sm text-[#0B1F42] placeholder:text-slate-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Azzera ricerca"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#0B1F42] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'ALL', label: 'Tutte le polizze' },
              { id: 'CVT', label: 'CVT / F&I' },
              { id: 'CREDITO_PROTETTO', label: 'Credito Protetto' },
              { id: 'KASKO_COLLISIONE', label: 'Kasko / Collisione' },
              { id: 'SERVIZI_ACCESSORI', label: 'Servizi & GAP' },
            ] as { id: CategoryFilter; label: string }[]
          ).map((tab) => {
            const active = categoryFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategoryFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#0B1F42] text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-[#0B1F42]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Mobile Horizontal Partner Strip */}
      <div className="no-print lg:hidden flex items-center gap-2 overflow-x-auto pb-1">
        {DIP_PROVIDERS_CATALOG.map((prov) => {
          const isSelected = prov.id === activeProvider.id;
          const hits = searchHitsByProvider[prov.id];
          return (
            <button
              key={prov.id}
              type="button"
              onClick={() => setSelectedProviderId(prov.id)}
              className={`shrink-0 px-3.5 py-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center gap-2.5 ${
                isSelected
                  ? 'bg-[#0B1F42] border-[#0B1F42] text-white shadow-xs'
                  : 'bg-white border-slate-200 text-[#0B1F42] hover:border-slate-300'
              }`}
            >
              <FinanziariaLogo provider={prov.logoKey} size="xs" />
              <div className="text-xs font-bold whitespace-nowrap">
                {prov.shortName}
                {(normalizedQuery || categoryFilter !== 'ALL') && (
                  <span
                    className={`ml-1.5 font-mono text-[11px] tabular-nums ${
                      isSelected ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    ({hits})
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Main 2-Column SaaS Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-[288px_1fr] gap-6 items-start">
        {/* Left Partner Selector Rail (Desktop) */}
        <aside className="no-print hidden lg:block bg-white border border-slate-200/90 rounded-2xl p-3.5 shadow-[0_1px_3px_rgba(11,31,66,0.05)] sticky top-20 space-y-2">
          <div className="px-2 pt-1 pb-2 border-b border-slate-100">
            <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-slate-500">
              Partner Assicurativi (7)
            </div>
          </div>

          <div className="space-y-1.5">
            {DIP_PROVIDERS_CATALOG.map((prov) => {
              const isSelected = prov.id === activeProvider.id;
              const uploadedCount = docCountByProvider[prov.id];
              const hitCount = searchHitsByProvider[prov.id];
              const isFiltering = normalizedQuery.length > 0 || categoryFilter !== 'ALL';

              return (
                <button
                  key={prov.id}
                  type="button"
                  onClick={() => setSelectedProviderId(prov.id)}
                  className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer space-y-2 ${
                    isSelected
                      ? 'bg-[#F1F5F9] border-[#0B1F42] ring-1 ring-[#0B1F42]/20'
                      : 'bg-white border-slate-200/80 hover:border-slate-300 hover:bg-slate-50/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <FinanziariaLogo provider={prov.logoKey} size="xs" />
                    <span
                      className={`font-mono text-[11px] font-bold tabular-nums ${
                        isFiltering && hitCount === 0
                          ? 'text-slate-300'
                          : isSelected
                            ? 'text-[#B00014]'
                            : 'text-slate-500'
                      }`}
                    >
                      {isFiltering ? `${hitCount} trov.` : `${prov.policies.length} pol.`}
                    </span>
                  </div>
                  <div>
                    <div className="font-display font-extrabold text-xs text-[#0B1F42] leading-snug">
                      {prov.name}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      {prov.policies.length} schede D.I.P.
                      {uploadedCount > 0 ? ` · ${uploadedCount} PDF allegati` : ''}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Primary Consultation Viewport */}
        <div className="min-w-0 space-y-6">
          {/* Active Provider Overview Plate */}
          <section className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(11,31,66,0.05)]">
            <div
              className="h-1.5 w-full"
              style={{ backgroundColor: activeProvider.accentHex }}
            />
            <div className="p-5 sm:p-6 space-y-4">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="space-y-2.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-3">
                    <FinanziariaLogo provider={activeProvider.logoKey} size="md" />
                    <div>
                      <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0B1F42] tracking-tight">
                        {activeProvider.name}
                      </h2>
                      <p className="text-xs font-semibold text-slate-600 mt-0.5">
                        {activeProvider.subtitle}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-4xl">
                    {activeProvider.description}
                  </p>
                  <p className="text-xs text-slate-500">
                    <strong className="text-[#0B1F42]">Compagnie / Emittenti:</strong>{' '}
                    {activeProvider.insurersSummary}
                  </p>
                </div>

                <div className="no-print flex flex-wrap md:flex-col gap-2 shrink-0">
                  <a
                    href={activeProvider.trasparenzaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0B1F42] hover:bg-[#B00014] text-white text-xs font-bold transition-colors whitespace-nowrap"
                  >
                    <span>{activeProvider.trasparenzaLabel}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={activeProvider.portalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-[#0B1F42] transition-colors whitespace-nowrap"
                  >
                    <span>{activeProvider.portalLabel}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-500" />
                  </a>
                </div>
              </div>
            </div>
          </section>

          {/* Dealer-Uploaded Official D.I.P. PDFs & Custom Links Section */}
          <section className="no-print bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(11,31,66,0.05)]">
            <div className="px-5 py-4 bg-slate-50/90 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <FileText className="w-4 h-4 text-[#B00014] shrink-0" />
                <div>
                  <h3 className="font-display text-sm font-extrabold text-[#0B1F42]">
                    Fascicoli PDF &amp; Link Ufficiali Concessionaria · {activeProvider.shortName}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Documenti D.I.P. caricati dall’F&amp;I Manager e subito disponibili per la
                    consultazione e consegna al cliente.
                  </p>
                </div>
              </div>

              {canManageDip && (
                <button
                  type="button"
                  onClick={handleOpenUploadModal}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#B00014]" />
                  <span>Aggiungi PDF / Link</span>
                </button>
              )}
            </div>

            {loadingDocs ? (
              <div className="px-5 py-6 text-xs text-slate-500">
                Caricamento fascicoli D.I.P. in corso...
              </div>
            ) : filteredCloudDocs.length === 0 ? (
              <div className="px-5 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
                <span>
                  Nessun PDF personalizzato caricato per <strong>{activeProvider.shortName}</strong>
                  {normalizedQuery || categoryFilter !== 'ALL' ? ' con i filtri attuali' : ''}. Usa
                  le schede D.I.P. sotto o il link Trasparenza ufficiale.
                </span>
                {canManageDip && (
                  <button
                    type="button"
                    onClick={handleOpenUploadModal}
                    className="text-xs font-bold text-[#B00014] hover:underline whitespace-nowrap cursor-pointer text-left"
                  >
                    + Carica il primo D.I.P. PDF per {activeProvider.shortName}
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredCloudDocs.map((docItem) => {
                  const catLabel = DIP_CATEGORY_META[docItem.category]?.shortLabel || docItem.category;
                  const isPdf = docItem.sourceType === 'PDF_UPLOAD';
                  const isConfirmingDelete = confirmDeleteId === docItem.id;

                  return (
                    <div
                      key={docItem.id}
                      className="px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="text-[11px] font-semibold text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-mono uppercase font-bold text-[#0B1F42]">
                            {isPdf ? 'PDF ARCHIVIO' : 'LINK ESTERNO'}
                          </span>
                          <span>·</span>
                          <span>{catLabel}</span>
                          {docItem.insurer && (
                            <>
                              <span>·</span>
                              <span>{docItem.insurer}</span>
                            </>
                          )}
                          {docItem.editionLabel && (
                            <>
                              <span>·</span>
                              <span className="font-mono">{docItem.editionLabel}</span>
                            </>
                          )}
                          {isPdf && docItem.sizeBytes > 0 && (
                            <>
                              <span>·</span>
                              <span className="tabular-nums">{formatBytes(docItem.sizeBytes)}</span>
                            </>
                          )}
                        </div>
                        <div className="font-display font-bold text-sm text-[#0B1F42]">
                          {docItem.title}
                        </div>
                        {docItem.notes && (
                          <p className="text-xs text-slate-600 leading-relaxed">{docItem.notes}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {isPdf ? (
                          <>
                            <button
                              type="button"
                              disabled={loadingPreviewId === docItem.id}
                              onClick={() => void handleOpenPdfPreview(docItem)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B1F42] hover:bg-[#132E5E] disabled:opacity-60 text-white text-xs font-bold transition-colors cursor-pointer"
                            >
                              {loadingPreviewId === docItem.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <FileText className="w-3.5 h-3.5" />
                              )}
                              <span>{loadingPreviewId === docItem.id ? 'Apertura...' : 'Consulta PDF'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={downloadingId === docItem.id}
                              onClick={() => void handleDownloadPdf(docItem)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 bg-white hover:border-[#0B1F42] disabled:opacity-60 text-xs font-bold text-[#0B1F42] transition-colors cursor-pointer"
                            >
                              {downloadingId === docItem.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Download className="w-3.5 h-3.5" />
                              )}
                              <span>{downloadingId === docItem.id ? 'Scarico...' : 'Scarica'}</span>
                            </button>
                          </>
                        ) : (
                          <a
                            href={docItem.externalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0B1F42] hover:bg-[#B00014] text-white text-xs font-bold transition-colors"
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            <span>Apri Set Informativo</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}

                        {canManageDip && (
                          isConfirmingDelete ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={deletingId === docItem.id}
                                onClick={() => void handleConfirmDelete(docItem)}
                                className="px-2.5 py-2 rounded-lg bg-[#B00014] hover:bg-[#8E0010] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                              >
                                {deletingId === docItem.id ? 'Elimino...' : 'Conferma'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-600 hover:text-[#0B1F42] cursor-pointer"
                              >
                                Annulla
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(docItem.id)}
                              title="Elimina documento D.I.P."
                              className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-[#B00014] hover:border-red-200 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Structured Pre-Contractual D.I.P. Policy Sheets */}
          <section className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div>
                <h3 className="font-display text-base font-extrabold text-[#0B1F42]">
                  Schede Polizze &amp; Garanzie · {activeProvider.shortName}
                </h3>
                <p className="text-xs text-slate-500 tabular-nums">
                  {filteredPolicies.length}{' '}
                  {filteredPolicies.length === 1
                    ? 'polizza disponibile'
                    : 'polizze disponibili'}{' '}
                  con riepilogo precontrattuale D.I.P.
                </p>
              </div>

              {filteredPolicies.length > 1 && (
                <button
                  type="button"
                  onClick={handleToggleExpandAll}
                  className="no-print text-xs font-bold text-[#0B1F42] hover:text-[#B00014] cursor-pointer"
                >
                  {allExpanded ? 'Comprimi schede' : 'Espandi tutte le schede'}
                </button>
              )}
            </div>

            {filteredPolicies.length === 0 ? (
              <div className="bg-white border border-slate-200/90 rounded-2xl p-8 text-center space-y-2">
                <p className="font-display font-bold text-sm text-[#0B1F42]">
                  Nessuna polizza trovata per {activeProvider.shortName} con questi filtri
                </p>
                <p className="text-xs text-slate-500">
                  Prova a rimuovere la parola chiave o a selezionare un’altra categoria o partner
                  dalla colonna sinistra.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setCategoryFilter('ALL');
                  }}
                  className="mt-2 px-3.5 py-2 rounded-lg bg-[#0B1F42] text-white text-xs font-bold cursor-pointer"
                >
                  Ripristina filtri
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {filteredPolicies.map((policy, idx) => {
                  const open = isPolicyExpanded(policy.id, idx);
                  const catMeta = DIP_CATEGORY_META[policy.category];

                  return (
                    <article
                      key={policy.id}
                      className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(11,31,66,0.05)]"
                    >
                      {/* Policy Card Header */}
                      <button
                        type="button"
                        onClick={() => togglePolicyExpanded(policy.id, open)}
                        className="w-full text-left px-5 py-4 sm:px-6 sm:py-5 hover:bg-slate-50/70 transition-colors cursor-pointer flex items-start justify-between gap-4"
                      >
                        <div className="min-w-0 space-y-1.5">
                          <div className="text-[11px] font-semibold text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-mono font-bold text-[#B00014]">
                              {policy.code}
                            </span>
                            <span>·</span>
                            <span className="font-bold text-[#0B1F42]">{catMeta.label}</span>
                            <span>·</span>
                            <span>{policy.insurer}</span>
                          </div>

                          <h4 className="font-display text-base sm:text-lg font-extrabold text-[#0B1F42] tracking-tight">
                            {policy.name}
                          </h4>

                          <p className="text-xs font-semibold text-slate-500">
                            Ambito: <span className="text-slate-700">{policy.appliesTo}</span>
                          </p>

                          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed pt-0.5">
                            {policy.summary}
                          </p>
                        </div>

                        <span className="no-print mt-1 w-8 h-8 rounded-lg bg-slate-100 text-[#0B1F42] flex items-center justify-center shrink-0">
                          {open ? (
                            <ChevronUp className="w-4 h-4" />
                          ) : (
                            <ChevronDown className="w-4 h-4" />
                          )}
                        </span>
                      </button>

                      {/* Expanded Pre-Contractual Details */}
                      {open && (
                        <div className="px-5 pb-5 sm:px-6 sm:pb-6 pt-1 border-t border-slate-100 space-y-5">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4">
                            {/* What is insured */}
                            <div className="space-y-2.5">
                              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-emerald-800">
                                <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                                <span>Che cosa è assicurato</span>
                              </div>
                              <ul className="space-y-2">
                                {policy.coverages.map((cov, cIdx) => (
                                  <li
                                    key={cIdx}
                                    className="flex items-start gap-2 text-xs sm:text-[13px] text-slate-700 leading-relaxed"
                                  >
                                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                    <span>{cov}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>

                            {/* Key exclusions & deductibles */}
                            <div className="space-y-2.5">
                              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#B00014]">
                                <AlertCircle className="w-4 h-4 text-[#B00014] shrink-0" />
                                <span>Limiti, franchigie ed esclusioni chiave</span>
                              </div>
                              <ul className="space-y-2">
                                {policy.exclusionsAndDeductibles.map((exc, eIdx) => (
                                  <li
                                    key={eIdx}
                                    className="flex items-start gap-2 text-xs sm:text-[13px] text-slate-700 leading-relaxed"
                                  >
                                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                                    <span>{exc}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>

                          {/* Seller Operational Note + Official Link */}
                          <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <p className="text-xs text-slate-600 leading-relaxed">
                              <strong className="text-[#0B1F42]">Nota operativa venditore:</strong>{' '}
                              {policy.sellerNotes}
                            </p>
                            <a
                              href={policy.officialUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="no-print inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:border-[#0B1F42] hover:bg-slate-50 text-xs font-bold text-[#0B1F42] transition-colors whitespace-nowrap shrink-0"
                            >
                              <span>{policy.officialUrlLabel}</span>
                              <ExternalLink className="w-3.5 h-3.5 text-[#B00014]" />
                            </a>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>

          {/* IVASS / Compliance Reminder Footer */}
          <section className="bg-slate-50 border border-slate-200/90 rounded-2xl px-5 py-4 text-xs text-slate-600 leading-relaxed">
            <strong className="text-[#0B1F42]">Promemoria Conformità IVASS:</strong> le schede di
            questa pagina rappresentano un supporto rapido alla vendita per il confronto delle
            garanzie. Prima della sottoscrizione del contratto è obbligatorio consegnare al cliente
            il <strong>D.I.P.</strong>, il <strong>D.I.P. Aggiuntivo</strong> e le{' '}
            <strong>Condizioni di Assicurazione</strong> aggiornate emesse dal portale della
            finanziaria/compagnia o caricate in formato PDF nella sezione Archivio Concessionaria.
          </section>
        </div>
      </div>

      {/* Upload D.I.P. Modal (Admin / F&I Manager only) */}
      {uploadModalOpen && canManageDip && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden my-auto">
            <div className="px-6 py-4 bg-[#0B1F42] text-white flex items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-extrabold">
                  Carica Documento D.I.P. / Set Informativo
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Il documento sarà immediatamente consultabile da tutti i venditori della Suite.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUploadModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Chiudi finestra"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitUpload} className="p-6 space-y-4">
              {uploadError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-[#B00014] shrink-0 mt-0.5" />
                  <span>{uploadError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                    Partner Finanziario / Assicurativo *
                  </label>
                  <select
                    value={uploadProvider}
                    onChange={(e) => setUploadProvider(e.target.value as DipProviderId)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none bg-white"
                  >
                    {DIP_PROVIDERS_CATALOG.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                    Categoria Polizza *
                  </label>
                  <select
                    value={uploadCategory}
                    onChange={(e) => setUploadCategory(e.target.value as DipPolicyCategory)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none bg-white"
                  >
                    {(Object.keys(DIP_CATEGORY_META) as DipPolicyCategory[]).map((cat) => (
                      <option key={cat} value={cat}>
                        {DIP_CATEGORY_META[cat].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                  Titolo D.I.P. / Polizza *
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={uploadTitle}
                  onChange={(e) => setUploadTitle(e.target.value)}
                  placeholder="es. D.I.P. Unipol Top Stellantis F.S. · Ed. 2026"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                    Compagnia Assicurativa
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={uploadInsurer}
                    onChange={(e) => setUploadInsurer(e.target.value)}
                    placeholder="es. Bene Assicurazioni / Unipol / Cardif"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                    Edizione / Mese
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={uploadEdition}
                    onChange={(e) => setUploadEdition(e.target.value)}
                    placeholder="es. Ed. 03/2026"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  />
                </div>
              </div>

              {/* Source Type Toggle */}
              <div className="space-y-2">
                <span className="block text-xs font-bold text-[#0B1F42]">
                  Modalità di caricamento *
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setUploadSourceType('PDF_UPLOAD');
                      setUploadError(null);
                    }}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                      uploadSourceType === 'PDF_UPLOAD'
                        ? 'bg-[#0B1F42] border-[#0B1F42] text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Carica PDF (max {Math.round(MAX_DIP_PDF_BYTES / (1024 * 1024))} MB)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setUploadSourceType('EXTERNAL_URL');
                      setUploadError(null);
                    }}
                    className={`px-3 py-2.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                      uploadSourceType === 'EXTERNAL_URL'
                        ? 'bg-[#0B1F42] border-[#0B1F42] text-white'
                        : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Link PDF / Google Drive</span>
                  </button>
                </div>
              </div>

              {uploadSourceType === 'PDF_UPLOAD' ? (
                <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 space-y-2">
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={handlePdfFileSelect}
                    className="block w-full text-xs text-slate-700 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[#0B1F42] file:text-white hover:file:bg-[#B00014] cursor-pointer"
                  />
                  {uploadFileMeta ? (
                    <p className="text-xs font-semibold text-emerald-700 tabular-nums">
                      Selezionato: {uploadFileMeta.fileName} ({formatBytes(uploadFileMeta.sizeBytes)})
                    </p>
                  ) : (
                    <p className="text-[11px] text-slate-500">
                      I PDF vengono salvati in modo permanente su Google Cloud Storage (fino a{' '}
                      {Math.round(MAX_DIP_PDF_BYTES / (1024 * 1024))} MB). Per fascicoli più pesanti
                      usa &ldquo;Link PDF / Google Drive&rdquo;.
                    </p>
                  )}
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                    Indirizzo URL del D.I.P. (https://...) *
                  </label>
                  <input
                    type="url"
                    required
                    maxLength={600}
                    value={uploadExternalUrl}
                    onChange={(e) => setUploadExternalUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/... oppure link diretto PDF compagnia"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-[#0B1F42] mb-1">
                  Note operative per i venditori (facoltativo)
                </label>
                <textarea
                  rows={2}
                  maxLength={600}
                  value={uploadNotes}
                  onChange={(e) => setUploadNotes(e.target.value)}
                  placeholder="es. Valido per contratti Nuovo e Km0 dal 01/04/2026 — include franchigia zero su carrozzeria Palmucci."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-[#0B1F42] focus:border-[#0B1F42] focus:outline-none resize-none"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2.5 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setUploadModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-600 hover:text-[#0B1F42] cursor-pointer"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  disabled={uploading}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B00014] hover:bg-[#8E0010] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploading ? 'Salvataggio...' : 'Pubblica in Archivio D.I.P.'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inline PDF Viewer Modal */}
      {previewDoc && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/70 flex items-center justify-center p-3 sm:p-6">
          <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-5xl h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 bg-[#0B1F42] text-white flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <div className="font-display font-bold text-sm truncate">
                  {previewDoc.doc.title}
                </div>
                <div className="text-[11px] text-slate-300 truncate">
                  {previewDoc.doc.fileName}
                  {previewDoc.doc.editionLabel ? ` · ${previewDoc.doc.editionLabel}` : ''}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewDoc.blobUrl}
                  download={previewDoc.doc.fileName || `${previewDoc.doc.id}.pdf`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Scarica PDF</span>
                </a>
                <button
                  type="button"
                  onClick={handleClosePdfPreview}
                  className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                  aria-label="Chiudi anteprima PDF"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <iframe
              src={previewDoc.blobUrl}
              title={previewDoc.doc.title}
              className="w-full flex-1 bg-slate-100 border-0"
            />
          </div>
        </div>
      )}
    </div>
  );
};
